import type { MapDoc, Sun } from "./types";

/*
 * Tageszeit. Die Uhrzeit gibt Licht, Farbe und Schatten vor; jeder Wert lässt sich von Hand übersteuern.
 * Karten ohne Tageszeit behalten den kurzen Schatten nach Südosten und bekommen keinen Filter.
 */
type C = CanvasRenderingContext2D;
export interface Light24 { bright: number; sat: number; tint: string; mix: number; len: number; dir: number }
/** Uhrzeit, bei der Schatten und Farben denen ohne Tageszeit entsprechen. */
export const NEUTRAL = 14.5;
/** Uhrzeit, Helligkeit, Sättigung, Farbe, Stärke der Farbe. */
const DAY: [number, number, number, string, number][] = [
  [0, 0.55, 0.55, "#5a72b8", 0.6], [4.5, 0.55, 0.55, "#5a72b8", 0.6], [6, 0.78, 0.8, "#e0a0a8", 0.4], [7.5, 0.96, 1, "#ffd3a0", 0.35], [10, 1, 1, "#ffffff", 0], [15, 1, 1, "#ffffff", 0],
  [17.5, 1, 1, "#ffc980", 0.35], [19, 0.86, 0.95, "#ff9560", 0.45], [20.5, 0.66, 0.7, "#7a78c0", 0.5], [22, 0.55, 0.55, "#5a72b8", 0.6], [24, 0.55, 0.55, "#5a72b8", 0.6],
];
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hex = (v: number[]) => `#${v.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
/** Höhe von Sonne oder Mond über dem Horizont, 0 bis 1. */
const height = (t: number) => Math.abs(Math.sin(((t - 6) / 12) * Math.PI));
export const isNight = (t: number) => t < 6 || t >= 18;

/** Vorgaben für eine Uhrzeit. dir ist die Himmelsrichtung, in die Schatten fallen, 0 = Norden. */
export function byTime(t: number): Light24 {
  const i = Math.max(1, DAY.findIndex((k) => k[0] >= t)), a = DAY[i - 1], b = DAY[i], k = (t - a[0]) / (b[0] - a[0]), mid = (x: number, y: number) => x + (y - x) * k, ca = rgb(a[3]), cb = rgb(b[3]);
  const arc = (((t - 6) % 12) + 12) % 12, s = height(t);
  return { bright: mid(a[1], b[1]), sat: mid(a[2], b[2]), tint: hex(ca.map((v, n) => mid(v, cb[n]))), mix: mid(a[4], b[4]), len: Math.min(5, 0.7 + 1.15 * (1 / Math.max(0.01, s) - 1)), dir: 270 - arc * 15 };
}
export const lightOf = (s: Sun): Light24 => { const { t, ...own } = s; return { ...byTime(t), ...own }; };

/** Schattenwurf: dx, dy je Einheit Höhe, a die Stärke. swept: Der Schatten reicht vom Fuß bis zur Spitze. */
export interface Cast { dx: number; dy: number; a: number; len: number; swept: boolean }
const PLAIN: Cast = { dx: 0.625, dy: 0.781, a: 1, len: 1, swept: false };
export function castOf(d: Pick<MapDoc, "sun">): Cast {
  if (!d.sun) return PLAIN;
  const l = lightOf(d.sun), r = ((l.dir - 90) * Math.PI) / 180, low = Math.min(1, 0.25 + height(d.sun.t) * 3);
  return { dx: Math.cos(r) * l.len, dy: Math.sin(r) * l.len, a: low * (isNight(d.sun.t) ? 0.55 : 1), len: l.len, swept: true };
}

/** Farbfilter. lum ist der reine Helligkeitsanteil: Lampen und Foundry können ihn ersetzen, die Farbe nicht. */
export function filterOf(d: Pick<MapDoc, "sun">): { sat: number; mul: number[]; lum: number } | null {
  if (!d.sun) return null; const l = lightOf(d.sun), c = rgb(l.tint).map((v) => 1 - l.mix + (l.mix * v) / 255), top = Math.max(...c, 0.01);
  return { sat: l.sat, mul: c.map((v) => v / top), lum: l.bright * top };
}
export function applySun(c: C, d: Pick<MapDoc, "sun">, w: number, h: number, dim = true) {
  const f = filterOf(d); if (!f) return; const lum = dim ? f.lum : Math.max(1, f.lum), gray = (v: number) => `rgb(${v} ${v} ${v})`;
  c.save(); const lay = (op: GlobalCompositeOperation, col: string) => { c.globalCompositeOperation = op; c.fillStyle = col; c.fillRect(0, 0, w, h); };
  if (f.sat < 0.995) lay("saturation", `hsl(0 0% 50% / ${1 - f.sat})`);
  const m = f.mul.map((v) => Math.round(v * Math.min(1, lum) * 255)); if (m.some((v) => v < 254)) lay("multiply", `rgb(${m.join(" ")})`);
  if (lum > 1.005) lay("color-dodge", gray(Math.round((1 - 1 / lum) * 255)));
  c.restore();
}

/** Zieht alles auf der Zeichenfläche um dx, dy Pixel in die Länge. Verdoppeln statt vieler Kopien hält das schnell. */
export function smear(c: C, dx: number, dy: number) {
  const n = Math.min(9, Math.ceil(Math.log2(Math.max(1, Math.hypot(dx, dy) / 1.2)))); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
  for (let i = 1; i <= n; i++) c.drawImage(c.canvas, dx / 2 ** i, dy / 2 ** i); c.restore();
}

const HOURS: [number, string][] = [[4.5, "Nacht"], [6, "Morgengrauen"], [8, "Morgen"], [11, "Vormittag"], [13, "Mittag"], [17, "Nachmittag"], [19, "Abend"], [21, "Dämmerung"], [25, "Nacht"]];
export const clock = (t: number) => `${Math.floor(t) % 24}:${String(Math.round((t % 1) * 60)).padStart(2, "0")}`;
export const partOfDay = (t: number) => HOURS.find((x) => t < x[0])![1];
export const compass = (d: number) => ["N", "NO", "O", "SO", "S", "SW", "W", "NW"][Math.round((((d % 360) + 360) % 360) / 45) % 8];
/** Kurzform für Dateinamen in Foundry, damit nach einer Änderung kein altes Bild erscheint. */
export const sunTag = (d: Pick<MapDoc, "sun">) => { if (!d.sun) return ""; const l = lightOf(d.sun); let h = 7; for (const ch of JSON.stringify([d.sun.t, l])) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0; return `-t${h.toString(36)}`; };

/** Prüft eine Tageszeit aus einer Datei. */
export function parseSun(x: unknown): Sun | undefined {
  const s = x as Sun; if (!s || typeof s !== "object") return; const n = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined), t = n(s.t, 0, 24); if (t === undefined) return;
  const r: Sun = { t }; for (const [k, lo, hi] of [["bright", 0.1, 1.5], ["sat", 0, 1], ["mix", 0, 1], ["len", 0, 6], ["dir", -360, 720]] as const) { const v = n(s[k], lo, hi); if (v !== undefined) r[k] = v; }
  if (typeof s.tint === "string" && /^#[0-9a-f]{6}$/i.test(s.tint)) r.tint = s.tint; return r;
}
