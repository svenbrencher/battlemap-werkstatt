import { rollName } from "./names";
import { dec, language, raw, tr } from "../shared/i18n";
import { openLanguages } from "../shared/langui";
import { clock, compass, lightOf, NEUTRAL, partOfDay } from "./sun";
import type { Sun } from "./types";
import { floorPart } from "./parts";
import { isFav, toggleFav, used } from "./assets";
import { Editor, type Settings, type Tool } from "./editor";
import { openPicture } from "./picture";
import { openExport } from "./exporting";
import { openFloorImport } from "./floors";
import { find, lackMark, nothing, openLibrary, tagRow, viewPicker, type Entry, type Filter } from "./library";
import { PRESETS } from "./presets";
import { prop, sprite, type PropDef } from "./props";
import { LIGHTS, lightKind, missingLights } from "./lights";
import { drawRoute, isText, lineLength, num, ROUTES, routeLine, TEXTS, UNIT } from "./region";
import { PACES, travel, TRIPS, tripOf } from "./travel";
import type { Crossing } from "./ways";
import { active, lacking, lookTag } from "./looks";
import { openLooks, openSheets } from "./lookui";
import { drawWalls, renderMap, STYLES, WALLS } from "./render";
import { openImport, openSet } from "./sheet";
import { savedOf } from "./start";
import { saveMap } from "./store";
import { openBoards } from "./boards";
import { connects, leadsTo, stairLike } from "./stairs";
import { current, dropLevel, levelDocs, levelName, MAX_LEVELS, multi, near, renameLevel, sorted, swapLevel } from "./levels";
import { isTemplate, removeTemplate, saveTemplate, templatePic, templates, type Template } from "./templates";
import { setLive } from "./sync";
import { syncSoon } from "../shared/sync";
import { protect } from "../shared/keep";
import { allFloors, isOwnFloor, pattern, REGION_TERRAINS, terrain, texture } from "./textures";
import { layersOf, layerState, softOf, type CrossKind, type Door, type DoorKind, type Item, type Level, type Light, type LightKind, type LinkKind, type MapDoc, type Paint, type Region, type Route, type RouteKind, type TerrainId, type Wall, type WallStyle } from "./types";
import { openSize, sizeText } from "./sizeui";
import { openThemes, themeName } from "../shared/themes";
import { dialog, h, icon, segmented, toast } from "../shared/ui";

/** Boden, Wände und Türen teilen sich auf Battlemaps ein Werkzeug. */
const ROOM = [["ground", "Boden"], ["wall", "Wände"], ["door", "Türen"]] as [RoomTool, string][];
type RoomTool = "ground" | "wall" | "door"; type Menu = Tool | "room";
const TOOLS: [Menu, string][] = [["select", "Bearbeiten"], ["room", "Räume"], ["library", "Elemente"], ["light", "Licht"], ["layers", "Ansicht"]];
const REGION_TOOLS: [Menu, string][] = [["select", "Bearbeiten"], ["ground", "Gelände"], ["route", "Wege"], ["library", "Orte"], ["names", "Namen"], ["measure", "Messen"], ["layers", "Ansicht"]];
const DOORS: [DoorKind, string][] = [["door", "Tür"], ["double", "Doppeltür"], ["secret", "Geheimtür"], ["grate", "Gitter"], ["window", "Fenster"], ["arch", "Durchgang"]];

const RIVERS: [string, string][] = [["1", "Bach"], ["2", "Fluss"], ["4", "Strom"]];
const HEIGHTS: ["full" | "low", string][] = [["full", "Hoch"], ["low", "Halbhoch"]];

function wallSample(id: WallStyle, low: boolean) {
  const c = h("canvas", { width: 174, height: 174 }), x = c.getContext("2d")!; x.fillStyle = "#8f9a8f"; x.fillRect(0, 0, 174, 174); x.scale(116, 116);
  drawWalls(x, [{ id: "m", closed: false, style: id, low, pts: [[0.42, 1.8], [0.42, 0.5], [1.8, 0.5]] }], [], { secret: false }); return c;
}

function doorSample(kind: DoorKind) {
  const c = h("canvas", { width: 174, height: 174 }), x = c.getContext("2d")!; x.fillStyle = "#8f9a8f"; x.fillRect(0, 0, 174, 174); x.scale(116, 116);
  drawWalls(x, [{ id: "m", closed: false, style: "stone", pts: [[-1, 0.75], [2.5, 0.75]] }], [{ id: "d", wall: "m", seg: 0, pos: 1.75, len: 1, kind, open: false }], { secret: true }); return c;
}

const samples = new Map<string, HTMLCanvasElement>(); addEventListener("look", () => samples.clear());
/** Geländeprobe mit den Symbolen, die darin wachsen. */
function landSample(id: TerrainId) {
  let c = samples.get(id); if (!c) { c = renderMap({ version: 1, id: "", name: "", preset: "", created: 0, updated: 0, grid: { kind: "none", cols: 3, rows: 3, show: false }, base: id, ground: [], walls: [], doors: [], items: [], region: { per: 1, unit: "km", bar: false }, layers: { ground: { visible: true, locked: false }, static: { visible: true, locked: false }, objects: { visible: true, locked: false }, creatures: { visible: true, locked: false } } }, 58, { grid: false, secret: false, static: false, objects: false, creatures: false }); samples.set(id, c); }
  const o = h("canvas", { width: 116, height: 116 }); o.getContext("2d")!.drawImage(c, 29, 29, 116, 116, 0, 0, 116, 116); return o;
}
function waySample(kind: RouteKind) {
  const c = h("canvas", { width: 116, height: 116 }), x = c.getContext("2d")!; x.fillStyle = kind === "sail" ? "#6a9da2" : "#bcc58a"; x.fillRect(0, 0, 116, 116); x.scale(74, 74);
  drawRoute(x, { id: "", kind, w: 2, pts: [[-0.1, 1.2], [0.5, 1.05], [0.95, 0.55], [1.7, 0.35]] }); return c;
}

