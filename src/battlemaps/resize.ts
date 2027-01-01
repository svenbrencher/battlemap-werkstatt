import { HEX_LONG, worldSize } from "./grid";
import { levelDoc, spread } from "./levels";
import { routeBox } from "./region";
import { opBox, wallBox, type Box } from "./render";
import type { Grid, MapDoc, Pt } from "./types";

/** Felder, die an jeder Seite hinzukommen. Negativ: Sie fallen weg. */
export interface Edges { left: number; right: number; top: number; bottom: number }
export const MIN = 4, MAX = 100;
/** Versetzte Reihen dürfen nur paarweise vor dem Anfang stehen, sonst rutscht das Raster um ein halbes Feld. */
export const stepOf = (g: Grid, side: keyof Edges) => ((g.kind === "hexR" && side === "top") || (g.kind === "hexQ" && side === "left") ? 2 : 1);
export const gridAfter = (g: Grid, e: Edges): Grid => ({ ...g, cols: g.cols + e.left + e.right, rows: g.rows + e.top + e.bottom });
/** Weltmaß, um das der Inhalt wandert. */
export function shiftOf(g: Grid, e: Edges): Pt { const s = HEX_LONG * 0.75; return [g.kind === "hexQ" ? e.left * s : e.left, g.kind === "hexR" ? e.top * s : e.top]; }

/** Neue Kartengröße. Was danach ganz außerhalb liegt, fällt weg; angeschnittene Wände, Böden und Wege bleiben. */
export function resized(d: MapDoc, e: Edges): { doc: MapDoc; lost: number } {
  if (!d.levels) return resizedOne(d, e);
  // Alle Geschosse wachsen gemeinsam, sonst lägen Treppen nicht mehr übereinander
  const { levels, ...top } = d, r = resizedOne(top, e); let lost = r.lost;
  return { doc: spread({ ...r.doc, levels: levels.map((l) => { if (!l.body) return l; const q = resizedOne(levelDoc(d, l.id), e), b = q.doc; lost += q.lost; return { ...l, body: { base: b.base, ground: b.ground, walls: b.walls, doors: b.doors, items: b.items, lights: b.lights, dark: b.dark, sun: b.sun } }; }) }), get lost() { return lost; } };
}
function resizedOne(d: MapDoc, e: Edges): { doc: MapDoc; lost: number } {
  const grid = gridAfter(d.grid, e), { w, h } = worldSize(grid), [dx, dy] = shiftOf(d.grid, e), mv = ([x, y]: Pt): Pt => [x + dx, y + dy], still = !dx && !dy;
  const inside = (x: number, y: number) => x > 0 && y > 0 && x < w && y < h, meets = (b: Box) => b[0] < w && b[2] > 0 && b[1] < h && b[3] > 0;
  const items = d.items.map((i) => (still ? i : { ...i, x: i.x + dx, y: i.y + dy })).filter((i) => inside(i.x, i.y)), kept = new Set(items.map((i) => i.id));
  const walls = d.walls.map((q) => (still ? q : { ...q, pts: q.pts.map(mv) })).filter((q) => meets(wallBox(q))), wallIds = new Set(walls.map((q) => q.id));
  const doors = d.doors.filter((q) => wallIds.has(q.wall)), routes = d.routes?.map((r) => (still ? r : { ...r, pts: r.pts.map(mv) })).filter((r) => meets(routeBox(r)));
  const lights = d.lights?.map((l) => (still ? l : { ...l, x: l.x + dx, y: l.y + dy })).filter((l) => (l.item ? kept.has(l.item) : inside(l.x, l.y)));
  const ground = d.ground.map((o) => (still ? o : o.k === "cells" ? { ...o, cells: o.cells.map(([c, r]): Pt => [c + e.left, r + e.top]) } : o.k === "poly" ? { ...o, pts: o.pts.map(mv), ...(o.holes ? { holes: o.holes.map((l) => l.map(mv)) } : {}) } : { ...o, pts: o.pts.map(mv) }))
    .map((o) => (o.k === "cells" ? { ...o, cells: o.cells.filter(([c, r]) => c >= 0 && r >= 0 && c < grid.cols && r < grid.rows) } : o)).filter((o) => (o.k === "cells" ? o.cells.length : meets(opBox(o))));
  const freeLights = (l: MapDoc["lights"]) => l?.filter((q) => !q.item).length ?? 0;
  return { doc: { ...d, grid, items, walls, doors, ground, ...(routes ? { routes } : {}), ...(lights ? { lights } : {}) }, lost: d.items.length - items.length + d.walls.length - walls.length + (d.routes?.length ?? 0) - (routes?.length ?? 0) + freeLights(d.lights) - freeLights(lights) };
}
