// Prospection commerciale : de l'identification à la conversion.
// Vue d'ensemble (entonnoir, actions à traiter), carte de pénétration, pipeline par étape,
// résultats par commercial, fiche de chaque prospect avec ses actions datées.
import { useEffect, useMemo, useState } from "react";
import { Target, Map as IcMap, Columns3, Users, Plus, Phone, Repeat, BadgeCheck, Trophy, XCircle, Crosshair, ChevronRight, Download, Search, X, TriangleAlert, CalendarClock, Building2 } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut } from "@/lib/perm";
import { aller } from "@/lib/router";
import { fcfa, dateFr } from "@/lib/calc";
import { telecharger } from "@/lib/telecharger";
import { BoutonAppel, DetailMetric, Dialog, Field, Tel, Vide, useToast, type DetailKpi } from "@/components/ui";
import { CarteInteractive, centreDe, type Bulle, type Cadrage, type Marqueur, type Repere } from "@/components/carteInteractive";
import {
  ETAPES, COULEURS_ETAPES, COULEUR_PERDU, CANAUX, SOURCES, CATEGORIES_PROSPECT, REGIONS, VILLES, ETATS_SUIVI,
  etapeDe, converti, qualifPositive, suivi, position, prospectsVisibles, indicateursProspection, prochaineRef, voitToute,
  type Prospect, type ActionCommerciale, type TypeAction,
} from "@/lib/prospection";
import type { Donnees } from "@/lib/types";

export type VueProspection = "ensemble" | "carte" | "pipeline" | "commerciaux";
const VUES: [VueProspection, string, typeof Target][] = [["ensemble", "Vue d'ensemble", Target], ["carte", "Carte de pénétration", IcMap], ["pipeline", "Pipeline", Columns3], ["commerciaux", "Résultats par commercial", Users]];
const PERIODES = { tout: "Depuis le début", "30": "30 derniers jours", "90": "3 derniers mois", "365": "12 derniers mois" } as const;
type Periode = keyof typeof PERIODES;
const auj = () => new Date().toISOString().slice(0, 10);
const court = (n: number) => { const a = Math.abs(n); return (a >= 1e9 ? `${(n / 1e9).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Md` : a >= 1e6 ? `${(n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M` : Math.round(n).toLocaleString("fr-FR")).replace(/\u202f| /g, "\u00a0"); };
const METRIQUES = {
  identifications: { nom: "Prospects identifiés", f: (l: Prospect[]) => l.length },
  aboutis: { nom: "Contacts aboutis", f: (l: Prospect[]) => indicateursProspection(l).aboutis },
  qualifPos: { nom: "Qualifications positives", f: (l: Prospect[]) => indicateursProspection(l).qualifPos },
  conversions: { nom: "Conversions réalisées", f: (l: Prospect[]) => indicateursProspection(l).conversions },
  montant: { nom: "Montant converti (millions)", f: (l: Prospect[]) => Math.round(indicateursProspection(l).montant / 1e5) / 10 },
} as const;
type Metrique = keyof typeof METRIQUES;
// repères de la carte quand le fond n'est pas disponible : villes et quartiers connus
const REPERES: Repere[] = Object.entries(VILLES).flatMap(([v, x]) => [{ pos: x.pos, nom: v, niveau: "ville" as const }, ...Object.entries(x.quartiers ?? {}).map(([q, pos]) => ({ pos, nom: q, niveau: "quartier" as const }))]);


