import { dialog, h } from "./ui";

/*
 * Erscheinungsbild der App, benannt nach Völkern. Gilt je Gerät und berührt weder Karten noch Export.
 * Auswahlrahmen und Griffe auf der Karte bleiben in jedem Theme gleich, weil sie auf jedem Boden zu sehen sein müssen.
 */
export interface Theme {
  id: string; name: string; hint: string; light?: boolean;
  /** Tisch, Grund, Leisten, Knöpfe, Linien, Felder, Schrift, leise Schrift, Akzent, Schrift auf Akzent. */
  c: { table: string; deep: string; panel: string; raise: string; line: string; ink: string; text: string; soft: string; accent: string; on: string };
  /** Kopfleiste heller Themes. Sie bleibt dunkel, weil das iPhone dort immer weiße Statuszeichen zeigt. */
  bar?: [back: string, text: string, accent: string];
}
export const THEMES: Theme[] = [
  { id: "dwarf", name: "Zwerge", hint: "Granit und Mithril", c: { table: "#3a3d42", deep: "#24262a", panel: "#1f2124", raise: "#3a3e45", line: "#5b616b", ink: "#141517", text: "#eef0f2", soft: "#b4bac2", accent: "#8cc8f0", on: "#10202c" } },
  { id: "elf", name: "Elfen", hint: "Birkenlicht und Blattgrün", light: true, c: { table: "#d9e1e0", deep: "#e9efee", panel: "#f2f6f5", raise: "#d5e2de", line: "#a3b7b2", ink: "#ffffff", text: "#1b2a29", soft: "#48595a", accent: "#1b6049", on: "#ffffff" }, bar: ["#1b5542", "#ffffff", "#c9f0dd"] },
  { id: "halfling", name: "Halblinge", hint: "Pergament und Wein", light: true, c: { table: "#dccdb0", deep: "#efe4cd", panel: "#f4ebd9", raise: "#e5d5b7", line: "#b79f78", ink: "#fdf9ef", text: "#33241c", soft: "#5f4b3d", accent: "#86223a", on: "#ffffff" }, bar: ["#6a1e30", "#fff8ec", "#ffdca8"] },
  { id: "tiefling", name: "Tieflinge", hint: "Glut und dunkler Samt", c: { table: "#4a2a38", deep: "#331b27", panel: "#2a1520", raise: "#522f40", line: "#7b4b60", ink: "#1c0d15", text: "#f7ecef", soft: "#d3b3bf", accent: "#ff9d9d", on: "#35101a" } },
  { id: "drow", name: "Drow", hint: "Unterreich und Silberflieder", c: { table: "#2c2d55", deep: "#1f2040", panel: "#191a35", raise: "#34366a", line: "#545691", ink: "#101126", text: "#eeeefa", soft: "#b7b8dc", accent: "#c9b8ff", on: "#1d1540" } },
  { id: "gnome", name: "Gnome", hint: "Petrol und Messing, wie bisher", c: { table: "#24424a", deep: "#1b363e", panel: "#17303a", raise: "#2c4f58", line: "#41656d", ink: "#12292f", text: "#edf3f0", soft: "#b5cbc9", accent: "#ffd15c", on: "#12292f" } },
];
const KEY = "battlemap-theme", bright = () => matchMedia("(prefers-color-scheme: light)");
let choice = "dwarf"; try { choice = localStorage.getItem(KEY) ?? choice; } catch { /* ohne Speicher gilt der Standard */ }
const find = (id: string) => THEMES.find((t) => t.id === id);
/** Gewählt ist ein Volk oder "auto": tagsüber Elfen, nachts Zwerge, je nach Einstellung des Geräts. */
export const themeName = () => (choice === "auto" ? "Automatisch" : theme().name);
export const theme = (): Theme => find(choice === "auto" ? (bright().matches ? "elf" : "dwarf") : choice) ?? THEMES[0];

export function applyTheme() {
  const t = theme(), s = document.documentElement.style, [bar, bt, ba] = t.bar ?? [t.c.panel, t.c.text, t.c.accent];
  for (const [k, v] of Object.entries({ ...t.c, bar, "bar-text": bt, "bar-accent": ba, status: t.bar ? bar : "transparent", shade: t.light ? "60 48 36" : "6 10 14", weave: t.light ? "40 40 30" : "210 220 230", ok: t.light ? "#2c7a3f" : "#7fc48a", bad: t.light ? "#a8321f" : "#f2a08e" })) s.setProperty(`--${k}`, v);
  s.colorScheme = t.light ? "light" : "dark";
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", bar); dispatchEvent(new Event("theme"));
}
export function setTheme(id: string) { choice = id === "auto" || find(id) ? id : "dwarf"; try { localStorage.setItem(KEY, choice); } catch { /* gilt dann nur bis zum Schließen */ } applyTheme(); }
export function startThemes() { applyTheme(); bright().addEventListener("change", () => { if (choice === "auto") applyTheme(); }); }

export function openThemes(done: () => void = () => {}) {
  const list = h("div", { class: "themes", role: "group", "aria-label": "Aussehen" });
  const swatch = (l: Theme[]) => h("span", { class: "swatch", "aria-hidden": "true" }, l.flatMap((t) => (l.length > 1 ? [t.c.panel, t.c.accent] : [t.c.table, t.c.panel, t.c.accent])).map((c) => h("i", { style: `background:${c}` })));
  const draw = () => list.replaceChildren(...[...THEMES.map((t) => ({ id: t.id, name: t.name, hint: t.hint, l: [t] })), { id: "auto", name: "Automatisch", hint: "Elfen im hellen, Zwerge im dunklen Modus des Geräts", l: [find("elf")!, find("dwarf")!] }]
    .map((t) => h("button", { type: "button", "aria-pressed": String(choice === t.id), onclick: () => { setTheme(t.id); draw(); done(); (list.querySelector("[aria-pressed=true]") as HTMLElement).focus(); } }, swatch(t.l), h("span", null, h("strong", null, t.name), h("small", null, t.hint)))));
  draw(); dialog("Aussehen", h("div", { class: "stack" }, list, h("small", null, "Gilt auf diesem Gerät. Karten und Export bleiben, wie sie sind.")));
}
