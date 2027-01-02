import { smear } from "./sun";
import { rng } from "./noise";
import { REGION_PROPS } from "./regionprops";
import { BUILDING } from "./stock/building";
import { CREATURES } from "./stock/creatures";
import { at, barrelTop, BLUE, books, box, candle, chair, circ, conifer, crate, eyes, fire, flame, G, GOLD, halo, ink, INK, IRON, leafTree, line, LINEN, lump, oval, planks, poly, RED, rock, S1, S2, S3, token, W1, W2, W3 } from "./stock/draw";
import { NATURE } from "./stock/nature";
import { PLACES } from "./stock/places";
import { THINGS } from "./stock/things";
import { catOf, PLACED } from "./taxonomy";
import type { Item, LightKind } from "./types";

type C = CanvasRenderingContext2D;
/** Vorgegebene oder selbst angelegte Ablage. */
export type Category = string;
export { CATEGORIES } from "./taxonomy";

/** Nur auf Regionalkarten. */
export const REGION_CATEGORIES: Category[] = ["Orte", "Landschaft", "Kreaturen"];

/** Ein Bibliothekselement. Gezeichnet wird in Feldern, Ursprung ist die Mitte. */
export interface PropDef {
  id: string; name: string; cat: Category; layer: Item["layer"];
  /** Unterablage und Kürzel der Themen, in denen das Element vorkommt. */
  sub?: string; themes?: string[];
  w: number; h: number;
  /** Schattenlänge in Feldern; hohe Dinge werfen längere Schatten. */
  tall: number;
  draw: (c: C) => void;
  /** Licht, das beim Setzen mitkommt. */
  glow?: LightKind;
}

const P = (id: string, name: string, cat: Category, layer: Item["layer"], w: number, h: number, tall: number, draw: (c: C) => void): PropDef => ({ id, name, cat, layer, w, h, tall, draw });
const K = (id: string, name: string, col: string, g: string, size = 1): PropDef => P("k-" + id, name, "Kreaturen", "creatures", size, size, 0.05, (c) => { c.scale(size, size); token(col, G[g])(c); });

