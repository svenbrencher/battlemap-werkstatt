import { describe, expect, it, vi } from "vitest";
import { foundryScene, foundryTiles, foundryWalls } from "../src/battlemaps/foundry";
import { blockers, lightFor, makeLight, offWall, visible } from "../src/battlemaps/lights";
import { MACRO } from "../src/battlemaps/macro";
import { area, contains, roomAt } from "../src/battlemaps/rooms";
import type { Door, MapDoc, Pt, Wall } from "../src/battlemaps/types";

const room = (id: string, x: number, y: number, w: number, h: number, o: Partial<Wall> = {}): Wall => ({ id, closed: true, style: "stone", pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...o });
const line = (id: string, ...pts: Pt[]): Wall => ({ id, closed: false, style: "stone", pts });
const size = (w: Wall[], p: Pt) => { const r = roomAt(w, p); return r && Math.round((Math.abs(area(r.outer)) - r.holes.reduce((s, h) => s + Math.abs(area(h)), 0)) * 100) / 100; };

describe("Raum finden", () => {
  it("nimmt den Raum, nicht die Umgebung", () => { const w = [room("a", 0, 0, 4, 3)]; expect(size(w, [1, 1])).toBe(12); expect(roomAt(w, [6, 1])).toBeNull(); });
  it("trennt an einer Zwischenwand und an Nachbarräumen", () => { const w = [room("a", 0, 0, 6, 4), line("b", [2, 0], [2, 4]), room("c", 6, 1, 3, 2)]; expect(size(w, [1, 1])).toBe(8); expect(size(w, [4, 1])).toBe(16); expect(size(w, [7, 2])).toBe(6); });
  it("erkennt einen Flur aus zwei Einzelwänden", () => { expect(size([room("a", 0, 0, 4, 6), room("b", 7, 0, 4, 6), line("c", [4, 2], [7, 2]), line("d", [4, 4], [7, 4])], [5, 3])).toBe(6); });
  it("spart einen Raum im Raum aus", () => { const w = [room("a", 0, 0, 10, 10), room("b", 3, 3, 2, 2)]; expect(size(w, [1, 1])).toBe(96); expect(size(w, [4, 4])).toBe(4); });
  it("verträgt frei stehende Wandstücke und schließt kleine Lücken", () => { expect(size([room("a", 0, 0, 6, 4), line("b", [2, 0], [2, 2])], [1, 3])).toBe(24); expect(size([room("a", 0, 0, 6, 4), line("b", [2, 0.2], [2, 3.7])], [1, 3])).toBe(8); });
  it("kreuzende Wände teilen richtig", () => { const w = [line("a", [0, 1], [5, 1]), line("b", [0, 4], [5, 4]), line("c", [1, 0], [1, 5]), line("d", [4, 0], [4, 5])]; expect(size(w, [2, 2])).toBe(9); });
});

describe("Wandhöhe und Zäune", () => {
  const one = (w: Partial<Wall>) => foundryWalls([room("a", 0, 0, 4, 3, w)], [], 100)[0];
  it("sperrt halbhoch nur die Bewegung", () => { expect(one({ low: true })).toMatchObject({ move: 20, sight: 0, light: 0, sound: 0 }); expect(one({ style: "ruin" })).toMatchObject({ move: 20, sight: 20, light: 20 }); expect(one({ style: "iron" })).toMatchObject({ move: 20, sight: 0 }); });
  it("lässt bei gemeinsamer Kante die hohe Wand gewinnen", () => { const f = foundryWalls([room("a", 0, 0, 4, 3, { low: true }), room("b", 4, 0, 4, 3)], [], 100).filter((w) => w.c[0] === 400 && w.c[2] === 400); expect(f).toHaveLength(1); expect(f[0].sight).toBe(20); });
  it("macht aus einer Tür im Zaun ein Tor ohne Sichtsperre", () => { const d: Door = { id: "d", wall: "a", seg: 1, pos: 1.5, len: 1, kind: "door", open: false }; expect(foundryWalls([room("a", 0, 0, 4, 3, { style: "fence", low: true })], [d], 100).find((w) => w.door)).toMatchObject({ door: 1, sight: 0 }); });
});

