// Assistant intégré : répond en français aux questions sur les données de l'entreprise, à partir des
// chiffres calculés par l'application. Aucune clé API ni modèle à installer : il marche hors ligne et sur
// téléphone, et il ne montre que ce que le rôle de la personne a le droit de voir.
import type { Donnees, Projet, Utilisateur } from "./types";
import { indicateurs, alertes, aujourdhui, dateFr, devise, kg, lignePoste, NOMS_POSTES, type Indicateurs } from "./calc";
import { analyse, ecarts, type LigneAna } from "./analytique";
import type { Poste } from "./types";
import { projetsVisibles, peut } from "./perm";
import { voc } from "./vocab";
import { soldeAu, aPayer7j, planTresorerie, duBrut, avancesARetenir } from "./terrain";
import { nomClient } from "./ventes";
import { dernierStade } from "./foncier";

export type Ton = "gain" | "perte";
export interface Reponse { texte: string; // les sauts de ligne séparent les paragraphes
  lignes?: { libelle: string; valeur: string; ton?: Ton }[]; liens?: { libelle: string; href: string }[]; suggestions?: string[];
  /** false quand le moteur local n'a pas reconnu la question : Claude peut alors prendre le relais s'il est disponible */
  compris?: boolean }

const sansAccent = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’']/g, " ");
const nb = (n: number, d = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: d }).replace(/^-/, "−");
const ipcTxt = (x: number) => x.toFixed(2).replace(".", ",");
const f = (n: number) => `${nb(Math.round(n))} ${devise()}`;
const m = (n: number) => { const a = Math.abs(n); return a >= 1e6 ? `${n < 0 ? "−" : ""}${nb(a / 1e6, a >= 1e8 ? 0 : 1)} M ${devise()}` : f(n).replace(/^-/, "−"); };
const pc = (n: number, d = 0) => `${nb(n, d)} %`;
const a = (re: RegExp, q: string) => re.test(q);

/** Questions proposées, construites à partir des données et des droits de l'utilisateur */
export function suggestions(d: Donnees, moi?: Utilisateur): string[] {
  const A = d.entreprise.secteur === "AGRI", v = voc(d.entreprise.secteur), r = moi?.role;
  const marge = !r || peut.voirMarge(r);
  const actifs = (moi ? projetsVisibles(moi, d.projets) : d.projets).filter((p) => p.statut === "actif");
  const pire = marge ? actifs.map((p) => ({ p, x: indicateurs(d, p) })).sort((x, y) => x.x.margeTerminaison - y.x.margeTerminaison)[0] : undefined;
  const court = (p: Projet) => p.nom.split(/\s+[–-]\s+/)[0];
  const l: string[] = ["Explique-moi le tableau de bord"];
  if (pire && pire.x.margeTerminaison < 0) l.push(`Pourquoi ${A ? "la campagne" : "le chantier"} ${court(pire.p)} perd de l'argent ?`);
  if (marge) l.push(A ? "Où est-ce que je perds de l'argent ?" : `Quel ${v.projet} perd de l'argent ?`);
  if (!r || peut.voirFinances(r)) l.push("Combien j'ai en caisse ?");
  l.push(`Où en est chaque ${v.projet} ?`, "Quelles sont les alertes rouges ?");
  if (A && marge) l.push("C'est quoi le seuil de rentabilité ?");
  if (!A && marge) l.push("C'est quoi l'IPC ?");
  l.push("Qu'est-ce qui manque au magasin ?");
  if (!r || peut.valider(r)) l.push("Qu'est-ce qui attend ma validation ?");
  return l.slice(0, 8);
}

