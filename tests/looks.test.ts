import { describe as suite, expect, it } from "vitest";
import { describe } from "../src/descriptions";
import { plan } from "../src/github";
import { gridFor, harden, likeness, makeSheets, parseLook, styleable, TEST_SHEET } from "../src/looks";
import { stylePrompt } from "../src/prompts";
import { PROPS } from "../src/props";
import { cells, cleanRim, clip, cutout, findBackdrop, segment, type Pixels } from "../src/slice";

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
  it("jedes Element hat eine eigene Beschreibung", () => { for (const p of PROPS) if (styleable(p.id)) expect(describe(p.id, "?"), p.id).not.toBe("?"); });
  it("der Prompt nennt Objekte, leere Felder und Referenz", () => {
    const t = stylePrompt("Aquarell", { texts: ["Fass", "Truhe", "Stuhl"], cols: 2, rows: 2, regional: false, ref: true });
    expect(t).toContain("2 Reihen zu 2 Feldern. Das letzte Feld unten rechts bleibt leer."); expect(t).toContain("2. Truhe"); expect(t).toContain("zweite angehängte Bild"); expect(t).toContain("Stil: Aquarell");
    expect(stylePrompt("x", { texts: ["Fass"], cols: 1, rows: 1, regional: true, ref: false })).toContain("Vorderansicht");
  });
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
  it("der Geräte-Sync holt Stile und lässt fremde Dateien liegen", () => { const p = plan(new Map(), new Map(), new Map([["stile/s-3d_tree-oak.json", "a"], ["anderes/x.json", "b"]]), new Set()); expect(p.pull).toEqual(["stile/s-3d_tree-oak.json"]); });
});
