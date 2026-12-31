import { language } from "../shared/i18n";

/** Namen würfeln. Diese Bausteine stehen absichtlich nicht in der Sprachdatei. */
const NAMES: Record<string, [string[], string[]]> = {
  "t-title": [["Das Land ", "Die Küste ", "Die Marken ", "Das Reich "], ["der Nebel", "der tausend Türme", "am Rand der Welt", "des alten Königs", "der stillen Wasser", "unter dem Drachenmond"]],
  "t-realm": [["Al", "Bren", "Cor", "Dun", "Eld", "Fal", "Gar", "Hal", "Ker", "Mor", "Nor", "Sil", "Tar", "Val"], ["dor", "mark", "heim", "wyn", "andria", "gard", "thal", "oria", "reich", "mund"]],
  "t-land": [["Schatten", "Silber", "Wolfs", "Nebel", "Raben", "Donner", "Eisen", "Grau", "Drachen", "Dorn", "Winter", "Flüster"], ["wald", "berge", "höhen", "moor", "heide", "forst", "zinnen", "hügel", "grate", "senke"]],
  "t-water": [["Perlen", "Nebel", "Sturm", "Mond", "Kraken", "Silber", "Schwarz", "Gischt", "Salz", "Tränen"], ["meer", "bucht", "see", "sund", "fluss", "golf", "wasser", "fjord"]],
  place: [["Birken", "Hohen", "Alten", "Raben", "Stein", "Fähr", "Königs", "Eber", "Linden", "Grau", "Salz", "Wind", "Eichen", "Falken"], ["furt", "feld", "burg", "dorf", "brück", "hafen", "wacht", "grund", "tor", "stein", "rode", "stett"]],
};
/** Zusammengesetzte Namen lassen sich nicht Stück für Stück übersetzen, darum hat Englisch eigene. */
const ENGLISH: typeof NAMES = {
  "t-title": [["The Land ", "The Coast ", "The Marches ", "The Realm "], ["of Mists", "of a Thousand Towers", "at the Edge of the World", "of the Old King", "of Still Waters", "under the Dragon Moon"]],
  "t-realm": [NAMES["t-realm"][0], ["dor", "mark", "heim", "wyn", "andria", "gard", "thal", "oria", "land", "mouth"]],
  "t-land": [["Shadow", "Silver", "Wolf", "Mist", "Raven", "Thunder", "Iron", "Grey", "Dragon", "Thorn", "Winter", "Whisper"], ["wood", " Mountains", " Heights", "moor", " Heath", " Forest", " Peaks", " Hills", " Ridge", " Hollow"]],
  "t-water": [["Pearl ", "Mist ", "Storm ", "Moon ", "Kraken ", "Silver ", "Black ", "Salt "], ["Sea", "Bay", "Lake", "Sound", "River", "Gulf", "Water", "Fjord"]],
  place: [["Birch", "High", "Old", "Raven", "Stone", "Ferry", "King's ", "Boar", "Linden", "Grey", "Salt", "Wind", "Oak", "Falcon"], ["ford", "field", "burgh", "ton", "bridge", "haven", "watch", "bottom", "gate", "stone", "stead", "mere"]],
};
export function rollName(kind: string): string { const all = language().code === "de" ? NAMES : ENGLISH, [a, b] = all[kind] ?? all.place, r = (l: string[]) => l[Math.floor(Math.random() * l.length)]; return r(a) + r(b); }
