import { drawRoute, INK, riverBed, riverHalf, routeBox, routeLine } from "./region";
import { CROSS_KINDS, type CrossKind, type Pt, type Route } from "./types";

/*
 * Kreuzungen, Brücken und Furten. Sie stehen nicht in der Karte, sondern ergeben sich aus dem Verlauf der Wege.
 * Gespeichert wird nur, was jemand am Übergang umgestellt hat (Route.over).
 */
type C = CanvasRenderingContext2D;
type Box = [number, number, number, number];
/** Übergang über einen Fluss. key gilt innerhalb der Straße: Fluss und wievielte Querung. */
export interface Crossing { id: string; road: string; key: string; kind: CrossKind; x: number; y: number; ang: number; len: number; trail: boolean }
/** side: Einmündung oder Gabelung, dort genügt der Belag ohne Verbreiterung. */
export interface Joint { x: number; y: number; trail: boolean; side: boolean }

const land = (r: Route) => r.kind === "road" || r.kind === "trail";
const meet = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const gap = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
interface Hit { p: Pt; /** Strecke bis hierher */ s: number; i: number; j: number }

/** Alle Schnittpunkte zweier Linien, der ersten nach geordnet. */
export function cuts(a: Pt[], b: Pt[]): Hit[] {
  const out: Hit[] = []; let s = 0;
  for (let i = 1; i < a.length; i++) {
    const p = a[i - 1], q = a[i], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]);
    for (let j = 1; j < b.length; j++) {
      const u = b[j - 1], v = b[j]; if ((u[0] < x0 && v[0] < x0) || (u[0] > x1 && v[0] > x1) || (u[1] < y0 && v[1] < y0) || (u[1] > y1 && v[1] > y1)) continue;
      const ex = v[0] - u[0], ey = v[1] - u[1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-12) continue;
      const t = ((u[0] - p[0]) * ey - (u[1] - p[1]) * ex) / d, w = ((u[0] - p[0]) * dy - (u[1] - p[1]) * dx) / d;
      if (t >= 0 && t < 1 && w >= 0 && w < 1) out.push({ p: [p[0] + dx * t, p[1] + dy * t], s: s + L * t, i, j });
    }
    s += L;
  }
  return out.sort((x, y) => x.s - y.s);
}
/** Nächster Punkt auf einer Linie. */
export function onLine(p: Pt, l: Pt[]): { p: Pt; d: number } {
  let best = { p: l[0], d: Infinity };
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], dx = l[i][0] - a[0], dy = l[i][1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), q: Pt = [a[0] + dx * t, a[1] + dy * t], d = gap(p, q);
    if (d < best.d) best = { p: q, d };
  }
  return best;
}
/** Punkt auf einer Straße, an dem ein neuer Weg anschließt. Enden gehen vor, damit Straßen sauber weiterlaufen. */
export function joinAt(p: Pt, routes: Route[], tol: number): Pt | null {
  let best: { p: Pt; d: number } | null = null;
  for (const r of routes) if (land(r)) {
    const l = routeLine(r);
    for (const e of [l[0], l[l.length - 1]]) { const d = gap(e, p) * 0.6; if (d < tol * 0.6 && (!best || d < best.d)) best = { p: e, d }; }
    const n = onLine(p, l); if (n.d < tol && (!best || n.d < best.d)) best = n;
  }
  return best && [best.p[0], best.p[1]];
}
/** Richtung einer Linie um das Segment i, über ein Stück gemittelt, damit eine Brücke nicht nach einem Zittern der Hand ausgerichtet ist. */
function heading(l: Pt[], i: number, c: Pt): number {
  let a = i - 1, b = i; while (a > 0 && gap(l[a], c) < 0.22) a--; while (b < l.length - 1 && gap(l[b], c) < 0.22) b++;
  return Math.atan2(l[b][1] - l[a][1], l[b][0] - l[a][0]);
}

