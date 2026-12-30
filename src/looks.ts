import { allParts, kindOf, part, type Kind } from "./parts";
import { allProps, setSkins, type PropDef } from "./props";
import { STYLE_PENCIL, STYLE_RENDER } from "./prompts";
import { deleteLooks, listLooks, lookKeys, putLooks, skinsOf } from "./store";
import { isRegionTerrain, setFloorSkins } from "./textures";
import { uid, type WallStyle } from "./types";
import { makeWallSkin, setWallSkins, type WallSkin } from "./wallskin";

/*
 * Stile: Jedes Element kann neben seiner gezeichneten Form ein fertiges Bild je Stil haben. Gewählt wird ein Stil
 * für die ganze App. Fehlt darin ein Bild, erscheint die gezeichnete Form.
 */
/** Anordnung eines Spritesheets, Zelle für Zelle in Leserichtung. */
export interface Sheet { ids: string[]; cols: number; rows: number }
export interface Look { id: string; name: string; prompt: string; ref?: string; sheets: Sheet[]; at: number }
/** Bild eines Elements. x, y, w, h sind Anteile der Elementgröße um dessen Mitte; mask trägt die Deckkraft, denn Safari kann kein WebP schreiben. */
export interface Skin { id: string; x: number; y: number; w: number; h: number; src: string; mask: string; at: number }
export type LookRecord = Look | Skin;

/** Der Bogen aus dem ersten Versuch. So lassen sich dessen Ergebnisse ohne Umweg einlesen. */
export const TEST_SHEET: Sheet = { ids: ["chest", "barrel", "chair", "table-round", "bed", "shelf", "anvil", "cart", "campfire", "crystal", "tree-oak", "statue"], cols: 4, rows: 3 };
export const TEMPLATES: Look[] = [
  { id: "s-3d", name: "3D-Rendering", prompt: STYLE_RENDER, sheets: [], at: 0 },
  { id: "s-buntstift", name: "Buntstift", prompt: STYLE_PENCIL, sheets: [], at: 0 },
];
const isTemplate = (id: string) => TEMPLATES.some((t) => t.id === id);
export const styleable = (id: string) => !id.startsWith("t-");
export const isRegional = (id: string) => id.startsWith("r-") || (id.startsWith("b-") && isRegionTerrain(id.slice(2)));
export const everything = (): PropDef[] => [...allProps().filter((d) => styleable(d.id)), ...allParts()];
const skinKey = (look: string, el: string) => `${look}_${el}`;

/* ---------- Prüfen, auch für den Geräte-Sync ---------- */
const text = (v: unknown, n: number): v is string => typeof v === "string" && v.length > 0 && v.length <= n;
const JPG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, EL = /^[a-z0-9-]{1,40}$|^(u|b-f)-[A-Za-z0-9]{16}$/;
const okSheet = (s: Sheet) => !!s && Array.isArray(s.ids) && s.ids.length > 0 && s.ids.length <= 24 && s.ids.every((i) => typeof i === "string" && EL.test(i)) && Number.isInteger(s.cols) && Number.isInteger(s.rows) && s.cols >= 1 && s.rows >= 1 && s.cols * s.rows >= s.ids.length && s.cols * s.rows <= 24;
export function parseLook(x: unknown): LookRecord | null {
  const r = x as Look & Skin; if (!r || typeof r.id !== "string" || typeof r.at !== "number") return null;
  if (/^s-[A-Za-z0-9]{1,16}$/.test(r.id)) {
    if (!text(r.name, 60) || typeof r.prompt !== "string" || r.prompt.length > 4000 || (r.ref !== undefined && !(typeof r.ref === "string" && JPG.test(r.ref)))) return null;
    return { id: r.id, name: r.name, prompt: r.prompt, ...(r.ref ? { ref: r.ref } : {}), sheets: (Array.isArray(r.sheets) ? r.sheets : []).filter(okSheet).map(({ ids, cols, rows }) => ({ ids, cols, rows })), at: r.at };
  }
  const m = /^s-[A-Za-z0-9]{1,16}_(.+)$/.exec(r.id), n = (v: unknown, max: number) => typeof v === "number" && Math.abs(v) <= max;
  if (!m || !EL.test(m[1]) || !n(r.x, 2) || !n(r.y, 2) || !n(r.w, 4) || !n(r.h, 4) || r.w <= 0 || r.h <= 0 || !text(r.src, 4e6) || !JPG.test(r.src) || !text(r.mask, 4e6) || !JPG.test(r.mask)) return null;
  return { id: r.id, x: r.x, y: r.y, w: r.w, h: r.h, src: r.src, mask: r.mask, at: r.at };
}
export const isSkin = (r: LookRecord): r is Skin => r.id.includes("_");