describe("Licht", () => {
  it("endet an hohen, nicht an halbhohen Wänden", () => {
    const p: Pt = [2, 1.5], far = (w: Wall) => contains(visible(p, 8, blockers([w], [])), [6, 1.5]); expect(far(room("a", 0, 0, 4, 3))).toBe(false); expect(far(room("a", 0, 0, 4, 3, { low: true }))).toBe(true);
  });
  it("fällt durch Fenster und offene Türen", () => { const w = room("a", 0, 0, 4, 3), d = (o: Partial<Door>): Door => ({ id: "d", wall: "a", seg: 1, pos: 1.5, len: 1, kind: "door", open: false, ...o }), far = (x: Door) => contains(visible([2, 1.5], 8, blockers([w], [x])), [6, 1.5]); expect(far(d({}))).toBe(false); expect(far(d({ open: true }))).toBe(true); expect(far(d({ kind: "window" }))).toBe(true); });
  it("rückt Fackeln vor die Wand", () => { const w = [room("a", 0, 0, 4, 3)], q = offWall(w, [2, 0], [2, 0.1]); expect(q[1]).toBeCloseTo(0.35); expect(offWall(w, [2, 0], [2, -0.1])[1]).toBeCloseTo(-0.35); });
  it("erkennt leuchtende Elemente am Namen", () => { expect(lightFor("Lagerfeuer")).toBe("fire"); expect(lightFor("Kerzenleuchter")).toBe("candle"); expect(lightFor("Stuhl")).toBeNull(); });
});

const doc = { name: "Test", grid: { kind: "square", cols: 10, rows: 8, show: true }, walls: [], doors: [], lights: [makeLight("torch", [2, 3])], dark: 0.7 } as unknown as MapDoc;
describe("Foundry-Paket", () => {
  it("rechnet Lichter in Fuß und Pixel um", () => { const s = foundryScene(doc, 100, "x.jpg"); expect(s.lights[0]).toMatchObject({ x: 200, y: 300, config: { bright: 20, dim: 40, animation: { type: "torch" } } }); expect(s.environment.darknessLevel).toBe(0.7); });
  it("setzt Tiles mit der Mitte als Anker", () => { expect(foundryTiles([{ src: "a.png", name: "A", x: 2.5, y: 1, w: 1.24, h: 2, rot: -Math.PI / 2, flip: true }], 100)[0]).toMatchObject({ x: 250, y: 100, width: 124, height: 200, rotation: 270, texture: { anchorX: 0.5, scaleX: -1 } }); });
  it("liest das Paket mit dem Makro in ein nachgestelltes Foundry ein", async () => {
    const scene = foundryScene(doc, 100, "@@karte.jpg", [{ src: "@@stuhl.png", name: "Stuhl", x: 1, y: 1, w: 1, h: 1, rot: 0, flip: false }]);
    const pack = { kind: "battlemap-foundry", folder: "battlemaps/test", files: [{ name: "karte.jpg", type: "image/jpeg", data: btoa("bild") }, { name: "stuhl.png", type: "image/png", data: btoa("stuhl") }], scene };
    const made: string[] = [], created: (typeof scene)[] = [], error = vi.fn();
    const FP = { browse: async (_: string, d: string) => ({ dirs: d === "" ? ["battlemaps"] : [] }), createDirectory: async (_: string, d: string) => { made.push(d); }, upload: async (_: string, d: string, f: File) => ({ path: `${d}/${f.name}` }) };
    const env = { game: { user: { isGM: true } }, ui: { notifications: { info: vi.fn(), warn: vi.fn(), error } }, foundry: { applications: { apps: { FilePicker: { implementation: FP } }, api: { DialogV2: { prompt: async () => new File([JSON.stringify(pack)], "p.json") } } } }, Scene: { create: async (d: typeof scene) => { created.push(d); return { name: d.name, createThumbnail: async () => ({ thumb: "" }), update: vi.fn(), view: vi.fn() }; } } };
    const run = Object.getPrototypeOf(async () => {}).constructor(...Object.keys(env), MACRO); await run(...Object.values(env));
    expect(error).not.toHaveBeenCalled(); expect(made).toEqual(["battlemaps/test"]); expect(created[0].levels[0].background.src).toBe("battlemaps/test/karte.jpg"); expect(created[0].tiles[0].texture.src).toBe("battlemaps/test/stuhl.png"); expect(created[0].name).toBe("Test");
  });
});
