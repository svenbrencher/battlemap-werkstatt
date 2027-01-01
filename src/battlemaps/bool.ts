import { area, contains, faces } from "./rooms";
import { uid, type Door, type GroundOp, type MapDoc, type Paint, type Pt, type Wall } from "./types";
import { doorPose, nearestOnWalls, segments } from "./walls";

/*
 * Räume verbinden und ausschneiden. Alle Umrisse zusammen teilen die Karte in Teilflächen. Jede gehört ganz zum Ergebnis
 * oder gar nicht, und der Rand der behaltenen ist der neue Raum.
 */
export interface Shape { pts: Pt[]; holes: Pt[][] }
const key = (p: Pt) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;

/** Setzt Ringe zusammen: Gemeinsame Kanten heben sich auf, übrig bleiben Umrisse mit Löchern. */
export function stitch(rings: Pt[][]): Shape[] {
  const edges = new Map<string, [Pt, Pt]>();
  for (const v of rings) v.forEach((a, i) => { const b = v[(i + 1) % v.length], x = key(a), y = key(b); if (x !== y && !edges.delete(`${y}>${x}`)) edges.set(`${x}>${y}`, [a, b]); });
  const from = new Map<string, [Pt, Pt][]>(); for (const e of edges.values()) { const k = key(e[0]); from.set(k, [...(from.get(k) ?? []), e]); }
  // Treffen sich Flächen nur an einer Ecke, trennt die schärfste Kurve zur gefüllten Seite sie voneinander
  const take = (k: string, last?: [Pt, Pt]) => {
    const l = from.get(k); if (!l) return; const dir = (e: [Pt, Pt]) => Math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]), turn = (e: [Pt, Pt]) => { const t = last ? dir(e) - dir(last) : 0; return t > Math.PI ? t - 2 * Math.PI : t <= -Math.PI ? t + 2 * Math.PI : t; };
    const e = l.sort((a, b) => turn(a) - turn(b)).pop()!; if (!l.length) from.delete(k); return e;
  };
  const loops: Pt[][] = [];
  while (from.size) { const first = [...from.keys()][0], pts: Pt[] = []; let e = take(first); while (e) { pts.push(e[0]); if (key(e[1]) === first) break; e = take(key(e[1]), e); } if (pts.length > 2) loops.push(pts); }
  const thin = (p: Pt[]) => p.filter((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]; return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6; });
  const outer: Shape[] = loops.filter((l) => area(l) > 0).map((l) => ({ pts: thin(l), holes: [] }));
  for (const l of loops) if (area(l) < 0) outer.filter((o) => contains(o.pts, beside(l))).sort((x, y) => area(x.pts) - area(y.pts))[0]?.holes.push(thin(l));
  return outer;
}
/** Ein Punkt knapp neben der längsten Kante, auf der gefüllten Seite. */
function beside(l: Pt[]): Pt {
  let best: Pt = l[0], n = -1; l.forEach((a, i) => { const b = l[(i + 1) % l.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > n) { n = L; best = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / (L || 1)) * 0.005, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / (L || 1)) * 0.005]; } }); return best;
}
/** Die Mitte der breitesten Stelle einer Teilfläche. Dicht am Rand entschieden Rundungen, auf welcher Seite der Punkt liegt. */
function middle(rings: Pt[][]): Pt {
  const ys = rings[0].map((p) => p[1]), y0 = Math.min(...ys), h = Math.max(...ys) - y0; let best: Pt = rings[0][0], n = -1;
  for (let k = 0; k < 24; k++) {
    const y = y0 + ((k + 0.5137) / 24) * h, xs = rings.flatMap((r) => r.flatMap((a, i) => { const b = r[(i + 1) % r.length]; return a[1] > y !== b[1] > y ? [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])] : []; })).sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) { const w = Math.min(xs[i + 1] - xs[i], h * 4); if (w > n) { n = w; best = [(xs[i] + xs[i + 1]) / 2, y]; } }
  }
  return best;
}
/** Zerlegt die Ringe in Teilflächen und behält, was keep bejaht. */
export function combine(rings: Pt[][], keep: (p: Pt) => boolean): Shape[] {
  const all = faces(rings.map((pts, i) => ({ id: String(i), pts, closed: true, style: "stone" }))), inner = all.filter((f) => f.a > 1e-4), own = new Map(inner.map((f) => [f, [f.pts]]));
  for (const f of all) if (f.a < -1e-4) { const o = inner.filter((g) => g.comp !== f.comp && contains(g.pts, f.pts[0])).sort((x, y) => x.a - y.a)[0]; if (o) own.get(o)!.push(f.pts); }
  return stitch(inner.filter((f) => keep(middle(own.get(f)!))).flatMap((f) => own.get(f)!));
}
const has = (s: Shape, p: Pt) => contains(s.pts, p) && !s.holes.some((h) => contains(h, p));
const rings = (l: Shape[]) => l.flatMap((s) => [s.pts, ...s.holes]);
export const union = (a: Shape[], b: Shape[]) => combine([...rings(a), ...rings(b)], (p) => a.some((s) => has(s, p)) || b.some((s) => has(s, p)));
export const minus = (a: Shape[], b: Shape[]) => combine([...rings(a), ...rings(b)], (p) => a.some((s) => has(s, p)) && !b.some((s) => has(s, p)));
export const common = (a: Shape[], b: Shape[]) => combine([...rings(a), ...rings(b)], (p) => a.some((s) => has(s, p)) && b.some((s) => has(s, p)));
export const size = (l: Shape[]) => l.reduce((n, s) => n + Math.abs(area(s.pts)) - s.holes.reduce((m, h) => m + Math.abs(area(h)), 0), 0);