/* ---------- Bestand ---------- */
const stored = new Map<string, Look>(), have = new Set<string>();
let on: string | null = null, rev = 0;
try { on = localStorage.getItem("stil") || null; } catch { /* Standard */ }
export const looks = (): Look[] => [...TEMPLATES.map((t) => stored.get(t.id) ?? t), ...[...stored.values()].filter((l) => !isTemplate(l.id)).sort((a, b) => a.name.localeCompare(b.name, "de"))];
export const look = (id: string) => looks().find((l) => l.id === id);
export const active = (): Look | null => (on && look(on)) || null;
export const hasSkin = (l: string, el: string) => have.has(skinKey(l, el));
/** Im gewählten Stil noch ohne Bild. Im Standard fehlt nie etwas. */
export const lacking = (el: string) => !!active() && styleable(el) && !hasSkin(on!, el);
export const countOf = (l: string) => { let n = 0; for (const k of have) if (k.startsWith(`${l}_`)) n++; return n; };
/** Kurzform für Hinweise wie „14 von 160 Teilen“. */
export const total = () => everything().length;
/** Ändert sich mit Stil und Bildern: für Vorschaubilder und Dateinamen in Foundry. */
export const lookTag = () => (active() ? `${on!.slice(2, 8).toLowerCase()}-${rev.toString(36)}` : "");

const load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
let tmp: HTMLCanvasElement | null = null;
/** Setzt Farbe und Deckkraft zusammen. Erst beim Zeichnen, damit nicht hunderte fertige Bilder im Speicher liegen. */
export function join(img: HTMLImageElement, mask: HTMLImageElement): HTMLCanvasElement {
  tmp ??= document.createElement("canvas"); tmp.width = img.naturalWidth; tmp.height = img.naturalHeight;
  const c = tmp.getContext("2d")!; c.drawImage(img, 0, 0); c.globalCompositeOperation = "destination-in"; c.drawImage(mask, 0, 0, tmp.width, tmp.height); return tmp;
}
let turn = 0;
async function apply() {
  const t = ++turn, l = active(), list = l ? ((await skinsOf(l.id)) as Skin[]) : [], m = new Map<string, (c: CanvasRenderingContext2D) => void>(), floors = new Map<string, HTMLImageElement>(), walls = new Map<WallStyle, WallSkin>();
  await Promise.allSettled(list.map(async (s) => {
    const el = s.id.slice(s.id.indexOf("_") + 1), [img, mask] = await Promise.all([load(s.src), load(s.mask)]);
    if (el.startsWith("b-")) { floors.set(el.slice(2), img); return; }
    if (el.startsWith("m-")) { const d = part(el); if (d) walls.set(el.slice(2) as WallStyle, makeWallSkin(join(img, mask), s.y * d.h, s.h * d.h)); return; }
    m.set(el, (c) => { const d = part(el)!; c.drawImage(join(img, mask), (s.x - s.w / 2) * d.w, (s.y - s.h / 2) * d.h, s.w * d.w, s.h * d.h); });
  }));
  if (t !== turn) return;
  rev = list.reduce((a, s) => Math.max(a, s.at), 0) + list.length; setSkins(m); setFloorSkins(floors); setWallSkins(walls);
}
const changed = () => dispatchEvent(new Event("look"));
async function reload() {
  const keys = await lookKeys(); have.clear(); for (const k of keys) if (k.includes("_")) have.add(k);
}
export async function loadLooks() {
  await reload(); stored.clear(); for (const r of await listLooks()) if (!isSkin(r)) stored.set(r.id, r);
  await apply();
}
export async function setActive(id: string | null) { on = id; try { id ? localStorage.setItem("stil", id) : localStorage.removeItem("stil"); } catch { /* gilt nur bis zum Schließen */ } await apply(); changed(); }

