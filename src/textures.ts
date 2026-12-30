import { noise, rng } from "./noise";
import type { TerrainId, WallStyle } from "./types";

/** Eine Textur deckt 4 × 4 Felder ab und kachelt nahtlos. */
export const TEX_CELLS = 4;
const S = 512;

export interface Terrain {
  id: TerrainId; name: string; edge: string; edgeW: number;
  /** Naturflächen bekommen unregelmäßige Ränder, gebaute bleiben gerade. */
  rough: boolean;
  /** Vertiefte Flächen bekommen einen Schatten nach innen. */
  sunk?: string;
  paint: (c: CanvasRenderingContext2D) => void;
  /** Symbole, die auf Regionalkarten von selbst in der Fläche wachsen. */
  glyph?: Glyph;
}
export type Glyph = "tree" | "fir" | "peak" | "hill" | "dune" | "reed" | "dead" | "tuft";

type C = CanvasRenderingContext2D;
type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

function wash(c: C, a: string, b: string, scale = 4, grain = 7, seed = 0) {
  const img = c.createImageData(S, S), A = hex(a), B = hex(b), r = rng(seed + 9);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * scale, v = (y / S) * scale;
    let n = noise(u + 0, v + 0, scale) * 0.55 + noise(u * 2, v * 2, scale * 2) * 0.28 + noise(u * 6, v * 6, scale * 6) * 0.17;
    n = Math.max(0, Math.min(1, (n - 0.5) * 1.7 + 0.5));
    const g = (r() - 0.5) * grain, i = (y * S + x) * 4;
    for (let k = 0; k < 3; k++) img.data[i + k] = A[k] + (B[k] - A[k]) * n + g;
    img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}
/** Zeichnet eine Marke mit Umlauf an den Rändern. */
function wrap(c: C, x: number, y: number, r: number, f: () => void) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    const X = x + ox, Y = y + oy;
    if (X + r < 0 || Y + r < 0 || X - r > S || Y - r > S) continue;
    c.save(); c.translate(X, Y); f(); c.restore();
  }
}
function scatter(c: C, n: number, seed: number, r: number, f: (rand: () => number) => void) {
  const g = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = g() * S, y = g() * S, s = Math.floor(g() * 1e9);
    wrap(c, x, y, r, () => f(rng(s)));
  }
}
function blob(c: C, r: number, rand: () => number, n = 8, j = 0.35) {
  c.beginPath();
  const p: [number, number][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = r * (1 - j / 2 + rand() * j); p.push([Math.cos(a) * q, Math.sin(a) * q]); }
  for (let i = 0; i < n; i++) {
    const [x, y] = p[i], [x2, y2] = p[(i + 1) % n];
    if (!i) c.moveTo((p[n - 1][0] + x) / 2, (p[n - 1][1] + y) / 2);
    c.quadraticCurveTo(x, y, (x + x2) / 2, (y + y2) / 2);
  }
  c.closePath();
}
function pebbles(c: C, n: number, seed: number, fill: string, line: string, max = 6) {
  scatter(c, n, seed, 12, (r) => { blob(c, 2 + r() * max, r, 6); c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = 1.2; c.stroke(); });
}
function tufts(c: C, n: number, seed: number, col: string, len = 11) {
  scatter(c, n, seed, 16, (r) => {
    c.strokeStyle = col; c.lineWidth = 1.6; c.lineCap = "round"; c.beginPath();
    for (let i = -1; i <= 1; i++) { c.moveTo(i * 2.4, 0); c.quadraticCurveTo(i * 3, -len * 0.5, i * (4 + r() * 3), -len * (0.7 + r() * 0.4)); }
    c.stroke();
  });
}
function cracks(c: C, n: number, seed: number, col: string, len = 40) {
  scatter(c, n, seed, len * 1.6, (r) => {
    let a = r() * 6.3, x = 0, y = 0; c.strokeStyle = col; c.lineWidth = 1.6; c.lineJoin = "round"; c.beginPath(); c.moveTo(0, 0);
    for (let i = 0; i < 5; i++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * len / 5; y += Math.sin(a) * len / 5; c.lineTo(x, y); }
    c.stroke();
  });
}
function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }

