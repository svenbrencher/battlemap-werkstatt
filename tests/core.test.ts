import { describe, expect, it } from "vitest";
import { foundryScene, foundryWalls } from "../src/battlemaps/foundry";
import { cellAt, cellCenter, gridFor, worldSize } from "../src/battlemaps/grid";
import type { Door, MapDoc, Wall } from "../src/battlemaps/types";
import { doorPose, wallRuns } from "../src/battlemaps/walls";

const room = (id: string, x: number, y: number, w: number, h: number): Wall => ({ id, closed: true, style: "stone", pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });
const door = (o: Partial<Door>): Door => ({ id: "d", wall: "a", seg: 1, pos: 1.5, len: 1, kind: "door", open: false, ...o });

describe("Raster", () => {
  it("findet jede Hexmitte im eigenen Feld wieder", () => {
    for (const k of ["hexR", "hexQ"] as const) for (let c = 0; c < 9; c++) for (let r = 0; r < 9; r++) expect(cellAt(k, ...cellCenter(k, c, r))).toEqual([c, r]);
  });
  it("trifft mit Hexfeldern ungefähr die gewünschte Größe", () => {
    const s = worldSize(gridFor("hexR", 24, 16)); expect(s.w).toBe(24.5); expect(Math.abs(s.h - 16)).toBeLessThan(1);
  });
});

describe("Wände", () => {
  it("lässt einen Raum ohne Türen geschlossen", () => { const r = wallRuns(room("a", 0, 0, 4, 3), []); expect(r).toHaveLength(1); expect(r[0].closed).toBe(true); });
  it("öffnet den Zug genau an der Tür", () => {
    const w = room("a", 0, 0, 4, 3), r = wallRuns(w, [doorPose(door({}), [w])!]);
    expect(r).toHaveLength(1); expect(r[0].closed).toBe(false); expect(r[0].pts[0]).toEqual([4, 2]); expect(r[0].pts.at(-1)).toEqual([4, 1]);
  });
  it("öffnet auch eine Tür, die an der ersten Ecke beginnt", () => {
    const w = room("a", 0, 0, 4, 3), r = wallRuns(w, [doorPose(door({ seg: 0, pos: 0.5 }), [w])!]); expect(r.every((x) => !x.closed)).toBe(true);
  });
});

describe("Foundry", () => {
  it("schneidet die Tür aus beiden Wänden benachbarter Räume", () => {
    const f = foundryWalls([room("a", 0, 0, 4, 3), room("b", 4, 0, 4, 3)], [door({})], 100), at4 = f.filter((w) => w.c[0] === 400 && w.c[2] === 400);
    expect(at4.filter((w) => w.door === 1)).toHaveLength(1);
    expect(at4.filter((w) => !w.door).map((w) => [w.c[1], w.c[3]].sort((a, b) => a - b))).toEqual([[0, 100], [200, 300]]);
  });
  it("übersetzt Türarten", () => {
    const one = (o: Partial<Door>) => foundryWalls([room("a", 0, 0, 4, 3)], [door(o)], 100).find((w) => w.c[0] === 400 && w.c[2] === 400 && Math.min(w.c[1], w.c[3]) === 100);
    expect(one({ kind: "secret" })!.door).toBe(2); expect(one({ kind: "window" })).toMatchObject({ door: 0, sight: 0, move: 20 }); expect(one({ kind: "arch" })).toBeUndefined(); expect(one({ open: true })!.ds).toBe(1);
  });
  it("legt das Bild auf die Standardebene und gleicht Bild und Szene ab", () => {
    const doc = { name: "Test", grid: { kind: "hexR", cols: 10, rows: 8, show: true }, walls: [], doors: [] } as unknown as MapDoc, s = foundryScene(doc, 140, "battlemaps/test.jpg");
    expect(s.levels[0]).toMatchObject({ _id: "defaultLevel0000", background: { src: "battlemaps/test.jpg" } }); expect(s.grid).toMatchObject({ type: 2, size: 140 }); expect(s.width).toBe(1470); expect(s.padding).toBe(0);
  });
});
