// Appeler depuis Chronos : le bouton ouvre l'application Téléphone avec le numéro déjà composé,
// la personne n'a plus qu'à valider l'appel. Après un appel à un prospect, l'application propose
// d'en noter le résultat (contact ou relance, joint ou non, prochaine action).

const CLE_APPEL = "ppm-appel-en-cours";

/** Numéro au format international, prêt pour un lien tel: (Cameroun par défaut : +237) */
export function numeroAppel(brut?: string | null): string | null {
  if (!brut) return null;
  let t = brut.trim().replace(/[\s.\-()/]/g, "");
  if (t.startsWith("00")) t = "+" + t.slice(2);
  const plus = t.startsWith("+");
  const chiffres = t.replace(/\D/g, "");
  if (chiffres.length < 8) return null;
  if (plus) return "+" + chiffres;
  if (chiffres.length === 9 && /^[62]/.test(chiffres)) return "+237" + chiffres; // mobile ou fixe camerounais
  if (chiffres.length === 12 && chiffres.startsWith("237")) return "+" + chiffres;
  return chiffres;
}

/** Numéro lisible : +237 676 90 54 19 */
export function numeroLisible(n: string): string {
  const m = /^\+237(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(n);
  return m ? `+237 ${m[1]}${m[2]} ${m[3]} ${m[4]} ${m[5]}` : n;
}

/** Dans un cadre (aperçu Claude), le lien tel: doit s'ouvrir hors du cadre pour atteindre le téléphone */
export const dansUnCadre = () => { try { return window.self !== window.top; } catch { return true; } };

/** Téléphone, tablette : l'appareil compose lui-même. Ordinateur : on propose aussi le code à scanner. */
export const appareilQuiAppelle = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

export interface AppelEnCours { prospectId: string; nom: string; numero: string; le: number }

/** Retient l'appel lancé vers un prospect, pour proposer le compte rendu au retour dans l'application */
export function noterAppel(a: Omit<AppelEnCours, "le">) {
  try { sessionStorage.setItem(CLE_APPEL, JSON.stringify({ ...a, le: Date.now() })); } catch { /* stockage indisponible */ }
  dispatchEvent(new Event("ppm-appel"));
}
export function appelEnCours(): AppelEnCours | null {
  try {
    const a = JSON.parse(sessionStorage.getItem(CLE_APPEL) ?? "null") as AppelEnCours | null;
    if (!a || Date.now() - a.le > 3 * 3600_000) return null; // au-delà de 3 heures, on ne demande plus
    return a;
  } catch { return null; }
}
export function oublierAppel() { try { sessionStorage.removeItem(CLE_APPEL); } catch { /* rien */ } }
