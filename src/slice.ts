/*
 * Zerlegt ein Bild mit mehreren Elementen auf einfarbigem Grund.
 * Reine Rechenlogik ohne DOM, damit sie sich testen lässt.
 */
export interface Pixels { w: number; h: number; data: Uint8ClampedArray }
export type RGB = [number, number, number];
/** alpha: Bild ist schon freigestellt; chroma: kräftige Kontrastfarbe; plain: Weiß, Grau, Schwarz. */
export interface Backdrop { mode: "alpha" | "chroma" | "plain"; color: RGB }
export type Line = [number, number, number, number];

const cb = (r: number, g: number, b: number) => -0.1687 * r - 0.3313 * g + 0.5 * b;
const cr = (r: number, g: number, b: number) => 0.5 * r - 0.4187 * g - 0.0813 * b;
/** Verbreitert eine Maske um r Pixel, erst waagerecht, dann senkrecht. */
function grow(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const row = new Uint8Array(m.length), out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) row[y * w + k] = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (row[y * w + x]) for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) out[k * w + x] = 1;
  return out;
}
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Häufigste Farbe am Bildrand. Der Rand ist bei einem Sheet fast immer reiner Hintergrund. */
export function findBackdrop({ w, h, data }: Pixels): Backdrop {
  const bins = new Map<number, [number, number, number, number]>(), m = Math.max(2, Math.round(Math.min(w, h) * 0.012));
  let clear = 0, n = 0;
  const step = Math.max(1, Math.round(Math.max(w, h) / 700));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    if (x >= m && y >= m && x < w - m && y < h - m) continue;
    const i = (y * w + x) * 4; n++;
    if (data[i + 3] < 20) { clear++; continue; }
    const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4), b = bins.get(k) ?? [0, 0, 0, 0];
    b[0]++; b[1] += data[i]; b[2] += data[i + 1]; b[3] += data[i + 2]; bins.set(k, b);
  }
  if (clear > n * 0.5) return { mode: "alpha", color: [0, 0, 0] };
  // Nachbarfächer zusammenrechnen, sonst teilt Rauschen dieselbe Farbe auf zwei Fächer auf
  const list = [...bins.values()].map((b) => ({ n: b[0], c: [b[1] / b[0], b[2] / b[0], b[3] / b[0]] as RGB })).sort((a, b) => b.n - a.n);
  const top = list[0].c, near = list.filter((q) => Math.hypot(q.c[0] - top[0], q.c[1] - top[1], q.c[2] - top[2]) < 36), sum = near.reduce((s, q) => s + q.n, 0);
  const color = [0, 1, 2].map((k) => near.reduce((s, q) => s + q.c[k] * q.n, 0) / sum) as RGB;
  return { mode: Math.hypot(cb(...color), cr(...color)) > 55 ? "chroma" : "plain", color };
}

