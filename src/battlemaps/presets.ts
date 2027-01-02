import { tr } from "../shared/i18n";
import { gridFor, worldSize } from "./grid";
import { prop, type Category } from "./props";
import { smooth } from "./region";
import { uid, type DoorKind, type GridKind, type MapDoc, type Paint, type Pt, type RouteKind, type TerrainId, type Wall, type WallStyle } from "./types";
import { nearestOnWalls } from "./walls";

/** Hilfen, um die Beispielgrundrisse kompakt zu beschreiben. Entwurfsfläche: 24 × 16 Felder. */
class Plan {
  constructor(public doc: MapDoc, private ox: number, private oy: number) {}
  private at = (x: number, y: number): Pt => [x + this.ox, y + this.oy];
  floor(t: Paint, x: number, y: number, w: number, h: number) { this.doc.ground.push({ k: "poly", t, pts: [this.at(x, y), this.at(x + w, y), this.at(x + w, y + h), this.at(x, y + h)] }); return this; }
  area(t: Paint, ...p: Pt[]) { this.doc.ground.push({ k: "poly", t, pts: p.map((q) => this.at(...q)) }); return this; }
  brush(t: Paint, w: number, ...p: Pt[]) { this.doc.ground.push({ k: "stroke", t, w, pts: smooth(p).map((q) => this.at(...q)) }); return this; }
  wall(style: WallStyle, closed: boolean, ...p: Pt[]) { const w: Wall = { id: uid(), style, closed, pts: p.map((q) => this.at(...q)) }; this.doc.walls.push(w); return this; }
  room(t: Paint, style: WallStyle, x: number, y: number, w: number, h: number) { return this.floor(t, x, y, w, h).wall(style, true, [x, y], [x + w, y], [x + w, y + h], [x, y + h]); }
  door(x: number, y: number, kind: DoorKind = "door", len = 1) { const n = nearestOnWalls(this.doc.walls, this.at(x, y)); if (n) this.doc.doors.push({ id: uid(), wall: n.wall.id, seg: n.seg, pos: n.pos, len, kind, open: false }); return this; }
  way(kind: RouteKind, ...p: Pt[]) { (this.doc.routes ??= []).push({ id: uid(), kind, pts: p.map((q) => this.at(...q)), ...(kind === "river" ? { w: 2 } : {}) }); return this; }
  /** Ort mit Namen oder, bei „t-…“, reine Schrift. */
  name(def: string, label: string, x: number, y: number, s = 1, deg = 0) { this.put(def, x, y, deg, s); this.doc.items[this.doc.items.length - 1].label = tr(label); return this; }
  put(def: string, x: number, y: number, deg = 0, s = 1) { const d = prop(def)!, [X, Y] = this.at(x, y); this.doc.items.push({ id: uid(), def, layer: d.layer, x: X, y: Y, s, rot: (deg * Math.PI) / 180, flip: false }); return this; }
}
export interface Preset {
  id: string; name: string; text: string;
  base: TerrainId; paint: TerrainId; wall: WallStyle; floor: TerrainId; cat: Category; region?: boolean;
  build: (p: Plan) => void;
}