export const PROPS: PropDef[] = [
  P("pillar", "Säule", "Bauteile", "static", 1, 1, 0.16, (c) => { box(c, -0.36, -0.36, 0.72, 0.72, 0.04); ink(c, S2); circ(c, 0, 0, 0.29); ink(c, S1); circ(c, -0.04, -0.04, 0.19); ink(c, "#c9c6ba", 0.016, S3); }),
  P("stairs", "Treppe", "Bauteile", "static", 1, 2, 0.04, (c) => { box(c, -0.46, -0.96, 0.92, 1.92, 0.02); ink(c, S2, 0.045); for (let i = 0; i < 8; i++) { box(c, -0.42, -0.94 + i * 0.235, 0.84, 0.215, 0.015); const v = 200 - i * 17; ink(c, `rgb(${v},${v - 2},${v - 10})`, 0.018); } }),
  P("spiral", "Wendeltreppe", "Bauteile", "static", 2, 2, 0.05, (c) => { circ(c, 0, 0, 0.94); ink(c, S3, 0.05); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, v = 105 + i * 8; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.88, a, a + 0.5236); c.closePath(); ink(c, `rgb(${v},${v - 2},${v - 9})`, 0.022); } circ(c, 0, 0, 0.17); ink(c, S1); }),
  P("altar", "Altar", "Bauteile", "static", 2, 1, 0.13, (c) => { box(c, -0.92, -0.42, 1.84, 0.84, 0.03); ink(c, S2, 0.045); box(c, -0.84, -0.34, 1.68, 0.68, 0.02); ink(c, S1, 0.02); box(c, -0.3, -0.42, 0.6, 0.84, 0.01); ink(c, RED, 0.022); line(c, [-0.24, -0.38, -0.24, 0.38, 0.24, -0.38, 0.24, 0.38], 0.022, GOLD); circ(c, 0, 0, 0.13); ink(c, GOLD, 0.02); for (const x of [-0.62, 0.62]) { circ(c, x, 0, 0.09); ink(c, LINEN, 0.02); circ(c, x, 0, 0.035); ink(c, "#f0922d", 0); } }),
  P("sarcophagus", "Sarkophag", "Bauteile", "static", 1, 2, 0.12, (c) => { poly(c, [-0.3, -0.92, 0.3, -0.92, 0.43, -0.55, 0.32, 0.92, -0.32, 0.92, -0.43, -0.55]); ink(c, S2, 0.045); poly(c, [-0.23, -0.83, 0.23, -0.83, 0.34, -0.53, 0.25, 0.83, -0.25, 0.83, -0.34, -0.53]); ink(c, S1, 0.02); circ(c, 0, -0.52, 0.14); ink(c, S2, 0.018); line(c, [0, -0.28, 0, 0.6, -0.15, -0.1, 0.15, -0.1], 0.05, S3); }),
  P("grave", "Grab", "Bauteile", "static", 1, 2, 0.05, (c) => { lump(c, 0, 0.12, 0.8, 4, 10, 0.12, 1); c.save(); c.scale(0.48, 1); lump(c, 0, 0.15, 0.78, 4, 10, 0.12); c.restore(); }),
  P("statue", "Statue", "Bauteile", "static", 1, 1, 0.24, (c) => { box(c, -0.42, -0.42, 0.84, 0.84, 0.03); ink(c, S2, 0.04); box(c, -0.33, -0.33, 0.66, 0.66, 0.02); ink(c, S3, 0.015); oval(c, 0, 0.02, 0.29, 0.17); ink(c, S1, 0.03); circ(c, 0, -0.03, 0.12); ink(c, "#cfccc0", 0.025); line(c, [0.24, 0.08, 0.24, -0.34], 0.05, INK); line(c, [0.24, 0.08, 0.24, -0.34], 0.025, "#cfccc0"); }),
  P("fountain", "Brunnenanlage", "Bauteile", "static", 3, 3, 0.1, (c) => { circ(c, 0, 0, 1.4); ink(c, S2, 0.05); circ(c, 0, 0, 1.18); ink(c, "#3d7f95", 0.035); for (const r of [0.95, 0.72]) { circ(c, 0, 0, r); c.strokeStyle = "rgba(220,240,240,.4)"; c.lineWidth = 0.025; c.stroke(); } for (let i = 0; i < 12; i++) { const a = i * 0.5236; line(c, [Math.cos(a) * 1.18, Math.sin(a) * 1.18, Math.cos(a) * 1.4, Math.sin(a) * 1.4], 0.025); } circ(c, 0, 0, 0.42); ink(c, S1, 0.04); circ(c, 0, 0, 0.3); ink(c, "#5da0b0", 0.025); circ(c, 0, 0, 0.1); ink(c, "#dcefee", 0.02); }),
  P("well", "Ziehbrunnen", "Bauteile", "static", 1, 1, 0.12, (c) => { circ(c, 0, 0, 0.44); ink(c, S2, 0.04); for (let i = 0; i < 9; i++) { const a = i * 0.698; line(c, [Math.cos(a) * 0.28, Math.sin(a) * 0.28, Math.cos(a) * 0.44, Math.sin(a) * 0.44], 0.02); } circ(c, 0, 0, 0.28); ink(c, "#17303b", 0.03); line(c, [-0.46, 0, 0.46, 0], 0.09); line(c, [-0.46, 0, 0.46, 0], 0.055, W1); }),
  P("rubble", "Geröll", "Bauteile", "static", 1, 1, 0.05, (c) => { const g = rng(6); for (let i = 0; i < 13; i++) { const a = g() * 6.28, q = g() * 0.36; lump(c, Math.cos(a) * q, Math.sin(a) * q, 0.06 + g() * 0.1, i + 40, 6, 0.35); ink(c, g() < 0.5 ? S1 : S2, 0.022); } }),
  P("palisade", "Zaun", "Bauteile", "static", 2, 1, 0.08, (c) => { box(c, -1, -0.035, 2, 0.07, 0.02); ink(c, W1, 0.025); for (const x of [-0.93, -0.31, 0.31, 0.93]) { box(c, x - 0.055, -0.09, 0.11, 0.18, 0.02); ink(c, W2, 0.025); } }),

  P("rock-s", "Felsbrocken", "Natur", "static", 1, 1, 0.1, (c) => rock(c, 0.44, 12)),
  P("rock-l", "Großer Fels", "Natur", "static", 2, 2, 0.17, (c) => rock(c, 0.96, 31, 0.9)),
  P("stalagmite", "Stalagmiten", "Natur", "static", 1, 1, 0.13, (c) => { for (const [x, y, r] of [[-0.16, 0.1, 0.27], [0.2, -0.14, 0.2], [0.24, 0.25, 0.13]]) { lump(c, x, y, r, 7 + r * 100, 8, 0.2); ink(c, S3, 0.03); lump(c, x - 0.02, y - 0.02, r * 0.6, 3 + r * 90, 7, 0.2); ink(c, S2, 0.015); circ(c, x - 0.03, y - 0.03, r * 0.22); ink(c, S1, 0); } }),
  P("tree-oak", "Laubbaum", "Natur", "static", 3, 3, 0.28, (c) => leafTree(c, 1.42, 5, "#87a04e", "#6d8a40", "#435a2c")),
  P("tree-birch", "Kleiner Baum", "Natur", "static", 2, 2, 0.22, (c) => leafTree(c, 0.94, 15, "#a6b158", "#8a9c47", "#58692f")),
  P("tree-autumn", "Herbstbaum", "Natur", "static", 3, 3, 0.28, (c) => leafTree(c, 1.42, 9, "#d08a3a", "#b7652c", "#74391f")),
  P("tree-fir", "Tanne", "Natur", "static", 2, 2, 0.26, (c) => conifer(c, 0.97, 4, ["#2f4a37", "#3f6147", "#557a58"])),
  P("tree-snow", "Verschneite Tanne", "Natur", "static", 2, 2, 0.26, (c) => conifer(c, 0.97, 4, ["#50685d", "#a9bcc0", "#eef4f5"])),
  P("tree-dead", "Toter Baum", "Natur", "static", 2, 2, 0.15, (c) => { const l: number[] = [], g = rng(14); for (let i = 0; i < 7; i++) { const a = i * 0.9 + g() * 0.4, r = 0.4 + g() * 0.15, x = Math.cos(a) * r, y = Math.sin(a) * r; l.push(0, 0, x, y); for (const d of [-0.45, 0.4]) l.push(x, y, x + Math.cos(a + d) * 0.38, y + Math.sin(a + d) * 0.38); } line(c, l, 0.11); line(c, l, 0.06, "#8a7761"); circ(c, 0, 0, 0.16); ink(c, "#8a7761", 0.03); circ(c, 0, 0, 0.08); ink(c, "#6b5947", 0.012); }),
  P("bush", "Busch", "Natur", "static", 1, 1, 0.09, (c) => leafTree(c, 0.46, 25, "#7f9b4a", "#66843c", "#3d552a")),
  P("stump", "Baumstumpf", "Natur", "static", 1, 1, 0.07, (c) => { lump(c, 0, 0, 0.36, 5, 10, 0.18); ink(c, W3, 0.035); circ(c, 0, 0, 0.25); ink(c, "#c79a66", 0.02); for (const r of [0.17, 0.09]) { circ(c, 0.01, 0, r); c.strokeStyle = W2; c.lineWidth = 0.014; c.stroke(); } }),
  P("log", "Umgestürzter Stamm", "Natur", "static", 3, 1, 0.09, (c) => { box(c, -1.4, -0.24, 2.7, 0.48, 0.1); ink(c, W3, 0.04); line(c, [-1.2, -0.1, -0.2, -0.12, 0, 0.04, 1.1, 0.02, -1, 0.12, 0.3, 0.14], 0.02, "#3c2513"); oval(c, 1.3, 0, 0.1, 0.24); ink(c, "#c79a66", 0.03); }),
  P("mushrooms", "Leuchtpilze", "Natur", "static", 1, 1, 0.05, (c) => { for (const [x, y, r] of [[-0.16, 0.08, 0.21], [0.18, -0.13, 0.16], [0.2, 0.22, 0.12], [-0.17, -0.24, 0.1]]) { circ(c, x, y, r * 1.45); c.fillStyle = "rgba(110,215,205,.2)"; c.fill(); circ(c, x, y, r); ink(c, "#4b93a0", 0.025); circ(c, x - r * 0.2, y - r * 0.2, r * 0.45); ink(c, "#a4e2d8", 0); } }),
  P("crystal", "Kristalle", "Natur", "static", 1, 1, 0.1, (c) => { for (const [a, l, w] of [[-1.2, 0.44, 0.13], [0.3, 0.42, 0.14], [1.9, 0.38, 0.12], [3.5, 0.41, 0.12]]) { c.save(); c.rotate(a); poly(c, [0, -w / 2, l * 0.7, -w, l, 0, l * 0.7, w, 0, w / 2]); ink(c, "#8f7fbd", 0.025); poly(c, [0, -w / 2, l * 0.7, -w, l, 0]); ink(c, "#c4b8e4", 0.012); c.restore(); } }),
  P("reeds", "Schilf", "Natur", "static", 1, 1, 0.04, (c) => { const g = rng(3), l: number[] = []; for (let i = 0; i < 20; i++) { const x = (g() - 0.5) * 0.6, y = (g() - 0.3) * 0.6; l.push(x, y, x + (g() - 0.5) * 0.2, y - 0.32); } line(c, l, 0.045, "#3f4a24"); line(c, l, 0.024, "#9aa152"); }),

  P("table-round", "Runder Tisch", "Möbel", "objects", 2, 2, 0.09, (c) => { c.save(); circ(c, 0, 0, 0.78); ink(c, W1, 0.05); c.clip(); line(c, [-0.8, -0.42, 0.8, -0.42, -0.8, -0.14, 0.8, -0.14, -0.8, 0.14, 0.8, 0.14, -0.8, 0.42, 0.8, 0.42], 0.02, W3); c.restore(); circ(c, 0, 0, 0.68); c.strokeStyle = "rgba(95,60,31,.6)"; c.lineWidth = 0.02; c.stroke(); circ(c, 0.22, -0.2, 0.1); ink(c, "#b9b3a2", 0.02); circ(c, -0.26, 0.16, 0.08); ink(c, W2, 0.025); }),
  P("table", "Langer Tisch", "Möbel", "objects", 3, 1, 0.09, (c) => planks(c, -1.42, -0.42, 2.84, 0.84, 4)),
  P("table-s", "Kleiner Tisch", "Möbel", "objects", 1, 1, 0.08, (c) => planks(c, -0.42, -0.42, 0.84, 0.84, 4)),
  P("chair", "Stuhl", "Möbel", "objects", 0.5, 0.5, 0.05, chair),
  P("bench", "Bank", "Möbel", "objects", 2, 0.5, 0.05, (c) => planks(c, -0.93, -0.17, 1.86, 0.34, 2, W2)),
  P("bed", "Bett", "Möbel", "objects", 1, 2, 0.08, (c) => { box(c, -0.45, -0.95, 0.9, 1.9, 0.04); ink(c, W2, 0.045); box(c, -0.38, -0.86, 0.76, 1.74, 0.05); ink(c, LINEN, 0.02); box(c, -0.3, -0.8, 0.6, 0.34, 0.1); ink(c, "#f5eedb", 0.022); box(c, -0.4, -0.32, 0.8, 1.2, 0.05); ink(c, BLUE, 0.03); box(c, -0.4, -0.32, 0.8, 0.17, 0.04); ink(c, "#5b82a0", 0.02); }),
  P("shelf", "Bücherregal", "Möbel", "objects", 2, 0.5, 0.13, (c) => { box(c, -0.96, -0.23, 1.92, 0.46, 0.02); ink(c, W2, 0.04); box(c, -0.89, -0.15, 1.78, 0.31, 0.01); ink(c, W3, 0.015); books(c, -0.87, -0.14, 1.72, 0.29, 5); }),
  P("wardrobe", "Schrank", "Möbel", "objects", 1, 0.5, 0.14, (c) => { box(c, -0.46, -0.22, 0.92, 0.44, 0.03); ink(c, W2, 0.04); box(c, -0.4, -0.17, 0.8, 0.31, 0.02); ink(c, W1, 0.018); line(c, [0, -0.17, 0, 0.14], 0.02); eyes(c, 0.19, 0.05, 0.02, GOLD); }),
  P("bar", "Theke", "Möbel", "objects", 4, 1, 0.1, (c) => { planks(c, -1.95, -0.36, 3.9, 0.72, 3, W2); box(c, -1.95, 0.2, 3.9, 0.17, 0.03); ink(c, W1, 0.03); for (const x of [-1.4, -0.3, 0.5, 1.3]) { circ(c, x, -0.08, 0.09); ink(c, "#c9b07c", 0.022); circ(c, x, -0.08, 0.055); ink(c, "#e9b24a", 0); } }),
  P("throne", "Thron", "Möbel", "objects", 1, 1, 0.15, (c) => { box(c, -0.42, -0.44, 0.84, 0.86, 0.05); ink(c, GOLD, 0.04); box(c, -0.27, -0.2, 0.54, 0.56, 0.06); ink(c, RED, 0.025); box(c, -0.42, -0.45, 0.84, 0.2, 0.05); ink(c, "#a97e2b", 0.03); eyes(c, -0.35, 0.29, 0.045, RED); circ(c, 0, -0.35, 0.06); ink(c, "#5b9a86", 0.018); }),
  P("rug", "Teppich", "Möbel", "objects", 3, 2, 0, (c) => { const l: number[] = []; for (let i = 0; i < 15; i++) { const y = -0.84 + i * 0.12; l.push(-1.47, y, -1.38, y, 1.38, y, 1.47, y); } line(c, l, 0.025, LINEN); box(c, -1.38, -0.9, 2.76, 1.8, 0.02); ink(c, RED, 0.035); box(c, -1.24, -0.76, 2.48, 1.52, 0.02); ink(c, null, 0.045, GOLD); box(c, -1.13, -0.65, 2.26, 1.3, 0.02); ink(c, "#6f2530", 0.015); poly(c, [-0.85, 0, 0, -0.52, 0.85, 0, 0, 0.52]); ink(c, BLUE, 0.03, GOLD); poly(c, [-0.4, 0, 0, -0.24, 0.4, 0, 0, 0.24]); ink(c, GOLD, 0.02); }),
  P("hearth", "Kamin", "Möbel", "objects", 2, 1, 0.12, (c) => { box(c, -0.94, -0.45, 1.88, 0.72, 0.03); ink(c, S2, 0.045); box(c, -0.6, -0.27, 1.2, 0.56, 0.02); ink(c, "#2d2422", 0.025); line(c, [-0.32, 0.05, 0.3, -0.06, -0.28, -0.08, 0.32, 0.07], 0.11, W3); c.translate(0, -0.02); fire(c, 0.19); }),

  P("chest", "Truhe", "Gegenstände", "objects", 1, 1, 0.08, (c) => { box(c, -0.4, -0.27, 0.8, 0.54, 0.05); ink(c, W1, 0.04); line(c, [-0.4, 0.03, 0.4, 0.03], 0.02); for (const x of [-0.27, 0.2]) { box(c, x, -0.27, 0.075, 0.54, 0.01); ink(c, IRON, 0.018); } box(c, -0.065, -0.04, 0.13, 0.15, 0.02); ink(c, GOLD, 0.02); }),
  P("barrel", "Fass", "Gegenstände", "objects", 1, 1, 0.09, (c) => barrelTop(c, 0, 0, 0.37)),
  P("barrels", "Fässerstapel", "Gegenstände", "objects", 2, 1, 0.1, (c) => { barrelTop(c, -0.62, 0.04, 0.33); barrelTop(c, 0.62, 0.08, 0.32); barrelTop(c, 0.01, -0.08, 0.34); }),
  P("crate", "Kiste", "Gegenstände", "objects", 1, 1, 0.09, (c) => crate(c, 0, 0, 0.8)),
  P("crates", "Kistenstapel", "Gegenstände", "objects", 2, 2, 0.12, (c) => { crate(c, -0.44, 0.42, 0.84); c.save(); c.rotate(0.12); crate(c, 0.46, 0.38, 0.78); c.restore(); c.save(); c.rotate(-0.1); crate(c, -0.34, -0.52, 0.74); c.restore(); }),
  P("sacks", "Säcke", "Gegenstände", "objects", 1, 1, 0.07, (c) => { for (const [x, y, s] of [[-0.2, 0.14, 3], [0.21, 0.13, 4], [0.01, -0.16, 5]]) { lump(c, x, y, 0.24, s, 8, 0.2); ink(c, "#c3a878", 0.03); circ(c, x, y - 0.03, 0.055); ink(c, "#8e7448", 0.018); } }),
  P("campfire", "Lagerfeuer", "Gegenstände", "objects", 1, 1, 0.02, (c) => { for (let i = 0; i < 9; i++) { const a = i * 0.698; lump(c, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.095, i + 2, 6, 0.25); ink(c, S2, 0.022); } line(c, [-0.24, -0.12, 0.24, 0.12, -0.22, 0.15, 0.22, -0.15], 0.1, W3); fire(c, 0.21); }),
  P("cauldron", "Kessel", "Gegenstände", "objects", 1, 1, 0.1, (c) => { circ(c, 0, 0, 0.38); ink(c, "#3d4146", 0.04); circ(c, 0, 0, 0.29); ink(c, "#6f9b4b", 0.025); for (const [x, y, r] of [[-0.08, -0.07, 0.07], [0.11, 0.03, 0.05], [-0.03, 0.13, 0.04]]) { circ(c, x, y, r); ink(c, "#a9c973", 0.014); } }),
  P("anvil", "Amboss", "Gegenstände", "objects", 1, 1, 0.08, (c) => { circ(c, 0, 0, 0.34); ink(c, W2, 0.035); poly(c, [-0.4, 0, -0.16, -0.12, 0.3, -0.12, 0.3, 0.12, -0.16, 0.12]); ink(c, IRON, 0.03); line(c, [-0.1, -0.05, 0.24, -0.05], 0.03, "#8f969e"); }),
  P("tent", "Zelt", "Gegenstände", "objects", 3, 3, 0.2, (c) => { box(c, -1.25, -1.2, 2.5, 2.4, 0.06); ink(c, "#b59f73", 0.05); box(c, -1.25, -1.2, 1.25, 2.4, 0.06); ink(c, "#d1bd90", 0.025); line(c, [0, -1.2, 0, 1.2], 0.055); line(c, [-0.62, -1.1, -0.68, 1.1, 0.62, -1.1, 0.68, 1.1], 0.016, "#8c7549"); poly(c, [-0.25, 1.2, 0, 0.7, 0.25, 1.2]); ink(c, "#3f3324", 0.025); line(c, [-1.25, -1.2, -1.42, -1.4, 1.25, -1.2, 1.42, -1.4, -1.25, 1.2, -1.42, 1.4, 1.25, 1.2, 1.42, 1.4], 0.022); }),
  P("cart", "Karren", "Gegenstände", "objects", 2, 1, 0.12, (c) => { for (const y of [-0.45, 0.36]) { box(c, -0.42, y, 0.62, 0.1, 0.03); ink(c, W3, 0.025); } line(c, [0.5, -0.24, 0.95, -0.2, 0.5, 0.24, 0.95, 0.2], 0.075); line(c, [0.5, -0.24, 0.95, -0.2, 0.5, 0.24, 0.95, 0.2], 0.04, W1); planks(c, -0.9, -0.34, 1.42, 0.68, 4); box(c, -0.9, -0.34, 1.42, 0.68, 0.02); ink(c, null, 0.06, W2); }),
  P("boat", "Ruderboot", "Gegenstände", "objects", 1, 3, 0.07, (c) => { c.beginPath(); c.moveTo(0, -1.42); c.quadraticCurveTo(0.56, -0.7, 0.4, 0.9); c.quadraticCurveTo(0.3, 1.38, 0, 1.38); c.quadraticCurveTo(-0.3, 1.38, -0.4, 0.9); c.quadraticCurveTo(-0.56, -0.7, 0, -1.42); ink(c, W2, 0.05); c.save(); c.scale(0.8, 0.88); c.beginPath(); c.moveTo(0, -1.42); c.quadraticCurveTo(0.56, -0.7, 0.4, 0.9); c.quadraticCurveTo(0.3, 1.38, 0, 1.38); c.quadraticCurveTo(-0.3, 1.38, -0.4, 0.9); c.quadraticCurveTo(-0.56, -0.7, 0, -1.42); ink(c, W3, 0.025); c.restore(); for (const y of [-0.4, 0.2, 0.78]) { box(c, -0.38, y, 0.76, 0.15, 0.02); ink(c, W1, 0.022); } }),
  P("weapons", "Waffenständer", "Gegenstände", "objects", 2, 0.5, 0.08, (c) => { box(c, -0.92, -0.1, 1.84, 0.24, 0.03); ink(c, W2, 0.035); for (let i = 0; i < 6; i++) { const x = -0.74 + i * 0.3; line(c, [x, -0.2, x, 0.2], 0.075); line(c, [x, -0.2, x, 0.2], 0.04, i % 2 ? "#c3cad0" : W1); } }),
  P("bones", "Knochen", "Gegenstände", "objects", 1, 1, 0.02, (c) => { const l = [-0.3, 0.2, 0.12, 0.3, -0.18, 0.32, 0.28, 0.02, -0.34, -0.06, -0.12, 0.14]; line(c, l, 0.1); line(c, l, 0.06, "#ece5cf"); c.translate(0.08, -0.14); c.scale(0.8, 0.8); G.skull(c); }),
  P("gold", "Goldhaufen", "Gegenstände", "objects", 1, 1, 0.04, (c) => { const g = rng(8); for (let i = 0; i < 44; i++) { const a = g() * 6.28, q = Math.sqrt(g()) * 0.36; oval(c, Math.cos(a) * q, Math.sin(a) * q, 0.07, 0.055, g() * 3); ink(c, g() < 0.5 ? GOLD : "#ecc968", 0.016, "#6b4a14"); } circ(c, 0.1, -0.05, 0.05); ink(c, "#b23b45", 0.016); }),
  P("web", "Spinnennetz", "Gegenstände", "objects", 2, 2, 0, (c) => { const l: number[] = []; for (let i = 0; i < 9; i++) { const a = i * 0.698, b = a + 0.698; l.push(0, 0, Math.cos(a) * 0.95, Math.sin(a) * 0.95); for (const r of [0.25, 0.48, 0.72, 0.9]) l.push(Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r * 0.97, Math.sin(b) * r * 0.97); } line(c, l, 0.03, "rgba(240,240,235,.8)"); }),

  K("hero", "Held*in", "#3f7f9f", "sword"), K("guard", "Wache", "#3f7f9f", "shield"), K("npc", "Zivilperson", "#8c8468", "person"),
  K("cultist", "Kultist*in", "#6d4a86", "mask"), K("bandit", "Bandit*in", "#a5483a", "bandit"), K("goblin", "Goblin", "#a5483a", "goblin"),
  K("orc", "Ork", "#a5483a", "orc"), K("skeleton", "Skelett", "#54505a", "skull"), K("zombie", "Zombie", "#54505a", "zombie"),
  K("wolf", "Wolf", "#7d6a45", "wolf"), K("spider", "Riesenspinne", "#7d6a45", "spider", 2), K("ogre", "Oger", "#a5483a", "ogre", 2), K("dragon", "Drache", "#8d231d", "dragon", 3),
];
// Grabhügel: gestauchter Erdhügel mit Stein
PROPS.find((p) => p.id === "grave")!.draw = (c) => { c.save(); c.scale(0.5, 1); lump(c, 0, 0.16, 0.78, 4, 12, 0.12); c.restore(); ink(c, "#7a5b3e", 0.035); const g = rng(2), l: number[] = []; for (let i = 0; i < 9; i++) { const x = (g() - 0.5) * 0.4, y = (g() - 0.2) * 0.9; l.push(x, y, x + 0.1, y + 0.02); } line(c, l, 0.022, "#523a25"); box(c, -0.3, -0.92, 0.6, 0.24, 0.08); ink(c, S1, 0.04); line(c, [-0.17, -0.8, 0.17, -0.8], 0.02, S3); };