type Raw = Omit<Crossing, "id" | "road" | "key" | "kind" | "trail">;
const pairs = new WeakMap<Route, WeakMap<Route, Raw[]>>();
/** Je Straße und Fluss gemerkt: Beim Verschieben wird nur neu gerechnet, was sich bewegt. */
function over(road: Route, river: Route): Raw[] {
  let m = pairs.get(road); if (!m) pairs.set(road, (m = new WeakMap())); let out = m.get(river); if (out) return out;
  out = [];
  if (meet(routeBox(road), routeBox(river))) {
    const a = routeLine(road), b = routeLine(river), hits = cuts(a, b);
    // Schlängelt sich der Fluss mehrfach unter derselben Stelle durch, überspannt eine Brücke alles
    for (let i = 0; i < hits.length;) {
      let k = i; while (k + 1 < hits.length && hits[k + 1].s - hits[k].s < 0.55) k++;
      const f = hits[i], g = hits[k], mid = hits[(i + k) >> 1], c: Pt = [(f.p[0] + g.p[0]) / 2, (f.p[1] + g.p[1]) / 2], ang = heading(a, mid.i, mid.p), w = heading(b, mid.j, mid.p);
      out.push({ x: c[0], y: c[1], ang, len: Math.min(1.6, gap(f.p, g.p) + (2 * riverHalf(river, mid.j / (b.length - 1))) / Math.max(0.45, Math.abs(Math.sin(ang - w))) + 0.2) }); i = k + 1;
    }
  }
  m.set(river, out); return out;
}
const known = new WeakMap<Route[], Crossing[]>();
export function crossings(routes: Route[]): Crossing[] {
  let out = known.get(routes); if (out) return out;
  out = []; const rivers = routes.filter((r) => r.kind === "river");
  for (const r of routes) if (land(r)) for (const f of rivers) over(r, f).forEach((o, n) => {
    const key = `${f.id}:${n}`; out!.push({ ...o, id: `${r.id}|${key}`, road: r.id, key, trail: r.kind === "trail", kind: r.over?.[key] ?? (r.kind === "trail" ? "ford" : "bridge") });
  });
  known.set(routes, out); return out;
}

const nodes = new WeakMap<Route[], Joint[]>();
/** Wo sich gleichartige Wege schneiden, einmünden oder zu dritt enden. Zwei Enden aneinander sind nur eine Verlängerung. */
export function joints(routes: Route[]): Joint[] {
  let out = nodes.get(routes); if (out) return out;
  out = []; const all = out, add = (p: Pt, trail: boolean, side = true) => { if (!all.some((q) => q.trail === trail && gap([q.x, q.y], p) < 0.2)) all.push({ x: p[0], y: p[1], trail, side }); };
  for (const kind of ["road", "trail"] as const) {
    const l = routes.filter((r) => r.kind === kind).map((r) => ({ l: routeLine(r), b: routeBox(r) })), ends = l.map(({ l: q }) => [q[0], q[q.length - 1]]);
    l.forEach((a, i) => l.forEach((b, j) => {
      if (i === j || !meet(a.b, b.b)) return;
      if (i < j) for (const h of cuts(a.l, b.l)) if (![...ends[i], ...ends[j]].some((e) => gap(e, h.p) < 0.12)) add(h.p, kind === "trail", false);
      for (const e of ends[i]) if (onLine(e, b.l).d < 0.07 && !ends[j].some((q) => gap(q, e) < 0.12)) add(e, kind === "trail");
    }));
    const flat = ends.flat(); for (const e of flat) if (flat.filter((q) => gap(q, e) < 0.1).length > 2) add(e, kind === "trail");
  }
  nodes.set(routes, out); return out;
}

