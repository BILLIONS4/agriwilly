// Comptabilité analytique agricole : charges directes par nature, charges indirectes ventilées,
// coûts préétablis contre coûts réels, coût de revient au kilo, flux financiers, productivité et rotation des stocks.
import type { Donnees, Depense, Projet, Unite, ChargeIndirecte, CleRepartition } from "./types";
import { avancementUnite, budgetUnite } from "./calc";
import { engage as engageAchat, resteAPayer, regleDe, recu as recuAchat, actif as actifAchat } from "./achats";

export type NatureAna = "intrants" | "main_oeuvre" | "carburant" | "location" | "materiel" | "transport" | "sous_traitance" | "frais_directs";
export const NATURES_ANA: Record<NatureAna, string> = {
  intrants: "Intrants", main_oeuvre: "Main-d'œuvre", carburant: "Carburant", location: "Location", materiel: "Matériel",
  transport: "Transport", sous_traitance: "Sous-traitance", frais_directs: "Autres frais directs",
};
export const CLES: Record<CleRepartition, string> = { surface: "Au prorata des surfaces", charges_directes: "Au prorata des charges directes", egale: "À parts égales" };
export const CATEGORIES_IND: Record<ChargeIndirecte["categorie"], string> = { amortissement: "Amortissement du matériel", frais_generaux: "Frais généraux", encadrement: "Encadrement", autre: "Autre charge indirecte" };

/** Classement automatique d'une dépense directe par nature */
export function natureAna(x: Depense): NatureAna {
  const carbu = x.nature === "carburant" || /carburant|gasoil|gas-oil|essence|gazole/i.test(x.libelle);
  const loc = (x.nature ?? "").startsWith("location") || /location/i.test(x.libelle);
  switch (x.poste) {
    case "materiaux": return "intrants";
    case "main_oeuvre": return "main_oeuvre";
    case "sous_traitance": return "sous_traitance";
    case "frais_generaux": return "frais_directs";
    case "materiel": return carbu ? "carburant" : loc ? "location" : "materiel";
    case "transport": return carbu ? "carburant" : loc ? "location" : "transport";
  }
}

const jours = (a: string, b: string) => Math.max(0, Math.round((new Date(b + "T12:00").getTime() - new Date(a + "T12:00").getTime()) / 86400000) + 1);
const chevauchement = (a1: string, a2: string, b1: string, b2: string) => jours(a1 > b1 ? a1 : b1, a2 < b2 ? a2 : b2) * Number((a1 > b1 ? a1 : b1) <= (a2 < b2 ? a2 : b2));
export const cleParc = (pid: string, uid: string) => `${pid}|${uid}`;

/** Salaires des permanents : pour chaque mois pointé, le salaire mensuel est réparti sur les parcelles
 *  au prorata des heures effectives validées. Résultat mis en cache par jeu de données. */
const cachePerm = new WeakMap<Donnees, Map<string, number>>();
export function coutPermanents(d: Donnees) {
  const deja = cachePerm.get(d); if (deja) return deja;
  const out = new Map<string, number>();
  const a = d.agri;
  for (const o of (a?.ouvriers ?? []).filter((x) => x.categorie === "permanent" && (x.salaireMensuel ?? 0) > 0)) {
    const pts = a!.pointages.filter((p) => p.ouvrierId === o.id && p.statut === "validee");
    for (const m of new Set(pts.map((p) => p.date.slice(0, 7)))) {
      const pm = pts.filter((p) => p.date.startsWith(m));
      const h = pm.reduce((t, p) => t + (p.heures ?? p.quantite), 0);
      if (h > 0) pm.forEach((p) => { const k = cleParc(p.projetId, p.uniteId); out.set(k, (out.get(k) ?? 0) + (o.salaireMensuel! * (p.heures ?? p.quantite)) / h); });
    }
  }
  cachePerm.set(d, out);
  return out;
}

/** Charges directes réelles (dépenses validées + salaires des permanents ventilés) d'une parcelle de campagne, par nature */
export function directes(d: Donnees, pid: string, uid: string) {
  const out = Object.fromEntries(Object.keys(NATURES_ANA).map((k) => [k, 0])) as Record<NatureAna, number>;
  d.depenses.filter((x) => x.projetId === pid && x.uniteId === uid && x.statut === "validee").forEach((x) => { out[natureAna(x)] += x.montant; });
  out.main_oeuvre += coutPermanents(d).get(cleParc(pid, uid)) ?? 0;
  return out;
}

/** Ventilation des charges indirectes : chaque charge est répartie sur les parcelles des campagnes dont les dates
 *  chevauchent sa période, au prorata des jours communs × la clé choisie (surface, charges directes ou parts égales). */
