import { useEffect, useRef, useState, type MutableRefObject } from "react";

// Routeur par ancre (#/…) : fonctionne en page autonome, hors ligne et sur n'importe quel hébergement
export function useRoute() {
  const lire = () => location.hash.replace(/^#/, "") || "/";
  const [route, setRoute] = useState(lire);
  useEffect(() => {
    const f = () => { setRoute(lire()); window.scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return route;
}

// ───────────── Historique de navigation ─────────────
// Chaque entrée de l'historique porte son rang (idx) dans l'application. Le bouton Retour de l'en-tête
// ne revient en arrière que si la page précédente appartient bien à l'application ; sinon il va à la
// page parente logique. Les redirections remplacent l'entrée au lieu d'en empiler une (plus de boucle).
// Les fenêtres (boîtes de dialogue, menu du téléphone, photo agrandie, formulaire de saisie) ajoutent une
// « couche » : le bouton retour du téléphone ou du navigateur ferme d'abord la fenêtre, puis change de page.
type Etat = { idx: number; couches?: string[] };
const courante = () => location.hash.replace(/^#/, "") || "/";
const lireEtat = (): Etat | null => { try { const e = history.state; return e && typeof e.idx === "number" ? e : null; } catch { return null; } };
const ecrireEtat = (e: Etat, empiler = false) => { try { if (empiler) history.pushState(e, ""); else history.replaceState(e, ""); return true; } catch { return false; } };
const CLE_ROUTES = "ppm-routes-v1";
let routes: string[] = (() => { try { const r = JSON.parse(sessionStorage.getItem(CLE_ROUTES) ?? "[]"); return Array.isArray(r) ? r : []; } catch { return []; } })();
const sauver = () => { try { sessionStorage.setItem(CLE_ROUTES, JSON.stringify(routes.slice(-80))); } catch { /* rien */ } };
let idx = lireEtat()?.idx ?? 0;
if (!lireEtat()) ecrireEtat({ idx });
routes[idx] = courante(); sauver();
let remplacement = false;

addEventListener("hashchange", () => {
  const e = lireEtat();
  if (e) idx = e.idx; // retour ou avance du navigateur
  else { idx = remplacement ? idx : idx + 1; ecrireEtat({ idx }); routes.length = idx; }
  remplacement = false;
  routes[idx] = courante(); sauver();
});

/** Aller à une page (nouvelle entrée d'historique). Depuis une fenêtre ouverte, la fenêtre est d'abord refermée. */
export const aller = (r: string) => {
  const n = lireEtat()?.couches?.length ?? 0;
  if (n > 0 && r !== courante()) { apresRetour = () => { location.hash = r; }; aRetirer.clear(); retourEnCours = true; history.go(-n); return; }
  location.hash = r;
};
/** Redirection : remplace l'entrée courante (le retour ne ramène pas sur une page qui redirige aussitôt) */
export const remplacer = (r: string) => {
  if (r === courante()) return;
  remplacement = true;
  location.replace("#" + r);
};
/** Page précédente dans l'application (pour un lien « revenir à la liste ») */
export const precedente = (): string | undefined => routes[idx - 1];
/** Bouton Retour de l'en-tête : page précédente de l'application, sinon page parente */
export function retour(parent: string) {
  const ici = courante();
  const n = lireEtat()?.couches?.length ?? 0;
  const prec = routes[idx - 1];
  const memeEspace = (a: string) => a.startsWith("/app") === ici.startsWith("/app");
  if (idx > 0 && prec && prec !== ici && memeEspace(prec)) { retourEnCours = n > 0; history.go(-(n + 1)); }
  else if (n > 0) { apresRetour = () => remplacer(parent); retourEnCours = true; history.go(-n); }
  else remplacer(parent);
}

// ───────────── Couches (fenêtres) ─────────────
type Couche = { id: string; fermer: () => void };
const ouvertes: Couche[] = [];
const aRetirer = new Set<string>();
let retourEnCours = false;
let apresRetour: (() => void) | null = null;
let planifie = false;

function planifier() {
  if (planifie) return;
  planifie = true;
  setTimeout(() => {
    planifie = false;
    if (retourEnCours) { aRetirer.clear(); return; }
    const pile = lireEtat()?.couches ?? [];
    let k = 0;
    while (k < pile.length && aRetirer.has(pile[pile.length - 1 - k])) k++;
    aRetirer.clear();
    if (k > 0) { retourEnCours = true; history.go(-k); }
  }, 0);
}

addEventListener("popstate", () => {
  retourEnCours = false;
  const pile = lireEtat()?.couches ?? [];
  // les fenêtres qui ne sont plus dans l'historique se ferment (du dessus vers le dessous)
  for (const c of [...ouvertes].reverse()) {
    if (!pile.includes(c.id)) { ouvertes.splice(ouvertes.indexOf(c), 1); c.fermer(); }
  }
  if (apresRetour && pile.length === 0) { const f = apresRetour; apresRetour = null; setTimeout(f, 0); }
});

/** Ouvre une couche : une entrée d'historique que le bouton retour du téléphone referme */
export function ouvrirCouche(fermer: () => void): string {
  const id = Math.random().toString(36).slice(2, 10);
  ouvertes.push({ id, fermer });
  const e = lireEtat() ?? { idx };
  const pile = [...(e.couches ?? [])];
  let reutilise = false;
  while (pile.length && aRetirer.has(pile[pile.length - 1])) { aRetirer.delete(pile.pop()!); reutilise = true; }
  ecrireEtat({ idx: e.idx, couches: [...pile, id] }, !reutilise);
  return id;
}
/** La couche a été fermée depuis l'écran (bouton, Échap, fond) : on retire son entrée d'historique */
export function fermerCouche(id: string) {
  const i = ouvertes.findIndex((c) => c.id === id);
  if (i < 0) return;
  ouvertes.splice(i, 1);
  aRetirer.add(id);
  planifier();
}
export const coucheDuDessus = (id: string) => ouvertes.length > 0 && ouvertes[ouvertes.length - 1].id === id;

/** Pour une fenêtre ou une vue secondaire : le retour du téléphone la ferme au lieu de quitter la page */
export function useCoucheRetour(actif: boolean, fermer: () => void): MutableRefObject<string | null> {
  const fermerRef = useRef(fermer);
  fermerRef.current = fermer;
  const ref = useRef<string | null>(null);
  useEffect(() => {
    if (!actif) return;
    const id = ouvrirCouche(() => { ref.current = null; fermerRef.current(); });
    ref.current = id;
    return () => { if (ref.current === id) fermerCouche(id); ref.current = null; };
  }, [actif]);
  return ref;
}

// Un lien interne touché depuis une fenêtre ouverte : on referme la fenêtre avant d'aller à la page,
// pour que le retour suivant ramène bien à la page d'avant (et non à une fenêtre fantôme).
addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.('a[href^="#/"]') as HTMLAnchorElement | null;
  if (!a || (a.target && a.target !== "_self")) return;
  if (!(lireEtat()?.couches?.length)) return;
  e.preventDefault();
  aller(a.getAttribute("href")!.slice(1));
});
