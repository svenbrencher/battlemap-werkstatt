# D&D-Werkstatt

Web-Apps für die Spielleitung bei D&D, gedacht für iPhone, iPad (auch mit Apple Pencil) und Mac.

**Adresse:** https://svenbrencher.github.io/dnd-werkstatt/

| Werkzeug | Ordner | Zweck |
|---|---|---|
| Battlemap-Werkstatt | `battlemaps/` | Dungeons, Schauplätze und Regionalkarten zeichnen, Export für Foundry VTT v14 |

Einmalig nötig: *Settings → Pages → Build and deployment → Source: GitHub Actions*. Danach veröffentlicht jeder Push auf `main` automatisch.

## Aufbau

- `src/shared/`: gemeinsame Grundlage mit Bedienelementen, Themes und Sprachen
- `src/hub/`: Startseite des Sets
- `src/battlemaps/`: Battlemap-Werkstatt

## Daten sichern

*Daten verwalten* auf der Startseite speichert alles in einer Datei: Karten, eigene Elemente, Böden, Stile und Einstellungen. Der Zugang zum Geräte-Sync ist nicht enthalten. Laden ergänzt den Bestand und löscht nichts. Bei Abweichungen wählst Du zwischen der neueren Fassung und der aus der Datei.

| Endung | Inhalt | Öffnen |
|---|---|---|
| `.DNDWbackup` | alles | *Daten verwalten → Sicherung laden* |
| `.DNDWmap` | eine Karte samt eigener Elemente und Bilder darauf | *Karte oder Set öffnen* in der Battlemap-Werkstatt |
| `.DNDWset` | ein Set eigener Elemente | *Karte oder Set öffnen* in der Battlemap-Werkstatt |

Innen sind alle drei JSON, Bilder stecken als Data-URL darin. Ältere `.json`-Dateien lassen sich weiter öffnen.

*App zurücksetzen* im selben Fenster löscht wahlweise nur die Einstellungen oder alles auf diesem Gerät. Das Repo des Geräte-Syncs bleibt unberührt.

### Regeln für Änderungen am Format

- Neue Felder sind freiwillig und haben beim Lesen eine Vorgabe. Dann bleibt die Version, wie sie ist.
- Kennungen von Elementen, Böden, Wänden, Wegen und Lichtern verschwinden nie und werden nie umbenannt.
- Geht es nicht ohne Bruch, steigt `version`, und die alte Fassung wird beim Lesen umgewandelt.
- `tests/fixtures/` enthält eingefrorene Dateien mit allem, was es bei ihrer Entstehung gab. `npx vitest run` meldet, wenn eine davon nicht mehr vollständig lädt. Diese Dateien nie neu erzeugen, nur weitere ergänzen.

## Neues Werkzeug

Ein neues Werkzeug braucht: `<name>/index.html`, `src/<name>/main.ts` (beginnt mit `startPage()`), einen Eintrag in `vite.config.ts`, in `TOOLS` (`src/hub/main.ts`) und in `PAGES` (`public/sw.js`), dazu `public/<name>/manifest.webmanifest` mit eigener `id`. Seine Daten kommen über einen Eintrag in `src/tools.ts` in Sicherung und Geräte-Sync.

Alle Werkzeuge teilen sich den Speicher des Browsers. Schlüssel in `localStorage` und Datenbanken brauchen deshalb je Werkzeug eigene Namen.

# Battlemap-Werkstatt

## Bedienung

