import { dec, raw, tr } from "../shared/i18n";
import { bundle } from "./assets";
import { foundryBoards, foundryScene, foundryStack, type Board, type Floor, type TileSpec, type TokenSpec } from "./foundry";
import { stairsOf } from "./stairs";
import { worldSize } from "./grid";
import { lacking, lookTag, active } from "./looks";
import { current, levelDoc, levelDocs, levelName, multi, sheetOf, sorted } from "./levels";
import { openSheets } from "./lookui";
import { macroText } from "./macro";
import { prop } from "./props";
import { num, UNIT } from "./region";
import { moves, renderLeaf, renderMap, renderProp, renderToken } from "./render";
import { clock, filterOf, sunTag } from "./sun";
import { layersOf, layerState, type Door, type Item, type Level, type MapDoc } from "./types";
import { doorPose } from "./walls";
import { deliver, FILE_TYPE, dialog, h, segmented, slug, toast } from "../shared/ui";

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
/** Safari auf iPhone und iPad verweigert größere Zeichenflächen als 16,7 Megapixel. */
const MAX_AREA = ios ? 16_700_000 : 64_000_000;
const maxPpcOf = (w: number, hh: number) => Math.floor(Math.min(Math.sqrt(MAX_AREA / (w * hh)), 8192 / Math.max(w, hh)));
export const maxPpc = (doc: MapDoc) => { const { w, h: hh } = worldSize(doc.grid); return maxPpcOf(w, hh); };

const store = { ppc: 140, folder: "battlemaps", format: "jpeg" as "jpeg" | "png", grid: false, objects: "tiles" as "tiles" | "image" | "none", night: "image" as "image" | "foundry", tokens: "tokens" as "tokens" | "image" | "none", hidden: false, party: false, doors: true };
try { Object.assign(store, JSON.parse(localStorage.getItem("export") ?? "{}")); } catch { /* Standardwerte genügen */ }

if (typeof store.objects === "boolean") store.objects = store.objects ? "tiles" : "none"; // Einstellung aus älteren Fassungen
{ const old = store as { creatures?: boolean }; if (old.creatures) { store.tokens = "image"; store.party = true; } delete old.creatures; }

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
  return { files, specs: items.map((i) => { const d = prop(i.def)!, s = names.get(keyOf(i))!; return { src: `@@${s.name}`, name: tr(d.name), x: i.x, y: i.y, w: s.w * i.s, h: s.h * i.s, rot: i.rot, flip: i.flip }; }) };
}

/** Figuren für Foundry: je Art ein Bild ohne Schatten, den Rest übernimmt Foundry. Der Akteur heißt wie die Art, das Token wie die Beschriftung. */
interface ActorSpec { key: string; name: string; src: string; size: number; side: -1 | 0 | 1 }
const PEACEFUL = ["Volk und Handwerk", "Adel und Hof", "Wachen und Militär", "Haus- und Reittiere"];
async function buildTokens(doc: MapDoc, ppc: number): Promise<{ files: File_[]; specs: TokenSpec[]; actors: ActorSpec[] }> {
  const items = doc.items.filter((i) => i.layer === "creatures" && prop(i.def)), files: File_[] = [], actors = new Map<string, ActorSpec>();
  for (const id of new Set(items.map((i) => i.def))) {
    const d = prop(id)!, size = Math.max(d.w, d.h), name = `figur-${slug(d.name)}-${slug(id).slice(-6)}${lookPart()}.png`, big = Math.max(...items.filter((i) => i.def === id).map((i) => i.s));
    files.push({ name, type: "image/png", data: await base64(await toBlob(renderToken(d, Math.min(800, Math.max(280, Math.ceil(ppc * big * size)))), "image/png")) });
    actors.set(id, { key: `${id}|${tr(d.name)}`, name: tr(d.name), src: name, size: Math.max(0.5, Math.round(size * 2) / 2), side: d.sub === "Spielfiguren" ? 1 : !d.sub || PEACEFUL.includes(d.sub) ? 0 : -1 });
  }
  return { files, actors: [...actors.values()], specs: items.map((i) => { const a = actors.get(i.def)!, d = prop(i.def)!; return { src: `@@${a.src}`, name: i.label || a.name, actor: a.key, x: i.x, y: i.y, size: Math.max(d.w, d.h) * i.s, rot: i.rot, flip: i.flip, side: a.side, hidden: store.hidden }; }) };
}

