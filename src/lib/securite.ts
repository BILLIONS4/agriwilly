// Sécurité locale de l'application
// - codes personnels hachés (PBKDF2-SHA-256, sel aléatoire par utilisateur, 210 000 itérations) : jamais stockés en clair
// - verrouillage après 5 codes faux (5 min), puis 15 min, puis 60 min
// - fermeture automatique de la session après 15 minutes d'inactivité
// - limitation des essais de clé d'activation
// En production, l'authentification passe par Supabase Auth (mots de passe hachés côté serveur, bcrypt) et les règles RLS.

const ITERATIONS = 210_000;
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriver(code: string, sel: Uint8Array, iterations: number) {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sel as BufferSource, iterations }, cle, 256);
}

/** Renvoie « pbkdf2$itérations$sel$empreinte » */
export async function hacherCode(code: string): Promise<string> {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${b64(sel)}$${b64(await deriver(code, sel, ITERATIONS))}`;
}

/** Comparaison en temps constant de l'empreinte */
export async function verifierCode(code: string, stocke: string): Promise<boolean> {
  const [algo, it, sel, emp] = stocke.split("$");
  if (algo !== "pbkdf2" || !sel || !emp) return false;
  const calc = new Uint8Array(await deriver(code, deB64(sel), Number(it)));
  const att = deB64(emp);
  if (calc.length !== att.length) return false;
  let diff = 0;
  for (let i = 0; i < calc.length; i++) diff |= calc[i] ^ att[i];
  return diff === 0;
}

/** Règles d'un code personnel : 4 à 6 chiffres, pas de suite ni de répétition évidente */
export function problemeCode(code: string): string | null {
  if (!/^\d{4,6}$/.test(code)) return "Le code personnel doit contenir de 4 à 6 chiffres.";
  if (/^(\d)\1+$/.test(code)) return "Ce code est trop facile à deviner (chiffres identiques).";
  const croissant = "0123456789", decroissant = "9876543210";
  if (croissant.includes(code) || decroissant.includes(code)) return "Ce code est trop facile à deviner (suite de chiffres).";
  if (["1212", "2580", "1004", "2000", "1990", "0852"].includes(code)) return "Ce code est trop courant. Choisissez-en un autre.";
  return null;
}

// ───────── Verrouillage après échecs ─────────
const CLE_VERROU = "ppm-verrous";
type Verrou = { echecs: number; jusqua?: number; paliers: number };
const lire = (): Record<string, Verrou> => { try { return JSON.parse(localStorage.getItem(CLE_VERROU) ?? "{}"); } catch { return {}; } };
const ecrire = (v: Record<string, Verrou>) => { try { localStorage.setItem(CLE_VERROU, JSON.stringify(v)); } catch { /* ignoré */ } };
const DUREES = [5, 15, 60]; // minutes
export const ESSAIS_MAX = 5;

/** Minutes restantes avant déverrouillage, ou 0 */
export function minutesVerrou(cle: string): number {
  const v = lire()[cle];
  if (!v?.jusqua) return 0;
  const reste = v.jusqua - Date.now();
  return reste > 0 ? Math.ceil(reste / 60000) : 0;
}
/** Enregistre un échec ; renvoie le nombre d'essais restants (0 = verrouillé) */
export function noterEchec(cle: string): number {
  const tous = lire();
  const v = tous[cle] ?? { echecs: 0, paliers: 0 };
  if (v.jusqua && v.jusqua < Date.now()) v.jusqua = undefined;
  v.echecs += 1;
  let restants = ESSAIS_MAX - v.echecs;
  if (restants <= 0) {
    v.jusqua = Date.now() + DUREES[Math.min(v.paliers, DUREES.length - 1)] * 60000;
    v.paliers += 1; v.echecs = 0; restants = 0;
  }
  tous[cle] = v; ecrire(tous);
  return restants;
}
export function effacerEchecs(cle: string) { const t = lire(); delete t[cle]; ecrire(t); }

// ───────── Session ─────────
export const INACTIVITE_MIN = 15;
