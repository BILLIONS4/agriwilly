// Présentation des données de l'entreprise : un employé choisit son public et ses rubriques,
// l'application construit les diapositives à partir des chiffres du jour (rien n'est inventé :
// une donnée absente est marquée « à compléter »). Le même modèle sert au diaporama, au PDF et au PowerPoint.
import type { Donnees, Projet, Role, Utilisateur } from "./types";
import { indicateurs, alertes, aujourdhui, dateFr, devise, kg, type Alerte, type Indicateurs } from "./calc";
import { analyse, ecarts } from "./analytique";
import { cultureEnCours, dernierStade, surfaceHa, syntheseFoncier } from "./foncier";
import { planTresorerie, sortiesIntrants, ecartIntrant, resteAvance } from "./terrain";
import { peut, projetsVisibles, nomRole } from "./perm";
import { voc } from "./vocab";
import { stadesDe, filiereDe } from "./filiere";

// ───────────────────────── Options choisies par l'employé ─────────────────────────
export type Public = "direction" | "banque" | "acheteur" | "equipe";
export type Rubrique = "chiffres" | "exploitation" | "avancement" | "calendrier" | "resultats" | "couts" | "tresorerie" | "controles" | "risques" | "suite";
export interface Saisie { destinataire?: string; montant?: string; duree?: string; usage?: string; objectif1?: string; objectif3?: string; decisions?: string }
export interface OptionsPresentation {
  public: Public;
  rubriques: Rubrique[];
  projets: string[]; // en cours
  termines: string[]; // campagnes ou chantiers terminés, pour les résultats
  titre: string;
  saisie: Saisie;
}

export type Ton = "gain" | "perte" | "neutre" | "alerte";
export type Bloc =
  | { t: "chiffres"; items: { label: string; valeur: string; unite?: string; note?: string; ton?: Ton }[] }
  | { t: "tableau"; colonnes: string[]; largeurs?: number[]; droite?: number[]; lignes: { v: string; ton?: Ton }[][]; note?: string }
  | { t: "barres"; titre: string; ref?: { valeur: number; label: string }; items: { label: string; sous?: string; valeur: number; affiche: string; ton?: Ton }[] }
  | { t: "frise"; debut: string; fin: string; aujourdhui: string; lignes: { label: string; sous: string; debut: string; fin: string; termine: boolean; ton?: Ton }[] }
  | { t: "cartes"; colonnes?: number; items: { titre: string; valeur?: string; texte: string; detail?: string; ton?: Ton }[] }
  | { t: "repartition"; titre: string; items: { label: string; valeur: number; affiche: string; couleur: string }[] }
  | { t: "etapes"; etapes: string[]; marques: { etape: number; label: string }[] }
  | { t: "acompleter"; titre: string; champs: { label: string; valeur?: string }[] }
  | { t: "texte"; lignes: string[] };

export interface Diapo {
  id: string;
  mise: "couverture" | "standard" | "sombre" | "fin";
  surTitre: string;
  titre: string;
  chapo?: string;
  blocs: Bloc[];
  colonnes?: boolean; // premier bloc à gauche, les autres à droite
  notes: string;
}
export interface Presentation {
  titre: string; entreprise: string; ville: string; secteur: "AGRI" | "BTP"; date: string;
  presentateur: string; fonction: string; logo?: string; couleur?: string; diapos: Diapo[];
}

// ───────────────────────── Libellés ─────────────────────────
export const PUBLICS = (secteur: "AGRI" | "BTP"): Record<Public, { nom: string; desc: string }> => ({
  direction: { nom: "Direction ou conseil", desc: "Tout : résultats, marges, risques et décisions à prendre." },
  banque: { nom: "Banque ou investisseur", desc: "Résultats, coût, trésorerie, contrôles et la demande de financement." },
  acheteur: secteur === "AGRI"
    ? { nom: "Acheteur ou coopérative", desc: "Production attendue, calendrier et traçabilité, sans marges ni coûts." }
    : { nom: "Client ou maître d'ouvrage", desc: "Avancement, calendrier et contrôles, sans marges ni coûts." },
  equipe: { nom: "Équipe interne", desc: "Avancement, calendrier, alertes et priorités du moment." },
});

export const nomRubrique = (r: Rubrique, secteur: "AGRI" | "BTP", pub: Public): string => {
  const a = secteur === "AGRI";
  switch (r) {
    case "chiffres": return "Chiffres clés";
    case "exploitation": return a ? "L'exploitation et ses parcelles" : "Les chantiers en cours";
    case "avancement": return a ? "Itinéraire technique et stades" : "Avancement des travaux";
    case "calendrier": return "Calendrier";
    case "resultats": return a ? "Résultats des dernières campagnes" : "Chantiers terminés";
    case "couts": return a ? "Coût du kilo et écarts" : "Coûts et écarts";
    case "tresorerie": return "Trésorerie";
    case "controles": return "Contrôles en place";
    case "risques": return "Risques et décisions";
    case "suite": return pub === "banque" ? "La demande et le plan" : pub === "direction" ? "Décisions et plan" : pub === "acheteur" ? "Ce que nous pouvons livrer" : "Nos priorités";
  }
};
export const ORDRE: Rubrique[] = ["chiffres", "exploitation", "avancement", "calendrier", "resultats", "couts", "tresorerie", "controles", "risques", "suite"];

/** Rubriques que ce rôle a le droit de montrer à ce public */
export function rubriquesPermises(r: Role, pub: Public, secteur: "AGRI" | "BTP"): Rubrique[] {
  const marge = peut.voirMarge(r) && pub !== "acheteur";
  const finances = peut.voirFinances(r);
  const treso = (secteur === "AGRI" ? peut.tresorerie(r) : peut.voirMarge(r)) && pub !== "acheteur";
  return ORDRE.filter((x) => (x === "couts" ? marge : x === "tresorerie" ? treso : x === "risques" ? pub !== "acheteur" || finances : true));
}
export function rubriquesParDefaut(r: Role, pub: Public, secteur: "AGRI" | "BTP"): Rubrique[] {
  const ok = rubriquesPermises(r, pub, secteur);
  const voulu: Record<Public, Rubrique[]> = {
    direction: ORDRE,
    banque: ORDRE,
    acheteur: ["chiffres", "exploitation", "avancement", "calendrier", "resultats", "controles", "suite"],
    equipe: ["chiffres", "avancement", "calendrier", "resultats", "couts", "controles", "risques", "suite"],
  };
  return voulu[pub].filter((x) => ok.includes(x));
}
export { peutPresenter } from "./perm";

