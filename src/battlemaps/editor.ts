import { dec, tr } from "../shared/i18n";
import { boxOf, canDrop, circle, dropPoint, flatten, reshape, splitWall, within } from "./shape";
import { filterOf } from "./sun";
import { cellAt, snapItem, snapVertex, worldSize } from "./grid";
import { autoGlow, drawLighting, drawLightIcons, makeLight, offWall, PICK, PICK_EDGE } from "./lights";
import { prop } from "./props";
import { cachedOp, drawItem, drawScene, hits, previewOp, renderGround, wallBox, type Box } from "./render";
import { layerOf, layersOf, layerState, softOf, uid, type CrossKind, type Door, type DoorKind, type GroundOp, type Item, type LayerId, type Light, type LightKind, type MapDoc, type Paint, type Pt, type Route, type RouteKind, type TerrainId, type Wall, type WallStyle } from "./types";
import { isText, itemSize, lineLength, nearRoute, num as len, routeBox, routeLine, smooth, UNIT } from "./region";
import { drawn, floorOf, kids, merge } from "./bool";
import { bounds, contentOf, erase, extract, insert, pack, shift, type Parcel, type Shift } from "./parcel";
import { addLevel, carry, copyInto, current, goTo, levelDoc, near, oneRoom } from "./levels";
import { isTemplate, templates, type Template } from "./templates";
import { travel, tripOf, type TripChoice } from "./travel";
import { crossings, joinAt, type Crossing } from "./ways";
import { roomAt } from "./rooms";
import { doorPose, nearestOnWalls, segments, simplify } from "./walls";

export type Tool = "select" | "ground" | "wall" | "door" | "library" | "light" | "route" | "names" | "measure" | "layers";
/**
 * „items“: mehrere Teile. ids nennt die Elemente, walls die Wände, id das erste davon. zones sind umfahrene Flächen,
 * ops ist der mitgenommene Boden, sobald er einmal bewegt wurde. ground: Der Boden kommt mit.
 */
export type Selection = { type: "item" | "items" | "wall" | "door" | "light" | "route" | "cross"; id: string; ids?: string[]; walls?: string[]; zones?: Pt[][]; ops?: GroundOp[]; ground?: boolean } | null;
export type Step = "front" | "up" | "down" | "back";

export interface Settings {
  tool: Tool;
  /** Ziehen spannt einen Rahmen auf oder umkreist Elemente frei, statt die Karte zu verschieben. */
  multi: false | "band" | "lasso";
  /** Lampen bringen ihr Licht mit. */
  glow: boolean;
  paint: Paint; groundMode: "brush" | "cells" | "rect" | "circle"; brush: number;
  wallStyle: WallStyle; wallLow: boolean; wallMode: "room" | "line" | "circle" | "free";
  /** Neuer Raum, an einen vorhandenen anfügen oder aus ihm herausschneiden. */
  roomOp: "new" | "add" | "cut"; roomFloor: TerrainId | null;
  light: LightKind; lightView: boolean;
  route: RouteKind; river: number; trip: TripChoice;
  /** Schriftart und Text, die der nächste Tipp mit dem Namenswerkzeug setzt. */
  text: string; name: string;
  door: DoorKind; stamp: string | null; snap: boolean;
  /** Räume des Geschosses darunter oder darüber als Vorlage. */
  peek: "none" | "below" | "above";
}

type Movable = Item | Wall | Door | Light | Route;
type Gesture =
  | { k: "none" }
  | { k: "pan"; x: number; y: number; moved: boolean; tap: boolean }
  | { k: "pinch"; d: number; x: number; y: number }
  | { k: "op"; op: GroundOp; start: Pt; seen: Set<string> }
  | { k: "wall"; pts: Pt[]; rect: boolean; free: boolean; round?: boolean }
  | { k: "move"; start: Pt; orig: Item | Wall | Door | Light | Route; moved: boolean; tapped?: string[]; bare?: boolean }
  | { k: "band"; a: Pt; b: Pt; moved: boolean; path: Pt[] | null; hit: Selection }
  | { k: "turnway" | "sizeway"; o: Wall | Route; box: Box; start: Pt }
  | { k: "node"; base: MapDoc; i: number; fresh: boolean; moved: boolean; start: Pt }
  | { k: "trace"; pts: Pt[]; route: boolean }
  | { k: "reach"; orig: Light }
  | { k: "rotate"; orig: Item }
  | { k: "scale"; orig: Item; d0: number }
  | { k: "spin" | "grow"; list: Item[]; c: Pt; start: Pt };

const num = (n: number) => dec(Math.round(n * 10) / 10);
/** Verbindet Geschosse, auch bei eigenen Elementen. */
const UPWARD = /treppe|stiege|leiter|falltür|luke|stair|ladder|trapdoor/i;
const LODS = [32, 64, 128], CHUNK = 512;
interface Chunk { cv: HTMLCanvasElement; dirty: boolean; used: number }

export class Editor {
  doc: MapDoc;
  sel: Selection = null;
  set: Settings;
  /** Kamera: Bildschirmposition des Weltursprungs und CSS-Pixel je Feld. */
  view = { x: 0, y: 0, z: 40 };
  onUI: () => void = () => {};
  onChange: () => void = () => {};
  toast: (t: string) => void = () => {};
  /** Das gerade gesetzte Element wurde noch einmal angetippt: weiter mit dem Auswahlwerkzeug. */
  onGrab: () => void = () => {};

  /** Zuletzt gemessene Strecke. */
  track: Pt[] = [];
  onNamed: () => void = () => {};
  onPlace: (def: string) => void = () => {};

  private past: MapDoc[] = [];
  private future: MapDoc[] = [];
  private ctx: CanvasRenderingContext2D;
  private chunks = new Map<string, Chunk>();
  private frame = 0;
  private tick = 0;
  private dpr = 1;
  private size = { w: 0, h: 0 };
  private touches = new Map<number, Pt>();
  private g: Gesture = { k: "none" };
  private blocked = false;
  private tap = { n: 0, t: 0, moved: false };
  private pen = false;
  private space = false;
  private shift = false;
  private ghost: Item | null = null;
  private live: MapDoc | null = null;
  /** Räume samt Inhalt, die gerade bewegt werden, und ihr Boden an der neuen Stelle. */
  private cargo: Parcel | null = null;
  private carried: GroundOp[] = [];
  private flying: ReturnType<typeof insert> | null = null;
  private stop = new AbortController();
  private fitted = false;
  private told = false;
  private lastPlaced: string | null = null;
  /** Letzter kurzer Tipp mit dem Bodenwerkzeug, für das Füllen per Doppeltipp. */
  private dab: { t: number; x: number; y: number; op: GroundOp | null } | null = null;
  private press = { t: 0, x: 0, y: 0 };
  private table: CanvasPattern | null = null;

