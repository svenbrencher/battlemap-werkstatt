import { cellAt, cellPoly, worldSize } from "./grid";
import { noise, rng } from "./noise";
import { grab, release } from "./pool";
import { prop } from "./props";
import { contains } from "./rooms";
import { pattern, REGION_TERRAINS, type Glyph } from "./textures";
import type { GroundOp, Item, MapDoc, Pt, Region, Route, RouteKind, TerrainId } from "./types";

/*
 * Regionalkarten. Gespeichert wird nur, was gemalt wurde. Küstenlinien, Bäume und Berge entstehen beim
 * Zeichnen und hängen allein vom Ort ab: Jede Kachel, jedes Gerät und der Export zeigen daher dasselbe.
 */
type C = CanvasRenderingContext2D;
type Box = [number, number, number, number];
const INK = "#3a2e25";
export const REACH = 1.8; // So weit wirken Küstenlinien und Berge über ihre Fläche hinaus

/* ---------- Natürliche Ränder ---------- */

const f = (x: number, y: number) => (noise(x * 0.7, y * 0.7) - 0.5) * 0.6 + (noise(x * 1.9 + 7, y * 1.9 + 3) - 0.5) * 0.32 + (noise(x * 4.7 + 1, y * 4.7 + 9) - 0.5) * 0.15;
/** Verschiebt jeden Punkt leicht. Weil alle Flächen dasselbe Feld benutzen, bleiben Nachbarn lückenlos. */
export const warp = ([x, y]: Pt): Pt => [x + f(x + 40, y + 90), y + f(x + 130, y + 20)];
const unwarp = ([x, y]: Pt): Pt => { const [u, v] = warp([x, y]), [a, b] = warp([2 * x - u, 2 * y - v]); return [3 * x - u - a, 3 * y - v - b]; };

const FINE = 0.14;
function ring(p: Path2D, pts: Pt[]) {
  let first = true;
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / FINE)); for (let k = 0; k < n; k++) { const q = warp([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); first ? p.moveTo(...q) : p.lineTo(...q); first = false; } });
  p.closePath();
}
function capsule(a: Pt, b: Pt, r: number, s: number): Pt[] {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]), out: Pt[] = [], arc = (c: Pt, q: number, from: number) => { const n = Math.max(3, Math.ceil((q * Math.PI) / FINE)); for (let i = 0; i <= n; i++) { const w = from + (i * Math.PI) / n; out.push([c[0] + Math.cos(w) * q, c[1] + Math.sin(w) * q]); } };
  arc(b, s, t - Math.PI / 2); arc(a, r, t + Math.PI / 2); return out;
}
export function regionPath(op: GroundOp, grid: MapDoc["grid"]): Path2D {
  const p = new Path2D(), ccw = (q: Pt[]) => (q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0 ? q.slice().reverse() : q);
  if (op.k === "cells") for (const [c, r] of op.cells) ring(p, ccw(cellPoly(grid.kind, c, r)));
  else if (op.k === "poly") ring(p, ccw(op.pts));
  else if (op.pts.length === 1) ring(p, capsule(op.pts[0], op.pts[0], op.w / 2, op.w / 2));
  else for (let i = 1; i < op.pts.length; i++) ring(p, capsule(op.pts[i - 1], op.pts[i], op.w / 2, op.w / 2));
  return p;
}
function toLine(p: Pt, pts: Pt[]): number {
  let best = Infinity;
  for (let i = pts.length > 1 ? 1 : 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]));
  }
  return best;
}
function covers(op: GroundOp, p: Pt, grid: MapDoc["grid"]): boolean {
  if (op.k === "stroke") return toLine(p, op.pts) < op.w / 2;
  if (op.k === "poly") return contains(op.pts, p);
  const [c, r] = cellAt(grid.kind, ...p); return op.cells.some((q) => q[0] === c && q[1] === r);
}
/** Welches Gelände liegt an diesem Punkt der fertigen Karte? */
export function terrainAt(doc: MapDoc, p: Pt, ops: GroundOp[] = doc.ground): TerrainId {
  const q = unwarp(p);
  for (let i = ops.length - 1; i >= 0; i--) if (covers(ops[i], q, doc.grid)) return ops[i].t === "erase" ? doc.base : (ops[i].t as TerrainId);
  return doc.base;
}

/* ---------- Wege und Flüsse ---------- */