export const TERRAINS: Terrain[] = [
  { id: "flagstone", name: "Steinplatten", edge: "#2b2b2c", edgeW: 0.05, rough: false, paint: (c) => {
    c.fillStyle = "#5e5f5c"; c.fillRect(0, 0, S, S);
    const r = rng(4), u = S / 8;
    // Platten in 1×1- und 2×1-Verbänden
    for (let y = 0; y < 8; y++) for (let x = 0, first = true; x < 8;) {
      const wide = x < 7 && r() < 0.38 && !first ? 2 : 1; first = false;
      const v = 138 + r() * 34, t = r() * 10;
      rr(c, x * u + 2.5, y * u + 2.5, wide * u - 5, u - 5, 6);
      c.fillStyle = `rgb(${v + t},${v + 3},${v - 8})`; c.fill();
      c.strokeStyle = "rgba(255,255,245,.22)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x * u + 6, (y + 1) * u - 8); c.lineTo(x * u + 6, y * u + 5); c.lineTo((x + wide) * u - 8, y * u + 5); c.stroke();
      x += wide;
    }
    cracks(c, 9, 12, "rgba(50,50,48,.5)"); scatter(c, 260, 6, 4, (q) => { c.fillStyle = `rgba(40,40,38,${0.08 + q() * 0.14})`; c.fillRect(0, 0, 2.4, 2.4); });
  } },
  { id: "cobble", name: "Kopfsteinpflaster", edge: "#35312c", edgeW: 0.045, rough: false, paint: (c) => {
    wash(c, "#59534a", "#69625a"); const r = rng(8), n = 16, u = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 128 + r() * 44, sd = Math.floor(r() * 1e9);
      wrap(c, (x + 0.5 + (y % 2) * 0.5) * u, (y + 0.5) * u, u, () => {
        blob(c, u * 0.47, rng(sd), 7, 0.22); c.fillStyle = `rgb(${v + 6},${v},${v - 12})`; c.fill();
        c.strokeStyle = "rgba(38,33,28,.55)"; c.lineWidth = 1.5; c.stroke();
        c.fillStyle = "rgba(255,250,235,.13)"; c.beginPath(); c.arc(-u * 0.12, -u * 0.13, u * 0.17, 0, 7); c.fill();
      });
    }
  } },
  { id: "planks", name: "Holzdielen", edge: "#35210f", edgeW: 0.05, rough: false, paint: (c) => {
    const r = rng(21), rows = 12, u = S / rows;
    for (let y = 0; y < rows; y++) {
      const off = r() * S, v = r();
      for (const part of [0, 1]) {
        const k = 0.9 + r() * 0.22, col = `rgb(${158 * k},${113 * k},${70 * k})`;
        for (const o of [-S, 0, S]) { c.fillStyle = col; c.fillRect(off + (part * S) / 2 + o, y * u, S / 2, u); }
      }
      c.strokeStyle = "rgba(70,42,20,.28)"; c.lineWidth = 1.2;
      for (let g = 0; g < 4; g++) { const gy = y * u + (g + 0.6) * u / 4.4; c.beginPath(); for (let x = 0; x <= S; x += 16) c.lineTo(x, gy + (noise((x / S) * 8, y * 3 + g + v, 8) - 0.5) * 7); c.stroke(); }
      c.strokeStyle = "#4c2f18"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, y * u); c.lineTo(S, y * u);
      for (const e of [0, 1]) { const ex = (off + (e * S) / 2) % S; c.moveTo(ex, y * u); c.lineTo(ex, (y + 1) * u); }
      c.stroke();
      c.fillStyle = "#3c2512";
      for (const e of [0, 1]) for (const dx of [-7, 7]) for (const dy of [0.28, 0.72]) wrap(c, (off + (e * S) / 2 + dx + S) % S, (y + dy) * u, 3, () => { c.beginPath(); c.arc(0, 0, 1.8, 0, 7); c.fill(); });
    }
  } },
  { id: "cave", name: "Höhlenboden", edge: "#1f1b1c", edgeW: 0.07, rough: true, paint: (c) => {
    wash(c, "#6d6560", "#8b827a", 4, 10); cracks(c, 14, 3, "rgba(45,38,36,.45)", 60); pebbles(c, 70, 5, "#978d84", "rgba(45,38,36,.6)", 5);
  } },
  { id: "rock", name: "Fels", edge: "#1a181b", edgeW: 0.06, rough: true, paint: (c) => {
    wash(c, "#37343a", "#4a464b", 4, 8);
    // Schraffur wie auf gezeichneten Dungeonplänen
    scatter(c, 210, 17, 26, (r) => { c.rotate(Math.floor(r() * 4) * 0.785 + (r() - 0.5) * 0.3); c.strokeStyle = r() < 0.5 ? "rgba(18,16,20,.5)" : "rgba(150,144,150,.16)"; c.lineWidth = 2; c.lineCap = "round"; c.beginPath(); for (let i = -1; i <= 1; i++) { c.moveTo(-14 + r() * 5, i * 7); c.lineTo(13 - r() * 5, i * 7); } c.stroke(); });
  } },
  { id: "dirt", name: "Erde", edge: "#4a3522", edgeW: 0.03, rough: true, paint: (c) => {
    wash(c, "#85674a", "#a38460", 4, 12); pebbles(c, 60, 15, "#b39a78", "rgba(70,48,30,.6)", 4);
    scatter(c, 60, 16, 22, (r) => { c.rotate((r() - 0.5) * 0.5); c.strokeStyle = "rgba(78,54,34,.28)"; c.lineWidth = 2; c.beginPath(); c.moveTo(-16, 0); c.quadraticCurveTo(0, -4, 16, 0); c.stroke(); });
  } },
  { id: "grass", name: "Wiese", edge: "#3c4d27", edgeW: 0.03, rough: true, paint: (c) => {
    wash(c, "#718b47", "#8fa65b", 4, 11); tufts(c, 130, 22, "rgba(62,84,36,.6)"); tufts(c, 60, 24, "rgba(190,200,120,.45)", 9);
    scatter(c, 14, 25, 4, (r) => { c.fillStyle = r() < 0.5 ? "#efe6c4" : "#dfc05c"; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(Math.cos(i * 1.57) * 2, Math.sin(i * 1.57) * 2, 1.7, 0, 7); c.fill(); } });
  } },
  { id: "forest", name: "Waldboden", edge: "#2b3320", edgeW: 0.03, rough: true, paint: (c) => {
    wash(c, "#4d5733", "#6b6a41", 4, 13); tufts(c, 60, 33, "rgba(36,48,24,.65)");
    scatter(c, 170, 34, 9, (r) => { c.rotate(r() * 6.3); c.fillStyle = ["#8a6d3a", "#75512c", "#7b7f42", "#9a7b41"][Math.floor(r() * 4)]; c.globalAlpha = 0.75; c.beginPath(); c.ellipse(0, 0, 5, 2.3, 0, 0, 7); c.fill(); });
  } },
  { id: "sand", name: "Sand", edge: "#94784a", edgeW: 0.025, rough: true, paint: (c) => {
    wash(c, "#d3ba84", "#e4cf9c", 4, 12);
    scatter(c, 44, 41, 60, (r) => { c.strokeStyle = "rgba(150,118,68,.35)"; c.lineWidth = 2; c.lineCap = "round"; const w = 24 + r() * 26; c.beginPath(); c.moveTo(-w, 0); c.bezierCurveTo(-w / 3, -9, w / 3, 7, w, -2); c.stroke(); });
    pebbles(c, 16, 42, "#c0a672", "rgba(130,100,60,.6)", 3);
  } },
  { id: "snow", name: "Schnee", edge: "#8b9fb0", edgeW: 0.035, rough: true, paint: (c) => {
    wash(c, "#d5e0e7", "#f3f6f6", 4, 5);
    scatter(c, 34, 51, 50, (r) => { c.strokeStyle = "rgba(130,155,178,.34)"; c.lineWidth = 2.4; c.lineCap = "round"; const w = 15 + r() * 26; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, -9, w, 0); c.stroke(); });
  } },
  { id: "water", name: "Wasser", edge: "#d9d2b0", edgeW: 0.075, rough: true, sunk: "rgba(14,44,62,.75)", paint: (c) => {
    wash(c, "#33728a", "#4b92a3", 4, 5);
    scatter(c, 54, 61, 50, (r) => { c.strokeStyle = r() < 0.6 ? "rgba(205,232,230,.42)" : "rgba(20,62,82,.4)"; c.lineWidth = 2.2; c.lineCap = "round"; const w = 11 + r() * 17; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w / 2, -6, 0, 0); c.quadraticCurveTo(w / 2, 6, w, 0); c.stroke(); });
  } },
  { id: "swamp", name: "Sumpf", edge: "#343a20", edgeW: 0.06, rough: true, sunk: "rgba(24,32,14,.7)", paint: (c) => {
    wash(c, "#4f5a36", "#6d7443", 4, 10);
    scatter(c, 26, 71, 40, (r) => { c.fillStyle = "rgba(40,58,46,.55)"; blob(c, 14 + r() * 22, r); c.fill(); });
    scatter(c, 40, 72, 9, (r) => { c.fillStyle = "#8ba052"; c.beginPath(); c.arc(0, 0, 4 + r() * 3, 0.5, 6); c.lineTo(0, 0); c.fill(); });
    tufts(c, 55, 73, "rgba(150,158,84,.7)", 16);
  } },
  { id: "lava", name: "Lava", edge: "#241313", edgeW: 0.1, rough: true, sunk: "rgba(110,14,6,.8)", paint: (c) => {
    wash(c, "#d9481b", "#f7a531", 4, 8);
    scatter(c, 34, 81, 40, (r) => { blob(c, 9 + r() * 24, r, 7, 0.5); c.fillStyle = "rgba(66,24,20,.86)"; c.fill(); c.strokeStyle = "rgba(255,214,110,.6)"; c.lineWidth = 2; c.stroke(); });
  } },
  { id: "chasm", name: "Abgrund", edge: "#77706a", edgeW: 0.06, rough: true, sunk: "rgba(0,0,0,.2)", paint: (c) => {
    wash(c, "#0f0f15", "#1c1b25", 4, 4);
    scatter(c, 40, 91, 30, (r) => { c.strokeStyle = "rgba(120,115,140,.13)"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -14); c.lineTo((r() - 0.5) * 6, 14); c.stroke(); });
  } },
];

