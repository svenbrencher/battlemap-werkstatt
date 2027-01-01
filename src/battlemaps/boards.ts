import { tr } from "../shared/i18n";
import { h, icon } from "../shared/ui";
import { worldSize } from "./grid";
import { levelDoc, levelName, line, place, sheetOf } from "./levels";
import { PICK, PICK_EDGE } from "./lights";
import { renderMap } from "./render";
import type { Level, MapDoc, Pt } from "./types";

/** Alle Geschosse nebeneinander. Hier wird nur angeordnet, gezeichnet wird im Editor. */
export function openBoards(get: () => MapDoc, on: { arrange(l: Level[]): void; open(id: string): void; share(): void }) {
  const cv = h("canvas", { tabIndex: 0, "aria-label": "Anordnung der Geschosse" }), c = cv.getContext("2d")!, pics = new Map<string, HTMLCanvasElement>(), stop = new AbortController();
  const v = { x: 0, y: 0, z: 10 }, touches = new Map<number, Pt>(); let size = { w: 0, h: 0 }, dpr = 1, frame = 0, sel: string | null = null, fitted = false;
  let g: { k: "none" } | { k: "pan"; at: Pt } | { k: "pinch"; d: number; at: Pt } | { k: "drag"; id: string; from: Pt; start: Pt; to: Pt; moved: boolean } = { k: "none" }, tap = { id: "", t: 0 };
  const levels = () => get().levels!, grid = () => get().grid, spot = (l: Level): Pt => (g.k === "drag" && g.id === l.id ? g.to : [l.x, l.y]);
  const draw = () => { frame ||= requestAnimationFrame(paint); };
  function paint() {
    frame = 0; const d = get(); if (!d.levels) return; const { w, h: hh } = worldSize(d.grid), css = getComputedStyle(document.documentElement);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = css.getPropertyValue("--table"); c.fillRect(0, 0, size.w, size.h);
    const put = (l: Level, p: Pt, ghost = false) => {
      const x = v.x + p[0] * v.z, y = v.y + p[1] * v.z, on = sel === l.id, pic = pics.get(l.id); c.globalAlpha = ghost ? 0.45 : 1;
      c.fillStyle = "rgba(10,12,14,.38)"; c.fillRect(x + 4, y + 5, w * v.z, hh * v.z); if (pic) c.drawImage(pic, x, y, w * v.z, hh * v.z); else { c.fillStyle = css.getPropertyValue("--raise"); c.fillRect(x, y, w * v.z, hh * v.z); }
      if (on) { c.strokeStyle = PICK_EDGE; c.lineWidth = 6; c.strokeRect(x, y, w * v.z, hh * v.z); c.strokeStyle = PICK; c.lineWidth = 3; c.strokeRect(x, y, w * v.z, hh * v.z); }
      if (!ghost) {
        c.font = "700 16px 'Alegreya Sans', sans-serif"; const room = Math.max(40, w * v.z - 12); let t = l.name ?? tr(levelName(d, l)); while (t.length > 2 && c.measureText(t).width > room - 16) t = `${t.slice(0, -2).trimEnd()}…`;
        c.fillStyle = PICK_EDGE; c.beginPath(); c.roundRect(x + 6, y + 6, c.measureText(t).width + 16, 26, 6); c.fill(); c.fillStyle = on ? PICK : "#fff"; c.textBaseline = "middle"; c.fillText(t, x + 14, y + 20);
      }
      c.globalAlpha = 1;
    };
    const top = g.k === "drag" ? g.id : sel; for (const l of d.levels) if (l.id !== top) put(l, spot(l)); const l = d.levels.find((x) => x.id === top); if (!l) return;
    if (g.k === "drag" && g.moved) put(l, place(d, l.id, g.to), true); put(l, spot(l));
  }
  const fit = () => { const s = sheetOf(get()), m = 24, l = levels(); v.z = Math.min((size.w - m * 2) / s.w, (size.h - m * 2) / s.h); v.x = (size.w - s.w * v.z) / 2 - Math.min(...l.map((q) => q.x)) * v.z; v.y = (size.h - s.h * v.z) / 2 - Math.min(...l.map((q) => q.y)) * v.z; draw(); };
  const zoom = (x: number, y: number, f: number) => { const z = Math.max(1.5, Math.min(60, v.z * f)), k = z / v.z; v.x = x - (x - v.x) * k; v.y = y - (y - v.y) * k; v.z = z; draw(); };
  const at = (e: { clientX: number; clientY: number }): Pt => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hit = ([x, y]: Pt) => { const { w, h: hh } = worldSize(grid()), l = [...levels()].reverse(), on = (q: Level) => x >= v.x + q.x * v.z && y >= v.y + q.y * v.z && x <= v.x + (q.x + w) * v.z && y <= v.y + (q.y + hh) * v.z; return l.find((q) => q.id === sel && on(q)) ?? l.find(on); };
  const move = (id: string, p: Pt) => { const [x, y] = place(get(), id, p), l = levels().find((q) => q.id === id)!; if (l.x !== x || l.y !== y) on.arrange(levels().map((q) => (q.id === id ? { ...q, x, y } : q))); draw(); };
  const open = (id: string) => { on.open(id); box.close(); };
  const two = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Pt }; };
  const o = { signal: stop.signal };
  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId); const p = at(e); touches.set(e.pointerId, p); if (touches.size === 2) { g = { k: "pinch", ...two() }; draw(); return; } if (touches.size > 2) return;
    const l = hit(p); sel = l?.id ?? null; g = l ? { k: "drag", id: l.id, from: [l.x, l.y], start: p, to: [l.x, l.y], moved: false } : { k: "pan", at: p }; mark(); draw();
  }, o);
  cv.addEventListener("pointermove", (e) => {
    if (!touches.has(e.pointerId)) return; const p = at(e); touches.set(e.pointerId, p);
    if (g.k === "pinch" && touches.size === 2) { const n = two(); v.x += n.at[0] - g.at[0]; v.y += n.at[1] - g.at[1]; zoom(...n.at, n.d / g.d); g = { k: "pinch", ...n }; }
    else if (g.k === "pan") { v.x += p[0] - g.at[0]; v.y += p[1] - g.at[1]; g.at = p; draw(); }
    else if (g.k === "drag") { const x = p[0] - g.start[0], y = p[1] - g.start[1]; if (!g.moved && Math.hypot(x, y) < 6) return; g.moved = true; g.to = [g.from[0] + x / v.z, g.from[1] + y / v.z]; draw(); }
  }, o);
  const end = (e: PointerEvent, ok: boolean) => {
    if (!touches.delete(e.pointerId)) return; const was = g; if (touches.size) { g = { k: "none" }; draw(); return; } g = { k: "none" }; if (was.k !== "drag") { draw(); return; }
    if (was.moved) { if (ok) move(was.id, was.to); draw(); return; }
    const now = performance.now(); if (ok && tap.id === was.id && now - tap.t < 400) { open(was.id); return; } tap = { id: was.id, t: now }; draw();
  };
  cv.addEventListener("pointerup", (e) => end(e, true), o); cv.addEventListener("pointercancel", (e) => end(e, false), o);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); const u = e.deltaMode === 1 ? 20 : 1; if (e.ctrlKey || e.metaKey) zoom(...at(e), Math.exp(-e.deltaY * u * 0.01)); else { v.x -= e.deltaX * u; v.y -= e.deltaY * u; draw(); } }, { ...o, passive: false });
  let gz = 1; cv.addEventListener("gesturestart", (e) => { e.preventDefault(); gz = 1; }, { ...o, passive: false });
  cv.addEventListener("gesturechange", (e) => { e.preventDefault(); if (touches.size) return; const q = e as Event & { scale: number; clientX: number; clientY: number }; zoom(...at(q), q.scale / gz); gz = q.scale; }, { ...o, passive: false });
  cv.addEventListener("keydown", (e) => {
    const k = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Pt>)[e.key], l = levels().find((q) => q.id === sel);
    if (e.key === "Enter" && l) { e.preventDefault(); open(l.id); } else if (k && l) { e.preventDefault(); const m = grid().kind.startsWith("hex") ? 2 : 1; move(l.id, [l.x + k[0] * m, l.y + k[1] * m]); }
  }, o);
  const ico = (i: string, label: string, f: () => void, more = "") => h("button", { type: "button", class: `ico ${more}`, "aria-label": label, title: label, onclick: f }, icon(i)), lay = (row: boolean) => { on.arrange(line(get(), row)); fit(); };
  const edit = h("button", { type: "button", class: "main", onclick: () => { if (sel) open(sel); } }, "Öffnen"), mark = () => { edit.disabled = !sel; };
  const box = h("dialog", { class: "boards", "aria-label": "Alle Geschosse" }, h("header", { class: "bar" }, ico("back", "Zurück zum Zeichnen", () => box.close()), h("h2", null, "Alle Geschosse"), ico("fit", "Alle zeigen", fit), ico("export", "Exportieren", on.share, "accent")), h("div", { class: "stage" }, cv),
    h("footer", null, h("div", { class: "opts" }, h("button", { type: "button", onclick: () => lay(true) }, "Nebeneinander"), h("button", { type: "button", onclick: () => lay(false) }, "Untereinander"), edit), h("p", { class: "hint" }, "Zieh die Geschosse an ihren Platz. Zum Zeichnen öffnest Du eines mit Doppeltipp.")));
  const ro = new ResizeObserver(() => { const r = cv.getBoundingClientRect(); if (!r.width) return; dpr = Math.min(3, devicePixelRatio || 1); size = { w: r.width, h: r.height }; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); if (!fitted) { fitted = true; fit(); } else draw(); });
  box.addEventListener("close", () => { const t = box.querySelector("#toast"); if (t) document.body.append(t); stop.abort(); ro.disconnect(); cancelAnimationFrame(frame); box.remove(); });
  document.body.append(box); box.showModal(); ro.observe(cv); mark();
  void (async () => {
    const d = get(), { w, h: hh } = worldSize(d.grid), k = Math.min(20, 900 / Math.max(w, hh));
    for (const l of d.levels!) { await new Promise((r) => setTimeout(r, 16)); if (stop.signal.aborted) return; pics.set(l.id, renderMap(levelDoc(d, l.id), k, { ground: true, grid: false, secret: true, static: true, objects: true, creatures: true })); draw(); }
  })();
  return box;
}
