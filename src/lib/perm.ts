import type { Role, Utilisateur, Projet, Secteur } from "./types";
import { moduleActif, type Adaptation, type Droit, type IdModule } from "./adaptation";

// Libellés des rôles : identiques en BTP, adaptés au vocabulaire agricole en Agriculture
const ROLES_BTP: Record<Role, string> = {
  dg: "Directeur général",
  controleur: "Contrôleur de gestion",
  comptable: "Comptable / RAF",
  chef_exploitation: "Conducteur de travaux",
  chef_terrain: "Chef de chantier",
  magasinier: "Magasinier",
  conseiller: "Bureau de contrôle (externe)",
  auditeur: "Auditeur (lecture seule)",
  commercial: "Commercial",
};
const ROLES_AGRI: Record<Role, string> = {
  dg: "Exploitant agricole",
  controleur: "Contrôleur de gestion",
  comptable: "Comptable / RAF",
  chef_exploitation: "Chef d'exploitation / agronome",
  chef_terrain: "Chef d'équipe",
  magasinier: "Magasinier agricole",
  conseiller: "Vétérinaire / conseiller externe",
  auditeur: "Auditeur (lecture seule)",
  commercial: "Commercial",
};
// Ce que chaque rôle fait, affiché lors de la création d'un accès
export const MISSIONS_AGRI: Record<Role, string> = {
  dg: "Décide et finance la campagne, valide les gros achats et les ventes. Voit tout, ne saisit rien.",
  controleur: "Construit les budgets par parcelle, analyse le coût au kilo et la rentabilité. Voit tout en détail.",
  comptable: "Enregistre les factures, les ventes et paie les journaliers. Voit l'argent, pas l'état technique des cultures.",
  chef_exploitation: "Planifie les travaux, valide les demandes d'intrants et le travail des équipes. Voit toutes les parcelles.",
  chef_terrain: "Pointe les journaliers, tient le cahier de culture, déclare l'avancement et la récolte. Voit ses parcelles uniquement.",
  magasinier: "Entrées et sorties d'intrants et de récolte, inventaires, alertes de péremption et de rupture.",
  conseiller: "Enregistre ses visites, traitements et recommandations sur les parcelles qu'il suit.",
  auditeur: "Consulte tout, ne modifie rien.",
  commercial: "Identifie les acheteurs, les contacte, les relance et convertit les ventes. Voit ses prospects uniquement.",
};

export const MISSIONS_BTP: Record<Role, string> = {
  dg: "Valide les gros achats et les dépassements de budget, suit la rentabilité des chantiers.",
  controleur: "Construit les budgets, valide les demandes d'achat, contrôle les prix, les écarts et les factures.",
  comptable: "Émet les bons de commande, enregistre les factures fournisseurs et les paiements.",
  chef_exploitation: "Conduit les travaux de plusieurs chantiers, valide les demandes d'achat et réceptionne.",
  chef_terrain: "Demande les achats, saisit les dépenses et l'avancement, réceptionne les livraisons sur son chantier.",
  magasinier: "Réceptionne les livraisons, tient le stock du chantier (entrées et sorties).",
  conseiller: "Visite et observe les chantiers qu'il suit.",
  auditeur: "Consulte tout, ne modifie rien.",
  commercial: "Identifie les clients potentiels, les contacte, les relance et décroche les marchés. Voit ses prospects uniquement.",
};
export const missions = (s: Secteur) => (s === "AGRI" ? MISSIONS_AGRI : MISSIONS_BTP);

// Rôles proposés à la création d'un accès, selon le secteur du profil
export const rolesDuSecteur = (s: Secteur): Role[] => (s === "AGRI" ? ["dg", "controleur", "comptable", "chef_exploitation", "chef_terrain", "magasinier", "commercial", "conseiller", "auditeur"] : ["dg", "controleur", "comptable", "chef_exploitation", "chef_terrain", "magasinier", "commercial", "auditeur"]);

// Contexte du profil connecté (secteur, réglages de confidentialité), fixé par le store
let ctx: { secteur: Secteur; margeMasquee: boolean; adaptation?: Adaptation } = { secteur: "BTP", margeMasquee: false };
export const definirContexte = (secteur: Secteur, margeMasquee = false, adaptation?: Adaptation) => { ctx = { secteur, margeMasquee, adaptation }; };
/** Module activé par l'entreprise (tout module est actif tant qu'il n'a pas été retiré) */
const mod = (id: IdModule) => moduleActif(ctx.adaptation, id);
/** Droit réglé par rôle dans « Adapter à mon entreprise » ; le DG garde toujours tous ses droits */
const droit = (r: Role, id: Droit, defaut: boolean) => (r === "dg" ? defaut : ctx.adaptation?.droits?.[r]?.[id] ?? defaut);
const agri = () => ctx.secteur === "AGRI";
const parmi = (r: Role, ...l: Role[]) => l.includes(r);

