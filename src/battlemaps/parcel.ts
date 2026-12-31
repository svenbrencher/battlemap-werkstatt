import { cellCenter, cellPoly } from "./grid";
import { area, contains, faces } from "./rooms";
import { itemSize } from "./region";
import { uid, type Door, type Grid, type GroundOp, type Item, type Light, type MapDoc, type Pt, type Wall } from "./types";
import { segments } from "./walls";

/*
 * Ein Paket ist alles, was gemeinsam bewegt, verdoppelt oder als Vorlage gesichert wird: Elemente, Wände mit ihren Türen,
 * freie Lichter und der Boden, der zu den Räumen gehört.
 */
export interface Pick { items: Item[]; walls: Wall[];
  /** Mit dem Rahmen oder Lasso umfahrene Flächen. Boden, der ganz darin liegt, gehört dazu. */
  zones: Pt[][];
  /** Der Boden steht schon fest, weil die Auswahl bereits bewegt wurde. */
  ops?: GroundOp[]; ground: boolean }
export interface Parcel { items: Set<string>; walls: Set<string>; lights: Set<string>; ground: Map<GroundOp, { move: GroundOp[]; stay: GroundOp | null }> }
/** Drehung a und Größe f um c, danach Verschiebung d. */
export interface Shift { a?: number; f?: number; c?: Pt; d?: Pt }

const SLACK = 0.52;
const off = (p: Pt, a: Pt, b: Pt) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t); };
const inOrAt = (p: Pt, poly: Pt[]) => contains(poly, p) || poly.some((a, i) => off(p, a, poly[(i + 1) % poly.length]) <= SLACK);

