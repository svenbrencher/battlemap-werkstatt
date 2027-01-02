import type { PropDef } from "../props";
import { at, circ, curve, D, eyes, G, GOLD, halo, ink, INK, IRON, line, LINEN, M, O, Q, R, RED, S, S1, S2, S3, spread, star, T, token, turn, W1, W2, W3, type C, type Glyph } from "./draw";
import { E } from "./make";

/*
 * Kreaturen als Spielmarken mit einfachem Zeichen. In Foundry ersetzt man sie durch echte Figuren, darum trägt jede Art einen eigenen Namen.
 * Die englischen Namen in der Sprachdatei folgen dem freien Regelwerk (SRD), soweit es die Art dort gibt.
 */
const BONE = "#f0e9d4", STEEL = "#c3cad0";
const RINGS: Record<string, string> = { Spielfiguren: "#3f7f9f", "Volk und Handwerk": "#8c8468", "Adel und Hof": "#b58a3c", "Wachen und Militär": "#3f7f9f", "Banditen und Piraten": "#a5483a", "Kulte und Magie": "#6d4a86", "Orks und andere Völker": "#a5483a", Goblinoide: "#a5483a", "Haus- und Reittiere": "#8c8468", "Wilde Tiere": "#7d6a45", "Vögel und Fledermäuse": "#7d6a45", "Reptilien und Amphibien": "#6a7d45", Wassertiere: "#3f7f8f", "Insekten und Spinnen": "#7d6a45", Dinosaurier: "#6a7d45", Untote: "#54505a", "Drachen und Kobolde": "#8d231d", Unholde: "#7a1f1f", Riesen: "#8a5a34", Monstrositäten: "#7a4a2a", Aberrationen: "#6a3a6a", Celestische: "#c9a24a", Elementare: "#3a7a86", Feenwesen: "#4f8f5a", Konstrukte: "#6a7078", Pflanzenwesen: "#4f7a3a", Schlicke: "#5a7a3a", Schwärme: "#6a5a45" };
const K = (id: string, name: string, sub: string, themes: string, size: number, g: Glyph) => E("k-" + id, name, sub, themes, size, size, 0.05, (c) => { c.scale(size, size); token(RINGS[sub], g)(c); });

/* ---------- Gesichter ---------- */
interface Face { skin: string; w?: number; h?: number; ears?: "elf" | "big" | "cat" | "round" | "fin"; horns?: "up" | "curl" | "side" | "antler" | "small"; horn?: string; eye?: string; glow?: boolean; brow?: boolean; mouth?: "line" | "grin" | "fangs" | "tusks" | "beak" | "teeth" | "none"; hair?: string; cut?: "short" | "long" | "mohawk" | "bun" | "bald" | "wild"; beard?: string; hat?: "helm" | "great" | "crown" | "hood" | "wizard" | "tricorn" | "kettle" | "straw" | "chef" | "mitre" | "bandana" | "horned" | "circlet" | "turban" | "feather" | "flowers"; cap?: string; body?: string; patch?: boolean; scar?: boolean; paint?: string; stripes?: string; cyclops?: boolean; snout?: string; extra?: Glyph }
function face(f: Face): Glyph {
  return (c) => {
    const w = f.w ?? 0.15, h = f.h ?? 0.18, top = -h, hc = f.hat, cap = f.cap ?? "#6a5a45";
    if (f.hair && (f.cut === "long" || f.cut === "wild")) M(c, 0, 0.03, w * 1.42, 5, f.hair, 0.022, 1.2, f.cut === "wild" ? 0.4 : 0.12);
    if (f.body) O(c, 0, 0.37, 0.28, 0.17, f.body, 0.025);
    // Hals, sonst wirkt langes Haar unter dem Kinn wie ein Bart
    if (f.hair && (f.cut === "long" || f.cut === "wild") && !f.beard) { Q(c, [-w * 0.62, h * 0.6, w * 0.62, h * 0.6, w * 0.5, 0.27, -w * 0.5, 0.27], f.skin, 0.018); }
    if (hc === "hood") { c.beginPath(); c.moveTo(0, -0.33); c.quadraticCurveTo(0.3, -0.2, 0.26, 0.38); c.lineTo(-0.26, 0.38); c.quadraticCurveTo(-0.3, -0.2, 0, -0.33); ink(c, cap, 0.025); }
    for (const s of [-1, 1]) {
      if (f.ears === "elf") Q(c, [s * w * 0.8, -0.04, s * (w + 0.14), -0.13, s * w * 0.85, 0.06], f.skin, 0.02);
      if (f.ears === "big") Q(c, [s * w * 0.7, -0.08, s * (w + 0.18), -0.15, s * (w + 0.1), 0.03, s * w * 0.8, 0.08], f.skin, 0.022);
      if (f.ears === "cat") Q(c, [s * w * 0.25, top * 0.85, s * w * 0.95, top - 0.12, s * w * 1.05, top * 0.3], f.skin, 0.022);
      if (f.ears === "round") D(c, s * w * 0.9, top * 0.72, 0.065, f.skin, 0.022);
      if (f.ears === "fin") Q(c, [s * w * 0.8, -0.1, s * (w + 0.15), -0.12, s * (w + 0.09), 0, s * (w + 0.14), 0.1, s * w * 0.8, 0.08], f.stripes ?? f.skin, 0.02);
      const k = f.horn ?? "#d8cba6";
      if (f.horns === "up") Q(c, [s * w * 0.35, top * 0.8, s * w * 1.05, top - 0.15, s * w * 0.9, top * 0.55], k, 0.02);
      if (f.horns === "small") Q(c, [s * w * 0.35, top * 0.85, s * w * 0.65, top - 0.07, s * w * 0.8, top * 0.7], k, 0.016);
      if (f.horns === "side") T(c, [s * w * 0.7, top * 0.5, s * (w + 0.19), top * 0.5, s * (w + 0.15), top - 0.1], 0.05, k);
      if (f.horns === "curl") T(c, [s * w * 0.6, top * 0.75, s * (w + 0.18), top * 1.2, s * (w + 0.13), 0, s * (w + 0.08), 0.1, s * (w + 0.02), 0.02], 0.055, k);
      if (f.horns === "antler") { T(c, [s * w * 0.5, top * 0.8, s * (w + 0.04), top - 0.02, s * (w + 0.06), top - 0.14], 0.024, k); S(c, [s * (w + 0.02), top - 0.03, s * (w + 0.13), top - 0.06], 0.018, k); }
    }
    O(c, 0, 0, w, h, f.skin, 0.025);
    if (f.paint) Q(c, [-w * 0.9, -0.05, w * 0.9, -0.05, w * 0.8, 0.02, -w * 0.8, 0.02], f.paint, 0);
    if (f.stripes && f.ears !== "fin") line(c, [-w * 0.3, top * 0.9, -w * 0.15, top * 0.45, w * 0.3, top * 0.9, w * 0.15, top * 0.45, -w * 0.95, 0.03, -w * 0.5, 0.05, w * 0.95, 0.03, w * 0.5, 0.05], 0.025, f.stripes);
    if (f.snout) { O(c, 0, h * 0.5, w * 0.58, h * 0.42, f.snout, 0.018); O(c, 0, h * 0.3, w * 0.24, h * 0.13, "#2c2220", 0); }
    if (f.hair && f.cut !== "bald") {
      if (f.cut === "mohawk") Q(c, [-0.035, top * 0.5, -0.05, top - 0.13, 0.05, top - 0.13, 0.035, top * 0.5], f.hair, 0.018);
      else { c.beginPath(); c.ellipse(0, -0.01, w * 1.04, h * 1.04, 0, 3.3, 6.12); c.quadraticCurveTo(0, top * 0.35, -w * 1.02, -0.04); ink(c, f.hair, 0.02); if (f.cut === "bun") D(c, 0, top - 0.05, 0.065, f.hair, 0.02); }
    }
    if (f.cyclops) { D(c, 0, -0.04, 0.07, "#f6f0de", 0.02); D(c, 0, -0.035, 0.032, f.eye ?? INK, 0); }
    else { const y = -0.015, d = w * 0.46; if (f.glow) { for (const s of [-1, 1]) at(c, s * d, y, () => halo(c, 0.07, f.eye!, 0.9)); eyes(c, y, d, 0.02, "#fff8dc"); } else if (f.eye) { eyes(c, y, d, 0.03, f.eye); eyes(c, y, d, 0.012); } else eyes(c, y, d, 0.02); }
    if (f.brow) line(c, [-w * 0.75, -0.085, -w * 0.18, -0.05, w * 0.75, -0.085, w * 0.18, -0.05], 0.026);
    const my = h * 0.5;
    if (f.beard) { c.beginPath(); c.moveTo(-w * 0.95, 0.02); c.quadraticCurveTo(-w * 0.9, h * 1.5, 0, h * 1.75); c.quadraticCurveTo(w * 0.9, h * 1.5, w * 0.95, 0.02); c.quadraticCurveTo(0, h * 0.6, -w * 0.95, 0.02); ink(c, f.beard, 0.022); line(c, [-0.04, h * 0.66, 0.04, h * 0.66], 0.02); }
    else if (f.mouth === "beak") Q(c, [-0.06, 0.03, 0.06, 0.03, 0, 0.2], "#d9a03a", 0.02);
    else if (f.mouth === "grin") { c.beginPath(); c.arc(0, my - 0.05, w * 0.55, 0.3, 2.84); c.closePath(); ink(c, "#f4efe0", 0.018); }
    else if (f.mouth === "fangs") { R(c, -w * 0.5, my - 0.02, w, 0.045, "#4b1a1c", 0.014, 0.02); for (const s of [-1, 1]) Q(c, [s * w * 0.4, my - 0.01, s * w * 0.14, my - 0.01, s * w * 0.27, my + 0.07], BONE, 0.01); }
    else if (f.mouth === "tusks") { line(c, [-w * 0.5, my, w * 0.5, my], 0.022); for (const s of [-1, 1]) Q(c, [s * w * 0.55, my + 0.01, s * w * 0.25, my + 0.01, s * w * 0.45, my - 0.1], BONE, 0.012); }
    else if (f.mouth === "teeth") { R(c, -w * 0.62, my - 0.04, w * 1.24, 0.085, "#3a1214", 0.016, 0.03); const l: number[] = []; for (let i = 0; i < 6; i++) l.push(-w * 0.5 + i * w * 0.2, my - 0.035, -w * 0.5 + i * w * 0.2, my + 0.035); line(c, l, 0.018, BONE); }
    else if (f.mouth !== "none" && !f.snout) line(c, [-w * 0.35, my, w * 0.35, my], 0.018);
    if (f.scar) line(c, [w * 0.2, -0.11, w * 0.75, 0.07], 0.018, "#8a2a24");
    if (f.patch) { line(c, [-w, -0.08, w * 0.95, 0], 0.018); D(c, w * 0.46, -0.015, 0.045, "#1d1917", 0); }
    if (hc === "helm") { c.beginPath(); c.ellipse(0, -0.02, w * 1.16, h * 1.18, 0, 3.14, 6.283); c.closePath(); ink(c, STEEL, 0.025); R(c, -0.022, -0.06, 0.044, 0.13, STEEL, 0.016, 0.01); }
    if (hc === "great") { O(c, 0, 0, w * 1.12, h * 1.12, cap, 0.025); R(c, -w * 0.8, -0.045, w * 1.6, 0.05, "#17120f", 0.012, 0.01); R(c, -0.018, -0.02, 0.036, 0.19, GOLD, 0.01, 0.01); }
    if (hc === "crown") { Q(c, [-w, top * 0.5, -w * 1.1, top - 0.12, -w * 0.5, top - 0.03, 0, top - 0.15, w * 0.5, top - 0.03, w * 1.1, top - 0.12, w, top * 0.5], GOLD, 0.022); D(c, 0, top * 0.8, 0.026, "#b23b45", 0.008); }
    if (hc === "wizard") { Q(c, [-w * 0.95, top * 0.5, 0.06, -0.37, w * 0.95, top * 0.5], cap, 0.022); O(c, 0, top * 0.5, w * 1.55, 0.05, cap, 0.022); at(c, 0, top * 1.15, () => { star(c, 0.04, 5); ink(c, GOLD, 0); }); }
    if (hc === "tricorn") { Q(c, [-w * 1.6, top * 0.45, -w * 0.5, top - 0.08, w * 0.5, top - 0.08, w * 1.6, top * 0.45, 0, top * 0.72], cap, 0.024); D(c, 0, top * 0.98, 0.032, BONE, 0.008); }
    if (hc === "kettle") { c.beginPath(); c.ellipse(0, top * 0.5, w * 0.95, h * 0.72, 0, 3.14, 6.283); c.closePath(); ink(c, STEEL, 0.022); O(c, 0, top * 0.5, w * 1.4, 0.045, STEEL, 0.022); }
    if (hc === "straw") { O(c, 0, top * 0.55, w * 1.75, 0.07, "#d8b968", 0.022); c.beginPath(); c.ellipse(0, top * 0.6, w * 0.8, h * 0.6, 0, 3.14, 6.283); c.closePath(); ink(c, "#e2c67c", 0.02); }
    if (hc === "chef") { M(c, 0, top - 0.05, w * 1.05, 5, "#f8f5ec", 0.022, 0.62); R(c, -w * 0.85, top * 0.75, w * 1.7, 0.07, "#f8f5ec", 0.02); }
    if (hc === "mitre") { Q(c, [-w * 0.85, top * 0.5, -w, top - 0.05, 0, -0.36, w, top - 0.05, w * 0.85, top * 0.5], "#f4ecd2", 0.022); line(c, [0, -0.33, 0, top * 0.55, -w * 0.85, top * 0.68, w * 0.85, top * 0.68], 0.03, GOLD); }
    if (hc === "bandana") { c.beginPath(); c.ellipse(0, -0.03, w * 1.08, h * 1.02, 0, 3.2, 6.22); c.closePath(); ink(c, cap, 0.022); Q(c, [w * 0.95, -0.05, w * 1.7, -0.1, w * 1.5, 0.04], cap, 0.016); }
    if (hc === "horned") { c.beginPath(); c.ellipse(0, -0.02, w * 1.12, h * 1.12, 0, 3.14, 6.283); c.closePath(); ink(c, "#8f969e", 0.025); for (const s of [-1, 1]) T(c, [s * w, -0.08, s * (w + 0.15), -0.1, s * (w + 0.13), -0.25], 0.05, BONE); }
    if (hc === "circlet") { line(c, [-w * 0.92, top * 0.48, w * 0.92, top * 0.48], 0.045); line(c, [-w * 0.92, top * 0.48, w * 0.92, top * 0.48], 0.022, GOLD); D(c, 0, top * 0.5, 0.03, "#4f86d6", 0.01); }
    if (hc === "turban") { O(c, 0, top * 0.85, w * 1.2, h * 0.6, cap, 0.024); curve(c, [-w * 1.05, top * 0.8, 0, top * 1.3, w * 1.05, top * 0.7], 0.018); D(c, 0, top * 0.72, 0.03, "#b23b45", 0.01); }
    if (hc === "feather") { Q(c, [-w * 1.5, top * 0.4, -w * 0.5, top - 0.07, w * 1.1, top * 0.9, w * 1.1, top * 0.5], cap, 0.022); T(c, [-w * 0.3, top * 0.85, -w * 1.4, top - 0.14, -w * 1.9, top * 0.9], 0.035, RED); }
    if (hc === "flowers") for (let i = 0; i < 6; i++) { const a = 3.45 + i * 0.475; D(c, Math.cos(a) * w * 1.02, Math.sin(a) * h * 1.02, 0.045, ["#e58aa0", "#f0cf5e", "#ffffff"][i % 3], 0.012); }
    f.extra?.(c);
  };
}
const SK = { a: "#e2bd98", b: "#cfa27c", c: "#a8764f", d: "#7a5236" };

/* ---------- Tierköpfe ---------- */
interface Beast { col: string; face?: string; ears?: "up" | "round" | "long" | "flop" | "none"; muzzle?: "long" | "short" | "broad" | "pig"; horns?: "bull" | "ram" | "goat" | "antler" | "one"; mane?: string; eye?: string; stripes?: string; tusks?: boolean; fangs?: boolean; w?: number; extra?: Glyph }
function beast(b: Beast): Glyph {
  return (c) => {
    const w = b.w ?? 0.17, m = b.face ?? "#e6dcc8";
    if (b.mane) M(c, 0, 0.01, 0.32, 7, b.mane, 0.022, 1, 0.22);
    for (const s of [-1, 1]) {
      if (b.ears === "up" || !b.ears) Q(c, [s * w * 0.4, -0.13, s * w * 1.05, -0.3, s * w * 1.08, -0.06], b.col, 0.022);
      if (b.ears === "round") D(c, s * w * 0.95, -0.16, 0.075, b.col, 0.024);
      if (b.ears === "long") O(c, s * w * 0.55, -0.22, 0.05, 0.14, b.col, 0.022, s * 0.25);
      if (b.ears === "flop") O(c, s * w * 1.12, 0, 0.065, 0.13, b.col, 0.022, s * -0.2);
      if (b.horns === "bull") T(c, [s * w * 0.6, -0.15, s * 0.34, -0.12, s * 0.28, -0.3], 0.055, BONE);
      if (b.horns === "ram") T(c, [s * w * 0.45, -0.17, s * 0.36, -0.28, s * 0.31, -0.02, s * 0.27, 0.12, s * 0.2, 0.02], 0.065, "#c9b88f");
      if (b.horns === "goat") T(c, [s * w * 0.4, -0.15, s * w * 0.7, -0.3, s * w * 1.3, -0.32], 0.04, "#8f7f62");
      if (b.horns === "antler") { T(c, [s * w * 0.4, -0.14, s * 0.1, -0.26, s * 0.25, -0.33], 0.026, "#b59a6a"); S(c, [s * 0.12, -0.23, s * 0.06, -0.33, s * 0.18, -0.28, s * 0.3, -0.22], 0.02, "#b59a6a"); }
    }
    if (b.muzzle === "long") { Q(c, [-w, -0.14, w, -0.14, w * 0.9, 0.02, w * 0.55, 0.27, -w * 0.55, 0.27, -w * 0.9, 0.02], b.col, 0.024); O(c, 0, 0.2, w * 0.56, 0.09, m, 0.016); eyes(c, 0.19, w * 0.28, 0.018); }
    else { O(c, 0, 0, w, 0.19, b.col, 0.024); if (b.muzzle === "pig") { O(c, 0, 0.11, 0.09, 0.065, m, 0.02); eyes(c, 0.11, 0.035, 0.018); } else { O(c, 0, 0.1, w * (b.muzzle === "broad" ? 0.72 : 0.5), 0.085, m, 0.014); Q(c, [-0.035, 0.05, 0.035, 0.05, 0, 0.09], "#2c2220", 0); line(c, [0, 0.09, 0, 0.13, -0.05, 0.145, 0, 0.13, 0, 0.13, 0.05, 0.145], 0.014); } }
    if (b.stripes) line(c, [0, -0.18, 0, -0.1, -0.05, -0.17, -0.04, -0.1, 0.05, -0.17, 0.04, -0.1, -w * 0.98, 0.02, -w * 0.6, 0.04, w * 0.98, 0.02, w * 0.6, 0.04, -w * 0.9, 0.08, -w * 0.58, 0.09, w * 0.9, 0.08, w * 0.58, 0.09], 0.024, b.stripes);
    if (b.eye) { eyes(c, -0.04, w * 0.5, 0.027, b.eye); eyes(c, -0.04, w * 0.5, 0.012); } else eyes(c, -0.04, w * 0.5, 0.021);
    if (b.horns === "one") { Q(c, [-0.03, -0.12, 0.03, -0.12, 0, -0.35], GOLD, 0.018); }
    for (const s of [-1, 1]) { if (b.tusks) Q(c, [s * 0.1, 0.13, s * 0.06, 0.15, s * 0.16, 0.03], BONE, 0.014); if (b.fangs) Q(c, [s * 0.065, 0.14, s * 0.025, 0.14, s * 0.045, 0.24], BONE, 0.012); }
    b.extra?.(c);
  };
}

