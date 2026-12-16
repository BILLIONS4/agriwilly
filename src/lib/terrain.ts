// Contrôle terrain de l'exploitation : avances aux ouvriers, accidents du travail (protocole d'urgence et CNPS),
// intrants sortis du magasin et confirmés sur la parcelle, trésorerie du jour et projection à 7 jours.
import type { Donnees, Accident, Avance, MouvementStock, Ouvrier, Pointage } from "./types";
import { regleDe, resteAPayer } from "./achats";

const jour = (iso: string) => new Date(iso.slice(0, 10) + "T12:00");
export const ajouterJours = (iso: string, n: number) => { const x = jour(iso); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
export const ecartJours = (a: string, b: string) => Math.round((jour(b).getTime() - jour(a).getTime()) / 86400000);

// ═══════════════ Avances ═══════════════
export const deduitDe = (x: Avance) => x.deductions.reduce((s, y) => s + y.montant, 0);
export const resteAvance = (x: Avance) => Math.max(0, x.montant - deduitDe(x));
export const avancesOuvrier = (d: Donnees, ouvrierId: string) => (d.agri?.avances ?? []).filter((x) => x.ouvrierId === ouvrierId).sort((a, b) => (a.date < b.date ? -1 : 1));
export const avancesARetenir = (d: Donnees, ouvrierId: string) => avancesOuvrier(d, ouvrierId).reduce((s, x) => s + resteAvance(x), 0);
/** Travail validé et pas encore payé (brut) */
export const duBrut = (d: Donnees, ouvrierId: string) => (d.agri?.pointages ?? []).filter((p) => p.ouvrierId === ouvrierId && p.statut === "validee" && !p.payeLe).reduce((s, p) => s + p.montant, 0);
/** Répartit une retenue sur les avances les plus anciennes */
export function retenir(avances: Avance[], ouvrierId: string, montant: number, par: string, le: string): Avance[] {
  let reste = montant;
  return avances.map((x) => {
    if (x.ouvrierId !== ouvrierId || reste <= 0) return x;
    const r = Math.min(resteAvance(x), reste);
    if (r <= 0) return x;
    reste -= r;
    return { ...x, deductions: [...x.deductions, { le, montant: r, par }] };
  });
}

// ═══════════════ Accidents du travail ═══════════════
export const CAUSES: Record<Accident["cause"], string> = {
  chute: "Chute", outil: "Blessure par un outil (machette, houe…)", machine: "Machine ou tracteur", produit: "Produit chimique (engrais, pesticide)",
  animal: "Morsure ou piqûre (serpent, insecte)", malaise: "Malaise, coup de chaleur", charge: "Port de charge, faux mouvement", autre: "Autre cause",
};
export const EVACUATIONS = ["Aucune : soigné sur place", "Moto", "Véhicule de l'exploitation", "Taxi ou véhicule loué", "Ambulance", "À pied"];
/** Délai légal : l'employeur déclare l'accident à la CNPS dans les trois jours ouvrables (loi n° 77-11 du 13 juillet 1977).
 *  Jours ouvrables : du lundi au samedi (les jours fériés ne sont pas décomptés ici). */
export function limiteCnps(date: string) {
  let x = date, n = 0;
  while (n < 3) { x = ajouterJours(x, 1); if (jour(x).getDay() !== 0) n++; }
  return x;
}
export const accidentEnCours = (a: Accident) => !a.reprise;
export const enArret = (o: Ouvrier) => !!o.suspendu;
/** Heures écoulées entre l'arrivée et l'accident, pause de midi déduite au-delà de 12 h */
export function heuresAvant(arrivee: string, heure: string) {
  const m = (t: string) => { const [h, mi] = t.split(":").map(Number); return h * 60 + (mi || 0); };
  const brut = (m(heure) - m(arrivee)) / 60;
  return Math.max(0, Math.round((brut - (m(heure) > 12 * 60 + 30 && m(arrivee) < 12 * 60 ? 0.5 : 0)) * 2) / 2);
}

// ═══════════════ Intrants : du magasin à la parcelle ═══════════════
/** Sorties d'intrants rattachées à une parcelle (les seules qui exigent une confirmation sur le terrain) */
export const sortiesIntrants = (d: Donnees) => {
  const a = d.agri;
  const intrants = new Set((a?.articles ?? []).filter((x) => x.type === "intrant").map((x) => x.id));
  return (a?.mouvements ?? []).filter((m) => m.sens === "sortie" && m.projetId && intrants.has(m.articleId));
};
export const ecartIntrant = (m: MouvementStock) => (m.application ? Math.max(0, m.quantite - m.application.quantite - m.application.retour) : 0);
export const aConfirmer = (d: Donnees) => sortiesIntrants(d).filter((m) => !m.application);
export const retoursAttendus = (d: Donnees) => sortiesIntrants(d).filter((m) => m.application && m.application.retour > 0 && !m.application.retourRecuLe);

// ═══════════════ Pointage rigoureux ═══════════════
/** Heures déjà pointées pour un ouvrier à une date (toutes parcelles) */
export const heuresDuJour = (pts: Pointage[], ouvrierId: string, date: string, sauf?: string) =>
  pts.filter((p) => p.ouvrierId === ouvrierId && p.date === date && p.id !== sauf).reduce((s, p) => s + (p.heures ?? 0), 0);
export const HEURES_MAX_JOUR = 12;
export const DISTANCE_MAX_M = 150;

// ═══════════════ Trésorerie réelle ═══════════════
export type CategorieFlux = "ventes" | "paie" | "avances" | "intrants" | "materiel" | "transport" | "sous_traitance" | "frais";
export const CATEGORIES_FLUX: Record<CategorieFlux, string> = {
  ventes: "Ventes et avances clients", paie: "Salaires et paie", avances: "Avances aux ouvriers", intrants: "Intrants", materiel: "Matériel et carburant",
  transport: "Transport", sous_traitance: "Prestataires et sous-traitance", frais: "Frais généraux",
};
export interface Mouvement { date: string; sens: "entree" | "sortie"; categorie: CategorieFlux; libelle: string; montant: number; aValider?: boolean }
/** Tous les mouvements d'argent réels : encaissements, dépenses réglées (même en attente de validation : l'argent est sorti), avances */
export function mouvementsArgent(d: Donnees): Mouvement[] {
  const out: Mouvement[] = [];
  d.recettes.filter((r) => r.encaisse > 0).forEach((r) => out.push({ date: r.date, sens: "entree", categorie: "ventes", libelle: r.libelle, montant: r.encaisse }));
  d.depenses.filter((x) => x.statut !== "rejetee" && x.statut !== "annulee").forEach((x) => {
    const m = regleDe(x) - (x.avanceDeduite ?? 0);
    if (m <= 0) return;
    const cat: CategorieFlux = x.poste === "main_oeuvre" ? "paie" : x.poste === "materiaux" ? "intrants" : x.poste === "materiel" ? "materiel" : x.poste === "transport" ? "transport" : x.poste === "sous_traitance" ? "sous_traitance" : "frais";
    out.push({ date: x.regleLe ?? x.date, sens: "sortie", categorie: cat, libelle: x.libelle, montant: m, aValider: x.statut === "en_attente" });
  });
  (d.agri?.avances ?? []).forEach((a) => out.push({ date: a.date, sens: "sortie", categorie: "avances", libelle: `Avance – ${d.agri?.ouvriers.find((o) => o.id === a.ouvrierId)?.nom ?? ""}`, montant: a.montant }));
  return out;
}
export function soldeAu(d: Donnees, date: string) {
  const ini = d.entreprise.tresorerieInitiale;
  if (!ini) return null;
  return mouvementsArgent(d).filter((m) => m.date > ini.date && m.date <= date).reduce((s, m) => s + (m.sens === "entree" ? m.montant : -m.montant), ini.montant);
}
/** Ce qui doit sortir dans les 7 jours : paie validée non versée (avances déduites), factures fournisseurs échues, dépenses validées non réglées */
export function aPayer7j(d: Donnees, date: string) {
  const a = d.agri;
  const fin = ajouterJours(date, 7);
  const paie = (a?.ouvriers ?? []).reduce((s, o) => s + Math.max(0, duBrut(d, o.id) - avancesARetenir(d, o.id)), 0);
  const prestataires = (a?.contrats ?? []).reduce((s, c) => s + Math.max(0, c.realisations.filter((r) => r.statut === "validee").reduce((t, r) => t + r.quantite, 0) * c.prixUnitaire - c.paiements.reduce((t, p) => t + p.montant, 0)), 0);
  const fournisseurs = (d.achats ?? []).filter((x) => x.facture && (x.facture.echeance ?? date) <= fin).reduce((s, x) => s + resteAPayer(x), 0);
  const depenses = d.depenses.filter((x) => x.statut === "validee" && !x.achatId).reduce((s, x) => s + Math.max(0, x.montant - regleDe(x)), 0);
  return { paie, prestataires, fournisseurs, depenses, total: paie + prestataires + fournisseurs + depenses };
}
export const aEncaisser = (d: Donnees) => d.recettes.reduce((s, r) => s + Math.max(0, r.montant - r.encaisse), 0);

// ═══════════════ Plan de trésorerie prévisionnel ═══════════════
export interface LignePlan { cle: string; libelle: string; valeurs: number[] }
/** Plan de trésorerie sur n mois à partir du solde réel du jour : ce qui doit entrer et sortir, mois par mois */
export function planTresorerie(d: Donnees, auj: string, n = 6) {
  const a = d.agri;
  const mois = Array.from({ length: n }, (_, i) => { const x = new Date(auj.slice(0, 7) + "-01T12:00"); x.setMonth(x.getMonth() + i); return x.toISOString().slice(0, 7); });
  const ix = (date: string) => { const m = date.slice(0, 7); return m <= mois[0] ? 0 : mois.indexOf(m); };
  const vide = () => mois.map(() => 0);
  const L = (cle: string, libelle: string): LignePlan => ({ cle, libelle, valeurs: vide() });
  const enc = [L("creances", "Ventes déjà faites, à encaisser"), L("livraisons", "Livraisons en cours"), L("stock", "Récolte en stock à vendre"), L("recoltes", "Récoltes attendues des campagnes")];
  const dec = [L("paie", "Paie due et salaires des permanents"), L("fournisseurs", "Fournisseurs : factures et commandes"), L("campagnes", "Budget restant des campagnes"), L("frais", "Frais généraux et encadrement")];
  const ajoute = (l: LignePlan, date: string, v: number) => { const i = ix(date); if (i >= 0 && v > 0) l.valeurs[i] += v; };
  // Encaissements
  d.recettes.forEach((r) => ajoute(enc[0], r.echeance && r.echeance > auj ? r.echeance : auj, r.montant - r.encaisse));
  (a?.livraisons ?? []).filter((l) => !l.annulation && !l.reception).forEach((l) => {
    const c = a?.clients?.find((x) => x.id === l.clientId);
    ajoute(enc[1], ajouterJours(l.datePrevue > auj ? l.datePrevue : auj, c?.delaiPaiementJours ?? 0), (l.chargement?.quantite ?? l.quantite) * l.prixUnitaire);
  });
  const reserve = new Map<string, number>(); // quantités déjà promises sur des livraisons non chargées
  (a?.livraisons ?? []).filter((l) => !l.annulation && !l.chargement).forEach((l) => reserve.set(l.articleId, (reserve.get(l.articleId) ?? 0) + l.quantite));
  (a?.articles ?? []).filter((x) => x.type === "recolte").forEach((x) => {
    const st = (a?.mouvements ?? []).filter((m) => m.articleId === x.id).reduce((s, m) => s + (m.sens === "entree" ? m.quantite : -m.quantite), 0) - (reserve.get(x.id) ?? 0);
    ajoute(enc[2], ajouterJours(auj, 30), Math.max(0, st) * (x.prixUnitaire ?? 0));
  });
  const actives = d.projets.filter((p) => p.secteur === "AGRI" && p.statut === "actif");
  actives.forEach((p) => {
    const restant = p.unites.reduce((s, u) => {
      const avs = d.avancements.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee");
      const net = avs.reduce((t, x) => t + (x.recolteKg ?? 0) - (x.perteKg ?? 0), 0);
      return s + (net > 0 ? 0 : (u.rendementPrevuKgHa ?? 0) * u.quantite); // une parcelle dont la récolte a commencé ne compte que ce qui est en stock
    }, 0);
    ajoute(enc[3], ajouterJours(p.finPrevue > auj ? p.finPrevue : auj, 15), restant * (p.prixVenteKg ?? 0));
  });
  // Décaissements
  dec[0].valeurs[0] += (a?.ouvriers ?? []).reduce((s, o) => s + Math.max(0, duBrut(d, o.id) - avancesARetenir(d, o.id)), 0);
  dec[0].valeurs[0] += (a?.contrats ?? []).reduce((s, c) => s + Math.max(0, c.realisations.filter((r) => r.statut === "validee").reduce((t, r) => t + r.quantite, 0) * c.prixUnitaire - c.paiements.reduce((t, p) => t + p.montant, 0)), 0);
  const permanents = (a?.ouvriers ?? []).filter((o) => o.actif && o.categorie === "permanent").reduce((s, o) => s + (o.salaireMensuel ?? 0), 0);
  dec[0].valeurs = dec[0].valeurs.map((v) => v + permanents);
  (d.achats ?? []).filter((x) => x.etape !== "rejete" && x.etape !== "annule").forEach((x) => {
    if (x.facture) ajoute(dec[1], x.facture.echeance && x.facture.echeance > auj ? x.facture.echeance : auj, resteAPayer(x));
    else if (["valide", "commande", "livre_partiel", "livre"].includes(x.etape)) ajoute(dec[1], ajouterJours(x.livraisonSouhaitee > auj ? x.livraisonSouhaitee : auj, 30), x.quantite * x.prixUnitaire);
  });
  d.depenses.filter((x) => x.statut === "validee" && !x.achatId).forEach((x) => ajoute(dec[1], auj, x.montant - regleDe(x)));
  actives.forEach((p) => {
    const budget = p.budget.reduce((s, b) => s + b.montant, 0);
    const consomme = d.depenses.filter((x) => x.projetId === p.id && x.statut !== "rejetee" && x.statut !== "annulee").reduce((s, x) => s + x.montant, 0)
      + (d.achats ?? []).filter((x) => x.projetId === p.id && !x.facture && ["valide", "commande", "livre_partiel", "livre"].includes(x.etape)).reduce((s, x) => s + x.quantite * x.prixUnitaire, 0);
    const reste = Math.max(0, budget - consomme);
    // réparti également sur les mois restants jusqu'à la fin prévue de la campagne (même au-delà de l'horizon du plan)
    const nMois = p.finPrevue > auj ? (Number(p.finPrevue.slice(0, 4)) - Number(mois[0].slice(0, 4))) * 12 + Number(p.finPrevue.slice(5, 7)) - Number(mois[0].slice(5, 7)) + 1 : 1;
    for (let i = 0; i < Math.min(nMois, mois.length); i++) dec[2].valeurs[i] += reste / nMois;
  });
  (a?.chargesIndirectes ?? []).filter((c) => c.categorie !== "amortissement").forEach((c) => {
    const total = ecartJours(c.du, c.au) + 1;
    mois.forEach((m, i) => {
      const deb = i === 0 ? auj : `${m}-01`; const finM = ajouterJours(`${mois[i + 1] ?? ajouterJours(`${m}-28`, 7).slice(0, 7)}-01`, -1);
      const a1 = deb > c.du ? deb : c.du, b1 = finM < c.au ? finM : c.au;
      if (a1 <= b1) dec[3].valeurs[i] += (c.montant * (ecartJours(a1, b1) + 1)) / total;
    });
  });
  const debut = soldeAu(d, auj);
  const soldes: number[] = []; let s = debut ?? 0;
  mois.forEach((_, i) => { s += enc.reduce((t, l) => t + l.valeurs[i], 0) - dec.reduce((t, l) => t + l.valeurs[i], 0); soldes.push(s); });
  const bas = soldes.reduce((m, v, i) => (v < m.v ? { v, i } : m), { v: Infinity, i: 0 });
  return { mois, debut, enc, dec, soldes, pointBas: { mois: mois[bas.i], solde: bas.v }, besoin: Math.max(0, -bas.v) };
}