/** Zusammenhängende Felder als Flächen mit Löchern. Nur Flächen lassen sich frei drehen und verschieben. */
export function cellsToPolys(kind: Grid["kind"], cells: Pt[]): { pts: Pt[]; holes: Pt[][] }[] {
  const key = (p: Pt) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`, edges = new Map<string, [Pt, Pt]>();
  for (const [c, r] of cells) { const v = cellPoly(kind, c, r); v.forEach((a, i) => { const b = v[(i + 1) % v.length], back = `${key(b)}>${key(a)}`; if (!edges.delete(back)) edges.set(`${key(a)}>${key(b)}`, [a, b]); }); }
  const from = new Map<string, [Pt, Pt][]>(); for (const e of edges.values()) { const k = key(e[0]); from.set(k, [...(from.get(k) ?? []), e]); }
  const loops: Pt[][] = [], take = (k: string) => { const l = from.get(k); const e = l?.pop(); if (l && !l.length) from.delete(k); return e; };
  while (from.size) { const first = [...from.keys()][0], pts: Pt[] = []; let e = take(first); while (e) { pts.push(e[0]); if (key(e[1]) === first) break; e = take(key(e[1])); } if (pts.length > 2) loops.push(pts); }
  const thin = (p: Pt[]) => p.filter((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]; return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6; });
  const outer = loops.filter((l) => area(l) > 0).map((l) => ({ pts: thin(l), holes: [] as Pt[][] }));
  for (const l of loops) if (area(l) < 0) {
    // Ein Punkt knapp neben dem Rand des Lochs liegt im Boden und verrät, zu welcher Fläche es gehört
    const [a, b] = l, L = Math.hypot(b[0] - a[0], b[1] - a[1]), p: Pt = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / L) * 0.02, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / L) * 0.02];
    outer.filter((o) => contains(o.pts, p)).sort((x, y) => area(x.pts) - area(y.pts))[0]?.holes.push(thin(l));
  }
  return outer;
}
const asPolys = (d: MapDoc, t: GroundOp["t"], cells: Pt[]): GroundOp[] => cellsToPolys(d.grid.kind, cells).map(({ pts, holes }) => ({ k: "poly", t, pts, ...(holes.length ? { holes } : {}) }));

export function pack(d: MapDoc, s: Pick): Parcel {
  const walls = new Set(s.walls.map((w) => w.id)), items = new Set(s.items.map((i) => i.id)), ground: Parcel["ground"] = new Map(), rooms = s.walls.length ? faces(s.walls).filter((f) => f.a > 0.05).map((f) => f.pts) : [];
  if (s.ground && s.ops) { const own = new Set(s.ops); for (const o of d.ground) if (own.has(o)) ground.set(o, { move: [o], stay: null }); }
  else if (s.ground) for (const o of d.ground) {
    if (o.k === "cells") {
      const mine: Pt[] = [], rest: Pt[] = []; for (const c of o.cells) { const m = cellCenter(d.grid.kind, ...c); ([...rooms, ...s.zones].some((f) => contains(f, m)) ? mine : rest).push(c); }
      if (mine.length) ground.set(o, { move: asPolys(d, o.t, mine), stay: rest.length ? { ...o, cells: rest } : null });
    } else if (s.zones.some((z) => o.pts.every((p) => contains(z, p))) || (rooms.length && o.pts.every((p) => rooms.some((f) => inOrAt(p, f))))) ground.set(o, { move: [o], stay: null });
  }
  const lights = new Set((d.lights ?? []).filter((l) => (l.item ? items.has(l.item) : (walls.size > 0 || s.ground) && [...rooms, ...s.zones].some((f) => contains(f, [l.x, l.y])))).map((l) => l.id));
  return { items, walls, lights, ground };
}

/** Wendet die Bewegung an. Der bewegte Boden liegt danach obenauf, sonst verschwände er unter dem Boden am neuen Ort. */
export function shift(d: MapDoc, p: Parcel, { a = 0, f = 1, c = [0, 0], d: by = [0, 0] }: Shift): { doc: MapDoc; ops: GroundOp[] } {
  const cos = Math.cos(a) * f, sin = Math.sin(a) * f, at = ([x, y]: Pt): Pt => [c[0] + (x - c[0]) * cos - (y - c[1]) * sin + by[0], c[1] + (x - c[0]) * sin + (y - c[1]) * cos + by[1]];
  const spot = <T extends { x: number; y: number }>(o: T): T => { const [x, y] = at([o.x, o.y]); return { ...o, x, y }; };
  const ops: GroundOp[] = [...p.ground.values()].flatMap((g) => g.move).map((o) => (o.k === "cells" ? o : o.k === "stroke" ? { ...o, w: o.w * f, pts: o.pts.map(at) } : { ...o, pts: o.pts.map(at), ...(o.holes ? { holes: o.holes.map((h) => h.map(at)) } : {}) }));
  const walls = d.walls.map((w) => (p.walls.has(w.id) ? { ...w, pts: w.pts.map(at) } : w)), byId = new Map(walls.map((w) => [w.id, w]));
  const door = (x: Door): Door => { const s = p.walls.has(x.wall) && f !== 1 ? segments(byId.get(x.wall)!)[x.seg] : null; if (!s) return x; const L = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]), len = Math.min(x.len, L); return { ...x, len, pos: Math.max(len / 2, Math.min(L - len / 2, x.pos * f)) }; };
  return { ops, doc: { ...d, walls, doors: f === 1 ? d.doors : d.doors.map(door),
    items: d.items.map((i) => (p.items.has(i.id) ? { ...spot(i), rot: i.rot + a, s: i.s * f } : i)),
    ...(d.lights ? { lights: d.lights.map((l) => (p.lights.has(l.id) ? spot(l) : l)) } : {}),
    ...(ops.length ? { ground: [...without(d, p), ...ops] } : {}) } };
}
const without = (d: MapDoc, p: Parcel) => d.ground.flatMap((o) => { const g = p.ground.get(o); return g ? (g.stay ? [g.stay] : []) : [o]; });
export function erase(d: MapDoc, p: Parcel): MapDoc {
  return { ...d, items: d.items.filter((i) => !p.items.has(i.id)), walls: d.walls.filter((w) => !p.walls.has(w.id)), doors: d.doors.filter((x) => !p.walls.has(x.wall)), ...(d.lights ? { lights: d.lights.filter((l) => !p.lights.has(l.id)) } : {}), ...(p.ground.size ? { ground: without(d, p) } : {}) };
}

/** Der Inhalt eines Pakets für sich, losgelöst von der Karte. */
export interface Body { items: Item[]; walls: Wall[]; doors: Door[]; lights: Light[]; ground: GroundOp[] }
export function extract(d: MapDoc, p: Parcel): Body {
  const open = <T extends { lock?: boolean }>({ lock: _, ...o }: T) => o as T;
  return { items: d.items.filter((i) => p.items.has(i.id)).map(open), walls: d.walls.filter((w) => p.walls.has(w.id)).map(open), doors: d.doors.filter((x) => p.walls.has(x.wall)), lights: (d.lights ?? []).filter((l) => p.lights.has(l.id)), ground: [...p.ground.values()].flatMap((g) => g.move) };
}
/** Setzt einen Inhalt mit neuen Kennungen auf die Karte. */
export function insert(d: MapDoc, b: Body, by: Pt): { doc: MapDoc; items: string[]; walls: string[]; ops: GroundOp[] } {
  const ids = new Map<string, string>(), id = (old: string) => { if (!ids.has(old)) ids.set(old, uid()); return ids.get(old)!; };
  const n: MapDoc = { ...d, items: b.items.map((i) => ({ ...i, id: id(i.id), ...(i.g ? { g: id(`g:${i.g}`) } : {}) })), walls: b.walls.map((w) => ({ ...w, id: id(w.id) })), doors: b.doors.map((x) => ({ ...x, id: uid(), wall: id(x.wall) })), lights: b.lights.map((l) => ({ ...l, id: uid(), ...(l.item ? { item: id(l.item) } : {}) })), ground: b.ground };
  const m = shift(n, { items: new Set(n.items.map((i) => i.id)), walls: new Set(n.walls.map((w) => w.id)), lights: new Set(n.lights!.map((l) => l.id)), ground: new Map(b.ground.map((o) => [o, { move: [o], stay: null }])) }, { d: by });
  return { items: n.items.map((i) => i.id), walls: n.walls.map((w) => w.id), ops: m.ops, doc: { ...d, items: [...d.items, ...m.doc.items], walls: [...d.walls, ...m.doc.walls], doors: [...d.doors, ...m.doc.doors], ...(n.lights!.length ? { lights: [...(d.lights ?? []), ...m.doc.lights!] } : {}), ...(m.ops.length ? { ground: [...d.ground, ...m.ops] } : {}) } };
}
/** Umriss eines Inhalts. */
export function bounds(b: Pick_): [number, number, number, number] {
  const p: Pt[] = b.walls.flatMap((w) => w.pts);
  for (const i of b.items) { const z = itemSize(i), c = Math.abs(Math.cos(i.rot)), s = Math.abs(Math.sin(i.rot)), w = ((z.w * c + z.h * s) * i.s) / 2, h = ((z.w * s + z.h * c) * i.s) / 2; p.push([i.x - w, i.y - h], [i.x + w, i.y + h]); }
  for (const o of b.ground ?? []) if (o.k !== "cells") { const r = o.k === "stroke" ? o.w / 2 : 0; for (const [x, y] of o.pts) p.push([x - r, y - r], [x + r, y + r]); }
  if (!p.length) return [0, 0, 1, 1]; let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1];
}
type Pick_ = { items: Item[]; walls: Wall[]; ground?: GroundOp[] };
/** Alles, was in einem Raum steht: Elemente mit der Mitte darin und Wände ganz darin. */
export function contentOf(d: MapDoc, room: Wall): { items: Item[]; walls: Wall[] } {
  return { items: d.items.filter((i) => contains(room.pts, [i.x, i.y])), walls: d.walls.filter((w) => w === room || w.pts.every((p) => contains(room.pts, p) || room.pts.some((a, i) => off(p, a, room.pts[(i + 1) % room.pts.length]) < 0.05))) };
}
