/** Themen als Starthilfe. Reihenfolge = Leserichtung im Bild, so ordnet der Import die Namen zu. */
export const THEMES: { name: string; items: string[] }[] = [
  { name: "Taverne", items: ["Runder Holztisch mit Bierkrügen", "Langer Holztisch", "Holzstuhl", "Holzbank", "Liegendes Bierfass", "Stehendes Fass", "Kerzenleuchter", "Gebratenes Schwein auf Platte", "Kochkessel", "Mehlsack", "Bärenfell-Teppich", "Laute"] },
  { name: "Krypta", items: ["Steinsarkophag", "Offener Holzsarg", "Runder Opferaltar", "Zerbrochene Säule", "Schädelhaufen", "Feuerschale", "Urne", "Eiserne Truhe", "Kettenhaufen", "Verfallener Grabstein", "Ritualkreis aus Kerzen", "Rostiges Schwert"] },
  { name: "Alchemielabor", items: ["Labortisch mit Glaskolben", "Bücherstapel", "Aufgeschlagenes Zauberbuch", "Kupferkessel", "Destillierapparat", "Kristallkugel auf Ständer", "Regal mit Tränken", "Mörser mit Stößel", "Schriftrollen", "Käfig", "Globus", "Topfpflanze mit Pilzen"] },
  { name: "Schmiede", items: ["Amboss auf Baumstumpf", "Schmiedeofen mit Glut", "Blasebalg", "Wasserbottich", "Werkbank mit Hämmern", "Schleifstein", "Schwertständer", "Rüstungspuppe", "Kohlehaufen", "Eisenbarren", "Rundschild", "Werkzeugkiste"] },
  { name: "Hafen", items: ["Ruderboot", "Fischernetz", "Anker", "Aufgerolltes Tau", "Fischkiste", "Holzkran", "Stapel Kisten", "Fass mit Fischen", "Laterne", "Steuerrad", "Hummerkorb", "Segeltuchrolle"] },
  { name: "Lager & Wildnis", items: ["Zweipersonenzelt", "Lagerfeuer mit Steinkreis", "Schlafrolle", "Rucksack", "Holzstapel", "Kochtopf am Dreibein", "Bemooster Felsen", "Baumstumpf mit Axt", "Farnbusch", "Umgestürzter Stamm", "Handkarren", "Wegweiser"] },
];

const WORDS = ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn"];
/**
 * Baut den Prompt für Adobe-Modelle. Bewusst ohne Verneinungen: Firefly malt gern genau das,
 * was man ausschließt. Statt „keine Schatten“ steht deshalb das gewünschte Licht darin.
 */
export function sheetPrompt(items: string[]): string {
  const n = items.length, cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols);
  return `Übersichtstafel mit genau ${WORDS[n] ?? n} einzelnen Fantasy-Requisiten in ${WORDS[rows]} Reihen zu ${n % cols ? "höchstens " : ""}${WORDS[cols]} Objekten, jedes Objekt frei stehend mit breitem Abstand zu allen Nachbarn und zum Bildrand. Reihenfolge von links nach rechts, von oben nach unten: ${items.join(", ")}. Strenge orthografische Draufsicht, senkrecht von oben. Flaches, gleichmäßiges, schattenfreies Licht. Durchgehend einfarbiger, glatter Hintergrund in reinem Magenta #FF00FF. Handgemalte Spielgrafik für Battlemaps, klare dunkle Konturen, gedeckte Erdfarben, einheitlicher Maßstab und einheitlicher Stil.`;
}