/** Nach dem Geräte-Sync einmal für alle geholten Bilder. */
export async function refreshLooks() { await apply(); changed(); }
/** Erst dauerhaft speichern, dann anzeigen. quiet: Der Geräte-Sync schreibt Bild für Bild und zeigt sie am Ende gemeinsam. */
export async function saveLooks(list: LookRecord[], quiet = false) {
  await putLooks(list); let shown = false;
  for (const r of list) if (isSkin(r)) { have.add(r.id); shown ||= !!on && r.id.startsWith(`${on}_`); } else { shown ||= r.id === on && !stored.has(r.id); stored.set(r.id, r); }
  if (quiet) return; if (shown) await apply(); changed();
}
export async function dropLooks(ids: string[], bySync = false) {
  await deleteLooks(ids, bySync); for (const i of ids) { have.delete(i); stored.delete(i); }
  if (!bySync) await refreshLooks();
}
export const dropSkins = (l: string, els: string[]) => dropLooks(els.map((e) => skinKey(l, e)).filter((k) => have.has(k)));
/** Löscht einen Stil samt Bildern. Vorlagen kehren in ihren Ausgangszustand zurück. */
export async function dropLook(id: string) { if (on === id && !isTemplate(id)) await setActive(null); await dropLooks([...(stored.has(id) ? [id] : []), ...[...have].filter((k) => k.startsWith(`${id}_`))]); }
/** Mit einem eigenen Element verschwinden auch seine Bilder. */
export async function forgetElement(el: string, bySync = false) { const k = [...have].filter((x) => x.endsWith(`_${el}`) || x.endsWith(`_b-${el}`)); if (k.length) await dropLooks(k, bySync); }
export const newLook = (): Look => ({ id: `s-${uid()}`, name: "Neuer Stil", prompt: "", sheets: [], at: Date.now() });
export { isTemplate, skinKey };

/* ---------- Bögen ---------- */
export const SHEET_W = 2048, SHEET_H = 1536;
const GRIDS: [number, number][] = [[1, 1], [2, 1], [2, 2], [3, 2], [4, 2], [3, 3], [4, 3]];
export const gridFor = (n: number): [number, number] => GRIDS.find(([c, r]) => c * r >= n)!;
/** Wie viele Teile einer Art auf einen Bogen kommen. Große und Böden zu sechst, damit sie scharf genug werden; Wandstreifen zu viert untereinander. */
const LIMIT: Record<Kind | "big", number> = { item: 12, big: 6, surface: 6, strip: 4, door: 6 };
export function makeSheets(ids: string[]): Sheet[] {
  const groups = new Map<string, { max: number; kind: Kind; ids: string[] }>(["item", "big", "surface", "strip", "door", "r-item", "r-surface"].map((k) => [k, { max: LIMIT[k.replace("r-", "") as Kind], kind: (k === "big" ? "item" : k.replace("r-", "")) as Kind, ids: [] }]));
  for (const i of new Set(ids)) { const d = styleable(i) && part(i); if (!d) continue; const k = kindOf(i); groups.get(isRegional(i) ? `r-${k}` : k === "item" && Math.min(d.w, d.h) >= 2 ? "big" : k)!.ids.push(i); }
  return [...groups.values()].flatMap(({ max, kind, ids: l }) => {
    const n = Math.ceil(l.length / max);
    return Array.from({ length: n }, (_, k): Sheet => { const use = l.slice(Math.floor((k * l.length) / n), Math.floor(((k + 1) * l.length) / n)), [cols, rows] = kind === "strip" ? [1, use.length] : kind === "door" ? [Math.min(2, use.length), Math.ceil(use.length / 2)] : gridFor(use.length); return { ids: use, cols, rows }; });
  });
}
export const sameSheet = (a: Sheet, b: Sheet) => a.cols === b.cols && a.ids.join() === b.ids.join();
/** Alle Bögen, zu denen ein Bild gehören kann: die zuletzt ausgegebenen zuerst, dann der Testbogen und die ganze Bibliothek. */
export function knownSheets(l: Look): Sheet[] {
  const r: Sheet[] = []; for (const s of [...l.sheets].reverse().concat(TEST_SHEET, makeSheets(everything().map((d) => d.id)))) if (!r.some((x) => sameSheet(x, s))) r.push(s); return r;
}
/** Merkt sich einen ausgegebenen Bogen, damit das Ergebnis später wieder zugeordnet werden kann, auch auf einem anderen Gerät. */
export async function rememberSheets(id: string, list: Sheet[]) {
  const l = look(id); if (!l) return; const fresh = list.filter((s) => !l.sheets.some((x) => sameSheet(x, s))); if (!fresh.length) return;
  await saveLooks([{ ...l, sheets: [...l.sheets, ...fresh].slice(-80), at: Date.now() }]);
}

