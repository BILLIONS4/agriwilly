import { useState } from "react";
import { Plus, Trash2, FolderPlus } from "lucide-react";
import { surfaceHa } from "@/lib/foncier";
import { useStore } from "@/lib/store";
import { indicateurs, fcfa, devise, pct, dateFr, kg, dec } from "@/lib/calc";
import { peut, projetsVisibles } from "@/lib/perm";
import { Dialog, Field, Panel, Pastille, Vide, useToast } from "@/components/ui";
import type { Secteur, Poste, Unite, LigneBudget } from "@/lib/types";
import { voc } from "@/lib/vocab";
import { aller } from "@/lib/router";

export function Projets() {
  const { d, moi, lectureSeule } = useStore();
  const [nouveau, setNouveau] = useState(false);
  if (!d || !moi) return null;
  const projets = projetsVisibles(moi, d.projets);
  const creer = peut.gererProjets(moi.role) && !lectureSeule;
  const v = voc(d.entreprise.secteur);
  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Profil {v.espace} · {projets.length} {v.projets.toLowerCase()}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">{v.projets}</h1></div>
        {creer && <button className="btn btn-primary" onClick={() => setNouveau(true)}><Plus />{v.unPprojet.startsWith("une") ? "Nouvelle" : "Nouveau"} {v.projet}</button>}
      </div>
      {projets.length === 0 ? (
        <Panel><Vide titre="Aucun projet" texte={creer ? "Créez un chantier BTP ou une campagne agricole : ses lots ou parcelles, et le budget de chacun." : "Aucun projet ne vous est encore attribué. Demandez au contrôleur de gestion de vous en affecter un."} action={creer && <button className="btn btn-primary" onClick={() => setNouveau(true)}><Plus />{v.unPprojet.startsWith("une") ? "Nouvelle" : "Nouveau"} {v.projet}</button>} /></Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {projets.map((p) => {
            const k = indicateurs(d, p);
            return (
              <a key={p.id} href={`#/app/projets/${p.id}`} className="coverage-tile block">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="flex items-center gap-2 text-lg font-bold leading-snug"><Pastille c={k.couleur} />{p.nom}</p><p className="mt-1 text-sm text-muted-foreground">{p.lieu} · {p.client}</p></div>
                  <span className="tag">{p.unites.length} {v.unites.toLowerCase()}</span>
                </div>
                <div className="progress mt-5"><i style={{ width: `${Math.min(100, k.avancement)}%` }} /><b style={{ left: `${Math.min(100, k.consommationPct)}%` }} /></div>
                <p className="mt-2 text-xs text-muted-foreground tabular">{pct(k.avancement)} réalisé · {pct(k.consommationPct)} du budget dépensé</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Budget</dt><dd className="font-semibold tabular">{fcfa(k.budget)}</dd></div>
                  {peut.voirMarge(moi.role) ? <div><dt className="text-xs text-muted-foreground">Marge à terminaison</dt><dd className={`font-semibold tabular ${k.margeTerminaison < 0 ? "text-destructive" : "text-success"}`}>{fcfa(k.margeTerminaison)}</dd></div> : <div><dt className="text-xs text-muted-foreground">Avancement validé</dt><dd className="font-semibold tabular">{pct(k.avancement)}</dd></div>}
                  {p.secteur === "AGRI" ? (
                    <><div><dt className="text-xs text-muted-foreground">Coût de production</dt><dd className="font-semibold tabular">{k.coutKg ? `${Math.round(k.coutKg)} F/kg` : "—"}</dd></div><div><dt className="text-xs text-muted-foreground">Production estimée</dt><dd className="font-semibold tabular">{kg(k.productionEstimeeKg)}</dd></div></>
                  ) : (
                    <><div><dt className="text-xs text-muted-foreground">Fin prévue</dt><dd className="font-semibold">{dateFr(p.finPrevue)}</dd></div><div><dt className="text-xs text-muted-foreground">IPC</dt><dd className="font-semibold tabular">{(k.ipc !== null ? dec(k.ipc, 2) : "—")}</dd></div></>
                  )}
                </dl>
              </a>
            );
          })}
        </div>
      )}
      <NouveauProjet ouvert={nouveau} fermer={() => setNouveau(false)} />
    </div>
  );
}

const REPARTITION: Record<Secteur, Partial<Record<Poste, number>>> = {
  BTP: { materiaux: 0.42, main_oeuvre: 0.28, materiel: 0.1, sous_traitance: 0.15, transport: 0.05 },
  AGRI: { materiaux: 0.4, main_oeuvre: 0.38, materiel: 0.14, transport: 0.08 },
};
const LIB_POSTE: Record<Poste, string> = { main_oeuvre: "Main-d'œuvre", materiaux: "Matériaux / intrants", materiel: "Matériel et carburant", sous_traitance: "Sous-traitance", transport: "Transport", frais_generaux: "Frais généraux" };

