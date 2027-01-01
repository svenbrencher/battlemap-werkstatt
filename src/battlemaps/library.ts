import { levelDocs } from "./levels";
import { locale, tr } from "../shared/i18n";
import { floorPart } from "./parts";
import { assets, cleanTag, floorAssets, isFav, layerFor, ownCats, propAssets, recent, removeAsset, saveAssets, sets, type Asset } from "./assets";
import { active, lacking } from "./looks";
import { allProps, CATEGORIES, REGION_CATEGORIES } from "./props";
import { openEdit } from "./sheet";
import { isTemplate, templates } from "./templates";
import { listMaps } from "./store";
import { allFloors, FLOOR_CATEGORIES, floorCat } from "./textures";
import { dialog, h, icon, toast } from "../shared/ui";

/*
 * Die Bibliothek für Elemente und Böden: Ablagen, Suche, Tags, Sortierung und Aufräumen.
 * Eigene Ablagen stehen als Text am Element selbst. Damit gleicht der Geräte-Sync sie ohne Zutun mit ab.
 */
export interface Entry { id: string; name: string; cat: string; own?: Asset }
/** view: alle, fav, neu, eigene, fehlt, cat:<Name> oder set:<Kennung>. */
export interface Filter { floors: boolean; region: boolean; view: string; query: string; tag: string }
export type Sort = "std" | "name" | "new" | "size";

let sort: Sort = "std";
try { sort = (localStorage.getItem("sortierung") as Sort) || "std"; } catch { /* Vorgabe genügt */ }
const SORTS: [Sort, string][] = [["std", "Nach Ablage"], ["name", "Name A bis Z"], ["new", "Neueste zuerst"], ["size", "Größe"]];

export function entries(f: Filter): Entry[] {
  if (f.floors) return allFloors().map((t) => ({ id: t.id, name: t.name, cat: floorCat(t), own: assets.get(t.id) }));
  const std = f.region ? REGION_CATEGORIES : CATEGORIES;
  return [...allProps().filter((p) => p.id.startsWith("u-") || std.includes(p.cat)).map((p) => ({ id: p.id, name: p.name, cat: p.cat, own: assets.get(p.id) })), ...[...templates.values()].filter((t) => !!t.region === f.region).sort((a, b) => b.at - a.at).map((t) => ({ id: t.id, name: t.name, cat: TEMPLATES }))];
}
/** Ablage der Objektvorlagen. */
export const TEMPLATES = "Vorlagen";
const stdCats = (f: Filter) => (f.floors ? FLOOR_CATEGORIES : f.region ? REGION_CATEGORIES : CATEGORIES);

/** Alle Ablagen mit Anzahl, gegliedert für das Auswahlfeld. */
export function views(f: Filter): { group: string; list: [string, string, number][] }[] {
  const all = entries(f), n = (k: string) => all.filter((e) => e.cat === k).length, rec = recent();
  const std = [...stdCats(f), ...(f.floors ? [] : [...CATEGORIES, ...REGION_CATEGORIES].filter((c) => !stdCats(f).includes(c) && n(c)))];
  return [
    { group: "Überblick", list: [["alle", f.floors ? "Alle Böden" : "Alle Elemente", all.length], ...(f.floors ? [] : [["fav", "Favoriten", all.filter((e) => isFav(e.id)).length], ["neu", "Zuletzt benutzt", all.filter((e) => rec.includes(e.id)).length]] as [string, string, number][]), ["eigene", "Alle eigenen", all.filter((e) => e.own).length], ...(active() ? [["fehlt", `Ohne Bild in „${active()!.name}“`, all.filter((e) => lacking(partOf(f, e.id))).length]] as [string, string, number][] : [])] },
    { group: "Vorgegebene Ablagen", list: std.map((c) => [`cat:${c}`, c, n(c)]) },
    ...(f.floors ? [] : [{ group: TEMPLATES, list: [[`cat:${TEMPLATES}`, "Meine Vorlagen", n(TEMPLATES)]] as [string, string, number][] }]),
    { group: "Eigene Ablagen", list: ownCats(f.floors).map((c) => [`cat:${c}`, c, n(c)]) },
    { group: "Importierte Sets", list: sets(f.floors).map((s) => [`set:${s.id}`, s.name, s.list.length]) },
  ];
}

