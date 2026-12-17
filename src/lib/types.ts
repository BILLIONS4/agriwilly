import type { Adaptation } from "./adaptation";
import type { Prospect } from "./prospection";
// Modèle de données du cœur commun (voir supabase/schema.sql pour la version serveur)
import type { Filiere } from "./filiere";
export type Secteur = "BTP" | "AGRI";
export type Role = "dg" | "controleur" | "comptable" | "chef_exploitation" | "chef_terrain" | "magasinier" | "conseiller" | "auditeur" | "commercial";
export type Statut = "en_attente" | "validee" | "rejetee" | "annulee";
export type Poste = "main_oeuvre" | "materiaux" | "materiel" | "sous_traitance" | "transport" | "frais_generaux";
export type Paiement = "especes" | "banque" | "mobile_money" | "cheque";

export interface Licence {
  secteur: Secteur; // déterminé par la clé d'activation : un profil = un seul secteur
  utilisateursMax: number;
  fin: string; // AAAA-MM-JJ
  cle: string; // vide pendant l'essai, renseignée à l'activation
  statut?: "essai" | "active"; // essai gratuit à la création, puis activation par clé
}
export interface Entreprise {
  id: string;
  secteur: Secteur;
  nom: string;
  ville: string;
  devise: string; // F CFA, NGN, GHS, KES… (choisie à la création du profil)
  seuilDoubleValidation: number; // au-delà : validation du DG obligatoire
  seuilEcartOrange: number; // %
  seuilEcartRouge: number; // %
  seuilIpcRouge: number; // ex. 0.9
  licence: Licence;
  style?: StyleEntreprise; // identité visuelle choisie à la création du profil
  margeMasquee?: boolean; // AGRI : l'exploitant cache la marge au chef d'exploitation
  regles?: ReglesAlerte; // seuils d'alerte et destinataires du rapport du jour
  demoRev?: number; // démonstrations uniquement
  tresorerieInitiale?: { montant: number; date: string; par: string; le: string }; // solde caisse + banque au début du suivi
  numeroCnpsEmployeur?: string;
  objectifsCA?: Record<string, number>; // année « 2026 » → objectif de chiffre d'affaires
  telephone?: string; // WhatsApp du dirigeant : alertes et rapport du jour
  filiere?: Filiere; // AGRI : catégorie agricole, unités, étapes, travaux et indicateurs de l'exploitation
  adaptation?: Adaptation; // modules, règles, droits, champs sur mesure, intégrations, groupe
}
/** Volet du rapport de la semaine : ce que le destinataire a besoin de savoir, selon son rôle */
export type Volet = "direction" | "finances" | "technique" | "equipe" | "magasin" | "sante";
export interface Destinataire { id: string; nom: string; telephone?: string; email?: string; projets: string[] | "tous"; volet?: Volet; utilisateurId?: string }
export interface ReglesAlerte {
  posteOrange: number; // % du budget d'un poste consommé → alerte orange
  posteRouge: number; // % → alerte rouge
  depassementExigeDG: boolean; // une dépense qui fait dépasser le budget du poste doit être validée par le DG
  incidentJours: number; // AGRI : jours sans traitement avant alerte rouge
  destinataires: Destinataire[];
  envoisHebdo?: Record<string, string[]>; // lundi de la semaine → destinataires à qui le rapport a été envoyé
  prixAnormalPct?: number; // prix unitaire au-dessus du prix moyen de x % → alerte
  sansPreuveJours?: number; // dépense sans justificatif depuis x jours → alerte
  urgentsSemaine?: number; // nombre d'achats urgents par chantier et par semaine → alerte
  fournisseurImpaye?: number; // reste à payer à un fournisseur au-delà duquel on alerte
  ecartReceptionPct?: number; // écart de livraison toléré
}
export const REGLES_DEFAUT: Required<ReglesAlerte> = { posteOrange: 80, posteRouge: 100, depassementExigeDG: true, incidentJours: 2, destinataires: [], envoisHebdo: {}, prixAnormalPct: 20, sansPreuveJours: 3, urgentsSemaine: 4, fournisseurImpaye: 2_000_000, ecartReceptionPct: 0 };
export interface StyleEntreprise {
  logo?: string; // data URL PNG
  couleur?: string; // couleur principale #RRGGBB
}
export interface Utilisateur {
  id: string;
  nom: string;
  fonction: string;
  role: Role;
  codeHash?: string; // empreinte PBKDF2 du code personnel (jamais le code en clair)
  code?: string; // ancien format en clair : converti en empreinte au chargement puis supprimé
  projets: string[] | "tous";
  actif: boolean;
  /** Photo de profil réelle : carré de 256 px compressé en JPEG (environ 20 Ko) */
  photo?: string;
}
export interface Unite {
  id: string;
  nom: string; // lot (BTP) ou parcelle × culture (AGRI)
  quantite: number; // m² ou ha
  uniteMesure: "m²" | "ha" | "forfait";
  rendementPrevuKgHa?: number; // AGRI
  culture?: string; // AGRI
  parcelleId?: string; // AGRI : parcelle foncière (carte) sur laquelle est conduite cette culture
  debutPrevu: string;
  finPrevue: string;
}
export interface LigneBudget {
  id: string;
  uniteId: string;
  poste: Poste;
  libelle: string;
  montant: number;
}
export interface Projet {
  id: string;
  secteur: Secteur;
  nom: string;
  lieu: string;
  client: string; // client (BTP) ou propriétaire / acheteur principal (AGRI)
  debutPrevu: string;
  finPrevue: string;
  responsableId: string;
  montantMarche?: number; // BTP : montant du marché HT
  avenants?: number; // BTP : avenants validés
  prixVenteKg?: number; // AGRI : prix de vente attendu
  margeVisee: number; // % du chiffre d'affaires
  unites: Unite[];
  budget: LigneBudget[];
  budgetVersion: number;
  statut: "actif" | "termine";
}
export interface Depense {
  id: string;
  projetId: string;
  uniteId: string;
  poste: Poste;
  libelle: string;
  fournisseur: string;
  montant: number;
  date: string;
  paiement: Paiement;
  photo?: string; // justificatif compressé
  geo?: string;
  auteurId: string;
  statut: Statut;
  numero?: string; // DEP-2026-001
  nature?: string; // sous-type : salaire journalier, carburant, location bétonnière, imprévu…
  quantite?: number;
  uniteMesure?: string; // sac, t, m³, jour…
  prixUnitaire?: number;
  numeroFacture?: string;
  regle?: number; // montant déjà payé (absent = dépense réglée sur le terrain)
  regleLe?: string;
  avanceDeduite?: number; // paie : avances déjà versées à l'ouvrier, retenues sur cette paie (déjà décaissées à leur date)
  achatId?: string; // dépense issue d'un achat (facture fournisseur)
  urgent?: boolean;
  validations: { par: string; le: string; niveau: "controleur" | "dg" }[];
  motifRejet?: string;
  creeLe: string;
  extra?: Record<string, string>; // champs sur mesure de l'entreprise
}
export interface Avancement {
  id: string;
  projetId: string;
  uniteId: string;
  pourcentage: number; // 0-100
  stade?: string; // AGRI
  recolteKg?: number; // AGRI
  perteKg?: number; // AGRI
  note: string;
  photo?: string;
  geo?: string;
  date: string;
  auteurId: string;
  statut: Statut;
  validePar?: string;
  motifRejet?: string;
  extra?: Record<string, string>; // champs sur mesure de l'entreprise
}
export interface Recette {
  id: string;
  projetId: string;
  type: "decompte" | "vente" | "avance";
  libelle: string;
  montant: number; // montant facturé / vendu
  encaisse: number;
  quantiteKg?: number;
  date: string;
  echeance?: string;
  auteurId: string;
  clientId?: string; livraisonId?: string; // AGRI : vente issue d'un bon de livraison
  extra?: Record<string, string>; // champs sur mesure de l'entreprise
}
export interface Journal {
  id: string;
  le: string;
  par: string;
  action: string;
  objet: string;
  detail: string;
  /** Modification : valeur avant et valeur après (scellées avec l'entrée) */
  avant?: string;
  apres?: string;
  /** Chaîne de hachage : empreinte de l'entrée (h) et de l'entrée précédente (p). Toute modification casse la chaîne. */
  h?: string;
  p?: string;
}
// ═══════════ Modules agricoles ═══════════
export type ModePaie = "jour" | "tache" | "sac" | "heure";
export type CategorieOuvrier = "permanent" | "journalier" | "tacheron";
export interface Ouvrier {
  id: string; nom: string; telephone: string; mode: ModePaie; tarif: number; travail: string; actif: boolean;
  photo?: string; // photo réelle (carré 256 px compressé) pour reconnaître la personne au pointage
  categorie?: CategorieOuvrier; // absent = journalier
  equipeId?: string;
  salaireMensuel?: number; // permanents : salaire fixe, ventilé sur les parcelles au prorata des heures pointées
  suspendu?: { depuis: string; accidentId: string }; // accident du travail : pointage arrêté jusqu'à la reprise
  numeroCnps?: string;
}
/** Équipe de terrain : un chef d'équipe, des ouvriers, des parcelles habituelles */
export interface Equipe { id: string; nom: string; chefId: string; parcelles: string[]; actif: boolean } // parcelles : "projetId|uniteId"
/** Coût préétabli d'une tâche : sert au calcul automatique de la paie */
export interface Bareme { id: string; tache: string; unite: ModePaie; tarif: number }
export interface Pointage {
  id: string; ouvrierId: string; projetId: string; uniteId: string; date: string;
  travail: string; quantite: number; montant: number; // quantité : jours, tâches, sacs ou heures
  auteurId: string; statut: "en_attente" | "validee"; validePar?: string; payeLe?: string; depenseId?: string;
  heures?: number; // heures effectives
  equipeId?: string; baremeId?: string;
  arrivee?: string; depart?: string; // heures de présence « 07:00 », « 15:30 »
  geo?: [number, number]; photo?: string; // position et photo de l'équipe au moment du pointage
  horsParcelle?: boolean; // pointé nettement hors de la parcelle (position précise)
  precisionGps?: number; // précision annoncée par le téléphone, en mètres
  preuve?: "photo" | "emargement"; // photo de l'équipe ou feuille d'émargement signée (zones sans réseau, ouvriers sans téléphone)
  noteAccident?: string; // heures ramenées à la survenue d'un accident
}
export interface Contrat {
  id: string; prestataire: string; telephone: string; travail: string; projetId: string; uniteId: string;
  unite: string; quantite: number; prixUnitaire: number; // ex. 5 ha à 30 000 F/ha
  realisations: { id: string; date: string; quantite: number; parId: string; statut: "en_attente" | "validee"; validePar?: string }[];
  paiements: { id: string; date: string; montant: number; parId: string; depenseId?: string }[];
}
export interface Article { id: string; nom: string; type: "intrant" | "recolte"; unite: string; seuilAlerte: number; code?: string; /* code-barres ou QR code */ peremption?: string; fournisseur?: string; prixUnitaire?: number; kgParUnite?: number }
export interface MouvementStock {
  id: string; articleId: string; date: string; sens: "entree" | "sortie"; quantite: number; projetId?: string; uniteId?: string; motif: string; auteurId: string;
  /** Sortie d'intrant : confirmation sur la parcelle par le chef d'équipe (quantité appliquée, quantité rapportée au magasin) */
  application?: { quantite: number; retour: number; le: string; par: string; photo?: string; note?: string; retourRecuLe?: string; retourRecuPar?: string };
}
export type TypeNote = "meteo" | "maladie" | "traitement" | "visite" | "observation" | "application";
export interface NoteCulture { id: string; projetId: string; uniteId: string; date: string; type: TypeNote; texte: string; recommandation?: string; produit?: string; surfaceHa?: number; auteurId: string }
export type StatutIncident = "detecte" | "en_traitement" | "surveillance" | "gueri" | "perdu";
export interface Incident {
  id: string; projetId: string; uniteId: string; maladie: string; gravite: "faible" | "moyenne" | "forte";
  surfacePct: number; detecteLe: string; auteurId: string; statut: StatutIncident;
  traitements: { id: string; date: string; produit: string; dose: string; parId: string; surfaceHa?: number }[];
  prochainControle?: string; perteKg?: number; clotureLe?: string; note?: string;
  position?: [number, number]; // latitude, longitude du foyer
}
// ═══════════ Foncier : jumeau numérique de l'exploitation ═══════════
export type StatutFoncier = "cultivee" | "jachere" | "non_exploitee" | "infrastructure";
export interface ParcelleFonciere {
  id: string; nom: string; statut: StatutFoncier;
  polygone: [number, number][]; // sommets [latitude, longitude], dans l'ordre
  sol?: string; irrigation?: string; note?: string; creeLe: string;
  /** Historique en ajout seul : chaque changement de tracé ou de statut y est inscrit, rien n'est effacé */
  historique: { le: string; par: string; quoi: string }[];
}
export interface Foncier { nom: string; centre: [number, number]; parcelles: ParcelleFonciere[] }
// ═══════════ Comptabilité analytique : charges indirectes ═══════════
export type CleRepartition = "surface" | "charges_directes" | "egale";
export interface ChargeIndirecte {
  id: string; libelle: string; categorie: "amortissement" | "frais_generaux" | "encadrement" | "autre";
  montant: number; du: string; au: string; // période couverte
  cle: CleRepartition; par: string; le: string;
}
// ═══════════ Achats et fournisseurs (BTP et Agriculture) ═══════════
export type TypeFournisseur = "materiaux" | "materiel" | "transport" | "sous_traitance" | "intrants" | "services";
export interface Fournisseur {
  id: string; nom: string; telephone: string; email?: string; quartier: string; type: TypeFournisseur;
  notes: { par: string; le: string; etoiles: number; commentaire?: string }[];
  creeLe: string; actif: boolean;
}
/** Étapes du cycle : demande → validation → bon de commande → réception → facture → paiement → clôture */
export type EtapeAchat = "demande" | "valide" | "commande" | "livre_partiel" | "livre" | "rejete" | "annule";
export interface Reception { id: string; date: string; quantite: number; conforme: boolean; etat: string; photo?: string; par: string; bl?: string }
export interface FactureFournisseur { numero: string; date: string; echeance: string; montantHT: number; tva: number; photo?: string; par: string; le: string; ecarts: string[] }
export interface Reglement { id: string; date: string; montant: number; mode: Paiement; reference?: string; preuve?: string; par: string }
export interface Achat {
  id: string; numero: string; // DA-2026-001
  bc?: string; // BC-2026-001
  projetId: string; uniteId: string; poste: Poste;
  articleId?: string; designation: string; uniteMesure: string;
  quantiteDemandee: number; quantite: number; // quantité validée (peut être modifiée par le valideur)
  prixUnitaire: number; // prix estimé à la demande, négocié à la validation
  fournisseurId?: string;
  livraisonSouhaitee: string; motif: string; urgent: boolean;
  demandeurId: string; demandeLe: string;
  etape: EtapeAchat;
  validation?: { par: string; le: string; note?: string; niveau: "controleur" | "dg" }[];
  motifRejet?: string;
  commandeLe?: string; commandePar?: string;
  receptions: Reception[];
  facture?: FactureFournisseur; depenseId?: string;
  reglements: Reglement[];
}

