import type { BackupTool } from "./backup";
import { synced } from "./sync";

/** Schutz vor Datenverlust: dauerhafter Speicher und eine Erinnerung, wenn es sonst keine zweite Kopie gibt. */
const LAST = "letzte-sicherung", LATER = "sicherung-spaeter", DAY = 86_400_000;
const time = (k: string) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const stamp = (k: string, t: number) => { try { localStorage.setItem(k, String(t)); } catch { /* privates Fenster */ } dispatchEvent(new Event("backup")); };
export const saved = () => stamp(LAST, Date.now());
export const later = () => stamp(LATER, Date.now() + 7 * DAY);
export const forgetReminders = () => { localStorage.removeItem(LAST); localStorage.removeItem(LATER); };
export const lastSaved = () => time(LAST);

export const isKept = async () => { try { return !!(await navigator.storage?.persisted?.()); } catch { return false; } };
/** Bittet den Browser, die Daten nicht von selbst wegzuräumen. Manche fragen dafür nach, deshalb erst, wenn wirklich etwas entsteht. */
export async function protect() { try { if (!(await isKept())) await navigator.storage?.persist?.(); } catch { /* Der Browser entscheidet. */ } }

/** Erinnern, wenn Daten nur in diesem Browser liegen: erstmals nach 7 Tagen, dann 30 Tage nach der letzten Sicherung, sofern sich etwas geändert hat. */
export function isDue(now: number, t: { first: number; last: number } | null, last: number, snoozed: number, sync: boolean): boolean {
  if (!t || sync || now < snoozed) return false;
  return last ? t.last > last && now - last > 30 * DAY : now - t.first > 7 * DAY;
}
export async function due(tools: BackupTool[]): Promise<boolean> {
  const all = (await Promise.all(tools.map((t) => t.times()))).filter((x) => x !== null);
  return isDue(Date.now(), all.length ? { first: Math.min(...all.map((x) => x.first)), last: Math.max(...all.map((x) => x.last)) } : null, time(LAST), time(LATER), synced());
}