/** Gelände der Regionalkarten: ruhige, papierne Farben, denn Schrift und Symbole liegen darüber. */
const field = (id: TerrainId, name: string, a: string, b: string, seed: number, glyph?: Glyph, more?: (c: C) => void): Terrain => ({ id, name, edge: "#33434a", edgeW: 0, rough: true, glyph, paint: (c) => {
  wash(c, a, b, 4, 9, seed); scatter(c, 90, seed + 60, 20, (r) => { c.rotate(r() * 3); c.strokeStyle = r() < 0.5 ? "rgba(255,250,225,.13)" : "rgba(70,55,30,.09)"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-9 - r() * 8, 0); c.quadraticCurveTo(0, r() * 6 - 3, 9 + r() * 8, 0); c.stroke(); }); more?.(c);
} });
export const REGION_TERRAINS: Terrain[] = [
  field("sea", "Meer", "#548891", "#6a9da2", 101, undefined, (c) => scatter(c, 26, 7, 40, (r) => { c.strokeStyle = "rgba(225,240,232,.24)"; c.lineWidth = 2; c.lineCap = "round"; const w = 9 + r() * 9; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w / 2, -5, 0, 0); c.quadraticCurveTo(w / 2, 5, w, 0); c.stroke(); })),
  field("plain", "Grasland", "#aebb7e", "#c3c98f", 102, "tuft"),
  field("steppe", "Steppe", "#cdb878", "#dcca90", 103, "tuft"),
  field("wood", "Laubwald", "#8fa366", "#a2b075", 104, "tree"),
  field("taiga", "Nadelwald", "#7f9873", "#92a881", 105, "fir"),
  field("hills", "Hügelland", "#b6b47a", "#c6c08a", 106, "hill"),
  field("mount", "Gebirge", "#ab9f86", "#beb298", 107, "peak"),
  field("marsh", "Moor", "#8d9c77", "#a0a97f", 108, "reed"),
  field("desert", "Wüste", "#dcc083", "#e9d39d", 109, "dune"),
  field("tundra", "Eis und Schnee", "#d6dedc", "#eceee6", 110),
  field("waste", "Ödland", "#8c7768", "#a08a78", 111, "dead"),
];
const ALL = [...TERRAINS, ...REGION_TERRAINS];