/* ---------- Draufsichten ---------- */
const bird = (col: string, head: string, beak = "#d9a03a", span = 0.33): Glyph => (c) => { for (const s of [-1, 1]) { Q(c, [s * 0.05, -0.1, s * span * 0.7, -0.2, s * span, -0.02, s * span * 0.85, 0.08, s * span * 0.6, 0.05, s * span * 0.45, 0.12, s * 0.06, 0.1], col, 0.022); line(c, [s * 0.12, -0.06, s * span * 0.8, -0.03], 0.014); } Q(c, [-0.05, 0.14, 0.05, 0.14, 0.09, 0.3, -0.09, 0.3], col, 0.02); O(c, 0, 0.02, 0.08, 0.17, col, 0.022); D(c, 0, -0.17, 0.075, head, 0.022); Q(c, [-0.03, -0.22, 0.03, -0.22, 0, -0.31], beak, 0.014); eyes(c, -0.18, 0.035, 0.012); };
const bat = (col: string): Glyph => (c) => { for (const s of [-1, 1]) Q(c, [s * 0.04, -0.06, s * 0.2, -0.2, s * 0.33, -0.1, s * 0.3, 0.1, s * 0.22, 0.02, s * 0.16, 0.14, s * 0.09, 0.05, s * 0.04, 0.14], col, 0.022); O(c, 0, 0.03, 0.065, 0.13, col, 0.02); for (const s of [-1, 1]) Q(c, [s * 0.01, -0.12, s * 0.07, -0.24, s * 0.08, -0.09], col, 0.016); D(c, 0, -0.09, 0.07, col, 0.02); eyes(c, -0.1, 0.028, 0.014, "#e6b84b"); };
const serpent = (col: string, belly: string, hood = false): Glyph => (c) => { T(c, [-0.26, 0.24, 0.34, 0.34, 0.2, 0.1, 0.04, -0.06, -0.14, 0.06, -0.3, 0.16, -0.24, -0.06, -0.16, -0.24, 0.02, -0.18], 0.1, col); curve(c, [-0.26, 0.24, 0.34, 0.34, 0.2, 0.1, 0.04, -0.06, -0.14, 0.06, -0.3, 0.16, -0.24, -0.06, -0.16, -0.24, 0.02, -0.18], 0.025, belly); if (hood) O(c, 0.06, -0.17, 0.1, 0.14, belly, 0.02, 1.2); O(c, 0.1, -0.16, 0.1, 0.075, col, 0.022, 0.2); D(c, 0.12, -0.19, 0.014, "#f0c04a", 0.008); line(c, [0.2, -0.14, 0.27, -0.12, 0.27, -0.12, 0.31, -0.15, 0.27, -0.12, 0.31, -0.08], 0.014, RED); };
const lizard = (col: string, spots: string, tail = 0.3): Glyph => (c) => { S(c, [-0.06, -0.08, -0.22, -0.18, 0.06, -0.08, 0.22, -0.18, -0.06, 0.1, -0.22, 0.2, 0.06, 0.1, 0.22, 0.2], 0.055, col); T(c, [0, 0.12, 0.02, 0.25, tail * 0.5, tail + 0.02], 0.065, col); O(c, 0, 0.02, 0.095, 0.17, col, 0.022); Q(c, [-0.075, -0.12, 0.075, -0.12, 0.085, -0.2, 0.04, -0.33, -0.04, -0.33, -0.085, -0.2], col, 0.022); eyes(c, -0.2, 0.055, 0.02, "#f0c04a"); for (const y of [-0.06, 0.02, 0.1]) D(c, 0, y, 0.026, spots, 0); };
const fish = (col: string, belly: string, big = false): Glyph => (c) => { Q(c, [-0.18, 0, -0.33, -0.14, -0.28, 0, -0.33, 0.14], col, 0.022); Q(c, [0.02, -0.1, -0.06, big ? -0.3 : -0.22, -0.1, -0.08], col, 0.02); O(c, 0.05, 0, 0.26, 0.13, col, 0.025); O(c, 0.05, 0.06, 0.2, 0.055, belly, 0); D(c, 0.21, -0.03, 0.02, INK, 0); if (big) { Q(c, [0.31, 0.01, 0.15, 0.04, 0.27, 0.08], "#4b1a1c", 0.014); line(c, [0.27, 0.025, 0.26, 0.05, 0.22, 0.035, 0.21, 0.06], 0.014, BONE); line(c, [0.06, -0.06, 0.05, 0.05, 0.02, -0.06, 0.01, 0.05], 0.014); } };
const octopus = (col: string, eye: string): Glyph => (c) => { turn(c, 8, (i) => T(c, [0.08, 0, 0.22, i % 2 ? 0.14 : -0.14, 0.31, i % 2 ? -0.02 : 0.02], 0.055, col)); M(c, 0, -0.02, 0.17, 4, col, 0.024, 1.1, 0.08); eyes(c, 0.03, 0.07, 0.035, eye); eyes(c, 0.03, 0.07, 0.014); };
const crab = (col: string): Glyph => (c) => { const l: number[] = []; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) l.push(s * 0.14, 0.02 + i * 0.05, s * 0.28, 0.02 + i * 0.1); S(c, l, 0.03, col); for (const s of [-1, 1]) { S(c, [s * 0.14, -0.05, s * 0.24, -0.14], 0.04, col); Q(c, [s * 0.16, -0.16, s * 0.2, -0.31, s * 0.27, -0.23, s * 0.33, -0.28, s * 0.3, -0.11], col, 0.022); } O(c, 0, 0.03, 0.2, 0.14, col, 0.025); S(c, [-0.05, -0.1, -0.06, -0.17, 0.05, -0.1, 0.06, -0.17], 0.014, col); eyes(c, -0.17, 0.06, 0.022); };
const bug = (col: string, wing: string | null, legs = 3, sting = false, jaws = false): Glyph => (c) => { const l: number[] = []; for (const s of [-1, 1]) for (let i = 0; i < legs; i++) l.push(s * 0.05, -0.08 + i * 0.08, s * 0.24, -0.2 + i * 0.18); line(c, l, 0.028); if (wing) for (const s of [-1, 1]) O(c, s * 0.15, 0.06, 0.075, 0.2, wing, 0.016, s * -0.55); O(c, 0, 0.14, 0.11, 0.17, col, 0.024); line(c, [-0.1, 0.1, 0.1, 0.1, -0.1, 0.19, 0.1, 0.19], 0.024); O(c, 0, -0.06, 0.08, 0.08, col, 0.022); D(c, 0, -0.18, 0.075, col, 0.022); eyes(c, -0.19, 0.045, 0.02, RED); if (sting) Q(c, [-0.025, 0.29, 0.025, 0.29, 0, 0.36], INK, 0); if (jaws) for (const s of [-1, 1]) T(c, [s * 0.04, -0.23, s * 0.11, -0.28, s * 0.03, -0.33], 0.022, INK); else line(c, [-0.02, -0.25, -0.09, -0.34, 0.02, -0.25, 0.09, -0.34], 0.016); };
const scorpion = (col: string): Glyph => (c) => { const l: number[] = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) l.push(s * 0.06, -0.06 + i * 0.06, s * 0.23, -0.1 + i * 0.1); S(c, l, 0.022, col); for (const s of [-1, 1]) { S(c, [s * 0.06, -0.12, s * 0.18, -0.2], 0.035, col); Q(c, [s * 0.12, -0.22, s * 0.16, -0.34, s * 0.2, -0.26, s * 0.27, -0.31, s * 0.25, -0.17], col, 0.02); } O(c, 0, 0, 0.1, 0.17, col, 0.022); T(c, [0, 0.15, 0.22, 0.34, 0.2, 0.1, 0.17, -0.02, 0.05, 0], 0.05, col); Q(c, [0.07, -0.04, 0.07, 0.05, -0.04, 0.01], RED, 0.014); };
const centipede = (col: string): Glyph => (c) => { const p = Array.from({ length: 9 }, (_, i) => [Math.sin(i * 0.8) * 0.12, -0.24 + i * 0.065]), l = p.flatMap(([x, y]) => [x - 0.15, y + 0.04, x, y, x, y, x + 0.15, y + 0.04]); line(c, l, 0.022); for (const [x, y] of p) O(c, x, y, 0.08, 0.05, col, 0.02); D(c, p[0][0], -0.25, 0.085, "#8a2a24", 0.022); line(c, [-0.04, -0.3, -0.1, -0.36, 0.04, -0.3, 0.1, -0.36], 0.018); };
const worm = (col: string, teeth = BONE): Glyph => (c) => { T(c, [-0.28, 0.26, 0.2, 0.36, 0.14, 0.12, 0.08, 0, 0, -0.06], 0.17, col); D(c, -0.02, -0.08, 0.21, col, 0.026); D(c, -0.02, -0.08, 0.14, "#4b1420", 0.016); at(c, -0.02, -0.08, () => turn(c, 10, () => Q(c, [0.15, -0.035, 0.07, 0, 0.15, 0.035], teeth, 0.008))); };
const blob = (col: string, dark: string, seed: number, bits?: Glyph, square = false): Glyph => (c) => { if (square) { R(c, -0.24, -0.24, 0.48, 0.48, col, 0.025, 0.05); R(c, -0.17, -0.19, 0.16, 0.34, "rgba(255,255,255,.3)", 0, 0.03); } else { M(c, 0, 0.02, 0.29, seed, col, 0.025, 0.92, 0.3); M(c, -0.06, -0.06, 0.13, seed + 2, "rgba(255,255,255,.28)", 0); } for (const [x, y, r] of [[0.11, 0.09, 0.05], [-0.12, 0.13, 0.035], [0.04, -0.14, 0.03]]) D(c, x, y, r, dark, 0.01); bits?.(c); };
const flameBody = (a: string, b: string, d: string, eye = "#fff8dc"): Glyph => (c) => { c.beginPath(); c.moveTo(0, -0.33); c.bezierCurveTo(0.08, -0.18, 0.28, -0.12, 0.23, 0.12); c.bezierCurveTo(0.2, 0.3, -0.2, 0.3, -0.23, 0.12); c.bezierCurveTo(-0.26, -0.02, -0.12, -0.06, -0.14, -0.22); c.bezierCurveTo(-0.06, -0.14, -0.04, -0.2, 0, -0.33); ink(c, a, 0.025); M(c, 0, 0.08, 0.15, 4, b, 0); M(c, 0, 0.13, 0.08, 5, d, 0); eyes(c, 0.02, 0.075, 0.03, eye); eyes(c, 0.02, 0.075, 0.012); };
const wave = (a: string, b: string): Glyph => (c) => { M(c, 0, 0.14, 0.25, 6, a, 0.025, 0.7); c.beginPath(); c.moveTo(-0.18, 0.12); c.bezierCurveTo(-0.24, -0.2, 0.05, -0.36, 0.22, -0.16); c.bezierCurveTo(0.08, -0.2, 0.06, -0.04, 0.18, 0.12); c.closePath(); ink(c, a, 0.025); curve(c, [-0.08, 0.1, -0.12, -0.12, 0.08, -0.2], 0.03, b); eyes(c, 0, 0.055, 0.028, "#f4fbff"); eyes(c, 0, 0.055, 0.012); };
const wind = (a: string, b: string): Glyph => (c) => { for (let i = 0; i < 5; i++) O(c, Math.sin(i * 1.3) * 0.03, -0.22 + i * 0.11, 0.25 - i * 0.04, 0.05, i % 2 ? b : a, 0.016); eyes(c, -0.13, 0.08, 0.026, "#ffffff"); eyes(c, -0.13, 0.08, 0.011); };
const rocky = (a: string, b: string, eye: string): Glyph => (c) => { for (const s of [-1, 1]) M(c, s * 0.23, 0.1, 0.1, 5 + s, a, 0.024); M(c, 0, 0.13, 0.21, 8, a, 0.025); Q(c, [-0.15, -0.06, -0.12, -0.25, 0.04, -0.29, 0.16, -0.18, 0.15, 0, 0, 0.06], b, 0.025); line(c, [0.04, -0.28, 0.02, -0.19, -0.1, 0.08, 0.02, 0.2, 0.02, 0.2, 0.12, 0.14], 0.016); eyes(c, -0.1, 0.06, 0.028, eye); };
const ghost = (col: string, eye: string, bits?: Glyph): Glyph => (c) => { halo(c, 0.34, col.slice(0, 7), 0.45); c.beginPath(); c.moveTo(-0.17, 0.3); c.quadraticCurveTo(-0.24, -0.28, 0, -0.28); c.quadraticCurveTo(0.24, -0.28, 0.17, 0.3); for (let i = 0; i < 4; i++) c.quadraticCurveTo(0.13 - i * 0.085, i % 2 ? 0.32 : 0.2, 0.085 - i * 0.085, 0.27); c.closePath(); ink(c, col, 0.022); eyes(c, -0.07, 0.065, 0.032, eye); O(c, 0, 0.05, 0.03, 0.05, eye, 0); bits?.(c); };
const skel = (bits: Glyph): Glyph => (c) => { G.skull(c); bits(c); };
/** Drachenkopf von vorn. */
const drake = (col: string, dark: string, horn: "back" | "curl" | "frill" | "nose" | "crest", eye = "#f0c04a", hc = LINEN): Glyph => (c) => {
  for (const s of [-1, 1]) {
    if (horn === "back") Q(c, [s * 0.1, -0.12, s * 0.26, -0.32, s * 0.02, -0.18], hc, 0.014);
    if (horn === "curl") T(c, [s * 0.1, -0.15, s * 0.36, -0.28, s * 0.3, 0.02, s * 0.26, 0.1, s * 0.2, 0.04], 0.05, hc);
    if (horn === "frill") Q(c, [s * 0.1, -0.16, s * 0.28, -0.28, s * 0.25, -0.12, s * 0.33, -0.04, s * 0.22, 0.03, s * 0.24, 0.13, s * 0.1, 0.08], dark, 0.018);
    if (horn === "crest") Q(c, [s * 0.12, -0.1, s * 0.34, -0.2, s * 0.14, 0.02], hc, 0.014);
  }
  if (horn === "crest" || horn === "frill") Q(c, [-0.05, -0.15, 0, -0.34, 0.05, -0.15], dark, 0.016);
  Q(c, [-0.13, -0.17, 0.13, -0.17, 0.2, -0.02, 0.1, 0.12, 0.08, 0.27, -0.08, 0.27, -0.1, 0.12, -0.2, -0.02], col, 0.02); eyes(c, -0.03, 0.095, 0.028, eye); line(c, [-0.095, -0.055, -0.095, -0.005, 0.095, -0.055, 0.095, -0.005], 0.012); eyes(c, 0.21, 0.035, 0.012); line(c, [0, -0.14, 0, 0.08], 0.025, dark);
  if (horn === "nose") Q(c, [-0.03, 0.16, 0.03, 0.16, 0, -0.02], hc, 0.014);
};
const swarm = (n: number, one: (c: C, i: number) => void): Glyph => (c) => spread(n, 0.29, n, (x, y, k, i) => at(c, x, y, () => one(c, i), k * 6));
const horseLike = (col: string, mane: string, bits?: Glyph): Glyph => (c) => { Q(c, [-0.05, -0.3, 0.06, -0.3, 0.05, 0.02, -0.05, 0.02], mane, 0.018); beast({ col, muzzle: "long", ears: "up", w: 0.13, face: "#3a2a22" })(c); Q(c, [-0.045, -0.24, 0.05, -0.24, 0.02, -0.04], mane, 0.014); bits?.(c); };
const leafy = (col: string, eye: string, bits?: Glyph): Glyph => (c) => { spread(15, 0.24, 6, (x, y, k, i) => at(c, x, y, () => Q(c, [0, -0.1, 0.06, 0, 0, 0.1, -0.06, 0], i % 2 ? col : "#4b6c34", 0.012), k * 6)); M(c, 0, 0.02, 0.17, 5, "#7a5a38", 0.022); eyes(c, -0.01, 0.07, 0.03, eye); line(c, [-0.06, 0.1, 0.06, 0.1], 0.025); bits?.(c); };
const many = (c: C, n: number, r: number, col: string) => turn(c, n, () => { D(c, r, 0, 0.035, "#f6f0de", 0.012); D(c, r + 0.006, 0, 0.015, col, 0); });
const armed = (b: Glyph, x: Glyph): Glyph => (c) => { c.save(); x(c); c.restore(); b(c); };
const item = (k: "sword" | "staff" | "axe" | "bow" | "hammer" | "spear"): Glyph => (c) => at(c, 0.22, 0.05, () => { if (k === "sword") { S(c, [0, 0.14, 0, -0.26], 0.028, STEEL); S(c, [-0.06, 0.12, 0.06, 0.12], 0.02, GOLD); } if (k === "staff") { S(c, [0, 0.24, 0, -0.18], 0.025, W1); D(c, 0, -0.22, 0.045, "#7fb8ff", 0.014); } if (k === "axe") { S(c, [0, 0.24, 0, -0.2], 0.025, W1); Q(c, [0.01, -0.2, 0.1, -0.24, 0.1, -0.04, 0.01, -0.09], STEEL, 0.014); } if (k === "hammer") { S(c, [0, 0.24, 0, -0.14], 0.028, W1); R(c, -0.07, -0.23, 0.14, 0.1, IRON, 0.016); } if (k === "spear") { S(c, [0, 0.26, 0, -0.18], 0.02, W1); Q(c, [-0.03, -0.16, 0.03, -0.16, 0, -0.29], STEEL, 0.012); } if (k === "bow") { line(c, [-0.02, -0.24, -0.02, 0.2], 0.008, LINEN); T(c, [-0.02, -0.24, 0.12, -0.02, -0.02, 0.2], 0.025, W1); } }, 0.12);

