// Filière agricole de l'exploitation : choisie ou saisie à la création du compte, elle prépare les unités,
// les étapes de culture, les travaux de terrain et les indicateurs mis en avant. Tout reste modifiable
// dans Paramètres : une filière saisie librement a exactement la même souplesse qu'une filière de la liste.
import type { Donnees, Projet, Role } from "./types";
import { indicateurs, avancementUnite } from "./calc";
import { analyse } from "./analytique";
import { pertesTransport } from "./ventes";
import { peut } from "./perm";

/** Étapes de culture d'origine (cultures vivrières) : les pourcentages des avancements déjà déclarés en dépendent */
export const STADES_AGRI = [
  { stade: "Préparation du sol", pct: 10 },
  { stade: "Semis / plantation", pct: 25 },
  { stade: "Levée", pct: 35 },
  { stade: "Entretien / sarclage", pct: 50 },
  { stade: "Traitement", pct: 65 },
  { stade: "Floraison / fructification", pct: 75 },
  { stade: "Récolte en cours", pct: 90 },
  { stade: "Récolte terminée", pct: 100 },
];

export type ModeleFiliere = "palmeraie" | "cacao_cafe" | "plantain_fruits" | "vivrier" | "maraichage" | "hevea" | "mixte" | "autre";
export type IdIndicateur = "rendement" | "cout_kg" | "cout_mo_tonne" | "pertes" | "intrants_ha" | "cout_ha" | "marge_cycle" | "heures" | "ecart_livraison";
export interface Stade { stade: string; pct: number; recolte?: boolean }
export interface Filiere {
  categorie: string; // libellé choisi dans la liste ou saisi par l'exploitant (« Poivre de Penja »)
  modele: ModeleFiliere; // modèle dont viennent les listes de départ
  unites: string[];
  stades: Stade[];
  travaux: string[];
  indicateurs: IdIndicateur[];
}