export const ROUTES: { id: RouteKind; name: string }[] = [{ id: "river", name: "Fluss" }, { id: "road", name: "Straße" }, { id: "trail", name: "Pfad" }, { id: "border", name: "Grenze" }, { id: "sail", name: "Seeweg" }];
/** Weiche Kurve durch die Punkte (Catmull-Rom). */
export function smooth(p: Pt[], n = 8): Pt[] {
  if (p.length < 3) return p;
  const out: Pt[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], d = p[i + 2] ?? c;
    for (let k = 0; k < n; k++) { const t = k / n, g = (m: 0 | 1) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t); out.push([g(0), g(1)]); }
  }
  out.push(p[p.length - 1]);
  return out;
}
const lines = new WeakMap<Route, Pt[]>();
/** Verlauf, wie er auf der Karte erscheint. Flüsse schlängeln sich mit dem Gelände. */
export function routeLine(r: Route): Pt[] {
  let l = lines.get(r); if (l) return l;
  l = smooth(r.pts, 5); if (r.kind === "river") l = l.flatMap((a, i) => { const b = l![i + 1]; if (!b) return [warp(a)]; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2)); return Array.from({ length: n }, (_, k) => warp([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])); });
  lines.set(r, l); return l;
}
export const lineLength = (p: Pt[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
export const nearRoute = (r: Route, p: Pt) => toLine(p, routeLine(r));
export function routeBox(r: Route): Box { const l = routeLine(r), x = l.map((q) => q[0]), y = l.map((q) => q[1]); return [Math.min(...x) - 0.5, Math.min(...y) - 0.5, Math.max(...x) + 0.5, Math.max(...y) + 0.5]; }

const beds = new WeakMap<Route, Path2D>();
/** Von der Quelle zur Mündung immer breiter. */
function riverBed(r: Route): Path2D {
  let p = beds.get(r); if (p) return p;
  p = new Path2D(); const l = routeLine(r), n = l.length - 1, R = (r.w ?? 2) * 0.062, at = (i: number) => R * (0.4 + 0.6 * Math.min(1, (i / Math.max(1, n)) * 1.25));
  for (let i = 1; i <= n; i++) capsule(l[i - 1], l[i], at(i - 1), at(i)).forEach((q, k) => (k ? p!.lineTo(...q) : p!.moveTo(...q)));
  p.closePath(); beds.set(r, p); return p;
}
export function drawRoute(c: C, r: Route) {
  const l = routeLine(r); c.save(); c.lineJoin = "round"; c.lineCap = "round";
  const go = (w: number, col: string, dash: number[] = []) => { c.setLineDash(dash); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  c.beginPath(); l.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q)));
  if (r.kind === "river") go((r.w ?? 2) * 0.1, "#7fa9ac");
  else if (r.kind === "road") { go(0.17, "rgba(58,40,24,.85)"); go(0.1, "#e3cd9b"); }
  else if (r.kind === "trail") { go(0.12, "rgba(244,234,205,.6)", [0.2, 0.2]); go(0.07, "#6b4527", [0.2, 0.2]); }
  else if (r.kind === "border") { c.lineCap = "butt"; go(0.22, "rgba(160,50,38,.2)"); go(0.075, "#9b3328", [0.32, 0.13, 0.07, 0.13]); }
  else { go(0.12, "rgba(20,60,74,.4)", [0.05, 0.24]); go(0.075, "#f3ead0", [0.05, 0.24]); }
  c.restore();
}

/* ---------- Symbole der Geländearten ---------- */

const SPACE: Record<Glyph, number> = { tree: 0.37, fir: 0.34, peak: 0.98, hill: 0.86, dune: 0.95, reed: 0.6, dead: 0.85, tuft: 0.95 };
/** Halbe Breite: So viel Platz lässt das Symbol zu Wegen und Orten. */
const ROOM: Record<Glyph, number> = { tree: 0.15, fir: 0.13, peak: 0.42, hill: 0.36, dune: 0.3, reed: 0.18, dead: 0.2, tuft: 0.12 };
const VARIANTS = 6, BOXW = 1.7;
const shape = (c: C, p: number[], fill: string | null, w = 0, col = INK, close = true) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[0], p[1]); if (close) c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (w) { c.lineWidth = w; c.strokeStyle = col; c.lineJoin = c.lineCap = "round"; c.stroke(); } };

