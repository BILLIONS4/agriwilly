// Suppression d'une entreprise avec gestion des conflits et restitution de toutes ses données
// (loi camerounaise n° 2024/017 et RGPD : droit à l'effacement et à la portabilité)
import { useEffect, useState } from "react";
import { Trash2, FileSpreadsheet, FileArchive, MessageCircle, Mail, AlertTriangle, Check, ShieldCheck, ArrowRight, ArrowLeft, Copy } from "lucide-react";
import { useStore } from "@/lib/store";
import { aller } from "@/lib/router";
import { dateFr, fcfa, aujourdhui } from "@/lib/calc";
import { classeurExcel, archiveCsv, resume } from "@/lib/export";
import { telecharger } from "@/lib/telecharger";
import { noterSuppression } from "@/lib/console";
import { Dialog, Field, useToast } from "./ui";
import { CABINET } from "./legal";
import type { Donnees } from "@/lib/types";

type Conflit = { id: string; titre: string; detail: string; lien?: [string, string] };

/** Ce qui doit être réglé ou accepté avant d'effacer l'entreprise */
export function conflits(d: Donnees): Conflit[] {
  const out: Conflit[] = [];
  const attD = d.depenses.filter((x) => x.statut === "en_attente"), attA = d.avancements.filter((x) => x.statut === "en_attente");
  if (attD.length + attA.length) out.push({ id: "attente", titre: `${attD.length + attA.length} saisies en attente de validation`, detail: `${fcfa(attD.reduce((s, x) => s + x.montant, 0))} de dépenses non contrôlées : elles seront exportées avec le statut « en attente », puis effacées.`, lien: ["/app/validations", "Les traiter d'abord"] });
  const creances = d.recettes.reduce((s, r) => s + r.montant - r.encaisse, 0);
  if (creances > 0) out.push({ id: "creances", titre: `Créances clients : ${fcfa(creances)}`, detail: "Les sommes restant dues par vos clients figurent dans l'export ; leur recouvrement ne pourra plus être suivi dans l'application." });
  const a = d.agri;
  if (a) {
    const duJ = a.pointages.filter((p) => p.statut === "validee" && !p.payeLe).reduce((s, p) => s + p.montant, 0);
    const duP = a.contrats.reduce((s, c) => s + Math.max(0, c.realisations.filter((r) => r.statut === "validee").reduce((t, r) => t + r.quantite, 0) * c.prixUnitaire - c.paiements.reduce((t, p) => t + p.montant, 0)), 0);
    if (duJ + duP > 0) out.push({ id: "dus", titre: `Sommes dues à la main-d'œuvre : ${fcfa(duJ + duP)}`, detail: `Journaliers ${fcfa(duJ)}, prestataires ${fcfa(duP)}. Ces dettes restent dues après la suppression : réglez-les ou conservez l'export.`, lien: ["/app/main-oeuvre", "Voir la main-d'œuvre"] });
    const stock = new Map<string, number>(); a.mouvements.forEach((m) => stock.set(m.articleId, (stock.get(m.articleId) ?? 0) + (m.sens === "entree" ? m.quantite : -m.quantite)));
    const nonVides = [...stock.values()].filter((q) => q > 0).length;
    if (nonVides) out.push({ id: "stock", titre: `${nonVides} articles encore en magasin`, detail: "Le dernier inventaire est inclus dans l'export." });
  }
  const autres = d.utilisateurs.filter((u) => u.actif && u.role !== "dg").length;
  if (autres) out.push({ id: "acces", titre: `${autres} autres utilisateurs perdront leur accès`, detail: "Prévenez-les : leurs saisies restent dans l'export, avec leur nom." });
  if (d.entreprise.licence.statut !== "essai" && d.entreprise.licence.fin > aujourdhui()) out.push({ id: "licence", titre: `Abonnement payé jusqu'au ${dateFr(d.entreprise.licence.fin)}`, detail: `La suppression n'entraîne pas de remboursement automatique. Voyez ${CABINET.nom} pour la période restante.` });
  out.push({ id: "legal", titre: "Conservation des pièces comptables", detail: "Le droit comptable OHADA impose en général de conserver les pièces justificatives 10 ans. Après la suppression, cette obligation repose sur l'export que vous aurez gardé." });
  out.push({ id: "appareils", titre: "Copies sur les autres appareils", detail: "Tant que la synchronisation en ligne n'est pas activée, les téléphones de l'équipe gardent leur propre copie : effacez-la sur chacun (Paramètres › Données)." });
  return out;
}

