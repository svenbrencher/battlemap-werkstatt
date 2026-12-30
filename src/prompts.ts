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

/* ---------- Stile ---------- */
export const STYLE_RENDER = "Realistisches, hochwertiges 3D-Rendering mit physikalisch korrekten Materialien. Holz mit sichtbarer Maserung, Kratzern und abgenutzten Kanten, geschmiedetes Eisen mit Hammerspuren und leichtem Rost, rauer Naturstein, gewebter Stoff mit Falten, dichtes Laub aus einzelnen Blättern. Natürliche, leicht gedämpfte Farben. Feine Schattierung nur innerhalb der Objekte, damit Tiefe entsteht. Keine gezeichneten Konturlinien.";
export const STYLE_PENCIL = "Handgezeichnete Buntstiftskizze aus einem Reisetagebuch. Lockere, leicht zittrige Zeichnung in dunkelbraunem Buntstift mit klarer, geschlossener Außenkontur, keine Striche darüber hinaus. Flächen mit sichtbaren, schräg geführten Strichlagen gefüllt, Schattierung durch dichtere Kreuzschraffur. Die Körnung von rauem Zeichenpapier erscheint nur innerhalb der Objekte, zwischen den Strichen scheint cremefarbenes Papier durch. Warme, gedeckte Farben. Jedes Objekt ist innerhalb seiner Kontur vollständig deckend.";

/** Prompt für einen Bogen. Er richtet sich an Nano Banana, das Anweisungen und Ausschlüsse zuverlässig befolgt. */
export function stylePrompt(style: string, o: { texts: string[]; cols: number; rows: number; regional: boolean; ref: boolean }): string {
  const n = o.texts.length, free = o.cols * o.rows - n, one = n === 1;
  return [
    `Wandle das ${o.ref ? "erste angehängte" : "angehängte"} Bild in einen neuen Grafikstil um. Es ist ein Bogen mit ${one ? "einem einzelnen Objekt" : `${n} einzelnen Objekten`} ${o.regional ? "einer Fantasy-Landkarte, gezeichnet in flacher Vorderansicht wie auf alten Karten" : "einer Fantasy-Battlemap in senkrechter Draufsicht"}${one ? "" : `, angeordnet in ${o.rows} ${o.rows === 1 ? "Reihe" : "Reihen"} zu ${o.cols} Feldern`}.${free ? ` ${free === 1 ? "Das letzte Feld unten rechts bleibt" : `Die letzten ${free} Felder unten rechts bleiben`} leer.` : ""}`,
    ...(o.ref ? ["Das zweite angehängte Bild zeigt den gewünschten Grafikstil. Übernimm daraus nur Materialien, Farbwelt und Zeichenweise, keine Objekte."] : []),
    "Behalte exakt bei: Anzahl, Reihenfolge, Position, Größe, Ausrichtung und Umriss jedes Objekts sowie das Seitenverhältnis 4:3. Ändere nur Material, Oberfläche und Zeichenweise.",
    `${one ? "Das Objekt" : "Die Objekte von links nach rechts, von oben nach unten"}:\n${o.texts.map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
    `Stil: ${style.trim()}`,
    o.regional ? "Kamera: Behalte die Vorderansicht jedes Symbols bei, ohne räumliche Drehung." : "Kamera: streng senkrecht von oben, orthografisch, ohne Perspektive. Es sind keine Seitenflächen zu sehen.",
    "Licht: weiches, gleichmäßiges Licht direkt von oben. Kein Schatten auf dem Hintergrund, kein Lichtschein um Flammen, Lampen oder Kristalle.",
    "Hintergrund: durchgehend einfarbig reines Magenta #FF00FF, ohne Verlauf, Struktur oder Spiegelung. Kein Magenta-Farbstich auf den Objekten.",
    "Keine Texte, Ziffern, Rahmen, Rasterlinien oder zusätzlichen Objekte.",
  ].join("\n\n");
}
