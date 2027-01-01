import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addLevel, canon, carry, copyInto, current, dropLevel, goTo, levelDoc, levelDocs, levelName, line, multi, near, oneRoom, place, sheetOf, sorted, swapLevel } from "../src/battlemaps/levels";
import { usedParts } from "../src/battlemaps/parts";
import { resized } from "../src/battlemaps/resize";
import { foundryBoards } from "../src/battlemaps/foundry";
import { parseMap } from "../src/battlemaps/store";
import type { MapDoc, Pt } from "../src/battlemaps/types";

const on = { visible: true, locked: false }, box: Pt[] = [[2, 2], [8, 2], [8, 6], [2, 6]];
const map = (p: Partial<MapDoc> = {}): MapDoc => ({ version: 1, id: "m", name: "Haus", preset: "tavern", created: 1, updated: 2, base: "grass", grid: { kind: "square", cols: 20, rows: 12, show: true }, ground: [{ k: "poly", t: "planks", pts: box }], walls: [{ id: "w", pts: box, closed: true, style: "stone" }], doors: [{ id: "d", wall: "w", seg: 0, pos: 2, len: 1, kind: "door", open: false }], items: [{ id: "i", def: "bed", layer: "objects", x: 4, y: 4, s: 1, rot: 0, flip: false }], lights: [{ id: "l", kind: "torch", x: 5, y: 5, bright: 2, dim: 4, color: "#ffaa00" }], dark: 0, sun: { t: 20 }, layers: { ground: on, static: on, objects: on, creatures: on }, ...p });
const house = () => { const a = addLevel(map(), true, true), b = addLevel(a.doc, false, false); return { doc: b.doc, top: a.id, low: b.id, home: b.doc.level! }; };

