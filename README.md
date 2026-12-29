# Battlemap-Werkstatt

Web-App zum Zeichnen von Battlemaps und Dungeons für D&D, gedacht für iPhone, iPad (auch mit Apple Pencil) und Mac. Export für Foundry VTT v14.

**Test-URL:** https://svenbrencher.github.io/battlemap-werkstatt/

Einmalig nötig: *Settings → Pages → Build and deployment → Source: GitHub Actions*. Danach veröffentlicht jeder Push auf `main` automatisch.

## Bedienung

| Geste | Wirkung |
|---|---|
| Element aus der Bibliothek ziehen | legt es auf die Karte |
| Element antippen, dann Karte antippen | setzt es beliebig oft |
| Gerade gesetztes Element noch einmal antippen | wählt es aus, statt ein zweites zu setzen |
| Zwei Finger | verschieben und zoomen |
| Kurz mit zwei / drei Fingern tippen | rückgängig / wiederholen |
| Apple Pencil bei Boden und Wänden | der Stift zeichnet, ein Finger verschiebt |
| Leertaste oder rechte Maustaste + Ziehen | verschieben |
| ⌘Z, ⇧⌘Z, ⌘D, R, Entf | rückgängig, wiederholen, duplizieren, drehen, löschen |

Karten liegen im Browser des jeweiligen Geräts. Zum Sichern und für den Gerätewechsel gibt es die Kartendatei (*Exportieren → Kartendatei sichern*).

## Eigene Elemente

*Elemente → Eigene → Importieren* zerlegt ein Bild mit mehreren Objekten in einzelne Bibliothekselemente. Am besten klappt es mit einfarbig magentafarbenem Hintergrund; Weiß, Grau und Transparenz gehen auch. Den passenden Prompt baut der Dialog aus einer Objektliste. Gute Ergebnisse lieferte Gemini (Nano Banana 2) in Firefly mit neun Objekten pro Bild; Firefly Image 5 hielt die Draufsicht nicht ein. Stimmt die Anzahl der erkannten Elemente mit der Liste überein, übernimmt die Werkstatt die Namen in Leserichtung.

Sets liegen wie Karten im Browser des Geräts. *Set bearbeiten → Set als Datei sichern* und *Datei öffnen* auf dem Startbildschirm bringen sie auf ein anderes Gerät. Kartendateien enthalten die eigenen Elemente, die auf der Karte liegen.

## Entwicklung

```sh
npm install
npm run dev     # lokal starten
npm test        # Geometrie und Foundry-Export prüfen
npm run build
```

| Datei | Inhalt |
|---|---|
| `src/types.ts` | Datenmodell einer Karte; Einheit ist ein Rasterfeld |
| `src/editor.ts` | Kamera, Gesten, Werkzeuge, Verlauf |
| `src/render.ts` | Untergrund, Wände, Türen, Elemente; gilt für Anzeige und Export |
| `src/textures.ts`, `src/props.ts` | Bodenbeläge und Bibliothek, vollständig im Code gezeichnet |
| `src/slice.ts` | Freistellen und Zerlegen von Sprite-Sheets, ohne DOM |
| `src/sheet.ts`, `src/prompts.ts` | Import-Dialog und Firefly-Prompt |
| `src/assets.ts`, `src/store.ts` | eigene Elemente, Favoriten, Speicher |
| `src/presets.ts` | Vorgaben und Beispielkarten |
| `src/foundry.ts` | Szenendaten für Foundry |

## Fahrplan

1. **Editor**: steht.
2. **Bibliothek**: steht. Sprite-Sheet-Import, eigene Sets, Favoriten, Kartenstile, Prompt-Vorlage.
3. **Prompts**: optional direkte Bilderzeugung aus der App.
4. **Ausbau**: Regionalkarten, Licht, Möbel als Foundry-Tiles, Geräte-Sync.
