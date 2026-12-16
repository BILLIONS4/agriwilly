// Intrants : du magasin à la parcelle. Chaque sortie d'engrais ou de produit vers une parcelle doit être confirmée
// sur le terrain par le chef d'équipe (quantité appliquée, quantité rapportée, photo). Tout écart est signalé.
import { useState } from "react";
import { PackageCheck, PackageMinus, Camera, Check, Undo2, AlertTriangle } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut, projetsVisibles } from "@/lib/perm";
import { aujourdhui, dateFr } from "@/lib/calc";
import { compresserPhoto } from "@/lib/photo";
import { sortiesIntrants, ecartIntrant, ecartJours } from "@/lib/terrain";
import { Dialog, Field, Panel, useToast } from "@/components/ui";
import { Photo } from "@/components/listes";
import type { MouvementStock, NoteCulture } from "@/lib/types";

const nb = (n: number) => n.toLocaleString("fr-FR");
const qu = (q: number, u: string) => `${nb(q)} ${q > 1 && !/(s|kg|x)$/.test(u) ? u + "s" : u}`;
const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", ".")) || 0;

/** Liste des sorties d'intrants vers les parcelles, avec confirmation sur le terrain et réception des retours */
export function SortiesParcelles({ mode }: { mode: "terrain" | "magasin" }) {
  const { d, moi, lectureSeule, modifierAgri } = useStore();
  const toast = useToast();
  const [conf, setConf] = useState<MouvementStock | null>(null);
  const [f, setF] = useState({ quantite: "", retour: "", note: "", photo: "" });
  const [err, setErr] = useState("");
  if (!d || !moi || d.entreprise.secteur !== "AGRI") return null;
  const a = d.agri;
  const vis = new Set(projetsVisibles(moi, d.projets).map((p) => p.id));
  const art = (id: string) => a?.articles.find((x) => x.id === id);
  const nomParcelle = (pid?: string, unid?: string) => { const p = d.projets.find((x) => x.id === pid); return `${p?.unites.find((u) => u.id === unid)?.nom ?? "—"} · ${p?.nom ?? ""}`; };
  const nomU = (id?: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const toutes = sortiesIntrants(d).filter((m) => vis.has(m.projetId!)).sort((x, y) => (x.date < y.date ? 1 : -1));
  const confirmer = peut.confirmerIntrant(moi.role) && !lectureSeule;
  const recevoir = peut.mouvementStock(moi.role) && !lectureSeule;
  const liste = mode === "terrain" ? toutes.filter((m) => !m.application) : toutes.filter((m) => !m.application || ecartIntrant(m) > 0 || (m.application.retour > 0 && !m.application.retourRecuLe) || ecartJours(m.date, aujourdhui()) <= 30);
  if (mode === "terrain" && (!confirmer || liste.length === 0)) return null;
  const ouvrir = (m: MouvementStock) => { setErr(""); setF({ quantite: String(m.quantite).replace(".", ","), retour: "0", note: "", photo: "" }); setConf(m); };
  const choisirPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => { const fi = e.target.files?.[0]; if (fi) try { setF({ ...f, photo: await compresserPhoto(fi) }); } catch { toast("Photo illisible."); } };
  const ecartSaisi = conf ? Math.round((conf.quantite - num(f.quantite) - num(f.retour)) * 100) / 100 : 0;
  const ok = () => {
    const m = conf!; const ar = art(m.articleId);
    const q = num(f.quantite), r = num(f.retour);
    if (q < 0 || r < 0 || q + r > m.quantite + 1e-9) return setErr(`La quantité appliquée et la quantité rapportée ne peuvent pas dépasser la sortie (${qu(m.quantite, ar?.unite ?? "")}).`);
    if (!f.photo) return setErr("La photo de l'application (sacs vides, épandage, pulvérisateur sur la parcelle) est obligatoire.");
    if (ecartSaisi > 0 && f.note.trim().length < 5) return setErr("Il manque une partie de la sortie : expliquez l'écart, il sera signalé à l'exploitant.");
    const note: NoteCulture = { id: uid("n"), projetId: m.projetId!, uniteId: m.uniteId!, date: aujourdhui(), type: "application", texte: `Application confirmée : ${qu(q, ar?.unite ?? "")} de ${ar?.nom} sur la parcelle (sortie magasin du ${dateFr(m.date)}).${r ? ` ${qu(r, ar?.unite ?? "")} rapportés au magasin.` : ""}${f.note.trim() ? " " + f.note.trim() : ""}`, produit: `${ar?.nom} · ${qu(q, ar?.unite ?? "")}`, auteurId: moi.id };
    modifierAgri("Intrant confirmé sur la parcelle", ar?.nom ?? "", `${nomParcelle(m.projetId, m.uniteId)} · sorti ${qu(m.quantite, ar?.unite ?? "")} · appliqué ${qu(q, ar?.unite ?? "")}${r ? ` · rapporté ${qu(r, ar?.unite ?? "")}` : ""}${ecartSaisi > 0 ? ` · ÉCART ${qu(ecartSaisi, ar?.unite ?? "")} : ${f.note.trim()}` : ""}`,
      (x, ag) => ({ ...x, agri: { ...ag, cahier: [note, ...ag.cahier], mouvements: ag.mouvements.map((y) => (y.id === m.id ? { ...y, application: { quantite: q, retour: r, le: new Date().toISOString(), par: moi.id, photo: f.photo, note: f.note.trim() || undefined } } : y)) } }));
    toast(ecartSaisi > 0 ? `Confirmé avec un écart de ${qu(ecartSaisi, ar?.unite ?? "")} : l'exploitant est alerté.` : "Application confirmée et inscrite au cahier de culture."); setConf(null);
  };
  const recevoirRetour = (m: MouvementStock) => {
    const ar = art(m.articleId), r = m.application!.retour;
    modifierAgri("Retour de parcelle reçu au magasin", ar?.nom ?? "", `${qu(r, ar?.unite ?? "")} · ${nomParcelle(m.projetId, m.uniteId)}`, (x, ag) => ({ ...x, agri: { ...ag,
      mouvements: [{ id: uid("mv"), articleId: m.articleId, date: aujourdhui(), sens: "entree", quantite: r, projetId: m.projetId, uniteId: m.uniteId, motif: `Retour de parcelle (sortie du ${dateFr(m.date)})`, auteurId: moi.id }, ...ag.mouvements.map((y) => (y.id === m.id ? { ...y, application: { ...y.application!, retourRecuLe: new Date().toISOString(), retourRecuPar: moi.id } } : y))] } }));
    toast("Retour reçu : le stock est remis à jour.");
  };
  const etat = (m: MouvementStock) => {
    const ar = art(m.articleId)!, e = ecartIntrant(m);
    if (!m.application) return <span className={`tag ${ecartJours(m.date, aujourdhui()) >= 3 ? "tag-rejet" : "tag-attente"}`}>À confirmer sur la parcelle</span>;
    return <>
      <span className={`tag ${e > 0 ? "tag-rejet" : "tag-ok"}`}>{e > 0 ? `Écart : ${qu(e, ar.unite)} non justifié${e > 1 ? "s" : ""}` : "Justifié"}</span>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">Appliqué {qu(m.application.quantite, ar.unite)}{m.application.retour ? ` · rapporté ${qu(m.application.retour, ar.unite)}${m.application.retourRecuLe ? " (reçu)" : " (pas encore reçu)"}` : ""} · {nomU(m.application.par)}{m.application.note ? ` · « ${m.application.note} »` : ""}</p>
    </>;
  };
  return (
    <Panel titre={mode === "terrain" ? `Intrants reçus du magasin : à confirmer sur la parcelle · ${liste.length}` : "Du magasin à la parcelle : contrôle des sorties d'intrants"}>
      {mode === "terrain" ? liste.map((m) => { const ar = art(m.articleId); return (
        <div key={m.id} className="alert-row flex-wrap items-center">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-secondary text-primary"><PackageMinus size={17} /></span>
          <div className="min-w-[200px] flex-1"><p className="text-sm font-semibold leading-snug">{qu(m.quantite, ar?.unite ?? "")} · {ar?.nom}</p><p className="text-xs leading-5 text-muted-foreground">{nomParcelle(m.projetId, m.uniteId)} · sorti le {dateFr(m.date)} par {nomU(m.auteurId)}</p></div>
          {m.auteurId !== moi.id ? <button className="btn btn-primary btn-sm" onClick={() => ouvrir(m)}><PackageCheck />Confirmer sur la parcelle</button> : <span className="text-xs text-muted-foreground">À confirmer par un autre que vous</span>}
        </div>
      ); }) : liste.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucune sortie d'intrant vers les parcelles ces 30 derniers jours.</p> : (
        <div className="scroll-x"><table className="data-table min-w-[820px]"><thead><tr><th>Sortie</th><th>Parcelle</th><th>Contrôle</th><th className="text-right">Action</th></tr></thead><tbody>
          {liste.map((m) => { const ar = art(m.articleId); return (
            <tr key={m.id}>
              <td><p className="font-semibold">{qu(m.quantite, ar?.unite ?? "")} · {ar?.nom}</p><p className="text-xs text-muted-foreground">{dateFr(m.date)} · remis par {nomU(m.auteurId)}</p></td>
              <td className="cellule-nom text-sm">{nomParcelle(m.projetId, m.uniteId)}</td>
              <td className="cellule-nom">{etat(m)}</td>
              <td><div className="flex items-center justify-end gap-2">
                {m.application?.photo && <Photo src={m.application.photo} />}
                {!m.application && confirmer && (m.auteurId !== moi.id ? <button className="btn btn-primary btn-sm" onClick={() => ouvrir(m)}><PackageCheck />Confirmer</button> : <span className="text-xs text-muted-foreground">À confirmer par un autre que vous</span>)}
                {m.application && m.application.retour > 0 && !m.application.retourRecuLe && recevoir && m.application.par !== moi.id && <button className="btn btn-outline btn-sm" onClick={() => recevoirRetour(m)}><Undo2 />Retour reçu</button>}
              </div></td>
            </tr>
          ); })}
        </tbody></table></div>
      )}
      <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Ce que le magasinier sort pour une parcelle doit être confirmé sur cette parcelle par le chef d'équipe, photo à l'appui : quantité appliquée et quantité rapportée. Toute différence devient une alerte rouge chez l'exploitant ; une sortie non confirmée après 3 jours, une alerte orange.</p>
      <Dialog ouvert={!!conf} fermer={() => setConf(null)} icone={PackageMinus} titre={conf ? `Confirmer : ${qu(conf.quantite, art(conf.articleId)?.unite ?? "")} de ${art(conf.articleId)?.nom}` : ""} sousTitre={conf ? `${nomParcelle(conf.projetId, conf.uniteId)} · sorti le ${dateFr(conf.date)} par ${nomU(conf.auteurId)}` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setConf(null)}>Annuler</button><button className="btn btn-primary" onClick={ok}><Check />Confirmer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Quantité appliquée sur la parcelle (${art(conf?.articleId ?? "")?.unite ?? ""})`}><input className="input tabular" inputMode="decimal" value={f.quantite} onChange={(e) => setF({ ...f, quantite: e.target.value.replace(/[^\d.,]/g, "") })} /></Field>
          <Field label="Quantité rapportée au magasin"><input className="input tabular" inputMode="decimal" value={f.retour} onChange={(e) => setF({ ...f, retour: e.target.value.replace(/[^\d.,]/g, "") })} /></Field>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3 sm:col-span-2">{f.photo ? <img src={f.photo} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{f.photo ? "Photo ajoutée" : "Photo de l'application sur la parcelle (obligatoire)"}<span className="block text-xs font-normal text-muted-foreground">Sacs vides, épandage, pulvérisateur dans le champ.</span></span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choisirPhoto} /></label>
          <div className="sm:col-span-2"><Field label={ecartSaisi > 0 ? "Explication de l'écart (obligatoire)" : "Observation (facultatif)"}><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={ecartSaisi > 0 ? "Ex. : un sac percé pendant le transport" : "Ex. : épandage en deux passages"} /></Field></div>
        </div>
        {conf && ecartSaisi > 0 && <p className="mt-3 flex gap-2 rounded-md bg-[color-mix(in_oklch,var(--destructive)_8%,var(--card))] px-3 py-2.5 text-xs leading-5 text-destructive"><AlertTriangle size={15} className="mt-0.5 shrink-0" />Il manque {qu(ecartSaisi, art(conf.articleId)?.unite ?? "")} par rapport à la sortie : l'écart sera signalé en rouge à l'exploitant.</p>}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </Panel>
  );
}