const leafName = (doc: MapDoc, d: Door, len: number, dim: boolean) => `tuer-${{ door: "holz", double: "doppel", grate: "gitter" }[d.kind as "door"]}-${Math.round(len * 100)}${doc.style && doc.style !== "paint" ? `-${doc.style}` : ""}${lookPart()}${sunTag(doc)}${doc.sun && !dim ? "h" : ""}.png`;
/** Türblätter als eigene Bilder, die Foundry beim Öffnen bewegt. */
async function buildDoors(doc: MapDoc, ppc: number, dim: boolean) {
  const files = new Map<string, { name: string; type: string; data: string }>();
  for (const d of doc.doors) { const p = moves(d) && doorPose(d, doc.walls); if (!p) continue; const n = leafName(doc, d, p.half * 2, dim); if (!files.has(n)) files.set(n, { name: n, type: "image/png", data: await base64(await toBlob(renderLeaf(d.kind, d.kind === "double" ? p.half : p.half * 2, ppc, { ...doc, dim }), "image/png")) }); }
  return [...files.values()];
}

type File_ = { name: string; type: string; data: string };
type Scope = "one" | "stack" | "each" | "side";
/** Ein Ergebnis je Szene: das Bild und die Szenendaten, mit Bildpfad auch ohne Paket zu benutzen. */
interface Out { name: string; file: string; img: Blob; w: number; h: number; scene(src: string, full: boolean): object; /** Bilder der einzelnen Ebenen, wenn die Szene mehrere hat. */ stack?: { name: string; file: string; img: Blob }[] }