interface Modele { nom: string; exemples: string; unites: string[]; stades: [string, boolean?][]; travaux: string[]; indicateurs: IdIndicateur[]; parTonne?: boolean; motsCles: RegExp }
export const MODELES: Record<ModeleFiliere, Modele> = {
  palmeraie: {
    nom: "Palmeraie / Huile de palme", exemples: "palmier à huile, régimes, graines", parTonne: true,
    unites: ["ha", "régimes", "tonnes", "kg", "sacs"],
    stades: [["Ouverture et entretien des layons"], ["Nettoyage des ronds"], ["Rabattage / élagage"], ["Fertilisation"], ["Coupe des régimes", true], ["Ramassage des graines", true], ["Évacuation et livraison", true]],
    travaux: ["Ouverture des layons", "Entretien des layons", "Nettoyage des ronds", "Rabattage / élagage", "Fertilisation", "Coupe des régimes", "Ramassage des graines", "Évacuation des régimes"],
    indicateurs: ["rendement", "cout_mo_tonne", "cout_kg", "ecart_livraison"], motsCles: /palm|huile|régime|graine de palme/i,
  },
  cacao_cafe: {
    nom: "Cacaoculture / Caféiculture", exemples: "cacao, café, cabosses, fèves",
    unites: ["ha", "cabosses", "sacs", "kg"],
    stades: [["Défrichage"], ["Taille"], ["Traitement phytosanitaire"], ["Récolte des cabosses", true], ["Écabossage", true], ["Fermentation"], ["Séchage et ensachage", true]],
    travaux: ["Défrichage", "Taille", "Traitement phytosanitaire", "Récolte des cabosses", "Écabossage", "Fermentation", "Séchage", "Ensachage"],
    indicateurs: ["cout_kg", "intrants_ha", "rendement", "pertes"], motsCles: /cacao|caf[ée]|cabosse|f[eè]ve/i,
  },
  plantain_fruits: {
    nom: "Banane plantain / Cultures fruitières", exemples: "plantain, banane, ananas, papaye, agrumes",
    unites: ["ha", "régimes", "kg", "cageots", "sacs"],
    stades: [["Préparation du sol"], ["Plantation des rejets"], ["Entretien / sarclage"], ["Œilletonnage"], ["Fertilisation"], ["Floraison / fructification"], ["Récolte", true]],
    travaux: ["Trouaison", "Plantation des rejets", "Sarclage", "Œilletonnage", "Effeuillage", "Tuteurage", "Fertilisation", "Récolte des régimes"],
    indicateurs: ["rendement", "cout_kg", "pertes", "intrants_ha"], motsCles: /plantain|banan|ananas|papaye|fruit|agrume|orange|mangue|avocat|verger|arboricul/i,
  },
  vivrier: {
    nom: "Cultures vivrières & céréales", exemples: "maïs, manioc, riz, arachide, haricot, igname",
    unites: ["ha", "kg", "sacs", "tonnes"],
    stades: STADES_AGRI.map((s) => [s.stade, s.stade.startsWith("Récolte")]),
    travaux: ["Défrichage", "Labour", "Semis / bouturage", "Sarclage", "Fertilisation", "Traitement", "Récolte", "Égrenage / séchage", "Ensachage"],
    indicateurs: ["rendement", "cout_kg", "pertes", "marge_cycle"], motsCles: /ma[ïi]s|manioc|riz|arachide|haricot|igname|sorgho|mil|soja|c[ée]r[ée]ale|vivri|macabo|patate|pomme de terre|bl[ée]|orge/i,
  },
  maraichage: {
    nom: "Maraîchage & cultures de rente", exemples: "tomate, piment, oignon, chou, carotte, poivre",
    unites: ["ha", "m²", "kg", "sacs", "cageots"],
    stades: [["Préparation du sol"], ["Pépinière"], ["Semis / repiquage"], ["Sarclage"], ["Fertilisation"], ["Traitement"], ["Récolte", true], ["Tri / pertes", true]],
    travaux: ["Pépinière", "Repiquage", "Sarclage", "Fertilisation", "Traitement", "Arrosage / irrigation", "Récolte", "Tri et conditionnement"],
    indicateurs: ["rendement", "pertes", "marge_cycle", "cout_kg"], motsCles: /mara[îi]ch|tomate|piment|oignon|chou|carotte|poivre|gombo|l[ée]gume|salade|aubergine|concombre|past[eè]que/i,
  },
  hevea: {
    nom: "Hévéaculture", exemples: "hévéa, latex, fonds de tasse", parTonne: true,
    unites: ["ha", "kg", "tonnes"],
    stades: [["Préparation"], ["Plantation"], ["Entretien des interlignes"], ["Ouverture des encoches"], ["Saignée", true], ["Collecte du latex", true], ["Livraison", true]],
    travaux: ["Entretien des interlignes", "Ouverture des encoches", "Saignée", "Collecte du latex", "Ramassage des fonds de tasse", "Traitement des panneaux"],
    indicateurs: ["rendement", "cout_mo_tonne", "cout_kg", "heures"], motsCles: /h[ée]v[ée]a|latex|caoutchouc/i,
  },
  mixte: {
    nom: "Exploitation polyculture / mixte", exemples: "plusieurs cultures, cultures et élevage",
    unites: ["ha", "kg", "sacs", "unités"],
    stades: [["Préparation"], ["Plantation / semis"], ["Entretien"], ["Traitement"], ["Récolte", true], ["Conditionnement et vente", true]],
    travaux: ["Préparation", "Plantation", "Sarclage", "Traitement", "Récolte", "Alimentation des animaux", "Soins aux animaux", "Conditionnement"],
    indicateurs: ["cout_ha", "cout_kg", "heures", "pertes"], motsCles: /mixte|polycult|[ée]levage|bétail|volaille|porc|poisson|pisci/i,
  },
  autre: {
    nom: "Autre (saisie libre)", exemples: "pépinière, poivre de Penja, apiculture…",
    unites: ["ha", "kg", "sacs", "unités"],
    stades: [["Préparation"], ["Entretien"], ["Traitement"], ["Récolte", true]],
    travaux: ["Préparation", "Entretien", "Traitement", "Récolte"],
    indicateurs: ["cout_ha", "cout_kg", "heures"], motsCles: /$^/,
  },
};
export const ORDRE_MODELES: ModeleFiliere[] = ["palmeraie", "cacao_cafe", "plantain_fruits", "vivrier", "maraichage", "hevea", "mixte", "autre"];

