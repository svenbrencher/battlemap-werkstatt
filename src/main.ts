import "@fontsource-variable/grenze-gotisch";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./style.css";
import { loadAssets } from "./assets";
import { untranslated } from "./i18n";
import { loadLooks } from "./looks";
import { startScreen } from "./start";
import { startThemes } from "./themes";
import { syncNow } from "./sync";
import type { MapDoc } from "./types";
import { workspace } from "./workspace";

startThemes();
if (new URLSearchParams(location.search).has("test")) Object.assign(window, { __untranslated: untranslated });
const root = document.querySelector<HTMLElement>("#app")!;
let leave: () => void = () => {}, work: ReturnType<typeof workspace> | null = null;
const home = () => { leave(); work = null; leave = startScreen(root, open); scrollTo(0, 0); void syncNow(); };
const open = (d: MapDoc) => { leave(); work = workspace(root, d, home); leave = work.leave; };
// Nach einem Sprachwechsel baut sich die Ansicht neu auf, die offene Karte bleibt offen.
addEventListener("language", async () => { if (!work) { home(); return; } const w = work; await w.save(); open(w.doc()); });
// Eigene Elemente zuerst, damit gespeicherte Karten vollständig erscheinen. Ohne Speicher geht es trotzdem weiter.
// Kartenschrift ebenso, denn Zeichenflächen laden Schriften nicht selbst nach.
const fonts = ["500 20px 'Grenze Gotisch Variable'", "700 20px 'Alegreya Sans'"].map((f) => document.fonts.load(f));
void Promise.allSettled([loadAssets().then(loadLooks, loadLooks), ...fonts]).then(home);

// Safari zoomt sonst die ganze Seite statt der Karte.
document.addEventListener("gesturestart", (e) => e.preventDefault());
if (import.meta.env.PROD && "serviceWorker" in navigator) void navigator.serviceWorker.register("./sw.js");
