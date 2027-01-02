import type { Item } from "./types";

/*
 * Gliederung der Bibliothek. Ablage und Unterablage sagen, was ein Element ist; es liegt an genau einer Stelle.
 * Themen sagen, wo es vorkommt; davon hat es beliebig viele. Namen von Unterablagen sind darum eindeutig.
 */
type Layer = Item["layer"];
export const SUBS: Record<string, string[]> = {
  Bauteile: ["Treppen und Leitern", "Säulen und Statuen", "Brunnen und Becken", "Brücken und Stege", "Zäune und Barrikaden", "Kamine und Öfen", "Gräber und Grüfte", "Trümmer"],
  Inneneinrichtung: ["Tische", "Sitzmöbel", "Betten", "Schränke und Regale", "Theken und Ladeneinrichtung", "Teppiche und Vorhänge", "Wandschmuck", "Bad und Waschen"],
  Beleuchtung: ["Fackeln und Feuerschalen", "Kerzen und Leuchter", "Laternen", "Feuerstellen", "Magisches Licht"],
  Gegenstände: ["Behälter", "Küche und Haushalt", "Speisen und Getränke", "Waffen und Rüstungen", "Werkzeug", "Bücher und Schriften", "Messen und Sternkunde", "Alchemie", "Schätze", "Instrumente und Spiele", "Reise und Lager", "Kerker und Folter"],
  Vegetation: ["Laubbäume", "Nadelbäume", "Palmen und Exoten", "Tote Bäume und Stümpfe", "Büsche und Hecken", "Blumen und Kräuter", "Pilze", "Wasserpflanzen", "Feldfrüchte"],
  Gelände: ["Felsen", "Höhlenformen", "Kristalle und Erze", "Eis und Schnee", "Lava und Spalten", "Spuren und Überreste"],
  Fahrzeuge: ["Karren und Wagen", "Kutschen und Schlitten", "Boote", "Schiffe und Schiffsteile", "Luftschiffe", "Belagerungsgerät"],
  "Fallen und Magie": ["Fallen", "Hebel und Mechanik", "Magische Kreise und Runen", "Portale", "Zaubereffekte", "Kultobjekte"],
  Kreaturen: ["Spielfiguren", "Volk und Handwerk", "Adel und Hof", "Wachen und Militär", "Banditen und Piraten", "Kulte und Magie", "Orks und andere Völker", "Goblinoide", "Haus- und Reittiere", "Wilde Tiere", "Vögel und Fledermäuse", "Reptilien und Amphibien", "Wassertiere", "Insekten und Spinnen", "Dinosaurier", "Untote", "Drachen und Kobolde", "Unholde", "Riesen", "Monstrositäten", "Aberrationen", "Celestische", "Elementare", "Feenwesen", "Konstrukte", "Pflanzenwesen", "Schlicke", "Schwärme"],
};
export const CATEGORIES = Object.keys(SUBS);
const CAT_OF = new Map(Object.entries(SUBS).flatMap(([c, l]) => l.map((s) => [s, c] as const)));
export const catOf = (sub: string) => CAT_OF.get(sub);
export const LAYERS: Record<string, Layer> = { Bauteile: "static", Vegetation: "static", Gelände: "static", Kreaturen: "creatures" };

export const THEMES: [string, [string, string][]][] = [
  ["Stadt und Dorf", [["taverne", "Taverne"], ["kueche", "Küche"], ["schlaf", "Schlafzimmer"], ["markt", "Marktplatz"], ["laden", "Laden"], ["schmiede", "Schmiede"], ["werkstatt", "Werkstatt"], ["lager", "Lagerhaus"], ["hafen", "Hafen"], ["hof", "Stall und Bauernhof"], ["bad", "Badehaus"], ["kanal", "Kanalisation"], ["gilde", "Diebesgilde"]]],
  ["Burg und Macht", [["ritter", "Rittersaal"], ["thron", "Thronsaal"], ["waffen", "Waffenkammer"], ["kaserne", "Kaserne"], ["kerker", "Kerker"], ["folter", "Folterkammer"], ["schatz", "Schatzkammer"], ["belagerung", "Belagerung"]]],
  ["Wissen und Magie", [["labor", "Labor"], ["biblio", "Bibliothek"], ["turm", "Magierturm"], ["ritual", "Beschwörungsraum"], ["stern", "Sternwarte"]]],
  ["Glaube und Tod", [["tempel", "Tempel"], ["kloster", "Kloster"], ["friedhof", "Friedhof"], ["gruft", "Gruft"], ["kult", "Kultstätte"], ["nekro", "Nekromantenversteck"]]],
  ["Wildnis", [["wald", "Waldlager"], ["druide", "Druidenhain"], ["hexe", "Hexenhütte"], ["sumpf", "Sumpf"], ["wueste", "Wüste"], ["eis", "Eis und Schnee"], ["gebirge", "Gebirgspass"], ["see", "Seefahrt"]]],
  ["Unter der Erde", [["hoehle", "Höhle"], ["mine", "Mine"], ["unterreich", "Unterreich"], ["zwerge", "Zwergenhalle"], ["hort", "Drachenhort"], ["nest", "Monsternest"]]],
  ["Andere Ebenen", [["feen", "Feenwelt"], ["hoelle", "Höllen und Abgrund"], ["schatten", "Schattenreich"]]],
];
const THEME_NAME = new Map(THEMES.flatMap((g) => g[1]));
export const themeName = (code: string) => THEME_NAME.get(code) ?? code;

