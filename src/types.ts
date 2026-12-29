/** Alle Weltkoordinaten sind in Feldern gemessen: 1 = ein Rasterfeld (5 ft). */
export type Pt = [number, number];
export type GridKind = "square" | "hexR" | "hexQ" | "none";
export type LayerId = "ground" | "static" | "objects" | "creatures";

export type TerrainId =
  | "rock" | "cave" | "flagstone" | "cobble" | "planks" | "dirt" | "grass" | "forest"
  | "sand" | "snow" | "water" | "swamp" | "lava" | "chasm"
  // Gelände der Regionalkarten
  | "sea" | "plain" | "steppe" | "desert" | "tundra" | "marsh" | "wood" | "taiga" | "hills" | "mount" | "waste";

/** "erase" legt den Grundbelag der Karte wieder frei. */
export type Paint = TerrainId | "erase";

export type GroundOp =
  | { k: "stroke"; t: Paint; w: number; pts: Pt[] }
  | { k: "poly"; t: Paint; pts: Pt[]; holes?: Pt[][] }
  | { k: "cells"; t: Paint; cells: Pt[] };

export const WALL_STYLES = ["stone", "ruin", "wood", "drystone", "palisade", "fence", "iron", "cave", "hedge"] as const;
export type WallStyle = (typeof WALL_STYLES)[number];
/** low: halbhoch, also ein Hindernis, über das man hinwegsieht. */
export interface Wall { id: string; pts: Pt[]; closed: boolean; style: WallStyle; low?: boolean }

export const LIGHT_KINDS = ["torch", "candle", "lantern", "fire", "embers", "magic", "fungus", "daylight"] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];
export interface Light { id: string; kind: LightKind; x: number; y: number; bright: number; dim: number; color: string }

export type DoorKind = "door" | "double" | "secret" | "grate" | "window" | "arch";
/** Türen hängen an einem Wandsegment und wandern mit der Wand mit. */
export interface Door { id: string; wall: string; seg: number; pos: number; len: number; kind: DoorKind; open: boolean }

export interface Item {
  id: string; def: string; layer: Exclude<LayerId, "ground">;
  x: number; y: number; s: number; rot: number; flip: boolean; label?: string;
}

export interface Grid { kind: GridKind; cols: number; rows: number; show: boolean }

export const ROUTE_KINDS = ["river", "road", "trail", "border", "sail"] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];
/** Flüsse laufen von der Quelle zur Mündung. w: Stärke 1 bis 4, nur bei Flüssen. */
export interface Route { id: string; kind: RouteKind; pts: Pt[]; w?: number }
/** Kennzeichnet Regionalkarten. per: Strecke je Feld. */
export interface Region { per: number; unit: "km" | "mi"; bar: boolean }

export type MapStyle = "paint" | "parchment" | "moon" | "grim";

export interface MapDoc {
  version: 1;
  id: string; name: string; preset: string; created: number; updated: number;
  grid: Grid;
  base: TerrainId;
  style?: MapStyle;
  ground: GroundOp[];
  walls: Wall[];
  doors: Door[];
  items: Item[];
  region?: Region;
  routes?: Route[];
  /** Fehlt bei Karten aus älteren Fassungen. */
  lights?: Light[];
  /** Dunkelheit der Szene, 0 bis 1. */
  dark?: number;
  layers: Record<LayerId, { visible: boolean; locked: boolean }>;
}

export const LAYERS: { id: LayerId; name: string; hint: string }[] = [
  { id: "creatures", name: "Kreaturen", hint: "Figuren und Gegner" },
  { id: "objects", name: "Bewegliche Objekte", hint: "Möbel, Kisten, Fässer" },
  { id: "static", name: "Statische Elemente", hint: "Wände, Türen, Felsen, Bäume" },
  { id: "ground", name: "Untergrund", hint: "Böden, Wasser, Gelände" },
];

const REGION_NAMES: Partial<Record<LayerId, [string, string]>> = { creatures: ["Reisegruppe", "Figuren und Gegner"], static: ["Orte, Wege und Namen", "Städte, Straßen, Grenzen, Schrift"], ground: ["Gelände", "Land, Meer, Wälder, Berge, Flüsse"] };
export const layersOf = (d: MapDoc) => LAYERS.map((l) => { const n = d.region && REGION_NAMES[l.id]; return n ? { ...l, name: n[0], hint: n[1] } : l; });

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** 16 Zeichen, alphanumerisch: dasselbe Format, das Foundry für IDs verlangt. */
export function uid(): string {
  const r = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(r, (b) => ABC[b % 62]).join("");
}
