import { describe, expect, it, vi } from "vitest";
import { catNow, layerFor, ownCats, placeOf, standard, type Asset } from "../src/battlemaps/assets";
import { foundryBoards, foundryScene, foundryStack, foundryTokens, type TokenSpec } from "../src/battlemaps/foundry";
import { find, subsOf, views, type Filter } from "../src/battlemaps/library";
import { missingLights } from "../src/battlemaps/lights";
import { MACRO, macroText } from "../src/battlemaps/macro";
import { CATEGORIES, PROPS, REGION_CATEGORIES } from "../src/battlemaps/props";
import { guess } from "../src/battlemaps/sheet";
import { stairLike } from "../src/battlemaps/stairs";
import { catOf, LAYERS, SEARCH, SUBS, THEMES, themesOf } from "../src/battlemaps/taxonomy";
import type { Item, MapDoc } from "../src/battlemaps/types";
import en from "../src/shared/lang/en.json";

const E = en as Record<string, string>, std = PROPS.filter((p) => CATEGORIES.includes(p.cat)), codes = THEMES.flatMap((g) => g[1].map((t) => t[0]));
const twice = (l: string[]) => l.filter((x, i) => l.indexOf(x) !== i);
describe("Gliederung", () => {
  it("jedes Element hat eine eindeutige Kennung, einen eindeutigen Namen und eine Unterablage", () => {
    expect(twice(PROPS.map((p) => p.id))).toEqual([]); expect(twice(std.map((p) => p.name))).toEqual([]); expect(std.filter((p) => !p.sub || catOf(p.sub) !== p.cat).map((p) => p.id)).toEqual([]);
    expect(std.length).toBeGreaterThan(700); expect(twice(Object.values(SUBS).flat())).toEqual([]); expect(Object.keys(SEARCH).filter((s) => !catOf(s))).toEqual([]);
  });
  it("auch auf Englisch heißt jede Kreatur anders, sonst verwechselt Foundry die Akteure", () => { expect(twice(std.filter((p) => p.cat === "Kreaturen").map((p) => E[p.name]))).toEqual([]); });
  it("keine Unterablage und kein Thema ist leer, alle Kürzel sind bekannt", () => {
    for (const s of Object.values(SUBS).flat()) expect(std.filter((p) => p.sub === s).length, s).toBeGreaterThan(1);
    for (const t of codes) expect(std.filter((p) => p.themes!.includes(t)).length, t).toBeGreaterThan(5);
    for (const t of ["bad", "stern", "laden"]) expect(std.filter((p) => p.themes!.includes(t)).length, t).toBeGreaterThan(50);
    expect(std.flatMap((p) => p.themes!).filter((t) => !codes.includes(t))).toEqual([]); expect(twice(codes)).toEqual([]);
  });
  it("Kreaturen liegen auf ihrer Ebene, alle anderen nicht", () => { for (const p of std) expect(p.layer === "creatures", p.id).toBe(LAYERS[p.cat] === "creatures"); });
  it("nur Treppen, Leitern und Luken verbinden Geschosse", () => {
    const l = std.filter((p) => stairLike({ id: "x", def: p.id, x: 0, y: 0, rot: 0, s: 1, layer: p.layer } as Item)).map((p) => p.name); expect(l).toMatchInlineSnapshot(`
      [
        "Treppe",
        "Wendeltreppe",
        "Breite Treppe",
        "Holztreppe",
        "Leiter",
        "Falltür",
        "Offene Luke",
      ]
    `);
  });
  it("jede Lampe leuchtet", () => { expect(std.filter((p) => p.cat === "Beleuchtung" && !p.glow)).toEqual([]); });
  it("nachträglich beleuchtet werden Lampen und Kristalle, aber keine Fliegenpilze", () => { const at = (def: string, x: number) => ({ id: def, def, x, y: 1, rot: 0, s: 1, layer: "static" }) as Item, id = (n: string) => std.find((p) => p.name === n)!.id; expect(missingLights({ items: [at(id("Rote Kristalle"), 1), at(id("Fliegenpilze"), 4), at(id("Runde Feuerstelle"), 7)], walls: [] } as unknown as MapDoc).map((l) => l.kind)).toEqual(["magic", "fire"]); });
});