/** Kennung im Stil. Böden tragen dort einen Vorsatz. */
const partOf = (f: Filter, id: string) => (f.floors ? floorPart(id) : id);
/** Treffer für Ablage, Tag und Suche. Eine Suche geht immer durch die ganze Bibliothek. */
export function find(f: Filter): Entry[] {
  const q = f.query.trim().toLowerCase().replace(/^#/, ""), all = entries(f), rec = recent(), order = [...stdCats(f), ...ownCats(f.floors)];
  let l = q ? all.filter((e) => [e.name, e.cat, tr(e.name), tr(e.cat), e.own?.setName ?? "", ...(e.own?.tags ?? [])].some((t) => t.toLowerCase().includes(q)))
    : f.view === "alle" ? all : f.view === "eigene" ? all.filter((e) => e.own) : f.view === "fehlt" ? all.filter((e) => lacking(partOf(f, e.id))) : f.view === "fav" ? all.filter((e) => isFav(e.id)) : f.view === "neu" ? rec.flatMap((id) => all.find((e) => e.id === id) ?? [])
    : f.view.startsWith("set:") ? all.filter((e) => e.own?.set === f.view.slice(4)) : all.filter((e) => e.cat === f.view.slice(4));
  if (f.tag) l = l.filter((e) => e.own?.tags?.includes(f.tag));
  const area = (e: Entry) => (e.own ? e.own.w * e.own.h : sizes.get(e.id) ?? 0);
  if (sort === "name") l = [...l].sort((a, b) => tr(a.name).localeCompare(tr(b.name), locale()));
  else if (sort === "new") l = [...l].sort((a, b) => (b.own?.created ?? 0) - (a.own?.created ?? 0));
  else if (sort === "size") l = [...l].sort((a, b) => area(a) - area(b));
  else if (f.view !== "neu" && !f.view.startsWith("set:")) l = [...l].sort((a, b) => rank(order, a.cat) - rank(order, b.cat));
  return l;
}
const rank = (order: string[], c: string) => { const n = order.indexOf(c); return n < 0 ? 999 : n; };
const sizes = new Map(allProps().map((p) => [p.id, p.w * p.h]));

/** Tags der gewählten Ablage, häufige zuerst. */
export function tagsOf(f: Filter): string[] {
  const n = new Map<string, number>(); for (const e of find({ ...f, tag: "" })) for (const t of e.own?.tags ?? []) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], locale())).map((x) => x[0]);
}

/** Auswahlfeld der Ablagen. Auf iPhone und iPad öffnet es die gewohnte Systemliste, die auch lange Listen verträgt. */
export function viewPicker(f: Filter, on: () => void): HTMLSelectElement {
  const s = h("select", { class: "views", "aria-label": "Ablage", onchange: () => { f.view = s.value; f.tag = ""; f.query = ""; on(); } });
  const v = views(f); if (!v.some((g) => g.list.some(([k]) => k === f.view))) f.view = "alle";
  for (const g of v) if (g.list.length) s.append(h("optgroup", { label: g.group }, g.list.map(([k, t, n]) => h("option", { value: k, selected: k === f.view && !f.query }, `${t} (${n})`))));
  if (f.query) s.prepend(h("option", { value: f.view, selected: true }, "Suche in allen"));
  return s;
}
export function tagRow(f: Filter, on: () => void): HTMLElement | null {
  const t = tagsOf(f); if (f.tag && !t.includes(f.tag)) f.tag = ""; if (!t.length) return null;
  return h("div", { class: "tags", role: "group", "aria-label": "Tags" }, t.map((x) => h("button", { type: "button", "aria-pressed": String(x === f.tag), onclick: () => { f.tag = f.tag === x ? "" : x; on(); } }, `#${x}`)));
}
export const nothing = (f: Filter) => h("p", { class: "hint" }, f.query ? `Zu „${f.query}“ gibt es nichts.` : f.view === "fav" ? "Noch leer. Wähle ein Element auf der Karte und tippe auf den Stern." : f.view === "neu" ? "Noch leer. Hier erscheint, was Du zuletzt gesetzt hast." : f.view === "eigene" ? "Noch leer. Importiere eigene Bilder." : f.view === `cat:${TEMPLATES}` ? "Noch leer. Wähle unter „Bearbeiten“ mehrere Elemente oder einen Raum und tippe auf „Als Vorlage sichern“." : "Diese Ablage ist leer.");

