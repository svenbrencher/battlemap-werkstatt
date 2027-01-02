import { tr } from "../shared/i18n";

/**
 * Läuft in Foundry, nicht in der Werkstatt. Lädt alle Bilder eines Pakets hoch und legt die Szene an.
 * Von Hand müsste man sonst jedes Möbelstück einzeln in den Dateibrowser laden.
 */
export const MACRO = `// Battlemap-Werkstatt: Foundry-Paket einlesen (Foundry VTT v14)
if (!game.user.isGM) return ui.notifications.warn("Nur die Spielleitung kann Karten einlesen.");
const FP = foundry.applications.apps.FilePicker.implementation;
const file = await foundry.applications.api.DialogV2.prompt({
  window: { title: "Battlemap einlesen" },
  content: '<p>Wähle das Foundry-Paket aus der Battlemap-Werkstatt.</p><input type="file" name="paket" accept=".json,application/json">',
  ok: { label: "Einlesen", callback: (event, button) => button.form.elements.paket.files[0] },
  rejectClose: false
});
if (!file) return;
try {
  const paket = JSON.parse(await file.text());
  if (!["battlemap-foundry", "battlemap-foundry-set"].includes(paket.kind)) throw new Error("Das ist kein Foundry-Paket aus der Battlemap-Werkstatt.");
  let dir = "";
  for (const part of paket.folder.split("/").filter(Boolean)) {
    const next = dir ? dir + "/" + part : part;
    const { dirs } = await FP.browse("data", dir);
    if (!dirs.some((d) => decodeURIComponent(d) === next)) await FP.createDirectory("data", next);
    dir = next;
  }
  ui.notifications.info("Battlemap: " + paket.files.length + " Bilder werden hochgeladen.");
  const paths = {};
  for (const f of paket.files) {
    const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
    const res = await FP.upload("data", dir, new File([bytes], f.name, { type: f.type }), {}, { notify: false });
    if (!res || !res.path) throw new Error("Hochladen von " + f.name + " ist fehlgeschlagen.");
    paths[f.name] = res.path;
  }
  // Jede Art von Figur bekommt einmal einen Akteur. Beim nächsten Paket wird er wiedergefunden, auch wenn er umbenannt oder verschoben ist.
  const wanted = paket.actors ?? [];
  if (wanted.length && typeof Actor !== "undefined" && game.actors) {
    const types = Actor.TYPES ?? [], type = types.includes("npc") ? "npc" : types.find((t) => t !== "base");
    const known = (a) => a.flags?.world?.battlemap, fresh = wanted.filter((w) => !game.actors.find((a) => known(a) === w.key));
    if (fresh.length) {
      const shelf = game.folders.find((f) => f.type === "Actor" && f.flags?.world?.battlemap) ?? await Folder.create({ name: "Battlemap-Figuren", type: "Actor", flags: { world: { battlemap: true } } });
      await Actor.createDocuments(fresh.map((w) => ({ name: w.name, type, folder: shelf.id, img: paths[w.src], flags: { world: { battlemap: w.key } }, prototypeToken: { name: w.name, width: w.size, height: w.size, disposition: w.side, texture: { src: paths[w.src] } } })));
    }
    for (const w of wanted) paths["akteur:" + w.key] = game.actors.find((a) => known(a) === w.key)?.id ?? null;
  }
  const list = paket.scenes ?? [paket.scene], made = [];
  const group = list.length > 1 ? await Folder.create({ name: paket.name, type: "Scene" }) : null;
  for (const one of list) {
    const data = JSON.parse(JSON.stringify(one), (k, v) => (typeof v === "string" && v.startsWith("@@") ? paths[v.slice(2)] : v));
    if (group) data.folder = group.id;
    const scene = await Scene.create(data);
    try { const t = await scene.createThumbnail(); await scene.update({ thumb: t.thumb }); } catch (e) { console.warn(e); }
    made.push(scene);
  }
  await made[paket.start ?? 0].view();
  if (made.length > 1) ui.notifications.info(made.length + " Szenen sind fertig.");
  else ui.notifications.info("Die Szene " + made[0].name + " ist fertig.");
} catch (e) {
  console.error(e);
  ui.notifications.error("Battlemap: " + e.message, { permanent: true });
}
`;
const TEXTS = ["Nur die Spielleitung kann Karten einlesen.", "Battlemap einlesen", "Wähle das Foundry-Paket aus der Battlemap-Werkstatt.", "Einlesen", "Das ist kein Foundry-Paket aus der Battlemap-Werkstatt.", "Bilder werden hochgeladen.", "Hochladen von", "ist fehlgeschlagen.", "Die Szene", "ist fertig.", "Szenen sind fertig.", "Battlemap-Figuren"];
/** Das Makro mit Meldungen in der Sprache der App. */
export const macroText = () => TEXTS.reduce((m, t) => m.replace(new RegExp(`(["> ])${t.replace(/[.]/g, "\\.")}(?=[" <])`, "g"), (_, a) => a + tr(t).replace(/["\\]/g, "")), MACRO);