export const CREATURES: PropDef[] = [
  /* Spielfiguren */
  K("human", "Mensch", "Spielfiguren", "", 1, face({ skin: SK.b, hair: "#5a3a22", cut: "short", body: "#4f6a86" })),
  K("elf", "Elf*in", "Spielfiguren", "feen", 1, face({ skin: SK.a, ears: "elf", hair: "#e2c878", cut: "long", body: "#4f7a4a" })),
  K("dwarf", "Zwerg*in", "Spielfiguren", "zwerge", 1, face({ skin: SK.b, w: 0.17, h: 0.16, hair: "#a8562a", cut: "short", beard: "#b8632f", body: "#6a5a45" })),
  K("halfling", "Halbling", "Spielfiguren", "", 1, face({ skin: SK.a, w: 0.15, h: 0.15, hair: "#8a5a30", cut: "wild", mouth: "grin", body: "#7a8a4a" })),
  K("gnome", "Gnom*in", "Spielfiguren", "werkstatt", 1, face({ skin: SK.a, w: 0.15, h: 0.15, ears: "elf", beard: "#f0ece0", hat: "wizard", cap: "#a8403a" })),
  K("halforc", "Halbork", "Spielfiguren", "", 1, face({ skin: "#8f9a72", w: 0.17, hair: "#2c2824", cut: "short", mouth: "tusks", body: "#6a5a45" })),
  K("tiefling", "Tiefling", "Spielfiguren", "", 1, face({ skin: "#b0505a", horns: "curl", horn: "#4a3038", eye: "#f0c04a", hair: "#2a2030", cut: "short", body: "#4a3a5a" })),
  K("dragonborn", "Drachenblütige*r", "Spielfiguren", "", 1, drake("#b5713a", "#7a4420", "crest")),
  K("fighter", "Kämpfer*in", "Spielfiguren", "", 1, armed(face({ skin: SK.b, hat: "helm", body: "#8f969e" }), item("sword"))),
  K("barbarian", "Barbar*in", "Spielfiguren", "", 1, armed(face({ skin: SK.b, hair: "#a8562a", cut: "wild", paint: "#3f6f9a", brow: true, body: "#7d5a32" }), item("axe"))),
  K("bard", "Bard*in", "Spielfiguren", "taverne", 1, face({ skin: SK.a, hair: "#6b4020", cut: "long", hat: "feather", cap: "#5a3a7a", mouth: "grin", body: "#7a3a5a" })),
  K("cleric", "Kleriker*in", "Spielfiguren", "tempel", 1, face({ skin: SK.c, hair: "#2c2018", cut: "short", hat: "circlet", body: "#e6dcc0", extra: (c) => { D(c, 0, 0.27, 0.05, GOLD, 0.014); } })),
  K("druid", "Druid*in", "Spielfiguren", "druide", 1, face({ skin: SK.c, horns: "antler", hair: "#5a4a2a", cut: "long", body: "#4f6a34" })),
  K("monk", "Mönch/Nonne", "Spielfiguren", "kloster", 1, face({ skin: SK.b, brow: false, body: "#c98a3a", paint: "#b8352c" })),
  K("paladin", "Paladin*in", "Spielfiguren", "tempel", 1, armed(face({ skin: SK.a, hair: "#e2c878", cut: "short", hat: "circlet", body: "#d6dcdf" }), item("hammer"))),
  K("ranger", "Waldläufer*in", "Spielfiguren", "wald", 1, armed(face({ skin: SK.b, hat: "hood", cap: "#4f6a34", hair: "#5a3a22", cut: "short" }), item("bow"))),
  K("rogue", "Schurk*in", "Spielfiguren", "gilde", 1, face({ skin: SK.b, hat: "hood", cap: "#2f2f36", extra: (c) => { Q(c, [-0.15, 0.03, 0.15, 0.03, 0.1, 0.17, 0, 0.2, -0.1, 0.17], "#1f1f25", 0.014); } })),
  K("sorcerer", "Zauber*in", "Spielfiguren", "turm", 1, face({ skin: SK.a, hair: "#8a2f3a", cut: "wild", eye: "#f08a2a", glow: true, body: "#7a2a33" })),
  K("warlock", "Hexenmeister*in", "Spielfiguren", "kult", 1, face({ skin: SK.c, hat: "hood", cap: "#3a2a4a", eye: "#8fe67a", glow: true })),
  K("wizard", "Magier*in", "Spielfiguren", "turm labor", 1, face({ skin: SK.a, beard: "#e8e4da", hat: "wizard", cap: "#35508a" })),
  K("artificer", "Tüftler*in", "Spielfiguren", "werkstatt", 1, face({ skin: SK.c, hair: "#3a2a20", cut: "short", body: "#8a5a34", extra: (c) => { for (const s of [-1, 1]) { D(c, s * 0.07, -0.02, 0.055, "#9fd0d6", 0.02); } line(c, [-0.15, -0.03, -0.12, -0.03, 0.12, -0.03, 0.15, -0.03], 0.03, W3); } })),
  /* Volk und Handwerk */
  K("commoner-f", "Dorfbewohnerin", "Volk und Handwerk", "markt hof", 1, face({ skin: SK.a, hair: "#8a5a30", cut: "bun", body: "#8a6a8a" })),
  K("commoner-m", "Dorfbewohner", "Volk und Handwerk", "markt hof", 1, face({ skin: SK.b, hair: "#3a2a20", cut: "short", body: "#7a7a5a" })),
  K("child", "Kind", "Volk und Handwerk", "markt", 1, face({ skin: SK.a, w: 0.14, h: 0.14, hair: "#c98a3a", cut: "wild", mouth: "grin", body: "#c8743a" })),
  K("elder", "Alte*r Dorfbewohner*in", "Volk und Handwerk", "markt", 1, face({ skin: SK.a, hair: "#e0dcd2", cut: "bun", body: "#5a5a6a" })),
  K("innkeeper", "Wirt*in", "Volk und Handwerk", "taverne", 1, face({ skin: SK.a, w: 0.17, hair: "#6b4020", cut: "short", mouth: "grin", body: "#e6dcc0" })),
  K("cook", "Koch/Köchin", "Volk und Handwerk", "kueche taverne", 1, face({ skin: SK.a, w: 0.16, hat: "chef", mouth: "grin", body: "#f2ecd9" })),
  K("blacksmith", "Schmied*in", "Volk und Handwerk", "schmiede", 1, armed(face({ skin: SK.c, w: 0.17, beard: "#2c2018", body: "#5a3a22" }), item("hammer"))),
  K("merchant", "Händler*in", "Volk und Handwerk", "markt laden", 1, face({ skin: SK.c, hat: "turban", cap: "#b58a3c", beard: "#2c2018" })),
  K("farmer", "Bäuer*in", "Volk und Handwerk", "hof", 1, face({ skin: SK.b, hat: "straw", body: "#6a7a8a" })),
  K("fisher", "Fischer*in", "Volk und Handwerk", "hafen", 1, face({ skin: SK.b, hat: "bandana", cap: "#3f6f8a", beard: "#9a948a" })),
  K("miner", "Bergarbeiter*in", "Volk und Handwerk", "mine", 1, face({ skin: SK.c, hat: "kettle", paint: "rgba(40,35,30,.4)", body: "#5a5248" })),
  K("minstrel", "Spielmann/Spielfrau", "Volk und Handwerk", "taverne markt", 1, face({ skin: SK.a, hat: "feather", cap: "#4f7a4a", mouth: "grin", body: "#a8403a" })),
  K("shopkeeper", "Krämer*in", "Volk und Handwerk", "laden markt", 1, face({ skin: SK.a, hair: "#a8552a", cut: "bun", body: "#4e6b45", extra: (c) => { Q(c, [-0.11, 0.24, 0.11, 0.24, 0.13, 0.38, -0.13, 0.38], "#efe6cf", 0.016); D(c, 0, 0.31, 0.03, GOLD, 0.01); } })),
  K("tailor", "Schneider*in", "Volk und Handwerk", "laden werkstatt", 1, face({ skin: SK.d, hair: "#201814", cut: "short", body: "#8a4a7a", extra: (c) => T(c, [-0.14, 0.22, -0.08, 0.34, 0, 0.33, 0.08, 0.34, 0.14, 0.22], 0.03, "#e8c84a") })),
  K("astronomer", "Sternkundige*r", "Volk und Handwerk", "stern turm", 1, face({ skin: SK.c, hat: "wizard", cap: "#26375e", hair: "#d8d4c8", cut: "long", body: "#26375e" })),
  K("bather", "Badegast", "Volk und Handwerk", "bad", 1, face({ skin: SK.b, hair: "#3a2a20", cut: "bun", body: SK.b, extra: (c) => { Q(c, [-0.24, 0.27, -0.13, 0.23, -0.06, 0.4, -0.24, 0.4], "#f3ead0", 0.018); for (const [x, y] of [[0.2, -0.16], [0.24, -0.02], [-0.22, -0.1]]) O(c, x, y, 0.022, 0.034, "#7fb7c4", 0.01); } })),
  K("bath-keeper", "Bademeister*in", "Volk und Handwerk", "bad", 1, face({ skin: SK.a, hair: "#4a3524", cut: "short", beard: "#4a3524", body: "#5b8a9a", extra: (c) => R(c, 0.08, 0.22, 0.14, 0.2, "#f3ead0", 0.018, 0.03) })),
  K("scholar", "Gelehrte*r", "Volk und Handwerk", "biblio stern", 1, face({ skin: SK.a, hair: "#9a948a", cut: "short", body: "#4a3a5a", extra: (c) => { for (const s of [-1, 1]) { circ(c, s * 0.065, -0.015, 0.045); ink(c, "rgba(220,240,245,.5)", 0.014); } line(c, [-0.02, -0.015, 0.02, -0.015], 0.014); } })),
  K("beggar", "Bettler*in", "Volk und Handwerk", "markt kanal", 1, face({ skin: SK.b, hair: "#6a6258", cut: "wild", beard: "#7a7268" })),
  K("prisoner", "Gefangene*r", "Volk und Handwerk", "kerker folter", 1, face({ skin: SK.a, hair: "#4a3a2a", cut: "wild", body: "#8f8d85", extra: (c) => line(c, [-0.2, 0.28, 0.2, 0.28, -0.23, 0.33, 0.23, 0.33], 0.02) })),
  K("healer", "Heiler*in", "Volk und Handwerk", "tempel laden", 1, face({ skin: SK.d, hat: "hood", cap: "#e6dcc0", body: "#e6dcc0" })),
  /* Adel und Hof */
  K("king", "König", "Adel und Hof", "thron", 1, face({ skin: SK.a, hat: "crown", beard: "#a89a8a", body: "#8a2f3a" })),
  K("queen", "Königin", "Adel und Hof", "thron", 1, face({ skin: SK.b, hat: "crown", hair: "#3a2018", cut: "long", body: "#5a3a7a" })),
  K("noble", "Adlige*r", "Adel und Hof", "ritter thron", 1, face({ skin: SK.a, hat: "feather", cap: "#35508a", hair: "#5a3a22", cut: "long", body: "#35508a" })),
  K("advisor", "Berater*in", "Adel und Hof", "thron", 1, face({ skin: SK.b, hair: "#2c2824", cut: "short", beard: "#2c2824", body: "#3a3a4a" })),
  K("servant", "Diener*in", "Adel und Hof", "ritter kueche bad", 1, face({ skin: SK.a, hair: "#6b4020", cut: "bun", body: "#2f2f36", extra: (c) => Q(c, [-0.07, 0.24, 0.07, 0.24, 0.05, 0.36, -0.05, 0.36], "#f6f2e6", 0.014) })),
  K("jester", "Hofnärr*in", "Adel und Hof", "thron ritter", 1, face({ skin: SK.a, mouth: "grin", extra: (c) => { for (const s of [-1, 1]) { Q(c, [0, -0.2, s * 0.13, -0.17, s * 0.3, -0.25, s * 0.16, -0.05, s * 0.14, -0.06, 0, -0.1], s > 0 ? RED : "#3f7a5a", 0.02); D(c, s * 0.3, -0.24, 0.035, GOLD, 0.012); } } })),
  /* Wachen und Militär */
  K("knight", "Ritter*in", "Wachen und Militär", "ritter", 1, armed(face({ skin: SK.b, hat: "great", cap: STEEL, body: "#8f969e" }), item("sword"))),
  K("soldier", "Soldat*in", "Wachen und Militär", "kaserne belagerung", 1, armed(face({ skin: SK.b, hat: "kettle", body: "#7a2a33" }), item("spear"))),
  K("archer", "Bogenschütz*in", "Wachen und Militär", "kaserne wald", 1, armed(face({ skin: SK.b, hat: "feather", cap: "#4f6a34", body: "#4f6a34" }), item("bow"))),
  K("captain", "Hauptfrau/Hauptmann", "Wachen und Militär", "kaserne", 1, face({ skin: SK.c, hat: "helm", beard: "#2c2018", extra: (c) => T(c, [0, -0.22, 0.08, -0.32, 0.2, -0.26], 0.05, RED) })),
  K("scout", "Späher*in", "Wachen und Militär", "wald belagerung", 1, face({ skin: SK.b, hat: "hood", cap: "#7a7a5a", hair: "#3a2a20", cut: "short" })),
  K("veteran", "Veteran*in", "Wachen und Militär", "kaserne taverne", 1, armed(face({ skin: SK.b, hair: "#9a948a", cut: "short", scar: true, brow: true, body: "#5b6067" }), item("sword"))),
  K("gladiator", "Gladiator*in", "Wachen und Militär", "", 1, armed(face({ skin: SK.c, hat: "helm", body: "#a8763e", brow: true }), item("spear"))),
  K("jailer", "Kerkermeister*in", "Wachen und Militär", "kerker folter", 1, face({ skin: SK.a, w: 0.18, hat: "hood", cap: "#2f2826", brow: true })),
  /* Banditen und Piraten */
  K("bandit-captain", "Banditenanführer*in", "Banditen und Piraten", "gilde wald", 1, armed(face({ skin: SK.b, hair: "#3a2a20", cut: "long", scar: true, brow: true, body: "#6d2a24" }), item("sword"))),
  K("thug", "Schläger*in", "Banditen und Piraten", "gilde taverne", 1, face({ skin: SK.a, w: 0.18, brow: true, scar: true, body: "#5a4a3a" })),
  K("spy", "Spion*in", "Banditen und Piraten", "gilde", 1, face({ skin: SK.b, hat: "feather", cap: "#3a3a42", hair: "#2c2824", cut: "short", body: "#3a3a42", extra: (c) => { Q(c, [-0.14, -0.06, 0.14, -0.06, 0.12, 0.03, 0.02, 0.01, -0.02, 0.01, -0.12, 0.03], "#1f1f25", 0.01); eyes(c, -0.02, 0.065, 0.018, "#f4efe0"); } })),
  K("assassin", "Assassin*in", "Banditen und Piraten", "gilde", 1, face({ skin: SK.b, hat: "hood", cap: "#1f1f25", eye: "#c44a4a", extra: (c) => Q(c, [-0.15, 0.02, 0.15, 0.02, 0.1, 0.18, 0, 0.21, -0.1, 0.18], "#3a1a1f", 0.014) })),
  K("pirate", "Pirat*in", "Banditen und Piraten", "see hafen", 1, face({ skin: SK.b, hat: "bandana", cap: RED, patch: true, mouth: "grin", body: "#e6dcc0" })),
  K("pirate-captain", "Piratenkapitän*in", "Banditen und Piraten", "see hafen", 1, face({ skin: SK.b, hat: "tricorn", cap: "#26262b", beard: "#2c2018", patch: true })),
  K("smuggler", "Schmuggler*in", "Banditen und Piraten", "hafen gilde kanal", 1, face({ skin: SK.c, hat: "bandana", cap: "#4a5a4a", hair: "#2c2018", cut: "short", body: "#5a5248" })),
  /* Kulte und Magie */
  K("cult-fanatic", "Kultfanatiker*in", "Kulte und Magie", "kult ritual", 1, face({ skin: SK.a, hat: "hood", cap: "#6a1f2a", eye: "#e8641f", glow: true })),
  K("priest", "Priester*in", "Kulte und Magie", "tempel kloster", 1, face({ skin: SK.a, hat: "mitre", body: "#f4ecd2" })),
  K("acolyte", "Akolyth*in", "Kulte und Magie", "tempel kloster", 1, face({ skin: SK.c, hair: "#2c2018", cut: "short", body: "#c9b88f" })),
  K("mage", "Erzmagier*in", "Kulte und Magie", "turm", 1, armed(face({ skin: SK.a, beard: "#f0ece0", hat: "wizard", cap: "#5a2f7a" }), item("staff"))),
  K("necromancer", "Nekromant*in", "Kulte und Magie", "nekro gruft", 1, armed(face({ skin: "#c9c6b4", hat: "hood", cap: "#232028", eye: "#8fe67a", glow: true }), item("staff"))),
  K("witch", "Hexe/Hexer", "Kulte und Magie", "hexe", 1, face({ skin: SK.a, hair: "#8a8a92", cut: "wild", hat: "wizard", cap: "#232028", mouth: "grin" })),
  K("druid-npc", "Archdruid*in", "Kulte und Magie", "druide", 1, face({ skin: SK.c, horns: "antler", beard: "#8f8a6a", hat: "flowers" })),
  K("alchemist", "Alchemist*in", "Kulte und Magie", "labor", 1, face({ skin: SK.a, hair: "#d8d4c6", cut: "wild", body: "#7a6a52", extra: (c) => { for (const s of [-1, 1]) D(c, s * 0.07, -0.02, 0.055, "#a8d68a", 0.02); } })),
  /* Orks und andere Völker */
  K("orc-chief", "Orkhäuptling", "Orks und andere Völker", "gebirge belagerung", 1, armed(face({ skin: "#6f8560", w: 0.18, hat: "horned", eye: "#c8382f", brow: true, mouth: "tusks" }), item("axe"))),
  K("orc-shaman", "Orkschaman*in", "Orks und andere Völker", "gebirge", 1, face({ skin: "#7f9570", w: 0.17, hair: "#e8e4da", cut: "wild", paint: "#b8352c", mouth: "tusks", body: "#7d5a32" })),
  K("drow", "Dunkelelf*in", "Orks und andere Völker", "unterreich", 1, face({ skin: "#5a5468", ears: "elf", hair: "#f0ece6", cut: "long", eye: "#d84a5a", body: "#2a2434" })),
  K("drow-priest", "Dunkelelfen-Priester*in", "Orks und andere Völker", "unterreich kult", 1, face({ skin: "#5a5468", ears: "elf", hair: "#f0ece6", cut: "long", eye: "#d84a5a", hat: "crown", body: "#5a2f5a" })),
  K("duergar", "Grauzwerg*in", "Orks und andere Völker", "unterreich mine", 1, face({ skin: "#9a98a2", w: 0.17, h: 0.16, hat: "helm", beard: "#d6d4ce" })),
  K("svirfneblin", "Tiefengnom*in", "Orks und andere Völker", "unterreich mine", 1, face({ skin: "#8a7f78", w: 0.16, h: 0.15, ears: "elf", eye: "#d8d4c6", body: "#5a5248" })),
  K("lizardfolk", "Echsenmensch", "Orks und andere Völker", "sumpf", 1, armed(drake("#6f8f4a", "#46602c", "crest", "#e6b84b", "#a8b85a"), item("spear"))),
  K("gnoll", "Gnoll", "Orks und andere Völker", "wueste nest", 1, beast({ col: "#a8824e", mane: "#6b4a26", muzzle: "long", ears: "round", eye: "#d84a2a", fangs: true, w: 0.15 })),
  K("gnoll-leader", "Gnoll-Anführer*in", "Orks und andere Völker", "wueste nest", 1, armed(beast({ col: "#8a6238", mane: "#3a2815", muzzle: "long", ears: "round", eye: "#f0c04a", fangs: true, w: 0.16 }), item("spear"))),
  K("catfolk", "Katzenmensch", "Orks und andere Völker", "wueste markt", 1, face({ skin: "#d09a52", ears: "cat", eye: "#8fc05a", stripes: "#7a4a1f", snout: "#f0e2c4", body: "#4a6a7a" })),
  K("ravenfolk", "Rabenmensch", "Orks und andere Völker", "gilde", 1, face({ skin: "#34343e", eye: "#e6b84b", mouth: "beak", hat: "hood", cap: "#5a5248" })),
  K("birdfolk", "Vogelmensch", "Orks und andere Völker", "gebirge", 1, armed(face({ skin: "#e6dcc8", eye: "#d98a2f", mouth: "beak", body: "#4f8fa8", hair: "#4f8fa8", cut: "mohawk" }), item("spear"))),
  K("serpentfolk", "Schlangenmensch", "Orks und andere Völker", "wueste kult gruft", 1, (c) => { O(c, 0, 0, 0.3, 0.27, "#5f7a3a", 0.022); O(c, 0, 0.02, 0.24, 0.24, "#a8b85a", 0.012); O(c, 0, 0, 0.14, 0.2, "#7f9a4a", 0.024); eyes(c, -0.04, 0.07, 0.03, "#f0c04a"); eyes(c, -0.04, 0.07, 0.011); line(c, [0, 0.14, 0, 0.26, 0, 0.26, -0.04, 0.31, 0, 0.26, 0.04, 0.31], 0.016, RED); }),
  K("fishfolk", "Fischmensch", "Orks und andere Völker", "see sumpf", 1, armed(face({ skin: "#5f8f8a", w: 0.17, ears: "fin", stripes: "#3a6a6a", eye: "#f0e07a", mouth: "teeth" }), item("spear"))),
  K("frogfolk", "Froschmensch", "Orks und andere Völker", "sumpf", 1, (c) => { for (const s of [-1, 1]) { D(c, s * 0.13, -0.15, 0.08, "#7f9a3a", 0.022); D(c, s * 0.13, -0.16, 0.045, "#f0d05a", 0.012); D(c, s * 0.13, -0.16, 0.018, INK, 0); } O(c, 0, 0.04, 0.25, 0.18, "#8fab45", 0.025); curve(c, [-0.19, 0.06, 0, 0.19, 0.19, 0.06], 0.025); eyes(c, -0.02, 0.03, 0.01); }),
  K("insectfolk", "Insektenmensch", "Orks und andere Völker", "wueste", 1, armed(face({ skin: "#9a8a3a", h: 0.2, eye: "#2a2a1a", mouth: "none", extra: (c) => { for (const s of [-1, 1]) { O(c, s * 0.1, -0.04, 0.05, 0.085, "#3a3a1f", 0.016, s * 0.4); T(c, [s * 0.05, -0.17, s * 0.13, -0.3, s * 0.22, -0.28], 0.014, "#6a5f2a"); T(c, [s * 0.05, 0.13, s * 0.11, 0.2, s * 0.02, 0.25], 0.03, "#7a6c2c"); } } }), item("spear"))),
  /* Goblinoide */
  K("goblin-warrior", "Goblin-Krieger*in", "Goblinoide", "hoehle wald", 1, armed(face({ skin: "#93ae52", w: 0.16, h: 0.15, ears: "big", eye: "#d9b23a", hat: "kettle", mouth: "grin" }), item("sword"))),
  K("goblin-archer", "Goblin-Bogenschütz*in", "Goblinoide", "hoehle wald", 1, armed(face({ skin: "#93ae52", w: 0.15, h: 0.15, ears: "big", eye: "#d9b23a", hat: "hood", cap: "#6a5a3a" }), item("bow"))),
  K("goblin-boss", "Goblin-Boss", "Goblinoide", "hoehle", 1, face({ skin: "#7f9a45", w: 0.18, h: 0.16, ears: "big", eye: "#e8641f", hat: "crown", brow: true, mouth: "fangs" })),
  K("goblin-shaman", "Goblin-Schaman*in", "Goblinoide", "hoehle kult", 1, armed(face({ skin: "#9ab85a", w: 0.15, h: 0.15, ears: "big", eye: "#8fe6ff", paint: "#f0ece0", hat: "feather", cap: "#7d5a32" }), item("staff"))),
  K("hobgoblin", "Hobgoblin", "Goblinoide", "kaserne belagerung", 1, face({ skin: "#c8703a", w: 0.16, ears: "elf", eye: "#f0d05a", hat: "helm", brow: true, mouth: "fangs", body: "#5b6067" })),
  K("hobgoblin-captain", "Hobgoblin-Hauptmann/-frau", "Goblinoide", "kaserne belagerung", 1, armed(face({ skin: "#b85f2f", w: 0.16, ears: "elf", eye: "#f0d05a", hat: "horned", brow: true, mouth: "fangs", body: "#7a2a33" }), item("sword"))),
  K("hobgoblin-mage", "Hobgoblin-Magier*in", "Goblinoide", "kaserne", 1, face({ skin: "#c8703a", w: 0.15, ears: "elf", eye: "#8fd0ff", glow: true, hat: "hood", cap: "#3a3a62" })),
  K("bugbear", "Grottenschrat", "Goblinoide", "hoehle wald", 1, face({ skin: "#a8703a", w: 0.19, h: 0.19, ears: "big", eye: "#f0d05a", hair: "#6b401f", cut: "wild", brow: true, mouth: "fangs" })),
  K("bugbear-chief", "Grottenschrat-Häuptling", "Goblinoide", "hoehle", 1, armed(face({ skin: "#8f5a2c", w: 0.19, h: 0.19, ears: "big", eye: "#e8641f", hair: "#4a2a14", cut: "wild", brow: true, mouth: "fangs", hat: "horned" }), item("hammer"))),
  K("worg-rider", "Goblin-Wolfsreiter*in", "Goblinoide", "wald belagerung", 2, (c) => { G.wolf(c); at(c, 0, -0.16, () => { c.scale(0.55, 0.55); G.goblin(c); }); }),
  /* Haus- und Reittiere */
  K("dog", "Hund", "Haus- und Reittiere", "hof markt", 1, beast({ col: "#a8764a", ears: "flop" })),
  K("mastiff", "Mastiff", "Haus- und Reittiere", "kaserne hof", 1, beast({ col: "#8a6a48", ears: "flop", muzzle: "broad", face: "#3f322a", w: 0.19 })),
  K("cat", "Katze", "Haus- und Reittiere", "taverne hexe", 1, beast({ col: "#d09a52", eye: "#8fc05a", stripes: "#8a5a24", w: 0.16, extra: (c) => line(c, [-0.08, 0.1, -0.24, 0.07, -0.08, 0.12, -0.24, 0.14, 0.08, 0.1, 0.24, 0.07, 0.08, 0.12, 0.24, 0.14], 0.01) })),
  K("horse", "Reitpferd", "Haus- und Reittiere", "hof", 2, horseLike("#a8703f", "#4a2c18")),
  K("warhorse", "Streitross", "Haus- und Reittiere", "kaserne ritter belagerung", 2, horseLike("#5a5a62", "#26262b", (c) => { Q(c, [-0.1, -0.15, 0.1, -0.15, 0.05, 0.1, -0.05, 0.1], "#8f969e", 0.018); D(c, 0, -0.06, 0.03, GOLD, 0.01); })),
  K("pony", "Pony", "Haus- und Reittiere", "hof", 1, horseLike("#c9a06a", "#f0e2c4")),
  K("mule", "Maultier", "Haus- und Reittiere", "hof gebirge mine", 1, beast({ col: "#7d7268", muzzle: "long", ears: "long", w: 0.13 })),
  K("camel", "Kamel", "Haus- und Reittiere", "wueste", 2, beast({ col: "#cfa86a", muzzle: "long", ears: "round", w: 0.13 })),
  K("cow", "Kuh", "Haus- und Reittiere", "hof", 2, beast({ col: "#efe8da", muzzle: "broad", ears: "flop", horns: "bull", face: "#e6b0a0", w: 0.16, extra: (c) => M(c, 0.07, -0.11, 0.06, 4, "#3a302a", 0) })),
  K("pig", "Schwein", "Haus- und Reittiere", "hof", 1, beast({ col: "#eab0a4", muzzle: "pig", face: "#d98a80", w: 0.19 })),
  K("goat", "Ziege", "Haus- und Reittiere", "hof gebirge", 1, beast({ col: "#e6e0d2", muzzle: "long", ears: "flop", horns: "goat", w: 0.12 })),
  K("sheep", "Schaf", "Haus- und Reittiere", "hof", 1, beast({ col: "#3a322c", mane: "#f4efe2", muzzle: "short", ears: "flop", w: 0.12, face: "#5a4f46", eye: "#f0e6c8" })),
  K("chicken", "Huhn", "Haus- und Reittiere", "hof", 1, (c) => { M(c, 0, 0.08, 0.2, 5, "#f4efe2", 0.024, 1, 0.14); Q(c, [-0.1, 0.24, 0.1, 0.24, 0, 0.35], "#e0d6c0", 0.018); D(c, 0, -0.12, 0.11, "#f8f4ea", 0.024); for (const x of [-0.045, 0, 0.045]) D(c, x, -0.22, 0.032, "#c8382f", 0.012); Q(c, [-0.035, -0.1, 0.035, -0.1, 0, -0.03], "#e0a03a", 0.014); eyes(c, -0.14, 0.05, 0.016); }),
  /* Wilde Tiere */
  K("dire-wolf", "Schreckenswolf", "Wilde Tiere", "wald eis", 2, (c) => { M(c, 0, -0.02, 0.32, 9, "#3f4046", 0.02, 1, 0.35); G.wolf(c); }),
  K("winter-wolf", "Winterwolf", "Wilde Tiere", "eis", 2, beast({ col: "#e6eff4", mane: "#b9d3e0", eye: "#5aa8e0", fangs: true, face: "#ffffff" })),
  K("bear-black", "Schwarzbär", "Wilde Tiere", "wald", 1, beast({ col: "#3a3430", ears: "round", muzzle: "broad", face: "#a8845a", w: 0.2 })),
  K("bear-brown", "Braunbär", "Wilde Tiere", "wald gebirge", 2, beast({ col: "#8a5f3a", ears: "round", muzzle: "broad", face: "#c9a070", w: 0.21 })),
  K("bear-polar", "Eisbär", "Wilde Tiere", "eis", 2, beast({ col: "#f2f2ea", ears: "round", muzzle: "broad", face: "#ffffff", w: 0.21 })),
  K("lion", "Löwe", "Wilde Tiere", "wueste", 2, beast({ col: "#d8aa62", mane: "#8a5226", ears: "round", muzzle: "broad", eye: "#8a6a2a" })),
  K("tiger", "Tiger", "Wilde Tiere", "druide", 2, beast({ col: "#dc8a38", ears: "round", muzzle: "broad", stripes: "#2c201a", eye: "#a8c05a", w: 0.2 })),
  K("panther", "Panther", "Wilde Tiere", "druide wald", 1, beast({ col: "#2f2d36", ears: "round", face: "#45424e", eye: "#a8e05a", w: 0.18 })),
  K("sabertooth", "Säbelzahntiger", "Wilde Tiere", "eis", 2, beast({ col: "#c9a06a", ears: "round", muzzle: "broad", fangs: true, stripes: "#7a5228", w: 0.2 })),
  K("boar", "Wildschwein", "Wilde Tiere", "wald", 1, beast({ col: "#6a4c36", mane: "#3f2c20", muzzle: "pig", face: "#a87f6a", tusks: true, w: 0.17 })),
  K("elk", "Hirsch", "Wilde Tiere", "wald druide", 2, beast({ col: "#9a6a42", muzzle: "long", horns: "antler", ears: "flop", w: 0.12 })),
  K("fox", "Fuchs", "Wilde Tiere", "wald", 1, beast({ col: "#d8742e", face: "#f8f0e2", w: 0.16 })),
  K("badger", "Dachs", "Wilde Tiere", "wald", 1, beast({ col: "#f0ece2", ears: "round", w: 0.15, extra: (c) => { for (const s of [-1, 1]) Q(c, [s * 0.04, -0.17, s * 0.11, -0.14, s * 0.1, 0.06, s * 0.04, 0.05], "#2c2824", 0); eyes(c, -0.04, 0.075, 0.016, "#f0ece2"); } })),
  K("rat", "Ratte", "Wilde Tiere", "kanal lager kerker", 1, beast({ col: "#857a72", ears: "round", face: "#d8b0a8", w: 0.13 })),
  K("giant-rat", "Riesenratte", "Wilde Tiere", "kanal gruft", 1, beast({ col: "#5f554e", ears: "round", face: "#c99a92", eye: "#d84a2a", fangs: true, w: 0.15 })),
  K("hyena", "Hyäne", "Wilde Tiere", "wueste", 1, beast({ col: "#b8985f", ears: "round", mane: "#7d6238", fangs: true, w: 0.15 })),
  K("ape", "Affe", "Wilde Tiere", "druide", 1, face({ skin: "#c9a07a", w: 0.15, hair: "#3f3028", cut: "wild", ears: "round", snout: "#b58a66" })),
  K("elephant", "Elefant", "Wilde Tiere", "wueste belagerung", 3, (c) => { for (const s of [-1, 1]) O(c, s * 0.21, -0.03, 0.12, 0.19, "#8f8d90", 0.024, s * -0.15); O(c, 0, -0.06, 0.15, 0.17, "#a3a1a4", 0.024); T(c, [0, 0.05, 0.02, 0.2, 0.06, 0.32], 0.07, "#a3a1a4"); for (const s of [-1, 1]) T(c, [s * 0.08, 0.08, s * 0.14, 0.2, s * 0.1, 0.27], 0.035, BONE); eyes(c, -0.07, 0.085, 0.018); }),
  K("mammoth", "Mammut", "Wilde Tiere", "eis", 4, (c) => { for (const s of [-1, 1]) O(c, s * 0.2, -0.04, 0.1, 0.15, "#5a3a24", 0.024); M(c, 0, -0.08, 0.19, 7, "#7a5234", 0.024, 1.05, 0.2); T(c, [0, 0.05, 0.01, 0.2, 0.03, 0.32], 0.075, "#7a5234"); for (const s of [-1, 1]) T(c, [s * 0.08, 0.08, s * 0.28, 0.22, s * 0.16, 0.33], 0.045, BONE); eyes(c, -0.06, 0.08, 0.018); }),
  K("rhino", "Nashorn", "Wilde Tiere", "wueste", 2, beast({ col: "#98948e", muzzle: "long", ears: "round", face: "#aaa69f", w: 0.16, extra: (c) => { Q(c, [-0.05, 0.16, 0.05, 0.16, 0, -0.04], BONE, 0.018); } })),
  /* Vögel und Fledermäuse */
  K("eagle", "Adler", "Vögel und Fledermäuse", "gebirge", 1, bird("#6a4a2c", "#f4efe2")),
  K("giant-eagle", "Riesenadler", "Vögel und Fledermäuse", "gebirge", 2, bird("#a8763a", "#f4e6c0")),
  K("owl", "Eule", "Vögel und Fledermäuse", "wald turm", 1, (c) => { O(c, 0, 0.06, 0.2, 0.24, "#a8845a", 0.025); for (const s of [-1, 1]) { Q(c, [s * 0.06, -0.15, s * 0.17, -0.29, s * 0.2, -0.05], "#a8845a", 0.02); D(c, s * 0.085, -0.05, 0.085, "#ecdcb8", 0.018); D(c, s * 0.085, -0.05, 0.05, "#e8a03a", 0.012); D(c, s * 0.085, -0.05, 0.025, INK, 0); } Q(c, [-0.025, 0, 0.025, 0, 0, 0.07], "#5a4a3a", 0.01); }),
  K("raven", "Rabe", "Vögel und Fledermäuse", "hexe friedhof schatten", 1, bird("#2f2f3a", "#3a3a46", "#5a5a62")),
  K("hawk", "Falke", "Vögel und Fledermäuse", "ritter gebirge", 1, bird("#8f6a44", "#7a5634")),
  K("vulture", "Geier", "Vögel und Fledermäuse", "wueste", 1, bird("#4a3c34", "#d89a8a", "#c9b88f")),
  K("bat", "Fledermaus", "Vögel und Fledermäuse", "hoehle gruft", 1, bat("#5a4a52")),
  K("giant-bat", "Riesenfledermaus", "Vögel und Fledermäuse", "hoehle", 2, bat("#6a4038")),
  K("roc", "Roch", "Vögel und Fledermäuse", "gebirge wueste", 4, bird("#9a5a2c", "#e0b25a", "#3a3a3a")),
  /* Reptilien und Amphibien */
  K("snake-poison", "Giftschlange", "Reptilien und Amphibien", "sumpf wueste", 1, serpent("#6f8f3a", "#c9d68a")),
  K("snake-constrictor", "Würgeschlange", "Reptilien und Amphibien", "sumpf druide", 2, serpent("#8a6a3a", "#3f2f1a")),
  K("cobra", "Kobra", "Reptilien und Amphibien", "wueste", 1, serpent("#a8743a", "#e8c98a", true)),
  K("crocodile", "Krokodil", "Reptilien und Amphibien", "sumpf", 2, lizard("#5f7344", "#3f5030")),
  K("crocodile-giant", "Riesenkrokodil", "Reptilien und Amphibien", "sumpf", 3, lizard("#4b5c36", "#a8a05a")),
  K("lizard-giant", "Riesenechse", "Reptilien und Amphibien", "hoehle wueste unterreich", 2, lizard("#b5713a", "#7a3f1a")),
  K("frog-giant", "Riesenfrosch", "Reptilien und Amphibien", "sumpf", 1, (c) => { for (const s of [-1, 1]) { O(c, s * 0.19, 0.16, 0.09, 0.13, "#5f8a3a", 0.022, s * 0.6); D(c, s * 0.12, -0.2, 0.07, "#8fb04a", 0.02); D(c, s * 0.12, -0.21, 0.035, INK, 0); } O(c, 0, 0.02, 0.18, 0.23, "#7a9f42", 0.025); for (const [x, y] of [[-0.06, 0.02], [0.07, 0.1], [0, -0.07]]) D(c, x, y, 0.032, "#4f7030", 0); }),
  K("toad-giant", "Riesenkröte", "Reptilien und Amphibien", "sumpf hexe", 2, (c) => { for (const s of [-1, 1]) { D(c, s * 0.14, -0.16, 0.085, "#8a7248", 0.022); D(c, s * 0.14, -0.17, 0.045, "#e8a03a", 0.012); D(c, s * 0.14, -0.17, 0.018, INK, 0); } O(c, 0, 0.05, 0.28, 0.21, "#9a8050", 0.025); curve(c, [-0.2, 0.08, 0, 0.21, 0.2, 0.08], 0.024); spread(8, 0.17, 3, (x, y) => D(c, x, y - 0.03, 0.022, "#5f4c2a", 0)); }),
  K("turtle-giant", "Riesenschildkröte", "Reptilien und Amphibien", "see hafen", 3, (c) => { for (const [x, y] of [[-0.24, -0.16], [0.24, -0.16], [-0.22, 0.2], [0.22, 0.2]]) D(c, x, y, 0.08, "#8f9a5a", 0.022); D(c, 0, -0.27, 0.08, "#8f9a5a", 0.022); eyes(c, -0.29, 0.03, 0.012); O(c, 0, 0.02, 0.23, 0.25, "#7a5f34", 0.025); turn(c, 6, () => line(c, [0.1, 0, 0.23, 0], 0.016), 0.52); c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(Math.cos(i * 1.047 + 0.52) * 0.1, 0.02 + Math.sin(i * 1.047 + 0.52) * 0.1); c.closePath(); ink(c, "#a88a50", 0.016); }),
  /* Wassertiere */
  K("quipper", "Raubfisch", "Wassertiere", "see sumpf", 1, fish("#5f8f8a", "#d8743a", true)),
  K("shark-reef", "Riffhai", "Wassertiere", "see", 1, fish("#8f9aa2", "#e6ebee", true)),
  K("shark-hunter", "Jagdhai", "Wassertiere", "see", 2, fish("#6a7882", "#d8dfe3", true)),
  K("shark-giant", "Riesenhai", "Wassertiere", "see", 3, fish("#4f5c66", "#c3ccd2", true)),
  K("dolphin", "Delfin", "Wassertiere", "see", 1, fish("#7fa0b8", "#e6eff4")),
  K("whale", "Schwertwal", "Wassertiere", "see eis", 3, fish("#2c3038", "#f4f4f0")),
  K("octopus", "Oktopus", "Wassertiere", "see", 1, octopus("#c8604a", "#f6e6b0")),
  K("octopus-giant", "Riesenoktopus", "Wassertiere", "see", 2, octopus("#9a3a42", "#f0c04a")),
  K("crab-giant", "Riesenkrabbe", "Wassertiere", "see hafen", 1, crab("#d0603a")),
  K("seahorse", "Riesenseepferd", "Wassertiere", "see", 2, (c) => { T(c, [0.02, -0.18, 0.2, 0, 0.04, 0.12, -0.1, 0.22, 0.02, 0.29, 0.12, 0.27, 0.07, 0.2], 0.1, "#d9a24a"); S(c, [-0.04, -0.2, -0.24, -0.15], 0.05, "#d9a24a"); D(c, 0, -0.21, 0.09, "#d9a24a", 0.022); D(c, -0.02, -0.22, 0.018, INK, 0); Q(c, [0.04, -0.28, 0.15, -0.3, 0.1, -0.18], "#b8702a", 0.016); Q(c, [0.14, -0.06, 0.26, -0.1, 0.24, 0.05, 0.13, 0.05], "#f0cf8a", 0.016); }),
  /* Insekten und Spinnen */
  K("spider-small", "Kleine Spinne", "Insekten und Spinnen", "hoehle nest", 1, G.spider),
  K("spider-phase", "Phasenspinne", "Insekten und Spinnen", "schatten feen nest", 2, (c) => { halo(c, 0.34, "#7f9fff", 0.55); c.globalAlpha = 0.8; const l: number[] = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = -0.12 + i * 0.08, e = -0.27 + i * 0.18; l.push(0, y, s * 0.18, (y + e) / 2 - 0.04, s * 0.18, (y + e) / 2 - 0.04, s * 0.29, e); } S(c, l, 0.02, "#5a6ac8"); O(c, 0, 0.1, 0.13, 0.16, "#6a7ae0", 0.02); D(c, 0, -0.11, 0.09, "#6a7ae0", 0.02); eyes(c, -0.14, 0.035, 0.018, "#ffffff"); }),
  K("scorpion", "Riesenskorpion", "Insekten und Spinnen", "wueste", 2, scorpion("#8a4a26")),
  K("centipede", "Riesentausendfüßler", "Insekten und Spinnen", "hoehle kanal", 1, centipede("#a8622f")),
  K("beetle-fire", "Feuerkäfer", "Insekten und Spinnen", "mine hoehle", 1, (c) => { bug("#5a2a1f", null, 3, false, true)(c); for (const [x, y] of [[-0.05, 0.1], [0.05, 0.1]]) at(c, x, y, () => { halo(c, 0.1, "#ffb040", 0.9); D(c, 0, 0, 0.03, "#ffe08a", 0); }); }),
  K("beetle-giant", "Riesenkäfer", "Insekten und Spinnen", "wald hoehle", 2, bug("#2f4a4a", null, 3, false, true)),
  K("wasp-giant", "Riesenwespe", "Insekten und Spinnen", "nest wald", 1, bug("#e0b030", "rgba(215,232,240,.75)", 3, true)),
  K("ant-giant", "Riesenameise", "Insekten und Spinnen", "nest wueste", 2, bug("#7a2f22", null, 3, false, true)),
  K("tick-giant", "Blutsauger", "Insekten und Spinnen", "sumpf hoehle", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.04, -0.05, s * 0.3, -0.2, s * 0.28, 0.06, s * 0.05, 0.08], "#c98a6a", 0.02); O(c, 0, 0.08, 0.1, 0.16, "#a8403a", 0.022); D(c, 0, -0.1, 0.08, "#8a4a3a", 0.02); Q(c, [-0.018, -0.15, 0.018, -0.15, 0, -0.34], "#3a2a24", 0.01); eyes(c, -0.11, 0.035, 0.018, "#f0d05a"); }),
  K("mantis", "Riesengottesanbeterin", "Insekten und Spinnen", "druide feen", 2, (c) => { line(c, [-0.03, 0.05, -0.2, 0.2, 0.03, 0.05, 0.2, 0.2, -0.03, 0, -0.22, 0.06, 0.03, 0, 0.22, 0.06], 0.025); O(c, 0, 0.14, 0.07, 0.19, "#7fa83e", 0.022); S(c, [0, 0, 0, -0.14], 0.05, "#8fb84a"); for (const s of [-1, 1]) { S(c, [s * 0.03, -0.08, s * 0.2, -0.06, s * 0.2, -0.06, s * 0.11, -0.29], 0.04, "#8fb84a"); } Q(c, [-0.09, -0.24, 0.09, -0.24, 0, -0.12], "#9fc85a", 0.02); eyes(c, -0.22, 0.07, 0.03, "#3a4a1a"); }),
  /* Dinosaurier */
  K("raptor", "Jagdsaurier", "Dinosaurier", "druide", 1, drake("#8a9a4a", "#5a6a2a", "crest", "#f0c04a", "#c8703a")),
  K("trex", "Tyrannosaurus", "Dinosaurier", "druide", 3, (c) => { Q(c, [-0.17, -0.2, 0.17, -0.2, 0.22, 0, 0.15, 0.26, -0.15, 0.26, -0.22, 0], "#8a5f3a", 0.025); line(c, [-0.19, 0.08, 0.19, 0.08], 0.022); for (let i = 0; i < 6; i++) Q(c, [-0.17 + i * 0.058, 0.08, -0.12 + i * 0.058, 0.08, -0.145 + i * 0.058, 0.15], BONE, 0.008); eyes(c, -0.08, 0.12, 0.034, "#f0c04a"); eyes(c, -0.08, 0.12, 0.013); eyes(c, 0.21, 0.05, 0.015); line(c, [-0.2, -0.13, -0.06, -0.12, 0.2, -0.13, 0.06, -0.12], 0.035); }),
  K("triceratops", "Triceratops", "Dinosaurier", "druide", 3, (c) => { turn(c, 11, () => Q(c, [0.25, -0.05, 0.34, 0, 0.25, 0.05], "#c9b88f", 0.012)); D(c, 0, -0.04, 0.27, "#8f8a5a", 0.025); D(c, 0, -0.04, 0.2, "#a8703f", 0.014); Q(c, [-0.12, -0.06, 0.12, -0.06, 0.1, 0.12, 0, 0.29, -0.1, 0.12], "#a39d68", 0.024); for (const s of [-1, 1]) Q(c, [s * 0.05, -0.02, s * 0.11, -0.05, s * 0.15, -0.28], BONE, 0.016); Q(c, [-0.03, 0.16, 0.03, 0.16, 0, 0.05], BONE, 0.014); eyes(c, 0.05, 0.085, 0.018); }),
  K("pteranodon", "Flugsaurier", "Dinosaurier", "gebirge", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.03, -0.06, s * 0.34, -0.12, s * 0.2, 0.06, s * 0.05, 0.14], "#b58a5a", 0.022); O(c, 0, 0.04, 0.055, 0.13, "#9a6f42", 0.02); Q(c, [-0.04, -0.12, 0.04, -0.12, 0, -0.34], "#d8a86a", 0.016); Q(c, [-0.03, -0.1, 0.03, -0.1, 0.02, 0.06], RED, 0.014); eyes(c, -0.14, 0.03, 0.012); }),
  K("plesiosaurus", "Plesiosaurus", "Dinosaurier", "see", 2, (c) => { for (const [x, y, a] of [[-0.18, 0.02, 0.5], [0.18, 0.02, -0.5], [-0.15, 0.22, 0.9], [0.15, 0.22, -0.9]]) O(c, x, y, 0.13, 0.05, "#5a8a8a", 0.02, a); O(c, 0, 0.12, 0.13, 0.19, "#6a9c9a", 0.024); T(c, [0, -0.03, -0.12, -0.16, 0.02, -0.25], 0.06, "#6a9c9a"); O(c, 0.05, -0.27, 0.08, 0.05, "#6a9c9a", 0.02, 0.3); D(c, 0.07, -0.28, 0.012, INK, 0); }),
  /* Untote */
  K("skeleton-warrior", "Skelettkrieger", "Untote", "gruft nekro", 1, armed(skel((c) => { c.beginPath(); c.ellipse(0, -0.07, 0.225, 0.2, 0, 3.14, 6.283); c.closePath(); ink(c, "#8f7a5a", 0.022); }), item("sword"))),
  K("skeleton-archer", "Skelettschütze", "Untote", "gruft nekro", 1, armed(G.skull, item("bow"))),
  K("skeleton-mage", "Skelettmagier", "Untote", "gruft nekro turm", 1, armed(skel((c) => { Q(c, [-0.19, -0.13, 0.05, -0.36, 0.19, -0.13], "#4a3a6a", 0.02); for (const s of [-1, 1]) at(c, s * 0.08, -0.03, () => halo(c, 0.06, "#8fd0ff", 1)); }), item("staff"))),
  K("minotaur-skeleton", "Minotaurus-Skelett", "Untote", "gruft", 2, (c) => { for (const s of [-1, 1]) T(c, [s * 0.14, -0.14, s * 0.34, -0.1, s * 0.28, -0.3], 0.055, "#c9b88f"); Q(c, [-0.17, -0.17, 0.17, -0.17, 0.14, 0.05, 0.08, 0.28, -0.08, 0.28, -0.14, 0.05], BONE, 0.025); eyes(c, -0.04, 0.085, 0.05); eyes(c, 0.19, 0.035, 0.022); }),
  K("zombie-hulk", "Oger-Zombie", "Untote", "nekro friedhof", 2, (c) => { M(c, 0, 0.02, 0.28, 11, "#8a9a7a", 0.025, 1, 0.1); eyes(c, -0.04, 0.1, 0.045, "#efe9cf"); eyes(c, -0.04, 0.1, 0.014); R(c, -0.14, 0.1, 0.28, 0.08, "#4b2323", 0.015); for (let i = 0; i < 5; i++) line(c, [-0.1 + i * 0.05, 0.1, -0.1 + i * 0.05, 0.13], 0.02, BONE); line(c, [0.08, -0.22, 0.2, -0.1, 0.1, -0.12, 0.2, -0.2], 0.02, "#6a2a24"); }),
  K("ghoul", "Ghul", "Untote", "friedhof gruft nekro", 1, face({ skin: "#b0b598", w: 0.15, h: 0.19, ears: "elf", eye: "#e8641f", mouth: "teeth", brow: true })),
  K("ghast", "Gruftghul", "Untote", "gruft nekro", 1, face({ skin: "#8a9486", w: 0.16, h: 0.19, ears: "elf", eye: "#c8e05a", glow: true, mouth: "teeth", horns: "small" })),
  K("ghost", "Gespenst", "Untote", "friedhof gruft", 1, ghost("#dbe9ee", "#2a3a44")),
  K("specter", "Totenalb", "Untote", "gruft schatten", 1, ghost("#9ac0b0", "#1a2a24")),
  K("banshee", "Todesfee", "Untote", "friedhof wald schatten", 1, ghost("#c8d8f0", "#26304a", (c) => { for (const s of [-1, 1]) T(c, [s * 0.1, -0.24, s * 0.28, -0.1, s * 0.22, 0.2], 0.035, "#f0f4ff"); O(c, 0, 0.07, 0.045, 0.085, "#26304a", 0); })),
  K("shadow", "Schatten", "Untote", "schatten gruft", 1, (c) => { M(c, 0, 0.04, 0.3, 6, "rgba(30,24,40,.9)", 0, 1, 0.4); M(c, 0, -0.06, 0.16, 7, "#1a1424", 0); eyes(c, -0.07, 0.06, 0.026, "#c8b8ff"); }),
  K("wraith", "Schreckgespenst", "Untote", "schatten gruft nekro", 1, face({ skin: "#14101c", hat: "hood", cap: "#3a3446", eye: "#e8503a", glow: true, mouth: "none" })),
  K("wight", "Grabwicht", "Untote", "gruft", 1, armed(face({ skin: "#a9b0a8", hair: "#dfe3df", cut: "long", eye: "#8fd8ff", glow: true, hat: "helm", body: "#5b6067" }), item("sword"))),
  K("mummy", "Mumie", "Untote", "gruft wueste", 1, (c) => { O(c, 0, 0, 0.19, 0.25, "#d8c89a", 0.025); for (let i = 0; i < 8; i++) curve(c, [-0.18, -0.19 + i * 0.056, 0, -0.16 + i * 0.056 + (i % 2) * 0.05, 0.18, -0.2 + i * 0.056], 0.014, "#8e7a4a"); R(c, -0.14, -0.065, 0.28, 0.075, "#2a2018", 0.012, 0.03); eyes(c, -0.03, 0.065, 0.024, "#f0a03a"); }),
  K("mummy-lord", "Mumienfürst*in", "Untote", "gruft wueste", 1, (c) => { Q(c, [-0.2, -0.22, 0.2, -0.22, 0.3, 0.22, -0.3, 0.22], GOLD, 0.022); line(c, [-0.24, -0.1, 0.24, -0.1, -0.26, 0, 0.26, 0, -0.28, 0.1, 0.28, 0.1], 0.035, "#35508a"); O(c, 0, 0, 0.15, 0.2, "#cbb98a", 0.022); R(c, -0.12, -0.06, 0.24, 0.07, "#2a2018", 0.01, 0.03); eyes(c, -0.025, 0.06, 0.024, "#8fe67a"); S(c, [0, 0.17, 0, 0.3], 0.045, GOLD); D(c, 0, -0.24, 0.045, "#58ab62", 0.014); }),
  K("vampire", "Vampir*in", "Untote", "ritter gruft schatten", 1, face({ skin: "#e6e0da", ears: "elf", hair: "#1f1a1f", cut: "short", eye: "#c8202a", mouth: "fangs", body: "#6a1420" })),
  K("vampire-spawn", "Vampirbrut", "Untote", "gruft schatten", 1, face({ skin: "#c9c6ba", ears: "elf", hair: "#3a3436", cut: "wild", eye: "#c8202a", mouth: "fangs" })),
  K("lich", "Lich", "Untote", "nekro turm gruft", 1, skel((c) => { Q(c, [-0.2, -0.13, -0.22, -0.32, -0.1, -0.22, 0, -0.35, 0.1, -0.22, 0.22, -0.32, 0.2, -0.13], GOLD, 0.02); for (const s of [-1, 1]) at(c, s * 0.08, -0.03, () => { halo(c, 0.08, "#8fe67a", 1); D(c, 0, 0, 0.018, "#f0ffe0", 0); }); })),
  K("death-knight", "Todesritter", "Untote", "gruft nekro thron", 1, armed(face({ skin: BONE, hat: "great", cap: "#34343e", extra: (c) => { for (const s of [-1, 1]) { at(c, s * 0.07, -0.02, () => halo(c, 0.06, "#ff7a2a", 1)); Q(c, [s * 0.13, -0.14, s * 0.28, -0.3, s * 0.17, -0.06], "#34343e", 0.02); } } }), item("sword"))),
  K("crawling-hand", "Kriechende Hand", "Untote", "nekro hexe", 1, (c) => { S(c, [-0.1, 0.02, -0.19, -0.18, -0.03, 0, -0.07, -0.27, 0.05, 0, 0.05, -0.28, 0.12, 0.03, 0.17, -0.22, -0.12, 0.1, -0.27, 0.04], 0.065, "#a3ab90"); O(c, 0, 0.1, 0.16, 0.14, "#a3ab90", 0.024); R(c, -0.08, 0.2, 0.16, 0.12, "#6a2a24", 0.018); D(c, 0, 0.3, 0.035, BONE, 0.012); }),
  K("burning-skull", "Brennender Schädel", "Untote", "turm gruft nekro", 1, (c) => { star(c, 0.35, 11, 0.72); ink(c, "#58c07a", 0.014); star(c, 0.28, 9, 0.8); ink(c, "#c8f09a", 0); G.skull(c); }),
  /* Drachen und Kobolde */
  K("kobold", "Kobold", "Drachen und Kobolde", "hoehle mine hort", 1, armed(drake("#b5563a", "#7a3020", "back", "#f0d05a"), item("spear"))),
  K("kobold-sorcerer", "Kobold-Zauber*in", "Drachen und Kobolde", "hort hoehle", 1, armed(drake("#8a4a7a", "#5a2a50", "curl", "#8fe6ff"), item("staff"))),
  K("kobold-winged", "Geflügelter Kobold", "Drachen und Kobolde", "hort hoehle", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.1, -0.02, s * 0.34, -0.22, s * 0.33, 0.16, s * 0.22, 0.06, s * 0.14, 0.18], "#7a3020", 0.02); drake("#c8683f", "#7a3020", "back")(c); }),
  ...([["black", "Schwarzer Drache", "#34323a", "#14121a", "nose", "sumpf", "#c8e05a"], ["blue", "Blauer Drache", "#3a66a8", "#1f3d6c", "nose", "wueste", "#f0e07a"], ["green", "Grüner Drache", "#4b7f3f", "#2a4f24", "crest", "wald", "#f0d05a"], ["red", "Roter Drache", "#b0332a", "#6d1a1a", "back", "gebirge hoelle", "#f0c04a"], ["white", "Weißer Drache", "#e6edf2", "#9ab4c4", "frill", "eis", "#5aa8e0"], ["brass", "Messingdrache", "#c9a04a", "#8a6420", "crest", "wueste", "#ffffff"], ["bronze", "Bronzedrache", "#9a6a34", "#3f7a6a", "frill", "see", "#8fe6c8"], ["copper", "Kupferdrache", "#c8743f", "#7a3a1a", "curl", "gebirge", "#8fe6ff"], ["gold", "Golddrache", "#e0b23a", "#9a6a14", "frill", "tempel", "#ffffff"], ["silver", "Silberdrache", "#c3cdd6", "#7a8a98", "frill", "gebirge eis", "#8fc4ff"]] as const).map(([id, n, a, b, horn, t, eye]) => K("dragon-" + id, n, "Drachen und Kobolde", "hort " + t, 3, drake(a, b, horn, eye))),
  K("dragon-wyrmling", "Drachenwelpe", "Drachen und Kobolde", "hort nest", 1, drake("#c8503a", "#7a2a1f", "back")),
  K("dragon-undead", "Untoter Drache", "Drachen und Kobolde", "nekro hort", 4, (c) => { drake(BONE, "#8e8260", "back", "#8fe6ff", "#c9b88f")(c); eyes(c, -0.03, 0.095, 0.045, "#1a1a24"); for (const s of [-1, 1]) at(c, s * 0.095, -0.03, () => { halo(c, 0.06, "#8fe6ff", 1); }); }),
  K("wyvern", "Wyvern", "Drachen und Kobolde", "gebirge", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.04, -0.1, s * 0.34, -0.2, s * 0.3, 0.08, s * 0.2, 0, s * 0.12, 0.1, s * 0.05, 0.06], "#6a4a3a", 0.022); T(c, [0, 0.1, 0.1, 0.24, -0.1, 0.3], 0.05, "#8a5f42"); Q(c, [-0.1, 0.26, -0.18, 0.33, -0.08, 0.34], RED, 0.012); O(c, 0, 0.02, 0.075, 0.15, "#8a5f42", 0.022); Q(c, [-0.06, -0.1, 0.06, -0.1, 0.05, -0.27, -0.05, -0.27], "#8a5f42", 0.02); eyes(c, -0.17, 0.04, 0.018, "#f0c04a"); }),
  K("pseudodragon", "Zwergdrache", "Drachen und Kobolde", "turm wald", 1, drake("#a84a4a", "#6a2424", "crest", "#8fe67a", "#e6b0a0")),
  /* Unholde */
  K("imp", "Imp", "Unholde", "hoelle turm", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.08, 0, s * 0.33, -0.18, s * 0.3, 0.14, s * 0.2, 0.06, s * 0.12, 0.16], "#6a1f1f", 0.02); face({ skin: "#c8483a", w: 0.13, h: 0.14, ears: "elf", horns: "small", eye: "#f0d05a", mouth: "grin" })(c); }),
  K("quasit", "Quasit", "Unholde", "hoelle hexe", 1, face({ skin: "#6f9a4a", w: 0.14, h: 0.15, ears: "big", horns: "up", horn: "#3a4a24", eye: "#e8503a", mouth: "teeth" })),
  K("lemure", "Lemure", "Unholde", "hoelle", 1, (c) => { M(c, 0, 0.06, 0.28, 6, "#d8a08a", 0.025, 0.95, 0.25); eyes(c, -0.05, 0.08, 0.035, "#4b1a1c"); O(c, 0.02, 0.08, 0.08, 0.05, "#4b1a1c", 0.012); T(c, [-0.2, 0.1, -0.26, 0.22, -0.2, 0.3], 0.05, "#d8a08a"); }),
  K("devil-bearded", "Bartteufel", "Unholde", "hoelle", 1, face({ skin: "#8a3a3a", horns: "up", horn: "#2a1a1a", ears: "elf", eye: "#f0c04a", beard: "#3f5a2a", brow: true })),
  K("devil-horned", "Hornteufel", "Unholde", "hoelle", 2, face({ skin: "#a8352c", w: 0.17, horns: "side", horn: "#2a1a1a", eye: "#f0c04a", glow: true, mouth: "fangs", brow: true })),
  K("devil-bone", "Knochenteufel", "Unholde", "hoelle", 2, skel((c) => { for (const s of [-1, 1]) T(c, [s * 0.15, -0.16, s * 0.34, -0.2, s * 0.26, -0.33], 0.045, "#c9b88f"); eyes(c, -0.03, 0.08, 0.022, "#e8503a"); })),
  K("devil-chain", "Kettenteufel", "Unholde", "hoelle folter", 1, face({ skin: "#8f8a86", eye: "#e8503a", mouth: "fangs", extra: (c) => { for (let i = 0; i < 9; i++) { const a = i * 0.698; O(c, Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0.06, 0.03, null, 0.04, a + 1.57); O(c, Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0.06, 0.03, null, 0); c.strokeStyle = "#a8afb5"; c.lineWidth = 0.018; c.stroke(); } } })),
  K("devil-ice", "Eisteufel", "Unholde", "hoelle eis", 2, face({ skin: "#9ac8dc", w: 0.16, horns: "up", horn: "#e6f4fa", eye: "#2a5a9a", mouth: "teeth", ears: "fin", stripes: "#5a98b8" })),
  K("devil-pit", "Höllenschlund-Teufel", "Unholde", "hoelle", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.08, -0.02, s * 0.35, -0.26, s * 0.35, 0.2, s * 0.22, 0.1, s * 0.14, 0.24], "#4a1214", 0.022); face({ skin: "#8d1f1a", w: 0.17, horns: "up", horn: "#1f1414", eye: "#ffd04a", glow: true, mouth: "teeth", brow: true })(c); }),
  K("erinyes", "Erinnye", "Unholde", "hoelle thron", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.06, -0.02, s * 0.25, -0.28, s * 0.35, -0.05, s * 0.28, 0.14, s * 0.14, 0.18], "#2f2a34", 0.022); face({ skin: "#d8a890", hair: "#5a1a1f", cut: "long", horns: "small", eye: "#e8503a", w: 0.13 })(c); }),
  K("succubus", "Sukkubus/Inkubus", "Unholde", "hoelle schlaf", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.06, 0, s * 0.34, -0.18, s * 0.3, 0.14, s * 0.18, 0.08, s * 0.1, 0.18], "#7a3a5a", 0.02); face({ skin: "#e0a8a0", hair: "#3a1420", cut: "long", horns: "curl", horn: "#4a2a3a", eye: "#d84a8a", w: 0.13 })(c); }),
  K("dretch", "Dretch", "Unholde", "hoelle", 1, face({ skin: "#a8a06a", w: 0.2, h: 0.18, ears: "elf", eye: "#d84a2a", mouth: "teeth" })),
  K("vrock", "Vrock", "Unholde", "hoelle", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.06, 0, s * 0.33, -0.2, s * 0.32, 0.16, s * 0.18, 0.1, s * 0.1, 0.22], "#5a4a44", 0.022); face({ skin: "#9a8a80", eye: "#e8503a", mouth: "beak", hair: "#3a2f2c", cut: "mohawk", w: 0.13 })(c); }),
  K("hezrou", "Hezrou", "Unholde", "hoelle sumpf", 2, (c) => { for (const s of [-1, 1]) { D(c, s * 0.14, -0.16, 0.075, "#6a7a3a", 0.022); D(c, s * 0.14, -0.17, 0.035, "#e8503a", 0.012); } O(c, 0, 0.04, 0.27, 0.2, "#7f8f45", 0.025); R(c, -0.19, 0.03, 0.38, 0.11, "#3a1214", 0.018, 0.05); for (let i = 0; i < 7; i++) Q(c, [-0.17 + i * 0.05, 0.035, -0.13 + i * 0.05, 0.035, -0.15 + i * 0.05, 0.09], BONE, 0.006); for (let i = 0; i < 5; i++) Q(c, [-0.06 + i * 0.03, -0.14, -0.03 + i * 0.03, -0.14, -0.045 + i * 0.03, -0.25], "#4f5c28", 0.01); }),
  K("glabrezu", "Glabrezu", "Unholde", "hoelle", 2, beast({ col: "#8a3a4a", ears: "up", horns: "goat", eye: "#f0c04a", fangs: true, muzzle: "broad", face: "#a85a62" })),
  K("nalfeshnee", "Nalfeshnee", "Unholde", "hoelle", 2, beast({ col: "#a86a5a", ears: "up", muzzle: "pig", face: "#c98a78", tusks: true, eye: "#e8e05a", w: 0.2 })),
  K("marilith", "Marilith", "Unholde", "hoelle", 2, (c) => { turn(c, 6, () => S(c, [0.16, 0, 0.33, 0], 0.022, STEEL), 0.52); face({ skin: "#b88a9a", hair: "#3a1a3a", cut: "long", eye: "#8fe67a", mouth: "fangs", hat: "circlet", w: 0.13 })(c); }),
  K("balor", "Balor", "Unholde", "hoelle", 3, (c) => { star(c, 0.35, 12, 0.7); ink(c, "#e8641f", 0.014); star(c, 0.28, 10, 0.75); ink(c, "#f8b03a", 0); face({ skin: "#3a1f1f", w: 0.18, horns: "side", horn: "#e0d0b0", eye: "#ffe05a", glow: true, mouth: "fangs", brow: true })(c); }),
  K("hell-hound", "Höllenhund", "Unholde", "hoelle", 1, (c) => { beast({ col: "#4a2420", eye: "#ffb03a", fangs: true, face: "#7a3a2a" })(c); for (const x of [-0.05, 0.02, 0.07]) Q(c, [x - 0.025, 0.17, x + 0.025, 0.17, x, 0.29], "#f08a2a", 0.008); }),
  K("nightmare", "Nachtmahr", "Unholde", "hoelle schatten", 2, horseLike("#26222a", "#f0822a", (c) => { eyes(c, -0.04, 0.065, 0.028, "#ffb03a"); })),
  K("nighthag", "Nachtvettel", "Unholde", "hexe schatten hoelle", 1, face({ skin: "#6a5a8a", hair: "#2a2434", cut: "wild", horns: "small", horn: "#2a2434", eye: "#e8503a", mouth: "teeth" })),
  K("rakshasa", "Rakshasa", "Unholde", "wueste thron", 1, face({ skin: "#dc8a38", ears: "cat", eye: "#a8e05a", stripes: "#2c201a", snout: "#f4e6cc", hat: "turban", cap: "#5a2f7a", body: "#5a2f7a" })),
  /* Riesen */
  K("hill-giant", "Hügelriese/-riesin", "Riesen", "gebirge", 2, face({ skin: "#c9a07a", w: 0.21, h: 0.2, hair: "#6b4a2a", cut: "wild", brow: true, mouth: "teeth" })),
  K("stone-giant", "Steinriese/-riesin", "Riesen", "gebirge hoehle", 2, face({ skin: "#9a9a98", w: 0.18, h: 0.23, brow: true, eye: "#4a4a4a" })),
  K("frost-giant", "Frostriese/-riesin", "Riesen", "eis gebirge", 2, face({ skin: "#9ac0dc", w: 0.19, h: 0.19, hat: "horned", beard: "#e6f0f6", brow: true })),
  K("fire-giant", "Feuerriese/-riesin", "Riesen", "gebirge schmiede hoelle", 2, face({ skin: "#4a3a3a", w: 0.19, h: 0.19, hair: "#e8641f", cut: "short", beard: "#f0822a", eye: "#ffd04a", brow: true })),
  K("cloud-giant", "Wolkenriese/-riesin", "Riesen", "gebirge", 3, face({ skin: "#d8dff0", w: 0.17, h: 0.21, hair: "#f6f8ff", cut: "long", hat: "circlet", body: "#8fa8d6" })),
  K("storm-giant", "Sturmriese/-riesin", "Riesen", "gebirge see", 3, face({ skin: "#7f8fc0", w: 0.18, h: 0.21, hair: "#e6e8f6", cut: "wild", beard: "#e6e8f6", eye: "#c8f0ff", glow: true })),
  K("troll", "Troll", "Riesen", "sumpf hoehle", 2, face({ skin: "#6f9a6a", w: 0.15, h: 0.24, ears: "big", hair: "#2a3a2a", cut: "wild", eye: "#f0d05a", mouth: "teeth", extra: (c) => T(c, [0, -0.02, 0.04, 0.05, 0, 0.09], 0.04, "#85b07f") })),
  K("ettin", "Ettin", "Riesen", "gebirge hoehle", 2, (c) => { for (const s of [-1, 1]) at(c, s * 0.15, 0, () => { c.scale(0.72, 0.9); face({ skin: s < 0 ? "#b5936a" : "#c29f74", w: 0.19, h: 0.2, hair: s < 0 ? "#4a3a2a" : "#8a4a24", cut: "short", brow: true, mouth: "tusks" })(c); }); }),
  K("cyclops", "Zyklop*in", "Riesen", "gebirge see", 3, face({ skin: "#c99a72", w: 0.2, h: 0.21, cyclops: true, eye: "#8a4a1f", mouth: "teeth", hair: "#5a3a22", cut: "mohawk" })),
  K("ogre-mage", "Oni", "Riesen", "gebirge hexe", 2, face({ skin: "#4f7ab0", w: 0.18, horns: "up", hair: "#f0ece6", cut: "wild", eye: "#f0c04a", mouth: "tusks", brow: true })),
  /* Monstrositäten */
  K("owlbear", "Eulenbär", "Monstrositäten", "wald", 2, (c) => { M(c, 0, 0, 0.3, 8, "#6a4a30", 0.022, 1, 0.3); for (const s of [-1, 1]) { Q(c, [s * 0.08, -0.17, s * 0.23, -0.32, s * 0.22, -0.06], "#8f6a44", 0.02); D(c, s * 0.1, -0.06, 0.09, "#d8bd92", 0.02); D(c, s * 0.1, -0.06, 0.05, "#f0a03a", 0.012); D(c, s * 0.1, -0.06, 0.024, INK, 0); } Q(c, [-0.06, 0, 0.06, 0, 0, 0.2], "#4a3c30", 0.018); }),
  K("minotaur", "Minotaurus", "Monstrositäten", "gruft kerker", 2, beast({ col: "#6a4028", muzzle: "long", ears: "flop", horns: "bull", eye: "#e8503a", w: 0.17, face: "#8f6044", extra: (c) => { circ(c, 0, 0.25, 0.04); c.strokeStyle = GOLD; c.lineWidth = 0.02; c.stroke(); } })),
  K("griffon", "Greif", "Monstrositäten", "gebirge", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.06, 0, s * 0.33, -0.18, s * 0.33, 0.14, s * 0.18, 0.1, s * 0.1, 0.2], "#c99a52", 0.022); face({ skin: "#f2e6c8", eye: "#d98a2f", mouth: "beak", ears: "cat", w: 0.14, h: 0.17, brow: true })(c); }),
  K("hippogriff", "Hippogreif", "Monstrositäten", "gebirge wald", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.06, 0, s * 0.33, -0.18, s * 0.33, 0.14, s * 0.18, 0.1, s * 0.1, 0.2], "#8f9aa8", 0.022); face({ skin: "#dfe3e8", eye: "#e0a03a", mouth: "beak", w: 0.13, h: 0.18, hair: "#6a7888", cut: "mohawk" })(c); }),
  K("manticore", "Mantikor", "Monstrositäten", "gebirge wueste", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.1, 0, s * 0.35, -0.2, s * 0.33, 0.2, s * 0.2, 0.12], "#7a2f24", 0.022); face({ skin: "#d8a070", w: 0.16, hair: "#a8562a", cut: "wild", beard: "#a8562a", eye: "#e8503a", brow: true })(c); }),
  K("chimera", "Chimäre", "Monstrositäten", "gebirge", 2, (c) => { at(c, -0.19, -0.03, () => { c.scale(0.55, 0.62); beast({ col: "#e6e0d2", muzzle: "long", horns: "goat", w: 0.14 })(c); }); at(c, 0.19, -0.03, () => { c.scale(0.6, 0.65); drake("#b0332a", "#6d1a1a", "back")(c); }); at(c, 0, 0.07, () => { c.scale(0.72, 0.72); beast({ col: "#d8aa62", mane: "#8a5226", ears: "round", muzzle: "broad" })(c); }); }),
  K("basilisk", "Basilisk", "Monstrositäten", "hoehle wueste", 2, lizard("#6a7d5a", "#3f4f34")),
  K("cockatrice", "Cockatrice", "Monstrositäten", "hof hoehle", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.05, 0, s * 0.3, -0.12, s * 0.28, 0.14, s * 0.1, 0.16], "#6a7a4a", 0.02); O(c, 0, 0.1, 0.12, 0.16, "#b0885a", 0.022); D(c, 0, -0.11, 0.11, "#c9a06a", 0.022); for (const x of [-0.05, 0, 0.05]) D(c, x, -0.22, 0.036, "#c8382f", 0.012); Q(c, [-0.035, -0.1, 0.035, -0.1, 0, -0.01], "#e0a03a", 0.014); eyes(c, -0.13, 0.055, 0.022, "#f0e05a"); }),
  K("medusa", "Medusa", "Monstrositäten", "tempel gruft wueste", 1, (c) => { for (let i = 0; i < 9; i++) { const a = 2.75 + i * 0.47, x = Math.cos(a), y = Math.sin(a); T(c, [x * 0.1, y * 0.12, x * 0.24 - y * 0.06, y * 0.24 + x * 0.06, x * 0.31, y * 0.31], 0.035, i % 2 ? "#5f8a3a" : "#7fa84a"); D(c, x * 0.31, y * 0.31, 0.032, "#8fb84a", 0.012); } face({ skin: "#b9c89a", eye: "#f0d05a", mouth: "fangs", w: 0.13, h: 0.17 })(c); }),
  K("harpy", "Harpyie", "Monstrositäten", "gebirge see", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.06, 0, s * 0.33, -0.16, s * 0.34, 0.08, s * 0.24, 0.16, s * 0.1, 0.18], "#7a6a5a", 0.022); face({ skin: "#d8b08a", hair: "#4a3a2f", cut: "wild", eye: "#e0a03a", mouth: "fangs", w: 0.13 })(c); }),
  K("hydra", "Hydra", "Monstrositäten", "sumpf", 3, (c) => { M(c, 0, 0.16, 0.2, 5, "#4f7a5a", 0.024); for (let i = 0; i < 5; i++) { const a = -2.75 + i * 0.59, x = Math.cos(a), y = Math.sin(a); T(c, [x * 0.06, 0.1, x * 0.2, y * 0.05, x * 0.25, y * 0.25 + 0.02], 0.06, "#5f8f68"); at(c, x * 0.26, y * 0.26 + 0.01, () => { O(c, 0, 0, 0.065, 0.055, "#6fa078", 0.016); eyes(c, -0.01, 0.025, 0.011, "#f0c04a"); }); } }),
  K("mimic", "Mimik", "Monstrositäten", "schatz gruft kerker", 1, (c) => { R(c, -0.27, -0.24, 0.54, 0.2, W2, 0.025, 0.06); R(c, -0.25, -0.05, 0.5, 0.12, "#4b1420", 0.016, 0.01); R(c, -0.27, 0.06, 0.54, 0.2, W1, 0.025); for (let i = 0; i < 7; i++) { Q(c, [-0.24 + i * 0.07, -0.05, -0.18 + i * 0.07, -0.05, -0.21 + i * 0.07, 0.01], BONE, 0.008); Q(c, [-0.24 + i * 0.07, 0.07, -0.18 + i * 0.07, 0.07, -0.21 + i * 0.07, 0.015], BONE, 0.008); } eyes(c, -0.15, 0.12, 0.04, "#f0d05a"); eyes(c, -0.15, 0.12, 0.015); T(c, [0.02, 0.04, 0.1, 0.2, 0.05, 0.32], 0.055, "#c8505a"); }),
  K("phoenix", "Phönix", "Monstrositäten", "hoelle wueste", 2, (c) => { halo(c, 0.35, "#ffb03a", 0.7); bird("#e8641f", "#f8c04a", "#8a3a14")(c); }),
  K("worg", "Worg", "Monstrositäten", "wald hoehle", 2, beast({ col: "#4a403a", mane: "#2f2826", eye: "#e8503a", fangs: true, face: "#6a5c52" })),
  K("werewolf", "Werwolf/Werwölfin", "Monstrositäten", "wald markt", 1, beast({ col: "#6a5a4c", mane: "#4a3c32", muzzle: "long", eye: "#f0c04a", fangs: true, w: 0.15, face: "#3a2f2a" })),
  K("wererat", "Werratte", "Monstrositäten", "kanal gilde", 1, face({ skin: "#8a7a6e", ears: "round", eye: "#e8503a", snout: "#d8b0a8", hat: "hood", cap: "#4a4438" })),
  K("wereboar", "Wereber", "Monstrositäten", "wald", 1, beast({ col: "#7a5a42", mane: "#3f2c20", muzzle: "pig", face: "#b58a72", tusks: true, eye: "#e0a03a", w: 0.17 })),
  K("rust-monster", "Rostmonster", "Monstrositäten", "mine hoehle", 1, (c) => { bug("#a8582c", null, 2)(c); for (const s of [-1, 1]) T(c, [s * 0.04, -0.22, s * 0.24, -0.3, s * 0.29, -0.14], 0.025, "#c8743a"); }),
  K("ankheg", "Ankheg", "Monstrositäten", "hof wueste", 2, bug("#8a7a3a", null, 3, false, true)),
  K("bulette", "Landhai", "Monstrositäten", "hof gebirge", 2, (c) => { Q(c, [-0.1, -0.05, 0, -0.35, 0.1, -0.05], "#5f6a72", 0.022); M(c, 0, 0.06, 0.27, 9, "#7a858c", 0.025, 0.85, 0.1); for (const y of [-0.06, 0.04]) curve(c, [-0.22, y + 0.06, 0, y - 0.08, 0.22, y + 0.06], 0.02); R(c, -0.15, 0.13, 0.3, 0.08, "#3a1214", 0.016, 0.03); for (let i = 0; i < 6; i++) Q(c, [-0.14 + i * 0.048, 0.13, -0.1 + i * 0.048, 0.13, -0.12 + i * 0.048, 0.19], BONE, 0.006); eyes(c, 0.06, 0.16, 0.022, "#f0d05a"); }),
  K("purple-worm", "Purpurwurm", "Monstrositäten", "unterreich hoehle wueste", 4, worm("#7a3f86")),
  K("remorhaz", "Remorhaz", "Monstrositäten", "eis", 4, (c) => { centipede("#5a9ac0")(c); halo(c, 0.24, "#ff7a2a", 0.5); }),
  K("kraken", "Krake", "Monstrositäten", "see", 4, octopus("#4a5a7a", "#f0c04a")),
  K("sphinx", "Sphinx", "Monstrositäten", "wueste tempel", 2, face({ skin: "#d8a872", w: 0.15, eye: "#4f8fa8", extra: (c) => { for (const s of [-1, 1]) { Q(c, [s * 0.1, -0.2, s * 0.24, 0.02, s * 0.27, 0.3, s * 0.13, 0.3, s * 0.16, 0], GOLD, 0.02); line(c, [s * 0.18, -0.02, s * 0.25, -0.02, s * 0.17, 0.08, s * 0.26, 0.08, s * 0.16, 0.18, s * 0.27, 0.18], 0.025, "#35508a"); } Q(c, [-0.13, -0.12, -0.12, -0.24, 0, -0.28, 0.12, -0.24, 0.13, -0.12], GOLD, 0.02); D(c, 0, -0.18, 0.03, "#b23b45", 0.01); } })),
  K("roper", "Tropfsteinwürger", "Monstrositäten", "hoehle unterreich", 2, (c) => { for (const s of [-1, 1]) for (const y of [-0.06, 0.08]) T(c, [s * 0.08, y, s * 0.25, y - 0.14, s * 0.34, y + 0.05], 0.03, "#8a7f72"); Q(c, [0, -0.33, 0.1, -0.1, 0.17, 0.27, -0.17, 0.27, -0.1, -0.1], "#7a7268", 0.025); D(c, 0, -0.08, 0.055, "#f0d05a", 0.018); D(c, 0, -0.08, 0.022, INK, 0); R(c, -0.1, 0.07, 0.2, 0.1, "#3a1214", 0.016, 0.03); for (let i = 0; i < 4; i++) Q(c, [-0.09 + i * 0.048, 0.07, -0.05 + i * 0.048, 0.07, -0.07 + i * 0.048, 0.13], BONE, 0.006); }),
  K("ettercap", "Spinnenhüter", "Monstrositäten", "wald nest", 1, face({ skin: "#8a6a8a", w: 0.16, eye: "#1f1a24", mouth: "fangs", hair: "#3a2a3a", cut: "wild", extra: (c) => { eyes(c, -0.08, 0.04, 0.018, "#c8202a"); eyes(c, -0.1, 0.1, 0.014, "#c8202a"); } })),
  K("lamia", "Lamia", "Monstrositäten", "wueste", 2, face({ skin: "#c98f62", hair: "#2c1a14", cut: "long", eye: "#e0b03a", hat: "circlet", mouth: "fangs", body: "#d8aa62" })),
  K("merfolk", "Meervolk", "Monstrositäten", "see", 1, armed(face({ skin: "#a8c8b8", ears: "fin", stripes: "#4f9a9a", hair: "#3a7a6a", cut: "long" }), item("spear"))),
  K("tarrasque", "Tarraske", "Monstrositäten", "belagerung", 4, drake("#8a6a3a", "#4a3418", "curl", "#e8503a", "#e0d0a8")),
  /* Aberrationen */
  K("aboleth", "Aboleth", "Aberrationen", "unterreich see", 2, (c) => { for (const s of [-1, 1]) { T(c, [s * 0.1, 0.05, s * 0.3, 0, s * 0.28, 0.25], 0.045, "#4f7a72"); T(c, [s * 0.08, 0.14, s * 0.2, 0.2, s * 0.13, 0.33], 0.04, "#4f7a72"); } O(c, 0, -0.04, 0.19, 0.25, "#5f9086", 0.025); for (const y of [-0.16, -0.07, 0.02]) { O(c, 0, y, 0.055, 0.03, "#d84a5a", 0.014); O(c, 0, y, 0.012, 0.026, INK, 0); } }),
  K("gibbering", "Plappermaul", "Aberrationen", "unterreich hoehle", 1, blob("#d8a898", "#b57f72", 9, (c) => { for (const [x, y] of [[-0.14, -0.1], [0.1, -0.14], [0.17, 0.05], [-0.05, 0.02]]) { D(c, x, y, 0.045, "#f6f0de", 0.014); D(c, x, y, 0.018, "#4f7ab0", 0); } for (const [x, y] of [[-0.14, 0.1], [0.06, 0.16], [0.02, -0.06]]) { O(c, x, y, 0.06, 0.03, "#4b1420", 0.012); line(c, [x - 0.03, y - 0.02, x - 0.03, y, x, y - 0.025, x, y, x + 0.03, y - 0.02, x + 0.03, y], 0.012, BONE); } })),
  K("chuul", "Chuul", "Aberrationen", "unterreich sumpf", 2, (c) => { crab("#5a6a7a")(c); for (const x of [-0.05, 0, 0.05]) T(c, [x, 0.02, x * 2.2, 0.12, x, 0.22], 0.022, "#8a9aa8"); }),
  K("otyugh", "Otyugh", "Aberrationen", "kanal", 2, (c) => { for (const s of [-1, 1]) { T(c, [s * 0.15, 0, s * 0.34, -0.1, s * 0.26, -0.28], 0.05, "#7a6a4a"); O(c, s * 0.25, -0.28, 0.07, 0.045, "#8f7d58", 0.018); } T(c, [0, -0.1, 0.05, -0.2, 0, -0.27], 0.045, "#7a6a4a"); for (const x of [-0.05, 0.05]) D(c, x, -0.29, 0.03, "#f0e05a", 0.012); M(c, 0, 0.1, 0.22, 7, "#8a7850", 0.025); O(c, 0, 0.12, 0.15, 0.09, "#3a1214", 0.016); turn(c, 1, () => 0); for (let i = 0; i < 6; i++) { Q(c, [-0.12 + i * 0.042, 0.055, -0.08 + i * 0.042, 0.055, -0.1 + i * 0.042, 0.11], BONE, 0.006); Q(c, [-0.12 + i * 0.042, 0.185, -0.08 + i * 0.042, 0.185, -0.1 + i * 0.042, 0.135], BONE, 0.006); } }),
  K("eye-horror", "Augenschrecken", "Aberrationen", "unterreich", 2, (c) => { turn(c, 7, () => S(c, [0.1, 0, 0.25, 0], 0.03, "#7a5a72"), 0.3); turn(c, 7, () => { D(c, 0.28, 0, 0.05, "#f6f0de", 0.014); D(c, 0.29, 0, 0.02, "#8fe67a", 0); }, 0.3); M(c, 0, 0, 0.17, 5, "#8f6a86", 0.024, 1, 0.1); M(c, 0.02, 0.02, 0.07, 6, "#4b1420", 0.014); }),
  K("tentacle-horror", "Tentakelschrecken", "Aberrationen", "unterreich kult", 2, (c) => { turn(c, 9, (i) => T(c, [0.1, 0, 0.24, i % 2 ? 0.16 : -0.12, 0.33, 0], 0.05, i % 2 ? "#5a3a6a" : "#74508a")); D(c, 0, 0, 0.16, "#8a629f", 0.024); D(c, 0, 0, 0.11, "#4b1420", 0.014); turn(c, 10, () => Q(c, [0.115, -0.03, 0.05, 0, 0.115, 0.03], BONE, 0.006)); }),
  K("brain-thing", "Gehirnkreatur", "Aberrationen", "unterreich labor", 1, (c) => { for (const s of [-1, 1]) for (const y of [0.08, 0.16]) T(c, [s * 0.1, y, s * 0.24, y + 0.02, s * 0.26, y + 0.15], 0.035, "#b07f8a"); M(c, 0, -0.03, 0.22, 7, "#e0a8ac", 0.025, 0.85, 0.1); for (const s of [-1, 1]) { curve(c, [s * 0.03, -0.18, s * 0.14, -0.16, s * 0.1, -0.06, s * 0.06, 0.02, s * 0.16, 0.03], 0.018, "#a8606a"); curve(c, [s * 0.04, 0.1, s * 0.08, 0.02, s * 0.04, -0.06], 0.018, "#a8606a"); } line(c, [0, -0.2, 0, 0.13], 0.022, "#a8606a"); }),
  /* Celestische */
  ...([["deva", "Deva", SK.c, "#f4efe2", 1], ["planetar", "Planetar", "#8fb8a8", "#f4efe2", 2], ["solar", "Solar", "#d8a24a", "#ffe9a0", 2]] as const).map(([id, n, s0, wing, size]) => K(id, n, "Celestische", "tempel", size, (c) => { halo(c, 0.35, "#ffe08a", 0.7); for (const s of [-1, 1]) { Q(c, [s * 0.06, 0, s * 0.2, -0.28, s * 0.34, -0.14, s * 0.33, 0.08, s * 0.24, 0.2, s * 0.12, 0.2], wing, 0.022); line(c, [s * 0.14, 0, s * 0.31, -0.08, s * 0.14, 0.07, s * 0.3, 0.04], 0.012, "#b9a77d"); } face({ skin: s0, hair: "#f0d48a", cut: "short", w: 0.12, h: 0.15, eye: "#ffffff" })(c); O(c, 0, -0.25, 0.12, 0.035, null, 0.045); O(c, 0, -0.25, 0.12, 0.035, null, 0); c.strokeStyle = "#ffe08a"; c.lineWidth = 0.022; c.stroke(); })),
  K("unicorn", "Einhorn", "Celestische", "feen wald druide", 2, horseLike("#f6f3ec", "#d8c8e8", (c) => Q(c, [-0.028, -0.14, 0.028, -0.14, 0, -0.35], GOLD, 0.016))),
  K("pegasus", "Pegasus", "Celestische", "gebirge tempel", 2, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.08, 0, s * 0.22, -0.26, s * 0.35, -0.1, s * 0.3, 0.1, s * 0.16, 0.18], "#ffffff", 0.022); horseLike("#f0ece2", "#e0d2a8")(c); }),
  K("couatl", "Couatl", "Celestische", "tempel", 1, (c) => { for (const s of [-1, 1]) { Q(c, [s * 0.04, -0.02, s * 0.3, -0.2, s * 0.33, 0.02, s * 0.1, 0.1], "#3f9a8a", 0.02); Q(c, [s * 0.06, 0, s * 0.22, -0.1, s * 0.24, 0.02, s * 0.1, 0.07], "#e8b03a", 0.012); } T(c, [0, -0.16, 0.06, 0, -0.02, 0.1, -0.1, 0.2, 0.06, 0.3], 0.075, "#4fae7a"); D(c, 0, -0.2, 0.08, "#5fc08a", 0.022); eyes(c, -0.21, 0.035, 0.015, "#f0d05a"); }),
  /* Elementare */
  K("el-fire", "Feuerelementar", "Elementare", "hoelle ritual", 2, flameBody("#c8441c", "#ee8b25", "#fbdf7c")),
  K("el-water", "Wasserelementar", "Elementare", "see ritual", 2, wave("#3f8fb0", "#c8ecf6")),
  K("el-earth", "Erdelementar", "Elementare", "hoehle ritual mine", 2, rocky("#8a6f4a", "#a88a60", "#f0c04a")),
  K("el-air", "Luftelementar", "Elementare", "gebirge ritual", 2, wind("#dfe9ee", "#b4c8d4")),
  K("el-ice", "Eiselementar", "Elementare", "eis", 2, rocky("#8fc4dc", "#cfeaf6", "#2a6aa8")),
  K("mephit-fire", "Magma-Mephit", "Elementare", "hoelle", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.08, 0, s * 0.33, -0.18, s * 0.28, 0.12, s * 0.14, 0.14], "#5a2018", 0.02); face({ skin: "#3f2a24", w: 0.13, h: 0.14, ears: "elf", eye: "#ffb03a", glow: true, mouth: "grin", stripes: "#f0822a" })(c); }),
  K("mephit-ice", "Eis-Mephit", "Elementare", "eis", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.08, 0, s * 0.33, -0.18, s * 0.28, 0.12, s * 0.14, 0.14], "#7fb0cc", 0.02); face({ skin: "#cfeaf6", w: 0.13, h: 0.14, ears: "elf", eye: "#2a6aa8", mouth: "grin", horns: "small", horn: "#ffffff" })(c); }),
  K("djinni", "Dschinni", "Elementare", "wueste", 2, face({ skin: "#6fa8d0", w: 0.16, hat: "turban", cap: "#f0ece0", beard: "#26303a", ears: "elf" })),
  K("efreeti", "Ifrit", "Elementare", "wueste hoelle", 2, face({ skin: "#b8402a", w: 0.17, horns: "small", horn: "#26201e", beard: "#f0822a", eye: "#ffe05a", glow: true, brow: true })),
  K("gargoyle", "Gargyl", "Elementare", "turm tempel gruft", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.08, 0, s * 0.33, -0.2, s * 0.32, 0.16, s * 0.2, 0.08, s * 0.12, 0.2], S3, 0.022); face({ skin: S2, horns: "up", horn: S1, ears: "elf", eye: "#e8503a", mouth: "fangs", brow: true, w: 0.14 })(c); }),
  K("salamander", "Salamander", "Elementare", "hoelle schmiede", 2, serpent("#d8502a", "#f8c04a")),
  K("magmin", "Magmin", "Elementare", "hoelle", 1, blob("#3a2420", "#f0822a", 5, (c) => { eyes(c, -0.04, 0.08, 0.035, "#ffd04a"); R(c, -0.09, 0.07, 0.18, 0.04, "#ffb03a", 0, 0.02); })),
  K("xorn", "Xorn", "Elementare", "mine hoehle", 1, (c) => { turn(c, 3, () => { M(c, 0.25, 0, 0.08, 4, "#8a7f72", 0.022); }, 0.52); M(c, 0, 0, 0.22, 6, "#9a8f80", 0.025); D(c, 0, 0, 0.1, "#3a1214", 0.016); turn(c, 8, () => Q(c, [0.1, -0.03, 0.04, 0, 0.1, 0.03], BONE, 0.006)); turn(c, 3, () => D(c, 0.16, 0, 0.03, "#f0c04a", 0.012), 1.57); }),
  K("invisible-stalker", "Unsichtbarer Pirscher", "Elementare", "turm gebirge", 1, (c) => { c.globalAlpha = 0.55; wind("#f4f8fa", "#dfe6ea")(c); }),
  /* Feenwesen */
  K("pixie", "Pixie", "Feenwesen", "feen wald", 1, (c) => { for (const s of [-1, 1]) { O(c, s * 0.2, -0.08, 0.13, 0.17, "rgba(190,230,250,.85)", 0.016, s * 0.5); O(c, s * 0.17, 0.14, 0.09, 0.12, "rgba(230,200,250,.85)", 0.016, s * -0.5); } face({ skin: SK.a, w: 0.11, h: 0.13, ears: "elf", hair: "#58b07a", cut: "short", mouth: "grin" })(c); }),
  K("sprite", "Sprite", "Feenwesen", "feen wald druide", 1, (c) => { for (const s of [-1, 1]) O(c, s * 0.2, -0.05, 0.12, 0.2, "rgba(200,240,190,.85)", 0.016, s * 0.5); armed(face({ skin: SK.c, w: 0.11, h: 0.13, ears: "elf", hair: "#a8562a", cut: "mohawk" }), item("bow"))(c); }),
  K("satyr", "Satyr", "Feenwesen", "feen wald druide", 1, face({ skin: SK.b, horns: "curl", hair: "#6b4020", cut: "short", beard: "#6b4020", ears: "elf" })),
  K("dryad", "Dryade", "Feenwesen", "druide wald feen", 1, face({ skin: "#a8b878", hair: "#4f8a3a", cut: "long", hat: "flowers", eye: "#3a6a2a" })),
  K("centaur", "Zentaur*in", "Feenwesen", "wald druide", 2, armed(face({ skin: SK.c, hair: "#4a2c18", cut: "long", body: "#8a5a34", ears: "elf" }), item("bow"))),
  K("hag-green", "Grüne Vettel", "Feenwesen", "hexe sumpf wald", 1, face({ skin: "#7fa05a", hair: "#3a4a2a", cut: "wild", eye: "#f0c04a", mouth: "teeth", extra: (c) => T(c, [0, -0.02, 0.05, 0.04, 0.01, 0.08], 0.03, "#94b56c") })),
  K("hag-sea", "Meervettel", "Feenwesen", "see hexe", 1, face({ skin: "#8ab0a8", hair: "#2f5a4a", cut: "wild", eye: "#f0f0d0", mouth: "teeth", ears: "fin", stripes: "#4f8078" })),
  K("blink-dog", "Blinkhund", "Feenwesen", "feen wald", 1, (c) => { halo(c, 0.34, "#ffe08a", 0.6); beast({ col: "#d8a85a", ears: "up", eye: "#5aa8e0" })(c); }),
  K("will-o-wisp", "Irrlicht", "Feenwesen", "sumpf friedhof feen", 1, (c) => { halo(c, 0.34, "#7fe0ff", 0.95); D(c, 0, 0, 0.1, "#dff8ff", 0); turn(c, 5, () => T(c, [0.1, 0, 0.18, 0.06, 0.24, 0], 0.01, "#bff0ff")); }),
  K("fey-knight", "Feenritter*in", "Feenwesen", "feen", 1, armed(face({ skin: SK.a, ears: "elf", hair: "#e6eef4", cut: "long", hat: "circlet", body: "#4f8f6a" }), item("sword"))),
  /* Konstrukte */
  K("golem-clay", "Lehmgolem", "Konstrukte", "tempel turm", 2, rocky("#a8704a", "#c08a5f", "#2a1a10")),
  K("golem-stone", "Steingolem", "Konstrukte", "gruft turm schatz", 2, rocky("#8f8d85", "#b4b1a6", "#58c8ff")),
  K("golem-iron", "Eisengolem", "Konstrukte", "turm schatz", 2, face({ skin: "#6a7078", w: 0.19, h: 0.2, hat: "great", cap: "#7f868e", extra: (c) => { for (const s of [-1, 1]) at(c, s * 0.08, -0.02, () => halo(c, 0.06, "#ff8a2a", 1)); for (const s of [-1, 1]) for (const y of [-0.12, 0.1]) D(c, s * 0.14, y, 0.018, STEEL, 0.008); } })),
  K("golem-flesh", "Fleischgolem", "Konstrukte", "labor nekro", 2, face({ skin: "#9aa88a", w: 0.18, h: 0.21, hair: "#26221f", cut: "short", brow: true, extra: (c) => { line(c, [0.02, -0.14, 0.13, -0.06, 0.04, -0.09, 0.08, -0.14, 0.08, -0.06, 0.12, -0.11, -0.12, 0.08, -0.02, 0.15, -0.09, 0.15, -0.06, 0.08], 0.014, "#4a2a24"); for (const s of [-1, 1]) R(c, s * 0.2 - 0.03, 0.06, 0.06, 0.04, IRON, 0.014, 0.01); } })),
  K("armor-animated", "Belebte Rüstung", "Konstrukte", "ritter waffen turm", 1, face({ skin: "#17120f", hat: "great", cap: STEEL, body: "#8f969e", extra: (c) => { for (const s of [-1, 1]) at(c, s * 0.07, -0.02, () => halo(c, 0.045, "#8fd0ff", 1)); } })),
  K("sword-flying", "Fliegendes Schwert", "Konstrukte", "waffen turm schatz", 1, (c) => { halo(c, 0.32, "#8fd0ff", 0.5); G.sword(c); }),
  K("scarecrow", "Vogelscheuche", "Konstrukte", "hof hexe", 1, (c) => { S(c, [-0.32, 0.16, 0.32, 0.16], 0.05, W2); face({ skin: "#d8bd82", w: 0.16, hat: "straw", eye: "#e8641f", mouth: "none", extra: (d) => line(d, [-0.09, 0.1, 0.09, 0.1, -0.06, 0.07, -0.06, 0.13, 0, 0.07, 0, 0.13, 0.06, 0.07, 0.06, 0.13], 0.014) })(c); }),
  K("shield-guardian", "Schildwächter", "Konstrukte", "turm", 2, face({ skin: "#8a6a3a", w: 0.18, h: 0.19, eye: "#7fc4ff", glow: true, mouth: "none", hat: "great", cap: "#8a6a3a", body: "#6a5230" })),
  K("homunculus", "Homunkulus", "Konstrukte", "labor turm", 1, (c) => { for (const s of [-1, 1]) Q(c, [s * 0.06, 0, s * 0.31, -0.16, s * 0.26, 0.1, s * 0.12, 0.12], "#8a6a5a", 0.02); face({ skin: "#c9a890", w: 0.13, h: 0.13, ears: "big", eye: "#8fe67a", mouth: "fangs" })(c); }),
  K("clockwork", "Uhrwerkwächter", "Konstrukte", "werkstatt turm zwerge", 1, (c) => { turn(c, 10, () => R(c, 0.24, -0.04, 0.09, 0.08, "#b58a3c", 0.018, 0.01)); D(c, 0, 0, 0.26, "#c99a4a", 0.025); D(c, 0, 0, 0.19, "#8a6a34", 0.016); eyes(c, -0.04, 0.08, 0.045, "#9fe0ff"); for (let i = 0; i < 4; i++) R(c, -0.1 + i * 0.053, 0.07, 0.035, 0.05, "#3a2a14", 0.008, 0.01); }),
  /* Pflanzenwesen */
  K("treant", "Baumhirte", "Pflanzenwesen", "wald druide", 3, leafy("#6d8f42", "#f0c04a")),
  K("twig", "Zweigwesen", "Pflanzenwesen", "wald sumpf hexe", 1, (c) => { S(c, [0, 0.28, 0, -0.1, 0, 0.05, -0.2, -0.12, 0, 0.05, 0.2, -0.12, 0, -0.05, -0.12, -0.28, 0, -0.05, 0.12, -0.28, -0.2, -0.12, -0.3, -0.12, 0.2, -0.12, 0.3, -0.14, 0, 0.28, -0.14, 0.34, 0, 0.28, 0.14, 0.34], 0.045, "#6d553a"); M(c, 0, -0.02, 0.09, 4, "#7d6244", 0.02); eyes(c, -0.03, 0.035, 0.018, "#e8503a"); }),
  K("vine", "Rankenwesen", "Pflanzenwesen", "wald sumpf", 1, (c) => { for (let i = 0; i < 7; i++) { const a = i * 0.9; T(c, [0, 0, Math.cos(a) * 0.16 - Math.sin(a) * 0.1, Math.sin(a) * 0.16 + Math.cos(a) * 0.1, Math.cos(a) * 0.32, Math.sin(a) * 0.32], 0.04, i % 2 ? "#4b6c34" : "#6a8f48"); } M(c, 0, 0, 0.13, 5, "#5a7a3c", 0.022); eyes(c, -0.01, 0.05, 0.024, "#f0d05a"); }),
  K("shambling-mound", "Schlingender Hügel", "Pflanzenwesen", "sumpf", 2, (c) => { M(c, 0, 0.03, 0.31, 8, "#3f5a2c", 0.025, 1, 0.3); spread(18, 0.24, 5, (x, y, k, i) => M(c, x, y, 0.06 + k * 0.04, i, i % 2 ? "#5f7f3a" : "#4f6c30", 0.01)); eyes(c, -0.04, 0.08, 0.03, "#e8b03a"); R(c, -0.1, 0.09, 0.2, 0.05, "#1a2412", 0.01, 0.02); }),
  K("shroomfolk", "Pilzwesen", "Pflanzenwesen", "unterreich hoehle feen", 1, (c) => { R(c, -0.12, 0, 0.24, 0.3, "#e0d2b8", 0.024, 0.08); c.beginPath(); c.ellipse(0, 0, 0.29, 0.25, 0, 3.14, 6.283); c.closePath(); ink(c, "#8a5a9a", 0.025); for (const [x, y, r] of [[-0.13, -0.09, 0.04], [0.05, -0.16, 0.05], [0.17, -0.06, 0.03]]) D(c, x, y, r, "#e6d0ee", 0.01); eyes(c, 0.09, 0.05, 0.02); }),
  K("fungus-violet", "Violetter Pilz", "Pflanzenwesen", "unterreich hoehle", 1, (c) => { turn(c, 5, () => T(c, [0.1, 0, 0.24, 0.12, 0.32, 0], 0.04, "#8a4f9a")); D(c, 0, 0, 0.18, "#a862b8", 0.025); many(c, 6, 0.1, "#8a4f9a"); D(c, 0, 0, 0.05, "#d8a8e0", 0.01); }),
  K("shrieker", "Kreischerpilz", "Pflanzenwesen", "unterreich hoehle", 1, (c) => { D(c, 0, 0, 0.27, "#c98aa0", 0.025); turn(c, 12, () => line(c, [0.13, 0, 0.26, 0], 0.014, "#8a4f66")); O(c, 0, 0.02, 0.09, 0.12, "#3a1420", 0.018); }),
  K("awakened-tree", "Erwachter Baum", "Pflanzenwesen", "druide feen wald", 3, leafy("#8fb04a", "#8fe6ff")),
  K("awakened-shrub", "Erwachter Busch", "Pflanzenwesen", "druide feen", 1, (c) => { spread(20, 0.25, 7, (x, y, k, i) => M(c, x, y, 0.08, i, i % 2 ? "#6d8f42" : "#85a94e", 0.014)); eyes(c, 0, 0.08, 0.04, "#fff8dc"); eyes(c, 0, 0.08, 0.016); }),
  K("plant-carnivore", "Fleischfressende Pflanze", "Pflanzenwesen", "sumpf druide hexe", 2, (c) => { turn(c, 6, (i) => O(c, 0.23, 0, 0.11, 0.065, i % 2 ? "#4b7838" : "#5f9046", 0.018)); O(c, 0, 0, 0.19, 0.17, "#c8405a", 0.025); O(c, 0, 0.01, 0.13, 0.09, "#4b1420", 0.016); for (let i = 0; i < 6; i++) { Q(c, [-0.12 + i * 0.042, -0.055, -0.08 + i * 0.042, -0.055, -0.1 + i * 0.042, 0.005], BONE, 0.006); Q(c, [-0.12 + i * 0.042, 0.085, -0.08 + i * 0.042, 0.085, -0.1 + i * 0.042, 0.025], BONE, 0.006); } }),
  /* Schlicke */
  K("cube", "Gallertwürfel", "Schlicke", "gruft kanal kerker", 2, blob("rgba(150,215,190,.8)", "rgba(255,255,255,.5)", 4, (c) => { c.save(); c.globalAlpha = 0.75; at(c, 0.05, 0.04, () => { c.scale(0.5, 0.5); G.skull(c); }, 0.5); S(c, [-0.14, 0.12, -0.03, 0.17], 0.03, BONE); c.restore(); }, true)),
  K("jelly", "Ockergallerte", "Schlicke", "kanal hoehle", 2, blob("#d0a030", "#a87a1a", 6)),
  K("ooze-gray", "Grauer Schlick", "Schlicke", "hoehle kanal", 1, blob("#9a9ea0", "#6f7476", 8)),
  K("pudding-black", "Schwarzer Pudding", "Schlicke", "gruft kanal unterreich", 2, blob("#26222a", "#4a4454", 11)),
  K("slime", "Grüner Schleim", "Schlicke", "kanal hoehle", 1, blob("#7fc04a", "#4f8a2a", 5, (c) => { eyes(c, -0.02, 0.08, 0.035, "#ffffff"); eyes(c, -0.02, 0.08, 0.016); })),
  /* Schwärme */
  K("swarm-rats", "Rattenschwarm", "Schwärme", "kanal lager", 2, swarm(11, (c, i) => { curve(c, [0, 0.06, 0.03, 0.11, 0, 0.14], 0.012, "#c98a80"); O(c, 0, 0, 0.04, 0.07, i % 2 ? "#7a6c62" : "#5f554e", 0.014); D(c, 0, -0.07, 0.026, "#8a7c72", 0.01); })),
  K("swarm-bats", "Fledermausschwarm", "Schwärme", "hoehle gruft", 2, swarm(10, (c) => { Q(c, [0, -0.03, 0.06, -0.06, 0.1, 0.01, 0.05, 0.01, 0, 0.05, -0.05, 0.01, -0.1, 0.01, -0.06, -0.06], "#4f424a", 0.012); })),
  K("swarm-insects", "Insektenschwarm", "Schwärme", "sumpf nest", 2, swarm(34, (c, i) => { line(c, [-0.03, 0, 0.03, 0], 0.01); O(c, 0, 0, 0.016, 0.028, i % 3 ? "#3a3026" : "#8a5a24", 0.006); })),
  K("swarm-snakes", "Schlangenschwarm", "Schwärme", "sumpf wueste gruft", 2, swarm(10, (c, i) => { T(c, [-0.09, 0.03, -0.04, -0.06, 0, 0, 0.04, 0.06, 0.09, -0.02], 0.022, i % 2 ? "#6f8f3a" : "#a8843a"); })),
  K("swarm-ravens", "Rabenschwarm", "Schwärme", "friedhof wald hexe", 2, swarm(9, (c) => { Q(c, [0, -0.06, 0.03, -0.02, 0.11, 0, 0.03, 0.03, 0, 0.09, -0.03, 0.03, -0.11, 0, -0.03, -0.02], "#2f2f3a", 0.012); })),
  K("swarm-spiders", "Spinnenschwarm", "Schwärme", "nest hoehle", 2, swarm(15, (c) => { line(c, [-0.045, -0.035, 0.045, 0.035, -0.05, 0, 0.05, 0, -0.045, 0.035, 0.045, -0.035], 0.01); D(c, 0, 0, 0.022, "#3a2f38", 0.006); })),
  K("swarm-fish", "Raubfischschwarm", "Schwärme", "see sumpf", 2, swarm(12, (c) => { Q(c, [-0.04, 0, -0.09, -0.03, -0.09, 0.03], "#4f7f7a", 0.008); O(c, 0, 0, 0.055, 0.028, "#6fa09a", 0.012); })),
  K("swarm-hands", "Schwarm kriechender Hände", "Schwärme", "nekro", 2, swarm(8, (c) => { S(c, [-0.02, 0, -0.045, -0.06, 0, 0, 0, -0.075, 0.02, 0, 0.045, -0.06], 0.014, "#a3ab90"); D(c, 0, 0.015, 0.034, "#a3ab90", 0.012); })),
  /* Nachzügler der Humanoiden */
  K("berserker", "Berserker*in", "Wachen und Militär", "gebirge eis", 1, armed(face({ skin: SK.a, hat: "horned", beard: "#c8743a", brow: true }), item("axe"))),
];