/** Eigene, importierte Böden. img deckt cells Felder in der Breite ab und wiederholt sich dann. */
export interface OwnFloor extends Terrain { cat: string; img: CanvasImageSource & { width: number; height: number }; cells: number }
const own = new Map<string, OwnFloor>(), missing = new Map<string, Terrain>();
export const FLOOR_CATEGORIES = ["Natur", "Gebaut", "Flüssig"];
const BUILT = ["flagstone", "cobble", "planks"], LIQUID = ["water", "swamp", "lava"];
export const floorCat = (t: Terrain): string => own.get(t.id)?.cat ?? (BUILT.includes(t.id) ? "Gebaut" : LIQUID.includes(t.id) ? "Flüssig" : "Natur");
export const isOwnFloor = (id: string) => id.startsWith("f-");
export const allFloors = (): Terrain[] => [...TERRAINS, ...own.values()];
export function setFloor(f: OwnFloor) { own.set(f.id, f); forget(f.id); }
export function dropFloor(id: string) { own.delete(id); forget(id); }
function forget(id: string) { for (const k of cache.keys()) if (k.startsWith(id + "|")) cache.delete(k); }
/** Fehlt ein eigener Boden auf diesem Gerät, erscheint ein auffälliges Karo statt eines Lochs. */
function lost(id: TerrainId): Terrain {
  let t = missing.get(id);
  if (!t) missing.set(id, (t = { id, name: "Fehlender Boden", edge: "#96352f", edgeW: 0.04, rough: false, paint: (c) => { c.fillStyle = "#d9d2c0"; c.fillRect(0, 0, S, S); c.fillStyle = "#c08d86"; for (let y = 0; y < 8; y++) for (let x = y % 2; x < 8; x += 2) c.fillRect(x * 64, y * 64, 64, 64); } }));
  return t;
}
export const isTerrain = (id: unknown): id is TerrainId => ALL.some((t) => t.id === id) || (typeof id === "string" && /^f-[A-Za-z0-9]{16}$/.test(id));
export const terrain = (id: TerrainId): Terrain => ALL.find((t) => t.id === id) ?? own.get(id) ?? lost(id);

