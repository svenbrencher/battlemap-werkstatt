import { describe, expect, it } from "vitest";
import { foundryStack } from "../src/battlemaps/foundry";
import { addLevel, goTo, levelDocs, sorted } from "../src/battlemaps/levels";
import { connects, leadsTo, outline, stairs, stairsOf } from "../src/battlemaps/stairs";
import { parseMap } from "../src/battlemaps/store";
import { createMap, PRESETS } from "../src/battlemaps/presets";
import type { Item, LinkKind, MapDoc } from "../src/battlemaps/types";

const item = (id: string, def: string, x: number, y: number, link?: LinkKind, rot = 0): Item => ({ id, def, layer: "static", x, y, s: 1, rot, flip: false, ...(link ? { link } : {}) });
/** Keller, Erdgeschoss, Obergeschoss mit den genannten Elementen. */
function house(low: Item[], mid: Item[], top: Item[]): MapDoc {
  const m: MapDoc = { ...createMap(PRESETS[0], "square", 20, 14, false), walls: [{ id: "w", pts: [[2, 2], [10, 2], [10, 8], [2, 8]], closed: true, style: "stone" }], doors: [{ id: "d", wall: "w", seg: 0, pos: 2, len: 1, kind: "door", open: false }], items: mid, lights: [{ id: "l", kind: "torch", x: 5, y: 5, bright: 4, dim: 8, color: "#ffaa00" }], dark: 0 };
  const a = addLevel(m, true, true), b = addLevel(a.doc, false, false), d = b.doc;
  return { ...d, levels: d.levels!.map((l) => (l.id === a.id ? { ...l, body: { ...l.body!, items: top } } : l.id === b.id ? { ...l, body: { ...l.body!, items: low, dark: 0.8 } } : l)) };
}
const short = (d: MapDoc) => stairsOf(d).map((s) => [s.low, s.high, s.parts.map((p) => p.id).sort().join("")]);

describe("Treppen zwischen Geschossen", () => {
  it("erkennt sie am Namen, der Schalter hat Vorrang", () => {
    expect([item("a", "stairs", 1, 1), item("a", "spiral", 1, 1), item("a", "barrel", 1, 1), item("a", "stairs", 1, 1, "none"), item("a", "barrel", 1, 1, "auto")].map(connects)).toEqual([true, true, false, false, true]);
  });
  it("verbindet, was übereinander liegt, und zählt es nur einmal", () => {
    expect(short(house([item("a", "stairs", 5, 5)], [item("b", "stairs", 5, 5)], []))).toEqual([[0, 1, "ab"]]);
    expect(short(house([item("a", "spiral", 5, 5)], [item("b", "spiral", 5, 5)], [item("c", "spiral", 5, 5)]))).toEqual([[0, 2, "abc"]]);
    expect(short(house([item("a", "stairs", 5, 5)], [item("b", "stairs", 5, 5), item("x", "stairs", 9, 5)], [item("c", "stairs", 9, 5)]))).toEqual([[0, 1, "ab"], [1, 2, "cx"]]);
  });
  it("findet ohne Gegenstück eine Richtung und hält sich an die gewählte", () => {
    expect(short(house([], [item("b", "stairs", 5, 5)], []))).toEqual([[1, 2, "b"]]); expect(short(house([], [item("b", "stairs", 5, 5, "down")], []))).toEqual([[0, 1, "b"]]);
    expect(short(house([], [item("b", "stairs", 5, 5, "both")], []))).toEqual([[0, 2, "b"]]); expect(short(house([item("a", "stairs", 5, 5, "down")], [], [item("c", "stairs", 5, 5)]))).toEqual([[1, 2, "c"]]);
    const d = house([item("a", "stairs", 5, 5)], [item("b", "stairs", 5, 5)], []); expect(leadsTo(levelDocs(d), 1, d.items[0])).toEqual([0]); expect(stairs([levelDocs(d)[0]])).toEqual([]);
  });
  it("bleibt beim Lesen erhalten, Unsinn fällt weg", () => {
    const d = house([item("a", "barrel", 5, 5, "up")], [item("b", "stairs", 5, 5, "quer" as LinkKind)], []), p = parseMap(JSON.stringify(d)); expect(p.items[0].link).toBeUndefined(); expect(goTo(p, sorted(p)[0].id).items[0].link).toBe("up");
  });
  it("dreht den Umriss mit", () => { const p = outline(item("a", "stairs", 5, 5, undefined, Math.PI / 2)), q = outline(item("a", "stairs", 5, 5)), w = (o: number[][], k: number) => Math.max(...o.map((x) => x[k])) - Math.min(...o.map((x) => x[k])); expect(w(p, 0)).toBeCloseTo(w(q, 1)); expect(w(p, 1)).toBeCloseTo(w(q, 0)); });
  it("schreibt eine Foundry-Szene mit Ebenen", () => {
    const d = house([item("a", "spiral", 5, 5)], [item("b", "spiral", 5, 5)], [item("c", "spiral", 5, 5)]), docs = levelDocs(d), tile = { src: "x", name: "", x: 3, y: 3, w: 1, h: 1, rot: 0, flip: false };
    const s = foundryStack(docs.map((doc, i) => ({ doc, name: `E${i}`, src: `bild${i}`, tiles: i === 2 ? [tile] : [] })), 1, stairsOf(d), "Haus", 100), id = s.levels.map((l) => l._id);
    expect(s.levels.map((l) => [l.name, l.elevation.bottom, l.elevation.top, l.background.src])).toEqual([["E0", -10, 0, "bild0"], ["E1", 0, 10, "bild1"], ["E2", 10, 20, "bild2"]]); expect(s.initialLevel).toBe(id[1]); expect(new Set(id).size).toBe(3); expect(id.every((x) => /^[A-Za-z0-9]{16}$/.test(x))).toBe(true);
    const on = (k: number) => s.walls.filter((w) => w.levels.join() === id[k]); expect([on(0).length, on(1).filter((w) => w.door).length, on(2).filter((w) => w.door).length]).toEqual([0, 1, 1]); expect(s.walls.every((w) => w.levels.length === 1)).toBe(true);
    expect(s.lights).toEqual([expect.objectContaining({ levels: [id[1]], elevation: 0 })]); expect(s.tiles).toEqual([expect.objectContaining({ levels: [id[2]], elevation: 10 })]);
    const [stair, dark] = s.regions; expect(s.regions).toHaveLength(2); expect(stair).toMatchObject({ levels: id, elevation: { bottom: -10, top: 10, topInclusive: true }, behaviors: [{ type: "changeLevel" }] }); expect(stair.shapes).toHaveLength(1); expect(stair.shapes[0].points).toHaveLength(8);
    expect(dark).toMatchObject({ levels: [id[0]], elevation: { bottom: -10, top: 0 }, behaviors: [{ type: "adjustDarknessLevel", system: { mode: 0, modifier: 0.8 } }] }); expect(s.environment.darknessLevel).toBe(0);
  });
});
