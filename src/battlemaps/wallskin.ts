import type { Pt, WallStyle } from "./types";
import type { Run } from "./walls";

/*
 * Wände im gewählten Stil. Ein Streifen von vier Feldern Länge wiederholt sich entlang der Wand und wird an Ecken
 * auf Gehrung geschnitten. Fels und Hecke haben keine Richtung, sie bekommen ein Flächenmuster.
 */
type C = CanvasRenderingContext2D;
export const STRIP = 4;
/** y, h: Lage und Höhe des Streifens in Feldern quer zur Wand. */
export interface WallSkin { levels: { img: HTMLCanvasElement; shadow: HTMLCanvasElement }[]; y: number; h: number; edge: string }
let skins = new Map<WallStyle, WallSkin>();
export function setWallSkins(m: Map<WallStyle, WallSkin>) { skins = m; }
export const wallSkin = (s: WallStyle) => skins.get(s);
/** Abstand, in dem sich Pfosten oder Fugen wiederholen. Der Streifen wird so gestreckt, dass Pfosten auf den Ecken sitzen. */
const UNIT: Partial<Record<WallStyle, number>> = { stone: STRIP / 9, wood: STRIP / 5, palisade: STRIP / 19, fence: 1, iron: 1, ruin: STRIP / 12, drystone: STRIP / 19 };

/** Mittlere Farbe der deckenden Pixel, abgedunkelt: für Konturen, die zum Bild passen. */
export function darkOf(cv: HTMLCanvasElement, k = 0.38): string {
  const c = document.createElement("canvas"); c.width = c.height = 16; const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(cv, 0, 0, 16, 16);
  const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; r += d[i] * a; g += d[i + 1] * a; b += d[i + 2] * a; n += a; }
  return `rgb(${[r, g, b].map((v) => Math.round((v / (n || 1)) * k)).join(" ")})`;
}
export function makeWallSkin(src: HTMLCanvasElement, y: number, h: number): WallSkin {
  const levels: WallSkin["levels"] = [];
  // Die erste Stufe gibt es immer, auch bei winzigen Bildern: Ohne sie ließe sich keine Karte mehr zeichnen.
  for (let w = src.width; !levels.length || (levels.length < 4 && w >= 90); w = Math.round(w / 2)) {
    const img = document.createElement("canvas"), hh = Math.max(2, Math.round((src.height * w) / src.width)); img.width = w; img.height = hh;
    const c = img.getContext("2d")!; c.imageSmoothingQuality = "high"; c.drawImage(levels[levels.length - 1]?.img ?? src, 0, 0, w, hh);
    const shadow = document.createElement("canvas"); shadow.width = w; shadow.height = hh; const s = shadow.getContext("2d")!; s.drawImage(img, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = "rgb(14 10 16 / .32)"; s.fillRect(0, 0, w, hh);
    levels.push({ img, shadow });
  }
  return { levels, y, h, edge: darkOf(src) };
}

/** Schräge an einer Ecke: Versatz je Feld Abstand von der Mittellinie. */
export function miter(ax: number, ay: number, bx: number, by: number): number {
  const phi = Math.atan2(ax * by - ay * bx, ax * bx + ay * by); return Math.max(-1.3, Math.min(1.3, Math.tan(phi / 2)));
}
/** Mündet ein Ende in eine durchlaufende Wand? Dann hört der Streifen in deren Mitte auf. */
export function joins(p: Pt, runs: Run[], w: number): boolean {
  return runs.some((r) => (r.closed ? [...r.pts, r.pts[0]] : r.pts).some((b, i, l) => {
    if (!i) return false; const a = l[i - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L;
    return t > w / 2 && t < L - w / 2 && Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L < w / 2;
  }));
}
/** full: ganzer Streifen. core: nur der Kern, damit Einmündungen keine Kontur quer durch die Wand behalten. */
export function drawStrips(c: C, runs: Run[], style: WallStyle, skin: WallSkin, w: number, k: number, mode: "shadow" | "full" | "core", all: Run[]) {
  const t = c.getTransform(), px = Math.hypot(t.a, t.b), lv = skin.levels.reduce((a, l) => (l.img.width >= px * STRIP * 0.9 ? l : a), skin.levels[0]), img = mode === "shadow" ? lv.shadow : lv.img, unit = UNIT[style] ?? 1;
  const solid = style === "stone" || style === "wood", H = mode === "core" ? (w * k) / 2 - 0.015 : (Math.abs(skin.y) + skin.h / 2) * k, lap = 0.012; c.imageSmoothingQuality = "high";
  for (const r of runs) {
    const pts = r.closed ? [...r.pts, r.pts[0]] : r.pts, seg = pts.slice(1).map((b, i) => { const a = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, L, x: (b[0] - a[0]) / (L || 1), y: (b[1] - a[1]) / (L || 1) }; }).filter((s) => s.L > 1e-4), n = seg.length, freeA = r.freeA && !joins(r.pts[0], all, w), freeB = r.freeB && !joins(r.pts[r.pts.length - 1], all, w);
    seg.forEach((s, i) => {
      const prev = i ? seg[i - 1] : r.closed ? seg[n - 1] : null, next = i < n - 1 ? seg[i + 1] : r.closed ? seg[0] : null, ext = (solid || style === "ruin" || style === "drystone" ? w / 2 : skin.h) - (mode === "core" ? 0.05 : 0);
      const p = prev ? miter(prev.x, prev.y, s.x, s.y) : 0, q = next ? miter(s.x, s.y, next.x, next.y) : 0, x0 = prev ? -lap : freeA ? -ext : 0, x1 = s.L + (next ? lap : freeB ? ext : 0);
      c.save(); c.transform(s.x, s.y, -s.y, s.x, s.a[0], s.a[1]);
      c.beginPath(); c.moveTo(x0 - H * p, -H); c.lineTo(x1 + H * q, -H); c.lineTo(x1 - H * q, H); c.lineTo(x0 + H * p, H); c.closePath(); c.clip();
      const m = Math.max(1, Math.round(s.L / unit)), P = STRIP * (s.L / (m * unit)), lo = x0 - H * Math.abs(p), hi = x1 + H * Math.abs(q);
      for (let j = Math.floor(lo / P); j * P < hi; j++) c.drawImage(img, j * P, (skin.y - skin.h / 2) * k, P + 0.5 / px, skin.h * k);
      if (solid && mode === "full") { c.strokeStyle = skin.edge; c.lineWidth = 0.08; c.beginPath(); for (const [e, x] of [[!prev && freeA, x0], [!next && freeB, x1]] as const) if (e) { c.moveTo(x, (-w * k) / 2); c.lineTo(x, (w * k) / 2); } c.stroke(); }
      c.restore();
    });
  }
}
