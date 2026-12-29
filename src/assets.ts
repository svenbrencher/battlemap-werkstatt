import { CATEGORIES, dropOwn, setOwn, type Category } from "./props";
import { deleteAsset, listAssets, putAssets } from "./store";
import type { Item, MapDoc } from "./types";

/** Ein eigenes Bibliothekselement. Elemente eines Imports teilen sich ein Set. */
export interface Asset { id: string; set: string; setName: string; name: string; cat: Category; w: number; h: number; src: string; created: number }

export const assets = new Map<string, Asset>();
const LAYER: Record<Category, Item["layer"]> = { Orte: "static", Landschaft: "static", Schrift: "static", Bauteile: "static", Natur: "static", Möbel: "objects", Gegenstände: "objects", Kreaturen: "creatures" };

async function register(a: Asset) {
  const img = new Image(); img.src = a.src; await img.decode();
  assets.set(a.id, a);
  setOwn({ id: a.id, name: a.name, cat: a.cat, layer: LAYER[a.cat], w: a.w, h: a.h, tall: Math.min(0.14, 0.05 + Math.min(a.w, a.h) * 0.03), draw: (c) => c.drawImage(img, -a.w / 2, -a.h / 2, a.w, a.h) });
}
const ready = async (list: Asset[]) => { const r = await Promise.allSettled(list.map(register)); return r.filter((x) => x.status === "fulfilled").length; };

export async function loadAssets() { await ready((await listAssets()).sort((a, b) => a.created - b.created)); }
/** Erst dauerhaft speichern, dann anzeigen: Sonst wären Elemente nach dem Neuladen verschwunden. */
export async function saveAssets(list: Asset[]) { await putAssets(list); return ready(list); }
export async function removeAsset(id: string) { await deleteAsset(id); assets.delete(id); dropOwn(id); }
/** Wie removeAsset, aber weil es auf einem anderen Gerät gelöscht wurde. */
export async function dropAsset(id: string) { await deleteAsset(id, true); assets.delete(id); dropOwn(id); }

export function sets(): { id: string; name: string; list: Asset[] }[] {
  const m = new Map<string, { id: string; name: string; list: Asset[] }>();
  for (const a of assets.values()) { const s = m.get(a.set) ?? { id: a.set, name: a.setName, list: [] }; s.list.push(a); m.set(a.set, s); }
  return [...m.values()].reverse();
}

/** Kartendatei samt der darin benutzten eigenen Elemente, damit sie auf anderen Geräten vollständig ist. */
export function bundle(doc: MapDoc): string {
  const used = [...new Set(doc.items.map((i) => i.def))].map((id) => assets.get(id)).filter(Boolean);
  return JSON.stringify(used.length ? { ...doc, assets: used } : doc);
}

export function parseAssets(list: unknown): Asset[] {
  if (!Array.isArray(list)) return [];
  const text = (v: unknown, n: number) => typeof v === "string" && v.length > 0 && v.length <= n, size = (v: unknown) => typeof v === "number" && v >= 0.05 && v <= 30;
  return (list as Asset[]).filter((a) => a && /^u-[A-Za-z0-9]{16}$/.test(a.id) && text(a.set, 40) && text(a.setName, 80) && text(a.name, 80) && CATEGORIES.includes(a.cat) && size(a.w) && size(a.h) && typeof a.created === "number" && typeof a.src === "string" && /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(a.src))
    .map(({ id, set, setName, name, cat, w, h, src, created }) => ({ id, set, setName, name, cat, w, h, src, created }));
}

/* ---------- Favoriten ---------- */
const KEY = "favoriten";
let fav = new Set<string>();
try { fav = new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { /* leer beginnen */ }
export const isFav = (id: string) => fav.has(id);
export function toggleFav(id: string) { fav.has(id) ? fav.delete(id) : fav.add(id); try { localStorage.setItem(KEY, JSON.stringify([...fav])); } catch { /* privates Fenster */ } }
