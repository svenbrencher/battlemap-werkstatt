import { rollName } from "../src/battlemaps/names";
import { describe, expect, it } from "vitest";
import { foundryScene } from "../src/battlemaps/foundry";
import { createMap, PRESETS } from "../src/battlemaps/presets";
import { prop } from "../src/battlemaps/props";
import { itemSize, lineLength, nearRoute, num, smooth, terrainAt, warp } from "../src/battlemaps/region";
import { crossings, joinAt, joints } from "../src/battlemaps/ways";
import { travel, tripOf, TRIPS } from "../src/battlemaps/travel";
import { parseMap } from "../src/battlemaps/store";
import type { MapDoc, Route } from "../src/battlemaps/types";

const regions = PRESETS.filter((p) => p.region);
const blank = (): MapDoc => createMap(regions[0], "hexR", 24, 16, false);

describe("Regionalkarten", () => {
  it("Vorlagen tragen einen Maßstab, Battlemaps nicht", () => {
    expect(regions).toHaveLength(3);
    for (const p of PRESETS) expect(!!createMap(p, "hexR", 24, 16, true).region).toBe(!!p.region);
  });
  it("Beispielkarten verwenden nur bekannte Elemente", () => {
    for (const p of regions) for (const i of createMap(p, "hexR", 32, 22, true).items) expect(prop(i.def), i.def).toBeTruthy();
  });
  it("übersteht Sichern und Öffnen unverändert", () => {
    for (const p of regions) { const d = { ...createMap(p, "hexR", 32, 22, true), lights: [], dark: 0 }, s = JSON.stringify(d); expect(JSON.stringify(parseMap(s))).toBe(s); }
  });
  it("lässt Battlemaps beim Öffnen ohne neue Felder", () => {
    const s = JSON.stringify(createMap(PRESETS[0], "square", 24, 16, true)); const d = parseMap(s); expect("region" in d).toBe(false); expect("routes" in d).toBe(false);
  });
  it("repariert ungültige Maßstäbe und verwirft kaputte Wege", () => {
    const d = { ...blank(), region: { per: -3, unit: "Elle", bar: 1 }, routes: [{ id: "a", kind: "river", pts: [[1, 1]] }, { id: "b", kind: "tunnel", pts: [[1, 1], [2, 2]] }, { id: "c", kind: "road", pts: [[1, 1], [2, 2]] }] };
    const r = parseMap(JSON.stringify(d)); expect(r.region).toEqual({ per: 10, unit: "km", bar: true }); expect(r.routes!.map((x) => x.id)).toEqual(["c"]);
  });
  it("kennt das Gelände an einem Punkt", () => {
    const d = blank(); d.ground = [{ k: "stroke", t: "plain", w: 6, pts: [[5, 5], [15, 5]] }, { k: "stroke", t: "mount", w: 2, pts: [[10, 5]] }];
    expect(terrainAt(d, warp([10, 5]))).toBe("mount"); expect(terrainAt(d, warp([14, 5]))).toBe("plain"); expect(terrainAt(d, [10, 14])).toBe("sea");
  });
  it("glättet Wege durch ihre Punkte und findet sie wieder", () => {
    const r: Route = { id: "r", kind: "road", pts: [[0, 0], [4, 2], [8, 0]] }, l = smooth(r.pts);
    expect(l).toContainEqual([4, 2]); expect(nearRoute(r, [4, 2])).toBeLessThan(0.01); expect(nearRoute(r, [4, 9])).toBeGreaterThan(5); expect(lineLength(l)).toBeGreaterThan(8);
  });
  it("rechnet Reisezeiten in beiden Einheiten gleich", () => {
    const mi = { per: 6, unit: "mi", bar: true } as const, km = { per: 6 * 1.609344, unit: "km", bar: true } as const;
    expect(travel(4, mi, 3, 8)).toBe("1 Tag"); expect(travel(4, km, 3, 8)).toBe("1 Tag"); expect(travel(1, mi, 3, 8)).toBe("2 Stunden"); expect(travel(0.5, mi, 3, 8)).toBe("1 Stunde"); expect(travel(1, mi, 20, 24)).toBe("20 Minuten"); expect(num(2.54)).toBe("2,5");
  });
  it("Tagesstrecken entsprechen der Reisetabelle", () => {
    const day = (id: string, hours?: number, tireless = false) => { const t = tripOf({ id: id as never, hours: hours ? { [id]: hours } : {}, tireless }); return t.mph.map((m) => Math.round(m * t.hours)); };
    expect(TRIPS).toHaveLength(7);
    for (const id of ["foot", "ride", "coach"]) expect(day(id)).toEqual([16, 24, 32]);
    expect(day("ride", undefined, true)).toEqual([32, 48, 64]); expect(day("foot", undefined, true)).toEqual([16, 24, 32]);
    for (const id of ["sail", "row"]) { expect(day(id, 8)).toEqual([11, 16, 21]); expect(day(id, 16)).toEqual([21, 32, 43]); expect(day(id, 24)).toEqual([32, 48, 64]); }
    expect(day("air", 8)).toEqual([107, 160, 213]); expect(day("air")).toEqual([320, 480, 640]); expect(day("griffin")).toEqual([48, 72, 96]);
  });
  const way = (id: string, kind: Route["kind"], ...pts: [number, number][]): Route => ({ id, kind, pts });
  it("findet Kreuzungen, Einmündungen und Gabelungen, aber keine bloße Verlängerung", () => {
    expect(joints([way("a", "road", [0, 5], [10, 5]), way("b", "road", [5, 0], [5, 10])])).toMatchObject([{ x: 5, y: 5, trail: false }]);
    expect(joints([way("a", "road", [0, 5], [10, 5]), way("b", "road", [5, 5], [5, 10])])).toHaveLength(1);
    expect(joints([way("a", "road", [0, 5], [5, 5]), way("b", "road", [5, 5], [9, 8])])).toHaveLength(0);
    expect(joints([way("a", "road", [0, 5], [5, 5]), way("b", "road", [5, 5], [9, 8]), way("c", "road", [5, 5], [9, 2])])).toHaveLength(1);
    expect(joints([way("a", "road", [0, 5], [10, 5]), way("b", "border", [5, 0], [5, 10])])).toHaveLength(0);
    expect(joinAt([5, 5.2], [way("a", "road", [0, 5], [10, 5])], 0.3)).toEqual([5, 5]); expect(joinAt([5, 5.2], [way("a", "river", [0, 5], [10, 5])], 0.3)).toBeNull(); expect(joinAt([9.9, 5.1], [way("a", "road", [0, 5], [10, 5])], 0.3)).toEqual([10, 5]);
  });
  it("setzt Brücken für Straßen und Furten für Pfade und merkt sich Umgestelltes", () => {
    const river = way("f", "river", [6, 0], [6, 12]), road = way("a", "road", [0, 4], [12, 4]), trail = way("b", "trail", [0, 8], [12, 8]), x = crossings([river, road, trail]);
    expect(x.map((o) => o.kind)).toEqual(["bridge", "ford"]); expect(Math.abs(x[0].x - 6)).toBeLessThan(0.7); expect(x[0].len).toBeGreaterThan(0.25);
    const d = blank(); d.routes = [river, { ...road, over: { [x[0].key]: "ford", quatsch: "tunnel" as never } }, { ...trail, over: 7 as never }]; const p = parseMap(JSON.stringify(d));
    expect(crossings(p.routes!).map((o) => o.kind)).toEqual(["ford", "ford"]); expect(p.routes![1].over).toEqual({ [x[0].key]: "ford" }); expect("over" in p.routes![2]).toBe(false);
    expect(crossings([way("s", "sail", [0, 4], [12, 4]), river])).toHaveLength(0);
  });
  it("würfelt für jede Schriftart Namen", () => { for (const k of ["t-title", "t-realm", "t-land", "t-water", "place"]) expect(rollName(k).length).toBeGreaterThan(3); expect(itemSize({ def: "r-city" } as never).w).toBe(1.7); });
  it("gibt Maßstab und Sicht an Foundry weiter", () => {
    const d = blank(); d.region = { per: 6, unit: "mi", bar: true }; const s = foundryScene(d, 70, "x.jpg") as { grid: { distance: number; units: string }; tokenVision: boolean };
    expect(s.grid).toMatchObject({ distance: 6, units: "mi" }); expect(s.tokenVision).toBe(false);
  });
});
