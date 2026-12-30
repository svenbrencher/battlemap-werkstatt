import { grab, release } from "./pool";
import { pattern, type Terrain } from "./textures";
import type { TerrainId } from "./types";

/** Breite des Übergangs in Feldern, je Stufe der Einstellung „Übergänge“. */
export const SOFT = { region: [0.2, 1.1, 2.4], battle: [0, 0.5, 1.1] };

/**
 * Malt Geländearten mit weichen Übergängen in c (ganze Kachel samt Rand, Ursprung x0/y0).
 * Erst steht jede Art etwas über, damit zwischen zwei verlaufenden Rändern nichts durchscheint.
 */
export function blendInto(c: CanvasRenderingContext2D, order: Terrain[], masks: Map<TerrainId, HTMLCanvasElement>, size: number, ppc: number, x0: number, y0: number, soft: number) {
  const tmp = grab(size), tc = tmp.getContext("2d")!, cells = size / ppc;
  const flat = (k: CanvasRenderingContext2D) => k.setTransform(1, 0, 0, 1, 0, 0);
  const fill = (id: TerrainId) => { tc.globalCompositeOperation = "source-in"; tc.setTransform(ppc, 0, 0, ppc, -x0 * ppc, -y0 * ppc); tc.fillStyle = pattern(tc, id, ppc); tc.fillRect(x0, y0, cells, cells); flat(tc); };
  flat(c);
  const list = order.filter((t) => masks.has(t.id)), reach = Math.max(0.34, soft * 0.75) * ppc;
  for (const T of list) {
    flat(tc); tc.globalCompositeOperation = "copy"; tc.drawImage(masks.get(T.id)!, 0, 0); fill(T.id);
    for (let i = 0; i < 8; i++) c.drawImage(tmp, Math.cos(i * 0.7854) * reach, Math.sin(i * 0.7854) * reach);
    c.drawImage(tmp, 0, 0);
  }
  // Weichgezeichnet wird klein, denn Unschärfe braucht keine Auflösung. Ein Schattenwurf ersetzt den Filter, den Safari nicht kennt.
  const k = Math.min(1, 14 / ppc), s = Math.max(8, Math.round(size * k)), small = grab(s), blur = grab(s), sc = small.getContext("2d")!, bc = blur.getContext("2d")!;
  bc.imageSmoothingQuality = sc.imageSmoothingQuality = "high";
  for (const T of list) {
    flat(sc); sc.globalCompositeOperation = "copy"; sc.drawImage(masks.get(T.id)!, 0, 0, s, s);
    flat(bc); bc.clearRect(0, 0, s, s); bc.shadowColor = "#000"; bc.shadowBlur = (soft / 2) * (s / cells); bc.shadowOffsetX = s * 2; bc.drawImage(small, -s * 2, 0); bc.shadowColor = "transparent"; bc.shadowBlur = bc.shadowOffsetX = 0;
    tc.globalCompositeOperation = "copy"; tc.imageSmoothingQuality = "high"; tc.drawImage(blur, 0, 0, size, size); fill(T.id); c.drawImage(tmp, 0, 0);
  }
  release(tmp, small, blur);
}