/** Bilder des gewählten Stils. Sie decken dieselbe Fläche ab wie das gezeichnete Muster. */
let skins = new Map<string, HTMLImageElement>(), tones = new Map<string, string>();
export function setFloorSkins(m: Map<string, HTMLImageElement>) { skins = m; tones = new Map(); cache.clear(); }
/** Kontur einer Fläche. Im Stil kommt sie aus dem Bild selbst; helle Ufer bleiben, wie sie sind. */
export function edgeOf(t: Terrain): { color: string; w: number } {
  if (!skins.has(t.id) || t.sunk) return { color: t.edge, w: t.edgeW };
  let c = tones.get(t.id); if (!c) { const s = document.createElement("canvas"); s.width = s.height = 1; const x = s.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(texture(t.id, 128), 0, 0, 1, 1); c = `rgb(${[...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => Math.round(v * 0.42)).join(" ")})`; tones.set(t.id, c); }
  return { color: c, w: t.edgeW * 0.6 };
}
export const isRegionTerrain = (id: string) => REGION_TERRAINS.some((t) => t.id === id);
/** Fläche in Feldern, nach der sich ein Boden wiederholt. */
export function floorPeriod(id: TerrainId): [number, number] { const f = own.get(id); return f ? [f.cells, (f.cells * f.img.height) / f.img.width] : [TEX_CELLS, TEX_CELLS]; }
/** Das gezeichnete Muster ohne Stil. */
export function rawTile(id: TerrainId): CanvasImageSource & { width: number; height: number } {
  const f = own.get(id); if (f) return f.img;
  const key = `raw:${id}|`; let t = cache.get(key); if (!t) { t = canvasOf(terrain(id).paint); cache.set(key, t); } return t;
}
function canvasOf(paint: (c: C) => void) { const t = document.createElement("canvas"); t.width = t.height = S; paint(t.getContext("2d")!); return t; }
/** Flächenmuster für Wände ohne Richtung, als Vorlage für den Stil. */
const fillOf = (key: string, paint: (c: C) => void) => () => { let t = cache.get(key); if (!t) { t = canvasOf(paint); cache.set(key, t); } return t; };
export const WALL_FILLS: Partial<Record<WallStyle, () => HTMLCanvasElement>> = {
  cave: fillOf("raw:cavewall|", (c) => { wash(c, "#403c42", "#5a555b", 4, 8); cracks(c, 34, 4, "rgba(18,16,20,.6)", 52); pebbles(c, 46, 6, "#6b656b", "rgba(20,18,22,.7)", 9); }),
  hedge: fillOf("raw:hedge|", (c) => { wash(c, "#4a6529", "#5f7d3a", 4, 9); for (const [n, col] of [[260, "#557433"], [240, "#6b8c40"], [150, "#86a552"]] as const) scatter(c, n, n, 16, (r) => { c.rotate(r() * 6.3); c.beginPath(); c.ellipse(0, 0, 9 + r() * 4, 5 + r() * 2, 0, 0, 7); c.fillStyle = col; c.fill(); c.strokeStyle = "rgba(37,52,26,.7)"; c.lineWidth = 1.4; c.stroke(); }); }),
};

