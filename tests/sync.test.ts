import { beforeEach, describe, expect, it, vi } from "vitest";
import { battlemapsSync } from "../src/battlemaps/sync";
import { knows } from "../src/shared/sync";
import { connect, gitSha, plan, syncOnce, type Config, type Local, type Memory } from "../src/shared/github";
import { FakeGitHub } from "./fakegithub";

let gh: FakeGitHub;
const cfg = (): Config => ({ token: gh.key, owner: "tester", repo: "battlemap-daten", branch: "main" });
beforeEach(() => {
  gh = new FakeGitHub();
  vi.stubGlobal("fetch", async (u: string, o: RequestInit) => { expect(o.cache).toBe("no-store"); const r = gh.handle(o.method!, u, (o.headers as Record<string, string>).Authorization, o.body as string | null); return new Response(r.body, { status: r.status }); });
});
const K = "karten/aaaaaaaaaaaaaaaa.json", map = (name: string, updated: number, id = "aaaaaaaaaaaaaaaa") => JSON.stringify({ id, name, updated });

let copies = 0;
class Device implements Local {
  files = new Map<string, string>(); mem: Memory = { base: new Map(), gone: new Set() }; open = ""; locked = "";
  async read() { return new Map(this.files); }
  check(_: string, t: string) { return t.startsWith("{") ? t : null; }
  async write(p: string, t: string) { if (p === this.locked) return false; this.files.set(p, t); return true; }
  async drop(p: string) { return this.files.delete(p); }
  known(p: string) { return knows([battlemapsSync], p); }
  late(p: string) { return p.startsWith("karten/"); }
  clash(p: string, a: string, b: string) {
    if (!p.startsWith("karten/")) return null;
    const m = JSON.parse(a), t = JSON.parse(b), keep = p === this.open || m.updated >= t.updated, id = `kopie${++copies}`.padEnd(16, "0"), name = `${(keep ? t : m).name} (Fassung vom`;
    return { keep, path: `karten/${id}.json`, text: JSON.stringify({ ...(keep ? t : m), id, name }), name };
  }
  remove(p: string) { this.files.delete(p); this.mem.gone.add(p); }
  sync() { return syncOnce(cfg(), this, this.mem); }
}

