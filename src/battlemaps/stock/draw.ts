import { rng } from "../noise";

/* Zeichenwerkzeug der mitgelieferten Elemente. Gezeichnet wird in Feldern um die Mitte, Licht kommt von links oben. */
export type C = CanvasRenderingContext2D;
export const INK = "#251d18";
export const W1 = "#a87545", W2 = "#8a5b32", W3 = "#5f3c1f", S1 = "#b4b1a6", S2 = "#8f8d85", S3 = "#67665f", IRON = "#5b6067", GOLD = "#d2a440", RED = "#96352f", BLUE = "#365a78", LINEN = "#e2d6b8";

export function ink(c: C, fill: string | null, w = 0.035, line = INK) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (w) { c.strokeStyle = line; c.lineWidth = w; c.lineJoin = c.lineCap = "round"; c.stroke(); }
}
export const box = (c: C, x: number, y: number, w: number, h: number, r = 0.03) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
export const circ = (c: C, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, 7); };
export const oval = (c: C, x: number, y: number, a: number, b: number, t = 0) => { c.beginPath(); c.ellipse(x, y, a, b, t, 0, 7); };
export function line(c: C, pts: number[], w = 0.02, col = INK) {
  c.beginPath(); for (let i = 0; i < pts.length; i += 4) { c.moveTo(pts[i], pts[i + 1]); c.lineTo(pts[i + 2], pts[i + 3]); }
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.stroke();
}
export function lump(c: C, x: number, y: number, r: number, seed: number, n = 9, j = 0.3, sy = 1) {
  const g = rng(seed), p = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, q = r * (1 - j + g() * j); return [x + Math.cos(a) * q, y + Math.sin(a) * q * sy]; });
  c.beginPath(); p.forEach((a, i) => { const b = p[(i + 1) % n]; if (!i) c.moveTo((p[n - 1][0] + a[0]) / 2, (p[n - 1][1] + a[1]) / 2); c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }); c.closePath();
}
export function planks(c: C, x: number, y: number, w: number, h: number, n: number, col = W1, r = 0.04) {
  box(c, x, y, w, h, r); ink(c, col, 0.04);
  const horiz = w >= h, l: number[] = [];
  for (let i = 1; i < n; i++) horiz ? l.push(x, y + (h * i) / n, x + w, y + (h * i) / n) : l.push(x + (w * i) / n, y, x + (w * i) / n, y + h);
  line(c, l, 0.018, W3);
}
export function rock(c: C, r: number, seed: number, sy = 1) {
  lump(c, 0, 0, r, seed, 8, 0.28, sy); ink(c, S2, 0.045);
  lump(c, -r * 0.13, -r * 0.16 * sy, r * 0.62, seed + 1, 7, 0.3, sy); ink(c, S1, 0);
  line(c, [r * 0.1, r * 0.1 * sy, r * 0.5, r * 0.45 * sy, r * 0.1, r * 0.1 * sy, r * 0.42, -r * 0.4 * sy, r * 0.1, r * 0.1 * sy, -r * 0.35, r * 0.4 * sy], 0.022, S3);
}
export function leafTree(c: C, r: number, seed: number, a: string, b: string, d: string) {
  const g = rng(seed);
  lump(c, 0, 0, r, seed, 15, 0.22); ink(c, d, 0.045);
  for (let ring = 0; ring < 3; ring++) {
    const q = r * [0.66, 0.42, 0.14][ring], n = [9, 6, 2][ring];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 6.28 + g() * 0.6, x = Math.cos(t) * q - ring * r * 0.05, y = Math.sin(t) * q - ring * r * 0.05;
      lump(c, x, y, r * (0.32 - ring * 0.02), Math.floor(g() * 1e8), 8, 0.3); ink(c, ring ? (g() < 0.5 ? a : b) : b, 0.016, "rgba(25,35,15,.55)");
    }
  }
}
export function conifer(c: C, r: number, seed: number, cols: string[]) {
  const g = rng(seed);
  [1, 0.72, 0.44].forEach((k, j) => {
    const n = 13; c.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.2832 + j * 0.2, q = r * k * (i % 2 ? 0.7 : 0.92 + g() * 0.08); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    c.closePath(); ink(c, cols[j], 0.03, "#1b2a1d");
  });
  circ(c, 0, 0, r * 0.07); ink(c, W2, 0.015);
}
export function barrelTop(c: C, x: number, y: number, r: number) {
  circ(c, x, y, r); ink(c, W2, 0.035); circ(c, x, y, r * 0.8); ink(c, W1, 0.02);
  line(c, [x - r * 0.3, y - r * 0.72, x - r * 0.3, y + r * 0.72, x + r * 0.05, y - r * 0.78, x + r * 0.05, y + r * 0.78, x + r * 0.42, y - r * 0.66, x + r * 0.42, y + r * 0.66], 0.015, W3);
}
export function crate(c: C, x: number, y: number, s: number) {
  planks(c, x - s / 2, y - s / 2, s, s, 4); const h = s / 2, t = s * 0.14;
  box(c, x - h, y - h, s, t, 0.01); ink(c, W2, 0.02); box(c, x - h, y + h - t, s, t, 0.01); ink(c, W2, 0.02);
  line(c, [x - h + t, y + h - t, x + h - t, y - h + t], 0.075, W3); line(c, [x - h + t, y + h - t, x + h - t, y - h + t], 0.045, W2);
}
export function fire(c: C, r: number) {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.1); g.addColorStop(0, "rgba(255,190,80,.55)"); g.addColorStop(1, "rgba(255,150,40,0)");
  circ(c, 0, 0, r * 2.1); c.fillStyle = g; c.fill();
  for (const [k, col] of [[1, "#c8441c"], [0.68, "#ee8b25"], [0.36, "#fbdf7c"]] as const) {
    c.beginPath(); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.2832, q = r * k * (i % 2 ? 0.58 : 1); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); ink(c, col, k === 1 ? 0.02 : 0);
  }
}
export function books(c: C, x: number, y: number, w: number, h: number, seed: number) {
  const g = rng(seed), cols = [RED, BLUE, "#4e6b45", "#7a5a87", GOLD, LINEN];
  for (let p = x; p < x + w - 0.05;) { const b = Math.min(0.06 + g() * 0.07, x + w - p); box(c, p, y + g() * h * 0.25, b, h * 0.75, 0.01); ink(c, cols[Math.floor(g() * 6)], 0.012); p += b; }
}
export function chair(c: C) { box(c, -0.2, -0.16, 0.4, 0.38, 0.06); ink(c, W1); box(c, -0.23, -0.25, 0.46, 0.11, 0.04); ink(c, W2); }

