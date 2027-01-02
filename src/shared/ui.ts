import { tr } from "./i18n";

/** Attribute, die vorgelesen oder angezeigt werden. */
const SPOKEN = new Set(["label", "aria-label", "title", "placeholder", "alt", "aria-valuetext"]);
type Kid = Node | string | null | undefined | false;
/** Kleiner DOM-Baukasten; Text landet immer als Textknoten, nie als HTML. Text der App wird dabei übersetzt, Eigennamen gehen als raw() hinein. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> | null, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v0] of Object.entries(props ?? {})) {
    const v = typeof v0 === "string" && SPOKEN.has(k) ? tr(v0) : v0;
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener);
    else if (k in e && k !== "list" && k !== "role") (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  e.append(...(kids.flat().filter((x) => x !== null && x !== undefined && x !== false) as (Node | string)[]).map((x) => (typeof x === "string" ? tr(x) : x)));
  return e;
}

const I: Record<string, string> = {
  select: "M5 3l14 8-6 1.6L10 19z", ground: "M3 17c3-3 5 2 9-1s5 1 9-2M3 12c3-3 5 2 9-1s5 1 9-2M14 3l4 4-5 3-2-2z",
  nodes: "M5 19L9 7l10-2M3 17h4v4H3zM7 5h4v4H7zM17 3h4v4h-4z", picture: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M16 9v.1",
  globe: "M12 3a9 9 0 100 18 9 9 0 000-18M3 12h18M12 3c3 3 3.500 6 3.500 9s-.5 6-3.500 9c-3-3-3.500-6-3.500-9S9 6 12 3",
  room: "M4 4h16v16h-6M10 20H4zM4 11h7M11 4v3M11 10v1M14 20a4 4 0 00-4-4",
  wall: "M3 5h18v14H3zM3 12h18M9 5v7M15 12v7", door: "M6 21V4h12v17M3 21h18M14.5 12.5v.5", library: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7",
  layers: "M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5", undo: "M8 5L3 10l5 5M3 10h11a6 6 0 010 12h-3", redo: "M16 5l5 5-5 5M21 10H10a6 6 0 000 12h3",
  back: "M15 4l-8 8 8 8", export: "M12 15V3M7 8l5-5 5 5M4 14v6h16v-6", fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  route: "M6 21c-3-5 9-6 6-10S6 7 11 3M17 21c-2-5 4-7 2-11", names: "M4 7V4h16v3M12 4v16M9 20h6", measure: "M3 16L16 3l5 5L8 21zM7 12l2.500 2.500M10.500 8.500L13 11M14 5l2.500 2.500", dice: "M4 4h16v16H4zM8.500 8.500v.1M15.500 8.500v.1M12 12v.1M8.500 15.500v.1M15.500 15.500v.1",
  save: "M6 3h12v18l-6-5-6 5zM12 6v6M9 9h6",
  floors: "M4 21V4h16v17zM4 10h16M4 15.500h16M9 21v-5M9 15v-5", tofloor: "M3 15h11v6H3zM10 3h11v6H10zM6 11V6h1M4 8l2-2.500L8 8M17 13v5h-1",
  merge: "M3 3h11v7h7v11H10v-7H3z",
  flooron: "M4 3h16v17H4zM4 16h16M4 17.300h16M4 18.600h16", flooroff: "M4 3h16v8H4zM4 17h16v3H4zM4 18h16M4 19h16",
  content: "M3 3h18v18H3zM7 7h5v5H7zM15 14h2v3h-2zM8 16v.1",
  group: "M4 4h6v6H4zM14 14h6v6h-6zM13 7h4v4M7 13v4h4", ungroup: "M4 4h6v6H4zM14 14h6v6h-6zM20 4L4 20", stack: "M12 3l9 5-9 5-9-5zM3 14l9 5 9-5",
  top: "M4 3h16M12 21V8M7 13l5-5 5 5", up: "M12 20V6M6 12l6-6 6 6", down: "M12 4v14M6 12l6 6 6-6", bottom: "M4 21h16M12 3v13M7 11l5 5 5-5", grid: "M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z",
  light: "M12 3c4 4 6 6.500 6 10a6 6 0 01-12 0c0-2 1-3.500 2.500-5C9 10 10 11 11 11c.5-2.500 0-5 1-8z", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5", copy: "M8 8h12v12H8zM4 16V4h12", rotate: "M20 5v5h-5M20 10a8 8 0 10.5 5", flip: "M12 3v18M9 7L3 17h6zM15 7l6 10h-6z",
  front: "M4 4h11v11H4zM9 20h11V9", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6", eyeoff: "M3 3l18 18M6 7c-2.5 2-4 5-4 5s4 7 10 7c1.700 0 3.200-.5 4.500-1.300M10 5.200C16 4 22 12 22 12s-.8 1.500-2.300 3.100",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 018 0v4", unlock: "M5 11h14v10H5zM8 11V7a4 4 0 017.500-2", close: "M5 5l14 14M19 5L5 19", star: "M12 3l2.700 5.800 6.300.800-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.800z", plus: "M12 5v14M5 12h14", minus: "M5 12h14", edit: "M4 20l1-5L16 4l4 4L9 19z", open: "M4 21V5l9-2v18zM13 6h6v15M2 21h20",
};
export function icon(name: string): SVGSVGElement {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", I[name]); s.append(p as Node); return s;
}

export function segmented<T extends string>(label: string, opts: [T, string][], value: T, on: (v: T) => void): HTMLElement {
  return h("div", { class: "seg", role: "group", "aria-label": label }, opts.map(([v, t]) => h("button", { type: "button", "aria-pressed": String(v === value), onclick: () => on(v) }, t)));
}

let timer = 0;
export function toast(text: string) {
  let t = document.querySelector<HTMLElement>("#toast");
  t ??= h("div", { id: "toast", role: "status" });
  // Ein modaler Dialog verdeckt alles außerhalb, deshalb zieht die Meldung mit hinein.
  const host = [...document.querySelectorAll("dialog[open]")].pop() ?? document.body; if (t.parentNode !== host) host.append(t);
  t.textContent = tr(text); t.classList.add("on"); clearTimeout(timer); timer = window.setTimeout(() => t!.classList.remove("on"), 3200);
}

export function dialog(title: string, ...body: Kid[]): HTMLDialogElement {
  const d = h("dialog", { "aria-label": title }, h("header", null, h("h2", null, title), h("button", { type: "button", class: "ico", "aria-label": "Schließen", onclick: () => d.close() }, icon("close"))), ...body);
  d.addEventListener("close", () => { const t = d.querySelector("#toast"); if (t) document.body.append(t); d.remove(); });
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}

const touch = () => matchMedia("(pointer: coarse)").matches;
/** Auf iPhone und iPad über das Teilen-Menü (Dateien, AirDrop), sonst als Download. */
/** Eigene Endungen: neutraler Typ, damit kein Browser „.json“ anhängt oder die Datei von selbst öffnet. */
export const FILE_TYPE = "application/octet-stream";
/** false: abgebrochen. */
export async function deliver(blob: Blob, name: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type });
  if (touch() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if ((e as Error).name === "AbortError") return false; }
  }
  const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); return true;
}
export const slug = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "karte";
