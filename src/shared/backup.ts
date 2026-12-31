import { locale, tr } from "./i18n";
import { isKept, lastSaved, saved } from "./keep";
import { openReset } from "./reset";
import { deliver, FILE_TYPE, dialog, h, segmented, toast } from "./ui";

/**
 * Sicherung aller Werkzeuge in einer Datei. Jedes Werkzeug liefert seinen Teil als BackupTool, die Liste steht in src/tools.ts.
 * Laden ergänzt und ersetzt, löscht aber nie. Zugangsdaten gehören nicht hinein, weil die Datei weitergegeben werden kann.
 */
export type Prefer = "newer" | "file";
export interface Row { name: string; total: number; fresh: number; differ: number }
export interface BackupTool {
  id: string;
  /** Einstellungen in localStorage, die mitgesichert werden. Niemals Schlüssel oder Passwörter. */
  settings: string[];
  collect(): Promise<Record<string, unknown[]>>;
  /** Löscht alle Daten dieses Werkzeugs vom Gerät, ohne sie für den Geräte-Sync als gelöscht zu vermerken. */
  clear(): Promise<void>;
  /** Älteste und neueste Änderung, null ohne Daten. */
  times(): Promise<{ first: number; last: number } | null>;
  /** Vergleicht mit dem Gerät. put schreibt alles oder nichts. */
  compare(data: Record<string, unknown>): Promise<{ rows: Row[]; bad: number; empty: boolean; put(p: Prefer): Promise<void> }>;
}
interface Backup { kind: string; version: number; at: number; tools: Record<string, Record<string, unknown>>; settings: Record<string, string> }
const KIND = "dnd-werkstatt-backup", LANGS = "battlemap-languages";
export const SHARED = ["battlemap-theme", "battlemap-language", LANGS];
/** Listen werden zusammengeführt, damit eigene Favoriten und Sprachen dieses Geräts nicht verschwinden. */
const LISTS = ["favoriten", "zuletzt", LANGS];

