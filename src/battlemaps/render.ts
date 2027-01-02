import { cellPoly, gridPath, worldSize } from "./grid";
import { noise } from "./noise";
import { grab, release } from "./pool";
import { longShadow, paintSkin, prop, sprite, type PropDef } from "./props";
import { applySun, castOf, smear, type Cast } from "./sun";
import { drawWays } from "./ways";
import { drawScaleBar, drawText, isText, itemSize, REACH, regionPath, renderRegion } from "./region";
import { area } from "./rooms";
import { blendInto, SOFT } from "./blend";
import { allFloors, edgeOf, pattern, terrain, type Terrain } from "./textures";
import { layerState, softOf, type Door, type GroundOp, type Item, type MapDoc, type MapStyle, type Paint, type Pt, type TerrainId, type Wall, type WallStyle } from "./types";
import { drawStrips, STRIP, wallSkin } from "./wallskin";
import { doorPose, segments, wallRuns, type DoorPose } from "./walls";

type C = CanvasRenderingContext2D;
export type Box = [number, number, number, number];

/* ---------- Untergrund ---------- */

export function opBox(op: GroundOp): Box {
  const m = op.k === "stroke" ? op.w * 0.7 + 0.2 : op.k === "cells" ? 1.3 : 0.2;
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of op.k === "cells" ? op.cells : op.pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a - m, b - m, c + m, d + m];
}
export const hits = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

export function opPath(op: GroundOp, grid: MapDoc["grid"]): { path: Path2D; stroke: number } {
  const p = new Path2D();
  if (op.k === "cells") {
    // Hexfelder sind gestaucht adressiert, daher über das Polygon statt über die Indizes zeichnen.
    for (const [c, r] of op.cells) { cellPoly(grid.kind, c, r).forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v))); p.closePath(); }
    return { path: p, stroke: 0 };
  }
  if (op.k === "poly") {
    for (const [n, ring] of [op.pts, ...(op.holes ?? [])].entries()) {
      // Aussparungen laufen andersherum, dann bleiben sie beim Füllen frei
      const pts = n && area(ring) > 0 === area(op.pts) > 0 ? ring.slice().reverse() : ring; pts.forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v))); p.closePath();
    }
    return { path: p, stroke: 0 };
  }
  const rough = op.t === "erase" || terrain(op.t).rough;
  if (!rough) {
    if (op.pts.length === 1) { p.arc(op.pts[0][0], op.pts[0][1], op.w / 2, 0, 7); return { path: p, stroke: 0 }; }
    op.pts.forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v)));
    return { path: p, stroke: op.w };
  }
  const R = op.w / 2, step = Math.max(0.06, op.w * 0.16);
  const dot = (x: number, y: number) => { const r = R * (0.86 + 0.28 * noise(x * 1.7 + 50, y * 1.7 + 50)); p.moveTo(x + r, y); p.arc(x, y, r, 0, 6.2832); };
  dot(...op.pts[0]);
  for (let i = 1; i < op.pts.length; i++) {
    const [a, b] = [op.pts[i - 1], op.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) dot(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n);
  }
  return { path: p, stroke: 0 };
}

const pathCache = new WeakMap<GroundOp, { path: Path2D; stroke: number; box: Box }>();
export function cachedOp(op: GroundOp, { grid, region }: MapDoc) {
  let c = pathCache.get(op);
  if (!c && region) {
    const b = op.k === "cells" ? op.cells.flatMap(([x, y]) => cellPoly(grid.kind, x, y)) : op.pts, r = REACH + (op.k === "stroke" ? op.w / 2 : 0), x = b.map((q) => q[0]), y = b.map((q) => q[1]);
    pathCache.set(op, (c = { path: regionPath(op, grid), stroke: 0, box: [Math.min(...x) - r, Math.min(...y) - r, Math.max(...x) + r, Math.max(...y) + r] }));
  }
  if (!c) {
    c = { ...opPath(op, grid), box: opBox(op) };
    if (op.k === "cells" && op.cells.length) {
      const v = op.cells.flatMap(([a, b]) => cellPoly(grid.kind, a, b));
      c.box = [Math.min(...v.map((q) => q[0])) - 0.2, Math.min(...v.map((q) => q[1])) - 0.2, Math.max(...v.map((q) => q[0])) + 0.2, Math.max(...v.map((q) => q[1])) + 0.2];
    }
    pathCache.set(op, c);
  }
  return c;
}
export function drawOp(c: C, o: { path: Path2D; stroke: number }) {
  if (o.stroke) { c.lineWidth = o.stroke; c.lineCap = c.lineJoin = "round"; c.stroke(o.path); } else c.fill(o.path);
}


