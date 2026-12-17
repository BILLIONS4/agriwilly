// Adapter Chronos à chaque entreprise sans toucher au socle commun :
// modules activés, paramétrage (règles, droits par rôle), champs et règles sur mesure,
// intégration avec les autres logiciels, gestion de plusieurs entreprises.
import type { Donnees, Depense, Poste, Role, Secteur } from "./types";

export type IdModule = "prospection" | "achats" | "magasin" | "mainOeuvre" | "cahier" | "foncier" | "analytique" | "pilotage" | "tresorerie" | "distribution" | "rapports" | "rapportJour";
export interface ModuleInfo { id: IdModule; nom: string; description: string; secteurs: Secteur[] }

/** Briques que l'on peut activer ou retirer ; le socle (projets, budget, saisie, validations, journal) reste toujours actif */
export const MODULES: ModuleInfo[] = [
  { id: "prospection", nom: "Prospection commerciale", description: "Prospects, contacts, relances, qualifications et conversions ; carte de pénétration et résultats par commercial.", secteurs: ["BTP", "AGRI"] },
  { id: "achats", nom: "Achats et fournisseurs", description: "Demandes d'achat, bons de commande, réception, factures et règlements fournisseurs.", secteurs: ["BTP", "AGRI"] },
  { id: "magasin", nom: "Magasin et stocks", description: "Entrées et sorties, inventaires, alertes de rupture et de péremption.", secteurs: ["BTP", "AGRI"] },
  { id: "rapportJour", nom: "Rapports à envoyer", description: "Rapport du jour et de la semaine par WhatsApp ou e-mail, selon le rôle de chacun.", secteurs: ["BTP", "AGRI"] },
  { id: "mainOeuvre", nom: "Main-d'œuvre et paie", description: "Pointage des journaliers, prestataires, avances et paie calculée.", secteurs: ["AGRI"] },
  { id: "cahier", nom: "Cahier de culture et santé", description: "Observations, traitements, foyers de maladie et blocage des parcelles.", secteurs: ["AGRI"] },
  { id: "foncier", nom: "Plan de l'exploitation", description: "Parcelles sur la carte, surfaces et statut foncier.", secteurs: ["AGRI"] },
  { id: "distribution", nom: "Ventes et distribution", description: "Clients, bons de livraison, pertes en transport et encaissements.", secteurs: ["AGRI"] },
  { id: "tresorerie", nom: "Trésorerie", description: "Solde caisse et banque, entrées et sorties du jour, prévisions.", secteurs: ["AGRI"] },
  { id: "analytique", nom: "Comptabilité analytique", description: "Charges indirectes réparties, coût de revient au kilo par parcelle.", secteurs: ["AGRI"] },
  { id: "pilotage", nom: "Centre de pilotage", description: "Vue de direction consolidée de toutes les campagnes.", secteurs: ["AGRI"] },
  { id: "rapports", nom: "Rapports externes", description: "Rapports pour la banque, la coopérative ou un bailleur.", secteurs: ["AGRI"] },
];
export const modulesDu = (s: Secteur) => MODULES.filter((m) => m.secteurs.includes(s));

/** Profils d'activation : un point de départ selon la taille et le métier, ajustable ensuite */
export const PRESETS: Record<Secteur, { id: string; nom: string; texte: string; modules: IdModule[] }[]> = {
  BTP: [
    { id: "essentiel", nom: "Petite entreprise", texte: "Budget, dépenses et avancement des chantiers. Les achats passent par la caisse du chantier.", modules: ["rapportJour"] },
    { id: "structure", nom: "Entreprise structurée", texte: "Circuit d'achat complet, magasin de chantier et prospection des clients.", modules: ["achats", "magasin", "rapportJour", "prospection"] },
  ],
  AGRI: [
    { id: "essentiel", nom: "Petite exploitation", texte: "Campagnes, dépenses, stades et récoltes, avec le cahier de culture.", modules: ["cahier", "mainOeuvre", "rapportJour"] },
    { id: "ventes", nom: "Exploitation qui vend", texte: "Ajoute le magasin, les ventes et la trésorerie.", modules: ["cahier", "mainOeuvre", "magasin", "distribution", "tresorerie", "rapportJour", "achats", "prospection"] },
    { id: "complet", nom: "Agro-industrie", texte: "Toutes les briques : foncier, analytique, centre de pilotage, rapports externes.", modules: MODULES.filter((m) => m.secteurs.includes("AGRI")).map((m) => m.id) },
  ],
};

/** Vues sensibles réglables par rôle (le DG garde toujours tout) */
export type Droit = "voirMarge" | "voirFinances" | "voirVentes" | "voirJournal" | "valider";
export const DROITS: { id: Droit; nom: string; aide: string }[] = [
  { id: "voirMarge", nom: "Marges et rentabilité", aide: "Marge à terminaison, tableau de direction, alertes financières" },
  { id: "voirFinances", nom: "Montants des dépenses", aide: "Registre et analyses des dépenses" },
  { id: "voirVentes", nom: "Ventes et décomptes", aide: "Chiffre d'affaires, encaissements, créances" },
  { id: "voirJournal", nom: "Journal d'audit", aide: "Qui a fait quoi, et quand" },
  { id: "valider", nom: "Valider les saisies", aide: "Dépenses et avancements des autres" },
];