type C = CanvasRenderingContext2D;
export interface Extent { x: number; y: number; w: number; h: number }
/** Nimmt weichen Lichtschein weg und behält feste Flächen. Durchscheinendes wie ein Spinnennetz wird deckend. */
export function harden(d: Uint8ClampedArray) {
  const bins = new Uint32Array(256); let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) { bins[d[i]]++; n++; }
  let hi = 255; for (let c = 0; hi > 40; hi--) { c += bins[hi]; if (c >= n * 0.05) break; }
  for (let i = 3; i < d.length; i += 4) d[i] = ((d[i] * 255) / hi - 150) * 3.2;
}
function solid(d: PropDef, ppf: number): HTMLCanvasElement {
  const cv = document.createElement("canvas"); cv.width = Math.ceil((d.w + 0.3) * ppf); cv.height = Math.ceil((d.h + 0.3) * ppf);
  const c = cv.getContext("2d", { willReadFrequently: true })!; c.imageSmoothingQuality = "high"; c.setTransform(ppf, 0, 0, ppf, cv.width / 2, cv.height / 2); d.draw(c);
  const px = c.getImageData(0, 0, cv.width, cv.height); harden(px.data); c.putImageData(px, 0, 0); return cv;
}
const sizes = new Map<string, Extent>();
/** Tatsächlich bemalte Fläche in Feldern, Mitte relativ zur Mitte des Elements. */
export function extent(d: PropDef): Extent {
  const key = `${d.id}|${d.w}|${d.h}`; let e = sizes.get(key); if (e) return e;
  if (kindOf(d.id) === "surface") return { x: 0, y: 0, w: d.w, h: d.h };
  const k = (kindOf(d.id) === "strip" ? 900 : 200) / Math.max(d.w, d.h), cv = solid(d, k), { data } = cv.getContext("2d")!.getImageData(0, 0, cv.width, cv.height); let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (data[(y * cv.width + x) * 4 + 3] > 90) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
  e = x1 > x0 ? { x: ((x0 + x1) / 2 - cv.width / 2) / k, y: ((y0 + y1) / 2 - cv.height / 2) / k, w: (x1 - x0) / k, h: (y1 - y0) / k } : { x: 0, y: 0, w: d.w, h: d.h };
  sizes.set(key, e); return e;
}
/** Das gezeichnete Element ohne Schein, auf seine bemalte Fläche zugeschnitten. */
export function cropped(d: PropDef, long: number): HTMLCanvasElement {
  const e = extent(d), k = long / Math.max(e.w, e.h), s = solid(d, k), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(e.w * k)); c.height = Math.max(1, Math.round(e.h * k));
  c.getContext("2d")!.drawImage(s, -(s.width / 2 + (e.x - e.w / 2) * k), -(s.height / 2 + (e.y - e.h / 2) * k)); return c;
}
export function drawSheet(s: Sheet, k = 1): HTMLCanvasElement {
  const cv = document.createElement("canvas"); cv.width = Math.round(SHEET_W * k); cv.height = Math.round(SHEET_H * k);
  const c: C = cv.getContext("2d", { willReadFrequently: true })!; c.fillStyle = "#ff00ff"; c.fillRect(0, 0, cv.width, cv.height); c.imageSmoothingQuality = "high";
  const cw = cv.width / s.cols, ch = cv.height / s.rows, u = Math.min(cw, ch);
  s.ids.forEach((id, i) => {
    const d = part(id); if (!d) return; const e = extent(d), kind = kindOf(id), fit = (a: number, b: number) => Math.min((a * cw) / e.w, (b * ch) / e.h);
    const f = kind === "surface" ? fit(0.86, 0.86) : kind === "strip" ? fit(0.9, 0.72) : kind === "door" ? fit(0.8, 0.66) : Math.min((0.664 * u) / Math.max(e.w, e.h), (0.586 * u) / Math.sqrt(e.w * e.h)), w = e.w * f, h = e.h * f;
    c.drawImage(cropped(d, Math.max(24, w, h)), ((i % s.cols) + 0.5) * cw - w / 2, (Math.floor(i / s.cols) + 0.5) * ch - h / 2, w, h);
  });
  return cv;
}

/** Vergleicht zwei verkleinerte Bögen: gleiche Umrisse zählen am meisten, gleiche Farben entscheiden zwischen ähnlichen Bögen. */
export function likeness(a: Uint8ClampedArray, bgA: number[], b: Uint8ClampedArray, bgB: number[]): number {
  let both = 0, any = 0, off = 0;
  const far = (d: Uint8ClampedArray, i: number, g: number[]) => Math.hypot(d[i] - g[0], d[i + 1] - g[1], d[i + 2] - g[2]) > 100;
  for (let i = 0; i < a.length; i += 4) { const p = far(a, i, bgA), q = far(b, i, bgB); if (p || q) any++; if (p && q) { both++; off += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]) / 442; } }
  return any ? (both / any) * (1 - 0.6 * (both ? off / both : 1)) : 0;
}
