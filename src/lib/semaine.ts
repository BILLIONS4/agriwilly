// Semaine de rapport (module léger, utilisé aussi par la cloche de notifications)
import { aujourdhui, dateFr } from "./calc";
import type { Destinataire } from "./types";

const jour = (iso: string, n: number) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
/** Semaine complète (lundi → dimanche) qui précède la semaine de la date donnée ; decalage = semaines plus tôt */
export function semaine(ref = aujourdhui(), decalage = 0) {
  const x = new Date(ref + "T12:00:00"); const j = (x.getDay() + 6) % 7; // 0 = lundi
  const debut = jour(ref, -j - 7 * (1 + decalage)), fin = jour(debut, 6);
  return { debut, fin, libelle: `du ${dateFr(debut)} au ${dateFr(fin)}` };
}

/** Destinataires à qui le rapport de la semaine n'a pas encore été envoyé */
export const restantsHebdo = (dest: Destinataire[], envois: Record<string, string[]> | undefined, sem = semaine()) => {
  const faits = new Set(envois?.[sem.debut] ?? []);
  return dest.filter((x) => !faits.has(x.id));
};
