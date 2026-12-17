// Prospection commerciale : identification → contact → relance → qualification → conversion.
// Chaque prospect est suivi par un commercial, dans un secteur géographique, avec ses actions datées
// et sa prochaine action prévue (délais, retards, prospects en sommeil).
import type { Donnees, Role } from "./types";
import { aller } from "./router";

export const ETAPES = ["Identification", "Contact", "Relance", "Qualification", "Conversion"] as const;
export type Etape = 0 | 1 | 2 | 3 | 4;
export const COULEURS_ETAPES = ["#64748b", "#2f6fa3", "#7a4fb0", "#d08a1f", "#1f8a52"];
export const COULEUR_PERDU = "#c8553d";

export type TypeAction = "contact" | "relance" | "qualification" | "conversion" | "perte";
export const CANAUX = ["Visite sur site", "Rendez-vous au bureau", "Appel téléphonique", "WhatsApp", "Courriel"] as const;
export const SOURCES = ["Prospection terrain", "Recommandation", "Salon et événement", "Appel entrant", "Réseaux sociaux", "Fichier de prospects"] as const;

export interface ActionCommerciale {
  id: string;
  type: TypeAction;
  date: string; // date de l'action réalisée
  par: string; // utilisateur
  canal?: string;
  abouti?: boolean; // contact ou relance : l'interlocuteur a été joint
  issue?: "positive" | "negative"; // qualification
  montant?: number; // conversion : montant de la première commande
  note?: string;
  prochaine?: { objet: string; date: string }; // prochaine action prévue
}
export interface Prospect {
  id: string;
  ref: string; // PRO-2026-001
  nom: string;
  categorie: string; // ex. Hôtellerie et restauration
  type: string; // ex. Hôtel
  interlocuteur?: string;
  telephone?: string;
  email?: string;
  region: string;
  ville: string;
  quartier?: string;
  position?: [number, number]; // [lat, lng]
  commercialId: string;
  source?: string;
  identifieLe: string;
  potentiel?: number; // montant annuel estimé
  actions: ActionCommerciale[];
  prochaine?: { objet: string; date: string }; // première action planifiée dès l'identification
  perdu?: { le: string; motif: string };
}

export const CATEGORIES_PROSPECT: Record<string, string[]> = {
  "Hôtellerie et restauration": ["Hôtel", "Restaurant", "Traiteur"],
  "Grande distribution": ["Supermarché", "Épicerie", "Grossiste"],
  "Entreprises et collectivités": ["Entreprise", "Administration", "Établissement scolaire"],
  "Particuliers et promoteurs": ["Promoteur immobilier", "Particulier", "Association"],
  "Industrie et transformation": ["Transformateur", "Usine", "Exportateur"],
};