export const PRESETS: Preset[] = [
  { id: "dungeon", name: "Dungeon", text: "Gruft, Verlies, Tempelruine", base: "rock", paint: "flagstone", floor: "flagstone", wall: "stone", cat: "Bauteile", build: (p) => p
    .room("flagstone", "stone", 1, 2, 7, 6).room("flagstone", "stone", 10, 1, 12, 8).room("flagstone", "stone", 3, 11, 6, 4).room("flagstone", "stone", 14, 11.5, 8, 3.5)
    .floor("flagstone", 8, 4, 2, 2).wall("stone", false, [8, 4], [10, 4]).wall("stone", false, [8, 6], [10, 6])
    .floor("flagstone", 5, 8, 2, 3).wall("stone", false, [5, 8], [5, 11]).wall("stone", false, [7, 8], [7, 11])
    .floor("flagstone", 17, 9, 2, 2.5).wall("stone", false, [17, 9], [17, 11.5]).wall("stone", false, [19, 9], [19, 11.5])
    .door(8, 5, "double", 2).door(10, 5, "arch", 2).door(6, 8, "arch", 2).door(6, 11, "door", 1).door(18, 9, "grate", 2).door(18, 11.5, "arch", 2).door(22, 5, "secret", 1)
    .brush("water", 2.4, [15, 5], [17, 5.2])
    .put("pillar", 12.5, 2.5).put("pillar", 19.5, 2.5).put("pillar", 12.5, 7.5).put("pillar", 19.5, 7.5).put("altar", 20.5, 5, 90)
    .put("sarcophagus", 2.5, 4).put("sarcophagus", 4.5, 4).put("sarcophagus", 6.5, 4).put("rubble", 2, 7).put("bones", 6, 6.8, 30)
    .put("stairs", 4, 13).put("barrel", 8.4, 14.3).put("chest", 21, 13.3, 90).put("gold", 19.8, 13.7).put("web", 15, 12.6)
    .put("k-skeleton", 13.5, 5.5).put("k-skeleton", 18.5, 3.5) },
  { id: "cave", name: "Höhle", text: "Unterreich, Mine, Drachenhort", base: "rock", paint: "cave", floor: "cave", wall: "cave", cat: "Gelände", build: (p) => p
    .brush("cave", 6.5, [4, 5], [6, 4.5], [7.5, 6]).brush("cave", 3, [7, 6], [11, 8.5], [14, 7.5]).brush("cave", 8.5, [16, 7], [18.5, 8.5]).brush("cave", 4.5, [5, 12.5], [8, 13]).brush("cave", 2.4, [6, 7], [5.5, 10], [6, 12]).brush("cave", 2.6, [8, 13], [12, 13.5], [16, 11])
    .brush("water", 3, [18, 5.5], [20, 7.5], [19.5, 10]).brush("chasm", 1.7, [9.5, 7.2], [11.4, 9.2])
    .put("stalagmite", 3, 3.4).put("stalagmite", 14, 5.2).put("stalagmite", 7.8, 14.2).put("mushrooms", 5.4, 6.6).put("mushrooms", 16.4, 10.6, 60).put("mushrooms", 4, 13.4).put("crystal", 6.8, 3.4).put("crystal", 15.4, 4.4, 40).put("rock-s", 12.4, 13.4).put("rock-l", 3.2, 6.2, 20)
    .put("web", 8.4, 5).put("bones", 14.6, 9.4, 40).put("gold", 16, 7).put("k-spider", 6, 5) },
  { id: "city", name: "Stadt", text: "Gassen, Hafen, Marktplatz", base: "cobble", paint: "cobble", floor: "planks", wall: "stone", cat: "Gegenstände", build: (p) => p
    .floor("water", -30, 13, 84, 40).floor("planks", -30, 12, 84, 1).floor("planks", 9, 13, 2, 3)
    .room("planks", "stone", 1, 1, 6, 5).room("planks", "stone", 17, 1, 6, 4.5).room("planks", "wood", 1, 7.5, 5, 3.5).room("planks", "wood", 18, 7, 5, 4)
    .door(4, 6).door(2.2, 6, "window").door(20, 5.5, "double", 2).door(6, 9).door(18, 9).door(7, 2.5, "window").door(17, 3, "window")
    .put("fountain", 12, 5.5).put("cart", 9.2, 10, 15).put("crates", 15, 10).put("barrels", 13, 11.2).put("boat", 13.2, 14.4, 80).put("sacks", 16.6, 11.2)
    .put("bed", 2, 2.5).put("table-s", 5, 2.6).put("bar", 20, 2.2).put("shelf", 20, 1.4).put("crate", 2, 8.6).put("crate", 3, 8.4, 12).put("table", 20.6, 10, 0).put("well", 8.5, 2.5).put("tree-birch", 14.8, 2.2)
    .put("k-guard", 9, 6.5).put("k-npc", 14.4, 7.5).put("k-hero", 11, 8.8) },
  { id: "interior", name: "Innenraum", text: "Taverne, Villa, Magierturm", base: "grass", paint: "planks", floor: "planks", wall: "stone", cat: "Inneneinrichtung", build: (p) => p
    .floor("dirt", 10, 14, 2, 14).room("planks", "stone", 3, 2, 13, 12).room("flagstone", "stone", 16, 2, 5, 5).room("planks", "stone", 16, 7, 5, 7)
    .door(11, 14, "double", 2).door(16, 4.5).door(16, 10.5).door(3, 5, "window").door(3, 10, "window").door(21, 10, "window").door(6, 14, "window")
    .put("hearth", 9.5, 2.65).put("bar", 14.4, 5, 90).put("shelf", 15.6, 5, 90)
    .put("table-round", 5.5, 5.5).put("chair", 5.5, 4.4).put("chair", 6.6, 5.5, 90).put("chair", 5.5, 6.6, 180).put("chair", 4.4, 5.5, 270)
    .put("table-round", 5.5, 10.8).put("chair", 5.5, 9.7).put("chair", 6.6, 10.8, 90).put("chair", 4.4, 10.8, 270)
    .put("table", 10.5, 9).put("bench", 10.5, 8.2).put("bench", 10.5, 9.8, 180).put("rug", 10.2, 5.4)
    .put("barrel", 20.4, 2.7).put("barrel", 20.4, 3.6).put("crate", 19.4, 2.7).put("cauldron", 17.6, 5.9).put("sacks", 17, 2.8).put("bed", 20.4, 8.2).put("bed", 18.6, 8.2).put("wardrobe", 18, 13.6, 180).put("chest", 20.4, 12.6, 90)
    .put("tree-oak", 1, 14.5).put("bush", 22.3, 4.4).put("tree-birch", 23, 13.4).put("bush", 7.5, 15.1)
    .put("k-npc", 13.2, 5).put("k-hero", 9, 12.2) },
  { id: "wild", name: "Wildnis", text: "Wald, Fluss, Hochland", base: "grass", paint: "forest", floor: "dirt", wall: "hedge", cat: "Vegetation", build: (p) => p
    .brush("forest", 7, [1, 1], [5, 2], [3, 7]).brush("forest", 6, [20, 13], [23, 10], [24, 15]).brush("forest", 5, [2, 15], [6, 14.5])
    .brush("water", 2.7, [14, -14], [15.5, -4], [14, 1], [11.5, 5], [13, 9], [11, 13], [12, 18], [10, 30])
    .brush("dirt", 1.6, [-24, 8], [-6, 11], [0, 10.4], [6, 9.6], [12, 7.6], [18, 7], [24, 4.4], [34, 5], [48, 2]).floor("planks", 10.7, 6.7, 3.2, 1.9)
    .put("tree-oak", 2, 2).put("tree-oak", 5, 4.2, 70).put("tree-fir", 5.4, 1.2).put("tree-fir", 1.4, 5.4).put("tree-birch", 3.6, 7).put("tree-oak", 21.5, 12.4, 140).put("tree-fir", 19, 14.4).put("tree-fir", 23.2, 9.6).put("tree-birch", 23.4, 14.6).put("tree-oak", 3, 14.2, 200).put("tree-birch", 6.4, 13.6)
    .put("rock-l", 17.6, 2.4, 20).put("rock-s", 16, 3.4).put("rock-s", 9.6, 3.2, 70).put("bush", 8.4, 11.6).put("bush", 16.4, 9.6).put("reeds", 9.6, 13.2).put("reeds", 14.6, 10.4).put("log", 17.5, 11.4, 24).put("stump", 7.6, 5.6)
    .put("k-wolf", 18.6, 9).put("k-wolf", 20, 6.8) },
  { id: "camp", name: "Straße & Lager", text: "Hinterhalt, Handelsweg, Rastplatz", base: "grass", paint: "dirt", floor: "dirt", wall: "wood", cat: "Gegenstände", build: (p) => p
    .brush("dirt", 3, [-24, 11], [-6, 14], [0, 13], [7, 12.4], [14, 13.4], [24, 10.6], [34, 12], [48, 9]).brush("dirt", 6, [9, 5.4], [13.5, 5.6]).brush("dirt", 1.7, [12, 7], [12.6, 10], [12, 13])
    .put("campfire", 11.5, 5.5).put("tent", 7, 3.4, -20).put("tent", 15.8, 3.4, 24).put("tent", 7.4, 8, -70).put("log", 11.5, 7.6).put("cart", 17.5, 12.4, -8).put("crates", 16.2, 7.6).put("barrels", 14.4, 8.4, 20).put("sacks", 9.4, 7.8).put("weapons", 11.4, 2.6)
    .put("tree-oak", 2, 4).put("tree-fir", 2.4, 8).put("tree-autumn", 21.6, 5).put("tree-fir", 20.4, 1.6).put("tree-birch", 4, 1.2).put("tree-oak", 21.8, 14.8, 90).put("bush", 19, 8.6).put("bush", 4.4, 10.4).put("rock-l", 5.6, 15, 0).put("rock-s", 22.6, 8.6).put("stump", 19.4, 4)
    .put("palisade", 9, 0.9).put("palisade", 11, 0.9).put("palisade", 13, 0.9)
    .put("k-bandit", 12.8, 4.4).put("k-bandit", 9.8, 6.4).put("k-goblin", 13.4, 6.8).put("k-hero", 14.4, 13) },
  { id: "isles", name: "Küstenreich", text: "Inseln, Häfen, Seewege", region: true, base: "sea", paint: "plain", floor: "plain", wall: "stone", cat: "Orte", build: (p) => p
    .brush("plain", 7, [4.5, 5], [9, 4], [14, 5.4], [16, 8]).brush("plain", 5.5, [6, 8], [10.5, 9.6], [14.6, 11.4]).brush("plain", 3, [15.6, 5], [19, 3.4]).brush("steppe", 3.4, [12.6, 12], [15.6, 11.4]).brush("plain", 2.6, [20.6, 11.6], [21.4, 13.4]).brush("plain", 1.5, [19.4, 8.2], [19.8, 8.4]).brush("plain", 1.7, [3.4, 13.2], [4.6, 13.6])
    .brush("mount", 2.5, [6, 3.9], [9, 4.1], [11.4, 5.2]).brush("hills", 1.5, [12.4, 6.6], [13.4, 7.2]).brush("wood", 2.5, [5, 7.6], [7, 8.7]).brush("wood", 1.7, [15.8, 6.4], [17, 5.4]).brush("taiga", 1.5, [3.4, 4.4], [3.8, 6]).brush("hills", 1.2, [20.8, 12.6], [21, 13]).brush("marsh", 1.4, [10.6, 11.4], [11.4, 11.6])
    .way("river", [9.2, 5.6], [9.4, 7.2], [10.4, 8.6], [10.2, 10.4], [10.6, 13.2]).way("river", [12, 6.2], [11.8, 7.6], [10.4, 8.7])
    .way("road", [14.8, 12.7], [12.8, 10.6], [11, 8.9], [12.8, 8.4], [15.2, 8.2], [18.4, 3.6]).way("trail", [11, 8.9], [8.6, 7.4], [6, 6.2]).way("sail", [15.8, 13.9], [17.6, 14.2], [19.4, 13])
    .name("r-city", "Salzhafen", 14.8, 12.8).name("r-town", "Königsfurt", 11.2, 8.8).name("r-harbor", "Nordkap", 18.6, 3.6).name("r-castle", "Falkenwacht", 15.4, 8.1).name("r-tower", "Nebelturm", 5.8, 5.9).name("r-village", "Eichenrode", 7.6, 10.2).name("r-ruin", "Alt-Vardun", 21, 11.8).put("r-ship", 18.4, 15).put("r-serpent", 2.2, 10.6).put("r-compass", 22, 7.4)
    .name("t-title", "Die Küste der Nebel", 12, 0.9, 0.9).name("t-land", "Donnerzinnen", 9.4, 2.4, 0.9, 3).name("t-land", "Wolfswald", 4.6, 9.4, 0.8, -8).name("t-water", "Perlenmeer", 9.6, 15.1, 1.3).name("t-water", "Krakensund", 18.2, 10.4, 1, -14) },
  { id: "realm", name: "Binnenreich", text: "Königreich, Handelswege, Grenzen", region: true, base: "plain", paint: "wood", floor: "plain", wall: "stone", cat: "Orte", build: (p) => p
    .brush("mount", 3, [-16, 0], [-4, -1], [3, 1.4], [8, 0.8], [13, -2], [20, -8]).brush("hills", 2, [2, 4.4], [6, 3.8], [9.6, 3.2]).brush("wood", 4, [-12, 13], [-2, 12], [3, 12.4], [6, 14.4], [8, 20]).brush("wood", 2.6, [16.8, 6.4], [20, 5.4], [23, 6.4], [34, 5]).brush("steppe", 5, [17, 15], [23, 13], [36, 12]).brush("marsh", 1.8, [12.4, 10.4], [14.4, 11.2]).brush("sea", 2.4, [10.4, 7.2], [12.2, 7.4]).brush("taiga", 2.4, [14.6, 1.8], [18, 0.4], [26, -3])
    .way("river", [5.4, 2.6], [6.6, 5], [8.8, 6.6], [10.4, 7.1]).way("river", [12.4, 7.8], [13.2, 10], [13, 13], [14.6, 16.6], [14, 28])
    .way("road", [-12, 8.4], [-2, 8], [4, 8.4], [8, 9.2], [12.6, 9.2], [17, 9], [22, 10], [36, 9]).way("road", [8, 9.2], [9.4, 12.6], [11, 15], [11.4, 28]).way("trail", [4, 8.4], [4.2, 5.4], [3.4, 3]).way("trail", [17, 9], [18.4, 6], [19.4, 3.6]).way("border", [18.6, -10], [16.2, 2.6], [15.6, 6.2], [15.4, 12], [17, 16], [16, 28])
    .name("r-city", "Lindenburg", 8.4, 9.2).name("r-town", "Steinfurt", 17.6, 9).name("r-village", "Ebergrund", 3.6, 8.3).name("r-cave", "Eisenstollen", 3.4, 2.9).name("r-castle", "Rabentor", 12.6, 4.4).name("r-village", "Windrode", 10.4, 13.6).name("r-tower", "Mondwarte", 19.6, 3.3).name("r-battle", "Königsfall", 20.6, 11.4).name("r-stones", "Flüstersteine", 4.8, 11.6).put("r-compass", 22, 14.4, 0, 0.8)
    .name("t-realm", "Brenmark", 5.4, 6.4, 0.95).name("t-realm", "Valgard", 20.4, 8, 0.8, -4).name("t-land", "Grauzinnen", 8.2, 1.7, 0.95, -3).name("t-land", "Schattenforst", 2.8, 13.7, 0.85, 6).name("t-water", "Silbersee", 11.4, 8.3, 0.75) },
  { id: "north", name: "Nordland", text: "Fjorde, Eis, weites Land", region: true, base: "sea", paint: "taiga", floor: "tundra", wall: "stone", cat: "Orte", build: (p) => p
    .brush("tundra", 12, [-20, -1], [-4, 0], [6, 1], [14, 0], [24, 1], [44, 0]).brush("taiga", 6, [-20, 5], [-3, 6], [4, 6.6], [9, 5]).brush("taiga", 5, [16, 5], [20, 7], [28, 8], [44, 7]).brush("plain", 3, [3, 9.6], [6.6, 9]).brush("waste", 3, [19, 10], [22.4, 11.4]).brush("tundra", 2, [11.4, 11.4], [12.8, 12.2]).brush("sea", 1.2, [11.8, 9], [11.4, 6], [12.6, 3.6], [12, 2]).brush("sea", 0.9, [6.4, 13], [7.6, 9.6], [7.4, 7])
    .brush("mount", 2.5, [-14, 1.6], [-2, 2.4], [4, 2.8], [8.6, 2]).brush("mount", 2.6, [15.4, 2.6], [19, 3.4], [23, 3], [36, 3.4])
    .way("river", [4.6, 4], [5.8, 5.8], [7.2, 7.2]).way("trail", [4, 9.4], [6, 6.6], [9, 6], [10.5, 6.6]).way("trail", [14.6, 6], [17.4, 6.6], [20.6, 10.6]).way("sail", [11.6, 7.2], [11.6, 9], [9.6, 11], [8.4, 13], [5.4, 12.2], [4.2, 10.9])
    .name("r-harbor", "Frosthafen", 10.5, 6.6).name("r-village", "Robbenwacht", 4, 9.4).name("r-camp", "Winterlager", 15, 5.8).name("r-volcano", "Aschenschlund", 21, 10.6).name("r-light", "Sturmlicht", 12.2, 11.6).name("r-stones", "Riesenkreis", 17.8, 1).put("r-ship", 8.4, 11.4).put("r-serpent", 16.4, 13.4).put("r-compass", 2.6, 14, 0, 0.8)
    .name("t-land", "Eiszähne", 5.4, 1.2, 1).name("t-land", "Wintertannen", 21, 6.2, 0.8, 6).name("t-water", "Gischtmeer", 16, 15, 1.4) },
];

