import { useCoucheRetour } from "@/lib/router";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, X, Camera, MapPin, OctagonX } from "lucide-react";
import { useStore } from "@/lib/store";
import { fcfa, dateFr, kg, exigeDG, depassePoste } from "@/lib/calc";
import { POSTES } from "@/lib/seed";
import { peut } from "@/lib/perm";
import { Dialog, Field, Vide, useToast } from "./ui";
import { ResumeSurMesure } from "./surMesure";
import type { Depense, Avancement, Statut } from "@/lib/types";

export const STATUTS: Record<Statut, [string, string]> = {
  en_attente: ["En attente", "tag-attente"],
  validee: ["Validée", "tag-ok"],
  rejetee: ["Rejetée", "tag-rejet"],
  annulee: ["Annulée", ""],
};
const PAIEMENT = { especes: "Espèces", banque: "Banque", mobile_money: "Mobile money", cheque: "Chèque" };

export function Photo({ src }: { src?: string }) {
  const [grand, setGrand] = useState(false);
  useCoucheRetour(grand, () => setGrand(false));
  if (!src) return <span className="grid h-14 w-14 place-items-center rounded-md border border-dashed text-muted-foreground" title="Sans justificatif"><Camera size={16} /></span>;
  return (
    <>
      <button onClick={() => setGrand(true)} aria-label="Agrandir le justificatif"><img src={src} alt="Justificatif" className="photo-thumb" /></button>
      {grand && createPortal(<div className="dialog-backdrop" onClick={() => setGrand(false)}><img src={src} alt="Justificatif" className="max-h-[85dvh] max-w-full rounded-xl bg-white shadow-2xl" /></div>, document.body)}
    </>
  );
}

function Rejet({ ouvert, fermer, confirmer }: { ouvert: boolean; fermer: () => void; confirmer: (m: string) => void }) {
  const [m, setM] = useState("");
  return (
    <Dialog ouvert={ouvert} fermer={fermer} icone={OctagonX} titre="Rejeter cette saisie" sousTitre="Le motif est enregistré au journal d'audit et visible par l'auteur de la saisie." pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-danger" disabled={m.trim().length < 5} onClick={() => { confirmer(m.trim()); setM(""); }}>Rejeter</button></>}>
      <Field label="Motif du rejet"><textarea className="input" value={m} onChange={(e) => setM(e.target.value)} placeholder="Ex. : justificatif illisible, montant différent de la facture…" /></Field>
    </Dialog>
  );
}

