# Battlemap-Werkstatt

Web-App zum Zeichnen von Battlemaps und Dungeons für D&D, gedacht für iPhone, iPad (auch mit Apple Pencil) und Mac. Export für Foundry VTT v14.

**Test-URL:** https://svenbrencher.github.io/battlemap-werkstatt/

Einmalig nötig: *Settings → Pages → Build and deployment → Source: GitHub Actions*. Danach veröffentlicht jeder Push auf `main` automatisch.

## Bedienung

| Geste | Wirkung |
|---|---|
| Element aus der Bibliothek ziehen | legt es auf die Karte |
| Element antippen, dann Karte antippen | setzt es beliebig oft |
| Zwei Finger | verschieben und zoomen |
| Kurz mit zwei / drei Fingern tippen | rückgängig / wiederholen |
| Apple Pencil bei Boden und Wänden | der Stift zeichnet, ein Finger verschiebt |
| Leertaste oder rechte Maustaste + Ziehen | verschieben |
| ⌘Z, ⇧⌘Z, ⌘D, R, Entf | rückgängig, wiederholen, duplizieren, drehen, löschen |

Karten liegen im Browser des jeweiligen Geräts. Zum Sichern und für den Gerätewechsel gibt es die Kartendatei (*Exportieren → Kartendatei sichern*).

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
| `src/presets.ts` | Vorgaben und Beispielkarten |
| `src/foundry.ts` | Szenendaten für Foundry |

## Fahrplan

1. **Editor**: steht.
2. **Bibliothek**: Sprite-Sheets (z. B. aus Firefly) importieren und automatisch zerlegen, Kartenstile, Favoriten.
3. **Prompts**: Firefly-Prompt im Grundstil erzeugen; optional direkte Bilderzeugung.
4. **Ausbau**: Regionalkarten, Licht, Möbel als Foundry-Tiles, Geräte-Sync.