/** Ein Berg in Vorderansicht, Fuß bei y = 0. */
export function drawPeak(c: C, w: number, h: number, seed: number, snow = false, light = "#cbbfa3", dark = "#8b7d67") {
  const g = rng(seed), j = (a: number) => (g() - 0.5) * a, side = (dir: number): number[] => { const o: number[] = []; for (let i = 1; i <= 4; i++) { const t = i / 5; o.push(dir * w * 0.5 * t + j(w * 0.07), -h * (1 - t ** 0.92) + j(h * 0.07)); } o.push(dir * w * 0.5, 0); return o; };
  const L = side(-1), R = side(1), rev: number[] = []; for (let i = L.length - 2; i >= 0; i -= 2) rev.push(L[i], L[i + 1]);
  const outline = [...rev, 0, -h, ...R], ridge: number[] = [0, -h]; for (let i = 1; i <= 4; i++) ridge.push(j(w * 0.05) + (i % 2 ? 0.07 : -0.035) * w, -h * (1 - i / 4.4)); const foot = [w * 0.02, h * 0.05];
  shape(c, [...outline, w * 0.25, h * 0.07, -w * 0.2, h * 0.08], light);
  shape(c, [...ridge, ...foot, w * 0.3, h * 0.06, ...R.slice().reduce<number[]>((s, _, i, a) => (i % 2 ? s : [a[i], a[i + 1], ...s]), [])], dark);
  if (snow) shape(c, [L[0], L[1], 0, -h, R[0], R[1], w * 0.07, -h * 0.7, w * 0.02, -h * 0.8, -w * 0.04, -h * 0.68], "#f4f3ec");
  c.strokeStyle = "rgba(58,46,37,.55)"; c.lineWidth = 0.016; c.lineCap = "round"; c.beginPath(); for (let i = 0; i < 4; i++) { const t = 0.35 + i * 0.16; c.moveTo(w * 0.5 * t * 0.75, -h * (1 - t)); c.lineTo(w * 0.5 * t * 0.75 + w * 0.05, -h * (1 - t) + h * 0.17); } c.stroke();
  shape(c, ridge, null, 0.018, "rgba(58,46,37,.7)", false); shape(c, outline, null, 0.032, INK, false);
}
function crown(c: C, x: number, y: number, r: number, seed: number, fill: string, w = 0.02) {
  const g = rng(seed), n = 9; c.beginPath(); for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, q = r * (0.94 + 0.12 * g()); const X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q * 0.95; if (!i) c.moveTo(X, Y); else { const m = a - Math.PI / n; c.quadraticCurveTo(x + Math.cos(m) * r * 1.28, y + Math.sin(m) * r * 1.22, X, Y); } }
  c.closePath(); c.fillStyle = fill; c.fill(); if (w) { c.strokeStyle = INK; c.lineWidth = w; c.lineJoin = "round"; c.stroke(); }
}
function drawGlyph(c: C, k: Glyph, v: number) {
  const g = rng(v * 97 + k.length * 13 + 5), s = 0.88 + g() * 0.26;
  c.scale(s, s);
  if (k === "peak") drawPeak(c, 1.12 + g() * 0.22, 0.82 + g() * 0.3, v * 31 + 7, v % 3 === 0);
  else if (k === "hill") {
    const w = 0.42, y = -0.36 - g() * 0.08; c.beginPath(); c.moveTo(-w, 0); c.bezierCurveTo(-w * 0.6, y * 1.25, w * 0.5, y * 1.35, w, 0); c.quadraticCurveTo(0, 0.05, -w, 0); c.fillStyle = "#bdb67c"; c.fill();
    c.beginPath(); c.moveTo(w * 0.12, y * 0.95); c.quadraticCurveTo(w * 0.7, y * 0.7, w, 0); c.quadraticCurveTo(w * 0.5, 0.04, w * 0.25, 0.02); c.quadraticCurveTo(w * 0.45, y * 0.5, w * 0.12, y * 0.95); c.fillStyle = "#938d5a"; c.fill();
    c.beginPath(); c.moveTo(-w, 0); c.bezierCurveTo(-w * 0.6, y * 1.25, w * 0.5, y * 1.35, w, 0); c.strokeStyle = INK; c.lineWidth = 0.026; c.lineCap = "round"; c.stroke();
  } else if (k === "tree") {
    shape(c, [0, 0, 0, -0.12], null, 0.045, "#4b3524", false); crown(c, 0, -0.22, 0.145, v + 3, v % 2 ? "#6f8f4a" : "#7d9a50"); crown(c, -0.04, -0.26, 0.075, v + 9, "rgba(190,205,120,.6)", 0);
  } else if (k === "fir") {
    shape(c, [0, 0, 0, -0.1], null, 0.04, "#4b3524", false); const h = 0.46 + g() * 0.08; shape(c, [0, -h, 0.075, -h * 0.62, 0.045, -h * 0.62, 0.115, -h * 0.34, 0.07, -h * 0.34, 0.145, -0.05, -0.145, -0.05, -0.07, -h * 0.34, -0.115, -h * 0.34, -0.045, -h * 0.62, -0.075, -h * 0.62], v % 2 ? "#4b7058" : "#567c5c", 0.02);
    shape(c, [0, -h, 0.075, -h * 0.62, 0.045, -h * 0.62, 0.115, -h * 0.34, 0.07, -h * 0.34, 0.145, -0.05, 0.02, -0.05], "rgba(25,45,40,.28)");
  } else if (k === "dune") {
    c.strokeStyle = "rgba(140,98,48,.75)"; c.lineWidth = 0.024; c.lineCap = "round"; for (const [x, y, w] of [[-0.05, -0.05, 0.33], [0.14, 0.09, 0.2]]) { c.beginPath(); c.moveTo(x - w, y + 0.04); c.quadraticCurveTo(x - w * 0.1, y - 0.17, x + w * 0.35, y - 0.05); c.quadraticCurveTo(x + w * 0.6, y + 0.02, x + w, y + 0.03); c.stroke(); }
  } else if (k === "reed") {
    c.lineCap = "round"; c.strokeStyle = "rgba(62,98,98,.7)"; c.lineWidth = 0.022; c.beginPath(); c.moveTo(-0.17, 0.02); c.lineTo(0.17, 0.02); c.moveTo(-0.09, 0.07); c.lineTo(0.1, 0.07); c.stroke();
    c.strokeStyle = "#4e5b30"; c.lineWidth = 0.026; c.beginPath(); for (const a of [-0.09, 0, 0.09]) { c.moveTo(a * 0.5, 0); c.lineTo(a * 1.3, -0.17 - g() * 0.08); } c.stroke();
  } else if (k === "dead") {
    if (v % 2) { shape(c, [0, 0, 0.01, -0.3], null, 0.045, "#3f322b", false); c.beginPath(); c.moveTo(0.01, -0.15); c.lineTo(0.13, -0.29); c.moveTo(0, -0.21); c.lineTo(-0.12, -0.33); c.moveTo(0.01, -0.3); c.lineTo(0.05, -0.4); c.lineWidth = 0.028; c.stroke(); }
    else { shape(c, [-0.16, 0, -0.1, -0.17, -0.02, -0.06, 0.05, -0.27, 0.16, 0], "#6b5b52", 0.024); shape(c, [0.05, -0.27, 0.16, 0, 0.06, 0], "rgba(35,25,24,.4)"); }
  } else { c.strokeStyle = "rgba(98,98,48,.6)"; c.lineWidth = 0.022; c.lineCap = "round"; c.beginPath(); for (const a of [-1, 0, 1]) { c.moveTo(a * 0.03, 0); c.lineTo(a * 0.075, -0.1 - g() * 0.04); } c.stroke(); }
}
const stamps = new Map<string, HTMLCanvasElement>();
function stamp(k: Glyph, v: number, ppc: number): HTMLCanvasElement {
  const lod = ppc <= 20 ? 40 : ppc <= 40 ? 64 : ppc <= 80 ? 128 : 200, key = `${k}${v}|${lod}`; let s = stamps.get(key);
  if (!s) { s = document.createElement("canvas"); s.width = s.height = BOXW * lod; const c = s.getContext("2d")!; c.setTransform(lod, 0, 0, lod, (BOXW / 2) * lod, 1.45 * lod); drawGlyph(c, k, v); stamps.set(key, s); }
  return s;
}

