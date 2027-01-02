import { h } from "../shared/ui";
import { lookTag } from "./looks";
import { paintSkin, type PropDef } from "./props";

/*
 * Vorschaubilder der Bibliothek. Eine Ablage kann Hunderte Elemente zeigen, darum entsteht ein Bild erst, wenn es
 * ins Blickfeld kommt, und gibt seinen Speicher wieder frei, wenn es hinausläuft. Das iPhone hat davon wenig.
 */
const SIZE = 144, KEEP = 240, drawn = new Map<string, HTMLCanvasElement>(), waiting = new WeakMap<Element, PropDef>();
addEventListener("look", () => drawn.clear());

function paint(p: PropDef): HTMLCanvasElement {
  const key = `${lookTag()}|${p.id}|${p.w}|${p.h}`; let c = drawn.get(key);
  if (c) { drawn.delete(key); drawn.set(key, c); return c; }
  c = h("canvas", { width: SIZE, height: SIZE }); const x = c.getContext("2d")!, k = 136 / Math.max(p.w + 0.24, p.h + 0.24, 1.1);
  x.imageSmoothingQuality = "high"; x.setTransform(k, 0, 0, k, SIZE / 2, SIZE / 2); if (!paintSkin(p.id, x)) p.draw(x);
  drawn.set(key, c); if (drawn.size > KEEP) { const [old, o] = drawn.entries().next().value!; o.width = 0; drawn.delete(old); } return c;
}
const show = (c: HTMLCanvasElement, p: PropDef) => { const pic = paint(p); c.width = c.height = SIZE; c.getContext("2d")!.drawImage(pic, 0, 0); };
// scrollMargin: etwas Vorlauf beim Blättern, ältere Browser übergehen die Angabe
const eye = new IntersectionObserver((l) => { for (const e of l) { const c = e.target as HTMLCanvasElement; if (e.isIntersecting) { if (c.width !== SIZE) show(c, waiting.get(c)!); } else if (c.width === SIZE) c.width = c.height = 1; } }, { rootMargin: "300px", scrollMargin: "300px" } as IntersectionObserverInit);

export function thumb(p: PropDef): HTMLCanvasElement {
  const c = h("canvas", { width: 1, height: 1 }); waiting.set(c, p); eye.observe(c);
  // Was eben noch zu sehen war, steht sofort wieder da. So flackert beim Neuaufbau nichts.
  if (drawn.has(`${lookTag()}|${p.id}|${p.w}|${p.h}`)) show(c, p); return c;
}
