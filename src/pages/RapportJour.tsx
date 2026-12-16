// Rapport du jour (BTP et Agriculture) : avancement, dépenses, alertes, santé des parcelles,
// envoyé à chaque destinataire par WhatsApp ou e-mail, limité aux projets qui le concernent.
import { useMemo, useState } from "react";
import { Send, MessageCircle, Mail, Copy, UserPlus, Trash2, CalendarDays, Info } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { projetsVisibles } from "@/lib/perm";
import { voc } from "@/lib/vocab";
import { alertes, aujourdhui, dateFr, fcfa, indicateurs, kg, regles } from "@/lib/calc";
import { Dialog, Field, Panel, Vide, useToast } from "@/components/ui";
import type { Destinataire, Donnees } from "@/lib/types";
import { mouvementsArgent, soldeAu, aPayer7j } from "@/lib/terrain";

const nb = (n: number) => n.toLocaleString("fr-FR");

/** Texte du rapport pour une date et une liste de projets (texte brut : lisible dans WhatsApp comme dans un e-mail) */
export function texteRapport(d: Donnees, date: string, projetIds: string[] | "tous") {
  const v = voc(d.entreprise.secteur);
  const agri = d.entreprise.secteur === "AGRI";
  const projets = d.projets.filter((p) => p.statut === "actif" && (projetIds === "tous" || projetIds.includes(p.id)));
  const al = alertes(d).filter((a) => !a.projetId || projets.some((p) => p.id === a.projetId));
  const L: string[] = [`*Rapport du jour · ${d.entreprise.nom}*`, `${dateFr(date)}`, ""];
  for (const p of projets) {
    const k = indicateurs(d, p);
    const depJ = d.depenses.filter((x) => x.projetId === p.id && x.date === date);
    const avJ = d.avancements.filter((x) => x.projetId === p.id && x.date === date);
    L.push(`*${p.nom}* (${p.lieu})`);
    L.push(`• Avancement validé : ${Math.round(k.avancement)} % · budget consommé : ${Math.round(k.consommationPct)} %`);
    L.push(`• Dépenses du jour : ${depJ.length ? `${nb(depJ.length)} pour ${fcfa(depJ.reduce((s, x) => s + x.montant, 0))}` : "aucune"}`);
    if (avJ.length) L.push(`• ${v.avancement} déclaré : ${avJ.map((a) => `${p.unites.find((u) => u.id === a.uniteId)?.nom} ${a.stade ? a.stade + " " : ""}${a.pourcentage} %`).join(", ")}`);
    if (agri) {
      const rec = avJ.reduce((s, x) => s + (x.recolteKg ?? 0), 0);
      if (rec) L.push(`• Récolte du jour : ${kg(rec)}`);
      const pts = (d.agri?.pointages ?? []).filter((x) => x.projetId === p.id && x.date === date);
      if (pts.length) L.push(`• Journaliers pointés : ${nb(new Set(pts.map((x) => x.ouvrierId)).size)}`);
      const meteo = (d.agri?.cahier ?? []).filter((x) => x.projetId === p.id && x.date === date && x.type === "meteo");
      if (meteo.length) L.push(`• Météo : ${meteo.map((x) => x.texte).join(" ; ")}`);
      const foyers = (d.agri?.incidents ?? []).filter((x) => x.projetId === p.id && ["detecte", "en_traitement", "surveillance"].includes(x.statut));
      const acc = (d.agri?.accidents ?? []).filter((x) => x.projetId === p.id && x.date === date);
      if (acc.length) L.push(`• ⚠️ Accident du travail : ${acc.map((x) => `${d.agri?.ouvriers.find((o) => o.id === x.ouvrierId)?.nom} à ${x.heure} (${x.gravite === "grave" ? "grave" : "léger"})${x.remplacant ? "" : ", poste vacant"}`).join(" ; ")}`);
      if (foyers.length) L.push(`• Santé : ${foyers.map((x) => `${p.unites.find((u) => u.id === x.uniteId)?.nom} ${x.maladie} (${x.statut === "detecte" ? "NON TRAITÉE" : x.statut === "en_traitement" ? "en traitement" : "sous surveillance"})`).join(" ; ")}`);
    }
    const attente = d.depenses.filter((x) => x.projetId === p.id && x.statut === "en_attente").length + d.avancements.filter((x) => x.projetId === p.id && x.statut === "en_attente").length;
    if (attente) L.push(`• À valider : ${nb(attente)} saisie${attente > 1 ? "s" : ""}`);
    L.push("");
  }
  // Trésorerie du soir : seulement pour les destinataires qui voient toute l'exploitation
  if (agri && projetIds === "tous") {
    const m = mouvementsArgent(d).filter((x) => x.date === date);
    const e = m.filter((x) => x.sens === "entree").reduce((s, x) => s + x.montant, 0), so = m.filter((x) => x.sens === "sortie").reduce((s, x) => s + x.montant, 0);
    const solde = soldeAu(d, date), ap = aPayer7j(d, date);
    L.push("*Trésorerie du soir*", `• Entré : ${fcfa(e)} · sorti : ${fcfa(so)}`);
    if (solde !== null) L.push(`• En caisse et en banque : ${fcfa(solde)} · à payer sous 7 jours : ${fcfa(ap.total)}${solde - ap.total < 0 ? " → RUPTURE À PRÉVOIR" : ""}`);
    L.push("");
  }
  const rouges = al.filter((a) => a.gravite === "rouge"), oranges = al.filter((a) => a.gravite === "orange");
  if (al.length) {
    L.push(`*Alertes (${nb(rouges.length)} urgentes, ${nb(oranges.length)} à surveiller)*`);
    for (const a of [...rouges, ...oranges].slice(0, 10)) L.push(`${a.gravite === "rouge" ? "🔴" : "🟠"} ${d.projets.find((p) => p.id === a.projetId)?.nom ?? (a.lien === "#/app/magasin" ? "Magasin" : a.lien === "#/app/main-oeuvre" ? "Main-d'œuvre" : a.lien === "#/app/tresorerie" ? "Trésorerie" : a.lien === "#/app/distribution" ? "Livraisons" : "Exploitation")} : ${a.titre}. ${a.decision}`);
  } else L.push("Aucune alerte : tout est dans les seuils fixés.");
  L.push("", "Project Performance Manager · Yapithe & Partners");
  return L.join("\n");
}

