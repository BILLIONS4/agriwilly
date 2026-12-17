// « Adapter à mon entreprise » : un socle commun, puis des briques, des réglages, du sur-mesure et des connexions
// propres à chaque entreprise, sans réinventer le logiciel.
import { useState, type ReactNode } from "react";
import { Blocks, SlidersHorizontal, PencilRuler, Cable, Building, ShieldCheck, Check, Lock, Trash2, Plus, Download, FileSpreadsheet, FileJson, FileText, Upload, Send, TriangleAlert, Layers, RotateCcw, Share2, ArrowRight, CircleCheck } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { Panel, Field, useToast } from "@/components/ui";

/** Panneau avec marge intérieure */
const Bloc = ({ titre, action, children }: { titre: ReactNode; action?: ReactNode; children: ReactNode }) => <Panel titre={titre} action={action}><div className="p-5">{children}</div></Panel>;
import { modulesDu, PRESETS, DROITS, FAITS_SUR_MESURE, ACTIONS_REGLE, DOMAINES, COMPTES_DEFAUT, MOIS, MODULES, adaptationDe, moduleActif, niveauPersonnalisation,
  type Adaptation, type IdModule, type ChampSurMesure, type RegleMetier, type Droit, type FaitSurMesure, type ActionRegle } from "@/lib/adaptation";
import { peut, nomRole, rolesDuSecteur } from "@/lib/perm";
import { POSTES } from "@/lib/seed";
import { fcfa, devise, indicateurs, regles } from "@/lib/calc";
import { classeurExcel, archiveCsv } from "@/lib/export";
import { telecharger } from "@/lib/telecharger";
import type { Donnees, Poste, Role } from "@/lib/types";

const ONGLETS = [
  ["ensemble", "Vue d'ensemble", Layers],
  ["modules", "Modules", Blocks],
  ["regles", "Règles et droits", SlidersHorizontal],
  ["mesure", "Sur mesure", PencilRuler],
  ["integrations", "Intégrations", Cable],
  ["groupe", "Plusieurs entreprises", Building],
] as const;
type Onglet = (typeof ONGLETS)[number][0];
type Maj = (action: string, detail: string, f: (a: Adaptation) => Adaptation) => void;
interface Props { d: Donnees; a: Adaptation; modif: boolean; estDG: boolean; maj: Maj; toast: (m: string) => void; aller: (o: Onglet) => void }

export function Adapter() {
  const { d, moi, lectureSeule, modifier } = useStore();
  const toast = useToast();
  const [onglet, setOnglet] = useState<Onglet>("ensemble");
  if (!d || !moi) return null;
  const a = adaptationDe(d);
  const modif = (moi.role === "dg" || moi.role === "controleur") && !lectureSeule;
  const estDG = moi.role === "dg" && !lectureSeule;
  const maj: Maj = (action, detail, f) => modifier(action, "Adaptation de l'entreprise", detail, (x) => ({ ...x, entreprise: { ...x.entreprise, adaptation: f(x.entreprise.adaptation ?? {}) } }));
  const props: Props = { d, a, modif, estDG, maj, toast, aller: (o) => { setOnglet(o); scrollTo({ top: 0, behavior: "smooth" }); } };

  return (
    <div className="space-y-6 page-enter">
      <div>
        <p className="eyebrow">Paramètres · adaptation</p>
        <h1 className="mt-2 text-2xl font-bold md:text-3xl">Adapter Chronos à {d.entreprise.nom}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Un socle commun de données et de règles de gestion, identique pour toutes les entreprises. Autour de lui, des briques, des réglages et des connexions propres à la vôtre, sans développer un nouveau logiciel.</p>
        {!modif && <p className="mt-3 inline-flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground"><Lock size={14} />Consultation seule : seuls le DG et le contrôleur de gestion modifient ces réglages.</p>}
      </div>
      <div className="tabs no-print" role="tablist">
        {ONGLETS.map(([id, nom, Icone]) => <button key={id} role="tab" aria-selected={onglet === id} className={`tab ${onglet === id ? "is-active" : ""}`} onClick={() => setOnglet(id)}><Icone size={15} className="mr-1.5 inline" />{nom}</button>)}
      </div>
      {onglet === "ensemble" && <Ensemble {...props} />}
      {onglet === "modules" && <Modules {...props} />}
      {onglet === "regles" && <ReglesDroits {...props} />}
      {onglet === "mesure" && <SurMesure {...props} />}
      {onglet === "integrations" && <Integrations {...props} />}
      {onglet === "groupe" && <Groupe {...props} />}
    </div>
  );
}

function Interrupteur({ actif, changer, libelle, desactive }: { actif: boolean; changer: (v: boolean) => void; libelle: string; desactive?: boolean }) {
  return <button type="button" role="switch" aria-checked={actif} aria-label={libelle} disabled={desactive} className={`adp-switch ${actif ? "actif" : ""}`} onClick={() => changer(!actif)}><span /></button>;
}