/** Bäume und Berge weichen Flüssen, Straßen, Orten und Schrift aus. */
function placeGlyphs(doc: MapDoc, view: Box, ops: GroundOp[]): { x: number; y: number; k: Glyph; v: number }[] {
  const out: { x: number; y: number; k: Glyph; v: number }[] = [], hit = (b: Box) => b[0] < view[2] && b[2] > view[0] && b[1] < view[3] && b[3] > view[1];
  const present = new Set<TerrainId>([doc.base, ...ops.map((o) => (o.t === "erase" ? doc.base : (o.t as TerrainId)))]);
  const ways = (doc.routes ?? []).filter((r) => r.kind !== "border" && r.kind !== "sail" && hit(routeBox(r))).map((r) => ({ l: routeLine(r), r: r.kind === "river" ? (r.w ?? 2) * 0.055 : 0.1 }));
  const things = doc.items.filter((i) => i.layer === "static").map((i) => ({ i, s: itemSize(i), c: Math.cos(-i.rot), n: Math.sin(-i.rot) })).filter(({ i, s }) => { const r = Math.hypot(s.w, s.h) * i.s * 0.6 + 0.6; return hit([i.x - r, i.y - r, i.x + r, i.y + r]); });
  for (const T of REGION_TERRAINS) {
    if (!T.glyph || !present.has(T.id)) continue;
    const k = T.glyph, s = SPACE[k], room = ROOM[k];
    for (let j = Math.floor(view[1] / s); j * s < view[3]; j++) for (let i = Math.floor(view[0] / s); i * s < view[2]; i++) {
      const g = rng((i * 73856093) ^ (j * 19349663) ^ (k.charCodeAt(0) * 911)), x = (i + 0.5 + (j & 1 ? 0.25 : -0.25) + (g() - 0.5) * 0.5) * s, y = (j + 0.5 + (g() - 0.5) * 0.45) * s, v = Math.floor(g() * VARIANTS);
      if (terrainAt(doc, [x, y], ops) !== T.id) continue;
      // Breite Symbole dürfen nicht halb im Meer stehen
      if (room > 0.25 && [-room, room].some((o) => terrainAt(doc, [x + o, y], ops) === "sea")) continue;
      if (ways.some((w) => toLine([x, y - room * 0.4], w.l) < w.r + room * 0.85)) continue;
      const my = y - room * 0.8; // Mitte des Symbols, nicht sein Fuß
      if (things.some(({ i: t, s: q, c, n }) => { const dx = x - t.x, dy = my - t.y - (t.label && !isText(t) ? 0.14 : 0); return Math.abs(dx * c - dy * n) < (q.w / 2) * t.s * 0.92 + room && Math.abs(dx * n + dy * c) < (q.h / 2) * t.s * 0.9 + room + (t.label && !isText(t) ? 0.16 : 0); })) continue;
      out.push({ x, y, k, v });
    }
  }
  return out.sort((a, b) => a.y - b.y);
}

