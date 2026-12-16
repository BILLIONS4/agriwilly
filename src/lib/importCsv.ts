// Import de données au format CSV :
// - BTP : devis (Material_Cost, Labor_Cost, Profit_Rate, Discount_or_Markup, Policy_Reason, Total_Estimate) → un chantier par devis
// - Agriculture : exploitations (Farm_ID, Crop_Type, Farm_Area(acres), Fertilizer_Used(tons), Pesticide_Used(kg), Yield(tons)…) → une campagne par culture
import type { Projet, Unite, LigneBudget, Depense, Avancement, Poste } from "./types";

export type Ligne = Record<string, string>;

/** Lecture CSV : séparateur « , » ou « ; », guillemets, BOM */
export function lireCsv(texte: string): { colonnes: string[]; lignes: Ligne[] } {
  const t = texte.replace(/^﻿/, "");
  const premiere = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = (premiere.match(/;/g)?.length ?? 0) > (premiere.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", guill = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guill) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') guill = false;
      else cell += c;
    } else if (c === '"') guill = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  const colonnes = (rows.shift() ?? []).map((x) => x.trim());
  return { colonnes, lignes: rows.map((r) => Object.fromEntries(colonnes.map((c, i) => [c, (r[i] ?? "").trim()]))) };
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
/** Valeur d'une colonne, quel que soit l'intitulé exact (anglais ou français) */
const champ = (l: Ligne, ...noms: string[]) => { const k = Object.keys(l).find((c) => noms.some((n) => norm(c).startsWith(norm(n)))); return k ? l[k] : ""; };
const nombre = (s: string) => Number(String(s).replace(/\s/g, "").replace(",", ".")) || 0;

export type TypeFichier = "BTP" | "AGRI" | null;
export function detecter(colonnes: string[]): TypeFichier {
  const c = colonnes.map(norm);
  if (c.some((x) => x.startsWith("materialcost") || x.startsWith("coutmateriaux")) && c.some((x) => x.startsWith("laborcost") || x.startsWith("coutmaindoeuvre"))) return "BTP";
  if (c.some((x) => x.startsWith("croptype") || x === "culture") && c.some((x) => x.startsWith("farmarea") || x.startsWith("surface"))) return "AGRI";
  return null;
}

const plus = (d: string, j: number) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + j); return x.toISOString().slice(0, 10); };
const arrondi = (n: number) => Math.round(n / 1000) * 1000;

// ═══════════ BTP ═══════════
/** Découpage standard d'un devis de bâtiment en lots : [lot, part du devis, part de matériaux du lot, début (j), durée (j)] */
const LOTS_BTP: [string, number, number, number][] = [
  ["Terrassement", 0.07, 0, 20], ["Fondations", 0.17, 20, 40], ["Gros œuvre", 0.36, 60, 110],
  ["Charpente et toiture", 0.13, 150, 45], ["Lots techniques", 0.12, 170, 60], ["Finitions", 0.15, 200, 70],
];
export const CLIENT_BTP: [RegExp, string][] = [
  [/repeat|loyal/i, "Client fidèle (remise de fidélité)"], [/new/i, "Nouveau client à fort potentiel"], [/strategic/i, "Client stratégique (prix spécial)"],
  [/risk/i, "Projet à risques (marge majorée)"], [/market|competitive/i, "Marché concurrentiel (prix serré)"],
];
export interface Devis { materiaux: number; mainOeuvre: number; marge: number; remise: number; total: number; motif: string }
export function devisDe(l: Ligne, mult: number): Devis {
  return {
    materiaux: nombre(champ(l, "Material_Cost", "cout_materiaux", "materiaux")) * mult,
    mainOeuvre: nombre(champ(l, "Labor_Cost", "cout_main", "main_oeuvre")) * mult,
    marge: nombre(champ(l, "Profit_Rate", "taux_marge", "marge")),
    remise: nombre(champ(l, "Discount_or_Markup", "remise")) * mult,
    total: nombre(champ(l, "Total_Estimate", "total")) * mult,
    motif: champ(l, "Policy_Reason", "motif"),
  };
}
let seq = 0;
const nid = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
/** Un devis → un chantier : budget par lot (matériaux, matériel, transport, main-d'œuvre), marché = total du devis */
export function chantierDeDevis(v: Devis, o: { id?: string; nom: string; lieu: string; client?: string; debut: string; responsableId: string; idUnite?: (i: number) => string }): Projet {
  const unites: Unite[] = LOTS_BTP.map(([nom, , dec, duree], i) => ({ id: o.idUnite ? o.idUnite(i) : nid("l"), nom, quantite: 0, uniteMesure: "forfait", debutPrevu: plus(o.debut, dec), finPrevue: plus(o.debut, dec + duree) }));
  const budget: LigneBudget[] = unites.flatMap((u, i) => {
    const part = LOTS_BTP[i][1];
    const lignes: [Poste, number][] = [
      ["materiaux", v.materiaux * part * 0.82], ["materiel", v.materiaux * part * 0.1], ["transport", v.materiaux * part * 0.08], ["main_oeuvre", v.mainOeuvre * part],
    ];
    return lignes.filter(([, m]) => m > 0).map(([poste, m]) => ({ id: `${u.id}-${poste}`, uniteId: u.id, poste, libelle: { materiaux: "Matériaux", materiel: "Matériel et carburant", transport: "Transport", main_oeuvre: "Main-d'œuvre" }[poste as "materiaux"], montant: arrondi(m) }));
  });
  const client = o.client ?? CLIENT_BTP.find(([re]) => re.test(v.motif))?.[1] ?? "Client";
  const fin = plus(o.debut, 270);
  return { id: o.id ?? nid("P"), secteur: "BTP", nom: o.nom, lieu: o.lieu, client, debutPrevu: o.debut, finPrevue: fin, responsableId: o.responsableId, montantMarche: arrondi(v.total), avenants: 0, margeVisee: v.marge || 15, unites, budget, budgetVersion: 1, statut: "actif" };
}

