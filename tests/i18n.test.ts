import { describe, expect, it } from "vitest";
// @ts-expect-error reines Skript ohne Typen
import { collect } from "../tools/texts.mjs";
import { addLanguage, german, languageFile, languages, readLanguage, tr } from "../src/shared/i18n";
import english from "../src/shared/lang/en.json";

const en = english as Record<string, string>, holes = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join();
const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });

describe("Sprachen", () => {
  it("kennt jeden Text der App auf Englisch", () => { expect([...collect().keys()].filter((k: string) => !en[k])).toEqual([]); });
  it("behält alle Platzhalter", () => { expect(Object.entries(en).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k)).toEqual([]); });
  it("nimmt eine eigene Sprachdatei auf und füllt Lücken auf Englisch", () => {
    const f = JSON.parse(languageFile(languages()[1])); expect(Object.keys(f.texts).length).toBe(Object.keys(en).length);
    expect(() => readLanguage(JSON.stringify(f))).toThrow(/eingebauten/); expect(() => readLanguage("{}")).toThrow(/keine Sprachdatei/);
    Object.assign(f, { code: "fr", name: "Français" }); f.texts = { "Räume": "Pièces", "{0} Elemente": "{0} éléments", "{0} löschen": "Supprimer", "Fass": "Tonneau", "Böden": "" };
    const r = readLanguage(JSON.stringify(f)); expect([r.done, r.broken]).toEqual([3, 1]); addLanguage(r.language);
    expect(tr("Räume")).toBe("Pièces"); expect(tr("12 Elemente")).toBe("12 éléments"); expect(tr("Böden")).toBe("Floors"); expect(tr("Fass löschen")).toBe("Delete Tonneau"); expect(german("Tonneau")).toBe("Fass");
    expect(tr("Mein Schloss")).toBe("Mein Schloss");
  });
});
