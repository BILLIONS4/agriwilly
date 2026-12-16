// Règles d'alerte effectives. Côté Agriculture, quatre seuils de sécurité sont fixes : l'utilisateur ne peut pas les modifier.
import type { Donnees, ReglesAlerte } from "./types";
import { REGLES_DEFAUT } from "./types";

/** Seuils de sécurité verrouillés (cahier des charges Agriculture) */
export const SEUILS_FIXES_AGRI = { incidentJours: 2, ecartRouge: 10, prixAnormalPct: 20 } as const;
export const seuilsVerrouilles = (d: Donnees) => d.entreprise.secteur === "AGRI";

export function reglesEffectives(d: Donnees): Required<ReglesAlerte> {
  const r = { ...REGLES_DEFAUT, ...(d.entreprise.regles ?? {}) };
  return seuilsVerrouilles(d) ? { ...r, incidentJours: SEUILS_FIXES_AGRI.incidentJours, prixAnormalPct: SEUILS_FIXES_AGRI.prixAnormalPct } : r;
}
/** Écart de dépassement budgétaire : seuils orange et rouge effectifs */
export function seuilsEcart(d: Donnees) {
  const rouge = seuilsVerrouilles(d) ? SEUILS_FIXES_AGRI.ecartRouge : d.entreprise.seuilEcartRouge;
  return { orange: Math.min(d.entreprise.seuilEcartOrange, rouge), rouge };
}
