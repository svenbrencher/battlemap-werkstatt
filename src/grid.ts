import type { Grid, GridKind, Pt } from "./types";

/*
 * Hexmaße wie in Foundry: "size" ist der Abstand zweier gegenüberliegender Seiten.
 * hexR = Spitze oben, ungerade Zeilen versetzt (HEXODDR); hexQ = flache Seite oben (HEXODDQ).
 */
export const HEX_LONG = 2 / Math.sqrt(3);
const STEP = HEX_LONG * 0.75;

export function worldSize(g: Grid): { w: number; h: number } {
  if (g.kind === "hexR") return { w: g.cols + (g.rows > 1 ? 0.5 : 0), h: (g.rows - 1) * STEP + HEX_LONG };
  if (g.kind === "hexQ") return { w: (g.cols - 1) * STEP + HEX_LONG, h: g.rows + (g.cols > 1 ? 0.5 : 0) };
  return { w: g.cols, h: g.rows };
}

/** Wählt Spalten und Zeilen so, dass die Karte ungefähr w × h Felder groß wird. */
export function gridFor(kind: GridKind, w: number, h: number): Grid {
  if (kind === "hexR") return { kind, cols: w, rows: Math.ceil((h - HEX_LONG) / STEP) + 1, show: true };
  if (kind === "hexQ") return { kind, cols: Math.ceil((w - HEX_LONG) / STEP) + 1, rows: h, show: true };
  return { kind, cols: w, rows: h, show: kind !== "none" };
}

export function cellCenter(kind: GridKind, c: number, r: number): Pt {
  if (kind === "hexR") return [c + 0.5 + (r & 1 ? 0.5 : 0), r * STEP + HEX_LONG / 2];
  if (kind === "hexQ") return [c * STEP + HEX_LONG / 2, r + 0.5 + (c & 1 ? 0.5 : 0)];
  return [c + 0.5, r + 0.5];
}

export function cellAt(kind: GridKind, x: number, y: number): Pt {
  if (kind === "square" || kind === "none") return [Math.floor(x), Math.floor(y)];
  // Nächster Mittelpunkt unter den Kandidaten ringsum: Hexfelder sind genau diese Voronoi-Zellen.
  const c0 = kind === "hexR" ? Math.floor(x) : Math.floor(x / STEP);
  const r0 = kind === "hexR" ? Math.floor(y / STEP) : Math.floor(y);
  let best: Pt = [c0, r0], bd = Infinity;
  for (let c = c0 - 1; c <= c0 + 1; c++) for (let r = r0 - 1; r <= r0 + 1; r++) {
    const [cx, cy] = cellCenter(kind, c, r);
    const d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bd) { bd = d; best = [c, r]; }
  }
  return best;
}

export function cellPoly(kind: GridKind, c: number, r: number): Pt[] {
  if (kind === "square" || kind === "none") return [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]];
  const [x, y] = cellCenter(kind, c, r);
  const L = HEX_LONG / 2, q = L / 2;
  return kind === "hexR"
    ? [[x, y - L], [x + 0.5, y - q], [x + 0.5, y + q], [x, y + L], [x - 0.5, y + q], [x - 0.5, y - q]]
    : [[x - L, y], [x - q, y - 0.5], [x + q, y - 0.5], [x + L, y], [x + q, y + 0.5], [x - q, y + 0.5]];
}

/** Fangpunkt für Wände: Feldecken, bei Quadraten zusätzlich halbe Felder. */
export function snapVertex(kind: GridKind, p: Pt, on: boolean): Pt {
  if (!on || kind === "none") return p;
  if (kind === "square") return [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2];
  const [c, r] = cellAt(kind, p[0], p[1]);
  let best = cellCenter(kind, c, r), bd = Infinity;
  for (const v of [...cellPoly(kind, c, r), best]) {
    const d = (v[0] - p[0]) ** 2 + (v[1] - p[1]) ** 2;
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}

/** Fangpunkt für Elemente. w und h sind die gedrehten Maße in Feldern. */
export function snapItem(kind: GridKind, p: Pt, w: number, h: number, on: boolean): Pt {
  if (!on || kind === "none") return p;
  if (kind !== "square") { const [c, r] = cellAt(kind, p[0], p[1]); return cellCenter(kind, c, r); }
  const ax = (v: number, size: number) => {
    if (size < 0.75) return Math.round(v * 4) / 4;
    return Math.round(size) % 2 ? Math.floor(v) + 0.5 : Math.round(v);
  };
  return [ax(p[0], w), ax(p[1], h)];
}

/** Rasterlinien nur für den sichtbaren Ausschnitt. */
export function gridPath(g: Grid, x0: number, y0: number, x1: number, y1: number): Path2D {
  const p = new Path2D();
  const { w, h } = worldSize(g);
  if (g.kind === "none") return p;
  if (g.kind === "square") {
    for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(w, x1); x++) { p.moveTo(x, Math.max(0, y0)); p.lineTo(x, Math.min(h, y1)); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(h, y1); y++) { p.moveTo(Math.max(0, x0), y); p.lineTo(Math.min(w, x1), y); }
    return p;
  }
  const [ca, ra] = cellAt(g.kind, x0, y0), [cb, rb] = cellAt(g.kind, x1, y1);
  for (let c = Math.max(-1, ca - 1); c <= Math.min(g.cols, cb + 1); c++) for (let r = Math.max(-1, ra - 1); r <= Math.min(g.rows, rb + 1); r++) {
    // Drei Seiten je Feld genügen, die übrigen zeichnen die Nachbarn.
    const v = cellPoly(g.kind, c, r);
    p.moveTo(...v[0]); p.lineTo(...v[1]); p.lineTo(...v[2]); p.lineTo(...v[3]);
  }
  return p;
}