export function ventilation(d: Donnees) {
  const parts = new Map<string, number>();
  const detail: { charge: ChargeIndirecte; lignes: { cle: string; montant: number }[]; nonVentile: number }[] = [];
  const toutes = d.projets.filter((p) => p.secteur === "AGRI").flatMap((p) => p.unites.map((u) => ({ p, u })));
  // Dès que le plan de l'exploitation existe, seules les parcelles posées sur le plan reçoivent des charges indirectes
  const liees = toutes.filter((x) => x.u.parcelleId);
  const parcelles = d.agri?.foncier?.parcelles.length && liees.length ? liees : toutes;
  for (const c of d.agri?.chargesIndirectes ?? []) {
    const poids = parcelles.map(({ p, u }) => {
      const j = chevauchement(c.du, c.au, p.debutPrevu, p.finPrevue);
      const base = c.cle === "surface" ? u.quantite : c.cle === "charges_directes" ? Object.values(directes(d, p.id, u.id)).reduce((s, x) => s + x, 0) : 1;
      return { cle: cleParc(p.id, u.id), w: j * base };
    }).filter((x) => x.w > 0);
    const tot = poids.reduce((s, x) => s + x.w, 0);
    const lignes = tot ? poids.map((x) => ({ cle: x.cle, montant: (c.montant * x.w) / tot })) : [];
    lignes.forEach((l) => parts.set(l.cle, (parts.get(l.cle) ?? 0) + l.montant));
    detail.push({ charge: c, lignes, nonVentile: tot ? 0 : c.montant });
  }
  return { parts, detail };
}

export interface LigneAna {
  p: Projet; u: Unite; cle: string; directes: Record<NatureAna, number>; totalDirect: number; indirect: number; complet: number; completTerminaison: number;
  budget: number; engage: number; avancement: number; coutTerminaison: number;
  productionKg: number; productionEstimee: boolean; prixKg: number; ca: number;
  coutPreetabliKg: number | null; coutDirectKg: number | null; coutCompletKg: number | null;
  margeDirecte: number; margeNette: number; seuilKg: number | null;
}
/** Une ligne d'analyse par parcelle de campagne */
export function analyse(d: Donnees, projets: Projet[]): LigneAna[] {
  const { parts } = ventilation(d);
  return projets.flatMap((p) => p.unites.map((u) => {
    const dir = directes(d, p.id, u.id);
    const totalDirect = Object.values(dir).reduce((s, x) => s + x, 0);
    const indirect = parts.get(cleParc(p.id, u.id)) ?? 0;
    const budget = budgetUnite(p, u.id);
    const attente = d.depenses.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "en_attente").reduce((s, x) => s + x.montant, 0);
    const engage = attente + (d.achats ?? []).filter((a) => a.projetId === p.id && a.uniteId === u.id).reduce((s, a) => s + engageAchat(a), 0);
    const av = avancementUnite(d, p.id, u.id);
    const coutTerminaison = av > 0 ? Math.max(totalDirect, (totalDirect / av) * 100) : Math.max(budget, totalDirect);
    const avs = d.avancements.filter((a) => a.projetId === p.id && a.uniteId === u.id && a.statut === "validee");
    const recolte = avs.reduce((s, a) => s + (a.recolteKg ?? 0), 0) - avs.reduce((s, a) => s + (a.perteKg ?? 0), 0);
    const prevue = (u.rendementPrevuKgHa ?? 0) * u.quantite;
    const productionKg = recolte > 0 ? recolte : prevue;
    const prixKg = p.prixVenteKg ?? 0;
    const ca = productionKg * prixKg;
    const completTerminaison = coutTerminaison + indirect;
    return {
      p, u, cle: cleParc(p.id, u.id), directes: dir, totalDirect, indirect, complet: totalDirect + indirect, completTerminaison, budget, engage, avancement: av, coutTerminaison,
      productionKg, productionEstimee: recolte <= 0, prixKg, ca,
      coutPreetabliKg: prevue > 0 ? budget / prevue : null,
      coutDirectKg: productionKg > 0 ? coutTerminaison / productionKg : null,
      coutCompletKg: productionKg > 0 ? completTerminaison / productionKg : null,
      margeDirecte: ca - coutTerminaison, margeNette: ca - completTerminaison,
      seuilKg: prixKg > 0 ? completTerminaison / prixKg : null,
    };
  }));
}

