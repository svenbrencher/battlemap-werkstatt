/** Themen als Starthilfe. Neun Objekte, benannt nach ihrer Oberseite: So hielten Bildmodelle Draufsicht und Abstand am besten ein.
 * Reihenfolge = Leserichtung im Bild, so ordnet der Import die Namen zu. */
export const THEMES: { name: string; items: string[] }[] = [
  { name: "Taverne", items: ["Runde Tischplatte mit drei Bierkrügen", "Lange rechteckige Tischplatte", "Holzhocker mit runder Sitzfläche", "Schmale Sitzbank", "Liegendes Bierfass", "Runder Fassdeckel mit Eisenring", "Teller mit gebratenem Schwein", "Ausgebreitetes Bärenfell", "Liegende Laute"] },
  { name: "Krypta", items: ["Rechteckiger Sarkophagdeckel mit Kreuzrelief", "Offener Holzsarg mit Skelett", "Runde Altarplatte mit Runen", "Liegende zerbrochene Säule", "Schädelhaufen", "Runde Feuerschale mit Glut", "Eiserne Truhe mit geschlossenem Deckel", "Zusammengerollte Kette", "Liegendes rostiges Schwert"] },
  { name: "Alchemielabor", items: ["Rechteckige Tischplatte mit Glaskolben", "Stapel alter Bücher", "Aufgeschlagenes Zauberbuch", "Runder Kupferkessel mit grünem Trank", "Schmales Regal mit Trankflaschen", "Mörser mit Stößel", "Ausgerollte Schriftrolle", "Kristallkugel auf Messingring", "Runder Pflanztopf mit Pilzen"] },
  { name: "Schmiede", items: ["Amboss auf rundem Holzblock", "Quadratischer Schmiedeofen mit Glut", "Liegender Blasebalg", "Runder Wasserbottich", "Rechteckige Werkbank mit Hämmern", "Runder Schleifstein", "Kohlehaufen", "Stapel Eisenbarren", "Liegendes Rundschild"] },
  { name: "Hafen", items: ["Leeres Ruderboot", "Ausgebreitetes Fischernetz", "Liegender Anker", "Aufgerolltes Tau", "Offene Kiste mit Fischen", "Geschlossene Holzkiste", "Rundes Fass mit Fischen", "Liegendes Steuerrad", "Hummerkorb"] },
  { name: "Lager & Wildnis", items: ["Zeltdach aus Leinwand", "Lagerfeuer mit Steinkreis", "Ausgebreitete Schlafrolle", "Liegender Rucksack", "Gestapeltes Brennholz", "Bemooster Felsen", "Runder Baumstumpf mit Axt", "Farnbusch", "Leerer Handkarren"] },
];

const WORDS = ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn"];
/**
 * Baut den Prompt. Bewusst ohne Verneinungen: Firefly malt gern genau das,
 * was man ausschließt. Statt „keine Schatten“ steht deshalb das gewünschte Licht darin.
 */
export function sheetPrompt(items: string[]): string {
  const n = items.length, cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols);
  return `Orthografische Draufsicht senkrecht von oben, wie Spielsteine auf einem Grundriss: ${WORDS[n] ?? n} einzelne Fantasy-Requisiten, von denen nur die Oberseite zu sehen ist. ${WORDS[rows][0].toUpperCase()}${WORDS[rows].slice(1)} Reihen zu ${n % cols ? "höchstens " : ""}${WORDS[cols]} Objekten, jedes klein und mittig in seinem eigenen Feld, rundum breiter leerer Abstand. Von links nach rechts, von oben nach unten: ${items.join(", ")}. Flaches, neutral weißes, schattenfreies Licht, natürliche Materialfarben. Durchgehend einfarbiger, glatter Hintergrund in reinem Magenta #FF00FF. Handgemalte Spielgrafik für Battlemaps, klare dunkle Konturen, einheitlicher Stil.`;
}
