import { dec, tr } from "../shared/i18n";
import { bundle } from "./assets";
import { foundryScene, type TileSpec } from "./foundry";
import { worldSize } from "./grid";
import { lacking, lookTag, active } from "./looks";
import { openSheets } from "./lookui";
import { macroText } from "./macro";
import { prop } from "./props";
import { num, UNIT } from "./region";
import { moves, renderLeaf, renderMap, renderProp } from "./render";
import { clock, filterOf, sunTag } from "./sun";
import { layersOf, layerState, type Door, type Item, type MapDoc } from "./types";
import { doorPose } from "./walls";
import { deliver, dialog, h, segmented, slug, toast } from "../shared/ui";

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
/** Safari auf iPhone und iPad verweigert größere Zeichenflächen als 16,7 Megapixel. */
const MAX_AREA = ios ? 16_700_000 : 64_000_000;
export const maxPpc = (doc: MapDoc) => { const { w, h: hh } = worldSize(doc.grid); return Math.floor(Math.min(Math.sqrt(MAX_AREA / (w * hh)), 8192 / Math.max(w, hh))); };

const store = { ppc: 140, folder: "battlemaps", format: "jpeg" as "jpeg" | "png", grid: false, objects: "tiles" as "tiles" | "image" | "none", night: "image" as "image" | "foundry", creatures: false, doors: true };
try { Object.assign(store, JSON.parse(localStorage.getItem("export") ?? "{}")); } catch { /* Standardwerte genügen */ }

if (typeof store.objects === "boolean") store.objects = store.objects ? "tiles" : "none"; // Einstellung aus älteren Fassungen

const base64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(",")[1]); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const toBlob = async (c: HTMLCanvasElement, type: string) => { const b = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.9)); c.width = c.height = 0; if (!b) throw new Error("leer"); return b; };

const lookPart = () => (lookTag() ? `-${lookTag()}` : "");
/** Ein Bild je Elementart. Zehn gleiche Stühle teilen sich eine Datei. */
async function buildTiles(doc: MapDoc, ppc: number, dim: boolean): Promise<{ files: { name: string; type: string; data: string }[]; specs: TileSpec[] }> {
  const items = doc.items.filter((i) => i.layer === "objects" && prop(i.def)), files: { name: string; type: string; data: string }[] = [], names = new Map<string, { name: string; w: number; h: number }>();
  // Mit Tageszeit fällt der Schatten in eine feste Richtung. Gedrehte Elemente brauchen darum eigene Bilder.
  const step = (i: Item) => (doc.sun ? ((Math.round(i.rot / (Math.PI / 36)) % 72) + 72) % 72 : 0), keyOf = (i: Item) => (doc.sun ? `${i.def}|${step(i)}|${i.flip}` : i.def);
  for (const key of new Set(items.map(keyOf))) {
    const same = items.filter((i) => keyOf(i) === key), id = same[0].def, biggest = Math.max(...same.map((i) => i.s)), pose = { rot: (step(same[0]) * Math.PI) / 36, flip: same[0].flip }, name = `${slug(prop(id)!.name)}-${slug(id).slice(-6)}${doc.style && doc.style !== "paint" ? `-${doc.style}` : ""}${lookPart()}${sunTag(doc)}${doc.sun ? `-${step(same[0])}${pose.flip ? "s" : ""}${dim ? "" : "h"}` : ""}.png`, r = renderProp(id, ppc * biggest, { ...doc, dim }, pose);
    names.set(key, { name, w: r.w, h: r.h }); files.push({ name, type: "image/png", data: await base64(await toBlob(r.cv, "image/png")) });
  }
  return { files, specs: items.map((i) => { const d = prop(i.def)!, s = names.get(keyOf(i))!; return { src: `@@${s.name}`, name: d.name, x: i.x, y: i.y, w: s.w * i.s, h: s.h * i.s, rot: i.rot, flip: i.flip }; }) };
}