/* ---------- Eine Kachel zeichnen ---------- */

const MARGIN = 1;
export function renderRegion(doc: MapDoc, x0: number, y0: number, n: number, ppc: number, out: HTMLCanvasElement, path: (op: GroundOp) => { path: Path2D; box: Box }) {
  const size = Math.round((n + MARGIN * 2) * ppc), m = Math.round(MARGIN * ppc), view: Box = [x0 - MARGIN, y0 - MARGIN, x0 + n + MARGIN, y0 + n + MARGIN];
  out.width = out.height = Math.round(n * ppc); const o = out.getContext("2d")!;
  const world = (c: C) => c.setTransform(ppc, 0, 0, ppc, (MARGIN - x0) * ppc, (MARGIN - y0) * ppc), flat = (c: C) => c.setTransform(1, 0, 0, 1, 0, 0);
  const near = doc.ground.map((op) => ({ op, ...path(op) })).filter(({ box: b }) => b[0] < view[2] && b[2] > view[0] && b[1] < view[3] && b[3] > view[1]);

  // Masken: eine für alles Land, dazu je Geländeart eine. Das Meer löscht nur Land, nicht die Geländeart darunter.
  const land = grab(size), lc = land.getContext("2d")!, masks = new Map<TerrainId, HTMLCanvasElement>(), ground = doc.base === "sea" ? "plain" : doc.base;
  if (doc.base !== "sea") { lc.fillRect(0, 0, size, size); const b = grab(size); b.getContext("2d")!.fillRect(0, 0, size, size); masks.set(doc.base, b); }
  world(lc);
  for (const { op, path: p } of near) {
    const t = op.t === "erase" ? doc.base : (op.t as TerrainId);
    lc.globalCompositeOperation = t === "sea" ? "destination-out" : "source-over"; lc.fill(p); if (t === "sea") continue;
    if (!masks.has(t)) masks.set(t, grab(size));
    for (const [id, cv] of masks) { const c = cv.getContext("2d")!; world(c); c.globalCompositeOperation = id === t ? "source-over" : "destination-out"; c.fill(p); }
  }
  lc.globalCompositeOperation = "destination-out"; for (const r of doc.routes ?? []) if (r.kind === "river") { const b = routeBox(r); if (b[0] < view[2] && b[2] > view[0] && b[1] < view[3] && b[3] > view[1]) lc.fill(riverBed(r)); }
  flat(lc);

  const tmp = grab(size), tc = tmp.getContext("2d")!, tint = (src: HTMLCanvasElement, col: string | CanvasPattern, inWorld = false) => { flat(tc); tc.globalCompositeOperation = "copy"; tc.drawImage(src, 0, 0); tc.globalCompositeOperation = "source-in"; tc.fillStyle = col; if (inWorld) { world(tc); tc.fillRect(view[0], view[1], n + 2, n + 2); flat(tc); } else tc.fillRect(0, 0, size, size); };
  const spread = (c: C, r: number, k: number) => { for (let i = 0; i < k; i++) c.drawImage(tmp, Math.cos((i / k) * 6.2832) * r * ppc, Math.sin((i / k) * 6.2832) * r * ppc); };

  // Meer mit Uferlinien: Das Land wird mehrmals vergrößert und eingefärbt übereinandergelegt
  o.setTransform(ppc, 0, 0, ppc, -x0 * ppc, -y0 * ppc); o.fillStyle = pattern(o, "sea", ppc); o.fillRect(x0, y0, n, n); flat(o);
  const shore = grab(size), sc = shore.getContext("2d")!, wet = doc.base === "sea" || near.some(({ op }) => op.t === "sea") || (doc.routes ?? []).some((r) => r.kind === "river");
  if (wet) {
    // Halbe Auflösung reicht für die weichen Wasserlinien und spart drei Viertel der Rechenzeit
    const hs = Math.ceil(size / 2), a = grab(hs), b = grab(hs), ac = a.getContext("2d")!, bc = b.getContext("2d")!;
    for (const [r, col] of [[0.74, "#6d9ba3"], [0.7, "#86b0b3"], [0.49, "#6d9ba3"], [0.45, "#98bebd"], [0.26, "#6b999f"], [0.215, "#aecdc6"]] as [number, string][]) {
      ac.globalCompositeOperation = "copy"; ac.drawImage(land, 0, 0, hs, hs); ac.globalCompositeOperation = "source-in"; ac.fillStyle = col; ac.fillRect(0, 0, hs, hs);
      for (let i = 0; i < 18; i++) bc.drawImage(a, (Math.cos((i / 18) * 6.2832) * r * ppc) / 2, (Math.sin((i / 18) * 6.2832) * r * ppc) / 2);
    }
    o.globalAlpha = 0.72; o.drawImage(b, -m, -m, size, size); o.globalAlpha = 1; release(a, b);
  }
  if (wet) { tint(land, "#33434a"); spread(sc, 0.036, 12); o.drawImage(shore, -m, -m); }

  // Land: erst jede Art etwas überstehend, damit am Ufer nichts durchscheint, dann mit weichen Übergängen
  sc.clearRect(0, 0, size, size); world(sc); sc.fillStyle = pattern(sc, ground, ppc); sc.fillRect(view[0], view[1], n + 2, n + 2); flat(sc);
  const order = REGION_TERRAINS.filter((t) => masks.has(t.id));
  for (const T of order) { tint(masks.get(T.id)!, pattern(tc, T.id, ppc), true); spread(sc, 0.34, 8); sc.drawImage(tmp, 0, 0); }
  const small = document.createElement("canvas"); small.width = small.height = Math.max(8, Math.round((n + MARGIN * 2) * 7)); const mc = small.getContext("2d")!;
  mc.imageSmoothingQuality = "high";
  for (const T of order) {
    mc.clearRect(0, 0, small.width, small.width); mc.drawImage(masks.get(T.id)!, 0, 0, small.width, small.width);
    flat(tc); tc.globalCompositeOperation = "copy"; tc.imageSmoothingQuality = "high"; tc.drawImage(small, 0, 0, size, size); tc.globalCompositeOperation = "source-in"; world(tc); tc.fillStyle = pattern(tc, T.id, ppc); tc.fillRect(view[0], view[1], n + 2, n + 2); flat(tc); sc.drawImage(tmp, 0, 0);
  }
  sc.globalCompositeOperation = "destination-in"; sc.drawImage(land, 0, 0); o.drawImage(shore, -m, -m);
  release(land, tmp, shore, ...masks.values());

  const wide: Box = [x0 - 1, y0 - 0.5, x0 + n + 1, y0 + n + 1.5];
  o.setTransform(ppc, 0, 0, ppc, -x0 * ppc, -y0 * ppc);
  for (const g of placeGlyphs(doc, wide, doc.ground.filter((op) => { const b = path(op).box; return b[0] < wide[2] && b[2] > wide[0] && b[1] < wide[3] && b[3] > wide[1]; }))) o.drawImage(stamp(g.k, g.v, ppc), g.x - BOXW / 2, g.y - 1.45, BOXW, BOXW);
  flat(o);
}

