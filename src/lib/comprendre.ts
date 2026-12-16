// « Comprendre ce chiffre » : pour chaque indicateur, le constat, le calcul avec les vrais chiffres,
// d'où il vient (décomposition cliquable jusqu'au détail), pourquoi, et ce qu'il faut décider.
import type { Donnees, Projet, Utilisateur, Poste, Role } from "./types";
import { indicateurs, alertes, aujourdhui, avancementUnite, dateFr, devise, kg, lignePoste, dec, fcfa, NOMS_POSTES, type Indicateurs } from "./calc";
import { analyse, ecarts, ventilation, CATEGORIES_IND, NATURES_ANA, flux, type NatureAna } from "./analytique";
import { projetsVisibles, peut } from "./perm";
import { voc } from "./vocab";
import { nomClient } from "./ventes";
import { planTresorerie, soldeAu, aPayer7j } from "./terrain";
import { expliquerProjet, expliquerTableau } from "./assistant";
import type { Presentation, Diapo, Ton } from "./presentation";

export type { IdKpi } from "./kpiNoms";
import type { IdKpi } from "./kpiNoms";
export type TonK = "gain" | "perte" | "alerte" | "neutre";
export interface Terme { label: string; valeur: string; op?: "+" | "−" | "×" | "÷" | "="; ton?: TonK }
export interface Barre { label: string; sous?: string; valeur: number; affiche: string; ton?: TonK; lien?: string }
export interface Explication {
  id: IdKpi; titre: string; perimetre: string; projetId?: string;
  valeur: string; ton: TonK; statut: string; seuil: string;
  constat: string;
  reperes: { label: string; valeur: string; ton?: TonK }[];
  calcul: { termes: Terme[]; note: string };
  decomposition: { titre: string; aide?: string; items: Barre[] }[];
  causes: { titre: string; texte: string; montant?: string; ton?: TonK; poids?: number }[];
  sensibilite: string[];
  decisions: string[];
  tableau?: { titre: string; colonnes: string[]; lignes: string[][] };
  liens: { libelle: string; href: string }[];
  commentaire: string[];
  autres: IdKpi[];
  portee: { id: string; nom: string }[]; // périmètres proposés : "" = tous
}

export { NOMS_KPI } from "./kpiNoms";
import { NOMS_KPI } from "./kpiNoms";

export const nomKpi = (id: IdKpi, secteur: "AGRI" | "BTP") => NOMS_KPI[id].replace("des projets", secteur === "AGRI" ? "des campagnes" : "des chantiers");
/** Qui peut ouvrir quelle page */
export function permisKpi(id: IdKpi, r: Role, secteur: "AGRI" | "BTP"): boolean {
  const A = secteur === "AGRI";
  switch (id) {
    case "marge": case "cout": case "avancement": return peut.voirMarge(r);
    case "tresorerie": case "creances": return peut.voirFinances(r);
    case "cout-revient": case "structure": case "ecarts": return A && peut.voirMarge(r) && peut.analytique(r);
    case "caisse": return A && peut.tresorerie(r);
  }
}
export const lienKpi = (id: IdKpi, projetId?: string) => `#/app/kpi/${id}${projetId ? `/${projetId}` : ""}`;

