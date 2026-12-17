import { ReglagesFiliere } from "@/components/filiere";
import { ChoixPhotoProfil, Avatar } from "@/components/avatar";
import { useState } from "react";
import { Camera, Download, UserPlus, UserCog, KeyRound, Building2, SlidersHorizontal, RotateCcw, ShieldCheck, Lock, Palette, EyeOff, BellRing, FileSpreadsheet, FileArchive, Trash2, Upload } from "lucide-react";
import { ImportDonnees } from "@/components/importDonnees";
import { SuppressionEntreprise } from "@/components/suppression";
import { classeurExcel, archiveCsv } from "@/lib/export";
import { telecharger } from "@/lib/telecharger";
import { ChoixStyle } from "@/components/style";
import { ActivationCle } from "@/components/licence";
import { NUANCIER } from "@/lib/style";
import { problemeCode } from "@/lib/securite";
import { useStore } from "@/lib/store";
import { SEUILS_FIXES_AGRI, seuilsVerrouilles } from "@/lib/seuils";
import { alertes, dateFr, fcfa, devise, regles } from "@/lib/calc";
import { peut, ROLES, projetsVisibles, rolesDuSecteur, nomRole, missions, roleLimite } from "@/lib/perm";
import { Dialog, Field, Panel, Pastille, Vide, useToast } from "@/components/ui";
import { TableAvancements, TableDepenses } from "@/components/listes";
import type { Role, StyleEntreprise, ReglesAlerte } from "@/lib/types";
import { aller } from "@/lib/router";

export function Validations() {
  const { d, moi } = useStore();
  if (!d || !moi) return null;
  const vis = projetsVisibles(moi, d.projets).map((p) => p.id);
  const deps = d.depenses.filter((x) => x.statut === "en_attente" && vis.includes(x.projetId)).sort((a, b) => b.montant - a.montant);
  const avs = d.avancements.filter((x) => x.statut === "en_attente" && vis.includes(x.projetId));
  return (
    <div className="space-y-6 page-enter">
      <div>
        <p className="eyebrow">{deps.length + avs.length} saisies à contrôler</p>
        <h1 className="mt-2 text-2xl font-bold md:text-3xl">Validations</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Personne ne valide sa propre saisie. Au-dessus de {fcfa(d.entreprise.seuilDoubleValidation)}, une dépense pré-validée par le contrôleur doit encore être validée par le DG. Seules les saisies validées entrent dans les indicateurs.</p>
      </div>
      <Panel titre={`Dépenses en attente · ${fcfa(deps.reduce((s, x) => s + x.montant, 0))}`}><TableDepenses depenses={deps} actions vide="Aucune dépense en attente." /></Panel>
      <Panel titre="Avancements déclarés en attente"><TableAvancements avancements={avs} actions vide="Aucun avancement en attente." /></Panel>
    </div>
  );
}

export function Alertes() {
  const { d, moi } = useStore();
  if (!d || !moi) return null;
  const vis = projetsVisibles(moi, d.projets).map((p) => p.id);
  const al = alertes(d).filter((a) => !a.projetId || vis.includes(a.projetId));
  return (
    <div className="space-y-6 page-enter">
      <div><p className="eyebrow">{al.length} alertes</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">Alertes et décisions attendues</h1></div>
      <Panel>
        {al.length === 0 ? <Vide titre="Aucune alerte" texte="Tous les projets respectent les seuils fixés dans les paramètres." /> : al.map((a) => (
          <a key={a.id} href={a.lien ?? `#/app/projets/${a.projetId}`} className="alert-row hover:bg-muted">
            <Pastille c={a.gravite} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted-foreground">{d.projets.find((p) => p.id === a.projetId)?.nom}</p>
              <p className="mt-0.5 font-semibold leading-snug">{a.titre}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{a.detail}</p>
              <p className="mt-1 text-sm font-semibold leading-6 text-primary">Décision : {a.decision}</p>
            </div>
          </a>
        ))}
      </Panel>
    </div>
  );
}

