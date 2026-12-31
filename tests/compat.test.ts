import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseAssets } from "../src/battlemaps/assets";
import { parseLook } from "../src/battlemaps/looks";
import { parseMap } from "../src/battlemaps/store";
import type { MapDoc } from "../src/battlemaps/types";
import { parseTemplate } from "../src/battlemaps/templates";
import { readBackup } from "../src/shared/backup";
import { isDue } from "../src/shared/keep";

/*
 * Eingefrorene Dateien aus der ersten Fassung mit Datensicherung. Sie enthalten jeden Boden, jedes Element, jede Wand-, Tür-,
 * Licht- und Wegart von damals. NIE neu erzeugen oder anpassen: Scheitert hier etwas, könnten Nutzende ihre alten Karten nicht
 * mehr vollständig laden. Dann gehört eine Umwandlung in parseMap, parseAssets, parseLook oder readBackup.
 * Ändert sich das Format, kommt eine v2-Datei dazu, v1 bleibt.
 */
const text = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8");
/** Alles, was drinstand, muss noch da sein. Ergänzte Vorgaben sind erlaubt. */
const kept = (raw: MapDoc) => { const { assets: _, ...d } = raw as MapDoc & { assets?: unknown }; expect(parseMap(JSON.stringify(d))).toMatchObject(d); };

describe("Alte Dateien bleiben lesbar", () => {
  it("Sicherung v1", () => {
    const b = readBackup(text("v1.DNDWbackup")), t = b.tools.battlemaps as { maps: MapDoc[]; assets: unknown[]; looks: unknown[] };
    expect(t.maps.length).toBeGreaterThan(9); t.maps.forEach(kept);
    expect(parseAssets(t.assets)).toEqual(t.assets); expect(t.looks.map(parseLook)).toEqual(t.looks);
  });
  it("Karte v1 mit eigenen Elementen", () => { const m = JSON.parse(text("v1.DNDWmap")); kept(m); expect(parseAssets(m.assets)).toEqual(m.assets); expect(m.items.length).toBeGreaterThan(80); });
  it("Objektvorlage v1", () => { const t = JSON.parse(text("v1-vorlage.json")); expect(parseTemplate(t)).toEqual(t); });
  it("meldet Dateien aus einer neueren Fassung verständlich", () => {
    expect(() => parseMap(JSON.stringify({ ...JSON.parse(text("v1.DNDWmap")), version: 2 }))).toThrow("neueren Fassung"); expect(() => readBackup(text("v1.DNDWmap"))).toThrow("einzelne Karte");
  });
});

describe("Erinnerung an die Sicherung", () => {
  const day = 86_400_000, now = 100 * day, t = (first: number, last: number) => ({ first: first * day, last: last * day });
  it("kommt nur, wenn Daten sonst nirgends liegen", () => {
    expect(isDue(now, null, 0, 0, false)).toBe(false); expect(isDue(now, t(95, 99), 0, 0, false)).toBe(false); expect(isDue(now, t(90, 99), 0, 0, false)).toBe(true);
    expect(isDue(now, t(90, 99), 0, 0, true)).toBe(false); expect(isDue(now, t(90, 99), 0, 101 * day, false)).toBe(false);
  });
  it("wiederholt sich nach 30 Tagen, aber nur bei Änderungen", () => { expect(isDue(now, t(1, 99), 80 * day, 0, false)).toBe(false); expect(isDue(now, t(1, 99), 60 * day, 0, false)).toBe(true); expect(isDue(now, t(1, 50), 60 * day, 0, false)).toBe(false); });
});