function NouveauProjet({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const { d, moi, creerProjet, modifierAgri } = useStore();
  const toast = useToast();
  const [f, setF] = useState({ nom: "", lieu: "", client: "", debut: "", fin: "", montant: "", prix: "", marge: "15", resp: "" });
  const [unites, setUnites] = useState([{ nom: "", culture: "", quantite: "", rendement: "", budget: "", parcelle: "" }]);
  const [erreur, setErreur] = useState("");
  if (!d) return null;
  const secteur: Secteur = d.entreprise.secteur;
  const v = voc(secteur);
  const chefs = d.utilisateurs.filter((u) => u.actif && u.role === "chef_terrain");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", ".")) || 0;
  const total = unites.reduce((s, u) => s + num(u.budget), 0);
  // Agriculture : chaque parcelle de campagne peut être posée sur une parcelle du plan de l'exploitation (surface calculée)
  const foncier = secteur === "AGRI" ? d.agri?.foncier : undefined;
  const cultivables = (foncier?.parcelles ?? []).filter((x) => x.statut === "cultivee" || x.statut === "jachere");
  const occupee = (fid: string) => d.projets.find((p) => p.statut === "actif" && p.unites.some((u) => u.parcelleId === fid) && (!f.debut || !f.fin || (p.debutPrevu <= f.fin && p.finPrevue >= f.debut)));
  const choisirParcelle = (i: number, fid: string) => {
    const pf = cultivables.find((x) => x.id === fid);
    setUnites(unites.map((x, j) => (j === i ? { ...x, parcelle: fid, nom: pf && !x.nom ? pf.nom : x.nom, quantite: pf ? String(Math.round(surfaceHa(pf.polygone) * 100) / 100).replace(".", ",") : x.quantite } : x)));
  };

  const enregistrer = () => {
    if (!f.nom || !f.debut || !f.fin) return setErreur(`Renseignez le nom et les dates du ${v.projet}.`);
    if (f.fin < f.debut) return setErreur("La date de fin doit suivre la date de début.");
    const us = unites.filter((u) => u.nom && num(u.budget) > 0);
    if (!us.length) return setErreur(`Ajoutez au moins ${v.uneUnite} avec son budget.`);
    if (secteur === "BTP" && num(f.montant) <= 0) return setErreur("Indiquez le montant du marché.");
    if (secteur === "AGRI" && num(f.prix) <= 0) return setErreur("Indiquez le prix de vente attendu au kilo.");
    const prises = us.map((u) => u.parcelle).filter(Boolean);
    if (new Set(prises).size !== prises.length) return setErreur("Une même parcelle du plan est choisie deux fois.");
    for (const fid of prises) { const p = occupee(fid); if (p) return setErreur(`La parcelle « ${cultivables.find((x) => x.id === fid)?.nom} » est déjà occupée par « ${p.nom} » sur ces dates.`); }
    const ids = us.map(() => "U" + Math.random().toString(36).slice(2, 8));
    const unitesP: Unite[] = us.map((u, i) => ({ id: ids[i], nom: u.nom, culture: secteur === "AGRI" ? u.culture || undefined : undefined, quantite: num(u.quantite), uniteMesure: secteur === "AGRI" ? "ha" : num(u.quantite) ? "m²" : "forfait", rendementPrevuKgHa: secteur === "AGRI" ? num(u.rendement) : undefined, debutPrevu: f.debut, finPrevue: f.fin, parcelleId: u.parcelle || undefined }));
    const budget: LigneBudget[] = us.flatMap((u, i) => Object.entries(REPARTITION[secteur]).map(([poste, part]) => ({ id: "B" + Math.random().toString(36).slice(2, 9), uniteId: ids[i], poste: poste as Poste, libelle: LIB_POSTE[poste as Poste], montant: Math.round((num(u.budget) * (part ?? 0)) / 1000) * 1000 })));
    const id = creerProjet({ secteur, nom: f.nom, lieu: f.lieu, client: f.client, debutPrevu: f.debut, finPrevue: f.fin, responsableId: f.resp || chefs[0]?.id || "", montantMarche: secteur === "BTP" ? num(f.montant) : undefined, avenants: 0, prixVenteKg: secteur === "AGRI" ? num(f.prix) : undefined, margeVisee: num(f.marge), unites: unitesP, budget });
    const misesEnCulture = us.filter((u) => u.parcelle && cultivables.find((x) => x.id === u.parcelle)?.statut === "jachere").map((u) => u.parcelle);
    if (misesEnCulture.length) modifierAgri("Parcelle mise en culture", misesEnCulture.map((fid) => cultivables.find((x) => x.id === fid)?.nom).join(", "), `Campagne ${f.nom}`, (x, ag) => ({ ...x, agri: { ...ag, foncier: ag.foncier && { ...ag.foncier, parcelles: ag.foncier.parcelles.map((pf) => (misesEnCulture.includes(pf.id) ? { ...pf, statut: "cultivee", historique: [...pf.historique, { le: new Date().toISOString(), par: moi?.id ?? "", quoi: `Statut : en jachère → cultivée (campagne « ${f.nom} »)` }] } : pf)) } } }));
    toast(`${v.Projet} créé${secteur === "AGRI" ? "e" : ""}. Le budget est réparti par poste : ajustez-le dans l'onglet Budget.`);
    fermer(); aller(`/app/projets/${id}`);
  };

  return (
    <Dialog large ouvert={ouvert} fermer={fermer} icone={FolderPlus} titre={`Nouveau ${v.projet}`} sousTitre={`Un ${v.projet} = un budget prévu, des dépenses réelles, un avancement et une marge.`} pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-primary" onClick={enregistrer}>Créer {secteur === "BTP" ? "le chantier" : "la campagne"}</button></>}>
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Nom du ${v.projet === "campagne" ? "la campagne" : "chantier"}`.replace("du la", "de la")}><input className="input" value={f.nom} onChange={set("nom")} placeholder={secteur === "BTP" ? "Villa R+1" : "Maïs – campagne 2027 A"} /></Field>
          <Field label="Lieu"><input className="input" value={f.lieu} onChange={set("lieu")} /></Field>
          <Field label={v.client}><input className="input" value={f.client} onChange={set("client")} /></Field>
          <Field label="Responsable terrain"><select className="input" value={f.resp} onChange={set("resp")}>{chefs.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></Field>
          <Field label="Début prévu"><input type="date" className="input" value={f.debut} onChange={set("debut")} /></Field>
          <Field label="Fin prévue"><input type="date" className="input" value={f.fin} onChange={set("fin")} /></Field>
          {secteur === "BTP" ? <Field label={`Montant du marché HT (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.montant} onChange={set("montant")} /></Field> : <Field label="Prix de vente attendu (F CFA / kg)"><input className="input tabular" inputMode="numeric" value={f.prix} onChange={set("prix")} /></Field>}
          <Field label="Marge visée (%)"><input className="input tabular" inputMode="numeric" value={f.marge} onChange={set("marge")} /></Field>
        </div>
        <div>
          <p className="field mb-2"><span>{v.unites} et budget de chacun{secteur === "AGRI" ? "e" : ""}</span></p>
          <div className="grid gap-2">
            {unites.map((u, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-md border p-3 sm:grid-cols-[1.5fr_0.6fr_0.8fr_1.1fr_auto]">
                <input className="input col-span-2 sm:col-span-1" placeholder={secteur === "BTP" ? "Gros œuvre" : "Parcelle A"} value={u.nom} onChange={(e) => setUnites(unites.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)))} />
                <input className="input tabular" placeholder={secteur === "BTP" ? "m²" : "ha"} inputMode="decimal" value={u.quantite} onChange={(e) => setUnites(unites.map((x, j) => (j === i ? { ...x, quantite: e.target.value } : x)))} />
                {secteur === "AGRI" ? <input className="input tabular" placeholder="kg/ha prévus" inputMode="numeric" value={u.rendement} onChange={(e) => setUnites(unites.map((x, j) => (j === i ? { ...x, rendement: e.target.value } : x)))} /> : <span className="hidden sm:block" />}
                {secteur === "AGRI" && <input className="input col-span-2 sm:col-span-5" placeholder="Culture (maïs, manioc, tomate…)" value={u.culture} onChange={(e) => setUnites(unites.map((x, j) => (j === i ? { ...x, culture: e.target.value } : x)))} />}
                {foncier && <select className="input col-span-2 sm:col-span-5" aria-label="Parcelle du plan de l'exploitation" value={u.parcelle} onChange={(e) => choisirParcelle(i, e.target.value)}><option value="">Parcelle du plan de l'exploitation : aucune</option>{cultivables.map((x) => { const occ = occupee(x.id); return <option key={x.id} value={x.id} disabled={!!occ}>{x.nom} · {(Math.round(surfaceHa(x.polygone) * 100) / 100).toLocaleString("fr-FR")} ha{x.statut === "jachere" ? " · en jachère" : ""}{occ ? ` · occupée par ${occ.nom}` : ""}</option>; })}</select>}
                <input className="input tabular" placeholder={`Budget ${devise()}`} inputMode="numeric" value={u.budget} onChange={(e) => setUnites(unites.map((x, j) => (j === i ? { ...x, budget: e.target.value } : x)))} />
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Retirer" onClick={() => setUnites(unites.length > 1 ? unites.filter((_, j) => j !== i) : unites)}><Trash2 /></button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setUnites([...unites, { nom: "", culture: "", quantite: "", rendement: "", budget: "", parcelle: "" }])}><Plus />Ajouter {v.uneUnite}</button>
            <p className="text-sm font-semibold tabular">Budget total : {fcfa(total)}</p>
          </div>
        </div>
        {erreur && <p className="rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-2.5 text-sm font-semibold text-destructive">{erreur}</p>}
      </div>
    </Dialog>
  );
}
