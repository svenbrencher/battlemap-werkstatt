import type { Door, Pt, Wall } from "./types";

export interface DoorPose { x: number; y: number; ang: number; ux: number; uy: number; half: number }

export function segments(w: Wall): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  for (let i = 0; i + 1 < w.pts.length; i++) out.push([w.pts[i], w.pts[i + 1]]);
  if (w.closed && w.pts.length > 2) out.push([w.pts[w.pts.length - 1], w.pts[0]]);
  return out;
}

export function doorPose(d: Door, walls: Wall[]): DoorPose | null {
  const w = walls.find((x) => x.id === d.wall);
  const s = w && segments(w)[d.seg];
  if (!s) return null;
  const [a, b] = s;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
  return { x: a[0] + ux * d.pos, y: a[1] + uy * d.pos, ang: Math.atan2(uy, ux), ux, uy, half: d.len / 2 };
}

export interface Piece { a: Pt; b: Pt; cutA: boolean; cutB: boolean }

/**
 * Schneidet alle Türen aus einem Segment, auch solche, die an einer deckungsgleichen Wand
 * eines Nachbarraums hängen. Sonst läge hinter der offenen Tür noch die zweite Wand.
 */
export function cutSegment(a: Pt, b: Pt, poses: DoorPose[]): Piece[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 1e-6) return [];
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
  const cuts: [number, number][] = [];
  for (const p of poses) {
    if (Math.abs(p.ux * uy - p.uy * ux) > 0.03) continue;
    const dx = p.x - a[0], dy = p.y - a[1];
    if (Math.abs(dx * uy - dy * ux) > 0.08) continue;
    const t = dx * ux + dy * uy;
    const lo = Math.max(0, t - p.half), hi = Math.min(L, t + p.half);
    if (hi - lo > 1e-3) cuts.push([lo, hi]);
  }
  cuts.sort((m, n) => m[0] - n[0]);
  const at = (t: number): Pt => [a[0] + ux * t, a[1] + uy * t];
  const out: Piece[] = [];
  let pos = 0, cut = false;
  for (const [lo, hi] of cuts) {
    if (lo - pos > 1e-3) out.push({ a: at(pos), b: at(lo), cutA: cut, cutB: true });
    if (hi >= pos) { pos = hi; cut = true; }
  }
  if (L - pos > 1e-3) out.push({ a: pos ? at(pos) : a, b, cutA: cut, cutB: false });
  return out;
}

export interface Run { pts: Pt[]; closed: boolean; freeA: boolean; freeB: boolean }

/** Zusammenhängende Linienzüge zwischen den Türen, damit Ecken sauber verbunden bleiben. */
export function wallRuns(w: Wall, poses: DoorPose[]): Run[] {
  const runs: Run[] = [];
  let cur: Run | null = null;
  const segs = segments(w);
  let uncut = true;
  for (const [a, b] of segs) {
    const pieces = cutSegment(a, b, poses);
    if (!pieces.length) { cur = null; uncut = false; continue; }
    for (const p of pieces) {
      if (p.cutA) uncut = false;
      if (p.cutA || !cur) { cur = { pts: [p.a], closed: false, freeA: !p.cutA, freeB: true }; runs.push(cur); }
      cur.pts.push(p.b);
      if (p.cutB) { cur.freeB = false; cur = null; uncut = false; }
    }
    if (pieces[pieces.length - 1].b !== b && cur) { cur = null; uncut = false; }
  }
  if (w.closed && segs.length > 2 && runs.length) {
    if (uncut) { runs[0].closed = true; runs[0].pts.pop(); }
    else {
      const first = runs[0], last = runs[runs.length - 1];
      if (first !== last && first.freeA && last.freeB) {
        last.pts.push(...first.pts.slice(1)); last.freeB = first.freeB; runs.shift();
      }
    }
  }
  return runs;
}

export function nearestOnWalls(walls: Wall[], p: Pt): { wall: Wall; seg: number; pos: number; len: number; dist: number } | null {
  let best: ReturnType<typeof nearestOnWalls> = null;
  for (const wall of walls) segments(wall).forEach(([a, b], seg) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) return;
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
    const pos = Math.max(0, Math.min(len, (p[0] - a[0]) * ux + (p[1] - a[1]) * uy));
    const dist = Math.hypot(a[0] + ux * pos - p[0], a[1] + uy * pos - p[1]);
    if (!best || dist < best.dist) best = { wall, seg, pos, len, dist };
  });
  return best;
}

/** Ramer-Douglas-Peucker: macht Freihandlinien handlich. */
export function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let md = 0, mi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d = L < 1e-9 ? Math.hypot(p[0] - a[0], p[1] - a[1])
      : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
    if (d > md) { md = d; mi = i; }
  }
  if (md <= eps) return [a, b];
  return [...simplify(pts.slice(0, mi + 1), eps).slice(0, -1), ...simplify(pts.slice(mi), eps)];
}
