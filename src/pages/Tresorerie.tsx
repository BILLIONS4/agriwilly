import { useKpi } from "@/lib/useKpi";
// Trésorerie du jour : chaque soir, ce qui est entré, ce qui est sorti, ce qui reste en caisse et en banque,
// et ce qui doit sortir dans les sept jours, pour ne jamais être surpris par une rupture de liquidités.
import { useMemo, useState } from "react";
import { Landmark, ArrowDownLeft, ArrowUpRight, Wallet, CalendarClock, MessageCircle, Pencil, AlertTriangle } from "lucide-react";
import { useStore } from "@/lib/store";
import { peut } from "@/lib/perm";
import { aujourdhui, dateFr, fcfa, devise } from "@/lib/calc";
import { mouvementsArgent, soldeAu, aPayer7j, aEncaisser, ajouterJours, planTresorerie, CATEGORIES_FLUX, type CategorieFlux } from "@/lib/terrain";
import { Dialog, Field, Metric, Panel, Vide, useToast } from "@/components/ui";
import { Entete, Onglets } from "@/pages/Achats";
import { TresoCourbe } from "@/components/graphes";

const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const etiquetteJour = (iso: string) => `${JOURS[new Date(iso + "T12:00").getDay()]} ${Number(iso.slice(8, 10))}`;

export function Tresorerie() {
  const { d, moi } = useStore();
  const [onglet, setOnglet] = useState<"jour" | "plan">("jour");
  if (!d || !moi) return null;
  if (!peut.tresorerie(moi.role)) return <Vide titre="Accès réservé" texte="La trésorerie est réservée à l'exploitant, au contrôle de gestion, au comptable et à l'audit." />;
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Pilotage · trésorerie" titre={onglet === "jour" ? "Trésorerie du jour" : "Plan de trésorerie"} texte={onglet === "jour" ? "Chaque soir : ce qui est entré, ce qui est sorti, ce qui reste en caisse et en banque, et ce qui doit sortir dans les sept prochains jours. L'argent sorti compte dès qu'il est payé, même si la dépense attend encore sa validation." : "Les six prochains mois, à partir du solde réel d'aujourd'hui : ventes à encaisser, livraisons en cours, récoltes attendues, paies, fournisseurs et budget restant des campagnes. Le mois le plus bas indique le besoin de financement."} />
      <Onglets liste={[["jour", "Point du soir"], ["plan", "Plan sur 6 mois"]]} val={onglet} set={setOnglet} />
      {onglet === "jour" ? <PointDuSoir /> : <PlanSixMois />}
    </div>
  );
}

