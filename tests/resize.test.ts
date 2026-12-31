import { expect, it } from "vitest";
import { cellCenter } from "../src/battlemaps/grid";
import { createMap, PRESETS } from "../src/battlemaps/presets";
import { resized, shiftOf, stepOf } from "../src/battlemaps/resize";
import { THEMES } from "../src/shared/themes";
import type { MapDoc } from "../src/battlemaps/types";

const lum = (c: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
it("alle Themes sind gut lesbar", () => {
  for (const { id, c, bar } of THEMES) {
    for (const [a, b] of [["text", "panel"], ["text", "ink"], ["text", "raise"], ["text", "table"], ["text", "deep"], ["soft", "panel"], ["soft", "ink"], ["soft", "table"], ["accent", "panel"], ["accent", "ink"], ["accent", "raise"], ["accent", "table"], ["on", "accent"]] as const) expect(ratio(c[a], c[b]), `${id} ${a}/${b}`).toBeGreaterThanOrEqual(4.5);
    if (bar) { expect(ratio(bar[0], bar[1])).toBeGreaterThan(7); expect(ratio(bar[0], bar[2])).toBeGreaterThan(4.5); expect(ratio(bar[0], "#ffffff")).toBeGreaterThan(7); }
  }
});
const map = (kind: "square" | "hexR" | "hexQ" = "square"): MapDoc => ({ ...createMap(PRESETS[0], kind, 20, 16, false),
  items: [{ id: "a", def: "table", layer: "objects", x: 5, y: 5, s: 1, rot: 0, flip: false }, { id: "b", def: "torch", layer: "objects", x: 18.5, y: 3, s: 1, rot: 0, flip: false }],
  walls: [{ id: "w", pts: [[4, 4], [12, 4]], closed: false, style: "stone" }, { id: "v", pts: [[17, 2], [19, 2]], closed: false, style: "stone" }], doors: [{ id: "d", wall: "v", seg: 0, pos: 1, len: 1, kind: "door", open: false }],
  ground: [{ k: "cells", t: "grass", cells: [[0, 0], [19, 2]] }, { k: "poly", t: "grass", pts: [[4, 4], [12, 4], [12, 8]], holes: [[[5, 5], [6, 5], [6, 6]]] }], lights: [{ id: "l", kind: "torch", x: 18.5, y: 3, bright: 4, dim: 8, color: "#ffffff", item: "b" }, { id: "m", kind: "torch", x: 2, y: 2, bright: 4, dim: 8, color: "#ffffff" }] });
it("Vergrößern links und oben schiebt alles mit", () => {
  const { doc, lost } = resized(map(), { left: 3, top: 2, right: 0, bottom: 1 }); expect(lost).toBe(0); expect([doc.grid.cols, doc.grid.rows]).toEqual([23, 19]);
  expect(doc.items[0]).toMatchObject({ x: 8, y: 7 }); expect(doc.walls[0].pts[0]).toEqual([7, 6]); expect(doc.lights![0]).toMatchObject({ x: 21.5, y: 5 }); expect(doc.ground[0]).toMatchObject({ cells: [[3, 2], [22, 4]] }); expect(doc.ground[1]).toMatchObject({ holes: [[[8, 7], [9, 7], [9, 8]]] });
});
it("Verkleinern entfernt nur, was ganz außerhalb liegt", () => {
  const { doc, lost } = resized(map(), { left: 0, top: 0, right: -10, bottom: 0 }); expect(doc.items.map((i) => i.id)).toEqual(["a"]); expect(doc.walls.map((w) => w.id)).toEqual(["w"]); expect(doc.doors).toEqual([]); expect(doc.lights!.map((l) => l.id)).toEqual(["m"]); expect(doc.ground[0]).toMatchObject({ cells: [[0, 0]] }); expect(lost).toBe(2);
});
it("Hexfelder bleiben im Raster", () => {
  for (const k of ["hexR", "hexQ"] as const) { const g = map(k).grid, e = { left: stepOf(g, "left"), top: stepOf(g, "top"), right: 0, bottom: 0 }, [dx, dy] = shiftOf(g, e); for (const [c, r] of [[0, 0], [3, 5], [4, 2]]) { const a = cellCenter(k, c, r), b = cellCenter(k, c + e.left, r + e.top); expect(b[0]).toBeCloseTo(a[0] + dx); expect(b[1]).toBeCloseTo(a[1] + dy); } }
});