describe("Geschosse", () => {
  it("legt an, benennt nach der Lage und übernimmt nur Räume", () => {
    const { doc, top, low, home } = house(); expect(sorted(doc).map((l) => levelName(doc, l))).toEqual(["Keller", "Erdgeschoss", "1. Obergeschoss"]); expect(sorted({ ...doc, preset: "dungeon" }).map((l) => levelName({ ...doc, preset: "dungeon" }, l))).toEqual(["Ebene 2", "Ebene 1", "1. Obergeschoss"]);
    expect(doc.level).toBe(home); const t = levelDoc(doc, top); expect([t.walls.length, t.doors.length, t.ground.length, t.items.length, t.lights!.length]).toEqual([1, 1, 1, 0, 0]); expect(t.walls[0].id).not.toBe("w"); expect(t.doors[0].wall).toBe(t.walls[0].id); expect(t.sun).toEqual({ t: 20 });
    const c = levelDoc(doc, low); expect([c.base, c.walls.length, c.sun]).toEqual(["rock", 0, undefined]); expect(near(doc, 1)!.id).toBe(top); expect(near(doc, -1)!.id).toBe(low);
  });
  it("wechselt verlustfrei, jedes Geschoss bleibt für sich", () => {
    const { doc, top, home } = house(), up = goTo(doc, top); expect(up.items).toHaveLength(0); expect(current(up)!.body).toBeUndefined(); const edit = { ...up, items: [{ ...doc.items[0], id: "neu" }] }, back = goTo(edit, home); expect(back.items[0].id).toBe("i"); expect(goTo(back, top).items[0].id).toBe("neu"); expect(goTo(doc, "gibt's nicht")).toBe(doc);
  });
  it("Ansehen ist keine Änderung für den Sync", () => {
    const { doc, top, low } = house(), text = JSON.stringify(canon(parseMap(JSON.stringify(doc))));
    for (const d of [goTo(doc, top), goTo(doc, low), goTo(goTo(doc, low), top), parseMap(JSON.stringify(goTo(doc, low)))]) expect(JSON.stringify(canon(parseMap(JSON.stringify(d))))).toBe(text); expect(JSON.stringify(canon(parseMap(text)))).toBe(text);
    const one = parseMap(JSON.stringify(map())); expect(canon(one)).toBe(one);
  });
  it("löscht, rückt nach und wird wieder einfach", () => {
    const { doc, top, low, home } = house(), a = dropLevel(doc, home); expect(sorted(a).map((l) => [l.id, l.n])).toEqual([[low, -1], [top, 0]]); expect(a.level).toBe(low); parseMap(JSON.stringify(a));
    const b = dropLevel(a, top); expect(b.levels).toBeUndefined(); expect(b.level).toBeUndefined(); expect(b.base).toBe("rock"); expect(sorted(dropLevel(doc, low)).map((l) => l.n)).toEqual([0, 1]); expect(sorted(swapLevel(doc, top, -1)).map((l) => l.id)).toEqual([low, top, home]);
    const deep = addLevel(addLevel(map(), false, false).doc, false, false).doc, gone = dropLevel(deep, deep.level!); expect(sorted(gone).map((l) => l.n)).toEqual([-1, 0]); parseMap(JSON.stringify(gone));
  });
  it("kopiert einen Raum an dieselbe Stelle", () => { const { doc, low } = house(), n = levelDoc(copyInto(doc, low, oneRoom(doc, "w")!), low); expect(n.walls[0].pts).toEqual(box); expect(n.ground).toHaveLength(1); expect(n.items).toHaveLength(0); expect(n.lights).toHaveLength(0); });
  it("Rückgängig behält Namen, Platz und Licht von jetzt", () => {
    const { doc, top, home } = house(), now = goTo({ ...doc, dark: 0.5, levels: doc.levels!.map((l) => (l.id === top ? { ...l, name: "Dach", x: 99, body: { ...l.body!, dark: 0.7 } } : l)) }, top), r = carry(doc, now);
    expect([r.level, r.dark]).toEqual([home, 0.5]); const t = r.levels!.find((l) => l.id === top)!; expect([t.name, t.x, t.body!.dark]).toEqual(["Dach", 99, 0.7]); const first = carry(map(), { ...doc, dark: 0.3 }); expect(first.levels).toBeUndefined(); expect(first.dark).toBe(0.3); parseMap(JSON.stringify(r));
  });
  it("lehnt beschädigte Geschosse ab und prüft jedes", () => {
    const { doc } = house(), t = (f: (d: any) => void) => { const d = JSON.parse(JSON.stringify(doc)); f(d); return () => parseMap(JSON.stringify(d)); };
    expect(t((d) => { d.level = "x"; })).toThrow(/keine Kartendatei/); expect(t((d) => { d.levels[1].n = 7; })).toThrow(); expect(t((d) => { d.levels[1].body.walls = [{}]; })).toThrow(); expect(t((d) => { d.levels[1].id = d.levels[0].id; })).toThrow();
    expect(t((d) => { d.levels[1].body.items = [{ id: "q", def: "gibtsnicht", layer: "objects", x: 1, y: 1, s: 1, rot: 0 }]; })().levels![1].body!.items).toEqual([]); expect(multi(t((d) => { d.levels[1].x = null; })())).toBe(true); expect(levelDocs(map())).toHaveLength(1);
  });
  it("Größe gilt für alle, benutzte Teile kommen aus allen", () => {
    const { doc, top } = house(), r = resized(doc, { left: 3, right: 9, top: 0, bottom: 0 }); expect(levelDoc(r.doc, top).walls[0].pts[0]).toEqual([5, 2]); expect(new Set(r.doc.levels!.map((l) => `${l.x}|${l.y}`)).size).toBe(3); parseMap(JSON.stringify(r.doc)); expect(r.lost).toBe(0); expect(resized(doc, { left: -10, right: 0, top: 0, bottom: 0 }).lost).toBe(4);
    expect(usedParts(doc)).toContain("b-rock"); expect(usedParts(doc)).toContain("b-grass");
  });
  it.each(["square", "hexR", "hexQ"] as const)("ordnet ohne Überdeckung an: %s", (kind) => {
    const a = addLevel(map({ grid: { kind, cols: 9, rows: 7, show: true } }), true, false), d = a.doc, s = sheetOf(d); expect(s.boards[1].x).toBeGreaterThanOrEqual(s.w / 2); const p = place(d, a.id, [1.2, 0.4]); expect(p).not.toEqual([0, 0]);
    const e = { ...d, levels: d.levels!.map((l) => (l.id === a.id ? { ...l, x: p[0], y: p[1] } : l)) }, q = sheetOf(e); expect(Math.min(...q.boards.map((b) => b.x))).toBe(0); expect(q.w * q.h).toBeGreaterThan(s.boards.length * 40); const c = line(d, false); expect(c.find((l) => l.id === a.id)!.y).toBe(0);
  });
  it("Nebeneinander für Foundry: alles am richtigen Platz, nichts ragt hinüber", () => {
    const { doc } = house(), d = { ...doc, walls: [...doc.walls, { id: "z", pts: [[15, 9], [30, 9]] as Pt[], closed: false, style: "stone" as const }], lights: [...doc.lights!, { ...doc.lights![0], id: "raus", x: 25 }] }, s = sheetOf(d), home = s.boards[1];
    const f = foundryBoards(s.boards.map((b) => ({ ...b, tiles: b.doc.items.map((i) => ({ src: "x", name: "", x: i.x, y: i.y, w: 1, h: 1, rot: 0, flip: false })) })), s, "Haus", 0, 100, "bild.jpg");
    expect([f.width, f.height, f.name]).toEqual([6400, 1200, "Haus"]); expect(f.lights.map((l) => l.x)).toEqual([(home.x + 5) * 100]); expect(f.tiles.map((t) => t.x)).toEqual([(home.x + 4) * 100]); expect(Math.max(...f.walls.filter((w) => w.c[1] === 900 && w.c[3] === 900).map((w) => Math.max(w.c[0], w.c[2])))).toBe((home.x + 20) * 100);
    expect(f.walls.filter((w) => w.c[0] === home.x * 100 && w.c[2] === home.x * 100)).toHaveLength(1); expect(f.walls.filter((w) => w.door)).toHaveLength(2); expect(f.levels).toHaveLength(1);
  });
  // Eingefrorene Datei der ersten Fassung mit Geschossen. Nie neu erzeugen: Sie beweist, dass ältere Dateien lesbar bleiben.
  it("liest die Datei der ersten Fassung mit Geschossen", () => {
    const text = readFileSync(new URL("./fixtures/v1-geschosse.json", import.meta.url), "utf8"), d = parseMap(text); expect(sorted(d).map((l) => levelName(d, l))).toEqual(["Gewölbe", "Erdgeschoss", "1. Obergeschoss"]);
    expect(current(d)!.n).toBe(1); expect(levelDocs(d).map((x) => [x.walls.length > 0, x.items.length > 0])).toEqual([[false, false], [true, true], [true, false]]);
  });
});
