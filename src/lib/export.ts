// Restitution des données d'une entreprise (droit à la portabilité) : classeur Excel et fichiers CSV
import { ETAPES, etapeDe, suivi } from "./prospection";
import { extrasPourExport } from "./adaptation";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import type { Donnees } from "./types";
import { numeroDepense } from "./achats";

type Ligne = Record<string, string | number>;
const nomU = (d: Donnees, pid: string, uid: string) => { const p = d.projets.find((x) => x.id === pid); return { projet: p?.nom ?? "", unite: p?.unites.find((u) => u.id === uid)?.nom ?? "" }; };
const nomP = (d: Donnees, id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? id;

/** Toutes les données créées par l'entreprise, table par table, en clair (sans les empreintes des codes ni les photos) */
export function tables(d: Donnees): { nom: string; lignes: Ligne[] }[] {
  const e = d.entreprise;
  const t: { nom: string; lignes: Ligne[] }[] = [
    { nom: "Entreprise", lignes: [{ Nom: e.nom, Ville: e.ville, Secteur: e.secteur === "AGRI" ? "Agriculture" : "BTP", Devise: e.devise, "Licence jusqu'au": e.licence.fin, "Statut licence": e.licence.statut === "essai" ? "Essai" : "Active", "Utilisateurs max": e.licence.utilisateursMax, "Seuil double validation": e.seuilDoubleValidation }] },
    { nom: "Utilisateurs", lignes: d.utilisateurs.map((u) => ({ Identifiant: u.id, Nom: u.nom, Fonction: u.fonction, Rôle: u.role, Projets: u.projets === "tous" ? "Tous" : u.projets.join(", "), Actif: u.actif ? "Oui" : "Non" })) },
    { nom: "Projets", lignes: d.projets.map((p) => ({ Identifiant: p.id, Nom: p.nom, Lieu: p.lieu, Client: p.client, "Début prévu": p.debutPrevu, "Fin prévue": p.finPrevue, "Montant du marché": p.montantMarche ?? "", "Prix de vente / kg": p.prixVenteKg ?? "", "Marge visée %": p.margeVisee, Statut: p.statut })) },
    { nom: "Lots et parcelles", lignes: d.projets.flatMap((p) => p.unites.map((u) => ({ Projet: p.nom, Nom: u.nom, Culture: u.culture ?? "", Quantité: u.quantite, Unité: u.uniteMesure, "Rendement prévu kg/ha": u.rendementPrevuKgHa ?? "", "Début prévu": u.debutPrevu, "Fin prévue": u.finPrevue }))) },
    { nom: "Budget", lignes: d.projets.flatMap((p) => p.budget.map((l) => ({ Projet: p.nom, "Lot / parcelle": p.unites.find((u) => u.id === l.uniteId)?.nom ?? "", Poste: l.poste, Libellé: l.libelle, Montant: l.montant }))) },
    { nom: "Dépenses", lignes: d.depenses.map((x) => ({ "N°": numeroDepense(d, x), Date: x.date, ...(({ projet, unite }) => ({ Projet: projet, "Lot / parcelle": unite }))(nomU(d, x.projetId, x.uniteId)), Poste: x.poste, Libellé: x.libelle, Fournisseur: x.fournisseur, Type: x.nature ?? "", Quantité: x.quantite ?? "", Unité: x.uniteMesure ?? "", "Prix unitaire": x.prixUnitaire ?? "", Montant: x.montant, Payé: x.regle ?? x.montant, Paiement: x.paiement, "N° facture": x.numeroFacture ?? "", Statut: x.statut, "Validé par": x.validations.map((v) => nomP(d, v.par)).join(", "), "Saisie par": nomP(d, x.auteurId), "Justificatif photo": x.photo ? "Oui" : "Non", "Motif de rejet": x.motifRejet ?? "", ...extrasPourExport(d, "depense", x.extra) })) },
    { nom: "Avancements", lignes: d.avancements.map((x) => ({ Date: x.date, ...(({ projet, unite }) => ({ Projet: projet, "Lot / parcelle": unite }))(nomU(d, x.projetId, x.uniteId)), "Avancement %": x.pourcentage, Stade: x.stade ?? "", "Récolte kg": x.recolteKg ?? "", "Pertes kg": x.perteKg ?? "", Note: x.note, Statut: x.statut, "Déclaré par": nomP(d, x.auteurId), ...extrasPourExport(d, "avancement", x.extra) })) },
    { nom: "Recettes", lignes: d.recettes.map((x) => ({ Date: x.date, Projet: d.projets.find((p) => p.id === x.projetId)?.nom ?? "", Type: x.type, Libellé: x.libelle, Montant: x.montant, Encaissé: x.encaisse, "Quantité kg": x.quantiteKg ?? "", Échéance: x.echeance ?? "", ...extrasPourExport(d, "recette", x.extra) })) },
    { nom: "Journal d'audit", lignes: d.journal.map((j) => ({ "Date et heure": j.le, Par: nomP(d, j.par), Action: j.action, Objet: j.objet, Détail: j.detail })) },
  ];
  if (d.prospects?.length) t.push(
    { nom: "Prospects", lignes: d.prospects.map((x) => ({ "Réf.": x.ref, Prospect: x.nom, Catégorie: x.categorie, Type: x.type, Interlocuteur: x.interlocuteur ?? "", Téléphone: x.telephone ?? "", Région: x.region, Ville: x.ville, Quartier: x.quartier ?? "", Commercial: nomP(d, x.commercialId), Source: x.source ?? "", "Identifié le": x.identifieLe, "Étape atteinte": ETAPES[etapeDe(x)], Situation: suivi(x).texte, Potentiel: x.potentiel ?? "", "Montant converti": x.actions.find((a) => a.type === "conversion")?.montant ?? "", Perdu: x.perdu?.motif ?? "" })) },
    { nom: "Actions commerciales", lignes: d.prospects.flatMap((x) => x.actions.map((a) => ({ Date: a.date, Prospect: x.nom, Action: a.type, Canal: a.canal ?? "", Abouti: a.abouti === undefined ? "" : a.abouti ? "Oui" : "Non", Résultat: a.issue ?? "", Montant: a.montant ?? "", Note: a.note ?? "", "Prochaine action": a.prochaine ? `${a.prochaine.objet} le ${a.prochaine.date}` : "", Par: nomP(d, a.par) }))) },
  );
  const nomF = (id?: string) => (d.fournisseurs ?? []).find((f) => f.id === id)?.nom ?? "";
  t.push(
    { nom: "Fournisseurs", lignes: (d.fournisseurs ?? []).map((f) => ({ Nom: f.nom, Type: f.type, Téléphone: f.telephone, "E-mail": f.email ?? "", Quartier: f.quartier, "Note moyenne": f.notes.length ? Math.round((f.notes.reduce((s, n) => s + n.etoiles, 0) / f.notes.length) * 10) / 10 : "", Actif: f.actif ? "Oui" : "Non" })) },
    { nom: "Achats", lignes: (d.achats ?? []).map((a) => ({ "N° demande": a.numero, "N° bon de commande": a.bc ?? "", "Demandé le": a.demandeLe.slice(0, 10), ...nomU(d, a.projetId, a.uniteId), Poste: a.poste, Produit: a.designation, Unité: a.uniteMesure, "Quantité demandée": a.quantiteDemandee, "Quantité validée": a.quantite, "Prix unitaire": a.prixUnitaire, Fournisseur: nomF(a.fournisseurId), Urgent: a.urgent ? "Oui" : "Non", Étape: a.etape, "Demandé par": nomP(d, a.demandeurId), "Validé par": (a.validation ?? []).map((v) => nomP(d, v.par)).join(", "), "Motif de rejet": a.motifRejet ?? "", "Quantité reçue": a.receptions.reduce((s, r) => s + r.quantite, 0), "N° facture": a.facture?.numero ?? "", "Facture TTC": a.facture ? a.facture.montantHT + a.facture.tva : "", Payé: a.reglements.reduce((s, r) => s + r.montant, 0), "Écarts au rapprochement": a.facture?.ecarts.join(" ") ?? "" })) },
  );
  const a = d.agri;
  if (a) t.push(
    { nom: "Journaliers", lignes: a.ouvriers.map((o) => ({ Nom: o.nom, Téléphone: o.telephone, "Mode de paie": o.mode, Tarif: o.tarif, Travail: o.travail, Actif: o.actif ? "Oui" : "Non" })) },
    { nom: "Pointages", lignes: a.pointages.map((x) => ({ Date: x.date, Journalier: a.ouvriers.find((o) => o.id === x.ouvrierId)?.nom ?? "", ...(({ projet, unite }) => ({ Campagne: projet, Parcelle: unite }))(nomU(d, x.projetId, x.uniteId)), Travail: x.travail, Quantité: x.quantite, Montant: x.montant, Statut: x.statut, "Payé le": x.payeLe ?? "" })) },
    { nom: "Prestataires", lignes: a.contrats.map((c) => ({ Prestataire: c.prestataire, Téléphone: c.telephone, Travail: c.travail, Quantité: c.quantite, Unité: c.unite, "Prix unitaire": c.prixUnitaire, "Réalisé validé": c.realisations.filter((r) => r.statut === "validee").reduce((s, r) => s + r.quantite, 0), Payé: c.paiements.reduce((s, p) => s + p.montant, 0) })) },
    { nom: "Articles magasin", lignes: a.articles.map((x) => ({ Article: x.nom, Type: x.type, Unité: x.unite, "Seuil d'alerte": x.seuilAlerte, Péremption: x.peremption ?? "", "Fournisseur / acheteur": x.fournisseur ?? "", "Prix unitaire": x.prixUnitaire ?? "" })) },
    { nom: "Mouvements magasin", lignes: a.mouvements.map((m) => ({ Date: m.date, Article: a.articles.find((x) => x.id === m.articleId)?.nom ?? "", Sens: m.sens, Quantité: m.quantite, ...(m.projetId ? nomU(d, m.projetId, m.uniteId!) : { projet: "", unite: "" }), Motif: m.motif, "Appliqué sur la parcelle": m.application?.quantite ?? "", "Rapporté au magasin": m.application?.retour ?? "", "Confirmé par": m.application ? nomP(d, m.application.par) : "", "Explication": m.application?.note ?? "" })) },
    { nom: "Clients", lignes: (a.clients ?? []).map((c) => ({ Nom: c.nom, Type: c.type, Téléphone: c.telephone ?? "", Ville: c.ville ?? "", "Délai de paiement (jours)": c.delaiPaiementJours })) },
    { nom: "Bons de livraison", lignes: (a.livraisons ?? []).map((l) => ({ Numéro: l.numero, Client: a.clients?.find((c) => c.id === l.clientId)?.nom ?? "", Produit: a.articles.find((x) => x.id === l.articleId)?.nom ?? "", Commandé: l.quantite, "Prix unitaire": l.prixUnitaire, "Prévue le": l.datePrevue, "Chargé le": l.chargement?.le ?? "", Chargé: l.chargement?.quantite ?? "", "Livré le": l.reception?.le ?? "", Reçu: l.reception?.quantite ?? "", Perte: l.chargement && l.reception ? l.chargement.quantite - l.reception.quantite : "", Explication: l.reception?.note ?? "", Annulé: l.annulation?.motif ?? "" })) },
    { nom: "Inventaires", lignes: (a.inventaires ?? []).flatMap((x) => x.lignes.map((l) => ({ Date: x.date, Statut: x.statut, Article: a.articles.find((y) => y.id === l.articleId)?.nom ?? "", Théorique: l.theorique, Compté: l.compte, Écart: l.compte - l.theorique, Explication: l.note ?? "", "Compté par": nomP(d, x.par), "Validé par": x.validePar ? nomP(d, x.validePar) : "" }))) },
    { nom: "Avances aux ouvriers", lignes: (a.avances ?? []).map((x) => ({ Date: x.date, Ouvrier: a.ouvriers.find((o) => o.id === x.ouvrierId)?.nom ?? "", Montant: x.montant, Mode: x.mode, Référence: x.reference ?? "", Motif: x.motif, "Versée par": nomP(d, x.par), "Déjà retenu": x.deductions.reduce((s, y) => s + y.montant, 0) })) },
    { nom: "Accidents du travail", lignes: (a.accidents ?? []).map((x) => ({ Date: x.date, Heure: x.heure, ...nomU(d, x.projetId, x.uniteId), Victime: a.ouvriers.find((o) => o.id === x.ouvrierId)?.nom ?? "", Fonction: x.fonction, Cause: x.cause, Circonstances: x.circonstances, Blessures: x.blessures, Gravité: x.gravite, "Premiers secours": x.premiersSecours ? "oui" : "non", Évacuation: x.evacuation, "Centre de santé": x.centreSante ?? "", Témoins: x.temoins.join(", "), "Déclaré CNPS le": x.cnps?.le ?? "", "Référence CNPS": x.cnps?.reference ?? "", "Reprise le": x.reprise?.le ?? "" })) },
    { nom: "Cahier de culture", lignes: a.cahier.map((n) => ({ Date: n.date, ...nomU(d, n.projetId, n.uniteId), Type: n.type, Texte: n.texte, Produit: n.produit ?? "", Recommandation: n.recommandation ?? "", Auteur: nomP(d, n.auteurId) })) },
    { nom: "Santé des parcelles", lignes: (a.incidents ?? []).map((i) => ({ "Détecté le": i.detecteLe, ...nomU(d, i.projetId, i.uniteId), Maladie: i.maladie, Gravité: i.gravite, "Surface %": i.surfacePct, Statut: i.statut, Traitements: i.traitements.map((x) => `${x.date} ${x.produit} ${x.dose}`.trim()).join(" ; "), "Clos le": i.clotureLe ?? "", "Perte kg": i.perteKg ?? "" })) },
  );
  return t;
}

const nomFichier = (d: Donnees, ext: string) => `${d.entreprise.nom.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}-donnees-${new Date().toISOString().slice(0, 10)}.${ext}`;

export function classeurExcel(d: Donnees): { nom: string; blob: Blob } {
  const wb = XLSX.utils.book_new();
  for (const t of tables(d)) {
    const ws = XLSX.utils.json_to_sheet(t.lignes.length ? t.lignes : [{ Information: "Aucune donnée" }]);
    XLSX.utils.book_append_sheet(wb, ws, t.nom.slice(0, 31));
  }
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return { nom: nomFichier(d, "xlsx"), blob: new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) };
}