export function SuppressionEntreprise({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const { d, moi, verifierCodeDe, supprimerProfil } = useStore();
  const toast = useToast();
  const [etape, setEtape] = useState(1);
  const [acceptes, setAcceptes] = useState<string[]>([]);
  const [exporte, setExporte] = useState<string[]>([]);
  const [tel, setTel] = useState("+237 ");
  const [mail, setMail] = useState("");
  const [nom, setNom] = useState("");
  const [code, setCode] = useState("");
  const [definitif, setDefinitif] = useState(false);
  const [err, setErr] = useState("");
  const [occupe, setOccupe] = useState(false);
  useEffect(() => { if (ouvert) { setEtape(1); setAcceptes([]); setExporte([]); setNom(""); setCode(""); setDefinitif(false); setErr(""); } }, [ouvert]);
  if (!d || !moi) return null;
  const cs = conflits(d);
  const tousAcceptes = cs.every((c) => acceptes.includes(c.id));
  const message = `Bonjour, voici la restitution des données de ${d.entreprise.nom} (Project Performance Manager), préparée le ${dateFr(aujourdhui())} avant la suppression de l'entreprise. Contenu : ${resume(d)}. Le fichier ${exporte.includes("xlsx") ? "Excel" : "CSV"} téléchargé est joint à ce message.`;
  const exporter = async (type: "xlsx" | "csv") => {
    setOccupe(true);
    try {
      const f = type === "xlsx" ? classeurExcel(d) : await archiveCsv(d);
      const r = await telecharger(f.nom, f.blob);
      if (r === "ok") { setExporte((x) => [...new Set([...x, type])]); toast(type === "xlsx" ? "Classeur Excel téléchargé." : "Fichiers CSV téléchargés (archive ZIP)."); }
      else if (r === "refuse") toast("Téléchargement annulé.");
      else toast("Le téléchargement n'est pas disponible ici.");
    } finally { setOccupe(false); }
  };
  const supprimer = async () => {
    if (nom.trim().toLowerCase() !== d.entreprise.nom.trim().toLowerCase()) return setErr("Le nom saisi ne correspond pas au nom de l'entreprise.");
    if (!definitif) return setErr("Cochez la case pour confirmer que la suppression est définitive.");
    setOccupe(true);
    const ok = await verifierCodeDe(moi.id, code);
    setOccupe(false);
    if (!ok) { setCode(""); return setErr("Code personnel incorrect."); }
    const attestation = [
      `ATTESTATION DE SUPPRESSION DE DONNÉES`,
      ``,
      `Entreprise : ${d.entreprise.nom} (${d.entreprise.ville}) · profil ${d.entreprise.secteur === "AGRI" ? "Agriculture" : "BTP"}`,
      `Demandée par : ${moi.nom}, ${moi.fonction}`,
      `Date : ${new Date().toLocaleString("fr-FR")}`,
      `Données restituées avant suppression : ${exporte.map((x) => (x === "xlsx" ? "classeur Excel" : "fichiers CSV")).join(" et ")}`,
      `Contenu : ${resume(d)}`,
      `Points acceptés : ${cs.map((c) => c.titre).join(" ; ")}`,
      ``,
      `Toutes les données de l'entreprise ont été effacées de cet appareil. Les codes personnels n'étaient conservés que sous forme chiffrée.`,
      `${CABINET.nom} · ${CABINET.signature} · ${CABINET.adresse}, ${CABINET.ville} · WhatsApp ${CABINET.whatsapp}`,
    ].join("\n");
    try { sessionStorage.setItem("ppm-attestation", attestation); } catch { /* ignoré */ }
    noterSuppression(d.entreprise.licence.cle, d.entreprise.nom);
    supprimerProfil(d.entreprise.id);
    fermer();
    aller("/suppression-terminee");
  };
  const etapes = ["Conflits à régler", "Restitution des données", "Confirmation"];
  return (
    <Dialog large ouvert={ouvert} fermer={fermer} icone={Trash2} titre="Supprimer l'entreprise et restituer ses données" sousTitre={`${d.entreprise.nom} · droit à l'effacement et à la portabilité (loi n° 2024/017, RGPD)`}
      pied={<>
        {etape > 1 && <button className="btn btn-outline mr-auto" onClick={() => { setEtape(etape - 1); setErr(""); }}><ArrowLeft />Retour</button>}
        <button className="btn btn-outline" onClick={fermer}>Annuler</button>
        {etape === 1 && <button className="btn btn-primary" disabled={!tousAcceptes} onClick={() => setEtape(2)}>Continuer<ArrowRight /></button>}
        {etape === 2 && <button className="btn btn-primary" disabled={!exporte.length} onClick={() => setEtape(3)}>Continuer<ArrowRight /></button>}
        {etape === 3 && <button className="btn btn-danger" disabled={occupe} onClick={supprimer}><Trash2 />{occupe ? "Vérification…" : "Supprimer définitivement"}</button>}
      </>}>
      <ol className="etapes">{etapes.map((t, i) => <li key={t} className={etape === i + 1 ? "is-on" : etape > i + 1 ? "is-fait" : ""}><span>{etape > i + 1 ? <Check size={13} /> : i + 1}</span>{t}</li>)}</ol>

      {etape === 1 && (
        <div className="mt-5 grid gap-3">
          <p className="text-sm leading-6 text-muted-foreground">Chaque point doit être réglé, ou accepté en connaissance de cause, avant de continuer.</p>
          {cs.map((c) => (
            <label key={c.id} className={`conflit ${acceptes.includes(c.id) ? "is-ok" : ""}`}>
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]" checked={acceptes.includes(c.id)} onChange={(e) => setAcceptes(e.target.checked ? [...acceptes, c.id] : acceptes.filter((x) => x !== c.id))} />
              <span className="min-w-0 flex-1"><span className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle size={15} className="shrink-0 text-[var(--warning)]" />{c.titre}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{c.detail}</span>
                {c.lien && <a href={"#" + c.lien[0]} onClick={fermer} className="mt-1.5 inline-block text-xs font-semibold text-primary hover:underline">{c.lien[1]}</a>}</span>
            </label>
          ))}
        </div>
      )}

      {etape === 2 && (
        <div className="mt-5 grid gap-5">
          <p className="text-sm leading-6 text-muted-foreground">Téléchargez au moins un export : toutes les tables de l'entreprise, lisibles sans l'application. Les codes personnels et les photos de justificatifs n'y figurent pas.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button className={`categorie-tile text-left ${exporte.includes("xlsx") ? "is-selected" : ""}`} disabled={occupe} onClick={() => exporter("xlsx")}><span className="categorie-icone categorie-agri"><FileSpreadsheet size={22} /></span><span className="block font-bold">Classeur Excel (.xlsx)</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">Une feuille par table</span>{exporte.includes("xlsx") && <span className="mt-2 flex items-center gap-1 text-xs font-semibold text-success"><Check size={13} />Téléchargé</span>}</button>
            <button className={`categorie-tile text-left ${exporte.includes("csv") ? "is-selected" : ""}`} disabled={occupe} onClick={() => exporter("csv")}><span className="categorie-icone"><FileArchive size={22} /></span><span className="block font-bold">Fichiers CSV (.zip)</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">Un fichier par table, pour tout logiciel</span>{exporte.includes("csv") && <span className="mt-2 flex items-center gap-1 text-xs font-semibold text-success"><Check size={13} />Téléchargé</span>}</button>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-sm font-semibold">Envoyer la restitution au dirigeant</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">WhatsApp ou la messagerie s'ouvre avec le message prêt : joignez-y le fichier téléchargé. Pour la sécurité des données, ne l'envoyez qu'au numéro ou à l'adresse personnelle du dirigeant.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="WhatsApp du dirigeant"><input className="input tabular" value={tel} onChange={(e) => setTel(e.target.value)} /></Field>
              <Field label="E-mail du dirigeant"><input className="input" type="email" value={mail} onChange={(e) => setMail(e.target.value)} /></Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className={`btn btn-success btn-sm ${!exporte.length || tel.replace(/\D/g, "").length < 9 ? "pointer-events-none opacity-50" : ""}`} target="_blank" rel="noopener noreferrer" href={`https://wa.me/${tel.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`}><MessageCircle />Envoyer par WhatsApp</a>
              <a className={`btn btn-outline btn-sm ${!exporte.length || !/^\S+@\S+\.\S+$/.test(mail) ? "pointer-events-none opacity-50" : ""}`} href={`mailto:${mail}?subject=${encodeURIComponent(`Restitution des données · ${d.entreprise.nom}`)}&body=${encodeURIComponent(message)}`}><Mail />Envoyer par e-mail</a>
            </div>
          </div>
        </div>
      )}

      {etape === 3 && (
        <div className="mt-5 grid gap-4">
          <p className="flex items-start gap-2 rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-2.5 text-sm font-semibold leading-6 text-destructive"><AlertTriangle size={17} className="mt-0.5 shrink-0" />Cette action efface définitivement l'entreprise, ses {d.entreprise.secteur === "AGRI" ? "campagnes" : "chantiers"}, ses saisies, ses utilisateurs et son journal sur cet appareil. Elle ne peut pas être annulée.</p>
          <Field label={`Recopiez le nom de l'entreprise : ${d.entreprise.nom}`}><input className="input" value={nom} onChange={(e) => { setNom(e.target.value); setErr(""); }} /></Field>
          <Field label="Votre code personnel"><input className="input tabular tracking-[0.4em]" type="password" inputMode="numeric" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErr(""); }} /></Field>
          <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1.5 h-4 w-4 shrink-0 accent-[var(--primary)]" checked={definitif} onChange={(e) => setDefinitif(e.target.checked)} />Je confirme avoir récupéré les données et comprends que la suppression est définitive.</label>
          {err && <p className="text-sm font-semibold text-destructive">{err}</p>}
        </div>
      )}
    </Dialog>
  );
}

