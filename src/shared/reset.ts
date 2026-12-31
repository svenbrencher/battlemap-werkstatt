import { SHARED, type BackupTool } from "./backup";
import { forgetReminders } from "./keep";
import { forgetSync, syncDone, synced } from "./sync";
import { dialog, h, segmented, toast } from "./ui";

/** Setzt dieses Gerät zurück. Löscht nur eigene Einträge, denn unter derselben Adresse können fremde Seiten denselben Speicher nutzen. */
export async function reset(tools: BackupTool[], all: boolean) {
  const keys = [...SHARED, ...tools.flatMap((t) => t.settings)];
  // Selbst eingelesene Sprachen sind Inhalt, keine Einstellung.
  if (!all) { for (const k of keys) if (k !== "battlemap-languages") localStorage.removeItem(k); return; }
  const wipe = async () => {
    // Zuerst die Verbindung: Ein Abgleich darf das leere Gerät nicht für gelöschte Daten halten.
    forgetSync(); for (const t of tools) await t.clear();
    for (const k of keys) localStorage.removeItem(k); forgetReminders();
  };
  if (navigator.locks) await navigator.locks.request("werkstatt-sync", wipe); else await wipe();
}

export function openReset(tools: BackupTool[], backup: () => void) {
  let all = false, done = false; const body = h("div", { class: "stack" });
  const go = async () => {
    try { await reset(tools, all); } catch { toast("Der Browserspeicher antwortet nicht."); return; }
    done = true; body.replaceChildren(h("p", null, all ? "Alles gelöscht. Die App startet wie beim ersten Mal." : "Die Einstellungen sind zurückgesetzt."), h("div", { class: "row" }, h("button", { type: "button", class: "main", onclick: () => d.close() }, "Fertig")));
  };
  const draw = () => body.replaceChildren(
    segmented("Zurücksetzen", [["settings", "Nur Einstellungen"], ["all", "Alles löschen"]], all ? "all" : "settings", (v) => { all = v === "all"; draw(); }),
    h("p", null, all ? "Löscht alle Karten, eigenen Elemente, Böden, Stile und Einstellungen von diesem Gerät. Das lässt sich nicht rückgängig machen." : "Setzt Aussehen, Sprache, gewählten Stil, Favoriten und Exportvorgaben zurück. Karten, eigene Elemente, Stile und der Geräte-Sync bleiben."),
    all && synced() ? h("p", null, "Das Gerät wird auch vom Geräte-Sync getrennt. Im Repo und auf Deinen anderen Geräten bleibt alles erhalten.") : "",
    all && synced() && !syncDone() ? h("p", { class: "err" }, "Der letzte Abgleich ist nicht abgeschlossen. Neue Änderungen könnten verloren gehen.") : "",
    h("div", { class: "row" }, h("button", { type: "button", class: "danger", onclick: (e: Event) => { (e.currentTarget as HTMLButtonElement).disabled = true; void go(); } }, all ? "Alles löschen und neu starten" : "Einstellungen zurücksetzen"),
      all ? h("button", { type: "button", onclick: () => { d.close(); backup(); } }, "Erst sichern") : ""));
  draw(); const d = dialog("App zurücksetzen", body);
  d.addEventListener("close", () => { if (done) location.reload(); });
}