const csv = (lignes: Ligne[]) => {
  if (!lignes.length) return "﻿Information\nAucune donnée\n";
  const cols = Object.keys(lignes[0]);
  const cell = (v: unknown) => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + [cols.map(cell).join(";"), ...lignes.map((l) => cols.map((c) => cell(l[c])).join(";"))].join("\r\n") + "\r\n";
};

export async function archiveCsv(d: Donnees): Promise<{ nom: string; blob: Blob }> {
  const zip = new JSZip();
  tables(d).forEach((t, i) => zip.file(`${String(i + 1).padStart(2, "0")}-${t.nom.replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`, csv(t.lignes)));
  zip.file("LISEZ-MOI.txt", `Données de ${d.entreprise.nom} exportées le ${new Date().toLocaleString("fr-FR")}.\r\nFichiers CSV séparés par des points-virgules, encodage UTF-8 : ils s'ouvrent dans Excel ou LibreOffice.\r\nLes codes personnels (empreintes chiffrées) et les photos de justificatifs ne sont pas inclus.\r\n`);
  return { nom: nomFichier(d, "zip"), blob: await zip.generateAsync({ type: "blob" }) };
}

/** Résumé chiffré de ce qui est restitué */
export const resume = (d: Donnees) => tables(d).filter((t) => t.lignes.length).map((t) => `${t.nom} : ${t.lignes.length}`).join(" · ");
