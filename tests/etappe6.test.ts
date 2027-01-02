import { describe, expect, it } from "vitest";
import { parseAssets } from "../src/battlemaps/assets";
import { restack, settle } from "../src/battlemaps/editor";
import { seam } from "../src/battlemaps/floors";
import { foundryWalls } from "../src/battlemaps/foundry";
import { find, tagsOf, views, type Filter } from "../src/battlemaps/library";
import { autoGlow } from "../src/battlemaps/lights";
import { createMap, PRESETS } from "../src/battlemaps/presets";
import { prop, PROPS } from "../src/battlemaps/props";
import { parseMap } from "../src/battlemaps/store";
import { layerOf, layersOf, layerState, type Door, type Item, type Light, type MapDoc, type Wall } from "../src/battlemaps/types";

const it0 = (id: string, x: number, o: Partial<Item> = {}): Item => ({ id, def: "barrel", layer: "objects", x, y: 5, s: 1, rot: 0, flip: false, ...o });
const map = (o: Partial<MapDoc> = {}): MapDoc => ({ ...createMap(PRESETS.find((p) => !p.region)!, "square", 20, 20, false), ...o });
const ids = (l: Item[] | null) => l?.map((i) => i.id).join("") ?? null;

describe("Stapelreihenfolge", () => {
  // a, b und d liegen übereinander, c liegt weit weg
  const l = [it0("a", 5), it0("b", 5.2), it0("c", 15), it0("d", 5.1)];
  it("überspringt, was die Auswahl nicht berührt", () => {
    expect(ids(restack(l, new Set(["b"]), "up"))).toBe("acdb");
    expect(ids(restack(l, new Set(["d"]), "down"))).toBe("adbc");
  });
  it("kennt ganz vorn und ganz hinten", () => {
    expect(ids(restack(l, new Set(["a"]), "front"))).toBe("bcda");
    expect(ids(restack(l, new Set(["a", "c"]), "front"))).toBe("bdac");
    expect(ids(restack(l, new Set(["d"]), "back"))).toBe("dabc");
  });
  it("meldet, wenn nichts zu tun ist", () => {
    expect(restack(l, new Set(["d"]), "up")).toBeNull(); expect(restack(l, new Set(["a"]), "back")).toBeNull(); expect(restack(l, new Set(["c"]), "up")).toBeNull();
    // Andere Ebenen liegen ohnehin darüber oder darunter
    expect(restack([it0("a", 5), it0("x", 5, { layer: "creatures" })], new Set(["a"]), "front")).toBeNull();
  });
});

describe("Lampen und Licht", () => {
  const light: Light = { id: "l", kind: "torch", x: 5, y: 5, bright: 4, dim: 8, color: "#ffaa00", item: "a" };
  it("Licht wandert mit und verschwindet mit der Lampe", () => {
    const a = map({ items: [it0("a", 5)], lights: [light, { ...light, id: "frei", item: undefined }] });
    const b = settle(a, { ...a, items: [it0("a", 7, { y: 6 })] }); expect(b.lights!.map((l) => [l.x, l.y])).toEqual([[7, 6], [5, 5]]);
    expect(settle(a, { ...a, items: [] }).lights!.map((l) => l.id)).toEqual(["frei"]);
  });
  it("jede Lampe leuchtet, ein Fass nicht", () => {
    const lamps = PROPS.filter((p) => p.cat === "Beleuchtung"); expect(lamps.length).toBeGreaterThan(12);
    for (const p of [...lamps, prop("campfire")!, prop("mushrooms")!]) expect(autoGlow(p), p.name).toBeTruthy();
    expect(autoGlow(prop("barrel"))).toBeNull();
  });
});

describe("Ebenen der Regionalkarte", () => {
  it("Schrift und Wege haben eigene Ebenen, alte Karten bleiben unverändert", () => {
    const d = createMap(PRESETS.find((p) => p.region)!, "none", 20, 20, true);
    expect(layersOf(d).map((l) => l.id)).toEqual(["creatures", "labels", "static", "routes", "ground"]);
    expect(layerOf(it0("t", 1, { def: "t-land", layer: "static" }))).toBe("labels"); expect(layerState(d, "routes")).toEqual({ visible: true, locked: false });
    const once = JSON.stringify(parseMap(JSON.stringify(d))); expect(once).not.toContain("labels"); expect(JSON.stringify(parseMap(once))).toBe(once);
    const n = parseMap(JSON.stringify({ ...d, soft: 2, layers: { ...d.layers, labels: { visible: false, locked: true }, routes: "kaputt" } })); expect(n.soft).toBe(2); expect(n.layers.labels).toEqual({ visible: false, locked: true }); expect(n.layers.routes).toBeUndefined();
  });
});