/** Wände um Aussparungen in einem Raum. */
export const kids = (d: MapDoc, w: Wall) => d.walls.filter((x) => x.in === w.id && x.closed);
const shapeOf = (d: MapDoc, w: Wall): Shape => ({ pts: w.pts, holes: kids(d, w).map((k) => k.pts) });
const same = (a: Pt[], b: Pt[]) => a.length === b.length && a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 1e-3);
/** Der Boden, der genau diesen Raum füllt. */
export const floorOf = (d: MapDoc, w: Wall) => d.ground.reduce((n, o, i) => (o.k === "poly" && same(o.pts, w.pts) ? i : n), -1);
/** Zuoberst liegender Boden an einem Punkt. */
function paintAt(d: MapDoc, p: Pt): Paint | null {
  for (let i = d.ground.length - 1; i >= 0; i--) {
    const o = d.ground[i]; if (o.k === "poly" ? has({ pts: o.pts, holes: o.holes ?? [] }, p) : o.k === "cells" ? d.grid.kind === "square" && o.cells.some(([x, y]) => Math.floor(p[0]) === x && Math.floor(p[1]) === y)
      : o.pts.some((a, n) => { const b = o.pts[n + 1] ?? a, x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t) <= o.w / 2; })) return o.t;
  }
  return null;
}
/** Häufigster Boden eines Raums. */
function mostly(d: MapDoc, s: Shape): Paint | null {
  const x = s.pts.map((p) => p[0]), y = s.pts.map((p) => p[1]), x0 = Math.min(...x), y0 = Math.min(...y), w = Math.max(...x) - x0, h = Math.max(...y) - y0, n = new Map<Paint | null, number>();
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const p: Pt = [x0 + ((i + 0.5) / 9) * w, y0 + ((j + 0.5) / 9) * h]; if (has(s, p)) { const t = paintAt(d, p); n.set(t, (n.get(t) ?? 0) + 1); } }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const op = (t: Paint, s: Shape): GroundOp => ({ k: "poly", t, pts: s.pts, ...(s.holes.length ? { holes: s.holes } : {}) });
const reach = (o: GroundOp): [number, number, number, number] => { const p = o.k === "cells" ? o.cells.flatMap(([x, y]): Pt[] => [[x, y], [x + 1.5, y + 1.5]]) : o.pts, r = o.k === "stroke" ? o.w / 2 : 0, x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [Math.min(...x) - r, Math.min(...y) - r, Math.max(...x) + r, Math.max(...y) + r]; };
const meet = (a: number[], b: number[]) => a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6;

/** Welche Räume die gezeichnete Fläche meint. Wer sie ganz umschließt, etwa ein Zaun um alles, zählt nur, wenn es sonst keinen gibt. */
export function touched(d: MapDoc, b: Shape, cut: boolean): Wall[] {
  const rooms = d.walls.filter((w) => w.closed && !w.lock && w.pts.length > 2 && !(w.in && d.walls.some((x) => x.id === w.in && x.closed))), all = size([b]);
  const hit = rooms.map((w) => { const s = [shapeOf(d, w)], inside = size(common(s, [b])); return { w, inside, near: inside > 0.01 || (!cut && union(s, [b]).length === 1) }; }).filter((x) => x.near);
  const part = hit.filter((x) => x.inside < all - 0.01); if (part.length) return part.map((x) => x.w);
  return hit.length && cut ? [hit.sort((x, y) => Math.abs(area(x.w.pts)) - Math.abs(area(y.w.pts)))[0].w] : [];
}

