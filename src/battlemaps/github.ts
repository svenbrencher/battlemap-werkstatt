import { locale } from "../shared/i18n";
import { uid, type MapDoc } from "./types";

/*
 * Abgleich mit einem GitHub-Repo, ohne DOM und ohne Browserspeicher.
 * Verglichen werden drei Stände je Datei: hier, im Repo und beim letzten Abgleich. Die Prüfsummen sind
 * die von Git selbst, deshalb genügt die Dateiliste des Repos, um zu wissen, was sich geändert hat.
 */
export interface Config { token: string; owner: string; repo: string; branch: string }
export type Listing = Map<string, string>;
const BIN = "papierkorb/", FILE = /^(karten|elemente|stile)\/[A-Za-z0-9_-]{1,64}\.json$/;

/** auth: Der Schlüssel muss erneuert werden. offline: kein Netz, kein Grund zur Sorge. */
export class SyncError extends Error { constructor(m: string, public kind: "auth" | "offline" | "race" | "empty" | "missing" | "other" = "other") { super(m); } }

export async function gitSha(text: string): Promise<string> {
  const body = new TextEncoder().encode(text), head = new TextEncoder().encode(`blob ${body.length}\0`), all = new Uint8Array(head.length + body.length);
  all.set(head); all.set(body, head.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function call(token: string, path: string, method = "GET", body?: unknown, raw = false): Promise<Response> {
  let r: Response;
  // no-store: GitHub erlaubt dem Browser sonst, den Stand des Repos eine Minute lang aus dem Zwischenspeicher zu nehmen
  try { r = await fetch(`https://api.github.com/${path}`, { method, cache: "no-store", headers: { Authorization: `Bearer ${token}`, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new SyncError("Keine Verbindung zu GitHub.", "offline"); }
  if (r.ok) return r;
  if (r.status === 429 || (r.status === 403 && (r.headers.get("x-ratelimit-remaining") === "0" || r.headers.get("retry-after")))) throw new SyncError("GitHub bremst gerade. Der Abgleich läuft später weiter.");
  if (r.status === 401) throw new SyncError("GitHub nimmt den Zugangsschlüssel nicht an. Vielleicht ist er abgelaufen.", "auth");
  if (r.status === 403) throw new SyncError("Dem Zugangsschlüssel fehlt das Recht dazu. Er braucht „Contents: Read and write“.", "auth");
  if (r.status === 404) throw new SyncError("Der Zugangsschlüssel erreicht dieses Repo nicht. Prüfe den Namen und ob der Schlüssel dafür freigegeben ist.", "missing");
  if (r.status === 409) throw new SyncError("Das Repo ist noch leer.", "empty");
  throw new SyncError(`GitHub meldet Fehler ${r.status}.`);
}

/** Nimmt „name“, „konto/name“ oder die kopierte Adresse des Repos. */
export async function connect(token: string, input: string): Promise<Config> {
  const parts = input.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").split("/").filter(Boolean);
  if (!token || !parts.length || !parts.slice(0, 2).every((p) => /^[\w.-]+$/.test(p))) throw new SyncError("Trage den Namen des Repos und den Zugangsschlüssel ein.");
  const owner = parts.length > 1 ? parts[0] : ((await (await call(token, "user")).json()) as { login: string }).login;
  const r = (await (await call(token, `repos/${owner}/${parts.length > 1 ? parts[1] : parts[0]}`)).json()) as { private: boolean; name: string; owner: { login: string }; default_branch: string };
  if (!r.private) throw new SyncError("Dieses Repo ist öffentlich. Nimm ein privates, sonst kann jede Person Deine Karten sehen.");
  return { token, owner: r.owner.login, repo: r.name, branch: r.default_branch };
}

interface Entry { path: string; mode: "100644"; type: "blob"; content?: string; sha?: string | null }
const NOTE = `# Daten der Battlemap-Werkstatt

Hier gleichen Deine Geräte Karten, eigene Elemente und Stile ab. Ändere die Dateien nicht von Hand.

Gelöschtes liegt im Ordner \`papierkorb\`. Jede Datei aus \`papierkorb/karten\` lässt sich herunterladen und in der Werkstatt über „Datei öffnen“ zurückholen.
`;

class Repo {
  constructor(private c: Config) {}
  private url = (p: string) => `repos/${this.c.owner}/${this.c.repo}/${p}`;
  private async json<T>(p: string, method?: string, body?: unknown): Promise<T> { return (await (await call(this.c.token, this.url(p), method, body)).json()) as T; }
  async state(): Promise<{ commit: string; tree: string; files: Listing }> {
    const ref = `git/ref/heads/${encodeURIComponent(this.c.branch)}`; let head: { object: { sha: string } };
    try { head = await this.json(ref); }
    catch (e) {
      if ((e as SyncError).kind !== "empty") throw e;
      await this.json("contents/README.md", "PUT", { message: "Ablage für die Battlemap-Werkstatt", content: btoa(String.fromCharCode(...new TextEncoder().encode(NOTE))) });
      head = await this.json(ref);
    }
    const commit = head.object.sha, tree = (await this.json<{ tree: { sha: string } }>(`git/commits/${commit}`)).tree.sha;
    const t = await this.json<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>(`git/trees/${tree}?recursive=1`);
    // Eine unvollständige Liste sähe aus, als wären Dateien gelöscht worden
    if (t.truncated) throw new SyncError("Das Repo ist zu groß für den Abgleich.");
    return { commit, tree, files: new Map(t.tree.filter((x) => x.type === "blob").map((x) => [x.path, x.sha])) };
  }
  async read(sha: string) { return (await call(this.c.token, this.url(`git/blobs/${sha}`), "GET", undefined, true)).text(); }
  /** Alles in einem Commit: Bricht die Verbindung ab, bleibt das Repo beim alten Stand. */
  async commit(from: { commit: string; tree: string }, entries: Entry[]) {
    let tree = from.tree, part: Entry[] = [], size = 0;
    const flush = async () => { if (!part.length) return; tree = (await this.json<{ sha: string }>("git/trees", "POST", { base_tree: tree, tree: part })).sha; part = []; size = 0; };
    for (const e of entries) { part.push(e); size += e.content?.length ?? 100; if (size > 4e6) await flush(); }
    await flush();
    const c = await this.json<{ sha: string }>("git/commits", "POST", { message: `Abgleich: ${entries.length} ${entries.length === 1 ? "Datei" : "Dateien"}`, tree, parents: [from.commit] });
    try { await this.json(`git/refs/heads/${encodeURIComponent(this.c.branch)}`, "PATCH", { sha: c.sha, force: false }); }
    catch (e) { throw /Fehler (422|409)|leer/.test((e as Error).message) ? new SyncError("Ein anderes Gerät war schneller.", "race") : e; }
  }
}

export interface Plan { push: string[]; bin: string[]; pull: string[]; drop: string[]; clash: string[]; same: string[]; forget: string[] }
/**
 * Entscheidet je Datei. Zwei Regeln schützen vor Datenverlust: Eine Änderung schlägt eine Löschung, und als
 * gelöscht gilt nur, was jemand ausdrücklich gelöscht hat (hier: gone, im Repo: Papierkorb). Räumt Safari den
 * Speicher auf oder verschwindet eine Datei im Repo, wird sie wiederhergestellt statt überall gelöscht.
 */
export function plan(here: Listing, base: Listing, repo: Listing, gone: Set<string>): Plan {
  const p: Plan = { push: [], bin: [], pull: [], drop: [], clash: [], same: [], forget: [] };
  for (const f of new Set([...here.keys(), ...base.keys(), ...gone, ...[...repo.keys()].filter((k) => FILE.test(k))])) {
    const l = here.get(f), b = base.get(f), r = repo.get(f);
    if (l && r) (l === r ? p.same : l === b ? p.pull : r === b ? p.push : p.clash).push(f);
    else if (l) (l === b && repo.has(BIN + f) ? p.drop : p.push).push(f);
    else if (r) (gone.has(f) && r === b ? p.bin : p.pull).push(f);
    else p.forget.push(f);
  }
  return p;
}

/** Der Speicher dieses Geräts. write und drop melden false, wenn sich die Datei inzwischen geändert hat. */
export interface Local {
  read(): Promise<Map<string, string>>;
  /** null: Der Inhalt ist für diese Fassung der Werkstatt nicht lesbar. */
  check(path: string, text: string): string | null;
  write(path: string, text: string): Promise<boolean>;
  drop(path: string): Promise<boolean>;
  isOpen(path: string): boolean;
}
export interface Memory { base: Listing; gone: Set<string> }
export interface Result { changed: number; sent: number; copies: string[]; unread: number; again: boolean }

const blob = (path: string, x: { content: string } | { sha: string | null }): Entry => ({ path, mode: "100644", type: "blob", ...x });
const when = (t: number) => new Date(t).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export async function syncOnce(cfg: Config, dev: Local, mem: Memory): Promise<Result> {
  const api = new Repo(cfg), texts = await dev.read(), here: Listing = new Map();
  for (const [k, t] of texts) here.set(k, await gitSha(t));
  const at = await api.state(), p = plan(here, mem.base, at.files, mem.gone), res: Result = { changed: 0, sent: 0, copies: [], unread: 0, again: false };

  const got = new Map<string, string>(), queue = [...p.pull, ...p.clash];
  await Promise.all([1, 2, 3, 4].map(async () => { for (let f = queue.shift(); f; f = queue.shift()) { const t = dev.check(f, await api.read(at.files.get(f)!)); if (t === null) res.unread++; else got.set(f, t); } }));

  const out: Entry[] = [], push = [...p.push], pull = p.pull.filter((f) => got.has(f)), copies = new Map<string, string>();
  for (const f of p.clash) {
    if (!got.has(f)) continue;
    if (!f.startsWith("karten/")) { pull.push(f); continue; }
    // Beide Geräte haben dieselbe Karte geändert: Die eine behält ihren Platz, die andere bleibt als Kopie erhalten
    const mine = JSON.parse(texts.get(f)!) as MapDoc, theirs = JSON.parse(got.get(f)!) as MapDoc, keep = dev.isOpen(f) || mine.updated >= theirs.updated;
    const old = keep ? theirs : mine, copy: MapDoc = { ...old, id: uid(), name: `${old.name} (Fassung vom ${when(old.updated)})` };
    copies.set(`karten/${copy.id}.json`, JSON.stringify(copy)); res.copies.push(copy.name); (keep ? push : pull).push(f);
  }
  for (const f of push) { out.push(blob(f, { content: texts.get(f)! })); if (at.files.has(BIN + f)) out.push(blob(BIN + f, { sha: null })); }
  for (const [f, t] of copies) out.push(blob(f, { content: t }));
  for (const f of p.bin) out.push(blob(BIN + f, { sha: at.files.get(f)! }), blob(f, { sha: null }));
  if (out.length) await api.commit(at, out);
  res.sent = push.length + copies.size + p.bin.length;

  // Erst nach dem Hochladen anfassen, was auf dem Gerät liegt. Der Merkstand wächst Datei für Datei mit.
  for (const f of [...p.same, ...push]) mem.base.set(f, here.get(f)!);
  for (const f of [...p.bin, ...p.forget]) mem.base.delete(f);
  for (const f of [...p.same, ...push, ...p.bin, ...p.forget]) mem.gone.delete(f);
  for (const [f, t] of copies) { if (await dev.write(f, t)) mem.base.set(f, await gitSha(t)); res.changed++; }
  // Elemente vor Karten, damit deren Vorschaubilder vollständig sind
  for (const f of pull.sort((a, b) => Number(a.startsWith("karten/")) - Number(b.startsWith("karten/")))) {
    if (await dev.write(f, got.get(f)!)) { mem.base.set(f, at.files.get(f)!); mem.gone.delete(f); res.changed++; } else res.again = true;
  }
  for (const f of p.drop) if (await dev.drop(f)) { mem.base.delete(f); res.changed++; }
  return res;
}
