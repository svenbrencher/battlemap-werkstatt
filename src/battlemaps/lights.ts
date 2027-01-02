import { WALLS } from "./render";
import type { Door, Item, Light, LightKind, MapDoc, Pt, Wall } from "./types";
import { isOwn, prop, type PropDef } from "./props";
import { uid } from "./types";
import { cutSegment, doorPose, nearestOnWalls, segments, type DoorPose } from "./walls";

/** Reichweiten in Feldern (hell / dämmrig), angelehnt an die D&D-Regeln. anim: Animation in Foundry. */
export const LIGHTS: { id: LightKind; name: string; bright: number; dim: number; color: string; anim: { type: string | null; speed: number; intensity: number } }[] = [
  { id: "torch", name: "Fackel", bright: 4, dim: 8, color: "#ff9a3c", anim: { type: "torch", speed: 4, intensity: 4 } },
  { id: "candle", name: "Kerze", bright: 1, dim: 2, color: "#ffb35c", anim: { type: "torch", speed: 3, intensity: 3 } },
  { id: "lantern", name: "Laterne", bright: 6, dim: 12, color: "#ffc77a", anim: { type: null, speed: 5, intensity: 5 } },
  { id: "fire", name: "Feuer", bright: 4, dim: 8, color: "#ff7a2e", anim: { type: "flame", speed: 4, intensity: 5 } },
  { id: "embers", name: "Glut", bright: 1, dim: 3, color: "#ff4a1c", anim: { type: "flame", speed: 2, intensity: 4 } },
  { id: "magic", name: "Magie", bright: 4, dim: 8, color: "#7ab8ff", anim: { type: "pulse", speed: 2, intensity: 3 } },
  { id: "fungus", name: "Leuchtpilze", bright: 1, dim: 3, color: "#6fe8a4", anim: { type: "pulse", speed: 1, intensity: 2 } },
  { id: "daylight", name: "Tageslicht", bright: 6, dim: 12, color: "#fff0cf", anim: { type: null, speed: 5, intensity: 5 } },
];
export const lightKind = (id: LightKind) => LIGHTS.find((l) => l.id === id)!;
export function makeLight(kind: LightKind, p: Pt): Light { const k = lightKind(kind); return { id: uid(), kind, x: p[0], y: p[1], bright: k.bright, dim: k.dim, color: k.color }; }

/** Licht genau in einer Wand wäre in Foundry unsichtbar. Deshalb rückt es auf die angetippte Seite davor. */
export function offWall(walls: Wall[], p: Pt, side: Pt = p): Pt {
  const n = nearestOnWalls(walls, p); if (!n || n.dist >= 0.3) return p;
  const [a, b] = segments(n.wall)[n.seg], ux = (b[0] - a[0]) / n.len, uy = (b[1] - a[1]) / n.len, s = (side[0] - a[0]) * -uy + (side[1] - a[1]) * ux < 0 ? -1 : 1;
  return [a[0] + ux * n.pos - uy * s * 0.35, a[1] + uy * n.pos + ux * s * 0.35];
}

const FIRE: [RegExp, LightKind][] = [[/kamin|lagerfeuer|feuer/, "fire"], [/kerze|leuchter/, "candle"], [/fackel/, "torch"], [/laterne|lampe|lampion/, "lantern"], [/glut|ofen|kohlebecken/, "embers"], [/kristall/, "magic"], [/pilz/, "fungus"]];
/** Welches Licht bringt ein Element beim Setzen mit? Bei eigenen Elementen entscheidet der Name. */
export const autoGlow = (d: PropDef | undefined): LightKind | null => (d && d.layer !== "creatures" ? (d.glow ?? (isOwn(d.id) ? glowName(d.name) : null)) : null);
const glowName = (n: string) => (/pilz|kristall/i.test(n) && !/leucht|glüh|glow/i.test(n) ? null : lightFor(n));
export const lightFor = (name: string): LightKind | null => FIRE.find(([r]) => r.test(name.toLowerCase()))?.[1] ?? null;
/** Lichter für alle leuchtenden Elemente, die noch keines haben. */
export function missingLights(doc: MapDoc): Light[] {
  return doc.items.flatMap((i: Item) => { const d = prop(i.def), k = d && i.layer !== "creatures" ? (d.glow ?? (isOwn(d.id) || d.sub === "Kristalle und Erze" ? lightFor(d.name) : null)) : null; return k && !(doc.lights ?? []).some((l) => l.item === i.id || Math.hypot(l.x - i.x, l.y - i.y) < 0.8) ? [{ ...makeLight(k, offWall(doc.walls, [i.x, i.y])), item: i.id }] : []; });
}

