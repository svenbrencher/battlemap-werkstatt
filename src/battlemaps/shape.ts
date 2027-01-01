import type { Door, MapDoc, Pt, Wall } from "./types";
import { doorPose, nearestOnWalls, segments } from "./walls";

/** Formen: Kreise anlegen, Wände Punkt für Punkt ändern. Türen und der Boden eines Raums ziehen dabei mit. */

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function circle([x, y]: Pt, r: number): Pt[] { const n = Math.max(16, Math.min(64, 4 * Math.round(r * 3))); return Array.from({ length: n }, (_, i): Pt => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }); }
export const boxOf = (p: Pt[]): [number, number, number, number] => { const x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };

/** Wo eine Tür nach der Änderung sitzt: Segment und Anteil. null: Ihr Wandstück gibt es nicht mehr. */
type Spot = (seg: number, t: number) => [number, number] | null;
const same = (a: Pt[], b: Pt[]) => a.length === b.length && a.every((p, i) => dist(p, b[i]) < 1e-3);

/** Tauscht den Verlauf einer Wand aus. Ein Boden, der genau den Raum füllt, bekommt denselben Verlauf. */
export function reshape(d: MapDoc, id: string, pts: Pt[], spot: Spot = (s, t) => [s, t]): MapDoc {
  const old = d.walls.find((w) => w.id === id); if (!old) return d;
  const wall: Wall = { ...old, pts }, was = segments(old), now = segments(wall), len = (s?: [Pt, Pt]) => (s ? dist(...s) : 0);
  const doors = d.doors.flatMap((x): Door[] => {
    if (x.wall !== id) return [x]; const L0 = len(was[x.seg]), to = L0 ? spot(x.seg, x.pos / L0) : null; if (!to) return [];
    const L = len(now[to[0]]); if (L < 0.3) return []; const l = Math.min(x.len, L); return [{ ...x, seg: to[0], len: l, pos: Math.max(l / 2, Math.min(L - l / 2, to[1] * L)) }];
  });
  const floor = old.closed && !d.layers.ground.locked ? d.ground.reduce((n, o, i) => (o.k === "poly" && same(o.pts, old.pts) ? i : n), -1) : -1;
  // Eine Aussparung nimmt das Loch im Boden mit
  if (old.in && !d.layers.ground.locked) return { ...d, walls: d.walls.map((w) => (w.id === id ? wall : w)), doors, ground: d.ground.map((o) => (o.k === "poly" && o.holes?.some((h) => same(h, old.pts)) ? { ...o, holes: o.holes.map((h) => (same(h, old.pts) ? pts : h)) } : o)) };
  return { ...d, walls: d.walls.map((w) => (w.id === id ? wall : w)), doors, ...(floor >= 0 ? { ground: d.ground.map((o, i) => (i === floor && o.k === "poly" ? { ...o, pts } : o)) } : {}) };
}
/** Neuer Punkt in der Mitte eines Wandstücks. Er steht danach an Stelle seg + 1. */
export const splitWall = (d: MapDoc, w: Wall, seg: number): MapDoc => { const [a, b] = segments(w)[seg]; return reshape(d, w.id, [...w.pts.slice(0, seg + 1), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...w.pts.slice(seg + 1)], (s, t) => (s < seg ? [s, t] : s > seg ? [s + 1, t] : t < 0.5 ? [s, t * 2] : [s + 1, t * 2 - 1])); };
export const canDrop = (w: { pts: Pt[]; closed?: boolean }) => w.pts.length > (w.closed ? 3 : 2);
export function dropPoint(d: MapDoc, w: Wall, i: number): MapDoc {
  if (!canDrop(w)) return d; const n = w.pts.length, seg = segments(w), before = w.closed ? (i + n - 1) % n : i - 1, last = !w.closed && i === n - 1, m = before < 0 || last ? 0 : dist(...seg[before]) / (dist(...seg[before]) + dist(...seg[i]) || 1), down = (s: number) => (s > i ? s - 1 : s);
  return reshape(d, w.id, w.pts.filter((_, k) => k !== i), (s, t) => {
    if (before < 0) return s === 0 ? null : [s - 1, t]; if (last) return s === before ? null : [s, t];
    return s === before ? [down(before), t * m] : s === i ? [down(before), m + t * (1 - m)] : [down(s), t];
  });
}

