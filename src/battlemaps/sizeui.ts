import { tr } from "../shared/i18n";
import { worldSize } from "./grid";
import { renderMap } from "./render";
import { gridAfter, MAX, MIN, resized, shiftOf, stepOf, type Edges } from "./resize";
import type { MapDoc } from "./types";
import { dialog, h, icon } from "../shared/ui";

const SIDES: [keyof Edges, string][] = [["top", "oben"], ["left", "links"], ["right", "rechts"], ["bottom", "unten"]];
/** Beschreibt die Größe so, wie das Raster zählt. */
export const sizeText = (d: Pick<MapDoc, "grid">) => (d.grid.kind.startsWith("hex") ? `${d.grid.cols} Spalten × ${d.grid.rows} Reihen` : `${d.grid.cols} × ${d.grid.rows} Felder`);

export function openSize(doc: MapDoc, apply: (d: MapDoc) => void) {
  const e: Edges = { left: 0, right: 0, top: 0, bottom: 0 }, g = doc.grid, old = worldSize(g), W = 480, H = 360, cv = h("canvas", { width: W, height: H, "aria-hidden": "true" }), info = h("p", { role: "status" }), warn = h("p", { class: "err" });
  const pic = renderMap(doc, Math.min(12, 420 / Math.max(old.w, old.h)), { ground: true, grid: false, secret: true, static: true, objects: true, creatures: true });
  const span = (s: keyof Edges) => (s === "left" || s === "right" ? g.cols + e.left + e.right : g.rows + e.top + e.bottom), rows: (() => void)[] = [];
  const put = (s: keyof Edges, v: number) => { const k = stepOf(g, s), rest = span(s) - e[s], lo = Math.ceil((MIN - rest) / k) * k, hi = Math.floor((MAX - rest) / k) * k; e[s] = Math.max(lo, Math.min(Math.max(hi, 0), Math.round(v / k) * k)); draw(); };
  const step = ([s, name]: [keyof Edges, string]) => {
    const k = stepOf(g, s), f = h("input", { type: "number", step: String(k), "aria-label": `Felder ${name}`, onchange: () => put(s, Number(f.value) || 0) });
    const b = (i: string, label: string, by: number) => h("button", { type: "button", class: "ico", "aria-label": `${name} ${label}`, onclick: () => put(s, e[s] + by) }, icon(i)), less = b("minus", "wegnehmen", -k), more = b("plus", "ansetzen", k);
    rows.push(() => { f.value = e[s] > 0 ? String(e[s]) : String(e[s]); less.disabled = span(s) - k < MIN; more.disabled = span(s) + k > MAX; });
    return h("div", { class: `edge ${s}` }, h("span", null, name), less, f, more);
  };
  const go = h("button", { type: "button", class: "main", onclick: () => { d.close(); apply(resized(doc, e).doc); } }, "Größe übernehmen");
  function draw() {
    rows.forEach((f) => f()); const next = gridAfter(g, e), n = worldSize(next), [dx, dy] = shiftOf(g, e), r = resized(doc, e), same = !e.left && !e.right && !e.top && !e.bottom;
    // Alte und neue Fläche passen gemeinsam ins Bild. Weggefallenes bleibt blass zu sehen.
    const x0 = Math.min(0, dx), y0 = Math.min(0, dy), x1 = Math.max(n.w, dx + old.w), y1 = Math.max(n.h, dy + old.h), k = Math.min((W - 16) / (x1 - x0), (H - 16) / (y1 - y0)), c = cv.getContext("2d")!, css = getComputedStyle(document.documentElement), col = (v: string) => css.getPropertyValue(v).trim();
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.setTransform(k, 0, 0, k, W / 2 - ((x0 + x1) / 2) * k, H / 2 - ((y0 + y1) / 2) * k);
    c.globalAlpha = 0.25; c.drawImage(pic, dx, dy, old.w, old.h); c.globalAlpha = 1; c.fillStyle = col("--raise"); c.fillRect(0, 0, n.w, n.h);
    c.save(); c.beginPath(); c.rect(0, 0, n.w, n.h); c.clip(); c.drawImage(pic, dx, dy, old.w, old.h); c.restore();
    c.lineWidth = 4 / k; c.strokeStyle = col("--accent"); c.strokeRect(0, 0, n.w, n.h);
    info.replaceChildren(h("strong", null, sizeText({ grid: next })), same ? "" : tr(`, bisher ${sizeText(doc)}`)); go.disabled = same;
    warn.textContent = tr(r.lost ? (r.lost === 1 ? "Ein Teil liegt dann außerhalb und fällt weg." : `${r.lost} Teile liegen dann außerhalb und fallen weg.`) : "");
  }
  const d = dialog("Kartengröße", h("div", { class: "stack" }, h("div", { class: "resize" }, ...SIDES.map(step), cv), info, warn, h("div", { class: "row" }, go, h("button", { type: "button", onclick: () => d.close() }, "Abbrechen"))));
  draw();
}
