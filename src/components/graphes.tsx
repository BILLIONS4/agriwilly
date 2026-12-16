// Graphiques partagés par la comptabilité analytique et le centre de pilotage :
// flux mensuels (encaissements et décaissements), trésorerie cumulée, jauges de rendement.
import { useEffect, useRef, useState } from "react";
import { fcfa } from "@/lib/calc";

/** Largeur réelle du conteneur : le graphique est dessiné à sa taille, les textes gardent leur taille de lecture */
function useLargeur(defaut = 760) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(defaut);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const maj = () => setW(Math.max(320, Math.round(el.clientWidth)));
    maj();
    const ro = new ResizeObserver(maj); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const MOIS_C = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const moisCourt = (m: string) => `${MOIS_C[Number(m.slice(5, 7)) - 1]}${m.slice(5, 7) === "01" ? " " + m.slice(2, 4) : ""}`;
const MOIS_L = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const moisLong = (m: string) => `${MOIS_L[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const court = (v: number) => {
  const a = Math.abs(v);
  const t = a >= 1e6 ? (a / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " M" : a >= 1000 ? Math.round(a / 1000) + " k" : String(Math.round(a));
  return (v < 0 ? "−" : "") + t;
};
/** Graduations « rondes » entre 0 et max */
function graduations(max: number, n = 4) {
  if (max <= 0) return [0];
  const brut = max / n, p = 10 ** Math.floor(Math.log10(brut)), pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= brut) ?? brut;
  return Array.from({ length: Math.ceil(max / pas) + 1 }, (_, i) => i * pas);
}

/** Encaissements et décaissements, mois par mois (deux séries, même échelle) */
export function FluxColonnes({ lignes }: { lignes: { mois: string; encaissements: number; decaissements: number }[] }) {
  const [ref, W] = useLargeur();
  const H = 250, G = 46, B = 28;
  const max = Math.max(1, ...lignes.flatMap((l) => [l.encaissements, l.decaissements]));
  const ticks = graduations(max), top = ticks[ticks.length - 1] || 1;
  const pasX = (W - G - 8) / Math.max(1, lignes.length), bw = Math.min(16, pasX * 0.32);
  const y = (v: number) => H - B - (v / top) * (H - B - 14);
  return (
    <div ref={ref}>
      <div className="legende"><span><i className="leg-enc" />Encaissements</span><span><i className="leg-dec" />Décaissements</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="graphe" role="img" aria-label="Encaissements et décaissements par mois">
        {ticks.map((t) => <g key={t}><line x1={G} x2={W - 4} y1={y(t)} y2={y(t)} className="g-grille" /><text x={G - 8} y={y(t) + 4} textAnchor="end" className="g-axe">{court(t)}</text></g>)}
        {lignes.map((l, i) => {
          const cx = G + pasX * i + pasX / 2;
          return (
            <g key={l.mois} className="g-groupe">
              <rect x={cx - pasX / 2} y={8} width={pasX} height={H - B - 8} className="g-zone"><title>{`${moisCourt(l.mois)} — encaissé ${fcfa(l.encaissements)}, décaissé ${fcfa(l.decaissements)}, solde ${fcfa(l.encaissements - l.decaissements)}`}</title></rect>
              {l.encaissements > 0 && <path d={barre(cx - bw - 1, y(l.encaissements), bw, H - B)} className="g-enc" />}
              {l.decaissements > 0 && <path d={barre(cx + 1, y(l.decaissements), bw, H - B)} className="g-dec" />}
              {(pasX >= 36 || i % 2 === (lignes.length - 1) % 2) && <text x={cx} y={H - 8} textAnchor="middle" className="g-axe">{moisCourt(l.mois)}</text>}
            </g>
          );
        })}
        <line x1={G} x2={W - 4} y1={H - B} y2={H - B} className="g-base" />
      </svg>
    </div>
  );
}
/** Colonne aux coins supérieurs arrondis (4 px), posée sur la ligne de base */
const barre = (x: number, y0: number, w: number, base: number) => {
  const r = Math.min(4, w / 2, (base - y0) / 2);
  return `M${x},${base} V${y0 + r} Q${x},${y0} ${x + r},${y0} H${x + w - r} Q${x + w},${y0} ${x + w},${y0 + r} V${base} Z`;
};

/** Trésorerie cumulée : une courbe, une ligne zéro, la dernière valeur étiquetée */
export function TresoCourbe({ lignes, libelle = moisCourt }: { lignes: { mois: string; cumul: number }[]; libelle?: (m: string) => string }) {
  const [ref, W] = useLargeur();
  const H = 220, G = 46, B = 28;
  const vals = lignes.map((l) => l.cumul);
  const min = Math.min(0, ...vals), max = Math.max(0, ...vals);
  const amp = max - min || 1;
  const lo = min - amp * 0.08, hi = max + amp * 0.12;
  const x = (i: number) => G + 10 + (i * (W - G - 70)) / Math.max(1, lignes.length - 1);
  const y = (v: number) => 12 + ((hi - v) / (hi - lo)) * (H - B - 12);
  const pts = lignes.map((l, i) => [x(i), y(l.cumul)] as const);
  const der = lignes[lignes.length - 1];
  return (
    <div ref={ref}>
    <svg viewBox={`0 0 ${W} ${H}`} className="graphe" role="img" aria-label="Trésorerie cumulée">
      <line x1={G} x2={W - 4} y1={y(0)} y2={y(0)} className="g-zero" />
      <text x={G - 8} y={y(0) + 4} textAnchor="end" className="g-axe">0</text>
      {max > 0 && Math.abs(y(max) - y(0)) >= 16 && <text x={G - 8} y={y(max) + 4} textAnchor="end" className="g-axe">{court(max)}</text>}
      {min < 0 && Math.abs(y(min) - y(0)) >= 16 && <text x={G - 8} y={y(min) + 4} textAnchor="end" className="g-axe">{court(min)}</text>}
      <path d={`M${pts.map(([a, b]) => `${a},${b}`).join(" L")} L${pts[pts.length - 1]?.[0]},${y(0)} L${pts[0]?.[0]},${y(0)} Z`} className="g-aire" />
      <polyline points={pts.map(([a, b]) => `${a},${b}`).join(" ")} className="g-trait" />
      {pts.map(([a, b], i) => <g key={lignes[i].mois}><circle cx={a} cy={b} r="11" className="g-cible"><title>{`${libelle(lignes[i].mois)} : ${fcfa(lignes[i].cumul)}`}</title></circle><circle cx={a} cy={b} r="4" className={lignes[i].cumul < 0 ? "g-point g-neg" : "g-point"} pointerEvents="none" /></g>)}
      {der && <text x={pts[pts.length - 1][0] + 8} y={pts[pts.length - 1][1] + 4} className="g-val">{court(der.cumul)}</text>}
      {lignes.map((l, i) => ((W - G - 70) / Math.max(1, lignes.length - 1) >= 36 || i % 2 === (lignes.length - 1) % 2) && <text key={l.mois} x={x(i)} y={H - 8} textAnchor="middle" className="g-axe">{libelle(l.mois)}</text>)}
    </svg>
    </div>
  );
}

/** Barre de rendement : prévu (repère) contre réel, en % de l'objectif */
export function Jauge({ valeur, repere = 100 }: { valeur: number | null; repere?: number }) {
  const v = valeur ?? 0, max = Math.max(120, v);
  return (
    <div className="jauge" title={valeur === null ? "Pas encore de récolte" : `${Math.round(v)} % de l'objectif`}>
      <span className={v >= repere ? "jauge-ok" : v >= repere * 0.8 ? "jauge-moy" : "jauge-bas"} style={{ width: `${(Math.min(v, max) / max) * 100}%` }} />
      <i style={{ left: `${(repere / max) * 100}%` }} />
    </div>
  );
}
