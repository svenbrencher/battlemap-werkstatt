import { defineConfig } from "vite";
// Jedes Werkzeug ist eine eigene Seite in einem eigenen Ordner. Relative Pfade: läuft unter /dnd-werkstatt/ wie auch lokal.
export default defineConfig({ base: "./", build: { target: "es2022", rolldownOptions: { input: { hub: "index.html", battlemaps: "battlemaps/index.html" } } } });