  constructor(public canvas: HTMLCanvasElement, doc: MapDoc, settings: Settings) {
    this.doc = doc; this.set = settings;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    const o = { signal: this.stop.signal }, np = { signal: this.stop.signal, passive: false };
    canvas.addEventListener("pointerdown", this.down, o);
    canvas.addEventListener("pointermove", this.move, o);
    canvas.addEventListener("pointerup", this.up, o);
    canvas.addEventListener("pointercancel", this.cancel, o);
    canvas.addEventListener("wheel", this.wheel, np);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault(), np);
    // Safari auf dem Mac meldet die Trackpad-Zoomgeste nur über diese Ereignisse.
    let gz = 1;
    canvas.addEventListener("gesturestart", (e) => { e.preventDefault(); gz = 1; }, np);
    canvas.addEventListener("gesturechange", (e) => {
      e.preventDefault(); if (this.touches.size) return;
      const v = e as Event & { scale: number; clientX: number; clientY: number }, r = canvas.getBoundingClientRect();
      this.zoomAt(v.clientX - r.left, v.clientY - r.top, v.scale / gz); gz = v.scale;
    }, np);
    addEventListener("theme", () => { this.table = null; this.draw(); }, o);
    addEventListener("keydown", this.key, o);
    addEventListener("keyup", (e) => { if (e.code === "Space") this.space = false; }, o);
    const ro = new ResizeObserver(() => this.resize()); ro.observe(canvas); this.stop.signal.addEventListener("abort", () => ro.disconnect());
    this.resize();
  }
  destroy() { this.stop.abort(); cancelAnimationFrame(this.frame); this.chunks.clear(); }

  /* ---------- Zustand ---------- */

  commit(next: MapDoc) {
    this.past.push(this.doc); if (this.past.length > 150) this.past.shift();
    this.future = []; this.apply(settle(this.doc, next));
  }
  /** Bilder oder Böden haben sich geändert, etwa durch den Geräte-Sync. */
  refresh() { this.chunks.clear(); this.draw(); }
  private apply(next: MapDoc) {
    const size = next.grid.cols !== this.doc.grid.cols || next.grid.rows !== this.doc.grid.rows; if (size) this.track = [];
    if (size || (next.soft ?? -1) !== (this.doc.soft ?? -1)) this.chunks.clear();
    if (next.level !== this.doc.level) { this.chunks.clear(); this.leaveLevel(); } else this.invalidate(this.doc, next);
    this.doc = { ...next, updated: Date.now() };
    if (this.sel?.type === "items") {
      const s = this.sel, ids = s.ids!.filter((id) => this.doc.items.some((i) => i.id === id)), walls = (s.walls ?? []).filter((id) => this.doc.walls.some((w) => w.id === id));
      this.sel = this.selOf(ids, walls, { zones: s.zones, ops: s.ops, ground: s.ground });
    }
    if (this.sel && !this.selected()) this.sel = null;
    this.tidyNodes();
    this.onChange(); this.onUI(); if (size) this.fit(); this.draw();
  }
  /** Änderungen, die nicht in den Verlauf gehören: Name, Sichtbarkeit, Raster. */
  patch(p: Partial<MapDoc>) { this.doc = { ...this.doc, ...p, updated: Date.now() }; if (p.soft !== undefined) this.chunks.clear(); this.onChange(); this.onUI(); this.draw(); }
  private step(from: MapDoc[], to: MapDoc[]) {
    const d = from.pop(); if (!d) return; if (this.mixed) this.sel = null; // Der Boden der Auswahl gehört zur anderen Fassung
    // Gemerkt wird der Stand mit Blick auf das Geschoss, in dem die Änderung liegt. So zeigt auch „Wiederholen“ die richtige Stelle.
    to.push(d.level && d.levels?.length === this.doc.levels?.length ? goTo(this.doc, d.level) : this.doc); this.apply(carry(d, this.doc));
  }
  /** Läuft gerade eine Geste? */
  get busy() { return this.g.k !== "none" || !!this.live; }
  /** Fassung von einem anderen Gerät übernehmen. Der alte Verlauf passt nicht mehr dazu. */
  load(d: MapDoc) { this.past = []; this.future = []; this.sel = null; this.lastPlaced = null; this.dab = null; this.doc = this.doc.level ? goTo(d, this.doc.level) : d; this.chunks.clear(); this.onUI(); this.draw(); }
  /* ---------- Geschosse ---------- */

  private leaveLevel() { this.sel = null; this.lastPlaced = null; this.dab = null; this.track = []; }
  /** Zeigt ein anderes Geschoss. Das ist keine Änderung an der Karte und steht nicht im Verlauf. */
  showLevel(id: string) {
    if (this.busy) return; const next = goTo(this.doc, id); if (next === this.doc) return;
    this.leaveLevel(); this.tidyNodes(); this.doc = next; this.chunks.clear(); this.onUI(); this.draw();
  }
  stepLevel(by: 1 | -1) { const l = near(this.doc, by); if (l) this.showLevel(l.id); }
  newLevel(above: boolean, rooms: boolean) { const r = addLevel(this.doc, above, rooms); this.leaveLevel(); this.commit(goTo(r.doc, r.id)); }
  get canCopy(): boolean { const s = this.sel; return !this.doc.region && (s?.type === "item" || s?.type === "items" || s?.type === "wall"); }
  /** Kopiert die Auswahl an dieselbe Stelle eines anderen Geschosses. bare: nur Räume. Ein einzelner Raum kommt immer leer mit. */
  copyTo(target: string, bare: boolean): string | null {
    const s = this.sel; if (!s || this.busy || !this.canCopy) return null; let body;
    if (s.type === "wall") body = oneRoom(this.doc, s.id);
    else { const p = pack(this.doc, { items: bare ? [] : this.chosen, walls: this.chosenWalls, zones: s.zones ?? [], ops: s.ops, ground: !!s.ground }); if (bare) p.lights.clear(); body = extract(this.doc, p); }
    if (!body) return null; const made = target === "above" || target === "below" ? addLevel(this.doc, target === "above", false) : { doc: this.doc, id: target }; this.commit(copyInto(made.doc, made.id, body)); return made.id;
  }
  /** Nachbargeschoss, dessen Räume durchscheinen. Gibt es in der gewählten Richtung keines, gilt die andere. */
  get peeked(): { id: string; above: boolean } | null {
    if (this.set.peek === "none" || !current(this.doc)) return null; const up = this.set.peek === "above", a = near(this.doc, up ? 1 : -1), b = a ?? near(this.doc, up ? -1 : 1); return b ? { id: b.id, above: a ? up : !up } : null;
  }
  private peekCache: { body: unknown; id: string; doc: MapDoc } | null = null;
  private drawPeek(c: CanvasRenderingContext2D, k: number) {
    const q = this.peeked; if (!q) return; const body = this.doc.levels!.find((l) => l.id === q.id)!.body; if (this.peekCache?.body !== body || this.peekCache?.id !== q.id) this.peekCache = { body, id: q.id, doc: levelDoc(this.doc, q.id) };
    const d = this.peekCache.doc, px = 1 / this.view.z, col = q.above ? "#ffc66b" : PICK, path = (w: Wall) => { c.beginPath(); w.pts.forEach((v, n) => (n ? c.lineTo(...v) : c.moveTo(...v))); if (w.closed) c.closePath(); };
    c.save(); c.lineJoin = "round"; c.lineCap = "butt";
    for (const w of d.walls) { path(w); if (w.closed && !w.in) { c.globalAlpha = 0.13; c.fillStyle = col; c.fill(); } c.globalAlpha = 0.75; c.strokeStyle = "#10141a"; c.lineWidth = 5 * px; c.stroke(); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = 2.5 * px; c.setLineDash([9 * px, 5 * px]); c.stroke(); c.setLineDash([]); }
    for (const x of d.doors) { const p = x.kind !== "secret" && doorPose(x, d.walls); if (!p) continue; c.beginPath(); c.moveTo(p.x - p.ux * p.half, p.y - p.uy * p.half); c.lineTo(p.x + p.ux * p.half, p.y + p.uy * p.half); c.strokeStyle = "#10141a"; c.lineWidth = 9 * px; c.stroke(); c.strokeStyle = col; c.lineWidth = 6 * px; c.stroke(); }
    // Treppen müssen übereinander liegen, darum scheinen sie als einziges Element durch
    for (const i of d.items) if (UPWARD.test(prop(i.def)?.name ?? "")) {
      c.globalAlpha = 0.45; drawItem(c, i, k, false); const z = itemSize(i); c.globalAlpha = 1; c.save(); c.translate(i.x, i.y); c.rotate(i.rot); c.beginPath(); c.rect((-z.w / 2) * i.s, (-z.h / 2) * i.s, z.w * i.s, z.h * i.s);
      c.setLineDash([6 * px, 4 * px]); c.strokeStyle = col; c.lineWidth = 2 * px; c.stroke(); c.restore();
    }
    c.restore();
  }

  /** Neue Kartengröße. Rückgängig machen geht wie bei jeder Änderung. */
  setSize(next: MapDoc) { this.sel = null; this.lastPlaced = null; this.commit({ ...next, name: this.doc.name }); }
  undo() { this.step(this.past, this.future); }
  redo() { this.step(this.future, this.past); }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  selected(): Item | Wall | Door | Light | Route | Crossing | undefined {
    const s = this.sel; if (!s) return;
    if (s.type === "route") return this.doc.routes?.find((i) => i.id === s.id);
    if (s.type === "cross") return this.crossings().find((i) => i.id === s.id);
    if (s.type === "light") return this.doc.lights?.find((i) => i.id === s.id);
    if (s.type === "items") return this.doc.items.find((i) => i.id === s.id) ?? this.doc.walls.find((w) => w.id === s.id);
    return s.type === "item" ? this.doc.items.find((i) => i.id === s.id) : s.type === "wall" ? this.doc.walls.find((i) => i.id === s.id) : this.doc.doors.find((i) => i.id === s.id);
  }
  /** Alle ausgewählten Elemente. */
  get chosen(): Item[] { const s = this.sel, ids = new Set(s?.type === "items" ? s.ids : s?.type === "item" ? [s.id] : []); return this.doc.items.filter((i) => ids.has(i.id)); }
  /** Alle Wände einer Mehrfachauswahl. */
  get chosenWalls(): Wall[] { const s = this.sel, ids = new Set(s?.type === "items" ? s.walls : []); return ids.size ? this.doc.walls.filter((w) => ids.has(w.id)) : []; }
  /** Gehören Wände oder Boden zur Auswahl? */
  get mixed(): boolean { const s = this.sel; return s?.type === "items" && (!!s.walls?.length || !!s.ground); }
  private selOf(ids: string[], walls: string[] = [], more: { zones?: Pt[][]; ops?: GroundOp[]; ground?: boolean } = {}): Selection {
    if (!walls.length && !(more.ground && ids.length) && ids.length < 2) return ids.length ? { type: "item", id: ids[0] } : null;
    return { type: "items", id: ids[0] ?? walls[0], ids, walls, ...more };
  }
  /** Was die Auswahl umfasst, ohne Gesperrtes. */
  private parcel(): Parcel { const s = this.sel!; return pack(this.doc, { items: this.loose, walls: this.chosenWalls.filter((w) => !w.lock), zones: s.zones ?? [], ops: s.ops, ground: !!s.ground && this.free("ground") }); }
  private moved(m: Shift): MapDoc { const r = shift(this.doc, this.cargo!, m); this.carried = r.ops; return r.doc; }
  /** Übernimmt eine Bewegung und merkt sich den Boden an der neuen Stelle. */
  private settleCargo(next: MapDoc) { if (this.sel?.type === "items" && this.sel.ground) this.sel = { ...this.sel, ops: this.carried, zones: [] }; this.cargo = null; this.carried = []; this.commit(next); }
  get canGround(): boolean { const s = this.sel; return !this.doc.region && s?.type === "items" && (!!s.walls?.length || !!s.zones?.length || !!s.ops?.length); }
  takeGround(on: boolean) { if (this.sel?.type === "items") this.select({ ...this.sel, ground: on }); }
  /** Wählt einen Raum mit allem, was darin steht. */
  room(id: string) {
    const w = this.doc.walls.find((x) => x.id === id); if (!w) return; const c = contentOf(this.doc, w);
    this.select(this.selOf([...new Set(c.items.filter((i) => !i.lock && this.free(layerOf(i))).flatMap((i) => this.mates(i.id)))], c.walls.filter((x) => !x.lock).map((x) => x.id), { ground: true }));
  }
  /** Lassen sich die gewählten Räume zu einem verbinden? */
  get canMerge(): boolean { return !this.doc.region && this.chosenWalls.filter((w) => w.closed && !w.lock && !w.in).length > 1; }
  mergeRooms() {
    const next = merge(this.doc, this.chosenWalls, !this.doc.layers.ground.locked); if (!next) { this.toast("Die Räume berühren sich nicht. Schieb sie erst aneinander."); return; }
    const left = this.chosenWalls.find((w) => next.walls.some((x) => x.id === w.id && x.pts !== w.pts)); this.sel = left ? { type: "wall", id: left.id } : null; this.commit(next);
  }
  /** Gezeichnete Fläche an Räume anfügen oder aus ihnen herausschneiden. */
  private carve(pts: Pt[]) {
    const cut = this.set.roomOp === "cut", next = drawn(this.doc, pts, cut, !this.doc.layers.ground.locked);
    if (next) this.commit(next); else this.toast(cut ? "Hier ist kein Raum, aus dem sich etwas herausschneiden ließe." : "Zieh die Fläche so, dass sie über den Rand eines Raums hinausragt oder ihn berührt.");
  }
  /** Liegt p im Rahmen einer Auswahl mit Räumen? Dort lässt sie sich überall anfassen. */
  private holds(p: Pt): boolean { if (!this.mixed || this.locked) return false; const b = this.frameBox(); return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; }
  private frameBox(): Box { return bounds({ items: this.loose, walls: this.chosenWalls.filter((w) => !w.lock) }); }
  /** Ein Element einer Gruppe steht immer für die ganze Gruppe. */
  private mates(id: string): string[] { const g = this.doc.items.find((i) => i.id === id)?.g; return g ? this.doc.items.filter((i) => i.g === g && this.free(layerOf(i))).map((i) => i.id) : [id]; }
  /** Was von der Auswahl beweglich ist. */
  private get loose(): Item[] { return this.chosen.filter((i) => !i.lock); }
  get locked(): boolean { const s = this.sel; if (!s) return false; if (s.type === "item" || s.type === "items") return this.chosen.length + this.chosenWalls.length > 0 && !this.loose.length && this.chosenWalls.every((w) => w.lock); return (s.type === "wall" || s.type === "route") && !!(this.selected() as Wall | Route | undefined)?.lock; }
  setLock(on: boolean) {
    const s = this.sel; if (!s) return; const ids = new Set([...(s.ids ?? [s.id]), ...(s.walls ?? [])]), put = <T extends { id: string; lock?: boolean }>(l: T[]) => l.map((o) => { if (!ids.has(o.id) || !!o.lock === on) return o; const { lock: _, ...rest } = o; return (on ? { ...rest, lock: true } : rest) as T; });
    if (on) this.nodes = false; this.commit(s.type === "wall" ? { ...this.doc, walls: put(this.doc.walls) } : s.type === "route" ? { ...this.doc, routes: put(this.doc.routes ?? []) } : { ...this.doc, items: put(this.doc.items), ...(s.walls?.length ? { walls: put(this.doc.walls) } : {}) });
  }

  /* ---------- Punkte von Wänden und Wegen ---------- */

  /** Punkte der gewählten Wand oder des gewählten Wegs sind einzeln beweglich. */
  nodes = false;
  /** Zuletzt angefasster Punkt. */
  node: number | null = null;
  private nodesOf = "";
  private tidyNodes() { const s = this.sel; if (!s || (s.type !== "wall" && s.type !== "route") || s.id !== this.nodesOf) { this.nodes = false; this.node = null; } else if (this.node !== null && this.node >= (this.selected() as Wall).pts.length) this.node = null; }
  editNodes(on: boolean) { if (on && this.locked) { this.toast("Gesperrt. Hebe zuerst die Sperre auf."); return; } this.nodesOf = this.sel?.id ?? ""; this.nodes = on; this.node = null; this.onUI(); this.draw(); }
  get canDropNode() { const o = this.selected() as Wall | undefined; return this.nodes && this.node !== null && !!o && canDrop(o); }
  dropNode() {
    const o = this.selected() as Wall | Route | undefined, i = this.node; if (!o || i === null || !this.canDropNode) return; this.node = null;
    if ("style" in o) this.commit(dropPoint(this.doc, o, i)); else this.updateRoute(o.id, { pts: o.pts.filter((_, k) => k !== i) });
  }
  private bent(d: MapDoc, o: Wall | Route, pts: Pt[]): MapDoc { return "style" in o ? reshape(d, o.id, pts) : { ...d, routes: d.routes?.map((r) => (r.id === o.id ? { ...r, pts } : r)) }; }
  private mids(o: Wall | Route): { p: Pt; seg: number }[] { const l = o.pts, n = "style" in o && o.closed ? l.length : l.length - 1; return Array.from({ length: n }, (_, i) => ({ seg: i, a: l[i], b: l[(i + 1) % l.length] })).filter(({ a, b }) => Math.hypot(a[0] - b[0], a[1] - b[1]) * this.view.z > 52).map(({ a, b, seg }) => ({ seg, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] })); }
  private startNode(p: Pt): boolean {
    const o = this.selected() as Wall | Route, z = this.view.z, near = (q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1]) * z;
    const best = o.pts.map((q, i) => ({ i, d: near(q) })).sort((a, b) => a.d - b.d)[0], mid = this.mids(o).map((m) => ({ ...m, d: near(m.p) })).sort((a, b) => a.d - b.d)[0];
    if (best.d < 22 && !(mid && mid.d < best.d)) { this.g = { k: "node", base: this.doc, i: best.i, fresh: false, moved: false, start: p }; this.node = best.i; this.onUI(); return true; }
    if (mid && mid.d < 18) { const base = "style" in o ? splitWall(this.doc, o, mid.seg) : this.bent(this.doc, o, [...o.pts.slice(0, mid.seg + 1), mid.p, ...o.pts.slice(mid.seg + 1)]); this.g = { k: "node", base, i: mid.seg + 1, fresh: true, moved: false, start: p }; this.node = mid.seg + 1; return true; }
    return false;
  }
  private dragNode(g: { base: MapDoc; i: number }, p: Pt): MapDoc {
    const s = this.sel!, o = (s.type === "wall" ? g.base.walls : g.base.routes ?? []).find((x) => x.id === s.id)!, end = g.i === 0 || g.i === o.pts.length - 1;
    const q = "style" in o ? this.vertex(p, o.id) : end ? this.anchor(p, true, o.id) : p; return this.bent(g.base, o, o.pts.map((v, i) => (i === g.i ? q : v)));
  }

  group() {
    const l = this.chosen; if (l.length < 2) return; const g = uid(), ids = new Set(l.map((i) => i.id));
    this.commit({ ...this.doc, items: this.doc.items.map((i) => (ids.has(i.id) ? { ...i, g } : i)) });
  }
  ungroup() { const ids = new Set(this.chosen.map((i) => i.id)); this.commit({ ...this.doc, items: this.doc.items.map((i) => { if (!ids.has(i.id) || !i.g) return i; const { g: _, ...rest } = i; return rest; }) }); }
  /** Dreht die Auswahl um ihre gemeinsame Mitte. */
  turn(a = Math.PI / 4) {
    if (this.mixed && !this.locked) { const b = this.frameBox(); this.cargo = this.parcel(); this.settleCargo(this.moved({ a, c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] })); return; }
    const l = this.loose; if (!l.length) { if (this.locked) this.toast("Gesperrt. Hebe zuerst die Sperre auf."); return; }
    this.commit(l.length === 1 ? { ...this.doc, items: this.doc.items.map((i) => (i === l[0] ? { ...i, rot: i.rot + a } : i)) } : this.shaped(l, this.middle(l), a, 1));
  }
  private middle(l: Item[]): Pt { const b = this.around(l); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
  /** Mehrere Elemente gemeinsam um einen Punkt gedreht und vergrößert. */
  private shaped(l: Item[], [cx, cy]: Pt, a: number, f: number): MapDoc {
    const c = Math.cos(a) * f, s = Math.sin(a) * f, by = new Map(l.map((i) => [i.id, i]));
    return { ...this.doc, items: this.doc.items.map((q) => { const i = by.get(q.id); return i ? { ...i, x: cx + (i.x - cx) * c - (i.y - cy) * s, y: cy + (i.x - cx) * s + (i.y - cy) * c, rot: i.rot + a, s: i.s * f } : q; }) };
  }
  /** Gruppe, deren Teile gerade einzeln bearbeitet werden. */
  get inner(): string | null { return this.within && this.sel?.type === "item" && this.chosen[0]?.g === this.within ? this.within : null; }
  private within: string | null = null;
  private knock: { t: number; x: number; y: number; g: string } | null = null;
  /** Zurück zur ganzen Gruppe. */
  leave() { const i = this.chosen[0]; this.within = null; if (i) this.select(this.selOf(this.mates(i.id))); }
  private around(l: Item[]): Box { const b = l.map(itemBox); return [Math.min(...b.map((q) => q[0])), Math.min(...b.map((q) => q[1])), Math.max(...b.map((q) => q[2])), Math.max(...b.map((q) => q[3]))]; }
  select(s: Selection) { this.sel = s; this.tidyNodes(); this.onUI(); this.draw(); }
  updateItem(id: string, p: Partial<Item>) { this.commit({ ...this.doc, items: this.doc.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }); }
  updateDoor(id: string, p: Partial<Door>) { this.commit({ ...this.doc, doors: this.doc.doors.map((i) => (i.id === id ? { ...i, ...p } : i)) }); }
  updateWall(id: string, p: Partial<Wall>) { this.commit({ ...this.doc, walls: this.doc.walls.map((i) => (i.id === id ? { ...i, ...p } : i)) }); }
  updateLight(id: string, p: Partial<Light>) { this.commit({ ...this.doc, lights: this.doc.lights?.map((i) => (i.id === id ? { ...i, ...p } : i)) }); }
  /** Brücken und Furten, solange Fluss und Straße zu sehen sind. */
  private crossings(): Crossing[] { const d = this.doc; return d.routes && layerState(d, "ground").visible && layerState(d, "routes").visible ? crossings(d.routes) : []; }
  setCrossing(o: Crossing, k: CrossKind) { this.updateRoute(o.road, { over: { ...this.doc.routes?.find((r) => r.id === o.road)?.over, [o.key]: k } }); }
  updateRoute(id: string, p: Partial<Route>) { this.commit({ ...this.doc, routes: this.doc.routes?.map((i) => (i.id === id ? { ...i, ...p } : i)) }); }
  addLights(l: Light[]) { this.commit({ ...this.doc, lights: [...(this.doc.lights ?? []), ...l] }); }
  remove() {
    const s = this.sel; if (!s) return; if (this.locked) { this.toast("Gesperrt. Hebe zuerst die Sperre auf."); return; }
    if (s.type === "cross") { const o = this.selected() as Crossing | undefined; this.sel = null; if (o) this.setCrossing(o, "none"); return; }
    if (this.mixed) { const next = erase(this.doc, this.parcel()); this.sel = null; this.commit(next); return; }
    this.sel = null; const d = this.doc;
    if (s.type === "item" || s.type === "items") { const ids = new Set(s.ids ?? [s.id]); this.commit({ ...d, items: d.items.filter((i) => !ids.has(i.id) || i.lock) }); }
    else if (s.type === "light") this.commit({ ...d, lights: d.lights?.filter((i) => i.id !== s.id) });
    else if (s.type === "route") this.commit({ ...d, routes: d.routes?.filter((i) => i.id !== s.id) });
    else if (s.type === "door") this.commit({ ...d, doors: d.doors.filter((i) => i.id !== s.id) });
    else {
      // Mit einem Raum gehen seine Aussparungen. Wer nur die Aussparung löscht, schließt auch das Loch im Boden.
      const w = d.walls.find((i) => i.id === s.id)!, ids = new Set([w.id, ...kids(d, w).map((k) => k.id)]), fill = !!w.in && !d.layers.ground.locked, mine = (h: Pt[]) => h.length === w.pts.length && h.every((p, i) => Math.hypot(p[0] - w.pts[i][0], p[1] - w.pts[i][1]) < 1e-3);
      this.commit({ ...d, walls: d.walls.filter((i) => !ids.has(i.id)), doors: d.doors.filter((x) => !ids.has(x.wall)), ...(fill ? { ground: d.ground.map((o) => { if (o.k !== "poly" || !o.holes?.some(mine)) return o; const { holes, ...rest } = o, left = holes!.filter((h) => !mine(h)); return left.length ? { ...rest, holes: left } : rest; }) } : {}) });
    }
  }
  duplicate() {
    const i = this.selected();
    if (this.sel?.type === "light" && i) { const { item: _, ...o } = i as Light, n: Light = { ...o, id: uid(), x: o.x + 1 }; this.sel = { type: "light", id: n.id }; this.addLights([n]); return; }
    if (this.mixed) {
      const s = this.sel!, p = pack(this.doc, { items: this.chosen, walls: this.chosenWalls, zones: s.zones ?? [], ops: s.ops, ground: !!s.ground && this.free("ground") }), r = insert(this.doc, extract(this.doc, p), [1, 1]);
      this.sel = this.selOf(r.items, r.walls, { ops: r.ops, ground: s.ground }); this.commit(r.doc); return;
    }
    const l = this.chosen; if (!l.length) return;
    // Gruppen bleiben im Duplikat Gruppen, aber eigene
    const gs = new Map<string, string>(), pairs = l.map((o): [Item, Item] => { const n = { ...o, id: uid(), x: o.x + 1 }; delete n.lock; if (o.g) { if (!gs.has(o.g)) gs.set(o.g, this.inner === o.g ? o.g : uid()); n.g = gs.get(o.g); } return [o, n]; });
    const lights = (this.doc.lights ?? []).flatMap((q) => { const p = q.item && pairs.find(([o]) => o.id === q.item); return p ? [{ ...q, id: uid(), item: p[1].id, x: q.x + 1 }] : []; });
    this.sel = this.selOf(pairs.map((p) => p[1].id));
    this.commit({ ...this.doc, items: [...this.doc.items, ...pairs.map((p) => p[1])], ...(lights.length ? { lights: [...(this.doc.lights ?? []), ...lights] } : {}) });
  }
  /** Stapelreihenfolge. Ein Schritt springt über das nächste Element derselben Ebene, das die Auswahl wirklich berührt. */
  order(to: Step) {
    const l = this.chosen; if (!l.length) return; const next = restack(this.doc.items, new Set(l.map((i) => i.id)), to);
    if (next) this.commit({ ...this.doc, items: next }); else this.toast(to === "up" || to === "front" ? "Liegt schon ganz vorn." : "Liegt schon ganz hinten.");
  }
  usable(l: LayerId): boolean {
    const s = layerState(this.doc, l), name = layersOf(this.doc).find((x) => x.id === l)?.name ?? "Bewegliche Objekte";
    if (s.locked) { this.toast(`Die Ebene „${name}“ ist gesperrt.`); return false; }
    if (!s.visible) { this.toast(`Die Ebene „${name}“ ist ausgeblendet.`); return false; }
    return true;
  }

  /* ---------- Vorlagen ---------- */

  /** Die Auswahl als Vorlage. Sie beginnt auf einer Rasterecke, damit Wände auch auf anderen Karten einrasten. */
  template(name: string): Template | null {
    if (this.sel?.type !== "items") return null;
    const s = this.sel, p = pack(this.doc, { items: this.chosen, walls: this.chosenWalls, zones: s.zones ?? [], ops: s.ops, ground: !!s.ground }), body = extract(this.doc, p), b = bounds(body);
    const { doc: _, ...rest } = { doc: 0, ...body }, moved = insert({ ...this.doc, items: [], walls: [], doors: [], lights: [], ground: [] }, rest, [-Math.floor(b[0] + 1e-6), -Math.floor(b[1] + 1e-6)]).doc;
    const g = uid(), alone = !body.walls.length && !body.ground.length; // Reine Elemente kommen als Gruppe auf die Karte
    return { id: `v-${uid()}`, name, at: Date.now(), ...(this.doc.region ? { region: true } : {}), items: alone ? moved.items.map((i) => ({ ...i, g })) : moved.items, walls: moved.walls, doors: moved.doors, lights: moved.lights ?? [], ground: moved.ground };
  }
  /** Die Vorlage mit ihrer Mitte an p, passend zum Raster. */
  private put(t: Template, p: Pt) {
    const b = bounds(t), raw: Pt = [p[0] - (b[0] + b[2]) / 2, p[1] - (b[1] + b[3]) / 2], kind = this.doc.grid.kind; let by = raw;
    if (this.set.snap && kind === "square") by = [Math.round(raw[0]), Math.round(raw[1])];
    else if (this.set.snap && kind !== "none") { const a: Pt = t.walls[0]?.pts[0] ?? [t.items[0].x, t.items[0].y], to: Pt = [a[0] + raw[0], a[1] + raw[1]], q = t.walls.length ? snapVertex(kind, to, true) : snapItem(kind, to, 1, 1, true); by = [q[0] - a[0], q[1] - a[1]]; }
    return insert(this.doc, t, by);
  }
  private land(r: ReturnType<typeof insert>, id: string) {
    const need = new Set<LayerId>([...(r.walls.length ? ["static" as const] : []), ...(r.ops.length ? ["ground" as const] : []), ...r.doc.items.filter((i) => r.items.includes(i.id)).map(layerOf)]);
    for (const l of need) if (!this.usable(l)) return;
    this.lastPlaced = null; this.fresh = true; this.sel = this.selOf(r.items, r.walls, { ops: r.ops, ground: r.ops.length > 0 }); this.commit(r.doc); this.onPlace(id);
  }
  /** Die Auswahl stammt von der gerade gesetzten Vorlage. */
  private fresh = false;

  /* ---------- Bibliothek: Ziehen und Stempeln ---------- */

  private makeItem(def: string, p: Pt): Item {
    const d = prop(def)!; const [x, y] = snapItem(this.doc.grid.kind, p, d.w, d.h, this.set.snap);
    return { id: uid(), def, layer: d.layer, x, y, s: 1, rot: 0, flip: false };
  }
  private inside(p: Pt) { const { w, h } = worldSize(this.doc.grid); return p[0] >= 0 && p[1] >= 0 && p[0] <= w && p[1] <= h; }
  dragOver(def: string, clientX: number, clientY: number): boolean {
    const p = this.toWorld(clientX, clientY), over = document.elementFromPoint(clientX, clientY) === this.canvas && this.inside(p);
    if (isTemplate(def)) { const t = templates.get(def); this.flying = over && t ? this.put(t, p) : null; this.live = this.flying?.doc ?? null; this.carried = this.flying?.ops ?? []; this.draw(); return over; }
    this.ghost = over ? this.makeItem(def, p) : null; this.draw(); return over;
  }
  dragEnd(drop: boolean, def = "") {
    const f = this.flying; if (f) { this.flying = this.live = null; this.carried = []; if (drop) this.land(f, def); this.draw(); return; }
    const g = this.ghost; this.ghost = null; if (drop && g) this.place(g); this.draw(); }
  /** Liegt die Auswahl im unteren Teil des Ausschnitts? Dann weicht die Leiste nach oben aus. */
  get low(): boolean {
    const s = this.sel, o = this.selected(); if (!s || !o) return false;
    const y = s.type === "items" ? bounds({ items: this.chosen, walls: this.chosenWalls })[3] : s.type === "item" ? this.around(this.chosen)[3] : s.type === "wall" || s.type === "route" ? boxOf((o as Wall).pts)[3] : s.type === "door" ? doorPose(o as Door, this.doc.walls)?.y ?? 0 : (o as Light).y;
    return y * this.view.z + this.view.y > this.size.h - 130;
  }
  /** Setzt ein Element in die Mitte des sichtbaren Ausschnitts. */
  placeCentre(def: string, at?: Pt) {
    const g = this.doc.grid, p = at ?? [(this.size.w / 2 - this.view.x) / this.view.z, (this.size.h / 2 - this.view.y) / this.view.z], q: Pt = [Math.max(0, Math.min(g.cols, p[0])), Math.max(0, Math.min(g.rows, p[1]))];
    this.place({ ...this.makeItem(def, q), x: q[0], y: q[1] });
  }
  place(i: Item) {
    if (!this.usable(layerOf(i))) return; this.lastPlaced = i.id; this.fresh = false; this.sel = { type: "item", id: i.id };
    const k = this.set.glow && !this.doc.region ? autoGlow(prop(i.def)) : null, l = k && { ...makeLight(k, offWall(this.doc.walls, [i.x, i.y])), item: i.id };
    this.commit({ ...this.doc, items: [...this.doc.items, i], ...(l ? { lights: [...(this.doc.lights ?? []), l] } : {}) }); this.onPlace(i.def);
  }

  /* ---------- Kamera ---------- */

  toWorld(cx: number, cy: number): Pt { const r = this.canvas.getBoundingClientRect(); return [(cx - r.left - this.view.x) / this.view.z, (cy - r.top - this.view.y) / this.view.z]; }
  private resize() {
    const r = this.canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    const old = this.size; this.dpr = Math.min(3, devicePixelRatio || 1); this.size = { w: r.width, h: r.height };
    this.canvas.width = Math.round(r.width * this.dpr); this.canvas.height = Math.round(r.height * this.dpr);
    if (!this.fitted) { this.fit(); this.fitted = true; }
    else { this.view.x += (r.width - old.w) / 2; this.view.y += (r.height - old.h) / 2; }
    this.paint();
  }
  fit() {
    const { w, h } = worldSize(this.doc.grid), pad = Math.min(28, this.size.w * 0.04);
    const z = Math.min((this.size.w - pad * 2) / w, (this.size.h - pad * 2) / h);
    this.view = { z, x: (this.size.w - w * z) / 2, y: (this.size.h - h * z) / 2 }; this.draw();
  }
  zoomAt(x: number, y: number, f: number) {
    const z = Math.max(6, Math.min(260, this.view.z * f)), k = z / this.view.z;
    this.view.x = x - (x - this.view.x) * k; this.view.y = y - (y - this.view.y) * k; this.view.z = z; this.clampView(); this.draw();
  }
  private pan(dx: number, dy: number) { this.view.x += dx; this.view.y += dy; this.clampView(); this.draw(); }
  /** Die Karte darf den Bildschirm nie ganz verlassen. */
  private clampView() {
    const { w, h } = worldSize(this.doc.grid), v = this.view, m = 70;
    v.x = Math.max(m - w * v.z, Math.min(this.size.w - m, v.x)); v.y = Math.max(m - h * v.z, Math.min(this.size.h - m, v.y));
  }
  private wheel = (e: WheelEvent) => {
    e.preventDefault(); const r = this.canvas.getBoundingClientRect(), u = e.deltaMode === 1 ? 20 : 1;
    if (e.ctrlKey || e.metaKey) this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * u * 0.01));
    else this.pan(-e.deltaX * u, -e.deltaY * u);
  };

  /* ---------- Zeiger ---------- */

  private handles(): { rot: Pt; scale: Pt } | null {
    if (this.sel?.type === "items") {
      if (this.locked) return null; const b = this.frameBox(), px = 1 / this.view.z, hw = (b[2] - b[0]) / 2, hh = (b[3] - b[1]) / 2;
      return { rot: [b[0] + hw, b[1] - 37 * px], scale: [b[2] + this.gap(hw), b[3] + this.gap(hh)] };
    }
    if (this.sel?.type === "wall" || this.sel?.type === "route") {
      const o = this.selected() as Wall | Route | undefined; if (!o || o.lock || this.nodes || ["wall", "ground", "route", "measure", "light"].includes(this.set.tool)) return null;
      const b = boxOf(o.pts), px = 1 / this.view.z, hw = (b[2] - b[0]) / 2, hh = (b[3] - b[1]) / 2; return { rot: [b[0] + hw, b[1] - 42 * px], scale: [b[2] + this.gap(hw), b[3] + this.gap(hh)] };
    }
    const i = this.selected() as Item | undefined, d = i && !i.lock && this.sel?.type === "item" ? prop(i.def) : null;
    if (!i || !d) return null;
    const z = itemSize(i), hw = (z.w / 2) * i.s, hh = (z.h / 2) * i.s, off = 30 / this.view.z, c = Math.cos(i.rot), s = Math.sin(i.rot);
    const at = (x: number, y: number): Pt => [i.x + x * c - y * s, i.y + x * s + y * c];
    return { rot: at(0, -hh - off), scale: at(hw + this.gap(hw), hh + this.gap(hh)) };
  }
  /** Abstand des Größengriffs. Bei winzigen Elementen rückt er weiter weg, sonst träfe ein Tipp auf das Element ihn. */
  private gap(half: number) { return Math.max(8, 26 - half * this.view.z) / this.view.z; }
  private free(l: LayerId) { const s = layerState(this.doc, l); return s.visible && !s.locked; }
  private over(id: string, p: Pt, tol = 14 / this.view.z): boolean {
    const i = this.doc.items.find((x) => x.id === id), d = i && prop(i.def) && itemSize(i); if (!i || !d) return false;
    const dx = p[0] - i.x, dy = p[1] - i.y, c = Math.cos(-i.rot), s = Math.sin(-i.rot);
    return Math.abs(dx * c - dy * s) <= Math.max((d.w / 2) * i.s, tol) && Math.abs(dx * s + dy * c) <= Math.max((d.h / 2) * i.s, tol);
  }
  private pick(p: Pt): Selection {
    const tol = 14 / this.view.z;
    const items = (l: LayerId) => {
      if (!this.free(l)) return null;
      // Erst der genaue Treffer. Nur wenn nichts darunterliegt, zählt das nächste kleine Element daneben.
      const mine = this.doc.items.filter((i) => layerOf(i) === l), far = (i: Item) => Math.hypot(i.x - p[0], i.y - p[1]);
      const hit = mine.filter((i) => this.over(i.id, p, 0)).pop() ?? mine.filter((i) => this.over(i.id, p)).sort((a, b) => far(a) - far(b))[0];
      return hit ? { type: "item" as const, id: hit.id } : null;
    };
    const top = items("creatures") ?? items("labels") ?? items("objects"); if (top) return top;
    if (this.free("static")) {
      for (const d of this.doc.doors) { const q = doorPose(d, this.doc.walls); if (q && Math.hypot(q.x - p[0], q.y - p[1]) < Math.max(q.half, tol)) return { type: "door", id: d.id }; }
      const it = items("static"); if (it) return it;
      const n = nearestOnWalls(this.doc.walls, p); if (n && n.dist < Math.max(0.2, tol)) return { type: "wall", id: n.wall.id };
    }
    if (this.free("routes")) {
      const o = this.crossings().map((o) => ({ o, d: Math.hypot(o.x - p[0], o.y - p[1]) })).sort((a, b) => a.d - b.d)[0]; if (o && o.d < Math.max(0.24, Math.min(0.4, tol * 0.8))) return { type: "cross", id: o.o.id };
      const near = (this.doc.routes ?? []).filter((r) => r.kind !== "river").map((r) => ({ r, d: nearRoute(r, p) })).sort((a, b) => a.d - b.d)[0]; if (near && near.d < Math.max(0.15, tol)) return { type: "route", id: near.r.id };
    }
    if (this.free("ground")) { const near = (this.doc.routes ?? []).filter((r) => r.kind === "river").map((r) => ({ r, d: nearRoute(r, p) })).sort((a, b) => a.d - b.d)[0]; if (near && near.d < Math.max(0.15, tol)) return { type: "route", id: near.r.id }; }
    return null;
  }

  private down = (e: PointerEvent) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.canvas.setPointerCapture(e.pointerId);
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.pointerType === "pen") this.pen = true;
    if (e.pointerType === "touch") {
      if (!this.touches.size) this.tap = { n: 0, t: performance.now(), moved: false };
      this.touches.set(e.pointerId, [x, y]); this.tap.n = Math.max(this.tap.n, this.touches.size);
      if (this.touches.size >= 2) { this.live = this.cargo = null; this.carried = []; this.g = { k: "pinch", ...this.pinch() }; this.blocked = true; this.draw(); return; }
    }
    if (this.blocked) return; this.shift = e.shiftKey;
    const p = this.toWorld(e.clientX, e.clientY), t = this.set.tool;
    const panning = e.button === 1 || e.button === 2 || this.space;
    // Sobald ein Stift benutzt wurde, zeichnet nur noch der Stift und der Finger verschiebt.
    const finger = this.pen && e.pointerType === "touch" && ["ground", "wall", "route", "measure"].includes(t);
    if (panning || finger) { this.g = { k: "pan", x, y, moved: false, tap: false }; return; }
    this.press = { t: performance.now(), x, y };
    if (t === "ground") { if (this.usable("ground")) this.startPaint(p); }
    else if (t === "wall") { if (this.usable("static")) this.startWall(p); }
    else if (t === "route") { if (this.usable(this.set.route === "river" ? "ground" : "routes")) { this.sel = null; this.g = { k: "trace", pts: [this.anchor(p, true)], route: true }; this.onUI(); } }
    else if (t === "measure") { this.track = []; this.g = { k: "trace", pts: [this.anchor(p)], route: false }; }
    else this.startSelect(p, x, y);
    this.draw();
  };

  /** Wege beginnen und enden genau an Orten, wenn sie dicht daneben liegen. */
  private anchor(p: Pt, route = false, mine?: string): Pt {
    const tol = Math.max(0.45, 18 / this.view.z), hit = this.doc.items.filter((i) => prop(i.def)?.cat === "Orte").map((i) => ({ i, d: Math.hypot(i.x - p[0], i.y - p[1]) })).sort((a, b) => a.d - b.d)[0];
    if (hit && hit.d < tol) return [hit.i.x, hit.i.y];
    // Straßen und Pfade schließen aneinander an, so entsteht eine Kreuzung ohne Lücke
    return (route && ["road", "trail"].includes(mine ? this.doc.routes!.find((r) => r.id === mine)!.kind : this.set.route) && joinAt(p, (this.doc.routes ?? []).filter((r) => r.id !== mine), Math.max(0.25, 14 / this.view.z))) || p;
  }
  private startPaint(p: Pt) {
    const { paint: t, groundMode: m, brush: w } = this.set;
    if (m === "cells" || (m === "rect" && this.doc.grid.kind.startsWith("hex"))) { const c = this.cell(p); this.g = { k: "op", op: { k: "cells", t, cells: c ? [c] : [] }, start: p, seen: new Set(c ? [c.join()] : []) }; }
    else if (m === "circle") { const c = this.set.snap ? snapVertex(this.doc.grid.kind, p, true) : p; this.g = { k: "op", op: { k: "poly", t, pts: circle(c, 0.01) }, start: c, seen: new Set() }; }
    else if (m === "rect") this.g = { k: "op", op: { k: "poly", t, pts: this.rect(p, p, true) }, start: p, seen: new Set() };
    else this.g = { k: "op", op: { k: "stroke", t, w, pts: [p] }, start: p, seen: new Set() };
  }
  private cell(p: Pt): Pt | null { const g = this.doc.grid, c = cellAt(g.kind, ...p); return c[0] >= 0 && c[1] >= 0 && c[0] < g.cols && c[1] < g.rows ? c : null; }
  private rect(a: Pt, b: Pt, cells: boolean): Pt[] {
    let x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
    if (this.set.snap && this.doc.grid.kind === "square") {
      // Böden füllen ganze Felder, Wände rasten auf den nächsten Linien ein
      const lo = cells ? Math.floor : Math.round, hi = cells ? Math.ceil : Math.round;
      [x0, y0, x1, y1] = [lo(x0), lo(y0), hi(x1), hi(y1)];
    }
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  }
  private startWall(p: Pt) {
    const m = this.set.wallMode;
    if (m === "room") this.g = { k: "wall", pts: this.rect(p, p, false), rect: true, free: false };
    else if (m === "circle") { const c = this.vertex(p); this.g = { k: "wall", pts: circle(c, 0.01), rect: false, free: false, round: true }; this.wallStart = c; return; }
    else if (m === "free") this.g = { k: "wall", pts: [p], rect: false, free: true };
    else { const s = this.vertex(p); this.g = { k: "wall", pts: [s, s], rect: false, free: false }; }
    this.wallStart = p;
  }
  private wallStart: Pt = [0, 0];
  /** Kreis um c durch p, eingerastet auf halbe Felder. */
  private ring(c: Pt, p: Pt): Pt[] { const r = Math.hypot(p[0] - c[0], p[1] - c[1]); return circle(c, Math.max(0.01, this.set.snap ? Math.round(r * 2) / 2 : r)); }
  /** Enden vorhandener Wände ziehen stärker an als das Raster, damit Züge sich schließen lassen. */
  private vertex(p: Pt, mine?: string): Pt {
    const tol = Math.min(0.45, 16 / this.view.z);
    for (const w of this.doc.walls) if (!w.closed && w.id !== mine) for (const q of [w.pts[0], w.pts[w.pts.length - 1]]) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < tol) return q;
    return snapVertex(this.doc.grid.kind, p, this.set.snap);
  }
  private startSelect(p: Pt, x: number, y: number) {
    if (this.set.tool === "light") { this.startLight(p, x, y); return; }
    const h = this.handles(), reach = 22 / this.view.z, near = (q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1]) < reach;
    const cur = this.selected(), many = this.sel?.type === "items";
    if (this.nodes && this.set.tool === "select" && this.startNode(p)) return;
    if (h && cur && !many && ("style" in cur || (this.sel?.type === "route"))) {
      const o = cur as Wall | Route, b = boxOf(o.pts); if (near(h.rot) || near(h.scale)) { this.g = { k: near(h.rot) ? "turnway" : "sizeway", o, box: b, start: p }; return; }
    } else if (h && cur) {
      const list = many ? this.loose : null, i = cur as Item, fb = many ? this.frameBox() : null, c: Pt = fb ? [(fb[0] + fb[2]) / 2, (fb[1] + fb[3]) / 2] : [i.x, i.y], mid = Math.hypot(p[0] - c[0], p[1] - c[1]); if (Math.min(Math.hypot(h.rot[0] - p[0], h.rot[1] - p[1]), Math.hypot(h.scale[0] - p[0], h.scale[1] - p[1])) < mid) {
      if (list && (near(h.rot) || near(h.scale))) { this.cargo = this.mixed ? this.parcel() : null; this.g = { k: near(h.rot) ? "spin" : "grow", list, c, start: p }; return; }
      if (near(h.rot)) { this.g = { k: "rotate", orig: i }; return; }
      if (near(h.scale)) { this.g = { k: "scale", orig: i, d0: mid }; return; }
      }
    }
    const stamping = (this.set.tool === "library" && this.set.stamp) || this.set.tool === "door" || (this.set.tool === "names" && !!this.set.name.trim());
    // Beim Stempeln greift ein Tipp nur das zuletzt gesetzte Element. Alles andere bleibt Ablagefläche,
    // sonst ließe sich kein Krug auf einen Tisch stellen.
    const fresh = this.set.tool === "library" && this.lastPlaced && this.doc.items.some((i) => i.id === this.lastPlaced && this.free(layerOf(i))) && this.over(this.lastPlaced, p);
    if (fresh) {
      this.sel = { type: "item", id: this.lastPlaced! }; this.g = { k: "move", start: p, orig: this.selected() as Movable, moved: false };
      this.set.stamp = null; this.lastPlaced = null; this.onGrab(); return;
    }
    if (this.set.tool === "library" && this.fresh && many && this.sel!.ids!.length + this.sel!.walls!.length && this.inFrame(p)) {
      this.fresh = false; this.set.stamp = null; this.grip(p); this.onGrab(); return;
    }
    const s = stamping ? null : this.pick(p);
    if (this.set.tool === "select" && (this.set.multi || this.shift)) {
      // Nur wer in die Auswahl greift, bewegt sie. Überall sonst entsteht ein neuer Rahmen, auch auf einem Element.
      if (s?.type === "wall" && this.chosenWalls.some((w) => w.id === s.id && !w.lock)) this.grip(p, [s.id]);
      else if (this.mixed && s?.type === "item" && this.loose.some((i) => i.id === s.id)) this.grip(p, this.mates(s.id));
      else if (this.mixed && (!s || s.type === "door") && this.holds(p)) { this.grip(p); (this.g as { bare?: boolean }).bare = true; }
      else if (s?.type === "item" && this.loose.some((i) => i.id === s.id)) this.g = { k: "move", start: p, orig: this.loose[0], moved: false, tapped: this.mates(s.id) };
      else this.g = { k: "band", a: p, b: p, moved: false, path: this.set.multi === "lasso" ? [p] : null, hit: s };
      return;
    }
    if (this.mixed && !stamping) {
      const part = s?.type === "item" ? this.loose.some((i) => i.id === s.id) : s?.type === "wall" ? this.chosenWalls.some((w) => w.id === s.id && !w.lock) : false;
      if (part || (!s && this.holds(p))) { this.grip(p); if (!part) (this.g as { bare?: boolean }).bare = true; return; }
    }
    if (!s) { this.g = { k: "pan", x, y, moved: false, tap: true }; return; }
    if (s.type === "cross") { this.sel = s; this.g = { k: "none" }; this.onUI(); this.draw(); return; }
    // In einer geöffneten Gruppe steht jedes Element für sich
    const own = s.type === "item" ? this.doc.items.find((i) => i.id === s.id)?.g : undefined; if (this.within && own !== this.within) this.within = null;
    // Wer eine Auswahl an einem ihrer Teile zieht, bewegt sie ganz
    if (s.type === "item" && !this.sel?.ids?.includes(s.id)) this.sel = this.within ? s : this.selOf(this.mates(s.id)); else if (s.type !== "item") this.sel = s;
    this.tidyNodes();
    // Gesperrtes lässt sich wählen, aber nicht ziehen. Der Finger verschiebt dann die Karte.
    if (this.locked) this.g = { k: "pan", x, y, moved: false, tap: false };
    else this.g = { k: "move", start: p, orig: this.sel?.type === "items" ? this.loose[0] : (this.selected() as Movable), moved: false };
    const w = this.g.k === "move" && this.sel?.type === "wall" ? (this.selected() as Wall) : null, inner = w ? kids(this.doc, w) : [];
    if (w && inner.length) { const f = this.doc.ground[floorOf(this.doc, w)]; this.cargo = pack(this.doc, { items: [], walls: [w, ...inner], zones: [], ops: f ? [f] : [], ground: !this.doc.layers.ground.locked }); }
    this.onUI();
  }

  private inFrame(p: Pt) { const b = this.frameBox(); return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; }
  /** Fasst die ganze Mehrfachauswahl an. */
  private grip(p: Pt, tapped?: string[]) { this.cargo = this.mixed ? this.parcel() : null; this.g = { k: "move", start: p, orig: this.loose[0] ?? this.chosenWalls.find((w) => !w.lock)!, moved: false, tapped }; }

  private startLight(p: Pt, x: number, y: number) {
    const tol = 22 / this.view.z, l = this.sel?.type === "light" ? (this.selected() as Light) : null, near = (a: number, b: number) => Math.hypot(a - p[0], b - p[1]);
    if (l && near(l.x + l.dim, l.y) < tol) { this.g = { k: "reach", orig: l }; return; }
    const hit = [...(this.doc.lights ?? [])].filter((q) => near(q.x, q.y) < tol).sort((a, b) => near(a.x, a.y) - near(b.x, b.y))[0];
    if (!hit) { this.g = { k: "pan", x, y, moved: false, tap: true }; return; }
    this.sel = { type: "light", id: hit.id }; this.g = { k: "move", start: p, orig: hit, moved: false }; this.onUI();
  }
  private lightSpot(p: Pt): Pt { const q: Pt = this.set.snap ? [Math.round(p[0] * 4) / 4, Math.round(p[1] * 4) / 4] : p; return offWall(this.doc.walls, q, p); }
  private withLight(l: Light): MapDoc { return { ...this.doc, lights: this.doc.lights?.map((x) => (x.id === l.id ? l : x)) }; }

  private pinch() { const [a, b] = [...this.touches.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; }

  private move = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.pointerType === "touch") {
      const o = this.touches.get(e.pointerId); if (!o) return;
      if (Math.hypot(o[0] - x, o[1] - y) > 6) this.tap.moved = true;
      if (this.g.k !== "pinch" || this.tap.moved) this.touches.set(e.pointerId, [x, y]);
    }
    const g = this.g;
    if (g.k === "pinch") {
      if (this.touches.size < 2 || !this.tap.moved) return;
      const n = this.pinch(); this.pan(n.x - g.x, n.y - g.y); this.zoomAt(n.x, n.y, n.d / g.d); this.g = { k: "pinch", ...n }; return;
    }
    const p = this.toWorld(e.clientX, e.clientY);
    switch (g.k) {
      case "none": return;
      case "pan": {
        if (!g.moved && Math.hypot(x - g.x, y - g.y) < 6) return;
        this.pan(x - g.x, y - g.y); g.x = x; g.y = y; g.moved = true; return;
      }
      case "op": {
        const op = g.op;
        if (op.k === "stroke") for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
          const q = this.toWorld(c.clientX, c.clientY), l = op.pts[op.pts.length - 1];
          if (Math.hypot(q[0] - l[0], q[1] - l[1]) > Math.max(0.05, op.w * 0.06)) op.pts.push(q);
        } else if (op.k === "poly") op.pts = this.set.groundMode === "circle" ? this.ring(g.start, p) : this.rect(g.start, p, true);
        else {
          // Schnelle Bewegungen überspringen Felder, deshalb die Strecke abtasten
          const n = Math.max(1, Math.ceil(Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) / 0.3));
          for (let i = 1; i <= n; i++) { const c = this.cell([g.start[0] + ((p[0] - g.start[0]) * i) / n, g.start[1] + ((p[1] - g.start[1]) * i) / n]); if (c && !g.seen.has(c.join())) { g.seen.add(c.join()); op.cells.push(c); } }
          g.start = p;
        }
        break;
      }
      case "trace": for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const q = this.toWorld(c.clientX, c.clientY), l = g.pts[g.pts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 4 / this.view.z) g.pts.push(q); } break;
      case "band": if (!g.moved && Math.hypot(p[0] - g.a[0], p[1] - g.a[1]) * this.view.z < 6) return; g.moved = true; g.b = p; if (g.path) { const l = g.path[g.path.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) * this.view.z > 4) g.path.push(p); } break;
      case "wall":
        if (g.rect) g.pts = this.rect(this.wallStart, p, false); else if (g.round) g.pts = this.ring(this.wallStart, p);
        else if (g.free) { const l = g.pts[g.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.12) g.pts.push(p); }
        else g.pts = [g.pts[0], this.vertex(p)];
        break;
      case "move": {
        if (!g.moved && Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) * this.view.z < 6) return;
        g.moved = true; this.moveSel(g.orig, p, g.start); break;
      }
      case "node": {
        if (!g.moved && Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) * this.view.z < 5) return;
        g.moved = true; this.live = this.dragNode(g, p); break;
      }
      case "turnway": {
        const [x, y] = [(g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2]; let a = Math.atan2(p[1] - y, p[0] - x) - Math.atan2(g.start[1] - y, g.start[0] - x); if (this.set.snap) { const st = Math.PI / 12; a = Math.round(a / st) * st; }
        const c = Math.cos(a), s = Math.sin(a); this.live = this.bent(this.doc, g.o, g.o.pts.map(([u, v]): Pt => [x + (u - x) * c - (v - y) * s, y + (u - x) * s + (v - y) * c])); break;
      }
      case "sizeway": {
        // Die Ecke gegenüber bleibt stehen, Breite und Höhe folgen dem Finger einzeln
        const [x0, y0, x1, y1] = g.box, raw: Pt = [x1 + p[0] - g.start[0], y1 + p[1] - g.start[1]], q = "style" in g.o ? snapVertex(this.doc.grid.kind, raw, this.set.snap) : raw, f = (lo: number, hi: number, v: number) => (hi - lo < 0.05 ? 1 : Math.max(0.5, v - lo) / (hi - lo)), fx = f(x0, x1, q[0]), fy = f(y0, y1, q[1]);
        this.live = this.bent(this.doc, g.o, g.o.pts.map(([u, v]): Pt => [x0 + (u - x0) * fx, y0 + (v - y0) * fy])); break;
      }
      case "reach": {
        const r = Math.max(0.5, Math.min(60, Math.hypot(p[0] - g.orig.x, p[1] - g.orig.y))), dim = this.set.snap ? Math.max(1, Math.round(r)) : r, q = g.orig.bright / g.orig.dim;
        this.live = this.withLight({ ...g.orig, dim, bright: Math.min(dim, this.set.snap ? Math.max(0.5, Math.round(dim * q * 2) / 2) : dim * q) }); break;
      }
      case "rotate": {
        let a = Math.atan2(p[1] - g.orig.y, p[0] - g.orig.x) + Math.PI / 2;
        if (this.set.snap) { const st = Math.PI / 12; a = Math.round(a / st) * st; }
        this.live = this.withItem({ ...g.orig, rot: a }); break;
      }
      case "spin": {
        let a = Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) - Math.atan2(g.start[1] - g.c[1], g.start[0] - g.c[0]); if (this.set.snap) { const st = Math.PI / 12; a = Math.round(a / st) * st; }
        this.live = this.cargo ? this.moved({ a, c: g.c }) : settle(this.doc, this.shaped(g.list, g.c, a, 1)); break;
      }
      case "grow": {
        let f = Math.hypot(p[0] - g.c[0], p[1] - g.c[1]) / (Math.hypot(g.start[0] - g.c[0], g.start[1] - g.c[1]) || 1); if (this.set.snap) f = Math.round(f * 8) / 8;
        // Das kleinste und das größte Element setzen die Grenzen für alle, sonst verschieben sich die Verhältnisse
        const s = g.list.length ? g.list.map((i) => i.s) : [1]; f = Math.max(0.25 / Math.min(...s), Math.min(6 / Math.max(...s), f)); this.live = this.cargo ? this.moved({ f, c: g.c }) : settle(this.doc, this.shaped(g.list, g.c, 0, f)); break;
      }
      case "scale": {
        let s = (g.orig.s * Math.hypot(p[0] - g.orig.x, p[1] - g.orig.y)) / (g.d0 || 1);
        if (this.set.snap) s = Math.round(s * 4) / 4;
        this.live = this.withItem({ ...g.orig, s: Math.max(0.25, Math.min(6, s)) }); break;
      }
    }
    this.draw();
  };
  private withItem(i: Item): MapDoc { return settle(this.doc, this.swap(i)); }
  private swap(i: Item): MapDoc { return { ...this.doc, items: this.doc.items.map((x) => (x.id === i.id ? i : x)) }; }
  private moveSel(o: Item | Wall | Door | Light | Route, p: Pt, start: Pt) {
    const dx = p[0] - start[0], dy = p[1] - start[1], d = this.doc;
    if (this.cargo) {
      // Eine Wandecke rastet ein, alles andere behält seinen Abstand
      const w = "style" in o ? o : d.walls.find((q) => this.cargo!.walls.has(q.id)), a: Pt = w ? w.pts[0] : [(o as Item).x, (o as Item).y], to: Pt = [a[0] + dx, a[1] + dy], z = w ? null : itemSize(o as Item), q = z ? snapItem(d.grid.kind, to, z.w * (o as Item).s, z.h * (o as Item).s, this.set.snap) : snapVertex(d.grid.kind, to, this.set.snap);
      this.live = this.moved({ d: [q[0] - a[0], q[1] - a[1]] });
    } else if ("dim" in o) { const [x, y] = this.lightSpot([o.x + dx, o.y + dy]); this.live = this.withLight({ ...o, x, y }); }
    else if ("def" in o && this.sel?.type === "items") {
      // Das erste Element rastet ein, alle anderen behalten ihren Abstand
      const q = itemSize(o), [x, y] = snapItem(d.grid.kind, [o.x + dx, o.y + dy], q.w * o.s, q.h * o.s, this.set.snap && !isText(o)), ids = new Set(this.loose.map((i) => i.id)), mx = x - o.x, my = y - o.y;
      this.live = settle(d, { ...d, items: d.items.map((i) => (ids.has(i.id) ? { ...i, x: i.x + mx, y: i.y + my } : i)) });
    } else if ("def" in o) {
      const q = itemSize(o), turned = Math.abs(Math.sin(o.rot)) > 0.7, w = q.w * o.s, h = q.h * o.s;
      const [x, y] = snapItem(d.grid.kind, [o.x + dx, o.y + dy], turned ? h : w, turned ? w : h, this.set.snap && !isText(o));
      this.live = this.withItem({ ...o, x, y });
    } else if ("pts" in o && !("style" in o)) this.live = { ...d, routes: d.routes?.map((r) => (r.id === o.id ? { ...r, pts: r.pts.map(([a, b]): Pt => [a + dx, b + dy]) } : r)) };
    else if ("pts" in o) {
      const f = snapVertex(d.grid.kind, [o.pts[0][0] + dx, o.pts[0][1] + dy], this.set.snap), mx = f[0] - o.pts[0][0], my = f[1] - o.pts[0][1];
      this.live = reshape(d, o.id, o.pts.map(([a, b]): Pt => [a + mx, b + my]));
    } else {
      const n = nearestOnWalls(d.walls, p); if (!n || n.dist > 1.2) return;
      this.live = this.hang(d, o, n, Math.max(o.len, o.kind === "double" ? 2 : 1));
    }
  }
  /** Setzt eine Tür an ihre Stelle. In einer Rundung bekommt sie dafür ein gerades Stück Wand. */
  private hang(d: MapDoc, o: Door, n: { wall: Wall; seg: number; pos: number; len: number }, len: number): MapDoc {
    const rest = { ...d, doors: d.doors.filter((x) => x.id !== o.id) }, flat = flatten(rest, n.wall, n.seg, n.pos, len), at = flat ? { wall: n.wall.id, seg: flat.seg, pos: flat.pos, len: flat.len } : this.fitDoor(n, len), base = flat?.doc ?? d;
    return { ...base, doors: d.doors.some((x) => x.id === o.id) && !flat ? base.doors.map((x) => (x.id === o.id ? { ...x, ...at } : x)) : [...base.doors, { ...o, ...at }] };
  }
  private fitDoor(n: { wall: Wall; seg: number; pos: number; len: number }, len: number) {
    const L = Math.min(len, n.len), a = segments(n.wall)[n.seg][0];
    let pos = n.pos;
    if (this.set.snap && this.doc.grid.kind === "square") {
      // Die Türkanten sollen auf Rasterlinien liegen, auch wenn die Wand auf einem halben Feld beginnt
      const b = segments(n.wall)[n.seg][1], ax = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 0 : 1, straight = Math.abs(b[1 - ax] - a[1 - ax]) < 1e-6;
      if (straight) { const dir = Math.sign(b[ax] - a[ax]), w = a[ax] + dir * pos, odd = Math.round(len) % 2; const q = odd ? Math.floor(w) + 0.5 : Math.round(w); pos = (q - a[ax]) * dir; }
      else pos = Math.round(pos * 4) / 4;
    }
    return { wall: n.wall.id, seg: n.seg, len: L, pos: Math.max(L / 2, Math.min(n.len - L / 2, pos)) };
  }

  private up = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      this.touches.delete(e.pointerId);
      if (this.blocked) {
        if (this.touches.size) return;
        this.blocked = false; this.g = { k: "none" };
        if (!this.tap.moved && performance.now() - this.tap.t < 320) { if (this.tap.n === 2) this.undo(); else if (this.tap.n === 3) this.redo(); }
        return;
      }
    }
    const g = this.g, live = this.live; this.g = { k: "none" }; this.live = null;
    const p = this.toWorld(e.clientX, e.clientY);
    if (live && this.cargo) { this.settleCargo(live); this.draw(); return; }
    this.cargo = null; this.carried = [];
    if (g.k === "pan" && g.tap && !g.moved) this.tapAt(p);
    else if (g.k === "op") {
      const op = g.op;
      if (!this.doc.region && this.fillRoom(e, p, op)) return;
      if (op.k === "stroke") op.pts = simplify(op.pts, this.doc.region ? Math.max(0.05, op.w * 0.03) : 0.025);
      const pb = op.k === "poly" ? boxOf(op.pts) : null, area = pb ? (pb[2] - pb[0]) * (pb[3] - pb[1]) : 1;
      if (area > 0.01 && !(op.k === "cells" && !op.cells.length)) this.commit({ ...this.doc, ground: [...this.doc.ground, op] });
    } else if (g.k === "band") {
      const add = this.shift || this.set.multi ? this.chosen.map((i) => i.id) : [], old = this.sel?.type === "items" ? this.sel : null, more = { zones: old?.zones, ops: old?.ops, ground: old?.ground };
      if (!g.moved) {
        const w = g.hit?.type === "wall" ? this.doc.walls.find((x) => x.id === g.hit!.id) : null;
        // Der erste Tipp auf eine Wand wählt sie allein, jeder weitere nimmt sie zur Auswahl dazu. Der Boden wird dafür neu bestimmt.
        if (w && !w.lock && this.sel && ["item", "items", "wall"].includes(this.sel.type) && this.sel.id !== w.id) this.select(this.selOf(add, [...new Set([...(this.sel.type === "wall" ? [this.sel.id] : old?.walls ?? []), w.id])], { zones: old?.zones, ground: true }));
        else if (g.hit?.type === "item" && this.sel?.type === "wall") this.select(this.selOf(this.mates(g.hit.id), [this.sel.id], { ground: true }));
        else this.select(g.hit?.type === "item" ? this.selOf([...new Set([...add, ...this.mates(g.hit.id)])], old?.walls, more) : g.hit);
      }
      else { const b: Box = [Math.min(g.a[0], g.b[0]), Math.min(g.a[1], g.b[1]), Math.max(g.a[0], g.b[0]), Math.max(g.a[1], g.b[1])]; const area: Pt[] = g.path ?? [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]], keep = this.shift ? old : null, walls = new Set(keep?.walls ?? []); if (!this.doc.region && this.free("static")) for (const w of this.doc.walls) if (!w.lock && w.pts.every((q) => within(q, area))) walls.add(w.id); const ids = new Set(this.shift ? add : []); for (const i of this.doc.items) if (!i.lock && this.free(layerOf(i)) && (g.path ? within([i.x, i.y], g.path) : i.x >= b[0] && i.x <= b[2] && i.y >= b[1] && i.y <= b[3])) this.mates(i.id).forEach((q) => ids.add(q)); this.select(this.selOf([...ids], [...walls], { zones: [...(keep?.zones ?? []), area], ground: walls.size > 0 || !!keep?.ground })); }
    } else if (g.k === "move" && !g.moved && g.bare) this.select(null);
    else if (g.k === "move" && !g.moved && g.tapped) { const s = this.sel!, left = (l: string[] = []) => l.filter((id) => !g.tapped!.includes(id)), walls = left(s.walls); this.select(this.selOf(left(this.chosen.map((i) => i.id)), walls, { zones: s.zones, ops: s.ops, ground: s.ground && (walls.length > 0 || !s.walls?.length) })); }
    else if (g.k === "move" && !g.moved && this.set.tool === "select" && this.sel?.type === "items" && this.knocked(e, p)) { /* Gruppe geöffnet */ }
    else if (g.k === "node") { if (live) this.commit(live); else if (g.fresh) this.commit(g.base); }
    else if (g.k === "move" && !g.moved && this.set.tool === "select" && (this.sel?.type === "wall" || this.sel?.type === "route") && !this.nodes && this.again(e, this.sel.id)) this.editNodes(true);
    else if (g.k === "trace") this.endTrace(g);
    else if (g.k === "wall") { const e0 = boxOf(g.pts), loop = g.free && Math.max(e0[2] - e0[0], e0[3] - e0[1]) * this.view.z > 12; /* Eine Freihandform endet oft da, wo sie begann. */ if (!loop && Math.hypot(e.clientX - this.canvas.getBoundingClientRect().left - this.press.x, e.clientY - this.canvas.getBoundingClientRect().top - this.press.y) < 6) { const s = this.pick(p); this.select(s?.type === "wall" || s?.type === "door" ? s : null); } else this.endWall(g); }
    else if (live) this.commit(live);
    this.draw();
  };
  /** Zweiter Tipp auf dieselbe Gruppe wählt das Element darunter einzeln aus. */
  private knocked(e: PointerEvent, p: Pt): boolean {
    const s = this.pick(p), g = s?.type === "item" ? this.doc.items.find((i) => i.id === s.id)?.g : undefined; if (!g) { this.knock = null; return false; }
    if (!this.again(e, g)) return false; this.within = g; this.select(s); return true;
  }
  /** Zweiter kurzer Tipp auf dasselbe? */
  private again(e: PointerEvent, g: string): boolean {
    const last = this.knock, now = performance.now(), yes = !!last && last.g === g && now - last.t < 450 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24; this.knock = yes ? null : { t: now, x: e.clientX, y: e.clientY, g }; return yes;
  }
  private cancel = (e: PointerEvent) => {
    this.touches.delete(e.pointerId); this.g = { k: "none" }; this.live = this.cargo = null; this.carried = []; if (!this.touches.size) this.blocked = false; this.draw();
  };

  /** Doppeltipp mit einem Boden füllt den ganzen Raum. Der erste Tipp hat schon gemalt und wird dafür zurückgenommen. */
  private fillRoom(e: PointerEvent, p: Pt, op: GroundOp): boolean {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now(), last = this.dab; this.dab = null;
    if (now - this.press.t > 300 || Math.hypot(x - this.press.x, y - this.press.y) > 10) return false;
    if (last && now - last.t < 420 && Math.hypot(x - last.x, y - last.y) < 24) {
      const room = roomAt(this.doc.walls, p);
      if (!room) { this.toast("Hier ist kein geschlossener Raum, den der Boden füllen könnte."); return false; }
      const g = this.doc.ground; let base = this.doc;
      if (last.op && g[g.length - 1] === last.op && this.past.length) base = { ...this.doc, ground: this.past.pop()!.ground };
      const old = this.doc; this.commit({ ...base, ground: [...base.ground, { k: "poly", t: this.set.paint, pts: room.outer, ...(room.holes.length ? { holes: room.holes } : {}) }] });
      if (base !== old) this.past[this.past.length - 1] = base;
      this.draw(); return true;
    }
    this.dab = { t: now, x, y, op }; return false;
  }

  private endTrace(g: { pts: Pt[]; route: boolean }) {
    const raw = g.pts[g.pts.length - 1], last = this.anchor(raw, g.route), pts = simplify([...g.pts.slice(0, -1), last], 0.07);
    if (pts.length < 2 || lineLength(pts) < 0.3) {
      // Nur getippt: Wege und Übergänge lassen sich auch mit dem Zeichenwerkzeug auswählen
      const s = g.route ? this.pick(raw) : null; if (s?.type === "route" || s?.type === "cross") this.sel = s; this.onUI(); return;
    }
    if (!g.route) { this.track = smooth(pts, 5); this.onUI(); return; }
    const r: Route = { id: uid(), kind: this.set.route, pts, ...(this.set.route === "river" ? { w: this.set.river } : {}) };
    this.sel = { type: "route", id: r.id }; this.commit({ ...this.doc, routes: [...(this.doc.routes ?? []), r] });
    const n = this.crossings().find((o) => o.road === r.id || o.key.startsWith(`${r.id}:`));
    if (n && !this.told) { this.told = true; this.toast(`Hier ist eine ${n.kind === "ford" ? "Furt" : "Brücke"} entstanden. Tippe sie an, um das zu ändern.`); }
  }

  private tapAt(p: Pt) {
    if (this.set.tool === "names") {
      const label = this.set.name.trim(); if (!this.inside(p)) { this.select(null); return; }
      if (!label) { this.select(null); this.toast("Schreib zuerst einen Namen oder würfle einen."); return; }
      this.place({ ...this.makeItem(this.set.text, p), x: p[0], y: p[1], label }); this.set.name = ""; this.onNamed(); return;
    }
    if (this.set.tool === "light") {
      if (!this.inside(p)) { this.select(null); return; }
      const l = makeLight(this.set.light, this.lightSpot(p)); this.sel = { type: "light", id: l.id }; this.addLights([l]); return;
    }
    if (this.set.tool === "library" && isTemplate(this.set.stamp) && this.inside(p)) { const t = templates.get(this.set.stamp); if (t) this.land(this.put(t, p), t.id); }
    else if (this.set.tool === "library" && this.set.stamp && this.inside(p)) this.place(this.makeItem(this.set.stamp, p));
    else if (this.set.tool === "door") {
      if (!this.usable("static")) return;
      const n = nearestOnWalls(this.doc.walls, p);
      if (!n || n.dist > Math.max(0.6, 24 / this.view.z)) { this.sel = null; this.onUI(); this.toast("Tippe direkt auf eine Wand, um die Tür einzusetzen."); return; }
      const hit = this.doc.doors.find((d) => { const q = doorPose(d, this.doc.walls); return q && Math.hypot(q.x - p[0], q.y - p[1]) < q.half; });
      if (hit) { this.select({ type: "door", id: hit.id }); return; }
      const d: Door = { id: uid(), kind: this.set.door, open: false, wall: n.wall.id, seg: n.seg, pos: n.pos, len: 1 };
      this.sel = { type: "door", id: d.id }; this.commit(this.hang({ ...this.doc, doors: [...this.doc.doors, d] }, d, n, this.set.door === "double" ? 2 : 1));
    } else this.select(null);
  }

  private endWall(g: { pts: Pt[]; rect: boolean; free: boolean; round?: boolean }) {
    const d = this.doc, style = this.set.wallStyle, low = this.set.wallLow;
    if (this.set.roomOp !== "new" && (g.rect || g.round || g.free)) {
      const pts = g.free ? simplify(g.pts, 0.09) : g.pts, b = boxOf(pts); if (pts.length > 2 && b[2] - b[0] >= 0.4 && b[3] - b[1] >= 0.4) this.carve(pts); return;
    }
    if (g.rect) {
      const [a, , c] = g.pts; if (Math.abs(c[0] - a[0]) < 0.4 || Math.abs(c[1] - a[1]) < 0.4) return;
      const fill = this.set.roomFloor && !d.layers.ground.locked;
      this.commit({ ...d, walls: [...d.walls, { id: uid(), pts: g.pts, closed: true, style, low }], ground: fill ? [...d.ground, { k: "poly", t: this.set.roomFloor!, pts: g.pts }] : d.ground });
      return;
    }
    if (g.round) {
      const b = boxOf(g.pts); if (b[2] - b[0] < 0.9) return; const fill = this.set.roomFloor && !d.layers.ground.locked;
      this.commit({ ...d, walls: [...d.walls, { id: uid(), pts: g.pts, closed: true, style, low }], ground: fill ? [...d.ground, { k: "poly", t: this.set.roomFloor!, pts: g.pts }] : d.ground }); return;
    }
    let pts = g.free ? simplify(g.pts, 0.09) : g.pts, closed = false;
    const len = pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0); if (len < 0.3) return;
    const same = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
    if (g.free) {
      closed = pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.8; if (closed) pts = pts.slice(0, -1);
      const fill = closed && this.set.roomFloor && !d.layers.ground.locked;
      this.commit({ ...d, walls: [...d.walls, { id: uid(), pts, closed, style, low }], ground: fill ? [...d.ground, { k: "poly", t: this.set.roomFloor!, pts }] : d.ground }); return;
    }
    // Segment an einen offenen Zug anhängen. Nur am Ende: so bleiben die Segmentnummern der Türen gültig.
    const w = d.walls.find((q) => !q.closed && q.style === style && !!q.low === low && (same(q.pts[q.pts.length - 1], pts[0]) || same(q.pts[q.pts.length - 1], pts[1])));
    if (w) {
      const next = same(w.pts[w.pts.length - 1], pts[0]) ? pts[1] : pts[0], shut = w.pts.length > 2 && same(w.pts[0], next);
      this.commit({ ...d, walls: d.walls.map((q) => (q === w ? { ...w, closed: shut, pts: shut ? w.pts : [...w.pts, next] } : q)) });
    } else this.commit({ ...d, walls: [...d.walls, { id: uid(), pts, closed: false, style, low }] });
  }

  private key = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement; if (t.matches("input, textarea, select") || document.querySelector("dialog[open]")) return;
    const cmd = e.metaKey || e.ctrlKey;
    if (cmd && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    else if (cmd && e.key.toLowerCase() === "y") { e.preventDefault(); this.redo(); }
    else if (cmd && e.key.toLowerCase() === "d" && ["item", "items", "light"].includes(this.sel?.type ?? "")) { e.preventDefault(); this.duplicate(); }
    else if (cmd && e.key.toLowerCase() === "g") { e.preventDefault(); e.shiftKey ? this.ungroup() : this.group(); }
    else if ((e.key === "Backspace" || e.key === "Delete") && this.canDropNode) { e.preventDefault(); this.dropNode(); }
    else if ((e.key === "Backspace" || e.key === "Delete") && this.sel) { e.preventDefault(); this.remove(); }
    else if (e.key === "Escape" && this.nodes) this.editNodes(false);
    else if (e.key === "Escape" && this.inner) this.leave();
    else if (e.key === "Escape") { this.set.stamp = null; this.select(null); }
    else if (e.code === "Space" && !t.matches("button")) { e.preventDefault(); this.space = true; }
    else if (!cmd && e.key === "r") this.turn();
    else if (!cmd && this.chosen.length && ["Home", "End", "PageUp", "PageDown"].includes(e.key)) { e.preventDefault(); this.order(({ Home: "front", PageUp: "up", PageDown: "down", End: "back" } as Record<string, Step>)[e.key]); }
    else if (!cmd && (e.key === "PageUp" || e.key === "PageDown") && current(this.doc)) { e.preventDefault(); this.stepLevel(e.key === "PageUp" ? 1 : -1); }
  };

  /* ---------- Zeichnen ---------- */

  private invalidate(from: MapDoc, to: MapDoc) {
    const a = from.ground, b = to.ground, boxes: Box[] = [];
    if (a !== b) {
      // Verschobene Räume wechseln in der Reihenfolge nach oben. Neu zu zeichnen ist nur, was dazukam oder wegfiel.
      const x = new Set(a), y = new Set(b); boxes.push(...[...a.filter((o) => !y.has(o)), ...b.filter((o) => !x.has(o))].map((o) => cachedOp(o, from).box));
    }
    if (from.region) {
      // Bäume und Berge machen Platz für Orte, Schrift und Wege, also ändert sich auch der Untergrund
      const diff = <T>(x: T[], y: T[]) => { const p = new Set(x), q = new Set(y); return [...x.filter((o) => !q.has(o)), ...y.filter((o) => !p.has(o))]; };
      for (const r of diff(from.routes ?? [], to.routes ?? [])) { const v = routeBox(r); boxes.push([v[0] - 1, v[1] - 1, v[2] + 1, v[3] + 1]); }
      for (const i of diff(from.items, to.items)) if (i.layer === "static") { const z = itemSize(i), m = Math.hypot(z.w, z.h) * i.s * 0.5 + 1.6; boxes.push([i.x - m, i.y - m, i.x + m, i.y + m]); }
    }
    if (!boxes.length) return;
    for (const [k, c] of this.chunks) {
      const [lod, cx, cy] = k.split(",").map(Number), s = CHUNK / lod, m = softOf(to) ? 1 : 0.5, v: Box = [cx * s - m, cy * s - m, (cx + 1) * s + m, (cy + 1) * s + m];
      if (boxes.some((q) => hits(q, v))) c.dirty = true;
    }
  }
  private drawGround(c: CanvasRenderingContext2D, view: Box) {
    const { w, h } = worldSize(this.doc.grid), px = this.view.z * this.dpr, lod = px <= 40 ? LODS[0] : px <= 88 ? LODS[1] : LODS[2];
    const t0 = performance.now(); let later = false;
    const layer = (l: number, must: boolean) => {
      const s = CHUNK / l; let whole = true;
      for (let cy = Math.max(0, Math.floor(view[1] / s)); cy * s < Math.min(h, view[3]); cy++) for (let cx = Math.max(0, Math.floor(view[0] / s)); cx * s < Math.min(w, view[2]); cx++) {
        const k = `${l},${cx},${cy}`; let q = this.chunks.get(k);
        // Geänderte Kacheln sofort, neue Auflösungsstufen nach und nach: so ruckelt das Zoomen nicht.
        if (!q && !must && performance.now() - t0 > 14) { whole = false; later = true; continue; }
        if (!q) { q = { cv: document.createElement("canvas"), dirty: true, used: 0 }; this.chunks.set(k, q); }
        if (q.dirty) { renderGround(this.doc, cx * s, cy * s, s, l, q.cv); q.dirty = false; }
        q.used = this.tick; c.drawImage(q.cv, cx * s, cy * s, s, s);
      }
      return whole;
    };
    const ready = lod === LODS[0] || this.covered(lod, view, w, h);
    if (!ready) layer(LODS[0], true);
    layer(lod, lod === LODS[0]);
    if (this.chunks.size > 90) for (const [k] of [...this.chunks].filter(([k, v]) => v.used !== this.tick && !k.startsWith("32,")).sort((a, b) => a[1].used - b[1].used).slice(0, this.chunks.size - 90)) this.chunks.delete(k);
    if (later) this.draw();
  }
  private covered(l: number, view: Box, w: number, h: number) {
    const s = CHUNK / l;
    for (let cy = Math.max(0, Math.floor(view[1] / s)); cy * s < Math.min(h, view[3]); cy++) for (let cx = Math.max(0, Math.floor(view[0] / s)); cx * s < Math.min(w, view[2]); cx++) if (!this.chunks.has(`${l},${cx},${cy}`)) return false;
    return true;
  }

  draw() { this.frame ||= requestAnimationFrame(() => { this.frame = 0; this.paint(); }); }

  private desk(c: CanvasRenderingContext2D): CanvasPattern {
    if (!this.table) {
      const t = document.createElement("canvas"); t.width = t.height = 48; const q = t.getContext("2d")!;
      const css = getComputedStyle(document.documentElement); q.fillStyle = css.getPropertyValue("--table"); q.fillRect(0, 0, 48, 48); q.strokeStyle = `rgb(${css.getPropertyValue("--weave")} / .07)`; q.lineWidth = 1;
      q.beginPath(); for (let i = -48; i < 96; i += 12) { q.moveTo(i, 0); q.lineTo(i + 48, 48); q.moveTo(i + 48, 0); q.lineTo(i, 48); } q.stroke();
      this.table = c.createPattern(t, "repeat")!;
    }
    return this.table;
  }

  private paint() {
    this.tick++;
    const c = this.ctx, d = this.live ?? this.doc, { w, h } = worldSize(d.grid), v = this.view, k = v.z * this.dpr;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.fillStyle = this.desk(c); c.fillRect(0, 0, this.size.w, this.size.h);
    c.fillStyle = "rgba(10,12,14,.38)"; c.fillRect(v.x + 5, v.y + 7, w * v.z, h * v.z);
    c.setTransform(k, 0, 0, k, v.x * this.dpr, v.y * this.dpr);
    const view: Box = [-v.x / v.z, -v.y / v.z, (this.size.w - v.x) / v.z, (this.size.h - v.y) / v.z];
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    if (d.layers.ground.visible) { this.drawGround(c, view); if (this.g.k === "op") previewOp(c, this.g.op, d, k); for (const o of this.carried) previewOp(c, o, d, k); }
    else { c.fillStyle = "#dcd8cc"; c.fillRect(0, 0, w, h); }
    this.drawPeek(c, k);
    let shown = d;
    if (this.g.k === "wall") {
      const g = this.g;
      const carve = this.set.roomOp !== "new" && (g.rect || g.round || g.free);
      if (!carve && (g.rect || g.round) && this.set.roomFloor) previewOp(c, { k: "poly", t: this.set.roomFloor, pts: g.pts }, d, k);
      if (!carve) shown = { ...d, walls: [...d.walls, { id: "neu", pts: g.pts, closed: g.rect || !!g.round, style: this.set.wallStyle, low: this.set.wallLow }] };
    }
    // Mit Lampen übernimmt die Vorschau der Beleuchtung das Abdunkeln, dann hellen sie die Nacht auf
    const lum = filterOf(d)?.lum ?? 1, lamps = this.set.lightView && !!d.lights?.length && lum < 1;
    drawScene(c, shown, { grid: d.grid.show, secret: true, static: d.layers.static.visible, objects: d.layers.objects.visible, creatures: d.layers.creatures.visible, dim: !lamps }, view, k);
    if (this.g.k === "wall" && this.set.roomOp !== "new" && (this.g.rect || this.g.round || this.g.free)) {
      const cut = this.set.roomOp === "cut"; c.beginPath(); this.g.pts.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath();
      c.fillStyle = cut ? "rgba(214,72,60,.42)" : "rgba(138,208,255,.42)"; c.fill(); c.lineWidth = 3 / v.z; c.strokeStyle = cut ? "#ff8a7c" : PICK; c.setLineDash(cut ? [8 / v.z, 6 / v.z] : []); c.stroke(); c.setLineDash([]);
    }
    if (this.ghost) { c.globalAlpha = 0.8; drawItem(c, this.ghost, k); c.globalAlpha = 1; }
    if (this.set.lightView) drawLighting(c, d, lamps ? lum : 1);
    c.restore();
    const g = this.g, way = g.k === "trace" ? g.pts : this.set.tool === "measure" ? this.track : [];
    if (way.length > 1) { c.beginPath(); way.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.lineJoin = c.lineCap = "round"; c.strokeStyle = "rgba(16,20,26,.75)"; c.lineWidth = 6 / v.z; c.stroke(); c.strokeStyle = PICK; c.lineWidth = 3 / v.z; c.stroke(); }
    if (this.set.tool === "light") drawLightIcons(c, d, 1 / v.z, this.sel?.type === "light" ? this.sel.id : null);
    this.drawSelection(c, d); this.drawMeasure(c);
    if (g.k === "band" && g.moved) { c.setTransform(k, 0, 0, k, v.x * this.dpr, v.y * this.dpr); c.beginPath(); if (g.path) { g.path.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); } else c.rect(g.a[0], g.a[1], g.b[0] - g.a[0], g.b[1] - g.a[1]); c.fillStyle = "rgba(138,208,255,.16)"; c.fill(); c.strokeStyle = PICK; c.lineWidth = 2 / v.z; c.stroke(); }
  }

  private drawSelection(c: CanvasRenderingContext2D, d: MapDoc) {
    const s = this.sel; if (!s || s.type === "light") return;
    const px = 1 / this.view.z, frame = () => { c.strokeStyle = "rgba(16,20,26,.8)"; c.lineWidth = 4 * px; c.stroke(); c.strokeStyle = PICK; c.lineWidth = 2 * px; c.stroke(); };
    const knob = (x: number, y: number, round: boolean) => { c.beginPath(); round ? c.arc(x, y, 9 * px, 0, 7) : c.rect(x - 8 * px, y - 8 * px, 16 * px, 16 * px); c.fillStyle = PICK; c.fill(); c.strokeStyle = PICK_EDGE; c.lineWidth = 2 * px; c.stroke(); };
    const dashed = (b: Box) => { const m = 7 * px; c.beginPath(); c.rect(b[0] - m, b[1] - m, b[2] - b[0] + m * 2, b[3] - b[1] + m * 2); c.setLineDash([8 * px, 6 * px]); frame(); c.setLineDash([]); };
    const shut = (x: number, y: number) => { c.save(); c.translate(x, y); c.scale(px, px); c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fillStyle = PICK_EDGE; c.fill(); c.strokeStyle = PICK; c.lineWidth = 2; c.stroke(); c.beginPath(); c.arc(0, -2, 4, Math.PI, 0); c.stroke(); c.fillStyle = PICK; c.fillRect(-6, -2, 12, 8); c.restore(); };
    const way = (o: Wall | Route) => {
      if (o.lock) { shut(...o.pts[0]); return; }
      if (this.nodes) {
        for (const m of this.mids(o)) { c.beginPath(); c.arc(...m.p, 6 * px, 0, 7); c.fillStyle = "rgba(16,20,26,.75)"; c.fill(); c.strokeStyle = PICK; c.lineWidth = 1.5 * px; c.stroke(); c.beginPath(); c.moveTo(m.p[0] - 3 * px, m.p[1]); c.lineTo(m.p[0] + 3 * px, m.p[1]); c.moveTo(m.p[0], m.p[1] - 3 * px); c.lineTo(m.p[0], m.p[1] + 3 * px); c.stroke(); }
        o.pts.forEach((q, i) => { c.beginPath(); c.arc(...q, (i === this.node ? 11 : 8) * px, 0, 7); c.fillStyle = i === this.node ? "#fff" : PICK; c.fill(); c.strokeStyle = PICK_EDGE; c.lineWidth = 2 * px; c.stroke(); }); return;
      }
      if (!this.handles() || this.g.k === "turnway" || this.g.k === "sizeway" || this.g.k === "move") return;
      const h = this.handles()!, b = boxOf(o.pts); dashed(b); c.beginPath(); c.moveTo(h.rot[0], b[1] - 7 * px); c.lineTo(...h.rot); frame(); knob(...h.rot, true); knob(...h.scale, false);
    };
    if (this.inner) dashed(this.around(d.items.filter((i) => i.g === this.inner)));
    if (s.type === "items") {
      const l = d.items.filter((i) => s.ids!.includes(i.id)), ws = d.walls.filter((w) => s.walls?.includes(w.id)); if (!l.length && !ws.length) return;
      for (const w of ws) { c.beginPath(); w.pts.forEach((v, n) => (n ? c.lineTo(...v) : c.moveTo(...v))); if (w.closed) c.closePath(); c.lineJoin = "round"; frame(); }
      for (const i of l) { const z = itemSize(i); c.save(); c.translate(i.x, i.y); c.rotate(i.rot); c.beginPath(); c.rect((-z.w / 2) * i.s, (-z.h / 2) * i.s, z.w * i.s, z.h * i.s); frame(); c.restore(); }
      const free = { items: l.filter((i) => !i.lock), walls: ws.filter((w) => !w.lock) }; if (!free.items.length && !free.walls.length) return; const b = bounds(free); dashed(b); if (this.g.k === "spin" || this.g.k === "grow") return;
      const hw = (b[2] - b[0]) / 2, hh = (b[3] - b[1]) / 2, x = b[0] + hw, y = b[1] - 37 * px; c.beginPath(); c.moveTo(x, b[1] - 7 * px); c.lineTo(x, y); frame(); knob(x, y, true); knob(b[2] + this.gap(hw), b[3] + this.gap(hh), false);
    } else if (s.type === "item") {
      const i = d.items.find((x) => x.id === s.id), q = i && prop(i.def); if (!i || !q) return;
      const z = itemSize(i), hw = (z.w / 2) * i.s, hh = (z.h / 2) * i.s;
      c.save(); c.translate(i.x, i.y); c.rotate(i.rot);
      c.beginPath(); c.rect(-hw, -hh, hw * 2, hh * 2); if (i.lock) { frame(); c.restore(); shut(i.x, i.y); return; } c.moveTo(0, -hh); c.lineTo(0, -hh - 30 * px); frame();
      knob(0, -hh - 30 * px, true); knob(hw + this.gap(hw), hh + this.gap(hh), false); c.restore();
    } else if (s.type === "route") {
      const o = d.routes?.find((x) => x.id === s.id); if (!o) return;
      c.beginPath(); routeLine(o).forEach((v, n) => (n ? c.lineTo(...v) : c.moveTo(...v))); c.lineJoin = c.lineCap = "round"; frame(); way(o);
    } else if (s.type === "cross") {
      const o = this.selected() as Crossing | undefined; if (!o) return;
      c.save(); c.translate(o.x, o.y); c.rotate(o.ang); c.beginPath(); c.rect(-o.len / 2 - 0.1, -0.24, o.len + 0.2, 0.48); frame(); c.restore();
    } else if (s.type === "door") {
      const o = d.doors.find((x) => x.id === s.id), p = o && doorPose(o, d.walls); if (!p) return;
      c.save(); c.translate(p.x, p.y); c.rotate(p.ang); c.beginPath(); c.rect(-p.half - 0.12, -0.32, p.half * 2 + 0.24, 0.64); frame(); c.restore();
    } else {
      const o = d.walls.find((x) => x.id === s.id); if (!o) return;
      c.beginPath(); o.pts.forEach((v, n) => (n ? c.lineTo(...v) : c.moveTo(...v))); if (o.closed) c.closePath(); c.lineJoin = "round"; frame(); way(o);
    }
  }
  /** Maße während des Aufziehens: Räume plant man in Feldern. */
  private drawMeasure(c: CanvasRenderingContext2D) {
    const g = this.g; let b: Box | null = null, line = false;
    if (g.k === "reach") { const l = (this.live ?? this.doc).lights?.find((q) => q.id === g.orig.id); if (l) this.tag(c, `hell ${num(l.bright)}, dämmrig ${num(l.dim)} Felder`, l.x, l.y - 30 / this.view.z); return; }
    const way = g.k === "trace" ? g.pts : this.set.tool === "measure" ? this.track : [], r = this.doc.region;
    if (r && way.length > 1) { const n = lineLength(way), e = way[way.length - 1], t = tripOf(this.set.trip); this.tag(c, `${len(n * r.per)} ${UNIT[r.unit]}, ${t.trip.name}: ${travel(n, r, t.mph[1], t.hours)}`, e[0], e[1] - 12 / this.view.z); return; }
    if (r && g.k === "op") return;
    const round = g.k === "wall" && g.round ? g.pts : g.k === "op" && g.op.k === "poly" && this.set.groundMode === "circle" ? g.op.pts : null;
    if (round) { const q = boxOf(round); this.tag(c, `Durchmesser ${num(q[2] - q[0])} Felder`, (q[0] + q[2]) / 2, q[1]); return; }
    if (g.k === "wall" && !g.free) { b = wallBox({ id: "", pts: g.pts, closed: false, style: "stone" }); line = !g.rect; }
    else if (g.k === "op" && g.op.k === "poly") b = wallBox({ id: "", pts: g.op.pts, closed: false, style: "stone" });
    if (!b) return;
    const f = num, w = b[2] - b[0], h = b[3] - b[1];
    const t = line ? `${f(Math.hypot(w, h))} Felder` : `${f(w)} × ${f(h)} Felder`;
    this.tag(c, t, (b[0] + b[2]) / 2, b[1]);
  }
  private tag(c: CanvasRenderingContext2D, t: string, wx: number, wy: number) { t = tr(t);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.font = "700 16px 'Alegreya Sans', sans-serif";
    const m = c.measureText(t).width + 20, x = Math.max(m / 2 + 6, Math.min(this.size.w - m / 2 - 6, this.view.x + wx * this.view.z)), y = Math.max(24, this.view.y + wy * this.view.z - 24);
    c.fillStyle = PICK_EDGE; c.beginPath(); c.roundRect(x - m / 2, y - 14, m, 28, 6); c.fill(); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, x, y + 1);
  }
}

