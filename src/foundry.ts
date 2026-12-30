import { worldSize } from "./grid";
import { lightKind, seeThrough } from "./lights";
import { uid, type Door, type GridKind, type Light, type MapDoc, type Pt, type Wall } from "./types";
import { moves } from "./render";
import { cutSegment, doorPose, segments, type DoorPose } from "./walls";

/*
 * Szenendaten für Foundry VTT v14 (geprüft gegen die Typdefinitionen von Build 14.371).
 * Seit v14 liegt das Kartenbild auf einer Ebene ("Level") statt direkt auf der Szene.
 */
const CORE = "14.371";
const DEFAULT_LEVEL = "defaultLevel0000";
const GRID_TYPE: Record<GridKind, number> = { none: 0, square: 1, hexR: 2, hexQ: 4 };

export interface FoundryWall {
  _id: string; c: [number, number, number, number];
  light: number; move: number; sight: number; sound: number; dir: number; door: number; ds: number; levels: string[]; animation?: object; flags?: object;
}

/** Foundry kennt keine Wandhöhe. Halbhoch heißt dort: Bewegung gesperrt, Blick, Licht und Ton frei. */
const OPEN = { light: 0, sight: 0, sound: 0 };

export function foundryWalls(walls: Wall[], doors: Door[], ppc: number, leaf?: (d: Door, len: number) => string | undefined): FoundryWall[] {
  const out: FoundryWall[] = [], seen = new Set<string>();
  const px = (p: Pt) => [Math.round(p[0] * ppc), Math.round(p[1] * ppc)];
  const add = (a: Pt, b: Pt, o: Partial<FoundryWall>) => {
    const [x0, y0] = px(a), [x1, y1] = px(b);
    if (x0 === x1 && y0 === y1) return;
    // Deckungsgleiche Wände benachbarter Räume nur einmal ausgeben
    const key = [`${x0},${y0}`, `${x1},${y1}`].sort().join("|");
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ _id: uid(), c: [x0, y0, x1, y1], light: 20, move: 20, sight: 20, sound: 20, dir: 0, door: 0, ds: 0, levels: [], ...o });
  };
  const posed = doors.map((d) => ({ d, p: doorPose(d, walls) })).filter((x): x is { d: Door; p: DoorPose } => !!x.p);
  for (const { d, p } of posed) {
    if (d.kind === "arch") continue;
    const a: Pt = [p.x - p.ux * p.half, p.y - p.uy * p.half], b: Pt = [p.x + p.ux * p.half, p.y + p.uy * p.half];
    const ds = d.open ? 1 : 0;
    // Foundry dreht das Türblatt um den ersten Endpunkt der Wand. textureGridSize sagt ihm, für welche Feldgröße das Bild gezeichnet ist.
    const src = leaf?.(d, p.half * 2), swing: Partial<FoundryWall> = src ? { animation: { type: d.kind === "grate" ? "descend" : "swing", texture: src, direction: -1, double: d.kind === "double", duration: 600, flip: false, strength: 0.85 }, flags: { core: { textureGridSize: Math.round(ppc) } } } : {};
    // Ein Tor im Zaun versperrt den Weg, aber nicht den Blick
    if (seeThrough(walls.find((w) => w.id === d.wall)!)) { add(a, b, { ...OPEN, ...(d.kind === "window" ? {} : { door: d.kind === "secret" ? 2 : 1, ds, ...swing }) }); continue; }
    if (d.kind === "window") add(a, b, { light: 0, sight: 0 });
    else if (d.kind === "grate") add(a, b, { light: 0, sight: 0, sound: 0, door: 1, ds, ...swing });
    else add(a, b, { door: d.kind === "secret" ? 2 : 1, ds, ...swing });
  }
  const cuts = posed.map((x) => x.p);
  // Bei deckungsgleichen Wänden gewinnt die, die mehr verdeckt
  for (const w of [...walls].sort((a, b) => Number(seeThrough(a)) - Number(seeThrough(b)))) for (const [a, b] of segments(w)) for (const s of cutSegment(a, b, cuts)) add(s.a, s.b, seeThrough(w) ? OPEN : w.style === "hedge" ? { sound: 0 } : {});
  return out;
}

const FT = 5;
export function foundryLights(lights: Light[], ppc: number) {
  return lights.map((l) => { const k = lightKind(l.kind); return {
    _id: uid(), name: k.name, x: Math.round(l.x * ppc), y: Math.round(l.y * ppc), elevation: 0, rotation: 0, walls: true, vision: false, hidden: false, levels: [] as string[],
    config: { bright: l.bright * FT, dim: l.dim * FT, color: l.color, alpha: 0.4, angle: 360, animation: { ...k.anim, reverse: false } },
  }; });
}

export interface TileSpec { src: string; name: string; x: number; y: number; w: number; h: number; rot: number; flip: boolean }
/** x und y meinen in v14 den Ankerpunkt, hier also die Mitte. Darum dreht sich das Tile auch um die Mitte. */
export function foundryTiles(tiles: TileSpec[], ppc: number) {
  return tiles.map((t, i) => ({
    _id: uid(), name: t.name, x: Math.round(t.x * ppc), y: Math.round(t.y * ppc), width: Math.round(t.w * ppc), height: Math.round(t.h * ppc), rotation: ((Math.round((t.rot * 180) / Math.PI) % 360) + 360) % 360,
    elevation: 0, sort: i, hidden: false, locked: false, levels: [] as string[], texture: { src: t.src, anchorX: 0.5, anchorY: 0.5, scaleX: t.flip ? -1 : 1, scaleY: 1 },
  }));
}

export function foundryScene(doc: MapDoc, ppc: number, imagePath: string, tiles: TileSpec[] = [], leaf?: (d: Door, len: number) => string | undefined) {
  const { w, h } = worldSize(doc.grid);
  return {
    name: doc.name,
    navigation: true,
    width: Math.round(w * ppc), height: Math.round(h * ppc),
    // Ohne Rand entsprechen Szenenkoordinaten genau den Bildpixeln.
    padding: 0,
    grid: { type: GRID_TYPE[doc.grid.kind], size: Math.round(ppc), style: "solidLines", thickness: 1, color: "#000000", alpha: 0.25, ...(doc.region ? { distance: doc.region.per, units: doc.region.unit } : { distance: FT, units: "ft" }) },
    // Auf Regionalkarten sollen alle die ganze Karte sehen, auch ohne Figur
    tokenVision: !doc.region,
    initialLevel: DEFAULT_LEVEL,
    levels: [{ _id: DEFAULT_LEVEL, name: "Ebene 1", elevation: { bottom: 0, top: 20 }, background: { src: imagePath, color: "#1b2328" } }],
    walls: foundryWalls(doc.walls, doc.doors, ppc, leaf && ((d, len) => (moves(d) ? leaf(d, len) : undefined))),
    lights: foundryLights(doc.lights ?? [], ppc),
    tiles: foundryTiles(tiles, ppc),
    environment: { darknessLevel: doc.dark ?? 0 },
    flags: {},
    _stats: { coreVersion: CORE },
  };
}
