import { useKpi } from "@/lib/useKpi";
// Module 5 · Command Center : le juste nécessaire pour décider — marge, trésorerie, productivité des parcelles,
// état et rotation des stocks, alertes prioritaires déclenchées sur des seuils fixes.
import { useMemo } from "react";
import { Gauge, TrendingUp, TrendingDown, Wallet, ShieldAlert, Package, Lock, Bug, Percent, Boxes, Tag } from "lucide-react";
import { useStore } from "@/lib/store";
import { peut, projetsVisibles } from "@/lib/perm";
import { alertes, fcfa, kg, pct, dateFr } from "@/lib/calc";
import { analyse, flux, productivite, rotationStocks } from "@/lib/analytique";
import { SEUILS_FIXES_AGRI, seuilsVerrouilles } from "@/lib/seuils";
import { Metric, Panel, Vide } from "@/components/ui";
import { Entete } from "@/pages/Achats";
import { FluxColonnes, Jauge } from "@/components/graphes";

const nb = (n: number, d = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
/** « 4 sacs », « 3 litres », « 1 kg » */
const qu = (q: number, u: string) => `${nb(q)} ${q > 1 && !/(s|x|kg)$/.test(u) ? u + "s" : u}`;

export function CentrePilotage() {
  const H = useKpi();
  const { d, moi } = useStore();
  const projets = useMemo(() => (d && moi ? projetsVisibles(moi, d.projets).filter((p) => p.secteur === "AGRI") : []), [d, moi]);
  // Périmètre : l'exploitation telle qu'elle est sur le plan ; à défaut, toutes les campagnes visibles
  const perim = useMemo(() => { const l = projets.filter((p) => p.unites.some((u) => u.parcelleId)); return l.length ? l : projets; }, [projets]);
  const enCours = useMemo(() => perim.filter((p) => p.statut !== "termine"), [perim]);
  const ids = useMemo(() => new Set(perim.map((p) => p.id)), [perim]);
  const f = useMemo(() => (d ? flux(d, ids, 12) : null), [d, ids]);
  const ana = useMemo(() => (d ? analyse(d, enCours) : []), [d, enCours]);
  const prod = useMemo(() => (d ? productivite(d, perim) : []), [d, perim]);
  const stocks = useMemo(() => (d ? rotationStocks(d, 90) : []), [d]);
  if (!d || !moi || !f) return null;
  if (!peut.centrePilotage(moi.role)) return <Vide titre="Accès réservé" texte="Le centre de pilotage est réservé à la direction de l'exploitation, au contrôle de gestion et à l'audit." />;
  const vis = new Set(projets.map((p) => p.id));
  const al = alertes(d).filter((a) => !a.projetId || vis.has(a.projetId)).sort((a, b) => Number(b.gravite === "rouge") - Number(a.gravite === "rouge"));
  const rouges = al.filter((a) => a.gravite === "rouge").length;
  const marge = ana.reduce((s, l) => s + l.margeNette, 0), ca = ana.reduce((s, l) => s + l.ca, 0);
  const tresor = f.lignes[f.lignes.length - 1]?.cumul ?? 0;
  const critiques = stocks.filter((s) => s.etat !== "ok");
  const valeurStock = stocks.reduce((s, x) => s + x.valeur, 0);
  // Productivité : parcelles en cours et dernières récoltes, du meilleur au plus faible rendement
  const lignesProd = prod.filter((x) => x.p.statut !== "termine" || x.recolteKg > 0).sort((a, b) => (b.atteint ?? -1) - (a.atteint ?? -1));
  const verrou = seuilsVerrouilles(d);
  const lien = (a: (typeof al)[number]) => a.lien ?? (a.projetId ? `#/app/projets/${a.projetId}` : "#/app/alertes");
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Pilotage · centre de commande" titre="Centre de pilotage de l'exploitation" texte="Quatre chiffres pour décider, les alertes qui demandent une action, la productivité de chaque parcelle et l'état des stocks." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric href={H("structure")} label="Marge nette à terminaison" icone={marge >= 0 ? TrendingUp : TrendingDown} valeur={<span className={marge < 0 ? "text-destructive" : ""}>{fcfa(marge)}</span>} sous={ca ? `${pct((marge / ca) * 100)} du chiffre d'affaires attendu des ${enCours.length} campagnes en cours` : "Aucune campagne en cours"}
          detail={() => ({ texte: "Marge nette attendue par parcelle de campagne : chiffre d'affaires moins coût complet (charges directes et part des frais de structure).", colonnes: ["Parcelle", "Campagne", "Production", "Chiffre d'affaires", "Coût complet à terminaison", "Marge nette"], lignes: [...ana].sort((x, y) => x.margeNette - y.margeNette).map((l) => [l.u.nom, l.p.nom, `${kg(l.productionKg)}${l.productionEstimee ? " (estimée)" : ""}`, fcfa(l.ca), fcfa(l.completTerminaison), <b className={l.margeNette < 0 ? "text-destructive" : "text-success"}>{fcfa(l.margeNette)}</b>]), total: `Total ${fcfa(marge)}` })} />
        <Metric href={H("caisse")} label="Trésorerie dégagée sur 12 mois" icone={Wallet} ton="success" ligne="line-1" valeur={<span className={tresor < 0 ? "text-destructive" : ""}>{fcfa(tresor)}</span>} sous={`À encaisser ${fcfa(f.creances)} · à payer ${fcfa(f.dettes)}`}
          detail={() => ({ texte: "Encaissements et décaissements, mois par mois, avec le cumul.", colonnes: ["Mois", "Encaissé", "Décaissé", "Solde du mois", "Cumul"], lignes: [...f.lignes].reverse().map((l) => [new Date(l.mois + "-15").toLocaleDateString("fr-FR", { month: "long", year: "numeric" }), fcfa(l.encaissements), fcfa(l.decaissements), <span className={l.solde < 0 ? "text-destructive" : "text-success"}>{fcfa(l.solde)}</span>, <b>{fcfa(l.cumul)}</b>]), total: `À encaisser ${fcfa(f.creances)} · à payer ${fcfa(f.dettes)}` })} />
        <Metric href={peut.voirTableauDG(moi.role) ? "#/app/alertes" : undefined} label="Alertes rouges" icone={ShieldAlert} ton="chart-4" ligne="line-3" valeur={<span className={rouges ? "text-destructive" : ""}>{nb(rouges)}</span>} sous={`${nb(al.length - rouges)} alertes orange en plus`}
          detail={() => ({ texte: "Toutes les alertes, les rouges d'abord, avec la décision attendue.", colonnes: ["Alerte", "Gravité", "Campagne", "Détail", "Décision attendue"], vide: "Aucune alerte.", lignes: al.map((a) => [<a className="text-primary hover:underline" href={lien(a)}>{a.titre}</a>, a.gravite === "rouge" ? <span className="tag tag-rejet">Rouge</span> : <span className="tag tag-attente">Orange</span>, d.projets.find((p) => p.id === a.projetId)?.nom ?? "—", a.detail, a.decision]) })} />
        <Metric href={peut.magasin(moi.role) ? "#/app/magasin" : undefined} label="Intrants en stock critique" icone={Package} ton="accent" ligne="line-2" valeur={<span className={critiques.some((s) => s.etat === "rupture") ? "text-destructive" : ""}>{nb(critiques.length)}</span>} sous={`sur ${nb(stocks.length)} suivis · valeur du stock ${fcfa(valeurStock)}`}
          detail={() => ({ texte: "Intrants en rupture ou sous le seuil d'alerte, avec leur couverture.", colonnes: ["Intrant", "Stock", "Seuil d'alerte", "État", "Sorties sur 90 jours", "Couverture", "Valeur"], vide: "Aucun intrant en stock critique.", lignes: critiques.map((x) => [x.article.nom, qu(x.stock, x.article.unite), qu(x.article.seuilAlerte, x.article.unite), x.etat === "rupture" ? <span className="tag tag-rejet">Rupture</span> : <span className="tag tag-attente">Critique</span>, qu(x.sorties, x.article.unite), x.couvertureJours !== null ? `${nb(x.couvertureJours)} jours` : "—", fcfa(x.valeur)]) })} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel titre="Alertes prioritaires" action={<a href="#/app/alertes" className="btn btn-ghost btn-sm">Toutes les alertes</a>}>
          {al.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucune alerte : rien ne demande d'action aujourd'hui.</p> : al.slice(0, 7).map((a) => (
            <a key={a.id} href={lien(a)} className="alert-row hover:bg-muted">
              <span className={`pastille ${a.gravite === "rouge" ? "pastille-rouge" : "pastille-orange"}`} />
              <div className="min-w-0"><p className="text-sm font-semibold leading-snug">{a.titre}</p><p className="text-xs leading-5 text-muted-foreground">{a.detail} <b className="font-semibold text-foreground">{a.decision}</b></p></div>
            </a>
          ))}
        </Panel>
        <Panel titre={<span className="inline-flex items-center gap-2">Seuils de déclenchement {verrou && <span className="tag tag-btp"><Lock size={12} />fixes</span>}</span>}>
          <div className="space-y-3 p-5">
            <div className="seuil-fixe"><Bug size={18} /><p className="text-sm leading-6">Maladie ou ravageur <b>non traité sous {SEUILS_FIXES_AGRI.incidentJours * 24} heures</b> après la détection : alerte rouge. La parcelle touchée reste bloquée jusqu'à la guérison.</p></div>
            <div className="seuil-fixe"><Percent size={18} /><p className="text-sm leading-6">Dépassement du budget d'une parcelle <b>au-delà de {SEUILS_FIXES_AGRI.ecartRouge} %</b> par rapport à l'avancement réel.</p></div>
            <div className="seuil-fixe"><Boxes size={18} /><p className="text-sm leading-6">Stock d'un intrant <b>au niveau ou sous son seuil d'alerte</b> ; rupture en rouge.</p></div>
            <div className="seuil-fixe"><Tag size={18} /><p className="text-sm leading-6">Prix unitaire d'un achat <b>supérieur de plus de {SEUILS_FIXES_AGRI.prixAnormalPct} %</b> au prix habituel du produit.</p></div>
            {verrou && <p className="text-xs leading-5 text-muted-foreground">Ces quatre seuils sont fixés par l'application et ne peuvent pas être modifiés par les utilisateurs, pour que personne ne puisse faire taire une alerte.</p>}
          </div>
        </Panel>
      </div>
      <Panel titre="Flux de trésorerie : encaissements et décaissements des 12 derniers mois"><div className="p-5"><FluxColonnes lignes={f.lignes} /></div></Panel>
      <Panel titre="Productivité par parcelle" action={<a href="#/app/carte" className="btn btn-ghost btn-sm">Voir le plan</a>}>
        {lignesProd.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucune parcelle en cours ni récoltée.</p> : (
          <div className="scroll-x"><table className="data-table min-w-[900px]"><thead><tr><th>Parcelle</th><th className="text-right">Rendement prévu</th><th className="text-right">Rendement réel</th><th>Objectif atteint</th><th className="text-right">Heures pointées</th><th className="text-right">Avancement</th></tr></thead><tbody>
            {lignesProd.map((x) => (
              <tr key={`${x.p.id}|${x.u.id}`}>
                <td className="cellule-nom"><p className="font-semibold leading-snug">{x.u.nom} · {x.u.culture ?? ""}</p><p className="text-xs text-muted-foreground">{x.p.nom}{x.p.statut === "termine" ? ` · terminée le ${dateFr(x.p.finPrevue)}` : ""}</p></td>
                <td className="num">{x.rendementPrevu ? `${nb(x.rendementPrevu)} kg/ha` : "—"}</td>
                <td className="num font-semibold">{x.rendementReel === null ? "Pas encore récolté" : `${nb(x.rendementReel)} kg/ha`}</td>
                <td><div className="flex items-center gap-3"><div className="flex-1"><Jauge valeur={x.atteint} /></div><span className="w-14 text-right text-sm font-semibold tabular">{x.atteint === null ? "—" : pct(x.atteint)}</span></div></td>
                <td className="num">{x.heures > 0 ? `${nb(x.heures)} h` : "—"}</td>
                <td className="num">{pct(x.avancement)}</td>
              </tr>
            ))}
          </tbody></table></div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Le trait vertical de chaque jauge marque l'objectif (100 % du rendement prévu). Récolte nette des pertes, rapportée à la surface de la parcelle. Les heures pointées comprennent les journaliers, tâcherons et permanents.</p>
      </Panel>
      <Panel titre="Stocks d'intrants : état et rotation sur 90 jours" action={<a href="#/app/magasin" className="btn btn-ghost btn-sm">Ouvrir le magasin</a>}>
        {stocks.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucun intrant suivi au magasin.</p> : (
          <div className="scroll-x"><table className="data-table min-w-[860px]"><thead><tr><th>Intrant</th><th className="text-right">Stock</th><th className="text-right">Sorties sur 90 jours</th><th className="text-right">Couverture</th><th className="text-right">Rotation</th><th>État</th></tr></thead><tbody>
            {[...stocks].sort((a, b) => ["rupture", "critique", "ok"].indexOf(a.etat) - ["rupture", "critique", "ok"].indexOf(b.etat) || (a.couvertureJours ?? 1e9) - (b.couvertureJours ?? 1e9)).map((s) => (
              <tr key={s.article.id}>
                <td className="cellule-nom"><p className="font-semibold leading-snug">{s.article.nom}</p><p className="text-xs text-muted-foreground">Seuil d'alerte : {qu(s.article.seuilAlerte, s.article.unite)}</p></td>
                <td className="num">{qu(Math.max(0, s.stock), s.article.unite)}</td>
                <td className="num">{qu(s.sorties, s.article.unite)}</td>
                <td className="num">{s.etat === "rupture" ? "Épuisé" : s.couvertureJours === null ? "Pas de sortie" : `${nb(s.couvertureJours)} jour${Math.round(s.couvertureJours) > 1 ? "s" : ""}`}</td>
                <td className="num">{s.rotation === null ? "—" : `${nb(s.rotation, 1)} fois`}</td>
                <td><span className={`tag ${s.etat === "rupture" ? "tag-rejet" : s.etat === "critique" ? "tag-attente" : "tag-ok"}`}>{s.etat === "rupture" ? "Rupture" : s.etat === "critique" ? "Stock critique" : "Disponible"}</span></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Couverture = nombre de jours que le stock tiendra au rythme des sorties des 90 derniers jours. Rotation = sorties de la période ÷ stock actuel.</p>
      </Panel>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Gauge size={14} />Périmètre : {perim.length === projets.length ? "toutes les campagnes visibles" : "les campagnes posées sur le plan de l'exploitation"} · {kg(prod.reduce((s, x) => s + x.recolteKg, 0))} récoltés au total.</p>
    </div>
  );
}