export function itemBox(i: Item): Box { const z = itemSize(i), c = Math.abs(Math.cos(i.rot)), s = Math.abs(Math.sin(i.rot)), w = ((z.w * c + z.h * s) * i.s) / 2, h = ((z.w * s + z.h * c) * i.s) / 2; return [i.x - w, i.y - h, i.x + w, i.y + h]; }

/** Neue Reihenfolge der Elemente oder null, wenn sich nichts ändert. */
export function restack(items: Item[], ids: Set<string>, to: Step): Item[] | null {
  const mine = items.filter((i) => ids.has(i.id)), rest = items.filter((i) => !ids.has(i.id)), touch = (o: Item) => mine.some((m) => layerOf(m) === layerOf(o) && hits(itemBox(m), itemBox(o)));
  let next: Item[] | null = null;
  if (to === "front") next = [...rest, ...mine];
  else if (to === "back") next = [...mine, ...rest];
  else {
    // Bezugspunkt ist das vorderste beziehungsweise hinterste ausgewählte Element
    const at = to === "up" ? items.lastIndexOf(mine[mine.length - 1]) : items.indexOf(mine[0]);
    const over = to === "up" ? items.slice(at + 1).find((o) => touch(o)) : items.slice(0, at).reverse().find((o) => touch(o)); if (!over) return null;
    const n = rest.indexOf(over) + (to === "up" ? 1 : 0); next = [...rest.slice(0, n), ...mine, ...rest.slice(n)];
  }
  // Was auf anderen Ebenen liegt, zählt nicht als Änderung
  const layers = new Set(mine.map(layerOf)), key = (l: Item[]) => l.filter((i) => layers.has(layerOf(i))).map((i) => i.id).join();
  return key(next) === key(items) ? null : next;
}

/** Lichter an ihren Lampen halten: mitbewegen, was sich bewegt hat, entfernen, was gelöscht ist. */
export function settle(prev: MapDoc, next: MapDoc): MapDoc {
  if (prev.items === next.items || !next.lights?.some((l) => l.item)) return next;
  const was = new Map(prev.items.map((i) => [i.id, i])), is = new Map(next.items.map((i) => [i.id, i])), old = new Set(prev.lights);
  return { ...next, lights: next.lights.flatMap((l) => {
    if (!l.item || !old.has(l)) return [l]; // neu gesetzt oder schon mitbewegt
    const a = was.get(l.item), b = is.get(l.item); if (!b) return a ? [] : [l];
    return a && (a.x !== b.x || a.y !== b.y) ? [{ ...l, x: l.x + b.x - a.x, y: l.y + b.y - a.y }] : [l];
  }) };
}
