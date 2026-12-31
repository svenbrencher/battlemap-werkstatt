import { expect, it } from "vitest";
import { createMap, PRESETS } from "../src/battlemaps/presets";
import { parseMap } from "../src/battlemaps/store";
import { byTime, castOf, clock, compass, filterOf, lightOf, NEUTRAL, parseSun, sunTag } from "../src/battlemaps/sun";

it("ohne Tageszeit bleibt alles wie bisher, zur Vorgabezeit fast genauso", () => {
  expect(filterOf({})).toBeNull(); expect(sunTag({})).toBe(""); const a = castOf({}), b = castOf({ sun: { t: NEUTRAL } });
  expect(b.dx).toBeCloseTo(a.dx, 1); expect(b.dy).toBeCloseTo(a.dy, 1); expect(filterOf({ sun: { t: NEUTRAL } })).toEqual({ sat: 1, mul: [1, 1, 1], lum: 1 });
});
it("morgens fallen Schatten lang nach Westen, abends nach Osten, mittags kurz", () => {
  expect(compass(byTime(7).dir)).toBe("W"); expect(compass(byTime(17).dir)).toBe("O"); expect(byTime(12).len).toBeLessThan(1); expect(byTime(7).len).toBeGreaterThan(3); expect(castOf({ sun: { t: 7 } }).dx).toBeLessThan(0);
});
it("jede Uhrzeit liefert gültige Werte", () => { for (let t = 0; t <= 24; t += 0.25) { const l = byTime(t), c = castOf({ sun: { t } }); for (const v of [l.bright, l.sat, l.mix, l.len, l.dir, c.dx, c.dy, c.a]) expect(Number.isFinite(v), String(t)).toBe(true); expect(l.tint).toMatch(/^#[0-9a-f]{6}$/); expect(l.len).toBeLessThanOrEqual(5); } expect(clock(24)).toBe("0:00"); });
it("Handwerte gehen vor, Dateien werden geprüft", () => {
  expect(lightOf({ t: 23, bright: 1 }).bright).toBe(1); expect(parseSun({ t: 99, len: -3, tint: "red", x: 1 })).toEqual({ t: 24, len: 0 }); expect(parseSun({})).toBeUndefined();
  const m = createMap(PRESETS[0], "square", 20, 20, true); m.sun = { t: 19, dir: 90 }; expect(parseMap(JSON.stringify(m)).sun).toEqual({ t: 19, dir: 90 });
});