function PlanSixMois() {
  const H = useKpi();
  const { d } = useStore();
  const auj = aujourdhui();
  const plan = useMemo(() => (d ? planTresorerie(d, auj, 6) : null), [d, auj]);
  if (!d || !plan) return null;
  const totEnc = plan.enc.reduce((s, l) => s + l.valeurs.reduce((t, v) => t + v, 0), 0), totDec = plan.dec.reduce((s, l) => s + l.valeurs.reduce((t, v) => t + v, 0), 0);
  const ml = (m: string) => `${["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
  const col = (i: number, l: { valeurs: number[] }[]) => l.reduce((s, x) => s + x.valeurs[i], 0);
  if (plan.debut === null) return <Panel><Vide titre="Solde de départ manquant" texte="Le plan part du solde réel de la caisse et de la banque : saisissez-le d'abord dans l'onglet « Point du soir »." /></Panel>;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric href={H("caisse")} label="En caisse et en banque aujourd'hui" icone={Wallet} valeur={fcfa(plan.debut)} sous="Point de départ du plan"
          detail={() => ({ texte: "Mois par mois : ce qui entre, ce qui sort, et le solde en fin de mois.", colonnes: ["Mois", "Entrées prévues", "Sorties prévues", "Solde en fin de mois"], lignes: plan.mois.map((m, i) => [ml(m), fcfa(col(i, plan.enc)), fcfa(col(i, plan.dec)), <b className={plan.soldes[i] < 0 ? "text-destructive" : ""}>{fcfa(plan.soldes[i])}</b>]), total: `Départ : ${fcfa(plan.debut ?? 0)}` })} />
        <Metric href={H("caisse")} label="À encaisser sur 6 mois" icone={ArrowDownLeft} ton="success" ligne="line-1" valeur={fcfa(totEnc)} sous="Ventes, livraisons, récoltes attendues"
          detail={() => ({ colonnes: ["Origine", ...plan.mois.map(ml), "Total"], vide: "Rien à encaisser.", lignes: ((l: { libelle: string; valeurs: number[] }[]) => l.filter((x) => x.valeurs.some((v) => v)).map((x) => [x.libelle, ...x.valeurs.map((v) => (v ? fcfa(v) : "—")), <b>{fcfa(x.valeurs.reduce((t, v) => t + v, 0))}</b>]))(plan.enc), total: `Total ${fcfa(totEnc)}` })} />
        <Metric href={H("caisse")} label="À payer sur 6 mois" icone={ArrowUpRight} ton="accent" ligne="line-2" valeur={fcfa(totDec)} sous="Paies, fournisseurs, campagnes, frais"
          detail={() => ({ colonnes: ["Nature", ...plan.mois.map(ml), "Total"], vide: "Rien à payer.", lignes: ((l: { libelle: string; valeurs: number[] }[]) => l.filter((x) => x.valeurs.some((v) => v)).map((x) => [x.libelle, ...x.valeurs.map((v) => (v ? fcfa(v) : "—")), <b>{fcfa(x.valeurs.reduce((t, v) => t + v, 0))}</b>]))(plan.dec), total: `Total ${fcfa(totDec)}` })} />
        <Metric href={H("caisse")} label="Point le plus bas" icone={CalendarClock} ton="chart-4" ligne="line-3" valeur={<span className={plan.pointBas.solde < 0 ? "text-destructive" : ""}>{fcfa(plan.pointBas.solde)}</span>} sous={plan.besoin > 0 ? <span className="font-semibold text-destructive">Fin {ml(plan.pointBas.mois)} : besoin de financement de {fcfa(plan.besoin)}</span> : `Fin ${ml(plan.pointBas.mois)} : pas de besoin de financement`}
          detail={() => ({ texte: plan.besoin > 0 ? `Il manquera ${fcfa(plan.besoin)} en ${ml(plan.pointBas.mois)} : à financer ou à décaler.` : "Le solde reste positif sur les 6 mois.", colonnes: ["Mois", "Solde en fin de mois"], lignes: plan.mois.map((m, i) => [m === plan.pointBas.mois ? <b>{ml(m)} · point le plus bas</b> : ml(m), <span className={plan.soldes[i] < 0 ? "text-destructive font-semibold" : ""}>{fcfa(plan.soldes[i])}</span>]) })} />
      </div>
      <Panel titre="Solde prévu en fin de mois"><div className="p-5"><TresoCourbe lignes={plan.mois.map((m, i) => ({ mois: m, cumul: plan.soldes[i] }))} libelle={ml} /></div></Panel>
      <Panel titre="Plan de trésorerie mois par mois">
        <div className="scroll-x"><table className="data-table min-w-[980px]"><thead><tr><th>Flux</th>{plan.mois.map((m) => <th key={m} className="text-right">{ml(m)}</th>)}</tr></thead><tbody>
          <tr><td className="font-semibold">Solde de début</td>{plan.mois.map((m, i) => <td key={m} className="num">{fcfa(i ? plan.soldes[i - 1] : plan.debut!)}</td>)}</tr>
          {plan.enc.map((l) => <tr key={l.cle}><td className="cellule-nom text-sm">+ {l.libelle}</td>{l.valeurs.map((v, i) => <td key={i} className="num text-success">{v ? fcfa(v) : "—"}</td>)}</tr>)}
          {plan.dec.map((l) => <tr key={l.cle}><td className="cellule-nom text-sm">− {l.libelle}</td>{l.valeurs.map((v, i) => <td key={i} className="num">{v ? fcfa(v) : "—"}</td>)}</tr>)}
          <tr><td className="font-semibold">Solde du mois</td>{plan.mois.map((m, i) => { const v = col(i, plan.enc) - col(i, plan.dec); return <td key={m} className={`num font-semibold ${v < 0 ? "text-destructive" : ""}`}>{fcfa(v)}</td>; })}</tr>
          <tr><td className="font-bold">Solde de fin de mois</td>{plan.soldes.map((v, i) => <td key={i} className={`num font-bold ${v < 0 ? "text-destructive" : ""}`}>{fcfa(v)}</td>)}</tr>
        </tbody></table></div>
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Hypothèses : les ventes sont encaissées à leur échéance ; les livraisons en cours au délai de paiement du client ; la récolte en stock est vendue dans le mois ; les récoltes attendues sont vendues au prix prévu 15 jours après la fin de chaque campagne. Le budget restant des campagnes est dépensé régulièrement jusqu'à leur fin. Les amortissements, qui ne sortent pas de la caisse, sont exclus.</p>
      </Panel>
    </>
  );
}

function PointDuSoir() {
  const H = useKpi();
  const { d, moi, majEntreprise, lectureSeule } = useStore();
  const toast = useToast();
  const [date, setDate] = useState(aujourdhui());
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ montant: "", date: "" });
  const [err, setErr] = useState("");
  const mvts = useMemo(() => (d ? mouvementsArgent(d) : []), [d]);
  if (!d || !moi) return null;
  const ini = d.entreprise.tresorerieInitiale;
  const modifiable = peut.soldeTresorerie(moi.role) && !lectureSeule;
  const duJour = mvts.filter((m) => m.date === date);
  const entrees = duJour.filter((m) => m.sens === "entree"), sorties = duJour.filter((m) => m.sens === "sortie");
  const dernier = mvts.filter((m) => m.date < date).map((m) => m.date).sort().pop();
  const totE = entrees.reduce((s, m) => s + m.montant, 0), totS = sorties.reduce((s, m) => s + m.montant, 0);
  const solde = soldeAu(d, date);
  const ap = aPayer7j(d, date);
  const reste = solde === null ? null : solde - ap.total;
  const creances = aEncaisser(d);
  const parCat = (Object.keys(CATEGORIES_FLUX) as CategorieFlux[]).map((k) => ({ k, l: sorties.filter((m) => m.categorie === k) })).filter((x) => x.l.length);
  const soirs = Array.from({ length: 14 }, (_, i) => ajouterJours(date, i - 13)).filter((x) => !ini || x >= ini.date);
  const courbe = soirs.map((j) => ({ mois: j, cumul: soldeAu(d, j) ?? 0 }));
  const ouvrir = () => { setErr(""); setF({ montant: ini ? String(ini.montant) : "", date: ini?.date ?? ajouterJours(aujourdhui(), -1) }); setEdit(true); };
  const enregistrer = () => {
    const montant = Number(f.montant.replace(/[^\d-]/g, ""));
    if (!f.date || Number.isNaN(montant) || f.montant.trim() === "") return setErr("Indiquez la date et le montant compté en caisse et en banque ce soir-là.");
    majEntreprise({ tresorerieInitiale: { montant, date: f.date, par: moi.id, le: new Date().toISOString() } });
    toast("Solde de départ enregistré."); setEdit(false);
  };
  const message = [
    `Point du soir – ${d.entreprise.nom} – ${dateFr(date)}`,
    `Entrées : ${fcfa(totE)}`,
    `Sorties : ${fcfa(totS)}${parCat.length ? " (" + parCat.map((x) => `${CATEGORIES_FLUX[x.k].toLowerCase()} ${fcfa(x.l.reduce((s, m) => s + m.montant, 0))}`).join(", ") + ")" : ""}`,
    solde !== null ? `En caisse et en banque ce soir : ${fcfa(solde)}` : "",
    `À payer sous 7 jours : ${fcfa(ap.total)}${reste !== null ? ` → il restera ${fcfa(reste)}` : ""}`,
    reste !== null && reste < 0 ? "ATTENTION : rupture de trésorerie à prévoir." : "",
  ].filter(Boolean).join("\n");
  return (
    <>
      <div className="filtres"><Field label="Soir du"><input type="date" className="select-field" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value || aujourdhui())} /></Field>
        {duJour.length === 0 && dernier && <button className="btn btn-ghost mb-0.5" onClick={() => setDate(dernier)}>Aucun mouvement ce jour · voir le {dateFr(dernier)}</button>}
        <a className="btn btn-primary mb-0.5" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(message)}`}><MessageCircle />Envoyer le point du soir</a>
        {modifiable && <button className="btn btn-outline mb-0.5" onClick={ouvrir}><Pencil />Solde de départ</button>}</div>
      {!ini && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[color-mix(in_oklch,var(--warning)_45%,var(--border))] bg-[color-mix(in_oklch,var(--warning)_9%,var(--card))] px-4 py-3 text-sm leading-6">
          <AlertTriangle size={18} className="shrink-0 text-[oklch(0.5_0.12_65)]" />
          <p className="min-w-0 flex-1"><b>Solde de départ manquant.</b> Comptez une fois la caisse et relevez le solde bancaire : l'application suivra ensuite le solde réel, soir après soir.</p>
          {modifiable && <button className="btn btn-primary btn-sm" onClick={ouvrir}>Saisir le solde de départ</button>}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric href={H("caisse")} label="Entré ce jour" icone={ArrowDownLeft} ton="success" ligne="line-1" valeur={fcfa(totE)} sous={`${entrees.length} encaissement${entrees.length > 1 ? "s" : ""}`}
          detail={() => ({ texte: `Encaissements du ${dateFr(date)}.`, colonnes: ["Mouvement", "Catégorie", "État", "Montant"], vide: "Aucun encaissement ce jour.", lignes: ((l: typeof duJour) => l.map((m) => [m.libelle, CATEGORIES_FLUX[m.categorie], m.aValider ? <span className="tag tag-attente">À valider</span> : "Validé", <b>{fcfa(m.montant)}</b>]))(entrees), total: `Total ${fcfa(totE)}` })} />
        <Metric href={H("caisse")} label="Sorti ce jour" icone={ArrowUpRight} valeur={fcfa(totS)} sous={`${sorties.length} paiement${sorties.length > 1 ? "s" : ""}, avances comprises`}
          detail={() => ({ texte: `Paiements du ${dateFr(date)}, avances comprises.`, colonnes: ["Mouvement", "Catégorie", "État", "Montant"], vide: "Aucun paiement ce jour.", lignes: ((l: typeof duJour) => l.map((m) => [m.libelle, CATEGORIES_FLUX[m.categorie], m.aValider ? <span className="tag tag-attente">À valider</span> : "Validé", <b>{fcfa(m.montant)}</b>]))(sorties), total: `Total ${fcfa(totS)}` })} />
        <Metric href={H("caisse")} label="En caisse et en banque ce soir" icone={Wallet} ton="accent" ligne="line-2" valeur={solde === null ? "—" : <span className={solde < 0 ? "text-destructive" : ""}>{fcfa(solde)}</span>} sous={ini ? `Depuis le solde du ${dateFr(ini.date)} : ${fcfa(ini.montant)}` : "Saisissez le solde de départ"}
          detail={() => ({ texte: "Solde des 14 derniers soirs.", colonnes: ["Soir", "Solde"], vide: "Saisissez le solde de départ pour suivre le solde réel.", lignes: ini ? [...courbe].reverse().map((x) => [dateFr(x.mois), <span className={x.cumul < 0 ? "text-destructive font-semibold" : ""}>{fcfa(x.cumul)}</span>]) : [] })} />
        <Metric href={H("caisse")} label="À payer sous 7 jours" icone={CalendarClock} ton="chart-4" ligne="line-3" valeur={fcfa(ap.total)} sous={reste === null ? `Paie ${fcfa(ap.paie)} · fournisseurs ${fcfa(ap.fournisseurs)}` : <span className={reste < 0 ? "font-semibold text-destructive" : ""}>{reste < 0 ? `Manque ${fcfa(-reste)} : rupture à prévoir` : `Il restera ${fcfa(reste)}`}</span>}
          detail={() => ({ colonnes: ["Nature", "Montant"], lignes: [["Paie des ouvriers (avances déduites)", fcfa(ap.paie)], ["Prestataires (travaux validés non payés)", fcfa(ap.prestataires)], ["Fournisseurs (factures échues sous 7 jours)", fcfa(ap.fournisseurs)], ["Dépenses validées non réglées", fcfa(ap.depenses)]], total: reste === null ? `Total ${fcfa(ap.total)}` : `Total ${fcfa(ap.total)} · il restera ${fcfa(reste)}` })} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel titre={`Entrées du ${dateFr(date)}`}>
          {entrees.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucune vente ni avance client encaissée ce jour.</p> : entrees.map((m, i) => (
            <div key={i} className="alert-row items-center"><ArrowDownLeft size={16} className="shrink-0 text-success" /><p className="min-w-0 flex-1 text-sm font-semibold leading-snug">{m.libelle}</p><span className="shrink-0 font-semibold tabular text-success">+{fcfa(m.montant)}</span></div>
          ))}
        </Panel>
        <Panel titre={`Sorties du ${dateFr(date)}`}>
          {sorties.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucun paiement ce jour.</p> : parCat.map(({ k, l }) => (
            <div key={k} className="border-b last:border-b-0">
              <p className="flex items-baseline justify-between gap-3 px-5 pt-3 text-xs font-bold uppercase tracking-wide text-muted-foreground"><span>{CATEGORIES_FLUX[k]}</span><span className="tabular">{fcfa(l.reduce((s, m) => s + m.montant, 0))}</span></p>
              {l.map((m, i) => <div key={i} className="flex items-baseline gap-3 px-5 py-2 text-sm"><p className="min-w-0 flex-1 leading-snug">{m.libelle}{m.aValider && <span className="tag tag-attente ml-2">à valider</span>}</p><span className="shrink-0 tabular">−{fcfa(m.montant)}</span></div>)}
            </div>
          ))}
        </Panel>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel titre="Solde en caisse et en banque, soir après soir">
          {ini ? <div className="p-5"><TresoCourbe lignes={courbe} libelle={etiquetteJour} /></div> : <p className="p-5 text-sm text-muted-foreground">La courbe apparaîtra dès que le solde de départ sera saisi.</p>}
        </Panel>
        <Panel titre="Les sept prochains jours">
          <table className="data-table"><tbody>
            <tr><td>Paie validée à verser (avances déduites)</td><td className="num font-semibold">{fcfa(ap.paie)}</td></tr>
            <tr><td>Prestataires : travail validé non payé</td><td className="num">{fcfa(ap.prestataires)}</td></tr>
            <tr><td>Factures fournisseurs échues sous 7 jours</td><td className="num">{fcfa(ap.fournisseurs)}</td></tr>
            <tr><td>Autres dépenses validées non réglées</td><td className="num">{fcfa(ap.depenses)}</td></tr>
            <tr><td className="font-semibold">Total à payer</td><td className="num font-bold">{fcfa(ap.total)}</td></tr>
            <tr><td>Ventes à encaisser (créances clients)</td><td className="num text-success">{fcfa(creances)}</td></tr>
          </tbody></table>
          <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Par prudence, le reste annoncé ne compte pas les créances : une vente n'est sûre qu'une fois encaissée.</p>
        </Panel>
      </div>
      <Dialog ouvert={edit} fermer={() => setEdit(false)} icone={Landmark} titre="Solde de départ" sousTitre="Argent compté en caisse plus solde du compte bancaire et du compte mobile money, au soir d'une date donnée. La modification est inscrite au journal d'audit."
        pied={<><button className="btn btn-outline" onClick={() => setEdit(false)}>Annuler</button><button className="btn btn-primary" onClick={enregistrer}>Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Au soir du"><input type="date" className="input" value={f.date} max={aujourdhui()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={`Montant total (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </>
  );
}