/** Ausrufezeichen an Elementen, die im gewählten Stil noch kein Bild haben. */
export const lackMark = () => h("span", { class: "lack", role: "img", "aria-label": "fehlt im Stil", title: `Im Stil „${active()?.name}“ noch ohne Bild` }, "!");

export interface Browse { filter: Filter; pic: (e: Entry) => HTMLElement; current: string | null; pick: (e: Entry) => void; add: () => void; changed: () => void; sheets: (ids: string[], label: string) => void; looks: () => void }

/** Die ganze Bibliothek in einem Fenster: senkrecht blättern, filtern, sortieren, aufräumen. */
export function openLibrary(o: Browse) {
  const f = o.filter, picked = new Set<string>(); let tidy = false;
  const head = h("div", { class: "libhead" }), tags = h("div", null), grid = h("div", { class: "libgrid" }), foot = h("div", { class: "libfoot" }), again = () => draw();
  const d = dialog(f.floors ? "Böden" : "Elemente", head, tags, grid, foot); d.classList.add("wide", "library"); d.addEventListener("close", () => { removeEventListener("look", again); o.changed(); }); addEventListener("look", again);
  const search = h("input", { type: "search", placeholder: "Name oder Tag suchen", "aria-label": "Suchen", value: f.query, oninput: () => { f.query = search.value; draw(false); } });

  const shown = () => find(f).filter((e) => !tidy || e.own), chosen = () => [...picked].flatMap((id) => assets.get(id) ?? []);
  function draw(all = true) {
    if (all) head.replaceChildren(viewPicker(f, () => { search.value = ""; picked.clear(); draw(); }), search,
      h("select", { "aria-label": "Sortierung", onchange: (e: Event) => { sort = (e.target as HTMLSelectElement).value as Sort; try { localStorage.setItem("sortierung", sort); } catch { /* privates Fenster */ } draw(false); } }, SORTS.map(([k, t]) => h("option", { value: k, selected: k === sort }, t))),
      h("button", { type: "button", "aria-pressed": String(tidy), class: "toggle", onclick: () => { tidy = !tidy; picked.clear(); draw(); } }, tidy ? "Fertig" : "Aufräumen"));
    tags.replaceChildren(tagRow(f, () => draw(false)) ?? "");
    const l = shown();
    grid.replaceChildren(...(tidy || f.view === `cat:${TEMPLATES}` ? [] : [h("button", { type: "button", class: "tile add", onclick: () => { d.close(); o.add(); } }, icon("plus"), "Importieren")]), ...l.map((e) => {
      const b = h("button", { type: "button", class: "tile", "aria-pressed": String(tidy ? picked.has(e.id) : e.id === o.current), onclick: () => {
        if (!tidy) { d.close(); o.pick(e); return; }
        picked.has(e.id) ? picked.delete(e.id) : picked.add(e.id); b.setAttribute("aria-pressed", String(picked.has(e.id))); bar();
      } }, o.pic(e), e.name, lacking(partOf(f, e.id)) && lackMark()); return b;
    }), ...(l.length ? [] : [tidy ? h("p", { class: "hint" }, "Aufräumen lassen sich nur eigene Elemente. In dieser Ablage liegen keine.") : nothing(f)]));
    bar();
  }
  function bar() {
    foot.classList.toggle("plain", !tidy);
    if (!tidy) {
      const l = shown(), sel = head.querySelector("select")!, label = f.query ? `Suche „${f.query}“` : sel.selectedOptions[0]?.text.replace(/ \(\d+\)$/, "") ?? "Auswahl";
      foot.replaceChildren(h("button", { type: "button", onclick: o.looks }, `Stil: ${active()?.name ?? "Standard"}`), h("button", { type: "button", disabled: l.every((e) => isTemplate(e.id)), onclick: () => o.sheets(l.filter((e) => !isTemplate(e.id)).map((e) => partOf(f, e.id)), label) }, "Spritesheets ausgeben")); return;
    }
    const n = picked.size, act = (t: string, on: () => void, cls = "") => h("button", { type: "button", disabled: !n, class: cls, onclick: on }, t), l = shown(), every = l.length > 0 && l.every((e) => picked.has(e.id));
    const isOwnCat = f.view.startsWith("cat:") && !stdCats(f).includes(f.view.slice(4));
    foot.replaceChildren(h("strong", { role: "status" }, n ? `${n} ausgewählt` : "Tippe an, was Du ordnen willst"),
      h("button", { type: "button", disabled: !l.length, onclick: () => { if (every) picked.clear(); else l.forEach((e) => picked.add(e.id)); draw(false); } }, every ? "Keine" : "Alle"),
      act("Verschieben", move), act("Tags", tag), act("Bearbeiten", () => openEdit(chosen(), () => draw())), act("Löschen", del, "danger"),
      ...(isOwnCat ? [h("button", { type: "button", onclick: rename }, "Ablage umbenennen")] : []));
  }
  async function store(l: Asset[], done: string) { try { await saveAssets(l); toast(done); picked.clear(); draw(); return true; } catch { toast("Speichern klappt nicht. Vielleicht ist der Speicher voll."); return false; } }

  function move() {
    const l = chosen(), cat = catSelect(l[0].cat, f.floors, () => sync()), sync = () => { role.parentElement!.hidden = !needs(); }, std = [...CATEGORIES, ...REGION_CATEGORIES], needs = () => !f.floors && !std.includes(cat.value);
    const role = h("select", null, ([["", "Wie bisher"], ["objects", "Beweglich, wird in Foundry ein Tile"], ["static", "Fester Teil der Karte"], ["creatures", "Kreatur oder Figur"]] as const).map(([v, t]) => h("option", { value: v }, t)));
    const q = dialog("In Ablage verschieben", h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Ablage"), cat), h("label", { class: "field" }, h("span", null, "Ebene"), role),
      h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: async () => {
        const to = cat.value; if (!to) return;
        const ok = await store(l.map((a) => { const { layer: _, ...rest } = a; return { ...rest, cat: to, ...(needs() ? { layer: (role.value || layerFor(a)) as Asset["layer"] } : {}) }; }), `${l.length === 1 ? `„${l[0].name}“ liegt` : `${l.length} Elemente liegen`} jetzt in „${to}“.`); if (ok) q.close();
      } }, "Verschieben"), h("button", { type: "button", onclick: () => q.close() }, "Abbrechen"))));
    sync();
  }
  function tag() {
    const l = chosen(), has = [...new Set(l.flatMap((a) => a.tags ?? []))].sort((a, b) => a.localeCompare(b, locale())), off = new Set<string>();
    const all = [...new Set((f.floors ? floorAssets() : propAssets()).flatMap((a) => a.tags ?? []))].filter((t) => !has.includes(t)).sort((a, b) => a.localeCompare(b, locale()));
    const field = h("input", { type: "text", placeholder: "z. B. Taverne, kaputt", autocapitalize: "off", maxLength: 200 });
    const row = (list: string[], on: (t: string, b: HTMLElement) => void, pressed: boolean) => h("div", { class: "tags" }, list.map((t) => { const b: HTMLElement = h("button", { type: "button", "aria-pressed": String(pressed), onclick: () => on(t, b) }, `#${t}`); return b; }));
    const q = dialog("Tags", h("div", { class: "stack" },
      h("label", { class: "field" }, h("span", null, "Neue Tags, mit Komma getrennt"), field),
      ...(all.length ? [h("div", { class: "field" }, h("span", null, "Schon vergeben, antippen fügt hinzu"), row(all, (t, b) => { field.value = [...splitTags(field.value), t].join(", "); b.remove(); }, false))] : []),
      ...(has.length ? [h("div", { class: "field" }, h("span", null, "An der Auswahl, antippen entfernt"), row(has, (t, b) => { off.has(t) ? off.delete(t) : off.add(t); b.setAttribute("aria-pressed", String(!off.has(t))); }, true))] : []),
      h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: async () => {
        const add = splitTags(field.value), ok = await store(l.map((a) => { const { tags: old, ...rest } = a, t = [...new Set([...(old ?? []).filter((x) => !off.has(x)), ...add])].slice(0, 30); return t.length ? { ...rest, tags: t } : rest; }), "Tags gesichert."); if (ok) q.close();
      } }, "Tags sichern"), h("button", { type: "button", onclick: () => q.close() }, "Abbrechen"))));
  }
  function rename() {
    const old = f.view.slice(4); askCat("Ablage umbenennen", old, async (to) => { const l = (f.floors ? floorAssets() : propAssets()).filter((a) => a.cat === old); f.view = `cat:${to}`; await store(l.map((a) => ({ ...a, layer: f.floors ? undefined : layerFor(a), cat: to })), `Die Ablage heißt jetzt „${to}“.`); });
  }
  async function del() {
    const l = chosen(), used = await usedOn(l.map((a) => a.id));
    const q = dialog("Löschen", h("p", null, `${l.length === 1 ? `„${l[0].name}“ wird` : `${l.length} Elemente werden`} gelöscht. ${used.length ? `Auf ${used.join(", ")} bleiben Platzhalter stehen.` : "Keine gespeicherte Karte oder Vorlage verwendet sie."}`),
      h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: async () => { try { for (const a of l) await removeAsset(a.id); } catch { toast("Löschen klappt gerade nicht."); } q.close(); picked.clear(); draw(); } }, "Löschen"), h("button", { type: "button", onclick: () => q.close() }, "Behalten")));
  }
  draw();
}