/** Offizieller Kreaturentyp, wo ihn die Ablage nicht schon nennt. Nur für die Suche. */
export const SEARCH: Record<string, string[]> = {
  Goblinoide: ["Feenwesen", "Humanoide"], Spielfiguren: ["Humanoide"], "Volk und Handwerk": ["Humanoide"], "Adel und Hof": ["Humanoide"], "Wachen und Militär": ["Humanoide"], "Banditen und Piraten": ["Humanoide"], "Kulte und Magie": ["Humanoide"], "Orks und andere Völker": ["Humanoide"],
  "Haus- und Reittiere": ["Bestien"], "Wilde Tiere": ["Bestien"], "Vögel und Fledermäuse": ["Bestien"], "Reptilien und Amphibien": ["Bestien"], Wassertiere: ["Bestien"], "Insekten und Spinnen": ["Bestien"], Dinosaurier: ["Bestien"], Unholde: ["Dämonen", "Teufel"],
};

/** Die früheren Ablagen „Natur“, „Möbel“ und „Lampen“ gibt es nicht mehr. Eigene Elemente wandern beim Laden mit, gespeichert bleibt das Original. */
const OLD: Record<string, string> = { Möbel: "Inneneinrichtung", Lampen: "Beleuchtung" };
/** Frühere Namen. Sie gelten weiter als vorgegeben, damit daraus keine eigene Ablage wird. */
export const OLD_CATEGORIES = ["Natur", "Möbel", "Lampen"];
export const modernCat = (cat: string, name: string) => (cat === "Natur" ? (/fels|stein|stalag|stalak|kristall|erz|geröll|rock|stone|boulder|crystal|\bore\b|eis|höhle|cave/i.test(name) ? "Gelände" : "Vegetation") : OLD[cat] ?? cat);

