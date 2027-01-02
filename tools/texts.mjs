// Sammelt alle deutschen Texte der App aus dem Quelltext. Aus `${n} Elemente` wird "{0} Elemente".
import { readdirSync, readFileSync } from "node:fs";
import { parseAst } from "vite";

const SKIP_FILES = new Set(["names.ts"]);
// Attribute, deren Wert nie angezeigt wird
const SKIP_PROPS = new Set(["class", "type", "id", "accept", "d", "style", "inputMode", "step", "min", "max", "role", "enterKeyHint", "fillStyle", "strokeStyle", "font", "key", "kind", "code", "def"]);
const wordy = (s) => /[A-Za-zÄÖÜäöüß]{2}/.test(s.replace(/\{\d+\}/g, ""));
const looksGerman = (t, s = t.replace(/\{\d+\}/g, "")) => wordy(t) && !s.includes("\n") && !/^[a-z0-9_:.#/-]+$/.test(s) && !/^(#|rgb|hsl|data:|https?:|\.\/|[a-z-]+\/)/.test(s) && !/^[MmLlHhVvCcSsQqAaZz\d\s.,-]+$/.test(s) && !/[;{}]\s*$|=>|querySelector|^\[|^\.[a-z]|px |\bvar\(/.test(s);

/** Bewusst ohne Übersetzung: Tasten, Kennungen, Schriften, Eigennamen. */
export const IGNORE = /^(Space|Backspace|Delete|Escape|Home|End|PageUp|PageDown|Enter|Files|GET|PUT|POST|PATCH|NFKD|viewBox|hexR|hexQ|AbortError|changeLevel|adjustDarknessLevel|serviceWorker|iPhone|iPad|Computer|Deutsch|English|Bearer .*|blob .*|raw:.*|@@.*|cat:.*|github_pat.*|default.*|ABC.*|input.*|dialog.*|meta.*|translate.*|\(.*|'.*|Abgleich: .*|Battlemap-Werkstatt \{0\}|Translate only .*|\0.*)$/s;

// Themen stehen als Kürzel an den Elementen: "kerker gruft". Ihre Namen übersetzt taxonomy.ts.
const CODES = new Set([...readFileSync("src/battlemaps/taxonomy.ts", "utf8").matchAll(/\["([a-z]+)", "[A-ZÄÖÜ]/g)].map((m) => m[1]));
const themes = (s) => s.split(" ").every((w) => CODES.has(w));

export function collect(dir = "src") {
  const out = new Map();
  for (const f of readdirSync(dir, { recursive: true }).map(String).filter((x) => x.endsWith(".ts") && !SKIP_FILES.has(x.split("/").pop()))) {
    const add = (s) => { const k = s.trim(); if (looksGerman(k) && !IGNORE.test(k) && !themes(k) && !out.has(k)) out.set(k, f); };
    const visit = (n) => {
      if (Array.isArray(n)) { n.forEach(visit); return; }
      if (!n || typeof n !== "object" || typeof n.type !== "string" || n.type === "ImportDeclaration" || /^TS(?!NonNull|As|Satisfies)/.test(n.type)) return;
      if (n.type === "Property") { if (!SKIP_PROPS.has(n.key.name ?? n.key.value)) visit(n.value); return; }
      if (n.type === "Literal") { if (typeof n.value === "string") add(n.value); return; }
      if (n.type === "TemplateLiteral") { add(n.quasis.map((q, i) => (i ? `{${i - 1}}` : "") + q.value.cooked).join("")); visit(n.expressions); return; }
      for (const [k, v] of Object.entries(n)) if (k !== "typeAnnotation") visit(v);
    };
    visit(parseAst(readFileSync(`${dir}/${f}`, "utf8"), { lang: "ts" }).body);
  }
  return out;
}
if (process.argv[1]?.endsWith("texts.mjs")) for (const [k, f] of collect()) console.log(`${f}\t${JSON.stringify(k)}`);
