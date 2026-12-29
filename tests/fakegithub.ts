/// <reference types="node" />
import { createHash } from "node:crypto";

/** Kleines GitHub im Speicher: nur die benutzten Aufrufe, aber mit echten Git-Prüfsummen und Fehlern wie im Original. */
export class FakeGitHub {
  blobs = new Map<string, string>(); trees = new Map<string, Map<string, string>>(); commits = new Map<string, { tree: string; parent: string }>();
  head = ""; private = true; key = "github_pat_test"; readOnly = false; calls: string[] = [];
  /** Läuft einmal kurz vor dem Umsetzen des Zweigs, um ein schnelleres Gerät nachzustellen. */
  before: (() => void) | null = null;
  sha = (kind: string, s: string) => createHash("sha1").update(`${kind} ${Buffer.byteLength(s)}\0`).update(s).digest("hex");
  blob(s: string) { const k = this.sha("blob", s); this.blobs.set(k, s); return k; }
  private tree(m: Map<string, string>) { const k = this.sha("tree", JSON.stringify([...m].sort())); this.trees.set(k, m); return k; }
  private add(tree: string, parent: string) { const k = this.sha("commit", tree + parent + this.commits.size); this.commits.set(k, { tree, parent }); return k; }
  files() { return this.head ? this.trees.get(this.commits.get(this.head)!.tree)! : new Map<string, string>(); }
  text(p: string) { const s = this.files().get(p); return s && this.blobs.get(s); }
  set(path: string, text: string | null) { const m = new Map(this.files()); if (text === null) m.delete(path); else m.set(path, this.blob(text)); this.head = this.add(this.tree(m), this.head); }

  handle(method: string, url: string, auth: string, body: string | null): { status: number; body: string } {
    const path = url.replace("https://api.github.com/", ""), no = (status: number, message = "") => ({ status, body: JSON.stringify({ message }) }), yes = (x: unknown, status = 200) => ({ status, body: JSON.stringify(x) });
    this.calls.push(`${method} ${path}`); const b = body ? JSON.parse(body) : null;
    if (auth !== `Bearer ${this.key}`) return no(401, "Bad credentials");
    if (path === "user") return yes({ login: "tester" });
    const base = "repos/tester/battlemap-daten"; if (path !== base && !path.startsWith(base + "/")) return no(404);
    const p = path.slice(base.length + 1);
    if (!p) return yes({ private: this.private, name: "battlemap-daten", owner: { login: "tester" }, default_branch: "main" });
    if (method !== "GET" && this.readOnly) return no(403, "Resource not accessible by personal access token");
    if (p === "contents/README.md" && method === "PUT") { this.set("README.md", Buffer.from(b.content, "base64").toString()); return yes({}, 201); }
    if (!this.head) return no(409, "Git Repository is empty.");
    if (p === "git/ref/heads/main") return yes({ object: { sha: this.head } });
    let m = /^git\/commits\/(\w+)$/.exec(p); if (m) return yes({ tree: { sha: this.commits.get(m[1])!.tree } });
    m = /^git\/trees\/(\w+)\?recursive=1$/.exec(p); if (m) return yes({ truncated: false, tree: [...this.trees.get(m[1])!].map(([path, sha]) => ({ path, sha, type: "blob" })) });
    m = /^git\/blobs\/(\w+)$/.exec(p); if (m) return { status: 200, body: this.blobs.get(m[1])! };
    if (p === "git/trees") {
      const t = new Map(this.trees.get(b.base_tree)!);
      for (const e of b.tree) { if (e.content !== undefined) t.set(e.path, this.blob(e.content)); else if (e.sha === null) { if (!t.delete(e.path)) return no(422, "GitRPC::BadObjectState"); } else { if (!this.blobs.has(e.sha)) return no(422); t.set(e.path, e.sha); } }
      return yes({ sha: this.tree(t) }, 201);
    }
    if (p === "git/commits") return yes({ sha: this.add(b.tree, b.parents[0]) }, 201);
    if (p === "git/refs/heads/main" && method === "PATCH") { const f = this.before; this.before = null; f?.(); if (this.commits.get(b.sha)!.parent !== this.head) return no(422, "Update is not a fast forward"); this.head = b.sha; return yes({}); }
    return no(404);
  }
}
