// Rapport de la semaine : une version par volet (direction, finances, technique, équipe, magasin, santé),
// construite avec les mêmes droits que les rôles de l'application, puis envoyée en un clic
// (WhatsApp, e-mail ou partage du téléphone). Gratuit : ni serveur, ni clé API, ni envoi automatique.
import type { Donnees, Role, Utilisateur, Volet } from "./types";
import { fcfa, kg } from "./calc";
import { repondre, type Reponse } from "./assistant";
import { voc } from "./vocab";
import { peut } from "./perm";

export const VOLETS: Record<Volet, { nom: string; pour: string; contenu: string; role: Role }> = {
  direction: { nom: "Direction", pour: "DG ou exploitant, contrôleur de gestion, associés, bailleurs", contenu: "Marge, coûts, trésorerie, ce qui gagne et ce qui perd, priorités de la semaine", role: "dg" },
  finances: { nom: "Finances", pour: "Comptable / RAF", contenu: "Caisse, encaissements, créances, paies et factures à payer", role: "comptable" },
  technique: { nom: "Technique", pour: "Chef d'exploitation, conducteur de travaux", contenu: "Avancement, retards, récoltes et pertes, stocks critiques, alertes de terrain", role: "chef_exploitation" },
  equipe: { nom: "Équipe", pour: "Chefs d'équipe, chefs de chantier", contenu: "Avancement de leurs parcelles ou lots, alertes de terrain qui les concernent", role: "chef_terrain" },
  magasin: { nom: "Magasin", pour: "Magasinier", contenu: "Ruptures, articles sous le seuil, entrées et sorties de la semaine", role: "magasinier" },
  sante: { nom: "Santé des cultures", pour: "Vétérinaire ou conseiller externe", contenu: "Foyers de maladie actifs et traitements de la semaine", role: "conseiller" },
};
/** Volet conseillé pour chaque rôle de l'application */
export const voletDuRole = (r: Role): Volet | null =>
  r === "dg" || r === "controleur" ? "direction" : r === "comptable" ? "finances" : r === "chef_exploitation" ? "technique" : r === "chef_terrain" ? "equipe" : r === "magasinier" ? "magasin" : r === "conseiller" ? "sante" : null;

export { semaine } from "./semaine";
import { semaine } from "./semaine";

const nbf = (n: number) => n.toLocaleString("fr-FR");
const section = (titre: string, r: Reponse, max = 900, avecLignes = true) => {
  const lignes = [r.texte.split("\n").filter(Boolean).join("\n"), ...(avecLignes ? r.lignes ?? [] : []).slice(0, 8).map((l) => `• ${l.libelle} : ${l.valeur}`)].filter(Boolean).join("\n");
  return `*${titre}*\n${lignes.length > max ? lignes.slice(0, max).replace(/\s+\S*$/, "") + "…" : lignes}`;
};