/** Lässt eine Wand Licht und Blicke durch? Foundry kennt keine Wandhöhe, deshalb entscheidet das die Art der Wand. */
export const seeThrough = (w: Wall) => !!w.low || !!WALLS.find((s) => s.id === w.style)?.see;

export function blockers(walls: Wall[], doors: Door[]): [Pt, Pt][] {
  const cuts = doors.filter((d) => d.open || d.kind === "window" || d.kind === "grate" || d.kind === "arch").map((d) => doorPose(d, walls)).filter((x): x is DoorPose => !!x);
  return walls.filter((w) => !seeThrough(w)).flatMap((w) => segments(w).flatMap(([a, b]) => cutSegment(a, b, cuts).map((s): [Pt, Pt] => [s.a, s.b])));
}

/** Von p aus sichtbare Fläche innerhalb des Quadrats mit halber Kantenlänge r. */
export function visible(p: Pt, r: number, segs: [Pt, Pt][]): Pt[] {
  const [x, y] = p, box: Pt[] = [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
  const near = segs.filter(([a, b]) => Math.max(a[0], b[0]) > x - r && Math.min(a[0], b[0]) < x + r && Math.max(a[1], b[1]) > y - r && Math.min(a[1], b[1]) < y + r);
  const ang: number[] = []; for (const q of [...near.flat(), ...box]) { const a = Math.atan2(q[1] - y, q[0] - x); ang.push(a - 1e-4, a, a + 1e-4); }
  const all = [...near, ...box.map((a, i): [Pt, Pt] => [a, box[(i + 1) % 4]])];
  return ang.sort((a, b) => a - b).map((a): Pt => {
    const dx = Math.cos(a), dy = Math.sin(a); let best = r * 1.5;
    for (const [s, e] of all) {
      const ex = e[0] - s[0], ey = e[1] - s[1], k = dx * ey - dy * ex; if (Math.abs(k) < 1e-12) continue;
      const t = ((s[0] - x) * ey - (s[1] - y) * ex) / k, u = ((s[0] - x) * dy - (s[1] - y) * dx) / k; if (t > 1e-6 && t < best && u >= -1e-9 && u <= 1 + 1e-9) best = t;
    }
    return [x + dx * best, y + dy * best];
  });
}

const cache = new WeakMap<Light, { walls: Wall[]; doors: Door[]; path: Path2D }>();
let shared: { walls: Wall[]; doors: Door[]; segs: [Pt, Pt][] } | null = null;
function lit(l: Light, d: MapDoc): Path2D {
  let c = cache.get(l);
  if (!c || c.walls !== d.walls || c.doors !== d.doors) {
    if (shared?.walls !== d.walls || shared.doors !== d.doors) shared = { walls: d.walls, doors: d.doors, segs: blockers(d.walls, d.doors) };
    const path = new Path2D(); visible([l.x, l.y], l.dim, shared!.segs).forEach((q, i) => (i ? path.lineTo(...q) : path.moveTo(...q))); path.closePath();
    cache.set(l, (c = { walls: d.walls, doors: d.doors, path }));
  }
  return c.path;
}

let veil: HTMLCanvasElement | null = null;
/** Vorschau der Beleuchtung. In Foundry rechnet Foundry selbst, ins Kartenbild kommt davon nichts. */
export function drawLighting(c: CanvasRenderingContext2D, d: MapDoc, lum = 1) {
  // lum: Helligkeit der Tageszeit. Lampen heben sie in ihrem Umkreis auf.
  const lights = d.lights ?? [], shade = 1 - (1 - 0.9 * (d.dark ?? 0)) * Math.min(1, lum), dark = Math.min(1, shade / 0.9); if (!lights.length && !dark) return;
  const m = c.getTransform(), W = c.canvas.width, H = c.canvas.height;
  if (dark) {
    veil ??= document.createElement("canvas"); const w = Math.ceil(W / 2), h = Math.ceil(H / 2); if (veil.width !== w || veil.height !== h) { veil.width = w; veil.height = h; }
    const v = veil.getContext("2d")!; v.setTransform(1, 0, 0, 1, 0, 0); v.globalCompositeOperation = "source-over"; v.clearRect(0, 0, w, h); v.fillStyle = `rgba(7,9,26,${shade})`; v.fillRect(0, 0, w, h);
    v.setTransform(m.a / 2, 0, 0, m.d / 2, m.e / 2, m.f / 2); v.globalCompositeOperation = "destination-out";
    for (const l of lights) { const g = v.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.dim), b = Math.min(0.98, l.bright / l.dim); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(b * 0.85, "rgba(0,0,0,.88)"); g.addColorStop(1, "rgba(0,0,0,0)"); v.fillStyle = g; v.fill(lit(l, d)); }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(veil, 0, 0, w * 2, h * 2); c.restore();
  }
  c.save(); c.globalCompositeOperation = "soft-light";
  for (const l of lights) { const g = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.dim); g.addColorStop(0, l.color); g.addColorStop(Math.min(0.98, l.bright / l.dim), l.color + "99"); g.addColorStop(1, l.color + "00"); c.fillStyle = g; c.globalAlpha = 0.45 + 0.4 * dark; c.fill(lit(l, d)); }
  c.restore();
}

