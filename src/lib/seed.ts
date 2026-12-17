// Données de démonstration (entreprise et personnes fictives)
import { construireFiliere } from "./filiere";
import type { Donnees, Projet, Depense, Avancement, Recette, Poste, Unite, LigneBudget, Secteur, DonneesAgri, Ouvrier, Pointage, Contrat, Article, MouvementStock, NoteCulture, Incident, ParcelleFonciere, StatutFoncier, Equipe, Bareme, ChargeIndirecte, Avance, Accident, Client, Livraison, Inventaire, Role, Volet, Destinataire, ReglesAlerte } from "./types";
import { REGLES_DEFAUT } from "./types";
import { versGps, centre as centrePoly } from "./foncier";
import { CLES_DEMO } from "./cles";
import { lireCsv, exploitationDe, campagnesDe } from "./importCsv";
import { scellerTout } from "./sceau";
import { CSV_AGRI } from "./fichierAgri";
import { VILLES, type Prospect, type ActionCommerciale, type TypeAction } from "./prospection";

// Étapes de culture par défaut : définies avec les filières, reprises ici pour les modules qui les importent encore
export { STADES_AGRI } from "./filiere";

export const POSTES: Record<Poste, string> = {
  main_oeuvre: "Main-d'œuvre",
  materiaux: "Matériaux / intrants",
  materiel: "Matériel et carburant",
  sous_traitance: "Sous-traitance",
  transport: "Transport",
  frais_generaux: "Frais généraux",
};

let n = 0;
const id = (p: string) => `${p}${(++n).toString(36)}`;
// générateur pseudo-aléatoire stable (les données de démo sont toujours les mêmes)
let graine = 42;
const alea = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);

const LIBELLES: Record<"BTP" | "AGRI", Partial<Record<Poste, string[]>>> = {
  BTP: {
    materiaux: ["Ciment CPJ 42,5 (sacs)", "Fer à béton HA12", "Sable et gravier", "Parpaings de 15", "Tôles bac alu", "Carreaux et colle"],
    main_oeuvre: ["Paie des journaliers", "Maçons – tâcheronnage", "Ferrailleurs – semaine"],
    materiel: ["Location bétonnière", "Carburant camion benne", "Location échafaudage"],
    sous_traitance: ["Électricien – acompte", "Plombier – acompte", "Menuisier – acompte"],
    transport: ["Transport des matériaux"],
  },
  AGRI: {
    materiaux: ["Semences certifiées", "Engrais NPK 20-10-10", "Urée 46 %", "Herbicide", "Fongicide", "Insecticide"],
    main_oeuvre: ["Sarclage – journaliers", "Défrichage – tâcherons", "Récolte – journaliers"],
    materiel: ["Location motopompe", "Carburant motopompe", "Labour au tracteur"],
    transport: ["Transport vers le marché"],
  },
};
const FOURN: Record<"BTP" | "AGRI", string[]> = {
  BTP: ["Quincaillerie du Centre", "Dépôt Mvan Matériaux", "Ets Kamga & Fils", "Équipe interne", "Transports Ndi"],
  AGRI: ["AgroIntrants Yaoundé", "Coopérative de Mbankomo", "Équipe interne", "Ets Phyto Plus", "Transports Ndi"],
};

// Justificatif de démonstration : un reçu dessiné en SVG (les vraies saisies portent une photo)
export function recu(libelle: string, montant: number, fournisseur: string, date: string) {
  const e = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320" viewBox="0 0 240 320"><rect width="240" height="320" fill="#f3efe6"/><rect x="18" y="16" width="204" height="290" fill="#fffdf8" stroke="#d8d0c0"/><text x="120" y="48" font-family="monospace" font-size="13" text-anchor="middle" font-weight="bold">${e(fournisseur).slice(0, 24)}</text><text x="120" y="66" font-family="monospace" font-size="10" text-anchor="middle" fill="#666">REÇU N° ${Math.abs(montant % 9973)}</text><line x1="34" y1="80" x2="206" y2="80" stroke="#bbb" stroke-dasharray="3 3"/><text x="34" y="104" font-family="monospace" font-size="11">${e(libelle).slice(0, 26)}</text><text x="34" y="126" font-family="monospace" font-size="10" fill="#666">${date}</text><line x1="34" y1="236" x2="206" y2="236" stroke="#bbb" stroke-dasharray="3 3"/><text x="34" y="262" font-family="monospace" font-size="12" font-weight="bold">TOTAL</text><text x="206" y="262" font-family="monospace" font-size="12" font-weight="bold" text-anchor="end">${montant.toLocaleString("fr-FR")} F</text><ellipse cx="160" cy="200" rx="34" ry="20" fill="none" stroke="#3b5fa8" stroke-width="2" opacity=".6" transform="rotate(-12 160 200)"/><text x="160" y="204" font-family="monospace" font-size="9" fill="#3b5fa8" text-anchor="middle" opacity=".8" transform="rotate(-12 160 200)">PAYÉ</text></svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

function budgetUnite(uniteId: string, total: number, repartition: Partial<Record<Poste, number>>): LigneBudget[] {
  return Object.entries(repartition).map(([poste, part]) => ({
    id: id("b"), uniteId, poste: poste as Poste, libelle: POSTES[poste as Poste], montant: Math.round((total * (part ?? 0)) / 1000) * 1000,
  }));
}

function dateEntre(a: string, b: string) {
  const t = new Date(a).getTime() + alea() * (new Date(b).getTime() - new Date(a).getTime());
  return new Date(t).toISOString().slice(0, 10);
}

function depensesUnite(p: Projet, u: Unite, montant: number, de: string, a: string, auteurId: string, attente = 0): Depense[] {
  const lignes = p.budget.filter((l) => l.uniteId === u.id);
  const total = lignes.reduce((s, l) => s + l.montant, 0);
  const out: Depense[] = [];
  for (const l of lignes) {
    let reste = Math.round((montant * l.montant) / total / 1000) * 1000;
    const libs = LIBELLES[p.secteur][l.poste] ?? [POSTES[l.poste]];
    while (reste > 0) {
      const m = reste <= 250_000 ? reste : Math.round((reste * (0.35 + alea() * 0.5)) / 5000) * 5000;
      reste -= m;
      const date = dateEntre(de, a);
      const lib = libs[Math.floor(alea() * libs.length)];
      out.push({
        id: id("d"), projetId: p.id, uniteId: u.id, poste: l.poste, libelle: lib,
        fournisseur: FOURN[p.secteur][Math.floor(alea() * FOURN[p.secteur].length)], montant: m, date,
        paiement: alea() < 0.45 ? "especes" : alea() < 0.6 ? "mobile_money" : "banque", auteurId, statut: "validee", photo: recu(lib, m, "Reçu fournisseur", date),
        validations: [{ par: "u2", le: date + "T17:00:00", niveau: "controleur" }], creeLe: date + "T10:00:00",
      });
    }
  }
  for (let i = 0; i < attente; i++) {
    const l = lignes[i % lignes.length];
    const libs = LIBELLES[p.secteur][l.poste] ?? [POSTES[l.poste]];
    out.push({
      id: id("d"), projetId: p.id, uniteId: u.id, poste: l.poste, libelle: libs[i % libs.length], fournisseur: FOURN[p.secteur][i % 3],
      montant: [185000, 420000, 760000, 1350000][i % 4], date: "2026-12-0" + (6 + (i % 3)), paiement: "especes", auteurId,
      photo: recu(libs[i % libs.length], [185000, 420000, 760000, 1350000][i % 4], FOURN[p.secteur][i % 3], "2026-12-0" + (6 + (i % 3))),
      statut: "en_attente", validations: [], creeLe: "2026-12-0" + (6 + (i % 3)) + "T09:30:00",
    });
  }
  return out;
}

const jours = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
const plus = (d: string, j: number) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + j); return x.toISOString().slice(0, 10); };

