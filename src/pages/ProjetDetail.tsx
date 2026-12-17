import { precedente, retour } from "@/lib/router";
import { useKpi } from "@/lib/useKpi";
import { ChampsSurMesure, champsManquants, nettoyer } from "@/components/surMesure";
import { useState } from "react";
import { ArrowLeft, Gauge, TrendingUp, Wallet, Activity, Wheat, Scale, Receipt, PencilLine, HandCoins, Printer } from "lucide-react";
import { useStore } from "@/lib/store";
import { indicateurs, budgetUnite, avancementUnite, fcfa, devise, pct, dateFr, dateHeureFr, kg, dec } from "@/lib/calc";
import { POSTES } from "@/lib/seed";
import { peut } from "@/lib/perm";
import { Dialog, Field, Metric, Panel, Pastille, Vide, useToast } from "@/components/ui";
import { TableAvancements, TableDepenses } from "@/components/listes";
import type { LigneBudget, Projet } from "@/lib/types";
import { voc } from "@/lib/vocab";

const ONGLETS = ["Synthèse", "Budget", "Dépenses", "Avancement", "Recettes", "Journal"] as const;
const LIB_ONGLET = (o: string, agri: boolean) => (o === "Recettes" ? (agri ? "Ventes" : "Décomptes") : o === "Avancement" && agri ? "Stades culturaux" : o);

