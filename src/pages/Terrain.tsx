import { useCoucheRetour } from "@/lib/router";
import { useRef, useState } from "react";
import { ChampsSurMesure, champsManquants, nettoyer } from "@/components/surMesure";
import { reglesPour } from "@/lib/adaptation";
import { Wallet, Ruler, Camera, CheckCircle2, ArrowLeft, MapPin, Clock, Users, NotebookPen, ShoppingCart, Lock, Siren } from "lucide-react";
import { SortiesParcelles } from "@/pages/Intrants";
import { estBloquee, raisonBlocage } from "@/lib/foncier";
import { useStore } from "@/lib/store";
import { peut, projetsVisibles } from "@/lib/perm";
import { POSTES } from "@/lib/seed";
import { stadesDe, etapeDeRecolte } from "@/lib/filiere";
import { avancementUnite, fcfa, devise, dateFr, lignePoste } from "@/lib/calc";
import { compresserPhoto, position } from "@/lib/photo";
import { Field, Panel, Vide, useToast, envoyer, formulaire } from "@/components/ui";
import { STATUTS } from "@/components/listes";
import type { Poste, Paiement } from "@/lib/types";
import { voc } from "@/lib/vocab";
import { NATURES } from "@/lib/achats";

type Mode = null | "depense" | "avancement";