export function donneesDemo(secteur: Secteur): Donnees {
  n = 0; graine = secteur === "BTP" ? 42 : 7;
  const AGRI_REP = { materiaux: 0.4, main_oeuvre: 0.38, materiel: 0.14, transport: 0.08 };

  // lots : [nom, budget, m², décalage début (jours), durée (jours)]
  // Chaque chantier de démonstration reprend un devis du fichier « construction_estimates.csv » (montants en milliers de F CFA) :
  // coût matériaux et coût main-d'œuvre → budget, taux de marge → marge visée, total du devis → montant du marché.
  const ech: Record<string, number> = {};
  const mkBtp = (pid: string, nom: string, lieu: string, client: string, debut: string, fin: string, dv: [number, number, number, number], lots: [string, number, number, number, number][], resp: string): Projet => {
    const [mat, mo, marge, total] = dv.map((x, i) => (i === 2 ? x : x * 1000)) as [number, number, number, number];
    const ancien = lots.reduce((t, l) => t + l[1], 0);
    ech[pid] = (mat + mo) / ancien; // les dépenses de démonstration suivent la taille du devis
    const unites: Unite[] = lots.map(([nomLot, , m2, dec, duree]) => ({ id: id("l"), nom: nomLot, quantite: m2, uniteMesure: m2 ? "m²" : "forfait", debutPrevu: plus(debut, dec), finPrevue: plus(debut, dec + duree) }));
    const budget = unites.flatMap((u, i) => { const w = lots[i][1] / ancien; return budgetUnite(u.id, (mat + mo) * w, { materiaux: (mat / (mat + mo)) * 0.62, materiel: (mat / (mat + mo)) * 0.12, transport: (mat / (mat + mo)) * 0.08, sous_traitance: (mat / (mat + mo)) * 0.18, main_oeuvre: mo / (mat + mo) }); });
    return { id: pid, secteur: "BTP", nom, lieu, client, debutPrevu: debut, finPrevue: fin, responsableId: resp, montantMarche: Math.round(total / 1000) * 1000, avenants: 0, margeVisee: marge, unites, budget, budgetVersion: 1, statut: "actif" };
  };
  // parcelles : [nom, culture, ha, rendement kg/ha, budget]
  const mkAgri = (pid: string, nom: string, lieu: string, client: string, debut: string, fin: string, prix: number, parcelles: [string, string, number, number, number][], resp: string): Projet => {
    const unites: Unite[] = parcelles.map(([nomP, culture, ha, rdt]) => ({ id: id("p"), nom: nomP, culture, quantite: ha, uniteMesure: "ha", rendementPrevuKgHa: rdt, debutPrevu: debut, finPrevue: fin }));
    const budget = unites.flatMap((u, i) => budgetUnite(u.id, parcelles[i][4], AGRI_REP));
    return { id: pid, secteur: "AGRI", nom, lieu, client, debutPrevu: debut, finPrevue: fin, responsableId: resp, prixVenteKg: prix, margeVisee: 20, unites, budget, budgetVersion: 1, statut: "actif" };
  };

  const depenses: Depense[] = [];
  const avancements: Avancement[] = [];
  const av = (p: Projet, ui: number, pctv: number, date: string, extra: Partial<Avancement> = {}) =>
    avancements.push({ id: id("a"), projetId: p.id, uniteId: p.unites[ui].id, pourcentage: pctv, note: extra.note ?? "Constat sur site", date, auteurId: p.responsableId, statut: "validee", validePar: "u2", photo: extra.photo, ...extra });
  let projets: Projet[]; let recettes: Recette[]; let entreprise: Donnees["entreprise"]; let utilisateurs: Donnees["utilisateurs"]; let journal: Donnees["journal"];

  if (secteur === "BTP") {
    const p1 = mkBtp("P1", "Villa R+1", "Odza, Yaoundé", "M. et Mme Ateba (client fidèle)", "2026-06-01", "2027-02-28", [21111, 24096, 25, 52025.75], [
      ["Terrassement", 4_000_000, 0, 0, 20], ["Fondations", 8_000_000, 0, 20, 40], ["Gros œuvre", 15_000_000, 280, 60, 110], ["Charpente et toiture", 6_000_000, 160, 150, 45], ["Électricité et plomberie", 6_000_000, 0, 170, 60], ["Finitions", 6_000_000, 280, 200, 70],
    ], "u3");
    const p2 = mkBtp("P2", "Immeuble R+2", "Bastos, Yaoundé", "SCI Les Palmiers (client fidèle)", "2026-03-01", "2027-06-30", [49947, 29641, 30, 109165.4], [
      ["Terrassement", 7_000_000, 0, 0, 30], ["Fondations", 16_000_000, 0, 30, 60], ["Gros œuvre", 38_000_000, 900, 90, 200], ["Toiture et étanchéité", 10_000_000, 320, 290, 60], ["Lots techniques", 14_000_000, 0, 260, 140], ["Finitions", 13_000_000, 900, 340, 140],
    ], "u3");
    const p5 = mkBtp("P5", "Réhabilitation école publique", "Soa", "Commune de Soa (client stratégique)", "2026-09-01", "2027-01-31", [14903, 11060, 25, 27940.75], [
      ["Démolition et curage", 2_500_000, 0, 0, 20], ["Maçonnerie et enduits", 9_000_000, 420, 20, 60], ["Toiture", 6_500_000, 380, 60, 40], ["Menuiseries et peinture", 6_000_000, 420, 90, 60],
    ], "u6");
    projets = [p1, p2, p5];
    // dépenses et avancements datés dans la période de chaque lot (début réel parfois en retard)
    const min = (a: string, b: string) => (a < b ? a : b);
    const charger = (p: Projet, avs: number[], deps: number[], auteur: string, attenteLot = -1) =>
      p.unites.forEach((u, i) => {
        const debut = plus(u.debutPrevu, i % 3 === 1 ? 9 : 1);
        const fin100 = plus(u.finPrevue, i % 2 ? 8 : -1);
        const finDep = min(avs[i] === 100 ? fin100 : "2026-12-04", "2026-12-04");
        if (deps[i]) depenses.push(...depensesUnite(p, u, Math.round((deps[i] * ech[p.id]) / 5000) * 5000, debut, finDep, auteur, i === attenteLot ? 3 : 0));
        if (avs[i]) {
          const milieu = plus(debut, Math.max(3, Math.round(jours(debut, finDep) / 2)));
          if (avs[i] > 30) av(p, i, Math.round(avs[i] / 2), min(milieu, "2026-11-20"));
          av(p, i, avs[i], avs[i] === 100 ? fin100 : "2026-11-28");
        }
      });
    charger(p1, [100, 100, 70, 20, 10, 0], [4_600_000, 9_400_000, 12_900_000, 1_900_000, 1_000_000, 0], "u3", 2);
    charger(p2, [100, 100, 55, 0, 5, 0], [6_800_000, 15_200_000, 20_400_000, 0, 600_000, 0], "u3");
    charger(p5, [100, 80, 30, 0], [2_600_000, 7_600_000, 2_400_000, 0], "u6", 1);
    avancements.push({ id: id("a"), projetId: "P1", uniteId: p1.unites[3].id, pourcentage: 35, note: "Charpente posée sur la moitié du bâtiment", date: "2026-12-07", auteurId: "u3", statut: "en_attente" });
    recettes = [
      { id: id("r"), projetId: "P1", type: "avance", libelle: "Avance de démarrage (20 %)", montant: 10_400_000, encaisse: 10_400_000, date: "2026-06-02", auteurId: "u2" },
      { id: id("r"), projetId: "P1", type: "decompte", libelle: "Décompte n° 1", montant: 9_000_000, encaisse: 6_000_000, date: "2026-10-05", echeance: "2026-11-05", auteurId: "u2" },
      { id: id("r"), projetId: "P2", type: "avance", libelle: "Avance de démarrage (20 %)", montant: 24_000_000, encaisse: 24_000_000, date: "2026-03-03", auteurId: "u2" },
      { id: id("r"), projetId: "P2", type: "decompte", libelle: "Décompte n° 1", montant: 18_000_000, encaisse: 18_000_000, date: "2026-07-01", echeance: "2026-08-01", auteurId: "u2" },
      { id: id("r"), projetId: "P2", type: "decompte", libelle: "Décompte n° 2", montant: 12_000_000, encaisse: 0, date: "2026-11-02", echeance: "2026-12-02", auteurId: "u2" },
      { id: id("r"), projetId: "P5", type: "avance", libelle: "Avance de démarrage (15 %)", montant: 4_200_000, encaisse: 4_200_000, date: "2026-09-02", auteurId: "u2" },
      { id: id("r"), projetId: "P5", type: "decompte", libelle: "Décompte n° 1", montant: 7_500_000, encaisse: 7_500_000, date: "2026-11-10", echeance: "2026-12-10", auteurId: "u2" },
    ];
    entreprise = { id: "E-BTP", secteur: "BTP", nom: "Bâtir Plus SARL", ville: "Yaoundé", devise: "F CFA", seuilDoubleValidation: 1_000_000, seuilEcartOrange: 5, seuilEcartRouge: 10, seuilIpcRouge: 0.9, licence: { secteur: "BTP", utilisateursMax: 25, fin: "2027-12-31", cle: CLES_DEMO.BTP } };
    utilisateurs = UTILISATEURS_DEMO.BTP.map((u) => ({ ...u }));
    journal = [
      { id: id("j"), le: "2026-12-07T09:40:00", par: "u3", action: "Avancement déclaré", objet: "Villa R+1", detail: "Charpente et toiture : 35 %" },
      { id: id("j"), le: "2026-12-06T09:30:00", par: "u3", action: "Dépense saisie", objet: "Villa R+1", detail: "En attente de validation" },
    ];
  } else {
    const p3 = mkAgri("P3", "Maïs – campagne 2026 B", "Mbankomo", "Coopérative de Mbankomo", "2026-08-15", "2027-01-15", 300, [
      ["Parcelle A", "Maïs", 3, 3000, 1_900_000], ["Parcelle B", "Maïs", 2, 3000, 1_300_000],
    ], "u4");
    const p4 = mkAgri("P4", "Tomate – saison sèche", "Mbankomo", "Grossistes du marché Mfoundi", "2026-07-01", "2026-12-31", 200, [
      ["Parcelle 1", "Tomate", 1.5, 20000, 4_000_000],
    ], "u4");
    const p6 = mkAgri("P6", "Manioc – campagne 2026", "Mbankomo", "Transformatrice de Mfou", "2026-04-01", "2027-03-31", 90, [
      ["Parcelle Nord", "Manioc", 2, 18000, 1_400_000], ["Parcelle Sud", "Manioc", 1, 18000, 700_000],
    ], "u7");
    projets = [p3, p4, p6];
    p3.unites.forEach((u, i) => { depenses.push(...depensesUnite(p3, u, i === 0 ? 1_050_000 : 700_000, "2026-08-22", "2026-12-03", "u4", i === 0 ? 1 : 0)); av(p3, i, 25, i === 0 ? "2026-09-10" : "2026-09-24", { stade: "Semis / plantation", note: "Semis réalisé" }); av(p3, i, 50, "2026-11-25", { stade: "Entretien / sarclage", note: "Deuxième sarclage" }); });
    depenses.push(...depensesUnite(p4, p4.unites[0], 3_650_000, "2026-06-28", "2026-12-02", "u4"));
    av(p4, 0, 50, "2026-09-01", { stade: "Entretien / sarclage" });
    av(p4, 0, 90, "2026-11-15", { stade: "Récolte en cours", recolteKg: 11000, perteKg: 1900, note: "Première vague de récolte" });
    av(p4, 0, 90, "2026-12-05", { stade: "Récolte en cours", recolteKg: 7500, perteKg: 2300, note: "Pourriture : transport retardé" });
    p6.unites.forEach((u, i) => { depenses.push(...depensesUnite(p6, u, i === 0 ? 780_000 : 360_000, "2026-04-03", "2026-12-01", "u7", i === 0 ? 2 : 0)); av(p6, i, 25, "2026-04-20", { stade: "Semis / plantation", note: "Boutures plantées" }); av(p6, i, 65, "2026-11-20", { stade: "Traitement", note: "Traitement contre la mosaïque" }); });
    recettes = [
      { id: id("r"), projetId: "P4", type: "vente", libelle: "Vente grossiste – lot 1", montant: 1_620_000, encaisse: 1_620_000, quantiteKg: 8100, date: "2026-11-18", auteurId: "u4" },
      { id: id("r"), projetId: "P4", type: "vente", libelle: "Vente grossiste – lot 2", montant: 940_160, encaisse: 500_000, quantiteKg: 5200, date: "2026-12-06", echeance: "2026-12-20", auteurId: "u4" },
      { id: id("r"), projetId: "P6", type: "avance", libelle: "Avance sur contrat de livraison", montant: 600_000, encaisse: 600_000, date: "2026-05-02", auteurId: "u2" },
    ];
    // Cycles passés conduits sur les mêmes parcelles : ils alimentent l'historique de chaque parcelle de la carte
    const passe = (pid: string, nom: string, client: string, debut: string, fin: string, prix: number, parcelles: [string, string, number, number, number][], resp: string, recoltes: [number, number][]) => {
      const p = mkAgri(pid, nom, "Mbankomo", client, debut, fin, prix, parcelles, resp); p.statut = "termine";
      p.unites.forEach((u, i) => {
        depenses.push(...depensesUnite(p, u, Math.round(parcelles[i][4] * (0.9 + 0.08 * i)), plus(debut, 5), plus(fin, -10), resp));
        av(p, i, 50, plus(debut, 40), { stade: "Entretien / sarclage" });
        av(p, i, 100, plus(fin, -5), { stade: "Récolte terminée", recolteKg: recoltes[i][0], perteKg: recoltes[i][1], note: "Récolte terminée" });
      });
      const net = recoltes.reduce((t, [a, b]) => t + a - b, 0);
      recettes.push({ id: id("r"), projetId: pid, type: "vente", libelle: `Vente de la récolte (${nom.split(" – ")[0].toLowerCase()})`, montant: net * prix, encaisse: net * prix, quantiteKg: net, date: plus(fin, 3), auteurId: "u8" });
      projets.push(p);
    };
    passe("P7", "Haricot – campagne 2025 A", "Grossistes du marché Mfoundi", "2025-03-15", "2025-06-30", 700, [["Parcelle Nord", "Haricot", 2, 1000, 1_000_000], ["Parcelle Sud", "Haricot", 1, 1000, 500_000]], "u7", [[1900, 60], [1050, 40]]);
    passe("P8", "Arachide – campagne 2025 B", "Marché de Mbankomo", "2025-08-20", "2025-12-20", 600, [["Parcelle A", "Arachide", 3, 1200, 1_350_000], ["Parcelle B", "Arachide", 2, 1200, 900_000]], "u4", [[3300, 120], [2050, 80]]);
    passe("P9", "Maïs – campagne 2026 A", "Coopérative de Mbankomo", "2026-02-15", "2026-06-25", 280, [["Parcelle 1", "Maïs", 1.5, 3200, 1_000_000]], "u4", [[4500, 200]]);
    entreprise = { id: "E-AGR", secteur: "AGRI", nom: "Ferme Les Collines SARL", ville: "Mbankomo", devise: "F CFA", telephone: "+237 690 12 34 56", filiere: { ...construireFiliere("Cultures vivrières & maraîchage", "vivrier"), unites: ["ha", "kg", "sacs", "tonnes", "cageots"] }, seuilDoubleValidation: 500_000, seuilEcartOrange: 5, seuilEcartRouge: 10, seuilIpcRouge: 0.9, licence: { secteur: "AGRI", utilisateursMax: 25, fin: "2027-12-31", cle: CLES_DEMO.AGRI } };
    utilisateurs = UTILISATEURS_DEMO.AGRI.map((u) => ({ ...u }));
    journal = [
      { id: id("j"), le: "2026-12-05T18:10:00", par: "u2", action: "Avancement validé", objet: "Tomate – saison sèche", detail: "Récolte en cours : 7,5 t, pertes 2,3 t" },
    ];
  }
  if (secteur === "AGRI") {
    // Campagnes passées reconstituées à partir du fichier « agriculture_dataset.csv » : une campagne par culture, une parcelle par exploitation
    const ex = lireCsv(CSV_AGRI).lignes.map(exploitationDe);
    const imp = campagnesDe(ex, { responsableId: "u9", auteurId: "u9", debut: "2026-02-01", fin: "2026-07-31", recoltees: true, prefixe: "PF" });
    projets.push(...imp.projets); depenses.push(...imp.depenses); avancements.push(...imp.avancements);
  }
  const ach = achatsDemo(secteur, projets, depenses);
  // dépenses récentes sans justificatif (contrôle anti-fraude)
  depenses.filter((x) => x.projetId === "P1" && x.statut === "validee" && x.date >= "2026-11-20" && !x.achatId).slice(0, 3).forEach((x) => { delete x.photo; x.regle = 0; });
  const agri: DonneesAgri | undefined = secteur === "AGRI" ? agriDemo(projets) : { ouvriers: [], pointages: [], contrats: [], articles: ach.articles, mouvements: ach.mouvements, cahier: [] };
  for (const x of ach.achats) if (x.depenseId) { const dep = depenses.find((q) => q.id === x.depenseId)!; dep.fournisseur = ach.fournisseurs.find((f) => f.id === x.fournisseurId)!.nom; }
  const tresorerie = secteur === "AGRI" ? { tresorerieInitiale: { montant: 1_650_000, date: "2026-11-30", par: "u8", le: "2026-11-30T19:00:00" }, objectifsCA: { "2026": 6_500_000 } } : {};
  if (secteur === "AGRI" && agri) {
    // ventes rattachées à leurs clients et à leurs bons de livraison
    const client: Record<string, string> = { P4: "cl1", P6: "cl3", P7: "cl1", P8: "cl2", P9: "cl3" };
    recettes.forEach((r) => { if (client[r.projetId]) r.clientId = client[r.projetId]; });
    const lot = (n: number) => recettes.find((r) => r.libelle === `Vente grossiste – lot ${n}`);
    [["bl1", 1], ["bl2", 2]].forEach(([b, n]) => { const r = lot(n as number), l = agri.livraisons?.find((x) => x.id === b); if (r && l) { r.livraisonId = l.id; l.recetteId = r.id; r.libelle = `Vente tomate – ${l.numero} – Grossistes du marché Mfoundi`; } });
  }
  // Rapport de la semaine : chaque membre de l'équipe reçoit la version de son rôle, plus un associé (numéros fictifs)
  const voletDe: Partial<Record<Role, Volet>> = { dg: "direction", comptable: "finances", chef_exploitation: "technique", chef_terrain: "equipe", magasinier: "magasin", conseiller: "sante" };
  const destinataires: Destinataire[] = utilisateurs.filter((u) => voletDe[u.role] && u.id !== "u2").map((u, i) => ({ id: `dst-${u.id}`, nom: `${u.nom} (${u.fonction})`, telephone: `+237 6${(77 + i * 3) % 100} ${String(100 + i * 37).padStart(3, "0")} ${String(210 + i * 41).slice(0, 3)}`, projets: u.projets, volet: voletDe[u.role]!, utilisateurId: u.id }));
  destinataires.push({ id: "dst-associe", nom: "M. Ndzana (associé)", telephone: "+237 699 00 11 22", email: "associe@exemple.cm", projets: "tous", volet: "direction" });
  const regles: ReglesAlerte = { ...REGLES_DEFAUT, ...(entreprise.regles ?? {}), destinataires: [...(entreprise.regles?.destinataires ?? []), ...destinataires] };
  const prospects = prospectsDemo(secteur);
  return { version: 1, entreprise: { ...entreprise, ...tresorerie, regles, demoRev: DEMO_REV }, utilisateurs, projets, depenses, avancements, recettes, journal: scellerTout(journal), agri, achats: ach.achats, fournisseurs: ach.fournisseurs, prospects };
}