/** Stellt frei. strength 0..1: höher entfernt mehr Hintergrund. */
export function cutout(src: Pixels, bg: Backdrop, strength = 0.5, dropShadow = true): Pixels {
  const { w, h } = src, d = new Uint8ClampedArray(src.data), n = w * h;
  if (bg.mode === "alpha") return { w, h, data: d };
  const [R, G, B] = bg.color, a = new Float32Array(n);
  /** Tatsächlicher Anteil des Elements am Pixel, vor dem Nachschärfen der Kante. */
  let raw: Float32Array | null = null;
  if (bg.mode === "chroma") {
    // Anteil der Hintergrundfarbe im Pixel. Schatten auf dem Grund werden so zu durchscheinendem Schwarz.
    const kb = cb(R, G, B), kr = cr(R, G, B), K = Math.hypot(kb, kr), ub = kb / K, ur = kr / K, lo = 0.08 + 0.26 * strength, hi = lo + 0.5; raw = new Float32Array(n);
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      const u = cb(d[i], d[i + 1], d[i + 2]), v = cr(d[i], d[i + 1], d[i + 2]);
      const par = u * ub + v * ur, perp = Math.abs(u * ur - v * ub);
      raw[p] = clamp(1 - Math.max(0, par - perp) / K); a[p] = clamp((raw[p] - lo) / (hi - lo));
    }
  } else {
    // Neutraler Grund: nur entfernen, was mit dem Rand zusammenhängt. Weiße Kissen bleiben so erhalten.
    const t = 10 + strength * 44, soft = t * 0.9, stack: number[] = [], seen = new Uint8Array(n);
    const dist = (p: number) => { const i = p * 4; return Math.hypot(d[i] - R, d[i + 1] - G, d[i + 2] - B); };
    a.fill(1);
    const visit = (p: number) => { if (seen[p]) return; seen[p] = 1; const q = dist(p); if (q < t) { a[p] = 0; stack.push(p); } else a[p] = clamp((q - t) / soft + 0.15); };
    for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
    const lum = (p: number) => 0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2], tint = (p: number) => Math.hypot(cb(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) - cb(R, G, B), cr(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) - cr(R, G, B)), base = 0.299 * R + 0.587 * G + 0.114 * B;
    // Weiche Schatten laufen ohne Kante aus. An der Kontur eines Elements springt die Helligkeit, dort endet die Suche.
    const spread = (p: number, q: number) => {
      if (dropShadow && a[q] > 0 && lum(q) > base * 0.45 && tint(q) < 9 && Math.abs(lum(q) - lum(p)) < 9) { seen[q] = 1; a[q] = 0; stack.push(q); return; }
      visit(q);
    };
    while (stack.length) { const p = stack.pop()!, x = p % w; if (x) spread(p, p - 1); if (x < w - 1) spread(p, p + 1); if (p >= w) spread(p, p - w); if (p < n - w) spread(p, p + w); }
  }
  let keep: Uint8Array | null = null;
  if (dropShadow) {
    // Halbtransparentes bleibt nur als weiche Kante direkt an deckenden Pixeln stehen
    const solid = new Uint8Array(n); for (let p = 0; p < n; p++) solid[p] = a[p] > 0.8 ? 1 : 0;
    keep = grow(solid, w, h, 2);
  }
  const magenta = bg.mode === "chroma" && Math.min(R, B) > G + 100;
  let rim: Uint8Array | null = null;
  if (raw) { const gone = new Uint8Array(n); for (let p = 0; p < n; p++) gone[p] = a[p] < 0.5 ? 1 : 0; rim = grow(gone, w, h, 4); }
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const q = keep && !keep[p] ? 0 : a[p];
    // Hintergrundfarbe aus der Kante herausrechnen, sonst bleibt ein farbiger Saum.
    // Im Inneren nur bei starkem Farbstich, etwa im Schein einer Kerze: Lila Kristalle sollen lila bleiben.
    const mix = raw ? (rim![p] ? 1 : clamp((0.8 - raw[p]) / 0.12)) : 0, e = Math.max(raw ? Math.min(q, 1 - mix * (1 - raw[p])) : q, 0.2);
    if (q > 0 && e < 1) {
      d[i] = (d[i] - R * (1 - e)) / e; d[i + 1] = (d[i + 1] - G * (1 - e)) / e; d[i + 2] = (d[i + 2] - B * (1 - e)) / e;
    }
    if (magenta && q > 0) {
      // Halbtransparenter Feuerschein mischt sich mit Magenta zu Pink. Warme Farben haben kaum mehr Blau als Grün, der Überschuss kommt vom Grund.
      const warm = clamp((cr(d[i], d[i + 1], d[i + 2]) - cb(d[i], d[i + 1], d[i + 2])) / 40), limit = d[i + 1] + 0.1 * Math.max(0, d[i] - d[i + 1]);
      if (d[i + 2] > limit) d[i + 2] += (limit - d[i + 2]) * warm;
    }
    d[i + 3] = Math.round(d[i + 3] * q);
  }
  return { w, h, data: d };
}

