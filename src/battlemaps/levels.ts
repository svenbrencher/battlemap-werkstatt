import { floorOf, kids } from "./bool";
import { HEX_LONG, worldSize } from "./grid";
import { extract, insert, pack, type Body } from "./parcel";
import { uid, type Grid, type Level, type LevelBody, type MapDoc, type Pt } from "./types";

/*
 * Geschosse. Eine Karte zeigt immer eines davon: Sein Inhalt steht direkt in der Karte, der aller anderen in levels.
 * So arbeitet der Editor mit jedem Geschoss wie mit einer einfachen Karte. Raster und Größe gelten für alle,
 * damit Treppen übereinander liegen. n zählt die Geschosse, 0 ist das Ausgangsgeschoss.
 */
const KEYS = ["base", "ground", "walls", "doors", "items", "lights", "dark", "sun"] as const;
export const MAX_LEVELS = 12, GAP = 2;
const bodyOf = (d: LevelBody): LevelBody => Object.fromEntries(KEYS.map((k) => [k, d[k]])) as unknown as LevelBody;
export const multi = (d: MapDoc): d is MapDoc & { levels: Level[]; level: string } => (d.levels?.length ?? 0) > 1;
/** Von unten nach oben. */
export const sorted = (d: MapDoc): Level[] => [...(d.levels ?? [])].sort((a, b) => a.n - b.n);
export const current = (d: MapDoc) => d.levels?.find((l) => l.id === d.level);
export const near = (d: MapDoc, by: number) => { const c = current(d); return c && d.levels!.find((l) => l.n === c.n + by); };
/** Eigener Name oder der Name zur Lage. In Dungeons zählen die Ebenen nach unten. */
export function levelName(d: MapDoc, l: Level): string {
  if (l.name) return l.name; const deep = ["dungeon", "cave"].includes(d.preset);
  if (l.n > 0) return `${l.n}. Obergeschoss`; if (deep) return `Ebene ${1 - l.n}`;
  return l.n === 0 ? "Erdgeschoss" : l.n === -1 ? "Keller" : `${-l.n}. Untergeschoss`;
}

/** Zeigt ein anderes Geschoss. */
export function goTo(d: MapDoc, id: string): MapDoc {
  const to = d.levels?.find((l) => l.id === id); if (!to?.body || id === d.level) return d;
  const { body, ...open } = to; return { ...d, ...bodyOf(body), level: id, levels: d.levels!.map((l) => (l.id === id ? open : l.id === d.level ? { ...l, body: bodyOf(d) } : l)) };
}
const plain = (d: MapDoc): MapDoc => { const { levels: _, level: __, ...o } = d; return o; };
/** Ein Geschoss für sich, als einfache Karte. */
export const levelDoc = (d: MapDoc, id: string): MapDoc => plain(goTo(d, id));
/** Alle Geschosse als einfache Karten, von unten nach oben. Ohne Geschosse die Karte selbst. */
export const levelDocs = (d: MapDoc): MapDoc[] => (d.levels ? sorted(d).map((l) => levelDoc(d, l.id)) : [d]);

/* ---------- Anlegen, Ordnen, Löschen ---------- */