/* Kreaturen: Spielmarken mit einfachem Zeichen statt Porträt, damit sie auch klein lesbar sind. */
export type Glyph = (c: C) => void;
export function token(col: string, glyph: Glyph): (c: C) => void {
  return (c) => {
    circ(c, 0, 0, 0.45); ink(c, "#e9e2cd", 0.03); circ(c, 0, 0, 0.405); c.strokeStyle = col; c.lineWidth = 0.075; c.stroke();
    circ(c, 0, 0, 0.36); c.strokeStyle = "rgba(37,29,24,.7)"; c.lineWidth = 0.014; c.stroke();
    c.save(); circ(c, 0, 0, 0.355); c.clip(); glyph(c); c.restore();
  };
}
export const eyes = (c: C, y = 0, d = 0.08, r = 0.025, col = INK) => { circ(c, -d, y, r); ink(c, col, 0); circ(c, d, y, r); ink(c, col, 0); };
export const poly = (c: C, p: number[]) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); };
export const G: Record<string, Glyph> = {
  sword: (c) => { c.rotate(0.6); poly(c, [-0.035, 0.08, -0.035, -0.22, 0, -0.29, 0.035, -0.22, 0.035, 0.08]); ink(c, "#c3cad0", 0.02); box(c, -0.12, 0.08, 0.24, 0.05, 0.02); ink(c, GOLD, 0.02); box(c, -0.025, 0.13, 0.05, 0.13, 0.02); ink(c, W2, 0.02); },
  shield: (c) => { c.beginPath(); c.moveTo(-0.2, -0.2); c.lineTo(0.2, -0.2); c.quadraticCurveTo(0.22, 0.1, 0, 0.26); c.quadraticCurveTo(-0.22, 0.1, -0.2, -0.2); ink(c, BLUE, 0.025); line(c, [0, -0.2, 0, 0.25, -0.2, -0.04, 0.2, -0.04], 0.045, LINEN); },
  person: (c) => { c.beginPath(); c.ellipse(0, 0.32, 0.23, 0.22, 0, 0, 7); ink(c, "#7a6a52", 0.025); circ(c, 0, -0.03, 0.14); ink(c, "#cfa27c", 0.025); c.beginPath(); c.arc(0, -0.05, 0.145, 3.3, 6.1); ink(c, W3, 0.02); },
  mask: (c) => { c.beginPath(); c.moveTo(0, -0.3); c.quadraticCurveTo(0.28, -0.1, 0.22, 0.36); c.lineTo(-0.22, 0.36); c.quadraticCurveTo(-0.28, -0.1, 0, -0.3); ink(c, "#4a3354", 0.025); oval(c, 0, 0.02, 0.12, 0.16); ink(c, "#17121a", 0); eyes(c, 0, 0.05, 0.022, "#e6b84b"); },
  bandit: (c) => { circ(c, 0, 0.02, 0.2); ink(c, "#cfa27c", 0.025); c.beginPath(); c.arc(0, 0.02, 0.2, 0.15, 3); c.closePath(); ink(c, RED, 0.02); c.beginPath(); c.arc(0, 0, 0.21, 3.14, 6.28); c.closePath(); ink(c, W3, 0.02); eyes(c, 0.04); },
  goblin: (c) => { poly(c, [-0.1, -0.06, -0.34, -0.14, -0.13, 0.08]); ink(c, "#7f9a45", 0.022); poly(c, [0.1, -0.06, 0.34, -0.14, 0.13, 0.08]); ink(c, "#7f9a45", 0.022); lump(c, 0, 0.02, 0.19, 3, 8, 0.1); ink(c, "#93ae52", 0.025); eyes(c, -0.02, 0.07, 0.035, "#d9b23a"); eyes(c, -0.02, 0.07, 0.014); line(c, [-0.08, 0.11, 0.08, 0.11], 0.022); },
  orc: (c) => { lump(c, 0, 0, 0.24, 5, 8, 0.08); ink(c, "#6f8560", 0.025); c.beginPath(); c.arc(0, -0.06, 0.24, 3.4, 6); c.closePath(); ink(c, "#2c2824", 0); eyes(c, 0, 0.09, 0.025, "#8d231d"); line(c, [-0.1, 0.13, 0.1, 0.13], 0.025); poly(c, [-0.1, 0.14, -0.06, 0.14, -0.08, 0.03]); ink(c, LINEN, 0.014); poly(c, [0.1, 0.14, 0.06, 0.14, 0.08, 0.03]); ink(c, LINEN, 0.014); },
  skull: (c) => { box(c, -0.1, 0.06, 0.2, 0.17, 0.04); ink(c, "#f4efe0", 0.025); circ(c, 0, -0.05, 0.2); ink(c, "#f4efe0", 0.025); box(c, -0.085, 0.07, 0.17, 0.1, 0.02); ink(c, "#f4efe0", 0); eyes(c, -0.03, 0.08, 0.052); poly(c, [0, 0.03, -0.03, 0.09, 0.03, 0.09]); ink(c, INK, 0); line(c, [-0.045, 0.15, -0.045, 0.22, 0, 0.15, 0, 0.22, 0.045, 0.15, 0.045, 0.22], 0.016); },
  zombie: (c) => { lump(c, 0, 0, 0.23, 8, 8, 0.14); ink(c, "#9aa58c", 0.025); eyes(c, -0.03, 0.09, 0.04, "#efe9cf"); eyes(c, -0.03, 0.09, 0.013); box(c, -0.09, 0.09, 0.18, 0.06, 0.02); ink(c, "#4b2323", 0.015); line(c, [0.04, -0.2, 0.13, -0.11, 0.06, -0.12, 0.12, -0.19], 0.018); },
  wolf: (c) => { poly(c, [-0.21, -0.27, -0.05, -0.13, 0.05, -0.13, 0.21, -0.27, 0.22, 0, 0.08, 0.2, 0, 0.27, -0.08, 0.2, -0.22, 0]); ink(c, "#777a80", 0.025); poly(c, [-0.09, 0.05, 0.09, 0.05, 0.04, 0.22, -0.04, 0.22]); ink(c, "#c9c8c2", 0); eyes(c, -0.02, 0.09, 0.026, "#e2b43f"); circ(c, 0, 0.2, 0.035); ink(c, INK, 0); },
  spider: (c) => { const l: number[] = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = -0.12 + i * 0.08, e = -0.27 + i * 0.18; l.push(0, y, s * 0.18, (y + e) / 2 - 0.04, s * 0.18, (y + e) / 2 - 0.04, s * 0.29, e); } line(c, l, 0.028); oval(c, 0, 0.1, 0.13, 0.16); ink(c, "#46363f", 0.02); circ(c, 0, -0.11, 0.09); ink(c, "#46363f", 0.02); eyes(c, -0.14, 0.035, 0.016, "#cf4a3a"); },
  ogre: (c) => { lump(c, 0, 0.02, 0.27, 11, 8, 0.08); ink(c, "#b99468", 0.02); eyes(c, -0.04, 0.09, 0.022); line(c, [-0.15, -0.11, -0.04, -0.08, 0.15, -0.11, 0.04, -0.08], 0.03); box(c, -0.13, 0.1, 0.26, 0.07, 0.03); ink(c, "#54302a", 0.015); poly(c, [-0.07, 0.17, -0.03, 0.17, -0.05, 0.08]); ink(c, LINEN, 0.01); },
  dragon: (c) => { poly(c, [-0.1, -0.12, -0.25, -0.31, -0.02, -0.18]); ink(c, LINEN, 0.014); poly(c, [0.1, -0.12, 0.25, -0.31, 0.02, -0.18]); ink(c, LINEN, 0.014); poly(c, [-0.13, -0.17, 0.13, -0.17, 0.2, -0.02, 0.1, 0.12, 0.08, 0.27, -0.08, 0.27, -0.1, 0.12, -0.2, -0.02]); ink(c, RED, 0.018); eyes(c, -0.03, 0.095, 0.028, "#f0c04a"); line(c, [-0.095, -0.055, -0.095, -0.005, 0.095, -0.055, 0.095, -0.005], 0.012); eyes(c, 0.21, 0.035, 0.012); line(c, [0, -0.14, 0, 0.08], 0.025, "#6d221e"); },
};


