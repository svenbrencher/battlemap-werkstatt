import { beforeEach, describe, expect, it, vi } from "vitest";
import { sift } from "../src/battlemaps/backup";
import { putSettings, readBackup, writeBackup, type BackupTool } from "../src/shared/backup";

const store = new Map<string, string>();
beforeEach(() => { store.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }); });
const tool = (data: Record<string, unknown[]>): BackupTool => ({ id: "probe", settings: ["favoriten", "stil"], collect: async () => data, times: async () => null, clear: async () => {}, compare: async () => ({ rows: [], bad: 0, empty: true, put: async () => {} }) });

describe("Sicherung", () => {
  it("schreibt lesbares JSON und nie den Sync-Zugang", async () => {
    store.set("stil", "s-a"); store.set("sync", '{"token":"geheim"}'); store.set("sync-stand", "{}");
    const { blob, count } = await writeBackup([tool({ maps: [{ id: "a" }, { id: 'b"ü' }], leer: [] })]), text = await blob.text(), b = readBackup(text);
    expect(count).toBe(2); expect(b.tools).toEqual({ probe: { maps: [{ id: "a" }, { id: 'b"ü' }], leer: [] } }); expect(b.settings).toEqual({ stil: "s-a" }); expect(text).not.toContain("geheim");
  });
  it("lehnt fremde, beschädigte und neuere Dateien ab", () => {
    for (const t of ["", "null", "[]", '{"kind":"x"}', '{"kind":"dnd-werkstatt-backup"']) expect(() => readBackup(t)).toThrow("beschädigt");
    expect(() => readBackup('{"kind":"dnd-werkstatt-backup","version":2,"tools":{}}')).toThrow("neueren Fassung");
  });
  it("führt Favoriten zusammen und übernimmt keine fremden Schlüssel", () => {
    store.set("favoriten", '["a"]'); store.set("sync", "alt");
    putSettings(readBackup(JSON.stringify({ kind: "dnd-werkstatt-backup", version: 1, at: 1, tools: {}, settings: { favoriten: '["b","a"]', stil: "s-b", sync: "neu" } })), [tool({})]);
    expect(store.get("favoriten")).toBe('["a","b"]'); expect(store.get("stil")).toBe("s-b"); expect(store.get("sync")).toBe("alt");
  });
  it("behält Neueres oder nimmt die Datei", () => {
    const f = (x: unknown) => x as { id: string; at: number }, s = sift([{ id: "neu", at: 1 }, { id: "gleich", at: 1 }, { id: "alt", at: 1 }, { id: "frisch", at: 9 }], [{ id: "gleich", at: 1 }, { id: "alt", at: 5 }, { id: "frisch", at: 5 }], f, (x) => x.at);
    expect(s.take("newer").map((x) => x.id)).toEqual(["neu", "frisch"]); expect(s.take("file").map((x) => x.id)).toEqual(["neu", "alt", "frisch"]);
  });
});
