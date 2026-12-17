// Données de l'application : enregistrées sur l'appareil (fonctionne sans Internet).
// Toutes les écritures passent par ce fichier : c'est le seul endroit à brancher sur Supabase.
import { reglesPour } from "./adaptation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Donnees, Depense, Avancement, Recette, Projet, Utilisateur, Entreprise, LigneBudget, Secteur, StyleEntreprise, DonneesAgri } from "./types";
import { REGLES_DEFAUT } from "./types";
import type { Filiere } from "./filiere";
import { definirContexte, nomRole } from "./perm";
import { donneesDemo, DEMO_REV } from "./seed";
import { CLES_DEMO, secteurDeCle, normaliser } from "./cles";
import { aujourdhui, fcfa, definirDevise, exigeDG, depassePoste } from "./calc";
import { abonnementDeCle, formuleDe, noterActivation, ajouterJours, JOURS_GRACE, JOURS_ESSAI } from "./console";
const UTILISATEURS_ESSAI = 5;
import { prochainNumeroDepense } from "./achats";
import { estBloquee } from "./foncier";
import { sceller, scellerTout } from "./sceau";
/** Le journal garde les 5 000 dernières entrées ; l'export complet les conserve toutes */
const LIMITE_JOURNAL = 5000;
import { hacherCode, verifierCode, minutesVerrou, noterEchec, effacerEchecs } from "./securite";

const CLE_STOCKAGE = "ppm-profils-v1";
const CLE_SESSION = "chronos-terrain-session";
export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Un appareil peut porter plusieurs profils d'entreprise (un par clé d'activation), jamais mélangés
interface Profils { actif: string | null; profils: Record<string, Donnees> }
function charger(): Profils {
  try {
    const t = localStorage.getItem(CLE_STOCKAGE);
    if (t) { const q = rafraichirDemos(JSON.parse(t) as Profils); return { ...q, profils: Object.fromEntries(Object.entries(q.profils).map(([id, x]) => [id, { ...x, journal: scellerTout(x.journal) }])) }; }
  } catch { /* stockage illisible */ }
  return { actif: null, profils: {} };
}
/** Une démonstration enregistrée avec une ancienne révision (anciens codes, anciens modules) est remplacée dès l'ouverture,
 *  quel que soit l'écran d'arrivée ; ses compteurs d'essais de code sont remis à zéro. Les vraies entreprises ne sont jamais touchées. */
function rafraichirDemos(p: Profils): Profils {
  let change = false;
  const profils = Object.fromEntries(Object.entries(p.profils).map(([id, x]) => {
    const s = x.entreprise.secteur;
    if (x.entreprise.licence.cle !== CLES_DEMO[s] || x.entreprise.demoRev === DEMO_REV) return [id, x];
    change = true;
    x.utilisateurs.forEach((u) => effacerEchecs(`${x.entreprise.id}:${u.id}`));
    const neuf = donneesDemo(s);
    neuf.utilisateurs.forEach((u) => effacerEchecs(`${neuf.entreprise.id}:${u.id}`));
    return [neuf.entreprise.id, neuf];
  }));
  return change ? { ...p, profils } : p;
}