| Geste | Wirkung |
|---|---|
| Element aus der Bibliothek ziehen | legt es auf die Karte |
| Element antippen, dann Karte antippen | setzt es beliebig oft |
| Gerade gesetztes Element noch einmal antippen | wählt es aus, statt ein zweites zu setzen |
| Zwei Finger | verschieben und zoomen |
| Kurz mit zwei / drei Fingern tippen | rückgängig / wiederholen |
| *Bearbeiten → Rahmen* oder *Lasso*, dann ziehen | wählt mehrere Elemente und Räume, um sie gemeinsam zu bewegen. Die Karte bleibt dabei stehen, am Mac geht es auch mit gedrückter Umschalttaste |
| Doppeltipp auf eine Wand oder einen Weg | zeigt die Punkte: ziehen verschiebt sie, am kleinen Plus entsteht ein neuer |
| Doppeltipp mit *Räume → Boden* in einen Raum | der ganze Raum bekommt diesen Boden |
| Apple Pencil bei Boden und Wänden | der Stift zeichnet, ein Finger verschiebt |
| Leertaste oder rechte Maustaste + Ziehen | verschieben |
| ⌘Z, ⇧⌘Z, ⌘D, R, Entf | rückgängig, wiederholen, duplizieren, drehen, löschen |
| ⌘G, ⇧⌘G | gruppieren, Gruppe auflösen |
| Bild auf, Bild ab, Pos1, Ende | eine Stufe nach vorn oder hinten, ganz nach vorn oder hinten |

Eine Stufe in der Reihenfolge springt über das nächste Element, das die Auswahl berührt. Ein Doppeltipp auf ein Element einer Gruppe öffnet sie: Dann bearbeitest Du es einzeln, ein Tipp daneben oder Esc schließt sie wieder. An den Griffen einer Gruppe drehst und skalierst Du alle Teile gemeinsam.

Räume samt Inhalt: eine Wand antippen und in der Leiste *Raum mit Inhalt auswählen*. Boden, Türen und Lichter kommen mit, *Boden mitnehmen* schaltet den Boden ab. *Als Vorlage sichern* legt eine Mehrfachauswahl unter *Elemente → Meine Vorlagen* ab. Dort lässt sie sich wie ein Element auf jede Karte setzen. Vorlagen von Regionalkarten erscheinen nur auf Regionalkarten.

Räume umbauen: Unter *Räume → Wände* legt *Hinzufügen* die gezeichnete Form an einen Raum an, *Abziehen* schneidet sie heraus. Mehrere ausgewählte Räume, die sich berühren, verbindet *Räume vereinen*. Den Ausschlag für Wandart und Boden gibt der größte Raum.

Geschosse: Der Knopf oben rechts auf der Karte legt Stockwerke, Keller oder weitere Dungeon-Ebenen an. Gezeichnet wird immer nur in einem, die Räume des Nachbargeschosses scheinen als Vorlage durch (blau darunter, gelb darüber). Ausgewählte Räume lassen sich in ein anderes Geschoss kopieren. *Alle Geschosse anordnen* zeigt sie nebeneinander. Der Export liefert alle übereinander in einer Szene mit Ebenen (Scene Levels, Foundry 14), je Geschoss eine Szene, alle nebeneinander in einer Szene oder nur das gezeigte.

Treppen: Der Schalter *Verbindet Geschosse* steht im Feld „Bearbeiten“, sobald ein Element ausgewählt ist und die Karte Geschosse hat. Solange ihn niemand anfasst, entscheidet der Name des Elements (Treppe, Stiege, Leiter, Falltür, Luke). *Automatisch* verbindet mit der Treppe, die im Nachbargeschoss an derselben Stelle liegt. In Foundry wird daraus eine Region mit „Change Level“.

Das Schloss in der Leiste sperrt ein Element, eine Wand oder einen Weg. Gesperrtes lässt sich auswählen, aber nicht bewegen, ändern oder löschen, und Rahmen und Lasso übergehen es.

*Bearbeiten → Bild einfügen* setzt ein einzelnes Bild, etwa ein transparentes PNG, auf die Karte und legt es in die Bibliothek. Am Mac geht auch Hineinziehen.

Unter *Ansicht* änderst Du die Kartengröße: An jeder Seite lassen sich Felder ansetzen oder wegnehmen. Dort und auf der Startseite wählst Du auch das Aussehen der App (Zwerge, Elfen, Halblinge, Tieflinge, Drow, Gnome oder automatisch nach Gerät).

Im Werkzeug *Licht* stellt ein Regler die Tageszeit ein. Sie bestimmt Helligkeit, Sättigung, Einfärbung sowie Länge und Richtung der Schatten; jeden Wert kannst Du von Hand ändern. Beim Export wählst Du, ob die Dunkelheit ins Bild kommt oder Foundry die Szene abdunkelt.