export function workspace(root: HTMLElement, doc: MapDoc, home: () => void) {
  const pre = PRESETS.find((p) => p.id === doc.preset) ?? PRESETS[0];
  const set: Settings = { tool: "select", multi: false, glow: true, paint: pre.paint, groundMode: "brush", brush: 2, wallStyle: pre.wall, roomOp: "new", wallMode: pre.wall === "cave" || pre.wall === "hedge" ? "free" : "room", roomFloor: pre.floor, route: "river", river: 2, trip: { id: "foot", hours: {}, tireless: false }, text: "t-land", name: "", wallLow: false, light: "torch", lightView: true, door: "door", stamp: null, snap: doc.grid.kind !== "none", peek: "below" };
  const region = !!doc.region; if (region) { set.snap = false; set.brush = 3; }
  const lib: Filter = { floors: false, region, view: `cat:${pre.cat}`, query: "", tag: "" }, floor: Filter = { floors: true, region, view: "alle", query: "", tag: "" };
  let saveTimer = 0, dirty = false, stacking = false, lastRoom: RoomTool = ["wild", "camp"].includes(pre.id) ? "ground" : "wall";

  const canvas = h("canvas", { id: "map", tabIndex: 0, "aria-label": "Karte" });
  const panel = h("section", { class: "panel", "aria-label": "Werkzeugoptionen" });
  const actions = h("div", { class: "actions", role: "toolbar", "aria-label": "Ausgewähltes Element" });
  const floors = h("div", { class: "floors", role: "group", "aria-label": "Geschosse", hidden: region });
  const undo = h("button", { type: "button", class: "ico", "aria-label": "Rückgängig", title: "Rückgängig (⌘Z)", onclick: () => ed.undo() }, icon("undo"));
  const redo = h("button", { type: "button", class: "ico", "aria-label": "Wiederholen", title: "Wiederholen (⇧⌘Z)", onclick: () => ed.redo() }, icon("redo"));
  const name = h("input", { type: "text", class: "name", value: doc.name, "aria-label": "Name der Karte", maxLength: 80, onchange: () => { name.value = name.value.trim() || ed.doc.name; ed.patch({ name: name.value }); }, onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter") name.blur(); }, onfocus: () => name.select() });
  const picture = h("input", { type: "file", "data-picture": "", accept: "image/*", hidden: true, onchange: () => { const f = picture.files?.[0]; picture.value = ""; if (f) addPicture(f); } });
  const tools = h("nav", { class: "tools", "aria-label": "Werkzeuge" }, (region ? REGION_TOOLS : TOOLS).map(([id, label]) => h("button", { type: "button", "data-tool": id, onclick: () => pickTool(id) }, icon(id), label)));
  root.replaceChildren(h("div", { class: "work" },
    h("header", { class: "bar" }, h("button", { type: "button", class: "ico", "aria-label": "Zur Startseite", onclick: async () => { await save(); home(); } }, icon("back")), name, undo, redo,
      h("button", { type: "button", class: "ico", "aria-label": "Ganze Karte zeigen", title: "Ganze Karte zeigen", onclick: () => ed.fit() }, icon("fit")),
      h("button", { type: "button", class: "ico accent", "aria-label": "Exportieren", title: "Exportieren", onclick: () => openExport(ed.doc) }, icon("export"))),
    h("div", { class: "stage" }, canvas, floors, actions), panel, tools), picture);

  const ed = new Editor(canvas, doc, set);
  ed.toast = toast;
  ed.onGrab = () => pickTool("select", true);
  ed.onChange = () => { dirty = true; syncSoon(); clearTimeout(saveTimer); saveTimer = window.setTimeout(save, 1200); };
  ed.onUI = refresh;
  ed.onNamed = () => repaint();
  ed.onPlace = used;
  let failed = false;
  async function save() {
    if (!dirty) return; dirty = false; clearTimeout(saveTimer);
    const d = ed.doc;
    try { await saveMap(savedOf(d)); failed = false; }
    catch { dirty = true; if (!failed) toast("Speichern im Browser klappt nicht. Sichere die Karte über Exportieren als Datei."); failed = true; }
  }
  const hide = () => { if (document.visibilityState === "hidden") void save(); };
  document.addEventListener("visibilitychange", hide);
  setLive({ id: doc.id, save, doc: () => ed.doc, busy: () => ed.busy || document.activeElement === name, load: (d) => { ed.load(d); name.value = d.name; dirty = false; panelView(); } });
  const synced = () => ed.refresh(); addEventListener("sync-data", synced);
  let tag = lookTag(); const restyled = () => { if (tag !== lookTag()) { tag = lookTag(); dirty = true; clearTimeout(saveTimer); saveTimer = window.setTimeout(save, 1200); } changed(); if (set.tool === "layers") panelView(); }; addEventListener("look", restyled);
  dirty = true; saveTimer = window.setTimeout(save, 600); void protect();
  void navigator.storage?.persist?.();

  function pickTool(to: Menu, keep = false) {
    // „Räume“ merkt sich, woran zuletzt gearbeitet wurde
    const t = to === "room" ? lastRoom : to;
    set.tool = t; if (t !== "library") set.stamp = null; if (t !== "select") set.multi = false; if (t !== "wall") set.roomOp = "new";
    if (!keep && t !== "select" && t !== "layers") ed.sel = null;
    refresh(); panelView(); panel.scrollTo(0, 0); ed.draw();
  }

  function refresh() {
    undo.disabled = !ed.canUndo; redo.disabled = !ed.canRedo;
    tools.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tool === (!region && ROOM.some(([k]) => k === set.tool) ? "room" : set.tool))));
    drawFloors(); drawActions(); if (set.tool === "layers" || set.tool === "measure") panelView();
  }

  /* ---------- Geschosse ---------- */

  const label = (l: Level) => (l.name ? raw(l.name) : levelName(ed.doc, l));
  let floorsOf: unknown = 0;
  function drawFloors() {
    const d = ed.doc; if (region || floorsOf === `${d.level}|${d.levels?.map((l) => `${l.id}${l.n}${l.name}`)}`) return; floorsOf = `${d.level}|${d.levels?.map((l) => `${l.id}${l.n}${l.name}`)}`;
    const b = (i: string, t: string, by: 1 | -1) => { const q = h("button", { type: "button", class: "ico", "aria-label": t, title: t, onclick: () => ed.stepLevel(by) }, icon(i)); q.disabled = !near(d, by); return q; }, l = current(d);
    floors.replaceChildren(...(l ? [b("up", "Ein Geschoss höher", 1), h("button", { type: "button", class: "here", title: "Geschosse", "aria-haspopup": "dialog", onclick: openFloors }, label(l)), b("down", "Ein Geschoss tiefer", -1)] : [h("button", { type: "button", class: "ico", "aria-label": "Geschosse", title: "Geschosse", "aria-haspopup": "dialog", onclick: openFloors }, icon("floors"))]));
  }
  let withRooms = true;
  function openFloors() {
    const body = h("div", { class: "stack" }), box = dialog("Geschosse", body), ico = (i: string, t: string, on: () => void, off = false) => { const q = h("button", { type: "button", class: "ico", "aria-label": t, title: t, onclick: on }, icon(i)); q.disabled = off; return q; };
    const change = (d: MapDoc) => { ed.commit(d); syncSoon(); draw(); };
    const rename = (l: Level) => { const f = h("input", { type: "text", value: l.name ?? "", placeholder: levelName({ ...ed.doc }, { ...l, name: undefined }), maxLength: 40 }), q = dialog("Geschoss umbenennen", h("form", { class: "stack", onsubmit: (e: Event) => { e.preventDefault(); ed.patch({ levels: renameLevel(ed.doc, l.id, f.value.trim()).levels }); q.close(); draw(); } }, h("label", { class: "field" }, h("span", null, "Name"), f, h("small", null, "Leer lassen, um den Namen zur Lage zu benutzen.")), h("div", { class: "row" }, h("button", { type: "submit", class: "main" }, "Übernehmen"), h("button", { type: "button", onclick: () => q.close() }, "Abbrechen")))); f.focus(); };
    const drop = (l: Level) => { const q = dialog("Geschoss löschen", h("p", null, "Das Geschoss verschwindet mit allem, was darauf liegt. Solange die Karte offen ist, holst Du es mit „Rückgängig“ zurück."), h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: () => { q.close(); change(dropLevel(ed.doc, l.id)); } }, "Geschoss löschen"), h("button", { type: "button", onclick: () => q.close() }, "Behalten"))); };
    function draw() {
      const d = ed.doc, all = sorted(d).reverse(), full = all.length >= MAX_LEVELS, add = (above: boolean, t: string) => { const q = h("button", { type: "button", class: "withicon", onclick: () => { ed.newLevel(above, withRooms); box.close(); toast(withRooms ? "Neues Geschoss mit den Räumen des Nachbargeschosses." : "Neues, leeres Geschoss."); } }, icon(above ? "up" : "down"), t); q.disabled = full; return q; };
      body.replaceChildren(
        all.length ? h("ul", { class: "floorlist" }, all.map((l, i) => h("li", null, h("button", { type: "button", class: "goto", "aria-pressed": String(l.id === d.level), onclick: () => { ed.showLevel(l.id); box.close(); } }, label(l)), ico("up", "Nach oben tauschen", () => change(swapLevel(d, l.id, 1)), !i), ico("down", "Nach unten tauschen", () => change(swapLevel(d, l.id, -1)), i === all.length - 1), ico("edit", "Umbenennen", () => rename(l)), ico("trash", "Geschoss löschen", () => drop(l))))) : h("p", null, "Häuser mit mehreren Stockwerken, Keller oder Dungeons mit mehreren Ebenen zeichnest Du als Geschosse einer Karte. Sie haben dieselbe Größe und liegen genau übereinander."),
        multi(d) ? h("button", { type: "button", class: "withicon", onclick: () => { box.close(); showBoards(); } }, icon("grid"), "Alle Geschosse anordnen") : "",
        h("div", { class: "twin" }, add(true, "Geschoss oben"), add(false, "Geschoss unten")),
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: withRooms, onchange: (e: Event) => { withRooms = (e.target as HTMLInputElement).checked; } }), h("span", null, "Räume übernehmen", h("small", null, "Wände, Türen und Boden des Nachbargeschosses, ohne Möbel und Lichter."))),
        full ? h("p", { class: "hint" }, `Mehr als ${MAX_LEVELS} Geschosse gehen nicht.`) : "",
        multi(d) ? h("div", { class: "field" }, h("span", null, "Durchscheinende Räume"), segmented<Settings["peek"]>("Durchscheinende Räume", [["none", "Keine"], ["below", "Darunter"], ["above", "Darüber"]], ed.peeked ? (ed.peeked.above ? "above" : "below") : "none", (v) => { set.peek = v; ed.draw(); draw(); }), h("small", null, "Blau: das Geschoss darunter. Gelb: das darüber. Im Export erscheint beides nicht.")) : "");
    }
    draw();
  }
  const showBoards = () => { ed.select(null); openBoards(() => ed.doc, { arrange: (levels) => ed.patch({ levels }), open: (id) => ed.showLevel(id), share: () => openExport(ed.doc, "side") }); };
  function copyFloor() {
    const d = ed.doc, s = ed.sel!, mixed = s.type === "items" && ed.chosenWalls.length > 0 && ed.chosen.length > 0; let bare = mixed;
    const go = (to: string) => { const id = ed.copyTo(to, bare); q.close(); if (!id) return; syncSoon(); const l = ed.doc.levels!.find((x) => x.id === id)!; toast(l.name ? `Kopiert nach „${l.name}“.` : `Kopiert nach „${tr(levelName(ed.doc, l))}“.`); }, full = (d.levels?.length ?? 0) >= MAX_LEVELS;
    const q = dialog("In ein anderes Geschoss kopieren", h("div", { class: "stack" }, mixed ? h("label", { class: "check" }, h("input", { type: "checkbox", checked: bare, onchange: (e: Event) => { bare = (e.target as HTMLInputElement).checked; } }), h("span", null, "Nur Räume", h("small", null, "Möbel und Lichter bleiben hier."))) : "",
      h("div", { class: "targets" }, full ? "" : h("button", { type: "button", class: "withicon", onclick: () => go("above") }, icon("plus"), "Neues Geschoss oben"), ...sorted(d).reverse().filter((l) => l.id !== d.level).map((l) => h("button", { type: "button", onclick: () => go(l.id) }, label(l))), full ? "" : h("button", { type: "button", class: "withicon", onclick: () => go("below") }, icon("plus"), "Neues Geschoss unten")),
      h("p", { class: "hint" }, "Die Kopie liegt dort an derselben Stelle.")));
  }

  /** Schalter für Treppen und Leitern. Er steht im Feld unter der Karte, in der Leiste am Element ist auf dem iPhone kein Platz mehr. */
  function drawLink() {
    const slot = panel.querySelector<HTMLElement>(".linkslot"); if (!slot) return; slot.classList.toggle("even", multi(ed.doc)); const d = ed.doc, s = ed.sel, i = multi(d) && s?.type === "item" ? d.items.find((x) => x.id === s.id) : undefined;
    const open = !!i && !!prop(i.def) && !isText(i) && i.layer !== "creatures"; slot.hidden = !open; (slot.nextElementSibling as HTMLElement).hidden = open; if (!open) { slot.replaceChildren(); return; }
    const on = connects(i!), all = sorted(d), to = leadsTo(levelDocs(d), all.findIndex((l) => l.id === d.level), i!).map((k) => all[k].name ?? tr(levelName(d, all[k]))), put = (v: LinkKind) => ed.updateItem(i!.id, { link: v });
    const box = h("input", { type: "checkbox", checked: on, disabled: !!i!.lock, onchange: () => put(box.checked ? "auto" : "none") }) as HTMLInputElement;
    slot.replaceChildren(h("div", { class: "opts" }, h("label", { class: "check" }, box, h("span", null, "Verbindet Geschosse")),
      on ? h("select", { "aria-label": "Richtung", disabled: !!i!.lock, onchange: (e: Event) => put((e.target as HTMLSelectElement).value as LinkKind) }, ([["auto", "Automatisch"], ["up", "Nach oben"], ["down", "Nach unten"], ["both", "Beides"]] as const).map(([k, t]) => h("option", { value: k, selected: k === (i!.link ?? "auto") }, t))) : ""),
      h("p", { class: "hint" }, !on ? stairLike(i!) ? "Ausgeschaltet. In Foundry gehört es nur zum Bild." : "Für Treppen, Leitern und Luken. In Foundry wechseln Figuren hier die Ebene." : to.length === 2 ? `Führt nach „${to[0]}“ und „${to[1]}“.` : to.length ? `Führt nach „${to[0]}“.` : "In dieser Richtung gibt es kein Geschoss."));
  }

  function drawActions() {
    drawLink(); const s = ed.sel, o = ed.selected(); if (s?.type !== "item" && s?.type !== "items") stacking = false; actions.hidden = !s || !o; if (!s || !o) return;
    actions.classList.toggle("high", set.tool === "select" && ed.low);
    if (actions.contains(document.activeElement) && document.activeElement?.matches("input")) return;
    const b = (i: string, label: string, on: () => void) => h("button", { type: "button", class: "ico", "aria-label": label, title: label, onclick: on }, icon(i));
    const pickOf = <T extends string>(label: string, opts: [T, string][], v: T, on: (v: T) => void) => h("select", { "aria-label": label, onchange: (e: Event) => { on((e.target as HTMLSelectElement).value as T); (e.target as HTMLElement).blur(); } }, opts.map(([k, t]) => h("option", { value: k, selected: k === v }, t)));
    const kids: Node[] = [], lock = () => { const on = ed.locked, q = b(on ? "lock" : "unlock", on ? "Entsperren" : "Sperren", () => ed.setLock(!on)); q.setAttribute("aria-pressed", String(on)); return q; };
    if (ed.locked && s.type !== "door") {
      const n = s.type === "items" ? `${ed.chosen.length + ed.chosenWalls.length} Teile` : s.type === "wall" ? WALLS.find((w) => w.id === (o as Wall).style)!.name : s.type === "route" ? ROUTES.find((r) => r.id === (o as Route).kind)!.name : (o as Item).label || prop((o as Item).def)!.name;
      actions.replaceChildren(h("div", { class: "acts" }, h("strong", null, n), h("small", null, "gesperrt"), lock(), ...(s.type === "item" || s.type === "items" ? [b("copy", "Duplizieren", () => ed.duplicate())] : []))); return;
    }
    if (ed.nodes) {
      const drop = b("trash", "Punkt löschen", () => ed.dropNode()); drop.disabled = !ed.canDropNode;
      actions.replaceChildren(h("div", { class: "acts" }, h("strong", null, "Punkte"), drop, h("button", { type: "button", class: "main", onclick: () => ed.editNodes(false) }, "Fertig"))); return;
    }
    const points = () => b("nodes", "Punkte bearbeiten", () => { if (set.tool !== "select") pickTool("select", true); ed.editNodes(true); });
    const stack = () => { const q = b("stack", "Reihenfolge", () => { stacking = !stacking; drawActions(); }); q.setAttribute("aria-expanded", String(stacking)); q.setAttribute("aria-pressed", String(stacking)); return q; };
    if (s.type === "items") {
      const l = ed.chosen, w = ed.chosenWalls, one = !w.length && !!l[0]?.g && l.every((i) => i.g === l[0].g);
      kids.push(h("strong", null, one ? `Gruppe (${l.length})` : w.length ? `${l.length + w.length} Teile` : `${l.length} Elemente`));
      if (ed.canGround) { const q = b(s.ground ? "flooron" : "flooroff", "Boden mitnehmen", () => ed.takeGround(!s.ground)); q.classList.add("line"); q.setAttribute("aria-pressed", String(!!s.ground)); kids.push(q); }
      if (ed.canMerge) kids.push(b("merge", "Räume vereinen", () => ed.mergeRooms()));
      if (!w.length) kids.push(one ? b("ungroup", "Gruppe auflösen", () => ed.ungroup()) : b("group", "Gruppieren", () => ed.group()));
      if (!region) kids.push(b("rotate", "Um 45 Grad drehen", () => ed.turn()));
      kids.push(...(w.length ? [] : [stack()]), lock(), b("copy", "Duplizieren", () => ed.duplicate()), b("save", "Als Vorlage sichern", keepTemplate));
    } else if (s.type === "item") {
      const i = o as Item, d = prop(i.def)!;
      if (isText(i)) kids.push(h("input", { type: "text", value: i.label ?? "", "aria-label": "Text", maxLength: 40, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); (e.target as HTMLElement).blur(); if (v && ed.doc.items.some((x) => x.id === i.id)) ed.updateItem(i.id, { label: v }); } }),
        pickOf("Schriftart", Object.entries(TEXTS).map(([k, t]) => [k, t.name]), i.def, (k) => ed.updateItem(i.id, { def: k })));
      else if (i.layer === "creatures" || d.cat === "Orte" || d.cat === "Landschaft") kids.push(h("input", { type: "text", value: i.label ?? "", placeholder: d.name, "aria-label": "Beschriftung", maxLength: 40, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); (e.target as HTMLElement).blur(); if (ed.doc.items.some((x) => x.id === i.id)) ed.updateItem(i.id, { label: v || undefined }); } }));
      else kids.push(h("strong", null, d.name));
      if (ed.inner) kids.push(b("group", "Ganze Gruppe auswählen", () => ed.leave()));
      if (!region) kids.push(b("rotate", "Um 45 Grad drehen", () => ed.updateItem(i.id, { rot: i.rot + Math.PI / 4 })));
      if (!isText(i)) kids.push(b("flip", "Spiegeln", () => ed.updateItem(i.id, { flip: !i.flip })));
      kids.push(stack(), lock(), b("copy", "Duplizieren", () => ed.duplicate()));
      const star = b("star", isFav(d.id) ? "Aus den Favoriten nehmen" : "Zu den Favoriten", () => { toggleFav(d.id); drawActions(); if (set.tool === "library" && lib.view === "fav") repaint(); }); star.setAttribute("aria-pressed", String(isFav(d.id))); if (!isText(i)) kids.push(star);
    } else if (s.type === "route") {
      const r = o as Route, n = lineLength(routeLine(r)), g = ed.doc.region;
      kids.push(pickOf("Wegart", ROUTES.map((x) => [x.id, x.name]), r.kind, (k) => ed.updateRoute(r.id, { kind: k, w: k === "river" ? r.w ?? 2 : undefined })));
      if (r.kind === "river") kids.push(segmented("Stärke", RIVERS, String(r.w ?? 2), (v) => { set.river = Number(v); ed.updateRoute(r.id, { w: Number(v) }); }), b("flip", "Fließrichtung umkehren", () => ed.updateRoute(r.id, { pts: r.pts.slice().reverse() })));
      if (set.tool === "select") kids.push(points(), lock());
      if (g) kids.push(h("strong", null, `${num(n * g.per)} ${UNIT[g.unit]}`));
    } else if (s.type === "cross") {
      const x = o as Crossing; kids.push(segmented<CrossKind>("Flussübergang", [["bridge", "Brücke"], ["ford", "Furt"], ["none", "Ohne"]], x.kind, (k) => ed.setCrossing(x, k)));
    } else if (s.type === "door") {
      const d = o as Door;
      kids.push(pickOf("Türart", DOORS, d.kind, (k) => ed.updateDoor(d.id, { kind: k })));
      kids.push(segmented("Breite", [["1", "1 Feld"], ["2", "2 Felder"]], String(Math.round(d.len)), (v) => ed.updateDoor(d.id, { len: Number(v) })));
      if (["door", "double", "grate"].includes(d.kind)) kids.push(b("open", d.open ? "Schließen" : "Öffnen", () => ed.updateDoor(d.id, { open: !d.open })));
    } else if (s.type === "light") {
      const l = o as Light;
      kids.push(pickOf("Lichtart", LIGHTS.map((x) => [x.id, x.name]), l.kind, (k: LightKind) => { const q = lightKind(k); ed.updateLight(l.id, { kind: k, bright: q.bright, dim: q.dim, color: q.color }); }),
        h("input", { type: "color", value: l.color, "aria-label": "Lichtfarbe", onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value; (e.target as HTMLElement).blur(); if (ed.doc.lights?.some((x) => x.id === l.id)) ed.updateLight(l.id, { color: v }); } }), b("copy", "Duplizieren", () => ed.duplicate()));
    } else {
      const w = o as Wall;
      kids.push(pickOf("Wandart", WALLS.map((x) => [x.id, x.name]), w.style, (k: WallStyle) => ed.updateWall(w.id, { style: k, low: !!WALLS.find((x) => x.id === k)!.low })), segmented("Höhe", HEIGHTS, w.low ? "low" : "full", (v) => ed.updateWall(w.id, { low: v === "low" })), ...(set.tool === "select" ? [...(w.closed ? [b("content", "Raum mit Inhalt auswählen", () => ed.room(w.id))] : []), points(), lock()] : []));
    }
    // Räume dürfen ein neues Geschoss anstoßen. Für einzelne Elemente lohnt der Platz in der Leiste erst, wenn es Geschosse gibt.
    if (ed.canCopy && (ed.doc.levels || s.type === "wall" || ed.chosenWalls.length)) kids.push(b("tofloor", "In ein anderes Geschoss kopieren", copyFloor));
    if (s.type !== "cross") kids.push(b("trash", "Löschen", () => ed.remove()));
    const top: Node[] = [];
    // Nur auf einer Ebene gestapelt wird sichtbar getauscht, darum die Schritte direkt nebeneinander
    if (stacking && (s.type === "item" || s.type === "items")) top.push(h("div", { class: "stacking", role: "group", "aria-label": "Reihenfolge" }, ([["bottom", "Ganz nach hinten", "back", "Hinten"], ["down", "Eine Stufe nach hinten", "down", "Zurück"], ["up", "Eine Stufe nach vorn", "up", "Vor"], ["top", "Ganz nach vorn", "front", "Vorn"]] as const).map(([i, t, k, s]) => { const q = b(i, t, () => ed.order(k)); q.append(tr(s)); return q; })));
    actions.replaceChildren(...top, h("div", { class: "acts" }, ...kids));
  }

  function askName(title: string, value: string, done: string, on: (v: string) => Promise<unknown>) {
    const field = h("input", { type: "text", value, maxLength: 60, required: true, placeholder: "z. B. Taverne, Wachraum" });
    const q = dialog(title, h("form", { class: "stack", onsubmit: async (e: Event) => { e.preventDefault(); const v = field.value.trim(); if (!v) return; try { await on(v); q.close(); syncSoon(); toast(done); } catch { toast("Speichern klappt nicht. Vielleicht ist der Speicher voll."); } } }, h("label", { class: "field" }, h("span", null, "Name der Vorlage"), field), h("div", { class: "row" }, h("button", { type: "submit", class: "main" }, "Sichern"), h("button", { type: "button", onclick: () => q.close() }, "Abbrechen"))));
    field.focus();
  }
  const keepTemplate = () => askName("Als Vorlage sichern", "", "Gesichert. Du findest sie unter „Elemente“ bei „Meine Vorlagen“.", async (v) => { const t = ed.template(v); if (t) { await saveTemplate(t); lib.view = "cat:Vorlagen"; lib.query = lib.tag = ""; } });
  /** Umbenennen und Löschen für die gewählte Vorlage. */
  function templateRow(t: Template) {
    return h("div", { class: "opts tplrow" }, h("strong", null, raw(t.name)), h("button", { type: "button", onclick: () => askName("Vorlage umbenennen", t.name, "Umbenannt.", async (v) => { await saveTemplate({ ...t, name: v, at: Date.now() }); panelView(); }) }, "Umbenennen"),
      h("button", { type: "button", onclick: () => { const q = dialog("Vorlage löschen", h("p", null, "Was Du damit schon auf Karten gesetzt hast, bleibt dort stehen."), h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: async () => { try { await removeTemplate(t.id); set.stamp = null; syncSoon(); } catch { toast("Löschen klappt gerade nicht."); } q.close(); panelView(); } }, "Löschen"), h("button", { type: "button", onclick: () => q.close() }, "Behalten"))); } }, "Löschen"));
  }

  /* ---------- Optionen je Werkzeug ---------- */

  const swatch = (id: TerrainId) => { const c = h("canvas", { width: 96, height: 96 }); if (isOwnFloor(id)) { const x = c.getContext("2d")!; x.scale(32, 32); x.fillStyle = pattern(x, id, 64); x.fillRect(0, 0, 3, 3); return c; } c.getContext("2d")!.drawImage(texture(id, 256), 0, 0, 128, 128, 0, 0, 96, 96); return c; };
  const snapBox = () => ed.doc.grid.kind !== "none" && h("label", { class: "check" }, h("input", { type: "checkbox", checked: set.snap, onchange: (e: Event) => { set.snap = (e.target as HTMLInputElement).checked; } }), h("span", null, "Einrasten"));
  const tiles = (...k: Node[]) => h("div", { class: "tiles" }, ...k);
  const repaint = () => { const x = panel.querySelector(".tiles")?.scrollLeft ?? 0, y = panel.scrollTop; panelView(); const t = panel.querySelector(".tiles"); if (t) t.scrollLeft = x; panel.scrollTop = y; };

  /** Selteneres hinter „Mehr“. Am Mac ist Platz, dort steht es immer offen. */
  const opened = new Set<string>();
  function more(key: string, first: (Node | false)[], rest: (Node | false)[], open = opened.has(key)): Node {
    const box = h("div", { class: `opts wrap rest${open ? "" : " shut"}` }, ...rest);
    const b = h("button", { type: "button", class: "more", "aria-expanded": String(open), onclick: () => { const shut = box.classList.toggle("shut"); shut ? opened.delete(key) : opened.add(key); b.setAttribute("aria-expanded", String(!shut)); } }, "Mehr");
    return h("div", { class: "moregroup" }, h("div", { class: "opts" }, ...first, b), box);
  }
  const addPicture = (f: File, at?: [number, number]) => void openPicture(f, (id) => { pickTool("select", true); ed.placeCentre(id, at); });
  canvas.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); });
  canvas.addEventListener("drop", (e) => { const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); addPicture(f, ed.toWorld(e.clientX, e.clientY)); } });

  function panelView() {
    panel.dataset.tool = set.tool;
    const kids: (Node | false)[] = [];
    if (set.tool === "select") kids.push(
      h("div", { class: "opts" }, segmented("Ziehen auf der Karte", [["pan", "Karte schieben"], ["band", "Rahmen"], ["lasso", "Lasso"]], set.multi || "pan", (v) => { set.multi = v === "pan" ? false : v; repaint(); })),
      h("div", { class: "opts" }, h("button", { type: "button", class: "withicon", onclick: () => picture.click() }, icon("picture"), "Bild einfügen"), snapBox()),
      h("div", { class: "linkslot", hidden: true }),
      h("p", { class: "hint" }, set.multi ? `${region ? (set.multi === "band" ? "Zieh einen Rahmen um Elemente" : "Umkreise Elemente") : set.multi === "band" ? "Zieh einen Rahmen um Elemente und Räume" : "Umkreise Elemente und Räume"}, um sie gemeinsam zu bewegen. Antippen nimmt einzelne dazu oder heraus. Die Karte bewegst Du mit zwei Fingern.` : `${region ? "Tippe einen Ort, einen Namen oder einen Weg an." : "Tippe ein Element, eine Wand oder eine Tür an."} Doppeltipp öffnet Gruppen und zeigt die Punkte von ${region ? "Wegen" : "Wänden"}.`));
    if (!region && ROOM.some(([k]) => k === set.tool)) kids.push(segmented("Räume", ROOM, set.tool as RoomTool, (v) => { lastRoom = v; pickTool("room"); }));
    if (set.tool === "ground") {
      const modes: [Settings["groundMode"], string][] = [["brush", "Pinsel"], ["cells", "Felder"]]; if (!ed.doc.grid.kind.startsWith("hex")) modes.push(["rect", "Rechteck"]); modes.push(["circle", "Kreis"]);
      const mode = segmented("Zeichenart", modes, set.groundMode, (v) => { set.groundMode = v; repaint(); }), size = set.groundMode === "brush" ? h("label", { class: "range" }, h("span", null, "Breite"), h("input", { type: "range", min: "0.5", max: "8", step: "0.5", value: String(set.brush), oninput: (e: Event) => { set.brush = Number((e.target as HTMLInputElement).value); ((e.target as HTMLElement).nextElementSibling as HTMLElement).textContent = dec(set.brush); } }), h("output", null, dec(set.brush))) : ["rect", "circle"].includes(set.groundMode) && snapBox();
      if (region) kids.push(h("div", { class: "opts" }, mode, size));
      else kids.push(more("ground", [mode], [bar(floor, "Böden suchen")], opened.has("ground") || floor.view !== "alle" || !!floor.query), size && h("div", { class: "opts" }, size));
      const pick = (id: Paint, label: string, pic: Node) => h("button", { type: "button", class: "tile", "aria-pressed": String(set.paint === id), onclick: () => { set.paint = id; repaint(); } }, pic, label, id !== "erase" && lacking(floorPart(id)) && lackMark());
      if (region) kids.push(h("p", { class: "hint" }, "Küsten, Bäume und Berge entstehen beim Malen von selbst."));
      const sample = region ? landSample : swatch;
      kids.push(tiles(...(region ? REGION_TERRAINS.map((t) => pick(t.id, t.name, sample(t.id))) : []), pick("erase", `Radierer (${terrain(ed.doc.base).name})`, sample(ed.doc.base)), ...(region ? [] : [...floorTiles(pick), addFloor(), h("p", { class: "hint" }, "Doppeltipp in einen Raum füllt ihn ganz mit dem gewählten Boden.")])));
    }
    if (set.tool === "wall") {
      const carve = set.roomOp !== "new" && set.wallMode !== "line";
      kids.push(more("wall", [segmented("Zeichenart", [["room", "Raum"], ["circle", "Kreis"], ["line", "Linie"], ["free", "Freihand"]], set.wallMode, (v) => { set.wallMode = v; repaint(); })],
        [!carve && segmented("Höhe", HEIGHTS, set.wallLow ? "low" : "full", (v) => { set.wallLow = v === "low"; repaint(); }), snapBox(),
        !carve && set.wallMode !== "line" && h("label", { class: "pick" }, h("span", null, "Boden"), h("select", { onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; set.roomFloor = (v || null) as TerrainId | null; } }, h("option", { value: "", selected: !set.roomFloor }, "nicht füllen"), allFloors().map((t) => h("option", { value: t.id, selected: t.id === set.roomFloor }, t.name))))]));
      if (set.wallMode !== "line") kids.push(h("div", { class: carve ? "opts" : "opts spare" }, segmented<Settings["roomOp"]>("Wirkung", [["new", "Neu"], ["add", "Hinzufügen"], ["cut", "Abziehen"]], set.roomOp, (v) => { set.roomOp = v; ed.select(null); repaint(); })));
      // Wandart und Boden gibt beim Umbauen der vorhandene Raum vor
      if (carve) kids.push(h("p", { class: "hint" }, set.roomOp === "add" ? "Zieh die Fläche über den Rand eines Raums. Sie wird Teil davon, mit derselben Wand und demselben Boden. Berührt sie mehrere Räume, verbindet sie alle." : "Zieh die Fläche über einen Raum. Sie wird mit Wand und Boden herausgeschnitten. Elemente bleiben stehen."));
      else kids.push(tiles(...WALLS.map((w) => h("button", { type: "button", class: "tile", "aria-pressed": String(set.wallStyle === w.id), onclick: () => { set.wallStyle = w.id; set.wallLow = !!w.low; repaint(); } }, wallSample(w.id, set.wallStyle === w.id ? set.wallLow : !!w.low), w.name, lacking(`m-${w.id}`) && lackMark()))),
        h("p", { class: "hint spare" }, set.wallLow ? "Halbhoch: versperrt den Weg, aber nicht Blick und Licht." : WALLS.find((w) => w.id === set.wallStyle)!.see ? "Versperrt den Weg. Blick und Licht gehen hindurch." : "Versperrt Weg, Blick und Licht."));
    }
    if (set.tool === "door") kids.push(h("p", { class: "hint" }, "Wähle eine Art und tippe auf eine Wand."), tiles(...DOORS.map(([k, t]) => h("button", { type: "button", class: "tile", "aria-pressed": String(set.door === k), onclick: () => { set.door = k; repaint(); } }, doorSample(k), t, !["secret", "arch"].includes(k) && lacking(`d-${k}`) && lackMark()))));
    if (set.tool === "light") {
      kids.push(...sunBox());
      const dark = ed.doc.dark ?? 0, pct = (v: number) => `${Math.round(v * 100)} %`;
      kids.push(more("light", [
        h("label", { class: "range" }, h("span", null, "Dunkelheit"), h("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(dark), oninput: (e: Event) => { const v = Number((e.target as HTMLInputElement).value); ed.patch({ dark: v }); ((e.target as HTMLElement).nextElementSibling as HTMLElement).textContent = pct(v); } }), h("output", null, pct(dark)))], [
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: set.lightView, onchange: (e: Event) => { set.lightView = (e.target as HTMLInputElement).checked; ed.draw(); } }), h("span", null, "Vorschau zeigen")),
        h("button", { type: "button", onclick: () => { const l = missingLights(ed.doc); if (!l.length) { toast("Alle Feuer, Kerzen und Kristalle leuchten schon, oder die Karte hat keine."); return; } ed.addLights(l); toast(l.length === 1 ? "1 Licht ergänzt." : `${l.length} Lichter ergänzt.`); } }, "Feuer und Kerzen beleuchten"), glowBox()]));
      kids.push(tiles(...LIGHTS.map((l) => h("button", { type: "button", class: "tile", "aria-pressed": String(set.light === l.id), onclick: () => { set.light = l.id; ed.select(null); repaint(); } }, h("span", { class: "glow", style: `--c:${l.color}` }), l.name))),
        h("p", { class: "hint" }, "Tippe auf die Karte, um das Licht zu setzen. Am blauen Griff änderst Du die Reichweite."));
    }
    if (set.tool === "route") {
      if (set.route === "river") kids.push(h("div", { class: "opts" }, segmented("Stärke", RIVERS, String(set.river), (v) => { set.river = Number(v); repaint(); })));
      kids.push(h("div", { class: "tiles fit" }, ...ROUTES.map((r) => h("button", { type: "button", class: "tile", "aria-pressed": String(set.route === r.id), onclick: () => { set.route = r.id; repaint(); } }, waySample(r.id), r.name))),
        h("p", { class: "hint" }, set.route === "river" ? "Zeichne von der Quelle zur Mündung. Der Fluss wird dabei breiter." : ["road", "trail"].includes(set.route) ? `Enden rasten an Orten, Straßen und Pfaden ein. Über einen Fluss führt eine ${set.route === "road" ? "Brücke" : "Furt"}. Tippe sie an, um das zu ändern.` : "Zeichne den Verlauf. In der Nähe eines Ortes rastet das Ende dort ein."));
    }
    if (set.tool === "names") {
      const field = h("input", { type: "text", value: set.name, maxLength: 40, placeholder: `z. B. ${TEXTS[set.text].hint}`, "aria-label": "Name", enterKeyHint: "done", oninput: () => { set.name = field.value; }, onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter") field.blur(); } });
      kids.push(h("div", { class: "opts" }, segmented("Schriftart", Object.entries(TEXTS).map(([k, t]) => [k, t.name] as [string, string]), set.text, (v) => { set.text = v; repaint(); })),
        h("div", { class: "namer" }, field, h("button", { type: "button", class: "ico", "aria-label": "Namen würfeln", title: "Namen würfeln", onclick: () => { set.name = field.value = rollName(set.text); } }, icon("dice"))),
        h("p", { class: "hint" }, "Schreib oder würfle einen Namen und tippe dann auf die Karte. Orte beschriftest Du direkt am Ortssymbol."));
    }
    if (set.tool === "measure") {
      const n = lineLength(ed.track), g = ed.doc.region!, { trip, mph, hours } = tripOf(set.trip), go = () => { repaint(); ed.draw(); };
      kids.push(h("div", { class: "tags wrap", role: "group", "aria-label": "Reiseart" }, TRIPS.map((t) => h("button", { type: "button", "aria-pressed": String(t.id === trip.id), onclick: () => { set.trip.id = t.id; go(); } }, t.name))),
        n ? h("dl", { class: "trip" }, h("div", null, h("dt", null, "Strecke"), h("dd", null, `${num(n * g.per)} ${UNIT[g.unit]}`)), PACES.map((t, i) => h("div", null, h("dt", null, t), h("dd", null, travel(n, g, mph[i], hours))))) : h("p", { class: "hint" }, "Zeichne einen Reiseweg auf die Karte."),
        !!trip.shifts && h("div", { class: "opts" }, segmented("Fahrzeit am Tag", trip.shifts.map((x) => [String(x), `${x} Std. am Tag`] as [string, string]), String(hours), (v) => { set.trip.hours[trip.id] = Number(v); go(); })),
        !!trip.tireless && h("label", { class: "check" }, h("input", { type: "checkbox", checked: set.trip.tireless, onchange: (e: Event) => { set.trip.tireless = (e.target as HTMLInputElement).checked; go(); } }), h("span", null, "Reitpferd, das nicht ermüdet (Magie)")),
        h("p", { class: "hint" }, `${trip.note} Schwieriges Gelände ist nicht eingerechnet.`));
    }
    if (set.tool === "library") {
      const t = templates.get(set.stamp ?? "");
      kids.push(bar(lib, "Elemente suchen"), t ? templateRow(t) : false, tagRow(lib, repaint) ?? false, lib.view === "cat:Lampen" && glowBox(), tiles(...found()));
    }
    if (set.tool === "layers") {
      kids.push(h("ul", { class: "layers" }, layersOf(ed.doc).map((l) => { const s = layerState(ed.doc, l.id), put = (p: Partial<typeof s>) => { ed.sel = null; ed.patch({ layers: { ...ed.doc.layers, [l.id]: { ...s, ...p } } }); };
        return h("li", { class: s.visible ? "" : "off" }, h("span", null, h("strong", null, l.name), h("small", null, l.hint)),
          h("button", { type: "button", class: "ico", "aria-pressed": String(!s.visible), "aria-label": `${l.name} ${s.visible ? "ausblenden" : "einblenden"}`, onclick: () => put({ visible: !s.visible }) }, icon(s.visible ? "eye" : "eyeoff")),
          h("button", { type: "button", class: "ico", "aria-pressed": String(s.locked), "aria-label": `${l.name} ${s.locked ? "entsperren" : "sperren"}`, onclick: () => put({ locked: !s.locked }) }, icon(s.locked ? "lock" : "unlock"))); })));
      kids.push(h("div", { class: "field" }, h("span", null, "Übergänge zwischen Geländearten"), segmented("Übergänge", [["0", region ? "Klar" : "Kante"], ["1", "Weich"], ["2", "Sehr weich"]], String(softOf(ed.doc)), (v) => ed.patch({ soft: Number(v) })),
        region ? null : h("small", null, "Gilt für Natur wie Gras und Erde. Platten, Dielen und Wasser behalten ihre Kante.")));
      const g = ed.doc.region;
      if (g) {
        const put = (p: Partial<Region>) => ed.patch({ region: { ...ed.doc.region!, ...p } });
        kids.push(h("div", { class: "field" }, h("span", null, "Maßstab: ein Feld entspricht"), h("div", { class: "scale" }, h("input", { type: "number", min: "0.1", step: "any", inputMode: "decimal", value: String(g.per), "aria-label": "Strecke je Feld", onchange: (e: Event) => { const v = Number((e.target as HTMLInputElement).value); put({ per: v > 0 && v <= 10000 ? v : g.per }); } }), segmented("Einheit", [["km", "km"], ["mi", "Meilen"]], g.unit, (v) => put({ unit: v })))),
          h("label", { class: "check" }, h("input", { type: "checkbox", checked: g.bar, onchange: (e: Event) => put({ bar: (e.target as HTMLInputElement).checked }) }), h("span", null, "Maßstabsleiste einzeichnen")));
      }
      kids.push(h("div", { class: "field" }, h("span", null, "Stil, für alle Karten"), h("button", { type: "button", onclick: () => openLooks({ doc: ed.doc }) }, active()?.name ?? "Standard")));
      kids.push(h("div", { class: "field" }, h("span", null, "Farbstimmung dieser Karte"), h("div", { class: "styles", role: "group", "aria-label": "Farbstimmung" }, STYLES.map((x) => h("button", { type: "button", "aria-pressed": String((ed.doc.style ?? "paint") === x.id), onclick: () => ed.patch({ style: x.id }) }, x.name)))));
      if (ed.doc.grid.kind !== "none") kids.push(h("label", { class: "check" }, h("input", { type: "checkbox", checked: ed.doc.grid.show, onchange: (e: Event) => ed.patch({ grid: { ...ed.doc.grid, show: (e.target as HTMLInputElement).checked } }) }), h("span", null, "Raster anzeigen")));
      kids.push(h("div", { class: "field" }, h("span", null, "Kartengröße"), h("button", { type: "button", onclick: () => openSize(ed.doc, (d) => ed.setSize(d)) }, sizeText(ed.doc))));
      kids.push(h("div", { class: "field" }, h("span", null, "Sprache der App"), h("button", { type: "button", onclick: openLanguages }, raw(language().name))));
      kids.push(h("div", { class: "field" }, h("span", null, "Aussehen der App"), h("button", { type: "button", onclick: () => openThemes(panelView) }, themeName())));
    }
    panel.replaceChildren(...(kids.filter(Boolean) as Node[])); drawLink();
  }

  /** Tageszeit mit Feinabstimmung. Beim Ziehen zeichnet nur die Karte neu, die Regler darunter wandern mit. */
  let fine = false;
  function sunBox(): Node[] {
    const now = (): Sun => ed.doc.sun ?? { t: NEUTRAL }, rows: (() => void)[] = [], sync = () => rows.forEach((f) => f());
    const put = (s: Sun | undefined) => { ed.patch({ sun: s }); sync(); }, settle = () => ed.refresh();
    const range = (label: string, max: number, step: number, get: () => number, show: () => string, on: (v: number) => void) => {
      const i = h("input", { type: "range", min: "0", max: String(max), step: String(step), "aria-label": label, oninput: () => on(Number(i.value)), onchange: settle }), o = h("output", null);
      rows.push(() => { i.value = String(get()); o.textContent = show().split(", ").map(tr).join(", "); i.setAttribute("aria-valuetext", show()); }); return h("label", { class: "range" }, h("span", null, label), i, o);
    };
    const pct = (v: number) => `${Math.round(v * 100)} %`, l = () => lightOf(now()), own = (p: Partial<Sun>) => put({ ...now(), ...p });
    const color = h("input", { type: "color", "aria-label": "Farbe der Einfärbung", oninput: () => own({ tint: color.value, ...(l().mix ? {} : { mix: 0.3 }) }) }); rows.push(() => { color.value = l().tint; });
    const auto = h("button", { type: "button", onclick: () => { put({ t: now().t }); settle(); } }, "Wieder nach Uhrzeit"), off = h("button", { type: "button", onclick: () => { put(undefined); settle(); } }, "Tageszeit aus");
    rows.push(() => { auto.disabled = Object.keys(ed.doc.sun ?? {}).length < 2; off.disabled = !ed.doc.sun; });
    const box = h("div", { class: "opts suntime" }, range("Tageszeit", 24, 0.25, () => now().t, () => (ed.doc.sun ? `${clock(now().t)}, ${partOfDay(now().t)}` : "aus"), (t) => put({ ...now(), t })));
    const more = h("details", { class: "sun", open: fine, ontoggle: () => { fine = more.open; } }, h("summary", null, "Licht und Schatten anpassen"), h("div", { class: "fine" },
      range("Helligkeit", 1.5, 0.05, () => l().bright, () => pct(l().bright), (v) => own({ bright: Math.max(0.1, v) })), range("Sättigung", 1, 0.05, () => l().sat, () => pct(l().sat), (v) => own({ sat: v })),
      h("div", { class: "tint" }, range("Einfärbung", 1, 0.05, () => l().mix, () => pct(l().mix), (v) => own({ mix: v })), color),
      range("Schattenlänge", 6, 0.1, () => l().len, () => num(Math.round(l().len * 10) / 10), (v) => own({ len: v })), range("Schattenrichtung", 345, 15, () => ((l().dir % 360) + 360) % 360, () => compass(l().dir), (v) => own({ dir: v })),
      h("div", { class: "row" }, auto, off)));
    sync(); return [box, more];
  }

  /** Ablage, Suche und der Weg in die ganze Bibliothek. */
  function bar(f: Filter, hint: string) {
    const search = h("input", { type: "search", placeholder: hint, "aria-label": hint, value: f.query, oninput: () => { f.query = search.value; const t = panel.querySelector(".tiles")!; f.floors ? repaint() : t.replaceChildren(...found()); if (f.floors) { const n = panel.querySelector<HTMLInputElement>("input[type=search]")!; n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } });
    const set0 = f.view.startsWith("set:") && !f.query ? f.view.slice(4) : null;
    return h("div", { class: "lib" }, viewPicker(f, panelView), search, set0 && h("button", { type: "button", class: "ico", "aria-label": "Set bearbeiten", title: "Set bearbeiten", onclick: () => openSet(set0, () => { panelView(); ed.refresh(); drawActions(); }) }, icon("edit")),
      h("button", { type: "button", class: "ico accent", "aria-label": "Ganze Bibliothek", title: "Ganze Bibliothek", onclick: () => browse(f) }, icon("grid")));
  }
  const changed = () => { if (["library", "ground", "door", "wall"].includes(set.tool)) panelView(); ed.refresh(); drawActions(); };
  const browse = (f: Filter) => openLibrary({ filter: f, current: f.floors ? set.paint : set.stamp, changed, add: f.floors ? importFloor : importProps,
    sheets: (ids, label) => openSheets({ doc: ed.doc, given: { label, ids } }), looks: () => openLooks({ doc: ed.doc }),
    pic: (e) => (f.floors ? swatch(e.id as TerrainId) : picOf(e)),
    pick: (e) => { if (f.floors) { set.paint = e.id as TerrainId; panelView(); } else choose(e); } });
  const importProps = () => openImport((id) => { lib.view = `set:${id}`; lib.query = lib.tag = ""; if (set.tool === "library") panelView(); });
  const importFloor = () => openFloorImport((id) => { floor.view = "eigene"; floor.query = floor.tag = ""; set.paint = id as TerrainId; if (set.tool === "ground") panelView(); });
  const add = () => h("button", { type: "button", class: "tile add", onclick: importProps }, icon("plus"), "Importieren");
  const addFloor = () => h("button", { type: "button", class: "tile add", onclick: importFloor }, icon("plus"), "Importieren");
  const floorTiles = (pick: (id: Paint, label: string, pic: Node) => HTMLElement) => { const l = find(floor); return l.length ? l.map((e) => pick(e.id as TerrainId, e.name, swatch(e.id as TerrainId))) : [nothing(floor)]; };
  const glowBox = () => h("label", { class: "check" }, h("input", { type: "checkbox", checked: set.glow, onchange: (e: Event) => { set.glow = (e.target as HTMLInputElement).checked; } }), h("span", null, "Lampen und Feuer bringen ihr Licht mit"));
  const found = (): HTMLElement[] => { const l = find(lib); return [...(l.length ? l.map(propTile) : [nothing(lib)]), ...(lib.query || lib.view === "cat:Vorlagen" ? [] : [add()])]; };
  function choose(e: Entry) {
    set.stamp = e.id; ed.sel = null; panelView(); refresh(); ed.draw(); panel.querySelector(".tiles [aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
    toast(`Tippe auf die Karte, um „${e.name}“ zu setzen. Noch einmal darauf tippen wählt es aus.`);
  }

  const picOf = (e: { id: string }) => { const t = templates.get(e.id); return t ? templatePic(t) : preview(prop(e.id)!); };
  function preview(p: PropDef): HTMLCanvasElement {
    const c = h("canvas", { width: 144, height: 144 }), x = c.getContext("2d")!, s = sprite(p, p.w > 2 || p.h > 2 ? 80 : 160), k = 136 / Math.max(s.w, s.h, 1.1);
    x.imageSmoothingQuality = "high"; x.drawImage(s.img, 72 - (s.w * k) / 2, 72 - (s.h * k) / 2, s.w * k, s.h * k); return c;
  }

  /** Antippen wählt das Element zum Stempeln, Ziehen legt es direkt auf die Karte. */
  function propTile(p: Entry): HTMLElement {
    const b = h("button", { type: "button", class: "tile prop", "aria-pressed": String(set.stamp === p.id) }, picOf(p), isTemplate(p.id) ? raw(p.name) : p.name, lacking(p.id) && lackMark());
    let start: { x: number; y: number; id: number } | null = null, ghost: HTMLElement | null = null, dragged = false;
    const end = (drop: boolean) => { ghost?.remove(); ghost = null; ed.dragEnd(drop, p.id); start = null; };
    b.addEventListener("pointerdown", (e) => { if (e.button) return; start = { x: e.clientX, y: e.clientY, id: e.pointerId }; dragged = false;
      // Schnelle Mausbewegungen verlassen die Kachel sonst, bevor das Ziehen erkannt ist. Finger sind ohnehin gebunden.
      if (e.pointerType !== "touch") b.setPointerCapture(e.pointerId); });
    b.addEventListener("pointermove", (e) => {
      if (!start || e.pointerId !== start.id) return;
      if (!ghost) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return;
        b.setPointerCapture(e.pointerId); dragged = true; set.stamp = null; panel.querySelectorAll(".prop").forEach((q) => q.setAttribute("aria-pressed", "false"));
        ghost = h("div", { class: "ghost" }, picOf(p)); document.body.append(ghost);
      }
      // Auf Touchgeräten liegt das Element über dem Finger, sonst verdeckt er es.
      const y = e.clientY - (e.pointerType === "touch" ? 44 : 0), over = ed.dragOver(p.id, e.clientX, y);
      ghost.style.transform = `translate(${e.clientX}px, ${y}px)`; ghost.hidden = over;
    });
    b.addEventListener("pointerup", () => { if (ghost) end(true); else start = null; });
    b.addEventListener("pointercancel", () => end(false));
    b.addEventListener("click", () => {
      if (dragged) { dragged = false; return; }
      set.stamp = set.stamp === p.id ? null : p.id; ed.sel = null; panel.querySelectorAll(".prop").forEach((q) => q.setAttribute("aria-pressed", String(q === b && !!set.stamp))); if (isTemplate(p.id) || panel.querySelector(".tplrow")) repaint(); refresh(); ed.draw();
      if (set.stamp) toast(`Tippe auf die Karte, um „${p.name}“ zu setzen. Noch einmal darauf tippen wählt es aus.`);
    });
    return b;
  }

  pickTool("library");
  if (import.meta.env.DEV || new URLSearchParams(location.search).has("test")) (window as unknown as { ed: Editor }).ed = ed;
  const leave = () => { setLive(null); removeEventListener("sync-data", synced); removeEventListener("look", restyled); document.removeEventListener("visibilitychange", hide); clearTimeout(saveTimer); ed.destroy(); };
  return { leave, save, doc: () => ed.doc };
}