interface Ctx {
  d: Donnees | null;
  profils: { id: string; nom: string; secteur: Secteur; ville: string; style?: StyleEntreprise; demo: boolean; cle: string }[];
  /** Données complètes d'un profil de cet appareil (export par la console) */
  donneesProfil: (id: string) => Donnees | null;
  changerProfil: (id: string) => void;
  moi: Utilisateur | null;
  enLigne: boolean;
  lectureSeule: boolean;
  creerProfil: (secteur: Secteur, entreprise: string, ville: string, dg: string, code: string, style?: StyleEntreprise, devise?: string, extra?: { telephone?: string; filiere?: Filiere }) => Promise<string | null>;
  /** Saisie de la clé remise par le cabinet : active la licence du profil ouvert */
  activerCle: (cle: string) => string | null;
  chargerDemo: (secteur: Secteur) => void;
  connecter: (userId: string, code: string) => Promise<string | null>;
  /** Groupe : copie le référentiel fournisseurs de l'entreprise ouverte vers ses filiales (sans doublon) */
  partagerFournisseurs: (cibles: string[]) => number;
  /** Connexion depuis la page d'accueil : l'entreprise est retrouvée à partir de l'identifiant */
  connecterDans: (profilId: string, userId: string, code: string) => Promise<string | null>;
  changerCode: (userId: string, code: string) => Promise<void>;
  deconnecter: () => void;
  ajouterDepense: (x: Omit<Depense, "id" | "auteurId" | "statut" | "validations" | "creeLe">) => void;
  deciderDepense: (id: string, accepter: boolean, motif?: string) => string;
  ajouterAvancement: (x: Omit<Avancement, "id" | "auteurId" | "statut">) => void;
  deciderAvancement: (id: string, accepter: boolean, motif?: string) => void;
  ajouterRecette: (x: Omit<Recette, "id" | "auteurId">) => void;
  encaisser: (id: string, montant: number) => void;
  creerProjet: (p: Omit<Projet, "id" | "budgetVersion" | "statut">) => string;
  reviserBudget: (projetId: string, lignes: LigneBudget[], motif: string) => void;
  majProjet: (projetId: string, champs: Partial<Projet>, motif: string) => void;
  majEntreprise: (champs: Partial<Entreprise>) => void;
  ajouterUtilisateur: (u: Omit<Utilisateur, "id" | "actif" | "codeHash"> & { code: string }) => Promise<string | null>;
  basculerUtilisateur: (id: string) => void;
  /** Le DG change le rôle, la fonction ou les projets d'un utilisateur (tracé avec l'avant / après) */
  modifierUtilisateur: (id: string, champs: Partial<Pick<Utilisateur, "role" | "fonction" | "projets">>) => string | null;
  /** Photo de profil : le DG pour tout le monde, chacun pour lui-même */
  photoUtilisateur: (id: string, photo: string | undefined) => string | null;
  reinitialiser: () => void;
  /** Vérifie le code d'un utilisateur sans ouvrir de session (confirmation d'une action grave) */
  verifierCodeDe: (userId: string, code: string) => Promise<boolean>;
  /** Efface définitivement un profil (entreprise) de cet appareil */
  supprimerProfil: (id: string) => void;
  /** Modules agricoles : toute modification passe par le journal d'audit */
  modifierAgri: (action: string, objet: string, detail: string, f: (x: Donnees, a: DonneesAgri) => Donnees) => void;
  /** Achats, fournisseurs, règlements : toute modification passe par le journal d'audit */
  modifier: (action: string, objet: string, detail: string, f: (x: Donnees) => Donnees) => void;
}

const LIBELLES_PROJET: Record<string, string> = { nom: "Nom", lieu: "Lieu", client: "Client", debutPrevu: "Début prévu", finPrevue: "Fin prévue", montantMarche: "Montant du marché", avenants: "Avenants", prixVenteKg: "Prix de vente au kg", margeVisee: "Marge visée (%)", statut: "Statut", responsableId: "Responsable" };
const LIBELLES_ENTREPRISE: Record<string, string> = { nom: "Nom", ville: "Ville", devise: "Devise", seuilDoubleValidation: "Seuil de validation du DG", seuilEcartOrange: "Écart orange (%)", seuilEcartRouge: "Écart rouge (%)", seuilIpcRouge: "IPC rouge", margeMasquee: "Marge masquée", telephone: "Téléphone", posteOrange: "Alerte orange poste (%)", posteRouge: "Alerte rouge poste (%)", depassementExigeDG: "Dépassement exige le DG", incidentJours: "Délai de traitement des foyers", prixAnormalPct: "Prix anormal (%)", sansPreuveJours: "Délai pour le justificatif", urgentsSemaine: "Achats urgents par semaine", fournisseurImpaye: "Impayé fournisseur", ecartReceptionPct: "Écart de livraison toléré", style: "Identité visuelle", adaptation: "Adaptation", filiere: "Filière", objectifsCA: "Objectifs de chiffre d'affaires", tresorerieInitiale: "Trésorerie initiale", numeroCnpsEmployeur: "N° CNPS employeur", licence: "Licence" };