Lampen und Feuer bringen beim Setzen ihr Licht mit; es wandert mit dem Element und verschwindet mit ihm.

Unter *Ansicht* stellst Du ein, wie weich Geländearten ineinander übergehen.

Die Sprache wählst Du auf der Startseite oder unter *Ansicht*. Eingebaut sind Deutsch und Englisch. Für weitere Sprachen: Sprachdatei sichern, die rechte Seite übersetzen, `code` und `name` eintragen, wieder einlesen.

Karten liegen im Browser des jeweiligen Geräts. Andere Geräte bekommen sie über den Geräte-Sync oder als Kartendatei (*Exportieren → Kartendatei sichern*).

## Regionalkarten

Die Vorlagen Küstenreich, Binnenreich und Nordland legen Karten mit eigenen Werkzeugen an:

- **Gelände:** Beim Malen entstehen Küstenlinien, Bäume, Hügel und Berge von selbst. Sie weichen Wegen, Orten und Schrift aus.
- **Wege:** Flüsse, Straßen, Pfade, Grenzen und Seewege. Flüsse zeichnest Du von der Quelle zur Mündung. An Orten rasten die Enden ein, Straßen und Pfade auch aneinander. Wo sie sich treffen, entsteht eine Kreuzung. Über einen Fluss führt eine Straße als Brücke, ein Pfad als Furt. Tippe den Übergang an, um das zu ändern.
- **Orte:** Symbole von Dorf bis Steinkreis. Den Namen trägst Du in der Leiste am ausgewählten Ort ein.
- **Namen:** freie Schrift für Titel, Reiche, Landschaften und Gewässer, auf Wunsch gewürfelt.
- **Messen:** Strecke und Reisezeit zu Fuß, mit Reittier, Kutsche, Segelschiff, Ruderboot, Luftschiff oder Greif. Die Werte folgen der Tabelle „5e Travel Speeds“. Den Maßstab stellst Du unter *Ansicht* ein.

Beschriftungen und Straßen haben eigene Ebenen. Was ausgeblendet ist, fehlt auch im Export: So entsteht eine Karte ohne Namen für die Spielenden.

In Foundry übernimmt die Szene den Maßstab. Symbole und Schrift sind Teil des Bildes, und die Sicht der Tokens ist ausgeschaltet.

## Geräte-Sync

*Geräte-Sync einrichten* auf dem Startbildschirm verbindet das Gerät mit einem **privaten** GitHub-Repo, vorgeschlagen ist `battlemap-daten`. Nötig ist ein Fine-grained Token nur für dieses Repo mit „Contents: Read and write“. Der Schlüssel liegt im Browserspeicher des Geräts.

- Wurde dieselbe Karte auf zwei Geräten geändert, bleibt eine Fassung als Kopie mit Datum erhalten.
- Eine Änderung schlägt eine Löschung. Gelöschtes liegt im Repo unter `papierkorb`.
- Fehlende Daten gelten nie als gelöscht: Nach geleertem Browserspeicher kommt alles zurück, sobald das Gerät wieder verbunden ist.
- Favoriten werden nicht abgeglichen.

## Eigene Elemente

*Elemente → Importieren* zerlegt ein Bild mit mehreren Objekten in einzelne Bibliothekselemente. Am besten klappt es mit einfarbig magentafarbenem Hintergrund; Weiß, Grau und Transparenz gehen auch. Den passenden Prompt baut der Dialog aus einer Objektliste. Gute Ergebnisse lieferte Gemini (Nano Banana 2) in Firefly mit neun Objekten pro Bild; Firefly Image 5 hielt die Draufsicht nicht ein. Stimmt die Anzahl der erkannten Elemente mit der Liste überein, übernimmt die Werkstatt die Namen in Leserichtung.

Sets liegen wie Karten im Browser des Geräts. *Set bearbeiten → Set als Datei sichern* und *Karte oder Set öffnen* auf dem Startbildschirm bringen sie auf ein anderes Gerät. Kartendateien enthalten die eigenen Elemente, die auf der Karte liegen.

### Ablagen und Tags