export function TableDepenses({ depenses, actions = false, vide }: { depenses: Depense[]; actions?: boolean; vide: string }) {
  const { d, moi, lectureSeule, deciderDepense } = useStore();
  const toast = useToast();
  const [rejet, setRejet] = useState<string | null>(null);
  if (!d || !moi) return null;
  if (!depenses.length) return <Vide titre="Rien à afficher" texte={vide} />;
  const nom = (id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const decider = (id: string, ok: boolean, motif?: string) => { const m = deciderDepense(id, ok, motif); if (m) toast(m); };
  return (
    <div className="scroll-x">
      <table className="data-table min-w-[900px]">
        <thead><tr><th>Justificatif</th><th>Dépense</th><th>Projet / unité</th><th>Saisie par</th><th>Statut</th><th>Montant</th></tr></thead>
        <tbody>
          {depenses.map((x) => {
            const p = d.projets.find((q) => q.id === x.projetId);
            const u = p?.unites.find((q) => q.id === x.uniteId);
            const sienne = x.auteurId === moi.id;
            const auDessus = exigeDG(d, x);
            const horsBudget = depassePoste(d, x);
            const deja = x.validations.some((v) => v.par === moi.id);
            const peutDecider = actions && x.statut === "en_attente" && peut.valider(moi.role) && !lectureSeule && !sienne && !deja && !(auDessus && moi.role !== "dg" && x.validations.length > 0);
            return (
              <tr key={x.id}>
                <td className="w-20"><Photo src={x.photo} /></td>
                <td><p className="font-semibold leading-snug">{x.libelle}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{POSTES[x.poste]} · {x.fournisseur || "—"} · {PAIEMENT[x.paiement]} · {dateFr(x.date)}{x.geo && <span className="ml-1 inline-flex items-center gap-1"><MapPin size={11} />{x.geo}</span>}</p><ResumeSurMesure d={d} fait="depense" extra={x.extra} /></td>
                <td className="text-sm"><p className="font-medium leading-snug">{p?.nom}</p><p className="text-xs text-muted-foreground">{u?.nom}</p></td>
                <td className="text-sm">{nom(x.auteurId)}</td>
                <td>
                  <span className={`tag ${STATUTS[x.statut][1]}`}>{STATUTS[x.statut][0]}</span>
                  {x.statut === "en_attente" && auDessus && <p className={`mt-1.5 max-w-[200px] text-[11px] leading-4 ${horsBudget ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{x.validations.length ? "Pré-validée, attend le DG" : horsBudget ? "Dépasse le budget du poste : validation du DG" : "Au-dessus du seuil : 2 validations"}</p>}
                  {x.motifRejet && <p className="mt-1.5 max-w-[220px] text-[11px] leading-4 text-destructive">{x.motifRejet}</p>}
                </td>
                <td>
                  <p className="font-semibold tabular">{fcfa(x.montant)}</p>
                  {peutDecider && <div className="mt-2 flex justify-end gap-2"><button className="btn btn-outline btn-sm" onClick={() => setRejet(x.id)}><X />Rejeter</button><button className="btn btn-success btn-sm" onClick={() => decider(x.id, true)}><Check />{auDessus && moi.role !== "dg" ? "Pré-valider" : "Valider"}</button></div>}
                  {actions && x.statut === "en_attente" && sienne && <p className="mt-1 text-[11px] text-muted-foreground">Votre saisie : un autre valideur doit la contrôler</p>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Rejet ouvert={!!rejet} fermer={() => setRejet(null)} confirmer={(m) => { if (rejet) decider(rejet, false, m); setRejet(null); }} />
    </div>
  );
}

export function TableAvancements({ avancements, actions = false, vide }: { avancements: Avancement[]; actions?: boolean; vide: string }) {
  const { d, moi, lectureSeule, deciderAvancement } = useStore();
  const toast = useToast();
  const [rejet, setRejet] = useState<string | null>(null);
  if (!d || !moi) return null;
  if (!avancements.length) return <Vide titre="Rien à afficher" texte={vide} />;
  return (
    <div className="scroll-x">
      <table className="data-table min-w-[820px]">
        <thead><tr><th>Photo</th><th>Unité</th><th>Déclaration</th><th>Par</th><th>Statut</th><th>Décision</th></tr></thead>
        <tbody>
          {avancements.map((a) => {
            const p = d.projets.find((q) => q.id === a.projetId);
            const u = p?.unites.find((q) => q.id === a.uniteId);
            const precedent = d.avancements.filter((x) => x.projetId === a.projetId && x.uniteId === a.uniteId && x.statut === "validee" && x.date <= a.date && x.id !== a.id).sort((x, y) => (x.date < y.date ? 1 : -1))[0];
            const peutDecider = actions && a.statut === "en_attente" && peut.valider(moi.role) && !lectureSeule && a.auteurId !== moi.id;
            return (
              <tr key={a.id}>
                <td className="w-20"><Photo src={a.photo} /></td>
                <td><p className="font-semibold leading-snug">{u?.nom}</p><p className="text-xs text-muted-foreground">{p?.nom} · {dateFr(a.date)}</p><ResumeSurMesure d={d} fait="avancement" extra={a.extra} /></td>
                <td className="text-sm"><p className="font-semibold tabular">{a.stade ? `${a.stade} – ` : ""}{a.pourcentage} %{precedent ? <span className="font-normal text-muted-foreground"> (avant : {precedent.pourcentage} %)</span> : null}</p>{(a.recolteKg || a.perteKg) ? <p className="text-xs text-muted-foreground">Récolte {kg(a.recolteKg ?? 0)} · pertes {kg(a.perteKg ?? 0)}</p> : null}<p className="mt-1 text-xs leading-5 text-muted-foreground">{a.note}</p></td>
                <td className="text-sm">{d.utilisateurs.find((x) => x.id === a.auteurId)?.nom}</td>
                <td><span className={`tag ${STATUTS[a.statut][1]}`}>{STATUTS[a.statut][0]}</span>{a.motifRejet && <p className="mt-1.5 max-w-[200px] text-[11px] leading-4 text-destructive">{a.motifRejet}</p>}</td>
                <td>{peutDecider ? <div className="flex justify-end gap-2"><button className="btn btn-outline btn-sm" onClick={() => setRejet(a.id)}><X />Rejeter</button><button className="btn btn-success btn-sm" onClick={() => { deciderAvancement(a.id, true); toast("Avancement validé : les indicateurs sont recalculés."); }}><Check />Valider</button></div> : <span className="text-xs text-muted-foreground">{a.validePar ? `par ${d.utilisateurs.find((x) => x.id === a.validePar)?.nom}` : "—"}</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Rejet ouvert={!!rejet} fermer={() => setRejet(null)} confirmer={(m) => { if (rejet) deciderAvancement(rejet, false, m); setRejet(null); toast("Avancement rejeté."); }} />
    </div>
  );
}
