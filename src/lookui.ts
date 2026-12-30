import { ownCats } from "./assets";
import { active, countOf, cropped, drawSheet, dropLook, dropSkins, extent, hasSkin, isRegional, isTemplate, everything, knownSheets, likeness, look, looks, makeSheets, newLook, rememberSheets, sameSheet, saveLooks, setActive, SHEET_H, SHEET_W, skinKey, styleable, join, total, type Look, type Sheet, type Skin } from "./looks";
import { allParts, EDGE, kindOf, LAP, part, SPAN, usedParts } from "./parts";
import { commonPrompt } from "./prompts";
import { CATEGORIES, prop, REGION_CATEGORIES, type PropDef } from "./props";
import { readImage, toCanvas } from "./sheet";
import { cells, cleanRim, clip, cutout, findBackdrop, seamless, segment, tileRect, type Cell, type Pixels } from "./slice";
import { skinsOf } from "./store";
import { syncSoon } from "./sync";
import type { MapDoc } from "./types";
import { deliver, dialog, h, icon, segmented, slug, toast } from "./ui";

/* Fenster rund um die Stile: wählen, Bögen ausgeben, Ergebnisse einlesen, bearbeiten. */

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const fail = () => toast("Speichern klappt nicht. Vielleicht ist der Speicher voll.");
/** Zeichnet ein Bild mittig in ein Quadrat. */
function framed(src: HTMLCanvasElement, size = 168): HTMLCanvasElement {
  const c = h("canvas", { width: size, height: size }), x = c.getContext("2d")!, k = (size - 12) / Math.max(src.width, src.height); x.imageSmoothingQuality = "high";
  x.drawImage(src, (size - src.width * k) / 2, (size - src.height * k) / 2, src.width * k, src.height * k); return c;
}
const load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
const skinPic = async (s: Skin, size?: number) => { const [a, b] = await Promise.all([load(s.src), load(s.mask)]); return framed(join(a, b), size); };

/* ---------- Auswahl ---------- */
export function openLooks(o: { doc?: MapDoc } = {}) {
  const list = h("div", { class: "looks" }), d = dialog("Stil",
    h("div", { class: "stack" }, h("p", { class: "hint" }, "Der Stil gilt für Elemente, Böden, Wände und Türen auf allen Karten dieses Geräts. Was darin noch kein Bild hat, erscheint im Standard."), list,
      h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: () => openSheets({ doc: o.doc }) }, "Spritesheets ausgeben"), h("button", { type: "button", onclick: () => openSkinImport() }, "Ergebnis einlesen"), h("button", { type: "button", onclick: () => openLook(newLook(), true) }, "Neuer Stil"))));
  const draw = async () => {
    const sum = total(), sample = prop("chest")!;
    const row = (l: Look | null) => {
      const n = l ? countOf(l.id) : 0, pic = h("canvas", { width: 168, height: 168 });
      if (!l) pic.getContext("2d")!.drawImage(framed(cropped(sample, 156)), 0, 0);
      else void (async () => { const s = (await skinsOf(l.id)) as Skin[], x = s.find((y) => y.id.endsWith("_chest")) ?? s[0]; const c = pic.getContext("2d")!; if (x) c.drawImage(await skinPic(x), 0, 0); else { c.globalAlpha = 0.25; c.drawImage(framed(cropped(sample, 156)), 0, 0); } })().catch(() => {});
      return h("div", null, h("button", { type: "button", class: "pick", "aria-pressed": String((active()?.id ?? null) === (l?.id ?? null)), onclick: () => void setActive(l?.id ?? null) }, pic, h("span", null, h("strong", null, l?.name ?? "Standard"), h("small", null, l ? (n ? `${n} von ${sum} Teilen haben ein Bild` : "Noch ohne Bilder") : "Die gezeichneten Elemente der Werkstatt"))),
        l && h("button", { type: "button", class: "ico", "aria-label": `${l.name} bearbeiten`, onclick: () => openLook(l) }, icon("edit")));
    };
    list.replaceChildren(row(null), ...looks().map(row));
  };
  const again = () => void draw(); addEventListener("look", again); d.addEventListener("close", () => removeEventListener("look", again)); again();
}

