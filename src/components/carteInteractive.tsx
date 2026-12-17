// Carte interactive : fond OpenStreetMap adouci (quand il est accessible), contours du Cameroun et des pays voisins
// (Natural Earth, domaine public) toujours dessinés, bulles de synthèse par zone et points individuels.
// Glisser pour déplacer, molette / pincement / double-clic pour zoomer.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Plus, Minus, Maximize2, Layers } from "lucide-react";
import pays from "@/assets/pays-afrique-centrale.json";

export interface Marqueur { id: string; pos: [number, number]; couleur: string; titre: string; sous?: string; alerte?: boolean }
export interface Bulle { id: string; pos: [number, number]; valeur: number; libelle: string; detail?: string; zoomVers?: number; points?: [number, number][] }
export interface Repere { pos: [number, number]; nom: string; niveau: "ville" | "quartier" }
export interface Cadrage { points: [number, number][]; n: number; zMax?: number }

const lonM = (lon: number) => (lon + 180) / 360;
const latM = (lat: number) => { const r = (lat * Math.PI) / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
const mLon = (m: number) => m * 360 - 180;
const mLat = (m: number) => { const n = Math.PI - 2 * Math.PI * m; return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
const ZMIN = 4.6, ZMAX = 17.5;
const CAMEROUN = { lat: 7.3, lon: 12.35, z: 5.9 };
type Pays = { id: string; nom: string; polys: [number, number][][][] };

export function CarteInteractive({ marqueurs, bulles, seuilPoints = 9.5, couleurBulle = "#1d6b47", onMarqueur, onBulle, enfants, hauteur = 560, cadrage, initial, reperes = [] }: {
  marqueurs: Marqueur[]; bulles: (z: number) => Bulle[]; seuilPoints?: number; couleurBulle?: string;
  onMarqueur?: (id: string) => void; onBulle?: (b: Bulle) => void; enfants?: ReactNode; hauteur?: number | string;
  /** demande de recadrage sur des points (change de « n » pour déclencher) */
  cadrage?: Cadrage | null;
  /** points à montrer au premier affichage */
  initial?: [number, number][];
  /** noms de villes et de quartiers, dessinés quand le fond de carte n'est pas disponible */
  reperes?: Repere[];
}) {
  const boite = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState({ w: 800, h: 560 });
  const [vue, setVue] = useState({ mx: lonM(CAMEROUN.lon), my: latM(CAMEROUN.lat), z: CAMEROUN.z });
  const [fond, setFond] = useState(true);
  const [echecs, setEchecs] = useState(0);
  const [survol, setSurvol] = useState<{ x: number; y: number; titre: string; sous?: string } | null>(null);
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const glisse = useRef<{ x: number; y: number; mx: number; my: number; dist?: number; z?: number; bouge: boolean } | null>(null);

  useEffect(() => {
    const el = boite.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setTaille({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  // cadrer un ensemble de points : centre de leur emprise et zoom qui les fait tenir avec une marge
  const cadrer = (pts: [number, number][], zMax = 14) => {
    if (!pts.length) return;
    const xs = pts.map((q) => lonM(q[1])), ys = pts.map((q) => latM(q[0]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = Math.max(200, taille.w - 90), H = Math.max(160, taille.h - 110);
    const zx = x1 > x0 ? Math.log2(W / ((x1 - x0) * 256)) : zMax, zy = y1 > y0 ? Math.log2(H / ((y1 - y0) * 256)) : zMax;
    setVue({ mx: (x0 + x1) / 2, my: (y0 + y1) / 2, z: Math.min(zMax, Math.max(ZMIN, Math.min(zx, zy))) });
  };
  const premier = useRef(true);
  useEffect(() => {
    if (!premier.current || taille.w === 800 && taille.h === 560) return;
    premier.current = false;
    if (initial?.length) cadrer(initial, 7.2); else if (taille.w < 520) setVue((v) => ({ ...v, z: CAMEROUN.z - 0.8 }));
  }, [taille.w, taille.h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (cadrage) cadrer(cadrage.points, cadrage.zMax); }, [cadrage?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSurvol(null); }, [vue.z, cadrage?.n]);

  const echelle = 256 * 2 ** vue.z;
  const versEcran = (lat: number, lon: number): [number, number] => [(lonM(lon) - vue.mx) * echelle + taille.w / 2, (latM(lat) - vue.my) * echelle + taille.h / 2];
  const zoomerEn = (dz: number, sx = taille.w / 2, sy = taille.h / 2) => setVue((v) => {
    const z = Math.min(ZMAX, Math.max(ZMIN, v.z + dz));
    const e0 = 256 * 2 ** v.z, e1 = 256 * 2 ** z;
    const wx = v.mx + (sx - taille.w / 2) / e0, wy = v.my + (sy - taille.h / 2) / e0; // point du monde sous le curseur
    return { z, mx: wx - (sx - taille.w / 2) / e1, my: wy - (sy - taille.h / 2) / e1 };
  });

  // tuiles OpenStreetMap
  const tz = Math.min(18, Math.max(3, Math.round(vue.z)));
  const k = 2 ** (vue.z - tz), t = 256 * k;
  const cx = vue.mx * 256 * 2 ** tz, cy = vue.my * 256 * 2 ** tz;
  const tuiles: { cle: string; url: string; x: number; y: number }[] = [];
  if (fond && echecs < 12) {
    const x0 = Math.floor((cx - taille.w / 2 / k) / 256), x1 = Math.floor((cx + taille.w / 2 / k) / 256);
    const y0 = Math.floor((cy - taille.h / 2 / k) / 256), y1 = Math.floor((cy + taille.h / 2 / k) / 256);
    const n = 2 ** tz;
    for (let x = x0; x <= x1; x++) for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) {
      const xx = ((x % n) + n) % n;
      tuiles.push({ cle: `${tz}/${x}/${y}`, url: `https://tile.openstreetmap.org/${tz}/${xx}/${y}.png`, x: (x * 256 - cx) * k + taille.w / 2, y: (y * 256 - cy) * k + taille.h / 2 });
    }
  }
  const fondActif = tuiles.length > 0;

  // contours des pays
  const chemins = useMemo(() => (pays as Pays[]).map((p) => ({ id: p.id, nom: p.nom, polys: p.polys })), []);
  const tracer = (polys: [number, number][][][]) => polys.map((poly) => poly.map((ring) => ring.map(([lon, lat], i) => { const [x, y] = versEcran(lat, lon); return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join("") + "Z").join("")).join("");

  const modePoints = vue.z >= seuilPoints;
  const bl = modePoints ? [] : bulles(vue.z);
  const maxB = Math.max(1, ...bl.map((b) => b.valeur));

  // interactions : glisser, pincer, molette, double-clic
  const bas = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ps = [...pointeurs.current.values()];
    glisse.current = ps.length === 2
      ? { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2, mx: vue.mx, my: vue.my, dist: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), z: vue.z, bouge: true }
      : { x: e.clientX, y: e.clientY, mx: vue.mx, my: vue.my, bouge: false };
  };
  const bouge = (e: React.PointerEvent) => {
    if (!pointeurs.current.has(e.pointerId) || !glisse.current) return;
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = glisse.current, ps = [...pointeurs.current.values()];
    if (ps.length === 2 && g.dist && g.z !== undefined) {
      const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
      const r = boite.current!.getBoundingClientRect();
      const z = Math.min(ZMAX, Math.max(ZMIN, g.z + Math.log2(d / g.dist)));
      const sx = (ps[0].x + ps[1].x) / 2 - r.left, sy = (ps[0].y + ps[1].y) / 2 - r.top;
      const e0 = 256 * 2 ** g.z, e1 = 256 * 2 ** z;
      const wx = g.mx + (g.x - r.left - taille.w / 2) / e0, wy = g.my + (g.y - r.top - taille.h / 2) / e0;
      setVue({ z, mx: wx - (sx - taille.w / 2) / e1, my: wy - (sy - taille.h / 2) / e1 });
      return;
    }
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) g.bouge = true;
    setVue((v) => ({ ...v, mx: g.mx - dx / (256 * 2 ** v.z), my: g.my - dy / (256 * 2 ** v.z) }));
  };
  const haut = (e: React.PointerEvent) => {
    pointeurs.current.delete(e.pointerId);
    if (pointeurs.current.size === 0) setTimeout(() => { glisse.current = null; }, 0);
    else { const [p] = [...pointeurs.current.values()]; glisse.current = { x: p.x, y: p.y, mx: vue.mx, my: vue.my, bouge: true }; }
  };
  useEffect(() => {
    const el = boite.current; if (!el) return;
    const roue = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomerEn(-Math.sign(e.deltaY) * (e.ctrlKey ? 0.25 : 0.5), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener("wheel", roue, { passive: false });
    return () => el.removeEventListener("wheel", roue);
  });
  const clicPermis = () => !glisse.current?.bouge;

  return (
    <div className="carte-i" style={{ height: hauteur }}>
      <div ref={boite} className={`carte-i-zone ${fondActif ? "avec-fond" : "sans-fond"}`} onPointerDown={bas} onPointerMove={bouge} onPointerUp={haut} onPointerCancel={haut}
        onDoubleClick={(e) => { const r = boite.current!.getBoundingClientRect(); zoomerEn(1, e.clientX - r.left, e.clientY - r.top); }} role="application" aria-label="Carte : glisser pour déplacer, molette ou pincement pour zoomer">
        <div className="carte-i-tuiles" aria-hidden="true">
          {tuiles.map((x) => <img key={x.cle} src={x.url} alt="" draggable={false} style={{ left: x.x, top: x.y, width: t + 0.5, height: t + 0.5 }} onLoad={(e) => e.currentTarget.classList.add("ok")} onError={() => setEchecs((n) => n + 1)} />)}
        </div>
        <svg className="carte-i-svg" width={taille.w} height={taille.h}>
          {/* frontières au 1:50 000 000 : utiles à petite échelle, trop grossières en ville */}
          {vue.z < 8.6 && chemins.map((p) => <path key={p.id} d={tracer(p.polys)} className={p.id === "120" ? "carte-i-cmr" : "carte-i-voisin"} fillRule="evenodd" />)}
          {!fondActif && reperes.filter((r) => (r.niveau === "ville" ? vue.z >= 6.8 && !bl.some((b) => b.libelle === r.nom) : vue.z >= 11.2)).map((r) => {
            const [x, y] = versEcran(r.pos[0], r.pos[1]);
            if (x < -80 || y < -30 || x > taille.w + 80 || y > taille.h + 30) return null;
            return <g key={r.niveau + r.nom} transform={`translate(${x},${y})`} className={`carte-i-repere ${r.niveau}`}>{r.niveau === "ville" && <circle r="3" />}<text y={r.niveau === "ville" ? -7 : 0} textAnchor="middle">{r.nom}</text></g>;
          })}
          {!modePoints && bl.map((b) => {
            const [x, y] = versEcran(b.pos[0], b.pos[1]);
            if (x < -60 || y < -60 || x > taille.w + 60 || y > taille.h + 60) return null;
            const rr = 9 + 27 * Math.sqrt(b.valeur / maxB);
            return (
              <g key={b.id} className="carte-i-bulle" transform={`translate(${x},${y})`} onClick={() => clicPermis() && onBulle?.(b)}
                onPointerEnter={() => setSurvol({ x, y: y - rr, titre: b.libelle, sous: b.detail })} onPointerLeave={() => setSurvol(null)}>
                <circle r={rr + 5} fill={couleurBulle} opacity=".14" />
                <circle r={rr} fill={couleurBulle} opacity=".88" stroke="#fff" strokeWidth="2" />
                {rr >= 14 && <text y="4.5" textAnchor="middle" className="carte-i-valeur">{b.valeur.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</text>}
                <text y={rr + 15} textAnchor="middle" className="carte-i-nom">{b.libelle}</text>
              </g>
            );
          })}
          {modePoints && marqueurs.map((m) => {
            const [x, y] = versEcran(m.pos[0], m.pos[1]);
            if (x < -20 || y < -20 || x > taille.w + 20 || y > taille.h + 20) return null;
            const r = vue.z > 13 ? 9 : 7;
            return (
              <g key={m.id} className="carte-i-point" transform={`translate(${x},${y})`} onClick={() => clicPermis() && onMarqueur?.(m.id)}
                onPointerEnter={() => setSurvol({ x, y: y - r - 2, titre: m.titre, sous: m.sous })} onPointerLeave={() => setSurvol(null)}>
                {m.alerte && <circle r={r + 5} fill="none" stroke="#c8553d" strokeWidth="2" strokeDasharray="3 2.5" />}
                <circle r={r} fill={m.couleur} stroke="#fff" strokeWidth="2.2" />
                {vue.z > 13.5 && <text y={r + 13} textAnchor="middle" className="carte-i-nom petit">{m.titre}</text>}
              </g>
            );
          })}
        </svg>
        {survol && <div className="carte-i-bulle-info" style={{ left: survol.x, top: survol.y }}><b>{survol.titre}</b>{survol.sous && <span>{survol.sous}</span>}</div>}
      </div>
      <div className="carte-i-controles">
        <button type="button" onClick={() => zoomerEn(1)} aria-label="Zoomer"><Plus size={18} /></button>
        <button type="button" onClick={() => zoomerEn(-1)} aria-label="Dézoomer"><Minus size={18} /></button>
        <button type="button" onClick={() => (initial?.length ? cadrer(initial, 7.2) : setVue({ mx: lonM(CAMEROUN.lon), my: latM(CAMEROUN.lat), z: taille.w < 520 ? CAMEROUN.z - 0.8 : CAMEROUN.z }))} aria-label="Voir tous les prospects"><Maximize2 size={16} /></button>
        <button type="button" onClick={() => { setFond((f) => !f); setEchecs(0); }} aria-label={fond ? "Masquer le fond de carte" : "Afficher le fond de carte"} aria-pressed={fond} className={fond ? "actif" : ""}><Layers size={16} /></button>
      </div>
      <div className="carte-i-niveau">{modePoints ? "Prospects" : vue.z < 6.6 ? "Régions" : "Villes"} · zoom {vue.z.toFixed(1)}</div>
      {enfants}
      <p className="carte-i-credit">{fondActif ? "Fond © contributeurs OpenStreetMap · " : fond && echecs >= 12 ? "Fond de carte indisponible ici · " : ""}Frontières : Natural Earth</p>
    </div>
  );
}

export const centreDe = (l: [number, number][]): [number, number] => [l.reduce((s, p) => s + p[0], 0) / Math.max(1, l.length), l.reduce((s, p) => s + p[1], 0) / Math.max(1, l.length)];
export { mLat, mLon };
