import type { SyncTool } from "../shared/sync";
import { locale } from "../shared/i18n";
import { toast } from "../shared/ui";
import { dropAsset, parseAssets, saveAssets } from "./assets";
import { canon } from "./levels";
import { dropLooks, parseLook, refreshLooks, saveLooks } from "./looks";
import { blankCard, deleteMap, getAsset, getLook, getMap, getTemplate, listAssets, listLooks, listMaps, listTemplates, parseMap, saveMap, type Saved } from "./store";
import { parseTemplate, removeTemplate, saveTemplate } from "./templates";
import { uid, type MapDoc } from "./types";

/** Die gerade geöffnete Karte. Sie wird nur ersetzt, solange niemand daran zeichnet. */
export interface Live { id: string; save(): Promise<void>; doc(): MapDoc; busy(): boolean; load(d: MapDoc): void }
let live: Live | null = null;
export const setLive = (l: Live | null) => { live = l; };
/** Nur die Battlemap-Werkstatt kann Vorschaubilder zeichnen. Auf der Startseite des Sets entstehen Karten ohne Bild, es folgt beim nächsten Öffnen. */
let card: (d: MapDoc) => Saved = blankCard;
export const setPainter = (f: typeof card) => { card = f; };

const idOf = (path: string) => path.split("/")[1].slice(0, -5);
/** Ein Inhalt, eine Schreibweise: Sonst hielte der Abgleich gleiche Karten für verschieden. */
function check(path: string, text: string): string | null {
  try {
    if (path.startsWith("karten/")) { const d = canon(parseMap(text)); return d.id === idOf(path) ? JSON.stringify(d) : null; }
    if (path.startsWith("stile/")) { const l = parseLook(JSON.parse(text)); return l?.id === idOf(path) ? JSON.stringify(l) : null; }
    if (path.startsWith("vorlagen/")) { const t = parseTemplate(JSON.parse(text)); return t?.id === idOf(path) ? JSON.stringify(t) : null; }
    const a = parseAssets([JSON.parse(text)])[0]; return a?.id === idOf(path) ? JSON.stringify(a) : null;
  } catch { return null; }
}
const when = (t: number) => new Date(t).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** Es kamen Stilbilder an, die noch nicht gezeichnet sind. */
let looked = false;

export const battlemapsSync: SyncTool = {
  dirs: ["karten", "elemente", "stile", "vorlagen"],
  late: (path) => path.startsWith("karten/"),
  clash(path, a, b) {
    if (!path.startsWith("karten/")) return null;
    const mine = JSON.parse(a) as MapDoc, theirs = JSON.parse(b) as MapDoc, keep = path === `karten/${live?.id}.json` || mine.updated >= theirs.updated;
    const old = keep ? theirs : mine, copy: MapDoc = { ...old, id: uid(), name: `${old.name} (Fassung vom ${when(old.updated)})` };
    return { keep, path: `karten/${copy.id}.json`, text: JSON.stringify(copy), name: copy.name };
  },
  async done() { if (looked) { looked = false; await refreshLooks(); } },
  summary(paths) {
    const maps = paths.filter((x) => x.startsWith("karten/")).length, own = paths.filter((x) => x.startsWith("elemente/")).length, pics = paths.filter((x) => x.startsWith("stile/") && x.includes("_")).length;
    return `${maps} ${maps === 1 ? "Karte" : "Karten"}, ${own} ${own === 1 ? "eigenes Element" : "eigene Elemente"} und ${pics} ${pics === 1 ? "Stilbild" : "Stilbilder"}`;
  },
  /** Seit dem Einlesen unverändert? Während des Ladens kann auf dem Gerät weitergezeichnet oder gelöscht worden sein. */
  device() {
    let seen = new Map<string, string>(), shown: MapDoc | null = null, skipped = 0;
    const open = (path: string) => !!live && path === `karten/${live.id}.json`;
    const now = async (path: string) => {
      const x = path.startsWith("karten/") ? (await getMap(idOf(path)))?.doc : path.startsWith("stile/") ? await getLook(idOf(path)) : path.startsWith("vorlagen/") ? await getTemplate(idOf(path)) : await getAsset(idOf(path));
      return x && (check(path, JSON.stringify(x)) ?? undefined);
    };
    const free = async (path: string) => !(open(path) && (live!.doc() !== shown || live!.busy())) && (await now(path)) === seen.get(path);
    return {
      skipped: () => skipped,
      check,
      async read() {
        await live?.save(); shown = live?.doc() ?? null; seen = new Map(); skipped = 0;
        const add = (path: string, x: unknown) => { const t = check(path, JSON.stringify(x)); if (t === null) skipped++; else seen.set(path, t); };
        for (const m of await listMaps()) add(`karten/${m.id}.json`, m.doc);
        for (const a of await listAssets()) add(`elemente/${a.id}.json`, a);
        for (const l of await listLooks()) add(`stile/${l.id}.json`, l);
        for (const t of await listTemplates()) add(`vorlagen/${t.id}.json`, t);
        return new Map(seen);
      },
      async write(path, text) {
        if (!(await free(path))) return false;
        if (path.startsWith("elemente/")) { await saveAssets(parseAssets([JSON.parse(text)])); return true; }
        if (path.startsWith("stile/")) { await saveLooks([parseLook(JSON.parse(text))!], true); looked = true; return true; }
        if (path.startsWith("vorlagen/")) { await saveTemplate(parseTemplate(JSON.parse(text))!); return true; }
        const d = parseMap(text), o = open(path);
        await saveMap(card(d));
        if (o && open(path)) { live!.load(d); toast("Neuere Fassung von einem anderen Gerät geladen."); }
        return true;
      },
      async drop(path) {
        if (open(path) || !(await free(path))) return false;
        if (path.startsWith("karten/")) await deleteMap(idOf(path), true); else if (path.startsWith("stile/")) { await dropLooks([idOf(path)], true); looked = true; } else if (path.startsWith("vorlagen/")) await removeTemplate(idOf(path), true); else await dropAsset(idOf(path));
        return true;
      },
    };
  },
};