/** Rendert einen quadratischen Ausschnitt (n Felder) des Untergrunds in out. */
export function renderGround(doc: MapDoc, x0: number, y0: number, n: number, ppc: number, out: HTMLCanvasElement) {
  if (doc.region) { renderRegion(doc, x0, y0, n, ppc, out, (op) => cachedOp(op, doc)); return; }
  const soft = SOFT.battle[softOf(doc)], MARGIN = soft ? 1 : 0.5;
  const size = Math.round((n + MARGIN * 2) * ppc), m = Math.round(MARGIN * ppc);
  out.width = out.height = Math.round(n * ppc);
  const o = out.getContext("2d")!;
  const view: Box = [x0 - MARGIN, y0 - MARGIN, x0 + n + MARGIN, y0 + n + MARGIN];
  const world = (c: C, dx = 0, dy = 0) => c.setTransform(ppc, 0, 0, ppc, (MARGIN - x0) * ppc + dx, (MARGIN - y0) * ppc + dy);
  const masks = new Map<TerrainId, HTMLCanvasElement>();
  if (soft) { const b = grab(size); b.getContext("2d")!.fillRect(0, 0, size, size); masks.set(doc.base, b); }
  for (const op of doc.ground) {
    const p = cachedOp(op, doc);
    if (!hits(p.box, view)) continue;
    const t: TerrainId = op.t === "erase" ? doc.base : op.t;
    if (t !== doc.base && !masks.has(t)) masks.set(t, grab(size));
    for (const [id, cv] of masks) {
      const c = cv.getContext("2d")!; world(c);
      c.globalCompositeOperation = id === t ? "source-over" : "destination-out"; c.fillStyle = c.strokeStyle = "#000";
      drawOp(c, p);
    }
  }
  const paint = (c: C, id: TerrainId) => { world(c); c.fillStyle = pattern(c, id, ppc); c.fillRect(view[0], view[1], n + MARGIN * 2, n + MARGIN * 2); };
  o.setTransform(ppc, 0, 0, ppc, -x0 * ppc, -y0 * ppc);
  o.fillStyle = pattern(o, doc.base, ppc); o.fillRect(x0, y0, n, n);
  o.setTransform(1, 0, 0, 1, 0, 0);
  // Naturböden gehen ineinander über. Gebautes und Vertieftes behält seine Kante.
  const floors = allFloors(), melts = (T: Terrain) => !!soft && ((T.rough && !T.sunk) || T.id === doc.base);
  for (const id of masks.keys()) if (!floors.some((t) => t.id === id)) floors.push(terrain(id));
  if (soft) { const g = grab(size), gc = g.getContext("2d")!; paint(gc, doc.base); blendInto(gc, floors.filter(melts), masks, size, ppc, view[0], view[1], soft); o.drawImage(g, -m, -m); release(g); }
  for (const T of floors) {
    const mask = masks.get(T.id);
    if (!mask || melts(T)) continue;
    // Kontur: die eingefärbte Maske ringsum versetzt
    const tmp = grab(size), tc = tmp.getContext("2d")!;
    tc.setTransform(1, 0, 0, 1, 0, 0); tc.drawImage(mask, 0, 0); tc.globalCompositeOperation = "source-in"; const line = edgeOf(T); tc.fillStyle = line.color; tc.fillRect(0, 0, size, size);
    const e = line.w * ppc;
    for (let i = 0; i < 12; i++) o.drawImage(tmp, Math.cos(i * 0.5236) * e - m, Math.sin(i * 0.5236) * e - m);
    const mc = mask.getContext("2d")!;
    if (T.sunk) {
      // Schatten nach innen: die Umkehrung der Maske wirft ihn, die Maske beschneidet ihn
      const inv = tc; inv.globalCompositeOperation = "source-over"; inv.fillStyle = "#000"; inv.fillRect(0, 0, size, size);
      inv.globalCompositeOperation = "destination-out"; inv.drawImage(mask, 0, 0);
      mc.globalCompositeOperation = "source-in"; paint(mc, T.id);
      mc.setTransform(1, 0, 0, 1, 0, 0); mc.globalCompositeOperation = "source-atop";
      mc.shadowColor = T.sunk; mc.shadowBlur = 0.34 * ppc; { const s = castOf(doc), k = (0.127 * Math.max(0.7, Math.min(2.5, s.len)) * ppc) / (s.len || 1); mc.shadowOffsetX = s.dx * k; mc.shadowOffsetY = s.dy * k; }
      mc.drawImage(tmp, 0, 0); mc.shadowColor = "transparent"; mc.shadowBlur = mc.shadowOffsetX = mc.shadowOffsetY = 0;
    } else { mc.globalCompositeOperation = "source-in"; paint(mc, T.id); }
    o.drawImage(mask, -m, -m);
    release(tmp);
  }
  release(...masks.values());
}

/** Vorschau eines noch laufenden Pinselstrichs direkt in Weltkoordinaten. */
export function previewOp(c: C, op: GroundOp, doc: MapDoc, ppc: number) {
  const t: Paint = op.t === "erase" ? doc.base : op.t;
  c.fillStyle = c.strokeStyle = pattern(c, t, ppc);
  if (doc.region && op.k !== "poly") {
    // Während des Malens ohne natürliche Ränder, sonst käme das Zeichnen dem Stift nicht hinterher
    if (op.k === "stroke") { const p = new Path2D(); op.pts.forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v))); if (op.pts.length === 1) p.lineTo(op.pts[0][0] + 0.001, op.pts[0][1]); drawOp(c, { path: p, stroke: op.w }); return; }
  }
  drawOp(c, opPath(op, doc.grid));
}

/* ---------- Wände und Türen ---------- */

