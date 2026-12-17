// Registres et analyses des faits suivis, selon la démarche Yapithe :
// faits → axes d'analyse à plusieurs niveaux (listes déroulantes en cascade) → questions quantitatives et qualitatives,
// avec pour chaque « nombre de … » sa « liste de … », et les questions des cas particuliers (délais, débuts et fins).
import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search, Hash, Coins, Scale, ListChecks, Clock, X, Banknote } from "lucide-react";
import { useStore } from "@/lib/store";
import { usePeriode, PERIODES } from "@/lib/periode";
import { peut, projetsVisibles } from "@/lib/perm";
import { voc } from "@/lib/vocab";
import { POSTES } from "@/lib/seed";
import { stadesDe } from "@/lib/filiere";
import { aujourdhui, avancementUnite, budgetUnite, dateFr, fcfa, kg } from "@/lib/calc";
import { Field, Metric, Panel, Vide } from "@/components/ui";
import { TableAvancements, TableDepenses, STATUTS } from "@/components/listes";
import type { Donnees, Projet, Unite, Poste } from "@/lib/types";

export type Fait = "depenses" | "avancement" | "recettes" | "recoltes";

const jours = (a: string, b: string) => Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / 86400000);
const TOLERANCE = 3; // jours : « à temps » à 3 jours près

// ── Filtres en cascade : niveau 1 projet → niveau 2 unité → niveau 3 poste ──
function useCascade(projets: Projet[]) {
  const [projetId, setProjetId] = useState("");
  const [uniteId, setUniteId] = useState("");
  const [poste, setPoste] = useState<Poste | "">("");
  const p = projets.find((x) => x.id === projetId);
  return {
    projetId, uniteId, poste, p,
    setProjetId: (v: string) => { setProjetId(v); setUniteId(""); },
    setUniteId, setPoste,
    garde: (x: { projetId: string; uniteId?: string; poste?: Poste }) => (!projetId || x.projetId === projetId) && (!uniteId || x.uniteId === uniteId) && (!poste || x.poste === poste),
  };
}

