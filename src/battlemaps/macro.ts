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
  if (paket.kind !== "battlemap-foundry") throw new Error("Das ist kein Foundry-Paket aus der Battlemap-Werkstatt.");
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
  const data = JSON.parse(JSON.stringify(paket.scene), (k, v) => (typeof v === "string" && v.startsWith("@@") ? paths[v.slice(2)] : v));
  const scene = await Scene.create(data);
  try { const t = await scene.createThumbnail(); await scene.update({ thumb: t.thumb }); } catch (e) { console.warn(e); }
  await scene.view();
  ui.notifications.info("Die Szene " + scene.name + " ist fertig.");
} catch (e) {
  console.error(e);
  ui.notifications.error("Battlemap: " + e.message, { permanent: true });
}
`;
const TEXTS = ["Nur die Spielleitung kann Karten einlesen.", "Battlemap einlesen", "Wähle das Foundry-Paket aus der Battlemap-Werkstatt.", "Einlesen", "Das ist kein Foundry-Paket aus der Battlemap-Werkstatt.", "Bilder werden hochgeladen.", "Hochladen von", "ist fehlgeschlagen.", "Die Szene", "ist fertig."];
/** Das Makro mit Meldungen in der Sprache der App. */
export const macroText = () => TEXTS.reduce((m, t) => m.replace(new RegExp(`(["> ])${t.replace(/[.]/g, "\\.")}(?=[" <])`, "g"), (_, a) => a + tr(t).replace(/["\\]/g, "")), MACRO);