// ───────────────────────── Mise en forme des nombres ─────────────────────────
const nb = (n: number, d = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: 0 }).replace(/ /g, " ");
/** Montant en millions découpé en valeur et unité, signe compris si demandé */
export function enMillions(n: number, signe = false) {
  const a = Math.abs(n), d = a >= 1e8 ? 0 : a >= 1e5 ? 1 : 2;
  const v = Math.round((n / 1e6) * 10 ** d) / 10 ** d;
  const t = nb(Math.abs(v) === 0 ? 0 : v, d);
  return { v: (signe && v > 0 ? "+" : "") + t.replace(/^-/, "−"), u: `M ${devise()}` };
}
const m = (n: number, signe = false) => { const x = enMillions(n, signe); return `${x.v} ${x.u}`; };
const f = (n: number) => `${nb(Math.round(n))} ${devise()}`;
const pc = (n: number, d = 0) => `${nb(n, d)} %`;
const ha = (n: number) => `${nb(n, 1)} ha`;
const tonnes = (kgv: number) => (kgv >= 1000 ? `${nb(kgv / 1000, 1)} t` : `${nb(kgv)} kg`);
const moisFr = (ym: string) => new Date(ym + "-15T12:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const court = (s: string, n = 34) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const finance = /marge|perte à terminaison|budg[eé]t|trésorerie|ipc|rentabilit|coût|dépens|encaiss|créance|prix/i;
const minus = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

// ───────────────────────── Construction ─────────────────────────
export function optionsParDefaut(d: Donnees, moi: Utilisateur, pub: Public = "direction"): OptionsPresentation {
  const s = d.entreprise.secteur;
  const vis = projetsVisibles(moi, d.projets);
  const actifs = vis.filter((p) => p.statut === "actif").map((p) => p.id);
  return { public: pub, rubriques: rubriquesParDefaut(moi.role, pub, s), projets: actifs, termines: terminesParDefaut(vis), titre: "", saisie: {} };
}
/** Les trois dernières campagnes ou chantiers terminés ; en Agriculture, ceux qui sont reliés aux parcelles de la carte passent devant */
export function terminesParDefaut(vis: Projet[]) {
  const t = vis.filter((p) => p.statut === "termine").sort((a, b) => (a.finPrevue < b.finPrevue ? 1 : -1));
  const relies = t.filter((p) => p.unites.some((u) => u.parcelleId));
  return (relies.length ? relies : t).slice(0, 3).map((p) => p.id);
}

export function construire(d: Donnees, moi: Utilisateur, o: OptionsPresentation): Presentation {
  const s = d.entreprise.secteur, A = s === "AGRI", v = voc(s), r = moi.role, auj = aujourdhui();
  const permises = rubriquesPermises(r, o.public, s);
  const rub = ORDRE.filter((x) => o.rubriques.includes(x) && permises.includes(x));
  const vis = projetsVisibles(moi, d.projets);
  const P = vis.filter((p) => o.projets.includes(p.id));
  const T = vis.filter((p) => o.termines.includes(p.id));
  const K = new Map<string, Indicateurs>(P.concat(T).map((p) => [p.id, indicateurs(d, p)]));
  const k = (p: Projet) => K.get(p.id)!;
  const marge = peut.voirMarge(r) && o.public !== "acheteur";
  const argent = peut.voirFinances(r) && o.public !== "acheteur";
  const ca = (A ? peut.voirCA(r) : peut.voirMarge(r) || r === "comptable") && o.public !== "acheteur";
  const aucun = A ? "Aucune" : "Aucun";
  const U = `M ${devise()}`;
  const mv = (n: number, signe = false) => enMillions(n, signe).v;
  const nomDe = (id: string) => d.projets.find((p) => p.id === id)?.nom ?? "";
  const tot = P.reduce((t, p) => { const x = k(p); return { ca: t.ca + x.chiffreAffaires, marge: t.marge + x.margeTerminaison, budget: t.budget + x.budget, cat: t.cat + x.coutTerminaison, treso: t.treso + x.tresorerie, creances: t.creances + x.creances, prod: t.prod + x.productionEstimeeKg, recolte: t.recolte + x.recolteKg, ha: t.ha + p.unites.reduce((h, u) => h + (u.uniteMesure === "ha" ? u.quantite : 0), 0), av: t.av + x.avancement * x.budget }; }, { ca: 0, marge: 0, budget: 0, cat: 0, treso: 0, creances: 0, prod: 0, recolte: 0, ha: 0, av: 0 });
  const nomsP = P.map((p) => p.nom);
  const listeP = nomsP.length <= 3 ? nomsP.join(", ") : `${nomsP.slice(0, 2).join(", ")} et ${nomsP.length - 2} autres`;
  const pied = `${d.entreprise.nom} · ${o.titre || "Point de situation"}`;
  void pied;
  const diapos: Diapo[] = [];
  const pub = PUBLICS(s)[o.public];
  const titrePres = o.titre.trim() || (o.public === "banque" ? "Présentation à la banque" : o.public === "acheteur" ? (A ? "Présentation à nos acheteurs" : "Présentation au maître d'ouvrage") : o.public === "equipe" ? "Point d'équipe" : "Point de situation");

  // Couverture
  diapos.push({
    id: "couverture", mise: "couverture", surTitre: `${titrePres} · ${dateFr(auj)}`, titre: d.entreprise.nom,
    chapo: `${A ? (filiereDe(d).precisee ? filiereDe(d).categorie : "Exploitation agricole") : "Entreprise de BTP"} · ${d.entreprise.ville}${P.length ? ` · ${P.length} ${(P.length > 1 ? v.projets : v.Projet).toLowerCase()} en cours` : ""}`,
    blocs: o.saisie.destinataire ? [{ t: "texte", lignes: [`Présentée à : ${o.saisie.destinataire}`] }] : [],
    notes: `Bonjour. Je suis ${moi.nom}, ${moi.fonction.toLowerCase()} chez ${d.entreprise.nom}. Je vais vous présenter la situation de l'entreprise à partir des chiffres de notre outil de gestion, arrêtés au ${dateFr(auj)}. Public visé : ${pub.nom.toLowerCase()}.`,
  });

  for (const x of rub) {
    // ── Chiffres clés
    if (x === "chiffres") {
      const items: Extract<Bloc, { t: "chiffres" }>["items"] = [];
      const fo = A ? d.agri?.foncier : undefined;
      if (fo?.parcelles.length) { const sf = syntheseFoncier(fo.parcelles); items.push({ label: "Surface de l'exploitation", valeur: nb(sf.total, 1), unite: "ha", note: `dont ${ha(sf.cultivee)} cultivés` }); }
      items.push({ label: `${v.projets} en cours`, valeur: String(P.length), note: A ? (tot.ha ? `sur ${ha(tot.ha)}` : "") : `${P.reduce((t, p) => t + p.unites.length, 0)} ${v.unites.toLowerCase()}` });
      if (A) items.push({ label: "Production attendue", valeur: nb(tot.prod / 1000, 1), unite: "t", note: tot.recolte ? `dont ${tonnes(tot.recolte)} déjà récoltées` : "récoltes à venir" });
      else items.push({ label: "Avancement moyen", valeur: nb(tot.budget ? tot.av / tot.budget : 0), unite: "%", note: "pondéré par les budgets" });
      if (ca) { const cav = enMillions(tot.ca); items.push({ label: A ? "Chiffre d'affaires attendu" : "Montant des marchés", valeur: cav.v, unite: cav.u, note: A ? "production estimée × prix de vente" : "marchés et avenants" }); }
      if (marge) {
        const mg = enMillions(tot.marge, true);
        const nette = A && peut.analytique(r) ? analyse(d, P).reduce((t, l) => t + l.margeNette, 0) : null;
        items.push({ label: "Marge à terminaison", valeur: mg.v, unite: mg.u, ton: tot.marge < 0 ? "perte" : "gain", note: nette !== null ? `${m(nette, true)} après frais de structure` : `${pc(tot.ca ? (tot.marge / tot.ca) * 100 : 0, 1)} du chiffre d'affaires`, });
      }
      const ouv = A ? (d.agri?.ouvriers ?? []).filter((w) => w.actif).length : 0;
      const enc = d.utilisateurs.filter((u) => u.actif && u.role !== "auditeur" && u.role !== "conseiller").length;
      if (items.length < 6) items.push({ label: "Effectif", valeur: String(ouv + enc), unite: "personnes", note: A ? `${ouv} ouvriers, ${enc} encadrement` : "comptes actifs dans l'outil" });
      if (!A && argent && items.length < 6) { const tr = enMillions(tot.treso); items.push({ label: `Trésorerie des ${v.projets.toLowerCase()}`, valeur: tr.v, unite: tr.u, ton: tot.treso < 0 ? "perte" : "neutre", note: "encaissé moins dépensé" }); }
      diapos.push({
        id: "chiffres", mise: "standard", surTitre: "Chiffres clés", titre: A ? "L'exploitation en chiffres" : "L'entreprise en chiffres",
        chapo: P.length ? `${P.length} ${(P.length > 1 ? v.projets : v.Projet).toLowerCase()} en cours : ${listeP}.` : `${aucun} ${v.projet} en cours sélectionné${A ? "e" : ""}.`,
        blocs: [{ t: "chiffres", items: items.slice(0, 6) }],
        notes: [`Voici l'essentiel en quelques chiffres.`, A && tot.prod ? `Nous attendons ${tonnes(tot.prod)} sur les ${v.projets.toLowerCase()} en cours${tot.recolte ? `, dont ${tonnes(tot.recolte)} déjà récoltées` : ""}.` : "", ca ? `Le chiffre d'affaires attendu est de ${m(tot.ca)}.` : "", marge ? `À ce rythme, la marge à terminaison serait de ${m(tot.marge, true)}.` : ""].filter(Boolean).join(" "),
      });
    }

    // ── Exploitation / chantiers
    if (x === "exploitation") {
      const fo = A ? d.agri?.foncier : undefined;
      if (A && fo?.parcelles.length) {
        const cult = fo.parcelles.filter((p) => p.statut === "cultivee");
        const lignes = cult.slice(0, 8).map((p) => { const c = cultureEnCours(d, p.id); return [{ v: p.nom }, { v: ha(surfaceHa(p.polygone)) }, { v: c ? (c.u.culture && !c.p.nom.toLowerCase().startsWith(c.u.culture.toLowerCase()) ? `${c.u.culture} · ${court(c.p.nom, 30)}` : court(c.p.nom, 40)) : p.note ? court(p.note, 40) : "—" }, p.sol ? { v: p.sol } : { v: "à compléter", ton: "alerte" as Ton }, p.irrigation ? { v: p.irrigation } : { v: "à compléter", ton: "alerte" as Ton }]; });
        const sf = syntheseFoncier(fo.parcelles);
        const rep = [
          { label: "Cultivée", valeur: sf.cultivee, couleur: "#1f6b45" }, { label: "Jachère", valeur: sf.jachere, couleur: "#f2a516" },
          { label: "Non exploitée", valeur: sf.non_exploitee, couleur: "#9fbfa8" }, { label: "Bâtiments et pistes", valeur: sf.infrastructure, couleur: "#d8cfbd" },
        ].filter((y) => y.valeur > 0).map((y) => ({ ...y, affiche: `${ha(y.valeur)} · ${pc((y.valeur / sf.total) * 100)}` }));
        diapos.push({
          id: "exploitation", mise: "standard", surTitre: `L'exploitation · ${fo.nom}`, titre: `${cult.length} parcelles en culture sur ${ha(sf.total)}`,
          blocs: [{ t: "tableau", colonnes: ["Parcelle", "Surface", "Culture en cours", "Sol", "Eau"], largeurs: [17, 10, 37, 20, 16], droite: [1], lignes, note: cult.length > 8 ? `et ${cult.length - 8} autres parcelles cultivées` : undefined }, { t: "repartition", titre: "Occupation des terres", items: rep }],
          notes: `L'exploitation couvre ${ha(sf.total)}, dont ${ha(sf.cultivee)} cultivés et ${ha(sf.jachere)} en jachère. Chaque parcelle est tracée sur la carte de l'outil, avec sa culture en cours. ${lignes.some((l) => l.some((c) => c.v === "à compléter")) ? "Les cases « à compléter » sont des informations que nous n'avons pas encore saisies." : ""}`.trim(),
        });
      } else {
        const lignes = P.slice(0, 8).map((p) => A
          ? [{ v: p.nom }, { v: p.unites.map((u) => u.nom).join(", ") }, { v: ha(p.unites.reduce((h, u) => h + u.quantite, 0)) }, { v: p.client }, { v: dateFr(p.finPrevue) }]
          : [{ v: p.nom }, { v: p.lieu }, { v: p.client }, { v: String(p.unites.length) }, { v: ca ? mv(k(p).chiffreAffaires) : "—" }, { v: dateFr(p.finPrevue) }]);
        diapos.push({
          id: "exploitation", mise: "standard", surTitre: A ? "L'exploitation" : "Les chantiers", titre: A ? `${P.length} campagnes en cours` : `${P.length} chantier${P.length > 1 ? "s" : ""} en cours`,
          blocs: [A ? { t: "tableau", colonnes: ["Campagne", "Parcelles", "Surface", "Acheteur", "Fin prévue"], largeurs: [28, 26, 12, 20, 14], droite: [2], lignes } : { t: "tableau", colonnes: ["Chantier", "Lieu", "Client", "Lots", `Marché (${U})`, "Fin prévue"], largeurs: [26, 16, 22, 8, 14, 14], droite: [3, 4], lignes }],
          notes: `Voici les ${v.projets.toLowerCase()} en cours, avec leur ${A ? "acheteur" : "client"} et leur date de fin prévue.`,
        });
      }
    }

    // ── Avancement
    if (x === "avancement" && P.length) {
      if (A) {
        const etapes = stadesDe(d).map((e) => e.stade);
        const marques: { etape: number; label: string }[] = [];
        const cartes = P.slice(0, 4).map((p) => {
          const st = p.unites.map((u) => dernierStade(d, p.id, u.id)).filter(Boolean) as string[];
          const dernier = st.sort((a2, b2) => etapes.indexOf(b2) - etapes.indexOf(a2))[0];
          const ix = dernier ? etapes.findIndex((e) => e === dernier) : 0;
          if (!marques.some((q) => q.etape === ix && q.label === (p.unites[0]?.culture ?? p.nom))) marques.push({ etape: ix, label: p.unites[0]?.culture ?? court(p.nom, 16) });
          const date = d.avancements.filter((a2) => a2.projetId === p.id && a2.statut === "validee").map((a2) => a2.date).sort().pop();
          return { titre: p.nom, valeur: pc(k(p).avancement), texte: dernier ? `${dernier}${date ? `, constaté le ${dateFr(date)}` : ""}` : "Aucun stade constaté", detail: `${p.unites.map((u) => u.nom).join(", ")}${k(p).recolteKg ? ` · ${tonnes(k(p).recolteKg)} récoltées` : ""}` };
        });
        diapos.push({
          id: "avancement", mise: "standard", surTitre: "Itinéraire technique", titre: "Où en est chaque culture",
          chapo: "Chaque parcelle suit les mêmes étapes, de la préparation du sol à la récolte. Un stade n'est compté qu'après sa validation.",
          blocs: [{ t: "etapes", etapes, marques }, { t: "cartes", items: cartes }],
          notes: cartes.map((c) => `${c.titre} : ${c.texte.toLowerCase()}.`).join(" "),
        });
      } else {
        const lignes = P.slice(0, 8).map((p) => { const q = k(p); return [{ v: p.nom }, { v: pc(q.avancement) }, ...(argent ? [{ v: pc(q.consommationPct) }, { v: q.ipc === null ? "—" : nb(q.ipc, 2), ton: (q.ipc !== null && q.ipc < d.entreprise.seuilIpcRouge ? "perte" : "neutre") as Ton }] : []), { v: q.retardJours > 0 ? `${q.retardJours} j de retard` : "dans les délais", ton: (q.retardJours > 0 ? "perte" : "gain") as Ton }]; });
        diapos.push({
          id: "avancement", mise: "standard", surTitre: "Avancement des travaux", titre: "Où en est chaque chantier",
          chapo: argent ? "L'avancement est comparé au budget consommé : un IPC sous 1 veut dire que chaque franc dépensé produit moins de travaux que prévu." : "Avancement validé sur le terrain, lot par lot.",
          blocs: [{ t: "tableau", colonnes: argent ? ["Chantier", "Avancement", "Budget consommé", "IPC", "Délais"] : ["Chantier", "Avancement", "Délais"], largeurs: argent ? [34, 15, 18, 10, 23] : [50, 20, 30], droite: argent ? [1, 2, 3] : [1], lignes }],
          notes: P.map((p) => `${p.nom} : ${pc(k(p).avancement)} réalisés${argent ? ` pour ${pc(k(p).consommationPct)} du budget consommé` : ""}.`).join(" "),
        });
      }
    }

    // ── Calendrier
    if (x === "calendrier" && P.length) {
      const L = P.slice(0, 7).map((p) => ({ label: court(p.nom, 30), sous: `${dateFr(p.debutPrevu)} → ${dateFr(p.finPrevue)}${k(p).retardJours > 0 ? ` · ${k(p).retardJours} j de retard` : ""}`, debut: p.debutPrevu, fin: p.finPrevue, termine: false, ton: (k(p).retardJours > 0 ? "perte" : "neutre") as Ton }));
      const debut = L.map((l) => l.debut).sort()[0].slice(0, 7) + "-01";
      const finMax = L.map((l) => l.fin).sort().pop()!;
      const fx = new Date(finMax.slice(0, 7) + "-01T12:00"); fx.setMonth(fx.getMonth() + 1);
      const retards = P.filter((p) => k(p).retardJours > 0);
      diapos.push({
        id: "calendrier", mise: "standard", surTitre: "Calendrier", titre: `Le calendrier des ${v.projets.toLowerCase()}`,
        chapo: retards.length ? `${retards.length} ${retards.length > 1 ? v.projets.toLowerCase() : v.projet} en retard sur ${retards.length > 1 ? "leur" : "son"} calendrier.` : `${aucun} ${v.projet} en retard sur son calendrier à ce jour.`,
        blocs: [{ t: "frise", debut, fin: fx.toISOString().slice(0, 10), aujourdhui: auj, lignes: L }],
        notes: `Le trait vertical marque aujourd'hui, le ${dateFr(auj)}. ${P.map((p) => `${p.nom} se termine le ${dateFr(p.finPrevue)}.`).join(" ")}`,
      });
    }

    // ── Résultats des terminés
    if (x === "resultats" && T.length) {
      if (A) {
        const ec = ecarts(d, T).slice(0, 6);
        const barres = ec.map((e) => ({ label: court(`${e.l.u.culture ?? ""} · ${e.l.u.nom}`, 24), sous: court(e.l.p.nom.replace(/^[^–-]*[–-]\s*/, ""), 22), valeur: e.prevueKg ? (e.reelleKg / e.prevueKg) * 100 : 0, affiche: pc(e.prevueKg ? (e.reelleKg / e.prevueKg) * 100 : 0), ton: (e.reelleKg >= e.prevueKg ? "gain" : "perte") as Ton }));
        const cartes = T.slice(0, 3).map((p) => { const q = k(p); return marge
          ? { titre: p.nom, valeur: m(q.margeTerminaison, true), ton: (q.margeTerminaison < 0 ? "perte" : "gain") as Ton, texte: `Marge de ${pc(q.margePct)} du chiffre d'affaires.`, detail: q.ecartPct <= 0 ? `Dépenses ${pc(-q.ecartPct)} sous le budget.` : `Dépenses ${pc(q.ecartPct)} au-dessus du budget.` }
          : { titre: p.nom, valeur: tonnes(q.recolteKg - q.perteKg), texte: `Récoltés nets, pour ${tonnes(q.productionPrevueKg)} prévus.`, detail: q.tauxPerte !== null ? `Pertes : ${pc(q.tauxPerte, 1)}.` : undefined }; });
        const moy = ec.length ? ec.reduce((t, e) => t + (e.prevueKg ? e.reelleKg / e.prevueKg : 0), 0) / ec.length * 100 : 0;
        diapos.push({
          id: "resultats", mise: "standard", surTitre: "Résultats", titre: "Les dernières campagnes",
          chapo: barres.length ? `Rendement net obtenu, en pourcentage de l'objectif : ${pc(moy)} en moyenne sur ${barres.length} parcelles.` : undefined,
          colonnes: !!barres.length,
          blocs: [...(barres.length ? [{ t: "barres", titre: "Rendement net, en % de l'objectif (pointillés : objectif)", ref: { valeur: 100, label: "Objectif" }, items: barres } as Bloc] : []), { t: "cartes", colonnes: 1, items: cartes }],
          notes: `${T.map((p) => p.nom).join(", ")}. ${barres.length ? `Le rendement net atteint ${pc(Math.min(...barres.map((b) => b.valeur)))} à ${pc(Math.max(...barres.map((b) => b.valeur)))} de l'objectif selon les parcelles.` : ""} ${marge ? cartes.map((c) => `${c.titre} : ${c.valeur}.`).join(" ") : ""}`.trim(),
        });
      } else {
        const lignes = T.slice(0, 8).map((p) => { const q = k(p); return [{ v: p.nom }, ...(argent ? [{ v: mv(q.chiffreAffaires) }, { v: mv(q.coutTerminaison) }] : []), ...(marge ? [{ v: `${mv(q.margeTerminaison, true)} (${pc(q.margePct)})`, ton: (q.margeTerminaison < 0 ? "perte" : "gain") as Ton }] : []), { v: q.ecartPct <= 0 ? `${pc(-q.ecartPct, 1)} sous le budget` : `${pc(q.ecartPct, 1)} au-dessus`, ton: (q.ecartPct > 0 ? "perte" : "gain") as Ton }]; });
        diapos.push({
          id: "resultats", mise: "standard", surTitre: "Résultats", titre: "Les derniers chantiers terminés",
          blocs: [{ t: "tableau", colonnes: ["Chantier", ...(argent ? [`Marché (${U})`, `Coût final (${U})`] : []), ...(marge ? [`Marge (${U})`] : []), "Écart au budget"], droite: argent ? [1, 2, 3] : [], lignes }],
          notes: T.map((p) => `${p.nom} : ${k(p).ecartPct <= 0 ? "terminé sous le budget" : "terminé au-dessus du budget"}.`).join(" "),
        });
      }
    }

    // ── Coûts
    if (x === "couts" && marge && P.length) {
      if (A && peut.analytique(r)) {
        const la = analyse(d, P).filter((l) => l.coutCompletKg !== null && l.prixKg > 0);
        const tri = [...la].sort((a2, b2) => (a2.prixKg - (a2.coutCompletKg ?? 0)) / a2.prixKg - (b2.prixKg - (b2.coutCompletKg ?? 0)) / b2.prixKg);
        const choix = tri.length > 4 ? [...tri.slice(0, 3), tri[tri.length - 1]] : tri;
        const cartes = choix.map((l) => { const e = l.prixKg - (l.coutCompletKg ?? 0); return { titre: court(`${l.u.culture ?? ""} · ${l.u.nom}`, 30), valeur: `${nb(l.coutCompletKg ?? 0)} F/kg`, texte: `Coût complet du kilo, pour un prix de vente de ${nb(l.prixKg)} F/kg.`, detail: e >= 0 ? `Gain de ${nb(e)} F par kilo` : `Perte de ${nb(-e)} F par kilo`, ton: (e >= 0 ? "gain" : "perte") as Ton }; });
        const nette = la.reduce((t, l) => t + l.margeNette, 0);
        // une cause par campagne d'abord, en préférant les causes (intrants, pertes, dépassement) aux conséquences (perte à terminaison, seuil)
        const rang = (t: string) => (/post-récolte|intrant|dépass|budg[eé]t|ipc|%/i.test(t) && !/perte à terminaison|seuil/i.test(t) ? 0 : 1);
        const cand = alertes(d).filter((a2) => a2.gravite === "rouge" && P.some((p) => p.id === a2.projetId) && /perte|budg[eé]t|intrant|rentabilit|dépass|ipc/i.test(a2.titre)).sort((a2, b2) => rang(a2.titre) - rang(b2.titre));
        const causes: Alerte[] = [];
        for (const a2 of cand) if (!causes.some((c) => c.projetId === a2.projetId)) causes.push(a2);
        for (const a2 of cand) if (causes.length < 3 && !causes.includes(a2)) causes.push(a2);
        causes.splice(3);
        diapos.push({
          id: "couts", mise: "standard", surTitre: "Coûts", titre: "Ce que coûte un kilo",
          chapo: `Coût complet, frais de structure compris. Marge sur coûts directs : ${m(tot.marge, true)} ; après frais de structure : ${m(nette, true)}.`,
          blocs: [{ t: "cartes", items: cartes }, ...(causes.length ? [{ t: "texte", lignes: causes.map((c) => `${nomDe(c.projetId)} : ${minus(c.titre)}`) } as Bloc] : [])],
          notes: `Ici, chaque kilo porte sa part des frais d'encadrement, d'amortissement et des frais généraux. ${cartes.map((c) => `${c.titre} : ${c.valeur}, ${minus(c.detail)}.`).join(" ")} ${causes.length ? `Les causes principales : ${causes.map((c) => c.titre.toLowerCase()).join(" ; ")}.` : ""}`.trim(),
        });
      } else {
        const lignes = P.slice(0, 8).map((p) => { const q = k(p); return [{ v: p.nom }, { v: mv(q.budget) }, { v: mv(q.coutTerminaison) }, { v: `${q.ecartPct > 0 ? "+" : ""}${pc(q.ecartPct, 1)}`, ton: (q.ecartPct > 0 ? "perte" : "gain") as Ton }, { v: q.ipc === null ? "—" : nb(q.ipc, 2) }, { v: mv(q.margeTerminaison, true), ton: (q.margeTerminaison < 0 ? "perte" : "gain") as Ton }]; });
        diapos.push({
          id: "couts", mise: "standard", surTitre: "Coûts", titre: "Coût à terminaison et marge",
          chapo: `Budget total ${m(tot.budget)} ; coût à terminaison prévu ${m(tot.cat)} ; marge à terminaison ${m(tot.marge, true)}.`,
          blocs: [{ t: "tableau", colonnes: [v.Projet, `Budget (${U})`, `Coût à terminaison (${U})`, "Écart", "IPC", `Marge (${U})`], largeurs: [26, 15, 21, 11, 9, 18], droite: [1, 2, 3, 4, 5], lignes }],
          notes: `Le coût à terminaison projette les dépenses au rythme actuel jusqu'à la fin. ${P.filter((p) => k(p).ecartPct > 0).map((p) => `${p.nom} dépasserait son budget de ${pc(k(p).ecartPct)}.`).join(" ")}`.trim(),
        });
      }
    }

    // ── Trésorerie
    if (x === "tresorerie") {
      if (A) {
        const pl = planTresorerie(d, auj, 6);
        const enc = pl.enc.reduce((t, l) => t + l.valeurs.reduce((a2, b2) => a2 + b2, 0), 0);
        const dec = pl.dec.reduce((t, l) => t + l.valeurs.reduce((a2, b2) => a2 + b2, 0), 0);
        const barres = pl.mois.map((mo, i) => ({ label: new Date(mo + "-15T12:00").toLocaleDateString("fr-FR", { month: "short" }), sous: mo.slice(0, 4), valeur: pl.soldes[i], affiche: m(pl.soldes[i]), ton: (pl.soldes[i] < 0 ? "perte" : "neutre") as Ton }));
        diapos.push({
          id: "tresorerie", mise: "standard", surTitre: "Trésorerie", titre: "La trésorerie des six prochains mois",
          chapo: pl.debut === null ? "Le solde de caisse et de banque du jour n'est pas encore saisi : les soldes partent de zéro." : `Solde de départ ${m(pl.debut)}, à partir de la caisse et de la banque du jour.`, colonnes: true,
          blocs: [{ t: "barres", titre: "Solde prévu en fin de mois", ref: { valeur: 0, label: "0" }, items: barres }, { t: "cartes", colonnes: 1, items: [
            { titre: "Point bas", valeur: m(pl.pointBas.solde), texte: `en ${moisFr(pl.pointBas.mois)}`, ton: pl.pointBas.solde < 0 ? "perte" : "neutre" },
            { titre: "Besoin de financement", valeur: pl.besoin > 0 ? m(pl.besoin) : "Aucun", texte: pl.besoin > 0 ? "pour ne jamais passer sous zéro" : "le solde reste positif chaque mois", ton: pl.besoin > 0 ? "perte" : "gain" },
            { titre: "Entrées et sorties prévues", valeur: `${enMillions(enc).v} M / ${enMillions(dec).v} M`, texte: `en ${devise()} : ventes et récoltes attendues, contre paie, fournisseurs et budgets restants` },
          ] }],
          notes: `${pl.debut === null ? "Le solde du jour n'étant pas saisi, le plan part de zéro." : `Le plan part du solde réel du jour, ${m(pl.debut)}.`} Le point bas est attendu en ${moisFr(pl.pointBas.mois)}, à ${m(pl.pointBas.solde)}. ${pl.besoin > 0 ? `Il faudrait ${m(pl.besoin)} pour ne jamais passer sous zéro.` : "Le solde reste positif chaque mois, sans besoin de financement pour finir les campagnes en cours."}`,
        });
      } else {
        const lignes = P.slice(0, 8).map((p) => { const q = k(p); return [{ v: p.nom }, { v: mv(q.facture) }, { v: mv(q.encaisse) }, { v: mv(q.reel) }, { v: mv(q.tresorerie), ton: (q.tresorerie < 0 ? "perte" : "gain") as Ton }, { v: mv(q.creances) }]; });
        diapos.push({
          id: "tresorerie", mise: "standard", surTitre: "Trésorerie", titre: "L'argent des chantiers",
          chapo: `Trésorerie des chantiers : ${m(tot.treso, true)} ; créances à encaisser : ${m(tot.creances)}.`,
          blocs: [{ t: "tableau", colonnes: ["Chantier", "Facturé", "Encaissé", "Dépensé", "Trésorerie", "Créances"], largeurs: [30, 14, 14, 14, 14, 14], note: `Montants en ${U}`, droite: [1, 2, 3, 4, 5], lignes }],
          notes: `La trésorerie d'un chantier, c'est ce qu'il a encaissé moins ce qu'il a dépensé. ${tot.creances ? `${m(tot.creances)} restent à encaisser auprès des clients.` : ""}`.trim(),
        });
      }
    }

    // ── Contrôles
    if (x === "controles") {
      const ids = new Set(P.concat(T).map((p) => p.id));
      const dep = d.depenses.filter((y) => ids.has(y.projetId));
      const items: Extract<Bloc, { t: "cartes" }>["items"] = [];
      if (dep.length) items.push({ titre: "Chaque dépense a sa preuve", valeur: `${dep.filter((y) => y.photo).length} / ${dep.length}`, texte: "dépenses avec la photo du justificatif" });
      if (dep.length) items.push({ titre: "Validation séparée", valeur: String(dep.filter((y) => y.statut === "validee").length), texte: `dépenses validées par une autre personne que leur auteur ; ${dep.filter((y) => y.statut === "en_attente").length} en attente`, detail: argent ? `Au-delà de ${f(d.entreprise.seuilDoubleValidation)}, la direction valide.` : undefined });
      if (A && d.agri) {
        const pts = d.agri.pointages; const hors = pts.filter((y) => y.horsParcelle).length;
        if (pts.length) items.push({ titre: "Pointage sur la parcelle", valeur: String(pts.length), texte: "pointages, position du téléphone vérifiée", detail: hors ? `${hors} pointage${hors > 1 ? "s" : ""} hors parcelle signalé${hors > 1 ? "s" : ""}` : "aucun pointage hors parcelle", ton: hors ? "alerte" : "gain" });
        const so = sortiesIntrants(d); const nj = so.filter((y) => ecartIntrant(y) > 0).length;
        if (so.length) items.push({ titre: "Intrants suivis jusqu'au champ", valeur: String(so.length), texte: "sorties du magasin confirmées sur la parcelle", detail: nj ? `${nj} sortie${nj > 1 ? "s" : ""} non justifiée${nj > 1 ? "s" : ""} détectée${nj > 1 ? "s" : ""}` : "aucun écart", ton: nj ? "alerte" : "gain" });
        const av = d.agri.avances ?? [];
        if (av.length) items.push({ titre: "Avances retenues sur la paie", valeur: String(av.length), texte: "avances aux ouvriers, tracées", detail: argent ? `${f(av.reduce((t, y) => t + resteAvance(y), 0))} restant à retenir` : undefined });
      } else if ((d.achats ?? []).length) items.push({ titre: "Achats en sept étapes", valeur: String((d.achats ?? []).length), texte: "demandes d'achat suivies de la demande au paiement, tâches séparées" });
      if (d.journal.length >= 20) items.push({ titre: "Journal scellé", valeur: String(d.journal.length), texte: "opérations enregistrées, aucune ne peut être effacée ni modifiée" });
      diapos.push({
        id: "controles", mise: "sombre", surTitre: "Contrôles", titre: "Comment l'argent est tenu",
        chapo: "Chaque chiffre de cette présentation vient d'une saisie justifiée, validée et conservée.",
        blocs: [{ t: "cartes", colonnes: 3, items: items.slice(0, 6) }],
        notes: `Ce qui rend ces chiffres fiables : ${items.slice(0, 6).map((c) => `${c.titre.toLowerCase()} (${c.valeur} ${c.texte})`).join(" ; ")}.`,
      });
    }

    // ── Risques
    if (x === "risques") {
      let al = alertes(d).filter((a2) => !a2.projetId || P.some((p) => p.id === a2.projetId));
      if (!marge) al = al.filter((a2) => !finance.test(a2.titre));
      const tri = [...al.filter((a2) => a2.gravite === "rouge"), ...al.filter((a2) => a2.gravite === "orange")];
      const vus = new Set<string>(); const choix: Alerte[] = [];
      for (const a2 of tri) { const cle = a2.titre.split(/[:·]/)[0].trim(); if (vus.has(cle)) continue; vus.add(cle); choix.push(a2); if (choix.length === 4) break; }
      diapos.push({
        id: "risques", mise: "standard", surTitre: "Risques", titre: "Les risques du moment et nos réponses",
        chapo: al.length ? `${al.filter((a2) => a2.gravite === "rouge").length} alertes rouges et ${al.filter((a2) => a2.gravite === "orange").length} orange à ce jour ; voici les plus importantes.` : "Aucune alerte en cours.",
        blocs: choix.length ? [{ t: "cartes", colonnes: 2, items: choix.map((a2) => ({ titre: court(a2.titre, 70), texte: a2.projetId ? `${nomDe(a2.projetId)} : ${minus(a2.detail)}` : a2.detail, detail: `Réponse : ${minus(a2.decision)}`, ton: (a2.gravite === "rouge" ? "perte" : "alerte") as Ton })) }] : [{ t: "texte", lignes: ["Aucune alerte n'est ouverte sur le périmètre présenté."] }],
        notes: choix.map((a2) => `${a2.titre}. ${a2.decision}`).join(" "),
      });
    }

    // ── Suite selon le public
    if (x === "suite") {
      const sa = o.saisie;
      if (o.public === "banque") {
        const cartes: Extract<Bloc, { t: "cartes" }>["items"] = [];
        if (A && peut.tresorerie(r)) { const pl = planTresorerie(d, auj, 6); cartes.push({ titre: "Notre trésorerie", valeur: pl.besoin > 0 ? `Besoin : ${m(pl.besoin)}` : "Positive 6 mois", texte: `Point bas de ${m(pl.pointBas.solde)} en ${moisFr(pl.pointBas.mois)}.`, ton: pl.besoin > 0 ? "perte" : "gain" }); }
        if (ca) cartes.push({ titre: "Ce qui doit rentrer", valeur: m(tot.ca), texte: `de chiffre d'affaires attendu sur les ${v.projets.toLowerCase()} en cours, dont ${m(tot.creances)} déjà facturés à encaisser.` });
        cartes.push({ titre: "Ce que la banque reçoit", texte: "Un accès en lecture seule à l'outil de gestion, pour suivre l'utilisation des fonds et l'avancement au jour le jour." });
        diapos.push({
          id: "demande", mise: "standard", surTitre: "La demande", titre: "Ce que nous demandons", colonnes: true,
          blocs: [{ t: "acompleter", titre: "Notre demande", champs: [{ label: "Montant", valeur: sa.montant }, { label: "Durée", valeur: sa.duree }, { label: "Usage des fonds", valeur: sa.usage }] }, { t: "cartes", colonnes: 1, items: cartes }],
          notes: `${sa.montant ? `Nous demandons ${sa.montant}${sa.duree ? ` sur ${sa.duree}` : ""}${sa.usage ? `, pour ${minus(sa.usage)}` : ""}.` : "Le montant de la demande reste à préciser."} ${cartes.map((c) => `${c.titre} : ${c.valeur ? minus(c.valeur) + ". " : ""}${c.texte}`).join(" ")}`.trim(),
        });
      }
      if (o.public === "direction") {
        const rouges = alertes(d).filter((a2) => a2.gravite === "rouge" && (!a2.projetId || P.some((p) => p.id === a2.projetId)) && (marge || !finance.test(a2.titre))).slice(0, 3);
        diapos.push({
          id: "decisions", mise: "standard", surTitre: "Décisions", titre: "Les décisions à prendre",
          chapo: sa.decisions?.trim() || (rouges.length ? "Proposées par l'outil à partir des alertes rouges." : "Aucune alerte rouge n'appelle de décision."),
          blocs: rouges.length ? [{ t: "cartes", colonnes: rouges.length, items: rouges.map((a2, i) => ({ titre: `${i + 1}. ${court(a2.titre, 60)}`, texte: a2.decision, detail: a2.projetId ? `${nomDe(a2.projetId)} : ${minus(a2.detail)}` : a2.detail, ton: "perte" as Ton })) }] : [{ t: "texte", lignes: ["Rien d'urgent à arbitrer sur le périmètre présenté."] }],
          notes: rouges.map((a2, i) => `Décision ${i + 1} : ${a2.decision}`).join(" "),
        });
      }
      if (o.public === "banque" || o.public === "direction") {
        diapos.push({
          id: "plan", mise: "standard", surTitre: "Le plan", titre: "Le plan à 1 an et à 3 ans", colonnes: true,
          blocs: [{ t: "acompleter", titre: "Dans un an", champs: [{ label: "Objectifs", valeur: sa.objectif1 }] }, { t: "acompleter", titre: "Dans trois ans", champs: [{ label: "Objectifs", valeur: sa.objectif3 }] }],
          notes: `${sa.objectif1 ? `Dans un an : ${sa.objectif1}.` : ""} ${sa.objectif3 ? `Dans trois ans : ${sa.objectif3}.` : ""}`.trim() || "Les objectifs à un an et à trois ans restent à préciser par la direction.",
        });
      }
      if (o.public === "acheteur") {
        const lignes = P.slice(0, 8).map((p) => { const q = k(p); return A
          ? [{ v: p.unites[0]?.culture ?? p.nom }, { v: court(p.nom, 34) }, { v: tonnes(q.productionEstimeeKg) }, { v: q.recolteKg ? tonnes(q.recolteKg - q.perteKg) : "—" }, { v: dateFr(p.finPrevue) }]
          : [{ v: p.nom }, { v: pc(q.avancement) }, { v: dateFr(p.finPrevue) }]; });
        diapos.push({
          id: "livrer", mise: "standard", surTitre: "Pour vous", titre: A ? "Ce que nous pouvons livrer" : "Ce que nous vous livrerons",
          chapo: A ? `${tonnes(tot.prod)} attendues sur les campagnes en cours, pesées à la récolte et livrées avec un bon de livraison signé à la réception.` : "Chaque lot est réceptionné avec vous ; l'avancement validé est visible dans l'outil.",
          blocs: [{ t: "tableau", colonnes: A ? ["Culture", "Campagne", "Attendu", "Déjà récolté", "Fin de campagne"] : ["Chantier", "Avancement", "Livraison prévue"], largeurs: A ? [16, 34, 14, 16, 20] : [50, 20, 30], droite: A ? [2, 3] : [1], lignes }],
          notes: A ? P.map((p) => `${p.nom} : ${tonnes(k(p).productionEstimeeKg)} attendues d'ici le ${dateFr(p.finPrevue)}.`).join(" ") : P.map((p) => `${p.nom} : livraison prévue le ${dateFr(p.finPrevue)}.`).join(" "),
        });
      }
      if (o.public === "equipe") {
        const al = alertes(d).filter((a2) => (!a2.projetId || P.some((p) => p.id === a2.projetId)) && (marge || !finance.test(a2.titre)));
        const vus = new Set<string>(); const pr: Alerte[] = [];
        for (const a2 of [...al.filter((y) => y.gravite === "rouge"), ...al.filter((y) => y.gravite === "orange")]) { const c = a2.titre.split(/[:·]/)[0].trim(); if (vus.has(c)) continue; vus.add(c); pr.push(a2); if (pr.length === 6) break; }
        diapos.push({
          id: "priorites", mise: "standard", surTitre: "Priorités", titre: "Nos priorités",
          chapo: sa.objectif1?.trim() || "Les actions qui ne peuvent pas attendre, tirées des alertes du jour.",
          blocs: pr.length ? [{ t: "cartes", colonnes: pr.length > 4 ? 3 : 2, items: pr.map((a2, i) => ({ titre: `${i + 1}. ${court(a2.decision, 90)}`, texte: court(a2.titre, 80), ton: (a2.gravite === "rouge" ? "perte" : "alerte") as Ton })) }] : [{ t: "texte", lignes: ["Aucune alerte ouverte : on continue comme prévu."] }],
          notes: pr.map((a2, i) => `Priorité ${i + 1} : ${a2.decision}`).join(" "),
        });
      }
    }
  }

  diapos.push({
    id: "fin", mise: "fin", surTitre: d.entreprise.nom, titre: "Merci. Vos questions ?",
    chapo: `${moi.nom} · ${moi.fonction}`,
    blocs: [{ t: "texte", lignes: [`Chiffres arrêtés au ${dateFr(auj)} dans Project Performance Manager.`] }],
    notes: "Je vous remercie. Je reste à votre disposition pour vos questions, et je peux ouvrir l'outil pour vous montrer le détail d'un chiffre.",
  });

  return { titre: titrePres, entreprise: d.entreprise.nom, ville: d.entreprise.ville, secteur: s, date: dateFr(auj), presentateur: moi.nom, fonction: moi.fonction || nomRole(r, s), logo: d.entreprise.style?.logo, couleur: d.entreprise.style?.couleur, diapos };
}

/** Nombre de kilos lisible (réexport pour les vues) */
export const kgLisible = kg;