describe("Geräte-Sync", () => {
  it("rechnet Prüfsummen wie Git", async () => { expect(await gitSha('äöü {"a":1}')).toBe("e8977967b3496a0d90874970bdef567e5ce24ad1"); });

  it("richtet ein leeres Repo ein und bringt Karten aufs zweite Gerät", async () => {
    const a = new Device(), b = new Device(); a.files.set(K, map("Höhle", 1));
    expect((await a.sync()).sent).toBe(1); expect(gh.text("README.md")).toContain("D&D-Werkstatt"); await b.sync(); expect(b.files).toEqual(a.files);
    const n = gh.commits.size; await a.sync(); await b.sync(); expect(gh.commits.size).toBe(n);
  });
  it("überträgt Änderungen in beide Richtungen", async () => {
    const a = new Device(), b = new Device(); a.files.set(K, map("A", 1)); await a.sync(); await b.sync();
    b.files.set(K, map("B", 2)); await b.sync(); await a.sync(); expect(a.files.get(K)).toBe(map("B", 2));
  });
  it("behält bei Konflikten beide Fassungen, auf beiden Geräten gleich", async () => {
    const a = new Device(), b = new Device(); a.files.set(K, map("A", 1)); await a.sync(); await b.sync();
    a.files.set(K, map("Von A", 5)); b.files.set(K, map("Von B", 9)); await a.sync(); const r = await b.sync(); expect(r.copies).toHaveLength(1); await a.sync();
    expect(a.files).toEqual(b.files); expect(a.files.size).toBe(2); expect(a.files.get(K)).toBe(map("Von B", 9)); expect([...a.files.values()].some((t) => JSON.parse(t).name.startsWith("Von A (Fassung"))).toBe(true);
  });
  it("lässt die offene Karte bei Konflikten in Ruhe", async () => {
    const a = new Device(), b = new Device(); a.files.set(K, map("A", 1)); await a.sync(); await b.sync();
    a.files.set(K, map("Von A", 9)); await a.sync(); b.files.set(K, map("Von B", 5)); b.open = K; await b.sync(); expect(b.files.get(K)).toBe(map("Von B", 5)); expect(gh.text(K)).toBe(map("Von B", 5)); expect(b.files.size).toBe(2);
  });
  it("löscht überall und legt in den Papierkorb", async () => {
    const a = new Device(), b = new Device(); a.files.set(K, map("A", 1)); await a.sync(); await b.sync();
    a.remove(K); await a.sync(); expect(gh.text(K)).toBeUndefined(); expect(gh.text("papierkorb/" + K)).toBe(map("A", 1)); await b.sync(); expect(b.files.size).toBe(0); expect(a.mem.gone.size).toBe(0);
    a.files.set(K, map("A", 1)); await a.sync(); await b.sync(); expect(b.files.size).toBe(1); expect(gh.text("papierkorb/" + K)).toBeUndefined();
  });
  it("lässt eine Änderung gegen eine Löschung gewinnen", async () => {
    const a = new Device(), b = new Device(); a.files.set(K, map("A", 1)); await a.sync(); await b.sync();
    a.remove(K); b.files.set(K, map("B", 2)); await a.sync(); await b.sync(); await a.sync(); expect(a.files.get(K)).toBe(map("B", 2));
    a.remove(K); b.files.set(K, map("C", 3)); await b.sync(); await a.sync(); expect(a.files.get(K)).toBe(map("C", 3));
  });
  it("deutet verlorene Daten nie als Löschung", async () => {
    const a = new Device(); a.files.set(K, map("A", 1)); await a.sync();
    a.files.clear(); await a.sync(); expect(a.files.size).toBe(1); // Browserspeicher geleert
    gh.set(K, null); await a.sync(); expect(gh.text(K)).toBe(map("A", 1)); // Datei im Repo entfernt
    gh = new FakeGitHub(); await a.sync(); expect(gh.text(K)).toBe(map("A", 1)); // Repo neu angelegt
  });
  it("verliert nichts, wenn ein anderes Gerät schneller ist", async () => {
    const a = new Device(), O = "karten/bbbbbbbbbbbbbbbb.json"; a.files.set(K, map("A", 1)); await a.sync(); a.files.set(K, map("A2", 2));
    gh.before = () => gh.set(O, map("O", 1, "bbbbbbbbbbbbbbbb")); await expect(a.sync()).rejects.toMatchObject({ kind: "race" }); await a.sync(); expect(gh.text(K)).toBe(map("A2", 2)); expect(a.files.size).toBe(2);
  });
  it("holt später nach, was gerade nicht ersetzt werden durfte", async () => {
    const a = new Device(), b = new Device(); a.files.set(K, map("A", 1)); await a.sync(); await b.sync(); a.files.set(K, map("A2", 2)); await a.sync();
    b.locked = K; expect((await b.sync()).again).toBe(true); expect(gh.text(K)).toBe(map("A2", 2)); b.locked = ""; await b.sync(); expect(b.files.get(K)).toBe(map("A2", 2));
  });
  it("überschreibt unlesbare Dateien nicht", async () => { const a = new Device(); a.files.set(K, map("A", 1)); await a.sync(); gh.set(K, "kaputt"); a.files.set(K, map("A2", 2)); expect((await a.sync()).unread).toBe(1); expect(gh.text(K)).toBe("kaputt"); });
  it("ignoriert fremde Dateien im Repo", () => { expect(plan(new Map(), new Map(), new Map([["README.md", "x"], ["karten/../x.json", "y"], ["papierkorb/karten/a.json", "z"]]), new Set(), (f) => knows([battlemapsSync], f)).pull).toEqual([]); });
  it("prüft die Verbindung", async () => {
    expect(await connect(gh.key, "https://github.com/tester/battlemap-daten")).toEqual(cfg()); expect(await connect(gh.key, "battlemap-daten")).toEqual(cfg());
    await expect(connect("falsch", "battlemap-daten")).rejects.toMatchObject({ kind: "auth" }); await expect(connect(gh.key, "anderes")).rejects.toMatchObject({ kind: "missing" });
    gh.private = false; await expect(connect(gh.key, "battlemap-daten")).rejects.toThrow("öffentlich"); gh.readOnly = true; const a = new Device(); a.files.set(K, map("A", 1)); await expect(a.sync()).rejects.toMatchObject({ kind: "auth" });
  });
});