/** Wie stark die Elemente zur Hintergrundfarbe hin gefärbt sind (Median). Ab etwa 8 ist es ein Farbstich, kein Motiv. */
export function castOf({ data }: Pixels, bg: Backdrop): number {
  if (bg.mode !== "chroma") return 0;
  const kb = cb(...bg.color), kr = cr(...bg.color), K = Math.hypot(kb, kr), v: number[] = [];
  for (let i = 0; i < data.length; i += 4 * 37) if (data[i + 3] > 250) v.push((cb(data[i], data[i + 1], data[i + 2]) * kb + cr(data[i], data[i + 1], data[i + 2]) * kr) / K);
  return v.length ? v.sort((a, b) => a - b)[v.length >> 1] : 0;
}
/** Bildmodelle färben Objekte gern in der Farbe des Grundes ein. Nimmt nur diesen Anteil zurück, die Helligkeit bleibt. */
export function uncast({ data }: Pixels, bg: Backdrop, amount = 0.75) {
  const kb = cb(...bg.color), kr = cr(...bg.color), K = Math.hypot(kb, kr), ub = kb / K, ur = kr / K;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const u = cb(data[i], data[i + 1], data[i + 2]), v = cr(data[i], data[i + 1], data[i + 2]), par = u * ub + v * ur; if (par <= 0) continue;
    // Kräftige Eigenfarben wie Orange schonen, sonst kippen sie ins Gelbgrüne
    const k = par * amount * (1 - clamp((Math.abs(u * ur - v * ub) - 14) / 34)), b = -k * ub, c = -k * ur;
    data[i] += 1.402 * c; data[i + 1] += -0.3441 * b - 0.7141 * c; data[i + 2] += 1.772 * b;
  }
}

export interface Part { id: number; x0: number; y0: number; x1: number; y1: number; area: number }
export interface Segments { f: number; lw: number; lh: number; labels: Int32Array; parts: Part[] }
export interface Edits { cuts: Line[]; merges: [number, number][][]; whole: boolean }

/**
 * Findet zusammenhängende Elemente. Schnitte und Zusammenfassungen liegen als Koordinaten vor,
 * nicht als Nummern: So überstehen sie jede Neuberechnung.
 */
export function segment(cut: Pixels, edits: Edits = { cuts: [], merges: [], whole: false }): Segments {
  const { w, h, data } = cut, f = Math.max(1, Math.round(Math.max(w, h) / 720)), lw = Math.ceil(w / f), lh = Math.ceil(h / f), n = lw * lh;
  const mask = new Uint8Array(n), wall = new Uint8Array(n);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    let c = 0, t = 0;
    for (let j = y * f; j < Math.min(h, (y + 1) * f); j++) for (let i = x * f; i < Math.min(w, (x + 1) * f); i++) { t++; if (data[(j * w + i) * 4 + 3] > 110) c++; }
    if (c * 3 >= t) mask[y * lw + x] = 1;
  }
  for (const [ax, ay, bx, by] of edits.cuts) {
    const L = Math.ceil(Math.hypot(bx - ax, by - ay) / f) * 2 + 1;
    for (let k = 0; k <= L; k++) { const x = Math.round((ax + ((bx - ax) * k) / L) / f), y = Math.round((ay + ((by - ay) * k) / L) / f); for (const [u, v] of [[0, 0], [1, 0], [0, 1]]) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < lw && Y < lh) wall[Y * lw + X] = 1; } }
  }
  const labels = new Int32Array(n), area: number[] = [0], stack: number[] = [];
  let m = 0;
  for (let s = 0; s < n; s++) {
    if (!mask[s] || wall[s] || labels[s]) continue;
    labels[s] = ++m; area[m] = 0; stack.push(s);
    while (stack.length) {
      const p = stack.pop()!, x = p % lw, y = (p - x) / lw; area[m]++;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j, q = Y * lw + X; if (X >= 0 && Y >= 0 && X < lw && Y < lh && mask[q] && !wall[q] && !labels[q]) { labels[q] = m; stack.push(q); } }
    }
  }
  const up = Array.from({ length: m + 1 }, (_, i) => i), find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
  const size = area.slice(), join = (a: number, b: number) => { a = find(a); b = find(b); if (a === b) return; if (size[a] < size[b]) [a, b] = [b, a]; up[b] = a; size[a] += size[b]; };
  // Flächen gleichmäßig wachsen lassen: findet lose Kleinteile und ordnet Randpixel ihrem Element zu
  const reach = Math.max(4, Math.round(Math.max(lw, lh) * 0.012)), dist = new Int16Array(n), near: [number, number, number][] = [];
  let front: number[] = []; for (let p = 0; p < n; p++) if (labels[p]) front.push(p);
  for (let r = 1; r <= reach && front.length; r++) {
    const next: number[] = [];
    for (const p of front) {
      const x = p % lw, l = labels[p];
      for (const q of [x ? p - 1 : -1, x < lw - 1 ? p + 1 : -1, p - lw, p + lw]) {
        if (q < 0 || q >= n) continue;
        if (!labels[q]) { labels[q] = l; dist[q] = r; next.push(q); }
        else if (labels[q] !== l && !wall[p] && !wall[q]) near.push([l, labels[q], dist[p] + dist[q]]);
      }
    }
    front = next;
  }
  if (edits.whole) for (let i = 2; i <= m; i++) join(1, i);
  else {
    // Nur deutlich kleinere Teile schließen sich an, zwei gleich große Nachbarn bleiben getrennt
    near.sort((a, b) => a[2] - b[2]);
    for (const [a, b, d] of near) { const p = size[find(a)], q = size[find(b)]; if (d <= reach && Math.min(p, q) < Math.max(p, q) * 0.14) join(a, b); }
    const at = ([x, y]: [number, number]) => labels[Math.min(lh - 1, Math.floor(y / f)) * lw + Math.min(lw - 1, Math.floor(x / f))];
    for (const g of edits.merges) { const ids = g.map(at).filter(Boolean); for (let i = 1; i < ids.length; i++) join(ids[0], ids[i]); }
  }
  const parts = new Map<number, Part>(), min = Math.max(12, n * 0.00025);
  for (let p = 0; p < n; p++) {
    if (!labels[p]) continue; const l = (labels[p] = find(labels[p])); if (size[l] < min) { labels[p] = 0; continue; }
    if (dist[p] > 1) continue;
    const x = p % lw, y = (p - x) / lw, q = parts.get(l);
    if (!q) parts.set(l, { id: l, x0: x, y0: y, x1: x + 1, y1: y + 1, area: size[l] });
    else { q.x0 = Math.min(q.x0, x); q.y0 = Math.min(q.y0, y); q.x1 = Math.max(q.x1, x + 1); q.y1 = Math.max(q.y1, y + 1); }
  }
  const list = [...parts.values()].map((q) => ({ ...q, x0: q.x0 * f, y0: q.y0 * f, x1: Math.min(w, q.x1 * f), y1: Math.min(h, q.y1 * f) }));
  return { f, lw, lh, labels, parts: readingOrder(list) };
}