export function repondre(d: Donnees, moi: Utilisateur, question: string): Reponse {
  const q = sansAccent(question).trim();
  const r = moi.role, s = d.entreprise.secteur, A = s === "AGRI", v = voc(s), auj = aujourdhui();
  const vis = projetsVisibles(moi, d.projets);
  const actifs = vis.filter((p) => p.statut === "actif");
  const K = new Map<string, Indicateurs>(); const k = (p: Projet) => { if (!K.has(p.id)) K.set(p.id, indicateurs(d, p)); return K.get(p.id)!; };
  const lien = (p: Projet) => ({ libelle: `Ouvrir ${p.nom}`, href: `#/app/projets/${p.id}` });
  const marge = peut.voirMarge(r), finances = peut.voirFinances(r);
  const refusMarge: Reponse = { texte: "Votre rôle ne donne pas accès aux marges ni aux coûts. Le contrôleur de gestion ou la direction peuvent vous répondre." };
  const sugg = suggestions(d, moi);

  // Projet, parcelle ou culture citée dans la question
  const tous = vis.filter((p) => { const n = sansAccent(p.nom); return q.includes(n) || n.split(/[\s–-]+/).filter((w) => w.length > 3 && !/campagne|chantier|saison|exploitations?|importees?/.test(w)).some((w) => new RegExp(`\\b${w}\\b`).test(q)); });
  // une campagne ou un chantier en cours passe avant les terminés du même nom
  const cite = tous.some((p) => p.statut === "actif") ? tous.filter((p) => p.statut === "actif") : tous.slice(0, 1);
  const cible = cite.length ? cite : actifs;
  const ordre = [...actifs, ...vis.filter((p) => p.statut !== "actif")];
  const parcelleCitee = ordre.flatMap((p) => p.unites.map((u) => ({ p, u }))).find((x) => new RegExp(`\\b${sansAccent(x.u.nom)}\\b`).test(q));

  // ── Aide
  if (!q || a(/^(aide|help|bonjour|salut|bonsoir)\b|que (peux|sais)[- ]tu|tu (peux|sais) faire|comment (ca|ça) marche/, q))
    return { texte: `Bonjour ${moi.nom.split(" ")[0]}. Posez-moi une question sur ${A ? "vos campagnes, vos parcelles, vos récoltes" : "vos chantiers, vos lots, vos décomptes"}, la trésorerie, les alertes, le magasin ou les validations. Je réponds avec les chiffres du jour, selon vos droits.`, suggestions: sugg };

  // ── Lecture et explication des données analytiques du tableau de bord
  const notion = DEFINITIONS.find((x) => x.motif.test(q));
  if (notion && a(/c est quoi|qu est.ce que|que (veut dire|signifie)|definition|ca veut dire|comment (on )?calcul/, q)) {
    return { texte: `${notion.nom} : ${notion.def}`, ...(marge ? { lignes: notion.valeurs?.(d, cible, k) } : {}) };
  }
  if (a(/expli|pourquoi|analys|comment(e|aire|er)|interpret|comprendre|diagnostic|lis.moi|lire le|tableau de bord|\btb\b|cout de revient|cout complet|seuil|ecart|frais de structure|charges? indirecte|analytique|marge (nette|directe)/, q)) {
    const vise = parcelleCitee?.p ?? (cite.length === 1 ? cite[0] : null);
    if (!marge) return expliquerTechnique(d, vise ? [vise] : cible, k);
    return vise ? expliquerProjet(d, vise, parcelleCitee?.u.id, k(vise), r) : expliquerTableau(d, cible, k, r);
  }

  // ── Validations en attente
  if (a(/valid|en attente|a approuver|attend.*(moi|signature)/, q)) {
    const dep = d.depenses.filter((x) => x.statut === "en_attente" && vis.some((p) => p.id === x.projetId));
    const av = d.avancements.filter((x) => x.statut === "en_attente" && vis.some((p) => p.id === x.projetId));
    const pt = A ? (d.agri?.pointages ?? []).filter((x) => x.statut === "en_attente" && vis.some((p) => p.id === x.projetId)) : [];
    const lignes = [{ libelle: "Dépenses", valeur: `${dep.length}${finances ? ` · ${f(dep.reduce((t, x) => t + x.montant, 0))}` : ""}` }, { libelle: A ? "Stades et récoltes déclarés" : "Avancements déclarés", valeur: String(av.length) }, ...(A ? [{ libelle: "Pointages", valeur: String(pt.length) }] : [])];
    const total = dep.length + av.length + pt.length;
    return { texte: total ? `${total} saisies attendent une validation.` : "Rien n'attend de validation.", lignes, liens: peut.valider(r) && total ? [{ libelle: "Ouvrir les validations", href: "#/app/validations" }] : undefined };
  }

  // ── Alertes
  if (a(/alerte|probleme|urgen|risque|danger|souci|inquiet|grave/, q)) {
    // les campagnes ou chantiers en cours d'abord : ce sont eux qui appellent une décision
    let al = alertes(d).filter((x) => !x.projetId || actifs.some((p) => p.id === x.projetId));
    if (!marge) al = al.filter((x) => !/marge|perte a terminaison|budg|tresorerie|ipc|rentabilit|cout|depens/.test(sansAccent(x.titre)));
    const rouges = al.filter((x) => x.gravite === "rouge");
    const liste = (a(/rouge/, q) ? rouges : [...rouges, ...al.filter((x) => x.gravite === "orange")]).slice(0, 6);
    return { texte: al.length ? `${rouges.length} alertes rouges et ${al.length - rouges.length} orange. Les plus importantes :` : "Aucune alerte ouverte.",
      lignes: liste.map((x) => { const p = d.projets.find((y) => y.id === x.projetId); return { libelle: p && !x.titre.includes(p.nom) ? `${p.nom.split(/\s+[–-]\s+/)[0]} · ${x.titre}` : x.titre, valeur: x.decision, ton: x.gravite === "rouge" ? "perte" as Ton : undefined }; }), liens: al.length ? [{ libelle: "Voir toutes les alertes", href: "#/app/alertes" }] : undefined };
  }

  // ── Trésorerie
  if (a(/tresor|caisse|banque|solde|liquidit|cash|argent (disponible|en caisse)|combien (j ai|nous avons|on a)\b(?!.*(depense|gagne))|payer (cette|la) semaine|a payer/, q)) {
    if (!(A ? peut.tresorerie(r) : marge || r === "comptable")) return { texte: "Votre rôle ne donne pas accès à la trésorerie." };
    if (A) {
      const solde = peut.soldeTresorerie(r) ? soldeAu(d, auj) : null;
      const ap = aPayer7j(d, auj), pl = planTresorerie(d, auj, 6);
      return { texte: solde === null ? (peut.soldeTresorerie(r) ? "Le solde de caisse et de banque n'est pas encore saisi." : "Voici ce qui est à payer et la trajectoire prévue.") : `Il y a ${f(solde)} en caisse et en banque aujourd'hui.`,
        lignes: [{ libelle: "À payer sous 7 jours", valeur: f(ap.total) }, ...(solde !== null ? [{ libelle: "Reste après ces paiements", valeur: f(solde - ap.total), ton: (solde - ap.total < 0 ? "perte" : "gain") as Ton }] : []), { libelle: `Point le plus bas (${new Date(pl.pointBas.mois + "-15T12:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" })})`, valeur: f(pl.pointBas.solde), ton: pl.pointBas.solde < 0 ? "perte" : undefined }, { libelle: "Besoin de financement sur 6 mois", valeur: pl.besoin > 0 ? f(pl.besoin) : "aucun", ton: pl.besoin > 0 ? "perte" : "gain" }],
        liens: [{ libelle: "Ouvrir la trésorerie", href: "#/app/tresorerie" }] };
    }
    const t = actifs.reduce((x, p) => x + k(p).tresorerie, 0);
    return { texte: `La trésorerie des chantiers en cours est de ${m(t)} (encaissé moins dépensé).`, lignes: actifs.map((p) => ({ libelle: p.nom, valeur: m(k(p).tresorerie), ton: k(p).tresorerie < 0 ? "perte" as Ton : "gain" as Ton })) };
  }

  // ── Créances
  if (a(/creance|doit|doivent|impaye|encaiss|recouvr|clients? (paye|regle)/, q)) {
    if (!finances || !(marge || r === "comptable")) return { texte: "Votre rôle ne donne pas accès aux créances clients." };
    const res = d.recettes.filter((x) => x.montant - x.encaisse > 0 && vis.some((p) => p.id === x.projetId));
    const par = new Map<string, number>();
    res.forEach((x) => { const nom = A ? nomClient(d, x) : d.projets.find((p) => p.id === x.projetId)?.client ?? "—"; par.set(nom, (par.get(nom) ?? 0) + x.montant - x.encaisse); });
    const tot = res.reduce((t, x) => t + x.montant - x.encaisse, 0);
    const echu = res.filter((x) => x.echeance && x.echeance < auj).reduce((t, x) => t + x.montant - x.encaisse, 0);
    return { texte: tot ? `${f(tot)} restent à encaisser${echu ? `, dont ${f(echu)} déjà échus` : ""}.` : "Aucune créance : tout ce qui a été facturé ou vendu est encaissé.", lignes: [...par].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([nom, v2]) => ({ libelle: nom, valeur: f(v2) })) };
  }

  // ── Stock et magasin
  if (a(/stock|magasin|rupture|manque|engrais|semence|intrant|produit|sac/, q) && !a(/recolt|vend/, q)) {
    const arts = d.agri?.articles ?? [];
    if (!arts.length) return { texte: "Aucun article n'est encore suivi au magasin." };
    const st = arts.map((x) => ({ x, n: (d.agri?.mouvements ?? []).filter((y) => y.articleId === x.id).reduce((t, y) => t + (y.sens === "entree" ? y.quantite : -y.quantite), 0) }));
    const bas = st.filter((y) => y.x.seuilAlerte > 0 && y.n <= y.x.seuilAlerte).sort((y, z) => y.n - z.n);
    return { texte: bas.length ? `${bas.filter((y) => y.n <= 0).length} articles en rupture et ${bas.filter((y) => y.n > 0).length} sous leur seuil d'alerte.` : "Aucun article sous son seuil d'alerte.",
      lignes: (bas.length ? bas : st).slice(0, 8).map((y) => ({ libelle: y.x.nom, valeur: `${nb(y.n)} ${y.x.unite}${y.n > 1 && !/s$/.test(y.x.unite) ? "s" : ""} (seuil ${nb(y.x.seuilAlerte)})`, ton: y.n <= 0 ? "perte" as Ton : undefined })), liens: [{ libelle: "Ouvrir le magasin", href: "#/app/magasin" }] };
  }

  // ── Main-d'œuvre
  if (A && a(/ouvrier|journalier|paie|salaire|pointage|heure|main d|avance|equipe/, q)) {
    if (!peut.mainOeuvre(r)) return { texte: "Votre rôle ne donne pas accès à la main-d'œuvre." };
    const ouv = (d.agri?.ouvriers ?? []).filter((o) => o.actif);
    const mois = auj.slice(0, 7);
    const pts = (d.agri?.pointages ?? []).filter((p) => p.date.startsWith(mois) && p.statut === "validee");
    const du = ouv.reduce((t, o) => t + Math.max(0, duBrut(d, o.id) - avancesARetenir(d, o.id)), 0);
    const av = ouv.reduce((t, o) => t + avancesARetenir(d, o.id), 0);
    return { texte: `${ouv.length} personnes suivies ; ${nb(pts.reduce((t, p) => t + (p.heures ?? 0), 0))} heures validées ce mois-ci.`,
      lignes: [{ libelle: "Paie due (avances déjà retenues)", valeur: f(du) }, { libelle: "Avances restant à retenir", valeur: f(av) }, { libelle: "Pointages en attente de validation", valeur: String((d.agri?.pointages ?? []).filter((p) => p.statut === "en_attente").length) }, ...ouv.filter((o) => o.suspendu).map((o) => ({ libelle: `${o.nom} : pointage suspendu (accident)`, valeur: "à remplacer", ton: "perte" as Ton }))],
      liens: [{ libelle: "Ouvrir la main-d'œuvre", href: "#/app/main-oeuvre" }] };
  }

  // ── Marge, pertes et gains
  if (a(/marge|perd|perte|gagn|benefice|rentab|profit|resultat/, q) && !a(/apres recolte|post.?recolte/, q)) {
    if (!marge) return refusMarge;
    const l = cible.map((p) => ({ p, x: k(p) })).sort((x, y) => x.x.margeTerminaison - y.x.margeTerminaison);
    if (cite.length === 1) { const { p, x } = l[0]; return { texte: `${p.nom} finirait avec une marge de ${m(x.margeTerminaison)} (${pc(x.margePct, 1)} du chiffre d'affaires attendu).${x.raisons.length ? ` À surveiller : ${x.raisons.join(", ").toLowerCase()}.` : ""}`, lignes: [{ libelle: "Chiffre d'affaires attendu", valeur: m(x.chiffreAffaires) }, { libelle: "Coût à terminaison", valeur: m(x.coutTerminaison) }, { libelle: "Marge à terminaison", valeur: m(x.margeTerminaison), ton: x.margeTerminaison < 0 ? "perte" : "gain" }], liens: [lien(p)] }; }
    const pertes = l.filter((y) => y.x.margeTerminaison < 0), tot = l.reduce((t, y) => t + y.x.margeTerminaison, 0);
    return { texte: pertes.length ? `${pertes.length} ${pertes.length > 1 ? v.projets.toLowerCase() + " perdent" : v.projet + " perd"} de l'argent : ${pertes.map((y) => `${y.p.nom} (${m(y.x.margeTerminaison)}${y.x.raisons[1] ? `, ${y.x.raisons[1].toLowerCase()}` : ""})`).join(" ; ")}. Marge totale à terminaison : ${m(tot)}.` : `Tous les ${v.projets.toLowerCase()} en cours gagnent de l'argent. Marge totale à terminaison : ${m(tot)}.`,
      lignes: l.map((y) => ({ libelle: y.p.nom, valeur: `${m(y.x.margeTerminaison)} · ${pc(y.x.margePct, 1)}`, ton: y.x.margeTerminaison < 0 ? "perte" as Ton : "gain" as Ton })), liens: pertes.slice(0, 2).map((y) => lien(y.p)) };
  }

  // ── Budget, dépassements, coûts et dépenses
  if (a(/budget|depass|ipc|cout|depens|coute|achat|facture/, q)) {
    if (!finances) return { texte: "Votre rôle ne donne pas accès aux dépenses." };
    if (!marge && a(/cout a terminaison|ipc|depass/, q)) return refusMarge;
    const l = cible.map((p) => ({ p, x: k(p) }));
    if (parcelleCitee || cite.length === 1) {
      const p = parcelleCitee?.p ?? cite[0];
      const deps = d.depenses.filter((x) => x.projetId === p.id && x.statut === "validee" && (!parcelleCitee || x.uniteId === parcelleCitee.u.id));
      const par = new Map<string, number>(); deps.forEach((x) => par.set(NOMS_POSTES[x.poste], (par.get(NOMS_POSTES[x.poste]) ?? 0) + x.montant));
      return { texte: `${parcelleCitee ? `${parcelleCitee.u.nom} (${p.nom})` : p.nom} : ${f(deps.reduce((t, x) => t + x.montant, 0))} de dépenses validées.${marge && !parcelleCitee ? ` Budget ${m(k(p).budget)}, coût à terminaison prévu ${m(k(p).coutTerminaison)}.` : ""}`, lignes: [...par].sort((x, y) => y[1] - x[1]).map(([po, v2]) => ({ libelle: po, valeur: f(v2) })), liens: [lien(p)] };
    }
    if (marge) {
      const dep = l.filter((y) => y.x.ecartPct > 0).sort((x, y) => y.x.ecartPct - x.x.ecartPct);
      return { texte: dep.length ? `${dep.length} ${dep.length > 1 ? v.projets.toLowerCase() + " dépasseraient leur" : v.projet + " dépasserait son"} budget à ce rythme.` : `Aucun ${v.projet} ne dépasse son budget à ce rythme.`,
        lignes: l.sort((x, y) => y.x.ecartPct - x.x.ecartPct).map((y) => ({ libelle: y.p.nom, valeur: `${pc(y.x.consommationPct)} du budget pour ${pc(y.x.avancement)} d'avancement · fin prévue à ${m(y.x.coutTerminaison)}`, ton: y.x.ecartPct > 0 ? "perte" as Ton : "gain" as Ton })), liens: dep.slice(0, 2).map((y) => lien(y.p)) };
    }
    return { texte: `Dépenses validées sur les ${v.projets.toLowerCase()} en cours : ${f(l.reduce((t, y) => t + y.x.reel, 0))}.`, lignes: l.map((y) => ({ libelle: y.p.nom, valeur: f(y.x.reel) })) };
  }

  // ── Récoltes, production, rendement
  if (A && a(/recolt|production|rendement|kilo|tonne|vend|livr/, q)) {
    const l = cible.map((p) => ({ p, x: k(p) }));
    return { texte: `${tonnes(l.reduce((t, y) => t + y.x.recolteKg, 0))} récoltées sur ${l.length > 1 ? "ces campagnes" : l[0]?.p.nom ?? "la campagne"} ; ${tonnes(l.reduce((t, y) => t + y.x.productionEstimeeKg, 0))} attendues au total.`,
      lignes: l.map((y) => ({ libelle: y.p.nom, valeur: `${kg(y.x.recolteKg)} récoltés · ${kg(y.x.productionEstimeeKg)} attendus${y.x.tauxPerte ? ` · pertes ${pc(y.x.tauxPerte, 1)}` : ""}`, ton: (y.x.tauxPerte ?? 0) > 10 ? "perte" as Ton : undefined })) };
  }

  // ── Calendrier et retards
  if (a(/retard|delai|quand|fin prevue|date|calendrier|termine/, q)) {
    const l = cible.map((p) => ({ p, x: k(p) })).sort((x, y) => (x.p.finPrevue < y.p.finPrevue ? -1 : 1));
    const ret = l.filter((y) => y.x.retardJours > 0);
    return { texte: ret.length ? `${ret.length} ${ret.length > 1 ? v.projets.toLowerCase() : v.projet} en retard.` : `Aucun ${v.projet} en retard sur son calendrier.`, lignes: l.map((y) => ({ libelle: y.p.nom, valeur: `fin prévue le ${dateFr(y.p.finPrevue)}${y.x.retardJours > 0 ? ` · ${y.x.retardJours} j de retard` : ""}`, ton: y.x.retardJours > 0 ? "perte" as Ton : undefined })) };
  }

  // ── Avancement
  if (a(/avance|ou en est|ou en sont|stade|etape|progress|point|situation/, q) || cite.length) {
    const l = cible.map((p) => ({ p, x: k(p) }));
    return { texte: l.length ? `Voici où en ${l.length > 1 ? `sont les ${v.projets.toLowerCase()}` : `est ${l[0].p.nom}`}.` : `Aucun ${v.projet} en cours.`,
      lignes: l.map((y) => { const st = A ? y.p.unites.map((u) => dernierStade(d, y.p.id, u.id)).filter(Boolean)[0] : undefined; return { libelle: y.p.nom, valeur: `${pc(y.x.avancement)}${st ? ` · ${st}` : ""}${marge ? ` · ${pc(y.x.consommationPct)} du budget consommé` : ""}` }; }), liens: l.length === 1 ? [lien(l[0].p)] : undefined };
  }

  return { compris: false, texte: "Je n'ai pas compris la question. Je sais répondre sur la marge, les dépenses et le budget, l'avancement, les récoltes, la trésorerie, les créances, les alertes, le magasin, la main-d'œuvre et les validations. Essayez par exemple :", suggestions: sugg };
}

