// Choix de la catégorie agricole (liste + saisie libre) et éditeur des listes de la filière
import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Plus, Sprout, Trash2, X, Wheat } from "lucide-react";
import { Dialog, Panel, useToast } from "./ui";
import { useStore } from "@/lib/store";
import { projetsVisibles } from "@/lib/perm";
import { devise } from "@/lib/calc";
import { CATALOGUE, MODELES, ORDRE_MODELES, calculerIndicateur, construireFiliere, detecterModele, filiereDe, indicateurPermis, pctEtapes, perimetre, type Filiere, type IdIndicateur, type ModeleFiliere, type Stade, type ValeurIndicateur } from "@/lib/filiere";

const SUGGESTIONS = ["Palmeraie et bananier plantain", "Pépinière agricole", "Poivre de Penja", "Cacao et café", "Maïs et manioc", "Tomate et piment", "Ananas", "Hévéaculture", "Riziculture", "Cultures et élevage de volailles"];

/** Champ hybride : une catégorie de la liste, ou la saisie libre de l'exploitant */
export function ChoixFiliere({ categorie, changer, idListe = "filieres-suggestions" }: { categorie: string; changer: (categorie: string, modele: ModeleFiliere) => void; idListe?: string }) {
  const [libre, setLibre] = useState(() => !!categorie && !ORDRE_MODELES.some((m) => MODELES[m].nom === categorie));
  const choisi = ORDRE_MODELES.find((m) => MODELES[m].nom === categorie);
  const modele = detecterModele(categorie);
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Catégorie d'agriculture">
        {ORDRE_MODELES.map((m) => {
          const on = m === "autre" ? libre : choisi === m && !libre;
          return (
            <button key={m} type="button" role="radio" aria-checked={on} className={`coverage-tile flex items-start gap-3 p-3 text-left ${on ? "is-selected" : ""}`}
              onClick={() => { if (m === "autre") { setLibre(true); changer("", "autre"); setTimeout(() => document.getElementById("saisie-filiere")?.focus(), 30); } else { setLibre(false); changer(MODELES[m].nom, m); } }}>
              {m === "autre" ? <Plus size={18} className="mt-0.5 shrink-0 text-primary" /> : <Sprout size={18} className="mt-0.5 shrink-0 text-success" />}
              <span className="min-w-0"><span className="block text-sm font-semibold leading-snug">{m === "autre" ? "Autre : je saisis ma filière" : MODELES[m].nom}</span><span className="block text-xs leading-5 text-muted-foreground">{MODELES[m].exemples}</span></span>
            </button>
          );
        })}
      </div>
      {libre && (
        <label className="field">
          <span>Votre catégorie, telle que vous la nommez</span>
          <input id="saisie-filiere" className="input" list={idListe} value={categorie} onChange={(e) => changer(e.target.value, detecterModele(e.target.value))} placeholder="Ex. : Palmeraie et bananier plantain, Pépinière agricole, Poivre de Penja" />
          <datalist id={idListe}>{[...ORDRE_MODELES.filter((m) => m !== "autre").map((m) => MODELES[m].nom), ...SUGGESTIONS].map((x) => <option key={x} value={x} />)}</datalist>
          {categorie.trim() && <small className="font-medium text-muted-foreground">Listes de départ reprises du modèle « {MODELES[modele].nom} ». Vous les ajusterez à votre activité.</small>}
        </label>
      )}
    </div>
  );
}

/** Ce que l'application prépare pour la filière choisie */
export function ApercuFiliere({ f }: { f: Filiere }) {
  const ind = f.indicateurs.map((i) => CATALOGUE[i].nom);
  return (
    <div className="rounded-xl border bg-[color-mix(in_oklch,var(--success)_6%,var(--card))] p-4">
      <p className="flex items-center gap-2 text-sm font-bold"><Wheat size={16} className="text-success" />L'application prépare pour « {f.categorie} »</p>
      <dl className="mt-3 grid gap-2.5 text-sm leading-6">
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Unités</dt><dd className="flex flex-wrap gap-1.5 pt-1">{f.unites.map((u) => <span key={u} className="tag">{u}</span>)}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Étapes de culture</dt><dd>{f.stades.map((s) => s.stade).join(" → ")}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Travaux de terrain</dt><dd>{f.travaux.join(", ")}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Indicateurs mis en avant</dt><dd>{ind.join(", ")}</dd></div>
      </dl>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">Tout reste modifiable à tout moment dans Paramètres › Filière et listes.</p>
    </div>
  );
}