export type FaitSurMesure = "depense" | "avancement" | "recette";
export const FAITS_SUR_MESURE: Record<FaitSurMesure, string> = { depense: "Dépenses", avancement: "Avancement / stades", recette: "Ventes et décomptes" };
export interface ChampSurMesure { id: string; fait: FaitSurMesure; libelle: string; type: "texte" | "nombre" | "date" | "liste"; options?: string[]; obligatoire?: boolean; actif: boolean }

export type ActionRegle = "validationDG" | "factureObligatoire" | "alerte";
export const ACTIONS_REGLE: Record<ActionRegle, string> = {
  validationDG: "exiger la validation du DG",
  factureObligatoire: "exiger le n° de facture à la saisie",
  alerte: "lever une alerte à la direction",
};
export interface RegleMetier { id: string; nom: string; poste: Poste | "tous"; montantMin: number; action: ActionRegle; actif: boolean }

export type Domaine = "comptabilite" | "paie" | "ventes" | "stocks" | "bi";
export const DOMAINES: { id: Domaine; nom: string; module?: IdModule; exemple: string }[] = [
  { id: "comptabilite", nom: "Comptabilité générale", exemple: "Sage, Odoo, Tompro, Excel du cabinet" },
  { id: "paie", nom: "Paie et personnel", module: "mainOeuvre", exemple: "logiciel de paie, CNPS en ligne" },
  { id: "ventes", nom: "Caisse et ventes", module: "distribution", exemple: "caisse, e-commerce, CRM" },
  { id: "stocks", nom: "Gestion de stock avancée", module: "magasin", exemple: "WMS, logiciel d'entrepôt" },
  { id: "bi", nom: "Analyse et tableaux de bord", exemple: "Power BI, Looker Studio, Excel" },
];
export interface Integration { mode: "chronos" | "externe"; logiciel?: string }

export interface Groupe { mode: "dedie" | "groupe"; nom?: string; filiales?: string[] }

export interface Adaptation {
  modules?: Partial<Record<IdModule, boolean>>;
  tva?: number; // taux de TVA, en %
  tvaRecuperable?: boolean; // les montants saisis sont TTC et la TVA est récupérable
  debutExercice?: number; // mois de début de l'exercice (1 = janvier)
  droits?: Partial<Record<Role, Partial<Record<Droit, boolean>>>>;
  champs?: ChampSurMesure[];
  reglesMetier?: RegleMetier[];
  integrations?: Partial<Record<Domaine, Integration>>;
  comptes?: Partial<Record<Poste, string>>; // poste → compte de charge (export comptable)
  groupe?: Groupe;
}

export const COMPTES_DEFAUT: Record<Poste, string> = {
  main_oeuvre: "6611", materiaux: "6021", materiel: "6052", sous_traitance: "6370", transport: "6181", frais_generaux: "6380",
};
export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export const adaptationDe = (d: Donnees | null | undefined): Adaptation => d?.entreprise.adaptation ?? {};
export const moduleActif = (a: Adaptation | undefined, id: IdModule) => a?.modules?.[id] !== false;
export const champsActifs = (d: Donnees, fait: FaitSurMesure) => (adaptationDe(d).champs ?? []).filter((c) => c.actif && c.fait === fait);

/** Une règle métier s'applique-t-elle à cette dépense ? */
export const regleCorrespond = (r: RegleMetier, dep: Pick<Depense, "poste" | "montant">) => r.actif && (r.poste === "tous" || r.poste === dep.poste) && dep.montant >= r.montantMin;
export const reglesPour = (d: Donnees, dep: Pick<Depense, "poste" | "montant">, action: ActionRegle) => (adaptationDe(d).reglesMetier ?? []).filter((r) => r.action === action && regleCorrespond(r, dep));

/** Valeurs des champs sur mesure, prêtes pour un export (colonne = libellé du champ) */
export const extrasPourExport = (d: Donnees, fait: FaitSurMesure, extra?: Record<string, string>) =>
  Object.fromEntries((adaptationDe(d).champs ?? []).filter((c) => c.fait === fait).map((c) => [c.libelle, extra?.[c.id] ?? ""]));

/** Le piège à éviter : trop de spécifique rend l'outil rigide et coûteux à faire évoluer */
export function niveauPersonnalisation(d: Donnees) {
  const a = adaptationDe(d);
  const s = d.entreprise.secteur;
  const retires = modulesDu(s).filter((m) => !moduleActif(a, m.id)).length;
  const champs = (a.champs ?? []).filter((c) => c.actif).length;
  const regles = (a.reglesMetier ?? []).filter((r) => r.actif).length;
  const droits = Object.values(a.droits ?? {}).reduce((n, x) => n + Object.keys(x ?? {}).length, 0);
  const externes = Object.values(a.integrations ?? {}).filter((x) => x?.mode === "externe").length;
  const points = champs * 1.5 + regles * 1.5 + droits + externes * 0.5 + retires * 0.25;
  const niveau = points < 6 ? "standard" : points < 12 ? "maitrise" : "excessif";
  return { points, niveau, champs, regles, droits, externes, retires } as const;
}