const f = (o: Partial<Filter> = {}): Filter => ({ floors: false, region: false, view: "alle", query: "", tag: "", ...o });
describe("Suche und Themen", () => {
  it("grenzt eine Ablage nach Unterablagen und ein Thema nach Ablagen ein", () => {
    expect(subsOf(f({ view: "cat:Kreaturen" })).map((x) => x[0])).toEqual(SUBS.Kreaturen); const g = find(f({ view: "cat:Kreaturen", sub: "Goblinoide" })); expect(g.length).toBeGreaterThan(5); expect(g.every((e) => e.sub === "Goblinoide")).toBe(true);
    const l = subsOf(f({ view: "theme:labor" })); expect(l.map((x) => x[0])).toContain("Gegenstände"); expect(l.reduce((s, x) => s + x[1], 0)).toBe(find(f({ view: "theme:labor" })).length);
    expect(subsOf(f({ floors: true }))).toEqual([]); expect(subsOf(f({ view: "fav" }))).toEqual([]);
  });
  it("findet über Thema, Unterablage, Kreaturentyp, Namen zuerst", () => {
    const names = (q: string) => find(f({ query: q })).map((e) => e.name); expect(names("rittersaal").length).toBeGreaterThan(20); expect(names("bestien")).toContain("Braunbär"); expect(names("goblinoid")).toContain("Hobgoblin");
    expect(names("drache")[0].toLowerCase()).toContain("drache");
  });
  it("zählt Themen, aber nicht bei Regionalkarten und Böden", () => { const t = (o: Partial<Filter>) => views(f(o)).filter((g) => g.list.some(([k]) => k.startsWith("theme:"))).length; expect(t({})).toBe(THEMES.length); expect(t({ region: true })).toBe(0); expect(t({ floors: true })).toBe(0); });
  it("Tags eigener Elemente zählen als Thema", () => { const tr = (t: string) => E[t] ?? t; expect(themesOf(["labor", "Great Hall", "Kram"], tr).sort()).toEqual(["labor", "ritter"]); expect(themesOf(undefined, tr)).toEqual([]); });
});

describe("Eigene Elemente aus früheren Fassungen", () => {
  const a = (cat: string, name = "Ding", o = {}): Asset => ({ id: "u-abcdefghij123456", set: "s", setName: "S", name, cat, w: 1, h: 1, src: "", created: 1, ...o });
  it("finden ihren neuen Platz und behalten ihre Ebene", () => {
    expect(placeOf(a("Möbel"))).toEqual({ cat: "Inneneinrichtung" }); expect(placeOf(a("Lampen"))).toEqual({ cat: "Beleuchtung" }); expect(placeOf(a("Natur", "Alte Eiche"))).toEqual({ cat: "Vegetation" }); expect(placeOf(a("Natur", "Großer Felsen"))).toEqual({ cat: "Gelände" });
    expect(["Möbel", "Lampen", "Natur", "Bauteile", "Kreaturen", "Orte"].map((c) => layerFor(a(c)))).toEqual(["objects", "objects", "static", "static", "creatures", "static"]); expect(layerFor(a("Meine", "x", { layer: "static" }))).toBe("static");
  });
  it("dürfen in einer Unterablage liegen, eigene Ablagen bleiben eigene", () => { expect(placeOf(a("Goblinoide"))).toEqual({ cat: "Kreaturen", sub: "Goblinoide" }); expect(layerFor(a("Goblinoide"))).toBe("creatures"); expect(catNow(a("Goblinoide"))).toBe("Goblinoide"); expect(placeOf(a("Schiffe"))).toEqual({ cat: "Schiffe" }); expect(standard("Schiffe")).toBe(false); expect(REGION_CATEGORIES.every(standard)).toBe(true); expect(ownCats(false)).toEqual([]); });
  it("der Name schlägt eine gültige Ablage vor", () => { for (const n of ["Alte Fackel", "Ruderboot aus Holz", "Großer Tisch", "Steinsarg", "Zelt", "Irgendwas", "Bücherstapel klein", "Goblin", "Dunkler Thron"]) expect(standard(guess(n).cat), n).toBe(true); expect(guess("Goblin").cat).toBe("Goblinoide"); });
});