// ───────────────────────── Éditeur des listes (Paramètres) ─────────────────────────
function Puces({ titre, aide, valeurs, changer, placeholder, actif }: { titre: string; aide: string; valeurs: string[]; changer: (v: string[]) => void; placeholder: string; actif: boolean }) {
  const [x, setX] = useState("");
  const ajouter = () => { const t = x.trim(); if (!t || valeurs.some((v) => v.toLowerCase() === t.toLowerCase())) return setX(""); changer([...valeurs, t]); setX(""); };
  return (
    <div>
      <p className="text-sm font-bold">{titre}</p>
      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{aide}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {valeurs.map((v) => <span key={v} className="tag inline-flex items-center gap-1.5 py-1">{v}{actif && <button type="button" className="rounded-full p-0.5 hover:bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)]" onClick={() => changer(valeurs.filter((y) => y !== v))} aria-label={`Retirer ${v}`}><X size={13} /></button>}</span>)}
      </div>
      {actif && <div className="mt-2 flex gap-2"><input className="input min-h-9 py-1.5 text-sm" value={x} onChange={(e) => setX(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouter(); } }} placeholder={placeholder} /><button type="button" className="btn btn-outline btn-sm" onClick={ajouter}><Plus />Ajouter</button></div>}
    </div>
  );
}

