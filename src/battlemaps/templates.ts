import { lookTag } from "./looks";
import { bounds, type Body } from "./parcel";
import { drawScene, previewOp } from "./render";
import { deleteTemplate, listTemplates, parseMap, putTemplates } from "./store";
import type { MapDoc } from "./types";

/** Eine wiederverwendbare Objektvorlage. Ihre Koordinaten beginnen auf einer Rasterecke nahe null. */
export interface Template extends Body { id: string; name: string; at: number; region?: boolean }
export const templates = new Map<string, Template>();
export const isTemplate = (id: string | null | undefined): id is string => !!id && id.startsWith("v-");

const shell = (t: Body & { region?: boolean }): MapDoc => { const on = { visible: true, locked: false }; return { version: 1, id: "v", name: "v", preset: "", created: 0, updated: 0, base: "grass", grid: { kind: "none", cols: 10, rows: 10, show: false }, ground: t.ground, walls: t.walls, doors: t.doors, items: t.items, lights: t.lights, ...(t.region ? { region: { per: 1, unit: "km", bar: false } } : {}), layers: { ground: on, static: on, objects: on, creatures: on } }; };
/** Prüft eine Vorlage aus Sicherung oder Sync mit denselben Regeln wie eine Karte. */
export function parseTemplate(x: unknown): Template | null {
  const t = x as Template | null; if (!t || typeof t.id !== "string" || !/^v-[A-Za-z0-9]{16}$/.test(t.id) || typeof t.name !== "string" || !t.name || t.name.length > 80 || typeof t.at !== "number") return null;
  try { const d = parseMap(JSON.stringify(shell(t))); if (d.ground.some((o) => o.k === "cells")) return null; const known = new Set(d.walls.map((w) => w.id));
    return { id: t.id, name: t.name, at: t.at, ...(t.region === true ? { region: true } : {}), items: d.items, walls: d.walls, doors: d.doors.filter((o) => known.has(o.wall)), lights: d.lights ?? [], ground: d.ground }; } catch { return null; }
}
export async function loadTemplates() { templates.clear(); for (const t of await listTemplates()) templates.set(t.id, t); }
export async function saveTemplate(t: Template) { await putTemplates([t]); templates.set(t.id, t); }
export async function removeTemplate(id: string, bySync = false) { await deleteTemplate(id, bySync); templates.delete(id); }

const pics = new Map<string, HTMLCanvasElement>();
export function templatePic(t: Template, size = 144): HTMLCanvasElement {
  const key = `${t.id}|${t.at}|${lookTag()}`; let src = pics.get(key);
  if (!src) {
    const b = bounds(t), m = 0.35, w = b[2] - b[0] + m * 2, h = b[3] - b[1] + m * 2, k = 288 / Math.max(w, h, 1.2), d = shell(t); src = document.createElement("canvas"); src.width = src.height = 288;
    const c = src.getContext("2d")!; c.setTransform(k, 0, 0, k, 144 - ((b[0] + b[2]) / 2) * k, 144 - ((b[1] + b[3]) / 2) * k);
    for (const o of t.ground) if (o.t !== "erase") previewOp(c, o, d, k);
    drawScene(c, d, { grid: false, secret: true, static: true, objects: true, creatures: true }, [b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1], k);
    if (pics.size > 80) pics.clear(); pics.set(key, src);
  }
  const o = document.createElement("canvas"); o.width = o.height = size; const c = o.getContext("2d")!; c.imageSmoothingQuality = "high"; c.drawImage(src, 0, 0, size, size); return o;
}