const leafName = (doc: MapDoc, d: Door, len: number, dim: boolean) => `tuer-${{ door: "holz", double: "doppel", grate: "gitter" }[d.kind as "door"]}-${Math.round(len * 100)}${doc.style && doc.style !== "paint" ? `-${doc.style}` : ""}${lookPart()}${sunTag(doc)}${doc.sun && !dim ? "h" : ""}.png`;
/** Türblätter als eigene Bilder, die Foundry beim Öffnen bewegt. */
async function buildDoors(doc: MapDoc, ppc: number, dim: boolean) {
  const files = new Map<string, { name: string; type: string; data: string }>();
  for (const d of doc.doors) { const p = moves(d) && doorPose(d, doc.walls); if (!p) continue; const n = leafName(doc, d, p.half * 2, dim); if (!files.has(n)) files.set(n, { name: n, type: "image/png", data: await base64(await toBlob(renderLeaf(d.kind, d.kind === "double" ? p.half : p.half * 2, ppc, { ...doc, dim }), "image/png")) }); }
  return [...files.values()];
}

export function openExport(doc: MapDoc) {
  let result: { img: Blob; ppc: number; pack: Blob; tiles: number; leaves: boolean; doc: MapDoc } | null = null;
  const body = h("div", { class: "stack" });
  dialog("Karte exportieren", body);
  const ext = () => (store.format === "jpeg" ? "jpg" : "png"), file = () => `${slug(doc.name)}.${ext()}`;
  const change = () => { result = null; try { localStorage.setItem("export", JSON.stringify(store)); } catch { /* privates Fenster */ } draw(); };
  const check = (k: "grid" | "creatures" | "doors", label: string, hint: string) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: store[k], onchange: (e: Event) => { store[k] = (e.target as HTMLInputElement).checked; change(); } }), h("span", null, label, h("small", null, hint)));

  async function build(btn: HTMLButtonElement) {
    btn.disabled = true; btn.textContent = tr("Karte wird gezeichnet …"); await new Promise((r) => setTimeout(r, 40));
    try {
      await document.fonts.load("700 20px 'Alegreya Sans'");
      const lum = filterOf(doc)?.lum ?? 1, dim = store.night === "image" || lum >= 0.98, scene = dim ? doc : { ...doc, dark: Math.max(doc.dark ?? 0, 1 - lum) };
      const leaves = store.doors && doc.doors.some(moves), ppc = Math.min(store.ppc, maxPpc(doc)), cv = renderMap(doc, ppc, { ground: true, grid: store.grid, secret: false, static: true, objects: store.objects === "image", creatures: store.creatures, leaf: !leaves, dim });
      const img = await toBlob(cv, `image/${store.format}`), t = store.objects === "tiles" ? await buildTiles(doc, ppc, dim) : { files: [], specs: [] }, doors = leaves ? await buildDoors(doc, ppc, dim) : [];
      // Der Zeitstempel verhindert, dass Foundry nach einer Änderung das alte Bild aus dem Zwischenspeicher zeigt
      const name = `karte-${Math.floor(doc.updated / 1000).toString(36)}${lookPart()}.${ext()}`, folder = [...store.folder.split("/").map((x) => x.trim()).filter((x) => x && x !== ".."), slug(doc.name)].join("/");
      const pack = new Blob([JSON.stringify({ kind: "battlemap-foundry", version: 1, folder, files: [{ name, type: img.type, data: await base64(img) }, ...t.files, ...doors], scene: foundryScene(scene, ppc, `@@${name}`, t.specs, leaves ? (d, len) => `@@${leafName(doc, d, len, dim)}` : undefined) })], { type: "application/json" });
      result = { img, ppc, pack, tiles: t.specs.length, leaves, doc: scene };
    } catch { toast("Das Bild ist zu groß für dieses Gerät. Wähle weniger Pixel pro Feld."); }
    draw();
  }

  function draw() {
    const { w, h: hh } = worldSize(doc.grid), max = maxPpc(doc), ppc = Math.min(store.ppc, max);
    body.replaceChildren();
    if (result) {
      const r = result, path = [store.folder.trim().replace(/^\/+|\/+$/g, ""), file()].filter(Boolean).join("/"), scene = JSON.stringify(foundryScene(r.doc, r.ppc, path), null, 1);
      const count = (n: number, one: string, many: string) => tr(`${n} ${n === 1 ? one : many}`), code = h("textarea", { rows: 5, readOnly: true, value: macroText(), "aria-label": "Makro", spellcheck: false });
      body.append(
        h("p", null, `Fertig: Kartenbild mit ${Math.round(w * r.ppc)} × ${Math.round(hh * r.ppc)} Pixeln${doc.region ? `, ein Feld entspricht ${num(doc.region.per)} ${UNIT[doc.region.unit]}` : `, ${count(r.tiles, "bewegliches Tile", "bewegliche Tiles")}, ${count((doc.lights ?? []).length, "Licht", "Lichter")}`}. Das Paket hat ${dec((r.pack.size / 1e6).toFixed(1))} MB.`),
        h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: () => deliver(r.pack, `${slug(doc.name)}.foundry.json`) }, "Foundry-Paket sichern"), h("button", { type: "button", onclick: () => deliver(r.img, file()) }, "Nur Bild sichern")),
        h("h3", null, "Karte in Foundry einlesen"),
        h("p", null, "Klicke in Foundry auf das Makro „Battlemap einlesen“ und wähle das Paket. Es lädt alle Bilder hoch und legt eine neue Szene an."),
        h("details", { open: !localStorage.getItem("makro") }, h("summary", null, "Makro einmalig einrichten"),
          h("ol", null, h("li", null, "Kopiere das Makro."), h("li", null, "Klicke in Foundry auf einen leeren Platz der Makroleiste."), h("li", null, "Nenne es „Battlemap einlesen“, wähle den Typ „Skript“, füge den Text ein und speichere.")),
          code, h("button", { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(macroText()); toast("Makro kopiert."); try { localStorage.setItem("makro", "1"); } catch { /* privates Fenster */ } } catch { code.select(); toast("Kopieren ist gesperrt. Der Text ist markiert, kopiere ihn von Hand."); } } }, "Makro kopieren")),
        h("details", null, h("summary", null, "Ohne Makro importieren"),
          r.tiles ? h("p", null, "Auf diesem Weg fehlen die beweglichen Tiles. Stelle Möbel und Gegenstände vorher auf „Ins Bild“.") : null,
          r.leaves ? h("p", null, "Auch die Türblätter fehlen dann. Schalte vorher „Türen in Foundry beweglich“ aus.") : null,
          h("ol", null, h("li", null, "Lade das Bild im Dateibrowser von Foundry hoch, sodass es hier liegt: ", h("code", null, path)), h("li", null, "Lege eine neue, leere Szene an."), h("li", null, "Öffne das Kontextmenü der Szene, wähle „Daten importieren“ (Import Data) und nimm die Szenendatei.")),
          h("button", { type: "button", onclick: () => deliver(new Blob([scene], { type: "application/json" }), `${slug(doc.name)}-szene.json`) }, "Szenendaten sichern")),
        h("button", { type: "button", onclick: () => { result = null; draw(); } }, "Einstellungen ändern"));
      return;
    }
    const off = layersOf(doc).filter((l) => ["routes", "labels"].includes(l.id) && !layerState(doc, l.id).visible).map((l) => l.name);
    const bare = [...new Set(doc.items.map((i) => i.def))].filter(lacking);
    const go = h("button", { type: "button", class: "main", onclick: () => build(go) }, "Export erzeugen");
    body.append(
      h("div", { class: "field" }, h("span", null, "Pixel pro Feld"), segmented("Pixel pro Feld", [["70", "70"], ["100", "100"], ["140", "140"], ["200", "200"]], String(store.ppc), (v) => { store.ppc = Number(v); change(); }),
        h("small", null, `${Math.round(w * ppc)} × ${Math.round(hh * ppc)} Pixel`, store.ppc > max ? `, für dieses Gerät auf ${max} Pixel pro Feld begrenzt` : "")),
      h("div", { class: "field" }, h("span", null, "Bildformat"), segmented("Bildformat", [["jpeg", "JPG, kleine Datei"], ["png", "PNG, verlustfrei"]], store.format, (v) => { store.format = v; change(); })),
      check("grid", "Raster einzeichnen", "Für Foundry nicht nötig, dort liegt das Raster darüber."),
      doc.region && !doc.items.some((i) => i.layer === "objects") ? "" : h("div", { class: "field" }, h("span", null, "Möbel und Gegenstände"), segmented("Möbel und Gegenstände", [["tiles", "Bewegliche Tiles"], ["image", "Ins Bild"], ["none", "Weglassen"]], store.objects, (v) => { store.objects = v; change(); }),
        h("small", null, store.objects === "tiles" ? "In Foundry einzeln verschiebbar, für die Spielleitung." : store.objects === "image" ? "Sie werden fester Teil des Kartenbilds." : "Sie fehlen in Foundry ganz.")),
      (filterOf(doc)?.lum ?? 1) < 0.98 ? h("div", { class: "field" }, h("span", null, `Dunkelheit um ${clock(doc.sun!.t)} Uhr`), segmented("Dunkelheit der Tageszeit", [["image", "Ins Bild"], ["foundry", "An Foundry geben"]], store.night, (v) => { store.night = v; change(); }),
        h("small", null, store.night === "image" ? "Die Karte ist so dunkel wie hier. Lichter in Foundry machen sie kaum heller." : "Das Bild bleibt hell, Foundry dunkelt die Szene ab. So leuchten Fackeln den Raum wirklich aus. Farbe und Schatten bleiben im Bild.")) : "",
      doc.doors.some(moves) ? check("doors", "Türen in Foundry beweglich", "Öffnest Du dort eine Tür, schwingt auch das gezeichnete Türblatt auf.") : "",
      check("creatures", doc.region ? "Reisegruppe und Figuren einzeichnen" : "Kreaturen einzeichnen", "In Foundry nimmst Du dafür besser Tokens."),
      h("label", { class: "field" }, h("span", null, "Bildordner in Foundry"), h("input", { type: "text", value: store.folder, autocapitalize: "off", spellcheck: false, onchange: (e: Event) => { store.folder = (e.target as HTMLInputElement).value; try { localStorage.setItem("export", JSON.stringify(store)); } catch { /* privates Fenster */ } } }), h("small", null, "Relativ zum Datenordner „Data“")),
      active() ? h("p", { class: "hint" }, `Stil „${active()!.name}“. ${bare.length ? `${bare.length} ${bare.length === 1 ? "Element dieser Karte hat" : "Elemente dieser Karte haben"} darin noch kein Bild und ${bare.length === 1 ? "erscheint" : "erscheinen"} im Standard.` : "Alle Elemente dieser Karte haben ein Bild."}`) : "",
      ...(off.length ? [h("p", { class: "hint" }, `Ausgeblendet und darum nicht im Bild: ${off.join(", ")}.`)] : []),
      ...(doc.doors.some((x) => x.kind === "secret") ? [h("p", { class: "hint" }, "Geheimtüren erscheinen im Bild als normale Wand.")] : []),
      h("div", { class: "row" }, go, h("button", { type: "button", onclick: () => deliver(new Blob([bundle(doc)], { type: "application/json" }), `${slug(doc.name)}.battlemap.json`) }, "Kartendatei sichern"),
        h("button", { type: "button", onclick: () => openSheets({ doc, scope: "map" }) }, "Spritesheets für einen Stil")),
      h("p", { class: "hint" }, "Mit der Kartendatei zeichnest Du auf einem anderen Gerät weiter. Eigene Elemente der Karte sind darin enthalten."));
  }
  draw();
}