/* ---------- Bearbeiten ---------- */
function openLook(l: Look, fresh = false) {
  const tpl = isTemplate(l.id); let ref = l.ref; const picked = new Set<string>();
  const name = h("input", { type: "text", value: l.name, maxLength: 60 }), text = h("textarea", { rows: 8, value: l.prompt, maxLength: 4000, placeholder: "z. B. Aquarell auf rauem Papier, weiche Farbverläufe, feine Tuschekontur" });
  const refBox = h("div", { class: "stack" }), pics = h("div", { class: "stack" });
  const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => { const f = file.files?.[0]; file.value = ""; if (!f) return; try { ref = shrink(await readImage(f)); drawRef(); } catch { toast("Dieses Bild lässt sich nicht lesen. Nimm PNG, JPG oder WebP."); } } });
  const drawRef = () => refBox.replaceChildren(...(ref ? [h("img", { class: "refpic", src: ref, alt: "Referenzbild" })] : []), h("div", { class: "row" }, h("button", { type: "button", onclick: () => file.click() }, ref ? "Anderes Bild" : "Bild wählen"), ref && h("button", { type: "button", onclick: () => { ref = undefined; drawRef(); } }, "Entfernen")));
  const now = (): Look => ({ ...(look(l.id) ?? l), name: name.value.trim() || l.name, prompt: text.value.trim(), ref, at: Date.now() });
  const d = dialog(fresh ? "Neuer Stil" : "Stil bearbeiten", h("div", { class: "stack" },
    h("label", { class: "field" }, h("span", null, "Name"), name),
    h("label", { class: "field" }, h("span", null, "Stil-Prompt"), text, h("small", null, "Beschreibe nur Material, Farbe und Zeichenweise. Anordnung, Kamera, Licht und Hintergrund ergänzt die Werkstatt.")),
    h("div", { class: "field" }, h("span", null, "Referenzbild"), h("small", null, "Hängst Du es beim Umwandeln mit an, bleiben spätere Bögen im selben Look."), refBox), file,
    h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: async () => {
      if (!text.value.trim()) { toast("Der Stil-Prompt fehlt noch."); text.focus(); return; }
      const x = now(); if (!x.ref) delete x.ref; try { await saveLooks([x]); syncSoon(); toast("Stil gesichert."); d.close(); } catch { fail(); }
    } }, "Stil sichern"),
    !fresh && h("button", { type: "button", onclick: () => {
      const n = countOf(l.id), q = dialog(tpl ? "Stil zurücksetzen" : "Stil löschen", h("p", null, `${n ? `${plural(n, "Bild wird", "Bilder werden")} gelöscht. ` : ""}${tpl ? "Der Prompt kehrt zur Vorgabe zurück." : `„${l.name}“ verschwindet auf allen abgeglichenen Geräten.`}`),
        h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: async () => { try { await dropLook(l.id); syncSoon(); } catch { fail(); return; } q.close(); d.close(); } }, tpl ? "Zurücksetzen" : "Löschen"), h("button", { type: "button", onclick: () => q.close() }, "Behalten")));
    } }, tpl ? "Zurücksetzen" : "Löschen")), pics));
  d.classList.add("wide"); drawRef(); if (fresh) name.select();

  async function drawPics() {
    const list = ((await skinsOf(l.id)) as Skin[]).filter((s) => part(s.id.slice(l.id.length + 1))); picked.clear(); if (!list.length) { pics.replaceChildren(); return; }
    const del = h("button", { type: "button", disabled: true, onclick: async () => { try { await dropSkins(l.id, [...picked]); syncSoon(); toast(`${plural(picked.size, "Bild", "Bilder")} verworfen.`); await drawPics(); } catch { fail(); } } }, "Auswahl verwerfen");
    const grid = h("div", { class: "pics" });
    pics.replaceChildren(h("h3", null, plural(list.length, "Bild", "Bilder")), h("p", { class: "hint" }, "Tippe an, was Dir nicht gefällt. Verworfenes gilt wieder als fehlend."), grid, h("div", { class: "row" }, del));
    for (const s of list) {
      const el = s.id.slice(l.id.length + 1), b = h("button", { type: "button", "aria-pressed": "false", onclick: () => { picked.has(el) ? picked.delete(el) : picked.add(el); b.setAttribute("aria-pressed", String(picked.has(el))); del.disabled = !picked.size; del.textContent = picked.size ? `${plural(picked.size, "Bild", "Bilder")} verwerfen` : "Auswahl verwerfen"; } }, await skinPic(s, 140).catch(() => ""), part(el)!.name);
      grid.append(b);
    }
  }
  if (!fresh) void drawPics();
}
/** Referenzbilder klein halten, sie wandern durch den Geräte-Sync. */
function shrink(p: Pixels): string {
  const k = Math.min(1, 1200 / Math.max(p.w, p.h)), c = h("canvas", { width: Math.round(p.w * k), height: Math.round(p.h * k) }), x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(toCanvas(p), 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.85);
}

