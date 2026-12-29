import { defineConfig } from "vite";
// Relative Pfade: läuft unter /battlemap-werkstatt/ auf GitHub Pages wie auch lokal.
export default defineConfig({ base: "./", build: { target: "es2022" } });