Das Auswahlfeld links wechselt zwischen Überblick, vorgegebenen Ablagen, eigenen Ablagen und importierten Sets. Das Rastersymbol öffnet die ganze Bibliothek mit Suche und Sortierung. Unter *Aufräumen* verschiebst Du eigene Elemente in vorgegebene oder neue Ablagen, vergibst Tags, bearbeitest oder löschst sie. Eine eigene Ablage besteht, solange etwas darin liegt, und geht mit durch den Geräte-Sync.

### Eigene Böden

*Räume → Boden → Importieren* nimmt eine oder mehrere nahtlose Kacheln als PNG, JPG, WebP oder SVG. Du legst fest, wie viele Felder eine Kachel breit ist. Passen die Ränder vermutlich nicht zusammen, warnt der Dialog. Eigene Böden gibt es nur auf Battlemaps.

## Stile

Ein Stil gibt Elementen, Böden, Wänden und Türen einen anderen Look, etwa als 3D-Rendering oder Buntstiftskizze. Er gilt für die ganze App: Startbildschirm (*Stil*), *Ansicht* oder Bibliothek öffnen denselben Schalter. Was im gewählten Stil noch kein Bild hat, erscheint im Standard und trägt in der Auswahl ein Ausrufezeichen. Die Ablage *Ohne Bild in „…“* sammelt fehlende Elemente und Böden.

1. *Spritesheets ausgeben*: Stil und Umfang wählen, Bögen sichern, *Prompt kopieren*. Der Prompt gilt für alle Bögen. Nur Kartensymbole in Vorderansicht bekommen einen eigenen.
2. Mehrere Bögen zusammen in Gemini hochladen, etwa drei auf einmal, und den Prompt einfügen. Seitenverhältnis 4:3.
3. *Ergebnisse einlesen*: alle Bilder auf einmal wählen, prüfen, übernehmen. Die Werkstatt erkennt die Bögen von selbst.

Bodenmuster schneidet die Werkstatt aus und macht sie wieder nahtlos. Wandstreifen wiederholen sich entlang der Wand und werden an Ecken auf Gehrung geschnitten. Türblätter für Foundry übernehmen den Stil.

Der Stil-Prompt beschreibt nur Material, Farbe und Zeichenweise. Stile und Bilder gehen mit durch den Geräte-Sync, die Auswahl des Stils bleibt je Gerät. Die Wälder, Berge, Straßen und Küstenlinien der Regionalkarten sowie Geheimtüren haben keine Stile. Kartendateien enthalten keine Stilbilder.

Die *Farbstimmung* unter *Ansicht* (Pergament, Mondnacht, Düster) färbt dagegen eine einzelne Karte ein.

## Karte nach Foundry bringen

„Export erzeugen“ liefert ein Foundry-Paket: eine Datei mit Kartenbild, einem Bild je Möbelart, Wänden, Türen, Lichtern und Dunkelheit. Das Makro aus dem Exportfenster richtest Du einmal in Foundry ein. Es lädt die Bilder hoch und legt die Szene an.

Türen, Doppeltüren und Gitter bekommen ihr gezeichnetes Türblatt als Wandanimation mit. Beim Öffnen in Foundry schwingt es auf, ein Gitter versinkt. Im Kartenbild bleibt nur der Rahmen. Der Schalter „Türen in Foundry beweglich“ zeichnet sie stattdessen fest ins Bild.

Foundry kennt keine Wandhöhe. Halbhohe Wände und Eisenzäune sperren dort nur die Bewegung, Blick, Licht und Ton gehen hindurch.

## Entwicklung

```sh
npm install
npm run dev     # lokal starten
npm test        # Geometrie und Foundry-Export prüfen
npm run build
```