export interface WallDef { id: WallStyle; name: string; w: number; fill: string; line: string; joint?: string; low?: boolean; see?: boolean }
/** low: übliche Höhe beim Anwählen. see: auch in voller Höhe durchsichtig. */
export const WALLS: WallDef[] = [
  { id: "stone", name: "Mauer", w: 0.26, fill: "#a5a298", line: "#221e1f", joint: "rgba(48,46,45,.6)" },
  { id: "ruin", name: "Ruine", w: 0.3, fill: "#9a988c", line: "#26231f" },
  { id: "wood", name: "Holzwand", w: 0.18, fill: "#8d5f36", line: "#2b1a0d", joint: "rgba(52,30,13,.65)" },
  { id: "drystone", name: "Feldsteine", w: 0.28, fill: "#8f8a7c", line: "#2a2620", low: true },
  { id: "palisade", name: "Palisade", w: 0.24, fill: "#9a6b3e", line: "#2b1a0d" },
  { id: "fence", name: "Holzzaun", w: 0.12, fill: "#94683c", line: "#2b1a0d", low: true },
  { id: "iron", name: "Eisenzaun", w: 0.1, fill: "#5d646c", line: "#16181b", see: true },
  { id: "cave", name: "Felswand", w: 0.38, fill: "#4a464b", line: "#141216" },
  { id: "hedge", name: "Hecke", w: 0.46, fill: "#5f7d3a", line: "#25341a" },
];
const styleOf = (s: WallStyle) => WALLS.find((w) => w.id === s)!;

const wob = (x: number, y: number, a: number): Pt => [x + (noise(x * 2.3 + 9, y * 2.3 + 4) - 0.5) * a, y + (noise(x * 2.3 + 70, y * 2.3 + 31) - 0.5) * a];

function runPath(runs: ReturnType<typeof wallRuns>, style: WallStyle, ext: number): Path2D {
  const p = new Path2D(), organic = style === "cave" || style === "hedge";
  for (const r of runs) {
    let pts = r.pts.slice();
    if (!r.closed && !organic) {
      const push = (a: Pt, b: Pt): Pt => { const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + ((a[0] - b[0]) / L) * ext, a[1] + ((a[1] - b[1]) / L) * ext]; };
      if (r.freeA) pts[0] = push(pts[0], pts[1]);
      if (r.freeB) pts[pts.length - 1] = push(pts[pts.length - 1], pts[pts.length - 2]);
    }
    if (organic) {
      const src = r.closed ? [...pts, pts[0]] : pts, q: Pt[] = [];
      for (let i = 0; i + 1 < src.length; i++) {
        const [a, b] = [src[i], src[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3));
        for (let k = 0; k < n; k++) q.push(wob(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 0.22));
      }
      if (!r.closed) q.push(wob(...src[src.length - 1], 0.22));
      pts = q;
    }
    pts.forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v)));
    if (r.closed) p.closePath();
  }
  return p;
}

/** leaf: Türblätter mitzeichnen. Ohne sie bleibt der offene Rahmen, wenn Foundry das Blatt selbst bewegt. */
/** raw: ohne Stil und Schatten, als Vorlage für einen Bogen. */
export interface WallView { secret: boolean; leaf?: boolean; raw?: boolean; cast?: Cast }
type Runs = ReturnType<typeof wallRuns>;
const hash = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Geht die Züge in gleichmäßigen Schritten ab. ends: auch Anfang und Ende treffen, für Pfosten. */
function along(runs: Runs, step: number, ends: boolean, f: (x: number, y: number, ang: number) => void) {
  for (const r of runs) {
    const pts = r.closed ? [...r.pts, r.pts[0]] : r.pts;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let k = 0; k < n + (ends && !r.closed && i + 2 === pts.length ? 1 : 0); k++) { const t = ends ? k / n : (k + 0.5) / n; f(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ang); }
    }
  }
}