// ═══════════ Agriculture ═══════════
export const CULTURES: Record<string, { nom: string; prix: number }> = {
  cotton: { nom: "Coton", prix: 300 }, carrot: { nom: "Carotte", prix: 350 }, sugarcane: { nom: "Canne à sucre", prix: 40 }, rice: { nom: "Riz", prix: 450 },
  wheat: { nom: "Blé", prix: 300 }, maize: { nom: "Maïs", prix: 250 }, tomato: { nom: "Tomate", prix: 300 }, potato: { nom: "Pomme de terre", prix: 350 },
  soybean: { nom: "Soja", prix: 400 }, barley: { nom: "Orge", prix: 280 },
};
const SAISONS: Record<string, string> = { kharif: "saison des pluies", rabi: "saison sèche", zaid: "contre-saison" };
const SOLS: Record<string, string> = { clay: "argileux", loamy: "limoneux", peaty: "tourbeux", sandy: "sableux", silty: "limono-argileux" };
const IRRIG: Record<string, string> = { drip: "goutte-à-goutte", flood: "submersion", manual: "arrosage manuel", "rain-fed": "pluvial", sprinkler: "aspersion" };
/** Prix indicatifs utilisés pour chiffrer les quantités du fichier */
export const PRIX_AGRI = { engraisTonne: 440_000, pesticideKg: 6_500, mainOeuvreHa: 25_000, eauM3: 20, transportKg: 10 };
export const ACRE_HA = 0.404686;

