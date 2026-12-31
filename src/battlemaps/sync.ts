import { locale, tr } from "../shared/i18n";
import { dropAsset, parseAssets, saveAssets } from "./assets";
import { connect, syncOnce, SyncError, type Config, type Local, type Memory } from "./github";
import { dropLooks, parseLook, refreshLooks, saveLooks } from "./looks";
import { savedOf } from "./start";
import { deleteMap, getAsset, getLook, getMap, GONE, goneList, listAssets, listLooks, listMaps, parseMap, saveMap } from "./store";
import type { MapDoc } from "./types";
import { dialog, h, toast } from "../shared/ui";

/** Die gerade geöffnete Karte. Sie wird nur ersetzt, solange niemand daran zeichnet. */
export interface Live { id: string; save(): Promise<void>; doc(): MapDoc; busy(): boolean; load(d: MapDoc): void }
let live: Live | null = null;
export const setLive = (l: Live | null) => { live = l; };

const CONF = "sync", BASE = "sync-stand";
const get = <T>(k: string, or: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? or; } catch { return or; } };
const put = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

type State = { kind: "off" | "busy" | "ok" | "offline" | "error"; text: string };
let state: State = { kind: get<Config | null>(CONF, null) ? "busy" : "off", text: "" };
const watchers = new Set<() => void>();
function show(kind: State["kind"], text = "") {
  if (kind === "error" && state.kind !== "error" && !document.querySelector("dialog[open]")) toast(`Geräte-Sync: ${text}`);
  state = { kind, text }; watchers.forEach((f) => f());
}
const label = () => ({ off: "Geräte-Sync einrichten", busy: "Gleicht ab …", ok: `Abgeglichen ${state.text}`, offline: "Sync wartet auf Netz", error: "Sync gestört" })[state.kind];

const idOf = (path: string) => path.split("/")[1].slice(0, -5);
/** Ein Inhalt, eine Schreibweise: Sonst hielte der Abgleich gleiche Karten für verschieden. */
function check(path: string, text: string): string | null {
  try {
    if (path.startsWith("karten/")) { const d = parseMap(text); return d.id === idOf(path) ? JSON.stringify(d) : null; }
    if (path.startsWith("stile/")) { const l = parseLook(JSON.parse(text)); return l?.id === idOf(path) ? JSON.stringify(l) : null; }
    const a = parseAssets([JSON.parse(text)])[0]; return a?.id === idOf(path) ? JSON.stringify(a) : null;
  } catch { return null; }
}

/** Seit dem Einlesen unverändert? Während des Ladens kann auf dem Gerät weitergezeichnet oder gelöscht worden sein. */
function device(): { dev: Local; skipped: () => number } {
  let seen = new Map<string, string>(), shown: MapDoc | null = null, skipped = 0;
  const open = (path: string) => !!live && path === `karten/${live.id}.json`;
  const now = async (path: string) => {
    const x = path.startsWith("karten/") ? (await getMap(idOf(path)))?.doc : path.startsWith("stile/") ? await getLook(idOf(path)) : await getAsset(idOf(path));
    return x && (check(path, JSON.stringify(x)) ?? undefined);
  };
  const free = async (path: string) => !(open(path) && (live!.doc() !== shown || live!.busy())) && (await now(path)) === seen.get(path);
  return {
    skipped: () => skipped,
    dev: {
      check, isOpen: open,
      async read() {
        await live?.save(); shown = live?.doc() ?? null; seen = new Map();
        const add = (path: string, x: unknown) => { const t = check(path, JSON.stringify(x)); if (t === null) skipped++; else seen.set(path, t); };
        for (const m of await listMaps()) add(`karten/${m.id}.json`, m.doc);
        for (const a of await listAssets()) add(`elemente/${a.id}.json`, a);
        for (const l of await listLooks()) add(`stile/${l.id}.json`, l);
        return new Map(seen);
      },
      async write(path, text) {
        if (!(await free(path))) return false;
        if (path.startsWith("elemente/")) { await saveAssets(parseAssets([JSON.parse(text)])); return true; }
        if (path.startsWith("stile/")) { await saveLooks([parseLook(JSON.parse(text))!], true); looked = true; return true; }
        const d = parseMap(text), o = open(path);
        await saveMap(savedOf(d));
        if (o && open(path)) { live!.load(d); toast("Neuere Fassung von einem anderen Gerät geladen."); }
        return true;
      },
      async drop(path) {
        if (open(path) || !(await free(path))) return false;
        if (path.startsWith("karten/")) await deleteMap(idOf(path), true); else if (path.startsWith("stile/")) { await dropLooks([idOf(path)], true); looked = true; } else await dropAsset(idOf(path));
        return true;
      },
    },
  };
}

