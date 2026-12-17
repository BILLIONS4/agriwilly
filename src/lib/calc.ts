// Calculs de contrôle de gestion — une seule source de vérité pour tous les écrans
import type { Donnees, Projet, Entreprise, Poste, ReglesAlerte } from "./types";
import { reglesEffectives, seuilsEcart } from "./seuils";
import { reglesPour } from "./adaptation";
import { engage as engageAchat, alertesAchats } from "./achats";
import { CAUSES, limiteCnps, sortiesIntrants, ecartIntrant, soldeAu, aPayer7j, DISTANCE_MAX_M } from "./terrain";
import { etatLivraison, pertesTransport } from "./ventes";

export type Couleur = "vert" | "orange" | "rouge";

export interface Indicateurs {
  budget: number;
  reel: number; // dépenses validées
  engage: number; // dépenses en attente de validation
  avancement: number; // % pondéré par le budget des unités, avancements validés
  valeurAcquise: number; // budget × avancement
  ipc: number | null; // indice de performance des coûts
  coutTerminaison: number; // CAT
  ecartTerminaison: number; // CAT − budget
  ecartPct: number;
  consommationPct: number; // réel ÷ budget
  chiffreAffaires: number; // BTP : marché + avenants ; AGRI : production estimée × prix
  margeTerminaison: number;
  margePct: number;
  facture: number;
  encaisse: number;
  creances: number;
  tresorerie: number; // encaissé − dépensé
  nonFacture: number; // BTP : travaux réalisés non facturés
  // AGRI
  productionPrevueKg: number;
  recolteKg: number;
  perteKg: number;
  productionEstimeeKg: number;
  coutKg: number | null;
  seuilKg: number | null;
  tauxPerte: number | null;
  retardJours: number;
  couleur: Couleur;
  raisons: string[];
}

export const aujourdhui = () => new Date().toISOString().slice(0, 10);
const jours = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);

export function avancementUnite(d: Donnees, projetId: string, uniteId: string): number {
  const v = d.avancements
    .filter((a) => a.projetId === projetId && a.uniteId === uniteId && a.statut === "validee")
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return v.length ? v[v.length - 1].pourcentage : 0;
}

export function budgetUnite(p: Projet, uniteId: string) {
  return p.budget.filter((l) => l.uniteId === uniteId).reduce((s, l) => s + l.montant, 0);
}

