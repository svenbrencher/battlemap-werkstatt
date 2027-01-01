import type { BackupTool, Prefer } from "../shared/backup";
import { unmarkGone } from "../shared/sync";
import { parseAssets, type Asset } from "./assets";
import { canon } from "./levels";
import { isSkin, parseLook, type LookRecord } from "./looks";
import { blankCard, clearAll, listAssets, listLooks, listMaps, listTemplates, parseMap, putAll } from "./store";
import { parseTemplate, type Template } from "./templates";
import type { MapDoc } from "./types";

const tryMap = (x: unknown): MapDoc | null => { try { return canon(parseMap(JSON.stringify(x))); } catch { return null; } };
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
  async collect() { return { maps: (await listMaps()).map((m) => m.doc), assets: await listAssets(), looks: await listLooks(), templates: await listTemplates() }; },
  clear: clearAll,
  async times() {
    const m = await listMaps(), a = await listAssets(), l = await listLooks(), v = await listTemplates(); if (!m.length && !a.length && !l.length && !v.length) return null;
    return { first: Math.min(...m.map((x) => x.doc.created), ...a.map((x) => x.created), ...l.map((x) => x.at), ...v.map((x) => x.at)), last: Math.max(...m.map((x) => x.updated), ...a.map((x) => x.created), ...l.map((x) => x.at), ...v.map((x) => x.at)) };
  },
  async compare(data) {
    const [m, a, l, v] = [clean(data.maps, tryMap), clean(data.assets, tryAsset), clean(data.looks, parseLook), clean(data.templates, parseTemplate)], [hm, ha, hl, hv] = [await listMaps(), await listAssets(), await listLooks(), await listTemplates()];
    const maps = sift<MapDoc>(m.ok, hm.map((x) => x.doc), tryMap, (x) => x.updated), assets = sift<Asset>(a.ok, ha, tryAsset, () => 0), looks = sift<LookRecord>(l.ok, hl, parseLook, (x) => x.at), tpl = sift<Template>(v.ok, hv, parseTemplate, (x) => x.at);
    const row = <T>(name: string, all: T[], s: { fresh: T[]; differ: { x: T }[] }, f: (x: T) => boolean = () => true) => ({ name, total: all.filter(f).length, fresh: s.fresh.filter(f).length, differ: s.differ.filter((d) => f(d.x)).length });
    return {
      rows: [row("Deine Karten", m.ok, maps), row("Deine Elemente", a.ok, assets, (x) => !x.id.startsWith("f-")), row("Deine Böden", a.ok, assets, (x) => x.id.startsWith("f-")), ...(v.ok.length ? [row("Vorlagen", v.ok, tpl)] : []), row("Stile", l.ok, looks, (x) => !isSkin(x)), row("Bilder der Stile", l.ok, looks, isSkin)],
      bad: m.bad + a.bad + l.bad + v.bad, empty: !hm.length && !ha.length && !hl.length && !hv.length,
      async put(p) {
        const t = { maps: maps.take(p).map(blankCard), assets: assets.take(p), looks: looks.take(p), templates: tpl.take(p) };
        const write = async () => {
          await putAll(t);
          unmarkGone([...t.maps.map((x) => `karten/${x.id}.json`), ...t.assets.map((x) => `elemente/${x.id}.json`), ...t.looks.map((x) => `stile/${x.id}.json`), ...t.templates.map((x) => `vorlagen/${x.id}.json`)]);
        };
        if (navigator.locks) await navigator.locks.request("werkstatt-sync", write); else await write();
      },
    };
  },
};