/** Auswahl auf der Karte: in jedem Theme gleich, damit sie auf jedem Boden zu sehen ist. */
export const PICK = "#8ad0ff", PICK_EDGE = "#14181e";
/** Symbole gleichbleibender Größe, unabhängig vom Zoom. */
export function drawLightIcons(c: CanvasRenderingContext2D, d: MapDoc, px: number, sel: string | null) {
  for (const l of d.lights ?? []) {
    if (l.id === sel) {
      c.strokeStyle = "rgba(16,20,26,.7)"; c.lineWidth = 4 * px; for (const [r, dash] of [[l.dim, [8 * px, 6 * px]], [l.bright, []]] as [number, number[]][]) { c.setLineDash([]); c.strokeStyle = "rgba(16,20,26,.6)"; c.lineWidth = 4 * px; c.beginPath(); c.arc(l.x, l.y, r, 0, 7); c.stroke(); c.setLineDash(dash); c.strokeStyle = PICK; c.lineWidth = 2 * px; c.stroke(); } c.setLineDash([]);
      c.beginPath(); c.rect(l.x + l.dim - 8 * px, l.y - 8 * px, 16 * px, 16 * px); c.fillStyle = PICK; c.fill(); c.strokeStyle = PICK_EDGE; c.lineWidth = 2 * px; c.stroke();
    }
    c.beginPath(); c.arc(l.x, l.y, 12 * px, 0, 7); c.fillStyle = PICK_EDGE; c.fill(); c.strokeStyle = l.id === sel ? PICK : "#fff"; c.lineWidth = 2 * px; c.stroke();
    c.save(); c.translate(l.x, l.y); c.scale(px, px); c.beginPath(); c.moveTo(0, -8); c.bezierCurveTo(7, -1, 5, 7, 0, 7); c.bezierCurveTo(-5, 7, -7, 0, -3, -3); c.bezierCurveTo(-2, 0, 0, -3, 0, -8); c.fillStyle = l.color; c.fill(); c.restore();
  }
}