/** Page affichée après la suppression : attestation à conserver ou à envoyer */
export function SuppressionTerminee() {
  const toast = useToast();
  const texte = (() => { try { return sessionStorage.getItem("ppm-attestation") ?? ""; } catch { return ""; } })();
  return (
    <div className="flex min-h-screen items-start justify-center bg-background px-6 py-12">
      <div className="panel w-full max-w-2xl p-6 md:p-8 page-enter">
        <div className="dialog-icon mb-4"><ShieldCheck size={20} /></div>
        <h1 className="text-2xl font-bold">Entreprise supprimée</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Gardez cette attestation avec l'export de vos données.</p>
        {texte ? <pre className="rapport-texte mt-5 rounded-lg border bg-background">{texte}</pre> : <p className="mt-5 text-sm text-muted-foreground">Aucune attestation à afficher.</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {texte && <button className="btn btn-outline" onClick={async () => { try { await navigator.clipboard.writeText(texte); toast("Attestation copiée."); } catch { toast("Copie impossible ici : sélectionnez le texte."); } }}><Copy />Copier</button>}
          {texte && <a className="btn btn-outline" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(texte)}`}><MessageCircle />WhatsApp</a>}
          <button className="btn btn-primary ml-auto" onClick={() => aller("/")}>Retour à l'accueil</button>
        </div>
      </div>
    </div>
  );
}