/** Zeilenweise von links nach rechts, auch wenn die Reihen nicht exakt fluchten. */
export function readingOrder<T extends { x0: number; y0: number; x1: number; y1: number }>(parts: T[]): T[] {
  const cy = (p: T) => (p.y0 + p.y1) / 2, rows: T[][] = [];
  for (const p of parts.slice().sort((a, b) => cy(a) - cy(b))) {
    const r = rows[rows.length - 1];
    if (r) { const y = r.reduce((s, q) => s + cy(q), 0) / r.length, H = Math.max(...r.map((q) => q.y1 - q.y0), p.y1 - p.y0); if (cy(p) - y < H * 0.5) { r.push(p); continue; } }
    rows.push([p]);
  }
  // Steht in einer Reihe etwas untereinander, etwa ein Stuhl unter einem langen Tisch, gilt dort erst oben, dann unten
  return rows.flatMap((r) => {
    const cols: { x0: number; x1: number; list: T[] }[] = [];
    for (const p of r.sort((a, b) => a.x0 - b.x0)) {
      const c = cols[cols.length - 1], over = c ? Math.min(c.x1, p.x1) - p.x0 : 0;
      if (c && over > 0.5 * Math.min(c.x1 - c.x0, p.x1 - p.x0)) { c.list.push(p); c.x1 = Math.max(c.x1, p.x1); } else cols.push({ x0: p.x0, x1: p.x1, list: [p] });
    }
    return cols.flatMap((c) => (c.list.length > 1 && c.list.length < parts.length ? readingOrder(c.list) : c.list));
  });
}

/** Schneidet ein Element aus; Pixel von Nachbarn im selben Rechteck fallen weg. */
export function extract(cut: Pixels, seg: Segments, p: Part): Pixels {
  const pad = seg.f, X0 = Math.max(0, p.x0 - pad), Y0 = Math.max(0, p.y0 - pad), X1 = Math.min(cut.w, p.x1 + pad), Y1 = Math.min(cut.h, p.y1 + pad);
  let x0 = X1, y0 = Y1, x1 = X0, y1 = Y0;
  const own = (x: number, y: number) => seg.labels[Math.floor(y / seg.f) * seg.lw + Math.floor(x / seg.f)] === p.id && cut.data[(y * cut.w + x) * 4 + 3] > 8;
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (own(x, y)) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (own(x + x0, y + y0)) { const s = ((y + y0) * cut.w + x + x0) * 4, t = (y * w + x) * 4; for (let k = 0; k < 4; k++) data[t + k] = cut.data[s + k]; }
  return { w, h, data };
}