/* ---------- Schrift ---------- */

const GOTHIC = "'Grenze Gotisch Variable', serif", SANS = "'Alegreya Sans', sans-serif";
export const TEXTS: Record<string, { name: string; font: string; size: number; gap: number; col: string; halo: string; hint: string }> = {
  "t-title": { name: "Kartentitel", font: `600 100px ${GOTHIC}`, size: 1.25, gap: 0.02, col: "#3a2016", halo: "", hint: "Das Nebelreich" },
  "t-realm": { name: "Reich", font: `500 100px ${GOTHIC}`, size: 1, gap: 0.2, col: "#6d2a1e", halo: "rgba(246,236,208,.75)", hint: "Königreich" },
  "t-land": { name: "Landschaft", font: `500 100px ${GOTHIC}`, size: 0.6, gap: 0.05, col: "#33291f", halo: "rgba(246,238,214,.8)", hint: "Wald, Gebirge" },
  "t-water": { name: "Gewässer", font: `italic 700 100px ${SANS}`, size: 0.46, gap: 0.1, col: "#1d4857", halo: "rgba(205,226,220,.7)", hint: "Meer, Fluss" },
};
export const isText = (i: { def: string }) => i.def in TEXTS;
let meter: C | null = null;
const widths = new Map<string, number[]>();
function advance(def: string, text: string): number[] {
  const key = def + text; let w = widths.get(key); if (w) return w;
  meter ??= document.createElement("canvas").getContext("2d")!; const t = TEXTS[def]; meter.font = t.font;
  w = [...text].map((ch) => (meter!.measureText(ch).width / 100 + t.gap) * t.size); if (widths.size > 400) widths.clear(); widths.set(key, w); return w;
}
/** Maße eines Elements in Feldern, vor der Skalierung. Bei Schrift hängen sie vom Text ab. */
export function itemSize(i: Item): { w: number; h: number } {
  if (!isText(i)) { const d = prop(i.def); return { w: d?.w ?? 1, h: d?.h ?? 1 }; }
  const t = TEXTS[i.def], w = advance(i.def, i.label || "?").reduce((a, b) => a + b, 0) - t.gap * t.size; return i.def === "t-title" ? { w: w + 1.3, h: t.size * 1.35 } : { w: w + 0.1, h: t.size };
}
export function drawText(c: C, i: Item) {
  const t = TEXTS[i.def], text = i.label || "?", adv = advance(i.def, text), { w, h } = itemSize(i); c.save(); c.translate(i.x, i.y); c.rotate(i.rot); c.scale(i.s, i.s);
  if (i.def === "t-title") {
    const X = w / 2 - 0.3, H = h / 2; for (const s of [-1, 1]) { shape(c, [s * (X - 0.28), -H + 0.2, s * (X + 0.3), -H + 0.2, s * (X + 0.12), 0.1, s * (X + 0.3), H, s * (X - 0.28), H], "#cbb27f", 0.035); shape(c, [s * (X - 0.28), H, s * X, H - 0.17, s * (X - 0.28), H - 0.17], "#7d6338", 0.025); }
    shape(c, [-X, -H, X, -H, X, H - 0.17, -X, H - 0.17], "#f0e2bb", 0.045); shape(c, [-X + 0.08, -H + 0.08, X - 0.08, -H + 0.08, X - 0.08, H - 0.25, -X + 0.08, H - 0.25], null, 0.018, "#a2834c"); c.translate(0, -0.09);
  }
  // Der Schriftgrad steht in Hundertsteln, weil manche Browser winzige Schriften runden
  const k = t.size / 100; c.font = t.font; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.lineJoin = "round"; const total = adv.reduce((a, b) => a + b, 0) - t.gap * t.size, base = t.size * 0.3;
  for (const pass of t.halo ? [0, 1] : [1]) { let x = -total / 2; [...text].forEach((ch, n) => { c.save(); c.translate(x, base); c.scale(k, k); if (pass) { c.fillStyle = t.col; c.fillText(ch, 0, 0); } else { c.strokeStyle = t.halo; c.lineWidth = 15; c.strokeText(ch, 0, 0); } c.restore(); x += adv[n]; }); }
  c.restore();
}

