import { saveAssets, type Asset } from "./assets";
import { catSelect, splitTags } from "./library";
import { uid } from "./types";
import { dialog, h, icon, toast } from "../shared/ui";

/** Größere Kacheln verkleinern: Mehr als 1024 Pixel sieht man auf der Karte nicht, der Sync wird aber langsam. */
const MAX = 1024;

/**
 * Wie stark springt das Bild an der Kante, verglichen mit benachbarten Pixeln im Inneren?
 * Um 1 herum passt die Kachel nahtlos, deutlich darüber sieht man die Kante.
 */
export function seam(d: Uint8ClampedArray, w: number, hh: number): number {
  const diff = (a: number, b: number) => Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]);
  let ex = 0, ix = 0, ey = 0, iy = 0;
  const cols = [0.2, 0.4, 0.6, 0.8].map((k) => Math.floor(w * k)), rows = [0.2, 0.4, 0.6, 0.8].map((k) => Math.floor(hh * k)), at = (x: number, y: number) => (y * w + x) * 4;
  for (let y = 0; y < hh; y++) { ex += diff(at(0, y), at(w - 1, y)); for (const x of cols) ix += diff(at(x, y), at(x + 1, y)) / cols.length; }
  for (let x = 0; x < w; x++) { ey += diff(at(x, 0), at(x, hh - 1)); for (const y of rows) iy += diff(at(x, y), at(x, y + 1)) / rows.length; }
  return Math.max((ex / hh + 4) / (ix / hh + 4), (ey / w + 4) / (iy / w + 4));
}

interface Draft { name: string; img: HTMLCanvasElement; src: string; cat: string; cells: number; straight: boolean; seam: number }
async function read(file: File): Promise<Draft> {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    // SVG aus Illustrator trägt nicht immer eine feste Größe
    const w0 = img.naturalWidth || MAX, h0 = img.naturalHeight || MAX, vector = file.type.includes("svg"), k = vector ? MAX / Math.max(w0, h0) : Math.min(1, MAX / Math.max(w0, h0));
    const w = Math.max(8, Math.round(w0 * k)), hh = Math.max(8, Math.round(h0 * k)), c = h("canvas", { width: w, height: hh }), x = c.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, w, hh);
    // Durchsichtige Stellen mit dem Grundton des Bildes schließen, ein Boden darf keine Löcher haben
    const one = h("canvas", { width: 1, height: 1 }), q = one.getContext("2d")!; q.imageSmoothingQuality = "high"; q.drawImage(c, 0, 0, 1, 1); const [r, g, b, a] = q.getImageData(0, 0, 1, 1).data;
    x.globalCompositeOperation = "destination-over"; x.fillStyle = a ? `rgb(${r},${g},${b})` : "#888"; x.fillRect(0, 0, w, hh);
    return { name: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 60) || "Boden", img: c, src: c.toDataURL("image/jpeg", 0.9), cat: "Gebaut", cells: 4, straight: true, seam: seam(x.getImageData(0, 0, w, hh).data, w, hh) };
  } finally { URL.revokeObjectURL(url); }
}

