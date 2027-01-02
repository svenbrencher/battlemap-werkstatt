import { tr } from "../shared/i18n";
import { worldSize } from "./grid";
import { lightKind, seeThrough } from "./lights";
import { uid, type Door, type GridKind, type Light, type MapDoc, type Pt, type Wall } from "./types";
import { moves } from "./render";
import { outline, type Stair } from "./stairs";
import { cutSegment, doorPose, segments, type DoorPose } from "./walls";

/*
 * Szenendaten für Foundry VTT v14 (geprüft gegen die Typdefinitionen von Build 14.371).
 * Seit v14 liegt das Kartenbild auf einer Ebene ("Level") statt direkt auf der Szene.
 */
const CORE = "14.371";
const DEFAULT_LEVEL = "defaultLevel0000";
const GRID_TYPE: Record<GridKind, number> = { none: 0, square: 1, hexR: 2, hexQ: 4 };

/** Höhe eines Geschosses in Fuß. */
const STOREY = 10;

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

/** Eine Figur: x, y ist die Mitte in Feldern, size die Kantenlänge in Feldern. actor: Kürzel, unter dem das Makro den Akteur kennt. */
export interface TokenSpec { src: string; name: string; actor: string; x: number; y: number; size: number; rot: number; flip: boolean; side: -1 | 0 | 1; hidden: boolean }
const LONG = 2 / Math.sqrt(3);
/** Anders als bei Tiles meinen x und y beim Token die linke obere Ecke, und die Größe zählt in Feldern. Foundry kennt dort nur halbe Schritte. */
export function foundryTokens(tokens: TokenSpec[], ppc: number, kind: GridKind, level = DEFAULT_LEVEL, elevation = 0) {
  return tokens.map((t) => {
    const n = Math.max(0.5, Math.round(t.size * 2) / 2), far = (n < 1 ? n : 0.75 * (n - 1) + 1) * LONG, w = kind === "hexQ" ? far : n, h = kind === "hexR" ? far : n;
    return { _id: uid(), name: t.name, x: Math.round((t.x - w / 2) * ppc), y: Math.round((t.y - h / 2) * ppc), width: n, height: n, elevation, level, rotation: ((Math.round((t.rot * 180) / Math.PI) % 360) + 360) % 360, hidden: t.hidden, disposition: t.side,
      actorId: `@@akteur:${t.actor}`, actorLink: false, texture: { src: t.src, scaleX: t.flip ? -1 : 1, scaleY: 1 } };
  });
}

export function foundryScene(doc: MapDoc, ppc: number, imagePath: string, tiles: TileSpec[] = [], leaf?: (d: Door, len: number) => string | undefined, tokens: TokenSpec[] = []) {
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
    tokens: foundryTokens(tokens, ppc, doc.grid.kind),
    environment: { darknessLevel: doc.dark ?? 0 },
    flags: {},
    _stats: { coreVersion: CORE },
  };
}

export interface Floor { doc: MapDoc; name: string; src: string; tiles: TileSpec[]; tokens?: TokenSpec[] }
/**
 * Alle Geschosse übereinander in einer Szene, von unten nach oben. Jedes ist eine Ebene mit eigenem Bild, eigenen Wänden, Lichtern und Tiles.
 * Die Ebenen sehen einander nicht, weil jedes Bild die ganze Fläche deckt. ground: Lage des Ausgangsgeschosses.
 * Treppen sind Regionen mit „Change Level“. Sie liegen im Höhenband des unteren Geschosses und reichen mit topInclusive bis auf den Boden des oberen, so gehen sie in beide Richtungen.
 */