// Démonstration des modules agricoles : journaliers, prestataires, magasin, cahier de culture
function agriDemo(projets: Projet[]): DonneesAgri {
  const [p3, p4, p6] = projets;
  const P = (p: Projet, i = 0) => ({ projetId: p.id, uniteId: p.unites[i].id });
  const ouvriers: Ouvrier[] = [
    { id: "o1", nom: "Jean Mbida", telephone: "+237 670 11 22 33", mode: "sac", tarif: 2000, travail: "Récolte tomate", actif: true },
    { id: "o2", nom: "Marie Ngo Bassa", telephone: "+237 690 44 55 66", mode: "jour", tarif: 2500, travail: "Sarclage", actif: true },
    { id: "o3", nom: "Ibrahim Moussa", telephone: "+237 677 21 43 65", mode: "jour", tarif: 2500, travail: "Sarclage", actif: true },
    { id: "o4", nom: "Christine Eyenga", telephone: "+237 655 87 65 43", mode: "sac", tarif: 2000, travail: "Récolte tomate", actif: true },
    { id: "o5", nom: "Pierre Onana", telephone: "", mode: "tache", tarif: 5000, travail: "Traitement au pulvérisateur", actif: true },
    { id: "o6", nom: "Sali Hamadou", telephone: "+237 678 98 76 54", mode: "jour", tarif: 3000, travail: "Entretien manioc", actif: true },
  ];
  const t = (o: string) => ouvriers.find((x) => x.id === o)!.tarif;
  let k = 0;
  const pt = (o: string, p: Projet, i: number, date: string, travail: string, q: number, auteur: string, statut: "en_attente" | "validee", payeLe?: string): Pointage =>
    ({ id: `pt${++k}`, ouvrierId: o, ...P(p, i), date, travail, quantite: q, montant: q * t(o), auteurId: auteur, statut, validePar: statut === "validee" ? "u9" : undefined, payeLe });
  const pointages: Pointage[] = [
    pt("o2", p3, 0, "2026-11-24", "Sarclage", 1, "u4", "validee", "2026-11-30"), pt("o3", p3, 0, "2026-11-24", "Sarclage", 1, "u4", "validee", "2026-11-30"),
    pt("o2", p3, 0, "2026-11-25", "Sarclage", 1, "u4", "validee", "2026-11-30"), pt("o3", p3, 1, "2026-11-25", "Sarclage", 1, "u4", "validee", "2026-11-30"),
    pt("o2", p3, 1, "2026-12-01", "Sarclage", 1, "u4", "validee"), pt("o3", p3, 1, "2026-12-01", "Sarclage", 1, "u4", "validee"),
    pt("o2", p3, 1, "2026-12-02", "Sarclage", 1, "u4", "validee"), pt("o5", p3, 1, "2026-12-03", "Traitement chenilles", 2, "u4", "validee"),
    pt("o1", p4, 0, "2026-12-05", "Récolte tomate", 12, "u4", "validee"), pt("o4", p4, 0, "2026-12-05", "Récolte tomate", 10, "u4", "validee"),
    pt("o1", p4, 0, "2026-12-08", "Récolte tomate", 9, "u4", "en_attente"), pt("o4", p4, 0, "2026-12-08", "Récolte tomate", 8, "u4", "en_attente"),
    pt("o6", p6, 0, "2026-12-01", "Entretien manioc", 1, "u7", "validee", "2026-12-06"), pt("o6", p6, 0, "2026-12-02", "Entretien manioc", 1, "u7", "validee", "2026-12-06"),
    pt("o6", p6, 1, "2026-12-07", "Entretien manioc", 1, "u7", "en_attente"),
  ];
  const contrats: Contrat[] = [
    { id: "c1", prestataire: "Tracteurs du Centre", telephone: "+237 677 00 11 22", travail: "Labour au tracteur", ...P(p3, 0), unite: "ha", quantite: p3.unites[0].quantite, prixUnitaire: 30000,
      realisations: [{ id: "rz1", date: "2026-08-24", quantite: p3.unites[0].quantite, parId: "u4", statut: "validee", validePar: "u9" }], paiements: [{ id: "pp1", date: "2026-08-30", montant: Math.round(p3.unites[0].quantite * 30000 / 2), parId: "u8" }] },
    { id: "c2", prestataire: "Phyto Services Obala", telephone: "+237 690 33 44 55", travail: "Pulvérisation fongicide", ...P(p4, 0), unite: "passage", quantite: 4, prixUnitaire: 45000,
      realisations: [{ id: "rz2", date: "2026-10-20", quantite: 2, parId: "u4", statut: "validee", validePar: "u9" }, { id: "rz3", date: "2026-12-04", quantite: 1, parId: "u4", statut: "en_attente" }], paiements: [] },
    { id: "c3", prestataire: "Transports Ndi", telephone: "+237 655 66 77 88", travail: "Transport de récolte vers Yaoundé", ...P(p4, 0), unite: "voyage", quantite: 6, prixUnitaire: 25000,
      realisations: [{ id: "rz4", date: "2026-11-16", quantite: 2, parId: "u4", statut: "validee", validePar: "u9" }, { id: "rz5", date: "2026-12-06", quantite: 1, parId: "u4", statut: "validee", validePar: "u9" }], paiements: [{ id: "pp2", date: "2026-11-20", montant: 50000, parId: "u8" }] },
  ];
  const articles: Article[] = [
    { id: "a1", nom: "Engrais NPK 20-10-10", type: "intrant", unite: "sac", seuilAlerte: 5, fournisseur: "AgroIntrants Yaoundé", prixUnitaire: 22000 },
    { id: "a2", nom: "Urée 46 %", type: "intrant", unite: "sac", seuilAlerte: 5, fournisseur: "AgroIntrants Yaoundé", prixUnitaire: 19500 },
    { id: "a3", nom: "Semences de maïs hybride (10 kg)", type: "intrant", unite: "sac", seuilAlerte: 2, fournisseur: "Coopérative de Mbankomo", prixUnitaire: 15000 },
    { id: "a4", nom: "Emamectine benzoate", type: "intrant", unite: "litre", seuilAlerte: 2, peremption: "2026-12-28", fournisseur: "Ets Phyto Plus", prixUnitaire: 14000 },
    { id: "a5", nom: "Fongicide mancozèbe", type: "intrant", unite: "kg", seuilAlerte: 5, fournisseur: "Ets Phyto Plus", prixUnitaire: 6500 },
    { id: "a6", nom: "Tomate fraîche (caisse de 25 kg)", type: "recolte", unite: "caisse", seuilAlerte: 0, fournisseur: "Grossistes du marché Mfoundi", prixUnitaire: 5000, kgParUnite: 25 },
    { id: "a7", nom: "Maïs grain sec (sac de 100 kg)", type: "recolte", unite: "sac", seuilAlerte: 0, fournisseur: "Coopérative de Mbankomo", prixUnitaire: 28000, kgParUnite: 100 },
  ];
  let m = 0;
  const mv = (a: string, date: string, sens: "entree" | "sortie", q: number, motif: string, auteur: string, p?: Projet, i = 0): MouvementStock => ({ id: `mv${++m}`, articleId: a, date, sens, quantite: q, motif, auteurId: auteur, ...(p ? P(p, i) : {}) });
  const mouvements: MouvementStock[] = [
    mv("a1", "2026-08-20", "entree", 30, "Livraison BL n° 112", "u10"), mv("a1", "2026-09-12", "sortie", 12, "Fumure de fond", "u10", p3, 0), mv("a1", "2026-09-26", "sortie", 8, "Fumure de fond", "u10", p3, 1), mv("a1", "2026-10-05", "sortie", 6, "Fertilisation", "u10", p4, 0),
    mv("a2", "2026-10-15", "entree", 15, "Livraison BL n° 131", "u10"), mv("a2", "2026-11-02", "sortie", 7, "Couverture azotée", "u10", p3, 0), mv("a2", "2026-11-04", "sortie", 5, "Couverture azotée", "u10", p3, 1),
    mv("a3", "2026-08-18", "entree", 8, "Achat coopérative", "u10"), mv("a3", "2026-09-08", "sortie", 5, "Semis", "u10", p3, 0), mv("a3", "2026-09-22", "sortie", 3, "Semis", "u10", p3, 1),
    mv("a4", "2026-11-28", "entree", 6, "Facture Phyto Plus n° 77", "u10"), mv("a4", "2026-12-03", "sortie", 3, "Traitement chenilles", "u10", p3, 1),
    mv("a5", "2026-10-10", "entree", 10, "Facture Phyto Plus n° 61", "u10"), mv("a5", "2026-10-20", "sortie", 10, "Pulvérisation", "u10", p4, 0),
    mv("a6", "2026-11-15", "entree", 440, "Récolte vague 1", "u10", p4, 0), mv("a6", "2026-11-18", "sortie", 324, "Chargement BL-2026-001 · Grossistes du marché Mfoundi", "u10", p4, 0), mv("a6", "2026-12-05", "entree", 300, "Récolte vague 2", "u10", p4, 0), mv("a6", "2026-12-06", "sortie", 216, "Chargement BL-2026-002 · Grossistes du marché Mfoundi", "u10", p4, 0), mv("a6", "2026-12-09", "sortie", 120, "Chargement BL-2026-003 · Agro-Transfo SA", "u10", p4, 0),
  ];
  let c = 0;
  const note = (p: Projet, i: number, date: string, type: NoteCulture["type"], texte: string, auteur: string, extra: Partial<NoteCulture> = {}): NoteCulture => ({ id: `n${++c}`, ...P(p, i), date, type, texte, auteurId: auteur, ...extra });
  const cahier: NoteCulture[] = [
    note(p4, 0, "2026-10-20", "traitement", "Pulvérisation préventive contre le mildiou.", "u4", { produit: "Mancozèbe 2,5 kg/ha" }),
    note(p3, 0, "2026-11-28", "meteo", "Forte pluie : 38 mm en une nuit, début de ravinement en bas de parcelle.", "u4"),
    note(p3, 1, "2026-11-30", "maladie", "Chenilles légionnaires sur environ 20 % des plants, dégâts sur les feuilles du cornet.", "u4", { recommandation: "Prévenir le conseiller, isoler la zone touchée" }),
    note(p3, 1, "2026-12-01", "visite", "Visite de contrôle : attaque confirmée de chenilles légionnaires d'automne, stade jeune larve.", "u11", { produit: "Emamectine benzoate 1 L/ha", recommandation: "Traiter avant le 4 décembre, repasser dans 10 jours pour vérifier" }),
    note(p3, 1, "2026-12-03", "traitement", "Traitement effectué sur toute la parcelle, tôt le matin.", "u4", { produit: "Emamectine benzoate 1 L/ha" }),
    note(p4, 0, "2026-12-05", "maladie", "Pourriture sur une partie de la récolte : camion arrivé avec deux jours de retard.", "u4", { recommandation: "Prévoir un transporteur de secours pour la vague suivante" }),
    note(p6, 0, "2026-12-02", "meteo", "Douze jours sans pluie, feuilles qui jaunissent sur le haut de la parcelle.", "u7"),
    note(p6, 0, "2026-12-07", "observation", "Reprise après les pluies du 5 décembre, pas de mosaïque visible.", "u7"),
  ];
  const incidents: Incident[] = [
    { id: "inc1", ...P(p3, 1), maladie: "Chenille légionnaire d'automne", gravite: "moyenne", surfacePct: 20, detecteLe: "2026-11-30", auteurId: "u4", statut: "en_traitement",
      traitements: [{ id: "tr1", date: "2026-12-03", produit: "Emamectine benzoate", dose: "1 L/ha", parId: "u4" }], prochainControle: "2026-12-13", note: "Larves dans le cornet" },
    { id: "inc2", ...P(p4, 0), maladie: "Pourriture des fruits", gravite: "moyenne", surfacePct: 15, detecteLe: "2026-12-05", auteurId: "u4", statut: "surveillance",
      traitements: [{ id: "tr2", date: "2026-12-06", produit: "Tri et évacuation des fruits atteints", dose: "", parId: "u4" }], prochainControle: "2026-12-08", note: "Transport retardé de deux jours" },
    { id: "inc3", ...P(p6, 1), maladie: "Mosaïque du manioc", gravite: "forte", surfacePct: 30, detecteLe: "2026-12-05", auteurId: "u7", statut: "detecte", traitements: [], note: "Feuilles déformées et jaunies" },
    { id: "inc4", ...P(p4, 0), maladie: "Mildiou", gravite: "faible", surfacePct: 5, detecteLe: "2026-10-18", auteurId: "u4", statut: "gueri",
      traitements: [{ id: "tr3", date: "2026-10-20", produit: "Mancozèbe", dose: "2,5 kg/ha", parId: "u4" }], clotureLe: "2026-10-30", perteKg: 120 },
  ];
  // ── Plan de l'exploitation : 50 ha à Mbankomo, parcelles tracées en coordonnées GPS ──
  const CENTRE: [number, number] = [3.7945, 11.3712];
  const L = 800, HT = 650, ang = (14 * Math.PI) / 180;
  const vers = ([x, y]: [number, number]): [number, number] => {
    const wx = x + 9 * Math.sin(y / 85), wy = y + 7 * Math.cos(x / 120); // déformation douce : les limites communes restent communes
    const cx = wx - L / 2, cy = wy - HT / 2;
    const g = versGps([cx * Math.cos(ang) - cy * Math.sin(ang), cx * Math.sin(ang) + cy * Math.cos(ang)], CENTRE);
    return [Math.round(g[0] * 1e6) / 1e6, Math.round(g[1] * 1e6) / 1e6];
  };
  const cote = (a: [number, number], b: [number, number], pas = 40): [number, number][] => {
    const out: [number, number][] = [a];
    const hor = a[1] === b[1], v0 = hor ? a[0] : a[1], v1 = hor ? b[0] : b[1], sg = Math.sign(v1 - v0);
    for (let k = sg > 0 ? Math.floor(v0 / pas) + 1 : Math.ceil(v0 / pas) - 1; sg > 0 ? k * pas < v1 - 1e-6 : k * pas > v1 + 1e-6; k += sg) out.push(hor ? [k * pas, a[1]] : [a[0], k * pas]);
    return out;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, bas?: (x: number) => number) =>
    [...cote([x0, y0], [x1, y0]), ...cote([x1, y0], [x1, y1]), ...cote([x1, y1], [x0, y1]), ...cote([x0, y1], [x0, y0])].map(([x, y]) => vers(bas && y === y0 ? [x, y + bas(x)] : [x, y]));
  const trace = { le: "2026-01-12T09:00:00", par: "u9", quoi: "Parcelle tracée par relevé GPS" };
  const PF = (id: string, nom: string, statut: StatutFoncier, polygone: [number, number][], extra: Partial<ParcelleFonciere> = {}): ParcelleFonciere => ({ id, nom, statut, polygone, creeLe: trace.le, historique: [trace], ...extra });
  const parcellesF: ParcelleFonciere[] = [
    PF("f1", "Parcelle A", "cultivee", rect(0, 500, 200, 650), { sol: "Ferralitique argileux", irrigation: "Pluvial" }),
    PF("f2", "Parcelle B", "cultivee", rect(200, 525, 360, 650), { sol: "Ferralitique argileux", irrigation: "Pluvial" }),
    PF("f3", "Parcelle 1", "cultivee", rect(360, 525, 480, 650), { sol: "Limono-sableux", irrigation: "Goutte-à-goutte", note: "Proche du point d'eau" }),
    PF("f4", "Parcelle Nord", "cultivee", rect(480, 1450 / 3, 600, 650), { sol: "Ferralitique", irrigation: "Pluvial" }),
    PF("f5", "Parcelle Sud", "cultivee", rect(480, 400, 600, 1450 / 3), { sol: "Ferralitique", irrigation: "Pluvial" }),
    PF("f6", "Magasin, hangar et pistes", "infrastructure", rect(360, 400, 480, 525), { note: "Magasin d'intrants, hangar du tracteur, aire de séchage" }),
    PF("f7", "Jachère Est", "jachere", rect(600, 400, 800, 650), { sol: "Ferralitique", note: "Au repos depuis 2024, reprise prévue en 2027",
      historique: [trace, { le: "2026-01-12T09:05:00", par: "u1", quoi: "Statut : cultivée → en jachère (sol fatigué après trois cycles de maïs)" }] }),
    PF("f8", "Jachère Centre", "jachere", rect(200, 400, 360, 525), { sol: "Ferralitique" }),
    PF("f9", "Jachère Ouest", "jachere", rect(0, 400, 200, 500), { sol: "Ferralitique argileux" }),
    PF("f10", "Palmeraie", "cultivee", rect(0, 200, 400, 400), { irrigation: "Pluvial", note: "Palmiers à huile plantés en 2015" }),
    PF("f11", "Bananeraie plantain", "cultivee", rect(400, 200, 650, 400), { irrigation: "Pluvial" }),
    PF("f12", "Bas-fond marécageux", "non_exploitee", rect(650, 200, 800, 400), { note: "Inondé de mai à octobre" }),
    PF("f13", "Forêt galerie", "non_exploitee", rect(0, 25, 800, 200, (x) => 14 * Math.sin(x / 55) + 8 * Math.cos(x / 21)), { note: "Zone protégée en bordure de la rivière" }),
  ];
  const lier = (pid: string, nomU: string, fid: string) => { const u = projets.find((p) => p.id === pid)?.unites.find((x) => x.nom === nomU); if (u) u.parcelleId = fid; };
  lier("P3", "Parcelle A", "f1"); lier("P3", "Parcelle B", "f2"); lier("P4", "Parcelle 1", "f3"); lier("P6", "Parcelle Nord", "f4"); lier("P6", "Parcelle Sud", "f5");
  lier("P7", "Parcelle Nord", "f4"); lier("P7", "Parcelle Sud", "f5"); lier("P8", "Parcelle A", "f1"); lier("P8", "Parcelle B", "f2"); lier("P9", "Parcelle 1", "f3");
  // foyers localisés sur le plan
  incidents.forEach((inc, i) => {
    const u = projets.find((p) => p.id === inc.projetId)?.unites.find((x) => x.id === inc.uniteId);
    const f = parcellesF.find((x) => x.id === u?.parcelleId);
    if (f) { const c = centrePoly(f.polygone); inc.position = [c[0] + 0.00018 * ((i % 2) * 2 - 1), c[1] - 0.00012]; }
  });
  incidents[0].traitements[0].surfaceHa = 2; incidents[3].traitements[0].surfaceHa = 0.3;
  // ── Équipes, catégories de personnel, barème des tâches (coûts préétablis) ──
  const cle = (p: Projet, i: number) => `${p.id}|${p.unites[i].id}`;
  const equipes: Equipe[] = [
    { id: "e1", nom: "Équipe vivriers", chefId: "u4", parcelles: [cle(p3, 0), cle(p3, 1), cle(p4, 0)], actif: true },
    { id: "e2", nom: "Équipe manioc", chefId: "u7", parcelles: [cle(p6, 0), cle(p6, 1)], actif: true },
  ];
  const cat: Record<string, [Ouvrier["categorie"], string]> = { o1: ["tacheron", "e1"], o2: ["journalier", "e1"], o3: ["journalier", "e1"], o4: ["tacheron", "e1"], o5: ["tacheron", "e1"], o6: ["journalier", "e2"] };
  ouvriers.forEach((o) => { o.categorie = cat[o.id][0]; o.equipeId = cat[o.id][1]; });
  ouvriers.push(
    { id: "o7", nom: "Thomas Ndzana", telephone: "+237 677 54 32 10", mode: "heure", tarif: 0, travail: "Conduite du tracteur, entretien", actif: true, categorie: "permanent", equipeId: "e1", salaireMensuel: 75_000 },
    { id: "o8", nom: "Esther Mvogo", telephone: "+237 690 76 54 32", mode: "heure", tarif: 0, travail: "Suivi des cultures", actif: true, categorie: "permanent", equipeId: "e2", salaireMensuel: 65_000 },
  );
  const bareme: Bareme[] = [
    { id: "b1", tache: "Sarclage", unite: "jour", tarif: 2500 }, { id: "b2", tache: "Récolte tomate", unite: "sac", tarif: 2000 },
    { id: "b3", tache: "Traitement au pulvérisateur", unite: "tache", tarif: 5000 }, { id: "b4", tache: "Entretien manioc", unite: "jour", tarif: 3000 },
    { id: "b5", tache: "Semis", unite: "jour", tarif: 2500 }, { id: "b6", tache: "Récolte maïs", unite: "sac", tarif: 1500 }, { id: "b7", tache: "Travaux à l'heure", unite: "heure", tarif: 400 },
  ];
  pointages.forEach((x) => {
    const o = ouvriers.find((y) => y.id === x.ouvrierId)!;
    x.equipeId = o.equipeId;
    if (o.mode === "jour") x.heures = x.quantite * 8; else if (o.mode === "tache") x.heures = x.quantite * 4; else if (o.mode === "sac") x.heures = 8; // une journée de récolte
    x.baremeId = bareme.find((b) => x.travail.toLowerCase().startsWith(b.tache.toLowerCase().split(" ")[0]))?.id;
  });
  const perm = (o: string, p: Projet, i: number, date: string, h: number, travail: string, auteur: string) =>
    pointages.push({ id: `pt${++k}`, ouvrierId: o, ...P(p, i), date, travail, quantite: h, heures: h, montant: 0, auteurId: auteur, statut: "validee", validePar: "u9", equipeId: o === "o7" ? "e1" : "e2" });
  perm("o7", p3, 0, "2026-12-01", 8, "Labour de reprise", "u4"); perm("o7", p3, 1, "2026-12-02", 8, "Épandage d'engrais", "u4"); perm("o7", p4, 0, "2026-12-03", 8, "Transport de la récolte", "u4");
  perm("o7", p4, 0, "2026-12-07", 8, "Transport de la récolte", "u4"); perm("o7", p3, 0, "2026-12-08", 8, "Entretien des pistes de la parcelle", "u4");
  perm("o8", p6, 0, "2026-12-01", 8, "Suivi des cultures", "u7"); perm("o8", p6, 1, "2026-12-02", 8, "Suivi des cultures", "u7"); perm("o8", p6, 0, "2026-12-07", 8, "Buttage", "u7");
  // ── Charges indirectes de l'exploitation, ventilées sur les parcelles ──
  const chargesIndirectes: ChargeIndirecte[] = [
    { id: "ci1", libelle: "Amortissement du tracteur et du motoculteur", categorie: "amortissement", montant: 900_000, du: "2026-01-01", au: "2026-12-31", cle: "surface", par: "u2", le: "2026-01-15T10:00:00" },
    { id: "ci2", libelle: "Salaire du chef d'exploitation (part cultures annuelles)", categorie: "encadrement", montant: 1_200_000, du: "2026-01-01", au: "2026-12-31", cle: "charges_directes", par: "u2", le: "2026-01-15T10:05:00" },
    { id: "ci3", libelle: "Frais généraux : téléphone, déplacements, fournitures", categorie: "frais_generaux", montant: 600_000, du: "2026-01-01", au: "2026-12-31", cle: "egale", par: "u2", le: "2026-01-15T10:10:00" },
    { id: "ci4", libelle: "Assurance et impôt foncier", categorie: "autre", montant: 300_000, du: "2026-01-01", au: "2026-12-31", cle: "surface", par: "u2", le: "2026-01-15T10:15:00" },
  ];
  // ── Intrants : chaque sortie vers une parcelle est confirmée sur place par le chef d'équipe ──
  mouvements.push(mv("a2", "2026-12-09", "sortie", 2, "Couverture azotée, second apport", "u10", p3, 0));
  for (const m2 of mouvements.filter((x) => x.sens === "sortie" && x.projetId && ["a1", "a2", "a3", "a4", "a5"].includes(x.articleId) && x.date < "2026-12-09")) {
    const chef = m2.projetId === "P6" ? "u7" : "u4";
    const fuite = m2.articleId === "a1" && m2.projetId === "P4"; // 6 sacs sortis, 5 appliqués : 1 sac non justifié
    const q = fuite ? m2.quantite - 1 : m2.quantite;
    m2.application = { quantite: q, retour: 0, le: `${plus(m2.date, 1)}T17:10:00`, par: chef, note: fuite ? "Cinq sacs épandus, le sixième n'est pas arrivé sur la parcelle" : undefined };
    const ar = articles.find((x) => x.id === m2.articleId)!;
    cahier.push({ id: `n${++c}`, projetId: m2.projetId!, uniteId: m2.uniteId!, date: plus(m2.date, 1), type: "application", texte: `Application confirmée : ${q} ${ar.unite}${q > 1 ? "s" : ""} de ${ar.nom} sur la parcelle (sortie magasin du ${m2.date.split("-").reverse().join("/")}).`, produit: `${ar.nom} · ${q} ${ar.unite}${q > 1 && !/s$/.test(ar.unite) ? "s" : ""}`, auteurId: chef });
  }
  // ── Pointage rigoureux : horaires, position du téléphone ; un pointage fait loin de la parcelle ──
  pointages.filter((x) => x.date >= "2026-12-01").forEach((x) => { x.arrivee = "07:00"; x.depart = (x.heures ?? 8) >= 8 ? "15:00" : "11:00"; x.preuve = "photo"; const f2 = parcellesF.find((q) => q.id === projets.find((pp) => pp.id === x.projetId)?.unites.find((u) => u.id === x.uniteId)?.parcelleId); if (f2) { x.geo = centrePoly(f2.polygone); x.precisionGps = 12; } });
  const loin = pointages.find((x) => x.ouvrierId === "o4" && x.date === "2026-12-08");
  if (loin) { loin.geo = [3.8021, 11.3804]; loin.precisionGps = 15; loin.horsParcelle = true; }
  const sansSignal = pointages.find((x) => x.ouvrierId === "o6" && x.date === "2026-12-07");
  if (sansSignal) { delete sansSignal.geo; delete sansSignal.precisionGps; sansSignal.preuve = "emargement"; } // bas-fond sans signal : feuille d'émargement
  // ── Ventes et distribution : clients, bons de livraison, inventaire du magasin ──
  const clients: Client[] = [
    { id: "cl1", nom: "Grossistes du marché Mfoundi", type: "grossiste", telephone: "+237 677 88 21 40", ville: "Marché Mfoundi, Yaoundé", delaiPaiementJours: 14 },
    { id: "cl2", nom: "Mama Ngono", type: "bayam_sellam", telephone: "+237 696 12 77 05", ville: "Marché Mvog-Mbi, Yaoundé", delaiPaiementJours: 0 },
    { id: "cl3", nom: "Coopérative de Mbankomo", type: "cooperative", telephone: "+237 650 44 18 92", ville: "Mbankomo", delaiPaiementJours: 30 },
    { id: "cl4", nom: "Agro-Transfo SA", type: "transformateur", telephone: "+237 233 42 56 10", ville: "Zone industrielle de Bassa, Douala", delaiPaiementJours: 45 },
  ];
  const livraisons: Livraison[] = [
    { id: "bl1", numero: "BL-2026-001", clientId: "cl1", projetId: "P4", articleId: "a6", quantite: 324, prixUnitaire: 5000, datePrevue: "2026-11-18", creeLe: "2026-11-16T10:00:00", par: "u9", transporteur: "Transports Ndi", vehicule: "CE 482 BX", chauffeur: "Alain Ndi",
      chargement: { le: "2026-11-18", quantite: 324, par: "u10" }, reception: { le: "2026-11-18", quantite: 324, par: "u9", encaisse: 1_620_000 } },
    { id: "bl2", numero: "BL-2026-002", clientId: "cl1", projetId: "P4", articleId: "a6", quantite: 216, prixUnitaire: 4520, datePrevue: "2026-12-05", creeLe: "2026-12-03T09:30:00", par: "u9", transporteur: "Transports Ndi", vehicule: "CE 482 BX", chauffeur: "Alain Ndi",
      chargement: { le: "2026-12-06", quantite: 216, par: "u10" }, reception: { le: "2026-12-06", quantite: 208, par: "u9", encaisse: 500_000, note: "8 caisses écrasées : camion arrivé avec un jour de retard" } },
    { id: "bl3", numero: "BL-2026-003", clientId: "cl4", projetId: "P4", articleId: "a6", quantite: 120, prixUnitaire: 5200, datePrevue: "2026-12-09", creeLe: "2026-12-07T15:00:00", par: "u1", transporteur: "Transports Ndi", vehicule: "LT 337 AQ", chauffeur: "Serge Ebogo",
      chargement: { le: "2026-12-09", quantite: 120, par: "u10" } },
    { id: "bl4", numero: "BL-2026-004", clientId: "cl2", projetId: "P4", articleId: "a6", quantite: 40, prixUnitaire: 5500, datePrevue: "2026-12-12", creeLe: "2026-12-10T08:15:00", par: "u8" },
  ];
  const inventaires: Inventaire[] = [{
    id: "inv1", date: "2026-11-30", type: "intrant", par: "u10", le: "2026-11-30T17:30:00", statut: "valide", validePar: "u2", valideLe: "2026-12-01T09:00:00",
    lignes: [["a1", 4], ["a2", 3], ["a3", 0], ["a4", 6], ["a5", 0]].map(([articleId, q]) => ({ articleId: articleId as string, theorique: q as number, compte: q as number })),
  }];
  // ── Avances aux ouvriers, retenues sur la prochaine paie ──
  const avances: Avance[] = [
    { id: "av1", ouvrierId: "o1", date: "2026-12-04", montant: 10_000, mode: "mobile_money", reference: "MP261204.0915.B47731", motif: "Frais de santé de son enfant", par: "u8", le: "2026-12-04T09:20:00", deductions: [] },
    { id: "av2", ouvrierId: "o6", date: "2026-12-06", montant: 5_000, mode: "especes", motif: "Transport pour un deuil au village", par: "u8", le: "2026-12-06T16:40:00", preuve: recu("Avance sur paie – reçu signé", 5000, "Sali Hamadou", "2026-12-06"), deductions: [] },
    { id: "av3", ouvrierId: "o2", date: "2026-11-22", montant: 3_000, mode: "especes", motif: "Achat de médicaments", par: "u8", le: "2026-11-22T12:05:00", preuve: recu("Avance sur paie – reçu signé", 3000, "Marie Ngo Bassa", "2026-11-22"), deductions: [{ le: "2026-11-30T17:00:00", montant: 3_000, par: "u8" }] },
  ];
  // ── Accident du travail : Ibrahim Moussa, coupure de machette sur la parcelle A ──
  const accidents: Accident[] = [{
    id: "acc1", date: "2026-12-08", heure: "10:40", ...P(p3, 0), ouvrierId: "o3", fonction: "Journalier · sarclage", chefId: "u4",
    cause: "outil", causeDetail: "machette glissée sur une souche en défrichant le bord de la parcelle", circonstances: "Sarclage manuel du bas de la parcelle A. En dégageant une souche, la machette a ripé et a touché la jambe gauche.",
    blessures: "Plaie profonde au mollet gauche, saignement important", gravite: "grave", premiersSecours: true, secoursDetail: "Garrot puis pansement compressif par Brigitte Fouda, trousse de secours de l'équipe",
    evacuation: "Moto", centreSante: "CMA de Mbankomo", prevenir: { nom: "Ali Moussa", telephone: "+237 677 45 12 89", lien: "frère", prevenu: true },
    temoins: ["Marie Ngo Bassa", "Thomas Ndzana"], heuresAvant: 3.5, declarePar: "u4", declareLe: "2026-12-08T11:05:00",
  }];
  ouvriers.find((o) => o.id === "o3")!.suspendu = { depuis: "2026-12-08T10:40", accidentId: "acc1" };
  return { ouvriers, pointages, contrats, articles, mouvements, cahier, incidents, foncier: { nom: "Ferme Les Collines · Mbankomo", centre: CENTRE, parcelles: parcellesF }, equipes, bareme, chargesIndirectes, avances, accidents, clients, livraisons, inventaires };
}

