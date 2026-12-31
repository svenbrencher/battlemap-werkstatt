import { battlemapsBackup } from "./battlemaps/backup";
import type { BackupTool } from "./shared/backup";

/** Werkzeuge, deren Daten in die gemeinsame Sicherung gehören. Ein neues Werkzeug trägt sich hier ein. */
export const BACKUPS: BackupTool[] = [battlemapsBackup];