export function openExport(whole: MapDoc, want?: Scope) {
  let result: { outs: Out[]; ppc: number; pack: Blob; tiles: number; tokens: number; lights: number; leaves: boolean } | null = null;
  let scope: Scope = multi(whole) ? want ?? "stack" : "one";
  const body = h("div", { class: "stack" });
  dialog("Karte exportieren", body);
  const shown = () => (scope === "one" ? [multi(whole) ? levelDoc(whole, whole.level) : whole] : levelDocs(whole));
  const title = (l: Level) => `${whole.name} – ${l.name ?? tr(levelName(whole, l))}`, sheet = () => (scope === "side" ? sheetOf(whole) : null);
  const ext = () => (store.format === "jpeg" ? "jpg" : "png"), file = (name: string) => `${slug(name)}.${ext()}`;
  const change = () => { result = null; try { localStorage.setItem("export", JSON.stringify(store)); } catch { /* privates Fenster */ } draw(); };
  const check = (k: "grid" | "party" | "hidden" | "doors", label: string, hint: string) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: store[k], onchange: (e: Event) => { store[k] = (e.target as HTMLInputElement).checked; change(); } }), h("span", null, label, h("small", null, hint)));
  const links = () => { const z = worldSize(whole.grid); return stairsOf(whole).filter((s) => s.parts.some((i) => i.x >= 0 && i.y >= 0 && i.x <= z.w && i.y <= z.h)); };
  const limit = () => { const s = sheet(); return s ? maxPpcOf(s.w, s.h) : maxPpc(whole); };

  async function build(btn: HTMLButtonElement) {
    btn.disabled = true; btn.textContent = tr("Karte wird gezeichnet …"); await new Promise((r) => setTimeout(r, 40));
    try {
      await document.fonts.load("700 20px 'Alegreya Sans'");
      const docs = shown(), ppc = Math.min(store.ppc, limit()), leaves = store.doors && docs.some((d) => d.doors.some(moves)), files = new Map<string, File_>(), outs: Out[] = [], all = sheet(), actors = new Map<string, ActorSpec>(); let tiles = 0, lights = 0, tokens = 0;
      // Gleiche Bilder mehrerer Geschosse teilen sich eine Datei, die größere gewinnt
      const keep = (l: File_[]) => { for (const f of l) { const o = files.get(f.name); if (!o || o.data.length < f.data.length) files.set(f.name, f); } };
      const part = async (doc: MapDoc) => {
        const lum = filterOf(doc)?.lum ?? 1, dim = store.night === "image" || lum >= 0.98, cv = renderMap(doc, ppc, { ground: true, grid: store.grid, secret: false, static: true, objects: store.objects === "image", creatures: doc.region ? store.party : store.tokens === "image", leaf: !leaves, dim });
        const t = store.objects === "tiles" ? await buildTiles(doc, ppc, dim) : { files: [], specs: [] }; keep(t.files); if (leaves) keep(await buildDoors(doc, ppc, dim)); tiles += t.specs.length;
        const k = store.tokens === "tokens" && !doc.region ? await buildTokens(doc, ppc) : { files: [], specs: [], actors: [] }; keep(k.files); k.actors.forEach((a) => actors.set(a.key, a)); tokens += k.specs.length; lights += (doc.lights ?? []).length;
        return { cv, dim, specs: t.specs, tokens: k.specs, doc: dim ? doc : { ...doc, dark: Math.max(doc.dark ?? 0, 1 - lum) } };
      };
      // Der Zeitstempel verhindert, dass Foundry nach einer Änderung das alte Bild aus dem Zwischenspeicher zeigt
      const stamp = `karte-${Math.floor(whole.updated / 1000).toString(36)}${lookPart()}`, type = `image/${store.format}`;
      if (all) {
        const cv = document.createElement("canvas"); cv.width = Math.round(all.w * ppc); cv.height = Math.round(all.h * ppc); const c = cv.getContext("2d")!; c.fillStyle = "#1b2328"; c.fillRect(0, 0, cv.width, cv.height);
        const boards: Board[] = [], dims = new Map<MapDoc, boolean>(), w = cv.width, hh = cv.height;
        for (const b of all.boards) { const r = await part(b.doc); c.drawImage(r.cv, Math.round(b.x * ppc), Math.round(b.y * ppc)); r.cv.width = r.cv.height = 0; dims.set(r.doc, r.dim); boards.push({ doc: r.doc, x: b.x, y: b.y, tiles: r.specs, tokens: r.tokens }); }
        const dark = Math.min(...boards.map((b) => b.doc.dark ?? 0)), leaf = (d: MapDoc, x: Door, len: number) => `@@${leafName(d, x, len, dims.get(d)!)}`;
        outs.push({ name: whole.name, file: `${stamp}-alle.${ext()}`, img: await toBlob(cv, type), w, h: hh, scene: (src, full) => foundryBoards(full ? boards : boards.map((b) => ({ ...b, tiles: [], tokens: [] })), all, whole.name, dark, ppc, src, full && leaves ? leaf : undefined) });
      } else if (scope === "stack") {
        const floors: Floor[] = [], stack: NonNullable<Out["stack"]> = [], dims = new Map<MapDoc, boolean>(), levels = sorted(whole); let w = 0, hh = 0;
        for (const [i, d] of docs.entries()) {
          const r = await part(d), l = levels[i], f = `${stamp}-${l.id.slice(0, 6)}.${ext()}`; w = r.cv.width; hh = r.cv.height; dims.set(r.doc, r.dim);
          floors.push({ doc: r.doc, name: l.name ?? tr(levelName(whole, l)), src: `@@${f}`, tiles: r.specs, tokens: r.tokens }); stack.push({ name: title(l), file: f, img: await toBlob(r.cv, type) });
        }
        const leaf = (d: MapDoc, x: Door, len: number) => `@@${leafName(d, x, len, dims.get(d)!)}`, scene = foundryStack(floors, levels.findIndex((l) => l.n === 0), links(), whole.name, ppc, leaves ? leaf : undefined);
        outs.push({ name: whole.name, file: stack[0].file, img: stack[0].img, w, h: hh, scene: () => scene, stack });
      } else for (const [i, d] of docs.entries()) {
        const l = multi(whole) ? (scope === "one" ? current(whole)! : sorted(whole)[i]) : null, r = await part(d), name = l ? title(l) : whole.name, w = r.cv.width, hh = r.cv.height, doc = { ...r.doc, name };
        outs.push({ name, file: `${stamp}${l ? `-${l.id.slice(0, 6)}` : ""}.${ext()}`, img: await toBlob(r.cv, type), w, h: hh, scene: (src, full) => foundryScene(doc, ppc, src, full ? r.specs : [], full && leaves ? (x, len) => `@@${leafName(d, x, len, r.dim)}` : undefined, full ? r.tokens : []) });
      }
      const folder = [...store.folder.split("/").map((x) => x.trim()).filter((x) => x && x !== ".."), slug(whole.name)].join("/"), pics: File_[] = []; for (const o of outs.flatMap((o) => o.stack ?? [o])) pics.push({ name: o.file, type: o.img.type, data: await base64(o.img) });
      const scenes = outs.map((o) => o.scene(`@@${o.file}`, true)), head = { folder, files: [...pics, ...files.values()], ...(actors.size ? { actors: [...actors.values()] } : {}) };
      // Mehrere Szenen tragen eine eigene Kennung: Ein älteres Makro meldet sich dann, statt nur die erste anzulegen
      const pack = new Blob([JSON.stringify(scenes.length > 1 ? { kind: "battlemap-foundry-set", version: 1, name: whole.name, start: sorted(whole).findIndex((l) => l.n === 0), ...head, scenes } : { kind: "battlemap-foundry", version: 1, ...head, scene: scenes[0] })], { type: "application/json" });
      result = { outs, ppc, pack, tiles, tokens, lights, leaves };
    } catch (e) { console.error(e); toast("Das Bild ist zu groß für dieses Gerät. Wähle weniger Pixel pro Feld."); }
    draw();
  }

  function draw() {
    const doc = whole, docs = shown(), some = (f: (d: MapDoc) => boolean) => docs.some(f), { w, h: hh } = sheet() ?? worldSize(doc.grid), max = limit(), ppc = Math.min(store.ppc, max);
    body.replaceChildren();
    if (result) {
      const r = result, one = r.outs[0], many = r.outs.length > 1, pics = one.stack ?? (many ? r.outs : []), path = [store.folder.trim().replace(/^\/+|\/+$/g, ""), file(one.name)].filter(Boolean).join("/"), scene = () => JSON.stringify(one.scene(path, false), null, 1), known = r.tokens ? "3" : many ? "2" : "1";
      const fresh = (Number(localStorage.getItem("makro")) || 0) < Number(known);
      const count = (n: number, a: string, b: string) => tr(`${n} ${n === 1 ? a : b}`), code = h("textarea", { rows: 5, readOnly: true, value: macroText(), "aria-label": "Makro", spellcheck: false });
      const stock = `${count(r.tiles, "bewegliches Tile", "bewegliche Tiles")}, ${r.tokens ? `${count(r.tokens, "Token", "Tokens")}, ` : ""}${count(r.lights, "Licht", "Lichter")}`, size = dec((r.pack.size / 1e6).toFixed(1));
      body.append(
        h("p", null, one.stack ? `Fertig: eine Szene mit ${one.stack.length} Ebenen, jedes Kartenbild mit ${one.w} × ${one.h} Pixeln, ${stock}, ${count(links().length, "Treppe", "Treppen")}. Das Paket hat ${size} MB.` : many ? `Fertig: ${r.outs.length} Szenen, jedes Kartenbild mit ${one.w} × ${one.h} Pixeln, ${stock}. Das Paket hat ${size} MB.` : `Fertig: Kartenbild mit ${one.w} × ${one.h} Pixeln${doc.region ? `, ein Feld entspricht ${num(doc.region.per)} ${UNIT[doc.region.unit]}` : `, ${stock}`}. Das Paket hat ${size} MB.`),
        h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: () => deliver(r.pack, `${slug(many ? doc.name : one.name)}.foundry.json`) }, "Foundry-Paket sichern"), pics.length ? "" : h("button", { type: "button", onclick: () => deliver(one.img, file(one.name)) }, "Nur Bild sichern")),
        pics.length ? h("details", null, h("summary", null, "Nur Bilder sichern"), h("div", { class: "row" }, pics.map((o) => h("button", { type: "button", onclick: () => deliver(o.img, file(o.name)) }, raw(o.name))))) : "",
        h("h3", null, "Karte in Foundry einlesen"),
        h("p", null, many ? "Klicke in Foundry auf das Makro „Battlemap einlesen“ und wähle das Paket. Es lädt alle Bilder hoch und legt je Geschoss eine Szene in einem gemeinsamen Ordner an." : "Klicke in Foundry auf das Makro „Battlemap einlesen“ und wähle das Paket. Es lädt alle Bilder hoch und legt eine neue Szene an."),
        one.stack ? h("p", { class: "hint" }, "Betritt eine Figur eine Treppe, fragt Foundry nach dem Wechsel der Ebene.") : "",
        r.tokens ? h("p", { class: "hint" }, "Jede Art von Figur bekommt in Foundry einmal einen Akteur, im Ordner „Battlemap-Figuren“. Module, die Tokens durch Dein Monsterhandbuch ersetzen, suchen nach dessen Namen.") : "",
        r.tokens && fresh && localStorage.getItem("makro") ? h("p", { class: "hint" }, "Für Figuren mit Akteur brauchst Du die neue Fassung des Makros. Ersetze den Text Deines alten Makros einmal durch diesen.") : many && fresh && localStorage.getItem("makro") ? h("p", { class: "hint" }, "Für mehrere Szenen brauchst Du die neue Fassung des Makros. Ersetze den Text Deines alten Makros einmal durch diesen.") : "",
        h("details", { open: fresh }, h("summary", null, "Makro einmalig einrichten"),
          h("ol", null, h("li", null, "Kopiere das Makro."), h("li", null, "Klicke in Foundry auf einen leeren Platz der Makroleiste."), h("li", null, "Nenne es „Battlemap einlesen“, wähle den Typ „Skript“, füge den Text ein und speichere.")),
          code, h("button", { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(macroText()); toast("Makro kopiert."); try { localStorage.setItem("makro", "3"); } catch { /* privates Fenster */ } } catch { code.select(); toast("Kopieren ist gesperrt. Der Text ist markiert, kopiere ihn von Hand."); } } }, "Makro kopieren")),
        pics.length ? "" : h("details", null, h("summary", null, "Ohne Makro importieren"),
          r.tiles ? h("p", null, "Auf diesem Weg fehlen die beweglichen Tiles. Stelle Möbel und Gegenstände vorher auf „Ins Bild“.") : null,
          r.tokens ? h("p", null, "Auch die Tokens der Figuren fehlen.") : null,
          r.leaves ? h("p", null, "Auch die Türblätter fehlen dann. Schalte vorher „Türen in Foundry beweglich“ aus.") : null,
          h("ol", null, h("li", null, "Lade das Bild im Dateibrowser von Foundry hoch, sodass es hier liegt: ", h("code", null, path)), h("li", null, "Lege eine neue, leere Szene an."), h("li", null, "Öffne das Kontextmenü der Szene, wähle „Daten importieren“ (Import Data) und nimm die Szenendatei.")),
          h("button", { type: "button", onclick: () => deliver(new Blob([scene()], { type: "application/json" }), `${slug(one.name)}-szene.json`) }, "Szenendaten sichern")),
        h("button", { type: "button", onclick: () => { result = null; draw(); } }, "Einstellungen ändern"));
      return;
    }
    const off = layersOf(doc).filter((l) => ["routes", "labels"].includes(l.id) && !layerState(doc, l.id).visible).map((l) => l.name);
    const bare = [...new Set(docs.flatMap((d) => d.items.map((i) => i.def)))].filter(lacking), night = docs.filter((d) => (filterOf(d)?.lum ?? 1) < 0.98);
    const go = h("button", { type: "button", class: "main", onclick: () => build(go) }, "Export erzeugen");
    body.append(
      multi(doc) ? h("div", { class: "field" }, h("span", null, "Geschosse"), h("select", { "aria-label": "Geschosse", onchange: (e: Event) => { scope = (e.target as HTMLSelectElement).value as Scope; change(); } }, ([["stack", "Übereinander, eine Szene mit Ebenen"], ["each", "Einzeln, je Geschoss eine Szene"], ["side", "Nebeneinander in einer Szene"], ["one", "Nur das gezeigte Geschoss"]] as [Scope, string][]).map(([k, t]) => h("option", { value: k, selected: k === scope }, t))),
        h("small", null, scope === "stack" ? (links().length === 1 ? `${docs.length} Ebenen, verbunden durch 1 Treppe.` : links().length ? `${docs.length} Ebenen, verbunden durch ${links().length} Treppen.` : `${docs.length} Ebenen, aber noch keine Treppe. Setze eine, oder schalte bei einem Element „Verbindet Geschosse“ ein.`) : scope === "one" ? `Nur „${current(doc)!.name ?? tr(levelName(doc, current(doc)!))}“.` : scope === "each" ? `Ein Paket mit ${docs.length} Szenen, eine je Geschoss.` : "Eine Szene, angeordnet wie unter „Alle Geschosse anordnen“. Eine Wand um jedes Geschoss hält Blick und Licht zurück."),
        scope === "side" && new Set(docs.map((d) => d.dark ?? 0)).size > 1 ? h("small", null, "Die Geschosse sind verschieden dunkel. Eine Szene kennt nur einen Wert, es gilt der hellste.") : "") : "",
      h("div", { class: "field" }, h("span", null, "Pixel pro Feld"), segmented("Pixel pro Feld", [["70", "70"], ["100", "100"], ["140", "140"], ["200", "200"]], String(store.ppc), (v) => { store.ppc = Number(v); change(); }),
        h("small", null, `${Math.round(w * ppc)} × ${Math.round(hh * ppc)} Pixel`, store.ppc > max ? `, für dieses Gerät auf ${max} Pixel pro Feld begrenzt` : ""),
        scope === "side" && store.ppc > max ? h("small", null, "Je quadratischer die Anordnung, desto mehr Pixel bleiben pro Feld. Vier Geschosse liegen am besten zwei mal zwei.") : ""),
      h("div", { class: "field" }, h("span", null, "Bildformat"), segmented("Bildformat", [["jpeg", "JPG, kleine Datei"], ["png", "PNG, verlustfrei"]], store.format, (v) => { store.format = v; change(); })),
      check("grid", "Raster einzeichnen", "Für Foundry nicht nötig, dort liegt das Raster darüber."),
      doc.region && !some((d) => d.items.some((i) => i.layer === "objects")) ? "" : h("div", { class: "field" }, h("span", null, "Möbel und Gegenstände"), segmented("Möbel und Gegenstände", [["tiles", "Bewegliche Tiles"], ["image", "Ins Bild"], ["none", "Weglassen"]], store.objects, (v) => { store.objects = v; change(); }),
        h("small", null, store.objects === "tiles" ? "In Foundry einzeln verschiebbar, für die Spielleitung." : store.objects === "image" ? "Sie werden fester Teil des Kartenbilds." : "Sie fehlen in Foundry ganz.")),
      night.length ? h("div", { class: "field" }, h("span", null, `Dunkelheit um ${clock(night[0].sun!.t)} Uhr`), segmented("Dunkelheit der Tageszeit", [["image", "Ins Bild"], ["foundry", "An Foundry geben"]], store.night, (v) => { store.night = v; change(); }),
        h("small", null, store.night === "image" ? "Die Karte ist so dunkel wie hier. Lichter in Foundry machen sie kaum heller." : "Das Bild bleibt hell, Foundry dunkelt die Szene ab. So leuchten Fackeln den Raum wirklich aus. Farbe und Schatten bleiben im Bild.")) : "",
      some((d) => d.doors.some(moves)) ? check("doors", "Türen in Foundry beweglich", "Öffnest Du dort eine Tür, schwingt auch das gezeichnete Türblatt auf.") : "",
      doc.region ? check("party", "Reisegruppe und Figuren einzeichnen", "In Foundry nimmst Du dafür besser Tokens.") : some((d) => d.items.some((i) => i.layer === "creatures")) ? h("div", { class: "field" }, h("span", null, "Kreaturen"), segmented("Kreaturen", [["tokens", "Tokens"], ["image", "Ins Bild"], ["none", "Weglassen"]], store.tokens, (v) => { store.tokens = v; change(); }),
        h("small", null, store.tokens === "tokens" ? "Jede Figur wird ein Token mit Namen und Größe." : store.tokens === "image" ? "Sie werden fester Teil des Kartenbilds." : "Sie fehlen in Foundry ganz.")) : "",
      !doc.region && store.tokens === "tokens" && some((d) => d.items.some((i) => i.layer === "creatures")) ? check("hidden", "Tokens verborgen anlegen", "Nur die Spielleitung sieht sie, bis Du sie aufdeckst.") : "",
      h("label", { class: "field" }, h("span", null, "Bildordner in Foundry"), h("input", { type: "text", value: store.folder, autocapitalize: "off", spellcheck: false, onchange: (e: Event) => { store.folder = (e.target as HTMLInputElement).value; try { localStorage.setItem("export", JSON.stringify(store)); } catch { /* privates Fenster */ } } }), h("small", null, "Relativ zum Datenordner „Data“")),
      active() ? h("p", { class: "hint" }, `Stil „${active()!.name}“. ${bare.length ? `${bare.length} ${bare.length === 1 ? "Element dieser Karte hat" : "Elemente dieser Karte haben"} darin noch kein Bild und ${bare.length === 1 ? "erscheint" : "erscheinen"} im Standard.` : "Alle Elemente dieser Karte haben ein Bild."}`) : "",
      ...(off.length ? [h("p", { class: "hint" }, `Ausgeblendet und darum nicht im Bild: ${off.join(", ")}.`)] : []),
      ...(some((d) => d.doors.some((x) => x.kind === "secret")) ? [h("p", { class: "hint" }, "Geheimtüren erscheinen im Bild als normale Wand.")] : []),
      h("div", { class: "row" }, go, h("button", { type: "button", onclick: () => deliver(new Blob([bundle(doc)], { type: FILE_TYPE }), `${slug(doc.name)}.DNDWmap`) }, "Kartendatei sichern"),
        h("button", { type: "button", onclick: () => openSheets({ doc, scope: "map" }) }, "Spritesheets für einen Stil")),
      h("p", { class: "hint" }, "Mit der Kartendatei zeichnest Du auf einem anderen Gerät weiter. Eigene Elemente der Karte sind darin enthalten."));
  }
  draw();
}