/* ---------- Ausgeben ---------- */
export interface Scope { doc?: MapDoc; scope?: string; given?: { label: string; ids: string[] } }
let last = "";
export function openSheets(o: Scope) {
  let style = active()?.id ?? (look(last) ? last : looks()[0].id), scope = o.given ? "given" : o.scope ?? (o.doc ? "map" : "all"), only = true, seen = "";
  const body = h("div", { class: "stack" }), d = dialog("Spritesheets ausgeben", body); d.classList.add("wide");
  const pool = (): string[] => {
    const all = everything();
    return (scope === "given" ? o.given!.ids : scope === "map" ? usedParts(o.doc!) : scope === "all" ? all.filter((p) => !isRegional(p.id)).map((p) => p.id) : scope === "region" ? all.filter((p) => isRegional(p.id)).map((p) => p.id) : all.filter((p) => p.cat === scope.slice(4)).map((p) => p.id)).filter((i) => styleable(i) && !!part(i) && part(i)!.name !== "Fehlendes Element");
  };
  const cats = [...new Set([...allParts().map((p) => p.cat), ...CATEGORIES, ...REGION_CATEGORIES, ...ownCats(false)])].filter((c) => everything().some((p) => p.cat === c));
  async function draw() {
    seen = sign(); const l = look(style)!, ids = pool(), miss = ids.filter((i) => !hasSkin(style, i)), use = only ? miss : ids, sheets = makeSheets(use), list = h("ul", { class: "bogen" });
    // Kartensymbole stehen in Vorderansicht, alles andere in Draufsicht. Dafür braucht es zwei Fassungen, sonst eine.
    const flat = (s: Sheet) => isRegional(s.ids[0]) && kindOf(s.ids[0]) === "item", kinds = [false, true].flatMap((r) => { const l = sheets.filter((s) => flat(s) === r); return l.length ? [{ r, l }] : []; });
    const prompts = kinds.map(({ r, l: own }) => {
      const out = commonPrompt(l.prompt, { regional: r, ref: !!l.ref, surfaces: own.some((s) => kindOf(s.ids[0]) !== "item") }), shown = h("p", { class: "prompt" }, out); shown.style.whiteSpace = "pre-line";
      const details = h("details", null, h("summary", null, "Prompt ansehen"), shown), nr = own.map((s) => sheets.indexOf(s) + 1), span = nr.length > 1 ? `Bögen ${nr[0]} bis ${nr[nr.length - 1]}` : `Bogen ${nr[0]}`;
      return h("div", { class: "stack common" }, h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: async () => { try { await navigator.clipboard.writeText(out); toast("Prompt kopiert."); } catch { details.open = true; getSelection()?.selectAllChildren(shown); toast("Kopieren ist gesperrt. Der Prompt ist markiert, kopiere ihn von Hand."); } } }, kinds.length > 1 ? `Prompt für ${span} kopieren` : "Prompt kopieren")), details);
    });
    const opt = (v: string, t: string) => h("option", { value: v, selected: v === scope }, t);
    const name = (i: number) => `${slug(l.name)}-bogen-${i + 1}.png`;
    const blob = async (s: Sheet) => { const c = drawSheet(s), b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png")); c.width = c.height = 0; return b!; };
    const keep = (s: Sheet[]) => { last = style; void rememberSheets(style, s).then(syncSoon, fail); };
    body.replaceChildren(
      h("div", { class: "two" }, h("label", { class: "field" }, h("span", null, "Stil"), h("select", { onchange: (e: Event) => { style = (e.target as HTMLSelectElement).value; void draw(); } }, looks().map((x) => h("option", { value: x.id, selected: x.id === style }, x.name)))),
        h("label", { class: "field" }, h("span", null, "Umfang"), h("select", { onchange: (e: Event) => { scope = (e.target as HTMLSelectElement).value; void draw(); } },
          o.given && opt("given", o.given.label), o.doc && opt("map", "Von dieser Karte"), opt("all", "Alles für Battlemaps"), opt("region", "Alles für Regionalkarten"), h("optgroup", { label: "Ablagen" }, cats.map((c) => opt(`cat:${c}`, c)))))),
      segmented("Welche", [["miss", `Fehlende (${miss.length})`], ["all", `Alle (${ids.length})`]], only ? "miss" : "all", (v) => { only = v === "miss"; void draw(); }),
      ...(!use.length ? [h("p", null, !ids.length ? "Hier gibt es nichts umzuwandeln." : `Im Stil „${l.name}“ fehlt hier nichts mehr.`)] : [
        h("ol", null, h("li", null, "Sichere die Bögen und kopiere den Prompt. Er gilt für alle Bögen."), h("li", null, "Lade mehrere Bögen zusammen in Gemini hoch, etwa drei auf einmal", l.ref ? ", das Referenzbild als letztes" : "", ", und füge den Prompt ein. Seitenverhältnis 4:3."), h("li", null, "Lies alle Ergebnisse hier in einem Rutsch wieder ein. Die Werkstatt erkennt, zu welchem Bogen sie gehören.")),
        h("div", { class: "row" }, sheets.length > 1 && h("button", { type: "button", onclick: async (e: Event) => { const b = e.currentTarget as HTMLButtonElement; b.disabled = true; try { const f: File[] = []; for (let i = 0; i < sheets.length; i++) f.push(new File([await blob(sheets[i])], name(i), { type: "image/png" })); keep(sheets); await many(f); } finally { b.disabled = false; } } }, `Alle ${sheets.length} Bögen sichern`),
          l.ref && h("button", { type: "button", onclick: async () => deliver(await (await fetch(l.ref!)).blob(), `${slug(l.name)}-referenz.jpg`) }, "Referenzbild sichern"),
          h("button", { type: "button", onclick: () => openSkinImport(style) }, "Ergebnisse einlesen")), ...prompts, list]));
    for (const [i, s] of sheets.entries()) {
      await wait(0); if (!list.isConnected && list.parentNode !== body) return;
      list.append(h("li", null, h("strong", null, `Bogen ${i + 1}: ${plural(s.ids.length, "Teil", "Teile")}`), h("small", null, s.ids.map((x) => part(x)!.name).join(", ")), drawSheet(s, 0.3), h("div", { class: "row" },
        h("button", { type: "button", onclick: async () => { keep([s]); await deliver(await blob(s), name(i)); } }, "Bogen sichern"))));
    }
  }
  // Nur neu aufbauen, wenn sich hier wirklich etwas ändert: Auch das Merken eines Bogens meldet sich als Änderung
  const sign = () => { const l = look(style); return l ? [l.name, l.prompt, l.ref?.length, pool().filter((i) => hasSkin(style, i)).length].join("|") : (style = looks()[0].id); };
  const again = () => { const s = sign(); if (s !== seen) { seen = s; void draw(); } }; addEventListener("look", again); d.addEventListener("close", () => removeEventListener("look", again)); void draw();
}
/** Mehrere Bilder: über das Teilen-Menü in einem Rutsch, sonst nacheinander als Downloads. */
async function many(files: File[]) {
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
  for (const f of files) { await deliver(f, f.name); await wait(300); }
}

