/** Wiederverwendete Zeichenflächen. Neue anzulegen ist auf dem iPhone teuer. */
const pool: HTMLCanvasElement[] = [];
export function grab(size: number): HTMLCanvasElement {
  const c = pool.pop() ?? document.createElement("canvas");
  if (c.width !== size || c.height !== size) c.width = c.height = size;
  else { const x = c.getContext("2d")!; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.shadowColor = "transparent"; x.clearRect(0, 0, size, size); }
  return c;
}
export function release(...l: HTMLCanvasElement[]) { pool.push(...l); if (pool.length > 14) pool.length = 14; }