const cache = new Map<string, HTMLCanvasElement>();
export function texture(id: TerrainId, size: 512 | 256 | 128 = 512): HTMLCanvasElement {
  const key = `${id}|${size}`;
  let t = cache.get(key);
  if (!t) {
    t = document.createElement("canvas"); t.width = t.height = size;
    const c = t.getContext("2d")!;
    const skin = skins.get(id);
    if (size === 512) { if (skin) { c.imageSmoothingQuality = "high"; c.drawImage(skin, 0, 0, 512, 512); } else terrain(id).paint(c); }
    else { c.imageSmoothingQuality = "high"; c.drawImage(texture(id, (size * 2) as 512 | 256), 0, 0, size, size); }
    cache.set(key, t);
  }
  return t;
}

function ownTexture(f: OwnFloor, ppc: number): HTMLCanvasElement {
  const w = Math.max(8, Math.min(f.img.width, Math.round(f.cells * ppc))), h = Math.max(8, Math.round((w * f.img.height) / f.img.width)), key = `${f.id}|${w}`; let t = cache.get(key);
  if (!t) {
    t = document.createElement("canvas"); t.width = w; t.height = h; const c = t.getContext("2d")!; c.imageSmoothingQuality = "high";
    // Mit den Nachbarkacheln zeichnen, sonst hinterlässt das Verkleinern feine Nähte
    for (const x of [-w, w, 0]) for (const y of [-h, h, 0]) c.drawImage(skins.get(f.id) ?? f.img, x, y, w, h);
    cache.set(key, t);
  }
  return t;
}

/** Muster in Weltkoordinaten (Felder), passend zur Zielauflösung. */
export function pattern(ctx: CanvasRenderingContext2D, id: TerrainId, ppc: number): CanvasPattern {
  const size = ppc <= 40 ? 128 : ppc <= 80 ? 256 : 512, f = own.get(id);
  if (f) { const t = ownTexture(f, size / TEX_CELLS), p = ctx.createPattern(t, "repeat")!; p.setTransform(new DOMMatrix().scale(f.cells / t.width, (f.cells * f.img.height) / f.img.width / t.height)); return p; }
  const p = ctx.createPattern(texture(id, size), "repeat")!;
  p.setTransform(new DOMMatrix().scale(TEX_CELLS / size));
  return p;
}
