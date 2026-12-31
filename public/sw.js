/* Offline-Betrieb für alle Werkzeuge des Sets: Seite zuerst aus dem Netz (damit Updates sofort ankommen), Bausteine aus dem Speicher. */
const CACHE = "dnd-werkstatt-1";
const PAGES = ["./", "./battlemaps/"];
/** Jede Seite samt ihren Bausteinen ablegen, damit alle Werkzeuge schon nach dem ersten Öffnen ohne Netz starten. */
async function stock() {
  const c = await caches.open(CACHE);
  for (const p of PAGES) {
    const url = new URL(p, self.registration.scope), r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const links = [...(await r.clone().text()).matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1], url).href);
    await c.put(url, r); await c.addAll([...new Set(links)]); // Doppelte lehnt addAll ab.
  }
}
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(stock()); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const keep = (r) => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, k)); } return r; };
  if (u.pathname.includes("/assets/")) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(keep)));
  else e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request).then((r) => r || caches.match("./"))));
});