export function openFloorImport(done: (set: string) => void) {
  const body = h("div", { class: "stack" }), d = dialog("Böden importieren", body); d.classList.add("wide");
  const file = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: () => { const f = [...(file.files ?? [])]; file.value = ""; if (f.length) void load(f); } }); d.append(file);
  d.addEventListener("dragover", (e) => e.preventDefault());
  d.addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])].filter((x) => x.type.startsWith("image/")); if (f.length) void load(f); });
  const list: Draft[] = [];

  async function load(files: File[]) {
    const r = await Promise.allSettled(files.map(read)); let bad = 0; for (const x of r) x.status === "fulfilled" ? list.push(x.value) : bad++;
    if (bad) toast(bad === 1 ? "Ein Bild ist nicht lesbar. Nimm PNG, JPG, WebP oder SVG." : `${bad} Bilder sind nicht lesbar. Nimm PNG, JPG, WebP oder SVG.`); if (list.length) check();
  }
  function start() {
    body.replaceChildren(h("p", null, "Wähle eine oder mehrere Kacheln, die sich an allen Seiten nahtlos wiederholen. PNG, JPG, WebP und SVG gehen."),
      h("button", { type: "button", class: "main big", onclick: () => file.click() }, "Bilder wählen"),
      h("p", { class: "hint" }, "Aus Illustrator: Muster anlegen, eine einzelne Musterkachel mit der Zeichenfläche deckungsgleich legen und als PNG mit 1024 Pixeln exportieren. Die Zeichenfläche braucht ganze Pixelmaße, sonst bleibt eine feine Linie."));
  }
  function check() {
    const setName = h("input", { type: "text", value: "Eigene Böden", maxLength: 60 }), tags = h("input", { type: "text", placeholder: "z. B. Burg, Winter", autocapitalize: "off" });
    const cards = list.map((f) => {
      const view = h("canvas", { width: 320, height: 200, class: "tiled", "aria-label": "Kachel wiederholt" });
      const draw = () => { const c = view.getContext("2d")!, w = f.cells * 40, hh = (w * f.img.height) / f.img.width; c.imageSmoothingQuality = "high"; for (let y = 0; y < 200; y += hh) for (let x = 0; x < 320; x += w) c.drawImage(f.img, x, y, w, hh); c.strokeStyle = "rgba(18,14,20,.35)"; c.lineWidth = 1; c.beginPath(); for (let i = 40; i < 320; i += 40) { c.moveTo(i + 0.5, 0); c.lineTo(i + 0.5, 200); } for (let i = 40; i < 200; i += 40) { c.moveTo(0, i + 0.5); c.lineTo(320, i + 0.5); } c.stroke(); };
      draw();
      const name = h("input", { type: "text", value: f.name, maxLength: 60, "aria-label": "Name", onchange: () => { f.name = name.value.trim() || f.name; name.value = f.name; } });
      return h("li", null, view, h("div", null, h("div", { class: "namer" }, name, h("button", { type: "button", class: "ico", "aria-label": `${f.name} entfernen`, onclick: () => { list.splice(list.indexOf(f), 1); list.length ? check() : start(); } }, icon("trash"))),
        h("div", { class: "pair even" }, catSelect(f.cat, true, (v) => { f.cat = v; }), h("select", { "aria-label": "Breite einer Kachel in Feldern", onchange: (e: Event) => { f.cells = Number((e.target as HTMLSelectElement).value); draw(); } }, [1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => h("option", { value: String(n), selected: n === f.cells }, n === 1 ? "1 Feld breit" : `${n} Felder breit`)))),
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: f.straight, onchange: (e: Event) => { f.straight = (e.target as HTMLInputElement).checked; } }), h("span", null, "Gerade Kante", h("small", null, "Aus für Natur, dann franst der Rand aus."))),
        f.seam > 2.2 ? h("p", { class: "err" }, "Die Ränder passen vermutlich nicht nahtlos aneinander. Prüfe die Vorschau.") : null));
    });
    const go = h("button", { type: "button", class: "main", onclick: async () => {
      go.disabled = true; const set = uid(), now = Date.now(), t = splitTags(tags.value), title = setName.value.trim() || "Eigene Böden";
      const l = list.map((f, i): Asset => ({ id: `f-${uid()}`, set, setName: title, name: f.name, cat: f.cat, w: f.cells, h: Math.min(30, Math.max(0.05, (f.cells * f.img.height) / f.img.width)), src: f.src, created: now + i, ...(t.length ? { tags: t } : {}), ...(f.straight ? { straight: true } : {}) }));
      try { await saveAssets(l); } catch { go.disabled = false; toast("Speichern klappt nicht. Vielleicht ist der Speicher voll."); return; }
      d.close(); toast(l.length === 1 ? "1 Boden ist jetzt in Deiner Bibliothek." : `${l.length} Böden sind jetzt in Deiner Bibliothek.`); done(l[0].id);
    } }, "In die Bibliothek legen");
    body.replaceChildren(h("p", { class: "hint" }, "Die Vorschau zeigt die Kachel mehrfach nebeneinander, darüber liegt das Raster der Karte."), h("ul", { class: "names floors" }, cards),
      h("div", { class: "pair even" }, h("label", { class: "field" }, h("span", null, "Name des Sets"), setName), h("label", { class: "field" }, h("span", null, "Tags für alle"), tags)),
      h("div", { class: "row" }, go, h("button", { type: "button", onclick: () => file.click() }, "Weitere Bilder")));
  }
  start();
}
