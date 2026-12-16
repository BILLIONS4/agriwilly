// Achats, fournisseurs et historique des dépenses : calculs de contrôle de gestion
// Une dépense = une histoire complète : quoi, combien, quel chantier, quel lot, qui a demandé, qui a validé, avec quelle preuve.
import type { Donnees, Achat, Depense, EtapeAchat, Fournisseur, Paiement, TypeFournisseur, Poste } from "./types";
import { reglesEffectives } from "./seuils";
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export const ETAPES: Record<EtapeAchat, [string, string]> = {
  demande: ["Demandé", "tag-attente"],
  valide: ["Validé", "tag-btp"],
  commande: ["Commandé", "tag-btp"],
  livre_partiel: ["Livré partiellement", "tag-attente"],
  livre: ["Livré", "tag-ok"],
  rejete: ["Rejeté", "tag-rejet"],
  annule: ["Annulé", "tag-rejet"],
};
export const MODES: Record<Paiement, string> = { especes: "Espèces", mobile_money: "Mobile money (OM / MoMo)", banque: "Virement", cheque: "Chèque" };
export const TYPES_FRS: Record<TypeFournisseur, string> = { materiaux: "Matériaux", materiel: "Matériel et location", transport: "Transport", sous_traitance: "Sous-traitance", intrants: "Intrants agricoles", services: "Services" };

/** Dépenses hors achats : chaque type a sa fiche, tout va dans le même historique */
export const NATURES: Record<string, { poste: Poste; libelle: string; groupe: string }> = {
  achat: { poste: "materiaux", libelle: "Achat de matériaux / intrants", groupe: "Achats" },
  salaire: { poste: "main_oeuvre", libelle: "Salaires journaliers", groupe: "Main-d'œuvre" },
  heures_sup: { poste: "main_oeuvre", libelle: "Heures supplémentaires", groupe: "Main-d'œuvre" },
  avance: { poste: "main_oeuvre", libelle: "Avance sur salaire", groupe: "Main-d'œuvre" },
  carburant: { poste: "transport", libelle: "Carburant", groupe: "Transport" },
  location_camion: { poste: "transport", libelle: "Location de camion", groupe: "Transport" },
  transport_mat: { poste: "transport", libelle: "Transport de matériaux", groupe: "Transport" },
  location_materiel: { poste: "materiel", libelle: "Location de matériel (bétonnière, échafaudage, grue…)", groupe: "Location de matériel" },
  eau_elec: { poste: "frais_generaux", libelle: "Eau et électricité du chantier", groupe: "Frais de chantier" },
  gardiennage: { poste: "frais_generaux", libelle: "Gardiennage", groupe: "Frais de chantier" },
  petit_materiel: { poste: "materiel", libelle: "Petit matériel", groupe: "Frais de chantier" },
  loyer: { poste: "frais_generaux", libelle: "Loyer du bureau", groupe: "Frais généraux" },
  communication: { poste: "frais_generaux", libelle: "Communication", groupe: "Frais généraux" },
  deplacement: { poste: "frais_generaux", libelle: "Déplacements de la direction", groupe: "Frais généraux" },
  sous_traitance: { poste: "sous_traitance", libelle: "Sous-traitance (paiement à l'avancement)", groupe: "Sous-traitance" },
  imprevu: { poste: "frais_generaux", libelle: "Dépense imprévue (panne, casse, vol)", groupe: "Dépenses imprévues" },
};