/** Einordnung der Elemente, die es von Anfang an gab: Unterablage und Themen. */
export const PLACED: Record<string, [string, string]> = {
  pillar: ["Säulen und Statuen", "ritter thron tempel gruft bad"], stairs: ["Treppen und Leitern", "kerker gruft turm"], spiral: ["Treppen und Leitern", "turm ritter stern"], altar: ["Kultobjekte", "tempel kloster kult"], sarcophagus: ["Gräber und Grüfte", "gruft nekro"], grave: ["Gräber und Grüfte", "friedhof"], statue: ["Säulen und Statuen", "ritter thron tempel"], fountain: ["Brunnen und Becken", "markt"], well: ["Brunnen und Becken", "markt hof"], rubble: ["Trümmer", "hoehle gruft mine"], palisade: ["Zäune und Barrikaden", "hof"],
  "rock-s": ["Felsen", "hoehle gebirge wald"], "rock-l": ["Felsen", "hoehle gebirge wald"], stalagmite: ["Höhlenformen", "hoehle unterreich hort"], "tree-oak": ["Laubbäume", "wald druide"], "tree-birch": ["Laubbäume", "wald druide"], "tree-autumn": ["Laubbäume", "wald druide"], "tree-fir": ["Nadelbäume", "wald gebirge"], "tree-snow": ["Nadelbäume", "eis gebirge"], "tree-dead": ["Tote Bäume und Stümpfe", "sumpf friedhof hexe schatten"], bush: ["Büsche und Hecken", "wald druide"], stump: ["Tote Bäume und Stümpfe", "wald"], log: ["Tote Bäume und Stümpfe", "wald sumpf"], mushrooms: ["Pilze", "unterreich hoehle feen hexe"], crystal: ["Kristalle und Erze", "hoehle unterreich mine turm"], reeds: ["Wasserpflanzen", "sumpf"],
  "table-round": ["Tische", "taverne ritter stern"], table: ["Tische", "taverne ritter kaserne kloster"], "table-s": ["Tische", "taverne schlaf laden"], chair: ["Sitzmöbel", "taverne kueche schlaf biblio stern"], bench: ["Sitzmöbel", "taverne ritter kaserne bad"], bed: ["Betten", "schlaf taverne kaserne"], shelf: ["Schränke und Regale", "biblio turm labor kloster stern laden"], wardrobe: ["Schränke und Regale", "schlaf"], bar: ["Theken und Ladeneinrichtung", "taverne laden"], throne: ["Sitzmöbel", "thron"], rug: ["Teppiche und Vorhänge", "ritter thron schlaf laden"], hearth: ["Kamine und Öfen", "taverne ritter kueche"],
  chest: ["Behälter", "schatz schlaf gilde hort laden"], barrel: ["Behälter", "taverne lager hafen laden"], barrels: ["Behälter", "taverne lager hafen"], crate: ["Behälter", "lager hafen gilde laden"], crates: ["Behälter", "lager hafen gilde laden"], sacks: ["Behälter", "lager kueche hof laden"], campfire: ["Feuerstellen", "wald hoehle gebirge"], cauldron: ["Küche und Haushalt", "labor taverne kueche hexe"], anvil: ["Werkzeug", "schmiede zwerge"], tent: ["Reise und Lager", "wald belagerung"], cart: ["Karren und Wagen", "markt hof"], boat: ["Boote", "hafen see"], weapons: ["Waffen und Rüstungen", "waffen kaserne schmiede"], bones: ["Spuren und Überreste", "gruft hoehle nest nekro"], gold: ["Schätze", "schatz hort"], web: ["Spuren und Überreste", "hoehle gruft nest"],
  "l-torch": ["Fackeln und Feuerschalen", "kerker gruft ritter mine"], "l-stand": ["Fackeln und Feuerschalen", "ritter thron"], "l-floor": ["Laternen", "schlaf biblio stern laden"], "l-candles": ["Kerzen und Leuchter", "taverne biblio ritual kloster bad stern"], "l-candelabra": ["Kerzen und Leuchter", "ritter thron tempel"], "l-chandelier": ["Kerzen und Leuchter", "ritter thron taverne"], "l-hand": ["Laternen", "mine gilde"], "l-post": ["Laternen", "markt hafen"], "l-bowl": ["Fackeln und Feuerschalen", "tempel thron kult bad"], "l-coals": ["Feuerstellen", "folter schmiede"], "l-oil": ["Kerzen und Leuchter", "biblio wueste bad laden stern"], "l-paper": ["Laternen", "markt bad"], "l-fungi": ["Magisches Licht", "unterreich feen"], "l-crystal": ["Magisches Licht", "unterreich turm"], "l-orb": ["Magisches Licht", "turm labor stern"], "l-jar": ["Magisches Licht", "feen hexe"],
  "k-hero": ["Spielfiguren", ""], "k-guard": ["Wachen und Militär", "kaserne ritter kerker"], "k-npc": ["Volk und Handwerk", "markt taverne"], "k-cultist": ["Kulte und Magie", "kult ritual"], "k-bandit": ["Banditen und Piraten", "gilde wald"], "k-goblin": ["Goblinoide", "hoehle wald"], "k-orc": ["Orks und andere Völker", "gebirge belagerung"], "k-skeleton": ["Untote", "gruft nekro friedhof"], "k-zombie": ["Untote", "gruft nekro friedhof"], "k-wolf": ["Wilde Tiere", "wald eis"], "k-spider": ["Insekten und Spinnen", "hoehle nest"], "k-ogre": ["Riesen", "hoehle gebirge"], "k-dragon": ["Drachen und Kobolde", "hort"],
};

/** Themen, die als Tag an einem eigenen Element stehen. Der Vergleich gilt dem Namen, auf Deutsch oder in der Sprache der App. */
export function themesOf(tags: string[] | undefined, tr: (t: string) => string): string[] {
  if (!tags?.length) return []; const t = new Set(tags.map((x) => x.toLowerCase()));
  return [...THEME_NAME].filter(([, n]) => t.has(n.toLowerCase()) || t.has(tr(n).toLowerCase())).map((x) => x[0]);
}
