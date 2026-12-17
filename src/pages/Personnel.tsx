// Main-d'œuvre : avances aux ouvriers (tracées puis retenues sur la paie) et protocole d'urgence
// en cas d'accident du travail (suspension du pointage, informations pour la CNPS, remplacement rapide).
import { useState } from "react";
import { HandCoins, Plus, Camera, MessageCircle, HeartPulse, Siren, FileText, Printer, UserPlus, Check, Stethoscope, CalendarCheck, ShieldCheck, AlertTriangle, Ambulance } from "lucide-react";
import { uid } from "@/lib/store";
import { peut } from "@/lib/perm";
import { aujourdhui, dateFr, fcfa, devise } from "@/lib/calc";
import { compresserPhoto } from "@/lib/photo";
import { centre } from "@/lib/foncier";
import { deduitDe, resteAvance, avancesARetenir, duBrut, CAUSES, EVACUATIONS, limiteCnps, heuresAvant, ecartJours } from "@/lib/terrain";
import { Dialog, Field, Metric, Panel, Tel, Vide, useToast } from "@/components/ui";
import { Photo } from "@/components/listes";
import { SelectParcelle, CATEGORIES, categorie, lienWhatsApp, type useAgri } from "@/pages/Agri";
import type { Accident, Avance, CauseAccident, Paiement, Pointage } from "@/lib/types";

type G = ReturnType<typeof useAgri>;
const nb = (n: number) => n.toLocaleString("fr-FR");
const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", ".")) || 0;
const MODES_AV: [Paiement, string][] = [["especes", "Espèces"], ["mobile_money", "Mobile money (OM / MoMo)"]];
const Titre = ({ n, children }: { n: number; children: string }) => <p className="eyebrow mb-3 mt-6 flex items-center gap-2 first:mt-0"><span className="grid h-5 w-5 place-items-center rounded-full bg-primary text-[10px] text-white">{n}</span>{children}</p>;

