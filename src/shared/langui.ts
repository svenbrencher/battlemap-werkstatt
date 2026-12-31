import { addLanguage, BUILTIN, language, languageFile, languages, raw, readLanguage, removeLanguage, setLanguage } from "./i18n";
import { deliver, dialog, h, icon, toast } from "./ui";

export function openLanguages() {
  const now = language(), again = () => { d.close(); openLanguages(); };
  const file = h("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async () => {
    const f = file.files?.[0]; file.value = ""; if (!f) return;
    try {
      const r = readLanguage(await f.text()); try { addLanguage(r.language); } catch { throw new Error("Speichern klappt nicht. Vielleicht ist der Speicher voll."); } again();
      toast(r.broken ? `${r.done} von ${r.total} Texten übernommen. Bei ${r.broken} passen die Platzhalter nicht.` : `${r.done} von ${r.total} Texten übernommen.`);
    } catch (e) { toast((e as Error).message); }
  } });
  const list = h("div", { class: "themes", role: "group", "aria-label": "Sprache" }, languages().map((l) => {
    const builtin = BUILTIN.some((x) => x.code === l.code), b = h("button", { type: "button", "aria-pressed": String(l.code === now.code), onclick: () => { if (l.code === language().code) return; setLanguage(l.code); again(); } }, h("strong", null, raw(l.name)));
    return builtin ? b : h("div", { class: "langown" }, b, h("button", { type: "button", class: "ico", "aria-label": "Sprache entfernen", title: "Sprache entfernen", onclick: () => { removeLanguage(l.code); again(); } }, icon("trash")));
  }));
  const d = dialog("Sprache", h("div", { class: "stack" }, list,
    h("h3", null, "Weitere Sprache"),
    h("ol", null, h("li", null, "Sichere die Sprachdatei. Sie enthält alle Texte der App."), h("li", null, "Übersetze die rechte Seite jeder Zeile, von Hand oder mit einer KI. Trage oben Kürzel und Namen der Sprache ein."), h("li", null, "Lies die Datei hier wieder ein. Was fehlt, erscheint auf Englisch.")),
    h("div", { class: "row" }, h("button", { type: "button", onclick: () => void deliver(new Blob([languageFile(now)], { type: "application/json" }), `battlemap-${now.code}.json`) }, "Sprachdatei sichern"), h("button", { type: "button", onclick: () => file.click() }, "Sprachdatei einlesen")), file,
    h("small", null, "Gilt auf diesem Gerät. Namen Deiner Karten und eigener Elemente bleiben, wie sie sind.")));
}