/* ---------- Bögen mit festem Raster ---------- */
export interface Cell { px: Pixels; x0: number; y0: number; x1: number; y1: number }
/** Sammelt je Rasterzelle alles, was dort liegt. Ein Lagerfeuer aus drei losen Teilen bleibt so ein Element; Krümel fallen weg. */
export function cells(cut: Pixels, seg: Segments, cols: number, rows: number): (Cell | null)[] {
  const list: Part[][] = Array.from({ length: cols * rows }, () => []);
  for (const p of seg.parts) list[Math.min(rows - 1, Math.floor(((p.y0 + p.y1) / 2 / cut.h) * rows)) * cols + Math.min(cols - 1, Math.floor(((p.x0 + p.x1) / 2 / cut.w) * cols))].push(p);
  return list.map((parts) => {
    if (!parts.length) return null;
    const most = Math.max(...parts.map((p) => p.area)), ids = new Set(parts.filter((p) => p.area > most * 0.012).map((p) => p.id)), use = parts.filter((p) => ids.has(p.id)), pad = seg.f;
    const X0 = Math.max(0, Math.min(...use.map((p) => p.x0)) - pad), Y0 = Math.max(0, Math.min(...use.map((p) => p.y0)) - pad), X1 = Math.min(cut.w, Math.max(...use.map((p) => p.x1)) + pad), Y1 = Math.min(cut.h, Math.max(...use.map((p) => p.y1)) + pad);
    let x0 = X1, y0 = Y1, x1 = X0, y1 = Y0;
    const own = (x: number, y: number) => ids.has(seg.labels[Math.floor(y / seg.f) * seg.lw + Math.floor(x / seg.f)]);
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (cut.data[(y * cut.w + x) * 4 + 3] > 90 && own(x, y)) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
    if (x1 <= x0) return null;
    const w = x1 - x0, h = y1 - y0, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (own(x + x0, y + y0)) { const s = ((y + y0) * cut.w + x + x0) * 4, t = (y * w + x) * 4; for (let k = 0; k < 4; k++) data[t + k] = cut.data[s + k]; }
    return { px: { w, h, data }, x0, y0, x1, y1 };
  });
}
/**
 * Entfernt den farbigen Saum an der Kontur. Maßstab ist das Innere des Elements: Der Rand darf nicht stärker zur
 * Grundfarbe neigen als das Element selbst. So verlieren Bäume ihren rosa Rand, violette Kristalle bleiben violett.
 */