export function indicateurs(d: Donnees, p: Projet, e: Entreprise = d.entreprise): Indicateurs {
  const budget = p.budget.reduce((s, l) => s + l.montant, 0);
  const deps = d.depenses.filter((x) => x.projetId === p.id);
  const reel = deps.filter((x) => x.statut === "validee").reduce((s, x) => s + x.montant, 0);
  const engage = deps.filter((x) => x.statut === "en_attente").reduce((s, x) => s + x.montant, 0);

  let pond = 0;
  for (const u of p.unites) pond += budgetUnite(p, u.id) * avancementUnite(d, p.id, u.id);
  const avancement = budget > 0 ? pond / budget : 0;
  const valeurAcquise = (budget * avancement) / 100;
  const ipc = reel > 0 && valeurAcquise > 0 ? valeurAcquise / reel : null;
  const coutTerminaison = reel === 0 ? budget : ipc ? reel + (budget - valeurAcquise) / ipc : Math.max(budget, reel);
  const ecartTerminaison = coutTerminaison - budget;
  const ecartPct = budget > 0 ? (ecartTerminaison / budget) * 100 : 0;

  // production agricole
  const avs = d.avancements.filter((a) => a.projetId === p.id && a.statut === "validee");
  const recolteKg = avs.reduce((s, a) => s + (a.recolteKg ?? 0), 0);
  const perteKg = avs.reduce((s, a) => s + (a.perteKg ?? 0), 0);
  const productionPrevueKg = p.unites.reduce((s, u) => s + (u.uniteMesure === "ha" ? u.quantite * (u.rendementPrevuKgHa ?? 0) : 0), 0);
  const productionEstimeeKg = recolteKg > 0 ? Math.max(0, recolteKg - perteKg) : productionPrevueKg;

  const chiffreAffaires = p.secteur === "BTP" ? (p.montantMarche ?? 0) + (p.avenants ?? 0) : productionEstimeeKg * (p.prixVenteKg ?? 0);
  const margeTerminaison = chiffreAffaires - coutTerminaison;
  const margePct = chiffreAffaires > 0 ? (margeTerminaison / chiffreAffaires) * 100 : 0;

  const rec = d.recettes.filter((r) => r.projetId === p.id);
  const facture = rec.reduce((s, r) => s + r.montant, 0);
  const encaisse = rec.reduce((s, r) => s + r.encaisse, 0);
  const nonFacture = p.secteur === "BTP" ? Math.max(0, (chiffreAffaires * avancement) / 100 - facture) : 0;

  const coutKg = productionEstimeeKg > 0 ? coutTerminaison / productionEstimeeKg : null;
  const seuilKg = p.prixVenteKg ? coutTerminaison / p.prixVenteKg : null;
  const tauxPerte = recolteKg > 0 ? (perteKg / recolteKg) * 100 : null;
  const retardJours = p.statut === "actif" && avancement < 100 ? Math.max(0, jours(p.finPrevue, aujourdhui())) : 0;

  const raisons: string[] = [];
  let couleur: Couleur = "vert";
  const monter = (c: Couleur, r: string) => {
    raisons.push(r);
    if (c === "rouge" || couleur === "vert") couleur = c;
  };
  if (margeTerminaison < 0) monter("rouge", "Marge à terminaison négative");
  if (ecartPct > e.seuilEcartRouge) monter("rouge", `Dépassement prévu de ${dec(ecartPct, 0)} %`);
  else if (ecartPct > e.seuilEcartOrange) monter("orange", `Dépassement prévu de ${dec(ecartPct, 0)} %`);
  if (ipc !== null && ipc < e.seuilIpcRouge) monter("rouge", `IPC à ${dec(ipc, 2)}`);
  if (margeTerminaison >= 0 && margePct < p.margeVisee) monter("orange", "Marge sous l'objectif");
  if (retardJours > 0) monter(retardJours > 30 ? "rouge" : "orange", `${retardJours} jours de retard`);

  return {
    budget, reel, engage, avancement, valeurAcquise, ipc, coutTerminaison, ecartTerminaison, ecartPct,
    consommationPct: budget > 0 ? (reel / budget) * 100 : 0,
    chiffreAffaires, margeTerminaison, margePct, facture, encaisse, creances: facture - encaisse,
    tresorerie: encaisse - reel, nonFacture, productionPrevueKg, recolteKg, perteKg, productionEstimeeKg,
    coutKg, seuilKg, tauxPerte, retardJours, couleur, raisons,
  };
}

/** Budget, montants validés et en attente d'une ligne lot × poste */
export function lignePoste(d: Donnees, projetId: string, uniteId: string, poste: Poste, sauf?: string) {
  const p = d.projets.find((x) => x.id === projetId);
  const budget = p?.budget.filter((l) => l.uniteId === uniteId && l.poste === poste).reduce((s, l) => s + l.montant, 0) ?? 0;
  const deps = d.depenses.filter((x) => x.projetId === projetId && x.uniteId === uniteId && x.poste === poste && x.id !== sauf);
  const valide = deps.filter((x) => x.statut === "validee").reduce((s, x) => s + x.montant, 0);
  const attente = deps.filter((x) => x.statut === "en_attente").reduce((s, x) => s + x.montant, 0);
  // achats validés ou commandés, pas encore facturés : déjà engagés sur le budget
  const engage = (d.achats ?? []).filter((a) => a.projetId === projetId && a.uniteId === uniteId && a.poste === poste).reduce((s, a) => s + engageAchat(a), 0);
  return { budget, valide, attente, engage, reste: budget - valide - attente - engage };
}
/** Vrai si cette dépense fait dépasser le budget de son poste (validé + en attente + elle-même) */
export const depassePoste = (d: Donnees, dep: { id?: string; projetId: string; uniteId: string; poste: Poste; montant: number }) => {
  const l = lignePoste(d, dep.projetId, dep.uniteId, dep.poste, dep.id);
  return l.budget > 0 && dep.montant > l.reste;
};
/** La dépense exige la validation du DG : au-dessus du seuil, ou elle fait dépasser le budget de son poste */
export const exigeDG = (d: Donnees, dep: { id?: string; projetId: string; uniteId: string; poste: Poste; montant: number }) =>
  dep.montant > d.entreprise.seuilDoubleValidation || (regles(d).depassementExigeDG && depassePoste(d, dep)) || reglesPour(d, dep, "validationDG").length > 0;
