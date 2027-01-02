import { markGone } from "../shared/sync";
import { parseSun } from "./sun";
import type { Asset } from "./assets";
import type { Template } from "./templates";
import type { LookRecord } from "./looks";
import { readLevels } from "./levels";
import { isOwn, PROPS } from "./props";
import { isTerrain } from "./textures";
import { LINKS, LIGHT_KINDS, CROSS_KINDS, ROUTE_KINDS, WALL_STYLES, type MapDoc } from "./types";

export interface Saved { id: string; name: string; updated: number; doc: MapDoc; thumb: string; /** Stil, in dem das Vorschaubild gezeichnet ist. Bleibt auf dem Gerät. */ look?: string }

/** Karte ohne Vorschaubild. Die Startseite der Battlemap-Werkstatt zeichnet es nach, sobald der vermerkte Stil nicht passt. */
export const blankCard = (doc: MapDoc): Saved => ({ id: doc.id, name: doc.name, updated: doc.updated, doc, thumb: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", look: "?" });

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open("battlemap-werkstatt", 4);
    r.onupgradeneeded = () => { for (const s of ["maps", "assets", "looks", "templates"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: "id" }); };
    r.onsuccess = () => {
      // Ein zweiter, neuerer Tab darf die Datenbank aktualisieren, statt an diesem hier hängen zu bleiben
      r.result.onversionchange = () => { r.result.close(); dbp = null; };
      ok(r.result);
    };
    r.onblocked = () => no(new Error("Die Werkstatt ist noch in einem anderen Tab offen."));
    r.onerror = () => { dbp = null; no(r.error); };
  }));
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>, name = "maps"): Promise<T> {
  const t = (await db()).transaction(name, mode), r = f(t.objectStore(name));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error); });
}
export const listMaps = async () => (await tx<Saved[]>("readonly", (s) => s.getAll())).sort((a, b) => b.updated - a.updated);
export const getMap = (id: string) => tx<Saved | undefined>("readonly", (s) => s.get(id));
export const getAsset = (id: string) => tx<Asset | undefined>("readonly", (s) => s.get(id), "assets");
export const saveMap = (m: Saved) => tx("readwrite", (s) => s.put(m));

export async function deleteMap(id: string, bySync = false) { await tx("readwrite", (s) => s.delete(id)); if (!bySync) markGone(`karten/${id}.json`); }

export const listAssets = () => tx<Asset[]>("readonly", (s) => s.getAll(), "assets");
export async function deleteAsset(id: string, bySync = false) { await tx("readwrite", (s) => s.delete(id), "assets"); if (!bySync) markGone(`elemente/${id}.json`); }
/* Stile und ihre Bilder liegen in einem Speicher: „s-…“ ist der Stil, „s-…_element“ ein Bild davon. */
export const getLook = (id: string) => tx<LookRecord | undefined>("readonly", (s) => s.get(id), "looks");
export const listLooks = () => tx<LookRecord[]>("readonly", (s) => s.getAll(), "looks");
export const lookKeys = async () => (await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys(), "looks")) as string[];
export const skinsOf = (look: string) => tx<LookRecord[]>("readonly", (s) => s.getAll(IDBKeyRange.bound(`${look}_`, `${look}_\uffff`)), "looks");
export async function putLooks(list: LookRecord[]) { if (list.length) await tx("readwrite", (s) => list.map((a) => s.put(a))[list.length - 1], "looks"); }
export async function deleteLooks(ids: string[], bySync = false) { if (!ids.length) return; await tx("readwrite", (s) => ids.map((i) => s.delete(i))[ids.length - 1], "looks"); if (!bySync) for (const i of ids) markGone(`stile/${i}.json`); }
export const listTemplates = async () => (await tx<Template[]>("readonly", (s) => s.getAll(), "templates")).sort((a, b) => b.at - a.at);
export const getTemplate = (id: string) => tx<Template | undefined>("readonly", (s) => s.get(id), "templates");
export async function putTemplates(list: Template[]) { if (list.length) await tx("readwrite", (s) => list.map((a) => s.put(a))[list.length - 1], "templates"); }
export async function deleteTemplate(id: string, bySync = false) { await tx("readwrite", (s) => s.delete(id), "templates"); if (!bySync) markGone(`vorlagen/${id}.json`); }
/** Alle oder keines: ein halbes Set wäre schwer zu bemerken. */
export async function putAssets(list: Asset[]) {
  if (list.length) await tx("readwrite", (s) => list.map((a) => s.put(a))[list.length - 1], "assets");
}

/** Schreibt eine Sicherung zurück, alles oder nichts. */
export async function putAll(d: { maps: Saved[]; assets: Asset[]; looks: LookRecord[]; templates: Template[] }) {
  const names = ["maps", "assets", "looks", "templates"] as const, t = (await db()).transaction(names, "readwrite");
  const end = new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });
  for (const n of names) for (const x of d[n]) t.objectStore(n).put(x);
  await end;
}