export interface Exploitation { id: string; culture: string; cultureNom: string; ha: number; engraisT: number; pesticideKg: number; recolteKg: number; eauM3: number; saison: string; sol: string; irrigation: string; prix: number }
export function exploitationDe(l: Ligne, i: number): Exploitation {
  const brut = champ(l, "Crop_Type", "culture").trim();
  const c = CULTURES[brut.toLowerCase()];
  const acres = nombre(champ(l, "Farm_Area(acres)", "Farm_Area", "surface_acres"));
  const ha = champ(l, "surface_ha") ? nombre(champ(l, "surface_ha")) : acres * ACRE_HA;
  return {
    id: champ(l, "Farm_ID", "id") || `F${String(i + 1).padStart(3, "0")}`, culture: brut.toLowerCase(), cultureNom: c?.nom ?? brut, ha: Math.round(ha * 100) / 100,
    engraisT: nombre(champ(l, "Fertilizer_Used(tons)", "Fertilizer", "engrais")), pesticideKg: nombre(champ(l, "Pesticide_Used(kg)", "Pesticide", "pesticide")),
    recolteKg: nombre(champ(l, "Yield(tons)", "Yield", "rendement", "recolte")) * 1000, eauM3: nombre(champ(l, "Water_Usage", "eau")),
    saison: SAISONS[champ(l, "Season", "saison").toLowerCase()] ?? champ(l, "Season", "saison"), sol: SOLS[champ(l, "Soil_Type", "sol").toLowerCase()] ?? champ(l, "Soil_Type", "sol"),
    irrigation: IRRIG[champ(l, "Irrigation_Type", "irrigation").toLowerCase()] ?? champ(l, "Irrigation_Type", "irrigation"), prix: c?.prix ?? 250,
  };
}
/** Exploitations → campagnes (une par culture), parcelles = exploitations ; si recoltees : dépenses réelles et récoltes enregistrées */
export function campagnesDe(ex: Exploitation[], o: { responsableId: string; auteurId: string; debut: string; fin: string; recoltees: boolean; prefixe?: string }) {
  const projets: Projet[] = []; const depenses: Depense[] = []; const avancements: Avancement[] = [];
  const parCulture = new Map<string, Exploitation[]>();
  ex.forEach((e) => parCulture.set(e.cultureNom, [...(parCulture.get(e.cultureNom) ?? []), e]));
  let k = 0;
  for (const [culture, liste] of parCulture) {
    const pid = (o.prefixe ?? "PI") + (++k) + nid("");
    const unites: Unite[] = liste.map((e) => ({ id: `${pid}-${e.id}`, nom: `${e.id} · ${e.saison}`, culture, quantite: e.ha, uniteMesure: "ha", rendementPrevuKgHa: e.ha ? Math.round(e.recolteKg / e.ha) : 0, debutPrevu: o.debut, finPrevue: o.fin }));
    const budget: LigneBudget[] = [];
    liste.forEach((e, i) => {
      const u = unites[i].id;
      const l: [Poste, string, number][] = [
        ["materiaux", `Engrais ${e.engraisT.toLocaleString("fr-FR")} t et pesticides ${e.pesticideKg.toLocaleString("fr-FR")} kg`, e.engraisT * PRIX_AGRI.engraisTonne + e.pesticideKg * PRIX_AGRI.pesticideKg],
        ["main_oeuvre", "Main-d'œuvre", e.ha * PRIX_AGRI.mainOeuvreHa],
        ["materiel", `Irrigation (${e.irrigation})`, e.irrigation === "pluvial" ? 0 : e.eauM3 * PRIX_AGRI.eauM3],
        ["transport", "Transport de la récolte", e.recolteKg * PRIX_AGRI.transportKg],
      ];
      l.filter(([, , m]) => m > 0).forEach(([poste, libelle, m]) => {
        budget.push({ id: `${u}-${poste}`, uniteId: u, poste, libelle, montant: arrondi(m) });
        if (o.recoltees) depenses.push({ id: `${u}-d-${poste}`, projetId: pid, uniteId: u, poste, libelle: `${libelle} – ${e.id}`, fournisseur: poste === "materiaux" ? "Fournisseur d'intrants" : poste === "main_oeuvre" ? "Équipe interne" : "Prestataire", montant: arrondi(m), date: plus(o.debut, poste === "transport" ? 150 : 30 + i % 40), paiement: "banque", auteurId: o.auteurId, statut: "validee", validations: [{ par: o.responsableId, le: plus(o.debut, 31) + "T10:00:00", niveau: "controleur" }], creeLe: plus(o.debut, 30) + "T09:00:00", nature: poste === "materiaux" ? "achat" : poste === "main_oeuvre" ? "salaire" : poste === "transport" ? "transport_mat" : "location_materiel", numeroFacture: `IMP-${e.id}-${poste.slice(0, 3).toUpperCase()}` });
      });
      if (o.recoltees) avancements.push({ id: `${u}-av`, projetId: pid, uniteId: u, pourcentage: 100, stade: "Récolte terminée", recolteKg: Math.round(e.recolteKg), perteKg: 0, note: `Sol ${e.sol} · irrigation : ${e.irrigation} · eau ${Math.round(e.eauM3).toLocaleString("fr-FR")} m³`, date: plus(o.fin, -5), auteurId: o.auteurId, statut: "validee", validePar: o.responsableId });
    });
    projets.push({ id: pid, secteur: "AGRI", nom: `${culture} – exploitations importées`, lieu: `${liste.length} exploitation${liste.length > 1 ? "s" : ""}`, client: "Vente au marché", debutPrevu: o.debut, finPrevue: o.fin, responsableId: o.responsableId, prixVenteKg: liste[0].prix, margeVisee: 20, unites, budget, budgetVersion: 1, statut: o.recoltees ? "termine" : "actif" });
  }
  return { projets, depenses, avancements };
}