/* ---------- Lampen ---------- */
const L = (glow: LightKind, id: string, name: string, layer: Item["layer"], w: number, h: number, tall: number, draw: (c: C) => void): PropDef => ({ id: "l-" + id, name, cat: "Lampen", layer, w, h, tall, draw, glow });
PROPS.push(
  L("torch", "torch", "Wandfackel", "static", 0.6, 0.8, 0.06, (c) => { box(c, -0.15, -0.38, 0.3, 0.1, 0.03); ink(c, IRON, 0.03); line(c, [0, -0.3, 0, 0.08], 0.11, INK); line(c, [0, -0.3, 0, 0.08], 0.065, W2); box(c, -0.1, -0.08, 0.2, 0.07, 0.02); ink(c, IRON, 0.024); at(c, 0, 0.12, () => fire(c, 0.14)); }),
  L("torch", "stand", "Standfackel", "objects", 0.8, 0.8, 0.14, (c) => { for (let i = 0; i < 3; i++) at(c, 0, 0, () => { line(c, [0, 0, 0, 0.36], 0.1, INK); line(c, [0, 0, 0, 0.36], 0.055, IRON); }, i * 2.094); circ(c, 0, 0, 0.18); ink(c, "#3c3f44", 0.035); fire(c, 0.14); }),
  L("lantern", "floor", "Stehlampe", "objects", 0.9, 0.9, 0.16, (c) => { circ(c, 0, 0, 0.42); ink(c, "#d9b978", 0.04); for (let i = 0; i < 12; i++) at(c, 0, 0, () => line(c, [0.15, 0, 0.4, 0], 0.014, "#8f6d35"), i * 0.5236); circ(c, 0, 0, 0.42); c.save(); c.clip(); halo(c, 0.42, "#fff3c4", 0.85); c.restore(); circ(c, 0, 0, 0.13); ink(c, "#fff6d2", 0.025); circ(c, 0, 0, 0.035); ink(c, GOLD, 0.014); }),
  L("candle", "candles", "Kerzen", "objects", 0.6, 0.6, 0.05, (c) => { lump(c, 0, 0.02, 0.27, 12, 12, 0.24); ink(c, "#e6d9b4", 0.02, "#a8966b"); at(c, -0.09, 0.07, () => candle(c, 0.1)); at(c, 0.11, 0.04, () => candle(c, 0.085)); at(c, 0, -0.12, () => candle(c, 0.075)); }),
  L("candle", "candelabra", "Kerzenleuchter", "objects", 0.8, 0.8, 0.09, (c) => { for (let i = 0; i < 5; i++) at(c, 0, 0, () => { line(c, [0, 0, 0.27, 0], 0.085, INK); line(c, [0, 0, 0.27, 0], 0.045, GOLD); circ(c, 0.28, 0, 0.095); ink(c, GOLD, 0.022); at(c, 0.28, 0, () => candle(c, 0.062)); }, i * 1.2566 - 1.57); circ(c, 0, 0, 0.1); ink(c, "#e3bd62", 0.028); circ(c, 0, 0, 0.035); ink(c, "#fff0bc", 0); }),
  L("lantern", "chandelier", "Kronleuchter", "static", 1.8, 1.8, 0.2, (c) => { for (const [r, w, col] of [[0.7, 0.13, INK], [0.7, 0.08, IRON]] as const) { circ(c, 0, 0, r); c.lineWidth = w; c.strokeStyle = col; c.stroke(); } for (let i = 0; i < 4; i++) at(c, 0, 0, () => { line(c, [-0.68, 0, 0.68, 0], 0.075, INK); line(c, [-0.68, 0, 0.68, 0], 0.035, IRON); }, i * 0.7854); for (let i = 0; i < 8; i++) at(c, 0, 0, () => at(c, 0.7, 0, () => { circ(c, 0, 0, 0.12); ink(c, "#6d737b", 0.022); candle(c, 0.075); }), i * 0.7854 + 0.3927); circ(c, 0, 0, 0.14); ink(c, "#777d85", 0.035); }),
  L("lantern", "hand", "Handlaterne", "objects", 0.55, 0.55, 0.07, (c) => { halo(c, 0.27, "#ffd98a", 0.7); box(c, -0.16, -0.16, 0.32, 0.32, 0.05); ink(c, "#4d5157", 0.03); box(c, -0.105, -0.105, 0.21, 0.21, 0.03); ink(c, "#ffdf93", 0.016); line(c, [-0.16, -0.16, 0.16, 0.16, 0.16, -0.16, -0.16, 0.16], 0.026, "#2f3236"); circ(c, 0, 0, 0.055); ink(c, GOLD, 0.018); c.beginPath(); c.arc(0, 0, 0.21, 3.6, 5.8); c.strokeStyle = INK; c.lineWidth = 0.026; c.stroke(); }),
  L("lantern", "post", "Laternenpfahl", "static", 1.1, 0.9, 0.2, (c) => { circ(c, -0.36, 0, 0.13); ink(c, W2, 0.035); circ(c, -0.36, 0, 0.06); ink(c, W1, 0.012); line(c, [-0.36, 0, 0.2, 0], 0.1, INK); line(c, [-0.36, 0, 0.2, 0], 0.06, W3); at(c, 0.26, 0, () => { halo(c, 0.29, "#ffd98a", 0.65); c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(Math.cos(i * 1.047) * 0.18, Math.sin(i * 1.047) * 0.18); c.closePath(); ink(c, "#474b51", 0.03); circ(c, 0, 0, 0.105); ink(c, "#ffe39c", 0.014); circ(c, 0, 0, 0.04); ink(c, IRON, 0.014); }); }),
  L("fire", "bowl", "Feuerschale", "objects", 1, 1, 0.11, (c) => { circ(c, 0, 0, 0.44); ink(c, "#8b6a3c", 0.045); circ(c, 0, 0, 0.35); ink(c, "#2c2320", 0.025); for (let i = 0; i < 8; i++) at(c, 0, 0, () => { circ(c, 0.395, 0, 0.024); ink(c, GOLD, 0.01); }, i * 0.7854); fire(c, 0.26); }),
  L("embers", "coals", "Kohlebecken", "objects", 0.9, 0.9, 0.1, (c) => { for (let i = 0; i < 4; i++) at(c, 0, 0, () => { box(c, 0.32, -0.05, 0.1, 0.1, 0.02); ink(c, IRON, 0.024); }, i * 1.5708 + 0.785); circ(c, 0, 0, 0.36); ink(c, "#4b4f55", 0.04); circ(c, 0, 0, 0.28); ink(c, "#241a19", 0.02); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.075 * Math.sqrt(i); at(c, Math.cos(a) * r, Math.sin(a) * r, () => { lump(c, 0, 0, 0.075, i + 2, 6, 0.35); ink(c, i % 3 ? "#d2431c" : "#5a2c25", 0.013, "#2a1412"); if (i % 3) { circ(c, 0, 0, 0.026); ink(c, "#ffb04a", 0); } }); } }),
  L("candle", "oil", "Öllampe", "objects", 0.65, 0.5, 0.05, (c) => { c.beginPath(); c.arc(-0.19, 0, 0.09, 0, 7); c.strokeStyle = INK; c.lineWidth = 0.065; c.stroke(); c.strokeStyle = GOLD; c.lineWidth = 0.03; c.stroke(); c.beginPath(); c.moveTo(-0.16, 0); c.bezierCurveTo(-0.13, -0.18, 0.09, -0.17, 0.14, -0.06); c.lineTo(0.23, -0.04); c.lineTo(0.23, 0.04); c.lineTo(0.14, 0.06); c.bezierCurveTo(0.09, 0.17, -0.13, 0.18, -0.16, 0); ink(c, "#c08e38", 0.03); circ(c, -0.02, 0, 0.065); ink(c, "#e6c06a", 0.018); at(c, 0.235, 0, () => flame(c, 0.04)); }),
  L("lantern", "paper", "Lampion", "static", 0.9, 0.9, 0.13, (c) => { circ(c, 0, 0, 0.38); ink(c, "#c8432f", 0.035); for (const r of [0.31, 0.23, 0.15]) { circ(c, 0, 0, r); c.strokeStyle = "rgba(255,205,120,.55)"; c.lineWidth = 0.018; c.stroke(); } circ(c, 0, 0, 0.38); c.save(); c.clip(); halo(c, 0.36, "#ffd87c", 0.8); c.restore(); circ(c, 0, 0, 0.08); ink(c, "#3b2a1c", 0.02); circ(c, 0, 0, 0.04); ink(c, "#ffefb4", 0); }),
  L("fungus", "fungi", "Leuchtpilz-Kolonie", "static", 1.4, 1.2, 0.06, (c) => { halo(c, 0.6, "#58e6a8", 0.35); for (const [x, y, r] of [[-0.36, 0.12, 0.17], [0.32, 0.24, 0.15], [0.42, -0.14, 0.11], [-0.18, -0.3, 0.13], [-0.52, -0.12, 0.08], [0.02, 0.04, 0.23], [0.14, -0.34, 0.09], [-0.1, 0.38, 0.09]]) at(c, x, y, () => { lump(c, 0, 0, r, Math.round(r * 900), 10, 0.14); ink(c, "#2f9c86", 0.026); circ(c, -r * 0.1, -r * 0.1, r * 0.66); ink(c, "#5fd8ae", 0); for (let i = 0; i < 4; i++) { circ(c, Math.cos(i * 1.7) * r * 0.45, Math.sin(i * 1.7) * r * 0.45, r * 0.12); ink(c, "#dcffe9", 0); } }); }),
  L("magic", "crystal", "Leuchtkristall", "static", 1, 1, 0.12, (c) => { halo(c, 0.49, "#79c6ff", 0.6); for (const [a, l, w] of [[0.2, 0.42, 0.12], [1.5, 0.35, 0.1], [2.7, 0.41, 0.12], [3.9, 0.33, 0.1], [5.1, 0.4, 0.12]]) at(c, 0, 0, () => { poly(c, [0, -w / 2, l * 0.68, -w, l, 0, l * 0.68, w, 0, w / 2]); ink(c, "#3f86c4", 0.025); poly(c, [0, -w / 2, l * 0.68, -w, l, 0]); ink(c, "#a9dcff", 0.01); }, a); circ(c, 0, 0, 0.09); ink(c, "#e9f8ff", 0.018); }),
  L("magic", "orb", "Magische Kugel", "objects", 0.8, 0.8, 0.1, (c) => { circ(c, 0, 0, 0.36); ink(c, "#5c4a78", 0.035); for (let i = 0; i < 6; i++) at(c, 0, 0, () => { circ(c, 0.3, 0, 0.032); ink(c, GOLD, 0.012); }, i * 1.047); circ(c, 0, 0, 0.23); ink(c, "#5b93e0", 0.028); c.save(); circ(c, 0, 0, 0.22); c.clip(); halo(c, 0.24, "#e6f6ff", 0.95); c.strokeStyle = "rgba(255,255,255,.65)"; c.lineWidth = 0.02; c.beginPath(); c.arc(0.05, 0.05, 0.13, 0.2, 2.6); c.stroke(); c.restore(); circ(c, -0.08, -0.09, 0.04); ink(c, "#fff", 0); }),
  L("fungus", "jar", "Glühwürmchenglas", "objects", 0.5, 0.5, 0.06, (c) => { circ(c, 0, 0, 0.21); ink(c, "#a7c9b0", 0.03); halo(c, 0.2, "#e6ff8c", 0.7); for (const [x, y] of [[-0.08, -0.05], [0.07, 0.08], [0.09, -0.08], [-0.04, 0.1]]) { circ(c, x, y, 0.024); ink(c, "#fbffc9", 0.007, "#8c9b3c"); } circ(c, 0, 0, 0.11); c.strokeStyle = "#7a5a34"; c.lineWidth = 0.028; c.stroke(); }),
);
for (const [id, glow] of [["campfire", "fire"], ["hearth", "fire"], ["mushrooms", "fungus"]] as const) PROPS.find((p) => p.id === id)!.glow = glow;