/** Wände aus Einzelteilen: Quader, Feldsteine, Pfähle, Pfosten. Alles hängt nur vom Ort ab und flackert daher nicht. */
function pieces(runs: Runs, s: WallDef): { body: Path2D; alt: Path2D; rail: Path2D | null; moss: Path2D | null } {
  const body = new Path2D(), alt = new Path2D(), rail = s.id === "fence" || s.id === "iron" ? runPath(runs, s.id, 0) : null, moss = s.id === "ruin" ? new Path2D() : null;
  const block = (p: Path2D, x: number, y: number, w: number, h: number, a: number, rough: number) => {
    const c = Math.cos(a), q = Math.sin(a), n = 8;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) * (Math.PI / 4), k = 1 - rough * hash(x * 3 + i, y * 5), px = Math.max(-1, Math.min(1, Math.cos(t) * 1.25)) * (w / 2) * k, py = Math.max(-1, Math.min(1, Math.sin(t) * 1.25)) * (h / 2) * k; const X = x + px * c - py * q, Y = y + px * q + py * c; i ? p.lineTo(X, Y) : p.moveTo(X, Y); }
    p.closePath();
  };
  // Gebrochener Quader: vier Ecken, davon höchstens eine abgeschlagen
  const ashlar = (p: Path2D, x: number, y: number, w: number, h: number, a: number) => {
    const c = Math.cos(a), q = Math.sin(a), chip = Math.floor(hash(y, x * 2) * 6), to = (u: number, v: number, first = false) => { const X = x + u * w * c - v * h * q, Y = y + u * w * q + v * h * c; first ? p.moveTo(X, Y) : p.lineTo(X, Y); };
    ([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as Pt[]).forEach(([u, v], i) => {
      const j = 1 - 0.14 * hash(x + i, y * 3); if (i !== chip) { to(u * j, v * j, !i); return; }
      const along = i % 2 === 0; to(along ? u : u * 0.45, along ? v * 0.3 : v, !i); to(along ? u * 0.45 : u, along ? v : v * 0.3);
    });
    p.closePath();
  };
  const disc = (p: Path2D, x: number, y: number, r: number) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, 6.2832); };
  if (s.id === "ruin") along(runs, 0.34, false, (x, y, a) => {
    // Fehlende Steine lassen die Kante ausbrechen, ein schmaler Rest bleibt stehen: Die Wand sperrt in Foundry ja weiter
    const u = hash(x, y), v = hash(y + 3, x), worn = u < 0.24, nx = -Math.sin(a), ny = Math.cos(a), off = (v - 0.5) * (worn ? 0.16 : 0.05);
    ashlar(u < 0.6 ? body : alt, x + nx * off, y + ny * off, worn ? 0.24 : 0.33, worn ? 0.15 : 0.25 + v * 0.07, a + (v - 0.5) * (worn ? 0.6 : 0.08));
    if (v < 0.3) { const side = u < 0.5 ? -1 : 1, d = 0.27 + u * 0.22; ashlar(alt, x + nx * d * side, y + ny * d * side, 0.09 + v * 0.22, 0.08 + u * 0.09, u * 6); }
    if (v > 0.72) disc(moss!, x + nx * off + (u - 0.5) * 0.12, y + ny * off, 0.05 + u * 0.05);
  });
  else if (s.id === "drystone") along(runs, 0.21, false, (x, y, a) => { const u = hash(x, y), v = hash(y + 7, x); for (const side of [-1, 1]) block((side > 0) === u < 0.5 ? body : alt, x - Math.sin(a) * 0.068 * side + (v - 0.5) * 0.05, y + Math.cos(a) * 0.068 * side + (u - 0.5) * 0.05, 0.2 + u * 0.05, 0.14 + v * 0.04, a + (u - 0.5) * 0.5, 0.22); });
  else if (s.id === "palisade") along(runs, 0.21, true, (x, y) => { const u = hash(x, y); disc(u < 0.5 ? body : alt, x + (u - 0.5) * 0.03, y + (hash(y, x) - 0.5) * 0.03, 0.105 + u * 0.018); });
  else { along(runs, 1, true, (x, y, a) => block(body, x, y, s.id === "iron" ? 0.17 : 0.18, s.id === "iron" ? 0.17 : 0.18, a, 0.04)); if (s.id === "iron") along(runs, 0.2, false, (x, y) => disc(alt, x, y, 0.042)); }
  return { body, alt, rail, moss };
}
/** Muster von Fels und Hecke in Weltkoordinaten. */
function fillPattern(c: C, levels: { img: HTMLCanvasElement }[]): CanvasPattern {
  const t = c.getTransform(), need = Math.hypot(t.a, t.b) * STRIP * 0.9, img = levels.reduce((a, l) => (l.img.width >= need ? l : a), levels[0]).img, p = c.createPattern(img, "repeat")!; p.setTransform(new DOMMatrix().scale(STRIP / img.width)); return p;
}
const STAMPED: WallStyle[] = ["ruin", "drystone", "palisade", "fence", "iron"];

/** Lange Wandschatten: einmal deckend zeichnen, in die Länge ziehen, dann als Ganzes durchscheinend auflegen. */
let sheet: HTMLCanvasElement | null = null;
function longWalls(c: C, s: Cast, tall: number, draw: (q: C) => void) {
  const m = c.getTransform(), W = c.canvas.width, H = c.canvas.height, f = Math.min(0.5, 1600 / Math.max(W, H)), cw = Math.ceil(W * f), ch = Math.ceil(H * f), cv = (sheet ??= document.createElement("canvas")); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const q = cv.getContext("2d")!; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = "source-over"; q.clearRect(0, 0, cw, ch); q.setTransform(m.a * f, 0, 0, m.d * f, m.e * f, m.f * f); q.strokeStyle = q.fillStyle = "#000"; draw(q);
  smear(q, s.dx * tall * m.a * f, s.dy * tall * m.d * f); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = "source-in"; q.fillStyle = "#0e0a10"; q.fillRect(0, 0, cv.width, cv.height);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingQuality = "high"; c.globalAlpha = 0.36 * s.a; c.drawImage(cv, 0, 0, cv.width / f, cv.height / f); c.restore();
}