/** Es kamen Stilbilder an, die noch nicht gezeichnet sind. */
let looked = false;
let running: Promise<void> | null = null, again = false, timer = 0;
export function syncNow(): Promise<void> {
  clearTimeout(timer); timer = 0;
  if (!get(CONF, null)) return Promise.resolve();
  if (running) { again = true; return running; }
  show("busy"); // sofort, nicht erst wenn die Sperre frei ist: Sonst steht noch „Abgeglichen“ über neuen Änderungen
  return (running = guarded().finally(() => { running = null; if (again) { again = false; void syncNow(); } }));
}
/** Nach einer Änderung: kurz warten, damit nicht jeder Strich einen eigenen Commit bekommt. */
export function syncSoon() { if (!get(CONF, null)) return; clearTimeout(timer); timer = window.setTimeout(syncNow, 20_000); }

// Zwei offene Tabs dürfen nicht gleichzeitig abgleichen
const guarded = async (): Promise<void> => { if (navigator.locks) await navigator.locks.request("werkstatt-sync", run); else await run(); };

async function run() {
  const cfg = get<Config | null>(CONF, null); if (!cfg) return;
  show("busy");
  for (let i = 0; i < 4; i++) {
    const { dev, skipped } = device(), marks = goneList(), mem: Memory = { base: new Map(Object.entries(get<Record<string, string>>(BASE, {}))), gone: new Set(marks) };
    const keep = () => {
      if (get<Config | null>(CONF, null)?.repo !== cfg.repo) return; // inzwischen getrennt
      const done = new Set(marks.filter((m) => !mem.gone.has(m)));
      put(BASE, Object.fromEntries(mem.base)); put(GONE, goneList().filter((g) => !done.has(g)));
    };
    try {
      const r = await syncOnce(cfg, dev, mem); keep();
      if (looked) { looked = false; await refreshLooks(); }
      if (r.changed) dispatchEvent(new Event("sync-data"));
      if (r.copies.length) toast(`Auf zwei Geräten geändert. Die andere Fassung liegt als Kopie bereit: ${r.copies.join(", ")}`);
      if (r.again) syncSoon();
      const bad = r.unread + skipped();
      if (bad) show("error", `${bad} ${bad === 1 ? "Datei ist" : "Dateien sind"} nicht lesbar und ${bad === 1 ? "bleibt" : "bleiben"} unverändert. Lade die Werkstatt neu, falls sie auf einem Gerät älter ist.`);
      else show("ok", new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }));
      return;
    } catch (e) {
      keep(); const s = e instanceof SyncError ? e : null;
      if (s?.kind === "race" && i < 3) { await new Promise((f) => setTimeout(f, 300 + Math.random() * 900)); continue; }
      if (!s) console.error(e);
      show(s?.kind === "offline" ? "offline" : "error", s?.message ?? "Der Browserspeicher antwortet nicht."); return;
    }
  }
}

document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" || timer) void syncNow(); });
// Liegt die Werkstatt offen da, soll sie Änderungen von anderen Geräten trotzdem bemerken
setInterval(() => { if (document.visibilityState === "visible" && !timer && !running && state.kind !== "error") void syncNow(); }, 60_000);
addEventListener("online", () => void syncNow());

export function syncButton(): { el: HTMLElement; stop: () => void } {
  const el = h("button", { type: "button", class: "sync", onclick: openSync }), draw = () => { el.textContent = tr(label()); el.dataset.kind = state.kind; };
  draw(); watchers.add(draw); return { el, stop: () => watchers.delete(draw) };
}