/**
 * Türen brauchen ein gerades Stück Wand. In einer Rundung ersetzt eine Sehne von der Breite der Tür die kurzen Stücke.
 * An echten Ecken bleibt die Wand, wie sie ist.
 */
export function flatten(d: MapDoc, w: Wall, seg: number, pos: number, len: number): { doc: MapDoc; seg: number; pos: number; len: number } | null {
  const segs = segments(w), L = segs.map((s) => dist(...s)); if (L[seg] >= len - 1e-6) return null;
  const total = L.reduce((a, b) => a + b, 0); if (total < len * 2) return null;
  const at0 = L.slice(0, seg).reduce((a, b) => a + b, 0) + pos, at = w.closed ? at0 : Math.max(len / 2, Math.min(total - len / 2, at0)), starts = L.map((_, i) => L.slice(0, i).reduce((a, b) => a + b, 0));
  const point = (s: number): Pt => { const q = w.closed ? ((s % total) + total) % total : s; let i = L.length - 1; while (i > 0 && starts[i] > q) i--; const [a, b] = segs[i], t = L[i] ? (q - starts[i]) / L[i] : 0; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  // Abstand auf der Wand, bei geschlossenen auf dem kürzeren Weg
  const off = (s: number) => { const v = s - at; return w.closed ? ((v + total * 1.5) % total) - total / 2 : v; }, half = len / 2;
  const inside = w.pts.filter((_, i) => (i < starts.length || w.closed ? Math.abs(off(starts[i] ?? total)) < half + 0.02 : false));
  let turn = 0; for (let i = 0; i < segs.length; i++) { const j = i + 1 < segs.length ? i + 1 : w.closed ? 0 : -1; if (j < 0 || !inside.includes(segs[j][0])) continue; const [a, b] = segs[i], c = segs[j][1], v = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])); turn = Math.max(turn, Math.min(v, Math.PI * 2 - v)); }
  if (turn > 0.7) return null;
  const others = d.doors.filter((x) => x.wall === w.id); if (others.some((x) => Math.abs(off(starts[x.seg] + x.pos)) < half + x.len / 2)) return null;
  const a = point(at - half), b = point(at + half), keep = w.pts.map((p, i) => ({ p, s: off(starts[i] ?? total) })).filter((q) => !inside.includes(q.p));
  const rest = w.closed ? [...keep.filter((q) => q.s > 0).sort((x, y) => x.s - y.s), ...keep.filter((q) => q.s < 0).sort((x, y) => x.s - y.s)].map((q) => q.p) : [];
  const pts: Pt[] = w.closed ? [a, b, ...rest] : [...keep.filter((q) => q.s < 0).map((q) => q.p), a, b, ...keep.filter((q) => q.s > 0).map((q) => q.p)], k = w.closed ? 0 : keep.filter((q) => q.s < 0).length, wall = { ...w, pts };
  const next = reshape({ ...d, doors: d.doors.filter((x) => x.wall !== w.id) }, w.id, pts), chord = dist(a, b);
  const back = others.flatMap((x): Door[] => { const p = doorPose(x, d.walls), n = p && nearestOnWalls([wall], [p.x, p.y]); return n ? [{ ...x, seg: n.seg, len: Math.min(x.len, n.len), pos: Math.max(Math.min(x.len, n.len) / 2, Math.min(n.len - Math.min(x.len, n.len) / 2, n.pos)) }] : []; });
  return { doc: { ...next, doors: [...next.doors, ...back] }, seg: k, pos: chord / 2, len: chord };
}
/** Liegt p in der Fläche? */
export function within(p: Pt, poly: Pt[]): boolean { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [x1, y1] = poly[i], [x2, y2] = poly[j]; if (y1 > p[1] !== y2 > p[1] && p[0] < ((x2 - x1) * (p[1] - y1)) / (y2 - y1) + x1) c = !c; } return c; }
