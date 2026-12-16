// Inventaire physique du magasin : le magasinier compte, une autre personne valide ; les écarts deviennent
// des mouvements « écart d'inventaire » valorisés, inscrits au journal d'audit.
import { useState } from "react";
import { ClipboardList, Check, X } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut } from "@/lib/perm";
import { aujourdhui, dateFr, fcfa } from "@/lib/calc";
import { Dialog, Field, Panel, useToast } from "@/components/ui";
import type { Inventaire as Inv, MouvementStock } from "@/lib/types";

const nb = (n: number) => n.toLocaleString("fr-FR");
const qu = (q: number, u: string) => `${nb(q)} ${Math.abs(q) > 1 && !/(s|kg|x)$/.test(u) ? u + "s" : u}`;

export function InventairePhysique({ type, ouvert, setOuvert }: { type: "intrant" | "recolte"; ouvert: boolean; setOuvert: (v: boolean) => void }) {
  const { d, moi, lectureSeule, modifierAgri } = useStore();
  const toast = useToast();
  const [compte, setCompte] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [date, setDate] = useState(aujourdhui());
  const [rejet, setRejet] = useState<Inv | null>(null);
  const [motif, setMotif] = useState("");
  const [err, setErr] = useState("");
  if (!d || !moi || d.entreprise.secteur !== "AGRI") return null;
  const a = d.agri;
  const articles = (a?.articles ?? []).filter((x) => x.type === type);
  const stock = (id: string) => (a?.mouvements ?? []).filter((m) => m.articleId === id).reduce((s, m) => s + (m.sens === "entree" ? m.quantite : -m.quantite), 0);
  const art = (id: string) => a?.articles.find((x) => x.id === id);
  const nomU = (id?: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const liste = (a?.inventaires ?? []).filter((x) => x.type === type).sort((x, y) => (x.le < y.le ? 1 : -1)).slice(0, 6);
  const valeur = (x: Inv) => x.lignes.reduce((s, l) => s + (l.compte - l.theorique) * (art(l.articleId)?.prixUnitaire ?? 0), 0);
  const num = (s?: string) => Number((s ?? "").replace(",", "."));
  const enregistrer = () => {
    if (articles.some((x) => (compte[x.id] ?? "").trim() === "" || Number.isNaN(num(compte[x.id])) || num(compte[x.id]) < 0)) return setErr("Comptez chaque article : saisissez 0 s'il n'y en a plus.");
    const lignes = articles.map((x) => ({ articleId: x.id, theorique: Math.max(0, stock(x.id)), compte: num(compte[x.id]), note: notes[x.id]?.trim() || undefined }));
    if (lignes.some((l) => l.compte !== l.theorique && !l.note)) return setErr("Expliquez chaque écart entre le stock compté et le stock théorique.");
    const inv: Inv = { id: uid("inv"), date, type, par: moi.id, le: new Date().toISOString(), lignes, statut: "en_attente" };
    const n = lignes.filter((l) => l.compte !== l.theorique).length;
    modifierAgri("Inventaire saisi", type === "intrant" ? "Stock d'intrants" : "Stock de récolte", `${dateFr(date)} · ${articles.length} articles comptés · ${n} écart${n > 1 ? "s" : ""} · ${fcfa(valeur(inv))}`, (x, ag) => ({ ...x, agri: { ...ag, inventaires: [...(ag.inventaires ?? []), inv] } }));
    toast(n ? `Inventaire enregistré avec ${n} écart${n > 1 ? "s" : ""} : il doit être validé par une autre personne.` : "Inventaire enregistré : aucun écart, à valider."); setCompte({}); setNotes({}); setErr(""); setOuvert(false);
  };
  const valider = (x: Inv) => {
    const mvts: MouvementStock[] = x.lignes.filter((l) => l.compte !== l.theorique).map((l) => ({ id: uid("mv"), articleId: l.articleId, date: x.date, sens: l.compte > l.theorique ? "entree" : "sortie", quantite: Math.abs(l.compte - l.theorique), motif: `Écart d'inventaire du ${dateFr(x.date)}${l.note ? ` : ${l.note}` : ""}`, auteurId: moi.id }));
    modifierAgri("Inventaire validé", type === "intrant" ? "Stock d'intrants" : "Stock de récolte", `Inventaire du ${dateFr(x.date)} par ${nomU(x.par)} · ${mvts.length} ajustement${mvts.length > 1 ? "s" : ""} · ${fcfa(valeur(x))}`, (y, ag) => ({ ...y, agri: { ...ag, mouvements: [...mvts, ...ag.mouvements], inventaires: (ag.inventaires ?? []).map((z) => (z.id === x.id ? { ...z, statut: "valide", validePar: moi.id, valideLe: new Date().toISOString() } : z)) } }));
    toast("Inventaire validé : le stock est aligné sur le comptage.");
  };
  return (
    <>
      <Panel titre="Inventaire physique : stock compté contre stock théorique">
        {liste.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucun inventaire saisi. Comptez le magasin au moins une fois par mois.</p> : liste.map((x) => {
          const ecarts = x.lignes.filter((l) => l.compte !== l.theorique); const v = valeur(x);
          return (
            <div key={x.id} className="alert-row flex-wrap items-start">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md bg-secondary text-primary"><ClipboardList size={17} /></span>
              <div className="min-w-[220px] flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">Inventaire du {dateFr(x.date)} · {nomU(x.par)}<span className={`tag ${x.statut === "valide" ? "tag-ok" : x.statut === "rejete" ? "tag-rejet" : "tag-attente"}`}>{x.statut === "valide" ? `Validé par ${nomU(x.validePar)}` : x.statut === "rejete" ? "Rejeté : à recompter" : "À valider"}</span></p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{ecarts.length === 0 ? "Aucun écart : le stock compté correspond au stock théorique." : ecarts.map((l) => `${art(l.articleId)?.nom} : ${l.compte > l.theorique ? "+" : "−"}${qu(Math.abs(l.compte - l.theorique), art(l.articleId)?.unite ?? "")}${l.note ? ` (${l.note})` : ""}`).join(" ; ")}</p>
                {x.statut === "rejete" && x.motifRejet && <p className="mt-1 text-xs text-destructive">Motif du rejet : {x.motifRejet}</p>}
              </div>
              <span className={`shrink-0 text-sm font-semibold tabular ${v < 0 ? "text-destructive" : v > 0 ? "text-success" : "text-muted-foreground"}`}>{v === 0 ? "0" : `${v > 0 ? "+" : "−"}${fcfa(Math.abs(v))}`}</span>
              {x.statut === "en_attente" && !lectureSeule && peut.validerInventaire(moi.role) && (x.par !== moi.id ? <div className="flex shrink-0 gap-2"><button className="btn btn-primary btn-sm" onClick={() => valider(x)}><Check />Valider</button><button className="btn btn-outline btn-sm" onClick={() => { setMotif(""); setErr(""); setRejet(x); }}><X />Rejeter</button></div> : <span className="text-xs text-muted-foreground">À valider par un autre que vous</span>)}
            </div>
          );
        })}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Le magasinier compte et explique chaque écart ; le contrôleur ou le chef d'exploitation valide. Les écarts validés deviennent des mouvements « écart d'inventaire » valorisés au prix de l'article.</p>
      </Panel>
      <Dialog large ouvert={ouvert} fermer={() => setOuvert(false)} icone={ClipboardList} titre={`Inventaire physique · ${type === "intrant" ? "intrants" : "récolte"}`} sousTitre="Comptez chaque article dans le magasin, sans regarder le stock théorique, puis expliquez les écarts."
        pied={<><button className="btn btn-outline" onClick={() => setOuvert(false)}>Annuler</button><button className="btn btn-primary" onClick={enregistrer}><Check />Enregistrer l'inventaire</button></>}>
        <div className="mb-4 max-w-xs"><Field label="Date du comptage"><input type="date" className="input" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} /></Field></div>
        <div className="divide-y rounded-lg border">
          {articles.map((x) => {
            const th = Math.max(0, stock(x.id)), c = compte[x.id], diff = c !== undefined && c.trim() !== "" ? num(c) - th : 0;
            return (
              <div key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-[200px] flex-1"><span className="block text-sm font-semibold">{x.nom}</span><span className="text-xs text-muted-foreground">{c !== undefined && c.trim() !== "" ? `Stock théorique : ${qu(th, x.unite)}` : "Le stock théorique s'affiche après le comptage"}</span></span>
                <span className="flex items-center gap-1.5"><input className="input w-24 text-right tabular" inputMode="decimal" placeholder="Compté" value={c ?? ""} onChange={(e) => setCompte({ ...compte, [x.id]: e.target.value.replace(/[^\d.,]/g, "") })} aria-label={`Stock compté : ${x.nom}`} /><span className="w-12 text-xs text-muted-foreground">{x.unite}</span></span>
                <span className={`w-24 text-right text-sm font-semibold tabular ${diff < 0 ? "text-destructive" : diff > 0 ? "text-success" : "text-muted-foreground"}`}>{diff === 0 ? "—" : `${diff > 0 ? "+" : "−"}${nb(Math.abs(diff))}`}</span>
                {diff !== 0 && <input className="input basis-full" value={notes[x.id] ?? ""} onChange={(e) => setNotes({ ...notes, [x.id]: e.target.value })} placeholder="Explication de l'écart (obligatoire)" aria-label={`Explication de l'écart : ${x.nom}`} />}
              </div>
            );
          })}
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      <Dialog ouvert={!!rejet} fermer={() => setRejet(null)} icone={X} titre="Rejeter l'inventaire ?" sousTitre="Le magasinier devra recompter. Le rejet est inscrit au journal d'audit."
        pied={<><button className="btn btn-outline" onClick={() => setRejet(null)}>Annuler</button><button className="btn btn-danger" onClick={() => {
          const x = rejet!; if (motif.trim().length < 3) return setErr("Indiquez le motif du rejet.");
          modifierAgri("Inventaire rejeté", type === "intrant" ? "Stock d'intrants" : "Stock de récolte", `Inventaire du ${dateFr(x.date)} · ${motif.trim()}`, (y, ag) => ({ ...y, agri: { ...ag, inventaires: (ag.inventaires ?? []).map((z) => (z.id === x.id ? { ...z, statut: "rejete", validePar: moi.id, valideLe: new Date().toISOString(), motifRejet: motif.trim() } : z)) } }));
          toast("Inventaire rejeté."); setRejet(null);
        }}><X />Rejeter</button></>}>
        <Field label="Motif"><input className="input" value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : écart trop important, recompter avec le contrôleur" /></Field>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </>
  );
}