export const nomRole = (r: Role, s: Secteur = ctx.secteur) => (s === "AGRI" ? ROLES_AGRI : ROLES_BTP)[r] ?? r;
/** Compatibilité : libellé du rôle dans le secteur courant */
export const ROLES = new Proxy({} as Record<Role, string>, { get: (_, r: string) => nomRole(r as Role), ownKeys: () => rolesDuSecteur(ctx.secteur), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });

export const peut = {
  /** Marge, tableau de direction, alertes financières */
  voirMarge: (r: Role) => droit(r, "voirMarge", parmi(r, "dg", "controleur", "auditeur") || (r === "chef_exploitation" && !ctx.margeMasquee)),
  voirTableauDG: (r: Role) => peut.voirMarge(r),
  /** Saisie terrain : l'exploitant agricole ne saisit rien */
  saisir: (r: Role) => parmi(r, "chef_terrain", "controleur", "chef_exploitation", "comptable") || (r === "dg" && !agri()),
  valider: (r: Role) => droit(r, "valider", parmi(r, "controleur", "dg", "chef_exploitation")),
  gererProjets: (r: Role) => parmi(r, "controleur", "dg"),
  gererUtilisateurs: (r: Role) => r === "dg",
  voirJournal: (r: Role) => droit(r, "voirJournal", parmi(r, "dg", "controleur", "auditeur", "comptable")),
  facturer: (r: Role) => parmi(r, "controleur", "dg", "comptable"),
  /** Faits financiers (dépenses, ventes) et faits techniques (avancement, récoltes) */
  voirFinances: (r: Role) => droit(r, "voirFinances", parmi(r, "dg", "controleur", "auditeur", "comptable", "chef_exploitation", "chef_terrain")),
  voirVentes: (r: Role) => droit(r, "voirVentes", parmi(r, "dg", "controleur", "auditeur", "comptable")),
  voirTechnique: (r: Role) => !parmi(r, "comptable", "magasinier", "commercial"),
  voirAnalyses: (r: Role) => parmi(r, "dg", "controleur", "auditeur", "comptable", "chef_exploitation"),
  // Modules agricoles
  mainOeuvre: (r: Role) => mod("mainOeuvre") && parmi(r, "chef_terrain", "chef_exploitation", "controleur", "comptable", "dg", "auditeur"),
  pointer: (r: Role) => mod("mainOeuvre") && parmi(r, "chef_terrain", "chef_exploitation"),
  validerTravail: (r: Role) => mod("mainOeuvre") && parmi(r, "chef_exploitation", "controleur"),
  payer: (r: Role) => parmi(r, "comptable", "controleur"),
  magasin: (r: Role) => mod("magasin") && (parmi(r, "magasinier", "chef_exploitation", "controleur", "dg", "auditeur") || (!agri() && r === "chef_terrain")),
  mouvementStock: (r: Role) => mod("magasin") && parmi(r, "magasinier", "chef_exploitation"),
  cahier: (r: Role) => mod("cahier") && !parmi(r, "comptable", "magasinier", "commercial"),
  ecrireCahier: (r: Role) => mod("cahier") && parmi(r, "chef_terrain", "chef_exploitation", "conseiller", "controleur"),
  rapports: (r: Role) => mod("rapports") && parmi(r, "dg", "controleur", "comptable", "auditeur"),
  masquerMarge: (r: Role) => r === "dg",
  /** Rapport du jour envoyé par WhatsApp ou e-mail */
  rapportJour: (r: Role) => mod("rapportJour") && parmi(r, "dg", "controleur", "chef_exploitation"),
  // Achats et fournisseurs (cycle en 7 étapes, séparation des tâches)
  achats: (r: Role) => mod("achats") && r !== "conseiller" && r !== "commercial",
  demanderAchat: (r: Role) => mod("achats") && (parmi(r, "chef_terrain", "chef_exploitation", "magasinier", "controleur") || (r === "dg" && !agri())),
  validerAchat: (r: Role) => parmi(r, "dg", "controleur", "chef_exploitation"),
  commander: (r: Role) => parmi(r, "comptable", "controleur", "dg"),
  receptionner: (r: Role) => parmi(r, "magasinier", "chef_terrain", "chef_exploitation"),
  facturerFournisseur: (r: Role) => parmi(r, "comptable", "controleur"),
  payerFournisseur: (r: Role) => parmi(r, "comptable", "controleur"),
  gererFournisseurs: (r: Role) => parmi(r, "dg", "controleur", "comptable", "chef_exploitation"),
  noterFournisseur: (r: Role) => parmi(r, "chef_terrain", "chef_exploitation", "magasinier", "controleur"),
  historique: (r: Role) => r !== "conseiller" && r !== "magasinier" && r !== "commercial",
  // Cahier des charges Agriculture : foncier, équipes, analytique, centre de pilotage
  voirFoncier: (_r: Role) => agri() && mod("foncier"),
  gererFoncier: (r: Role) => agri() && mod("foncier") && parmi(r, "dg", "controleur", "chef_exploitation"),
  gererEquipes: (r: Role) => agri() && parmi(r, "dg", "controleur", "chef_exploitation"),
  analytique: (r: Role) => agri() && mod("analytique") && parmi(r, "dg", "controleur", "comptable", "chef_exploitation", "auditeur"),
  gererChargesIndirectes: (r: Role) => agri() && mod("analytique") && parmi(r, "dg", "controleur", "comptable"),
  centrePilotage: (r: Role) => agri() && mod("pilotage") && peut.voirTableauDG(r),
  // Contrôle terrain : avances, accidents du travail, intrants confirmés sur la parcelle, trésorerie du jour
  verserAvance: (r: Role) => agri() && mod("mainOeuvre") && parmi(r, "comptable", "controleur"),
  declarerAccident: (r: Role) => agri() && parmi(r, "chef_terrain", "chef_exploitation", "dg"),
  gererAccident: (r: Role) => agri() && parmi(r, "dg", "chef_exploitation"),
  declarerCnps: (r: Role) => agri() && parmi(r, "dg", "controleur", "comptable"),
  confirmerIntrant: (r: Role) => agri() && parmi(r, "chef_terrain", "chef_exploitation"),
  tresorerie: (r: Role) => agri() && mod("tresorerie") && (peut.voirMarge(r) || r === "comptable"),
  soldeTresorerie: (r: Role) => agri() && mod("tresorerie") && parmi(r, "dg", "comptable"),
  // Ventes et distribution, inventaire physique
  distribution: (r: Role) => agri() && mod("distribution") && parmi(r, "dg", "controleur", "comptable", "chef_exploitation", "magasinier", "auditeur"),
  creerLivraison: (r: Role) => agri() && mod("distribution") && parmi(r, "dg", "chef_exploitation", "comptable"),
  chargerLivraison: (r: Role) => agri() && mod("distribution") && parmi(r, "magasinier", "chef_exploitation"),
  confirmerLivraison: (r: Role) => agri() && mod("distribution") && parmi(r, "dg", "comptable", "chef_exploitation", "controleur"),
  voirCA: (r: Role) => agri() && (peut.voirMarge(r) || r === "comptable"),
  validerInventaire: (r: Role) => agri() && parmi(r, "dg", "controleur", "chef_exploitation"),
  // Prospection commerciale (le commercial ne voit que ses prospects)
  prospection: (r: Role) => mod("prospection") && parmi(r, "dg", "controleur", "commercial", "auditeur"),
  saisirProspection: (r: Role) => mod("prospection") && parmi(r, "commercial", "dg", "controleur"),
};

/** Rôles limités à leurs projets / parcelles attribués */
export const roleLimite = (r: Role) => r === "chef_terrain" || r === "conseiller";
export const projetsVisibles = (u: Utilisateur, projets: Projet[]) => (u.projets === "tous" ? projets : projets.filter((p) => (u.projets as string[]).includes(p.id)));

/** Page d'arrivée de chaque rôle après connexion */
export const accueilRole = (r: Role) =>
  peut.voirTableauDG(r) ? "/app/tableau" : r === "commercial" ? (peut.prospection(r) ? "/app/prospection" : "/app/projets") : r === "magasinier" ? "/app/magasin" : r === "conseiller" ? "/app/cahier" : r === "comptable" ? "/app/f/depenses/registre" : peut.saisir(r) ? "/app/terrain" : "/app/projets";

/** Rôles qui peuvent présenter les données de l'entreprise (mode Présenter) */
export const peutPresenter = (r: Role) => ["dg", "controleur", "comptable", "chef_exploitation", "chef_terrain", "auditeur"].includes(r);
