import { BACKUPS, SYNCS } from "../tools";
import { openBackup } from "../shared/backup";
import { startPage } from "../shared/base";
import { language, raw } from "../shared/i18n";
import { openLanguages } from "../shared/langui";
import { openThemes } from "../shared/themes";
import { due, later } from "../shared/keep";
import { startSync, syncButton, syncNow } from "../shared/sync";
import { h, icon } from "../shared/ui";
import battlemaps from "./battlemaps.webp";
import "./style.css";

/** Startseite des Sets. Ein neues Werkzeug braucht hier einen Eintrag und einen eigenen Ordner mit index.html. */
const TOOLS = [
  { href: "./battlemaps/", pic: battlemaps, name: "Battlemap-Werkstatt", text: "Dungeons, Schauplätze und Regionalkarten zeichnen und nach Foundry VTT exportieren." },
];

startPage("D&D-Werkstatt", "./sw.js");
startSync(SYNCS);
const sync = syncButton(), notice = h("section", { class: "notice", hidden: true });
/** Erinnert nur, wenn die Daten sonst nirgends liegen. */
async function remind() {
  const on = await due(BACKUPS).catch(() => false); notice.hidden = !on; if (!on) return;
  notice.replaceChildren(h("p", null, h("strong", null, "Zeit für eine Sicherung. "), h("span", null, "Deine Daten liegen nur in diesem Browser. Sichere sie als Datei oder richte den Geräte-Sync ein.")),
    h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: () => openBackup(BACKUPS) }, "Daten sichern"), h("button", { type: "button", onclick: later }, "Später")));
}
const root = document.querySelector<HTMLElement>("#app")!;
function draw() {
  root.replaceChildren(h("main", { class: "start" },
    h("header", null, h("h1", null, "D&D-Werkstatt"), h("div", { class: "row" }, sync.el, h("button", { type: "button", onclick: () => openThemes() }, "Aussehen"),
      h("button", { type: "button", onclick: () => openBackup(BACKUPS) }, "Daten verwalten"),
      h("button", { type: "button", class: "withicon", "aria-label": `Sprache: ${language().name}`, onclick: () => openLanguages() }, icon("globe"), raw(language().name)))),
    notice, h("nav", { class: "shelf", "aria-label": "Werkzeuge" }, TOOLS.map((t) => h("a", { class: "tool", href: t.href }, h("img", { src: t.pic, alt: "", width: 960, height: 640 }), h("span", null, h("strong", null, t.name), h("span", null, t.text)))))));
}
addEventListener("language", () => { draw(); dispatchEvent(new Event("sync-label")); void remind(); }); addEventListener("backup", () => void remind());
draw(); void remind(); void syncNow();
