// Service worker de Project Performance Manager
// Stratégies de cache :
//  - pages (navigation) : réseau d'abord, avec 4 s de délai ; sans réseau, la coquille de l'application en cache,
//    puis la page offline.html. Les données sont dans l'appareil (pas d'API), l'application reste donc utilisable.
//  - fichiers /assets/ (noms avec empreinte, jamais modifiés) : cache d'abord.
//  - autres fichiers du site (icônes, images) : cache, puis mise à jour en arrière-plan.
//  - autres sites (fonds de carte, Supabase) : jamais mis en cache ici.
// Mises à jour : chaque version a son propre cache ; la nouvelle version attend que l'utilisateur
// accepte la mise à jour (bouton dans l'application), puis les anciens caches sont supprimés.
const VERSION = "__VERSION__";
const CACHE = `ppm-${VERSION}`;
const COQUILLE = ["/", "/index.html", "/offline.html", "/manifest.webmanifest", "/icones/icon-192.png", "/icones/icon-512.png", "/favicon.png"];
const PRECACHE = self.__PRECACHE__ || [];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...COQUILLE, ...PRECACHE])));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// L'application demande l'activation quand l'utilisateur accepte la mise à jour
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "ACTIVER" && e.source && e.source.url && new URL(e.source.url).origin === self.location.origin) self.skipWaiting();
});

const delai = (ms) => new Promise((_, ko) => setTimeout(() => ko(new Error("délai")), ms));

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin) return;

  if (r.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const rep = await Promise.race([fetch(r), delai(4000)]);
        if (rep.ok) { const c = await caches.open(CACHE); c.put("/index.html", rep.clone()); }
        return rep;
      } catch {
        return (await caches.match("/index.html")) || (await caches.match("/")) || (await caches.match("/offline.html"));
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    e.respondWith(caches.match(r).then((ok) => ok || fetch(r).then((rep) => {
      // une page HTML à la place d'un fichier de code = version déjà remplacée sur le serveur : on ne la garde pas
      const html = (rep.headers.get("content-type") || "").includes("text/html");
      if (rep.ok && !html) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(r, copie)); }
      return rep;
    })));
    return;
  }

  e.respondWith(caches.match(r, { ignoreSearch: true }).then((ok) => {
    const reseau = fetch(r).then((rep) => {
      if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(r, copie)); }
      return rep;
    }).catch(() => ok);
    return ok || reseau;
  }));
});