/* ---------- Einlesen ---------- */
interface Find { el: string; skin: Skin | null; pic: HTMLCanvasElement | null; note: string }
const SMALL = [128, 96] as const;
const small = (c: CanvasImageSource) => { const s = h("canvas", { width: SMALL[0], height: SMALL[1] }), x = s.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, SMALL[0], SMALL[1]); return x.getImageData(0, 0, SMALL[0], SMALL[1]).data; };
const minis = new Map<string, Uint8ClampedArray>();
function guessSheet(src: Pixels, list: Sheet[]): { sheet: Sheet; score: number } {
  const a = small(toCanvas(src)), bg = findBackdrop(src).color; let best = { sheet: list[0], score: -1 };
  for (const s of list) { const key = s.cols + s.ids.map((i) => { const d = part(i); return `${i}${d?.w}${d?.h}`; }).join(); let b = minis.get(key); if (!b) minis.set(key, (b = small(drawSheet(s, 0.25)))); const score = likeness(a, bg, b, [255, 0, 255]); if (score > best.score) best = { sheet: s, score }; }
  return best;
}
const MAX = 512;
/** Macht aus dem Inhalt einer Zelle das Stilbild: Rand säubern, auf die Größe der Vorlage bringen, Überstand kappen. */
function build(cell: Cell, d: PropDef, bg: ReturnType<typeof findBackdrop>, lookId: string): Find {
  cleanRim(cell.px, bg);
  const strip = kindOf(d.id) === "strip", long = Math.min(strip ? 1536 : MAX, Math.max(96, Math.max(cell.px.w, cell.px.h))), form = cropped(d, long), W = form.width, H = form.height;
  const kx = W / cell.px.w, ky = H / cell.px.h, skew = kx / ky, bad = skew < 0.8 || skew > 1.25, k = Math.min(kx, ky), w = bad ? cell.px.w * k : W, hh = bad ? cell.px.h * k : H;
  const cv = h("canvas", { width: W, height: H }), x = cv.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(toCanvas(cell.px), (W - w) / 2, (H - hh) / 2, w, hh);
  const px = x.getImageData(0, 0, W, H); if (!bad) clip({ w: W, h: H, data: px.data }, { w: W, h: H, data: form.getContext("2d")!.getImageData(0, 0, W, H).data }, Math.max(W, H) * 0.05); x.putImageData(px, 0, 0);
  if (strip) { const u = W / SPAN; return pack(d, seamless({ w: W, h: H, data: px.data }, EDGE * u, u, LAP * u), cv, lookId, bad); }
  return pack(d, { w: W, h: H, data: px.data }, cv, lookId, bad);
}
/** Die Zelle eines Bogens in Pixeln. */
const box = (p: Pixels, s: Sheet, i: number) => { const x = i % s.cols, y = Math.floor(i / s.cols); return { x0: Math.round((x * p.w) / s.cols), y0: Math.round((y * p.h) / s.rows), x1: Math.round(((x + 1) * p.w) / s.cols), y1: Math.round(((y + 1) * p.h) / s.rows) }; };
/** Böden: Das Quadrat aus dem Bogen schneiden, ohne seinen Rand, und wieder nahtlos machen. */
function buildTile(src: Pixels, cell: ReturnType<typeof box>, d: PropDef, bg: ReturnType<typeof findBackdrop>, lookId: string): Find {
  const r = tileRect(src, bg, cell), ratio = (r.w / r.h) / (d.w / d.h), bad = ratio < 0.8 || ratio > 1.25, W = Math.round(512 * SPAN), H = Math.max(8, Math.round((W * d.h) / d.w));
  const cv = h("canvas", { width: W, height: H }), x = cv.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(toCanvas(src), r.x, r.y, r.w, r.h, 0, 0, W, H);
  const u = W / SPAN, v = H / SPAN, px = seamless(seamless({ w: W, h: H, data: x.getImageData(0, 0, W, H).data }, EDGE * u, u, LAP * u), EDGE * v, v, LAP * v, false), out = toCanvas(px), one = h("canvas", { width: 1, height: 1 }); one.getContext("2d")!.fillRect(0, 0, 1, 1);
  return { el: d.id, pic: framed(out), note: bad ? "Form weicht stark ab" : "", skin: { id: skinKey(lookId, d.id), x: 0, y: 0, w: 1, h: 1, src: out.toDataURL("image/jpeg", 0.88), mask: one.toDataURL("image/png"), at: Date.now() } };
}
function pack(d: PropDef, px: Pixels, show: HTMLCanvasElement, lookId: string, bad: boolean): Find {
  const { w: W, h: H } = px, cv = toCanvas(px), e = extent(d);
  // Farbe über den Rand hinaus fortsetzen, sonst schimmert der Grund des JPEG an der Kante durch
  const col = h("canvas", { width: W, height: H }), c = col.getContext("2d")!; let r = 0, g = 0, b = 0, n = 1; for (let i = 0; i < px.data.length; i += 16) if (px.data[i + 3] > 200) { r += px.data[i]; g += px.data[i + 1]; b += px.data[i + 2]; n++; }
  c.fillStyle = `rgb(${r / n} ${g / n} ${b / n})`; c.fillRect(0, 0, W, H); for (const o of [6, 3, 1.5]) for (let a = 0; a < 8; a++) c.drawImage(cv, Math.cos(a * 0.785) * o, Math.sin(a * 0.785) * o); c.drawImage(cv, 0, 0);
  const mask = h("canvas", { width: W, height: H }), m = mask.getContext("2d")!, md = m.createImageData(W, H); for (let i = 3; i < px.data.length; i += 4) md.data[i] = px.data[i]; m.putImageData(md, 0, 0);
  const f = (v: number) => Math.round(v * 1e4) / 1e4;
  return { el: d.id, pic: framed(show), note: bad ? "Form weicht stark ab" : "", skin: { id: skinKey(lookId, d.id), x: f(e.x / d.w), y: f(e.y / d.h), w: f(e.w / d.w), h: f(e.h / d.h), src: col.toDataURL("image/jpeg", 0.88), mask: mask.toDataURL("image/png"), at: Date.now() } };
}
function read(src: Pixels, s: Sheet, lookId: string): Find[] {
  const bg = findBackdrop(src), cut = cutout(src, bg), list = cells(cut, segment(cut), s.cols, s.rows);
  return s.ids.flatMap((id, i) => { const d = part(id); if (!d) return []; if (kindOf(id) === "surface") return [buildTile(src, box(src, s, i), d, bg, lookId)]; const c = list[i]; return [c ? build(c, d, bg, lookId) : { el: id, skin: null, pic: null, note: "Nicht gefunden" }]; });
}