for (const p of PROPS) { const q = PLACED[p.id]; if (q) { p.sub = q[0]; p.cat = catOf(q[0])!; p.themes = q[1].split(" ").filter(Boolean); } }
PROPS.push(...BUILDING, ...THINGS, ...NATURE, ...CREATURES, ...PLACES, ...REGION_PROPS);

const byId = new Map(PROPS.map((p) => [p.id, p]));
/** Eigene Elemente, geladen aus dem Browserspeicher. */
const own = new Map<string, PropDef>();
const missing = new Map<string, PropDef>();
export const isOwn = (id: string) => id.startsWith("u-");
/** Fehlt ein eigenes Element auf diesem Gerät, bleibt ein sichtbarer Platzhalter stehen statt eines Lochs. */
export const prop = (id: string): PropDef | undefined => byId.get(id) ?? own.get(id) ?? (isOwn(id) ? placeholder(id) : undefined);
export const allProps = (): PropDef[] => [...PROPS, ...own.values()];
function placeholder(id: string): PropDef {
  let d = missing.get(id);
  if (!d) missing.set(id, (d = P(id, "Fehlendes Element", "Gegenstände", "objects", 1, 1, 0, (c) => { c.setLineDash([0.12, 0.08]); box(c, -0.45, -0.45, 0.9, 0.9, 0.06); ink(c, "rgba(255,255,255,.55)", 0.04, RED); c.setLineDash([]); c.font = "700 0.6px 'Alegreya Sans', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = RED; c.fillText("?", 0, 0.03); })));
  return d;
}
export function setOwn(d: PropDef) { own.set(d.id, d); forget(d.id); }
export function dropOwn(id: string) { own.delete(id); forget(id); }
function forget(id: string) { for (const k of cache.keys()) if (k.startsWith(id + "|")) cache.delete(k); for (const k of longs.keys()) if (k.startsWith(id + "|")) longs.delete(k); }

/** Bilder des gewählten Stils. Größe, Ebene und Schatten bleiben die des Elements, nur gezeichnet wird anders. */
let skins = new Map<string, (c: C) => void>();
export function setSkins(m: Map<string, (c: C) => void>) { skins = m; cache.clear(); longs.clear(); }
/** Zeichnet das Stilbild eines Teils, etwa eines Türblatts. false: Es gibt keines. */
export function paintSkin(id: string, c: C): boolean { const f = skins.get(id); if (f) f(c); return !!f; }

export interface Sprite { img: HTMLCanvasElement; shadow: HTMLCanvasElement | null; w: number; h: number }
const PAD = 0.12;
const cache = new Map<string, Sprite>();

/** Lang gezogener Schatten im Bezugssystem des Elements. dx, dy in Feldern; die Fläche ist um m Felder je Seite größer. */
export interface Long { img: HTMLCanvasElement; w: number; h: number }
const longs = new Map<string, Long>();
export function longShadow(d: PropDef, ppc: number, dx: number, dy: number): Long | null {
  const s = sprite(d, ppc); if (!s.shadow) return null; const lod = Math.min(80, s.shadow.width / s.w), q = (v: number) => Math.round(v * 24) / 24, x = q(dx), y = q(dy), key = `${d.id}|${lod}|${x}|${y}`; let l = longs.get(key); if (l) return l;
  const w = s.w + Math.abs(x) * 2, h = s.h + Math.abs(y) * 2, img = document.createElement("canvas"); img.width = Math.ceil(w * lod); img.height = Math.ceil(h * lod);
  const c = img.getContext("2d")!; c.imageSmoothingQuality = "high"; c.drawImage(s.shadow, Math.abs(x) * lod, Math.abs(y) * lod, s.w * lod, s.h * lod); smear(c, x * lod, y * lod);
  if (longs.size > 160) longs.clear(); longs.set(key, (l = { img, w, h })); return l;
}

/** Gerastertes Element samt Silhouette für den Schatten, je Auflösungsstufe einmal erzeugt. */
export function sprite(d: PropDef, ppc: number): Sprite {
  // Große eingefügte Bilder gröber, sonst sprengen sie auf iPhone und iPad den Bildspeicher
  const lod = Math.min(ppc <= 40 ? 40 : ppc <= 80 ? 80 : ppc <= 160 ? 160 : 240, 2600 / Math.max(d.w, d.h));
  const key = d.id + "|" + lod;
  let s = cache.get(key);
  if (s) return s;
  const w = d.w + PAD * 2, h = d.h + PAD * 2;
  const mk = () => { const c = document.createElement("canvas"); c.width = Math.ceil(w * lod); c.height = Math.ceil(h * lod); return c; };
  const img = mk(), c = img.getContext("2d")!;
  c.imageSmoothingQuality = "high"; c.setTransform(lod, 0, 0, lod, (w / 2) * lod, (h / 2) * lod); (skins.get(d.id) ?? d.draw)(c);
  let shadow: HTMLCanvasElement | null = null;
  if (d.tall) {
    shadow = mk(); const q = shadow.getContext("2d")!;
    q.drawImage(img, 0, 0); q.globalCompositeOperation = "source-in"; q.fillStyle = "#120d14"; q.fillRect(0, 0, shadow.width, shadow.height);
  }
  s = { img, shadow, w, h };
  cache.set(key, s);
  return s;
}
