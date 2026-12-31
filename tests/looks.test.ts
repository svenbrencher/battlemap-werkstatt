import { describe as suite, expect, it } from "vitest";
import { battlemapsSync } from "../src/battlemaps/sync";
import { knows } from "../src/shared/sync";
import { allParts, EDGE, kindOf, LAP, SPAN, usedParts } from "../src/battlemaps/parts";
import { createMap, PRESETS } from "../src/battlemaps/presets";
import { plan } from "../src/shared/github";
import { everything, gridFor, harden, likeness, makeSheets, parseLook, styleable, TEST_SHEET } from "../src/battlemaps/looks";
import { commonPrompt } from "../src/battlemaps/prompts";
import { PROPS } from "../src/battlemaps/props";
import { cells, cleanRim, clip, cutout, findBackdrop, seamless, segment, tileRect, type Pixels } from "../src/battlemaps/slice";

const canvas = (w: number, h: number, c: number[]): Pixels => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < data.length; i += 4) data.set([...c, 255], i); return { w, h, data }; };
const rect = (p: Pixels, x0: number, y0: number, w: number, h: number, c: number[]) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) p.data.set([...c, 255], (y * p.w + x) * 4); };
const at = (p: Pixels, x: number, y: number) => [...p.data.slice((y * p.w + x) * 4, (y * p.w + x) * 4 + 4)];

suite("Bögen", () => {
  const all = PROPS.filter((p) => styleable(p.id)).map((p) => p.id), sheets = makeSheets(all);
  it("enthalten jedes Element genau einmal und passen in ihr Raster", () => {
    expect(sheets.flatMap((s) => s.ids).sort()).toEqual([...all].sort());
    for (const s of sheets) { expect(s.ids.length).toBeLessThanOrEqual(s.cols * s.rows); expect(s.ids.every((i) => i.startsWith("r-")) || s.ids.every((i) => !i.startsWith("r-"))).toBe(true); }
  });
  it("lassen Schrift aus und überspringen Unbekanntes", () => { expect(makeSheets(["t-title", "gibtsnicht", "chest", "chest"])).toEqual([{ ids: ["chest"], cols: 1, rows: 1 }]); expect(makeSheets([])).toEqual([]); });
  it("wählen das kleinste passende Raster", () => { expect(gridFor(3)).toEqual([2, 2]); expect(gridFor(7)).toEqual([4, 2]); expect(gridFor(12)).toEqual([4, 3]); });
  it("führen auch Böden, Wände und Türen, getrennt nach Art", () => {
    const l = makeSheets(everything().map((d) => d.id)); expect(new Set(l.flatMap((s) => s.ids)).size).toBe(everything().length);
    for (const s of l) expect(new Set(s.ids.map(kindOf)).size).toBe(1);
    expect(allParts().map((p) => p.id)).toEqual(expect.arrayContaining(["b-planks", "b-sea", "m-stone", "m-cave", "d-door", "d-frame"]));
    for (const p of allParts()) expect(parseLook({ id: `s-3d_${p.id}`, x: 0, y: 0, w: 1, h: 1, src: "data:image/jpeg;base64,AAAA", mask: "data:image/png;base64,AAAA", at: 1 }), p.id).not.toBeNull();
  });
  it("kennen alles, was auf einer Karte liegt", () => {
    const m = createMap(PRESETS[0], "square", 20, 20, true); m.walls = [{ id: "w", closed: false, style: "wood", pts: [[1, 1], [5, 1]] }]; m.doors = [{ id: "d", wall: "w", seg: 0, pos: 2, len: 1, kind: "door", open: false }, { id: "e", wall: "w", seg: 0, pos: 3, len: 1, kind: "secret", open: false }];
    const u = usedParts(m); expect(u).toEqual(expect.arrayContaining([`b-${m.base}`, "m-wood", "d-door", "d-frame"])); expect(u).not.toContain("d-secret");
  });
  it("ein Prompt gilt für alle Bögen", () => {
    const t = commonPrompt("Aquarell", { regional: false, surfaces: true }); expect(t).toContain("Stil: Aquarell"); expect(t).not.toContain("Stilvorlage"); expect(t).toContain("Bodenmuster"); expect(t).toContain("senkrecht von oben");
    const r = commonPrompt("x", { regional: true, surfaces: false }); expect(r).toContain("Vorderansicht"); expect(r).not.toContain("Bodenmuster");
  });
});

suite("Nahtlos", () => {
  it("Anfang und Ende gehen ineinander über", () => {
    const n = 300, p = canvas(n, 4, [0, 0, 0]); for (let y = 0; y < 4; y++) for (let x = 0; x < n; x++) p.data[(y * n + x) * 4] = 40 + x * 0.6; // Helligkeitsverlauf, wie ihn Bildmodelle gern einbauen
    const u = n / SPAN, q = seamless(p, EDGE * u, u, LAP * u); expect(q.w).toBe(250);
    expect(Math.abs(at(q, 0, 1)[0] - at(q, 249, 1)[0])).toBeLessThan(4);
  });
  it("findet die Kachel trotz Ausreißern am Rand", () => { const p = canvas(200, 150, [255, 0, 255]); rect(p, 60, 30, 90, 90, [80, 70, 60]); rect(p, 40, 50, 20, 4, [80, 70, 60]); expect(tileRect(p, { mode: "chroma", color: [255, 0, 255] }, { x0: 0, y0: 0, x1: 200, y1: 150 })).toEqual({ x: 60, y: 30, w: 90, h: 90 }); });
});

