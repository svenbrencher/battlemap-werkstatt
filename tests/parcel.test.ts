import { describe, expect, it } from "vitest";
import { bounds, cellsToPolys, contentOf, erase, extract, insert, pack, shift } from "../src/battlemaps/parcel";
import { area } from "../src/battlemaps/rooms";
import { parseTemplate } from "../src/battlemaps/templates";
import type { GroundOp, Item, MapDoc, Pt, Wall } from "../src/battlemaps/types";

const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const wall = (id: string, pts: Pt[], closed = true): Wall => ({ id, pts, closed, style: "stone" });
const item = (id: string, x: number, y: number): Item => ({ id, def: "table", layer: "objects", x, y, s: 1, rot: 0, flip: false });
const poly = (pts: Pt[], t: GroundOp["t"] = "planks"): GroundOp => ({ k: "poly", t, pts });
const on = { visible: true, locked: false };
const doc = (p: Partial<MapDoc>): MapDoc => ({ version: 1, id: "m", name: "m", preset: "", created: 0, updated: 0, base: "grass", grid: { kind: "square", cols: 40, rows: 30, show: true }, ground: [], walls: [], doors: [], items: [], lights: [], layers: { ground: on, static: on, objects: on, creatures: on }, ...p });
const room = wall("w", box(2, 2, 6, 4)), next = wall("n", box(8, 2, 4, 4));
const d = doc({ walls: [room, next, wall("i", [[5, 2], [5, 6]], false)], doors: [{ id: "t", wall: "w", seg: 0, pos: 2, len: 1, kind: "door", open: false }], items: [item("a", 4, 4), item("b", 10, 4)],
  ground: [poly(box(0, 0, 40, 30), "dirt"), poly(box(2, 2, 6, 4)), poly(box(8, 2, 4, 4)), { k: "stroke", t: "water", w: 1, pts: [[3, 3], [4, 3]] }, { k: "stroke", t: "dirt", w: 1, pts: [[3, 5], [20, 5]] }],
  lights: [{ id: "l", kind: "torch", x: 3, y: 3, bright: 4, dim: 8, color: "#ffffff" }, { id: "m", kind: "torch", x: 10, y: 3, bright: 4, dim: 8, color: "#ffffff" }] });

describe("Pakete aus Räumen und Elementen", () => {
  const c = contentOf(d, room), p = pack(d, { ...c, zones: [], ground: true });
  it("nimmt Inhalt, Zwischenwand, Boden und Licht eines Raums mit, Nachbarn nicht", () => {
    expect(c.items.map((i) => i.id)).toEqual(["a"]); expect(c.walls.map((w) => w.id)).toEqual(["w", "i"]);
    expect([...p.ground.keys()]).toEqual([d.ground[1], d.ground[3]]); expect([...p.lights]).toEqual(["l"]);
  });
  it("verschiebt alles gemeinsam und legt den Boden obenauf", () => {
    const { doc: n, ops } = shift(d, p, { d: [10, 5] });
    expect(n.walls[0].pts[0]).toEqual([12, 7]); expect(n.walls[1]).toBe(next); expect(n.doors).toEqual(d.doors); expect(n.items[0]).toMatchObject({ x: 14, y: 9 }); expect(n.items[1]).toBe(d.items[1]); expect(n.lights![0]).toMatchObject({ x: 13, y: 8 });
    expect(n.ground.slice(-2)).toEqual(ops); expect(n.ground).toHaveLength(5); expect((ops[0] as { pts: Pt[] }).pts[0]).toEqual([12, 7]);
  });
  it("dreht und vergrößert um die Mitte, Türen bleiben in der Wand", () => {
    const { doc: n } = shift(d, p, { a: Math.PI / 2, f: 2, c: [5, 4] }); const q = n.walls[0].pts[0];
    expect(q[0]).toBeCloseTo(9); expect(q[1]).toBeCloseTo(-2); expect(n.doors[0]).toMatchObject({ pos: 4, len: 1 }); expect(n.items[0].s).toBe(2);
  });
  it("löscht nur, was dazugehört", () => { const n = erase(d, p); expect([n.walls.length, n.doors.length, n.items.length, n.ground.length, n.lights!.length]).toEqual([1, 0, 1, 3, 1]); });
  it("lässt den Boden auf Wunsch liegen", () => expect(pack(d, { ...c, zones: [], ground: false }).ground.size).toBe(0));
  it("nimmt mit dem Rahmen auch Flurböden zwischen offenen Wänden", () => {
    const f = doc({ walls: [wall("x", [[1, 1], [5, 1]], false), wall("y", [[1, 3], [5, 3]], false)], ground: [poly(box(1, 1, 4, 2)), poly(box(0, 0, 40, 30))] });
    expect(pack(f, { items: [], walls: f.walls, zones: [], ground: true }).ground.size).toBe(0); expect([...pack(f, { items: [], walls: f.walls, zones: [box(0.5, 0.5, 5, 3)], ground: true }).ground.keys()]).toEqual([f.ground[0]]);
  });
  it("teilt Felderböden an der Raumgrenze", () => {
    const f = doc({ walls: [room], ground: [{ k: "cells", t: "planks", cells: [[2, 2], [3, 2], [9, 2]] }] }), q = pack(f, { items: [], walls: [room], zones: [], ground: true }), n = shift(f, q, { d: [0.5, 0] }).doc;
    expect(n.ground[0]).toMatchObject({ k: "cells", cells: [[9, 2]] }); expect(n.ground[1]).toMatchObject({ k: "poly" }); expect(area((n.ground[1] as { pts: Pt[] }).pts)).toBeCloseTo(2);
  });
});
describe("Felder als Flächen", () => {
  it("fasst zusammen, trennt Inseln und findet Löcher", () => {
    const ring: Pt[] = []; for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) if (x !== 1 || y !== 1) ring.push([x, y]);
    const r = cellsToPolys("square", [...ring, [6, 6]]); expect(r).toHaveLength(2); const big = r.find((x) => x.holes.length)!; expect(big.pts).toHaveLength(4); expect(area(big.holes[0])).toBeCloseTo(-1);
    const hex = cellsToPolys("hexR", [[0, 0], [1, 0], [0, 1]]); expect(hex).toHaveLength(1); expect(area(hex[0].pts)).toBeCloseTo(3 * 0.8660254, 4);
  });
});
describe("Vorlagen", () => {
  const p = pack(d, { ...contentOf(d, room), zones: [], ground: true }), t = { id: "v-ABCDEFGH12345678", name: "Raum", at: 5, ...extract(d, p) };
  it("setzt mehrfach mit eigenen Kennungen", () => {
    const a = insert(d, t, [10, 10]), b = insert(a.doc, t, [20, 10]); expect(b.doc.walls).toHaveLength(7); expect(new Set(b.doc.walls.map((w) => w.id)).size).toBe(7);
    const door = b.doc.doors.at(-1)!; expect(b.walls).toContain(door.wall); expect(b.doc.walls.find((w) => w.id === door.wall)!.pts[0]).toEqual([22, 12]); expect(bounds(t)).toEqual([2, 2, 8, 6]);
  });
  it("übersteht Speichern und weist Kaputtes ab", () => {
    expect(parseTemplate(JSON.parse(JSON.stringify(t)))).toEqual(t); expect(parseTemplate({ ...t, id: "x" })).toBeNull(); expect(parseTemplate({ ...t, walls: [{ pts: 3 }] })).toBeNull(); expect(parseTemplate(null)).toBeNull();
  });
});
