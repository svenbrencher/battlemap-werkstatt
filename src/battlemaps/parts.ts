import { drawWalls, glass, leaf, post, WALLS } from "./render";
import { levelDocs } from "./levels";
import { prop, type PropDef } from "./props";
import { allFloors, floorPeriod, isRegionTerrain, rawTile, REGION_TERRAINS, terrain, WALL_FILLS } from "./textures";
import type { DoorKind, MapDoc, TerrainId, WallStyle } from "./types";
import { STRIP } from "./wallskin";

/*
 * Böden, Wände und Türen als Elemente eines Bogens. Böden und Wandstreifen reichen über ihre Wiederholung hinaus:
 * Der äußere Rand (EDGE) wird nach dem Umwandeln verworfen, der Überlapp (LAP) blendet Anfang und Ende ineinander.
 */
export const EDGE = 0.05, LAP = 0.1, SPAN = 1 + LAP + EDGE * 2;
export type Kind = "item" | "surface" | "strip" | "door";
const FILLS: WallStyle[] = ["cave", "hedge"], isFill = (id: string) => FILLS.some((f) => id === `m-${f}`);
export const kindOf = (id: string): Kind => (id.startsWith("b-") || isFill(id) ? "surface" : id.startsWith("m-") ? "strip" : id.startsWith("d-") ? "door" : "item");
/** Höhe der Streifen in Feldern, mit Platz für lose Steine und Pfosten. */
const HIGH: Partial<Record<WallStyle, number>> = { stone: 0.4, ruin: 1.1, wood: 0.32, drystone: 0.5, palisade: 0.42, fence: 0.32, iron: 0.32 };
const DOORS: [string, string, number, number][] = [["d-door", "Türblatt", 1, 0.24], ["d-double", "Flügel der Doppeltür", 1, 0.24], ["d-grate", "Gitter", 1, 0.2], ["d-window", "Fenster", 1, 0.2], ["d-frame", "Türpfosten", 0.2, 0.42]];

const made = new Map<string, PropDef>();
export const floorPart = (id: string) => `b-${id}`;
function floorDef(id: TerrainId): PropDef {
  const [pw, ph] = floorPeriod(id);
  return { id: floorPart(id), name: terrain(id).name, cat: isRegionTerrain(id) ? "Geländearten" : "Böden", layer: "static", w: pw * SPAN, h: ph * SPAN, tall: 0, draw: (c) => tile(c, rawTile(id), pw, ph) };
}
function tile(c: CanvasRenderingContext2D, t: CanvasImageSource & { width: number; height: number }, pw: number, ph: number) {
  const x = (-pw * SPAN) / 2, y = (-ph * SPAN) / 2; c.save(); c.beginPath(); c.rect(x, y, pw * SPAN, ph * SPAN); c.clip(); c.imageSmoothingQuality = "high";
  // Eine Spur überlappen, sonst bleiben zwischen den Wiederholungen feine Linien
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) c.drawImage(t, x + (EDGE + i) * pw, y + (EDGE + j) * ph, pw * 1.002, ph * 1.002); c.restore();
}
const FIXED: PropDef[] = [
  ...WALLS.map((s): PropDef => {
    const fill = WALL_FILLS[s.id], base = { id: `m-${s.id}`, name: s.name, cat: "Wände", layer: "static" as const, tall: 0 };
    if (fill) return { ...base, w: STRIP * SPAN, h: STRIP * SPAN, draw: (c) => tile(c, fill(), STRIP, STRIP) };
    return { ...base, w: STRIP * SPAN, h: HIGH[s.id]!, draw: (c) => {
      c.beginPath(); c.rect((-STRIP * SPAN) / 2, -HIGH[s.id]! / 2, STRIP * SPAN, HIGH[s.id]!); c.clip(); c.translate((-STRIP * SPAN) / 2 + STRIP * EDGE, 0);
      for (let i = -1; i < 2; i++) { c.save(); c.translate(i * STRIP, 0); c.beginPath(); c.rect(-0.005, -1, STRIP + 0.01, 2); c.clip(); drawWalls(c, [{ id: "s", closed: false, style: s.id, pts: [[0, 0], [STRIP, 0]] }], [], { secret: false, raw: true }); c.restore(); }
    } };
  }),
  ...DOORS.map(([id, name, w, h]): PropDef => ({ id, name, cat: "Türen", layer: "static", w, h, tall: 0, draw: (c) => { if (id === "d-frame") { post(c, 0.36, true); return; } c.translate(-0.5, 0); id === "d-window" ? glass(c, 1, true) : leaf(c, id.slice(2) as DoorKind, 1, true); } })),
];
/** Element, Boden, Wand oder Tür zu einer Kennung. */
export function part(id: string): PropDef | undefined {
  if (kindOf(id) === "item") return prop(id);
  if (!id.startsWith("b-")) return FIXED.find((d) => d.id === id);
  const t = id.slice(2) as TerrainId; if (terrain(t).name === "Fehlender Boden") return undefined;
  const [w] = floorPeriod(t), key = `${id}|${w}|${terrain(t).name}`; let d = made.get(key); if (!d) made.set(key, (d = floorDef(t))); return d;
}
export const allParts = (): PropDef[] => [...[...allFloors(), ...REGION_TERRAINS].map((t) => part(floorPart(t.id))!), ...FIXED];

/** Kennungen von allem, was eine Karte an stilfähigen Teilen benutzt. */
export const usedParts = (doc: MapDoc): string[] => [...new Set(levelDocs(doc).flatMap(partsOf))];
function partsOf(doc: MapDoc): string[] {
  const kinds = doc.doors.filter((d) => d.kind !== "secret").map((d) => d.kind);
  return [...new Set([...doc.items.map((i) => i.def), floorPart(doc.base), ...doc.ground.filter((o) => o.t !== "erase").map((o) => floorPart(o.t)), ...doc.walls.map((w) => `m-${w.style}`), ...kinds.filter((k) => k !== "arch").map((k) => `d-${k}`), ...(kinds.length ? ["d-frame"] : [])])];
}