/** Régions du Cameroun, leur chef-lieu et quelques villes (latitude, longitude) */
export const REGIONS: Record<string, { chefLieu: string; centre: [number, number] }> = {
  "Adamaoua": { chefLieu: "Ngaoundéré", centre: [6.9, 13.2] },
  "Centre": { chefLieu: "Yaoundé", centre: [4.4, 11.8] },
  "Est": { chefLieu: "Bertoua", centre: [4.2, 14.2] },
  "Extrême-Nord": { chefLieu: "Maroua", centre: [11.0, 14.5] },
  "Littoral": { chefLieu: "Douala", centre: [4.3, 10.1] },
  "Nord": { chefLieu: "Garoua", centre: [8.8, 13.6] },
  "Nord-Ouest": { chefLieu: "Bamenda", centre: [6.3, 10.3] },
  "Ouest": { chefLieu: "Bafoussam", centre: [5.5, 10.4] },
  "Sud": { chefLieu: "Ebolowa", centre: [2.7, 11.5] },
  "Sud-Ouest": { chefLieu: "Buea", centre: [5.0, 9.3] },
};
export const VILLES: Record<string, { region: string; pos: [number, number]; quartiers?: Record<string, [number, number]> }> = {
  "Douala": { region: "Littoral", pos: [4.051, 9.768], quartiers: { "Akwa": [4.047, 9.702], "Bonanjo": [4.043, 9.690], "Bonabéri": [4.078, 9.662], "Deïdo": [4.063, 9.712], "Bonamoussadi": [4.094, 9.742], "Makepe": [4.078, 9.757], "Bépanda": [4.062, 9.730], "Logbaba": [4.033, 9.780] } },
  "Yaoundé": { region: "Centre", pos: [3.848, 11.502], quartiers: { "Bastos": [3.892, 11.509], "Mvog-Mbi": [3.851, 11.521], "Mokolo": [3.873, 11.495], "Essos": [3.871, 11.540], "Biyem-Assi": [3.833, 11.485], "Omnisport": [3.886, 11.544], "Nlongkak": [3.885, 11.522], "Mvan": [3.815, 11.523] } },
  "Edéa": { region: "Littoral", pos: [3.800, 10.133] },
  "Nkongsamba": { region: "Littoral", pos: [4.954, 9.940] },
  "Kribi": { region: "Sud", pos: [2.940, 9.910] },
  "Ebolowa": { region: "Sud", pos: [2.900, 11.150] },
  "Mbalmayo": { region: "Centre", pos: [3.517, 11.500] },
  "Bafoussam": { region: "Ouest", pos: [5.478, 10.417] },
  "Dschang": { region: "Ouest", pos: [5.444, 10.053] },
  "Foumban": { region: "Ouest", pos: [5.727, 10.900] },
  "Limbé": { region: "Sud-Ouest", pos: [4.016, 9.206] },
  "Buea": { region: "Sud-Ouest", pos: [4.155, 9.243] },
  "Kumba": { region: "Sud-Ouest", pos: [4.636, 9.446] },
  "Bamenda": { region: "Nord-Ouest", pos: [5.963, 10.159] },
  "Bertoua": { region: "Est", pos: [4.577, 13.684] },
  "Ngaoundéré": { region: "Adamaoua", pos: [7.323, 13.584] },
  "Garoua": { region: "Nord", pos: [9.301, 13.397] },
  "Maroua": { region: "Extrême-Nord", pos: [10.591, 14.316] },
};

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const jours = (a: string, b: string) => Math.round((new Date(b + "T12:00").getTime() - new Date(a + "T12:00").getTime()) / 86400000);

/** Dernière étape atteinte dans l'entonnoir */
export function etapeDe(p: Prospect): Etape {
  if (p.actions.some((a) => a.type === "conversion")) return 4;
  if (p.actions.some((a) => a.type === "qualification")) return 3;
  if (p.actions.some((a) => a.type === "relance")) return 2;
  if (p.actions.some((a) => a.type === "contact")) return 1;
  return 0;
}
export const converti = (p: Prospect) => p.actions.find((a) => a.type === "conversion");
export const qualifPositive = (p: Prospect) => p.actions.some((a) => a.type === "qualification" && a.issue === "positive");
export const contactsAboutis = (p: Prospect) => p.actions.filter((a) => (a.type === "contact" || a.type === "relance") && a.abouti).length;
export const position = (p: Prospect): [number, number] => p.position ?? VILLES[p.ville]?.quartiers?.[p.quartier ?? ""] ?? VILLES[p.ville]?.pos ?? REGIONS[p.region]?.centre ?? [3.848, 11.502];