function drawBridge(c: C, o: Crossing) {
  const L = o.len / 2, H = o.trail ? 0.1 : 0.135, line = (...p: number[]) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[0], p[1]); c.stroke(); };
  c.save(); c.translate(o.x, o.y);
  c.save(); c.translate(0.02, 0.06); c.rotate(o.ang); c.fillStyle = "rgba(24,44,48,.35)"; c.fillRect(-L, -H, L * 2, H * 2); c.restore();
  c.rotate(o.ang); c.fillStyle = o.trail ? "#b98f5c" : "#d3b27c"; c.fillRect(-L, -H, L * 2, H * 2);
  c.lineCap = "butt"; c.lineWidth = 0.016; c.strokeStyle = "rgba(58,40,24,.6)"; const n = Math.max(3, Math.round((L * 2) / 0.085)); for (let i = 1; i < n; i++) { const x = -L + (i * L * 2) / n; line(x, -H, x, H); }
  // Geländer, an den Ufern leicht ausgestellt
  c.lineCap = c.lineJoin = "round"; for (const [w, col] of [[0.062, INK], [0.024, "#efdcae"]] as const) { c.lineWidth = w; c.strokeStyle = col; for (const s of [-1, 1]) line(-L - 0.05, s * (H + 0.055), -L + 0.03, s * H, L - 0.03, s * H, L + 0.05, s * (H + 0.055)); }
  c.restore();
}
function drawFord(c: C, o: Crossing, river: Route) {
  const L = o.len / 2, H = o.trail ? 0.085 : 0.12; c.save();
  // Das Wasser fließt über den Weg hinweg, er schimmert nur durch
  c.save(); c.translate(o.x, o.y); c.rotate(o.ang); c.beginPath(); c.rect(-L - 0.1, -0.095, L * 2 + 0.2, 0.19); c.clip(); c.rotate(-o.ang); c.translate(-o.x, -o.y); c.fillStyle = "rgba(146,190,190,.8)"; c.fill(riverBed(river)); c.restore();
  c.translate(o.x, o.y); c.rotate(o.ang); const n = Math.max(2, Math.round((L * 2 - 0.12) / 0.13)), jig = (i: number) => Math.sin(i * 12.9 + o.x * 7.3) * 0.5;
  c.lineWidth = 0.02; c.strokeStyle = INK; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const k = i * 2 + (s + 1) / 2; c.beginPath(); c.ellipse(-L + 0.06 + ((i + 0.5) * (L * 2 - 0.12)) / n + jig(k) * 0.03, s * H + jig(k + 5) * 0.025, 0.042 + jig(k + 2) * 0.012, 0.032, jig(k), 0, 7); c.fillStyle = k % 3 ? "#cfc6b0" : "#b3aa95"; c.fill(); c.stroke(); }
  c.restore();
}

/** Alle Wege in der richtigen Reihenfolge. Erst alle Ränder, dann alle Beläge: So laufen Straßen an Kreuzungen ineinander. */
export function drawWays(c: C, routes: Route[], view: Box, water: boolean) {
  const seen = routes.filter((r) => meet(routeBox(r), view)), of = (k: Route["kind"]) => seen.filter((r) => r.kind === k), near = (o: { x: number; y: number }) => o.x > view[0] - 1 && o.x < view[2] + 1 && o.y > view[1] - 1 && o.y < view[3] + 1;
  const knots = joints(routes).filter(near), dot = (q: Joint, r: number, col: string) => { c.beginPath(); c.arc(q.x, q.y, r, 0, 7); c.fillStyle = col; c.fill(); };
  for (const r of of("sail")) drawRoute(c, r);
  for (const pass of [0, 1] as const) for (const r of of("trail")) drawRoute(c, r, pass);
  for (const q of knots) if (q.trail) dot(q, 0.065, "#6b4527");
  for (const r of of("road")) drawRoute(c, r, 0); for (const q of knots) if (!q.trail && !q.side) dot(q, 0.135, "#5f4a35");
  for (const r of of("road")) drawRoute(c, r, 1); for (const q of knots) if (!q.trail && !q.side) dot(q, 0.098, "#e3cd9b");
  if (water) for (const o of crossings(routes)) if (o.kind !== "none" && near(o)) { if (o.kind === "bridge") drawBridge(c, o); else drawFord(c, o, routes.find((r) => o.key.startsWith(`${r.id}:`))!); }
  for (const r of of("border")) drawRoute(c, r);
}
export const isCrossKind = (k: unknown): k is CrossKind => CROSS_KINDS.includes(k as CrossKind);
