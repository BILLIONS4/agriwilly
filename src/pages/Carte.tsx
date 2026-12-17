// Module 1 · Cartographie et foncier : jumeau numérique de l'exploitation.
// Plan géoréférencé des parcelles (polygones GPS), surfaces calculées, statuts, foyers sanitaires, fiche d'identité de chaque parcelle.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Map as IcMap, MapPin, Plus, Check, X, Undo2, Crosshair, Layers, Pencil, History, Sprout, Lock, Ruler, LandPlot, Trees, Warehouse, ClipboardPaste, Link2, ExternalLink } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut } from "@/lib/perm";
import { dateFr, dateHeureFr, fcfa, kg } from "@/lib/calc";
import { STATUTS_FONCIER, surfaceHa, centre, versMetres, versGps, pointDansPolygone, cultureEnCours, historiqueCycles, foyersActifs, estBloquee, dernierStade, syntheseFoncier, cultures } from "@/lib/foncier";
import { Dialog, Field, Metric, Panel, Vide, useToast } from "@/components/ui";
import type { Foncier, ParcelleFonciere, StatutFoncier, DonneesAgri } from "@/lib/types";

const ha = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ha`;
const vide = (): DonneesAgri => ({ ouvriers: [], pointages: [], contrats: [], articles: [], mouvements: [], cahier: [] });
const YAOUNDE: [number, number] = [3.848, 11.502];
const ICONES: Record<StatutFoncier, typeof Sprout> = { cultivee: Sprout, jachere: LandPlot, non_exploitee: Trees, infrastructure: Warehouse };

// ── Tuiles OpenStreetMap (fond de carte facultatif) ──
const lon2x = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const lat2y = (lat: number, z: number) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z; };
const x2lon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const y2lat = (y: number, z: number) => { const n = Math.PI - (2 * Math.PI * y) / 2 ** z; return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };

interface Trace { cible: string | "nouvelle"; points: [number, number][] }

/** Plan SVG : nord en haut, coordonnées en mètres autour du centre de l'exploitation */
export function Plan({ foncier, choisie, onChoisir, trace, onPoint, fond, foyers, bloquees }: {
  foncier: Foncier; choisie: string | null; onChoisir: (id: string | null) => void; trace: Trace | null; onPoint: (p: [number, number]) => void;
  fond: boolean; foyers: { id: string; position: [number, number]; titre: string; grave: boolean }[]; bloquees: Set<string>;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [echecs, setEchecs] = useState(0);
  const o = foncier.centre;
  const polys = foncier.parcelles.map((p) => ({ p, xy: versMetres(p.polygone, o) }));
  const tous = [...polys.flatMap((x) => x.xy), ...(trace ? versMetres(trace.points, o) : [])];
  const minX = Math.min(-250, ...tous.map((p) => p[0])) - 40, maxX = Math.max(250, ...tous.map((p) => p[0])) + 40;
  const minY = Math.min(-200, ...tous.map((p) => p[1])) - 40, maxY = Math.max(200, ...tous.map((p) => p[1])) + 40;
  const w = maxX - minX, h = maxY - minY;
  const f = w / 900; // échelle des textes et des traits
  // tuiles du fond
  const tuiles: { url: string; x: number; y: number; w: number; h: number }[] = [];
  if (fond) {
    const z = w < 1300 ? 17 : w < 2600 ? 16 : 15;
    const nw = versGps([minX, maxY], o), se = versGps([maxX, minY], o);
    for (let tx = Math.floor(lon2x(nw[1], z)); tx <= Math.floor(lon2x(se[1], z)); tx++)
      for (let ty = Math.floor(lat2y(nw[0], z)); ty <= Math.floor(lat2y(se[0], z)); ty++) {
        const [a, b] = versMetres([[y2lat(ty, z), x2lon(tx, z)], [y2lat(ty + 1, z), x2lon(tx + 1, z)]], o);
        tuiles.push({ url: `https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`, x: a[0], y: -a[1], w: b[0] - a[0], h: a[1] - b[1] });
      }
  }
  const versPlan = (e: React.MouseEvent<SVGSVGElement>): [number, number] | null => {
    const svg = ref.current; const m = svg?.getScreenCTM(); if (!svg || !m) return null;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(m.inverse());
    return [q.x, -q.y];
  };
  const clic = (e: React.MouseEvent<SVGSVGElement>) => {
    const xy = versPlan(e); if (!xy) return;
    const gps = versGps(xy, o);
    if (trace) return onPoint(gps);
    const p = [...foncier.parcelles].reverse().find((x) => pointDansPolygone(gps, x.polygone));
    onChoisir(p?.id ?? null);
  };
  const echelle = w > 1600 ? 500 : w > 700 ? 200 : 100;
  const tr = trace ? versMetres(trace.points, o) : [];
  return (
    <div className="plan-cadre">
      <svg ref={ref} viewBox={`${minX} ${-maxY} ${w} ${h}`} className={`plan ${trace ? "plan-trace" : ""}`} onClick={clic} role="img" aria-label={`Plan de ${foncier.nom}`}>
        <defs>
          <pattern id="hachure-bloc" patternUnits="userSpaceOnUse" width={14 * f} height={14 * f} patternTransform="rotate(45)"><rect width={14 * f} height={14 * f} fill="transparent" /><line x1="0" y1="0" x2="0" y2={14 * f} stroke="var(--destructive)" strokeWidth={3 * f} opacity="0.55" /></pattern>
        </defs>
        <rect x={minX} y={-maxY} width={w} height={h} className="plan-fond" />
        {tuiles.map((t) => <image key={t.url} href={t.url} x={t.x} y={t.y} width={t.w} height={t.h} preserveAspectRatio="none" opacity="0.9" onError={() => setEchecs((n) => n + 1)} />)}
        {polys.map(({ p, xy }) => {
          const c = centre(xy as [number, number][]);
          const sel = choisie === p.id, bloc = bloquees.has(p.id);
          const s = surfaceHa(p.polygone);
          return (
            <g key={p.id} className={`plan-parcelle ${STATUTS_FONCIER[p.statut].classe} ${sel ? "is-sel" : ""}`}>
              <polygon points={xy.map(([x, y]) => `${x},${-y}`).join(" ")} strokeWidth={(sel ? 4 : 1.6) * f}><title>{`${p.nom} · ${ha(s)} · ${STATUTS_FONCIER[p.statut].nom}${bloc ? " · bloquée (foyer sanitaire)" : ""}`}</title></polygon>
              {bloc && <polygon points={xy.map(([x, y]) => `${x},${-y}`).join(" ")} fill="url(#hachure-bloc)" stroke="var(--destructive)" strokeWidth={2.4 * f} strokeDasharray={`${8 * f} ${5 * f}`} pointerEvents="none" />}
              {s >= 0.9 && (() => {
                // L'étiquette n'est écrite que si elle tient dans la parcelle ; sinon le premier mot seulement
                const xs = xy.map((q) => q[0]), larg = Math.max(...xs) - Math.min(...xs);
                const tient = (t: string) => t.length * 7.4 * f < larg * 0.9;
                const nom = tient(p.nom) ? p.nom : p.nom.split(/[\s,]+/)[0];
                return tient(nom) && <text x={c[0]} y={-c[1]} fontSize={14 * f} className="plan-etiquette" textAnchor="middle"><tspan x={c[0]} dy={-2 * f}>{nom}</tspan><tspan x={c[0]} dy={16 * f} fontSize={12 * f} fontWeight="500">{ha(s)}</tspan></text>;
              })()}
            </g>
          );
        })}
        {foyers.map((x) => <g key={x.id} transform={`translate(${versMetres([x.position], o)[0][0]},${-versMetres([x.position], o)[0][1]})`} className="plan-foyer"><circle r={14 * f} className="plan-foyer-halo" /><circle r={6.5 * f} fill={x.grave ? "var(--destructive)" : "var(--warning, #b86e00)"} stroke="white" strokeWidth={2 * f} /><title>{x.titre}</title></g>)}
        {trace && tr.length > 0 && <g className="plan-trace-g">
          <polygon points={tr.map(([x, y]) => `${x},${-y}`).join(" ")} strokeWidth={3 * f} strokeDasharray={`${8 * f} ${5 * f}`} />
          {tr.map(([x, y], i) => <circle key={i} cx={x} cy={-y} r={5.5 * f} strokeWidth={2 * f} />)}
        </g>}
        {/* échelle et nord */}
        <g transform={`translate(${minX + 25 * f},${-minY - 25 * f})`} className="plan-echelle"><rect x={-8 * f} y={-30 * f} width={echelle + 16 * f} height={38 * f} rx={4 * f} /><line x1="0" y1="0" x2={echelle} y2="0" strokeWidth={4 * f} /><text x={echelle / 2} y={-10 * f} fontSize={11 * f} textAnchor="middle">{echelle} m</text></g>
        <g transform={`translate(${maxX - 32 * f},${-maxY + 40 * f})`} className="plan-nord"><circle r={20 * f} /><path d={`M0 ${-13 * f} L${7 * f} ${9 * f} L0 ${4 * f} L${-7 * f} ${9 * f} Z`} /><text y={-24 * f} fontSize={11 * f} textAnchor="middle">N</text></g>
      </svg>
      {fond && <p className="plan-credit">{echecs >= tuiles.length && tuiles.length ? "Fond de carte indisponible ici (hors connexion ou bloqué) : le plan et les surfaces restent exacts." : "Fond © contributeurs OpenStreetMap"}</p>}
    </div>
  );
}

export function Carte() {
  const s = useStore();
  const { d, moi, lectureSeule, modifierAgri } = s;
  const toast = useToast();
  const [choisie, setChoisie] = useState<string | null>(null);
  const [fiche, setFiche] = useState<string | null>(null);
  const [fond, setFond] = useState(true);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [nouvelle, setNouvelle] = useState<null | { nom: string; statut: StatutFoncier; sol: string; irrigation: string; note: string }>(null);
  const [demarrer, setDemarrer] = useState<null | { nom: string; lat: string; lng: string }>(null);
  const [coller, setColler] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const a = d?.agri ?? vide();
  const foncier = a.foncier;
  const bloquees = useMemo(() => new Set((foncier?.parcelles ?? []).filter((p) => d && cultures(d, p.id).some(({ p: pr, u }) => pr.statut === "actif" && estBloquee(d, pr.id, u.id))).map((p) => p.id)), [d, foncier]);
  if (!d || !moi) return null;
  const r = moi.role;
  const gerer = !lectureSeule && peut.gererFoncier(r);
  const parcelles = foncier?.parcelles ?? [];
  const syn = syntheseFoncier(parcelles);
  const foyers = (a.incidents ?? []).filter((i) => i.position && (i.statut === "detecte" || i.statut === "en_traitement" || i.statut === "surveillance"))
    .map((i) => ({ id: i.id, position: i.position!, grave: i.gravite === "forte" || i.statut === "detecte", titre: `${i.maladie} · ${i.surfacePct} % · détectée le ${dateFr(i.detecteLe)}` }));
  const majFoncier = (action: string, objet: string, detail: string, fn: (f: Foncier) => Foncier) =>
    modifierAgri(action, objet, detail, (x, ag) => ({ ...x, agri: { ...ag, foncier: fn(ag.foncier ?? { nom: d.entreprise.nom, centre: YAOUNDE, parcelles: [] }) } }));
  const gps = (ok: (p: [number, number]) => void) => {
    if (!navigator.geolocation) return toast("La localisation n'est pas disponible sur cet appareil.");
    navigator.geolocation.getCurrentPosition((p) => ok([p.coords.latitude, p.coords.longitude]), () => toast("Position indisponible : autorisez la localisation, ou placez le point sur le plan."), { enableHighAccuracy: true, timeout: 15000 });
  };
  const finirTrace = () => {
    if (!trace || trace.points.length < 3) return toast("Placez au moins trois sommets.");
    if (trace.cible === "nouvelle") { setNouvelle({ nom: "", statut: "cultivee", sol: "", irrigation: "Pluvial", note: "" }); return; }
    const p = parcelles.find((x) => x.id === trace.cible)!;
    const avant = surfaceHa(p.polygone), apres = surfaceHa(trace.points);
    majFoncier("Tracé de parcelle modifié", p.nom, `${ha(avant)} → ${ha(apres)}`, (f) => ({ ...f, parcelles: f.parcelles.map((x) => (x.id === p.id ? { ...x, polygone: trace.points, historique: [...x.historique, { le: new Date().toISOString(), par: moi.id, quoi: `Tracé modifié : ${ha(avant)} → ${ha(apres)}` }] } : x)) }));
    setTrace(null); toast("Tracé enregistré, surface recalculée.");
  };
  const creerParcelle = () => {
    if (!nouvelle || !trace) return;
    if (!nouvelle.nom.trim()) return setErr("Donnez un nom à la parcelle.");
    if (parcelles.some((x) => x.nom.toLowerCase() === nouvelle.nom.trim().toLowerCase())) return setErr("Une parcelle porte déjà ce nom.");
    const surf = surfaceHa(trace.points);
    const p: ParcelleFonciere = { id: uid("pf"), nom: nouvelle.nom.trim(), statut: nouvelle.statut, polygone: trace.points, sol: nouvelle.sol.trim() || undefined, irrigation: nouvelle.irrigation.trim() || undefined, note: nouvelle.note.trim() || undefined, creeLe: new Date().toISOString(),
      historique: [{ le: new Date().toISOString(), par: moi.id, quoi: `Parcelle tracée : ${ha(surf)}, ${STATUTS_FONCIER[nouvelle.statut].nom.toLowerCase()}` }] };
    majFoncier("Parcelle créée", p.nom, `${ha(surf)} · ${STATUTS_FONCIER[p.statut].nom}`, (f) => ({ ...f, parcelles: [...f.parcelles, p] }));
    setNouvelle(null); setTrace(null); setErr(""); setChoisie(p.id); toast(`${p.nom} ajoutée : ${ha(surf)}.`);
  };
  const lireCoordonnees = () => {
    const pts = (coller ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => l.replace(/;/g, ",").split(/[,\s]+/).map((x) => Number(x.replace(",", ".")))).filter((x) => x.length >= 2 && Math.abs(x[0]) <= 90 && Math.abs(x[1]) <= 180 && !isNaN(x[0]) && !isNaN(x[1])).map((x) => [x[0], x[1]] as [number, number]);
    if (pts.length < 3) return toast("Il faut au moins trois lignes « latitude, longitude ».");
    setTrace({ cible: trace?.cible ?? "nouvelle", points: pts }); setColler(null); toast(`${pts.length} sommets importés.`);
  };
  const p = parcelles.find((x) => x.id === fiche);

  if (!foncier) return (
    <div className="space-y-6 page-enter">
      <EntetePage action={null} />
      <Panel><Vide titre="Le plan de l'exploitation n'est pas encore tracé" texte="Commencez par situer l'exploitation, puis tracez chaque parcelle sur le plan ou en marchant sur ses limites avec le téléphone (relevé GPS)." /></Panel>
      {gerer && <div className="flex justify-center"><button className="btn btn-primary" onClick={() => setDemarrer({ nom: d.entreprise.nom, lat: String(YAOUNDE[0]), lng: String(YAOUNDE[1]) })}><IcMap />Commencer le plan</button></div>}
      <Dialog ouvert={!!demarrer} fermer={() => setDemarrer(null)} icone={IcMap} titre="Situer l'exploitation" sousTitre="Le centre sert de repère au plan. Il peut être pris par GPS sur place."
        pied={<><button className="btn btn-outline" onClick={() => setDemarrer(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
          const la = Number(demarrer!.lat.replace(",", ".")), lo = Number(demarrer!.lng.replace(",", "."));
          if (!demarrer!.nom.trim() || isNaN(la) || isNaN(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return toast("Nom et coordonnées valides obligatoires.");
          modifierAgri("Plan de l'exploitation créé", demarrer!.nom.trim(), `Centre ${la.toFixed(5)}, ${lo.toFixed(5)}`, (x, ag) => ({ ...x, agri: { ...ag, foncier: { nom: demarrer!.nom.trim(), centre: [la, lo], parcelles: [] } } }));
          setDemarrer(null); setTrace({ cible: "nouvelle", points: [] }); toast("Plan créé : tracez la première parcelle.");
        }}><Check />Créer le plan</button></>}>
        {demarrer && <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Nom de l'exploitation"><input className="input" value={demarrer.nom} onChange={(e) => setDemarrer({ ...demarrer, nom: e.target.value })} /></Field></div>
          <Field label="Latitude du centre"><input className="input tabular" value={demarrer.lat} onChange={(e) => setDemarrer({ ...demarrer, lat: e.target.value })} /></Field>
          <Field label="Longitude du centre"><input className="input tabular" value={demarrer.lng} onChange={(e) => setDemarrer({ ...demarrer, lng: e.target.value })} /></Field>
          <button type="button" className="btn btn-outline sm:col-span-2" onClick={() => gps(([la, lo]) => setDemarrer({ ...demarrer, lat: la.toFixed(6), lng: lo.toFixed(6) }))}><Crosshair />Prendre ma position actuelle</button>
        </div>}
      </Dialog>
    </div>
  );

  return (
    <div className="space-y-6 page-enter">
      <EntetePage action={<>
        <button className={`btn ${fond ? "btn-outline" : "btn-ghost"}`} onClick={() => setFond(!fond)}><Layers />{fond ? "Masquer le fond de carte" : "Afficher le fond de carte"}</button>
        {gerer && !trace && <button className="btn btn-primary" onClick={() => { setTrace({ cible: "nouvelle", points: [] }); setChoisie(null); }}><Plus />Nouvelle parcelle</button>}
      </>} titre={foncier.nom} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Surface totale" icone={Ruler} valeur={ha(syn.total)} sous={`${parcelles.length} parcelles tracées`}
          detail={() => ({ texte: "Toutes les parcelles tracées sur le plan, de la plus grande à la plus petite.", colonnes: ["Parcelle", "Surface", "Statut", "Culture en cours", "Sol", "Irrigation"], vide: "Aucune parcelle.", lignes: [...parcelles].sort((x, y) => surfaceHa(y.polygone) - surfaceHa(x.polygone)).map((x) => [x.nom, ha(surfaceHa(x.polygone)), STATUTS_FONCIER[x.statut].nom, cultureEnCours(d, x.id)?.u.nom ? `${cultureEnCours(d, x.id)!.u.culture ?? cultureEnCours(d, x.id)!.u.nom} · ${cultureEnCours(d, x.id)!.p.nom}` : "—", x.sol ?? "—", x.irrigation ?? "—"]) })} />
        <Metric label="Surface cultivée" icone={Sprout} ton="success" ligne="line-1" valeur={ha(syn.cultivee)} sous={syn.total ? `${Math.round((syn.cultivee / syn.total) * 100)} % de l'exploitation` : "—"}
          detail={() => ({ texte: "Parcelles en culture et la culture en cours.", colonnes: ["Parcelle", "Surface", "Statut", "Culture en cours", "Sol", "Irrigation"], vide: "Aucune parcelle.", lignes: parcelles.filter((x) => x.statut === "cultivee").sort((x, y) => surfaceHa(y.polygone) - surfaceHa(x.polygone)).map((x) => [x.nom, ha(surfaceHa(x.polygone)), STATUTS_FONCIER[x.statut].nom, cultureEnCours(d, x.id)?.u.nom ? `${cultureEnCours(d, x.id)!.u.culture ?? cultureEnCours(d, x.id)!.u.nom} · ${cultureEnCours(d, x.id)!.p.nom}` : "—", x.sol ?? "—", x.irrigation ?? "—"]) })} />
        <Metric label="En jachère" icone={LandPlot} ton="accent" ligne="line-2" valeur={ha(syn.jachere)} sous="Terres au repos, à remettre en culture"
          detail={() => ({ texte: "Terres au repos, à remettre en culture.", colonnes: ["Parcelle", "Surface", "Statut", "Culture en cours", "Sol", "Irrigation"], vide: "Aucune parcelle.", lignes: parcelles.filter((x) => x.statut === "jachere").sort((x, y) => surfaceHa(y.polygone) - surfaceHa(x.polygone)).map((x) => [x.nom, ha(surfaceHa(x.polygone)), STATUTS_FONCIER[x.statut].nom, cultureEnCours(d, x.id)?.u.nom ? `${cultureEnCours(d, x.id)!.u.culture ?? cultureEnCours(d, x.id)!.u.nom} · ${cultureEnCours(d, x.id)!.p.nom}` : "—", x.sol ?? "—", x.irrigation ?? "—"]) })} />
        <Metric label="Non exploitée" icone={Trees} ton="chart-4" ligne="line-3" valeur={ha(syn.non_exploitee)} sous={`Et ${ha(syn.infrastructure)} de bâtiments et pistes`}
          detail={() => ({ texte: "Terres non exploitées, bâtiments et pistes.", colonnes: ["Parcelle", "Surface", "Statut", "Culture en cours", "Sol", "Irrigation"], vide: "Aucune parcelle.", lignes: parcelles.filter((x) => x.statut === "non_exploitee" || x.statut === "infrastructure").sort((x, y) => surfaceHa(y.polygone) - surfaceHa(x.polygone)).map((x) => [x.nom, ha(surfaceHa(x.polygone)), STATUTS_FONCIER[x.statut].nom, cultureEnCours(d, x.id)?.u.nom ? `${cultureEnCours(d, x.id)!.u.culture ?? cultureEnCours(d, x.id)!.u.nom} · ${cultureEnCours(d, x.id)!.p.nom}` : "—", x.sol ?? "—", x.irrigation ?? "—"]) })} />
      </div>
      {trace && (
        <div className="trace-barre">
          <p className="text-sm leading-6"><b>{trace.cible === "nouvelle" ? "Nouvelle parcelle" : `Nouveau tracé de ${parcelles.find((x) => x.id === trace.cible)?.nom}`}</b> · cliquez sur le plan pour placer les sommets dans l'ordre, ou marchez sur les limites et ajoutez votre position à chaque angle. {trace.points.length >= 3 ? <>Surface : <b>{ha(surfaceHa(trace.points))}</b>.</> : `${trace.points.length} sommet${trace.points.length > 1 ? "s" : ""} placé${trace.points.length > 1 ? "s" : ""}.`}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-outline btn-sm" onClick={() => gps((pt) => setTrace((t) => t && { ...t, points: [...t.points, pt] }))}><Crosshair />Ajouter ma position GPS</button>
            <button className="btn btn-outline btn-sm" onClick={() => setColler("")}><ClipboardPaste />Coller des coordonnées</button>
            <button className="btn btn-outline btn-sm" disabled={!trace.points.length} onClick={() => setTrace({ ...trace, points: trace.points.slice(0, -1) })}><Undo2 />Retirer le dernier point</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setTrace(null)}><X />Annuler</button>
            <button className="btn btn-primary btn-sm" disabled={trace.points.length < 3} onClick={finirTrace}><Check />Terminer le tracé</button>
          </div>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.75fr_1fr]">
        <Panel titre="Plan de l'exploitation" action={<span className="text-xs text-muted-foreground">Cliquez sur une parcelle pour ouvrir sa fiche</span>}>
          <div className="p-4">
            <Plan foncier={foncier} choisie={choisie} onChoisir={(id) => { setChoisie(id); if (id) setFiche(id); }} trace={trace} onPoint={(pt) => setTrace((t) => t && { ...t, points: [...t.points, pt] })} fond={fond} foyers={foyers} bloquees={bloquees} />
            <div className="plan-legende">
              {(Object.keys(STATUTS_FONCIER) as StatutFoncier[]).map((k) => <span key={k}><i className={`pastille-f ${STATUTS_FONCIER[k].classe}`} />{STATUTS_FONCIER[k].nom}</span>)}
              <span><i className="pastille-f f-bloc" />Bloquée (foyer sanitaire)</span>
              <span><i className="pastille-foyer" />Foyer de maladie</span>
            </div>
          </div>
        </Panel>
        <Panel titre={`Parcelles · ${parcelles.length}`}>
          {parcelles.length === 0 ? <Vide titre="Aucune parcelle" texte="Tracez la première parcelle avec « Nouvelle parcelle »." /> : (
            <div className="divide-y">
              {[...parcelles].sort((x, y) => Object.keys(STATUTS_FONCIER).indexOf(x.statut) - Object.keys(STATUTS_FONCIER).indexOf(y.statut) || x.nom.localeCompare(y.nom)).map((x) => {
                const c = cultureEnCours(d, x.id);
                const Ic = ICONES[x.statut];
                return (
                  <button key={x.id} onClick={() => { setChoisie(x.id); setFiche(x.id); }} className={`parcelle-ligne ${choisie === x.id ? "is-sel" : ""}`}>
                    <span className={`parcelle-icone ${STATUTS_FONCIER[x.statut].classe}`}><Ic size={16} /></span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block text-sm font-semibold leading-snug">{x.nom}</span>
                      <span className="block text-xs leading-5 text-muted-foreground">{c ? `${c.u.culture ?? "Culture"} · ${dernierStade(d, c.p.id, c.u.id) ?? "campagne en cours"}` : STATUTS_FONCIER[x.statut].nom}</span>
                    </span>
                    <span className="shrink-0 text-right"><span className="block text-sm font-semibold tabular">{ha(surfaceHa(x.polygone))}</span>{bloquees.has(x.id) && <span className="tag tag-rejet mt-1">Bloquée</span>}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      {p && <FicheParcelle p={p} fermer={() => setFiche(null)} gerer={gerer} majFoncier={majFoncier} retracer={() => { setTrace({ cible: p.id, points: p.polygone }); setFiche(null); }} />}

      <Dialog ouvert={!!nouvelle} fermer={() => setNouvelle(null)} icone={MapPin} titre="Nouvelle parcelle" sousTitre={trace && trace.points.length >= 3 ? `Surface calculée sur le tracé : ${ha(surfaceHa(trace.points))}` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setNouvelle(null)}>Retour au tracé</button><button className="btn btn-primary" onClick={creerParcelle}><Check />Enregistrer la parcelle</button></>}>
        {nouvelle && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom"><input autoFocus className="input" value={nouvelle.nom} onChange={(e) => setNouvelle({ ...nouvelle, nom: e.target.value })} placeholder="Ex. : Parcelle C" /></Field>
          <Field label="Statut"><select className="input" value={nouvelle.statut} onChange={(e) => setNouvelle({ ...nouvelle, statut: e.target.value as StatutFoncier })}>{(Object.keys(STATUTS_FONCIER) as StatutFoncier[]).map((k) => <option key={k} value={k}>{STATUTS_FONCIER[k].nom}</option>)}</select></Field>
          <Field label="Type de sol"><input className="input" value={nouvelle.sol} onChange={(e) => setNouvelle({ ...nouvelle, sol: e.target.value })} placeholder="Ex. : ferralitique argileux" /></Field>
          <Field label="Irrigation"><input className="input" value={nouvelle.irrigation} onChange={(e) => setNouvelle({ ...nouvelle, irrigation: e.target.value })} placeholder="Pluvial, goutte-à-goutte…" /></Field>
          <div className="sm:col-span-2"><Field label="Observation (facultatif)"><input className="input" value={nouvelle.note} onChange={(e) => setNouvelle({ ...nouvelle, note: e.target.value })} /></Field></div>
        </div>}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      <Dialog ouvert={coller !== null} fermer={() => setColler(null)} icone={ClipboardPaste} titre="Coller des coordonnées" sousTitre="Une ligne par sommet : latitude, longitude (relevé d'un GPS de terrain ou d'un géomètre)."
        pied={<><button className="btn btn-outline" onClick={() => setColler(null)}>Annuler</button><button className="btn btn-primary" onClick={lireCoordonnees}><Check />Utiliser ces sommets</button></>}>
        <textarea className="input min-h-[160px] font-mono text-sm" value={coller ?? ""} onChange={(e) => setColler(e.target.value)} placeholder={"3.79512, 11.37020\n3.79530, 11.37210\n3.79380, 11.37225\n3.79362, 11.37031"} />
      </Dialog>
    </div>
  );
}

function EntetePage({ action, titre }: { action: ReactNode; titre?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="eyebrow">Exploitation · cartographie et foncier</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">{titre ?? "Plan de l'exploitation"}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Le jumeau numérique des terres : chaque parcelle est tracée en coordonnées GPS, sa surface est calculée sur le tracé, son statut et ses cultures successives sont conservés. Les parcelles touchées par un foyer de maladie apparaissent bloquées.</p></div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

function FicheParcelle({ p, fermer, gerer, majFoncier, retracer }: { p: ParcelleFonciere; fermer: () => void; gerer: boolean; retracer: () => void; majFoncier: (action: string, objet: string, detail: string, fn: (f: Foncier) => Foncier) => void }) {
  const { d, moi, modifier } = useStore();
  const toast = useToast();
  const [statut, setStatut] = useState<null | { statut: StatutFoncier; motif: string }>(null);
  const [lier, setLier] = useState<string | null>(null);
  const [edit, setEdit] = useState<null | { sol: string; irrigation: string; note: string }>(null);
  if (!d || !moi) return null;
  const surf = surfaceHa(p.polygone);
  const cycles = historiqueCycles(d, p.id);
  const enCours = cycles.find((c) => c.enCours);
  const foyers = enCours ? foyersActifs(d, enCours.p.id, enCours.u.id) : [];
  const finances = peut.voirFinances(moi.role);
  const c = centre(p.polygone);
  const libres = d.projets.filter((x) => x.statut === "actif" && x.secteur === "AGRI").flatMap((x) => x.unites.filter((u) => !u.parcelleId).map((u) => ({ cle: `${x.id}|${u.id}`, nom: `${u.nom} · ${u.culture ?? ""} — ${x.nom} (${u.quantite} ha déclarés)` })));
  const changerStatut = () => {
    if (!statut) return;
    if (!statut.motif.trim()) return toast("Le motif est obligatoire : il reste dans l'historique de la parcelle.");
    if (statut.statut !== "cultivee" && enCours) return toast("Une culture est en cours sur cette parcelle : clôturez d'abord la campagne.");
    majFoncier("Statut de parcelle modifié", p.nom, `${STATUTS_FONCIER[p.statut].nom} → ${STATUTS_FONCIER[statut.statut].nom} · ${statut.motif.trim()}`, (f) => ({ ...f, parcelles: f.parcelles.map((x) => (x.id === p.id ? { ...x, statut: statut.statut, historique: [...x.historique, { le: new Date().toISOString(), par: moi.id, quoi: `Statut : ${STATUTS_FONCIER[p.statut].nom.toLowerCase()} → ${STATUTS_FONCIER[statut.statut].nom.toLowerCase()} (${statut.motif.trim()})` }] } : x)) }));
    setStatut(null); toast("Statut modifié.");
  };
  const rattacher = () => {
    if (!lier) return;
    const [pid, unid] = lier.split("|");
    const pr = d.projets.find((x) => x.id === pid)!, u = pr.unites.find((x) => x.id === unid)!;
    modifier("Culture rattachée à une parcelle", p.nom, `${u.nom} · ${u.culture ?? ""} — ${pr.nom}`, (x) => ({
      ...x, projets: x.projets.map((q) => (q.id === pid ? { ...q, unites: q.unites.map((v) => (v.id === unid ? { ...v, parcelleId: p.id } : v)) } : q)),
      agri: x.agri && { ...x.agri, foncier: x.agri.foncier && { ...x.agri.foncier, parcelles: x.agri.foncier.parcelles.map((y) => (y.id === p.id ? { ...y, statut: "cultivee", historique: [...y.historique, { le: new Date().toISOString(), par: moi.id, quoi: `Culture rattachée : ${u.culture ?? u.nom} (${pr.nom})` }] } : y)) } },
    }));
    setLier(null); toast("Culture rattachée à la parcelle.");
  };
  return (
    <>
      <Dialog ouvert={!statut && lier === null && !edit} fermer={fermer} large icone={ICONES[p.statut]} titre={p.nom} sousTitre={`Fiche d'identité · ${ha(surf)} · ${STATUTS_FONCIER[p.statut].nom}`}
        pied={<>
          <a className="btn btn-ghost mr-auto" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${c[0].toFixed(6)}&mlon=${c[1].toFixed(6)}#map=17/${c[0].toFixed(6)}/${c[1].toFixed(6)}`}><ExternalLink />Voir sur OpenStreetMap</a>
          <button className="btn btn-outline" onClick={fermer}>Fermer</button>
          {gerer && <><button className="btn btn-outline" onClick={() => setEdit({ sol: p.sol ?? "", irrigation: p.irrigation ?? "", note: p.note ?? "" })}><Pencil />Caractéristiques</button><button className="btn btn-outline" onClick={retracer}><Pencil />Modifier le tracé</button><button className="btn btn-primary" onClick={() => setStatut({ statut: p.statut, motif: "" })}><History />Changer le statut</button></>}
        </>}>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="chiffre"><p>Surface tracée</p><b>{ha(surf)}</b><span>{p.polygone.length} sommets GPS</span></div>
          <div className="chiffre"><p>Statut</p><b>{STATUTS_FONCIER[p.statut].nom}</b><span>{foyers.length ? "Bloquée par un foyer" : "—"}</span></div>
          <div className="chiffre"><p>Sol</p><b className="text-base">{p.sol ?? "—"}</b></div>
          <div className="chiffre"><p>Irrigation</p><b className="text-base">{p.irrigation ?? "—"}</b></div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Centre : {c[0].toFixed(5)}, {c[1].toFixed(5)}{p.note ? ` · ${p.note}` : ""}</p>
        <h4 className="mt-5 text-sm font-bold">État actuel</h4>
        {enCours ? (
          <div className="mt-2 rounded-lg border p-4">
            <p className="text-sm font-semibold">{enCours.u.culture ?? enCours.u.nom} · {enCours.p.nom}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">Stade : <b className="text-foreground">{dernierStade(d, enCours.p.id, enCours.u.id) ?? "pas encore déclaré"}</b> · avancement {enCours.avancement} % · {enCours.u.quantite} ha déclarés pour la campagne
              {Math.abs(enCours.u.quantite - surf) / Math.max(surf, 0.01) > 0.05 && <span className="text-destructive"> (le tracé mesure {ha(surf)})</span>}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">Rendement attendu : <b className="text-foreground">{(enCours.u.rendementPrevuKgHa ?? 0).toLocaleString("fr-FR")} kg/ha</b>, soit {kg((enCours.u.rendementPrevuKgHa ?? 0) * enCours.u.quantite)} pour la parcelle{enCours.recolteKg ? ` · déjà récolté ${kg(enCours.recolteKg)}` : ""}</p>
            {foyers.length > 0 && <p className="controle controle-rouge mt-3"><Lock size={15} /><span><b>Parcelle bloquée</b> : {foyers.map((i) => `${i.maladie} (${i.statut === "detecte" ? "non traitée" : i.statut === "en_traitement" ? "en traitement" : "sous surveillance"})`).join(", ")}. Aucun nouveau stade ni aucune récolte ne peut être déclaré avant la guérison.</span></p>}
          </div>
        ) : <p className="mt-2 text-sm text-muted-foreground">Aucune culture en cours sur cette parcelle.</p>}
        <h4 className="mt-5 text-sm font-bold">Historique des cycles de culture ({cycles.length})</h4>
        {cycles.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Aucun cycle enregistré.</p> : (
          <div className="scroll-x"><table className="data-table mt-2 min-w-[640px]"><thead><tr><th>Campagne</th><th>Culture</th><th>Période</th><th className="text-right">Rendement prévu</th><th className="text-right">Rendement réel</th>{finances && <th className="text-right">Coût par kg</th>}<th>État</th></tr></thead><tbody>
            {cycles.map((x) => <tr key={x.p.id + x.u.id}><td className="text-sm font-semibold">{x.p.nom}</td><td className="text-sm">{x.u.culture ?? "—"}</td><td className="whitespace-nowrap text-xs">{dateFr(x.p.debutPrevu)} au {dateFr(x.p.finPrevue)}</td>
              <td className="text-right text-sm tabular">{(x.u.rendementPrevuKgHa ?? 0).toLocaleString("fr-FR")} kg/ha</td>
              <td className={`text-right text-sm font-semibold tabular ${x.rendementReel !== null && x.u.rendementPrevuKgHa && x.rendementReel < x.u.rendementPrevuKgHa * 0.9 ? "text-destructive" : ""}`}>{x.rendementReel === null ? "—" : `${Math.round(x.rendementReel).toLocaleString("fr-FR")} kg/ha`}</td>
              {finances && <td className="text-right text-sm tabular">{x.coutKg === null ? "—" : fcfa(x.coutKg)}</td>}
              <td><span className={`tag ${x.enCours ? "tag-attente" : "tag-ok"}`}>{x.enCours ? "En cours" : "Terminé"}</span></td></tr>)}
          </tbody></table></div>
        )}
        {gerer && libres.length > 0 && <button className="btn btn-outline btn-sm mt-3" onClick={() => setLier(libres[0].cle)}><Link2 />Rattacher une culture de campagne</button>}
        <h4 className="mt-5 text-sm font-bold">Journal de la parcelle</h4>
        <ol className="histo mt-2">{[...p.historique].reverse().map((h, i) => <li key={i}><b className="text-sm">{h.quoi}</b><span className="text-xs text-muted-foreground">{dateHeureFr(h.le)} · {d.utilisateurs.find((u) => u.id === h.par)?.nom ?? "—"}</span></li>)}</ol>
        <p className="text-xs leading-5 text-muted-foreground">L'historique ne s'efface pas : chaque changement de tracé ou de statut s'ajoute et est aussi scellé dans le journal d'audit.</p>
      </Dialog>
      <Dialog ouvert={!!statut} fermer={() => setStatut(null)} icone={History} titre={`Changer le statut · ${p.nom}`} sousTitre="Le changement et son motif sont conservés dans l'historique de la parcelle."
        pied={<><button className="btn btn-outline" onClick={() => setStatut(null)}>Annuler</button><button className="btn btn-primary" onClick={changerStatut}><Check />Enregistrer</button></>}>
        {statut && <div className="grid gap-4">
          <div className="grid gap-2 sm:grid-cols-2">{(Object.keys(STATUTS_FONCIER) as StatutFoncier[]).map((k) => <button type="button" key={k} className={`btn ${statut.statut === k ? "btn-primary" : "btn-outline"}`} onClick={() => setStatut({ ...statut, statut: k })}>{STATUTS_FONCIER[k].nom}</button>)}</div>
          <Field label="Motif"><input className="input" value={statut.motif} onChange={(e) => setStatut({ ...statut, motif: e.target.value })} placeholder="Ex. : repos du sol après trois cycles" /></Field>
        </div>}
      </Dialog>
      <Dialog ouvert={lier !== null} fermer={() => setLier(null)} icone={Link2} titre={`Rattacher une culture · ${p.nom}`} sousTitre="La culture d'une campagne en cours est liée à cette parcelle : elle alimente sa fiche et son historique."
        pied={<><button className="btn btn-outline" onClick={() => setLier(null)}>Annuler</button><button className="btn btn-primary" onClick={rattacher}><Check />Rattacher</button></>}>
        <Field label="Culture de campagne"><select className="input" value={lier ?? ""} onChange={(e) => setLier(e.target.value)}>{libres.map((x) => <option key={x.cle} value={x.cle}>{x.nom}</option>)}</select></Field>
      </Dialog>
      <Dialog ouvert={!!edit} fermer={() => setEdit(null)} icone={Pencil} titre={`Caractéristiques · ${p.nom}`} pied={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        majFoncier("Caractéristiques de parcelle modifiées", p.nom, `Sol : ${edit!.sol || "—"} · irrigation : ${edit!.irrigation || "—"}`, (f) => ({ ...f, parcelles: f.parcelles.map((x) => (x.id === p.id ? { ...x, sol: edit!.sol.trim() || undefined, irrigation: edit!.irrigation.trim() || undefined, note: edit!.note.trim() || undefined, historique: [...x.historique, { le: new Date().toISOString(), par: moi.id, quoi: `Caractéristiques : sol ${edit!.sol || "—"}, irrigation ${edit!.irrigation || "—"}` }] } : x)) }));
        setEdit(null); toast("Caractéristiques enregistrées.");
      }}><Check />Enregistrer</button></>}>
        {edit && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type de sol"><input className="input" value={edit.sol} onChange={(e) => setEdit({ ...edit, sol: e.target.value })} /></Field>
          <Field label="Irrigation"><input className="input" value={edit.irrigation} onChange={(e) => setEdit({ ...edit, irrigation: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="Observation"><input className="input" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field></div>
        </div>}
      </Dialog>
    </>
  );
}