export const isBackup = (x: unknown) => (x as Backup | null)?.kind === KIND;
/** Stück für Stück, damit auch viele Bilder nicht als ein einziger riesiger Text im Speicher liegen. */
export async function writeBackup(tools: BackupTool[]): Promise<{ blob: Blob; count: number }> {
  const keys = [...SHARED, ...tools.flatMap((t) => t.settings)], settings: Record<string, string> = {}; let count = 0;
  for (const k of keys) { const v = localStorage.getItem(k); if (v !== null) settings[k] = v; }
  const parts: string[] = [`{"kind":"${KIND}","version":1,"at":${Date.now()},"settings":${JSON.stringify(settings)},"tools":{`];
  for (const [i, t] of tools.entries()) {
    parts.push(`${i ? "," : ""}${JSON.stringify(t.id)}:{`);
    Object.entries(await t.collect()).forEach(([k, list], j) => { parts.push(`${j ? "," : ""}${JSON.stringify(k)}:[`); list.forEach((x, n) => { parts.push((n ? ",\n" : "\n") + JSON.stringify(x)); count++; }); parts.push("]"); });
    parts.push("}");
  }
  return { blob: new Blob([...parts, "}}"], { type: FILE_TYPE }), count };
}
export function readBackup(text: string): Backup {
  let b: Backup; try { b = JSON.parse(text); } catch { throw new Error("Diese Datei ist beschädigt oder keine Sicherung der D&D-Werkstatt."); }
  if ((b as unknown as { grid?: unknown } | null)?.grid) throw new Error("Das ist eine einzelne Karte. Öffne sie in der Battlemap-Werkstatt über „Karte oder Set öffnen“.");
  if (!isBackup(b) || !b.tools || typeof b.tools !== "object") throw new Error("Diese Datei ist beschädigt oder keine Sicherung der D&D-Werkstatt.");
  if (b.version !== 1) throw new Error("Diese Sicherung stammt aus einer neueren Fassung der App. Lade die Seite neu und versuche es noch einmal.");
  return b;
}
const list = (s: string | null): unknown[] => { try { const l = JSON.parse(s ?? "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
const idOf = (x: unknown) => (typeof x === "string" ? x : (x as { code?: string } | null)?.code);
export function putSettings(b: Backup, tools: BackupTool[]) {
  for (const k of [...SHARED, ...tools.flatMap((t) => t.settings)]) {
    const v = b.settings?.[k]; if (typeof v !== "string") continue;
    if (!LISTS.includes(k)) { localStorage.setItem(k, v); continue; }
    const have = list(localStorage.getItem(k)), ids = new Set(have.map(idOf));
    localStorage.setItem(k, JSON.stringify([...have, ...list(v).filter((x) => idOf(x) && !ids.has(idOf(x)))]));
  }
}

const day = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const mb = (n: number) => `${Math.max(0.1, n / 1e6).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

export function openBackup(tools: BackupTool[]) {
  let blob: Blob | null = null;
  // Die Datei liegt schon bereit, bevor getippt wird: Das Teilen-Menü öffnet sich auf iPhone und iPad nur direkt nach dem Tippen.
  const save = h("button", { type: "button", class: "main", disabled: true, onclick: async () => { if (blob && (await deliver(blob, `dnd-werkstatt-${day()}.DNDWbackup`))) saved(); } }, "Sicherung speichern");
  const size = h("p", { class: "hint" }, "Daten werden zusammengestellt …");
  // Ohne accept: iPhone und iPad grauen Dateien mit unbekannter Endung sonst aus.
  const file = h("input", { type: "file", hidden: true, onchange: async () => {
    const f = file.files?.[0]; file.value = ""; if (!f) return;
    try { const b = readBackup(await f.text()); d.close(); await openRestore(b, tools); } catch (e) { toast((e as Error).message); }
  } });
  const guard = h("small", null), last = h("small", null, lastSaved() ? `Letzte Sicherung: ${new Date(lastSaved()).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })}` : "Auf diesem Gerät wurde noch keine Sicherung gespeichert.");
  const d = dialog("Daten verwalten", h("div", { class: "stack" },
    h("p", null, "Alle Karten, eigenen Elemente, Böden, Stile und Einstellungen dieses Geräts in einer Datei."), size,
    h("div", { class: "row" }, save, h("button", { type: "button", onclick: () => file.click() }, "Sicherung laden")), file,
    h("small", null, "Der Zugang zum Geräte-Sync ist aus Sicherheitsgründen nicht enthalten."), last, guard,
    h("div", { class: "row" }, h("button", { type: "button", onclick: () => { d.close(); openReset(tools, () => openBackup(tools)); } }, "App zurücksetzen"))));
  void isKept().then((k) => { guard.textContent = tr(k ? "Dieser Browser hat zugesagt, Deine Daten nicht von selbst zu löschen." : "Dieser Browser kann Daten löschen, wenn Du die App lange nicht benutzt. Lege sie auf den Home-Bildschirm und sichere regelmäßig."); });
  writeBackup(tools).then((r) => { blob = r.blob; save.disabled = false; size.textContent = tr(`Umfang: ${r.count} Einträge, ${mb(r.blob.size)}`); }, () => { size.textContent = tr("Der Browserspeicher antwortet nicht."); });
}

export async function openRestore(b: Backup, tools: BackupTool[]) {
  const plans = await Promise.all(tools.filter((t) => b.tools[t.id]).map((t) => t.compare(b.tools[t.id])));
  const rows = plans.flatMap((p) => p.rows), differ = rows.some((r) => r.differ), ids = tools.map((t) => t.id), lost = Object.entries(b.tools).filter(([k]) => !ids.includes(k)).flatMap(([, v]) => Object.values(v ?? {})).reduce<number>((a, l) => a + (Array.isArray(l) ? l.length : 0), 0), bad = plans.reduce((a, p) => a + p.bad, lost);
  let prefer: Prefer = "newer", done = false;
  const all = h("input", { type: "checkbox", checked: plans.every((p) => p.empty) });
  const choose = h("div", { class: "stack" });
  const pick = () => choose.replaceChildren(h("h3", null, "Abweichende Einträge"), segmented("Abweichende Einträge", [["newer", "Neuere behalten"], ["file", "Aus der Datei"]], prefer, (v) => { prefer = v; pick(); }),
    h("small", null, prefer === "newer" ? "Eigene Elemente haben kein Änderungsdatum, dort bleibt die Fassung dieses Geräts." : "Die Fassung auf diesem Gerät wird ersetzt. Das lässt sich nicht rückgängig machen."));
  if (differ) pick();
  const go = h("button", { type: "button", class: "main", onclick: async () => {
    go.disabled = true;
    try { for (const p of plans) await p.put(prefer); if (all.checked) putSettings(b, tools); } catch { go.disabled = false; toast("Laden klappt nicht. Vielleicht ist der Speicher voll. Es wurde nicht alles übernommen."); return; }
    done = true; body.replaceChildren(h("p", null, "Die Sicherung ist geladen."), h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: () => d.close() }, "Fertig")));
  } }, "Sicherung laden");
  const body = h("div", { class: "stack" },
    h("p", null, `Sicherung vom ${new Date(b.at).toLocaleString(locale(), { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}`),
    h("table", { class: "counts" }, h("thead", null, h("tr", null, h("td", null), h("th", { scope: "col" }, "In der Datei"), h("th", { scope: "col" }, "Neu"), h("th", { scope: "col" }, "Abweichend"))),
      h("tbody", null, rows.map((r) => h("tr", null, h("th", { scope: "row" }, r.name), h("td", null, String(r.total)), h("td", null, String(r.fresh)), h("td", null, String(r.differ)))))),
    bad ? h("p", { class: "err" }, `Nicht lesbar und übersprungen: ${bad}`) : "", differ ? choose : "",
    h("label", { class: "check" }, all, h("span", null, "Einstellungen übernehmen", h("small", null, "Aussehen, Sprache, Stil, Favoriten und Exportvorgaben"))),
    h("small", null, "Laden löscht nichts. Was nur auf diesem Gerät liegt, bleibt erhalten."), h("div", { class: "row" }, go));
  const d = dialog("Sicherung laden", body);
  // Danach neu starten: Elemente, Stile, Sprache und Aussehen werden nur beim Start eingelesen.
  d.addEventListener("close", () => { if (done) location.reload(); });
}