// ═══════════════════════ AVANCES ═══════════════════════
export function Avances({ g }: { g: G }) {
  const { d, moi, a, lectureSeule, modifierAgri } = g;
  const toast = useToast();
  const init = { ouvrier: "", montant: "", mode: "especes" as Paiement, reference: "", motif: "", date: aujourdhui(), preuve: "" };
  const [ouvert, setOuvert] = useState(false);
  const [f, setF] = useState(init);
  const [filtre, setFiltre] = useState("");
  const [err, setErr] = useState("");
  const [recuAv, setRecuAv] = useState<{ ouvrierId: string; montant: number; date: string; motif: string; mode: Paiement; total: number } | null>(null);
  if (!d || !moi) return null;
  const avances = (a.avances ?? []).filter((x) => !filtre || x.ouvrierId === filtre).sort((x, y) => (x.date < y.date ? 1 : -1));
  const toutes = a.avances ?? [];
  const nomO = (id: string) => a.ouvriers.find((o) => o.id === id)?.nom ?? "—";
  const nomU = (id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const mois = aujourdhui().slice(0, 7);
  const aRetenir = toutes.reduce((s, x) => s + resteAvance(x), 0);
  const verser = peut.verserAvance(moi.role) && !lectureSeule;
  const du = f.ouvrier ? duBrut(d, f.ouvrier) : 0, deja = f.ouvrier ? avancesARetenir(d, f.ouvrier) : 0;
  const depasse = f.ouvrier && num(f.montant) > 0 ? deja + num(f.montant) - du : 0;
  const recu = (x: Avance) => `Bonjour ${nomO(x.ouvrierId).split(" ")[0]}, ${d.entreprise.nom} : tu as reçu une avance de ${fcfa(x.montant)} le ${dateFr(x.date)} (${x.motif}). Elle sera retenue sur ta prochaine paie. Total de tes avances à retenir : ${fcfa(avancesARetenir(d, x.ouvrierId))}.`;
  const choisirPreuve = async (e: React.ChangeEvent<HTMLInputElement>) => { const fi = e.target.files?.[0]; if (fi) try { setF({ ...f, preuve: await compresserPhoto(fi) }); } catch { toast("Photo illisible."); } };
  const ok = () => {
    const montant = num(f.montant);
    if (!f.ouvrier || montant <= 0) return setErr("Choisissez l'ouvrier et le montant versé.");
    if (f.motif.trim().length < 3) return setErr("Le motif de l'avance est obligatoire : c'est ce qui évite les conflits au moment de la paie.");
    if (f.mode === "mobile_money" && !f.reference.trim()) return setErr("Indiquez la référence de la transaction mobile money.");
    if (f.mode === "especes" && !f.preuve) return setErr("En espèces, la photo du reçu signé (ou de l'empreinte) par l'ouvrier est obligatoire.");
    const x: Avance = { id: uid("av"), ouvrierId: f.ouvrier, date: f.date, montant, mode: f.mode, motif: f.motif.trim(), par: moi.id, le: new Date().toISOString(), preuve: f.preuve || undefined, reference: f.reference.trim() || undefined, deductions: [] };
    modifierAgri("Avance versée", nomO(f.ouvrier), `${fcfa(montant)} · ${f.mode === "especes" ? "espèces" : "mobile money " + f.reference.trim()} · ${f.motif.trim()}${depasse > 0 ? ` · dépasse le travail validé de ${fcfa(depasse)}` : ""}`, (y, ag) => ({ ...y, agri: { ...ag, avances: [...(ag.avances ?? []), x] } }));
    toast("Avance enregistrée : elle sera retenue sur la prochaine paie."); setF(init); setErr(""); setOuvert(false);
  };
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Avances à retenir" icone={HandCoins} ton="accent" ligne="line-2" valeur={fcfa(aRetenir)} sous={`${nb(new Set(toutes.filter((x) => resteAvance(x) > 0).map((x) => x.ouvrierId)).size)} ouvriers concernés`}
          detail={() => ({ texte: "Avances pas encore entièrement retenues sur la paie.", colonnes: ["Ouvrier", "Téléphone", "Date", "Montant", "Mode", "Motif", "Déjà retenu", "Reste à retenir", "Versée par"], vide: "Aucune avance à retenir.", lignes: toutes.filter((x) => resteAvance(x) > 0).map((x) => [nomO(x.ouvrierId), <Tel n={a.ouvriers.find((o) => o.id === x.ouvrierId)?.telephone} />, dateFr(x.date), fcfa(x.montant), x.mode === "especes" ? "Espèces" : `Mobile money${x.reference ? ` · ${x.reference}` : ""}`, x.motif, fcfa(deduitDe(x)), fcfa(resteAvance(x)), nomU(x.par)]), total: `Total à retenir ${fcfa(aRetenir)}` })} />
        <Metric label="Versées ce mois" icone={HandCoins} valeur={fcfa(toutes.filter((x) => x.date.startsWith(mois)).reduce((s, x) => s + x.montant, 0))} sous={`${nb(toutes.filter((x) => x.date.startsWith(mois)).length)} avances`}
          detail={() => ({ texte: "Avances versées depuis le début du mois.", colonnes: ["Ouvrier", "Téléphone", "Date", "Montant", "Mode", "Motif", "Déjà retenu", "Reste à retenir", "Versée par"], vide: "Aucune avance ce mois-ci.", lignes: toutes.filter((x) => x.date.startsWith(mois)).map((x) => [nomO(x.ouvrierId), <Tel n={a.ouvriers.find((o) => o.id === x.ouvrierId)?.telephone} />, dateFr(x.date), fcfa(x.montant), x.mode === "especes" ? "Espèces" : `Mobile money${x.reference ? ` · ${x.reference}` : ""}`, x.motif, fcfa(deduitDe(x)), fcfa(resteAvance(x)), nomU(x.par)]) })} />
        <Metric label="Déjà retenues sur la paie" icone={Check} ton="success" ligne="line-1" valeur={fcfa(toutes.reduce((s, x) => s + deduitDe(x), 0))} sous="Depuis le début du suivi"
          detail={() => ({ texte: "Retenues effectuées sur la paie, avance par avance.", colonnes: ["Ouvrier", "Téléphone", "Avance du", "Montant de l'avance", "Retenu le", "Montant retenu", "Par"], vide: "Aucune retenue pour l'instant.", lignes: toutes.flatMap((x) => x.deductions.map((dd) => ({ x, dd }))).sort((p1, p2) => (p1.dd.le < p2.dd.le ? 1 : -1)).map(({ x, dd }) => [nomO(x.ouvrierId), <Tel n={a.ouvriers.find((o) => o.id === x.ouvrierId)?.telephone} />, dateFr(x.date), fcfa(x.montant), dateFr(dd.le.slice(0, 10)), fcfa(dd.montant), nomU(dd.par)]) })} />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="filtres"><Field label="Ouvrier"><select className="select-field" value={filtre} onChange={(e) => setFiltre(e.target.value)}><option value="">Tous</option>{a.ouvriers.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</select></Field></div>
        {verser && <button className="btn btn-primary" onClick={() => { setF(init); setErr(""); setOuvert(true); }}><Plus />Verser une avance</button>}
      </div>
      <Panel titre={`Avances · ${nb(avances.length)}`}>
        {avances.length === 0 ? <Vide titre="Aucune avance" texte="Chaque avance versée à un ouvrier est inscrite ici avec sa preuve, puis retenue automatiquement sur sa paie." /> : (
          <div className="scroll-x"><table className="data-table min-w-[880px]"><thead><tr><th>Date</th><th>Ouvrier</th><th>Motif</th><th className="text-right">Montant</th><th>Versée par</th><th>Retenue</th><th className="text-right">Preuve</th></tr></thead><tbody>
            {avances.map((x) => (
              <tr key={x.id}>
                <td className="whitespace-nowrap text-sm tabular">{dateFr(x.date)}</td>
                <td className="font-semibold">{nomO(x.ouvrierId)}</td>
                <td className="cellule-nom text-sm">{x.motif}</td>
                <td className="num font-semibold">{fcfa(x.montant)}</td>
                <td className="text-sm">{nomU(x.par)}<p className="text-xs text-muted-foreground">{x.mode === "especes" ? "Espèces" : `Mobile money · ${x.reference ?? ""}`}</p></td>
                <td>{resteAvance(x) === 0 ? <span className="tag tag-ok">Retenue en totalité</span> : <span className="tag tag-attente">Reste {fcfa(resteAvance(x))}</span>}{x.deductions.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{x.deductions.map((y) => `${fcfa(y.montant)} le ${dateFr(y.le.slice(0, 10))}`).join(" ; ")}</p>}</td>
                <td><div className="flex items-center justify-end gap-2">{x.preuve && <Photo src={x.preuve} />}{aTelephone(a.ouvriers.find((o) => o.id === x.ouvrierId)?.telephone) ? <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href={lienWhatsApp(a.ouvriers.find((o) => o.id === x.ouvrierId)!.telephone, recu(x))} title={recu(x)}><MessageCircle />Reçu</a> : <button className="btn btn-ghost btn-sm" onClick={() => setRecuAv({ ouvrierId: x.ouvrierId, montant: x.montant, date: x.date, motif: x.motif, mode: x.mode, total: avancesARetenir(d, x.ouvrierId) })}><Printer />Reçu</button>}</div></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Une avance ne peut être ni modifiée ni supprimée : elle est inscrite au journal d'audit et retenue automatiquement, de la plus ancienne à la plus récente, lors du paiement de l'ouvrier. Son reçu WhatsApp lui rappelle ce qu'il a déjà touché.</p>
      </Panel>
      <Dialog ouvert={ouvert} fermer={() => setOuvert(false)} icone={HandCoins} titre="Verser une avance" sousTitre="L'avance sort de la caisse aujourd'hui et sera retenue sur la prochaine paie de l'ouvrier."
        pied={<><button className="btn btn-outline" onClick={() => setOuvert(false)}>Annuler</button><button className="btn btn-primary" onClick={ok}><Check />Enregistrer l'avance</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ouvrier"><select className="input" value={f.ouvrier} onChange={(e) => setF({ ...f, ouvrier: e.target.value })}><option value="">Choisir</option>{a.ouvriers.filter((o) => o.actif).map((o) => <option key={o.id} value={o.id}>{o.nom} · {CATEGORIES[categorie(o)].toLowerCase()}</option>)}</select></Field>
          <Field label="Date"><input type="date" className="input" value={f.date} max={aujourdhui()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={`Montant (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
          <Field label="Versée en"><select className="input" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as Paiement })}>{MODES_AV.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <div className="sm:col-span-2"><Field label="Motif"><input className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder="Ex. : frais de santé, scolarité, transport" /></Field></div>
          {f.mode === "mobile_money" && <div className="sm:col-span-2"><Field label="Référence de la transaction"><input className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="Ex. : MP261204.1532.A12345" /></Field></div>}
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3 sm:col-span-2">{f.preuve ? <img src={f.preuve} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{f.preuve ? "Reçu signé ajouté" : `Photo du reçu signé par l'ouvrier${f.mode === "especes" ? " (obligatoire)" : " (facultatif)"}`}<span className="block text-xs font-normal text-muted-foreground">Signature ou empreinte du pouce : l'ouvrier n'a pas besoin de téléphone.</span></span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choisirPreuve} /></label>
          {f.ouvrier && num(f.montant) > 0 && <button type="button" className="btn btn-ghost btn-sm justify-self-start sm:col-span-2" onClick={() => setRecuAv({ ouvrierId: f.ouvrier, montant: num(f.montant), date: f.date, motif: f.motif || "………………", mode: f.mode, total: deja + num(f.montant) })}><Printer />Imprimer le reçu à faire signer</button>}
        </div>
        {f.ouvrier && <div className="mt-4 rounded-md bg-muted px-3 py-2.5 text-xs leading-5">
          <p>Travail validé non payé : <b className="tabular">{fcfa(du)}</b> · avances déjà à retenir : <b className="tabular">{fcfa(deja)}</b></p>
          {depasse > 0 && <p className="mt-1 font-semibold text-destructive">Cette avance dépasse de {fcfa(depasse)} le travail déjà fait : le reste sera retenu sur les paies suivantes. Elle est signalée au journal d'audit.</p>}
        </div>}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      {recuAv && <RecuASigner ouvert fermer={() => setRecuAv(null)} titre={`Reçu d'avance sur paie · ${nomO(recuAv.ouvrierId)}`} entreprise={d.entreprise.nom} lignes={[
        ["Date", dateFr(recuAv.date)], ["Montant reçu", fcfa(recuAv.montant)], ["Versé en", recuAv.mode === "especes" ? "espèces" : "mobile money"], ["Motif", recuAv.motif],
        ["Total des avances à retenir sur la prochaine paie", fcfa(recuAv.total)],
      ]} mention="L'ouvrier reconnaît avoir reçu cette somme à titre d'avance. Elle sera retenue sur sa prochaine paie." />}
    </>
  );
}

// ═══════════════════════ ACCIDENTS DU TRAVAIL ═══════════════════════
const vide = (chefId: string) => ({
  date: aujourdhui(), heure: "", parc: "", ouvrier: "", fonction: "", chefId, numeroCnps: "",
  cause: "outil" as CauseAccident, causeDetail: "", circonstances: "", blessures: "", gravite: "legere" as Accident["gravite"],
  secours: true, secoursDetail: "", evacuation: EVACUATIONS[1], centreSante: "",
  prevNom: "", prevTel: "+237 ", prevLien: "", prevenu: false, temoins: [""], heuresAvant: "", photo: "",
});

/** Déclaration d'un accident : formulaire complet, exploitable pour la CNPS */
export function DeclarerAccident({ ouvert, fermer, g }: { ouvert: boolean; fermer: () => void; g: G }) {
  const { d, moi, a, parcelles, nomParcelle, modifierAgri } = g;
  const toast = useToast();
  const [f, setF] = useState(vide(moi?.id ?? ""));
  const [err, setErr] = useState("");
  const [fait, setFait] = useState<Accident | null>(null);
  if (!d || !moi) return null;
  const chefs = d.utilisateurs.filter((u) => u.actif && ["chef_terrain", "chef_exploitation", "dg"].includes(u.role));
  const victimes = a.ouvriers.filter((o) => o.actif && !o.suspendu);
  const nomO = (id: string) => a.ouvriers.find((o) => o.id === id)?.nom ?? "—";
  const set = (k: keyof ReturnType<typeof vide>, v: unknown) => setF({ ...f, [k]: v });
  const arrivee = (oid: string) => a.pointages.find((p) => p.ouvrierId === oid && p.date === f.date)?.arrivee ?? "07:00";
  const proposerHeures = (heure: string, oid = f.ouvrier) => (heure && oid ? String(heuresAvant(arrivee(oid), heure)).replace(".", ",") : "");
  const choisirPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => { const fi = e.target.files?.[0]; if (fi) try { set("photo", await compresserPhoto(fi)); } catch { toast("Photo illisible."); } };
  const fermerTout = () => { setFait(null); setF(vide(moi.id)); setErr(""); fermer(); };
  const ok = () => {
    const temoins = f.temoins.map((t) => t.trim()).filter(Boolean);
    if (!f.date || !f.heure || !f.parc || !f.ouvrier) return setErr("Identification : la date, l'heure, la parcelle et la victime sont obligatoires.");
    if (!f.fonction.trim() || !f.chefId) return setErr("Identification : indiquez la fonction de la victime et le chef d'équipe qui encadrait.");
    if (f.cause === "autre" && !f.causeDetail.trim()) return setErr("Précisez la cause de l'accident.");
    if (f.circonstances.trim().length < 10 || f.blessures.trim().length < 3) return setErr("Décrivez les circonstances de l'accident et les blessures constatées.");
    if (f.evacuation !== EVACUATIONS[0] && !f.centreSante.trim()) return setErr("Indiquez l'hôpital ou le centre de santé où la victime est conduite.");
    if (!f.prevNom.trim() || f.prevTel.replace(/\D/g, "").length < 8 || !f.prevLien.trim()) return setErr("Indiquez la personne à prévenir : nom, téléphone et lien avec la victime.");
    if (!temoins.length) return setErr("Au moins un témoin est obligatoire : c'est la base de la déclaration à la CNPS.");
    const [pid, unid] = f.parc.split("|");
    const hAvant = num(f.heuresAvant);
    const x: Accident = {
      id: uid("acc"), date: f.date, heure: f.heure, projetId: pid, uniteId: unid, ouvrierId: f.ouvrier, fonction: f.fonction.trim(), chefId: f.chefId,
      cause: f.cause, causeDetail: f.causeDetail.trim() || undefined, circonstances: f.circonstances.trim(), blessures: f.blessures.trim(), gravite: f.gravite,
      premiersSecours: f.secours, secoursDetail: f.secoursDetail.trim() || undefined, evacuation: f.evacuation, centreSante: f.centreSante.trim() || undefined,
      prevenir: { nom: f.prevNom.trim(), telephone: f.prevTel.trim(), lien: f.prevLien.trim(), prevenu: f.prevenu },
      temoins, heuresAvant: f.heuresAvant ? hAvant : undefined, numeroCnps: f.numeroCnps.trim() || undefined, photo: f.photo || undefined, declarePar: moi.id, declareLe: new Date().toISOString(),
    };
    modifierAgri("Accident du travail déclaré", nomO(f.ouvrier), `${dateFr(f.date)} à ${f.heure} · ${nomParcelle(pid, unid)} · ${CAUSES[f.cause]} · ${f.gravite === "grave" ? "GRAVE" : "légère"} · témoins : ${temoins.join(", ")} · pointage suspendu`, (y, ag) => {
      // Le pointage s'arrête à l'heure de l'accident : les heures du jour sont ramenées aux heures travaillées avant
      let reste = f.heuresAvant ? hAvant : Infinity;
      const pointages = ag.pointages.map((p): Pointage => {
        if (p.ouvrierId !== f.ouvrier || p.date !== f.date || reste === Infinity) return p;
        const h = Math.min(p.heures ?? 0, Math.max(0, reste)); reste -= h;
        const o = ag.ouvriers.find((z) => z.id === p.ouvrierId);
        const heure = o?.mode === "heure" && categorie(o) !== "permanent";
        return { ...p, heures: h, ...(heure ? { quantite: h, montant: Math.round(h * (o?.tarif ?? 0)) } : {}), noteAccident: `Accident à ${f.heure} : heures ramenées à ${nb(h)} h` };
      });
      return { ...y, agri: { ...ag, pointages, accidents: [x, ...(ag.accidents ?? [])], ouvriers: ag.ouvriers.map((o) => (o.id === f.ouvrier ? { ...o, suspendu: { depuis: `${f.date}T${f.heure}`, accidentId: x.id }, numeroCnps: o.numeroCnps ?? (f.numeroCnps.trim() || undefined) } : o)) } };
    });
    setErr(""); setFait(x);
  };
  const alerte = (x: Accident) => `ACCIDENT DU TRAVAIL – ${d.entreprise.nom}\n${nomO(x.ouvrierId)} (${x.fonction}), le ${dateFr(x.date)} à ${x.heure}, ${nomParcelle(x.projetId, x.uniteId)}.\nCause : ${CAUSES[x.cause]}${x.causeDetail ? " – " + x.causeDetail : ""}. Blessure ${x.gravite === "grave" ? "GRAVE" : "légère"} : ${x.blessures}.\n${x.evacuation === EVACUATIONS[0] ? "Soigné(e) sur place." : `Évacué(e) (${x.evacuation.toLowerCase()}) vers ${x.centreSante}.`}\nPOSTE VACANT : envoyer un remplaçant sur la parcelle.\nDéclaration CNPS avant le ${dateFr(limiteCnps(x.date))}.`;
  if (fait) return (
    <Dialog ouvert={ouvert} fermer={fermerTout} icone={ShieldCheck} titre="Accident déclaré" sousTitre={`${nomO(fait.ouvrierId)} · ${dateFr(fait.date)} à ${fait.heure}`} pied={<><a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(alerte(fait))}`}><MessageCircle />Prévenir l'exploitant et l'agronome</a><button className="btn btn-outline" onClick={fermerTout}>Fermer</button></>}>
      <div className="space-y-3 text-sm leading-6">
        <p className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-success" /><span><b>Pointage suspendu :</b> {nomO(fait.ouvrierId)} ne peut plus être pointé jusqu'à sa reprise du travail{fait.heuresAvant !== undefined ? ` ; ses heures du jour sont ramenées à ${nb(fait.heuresAvant)} h` : ""}.</span></p>
        <p className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-success" /><span><b>Alerte envoyée :</b> l'exploitant et l'agronome voient « poste vacant » dans leurs alertes, jusqu'à l'affectation d'un remplaçant.</span></p>
        <p className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-success" /><span><b>Fiche CNPS préparée :</b> la déclaration doit être déposée au plus tard le <b>{dateFr(limiteCnps(fait.date))}</b> (trois jours ouvrables).</span></p>
      </div>
    </Dialog>
  );
  return (
    <Dialog large ouvert={ouvert} fermer={fermerTout} icone={Siren} titre="Déclarer un accident du travail" sousTitre="À remplir sur place par le chef d'équipe. Tous ces éléments sont exigés pour la déclaration à la CNPS et à l'assurance."
      pied={<><button className="btn btn-outline" onClick={fermerTout}>Annuler</button><button className="btn btn-danger" onClick={ok}><Siren />Déclarer l'accident</button></>}>
      <Titre n={1}>Identification de l'incident</Titre>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date"><input type="date" className="input" value={f.date} max={aujourdhui()} onChange={(e) => setF({ ...f, date: e.target.value, heuresAvant: proposerHeures(f.heure) })} /></Field>
        <Field label="Heure"><input type="time" className="input tabular" value={f.heure} onChange={(e) => setF({ ...f, heure: e.target.value, heuresAvant: proposerHeures(e.target.value) })} /></Field>
        <Field label="Parcelle"><SelectParcelle parcelles={parcelles} val={f.parc} set={(v) => set("parc", v)} /></Field>
        <Field label="Victime"><select className="input" value={f.ouvrier} onChange={(e) => { const o = a.ouvriers.find((z) => z.id === e.target.value); setF({ ...f, ouvrier: e.target.value, fonction: f.fonction || (o ? `${CATEGORIES[categorie(o)]} · ${o.travail}` : ""), numeroCnps: o?.numeroCnps ?? f.numeroCnps, heuresAvant: proposerHeures(f.heure, e.target.value) }); }}><option value="">Choisir</option>{victimes.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</select></Field>
        <Field label="Fonction"><input className="input" value={f.fonction} onChange={(e) => set("fonction", e.target.value)} placeholder="Ex. : journalier, sarclage" /></Field>
        <Field label="Chef d'équipe qui encadrait"><select className="input" value={f.chefId} onChange={(e) => set("chefId", e.target.value)}><option value="">Choisir</option>{chefs.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>
        <Field label="N° CNPS de la victime (si immatriculée)"><input className="input tabular" value={f.numeroCnps} onChange={(e) => set("numeroCnps", e.target.value)} /></Field>
        <Field label="Heures travaillées avant l'accident"><input className="input tabular" inputMode="decimal" value={f.heuresAvant} onChange={(e) => set("heuresAvant", e.target.value.replace(/[^\d.,]/g, ""))} placeholder="Calculées depuis l'arrivée" /></Field>
      </div>
      <Titre n={2}>Description et gravité</Titre>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Cause"><select className="input" value={f.cause} onChange={(e) => set("cause", e.target.value as CauseAccident)}>{Object.entries(CAUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {f.cause === "autre" ? <Field label="Préciser la cause"><input className="input" value={f.causeDetail} onChange={(e) => set("causeDetail", e.target.value)} /></Field> : <Field label="Précision (facultatif)"><input className="input" value={f.causeDetail} onChange={(e) => set("causeDetail", e.target.value)} placeholder="Ex. : machette glissée en défrichant" /></Field>}
        <div className="sm:col-span-2"><Field label="Circonstances : ce que faisait la victime, comment c'est arrivé"><textarea className="input" value={f.circonstances} onChange={(e) => set("circonstances", e.target.value)} /></Field></div>
        <div className="sm:col-span-2"><Field label="Blessures constatées"><textarea className="input" value={f.blessures} onChange={(e) => set("blessures", e.target.value)} placeholder="Ex. : plaie profonde à la jambe gauche, saignement important" /></Field></div>
        <div><p className="field mb-2"><span>Gravité</span></p><div className="flex gap-2">{([["legere", "Légère"], ["grave", "Grave"]] as const).map(([k, l]) => <button type="button" key={k} onClick={() => set("gravite", k)} className={`btn btn-sm ${f.gravite === k ? (k === "grave" ? "btn-danger" : "btn-primary") : "btn-outline"}`}>{l}</button>)}</div></div>
        <div><p className="field mb-2"><span>Premiers secours donnés sur place</span></p><div className="flex gap-2">{([[true, "Oui"], [false, "Non"]] as const).map(([k, l]) => <button type="button" key={l} onClick={() => set("secours", k)} className={`btn btn-sm ${f.secours === k ? "btn-primary" : "btn-outline"}`}>{l}</button>)}</div></div>
        {f.secours && <div className="sm:col-span-2"><Field label="Par qui, quels soins"><input className="input" value={f.secoursDetail} onChange={(e) => set("secoursDetail", e.target.value)} placeholder="Ex. : pansement compressif par la cheffe d'équipe, trousse de secours" /></Field></div>}
      </div>
      <Titre n={3}>Mesures d'urgence et transport</Titre>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Moyen d'évacuation"><select className="input" value={f.evacuation} onChange={(e) => set("evacuation", e.target.value)}>{EVACUATIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Hôpital ou centre de santé"><input className="input" value={f.centreSante} onChange={(e) => set("centreSante", e.target.value)} placeholder="Ex. : CMA de Mbankomo" disabled={f.evacuation === EVACUATIONS[0]} /></Field>
        <Field label="Personne à prévenir"><input className="input" value={f.prevNom} onChange={(e) => set("prevNom", e.target.value)} placeholder="Nom et prénom" /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Téléphone"><input className="input tabular" inputMode="tel" value={f.prevTel} onChange={(e) => set("prevTel", e.target.value)} /></Field><Field label="Lien"><input className="input" value={f.prevLien} onChange={(e) => set("prevLien", e.target.value)} placeholder="Ex. : épouse" /></Field></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.prevenu} onChange={(e) => set("prevenu", e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />Cette personne a déjà été prévenue</label>
      </div>
      <Titre n={4}>Témoins</Titre>
      <div className="grid gap-2">
        {f.temoins.map((t, i) => <input key={i} className="input" value={t} onChange={(e) => set("temoins", f.temoins.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Témoin ${i + 1} : nom et prénom`} aria-label={`Témoin ${i + 1}`} />)}
        <button type="button" className="btn btn-ghost btn-sm justify-self-start" onClick={() => set("temoins", [...f.temoins, ""])}><Plus />Ajouter un témoin</button>
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3">{f.photo ? <img src={f.photo} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{f.photo ? "Photo du lieu ajoutée" : "Photo du lieu ou de l'outil en cause (facultatif)"}</span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choisirPhoto} /></label>
      </div>
      <div className="mt-5 flex gap-3 rounded-md bg-[color-mix(in_oklch,var(--destructive)_8%,var(--card))] px-4 py-3 text-xs leading-5 text-destructive">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
        <p>À l'enregistrement : le pointage de la victime est suspendu, une alerte « poste vacant » part chez l'exploitant et l'agronome, et la fiche CNPS est préparée. Délai légal de déclaration : trois jours ouvrables{f.date ? `, soit au plus tard le ${dateFr(limiteCnps(f.date))}` : ""}.</p>
      </div>
      {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
    </Dialog>
  );
}

export function Accidents({ g, declarer }: { g: G; declarer: () => void }) {
  const { d, moi, a, lectureSeule, modifierAgri, nomParcelle } = g;
  const toast = useToast();
  const [fiche, setFiche] = useState<Accident | null>(null);
  const [rempl, setRempl] = useState<Accident | null>(null);
  const [cnps, setCnps] = useState<Accident | null>(null);
  const [reprise, setReprise] = useState<Accident | null>(null);
  const [f, setF] = useState({ ouvrier: "", equipe: true, date: aujourdhui(), reference: "", employeur: "", note: "" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const r = moi.role;
  const liste = [...(a.accidents ?? [])].sort((x, y) => (`${x.date}${x.heure}` < `${y.date}${y.heure}` ? 1 : -1));
  const nomO = (id: string) => a.ouvriers.find((o) => o.id === id)?.nom ?? "—";
  const nomU = (id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const auj = aujourdhui();
  const ouvrir = (x: Accident, set: (v: Accident) => void) => { setErr(""); setF({ ouvrier: "", equipe: true, date: auj, reference: "", employeur: d.entreprise.numeroCnpsEmployeur ?? "", note: "" }); set(x); };
  const imprimer = () => { document.body.classList.add("imprime-rapport"); setTimeout(() => { print(); document.body.classList.remove("imprime-rapport"); }, 50); };
  const enArretN = a.ouvriers.filter((o) => o.suspendu).length;
  const aDeclarer = liste.filter((x) => !x.cnps);
  const vacants = liste.filter((x) => !x.reprise && !x.remplacant);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Accidents déclarés" icone={Siren} valeur={nb(liste.length)} sous={(() => { const n = liste.filter((x) => x.gravite === "grave").length; return n ? `dont ${nb(n)} grave${n > 1 ? "s" : ""}` : "Aucun accident grave"; })()}
          detail={() => ({ texte: "Tous les accidents du travail déclarés.", colonnes: ["Victime", "Téléphone", "Date", "Parcelle", "Cause", "Gravité", "Blessures", "CNPS", "Reprise"], vide: "Aucun accident déclaré.", lignes: liste.map((x) => [nomO(x.ouvrierId), <Tel n={a.ouvriers.find((o) => o.id === x.ouvrierId)?.telephone} />, `${dateFr(x.date)} ${x.heure}`, g.nomParcelle(x.projetId, x.uniteId), CAUSES[x.cause] ?? x.cause, x.gravite === "grave" ? "Grave" : "Légère", x.blessures, x.cnps ? `Déclaré le ${dateFr(x.cnps.le)}` : `À déclarer avant le ${dateFr(limiteCnps(x.date))}`, x.reprise ? dateFr(x.reprise.le) : "En arrêt"]) })} />
        <Metric label="Ouvriers en arrêt" icone={HeartPulse} ton="accent" ligne="line-2" valeur={nb(enArretN)} sous="Pointage suspendu jusqu'à la reprise"
          detail={() => ({ texte: "Personnes dont le pointage est suspendu jusqu'à la reprise.", colonnes: ["Ouvrier", "Téléphone", "Travail", "Accident du", "Blessures"], vide: "Personne en arrêt.", lignes: a.ouvriers.filter((o) => o.suspendu).map((o) => { const x = liste.find((y) => y.ouvrierId === o.id && !y.reprise); return [o.nom, <Tel n={o.telephone} />, o.travail, x ? dateFr(x.date) : "—", x?.blessures ?? "—"]; }) })} />
        <Metric label="Déclarations CNPS à faire" icone={FileText} ton="chart-4" ligne="line-3" valeur={<span className={aDeclarer.some((x) => auj > limiteCnps(x.date)) ? "text-destructive" : ""}>{nb(aDeclarer.length)}</span>} sous={aDeclarer.length ? `La plus urgente avant le ${dateFr(aDeclarer.map((x) => limiteCnps(x.date)).sort()[0])}` : "Toutes déposées"}
          detail={() => ({ texte: "Accidents à déclarer à la CNPS, avec la date limite.", colonnes: ["Victime", "Téléphone", "Date", "Parcelle", "Cause", "Gravité", "Blessures", "CNPS", "Reprise"], vide: "Toutes les déclarations sont faites.", lignes: aDeclarer.map((x) => [nomO(x.ouvrierId), <Tel n={a.ouvriers.find((o) => o.id === x.ouvrierId)?.telephone} />, `${dateFr(x.date)} ${x.heure}`, g.nomParcelle(x.projetId, x.uniteId), CAUSES[x.cause] ?? x.cause, x.gravite === "grave" ? "Grave" : "Légère", x.blessures, x.cnps ? `Déclaré le ${dateFr(x.cnps.le)}` : `À déclarer avant le ${dateFr(limiteCnps(x.date))}`, x.reprise ? dateFr(x.reprise.le) : "En arrêt"]) })} />
        <Metric label="Postes vacants" icone={UserPlus} ton="primary" ligne="line-1" valeur={<span className={vacants.length ? "text-destructive" : ""}>{nb(vacants.length)}</span>} sous={vacants.length ? "Un remplaçant doit être envoyé" : "Tous les postes sont pourvus"}
          detail={() => ({ texte: "Postes laissés vacants par un accident, sans remplaçant envoyé.", colonnes: ["Victime", "Téléphone", "Date", "Parcelle", "Cause", "Gravité", "Blessures", "CNPS", "Reprise"], vide: "Tous les postes sont pourvus.", lignes: vacants.map((x) => [nomO(x.ouvrierId), <Tel n={a.ouvriers.find((o) => o.id === x.ouvrierId)?.telephone} />, `${dateFr(x.date)} ${x.heure}`, g.nomParcelle(x.projetId, x.uniteId), CAUSES[x.cause] ?? x.cause, x.gravite === "grave" ? "Grave" : "Légère", x.blessures, x.cnps ? `Déclaré le ${dateFr(x.cnps.le)}` : `À déclarer avant le ${dateFr(limiteCnps(x.date))}`, x.reprise ? dateFr(x.reprise.le) : "En arrêt"]) })} />
      </div>
      <Panel titre={`Accidents du travail · ${nb(liste.length)}`}>
        {liste.length === 0 ? <Vide titre="Aucun accident" texte="Tant mieux. En cas d'accident, le chef d'équipe le déclare ici depuis son téléphone, sur place." action={peut.declarerAccident(r) && !lectureSeule ? <button className="btn btn-danger" onClick={declarer}><Siren />Déclarer un accident</button> : undefined} /> : liste.map((x) => {
          const lim = limiteCnps(x.date);
          const arret = x.reprise ? ecartJours(x.date, x.reprise.le) : ecartJours(x.date, auj);
          return (
            <div key={x.id} className="alert-row items-start">
              <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md ${x.gravite === "grave" ? "bg-[color-mix(in_srgb,var(--destructive)_12%,white)] text-destructive" : "bg-muted text-foreground"}`}><Ambulance size={18} /></span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold leading-snug">{nomO(x.ouvrierId)} · {dateFr(x.date)} à {x.heure}
                  <span className={`tag ${x.gravite === "grave" ? "tag-rejet" : "tag-attente"}`}>{x.gravite === "grave" ? "Grave" : "Légère"}</span>
                  {x.reprise ? <span className="tag tag-ok">Repris le {dateFr(x.reprise.le)} · {nb(arret)} j d'arrêt</span> : <span className="tag tag-rejet">En arrêt depuis {nb(arret)} j</span>}
                  {x.cnps ? <span className="tag tag-ok">CNPS déposée le {dateFr(x.cnps.le)}</span> : <span className={`tag ${auj > lim ? "tag-rejet" : "tag-attente"}`}>{auj > lim ? "CNPS : délai dépassé" : `CNPS avant le ${dateFr(lim)}`}</span>}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{nomParcelle(x.projetId, x.uniteId)} · {CAUSES[x.cause]}{x.causeDetail ? ` : ${x.causeDetail}` : ""} · {x.blessures}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{x.premiersSecours ? `Premiers secours : ${x.secoursDetail ?? "oui"}` : "Pas de premiers secours sur place"} · {x.evacuation}{x.centreSante ? ` → ${x.centreSante}` : ""} · à prévenir : {x.prevenir.nom} ({x.prevenir.lien}, {x.prevenir.telephone}){x.prevenir.prevenu ? ", prévenu(e)" : ", pas encore prévenu(e)"}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Témoins : {x.temoins.join(", ")} · déclaré par {nomU(x.declarePar)} · encadrant : {nomU(x.chefId)}</p>
                <p className={`mt-1 text-xs font-semibold ${!x.reprise && !x.remplacant ? "text-destructive" : "text-muted-foreground"}`}>{x.remplacant ? `Remplacé(e) par ${nomO(x.remplacant.ouvrierId)} depuis le ${dateFr(x.remplacant.le.slice(0, 10))}` : x.reprise ? "" : "Poste vacant : aucun remplaçant affecté"}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn btn-outline btn-sm" onClick={() => setFiche(x)}><FileText />Fiche CNPS</button>
                  {!lectureSeule && peut.gererAccident(r) && !x.reprise && !x.remplacant && <button className="btn btn-primary btn-sm" onClick={() => ouvrir(x, setRempl)}><UserPlus />Affecter un remplaçant</button>}
                  {!lectureSeule && peut.declarerCnps(r) && !x.cnps && <button className="btn btn-outline btn-sm" onClick={() => ouvrir(x, setCnps)}><ShieldCheck />Déclarée à la CNPS</button>}
                  {!lectureSeule && peut.gererAccident(r) && !x.reprise && <button className="btn btn-outline btn-sm" onClick={() => ouvrir(x, setReprise)}><CalendarCheck />Reprise du travail</button>}
                </div>
              </div>
            </div>
          );
        })}
      </Panel>

      <Dialog ouvert={!!rempl} fermer={() => setRempl(null)} icone={UserPlus} titre={`Remplacer ${rempl ? nomO(rempl.ouvrierId) : ""}`} sousTitre={rempl ? `Poste vacant sur ${nomParcelle(rempl.projetId, rempl.uniteId)} depuis le ${dateFr(rempl.date)}.` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setRempl(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
          const x = rempl!; if (!f.ouvrier) return setErr("Choisissez la personne envoyée en remplacement.");
          const victime = a.ouvriers.find((o) => o.id === x.ouvrierId);
          modifierAgri("Remplaçant affecté", nomO(x.ouvrierId), `${nomO(f.ouvrier)} envoyé(e) sur ${nomParcelle(x.projetId, x.uniteId)}${f.equipe && victime?.equipeId ? " · intégré(e) à l'équipe de la victime" : ""}`, (y, ag) => ({ ...y, agri: { ...ag,
            accidents: (ag.accidents ?? []).map((z) => (z.id === x.id ? { ...z, remplacant: { ouvrierId: f.ouvrier, le: new Date().toISOString(), par: moi.id } } : z)),
            ouvriers: ag.ouvriers.map((o) => (o.id === f.ouvrier && f.equipe && victime?.equipeId ? { ...o, equipeId: victime.equipeId } : o)) } }));
          toast("Remplaçant affecté : l'alerte « poste vacant » est levée."); setRempl(null);
        }}><Check />Affecter</button></>}>
        <Field label="Personne envoyée"><select className="input" value={f.ouvrier} onChange={(e) => setF({ ...f, ouvrier: e.target.value })}><option value="">Choisir</option>{a.ouvriers.filter((o) => o.actif && !o.suspendu && o.id !== rempl?.ouvrierId).map((o) => <option key={o.id} value={o.id}>{o.nom} · {CATEGORIES[categorie(o)].toLowerCase()}{o.equipeId ? ` · ${(a.equipes ?? []).find((e) => e.id === o.equipeId)?.nom ?? ""}` : ""}</option>)}</select></Field>
        <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.equipe} onChange={(e) => setF({ ...f, equipe: e.target.checked })} className="h-4 w-4 accent-[var(--primary)]" />L'intégrer à l'équipe de la victime pour le pointage</label>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">Personne de disponible ? Enregistrez un nouveau journalier dans l'onglet « Pointage et paie », puis revenez ici.</p>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={!!cnps} fermer={() => setCnps(null)} icone={ShieldCheck} titre="Déclaration déposée à la CNPS" sousTitre={cnps ? `Accident de ${nomO(cnps.ouvrierId)} du ${dateFr(cnps.date)} · délai : ${dateFr(limiteCnps(cnps.date))}` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setCnps(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
          const x = cnps!; if (!f.reference.trim()) return setErr("Indiquez la référence du récépissé de dépôt.");
          modifierAgri("Accident déclaré à la CNPS", nomO(x.ouvrierId), `Dépôt le ${dateFr(f.date)} · réf. ${f.reference.trim()}${f.date > limiteCnps(x.date) ? " · HORS DÉLAI" : ""}`, (y, ag) => ({ ...y, entreprise: f.employeur.trim() ? { ...y.entreprise, numeroCnpsEmployeur: f.employeur.trim() } : y.entreprise, agri: { ...ag, accidents: (ag.accidents ?? []).map((z) => (z.id === x.id ? { ...z, cnps: { le: f.date, reference: f.reference.trim(), par: moi.id } } : z)) } }));
          toast("Déclaration CNPS enregistrée."); setCnps(null);
        }}><Check />Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date du dépôt"><input type="date" className="input" value={f.date} min={cnps?.date} max={auj} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Référence du récépissé"><input className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="N° d'immatriculation de l'employeur à la CNPS"><input className="input tabular" value={f.employeur} onChange={(e) => setF({ ...f, employeur: e.target.value })} /></Field></div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={!!reprise} fermer={() => setReprise(null)} icone={CalendarCheck} titre={`Reprise du travail · ${reprise ? nomO(reprise.ouvrierId) : ""}`} sousTitre="La reprise lève la suspension : l'ouvrier peut de nouveau être pointé."
        pied={<><button className="btn btn-outline" onClick={() => setReprise(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
          const x = reprise!; if (f.date < x.date) return setErr("La reprise ne peut pas précéder l'accident.");
          modifierAgri("Reprise après accident", nomO(x.ouvrierId), `Reprise le ${dateFr(f.date)} · ${nb(ecartJours(x.date, f.date))} jours d'arrêt${f.note.trim() ? " · " + f.note.trim() : ""}`, (y, ag) => ({ ...y, agri: { ...ag,
            accidents: (ag.accidents ?? []).map((z) => (z.id === x.id ? { ...z, reprise: { le: f.date, par: moi.id, note: f.note.trim() || undefined } } : z)),
            ouvriers: ag.ouvriers.map((o) => (o.id === x.ouvrierId ? { ...o, suspendu: undefined } : o)) } }));
          toast("Reprise enregistrée : le pointage est rétabli."); setReprise(null);
        }}><Check />Enregistrer la reprise</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date de reprise"><input type="date" className="input" value={f.date} min={reprise?.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Justificatif (facultatif)"><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex. : certificat de guérison du 18/12" /></Field>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog large ouvert={!!fiche} fermer={() => setFiche(null)} icone={Stethoscope} titre="Accident du travail : informations pour la déclaration à la CNPS" sousTitre={`${d.entreprise.nom} · ${d.entreprise.ville} · édité le ${dateFr(auj)}`}
        pied={<><button className="btn btn-outline" onClick={() => setFiche(null)}>Fermer</button><button className="btn btn-primary" onClick={imprimer}><Printer />Imprimer</button></>}>
        {fiche && (() => {
          const o = a.ouvriers.find((z) => z.id === fiche.ouvrierId);
          const p = d.projets.find((z) => z.id === fiche.projetId), u = p?.unites.find((z) => z.id === fiche.uniteId);
          const pf = a.foncier?.parcelles.find((z) => z.id === u?.parcelleId);
          const gps = pf ? centre(pf.polygone) : null;
          return (
            <div className="rapport-doc">
              <p className="rounded-md bg-muted px-3 py-2.5 text-xs leading-5">À reporter sur le formulaire officiel de déclaration d'accident du travail, établi en trois exemplaires : un pour la CNPS, un pour l'inspection du travail du ressort, un conservé par l'employeur. Délai légal : trois jours ouvrables après l'accident, soit au plus tard le <b>{dateFr(limiteCnps(fiche.date))}</b>.</p>
              <section className="rapport-bloc"><h4>Employeur</h4><table className="data-table"><tbody>
                <tr><td>Raison sociale</td><td>{d.entreprise.nom}</td></tr><tr><td>Localité</td><td>{d.entreprise.ville}</td></tr>
                <tr><td>N° d'immatriculation CNPS</td><td>{d.entreprise.numeroCnpsEmployeur ?? "à compléter"}</td></tr>
              </tbody></table></section>
              <section className="rapport-bloc"><h4>Victime</h4><table className="data-table"><tbody>
                <tr><td>Nom et prénom</td><td>{o?.nom}</td></tr><tr><td>Fonction</td><td>{fiche.fonction}</td></tr>
                <tr><td>Catégorie</td><td>{o ? CATEGORIES[categorie(o)] : "—"}</td></tr><tr><td>Téléphone</td><td>{o?.telephone || "—"}</td></tr>
                <tr><td>N° d'immatriculation CNPS</td><td>{fiche.numeroCnps ?? o?.numeroCnps ?? "non immatriculé(e) ou à compléter"}</td></tr>
              </tbody></table></section>
              <section className="rapport-bloc"><h4>Accident</h4><table className="data-table"><tbody>
                <tr><td>Date et heure</td><td>{dateFr(fiche.date)} à {fiche.heure}</td></tr>
                <tr><td>Lieu</td><td>{u?.nom} · {p?.nom} · {p?.lieu}{gps ? ` · GPS ${gps[0].toFixed(5)}, ${gps[1].toFixed(5)}` : ""}</td></tr>
                <tr><td>Cause</td><td>{CAUSES[fiche.cause]}{fiche.causeDetail ? ` : ${fiche.causeDetail}` : ""}</td></tr>
                <tr><td>Circonstances</td><td>{fiche.circonstances}</td></tr>
                <tr><td>Blessures</td><td>{fiche.blessures}</td></tr>
                <tr><td>Gravité</td><td>{fiche.gravite === "grave" ? "Grave" : "Légère"}</td></tr>
                <tr><td>Heures travaillées le jour de l'accident</td><td>{fiche.heuresAvant !== undefined ? `${nb(fiche.heuresAvant)} h` : "—"}</td></tr>
                <tr><td>Chef d'équipe qui encadrait</td><td>{nomU(fiche.chefId)}</td></tr>
              </tbody></table></section>
              <section className="rapport-bloc"><h4>Soins et évacuation</h4><table className="data-table"><tbody>
                <tr><td>Premiers secours sur place</td><td>{fiche.premiersSecours ? `Oui${fiche.secoursDetail ? " : " + fiche.secoursDetail : ""}` : "Non"}</td></tr>
                <tr><td>Évacuation</td><td>{fiche.evacuation}</td></tr><tr><td>Hôpital ou centre de santé</td><td>{fiche.centreSante ?? "—"}</td></tr>
                <tr><td>Personne prévenue</td><td>{fiche.prevenir.nom} ({fiche.prevenir.lien}) · {fiche.prevenir.telephone} · {fiche.prevenir.prevenu ? "prévenue" : "pas encore prévenue"}</td></tr>
              </tbody></table></section>
              <section className="rapport-bloc"><h4>Témoins</h4><table className="data-table"><tbody>{fiche.temoins.map((t, i) => <tr key={i}><td>Témoin {i + 1}</td><td>{t}</td></tr>)}</tbody></table></section>
              <section className="rapport-bloc"><h4>Suivi</h4><table className="data-table"><tbody>
                <tr><td>Déclaration interne</td><td>par {nomU(fiche.declarePar)} le {dateFr(fiche.declareLe.slice(0, 10))}</td></tr>
                <tr><td>Dépôt à la CNPS</td><td>{fiche.cnps ? `le ${dateFr(fiche.cnps.le)} · réf. ${fiche.cnps.reference}` : `à faire avant le ${dateFr(limiteCnps(fiche.date))}`}</td></tr>
                <tr><td>Reprise du travail</td><td>{fiche.reprise ? `le ${dateFr(fiche.reprise.le)}${fiche.reprise.note ? " · " + fiche.reprise.note : ""}` : "en arrêt"}</td></tr>
              </tbody></table></section>
              {fiche.photo && <div className="no-print"><p className="eyebrow mb-2">Photo du lieu</p><Photo src={fiche.photo} /></div>}
              <div className="grid grid-cols-2 gap-6 pt-6 text-xs text-muted-foreground"><p className="border-t pt-2">Signature et cachet de l'employeur</p><p className="border-t pt-2">Signature d'un témoin</p></div>
            </div>
          );
        })()}
      </Dialog>
    </>
  );
}

// ═══════════════════════ DOCUMENTS À SIGNER (ouvriers sans téléphone, zones sans réseau) ═══════════════════════
export const aTelephone = (tel?: string) => (tel ?? "").replace(/\D/g, "").length >= 9;
const imprimerDoc = () => { document.body.classList.add("imprime-rapport"); setTimeout(() => { print(); document.body.classList.remove("imprime-rapport"); }, 50); };

/** Reçu imprimé remis à l'ouvrier qui n'a pas de téléphone : il signe ou appose l'empreinte de son pouce */
export function RecuASigner({ ouvert, fermer, titre, entreprise, lignes, mention }: { ouvert: boolean; fermer: () => void; titre: string; entreprise: string; lignes: [string, string][]; mention: string }) {
  return (
    <Dialog ouvert={ouvert} fermer={fermer} icone={Printer} titre={titre} sousTitre={`${entreprise} · édité le ${dateFr(aujourdhui())}`} pied={<><button className="btn btn-outline" onClick={fermer}>Fermer</button><button className="btn btn-primary" onClick={imprimerDoc}><Printer />Imprimer</button></>}>
      <div className="rapport-doc">
        <table className="data-table"><tbody>{lignes.map(([l, v]) => <tr key={l}><td>{l}</td><td className="font-semibold">{v}</td></tr>)}</tbody></table>
        <p className="text-xs leading-5 text-muted-foreground">{mention}</p>
        <div className="grid grid-cols-2 gap-6 pt-10 text-xs text-muted-foreground"><p className="border-t pt-2">L'ouvrier : signature ou empreinte du pouce</p><p className="border-t pt-2">Pour l'exploitation : nom et signature</p></div>
      </div>
    </Dialog>
  );
}

/** Feuille d'émargement imprimée : quand la photo ou le réseau manquent, chaque ouvrier signe ou appose son empreinte */
export function FeuilleEmargement({ ouvert, fermer, g }: { ouvert: boolean; fermer: () => void; g: G }) {
  const { d, moi, a } = g;
  const equipes = (a.equipes ?? []).filter((e) => e.actif);
  const [equipe, setEquipe] = useState(equipes.find((e) => e.chefId === moi?.id)?.id ?? equipes[0]?.id ?? "");
  const [date, setDate] = useState(aujourdhui());
  if (!d || !moi) return null;
  const eq = equipes.find((e) => e.id === equipe);
  const membres = a.ouvriers.filter((o) => o.actif && !o.suspendu && (!eq || o.equipeId === eq.id));
  const chef = d.utilisateurs.find((u) => u.id === eq?.chefId)?.nom ?? moi.nom;
  return (
    <Dialog large ouvert={ouvert} fermer={fermer} icone={FileText} titre="Feuille d'émargement" sousTitre={`${d.entreprise.nom} · à imprimer, faire signer sur la parcelle, puis photographier au moment du pointage`}
      pied={<><button className="btn btn-outline" onClick={fermer}>Fermer</button><button className="btn btn-primary" onClick={imprimerDoc}><Printer />Imprimer</button></>}>
      <div className="no-print mb-4 grid gap-4 sm:grid-cols-2">
        <Field label="Équipe"><select className="input" value={equipe} onChange={(e) => setEquipe(e.target.value)}><option value="">Tout le personnel</option>{equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}</select></Field>
        <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <div className="rapport-doc">
        <p className="text-sm"><b>{eq?.nom ?? "Tout le personnel"}</b> · chef d'équipe : {chef} · {dateFr(date)} · parcelle : ……………………………</p>
        <table className="data-table multi"><thead><tr><th>N°</th><th>Nom</th><th>Arrivée</th><th>Départ</th><th>Tâche et quantité</th><th>Signature ou empreinte</th></tr></thead><tbody>
          {membres.map((o, i) => <tr key={o.id}><td className="tabular">{i + 1}</td><td>{o.nom}<p className="text-xs text-muted-foreground">{CATEGORIES[categorie(o)]}</p></td><td>………</td><td>………</td><td>……………………</td><td className="h-12">&nbsp;</td></tr>)}
          {[1, 2].map((k) => <tr key={`v${k}`}><td className="tabular">{membres.length + k}</td><td>……………………………</td><td>………</td><td>………</td><td>……………………</td><td className="h-12">&nbsp;</td></tr>)}
        </tbody></table>
        <div className="grid grid-cols-2 gap-6 pt-8 text-xs text-muted-foreground"><p className="border-t pt-2">Le chef d'équipe : nom et signature</p><p className="border-t pt-2">Visa du chef d'exploitation</p></div>
      </div>
    </Dialog>
  );
}