export const splitTags = (s: string) => [...new Set(s.split(",").map(cleanTag).filter(Boolean))];
export async function usedOn(ids: string[]): Promise<string[]> {
  const s = new Set<string>(ids); return (await listMaps().catch(() => [])).filter((m) => levelDocs(m.doc).some((d) => d.items.some((i) => s.has(i.def)) || d.ground.some((g) => s.has(g.t)) || s.has(d.base))).map((m) => `„${m.name}“`)
    .concat([...templates.values()].filter((t) => t.items.some((i) => s.has(i.def)) || t.ground.some((g) => s.has(g.t))).map((t) => `„${t.name}“`));
}
function askCat(title: string, value: string, on: (v: string) => void) {
  const field = h("input", { type: "text", value, maxLength: 40, placeholder: "z. B. Schiffe", required: true });
  const q = dialog(title, h("form", { class: "stack", onsubmit: (e: Event) => { e.preventDefault(); const v = field.value.trim(); if (!v) return; q.close(); on(v); } }, h("label", { class: "field" }, h("span", null, "Name der Ablage"), field), h("div", { class: "row" }, h("button", { type: "submit", class: "main" }, "Übernehmen"))));
  field.focus();
}
/** Auswahl einer Ablage. „Neue Ablage …“ legt eine an. */
export function catSelect(value: string, floors: boolean, on: (v: string) => void): HTMLSelectElement {
  const NEW = "\u0000neu", fill = () => { const std = floors ? FLOOR_CATEGORIES : [...CATEGORIES, ...REGION_CATEGORIES.filter((c) => !CATEGORIES.includes(c))], own = ownCats(floors); if (!std.includes(value) && !own.includes(value)) own.push(value); s.replaceChildren(...[...std, ...own].map((c) => h("option", { value: c, selected: c === value }, c)), h("option", { value: NEW }, "Neue Ablage …")); };
  const s: HTMLSelectElement = h("select", { "aria-label": "Ablage", onchange: () => { if (s.value !== NEW) { value = s.value; on(value); return; } s.value = value; askCat("Neue Ablage", "", (v) => { value = v; fill(); on(v); }); } });
  fill(); return s;
}
