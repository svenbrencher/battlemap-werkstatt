import { PROPS } from "./props";
import { TERRAINS } from "./textures";
import type { MapDoc } from "./types";

export interface Saved { id: string; name: string; updated: number; doc: MapDoc; thumb: string }

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open("battlemap-werkstatt", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("maps", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbp = null; no(r.error); };
  }));
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = (await db()).transaction("maps", mode), r = f(t.objectStore("maps"));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error); });
}
export const listMaps = async () => (await tx<Saved[]>("readonly", (s) => s.getAll())).sort((a, b) => b.updated - a.updated);
export const saveMap = (m: Saved) => tx("readwrite", (s) => s.put(m));
export const deleteMap = (id: string) => tx("readwrite", (s) => s.delete(id));

/** Prüft eine Kartendatei gründlich genug, dass eine kaputte Datei den Editor nicht blockiert. */
export function parseMap(text: string): MapDoc {
  const bad = () => new Error("Das ist keine Kartendatei aus der Battlemap-Werkstatt.");
  let d: MapDoc;
  try { d = JSON.parse(text); } catch { throw bad(); }
  const num = (...v: unknown[]) => v.every((x) => typeof x === "number" && Number.isFinite(x));
  const pts = (p: unknown) => Array.isArray(p) && p.length > 0 && p.every((q) => Array.isArray(q) && q.length === 2 && num(...q));
  const t = new Set<string>([...TERRAINS.map((x) => x.id), "erase"]), defs = new Set(PROPS.map((p) => p.id));
  const ok = d && d.version === 1 && typeof d.id === "string" && typeof d.name === "string" && num(d.updated, d.created)
    && d.grid && ["square", "hexR", "hexQ", "none"].includes(d.grid.kind) && num(d.grid.cols, d.grid.rows) && d.grid.cols >= 1 && d.grid.rows >= 1 && d.grid.cols <= 200 && d.grid.rows <= 200
    && d.base !== ("erase" as string) && t.has(d.base)
    && Array.isArray(d.ground) && d.ground.every((o) => t.has(o.t) && (o.k === "cells" ? pts(o.cells) : o.k === "stroke" ? pts(o.pts) && num(o.w) : o.k === "poly" && pts(o.pts)))
    && Array.isArray(d.walls) && d.walls.every((w) => pts(w.pts) && ["stone", "wood", "cave", "hedge"].includes(w.style))
    && Array.isArray(d.doors) && d.doors.every((x) => num(x.seg, x.pos, x.len) && ["door", "double", "secret", "grate", "window", "arch"].includes(x.kind))
    && Array.isArray(d.items) && d.items.every((i) => num(i.x, i.y, i.s, i.rot))
    && d.layers && (["ground", "static", "objects", "creatures"] as const).every((l) => d.layers[l]);
  if (!ok) throw bad();
  d.items = d.items.filter((i) => defs.has(i.def));
  return d;
}