/** Seuil imposé par le cahier des charges agricole : affiché, jamais modifiable */
function SeuilFixe({ label, valeur }: { label: string; valeur: string }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="flex min-h-[42px] items-center gap-2 rounded-md border bg-muted px-3 text-sm"><Lock size={15} className="shrink-0 text-primary" /><b className="tabular">{valeur}</b><span className="text-xs text-muted-foreground">· seuil fixe, non modifiable</span></div>
    </div>
  );
}

export function Parametres() {
  const { d, moi, lectureSeule, majEntreprise, ajouterUtilisateur, basculerUtilisateur, reinitialiser, changerCode, modifierUtilisateur, photoUtilisateur } = useStore();
  const [photoDe, setPhotoDe] = useState<{ id: string; photo?: string } | null>(null);
  const [errPhoto, setErrPhoto] = useState("");
  const [edit, setEdit] = useState<{ id: string; role: Role; fonction: string; projets: string[] } | null>(null);
  const [errEdit, setErrEdit] = useState("");
  const toast = useToast();
  const [nouv, setNouv] = useState(false);
  const [reset, setReset] = useState(false);
  const [u, setU] = useState({ nom: "", fonction: "", role: "chef_terrain" as Role, code: "", projets: [] as string[], photo: undefined as string | undefined });
  const [err, setErr] = useState("");
  const [style, setStyle] = useState<StyleEntreprise | null>(null);
  const [codeDe, setCodeDe] = useState<string | null>(null);
  const [cleOuverte, setCleOuverte] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [nouveauCode, setNouveauCode] = useState("");
  const [errCode, setErrCode] = useState("");
  const [importer, setImporter] = useState(false);
  if (!d || !moi) return null;
  const e = d.entreprise;
  const R = regles(d);
  const majRegles = (x: Partial<ReglesAlerte>) => { majEntreprise({ regles: { ...R, ...x } }); toast("Règle d'alerte enregistrée."); };
  const styleCourant = style ?? e.style ?? { couleur: NUANCIER[0].hex };
  const styleModifie = style !== null && JSON.stringify(style) !== JSON.stringify(e.style ?? { couleur: NUANCIER[0].hex });
  const lic = e.licence;
  const dg = peut.gererUtilisateurs(moi.role) && !lectureSeule;
  const modif = (moi.role === "dg" || moi.role === "controleur") && !lectureSeule;
  const fixe = seuilsVerrouilles(d);
  const actifs = d.utilisateurs.filter((x) => x.actif).length;
  const exporter = async () => { const r = await telecharger(`${e.nom.replace(/[^\p{L}\p{N}]+/gu, "-")}-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })); if (r !== "ok") toast("Téléchargement indisponible ici."); };
  const creer = async () => {
    if (!u.nom.trim()) return setErr("Le nom est obligatoire.");
    const pb = problemeCode(u.code);
    if (pb) return setErr(pb);
    const m = await ajouterUtilisateur({ nom: u.nom, fonction: u.fonction || ROLES[u.role], role: u.role, code: u.code, projets: roleLimite(u.role) ? u.projets : "tous", ...(u.photo ? { photo: u.photo } : {}) });
    if (m) return setErr(m);
    setNouv(false); setU({ nom: "", fonction: "", role: "chef_terrain", code: "", projets: [], photo: undefined }); setErr(""); toast("Utilisateur créé.");
  };
  return (
    <div className="space-y-6 page-enter">
      <div><p className="eyebrow">{e.nom}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">Paramètres et accès</h1></div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel titre={<span className="flex items-center gap-2"><KeyRound size={17} />Licence</span>}>
          <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-muted-foreground">Secteur (fixé par la clé)</dt><dd className="font-semibold">Profil {lic.secteur === "BTP" ? "BTP" : "Agriculture"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Valable jusqu'au</dt><dd className={`font-semibold ${lectureSeule && moi.role !== "auditeur" ? "text-destructive" : ""}`}>{dateFr(lic.fin)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Utilisateurs actifs</dt><dd className="font-semibold tabular">{actifs} sur {lic.utilisateursMax}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Devise des montants</dt><dd className="font-semibold">{e.devise || "F CFA"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Clé d'activation</dt><dd className="font-semibold tabular">{lic.statut === "essai" || !lic.cle ? <span className="tag tag-attente">Essai gratuit · pas encore de clé</span> : `${lic.cle.slice(0, 9)}••••-••••`}</dd></div>
          </dl>
          {(moi.role === "dg" || moi.role === "controleur") && <div className="border-t px-5 py-4"><button className="btn btn-primary btn-sm" onClick={() => setCleOuverte(true)}><KeyRound />{lic.statut === "essai" ? "Saisir la clé d'activation" : "Saisir une nouvelle clé"}</button></div>}
          <ActivationCle ouvert={cleOuverte} fermer={() => setCleOuverte(false)} />
          <p className="border-t px-5 py-4 text-xs leading-5 text-muted-foreground">À l'échéance, après la période de grâce, l'application passe en lecture seule : les données restent consultables et exportables. Le renouvellement est enregistré par Yapithe & Partners dans la console générale.</p>
        </Panel>
        <Panel titre={<span className="flex items-center gap-2"><SlidersHorizontal size={17} />Seuils de contrôle</span>}>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label={`Double validation au-delà de (${devise()})`} aide="Le DG doit valider ces dépenses."><input className="input tabular" disabled={!modif} defaultValue={e.seuilDoubleValidation} onBlur={(x) => majEntreprise({ seuilDoubleValidation: Number(x.target.value.replace(/\D/g, "")) || e.seuilDoubleValidation })} /></Field>
            <Field label="IPC d'alerte rouge" aide="Sous ce seuil, le projet dépense plus qu'il ne produit."><input className="input tabular" disabled={!modif} defaultValue={e.seuilIpcRouge} onBlur={(x) => majEntreprise({ seuilIpcRouge: Number(x.target.value.replace(",", ".")) || e.seuilIpcRouge })} /></Field>
            <Field label="Dépassement orange (%)"><input className="input tabular" disabled={!modif} defaultValue={e.seuilEcartOrange} onBlur={(x) => majEntreprise({ seuilEcartOrange: Number(x.target.value) || e.seuilEcartOrange })} /></Field>
            {fixe ? <SeuilFixe label="Dépassement rouge (%)" valeur={`${SEUILS_FIXES_AGRI.ecartRouge} %`} /> : <Field label="Dépassement rouge (%)"><input className="input tabular" disabled={!modif} defaultValue={e.seuilEcartRouge} onBlur={(x) => majEntreprise({ seuilEcartRouge: Number(x.target.value) || e.seuilEcartRouge })} /></Field>}
          </div>
        </Panel>
        <Panel className="xl:col-span-2" titre={<span className="flex items-center gap-2"><BellRing size={17} />Règles d'alerte budgétaire{e.secteur === "AGRI" ? " et sanitaire" : ""}</span>}>
          <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Alerte orange : poste consommé à (%)" aide="Part du budget d'un poste (lot × poste) déjà dépensée."><input className="input tabular" disabled={!modif} defaultValue={R.posteOrange} onBlur={(x) => majRegles({ posteOrange: Math.max(1, Number(x.target.value) || R.posteOrange) })} /></Field>
            <Field label="Alerte rouge : poste consommé à (%)" aide="100 % = budget du poste atteint."><input className="input tabular" disabled={!modif} defaultValue={R.posteRouge} onBlur={(x) => majRegles({ posteRouge: Math.max(1, Number(x.target.value) || R.posteRouge) })} /></Field>
            {fixe ? <SeuilFixe label="Prix anormal : alerte au-delà de (% du prix moyen)" valeur={`${SEUILS_FIXES_AGRI.prixAnormalPct} %`} /> : <Field label="Prix anormal : alerte au-delà de (% du prix moyen)" aide="Compare chaque achat au prix moyen déjà payé pour le même produit."><input className="input tabular" disabled={!modif} defaultValue={R.prixAnormalPct} onBlur={(x) => majRegles({ prixAnormalPct: Math.max(1, Number(x.target.value) || 20) })} /></Field>}
            <Field label="Dépense sans justificatif : alerte après (jours)"><input className="input tabular" disabled={!modif} defaultValue={R.sansPreuveJours} onBlur={(x) => majRegles({ sansPreuveJours: Math.max(0, Number(x.target.value) || 0) })} /></Field>
            <Field label="Achats urgents par semaine et par chantier : alerte à partir de"><input className="input tabular" disabled={!modif} defaultValue={R.urgentsSemaine} onBlur={(x) => majRegles({ urgentsSemaine: Math.max(1, Number(x.target.value) || 4) })} /></Field>
            <Field label={`Impayés d'un fournisseur : alerte au-delà de (${e.devise || "F CFA"})`}><input className="input tabular" disabled={!modif} defaultValue={R.fournisseurImpaye} onBlur={(x) => majRegles({ fournisseurImpaye: Math.max(0, Number(x.target.value.replace(/\s/g, "")) || 0) })} /></Field>
            {e.secteur === "AGRI" && (fixe ? <SeuilFixe label="Maladie sans traitement : alerte après" valeur={`${SEUILS_FIXES_AGRI.incidentJours * 24} heures`} /> : <Field label="Maladie sans traitement : alerte après (jours)" aide="Délai entre la détection et le premier traitement."><input className="input tabular" disabled={!modif} defaultValue={R.incidentJours} onBlur={(x) => majRegles({ incidentJours: Math.max(0, Number(x.target.value) || 0) })} /></Field>)}
            <label className="flex items-start gap-3 rounded-md border p-3 text-sm leading-6 xl:col-span-1 sm:col-span-2">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]" disabled={!modif} checked={R.depassementExigeDG} onChange={(x) => majRegles({ depassementExigeDG: x.target.checked })} />
              <span><b>Dépassement de budget = validation du DG</b><br /><span className="text-muted-foreground">Toute dépense qui fait dépasser le budget de son poste remonte au DG, quel que soit son montant.</span></span>
            </label>
          </div>
          <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Les alertes apparaissent dans la cloche, la Vue d'ensemble et le rapport du jour envoyé par WhatsApp ou e-mail. Chaque changement est inscrit au journal d'audit.{fixe && " Les seuils marqués d'un cadenas sont fixés par l'application (maladie non traitée sous 48 heures, dépassement de budget au-delà de 10 %, prix unitaire supérieur de plus de 20 %, stock au niveau de son seuil d'alerte) : personne ne peut les modifier pour faire taire une alerte."}</p>
        </Panel>
        {e.secteur === "AGRI" && (
          <Panel className="xl:col-span-2" titre={<span className="flex items-center gap-2"><EyeOff size={17} />Confidentialité</span>}>
            <label className="flex items-start gap-3 p-5">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]" disabled={!peut.masquerMarge(moi.role) || lectureSeule} checked={!!e.margeMasquee} onChange={(x) => { majEntreprise({ margeMasquee: x.target.checked }); toast(x.target.checked ? "Marge masquée au chef d'exploitation." : "Marge visible par le chef d'exploitation."); }} />
              <span className="text-sm leading-6"><b>Masquer la marge au chef d'exploitation</b><br /><span className="text-muted-foreground">Il garde toutes les parcelles, le calendrier et les retards, mais ne voit plus la marge ni le tableau de direction. Les chefs d'équipe, journaliers, prestataires et acheteurs ne voient jamais la marge.{!peut.masquerMarge(moi.role) && " Seul l'exploitant peut changer ce réglage."}</span></span>
            </label>
          </Panel>
        )}
        <ReglagesFiliere />
        <Panel className="xl:col-span-2" titre={<span className="flex items-center gap-2"><Palette size={17} />Style de l'entreprise</span>} action={modif && styleModifie ? <div className="flex gap-2"><button className="btn btn-outline btn-sm" onClick={() => setStyle(null)}>Annuler</button><button className="btn btn-primary btn-sm" onClick={() => { majEntreprise({ style: styleCourant }); setStyle(null); toast("Style de l'entreprise enregistré."); }}>Enregistrer</button></div> : undefined}>
          <div className="p-5">
            {modif ? <ChoixStyle valeur={styleCourant} changer={setStyle} nom={e.nom} /> : <p className="text-sm text-muted-foreground">Seuls le DG et le contrôleur de gestion peuvent modifier le logo et la couleur de l'entreprise.</p>}
          </div>
        </Panel>
      </div>
      <Panel titre={<span className="flex items-center gap-2"><ShieldCheck size={17} />Utilisateurs et rôles</span>} action={dg && <button className="btn btn-primary btn-sm" onClick={() => setNouv(true)}><UserPlus />Ajouter</button>}>
        <div className="scroll-x"><table className="data-table min-w-[720px]"><thead><tr><th>Nom</th><th>Rôle</th><th>Projets</th><th>Accès</th></tr></thead><tbody>
          {d.utilisateurs.map((x) => (
            <tr key={x.id} className={x.actif ? "" : "opacity-50"}>
              <td><div className="flex items-center gap-3">
                {(dg || x.id === moi.id) && !lectureSeule && x.actif
                  ? <button type="button" className="users-avatar-bouton" onClick={() => { setErrPhoto(""); setPhotoDe({ id: x.id, photo: x.photo }); }} title={x.photo ? "Changer la photo" : "Ajouter une photo"} aria-label={`Photo de profil de ${x.nom}`}><Avatar nom={x.nom} photo={x.photo} className="users-avatar" /></button>
                  : <Avatar nom={x.nom} photo={x.photo} className="users-avatar" />}
                <div className="min-w-0"><p className="font-semibold">{x.nom}</p><p className="text-xs text-muted-foreground">{x.fonction}</p></div>
              </div></td>
              <td className="text-sm">{ROLES[x.role]}</td>
              <td className="text-sm">{x.projets === "tous" ? "Tous" : x.projets.map((id) => d.projets.find((p) => p.id === id)?.nom).filter(Boolean).join(", ") || "Aucun"}</td>
              <td><div className="flex flex-wrap justify-end gap-2">{(dg || x.id === moi.id) && !lectureSeule && x.actif && <button className="btn btn-ghost btn-sm" onClick={() => { setCodeDe(x.id); setNouveauCode(""); setErrCode(""); }}><KeyRound />{x.id === moi.id ? "Changer mon code" : "Nouveau code"}</button>}{dg && x.actif && <button className="btn btn-ghost btn-sm" onClick={() => { setEdit({ id: x.id, role: x.role, fonction: x.fonction, projets: x.projets === "tous" ? [] : x.projets }); setErrEdit(""); }}><UserCog />Rôle et projets</button>}{dg && x.id !== moi.id ? <button className="btn btn-outline btn-sm" onClick={() => basculerUtilisateur(x.id)}>{x.actif ? "Désactiver" : "Réactiver"}</button> : <span className="tag tag-ok">{x.actif ? "Actif" : "Inactif"}</span>}</div></td>
            </tr>
          ))}
        </tbody></table></div>
      </Panel>
      <Panel titre={<span className="flex items-center gap-2"><Building2 size={17} />Données de l'entreprise</span>}>
        <div className="flex flex-wrap gap-3 p-5">
          <button className="btn btn-outline" onClick={async () => { const f = classeurExcel(d); const r = await telecharger(f.nom, f.blob); toast(r === "ok" ? "Classeur Excel téléchargé." : r === "refuse" ? "Téléchargement annulé." : "Téléchargement indisponible ici."); }}><FileSpreadsheet />Exporter en Excel</button>
          <button className="btn btn-outline" onClick={async () => { const f = await archiveCsv(d); const r = await telecharger(f.nom, f.blob); toast(r === "ok" ? "Fichiers CSV téléchargés." : r === "refuse" ? "Téléchargement annulé." : "Téléchargement indisponible ici."); }}><FileArchive />Exporter en CSV</button>
          <button className="btn btn-ghost" onClick={exporter}><Download />Sauvegarde complète (JSON)</button>
          {modif && <button className="btn btn-primary" onClick={() => setImporter(true)}><Upload />Importer un CSV</button>}
          {dg && <button className="btn btn-outline ml-auto text-destructive" onClick={() => setSupprimer(true)}><Trash2 />Supprimer l'entreprise et restituer ses données</button>}
        </div>
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Les exports contiennent toutes les tables (projets, budgets, dépenses, avancements, recettes, journal{e.secteur === "AGRI" ? ", main-d'œuvre, magasin, cahier de culture, santé des parcelles" : ""}), sans les codes personnels ni les photos.</p>
      </Panel>
      <SuppressionEntreprise ouvert={supprimer} fermer={() => setSupprimer(false)} />
      <ImportDonnees ouvert={importer} fermer={() => setImporter(false)} />
      <Dialog ouvert={!!edit} fermer={() => setEdit(null)} icone={UserCog} titre={`Rôle de ${d.utilisateurs.find((x) => x.id === edit?.id)?.nom ?? ""}`} sousTitre="Seul le DG attribue les rôles. Le changement s'applique tout de suite et reste dans l'historique, avec l'avant et l'après."
        pied={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
          if (!edit) return;
          if (roleLimite(edit.role) && !edit.projets.length) { setErrEdit(`Choisissez au moins un ${e.secteur === "AGRI" ? "projet ou campagne" : "chantier"}.`); return; }
          const m = modifierUtilisateur(edit.id, { role: edit.role, fonction: edit.fonction.trim() || nomRole(edit.role, e.secteur), projets: roleLimite(edit.role) ? edit.projets : "tous" });
          if (m) { setErrEdit(m); return; }
          setEdit(null); toast("Rôle enregistré. Le changement est inscrit dans l'historique.");
        }}>Enregistrer</button></>}>
        {edit && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rôle"><select className="input" value={edit.role} disabled={edit.id === moi.id} onChange={(x) => setEdit({ ...edit, role: x.target.value as Role })}>{rolesDuSecteur(e.secteur).map((k) => <option key={k} value={k}>{nomRole(k, e.secteur)}</option>)}</select></Field>
          <Field label="Fonction"><input className="input" value={edit.fonction} onChange={(x) => setEdit({ ...edit, fonction: x.target.value })} /></Field>
          <p className="rounded-md bg-secondary px-3 py-2.5 text-xs leading-5 text-muted-foreground sm:col-span-2"><b className="text-foreground">{nomRole(edit.role, e.secteur)} :</b> {missions(e.secteur)[edit.role]}</p>
          {edit.id === moi.id && <p className="text-xs text-muted-foreground sm:col-span-2">Vous gardez votre rôle de directeur général : vous pouvez seulement changer votre fonction.</p>}
          {roleLimite(edit.role) ? (
            <div className="sm:col-span-2"><p className="field mb-2"><span>Projets attribués</span></p><div className="grid gap-2 sm:grid-cols-2">
              {d.projets.map((p) => <label key={p.id} className="flex items-center gap-2 rounded-md border p-2.5 text-sm"><input type="checkbox" checked={edit.projets.includes(p.id)} onChange={(x) => setEdit({ ...edit, projets: x.target.checked ? [...edit.projets, p.id] : edit.projets.filter((i) => i !== p.id) })} />{p.nom}</label>)}
            </div></div>
          ) : <p className="text-sm text-muted-foreground sm:col-span-2">Ce rôle voit tous les {e.secteur === "AGRI" ? "projets et campagnes" : "chantiers"} de l'entreprise.</p>}
          {errEdit && <p className="text-sm font-semibold text-destructive sm:col-span-2">{errEdit}</p>}
        </div>}
      </Dialog>
      <Dialog ouvert={nouv} fermer={() => setNouv(false)} icone={UserPlus} titre="Ajouter un utilisateur" sousTitre="Chaque personne a son propre accès : on sait toujours qui a saisi et qui a validé." pied={<><button className="btn btn-outline" onClick={() => setNouv(false)}>Annuler</button><button className="btn btn-primary" onClick={creer}>Créer l'accès</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><ChoixPhotoProfil nom={u.nom} photo={u.photo} changer={(p) => setU({ ...u, photo: p })} /></div>
          <Field label="Nom complet"><input className="input" value={u.nom} onChange={(x) => setU({ ...u, nom: x.target.value })} /></Field>
          <Field label="Fonction"><input className="input" value={u.fonction} onChange={(x) => setU({ ...u, fonction: x.target.value })} placeholder="Chef de chantier" /></Field>
          <Field label="Rôle"><select className="input" value={u.role} onChange={(x) => setU({ ...u, role: x.target.value as Role })}>{rolesDuSecteur(e.secteur).map((k) => <option key={k} value={k}>{nomRole(k, e.secteur)}</option>)}</select></Field>
          <p className="rounded-md bg-secondary px-3 py-2.5 text-xs leading-5 text-muted-foreground sm:col-span-2"><b className="text-foreground">{nomRole(u.role, e.secteur)} :</b> {missions(e.secteur)[u.role]}</p>
          <Field label="Code personnel (4 à 6 chiffres)" aide="À communiquer en main propre. Enregistré chiffré."><input className="input tabular" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={u.code} onChange={(x) => setU({ ...u, code: x.target.value.replace(/\D/g, "") })} /></Field>
          {roleLimite(u.role) && (
            <div className="sm:col-span-2"><p className="field mb-2"><span>Projets attribués</span></p><div className="grid gap-2 sm:grid-cols-2">
              {d.projets.map((p) => <label key={p.id} className="flex items-center gap-2 rounded-md border p-2.5 text-sm"><input type="checkbox" checked={u.projets.includes(p.id)} onChange={(x) => setU({ ...u, projets: x.target.checked ? [...u.projets, p.id] : u.projets.filter((i) => i !== p.id) })} />{p.nom}</label>)}
            </div></div>
          )}
          {err && <p className="text-sm font-semibold text-destructive sm:col-span-2">{err}</p>}
        </div>
      </Dialog>
      <Dialog ouvert={!!photoDe} fermer={() => setPhotoDe(null)} icone={Camera} titre={photoDe?.id === moi.id ? "Ma photo de profil" : `Photo de ${d.utilisateurs.find((x) => x.id === photoDe?.id)?.nom ?? ""}`} sousTitre="La photo apparaît dans le menu, sur la page de connexion et dans l'historique des modifications. Elle est réduite avant d'être enregistrée."
        pied={<><button className="btn btn-outline" onClick={() => setPhotoDe(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
          if (!photoDe) return;
          const m = photoUtilisateur(photoDe.id, photoDe.photo);
          if (m) { setErrPhoto(m); return; }
          setPhotoDe(null); toast("Photo de profil enregistrée.");
        }}>Enregistrer</button></>}>
        {photoDe && <ChoixPhotoProfil nom={d.utilisateurs.find((x) => x.id === photoDe.id)?.nom ?? ""} photo={photoDe.photo} changer={(p) => { setErrPhoto(""); setPhotoDe({ ...photoDe, photo: p }); }} />}
        {errPhoto && <p className="mt-3 text-sm font-semibold text-destructive">{errPhoto}</p>}
      </Dialog>
      <Dialog ouvert={!!codeDe} fermer={() => setCodeDe(null)} icone={KeyRound} titre={codeDe === moi.id ? "Changer mon code personnel" : `Nouveau code pour ${d.utilisateurs.find((x) => x.id === codeDe)?.nom ?? ""}`} sousTitre="L'ancien code cesse de fonctionner immédiatement. Le nouveau est enregistré chiffré ; l'opération est inscrite au journal d'audit." pied={<><button className="btn btn-outline" onClick={() => setCodeDe(null)}>Annuler</button><button className="btn btn-primary" onClick={async () => { const pb = problemeCode(nouveauCode); if (pb) return setErrCode(pb); await changerCode(codeDe!, nouveauCode); setCodeDe(null); toast("Code personnel mis à jour."); }}>Enregistrer le code</button></>}>
        <Field label="Nouveau code (4 à 6 chiffres)"><input autoFocus className="input tabular text-lg tracking-[0.4em]" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={nouveauCode} onChange={(x) => { setNouveauCode(x.target.value.replace(/\D/g, "")); setErrCode(""); }} /></Field>
        {errCode && <p className="mt-3 text-sm font-semibold text-destructive">{errCode}</p>}
      </Dialog>
      <Dialog ouvert={reset} fermer={() => setReset(false)} icone={RotateCcw} titre="Effacer les données de cet appareil ?" sousTitre="Exportez d'abord vos données. Cette action supprime l'entreprise, les projets et le journal enregistrés sur cet appareil." pied={<><button className="btn btn-outline" onClick={() => setReset(false)}>Annuler</button><button className="btn btn-danger" onClick={() => { reinitialiser(); aller("/"); }}>Effacer</button></>}>
        <p className="text-sm text-muted-foreground">Avec le serveur Supabase branché, les données restent conservées en ligne.</p>
      </Dialog>
    </div>
  );
}