const tonnes = (x: number) => (x >= 1000 ? `${nb(x / 1000, 1)} t` : `${nb(x)} kg`);


// ───────────────────────── Explications (contrôle de gestion) ─────────────────────────
type KFn = (p: Projet) => Indicateurs;
const DEFINITIONS: { nom: string; motif: RegExp; def: string; valeurs?: (d: Donnees, ps: Projet[], k: KFn) => { libelle: string; valeur: string; ton?: Ton }[] }[] = [
  { nom: "Le coût à terminaison", motif: /cout a terminaison|\bcat\b/, def: "ce que le projet aura coûté à la fin si les dépenses continuent au rythme actuel. On divise ce qui est dépensé par l'avancement réellement constaté : 50 % du travail pour 2 M dépensés annonce environ 4 M à la fin.", valeurs: (_d, ps, k) => ps.map((p) => ({ libelle: p.nom, valeur: `${m(k(p).coutTerminaison)} pour un budget de ${m(k(p).budget)}`, ton: k(p).coutTerminaison > k(p).budget ? "perte" : "gain" })) },
  { nom: "L'IPC (indice de performance des coûts)", motif: /\bipc\b|indice de performance/, def: "le travail réalisé, valorisé au budget, divisé par ce qui a été dépensé. 1 veut dire que chaque franc produit le travail prévu ; 0,70 veut dire que chaque franc n'en produit que 70 centimes.", valeurs: (_d, ps, k) => ps.map((p) => ({ libelle: p.nom, valeur: k(p).ipc === null ? "—" : nb(k(p).ipc!, 2), ton: (k(p).ipc ?? 1) < 0.9 ? "perte" : "gain" })) },
  { nom: "La marge à terminaison", motif: /marge a terminaison/, def: "le chiffre d'affaires attendu moins le coût à terminaison. C'est la marge que l'on aura à la fin si rien ne change.", valeurs: (_d, ps, k) => ps.map((p) => ({ libelle: p.nom, valeur: m(k(p).margeTerminaison), ton: k(p).margeTerminaison < 0 ? "perte" : "gain" })) },
  { nom: "Le coût complet", motif: /cout complet|cout de revient/, def: "les charges directes de la parcelle (intrants, main-d'œuvre, matériel, transport) plus sa part des frais de structure (encadrement, amortissements, frais généraux). Rapporté au kilo, c'est le prix en dessous duquel on vend à perte.", valeurs: (d, ps) => analyse(d, ps).filter((l) => l.coutCompletKg).map((l) => ({ libelle: `${l.p.nom} · ${l.u.nom}`, valeur: `${nb(l.coutCompletKg!)} ${devise()}/kg pour un prix de ${nb(l.prixKg)} ${devise()}/kg`, ton: (l.coutCompletKg ?? 0) > l.prixKg ? "perte" : "gain" })) },
  { nom: "Le seuil de rentabilité", motif: /seuil/, def: "la quantité à vendre pour couvrir tous les coûts au prix prévu. En dessous, la parcelle perd de l'argent ; au-dessus, chaque kilo vendu dégage de la marge.", valeurs: (d, ps) => analyse(d, ps).filter((l) => l.seuilKg).map((l) => ({ libelle: `${l.p.nom} · ${l.u.nom}`, valeur: `seuil ${kg(l.seuilKg!)} · production ${kg(l.productionKg)}${l.productionEstimee ? " (estimée)" : ""}`, ton: l.productionKg < (l.seuilKg ?? 0) ? "perte" : "gain" })) },
  { nom: "Les frais de structure", motif: /frais de structure|charges? indirecte/, def: "les charges qui ne se rattachent à aucune parcelle en particulier (encadrement, amortissement du matériel, frais généraux). Elles sont réparties entre les parcelles selon la clé choisie (surface, charges directes ou parts égales) pour calculer la marge nette." },
  { nom: "Les écarts", motif: /ecart/, def: "la différence entre la marge prévue et la marge obtenue, découpée en trois causes : l'écart sur prix (vendu plus ou moins cher que prévu), l'écart sur rendement (récolté plus ou moins que prévu) et l'écart sur dépenses (dépensé plus ou moins que le budget)." },
];

