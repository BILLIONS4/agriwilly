import { useKpi } from "@/lib/useKpi";
// Module 4 · Comptabilité analytique et coûts : charges directes et indirectes par parcelle,
// coûts préétablis contre coûts réels, coût de revient au kilo, seuil de rentabilité, flux financiers.
import { useMemo, useState } from "react";
import { Calculator, Plus, Pencil, Trash2, Layers, Scale, TrendingDown, TrendingUp, Wallet, HandCoins, Receipt, PieChart, Info, Coins } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut, projetsVisibles } from "@/lib/perm";
import { dateFr, fcfa, kg, pct, devise } from "@/lib/calc";
import { analyse, ventilation, flux, ecarts, ecartsPrixAchat, NATURES_ANA, CLES, CATEGORIES_IND, type LigneAna, type NatureAna } from "@/lib/analytique";
import { Dialog, Field, Metric, Panel, Tel, Vide, useToast } from "@/components/ui";
import { resteAPayer, regleDe } from "@/lib/achats";
import { Entete, Onglets, Barres } from "@/pages/Achats";
import { FluxColonnes, TresoCourbe, moisLong } from "@/components/graphes";
import type { ChargeIndirecte, CleRepartition, Donnees, Projet } from "@/lib/types";

const nb = (n: number) => Math.round(n).toLocaleString("fr-FR");
const parKg = (n: number | null) => (n === null ? "—" : `${nb(n)} ${devise()}/kg`);
type Onglet = "revient" | "ecarts" | "indirectes" | "flux";