const doc = { name: "Test", grid: { kind: "square", cols: 10, rows: 8, show: true }, walls: [], doors: [], lights: [] } as unknown as MapDoc;
const tok = (o: Partial<TokenSpec> = {}): TokenSpec => ({ src: "@@goblin.png", name: "Snik", actor: "k-goblin|Goblin", x: 2.5, y: 3.5, size: 1, rot: 0, flip: false, side: -1, hidden: false, ...o });
describe("Figuren als Tokens", () => {
  it("rechnet die Mitte in die linke obere Ecke um, auch auf Sechsecken", () => {
    expect(foundryTokens([tok(), tok({ size: 2, x: 4, y: 4, rot: -Math.PI / 2, flip: true }), tok({ size: 0.3 })], 100, "square")).toMatchObject([{ x: 200, y: 300, width: 1, level: "defaultLevel0000", disposition: -1, actorId: "@@akteur:k-goblin|Goblin" }, { x: 300, y: 300, width: 2, rotation: 270, texture: { scaleX: -1 } }, { x: 225, y: 325, width: 0.5 }]);
    expect(foundryTokens([tok()], 100, "hexR")[0]).toMatchObject({ x: 200, y: 292, width: 1 }); expect(foundryTokens([tok()], 100, "hexQ")[0]).toMatchObject({ x: 192, y: 300 });
  });
  it("stehen auf ihrer Ebene oder auf ihrem Teil der gemeinsamen Szene", () => {
    const s = foundryStack([0, 1].map((k) => ({ doc, name: `E${k}`, src: "x", tiles: [], tokens: k ? [tok()] : [] })), 0, [], "Haus", 100); expect(s.tokens).toEqual([expect.objectContaining({ level: s.levels[1]._id, elevation: 10 })]);
    const b = foundryBoards([{ doc, x: 0, y: 0, tiles: [] }, { doc, x: 12, y: 0, tiles: [], tokens: [tok(), tok({ x: -3 })] }], { w: 22, h: 8 }, "Haus", 0, 100, "x"); expect(b.tokens.map((t) => t.x)).toEqual([1400]);
  });
  it("das Makro legt je Art einmal einen Akteur an und findet ihn wieder", async () => {
    const actors: Record<string, unknown>[] = [], folders: Record<string, unknown>[] = [], scenes: ReturnType<typeof foundryScene>[] = [], error = vi.fn();
    const pack = { kind: "battlemap-foundry", folder: "b", files: [{ name: "goblin.png", type: "image/png", data: btoa("x") }], actors: [{ key: "k-goblin|Goblin", name: "Goblin", src: "goblin.png", size: 1, side: -1 }], scene: foundryScene(doc, 100, "karte", [], undefined, [tok(), tok({ name: "Goblin", x: 4.5 })]) };
    const FP = { browse: async () => ({ dirs: ["b"] }), createDirectory: vi.fn(), upload: async (_: string, d: string, g: File) => ({ path: `${d}/${g.name}` }) };
    const env = { game: { user: { isGM: true }, actors, folders }, ui: { notifications: { info: vi.fn(), warn: vi.fn(), error } }, foundry: { applications: { apps: { FilePicker: { implementation: FP } }, api: { DialogV2: { prompt: async () => new File([JSON.stringify(pack)], "p.json") } } } },
      Folder: { create: async (d: object) => { const o = { id: `f${folders.length}`, ...d }; folders.push(o); return o; } }, Actor: { TYPES: ["base", "character", "npc"], createDocuments: async (l: object[]) => { for (const d of l) actors.push({ id: `a${actors.length}`, ...d }); } },
      Scene: { create: async (d: (typeof scenes)[0]) => { scenes.push(d); return { name: d.name, createThumbnail: async () => ({ thumb: "" }), update: vi.fn(), view: vi.fn() }; } } };
    const run = Object.getPrototypeOf(async () => {}).constructor(...Object.keys(env), MACRO); await run(...Object.values(env)); await run(...Object.values(env));
    expect(error).not.toHaveBeenCalled(); expect(folders).toHaveLength(1); expect(actors).toEqual([expect.objectContaining({ name: "Goblin", type: "npc", img: "b/goblin.png", folder: "f0" })]);
    expect(scenes[1].tokens.map((t) => [t.name, t.actorId, t.texture.src])).toEqual([["Snik", "a0", "b/goblin.png"], ["Goblin", "a0", "b/goblin.png"]]); expect(macroText()).toContain("Battlemap-Figuren");
  });
});
