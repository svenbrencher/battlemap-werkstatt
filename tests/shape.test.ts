import { describe, expect, it } from "vitest";
import { PRESETS, createMap } from "../src/battlemaps/presets";
import { circle, dropPoint, flatten, reshape, splitWall, within } from "../src/battlemaps/shape";
import type { Door, MapDoc, Pt, Wall } from "../src/battlemaps/types";
import { doorPose } from "../src/battlemaps/walls";

const box: Pt[] = [[0, 0], [6, 0], [6, 4], [0, 4]];
const door = (seg: number, pos: number, len = 1): Door => ({ id: `d${seg}`, wall: "w", seg, pos, len, kind: "door", open: false });
const make = (pts: Pt[], closed: boolean, doors: Door[] = []): MapDoc => ({ ...createMap(PRESETS[0], "square", 20, 20, false), walls: [{ id: "w", pts, closed, style: "stone" } as Wall], doors, ground: [{ k: "poly", t: "wood", pts }] as MapDoc["ground"] });
const pose = (d: MapDoc, id: string) => doorPose(d.doors.find((x) => x.id === id)!, d.walls)!;

describe("Wände bearbeiten", () => {
  it("nimmt Tür und Boden mit", () => {
    const d = make(box, true, [door(1, 2)]), n = reshape(d, "w", [[0, 0], [8, 0], [8, 4], [0, 4]]);
    expect(pose(n, "d1").x).toBeCloseTo(8); expect(pose(n, "d1").y).toBeCloseTo(2);
    expect((n.ground[0] as { pts: Pt[] }).pts[1]).toEqual([8, 0]);
  });
  it("lässt Türen beim Einfügen und Entfernen von Punkten stehen", () => {
    const d = make(box, true, [door(0, 1.5), door(2, 2), door(3, 2)]), n = splitWall(d, d.walls[0], 0);
    for (const id of ["d0", "d2", "d3"]) { expect(pose(n, id).x).toBeCloseTo(pose(d, id).x); expect(pose(n, id).y).toBeCloseTo(pose(d, id).y); }
    const m = dropPoint(n, n.walls[0], 1); expect(m.walls[0].pts).toEqual(box);
    for (const id of ["d0", "d2", "d3"]) { expect(pose(m, id).x).toBeCloseTo(pose(d, id).x); expect(pose(m, id).y).toBeCloseTo(pose(d, id).y); }
  });
  it("entfernt beim Löschen eines Endpunkts nur die Tür auf diesem Stück", () => {
    const d = make([[0, 0], [4, 0], [4, 4]], false, [door(0, 2), door(1, 2)]);
    expect(dropPoint(d, d.walls[0], 0).doors.map((x) => [x.id, x.seg])).toEqual([["d1", 0]]);
    expect(dropPoint(d, d.walls[0], 2).doors.map((x) => [x.id, x.seg])).toEqual([["d0", 0]]);
  });
  it("behält beim ersten und letzten Punkt eines Raums gültige Türen", () => {
    const d = make([...box, [-1, 2]], true, [door(0, 3), door(2, 3), door(4, 1)]);
    for (const i of [0, 1, 2, 3, 4]) for (const x of dropPoint(d, d.walls[0], i).doors) { expect(x.seg).toBeLessThan(4); expect(x.pos).toBeGreaterThan(0); }
  });
  it("gibt einer Tür in der Rundung ein gerades Stück", () => {
    const ring = circle([10, 10], 3), d = make(ring, true), w = d.walls[0], L = Math.hypot(ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]);
    for (const seg of [0, 5, ring.length - 1]) {
      const f = flatten(d, w, seg, L / 2, 1)!; expect(f.len).toBeGreaterThan(0.95);
      const a = f.doc.walls[0].pts[f.seg], b = f.doc.walls[0].pts[f.seg + 1], m: Pt = [(ring[seg][0] + ring[(seg + 1) % ring.length][0]) / 2, (ring[seg][1] + ring[(seg + 1) % ring.length][1]) / 2];
      expect(Math.hypot((a[0] + b[0]) / 2 - m[0], (a[1] + b[1]) / 2 - m[1])).toBeLessThan(0.1);
      for (const p of f.doc.walls[0].pts) expect(Math.hypot(p[0] - 10, p[1] - 10)).toBeCloseTo(3, 0);
      const two = flatten({ ...f.doc, doors: [{ ...door(f.seg, f.pos, f.len), id: "alt" }] }, f.doc.walls[0], (f.seg + 8) % f.doc.walls[0].pts.length, 0.1, 1)!, p0 = doorPose({ ...door(f.seg, f.pos, f.len) }, f.doc.walls)!, p1 = pose(two.doc, "alt");
      expect(Math.hypot(p0.x - p1.x, p0.y - p1.y)).toBeLessThan(0.02);
    }
  });
  it("lässt echte Ecken stehen", () => { const d = make(box, true); expect(flatten(d, d.walls[0], 0, 0.2, 1)).toBeNull(); });
  it("erkennt Punkte im Lasso", () => { expect(within([3, 2], box)).toBe(true); expect(within([7, 2], box)).toBe(false); });
});