export const regles = (d: Donnees): Required<ReglesAlerte> => reglesEffectives(d);

export interface Alerte {
  id: string;
  projetId: string; // vide pour une alerte de l'exploitation (stock, fournisseur)
  lien?: string;
  gravite: "rouge" | "orange";
  titre: string;
  detail: string;
  decision: string;
}

export function alertes(d: Donnees): Alerte[] {
  const out: Alerte[] = [];
  const e = d.entreprise;
  const SE = seuilsEcart(d);
  for (const p of d.projets.filter((x) => x.statut === "actif")) {
    const k = indicateurs(d, p);
    const add = (gravite: Alerte["gravite"], titre: string, detail: string, decision: string) =>
      out.push({ id: `${p.id}-${out.length}`, projetId: p.id, gravite, titre, detail, decision });
    if (k.margeTerminaison < 0)
      add("rouge", "Projet en perte à terminaison", `Coût à terminaison ${fcfa(k.coutTerminaison)} pour un chiffre d'affaires de ${fcfa(k.chiffreAffaires)}.`, p.secteur === "BTP" ? "Préparer un avenant ou un plan d'économies, informer le DG." : "Revoir le canal de vente, réduire les coûts restants.");
    if (k.ecartPct > SE.orange)
      add(k.ecartPct > SE.rouge ? "rouge" : "orange", `Dépassement budgétaire prévu de ${dec(k.ecartPct, 1)}\u00a0%`, `À ce rythme, le projet finira à ${fcfa(k.coutTerminaison)} pour un budget de ${fcfa(k.budget)}.`, "Geler les achats non urgents et chercher la cause par poste.");
    if (k.ipc !== null && k.ipc < e.seuilIpcRouge && k.consommationPct > k.avancement + 5)
      add("rouge", `${dec(k.consommationPct, 0)} % du budget dépensé pour ${dec(k.avancement, 0)} % d'avancement`, `IPC de ${dec(k.ipc, 2)} : chaque franc dépensé ne produit que ${dec(k.ipc, 2)} franc de travail prévu.`, "Contrôler les consommations et les sorties de stock.");
    if (k.nonFacture > 0 && k.chiffreAffaires > 0 && k.nonFacture > k.chiffreAffaires * 0.08)
      add("orange", "Travaux réalisés non facturés", `${fcfa(k.nonFacture)} de travaux exécutés ne sont pas encore facturés.`, "Émettre le décompte au client.");
    if (k.tresorerie < 0 && Math.abs(k.tresorerie) > k.budget * 0.15)
      add("orange", "Trésorerie du projet négative", `Le projet a consommé ${fcfa(Math.abs(k.tresorerie))} de plus que ce qu'il a encaissé.`, "Relancer les créances, étaler les achats.");
    if (k.tauxPerte !== null && k.tauxPerte > 10)
      add(k.tauxPerte > 20 ? "rouge" : "orange", `Pertes post-récolte de ${dec(k.tauxPerte, 0)} %`, `${kg(k.perteKg)} perdus sur ${kg(k.recolteKg)} récoltés.`, "Améliorer la conservation, accélérer les ventes.");
    if (p.secteur === "AGRI" && k.seuilKg !== null && k.productionEstimeeKg < k.seuilKg)
      add("rouge", "Production sous le seuil de rentabilité", `Production estimée ${kg(k.productionEstimeeKg)} pour un seuil de ${kg(k.seuilKg)}.`, "Revoir le plan de campagne ou le prix de vente.");
    if (k.retardJours > 0)
      add(k.retardJours > 30 ? "rouge" : "orange", `${k.retardJours} jours de retard`, `Fin prévue le ${dateFr(p.finPrevue)}, avancement à ${dec(k.avancement, 0)} %.`, "Replanifier et renforcer les équipes sur les unités en retard.");
    // Règles sur mesure de l'entreprise (« Adapter à mon entreprise ») : dépenses des 30 derniers jours
    for (const dep of d.depenses.filter((x) => x.projetId === p.id && x.statut !== "rejetee" && jours(x.date, aujourdhui()) <= 30)) {
      for (const rg of reglesPour(d, dep, "alerte")) add("orange", `Règle « ${rg.nom} »`, `${dep.libelle} : ${fcfa(dep.montant)} le ${dateFr(dep.date)}${dep.fournisseur ? `, ${dep.fournisseur}` : ""}.`, "Vérifier la dépense avec son auteur et son justificatif.");
    }
    // Contrôle budgétaire par lot et par poste (seuils réglables dans Paramètres)
    const R = regles(d);
    const postes: { u: string; poste: Poste; pct: number; l: ReturnType<typeof lignePoste> }[] = [];
    for (const u of p.unites) for (const po of [...new Set(p.budget.filter((b) => b.uniteId === u.id).map((b) => b.poste))]) {
      const l = lignePoste(d, p.id, u.id, po);
      if (l.budget > 0) postes.push({ u: u.nom, poste: po, pct: ((l.valide + l.engage) / l.budget) * 100, l });
    }
    postes.filter((x) => x.pct >= R.posteOrange).sort((a, b) => b.pct - a.pct).slice(0, 3).forEach((x) =>
      add(x.pct >= R.posteRouge ? "rouge" : "orange", `${NOMS_POSTES[x.poste]} · ${x.u} : ${dec(x.pct, 0)} % du budget consommé ou engagé`, `${fcfa(x.l.valide)} dépensés${x.l.engage ? ` + ${fcfa(x.l.engage)} engagés (commandés, non facturés)` : ""} pour un budget de ${fcfa(x.l.budget)}${x.l.attente ? `, et ${fcfa(x.l.attente)} en attente` : ""}.`, x.pct >= R.posteRouge ? "Geler les achats sur ce poste et réviser le budget avec motif." : "Vérifier les prochains achats prévus sur ce poste."));
    // Santé des cultures : foyers de maladie (profils Agriculture)
    for (const i of (d.agri?.incidents ?? []).filter((x) => x.projetId === p.id && (x.statut === "detecte" || x.statut === "en_traitement" || x.statut === "surveillance"))) {
      const u = p.unites.find((x) => x.id === i.uniteId)?.nom ?? "";
      const depuis = jours(i.detecteLe, aujourdhui());
      if (i.statut === "detecte" && depuis >= R.incidentJours) add("rouge", `${i.maladie} non traitée · ${u}`, `Détectée il y a ${depuis} jours sur ${i.surfacePct} % de la parcelle, aucun traitement enregistré.`, "Traiter sans attendre et noter le produit utilisé.");
      else if (i.gravite === "forte") add("rouge", `Foyer grave : ${i.maladie} · ${u}`, `${i.surfacePct} % de la parcelle touchée.`, "Isoler la zone, faire venir le conseiller.");
      if (i.prochainControle && i.prochainControle < aujourdhui()) add("orange", `Contrôle en retard : ${i.maladie} · ${u}`, `Contrôle prévu le ${dateFr(i.prochainControle)}.`, "Contrôler la parcelle et renouveler le traitement si besoin.");
    }
    const attente = d.depenses.filter((x) => x.projetId === p.id && x.statut === "en_attente");
    if (attente.length >= 3)
      add("orange", `${attente.length} dépenses en attente de validation`, `${fcfa(attente.reduce((s, x) => s + x.montant, 0))} non encore contrôlés.`, "Valider ou rejeter les dépenses en attente.");
  }
  // Achats et dépenses : prix anormal, doublon de facture, réception incomplète, sans preuve, urgences, impayés
  const actifs = new Set(d.projets.filter((x) => x.statut === "actif").map((x) => x.id));
  alertesAchats(d).filter((a) => !a.projetId || actifs.has(a.projetId)).forEach((a) => out.push({ id: `ach-${out.length}`, ...a, lien: a.projetId ? undefined : "#/app/achats/fournisseurs" }));
  // Magasin : stock critique, rupture, produit bientôt périmé
  const ag = d.agri;
  for (const x of (ag?.articles ?? []).filter((y) => y.type === "intrant")) {
    const stock = ag!.mouvements.filter((m) => m.articleId === x.id).reduce((t, m) => t + (m.sens === "entree" ? m.quantite : -m.quantite), 0);
    const base = { id: `stk-${x.id}`, projetId: "", lien: "#/app/magasin" };
    if (stock <= 0) out.push({ ...base, gravite: "rouge", titre: `Rupture de stock : ${x.nom}`, detail: `Plus aucun ${x.unite} en magasin (seuil d'alerte : ${x.seuilAlerte}).`, decision: "Lancer une demande d'achat ou reporter les travaux qui en dépendent." });
    else if (stock <= x.seuilAlerte) out.push({ ...base, gravite: "orange", titre: `Stock critique : ${x.nom}`, detail: `${stock.toLocaleString("fr-FR")} ${x.unite}${stock > 1 && !/s$/.test(x.unite) ? "s" : ""} en stock pour un seuil de ${x.seuilAlerte}.`, decision: "Préparer le réapprovisionnement." });
    if (stock > 0 && x.peremption && jours(aujourdhui(), x.peremption) <= 30) out.push({ ...base, id: `per-${x.id}`, gravite: jours(aujourdhui(), x.peremption) < 0 ? "rouge" : "orange", titre: `${jours(aujourdhui(), x.peremption) < 0 ? "Produit périmé" : "Péremption proche"} : ${x.nom}`, detail: `Date de péremption : ${dateFr(x.peremption)}, ${stock.toLocaleString("fr-FR")} ${x.unite}${stock > 1 && !/s$/.test(x.unite) ? "s" : ""} en stock.`, decision: "Utiliser le stock en priorité ou l'écarter." });
  }
  if (d.entreprise.secteur === "AGRI" && ag) {
    const auj = aujourdhui();
    const nomO = (id: string) => ag.ouvriers.find((o) => o.id === id)?.nom ?? "un ouvrier";
    const nomP = (pid?: string, uid?: string) => { const p = d.projets.find((x) => x.id === pid); return `${p?.unites.find((u) => u.id === uid)?.nom ?? "—"} (${p?.nom ?? "—"})`; };
    // Accidents du travail : poste vacant, déclaration CNPS dans les trois jours ouvrables
    for (const x of (ag.accidents ?? []).filter((y) => !y.reprise || !y.cnps)) {
      const base = { projetId: "", lien: "#/app/main-oeuvre" };
      if (!x.reprise && !x.remplacant) out.push({ ...base, id: `acc-r-${x.id}`, gravite: "rouge", titre: `Poste vacant : ${nomO(x.ouvrierId)} accidenté le ${dateFr(x.date)}`, detail: `${CAUSES[x.cause]} sur ${nomP(x.projetId, x.uniteId)}, blessure ${x.gravite === "grave" ? "grave" : "légère"}. Son pointage est suspendu.`, decision: "Envoyer un autre journalier sur la parcelle pour ne pas bloquer les travaux." });
      if (!x.cnps) { const lim = limiteCnps(x.date); const retard = auj > lim; out.push({ ...base, id: `acc-c-${x.id}`, gravite: retard || jours(auj, lim) <= 1 ? "rouge" : "orange", titre: retard ? `Délai CNPS dépassé : accident de ${nomO(x.ouvrierId)}` : `Accident de ${nomO(x.ouvrierId)} à déclarer à la CNPS avant le ${dateFr(lim)}`, detail: `Accident du ${dateFr(x.date)} à ${x.heure}. La loi impose la déclaration dans les trois jours ouvrables.`, decision: "Imprimer la fiche CNPS, remplir le formulaire officiel en trois exemplaires et le déposer." }); }
    }
    // Intrants : sortis du magasin mais pas confirmés sur la parcelle, ou quantités non justifiées
    for (const m of sortiesIntrants(d)) {
      const art = ag.articles.find((x) => x.id === m.articleId);
      const u = (q: number) => `${q.toLocaleString("fr-FR")} ${art?.unite ?? ""}${q > 1 && art && !/s$/.test(art.unite) ? "s" : ""}`;
      const base = { projetId: m.projetId ?? "", lien: "#/app/magasin" };
      if (!m.application && jours(m.date, auj) >= 3) out.push({ ...base, id: `int-c-${m.id}`, gravite: "orange", titre: `Intrant non confirmé sur la parcelle : ${art?.nom}`, detail: `${u(m.quantite)} sortis le ${dateFr(m.date)} pour ${nomP(m.projetId, m.uniteId)}, sans confirmation du chef d'équipe.`, decision: "Faire confirmer la quantité appliquée et rapporter le reste au magasin." });
      const e = ecartIntrant(m);
      if (e > 0) out.push({ ...base, id: `int-e-${m.id}`, gravite: "rouge", titre: `Intrant non justifié : ${u(e)} de ${art?.nom}`, detail: `Sortis : ${u(m.quantite)} le ${dateFr(m.date)} pour ${nomP(m.projetId, m.uniteId)} ; appliqués : ${u(m.application!.quantite)} ; rapportés : ${u(m.application!.retour)}.`, decision: "Demander une explication écrite au chef d'équipe et au magasinier." });
      if (m.application && m.application.retour > 0 && !m.application.retourRecuLe && jours(m.application.le.slice(0, 10), auj) >= 2) out.push({ ...base, id: `int-r-${m.id}`, gravite: "orange", titre: `Retour au magasin non reçu : ${art?.nom}`, detail: `${u(m.application.retour)} annoncés en retour le ${dateFr(m.application.le.slice(0, 10))}, pas encore reçus par le magasinier.`, decision: "Faire rapporter le produit au magasin aujourd'hui." });
    }
    // Distribution : livraisons en retard, pertes en transport
    for (const l of (ag.livraisons ?? []).filter((x) => !x.annulation)) {
      const e = etatLivraison(l, auj); const client = ag.clients?.find((c) => c.id === l.clientId)?.nom ?? "client";
      if (!l.reception && e.retard > 0) out.push({ id: `liv-r-${l.id}`, projetId: "", lien: "#/app/distribution", gravite: e.retard >= 3 ? "rouge" : "orange", titre: `Livraison ${l.numero} en retard de ${e.retard} jour${e.retard > 1 ? "s" : ""} : ${client}`, detail: l.chargement ? `Chargée le ${dateFr(l.chargement.le)}, pas encore confirmée chez le client.` : "Pas encore chargée au magasin.", decision: "Appeler le transporteur ou le client, et prévenir le client du nouveau délai." });
      const pt = pertesTransport(l);
      if (l.reception && l.chargement && pt / l.chargement.quantite > 0.05 && jours(l.reception.le, auj) <= 30) out.push({ id: `liv-p-${l.id}`, projetId: "", lien: "#/app/distribution", gravite: "orange", titre: `Pertes en transport : ${Math.round((pt / l.chargement.quantite) * 100)} % sur ${l.numero}`, detail: `${pt.toLocaleString("fr-FR")} sur ${l.chargement.quantite.toLocaleString("fr-FR")} chargés n'ont pas été reçus par ${client}${l.reception.note ? ` (« ${l.reception.note} »)` : ""}.`, decision: "Revoir le conditionnement et le transporteur." });
    }
    // Magasin : inventaire physique à valider ou trop ancien
    const invs = ag.inventaires ?? [];
    invs.filter((x) => x.statut === "en_attente").forEach((x) => out.push({ id: `inv-a-${x.id}`, projetId: "", lien: "#/app/magasin", gravite: "orange", titre: `Inventaire du ${dateFr(x.date)} à valider`, detail: `${x.lignes.filter((y) => y.compte !== y.theorique).length} écart${x.lignes.filter((y) => y.compte !== y.theorique).length > 1 ? "s" : ""} entre le stock compté et le stock théorique.`, decision: "Faire valider l'inventaire par le contrôleur ou le chef d'exploitation." }));
    const dernierInv = invs.filter((x) => x.statut === "valide").map((x) => x.date).sort().pop();
    if (ag.articles.length && (!dernierInv || jours(dernierInv, auj) > 31)) out.push({ id: "inv-v", projetId: "", lien: "#/app/magasin", gravite: "orange", titre: dernierInv ? `Dernier inventaire du magasin il y a ${jours(dernierInv, auj)} jours` : "Aucun inventaire physique du magasin", detail: "Le stock théorique n'a pas été comparé au stock réellement compté depuis plus d'un mois.", decision: "Compter le magasin et saisir l'inventaire." });
    // Pointage : position hors de la parcelle (à vérifier avant validation)
    const hors = ag.pointages.filter((p) => p.horsParcelle && p.statut === "en_attente");
    if (hors.length) out.push({ id: "pt-hors", projetId: "", lien: "#/app/main-oeuvre", gravite: "orange", titre: `${hors.length} pointage${hors.length > 1 ? "s" : ""} fait${hors.length > 1 ? "s" : ""} hors de la parcelle`, detail: `Le téléphone du chef d'équipe était à plus de ${DISTANCE_MAX_M} m de la parcelle déclarée, avec une position GPS précise (marge d'erreur déduite).`, decision: "Vérifier la présence réelle (photo ou feuille d'émargement) avant de valider." });
    // Trésorerie : ce qui doit sortir sous 7 jours dépasse ce qui est en caisse et en banque
    const solde = soldeAu(d, auj);
    if (solde !== null) { const ap = aPayer7j(d, auj); if (solde - ap.total < 0) out.push({ id: "treso", projetId: "", lien: "#/app/tresorerie", gravite: "rouge", titre: "Rupture de trésorerie à prévoir sous 7 jours", detail: `En caisse et en banque : ${fcfa(solde)} ; à payer sous 7 jours : ${fcfa(ap.total)}.`, decision: "Accélérer l'encaissement des ventes ou reporter les dépenses non urgentes." }); }
  }
  return out.sort((a, b) => (a.gravite === b.gravite ? 0 : a.gravite === "rouge" ? -1 : 1));
}

