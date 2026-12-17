// Mode « Présenter » : un employé prépare en quelques clics une présentation des données de son entreprise,
// la projette en plein écran (notes de l'orateur, horloge) et la télécharge en PowerPoint ou en PDF.
import { useCoucheRetour } from "@/lib/router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, FileText, Maximize, Minimize, NotebookText, Presentation as IconePresenter, X, Play } from "lucide-react";
import "@/presentation.css";
import { Dialog, Field, useToast } from "./ui";
import { useStore } from "@/lib/store";
import { projetsVisibles } from "@/lib/perm";
import { voc } from "@/lib/vocab";
import { telecharger } from "@/lib/telecharger";
import { construire, nomRubrique, optionsParDefaut, PUBLICS, rubriquesParDefaut, rubriquesPermises, ORDRE, type Bloc, type Diapo, type OptionsPresentation, type Presentation, type Public, type Ton } from "@/lib/presentation";

const ton = (t?: Ton) => (t === "gain" ? "pz-gain" : t === "perte" ? "pz-perte" : t === "alerte" ? "pz-alerte" : "");
const nomFichier = (p: Presentation, ext: string) => `${p.titre} - ${p.entreprise} - ${p.date}`.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim() + "." + ext;

// ───────────────────────── Rendu d'une diapositive ─────────────────────────
function Marque({ pres }: { pres: Presentation }) {
  return pres.logo ? <img className="pzd-logo" src={pres.logo} alt={`Logo ${pres.entreprise}`} /> : <span className="pzd-initiale" aria-hidden="true">{pres.entreprise.trim().charAt(0).toUpperCase()}</span>;
}