export function foundryStack(floors: Floor[], ground: number, links: Stair[], name: string, ppc: number, leaf?: (doc: MapDoc, d: Door, len: number) => string | undefined) {
  const first = floors[0].doc, { w, h } = worldSize(first.grid), dark = Math.min(...floors.map((f) => f.doc.dark ?? 0));
  const ids = floors.map((_, k) => (k === ground ? DEFAULT_LEVEL : uid())), base = (k: number) => (k - ground) * STOREY, walls: FoundryWall[] = [], lights: object[] = [], tiles: object[] = [], tokens: object[] = [];
  floors.forEach((f, k) => {
    const on = { levels: [ids[k]] }, up = { ...on, elevation: base(k) };
    walls.push(...foundryWalls(f.doc.walls, f.doc.doors, ppc, leaf && ((d, len) => (moves(d) ? leaf(f.doc, d, len) : undefined))).map((x) => ({ ...x, ...on })));
    lights.push(...foundryLights(f.doc.lights ?? [], ppc).map((x) => ({ ...x, ...up }))); tiles.push(...foundryTiles(f.tiles, ppc).map((x) => ({ ...x, ...up })));
    tokens.push(...foundryTokens(f.tokens ?? [], ppc, first.grid.kind, ids[k], base(k)));
  });
  const region = (label: string, color: string, levels: string[], low: number, high: number, topInclusive: boolean, shapes: Pt[][], type: string, system: object) => ({
    _id: uid(), name: label, color, levels, elevation: { bottom: low, top: high, topInclusive }, shapes: shapes.map((p) => ({ type: "polygon", points: p.flatMap(([x, y]) => [Math.round(x * ppc), Math.round(y * ppc)]) })),
    behaviors: [{ _id: uid(), name: "", type, system, disabled: false }],
  });
  const regions = links.map((s) => {
    const seen = new Set<string>(), shapes = s.parts.map(outline).filter((p) => { const k = p.map(([x, y]) => `${Math.round(x * 20)},${Math.round(y * 20)}`).sort().join(); return !seen.has(k) && seen.add(k); });
    return region(`${tr(s.name)}: ${floors.slice(s.low, s.high + 1).map((f) => f.name).join(" – ")}`, "#8ecbff", ids.slice(s.low, s.high + 1), base(s.low), base(s.high), true, shapes, "changeLevel", {});
  });
  // Die Szene kennt nur eine Dunkelheit. Dunklere Geschosse bekommen ihre eigene über eine Region.
  floors.forEach((f, k) => { const own = f.doc.dark ?? 0; if (own > dark + 0.005) regions.push(region(`${tr("Dunkelheit")}: ${f.name}`, "#3d3a5c", [ids[k]], base(k), base(k + 1), false, [[[0, 0], [w, 0], [w, h], [0, h]]], "adjustDarknessLevel", { mode: 0, modifier: Math.round(own * 100) / 100 })); });
  return { ...foundryScene({ ...first, name, walls: [], doors: [], lights: [], dark }, ppc, ""),
    levels: floors.map((f, k) => ({ _id: ids[k], name: f.name, sort: k, elevation: { bottom: base(k), top: base(k + 1) }, background: { src: f.src, color: "#1b2328" }, visibility: { levels: [] as string[] } })), walls, lights, tiles, tokens, regions };
}

/** Kürzt eine Strecke auf das Rechteck von 0,0 bis w,h. */
function clip([x0, y0, x1, y1]: FoundryWall["c"], w: number, h: number): FoundryWall["c"] | null {
  let a = 0, b = 1; const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0], [dx, w - x0], [-dy, y0], [dy, h - y0]]) { if (!p) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) a = Math.max(a, t); else b = Math.min(b, t); }
  return a < b ? [Math.round(x0 + a * dx), Math.round(y0 + a * dy), Math.round(x0 + b * dx), Math.round(y0 + b * dy)] : null;
}
export interface Board { doc: MapDoc; x: number; y: number; tiles: TileSpec[]; tokens?: TokenSpec[] }
/** Mehrere Geschosse nebeneinander in einer Szene. Eine Wand um jedes verhindert, dass Figuren oder Licht hinüberreichen. */
export function foundryBoards(boards: Board[], size: { w: number; h: number }, name: string, dark: number, ppc: number, imagePath: string, leaf?: (doc: MapDoc, d: Door, len: number) => string | undefined) {
  const first = boards[0].doc, seen = new Set<string>(), { w, h } = worldSize(first.grid), W = Math.round(w * ppc), H = Math.round(h * ppc), walls: FoundryWall[] = [], lights: Light[] = [], tiles: TileSpec[] = [], tokens: TokenSpec[] = [];
  const inside = (o: { x: number; y: number }) => o.x >= 0 && o.y >= 0 && o.x <= w && o.y <= h;
  for (const b of boards) {
    const ox = Math.round(b.x * ppc), oy = Math.round(b.y * ppc), at = ([x0, y0, x1, y1]: FoundryWall["c"]): FoundryWall["c"] => [x0 + ox, y0 + oy, x1 + ox, y1 + oy];
    for (const q of foundryWalls(b.doc.walls, b.doc.doors, ppc, leaf && ((d, len) => (moves(d) ? leaf(b.doc, d, len) : undefined)))) {
      const c = q.door ? (inside({ x: (q.c[0] + q.c[2]) / 2 / ppc, y: (q.c[1] + q.c[3]) / 2 / ppc }) ? q.c : null) : clip(q.c, W, H); if (c && (c[0] !== c[2] || c[1] !== c[3])) walls.push({ ...q, c: at(c) });
    }
    for (const c of [[0, 0, W, 0], [W, 0, W, H], [0, H, W, H], [0, 0, 0, H]] as FoundryWall["c"][]) { const e = at(c), k = e.join(); if (!seen.has(k)) { seen.add(k); walls.push({ _id: uid(), c: e, light: 20, move: 20, sight: 20, sound: 20, dir: 0, door: 0, ds: 0, levels: [] }); } }
    lights.push(...(b.doc.lights ?? []).filter(inside).map((l) => ({ ...l, x: l.x + b.x, y: l.y + b.y }))); tiles.push(...b.tiles.filter(inside).map((t) => ({ ...t, x: t.x + b.x, y: t.y + b.y }))); tokens.push(...(b.tokens ?? []).filter(inside).map((t) => ({ ...t, x: t.x + b.x, y: t.y + b.y })));
  }
  const empty: MapDoc = { ...first, name, walls: [], doors: [], lights: [], dark };
  return { ...foundryScene(empty, ppc, imagePath, tiles, undefined, tokens), width: Math.round(size.w * ppc), height: Math.round(size.h * ppc), walls, lights: foundryLights(lights, ppc) };
}
