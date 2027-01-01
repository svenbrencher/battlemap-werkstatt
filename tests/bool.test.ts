import { describe, expect, it } from "vitest";
import { common, drawn, merge, minus, size, union } from "../src/battlemaps/bool";
import { extract, insert, pack } from "../src/battlemaps/parcel";
import { circle, reshape } from "../src/battlemaps/shape";
import type { GroundOp, MapDoc, Pt, Wall } from "../src/battlemaps/types";

const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], S = (p: Pt[]) => [{ pts: p, holes: [] }];
const on = { visible: true, locked: false }, room = (id: string, pts: Pt[]): Wall => ({ id, pts, closed: true, style: "stone" }), floor = (pts: Pt[], t: GroundOp["t"] = "planks"): GroundOp => ({ k: "poly", t, pts });
const doc = (walls: Wall[], ground: GroundOp[] = walls.map((w) => floor(w.pts)), p: Partial<MapDoc> = {}): MapDoc => ({ version: 1, id: "m", name: "m", preset: "", created: 0, updated: 0, base: "grass", grid: { kind: "square", cols: 40, rows: 30, show: true }, ground, walls, doors: [], items: [], layers: { ground: on, static: on, objects: on, creatures: on }, ...p });
const poly = (o: GroundOp) => o as Extract<GroundOp, { k: "poly" }>, areaOf = (o: GroundOp) => size([{ pts: poly(o).pts, holes: poly(o).holes ?? [] }]);