function BlocVue({ b, compact = false }: { b: Bloc; compact?: boolean }) {
  switch (b.t) {
    case "chiffres": {
      const n = b.items.length, cols = n === 4 ? 2 : Math.min(3, n);
      return (
        <div className="pzb-chiffres" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {b.items.map((x, i) => (
            <div key={i} className="pzb-chiffre pzd-monte" style={{ "--i": i } as CSSProperties}>
              <p className="pzb-etiq">{x.label}</p>
              <div className="pzb-valeur"><span className={`pzb-nombre ${ton(x.ton)}`}>{x.valeur}</span>{x.unite && <span className={`pzb-unite ${ton(x.ton)}`}>{x.unite}</span>}</div>
              {x.note && <p className="pzb-note">{x.note}</p>}
            </div>
          ))}
        </div>
      );
    }
    case "tableau":
      return (
        <div className="pzd-monte">
          <table className="pzb-tableau">
            <colgroup>{b.colonnes.map((_, i) => <col key={i} style={b.largeurs ? { width: `${b.largeurs[i]}%` } : undefined} />)}</colgroup>
            <thead><tr>{b.colonnes.map((c, i) => <th key={i} className={b.droite?.includes(i) ? "pz-d" : ""}>{c}</th>)}</tr></thead>
            <tbody>{b.lignes.map((l, j) => <tr key={j}>{l.map((c, i) => <td key={i} className={`${b.droite?.includes(i) ? "pz-d" : ""} ${ton(c.ton)} ${c.v === "à compléter" ? "pz-alerte" : ""}`}>{c.v === "à compléter" ? <i>à compléter</i> : c.v}</td>)}</tr>)}</tbody>
          </table>
          {b.note && <p className="pzb-note-tab">{b.note}</p>}
        </div>
      );
    case "barres": {
      const vals = b.items.map((x) => x.valeur).concat(b.ref ? [b.ref.valeur] : []);
      const max = Math.max(0, ...vals) * 1.12 || 1, min = Math.min(0, ...vals) * 1.12;
      const plage = max - min || 1, y = (v: number) => ((max - v) / plage) * 100; // % depuis le haut
      return (
        <div className="pzb-barres pzd-monte">
          <p className="pzb-barres-titre">{b.titre}</p>
          <div className="pzb-piste">
            {min < 0 && <div className="pzb-zero" style={{ top: `${y(0)}%` }} />}
            {b.ref && b.ref.valeur !== 0 && <div className="pzb-ref" style={{ top: `${y(b.ref.valeur)}%` }}><span>{b.ref.label}</span></div>}
            {b.items.map((x, i) => {
              const neg = x.valeur < 0, haut = y(Math.max(0, x.valeur)), bas = y(Math.min(0, x.valeur));
              return (
                <div key={i} className="pzb-col">
                  <div className={`pzb-barre ${neg ? "pzb-neg" : ""} pz-ton-${x.ton ?? "neutre"}`} style={{ top: `${haut}%`, height: `${Math.max(0.6, bas - haut)}%`, "--i": i } as CSSProperties} />
                  <div className={`pzb-val ${ton(x.ton)}`} style={neg ? { top: `calc(${bas}% + 8px)` } : { top: `calc(${haut}% - 38px)` }}>{x.affiche}</div>
                </div>
              );
            })}
          </div>
          <div className="pzb-etiquettes">{b.items.map((x, i) => <div key={i}>{x.label}{x.sous && <small>{x.sous}</small>}</div>)}</div>
        </div>
      );
    }
    case "frise": {
      const t0 = new Date(b.debut + "T12:00").getTime(), t1 = new Date(b.fin + "T12:00").getTime(), span = t1 - t0 || 1;
      const pos = (s: string) => Math.min(100, Math.max(0, ((new Date(s + "T12:00").getTime() - t0) / span) * 100));
      const dates: Date[] = []; const c = new Date(b.debut + "T12:00");
      while (c.getTime() < t1 && dates.length < 24) { dates.push(new Date(c)); c.setMonth(c.getMonth() + 1); }
      const pas = dates.length > 12 ? 2 : 1; // au-delà d'un an, un mois sur deux est nommé pour rester lisible
      let anneeVue = 0;
      const mois = dates.map((x, i) => { if (i % pas) return ""; const an = x.getFullYear(); const t = x.toLocaleDateString("fr-FR", { month: "short" }) + (an !== anneeVue ? ` ${an}` : ""); anneeVue = an; return t; });
      const jour = pos(b.aujourdhui), dansLaFrise = b.aujourdhui >= b.debut && b.aujourdhui <= b.fin;
      return (
        <div className="pzb-frise pzd-monte">
          <div className="pzb-mois">{mois.map((m, i) => <div key={i}>{m}</div>)}</div>
          <div className="pzb-frise-corps">
            {b.lignes.map((l, i) => (
              <div key={i} className="pzb-ligne">
                <div className="pzb-lib"><b>{l.label}</b><small className={ton(l.ton)}>{l.sous}</small></div>
                <div className="pzb-rail">
                  <div className={`pzb-segment ${l.termine ? "pzb-fini" : ""} pz-ton-${l.ton ?? "neutre"}`} style={{ left: `${pos(l.debut)}%`, width: `${Math.max(1, pos(l.fin) - pos(l.debut))}%`, "--i": i } as CSSProperties} />
                  {dansLaFrise && <div className="pzb-jour" style={{ left: `${jour}%` }}>{i === b.lignes.length - 1 && <span>aujourd'hui</span>}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }
    case "cartes": {
      const cols = b.colonnes ?? Math.min(4, b.items.length);
      return (
        <div className="pzb-cartes" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: compact ? 16 : 24 }}>
          {b.items.map((x, i) => (
            <div key={i} className={`pzb-carte pz-ton-${x.ton ?? "neutre"} pzd-monte`} style={{ "--i": i, ...(compact ? { padding: "20px 24px 20px 30px", gap: 6 } : {}) } as CSSProperties}>
              <h3 style={compact ? { fontSize: 24 } : undefined}>{x.titre}</h3>
              {x.valeur && <p className={`pzb-cval ${ton(x.ton)}`} style={compact ? { fontSize: 40 } : undefined}>{x.valeur}</p>}
              <p style={compact ? { fontSize: 22, lineHeight: 1.35 } : undefined}>{x.texte}</p>
              {x.detail && <p className={`pzb-detail ${ton(x.ton)}`} style={compact ? { fontSize: 22, lineHeight: 1.35 } : undefined}>{x.detail}</p>}
            </div>
          ))}
        </div>
      );
    }
    case "repartition": {
      const tot = b.items.reduce((t, x) => t + x.valeur, 0) || 1;
      return (
        <div className="pzb-rep pzd-monte">
          <p className="pzb-rep-titre">{b.titre}</p>
          <div className="pzb-rep-barre">{b.items.map((x, i) => <div key={i} style={{ width: `${(x.valeur / tot) * 100}%`, background: x.couleur, "--i": i } as CSSProperties} title={x.label} />)}</div>
          <div className="pzb-rep-legende">{b.items.map((x, i) => <div key={i}><i style={{ background: x.couleur }} /><b>{x.label}</b><span>{x.affiche}</span></div>)}</div>
        </div>
      );
    }
    case "etapes":
      return (
        <div className="pzb-etapes pzd-monte" style={{ gridTemplateColumns: `repeat(${b.etapes.length}, minmax(0, 1fr))` }}>
          {b.etapes.map((e, i) => {
            const ici = b.marques.filter((m) => m.etape === i);
            return (
              <div key={i} className={`pzb-etape ${ici.length ? "pzb-active" : ""}`}>
                <span className="pzb-rond">{i + 1}</span>
                <p>{e}</p>
                {ici.length > 0 && <div className="pzb-marques">{ici.map((m, j) => <span key={j}>{m.label}</span>)}</div>}
              </div>
            );
          })}
        </div>
      );
    case "acompleter":
      return (
        <div className="pzb-ac pzd-monte">
          <h3>{b.titre}</h3>
          {b.champs.map((c, i) => <div key={i} className="pzb-ac-champ"><small>{c.label}</small>{c.valeur?.trim() ? <p>{c.valeur}</p> : <p className="pzb-vide">à compléter</p>}</div>)}
          {b.champs.some((c) => !c.valeur?.trim()) && <p style={{ fontSize: 20, lineHeight: 1.4, color: "#6b4504" }}>À saisir dans la fenêtre « Présenter », rubrique « À ajouter de votre main ».</p>}
        </div>
      );
    case "texte":
      return <div className="pzb-texte pzd-monte">{b.lignes.map((l, i) => <p key={i}>{l}</p>)}</div>;
  }
}

/** Réduit le contenu d'une diapositive s'il ne tient pas : aucun texte n'est jamais coupé */
function useAjuste(corps: React.RefObject<HTMLDivElement | null>, contenu: React.RefObject<HTMLDivElement | null>, cle: unknown) {
  useLayoutEffect(() => {
    const c = corps.current, x = contenu.current;
    if (!c || !x) return;
    const mesurer = () => {
      x.style.transform = ""; x.style.width = "100%"; x.style.height = "100%";
      const besoin = Math.max(x.scrollHeight, ...Array.from(x.children).map((e) => (e as HTMLElement).offsetTop + (e as HTMLElement).offsetHeight));
      if (!c.clientHeight) return; // diapositive pas encore affichée
      const f = Math.min(1, c.clientHeight / Math.max(1, besoin));
      if (f < 0.995) { x.style.width = `${100 / f}%`; x.style.height = `${100 / f}%`; x.style.transform = `scale(${f})`; }
    };
    mesurer();
    let vivant = true;
    document.fonts?.ready.then(() => { if (vivant) mesurer(); });
    return () => { vivant = false; };
  }, [corps, contenu, cle]);
}

export function DiapoVue({ diapo, pres, index }: { diapo: Diapo; pres: Presentation; index: number }) {
  const corps = useRef<HTMLDivElement>(null), contenu = useRef<HTMLDivElement>(null);
  useAjuste(corps, contenu, diapo);
  const total = pres.diapos.length;
  if (diapo.mise === "couverture") {
    return (
      <div className="pzd pzd-couverture">
        <div className="pzd-deco" aria-hidden="true" /><div className="pzd-champ" aria-hidden="true" />
        <div className="pzd-haut pzd-entree"><Marque pres={pres} /><p className="pzd-nomlogo">{pres.entreprise}<br />{pres.ville}</p></div>
        <div className="pzd-bas">
          <p className="pzd-sur pzd-entree">{diapo.surTitre}</p>
          <h1 className="pzd-grandtitre pzd-entree">{diapo.titre}</h1>
          {diapo.chapo && <p className="pzd-chapo pzd-entree">{diapo.chapo}</p>}
          {diapo.blocs.map((b, i) => b.t === "texte" ? <p key={i} className="pzd-destinataire pzd-monte">{b.lignes.join(" · ")}</p> : null)}
        </div>
        <div className="pzd-signature"><span>{pres.presentateur} · {pres.fonction}</span><span>Project Performance Manager · Yapithe &amp; Partners</span></div>
      </div>
    );
  }
  if (diapo.mise === "fin") {
    return (
      <div className="pzd pzd-fin">
        <div className="pzd-deco" aria-hidden="true" />
        <div className="pzd-bas">
          <p className="pzd-sur pzd-entree">{diapo.surTitre}</p>
          <h1 className="pzd-grandtitre pzd-entree">{diapo.titre}</h1>
          {diapo.chapo && <p className="pzd-chapo pzd-entree">{diapo.chapo}</p>}
          {diapo.blocs.map((b, i) => <BlocVue key={i} b={b} />)}
        </div>
      </div>
    );
  }
  const [premier, ...reste] = diapo.blocs;
  return (
    <div className={`pzd ${diapo.mise === "sombre" ? "pzd-sombre" : ""}`}>
      <div className="pzd-tete pzd-entree">
        <p className="pzd-sur">{diapo.surTitre}</p>
        <h2 className="pzd-titre">{diapo.titre}</h2>
        {diapo.chapo && <p className="pzd-chapo">{diapo.chapo}</p>}
      </div>
      <div ref={corps} className="pzd-corps" style={{ position: "relative" }}>
        <div ref={contenu} className={diapo.colonnes ? "pzd-colonnes" : ""} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", transformOrigin: "0 0", display: "flex", flexDirection: diapo.colonnes ? "row" : "column", gap: diapo.colonnes ? 40 : 32 }}>
          {diapo.colonnes && premier ? (
            <>
              <div className="pzd-gauche">{premier.t === "cartes" ? <BlocVue b={premier} compact /> : <BlocVue b={premier} />}</div>
              <div className="pzd-droite">{reste.map((b, i) => <BlocVue key={i} b={b} compact={b.t === "cartes"} />)}</div>
            </>
          ) : diapo.blocs.map((b, i) => <BlocVue key={i} b={b} />)}
        </div>
      </div>
      <div className="pzd-pied"><div className="pzd-marque"><Marque pres={pres} /><span>{pres.entreprise} · {pres.titre}</span></div><span>{pres.date} · {index + 1} / {total}</span></div>
    </div>
  );
}

// ───────────────────────── Impression en PDF ─────────────────────────
export function Impression({ pres, fin }: { pres: Presentation; fin: () => void }) {
  useEffect(() => {
    document.body.classList.add("pz-imprime");
    const apres = () => { document.body.classList.remove("pz-imprime"); fin(); };
    addEventListener("afterprint", apres);
    const t = setTimeout(() => { (document.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(() => print(), 250)); }, 300);
    return () => { clearTimeout(t); removeEventListener("afterprint", apres); document.body.classList.remove("pz-imprime"); };
  }, [fin]);
  return createPortal(<div className="pz-impression">{pres.diapos.map((x, i) => <DiapoVue key={x.id} diapo={x} pres={pres} index={i} />)}</div>, document.body);
}

export async function enPowerPoint(pres: Presentation) {
  const { exporterPptx } = await import("@/lib/exportPptx");
  const blob = await exporterPptx(pres);
  return telecharger(nomFichier(pres, "pptx"), blob);
}

// ───────────────────────── Diaporama plein écran ─────────────────────────
export function Diaporama({ pres, fermer, imprimer }: { pres: Presentation; fermer: () => void; imprimer: () => void }) {
  useCoucheRetour(true, fermer); // le retour du téléphone quitte la présentation
  const [i, setI] = useState(0);
  const [notes, setNotes] = useState(false);
  const [plein, setPlein] = useState(false);
  const [heure, setHeure] = useState(() => new Date());
  const [e, setE] = useState(0.5);
  const [enCours, setEnCours] = useState(false);
  const racine = useRef<HTMLDivElement>(null), scene = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const n = pres.diapos.length;
  const aller = useCallback((k: number) => setI((x) => Math.max(0, Math.min(n - 1, x + k))), [n]);

  useEffect(() => { const t = setInterval(() => setHeure(new Date()), 15000); return () => clearInterval(t); }, []);
  useLayoutEffect(() => {
    const s = scene.current; if (!s) return;
    const calc = () => setE(Math.min(s.clientWidth / 1920, s.clientHeight / 1080) * 0.97);
    calc(); const ro = new ResizeObserver(calc); ro.observe(s);
    return () => ro.disconnect();
  }, [notes]);
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowRight" || ev.key === "PageDown" || ev.key === " " || ev.key === "Enter") { ev.preventDefault(); aller(1); }
      else if (ev.key === "ArrowLeft" || ev.key === "PageUp" || ev.key === "Backspace") { ev.preventDefault(); aller(-1); }
      else if (ev.key === "Home") setI(0);
      else if (ev.key === "End") setI(n - 1);
      else if (ev.key.toLowerCase() === "n") setNotes((x) => !x);
      else if (ev.key.toLowerCase() === "f") basculer();
      else if (ev.key === "Escape" && !document.fullscreenElement) fermer();
    };
    addEventListener("keydown", k);
    const fs = () => setPlein(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fs);
    document.documentElement.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.removeEventListener("fullscreenchange", fs); document.documentElement.style.overflow = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aller, n, fermer]);
  const basculer = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void racine.current?.requestFullscreen?.().catch(() => toast("Le plein écran n'est pas disponible dans cette fenêtre.")); };
  const pptx = async () => {
    setEnCours(true);
    try { const r = await enPowerPoint(pres); toast(r === "ok" ? "Présentation PowerPoint téléchargée." : r === "refuse" ? "Téléchargement annulé." : "Le téléchargement n'a pas abouti."); }
    catch { toast("La présentation PowerPoint n'a pas pu être créée."); }
    finally { setEnCours(false); }
  };
  // glisser au doigt sur téléphone
  const x0 = useRef<number | null>(null);
  const d = pres.diapos[i];
  return createPortal(
    <div ref={racine} className="pz" role="dialog" aria-modal="true" aria-label={`Présentation : ${pres.titre}`}>
      <div ref={scene} className="pz-scene" onTouchStart={(ev) => { x0.current = ev.touches[0].clientX; }} onTouchEnd={(ev) => { if (x0.current === null) return; const dx = ev.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 40) aller(dx < 0 ? 1 : -1); x0.current = null; }}>
        <span className="pz-progres" style={{ width: `${((i + 1) / n) * 100}%` }} />
        <div className="pz-cadre" style={{ transform: `translate(${-960 * e}px, ${-540 * e}px) scale(${e})` }} onClick={() => aller(1)} title="Cliquer pour avancer">
          <DiapoVue key={d.id} diapo={d} pres={pres} index={i} />
        </div>
      </div>
      {notes && <div className="pz-notes" aria-live="polite"><p className="pz-notes-titre">Notes de l'orateur · diapositive {i + 1}</p><p>{d.notes}</p></div>}
      <div className="pz-barre">
        <p className="pz-titre-barre"><b>{d.titre}</b> · {pres.titre}</p>
        <button className="pz-bouton pz-icone" onClick={() => aller(-1)} disabled={i === 0} aria-label="Diapositive précédente"><ChevronLeft size={18} /></button>
        <span className="pz-compteur" aria-live="polite">{i + 1} / {n}</span>
        <button className="pz-bouton pz-icone" onClick={() => aller(1)} disabled={i === n - 1} aria-label="Diapositive suivante"><ChevronRight size={18} /></button>
        <span className="pz-heure tabular" title={heure.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })}>{heure.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
        <button className={`pz-bouton ${notes ? "pz-ambre" : ""}`} onClick={() => setNotes((x) => !x)} aria-pressed={notes} title="Notes de l'orateur (touche N)"><NotebookText size={16} /><span className="pz-lib">Notes</span></button>
        <button className="pz-bouton" onClick={pptx} disabled={enCours} title="Télécharger en PowerPoint"><Download size={16} /><span className="pz-lib">{enCours ? "Création…" : "PowerPoint"}</span></button>
        <button className="pz-bouton" onClick={imprimer} title="Enregistrer en PDF"><FileText size={16} /><span className="pz-lib">PDF</span></button>
        <button className="pz-bouton pz-icone" onClick={basculer} aria-label={plein ? "Quitter le plein écran" : "Plein écran"} title="Plein écran (touche F)">{plein ? <Minimize size={16} /> : <Maximize size={16} />}</button>
        <button className="pz-bouton pz-icone" onClick={fermer} aria-label="Fermer la présentation" title="Fermer (Échap)"><X size={18} /></button>
      </div>
    </div>,
    document.body,
  );
}

