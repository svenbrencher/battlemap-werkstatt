import { language, locale, raw, tr } from "../shared/i18n";
import { openLanguages } from "../shared/langui";
import { openThemes } from "../shared/themes";
import { isBackup, openRestore, readBackup } from "../shared/backup";
import { BACKUPS } from "../backups";
import { parseAssets, saveAssets } from "./assets";
import { active, lookTag } from "./looks";
import { openLooks } from "./lookui";
import { createMap, PRESETS, SIZES } from "./presets";
import { renderMap } from "./render";
import { deleteMap, getMap, listMaps, parseMap, saveMap, type Saved } from "./store";
import { syncButton } from "./sync";
import type { GridKind, MapDoc } from "./types";
import { dialog, h, icon, toast } from "../shared/ui";

const thumbs = new Map<string, HTMLCanvasElement>();
const choice = { preset: "dungeon", grid: "square" as GridKind, size: "m", w: 32, h: 22, filled: true };
const GRIDS: [GridKind, string, string][] = [
  ["square", "Quadrat", "M4 4h16v16H4zM12 4v16M4 12h16"],
  ["hexR", "Hex, Spitze oben", "M12 2l8.700 5v10L12 22l-8.700-5V7z"],
  ["hexQ", "Hex, Kante oben", "M2 12l5-8.700h10l5 8.700-5 8.700H7z"],
  ["none", "Ohne Raster", "M5 19L19 5"],
];

export function thumbnail(doc: MapDoc, max = 520): string {
  const c = renderMap(doc, Math.max(4, Math.min(20, max / Math.max(doc.grid.cols, doc.grid.rows))), { ground: true, grid: false, secret: false, static: true, objects: true, creatures: true });
  return c.toDataURL("image/jpeg", 0.75);
}

/** Karte samt Vorschaubild im gewählten Stil, fertig zum Speichern. */
export const savedOf = (doc: MapDoc): Saved => ({ id: doc.id, name: doc.name, updated: doc.updated, doc, thumb: thumbnail(doc), look: lookTag() });