// Codes des comptes de démonstration (affichés uniquement sur l'écran de connexion des profils de démonstration)
/** Code unique de tous les profils des démonstrations */
export const CODE_DEMO = "2008";

/** Profils de test des deux démonstrations (repris par la page d'accueil) */
export const UTILISATEURS_DEMO: Record<Secteur, Donnees["utilisateurs"]> = {
  BTP: [
    { id: "u1", nom: "Jean-Marc Nkoa", fonction: "Directeur général", role: "dg", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u2", nom: "Aïcha Bello", fonction: "Contrôleuse de gestion", role: "controleur", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u3", nom: "Serge Owona", fonction: "Chef de chantier", role: "chef_terrain", code: CODE_DEMO, projets: ["P1", "P2"], actif: true },
    { id: "u6", nom: "Rodrigue Essomba", fonction: "Chef de chantier", role: "chef_terrain", code: CODE_DEMO, projets: ["P5"], actif: true },
    { id: "u9", nom: "Didier Fotso", fonction: "Conducteur de travaux", role: "chef_exploitation", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u8", nom: "Clarisse Mbarga", fonction: "Comptable", role: "comptable", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u10", nom: "Hamidou Bouba", fonction: "Magasinier", role: "magasinier", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u12", nom: "Nadège Ekotto", fonction: "Chargée d'affaires", role: "commercial", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u13", nom: "Brice Ndjock", fonction: "Chargé d'affaires", role: "commercial", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u5", nom: "Yapithe & Partners", fonction: "Auditeur (lecture seule)", role: "auditeur", code: CODE_DEMO, projets: "tous", actif: true },
  ],
  AGRI: [
    { id: "u1", nom: "Hélène Mvondo", fonction: "Exploitante, gérante", role: "dg", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u2", nom: "Aïcha Bello", fonction: "Contrôleuse de gestion", role: "controleur", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u8", nom: "Martin Ekani", fonction: "Comptable / RAF", role: "comptable", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u9", nom: "Joseph Nana", fonction: "Ingénieur agronome, chef d'exploitation", role: "chef_exploitation", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u4", nom: "Brigitte Fouda", fonction: "Cheffe d'équipe", role: "chef_terrain", code: CODE_DEMO, projets: ["P3", "P4"], actif: true },
    { id: "u7", nom: "Paul Atangana", fonction: "Chef d'équipe", role: "chef_terrain", code: CODE_DEMO, projets: ["P6"], actif: true },
    { id: "u10", nom: "Rosine Abega", fonction: "Magasinière", role: "magasinier", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u11", nom: "Dr Samuel Tchinda", fonction: "Vétérinaire et conseiller agricole (externe)", role: "conseiller", code: CODE_DEMO, projets: ["P3", "P4"], actif: true },
    { id: "u12", nom: "Franck Mbida", fonction: "Commercial", role: "commercial", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u13", nom: "Solange Ateba", fonction: "Commerciale", role: "commercial", code: CODE_DEMO, projets: "tous", actif: true },
    { id: "u5", nom: "Yapithe & Partners", fonction: "Auditeur (lecture seule)", role: "auditeur", code: CODE_DEMO, projets: "tous", actif: true },
  ],
};
export const CODES_DEMO: Record<string, string> = new Proxy({}, { get: () => CODE_DEMO });
/** Révision des démonstrations : une démo enregistrée sur l'appareil avec une révision plus ancienne est rechargée à neuf */
export const DEMO_REV = 9; // 8 : prospection commerciale ; 9 : licence de démonstration portée à 25 utilisateurs (création de profils avec photo)

// ═══════════ Achats, fournisseurs et stock de démonstration ═══════════
import type { Achat, Fournisseur, Reglement, Paiement } from "./types";
const TVA = 0.1925;
function achatsDemo(secteur: Secteur, projets: Projet[], depenses: Depense[]): { achats: Achat[]; fournisseurs: Fournisseur[]; articles: Article[]; mouvements: MouvementStock[] } {
  const U = (pid: string, i: number) => projets.find((p) => p.id === pid)!.unites[i].id;
  const F = (id: string, nom: string, telephone: string, quartier: string, type: Fournisseur["type"], etoiles: number[]): Fournisseur =>
    ({ id, nom, telephone, quartier, type, notes: etoiles.map((e, i) => ({ par: i % 2 ? "u3" : "u10", le: `2026-1${i % 2}-1${i}T16:00:00`, etoiles: e })), creeLe: "2026-03-01T09:00:00", actif: true });
  let na = 0;
  const achats: Achat[] = [];
  const mouvements: MouvementStock[] = [];
  const A = (o: {
    pid: string; ui: number; poste?: Poste; art?: string; des: string; um: string; qd: number; q?: number; pu: number; frs: string; dem: string; souhait: string; par: string; urgent?: boolean;
    valide?: [string, string]; rejet?: string; cmd?: string; recs?: [string, number, boolean?][]; fact?: [string, string, number?]; regl?: [string, number, Paiement][]; motif?: string;
  }) => {
    const n = ++na; const q = o.q ?? o.qd;
    const a: Achat = {
      id: `ach${n}`, numero: `DA-2026-${String(n).padStart(3, "0")}`, projetId: o.pid, uniteId: U(o.pid, o.ui), poste: o.poste ?? "materiaux", articleId: o.art, designation: o.des, uniteMesure: o.um,
      quantiteDemandee: o.qd, quantite: q, prixUnitaire: o.pu, fournisseurId: o.frs, livraisonSouhaitee: o.souhait, motif: o.motif ?? "Besoin planifié", urgent: !!o.urgent,
      demandeurId: o.par, demandeLe: o.dem + "T08:30:00", etape: o.rejet ? "rejete" : o.cmd ? "commande" : o.valide ? "valide" : "demande",
      validation: o.valide ? [{ par: o.valide[0], le: o.valide[1] + "T10:05:00", niveau: o.valide[0] === "u1" ? "dg" : "controleur" }] : undefined, motifRejet: o.rejet,
      commandeLe: o.cmd, commandePar: o.cmd ? (secteur === "BTP" ? "u8" : "u8") : undefined, receptions: [], reglements: [],
    };
    if (o.cmd) a.bc = `BC-2026-${String(achats.filter((x) => x.bc).length + 1).padStart(3, "0")}`;
    (o.recs ?? []).forEach(([date, qte, conforme = true], i) => {
      a.receptions.push({ id: `rc${n}-${i}`, date, quantite: qte, conforme, etat: conforme ? "Bon état" : "Sacs déchirés", par: secteur === "BTP" ? "u10" : "u10", bl: `BL-${1200 + n * 3 + i}` });
      if (o.art) mouvements.push({ id: `mva${n}-${i}`, articleId: o.art, date, sens: "entree", quantite: qte, projetId: o.pid, uniteId: a.uniteId, motif: `Réception ${a.bc} · ${a.designation}`, auteurId: "u10" });
    });
    const totalRecu = a.receptions.reduce((s, r) => s + r.quantite, 0);
    if (o.recs) a.etape = totalRecu >= q ? "livre" : "livre_partiel";
    if (o.fact) {
      const ht = o.fact[2] ?? totalRecu * o.pu;
      a.facture = { numero: o.fact[0], date: o.fact[1], echeance: plus(o.fact[1], 30), montantHT: ht, tva: Math.round(ht * TVA), par: "u8", le: o.fact[1] + "T11:00:00", ecarts: [], photo: recu(o.des, Math.round(ht * (1 + TVA)), "Facture " + o.fact[0], o.fact[1]) };
      (o.regl ?? []).forEach(([date, montant, mode], i) => a.reglements.push({ id: `rg${n}-${i}`, date, montant, mode, par: "u8", reference: mode === "banque" ? `VIR-${4400 + n}` : mode === "mobile_money" ? `MP${n}2611` : undefined } as Reglement));
      const dep: Depense = {
        id: `dach${n}`, projetId: a.projetId, uniteId: a.uniteId, poste: a.poste, libelle: `${a.designation} – ${a.bc}`, fournisseur: "", montant: a.facture.montantHT + a.facture.tva, date: o.fact[1],
        paiement: a.reglements[0]?.mode ?? "banque", photo: a.facture.photo, auteurId: "u8", statut: "validee", validations: (a.validation ?? []).map((v) => ({ par: v.par, le: v.le, niveau: v.niveau })), creeLe: o.fact[1] + "T11:00:00",
        quantite: totalRecu, uniteMesure: a.uniteMesure, prixUnitaire: o.pu, numeroFacture: o.fact[0], regle: a.reglements.reduce((s, r) => s + r.montant, 0), achatId: a.id, nature: "achat",
      };
      a.depenseId = dep.id; depenses.push(dep);
    }
    achats.push(a);
  };

  if (secteur === "BTP") {
    const fournisseurs = [
      F("f1", "Quincaillerie du Centre", "+237 677 45 12 30", "Mvog-Mbi", "materiaux", [4, 4, 5]),
      F("f2", "Dépôt Mvan Matériaux", "+237 690 22 87 14", "Mvan", "materiaux", [3, 2, 3]),
      F("f3", "Ets Kamga & Fils", "+237 655 31 76 09", "Mokolo", "materiaux", [5, 4]),
      F("f4", "Transports Ndi", "+237 655 66 77 88", "Nkolbisson", "transport", [4]),
      F("f5", "Location Pro BTP", "+237 699 81 40 52", "Biyem-Assi", "materiel", [3, 4]),
    ];
    const articles: Article[] = [
      { id: "b1", nom: "Ciment CPJ 42,5", type: "intrant", unite: "sac", seuilAlerte: 30, fournisseur: "Quincaillerie du Centre", prixUnitaire: 5500 },
      { id: "b2", nom: "Fer à béton HA12", type: "intrant", unite: "barre", seuilAlerte: 40, fournisseur: "Ets Kamga & Fils", prixUnitaire: 6800 },
      { id: "b3", nom: "Sable de rivière", type: "intrant", unite: "m³", seuilAlerte: 5, fournisseur: "Dépôt Mvan Matériaux", prixUnitaire: 18000 },
      { id: "b4", nom: "Parpaings de 15", type: "intrant", unite: "parpaing", seuilAlerte: 200, fournisseur: "Ets Kamga & Fils", prixUnitaire: 450 },
      { id: "b5", nom: "Fer à béton HA10", type: "intrant", unite: "barre", seuilAlerte: 40, fournisseur: "Ets Kamga & Fils", prixUnitaire: 4900 },
    ];
    A({ pid: "P2", ui: 2, art: "b1", des: "Ciment CPJ 42,5", um: "sac", qd: 200, pu: 5200, frs: "f2", dem: "2026-10-05", souhait: "2026-10-09", par: "u3", valide: ["u2", "2026-10-05"], cmd: "2026-10-06", recs: [["2026-10-10", 200]], fact: ["F-MV-881", "2026-10-12"], regl: [["2026-10-20", Math.round(200 * 5200 * (1 + TVA)), "banque"]] });
    A({ pid: "P1", ui: 2, art: "b2", des: "Fer à béton HA12", um: "barre", qd: 300, pu: 6800, frs: "f3", dem: "2026-10-12", souhait: "2026-10-15", par: "u3", valide: ["u1", "2026-10-12"], cmd: "2026-10-13", recs: [["2026-10-16", 300]], fact: ["KF-2026-114", "2026-10-17"], regl: [["2026-10-25", 1_000_000, "banque"]] });
    A({ pid: "P1", ui: 2, art: "b1", des: "Ciment CPJ 42,5", um: "sac", qd: 150, pu: 5500, frs: "f1", dem: "2026-10-29", souhait: "2026-11-02", par: "u3", valide: ["u2", "2026-10-30"], cmd: "2026-10-30", recs: [["2026-11-04", 150]], fact: ["QC-5521", "2026-11-05"], regl: [["2026-11-05", Math.round(150 * 5500 * (1 + TVA)), "mobile_money"]] });
    A({ pid: "P2", ui: 2, art: "b2", des: "Fer à béton HA12", um: "barre", qd: 150, pu: 6800, frs: "f3", dem: "2026-11-14", souhait: "2026-11-18", par: "u3", valide: ["u1", "2026-11-15"], cmd: "2026-11-16", recs: [["2026-11-20", 150]], fact: ["KF-2026-131", "2026-11-21"] });
    A({ pid: "P2", ui: 2, art: "b3", des: "Sable de rivière", um: "m³", qd: 20, pu: 18000, frs: "f2", dem: "2026-11-24", souhait: "2026-11-26", par: "u3", valide: ["u2", "2026-11-24"], cmd: "2026-11-24", recs: [["2026-11-27", 20]], fact: ["F-MV-881", "2026-11-28"] });
    A({ pid: "P2", ui: 2, art: "b1", des: "Ciment CPJ 42,5", um: "sac", qd: 100, pu: 7000, frs: "f2", dem: "2026-11-27", souhait: "2026-11-30", par: "u3", urgent: true, motif: "Coulage de la dalle du 2e étage", valide: ["u2", "2026-11-27"], cmd: "2026-11-28", recs: [["2026-12-02", 90, false]] });
    A({ pid: "P5", ui: 1, art: "b1", des: "Ciment CPJ 42,5", um: "sac", qd: 120, pu: 5400, frs: "f3", dem: "2026-11-20", souhait: "2026-11-24", par: "u6", rejet: "Stock suffisant au magasin : réduire la quantité et regrouper avec la commande de décembre." });
    A({ pid: "P1", ui: 2, art: "b4", des: "Parpaings de 15", um: "parpaing", qd: 800, pu: 450, frs: "f3", dem: "2026-12-07", souhait: "2026-12-10", par: "u3", urgent: true, motif: "Élévation des murs du 1er étage", valide: ["u2", "2026-12-08"] });
    A({ pid: "P1", ui: 3, poste: "materiel", des: "Location échafaudage (jours)", um: "jour", qd: 20, pu: 5000, frs: "f5", dem: "2026-12-08", souhait: "2026-12-09", par: "u3", urgent: true, motif: "Pose de la charpente", valide: ["u9", "2026-12-08"], cmd: "2026-12-08" });
    A({ pid: "P1", ui: 2, art: "b1", des: "Ciment CPJ 42,5", um: "sac", qd: 50, pu: 5500, frs: "f1", dem: "2026-12-08", souhait: "2026-12-10", par: "u3", urgent: true, motif: "Besoin de 50 sacs pour la dalle" });
    A({ pid: "P1", ui: 2, art: "b5", des: "Fer à béton HA10", um: "barre", qd: 120, pu: 4900, frs: "f3", dem: "2026-12-09", souhait: "2026-12-12", par: "u3", urgent: true, motif: "Chaînages du 1er étage" });
    // sorties du magasin vers les lots
    const sortie = (art: string, date: string, q: number, pid: string, ui: number) => mouvements.push({ id: `mvs${mouvements.length}`, articleId: art, date, sens: "sortie", quantite: q, projetId: pid, uniteId: U(pid, ui), motif: "Sortie vers le chantier", auteurId: "u10" });
    sortie("b1", "2026-10-14", 180, "P2", 2); sortie("b1", "2026-11-06", 140, "P1", 2); sortie("b1", "2026-12-03", 80, "P2", 2);
    sortie("b2", "2026-10-20", 290, "P1", 2); sortie("b2", "2026-11-22", 120, "P2", 2); sortie("b3", "2026-11-29", 18, "P2", 2);
    return { achats, fournisseurs, articles, mouvements };
  }
  const fournisseurs = [
    F("g1", "AgroIntrants Yaoundé", "+237 677 30 40 50", "Mvog-Ada", "intrants", [4, 5]),
    F("g2", "Ets Phyto Plus", "+237 690 12 34 56", "Obala", "intrants", [3]),
    F("g3", "Coopérative de Mbankomo", "+237 655 20 30 40", "Mbankomo", "intrants", [5]),
    F("g4", "Transports Ndi", "+237 655 66 77 88", "Nkolbisson", "transport", [4]),
  ];
  A({ pid: "P3", ui: 0, art: "a1", des: "Engrais NPK 20-10-10", um: "sac", qd: 20, pu: 22000, frs: "g1", dem: "2026-09-20", souhait: "2026-09-25", par: "u4", valide: ["u9", "2026-09-20"], cmd: "2026-09-21", recs: [["2026-09-26", 20]], fact: ["AIY-3302", "2026-09-26"], regl: [["2026-10-02", Math.round(20 * 22000 * (1 + TVA)), "banque"]] });
  A({ pid: "P4", ui: 0, art: "a5", des: "Fongicide mancozèbe", um: "kg", qd: 10, pu: 6500, frs: "g2", dem: "2026-11-18", souhait: "2026-11-20", par: "u4", valide: ["u9", "2026-11-18"], cmd: "2026-11-19", recs: [["2026-11-21", 10]], fact: ["PP-771", "2026-11-22"] });
  A({ pid: "P3", ui: 1, art: "a2", des: "Urée 46 %", um: "sac", qd: 10, pu: 21000, frs: "g1", dem: "2026-12-08", souhait: "2026-12-12", par: "u4", motif: "Deuxième apport d'azote" });
  A({ pid: "P4", ui: 0, art: "a4", des: "Emamectine benzoate", um: "litre", qd: 4, pu: 14000, frs: "g2", dem: "2026-12-07", souhait: "2026-12-10", par: "u4", urgent: true, motif: "Traitement contre la chenille", valide: ["u9", "2026-12-08"] });
  return { achats, fournisseurs, articles: [], mouvements: [] };
}


// ── Prospection commerciale : prospects fictifs, répartis sur plusieurs villes, à toutes les étapes ──
function prospectsDemo(secteur: Secteur): Prospect[] {
  let g = secteur === "BTP" ? 101 : 202;
  const r = () => ((g = (g * 16807) % 2147483647) / 2147483647);
  const choix = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const auj = new Date();
  const jour = (dec: number) => new Date(auj.getTime() - dec * 86400000).toISOString().slice(0, 10);
  const btp = secteur === "BTP";
  const cibles: [string, string, string[]][] = btp
    ? [["Particuliers et promoteurs", "Promoteur immobilier", ["Résidences", "Immobilière", "Habitat", "Les Jardins"]], ["Entreprises et collectivités", "Entreprise", ["Brasserie", "Logistique", "Industries", "Négoce"]], ["Entreprises et collectivités", "Administration", ["Mairie", "Délégation", "Hôpital", "Lycée"]], ["Hôtellerie et restauration", "Hôtel", ["Hôtel", "Résidence hôtelière"]], ["Particuliers et promoteurs", "Particulier", ["Villa", "Duplex"]]]
    : [["Grande distribution", "Supermarché", ["Supermarché", "Marché moderne"]], ["Grande distribution", "Grossiste", ["Grossiste", "Dépôt", "Centrale d'achat"]], ["Hôtellerie et restauration", "Hôtel", ["Hôtel", "Résidence"]], ["Hôtellerie et restauration", "Restaurant", ["Restaurant", "Maquis"]], ["Industrie et transformation", "Transformateur", ["Conserverie", "Jus", "Agro-transformation"]], ["Entreprises et collectivités", "Établissement scolaire", ["Collège", "Internat"]]];
  const noms = ["Le Wouri", "Les Palmiers", "La Sanaga", "Le Baobab", "Mont Fébé", "La Colline", "Le Manguier", "Les Cocotiers", "Étoile", "Horizon", "Kilimandjaro", "La Source", "Le Phare", "Bel Air", "Atlantique", "Sahel", "Mungo", "Nyong", "Bénoué", "Lac Bleu", "Akwa Palace", "Plateau", "Bonapriso", "Savane", "Équateur", "Rocher", "Panorama", "Océane", "Grand Nord", "Lumière"];
  const lieux: [string, number][] = [["Douala", 15], ["Yaoundé", 13], ["Bafoussam", 4], ["Kribi", 3], ["Limbé", 2], ["Buea", 2], ["Edéa", 2], ["Bamenda", 2], ["Garoua", 2], ["Ngaoundéré", 1], ["Bertoua", 1], ["Ebolowa", 1], ["Maroua", 1], ["Dschang", 1], ["Kumba", 1]];
  const villes = lieux.flatMap(([v, n]) => Array(n).fill(v) as string[]);
  const prenoms = ["M. Fouda", "Mme Ngo Bilong", "M. Tchatchoua", "Mme Abena", "M. Moussa", "Mme Etoundi", "M. Kamdem", "Mme Njoya", "M. Ayissi", "Mme Bella", "M. Djoumessi", "Mme Mvondo"];
  const commerciaux = ["u12", "u13"];
  const out: Prospect[] = [];
  const N = 52;
  for (let i = 0; i < N; i++) {
    const [categorie, type, mots] = choix(cibles);
    const ville = choix(villes);
    const v = VILLES[ville];
    const quartier = v.quartiers ? choix(Object.keys(v.quartiers)) : undefined;
    const base = quartier ? v.quartiers![quartier] : v.pos;
    const position: [number, number] = [+(base[0] + (r() - 0.5) * (quartier ? 0.012 : 0.03)).toFixed(5), +(base[1] + (r() - 0.5) * (quartier ? 0.012 : 0.03)).toFixed(5)];
    const commercialId = ville === "Yaoundé" || ville === "Bertoua" || ville === "Ebolowa" || ville === "Garoua" || ville === "Maroua" || ville === "Ngaoundéré" ? "u13" : choix(commerciaux);
    const debut = 5 + Math.floor(r() * 150);
    const potentiel = Math.round((btp ? 8 + r() * 120 : 1.5 + r() * 18)) * (btp ? 1_000_000 : 100_000);
    const p: Prospect = {
      id: `pr${i + 1}`, ref: `PRO-${auj.getFullYear()}-${String(i + 1).padStart(3, "0")}`,
      nom: `${choix(mots)} ${noms[i % noms.length]}`, categorie, type, interlocuteur: choix(prenoms),
      telephone: `+237 6${String(50 + Math.floor(r() * 49))} ${String(Math.floor(r() * 90) + 10)} ${String(Math.floor(r() * 90) + 10)} ${String(Math.floor(r() * 90) + 10)}`,
      region: v.region, ville, quartier, position, commercialId, source: choix(["Prospection terrain", "Recommandation", "Salon et événement", "Appel entrant", "Réseaux sociaux", "Fichier de prospects"]),
      identifieLe: jour(debut), potentiel, actions: [],
    };
    // progression dans l'entonnoir : beaucoup d'identifications, de moins en moins de conversions
    const x = r();
    const cible = x < 0.18 ? 0 : x < 0.42 ? 1 : x < 0.62 ? 2 : x < 0.8 ? 3 : 4;
    let t = debut;
    let k = 0;
    const act = (type: TypeAction, extra: Partial<ActionCommerciale>) => {
      t = Math.max(1, t - (3 + Math.floor(r() * 14)));
      p.actions.push({ id: `${p.id}-a${++k}`, type, date: jour(t), par: commercialId, canal: choix(["Visite sur site", "Appel téléphonique", "WhatsApp", "Rendez-vous au bureau", "Courriel"]), ...extra });
    };
    const prochaine = (objet: string) => {
      // certaines actions sont en retard, d'autres aujourd'hui ou à venir
      const y = r();
      const dec = y < 0.28 ? -(1 + Math.floor(r() * 12)) : y < 0.38 ? 0 : y < 0.45 ? -(50 + Math.floor(r() * 20)) : 1 + Math.floor(r() * 12);
      return { objet, date: new Date(auj.getTime() + dec * 86400000).toISOString().slice(0, 10) };
    };
    if (cible === 0 && r() < 0.6) p.actions = [];
    if (cible >= 1) act("contact", { abouti: r() < 0.8, note: "Présentation de l'offre", prochaine: cible === 1 ? prochaine(r() < 0.5 ? "Relance téléphonique" : "Rendez-vous de présentation") : undefined });
    if (cible >= 2) act("relance", { abouti: r() < 0.75, note: "Envoi du devis et des références", prochaine: cible === 2 ? prochaine(r() < 0.5 ? "Relance devis" : "Visite de qualification") : undefined });
    if (cible >= 3) {
      const pos = cible === 4 || r() < 0.75;
      act("qualification", { issue: pos ? "positive" : "negative", note: pos ? "Besoin confirmé, budget disponible" : "Pas de budget cette année", prochaine: cible === 3 && pos ? prochaine("Négociation et signature") : undefined });
      if (!pos && r() < 0.6) p.perdu = { le: p.actions[p.actions.length - 1].date, motif: "Pas de budget cette année" };
    }
    if (cible === 4) act("conversion", { montant: Math.round(potentiel * (0.3 + r() * 0.5) / 10000) * 10000, note: btp ? "Marché signé" : "Première commande livrée" });
    if (cible === 1 && r() < 0.12) p.perdu = { le: p.actions[0].date, motif: "Déjà engagé avec un concurrent" };
    out.push(p);
  }
  return out;
}
