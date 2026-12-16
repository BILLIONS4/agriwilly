// Ventes et distribution : clients, bons de livraison, pertes en transport, chiffre d'affaires
// par mois, par client et par produit, prix obtenus et rentabilité par client.
import type { Donnees, Livraison, Recette, TypeClient } from "./types";
import { analyse } from "./analytique";

export const TYPES_CLIENT: Record<TypeClient, string> = {
  grossiste: "Grossiste", bayam_sellam: "Bayam-sellam", cooperative: "Coopérative", transformateur: "Industrie de transformation", export: "Exportateur", autre: "Autre",
};
const jour = (iso: string) => new Date(iso.slice(0, 10) + "T12:00").getTime();
const ecart = (a: string, b: string) => Math.round((jour(b) - jour(a)) / 86400000);

export const prochainNumeroBL = (l: Livraison[], annee = new Date().getFullYear()) => `BL-${annee}-${String(l.filter((x) => x.numero.startsWith(`BL-${annee}`)).length + 1).padStart(3, "0")}`;

export type EtatLivraison = "preparee" | "en_route" | "livree" | "annulee";
export function etatLivraison(l: Livraison, auj: string): { etat: EtatLivraison; libelle: string; classe: string; retard: number } {
  if (l.annulation) return { etat: "annulee", libelle: "Annulée", classe: "tag-rejet", retard: 0 };
  if (l.reception) { const r = Math.max(0, ecart(l.datePrevue, l.reception.le)); return { etat: "livree", libelle: r ? `Livrée avec ${r} j de retard` : "Livrée à temps", classe: r ? "tag-attente" : "tag-ok", retard: r }; }
  const r = Math.max(0, ecart(l.datePrevue, auj));
  if (l.chargement) return { etat: "en_route", libelle: r ? `En route · ${r} j de retard à date` : "En route", classe: r ? "tag-rejet" : "tag-btp", retard: r };
  return { etat: "preparee", libelle: r ? `Pas encore chargée · ${r} j de retard` : "À charger", classe: r ? "tag-rejet" : "tag-attente", retard: r };
}
export const kgParUnite = (d: Donnees, articleId: string) => d.agri?.articles.find((a) => a.id === articleId)?.kgParUnite ?? 1;
export const pertesTransport = (l: Livraison) => (l.chargement && l.reception ? Math.max(0, l.chargement.quantite - l.reception.quantite) : 0);

// ═══════════════ Chiffre d'affaires ═══════════════
export const ventes = (d: Donnees, projetIds?: Set<string>) => d.recettes.filter((r) => r.type === "vente" && (!projetIds || projetIds.has(r.projetId)));
export const cultureDe = (d: Donnees, projetId: string) => { const p = d.projets.find((x) => x.id === projetId); return p?.unites[0]?.culture ?? p?.nom ?? "—"; };
export function nomClient(d: Donnees, r: Recette) {
  return d.agri?.clients?.find((c) => c.id === r.clientId)?.nom ?? "Client non renseigné";
}
export function caParMois(d: Donnees, projetIds: Set<string> | undefined, mois: string[]) {
  const v = ventes(d, projetIds);
  return mois.map((m) => ({ mois: m, ca: v.filter((r) => r.date.startsWith(m)).reduce((s, r) => s + r.montant, 0), kg: v.filter((r) => r.date.startsWith(m)).reduce((s, r) => s + (r.quantiteKg ?? 0), 0) }));
}
/** Coût de revient complet au kilo de chaque campagne (pour estimer la marge par client) */
export function coutKgCampagnes(d: Donnees) {
  const out = new Map<string, number>();
  const lignes = analyse(d, d.projets.filter((p) => p.secteur === "AGRI"));
  for (const p of new Set(lignes.map((l) => l.p.id))) {
    const l = lignes.filter((x) => x.p.id === p);
    const kg = l.reduce((s, x) => s + x.productionKg, 0);
    if (kg > 0) out.set(p, l.reduce((s, x) => s + x.completTerminaison, 0) / kg);
  }
  return out;
}
export interface LigneClient { cle: string; nom: string; type?: string; ca: number; kg: number; prixKg: number | null; encaisse: number; reste: number; echu: number; pertesKg: number; livraisons: number; retards: number; marge: number | null }
export function parClient(d: Donnees, projetIds: Set<string> | undefined, annee: string, auj: string): LigneClient[] {
  const v = ventes(d, projetIds).filter((r) => r.date.startsWith(annee));
  const couts = coutKgCampagnes(d);
  const cles = [...new Set(v.map((r) => r.clientId ?? "_"))];
  return cles.map((cle) => {
    const l = v.filter((r) => (r.clientId ?? "_") === cle);
    const c = d.agri?.clients?.find((x) => x.id === cle);
    const livs = (d.agri?.livraisons ?? []).filter((x) => x.clientId === cle && x.reception && x.reception.le.startsWith(annee));
    const ca = l.reduce((s, r) => s + r.montant, 0), kg = l.reduce((s, r) => s + (r.quantiteKg ?? 0), 0);
    const couverts = l.every((r) => !r.quantiteKg || couts.has(r.projetId));
    const cout = l.reduce((s, r) => s + (r.quantiteKg ?? 0) * (couts.get(r.projetId) ?? 0), 0);
    return {
      cle, nom: c?.nom ?? "Client non renseigné", type: c ? TYPES_CLIENT[c.type] : undefined, ca, kg, prixKg: kg ? ca / kg : null,
      encaisse: l.reduce((s, r) => s + r.encaisse, 0), reste: l.reduce((s, r) => s + r.montant - r.encaisse, 0),
      echu: l.filter((r) => r.echeance && r.echeance < auj).reduce((s, r) => s + r.montant - r.encaisse, 0),
      pertesKg: livs.reduce((s, x) => s + pertesTransport(x) * kgParUnite(d, x.articleId), 0), livraisons: livs.length,
      retards: livs.filter((x) => etatLivraison(x, auj).retard > 0).length,
      marge: kg && couverts ? ca - cout : null,
    };
  }).sort((a, b) => b.ca - a.ca);
}
export function parProduit(d: Donnees, projetIds: Set<string> | undefined, annee: string) {
  const v = ventes(d, projetIds).filter((r) => r.date.startsWith(annee));
  const cultures = [...new Set(v.map((r) => cultureDe(d, r.projetId)))];
  return cultures.map((c) => {
    const l = v.filter((r) => cultureDe(d, r.projetId) === c);
    const ca = l.reduce((s, r) => s + r.montant, 0), kg = l.reduce((s, r) => s + (r.quantiteKg ?? 0), 0);
    // prix prévu pondéré par les quantités vendues
    const prevu = kg ? l.reduce((s, r) => s + (r.quantiteKg ?? 0) * (d.projets.find((p) => p.id === r.projetId)?.prixVenteKg ?? 0), 0) / kg : null;
    return { culture: c, ca, kg, prixKg: kg ? ca / kg : null, prixPrevu: prevu, ecartPct: kg && prevu ? ((ca / kg - prevu) / prevu) * 100 : null };
  }).sort((a, b) => b.ca - a.ca);
}