export function drawWalls(c: C, walls: Wall[], doors: Door[], opt: WallView) {
  const posed = doors.map((d) => ({ d, p: doorPose(d, walls) })).filter((x): x is { d: Door; p: DoorPose } => !!x.p);
  // Auf der Karte für die Spielenden sieht eine Geheimtür aus wie durchgehende Wand.
  const cuts = posed.filter((x) => x.d.kind !== "secret").map((x) => x.p);
  // Halbhohe zuerst: Wo sie auf eine hohe Wand stoßen, liegt die hohe oben.
  for (const low of [true, false]) {
    const groups = WALLS.map((s) => ({ s, path: new Path2D(), runs: [] as Runs, any: false }));
    for (const w of walls) {
      if (!!w.low !== low) continue;
      const g = groups.find((q) => q.s.id === w.style)!, r = wallRuns(w, cuts); g.any = true;
      g.runs.push(...r); if (!STAMPED.includes(w.style)) g.path.addPath(runPath(r, w.style, g.s.w / 2));
    }
    const organic = (s: WallStyle) => s === "cave" || s === "hedge", k = low ? 0.8 : 1;
    const pen = (s: WallStyle) => { c.lineCap = organic(s) ? "round" : "butt"; c.lineJoin = organic(s) ? "round" : "miter"; c.miterLimit = 4; };
    const skinOf = (s: WallStyle) => (opt.raw ? undefined : wallSkin(s)), all = groups.flatMap((g) => g.runs), strips = groups.flatMap((g) => { const skin = g.any && !organic(g.s.id) ? skinOf(g.s.id) : undefined; return skin ? [{ s: g.s, runs: g.runs, skin }] : []; }), bare = (g: { s: WallDef; any: boolean }) => g.any && !strips.some((x) => x.s === g.s);
    const lines = groups.filter((g) => bare(g) && !STAMPED.includes(g.s.id)), stamped = groups.filter((g) => bare(g) && STAMPED.includes(g.s.id)).map((g) => ({ s: g.s, p: pieces(g.runs, g.s) }));
    // Die Höhe zeigt sich am Schatten
    const outline = (q: C, mode: "shadow" | "full") => {
      for (const g of lines) { q.lineCap = organic(g.s.id) ? "round" : "butt"; q.lineJoin = organic(g.s.id) ? "round" : "miter"; q.miterLimit = 4; q.lineWidth = g.s.w * k + 0.08; q.stroke(g.path); }
      for (const { p } of stamped) { q.fill(p.body); q.fill(p.alt); if (p.rail) { q.lineWidth = 0.08; q.stroke(p.rail); } }
      for (const x of strips) drawStrips(q, x.runs, x.s.id, x.skin, x.s.w, k, mode, all);
    };
    if (!opt.raw && opt.cast?.swept) { if (groups.some((g) => g.any)) longWalls(c, opt.cast, low ? 0.071 : 0.156, (q) => outline(q, "full")); }
    else if (!opt.raw) { c.save(); c.translate(low ? 0.045 : 0.1, low ? 0.055 : 0.12); c.strokeStyle = c.fillStyle = "rgba(14,10,16,.32)"; outline(c, "shadow"); c.restore(); }
    for (const g of lines) { pen(g.s.id); c.strokeStyle = skinOf(g.s.id)?.edge ?? g.s.line; c.lineWidth = g.s.w * k + 0.08; c.stroke(g.path); }
    for (const g of lines) {
      pen(g.s.id); c.lineWidth = g.s.w * k;
      const skin = skinOf(g.s.id); if (skin) { c.strokeStyle = fillPattern(c, skin.levels); c.stroke(g.path); continue; }
      c.strokeStyle = g.s.fill; c.stroke(g.path);
      if (low) { c.strokeStyle = "rgba(255,250,235,.2)"; c.stroke(g.path); }
      if (g.s.joint) {
        c.strokeStyle = g.s.joint; c.lineCap = "butt"; c.setLineDash([0.03, g.s.id === "wood" ? 0.72 : 0.42]); c.stroke(g.path); c.setLineDash([]);
      } else {
        c.strokeStyle = g.s.id === "hedge" ? "rgba(150,176,88,.75)" : "rgba(120,113,120,.55)"; c.lineWidth = g.s.w * k * 0.36; c.setLineDash([0.12, 0.17]); c.stroke(g.path); c.setLineDash([]);
      }
    }
    for (const mode of ["full", "core"] as const) for (const x of strips) if (mode === "full" || !STAMPED.includes(x.s.id)) drawStrips(c, x.runs, x.s.id, x.skin, x.s.w, k, mode, all);
    for (const { s, p } of stamped) {
      c.lineJoin = "round"; c.lineCap = "butt"; c.strokeStyle = s.line;
      if (p.rail) { const w = s.id === "iron" ? 0.035 : 0.085; c.lineWidth = w + 0.05; c.stroke(p.rail); c.strokeStyle = s.fill; c.lineWidth = w; c.stroke(p.rail); if (s.id === "fence") { c.strokeStyle = s.line; c.lineWidth = 0.014; c.stroke(p.rail); } c.strokeStyle = s.line; }
      c.lineWidth = s.id === "iron" ? 0.035 : 0.065; c.stroke(p.alt); c.stroke(p.body);
      c.fillStyle = s.fill; c.fill(p.body); c.fill(p.alt); c.fillStyle = s.id === "iron" ? "rgba(255,255,255,.2)" : "rgba(255,248,225,.17)"; c.fill(p.alt);
      if (low && s.id !== "fence") { c.fillStyle = "rgba(255,250,235,.12)"; c.fill(p.body); c.fill(p.alt); }
      if (s.id === "palisade") { c.lineWidth = 0.014; c.strokeStyle = "rgba(52,30,13,.7)"; const m = new Path2D(); along(groups.find((g) => g.s === s)!.runs, 0.21, true, (x, y) => { m.moveTo(x + 0.045, y); m.arc(x, y, 0.045, 0, 6.2832); }); c.stroke(m); }
      if (p.moss) { c.fillStyle = "rgba(96,122,58,.75)"; c.fill(p.moss); }
    }
  }
  for (const { d, p } of posed) drawDoor(c, d, p, Math.max(0.16, styleOf(walls.find((w) => w.id === d.wall)!.style).w), opt);
}