export function openSkinImport(start?: string) {
  let style = start ?? active()?.id ?? (look(last) ? last : looks()[0].id);
  const body = h("div", { class: "stack" }), d = dialog("Ergebnis einlesen", body); d.classList.add("wide");
  const file = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: () => { const f = [...(file.files ?? [])]; file.value = ""; if (f.length) void take(f); } }); d.append(file);
  d.addEventListener("dragover", (e) => e.preventDefault());
  d.addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])].filter((x) => x.type.startsWith("image/")); if (f.length) void take(f); });
  d.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith("image/")); if (f.length) { e.preventDefault(); void take(f); } });
  function first() {
    body.replaceChildren(
      h("label", { class: "field" }, h("span", null, "Stil"), h("select", { onchange: (e: Event) => { style = (e.target as HTMLSelectElement).value; } }, looks().map((x) => h("option", { value: x.id, selected: x.id === style }, x.name)))),
      h("p", null, "Wähle die umgewandelten Bögen, gern mehrere auf einmal. Auch der Testbogen mit Truhe, Fass und Stuhl wird erkannt."),
      h("button", { type: "button", class: "main big", onclick: () => file.click() }, "Bilder wählen"), h("p", { class: "hint" }, "Am Mac geht auch Hineinziehen oder Einfügen mit ⌘V."));
  }
  interface Page { file: File; sheet: Sheet; score: number; ratio: number; ref: string; found: Find[]; off: Set<string> }
  async function take(files: File[]) {
    const l = look(style)!, known = knownSheets(l), pages: Page[] = []; let bad = 0;
    for (const [i, f] of files.entries()) {
      body.replaceChildren(h("p", { role: "status" }, files.length > 1 ? `Bild ${i + 1} von ${files.length} wird zerlegt …` : "Das Bild wird zerlegt …")); await wait(40); if (!d.open) return;
      try { const src = await readImage(f), g = guessSheet(src, known), found = read(src, g.sheet, style); pages.push({ file: f, sheet: g.sheet, score: g.score, ratio: src.w / src.h, ref: l.ref ? "" : shrink(src), found, off: new Set() }); } catch { bad++; }
    }
    if (bad) toast(`${plural(bad, "Bild lässt", "Bilder lassen")} sich nicht lesen. Nimm PNG, JPG oder WebP.`);
    pages.length ? review(l, pages, known) : first();
  }
  function review(l: Look, pages: Page[], known: Sheet[]) {
    let asRef = !l.ref; const go = h("button", { type: "button", class: "main" }), sections = h("div", { class: "stack" });
    const chosen = () => pages.flatMap((p) => p.found.filter((f) => f.skin && !p.off.has(f.el)).map((f) => f.skin!)), count = () => { const n = new Set(chosen().map((s) => s.id)).size; go.textContent = n ? `${plural(n, "Bild", "Bilder")} in „${l.name}“ übernehmen` : "Nichts ausgewählt"; go.disabled = !n; };
    const draw = () => {
      sections.replaceChildren(...pages.map((p, i) => {
        const title = (s: Sheet) => `${s.ids.length}: ${s.ids.slice(0, 3).map((x) => part(x)?.name ?? "?").join(", ")}${s.ids.length > 3 ? " …" : ""}`;
        const pick = h("select", { "aria-label": "Bogen", onchange: async () => { p.sheet = known[Number(pick.value)]; p.score = 1; p.off.clear(); pick.disabled = true; await wait(40); p.found = read(await readImage(p.file), p.sheet, l.id); draw(); } }, known.map((s, k) => h("option", { value: String(k), selected: sameSheet(s, p.sheet) }, title(s))));
        const warn = [p.score < 0.4 ? "Das Bild passt zu keinem bekannten Bogen gut. Prüfe die Zuordnung." : "", Math.abs(p.ratio / (SHEET_W / SHEET_H) - 1) > 0.04 ? "Das Seitenverhältnis ist nicht 4:3, die Zuordnung kann verrutschen." : ""].filter(Boolean).join(" ");
        return h("section", { class: "stack" }, h("label", { class: "field" }, h("span", null, pages.length > 1 ? `Bild ${i + 1} gehört zum Bogen` : "Gehört zum Bogen"), pick, warn && h("small", { class: "err" }, warn)),
          h("ul", { class: "pairs" }, p.found.map((f) => {
            const def = part(f.el)!, b = h("button", { type: "button", disabled: !f.skin, "aria-pressed": String(!!f.skin && !p.off.has(f.el)), onclick: () => { p.off.has(f.el) ? p.off.delete(f.el) : p.off.add(f.el); const y = !p.off.has(f.el); b.setAttribute("aria-pressed", String(y)); state.textContent = y ? base : "Verworfen, gilt als fehlend"; count(); } });
            const base = f.note || (hasSkin(l.id, f.el) ? "Ersetzt das bisherige Bild" : ""), state = h("small", null, base);
            b.append(h("span", { class: "both" }, framed(cropped(def, 156)), f.pic ?? h("canvas", { width: 168, height: 168 })), h("strong", null, def.name), state); return h("li", null, b);
          })));
      })); count();
    };
    go.onclick = async () => {
      go.disabled = true;
      try {
        const s = chosen(), ref = asRef ? pages[0].ref : "";
        await saveLooks([...(ref ? [{ ...look(l.id)!, ref, at: Date.now() }] : []), ...s]); syncSoon();
        if (active()?.id !== l.id) await setActive(l.id);
        d.close(); toast(`${plural(new Set(s.map((x) => x.id)).size, "Bild", "Bilder")} übernommen. Der Stil „${l.name}“ ist jetzt an.`);
      } catch { go.disabled = false; fail(); }
    };
    body.replaceChildren(h("p", { class: "hint" }, "Links die Vorlage, rechts das Ergebnis. Tippe an, was nicht passt, dann wird es verworfen."), sections,
      !l.ref ? h("label", { class: "check" }, h("input", { type: "checkbox", checked: asRef, onchange: (e: Event) => { asRef = (e.target as HTMLInputElement).checked; } }), h("span", null, "Als Referenzbild des Stils merken", h("small", null, "Hilft späteren Bögen, denselben Look zu treffen."))) : "", h("div", { class: "row" }, go, h("button", { type: "button", onclick: first }, "Andere Bilder")));
    draw();
  }
  first();
}
