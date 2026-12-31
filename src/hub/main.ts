import { BACKUPS } from "../backups";
import { openBackup } from "../shared/backup";
import { startPage } from "../shared/base";
import { language, raw } from "../shared/i18n";
import { openLanguages } from "../shared/langui";
import { openThemes } from "../shared/themes";
import { h, icon } from "../shared/ui";
import battlemaps from "./battlemaps.webp";
import "./style.css";

/** Startseite des Sets. Ein neues Werkzeug braucht hier einen Eintrag und einen eigenen Ordner mit index.html. */
const TOOLS = [
  { href: "./battlemaps/", pic: battlemaps, name: "Battlemap-Werkstatt", text: "Dungeons, Schauplätze und Regionalkarten zeichnen und nach Foundry VTT exportieren." },
];

startPage("D&D-Werkstatt", "./sw.js");
const root = document.querySelector<HTMLElement>("#app")!;
function draw() {
  root.replaceChildren(h("main", { class: "start" },
    h("header", null, h("h1", null, "D&D-Werkstatt"), h("div", { class: "row" }, h("button", { type: "button", onclick: () => openThemes() }, "Aussehen"),
      h("button", { type: "button", onclick: () => openBackup(BACKUPS) }, "Daten sichern"),
      h("button", { type: "button", class: "withicon", "aria-label": `Sprache: ${language().name}`, onclick: () => openLanguages() }, icon("globe"), raw(language().name)))),
    h("nav", { class: "shelf", "aria-label": "Werkzeuge" }, TOOLS.map((t) => h("a", { class: "tool", href: t.href }, h("img", { src: t.pic, alt: "", width: 960, height: 640 }), h("span", null, h("strong", null, t.name), h("span", null, t.text)))))));
}
addEventListener("language", draw); draw();
