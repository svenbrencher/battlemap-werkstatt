import { num } from "./region";
import type { Region } from "./types";

/*
 * Reisearten nach der Tabelle „5e Travel Speeds“. Tempo in Meilen je Stunde, ungerundet aus der Bewegungsrate:
 * 30 Fuß je Runde ergeben 3 Meilen je Stunde. Tagesstrecken der Tabelle folgen daraus.
 */
export type TripId = "foot" | "ride" | "coach" | "sail" | "row" | "air" | "griffin";
type Speeds = [slow: number, normal: number, fast: number];
export interface Trip { id: TripId; name: string; mph: Speeds; hours: number; /** Fahrzeuge fahren je nach Mannschaft länger. */ shifts?: number[]; tireless?: Speeds; note: string }
const pace = (feet: number): Speeds => [(feet / 10) * (2 / 3), feet / 10, (feet / 10) * (4 / 3)];
export const TRIPS: Trip[] = [
  { id: "foot", name: "Zu Fuß", mph: pace(30), hours: 8, note: "Acht Stunden am Tag." },
  { id: "ride", name: "Reittier", mph: pace(30), hours: 8, tireless: pace(60), note: "Acht Stunden am Tag. Laut Regel kommt eine Gruppe beritten auf Dauer so schnell voran wie zu Fuß." },
  { id: "coach", name: "Kutsche", mph: pace(30), hours: 8, note: "Acht Stunden am Tag, so schnell wie zu Fuß." },
  { id: "sail", name: "Segelschiff", mph: pace(20), hours: 24, shifts: [8, 16, 24], note: "24 Stunden am Tag setzen eine Mannschaft voraus, die sich abwechselt." },
  { id: "row", name: "Ruderboot", mph: pace(20), hours: 8, shifts: [8, 16, 24], note: "Strömung ist nicht eingerechnet." },
  { id: "air", name: "Luftschiff", mph: pace(200), hours: 24, shifts: [8, 16, 24], note: "Werte des Lyrandar-Luftschiffs aus Eberron." },
  { id: "griffin", name: "Greif", mph: pace(80), hours: 9, note: "Neun Stunden am Tag, in drei Etappen zu drei Stunden." },
];
export const PACES = ["Langsam", "Normal", "Schnell"] as const;
export interface TripChoice { id: TripId; /** Stunden je Tag, wo wählbar */ hours: Partial<Record<TripId, number>>; tireless: boolean }
export function tripOf(c: TripChoice): { trip: Trip; mph: Speeds; hours: number } {
  const trip = TRIPS.find((t) => t.id === c.id) ?? TRIPS[0]; return { trip, mph: (c.tireless && trip.tireless) || trip.mph, hours: c.hours[trip.id] ?? trip.hours };
}
/** Reisezeit: Minuten, Stunden oder Reisetage. */
export function travel(cells: number, r: Region, mph: number, hours: number): string {
  const h = (cells * r.per) / (r.unit === "km" ? 1.609344 : 1) / mph;
  if (h < 0.96) return `${Math.max(5, Math.round((h * 60) / 5) * 5)} Minuten`;
  const v = h < hours * 0.95 ? h : h / hours, one = num(v) === "1"; return `${num(v)} ${v === h ? (one ? "Stunde" : "Stunden") : one ? "Tag" : "Tage"}`;
}