const R = (d: Donnees) => reglesEffectives(d);
export const jours = (a: string, b: string) => Math.round((new Date(b.slice(0, 10) + "T12:00").getTime() - new Date(a.slice(0, 10) + "T12:00").getTime()) / 86400000);
export const lundi = (iso: string) => { const x = new Date(iso.slice(0, 10) + "T12:00"); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
export const ajouterJ = (iso: string, n: number) => { const x = new Date(iso.slice(0, 10) + "T12:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
/** Clé de comparaison des produits : « Ciment CPJ 42,5 (sacs) » et « ciment cpj 42.5 » sont le même article */
export const cleProduit = (a: Pick<Achat, "articleId" | "designation">) => a.articleId ?? a.designation.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// ── Numérotation ──
export function prochainNumero(liste: { numero?: string }[], prefixe: string, annee = new Date().getFullYear()) {
  const re = new RegExp(`^${prefixe}-${annee}-(\\d+)$`);
  const max = liste.reduce((m, x) => { const r = x.numero?.match(re); return r ? Math.max(m, Number(r[1])) : m; }, 0);
  return `${prefixe}-${annee}-${String(max + 1).padStart(3, "0")}`;
}
/** Prochain numéro de dépense : après les numéros enregistrés et après les anciennes saisies numérotées par ordre */
export function prochainNumeroDepense(depenses: Depense[], annee = new Date().getFullYear()) {
  const anciennes = depenses.filter((x) => !x.numero && x.date.slice(0, 4) === String(annee)).length;
  const n = Number(prochainNumero(depenses, "DEP", annee).slice(-3));
  return `DEP-${annee}-${String(Math.max(n, anciennes + 1)).padStart(3, "0")}`;
}
/** Numéro d'une dépense : celui enregistré, sinon un numéro d'ordre stable (anciennes saisies) */
export function numeroDepense(d: Donnees, dep: Depense) {
  if (dep.numero) return dep.numero;
  const annee = dep.date.slice(0, 4);
  const memes = d.depenses.filter((x) => !x.numero && x.date.slice(0, 4) === annee).sort((a, b) => (a.creeLe < b.creeLe ? -1 : a.creeLe > b.creeLe ? 1 : a.id < b.id ? -1 : 1));
  return `DEP-${annee}-${String(memes.findIndex((x) => x.id === dep.id) + 1).padStart(3, "0")}`;
}

// ── Montants d'un achat ──
export const montantCommande = (a: Achat) => a.quantite * a.prixUnitaire;
export const recu = (a: Achat) => a.receptions.reduce((s, r) => s + r.quantite, 0);
export const ttc = (a: Achat) => (a.facture ? a.facture.montantHT + a.facture.tva : 0);
export const paye = (a: Achat) => a.reglements.reduce((s, r) => s + r.montant, 0);
export const resteAPayer = (a: Achat) => Math.max(0, ttc(a) - paye(a));
export const actif = (a: Achat) => a.etape !== "rejete" && a.etape !== "annule";
export const cloture = (a: Achat) => a.etape === "livre" && !!a.facture && resteAPayer(a) === 0;
/** Engagé : validé ou commandé, pas encore facturé → pèse déjà sur le budget */
export const engage = (a: Achat) => (actif(a) && a.etape !== "demande" && !a.facture ? montantCommande(a) : 0);

/** Où en est l'achat dans ses 7 étapes (1 à 7) */
export function etapeNum(a: Achat) {
  if (cloture(a)) return 7;
  if (a.facture && paye(a) > 0) return 6;
  if (a.facture) return 5;
  if (a.receptions.length) return 4;
  if (a.etape === "commande") return 3;
  if (a.etape === "valide") return 2;
  return 1;
}
export function etatPaiement(a: Achat): [string, string] {
  if (!a.facture) return ["Non facturé", "tag-attente"];
  const p = paye(a), t = ttc(a);
  return p >= t ? ["Payé", "tag-ok"] : p > 0 ? ["Payé partiellement", "tag-attente"] : ["À payer", "tag-rejet"];
}
export function libelleEtape(a: Achat): [string, string] {
  if (!actif(a)) return ETAPES[a.etape];
  if (cloture(a)) return ["Clôturé", "tag-ok"];
  if (a.facture) return etatPaiement(a);
  return ETAPES[a.etape];
}

/** Rapprochement 3 voies : commande = réception = facture */
export function rapprochement(a: Achat, fact?: { montantHT: number; numero?: string }, d?: Donnees): string[] {
  const out: string[] = [];
  const f = fact ?? a.facture;
  const r = recu(a);
  if (r !== a.quantite) out.push(`Réception (${fmt(r)} ${a.uniteMesure}) différente de la commande (${fmt(a.quantite)} ${a.uniteMesure}).`);
  if (f) {
    const attendu = r * a.prixUnitaire;
    if (Math.abs(f.montantHT - attendu) > Math.max(1, attendu * 0.005)) out.push(`Facture HT (${fmt(f.montantHT)}) différente de la quantité reçue × prix commandé (${fmt(attendu)}).`);
    if (d && f.numero) {
      const dbl = doublonFacture(d, a.fournisseurId, f.numero, a.id);
      if (dbl) out.push(`La facture n° ${f.numero} a déjà été enregistrée (${dbl}).`);
    }
  }
  return out;
}
export function doublonFacture(d: Donnees, fournisseurId: string | undefined, numero: string, sauf?: string): string | null {
  const n = numero.trim().toLowerCase();
  if (!n) return null;
  const a = (d.achats ?? []).find((x) => x.id !== sauf && x.facture && x.facture.numero.trim().toLowerCase() === n && (!fournisseurId || x.fournisseurId === fournisseurId));
  if (a) return `achat ${a.numero}`;
  const nomF = (d.fournisseurs ?? []).find((f) => f.id === fournisseurId)?.nom.toLowerCase();
  const dep = d.depenses.find((x) => x.achatId !== sauf && x.numeroFacture && x.numeroFacture.trim().toLowerCase() === n && (!nomF || x.fournisseur.toLowerCase() === nomF));
  return dep ? `dépense ${numeroDepense(d, dep)}` : null;
}
const fmt = (n: number) => n.toLocaleString("fr-FR");

// ── Prix ──
/** Prix moyen pondéré d'un produit sur tous les achats validés (hors l'achat comparé) */
export function prixMoyen(d: Donnees, cle: string, sauf?: string) {
  const l = (d.achats ?? []).filter((a) => actif(a) && a.etape !== "demande" && a.id !== sauf && cleProduit(a) === cle);
  const q = l.reduce((s, a) => s + a.quantite, 0);
  return q ? { prix: l.reduce((s, a) => s + a.quantite * a.prixUnitaire, 0) / q, n: l.length } : null;
}
/** Écart de prix en % au-dessus de la moyenne (null si pas assez de points de comparaison) */
export function ecartPrix(d: Donnees, a: Pick<Achat, "articleId" | "designation" | "prixUnitaire"> & { id?: string }) {
  const m = prixMoyen(d, cleProduit(a), a.id);
  return m && m.n >= 2 ? ((a.prixUnitaire - m.prix) / m.prix) * 100 : null;
}

// ── Stock ──
export function stockArticle(d: Donnees, articleId?: string) {
  if (!articleId) return null;
  return (d.agri?.mouvements ?? []).filter((m) => m.articleId === articleId).reduce((s, m) => s + (m.sens === "entree" ? m.quantite : -m.quantite), 0);
}

// ── Fournisseurs ──
export interface PerfFournisseur {
  f: Fournisseur; achats: Achat[]; achete: number; paye: number; reste: number;
  retardMoyen: number | null; livraisons: number; nonConformes: number; tauxConformite: number | null;
  note: number | null; indicePrix: number | null; // 100 = prix moyen du marché
  prixParProduit: { cle: string; designation: string; unite: string; prix: number; moyenne: number }[];
}
export function perfFournisseur(d: Donnees, f: Fournisseur): PerfFournisseur {
  const achats = (d.achats ?? []).filter((a) => a.fournisseurId === f.id && actif(a));
  const deps = d.depenses.filter((x) => !x.achatId && x.statut === "validee" && x.fournisseur.trim().toLowerCase() === f.nom.trim().toLowerCase());
  const achete = achats.reduce((s, a) => s + (a.facture ? ttc(a) : a.etape === "demande" ? 0 : montantCommande(a)), 0) + deps.reduce((s, x) => s + x.montant, 0);
  const payeT = achats.reduce((s, a) => s + paye(a), 0) + deps.reduce((s, x) => s + (x.regle ?? x.montant), 0);
  const reste = achats.reduce((s, a) => s + resteAPayer(a), 0) + deps.reduce((s, x) => s + Math.max(0, x.montant - (x.regle ?? x.montant)), 0);
  const recs = achats.flatMap((a) => a.receptions.map((r) => ({ a, r })));
  const retards = achats.filter((a) => a.receptions.length).map((a) => jours(a.livraisonSouhaitee, a.receptions[0].date));
  const nonConformes = recs.filter(({ r }) => !r.conforme).length + achats.filter((a) => a.etape === "livre" && recu(a) < a.quantite).length;
  const notes = f.notes.map((n) => n.etoiles);
  const produits = new Map<string, { designation: string; unite: string; q: number; v: number }>();
  for (const a of achats.filter((x) => x.etape !== "demande")) {
    const k = cleProduit(a); const p = produits.get(k) ?? { designation: a.designation, unite: a.uniteMesure, q: 0, v: 0 };
    p.q += a.quantite; p.v += a.quantite * a.prixUnitaire; produits.set(k, p);
  }
  const prixParProduit = [...produits].map(([cle, p]) => ({ cle, designation: p.designation, unite: p.unite, prix: p.v / p.q, moyenne: prixMoyen(d, cle)?.prix ?? p.v / p.q }));
  const ind = prixParProduit.filter((p) => p.moyenne > 0);
  return {
    f, achats, achete, paye: payeT, reste,
    retardMoyen: retards.length ? retards.reduce((s, x) => s + x, 0) / retards.length : null,
    livraisons: recs.length, nonConformes,
    tauxConformite: recs.length ? ((recs.length - Math.min(recs.length, nonConformes)) / recs.length) * 100 : null,
    note: notes.length ? notes.reduce((s, x) => s + x, 0) / notes.length : null,
    indicePrix: ind.length ? (ind.reduce((s, p) => s + p.prix / p.moyenne, 0) / ind.length) * 100 : null,
    prixParProduit,
  };
}

// ── Dépenses : statut lisible, preuve ──
/** Montant réglé d'une dépense ; pour une paie, les avances retenues comptent comme déjà versées */
export const regleDe = (x: Depense) => (x.regle === undefined ? x.montant : x.regle + (x.avanceDeduite ?? 0));
export function statutDepense(x: Depense): [string, string] {
  if (x.statut === "rejetee") return ["Rejeté", "tag-rejet"];
  if (x.statut === "annulee") return ["Annulé", "tag-rejet"];
  if (x.statut === "en_attente") return ["Demandé", "tag-attente"];
  const r = regleDe(x);
  return r >= x.montant ? ["Payé", "tag-ok"] : r > 0 ? ["Payé partiellement", "tag-attente"] : ["Validé", "tag-btp"];
}
export const sansPreuve = (x: Depense) => !x.photo && x.statut !== "rejetee" && x.statut !== "annulee";

// ── Alertes de contrôle et anti-fraude ──
export interface AlerteAchat { projetId: string; gravite: "rouge" | "orange"; titre: string; detail: string; decision: string }
export function alertesAchats(d: Donnees): AlerteAchat[] {
  const r = R(d); const out: AlerteAchat[] = [];
  const achats = (d.achats ?? []).filter(actif);
  const nomF = (id?: string) => (d.fournisseurs ?? []).find((f) => f.id === id)?.nom ?? "fournisseur";
  // Doublons de factures
  const vues = new Map<string, Achat>();
  for (const a of achats.filter((x) => x.facture)) {
    const k = `${a.fournisseurId}|${a.facture!.numero.trim().toLowerCase()}`;
    const avant = vues.get(k);
    if (avant) out.push({ projetId: a.projetId, gravite: "rouge", titre: `Facture n° ${a.facture!.numero} enregistrée deux fois`, detail: `Achats ${avant.numero} et ${a.numero} chez ${nomF(a.fournisseurId)}.`, decision: "Bloquer le paiement et vérifier l'original de la facture." });
    else vues.set(k, a);
  }
  for (const a of achats) {
    // Prix anormal
    if (a.etape !== "demande") {
      const e = ecartPrix(d, a);
      if (e !== null && e > r.prixAnormalPct) out.push({ projetId: a.projetId, gravite: e > r.prixAnormalPct * 2 ? "rouge" : "orange", titre: `Prix anormal : ${a.designation}`, detail: `${fmt(Math.round(a.prixUnitaire))} par ${a.uniteMesure} chez ${nomF(a.fournisseurId)}, soit ${Math.round(e)} % au-dessus du prix moyen (${a.numero}).`, decision: "Demander une justification ou renégocier avec le fournisseur." });
    }
    // Réception incomplète
    if (a.etape === "livre_partiel" || (a.etape === "livre" && recu(a) < a.quantite * (1 - r.ecartReceptionPct / 100))) {
      out.push({ projetId: a.projetId, gravite: "orange", titre: `Réception incomplète : ${a.designation}`, detail: `Commandé ${fmt(a.quantite)} ${a.uniteMesure}, reçu ${fmt(recu(a))} ${a.uniteMesure} (${a.bc ?? a.numero}).`, decision: "Réclamer le reliquat ou faire corriger la facture." });
    }
    // Écarts du rapprochement 3 voies
    if (a.facture && a.facture.ecarts.length && resteAPayer(a) > 0) out.push({ projetId: a.projetId, gravite: "rouge", titre: `Rapprochement en écart : ${a.numero}`, detail: a.facture.ecarts.join(" "), decision: "Ne pas payer avant d'avoir réglé l'écart avec le fournisseur." });
  }
  // Achats urgents répétitifs (semaine en cours)
  const semaine = lundi(aujourdhui());
  for (const pid of new Set(achats.map((a) => a.projetId))) {
    const n = achats.filter((a) => a.projetId === pid && a.urgent && a.demandeLe.slice(0, 10) >= semaine).length;
    if (n >= r.urgentsSemaine) out.push({ projetId: pid, gravite: "orange", titre: `${n} achats urgents cette semaine`, detail: `${n}e achat urgent sur ce ${d.entreprise.secteur === "AGRI" ? "site" : "chantier"} depuis lundi : signe d'une mauvaise planification.`, decision: "Planifier les besoins de la semaine suivante avec le chef de chantier." });
  }
  // Dépenses sans preuve
  const vieilles = d.depenses.filter((x) => sansPreuve(x) && jours(x.creeLe, aujourdhui()) >= r.sansPreuveJours);
  for (const pid of new Set(vieilles.map((x) => x.projetId))) {
    const l = vieilles.filter((x) => x.projetId === pid);
    const t = l.reduce((s, x) => s + x.montant, 0);
    out.push({ projetId: pid, gravite: t >= 500_000 ? "rouge" : "orange", titre: `${l.length} dépense${l.length > 1 ? "s" : ""} sans justificatif`, detail: `${fmt(t)} non justifiés depuis plus de ${r.sansPreuveJours} jours.`, decision: "Exiger la facture ou le reçu, sinon rejeter la dépense." });
  }
  // Fournisseurs avec trop d'impayés
  for (const f of d.fournisseurs ?? []) {
    const p = perfFournisseur(d, f);
    if (p.reste >= r.fournisseurImpaye) {
      const dernier = [...p.achats].sort((a, b) => (a.demandeLe < b.demandeLe ? 1 : -1))[0];
      out.push({ projetId: dernier?.projetId ?? "", gravite: "orange", titre: `${f.nom} : ${fmt(p.reste)} impayés`, detail: `Reste à payer au-delà du seuil de ${fmt(r.fournisseurImpaye)}.`, decision: "Planifier un règlement avant toute nouvelle commande." });
    }
  }
  return out;
}

/** Demande d'achat : contrôle du stock et du budget avant envoi */
export function controleDemande(d: Donnees, x: { projetId: string; uniteId: string; poste: Poste; articleId?: string; quantite: number; prixUnitaire: number; id?: string }) {
  const stock = stockArticle(d, x.articleId);
  const p = d.projets.find((q) => q.id === x.projetId);
  const budget = p?.budget.filter((l) => l.uniteId === x.uniteId && l.poste === x.poste).reduce((s, l) => s + l.montant, 0) ?? 0;
  const deps = d.depenses.filter((q) => q.projetId === x.projetId && q.uniteId === x.uniteId && q.poste === x.poste && q.statut !== "rejetee" && q.statut !== "annulee");
  const depense = deps.filter((q) => q.statut === "validee").reduce((s, q) => s + q.montant, 0);
  const attente = deps.filter((q) => q.statut === "en_attente").reduce((s, q) => s + q.montant, 0);
  const eng = (d.achats ?? []).filter((a) => a.id !== x.id && a.projetId === x.projetId && a.uniteId === x.uniteId && a.poste === x.poste).reduce((s, a) => s + engage(a), 0);
  const reste = budget - depense - attente - eng;
  const montant = x.quantite * x.prixUnitaire;
  return { stock, budget, depense, attente, engage: eng, reste, montant, depassement: budget > 0 ? Math.max(0, montant - reste) : 0 };
}

/** Fiche d'un achat : nom des personnes et du fournisseur */
export const nomFournisseur = (d: Donnees, id?: string) => (d.fournisseurs ?? []).find((f) => f.id === id)?.nom ?? "—";