// ───────────────────────── Fenêtre de préparation ─────────────────────────
export function ModePresentation({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const { d, moi } = useStore();
  const toast = useToast();
  const [o, setO] = useState<OptionsPresentation | null>(null);
  const [pres, setPres] = useState<Presentation | null>(null);
  const [aImprimer, setAImprimer] = useState<Presentation | null>(null);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => { if (ouvert && d && moi && !o) setO(optionsParDefaut(d, moi)); }, [ouvert, d, moi, o]);
  const finImpression = useCallback(() => setAImprimer(null), []);
  const vis = useMemo(() => (d && moi ? projetsVisibles(moi, d.projets) : []), [d, moi]);
  if (!d || !moi) return null;
  const s = d.entreprise.secteur, v = voc(s), r = moi.role;
  const actifs = vis.filter((p) => p.statut === "actif");
  const finisTous = vis.filter((p) => p.statut === "termine").sort((a, b) => (a.finPrevue < b.finPrevue ? 1 : -1));
  // les terminés déjà retenus d'abord, puis les plus récents
  const finis = o ? [...finisTous.filter((p) => o.termines.includes(p.id)), ...finisTous.filter((p) => !o.termines.includes(p.id))] : finisTous;
  const publics = PUBLICS(s);
  const choisirPublic = (pub: Public) => setO((x) => x && { ...x, public: pub, rubriques: rubriquesParDefaut(r, pub, s) });
  const bascule = <K extends "rubriques" | "projets" | "termines">(k: K, val: string) => setO((x) => x && { ...x, [k]: (x[k] as string[]).includes(val) ? (x[k] as string[]).filter((y) => y !== val) : [...(x[k] as string[]), val] });
  const saisie = (k: keyof OptionsPresentation["saisie"], val: string) => setO((x) => x && { ...x, saisie: { ...x.saisie, [k]: val } });
  const preparer = () => (o ? construire(d, moi, o) : null);
  const presenter = () => { const p = preparer(); if (p) { setPres(p); fermer(); } };
  const pdf = () => { const p = preparer(); if (p) setAImprimer(p); };
  const pptx = async () => {
    const p = preparer(); if (!p) return;
    setEnCours(true);
    try { const res = await enPowerPoint(p); toast(res === "ok" ? "Présentation PowerPoint téléchargée." : res === "refuse" ? "Téléchargement annulé." : "Le téléchargement n'a pas abouti."); }
    catch { toast("La présentation PowerPoint n'a pas pu être créée."); }
    finally { setEnCours(false); }
  };
  const permises = o ? rubriquesPermises(r, o.public, s) : [];
  const nbDiapos = o ? construire(d, moi, o).diapos.length : 0;

  return (
    <>
      <Dialog ouvert={ouvert && !!o} fermer={fermer} large icone={IconePresenter} titre="Présenter les données de l'entreprise"
        sousTitre="Choisissez votre public et ce que vous voulez montrer : les diapositives se construisent avec les chiffres du jour, selon vos droits."
        pied={o && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <p className="text-xs leading-5 text-muted-foreground">{nbDiapos} diapositives · notes de l'orateur incluses</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-outline btn-sm" onClick={pdf} disabled={!o.projets.length && !o.termines.length}><FileText />PDF</button>
              <button className="btn btn-outline btn-sm" onClick={pptx} disabled={enCours || (!o.projets.length && !o.termines.length)}><Download />{enCours ? "Création…" : "PowerPoint"}</button>
              <button className="btn btn-primary btn-sm" onClick={presenter} disabled={!o.projets.length && !o.termines.length}><Play />Présenter</button>
            </div>
          </div>
        )}>
        {o && (
          <div>
            <div className="pzp-section" style={{ marginTop: 4 }}>
              <p className="pzp-lib">Pour qui ?</p>
              <div className="pzp-publics" role="radiogroup" aria-label="Public">
                {(Object.keys(publics) as Public[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={o.public === k} className={`pzp-public ${o.public === k ? "is-on" : ""}`} onClick={() => choisirPublic(k)}>
                    <b>{publics[k].nom}</b><span>{publics[k].desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pzp-section grid gap-3 sm:grid-cols-2">
              <Field label="Titre de la présentation"><input className="input" value={o.titre} onChange={(e) => setO({ ...o, titre: e.target.value })} placeholder={o.public === "banque" ? "Présentation à la banque" : o.public === "equipe" ? "Point d'équipe" : "Point de situation"} /></Field>
              <Field label="Présentée à (facultatif)"><input className="input" value={o.saisie.destinataire ?? ""} onChange={(e) => saisie("destinataire", e.target.value)} placeholder={o.public === "banque" ? "Nom de la banque" : o.public === "acheteur" ? "Nom de l'acheteur" : "Conseil, équipe…"} /></Field>
            </div>

            <div className="pzp-section">
              <p className="pzp-lib">Rubriques</p>
              <div className="pzp-puces">
                {ORDRE.filter((x) => permises.includes(x)).map((x) => (
                  <label key={x} className={`pzp-puce ${o.rubriques.includes(x) ? "is-on" : ""}`}>
                    <input type="checkbox" checked={o.rubriques.includes(x)} onChange={() => bascule("rubriques", x)} />{nomRubrique(x, s, o.public)}
                  </label>
                ))}
              </div>
              {permises.length < ORDRE.length && <p className="mt-2 text-xs leading-5 text-muted-foreground">Certaines rubriques ne sont pas proposées pour ce public ou pour votre rôle (marges, coûts, trésorerie).</p>}
            </div>

            <div className="pzp-section">
              <p className="pzp-lib">{v.projets} en cours à présenter</p>
              {actifs.length ? <div className="pzp-puces">{actifs.map((p) => <label key={p.id} className={`pzp-puce ${o.projets.includes(p.id) ? "is-on" : ""}`}><input type="checkbox" checked={o.projets.includes(p.id)} onChange={() => bascule("projets", p.id)} />{p.nom}</label>)}</div> : <p className="text-sm text-muted-foreground">Aucun {v.projet} en cours.</p>}
            </div>

            {o.rubriques.includes("resultats") && finis.length > 0 && (
              <div className="pzp-section">
                <p className="pzp-lib">{v.projets} {s === "AGRI" ? "terminées" : "terminés"} pour les résultats</p>
                <div className="pzp-puces">{finis.slice(0, 12).map((p) => <label key={p.id} className={`pzp-puce ${o.termines.includes(p.id) ? "is-on" : ""}`}><input type="checkbox" checked={o.termines.includes(p.id)} onChange={() => bascule("termines", p.id)} />{p.nom}</label>)}</div>
              </div>
            )}

            {o.rubriques.includes("suite") && (o.public === "banque" || o.public === "direction" || o.public === "equipe") && (
              <div className="pzp-section">
                <p className="pzp-lib">À ajouter de votre main</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {o.public === "banque" && <>
                    <Field label="Montant demandé"><input className="input" value={o.saisie.montant ?? ""} onChange={(e) => saisie("montant", e.target.value)} placeholder="Ex. 15 000 000 F CFA" /></Field>
                    <Field label="Durée"><input className="input" value={o.saisie.duree ?? ""} onChange={(e) => saisie("duree", e.target.value)} placeholder="Ex. 24 mois" /></Field>
                    <div className="sm:col-span-2"><Field label="Usage des fonds"><input className="input" value={o.saisie.usage ?? ""} onChange={(e) => saisie("usage", e.target.value)} placeholder="Ce que le financement permettra" /></Field></div>
                  </>}
                  {o.public === "direction" && <div className="sm:col-span-2"><Field label="Message sur les décisions (facultatif)"><input className="input" value={o.saisie.decisions ?? ""} onChange={(e) => saisie("decisions", e.target.value)} placeholder="Remplace la phrase d'introduction des décisions" /></Field></div>}
                  {o.public !== "equipe" ? <>
                    <Field label="Objectifs à 1 an"><textarea className="input" rows={2} value={o.saisie.objectif1 ?? ""} onChange={(e) => saisie("objectif1", e.target.value)} placeholder="Laissé vide : « à compléter »" /></Field>
                    <Field label="Objectifs à 3 ans"><textarea className="input" rows={2} value={o.saisie.objectif3 ?? ""} onChange={(e) => saisie("objectif3", e.target.value)} placeholder="Laissé vide : « à compléter »" /></Field>
                  </> : <div className="sm:col-span-2"><Field label="Message à l'équipe (facultatif)"><input className="input" value={o.saisie.objectif1 ?? ""} onChange={(e) => saisie("objectif1", e.target.value)} placeholder="Ex. Finir la récolte de la tomate avant le 31 décembre" /></Field></div>}
                </div>
              </div>
            )}

            <div className="pzp-section pzp-resume"><IconePresenter size={16} className="shrink-0 text-primary" /><span>Rien n'est inventé : une information absente de l'outil s'affiche « à compléter ». En présentation, ← → pour avancer, N pour les notes, F pour le plein écran.</span></div>
          </div>
        )}
      </Dialog>
      {pres && <Diaporama pres={pres} fermer={() => setPres(null)} imprimer={() => setAImprimer(pres)} />}
      {aImprimer && <Impression pres={aImprimer} fin={finImpression} />}
    </>
  );
}