/** Pourcentage d'avancement d'une étape : réparti également, la dernière étape vaut 100 % */
export const pctEtapes = (n: number) => Array.from({ length: n }, (_, i) => Math.round(((i + 1) / n) * 100));

export function stadesDuModele(m: ModeleFiliere): Stade[] {
  if (m === "vivrier") return STADES_AGRI.map((s) => ({ stade: s.stade, pct: s.pct, recolte: s.stade.startsWith("Récolte") }));
  const l = MODELES[m].stades, p = pctEtapes(l.length);
  return l.map(([stade, recolte], i) => ({ stade, pct: p[i], ...(recolte ? { recolte: true } : {}) }));
}

/** Modèle le plus proche d'une catégorie saisie librement (« Palmeraie et bananier plantain » → palmeraie) */
export function detecterModele(texte: string): ModeleFiliere {
  const t = texte.trim();
  if (!t) return "autre";
  const exact = ORDRE_MODELES.find((m) => MODELES[m].nom.toLowerCase() === t.toLowerCase());
  if (exact) return exact;
  const trouves = ORDRE_MODELES.filter((m) => MODELES[m].motsCles.test(t));
  if (trouves.length > 1) return "mixte"; // plusieurs filières citées : exploitation mixte
  return trouves[0] ?? "autre";
}

export function construireFiliere(categorie: string, modele: ModeleFiliere = detecterModele(categorie)): Filiere {
  const m = MODELES[modele];
  return { categorie: categorie.trim() || m.nom, modele, unites: [...m.unites], stades: stadesDuModele(modele), travaux: [...m.travaux], indicateurs: [...m.indicateurs] };
}

/** Filière de l'exploitation ; un compte créé avant cette option suit le modèle vivrier, ses stades n'ont pas changé */
export function filiereDe(d: Donnees): Filiere & { precisee: boolean } {
  const f = d.entreprise.filiere;
  return f ? { ...f, precisee: true } : { ...construireFiliere("Non précisée", "vivrier"), precisee: false };
}
export const stadesDe = (d: Donnees): Stade[] => (d.entreprise.secteur === "AGRI" ? filiereDe(d).stades : []);
export const travauxDe = (d: Donnees): string[] => (d.entreprise.secteur === "AGRI" ? filiereDe(d).travaux : []);
export const unitesDe = (d: Donnees): string[] => (d.entreprise.secteur === "AGRI" ? filiereDe(d).unites : []);
/** Saisie de la récolte à cette étape (quantités pesées et pertes) */
export const etapeDeRecolte = (d: Donnees, nom: string) => !!stadesDe(d).find((s) => s.stade === nom)?.recolte || /^r[ée]colte/i.test(nom);

// ───────────────────────── Indicateurs de la filière ─────────────────────────
export const CATALOGUE: Record<IdIndicateur, { nom: string; aide: string; acces: "technique" | "analyse" | "marge" }> = {
  rendement: { nom: "Rendement", aide: "Récolte nette (pertes déduites) par hectare récolté", acces: "technique" },
  cout_kg: { nom: "Coût de revient", aide: "Coût complet, frais de structure compris, par unité récoltée ou attendue", acces: "analyse" },
  cout_mo_tonne: { nom: "Coût de la main-d'œuvre par tonne", aide: "Main-d'œuvre payée divisée par les tonnes récoltées", acces: "analyse" },
  pertes: { nom: "Pertes après récolte", aide: "Quantités perdues sur les quantités récoltées", acces: "technique" },
  intrants_ha: { nom: "Intrants par hectare", aide: "Engrais, semences et produits de traitement dépensés par hectare", acces: "analyse" },
  cout_ha: { nom: "Coût par hectare", aide: "Dépenses directes par hectare cultivé", acces: "analyse" },
  marge_cycle: { nom: "Marge par cycle", aide: "Marge à terminaison moyenne d'une campagne", acces: "marge" },
  heures: { nom: "Heures travaillées", aide: "Heures pointées et validées sur les parcelles", acces: "technique" },
  ecart_livraison: { nom: "Écart chargement / réception", aide: "Quantités chargées au magasin et non reçues par le client", acces: "technique" },
};
export const indicateurPermis = (id: IdIndicateur, r: Role) => { const a = CATALOGUE[id].acces; return a === "marge" ? peut.voirMarge(r) : a === "analyse" ? peut.voirAnalyses(r) : peut.voirTechnique(r) || peut.voirAnalyses(r); };