const ready = (d: MapDoc): MapDoc & { levels: Level[] } => { if (d.levels) return d as MapDoc & { levels: Level[] }; const id = uid(); return { ...d, level: id, levels: [{ id, n: 0, x: 0, y: 0 }] }; };
/** Nur Räume: Wände, Türen und der Boden darin. */
export function roomsOf(d: MapDoc): Body { const p = pack(d, { items: [], walls: d.walls, zones: [], ground: true }); p.lights.clear(); return extract(d, p); }
function put(d: MapDoc, id: string, b: Body): MapDoc {
  const on = levelDoc(d, id), n = bodyOf(insert(on, b, [0, 0]).doc); return d.level === id ? { ...d, ...n } : { ...d, levels: d.levels!.map((l) => (l.id === id ? { ...l, body: n } : l)) };
}
/** Neues Geschoss ganz oben oder ganz unten. Die Karte zeigt danach weiter das bisherige. */
export function addLevel(d0: MapDoc, above: boolean, rooms: boolean): { doc: MapDoc; id: string } {
  const d = ready(d0), all = sorted(d), next = above ? all[all.length - 1] : all[0], from = levelDoc(d, next.id), id = uid(), w = across(d.grid);
  const body: LevelBody = { base: above ? from.base : "rock", ground: [], walls: [], doors: [], items: [], lights: [], dark: from.dark ?? 0, sun: above ? from.sun : undefined };
  const doc: MapDoc = { ...d, levels: [...d.levels, { id, n: next.n + (above ? 1 : -1), x: Math.max(...d.levels.map((l) => l.x)) + w, y: d.levels[0].y, body }] };
  return { doc: rooms ? put(doc, id, roomsOf(from)) : doc, id };
}
/** Das Ausgangsgeschoss gibt es immer: Fällt es weg, rückt ein Nachbar nach. Bleibt nur eines, ist es wieder eine einfache Karte. */
export function dropLevel(d: MapDoc, id: string): MapDoc {
  const l = d.levels?.find((x) => x.id === id); if (!l || !multi(d)) return d;
  const beside = d.levels.find((x) => x.n === l.n - 1) ?? d.levels.find((x) => x.n === l.n + 1)!, on = d.level === id ? goTo(d, beside.id) : d, left = on.levels!.filter((x) => x.id !== id);
  if (left.length === 1) return plain(on); const up = l.n > 0 || (l.n === 0 && left.some((x) => x.n > 0));
  return { ...on, levels: left.map((x) => (up ? (x.n > l.n ? { ...x, n: x.n - 1 } : x) : x.n < l.n || (l.n === 0 && x.n < 0) ? { ...x, n: x.n + 1 } : x)) };
}
export function swapLevel(d: MapDoc, id: string, by: 1 | -1): MapDoc {
  const a = d.levels?.find((l) => l.id === id), b = a && d.levels!.find((l) => l.n === a.n + by); if (!a || !b) return d;
  return { ...d, levels: d.levels!.map((l) => (l === a ? { ...l, n: b.n } : l === b ? { ...l, n: a.n } : l)) };
}
export const renameLevel = (d: MapDoc, id: string, name: string): MapDoc => ({ ...d, levels: d.levels!.map((l) => { if (l.id !== id) return l; const { name: _, ...o } = l; return name ? { ...o, name } : o; }) });
/** Legt ausgewählte Teile an derselben Stelle in ein anderes Geschoss. */
export const copyInto = put;
/** Auswahl eines einzelnen Raums ohne das, was darin steht. */
export function oneRoom(d: MapDoc, id: string): Body | null {
  const w = d.walls.find((x) => x.id === id); if (!w) return null; const own = d.ground[floorOf(d, w)];
  const p = pack(d, { items: [], walls: [w, ...kids(d, w)], zones: [], ...(own ? { ops: [own] } : {}), ground: w.closed }); p.lights.clear(); return extract(d, p);
}

/** Rückgängig: Der Stand d kehrt zurück, aber Namen, Anordnung, Licht und Ansicht bleiben, wie sie jetzt sind. */
export function carry(d: MapDoc, now: MapDoc): MapDoc {
  const at = d.level ?? now.levels?.find((l) => l.n === 0)?.id, has = !now.levels ? !d.levels : now.levels.some((l) => l.id === at), cur = has ? (at ? goTo(now, at) : now) : d;
  return { ...d, name: now.name, layers: now.layers, grid: { ...d.grid, show: now.grid.show }, style: now.style, region: now.region, soft: now.soft, dark: cur.dark, sun: cur.sun,
    ...(d.levels ? { levels: d.levels.map((l) => {
      const q = now.levels?.find((x) => x.id === l.id); if (!q) return l; const { name: _, ...o } = l, light = l.id === now.level ? now : q.body;
      return { ...o, ...(q.name ? { name: q.name } : {}), x: q.x, y: q.y, ...(l.body ? { body: light ? { ...l.body, dark: light.dark, sun: light.sun } : l.body } : {}) };
    }) } : {}) };
}

