import { bundle } from "./assets";
import { foundryScene } from "./foundry";
import { worldSize } from "./grid";
import { renderMap } from "./render";
import type { MapDoc } from "./types";
import { deliver, dialog, h, segmented, slug, toast } from "./ui";

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
/** Safari auf iPhone und iPad verweigert größere Zeichenflächen als 16,7 Megapixel. */
const MAX_AREA = ios ? 16_700_000 : 64_000_000;
export const maxPpc = (doc: MapDoc) => { const { w, h: hh } = worldSize(doc.grid); return Math.floor(Math.min(Math.sqrt(MAX_AREA / (w * hh)), 8192 / Math.max(w, hh))); };

const store = { ppc: 140, folder: "battlemaps", format: "jpeg" as "jpeg" | "png", grid: false, objects: true, creatures: false };
try { Object.assign(store, JSON.parse(localStorage.getItem("export") ?? "{}")); } catch { /* Standardwerte genügen */ }

export function openExport(doc: MapDoc) {
  let result: { img: Blob; ppc: number } | null = null;
  const body = h("div", { class: "stack" });
  dialog("Karte exportieren", body);
  const ext = () => (store.format === "jpeg" ? "jpg" : "png"), file = () => `${slug(doc.name)}.${ext()}`;
  const change = () => { result = null; try { localStorage.setItem("export", JSON.stringify(store)); } catch { /* privates Fenster */ } draw(); };
  const check = (k: "grid" | "objects" | "creatures", label: string, hint: string) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: store[k], onchange: (e: Event) => { store[k] = (e.target as HTMLInputElement).checked; change(); } }), h("span", null, label, h("small", null, hint)));

  async function build(btn: HTMLButtonElement) {
    btn.disabled = true; btn.textContent = "Karte wird gezeichnet …"; await new Promise((r) => setTimeout(r, 40));
    try {
      await document.fonts.load("700 20px 'Alegreya Sans'");
      const ppc = Math.min(store.ppc, maxPpc(doc)), cv = renderMap(doc, ppc, { ground: true, grid: store.grid, secret: false, static: true, objects: store.objects, creatures: store.creatures });
      const img = await new Promise<Blob | null>((r) => cv.toBlob(r, `image/${store.format}`, 0.9)); cv.width = cv.height = 0;
      if (!img) throw new Error("leer");
      result = { img, ppc };
    } catch { toast("Das Bild ist zu groß für dieses Gerät. Wähle weniger Pixel pro Feld."); }
    draw();
  }

  function draw() {
    const { w, h: hh } = worldSize(doc.grid), max = maxPpc(doc), ppc = Math.min(store.ppc, max);
    body.replaceChildren();
    if (result) {
      const r = result, path = [store.folder.trim().replace(/^\/+|\/+$/g, ""), file()].filter(Boolean).join("/"), scene = JSON.stringify(foundryScene(doc, r.ppc, path), null, 1);
      body.append(
        h("p", null, `Das Bild ist fertig: ${Math.round(w * r.ppc)} × ${Math.round(hh * r.ppc)} Pixel, ${(r.img.size / 1e6).toFixed(1).replace(".", ",")} MB.`),
        h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: () => deliver(r.img, file()) }, "Bild sichern"), h("button", { type: "button", class: "main", onclick: () => deliver(new Blob([scene], { type: "application/json" }), `${slug(doc.name)}-szene.json`) }, "Szenendaten sichern")),
        h("h3", null, "So kommt die Karte in Foundry"),
        h("ol", null,
          h("li", null, "Lade das Bild im Dateibrowser von Foundry hoch, sodass es hier liegt: ", h("code", null, path)),
          h("li", null, "Lege eine neue, leere Szene an."),
          h("li", null, "Öffne das Kontextmenü der Szene, wähle „Daten importieren“ (Import Data) und nimm die Szenendatei.")),
        h("p", { class: "hint" }, "Wände, Türen, Fenster und Raster sind danach eingerichtet. Der Import ersetzt den Inhalt der gewählten Szene."),
        h("button", { type: "button", onclick: () => { result = null; draw(); } }, "Einstellungen ändern"));
      return;
    }
    const go = h("button", { type: "button", class: "main", onclick: () => build(go) }, "Export erzeugen");
    body.append(
      h("div", { class: "field" }, h("span", null, "Pixel pro Feld"), segmented("Pixel pro Feld", [["70", "70"], ["100", "100"], ["140", "140"], ["200", "200"]], String(store.ppc), (v) => { store.ppc = Number(v); change(); }),
        h("small", null, `${Math.round(w * ppc)} × ${Math.round(hh * ppc)} Pixel`, store.ppc > max ? `, für dieses Gerät auf ${max} Pixel pro Feld begrenzt` : "")),
      h("div", { class: "field" }, h("span", null, "Bildformat"), segmented("Bildformat", [["jpeg", "JPG, kleine Datei"], ["png", "PNG, verlustfrei"]], store.format, (v) => { store.format = v; change(); })),
      check("grid", "Raster einzeichnen", "Für Foundry nicht nötig, dort liegt das Raster darüber."),
      check("objects", "Möbel und Gegenstände einzeichnen", "Sie werden Teil des Kartenbilds."),
      check("creatures", "Kreaturen einzeichnen", "In Foundry nimmst Du dafür besser Tokens."),
      h("label", { class: "field" }, h("span", null, "Bildordner in Foundry"), h("input", { type: "text", value: store.folder, autocapitalize: "off", spellcheck: false, onchange: (e: Event) => { store.folder = (e.target as HTMLInputElement).value; try { localStorage.setItem("export", JSON.stringify(store)); } catch { /* privates Fenster */ } } }), h("small", null, "Relativ zum Datenordner „Data“")),
      ...(doc.doors.some((x) => x.kind === "secret") ? [h("p", { class: "hint" }, "Geheimtüren erscheinen im Bild als normale Wand.")] : []),
      h("div", { class: "row" }, go, h("button", { type: "button", onclick: () => deliver(new Blob([bundle(doc)], { type: "application/json" }), `${slug(doc.name)}.battlemap.json`) }, "Kartendatei sichern")),
      h("p", { class: "hint" }, "Mit der Kartendatei zeichnest Du auf einem anderen Gerät weiter. Eigene Elemente der Karte sind darin enthalten."));
  }
  draw();
}