// ── Flux financiers ──
export function flux(d: Donnees, projetIds: Set<string>, mois = 12, aujourd = new Date().toISOString().slice(0, 10)) {
  const liste: string[] = [];
  const x = new Date(aujourd.slice(0, 7) + "-01T12:00");
  for (let i = mois - 1; i >= 0; i--) { const y = new Date(x); y.setMonth(x.getMonth() - i); liste.push(y.toISOString().slice(0, 7)); }
  const enc = (m: string) => d.recettes.filter((r) => projetIds.has(r.projetId) && r.date.startsWith(m)).reduce((s, r) => s + r.encaisse, 0);
  // Les avances aux ouvriers sortent à leur date ; la paie qui les retient ne compte que le reste versé
  const avProjet = (oid: string) => { const p = (d.agri?.pointages ?? []).find((x) => x.ouvrierId === oid && projetIds.has(x.projetId)); return !!p; };
  const dec = (m: string) => d.depenses.filter((y) => projetIds.has(y.projetId) && y.statut === "validee" && (y.regleLe ?? y.date).startsWith(m)).reduce((s, y) => s + regleDe(y) - (y.avanceDeduite ?? 0), 0)
    + (d.agri?.avances ?? []).filter((x) => x.date.startsWith(m) && avProjet(x.ouvrierId)).reduce((s, x) => s + x.montant, 0);
  let cumul = 0;
  const lignes = liste.map((m) => { const e = enc(m), dd = dec(m); cumul += e - dd; return { mois: m, encaissements: e, decaissements: dd, solde: e - dd, cumul }; });
  const creances = d.recettes.filter((r) => projetIds.has(r.projetId)).reduce((s, r) => s + Math.max(0, r.montant - r.encaisse), 0);
  const dettesDepenses = d.depenses.filter((y) => projetIds.has(y.projetId) && y.statut === "validee").reduce((s, y) => s + Math.max(0, y.montant - regleDe(y)), 0);
  const dettesFournisseurs = (d.achats ?? []).filter((a) => projetIds.has(a.projetId)).reduce((s, a) => s + resteAPayer(a), 0);
  const a = d.agri;
  const dettesMO = (a?.pointages ?? []).filter((p) => projetIds.has(p.projetId) && p.statut === "validee" && !p.payeLe).reduce((s, p) => s + p.montant, 0)
    + (a?.contrats ?? []).filter((c) => projetIds.has(c.projetId)).reduce((s, c) => s + Math.max(0, c.realisations.filter((r) => r.statut === "validee").reduce((t, r) => t + r.quantite, 0) * c.prixUnitaire - c.paiements.reduce((t, p) => t + p.montant, 0)), 0);
  return { lignes, creances, dettes: dettesDepenses + dettesFournisseurs + dettesMO, dettesMO, dettesFournisseurs: dettesFournisseurs + dettesDepenses };
}

// ── Productivité par parcelle ──
export function productivite(d: Donnees, projets: Projet[]) {
  const pts = d.agri?.pointages ?? [];
  return projets.flatMap((p) => p.unites.map((u) => {
    const avs = d.avancements.filter((a) => a.projetId === p.id && a.uniteId === u.id && a.statut === "validee");
    const recolte = avs.reduce((s, a) => s + (a.recolteKg ?? 0), 0) - avs.reduce((s, a) => s + (a.perteKg ?? 0), 0);
    const ps = pts.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee");
    const heures = ps.reduce((s, x) => s + (x.heures ?? (["jour", "tache"].includes(d.agri?.ouvriers.find((o) => o.id === x.ouvrierId)?.mode ?? "jour") ? x.quantite * 8 : 0)), 0);
    return {
      p, u, recolteKg: recolte, rendementPrevu: u.rendementPrevuKgHa ?? 0, rendementReel: recolte > 0 && u.quantite ? recolte / u.quantite : null,
      atteint: recolte > 0 && u.rendementPrevuKgHa ? (recolte / u.quantite / u.rendementPrevuKgHa) * 100 : null, heures, kgParHeure: recolte > 0 && heures ? recolte / heures : null,
      avancement: avancementUnite(d, p.id, u.id),
    };
  }));
}

// ── Stocks : état et rotation des intrants ──
export function rotationStocks(d: Donnees, periodeJours = 90, aujourd = new Date().toISOString().slice(0, 10)) {
  const a = d.agri;
  const debut = new Date(aujourd + "T12:00"); debut.setDate(debut.getDate() - periodeJours);
  const dDebut = debut.toISOString().slice(0, 10);
  return (a?.articles ?? []).filter((x) => x.type === "intrant").map((x) => {
    const mv = a!.mouvements.filter((m) => m.articleId === x.id);
    const stock = mv.reduce((s, m) => s + (m.sens === "entree" ? m.quantite : -m.quantite), 0);
    const sorties = mv.filter((m) => m.sens === "sortie" && m.date >= dDebut).reduce((s, m) => s + m.quantite, 0);
    const parJour = sorties / periodeJours;
    return {
      article: x, stock, sorties, valeur: Math.max(0, stock) * (x.prixUnitaire ?? 0),
      couvertureJours: parJour > 0 ? stock / parJour : null, rotation: stock > 0 ? sorties / stock : null,
      etat: stock <= 0 ? "rupture" as const : stock <= x.seuilAlerte ? "critique" as const : "ok" as const,
    };
  });
}