export interface DonneesAgri {
  ouvriers: Ouvrier[]; pointages: Pointage[]; contrats: Contrat[]; articles: Article[]; mouvements: MouvementStock[]; cahier: NoteCulture[]; incidents?: Incident[];
  foncier?: Foncier; equipes?: Equipe[]; bareme?: Bareme[]; chargesIndirectes?: ChargeIndirecte[];
  avances?: Avance[]; accidents?: Accident[];
  clients?: Client[]; livraisons?: Livraison[]; inventaires?: Inventaire[];
}
export type TypeClient = "grossiste" | "bayam_sellam" | "cooperative" | "transformateur" | "export" | "autre";
export interface Client { id: string; nom: string; type: TypeClient; telephone?: string; ville?: string; delaiPaiementJours: number }
/** Bon de livraison : préparé, chargé au magasin, reçu par le client (pertes en transport, preuve signée) */
export interface Livraison {
  id: string; numero: string; clientId: string; projetId: string; articleId: string;
  quantite: number; prixUnitaire: number; datePrevue: string; creeLe: string; par: string;
  transporteur?: string; vehicule?: string; chauffeur?: string;
  chargement?: { le: string; quantite: number; par: string };
  reception?: { le: string; quantite: number; par: string; preuve?: string; note?: string; encaisse: number };
  recetteId?: string; annulation?: { le: string; par: string; motif: string };
}
/** Inventaire physique : stock compté contre stock théorique, validé par une autre personne */
export interface Inventaire {
  id: string; date: string; type: "intrant" | "recolte"; par: string; le: string;
  lignes: { articleId: string; theorique: number; compte: number; note?: string }[];
  statut: "en_attente" | "valide" | "rejete"; validePar?: string; valideLe?: string; motifRejet?: string;
}
/** Avance versée à un ouvrier : tracée, jamais supprimée, déduite de la paie suivante */
export interface Avance {
  id: string; ouvrierId: string; date: string; montant: number; mode: Paiement; motif: string; par: string; le: string;
  preuve?: string; reference?: string; // photo du reçu signé, référence mobile money
  deductions: { le: string; montant: number; par: string }[];
}
export type CauseAccident = "chute" | "outil" | "machine" | "produit" | "animal" | "malaise" | "charge" | "autre";
/** Accident du travail : déclaration exploitable pour la CNPS, suspension du pointage, remplacement */
export interface Accident {
  id: string; date: string; heure: string; projetId: string; uniteId: string;
  ouvrierId: string; fonction: string; chefId: string;
  cause: CauseAccident; causeDetail?: string; circonstances: string; blessures: string; gravite: "legere" | "grave";
  premiersSecours: boolean; secoursDetail?: string;
  evacuation: string; centreSante?: string;
  prevenir: { nom: string; telephone: string; lien: string; prevenu: boolean };
  temoins: string[]; heuresAvant?: number; numeroCnps?: string; photo?: string;
  declarePar: string; declareLe: string;
  cnps?: { le: string; reference: string; par: string };
  remplacant?: { ouvrierId: string; le: string; par: string };
  reprise?: { le: string; par: string; note?: string };
}

export interface Donnees {
  version: 1;
  entreprise: Entreprise;
  utilisateurs: Utilisateur[];
  projets: Projet[];
  depenses: Depense[];
  avancements: Avancement[];
  recettes: Recette[];
  journal: Journal[];
  prospects?: Prospect[]; // prospection commerciale
  agri?: DonneesAgri; // modules d'exploitation ; en BTP, seul le magasin (articles, mouvements) est utilisé
  achats?: Achat[];
  fournisseurs?: Fournisseur[];
}
