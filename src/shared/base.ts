import "@fontsource-variable/grenze-gotisch";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./style.css";
import { tr } from "./i18n";
import { startThemes } from "./themes";

/** Was jede Seite des Sets beim Start braucht: Aussehen, Titel in der gewählten Sprache und Offline-Betrieb. */
export function startPage(title: string, worker: string) {
  startThemes(); const name = () => { document.title = tr(title); }; name(); addEventListener("language", name);
  // Safari zoomt sonst die ganze Seite statt der Karte.
  document.addEventListener("gesturestart", (e) => e.preventDefault());
  // Ein gemeinsamer Service Worker im Wurzelordner bedient alle Werkzeuge.
  if (import.meta.env.PROD && "serviceWorker" in navigator) void navigator.serviceWorker.register(worker);
}
