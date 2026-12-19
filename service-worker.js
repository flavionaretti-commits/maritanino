const CACHE_NAME = "maritanino-shell-v46-collaudo-due-dispositivi";
const CACHE_PREFIX = "maritanino-";

const APP_SHELL = [
  "./",
  "./index.html",
  "./simulatore.html",
  "./natale-animato.svg",
  "./estate-animata.svg",
  "./calendario-scolastico.json",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png?v=20260823"
];

self.addEventListener("install", event => {
  self.skipWaiting();
  const requests = APP_SHELL.map(path => new Request(path, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(requests)));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Il calendario puo essere aggiornato indipendentemente dal codice.
  if (url.pathname === new URL("./calendario-scolastico.json", self.registration.scope).pathname) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (!response.ok) throw new Error("Calendario non disponibile");
        await cache.put("./calendario-scolastico.json", response.clone());
        return response;
      } catch (error) {
        const cached = await cache.match("./calendario-scolastico.json");
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  // Le anteprime non devono mai sostituire la home nella cache offline.
  if (request.mode === "navigate" &&
      url.pathname !== new URL("./", self.registration.scope).pathname &&
      url.pathname !== new URL("./index.html", self.registration.scope).pathname) {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(request, { ignoreSearch: true })) || Response.error();
    }));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put("./index.html", copy));
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request))
  );
});
