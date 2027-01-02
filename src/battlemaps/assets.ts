import { levelDocs } from "./levels";
import { catOf, LAYERS, modernCat, OLD_CATEGORIES } from "./taxonomy";
import { CATEGORIES, dropOwn, REGION_CATEGORIES, setOwn, type Category } from "./props";
import { forgetElement } from "./looks";
import { dropFloor, FLOOR_CATEGORIES, isOwnFloor, setFloor } from "./textures";
import { deleteAsset, listAssets, putAssets } from "./store";
import type { Item, MapDoc } from "./types";

/**
 * Ein eigenes Bibliothekselement. Elemente eines Imports teilen sich ein Set. Böden beginnen mit „f-“; w und h sind
 * dann die Fläche in Feldern, nach der sich das Muster wiederholt.
 */
export interface Asset {
  id: string; set: string; setName: string; name: string; cat: Category; w: number; h: number; src: string; created: number;
  tags?: string[];
  /** Nur bei eigenen Ablagen nötig, sonst ergibt sich die Ebene aus der Kategorie. */
  layer?: Item["layer"];
  /** Nur bei Böden: gerade Kante wie bei Platten statt unregelmäßiger wie bei Wiese. */
  straight?: boolean;
}

export const assets = new Map<string, Asset>();
const LAYER: Record<string, Item["layer"]> = { ...LAYERS, Orte: "static", Landschaft: "static", Schrift: "static", Natur: "static" };
/** Die Ablage am Element darf auch eine Unterablage sein. Gespeichert bleibt, was dort steht, gezeigt wird die heutige Einordnung. */
export const placeOf = (a: Asset): { cat: Category; sub?: string } => { const c = catOf(a.cat); return c ? { cat: c, sub: a.cat } : { cat: isOwnFloor(a.id) ? a.cat : modernCat(a.cat, a.name) }; };
export const catNow = (a: Asset) => { const p = placeOf(a); return p.sub ?? p.cat; };
export const standard = (c: string) => CATEGORIES.includes(c) || REGION_CATEGORIES.includes(c) || !!catOf(c);