export function ProjetDetail({ id }: { id: string }) {
  const H = useKpi();
  const { d, moi } = useStore();
  const [onglet, setOnglet] = useState<(typeof ONGLETS)[number]>("Synthèse");
  if (!d || !moi) return null;
  const p = d.projets.find((x) => x.id === id);
  if (!p || (moi.projets !== "tous" && !moi.projets.includes(p.id))) return <Panel><Vide titre="Projet introuvable" texte="Ce projet n'existe pas ou ne vous est pas attribué." action={<a className="btn btn-outline" href="#/app/projets">Retour aux projets</a>} /></Panel>;
  const k = indicateurs(d, p);
  const agri = p.secteur === "AGRI";
  const v = voc(p.secteur);
  const depsP = d.depenses.filter((x) => x.projetId === p.id);
  const somme = (l: { montant: number }[]) => l.reduce((t, x) => t + x.montant, 0);
  const parUnite = () => p.unites.map((u) => {
    const b = budgetUnite(p, u.id), av = avancementUnite(d, p.id, u.id), r = somme(depsP.filter((x) => x.uniteId === u.id && x.statut === "validee"));
    return { u, b, av, r, va: (b * av) / 100, att: somme(depsP.filter((x) => x.uniteId === u.id && x.statut === "en_attente")) };
  });
  const parPoste = () => (Object.keys(POSTES) as (keyof typeof POSTES)[]).map((po) => ({ po, b: somme(p.budget.filter((l) => l.poste === po)), r: somme(depsP.filter((x) => x.poste === po && x.statut === "validee")), att: somme(depsP.filter((x) => x.poste === po && x.statut === "en_attente")) })).filter((x) => x.b || x.r || x.att);
  const nomU = (uid: string) => p.unites.find((u) => u.id === uid)?.nom ?? "—";
  const auteur = (uid: string) => d.utilisateurs.find((u) => u.id === uid)?.nom ?? "—";
  const rouge = (n: number, t: string) => <span className={n < 0 ? "text-destructive font-semibold" : ""}>{t}</span>;
  return (
    <div className="space-y-6 page-enter">
      <a href="#/app/projets" onClick={(e) => { if (precedente() === "/app/projets") { e.preventDefault(); retour("/app/projets"); } }} className="no-print inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft size={16} />{v.projets}</a>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex flex-wrap items-center gap-2"><span className="tag">{v.Projet}</span><span className="tag">Budget v{p.budgetVersion}</span></p>
          <h1 className="mt-3 flex items-center gap-3 text-2xl font-bold md:text-3xl"><Pastille c={k.couleur} />{p.nom}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{p.lieu} · {p.client} · du {dateFr(p.debutPrevu)} au {dateFr(p.finPrevue)} · responsable : {d.utilisateurs.find((u) => u.id === p.responsableId)?.nom ?? "—"}</p>
          {(() => { const r = peut.voirMarge(moi.role) ? k.raisons : k.raisons.filter((x) => !/marge/i.test(x)); return r.length > 0 && <p className="mt-2 text-sm font-semibold text-destructive">{r.join(" · ")}</p>; })()}
        </div>
        <button className="btn btn-outline no-print" onClick={() => print()}><Printer />Imprimer la fiche</button>
      </div>
      <div className="tabs no-print">{ONGLETS.filter((o) => (o === "Budget" || o === "Dépenses" ? peut.voirFinances(moi.role) : o === "Avancement" ? peut.voirTechnique(moi.role) : o === "Recettes" ? peut.voirVentes(moi.role) : o === "Journal" ? peut.voirJournal(moi.role) : true)).map((o) => <button key={o} className={`tab ${onglet === o ? "is-active" : ""}`} onClick={() => setOnglet(o)}>{LIB_ONGLET(o, agri)}</button>)}</div>

      {onglet === "Synthèse" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {peut.voirMarge(moi.role) ? <Metric href={H("marge", p.id)} label="Marge à terminaison" icone={TrendingUp} ton="success" ligne="line-1" valeur={<span className={k.margeTerminaison < 0 ? "text-destructive" : ""}>{fcfa(k.margeTerminaison)}</span>} sous={`${pct(k.margePct, 1)} de ${fcfa(k.chiffreAffaires)}${agri ? " de ventes attendues" : " de marché"} · objectif ${pct(p.margeVisee)}`} /> : <Metric label="Avancement validé" icone={TrendingUp} ton="success" ligne="line-1" valeur={pct(k.avancement)} sous="Moyenne des parcelles, pondérée par le budget" detail={() => ({ texte: "Comment la marge attendue en fin de projet est obtenue.", colonnes: ["Élément", "Montant"], lignes: [[agri ? "Ventes attendues (production estimée × prix)" : "Montant du marché et avenants", fcfa(k.chiffreAffaires)], ["Budget", fcfa(k.budget)], ["Dépensé à ce jour (validé)", fcfa(k.reel)], ["Coût à terminaison", fcfa(k.coutTerminaison)], [<b>Marge à terminaison</b>, rouge(k.margeTerminaison, fcfa(k.margeTerminaison))], ["Marge visée", pct(p.margeVisee)]] })} />}
            <Metric href={H("cout", p.id)} label="Coût à terminaison" icone={Gauge} valeur={fcfa(k.coutTerminaison)} sous={`Budget ${fcfa(k.budget)} · écart ${k.ecartPct > 0 ? "+" : ""}${pct(k.ecartPct, 1)}`} detail={() => ({ texte: "Budget et dépenses par poste.", colonnes: ["Poste", "Budget", "Dépensé", "En attente", "Reste au budget"], lignes: parPoste().map((x) => [POSTES[x.po], fcfa(x.b), fcfa(x.r), fcfa(x.att), rouge(x.b - x.r, fcfa(x.b - x.r))]), total: `Coût à terminaison ${fcfa(k.coutTerminaison)} pour un budget de ${fcfa(k.budget)}` })} />
            <Metric href={H("avancement", p.id)} label="Indice de performance des coûts" icone={Activity} ton="chart-4" ligne="line-3" valeur={<span className={k.ipc !== null && k.ipc < d.entreprise.seuilIpcRouge ? "text-destructive" : ""}>{k.ipc === null ? "—" : dec(k.ipc, 2)}</span>} sous={`${pct(k.avancement)} réalisé pour ${pct(k.consommationPct)} du budget dépensé`} detail={() => ({ texte: "Par " + v.unite + " : valeur du travail fait (budget × avancement) comparée à ce qui a été dépensé. Sous 1, on dépense plus que ce que le travail vaut.", colonnes: [v.Unite, "Avancement", "Budget", "Valeur du travail fait", "Dépensé", "Indice"], lignes: parUnite().map((x) => [x.u.nom, pct(x.av), fcfa(x.b), fcfa(x.va), fcfa(x.r), x.r > 0 && x.va > 0 ? <span className={x.va / x.r < d.entreprise.seuilIpcRouge ? "text-destructive font-semibold" : ""}>{dec(x.va / x.r, 2)}</span> : "—"]) })} />
            <Metric href={H("cout", p.id)} label="Dépenses" icone={Wallet} valeur={fcfa(k.reel)} sous={`Validées · ${fcfa(k.engage)} en attente de validation`} detail={() => ({ colonnes: ["Date", "Dépense", v.Unite, "Poste", "Fournisseur", "Montant", "Statut", "Saisie par"], vide: "Aucune dépense saisie.", lignes: depsP.filter((x) => x.statut !== "rejetee").sort((a, b) => (a.date < b.date ? 1 : -1)).map((x) => [dateFr(x.date), x.libelle, nomU(x.uniteId), POSTES[x.poste], x.fournisseur || "—", fcfa(x.montant), x.statut === "validee" ? <span className="tag tag-ok">Validée</span> : <span className="tag tag-attente">En attente</span>, auteur(x.auteurId)]) })} />
            {agri ? (
              <>
                <Metric href={H("cout-revient", p.id)} label="Coût de production" icone={Wheat} ton="accent" ligne="line-2" valeur={k.coutKg ? `${Math.round(k.coutKg)} F/kg` : "—"} sous={`Prix de vente attendu ${p.prixVenteKg} F/kg · production estimée ${kg(k.productionEstimeeKg)}`} detail={() => ({ texte: "Par " + v.unite + " : dépenses, production et coût par kilo.", colonnes: [v.Unite, "Surface", "Dépensé", "Production prévue", "Récolté", "Pertes", "Coût par kg"], lignes: parUnite().map((x) => { const avs = d.avancements.filter((a) => a.projetId === p.id && a.uniteId === x.u.id && a.statut === "validee"); const rec = avs.reduce((t, a) => t + (a.recolteKg ?? 0), 0), per = avs.reduce((t, a) => t + (a.perteKg ?? 0), 0); const prev = x.u.uniteMesure === "ha" ? x.u.quantite * (x.u.rendementPrevuKgHa ?? 0) : 0; const base = rec > 0 ? rec - per : prev; return [x.u.nom, `${dec(x.u.quantite, 1)} ${x.u.uniteMesure}`, fcfa(x.r), kg(prev), kg(rec), kg(per), base > 0 && x.r > 0 ? `${Math.round(x.r / base)} F/kg` : "—"]; }) })} />
                <Metric href={H("cout-revient", p.id)} label="Seuil de rentabilité" icone={Scale} valeur={k.seuilKg ? kg(k.seuilKg) : "—"} sous={k.tauxPerte !== null ? `Pertes post-récolte ${pct(k.tauxPerte)} (${kg(k.perteKg)} sur ${kg(k.recolteKg)})` : `Production prévue ${kg(k.productionPrevueKg)}`} detail={() => ({ texte: "Quantité à vendre au prix attendu pour couvrir le coût à terminaison.", colonnes: ["Élément", "Valeur"], lignes: [["Coût à terminaison", fcfa(k.coutTerminaison)], ["Prix de vente attendu", `${p.prixVenteKg ?? 0} F/kg`], [<b>Seuil de rentabilité</b>, k.seuilKg ? kg(k.seuilKg) : "—"], ["Production prévue", kg(k.productionPrevueKg)], ["Production estimée", kg(k.productionEstimeeKg)], ["Récolté", kg(k.recolteKg)], ["Pertes post-récolte", kg(k.perteKg)]] })} />
              </>
            ) : (
              <>
                <Metric href={H("tresorerie", p.id)} label="Travaux non facturés" icone={Receipt} ton="accent" ligne="line-2" valeur={fcfa(k.nonFacture)} sous={`Facturé ${fcfa(k.facture)} · encaissé ${fcfa(k.encaisse)}`} detail={() => ({ texte: `Travaux réalisés (${pct(k.avancement)} du marché) moins ce qui est déjà facturé.`, colonnes: ["Décompte", "Date", "Échéance", "Montant", "Encaissé", "Reste dû"], vide: "Aucun décompte émis.", lignes: d.recettes.filter((r) => r.projetId === p.id).map((r) => [r.libelle, dateFr(r.date), r.echeance ? dateFr(r.echeance) : "—", fcfa(r.montant), fcfa(r.encaisse), fcfa(r.montant - r.encaisse)]), total: `Valeur des travaux faits ${fcfa((k.chiffreAffaires * k.avancement) / 100)} · facturé ${fcfa(k.facture)} · non facturé ${fcfa(k.nonFacture)}` })} />
                <Metric href={H("tresorerie", p.id)} label="Trésorerie du projet" icone={HandCoins} valeur={<span className={k.tresorerie < 0 ? "text-destructive" : ""}>{fcfa(k.tresorerie)}</span>} sous="Encaissé moins dépensé" detail={() => ({ texte: "Entrées encaissées et dépenses validées, de la plus récente à la plus ancienne.", colonnes: ["Date", "Mouvement", "Entrée", "Sortie"], vide: "Aucun mouvement.", lignes: [...d.recettes.filter((r) => r.projetId === p.id && r.encaisse > 0).map((r) => ({ dt: r.date, l: [dateFr(r.date), r.libelle, <span className="text-success font-semibold">{fcfa(r.encaisse)}</span>, ""] })), ...depsP.filter((x) => x.statut === "validee").map((x) => ({ dt: x.date, l: [dateFr(x.date), x.libelle, "", fcfa(x.montant)] }))].sort((a, b) => (a.dt < b.dt ? 1 : -1)).map((x) => x.l), total: `Encaissé ${fcfa(k.encaisse)} − dépensé ${fcfa(k.reel)} = ${fcfa(k.tresorerie)}` })} />
              </>
            )}
          </div>
          <Panel titre={`Par ${v.unite}`}>
            <div className="scroll-x">
              <table className="data-table min-w-[760px]">
                <thead><tr><th>{v.Unite}</th><th>Budget</th><th>Dépensé</th><th>Avancement / consommé</th><th>Écart à terminaison</th></tr></thead>
                <tbody>
                  {p.unites.map((u) => {
                    const b = budgetUnite(p, u.id);
                    const r = d.depenses.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee").reduce((s, x) => s + x.montant, 0);
                    const a = avancementUnite(d, p.id, u.id);
                    const va = (b * a) / 100;
                    const cat = r === 0 ? b : va > 0 ? r + (b - va) / (va / r) : Math.max(b, r);
                    const conso = b ? (r / b) * 100 : 0;
                    return (
                      <tr key={u.id}>
                        <td><p className="font-semibold">{u.nom}{u.culture ? ` · ${u.culture}` : ""}</p><p className="text-xs text-muted-foreground">{dateFr(u.debutPrevu)} → {dateFr(u.finPrevue)} · {u.quantite ? `${u.quantite.toLocaleString("fr-FR")} ${u.uniteMesure}` : "Forfait"}{u.rendementPrevuKgHa ? ` · ${kg(u.rendementPrevuKgHa)}/ha prévus` : ""}</p></td>
                        <td className="tabular">{fcfa(b)}</td>
                        <td className="tabular">{fcfa(r)}</td>
                        <td className="w-64"><div className="progress"><i style={{ width: `${Math.min(100, a)}%` }} /><b style={{ left: `${Math.min(100, conso)}%` }} /></div><p className="mt-1.5 text-xs text-muted-foreground tabular">{a} % réalisé · {pct(conso)} consommé</p></td>
                        <td className={`tabular font-semibold ${cat - b > b * 0.05 ? "text-destructive" : ""}`}>{cat - b > 0 ? "+" : ""}{fcfa(cat - b)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
          <p className="text-xs leading-5 text-muted-foreground">Méthode : valeur acquise = budget × avancement validé ; IPC = valeur acquise ÷ dépenses validées ; coût à terminaison = dépensé + reste à faire ÷ IPC. Les dépenses en attente ne sont pas comptées tant qu'elles ne sont pas validées.</p>
        </div>
      )}
      {onglet === "Budget" && <Budget p={p} />}
      {onglet === "Dépenses" && <Panel titre="Dépenses du projet"><TableDepenses depenses={d.depenses.filter((x) => x.projetId === p.id)} actions vide="Aucune dépense saisie sur ce projet." /></Panel>}
      {onglet === "Avancement" && <Panel titre="Déclarations d'avancement"><TableAvancements avancements={d.avancements.filter((x) => x.projetId === p.id).sort((a, b) => (a.date < b.date ? 1 : -1))} actions vide="Aucun avancement déclaré." /></Panel>}
      {onglet === "Recettes" && <Recettes p={p} />}
      {onglet === "Journal" && (
        <Panel titre="Journal du projet">
          {d.journal.filter((j) => j.objet === p.nom).length === 0 ? <Vide titre="Aucune opération" texte="Les opérations sur ce projet apparaîtront ici." /> : (
            <div className="scroll-x"><table className="data-table min-w-[640px]"><thead><tr><th>Date</th><th>Par</th><th>Action</th><th>Détail</th></tr></thead><tbody>
              {d.journal.filter((j) => j.objet === p.nom).map((j) => <tr key={j.id}><td className="whitespace-nowrap text-xs">{dateHeureFr(j.le)}</td><td className="text-sm">{d.utilisateurs.find((u) => u.id === j.par)?.nom ?? j.par}</td><td className="text-sm font-semibold">{j.action}</td><td className="text-sm text-muted-foreground">{j.detail}</td></tr>)}
            </tbody></table></div>
          )}
        </Panel>
      )}
    </div>
  );
}

function Budget({ p }: { p: Projet }) {
  const { d, moi, lectureSeule, reviserBudget } = useStore();
  const toast = useToast();
  const [edition, setEdition] = useState(false);
  const [lignes, setLignes] = useState<LigneBudget[]>(p.budget);
  const [motif, setMotif] = useState("");
  if (!d || !moi) return null;
  const reelPoste = (uniteId: string, poste: string) => d.depenses.filter((x) => x.projetId === p.id && x.uniteId === uniteId && x.poste === poste && x.statut === "validee").reduce((s, x) => s + x.montant, 0);
  const total = p.budget.reduce((s, l) => s + l.montant, 0);
  return (
    <Panel titre={`Budget version ${p.budgetVersion} · ${fcfa(total)}`} action={peut.gererProjets(moi.role) && !lectureSeule && <button className="btn btn-outline btn-sm" onClick={() => { setLignes(p.budget); setEdition(true); }}><PencilLine />Réviser le budget</button>}>
      <div className="scroll-x">
        <table className="data-table min-w-[700px]">
          <thead><tr><th>Unité / poste</th><th>Budget</th><th>Dépensé (validé)</th><th>Reste</th></tr></thead>
          <tbody>
            {p.unites.map((u) => [
              <tr key={u.id} className="bg-muted"><td colSpan={4} className="font-bold">{u.nom}</td></tr>,
              ...p.budget.filter((l) => l.uniteId === u.id).map((l) => {
                const r = reelPoste(u.id, l.poste);
                return <tr key={l.id}><td className="pl-8 text-sm">{POSTES[l.poste]}</td><td className="tabular">{fcfa(l.montant)}</td><td className="tabular">{fcfa(r)}</td><td className={`tabular font-semibold ${l.montant - r < 0 ? "text-destructive" : ""}`}>{fcfa(l.montant - r)}</td></tr>;
              }),
            ])}
          </tbody>
        </table>
      </div>
      <Dialog ouvert={edition} fermer={() => setEdition(false)} icone={PencilLine} titre="Réviser le budget" sousTitre="La révision crée une nouvelle version. L'ancienne reste dans le journal d'audit avec le motif." pied={<><button className="btn btn-outline" onClick={() => setEdition(false)}>Annuler</button><button className="btn btn-primary" disabled={motif.trim().length < 5} onClick={() => { reviserBudget(p.id, lignes, motif.trim()); setEdition(false); setMotif(""); toast(`Budget passé en version ${p.budgetVersion + 1}.`); }}>Enregistrer la version {p.budgetVersion + 1}</button></>}>
        <div className="grid gap-3">
          {p.unites.map((u) => (
            <div key={u.id} className="rounded-md border p-3">
              <p className="mb-2 text-sm font-bold">{u.nom}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {lignes.filter((l) => l.uniteId === u.id).map((l) => (
                  <Field key={l.id} label={POSTES[l.poste]}><input className="input tabular" inputMode="numeric" value={l.montant} onChange={(e) => setLignes(lignes.map((x) => (x.id === l.id ? { ...x, montant: Number(e.target.value.replace(/\D/g, "")) || 0 } : x)))} /></Field>
                ))}
              </div>
            </div>
          ))}
          <p className="text-sm font-semibold tabular">Nouveau total : {fcfa(lignes.reduce((s, l) => s + l.montant, 0))} (actuel {fcfa(total)})</p>
          <Field label="Motif de la révision (obligatoire)"><textarea className="input" value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : hausse du prix du ciment, avenant n° 1 signé…" /></Field>
        </div>
      </Dialog>
    </Panel>
  );
}

function Recettes({ p }: { p: Projet }) {
  const { d, moi, lectureSeule, ajouterRecette, encaisser } = useStore();
  const toast = useToast();
  const [nouv, setNouv] = useState(false);
  const [extraRec, setExtraRec] = useState<Record<string, string>>({});
  const [enc, setEnc] = useState<string | null>(null);
  const [f, setF] = useState({ libelle: "", montant: "", kg: "", date: new Date().toISOString().slice(0, 10), echeance: "" });
  const [m, setM] = useState("");
  if (!d || !moi) return null;
  const agri = p.secteur === "AGRI";
  const rec = d.recettes.filter((r) => r.projetId === p.id);
  const ok = peut.facturer(moi.role) && !lectureSeule;
  const num = (s: string) => Number(s.replace(/\D/g, "")) || 0;
  return (
    <Panel titre={agri ? "Ventes et encaissements" : "Avances, décomptes et encaissements"} action={ok && <button className="btn btn-primary btn-sm" onClick={() => setNouv(true)}><Receipt />{agri ? "Enregistrer une vente" : "Émettre un décompte"}</button>}>
      {rec.length === 0 ? <Vide titre="Aucune recette" texte={agri ? "Les ventes de la récolte apparaîtront ici." : "Les avances et décomptes facturés au client apparaîtront ici."} /> : (
        <div className="scroll-x"><table className="data-table min-w-[720px]"><thead><tr><th>Libellé</th><th>Date / échéance</th><th>Montant</th><th>Encaissé</th><th>Reste dû</th></tr></thead><tbody>
          {rec.map((r) => {
            const reste = r.montant - r.encaisse;
            const retard = reste > 0 && r.echeance && r.echeance < new Date().toISOString().slice(0, 10);
            return <tr key={r.id}><td><p className="font-semibold">{r.libelle}</p>{r.quantiteKg ? <p className="text-xs text-muted-foreground">{kg(r.quantiteKg)} · {Math.round(r.montant / r.quantiteKg)} F/kg</p> : null}</td><td className="text-sm">{dateFr(r.date)}{r.echeance && <p className={`text-xs ${retard ? "font-semibold text-destructive" : "text-muted-foreground"}`}>échéance {dateFr(r.echeance)}{retard ? " · en retard" : ""}</p>}</td><td className="tabular">{fcfa(r.montant)}</td><td className="tabular">{fcfa(r.encaisse)}</td><td><p className={`tabular font-semibold ${reste > 0 ? "text-destructive" : "text-success"}`}>{fcfa(reste)}</p>{reste > 0 && ok && <button className="btn btn-outline btn-sm mt-2" onClick={() => setEnc(r.id)}>Encaisser</button>}</td></tr>;
          })}
        </tbody></table></div>
      )}
      <Dialog ouvert={nouv} fermer={() => setNouv(false)} icone={Receipt} titre={agri ? "Enregistrer une vente" : "Émettre un décompte"} pied={<><button className="btn btn-outline" onClick={() => setNouv(false)}>Annuler</button><button className="btn btn-primary" disabled={!f.libelle || num(f.montant) <= 0} onClick={() => { const manque = champsManquants(d, "recette", extraRec); if (manque.length) { toast(`À renseigner : ${manque.join(", ")}.`); return; } ajouterRecette({ projetId: p.id, type: agri ? "vente" : "decompte", libelle: f.libelle, montant: num(f.montant), encaisse: 0, quantiteKg: agri ? num(f.kg) || undefined : undefined, date: f.date, echeance: f.echeance || undefined, extra: nettoyer(extraRec) }); setExtraRec({}); setNouv(false); setF({ ...f, libelle: "", montant: "", kg: "" }); toast("Recette enregistrée."); }}>Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Libellé"><input className="input" value={f.libelle} onChange={(e) => setF({ ...f, libelle: e.target.value })} placeholder={agri ? "Vente grossiste – lot 3" : "Décompte n° 2"} /></Field>
          <Field label={`Montant (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
          {agri && <Field label="Quantité vendue (kg)"><input className="input tabular" inputMode="numeric" value={f.kg} onChange={(e) => setF({ ...f, kg: e.target.value })} /></Field>}
          <Field label="Date"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Échéance de paiement"><input type="date" className="input" value={f.echeance} onChange={(e) => setF({ ...f, echeance: e.target.value })} /></Field>
        </div>
        <div className="mt-4"><ChampsSurMesure d={d} fait="recette" valeurs={extraRec} changer={setExtraRec} /></div>
      </Dialog>
      <Dialog ouvert={!!enc} fermer={() => setEnc(null)} icone={HandCoins} titre="Enregistrer un encaissement" pied={<><button className="btn btn-outline" onClick={() => setEnc(null)}>Annuler</button><button className="btn btn-primary" disabled={num(m) <= 0} onClick={() => { if (enc) encaisser(enc, num(m)); setEnc(null); setM(""); toast("Encaissement enregistré."); }}>Enregistrer</button></>}>
        <Field label={`Montant encaissé (${devise()})`}><input autoFocus className="input tabular" inputMode="numeric" value={m} onChange={(e) => setM(e.target.value)} /></Field>
      </Dialog>
    </Panel>
  );
}