export type EtatSuivi = "converti" | "perdu" | "retard" | "aujourdhui" | "prevu" | "sans_action" | "sommeil";
export interface Suivi { etat: EtatSuivi; texte: string; date?: string; retard?: number }
/** Prochaine action prévue et situation par rapport aux délais */
export function suivi(p: Prospect, auj = aujourdhui()): Suivi {
  const c = converti(p);
  if (c) return { etat: "converti", texte: `Client depuis le ${new Date(c.date + "T12:00").toLocaleDateString("fr-FR")}` };
  if (p.perdu) return { etat: "perdu", texte: `Perdu : ${p.perdu.motif}` };
  const prevues = p.actions.filter((a) => a.prochaine).sort((a, b) => (a.date < b.date ? 1 : -1));
  const derniere = prevues[0]?.prochaine ?? (p.actions.length ? undefined : p.prochaine);
  if (!derniere) return { etat: "sans_action", texte: p.actions.length ? "Aucune action prévue" : "Premier contact à planifier" };
  const d = jours(auj, derniere.date);
  if (d < -45) return { etat: "sommeil", texte: `En sommeil : ${derniere.objet} prévu le ${new Date(derniere.date + "T12:00").toLocaleDateString("fr-FR")}`, date: derniere.date, retard: -d };
  if (d < 0) return { etat: "retard", texte: `${derniere.objet} · en retard de ${-d} jour${-d > 1 ? "s" : ""}`, date: derniere.date, retard: -d };
  if (d === 0) return { etat: "aujourdhui", texte: `${derniere.objet} · aujourd'hui`, date: derniere.date };
  return { etat: "prevu", texte: `${derniere.objet} · dans ${d} jour${d > 1 ? "s" : ""}`, date: derniere.date };
}
export const ETATS_SUIVI: Record<EtatSuivi, { nom: string; classe: string }> = {
  converti: { nom: "Client converti", classe: "tag-ok" },
  perdu: { nom: "Perdu", classe: "tag-rejet" },
  retard: { nom: "En retard", classe: "tag-rejet" },
  aujourdhui: { nom: "Aujourd'hui", classe: "tag-attente" },
  prevu: { nom: "Planifié", classe: "tag-info" },
  sans_action: { nom: "Sans action prévue", classe: "tag-attente" },
  sommeil: { nom: "En sommeil", classe: "tag-neutre" },
};

/** Rôles qui suivent toute la prospection ; le commercial ne voit que ses prospects */
export const voitToute = (r: Role) => r !== "commercial";
export const prospectsVisibles = (d: Donnees, userId: string, r: Role) => (d.prospects ?? []).filter((p) => voitToute(r) || p.commercialId === userId);

/** Indicateurs de l'entonnoir pour une liste de prospects */
export function indicateursProspection(l: Prospect[]) {
  const parEtape = [0, 0, 0, 0, 0];
  l.forEach((p) => { const e = etapeDe(p); for (let i = 0; i <= e; i++) parEtape[i]++; });
  const conv = l.filter((p) => converti(p));
  const montant = conv.reduce((s, p) => s + (converti(p)?.montant ?? 0), 0);
  const s = l.map((p) => suivi(p));
  return {
    identifications: l.length,
    contacts: l.reduce((n, p) => n + p.actions.filter((a) => a.type === "contact").length, 0),
    aboutis: l.reduce((n, p) => n + contactsAboutis(p), 0),
    relances: l.reduce((n, p) => n + p.actions.filter((a) => a.type === "relance").length, 0),
    qualifPos: l.filter(qualifPositive).length,
    qualifNeg: l.filter((p) => p.actions.some((a) => a.type === "qualification" && a.issue === "negative")).length,
    conversions: conv.length,
    montant,
    potentiel: l.filter((p) => !converti(p) && !p.perdu).reduce((t, p) => t + (p.potentiel ?? 0), 0),
    perdus: l.filter((p) => p.perdu).length,
    retards: s.filter((x) => x.etat === "retard").length,
    sansAction: s.filter((x) => x.etat === "sans_action").length,
    sommeil: s.filter((x) => x.etat === "sommeil").length,
    aujourdhui: s.filter((x) => x.etat === "aujourdhui").length,
    parEtape,
  };
}

export const prochaineRef = (d: Donnees) => {
  const an = new Date().getFullYear();
  const n = (d.prospects ?? []).filter((p) => p.ref.startsWith(`PRO-${an}-`)).length + 1;
  return `PRO-${an}-${String(n).padStart(3, "0")}`;
};

/** Ouvrir la fiche d'un prospect, ou le formulaire de nouveau prospect, depuis un autre écran (Aujourd'hui) */
export const ouvrirFicheProspect = (id: string) => { sessionStorage.setItem("ppm-prospect-fiche", id); aller("/app/prospection/pipeline"); };
export const nouveauProspect = () => { sessionStorage.setItem("ppm-prospect-nouveau", "1"); aller("/app/prospection"); };