function drawDoor(c: C, d: Door, p: DoorPose, ww: number, opt: WallView) {
  if (d.kind === "secret" && !opt.secret) return;
  c.save(); c.translate(p.x, p.y); c.rotate(p.ang);
  const h = p.half;
  if (d.kind === "secret") {
    c.setLineDash([0.1, 0.07]); c.strokeStyle = "#e0b040"; c.lineWidth = 0.055; c.strokeRect(-h, -ww / 2 - 0.03, h * 2, ww + 0.06); c.setLineDash([]);
    c.restore(); return;
  }
  for (const s of [-1, 1]) { c.save(); c.translate(s * h, 0); post(c, ww + 0.1); c.restore(); }
  if (opt.leaf === false && moves(d)) { c.restore(); return; }
  if (d.kind === "door" || d.kind === "double") {
    const leaves = d.kind === "double" ? [[-h, 1], [h, -1]] : [[-h, 1]], len = d.kind === "double" ? h : h * 2;
    for (const [x, dir] of leaves) {
      c.save(); c.translate(x, 0); c.scale(dir, 1); if (d.open) c.rotate(-1.35);
      leaf(c, d.kind, len);
      c.restore();
    }
  } else if (d.kind === "window") {
    c.translate(-h, 0); glass(c, h * 2);
  } else if (d.kind === "grate") {
    // Ein offenes Gitter steckt seitlich in der Wand, nur der Anfang schaut heraus
    c.translate(-h, 0); if (d.open) c.scale(0.16, 1); leaf(c, d.kind, h * 2);
  }
  c.restore();
}

/** Türen, deren Blatt Foundry selbst bewegt. Geheimtüren bleiben unsichtbar. */
export const moves = (d: Door) => d.kind === "door" || d.kind === "double" || d.kind === "grate";
/** Zeichnet das Stilbild eines ein Feld langen Teils auf die Länge len, Anfang im Ursprung. */
function stretched(c: C, id: string, len: number): boolean { c.save(); c.translate(len / 2, 0); c.scale(len, 1); const done = paintSkin(id, c); c.restore(); return done; }
const slab = (c: C, x: number, y: number, w: number, h: number, f: string, lw: number) => { c.beginPath(); c.roundRect(x, y, w, h, 0.02); c.fillStyle = f; c.fill(); c.strokeStyle = "#231811"; c.lineWidth = lw; c.stroke(); };
/** Türpfosten, quer zur Wand h Felder tief. */
export function post(c: C, h: number, raw = false) {
  if (!raw) { c.save(); c.scale(1, h / 0.36); const done = paintSkin("d-frame", c); c.restore(); if (done) return; }
  slab(c, -0.06, -h / 2, 0.12, h, "#77716a", 0.035);
}
export function glass(c: C, len: number, raw = false) {
  if (!raw && stretched(c, "d-window", len)) return;
  slab(c, 0.06, -0.06, len - 0.12, 0.12, "#a9cdd4", 0.03); c.beginPath(); c.moveTo(len / 2, -0.06); c.lineTo(len / 2, 0.06); c.stroke();
}
/** Ein Türblatt der Länge len, Angel im Ursprung. */
export function leaf(c: C, kind: Door["kind"], len: number, raw = false) {
  if (!raw && stretched(c, `d-${kind}`, len)) return;
  c.strokeStyle = "#231811";
  if (kind === "grate") {
    c.lineWidth = 0.05; c.beginPath(); c.moveTo(0, 0); c.lineTo(len, 0); c.stroke();
    const n = Math.max(3, Math.round(len * 4.5)); for (let i = 0; i < n; i++) { c.beginPath(); c.arc(0.1 + ((len - 0.2) * i) / (n - 1), 0, 0.048, 0, 7); c.fillStyle = "#6a7078"; c.fill(); c.lineWidth = 0.024; c.stroke(); }
    return;
  }
  c.beginPath(); c.roundRect(0.05, -0.075, len - (kind === "double" ? 0.06 : 0.1), 0.15, 0.02); c.fillStyle = "#a06a38"; c.fill(); c.lineWidth = 0.04; c.stroke();
  c.fillStyle = "#4b4f54"; for (const q of [0.18, 0.72]) c.fillRect(0.05 + (len - 0.12) * q, -0.075, 0.05, 0.15);
  c.fillStyle = "#dcae45"; c.beginPath(); c.arc(len - 0.17, 0, 0.035, 0, 7); c.fill();
}
/** Farbstimmung und Tageszeit einer Karte. dim: Helligkeit einrechnen. */
export type Mood = Pick<MapDoc, "sun"> & { style?: MapStyle; dim?: boolean };
/** Türblatt als freigestelltes Bild, genau so lang wie das Wandstück. Die Angel liegt links. */
export function renderLeaf(kind: Door["kind"], len: number, ppc: number, look: Mood = {}): HTMLCanvasElement {
  const cv = document.createElement("canvas"), W = (cv.width = Math.round(len * ppc)), H = (cv.height = Math.round(0.3 * ppc)), c = cv.getContext("2d")!;
  const put = () => { c.setTransform(W / len, 0, 0, ppc, 0, H / 2); leaf(c, kind, len); c.setTransform(1, 0, 0, 1, 0, 0); };
  put(); if ((look.style && look.style !== "paint") || look.sun) { const alpha = document.createElement("canvas"); alpha.width = W; alpha.height = H; alpha.getContext("2d")!.drawImage(cv, 0, 0); applyStyle(c, look.style, W, H); applySun(c, look, W, H, look.dim); c.globalCompositeOperation = "destination-in"; c.drawImage(alpha, 0, 0); }
  return cv;
}