function Cascade({ c, projets, niveau, d, avecPoste = false }: { c: ReturnType<typeof useCascade>; projets: Projet[]; niveau: number; d: Donnees; avecPoste?: boolean }) {
  const v = voc(d.entreprise.secteur);
  return (
    <div className="filtres">
      {niveau >= 1 && <Field label={v.Projet}><select className="select-field" value={c.projetId} onChange={(e) => c.setProjetId(e.target.value)}><option value="">Tous</option>{projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select></Field>}
      {niveau >= 2 && <Field label={v.Unite}><select className="select-field" value={c.uniteId} onChange={(e) => c.setUniteId(e.target.value)} disabled={!c.p}><option value="">{c.p ? "Toutes" : `Choisir d'abord ${v.projet === "campagne" ? "une campagne" : "un chantier"}`}</option>{c.p?.unites.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>}
      {niveau >= 3 && avecPoste && <Field label="Poste"><select className="select-field" value={c.poste} onChange={(e) => c.setPoste(e.target.value as Poste | "")}><option value="">Tous</option>{Object.entries(POSTES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
    </div>
  );
}

// ── Question avec sa liste ──
function Question({ q, valeur, liste, colonnes }: { q: string; valeur: ReactNode; liste?: ReactNode[][]; colonnes?: string[] }) {
  const [ouvert, setOuvert] = useState(false);
  const n = liste?.length ?? 0;
  return (
    <div className="question">
      <button onClick={() => liste && setOuvert(!ouvert)} disabled={!liste}>
        {liste ? <ChevronDown size={16} className={`shrink-0 text-muted-foreground transition-transform ${ouvert ? "rotate-180" : ""}`} /> : <span className="w-4" />}
        <span className="text-sm font-medium leading-snug">{q}</span>
        <span className="q-valeur text-sm">{valeur}</span>
      </button>
      {ouvert && liste && (
        <div className="scroll-x border-t bg-background px-4 py-3">
          {n === 0 ? <p className="py-2 text-sm text-muted-foreground">Liste vide.</p> : (
            <table className="data-table min-w-[560px] bg-card"><thead><tr>{colonnes!.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{liste.map((l, i) => <tr key={i}>{l.map((x, j) => <td key={j} className="text-sm">{x}</td>)}</tr>)}</tbody></table>
          )}
        </div>
      )}
    </div>
  );
}

function Bloc({ titre, icone: I, children }: { titre: string; icone: React.ComponentType<{ size?: number }>; children: ReactNode }) {
  return <Panel titre={<span className="flex items-center gap-2"><I size={17} />{titre}</span>}>{children}</Panel>;
}

function Axes({ axes, axe, setAxe }: { axes: string[]; axe: number; setAxe: (i: number) => void }) {
  return <div className="tabs">{axes.map((a, i) => <button key={a} className={`tab ${axe === i ? "is-active" : ""}`} onClick={() => setAxe(i)}>{a}</button>)}</div>;
}

const nb = (n: number) => n.toLocaleString("fr-FR");
type Tri = "a_traiter" | "recent" | "ancien" | "montant";
const PAR_PAGE = 25;

function Pagination({ total, page, max, setPage }: { total: number; page: number; max: number; setPage: (n: number) => void }) {
  if (max <= 1) return null;
  const debut = (page - 1) * PAR_PAGE + 1, fin = Math.min(total, page * PAR_PAGE);
  const pages = [...new Set([1, page - 1, page, page + 1, max])].filter((n) => n >= 1 && n <= max).sort((a, b) => a - b);
  return (
    <div className="pagination">
      <p className="text-sm text-muted-foreground"><b className="text-foreground tabular">{nb(debut)}–{nb(fin)}</b> sur <span className="tabular">{nb(total)}</span></p>
      <div className="flex items-center gap-1.5">
        <button className="btn btn-outline btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Page précédente"><ChevronLeft /><span className="max-sm:sr-only">Précédent</span></button>
        {pages.map((n, i) => <span key={n} className="flex items-center gap-1.5">{i > 0 && n - pages[i - 1] > 1 && <span className="px-1 text-muted-foreground">…</span>}<button className={`page-num ${n === page ? "is-on" : ""}`} onClick={() => setPage(n)} aria-current={n === page ? "page" : undefined}>{n}</button></span>)}
        <button className="btn btn-outline btn-sm" disabled={page === max} onClick={() => setPage(page + 1)} aria-label="Page suivante"><span className="max-sm:sr-only">Suivant</span><ChevronRight /></button>
      </div>
    </div>
  );
}

// ════════════════════════════ REGISTRES ════════════════════════════
export function Registre({ fait }: { fait: Fait }) {
  const { d, moi } = useStore();
  const { dans, periode } = usePeriode();
  const projets = d && moi ? projetsVisibles(moi, d.projets) : [];
  const c = useCascade(projets);
  const [statut, setStatut] = useState("");
  const [q, setQ] = useState("");
  const [tri, setTri] = useState<Tri>(moi && peut.valider(moi.role) ? "a_traiter" : "recent");
  const [page, setPage] = useState(1);
  if (!d || !moi) return null;
  const v = voc(d.entreprise.secteur);
  const vis = projets.map((p) => p.id);
  const filtresActifs = [c.projetId, c.uniteId, c.poste, statut, q].filter(Boolean).length;
  const effacer = () => { c.setProjetId(""); c.setPoste(""); setStatut(""); setQ(""); setPage(1); };
  const ordonner = <T extends { date: string; statut?: string; montant?: number }>(l: T[]) => [...l].sort((a, b) => {
    if (tri === "a_traiter" && (a.statut === "en_attente") !== (b.statut === "en_attente")) return a.statut === "en_attente" ? -1 : 1;
    if (tri === "montant") return (b.montant ?? 0) - (a.montant ?? 0);
    if (tri === "ancien") return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  });
  const decouper = <T,>(l: T[]) => { const max = Math.max(1, Math.ceil(l.length / PAR_PAGE)); const pg = Math.min(page, max); return { morceau: l.slice((pg - 1) * PAR_PAGE, pg * PAR_PAGE), pg, max }; };
  const pied = (total: number, pg: number, max: number) => <Pagination total={total} page={pg} max={max} setPage={(n) => { setPage(n); scrollTo({ top: 0, behavior: "smooth" }); }} />;
  const titre = { depenses: "Registre des dépenses", avancement: `Registre ${d.entreprise.secteur === "BTP" ? "de l'avancement des travaux" : "des stades culturaux"}`, recettes: `Registre des ${d.entreprise.secteur === "BTP" ? "décomptes et encaissements" : "ventes et encaissements"}`, recoltes: "Registre des récoltes et pertes" }[fait];
  const entete = (
    <div className="space-y-4">
      <div><p className="eyebrow">Registre & suivi qualitatif · {PERIODES[periode]}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">{titre}</h1></div>
      <div className="filtres">
        <Cascade c={c} projets={projets} niveau={2} d={d} />
        {fait === "depenses" && <Field label="Poste"><select className="select-field" value={c.poste} onChange={(e) => c.setPoste(e.target.value as Poste | "")}><option value="">Tous</option>{Object.entries(POSTES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
        {(fait === "depenses" || fait === "avancement") && <Field label="Statut"><select className="select-field" value={statut} onChange={(e) => setStatut(e.target.value)}><option value="">Tous</option>{Object.entries(STATUTS).slice(0, 3).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
        <Field label="Recherche"><span className="recherche"><Search size={15} /><input className="select-field w-64 !pl-9" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Libellé, fournisseur, note…" /></span></Field>
        {fait !== "recettes" && <Field label="Trier par"><select className="select-field" value={tri} onChange={(e) => setTri(e.target.value as Tri)}>{peut.valider(moi.role) && <option value="a_traiter">À valider en premier</option>}<option value="recent">Plus récentes</option><option value="ancien">Plus anciennes</option>{fait === "depenses" && <option value="montant">Montant décroissant</option>}</select></Field>}
        {filtresActifs > 0 && <button className="btn btn-ghost btn-sm mb-1" onClick={effacer}><X />Effacer les filtres ({filtresActifs})</button>}
      </div>
    </div>
  );
  const txt = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());

  if (fait === "depenses") {
    const l = ordonner(d.depenses.filter((x) => vis.includes(x.projetId) && c.garde(x) && dans(x.date) && (!statut || x.statut === statut) && txt(`${x.libelle} ${x.fournisseur}`)));
    const { morceau, pg, max } = decouper(l);
    const enAttente = l.filter((x) => x.statut === "en_attente").length;
    return <div className="space-y-6">{entete}<Panel titre={<span>{nb(l.length)} dépenses · {fcfa(l.reduce((s, x) => s + x.montant, 0))}{enAttente > 0 && <span className="tag tag-attente ml-3 align-middle">{nb(enAttente)} à valider</span>}</span>}><TableDepenses depenses={morceau} actions vide="Aucune dépense pour ces filtres." />{pied(l.length, pg, max)}</Panel></div>;
  }
  if (fait === "avancement" || fait === "recoltes") {
    const l = ordonner(d.avancements.filter((x) => vis.includes(x.projetId) && c.garde(x) && dans(x.date) && (!statut || x.statut === statut) && txt(`${x.note} ${x.stade ?? ""}`) && (fait === "avancement" || (x.recolteKg ?? 0) > 0)));
    const { morceau, pg, max } = decouper(l);
    return <div className="space-y-6">{entete}<Panel titre={`${nb(l.length)} déclarations`}><TableAvancements avancements={morceau} actions vide="Aucune déclaration pour ces filtres." />{pied(l.length, pg, max)}</Panel></div>;
  }
  const toutes = d.recettes.filter((x) => vis.includes(x.projetId) && (!c.projetId || x.projetId === c.projetId) && dans(x.date) && txt(x.libelle)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const { morceau: l, pg, max } = decouper(toutes);
  return (
    <div className="space-y-6">{entete}
      <Panel titre={`${nb(toutes.length)} ${d.entreprise.secteur === "BTP" ? "factures" : "ventes"} · ${fcfa(toutes.reduce((s, x) => s + x.montant, 0))}`}>
        {l.length === 0 ? <Vide titre="Rien à afficher" texte="Aucune recette pour ces filtres." /> : (
          <div className="scroll-x"><table className="data-table min-w-[760px]"><thead><tr><th>Libellé</th><th>{v.Projet}</th><th>Date / échéance</th><th>Montant</th><th>Encaissé</th><th>Reste dû</th></tr></thead><tbody>
            {l.map((r) => <tr key={r.id}><td className="font-semibold">{r.libelle}{r.quantiteKg ? <p className="text-xs font-normal text-muted-foreground">{kg(r.quantiteKg)}</p> : null}</td><td className="text-sm">{d.projets.find((p) => p.id === r.projetId)?.nom}</td><td className="text-sm">{dateFr(r.date)}{r.echeance && <p className="text-xs text-muted-foreground">échéance {dateFr(r.echeance)}</p>}</td><td className="tabular">{fcfa(r.montant)}</td><td className="tabular">{fcfa(r.encaisse)}</td><td className={`tabular font-semibold ${r.montant - r.encaisse > 0 ? "text-destructive" : "text-success"}`}>{fcfa(r.montant - r.encaisse)}</td></tr>)}
          </tbody></table></div>
        )}
        {pied(toutes.length, pg, max)}
      </Panel>
    </div>
  );
}

// ════════════════════════════ ANALYSES ════════════════════════════
export function Analyses({ fait }: { fait: Fait }) {
  const { d, moi } = useStore();
  const { dans, periode } = usePeriode();
  const projets = d && moi ? projetsVisibles(moi, d.projets) : [];
  const c = useCascade(projets);
  const [axe, setAxe] = useState(0);
  if (!d || !moi) return null;
  const s = d.entreprise.secteur;
  const v = voc(s);
  const vis = projets.map((p) => p.id);
  const nomP = (id: string) => d.projets.find((p) => p.id === id)?.nom ?? "";
  const auteur = (id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const nomU = (pid: string, uid: string) => d.projets.find((p) => p.id === pid)?.unites.find((u) => u.id === uid)?.nom ?? "";
  const entete = (titre: string, axes: string[], niveau: number, avecPoste = false) => (
    <div className="space-y-4">
      <div><p className="eyebrow">Analyses · démarche Yapithe · {PERIODES[periode]}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">{titre}</h1></div>
      <Axes axes={axes} axe={axe} setAxe={setAxe} />
      {niveau > 0 && <Cascade c={c} projets={projets} niveau={niveau} d={d} avecPoste={avecPoste} />}
    </div>
  );

  // ─────────── DÉPENSES ───────────
  if (fait === "depenses") {
    const axes = ["Synthèse", `Par ${v.projet}`, `Par ${v.unite}`, "Par poste", "Par fournisseur", "Par moyen de paiement"];
    const niveau = [3, 0, 1, 2, 3, 3][axe];
    const base = d.depenses.filter((x) => vis.includes(x.projetId) && dans(x.date) && c.garde({ projetId: x.projetId, uniteId: x.uniteId, poste: x.poste })).sort((a, b) => (a.date < b.date ? 1 : -1));
    const val = base.filter((x) => x.statut === "validee");
    const att = base.filter((x) => x.statut === "en_attente");
    const rej = base.filter((x) => x.statut === "rejetee");
    const esp = val.filter((x) => x.paiement === "especes");
    const ligne = (x: (typeof base)[number]) => [dateFr(x.date), x.libelle, nomP(x.projetId), nomU(x.projetId, x.uniteId), fcfa(x.montant)];
    const cols = ["Date", "Dépense", v.Projet, v.Unite, "Montant"];
    const groupe = (cle: (x: (typeof base)[number]) => string, budget?: (k: string) => number) => {
      const m = new Map<string, { n: number; m: number }>();
      for (const x of val) { const k = cle(x); const e = m.get(k) ?? { n: 0, m: 0 }; e.n++; e.m += x.montant; m.set(k, e); }
      return [...m.entries()].sort((a, b) => b[1].m - a[1].m).map(([k, e]) => ({ k, ...e, b: budget?.(k) }));
    };
    let tableau: { k: string; n: number; m: number; b?: number }[] = [];
    if (axe === 1) tableau = groupe((x) => nomP(x.projetId), (k) => d.projets.find((p) => p.nom === k)?.budget.reduce((s2, l) => s2 + l.montant, 0) ?? 0);
    if (axe === 2) tableau = groupe((x) => `${nomU(x.projetId, x.uniteId)} — ${nomP(x.projetId)}`, (k) => { for (const p of d.projets) for (const u of p.unites) if (`${u.nom} — ${p.nom}` === k) return budgetUnite(p, u.id); return 0; });
    if (axe === 3) tableau = groupe((x) => POSTES[x.poste], (k) => projets.filter((p) => !c.projetId || p.id === c.projetId).flatMap((p) => p.budget).filter((l) => POSTES[l.poste] === k && (!c.uniteId || l.uniteId === c.uniteId)).reduce((s2, l) => s2 + l.montant, 0));
    if (axe === 4) tableau = groupe((x) => x.fournisseur || "Non renseigné");
    if (axe === 5) tableau = groupe((x) => ({ especes: "Espèces", banque: "Banque", mobile_money: "Mobile money", cheque: "Chèque" })[x.paiement]);
    const depassePostes = projets.filter((p) => !c.projetId || p.id === c.projetId).flatMap((p) => p.budget.map((l) => ({ p, l, r: d.depenses.filter((x) => x.projetId === p.id && x.uniteId === l.uniteId && x.poste === l.poste && x.statut === "validee").reduce((s2, x) => s2 + x.montant, 0) }))).filter((x) => x.r > x.l.montant);
    const vieilles = att.filter((x) => jours(x.date, aujourdhui()) > 3);
    return (
      <div className="space-y-6">
        {entete("Analyses des dépenses", axes, niveau, true)}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Montant des dépenses validées" icone={Coins} valeur={fcfa(val.reduce((s2, x) => s2 + x.montant, 0))} sous={`${nb(val.length)} dépenses`}
            detail={() => ({ colonnes: ["Dépense", "Date", v.Projet, v.Unite, "Poste", "Fournisseur", "Paiement", "Montant", "Saisie par"], lignes: [...val].sort((a, b) => b.montant - a.montant).map((x) => [x.libelle, dateFr(x.date), nomP(x.projetId), nomU(x.projetId, x.uniteId), POSTES[x.poste], x.fournisseur || "—", ({ especes: "Espèces", banque: "Banque", mobile_money: "Mobile money", cheque: "Chèque" } as Record<string, string>)[x.paiement] ?? x.paiement, fcfa(x.montant), auteur(x.auteurId)]), total: `Total ${fcfa(val.reduce((t, x) => t + x.montant, 0))}` })} />
          <Metric label="Montant en attente de validation" icone={Clock} ton="accent" ligne="line-2" valeur={fcfa(att.reduce((s2, x) => s2 + x.montant, 0))} sous={`${nb(att.length)} dépenses`}
            detail={() => ({ texte: "Dépenses saisies, en attente de validation, les plus anciennes d'abord.", colonnes: [...["Dépense", "Date", v.Projet, v.Unite, "Poste", "Fournisseur", "Paiement", "Montant", "Saisie par"], "Attente"], vide: "Aucune dépense en attente.", lignes: [...att].sort((a, b) => (a.date < b.date ? -1 : 1)).map((x) => [...[x.libelle, dateFr(x.date), nomP(x.projetId), nomU(x.projetId, x.uniteId), POSTES[x.poste], x.fournisseur || "—", ({ especes: "Espèces", banque: "Banque", mobile_money: "Mobile money", cheque: "Chèque" } as Record<string, string>)[x.paiement] ?? x.paiement, fcfa(x.montant), auteur(x.auteurId)], `${jours(x.date, aujourdhui())} j`]) })} />
          <Metric label="Montant payé en espèces" icone={Banknote} ton="chart-4" ligne="line-3" valeur={fcfa(esp.reduce((s2, x) => s2 + x.montant, 0))} sous={`${nb(esp.length)} dépenses validées`}
            detail={() => ({ texte: "Dépenses validées réglées en espèces : à rapprocher de la caisse.", colonnes: ["Dépense", "Date", v.Projet, v.Unite, "Poste", "Fournisseur", "Paiement", "Montant", "Saisie par"], vide: "Aucune dépense en espèces.", lignes: [...esp].sort((a, b) => b.montant - a.montant).map((x) => [x.libelle, dateFr(x.date), nomP(x.projetId), nomU(x.projetId, x.uniteId), POSTES[x.poste], x.fournisseur || "—", ({ especes: "Espèces", banque: "Banque", mobile_money: "Mobile money", cheque: "Chèque" } as Record<string, string>)[x.paiement] ?? x.paiement, fcfa(x.montant), auteur(x.auteurId)]) })} />
          <Metric label="Montant des dépenses rejetées" icone={Scale} ton="success" ligne="line-1" valeur={fcfa(rej.reduce((s2, x) => s2 + x.montant, 0))} sous={`${nb(rej.length)} dépenses`}
            detail={() => ({ colonnes: ["Dépense", "Date", v.Projet, "Montant", "Saisie par", "Motif du rejet"], vide: "Aucune dépense rejetée.", lignes: rej.map((x) => [x.libelle, dateFr(x.date), nomP(x.projetId), fcfa(x.montant), auteur(x.auteurId), x.motifRejet ?? "—"]) })} />
        </div>
        {axe > 0 && (
          <Panel titre={`Répartition ${axes[axe].toLowerCase()}`}>
            {tableau.length === 0 ? <Vide titre="Rien à afficher" texte="Aucune dépense validée pour ces filtres." /> : (
              <div className="scroll-x"><table className="data-table min-w-[640px]"><thead><tr><th>{axes[axe].replace("Par ", "").replace(/^./, (x) => x.toUpperCase())}</th><th>Nombre de dépenses</th>{tableau[0].b !== undefined && <th>Budget</th>}<th>Montant dépensé</th>{tableau[0].b !== undefined && <th>Reste au budget</th>}</tr></thead><tbody>
                {tableau.map((t) => <tr key={t.k}><td className="font-semibold">{t.k}</td><td className="tabular">{nb(t.n)}</td>{t.b !== undefined && <td className="tabular">{fcfa(t.b)}</td>}<td className="tabular font-semibold">{fcfa(t.m)}</td>{t.b !== undefined && <td className={`tabular font-semibold ${t.b - t.m < 0 ? "text-destructive" : ""}`}>{fcfa(t.b - t.m)}</td>}</tr>)}
              </tbody></table></div>
            )}
          </Panel>
        )}
        <div className="grid gap-6">
          <Bloc titre="Questions quantitatives" icone={Hash}>
            <Question q="Nombre de dépenses validées" valeur={nb(val.length)} liste={val.map(ligne)} colonnes={cols} />
            <Question q="Nombre de dépenses en attente de validation" valeur={nb(att.length)} liste={att.map(ligne)} colonnes={cols} />
            <Question q="Nombre de dépenses rejetées" valeur={nb(rej.length)} liste={rej.map((x) => [...ligne(x).slice(0, 3), x.motifRejet ?? "", fcfa(x.montant)])} colonnes={["Date", "Dépense", v.Projet, "Motif", "Montant"]} />
            <Question q={`Nombre de dépenses au-dessus du seuil de double validation (${fcfa(d.entreprise.seuilDoubleValidation)})`} valeur={nb(base.filter((x) => x.montant > d.entreprise.seuilDoubleValidation).length)} liste={base.filter((x) => x.montant > d.entreprise.seuilDoubleValidation).map(ligne)} colonnes={cols} />
            <Question q="Nombre de dépenses payées en espèces" valeur={nb(esp.length)} liste={esp.map(ligne)} colonnes={cols} />
          </Bloc>
          <Bloc titre="Questions qualitatives" icone={ListChecks}>
            <Question q="Quels postes ont dépassé leur budget ?" valeur={`${nb(depassePostes.length)} postes`} liste={depassePostes.map((x) => [x.p.nom, nomU(x.p.id, x.l.uniteId), POSTES[x.l.poste], fcfa(x.l.montant), fcfa(x.r - x.l.montant)])} colonnes={[v.Projet, v.Unite, "Poste", "Budget", "Dépassement"]} />
            <Question q="Quelles dépenses attendent une validation depuis plus de 3 jours ?" valeur={`${nb(vieilles.length)}`} liste={vieilles.map((x) => [...ligne(x), `${jours(x.date, aujourdhui())} jours`])} colonnes={[...cols, "Attente à date"]} />
            <Question q="Quels fournisseurs concentrent le plus de dépenses ?" valeur="" liste={groupe((x) => x.fournisseur || "Non renseigné").slice(0, 5).map((t) => [t.k, nb(t.n), fcfa(t.m)])} colonnes={["Fournisseur", "Nombre", "Montant"]} />
            <Question q={`Quelles dépenses importantes ont été payées en espèces (plus de ${fcfa(500000)}) ?`} valeur={nb(esp.filter((x) => x.montant > 500000).length)} liste={esp.filter((x) => x.montant > 500000).map(ligne)} colonnes={cols} />
          </Bloc>
        </div>
      </div>
    );
  }

  // ─────────── AVANCEMENT (sujets = lots ou parcelles) ───────────
  if (fait === "avancement") {
    const axes = ["Délais de début et de fin", "État par étape", `Parcours par ${v.unite}`];
    const sujets: { p: Projet; u: Unite }[] = projets.filter((p) => !c.projetId || p.id === c.projetId).flatMap((p) => p.unites.filter((u) => !c.uniteId || u.id === c.uniteId).map((u) => ({ p, u })));
    const t = aujourdhui();
    const info = sujets.map(({ p, u }) => {
      const dates = [...d.depenses.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee").map((x) => x.date), ...d.avancements.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee").map((x) => x.date)].sort();
      const debutReel = dates[0];
      const fin = d.avancements.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee" && x.pourcentage >= 100).map((x) => x.date).sort()[0];
      return { p, u, debutReel, finReelle: fin, av: avancementUnite(d, p.id, u.id) };
    });
    const L = (x: (typeof info)[number], extra: ReactNode[] = []) => [x.p.nom, x.u.nom, dateFr(x.u.debutPrevu), dateFr(x.u.finPrevue), `${x.av} %`, ...extra];
    const C = [v.Projet, v.Unite, "Début prévu", "Fin prévue", "Avancement"];
    const debAT = info.filter((x) => x.debutReel && Math.abs(jours(x.u.debutPrevu, x.debutReel)) <= TOLERANCE);
    const debApres = info.filter((x) => x.debutReel && jours(x.u.debutPrevu, x.debutReel) > TOLERANCE);
    const debAvant = info.filter((x) => x.debutReel && jours(x.u.debutPrevu, x.debutReel) < -TOLERANCE);
    const pasDebute = info.filter((x) => !x.debutReel && x.u.debutPrevu < t);
    const finAT = info.filter((x) => x.finReelle && Math.abs(jours(x.u.finPrevue, x.finReelle)) <= TOLERANCE);
    const finApres = info.filter((x) => x.finReelle && jours(x.u.finPrevue, x.finReelle) > TOLERANCE);
    const finAvant = info.filter((x) => x.finReelle && jours(x.u.finPrevue, x.finReelle) < -TOLERANCE);
    const pasFini = info.filter((x) => !x.finReelle && x.u.finPrevue < t);
    const etapes = s === "AGRI" ? stadesDe(d).map((e) => ({ nom: e.stade, test: (a: number) => a === e.pct })).concat([{ nom: "Pas encore démarré", test: (a: number) => a === 0 }]) : [
      { nom: "Non démarré (0 %)", test: (a: number) => a === 0 }, { nom: "Démarré (1 à 49 %)", test: (a: number) => a > 0 && a < 50 }, { nom: "Avancé (50 à 99 %)", test: (a: number) => a >= 50 && a < 100 }, { nom: "Terminé (100 %)", test: (a: number) => a >= 100 },
    ];
    return (
      <div className="space-y-6">
        {entete(`Analyses — ${v.avancement.toLowerCase()}`, axes, 2)}
        {axe === 0 && (
          <div className="grid gap-6">
            <Bloc titre={`Début des ${v.unites.toLowerCase()} (à ${TOLERANCE} jours près)`} icone={Clock}>
              <Question q={`Nombre de ${v.unites.toLowerCase()} ayant débuté à temps`} valeur={nb(debAT.length)} liste={debAT.map((x) => L(x, [dateFr(x.debutReel!)]))} colonnes={[...C, "Début réel"]} />
              <Question q={`Nombre de ${v.unites.toLowerCase()} ayant débuté en retard`} valeur={nb(debApres.length)} liste={debApres.map((x) => L(x, [dateFr(x.debutReel!), `${jours(x.u.debutPrevu, x.debutReel!)} jours de retard`]))} colonnes={[...C, "Début réel", "Retard"]} />
              <Question q={`Nombre de ${v.unites.toLowerCase()} ayant débuté en avance`} valeur={nb(debAvant.length)} liste={debAvant.map((x) => L(x, [dateFr(x.debutReel!), `${-jours(x.u.debutPrevu, x.debutReel!)} jours d'avance`]))} colonnes={[...C, "Début réel", "Avance"]} />
              <Question q={`Nombre de ${v.unites.toLowerCase()} ayant dépassé la date de début sans avoir débuté`} valeur={nb(pasDebute.length)} liste={pasDebute.map((x) => L(x, [`${jours(x.u.debutPrevu, t)} jours de retard à date`]))} colonnes={[...C, "Retard à date"]} />
            </Bloc>
            <Bloc titre={`Fin des ${v.unites.toLowerCase()} (à ${TOLERANCE} jours près)`} icone={Clock}>
              <Question q={`Nombre de ${v.unites.toLowerCase()} terminé${s === "AGRI" ? "e" : ""}s à temps`} valeur={nb(finAT.length)} liste={finAT.map((x) => L(x, [dateFr(x.finReelle!)]))} colonnes={[...C, "Fin réelle"]} />
              <Question q={`Nombre de ${v.unites.toLowerCase()} terminé${s === "AGRI" ? "e" : ""}s après la date prévue`} valeur={nb(finApres.length)} liste={finApres.map((x) => L(x, [dateFr(x.finReelle!), `${jours(x.u.finPrevue, x.finReelle!)} jours de dépassement`]))} colonnes={[...C, "Fin réelle", "Dépassement"]} />
              <Question q={`Nombre de ${v.unites.toLowerCase()} terminé${s === "AGRI" ? "e" : ""}s avant la date prévue`} valeur={nb(finAvant.length)} liste={finAvant.map((x) => L(x, [dateFr(x.finReelle!), `${-jours(x.u.finPrevue, x.finReelle!)} jours d'avance`]))} colonnes={[...C, "Fin réelle", "Avance"]} />
              <Question q={`Nombre de ${v.unites.toLowerCase()} ayant dépassé la date de fin sans être terminé${s === "AGRI" ? "e" : ""}s`} valeur={nb(pasFini.length)} liste={pasFini.map((x) => L(x, [`${jours(x.u.finPrevue, t)} jours de dépassement à date`]))} colonnes={[...C, "Dépassement à date"]} />
            </Bloc>
          </div>
        )}
        {axe === 1 && (
          <Bloc titre={`État synthétique : ${v.unites.toLowerCase()} à chaque étape`} icone={ListChecks}>
            {etapes.map((e) => { const l = info.filter((x) => e.test(x.av)); return <Question key={e.nom} q={`Nombre de ${v.unites.toLowerCase()} — ${e.nom}`} valeur={nb(l.length)} liste={l.map((x) => L(x))} colonnes={C} />; })}
          </Bloc>
        )}
        {axe === 2 && (
          <Bloc titre={`Parcours de traitement de chaque ${v.unite}`} icone={ListChecks}>
            {info.length === 0 ? <Vide titre="Rien à afficher" texte="Aucune unité pour ces filtres." /> : info.map((x) => {
              const h = d.avancements.filter((a) => a.projetId === x.p.id && a.uniteId === x.u.id).sort((a, b) => (a.date < b.date ? -1 : 1));
              return <Question key={x.u.id} q={`${x.u.nom} — ${x.p.nom}`} valeur={`${x.av} %`} liste={h.map((a) => [dateFr(a.date), a.stade ?? `${a.pourcentage} %`, a.note, STATUTS[a.statut][0]])} colonnes={["Date", "Étape déclarée", "Observation", "Statut"]} />;
            })}
          </Bloc>
        )}
      </div>
    );
  }

  // ─────────── RECETTES (décomptes ou ventes) ───────────
  if (fait === "recettes") {
    const axes = ["Synthèse et délais de paiement", `Par ${v.projet}`];
    const base = d.recettes.filter((r) => vis.includes(r.projetId) && dans(r.date) && (!c.projetId || r.projetId === c.projetId));
    const t = aujourdhui();
    const reste = (r: (typeof base)[number]) => r.montant - r.encaisse;
    const regleesNonEchues = base.filter((r) => reste(r) === 0);
    const echues = base.filter((r) => reste(r) > 0 && r.echeance && r.echeance < t);
    const nonEchues = base.filter((r) => reste(r) > 0 && (!r.echeance || r.echeance >= t));
    const L = (r: (typeof base)[number], extra: ReactNode[] = []) => [r.libelle, nomP(r.projetId), dateFr(r.date), r.echeance ? dateFr(r.echeance) : "—", fcfa(r.montant), fcfa(reste(r)), ...extra];
    const C = ["Libellé", v.Projet, "Date", "Échéance", "Montant", "Reste dû"];
    const parP = projets.filter((p) => !c.projetId || p.id === c.projetId).map((p) => { const l = base.filter((r) => r.projetId === p.id); return { p, n: l.length, m: l.reduce((s2, r) => s2 + r.montant, 0), e: l.reduce((s2, r) => s2 + r.encaisse, 0) }; });
    return (
      <div className="space-y-6">
        {entete(s === "BTP" ? "Analyses des décomptes et encaissements" : "Analyses des ventes et encaissements", axes, 1)}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label={s === "BTP" ? "Montant facturé" : "Montant vendu"} icone={Coins} valeur={fcfa(base.reduce((s2, r) => s2 + r.montant, 0))} sous={`${nb(base.length)} ${s === "BTP" ? "factures" : "ventes"}`}
            detail={() => ({ colonnes: ["Libellé", "Client", v.Projet, "Date", "Échéance", "Montant", "Encaissé", "Reste dû"], lignes: base.map((r) => [r.libelle, d.projets.find((p) => p.id === r.projetId)?.client || "—", nomP(r.projetId), dateFr(r.date), r.echeance ? dateFr(r.echeance) : "—", fcfa(r.montant), fcfa(r.encaisse), fcfa(reste(r))]) })} />
          <Metric label="Montant encaissé" icone={Coins} ton="success" ligne="line-1" valeur={fcfa(base.reduce((s2, r) => s2 + r.encaisse, 0))}
            detail={() => ({ colonnes: ["Libellé", "Client", v.Projet, "Date", "Échéance", "Montant", "Encaissé", "Reste dû"], vide: "Rien d'encaissé sur la période.", lignes: base.filter((r) => r.encaisse > 0).map((r) => [r.libelle, d.projets.find((p) => p.id === r.projetId)?.client || "—", nomP(r.projetId), dateFr(r.date), r.echeance ? dateFr(r.echeance) : "—", fcfa(r.montant), fcfa(r.encaisse), fcfa(reste(r))]) })} />
          <Metric label="Montant restant dû" icone={Scale} ton="accent" ligne="line-2" valeur={fcfa(base.reduce((s2, r) => s2 + reste(r), 0))}
            detail={() => ({ colonnes: ["Libellé", "Client", v.Projet, "Date", "Échéance", "Montant", "Encaissé", "Reste dû"], vide: "Tout est encaissé.", lignes: base.filter((r) => reste(r) > 0).sort((a, b) => reste(b) - reste(a)).map((r) => [r.libelle, d.projets.find((p) => p.id === r.projetId)?.client || "—", nomP(r.projetId), dateFr(r.date), r.echeance ? dateFr(r.echeance) : "—", fcfa(r.montant), fcfa(r.encaisse), fcfa(reste(r))]) })} />
          <Metric label="Montant échu non encaissé" icone={Clock} ton="chart-4" ligne="line-3" valeur={<span className={echues.length ? "text-destructive" : ""}>{fcfa(echues.reduce((s2, r) => s2 + reste(r), 0))}</span>} sous={`${nb(echues.length)} ${s === "BTP" ? "factures" : "ventes"}`}
            detail={() => ({ texte: "Échéance dépassée, montant pas encore encaissé : à relancer.", colonnes: [...["Libellé", "Client", v.Projet, "Date", "Échéance", "Montant", "Encaissé", "Reste dû"], "Retard"], vide: "Aucune créance échue.", lignes: [...echues].sort((a, b) => ((a.echeance ?? "") < (b.echeance ?? "") ? -1 : 1)).map((r) => [...[r.libelle, d.projets.find((p) => p.id === r.projetId)?.client || "—", nomP(r.projetId), dateFr(r.date), r.echeance ? dateFr(r.echeance) : "—", fcfa(r.montant), fcfa(r.encaisse), fcfa(reste(r))], <b className="text-destructive">{jours(r.echeance!, aujourdhui())} j</b>]) })} />
        </div>
        {axe === 0 ? (
          <Bloc titre="Délais de paiement des clients" icone={Clock}>
            <Question q={`Nombre de ${s === "BTP" ? "factures" : "ventes"} entièrement encaissées`} valeur={nb(regleesNonEchues.length)} liste={regleesNonEchues.map((r) => L(r))} colonnes={C} />
            <Question q={`Nombre de ${s === "BTP" ? "factures" : "ventes"} échues non encaissées`} valeur={nb(echues.length)} liste={echues.map((r) => L(r, [`${jours(r.echeance!, t)} jours de retard à date`]))} colonnes={[...C, "Retard à date"]} />
            <Question q={`Nombre de ${s === "BTP" ? "factures" : "ventes"} non encore échues`} valeur={nb(nonEchues.length)} liste={nonEchues.map((r) => L(r, [r.echeance ? `${jours(t, r.echeance)} jours restants` : "Sans échéance"]))} colonnes={[...C, "Délai restant"]} />
          </Bloc>
        ) : (
          <Panel titre={`Par ${v.projet}`}>
            <div className="scroll-x"><table className="data-table min-w-[640px]"><thead><tr><th>{v.Projet}</th><th>Nombre</th><th>Montant</th><th>Encaissé</th><th>Reste dû</th></tr></thead><tbody>
              {parP.map((x) => <tr key={x.p.id}><td className="font-semibold">{x.p.nom}</td><td className="tabular">{nb(x.n)}</td><td className="tabular">{fcfa(x.m)}</td><td className="tabular">{fcfa(x.e)}</td><td className={`tabular font-semibold ${x.m - x.e > 0 ? "text-destructive" : ""}`}>{fcfa(x.m - x.e)}</td></tr>)}
            </tbody></table></div>
          </Panel>
        )}
      </div>
    );
  }

  // ─────────── RÉCOLTES (Agriculture) ───────────
  const axes = [`Par ${v.unite}`, "Par culture"];
  const lignes = projets.filter((p) => !c.projetId || p.id === c.projetId).flatMap((p) => p.unites.filter((u) => !c.uniteId || u.id === c.uniteId).map((u) => {
    const avs = d.avancements.filter((a) => a.projetId === p.id && a.uniteId === u.id && a.statut === "validee" && dans(a.date));
    const rec = avs.reduce((s2, a) => s2 + (a.recolteKg ?? 0), 0), per = avs.reduce((s2, a) => s2 + (a.perteKg ?? 0), 0);
    return { p, u, prevu: u.quantite * (u.rendementPrevuKgHa ?? 0), rec, per, rdt: u.quantite ? rec / u.quantite : 0 };
  }));
  const recoltees = lignes.filter((x) => x.rec > 0);
  const vendu = d.recettes.filter((r) => vis.includes(r.projetId) && (!c.projetId || r.projetId === c.projetId) && dans(r.date)).reduce((s2, r) => s2 + (r.quantiteKg ?? 0), 0);
  const sousRdt = recoltees.filter((x) => x.rdt < (x.u.rendementPrevuKgHa ?? 0));
  const pertes = recoltees.filter((x) => x.per / x.rec > 0.1);
  const L = (x: (typeof lignes)[number]) => [x.p.nom, x.u.nom, x.u.culture ?? "—", kg(x.prevu), kg(x.rec), kg(x.per)];
  const C = [v.Projet, v.Unite, "Culture", "Production prévue", "Récoltée", "Perdue"];
  const cultures = [...new Set(lignes.map((x) => x.u.culture ?? "—"))].map((cu) => { const l = lignes.filter((x) => (x.u.culture ?? "—") === cu); return { cu, ha: l.reduce((s2, x) => s2 + x.u.quantite, 0), prevu: l.reduce((s2, x) => s2 + x.prevu, 0), rec: l.reduce((s2, x) => s2 + x.rec, 0), per: l.reduce((s2, x) => s2 + x.per, 0) }; });
  return (
    <div className="space-y-6">
      {entete("Analyses des récoltes et des pertes", axes, 2)}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Quantité récoltée" icone={Coins} valeur={kg(lignes.reduce((s2, x) => s2 + x.rec, 0))} sous={`Production prévue ${kg(lignes.reduce((s2, x) => s2 + x.prevu, 0))}`}
          detail={() => ({ colonnes: [v.Unite, v.Projet, "Production prévue", "Récolté", "Pertes"], lignes: lignes.map((x) => [x.u.nom, x.p.nom, kg(x.prevu), kg(x.rec), kg(x.per)]) })} />
        <Metric label="Quantité perdue" icone={Scale} ton="accent" ligne="line-2" valeur={<span className={pertes.length ? "text-destructive" : ""}>{kg(lignes.reduce((s2, x) => s2 + x.per, 0))}</span>}
          detail={() => ({ texte: "Pertes déclarées par parcelle, les plus lourdes d'abord.", colonnes: [v.Unite, v.Projet, "Production prévue", "Récolté", "Pertes"], vide: "Aucune perte déclarée.", lignes: lignes.filter((x) => x.per > 0).sort((a, b) => b.per - a.per).map((x) => [x.u.nom, x.p.nom, kg(x.prevu), kg(x.rec), <b className="text-destructive">{kg(x.per)}</b>]) })} />
        <Metric label="Quantité vendue" icone={Coins} ton="success" ligne="line-1" valeur={kg(vendu)}
          detail={() => ({ colonnes: ["Vente", "Client", v.Projet, "Date", "Quantité", "Montant"], vide: "Aucune vente sur la période.", lignes: d.recettes.filter((r) => vis.includes(r.projetId) && (!c.projetId || r.projetId === c.projetId) && dans(r.date) && (r.quantiteKg ?? 0) > 0).map((r) => [r.libelle, d.projets.find((p) => p.id === r.projetId)?.client || "—", d.projets.find((p) => p.id === r.projetId)?.nom ?? "", dateFr(r.date), kg(r.quantiteKg ?? 0), fcfa(r.montant)]) })} />
        <Metric label={`Nombre de ${v.unites.toLowerCase()} récoltées`} icone={Hash} ton="chart-4" ligne="line-3" valeur={nb(recoltees.length)} sous={`sur ${nb(lignes.length)}`}
          detail={() => ({ colonnes: [v.Unite, v.Projet, "Production prévue", "Récolté", "Pertes"], vide: "Aucune récolte pour l'instant.", lignes: recoltees.map((x) => [x.u.nom, x.p.nom, kg(x.prevu), kg(x.rec), kg(x.per)]) })} />
      </div>
      {axe === 0 ? (
        <Panel titre={`Par ${v.unite}`}>
          <div className="scroll-x"><table className="data-table min-w-[760px]"><thead><tr>{C.map((x) => <th key={x}>{x}</th>)}<th>Rendement réel</th></tr></thead><tbody>
            {lignes.map((x) => <tr key={x.u.id}>{L(x).map((y, i) => <td key={i} className={i > 2 ? "tabular" : ""}>{y}</td>)}<td className={`tabular font-semibold ${x.rec && x.rdt < (x.u.rendementPrevuKgHa ?? 0) ? "text-destructive" : ""}`}>{x.rec ? `${kg(x.rdt)}/ha` : "—"}</td></tr>)}
          </tbody></table></div>
        </Panel>
      ) : (
        <Panel titre="Par culture">
          <div className="scroll-x"><table className="data-table min-w-[640px]"><thead><tr><th>Culture</th><th>Surface</th><th>Production prévue</th><th>Récoltée</th><th>Perdue</th></tr></thead><tbody>
            {cultures.map((x) => <tr key={x.cu}><td className="font-semibold">{x.cu}</td><td className="tabular">{x.ha.toLocaleString("fr-FR")} ha</td><td className="tabular">{kg(x.prevu)}</td><td className="tabular">{kg(x.rec)}</td><td className="tabular">{kg(x.per)}</td></tr>)}
          </tbody></table></div>
        </Panel>
      )}
      <div className="grid gap-6">
        <Bloc titre="Questions quantitatives" icone={Hash}>
          <Question q={`Nombre de ${v.unites.toLowerCase()} récoltées`} valeur={nb(recoltees.length)} liste={recoltees.map(L)} colonnes={C} />
          <Question q={`Nombre de ${v.unites.toLowerCase()} sous le rendement prévu`} valeur={nb(sousRdt.length)} liste={sousRdt.map((x) => [...L(x), `${kg(x.rdt)}/ha pour ${kg(x.u.rendementPrevuKgHa ?? 0)}/ha prévus`])} colonnes={[...C, "Rendement"]} />
        </Bloc>
        <Bloc titre="Questions qualitatives" icone={ListChecks}>
          <Question q={`Quelles ${v.unites.toLowerCase()} ont perdu plus de 10 % de leur récolte ?`} valeur={nb(pertes.length)} liste={pertes.map((x) => [...L(x), `${Math.round((x.per / x.rec) * 100)} %`])} colonnes={[...C, "Taux de perte"]} />
          <Question q="Quelle culture a le meilleur rendement réel ?" valeur={cultures.filter((x) => x.rec).sort((a, b) => b.rec / b.ha - a.rec / a.ha)[0]?.cu ?? "—"} />
        </Bloc>
      </div>
    </div>
  );
}