const M = (n: number) => { const a = Math.abs(n), sg = n < 0 && Math.round(a) > 0 ? "−" : ""; return a >= 1e6 ? `${sg}${(a / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: a >= 1e8 ? 0 : 1 })} M ${devise()}` : `${sg}${fcfa(a)}`; };
const pct = (n: number, d = 0) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: d }).replace(/^-/, "−")} %`;
const S = (n: number) => (n > 0 ? "+" : "") + M(n);
const fkg = (n: number) => `${dec(n, 0)} ${devise()}/kg`;
const court = (p: Projet) => p.nom.split(/\s+[–-]\s+/)[0];
const uniq = (l: string[]) => [...new Set(l.filter(Boolean))];

function decisionsDe(d: Donnees, ids: string[], max = 4) {
  const al = alertes(d).filter((a) => a.projetId && ids.includes(a.projetId)).sort((a, b) => (a.gravite === "rouge" ? 0 : 1) - (b.gravite === "rouge" ? 0 : 1));
  return uniq(al.map((a) => a.decision)).slice(0, max);
}

/** Poste par poste : budget, déjà consommé ou engagé, projection à la fin au rythme de l'avancement */
function postes(d: Donnees, p: Projet, av: number) {
  const out = (Object.keys(NOMS_POSTES) as Poste[]).map((po) => {
    let b = 0, use = 0;
    for (const u of p.unites) { const l = lignePoste(d, p.id, u.id, po); b += l.budget; use += l.valide + l.attente + l.engage; }
    const proj = av > 0 ? Math.max(use, (use / av) * 100) : Math.max(use, b);
    return { po, nom: NOMS_POSTES[po], b, use, proj, ecart: proj - b, pct: b ? (use / b) * 100 : 0 };
  }).filter((x) => x.b > 0 || x.use > 0);
  return out.sort((a, b) => b.ecart - a.ecart);
}
function lotsEnDerive(d: Donnees, p: Projet, av: number) {
  return p.unites.flatMap((u) => (Object.keys(NOMS_POSTES) as Poste[]).map((po) => {
    const l = lignePoste(d, p.id, u.id, po), use = l.valide + l.attente + l.engage;
    return { u, po, b: l.budget, use, pct: l.budget ? (use / l.budget) * 100 : 0 };
  })).filter((x) => x.b > 0 && x.pct > Math.max(100, av + 15)).sort((a, b) => (b.use - b.b) - (a.use - a.b));
}

export function expliquerKpi(d: Donnees, moi: Utilisateur, id: IdKpi, projetId?: string): Explication | null {
  const s = d.entreprise.secteur, A = s === "AGRI", v = voc(s), r = moi.role, auj = aujourdhui();
  if (!permisKpi(id, r, s)) return null;
  const vis = projetsVisibles(moi, d.projets);
  const actifs = vis.filter((p) => p.statut === "actif");
  const P = projetId ? vis.find((p) => p.id === projetId) : undefined;
  if (projetId && !P) return null;
  const ps = P ? [P] : actifs;
  const K = new Map<string, Indicateurs>(); const k = (p: Projet) => { if (!K.has(p.id)) K.set(p.id, indicateurs(d, p)); return K.get(p.id)!; };
  const L = ps.map((p) => ({ p, x: k(p) }));
  const somme = (f: (x: Indicateurs) => number) => L.reduce((t, y) => t + f(y.x), 0);
  const perimetre = P ? P.nom : `${ps.length} ${ps.length > 1 ? v.projets.toLowerCase() : v.projet} en cours`;
  const ids = ps.map((p) => p.id);
  const portee = [{ id: "", nom: `Tous les ${v.projets.toLowerCase()} en cours` }, ...actifs.map((p) => ({ id: p.id, nom: p.nom })), ...(P && P.statut !== "actif" ? [{ id: P.id, nom: P.nom }] : [])];
  const base = { id, titre: NOMS_KPI[id].replace("des projets", `des ${v.projets.toLowerCase()}`), perimetre, projetId: P?.id, portee, sensibilite: [] as string[] };
  const commentaireAssistant = () => (P ? expliquerProjet(d, P, undefined, k(P), r) : expliquerTableau(d, ps, k, r)).texte.split("\n");
  const drill = (kid: IdKpi) => (p: Projet) => (P ? undefined : lienKpi(kid, p.id));

  /** Pont : marge prévue → effet production (AGRI) → effet coûts → marge projetée */
  const pont = (p: Projet, x: Indicateurs): Barre[] => {
    const caPrevu = A ? x.productionPrevueKg * (p.prixVenteKg ?? 0) : x.chiffreAffaires;
    const prevue = caPrevu - x.budget, effProd = x.chiffreAffaires - caPrevu, effCout = -(x.coutTerminaison - x.budget);
    const t = (n: number): TonK => (n < 0 ? "perte" : "gain");
    return [
      { label: "Marge prévue au départ", sous: `${A ? `${kg(x.productionPrevueKg)} prévus × ${fkg(p.prixVenteKg ?? 0)}` : "Montant du marché"} − budget ${M(x.budget)}`, valeur: prevue, affiche: M(prevue), ton: "neutre" },
      ...(A && Math.abs(effProd) > 1 ? [{ label: "Effet de la production", sous: `${kg(x.productionEstimeeKg)} attendus au lieu de ${kg(x.productionPrevueKg)}`, valeur: effProd, affiche: S(effProd), ton: t(effProd) }] : []),
      { label: "Effet des coûts", sous: `coût projeté ${M(x.coutTerminaison)} pour un budget de ${M(x.budget)}`, valeur: effCout, affiche: S(effCout), ton: t(effCout) },
      { label: "Marge à terminaison", valeur: x.margeTerminaison, affiche: M(x.margeTerminaison), ton: t(x.margeTerminaison) },
    ];
  };

  // ─────────────── Marge à terminaison ───────────────
  if (id === "marge") {
    const ca = somme((x) => x.chiffreAffaires), cat = somme((x) => x.coutTerminaison), mg = ca - cat;
    const obj = ca ? L.reduce((t, y) => t + y.x.chiffreAffaires * y.p.margeVisee, 0) / ca : 0;
    const mpct = ca ? (mg / ca) * 100 : 0;
    const ton: TonK = mg < 0 ? "perte" : mpct < obj ? "alerte" : "gain";
    const causes: Explication["causes"] = [];
    for (const { p, x } of L) {
      if (x.ecartTerminaison > 0) causes.push({ titre: `${court(p)} : dépassement des coûts`, texte: `Le coût final est projeté à ${M(x.coutTerminaison)} pour un budget de ${M(x.budget)} (${pct(x.ecartPct)} de plus). ${x.ipc !== null && x.ipc < 1 ? `Chaque franc dépensé ne produit que ${dec(x.ipc, 2)} franc de travail prévu.` : ""}`.trim(), montant: `−${M(x.ecartTerminaison)}`, ton: "perte", poids: x.ecartTerminaison });
      if (A && x.productionPrevueKg > 0 && x.productionEstimeeKg < x.productionPrevueKg * 0.97) {
        const manque = (x.productionPrevueKg - x.productionEstimeeKg) * (p.prixVenteKg ?? 0);
        causes.push({ titre: `${court(p)} : production inférieure au prévu`, texte: `${kg(x.productionEstimeeKg)} attendus pour ${kg(x.productionPrevueKg)} prévus${x.perteKg ? `, dont ${kg(x.perteKg)} perdus après récolte (${pct(x.tauxPerte ?? 0, 1)})` : ""}. Au prix prévu, c'est autant de chiffre d'affaires en moins.`, montant: `−${M(manque)}`, ton: "perte", poids: manque });
      }
      if (A && x.coutKg !== null && p.prixVenteKg && x.coutKg > p.prixVenteKg) causes.push({ titre: `${court(p)} : vendu sous le coût`, texte: `Chaque kilo coûte ${fkg(x.coutKg)} et se vend ${fkg(p.prixVenteKg)}. Il faudrait produire ${kg(x.seuilKg ?? 0)} pour couvrir les coûts.`, montant: `−${M((x.coutKg - p.prixVenteKg) * x.productionEstimeeKg)}`, ton: "perte", poids: (x.coutKg - p.prixVenteKg) * x.productionEstimeeKg });
      if (x.margeTerminaison >= 0 && x.margePct < p.margeVisee) causes.push({ titre: `${court(p)} : marge sous l'objectif`, texte: `${pct(x.margePct, 1)} de marge pour un objectif de ${pct(p.margeVisee)}.`, montant: `−${M(((p.margeVisee - x.margePct) / 100) * x.chiffreAffaires)}`, ton: "alerte", poids: ((p.margeVisee - x.margePct) / 100) * x.chiffreAffaires });
    }
    const gagnants = L.filter((y) => y.x.margeTerminaison > 0).sort((a, b) => b.x.margeTerminaison - a.x.margeTerminaison);
    if (!P && gagnants.length) causes.push({ titre: `Ce qui porte la marge`, texte: gagnants.slice(0, 2).map((y) => `${y.p.nom} (${M(y.x.margeTerminaison)}, ${pct(y.x.margePct, 1)} du chiffre d'affaires)`).join(" ; ") + ".", montant: `+${M(gagnants.reduce((t, y) => t + y.x.margeTerminaison, 0))}`, ton: "gain" });
    const sens: string[] = [];
    if (ca > 0) sens.push(`Une hausse de 5 % du ${A ? "prix de vente" : "montant facturé (avenant)"} ajouterait ${M(ca * 0.05)} de marge.`);
    if (cat > 0) sens.push(`Économiser 5 % sur le coût restant à engager rapporterait ${M(L.reduce((t, y) => t + Math.max(0, y.x.coutTerminaison - y.x.reel), 0) * 0.05)}.`);
    const dec1 = P ? postes(d, P, k(P).avancement) : [];
    return {
      ...base, valeur: M(mg), ton, statut: ton === "perte" ? "En perte" : ton === "alerte" ? "Sous l'objectif" : "Au niveau de l'objectif",
      seuil: `Vert : marge au moins égale à l'objectif (${pct(obj, 1)} du chiffre d'affaires). Orange : positive mais sous l'objectif. Rouge : négative.`,
      constat: `Si rien ne change, ${P ? P.nom : `les ${v.projets.toLowerCase()} en cours`} ${mg >= 0 ? (P ? "dégagera" : "dégageront") : P ? "perdra" : "perdront"} ${M(Math.abs(mg))}, soit ${pct(mpct, 1)} du chiffre d'affaires attendu, pour un objectif de ${pct(obj, 1)}.`,
      reperes: [{ label: "Chiffre d'affaires attendu", valeur: M(ca) }, { label: "Coût à terminaison", valeur: M(cat) }, { label: "Marge visée", valeur: M((ca * obj) / 100) }, { label: "Écart à l'objectif", valeur: S(mg - (ca * obj) / 100), ton: mg - (ca * obj) / 100 < 0 ? "perte" : "gain" }],
      calcul: { termes: [{ label: "Chiffre d'affaires attendu", valeur: M(ca) }, { op: "−", label: "Coût à terminaison", valeur: M(cat) }, { op: "=", label: "Marge à terminaison", valeur: M(mg), ton }],
        note: A ? "Chiffre d'affaires attendu = production × prix de vente prévu. La production est la récolte nette (récolte moins pertes) dès que la récolte a commencé, sinon le rendement prévu × la surface. Le coût à terminaison projette les dépenses jusqu'à la fin au rythme actuel." : "Chiffre d'affaires = montant du marché + avenants signés. Le coût à terminaison projette les dépenses jusqu'à la fin du chantier au rythme constaté (voir la page Coût à terminaison)." },
      decomposition: P ? [{ titre: "De la marge prévue à la marge projetée", aide: "Ce que chaque effet a ajouté ou retiré à la marge prévue au départ.", items: pont(P, k(P)) }, { titre: "Dépassement projeté par poste", aide: "Coût projeté à la fin moins budget du poste : les barres rouges mangent la marge.", items: dec1.map((x) => ({ label: x.nom, sous: `${M(x.proj)} projetés pour ${M(x.b)} budgétés`, valeur: -x.ecart, affiche: S(-x.ecart), ton: x.ecart > 0 ? "perte" : "gain" })) }]
        : [{ titre: `Marge à terminaison par ${v.projet}`, aide: "Touchez une barre pour comprendre ce résultat en détail.", items: L.map(({ p, x }) => ({ label: p.nom, sous: `${pct(x.margePct, 1)} du CA · objectif ${pct(p.margeVisee)}`, valeur: x.margeTerminaison, affiche: M(x.margeTerminaison), ton: (x.margeTerminaison < 0 ? "perte" : x.margePct < p.margeVisee ? "alerte" : "gain") as TonK, lien: drill("marge")(p) })).sort((a, b) => a.valeur - b.valeur) }],
      causes: causes.sort((a, b) => (a.ton === "gain" ? 1 : 0) - (b.ton === "gain" ? 1 : 0) || (b.poids ?? 0) - (a.poids ?? 0)), sensibilite: sens,
      decisions: uniq([...decisionsDe(d, ids), ...(mg < 0 ? ["Arrêter les dépenses non indispensables sur ce qui perd et renégocier le prix de vente ou un avenant."] : [])]).slice(0, 5),
      tableau: { titre: "Détail par " + v.projet, colonnes: [v.Projet, "Chiffre d'affaires", "Budget", "Coût à terminaison", "Marge", "Marge %", "Objectif"], lignes: L.map(({ p, x }) => [p.nom, M(x.chiffreAffaires), M(x.budget), M(x.coutTerminaison), M(x.margeTerminaison), pct(x.margePct, 1), pct(p.margeVisee)]) },
      liens: [...(P ? [{ libelle: `Ouvrir ${P.nom}`, href: `#/app/projets/${P.id}` }] : [{ libelle: `Tous les ${v.projets.toLowerCase()}`, href: "#/app/projets" }]), ...(A && peut.analytique(r) ? [{ libelle: "Comptabilité analytique", href: "#/app/analytique" }] : [])],
      commentaire: commentaireAssistant(), autres: A ? ["cout", "cout-revient", "structure", "tresorerie"] : ["cout", "avancement", "tresorerie", "creances"],
    };
  }

  // ─────────────── Coût à terminaison ───────────────
  if (id === "cout") {
    const bud = somme((x) => x.budget), cat = somme((x) => x.coutTerminaison), reel = somme((x) => x.reel), va = somme((x) => x.valeurAcquise), eng = somme((x) => x.engage);
    const ecart = cat - bud, ePct = bud ? (ecart / bud) * 100 : 0;
    const ipc = reel > 0 && va > 0 ? va / reel : null;
    const ton: TonK = ePct > d.entreprise.seuilEcartRouge ? "perte" : ePct > d.entreprise.seuilEcartOrange ? "alerte" : "gain";
    const causes: Explication["causes"] = [];
    for (const { p, x } of L) {
      lotsEnDerive(d, p, x.avancement).slice(0, P ? 5 : 2).forEach((y) => causes.push({ titre: `${P ? "" : court(p) + " · "}${NOMS_POSTES[y.po]}${p.unites.length > 1 ? ` ${A ? "de la parcelle" : "du lot"} ${y.u.nom}` : ""}`, texte: `${pct(y.pct)} du budget du poste déjà consommé ou engagé, alors que ${A ? "la campagne n'est avancée" : "le chantier n'est avancé"} qu'à ${pct(x.avancement)}.`, montant: `+${M(y.use - y.b)}`, ton: "perte", poids: y.use - y.b }));
      if (x.ipc !== null && x.ipc < 1 && x.reel > 0) causes.push({ titre: `${court(p)} : rendement de la dépense`, texte: `IPC ${dec(x.ipc, 2)} : le travail réalisé vaut ${M(x.valeurAcquise)} au budget, mais il a coûté ${M(x.reel)}. Ce rythme est projeté sur tout le reste à faire.`, montant: `+${M(x.reel - x.valeurAcquise)}`, ton: x.ipc < d.entreprise.seuilIpcRouge ? "perte" : "alerte", poids: x.reel - x.valeurAcquise });
    }
    if (eng > 0) causes.push({ titre: "Dépenses en attente de validation", texte: `${M(eng)} de dépenses déclarées ne sont pas encore validées : elles ne comptent pas encore dans le calcul et l'alourdiront une fois validées.`, montant: M(eng), ton: "alerte" });
    const sens = ipc ? [`Ramener l'IPC de ${dec(ipc, 2)} à 1 sur le reste à faire réduirait le coût final d'environ ${M(Math.max(0, cat - (reel + (bud - va))))}.`] : [];
    const po = P ? postes(d, P, k(P).avancement) : [];
    return {
      ...base, valeur: M(cat), ton, statut: ton === "perte" ? "Dépassement grave" : ton === "alerte" ? "À surveiller" : "Dans le budget",
      seuil: `Vert : coût final dans le budget ou moins de ${d.entreprise.seuilEcartOrange} % au-dessus. Orange : jusqu'à ${d.entreprise.seuilEcartRouge} %. Rouge : au-delà.`,
      constat: `Au rythme actuel, ${P ? P.nom + " coûtera" : `les ${v.projets.toLowerCase()} en cours coûteront`} ${M(cat)} pour un budget de ${M(bud)} : ${ecart >= 0 ? `${M(ecart)} de plus (${pct(ePct)})` : `${M(-ecart)} de moins`}.`,
      reperes: [{ label: "Budget", valeur: M(bud) }, { label: "Dépensé et validé", valeur: M(reel) }, { label: "Avancement", valeur: pct(bud ? (va / bud) * 100 : 0) }, { label: "Écart final projeté", valeur: S(ecart), ton: ecart > 0 ? "perte" : "gain" }],
      calcul: { termes: [{ label: "Dépensé et validé", valeur: M(reel) }, { op: "+", label: "Reste à faire au budget", valeur: M(bud - va) }, { op: "÷", label: "IPC (rendement de la dépense)", valeur: ipc === null ? "—" : dec(ipc, 2) }, { op: "=", label: "Coût à terminaison", valeur: M(cat), ton }],
        note: `Le reste à faire est la part du budget qui correspond au travail pas encore réalisé (budget − valeur du travail fait). On le divise par l'IPC : si chaque franc a produit moins que prévu jusqu'ici, le reste coûtera plus cher. ${P ? "" : "Le calcul est fait " + v.projet + " par " + v.projet + ", puis additionné."}`.trim() },
      decomposition: P ? [{ titre: "Coût projeté et budget par poste", aide: "Projection : dépenses du poste ramenées à 100 % d'avancement.", items: po.map((x) => ({ label: x.nom, sous: `${M(x.use)} consommés · budget ${M(x.b)} · ${pct(x.pct)}`, valeur: -x.ecart, affiche: x.ecart > 0 ? `+${M(x.ecart)}` : `${M(x.ecart)}`, ton: x.ecart > 0 ? "perte" : "gain" })) }]
        : [{ titre: `Écart entre coût final et budget, par ${v.projet}`, aide: "Touchez une barre pour voir les postes qui dérapent.", items: L.map(({ p, x }) => ({ label: p.nom, sous: `${M(x.coutTerminaison)} projetés pour ${M(x.budget)}`, valeur: -x.ecartTerminaison, affiche: S(x.ecartTerminaison), ton: (x.ecartPct > d.entreprise.seuilEcartRouge ? "perte" : x.ecartPct > d.entreprise.seuilEcartOrange ? "alerte" : "gain") as TonK, lien: drill("cout")(p) })).sort((a, b) => a.valeur - b.valeur) }],
      causes: causes.sort((a, b) => (b.poids ?? 0) - (a.poids ?? 0)), sensibilite: sens,
      decisions: uniq([...decisionsDe(d, ids), ...(ecart > 0 ? ["Geler les achats non urgents sur les postes en rouge et exiger la validation du DG au-delà du budget du poste."] : [])]).slice(0, 5),
      tableau: P ? { titre: "Détail par poste", colonnes: ["Poste", "Budget", "Consommé ou engagé", "% du budget", "Projeté à la fin", "Écart"], lignes: po.map((x) => [x.nom, M(x.b), M(x.use), pct(x.pct), M(x.proj), S(x.ecart)]) }
        : { titre: "Détail par " + v.projet, colonnes: [v.Projet, "Budget", "Dépensé validé", "Avancement", "IPC", "Coût à terminaison", "Écart"], lignes: L.map(({ p, x }) => [p.nom, M(x.budget), M(x.reel), pct(x.avancement), x.ipc === null ? "—" : dec(x.ipc, 2), M(x.coutTerminaison), S(x.ecartTerminaison)]) },
      liens: [...(P ? [{ libelle: `Ouvrir ${P.nom}`, href: `#/app/projets/${P.id}` }] : []), { libelle: "Registre des dépenses", href: "#/app/f/depenses/registre" }, ...(peut.valider(r) ? [{ libelle: "Dépenses à valider", href: "#/app/validations" }] : [])],
      commentaire: commentaireAssistant(), autres: ["marge", "avancement", ...(A ? ["cout-revient" as IdKpi] : []), "tresorerie"],
    };
  }

  // ─────────────── Avancement et IPC ───────────────
  if (id === "avancement") {
    const bud = somme((x) => x.budget), va = somme((x) => x.valeurAcquise), reel = somme((x) => x.reel);
    const av = bud ? (va / bud) * 100 : 0, ipc = reel > 0 && va > 0 ? va / reel : null;
    const ton: TonK = ipc === null ? "neutre" : ipc < d.entreprise.seuilIpcRouge ? "perte" : ipc < 1 ? "alerte" : "gain";
    const unites = L.flatMap(({ p, x }) => p.unites.map((u) => {
      const b = p.budget.filter((l) => l.uniteId === u.id).reduce((t, l) => t + l.montant, 0);
      const dep = d.depenses.filter((y) => y.projetId === p.id && y.uniteId === u.id && y.statut === "validee").reduce((t, y) => t + y.montant, 0);
      const a = avancementUnite(d, p.id, u.id); void x;
      return { p, u, b, dep, a, ipcU: dep > 0 ? (b * a) / 100 / dep : null };
    }));
    const causes: Explication["causes"] = unites.filter((y) => y.ipcU !== null && y.ipcU < 0.95).sort((a, b) => (a.ipcU ?? 1) - (b.ipcU ?? 1)).slice(0, 5).map((y) => ({ titre: `${P ? "" : court(y.p) + " · "}${y.u.nom}`, texte: `${pct(y.a)} réalisés pour ${pct(y.b ? (y.dep / y.b) * 100 : 0)} du budget dépensé : chaque franc n'a produit que ${dec(y.ipcU!, 2)} franc de travail prévu.`, montant: `+${M(y.dep - (y.b * y.a) / 100)}`, ton: (y.ipcU ?? 1) < d.entreprise.seuilIpcRouge ? "perte" : "alerte" }));
    L.filter((y) => y.x.retardJours > 0).forEach((y) => causes.push({ titre: `${court(y.p)} : retard`, texte: `La fin était prévue le ${dateFr(y.p.finPrevue)} ; le ${v.projet} est à ${pct(y.x.avancement)} et a ${y.x.retardJours} jours de retard.`, montant: `${y.x.retardJours} j`, ton: y.x.retardJours > 30 ? "perte" : "alerte" }));
    return {
      ...base, valeur: pct(av), ton, statut: ipc === null ? "Pas encore de dépense validée" : `IPC ${dec(ipc, 2)}`,
      seuil: `IPC = valeur du travail réalisé ÷ dépenses validées. Vert : 1 ou plus. Orange : entre ${dec(d.entreprise.seuilIpcRouge, 2)} et 1. Rouge : sous ${dec(d.entreprise.seuilIpcRouge, 2)}, le ${v.projet} dépense plus qu'il ne produit.`,
      constat: `${P ? P.nom : `Les ${v.projets.toLowerCase()} en cours`} ${ps.length > 1 && !P ? (A ? "sont réalisées" : "sont réalisés") : A ? "est réalisée" : "est réalisé"} à ${pct(av)} pour ${pct(bud ? (reel / bud) * 100 : 0)} du budget dépensé${ipc !== null ? ` : chaque franc dépensé a produit ${dec(ipc, 2)} franc de travail prévu` : ""}.`,
      reperes: [{ label: "Valeur du travail réalisé", valeur: M(va) }, { label: "Dépensé et validé", valeur: M(reel) }, { label: "Budget", valeur: M(bud) }, { label: "IPC", valeur: ipc === null ? "—" : dec(ipc, 2), ton }],
      calcul: { termes: [{ label: "Budget", valeur: M(bud) }, { op: "×", label: "Avancement validé", valeur: pct(av) }, { op: "=", label: "Valeur du travail réalisé", valeur: M(va) }, { op: "÷", label: "Dépensé et validé", valeur: M(reel) }, { op: "=", label: "IPC", valeur: ipc === null ? "—" : dec(ipc, 2), ton }],
        note: `L'avancement d'un ${v.projet} est la moyenne des avancements validés de ses ${v.unites.toLowerCase()}, pondérée par leur budget. Seuls les avancements validés par le chef comptent.` },
      decomposition: [{ titre: `Avancement par ${v.unite}`, aide: "Barre : avancement validé. Sous-titre : part du budget déjà dépensée.", items: unites.map((y) => ({ label: `${P ? "" : court(y.p) + " · "}${y.u.nom}`, sous: `${pct(y.b ? (y.dep / y.b) * 100 : 0)} du budget dépensé${y.ipcU !== null ? ` · IPC ${dec(y.ipcU, 2)}` : ""}`, valeur: y.a, affiche: pct(y.a), ton: y.ipcU === null ? "neutre" : y.ipcU < d.entreprise.seuilIpcRouge ? "perte" : y.ipcU < 1 ? "alerte" : "gain", lien: P ? undefined : lienKpi("avancement", y.p.id) })) }],
      causes, sensibilite: ipc ? [`À IPC constant, le reste à faire (${M(bud - va)} au budget) coûtera ${M((bud - va) / ipc)}.`] : [],
      decisions: uniq([...decisionsDe(d, ids, 3), ...(ipc !== null && ipc < 1 ? ["Contrôler sur place les quantités réalisées et les consommations avant de valider les prochaines dépenses."] : [])]).slice(0, 4),
      liens: [{ libelle: "Avancements déclarés", href: "#/app/f/avancement/registre" }, ...(P ? [{ libelle: `Ouvrir ${P.nom}`, href: `#/app/projets/${P.id}` }] : [])],
      commentaire: commentaireAssistant(), autres: ["cout", "marge"],
    };
  }

  // ─────────────── Trésorerie des projets ───────────────
  if (id === "tresorerie") {
    const enc = somme((x) => x.encaisse), reel = somme((x) => x.reel), tr = enc - reel, cr = somme((x) => x.creances), nf = somme((x) => x.nonFacture), fac = somme((x) => x.facture);
    const ton: TonK = tr >= 0 ? "gain" : tr + cr + nf >= 0 ? "alerte" : "perte";
    const causes: Explication["causes"] = [];
    if (cr > 0) causes.push({ titre: "Ventes ou factures pas encore payées", texte: `${M(cr)} ont été facturés ou vendus mais pas encaissés. Une fois payés, la trésorerie passerait à ${M(tr + cr)}.`, montant: `+${M(cr)}`, ton: "alerte" });
    if (nf > 0) causes.push({ titre: "Travaux réalisés pas encore facturés", texte: `${M(nf)} de travaux faits n'ont pas encore été facturés au client.`, montant: `+${M(nf)}`, ton: "alerte" });
    if (A) for (const { p, x } of L) {
      const vendu = d.recettes.filter((y) => y.projetId === p.id && y.type === "vente").reduce((t, y) => t + (y.quantiteKg ?? 0), 0);
      const reste = Math.max(0, x.productionEstimeeKg - vendu);
      if (reste > 0 && p.prixVenteKg) causes.push({ titre: `${court(p)} : production pas encore vendue`, texte: `${kg(reste)} restent à vendre, soit environ ${M(reste * p.prixVenteKg)} au prix prévu.`, montant: `+${M(reste * p.prixVenteKg)}`, ton: "neutre" });
    }
    L.filter((y) => y.x.tresorerie < 0).sort((a, b) => a.x.tresorerie - b.x.tresorerie).slice(0, 3).forEach((y) => causes.push({ titre: `${court(y.p)} : préfinancé par l'entreprise`, texte: `${M(y.x.reel)} dépensés pour ${M(y.x.encaisse)} encaissés.`, montant: M(y.x.tresorerie), ton: "perte" }));
    const fl = P ? flux(d, new Set([P.id]), 6, auj).lignes : [];
    return {
      ...base, valeur: M(tr), ton, statut: tr >= 0 ? "Autofinancé" : ton === "alerte" ? "Préfinancé, couvert par les créances" : "Préfinancé",
      seuil: "Vert : le " + v.projet + " a encaissé plus qu'il n'a dépensé. Orange : négatif, mais les créances et travaux non facturés le couvrent. Rouge : négatif et non couvert.",
      constat: tr >= 0 ? `${P ? P.nom + " a" : `Les ${v.projets.toLowerCase()} en cours ont`} encaissé ${M(tr)} de plus qu'${P ? (A ? "elle" : "il") : A ? "elles" : "ils"} n'${P ? "a" : "ont"} dépensé.` : `${P ? P.nom + " a" : `Les ${v.projets.toLowerCase()} en cours ont`} dépensé ${M(-tr)} de plus qu'${P ? (A ? "elle" : "il") : A ? "elles" : "ils"} n'${P ? "a" : "ont"} encaissé : c'est l'entreprise qui avance cet argent.`,
      reperes: [{ label: "Encaissé", valeur: M(enc) }, { label: "Dépensé et validé", valeur: M(reel) }, { label: "Facturé ou vendu", valeur: M(fac) }, { label: "Reste à encaisser", valeur: M(cr), ton: cr > 0 ? "alerte" : "neutre" }],
      calcul: { termes: [{ label: "Encaissé", valeur: M(enc) }, { op: "−", label: "Dépensé et validé", valeur: M(reel) }, { op: "=", label: "Trésorerie", valeur: M(tr), ton }], note: "On ne compte que l'argent réellement entré et les dépenses validées. Les ventes non payées et les dépenses en attente n'y sont pas encore." },
      decomposition: P ? [{ titre: "Solde du mois (encaissé moins décaissé)", items: fl.map((l) => ({ label: dateFr(l.mois + "-15").replace(/^\d+\s/, ""), sous: `entré ${M(l.encaissements)} · sorti ${M(l.decaissements)}`, valeur: l.solde, affiche: M(l.solde), ton: l.solde < 0 ? "perte" : "gain" })) }]
        : [{ titre: `Trésorerie par ${v.projet}`, aide: "Touchez une barre pour le détail du " + v.projet + ".", items: L.map(({ p, x }) => ({ label: p.nom, sous: `encaissé ${M(x.encaisse)} · dépensé ${M(x.reel)}`, valeur: x.tresorerie, affiche: M(x.tresorerie), ton: (x.tresorerie < 0 ? "perte" : "gain") as TonK, lien: drill("tresorerie")(p) })).sort((a, b) => a.valeur - b.valeur) }],
      causes, sensibilite: cr > 0 ? [`Encaisser la moitié des créances ramènerait la trésorerie à ${M(tr + cr / 2)}.`] : [],
      decisions: uniq([...(cr > 0 ? ["Relancer les clients qui doivent de l'argent, en commençant par les plus gros montants."] : []), ...(nf > 0 ? ["Établir les décomptes des travaux réalisés et non facturés."] : []), ...(tr < 0 ? ["Échelonner les achats non urgents tant que les encaissements ne suivent pas."] : [])]),
      liens: [{ libelle: "Registre des recettes", href: "#/app/f/recettes/registre" }, ...(A && peut.tresorerie(r) ? [{ libelle: "Trésorerie de l'entreprise", href: "#/app/tresorerie" }] : [])],
      commentaire: [base.titre + " : " + (tr >= 0 ? "autofinancement" : "préfinancement") + ".", ...causes.slice(0, 3).map((c) => `${c.titre} : ${c.texte}`)], autres: ["creances", ...(A ? ["caisse" as IdKpi] : []), "marge"],
    };
  }

  // ─────────────── Créances clients ───────────────
  if (id === "creances") {
    const rec = d.recettes.filter((y) => ids.includes(y.projetId) && y.montant - y.encaisse > 0.5);
    const reste = (y: (typeof rec)[number]) => y.montant - y.encaisse;
    const total = rec.reduce((t, y) => t + reste(y), 0);
    const retard = (y: (typeof rec)[number]) => (y.echeance && y.echeance < auj ? Math.round((new Date(auj).getTime() - new Date(y.echeance).getTime()) / 864e5) : 0);
    const enRetard = rec.filter((y) => retard(y) > 0), mRetard = enRetard.reduce((t, y) => t + reste(y), 0);
    const ton: TonK = total === 0 ? "gain" : mRetard > total * 0.3 ? "perte" : mRetard > 0 ? "alerte" : "gain";
    const qui = (y: (typeof rec)[number]) => (A ? nomClient(d, y) : d.projets.find((p) => p.id === y.projetId)?.client ?? "Client");
    const parClient = new Map<string, number>(); rec.forEach((y) => parClient.set(qui(y), (parClient.get(qui(y)) ?? 0) + reste(y)));
    const tranches: [string, (j: number, y: (typeof rec)[number]) => boolean][] = [["Pas encore échues", (j, y) => !y.echeance || j === 0], ["1 à 30 jours de retard", (j) => j > 0 && j <= 30], ["31 à 60 jours de retard", (j) => j > 30 && j <= 60], ["Plus de 60 jours de retard", (j) => j > 60]];
    return {
      ...base, valeur: M(total), ton, statut: total === 0 ? "Tout est encaissé" : mRetard ? `${M(mRetard)} en retard` : "Rien en retard",
      seuil: "Vert : aucune facture en retard. Orange : des retards, moins de 30 % du montant. Rouge : plus de 30 % du montant en retard de paiement.",
      constat: total ? `${M(total)} restent à encaisser sur ${rec.length} facture${rec.length > 1 ? "s" : ""} ou vente${rec.length > 1 ? "s" : ""}${mRetard ? `, dont ${M(mRetard)} déjà en retard de paiement` : ", aucune n'est en retard"}.` : "Tout ce qui a été facturé ou vendu a été encaissé.",
      reperes: [{ label: "Facturé ou vendu", valeur: M(somme((x) => x.facture)) }, { label: "Encaissé", valeur: M(somme((x) => x.encaisse)) }, { label: "En retard", valeur: M(mRetard), ton: mRetard ? "perte" : "gain" }, { label: "Clients concernés", valeur: String(parClient.size) }],
      calcul: { termes: [{ label: "Facturé ou vendu", valeur: M(somme((x) => x.facture)) }, { op: "−", label: "Encaissé", valeur: M(somme((x) => x.encaisse)) }, { op: "=", label: "Créances", valeur: M(total), ton }], note: "Une créance est en retard quand sa date d'échéance est passée et qu'elle n'est pas soldée." },
      decomposition: [
        { titre: "Qui doit de l'argent", items: [...parClient].sort((a, b) => b[1] - a[1]).map(([c, mt]) => ({ label: c, valeur: mt, affiche: M(mt), ton: "alerte" as TonK })) },
        { titre: "Ancienneté des créances", items: tranches.map(([lib, f]) => { const mt = rec.filter((y) => f(retard(y), y)).reduce((t, y) => t + reste(y), 0); return { label: lib, valeur: mt, affiche: M(mt), ton: (lib.startsWith("Pas") ? "gain" : lib.startsWith("Plus") ? "perte" : "alerte") as TonK }; }) },
      ],
      causes: enRetard.sort((a, b) => reste(b) - reste(a)).slice(0, 4).map((y) => ({ titre: `${qui(y)} · ${y.libelle}`, texte: `Échéance le ${dateFr(y.echeance!)}, ${retard(y)} jours de retard. ${M(y.encaisse)} encaissés sur ${M(y.montant)}.`, montant: M(reste(y)), ton: retard(y) > 60 ? "perte" : "alerte" })),
      sensibilite: total ? [`Chaque mois de retard sur ${M(total)}, c'est autant d'argent que l'entreprise doit avancer à la place du client.`] : [],
      decisions: uniq([...(mRetard ? ["Appeler aujourd'hui les clients en retard et convenir d'une date de paiement écrite."] : []), ...(total ? ["Demander un acompte à la commande ou à la livraison pour les prochains clients."] : [])]),
      tableau: { titre: "Factures et ventes non soldées", colonnes: ["Client", "Libellé", "Date", "Échéance", "Montant", "Encaissé", "Reste", "Retard"], lignes: rec.sort((a, b) => retard(b) - retard(a)).map((y) => [qui(y), y.libelle, dateFr(y.date), y.echeance ? dateFr(y.echeance) : "—", fcfa(y.montant), fcfa(y.encaisse), fcfa(reste(y)), retard(y) ? `${retard(y)} j` : "—"]) },
      liens: [{ libelle: "Registre des recettes", href: "#/app/f/recettes/registre" }, ...(A ? [{ libelle: "Distribution et ventes", href: "#/app/distribution" }] : [])],
      commentaire: [`${M(total)} à encaisser${mRetard ? `, dont ${M(mRetard)} en retard` : ""}.`, ...[...parClient].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, mt]) => `${c} doit ${M(mt)}, soit ${pct(total ? (mt / total) * 100 : 0)} du total.`)], autres: ["tresorerie", ...(A ? ["caisse" as IdKpi] : []), "marge"],
    };
  }

  // ─────────────── Agriculture : coût de revient, structure, écarts, caisse ───────────────
  if (id === "cout-revient" || id === "structure") {
    const la = analyse(d, ps);
    const prod = la.reduce((t, l) => t + l.productionKg, 0), ca = la.reduce((t, l) => t + l.ca, 0);
    const comp = la.reduce((t, l) => t + l.completTerminaison, 0), ind = la.reduce((t, l) => t + l.indirect, 0), dir = comp - ind;
    const mDir = la.reduce((t, l) => t + l.margeDirecte, 0), mNet = la.reduce((t, l) => t + l.margeNette, 0);
    const nom = (l: (typeof la)[number]) => `${P ? "" : court(l.p) + " · "}${l.u.nom}`;
    if (id === "cout-revient") {
      const ckg = prod ? comp / prod : 0, prix = prod ? ca / prod : 0, ratio = prix ? (ckg / prix) * 100 : 0;
      const ton: TonK = ratio > 100 ? "perte" : ratio > 90 ? "alerte" : "gain";
      const sous = la.filter((l) => l.seuilKg && l.productionKg < l.seuilKg);
      const natures = (Object.keys(NATURES_ANA) as NatureAna[]).map((n) => ({ n, mt: la.reduce((t, l) => t + l.directes[n], 0) })).filter((x) => x.mt > 0).sort((a, b) => b.mt - a.mt);
      return {
        ...base, valeur: fkg(ckg), ton, statut: ratio > 100 ? "Vendu à perte" : ratio > 90 ? "Marge très faible" : "Rentable",
        seuil: "Vert : coût complet inférieur à 90 % du prix de vente. Orange : entre 90 et 100 %. Rouge : au-dessus du prix de vente, chaque kilo vendu fait perdre de l'argent.",
        constat: `Un kilo produit coûte en moyenne ${fkg(ckg)}, tout compris, et se vend ${fkg(prix)} : le coût représente ${pct(ratio)} du prix.${sous.length ? ` ${sous.length} parcelle${sous.length > 1 ? "s produisent sous leur" : " produit sous son"} seuil de rentabilité.` : ""}`,
        reperes: [{ label: "Prix de vente moyen", valeur: fkg(prix) }, { label: "Coût direct au kilo", valeur: fkg(prod ? dir / prod : 0) }, { label: "Production", valeur: kg(prod) }, { label: "Seuil de rentabilité", valeur: kg(prix ? comp / prix : 0), ton: prix && prod < comp / prix ? "perte" : "gain" }],
        calcul: { termes: [{ label: "Charges directes à terminaison", valeur: M(dir) }, { op: "+", label: "Part des frais de structure", valeur: M(ind) }, { op: "÷", label: "Production", valeur: kg(prod) }, { op: "=", label: "Coût complet au kilo", valeur: fkg(ckg), ton }],
          note: "Production : récolte nette si la récolte a commencé, sinon production estimée (rendement prévu × surface). Seuil de rentabilité = coût complet ÷ prix de vente : la quantité à vendre pour ne rien perdre." },
        decomposition: [
          { titre: "Coût complet au kilo par parcelle", aide: "Comparez chaque barre au prix de vente indiqué dessous.", items: la.filter((l) => l.coutCompletKg !== null).map((l) => ({ label: nom(l), sous: `prix ${fkg(l.prixKg)} · seuil ${kg(l.seuilKg ?? 0)} · production ${kg(l.productionKg)}`, valeur: l.coutCompletKg!, affiche: fkg(l.coutCompletKg!), ton: (l.coutCompletKg! > l.prixKg ? "perte" : l.coutCompletKg! > l.prixKg * 0.9 ? "alerte" : "gain") as TonK, lien: P ? undefined : lienKpi("cout-revient", l.p.id) })).sort((a, b) => b.valeur - a.valeur) },
          { titre: "De quoi est fait le coût", items: [...natures.map((x) => ({ label: NATURES_ANA[x.n], valeur: x.mt, affiche: `${M(x.mt)} · ${fkg(prod ? x.mt / prod : 0)}`, ton: "neutre" as TonK })), { label: "Frais de structure", valeur: ind, affiche: `${M(ind)} · ${fkg(prod ? ind / prod : 0)}`, ton: "alerte" as TonK }] },
        ],
        causes: la.filter((l) => (l.coutCompletKg ?? 0) > l.prixKg).sort((a, b) => a.margeNette - b.margeNette).map((l) => {
          const nat = (Object.keys(NATURES_ANA) as NatureAna[]).sort((a, b) => l.directes[b] - l.directes[a])[0];
          const prev = (l.u.rendementPrevuKgHa ?? 0) * l.u.quantite;
          return { titre: nom(l), texte: `${fkg(l.coutCompletKg!)} pour ${fkg(l.prixKg)} de prix. ${l.seuilKg && l.productionKg < l.seuilKg ? `Il manque ${kg(l.seuilKg - l.productionKg)} pour atteindre le seuil. ` : ""}${prev && l.productionKg < prev * 0.95 ? `La production (${kg(l.productionKg)}) est sous le prévu (${kg(prev)}). ` : ""}Poste le plus lourd : ${NATURES_ANA[nat].toLowerCase()} (${M(l.directes[nat])}).`, montant: M(l.margeNette), ton: "perte" as TonK };
        }),
        sensibilite: [prod ? `Chaque tonne produite en plus fait baisser le coût de revient de ${fkg(comp / prod - comp / (prod + 1000))} environ.` : "", prix ? `Vendre 10 ${devise()} de plus le kilo rapporterait ${M(prod * 10)}.` : ""].filter(Boolean),
        decisions: uniq([...decisionsDe(d, ids, 3), ...(sous.length ? ["Sur les parcelles sous le seuil : chercher un meilleur prix (vente groupée, autre canal) ou réduire les intrants restants."] : [])]).slice(0, 4),
        tableau: { titre: "Détail par parcelle", colonnes: ["Parcelle", "Production", "Coût direct/kg", "Coût complet/kg", "Prix/kg", "Seuil", "Marge nette"], lignes: la.map((l) => [nom(l), kg(l.productionKg) + (l.productionEstimee ? " (est.)" : ""), l.coutDirectKg === null ? "—" : fkg(l.coutDirectKg), l.coutCompletKg === null ? "—" : fkg(l.coutCompletKg), fkg(l.prixKg), l.seuilKg === null ? "—" : kg(l.seuilKg), M(l.margeNette)]) },
        liens: [{ libelle: "Comptabilité analytique", href: "#/app/analytique" }, { libelle: "Récoltes et pertes", href: "#/app/f/recoltes/registre" }],
        commentaire: commentaireAssistant(), autres: ["structure", "marge", "ecarts"],
      };
    }
    // structure
    const v2 = ventilation(d);
    const parts = v2.detail;
    const nonV = parts.reduce((t, x) => t + x.nonVentile, 0);
    const parCat = new Map<string, number>(); parts.forEach((x) => parCat.set(CATEGORIES_IND[x.charge.categorie], (parCat.get(CATEGORIES_IND[x.charge.categorie]) ?? 0) + x.charge.montant));
    const poids = comp ? (ind / comp) * 100 : 0;
    const ton: TonK = mNet < 0 ? "perte" : poids > 25 ? "alerte" : "gain";
    return {
      ...base, titre: "Marge nette et frais de structure", valeur: M(mNet), ton, statut: mNet < 0 && mDir >= 0 ? "La structure n'est pas couverte" : mNet < 0 ? "En perte" : "Structure couverte",
      seuil: "Vert : la marge des campagnes couvre tous les frais de structure. Orange : couverte, mais les frais de structure dépassent 25 % du coût complet. Rouge : marge nette négative.",
      constat: `Les campagnes dégagent ${M(mDir)} de marge directe. Une fois réparties ${M(ind)} de frais de structure (${pct(poids)} du coût complet), il reste ${M(mNet)}.`,
      reperes: [{ label: "Marge directe", valeur: M(mDir), ton: mDir < 0 ? "perte" : "gain" }, { label: "Frais de structure répartis", valeur: M(ind) }, { label: "Poids dans le coût complet", valeur: pct(poids) }, { label: "Non répartis", valeur: M(nonV), ton: nonV > 0 ? "alerte" : "neutre" }],
      calcul: { termes: [{ label: "Chiffre d'affaires attendu", valeur: M(ca) }, { op: "−", label: "Charges directes à terminaison", valeur: M(dir) }, { op: "=", label: "Marge directe", valeur: M(mDir) }, { op: "−", label: "Frais de structure", valeur: M(ind) }, { op: "=", label: "Marge nette", valeur: M(mNet), ton }],
        note: "Les frais de structure (encadrement, amortissement du matériel, frais généraux) sont répartis entre les parcelles selon la clé choisie pour chaque charge : surface, charges directes ou parts égales. Seules les parcelles placées sur le plan de l'exploitation en reçoivent." },
      decomposition: [
        { titre: "Marge nette par parcelle", aide: "Sous-titre : marge directe et part des frais de structure.", items: la.map((l) => ({ label: nom(l), sous: `marge directe ${M(l.margeDirecte)} · structure ${M(l.indirect)}`, valeur: l.margeNette, affiche: M(l.margeNette), ton: (l.margeNette < 0 ? "perte" : "gain") as TonK, lien: P ? undefined : lienKpi("structure", l.p.id) })).sort((a, b) => a.valeur - b.valeur) },
        { titre: "Frais de structure par nature", items: [...parCat].sort((a, b) => b[1] - a[1]).map(([c, mt]) => ({ label: c, valeur: mt, affiche: M(mt), ton: "neutre" as TonK })) },
      ],
      causes: [
        ...(mDir >= 0 && mNet < 0 ? [{ titre: "Les campagnes ne couvrent pas la structure", texte: `La marge directe (${M(mDir)}) est inférieure aux frais de structure (${M(ind)}). Il manque ${M(-mNet)} de marge.`, montant: M(mNet), ton: "perte" as TonK }] : []),
        ...la.filter((l) => l.margeNette < 0).sort((a, b) => a.margeNette - b.margeNette).slice(0, 3).map((l) => ({ titre: nom(l), texte: l.margeDirecte < 0 ? `Perd déjà ${M(-l.margeDirecte)} avant frais de structure ; les ${M(l.indirect)} de structure aggravent la perte.` : `Gagne ${M(l.margeDirecte)} sur ses charges directes, mais reçoit ${M(l.indirect)} de frais de structure.`, montant: M(l.margeNette), ton: "perte" as TonK })),
        ...(nonV > 0 ? [{ titre: "Frais non répartis", texte: `${M(nonV)} de frais de structure ne sont affectés à aucune parcelle (parcelles absentes du plan ou période hors campagne). Ils ne figurent pas dans les coûts de revient.`, montant: M(nonV), ton: "alerte" as TonK }] : []),
      ],
      sensibilite: [ind ? `Réduire les frais de structure de 10 % améliorerait la marge nette de ${M(ind * 0.1)}.` : "", ca ? `Il faudrait ${pct(ca ? (Math.max(0, -mNet) / ca) * 100 : 0, 1)} de chiffre d'affaires en plus pour couvrir toute la structure.` : ""].filter(Boolean),
      decisions: uniq([...(mNet < 0 ? ["Revoir les frais généraux et l'encadrement au regard de la surface réellement cultivée.", "Augmenter la surface cultivée ou le rendement pour mieux absorber la structure."] : []), ...decisionsDe(d, ids, 2)]).slice(0, 4),
      tableau: { titre: "Détail par parcelle", colonnes: ["Parcelle", "Chiffre d'affaires", "Charges directes", "Marge directe", "Frais de structure", "Marge nette"], lignes: la.map((l) => [nom(l), M(l.ca), M(l.coutTerminaison), M(l.margeDirecte), M(l.indirect), M(l.margeNette)]) },
      liens: [{ libelle: "Comptabilité analytique", href: "#/app/analytique" }, { libelle: "Plan de l'exploitation", href: "#/app/carte" }],
      commentaire: commentaireAssistant(), autres: ["cout-revient", "marge", "ecarts"],
    };
  }

  if (id === "ecarts") {
    const lst = ecarts(d, P ? [P] : vis);
    const t = (f: (e: (typeof lst)[number]) => number) => lst.reduce((s2, e) => s2 + f(e), 0);
    const tot = t((e) => e.ecartMarge), ep = t((e) => e.ecartPrix), er = t((e) => e.ecartRendement), ed = t((e) => e.ecartDepenses);
    const ton: TonK = !lst.length ? "neutre" : tot < 0 ? "perte" : "gain";
    const nom = (e: (typeof lst)[number]) => `${court(e.l.p)} · ${e.l.u.nom}`;
    return {
      ...base, valeur: lst.length ? S(tot) : "—", ton, statut: !lst.length ? "Aucune campagne terminée" : tot < 0 ? "Moins bien que prévu" : "Mieux que prévu",
      perimetre: `${lst.length} parcelle${lst.length > 1 ? "s" : ""} dont la récolte est terminée`,
      seuil: "Positif : la marge obtenue dépasse la marge prévue. Négatif : elle est inférieure. Seules les parcelles dont la récolte est terminée sont comparées.",
      constat: lst.length ? `Sur les campagnes terminées, la marge obtenue est ${tot < 0 ? "inférieure" : "supérieure"} de ${M(Math.abs(tot))} à celle prévue. Le prix explique ${S(ep)}, le rendement ${S(er)} et les dépenses ${S(ed)}.` : "Aucune parcelle n'a encore terminé sa récolte : les écarts se calculeront à la fin des campagnes.",
      reperes: [{ label: "Écart sur prix", valeur: S(ep), ton: ep < 0 ? "perte" : "gain" }, { label: "Écart sur rendement", valeur: S(er), ton: er < 0 ? "perte" : "gain" }, { label: "Écart sur dépenses", valeur: S(ed), ton: ed < 0 ? "perte" : "gain" }, { label: "Parcelles comparées", valeur: String(lst.length) }],
      calcul: { termes: [{ label: "Écart sur prix", valeur: S(ep) }, { op: "+", label: "Écart sur rendement", valeur: S(er) }, { op: "+", label: "Écart sur dépenses", valeur: S(ed) }, { op: "=", label: "Écart total sur la marge", valeur: S(tot), ton }],
        note: "Prix : (prix réel − prix prévu) × quantité récoltée. Rendement : (récolte réelle − récolte prévue) × prix prévu. Dépenses : budget − coût réel. Les trois s'additionnent exactement." },
      decomposition: [
        { titre: "Écart total par parcelle", items: lst.map((e) => ({ label: nom(e), sous: `prix ${S(e.ecartPrix)} · rendement ${S(e.ecartRendement)} · dépenses ${S(e.ecartDepenses)}`, valeur: e.ecartMarge, affiche: S(e.ecartMarge), ton: (e.ecartMarge < 0 ? "perte" : "gain") as TonK })).sort((a, b) => a.valeur - b.valeur) },
        { titre: "D'où vient l'écart", items: [{ label: "Prix de vente", valeur: ep, affiche: S(ep), ton: (ep < 0 ? "perte" : "gain") as TonK }, { label: "Rendement", valeur: er, affiche: S(er), ton: (er < 0 ? "perte" : "gain") as TonK }, { label: "Dépenses", valeur: ed, affiche: S(ed), ton: (ed < 0 ? "perte" : "gain") as TonK }] },
      ],
      causes: lst.filter((e) => e.ecartMarge < 0).sort((a, b) => a.ecartMarge - b.ecartMarge).map((e) => {
        const pire = [["le prix", e.ecartPrix], ["le rendement", e.ecartRendement], ["les dépenses", e.ecartDepenses]].sort((a, b) => (a[1] as number) - (b[1] as number))[0];
        return { titre: nom(e), texte: `Récolté ${kg(e.reelleKg)} pour ${kg(e.prevueKg)} prévus, vendu ${e.prixReel === null ? "au prix prévu" : fkg(e.prixReel)} pour ${fkg(e.prixPrevu)} prévus. La plus grosse cause est ${pire[0]} (${S(pire[1] as number)})${e.pirePoste ? ` ; poste le plus en dépassement : ${e.pirePoste.poste}` : ""}.`, montant: S(e.ecartMarge), ton: "perte" as TonK };
      }),
      sensibilite: [],
      decisions: uniq([...(er < 0 ? ["Préparer la prochaine campagne avec les rendements réellement obtenus, pas les rendements théoriques."] : []), ...(ep < 0 ? ["Négocier les prix avant la récolte (contrats avec les acheteurs) plutôt qu'au moment de vendre."] : []), ...(ed < 0 ? ["Fixer le budget des postes qui ont dérapé à leur niveau réel et suivre les consommations chaque semaine."] : [])]),
      tableau: { titre: "Détail des écarts", colonnes: ["Parcelle", "Récolte prévue", "Récolte réelle", "Prix prévu", "Prix réel", "Écart prix", "Écart rendement", "Écart dépenses", "Écart total"], lignes: lst.map((e) => [nom(e), kg(e.prevueKg), kg(e.reelleKg), fkg(e.prixPrevu), e.prixReel === null ? "—" : fkg(e.prixReel), S(e.ecartPrix), S(e.ecartRendement), S(e.ecartDepenses), S(e.ecartMarge)]) },
      liens: [{ libelle: "Comptabilité analytique", href: "#/app/analytique" }],
      commentaire: [lst.length ? `Sur ${lst.length} parcelles terminées, l'écart total est de ${S(tot)}.` : "Pas encore de campagne terminée.", ...(lst.length ? [`Le rendement pèse ${S(er)}, le prix ${S(ep)}, les dépenses ${S(ed)}. ${Math.abs(er) >= Math.max(Math.abs(ep), Math.abs(ed)) ? "Le rendement est le premier levier : c'est là que se joue la marge." : Math.abs(ep) >= Math.abs(ed) ? "Le prix de vente est le premier levier." : "La maîtrise des dépenses est le premier levier."}`] : [])],
      autres: ["cout-revient", "structure", "marge"],
    };
  }

  // caisse
  const plan = planTresorerie(d, auj, 6);
  const solde = soldeAu(d, auj) ?? 0, p7 = aPayer7j(d, auj);
  const encT = plan.enc.reduce((t, l) => t + l.valeurs.reduce((a, b) => a + b, 0), 0), decT = plan.dec.reduce((t, l) => t + l.valeurs.reduce((a, b) => a + b, 0), 0);
  const ton: TonK = plan.besoin > 0 ? "perte" : p7.total > solde || plan.pointBas.solde < solde * 0.3 ? "alerte" : "gain";
  const moisNom = (m: string) => new Date(m + "-15T12:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return {
    ...base, titre: "Caisse et plan de trésorerie", perimetre: "Toute l'exploitation", portee: [], valeur: M(solde), ton,
    statut: plan.besoin > 0 ? `Besoin de ${M(plan.besoin)}` : ton === "alerte" ? "Tension à venir" : "Pas de besoin de financement",
    seuil: "Vert : la caisse reste confortable sur les 6 prochains mois. Orange : les paiements de la semaine dépassent la caisse, ou le point bas descend sous 30 % du solde actuel. Rouge : la caisse devient négative, il faut un financement.",
    constat: `Il y a ${M(solde)} en caisse et en banque aujourd'hui. Sur 6 mois, ${M(encT)} doivent entrer et ${M(decT)} sortir ; le point le plus bas sera en ${moisNom(plan.pointBas.mois)} à ${M(plan.pointBas.solde)}.`,
    reperes: [{ label: "À payer sous 7 jours", valeur: M(p7.total), ton: p7.total > solde ? "perte" : "neutre" }, { label: "Entrées prévues sur 6 mois", valeur: M(encT) }, { label: "Sorties prévues sur 6 mois", valeur: M(decT) }, { label: "Point le plus bas", valeur: M(plan.pointBas.solde), ton: plan.pointBas.solde < 0 ? "perte" : "gain" }],
    calcul: { termes: [{ label: "Caisse et banque aujourd'hui", valeur: M(solde) }, { op: "+", label: "Entrées prévues", valeur: M(encT) }, { op: "−", label: "Sorties prévues", valeur: M(decT) }, { op: "=", label: "Solde dans 6 mois", valeur: M(plan.soldes[plan.soldes.length - 1] ?? solde), ton }],
      note: "Entrées : ventes à encaisser (à leur échéance), livraisons en cours, stock de récolte à vendre, récoltes attendues. Sorties : paie et salaires, fournisseurs, budget restant des campagnes, frais généraux." },
    decomposition: [
      { titre: "Solde prévu fin de mois", items: plan.mois.map((m, i) => ({ label: moisNom(m), valeur: plan.soldes[i], affiche: M(plan.soldes[i]), ton: (plan.soldes[i] < 0 ? "perte" : plan.soldes[i] < solde * 0.3 ? "alerte" : "gain") as TonK })) },
      { titre: "Ce qui va entrer et sortir sur 6 mois", items: [...plan.enc.map((l) => ({ label: l.libelle, valeur: l.valeurs.reduce((a, b) => a + b, 0), affiche: `+${M(l.valeurs.reduce((a, b) => a + b, 0))}`, ton: "gain" as TonK })), ...plan.dec.map((l) => ({ label: l.libelle, valeur: -l.valeurs.reduce((a, b) => a + b, 0), affiche: `−${M(l.valeurs.reduce((a, b) => a + b, 0))}`, ton: "perte" as TonK }))].filter((x) => x.valeur !== 0) },
    ],
    causes: [
      ...(p7.total > 0 ? [{ titre: "Paiements de la semaine", texte: `Paie ${M(p7.paie)}, prestataires ${M(p7.prestataires)}, fournisseurs ${M(p7.fournisseurs)}, autres dépenses ${M(p7.depenses)}.`, montant: `−${M(p7.total)}`, ton: (p7.total > solde ? "perte" : "neutre") as TonK }] : []),
      ...plan.dec.map((l) => ({ l, t: l.valeurs.reduce((a, b) => a + b, 0) })).sort((a, b) => b.t - a.t).slice(0, 2).map(({ l, t: x }, i) => ({ titre: l.libelle, texte: i === 0 ? "Principale sortie prévue sur 6 mois." : "Deuxième sortie prévue sur 6 mois.", montant: `−${M(x)}`, ton: "alerte" as TonK })),
      ...plan.enc.map((l) => ({ l, t: l.valeurs.reduce((a, b) => a + b, 0) })).sort((a, b) => b.t - a.t).slice(0, 1).map(({ l, t: x }) => ({ titre: l.libelle, texte: "Première source d'entrée attendue : si elle tarde, le point bas descend d'autant.", montant: `+${M(x)}`, ton: "gain" as TonK })),
    ],
    sensibilite: [`Si les récoltes attendues se vendent un mois plus tard, le point bas baisse d'environ ${M(plan.enc.find((l) => l.cle === "recoltes")?.valeurs.reduce((a, b) => a + b, 0) ?? 0)} sur le mois concerné.`],
    decisions: uniq([...(plan.besoin > 0 ? [`Préparer dès maintenant un financement de ${M(plan.besoin)} avant ${moisNom(plan.pointBas.mois)}.`] : []), ...(p7.total > solde ? ["Étaler les paiements de la semaine ou accélérer un encaissement."] : []), "Relancer les ventes à encaisser avant leur échéance."]),
    liens: [{ libelle: "Trésorerie de l'entreprise", href: "#/app/tresorerie" }],
    commentaire: [`Caisse : ${M(solde)}. Point bas en ${moisNom(plan.pointBas.mois)} : ${M(plan.pointBas.solde)}.`, plan.besoin > 0 ? `Un besoin de financement de ${M(plan.besoin)} apparaît : il faut le préparer avant qu'il ne survienne.` : "Aucun besoin de financement n'apparaît sur 6 mois, à condition que les ventes prévues soient encaissées à temps."],
    autres: ["tresorerie", "creances", "structure"],
  };
}


