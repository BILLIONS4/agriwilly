import { useKpi } from "@/lib/useKpi";
import { TrendingUp, Wallet, Landmark, HandCoins, ArrowRight, Gauge } from "lucide-react";
import { useStore } from "@/lib/store";
import { indicateurs, alertes, millions, pct, dec, fcfa, dateFr, aujourdhui } from "@/lib/calc";
import { Metric, Panel, Pastille, Vide } from "@/components/ui";
import { projetsVisibles } from "@/lib/perm";
import { voc } from "@/lib/vocab";
import { IndicateursFiliere } from "@/components/filiere";

export function Tableau() {
  const H = useKpi();
  const { d, moi } = useStore();
  if (!d || !moi) return null;
  const projets = projetsVisibles(moi, d.projets).filter((p) => p.statut === "actif");
  const v = voc(d.entreprise.secteur);
  const lignes = projets.map((p) => ({ p, k: indicateurs(d, p) }));
  const tot = lignes.reduce(
    (s, { k }) => ({ ca: s.ca + k.chiffreAffaires, marge: s.marge + k.margeTerminaison, budget: s.budget + k.budget, cat: s.cat + k.coutTerminaison, treso: s.treso + k.tresorerie, creances: s.creances + k.creances, reel: s.reel + k.reel }),
    { ca: 0, marge: 0, budget: 0, cat: 0, treso: 0, creances: 0, reel: 0 },
  );
  const al = alertes(d).filter((a) => !a.projetId || projets.some((p) => p.id === a.projetId));
  const nb = { rouge: lignes.filter((x) => x.k.couleur === "rouge").length, orange: lignes.filter((x) => x.k.couleur === "orange").length, vert: lignes.filter((x) => x.k.couleur === "vert").length };
  const max = Math.max(1, ...lignes.map(({ k }) => Math.max(k.budget, k.coutTerminaison)));

  if (!projets.length) return <Panel><Vide titre={`Aucun ${v.projet} actif`} texte={`Créez ${v.unPprojet} pour suivre le budget, les dépenses et la marge.`} action={<a className="btn btn-primary" href="#/app/projets">Créer {v.unPprojet}</a>} /></Panel>;

  return (
    <div className="space-y-8 page-enter">
      <div>
        <p className="eyebrow">{d.entreprise.nom} · profil {v.espace} · {projets.length} {v.projets.toLowerCase()} en cours</p>
        <h1 className="mt-2 text-2xl font-bold md:text-3xl">Où l'entreprise gagne, et où elle perd</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span className="flex items-center gap-2"><Pastille c="rouge" />{nb.rouge} en danger</span>
          <span className="flex items-center gap-2"><Pastille c="orange" />{nb.orange} à surveiller</span>
          <span className="flex items-center gap-2"><Pastille c="vert" />{nb.vert} sous contrôle</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric href={H("marge")} label="Marge à terminaison" icone={TrendingUp} ton={tot.marge < 0 ? "accent" : "success"} ligne="line-1" valeur={<span className={tot.marge < 0 ? "text-destructive" : ""}>{millions(tot.marge)}</span>} sous={`${pct(tot.ca ? (tot.marge / tot.ca) * 100 : 0, 1)} du chiffre d'affaires attendu (${millions(tot.ca)})`}
          detail={() => ({ texte: `Marge attendue à la fin de chaque ${v.projet}, au rythme actuel des dépenses.`, colonnes: [v.Projet, "Client", "Chiffre d'affaires", "Coût à terminaison", "Marge à terminaison", "Part du chiffre d'affaires", "Situation"], lignes: [...lignes].sort((x, y) => x.k.margeTerminaison - y.k.margeTerminaison).map(({ p, k }) => [<a className="text-primary hover:underline" href={`#/app/projets/${p.id}`}>{p.nom}</a>, p.client || "—", fcfa(k.chiffreAffaires), fcfa(k.coutTerminaison), <b className={k.margeTerminaison < 0 ? "text-destructive" : "text-success"}>{fcfa(k.margeTerminaison)}</b>, pct(k.chiffreAffaires ? (k.margeTerminaison / k.chiffreAffaires) * 100 : 0, 1), <span className="inline-flex items-center gap-2"><Pastille c={k.couleur} />{k.raisons[0] ?? "Sous contrôle"}</span>]), total: `Total ${fcfa(tot.marge)}` })} />
        <Metric href={H("cout")} label="Coût à terminaison" icone={Gauge} valeur={millions(tot.cat)} sous={`Budget ${millions(tot.budget)} · écart ${tot.cat > tot.budget ? "+" : ""}${millions(tot.cat - tot.budget)}`}
          detail={() => ({ texte: "Budget, dépensé et coût projeté à la fin, avec l'écart.", colonnes: [v.Projet, "Budget", "Dépensé (validé)", "Avancement", "Coût à terminaison", "Écart"], lignes: [...lignes].sort((x, y) => (y.k.coutTerminaison - y.k.budget) - (x.k.coutTerminaison - x.k.budget)).map(({ p, k }) => [<a className="text-primary hover:underline" href={`#/app/projets/${p.id}`}>{p.nom}</a>, fcfa(k.budget), fcfa(k.reel), `${dec(k.avancement, 0)} %`, fcfa(k.coutTerminaison), <b className={k.coutTerminaison > k.budget ? "text-destructive" : "text-success"}>{k.coutTerminaison > k.budget ? "+" : ""}{fcfa(k.coutTerminaison - k.budget)}</b>]), total: `Total ${fcfa(tot.cat)} pour ${fcfa(tot.budget)} de budget` })} />
        <Metric href={H("tresorerie")} label={`Trésorerie des ${v.projets.toLowerCase()}`} icone={Landmark} ton="chart-4" ligne="line-3" valeur={<span className={tot.treso < 0 ? "text-destructive" : ""}>{millions(tot.treso)}</span>} sous={`Encaissé moins dépensé sur les ${v.projets.toLowerCase()} en cours`}
          detail={() => ({ texte: `Ce que chaque ${v.projet} a encaissé, moins ce qu'il a dépensé.`, colonnes: [v.Projet, "Encaissé", "Dépensé (validé)", "Trésorerie", "Reste à encaisser"], lignes: [...lignes].sort((x, y) => x.k.tresorerie - y.k.tresorerie).map(({ p, k }) => [<a className="text-primary hover:underline" href={`#/app/projets/${p.id}`}>{p.nom}</a>, fcfa(k.encaisse), fcfa(k.reel), <b className={k.tresorerie < 0 ? "text-destructive" : "text-success"}>{fcfa(k.tresorerie)}</b>, fcfa(k.creances)]), total: `Total ${fcfa(tot.treso)}` })} />
        <Metric href={H("creances")} label="Créances clients" icone={HandCoins} ton="accent" ligne="line-2" valeur={millions(tot.creances)} sous="Facturé ou vendu, pas encore encaissé"
          detail={() => { const auj = aujourdhui(); const l = d.recettes.filter((x) => projets.some((p) => p.id === x.projetId) && x.montant - x.encaisse > 0).sort((x, y) => ((x.echeance ?? x.date) < (y.echeance ?? y.date) ? -1 : 1)); return { texte: "Chaque facture, décompte ou vente pas encore entièrement encaissé, du plus ancien au plus récent.", colonnes: ["Client", v.Projet, "Libellé", "Date", "Échéance", "Montant", "Encaissé", "Reste dû"], vide: "Aucune créance : tout est encaissé.", lignes: l.map((x) => { const p = d.projets.find((y) => y.id === x.projetId); const retard = x.echeance && x.echeance < auj; return [p?.client || "—", p?.nom ?? "—", x.libelle, dateFr(x.date), x.echeance ? <span className={retard ? "font-semibold text-destructive" : ""}>{dateFr(x.echeance)}{retard ? " · échue" : ""}</span> : "—", fcfa(x.montant), fcfa(x.encaisse), <b>{fcfa(x.montant - x.encaisse)}</b>]; }), total: `Total ${fcfa(l.reduce((t, x) => t + x.montant - x.encaisse, 0))}` }; }} />
      </div>

      <IndicateursFiliere />

      <Panel titre={`Tous les ${v.projets.toLowerCase()}`} action={<a href="#/app/projets" className="btn btn-ghost btn-sm">Voir le détail<ArrowRight /></a>}>
        <div className="scroll-x">
          <table className="data-table min-w-[980px]">
            <thead><tr><th>{v.Projet}</th><th>Avancement / budget consommé</th><th>IPC</th><th>Coût à terminaison</th><th>Marge à terminaison</th><th className="!text-left">Pourquoi</th></tr></thead>
            <tbody>
              {lignes.map(({ p, k }) => (
                <tr key={p.id} className="cursor-pointer" onClick={() => (location.hash = `/app/projets/${p.id}`)}>
                  <td><div className="flex items-center gap-3"><Pastille c={k.couleur} /><div><p className="font-semibold leading-snug">{p.nom}</p><p className="mt-1 text-xs text-muted-foreground">{p.lieu} · {p.client}</p></div></div></td>
                  <td className="w-64"><div className="progress" title="Barre : avancement validé ; trait : budget consommé"><i style={{ width: `${Math.min(100, k.avancement)}%` }} /><b style={{ left: `${Math.min(100, k.consommationPct)}%` }} /></div><p className="mt-2 text-xs text-muted-foreground tabular">{pct(k.avancement)} réalisé · {pct(k.consommationPct)} du budget dépensé</p></td>
                  <td className={`tabular font-semibold ${k.ipc !== null && k.ipc < d.entreprise.seuilIpcRouge ? "text-destructive" : ""}`}>{k.ipc === null ? "—" : dec(k.ipc, 2)}</td>
                  <td className="tabular font-semibold">{millions(k.coutTerminaison)}<p className="text-xs font-normal text-muted-foreground">budget {millions(k.budget)}</p></td>
                  <td className={`tabular font-semibold ${k.margeTerminaison < 0 ? "text-destructive" : "text-success"}`}>{millions(k.margeTerminaison)}<p className="text-xs font-medium text-muted-foreground">{pct(k.margePct, 1)} · objectif {pct(p.margeVisee)}</p></td>
                  <td className="!text-left text-xs leading-5 text-muted-foreground">{k.raisons.length ? k.raisons.join(" · ") : "Sous contrôle"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel titre={`Budget et coût à terminaison par ${v.projet}`}>
          <div className="cmp-bars p-5">
            {lignes.map(({ p, k }) => (
              <div key={p.id} className="cmp-row">
                <div><p className="font-semibold leading-snug">{p.nom}</p><p className="text-muted-foreground tabular">{millions(k.coutTerminaison)} prévus pour {millions(k.budget)}</p></div>
                <div className="cmp-track">
                  <span className="cmp-budget" style={{ width: `${(k.budget / max) * 100}%` }} />
                  <span className={`cmp-reel ${k.coutTerminaison > k.budget ? "is-over" : ""}`} style={{ width: `${(k.coutTerminaison / max) * 100}%` }} />
                </div>
              </div>
            ))}
            <p className="flex flex-wrap gap-5 pt-1 text-xs text-muted-foreground"><span className="flex items-center gap-2"><i className="inline-block h-3 w-5 rounded-sm bg-[color-mix(in_oklch,var(--primary)_18%,var(--card))]" />Budget</span><span className="flex items-center gap-2"><i className="inline-block h-2 w-5 rounded-sm bg-primary" />Coût à terminaison</span><span className="flex items-center gap-2"><i className="inline-block h-2 w-5 rounded-sm bg-destructive" />Dépassement</span></p>
          </div>
        </Panel>
        <Panel titre="Alertes prioritaires" action={<a href="#/app/alertes" className="btn btn-ghost btn-sm">Toutes<ArrowRight /></a>}>
          {al.length === 0 ? <Vide titre="Aucune alerte" texte="Tous les projets sont dans les seuils fixés." /> : al.slice(0, 5).map((a) => (
            <a key={a.id} href={a.lien ?? `#/app/projets/${a.projetId}`} className="alert-row hover:bg-muted">
              <Pastille c={a.gravite} />
              <div className="min-w-0"><p className="text-sm font-semibold leading-snug">{a.titre}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{d.projets.find((p) => p.id === a.projetId)?.nom} · {a.decision}</p></div>
            </a>
          ))}
        </Panel>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Wallet size={14} />IPC = valeur du travail réalisé ÷ dépenses validées. En dessous de {dec(d.entreprise.seuilIpcRouge, 2)}, le projet dépense plus qu'il ne produit.</p>
    </div>
  );
}
