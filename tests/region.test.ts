import { describe, expect, it } from "vitest";
import { foundryScene } from "../src/foundry";
import { createMap, PRESETS } from "../src/presets";
import { prop } from "../src/props";
import { itemSize, lineLength, nearRoute, num, rollName, smooth, terrainAt, travel, warp } from "../src/region";
import { parseMap } from "../src/store";
import type { MapDoc, Route } from "../src/types";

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
    expect(travel(4, { per: 6, unit: "mi", bar: true }, 24)).toBe("1 Tag"); expect(travel(4, { per: 9.656, unit: "km", bar: true }, 24)).toBe("1 Tag"); expect(travel(1, { per: 6, unit: "mi", bar: true }, 24)).toBe("2 Stunden"); expect(num(2.54)).toBe("2,5");
  });
  it("würfelt für jede Schriftart Namen", () => { for (const k of ["t-title", "t-realm", "t-land", "t-water", "place"]) expect(rollName(k).length).toBeGreaterThan(3); expect(itemSize({ def: "r-city" } as never).w).toBe(1.7); });
  it("gibt Maßstab und Sicht an Foundry weiter", () => {
    const d = blank(); d.region = { per: 6, unit: "mi", bar: true }; const s = foundryScene(d, 70, "x.jpg") as { grid: { distance: number; units: string }; tokenVision: boolean };
    expect(s.grid).toMatchObject({ distance: 6, units: "mi" }); expect(s.tokenVision).toBe(false);
  });
});