/* ---------- Elemente ---------- */

/** Schattenrichtung aus Sicht eines gedrehten oder gespiegelten Elements. */
function local(it: Pick<Item, "rot" | "flip">, s: Cast, tall: number): [number, number] {
  const c = Math.cos(it.rot), n = Math.sin(it.rot), x = (s.dx * c + s.dy * n) * tall, y = (-s.dx * n + s.dy * c) * tall; return [it.flip ? -x : x, y];
}
export function drawItem(c: C, it: Item, ppc: number, label = true, cast?: Cast) {
  if (isText(it)) { drawText(c, it); return; }
  const d = prop(it.def);
  if (!d) return;
  const s = sprite(d, ppc * it.s), put = (img: HTMLCanvasElement, dx: number, dy: number) => {
    c.save(); c.translate(it.x + dx, it.y + dy); c.rotate(it.rot); c.scale(it.s * (it.flip ? -1 : 1), it.s); c.drawImage(img, -s.w / 2, -s.h / 2, s.w, s.h); c.restore();
  };
  if (cast?.swept) {
    const [x, y] = local(it, cast, d.tall * 1.28), l = longShadow(d, ppc * it.s, x, y);
    if (l) { c.save(); c.translate(it.x, it.y); c.rotate(it.rot); c.scale(it.s * (it.flip ? -1 : 1), it.s); c.globalAlpha = 0.34 * cast.a; c.drawImage(l.img, -l.w / 2, -l.h / 2, l.w, l.h); c.restore(); }
  } else if (s.shadow) { const a = c.globalAlpha; c.globalAlpha = 0.3 * a; put(s.shadow, d.tall * 0.8 * it.s, d.tall * it.s); c.globalAlpha = a; }
  put(s.img, 0, 0);
  if (label) drawLabel(c, it);
}
function drawLabel(c: C, it: Item) {
  const d = prop(it.def);
  if (d && it.label) {
    const place = d.cat === "Orte" || d.cat === "Landschaft", y = it.y + (d.h / 2) * it.s + (place ? 0.2 : 0.14);
    c.font = `700 ${place ? 0.4 : 0.27}px 'Alegreya Sans', sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    c.lineJoin = "round"; c.strokeStyle = "rgba(244,239,222,.94)"; c.lineWidth = 0.1; c.strokeText(it.label, it.x, y); c.fillStyle = "#241c18"; c.fillText(it.label, it.x, y);
  }
}

/*
 * Farbstimmungen liegen als Farbschichten über der fertigen Karte. Damit greifen sie auch bei
 * importierten Bildern und ziehen Elemente aus verschiedenen Quellen optisch zusammen.
 */
export const STYLES: { id: MapStyle; name: string; steps: [GlobalCompositeOperation, string][] }[] = [
  { id: "paint", name: "Natürlich", steps: [] },
  { id: "parchment", name: "Pergament", steps: [["saturation", "hsl(0 0% 50%)"], ["screen", "#5a544b"], ["multiply", "#f0dcb0"]] },
  { id: "moon", name: "Mondnacht", steps: [["saturation", "hsl(0 0% 50% / .6)"], ["multiply", "#7688b8"]] },
  { id: "grim", name: "Düster", steps: [["saturation", "hsl(0 0% 50% / .5)"], ["multiply", "#b99a86"]] },
];
export function applyStyle(c: C, style: MapStyle | undefined, w: number, h: number) {
  const s = STYLES.find((x) => x.id === style); if (!s?.steps.length) return;
  c.save(); for (const [op, col] of s.steps) { c.globalCompositeOperation = op; c.fillStyle = col; c.fillRect(0, 0, w, h); } c.restore();
}

export interface SceneOptions { grid: boolean; secret: boolean; static: boolean; objects: boolean; creatures: boolean; leaf?: boolean; dim?: boolean }

/** Alles über dem Untergrund, in Weltkoordinaten. */
export function drawScene(c: C, doc: MapDoc, o: SceneOptions, view: Box, ppc: number) {
  if (o.grid && doc.grid.kind !== "none") {
    const g = gridPath(doc.grid, ...view);
    c.lineCap = "butt"; c.strokeStyle = "rgba(250,246,230,.16)"; c.lineWidth = Math.max(0.045, 2.4 / ppc); c.stroke(g);
    c.strokeStyle = "rgba(18,14,20,.42)"; c.lineWidth = Math.max(0.018, 1 / ppc); c.stroke(g);
  }
  const cast = castOf(doc), seen = (i: Item) => { const d = itemSize(i), r = Math.hypot(Math.max(d.w, (i.label?.length ?? 0) * 0.2), d.h) * i.s * 0.6 + 0.6 + cast.len * 0.25 * i.s; return hits([i.x - r, i.y - r, i.x + r, i.y + r], view); };
  // Straßen und Schrift folgen ihrer Ebene, auch im Export: So entsteht eine Karte ohne Namen für die Spielenden
  const names = layerState(doc, "labels").visible;
  if (layerState(doc, "routes").visible) {
    // Straßen über Pfaden, Grenzen zuoberst. Flüsse gehören zum Gelände.
    if (doc.routes?.length) drawWays(c, doc.routes, view, layerState(doc, "ground").visible);
  }
  if (o.static) {
    drawWalls(c, doc.walls, doc.doors, { secret: o.secret, leaf: o.leaf, cast }); for (const i of doc.items) if (i.layer === "static" && !isText(i) && seen(i)) drawItem(c, i, ppc, !doc.region, cast);
    if (doc.region?.bar) drawScaleBar(c, doc);
  }
  if (names) for (const i of doc.items) if (seen(i)) { if (isText(i)) drawItem(c, i, ppc); else if (doc.region && o.static && i.layer === "static") drawLabel(c, i); }
  if (o.objects) for (const i of doc.items) if (i.layer === "objects" && seen(i)) drawItem(c, i, ppc, true, cast);
  // Kreaturen bleiben ungefärbt, damit sie in jedem Stil gut zu erkennen sind
  const { w, h } = worldSize(doc.grid); applyStyle(c, doc.style, w, h);
  if (o.creatures) for (const i of doc.items) if (i.layer === "creatures" && seen(i)) drawItem(c, i, ppc, true, cast);
  applySun(c, doc, w, h, o.dim);
}

/**
 * Einzelnes Element als freigestelltes Bild, für bewegliche Tiles. Ohne Tageszeit liegt der Schatten ringsum, damit er beim
 * Drehen stimmt. Mit Tageszeit fällt er in die Richtung der Karte, dafür braucht jede Drehung ihr eigenes Bild.
 */
export function renderProp(id: string, ppc: number, look: Mood = {}, pose: Pick<Item, "rot" | "flip"> = { rot: 0, flip: false }): { cv: HTMLCanvasElement; w: number; h: number } {
  const d = prop(id)!, s = sprite(d, ppc), k = s.img.width / s.w, cast = castOf(look), l = cast.swept ? longShadow(d, ppc, ...local(pose, cast, d.tall * 1.28)) : null, w = l?.w ?? s.w, h = l?.h ?? s.h;
  const cv = document.createElement("canvas"), W = (cv.width = Math.round(w * k)), H = (cv.height = Math.round(h * k)), c = cv.getContext("2d")!, x = (W - s.img.width) / 2, y = (H - s.img.height) / 2;
  c.drawImage(s.img, x, y); applyStyle(c, look.style, W, H); applySun(c, look, W, H, look.dim); c.globalCompositeOperation = "destination-in"; c.drawImage(s.img, x, y); c.globalCompositeOperation = "destination-over";
  if (l) { c.globalAlpha = 0.34 * cast.a; c.drawImage(l.img, 0, 0, W, H); }
  else if (s.shadow) { const r = (0.06 * W) / s.w; c.globalAlpha = 0.07; for (let i = 0; i < 8; i++) c.drawImage(s.shadow, Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r); }
  return { cv, w, h };
}

/** Figur als Token: bis an den Rand, ohne Schatten. px ist die längere Seite. */
export function renderToken(d: PropDef, px: number): HTMLCanvasElement {
  const cv = document.createElement("canvas"), n = Math.max(d.w, d.h), k = px / n, c = cv.getContext("2d")!; cv.width = cv.height = px;
  c.imageSmoothingQuality = "high"; c.setTransform(k, 0, 0, k, px / 2, px / 2); if (!paintSkin(d.id, c)) d.draw(c); return cv;
}

/** Ganze Karte in ein Bild. Der Untergrund entsteht kachelweise, das schont den Speicher auf dem iPhone. */
export function renderMap(doc: MapDoc, ppc: number, o: SceneOptions & { ground?: boolean }): HTMLCanvasElement {
  const { w, h } = worldSize(doc.grid), cv = document.createElement("canvas");
  cv.width = Math.round(w * ppc); cv.height = Math.round(h * ppc);
  const c = cv.getContext("2d")!;
  if (o.ground !== false) {
    const n = Math.max(1, Math.floor(768 / ppc)), tile = document.createElement("canvas");
    for (let y = 0; y < h; y += n) for (let x = 0; x < w; x += n) { renderGround(doc, x, y, n, ppc, tile); c.drawImage(tile, x * ppc, y * ppc); }
  }
  c.setTransform(ppc, 0, 0, ppc, 0, 0);
  drawScene(c, doc, o, [0, 0, w, h], ppc);
  return cv;
}

export function wallBox(w: Wall): Box {
  const xs = segments(w).flatMap(([a, b]) => [a[0], b[0]]), ys = segments(w).flatMap(([a, b]) => [a[1], b[1]]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
