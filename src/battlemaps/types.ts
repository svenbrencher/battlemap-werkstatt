/** Alle Weltkoordinaten sind in Feldern gemessen: 1 = ein Rasterfeld (5 ft). */
export type Pt = [number, number];
export type GridKind = "square" | "hexR" | "hexQ" | "none";
export type BaseLayer = "ground" | "static" | "objects" | "creatures";
/** Wege und Beschriftungen haben auf Regionalkarten eigene Ebenen. */
export type LayerId = BaseLayer | "routes" | "labels";
export interface LayerState { visible: boolean; locked: boolean }

export type TerrainId =
  | "rock" | "cave" | "flagstone" | "cobble" | "planks" | "dirt" | "grass" | "forest"
  | "sand" | "snow" | "water" | "swamp" | "lava" | "chasm"
  // Gelände der Regionalkarten
  | "sea" | "plain" | "steppe" | "desert" | "tundra" | "marsh" | "wood" | "taiga" | "hills" | "mount" | "waste"
  // Eigene Böden
  | `f-${string}`;

/** "erase" legt den Grundbelag der Karte wieder frei. */
export type Paint = TerrainId | "erase";

export type GroundOp =
  | { k: "stroke"; t: Paint; w: number; pts: Pt[] }
  | { k: "poly"; t: Paint; pts: Pt[]; holes?: Pt[][] }
  | { k: "cells"; t: Paint; cells: Pt[] };

export const WALL_STYLES = ["stone", "ruin", "wood", "drystone", "palisade", "fence", "iron", "cave", "hedge"] as const;
export type WallStyle = (typeof WALL_STYLES)[number];
/** low: halbhoch, also ein Hindernis, über das man hinwegsieht. */
export interface Wall { id: string; pts: Pt[]; closed: boolean; style: WallStyle; low?: boolean; /** Gesperrt: auswählbar, aber nicht zu verändern. */ lock?: boolean; /** Umschließt eine Aussparung in diesem Raum. */ in?: string }

export const LIGHT_KINDS = ["torch", "candle", "lantern", "fire", "embers", "magic", "fungus", "daylight"] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];
export interface Light { id: string; kind: LightKind; x: number; y: number; bright: number; dim: number; color: string;
  /** Element, zu dem das Licht gehört. Es wandert mit und verschwindet mit ihm. */
  item?: string }

export type DoorKind = "door" | "double" | "secret" | "grate" | "window" | "arch";
/** Türen hängen an einem Wandsegment und wandern mit der Wand mit. */
export interface Door { id: string; wall: string; seg: number; pos: number; len: number; kind: DoorKind; open: boolean }

export const LINKS = ["none", "auto", "up", "down", "both"] as const;
export type LinkKind = (typeof LINKS)[number];
export interface Item {
  id: string; def: string; layer: Exclude<BaseLayer, "ground">;
  x: number; y: number; s: number; rot: number; flip: boolean; label?: string;
  lock?: boolean;
  /** Elemente mit gleicher Kennung bilden eine Gruppe. */
  g?: string;
  /** Führt in ein anderes Geschoss. Fehlt: Der Name des Elements entscheidet. */
  link?: LinkKind;
}

export interface Grid { kind: GridKind; cols: number; rows: number; show: boolean }

export const ROUTE_KINDS = ["river", "road", "trail", "border", "sail"] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];
/** Flüsse laufen von der Quelle zur Mündung. w: Stärke 1 bis 4, nur bei Flüssen. */
export interface Route {
  id: string; kind: RouteKind; pts: Pt[]; w?: number; lock?: boolean;
  /** Umgestellte Flussübergänge dieser Straße, je Fluss und Querung. Fehlt einer: Straßen haben Brücken, Pfade Furten. */
  over?: Record<string, CrossKind>;
}
export const CROSS_KINDS = ["bridge", "ford", "none"] as const;
export type CrossKind = (typeof CROSS_KINDS)[number];
/** Kennzeichnet Regionalkarten. per: Strecke je Feld. */
export interface Region { per: number; unit: "km" | "mi"; bar: boolean }

export type MapStyle = "paint" | "parchment" | "moon" | "grim";

/** Tageszeit in Stunden, 0 bis 24. Alle weiteren Werte ersetzen die Vorgabe der Uhrzeit. */
export interface Sun { t: number; bright?: number; sat?: number; tint?: string; mix?: number; len?: number; dir?: number }

/** Was zu einem Geschoss gehört. */
export type LevelBody = Pick<MapDoc, "base" | "ground" | "walls" | "doors" | "items" | "lights" | "dark" | "sun">;
/** n: Lage im Gebäude, 0 ist das Ausgangsgeschoss. x und y: Platz in der Anordnung nebeneinander. body fehlt beim gezeigten Geschoss. */
export interface Level { id: string; name?: string; n: number; x: number; y: number; body?: LevelBody }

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
  sun?: Sun;
  /** Weiche der Übergänge zwischen Böden, 0 bis 2. Fehlt: Battlemaps 0, Regionalkarten 1. */
  soft?: number;
  /** Geschosse und das gerade gezeigte. Fehlt bei einfachen Karten. */
  levels?: Level[];
  level?: string;
  layers: Record<BaseLayer, LayerState> & Partial<Record<"routes" | "labels", LayerState>>;
}

export const LAYERS: { id: LayerId; name: string; hint: string }[] = [
  { id: "creatures", name: "Kreaturen", hint: "Figuren und Gegner" },
  { id: "objects", name: "Bewegliche Objekte", hint: "Möbel, Kisten, Fässer" },
  { id: "static", name: "Statische Elemente", hint: "Wände, Türen, Felsen, Bäume" },
  { id: "ground", name: "Untergrund", hint: "Böden, Wasser, Gelände" },
];

const REGION_LAYERS: typeof LAYERS = [
  { id: "creatures", name: "Reisegruppe", hint: "Figuren und Gegner" },
  { id: "labels", name: "Beschriftungen", hint: "Titel, Namen, Ortsnamen" },
  { id: "static", name: "Orte und Symbole", hint: "Städte, Burgen, Kompass" },
  { id: "routes", name: "Straßen und Wege", hint: "Straßen, Pfade, Grenzen, Seewege" },
  { id: "ground", name: "Gelände", hint: "Land, Meer, Wälder, Berge, Flüsse" },
];
export const layersOf = (d: MapDoc) => (d.region ? REGION_LAYERS : LAYERS);
export const layerState = (d: MapDoc, l: LayerId): LayerState => d.layers[l] ?? { visible: true, locked: false };
/** Freie Schrift liegt auf der Ebene der Beschriftungen, auch in Karten, die noch keine solche Ebene kannten. */
export const layerOf = (i: Pick<Item, "def" | "layer">): LayerId => (i.def.startsWith("t-") ? "labels" : i.layer);
export const softOf = (d: MapDoc) => d.soft ?? (d.region ? 1 : 0);

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** 16 Zeichen, alphanumerisch: dasselbe Format, das Foundry für IDs verlangt. */
export function uid(): string {
  const r = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(r, (b) => ABC[b % 62]).join("");
}