/* ---------- Maßstab und Reise ---------- */

export const num = (n: number) => String(n >= 20 ? Math.round(n) : Math.round(n * 10) / 10).replace(".", ",");
const NICE = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
export function drawScaleBar(c: C, doc: MapDoc) {
  const r = doc.region!, { w, h } = worldSize(doc.grid), want = Math.min(6, w * 0.2) * r.per, part = [...NICE].reverse().find((x) => x * 2 <= want) ?? r.per / 2, L = part / r.per, x = 0.8, y = h - 0.75;
  c.save(); c.fillStyle = "rgba(243,231,198,.88)"; c.strokeStyle = INK; c.lineWidth = 0.035; c.beginPath(); c.roundRect(x - 0.4, y - 0.66, L * 2 + (r.unit === "mi" ? 2.1 : 1.5), 1.05, 0.08); c.fill(); c.stroke();
  for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? "#f6eccd" : INK; c.fillRect(x + (i * L) / 2, y, L / 2, 0.14); } c.lineWidth = 0.028; c.strokeRect(x, y, L * 2, 0.14);
  c.fillStyle = INK; c.textAlign = "center"; c.textBaseline = "alphabetic"; for (const i of [0, 1, 2]) { c.save(); c.translate(x + i * L, y - 0.13); c.scale(0.0036, 0.0036); c.font = `700 100px ${SANS}`; c.fillText(num(part * i), 0, 0); if (i === 2) { c.textAlign = "left"; c.fillText(` ${UNIT[r.unit]}`, c.measureText(num(part * i)).width / 2, 0); } c.restore(); }
  c.restore();
}
export const UNIT: Record<Region["unit"], string> = { km: "km", mi: "Meilen" };
/** Tagesreise zu Fuß nach den D&D-Regeln: 18, 24 oder 30 Meilen in acht Stunden. */
export const PACES = [["Vorsichtig", 18], ["Normal", 24], ["Eilig", 30]] as const;
export function travel(cells: number, r: Region, miles: number): string {
  const d = (cells * r.per) / (r.unit === "km" ? 1.609344 : 1) / miles; return d < 0.95 ? `${num(Math.max(0.1, d * 8))} Stunden` : `${num(d)} ${num(d) === "1" ? "Tag" : "Tage"}`;
}