export const halo = (c: C, r: number, col: string, a = 0.55) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, "0")); g.addColorStop(1, col + "00"); circ(c, 0, 0, r); c.fillStyle = g; c.fill(); };
export const at = (c: C, x: number, y: number, f: () => void, a = 0) => { c.save(); c.translate(x, y); c.rotate(a); f(); c.restore(); };
export const flame = (c: C, r: number) => { halo(c, r * 3.2, "#ffc45e", 0.6); lump(c, 0, 0, r, 5, 7, 0.3); ink(c, "#f08a2a", 0.012, "#a8451a"); circ(c, 0, 0, r * 0.5); ink(c, "#fff0b0", 0); };
export const candle = (c: C, r: number) => { lump(c, 0, 0, r, 7, 9, 0.18); ink(c, "#f1e7cb", 0.022); circ(c, 0, 0, r * 0.62); ink(c, "#fbf4dd", 0.01, "#b9a77d"); flame(c, r * 0.36); };

/* Kurzformen: erst die Form, dann Füllung und Kontur. */
export const R = (c: C, x: number, y: number, w: number, h: number, fill: string | null, lw = 0.03, r = 0.03) => { box(c, x, y, w, h, r); ink(c, fill, lw); };
export const O = (c: C, x: number, y: number, a: number, b: number, fill: string | null, lw = 0.03, t = 0) => { oval(c, x, y, a, b, t); ink(c, fill, lw); };
export const D = (c: C, x: number, y: number, r: number, fill: string | null, lw = 0.03, col = INK) => { circ(c, x, y, r); ink(c, fill, lw, col); };
export const Q = (c: C, p: number[], fill: string | null, lw = 0.03) => { poly(c, p); ink(c, fill, lw); };
export const M = (c: C, x: number, y: number, r: number, seed: number, fill: string, lw = 0.03, sy = 1, j = 0.25) => { lump(c, x, y, r, seed, 10, j, sy); ink(c, fill, lw); };
/** Stab mit Kontur. */
export const S = (c: C, p: number[], w: number, col: string) => { line(c, p, w + 0.035); line(c, p, w, col); };
/** n-mal rundherum, a ist der Winkel. */
export const turn = (c: C, n: number, f: (i: number, a: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * 6.28319; c.save(); c.rotate(a); f(i, a); c.restore(); } };
/** n Stellen, zufällig im Kreis verteilt, aber immer gleich. */
export const spread = (n: number, r: number, seed: number, f: (x: number, y: number, k: number, i: number) => void, sy = 1) => { const g = rng(seed); for (let i = 0; i < n; i++) { const a = g() * 6.2832, q = Math.sqrt(g()) * r; f(Math.cos(a) * q, Math.sin(a) * q * sy, g(), i); } };
export const curve = (c: C, p: number[], w: number, col = INK) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.stroke(); };
/** Gebogener Schlauch mit Kontur. */
export const T = (c: C, p: number[], w: number, col: string) => { curve(c, p, w + 0.035); curve(c, p, w, col); };
export const wheel = (c: C, x: number, y: number, w: number, h: number) => R(c, x - w / 2, y - h / 2, w, h, W3, 0.025);
export const star = (c: C, r: number, n: number, q = 0.5) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.2832 - 1.5708, k = r * (i % 2 ? q : 1); c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.closePath(); };