export const SIZES = [
  { id: "s", name: "Klein", w: 24, h: 16 },
  { id: "m", name: "Mittel", w: 32, h: 22 },
  { id: "l", name: "Groß", w: 48, h: 32 },
];

export function createMap(preset: Preset, kind: GridKind, w: number, h: number, filled: boolean): MapDoc {
  const now = Date.now(), grid = gridFor(kind, w, h);
  const on = () => ({ visible: true, locked: false });
  const doc: MapDoc = { version: 1, id: uid(), name: tr(preset.name), preset: preset.id, created: now, updated: now, grid, base: preset.base, ground: [], walls: [], doors: [], items: [], layers: { ground: on(), static: on(), objects: on(), creatures: on() } };
  if (preset.region) Object.assign(doc, { region: { per: 10, unit: "km", bar: true }, routes: [] });
  if (filled) {
    const s = worldSize(grid);
    // Auf ganze Felder gerundet, damit der Grundriss im Raster sitzt
    preset.build(new Plan(doc, Math.round((s.w - 24) / 2), Math.round((s.h - 16) / 2)));
    // Was auf kleineren Karten außerhalb läge, wäre später nicht mehr greifbar
    doc.items = doc.items.filter((i) => i.x > 0 && i.y > 0 && i.x < s.w && i.y < s.h);
  }
  return doc;
}