/** Postes qui consomment leur budget plus vite que le travail n'avance, lot par lot (ou parcelle par parcelle) */
function postesEnDerive(d: Donnees, p: Projet, uniteId: string | undefined, av: number) {
  const us = p.unites.filter((u) => !uniteId || u.id === uniteId);
  return us.flatMap((u) => (Object.keys(NOMS_POSTES) as Poste[]).map((po) => {
    const l = lignePoste(d, p.id, u.id, po), use = l.valide + l.attente + l.engage;
    return { po, lot: us.length > 1 ? u.nom : "", b: l.budget, use, pct: l.budget ? (use / l.budget) * 100 : 0 };
  })).filter((x) => x.b > 0 && x.pct > Math.max(100, av + 15)).sort((x, y) => y.use - y.b - (x.use - x.b));
}
const nomPoste = (y: { po: Poste; lot: string }) => `${NOMS_POSTES[y.po].toLowerCase()}${y.lot ? ` du lot ${y.lot}` : ""}`;

function lignesAna(l: LigneAna): string {
  const perte = (l.coutCompletKg ?? 0) > l.prixKg;
  return `${l.u.nom} : coût complet ${nb(l.coutCompletKg ?? 0)} ${devise()}/kg (dont ${nb(l.coutDirectKg ?? 0)} de charges directes) pour un prix de ${nb(l.prixKg)} ${devise()}/kg, ${perte ? `soit une perte de ${nb((l.coutCompletKg ?? 0) - l.prixKg)} ${devise()} par kilo` : `soit ${nb(l.prixKg - (l.coutCompletKg ?? 0))} ${devise()} de marge par kilo`}. Production ${l.productionEstimee ? "estimée" : "récoltée"} ${kg(l.productionKg)} pour un seuil de rentabilité de ${kg(l.seuilKg ?? 0)}.`;
}