export async function clearAll() {
  const names = ["maps", "assets", "looks", "templates"], t = (await db()).transaction(names, "readwrite");
  await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); for (const n of names) t.objectStore(n).clear(); });
}

/** Prüft eine Kartendatei gründlich genug, dass eine kaputte Datei den Editor nicht blockiert. */
export function parseMap(text: string): MapDoc {
  const bad = () => new Error("Das ist keine Kartendatei aus der Battlemap-Werkstatt.");
  let d: MapDoc;
  try { d = JSON.parse(text); } catch { throw bad(); }
  if (d?.grid && Number(d.version) > 1) throw new Error("Diese Karte stammt aus einer neueren Fassung der App. Lade die Seite neu und versuche es noch einmal.");
  const top = inspect(d, bad); try { return readLevels(top, (x) => inspect(x, bad)); } catch { throw bad(); }
}
function inspect(d: MapDoc, bad: () => Error): MapDoc {
  const num = (...v: unknown[]) => v.every((x) => typeof x === "number" && Number.isFinite(x));
  const pts = (p: unknown) => Array.isArray(p) && p.length > 0 && p.every((q) => Array.isArray(q) && q.length === 2 && num(...q));
  const t = { has: (x: unknown) => x === "erase" || isTerrain(x) }, defs = new Set(PROPS.map((p) => p.id));
  const ok = d && d.version === 1 && typeof d.id === "string" && typeof d.name === "string" && num(d.updated, d.created)
    && d.grid && ["square", "hexR", "hexQ", "none"].includes(d.grid.kind) && num(d.grid.cols, d.grid.rows) && d.grid.cols >= 1 && d.grid.rows >= 1 && d.grid.cols <= 200 && d.grid.rows <= 200
    && d.base !== ("erase" as string) && t.has(d.base)
    && Array.isArray(d.ground) && d.ground.every((o) => t.has(o.t) && (o.k === "cells" ? pts(o.cells) : o.k === "stroke" ? pts(o.pts) && num(o.w) : o.k === "poly" && pts(o.pts) && (o.holes === undefined || (Array.isArray(o.holes) && o.holes.every(pts)))))
    && Array.isArray(d.walls) && d.walls.every((w) => pts(w.pts) && WALL_STYLES.includes(w.style))
    && Array.isArray(d.doors) && d.doors.every((x) => num(x.seg, x.pos, x.len) && ["door", "double", "secret", "grate", "window", "arch"].includes(x.kind))
    && Array.isArray(d.items) && d.items.every((i) => num(i.x, i.y, i.s, i.rot))
    && d.layers && (["ground", "static", "objects", "creatures"] as const).every((l) => d.layers[l]);
  if (!ok) throw bad();
  d.lights = (Array.isArray(d.lights) ? d.lights : []).filter((l) => l && typeof l.id === "string" && LIGHT_KINDS.includes(l.kind) && num(l.x, l.y, l.bright, l.dim) && l.dim > 0 && l.dim <= 100 && l.bright >= 0 && l.bright <= l.dim && /^#[0-9a-f]{6}$/i.test(l.color));
  d.dark = num(d.dark) ? Math.max(0, Math.min(1, d.dark!)) : 0;
  const g = d.region; if (g && !(num(g.per) && g.per > 0 && ["km", "mi"].includes(g.unit))) d.region = { per: 10, unit: "km", bar: true };
  if (d.routes) d.routes = (Array.isArray(d.routes) ? d.routes : []).filter((r) => r && typeof r.id === "string" && ROUTE_KINDS.includes(r.kind) && pts(r.pts) && r.pts.length > 1);
  for (const r of d.routes ?? []) if (r.over !== undefined) { const o = Object.entries(r.over && typeof r.over === "object" ? r.over : {}).filter(([, k]) => CROSS_KINDS.includes(k)); if (o.length) r.over = Object.fromEntries(o); else delete r.over; }
  if (d.style && !["paint", "parchment", "moon", "grim"].includes(d.style)) delete d.style;
  d.items = d.items.filter((i) => defs.has(i.def) || isOwn(i.def));
  const sun = parseSun(d.sun); if (sun) d.sun = sun; else delete d.sun;
  if (d.soft !== undefined && ![0, 1, 2].includes(d.soft)) delete d.soft;
  for (const l of ["routes", "labels"] as const) { const s = d.layers[l]; if (s !== undefined && (typeof s?.visible !== "boolean" || typeof s.locked !== "boolean")) delete d.layers[l]; }
  for (const l of d.lights) if (l.item !== undefined && typeof l.item !== "string") delete l.item;
  for (const o of [...d.items, ...d.walls, ...(d.routes ?? [])]) if (o.lock !== undefined && o.lock !== true) delete o.lock;
  for (const w of d.walls) if (w.in !== undefined && typeof w.in !== "string") delete w.in;
  for (const i of d.items) if (i.link !== undefined && !LINKS.includes(i.link)) delete i.link;
  for (const i of d.items) if (i.g !== undefined && typeof i.g !== "string") delete i.g;
  for (const i of d.items) if (i.label !== undefined && typeof i.label !== "string") delete i.label;
  return d;
}