export function Terrain() {
  const { d, moi, lectureSeule, enLigne, ajouterDepense, ajouterAvancement } = useStore();
  const toast = useToast();
  const projets = d && moi ? projetsVisibles(moi, d.projets).filter((p) => p.statut === "actif") : [];
  const [projetId, setProjetId] = useState(projets[0]?.id ?? "");
  const [mode, setMode] = useState<Mode>(() => {
    const m = sessionStorage.getItem("ppm-terrain-mode");
    sessionStorage.removeItem("ppm-terrain-mode");
    return m === "depense" || m === "avancement" ? m : null;
  });
  const [photo, setPhoto] = useState<string>();
  // formulaire choisi sur cette page : le retour du téléphone revient au choix ; ouvert directement : il quitte la page
  const direct = useRef(mode !== null);
  const [occupe, setOccupe] = useState(false);
  const [dep, setDep] = useState({ uniteId: "", poste: "materiaux" as Poste, nature: "achat", libelle: "", fournisseur: "", montant: "", paiement: "especes" as Paiement, quantite: "", unite: "", pu: "", payee: true, facture: "" });
  const [av, setAv] = useState({ uniteId: "", pourcentage: "", stade: "", recolte: "", perte: "", note: "" });
  const [extraDep, setExtraDep] = useState<Record<string, string>>({});
  const [extraAv, setExtraAv] = useState<Record<string, string>>({});
  if (!d || !moi) return null;
  const p = d.projets.find((x) => x.id === projetId);
  const agri = p?.secteur === "AGRI";
  const mes = [...d.depenses.filter((x) => x.auteurId === moi.id).map((x) => ({ id: x.id, t: x.creeLe, titre: x.libelle, info: fcfa(x.montant), statut: x.statut, motif: x.motifRejet })), ...d.avancements.filter((x) => x.auteurId === moi.id).map((x) => ({ id: x.id, t: x.date + "T23:59", titre: x.stade ? `${x.stade} · ${x.pourcentage} %` : `Avancement · ${x.pourcentage} %`, info: d.projets.find((q) => q.id === x.projetId)?.unites.find((u) => u.id === x.uniteId)?.nom ?? "", statut: x.statut, motif: x.motifRejet }))].sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 8);

  const choisirPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fi = e.target.files?.[0];
    if (!fi) return;
    setOccupe(true);
    try { setPhoto(await compresserPhoto(fi)); } catch { toast("Photo illisible, réessayez."); }
    setOccupe(false);
  };
  const reset = () => { direct.current = false; setMode(null); setPhoto(undefined); setDep({ ...dep, libelle: "", fournisseur: "", montant: "", quantite: "", pu: "", unite: "", facture: "" }); setAv({ uniteId: "", pourcentage: "", stade: "", recolte: "", perte: "", note: "" }); setExtraDep({}); setExtraAv({}); };
  useCoucheRetour(mode !== null && !direct.current, () => { direct.current = false; reset(); });
  const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", ".")) || 0;

  const enregistrerDepense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p) return;
    if (!photo) return toast("La photo du reçu ou de la facture est obligatoire.");
    setOccupe(true);
    const geo = await position();
    const montant = num(dep.montant) || num(dep.quantite) * num(dep.pu);
    if (!montant) { setOccupe(false); return toast("Indiquez le montant."); }
    const manque = champsManquants(d, "depense", extraDep);
    if (manque.length) { setOccupe(false); return toast(`À renseigner : ${manque.join(", ")}.`); }
    const regleFacture = reglesPour(d, { poste: dep.poste, montant }, "factureObligatoire")[0];
    if (regleFacture && !dep.facture.trim()) { setOccupe(false); return toast(`Règle « ${regleFacture.nom} » : le n° de facture ou de reçu est obligatoire.`); }
    ajouterDepense({ projetId: p.id, uniteId: dep.uniteId || p.unites[0].id, poste: dep.poste, nature: dep.nature, libelle: dep.libelle, fournisseur: dep.fournisseur, montant, date: new Date().toISOString().slice(0, 10), paiement: dep.paiement, photo, geo,
      quantite: num(dep.quantite) || undefined, uniteMesure: dep.unite || undefined, prixUnitaire: num(dep.pu) || undefined, numeroFacture: dep.facture || undefined, regle: dep.payee ? montant : 0, extra: nettoyer(extraDep) });
    setOccupe(false);
    toast(enLigne ? "Dépense enregistrée, en attente de validation." : "Dépense enregistrée sur l'appareil, en attente de validation.");
    reset();
  };
  const enregistrerAvancement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p) return;
    const uniteId = av.uniteId || p.unites[0].id;
    const stade = stadesDe(d).find((s) => s.stade === av.stade);
    const pourcentage = agri ? stade?.pct ?? 0 : Math.max(0, Math.min(100, num(av.pourcentage)));
    if (agri && estBloquee(d, p.id, uniteId)) return toast(`Parcelle bloquée (${raisonBlocage(d, p.id, uniteId)}) : aucun nouveau stade ni récolte jusqu'à la guérison.`);
    if (!photo) return toast("Une photo prise sur place est obligatoire.");
    const manqueAv = champsManquants(d, "avancement", extraAv);
    if (manqueAv.length) return toast(`À renseigner : ${manqueAv.join(", ")}.`);
    if (pourcentage < avancementUnite(d, p.id, uniteId)) return toast("L'avancement déclaré est inférieur au dernier avancement validé.");
    setOccupe(true);
    const geo = await position();
    ajouterAvancement({ projetId: p.id, uniteId, pourcentage, stade: agri ? av.stade : undefined, recolteKg: num(av.recolte) || undefined, perteKg: num(av.perte) || undefined, note: av.note || (agri ? av.stade : "Constat sur site"), photo, geo, date: new Date().toISOString().slice(0, 10), extra: nettoyer(extraAv) });
    setOccupe(false);
    toast("Avancement déclaré, en attente de validation.");
    reset();
  };

  if (!projets.length) return <Panel><Vide titre="Aucun projet attribué" texte="Demandez au contrôleur de gestion de vous affecter un chantier ou une campagne." /></Panel>;

  return (
    <div className="mx-auto max-w-2xl space-y-6 page-enter">
      <div>
        <p className="eyebrow">Saisie terrain · {enLigne ? "en ligne" : "hors connexion"}</p>
        <h1 className="mt-2 text-2xl font-bold">Bonjour {moi.nom.split(" ")[0]}</h1>
      </div>
      <Field label={voc(d.entreprise.secteur).Projet}><select className="input text-base" value={projetId} onChange={(e) => { setProjetId(e.target.value); reset(); }}>{projets.map((x) => <option key={x.id} value={x.id}>{x.nom} – {x.lieu}</option>)}</select></Field>

      {mode === null && !lectureSeule && <SortiesParcelles mode="terrain" />}
      {lectureSeule ? <Panel><Vide titre="Saisie indisponible" texte="L'application est en lecture seule." /></Panel> : mode === null ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <button className="coverage-tile flex items-center gap-4 p-6 text-left" onClick={() => setMode("depense")}><span className="dialog-icon h-14 w-14"><Wallet size={26} /></span><span><span className="block text-lg font-bold">Une dépense</span><span className="text-sm text-muted-foreground">Photo du reçu, montant, poste</span></span></button>
          <button className="coverage-tile flex items-center gap-4 p-6 text-left" onClick={() => setMode("avancement")}><span className="dialog-icon h-14 w-14 text-success"><Ruler size={26} /></span><span><span className="block text-lg font-bold">{agri ? "Le stade de la culture" : "L'avancement"}</span><span className="text-sm text-muted-foreground">{agri ? "Stade, récolte, pertes, photo" : "% réalisé par lot, photo"}</span></span></button>
          {peut.demanderAchat(moi.role) && <a href="#/app/achats" className="coverage-tile flex items-center gap-4 p-6 text-left"><span className="dialog-icon h-14 w-14"><ShoppingCart size={26} /></span><span><span className="block text-lg font-bold">Une demande d'achat</span><span className="text-sm text-muted-foreground">{agri ? "Besoin d'intrants" : "Besoin de matériaux"} : stock et budget vérifiés</span></span></a>}
          {d.entreprise.secteur === "AGRI" && peut.pointer(moi.role) && <a href="#/app/main-oeuvre" className="coverage-tile flex items-center gap-4 p-6 text-left"><span className="dialog-icon h-14 w-14"><Users size={26} /></span><span><span className="block text-lg font-bold">Pointer les journaliers</span><span className="text-sm text-muted-foreground">Par équipe : présence, heures, tâches, paie calculée</span></span></a>}
          {d.entreprise.secteur === "AGRI" && peut.declarerAccident(moi.role) && <a href="#/app/main-oeuvre" onClick={() => sessionStorage.setItem("ppm-accident", "1")} className="coverage-tile flex items-center gap-4 p-6 text-left"><span className="dialog-icon h-14 w-14 text-destructive"><Siren size={26} /></span><span><span className="block text-lg font-bold">Déclarer un accident</span><span className="text-sm text-muted-foreground">Blessure sur une parcelle : pointage suspendu, remplaçant demandé</span></span></a>}
          {d.entreprise.secteur === "AGRI" && peut.ecrireCahier(moi.role) && <a href="#/app/cahier" className="coverage-tile flex items-center gap-4 p-6 text-left"><span className="dialog-icon h-14 w-14"><NotebookPen size={26} /></span><span><span className="block text-lg font-bold">Cahier de culture</span><span className="text-sm text-muted-foreground">Pluie, maladie, traitement, observation</span></span></a>}
        </div>
      ) : mode === "depense" && p ? (
        <form className="panel space-y-4 p-5" {...formulaire(enregistrerDepense)}>
          <button type="button" className="btn btn-ghost btn-sm -ml-2" onClick={reset}><ArrowLeft />Retour</button>
          <h2 className="text-lg font-bold">Nouvelle dépense</h2>
          <PhotoInput photo={photo} occupe={occupe} onChange={choisirPhoto} libelle="Photo du reçu ou de la facture" />
          <Field label="Type de dépense"><select className="input" value={dep.nature} onChange={(e) => { const n = NATURES[e.target.value]; setDep({ ...dep, nature: e.target.value, poste: n?.poste ?? dep.poste }); }}>{[...new Set(Object.values(NATURES).map((n) => n.groupe))].map((gr) => <optgroup key={gr} label={gr}>{Object.entries(NATURES).filter(([, n]) => n.groupe === gr).map(([k, n]) => <option key={k} value={k}>{n.libelle}</option>)}</optgroup>)}</select></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Quantité"><input className="input tabular" inputMode="decimal" value={dep.quantite} onChange={(e) => { const q = e.target.value; setDep({ ...dep, quantite: q, montant: num(q) && num(dep.pu) ? String(Math.round(num(q) * num(dep.pu))) : dep.montant }); }} placeholder="Ex. : 20" /></Field>
            <Field label="Unité"><input className="input" value={dep.unite} onChange={(e) => setDep({ ...dep, unite: e.target.value })} placeholder="sac, jour…" /></Field>
            <Field label="Prix unitaire"><input className="input tabular" inputMode="numeric" value={dep.pu} onChange={(e) => { const pu = e.target.value; setDep({ ...dep, pu, montant: num(dep.quantite) && num(pu) ? String(Math.round(num(dep.quantite) * num(pu))) : dep.montant }); }} placeholder="0" /></Field>
          </div>
          <Field label={`Montant total (${devise()})`}><input required className="input text-2xl font-bold tabular" inputMode="numeric" value={dep.montant} onChange={(e) => setDep({ ...dep, montant: e.target.value })} placeholder="0" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={agri ? "Parcelle" : "Lot"}><select className="input" value={dep.uniteId} onChange={(e) => setDep({ ...dep, uniteId: e.target.value })}>{p.unites.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>
            <Field label="Poste"><select className="input" value={dep.poste} onChange={(e) => setDep({ ...dep, poste: e.target.value as Poste })}>{Object.entries(POSTES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Objet"><input required className="input" value={dep.libelle} onChange={(e) => setDep({ ...dep, libelle: e.target.value })} placeholder={agri ? "Engrais NPK, 4 sacs" : "Ciment, 20 sacs"} /></Field>
            <Field label="Fournisseur ou bénéficiaire"><input className="input" list="frs-liste" value={dep.fournisseur} onChange={(e) => setDep({ ...dep, fournisseur: e.target.value })} /><datalist id="frs-liste">{(d.fournisseurs ?? []).map((f) => <option key={f.id} value={f.nom} />)}</datalist></Field>
            <Field label="N° de facture ou de reçu (facultatif)"><input className="input" value={dep.facture} onChange={(e) => setDep({ ...dep, facture: e.target.value })} /></Field>
            <Field label="Paiement"><select className="input" value={dep.payee ? "1" : "0"} onChange={(e) => setDep({ ...dep, payee: e.target.value === "1" })}><option value="1">Déjà payée sur place</option><option value="0">À payer par la comptabilité</option></select></Field>
          </div>
          <ChampsSurMesure d={d} fait="depense" valeurs={extraDep} changer={setExtraDep} />
          {(() => {
            const l = lignePoste(d, p.id, dep.uniteId || p.unites[0].id, dep.poste);
            if (!l.budget) return <p className="rounded-md bg-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">Aucun budget prévu pour ce poste sur cette {agri ? "parcelle" : "unité"} : la dépense sera signalée au contrôleur.</p>;
            const m = num(dep.montant);
            const anormal = (() => { if (!num(dep.pu) || !dep.libelle) return null; const cle = dep.libelle.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); const l = (d.achats ?? []).filter((a) => a.etape !== "demande" && a.etape !== "rejete" && cle.includes(a.designation.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ")[0])); const q = l.reduce((s, a) => s + a.quantite, 0); const pm = q ? l.reduce((s, a) => s + a.quantite * a.prixUnitaire, 0) / q : 0; return pm && num(dep.pu) > pm * 1.2 ? pm : null; })();
            const depasse = m > l.reste;
            return (
              <div className={`rounded-md px-3 py-2.5 text-xs leading-5 ${depasse ? "bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] text-destructive" : "bg-secondary text-muted-foreground"}`}>
                <p><b className={depasse ? "" : "text-foreground"}>Budget du poste : {fcfa(l.budget)}</b> · déjà dépensé {fcfa(l.valide)}{l.attente ? ` · en attente ${fcfa(l.attente)}` : ""} · reste {fcfa(Math.max(0, l.reste))}</p>
                {depasse && m > 0 && <p className="mt-1 font-semibold">Cette dépense dépasse le budget de {fcfa(m - Math.max(0, l.reste))} : elle devra être validée par le DG.</p>}
                {l.engage > 0 && <p className="mt-1">Dont {fcfa(l.engage)} déjà engagés en commandes non facturées.</p>}
                {anormal && <p className="mt-1 font-semibold text-destructive">Prix unitaire supérieur de plus de 20 % au prix moyen payé ({fcfa(anormal)}) : il sera signalé.</p>}
              </div>
            );
          })()}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(["especes", "mobile_money", "banque", "cheque"] as Paiement[]).map((m) => <button type="button" key={m} onClick={() => setDep({ ...dep, paiement: m })} className={`btn ${dep.paiement === m ? "btn-primary" : "btn-outline"}`}>{m === "especes" ? "Espèces" : m === "banque" ? "Virement" : m === "cheque" ? "Chèque" : "OM / MoMo"}</button>)}</div>
          <button type="button" onClick={envoyer(enregistrerDepense)} className="btn btn-primary btn-lg w-full" disabled={occupe}><CheckCircle2 />Enregistrer la dépense</button>
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><MapPin size={13} />La position et l'heure sont ajoutées automatiquement.</p>
        </form>
      ) : p ? (
        <form className="panel space-y-4 p-5" {...formulaire(enregistrerAvancement)}>
          <button type="button" className="btn btn-ghost btn-sm -ml-2" onClick={reset}><ArrowLeft />Retour</button>
          <h2 className="text-lg font-bold">{agri ? "Stade de la culture" : "Avancement des travaux"}</h2>
          <PhotoInput photo={photo} occupe={occupe} onChange={choisirPhoto} libelle="Photo prise sur place" />
          <Field label={agri ? "Parcelle" : "Lot"}><select className="input" value={av.uniteId} onChange={(e) => setAv({ ...av, uniteId: e.target.value })}>{p.unites.map((u) => <option key={u.id} value={u.id}>{u.nom} (validé : {avancementUnite(d, p.id, u.id)} %){agri && estBloquee(d, p.id, u.id) ? " · bloquée" : ""}</option>)}</select></Field>
          {agri && estBloquee(d, p.id, av.uniteId || p.unites[0].id) && (
            <div className="flex gap-3 rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-3 text-sm leading-6 text-destructive">
              <Lock size={18} className="mt-0.5 shrink-0" />
              <p><b>Parcelle bloquée.</b> {raisonBlocage(d, p.id, av.uniteId || p.unites[0].id)}. Aucun nouveau stade ni récolte ne peut être déclaré tant que le foyer n'est pas déclaré guéri dans « Santé des cultures ».</p>
            </div>
          )}
          {agri ? (
            <>
              <Field label="Stade atteint"><select required className="input" value={av.stade} onChange={(e) => setAv({ ...av, stade: e.target.value })}><option value="">Choisir…</option>{stadesDe(d).map((s) => <option key={s.stade} value={s.stade}>{s.stade}</option>)}</select></Field>
              {etapeDeRecolte(d, av.stade) && <div className="grid gap-4 sm:grid-cols-2"><Field label="Quantité récoltée (kg)"><input className="input tabular" inputMode="numeric" value={av.recolte} onChange={(e) => setAv({ ...av, recolte: e.target.value })} /></Field><Field label="Quantité perdue (kg)"><input className="input tabular" inputMode="numeric" value={av.perte} onChange={(e) => setAv({ ...av, perte: e.target.value })} /></Field></div>}
            </>
          ) : <Field label="Avancement réalisé (%)"><input required className="input text-2xl font-bold tabular" inputMode="numeric" value={av.pourcentage} onChange={(e) => setAv({ ...av, pourcentage: e.target.value })} placeholder="0" /></Field>}
          <Field label="Observation"><textarea className="input" value={av.note} onChange={(e) => setAv({ ...av, note: e.target.value })} placeholder={agri ? "État de la culture, maladie, pluie…" : "Travaux faits, effectif, difficulté…"} /></Field>
          <ChampsSurMesure d={d} fait="avancement" valeurs={extraAv} changer={setExtraAv} />
          <button type="button" onClick={envoyer(enregistrerAvancement)} className="btn btn-primary btn-lg w-full" disabled={occupe || (agri && estBloquee(d, p.id, av.uniteId || p.unites[0].id))}><CheckCircle2 />Déclarer</button>
        </form>
      ) : null}

      <Panel titre="Mes dernières saisies">
        {mes.length === 0 ? <Vide titre="Aucune saisie" texte="Vos dépenses et déclarations apparaîtront ici avec leur statut." /> : mes.map((m) => (
          <div key={m.id} className="alert-row">
            <Clock size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-snug">{m.titre}</p><p className="text-xs text-muted-foreground">{m.info} · {dateFr(m.t.slice(0, 10))}</p>{m.motif && <p className="mt-1 text-xs text-destructive">Rejet : {m.motif}</p>}</div>
            <span className={`tag ${STATUTS[m.statut][1]}`}>{STATUTS[m.statut][0]}</span>
          </div>
        ))}
      </Panel>
    </div>
  );
}

function PhotoInput({ photo, occupe, onChange, libelle }: { photo?: string; occupe: boolean; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; libelle: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-4 rounded-lg border-2 border-dashed p-4 hover:border-primary">
      {photo ? <img src={photo} alt="Aperçu" className="h-20 w-20 rounded-md object-cover" /> : <span className="dialog-icon h-20 w-20"><Camera size={28} /></span>}
      <span><span className="block font-semibold">{photo ? "Photo ajoutée" : libelle}</span><span className="text-xs text-muted-foreground">{occupe ? "Traitement…" : photo ? "Touchez pour reprendre la photo" : "Obligatoire · compressée sur le téléphone"}</span></span>
      <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onChange} />
    </label>
  );
}
