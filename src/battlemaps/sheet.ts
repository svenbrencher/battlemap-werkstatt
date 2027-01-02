import { german, tr } from "../shared/i18n";
import { assets, catNow, layerFor, removeAsset, saveAssets, standard, type Asset } from "./assets";
import { catSelect, splitTags, usedOn } from "./library";
import { PROPS, type Category } from "./props";
import { sheetPrompt, THEMES } from "./prompts";
import { castOf, cutout, extract, findBackdrop, segment, uncast, type Backdrop, type Edits, type Part, type Line, type Pixels, type Segments } from "./slice";
import { isOwnFloor } from "./textures";
import { uid } from "./types";
import { deliver, FILE_TYPE, dialog, h, icon, segmented, slug, toast } from "../shared/ui";

/** Größere Vorlagen verkleinern: iPhone und iPad haben für Bilddaten wenig Spielraum. */
const MAX_AREA = 6_000_000, MAX_SPRITE = 640;

const memo = { theme: THEMES[0].name, text: THEMES[0].items.join("\n") };
try { Object.assign(memo, JSON.parse(localStorage.getItem("prompt-2") ?? "{}")); } catch { /* Vorgabe genügt */ }
const remember = () => { try { localStorage.setItem("prompt-2", JSON.stringify(memo)); } catch { /* privates Fenster */ } };
/** Unveränderte Beispiele erscheinen in der Sprache der App. */
const shown = () => memo.text.split("\n").map(tr).join("\n");
const lines = () => shown().split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 16);

const KEYS: [RegExp, Category, number][] = [
  [/fackel|feuerschale/, "Fackeln und Feuerschalen", 0.7], [/kronleuchter/, "Kerzen und Leuchter", 1], [/stehlampe|laternenpfahl/, "Laternen", 1], [/kohlebecken|lagerfeuer/, "Feuerstellen", 1], [/leuchter|kerze/, "Kerzen und Leuchter", 0.6], [/laterne|lampe|lampion/, "Laternen", 0.6], [/leucht\w*pilz|leucht\w*kristall/, "Magisches Licht", 1],
  [/topf|kessel/, "Küche und Haushalt", 1], [/fass|truhe|kiste/, "Behälter", 1], [/amboss/, "Werkzeug", 1], [/kette/, "Kerker und Folter", 1], [/feuer/, "Feuerstellen", 1],
  [/zelt/, "Reise und Lager", 3], [/boot|kahn|floß|kanu/, "Boote", 3], [/schiff/, "Schiffe und Schiffsteile", 5], [/kran/, "Hebel und Mechanik", 3], [/ritual|kreis aus/, "Magische Kreise und Runen", 3], [/altar/, "Kultobjekte", 2], [/sarkophag|sarg/, "Gräber und Grüfte", 2], [/grabstein/, "Gräber und Grüfte", 1], [/säule|statue/, "Säulen und Statuen", 1], [/ofen|kamin/, "Kamine und Öfen", 1], [/wegweiser/, "Reise und Lager", 1],
  [/treppe|leiter(?!wagen)/, "Treppen und Leitern", 2], [/brunnen|becken/, "Brunnen und Becken", 2], [/brücke|steg\b/, "Brücken und Stege", 3],
  [/baum(?!stumpf)|stamm/, "Laubbäume", 3], [/stumpf/, "Tote Bäume und Stümpfe", 1], [/fels/, "Felsen", 1], [/busch|hecke/, "Büsche und Hecken", 1], [/pilz/, "Pilze", 1], [/pflanze|farn|blume/, "Blumen und Kräuter", 1],
  [/teppich|fell/, "Teppiche und Vorhänge", 2], [/theke/, "Theken und Ladeneinrichtung", 3], [/lang\w* .*tisch|tafel/, "Tische", 3], [/tisch|werkbank/, "Tische", 2], [/regal/, "Schränke und Regale", 2], [/bett/, "Betten", 2], [/bank/, "Sitzmöbel", 2], [/stuhl|hocker/, "Sitzmöbel", 0.75], [/schrank/, "Schränke und Regale", 1], [/thron/, "Sitzmöbel", 1],
  [/sack|bottich|stapel/, "Behälter", 1], [/käfig/, "Kerker und Folter", 1], [/schwein/, "Haus- und Reittiere", 1], [/puppe|ständer/, "Waffen und Rüstungen", 1], [/blasebalg/, "Werkzeug", 1], [/haufen|rolle\b|netz/, "Gegenstände", 1], [/karren|wagen/, "Karren und Wagen", 2],
  [/schwert|schild/, "Waffen und Rüstungen", 0.5], [/buch|bücher|schriftrolle|globus/, "Bücher und Schriften", 0.5], [/mörser/, "Alchemie", 0.5], [/barren/, "Schätze", 0.5], [/laute/, "Instrumente und Spiele", 0.5], [/rucksack|tau\b/, "Reise und Lager", 0.5], [/anker/, "Schiffe und Schiffsteile", 1], [/kugel|urne/, "Gegenstände", 0.5],
];
/** Schätzt Kategorie und Länge aus dem Namen; beides bleibt änderbar. */
export function guess(name: string): { cat: Category; size: number } {
  const n = german(name).toLowerCase(), p = PROPS.find((q) => q.name.toLowerCase() === n); if (p) return { cat: p.sub ?? p.cat, size: Math.max(p.w, p.h) };
  const k = KEYS.find(([r]) => r.test(n)); return k ? { cat: k[1], size: k[2] } : { cat: "Gegenstände", size: 1 };
}