/** Eine Schreibweise für den Geräte-Sync: Welches Geschoss gerade zu sehen ist, ist keine Änderung an der Karte. */
export function canon(d: MapDoc): MapDoc {
  if (!d.levels) return d; const g = goTo(d, d.levels.find((l) => l.n === 0)!.id), skip = new Set<string>([...KEYS, "levels", "level"]), rest = Object.keys(g).filter((k) => !skip.has(k)).sort();
  return { ...Object.fromEntries(rest.map((k) => [k, g[k as keyof MapDoc]])), ...bodyOf(g), level: g.level, levels: sorted(g).map((l) => ({ id: l.id, name: l.name, n: l.n, x: l.x, y: l.y, body: l.body && bodyOf(l.body) })) } as MapDoc;
}
/** Prüft eingelesene Geschosse. inspect prüft eine einfache Karte und wirft bei Fehlern. */
export function readLevels(d: MapDoc, inspect: (d: MapDoc) => MapDoc): MapDoc {
  const l = d.levels as unknown; if (l === undefined) return plain(d); const bad = () => { throw new Error("levels"); };
  if (d.region || !Array.isArray(l) || l.length > 60) return bad();
  const ls = l as Level[], ns = ls.map((x) => x?.n).sort((a, b) => a - b);
  if (!ls.length || ls.some((x) => !x || typeof x.id !== "string" || !Number.isInteger(x.n)) || new Set(ls.map((x) => x.id)).size !== ls.length || !ns.includes(0) || ns.some((n, i) => i > 0 && n !== ns[i - 1] + 1)) return bad();
  if (ls.filter((x) => !x.body).length !== 1 || ls.find((x) => !x.body)!.id !== d.level) return bad();
  const fine = ls.every((x) => Number.isFinite(x.x) && Number.isFinite(x.y)), levels = ls.map((x) => ({ id: x.id, ...(typeof x.name === "string" && x.name ? { name: x.name.slice(0, 60) } : {}), n: x.n, x: x.x, y: x.y, ...(x.body ? { body: bodyOf(inspect({ ...plain(d), ...bodyOf(x.body) })) } : {}) }));
  return ls.length === 1 ? plain(d) : fine ? { ...d, levels } : { ...d, levels: line({ ...d, levels }, true) };
}

/* ---------- Anordnung nebeneinander ---------- */

const S = HEX_LONG * 1.5;
/** Positionen, an denen das Raster aller Geschosse in einem gemeinsamen Raster aufgeht. */
const steps = (g: Grid): Pt => [g.kind === "hexQ" ? S : 1, g.kind === "hexR" ? S : 1];
const up = (v: number, s: number) => Math.ceil(v / s - 1e-6) * s;
const across = (g: Grid, gap = GAP) => up(worldSize(g).w + gap, steps(g)[0]), along = (g: Grid, gap = GAP) => up(worldSize(g).h + gap, steps(g)[1]);
/** Alle in einer Reihe oder einer Spalte. In der Spalte steht das oberste Geschoss oben. */
export function line(d: MapDoc, row: boolean): Level[] { const all = sorted(d); return d.levels!.map((l) => { const i = all.findIndex((x) => x.id === l.id); return { ...l, x: row ? i * across(d.grid) : 0, y: row ? 0 : (all.length - 1 - i) * along(d.grid) }; }); }
/** Nächster freier Platz zur gewünschten Stelle. */
export function place(d: MapDoc, id: string, want: Pt): Pt {
  const [sx, sy] = steps(d.grid), { w, h } = worldSize(d.grid), o = d.levels!.filter((l) => l.id !== id), at: Pt = [Math.round(want[0] / sx) * sx, Math.round(want[1] / sy) * sy], dx = across(d.grid, 0), dy = along(d.grid, 0);
  const free = ([x, y]: Pt) => o.every((l) => Math.abs(l.x - x) >= w - 1e-6 || Math.abs(l.y - y) >= h - 1e-6), xs = [at[0], ...o.flatMap((l) => [l.x - dx, l.x + dx])], ys = [at[1], ...o.flatMap((l) => [l.y - dy, l.y + dy])];
  const far = (p: Pt) => Math.hypot(p[0] - want[0], p[1] - want[1]); return xs.flatMap((x) => ys.map((y): Pt => [x, y])).filter(free).sort((a, b) => far(a) - far(b))[0];
}
/** Nach einer neuen Kartengröße können sich Geschosse überdecken. */
export function spread(d: MapDoc): MapDoc {
  if (!d.levels) return d; const { w, h } = worldSize(d.grid), [sx, sy] = steps(d.grid), off = (v: number, s: number) => Math.abs(v / s - Math.round(v / s)) > 1e-6;
  const bad = d.levels.some((a, i) => off(a.x, sx) || off(a.y, sy) || d.levels!.some((b, j) => j > i && Math.abs(a.x - b.x) < w - 1e-6 && Math.abs(a.y - b.y) < h - 1e-6)); return bad ? { ...d, levels: line(d, true) } : d;
}
/** Die ganze Anordnung, links oben beginnend. */
export function sheetOf(d: MapDoc): { w: number; h: number; boards: { level: Level; doc: MapDoc; x: number; y: number }[] } {
  const all = sorted(d), { w, h } = worldSize(d.grid), x0 = Math.min(...all.map((l) => l.x)), y0 = Math.min(...all.map((l) => l.y));
  return { w: Math.max(...all.map((l) => l.x)) - x0 + w, h: Math.max(...all.map((l) => l.y)) - y0 + h, boards: all.map((level) => ({ level, doc: levelDoc(d, level.id), x: level.x - x0, y: level.y - y0 })) };
}