export interface ValeurIndicateur { id: IdIndicateur; nom: string; valeur: string; unite: string; note: string; ton?: "gain" | "perte"; lignes: { libelle: string; valeur: string; detail?: string }[]; colonnes: [string, string, string] }
const nb = (n: number, dd = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: dd, minimumFractionDigits: 0 });

/** Campagnes prises en compte : en cours, plus celles terminées depuis moins d'un an */
export function perimetre(projets: Projet[], auj = new Date().toISOString().slice(0, 10)) {
  const an = new Date(auj + "T12:00"); an.setFullYear(an.getFullYear() - 1);
  const limite = an.toISOString().slice(0, 10);
  const r = projets.filter((p) => p.secteur === "AGRI" && (p.statut === "actif" || p.finPrevue >= limite));
  // quand l'exploitation a sa carte, seules les campagnes conduites sur ses parcelles comptent (pas les fichiers importés d'autres exploitations)
  const relies = r.filter((p) => p.unites.some((u) => u.parcelleId));
  return relies.length ? relies : r;
}

export function calculerIndicateur(d: Donnees, id: IdIndicateur, projets: Projet[], devise: string): ValeurIndicateur {
  const f = filiereDe(d), parT = !!MODELES[f.modele].parTonne;
  const base = { id, nom: CATALOGUE[id].nom };
  const avs = (p: Projet) => d.avancements.filter((a) => a.projetId === p.id && a.statut === "validee");
  const recolte = (p: Projet, uid: string) => avs(p).filter((a) => a.uniteId === uid).reduce((t, a) => ({ kg: t.kg + (a.recolteKg ?? 0), perte: t.perte + (a.perteKg ?? 0) }), { kg: 0, perte: 0 });
  const unitesHa = projets.flatMap((p) => p.unites.filter((u) => u.uniteMesure === "ha").map((u) => ({ p, u, ...recolte(p, u.id) })));
  switch (id) {
    case "rendement": {
      // seules les récoltes terminées : une récolte en cours ferait baisser le rendement à tort
      const toutes = unitesHa.filter((x) => x.kg > 0);
      const finies = toutes.filter((x) => x.p.statut === "termine" || avancementUnite(d, x.p.id, x.u.id) >= 100);
      const rec = finies.length ? finies : toutes;
      const kg = rec.reduce((t, x) => t + x.kg - x.perte, 0), ha = rec.reduce((t, x) => t + x.u.quantite, 0);
      const v = ha ? kg / ha : 0, enT = v >= 1000 || parT;
      const cultures = new Set(rec.map((x) => (x.u.culture ?? "").toLowerCase()));
      const avecObj = rec.filter((x) => (x.u.rendementPrevuKgHa ?? 0) > 0), obj = avecObj.reduce((t, x) => t + (x.u.rendementPrevuKgHa ?? 0) * x.u.quantite, 0);
      // plusieurs cultures : une moyenne en kg/ha mélangerait la tomate et l'arachide ; on compare chaque parcelle à son objectif
      const mixte = cultures.size > 1 && obj > 0;
      const pctObj = mixte ? (avecObj.reduce((t, x) => t + x.kg - x.perte, 0) / obj) * 100 : 0;
      const lignes = rec.map((x) => { const r = (x.kg - x.perte) / x.u.quantite; return { libelle: `${x.p.nom} · ${x.u.nom}`, valeur: enT ? `${nb(r / 1000, 2)} t/ha` : `${nb(r)} kg/ha`, detail: x.u.rendementPrevuKgHa ? (enT ? `${nb(x.u.rendementPrevuKgHa / 1000, 2)} t/ha` : `${nb(x.u.rendementPrevuKgHa)} kg/ha`) : "—" }; });
      if (mixte) return { ...base, valeur: nb(pctObj), unite: "% de l'objectif", ton: pctObj >= 95 ? "gain" : "perte", note: `${cultures.size} cultures, ${nb(ha, 1)} ha ${finies.length ? "à la récolte terminée" : "en cours de récolte"}, chacune comparée à son objectif`, colonnes: ["Parcelle", "Rendement net", "Objectif"], lignes };
      return { ...base, valeur: ha ? nb(enT ? v / 1000 : v, enT ? 2 : 0) : "—", unite: enT ? "t/ha" : "kg/ha", note: ha ? `sur ${nb(ha, 1)} ha ${finies.length ? "à la récolte terminée" : "en cours de récolte"}` : "aucune récolte enregistrée sur la période", colonnes: ["Parcelle", "Rendement net", "Objectif"],
        lignes };
    }
    case "pertes": {
      const rec = unitesHa.filter((x) => x.kg > 0);
      const kg = rec.reduce((t, x) => t + x.kg, 0), pe = rec.reduce((t, x) => t + x.perte, 0), v = kg ? (pe / kg) * 100 : 0;
      return { ...base, valeur: kg ? nb(v, 1) : "—", unite: "%", ton: kg ? (v > 10 ? "perte" : "gain") : undefined, note: kg ? `${nb(pe)} kg perdus sur ${nb(kg)} kg récoltés` : "aucune récolte enregistrée sur la période", colonnes: ["Parcelle", "Pertes", "Récolté"],
        lignes: rec.map((x) => ({ libelle: `${x.p.nom} · ${x.u.nom}`, valeur: `${nb((x.perte / x.kg) * 100, 1)} %`, detail: `${nb(x.kg)} kg` })) };
    }
    case "heures": {
      const ids = new Set(projets.map((p) => p.id));
      const pts = (d.agri?.pointages ?? []).filter((x) => ids.has(x.projetId) && x.statut === "validee");
      const h = pts.reduce((t, x) => t + (x.heures ?? 0), 0);
      const par = new Map<string, number>(); pts.forEach((x) => { const p = projets.find((y) => y.id === x.projetId); const k = `${p?.nom ?? ""} · ${p?.unites.find((u) => u.id === x.uniteId)?.nom ?? ""}`; par.set(k, (par.get(k) ?? 0) + (x.heures ?? 0)); });
      return { ...base, valeur: nb(h), unite: "h", note: `${pts.length} pointages validés`, colonnes: ["Parcelle", "Heures", ""], lignes: [...par].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ libelle: k, valeur: `${nb(v)} h` })) };
    }
    case "ecart_livraison": {
      const ids = new Set(projets.map((p) => p.id));
      const ls = (d.agri?.livraisons ?? []).filter((l) => ids.has(l.projetId) && l.chargement && l.reception);
      const ch = ls.reduce((t, l) => t + (l.chargement?.quantite ?? 0), 0), pe = ls.reduce((t, l) => t + pertesTransport(l), 0), v = ch ? (pe / ch) * 100 : 0;
      return { ...base, valeur: ch ? nb(v, 1) : "—", unite: "%", ton: ch ? (v > 2 ? "perte" : "gain") : undefined, note: ch ? `${nb(pe)} unités manquantes sur ${nb(ch)} chargées` : "aucune livraison reçue sur la période", colonnes: ["Bon de livraison", "Écart", "Chargé"],
        lignes: ls.map((l) => ({ libelle: l.numero, valeur: `${nb(pertesTransport(l))}`, detail: `${nb(l.chargement?.quantite ?? 0)}` })) };
    }
    case "marge_cycle": {
      const ks = projets.map((p) => ({ p, k: indicateurs(d, p) }));
      const moy = ks.length ? ks.reduce((t, x) => t + x.k.margeTerminaison, 0) / ks.length : 0;
      return { ...base, valeur: ks.length ? nb(moy / 1e6, 2) : "—", unite: `M ${devise}`, ton: moy < 0 ? "perte" : "gain", note: `moyenne sur ${ks.length} campagne${ks.length > 1 ? "s" : ""}`, colonnes: ["Campagne", "Marge à terminaison", "% du CA"],
        lignes: ks.map((x) => ({ libelle: x.p.nom, valeur: `${nb(x.k.margeTerminaison / 1e6, 2)} M ${devise}`, detail: `${nb(x.k.margePct, 1)} %` })) };
    }
    default: {
      const la = analyse(d, projets);
      if (id === "cout_kg") {
        const avec = la.filter((l) => l.productionKg > 0);
        const cout = avec.reduce((t, l) => t + l.completTerminaison, 0), kg = avec.reduce((t, l) => t + l.productionKg, 0), v = kg ? cout / kg : 0;
        const lignesC = avec.map((l) => ({ libelle: `${l.p.nom} · ${l.u.nom}`, valeur: parT ? `${nb((l.completTerminaison / l.productionKg) * 1000)} ${devise}/t` : `${nb(l.completTerminaison / l.productionKg)} ${devise}/kg`, detail: l.prixKg ? (parT ? `${nb(l.prixKg * 1000)} ${devise}/t` : `${nb(l.prixKg)} ${devise}/kg`) : "—" }));
        const ca = avec.reduce((t, l) => t + l.productionKg * l.prixKg, 0);
        // plusieurs cultures : le coût du kilo n'a de sens que rapporté au prix de vente de chaque culture
        if (new Set(avec.map((l) => (l.u.culture ?? "").toLowerCase())).size > 1 && ca > 0) {
          const r = (cout / ca) * 100;
          return { ...base, valeur: nb(r), unite: "% du prix de vente", ton: r > 100 ? "perte" : "gain", note: r > 100 ? "le coût complet dépasse le prix de vente" : `chaque franc vendu coûte ${nb(r / 100, 2)} franc`, colonnes: ["Parcelle", "Coût de revient", "Prix de vente"], lignes: lignesC };
        }
        return { ...base, valeur: kg ? nb(parT ? v * 1000 : v) : "—", unite: parT ? `${devise}/t` : `${devise}/kg`, note: kg ? `coût complet sur ${nb(kg / 1000, 1)} t récoltées ou attendues` : "aucune production enregistrée", colonnes: ["Parcelle", "Coût de revient", "Prix de vente"],
          lignes: avec.map((l) => ({ libelle: `${l.p.nom} · ${l.u.nom}`, valeur: parT ? `${nb((l.completTerminaison / l.productionKg) * 1000)} ${devise}/t` : `${nb(l.completTerminaison / l.productionKg)} ${devise}/kg`, detail: l.prixKg ? (parT ? `${nb(l.prixKg * 1000)} ${devise}/t` : `${nb(l.prixKg)} ${devise}/kg`) : "—" })) };
      }
      if (id === "cout_mo_tonne") {
        const rows = la.map((l) => { const r = recolte(l.p, l.u.id); return { l, t: (r.kg - r.perte) / 1000 }; }).filter((x) => x.t > 0);
        const mo = rows.reduce((t, x) => t + x.l.directes.main_oeuvre, 0), tt = rows.reduce((t, x) => t + x.t, 0);
        return { ...base, valeur: tt ? nb(mo / tt) : "—", unite: `${devise}/t`, note: tt ? `${nb(mo)} ${devise} de main-d'œuvre pour ${nb(tt, 1)} t récoltées` : "aucune récolte enregistrée sur la période", colonnes: ["Parcelle", "Main-d'œuvre par tonne", "Récolté"],
          lignes: rows.map((x) => ({ libelle: `${x.l.p.nom} · ${x.l.u.nom}`, valeur: `${nb(x.l.directes.main_oeuvre / x.t)} ${devise}/t`, detail: `${nb(x.t, 1)} t` })) };
      }
      // par hectare : intrants ou dépenses directes
      const ha = la.filter((l) => l.u.uniteMesure === "ha" && l.u.quantite > 0);
      const val = (l: (typeof la)[number]) => (id === "intrants_ha" ? l.directes.intrants : l.totalDirect);
      const tot = ha.reduce((t, l) => t + val(l), 0), s = ha.reduce((t, l) => t + l.u.quantite, 0);
      return { ...base, valeur: s ? nb(tot / s) : "—", unite: `${devise}/ha`, note: s ? `${nb(tot)} ${devise} sur ${nb(s, 1)} ha` : "aucune parcelle en hectares", colonnes: ["Parcelle", "Par hectare", "Surface"],
        lignes: ha.map((l) => ({ libelle: `${l.p.nom} · ${l.u.nom}`, valeur: `${nb(val(l) / l.u.quantite)} ${devise}/ha`, detail: `${nb(l.u.quantite, 1)} ha` })) };
    }
  }
}