export function cleanRim({ w, h, data }: Pixels, bg: Backdrop) {
  if (bg.mode !== "chroma") return;
  const kb = cb(...bg.color), kr = cr(...bg.color), K = Math.hypot(kb, kr), ub = kb / K, ur = kr / K, r = Math.max(3, Math.round(Math.max(w, h) * 0.014));
  // Einen Pixel breiter rechnen, denn auch der Bildrand ist Kontur
  const W = w + 2, H = h + 2, out = new Uint8Array(W * H).fill(1); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[(y + 1) * W + x + 1] = data[(y * w + x) * 4 + 3] < 128 ? 1 : 0;
  const rim = grow(out, W, H, r), lean = (i: number) => cb(data[i], data[i + 1], data[i + 2]) * ub + cr(data[i], data[i + 1], data[i + 2]) * ur, inner: number[] = [], all: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (data[i + 3] < 200) continue; const v = lean(i); all.push(v); if (!rim[(y + 1) * W + x + 1]) inner.push(v); }
  if (!all.length) return;
  const src = inner.length > all.length * 0.12 ? inner : all, limit = src.sort((a, b) => a - b)[Math.floor((src.length - 1) * (src === inner ? 0.9 : 0.5))] + 3;
  // Farbige Fransen von außen her abschälen: Bildmodelle lassen in Buchten der Kontur gern Reste des Grundes stehen
  let front: number[] = []; for (let p = 0; p < out.length; p++) if (out[p]) front.push(p);
  for (let deep = 0; deep < r * 3 && front.length; deep++) {
    const next: number[] = [];
    for (const p of front) {
      const X = p % W, Y = (p - X) / W;
      for (const [x, y] of [[X - 1, Y], [X + 1, Y], [X, Y - 1], [X, Y + 1]]) {
        if (x < 1 || y < 1 || x > w || y > h || out[y * W + x]) continue; const i = ((y - 1) * w + x - 1) * 4;
        if (lean(i) > limit + 12) { data[i + 3] = 0; out[y * W + x] = 1; next.push(y * W + x); }
      }
    }
    front = next;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (!data[i + 3] || !rim[(y + 1) * W + x + 1]) continue;
    const over = lean(i) - limit; if (over <= 0) continue; const b = -over * ub, c = -over * ur;
    data[i] += 1.402 * c; data[i + 1] += -0.3441 * b - 0.7141 * c; data[i + 2] += 1.772 * b;
  }
}
/** Schneidet weg, was deutlich über den Umriss der Vorlage hinausragt, etwa lose Striche und Farbkrümel. Beide Bilder sind gleich groß. */
export function clip(px: Pixels, form: Pixels, reach: number) {
  const m = new Uint8Array(px.w * px.h); for (let p = 0; p < m.length; p++) m[p] = form.data[p * 4 + 3] > 90 ? 1 : 0;
  const g = grow(m, px.w, px.h, Math.max(1, Math.round(reach))); for (let p = 0; p < m.length; p++) if (!g[p]) px.data[p * 4 + 3] = 0;
}
/**
 * Macht ein Bild nahtlos wiederholbar. Ab Pixel start liegt eine Wiederholung der Länge period, danach folgt ihr Anfang noch
 * einmal. Über die Strecke lap blendet dieser zweite Anfang in den ersten über. across: waagerecht, sonst senkrecht.
 */
export function seamless(src: Pixels, start: number, period: number, lap: number, across = true): Pixels {
  const P = Math.round(period), S = Math.round(start), L = Math.max(1, Math.round(lap)), w = across ? P : src.w, h = across ? src.h : P, data = new Uint8ClampedArray(w * h * 4);
  const cap = (v: number, n: number) => Math.max(0, Math.min(n - 1, v)), idx = (u: number, v: number) => (across ? cap(v, src.h) * src.w + cap(u, src.w) : cap(u, src.h) * src.w + cap(v, src.w)) * 4;
  for (let u = 0; u < P; u++) for (let v = 0; v < (across ? h : w); v++) {
    const a = idx(S + u, v), b = idx(S + P + u, v), t = u < L ? (u + 0.5) / L : 1, ka = src.data[a + 3] * t, kb = src.data[b + 3] * (1 - t), k = ka + kb, o = (across ? v * w + u : u * w + v) * 4;
    if (k) for (let c = 0; c < 3; c++) data[o + c] = (src.data[a + c] * ka + src.data[b + c] * kb) / k; data[o + 3] = k;
  }
  return { w, h, data };
}
/** Umriss einer vollflächigen Kachel in ihrer Zelle. Zeilen und Spalten zählen nur, wenn sie überwiegend gefüllt sind, damit einzelne Ausreißer am Rand nicht stören. */
export function tileRect(src: Pixels, bg: Backdrop, c: { x0: number; y0: number; x1: number; y1: number }) {
  const W = c.x1 - c.x0, H = c.y1 - c.y0, cols = new Uint32Array(W), rows = new Uint32Array(H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((y + c.y0) * src.w + x + c.x0) * 4; if (Math.hypot(src.data[i] - bg.color[0], src.data[i + 1] - bg.color[1], src.data[i + 2] - bg.color[2]) > 110) { cols[x]++; rows[y]++; } }
  const span = (n: Uint32Array) => { const full = Math.max(...n); let a = 0, b = n.length; while (a < b - 1 && n[a] < full * 0.6) a++; while (b > a + 1 && n[b - 1] < full * 0.6) b--; return [a, b]; };
  const [x0, x1] = span(cols), [y0, y1] = span(rows); return { x: c.x0 + x0, y: c.y0 + y0, w: x1 - x0, h: y1 - y0 };
}
