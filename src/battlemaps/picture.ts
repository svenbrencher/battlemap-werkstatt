import { saveAssets, type Asset } from "./assets";
import { catSelect } from "./library";
import { readImage, toCanvas } from "./sheet";
import type { Pixels } from "./slice";
import { uid } from "./types";
import { dialog, h, segmented, toast } from "../shared/ui";

/** Ein einzelnes Bild, etwa ein transparentes PNG, unverändert als Element auf die Karte setzen. */

const MAX = 1400;
/** Leeren Rand abschneiden, sonst sitzen die Griffe weit neben dem Motiv. */
export function trim(p: Pixels): { x: number; y: number; w: number; h: number; clear: boolean } | null {
  let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1, clear = false;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const a = p.data[(y * p.w + x) * 4 + 3]; if (a < 250) clear = true; if (a > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, clear };
}

export async function openPicture(file: File, place: (id: string) => void) {
  let px: Pixels; try { px = await readImage(file); } catch { toast("Dieses Bild lässt sich nicht lesen. Nimm PNG, JPG oder WebP."); return; }
  const box = trim(px); if (!box) { toast("Dieses Bild ist vollständig durchsichtig."); return; }
  const k = Math.min(1, MAX / Math.max(box.w, box.h)), c = h("canvas", { width: Math.max(1, Math.round(box.w * k)), height: Math.max(1, Math.round(box.h * k)), class: "picture" }), x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high"; x.drawImage(toCanvas(px), box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  // Größte Seite höchstens 30 Felder, kleinste mindestens 0,05: So prüft es auch der Geräte-Sync.
  const ratio = box.h / box.w, lo = Math.max(0.1, 0.05 / ratio), hi = Math.min(30, 30 / ratio); if (lo > hi) { toast("Dieses Bild ist zu schmal."); return; }
  const st = { cat: "Gegenstände" as string, layer: "objects" as "static" | "objects", w: Math.max(lo, Math.min(hi, ratio > 1 ? 3 / ratio : 3)) };
  const name = h("input", { type: "text", maxLength: 80, value: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Bild", "aria-label": "Name" });
  const width = h("input", { type: "number", min: "0.1", max: "30", step: "any", inputMode: "decimal", value: String(Math.round(st.w * 10) / 10), "aria-label": "Breite in Feldern", onchange: () => { const v = Number(width.value); st.w = Math.max(lo, Math.min(hi, v > 0 ? v : 3)); width.value = String(Math.round(st.w * 100) / 100); } });
  const layer = h("div", null), draw = () => layer.replaceChildren(segmented("Ebene", [["static", "Unter Objekten"], ["objects", "Bei den Objekten"]], st.layer, (v) => { st.layer = v; draw(); })); draw();
  const cat = catSelect("Gegenstände", false, (v) => { st.cat = v; });
  const go = h("button", { type: "button", class: "main big", onclick: async () => {
    go.disabled = true; const id = `u-${uid()}`;
    // WebP hält Transparenz klein. Safari schreibt es nicht und liefert dann von selbst PNG.
    const src = box.clear ? c.toDataURL("image/webp", 0.92) : c.toDataURL("image/jpeg", 0.88);
    const a: Asset = { id, set: "bilder", setName: "Eingefügte Bilder", name: name.value.trim() || "Bild", cat: st.cat, w: st.w, h: st.w * ratio, src, created: Date.now(), layer: st.layer };
    try { if (!(await saveAssets([a]))) throw 0; } catch { toast("Das Bild ließ sich nicht speichern. Vielleicht ist der Speicher voll."); go.disabled = false; return; }
    d.close(); place(id);
  } }, "Auf die Karte setzen");
  const d = dialog("Bild einfügen", h("div", { class: "stack" }, h("div", { class: "picbox" }, c),
    h("label", { class: "field" }, h("span", null, "Name"), name), h("label", { class: "field" }, h("span", null, "Breite in Feldern"), width),
    h("div", { class: "field" }, h("span", null, "Ablage"), cat), h("div", { class: "field" }, h("span", null, "Ebene"), layer), go,
    h("small", null, "Das Bild liegt danach auch in Deiner Bibliothek.")));
}