export const layerFor = (a: Asset): Item["layer"] => a.layer ?? LAYER[placeOf(a).cat] ?? "objects";
/** Kontur in einem dunklen Ton des Bodens selbst. */
function edgeOf(c: HTMLCanvasElement): string {
  const s = document.createElement("canvas"); s.width = s.height = 1; const x = s.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, 1, 1);
  return "#" + [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => Math.round(v * 0.4).toString(16).padStart(2, "0")).join("");
}
export const floorAssets = () => [...assets.values()].filter((a) => isOwnFloor(a.id));
export const propAssets = () => [...assets.values()].filter((a) => !isOwnFloor(a.id));
/** Selbst angelegte Ablagen. Sie bestehen, solange etwas darin liegt, und wandern so ohne Zutun durch den Geräte-Sync. */
export const ownCats = (floors: boolean): string[] => { const std = (c: string) => (floors ? FLOOR_CATEGORIES.includes(c) : standard(c) || OLD_CATEGORIES.includes(c)); return [...new Set((floors ? floorAssets() : propAssets()).map((a) => a.cat))].filter((c) => !std(c)).sort((a, b) => a.localeCompare(b, "de")); };
export const cleanTag = (t: string) => t.trim().replace(/^#/, "").slice(0, 30);

async function register(a: Asset) {
  const img = new Image(); img.src = a.src; await img.decode();
  assets.set(a.id, a);
  if (isOwnFloor(a.id)) {
    const c = document.createElement("canvas"); c.width = img.naturalWidth || 512; c.height = img.naturalHeight || 512; c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    setFloor({ id: a.id as `f-${string}`, name: a.name, cat: a.cat, img: c, cells: a.w, edge: edgeOf(c), edgeW: 0.035, rough: !a.straight, paint: (x) => x.drawImage(c, 0, 0, 512, 512) }); return;
  }
  setOwn({ id: a.id, name: a.name, ...placeOf(a), layer: layerFor(a), w: a.w, h: a.h, tall: Math.min(0.14, 0.05 + Math.min(a.w, a.h) * 0.03), draw: (c) => c.drawImage(img, -a.w / 2, -a.h / 2, a.w, a.h) });
}
const ready = async (list: Asset[]) => { const r = await Promise.allSettled(list.map(register)); return r.filter((x) => x.status === "fulfilled").length; };

export async function loadAssets() { await ready((await listAssets()).sort((a, b) => a.created - b.created)); }
/** Erst dauerhaft speichern, dann anzeigen: Sonst wären Elemente nach dem Neuladen verschwunden. */
export async function saveAssets(list: Asset[]) { await putAssets(list); return ready(list); }
export async function removeAsset(id: string) { await deleteAsset(id); assets.delete(id); dropOwn(id); dropFloor(id); await forgetElement(id); }
/** Wie removeAsset, aber weil es auf einem anderen Gerät gelöscht wurde. */
export async function dropAsset(id: string) { await deleteAsset(id, true); assets.delete(id); dropOwn(id); dropFloor(id); await forgetElement(id, true); }

export function sets(floors = false): { id: string; name: string; list: Asset[] }[] {
  const m = new Map<string, { id: string; name: string; list: Asset[] }>();
  for (const a of floors ? floorAssets() : propAssets()) { const s = m.get(a.set) ?? { id: a.set, name: a.setName, list: [] }; s.list.push(a); m.set(a.set, s); }
  return [...m.values()].reverse();
}

/** Kartendatei samt der darin benutzten eigenen Elemente, damit sie auf anderen Geräten vollständig ist. */
export function bundle(doc: MapDoc): string {
  const used = [...new Set<string>(levelDocs(doc).flatMap((d) => [...d.items.map((i) => i.def), d.base, ...d.ground.map((o) => o.t)]))].map((id) => assets.get(id)).filter(Boolean);
  return JSON.stringify(used.length ? { ...doc, assets: used } : doc);
}

export function parseAssets(list: unknown): Asset[] {
  if (!Array.isArray(list)) return [];
  const text = (v: unknown, n: number) => typeof v === "string" && v.length > 0 && v.length <= n, size = (v: unknown) => typeof v === "number" && v >= 0.05 && v <= 30;
  return (list as Asset[]).filter((a) => a && /^[uf]-[A-Za-z0-9]{16}$/.test(a.id) && text(a.set, 40) && text(a.setName, 80) && text(a.name, 80) && text(a.cat, 40) && size(a.w) && size(a.h) && typeof a.created === "number" && typeof a.src === "string" && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(a.src))
    .map(({ id, set, setName, name, cat, w, h, src, created, tags, layer, straight }) => {
      const t = Array.isArray(tags) ? [...new Set(tags.filter((x) => text(x, 30)))].slice(0, 30) : [];
      return { id, set, setName, name, cat, w, h, src, created, ...(t.length ? { tags: t } : {}), ...(layer && ["static", "objects", "creatures"].includes(layer) ? { layer } : {}), ...(straight === true ? { straight } : {}) };
    });
}

/* ---------- Favoriten ---------- */
const KEY = "favoriten";
let fav = new Set<string>();
try { fav = new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { /* leer beginnen */ }
const RECENT = "zuletzt";
export function recent(): string[] { try { return JSON.parse(localStorage.getItem(RECENT) ?? "[]"); } catch { return []; } }
export function used(id: string) { try { localStorage.setItem(RECENT, JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 40))); } catch { /* privates Fenster */ } }
export const isFav = (id: string) => fav.has(id);
export function toggleFav(id: string) { fav.has(id) ? fav.delete(id) : fav.add(id); try { localStorage.setItem(KEY, JSON.stringify([...fav])); } catch { /* privates Fenster */ } }