suite("Einlesen", () => {
  it("ordnet nach Zellen zu, auch bei losen Teilen und leeren Feldern", () => {
    const p = canvas(400, 300, [255, 0, 255]); rect(p, 40, 40, 60, 60, [120, 80, 40]); rect(p, 230, 60, 40, 30, [90, 90, 90]); rect(p, 310, 60, 40, 30, [90, 90, 90]); rect(p, 60, 200, 80, 50, [60, 120, 40]);
    const bg = findBackdrop(p), cut = cutout(p, bg), c = cells(cut, segment(cut), 2, 2);
    expect(c.map(Boolean)).toEqual([true, true, true, false]);
    expect(c[1]!.px.w).toBeGreaterThanOrEqual(118); expect(Math.abs(c[0]!.px.w - 60)).toBeLessThanOrEqual(2);
  });
  it("nimmt den rosa Saum, lässt Violett aber violett", () => {
    const bg = { mode: "chroma" as const, color: [255, 0, 255] as [number, number, number] };
    const tree = canvas(80, 80, [70, 120, 40]); rect(tree, 0, 0, 80, 2, [170, 70, 150]); rect(tree, 0, 78, 80, 2, [85, 112, 55]); cleanRim(tree, bg);
    expect(at(tree, 40, 0)[3]).toBe(0); const [r, g, b, a] = at(tree, 40, 79); expect(a).toBe(255); expect(r + b - 2 * g).toBeLessThan(-100); expect(at(tree, 40, 40)).toEqual([70, 120, 40, 255]);
    const gem = canvas(80, 80, [140, 70, 190]), was = at(gem, 40, 1); cleanRim(gem, bg); expect(at(gem, 40, 1)).toEqual(was);
  });
  it("kappt, was weit über den Umriss ragt", () => {
    const px = canvas(50, 50, [1, 2, 3]), form = canvas(50, 50, [0, 0, 0]); for (let y = 0; y < 50; y++) for (let x = 25; x < 50; x++) form.data[(y * 50 + x) * 4 + 3] = 0;
    clip(px, form, 3); expect(at(px, 26, 10)[3]).toBe(255); expect(at(px, 35, 10)[3]).toBe(0);
  });
  it("entfernt Schein, behält feste Flächen und macht Zartes deckend", () => {
    const d = new Uint8ClampedArray(4 * 40); for (let i = 0; i < 20; i++) d[i * 4 + 3] = 255; for (let i = 20; i < 40; i++) d[i * 4 + 3] = 90; harden(d); expect(d[3]).toBe(255); expect(d[25 * 4 + 3]).toBe(0);
    const web = new Uint8ClampedArray(4 * 10); for (let i = 0; i < 10; i++) web[i * 4 + 3] = 150; harden(web); expect(web[3]).toBe(255);
  });
  it("erkennt den richtigen Bogen am Umriss, bei gleichem Umriss an der Farbe", () => {
    const m = [255, 0, 255], a = canvas(40, 30, m), b = canvas(40, 30, m), c = canvas(40, 30, m), got = canvas(40, 30, m);
    rect(a, 5, 5, 10, 10, [200, 40, 40]); rect(b, 5, 5, 10, 10, [40, 120, 40]); rect(c, 25, 15, 10, 10, [40, 120, 40]); rect(got, 5, 6, 10, 10, [60, 110, 50]);
    const s = (x: Pixels) => likeness(got.data, m, x.data, m); expect(s(b)).toBeGreaterThan(s(a)); expect(s(a)).toBeGreaterThan(s(c));
  });
});

suite("Stildateien", () => {
  const pic = "data:image/jpeg;base64,AAAA", skin = { id: "s-3d_tree-oak", x: 0, y: 0, w: 1, h: 1, src: pic, mask: pic, at: 5 };
  it("nimmt Gültiges und wirft Fremdes hinaus", () => {
    expect(parseLook({ ...skin, extra: 1 })).toEqual(skin);
    expect(parseLook({ ...skin, src: "javascript:alert(1)" })).toBeNull(); expect(parseLook({ ...skin, id: "s-3d_../x" })).toBeNull(); expect(parseLook({ ...skin, w: 99 })).toBeNull();
    const l = { id: "s-abc", name: "A", prompt: "p", sheets: [TEST_SHEET, { ids: [], cols: 1, rows: 1 }], at: 1 }; expect(parseLook(l)).toEqual({ ...l, sheets: [TEST_SHEET] });
    expect(parseLook(null)).toBeNull(); expect(parseLook({ ...l, ref: "http://x" })).toBeNull();
  });
  it("der Geräte-Sync holt Stile und lässt fremde Dateien liegen", () => { const p = plan(new Map(), new Map(), new Map([["stile/s-3d_tree-oak.json", "a"], ["anderes/x.json", "b"]]), new Set(), (f) => knows([battlemapsSync], f)); expect(p.pull).toEqual(["stile/s-3d_tree-oak.json"]); });
});
