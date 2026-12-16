// Service worker de Project Performance Manager
// Stratégies de cache :
//  - pages (navigation) : réseau d'abord, avec 4 s de délai ; sans réseau, la coquille de l'application en cache,
//    puis la page offline.html. Les données sont dans l'appareil (pas d'API), l'application reste donc utilisable.
//  - fichiers /assets/ (noms avec empreinte, jamais modifiés) : cache d'abord.
//  - autres fichiers du site (icônes, images) : cache, puis mise à jour en arrière-plan.
//  - autres sites (fonds de carte, Supabase) : jamais mis en cache ici.
// Mises à jour : chaque version a son propre cache ; la nouvelle version attend que l'utilisateur
// accepte la mise à jour (bouton dans l'application), puis les anciens caches sont supprimés.
const VERSION = "20261216210050";
const CACHE = `ppm-${VERSION}`;
const COQUILLE = ["/", "/index.html", "/offline.html", "/manifest.webmanifest", "/icones/icon-192.png", "/icones/icon-512.png", "/favicon.png"];
const PRECACHE = ["/assets/great-vibes-latin-400-normal-q5-78SH_.woff2","/assets/cormorant-garamond-latin-500-italic-Y14P-dkT.woff2","/assets/cormorant-garamond-latin-600-normal-Co1r35X9.woff2","/assets/archivo-latin-wdth-normal-DY7AcnAa.woff2","/assets/geist-latin-wght-normal-BgDaEnEv.woff2","/assets/index-qgk8h2VU.css","/assets/Comprendre-BAYmrmuh.css","/assets/Accueil-CdgPbizV.css","/assets/presentation-CdlJs6Xt.css","/assets/index-B-4Pqq0b.js","/assets/Comprendre-6m1VJgDA.js","/assets/Agri-BS4XAq3a.js","/assets/Carte-D_rJnVjw.js","/assets/Analytique-BCzyiO8b.js","/assets/layers-BVL1GK3z.js","/assets/Pilotage-B70FzGzv.js","/assets/trending-down-Cdqw6qKd.js","/assets/Tresorerie-BSIXsoj5.js","/assets/graphes-D4RLS9RX.js","/assets/Distribution-Cr5HxAe3.js","/assets/target-CcipQ0Hb.js","/assets/pencil-BEhOUTbe.js","/assets/RapportSemaine-n8X6-35M.js","/assets/RapportJour-DfJExgJ5.js","/assets/info-DiPvtlPQ.js","/assets/Achats-BMEO7xwb.js","/assets/clipboard-check-2t29A7eT.js","/assets/calendar-days-NFKZ1EXr.js","/assets/Console-B_Z6PM2L.js","/assets/calendar-clock-MgUOErnr.js","/assets/ban-C5hKGysE.js","/assets/Tableau-Btd7tnKb.js","/assets/Projets-DoqUUjCS.js","/assets/ProjetDetail-Dw0wgnjz.js","/assets/hand-coins-Dkhv8wDw.js","/assets/useKpi-DBYRBPje.js","/assets/comprendre-BdczGF-T.js","/assets/trending-up-OXhSvyvQ.js","/assets/Terrain-Cj8wQ0kS.js","/assets/Intrants-ZzpXvSig.js","/assets/undo-2-DTfUSQfG.js","/assets/package-minus-CCYCRxIU.js","/assets/photo-CpQ3Q99G.js","/assets/Admin-DlNpkl6q.js","/assets/building-2-jdaVjWna.js","/assets/user-plus-BOnewoEU.js","/assets/Faits-UTYacA7g.js","/assets/coins-DwI3OyUV.js","/assets/clock-mI8yjtLH.js","/assets/search-Bm7ypD1Q.js","/assets/listes-BvyKM-aq.js","/assets/Accueil-cNBpZfBN.js","/assets/suppression-DvCIM_HD.js","/assets/mail-BKqEOP6F.js","/assets/export-ar1iJ0o9.js","/assets/copy-CYNG6SZ_.js","/assets/xlsx-DU-KsOeA.js","/assets/triangle-alert-Dc2LEzJ-.js","/assets/presentation-0Uvu389j.js","/assets/play-BNG7I9nk.js","/assets/chevron-right-DMLApJMm.js","/assets/telecharger-DvCk5OBZ.js","/assets/vitrine-SF0-Qb2e.js","/assets/assistant-TKXELBMS.js","/assets/grue3d-CGjU66-9.js","/assets/jszip.min-DrA9orpK.js","/assets/moissonneuse3d-PsJT9W2t.js","/assets/__vite-browser-external-BIHI7g3E.js"];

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
      if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(r, copie)); }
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
