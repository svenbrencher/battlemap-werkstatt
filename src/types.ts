/** Alle Weltkoordinaten sind in Feldern gemessen: 1 = ein Rasterfeld (5 ft). */
export type Pt = [number, number];
export type GridKind = "square" | "hexR" | "hexQ" | "none";
export type LayerId = "ground" | "static" | "objects" | "creatures";

export type TerrainId =
  | "rock" | "cave" | "flagstone" | "cobble" | "planks" | "dirt" | "grass" | "forest"
  | "sand" | "snow" | "water" | "swamp" | "lava" | "chasm";

/** "erase" legt den Grundbelag der Karte wieder frei. */
export type Paint = TerrainId | "erase";

export type GroundOp =
  | { k: "stroke"; t: Paint; w: number; pts: Pt[] }
  | { k: "poly"; t: Paint; pts: Pt[] }
  | { k: "cells"; t: Paint; cells: Pt[] };

export type WallStyle = "stone" | "wood" | "cave" | "hedge";
export interface Wall { id: string; pts: Pt[]; closed: boolean; style: WallStyle }

export type DoorKind = "door" | "double" | "secret" | "grate" | "window" | "arch";
/** Türen hängen an einem Wandsegment und wandern mit der Wand mit. */
export interface Door { id: string; wall: string; seg: number; pos: number; len: number; kind: DoorKind; open: boolean }

export interface Item {
  id: string; def: string; layer: Exclude<LayerId, "ground">;
  x: number; y: number; s: number; rot: number; flip: boolean; label?: string;
}

export interface Grid { kind: GridKind; cols: number; rows: number; show: boolean }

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
  layers: Record<LayerId, { visible: boolean; locked: boolean }>;
}

export const LAYERS: { id: LayerId; name: string; hint: string }[] = [
  { id: "creatures", name: "Kreaturen", hint: "Figuren und Gegner" },
  { id: "objects", name: "Bewegliche Objekte", hint: "Möbel, Kisten, Fässer" },
  { id: "static", name: "Statische Elemente", hint: "Wände, Türen, Felsen, Bäume" },
  { id: "ground", name: "Untergrund", hint: "Böden, Wasser, Gelände" },
];

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** 16 Zeichen, alphanumerisch: dasselbe Format, das Foundry für IDs verlangt. */
export function uid(): string {
  const r = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(r, (b) => ABC[b % 62]).join("");
}
