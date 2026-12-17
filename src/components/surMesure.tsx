import { Field } from "./ui";
import { champsActifs, type FaitSurMesure } from "@/lib/adaptation";
import type { Donnees } from "@/lib/types";

/** Champs ajoutés par l'entreprise dans « Adapter à mon entreprise », affichés dans les formulaires de saisie */
export function ChampsSurMesure({ d, fait, valeurs, changer }: { d: Donnees; fait: FaitSurMesure; valeurs: Record<string, string>; changer: (v: Record<string, string>) => void }) {
  const champs = champsActifs(d, fait);
  if (!champs.length) return null;
  return (
    <div className="grid gap-4 rounded-lg border border-dashed p-4 sm:grid-cols-2">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground sm:col-span-2">Informations propres à {d.entreprise.nom}</p>
      {champs.map((c) => {
        const v = valeurs[c.id] ?? "";
        const maj = (x: string) => changer({ ...valeurs, [c.id]: x });
        const libelle = `${c.libelle}${c.obligatoire ? " *" : " (facultatif)"}`;
        return (
          <Field key={c.id} label={libelle}>
            {c.type === "liste" ? (
              <select className="input" value={v} onChange={(e) => maj(e.target.value)}><option value="">Choisir…</option>{(c.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}</select>
            ) : (
              <input className={`input ${c.type === "nombre" ? "tabular" : ""}`} type={c.type === "date" ? "date" : "text"} inputMode={c.type === "nombre" ? "decimal" : undefined} value={v} onChange={(e) => maj(c.type === "nombre" ? e.target.value.replace(/[^\d.,\s-]/g, "") : e.target.value)} />
            )}
          </Field>
        );
      })}
    </div>
  );
}

/** Libellés des champs obligatoires non remplis */
export const champsManquants = (d: Donnees, fait: FaitSurMesure, valeurs: Record<string, string>) =>
  champsActifs(d, fait).filter((c) => c.obligatoire && !(valeurs[c.id] ?? "").trim()).map((c) => c.libelle);

/** Valeurs saisies, résumées sur une ligne (tableaux et validations) */
export function ResumeSurMesure({ d, fait, extra }: { d: Donnees; fait: FaitSurMesure; extra?: Record<string, string> }) {
  const l = champsActifs(d, fait).filter((c) => extra?.[c.id]);
  if (!l.length) return null;
  return <p className="mt-1 text-xs leading-5 text-muted-foreground">{l.map((c) => `${c.libelle} : ${extra![c.id]}`).join(" · ")}</p>;
}

/** Ne garde que les valeurs remplies */
export const nettoyer = (v: Record<string, string>) => {
  const o = Object.fromEntries(Object.entries(v).filter(([, x]) => x.trim()).map(([k, x]) => [k, x.trim()]));
  return Object.keys(o).length ? o : undefined;
};
