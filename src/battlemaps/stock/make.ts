import { LAYERS, catOf } from "../taxonomy";
import type { PropDef } from "../props";
import type { LightKind } from "../types";
import type { C } from "./draw";

/** Ein Element der Bibliothek. Die Ablage ergibt sich aus der Unterablage. */
export const E = (id: string, name: string, sub: string, themes: string, w: number, h: number, tall: number, draw: (c: C) => void, glow?: LightKind): PropDef => {
  const cat = catOf(sub)!; return { id, name, cat, sub, themes: themes.split(" ").filter(Boolean), layer: LAYERS[cat] ?? "objects", w, h, tall, draw, ...(glow ? { glow } : {}) };
};