describe("Eigene Elemente und Böden", () => {
  const a = { id: "u-abcdefghij123456", set: "s", setName: "Set", name: "Schiff", cat: "Möbel", w: 1, h: 1, src: "data:image/png;base64,AAAA", created: 1 };
  it("alte Elemente behalten ihre Schreibweise, sonst gleicht der Sync alles neu ab", () => expect(JSON.stringify(parseAssets([a])[0])).toBe(JSON.stringify(a)));
  it("eigene Ablage, Tags und Ebene bleiben erhalten, Unsinn fliegt raus", () => {
    expect(parseAssets([{ ...a, cat: "Schiffe", tags: ["Hafen", "Hafen", 3], layer: "static", quatsch: 1 }])[0]).toEqual({ ...a, cat: "Schiffe", tags: ["Hafen"], layer: "static" });
    expect(parseAssets([{ ...a, id: "f-abcdefghij123456", straight: true }])).toHaveLength(1); expect(parseAssets([{ ...a, id: "x-abcdefghij123456" }])).toHaveLength(0);
  });
  it("Karten mit eigenen Böden bleiben lesbar, auch wenn der Boden fehlt", () => {
    const d = map({ ground: [{ k: "cells", t: "f-abcdefghij123456", cells: [[1, 1]] }] }); expect(parseMap(JSON.stringify(d)).ground).toHaveLength(1);
    expect(() => parseMap(JSON.stringify({ ...d, base: "f-../../x" }))).toThrow();
  });
  it("erkennt unpassende Kachelränder", () => {
    const px = (f: (x: number, y: number) => number) => { const n = 64, d = new Uint8ClampedArray(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.fill(f(x, y), (y * n + x) * 4, (y * n + x) * 4 + 4); return seam(d, n, n); };
    expect(px((x, y) => 128 + 60 * Math.sin((x / 64) * 6.2832) + 40 * Math.cos((y / 64) * 6.2832))).toBeLessThan(1.6); expect(px((x) => x * 4)).toBeGreaterThan(2.2);
  });
});

describe("Bibliothek", () => {
  const f = (o: Partial<Filter> = {}): Filter => ({ floors: false, region: false, view: "alle", query: "", tag: "", ...o });
  it("filtert nach Ablage und sucht überall", () => {
    expect(find(f({ view: "cat:Beleuchtung" })).every((e) => e.cat === "Beleuchtung")).toBe(true);
    expect(find(f({ view: "cat:Inneneinrichtung", query: "kerze" })).map((e) => e.name)).toContain("Kerzenleuchter");
    expect(find(f()).some((e) => e.cat === "Orte")).toBe(false); expect(find(f({ region: true })).some((e) => e.cat === "Orte")).toBe(true);
    expect(find(f({ floors: true, view: "cat:Gebaut" })).map((e) => e.id)).toEqual(["flagstone", "cobble", "planks"]); expect(tagsOf(f())).toEqual([]);
    expect(views(f())[1].list.map((x) => x[1])).toContain("Beleuchtung");
  });
});

describe("Türen in Foundry", () => {
  const w: Wall = { id: "w", pts: [[0, 0], [10, 0]], closed: false, style: "stone" }, door = (kind: Door["kind"]): Door => ({ id: "d", wall: "w", seg: 0, pos: 5, len: kind === "double" ? 2 : 1, kind, open: false });
  const run = (k: Door["kind"]) => foundryWalls([w], [door(k)], 100, (_, len) => `@@tuer-${len}.png`).find((x) => x.animation || x.door)!;
  it("das Blatt hängt am Anfang der Wand und trägt sein Bild", () => {
    const d = run("door"); expect(d.c).toEqual([450, 0, 550, 0]); expect(d.animation).toMatchObject({ type: "swing", texture: "@@tuer-1.png", direction: -1, double: false }); expect(d.flags).toEqual({ core: { textureGridSize: 100 } });
    expect(run("double").animation).toMatchObject({ double: true }); expect(run("grate").animation).toMatchObject({ type: "descend" });
  });
});
