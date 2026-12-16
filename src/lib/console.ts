// Console Yapithe (intranet du cabinet) : clients, abonnements, clés d'activation, paiements.
// Version actuelle : données enregistrées sur l'appareil du cabinet (clé « ppm-console-v1 »).
// En production : tables abonnements / paiements / admins de supabase/schema.sql, accessibles au seul personnel du cabinet.
import { useEffect, useState } from "react";
import type { Secteur } from "./types";
import { genererCle, normaliser } from "./cles";
import { aujourdhui } from "./calc";

export type FormuleId = "essentiel" | "pro" | "entreprise";
export interface Formule { id: FormuleId; nom: string; utilisateurs: number; prixMensuel: number }
export type StatutAbo = "essai" | "actif" | "suspendu" | "resilie";
export interface Abonnement {
  id: string; cle: string; secteur: Secteur; entreprise: string; contact: string; telephone: string; ville: string;
  formule: FormuleId; debut: string; fin: string; statut: StatutAbo; creeLe: string; activeLe?: string; note?: string;
}
export type Moyen = "mtn_momo" | "orange_money" | "virement" | "especes";
export interface Paiement { id: string; aboId: string; date: string; montant: number; moyen: Moyen; reference: string; mois: number; par: string }
export interface Admin { id: string; nom: string; codeHash: string }
export interface EvenementConsole { id: string; le: string; par: string; action: string; objet: string }
export interface DonneesConsole { admins: Admin[]; formules: Formule[]; abonnements: Abonnement[]; paiements: Paiement[]; journal: EvenementConsole[] }

export const MOYENS: Record<Moyen, string> = { mtn_momo: "MTN Mobile Money", orange_money: "Orange Money", virement: "Virement bancaire", especes: "Espèces" };
export const JOURS_ESSAI = 7;
export const JOURS_GRACE = 7;

// Tarifs indicatifs à ajuster par le cabinet dans l'onglet Formules
const FORMULES_DEFAUT: Formule[] = [
  { id: "essentiel", nom: "Essentiel", utilisateurs: 5, prixMensuel: 25_000 },
  { id: "pro", nom: "Pro", utilisateurs: 15, prixMensuel: 60_000 },
  { id: "entreprise", nom: "Entreprise", utilisateurs: 50, prixMensuel: 150_000 },
];

const CLE = "ppm-console-v1";
const vide = (): DonneesConsole => ({ admins: [], formules: FORMULES_DEFAUT, abonnements: [], paiements: [], journal: [] });
export const lireConsole = (): DonneesConsole => { try { return { ...vide(), ...JSON.parse(localStorage.getItem(CLE) ?? "{}") }; } catch { return vide(); } };
const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const ajouterJours = (iso: string, n: number) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
export const ajouterMois = (iso: string, n: number) => { const x = new Date(iso + "T12:00:00"); x.setMonth(x.getMonth() + n); return x.toISOString().slice(0, 10); };
export const joursAvant = (iso: string) => Math.round((new Date(iso + "T12:00:00").getTime() - new Date(aujourdhui() + "T12:00:00").getTime()) / 86400000);

/** Statut affiché : tient compte de la date de fin et de la période de grâce */
export type Etat = "essai" | "actif" | "a_renouveler" | "grace" | "expire" | "suspendu" | "resilie";
export function etat(a: Abonnement): Etat {
  if (a.statut === "suspendu" || a.statut === "resilie") return a.statut;
  const j = joursAvant(a.fin);
  if (j < -JOURS_GRACE) return "expire";
  if (j < 0) return "grace";
  if (a.statut === "essai") return "essai";
  return j <= 30 ? "a_renouveler" : "actif";
}
export const ETATS: Record<Etat, [string, string]> = {
  essai: ["Essai", "tag-attente"], actif: ["Actif", "tag-ok"], a_renouveler: ["À renouveler", "tag-attente"],
  grace: ["Période de grâce", "tag-rejet"], expire: ["Expiré", "tag-rejet"], suspendu: ["Suspendu", "tag-rejet"], resilie: ["Résilié", ""],
};

/** Lien avec l'application : l'abonnement correspondant à une clé, s'il est géré sur cet appareil */
export function abonnementDeCle(cle: string): Abonnement | undefined {
  const c = normaliser(cle);
  return lireConsole().abonnements.find((a) => a.cle === c);
}
export function formuleDe(id: FormuleId) { return lireConsole().formules.find((f) => f.id === id) ?? FORMULES_DEFAUT[0]; }
export function noterActivation(cle: string, nom: string) {
  const d = lireConsole();
  const c = normaliser(cle);
  const a = d.abonnements.find((x) => x.cle === c);
  if (!a) return;
  a.activeLe = new Date().toISOString();
  d.journal.unshift({ id: uid("e"), le: a.activeLe, par: "application", action: "Profil activé", objet: `${nom} · ${c}` });
  localStorage.setItem(CLE, JSON.stringify(d));
}