// ── Décomposition des écarts sur marge (parcelles récoltées) ──
// Écart de marge = écart sur prix de vente + écart sur rendement + écart sur dépenses. Signe positif = favorable.
export interface LigneEcart {
  l: LigneAna; prevueKg: number; reelleKg: number; prixPrevu: number; prixReel: number | null; caPrevu: number; caReel: number;
  ecartPrix: number; ecartRendement: number; ecartDepenses: number; ecartMarge: number; pirePoste?: { poste: string; ecart: number };
}
const NOMS_POSTE: Record<string, string> = { main_oeuvre: "main-d'œuvre", materiaux: "intrants", materiel: "matériel et carburant", sous_traitance: "prestataires", transport: "transport", frais_generaux: "frais divers" };
export function prixVenteReel(d: Donnees, projetId: string) {
  const v = d.recettes.filter((r) => r.projetId === projetId && r.type === "vente" && (r.quantiteKg ?? 0) > 0);
  const q = v.reduce((s, r) => s + (r.quantiteKg ?? 0), 0);
  return q ? v.reduce((s, r) => s + r.montant, 0) / q : null;
}
export function ecarts(d: Donnees, projets: Projet[]): LigneEcart[] {
  // seules les parcelles dont la récolte est terminée : une récolte en cours fausserait l'écart sur rendement
  return analyse(d, projets).filter((l) => !l.productionEstimee && (l.u.rendementPrevuKgHa ?? 0) > 0 && (l.avancement >= 100 || l.p.statut === "termine")).map((l) => {
    const prevueKg = (l.u.rendementPrevuKgHa ?? 0) * l.u.quantite, reelleKg = l.productionKg;
    const prixPrevu = l.p.prixVenteKg ?? 0, pr = prixVenteReel(d, l.p.id), prixReel = pr ?? prixPrevu;
    const ecartPrix = (prixReel - prixPrevu) * reelleKg, ecartRendement = (reelleKg - prevueKg) * prixPrevu, ecartDepenses = l.budget - l.coutTerminaison;
    // poste le plus en dépassement (dépenses projetées à la fin de la campagne contre budget du poste)
    const av = Math.max(1, l.avancement);
    const postes = [...new Set(l.p.budget.filter((b) => b.uniteId === l.u.id).map((b) => b.poste))].map((po) => {
      const bud = l.p.budget.filter((b) => b.uniteId === l.u.id && b.poste === po).reduce((s, b) => s + b.montant, 0);
      const reel = d.depenses.filter((x) => x.projetId === l.p.id && x.uniteId === l.u.id && x.poste === po && x.statut === "validee").reduce((s, x) => s + x.montant, 0);
      return { poste: NOMS_POSTE[po] ?? po, ecart: bud - Math.max(reel, (reel / av) * 100) };
    }).sort((a, b) => a.ecart - b.ecart);
    return { l, prevueKg, reelleKg, prixPrevu, prixReel: pr, caPrevu: prevueKg * prixPrevu, caReel: reelleKg * prixReel, ecartPrix, ecartRendement, ecartDepenses, ecartMarge: ecartPrix + ecartRendement + ecartDepenses, pirePoste: postes[0] && postes[0].ecart < 0 ? postes[0] : undefined };
  });
}
/** Écart sur prix d'achat des intrants : prix payé contre prix standard de l'article, sur les quantités reçues */
export function ecartsPrixAchat(d: Donnees) {
  const a = d.agri;
  return (a?.articles ?? []).filter((x) => x.type === "intrant" && (x.prixUnitaire ?? 0) > 0).map((x) => {
    const achats = (d.achats ?? []).filter((y) => y.articleId === x.id && actifAchat(y) && recuAchat(y) > 0);
    const q = achats.reduce((s, y) => s + recuAchat(y), 0);
    const paye = q ? achats.reduce((s, y) => s + recuAchat(y) * y.prixUnitaire, 0) / q : null;
    return { article: x, quantite: q, standard: x.prixUnitaire!, paye, ecart: paye === null ? 0 : (x.prixUnitaire! - paye) * q, achats: achats.length };
  }).filter((x) => x.quantite > 0);
}