describe("Flächen verrechnen", () => {
  const a = S(box(0, 0, 4, 4)), b = S(box(2, 2, 4, 4));
  it("vereint, schneidet, zieht ab", () => { expect(size(union(a, b))).toBeCloseTo(28); expect(union(a, b)[0].pts).toHaveLength(8); expect(size(common(a, b))).toBeCloseTo(4); expect(size(minus(a, b))).toBeCloseTo(12); });
  it("gemeinsame Kante, Ecke, Identisches, Getrenntes", () => {
    expect(union(a, S(box(4, 1, 2, 2)))).toHaveLength(1); expect(union(a, S(box(4, 0, 4, 4)))[0].pts).toHaveLength(4); expect(union(a, S(box(4, 4, 2, 2)))).toHaveLength(2); expect(size(union(a, a))).toBeCloseTo(16); expect(minus(a, a)).toHaveLength(0); expect(union(a, S(box(9, 9, 1, 1)))).toHaveLength(2);
  });
  it("Loch und Teilung", () => { const h = minus(S(box(0, 0, 6, 6)), S(box(2, 2, 2, 2))); expect(h).toHaveLength(1); expect(h[0].holes).toHaveLength(1); expect(size(h)).toBeCloseTo(32); expect(minus(S(box(0, 0, 6, 2)), S(box(2, -1, 2, 4)))).toHaveLength(2); expect(size(union(h, S(box(2, 2, 2, 2))))).toBeCloseTo(36); });
  it("Kreise an vielen Stellen: Die Flächen gehen immer auf", () => {
    for (let i = 0; i < 2000; i++) { const c = S(circle([Math.sin(i * 7.3) * 5, Math.cos(i * 3.1) * 5], 1 + (i % 7) / 2)), q = S(box(-3, -3, 6, 6)), x = size(common(q, c)); expect(Math.abs(size(union(q, c)) - (36 + size(c) - x))).toBeLessThan(0.15); expect(Math.abs(size(minus(q, c)) - (36 - x))).toBeLessThan(0.15); }
  }, 30_000);
});
describe("Räume erweitern und ausschneiden", () => {
  const a = room("a", box(2, 2, 6, 4)), d = doc([a], undefined, { doors: [{ id: "t", wall: "a", seg: 0, pos: 2, len: 1, kind: "door", open: false }, { id: "u", wall: "a", seg: 1, pos: 2, len: 1, kind: "door", open: false }] });
  it("fügt an und behält Wand, Boden und passende Türen", () => {
    const n = drawn(d, box(8, 3, 3, 2), false, true)!; expect(n.walls).toHaveLength(1); expect(n.walls[0].id).toBe("a"); expect(n.ground).toHaveLength(1); expect(poly(n.ground[0]).pts).toBe(n.walls[0].pts); expect(areaOf(n.ground[0])).toBeCloseTo(30); expect(n.doors.map((x) => x.id)).toEqual(["t"]);
  });
  it("schneidet ab, teilt und löscht", () => {
    expect(areaOf(drawn(d, box(6, 0, 5, 5), true, true)!.ground[0])).toBeCloseTo(18); const two = drawn(d, box(4, 0, 2, 9), true, true)!; expect(two.walls).toHaveLength(2); expect(two.ground).toHaveLength(2); expect(new Set(two.walls.map((w) => w.id)).size).toBe(2); const none = drawn(d, box(0, 0, 20, 20), true, true)!; expect([none.walls.length, none.ground.length, none.doors.length]).toEqual([0, 0, 0]);
  });
  it("Aussparung: eigene Wand, Loch im Boden, wieder füllbar, wandert mit", () => {
    const n = drawn(d, box(4, 3, 2, 2), true, true)!; expect(n.walls).toHaveLength(2); expect(n.walls[1].in).toBe("a"); expect(poly(n.ground[0]).holes).toHaveLength(1);
    const back = drawn(n, box(3.5, 2.5, 3, 3), false, true)!; expect(back.walls).toHaveLength(1); expect(poly(back.ground[0]).holes).toBeUndefined(); const half = drawn(n, box(5, 3, 1, 2), false, true)!; expect(areaOf(half.ground[0])).toBeCloseTo(22);
    const moved = reshape(n, n.walls[1].id, n.walls[1].pts.map(([x, y]): Pt => [x + 1, y])); expect(poly(moved.ground[0]).holes![0]).toEqual(moved.walls[1].pts);
    const c = insert(n, extract(n, pack(n, { items: [], walls: n.walls, zones: [], ground: true })), [10, 0]); expect(c.doc.walls[3].in).toBe(c.doc.walls[2].id);
  });
  it("meint den angeschnittenen Raum, nicht den Zaun um alles", () => {
    const f = doc([room("z", box(0, 0, 30, 20)), a], [floor(a.pts)]), n = drawn(f, box(7, 3, 4, 2), false, true)!; expect(n.walls.find((w) => w.id === "z")!.pts).toHaveLength(4); expect(n.walls.find((w) => w.id === "a")!.pts).toHaveLength(8);
    expect(drawn(f, box(20, 10, 2, 2), false, true)).toBeNull(); expect(drawn(doc([a]), box(20, 10, 2, 2), true, true)).toBeNull(); expect(drawn(doc([{ ...a, lock: true }]), box(7, 3, 4, 2), true, true)).toBeNull();
  });
  it("vereint Räume, anderer Boden bleibt", () => {
    const b = room("b", box(8, 2, 4, 4)), m = merge(doc([a, b]), [a, b], true)!; expect(m.walls).toHaveLength(1); expect(m.walls[0].pts).toHaveLength(4); expect(m.ground).toHaveLength(1);
    const k = merge(doc([a, b], [floor(a.pts), floor(b.pts, "dirt")]), [a, b], true)!; expect(k.ground.map(areaOf).sort()).toEqual([16, 24]); expect(merge(doc([a, room("c", box(20, 2, 4, 4))]), [a, room("c", box(20, 2, 4, 4))], true)).toBeNull();
  });
  it("Räume ohne genau passenden Boden", () => {
    const e = doc([a], [{ k: "stroke", t: "cave", w: 9, pts: [[2, 4], [8, 4]] }]), n = drawn(e, box(8, 3, 3, 2), false, true)!; expect(n.ground.at(-1)).toMatchObject({ k: "poly", t: "cave" }); expect(areaOf(n.ground.at(-1)!)).toBeCloseTo(6);
    expect(drawn(e, box(6, 3, 5, 2), true, true)!.ground.at(-1)).toMatchObject({ t: "erase" }); expect(drawn(doc([a], []), box(8, 3, 3, 2), false, true)!.ground).toHaveLength(0);
  });
});
