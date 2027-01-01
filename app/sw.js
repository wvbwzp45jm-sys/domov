// Domov: service worker. Drží appku (HTML, CSS, JS, písma, ikony) pro start bez sítě.
// Data (/api/) jdou vždy ze sítě; poslední data si appka drží sama v localStorage.
const CACHE = "domov-v67";
const ZAKLAD = ["/", "/app.js", "/pripominky.js", "/app.css", "/manifest.webmanifest",
  "/design-system/tokeny.css", "/design-system/komponenty.css", "/design-system/ikony.svg",
  "/design-system/fonty/brico.woff2", "/design-system/fonty/gmono.woff2",
  "/design-system/znak/znak.svg", "/design-system/znak/favicon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ZAKLAD)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("domov-") && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  // Písma, obrázky a obrázky karet (adresa nese verzi): nejdřív cache (nemění se).
  if (/\.(woff2|png)$/.test(url.pathname) || (url.pathname.startsWith("/karty-obrazky/") && url.searchParams.has("v"))) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((odp) => { if (odp.ok) { const k = odp.clone(); caches.open(CACHE).then((c) => c.put(e.request, k)); } return odp; })));
    return;
  }
  // Ostatní: nejdřív síť (ať je appka vždy čerstvá), bez sítě cache.
  e.respondWith(fetch(e.request).then((odp) => {
    if (odp.ok) { const k = odp.clone(); caches.open(CACHE).then((c) => c.put(e.request, k)); }
    return odp;
  }).catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("/") : Response.error()))));
});
