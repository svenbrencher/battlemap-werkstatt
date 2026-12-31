import type { Pt, Wall } from "./types";
import { segments } from "./walls";

/*
 * Findet den Raum um einen Punkt. Räume sind nicht gespeichert, sondern ergeben sich aus allen Wänden
 * zusammen: Zwischenwände, Flure aus Einzelwänden und Nachbarräume mit gemeinsamer Wand zählen mit.
 */
export interface Room { outer: Pt[]; holes: Pt[][] }

const JOIN = 0.03, BRIDGE = 0.6;
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const foot = (p: Pt, a: Pt, b: Pt): { t: number; q: Pt; d: number } => {
  const L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L));
  const q: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return { t, q, d: dist(p, q) };
};
export const area = (p: Pt[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const contains = (poly: Pt[], [x, y]: Pt) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[i], [bx, by] = poly[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside; }
  return inside;
};

/** Alle Flächen, die die Wände einschließen. Innenflächen haben positives Vorzeichen, Außenränder negatives. */
export function faces(walls: Wall[]): { pts: Pt[]; a: number; comp: number }[] {
  const segs = walls.flatMap(segments).filter(([a, b]) => dist(a, b) > JOIN);
  // Offene Enden, die knapp vor einer Wand aufhören, bis zur Wand verlängern
  const bridges: [Pt, Pt][] = [];
  for (const w of walls) if (!w.closed && w.pts.length > 1) for (const e of [w.pts[0], w.pts[w.pts.length - 1]]) {
    let best: { q: Pt; d: number } | null = null, own = 0;
    for (const [a, b] of segs) { if (dist(a, e) < 1e-6 || dist(b, e) < 1e-6) { own++; continue; } const f = foot(e, a, b); if (!best || f.d < best.d) best = f; }
    if (own < 2 && best && best.d > JOIN && best.d < BRIDGE) bridges.push([e, best.q]);
  }
  segs.push(...bridges);

  const verts: Pt[] = [], hash = new Map<string, number[]>();
  const vert = (q: Pt): number => {
    const cx = Math.floor(q[0] / JOIN), cy = Math.floor(q[1] / JOIN);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const v of hash.get(`${cx + i},${cy + j}`) ?? []) if (dist(verts[v], q) < JOIN) return v;
    verts.push(q); const k = `${cx},${cy}`; hash.set(k, [...(hash.get(k) ?? []), verts.length - 1]); return verts.length - 1;
  };
  const next: Set<number>[] = [];
  const link = (a: number, b: number) => { if (a === b) return; (next[a] ??= new Set()).add(b); (next[b] ??= new Set()).add(a); };
  segs.forEach(([a, b], i) => {
    const cuts: { t: number; q: Pt }[] = [{ t: 0, q: a }, { t: 1, q: b }], x0 = Math.min(a[0], b[0]) - JOIN, x1 = Math.max(a[0], b[0]) + JOIN, y0 = Math.min(a[1], b[1]) - JOIN, y1 = Math.max(a[1], b[1]) + JOIN;
    segs.forEach(([c, d], j) => {
      if (i === j || Math.max(c[0], d[0]) < x0 || Math.min(c[0], d[0]) > x1 || Math.max(c[1], d[1]) < y0 || Math.min(c[1], d[1]) > y1) return;
      for (const q of [c, d]) { const f = foot(q, a, b); if (f.d < JOIN) cuts.push({ t: f.t, q }); }
      const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], k = rx * sy - ry * sx; if (Math.abs(k) < 1e-9) return;
      const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / k, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / k;
      if (t > 0 && t < 1 && u > 0 && u < 1) cuts.push({ t, q: [a[0] + rx * t, a[1] + ry * t] });
    });
    cuts.sort((m, n) => m.t - n.t); const ids = cuts.map((c) => vert(c.q)); for (let k = 1; k < ids.length; k++) link(ids[k - 1], ids[k]);
  });

  const comp: number[] = []; let n = 0;
  verts.forEach((_, v) => { if (comp[v] !== undefined) return; const st = [v]; comp[v] = n; while (st.length) for (const u of next[st.pop()!] ?? []) if (comp[u] === undefined) { comp[u] = n; st.push(u); } n++; });
  const ring = next.map((s, v) => [...s].sort((a, b) => Math.atan2(verts[a][1] - verts[v][1], verts[a][0] - verts[v][0]) - Math.atan2(verts[b][1] - verts[v][1], verts[b][0] - verts[v][0])));
  // An jeder Ecke immer die nächste Kante nehmen: So umläuft man genau eine Fläche. Innenflächen haben positives Vorzeichen, Außenränder negatives.
  const seen = new Set<string>(), found: { pts: Pt[]; a: number; comp: number }[] = [];
  ring.forEach((r, s) => r.forEach((e) => {
    if (seen.has(`${s},${e}`)) return; const pts: Pt[] = []; let a = s, b = e;
    while (!seen.has(`${a},${b}`)) { seen.add(`${a},${b}`); pts.push(verts[a]); const q = ring[b], c = q[(q.indexOf(a) - 1 + q.length) % q.length]; a = b; b = c; }
    found.push({ pts, a: area(pts), comp: comp[s] });
  }));
  return found;
}

export function roomAt(walls: Wall[], p: Pt): Room | null {
  const all = faces(walls), room = all.filter((f) => f.a > 0.05 && contains(f.pts, p)).sort((a, b) => a.a - b.a)[0]; if (!room) return null;
  const inner = all.filter((f) => f.a < -0.05 && f.comp !== room.comp && contains(room.pts, f.pts[0]));
  return { outer: room.pts, holes: inner.filter((f) => !inner.some((g) => g !== f && contains(g.pts, f.pts[0]))).map((f) => f.pts) };
}
