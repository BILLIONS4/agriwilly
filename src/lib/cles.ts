// Clés d'activation fournies par Yapithe & Partners.
// Format : BTP-XXXX-XXXX-CCCC (profil BTP) ou AGR-XXXX-XXXX-CCCC (profil Agriculture).
// Le préfixe fixe le secteur du profil ; CCCC est une somme de contrôle qui dépend aussi du secteur.
// En démonstration, la clé est vérifiée dans le navigateur ; en production, la fonction serveur
// activer_profil (supabase/schema.sql) vérifie la clé en base et la marque comme utilisée.
import type { Secteur } from "./types";

export const CLES_DEMO: Record<Secteur, string> = { BTP: "BTP-DEMO-2026-PPMB", AGRI: "AGR-DEMO-2026-PPMA" };
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PREFIXE: Record<Secteur, string> = { BTP: "BTP", AGRI: "AGR" };

function controle(prefixe: string, a: string, b: string) {
  let h = 7;
  for (const c of prefixe + a + b) h = (h * 31 + c.charCodeAt(0)) % 1048576;
  let s = "";
  for (let i = 0; i < 4; i++) { s += ALPHA[h % 32]; h = Math.floor(h / 32) + i * 7; }
  return s;
}

export function normaliser(cle: string) {
  const t = cle.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return t.replace(/(.{3})(.{0,4})(.{0,4})(.{0,4}).*/, (_, a, b, c, d) => [a, b, c, d].filter(Boolean).join("-"));
}

/** Renvoie le secteur de la clé si elle est valide, sinon null */
export function secteurDeCle(cle: string): Secteur | null {
  const c = normaliser(cle);
  for (const s of ["BTP", "AGRI"] as Secteur[]) if (c === CLES_DEMO[s]) return s;
  const m = /^(BTP|AGR)-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/.exec(c);
  if (!m || controle(m[1], m[2], m[3]) !== m[4]) return null;
  return m[1] === "BTP" ? "BTP" : "AGRI";
}

export function genererCle(secteur: Secteur): string {
  const bloc = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * 32)]).join("");
  const a = bloc(), b = bloc(), p = PREFIXE[secteur];
  return `${p}-${a}-${b}-${controle(p, a, b)}`;
}
