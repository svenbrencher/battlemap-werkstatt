import { connect, syncOnce, SyncError, type Config, type Local, type Memory } from "./github";
import { locale, tr } from "./i18n";
import { dialog, h, toast } from "./ui";

/**
 * Geräte-Sync für das ganze Set. Jedes Werkzeug beschreibt seinen Teil als SyncTool, die Liste steht in src/tools.ts.
 * Jede Seite gleicht alles ab, egal welches Werkzeug gerade offen ist.
 */
export interface SyncTool {
  /** Eigene Ordner im Repo. Sie dürfen sich nie ändern, sonst finden ältere Bestände nicht mehr zurück. */
  dirs: string[];
  late: Local["late"]; clash: Local["clash"];
  /** Zugriff auf den Speicher für einen Durchgang. skipped: Einträge, die diese Fassung nicht lesen kann. */
  device(): Pick<Local, "read" | "check" | "write" | "drop"> & { skipped(): number };
  /** Nach dem Abgleich, etwa um Bilder einmal gemeinsam neu zu zeichnen. */
  done?(): Promise<void>;
  summary(paths: string[]): string;
}
/** Gehört die Datei zu einem dieser Werkzeuge? */
export const knows = (list: SyncTool[], path: string) => /^[a-z]+\/[A-Za-z0-9_-]{1,64}\.json$/.test(path) && list.some((t) => t.dirs.includes(path.split("/")[0]));
let tools: SyncTool[] = [];
/** Trennt das Gerät. Im Repo bleibt alles. */
export function forgetSync() { for (const k of [CONF, BASE, GONE]) localStorage.removeItem(k); clearTimeout(timer); timer = 0; }
export const syncDone = () => state.kind === "ok";
export function startSync(t: SyncTool[]) {
  tools = t;
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" || timer) void syncNow(); });
  // Liegt die Werkstatt offen da, soll sie Änderungen von anderen Geräten trotzdem bemerken
  setInterval(() => { if (document.visibilityState === "visible" && !timer && !running && state.kind !== "error") void syncNow(); }, 60_000);
  addEventListener("online", () => void syncNow());
}

export const synced = () => !!get(CONF, null);
const CONF = "sync", BASE = "sync-stand", GONE = "sync-weg";
/** Ausdrücklich Gelöschtes. Fehlende Daten allein gelten nie als gelöscht. */
export const goneList = () => get<string[]>(GONE, []);
export function markGone(path: string) { try { if (synced()) put(GONE, [...new Set([...goneList(), path])]); } catch { /* privates Fenster */ } }
/** Zurückgeholtes gilt nicht mehr als gelöscht, sonst entfernt es der nächste Abgleich wieder. */
export function unmarkGone(paths: Iterable<string>) { const back = new Set(paths), l = goneList(); if (l.some((g) => back.has(g))) put(GONE, l.filter((g) => !back.has(g))); }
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

/** Fasst alle Werkzeuge zu einem Speicher zusammen. Der Ordner entscheidet, wer zuständig ist. */
function device(): { dev: Local; skipped: () => number } {
  const parts = tools.map((t) => ({ t, d: t.device() })), of = (path: string) => parts.find((p) => p.t.dirs.includes(path.split("/")[0]))!;
  return {
    skipped: () => parts.reduce((a, p) => a + p.d.skipped(), 0),
    dev: {
      known: (path) => knows(tools, path),
      check: (path, text) => of(path).d.check(path, text), write: (path, text) => of(path).d.write(path, text), drop: (path) => of(path).d.drop(path),
      clash: (path, a, b) => of(path).t.clash(path, a, b), late: (path) => of(path).t.late(path),
      async read() { const all = new Map<string, string>(); for (const p of parts) for (const [k, v] of await p.d.read()) all.set(k, v); return all; },
    },
  };
}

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
      for (const t of tools) await t.done?.();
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


/** quiet: nur zu sehen, wenn etwas nicht stimmt. */
export function syncButton(quiet = false): { el: HTMLElement; stop: () => void } {
  const el = h("button", { type: "button", class: "sync", onclick: openSync }), draw = () => { el.textContent = tr(label()); el.dataset.kind = state.kind; el.hidden = quiet && state.kind !== "error"; };
  draw(); watchers.add(draw); addEventListener("sync-label", draw); return { el, stop: () => { watchers.delete(draw); removeEventListener("sync-label", draw); } };
}

