import type { BackupTool, Prefer } from "../shared/backup";
import { parseAssets, type Asset } from "./assets";
import { isSkin, parseLook, type LookRecord } from "./looks";
import { GONE, goneList, listAssets, listLooks, listMaps, parseMap, putAll, type Saved } from "./store";
import type { MapDoc } from "./types";

/** Vorschaubilder kommen nicht mit. Die Startseite zeichnet sie nach, sobald der vermerkte Stil nicht passt. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const card = (doc: MapDoc): Saved => ({ id: doc.id, name: doc.name, updated: doc.updated, doc, thumb: BLANK, look: "?" });
const tryMap = (x: unknown): MapDoc | null => { try { return parseMap(JSON.stringify(x)); } catch { return null; } };
const tryAsset = (x: unknown): Asset | null => parseAssets([x])[0] ?? null;
const clean = <T>(l: unknown, f: (x: unknown) => T | null) => { const all = Array.isArray(l) ? l : [], ok = all.map(f).filter((x): x is T & {} => !!x); return { ok, bad: all.length - ok.length }; };

/** Neu, abweichend oder gleich. Verglichen wird die geprüfte Fassung, damit Altes nicht fälschlich als geändert gilt. */
export function sift<T extends { id: string }>(file: T[], here: unknown[], f: (x: unknown) => T | null, at: (x: T) => number) {
  const old = new Map((here as T[]).map((x) => [x.id, x])), fresh: T[] = [], differ: { x: T; newer: boolean }[] = [];
  for (const x of file) {
    const o = old.get(x.id); if (!o) { fresh.push(x); continue; }
    const c = f(o); if (JSON.stringify(c) !== JSON.stringify(x)) differ.push({ x, newer: !c || at(x) > at(c) });
  }
  return { fresh, differ, take: (p: Prefer) => [...fresh, ...differ.filter((d) => p === "file" || d.newer).map((d) => d.x)] };
}

export const battlemapsBackup: BackupTool = {
  id: "battlemaps",
  settings: ["favoriten", "zuletzt", "export", "makro", "prompt-2", "stil", "sortierung"],
  async collect() { return { maps: (await listMaps()).map((m) => m.doc), assets: await listAssets(), looks: await listLooks() }; },
  async compare(data) {
    const [m, a, l] = [clean(data.maps, tryMap), clean(data.assets, tryAsset), clean(data.looks, parseLook)], [hm, ha, hl] = [await listMaps(), await listAssets(), await listLooks()];
    const maps = sift<MapDoc>(m.ok, hm.map((x) => x.doc), tryMap, (x) => x.updated), assets = sift<Asset>(a.ok, ha, tryAsset, () => 0), looks = sift<LookRecord>(l.ok, hl, parseLook, (x) => x.at);
    const row = <T>(name: string, all: T[], s: { fresh: T[]; differ: { x: T }[] }, f: (x: T) => boolean = () => true) => ({ name, total: all.filter(f).length, fresh: s.fresh.filter(f).length, differ: s.differ.filter((d) => f(d.x)).length });
    return {
      rows: [row("Deine Karten", m.ok, maps), row("Deine Elemente", a.ok, assets, (x) => !x.id.startsWith("f-")), row("Deine Böden", a.ok, assets, (x) => x.id.startsWith("f-")), row("Stile", l.ok, looks, (x) => !isSkin(x)), row("Bilder der Stile", l.ok, looks, isSkin)],
      bad: m.bad + a.bad + l.bad, empty: !hm.length && !ha.length && !hl.length,
      async put(p) {
        const t = { maps: maps.take(p).map(card), assets: assets.take(p), looks: looks.take(p) };
        const write = async () => {
          await putAll(t);
          // Zurückgeholtes gilt nicht mehr als gelöscht, sonst entfernt es der nächste Abgleich wieder.
          const back = new Set([...t.maps.map((x) => `karten/${x.id}.json`), ...t.assets.map((x) => `elemente/${x.id}.json`), ...t.looks.map((x) => `stile/${x.id}.json`)]), gone = goneList();
          if (gone.some((g) => back.has(g))) localStorage.setItem(GONE, JSON.stringify(gone.filter((g) => !back.has(g))));
        };
        if (navigator.locks) await navigator.locks.request("werkstatt-sync", write); else await write();
      },
    };
  },
};