/** Périmètre : les parcelles du plan (par défaut quand le plan existe), toutes les campagnes, ou une campagne */
function usePerimetre(d: Donnees | null, projets: Projet[]) {
  const plan = !!d?.agri?.foncier?.parcelles.length;
  const [perim, setPerim] = useState<string>(plan ? "plan" : "tout");
  const choisis = perim === "plan" ? projets.filter((p) => p.unites.some((u) => u.parcelleId)) : perim === "tout" ? projets : projets.filter((p) => p.id === perim);
  const select = (
    <Field label="Périmètre">
      <select className="select-field" value={perim} onChange={(e) => setPerim(e.target.value)}>
        {plan && <option value="plan">Parcelles du plan de l'exploitation</option>}
        <option value="tout">Toutes les campagnes ({projets.length})</option>
        {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
      </select>
    </Field>
  );
  return { choisis, perim, select, plan };
}

export function Analytique() {
  const { d, moi } = useStore();
  const [onglet, setOnglet] = useState<Onglet>("revient");
  const projets = useMemo(() => (d && moi ? projetsVisibles(moi, d.projets).filter((p) => p.secteur === "AGRI").sort((a, b) => b.debutPrevu.localeCompare(a.debutPrevu)) : []), [d, moi]);
  const per = usePerimetre(d, projets);
  if (!d || !moi) return null;
  if (!peut.analytique(moi.role)) return <Vide titre="Accès réservé" texte="La comptabilité analytique est ouverte à l'exploitant, au contrôleur de gestion, au comptable, au chef d'exploitation et à l'auditeur." />;
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Pilotage · comptabilité analytique" titre="Comptabilité analytique et coûts" texte="Ce que coûte réellement chaque parcelle : charges directes, charges indirectes ventilées, coût de revient au kilo comparé au coût préétabli, seuil de rentabilité et flux d'argent." />
      <Onglets liste={[["revient", "Coût de revient par parcelle"], ["ecarts", "Analyse des écarts"], ["indirectes", "Charges indirectes"], ["flux", "Flux financiers"]]} val={onglet} set={setOnglet} />
      {onglet === "revient" && <CoutRevient d={d} projets={per.choisis} filtre={per.select} voirMarge={peut.voirMarge(moi.role)} />}
      {onglet === "ecarts" && <Ecarts d={d} projets={per.choisis} filtre={per.select} />}
      {onglet === "indirectes" && <Indirectes d={d} projets={projets} />}
      {onglet === "flux" && <Flux d={d} projets={per.choisis} filtre={per.select} voirMarge={peut.voirMarge(moi.role)} />}
    </div>
  );
}

// ═══════════════ Coût de revient ═══════════════
function CoutRevient({ d, projets, filtre, voirMarge }: { d: Donnees; projets: Projet[]; filtre: React.ReactNode; voirMarge: boolean }) {
  const H = useKpi();
  const lignes = useMemo(() => analyse(d, projets), [d, projets]);
  const [fiche, setFiche] = useState<LigneAna | null>(null);
  const tot = (f: (l: LigneAna) => number) => lignes.reduce((s, l) => s + f(l), 0);
  const prod = tot((l) => l.productionKg);
  const prevue = tot((l) => (l.u.rendementPrevuKgHa ?? 0) * l.u.quantite);
  const coutKg = prod ? tot((l) => l.completTerminaison) / prod : null;
  const preKg = prevue ? tot((l) => l.budget) / prevue : null;
  const sousSeuil = lignes.filter((l) => l.margeNette < 0);
  const ecartKg = coutKg !== null && preKg ? ((coutKg - preKg) / preKg) * 100 : null;
  return (
    <>
      <div className="filtres">{filtre}</div>
      {lignes.length === 0 ? <Vide titre="Aucune parcelle dans ce périmètre" texte="Choisissez un autre périmètre, ou liez les parcelles des campagnes au plan de l'exploitation." /> : (
        <>
          <div className={`grid gap-4 sm:grid-cols-2 ${voirMarge ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
            <Metric href={H("cout-revient")} label="Coût complet à date" icone={Calculator} valeur={fcfa(tot((l) => l.complet))} sous={`dont ${fcfa(tot((l) => l.indirect))} de charges indirectes ventilées`}
              detail={() => ({ texte: "Par parcelle : charges directes, part des charges indirectes, coût complet.", colonnes: ["Parcelle", "Campagne", "Charges directes", "Charges indirectes", "Coût complet"], lignes: [...lignes].sort((a, b) => b.complet - a.complet).map((l) => [l.u.nom, l.p.nom, fcfa(l.totalDirect), fcfa(l.indirect), <b>{fcfa(l.complet)}</b>]) })} />
            <Metric href={H("cout-revient")} label="Coût de revient au kilo" icone={Scale} ton="accent" ligne="line-2" valeur={parKg(coutKg)} sous={preKg ? <>Préétabli : {parKg(preKg)}{ecartKg !== null && <b className={ecartKg > 0 ? " text-destructive" : " text-success"}> ({ecartKg > 0 ? "+" : ""}{pct(ecartKg)})</b>}</> : "Pas de coût préétabli"}
              detail={() => ({ texte: "Par parcelle : coût complet projeté à la fin divisé par la production.", colonnes: ["Parcelle", "Campagne", "Production", "Coût complet à terminaison", "Coût au kilo", "Préétabli"], lignes: lignes.map((l) => [l.u.nom, l.p.nom, `${kg(l.productionKg)}${l.productionEstimee ? " (estimée)" : ""}`, fcfa(l.completTerminaison), parKg(l.coutCompletKg), parKg(l.coutPreetabliKg)]) })} />
            {voirMarge && <Metric href={H("structure")} label="Marge nette à terminaison" icone={tot((l) => l.margeNette) >= 0 ? TrendingUp : TrendingDown} ton="chart-4" ligne="line-3" valeur={<span className={tot((l) => l.margeNette) < 0 ? "text-destructive" : ""}>{fcfa(tot((l) => l.margeNette))}</span>} sous={`Sur ${kg(prod)} produits ou attendus`}
              detail={() => ({ colonnes: ["Parcelle", "Campagne", "Chiffre d'affaires", "Coût complet à terminaison", "Marge directe", "Marge nette"], lignes: [...lignes].sort((a, b) => a.margeNette - b.margeNette).map((l) => [l.u.nom, l.p.nom, fcfa(l.ca), fcfa(l.completTerminaison), fcfa(l.margeDirecte), <b className={l.margeNette < 0 ? "text-destructive" : "text-success"}>{fcfa(l.margeNette)}</b>]) })} />}
            <Metric href={H("cout-revient")} label="Parcelles sous le seuil de rentabilité" icone={TrendingDown} ton="primary" ligne="line-1" valeur={<span className={sousSeuil.length ? "text-destructive" : ""}>{nb(sousSeuil.length)}</span>} sous={sousSeuil.length ? `La production ne couvre pas le coût complet sur ${sousSeuil.length > 1 ? "ces parcelles" : "cette parcelle"}` : `Les ${nb(lignes.length)} parcelles couvrent leur coût complet`}
              detail={() => ({ texte: "Parcelles dont la production ne couvre pas le coût complet.", colonnes: ["Parcelle", "Campagne", "Production", "Seuil de rentabilité", "Manque", "Marge nette"], vide: "Toutes les parcelles couvrent leur coût.", lignes: sousSeuil.map((l) => [l.u.nom, l.p.nom, kg(l.productionKg), l.seuilKg ? kg(l.seuilKg) : "—", l.seuilKg ? kg(Math.max(0, l.seuilKg - l.productionKg)) : "—", <b className="text-destructive">{fcfa(l.margeNette)}</b>]) })} />
          </div>
          <Panel titre="Coût de revient par parcelle" action={<span className="text-xs text-muted-foreground">Cliquez sur une ligne pour le détail</span>}>
            <div className="scroll-x"><table className="data-table min-w-[980px]"><thead><tr>
              <th>Parcelle</th><th className="text-right">Charges</th><th className="text-right">Coût complet à terminaison</th><th className="text-right">Production</th>
              <th className="text-right">Coût de revient au kilo</th><th className="text-right">Seuil de rentabilité</th>{voirMarge && <th className="text-right">Marge nette</th>}
            </tr></thead><tbody>
              {lignes.map((l) => {
                const e = l.coutPreetabliKg && l.coutCompletKg !== null ? ((l.coutCompletKg - l.coutPreetabliKg) / l.coutPreetabliKg) * 100 : null;
                return (
                  <tr key={l.cle} className="ligne-clic" onClick={() => setFiche(l)} tabIndex={0} onKeyDown={(ev) => ev.key === "Enter" && setFiche(l)}>
                    <td className="cellule-nom"><p className="font-semibold leading-snug">{l.u.nom} · {l.u.culture ?? ""}</p><p className="text-xs leading-5 text-muted-foreground">{l.p.nom} · {l.u.quantite.toLocaleString("fr-FR")} ha · {l.p.statut === "termine" ? "terminée" : `${Math.round(l.avancement)} % d'avancement`}</p></td>
                    <td className="num">{fcfa(l.totalDirect)}<p className="text-xs text-muted-foreground">directes · + {fcfa(l.indirect)} indirectes</p></td>
                    <td className="num font-semibold">{fcfa(l.completTerminaison)}</td>
                    <td className="num">{kg(l.productionKg)}<p className="text-xs text-muted-foreground">{l.productionEstimee ? "attendue" : "récoltée"}</p></td>
                    <td className="num"><b>{parKg(l.coutCompletKg)}</b><p className="text-xs text-muted-foreground">préétabli {parKg(l.coutPreetabliKg)}{e !== null && <b className={e > 0 ? " text-destructive" : " text-success"}> ({e > 0 ? "+" : ""}{pct(e)})</b>}</p></td>
                    <td className="num">{l.seuilKg === null ? "—" : kg(l.seuilKg)}{l.seuilKg !== null && <p className={`text-xs ${l.productionKg >= l.seuilKg ? "text-success" : "text-destructive"}`}>{l.productionKg >= l.seuilKg ? "atteint" : `manque ${kg(l.seuilKg - l.productionKg)}`}</p>}</td>
                    {voirMarge && <td className={`num font-semibold ${l.margeNette < 0 ? "text-destructive" : "text-success"}`}>{fcfa(l.margeNette)}</td>}
                  </tr>
                );
              })}
            </tbody></table></div>
            <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Coût préétabli = budget de la parcelle ÷ production prévue. Coût de revient = coût complet à terminaison (charges directes projetées selon l'avancement + charges indirectes ventilées) ÷ production récoltée, ou attendue tant que la récolte n'a pas eu lieu. Seuil de rentabilité = quantité à vendre au prix prévu pour couvrir le coût complet.</p>
          </Panel>
          <Panel titre="Où va l'argent : charges par nature">
            <div className="p-5"><Barres lignes={[...(Object.keys(NATURES_ANA) as NatureAna[]).map((k) => ({ label: NATURES_ANA[k], valeur: tot((l) => l.directes[k]), sous: "directe" })), { label: "Charges indirectes ventilées", valeur: tot((l) => l.indirect), sous: "indirecte" }].filter((x) => x.valeur > 0).sort((a, b) => b.valeur - a.valeur)} /></div>
          </Panel>
        </>
      )}
      {fiche && <FicheCout d={d} l={fiche} fermer={() => setFiche(null)} voirMarge={voirMarge} />}
    </>
  );
}