const REPO = "battlemap-daten";
const NEW_REPO = `https://github.com/new?name=${REPO}&visibility=private&description=${encodeURIComponent("Daten der D&D-Werkstatt")}`;
// Das iPad gibt sich als Mac aus, hat aber einen Touchscreen
const DEVICE = /iPhone/.test(navigator.userAgent) ? "iPhone" : /iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "iPad" : /Mac/.test(navigator.userAgent) ? "Mac" : "Computer";
const NEW_KEY = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent(`D&D-Werkstatt ${DEVICE}`)}&description=${encodeURIComponent("Geräte-Sync der D&D-Werkstatt")}&expires_in=365&contents=write`;
const link = (href: string, text: string) => h("a", { href, target: "_blank", rel: "noopener" }, text);

function openSync() {
  const body = h("div", { class: "stack" }), d = dialog("Geräte-Sync", body); let renew = false;
  const draw = () => {
    const cfg = get<Config | null>(CONF, null);
    if (cfg && !renew) {
      const paths = Object.keys(get<Record<string, string>>(BASE, {}));
      body.replaceChildren(
        h("p", { role: "status" }, h("strong", null, label()), state.kind === "error" ? h("br", null) : null, state.kind === "error" ? state.text : null),
        h("p", null, tools.map((t) => t.summary(paths)).flatMap((x) => [h("span", null, x), h("br", null)]), h("span", null, "Repo: "), link(`https://github.com/${cfg.owner}/${cfg.repo}`, `${cfg.owner}/${cfg.repo}`)),
        h("p", { class: "hint" }, "Der Abgleich läuft beim Öffnen, beim Bearbeiten und beim Verlassen der App. Einstellungen, Favoriten und der gewählte Stil bleiben auf dem Gerät."),
        h("div", { class: "row" }, h("button", { type: "button", class: "main", disabled: state.kind === "busy", onclick: () => void syncNow() }, "Jetzt abgleichen"),
          h("button", { type: "button", onclick: () => { renew = true; draw(); } }, "Schlüssel erneuern"),
          h("button", { type: "button", onclick: () => { forgetSync(); dispatchEvent(new Event("backup")); show("off"); toast("Getrennt. Deine Daten bleiben auf diesem Gerät und im Repo."); } }, "Gerät trennen")));
      return;
    }
    const repo = h("input", { type: "text", value: cfg ? `${cfg.owner}/${cfg.repo}` : REPO, autocapitalize: "off", spellcheck: false }), key = h("input", { type: "password", autocomplete: "off", placeholder: "github_pat_…" }), err = h("p", { class: "err", role: "alert" });
    const go = h("button", { type: "submit", class: "main" }, "Verbinden");
    body.replaceChildren(
      h("p", null, "Deine Daten liegen in einem privaten GitHub-Repo in Deinem Konto. Jedes Gerät gleicht sich damit ab."),
      h("ol", null,
        h("li", null, link(NEW_REPO, "Lege das Repo an"), ". Das ist nur beim ersten Gerät nötig. Lass es auf „Private“."),
        h("li", null, link(NEW_KEY, "Erzeuge einen Zugangsschlüssel"), `. Wähle unter „Repository access“ den Punkt „Only select repositories“ und dann ${REPO}. Unter „Permissions“ muss „Contents“ auf „Read and write“ stehen.`),
        h("li", null, "Kopiere den Schlüssel hierher.")),
      h("form", { class: "stack", onsubmit: async (e: Event) => {
        e.preventDefault(); go.disabled = true; err.textContent = "";
        try {
          const c = await connect(key.value.trim(), repo.value);
          if (cfg && (cfg.owner !== c.owner || cfg.repo !== c.repo)) { localStorage.removeItem(BASE); localStorage.removeItem(GONE); }
          put(CONF, c); dispatchEvent(new Event("backup")); renew = false; void syncNow(); draw();
        } catch (x) { err.textContent = tr(x instanceof SyncError ? x.message : "Dieser Browser erlaubt kein Speichern."); go.disabled = false; }
      } }, h("label", { class: "field" }, h("span", null, "Repo"), repo), h("label", { class: "field" }, h("span", null, "Zugangsschlüssel"), key), err, h("div", { class: "row" }, go)),
      h("p", { class: "hint" }, "Der Schlüssel bleibt im Browser dieses Geräts und geht nur an GitHub. Erzeuge am besten je Gerät einen eigenen, dann kannst Du ihn dort einzeln sperren."));
  };
  const watch = () => { if (get(CONF, null) ? !renew : true) draw(); };
  draw(); watchers.add(watch); d.addEventListener("close", () => watchers.delete(watch));
}