export function startScreen(root: HTMLElement, open: (d: MapDoc) => void) {
  let alive = true;
  const saved = h("section", { class: "saved", hidden: true });
  const sheets = h("div", { class: "sheets", role: "group", "aria-label": "Schauplatz" });
  const form = h("div", { class: "setup" });

  const buttons = PRESETS.map((p) => {
    const pic = h("span", { class: "pic" });
    const b = h("button", { type: "button", class: "sheet", onclick: () => { const old = PRESETS.find((x) => x.id === choice.preset)!; if (!!old.region !== !!p.region) choice.grid = p.region ? "hexR" : "square"; choice.preset = p.id; mark(); drawForm(); } }, pic, h("strong", null, p.name), h("span", null, p.text));
    return { p, b, pic };
  });
  sheets.append(h("h3", null, "Battlemaps"), ...buttons.filter((x) => !x.p.region).map((x) => x.b), h("h3", null, "Regionalkarten"), ...buttons.filter((x) => x.p.region).map((x) => x.b));
  const mark = () => buttons.forEach((x) => x.b.setAttribute("aria-pressed", String(x.p.id === choice.preset)));
  mark();
  // Vorschaubilder nacheinander zeichnen, damit die Seite sofort bedienbar ist
  let round = 0;
  const pictures = async () => {
    const t = ++round;
    for (const { p, pic } of buttons) {
      const key = `${p.id}|${lookTag()}|${language().code}`; let c = thumbs.get(key); if (t !== round) return;
      if (!c) { await new Promise((r) => setTimeout(r, 16)); if (!alive || t !== round) return; c = renderMap(createMap(p, "none", 24, 16, true), 24, { ground: true, grid: false, secret: false, static: true, objects: true, creatures: false }); thumbs.set(key, c); }
      pic.replaceChildren(c);
    }
  };
  void pictures();

  function drawForm() {
    const p = PRESETS.find((x) => x.id === choice.preset)!;
    const num = (k: "w" | "h", label: string) => h("label", null, label, h("input", { type: "number", inputMode: "numeric", min: "8", max: "80", value: String(choice[k]), onchange: (e: Event) => { const v = Math.round(Number((e.target as HTMLInputElement).value)) || 24; choice[k] = Math.max(8, Math.min(80, v)); choice.size = SIZES.find((s) => s.w === choice.w && s.h === choice.h)?.id ?? ""; drawForm(); } }));
    form.replaceChildren(
      h("fieldset", null, h("legend", null, "Raster"), h("div", { class: "grids" }, GRIDS.map(([id, name, d]) => {
        const s = icon("fit"); s.firstElementChild!.setAttribute("d", d);
        return h("button", { type: "button", "aria-pressed": String(choice.grid === id), onclick: () => { choice.grid = id; drawForm(); } }, s as unknown as Node, name);
      }))),
      h("fieldset", null, h("legend", null, "Größe in Feldern"), h("div", { class: "sizes" },
        h("div", { class: "seg" }, SIZES.map((s) => h("button", { type: "button", "aria-pressed": String(choice.size === s.id), onclick: () => { Object.assign(choice, { size: s.id, w: s.w, h: s.h }); drawForm(); } }, s.name))),
        h("div", { class: "nums" }, num("w", "Breite"), num("h", "Höhe")))),
      h("fieldset", null, h("legend", null, "Inhalt"), h("div", { class: "seg" },
        h("button", { type: "button", "aria-pressed": String(choice.filled), onclick: () => { choice.filled = true; drawForm(); } }, "Beispielkarte"),
        h("button", { type: "button", "aria-pressed": String(!choice.filled), onclick: () => { choice.filled = false; drawForm(); } }, "Leeres Blatt"))),
      h("button", { type: "button", class: "main big", onclick: () => open(createMap(p, choice.grid, choice.w, choice.h, choice.filled)) }, `${p.name} anlegen`));
  }
  drawForm();

  async function load() {
    let list: Saved[] = [];
    try { list = await listMaps(); } catch { toast("Dieser Browser erlaubt kein Speichern. Sichere Karten als Datei."); }
    if (!alive) return;
    saved.hidden = !list.length;
    saved.replaceChildren(h("h2", null, "Weiterzeichnen"), h("div", { class: "strip" }, list.map((m) => h("div", { class: "card" },
      h("button", { type: "button", class: "openmap", onclick: () => open(m.doc) }, h("img", { src: m.thumb, alt: "", draggable: false }), h("strong", null, raw(m.name)), h("span", null, new Date(m.updated).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))),
      h("button", { type: "button", class: "ico", "aria-label": `${m.name} löschen`, onclick: () => {
        const d = dialog("Karte löschen", h("p", null, `„${m.name}“ wird von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.`), h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: async () => { await deleteMap(m.id); d.close(); load(); } }, "Karte löschen"), h("button", { type: "button", onclick: () => d.close() }, "Behalten")));
      } }, icon("trash"))))));
  }
  /** Vorschaubilder nachzeichnen, die noch einen anderen Stil zeigen. */
  async function redo() {
    const tag = lookTag(); let n = 0;
    for (const { id, look } of await listMaps().catch(() => [])) {
      if ((look ?? "") === tag) continue; await new Promise((r) => setTimeout(r, 16)); if (!alive || tag !== lookTag()) return;
      const m = await getMap(id); if (m) { await saveMap(savedOf(m.doc)).catch(() => {}); n++; }
    }
    if (n && alive) void load();
  }
  void load().then(redo);
  const refresh = () => void load().then(redo), sync = syncButton(); addEventListener("sync-data", refresh);
  const styleName = () => `Stil: ${active()?.name ?? "Standard"}`, style = h("button", { type: "button", onclick: () => openLooks() }, styleName());
  const restyle = () => { style.textContent = tr(styleName()); void pictures(); refresh(); }; addEventListener("look", restyle);

  const pick = h("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async () => {
    const f = pick.files?.[0]; pick.value = ""; if (!f) return;
    try {
      const text = await f.text(); let raw: { kind?: string; assets?: unknown } = {}; try { raw = JSON.parse(text); } catch { /* parseMap meldet den Fehler */ }
      if (isBackup(raw)) { await openRestore(readBackup(text), BACKUPS); return; }
      const extra = parseAssets(raw?.assets);
      if (raw?.kind === "battleset") { if (!extra.length) throw new Error("In dieser Set-Datei sind keine lesbaren Elemente."); await saveAssets(extra); toast(`${extra.length} Elemente aus „${extra[0].setName}“ sind jetzt in Deiner Bibliothek.`); return; }
      const doc = parseMap(text); delete (doc as { assets?: unknown }).assets;
      if (extra.length) await saveAssets(extra);
      const old = (await listMaps().catch(() => [])).find((m) => m.id === doc.id);
      const go = async () => { await saveMap(savedOf(doc)).catch(() => {}); open(doc); };
      if (!old || old.updated <= doc.updated) return go();
      const d = dialog("Ältere Fassung öffnen", h("p", null, `Auf diesem Gerät liegt eine neuere Fassung von „${doc.name}“. Die Datei würde sie ersetzen.`), h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: () => { d.close(); go(); } }, "Neuere Fassung ersetzen"), h("button", { type: "button", onclick: () => d.close() }, "Neuere behalten")));
    } catch (e) { toast((e as Error).message); }
  } });

  const looks = h("button", { type: "button", onclick: () => openThemes() }, "Aussehen");

  const lang = h("button", { type: "button", class: "withicon", "aria-label": `Sprache: ${language().name}`, onclick: () => openLanguages() }, icon("globe"), raw(language().name));

  root.replaceChildren(h("main", { class: "start" },
    h("header", null, h("div", null, h("a", { class: "home", href: "../" }, icon("back"), "D&D-Werkstatt"), h("h1", null, "Battlemap-Werkstatt")), h("div", { class: "row" }, sync.el, style, looks, lang, h("button", { type: "button", onclick: () => pick.click() }, "Datei öffnen")), pick),
    saved, h("section", null, h("h2", null, "Neue Karte"), h("div", { class: "bench" }, sheets, form))));
  return () => { alive = false; sync.stop(); removeEventListener("sync-data", refresh); removeEventListener("look", restyle); };
}