function FicheCout({ d, l, fermer, voirMarge }: { d: Donnees; l: LigneAna; fermer: () => void; voirMarge: boolean }) {
  const det = ventilation(d).detail.flatMap((x) => x.lignes.filter((y) => y.cle === l.cle).map((y) => ({ label: x.charge.libelle, valeur: y.montant, sous: CLES[x.charge.cle].toLowerCase() })));
  const reste = l.budget - l.totalDirect - l.engage;
  return (
    <Dialog ouvert fermer={fermer} large icone={Calculator} titre={`${l.u.nom} · ${l.u.culture ?? ""}`} sousTitre={`${l.p.nom} · ${l.u.quantite.toLocaleString("fr-FR")} ha · du ${dateFr(l.p.debutPrevu)} au ${dateFr(l.p.finPrevue)}`}
      pied={<button className="btn btn-primary" onClick={fermer}>Fermer</button>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="seuil-fixe"><Scale size={18} /><div><p className="text-xs text-muted-foreground">Coût préétabli</p><p className="font-bold tabular">{parKg(l.coutPreetabliKg)}</p></div></div>
        <div className="seuil-fixe"><Calculator size={18} /><div><p className="text-xs text-muted-foreground">Coût de revient complet</p><p className="font-bold tabular">{parKg(l.coutCompletKg)}</p><p className="text-xs text-muted-foreground">dont direct {parKg(l.coutDirectKg)}</p></div></div>
        <div className="seuil-fixe"><TrendingUp size={18} /><div><p className="text-xs text-muted-foreground">Seuil de rentabilité</p><p className="font-bold tabular">{l.seuilKg === null ? "Prix de vente non renseigné" : kg(l.seuilKg)}</p><p className="text-xs text-muted-foreground">au prix de {nb(l.prixKg)} {devise()}/kg</p></div></div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div><p className="eyebrow mb-3">Charges directes par nature</p><Barres lignes={(Object.keys(NATURES_ANA) as NatureAna[]).map((k) => ({ label: NATURES_ANA[k], valeur: l.directes[k] })).filter((x) => x.valeur > 0)} /></div>
        <div><p className="eyebrow mb-3">Charges indirectes reçues</p>{det.length ? <Barres lignes={det} /> : <p className="text-sm text-muted-foreground">Aucune charge indirecte sur la période de cette campagne.</p>}</div>
      </div>
      <p className="eyebrow mb-2 mt-6">Prévu contre réel</p>
      <table className="data-table"><tbody>
        <tr><td>Budget de la parcelle (coût préétabli)</td><td className="num font-semibold">{fcfa(l.budget)}</td></tr>
        <tr><td>Dépensé (charges directes validées)</td><td className="num">{fcfa(l.totalDirect)}</td></tr>
        <tr><td>Engagé non encore dépensé (commandes, dépenses à valider)</td><td className="num">{fcfa(l.engage)}</td></tr>
        <tr><td>Reste disponible sur le budget</td><td className={`num font-semibold ${reste < 0 ? "text-destructive" : "text-success"}`}>{fcfa(reste)}</td></tr>
        <tr><td>Coût direct projeté à la fin ({Math.round(l.avancement)} % réalisé)</td><td className="num">{fcfa(l.coutTerminaison)}</td></tr>
        <tr><td>Chiffre d'affaires {l.productionEstimee ? "attendu" : "de la récolte"} ({kg(l.productionKg)} × {nb(l.prixKg)})</td><td className="num">{fcfa(l.ca)}</td></tr>
        {voirMarge && <tr><td>Marge directe / marge nette à terminaison</td><td className="num font-semibold">{fcfa(l.margeDirecte)} / <span className={l.margeNette < 0 ? "text-destructive" : "text-success"}>{fcfa(l.margeNette)}</span></td></tr>}
      </tbody></table>
    </Dialog>
  );
}

// ═══════════════ Analyse des écarts ═══════════════
/** Montant d'écart : vert et « favorable » s'il améliore la marge, rouge et « défavorable » sinon */
function Ecart({ v, petit = false }: { v: number; petit?: boolean }) {
  if (Math.round(v) === 0) return <span className="text-muted-foreground">0</span>;
  return <span className={`font-semibold ${v > 0 ? "text-success" : "text-destructive"}`}>{v > 0 ? "+" : "−"}{fcfa(Math.abs(v))}{!petit && <span className="block text-xs font-normal">{v > 0 ? "favorable" : "défavorable"}</span>}</span>;
}
function Ecarts({ d, projets, filtre }: { d: Donnees; projets: Projet[]; filtre: React.ReactNode }) {
  const H = useKpi();
  const lignes = useMemo(() => ecarts(d, projets), [d, projets]);
  const achats = useMemo(() => ecartsPrixAchat(d), [d]);
  const tot = (f: (l: (typeof lignes)[number]) => number) => lignes.reduce((s, l) => s + f(l), 0);
  const [prix, rdt, dep, marge] = [tot((l) => l.ecartPrix), tot((l) => l.ecartRendement), tot((l) => l.ecartDepenses), tot((l) => l.ecartMarge)];
  const principal = [["au prix de vente", prix], ["au rendement", rdt], ["aux dépenses", dep]].sort((a, b) => Math.abs(b[1] as number) - Math.abs(a[1] as number))[0] as [string, number];
  const enCours = analyse(d, projets).filter((l) => !l.productionEstimee && l.avancement < 100 && l.p.statut !== "termine");
  return (
    <>
      <div className="filtres">{filtre}</div>
      {lignes.length === 0 ? <Vide titre="Aucune parcelle récoltée dans ce périmètre" texte="L'analyse des écarts compare le prévu et le réel une fois la récolte enregistrée." /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric href={H("ecarts")} label="Écart total sur la marge" icone={marge >= 0 ? TrendingUp : TrendingDown} valeur={<span className={marge < 0 ? "text-destructive" : "text-success"}>{marge >= 0 ? "+" : "−"}{fcfa(Math.abs(marge))}</span>} sous={`Surtout dû ${principal[0]}`}
              detail={() => ({ texte: "Par parcelle récoltée : d'où vient l'écart entre la marge prévue et la marge obtenue.", colonnes: ["Parcelle", "Campagne", "Prix de vente", "Rendement", "Dépenses", "Écart total"], lignes: lignes.map((x) => [x.l.u.nom, x.l.p.nom, <Ecart v={x.ecartPrix} petit />, <Ecart v={x.ecartRendement} petit />, <Ecart v={x.ecartDepenses} petit />, <Ecart v={x.ecartMarge} petit />]) })} />
            <Metric href={H("ecarts")} label="Écart sur prix de vente" icone={Coins} ton="accent" ligne="line-2" valeur={<Ecart v={prix} petit />} sous="(prix obtenu − prix prévu) × quantité récoltée"
              detail={() => ({ colonnes: ["Parcelle", "Campagne", "Prix prévu", "Prix obtenu", "Quantité récoltée", "Écart"], lignes: lignes.map((x) => [x.l.u.nom, x.l.p.nom, `${nb(x.prixPrevu)} ${devise()}/kg`, x.prixReel === null ? "Pas encore vendu" : `${nb(Math.round(x.prixReel))} ${devise()}/kg`, kg(x.reelleKg), <Ecart v={x.ecartPrix} petit />]) })} />
            <Metric href={H("ecarts")} label="Écart sur rendement" icone={Scale} ton="chart-4" ligne="line-3" valeur={<Ecart v={rdt} petit />} sous="(récolte réelle − récolte prévue) × prix prévu"
              detail={() => ({ colonnes: ["Parcelle", "Campagne", "Récolte prévue", "Récolte réelle", "Prix prévu", "Écart"], lignes: lignes.map((x) => [x.l.u.nom, x.l.p.nom, kg(x.prevueKg), kg(x.reelleKg), `${nb(x.prixPrevu)} ${devise()}/kg`, <Ecart v={x.ecartRendement} petit />]) })} />
            <Metric href={H("ecarts")} label="Écart sur dépenses" icone={Calculator} ton="success" ligne="line-1" valeur={<Ecart v={dep} petit />} sous="budget − charges directes à terminaison"
              detail={() => ({ colonnes: ["Parcelle", "Campagne", "Budget", "Charges directes à terminaison", "Poste le plus en dépassement", "Écart"], lignes: lignes.map((x) => [x.l.u.nom, x.l.p.nom, fcfa(x.l.budget), fcfa(x.l.coutTerminaison), x.pirePoste && x.pirePoste.ecart < 0 ? `${x.pirePoste.poste} (−${fcfa(Math.abs(x.pirePoste.ecart))})` : "—", <Ecart v={x.ecartDepenses} petit />]) })} />
          </div>
          <Panel titre="Écarts par parcelle récoltée">
            <div className="scroll-x"><table className="data-table min-w-[1040px]"><thead><tr><th>Parcelle</th><th className="text-right">Chiffre d'affaires prévu → réel</th><th className="text-right">Écart sur prix</th><th className="text-right">Écart sur rendement</th><th className="text-right">Écart sur dépenses</th><th className="text-right">Écart sur marge</th></tr></thead><tbody>
              {lignes.map((x) => (
                <tr key={x.l.cle}>
                  <td className="cellule-nom"><p className="font-semibold leading-snug">{x.l.u.nom} · {x.l.u.culture ?? ""}</p><p className="text-xs leading-5 text-muted-foreground">{x.l.p.nom} · {kg(x.reelleKg)} récoltés pour {kg(x.prevueKg)} prévus</p></td>
                  <td className="num">{fcfa(x.caPrevu)}<p className="text-xs text-muted-foreground">→ {fcfa(x.caReel)}</p></td>
                  <td className="num"><Ecart v={x.ecartPrix} /><p className="text-xs text-muted-foreground">{x.prixReel === null ? "pas encore vendu" : `${Math.round(x.prixReel).toLocaleString("fr-FR")} contre ${x.prixPrevu.toLocaleString("fr-FR")} ${devise()}/kg`}</p></td>
                  <td className="num"><Ecart v={x.ecartRendement} /></td>
                  <td className="num"><Ecart v={x.ecartDepenses} />{x.pirePoste && <p className="text-xs text-muted-foreground">surtout {x.pirePoste.poste} : {fcfa(-x.pirePoste.ecart)} de trop</p>}</td>
                  <td className="num"><Ecart v={x.ecartMarge} /></td>
                </tr>
              ))}
            </tbody></table></div>
            <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Marge réelle − marge prévue = écart sur prix + écart sur rendement + écart sur dépenses (charges directes).{enCours.length > 0 && ` ${enCours.length > 1 ? `${enCours.length} parcelles en cours de récolte sont exclues` : `La parcelle ${enCours[0].u.nom} (${enCours[0].p.nom}), en cours de récolte, est exclue`} : leurs écarts seront calculés une fois la récolte terminée.`}</p>
          </Panel>
        </>
      )}
      <Panel titre="Écart sur prix d'achat des intrants">
        {achats.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucun achat d'intrant réceptionné avec un prix standard défini au magasin.</p> : (
          <div className="scroll-x"><table className="data-table min-w-[760px]"><thead><tr><th>Intrant</th><th className="text-right">Quantité reçue</th><th className="text-right">Prix standard</th><th className="text-right">Prix moyen payé</th><th className="text-right">Écart</th></tr></thead><tbody>
            {achats.map((x) => <tr key={x.article.id}><td className="cellule-nom font-semibold">{x.article.nom}<p className="text-xs font-normal text-muted-foreground">{x.achats} achat{x.achats > 1 ? "s" : ""}</p></td><td className="num">{x.quantite.toLocaleString("fr-FR")} {x.article.unite}{x.quantite > 1 && !/s$/.test(x.article.unite) ? "s" : ""}</td><td className="num">{fcfa(x.standard)}</td><td className="num">{x.paye === null ? "—" : fcfa(x.paye)}</td><td className="num"><Ecart v={x.ecart} /></td></tr>)}
          </tbody></table></div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Écart = (prix standard − prix payé) × quantité reçue. Le prix standard est celui de la fiche article du magasin.</p>
      </Panel>
    </>
  );
}

// ═══════════════ Charges indirectes ═══════════════
const VIDE_CI = { libelle: "", categorie: "amortissement" as ChargeIndirecte["categorie"], montant: "", du: `${new Date().getFullYear()}-01-01`, au: `${new Date().getFullYear()}-12-31`, cle: "surface" as CleRepartition };
function Indirectes({ d, projets }: { d: Donnees; projets: Projet[] }) {
  const H = useKpi();
  const { moi, modifierAgri, lectureSeule } = useStore();
  const toast = useToast();
  const charges = d.agri?.chargesIndirectes ?? [];
  const { detail } = ventilation(d);
  const [edit, setEdit] = useState<ChargeIndirecte | "nouvelle" | null>(null);
  const [voir, setVoir] = useState<string | null>(null);
  const [suppr, setSuppr] = useState<ChargeIndirecte | null>(null);
  const [f, setF] = useState(VIDE_CI);
  const [err, setErr] = useState("");
  const gerer = !!moi && peut.gererChargesIndirectes(moi.role) && !lectureSeule;
  const nomCle = (cle: string) => { const [pid, u] = cle.split("|"); const p = d.projets.find((x) => x.id === pid); return `${p?.unites.find((x) => x.id === u)?.nom ?? "—"} · ${p?.nom ?? ""}`; };
  const ouvrir = (c: ChargeIndirecte | "nouvelle") => { setErr(""); setF(c === "nouvelle" ? VIDE_CI : { libelle: c.libelle, categorie: c.categorie, montant: String(c.montant), du: c.du, au: c.au, cle: c.cle }); setEdit(c); };
  const ok = () => {
    const montant = Number(f.montant.replace(/\D/g, ""));
    if (!f.libelle.trim() || !montant) return setErr("Le libellé et le montant sont obligatoires.");
    if (!f.du || !f.au || f.au < f.du) return setErr("La période est incorrecte : la date de fin doit suivre la date de début.");
    const c: ChargeIndirecte = { id: edit && edit !== "nouvelle" ? edit.id : uid("ci"), libelle: f.libelle.trim(), categorie: f.categorie, montant, du: f.du, au: f.au, cle: f.cle, par: moi!.id, le: new Date().toISOString() };
    const nouvelle = edit === "nouvelle";
    modifierAgri(nouvelle ? "Charge indirecte enregistrée" : "Charge indirecte modifiée", c.libelle, `${fcfa(montant)} · ${CLES[c.cle].toLowerCase()} · du ${dateFr(c.du)} au ${dateFr(c.au)}`,
      (x, ag) => ({ ...x, agri: { ...ag, chargesIndirectes: nouvelle ? [...(ag.chargesIndirectes ?? []), c] : (ag.chargesIndirectes ?? []).map((y) => (y.id === c.id ? c : y)) } }));
    toast(nouvelle ? "Charge indirecte enregistrée et ventilée." : "Charge indirecte modifiée."); setEdit(null);
  };
  const total = charges.reduce((s, c) => s + c.montant, 0);
  const nonVentile = detail.reduce((s, x) => s + x.nonVentile, 0);
  const sel = detail.find((x) => x.charge.id === voir);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Metric href={H("structure")} label="Charges indirectes enregistrées" icone={Layers} valeur={fcfa(total)} sous={`${nb(charges.length)} charge${charges.length > 1 ? "s" : ""} : amortissements, frais généraux, encadrement`}
              detail={() => ({ colonnes: ["Charge", "Catégorie", "Période", "Clé de répartition", "Montant"], vide: "Aucune charge indirecte.", lignes: charges.map((c) => [c.libelle, (CATEGORIES_IND as Record<string, string>)[c.categorie] ?? c.categorie, `${dateFr(c.du)} → ${dateFr(c.au)}`, CLES[c.cle], fcfa(c.montant)]), total: `Total ${fcfa(total)}` })} />
        <Metric href={H("structure")} label="Ventilées sur les parcelles" icone={PieChart} ton="success" ligne="line-1" valeur={fcfa(total - nonVentile)} sous={`Sur ${nb(new Set(detail.flatMap((x) => x.lignes.map((y) => y.cle))).size)} parcelles de campagne`}
              detail={() => { const m = new Map<string, number>(); detail.forEach((x) => x.lignes.forEach((y) => m.set(y.cle, (m.get(y.cle) ?? 0) + y.montant))); return { texte: "Part des charges indirectes reçue par chaque parcelle.", colonnes: ["Parcelle · campagne", "Charges indirectes reçues"], vide: "Rien n'est ventilé.", lignes: [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [nomCle(k), fcfa(v)]) }; }} />
        <Metric href={H("structure")} label="Non ventilées" icone={Info} ton="accent" ligne="line-2" valeur={<span className={nonVentile ? "text-destructive" : ""}>{fcfa(nonVentile)}</span>} sous={nonVentile ? "Aucune campagne sur la période : vérifiez les dates" : "Tout est réparti"}
              detail={() => ({ texte: "Charges qui ne tombent sur aucune campagne : vérifiez leur période.", colonnes: ["Charge", "Période", "Montant non ventilé"], vide: "Tout est réparti.", lignes: detail.filter((x) => x.nonVentile > 0).map((x) => [x.charge.libelle, `${dateFr(x.charge.du)} → ${dateFr(x.charge.au)}`, <b className="text-destructive">{fcfa(x.nonVentile)}</b>]) })} />
      </div>
      <Panel titre="Registre des charges indirectes" action={gerer && <button className="btn btn-primary btn-sm" onClick={() => ouvrir("nouvelle")}><Plus />Nouvelle charge</button>}>
        {charges.length === 0 ? <Vide titre="Aucune charge indirecte" texte="Enregistrez les amortissements du matériel, les frais généraux et l'encadrement : ils seront répartis automatiquement sur les parcelles." /> : (
          <div className="scroll-x"><table className="data-table min-w-[900px]"><thead><tr><th>Charge</th><th>Période</th><th>Clé de répartition</th><th className="text-right">Montant</th><th className="text-right">Actions</th></tr></thead><tbody>
            {charges.map((c) => { const dt = detail.find((x) => x.charge.id === c.id); return (
              <tr key={c.id}>
                <td className="cellule-nom"><p className="font-semibold leading-snug">{c.libelle}</p><p className="text-xs text-muted-foreground">{CATEGORIES_IND[c.categorie]}</p></td>
                <td className="whitespace-nowrap">{dateFr(c.du)} → {dateFr(c.au)}</td>
                <td>{CLES[c.cle]}<p className="text-xs text-muted-foreground">{dt?.lignes.length ? `${dt.lignes.length} parcelle${dt.lignes.length > 1 ? "s" : ""}` : "non ventilée"}</p></td>
                <td className="num font-semibold">{fcfa(c.montant)}</td>
                <td><div className="flex justify-end gap-1.5"><button className="btn btn-ghost btn-sm" onClick={() => setVoir(c.id)}><PieChart />Répartition</button>{gerer && <><button className="btn btn-ghost btn-sm" onClick={() => ouvrir(c)} aria-label={`Modifier ${c.libelle}`}><Pencil /></button><button className="btn btn-ghost btn-sm text-destructive" onClick={() => setSuppr(c)} aria-label={`Supprimer ${c.libelle}`}><Trash2 /></button></>}</div></td>
              </tr>
            ); })}
          </tbody></table></div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Chaque charge est répartie sur les parcelles des campagnes dont les dates chevauchent sa période, au prorata des jours communs multipliés par la clé : surface cultivée, charges directes ou parts égales. {projets.some((p) => p.unites.some((u) => u.parcelleId)) && "Seules les parcelles posées sur le plan de l'exploitation reçoivent des charges indirectes."}</p>
      </Panel>
      <Dialog ouvert={!!edit} fermer={() => setEdit(null)} icone={Layers} titre={edit === "nouvelle" ? "Nouvelle charge indirecte" : "Modifier la charge indirecte"} sousTitre="Elle sera répartie automatiquement sur les parcelles. La modification est tracée au journal d'audit."
        pied={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Annuler</button><button className="btn btn-primary" onClick={ok}>Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Libellé"><input className="input" value={f.libelle} onChange={(e) => setF({ ...f, libelle: e.target.value })} placeholder="Ex. : amortissement du tracteur" /></Field></div>
          <Field label="Catégorie"><select className="input" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value as ChargeIndirecte["categorie"] })}>{Object.entries(CATEGORIES_IND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label={`Montant (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
          <Field label="Du"><input type="date" className="input" value={f.du} onChange={(e) => setF({ ...f, du: e.target.value })} /></Field>
          <Field label="Au"><input type="date" className="input" value={f.au} onChange={(e) => setF({ ...f, au: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="Clé de répartition"><select className="input" value={f.cle} onChange={(e) => setF({ ...f, cle: e.target.value as CleRepartition })}>{Object.entries(CLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field></div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      <Dialog ouvert={!!sel} fermer={() => setVoir(null)} large icone={PieChart} titre={sel ? `Répartition : ${sel.charge.libelle}` : ""} sousTitre={sel ? `${fcfa(sel.charge.montant)} · ${CLES[sel.charge.cle].toLowerCase()} · du ${dateFr(sel.charge.du)} au ${dateFr(sel.charge.au)}` : ""} pied={<button className="btn btn-primary" onClick={() => setVoir(null)}>Fermer</button>}>
        {sel && (sel.lignes.length ? <Barres lignes={sel.lignes.map((y) => ({ label: nomCle(y.cle), valeur: y.montant })).sort((a, b) => b.valeur - a.valeur)} total={sel.charge.montant} /> : <p className="text-sm text-muted-foreground">Aucune campagne ne couvre cette période : la charge n'est pas ventilée.</p>)}
      </Dialog>
      <Dialog ouvert={!!suppr} fermer={() => setSuppr(null)} icone={Trash2} titre="Supprimer cette charge indirecte ?" sousTitre={suppr ? `${suppr.libelle} · ${fcfa(suppr.montant)}. Les coûts de revient des parcelles seront recalculés. La suppression reste inscrite au journal d'audit.` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setSuppr(null)}>Annuler</button><button className="btn btn-danger" onClick={() => { const c = suppr!; modifierAgri("Charge indirecte supprimée", c.libelle, fcfa(c.montant), (x, ag) => ({ ...x, agri: { ...ag, chargesIndirectes: (ag.chargesIndirectes ?? []).filter((y) => y.id !== c.id) } })); toast("Charge supprimée."); setSuppr(null); }}><Trash2 />Supprimer</button></>}>
        <p className="text-sm leading-6 text-muted-foreground">Cette action ne supprime aucune dépense : elle retire seulement la charge du calcul des coûts complets.</p>
      </Dialog>
    </>
  );
}

// ═══════════════ Flux financiers ═══════════════
function Flux({ d, projets, filtre, voirMarge }: { d: Donnees; projets: Projet[]; filtre: React.ReactNode; voirMarge: boolean }) {
  const H = useKpi();
  const ids = useMemo(() => new Set(projets.map((p) => p.id)), [projets]);
  const f = useMemo(() => flux(d, ids, 12), [d, ids]);
  const lignes = useMemo(() => analyse(d, projets), [d, projets]);
  const enc = f.lignes.reduce((s, l) => s + l.encaissements, 0), dec = f.lignes.reduce((s, l) => s + l.decaissements, 0);
  const campagnes = projets.map((p) => {
    const l = lignes.filter((x) => x.p.id === p.id);
    const ca = l.reduce((s, x) => s + x.ca, 0), cout = l.reduce((s, x) => s + x.completTerminaison, 0);
    const encaisse = d.recettes.filter((r) => r.projetId === p.id).reduce((s, r) => s + r.encaisse, 0);
    return { p, ca, cout, marge: ca - cout, encaisse, estime: l.some((x) => x.productionEstimee) };
  });
  return (
    <>
      <div className="filtres">{filtre}</div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric href={H("tresorerie")} label="Encaissé sur 12 mois" icone={HandCoins} ton="success" ligne="line-1" valeur={fcfa(enc)} sous="Ventes et avances réellement reçues"
              detail={() => ({ colonnes: ["Mois", "Encaissé", "Décaissé", "Solde du mois"], lignes: [...f.lignes].reverse().map((l) => [moisLong(l.mois), <b className="text-success">{fcfa(l.encaissements)}</b>, fcfa(l.decaissements), <span className={l.solde < 0 ? "text-destructive" : ""}>{fcfa(l.solde)}</span>]), total: `Total encaissé ${fcfa(enc)}` })} />
        <Metric href={H("tresorerie")} label="Décaissé sur 12 mois" icone={Wallet} valeur={fcfa(dec)} sous="Dépenses réglées, paie comprise"
              detail={() => ({ colonnes: ["Mois", "Décaissé", "Encaissé", "Solde du mois"], lignes: [...f.lignes].reverse().map((l) => [moisLong(l.mois), <b>{fcfa(l.decaissements)}</b>, fcfa(l.encaissements), <span className={l.solde < 0 ? "text-destructive" : ""}>{fcfa(l.solde)}</span>]), total: `Total décaissé ${fcfa(dec)}` })} />
        <Metric href={H("creances")} label="Créances clients" icone={Receipt} ton="accent" ligne="line-2" valeur={fcfa(f.creances)} sous="Vendu mais pas encore encaissé"
              detail={() => ({ colonnes: ["Vente", "Client", "Campagne", "Date", "Échéance", "Reste dû"], vide: "Aucune créance.", lignes: d.recettes.filter((r) => ids.has(r.projetId) && r.montant > r.encaisse).sort((a, b) => (b.montant - b.encaisse) - (a.montant - a.encaisse)).map((r) => { const p = d.projets.find((x) => x.id === r.projetId); return [r.libelle, (d.agri?.clients ?? []).find((c) => c.id === r.clientId)?.nom ?? p?.client ?? "—", p?.nom ?? "", dateFr(r.date), r.echeance ? dateFr(r.echeance) : "—", <b>{fcfa(r.montant - r.encaisse)}</b>]; }) })} />
        <Metric href={H("caisse")} label="Dettes à payer" icone={Scale} ton="chart-4" ligne="line-3" valeur={<span className={f.dettes > 0 ? "text-destructive" : ""}>{fcfa(f.dettes)}</span>} sous={`Main-d'œuvre ${fcfa(f.dettesMO)} · fournisseurs ${fcfa(f.dettesFournisseurs)}`}
              detail={() => { const ouv = (id: string) => (d.agri?.ouvriers ?? []).find((o) => o.id === id); const mo = new Map<string, number>(); (d.agri?.pointages ?? []).filter((x) => ids.has(x.projetId) && x.statut === "validee" && !x.payeLe).forEach((x) => mo.set(x.ouvrierId, (mo.get(x.ouvrierId) ?? 0) + x.montant)); return { texte: "Ce que l'exploitation doit encore payer, plus gros montants d'abord.", colonnes: ["Nature", "À qui", "Objet", "Montant dû"], vide: "Aucune dette.", lignes: [...[...mo.entries()].map(([id, m]) => ({ m, l: ["Main-d'œuvre", ouv(id)?.nom ?? "—", ouv(id)?.telephone ? <Tel n={ouv(id)!.telephone!} /> : "Pointages non payés", fcfa(m)] })), ...(d.achats ?? []).filter((a) => ids.has(a.projetId) && resteAPayer(a) > 0).map((a) => ({ m: resteAPayer(a), l: ["Fournisseur", (d.fournisseurs ?? []).find((x) => x.id === a.fournisseurId)?.nom ?? "—", `${a.bc ?? a.numero} · ${a.designation}`, fcfa(resteAPayer(a))] })), ...d.depenses.filter((y) => ids.has(y.projetId) && y.statut === "validee" && y.montant - regleDe(y) > 0).map((y) => ({ m: y.montant - regleDe(y), l: ["Dépense non réglée", y.fournisseur || "—", y.libelle, fcfa(y.montant - regleDe(y))] }))].sort((a, b) => b.m - a.m).map((x) => x.l) }; }} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel titre="Encaissements et décaissements, mois par mois"><div className="p-5"><FluxColonnes lignes={f.lignes} /></div></Panel>
        <Panel titre="Trésorerie cumulée des campagnes sur 12 mois"><div className="p-5"><TresoCourbe lignes={f.lignes} /></div></Panel>
      </div>
      <Panel titre="Détail mensuel">
        <div className="scroll-x"><table className="data-table min-w-[640px]"><thead><tr><th>Mois</th><th className="text-right">Encaissements</th><th className="text-right">Décaissements</th><th className="text-right">Solde du mois</th><th className="text-right">Cumul</th></tr></thead><tbody>
          {f.lignes.map((l) => <tr key={l.mois}><td className="font-semibold">{moisLong(l.mois)}</td><td className="num">{fcfa(l.encaissements)}</td><td className="num">{fcfa(l.decaissements)}</td><td className={`num font-semibold ${l.solde < 0 ? "text-destructive" : ""}`}>{fcfa(l.solde)}</td><td className={`num ${l.cumul < 0 ? "text-destructive" : ""}`}>{fcfa(l.cumul)}</td></tr>)}
        </tbody></table></div>
      </Panel>
      {voirMarge && (
        <Panel titre="Marge à terminaison par campagne">
          <div className="scroll-x"><table className="data-table min-w-[820px]"><thead><tr><th>Campagne</th><th className="text-right">Chiffre d'affaires</th><th className="text-right">Coût complet à terminaison</th><th className="text-right">Marge nette</th><th className="text-right">Taux de marge</th><th className="text-right">Déjà encaissé</th></tr></thead><tbody>
            {campagnes.map((c) => <tr key={c.p.id}><td className="cellule-nom"><p className="font-semibold leading-snug">{c.p.nom}</p><p className="text-xs text-muted-foreground">{c.estime ? "Production en partie attendue" : "Récolte terminée"}</p></td><td className="num">{fcfa(c.ca)}</td><td className="num">{fcfa(c.cout)}</td><td className={`num font-semibold ${c.marge < 0 ? "text-destructive" : "text-success"}`}>{fcfa(c.marge)}</td><td className="num">{c.ca ? pct((c.marge / c.ca) * 100) : "—"}</td><td className="num">{fcfa(c.encaisse)}</td></tr>)}
          </tbody></table></div>
        </Panel>
      )}
    </>
  );
}