export function useConsole() {
  const [d, setD] = useState<DonneesConsole>(lireConsole);
  useEffect(() => { try { localStorage.setItem(CLE, JSON.stringify(d)); } catch { /* stockage plein */ } }, [d]);
  const tracer = (par: string, action: string, objet: string) => (x: DonneesConsole): DonneesConsole => ({ ...x, journal: [{ id: uid("e"), le: new Date().toISOString(), par, action, objet }, ...x.journal].slice(0, 3000) });

  return {
    d,
    creerAdmin(nom: string, codeHash: string) { const a = { id: uid("a"), nom, codeHash }; setD((x) => tracer(nom, "Compte administrateur créé", nom)({ ...x, admins: [...x.admins, a] })); return a.id; },
    creerAbonnement(par: string, v: { entreprise: string; contact: string; telephone: string; ville: string; secteur: Secteur; formule: FormuleId; essai: boolean; mois: number; note?: string }) {
      const debut = aujourdhui();
      const a: Abonnement = { id: uid("ab"), cle: genererCle(v.secteur), secteur: v.secteur, entreprise: v.entreprise, contact: v.contact, telephone: v.telephone, ville: v.ville, formule: v.formule, debut, fin: v.essai ? ajouterJours(debut, JOURS_ESSAI) : ajouterMois(debut, v.mois), statut: v.essai ? "essai" : "actif", creeLe: new Date().toISOString(), note: v.note };
      setD((x) => tracer(par, v.essai ? "Essai ouvert" : "Abonnement créé", `${a.entreprise} · ${a.cle}`)({ ...x, abonnements: [a, ...x.abonnements] }));
      return a;
    },
    encaisser(par: string, aboId: string, p: { montant: number; moyen: Moyen; reference: string; mois: number; date: string }) {
      setD((x) => {
        const a = x.abonnements.find((y) => y.id === aboId);
        if (!a) return x;
        const depart = a.fin > aujourdhui() && a.statut !== "essai" ? a.fin : aujourdhui();
        const nv = { ...a, fin: ajouterMois(depart, p.mois), statut: "actif" as const };
        return tracer(par, "Paiement enregistré", `${a.entreprise} · ${p.montant.toLocaleString("fr-FR")} F CFA · ${MOYENS[p.moyen]} · réf. ${p.reference || "—"}`)({
          ...x, abonnements: x.abonnements.map((y) => (y.id === aboId ? nv : y)), paiements: [{ id: uid("pay"), aboId, par, ...p }, ...x.paiements],
        });
      });
    },
    changerStatut(par: string, aboId: string, statut: StatutAbo) {
      setD((x) => {
        const a = x.abonnements.find((y) => y.id === aboId);
        if (!a) return x;
        const lib = { suspendu: "Abonnement suspendu", resilie: "Abonnement résilié", actif: "Abonnement réactivé", essai: "Essai rétabli" }[statut];
        return tracer(par, lib, a.entreprise)({ ...x, abonnements: x.abonnements.map((y) => (y.id === aboId ? { ...y, statut } : y)) });
      });
    },
    changerFormule(par: string, f: Formule) { setD((x) => tracer(par, "Formule modifiée", `${f.nom} · ${f.utilisateurs} utilisateurs · ${f.prixMensuel.toLocaleString("fr-FR")} F CFA/mois`)({ ...x, formules: x.formules.map((y) => (y.id === f.id ? f : y)) })); },
    exemples(par: string) {
      const t = aujourdhui();
      const mk = (entreprise: string, contact: string, telephone: string, ville: string, secteur: Secteur, formule: FormuleId, debut: string, fin: string, statut: StatutAbo): Abonnement => ({ id: uid("ab"), cle: genererCle(secteur), secteur, entreprise, contact, telephone, ville, formule, debut, fin, statut, creeLe: debut + "T09:00:00.000Z", activeLe: statut === "essai" ? undefined : debut + "T10:00:00.000Z" });
      const ab = [
        mk("Exemple BTP Centre SARL", "M. Exemple", "+237 600 00 00 01", "Yaoundé", "BTP", "pro", ajouterMois(t, -10), ajouterMois(t, 2), "actif"),
        mk("Exemple Bâtiment Littoral", "Mme Exemple", "+237 600 00 00 02", "Douala", "BTP", "essentiel", ajouterMois(t, -11), ajouterJours(t, 12), "actif"),
        mk("Exemple Agro Plateaux", "M. Exemple", "+237 600 00 00 03", "Bafoussam", "AGRI", "essentiel", ajouterJours(t, -3), ajouterJours(t, 4), "essai"),
        mk("Exemple Ferme du Sud", "Mme Exemple", "+237 600 00 00 04", "Ebolowa", "AGRI", "pro", ajouterMois(t, -13), ajouterJours(t, -4), "actif"),
      ];
      const pay: Paiement[] = [
        { id: uid("pay"), aboId: ab[0].id, date: ajouterMois(t, -10), montant: 60_000 * 12, moyen: "virement", reference: "VIR-EXEMPLE-01", mois: 12, par },
        { id: uid("pay"), aboId: ab[1].id, date: ajouterMois(t, -11), montant: 25_000 * 12, moyen: "mtn_momo", reference: "MP-EXEMPLE-02", mois: 12, par },
        { id: uid("pay"), aboId: ab[3].id, date: ajouterMois(t, -13), montant: 60_000 * 12, moyen: "orange_money", reference: "OM-EXEMPLE-03", mois: 12, par },
      ];
      setD((x) => tracer(par, "Données d'exemple chargées", "4 abonnements fictifs")({ ...x, abonnements: [...ab, ...x.abonnements], paiements: [...pay, ...x.paiements] }));
    },
    tracer: (par: string, action: string, objet: string) => setD((x) => tracer(par, action, objet)(x)),
  };
}

/** Lien avec l'application : l'entreprise a été supprimée à sa demande (abonnement résilié, trace sans données personnelles) */
export function noterSuppression(cle: string, nom: string) {
  try {
    const d = lireConsole();
    const c = normaliser(cle || "");
    const a = c ? d.abonnements.find((x) => x.cle === c) : undefined;
    if (a) a.statut = "resilie";
    d.journal.unshift({ id: uid("e"), le: new Date().toISOString(), par: "application", action: "Entreprise supprimée à sa demande", objet: `${nom}${c ? " · " + c : ""} · données restituées puis effacées` });
    localStorage.setItem("ppm-console-v1", JSON.stringify(d));
  } catch { /* console absente de cet appareil */ }
}