/* ---------- Namen würfeln ---------- */

const NAMES: Record<string, [string[], string[]]> = {
  "t-title": [["Das Land ", "Die Küste ", "Die Marken ", "Das Reich "], ["der Nebel", "der tausend Türme", "am Rand der Welt", "des alten Königs", "der stillen Wasser", "unter dem Drachenmond"]],
  "t-realm": [["Al", "Bren", "Cor", "Dun", "Eld", "Fal", "Gar", "Hal", "Ker", "Mor", "Nor", "Sil", "Tar", "Val"], ["dor", "mark", "heim", "wyn", "andria", "gard", "thal", "oria", "reich", "mund"]],
  "t-land": [["Schatten", "Silber", "Wolfs", "Nebel", "Raben", "Donner", "Eisen", "Grau", "Drachen", "Dorn", "Winter", "Flüster"], ["wald", "berge", "höhen", "moor", "heide", "forst", "zinnen", "hügel", "grate", "senke"]],
  "t-water": [["Perlen", "Nebel", "Sturm", "Mond", "Kraken", "Silber", "Schwarz", "Gischt", "Salz", "Tränen"], ["meer", "bucht", "see", "sund", "fluss", "golf", "wasser", "fjord"]],
  place: [["Birken", "Hohen", "Alten", "Raben", "Stein", "Fähr", "Königs", "Eber", "Linden", "Grau", "Salz", "Wind", "Eichen", "Falken"], ["furt", "feld", "burg", "dorf", "brück", "hafen", "wacht", "grund", "tor", "stein", "rode", "stett"]],
};
export function rollName(kind: string): string { const [a, b] = NAMES[kind] ?? NAMES.place, r = (l: string[]) => l[Math.floor(Math.random() * l.length)]; return r(a) + r(b); }