| Datei | Inhalt |
|---|---|
| `src/battlemaps/types.ts` | Datenmodell einer Karte; Einheit ist ein Rasterfeld |
| `src/battlemaps/editor.ts` | Kamera, Gesten, Werkzeuge, Verlauf |
| `src/battlemaps/render.ts` | Untergrund, Wände, Türen, Elemente; gilt für Anzeige und Export |
| `src/battlemaps/textures.ts`, `src/battlemaps/props.ts` | Bodenbeläge und Bibliothek, vollständig im Code gezeichnet |
| `src/battlemaps/slice.ts` | Freistellen und Zerlegen von Sprite-Sheets, ohne DOM |
| `src/battlemaps/sheet.ts`, `src/battlemaps/prompts.ts` | Import-Dialog und Firefly-Prompt |
| `src/battlemaps/assets.ts`, `src/battlemaps/store.ts` | eigene Elemente, Favoriten, Speicher |
| `src/battlemaps/library.ts`, `src/battlemaps/floors.ts` | Bibliothek mit Ablagen und Tags, Import von Bodenkacheln |
| `src/battlemaps/blend.ts` | weiche Übergänge zwischen Böden |
| `src/battlemaps/presets.ts` | Vorgaben und Beispielkarten |
| `src/shared/github.ts` | Abgleich mit dem Repo: Vergleich, Konflikte, GitHub-Aufrufe |
| `src/shared/sync.ts`, `src/battlemaps/sync.ts` | Geräte-Sync für das ganze Set und der Teil der Battlemap-Werkstatt |
| `src/shared/backup.ts`, `src/battlemaps/backup.ts` | Sicherungsdatei für das ganze Set und der Teil der Battlemap-Werkstatt |
| `src/shared/keep.ts` | dauerhafter Speicher und Erinnerung an die Sicherung |
| `src/battlemaps/region.ts`, `src/battlemaps/regionprops.ts` | Regionalkarten: Gelände, Wege, Schrift, Maßstab, Symbole |
| `src/battlemaps/ways.ts` | Kreuzungen, Brücken und Furten |
| `src/battlemaps/travel.ts` | Reisearten und Reisezeiten |
| `src/battlemaps/rooms.ts` | findet den Raum um einen Punkt |
| `src/battlemaps/levels.ts` | Geschosse: wechseln, anlegen, kopieren, anordnen |
| `src/battlemaps/stairs.ts` | Treppen zwischen Geschossen |
| `src/battlemaps/boards.ts` | Ansicht „Alle Geschosse“ |
| `src/battlemaps/bool.ts` | Räume vereinen, erweitern und ausschneiden |
| `src/battlemaps/parcel.ts` | Räume, Elemente und Boden als Paket: verschieben, drehen, verdoppeln, einsetzen |
| `src/battlemaps/templates.ts` | Objektvorlagen prüfen, speichern, zeichnen |
| `src/shared/themes.ts` | Farben der App |
| `src/battlemaps/resize.ts`, `src/battlemaps/sizeui.ts` | Kartengröße ändern |
| `src/battlemaps/sun.ts` | Tageszeit: Farbfilter und Schattenwurf |
| `src/battlemaps/lights.ts` | Lichtarten, Vorschau der Beleuchtung |
| `src/battlemaps/foundry.ts`, `src/battlemaps/exporting.ts` | Szenendaten und Foundry-Paket |
| `src/battlemaps/macro.ts` | Makro, das in Foundry läuft |

## Fahrplan

1. **Editor**: steht.
2. **Bibliothek**: steht. Sprite-Sheet-Import, eigene Sets, Favoriten, Kartenstile, Prompt-Vorlage.
3. **Prompts**: optional direkte Bilderzeugung aus der App.
4. **Ausbau**: Licht, Wandhöhe, Zäune, Möbel als Foundry-Tiles, Geräte-Sync, Regionalkarten, Gruppen, Ablagen, Lampen, eigene Böden und bewegliche Türen sind fertig.

## Texte und Sprachen im Code

Texte stehen auf Deutsch im Quelltext und sind zugleich der Schlüssel in `src/shared/lang/en.json`. `h()`, `toast()` und Kartenbeschriftungen schlagen sie dort nach, Namen aus Karten gehen als `raw()` unübersetzt hinein. Aus `${n} Elemente` wird der Schlüssel `{0} Elemente`. `npx vitest run` meldet jeden Text, der in `en.json` fehlt. Eine fest eingebaute Sprache braucht eine weitere JSON-Datei in `src/shared/lang/` und einen Eintrag in `BUILTIN` (`src/shared/i18n.ts`).