/** Ersetzt die Räume durch das Ergebnis, samt Türen und Boden. */
function rebuild(d: MapDoc, rooms: Wall[], result: Shape[], cut: Shape | null, ground: boolean): MapDoc {
  const main = [...rooms].sort((a, b) => Math.abs(area(b.pts)) - Math.abs(area(a.pts)))[0], old = rooms.flatMap((w) => [w, ...kids(d, w)]), ids = new Set(old.map((w) => w.id)), look = { style: main.style, ...(main.low === undefined ? {} : { low: main.low }) };
  const made = result.flatMap((s, i): Wall[] => { const id = i ? uid() : main.id; return [{ id, pts: s.pts, closed: true, ...look }, ...s.holes.map((h): Wall => ({ id: uid(), pts: h, closed: true, ...look, in: id }))]; });
  const at = d.walls.findIndex((w) => ids.has(w.id)), rest = d.walls.filter((w) => !ids.has(w.id)), walls = [...rest.slice(0, at), ...made, ...rest.slice(at)];
  // Türen bleiben, wo noch ein gerades Stück der neuen Wand unter ihnen liegt
  const doors = d.doors.flatMap((x): Door[] => {
    if (!ids.has(x.wall)) return [x]; const p = doorPose(x, d.walls), n = p && nearestOnWalls(made, [p.x, p.y]); if (!p || !n || n.dist > 0.05) return [];
    const [a, b] = segments(n.wall)[n.seg], ux = (b[0] - a[0]) / n.len, uy = (b[1] - a[1]) / n.len; if (Math.abs(ux * p.uy - uy * p.ux) > 0.05 || n.pos < x.len / 2 - 0.02 || n.pos > n.len - x.len / 2 + 0.02) return [];
    return [{ ...x, wall: n.wall.id, seg: n.seg, pos: n.pos }];
  });
  const next = { ...d, walls, doors }; if (!ground) return next;
  const floor = rooms.map((w) => ({ w, i: floorOf(d, w), s: shapeOf(d, w) }));
  if (cut) {
    const swap = new Map<number, GroundOp[]>(), open: Shape[] = [];
    for (const f of floor) { const o = d.ground[f.i]; if (o) swap.set(f.i, minus([f.s], [cut]).map((s) => op(o.t, s))); else if (mostly(d, f.s)) open.push(...common([f.s], [cut])); }
    return { ...next, ground: [...d.ground.flatMap((o, i) => swap.get(i) ?? [o]), ...open.map((s) => op("erase", s))] };
  }
  // Der größte Raum gibt den Boden vor. Räume mit anderem Boden behalten ihren.
  const mine = floor.find((f) => f.w === main)!, base = d.ground[mine.i]?.t ?? mostly(d, mine.s); if (!base || base === "erase") return next;
  const other = floor.filter((f) => f !== mine && (d.ground[f.i]?.t ?? mostly(d, f.s) ?? base) !== base).map((f) => f.s), full = other.length ? minus(result, other) : result;
  if (mine.i < 0) { const add = minus(full, floor.map((f) => f.s)); return add.length ? { ...next, ground: [...d.ground, ...add.map((s) => op(base, s))] } : next; }
  const gone = new Set(floor.filter((f) => f.i >= 0 && d.ground[f.i].t === base).map((f) => f.i)), boxes = floor.map((f) => reach(op(base, f.s))), fresh = full.map((s) => op(base, s));
  // Liegt im alten Raum nichts obenauf, kommt der neue Boden nach oben, damit ihn am neuen Stück nichts verdeckt
  const covered = d.ground.some((o, i) => i > mine.i && !gone.has(i) && boxes.some((b) => meet(reach(o), b)));
  return { ...next, ground: covered ? d.ground.flatMap((o, i) => (i === mine.i ? fresh : gone.has(i) ? [] : [o])) : [...d.ground.filter((_, i) => !gone.has(i)), ...fresh] };
}

/** Fügt eine gezeichnete Fläche zu Räumen hinzu oder schneidet sie heraus. null: Es ist kein Raum betroffen. */
export function drawn(d: MapDoc, pts: Pt[], cut: boolean, ground: boolean): MapDoc | null {
  const b = combine([pts], (p) => contains(pts, p)); if (!b.length) return null;
  const s = b.sort((x, y) => area(y.pts) - area(x.pts))[0], rooms = touched(d, s, cut); if (!rooms.length) return null; const now = rooms.map((w) => shapeOf(d, w));
  return rebuild(d, rooms, cut ? now.flatMap((x) => minus([x], [s])) : now.reduce((a, x) => union(a, [x]), [s]), cut ? s : null, ground);
}
/** Vereint mehrere Räume. null: Sie berühren sich nicht. */
export function merge(d: MapDoc, list: Wall[], ground: boolean): MapDoc | null {
  const ids = new Set(list.map((w) => w.id)), rooms = list.filter((w) => w.closed && !w.lock && !(w.in && ids.has(w.in))); if (rooms.length < 2) return null;
  const all = rooms.map((w) => shapeOf(d, w)).reduce<Shape[]>((a, x) => (a.length ? union(a, [x]) : [x]), []); return all.length === 1 ? rebuild(d, rooms, all, null, ground) : null;
}
