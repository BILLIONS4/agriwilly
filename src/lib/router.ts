import { useEffect, useState } from "react";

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
export const aller = (r: string) => { location.hash = r; };

// Pile de navigation interne : le bouton Retour revient à la page précédente de l'application,
// ou, à défaut (lien ouvert directement), à la page parente logique.
const pile: string[] = [];
const courante = () => location.hash.replace(/^#/, "") || "/";
pile.push(courante());
addEventListener("hashchange", () => {
  const r = courante();
  if (pile.length > 1 && pile[pile.length - 2] === r) pile.pop();
  else if (pile[pile.length - 1] !== r) pile.push(r);
});
export function retour(parent: string) {
  if (pile.length > 1) history.back();
  else { pile.length = 0; location.replace("#" + parent); pile.push(parent); }
}
