import { describe, expect, it } from "vitest";
import { THEMES, sheetPrompt } from "../src/battlemaps/prompts";
import { castOf, cutout, extract, findBackdrop, readingOrder, segment, uncast, type Pixels, type RGB } from "../src/battlemaps/slice";

const W = 400, H = 300;
function image(bg: RGB, shapes: [number, number, number, number, RGB][]): Pixels {
  const data = new Uint8ClampedArray(W * H * 4); let s = 7;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = bg; for (const [a, b, w, h, col] of shapes) if (x >= a && y >= b && x < a + w && y < b + h) c = col;
    s = (s * 16807) % 2147483647; const n = (s % 9) - 4; data.set([c[0] + n, c[1] + n, c[2] + n, 255], (y * W + x) * 4);
  }
  return { w: W, h: H, data };
}
const M: RGB = [250, 6, 246], BROWN: RGB = [140, 90, 50], RED: RGB = [170, 40, 35], GREEN: RGB = [80, 130, 60];
const none = { cuts: [], merges: [], whole: false } as { cuts: [number, number, number, number][]; merges: [number, number][][]; whole: boolean };

describe("Sprite-Sheet", () => {
  it("trennt Elemente auf Magenta und behält Rot deckend", () => {
    const src = image(M, [[30, 30, 80, 60, BROWN], [200, 40, 60, 60, RED], [40, 180, 70, 70, GREEN]]), bg = findBackdrop(src); expect(bg.mode).toBe("chroma");
    const cut = cutout(src, bg), seg = segment(cut); expect(seg.parts).toHaveLength(3);
    const red = extract(cut, seg, seg.parts[1]); expect(red.w).toBe(60); expect(red.data[(30 * 60 + 30) * 4 + 3]).toBe(255); expect(red.data[(30 * 60 + 30) * 4]).toBeGreaterThan(160);
  });
  it("entfernt Schatten auf Magenta", () => {
    const dark: RGB = [150, 4, 148], src = image(M, [[60, 60, 80, 60, dark], [50, 50, 80, 60, BROWN]]), cut = cutout(src, findBackdrop(src)), seg = segment(cut);
    expect(seg.parts).toHaveLength(1); expect(extract(cut, seg, seg.parts[0]).w).toBeLessThan(90);
  });
  it("nimmt Magenta aus Lichtschein, lässt Violett aber violett", () => {
    const mix = (c: RGB, a: number) => c.map((v, i) => v * a + M[i] * (1 - a)) as RGB;
    const src = image(M, [[40, 40, 120, 120, BROWN], [70, 70, 60, 60, mix([255, 170, 60], 0.5)], [220, 40, 100, 100, [130, 60, 200]]]), out = cutout(src, findBackdrop(src)).data;
    const glow = (100 * W + 100) * 4, gem = (90 * W + 270) * 4;
    expect(out[glow + 2]).toBeLessThan(110); expect(out[gem + 2]).toBeGreaterThan(185); expect(out[gem + 3]).toBe(255);
  });
  it("entfernt auslaufende Schatten auf Weiß", () => {
    const soft = Array.from({ length: 30 }, (_, i): [number, number, number, number, RGB] => { const v = 246 - i * 3; return [50 + i, 50 + i, 140 - i, 120 - i, [v, v, v]]; });
    const src = image([248, 248, 248], [...soft, [60, 60, 80, 60, BROWN]]), cut = cutout(src, findBackdrop(src)), seg = segment(cut); expect(seg.parts).toHaveLength(1); expect(extract(cut, seg, seg.parts[0]).w).toBeLessThan(86);
  });
  it("behält Weiß im Inneren auf weißem Grund", () => {
    const src = image([248, 248, 248], [[50, 50, 120, 100, BROWN], [80, 80, 40, 30, [250, 250, 250]]]), bg = findBackdrop(src); expect(bg.mode).toBe("plain");
    expect(cutout(src, bg).data[(95 * W + 100) * 4 + 3]).toBe(255);
  });
  it("nimmt Kleinteile mit, lässt gleich große Nachbarn aber getrennt", () => {
    const src = image(M, [[50, 50, 80, 80, BROWN], [133, 80, 8, 8, BROWN], [200, 50, 80, 80, BROWN], [284, 50, 80, 80, GREEN]]), seg = segment(cutout(src, findBackdrop(src))); expect(seg.parts).toHaveLength(3);
  });
  it("fasst zusammen, trennt und übersteht dabei eine Neuberechnung", () => {
    const src = image(M, [[50, 50, 80, 80, BROWN], [200, 50, 80, 80, GREEN]]), cut = cutout(src, findBackdrop(src));
    expect(segment(cut, { ...none, merges: [[[90, 90], [240, 90]]] }).parts).toHaveLength(1);
    const two = segment(cut, { ...none, cuts: [[90, 30, 90, 150]] }); expect(two.parts).toHaveLength(3);
    expect(segment(cut, { ...none, cuts: [[90, 30, 90, 150]], merges: [[[60, 90], [120, 90]]] }).parts).toHaveLength(2);
  });
  it("liest versetzte Reihen von links nach rechts", () => {
    const b = (n: number, x: number, y: number) => ({ n, x0: x, y0: y, x1: x + 50, y1: y + 50 }); expect(readingOrder([b(4, 0, 100), b(2, 100, 12), b(1, 0, 0), b(3, 200, 4), b(5, 100, 92)]).map((q) => q.n)).toEqual([1, 2, 3, 4, 5]);
  });
  it("liest Untereinanderstehendes in versetzten Reihen von oben nach unten", () => {
    // Anordnung aus einem echten Firefly-Sheet
    const b = (n: number, x0: number, y0: number, x1: number, y1: number) => ({ n, x0, y0, x1, y1 });
    const l = [b(1, 67, 30, 388, 377), b(2, 405, 38, 1025, 237), b(3, 443, 240, 606, 387), b(4, 623, 240, 1017, 387), b(5, 70, 435, 371, 650), b(6, 395, 402, 603, 690), b(7, 617, 448, 730, 724), b(8, 742, 440, 1017, 685), b(9, 145, 600, 342, 850), b(10, 85, 835, 348, 1072), b(11, 360, 775, 790, 1082), b(12, 828, 696, 985, 1080)];
    expect(readingOrder(l.reverse()).map((q) => q.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it("gleicht einen Magentastich aus und lässt Orange unberührt", () => {
    const src = image(M, [[40, 40, 120, 120, [130, 75, 100]], [220, 40, 60, 60, [215, 125, 40]]]), bg = findBackdrop(src), cut = cutout(src, bg); expect(castOf(cut, bg)).toBeGreaterThan(8);
    uncast(cut, bg); const wood = (90 * W + 90) * 4, lute = (70 * W + 250) * 4; expect(cut.data[wood + 2]).toBeLessThan(90); expect(Math.abs(cut.data[lute] - 215)).toBeLessThan(12);
  });
  it("beschreibt jedes Thema mit genau neun Objekten", () => { for (const t of THEMES) { expect(t.items).toHaveLength(9); expect(sheetPrompt(t.items)).toContain("neun einzelne"); } });
});