// ───────────────────────── Exports : diapositives (PDF, PowerPoint) et classeur Excel ─────────────────────────
const tonP = (t?: TonK): Ton | undefined => (t === "gain" ? "gain" : t === "perte" ? "perte" : t === "alerte" ? "alerte" : t ? "neutre" : undefined);
export function enPresentation(d: Donnees, moi: Utilisateur, e: Explication): Presentation {
  const diapos: Diapo[] = [
    { id: "couv", mise: "couverture", surTitre: `Comprendre ce chiffre · ${e.perimetre}`, titre: `${e.titre} : ${e.valeur}`, chapo: e.constat, blocs: [{ t: "texte", lignes: [e.statut] }], notes: e.constat },
    { id: "constat", mise: "standard", surTitre: "Le constat", titre: e.constat, chapo: e.seuil,
      blocs: [{ t: "chiffres", items: [{ label: e.titre, valeur: e.valeur, note: e.statut, ton: tonP(e.ton) }, ...e.reperes.slice(0, 3).map((x) => ({ label: x.label, valeur: x.valeur, ton: tonP(x.ton) }))] }],
      notes: `${e.constat} ${e.seuil}` },
    { id: "calcul", mise: "standard", surTitre: "Comment il se calcule", titre: e.calcul.termes.map((t) => `${t.op ? t.op + " " : ""}${t.label}`).join(" "),
      blocs: [{ t: "chiffres", items: e.calcul.termes.map((t) => ({ label: `${t.op ? t.op + " " : ""}${t.label}`, valeur: t.valeur, ton: tonP(t.ton) })) }, { t: "texte", lignes: [e.calcul.note] }],
      notes: e.calcul.note },
    ...e.decomposition.filter((g) => g.items.length).slice(0, 2).map((g, i): Diapo => ({ id: `decomp${i}`, mise: "standard", surTitre: "D'où il vient", titre: g.titre,
      blocs: [{ t: "barres", titre: g.aide ?? g.titre, items: g.items.slice(0, 10).map((x) => ({ label: x.label, sous: x.sous, valeur: Math.abs(x.valeur), affiche: x.affiche, ton: tonP(x.ton) })) }],
      notes: g.items.slice(0, 6).map((x) => `${x.label} : ${x.affiche}`).join(". ") })),
    ...(e.causes.length ? [{ id: "causes", mise: "standard" as const, surTitre: "Pourquoi", titre: "Ce qui explique ce chiffre",
      blocs: [{ t: "cartes" as const, colonnes: Math.min(3, e.causes.length), items: e.causes.slice(0, 6).map((c) => ({ titre: c.titre, valeur: c.montant, texte: c.texte, ton: tonP(c.ton) })) }],
      notes: e.causes.map((c) => `${c.titre} : ${c.texte}`).join(" ") }] : []),
    { id: "decider", mise: "sombre", surTitre: "Que décider", titre: e.decisions[0] ?? "Tenir le cap",
      blocs: [{ t: "texte", lignes: [...e.decisions.map((x, i) => `${i + 1}. ${x}`), ...e.sensibilite] }], notes: e.commentaire.join(" ") },
  ];
  return { titre: e.titre, entreprise: d.entreprise.nom, ville: d.entreprise.ville, secteur: d.entreprise.secteur, date: dateFr(aujourdhui()), presentateur: moi.nom, fonction: moi.fonction, logo: d.entreprise.style?.logo, couleur: d.entreprise.style?.couleur, diapos };
}
export function enFeuilles(e: Explication): { nom: string; lignes: Record<string, string>[] }[] {
  const f: { nom: string; lignes: Record<string, string>[] }[] = [
    { nom: "Synthèse", lignes: [{ Rubrique: e.titre, Valeur: e.valeur }, { Rubrique: "Périmètre", Valeur: e.perimetre }, { Rubrique: "Statut", Valeur: e.statut }, { Rubrique: "Constat", Valeur: e.constat }, ...e.reperes.map((x) => ({ Rubrique: x.label, Valeur: x.valeur })), { Rubrique: "Seuils", Valeur: e.seuil }] },
    { nom: "Calcul", lignes: [...e.calcul.termes.map((t) => ({ Opération: t.op ?? "", Terme: t.label, Valeur: t.valeur })), { Opération: "", Terme: "Note", Valeur: e.calcul.note }] },
    ...e.decomposition.map((g, i) => ({ nom: `Décomposition ${i + 1}`, lignes: g.items.map((x) => ({ [g.titre]: x.label, Détail: x.sous ?? "", Montant: x.affiche })) })),
    { nom: "Causes", lignes: e.causes.map((c) => ({ Cause: c.titre, Explication: c.texte, Impact: c.montant ?? "" })) },
    { nom: "Décisions", lignes: [...e.decisions.map((x, i) => ({ "N°": String(i + 1), Décision: x })), ...e.sensibilite.map((x) => ({ "N°": "Sensibilité", Décision: x }))] },
  ];
  if (e.tableau) f.push({ nom: "Détail", lignes: e.tableau.lignes.map((l) => Object.fromEntries(e.tableau!.colonnes.map((c, i) => [c, l[i] ?? ""]))) });
  return f.filter((x) => x.lignes.length);
}
