import { battlemapsBackup } from "./battlemaps/backup";
import { battlemapsSync } from "./battlemaps/sync";
import type { BackupTool } from "./shared/backup";
import type { SyncTool } from "./shared/sync";

/** Werkzeuge, deren Daten in Sicherung und Geräte-Sync gehören. Ein neues Werkzeug trägt sich hier ein. */
export const BACKUPS: BackupTool[] = [battlemapsBackup];
export const SYNCS: SyncTool[] = [battlemapsSync];
