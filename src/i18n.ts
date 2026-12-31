import english from "./lang/en.json";

/**
 * Sprachen. Der deutsche Text im Quelltext ist zugleich der Schlüssel: h(), Meldungen und Kartenbeschriftungen
 * schlagen ihn hier nach. Eine Sprache ist eine JSON-Datei mit deutschem Text links und Übersetzung rechts.
 * {0}, {1} … stehen für eingesetzte Zahlen und Namen. `npm test` meldet Texte, die in en.json fehlen.
 */
export interface Language { code: string; name: string; texts: Record<string, string> }
const KIND = "battlemap-language", KEY = "battlemap-language", OWN = "battlemap-languages";
export const BUILTIN: Language[] = [{ code: "de", name: "Deutsch", texts: {} }, { code: "en", name: "English", texts: english }];

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
let own: Language[] = [];
const holes = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join();
const good = (k: string, v: unknown): v is string => typeof v === "string" && v.trim() !== "" && v.length <= 3000 && holes(k) === holes(v);
const usable = (l: Language) => !!l && typeof l.code === "string" && typeof l.name === "string" && !!l.texts && typeof l.texts === "object";
try { own = (JSON.parse(get(OWN) ?? "[]") as Language[]).filter(usable); } catch { /* beschädigter Speicher: nur die mitgelieferten Sprachen */ }
export const languages = () => [...BUILTIN, ...own];

let code = get(KEY) ?? ((typeof window === "undefined" ? ["de"] : navigator.languages ?? [navigator.language]).some((l) => l.startsWith("de")) ? "de" : "en");
export const language = (): Language => languages().find((l) => l.code === code) ?? BUILTIN[0];

let exact = new Map<string, string>(), patterns: { re: RegExp; to: string }[] = [], back = new Map<string, string>(), point = ",";
const seen = new Map<string, string>(), missing = new Set<string>();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Muster wie „{0} Elemente“, das speziellste zuerst. */
export function compile(texts: Record<string, string>) {
  return Object.entries(texts).filter(([k]) => k.includes("{0}")).sort((a, b) => b[0].replace(/\{\d+\}/g, "").length - a[0].replace(/\{\d+\}/g, "").length)
    .map(([k, to]) => ({ re: new RegExp(`^${k.split(/\{\d+\}/).map(escape).join("([\\s\\S]*?)")}$`), to, order: (k.match(/\{(\d+)\}/g) ?? []).map((m) => Number(m.slice(1, -1))) }))
    .map(({ re, to, order }) => ({ re, to: to.replace(/\{(\d+)\}/g, (_, n) => `{${order.indexOf(Number(n))}}`) }));
}
function use() {
  const l = language(), texts: Record<string, string> = l.code === "de" ? {} : Object.fromEntries(Object.entries({ ...(english as Record<string, string>), ...l.texts }).filter(([k, v]) => good(k, v)));
  exact = new Map(Object.entries(texts)); patterns = compile(texts); back = new Map([...exact].map(([k, v]) => [v, k])); seen.clear(); missing.clear();
  try { point = (1.5).toLocaleString(l.code)[1]; } catch { point = "."; }
  if (typeof document !== "undefined" && document.documentElement) { document.documentElement.lang = l.code; document.title = tr("Battlemap-Werkstatt"); }
}

/** Übersetzt einen fertigen Text. Eingesetzte Teile, die selbst Wörter der App sind, werden mit übersetzt. */
export function tr(s: string): string {
  if (!exact.size || !/\p{L}{2}/u.test(s)) return s;
  const hit = seen.get(s); if (hit !== undefined) return hit;
  const k = s.trim(), pad = s.indexOf(k), out = lookup(k), r = out === null ? s : s.slice(0, pad) + out + s.slice(pad + k.length);
  if (out === null) missing.add(k); if (seen.size > 4000) seen.clear(); seen.set(s, r); return r;
}
function lookup(k: string): string | null {
  const e = exact.get(k); if (e !== undefined) return e;
  for (const p of patterns) { const m = p.re.exec(k); if (m) return p.to.replace(/\{(\d+)\}/g, (_, n) => { const part = m[Number(n) + 1]; return lookupPart(part); }); }
  return null;
}
const lookupPart = (s: string) => { const k = s.trim(); return k ? s.replace(k, () => lookup(k) ?? k) : s; };
/** Zurück zum deutschen Wortlaut, wo die App mit Wörtern rechnet. */
export const german = (s: string) => back.get(s) ?? s;
/** Text der Nutzenden, etwa ein Kartenname. Er bleibt, wie er ist. */
export const raw = (s: string) => document.createTextNode(s);
/** Dezimalzeichen der Sprache. */
export const dec = (s: string | number) => String(s).replace(".", point);
export const locale = () => language().code;
export const untranslated = () => [...missing];

/* ---------- Wechseln und Dateien ---------- */

export function setLanguage(c: string) { code = c; try { localStorage.setItem(KEY, c); } catch { /* gilt dann nur bis zum Schließen */ } use(); if (typeof document !== "undefined") dispatchEvent(new Event("language")); }
const NOTE = "Translate only the right-hand side. Keep placeholders like {0} exactly. Give the language its own code (e.g. fr, es, nl) and name. Leave a text empty to fall back to English.";
export function languageFile(l: Language): string {
  return JSON.stringify({ kind: KIND, note: NOTE, code: l.code, name: l.name, texts: Object.fromEntries(Object.keys(english).map((k) => [k, l.code === "de" ? k : l.texts[k] ?? ""])) }, null, 2);
}
export function readLanguage(text: string): { language: Language; done: number; total: number; broken: number } {
  let f: { kind?: string; code?: unknown; name?: unknown; texts?: Record<string, unknown> };
  try { f = JSON.parse(text); } catch { throw new Error("Das ist keine Sprachdatei der Battlemap-Werkstatt."); }
  if (f?.kind !== KIND || !f.texts || typeof f.texts !== "object") throw new Error("Das ist keine Sprachdatei der Battlemap-Werkstatt.");
  let c = ""; try { c = Intl.getCanonicalLocales(String(f.code))[0] ?? ""; } catch { /* unten gemeldet */ }
  if (!c || c.length > 20) throw new Error("In der Sprachdatei fehlt ein gültiges Kürzel wie „fr“ oder „es“.");
  if (BUILTIN.some((l) => l.code === c)) throw new Error("Dieses Kürzel gehört einer eingebauten Sprache. Trage in der Datei bei „code“ ein eigenes ein, etwa „fr“.");
  const keys = Object.keys(english), given = keys.filter((k) => typeof f.texts![k] === "string" && (f.texts![k] as string).trim()), fine = given.filter((k) => good(k, f.texts![k]));
  if (!fine.length) throw new Error("In dieser Sprachdatei sind keine Übersetzungen.");
  const name = typeof f.name === "string" && f.name.trim() && f.name !== "English" ? f.name.trim().slice(0, 40) : c;
  return { language: { code: c, name, texts: Object.fromEntries(fine.map((k) => [k, f.texts![k] as string])) }, done: fine.length, total: keys.length, broken: given.length - fine.length };
}
const store = (l: Language[]) => { localStorage.setItem(OWN, JSON.stringify(l)); own = l; };
export function addLanguage(l: Language) { store([...own.filter((x) => x.code !== l.code), l]); setLanguage(l.code); }
export function removeLanguage(c: string) { store(own.filter((x) => x.code !== c)); if (code === c) setLanguage("en"); }
use();
