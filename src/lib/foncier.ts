// Foncier : géométrie des parcelles (polygones GPS), statut, blocage sanitaire et historique des cycles de culture
import type { Donnees, ParcelleFonciere, StatutFoncier, Incident, Projet, Unite } from "./types";
import { avancementUnite } from "./calc";

export const STATUTS_FONCIER: Record<StatutFoncier, { nom: string; classe: string }> = {
  cultivee: { nom: "Cultivée", classe: "f-cultivee" },
  jachere: { nom: "En jachère", classe: "f-jachere" },
  non_exploitee: { nom: "Non exploitée", classe: "f-non" },
  infrastructure: { nom: "Bâtiments et pistes", classe: "f-infra" },
};

// ── Géométrie : projection locale en mètres (précise à l'échelle d'une exploitation) ──
const M_LAT = 110574;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
export function versMetres(pts: [number, number][], origine: [number, number]): [number, number][] {
  return pts.map(([la, lo]) => [(lo - origine[1]) * mLng(origine[0]), (la - origine[0]) * M_LAT]);
}
export function versGps(xy: [number, number], origine: [number, number]): [number, number] {
  return [origine[0] + xy[1] / M_LAT, origine[1] + xy[0] / mLng(origine[0])];
}
/** Surface d'un polygone GPS, en hectares (formule du lacet) */
export function surfaceHa(poly: [number, number][]): number {
  if (poly.length < 3) return 0;
  const o = poly[0];
  const p = versMetres(poly, o);
  let s = 0;
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2 / 10000;
}
export function centre(poly: [number, number][]): [number, number] {
  return [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
}
export function pointDansPolygone(pt: [number, number], poly: [number, number][]): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if ((yi > pt[0]) !== (yj > pt[0]) && pt[1] < ((xj - xi) * (pt[0] - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

// ── Liens entre parcelles foncières et cultures des campagnes ──
export const cultures = (d: Donnees, parcelleId: string) =>
  d.projets.flatMap((p) => p.unites.filter((u) => u.parcelleId === parcelleId).map((u) => ({ p, u })));
export const cultureEnCours = (d: Donnees, parcelleId: string) => cultures(d, parcelleId).find((x) => x.p.statut === "actif");

/** Foyers actifs (détectés, en traitement ou sous surveillance) d'une culture */
export const foyersActifs = (d: Donnees, projetId: string, uniteId: string): Incident[] =>
  (d.agri?.incidents ?? []).filter((i) => i.projetId === projetId && i.uniteId === uniteId && (i.statut === "detecte" || i.statut === "en_traitement" || i.statut === "surveillance"));
/** Une parcelle porteuse d'un foyer actif est bloquée : pas de nouveau stade ni de récolte jusqu'à la guérison */
export const estBloquee = (d: Donnees, projetId: string, uniteId: string) => foyersActifs(d, projetId, uniteId).length > 0;
export const raisonBlocage = (d: Donnees, projetId: string, uniteId: string) => {
  const l = foyersActifs(d, projetId, uniteId);
  return l.length ? `${l.map((i) => i.maladie).join(", ")} : foyer ${l.length > 1 ? "s actifs" : "actif"} depuis le ${l.map((i) => i.detecteLe).sort()[0].split("-").reverse().join("/")}` : "";
};

/** Dernier stade validé d'une culture */
export function dernierStade(d: Donnees, projetId: string, uniteId: string) {
  return d.avancements.filter((a) => a.projetId === projetId && a.uniteId === uniteId && a.statut === "validee").sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.stade;
}

export interface Cycle { p: Projet; u: Unite; enCours: boolean; recolteKg: number; perteKg: number; rendementReel: number | null; coutDirect: number; coutKg: number | null; avancement: number }
/** Historique des cycles de culture d'une parcelle (du plus récent au plus ancien) */
export function historiqueCycles(d: Donnees, parcelleId: string): Cycle[] {
  return cultures(d, parcelleId).map(({ p, u }) => {
    const avs = d.avancements.filter((a) => a.projetId === p.id && a.uniteId === u.id && a.statut === "validee");
    const recolteKg = avs.reduce((s, a) => s + (a.recolteKg ?? 0), 0);
    const perteKg = avs.reduce((s, a) => s + (a.perteKg ?? 0), 0);
    const coutDirect = d.depenses.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee").reduce((s, x) => s + x.montant, 0);
    const net = recolteKg - perteKg;
    return { p, u, enCours: p.statut === "actif", recolteKg, perteKg, rendementReel: recolteKg && u.quantite ? net / u.quantite : null, coutDirect, coutKg: net > 0 ? coutDirect / net : null, avancement: avancementUnite(d, p.id, u.id) };
  }).sort((a, b) => (a.p.debutPrevu < b.p.debutPrevu ? 1 : -1));
}

/** Synthèse des surfaces de l'exploitation, par statut */
export function syntheseFoncier(parcelles: ParcelleFonciere[]) {
  const par = (s: StatutFoncier) => parcelles.filter((x) => x.statut === s).reduce((t, x) => t + surfaceHa(x.polygone), 0);
  const total = parcelles.reduce((t, x) => t + surfaceHa(x.polygone), 0);
  return { total, cultivee: par("cultivee"), jachere: par("jachere"), non_exploitee: par("non_exploitee"), infrastructure: par("infrastructure") };
}

/** Distance en mètres entre un point GPS et une parcelle (0 si le point est dedans) */
export function distanceParcelle(pt: [number, number], poly: [number, number][]): number {
  if (pointDansPolygone(pt, poly)) return 0;
  const [p] = versMetres([pt], poly[0]);
  const xy = versMetres(poly, poly[0]);
  let min = Infinity;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i], b = xy[(i + 1) % xy.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    min = Math.min(min, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)));
  }
  return min;
}