const REPO = "battlemap-daten";
const NEW_REPO = `https://github.com/new?name=${REPO}&visibility=private&description=${encodeURIComponent("Karten und Elemente der Battlemap-Werkstatt")}`;
// Das iPad gibt sich als Mac aus, hat aber einen Touchscreen
const DEVICE = /iPhone/.test(navigator.userAgent) ? "iPhone" : /iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "iPad" : /Mac/.test(navigator.userAgent) ? "Mac" : "Computer";
const NEW_KEY = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent(`Battlemap-Werkstatt ${DEVICE}`)}&description=${encodeURIComponent("Geräte-Sync der Battlemap-Werkstatt")}&expires_in=365&contents=write`;
const link = (href: string, text: string) => h("a", { href, target: "_blank", rel: "noopener" }, text);

function openSync() {
  const body = h("div", { class: "stack" }), d = dialog("Geräte-Sync", body); let renew = false;
  const draw = () => {
    const cfg = get<Config | null>(CONF, null);
    if (cfg && !renew) {
      const n = Object.keys(get<Record<string, string>>(BASE, {})), maps = n.filter((x) => x.startsWith("karten/")).length, own = n.filter((x) => x.startsWith("elemente/")).length, pics = n.filter((x) => x.startsWith("stile/") && x.includes("_")).length;
      body.replaceChildren(
        h("p", { role: "status" }, h("strong", null, label()), state.kind === "error" ? h("br", null) : null, state.kind === "error" ? state.text : null),
        h("p", null, `${maps} ${maps === 1 ? "Karte" : "Karten"}, ${own} ${own === 1 ? "eigenes Element" : "eigene Elemente"} und ${pics} ${pics === 1 ? "Stilbild" : "Stilbilder"} liegen in `, link(`https://github.com/${cfg.owner}/${cfg.repo}`, `${cfg.owner}/${cfg.repo}`), "."),
        h("p", { class: "hint" }, "Der Abgleich läuft beim Öffnen, beim Zeichnen und beim Verlassen der App. Favoriten und der gewählte Stil bleiben auf dem Gerät."),
        h("div", { class: "row" }, h("button", { type: "button", class: "main", disabled: state.kind === "busy", onclick: () => void syncNow() }, "Jetzt abgleichen"),
          h("button", { type: "button", onclick: () => { renew = true; draw(); } }, "Schlüssel erneuern"),
          h("button", { type: "button", onclick: () => { for (const k of [CONF, BASE, GONE]) localStorage.removeItem(k); clearTimeout(timer); show("off"); toast("Getrennt. Karten und Elemente bleiben auf diesem Gerät und im Repo."); } }, "Gerät trennen")));
      return;
    }
    const repo = h("input", { type: "text", value: cfg ? `${cfg.owner}/${cfg.repo}` : REPO, autocapitalize: "off", spellcheck: false }), key = h("input", { type: "password", autocomplete: "off", placeholder: "github_pat_…" }), err = h("p", { class: "err", role: "alert" });
    const go = h("button", { type: "submit", class: "main" }, "Verbinden");
    body.replaceChildren(
      h("p", null, "Karten und eigene Elemente liegen in einem privaten GitHub-Repo in Deinem Konto. Jedes Gerät gleicht sich damit ab."),
      h("ol", null,
        h("li", null, link(NEW_REPO, "Lege das Repo an"), ". Das ist nur beim ersten Gerät nötig. Lass es auf „Private“."),
        h("li", null, link(NEW_KEY, "Erzeuge einen Zugangsschlüssel"), `. Wähle unter „Repository access“ den Punkt „Only select repositories“ und dann ${REPO}. Unter „Permissions“ muss „Contents“ auf „Read and write“ stehen.`),
        h("li", null, "Kopiere den Schlüssel hierher.")),
      h("form", { class: "stack", onsubmit: async (e: Event) => {
        e.preventDefault(); go.disabled = true; err.textContent = "";
        try {
          const c = await connect(key.value.trim(), repo.value);
          if (cfg && (cfg.owner !== c.owner || cfg.repo !== c.repo)) { localStorage.removeItem(BASE); localStorage.removeItem(GONE); }
          put(CONF, c); renew = false; void syncNow(); draw();
        } catch (x) { err.textContent = tr(x instanceof SyncError ? x.message : "Dieser Browser erlaubt kein Speichern."); go.disabled = false; }
      } }, h("label", { class: "field" }, h("span", null, "Repo"), repo), h("label", { class: "field" }, h("span", null, "Zugangsschlüssel"), key), err, h("div", { class: "row" }, go)),
      h("p", { class: "hint" }, "Der Schlüssel bleibt im Browser dieses Geräts und geht nur an GitHub. Erzeuge am besten je Gerät einen eigenen, dann kannst Du ihn dort einzeln sperren."));
  };
  const watch = () => { if (get(CONF, null) ? !renew : true) draw(); };
  draw(); watchers.add(watch); d.addEventListener("close", () => watchers.delete(watch));
}