export function expliquerProjet(d: Donnees, p: Projet, uniteId: string | undefined, x: Indicateurs, r: Utilisateur["role"]): Reponse {
  const A = d.entreprise.secteur === "AGRI";
  const par: string[] = [];
  par.push(`${p.nom} : ${nb(x.avancement)} % réalisés pour ${nb(x.consommationPct)} % du budget consommé${x.ipc !== null ? ` (IPC ${ipcTxt(x.ipc)} : ${x.ipc >= 1 ? "chaque franc produit au moins le travail prévu" : `chaque franc dépensé ne produit que ${ipcTxt(x.ipc)} franc de travail prévu`})` : ""}. À ce rythme, le coût final serait de ${m(x.coutTerminaison)} pour un budget de ${m(x.budget)}, et la marge à terminaison de ${m(x.margeTerminaison)} (${nb(x.margePct, 1)} % du chiffre d'affaires attendu).`);
  const derive = postesEnDerive(d, p, uniteId, x.avancement);
  if (derive.length) par.push(`Le dérapage vient surtout de : ${derive.slice(0, 3).map((y) => `${nomPoste(y)} (${nb(y.pct)} % de son budget déjà consommé ou engagé, soit ${m(y.use - y.b)} de plus, pour ${nb(x.avancement)} % d'avancement)`).join(" ; ")}.`);
  if (A && peut.analytique(r)) {
    const la = analyse(d, [p]).filter((l) => !uniteId || l.u.id === uniteId);
    if (la.length) {
      la.forEach((l) => par.push(lignesAna(l)));
      const ind = la.reduce((t, l) => t + l.indirect, 0), comp = la.reduce((t, l) => t + l.complet, 0);
      if (ind > 0) par.push(`Les frais de structure pèsent ${m(ind)}, soit ${nb((ind / Math.max(1, comp)) * 100)} % du coût complet : marge directe ${m(la.reduce((t, l) => t + l.margeDirecte, 0))}, marge nette ${m(la.reduce((t, l) => t + l.margeNette, 0))}.`);
      const ec = ecarts(d, [p]).filter((e) => !uniteId || e.l.u.id === uniteId);
      ec.forEach((e) => par.push(`Écarts sur ${e.l.u.nom} par rapport au prévu : prix ${m(e.ecartPrix)}, rendement ${m(e.ecartRendement)} (${kg(e.reelleKg)} récoltés pour ${kg(e.prevueKg)} prévus), dépenses ${m(e.ecartDepenses)}. Effet total sur la marge : ${m(e.ecartMarge)}${e.pirePoste ? ` ; le poste le plus en dépassement est ${e.pirePoste.poste}` : ""}.`));
    }
  }
  const al = alertes(d).filter((y) => y.projetId === p.id && y.gravite === "rouge");
  if (al.length) par.push(`Ce que je recommande : ${[...new Set(al.map((y) => y.decision))].slice(0, 3).join(" ")}`);
  else if (x.margeTerminaison >= 0) par.push("Rien d'alarmant : tenir le rythme des dépenses et surveiller les prochaines déclarations.");
  return { texte: par.join("\n"), liens: [{ libelle: `Ouvrir ${p.nom}`, href: `#/app/projets/${p.id}` }, ...(A && peut.analytique(r) ? [{ libelle: "Ouvrir la comptabilité analytique", href: "#/app/analytique" }] : [])] };
}

export function expliquerTableau(d: Donnees, ps: Projet[], k: KFn, r: Utilisateur["role"]): Reponse {
  const A = d.entreprise.secteur === "AGRI", v = voc(d.entreprise.secteur);
  if (!ps.length) return { texte: `Aucun ${v.projet} en cours : le tableau de bord n'a rien à analyser pour le moment.` };
  const l = ps.map((p) => ({ p, x: k(p) })).sort((x, y) => x.x.margeTerminaison - y.x.margeTerminaison);
  const ca = l.reduce((t, y) => t + y.x.chiffreAffaires, 0), mg = l.reduce((t, y) => t + y.x.margeTerminaison, 0);
  const par: string[] = [];
  par.push(`En résumé : ${l.length} ${v.projets.toLowerCase()} en cours, ${m(ca)} de chiffre d'affaires attendu et une marge à terminaison de ${m(mg)}, soit ${nb(ca ? (mg / ca) * 100 : 0, 1)} % du chiffre d'affaires.`);
  if (A && peut.analytique(r)) {
    const la = analyse(d, ps);
    const nette = la.reduce((t, x) => t + x.margeNette, 0), ind = la.reduce((t, x) => t + x.indirect, 0);
    if (ind > 0) par.push(`Une fois les frais de structure répartis (${m(ind)} d'encadrement, d'amortissements et de frais généraux), la marge nette tombe à ${m(nette)}. ${nette < 0 && mg > 0 ? "Les campagnes couvrent leurs charges directes mais pas encore toute la structure : c'est le premier message à retenir." : ""}`.trim());
    const pertes = la.filter((x) => (x.coutCompletKg ?? 0) > x.prixKg).sort((x, y) => x.margeNette - y.margeNette);
    const gains = la.filter((x) => x.coutCompletKg !== null && (x.coutCompletKg ?? 0) <= x.prixKg).sort((x, y) => y.margeNette - x.margeNette);
    if (gains.length) par.push(`Ce qui porte la marge : ${gains.slice(0, 2).map((x) => `${x.p.nom} · ${x.u.nom}, coût complet ${nb(x.coutCompletKg ?? 0)} ${devise()}/kg pour un prix de ${nb(x.prixKg)} (${m(x.margeNette)} de marge nette)`).join(" ; ")}.`);
    if (pertes.length) par.push(`Ce qui la détruit : ${pertes.slice(0, 3).map((x) => `${x.p.nom} · ${x.u.nom}, ${nb(x.coutCompletKg ?? 0)} ${devise()}/kg pour ${nb(x.prixKg)} de prix de vente${x.seuilKg && x.productionKg < x.seuilKg ? `, avec ${kg(x.productionKg)} produits pour un seuil de ${kg(x.seuilKg)}` : ""}`).join(" ; ")}.`);
  } else {
    const gagnants = l.filter((y) => y.x.margeTerminaison >= 0).reverse(), perdants = l.filter((y) => y.x.margeTerminaison < 0);
    if (gagnants.length) par.push(`Ce qui porte la marge : ${gagnants.slice(0, 2).map((y) => `${y.p.nom} (${m(y.x.margeTerminaison)}, IPC ${y.x.ipc === null ? "—" : ipcTxt(y.x.ipc)})`).join(" ; ")}.`);
    if (perdants.length) par.push(`Ce qui la détruit : ${perdants.map((y) => { const dr = postesEnDerive(d, y.p, undefined, y.x.avancement)[0]; return `${y.p.nom} (${m(y.x.margeTerminaison)} ; ${nb(y.x.consommationPct)} % du budget consommé pour ${nb(y.x.avancement)} % réalisés${dr ? ` ; ${nomPoste(dr)} à ${nb(dr.pct)} % de son budget` : ""})`; }).join(" ; ")}.`);
  }
  const derive = l.filter((y) => y.x.ecartPct > 5);
  if (derive.length) par.push(`Budgets : ${derive.map((y) => `${y.p.nom} finirait ${nb(y.x.ecartPct)} % au-dessus de son budget`).join(" ; ")}. Plus on attend, moins il reste de leviers : la décision se prend maintenant, pas à la clôture.`);
  const tr = l.reduce((t, y) => t + y.x.tresorerie, 0), cr = l.reduce((t, y) => t + y.x.creances, 0);
  par.push(`Trésorerie des ${v.projets.toLowerCase()} : ${m(tr)} (encaissé moins dépensé)${cr ? `, avec ${m(cr)} de créances à encaisser` : ""}. ${tr < 0 ? `Les ${v.projets.toLowerCase()} sont préfinancé${A ? "e" : ""}s par l'entreprise : surveiller les encaissements.` : ""}`.trim());
  const rouges = alertes(d).filter((y) => y.gravite === "rouge" && (!y.projetId || ps.some((p) => p.id === y.projetId)));
  if (rouges.length) par.push(`Priorités : ${[...new Set(rouges.map((y) => y.decision))].slice(0, 3).map((t, i) => `${i + 1}) ${t}`).join(" ")}`);
  return { texte: par.join("\n"), lignes: l.map((y) => ({ libelle: y.p.nom, valeur: `marge ${m(y.x.margeTerminaison)} · ${nb(y.x.avancement)} % réalisés · ${nb(y.x.consommationPct)} % du budget`, ton: y.x.margeTerminaison < 0 ? "perte" as Ton : "gain" as Ton })),
    liens: [{ libelle: "Ouvrir la vue d'ensemble", href: "#/app/tableau" }, ...(A && peut.analytique(r) ? [{ libelle: "Ouvrir la comptabilité analytique", href: "#/app/analytique" }] : [])] };
}


/** Lecture du tableau de bord pour un rôle sans accès aux marges : avancement, calendrier, alertes de terrain */
function expliquerTechnique(d: Donnees, ps: Projet[], k: KFn): Reponse {
  const A = d.entreprise.secteur === "AGRI", v = voc(d.entreprise.secteur);
  if (!ps.length) return { texte: `Aucun ${v.projet} en cours.` };
  const par: string[] = [`${ps.length} ${ps.length > 1 ? v.projets.toLowerCase() : v.projet} en cours. Voici ce que montrent l'avancement, le calendrier et les alertes de terrain ; les marges et les coûts ne sont pas visibles avec votre rôle.`];
  ps.forEach((p) => { const x = k(p); const st = A ? p.unites.map((u) => dernierStade(d, p.id, u.id)).filter(Boolean)[0] : undefined; par.push(`${p.nom} : ${nb(x.avancement)} % réalisés${st ? `, au stade « ${st} »` : ""}, fin prévue le ${dateFr(p.finPrevue)}${x.retardJours > 0 ? `, avec ${x.retardJours} jours de retard` : ", dans les délais"}${A && x.recolteKg ? ` ; ${kg(x.recolteKg)} récoltés${x.tauxPerte ? ` dont ${nb(x.tauxPerte, 1)} % perdus` : ""}` : ""}.`); });
  const al = alertes(d).filter((y) => y.gravite === "rouge" && (!y.projetId || ps.some((p) => p.id === y.projetId)) && !/marge|perte a terminaison|budg|tresorerie|ipc|rentabilit|cout|depens/.test(sansAccent(y.titre)));
  if (al.length) par.push(`À traiter en priorité : ${al.slice(0, 3).map((y) => `${y.titre.toLowerCase()} (${y.decision.replace(/\.$/, "").toLowerCase()})`).join(" ; ")}.`);
  return { texte: par.join("\n") };
}


/**
 * Résumé des données que l'utilisateur a le droit de voir, envoyé à Claude quand il prend le relais en ligne.
 * Il est construit avec les mêmes réponses que le moteur local : les droits de chaque rôle sont donc respectés.
 */
export function contexteDonnees(d: Donnees, moi: Utilisateur): string {
  const A = d.entreprise.secteur === "AGRI", v = voc(d.entreprise.secteur);
  const qs = ["Explique-moi le tableau de bord", `Où en est chaque ${v.projet} ?`, "Où est-ce que je perds de l'argent ?", "Combien j'ai en caisse ?", "Qui nous doit de l'argent ?", "Quelles sont les alertes rouges ?", "Qu'est-ce qui manque au magasin ?", ...(A ? ["Combien je dois aux ouvriers ?", "Quelles récoltes ?"] : []), "Qu'est-ce qui attend ma validation ?"];
  const vus = new Set<string>();
  const blocs: string[] = [];
  for (const q of qs) {
    let r: Reponse;
    try { r = repondre(d, moi, q); } catch { continue; }
    if (r.compris === false || vus.has(r.texte)) continue;
    vus.add(r.texte);
    const lignes = (r.lignes ?? []).map((l) => `- ${l.libelle} : ${l.valeur}`).join("\n");
    blocs.push(`## ${q}\n${r.texte}${lignes ? "\n" + lignes : ""}`);
  }
  // Détail de chaque campagne ou chantier visible
  for (const p of projetsVisibles(moi, d.projets).filter((p) => p.statut === "actif").slice(0, 8)) {
    try { const r = repondre(d, moi, `Explique ${p.nom}`); if (!vus.has(r.texte)) { vus.add(r.texte); blocs.push(`## ${p.nom}\n${r.texte}`); } } catch { /* ignoré */ }
  }
  let t = blocs.join("\n\n");
  if (t.length > 14000) t = t.slice(0, 14000) + "\n[…]";
  return `Entreprise : ${d.entreprise.nom} (${A ? "agriculture" : "BTP"}). Utilisateur : ${moi.nom}, ${moi.fonction ?? moi.role}. Date : ${dateFr(aujourdhui())}. Devise : ${devise()}.\n\n${t}`;
}