export const NOMS_POSTES: Record<Poste, string> = { main_oeuvre: "Main-d'œuvre", materiaux: "Matériaux / intrants", materiel: "Matériel et carburant", sous_traitance: "Sous-traitance", transport: "Transport", frais_generaux: "Frais généraux" };

// ── formats ──
export const dec = (n: number, d = 2) => n.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
// Devise de l'entreprise connectée (choisie à la création du profil) : F CFA par défaut
let deviseCourante = "F CFA";
export const definirDevise = (d?: string) => { deviseCourante = d || "F CFA"; };
export const devise = () => deviseCourante;
export const fcfa = (n: number) => `${nf.format(Math.round(n)).replace(/ /g, " ")} ${deviseCourante.replace(/ /g, " ")}`;
/** Montant en millions ; sous 100 000 on garde deux décimales pour ne jamais afficher « -0 M » */
export const millions = (n: number) => {
  const a = Math.abs(n), d = a >= 1e5 ? 1 : 2, v = n / 1e6;
  return `${(Math.round(v * 10 ** d) === 0 ? 0 : v).toLocaleString("fr-FR", { maximumFractionDigits: d })} M`;
};
export const kg = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} t` : `${nf.format(Math.round(n))} kg`);
export const pct = (n: number, dec = 0) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: dec, minimumFractionDigits: dec })} %`;
export const dateFr = (s: string) => (s ? new Date(s + (s.length === 10 ? "T12:00:00" : "")).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—");
export const dateHeureFr = (s: string) => new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