const Contexte = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [p, setP] = useState<Profils>(charger);
  const d = p.actif ? p.profils[p.actif] ?? null : null;
  // met à jour le profil actif (et lui seul)
  const setD = (f: Donnees | null | ((x: Donnees | null) => Donnees | null)) =>
    setP((q) => {
      if (!q.actif) return q;
      const cur = q.profils[q.actif] ?? null;
      const nv = typeof f === "function" ? f(cur) : f;
      if (!nv) { const { [q.actif]: _, ...reste } = q.profils; void _; return { actif: null, profils: reste }; }
      return { ...q, profils: { ...q.profils, [q.actif]: nv } };
    });
  const ajouterProfil = (x: Donnees) => setP((q) => ({ actif: x.entreprise.id, profils: { ...q.profils, [x.entreprise.id]: x } }));
  const [moiId, setMoiId] = useState<string | null>(() => sessionStorage.getItem(CLE_SESSION));
  const [enLigne, setEnLigne] = useState(navigator.onLine);

  // Migration : tout code encore en clair (profils anciens, démonstrations) est remplacé par son empreinte
  useEffect(() => {
    const aMigrer = Object.values(p.profils).some((x) => x.utilisateurs.some((u) => u.code));
    if (!aMigrer) return;
    let annule = false;
    (async () => {
      const empreintes = new Map<string, string>();
      for (const x of Object.values(p.profils)) for (const u of x.utilisateurs) if (u.code) empreintes.set(`${x.entreprise.id}:${u.id}`, await hacherCode(u.code));
      if (annule) return;
      setP((q) => ({ ...q, profils: Object.fromEntries(Object.entries(q.profils).map(([id, x]) => [id, { ...x, utilisateurs: x.utilisateurs.map((u) => {
        const h = empreintes.get(`${x.entreprise.id}:${u.id}`);
        if (!u.code || !h) return u;
        const { code: _c, ...reste } = u; void _c;
        return { ...reste, codeHash: h };
      }) }])) }));
    })();
    return () => { annule = true; };
  }, [p]);
  useEffect(() => {
    try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(p)); } catch { /* stockage plein : trop de photos */ }
  }, [p]);
  useEffect(() => {
    const on = () => setEnLigne(true), off = () => setEnLigne(false);
    addEventListener("online", on); addEventListener("offline", off);
    return () => { removeEventListener("online", on); removeEventListener("offline", off); };
  }, []);

  definirDevise(d?.entreprise.devise); // tous les montants s'affichent dans la devise de l'entreprise
  definirContexte(d?.entreprise.secteur ?? "BTP", !!d?.entreprise.margeMasquee, d?.entreprise.adaptation); // permissions propres au secteur
  const moi = d?.utilisateurs.find((u) => u.id === moiId && u.actif) ?? null;
  // La console Yapithe peut prolonger (paiement) ou suspendre la licence
  const abo = d ? abonnementDeCle(d.entreprise.licence.cle) : undefined;
  const finEffective = abo ? ajouterJours(abo.fin, JOURS_GRACE) : d?.entreprise.licence.fin ?? "";
  const lectureSeule = !!d && (finEffective < aujourdhui() || abo?.statut === "suspendu" || abo?.statut === "resilie" || moi?.role === "auditeur");

  const api = useMemo<Ctx>(() => {
    // applique une modification et l'inscrit au journal d'audit (non modifiable)
    const ecrire = (action: string, objet: string, detail: string, f: (x: Donnees) => Donnees, diff?: { avant?: string; apres?: string }) =>
      setD((x) => {
        if (!x) return x;
        const y = f(x);
        const av = diff && (diff.avant || diff.apres) ? { avant: diff.avant ?? "", apres: diff.apres ?? "" } : {};
        return { ...y, journal: sceller(y.journal, { id: uid("j"), le: new Date().toISOString(), par: moiId ?? "?", action, objet, detail, ...av }).slice(0, LIMITE_JOURNAL) };
      });
    // Valeur lisible pour l'historique (avant → après)
    const lisible = (v: unknown): string => v === undefined || v === null || v === "" ? "—" : typeof v === "boolean" ? (v ? "oui" : "non") : typeof v === "number" ? v.toLocaleString("fr-FR") : Array.isArray(v) ? `${v.length} élément(s)` : typeof v === "object" ? "modifié" : String(v);
    const ecarts = (ancien: Record<string, unknown>, nouveau: Record<string, unknown>, libelles: Record<string, string> = {}) => {
      const l = Object.keys(nouveau).filter((k) => JSON.stringify(ancien[k]) !== JSON.stringify(nouveau[k]));
      return { cles: l, avant: l.map((k) => `${libelles[k] ?? k} : ${lisible(ancien[k])}`).join(" · "), apres: l.map((k) => `${libelles[k] ?? k} : ${lisible(nouveau[k])}`).join(" · ") };
    };
    const nomProjet = (x: Donnees, id: string) => x.projets.find((p) => p.id === id)?.nom ?? id;
    // Ouvre une session dans n'importe quelle entreprise de l'appareil (page d'accueil : identifiant + code)
    const connecterDans = async (profilId: string, userId: string, code: string) => {
      const x0 = p.profils[profilId];
      const u = x0?.utilisateurs.find((x) => x.id === userId && x.actif);
      if (!x0 || !u) return "Utilisateur introuvable ou désactivé.";
      const cle = `${x0.entreprise.id}:${u.id}`;
      const bloque = minutesVerrou(cle);
      if (bloque) return `Accès bloqué après plusieurs codes faux. Réessayez dans ${bloque} minute${bloque > 1 ? "s" : ""}.`;
      const ok = u.codeHash ? await verifierCode(code, u.codeHash) : u.code === code;
      const trace = (action: string, detail: string) => setP((q) => {
        const y = q.profils[profilId];
        return y ? { ...q, profils: { ...q.profils, [profilId]: { ...y, journal: sceller(y.journal, { id: uid("j"), le: new Date().toISOString(), par: u.id, action, objet: u.nom, detail }).slice(0, LIMITE_JOURNAL) } } } : q;
      });
      if (!ok) {
        const reste = noterEchec(cle);
        trace("Connexion refusée", "Code personnel incorrect");
        return reste ? `Code incorrect. Encore ${reste} essai${reste > 1 ? "s" : ""} avant blocage temporaire.` : "Code incorrect. Accès bloqué pendant quelques minutes par sécurité.";
      }
      effacerEchecs(cle);
      trace("Connexion", "Ouverture de session");
      setP((q) => ({ ...q, actif: profilId }));
      sessionStorage.setItem(CLE_SESSION, u.id); setMoiId(u.id);
      return null;
    };

    return {
      d, moi, enLigne, lectureSeule,
      profils: Object.values(p.profils).map((x) => ({ id: x.entreprise.id, nom: x.entreprise.nom, secteur: x.entreprise.secteur, ville: x.entreprise.ville, style: x.entreprise.style, demo: x.entreprise.licence.cle === CLES_DEMO[x.entreprise.secteur], cle: x.entreprise.licence.cle })),
      donneesProfil: (id) => p.profils[id] ?? null,
      changerProfil(id) { sessionStorage.removeItem(CLE_SESSION); setMoiId(null); setP((q) => ({ ...q, actif: id })); },
      async creerProfil(secteur, entreprise, ville, dg, code, style, devise, extra) {
        const tel = extra?.telephone?.replace(/[^\d+ ]/g, "").trim();
        // Création libre : essai gratuit, la clé d'activation sera saisie ensuite depuis l'application
        const id = uid("E");
        const data: Donnees = {
          version: 1,
          entreprise: { id, secteur, nom: entreprise, ville, devise: devise || "F CFA", seuilDoubleValidation: 1_000_000, seuilEcartOrange: 5, seuilEcartRouge: 10, seuilIpcRouge: 0.9,
            licence: { secteur, utilisateursMax: UTILISATEURS_ESSAI, fin: ajouterJours(aujourdhui(), JOURS_ESSAI), cle: "", statut: "essai" }, style,
            ...(tel ? { telephone: tel, regles: { ...REGLES_DEFAUT, destinataires: [{ id: uid("dst"), nom: dg, telephone: tel, projets: "tous" as const }] } } : {}),
            ...(secteur === "AGRI" && extra?.filiere ? { filiere: extra.filiere } : {}) },
          utilisateurs: [{ id: "u1", nom: dg, fonction: secteur === "AGRI" ? "Exploitant" : "Directeur général", role: "dg", codeHash: await hacherCode(code), projets: "tous", actif: true }],
          projets: [], depenses: [], avancements: [], recettes: [],
          journal: sceller([], { id: uid("j"), le: new Date().toISOString(), par: "u1", action: "Profil créé", objet: entreprise, detail: `Profil ${secteur === "AGRI" ? "Agriculture" : "BTP"}${secteur === "AGRI" && extra?.filiere ? ` · filière ${extra.filiere.categorie}` : ""} · essai de ${JOURS_ESSAI} jours` }),
          ...(secteur === "AGRI" ? { agri: { ouvriers: [], pointages: [], contrats: [], articles: [], mouvements: [], cahier: [] } } : {}),
        };
        ajouterProfil(data);
        sessionStorage.setItem(CLE_SESSION, "u1"); setMoiId("u1"); // le dirigeant entre directement dans son espace
        return null;
      },
      activerCle(cle) {
        if (!d) return "Aucun profil ouvert.";
        const bloque = minutesVerrou("activation");
        if (bloque) return `Trop de clés invalides. Réessayez dans ${bloque} minute${bloque > 1 ? "s" : ""}.`;
        const c = normaliser(cle);
        const secteur = secteurDeCle(c);
        if (!secteur) { noterEchec("activation"); return "Cette clé n'est pas valide. Vérifiez les caractères reçus de Yapithe & Partners."; }
        if (c === CLES_DEMO[secteur]) return "Cette clé est réservée à la démonstration.";
        if (secteur !== d.entreprise.secteur) return `Cette clé est une clé ${secteur === "AGRI" ? "Agriculture" : "BTP"}, alors que votre profil est ${d.entreprise.secteur === "AGRI" ? "Agriculture" : "BTP"}. Demandez la bonne clé au cabinet.`;
        if (Object.values(p.profils).some((x) => x.entreprise.licence.cle === c && x.entreprise.id !== d.entreprise.id)) return "Cette clé a déjà été utilisée par une autre entreprise.";
        // Abonnement géré dans la console Yapithe : formule, date de fin et statut
        const abo = abonnementDeCle(c);
        if (abo && (abo.statut === "suspendu" || abo.statut === "resilie")) return "Cet abonnement est suspendu. Contactez Yapithe & Partners.";
        const unAn = new Date(); unAn.setFullYear(unAn.getFullYear() + 1);
        const fin = abo ? abo.fin : unAn.toISOString().slice(0, 10);
        const max = abo ? formuleDe(abo.formule).utilisateurs : 10;
        effacerEchecs("activation");
        ecrire("Licence activée", d.entreprise.nom, `Clé ${c} · valable jusqu'au ${fin} · ${max} utilisateurs`, (x) => ({ ...x, entreprise: { ...x.entreprise, licence: { secteur, utilisateursMax: max, fin, cle: c, statut: "active" } } }));
        noterActivation(c, d.entreprise.nom);
        return null;
      },
      chargerDemo(secteur) {
        const ex = Object.values(p.profils).find((x) => x.entreprise.licence.cle === CLES_DEMO[secteur]);
        // Une démonstration enregistrée avec une révision plus ancienne (codes, modules) est rechargée à neuf
        if (ex && ex.entreprise.demoRev === DEMO_REV) setP((q) => ({ ...q, actif: ex.entreprise.id })); else ajouterProfil(donneesDemo(secteur));
        sessionStorage.removeItem(CLE_SESSION); setMoiId(null);
      },
      connecter(userId, code) { return d ? connecterDans(d.entreprise.id, userId, code) : Promise.resolve("Utilisateur introuvable ou désactivé."); },
      connecterDans,
      async changerCode(userId, code) {
        const h = await hacherCode(code);
        ecrire("Code personnel réinitialisé", d?.utilisateurs.find((x) => x.id === userId)?.nom ?? userId, "Nouvelle empreinte enregistrée", (s2) => ({ ...s2, utilisateurs: s2.utilisateurs.map((x) => (x.id === userId ? { ...x, codeHash: h, code: undefined } : x)) }));
      },
      deconnecter() { sessionStorage.removeItem(CLE_SESSION); setMoiId(null); },

      ajouterDepense(x) {
        ecrire("Dépense saisie", d ? nomProjet(d, x.projetId) : "", `${x.libelle} – ${fcfa(x.montant)}`, (s) => ({
          ...s, depenses: [{ ...x, numero: x.numero ?? prochainNumeroDepense(s.depenses), id: uid("d"), auteurId: moiId!, statut: "en_attente", validations: [], creeLe: new Date().toISOString() }, ...s.depenses],
        }));
      },
      deciderDepense(id, accepter, motif) {
        if (!d || !moi) return "";
        const dep = d.depenses.find((x) => x.id === id);
        if (!dep) return "";
        if (dep.auteurId === moi.id) return "Vous ne pouvez pas valider une dépense que vous avez saisie vous-même.";
        if (!accepter) {
          ecrire("Dépense rejetée", nomProjet(d, dep.projetId), `${dep.libelle} – motif : ${motif}`, (s) => ({ ...s, depenses: s.depenses.map((x) => (x.id === id ? { ...x, statut: "rejetee", motifRejet: motif } : x)) }));
          return "Dépense rejetée.";
        }
        const auDessus = exigeDG(d, dep);
        const niveau = moi.role === "dg" ? "dg" : "controleur";
        const validations = [...dep.validations, { par: moi.id, le: new Date().toISOString(), niveau } as const];
        const definitive = !auDessus || validations.some((v) => v.niveau === "dg");
        ecrire(definitive ? "Dépense validée" : "Dépense pré-validée", nomProjet(d, dep.projetId), `${dep.libelle} – ${fcfa(dep.montant)}`, (s) => ({
          ...s, depenses: s.depenses.map((x) => (x.id === id ? { ...x, validations, statut: definitive ? "validee" : "en_attente" } : x)),
        }));
        const regle = reglesPour(d, dep, "validationDG")[0];
        return definitive ? "Dépense validée." : depassePoste(d, dep) ? "Pré-validée : elle dépasse le budget du poste, la validation du DG est requise." : dep.montant <= d.entreprise.seuilDoubleValidation && regle ? `Pré-validée : la règle « ${regle.nom} » exige la validation du DG.` : "Pré-validée : au-dessus du seuil, la validation du DG est requise.";
      },
      ajouterAvancement(x) {
        // Une parcelle porteuse d'un foyer actif est bloquée : aucun nouveau stade ni récolte jusqu'à la guérison
        if (d?.entreprise.secteur === "AGRI" && estBloquee(d, x.projetId, x.uniteId)) return;
        ecrire("Avancement déclaré", d ? nomProjet(d, x.projetId) : "", `${x.stade ?? ""} ${x.pourcentage} %`.trim(), (s) => ({ ...s, avancements: [{ ...x, id: uid("a"), auteurId: moiId!, statut: "en_attente" }, ...s.avancements] }));
      },
      deciderAvancement(id, accepter, motif) {
        if (!d) return;
        const a = d.avancements.find((x) => x.id === id);
        if (!a) return;
        ecrire(accepter ? "Avancement validé" : "Avancement rejeté", nomProjet(d, a.projetId), accepter ? `${a.pourcentage} %` : `motif : ${motif}`, (s) => ({
          ...s, avancements: s.avancements.map((x) => (x.id === id ? { ...x, statut: accepter ? "validee" : "rejetee", validePar: moiId!, motifRejet: motif } : x)),
        }));
      },
      ajouterRecette(x) {
        ecrire(x.type === "vente" ? "Vente enregistrée" : "Facture émise", d ? nomProjet(d, x.projetId) : "", `${x.libelle} – ${fcfa(x.montant)}`, (s) => ({ ...s, recettes: [{ ...x, id: uid("r"), auteurId: moiId! }, ...s.recettes] }));
      },
      encaisser(id, montant) {
        ecrire("Encaissement", "", `${fcfa(montant)}`, (s) => ({ ...s, recettes: s.recettes.map((r) => (r.id === id ? { ...r, encaisse: Math.min(r.montant, r.encaisse + montant) } : r)) }));
      },
      creerProjet(p) {
        const id = uid("P");
        ecrire("Projet créé", p.nom, `${p.secteur} – budget ${fcfa(p.budget.reduce((s, l) => s + l.montant, 0))}`, (s) => ({ ...s, projets: [...s.projets, { ...p, id, budgetVersion: 1, statut: "actif" }] }));
        return id;
      },
      reviserBudget(projetId, lignes, motif) {
        const p0 = d?.projets.find((p) => p.id === projetId);
        const total = (l: LigneBudget[]) => fcfa(l.reduce((t, x) => t + x.montant, 0));
        ecrire("Budget révisé", d ? nomProjet(d, projetId) : "", motif, (s) => ({ ...s, projets: s.projets.map((p) => (p.id === projetId ? { ...p, budget: lignes, budgetVersion: p.budgetVersion + 1 } : p)) }),
          p0 ? { avant: `Version ${p0.budgetVersion} · ${total(p0.budget)}`, apres: `Version ${p0.budgetVersion + 1} · ${total(lignes)}` } : undefined);
      },
      majProjet(projetId, champs, motif) {
        const p0 = d?.projets.find((p) => p.id === projetId);
        const e = p0 ? ecarts(p0 as unknown as Record<string, unknown>, champs as Record<string, unknown>, LIBELLES_PROJET) : null;
        ecrire("Projet modifié", d ? nomProjet(d, projetId) : "", motif, (s) => ({ ...s, projets: s.projets.map((p) => (p.id === projetId ? { ...p, ...champs } : p)) }), e ?? undefined);
      },
      majEntreprise(champs) {
        const e0 = d?.entreprise;
        // les règles d'alerte sont un objet : on compare leurs réglages un par un
        const plats = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).flatMap(([k, v]) => (k === "regles" && v && typeof v === "object" ? Object.entries(v as Record<string, unknown>).filter(([kk]) => kk !== "destinataires" && kk !== "envoisHebdo").map(([kk, vv]) => [kk, vv]) : [[k, v]])));
        const e = e0 ? ecarts(plats(e0 as unknown as Record<string, unknown>), plats(champs as Record<string, unknown>), LIBELLES_ENTREPRISE) : null;
        ecrire("Paramètres modifiés", d?.entreprise.nom ?? "", e?.cles.length ? e.cles.map((k) => LIBELLES_ENTREPRISE[k] ?? k).join(", ") : Object.keys(champs).join(", "), (s) => ({ ...s, entreprise: { ...s.entreprise, ...champs } }), e?.cles.length ? e : undefined);
      },
      modifierUtilisateur(id, champs) {
        const u0 = d?.utilisateurs.find((x) => x.id === id);
        if (!d || !u0) return "Utilisateur introuvable.";
        if (moi?.role !== "dg") return "Seul le directeur général attribue les rôles.";
        if (id === moi.id && champs.role && champs.role !== "dg") return "Vous ne pouvez pas retirer votre propre rôle de directeur général.";
        const projetsTxt = (v: Utilisateur["projets"]) => (v === "tous" ? "tous" : v.map((pid) => nomProjet(d, pid)).join(", ") || "aucun");
        const avant = `${nomRole(u0.role, d.entreprise.secteur)} · ${u0.fonction} · projets : ${projetsTxt(u0.projets)}`;
        const n = { ...u0, ...champs };
        const apres = `${nomRole(n.role, d.entreprise.secteur)} · ${n.fonction} · projets : ${projetsTxt(n.projets)}`;
        if (avant === apres) return null;
        ecrire("Rôle modifié", u0.nom, "Rôle, fonction ou projets attribués par le DG", (s) => ({ ...s, utilisateurs: s.utilisateurs.map((x) => (x.id === id ? n : x)) }), { avant, apres });
        return null;
      },
      photoUtilisateur(id, photo) {
        const u0 = d?.utilisateurs.find((x) => x.id === id);
        if (!d || !moi || !u0) return "Utilisateur introuvable.";
        if (moi.role !== "dg" && moi.id !== id) return "Seul le directeur général change la photo des autres utilisateurs.";
        if (photo && (!photo.startsWith("data:image/") || photo.length > 400_000)) return "Photo trop lourde ou illisible.";
        if ((u0.photo ?? "") === (photo ?? "")) return null;
        const action = !u0.photo ? "Photo de profil ajoutée" : photo ? "Photo de profil changée" : "Photo de profil retirée";
        // l'image n'entre jamais dans le journal : seulement « avec » ou « sans » photo
        ecrire(action, u0.nom, moi.id === id ? "Par l'utilisateur lui-même" : "Par le directeur général", (s) => ({ ...s, utilisateurs: s.utilisateurs.map((x) => (x.id === id ? { ...x, photo } : x)) }),
          { avant: u0.photo ? "Avec photo" : "Sans photo", apres: photo ? "Avec photo" : "Sans photo" });
        return null;
      },
      async ajouterUtilisateur({ code, ...u }) {
        if (!d) return null;
        if (d.utilisateurs.filter((x) => x.actif).length >= d.entreprise.licence.utilisateursMax) return `Votre licence est limitée à ${d.entreprise.licence.utilisateursMax} utilisateurs actifs.`;
        const codeHash = await hacherCode(code);
        ecrire("Utilisateur créé", u.nom, u.fonction, (s) => ({ ...s, utilisateurs: [...s.utilisateurs, { ...u, codeHash, id: uid("u"), actif: true }] }),
          { apres: `${nomRole(u.role, d.entreprise.secteur)} · projets : ${u.projets === "tous" ? "tous" : u.projets.map((pid) => nomProjet(d, pid)).join(", ") || "aucun"}` });
        return null;
      },
      basculerUtilisateur(id) {
        const u0 = d?.utilisateurs.find((u) => u.id === id);
        ecrire("Accès modifié", u0?.nom ?? "", u0?.actif ? "Accès désactivé" : "Accès réactivé", (s) => ({ ...s, utilisateurs: s.utilisateurs.map((u) => (u.id === id ? { ...u, actif: !u.actif } : u)) }),
          u0 ? { avant: u0.actif ? "Actif" : "Désactivé", apres: u0.actif ? "Désactivé" : "Actif" } : undefined);
      },
      reinitialiser() { sessionStorage.removeItem(CLE_SESSION); setMoiId(null); setD(null); },
      async verifierCodeDe(userId, code) {
        const u = d?.utilisateurs.find((x) => x.id === userId);
        if (!d || !u) return false;
        const cle = `${d.entreprise.id}:${u.id}`;
        if (minutesVerrou(cle)) return false;
        const ok = u.codeHash ? await verifierCode(code, u.codeHash) : u.code === code;
        if (!ok) noterEchec(cle); else effacerEchecs(cle);
        return ok;
      },
      supprimerProfil(id) {
        setP((q) => { const { [id]: _, ...reste } = q.profils; void _; return { actif: q.actif === id ? null : q.actif, profils: reste }; });
        if (d?.entreprise.id === id) { sessionStorage.removeItem(CLE_SESSION); setMoiId(null); }
      },
      modifier(action, objet, detail, f) { ecrire(action, objet, detail, f); },
      partagerFournisseurs(cibles) {
        if (!d || !moi) return 0;
        const source = (d.fournisseurs ?? []).filter((f) => f.actif);
        const cle = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        let total = 0;
        const ajouts: Record<string, number> = {};
        for (const id of cibles) {
          const y = p.profils[id];
          if (!y || id === d.entreprise.id) continue;
          const deja = new Set((y.fournisseurs ?? []).map((f) => cle(f.nom)));
          ajouts[id] = source.filter((f) => !deja.has(cle(f.nom))).length;
          total += ajouts[id];
        }
        setP((q) => ({ ...q, profils: Object.fromEntries(Object.entries(q.profils).map(([id, y]) => {
          if (!ajouts[id]) return [id, y];
          const deja = new Set((y.fournisseurs ?? []).map((f) => cle(f.nom)));
          const copies = source.filter((f) => !deja.has(cle(f.nom))).map((f) => ({ ...f, id: uid("F"), notes: [] }));
          const journal = sceller(y.journal, { id: uid("j"), le: new Date().toISOString(), par: "groupe", action: "Référentiel fournisseurs partagé", objet: d.entreprise.nom, detail: `${copies.length} fournisseur(s) reçus du groupe` }).slice(0, LIMITE_JOURNAL);
          return [id, { ...y, fournisseurs: [...(y.fournisseurs ?? []), ...copies], journal }];
        })) }));
        ecrire("Référentiel fournisseurs partagé", "Groupe", `${total} fournisseur(s) copiés vers ${cibles.length} filiale(s)`, (x) => x);
        return total;
      },
      modifierAgri(action, objet, detail, f) {
        ecrire(action, objet, detail, (x) => f(x, x.agri ?? { ouvriers: [], pointages: [], contrats: [], articles: [], mouvements: [], cahier: [] }));
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, d, moi, moiId, enLigne, lectureSeule]);

  return <Contexte.Provider value={api}>{children}</Contexte.Provider>;
}

export function useStore() {
  const c = useContext(Contexte);
  if (!c) throw new Error("StoreProvider manquant");
  return c;
}