/* ---------- Vue d'ensemble ---------- */
function Ensemble({ d, a, aller }: Props) {
  const s = d.entreprise.secteur;
  const n = niveauPersonnalisation(d);
  const mods = modulesDu(s);
  const actifs = mods.filter((m) => moduleActif(a, m.id)).length;
  const externes = Object.values(a.integrations ?? {}).filter((x) => x?.mode === "externe").length;
  const NIV = {
    standard: { titre: "Proche du standard", texte: "Les évolutions de Chronos s'appliquent sans effort. Le sur-mesure reste réservé à ce qui différencie votre métier.", classe: "adp-niv-vert" },
    maitrise: { titre: "Personnalisation maîtrisée", texte: "Vous avez adapté l'outil à vos vrais points différenciants. Avant d'aller plus loin, vérifiez que chaque ajout sert une décision.", classe: "adp-niv-orange" },
    excessif: { titre: "Attention : trop de spécifique", texte: "Trop de champs, de règles ou d'exceptions rendent l'outil rigide et coûteux à faire évoluer. Alignez les processus simples sur le standard.", classe: "adp-niv-rouge" },
  }[n.niveau];
  const leviers: { o: Onglet; titre: string; Icone: typeof Blocks; valeur: string; texte: string }[] = [
    { o: "modules", titre: "1. Modularité", Icone: Blocks, valeur: `${actifs} module${actifs > 1 ? "s" : ""} sur ${mods.length}`, texte: "Activer seulement les briques utiles à votre activité." },
    { o: "regles", titre: "2. Paramétrage", Icone: SlidersHorizontal, valeur: `Validation du DG au-delà de ${fcfa(d.entreprise.seuilDoubleValidation)}`, texte: `TVA ${a.tva ?? 0} %, exercice dès ${MOIS[(a.debutExercice ?? 1) - 1]}, ${n.droits} droit${n.droits > 1 ? "s" : ""} ajusté${n.droits > 1 ? "s" : ""}.` },
    { o: "mesure", titre: "3. Sur mesure", Icone: PencilRuler, valeur: `${n.champs} champ${n.champs > 1 ? "s" : ""}, ${n.regles} règle${n.regles > 1 ? "s" : ""}`, texte: "Données et règles propres à votre métier, sans toucher au socle." },
    { o: "integrations", titre: "4. Intégration", Icone: Cable, valeur: externes ? `${externes} flux confié${externes > 1 ? "s" : ""} à un autre logiciel` : "Tout dans Chronos", texte: "Relier votre comptabilité, votre caisse ou votre BI par fichiers d'échange." },
    { o: "groupe", titre: "5. Plusieurs entreprises", Icone: Building, valeur: a.groupe?.mode === "groupe" ? `Groupe ${a.groupe.nom || "sans nom"} · ${(a.groupe.filiales ?? []).length} filiale(s)` : "Une instance par entreprise", texte: "Groupe multi-filiales ou espace dédié à chaque société." },
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Bloc titre="Le socle commun, identique pour toutes les entreprises">
          <ul className="grid gap-2.5 text-sm leading-6">
            {[`${s === "AGRI" ? "Campagnes, parcelles et cultures" : "Chantiers et lots"}, avec leur budget par poste`, "Dépenses, avancement et ventes saisis sur le terrain, photo à l'appui", "Validation par une autre personne que l'auteur de la saisie", "Contrôle des écarts, marge à terminaison et alertes", "Journal d'audit scellé : qui a fait quoi, et quand", "Rôles et permissions de base"].map((t) => <li key={t} className="flex gap-2.5"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-primary" />{t}</li>)}
          </ul>
          <p className="mt-4 rounded-md bg-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">Le socle ne se désactive pas : c'est lui qui garantit des chiffres comparables d'une entreprise à l'autre et des mises à jour sans casse.</p>
        </Bloc>
        <Bloc titre="Niveau de personnalisation">
          <div className={`adp-niveau ${NIV.classe}`}>
            <div className="adp-jauge" aria-hidden="true"><span style={{ width: `${Math.min(100, (n.points / 16) * 100)}%` }} /></div>
            <p className="mt-3 text-lg font-bold">{NIV.titre}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{NIV.texte}</p>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {[["Champs sur mesure", n.champs], ["Règles métier", n.regles], ["Droits ajustés", n.droits], ["Modules retirés", n.retires]].map(([l, v]) => <div key={l as string} className="rounded-md border p-3"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="mt-1 text-xl font-bold tabular">{v}</dd></div>)}
          </dl>
        </Bloc>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {leviers.map(({ o, titre, Icone, valeur, texte }) => (
          <button key={o} type="button" className="coverage-tile flex flex-col items-start gap-2 p-5 text-left" onClick={() => aller(o)}>
            <span className="flex items-center gap-2 text-sm font-bold text-primary"><Icone size={17} />{titre}</span>
            <span className="text-base font-bold leading-snug">{valeur}</span>
            <span className="text-sm leading-6 text-muted-foreground">{texte}</span>
            <span className="mt-auto inline-flex items-center gap-1 pt-1 text-sm font-semibold text-primary">Régler<ArrowRight size={15} /></span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- Modules ---------- */
function Modules({ d, a, modif, maj, toast }: Props) {
  const s = d.entreprise.secteur;
  const mods = modulesDu(s);
  const presets = PRESETS[s];
  const courant = presets.find((p) => mods.every((m) => moduleActif(a, m.id) === p.modules.includes(m.id)));
  const appliquer = (p: (typeof presets)[number]) => {
    maj("Profil d'activation appliqué", p.nom, (x) => ({ ...x, modules: Object.fromEntries(mods.map((m) => [m.id, p.modules.includes(m.id)])) as Adaptation["modules"] }));
    toast(`Profil « ${p.nom} » appliqué.`);
  };
  const basculer = (id: IdModule, v: boolean) => {
    const m = MODULES.find((x) => x.id === id)!;
    maj(v ? "Module activé" : "Module retiré", m.nom, (x) => ({ ...x, modules: { ...x.modules, [id]: v } }));
    toast(v ? `${m.nom} : activé.` : `${m.nom} : retiré du menu. Les données déjà saisies sont conservées.`);
  };
  return (
    <div className="space-y-6">
      <Bloc titre="Point de départ : un profil d'activation">
        <p className="text-sm leading-6 text-muted-foreground">Choisissez le profil le plus proche de votre entreprise, puis ajustez brique par brique.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {presets.map((p) => (
            <div key={p.id} className={`rounded-lg border p-4 ${courant?.id === p.id ? "border-primary bg-[color-mix(in_oklch,var(--primary)_6%,var(--card))]" : ""}`}>
              <p className="flex flex-wrap items-center gap-2 font-bold">{p.nom}{courant?.id === p.id && <span className="tag tag-valide">Actuel</span>}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{p.texte}</p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{p.modules.length} module{p.modules.length > 1 ? "s" : ""} : {p.modules.map((id) => MODULES.find((m) => m.id === id)?.nom).join(", ")}</p>
              {modif && courant?.id !== p.id && <button className="btn btn-outline btn-sm mt-3" onClick={() => appliquer(p)}>Appliquer ce profil</button>}
            </div>
          ))}
        </div>
      </Bloc>
      <Bloc titre={`Les briques de votre espace ${s === "AGRI" ? "Agriculture" : "BTP"}`}>
        <ul className="divide-y">
          {mods.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-4 py-3.5">
              <div className="min-w-0"><p className="font-semibold">{m.nom}</p><p className="text-sm leading-6 text-muted-foreground">{m.description}</p></div>
              <Interrupteur actif={moduleActif(a, m.id)} changer={(v) => basculer(m.id, v)} libelle={`Module ${m.nom}`} desactive={!modif} />
            </li>
          ))}
        </ul>
        <p className="mt-3 rounded-md bg-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">Un module retiré disparaît du menu de tous les utilisateurs. Ses données restent enregistrées et réapparaissent dès qu'il est réactivé.</p>
      </Bloc>
      <Bloc titre="Toujours actifs (socle)">
        <div className="flex flex-wrap gap-2">{["Tableau de direction", s === "AGRI" ? "Campagnes et parcelles" : "Chantiers et lots", "Saisie terrain", "Validations", "Registres et analyses", "Journal d'audit", "Paramètres et accès"].map((t) => <span key={t} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm"><Lock size={13} className="text-muted-foreground" />{t}</span>)}</div>
      </Bloc>
    </div>
  );
}

/* ---------- Règles et droits ---------- */
const DEVISES = ["F CFA", "EUR", "USD", "NGN", "GHS", "KES", "MAD", "GNF", "CDF", "XOF"];
function ReglesDroits({ d, a, modif, estDG, maj, toast }: Props) {
  const { majEntreprise } = useStore();
  const e = d.entreprise;
  const R = regles(d);
  const roles = rolesDuSecteur(e.secteur).filter((r) => r !== "dg");
  const reglesDG = (a.reglesMetier ?? []).filter((r) => r.actif && r.action === "validationDG").length;
  const changerDroit = (r: Role, id: Droit, v: boolean) => {
    maj("Droit modifié", `${nomRole(r)} · ${DROITS.find((x) => x.id === id)!.nom} : ${v ? "autorisé" : "retiré"}`, (x) => ({ ...x, droits: { ...x.droits, [r]: { ...x.droits?.[r], [id]: v } } }));
  };
  const retablir = () => { maj("Droits rétablis", "Droits par défaut de chaque rôle", (x) => ({ ...x, droits: {} })); toast("Droits par défaut rétablis."); };
  const nbModifs = Object.values(a.droits ?? {}).reduce((s, x) => s + Object.keys(x ?? {}).length, 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Bloc titre="Circuit de validation">
          <p className="text-sm leading-6 text-muted-foreground">Personne ne valide sa propre saisie. Une dépense est validée par le contrôleur, le {e.secteur === "AGRI" ? "chef d'exploitation" : "conducteur de travaux"} ou le DG. Au-delà du seuil, le DG doit aussi la valider.</p>
          <div className="mt-4 grid gap-4">
            <Field label={`Validation du DG au-delà de (${devise()})`} aide="Exemple : 1 000 000 dans une PME, 5 000 000 dans une grande structure.">
              <input className="input tabular" disabled={!modif} defaultValue={e.seuilDoubleValidation} key={e.seuilDoubleValidation} inputMode="numeric"
                onBlur={(x) => { const v = Number(x.target.value.replace(/\D/g, "")); if (v && v !== e.seuilDoubleValidation) { majEntreprise({ seuilDoubleValidation: v }); toast(`Seuil enregistré : ${fcfa(v)}.`); } }} />
            </Field>
            <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]" disabled={!modif} checked={R.depassementExigeDG} onChange={(x) => { majEntreprise({ regles: { ...R, depassementExigeDG: x.target.checked } }); toast("Règle enregistrée."); }} />Une dépense qui fait dépasser le budget de son poste exige aussi la validation du DG</label>
            <p className="rounded-md bg-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">{reglesDG ? `${reglesDG} règle${reglesDG > 1 ? "s" : ""} sur mesure exige${reglesDG > 1 ? "nt" : ""} aussi le DG (onglet « Sur mesure »).` : "Besoin d'un cas particulier (un poste, un montant) ? Ajoutez une règle dans l'onglet « Sur mesure »."}</p>
          </div>
        </Bloc>
        <Bloc titre="Devise, TVA et exercice">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Devise d'affichage" aide="Change l'affichage des montants, sans conversion.">
              <select className="input" disabled={!modif} value={e.devise} onChange={(x) => { majEntreprise({ devise: x.target.value }); toast(`Devise : ${x.target.value}.`); }}>{[...new Set([e.devise, ...DEVISES])].map((v) => <option key={v}>{v}</option>)}</select>
            </Field>
            <Field label="Taux de TVA (%)" aide="Utilisé par l'export comptable.">
              <input className="input tabular" disabled={!modif} defaultValue={a.tva ?? 0} key={a.tva ?? 0} inputMode="decimal"
                onBlur={(x) => { const v = Math.max(0, Math.min(40, Number(x.target.value.replace(",", ".")) || 0)); if (v !== (a.tva ?? 0)) { maj("TVA modifiée", `${v} %`, (y) => ({ ...y, tva: v })); toast(`TVA : ${v} %.`); } }} />
            </Field>
            <Field label="Début de l'exercice">
              <select className="input" disabled={!modif} value={a.debutExercice ?? 1} onChange={(x) => maj("Exercice modifié", `Début : ${MOIS[Number(x.target.value) - 1]}`, (y) => ({ ...y, debutExercice: Number(x.target.value) }))}>{MOIS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
            </Field>
            <label className="flex items-start gap-3 self-end pb-2 text-sm leading-6"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]" disabled={!modif} checked={!!a.tvaRecuperable} onChange={(x) => maj("TVA modifiée", x.target.checked ? "TVA récupérable" : "TVA non récupérable", (y) => ({ ...y, tvaRecuperable: x.target.checked }))} />Montants saisis TTC, TVA récupérable</label>
          </div>
        </Bloc>
      </div>
      <Bloc titre="Droits et vues par rôle" action={estDG && nbModifs > 0 ? <button className="btn btn-outline btn-sm" onClick={retablir}><RotateCcw />Rétablir par défaut</button> : undefined}>
        <p className="text-sm leading-6 text-muted-foreground">Chacun ne voit que ce dont il a besoin : un magasinier voit les stocks, pas les marges. Le DG garde toujours tous ses droits.{!estDG && " Seul le DG modifie ce tableau."}</p>
        <div className="scroll-x mt-4"><table className="data-table min-w-[720px]">
          <thead><tr><th>Rôle</th>{DROITS.map((x) => <th key={x.id} className="text-center"><span className="block">{x.nom}</span><span className="block text-[11px] font-normal normal-case text-muted-foreground">{x.aide}</span></th>)}</tr></thead>
          <tbody>
            <tr><td className="font-semibold">{nomRole("dg")}</td>{DROITS.map((x) => <td key={x.id} className="text-center"><Lock size={15} className="inline text-muted-foreground" aria-label="Toujours autorisé" /></td>)}</tr>
            {roles.map((r) => (
              <tr key={r}><td className="font-semibold">{nomRole(r)}</td>
                {DROITS.map((x) => {
                  const v = peut[x.id](r);
                  const change = a.droits?.[r]?.[x.id] !== undefined;
                  const bloque = r === "auditeur" && x.id === "valider";
                  return <td key={x.id} className="text-center"><span className="inline-flex items-center gap-1.5"><input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" aria-label={`${nomRole(r)} : ${x.nom}`} checked={v} disabled={!estDG || bloque} onChange={(ev) => changerDroit(r, x.id, ev.target.checked)} />{change && <span className="adp-modifie" title="Réglé par l'entreprise">modifié</span>}</span></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table></div>
      </Bloc>
    </div>
  );
}

/* ---------- Sur mesure ---------- */
function SurMesure({ d, a, modif, maj, toast }: Props) {
  const champs = a.champs ?? [];
  const reglesM = a.reglesMetier ?? [];
  const [c, setC] = useState({ fait: "depense" as FaitSurMesure, libelle: "", type: "texte" as ChampSurMesure["type"], options: "", obligatoire: false });
  const [r, setR] = useState({ nom: "", poste: "tous" as Poste | "tous", montant: "", action: "validationDG" as ActionRegle });
  const n = niveauPersonnalisation(d);
  const ajouterChamp = () => {
    const libelle = c.libelle.trim();
    if (!libelle) return toast("Donnez un nom au champ.");
    const options = c.options.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
    if (c.type === "liste" && options.length < 2) return toast("Une liste demande au moins deux choix, séparés par des virgules.");
    if (champs.some((x) => x.fait === c.fait && x.libelle.toLowerCase() === libelle.toLowerCase())) return toast("Ce champ existe déjà.");
    const champ: ChampSurMesure = { id: uid("C"), fait: c.fait, libelle, type: c.type, options: c.type === "liste" ? options : undefined, obligatoire: c.obligatoire, actif: true };
    maj("Champ sur mesure ajouté", `${FAITS_SUR_MESURE[c.fait]} · ${libelle}`, (x) => ({ ...x, champs: [...(x.champs ?? []), champ] }));
    setC({ ...c, libelle: "", options: "", obligatoire: false });
    toast(`Champ « ${libelle} » ajouté au formulaire.`);
  };
  const ajouterRegle = () => {
    const nom = r.nom.trim();
    const montant = Number(r.montant.replace(/\D/g, "")) || 0;
    if (!nom) return toast("Donnez un nom à la règle.");
    const regle: RegleMetier = { id: uid("R"), nom, poste: r.poste, montantMin: montant, action: r.action, actif: true };
    maj("Règle métier ajoutée", `${nom} : ${ACTIONS_REGLE[r.action]}`, (x) => ({ ...x, reglesMetier: [...(x.reglesMetier ?? []), regle] }));
    setR({ ...r, nom: "", montant: "" });
    toast(`Règle « ${nom} » active.`);
  };
  return (
    <div className="space-y-6">
      {n.niveau !== "standard" && <p className="adp-piege"><TriangleAlert size={18} />Le piège classique : vouloir tout adapter dès le départ rend l'outil rigide et coûteux à maintenir. Gardez le sur-mesure pour les vrais points différenciants de votre métier.</p>}
      <Bloc titre="Champs sur mesure">
        <p className="text-sm leading-6 text-muted-foreground">Ajoutez une donnée propre à votre métier : un numéro de lot, une variété, une référence client, un n° de bon interne… Elle apparaît dans le formulaire de saisie, les tableaux et les exports.</p>
        {modif && (
          <div className="mt-4 grid gap-3 rounded-lg border p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.5fr)_auto] xl:items-end">
            <Field label="Saisi dans"><select className="input" value={c.fait} onChange={(x) => setC({ ...c, fait: x.target.value as FaitSurMesure })}>{Object.entries(FAITS_SUR_MESURE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Nom du champ"><input className="input" value={c.libelle} maxLength={40} onChange={(x) => setC({ ...c, libelle: x.target.value })} placeholder="Ex. : N° de lot" /></Field>
            <Field label="Type"><select className="input" value={c.type} onChange={(x) => setC({ ...c, type: x.target.value as ChampSurMesure["type"] })}><option value="texte">Texte</option><option value="nombre">Nombre</option><option value="date">Date</option><option value="liste">Liste de choix</option></select></Field>
            {c.type === "liste" ? <Field label="Choix (séparés par des virgules)"><input className="input" value={c.options} onChange={(x) => setC({ ...c, options: x.target.value })} placeholder="Ex. : Lot A, Lot B, Lot C" /></Field>
              : <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" checked={c.obligatoire} onChange={(x) => setC({ ...c, obligatoire: x.target.checked })} />Obligatoire</label>}
            <button className="btn btn-primary" onClick={ajouterChamp}><Plus />Ajouter</button>
            {c.type === "liste" && <label className="flex items-center gap-2 text-sm sm:col-span-2 xl:col-span-5"><input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" checked={c.obligatoire} onChange={(x) => setC({ ...c, obligatoire: x.target.checked })} />Obligatoire</label>}
          </div>
        )}
        {champs.length === 0 ? <p className="mt-4 rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Aucun champ sur mesure : les formulaires restent ceux du standard.</p> : (
          <div className="scroll-x mt-4"><table className="data-table min-w-[640px]">
            <thead><tr><th>Champ</th><th>Saisi dans</th><th>Type</th><th>Obligatoire</th><th className="text-center">Actif</th>{modif && <th />}</tr></thead>
            <tbody>{champs.map((x) => (
              <tr key={x.id}>
                <td className="font-semibold">{x.libelle}{x.options && <p className="text-xs font-normal text-muted-foreground">{x.options.join(", ")}</p>}</td>
                <td className="text-sm">{FAITS_SUR_MESURE[x.fait]}</td>
                <td className="text-sm">{{ texte: "Texte", nombre: "Nombre", date: "Date", liste: "Liste" }[x.type]}</td>
                <td className="text-sm">{x.obligatoire ? "Oui" : "Non"}</td>
                <td className="text-center"><Interrupteur actif={x.actif} desactive={!modif} libelle={`Champ ${x.libelle}`} changer={(v) => maj(v ? "Champ réactivé" : "Champ désactivé", x.libelle, (y) => ({ ...y, champs: (y.champs ?? []).map((z) => (z.id === x.id ? { ...z, actif: v } : z)) }))} /></td>
                {modif && <td className="text-right"><button className="btn btn-ghost btn-sm" aria-label={`Supprimer ${x.libelle}`} onClick={() => { maj("Champ sur mesure supprimé", x.libelle, (y) => ({ ...y, champs: (y.champs ?? []).filter((z) => z.id !== x.id) })); toast("Champ supprimé. Les valeurs déjà saisies restent dans l'historique."); }}><Trash2 /></button></td>}
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Bloc>
      <Bloc titre="Règles métier">
        <p className="text-sm leading-6 text-muted-foreground">Automatisez une règle propre à votre entreprise, sans développement : « toute dépense de carburant au-delà de 200 000 exige le DG », « tout achat de sous-traitance exige un n° de facture »…</p>
        {modif && (
          <div className="mt-4 grid gap-3 rounded-lg border p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.5fr)_auto] xl:items-end">
            <Field label="Nom de la règle"><input className="input" value={r.nom} maxLength={50} onChange={(x) => setR({ ...r, nom: x.target.value })} placeholder="Ex. : Carburant surveillé" /></Field>
            <Field label="Poste concerné"><select className="input" value={r.poste} onChange={(x) => setR({ ...r, poste: x.target.value as Poste | "tous" })}><option value="tous">Tous les postes</option>{Object.entries(POSTES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label={`À partir de (${devise()})`}><input className="input tabular" inputMode="numeric" value={r.montant} onChange={(x) => setR({ ...r, montant: x.target.value })} placeholder="0 = toujours" /></Field>
            <Field label="Alors"><select className="input" value={r.action} onChange={(x) => setR({ ...r, action: x.target.value as ActionRegle })}>{Object.entries(ACTIONS_REGLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <button className="btn btn-primary" onClick={ajouterRegle}><Plus />Ajouter</button>
          </div>
        )}
        {reglesM.length === 0 ? <p className="mt-4 rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Aucune règle métier : le circuit standard s'applique.</p> : (
          <ul className="mt-4 divide-y">{reglesM.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0"><p className="font-semibold">{x.nom}</p><p className="text-sm leading-6 text-muted-foreground">Si une dépense {x.poste === "tous" ? "de tout poste" : `du poste « ${POSTES[x.poste]} »`}{x.montantMin > 0 ? ` atteint ${fcfa(x.montantMin)}` : ""}, alors {ACTIONS_REGLE[x.action]}.</p></div>
              <div className="flex items-center gap-2">
                <Interrupteur actif={x.actif} desactive={!modif} libelle={`Règle ${x.nom}`} changer={(v) => maj(v ? "Règle réactivée" : "Règle désactivée", x.nom, (y) => ({ ...y, reglesMetier: (y.reglesMetier ?? []).map((z) => (z.id === x.id ? { ...z, actif: v } : z)) }))} />
                {modif && <button className="btn btn-ghost btn-sm" aria-label={`Supprimer ${x.nom}`} onClick={() => { maj("Règle métier supprimée", x.nom, (y) => ({ ...y, reglesMetier: (y.reglesMetier ?? []).filter((z) => z.id !== x.id) })); toast("Règle supprimée."); }}><Trash2 /></button>}
              </div>
            </li>
          ))}</ul>
        )}
      </Bloc>
    </div>
  );
}

/* ---------- Intégrations ---------- */
const csv = (lignes: (string | number)[][]) => "\ufeff" + lignes.map((l) => l.map((x) => { const t = String(x); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(";")).join("\r\n");
const debutExercice = (mois: number) => { const t = new Date(); const an = t.getMonth() + 1 >= mois ? t.getFullYear() : t.getFullYear() - 1; return `${an}-${String(mois).padStart(2, "0")}-01`; };

/** Écritures comptables (journal des achats et des ventes) prêtes à importer dans un logiciel comptable */
function ecritures(d: Donnees, a: Adaptation, depuis?: string) {
  const comptes = { ...COMPTES_DEFAUT, ...a.comptes };
  const tva = a.tvaRecuperable ? a.tva ?? 0 : 0;
  const ht = (m: number) => (tva ? Math.round(m / (1 + tva / 100)) : m);
  const nomP = (id: string) => d.projets.find((p) => p.id === id)?.nom ?? "";
  const l: (string | number)[][] = [["Date", "Journal", "Compte", "Libellé", "Débit", "Crédit", "Pièce", "Projet"]];
  for (const x of d.depenses.filter((y) => y.statut === "validee" && (!depuis || y.date >= depuis))) {
    const h = ht(x.montant);
    const piece = x.numeroFacture || x.numero || x.id;
    const lib = `${x.libelle}${x.fournisseur ? ` · ${x.fournisseur}` : ""}`;
    l.push([x.date, "AC", comptes[x.poste], lib, h, "", piece, nomP(x.projetId)]);
    if (x.montant - h) l.push([x.date, "AC", "4452", `TVA récupérable · ${x.libelle}`, x.montant - h, "", piece, nomP(x.projetId)]);
    l.push([x.date, "AC", (x.regle ?? x.montant) >= x.montant ? "571" : "401", lib, "", x.montant, piece, nomP(x.projetId)]);
  }
  const tvaV = a.tva ?? 0;
  for (const x of d.recettes.filter((y) => !depuis || y.date >= depuis)) {
    const h = tvaV ? Math.round(x.montant / (1 + tvaV / 100)) : x.montant;
    l.push([x.date, "VE", "411", x.libelle, x.montant, "", x.id, nomP(x.projetId)]);
    l.push([x.date, "VE", d.entreprise.secteur === "AGRI" ? "702" : "705", x.libelle, "", h, x.id, nomP(x.projetId)]);
    if (x.montant - h) l.push([x.date, "VE", "4431", `TVA facturée · ${x.libelle}`, "", x.montant - h, x.id, nomP(x.projetId)]);
  }
  return l;
}

function Integrations({ d, a, modif, maj, toast }: Props) {
  const [periode, setPeriode] = useState<"exercice" | "tout">("exercice");
  const nomF = (ext: string) => `${d.entreprise.nom.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}-${ext}`;
  const envoyer = async (nom: string, blob: Blob) => { const r = await telecharger(nom, blob); toast(r === "ok" ? "Fichier prêt." : r === "refuse" ? "Téléchargement annulé." : "Le fichier n'a pas pu être créé."); };
  const comptes = { ...COMPTES_DEFAUT, ...a.comptes };
  const exportCompta = () => {
    const depuis = periode === "exercice" ? debutExercice(a.debutExercice ?? 1) : undefined;
    const l = ecritures(d, a, depuis);
    if (l.length < 2) return toast("Aucune écriture validée sur la période.");
    envoyer(nomF(`ecritures-${new Date().toISOString().slice(0, 10)}.csv`), new Blob([csv(l)], { type: "text/csv;charset=utf-8" }));
  };
  const exportJson = () => {
    // flux complet pour un autre logiciel : sans photos ni empreintes des codes
    const propre = JSON.stringify(d, (k, v) => (k === "photo" || k === "preuve" || k === "logo" || k === "codeHash" || k === "code" ? undefined : v), 2);
    envoyer(nomF(`flux-${new Date().toISOString().slice(0, 10)}.json`), new Blob([propre], { type: "application/json" }));
  };
  const flux: { Icone: typeof FileText; titre: string; texte: string; bouton: ReactNode }[] = [
    { Icone: FileText, titre: "Écritures comptables", texte: `Journal des achats et des ventes (comptes OHADA) au format CSV, pour Sage, Odoo ou le cabinet comptable. ${a.tvaRecuperable && a.tva ? `TVA ${a.tva} % isolée.` : "Montants sans TVA isolée."}`, bouton: <div className="flex flex-wrap gap-2"><select className="input !min-h-9 !w-auto !py-1 text-sm" value={periode} onChange={(x) => setPeriode(x.target.value as "exercice" | "tout")} aria-label="Période"><option value="exercice">Exercice en cours (dès {MOIS[(a.debutExercice ?? 1) - 1]})</option><option value="tout">Tout l'historique</option></select><button className="btn btn-primary btn-sm" disabled={!modif} onClick={exportCompta}><Download />Télécharger</button></div> },
    { Icone: FileSpreadsheet, titre: "Classeur Excel complet", texte: "Toutes les tables (projets, budget, dépenses, achats, stocks…) avec vos champs sur mesure, pour Excel ou Power BI.", bouton: <button className="btn btn-outline btn-sm" disabled={!modif} onClick={() => { const x = classeurExcel(d); envoyer(x.nom, x.blob); }}><Download />Télécharger</button> },
    { Icone: FileSpreadsheet, titre: "Archive CSV", texte: "Un fichier CSV par table, le format le plus simple à relier à un autre logiciel.", bouton: <button className="btn btn-outline btn-sm" disabled={!modif} onClick={async () => { const x = await archiveCsv(d); envoyer(x.nom, x.blob); }}><Download />Télécharger</button> },
    { Icone: FileJson, titre: "Flux JSON", texte: "Toutes les données structurées, pour un développeur ou un connecteur sur mesure (sans photos ni codes d'accès).", bouton: <button className="btn btn-outline btn-sm" disabled={!modif} onClick={exportJson}><Download />Télécharger</button> },
    { Icone: Upload, titre: "Import CSV ou Excel", texte: "Devis, chantiers, exploitations ou campagnes venant d'un autre outil.", bouton: <a className="btn btn-outline btn-sm" href="#/app/parametres"><Upload />Ouvrir l'import</a> },
    ...(moduleActif(a, "rapportJour") ? [{ Icone: Send, titre: "WhatsApp et e-mail", texte: "Rapport du jour et de la semaine envoyés aux bonnes personnes, sans clé d'API.", bouton: <a className="btn btn-outline btn-sm" href="#/app/rapport-jour"><Send />Ouvrir les rapports</a> }] : []),
  ];
  return (
    <div className="space-y-6">
      <Bloc titre="Qui fait quoi : Chronos ou un autre logiciel ?">
        <p className="text-sm leading-6 text-muted-foreground">Toutes les entreprises n'ont pas besoin que Chronos fasse tout. Gardez votre logiciel spécialisé là où il excelle et reliez-le par fichiers d'échange, ou concentrez les flux ici pour éviter les allers-retours.</p>
        <ul className="mt-4 divide-y">
          {DOMAINES.map((dm) => {
            const i = a.integrations?.[dm.id] ?? { mode: "chronos" as const };
            const m = dm.module && modulesDu(d.entreprise.secteur).some((x) => x.id === dm.module) ? MODULES.find((x) => x.id === dm.module) : undefined;
            const regler = (v: { mode: "chronos" | "externe"; logiciel?: string }) => maj("Intégration modifiée", `${dm.nom} : ${v.mode === "externe" ? `logiciel externe${v.logiciel ? ` (${v.logiciel})` : ""}` : "dans Chronos"}`, (y) => ({ ...y, integrations: { ...y.integrations, [dm.id]: v } }));
            return (
              <li key={dm.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <p className="font-semibold">{dm.nom}</p>
                  <p className="text-xs leading-5 text-muted-foreground">Par exemple : {dm.exemple}</p>
                  {m && i.mode === "externe" && moduleActif(a, m.id) && <p className="mt-1.5 text-xs leading-5">Le module « {m.nom} » reste actif. {modif && <button className="font-semibold text-primary hover:underline" onClick={() => { maj("Module retiré", m.nom, (y) => ({ ...y, modules: { ...y.modules, [m.id]: false } })); toast(`${m.nom} retiré du menu.`); }}>Le retirer</button>}</p>}
                  {m && i.mode === "chronos" && !moduleActif(a, m.id) && <p className="mt-1.5 text-xs leading-5">Le module « {m.nom} » est retiré. {modif && <button className="font-semibold text-primary hover:underline" onClick={() => { maj("Module activé", m.nom, (y) => ({ ...y, modules: { ...y.modules, [m.id]: true } })); toast(`${m.nom} activé.`); }}>Le réactiver</button>}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="adp-segment" role="radiogroup" aria-label={dm.nom}>
                    <button role="radio" aria-checked={i.mode === "chronos"} className={i.mode === "chronos" ? "actif" : ""} disabled={!modif} onClick={() => regler({ mode: "chronos" })}>Dans Chronos</button>
                    <button role="radio" aria-checked={i.mode === "externe"} className={i.mode === "externe" ? "actif" : ""} disabled={!modif} onClick={() => regler({ mode: "externe", logiciel: i.logiciel })}>Autre logiciel</button>
                  </div>
                  {i.mode === "externe" && <input className="input !min-h-9 !w-44 !py-1 text-sm" disabled={!modif} defaultValue={i.logiciel ?? ""} key={i.logiciel ?? ""} placeholder="Nom du logiciel" aria-label={`Logiciel utilisé pour ${dm.nom}`} onBlur={(x) => x.target.value.trim() !== (i.logiciel ?? "") && regler({ mode: "externe", logiciel: x.target.value.trim() || undefined })} />}
                </div>
              </li>
            );
          })}
        </ul>
      </Bloc>
      <Bloc titre="Connecteurs et fichiers d'échange">
        <div className="grid gap-4 md:grid-cols-2">
          {flux.map(({ Icone, titre, texte, bouton }) => (
            <div key={titre} className="flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex gap-3"><span className="dialog-icon shrink-0"><Icone size={19} /></span><div className="min-w-0"><p className="font-semibold">{titre}</p><p className="text-sm leading-6 text-muted-foreground">{texte}</p></div></div>
              <div className="mt-auto">{bouton}</div>
            </div>
          ))}
        </div>
        {!modif && <p className="mt-3 text-xs text-muted-foreground">Les exports complets sont réservés au DG et au contrôleur de gestion.</p>}
      </Bloc>
      <Bloc titre="Comptes utilisés pour l'export comptable">
        <p className="text-sm leading-6 text-muted-foreground">Chaque poste de dépense correspond à un compte de charge du plan OHADA. Contreparties : 571 (caisse) si la dépense est payée sur place, 401 (fournisseurs) sinon ; ventes en 411 et {d.entreprise.secteur === "AGRI" ? "702" : "705"}.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(POSTES) as Poste[]).map((p) => (
            <Field key={p} label={POSTES[p]}><input className="input tabular" disabled={!modif} defaultValue={comptes[p]} key={comptes[p]} inputMode="numeric" maxLength={8}
              onBlur={(x) => { const v = x.target.value.replace(/\D/g, ""); if (v && v !== comptes[p]) { maj("Compte comptable modifié", `${POSTES[p]} → ${v}`, (y) => ({ ...y, comptes: { ...y.comptes, [p]: v } })); toast(`${POSTES[p]} : compte ${v}.`); } }} /></Field>
          ))}
        </div>
      </Bloc>
    </div>
  );
}

/* ---------- Plusieurs entreprises ---------- */
function Groupe({ d, a, estDG, maj, toast }: Props) {
  const { moi, profils, donneesProfil, partagerFournisseurs } = useStore();
  const g = a.groupe ?? { mode: "dedie" as const };
  const autres = profils.filter((p) => p.id !== d.entreprise.id);
  const filiales = (g.filiales ?? []).filter((id) => autres.some((p) => p.id === id));
  const voir = !!moi && peut.voirMarge(moi.role);
  const lignes = [d.entreprise.id, ...filiales].map((id) => {
    const dd = id === d.entreprise.id ? d : donneesProfil(id);
    if (!dd) return null;
    const actifs = dd.projets.filter((p) => p.statut === "actif");
    const k = actifs.map((p) => indicateurs(dd, p, dd.entreprise));
    const somme = (f: (x: (typeof k)[number]) => number) => k.reduce((s, x) => s + f(x), 0);
    return { id, nom: dd.entreprise.nom, secteur: dd.entreprise.secteur, devise: dd.entreprise.devise, projets: actifs.length, budget: somme((x) => x.budget), reel: somme((x) => x.reel), ca: somme((x) => x.chiffreAffaires), marge: somme((x) => x.margeTerminaison) };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const memeDevise = lignes.every((l) => l.devise === d.entreprise.devise);
  const f = (n: number, dev: string) => `${Math.round(n).toLocaleString("fr-FR").replace(/\u202f| /g, "\u00a0")}\u00a0${dev}`;
  const choisirMode = (mode: "dedie" | "groupe") => { maj("Organisation modifiée", mode === "groupe" ? "Groupe multi-filiales" : "Une instance par entreprise", (y) => ({ ...y, groupe: { ...y.groupe, mode } })); };
  const basculerFiliale = (id: string, v: boolean) => maj(v ? "Filiale rattachée" : "Filiale détachée", autres.find((p) => p.id === id)?.nom ?? id, (y) => ({ ...y, groupe: { ...(y.groupe ?? { mode: "groupe" }), filiales: v ? [...new Set([...(y.groupe?.filiales ?? []), id])] : (y.groupe?.filiales ?? []).filter((x) => x !== id) } }));
  const nbFrs = (d.fournisseurs ?? []).filter((x) => x.actif).length;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {([["dedie", "Une instance par entreprise", "Chaque société a son propre espace, paramétré à son rythme : ses règles, ses utilisateurs, ses modules. Rien n'est partagé."], ["groupe", "Groupe multi-filiales", "Un référentiel commun (fournisseurs) et une vue consolidée, tout en gardant cloisonnés les écritures, les stocks et les accès de chaque filiale."]] as const).map(([id, titre, texte]) => (
          <button key={id} type="button" disabled={!estDG} onClick={() => choisirMode(id)} aria-pressed={g.mode === id} className={`coverage-tile flex flex-col items-start gap-2 p-5 text-left ${g.mode === id ? "!border-primary" : ""}`}>
            <span className="flex w-full items-center justify-between gap-2"><span className="text-base font-bold">{titre}</span>{g.mode === id && <CircleCheck size={20} className="text-primary" />}</span>
            <span className="text-sm leading-6 text-muted-foreground">{texte}</span>
          </button>
        ))}
      </div>
      {!estDG && <p className="text-xs text-muted-foreground">Seul le DG choisit l'organisation et rattache des filiales.</p>}
      {g.mode === "groupe" && (
        <>
          <Bloc titre="Composition du groupe">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
              <Field label="Nom du groupe"><input className="input" disabled={!estDG} defaultValue={g.nom ?? ""} key={g.nom ?? ""} placeholder="Ex. : Groupe Nkoa" onBlur={(x) => x.target.value.trim() !== (g.nom ?? "") && maj("Groupe renommé", x.target.value.trim(), (y) => ({ ...y, groupe: { ...(y.groupe ?? { mode: "groupe" }), nom: x.target.value.trim() } }))} /></Field>
              <div>
                <p className="text-sm font-semibold">Filiales rattachées <span className="font-normal text-muted-foreground">(entreprises enregistrées sur cet appareil)</span></p>
                {autres.length === 0 ? <p className="mt-2 rounded-md border border-dashed px-4 py-5 text-sm text-muted-foreground">Aucune autre entreprise sur cet appareil. Créez le profil de chaque filiale depuis la page d'accueil, puis rattachez-la ici.</p> : (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">{autres.map((p) => (
                    <label key={p.id} className="flex items-start gap-3 rounded-md border p-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--primary)]" disabled={!estDG} checked={filiales.includes(p.id)} onChange={(x) => basculerFiliale(p.id, x.target.checked)} /><span className="min-w-0"><span className="block font-semibold">{p.nom}</span><span className="block text-xs text-muted-foreground">{p.secteur === "AGRI" ? "Agriculture" : "BTP"} · {p.ville}{p.demo ? " · démonstration" : ""}</span></span></label>
                  ))}</div>
                )}
              </div>
            </div>
          </Bloc>
          {voir && (
            <Bloc titre={`Vue consolidée${g.nom ? ` · ${g.nom}` : ""}`}>
              <div className="scroll-x"><table className="data-table min-w-[760px]">
                <thead><tr><th>Entreprise</th><th>Domaine</th><th className="text-right">Projets actifs</th><th className="text-right">Budget</th><th className="text-right">Dépensé (validé)</th><th className="text-right">Chiffre d'affaires</th><th className="text-right">Marge à terminaison</th></tr></thead>
                <tbody>{lignes.map((l) => (
                  <tr key={l.id}><td className="font-semibold">{l.nom}{l.id === d.entreprise.id && <span className="ml-2 text-xs font-normal text-muted-foreground">(ouverte)</span>}</td><td className="text-sm">{l.secteur === "AGRI" ? "Agriculture" : "BTP"}</td><td className="text-right tabular">{l.projets}</td><td className="text-right tabular">{f(l.budget, l.devise)}</td><td className="text-right tabular">{f(l.reel, l.devise)}</td><td className="text-right tabular">{f(l.ca, l.devise)}</td><td className={`text-right font-semibold tabular ${l.marge < 0 ? "text-destructive" : "text-success"}`}>{f(l.marge, l.devise)}</td></tr>
                ))}
                {lignes.length > 1 && memeDevise && (() => { const t = (k: "budget" | "reel" | "ca" | "marge") => lignes.reduce((s, l) => s + l[k], 0); return <tr className="font-bold"><td>Total du groupe</td><td /><td className="text-right tabular">{lignes.reduce((s, l) => s + l.projets, 0)}</td><td className="text-right tabular">{f(t("budget"), d.entreprise.devise)}</td><td className="text-right tabular">{f(t("reel"), d.entreprise.devise)}</td><td className="text-right tabular">{f(t("ca"), d.entreprise.devise)}</td><td className={`text-right tabular ${t("marge") < 0 ? "text-destructive" : "text-success"}`}>{f(t("marge"), d.entreprise.devise)}</td></tr>; })()}
                </tbody>
              </table></div>
              {lignes.length > 1 && !memeDevise && <p className="mt-3 text-xs text-muted-foreground">Les filiales n'utilisent pas toutes la même devise : pas de total consolidé sans taux de conversion.</p>}
            </Bloc>
          )}
          <Bloc titre="Référentiel commun">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">Partagez votre liste de {nbFrs} fournisseur{nbFrs > 1 ? "s" : ""} actif{nbFrs > 1 ? "s" : ""} avec les filiales rattachées. Les fournisseurs déjà présents ne sont pas dupliqués ; les notes d'évaluation restent propres à chaque filiale.</p>
              <button className="btn btn-primary" disabled={!estDG || !filiales.length || !nbFrs} onClick={() => { const n = partagerFournisseurs(filiales); toast(n ? `${n} fournisseur${n > 1 ? "s" : ""} copié${n > 1 ? "s" : ""} vers les filiales.` : "Les filiales ont déjà tous vos fournisseurs."); }}><Share2 />Partager les fournisseurs</button>
            </div>
          </Bloc>
        </>
      )}
      <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><Check size={14} className="mt-0.5 shrink-0" />Dans les deux cas, chaque entreprise garde ses propres utilisateurs, ses codes et son journal d'audit.</p>
    </div>
  );
}