export function RapportJour() {
  const { d, moi, lectureSeule, majEntreprise } = useStore();
  const toast = useToast();
  const [date, setDate] = useState(aujourdhui());
  const [nouveau, setNouveau] = useState(false);
  const [f, setF] = useState({ nom: "", telephone: "+237 ", email: "", projets: [] as string[], tous: true });
  const [err, setErr] = useState("");
  const general = useMemo(() => (d ? texteRapport(d, date, moi ? (moi.projets === "tous" ? "tous" : moi.projets) : "tous") : ""), [d, date, moi]);
  if (!d || !moi) return null;
  const R = regles(d);
  const dest = R.destinataires;
  const projets = projetsVisibles(moi, d.projets);
  const modif = (moi.role === "dg" || moi.role === "controleur") && !lectureSeule;
  const majDest = (l: Destinataire[]) => majEntreprise({ regles: { ...R, destinataires: l } });
  const wa = (tel: string, texte: string) => `https://wa.me/${tel.replace(/\D/g, "")}?text=${encodeURIComponent(texte)}`;
  const mail = (email: string, texte: string) => `mailto:${email}?subject=${encodeURIComponent(`Rapport du jour · ${d.entreprise.nom} · ${dateFr(date)}`)}&body=${encodeURIComponent(texte.replace(/\*/g, ""))}`;
  const copier = async (t: string) => { try { await navigator.clipboard.writeText(t); toast("Rapport copié."); } catch { toast("Copie impossible ici : sélectionnez le texte."); } };
  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Outils · {d.entreprise.secteur === "AGRI" ? "Agriculture" : "BTP"}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">Rapport du jour</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">État d'avancement, dépenses du jour, alertes{d.entreprise.secteur === "AGRI" ? ", santé des parcelles, récolte et météo" : ""}. Chaque destinataire reçoit uniquement les {voc(d.entreprise.secteur).projets.toLowerCase()} qui le concernent, par WhatsApp ou par e-mail.</p></div>
        <Field label="Journée"><span className="flex items-center gap-2"><CalendarDays size={16} className="text-muted-foreground" /><input type="date" className="select-field" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} /></span></Field>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Panel titre="Aperçu du rapport" action={<button className="btn btn-ghost btn-sm" onClick={() => copier(general)}><Copy />Copier</button>}>
          <pre className="rapport-texte">{general}</pre>
        </Panel>
        <Panel titre={`Destinataires · ${nb(dest.length)}`} action={modif && <button className="btn btn-primary btn-sm" onClick={() => { setNouveau(true); setErr(""); }}><UserPlus />Ajouter</button>}>
          {dest.length === 0 ? <Vide titre="Aucun destinataire" texte="Ajoutez le DG, le contrôleur, un associé ou un bailleur : chacun reçoit le rapport de ses projets." /> : dest.map((x) => {
            const t = texteRapport(d, date, x.projets);
            return (
              <div key={x.id} className="alert-row items-center">
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{x.nom}</p><p className="text-xs leading-5 text-muted-foreground">{[x.telephone, x.email].filter(Boolean).join(" · ")} · {x.projets === "tous" ? `tous les ${voc(d.entreprise.secteur).projets.toLowerCase()}` : x.projets.map((id) => d.projets.find((p) => p.id === id)?.nom).filter(Boolean).join(", ")}</p></div>
                <div className="flex shrink-0 flex-wrap justify-end gap-2">
                  {x.telephone && <a className="btn btn-success btn-sm" target="_blank" rel="noopener noreferrer" href={wa(x.telephone, t)}><MessageCircle />WhatsApp</a>}
                  {x.email && <a className="btn btn-outline btn-sm" href={mail(x.email, t)}><Mail />E-mail</a>}
                  {modif && <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Retirer ${x.nom}`} onClick={() => { majDest(dest.filter((y) => y.id !== x.id)); toast("Destinataire retiré."); }}><Trash2 /></button>}
                </div>
              </div>
            );
          })}
          <p className="flex gap-2 border-t px-5 py-3 text-xs leading-5 text-muted-foreground"><Info size={14} className="mt-0.5 shrink-0" />Ici, l'envoi se fait en un clic : WhatsApp ou la messagerie s'ouvre avec le rapport déjà rédigé. L'envoi automatique chaque soir demandera le serveur (WhatsApp Business et un service d'e-mail).</p>
        </Panel>
      </div>
      <Dialog ouvert={nouveau} fermer={() => setNouveau(false)} icone={Send} titre="Nouveau destinataire du rapport" pied={<><button className="btn btn-outline" onClick={() => setNouveau(false)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        const tel = f.telephone.replace(/\D/g, "").length >= 9 ? f.telephone.trim() : "";
        if (!f.nom.trim()) return setErr("Le nom est obligatoire.");
        if (!tel && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr("Indiquez un numéro WhatsApp ou une adresse e-mail valide.");
        if (!f.tous && !f.projets.length) return setErr("Choisissez au moins un projet.");
        majDest([...dest, { id: uid("dst"), nom: f.nom.trim(), telephone: tel || undefined, email: f.email.trim() || undefined, projets: f.tous ? "tous" : f.projets }]);
        setNouveau(false); setF({ nom: "", telephone: "+237 ", email: "", projets: [], tous: true }); toast("Destinataire ajouté.");
      }}>Ajouter</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Nom et fonction"><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} placeholder="Ex. : M. Ndzana, associé" /></Field></div>
          <Field label="WhatsApp"><input className="input tabular" inputMode="tel" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></Field>
          <Field label="E-mail"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="accent-[var(--primary)]" checked={f.tous} onChange={(e) => setF({ ...f, tous: e.target.checked })} />Tous les {voc(d.entreprise.secteur).projets.toLowerCase()}</label>
            {!f.tous && <div className="mt-3 grid gap-2 sm:grid-cols-2">{projets.map((p) => <label key={p.id} className="flex items-center gap-2 rounded-md border p-2.5 text-sm"><input type="checkbox" checked={f.projets.includes(p.id)} onChange={(e) => setF({ ...f, projets: e.target.checked ? [...f.projets, p.id] : f.projets.filter((i) => i !== p.id) })} />{p.nom}</label>)}</div>}
          </div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </div>
  );
}