export const toCanvas = (p: Pixels) => { const c = h("canvas", { width: p.w, height: p.h }); c.getContext("2d")!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), 0, 0); return c; };
function encode(p: Pixels): string {
  const c = toCanvas(p), k = Math.min(1, MAX_SPRITE / Math.max(p.w, p.h)); if (k === 1) return c.toDataURL("image/png");
  const s = h("canvas", { width: Math.max(1, Math.round(p.w * k)), height: Math.max(1, Math.round(p.h * k)) }), x = s.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, s.width, s.height); return s.toDataURL("image/png");
}

export async function readImage(file: Blob): Promise<Pixels> {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, Math.sqrt(MAX_AREA / (img.naturalWidth * img.naturalHeight))), w = Math.max(1, Math.round(img.naturalWidth * k)), hh = Math.max(1, Math.round(img.naturalHeight * k));
    const c = h("canvas", { width: w, height: hh }), x = c.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, w, hh);
    const d = x.getImageData(0, 0, w, hh); c.width = c.height = 0; return { w, h: hh, data: d.data };
  } finally { URL.revokeObjectURL(url); }
}

/** Drei Schritte: Prompt und Bild, Zuschnitt prüfen, benennen. */
export function openImport(done: (set: string) => void) {
  const body = h("div", { class: "stack" }), d = dialog("Elemente importieren", body); d.classList.add("wide");
  const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: () => { const f = file.files?.[0]; file.value = ""; if (f) void load(f); } });
  d.append(file);
  d.addEventListener("dragover", (e) => e.preventDefault());
  d.addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) void load(f); });
  d.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); void load(f); } });

  async function load(f: Blob) {
    body.replaceChildren(h("p", null, "Das Bild wird zerlegt …")); await new Promise((r) => setTimeout(r, 40));
    try { stepCut(await readImage(f)); } catch { toast("Dieses Bild lässt sich nicht lesen. Nimm PNG, JPG oder WebP."); stepSource(); }
  }

  function stepSource() {
    const out = h("p", { class: "prompt" }), count = h("small", null);
    const show = () => { const l = lines(); out.textContent = sheetPrompt(l.length ? l : THEMES[0].items); count.textContent = tr(l.length > 9 ? `${l.length} Objekte. Ab 10 überlappen sie sich leichter.` : `${l.length} Objekte, höchstens 9 sind sinnvoll.`); };
    const area = h("textarea", { rows: 7, value: shown(), "aria-label": "Objekte, eines pro Zeile", oninput: () => { memo.text = area.value; remember(); show(); } });
    show();
    body.replaceChildren(
      h("div", { class: "two" },
        h("section", { class: "stack" }, h("h3", null, "Bild importieren"),
          h("p", { class: "hint" }, "Ein Bild mit mehreren Objekten auf einfarbigem oder transparentem Grund. Die Werkstatt stellt sie frei und trennt sie."),
          h("button", { type: "button", class: "main big", onclick: () => file.click() }, "Bild wählen"),
          h("p", { class: "hint" }, "Am Mac geht auch Hineinziehen oder Einfügen mit ⌘V.")),
        h("section", { class: "stack" }, h("h3", null, "Neues Set erzeugen"),
          h("label", { class: "field" }, h("span", null, "Thema"), h("select", { onchange: (e: Event) => { const t = THEMES.find((x) => x.name === (e.target as HTMLSelectElement).value)!; memo.theme = t.name; memo.text = t.items.join("\n"); area.value = shown(); remember(); show(); } }, THEMES.map((t) => h("option", { value: t.name, selected: t.name === memo.theme }, t.name)))),
          h("label", { class: "field" }, h("span", null, "Objekte, eines pro Zeile"), area, count),
          out,
          h("p", { class: "hint" }, "In Firefly das Modell Gemini (Nano Banana) wählen. Es trifft die Draufsicht am besten. Seitenverhältnis 1:1."),
          h("button", { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(out.textContent!); toast("Prompt kopiert."); } catch { getSelection()?.selectAllChildren(out); toast("Kopieren ist gesperrt. Der Prompt ist markiert, kopiere ihn von Hand."); } } }, "Prompt kopieren"))));
  }

  function stepCut(src: Pixels) {
    const bg: Backdrop = findBackdrop(src), edits: Edits = { cuts: [], merges: [], whole: false };
    let strength = 0.5, shadow = true, mode: "tap" | "cut" = "tap", cut!: Pixels, seg!: Segments, sheet!: HTMLCanvasElement, picked = new Set<number>(), off: [number, number][] = [], drag: [number, number][] | null = null, tint: boolean | null = null;
    const history: string[] = [];
    const view = h("canvas", { class: "sheetview", "aria-label": "Erkannte Elemente" }), bar = h("div", { class: "row tight" }), foot = h("div", { class: "row" });
    const at = (x: number, y: number) => seg.labels[Math.min(seg.lh - 1, Math.max(0, Math.floor(y / seg.f))) * seg.lw + Math.min(seg.lw - 1, Math.max(0, Math.floor(x / seg.f)))];
    /** Ein Punkt, der sicher auf dem Element liegt; die Mitte könnte im Loch eines Rings landen. */
    const anchor = (p: Part): [number, number] => { let best: [number, number] = [p.x0, p.y0], bd = Infinity; const cx = (p.x0 + p.x1) / 2, cy = (p.y0 + p.y1) / 2; for (let y = p.y0 + seg.f / 2; y < p.y1; y += seg.f) for (let x = p.x0 + seg.f / 2; x < p.x1; x += seg.f) if (at(x, y) === p.id) { const q = (x - cx) ** 2 + (y - cy) ** 2; if (q < bd) { bd = q; best = [x, y]; } } return best; };
    const skipped = () => new Set(off.map(([x, y]) => at(x, y)));
    const kept = () => { const s = skipped(); return seg.parts.filter((p) => !s.has(p.id)); };
    const mark = () => history.push(JSON.stringify({ e: edits, off }));
    const label = () => { seg = segment(cut, edits); picked = new Set(); paint(); };
    const recut = () => { cut = cutout(src, bg, strength, shadow); tint ??= castOf(cut, bg) > 8; if (tint) uncast(cut, bg); sheet = toCanvas(cut); label(); };

    function paint() {
      const k = Math.min(1, 1100 / Math.max(src.w, src.h)); view.width = Math.round(src.w * k); view.height = Math.round(src.h * k);
      const c = view.getContext("2d")!, skip = skipped(); c.imageSmoothingQuality = "high";
      c.fillStyle = "#d8dcd6"; c.fillRect(0, 0, view.width, view.height); c.fillStyle = "#bcc5c0"; for (let y = 0; y < view.height; y += 14) for (let x = (y / 14) % 2 ? 14 : 0; x < view.width; x += 28) c.fillRect(x, y, 14, 14);
      c.drawImage(sheet, 0, 0, view.width, view.height);
      let n = 0;
      for (const p of seg.parts) {
        const x = p.x0 * k, y = p.y0 * k, w = (p.x1 - p.x0) * k, hh = (p.y1 - p.y0) * k, s = skip.has(p.id), sel = picked.has(p.id);
        if (s) { c.fillStyle = "rgba(216,220,214,.78)"; c.fillRect(x, y, w, hh); }
        c.setLineDash(s ? [6, 6] : []); c.lineWidth = sel ? 6 : 3; c.strokeStyle = s ? "#7d8a88" : sel ? "#c97a00" : "#17606c"; c.strokeRect(x, y, w, hh); c.setLineDash([]);
        if (sel) { c.fillStyle = "rgba(255,209,92,.25)"; c.fillRect(x, y, w, hh); }
        if (!s) { c.fillStyle = sel ? "#c97a00" : "#17606c"; c.fillRect(x, y, 34, 28); c.fillStyle = "#fff"; c.font = "700 20px 'Alegreya Sans', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(++n), x + 17, y + 15); }
      }
      c.lineWidth = 4; c.strokeStyle = "#c02a20"; c.lineCap = "round"; for (const l of [...edits.cuts, ...strokes(drag ?? [])]) { c.beginPath(); c.moveTo(l[0] * k, l[1] * k); c.lineTo(l[2] * k, l[3] * k); c.stroke(); } c.lineCap = "butt";
      controls();
    }
    function controls() {
      // Beim Auswählen darf der Finger scrollen, beim Trennen zeichnet er.
      view.style.touchAction = mode === "cut" ? "none" : "pan-y";
      const n = kept().length, sel = seg.parts.filter((p) => picked.has(p.id)), skip = skipped(), allOff = sel.length > 0 && sel.every((p) => skip.has(p.id));
      bar.replaceChildren(segmented("Werkzeug", [["tap", "Auswählen"], ["cut", "Trennen"]], mode, (v) => { mode = v; picked.clear(); paint(); }),
        h("button", { type: "button", disabled: sel.length < 2, onclick: () => { mark(); edits.merges.push(sel.map(anchor)); label(); } }, "Zusammenfassen"),
        h("button", { type: "button", disabled: !sel.length, onclick: () => { mark(); const pts = sel.map(anchor); if (allOff) { const ids = new Set(sel.map((p) => p.id)); off = off.filter(([x, y]) => !ids.has(at(x, y))); } else off.push(...pts); picked.clear(); paint(); } }, allOff ? "Übernehmen" : "Weglassen"),
        h("button", { type: "button", disabled: !history.length, class: "ico", "aria-label": "Rückgängig", onclick: () => { const q = JSON.parse(history.pop()!); Object.assign(edits, q.e); off = q.off; label(); } }, icon("undo")));
      foot.replaceChildren(h("button", { type: "button", class: "main", disabled: !n, onclick: () => next() }, n === 1 ? "Weiter mit 1 Element" : `Weiter mit ${n} Elementen`), h("button", { type: "button", onclick: stepSource }, "Anderes Bild"));
    }
    const strokes = (l: [number, number][]): Line[] => l.slice(1).map((p, i) => [...l[i], ...p]);
    const pos = (e: PointerEvent): [number, number] => { const r = view.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * src.w, ((e.clientY - r.top) / r.height) * src.h]; };
    view.addEventListener("pointerdown", (e) => { if (mode === "cut") { view.setPointerCapture(e.pointerId); drag = [pos(e)]; } });
    view.addEventListener("pointermove", (e) => { if (drag) { const q = pos(e), l = drag[drag.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 5) return; drag.push(q); paint(); } });
    view.addEventListener("pointercancel", () => { drag = null; paint(); });
    view.addEventListener("pointerup", () => {
      if (!drag) return; const l = drag; drag = null; if (l.length < 2) { paint(); return; }
      const before = seg.parts.length; mark(); edits.cuts.push(...strokes(l)); label();
      if (seg.parts.length <= before) { const q = JSON.parse(history.pop()!); Object.assign(edits, q.e); label(); toast("Hier trennt sich nichts. Zieh die Linie ganz durch das Element."); }
    });
    view.addEventListener("click", (e) => {
      if (mode !== "tap") return; const [x, y] = pos(e as PointerEvent);
      const p = seg.parts.find((q) => q.id === at(x, y)) ?? seg.parts.filter((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1).sort((a, b) => a.area - b.area)[0];
      if (p) picked.has(p.id) ? picked.delete(p.id) : picked.add(p.id); else picked.clear(); paint();
    });
    function next() {
      const list = kept(), names = lines(), fit = list.length === names.length, now = Date.now(), set = uid(), title = fit ? memo.theme : "Eigenes Set";
      const found = list.map((p, i): Asset => {
        const px = extract(cut, seg, p), name = fit ? names[i] : `Element ${i + 1}`, g = guess(name), k = g.size / Math.max(px.w, px.h);
        return { id: `u-${uid()}`, set, setName: title, name, cat: g.cat, w: px.w * k, h: px.h * k, src: encode(px), created: now + i };
      });
      stepName(found, true, fit ? "Die Namen stammen aus Deiner Objektliste, in Leserichtung. Prüfe kurz, ob sie passen." : "", () => { body.replaceChildren(...page); paint(); });
    }
    const wait = (f: () => void) => { let t = 0; return () => { clearTimeout(t); t = window.setTimeout(f, 180); }; }, later = wait(recut);
    const tintBox = h("input", { type: "checkbox", onchange: () => { tint = tintBox.checked; recut(); } });
    const page = [h("p", { class: "hint" }, "Tippe Elemente an, um sie zusammenzufassen oder wegzulassen. Mit „Trennen“ ziehst Du eine Linie zwischen zwei Teile, gern auch gebogen an der Kontur entlang."), bar, view,
      h("div", { class: "opts wrap" },
        ...(bg.mode === "alpha" ? [] : [h("label", { class: "range" }, h("span", null, "Hintergrund entfernen"), h("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(strength), oninput: (e: Event) => { strength = Number((e.target as HTMLInputElement).value); later(); } })),
          h("label", { class: "check" }, h("input", { type: "checkbox", checked: shadow, onchange: (e: Event) => { shadow = (e.target as HTMLInputElement).checked; recut(); } }), h("span", null, "Weiche Schatten entfernen"))]),
        ...(bg.mode === "chroma" ? [h("label", { class: "check" }, tintBox, h("span", null, "Farbstich ausgleichen"))] : []),
        h("label", { class: "check" }, h("input", { type: "checkbox", onchange: (e: Event) => { mark(); edits.whole = (e.target as HTMLInputElement).checked; label(); } }), h("span", null, "Alles ist ein einziges Element"))), foot];
    body.replaceChildren(...page); recut(); tintBox.checked = !!tint;
    if (!seg.parts.length) toast("Kein Element gefunden. Verschiebe den Regler oder nimm ein Bild mit einfarbigem Hintergrund.");
  }

  function stepName(list: Asset[], fresh: boolean, note: string, back: () => void) {
    body.replaceChildren(...naming(list, fresh, note, async (l) => { await saveAssets(l); d.close(); toast(l.length === 1 ? "1 Element ist jetzt in Deiner Bibliothek." : `${l.length} Elemente sind jetzt in Deiner Bibliothek.`); done(l[0].set); }, true, h("button", { type: "button", onclick: back }, "Zurück")));
  }
  stepSource();
}

const SIZES = [0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
function naming(list: Asset[], fresh: boolean, note: string, save: (l: Asset[]) => Promise<void>, titled = true, ...more: HTMLElement[]): HTMLElement[] {
  const draft = list.map((a) => ({ ...a, cat: catNow(a) })), gone = new Set<string>();
  const cards = draft.map((a) => {
    let own = !fresh; const floor = isOwnFloor(a.id);
    const long = () => (floor ? a.w : Math.max(a.w, a.h)), sizes = () => (SIZES.some((s) => Math.abs(s - long()) < 0.01) ? SIZES : [...SIZES, long()].sort((x, y) => x - y));
    const fill = () => { if (cat.value !== a.cat) cat.value = a.cat; size.replaceChildren(...sizes().map((s) => h("option", { value: String(s), selected: Math.abs(s - long()) < 0.01 }, `${String(Math.round(s * 100) / 100).replace(".", ",")}`))); };
    const scale = (s: number) => { const k = s / long(); a.w *= k; a.h *= k; };
    const name = h("input", { type: "text", value: a.name, maxLength: 60, "aria-label": "Name", onchange: () => { a.name = name.value.trim() || a.name; name.value = a.name; if (!own) { const g = guess(a.name); a.cat = g.cat; scale(g.size); fill(); } } });
    const cat = catSelect(a.cat, floor, (v) => { const { layer: _, ...o } = a, rest: Partial<Asset> = o; if (!standard(v) && !floor) rest.layer = layerFor(a); delete a.layer; Object.assign(a, rest, { cat: v }); own = true; });
    const size = h("select", { "aria-label": "Länge der längsten Seite", onchange: () => { scale(Number(size.value)); own = true; } });
    fill();
    const card: HTMLElement = h("li", null, h("img", { src: a.src, alt: "", draggable: false }), h("div", null, name, h("div", { class: "pair" }, cat, size)), h("button", { type: "button", class: "ico", "aria-label": `${a.name} entfernen`, onclick: () => { gone.has(a.id) ? gone.delete(a.id) : gone.add(a.id); card.classList.toggle("gone", gone.has(a.id)); } }, icon("trash")));
    return card;
  });
  const title = h("input", { type: "text", value: list[0].setName, maxLength: 60, onchange: () => { title.value = title.value.trim() || list[0].setName; } });
  const tags = h("input", { type: "text", placeholder: "z. B. Taverne, Holz", autocapitalize: "off", maxLength: 200 });
  const go = h("button", { type: "button", class: "main", onclick: async () => {
    const l = draft.filter((a) => !gone.has(a.id)).map((a) => ({ ...a, ...(titled ? { setName: title.value.trim() || a.setName } : {}), ...(fresh && splitTags(tags.value).length ? { tags: splitTags(tags.value) } : {}) }));
    if (fresh && !l.length) { toast("Alle Elemente sind entfernt. Behalte mindestens eines."); return; }
    go.disabled = true;
    try { if (!fresh) for (const id of gone) await removeAsset(id); await save(l); } catch { go.disabled = false; toast("Speichern klappt nicht. Vielleicht ist der Speicher voll oder die Werkstatt in einem anderen Tab offen."); }
  } }, fresh ? "In die Bibliothek legen" : "Änderungen sichern");
  return [...(titled ? [h("label", { class: "field" }, h("span", null, "Name des Sets"), title)] : []), ...(fresh ? [h("label", { class: "field" }, h("span", null, "Tags für alle, mit Komma getrennt"), tags)] : []), ...(note ? [h("p", { class: "hint" }, note)] : []), h("p", { class: "hint" }, "Die Zahl ist die Länge der längsten Seite in Feldern. Ein Feld entspricht 5 Fuß."), h("ul", { class: "names" }, cards), h("div", { class: "row" }, go, ...more)];
}

/** Name, Ablage und Größe einzelner Elemente, quer über alle Sets. */
export function openEdit(list: Asset[], done: () => void) {
  const body = h("div", { class: "stack" }), d = dialog("Bearbeiten", body); d.classList.add("wide");
  body.append(...naming(list, false, "", async (l) => { await saveAssets(l); d.close(); done(); }, false));
}

export function openSet(id: string, done: () => void) {
  const list = [...assets.values()].filter((a) => a.set === id); if (!list.length) return;
  const body = h("div", { class: "stack" }), d = dialog("Set bearbeiten", body); d.classList.add("wide");
  body.append(...naming(list, false, "", async (l) => { await saveAssets(l); d.close(); done(); }, true,
    h("button", { type: "button", onclick: () => deliver(new Blob([JSON.stringify({ kind: "battleset", assets: list })], { type: FILE_TYPE }), `${slug(list[0].setName)}.DNDWset`) }, "Set als Datei sichern"),
    h("button", { type: "button", onclick: async () => {
      const ids = new Set(list.map((a) => a.id)), used = await usedOn([...ids]);
      const q = dialog("Set löschen", h("p", null, `„${list[0].setName}“ mit ${list.length === 1 ? "einem Element" : `${list.length} Elementen`} wird von diesem Gerät gelöscht. ${used.length ? `Auf ${used.join(", ")} bleiben an diesen Stellen Platzhalter stehen.` : "Keine gespeicherte Karte verwendet es."}`),
        h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: async () => { try { for (const x of ids) await removeAsset(x); } catch { toast("Löschen klappt gerade nicht."); return; } q.close(); d.close(); done(); } }, "Set löschen"), h("button", { type: "button", onclick: () => q.close() }, "Behalten")));
    } }, "Set löschen")));
}