export function EditeurFiliere({ f, changer, actif }: { f: Filiere; changer: (f: Filiere) => void; actif: boolean }) {
  // ajouter, retirer ou déplacer une étape recalcule les pourcentages ; renommer ou cocher « Récolte » les garde
  const majStades = (l: Stade[]) => { const p = pctEtapes(l.length); changer({ ...f, stades: l.map((s, i) => ({ ...s, pct: p[i] })) }); };
  const majSansRecalcul = (l: Stade[]) => changer({ ...f, stades: l });
  const deplacer = (i: number, k: number) => { const l = [...f.stades]; const [x] = l.splice(i, 1); l.splice(i + k, 0, x); majStades(l); };
  const ind = Object.keys(CATALOGUE) as IdIndicateur[];
  return (
    <div className="grid gap-6">
      <Puces titre="Unités de mesure et de récolte" aide="Proposées dans le magasin, les contrats de prestation et les ventes." valeurs={f.unites} changer={(unites) => changer({ ...f, unites })} placeholder="Ex. : cageots, cabosses, fûts" actif={actif} />
      <div>
        <p className="text-sm font-bold">Étapes de culture</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">Proposées au chef d'équipe quand il déclare l'avancement. Cochez les étapes où il saisit les quantités récoltées. L'avancement de chaque étape se calcule selon son rang.</p>
        <div className="mt-2 grid gap-2">
          {f.stades.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold tabular">{i + 1}</span>
              <input className="input min-h-9 min-w-[12rem] flex-1 py-1.5 text-sm" disabled={!actif} value={s.stade} onChange={(e) => majSansRecalcul(f.stades.map((y, j) => (j === i ? { ...y, stade: e.target.value } : y)))} aria-label={`Étape ${i + 1}`} />
              <span className="tag tabular">{s.pct} %</span>
              <label className="flex items-center gap-1.5 text-xs font-semibold"><input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" disabled={!actif} checked={!!s.recolte} onChange={(e) => majSansRecalcul(f.stades.map((y, j) => (j === i ? { ...y, recolte: e.target.checked || undefined } : y)))} />Récolte</label>
              {actif && <div className="flex gap-1">
                <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={i === 0} onClick={() => deplacer(i, -1)} aria-label="Monter"><ArrowUp /></button>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={i === f.stades.length - 1} onClick={() => deplacer(i, 1)} aria-label="Descendre"><ArrowDown /></button>
                <button type="button" className="btn btn-ghost btn-icon btn-sm text-destructive" disabled={f.stades.length <= 2} onClick={() => majStades(f.stades.filter((_, j) => j !== i))} aria-label="Retirer"><Trash2 /></button>
              </div>}
            </div>
          ))}
          {actif && <button type="button" className="btn btn-outline btn-sm justify-self-start" onClick={() => majStades([...f.stades, { stade: "Nouvelle étape", pct: 100 }])}><Plus />Ajouter une étape</button>}
        </div>
      </div>
      <Puces titre="Travaux de terrain" aide="Proposés au pointage, au barème des tâches, à la fiche des ouvriers et aux contrats de prestation." valeurs={f.travaux} changer={(travaux) => changer({ ...f, travaux })} placeholder="Ex. : coupe des régimes" actif={actif} />
      <div>
        <p className="text-sm font-bold">Indicateurs mis en avant</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">Affichés sur la vue d'ensemble. Quatre au plus : le juste nécessaire pour décider.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {ind.map((k) => {
            const on = f.indicateurs.includes(k), plein = !on && f.indicateurs.length >= 4;
            return (
              <label key={k} className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-sm ${on ? "border-primary bg-[color-mix(in_oklch,var(--primary)_6%,var(--card))]" : ""} ${plein ? "opacity-60" : ""}`}>
                <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]" disabled={!actif || plein} checked={on} onChange={() => changer({ ...f, indicateurs: on ? f.indicateurs.filter((y) => y !== k) : [...f.indicateurs, k] })} />
                <span><b className="block leading-snug">{CATALOGUE[k].nom}</b><span className="text-xs leading-5 text-muted-foreground">{CATALOGUE[k].aide}</span></span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}


// ───────────────────────── Indicateurs de la filière (vue d'ensemble) ─────────────────────────
export function IndicateursFiliere() {
  const { d, moi } = useStore();
  const [det, setDet] = useState<ValeurIndicateur | null>(null);
  if (!d || !moi || d.entreprise.secteur !== "AGRI") return null;
  const f = filiereDe(d);
  const r = moi.role;
  const ids = f.indicateurs.filter((i) => indicateurPermis(i, r)).slice(0, 4);
  if (!ids.length) return null;
  const projets = perimetre(projetsVisibles(moi, d.projets));
  const vals = ids.map((i) => calculerIndicateur(d, i, projets, devise()));
  const reglable = r === "dg" || r === "controleur";
  return (
    <Panel titre={<span className="flex flex-wrap items-center gap-2"><Wheat size={17} className="text-success" />Indicateurs de la filière<span className="tag">{f.precisee ? f.categorie : "Filière non précisée"}</span></span>}
      action={reglable ? <a href="#/app/parametres" className="btn btn-ghost btn-sm">{f.precisee ? "Modifier la filière" : "Préciser la filière"}<ArrowRight /></a> : undefined}>
      <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
        {vals.map((x) => (
          <button key={x.id} type="button" className="metric-card text-left transition hover:-translate-y-0.5" onClick={() => setDet(x)} title="Voir le détail par parcelle">
            <p className="eyebrow">{x.nom}</p>
            <p className={`kpi-value tabular mt-3 ${x.ton === "perte" ? "text-destructive" : x.ton === "gain" ? "text-success" : ""}`}>{x.valeur}<span className="ml-1.5 text-base font-semibold">{x.valeur !== "—" ? x.unite : ""}</span></p>
            <p className="kpi-sub">{x.note}</p>
          </button>
        ))}
      </div>
      <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Campagnes en cours et campagnes terminées depuis moins d'un an, conduites sur les parcelles de l'exploitation. Cliquez sur un indicateur pour le détail par parcelle.</p>
      <Dialog ouvert={!!det} fermer={() => setDet(null)} large icone={Wheat} titre={det ? `${det.nom} · ${det.valeur} ${det.valeur !== "—" ? det.unite : ""}` : ""} sousTitre={det ? `${CATALOGUE[det.id].aide}. ${det.note.charAt(0).toUpperCase() + det.note.slice(1)}.` : undefined}>
        {det && (det.lignes.length ? (
          <div className="scroll-x"><table className="data-table"><thead><tr>{det.colonnes.filter(Boolean).map((c, i) => <th key={c} className={i ? "text-right" : ""}>{c}</th>)}</tr></thead>
            <tbody>{det.lignes.map((l, i) => <tr key={i}><td className="font-semibold">{l.libelle}</td><td className="num">{l.valeur}</td>{det.colonnes[2] && <td className="num">{l.detail ?? "—"}</td>}</tr>)}</tbody></table></div>
        ) : <p className="py-6 text-center text-sm text-muted-foreground">Pas encore de donnée pour cet indicateur sur la période.</p>)}
      </Dialog>
    </Panel>
  );
}

// ───────────────────────── Paramètres › Filière et listes ─────────────────────────
export function ReglagesFiliere() {
  const { d, moi, lectureSeule, majEntreprise } = useStore();
  const toast = useToast();
  const [brouillon, setBrouillon] = useState<Filiere | null>(null);
  const [changerCat, setChangerCat] = useState(false);
  const [cat, setCat] = useState<{ categorie: string; modele: ModeleFiliere } | null>(null);
  const [repartir, setRepartir] = useState(false);
  if (!d || !moi || d.entreprise.secteur !== "AGRI") return null;
  const actuelle = filiereDe(d);
  const { precisee, ...sansDrapeau } = actuelle; void precisee;
  const f = brouillon ?? sansDrapeau;
  const actif = (moi.role === "dg" || moi.role === "controleur") && !lectureSeule;
  const modifie = brouillon !== null && JSON.stringify(brouillon) !== JSON.stringify(sansDrapeau);
  const enregistrer = () => {
    if (!brouillon) return;
    const propre: Filiere = { ...brouillon, categorie: brouillon.categorie.trim() || MODELES[brouillon.modele].nom, stades: brouillon.stades.map((s) => ({ ...s, stade: s.stade.trim() })).filter((s) => s.stade) };
    if (propre.stades.length < 2) return toast("Gardez au moins deux étapes de culture.");
    if (!propre.stades.some((s) => s.recolte)) return toast("Cochez au moins une étape où la récolte est saisie.");
    majEntreprise({ filiere: propre }); setBrouillon(null); toast("Filière et listes enregistrées.");
  };
  const appliquerCategorie = () => {
    if (!cat?.categorie.trim()) return toast("Choisissez ou saisissez une catégorie.");
    setBrouillon({ ...f, categorie: cat.categorie.trim(), modele: cat.modele }); setChangerCat(false); setCat(null);
  };
  return (
    <Panel className="xl:col-span-2" titre={<span className="flex flex-wrap items-center gap-2"><Wheat size={17} />Filière et listes de l'exploitation<span className="tag">{f.categorie}</span></span>}
      action={actif ? <div className="flex flex-wrap gap-2">
        {modifie && <button className="btn btn-outline btn-sm" onClick={() => setBrouillon(null)}>Annuler</button>}
        {modifie && <button className="btn btn-primary btn-sm" onClick={enregistrer}>Enregistrer</button>}
        {!modifie && <button className="btn btn-outline btn-sm" onClick={() => { setCat({ categorie: f.categorie, modele: f.modele }); setChangerCat(true); }}>Changer de catégorie</button>}
      </div> : undefined}>
      <div className="grid gap-6 p-5">
        {!actuelle.precisee && <p className="rounded-lg bg-[color-mix(in_oklch,var(--accent)_14%,var(--card))] px-3 py-2.5 text-sm leading-6">La filière de l'exploitation n'a pas encore été précisée : l'application utilise les listes des cultures vivrières. Choisissez votre catégorie pour adapter les étapes, les travaux et les indicateurs.</p>}
        <div className="flex flex-wrap items-center gap-2 text-sm leading-6 text-muted-foreground">
          <span>Listes de départ : modèle « {MODELES[f.modele].nom} ».</span>
          {actif && <button className="font-semibold text-primary hover:underline" onClick={() => setRepartir(true)}>Repartir des listes de ce modèle</button>}
        </div>
        <EditeurFiliere f={f} changer={setBrouillon} actif={actif} />
        {!actif && <p className="text-xs text-muted-foreground">Seuls l'exploitant et le contrôleur de gestion peuvent modifier la filière et ses listes.</p>}
        {modifie && <p className="text-xs leading-5 text-muted-foreground">Les avancements déjà déclarés gardent leur étape et leur pourcentage. Pensez à enregistrer vos changements.</p>}
      </div>
      <Dialog ouvert={changerCat} fermer={() => setChangerCat(false)} large icone={Sprout} titre="Changer la catégorie d'agriculture" sousTitre="Le nom change tout de suite. Vos listes actuelles sont gardées : utilisez « Repartir des listes de ce modèle » si vous voulez celles de la nouvelle catégorie."
        pied={<><button className="btn btn-outline" onClick={() => setChangerCat(false)}>Annuler</button><button className="btn btn-primary" onClick={appliquerCategorie}>Valider la catégorie</button></>}>
        {cat && <ChoixFiliere idListe="filieres-parametres" categorie={cat.categorie} changer={(categorie, modele) => setCat({ categorie, modele })} />}
      </Dialog>
      <Dialog ouvert={repartir} fermer={() => setRepartir(false)} icone={Sprout} titre={`Repartir des listes « ${MODELES[f.modele].nom} » ?`} sousTitre="Les unités, les étapes, les travaux et les indicateurs sont remplacés par ceux du modèle. Le nom de votre catégorie est gardé. Rien n'est enregistré avant que vous cliquiez sur « Enregistrer »."
        pied={<><button className="btn btn-outline" onClick={() => setRepartir(false)}>Annuler</button><button className="btn btn-primary" onClick={() => { const m = construireFiliere(f.categorie, f.modele); setBrouillon({ ...m, categorie: f.categorie }); setRepartir(false); }}>Reprendre le modèle</button></>}>
        <ApercuFiliere f={construireFiliere(f.categorie, f.modele)} />
      </Dialog>
    </Panel>
  );
}
