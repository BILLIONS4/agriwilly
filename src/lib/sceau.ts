// Journal d'audit scellé : chaque entrée porte l'empreinte SHA-256 de son contenu et de l'entrée précédente.
// Modifier, insérer ou supprimer une entrée au milieu casse la chaîne, et la vérification le signale.
import type { Journal } from "./types";

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
/** SHA-256 synchrone (texte UTF-8 → empreinte hexadécimale) */
export function sha256(texte: string): string {
  const m = new TextEncoder().encode(texte);
  const l = m.length;
  const n = (((l + 9) >> 6) + 1) << 6;
  const b = new Uint8Array(n); b.set(m); b[l] = 0x80;
  const dv = new DataView(b.buffer);
  dv.setUint32(n - 4, l * 8); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const r = (x: number, k: number) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
    }
    let [a, bb, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += bb; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map((x) => x.toString(16).padStart(8, "0")).join("");
}

// avant / après ne sont ajoutés à l'empreinte que s'ils existent : les entrées anciennes gardent leur empreinte
const contenu = (e: Journal, prec: string) => [prec, e.id, e.le, e.par, e.action, e.objet, e.detail, ...(e.avant !== undefined || e.apres !== undefined ? [e.avant ?? "", e.apres ?? ""] : [])].join("␟");
export const GENESE = "0".repeat(64);

/** Ajoute une entrée en tête du journal (le plus récent d'abord), scellée à la précédente */
export function sceller(journal: Journal[], e: Omit<Journal, "h" | "p">): Journal[] {
  const prec = journal[0]?.h ?? GENESE;
  return [{ ...e, p: prec, h: sha256(contenu(e as Journal, prec)) }, ...journal];
}

/** Scelle d'un coup un journal ancien (entrées antérieures au scellement), du plus ancien au plus récent */
export function scellerTout(journal: Journal[]): Journal[] {
  if (journal.every((e) => e.h)) return journal;
  let prec = GENESE;
  const out = [...journal].reverse().map((e) => { const h = sha256(contenu(e, prec)); const x = { ...e, p: prec, h }; prec = h; return x; });
  return out.reverse();
}

export interface Verification { ok: boolean; controlees: number; rupture?: { index: number; entree: Journal; raison: string } }
/** Recalcule chaque empreinte et vérifie l'enchaînement */
export function verifierJournal(journal: Journal[]): Verification {
  for (let i = journal.length - 1; i >= 0; i--) {
    const e = journal[i];
    if (!e.h || !e.p) return { ok: false, controlees: journal.length - 1 - i, rupture: { index: i, entree: e, raison: "Entrée non scellée" } };
    const attenduPrec = i === journal.length - 1 ? e.p : journal[i + 1].h;
    if (e.p !== attenduPrec) return { ok: false, controlees: journal.length - 1 - i, rupture: { index: i, entree: e, raison: "Une entrée précédente a été supprimée ou insérée" } };
    if (sha256(contenu(e, e.p)) !== e.h) return { ok: false, controlees: journal.length - 1 - i, rupture: { index: i, entree: e, raison: "Le contenu de l'entrée a été modifié" } };
  }
  return { ok: true, controlees: journal.length };
}