/** Texte du rapport (WhatsApp et e-mail) pour un volet, un périmètre de projets et une semaine */
export function texteHebdo(d: Donnees, volet: Volet, projets: string[] | "tous", sem = semaine()): string {
  const A = d.entreprise.secteur === "AGRI", v = voc(d.entreprise.secteur);
  const lecteur: Utilisateur = { id: "rapport-hebdo", nom: "Rapport", fonction: VOLETS[volet].nom, role: VOLETS[volet].role, projets, actif: true };
  const r = lecteur.role;
  const ids = new Set(d.projets.filter((p) => projets === "tous" || projets.includes(p.id)).map((p) => p.id));
  const dans = (date: string) => date >= sem.debut && date <= sem.fin;
  const L: string[] = [`*Rapport de la semaine · ${d.entreprise.nom}*`, `Semaine ${sem.libelle} · volet ${VOLETS[volet].nom.toLowerCase()}`, ""];

  // Ce qui s'est passé pendant la semaine
  const act: string[] = [];
  const deps = d.depenses.filter((x) => ids.has(x.projetId) && dans(x.date) && x.statut !== "rejetee" && x.statut !== "annulee");
  if (peut.voirFinances(r) && volet !== "magasin" && volet !== "sante") act.push(!deps.length ? "• Dépenses saisies : aucune" : `• Dépenses saisies : ${nbf(deps.length)} pour ${fcfa(deps.reduce((s, x) => s + x.montant, 0))}${deps.some((x) => x.statut === "en_attente") ? ` (dont ${nbf(deps.filter((x) => x.statut === "en_attente").length)} en attente de validation)` : ""}`);
  const avs = d.avancements.filter((x) => ids.has(x.projetId) && dans(x.date));
  if (volet !== "finances" && volet !== "magasin") act.push(`• Déclarations ${A ? "de stade cultural" : "d'avancement"} : ${avs.length ? nbf(avs.length) : "aucune"}`);
  if (A && volet !== "finances" && volet !== "magasin") { const rec = avs.reduce((s, x) => s + (x.recolteKg ?? 0), 0), per = avs.reduce((s, x) => s + (x.perteKg ?? 0), 0); if (rec) act.push(`• Récolté : ${kg(rec)}${per ? `, dont ${kg(per)} perdus` : ""}`); }
  if (volet === "direction" || volet === "finances") {
    const rec = d.recettes.filter((x) => ids.has(x.projetId) && dans(x.date));
    act.push(`• ${A ? "Ventes" : "Décomptes"} de la semaine : ${fcfa(rec.reduce((s, x) => s + x.montant, 0))}, dont ${fcfa(rec.reduce((s, x) => s + x.encaisse, 0))} encaissés`);
  }
  if (A && (volet === "technique" || volet === "equipe")) { const pts = (d.agri?.pointages ?? []).filter((x) => ids.has(x.projetId) && dans(x.date)); if (pts.length) { const n = new Set(pts.map((x) => x.ouvrierId)).size; act.push(`• Journaliers pointés : ${nbf(n)} personne${n > 1 ? "s" : ""}, ${nbf(pts.length)} pointage${pts.length > 1 ? "s" : ""}`); } }
  if (A && volet === "magasin") { const mv = (d.agri?.mouvements ?? []).filter((x) => dans(x.date)); act.push(`• Mouvements de stock : ${nbf(mv.filter((x) => x.sens === "entree").length)} entrées, ${nbf(mv.filter((x) => x.sens === "sortie").length)} sorties`); }
  if (act.length) L.push("*Cette semaine*", ...act, "");

  // La situation, vue avec les droits du volet
  const q = (question: string) => repondre(d, lecteur, question);
  const blocs: string[] = [];
  if (volet === "direction") { blocs.push(section("La situation", q("Explique-moi le tableau de bord"), 1600, false)); if (A && peut.tresorerie(r)) blocs.push(section("Trésorerie", q("Combien j'ai en caisse ?"), 500)); }
  if (volet === "finances") { if (A) blocs.push(section("Caisse", q("Combien j'ai en caisse ?"), 500)); blocs.push(section("À encaisser", q("Qui nous doit de l'argent ?"), 500)); if (A) blocs.push(section("Paie", q("Combien je dois aux ouvriers ?"), 500)); }
  if (volet === "technique" || volet === "equipe") { blocs.push(section(`Où en sont les ${v.projets.toLowerCase()}`, q(`Où en est chaque ${v.projet} ?`), 900)); blocs.push(section("Alertes", q("Quelles sont les alertes rouges ?"), 700)); }
  if (volet === "technique" || volet === "magasin") blocs.push(section("Magasin", q("Qu'est-ce qui manque au magasin ?"), 600));
  if (volet === "sante") {
    const foyers = (d.agri?.incidents ?? []).filter((x) => ids.has(x.projetId) && ["detecte", "en_traitement", "surveillance"].includes(x.statut));
    blocs.push(`*Foyers de maladie actifs : ${nbf(foyers.length)}*\n${foyers.slice(0, 8).map((x) => { const p = d.projets.find((y) => y.id === x.projetId); return `• ${p?.unites.find((u) => u.id === x.uniteId)?.nom ?? ""} (${p?.nom ?? ""}) : ${x.maladie}, ${x.statut === "detecte" ? "non traité" : x.statut === "en_traitement" ? "en traitement" : "sous surveillance"}`; }).join("\n") || "Aucun foyer actif."}`);
  }
  L.push(...blocs.flatMap((b) => [b, ""]));
  L.push("Le détail, les graphiques et les explications sont dans l'application.", "Project Performance Manager");
  return L.join("\n").replace(/\n{3,}/g, "\n\n");
}
