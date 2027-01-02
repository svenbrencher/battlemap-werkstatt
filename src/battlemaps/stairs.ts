import { levelDocs } from "./levels";
import { prop } from "./props";
import { itemSize } from "./region";
import type { Item, MapDoc, Pt } from "./types";

/*
 * Treppen, Leitern und Luken. Ein Schalter am Element sagt, ob es Geschosse verbindet. Solange niemand ihn anfasst, entscheidet der Name.
 * Wohin es führt, ergibt sich aus der Lage: Liegt darüber oder darunter auch eine Treppe, gehören beide zusammen.
 */
const UPWARD = /treppe|stiege|leiter|falltür|luke|stair|ladder|trapdoor/i, FALSE = /begleiter|leiterwagen|rollleiter|beckentreppe|rolling ladder/gi, DOWNWARD = /falltür|luke|keller|trapdoor|cellar/i;
const nameOf = (i: Item) => (prop(i.def)?.name ?? "").replace(FALSE, "");
/** Vorgabe nach dem Namen. Eine Figur namens Luke ist keine Luke. */
export const stairLike = (i: Item) => i.layer !== "creatures" && UPWARD.test(nameOf(i));
export const connects = (i: Item) => (i.link ? i.link !== "none" : stairLike(i));

/** Die vier Ecken des Elements auf der Karte. */
export function outline(i: Item): Pt[] {
  const z = itemSize(i), w = (z.w / 2) * i.s, h = (z.h / 2) * i.s, c = Math.cos(i.rot), s = Math.sin(i.rot);
  return ([[-w, -h], [w, -h], [w, h], [-w, h]] as Pt[]).map(([x, y]) => [i.x + x * c - y * s, i.y + x * s + y * c]);
}
function covers(i: Item, x: number, y: number) {
  const z = itemSize(i), dx = x - i.x, dy = y - i.y, c = Math.cos(i.rot), s = Math.sin(i.rot); return Math.abs(dx * c + dy * s) <= (z.w / 2) * i.s + 0.05 && Math.abs(dy * c - dx * s) <= (z.h / 2) * i.s + 0.05;
}
/** Zwei Treppen gehören zusammen, wenn die Mitte der einen auf der anderen liegt. */
const meets = (a: Item, b: Item) => covers(a, b.x, b.y) || covers(b, a.x, a.y);

/** Geschosse von unten nach oben, darin nur die verbindenden Elemente. */
const stairsIn = (floors: MapDoc[]) => floors.map((d) => d.items.filter((i) => prop(i.def) && connects(i)));
/** Richtungen, in die ein Element führt: 1 nach oben, -1 nach unten. */
function aims(all: Item[][], k: number, i: Item): (1 | -1)[] {
  const there = ([-1, 1] as const).filter((b) => all[k + b]), dir = i.link;
  if (dir === "up" || dir === "down" || dir === "both") return there.filter((b) => dir === "both" || b === (dir === "up" ? 1 : -1));
  const met = there.filter((b) => all[k + b].some((j) => meets(i, j) && (b === 1 ? j.link !== "up" : j.link !== "down")));
  if (met.length || there.length < 2) return met.length ? met : there; return [DOWNWARD.test(nameOf(i)) ? -1 : 1];
}
/** Wohin ein Element des gezeigten Geschosses führt, als Lage der Geschosse in der Liste von unten nach oben. */
export function leadsTo(floors: MapDoc[], k: number, i: Item): number[] { return connects(i) ? aims(stairsIn(floors), k, i).map((b) => k + b) : []; }

/** low und high: verbundene Geschosse in der Liste von unten nach oben. */
export interface Stair { low: number; high: number; name: string; parts: Item[] }
/** Jede Treppe einmal, auch wenn sie in mehreren Geschossen gezeichnet ist. Eine Wendeltreppe über drei Geschosse ist eine einzige. */
export function stairs(floors: MapDoc[]): Stair[] {
  const all = stairsIn(floors), out: Stair[] = [];
  all.forEach((list, k) => list.forEach((i) => aims(all, k, i).forEach((b) => {
    let s: Stair = { low: Math.min(k, k + b), high: Math.max(k, k + b), name: prop(i.def)!.name, parts: [i] };
    for (let hit; (hit = out.findIndex((o) => o.low <= s.high && o.high >= s.low && o.parts.some((p) => s.parts.some((q) => p === q || meets(p, q))))) >= 0;) { const o = out.splice(hit, 1)[0]; s = { low: Math.min(o.low, s.low), high: Math.max(o.high, s.high), name: o.name, parts: [...new Set([...o.parts, ...s.parts])] }; }
    out.push(s);
  })));
  return out;
}
/** Alle Verbindungen einer Karte. */
export const stairsOf = (d: MapDoc) => stairs(levelDocs(d));