export function Prospection({ vue }: { vue: VueProspection }) {
  const { d, moi, lectureSeule } = useStore();
  const [commercial, setCommercial] = useState("");
  const [region, setRegion] = useState("");
  const [categorie, setCategorie] = useState("");
  const [periode, setPeriode] = useState<Periode>("tout");
  const [q, setQ] = useState("");
  const [fiche, setFiche] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState(false);
  useEffect(() => {
    const f = sessionStorage.getItem("ppm-prospect-fiche"); if (f) { sessionStorage.removeItem("ppm-prospect-fiche"); setFiche(f); }
    if (sessionStorage.getItem("ppm-prospect-nouveau")) { sessionStorage.removeItem("ppm-prospect-nouveau"); setNouveau(true); }
  }, []);
  if (!d || !moi) return null;
  const r = moi.role;
  const tous = voitToute(r);
  if (vue === "commerciaux" && !tous) vue = "ensemble";
  const saisir = peut.saisirProspection(r) && !lectureSeule;
  const commerciaux = d.utilisateurs.filter((u) => u.role === "commercial" || (d.prospects ?? []).some((p) => p.commercialId === u.id));
  const limite = periode === "tout" ? "" : new Date(Date.now() - Number(periode) * 86400000).toISOString().slice(0, 10);
  const base = prospectsVisibles(d, moi.id, r);
  const liste = base.filter((p) => (!commercial || p.commercialId === commercial) && (!region || p.region === region) && (!categorie || p.categorie === categorie) && (!limite || p.identifieLe >= limite)
    && (!q || `${p.nom} ${p.interlocuteur ?? ""} ${p.ville} ${p.quartier ?? ""} ${p.ref}`.toLowerCase().includes(q.toLowerCase())));
  const nbFiltres = [commercial, region, categorie, q].filter(Boolean).length + (periode !== "tout" ? 1 : 0);
  const nomU = (id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const p = fiche ? (d.prospects ?? []).find((x) => x.id === fiche) ?? null : null;

  const exporter = () => {
    const l = [["Réf.", "Prospect", "Catégorie", "Type", "Interlocuteur", "Téléphone", "Région", "Ville", "Quartier", "Commercial", "Source", "Identifié le", "Étape atteinte", "Situation", "Prochaine action", "Potentiel", "Montant converti"],
      ...liste.map((x) => { const s = suivi(x); return [x.ref, x.nom, x.categorie, x.type, x.interlocuteur ?? "", x.telephone ?? "", x.region, x.ville, x.quartier ?? "", nomU(x.commercialId), x.source ?? "", x.identifieLe, ETAPES[etapeDe(x)], ETATS_SUIVI[s.etat].nom, s.texte, x.potentiel ?? "", converti(x)?.montant ?? ""]; })];
    const csv = "\ufeff" + l.map((ligne) => ligne.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    void telecharger(`prospection-${auj()}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }));
  };

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Prospection commerciale{tous ? "" : " · mes prospects"}</p>
          <h1 className="mt-2 text-2xl font-bold md:text-3xl">{VUES.find((x) => x[0] === vue)![1]}</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground max-sm:hidden">De l'identification à la conversion : qui est prospecté, où, par qui, et ce qui doit être fait aujourd'hui.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {saisir && <button className="btn btn-primary" onClick={() => setNouveau(true)}><Plus />Nouveau prospect</button>}
          <button className="btn btn-outline" onClick={exporter}><Download />Exporter (Excel)</button>
        </div>
      </div>
      <div className="tabs no-print" role="tablist">
        {VUES.filter(([v]) => v !== "commerciaux" || tous).map(([v, nom, Icone]) => <a key={v} role="tab" aria-selected={vue === v} href={`#/app/prospection${v === "ensemble" ? "" : "/" + v}`} className={`tab ${vue === v ? "is-active" : ""}`}><Icone size={15} className="mr-1.5 inline" />{nom}</a>)}
      </div>
      <div className="filtres">
        {tous && <Field label="Commercial"><select className="select-field" value={commercial} onChange={(e) => setCommercial(e.target.value)}><option value="">Toute l'équipe</option>{commerciaux.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>}
        <Field label="Région"><select className="select-field" value={region} onChange={(e) => setRegion(e.target.value)}><option value="">Toutes</option>{Object.keys(REGIONS).map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Catégorie"><select className="select-field" value={categorie} onChange={(e) => setCategorie(e.target.value)}><option value="">Toutes</option>{Object.keys(CATEGORIES_PROSPECT).map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Identifiés"><select className="select-field" value={periode} onChange={(e) => setPeriode(e.target.value as Periode)}>{Object.entries(PERIODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Recherche"><span className="recherche"><Search size={15} /><input className="select-field w-56 !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, ville, interlocuteur…" /></span></Field>
        {nbFiltres > 0 && <button className="btn btn-ghost btn-sm mb-1" onClick={() => { setCommercial(""); setRegion(""); setCategorie(""); setPeriode("tout"); setQ(""); }}><X />Effacer les filtres ({nbFiltres})</button>}
      </div>

      {vue === "ensemble" && <Ensemble d={d} liste={liste} ouvrir={setFiche} nomU={nomU} />}
      {vue === "carte" && <Carte liste={liste} ouvrir={setFiche} nomU={nomU} />}
      {vue === "pipeline" && <Pipeline liste={liste} ouvrir={setFiche} nomU={nomU} />}
      {vue === "commerciaux" && tous && <Commerciaux d={d} liste={liste} filtrer={(id) => { setCommercial(id); aller("/app/prospection/pipeline"); }} />}

      {p && <FicheProspect p={p} fermer={() => setFiche(null)} nomU={nomU} />}
      <NouveauProspect ouvert={nouveau} fermer={() => setNouveau(false)} commerciaux={commerciaux.map((u) => ({ id: u.id, nom: u.nom }))} ouvrir={(id) => { setNouveau(false); setFiche(id); }} />
    </div>
  );
}

/* ───────────── Vue d'ensemble ───────────── */
function Ensemble({ d, liste, ouvrir, nomU }: { d: Donnees; liste: Prospect[]; ouvrir: (id: string) => void; nomU: (id: string) => string }) {
  const k = indicateursProspection(liste);
  const devise = d.entreprise.devise;
  const aTraiter = liste.map((p) => ({ p, s: suivi(p) })).filter((x) => x.s.etat === "retard" || x.s.etat === "aujourdhui" || x.s.etat === "sans_action")
    .sort((a, b) => (b.s.retard ?? -1) - (a.s.retard ?? -1));
  const parCat = Object.keys(CATEGORIES_PROSPECT).map((c) => ({ c, l: liste.filter((p) => p.categorie === c) })).filter((x) => x.l.length).sort((a, b) => b.l.length - a.l.length);
  const maxCat = Math.max(1, ...parCat.map((x) => x.l.length));
  const [det, setDet] = useState<(typeof cartes)[number] | null>(null);
  const lienP = (p: Prospect) => <button type="button" className="font-semibold text-primary hover:underline text-left" onClick={() => { setDet(null); ouvrir(p.id); }}>{p.nom}</button>;
  const telP = (p: Prospect) => (p.telephone ? <Tel n={p.telephone} /> : "—");
  const cartes: { label: string; valeur: string; detail: string; ton?: string; liste: () => DetailKpi }[] = [
    { label: "Prospects identifiés", liste: () => ({ colonnes: ["Prospect", "Catégorie", "Ville", "Interlocuteur", "Téléphone", "Commercial", "Identifié le", "Suivi"], vide: "Aucun prospect.", lignes: liste.map((p) => [lienP(p), p.categorie, p.ville, p.interlocuteur ?? "—", telP(p), nomU(p.commercialId), dateFr(p.identifieLe), <span className={`tag ${ETATS_SUIVI[suivi(p).etat].classe}`}>{suivi(p).texte}</span>]) }), valeur: k.identifications.toLocaleString("fr-FR"), detail: `${k.perdus} perdu${k.perdus > 1 ? "s" : ""}` },
    { label: "Contacts aboutis", liste: () => ({ texte: "Contacts et relances où l'interlocuteur a été joint.", colonnes: ["Prospect", "Téléphone", "Date", "Type", "Canal", "Par", "Note"], vide: "Aucun contact abouti.", lignes: liste.flatMap((p) => p.actions.filter((a) => (a.type === "contact" || a.type === "relance") && a.abouti).map((a) => ({ p, a }))).sort((x, y) => (x.a.date < y.a.date ? 1 : -1)).map(({ p, a }) => [lienP(p), telP(p), dateFr(a.date), a.type === "contact" ? "Contact" : "Relance", a.canal ?? "—", nomU(a.par), a.note ?? "—"]) }), valeur: k.aboutis.toLocaleString("fr-FR"), detail: `sur ${(k.contacts + k.relances).toLocaleString("fr-FR")} contacts et relances` },
    { label: "Qualifications positives", liste: () => ({ colonnes: ["Prospect", "Interlocuteur", "Téléphone", "Qualifié le", "Potentiel", "Note"], vide: "Aucune qualification positive.", lignes: liste.filter(qualifPositive).map((p) => { const a = p.actions.find((x) => x.type === "qualification" && x.issue === "positive")!; return [lienP(p), p.interlocuteur ?? "—", telP(p), dateFr(a.date), p.potentiel ? fcfa(p.potentiel) : "—", a.note ?? "—"]; }) }), valeur: k.qualifPos.toLocaleString("fr-FR"), detail: `${k.qualifNeg} négative${k.qualifNeg > 1 ? "s" : ""}` },
    { label: "Conversions réalisées", liste: () => ({ colonnes: ["Client", "Interlocuteur", "Téléphone", "Converti le", "Par", "Première commande"], vide: "Aucune conversion.", lignes: liste.filter((p) => converti(p)).map((p) => [lienP(p), p.interlocuteur ?? "—", telP(p), dateFr(converti(p)!.date), nomU(converti(p)!.par), fcfa(converti(p)!.montant ?? 0)]), total: `Total signé ${fcfa(k.montant)}` }), valeur: k.conversions.toLocaleString("fr-FR"), detail: `${court(k.montant)} ${devise} signés`, ton: "bon" },
    { label: "Potentiel en cours", liste: () => ({ texte: "Prospects encore ouverts et leur potentiel annuel estimé, du plus gros au plus petit.", colonnes: ["Prospect", "Catégorie", "Téléphone", "Étape", "Commercial", "Potentiel"], vide: "Aucun potentiel en cours.", lignes: liste.filter((p) => !converti(p) && !p.perdu && (p.potentiel ?? 0) > 0).sort((a, b) => (b.potentiel ?? 0) - (a.potentiel ?? 0)).map((p) => [lienP(p), p.categorie, telP(p), ETAPES[etapeDe(p)], nomU(p.commercialId), fcfa(p.potentiel ?? 0)]) }), valeur: court(k.potentiel), detail: `${devise} à aller chercher` },
  ];
  return (
    <div className="space-y-6">
      <div className="pros-kpis">
        {cartes.map((c) => <button type="button" key={c.label} className="pros-kpi pros-kpi-cliquable" onClick={() => setDet(c)} aria-haspopup="dialog"><span className="pros-kpi-label">{c.label}</span><span className={`pros-kpi-valeur ${c.ton === "bon" ? "text-success" : ""}`}>{c.valeur}</span><span className="pros-kpi-detail">{c.detail}</span><span className="pros-kpi-voir">Voir le détail →</span></button>)}
      </div>
      {det && <DetailMetric label={det.label} valeur={det.valeur} sous={det.detail} icone={Target} detail={det.liste()} fermer={() => setDet(null)} />}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="panel p-5">
          <h2 className="text-base font-bold">Entonnoir de prospection</h2>
          <p className="mt-1 text-sm text-muted-foreground">Nombre de prospects parvenus à chaque étape.</p>
          <div className="pros-entonnoir mt-4">
            {ETAPES.map((e, i) => (
              <div key={e} className="pros-etape">
                <span className="pros-etape-nom"><i style={{ background: COULEURS_ETAPES[i] }} />{e}</span>
                <span className="pros-etape-barre"><span style={{ width: `${(k.parEtape[i] / Math.max(1, k.parEtape[0])) * 100}%`, background: COULEURS_ETAPES[i] }} /></span>
                <span className="pros-etape-val tabular">{k.parEtape[i]}{i > 0 && <small> sur {k.parEtape[i - 1]}</small>}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="panel p-5">
          <h2 className="text-base font-bold">Par catégorie de prospect</h2>
          <div className="mt-4 grid gap-3">
            {parCat.map(({ c, l }) => { const kk = indicateursProspection(l); return (
              <div key={c} className="grid gap-1.5">
                <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-semibold">{c}</span><span className="text-muted-foreground">{l.length} prospect{l.length > 1 ? "s" : ""} · {kk.conversions} converti{kk.conversions > 1 ? "s" : ""}</span></div>
                <span className="pros-cat-barre"><span style={{ width: `${(l.length / maxCat) * 100}%` }} /><span className="conv" style={{ width: `${(kk.conversions / maxCat) * 100}%` }} /></span>
              </div>
            ); })}
            {parCat.length === 0 && <p className="text-sm text-muted-foreground">Aucun prospect pour ces filtres.</p>}
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="panel-head"><h2 className="flex items-center gap-2"><CalendarClock size={17} />Actions à traiter{aTraiter.length > 0 && <span className="tag tag-rejet ml-1">{aTraiter.length}</span>}</h2></div>
        <div className="p-5">
          <div className="mb-4 flex flex-wrap gap-2 text-sm">
            <span className="tag tag-rejet">{k.retards} en retard</span><span className="tag tag-attente">{k.aujourdhui} aujourd'hui</span><span className="tag tag-attente">{k.sansAction} sans action prévue</span><span className="tag tag-neutre">{k.sommeil} en sommeil</span>
          </div>
          {aTraiter.length === 0 ? <Vide titre="Rien en retard" texte="Toutes les prochaines actions sont planifiées dans les délais." /> : (
            <div className="grid gap-2">
              {aTraiter.slice(0, 12).map(({ p, s }) => (
                <button key={p.id} type="button" className="pros-ligne" onClick={() => ouvrir(p.id)}>
                  <span className="pros-pastille" style={{ background: COULEURS_ETAPES[etapeDe(p)] }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block font-semibold leading-snug">{p.nom}</span>
                    <span className="block text-xs leading-5 text-muted-foreground">{ETAPES[etapeDe(p)]} · {p.ville}{p.quartier ? ` · ${p.quartier}` : ""} · {nomU(p.commercialId)}</span>
                  </span>
                  <span className={`tag ${ETATS_SUIVI[s.etat].classe} shrink-0`}>{s.etat === "retard" ? `${s.retard} j de retard` : ETATS_SUIVI[s.etat].nom}</span>
                  <ChevronRight size={16} className="shrink-0 text-muted-foreground" />
                </button>
              ))}
              {aTraiter.length > 12 && <a href="#/app/prospection/pipeline" className="btn btn-ghost btn-sm justify-self-start">Voir les {aTraiter.length} prospects dans le pipeline<ChevronRight size={15} /></a>}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/* ───────────── Carte de pénétration ───────────── */
function Carte({ liste, ouvrir, nomU }: { liste: Prospect[]; ouvrir: (id: string) => void; nomU: (id: string) => string }) {
  const [metrique, setMetrique] = useState<Metrique>("identifications");
  const [niveau, setNiveau] = useState<"region" | "ville">("ville");
  const [cadrage, setCadrage] = useState<Cadrage | null>(null);
  const M = METRIQUES[metrique];
  const zones = (par: "region" | "ville") => {
    const g = new Map<string, Prospect[]>();
    liste.forEach((p) => { const cle = par === "region" ? p.region : p.ville; g.set(cle, [...(g.get(cle) ?? []), p]); });
    return [...g.entries()].map(([nom, l]) => ({ nom, l, valeur: M.f(l), k: indicateursProspection(l), pos: par === "region" ? centreDe(l.map(position)) : VILLES[nom]?.pos ?? centreDe(l.map(position)), points: l.map(position) }))
      .sort((a, b) => b.valeur - a.valeur || b.l.length - a.l.length);
  };
  const bulles = (z: number): Bulle[] => zones(z < 6.6 ? "region" : "ville").filter((x) => x.valeur > 0 || metrique === "identifications").map((x) => ({
    id: x.nom, pos: x.pos, valeur: x.valeur, libelle: x.nom, zoomVers: z < 6.6 ? 9 : 15, points: x.points,
    detail: `${x.l.length} prospect${x.l.length > 1 ? "s" : ""} · ${x.k.aboutis} contact${x.k.aboutis > 1 ? "s" : ""} abouti${x.k.aboutis > 1 ? "s" : ""} · ${x.k.conversions} conversion${x.k.conversions > 1 ? "s" : ""}`,
  }));
  const marqueurs: Marqueur[] = liste.map((p) => { const s = suivi(p); return { id: p.id, pos: position(p), couleur: p.perdu ? COULEUR_PERDU : COULEURS_ETAPES[etapeDe(p)], titre: p.nom, sous: `${ETAPES[etapeDe(p)]} · ${nomU(p.commercialId)} · ${s.texte}`, alerte: s.etat === "retard" }; });
  const zl = zones(niveau);
  const maxZ = Math.max(1, ...zl.map((x) => x.l.length));
  return (
    <div className="pros-carte">
      <div className="pros-carte-carte">
        <div className="pros-carte-barre">
          <label className="sr-only" htmlFor="pros-metrique">Indicateur affiché</label>
          <select id="pros-metrique" className="select-field" value={metrique} onChange={(e) => setMetrique(e.target.value as Metrique)}>{Object.entries(METRIQUES).map(([k, x]) => <option key={k} value={k}>{x.nom}</option>)}</select>
          <span className="text-xs text-muted-foreground">Zoomez : régions, puis villes, puis chaque prospect</span>
        </div>
        <CarteInteractive hauteur="min(68vh, 640px)" marqueurs={marqueurs} bulles={bulles} onMarqueur={ouvrir}
          onBulle={(b) => setCadrage({ points: b.points ?? [b.pos], zMax: b.zoomVers, n: Date.now() })} cadrage={cadrage} initial={liste.map(position)} reperes={REPERES}
          enfants={<div className="pros-legende" aria-label="Légende">{ETAPES.map((e, i) => <span key={e}><i style={{ background: COULEURS_ETAPES[i] }} />{e}</span>)}<span><i style={{ background: COULEUR_PERDU }} />Perdu</span><span><i className="anneau" />Action en retard</span></div>} />
      </div>
      <aside className="pros-carte-zones panel">
        <div className="panel-head"><h2>Pénétration par zone</h2>
          <div className="adp-segment" role="radiogroup" aria-label="Niveau"><button role="radio" aria-checked={niveau === "region"} className={niveau === "region" ? "actif" : ""} onClick={() => setNiveau("region")}>Régions</button><button role="radio" aria-checked={niveau === "ville"} className={niveau === "ville" ? "actif" : ""} onClick={() => setNiveau("ville")}>Villes</button></div>
        </div>
        <ol className="pros-zones">
          {zl.map((x, i) => (
            <li key={x.nom}>
              <button type="button" onClick={() => setCadrage({ points: x.points, zMax: niveau === "region" ? 9 : 15, n: Date.now() })}>
                <span className="pros-zone-rang">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><b className="truncate-none">{x.nom}</b><span className="tabular text-sm font-bold">{metrique === "montant" ? `${x.valeur.toLocaleString("fr-FR")} M` : x.valeur}</span></span>
                  <span className="pros-zone-barre" title="Prospects par étape atteinte">{ETAPES.map((_, e) => <span key={e} style={{ width: `${(x.l.filter((p) => etapeDe(p) === e).length / maxZ) * 100}%`, background: COULEURS_ETAPES[e] }} />)}</span>
                  <span className="text-xs text-muted-foreground">{x.l.length} prospect{x.l.length > 1 ? "s" : ""} · {x.k.conversions} converti{x.k.conversions > 1 ? "s" : ""} · {court(x.k.montant)} signés</span>
                </span>
              </button>
            </li>
          ))}
          {zl.length === 0 && <li className="p-5 text-sm text-muted-foreground">Aucun prospect pour ces filtres.</li>}
        </ol>
      </aside>
    </div>
  );
}

/* ───────────── Pipeline ───────────── */
function Pipeline({ liste, ouvrir, nomU }: { liste: Prospect[]; ouvrir: (id: string) => void; nomU: (id: string) => string }) {
  const [etapeMobile, setEtapeMobile] = useState(0);
  const [voirPerdus, setVoirPerdus] = useState(false);
  const actifs = liste.filter((p) => !p.perdu);
  const perdus = liste.filter((p) => p.perdu);
  const colonnes = ETAPES.map((e, i) => ({ e, i, l: actifs.filter((p) => etapeDe(p) === i).sort((a, b) => (suivi(a).date ?? "9") < (suivi(b).date ?? "9") ? -1 : 1) }));
  const carte = (p: Prospect) => {
    const s = suivi(p);
    return (
      <button key={p.id} type="button" className="pros-carte-p" onClick={() => ouvrir(p.id)}>
        <span className="flex items-start justify-between gap-2"><b className="leading-snug">{p.nom}</b>{p.potentiel ? <span className="shrink-0 text-xs font-bold tabular text-muted-foreground">{court(converti(p)?.montant ?? p.potentiel)}</span> : null}</span>
        <span className="text-xs text-muted-foreground">{p.type} · {p.ville}{p.quartier ? ` · ${p.quartier}` : ""}</span>
        <span className="text-xs text-muted-foreground">{nomU(p.commercialId)}</span>
        <span className={`tag ${ETATS_SUIVI[s.etat].classe} mt-1 self-start`}>{s.etat === "converti" ? "Client" : s.texte}</span>
      </button>
    );
  };
  return (
    <div className="space-y-4">
      <div className="pros-onglets-etapes" role="tablist" aria-label="Étapes">
        {colonnes.map((c) => <button key={c.e} role="tab" aria-selected={etapeMobile === c.i} className={etapeMobile === c.i ? "actif" : ""} onClick={() => setEtapeMobile(c.i)}><i style={{ background: COULEURS_ETAPES[c.i] }} />{c.e}<b>{c.l.length}</b></button>)}
      </div>
      <div className="pros-pipeline">
        {colonnes.map((c) => (
          <section key={c.e} className={`pros-colonne ${etapeMobile === c.i ? "visible" : ""}`} aria-label={c.e}>
            <h3><i style={{ background: COULEURS_ETAPES[c.i] }} />{c.e}<span>{c.l.length}</span></h3>
            <div className="grid gap-2">{c.l.map(carte)}{c.l.length === 0 && <p className="px-1 py-4 text-center text-xs text-muted-foreground">Aucun prospect</p>}</div>
          </section>
        ))}
      </div>
      {perdus.length > 0 && (
        <section>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVoirPerdus((v) => !v)} aria-expanded={voirPerdus}><XCircle />Prospects perdus ({perdus.length})</button>
          {voirPerdus && <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{perdus.map(carte)}</div>}
        </section>
      )}
    </div>
  );
}

/* ───────────── Résultats par commercial ───────────── */
function Commerciaux({ d, liste, filtrer }: { d: Donnees; liste: Prospect[]; filtrer: (id: string) => void }) {
  const ids = [...new Set(liste.map((p) => p.commercialId))];
  const lignes = ids.map((id) => {
    const l = liste.filter((p) => p.commercialId === id);
    const k = indicateursProspection(l);
    const derniere = l.flatMap((p) => p.actions.map((a) => a.date)).sort().pop();
    return { id, nom: d.utilisateurs.find((u) => u.id === id)?.nom ?? id, k, derniere };
  }).sort((a, b) => b.k.montant - a.k.montant || b.k.conversions - a.k.conversions);
  return (
    <section className="panel">
      <div className="scroll-x"><table className="data-table min-w-[900px]">
        <thead><tr><th>Commercial</th><th className="text-right">Prospects</th><th className="text-right">Contacts aboutis</th><th className="text-right">Relances</th><th className="text-right">Qualifications positives</th><th className="text-right">Conversions</th><th className="text-right">Montant converti</th><th className="text-right">Actions en retard</th><th>Dernière action</th><th /></tr></thead>
        <tbody>{lignes.map((x) => (
          <tr key={x.id}>
            <td className="font-semibold">{x.nom}</td>
            <td className="text-right tabular">{x.k.identifications}</td><td className="text-right tabular">{x.k.aboutis}</td><td className="text-right tabular">{x.k.relances}</td><td className="text-right tabular">{x.k.qualifPos}</td>
            <td className="text-right tabular font-semibold">{x.k.conversions}</td><td className="text-right tabular font-semibold">{fcfa(x.k.montant)}</td>
            <td className={`text-right tabular ${x.k.retards ? "font-semibold text-destructive" : ""}`}>{x.k.retards}</td>
            <td className="text-sm">{x.derniere ? dateFr(x.derniere) : "—"}</td>
            <td><button className="btn btn-ghost btn-sm" onClick={() => filtrer(x.id)}>Son pipeline<ChevronRight size={15} /></button></td>
          </tr>
        ))}</tbody>
      </table></div>
      {lignes.length === 0 && <div className="p-5"><Vide titre="Aucun commercial" texte="Créez un accès « Commercial » dans Paramètres et accès, puis attribuez-lui des prospects." /></div>}
    </section>
  );
}

/* ───────────── Fiche prospect et actions ───────────── */
const ACTIONS: { type: TypeAction; nom: string; icone: typeof Phone; min: number }[] = [
  { type: "contact", nom: "Contact", icone: Phone, min: 0 },
  { type: "relance", nom: "Relance", icone: Repeat, min: 1 },
  { type: "qualification", nom: "Qualification", icone: BadgeCheck, min: 1 },
  { type: "conversion", nom: "Conversion", icone: Trophy, min: 1 },
  { type: "perte", nom: "Perdu", icone: XCircle, min: 0 },
];
function FicheProspect({ p, fermer, nomU }: { p: Prospect; fermer: () => void; nomU: (id: string) => string }) {
  const { d, moi, lectureSeule, modifier } = useStore();
  const toast = useToast();
  const [type, setType] = useState<TypeAction | null>(null);
  const [f, setF] = useState({ date: auj(), canal: "Appel téléphonique", abouti: true, issue: "positive" as "positive" | "negative", montant: "", note: "", objet: "", dateP: "", motif: "" });
  if (!d || !moi) return null;
  const e = etapeDe(p);
  const s = suivi(p);
  const peutAgir = peut.saisirProspection(moi.role) && !lectureSeule && (voitToute(moi.role) || p.commercialId === moi.id) && !converti(p) && !p.perdu;
  const datesEtapes = [p.identifieLe, ...(["contact", "relance", "qualification", "conversion"] as TypeAction[]).map((t) => p.actions.filter((a) => a.type === t).map((a) => a.date).sort()[0])];
  const enregistrer = () => {
    if (!type) return;
    if (type === "perte") {
      if (f.motif.trim().length < 3) return toast("Indiquez le motif.");
      modifier("Prospect perdu", p.nom, f.motif.trim(), (x) => ({ ...x, prospects: (x.prospects ?? []).map((y) => (y.id === p.id ? { ...y, perdu: { le: f.date, motif: f.motif.trim() } } : y)) }));
      toast("Prospect marqué comme perdu."); setType(null); return;
    }
    if (type === "conversion" && !(Number(f.montant.replace(/\D/g, "")) > 0)) return toast("Indiquez le montant de la première commande ou du marché.");
    if (f.date > auj()) return toast("La date de l'action ne peut pas être dans le futur.");
    if (f.objet.trim() && !f.dateP) return toast("Indiquez la date de la prochaine action.");
    const a: ActionCommerciale = {
      id: uid("ac"), type, date: f.date, par: moi.id, canal: type === "contact" || type === "relance" ? f.canal : undefined,
      abouti: type === "contact" || type === "relance" ? f.abouti : undefined, issue: type === "qualification" ? f.issue : undefined,
      montant: type === "conversion" ? Number(f.montant.replace(/\D/g, "")) : undefined, note: f.note.trim() || undefined,
      prochaine: type !== "conversion" && f.objet.trim() && f.dateP ? { objet: f.objet.trim(), date: f.dateP } : undefined,
    };
    const nom = ACTIONS.find((x) => x.type === type)!.nom;
    const detail = [type === "conversion" ? fcfa(a.montant!) : "", a.canal ?? "", a.abouti === false ? "non abouti" : "", a.issue === "negative" ? "négative" : a.issue === "positive" ? "positive" : "", a.prochaine ? `prochaine action : ${a.prochaine.objet} le ${dateFr(a.prochaine.date)}` : ""].filter(Boolean).join(" · ");
    modifier(`${nom} enregistré${type === "relance" || type === "qualification" || type === "conversion" ? "e" : ""}`, p.nom, detail, (x) => ({ ...x, prospects: (x.prospects ?? []).map((y) => (y.id === p.id ? { ...y, actions: [...y.actions, a] } : y)) }));
    toast(type === "conversion" ? "Bravo : prospect converti en client." : `${nom} enregistré${type === "relance" || type === "qualification" ? "e" : ""}.`);
    setType(null); setF({ ...f, note: "", objet: "", dateP: "", montant: "" });
  };
  const ouvrirForm = (t: TypeAction) => { setType(t); setF((x) => ({ ...x, date: auj(), objet: t === "contact" ? "Relance" : t === "relance" ? "Visite de qualification" : t === "qualification" ? "Négociation et signature" : "", dateP: "" })); };
  const tel = p.telephone?.replace(/[^\d+]/g, "");
  return (
    <Dialog ouvert fermer={fermer} large icone={Building2} titre={p.nom} sousTitre={`${p.ref} · ${p.type} · ${p.ville}${p.quartier ? `, ${p.quartier}` : ""}`}
      pied={type ? <><button className="btn btn-outline" onClick={() => setType(null)}>Annuler</button><button className="btn btn-primary" onClick={enregistrer}>Enregistrer</button></> : <button className="btn btn-outline" onClick={fermer}>Fermer</button>}>
      <div className="space-y-5">
        <ol className="pros-progres" aria-label="Étapes">
          {ETAPES.map((et, i) => <li key={et} className={i <= e ? "fait" : ""} style={{ ["--c" as string]: COULEURS_ETAPES[i] }}><span>{i + 1}</span><b>{et}</b><small>{datesEtapes[i] ? dateFr(datesEtapes[i]!) : "—"}</small></li>)}
        </ol>
        <div className="flex flex-wrap items-center gap-2"><span className={`tag ${ETATS_SUIVI[s.etat].classe}`}>{ETATS_SUIVI[s.etat].nom}</span><span className="text-sm">{s.texte}</span></div>
        <dl className="pros-infos">
          <div><dt>Interlocuteur</dt><dd>{p.interlocuteur || "—"}</dd></div>
          <div><dt>Téléphone</dt><dd>{tel ? <BoutonAppel tel={p.telephone} nom={p.nom} prospectId={peutAgir ? p.id : undefined} className="font-semibold text-primary">{p.telephone}</BoutonAppel> : "—"}{tel && <a className="ml-2 text-xs font-semibold text-primary" href={`https://wa.me/${tel.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}</dd></div>
          <div><dt>Commercial</dt><dd>{nomU(p.commercialId)}</dd></div>
          <div><dt>Catégorie</dt><dd>{p.categorie}</dd></div>
          <div><dt>Source</dt><dd>{p.source ?? "—"}</dd></div>
          <div><dt>Identifié le</dt><dd>{dateFr(p.identifieLe)}</dd></div>
          <div><dt>Potentiel annuel</dt><dd>{p.potentiel ? fcfa(p.potentiel) : "—"}</dd></div>
          <div><dt>Localisation</dt><dd>{p.region} · {p.ville}{p.quartier ? ` · ${p.quartier}` : ""}{p.position && <a className="ml-2 text-xs font-semibold text-primary" href={`https://www.google.com/maps/search/?api=1&query=${p.position[0]},${p.position[1]}`} target="_blank" rel="noopener noreferrer">Itinéraire</a>}</dd></div>
        </dl>
        {peutAgir && !type && (
          <div>
            <p className="mb-2 text-sm font-semibold">Enregistrer une action</p>
            <div className="pros-boutons-actions">{ACTIONS.filter((x) => e >= x.min).map((x) => <button key={x.type} type="button" className={`btn ${x.type === "perte" ? "btn-ghost" : x.type === "conversion" ? "btn-primary" : "btn-outline"}`} onClick={() => ouvrirForm(x.type)}><x.icone />{x.nom}</button>)}</div>
          </div>
        )}
        {type && (
          <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <p className="font-semibold sm:col-span-2">{ACTIONS.find((x) => x.type === type)!.nom}</p>
            {type === "perte" ? (
              <Field label="Motif"><input className="input" value={f.motif} onChange={(x) => setF({ ...f, motif: x.target.value })} placeholder="Ex. : déjà engagé avec un concurrent" /></Field>
            ) : <>
              <Field label="Date"><input type="date" className="input" max={auj()} value={f.date} onChange={(x) => setF({ ...f, date: x.target.value })} /></Field>
              {(type === "contact" || type === "relance") && <>
                <Field label="Canal"><select className="input" value={f.canal} onChange={(x) => setF({ ...f, canal: x.target.value })}>{CANAUX.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <Field label="Interlocuteur joint ?"><select className="input" value={f.abouti ? "1" : "0"} onChange={(x) => setF({ ...f, abouti: x.target.value === "1" })}><option value="1">Oui, contact abouti</option><option value="0">Non, à recontacter</option></select></Field>
              </>}
              {type === "qualification" && <Field label="Résultat"><select className="input" value={f.issue} onChange={(x) => setF({ ...f, issue: x.target.value as "positive" | "negative" })}><option value="positive">Positive : besoin et budget confirmés</option><option value="negative">Négative</option></select></Field>}
              {type === "conversion" && <Field label={`Montant de la première commande ou du marché (${d.entreprise.devise})`}><input className="input tabular" inputMode="numeric" value={f.montant} onChange={(x) => setF({ ...f, montant: x.target.value })} /></Field>}
              <Field label="Note"><input className="input" value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} placeholder="Ce qui a été dit, décidé…" /></Field>
              {type !== "conversion" && <>
                <Field label="Prochaine action"><input className="input" value={f.objet} onChange={(x) => setF({ ...f, objet: x.target.value })} placeholder="Ex. : relance du devis" /></Field>
                <Field label="Prévue le"><input type="date" className="input" min={auj()} value={f.dateP} onChange={(x) => setF({ ...f, dateP: x.target.value })} /></Field>
              </>}
            </>}
          </div>
        )}
        <div>
          <p className="mb-2 text-sm font-semibold">Historique des actions</p>
          {p.actions.length === 0 ? <p className="text-sm text-muted-foreground">Aucune action enregistrée : le premier contact reste à faire.</p> : (
            <ol className="pros-timeline">
              {[...p.actions].sort((a, b) => (a.date < b.date ? 1 : -1)).map((a) => (
                <li key={a.id}><span className="pros-timeline-date tabular">{dateFr(a.date)}</span>
                  <span className="min-w-0"><b>{ACTIONS.find((x) => x.type === a.type)?.nom}</b>{a.canal ? ` · ${a.canal}` : ""}{a.abouti === false ? " · non abouti" : ""}{a.issue ? ` · ${a.issue === "positive" ? "positive" : "négative"}` : ""}{a.montant ? ` · ${fcfa(a.montant)}` : ""}<span className="block text-xs text-muted-foreground">{nomU(a.par)}{a.note ? ` · ${a.note}` : ""}{a.prochaine ? ` · prochaine action : ${a.prochaine.objet} le ${dateFr(a.prochaine.date)}` : ""}</span></span>
                </li>
              ))}
              <li><span className="pros-timeline-date tabular">{dateFr(p.identifieLe)}</span><span><b>Identification</b>{p.source ? ` · ${p.source}` : ""}</span></li>
            </ol>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function NouveauProspect({ ouvert, fermer, commerciaux, ouvrir }: { ouvert: boolean; fermer: () => void; commerciaux: { id: string; nom: string }[]; ouvrir: (id: string) => void }) {
  const { d, moi, modifier } = useStore();
  const toast = useToast();
  const vide = { nom: "", categorie: Object.keys(CATEGORIES_PROSPECT)[0], type: "", interlocuteur: "", telephone: "", email: "", ville: "Douala", quartier: "", commercialId: "", source: SOURCES[0] as string, potentiel: "", objet: "Premier contact", dateP: auj(), position: null as [number, number] | null };
  const [f, setF] = useState(vide);
  const [gps, setGps] = useState<"" | "attente" | "ok" | "refus">("");
  useEffect(() => { if (ouvert) { setF({ ...vide, commercialId: moi?.role === "commercial" ? moi.id : commerciaux[0]?.id ?? moi?.id ?? "" }); setGps(""); } }, [ouvert]); // eslint-disable-line react-hooks/exhaustive-deps
  const types = CATEGORIES_PROSPECT[f.categorie] ?? [];
  const quartiers = Object.keys(VILLES[f.ville]?.quartiers ?? {});
  const doublon = useMemo(() => (d?.prospects ?? []).find((p) => f.nom.trim().length > 3 && p.nom.toLowerCase() === f.nom.trim().toLowerCase() && p.ville === f.ville), [d?.prospects, f.nom, f.ville]);
  if (!d || !moi) return null;
  const capter = () => {
    if (!navigator.geolocation) { setGps("refus"); return; }
    setGps("attente");
    navigator.geolocation.getCurrentPosition((pos) => { setF((x) => ({ ...x, position: [+pos.coords.latitude.toFixed(5), +pos.coords.longitude.toFixed(5)] })); setGps("ok"); }, () => setGps("refus"), { enableHighAccuracy: true, timeout: 12000 });
  };
  const creer = () => {
    if (f.nom.trim().length < 2) return toast("Indiquez le nom du prospect.");
    if (f.telephone && !/^\+?[0-9 ]{8,16}$/.test(f.telephone.trim())) return toast("Téléphone : format attendu +237 6XX XX XX XX.");
    if (!f.commercialId) return toast("Choisissez le commercial qui suivra ce prospect.");
    const id = uid("pr");
    const p: Prospect = {
      id, ref: prochaineRef(d), nom: f.nom.trim(), categorie: f.categorie, type: f.type || types[0] || f.categorie, interlocuteur: f.interlocuteur.trim() || undefined,
      telephone: f.telephone.trim() || undefined, email: f.email.trim() || undefined, region: VILLES[f.ville]?.region ?? "Littoral", ville: f.ville, quartier: f.quartier || undefined,
      position: f.position ?? undefined, commercialId: f.commercialId, source: f.source, identifieLe: auj(), potentiel: Number(f.potentiel.replace(/\D/g, "")) || undefined,
      actions: [], prochaine: f.objet.trim() && f.dateP ? { objet: f.objet.trim(), date: f.dateP } : undefined,
    };
    modifier("Prospect identifié", p.nom, `${p.ref} · ${p.ville}${p.quartier ? `, ${p.quartier}` : ""} · suivi par ${commerciaux.find((c) => c.id === p.commercialId)?.nom ?? moi.nom}`, (x) => ({ ...x, prospects: [...(x.prospects ?? []), p] }));
    toast(`Prospect « ${p.nom} » enregistré.`);
    ouvrir(id);
  };
  return (
    <Dialog ouvert={ouvert} fermer={fermer} large icone={Plus} titre="Nouveau prospect" sousTitre="Identification : qui, où, et la première action à faire"
      pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-primary" onClick={creer}>Enregistrer le prospect</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom de l'établissement ou du client"><input className="input" value={f.nom} onChange={(x) => setF({ ...f, nom: x.target.value })} placeholder="Ex. : Hôtel La Sanaga" /></Field>
        <Field label="Catégorie"><select className="input" value={f.categorie} onChange={(x) => setF({ ...f, categorie: x.target.value, type: "" })}>{Object.keys(CATEGORIES_PROSPECT).map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Type"><select className="input" value={f.type || types[0]} onChange={(x) => setF({ ...f, type: x.target.value })}>{types.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Interlocuteur"><input className="input" value={f.interlocuteur} onChange={(x) => setF({ ...f, interlocuteur: x.target.value })} placeholder="Ex. : M. Fouda, directeur" /></Field>
        <Field label="Téléphone"><input className="input" inputMode="tel" value={f.telephone} onChange={(x) => setF({ ...f, telephone: x.target.value })} placeholder="+237 6XX XX XX XX" /></Field>
        <Field label="Courriel (facultatif)"><input className="input" inputMode="email" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} /></Field>
        <Field label="Ville"><select className="input" value={f.ville} onChange={(x) => setF({ ...f, ville: x.target.value, quartier: "" })}>{Object.keys(VILLES).map((v) => <option key={v}>{v}</option>)}</select></Field>
        {quartiers.length > 0 ? <Field label="Quartier"><select className="input" value={f.quartier} onChange={(x) => setF({ ...f, quartier: x.target.value })}><option value="">Choisir</option>{quartiers.map((q) => <option key={q}>{q}</option>)}</select></Field> : <div />}
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm">
          <button type="button" className="btn btn-outline btn-sm" onClick={capter} disabled={gps === "attente"}><Crosshair />{gps === "attente" ? "Localisation…" : "Utiliser ma position sur place"}</button>
          <span className="text-muted-foreground">{gps === "ok" && f.position ? `Position enregistrée (${f.position[0]}, ${f.position[1]})` : gps === "refus" ? "Position indisponible : la ville et le quartier suffisent." : "Facultatif : le prospect sera placé exactement sur la carte."}</span>
        </div>
        <Field label="Commercial"><select className="input" value={f.commercialId} disabled={moi.role === "commercial"} onChange={(x) => setF({ ...f, commercialId: x.target.value })}>{(moi.role === "commercial" ? [{ id: moi.id, nom: moi.nom }] : commerciaux.length ? commerciaux : [{ id: moi.id, nom: moi.nom }]).map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></Field>
        <Field label="Source"><select className="input" value={f.source} onChange={(x) => setF({ ...f, source: x.target.value })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label={`Potentiel annuel estimé (${d.entreprise.devise}, facultatif)`}><input className="input tabular" inputMode="numeric" value={f.potentiel} onChange={(x) => setF({ ...f, potentiel: x.target.value })} /></Field>
        <div />
        <Field label="Première action"><input className="input" value={f.objet} onChange={(x) => setF({ ...f, objet: x.target.value })} /></Field>
        <Field label="Prévue le"><input type="date" className="input" min={auj()} value={f.dateP} onChange={(x) => setF({ ...f, dateP: x.target.value })} /></Field>
        {doublon && <p className="pros-doublon sm:col-span-2"><TriangleAlert size={16} />Un prospect « {doublon.nom} » existe déjà à {doublon.ville} ({doublon.ref}). Vérifiez avant d'enregistrer un doublon.</p>}
      </div>
    </Dialog>
  );
}
