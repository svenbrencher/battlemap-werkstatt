import { startPage } from "../shared/base";
import "./style.css";
import { loadAssets } from "./assets";
import { untranslated } from "../shared/i18n";
import { loadLooks } from "./looks";
import { savedOf, startScreen } from "./start";
import { startSync, syncNow } from "../shared/sync";
import { SYNCS } from "../tools";
import { setPainter } from "./sync";
import { loadTemplates } from "./templates";
import type { MapDoc } from "./types";
import { workspace } from "./workspace";

startPage("Battlemap-Werkstatt", "../sw.js");
if (new URLSearchParams(location.search).has("test")) Object.assign(window, { __untranslated: untranslated });
startSync(SYNCS); setPainter(savedOf);
const root = document.querySelector<HTMLElement>("#app")!;
let leave: () => void = () => {}, work: ReturnType<typeof workspace> | null = null;
const home = () => { leave(); work = null; leave = startScreen(root, open); scrollTo(0, 0); void syncNow(); };
const open = (d: MapDoc) => { leave(); work = workspace(root, d, home); leave = work.leave; };
// Nach einem Sprachwechsel baut sich die Ansicht neu auf, die offene Karte bleibt offen.
addEventListener("language", async () => { if (!work) { home(); return; } const w = work; await w.save(); open(w.doc()); });
// Eigene Elemente zuerst, damit gespeicherte Karten vollständig erscheinen. Ohne Speicher geht es trotzdem weiter.
// Kartenschrift ebenso, denn Zeichenflächen laden Schriften nicht selbst nach.
const fonts = ["500 20px 'Grenze Gotisch Variable'", "700 20px 'Alegreya Sans'"].map((f) => document.fonts.load(f));
void Promise.allSettled([loadAssets().then(loadLooks, loadLooks), loadTemplates(), ...fonts]).then(home);
