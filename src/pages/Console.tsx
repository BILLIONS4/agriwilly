import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, Ban, CalendarClock, Copy, CreditCard, FileClock, HardHat, KeyRound, LayoutDashboard, LockKeyhole, LogOut, MessageCircle, Plus, Play, Search, ShieldCheck, Sprout, Tags, TrendingUp, Users, Wallet, Trash2, FileSpreadsheet, FileArchive, Check } from "lucide-react";
import { Dialog, Field, Metric, Panel, Tel, Vide, useToast, envoyer, formulaire } from "@/components/ui";
import { useStore } from "@/lib/store";
import { classeurExcel, archiveCsv } from "@/lib/export";
import { telecharger } from "@/lib/telecharger";
import { PiedDePage, CABINET } from "@/components/legal";
import { useConsole, etat, ETATS, MOYENS, JOURS_ESSAI, joursAvant, type Abonnement, type FormuleId, type Moyen, type Etat, type Formule } from "@/lib/console";
import { hacherCode, verifierCode, problemeCode, minutesVerrou, noterEchec, effacerEchecs, INACTIVITE_MIN } from "@/lib/securite";
import { aujourdhui, dateFr, dateHeureFr, fcfa } from "@/lib/calc";
import { retour } from "@/lib/router";
import type { Secteur } from "@/lib/types";

const SESSION = "ppm-console-session";
const nb = (n: number) => n.toLocaleString("fr-FR");
const SECTEUR: Record<Secteur, string> = { BTP: "BTP", AGRI: "Agriculture" };

async function copier(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch { return false; }
}
const lienWhatsApp = (tel: string, texte: string) => `https://wa.me/${tel.replace(/\D/g, "")}?text=${encodeURIComponent(texte)}`;

// ═══════════════════════ Accès sécurisé ═══════════════════════
export function Console() {
  const c = useConsole();
  const toast = useToast();
  const [adminId, setAdminId] = useState<string | null>(() => sessionStorage.getItem(SESSION));
  const admin = c.d.admins.find((a) => a.id === adminId) ?? null;
  const sortir = (msg?: string) => { sessionStorage.removeItem(SESSION); setAdminId(null); if (msg) toast(msg); };

  // Fermeture automatique après inactivité
  useEffect(() => {
    if (!admin) return;
    let t: ReturnType<typeof setTimeout>;
    const relancer = () => { clearTimeout(t); t = setTimeout(() => sortir(`Session de la console fermée après ${INACTIVITE_MIN} minutes d'inactivité.`), INACTIVITE_MIN * 60000); };
    const ev = ["pointerdown", "keydown", "scroll", "touchstart"];
    ev.forEach((e) => addEventListener(e, relancer, { passive: true }));
    relancer();
    return () => { clearTimeout(t); ev.forEach((e) => removeEventListener(e, relancer)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin?.id]);

  if (!admin) return <AccesConsole c={c} entrer={(id) => { sessionStorage.setItem(SESSION, id); setAdminId(id); }} />;
  return <Intranet c={c} admin={admin.nom} sortir={() => { c.tracer(admin.nom, "Déconnexion", "Console"); sortir(); }} />;
}

function AccesConsole({ c, entrer }: { c: ReturnType<typeof useConsole>; entrer: (id: string) => void }) {
  const premier = c.d.admins.length === 0;
  const [nom, setNom] = useState("");
  const [choix, setChoix] = useState(c.d.admins[0]?.id ?? "");
  const [code, setCode] = useState("");
  const [code2, setCode2] = useState("");
  const [err, setErr] = useState("");
  const [patiente, setPatiente] = useState(false);

  const valider = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (premier) {
      if (!nom.trim()) return setErr("Indiquez le nom de l'administrateur.");
      if (!/^\d{6}$/.test(code)) return setErr("Le code de la console doit contenir 6 chiffres.");
      const pb = problemeCode(code); if (pb) return setErr(pb);
      if (code !== code2) return setErr("Les deux codes ne sont pas identiques.");
      setPatiente(true);
      const id = c.creerAdmin(nom.trim(), await hacherCode(code));
      setPatiente(false); entrer(id); return;
    }
    const a = c.d.admins.find((x) => x.id === choix);
    if (!a) return;
    const cle = `console:${a.id}`;
    const bloque = minutesVerrou(cle);
    if (bloque) return setErr(`Accès bloqué après plusieurs codes faux. Réessayez dans ${bloque} minute${bloque > 1 ? "s" : ""}.`);
    setPatiente(true);
    const ok = await verifierCode(code, a.codeHash);
    setPatiente(false);
    if (!ok) {
      const reste = noterEchec(cle); setCode("");
      c.tracer(a.nom, "Connexion refusée", "Console");
      return setErr(reste ? `Code incorrect. Encore ${reste} essai${reste > 1 ? "s" : ""}.` : "Code incorrect. Accès bloqué quelques minutes.");
    }
    effacerEchecs(cle); c.tracer(a.nom, "Connexion", "Console"); entrer(a.id);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-6">
        <div className="flex items-center gap-4"><button className="btn-retour" onClick={() => retour("/")}><ArrowLeft /><span className="hidden sm:inline">Retour</span></button></div>
        <span className="tag"><LockKeyhole size={13} />Intranet du cabinet</span>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-6 px-6 pb-12 md:grid-cols-[1.1fr_1fr] page-enter">
        <form className="panel p-6 md:p-8" {...formulaire(valider)}>
          <div className="dialog-icon mb-5"><ShieldCheck size={20} /></div>
          <p className="eyebrow">Console Yapithe</p>
          <h1 className="mt-2 text-2xl font-bold">{premier ? "Créer le compte administrateur" : "Connexion à la console"}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{premier ? "Premier accès sur cet appareil : ce compte gérera les abonnements, les clés d'activation et les paiements des entreprises clientes." : "Réservé au personnel de Yapithe & Partners. Chaque action est inscrite au journal de la console."}</p>
          <div className="mt-6 grid gap-4">
            {premier ? <Field label="Nom de l'administrateur"><input className="input" value={nom} onChange={(e) => setNom(e.target.value)} autoFocus /></Field>
              : <Field label="Administrateur"><select className="input" value={choix} onChange={(e) => { setChoix(e.target.value); setErr(""); }}>{c.d.admins.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}</select></Field>}
            <Field label="Code de la console (6 chiffres)"><input className="input tabular text-lg tracking-[0.4em]" type="password" inputMode="numeric" autoComplete={premier ? "new-password" : "off"} maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus={!premier} /></Field>
            {premier && <Field label="Confirmer le code"><input className="input tabular text-lg tracking-[0.4em]" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={code2} onChange={(e) => setCode2(e.target.value.replace(/\D/g, ""))} /></Field>}
            {err && <p className="rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-2.5 text-sm font-semibold text-destructive">{err}</p>}
            <button type="button" onClick={envoyer(valider)} className="btn btn-primary btn-lg" disabled={patiente}><LockKeyhole />{patiente ? "Vérification…" : premier ? "Créer et ouvrir la console" : "Ouvrir la console"}</button>
          </div>
        </form>
        <aside className="panel grid content-start gap-4 p-6 text-sm leading-6 text-muted-foreground">
          <h2 className="text-lg font-bold text-foreground">Ce que gère la console</h2>
          {[[KeyRound, "Clés d'activation", "Une clé par entreprise et par secteur (BTP ou Agriculture), générée automatiquement."], [CalendarClock, "Essais et échéances", `Essai de ${JOURS_ESSAI} jours, relances avant l'échéance, période de grâce puis lecture seule.`], [Wallet, "Paiements", "Mobile Money, virement ou espèces : chaque encaissement prolonge l'abonnement."], [ShieldCheck, "Sécurité", "Code chiffré, blocage après 5 codes faux, fermeture après 15 minutes d'inactivité."]].map(([I, t, x]) => {
            const Icone = I as typeof KeyRound;
            return <div key={t as string} className="flex gap-3"><Icone size={18} className="mt-0.5 shrink-0 text-primary" /><p><b className="text-foreground">{t as string}.</b> {x as string}</p></div>;
          })}
        </aside>
      </main>
      <PiedDePage />
    </div>
  );
}

// ═══════════════════════ Intranet ═══════════════════════
type Onglet = "tableau" | "abonnements" | "paiements" | "formules" | "journal";

function Intranet({ c, admin, sortir }: { c: ReturnType<typeof useConsole>; admin: string; sortir: () => void }) {
  const [onglet, setOnglet] = useState<Onglet>("tableau");
  const [nouveau, setNouveau] = useState(false);
  const [encaisser, setEncaisser] = useState<Abonnement | null>(null);
  const [cleCreee, setCleCreee] = useState<Abonnement | null>(null);
  const d = c.d;
  const onglets: [Onglet, string, typeof LayoutDashboard][] = [["tableau", "Tableau de bord", LayoutDashboard], ["abonnements", "Abonnements", Users], ["paiements", "Paiements", CreditCard], ["formules", "Formules", Tags], ["journal", "Journal", FileClock]];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-3 px-5 py-4 md:px-9">
          <div className="flex items-center gap-4"><span className="hidden text-sm font-semibold sm:block">Console Yapithe · Abonnements</span></div>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground md:inline">Connecté : <b className="text-foreground">{admin}</b></span>
            <button className="btn btn-primary btn-sm" onClick={() => setNouveau(true)}><Plus />Nouvel abonnement</button>
            <button className="btn btn-outline btn-sm" onClick={sortir}><LogOut />Quitter</button>
          </div>
        </div>
        <nav className="mx-auto flex w-full max-w-[1400px] gap-1 overflow-x-auto px-3 md:px-7">
          {onglets.map(([k, l, I]) => <button key={k} onClick={() => setOnglet(k)} className={`tab flex shrink-0 items-center gap-2 ${onglet === k ? "is-active" : ""}`}><I size={15} />{l}</button>)}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1400px] flex-1 space-y-6 p-5 md:p-9 page-enter" key={onglet}>
        {onglet === "tableau" && <TableauConsole c={c} admin={admin} ouvrir={setOnglet} encaisser={setEncaisser} />}
        {onglet === "abonnements" && <ListeAbonnements c={c} admin={admin} encaisser={setEncaisser} />}
        {onglet === "paiements" && <ListePaiements c={c} />}
        {onglet === "formules" && <Formules c={c} admin={admin} />}
        {onglet === "journal" && <Panel titre={`Journal de la console · ${nb(d.journal.length)} événements`}>{d.journal.length === 0 ? <Vide titre="Journal vide" texte="Les actions de la console s'inscrivent ici." /> : <div className="scroll-x"><table className="data-table min-w-[720px]"><thead><tr><th>Date</th><th>Par</th><th>Action</th><th>Objet</th></tr></thead><tbody>{d.journal.slice(0, 300).map((e) => <tr key={e.id}><td className="whitespace-nowrap text-sm tabular">{dateHeureFr(e.le)}</td><td className="text-sm">{e.par}</td><td className="text-sm font-semibold">{e.action}</td><td className="text-sm text-muted-foreground">{e.objet}</td></tr>)}</tbody></table></div>}</Panel>}
      </main>
      <PiedDePage />
      <NouvelAbonnement ouvert={nouveau} fermer={() => setNouveau(false)} formules={d.formules} creer={(v) => { const a = c.creerAbonnement(admin, v); setNouveau(false); setCleCreee(a); }} />
      <Encaissement abo={encaisser} formules={d.formules} fermer={() => setEncaisser(null)} valider={(p) => { if (encaisser) c.encaisser(admin, encaisser.id, p); setEncaisser(null); }} />
      <CleCreee abo={cleCreee} fermer={() => setCleCreee(null)} />
    </div>
  );
}

// ─────────── Tableau de bord ───────────
function TableauConsole({ c, admin, ouvrir, encaisser }: { c: ReturnType<typeof useConsole>; admin: string; ouvrir: (o: Onglet) => void; encaisser: (a: Abonnement) => void }) {
  const { abonnements: ab, paiements, formules } = c.d;
  const prix = (id: FormuleId) => formules.find((f) => f.id === id)?.prixMensuel ?? 0;
  const etats = ab.map((a) => ({ a, e: etat(a) }));
  const payants = etats.filter((x) => x.e === "actif" || x.e === "a_renouveler");
  const essais = etats.filter((x) => x.e === "essai");
  const relancer = etats.filter((x) => ["a_renouveler", "grace", "expire"].includes(x.e) || (x.e === "essai" && joursAvant(x.a.fin) <= 3)).sort((x, y) => (x.a.fin < y.a.fin ? -1 : 1));
  const annee = aujourdhui().slice(0, 4);
  const encaisseAnnee = paiements.filter((p) => p.date.startsWith(annee)).reduce((s, p) => s + p.montant, 0);
  const mrr = payants.reduce((s, x) => s + prix(x.a.formule), 0);
  if (ab.length === 0) return (
    <Panel><Vide titre="Aucun abonnement pour l'instant" texte="Créez le premier abonnement pour générer une clé d'activation, ou chargez quatre abonnements fictifs pour découvrir la console." action={<div className="flex flex-wrap justify-center gap-3"><button className="btn btn-outline" onClick={() => c.exemples(admin)}>Charger des exemples</button></div>} /></Panel>
  );
  return (
    <>
      <div><p className="eyebrow">Console Yapithe · {dateFr(aujourdhui())}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">Où en sont les abonnements</h1></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Revenu mensuel récurrent" icone={TrendingUp} valeur={fcfa(mrr)} sous={`${nb(payants.length)} abonnements payants`}
          detail={() => ({ colonnes: [...["Entreprise", "Contact", "Téléphone", "Ville", "Formule", "Fin", "État"], "Par mois"], vide: "Aucun abonnement payant.", lignes: payants.map((x) => [...((x: { a: Abonnement; e: Etat }) => [x.a.entreprise, x.a.contact, <Tel n={x.a.telephone} />, x.a.ville, formules.find((f) => f.id === x.a.formule)?.nom ?? x.a.formule, dateFr(x.a.fin), <span className={`tag ${ETATS[x.e][1]}`}>{ETATS[x.e][0]}</span>])(x), fcfa(prix(x.a.formule))]), total: `Total ${fcfa(mrr)} par mois` })} />
        <Metric label={`Encaissé en ${annee}`} icone={Wallet} ton="success" ligne="line-1" valeur={fcfa(encaisseAnnee)} sous={`${nb(paiements.filter((p) => p.date.startsWith(annee)).length)} paiements`}
          detail={() => ({ colonnes: ["Date", "Entreprise", "Moyen", "Référence", "Mois payés", "Montant"], vide: "Aucun paiement cette année.", lignes: paiements.filter((p) => p.date.startsWith(annee)).sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => [dateFr(p.date), ab.find((a) => a.id === p.aboId)?.entreprise ?? "—", MOYENS[p.moyen], p.reference || "—", String(p.mois), fcfa(p.montant)]) })} />
        <Metric label="Essais en cours" icone={Play} ton="accent" ligne="line-2" valeur={nb(essais.length)} sous={`${JOURS_ESSAI} jours pour convaincre`}
          detail={() => ({ colonnes: [...["Entreprise", "Contact", "Téléphone", "Ville", "Formule", "Fin", "État"], "Jours restants"], vide: "Aucun essai en cours.", lignes: essais.map((x) => [...((x: { a: Abonnement; e: Etat }) => [x.a.entreprise, x.a.contact, <Tel n={x.a.telephone} />, x.a.ville, formules.find((f) => f.id === x.a.formule)?.nom ?? x.a.formule, dateFr(x.a.fin), <span className={`tag ${ETATS[x.e][1]}`}>{ETATS[x.e][0]}</span>])(x), `${joursAvant(x.a.fin)} j`]) })} />
        <Metric label="À relancer" icone={CalendarClock} ton="chart-4" ligne="line-3" valeur={<span className={relancer.length ? "text-destructive" : ""}>{nb(relancer.length)}</span>} sous="Échéance proche, grâce ou expiré"
          detail={() => ({ texte: "Abonnements à relancer, échéance la plus proche d'abord.", colonnes: ["Entreprise", "Contact", "Téléphone", "Ville", "Formule", "Fin", "État"], vide: "Personne à relancer.", lignes: relancer.map((x: { a: Abonnement; e: Etat }) => [x.a.entreprise, x.a.contact, <Tel n={x.a.telephone} />, x.a.ville, formules.find((f) => f.id === x.a.formule)?.nom ?? x.a.formule, dateFr(x.a.fin), <span className={`tag ${ETATS[x.e][1]}`}>{ETATS[x.e][0]}</span>]) })} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel titre="À relancer en priorité" action={<button className="btn btn-ghost btn-sm" onClick={() => ouvrir("abonnements")}>Tous les abonnements<ArrowRight /></button>}>
          {relancer.length === 0 ? <Vide titre="Rien à relancer" texte="Aucune échéance dans les 30 prochains jours." /> : relancer.slice(0, 8).map(({ a, e }) => {
            const j = joursAvant(a.fin);
            return (
              <div key={a.id} className="alert-row items-center">
                <span className={`tag ${ETATS[e][1]}`}>{ETATS[e][0]}</span>
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-snug">{a.entreprise}</p><p className="text-xs leading-5 text-muted-foreground">{SECTEUR[a.secteur]} · {j >= 0 ? `échéance dans ${j} jour${j > 1 ? "s" : ""}` : `échue depuis ${-j} jour${-j > 1 ? "s" : ""}`} ({dateFr(a.fin)})</p></div>
                <div className="flex shrink-0 gap-2">
                  {a.telephone && <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href={lienWhatsApp(a.telephone, `Bonjour ${a.contact}, votre abonnement Project Performance Manager arrive à échéance le ${dateFr(a.fin)}. Nous restons à votre disposition pour le renouvellement. ${CABINET.nom}`)}><MessageCircle />Relancer</a>}
                  <button className="btn btn-outline btn-sm" onClick={() => encaisser(a)}><Wallet />Encaisser</button>
                </div>
              </div>
            );
          })}
        </Panel>
        <Panel titre="Répartition">
          <div className="grid gap-5 p-5">
            {(["BTP", "AGRI"] as Secteur[]).map((s) => {
              const n = ab.filter((a) => a.secteur === s && a.statut !== "resilie").length;
              const tot = ab.filter((a) => a.statut !== "resilie").length || 1;
              return <div key={s}><div className="mb-2 flex items-center justify-between text-sm"><span className="flex items-center gap-2 font-semibold">{s === "BTP" ? <HardHat size={16} className="text-primary" /> : <Sprout size={16} className="text-success" />}{SECTEUR[s]}</span><span className="tabular text-muted-foreground">{nb(n)} abonnement{n > 1 ? "s" : ""}</span></div><div className="progress"><i style={{ width: `${(n / tot) * 100}%` }} /></div></div>;
            })}
            <div className="grid gap-2 border-t pt-4 text-sm">
              {formules.map((f) => { const n = ab.filter((a) => a.formule === f.id && a.statut !== "resilie").length; return <p key={f.id} className="flex justify-between"><span>Formule {f.nom}</span><b className="tabular">{nb(n)}</b></p>; })}
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}

// ─────────── Abonnements ───────────
function ListeAbonnements({ c, admin, encaisser }: { c: ReturnType<typeof useConsole>; admin: string; encaisser: (a: Abonnement) => void }) {
  const toast = useToast();
  const [secteur, setSecteur] = useState("");
  const [filtre, setFiltre] = useState<"" | Etat>("");
  const [q, setQ] = useState("");
  const [confirmer, setConfirmer] = useState<{ a: Abonnement; statut: "suspendu" | "resilie" | "actif" } | null>(null);
  const [suppr, setSuppr] = useState<Abonnement | null>(null);
  const [nomSuppr, setNomSuppr] = useState("");
  const [exporteSuppr, setExporteSuppr] = useState(false);
  const { profils, donneesProfil, supprimerProfil } = useStore();
  const profilLocal = suppr ? profils.find((x) => x.cle === suppr.cle) : undefined;
  const exporterProfil = async (type: "xlsx" | "csv") => {
    const dp = profilLocal && donneesProfil(profilLocal.id); if (!dp) return;
    const f = type === "xlsx" ? classeurExcel(dp) : await archiveCsv(dp);
    const r = await telecharger(f.nom, f.blob);
    if (r === "ok") { setExporteSuppr(true); toast("Données exportées."); } else toast(r === "refuse" ? "Téléchargement annulé." : "Téléchargement indisponible ici.");
  };
  const liste = useMemo(() => c.d.abonnements.filter((a) => (!secteur || a.secteur === secteur) && (!filtre || etat(a) === filtre) && (!q || `${a.entreprise} ${a.contact} ${a.cle} ${a.ville}`.toLowerCase().includes(q.toLowerCase()))).sort((x, y) => (x.fin < y.fin ? -1 : 1)), [c.d.abonnements, secteur, filtre, q]);
  const formule = (id: FormuleId) => c.d.formules.find((f) => f.id === id);
  return (
    <>
      <div><p className="eyebrow">Console Yapithe</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">Abonnements</h1></div>
      <div className="filtres">
        <Field label="Secteur"><select className="select-field" value={secteur} onChange={(e) => setSecteur(e.target.value)}><option value="">Tous</option><option value="BTP">BTP</option><option value="AGRI">Agriculture</option></select></Field>
        <Field label="Statut"><select className="select-field" value={filtre} onChange={(e) => setFiltre(e.target.value as Etat | "")}><option value="">Tous</option>{Object.entries(ETATS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Recherche"><span className="recherche"><Search size={15} /><input className="select-field w-64 !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Entreprise, contact, clé…" /></span></Field>
      </div>
      <Panel titre={`${nb(liste.length)} abonnement${liste.length > 1 ? "s" : ""}`}>
        {liste.length === 0 ? <Vide titre="Aucun abonnement" texte="Aucun abonnement ne correspond à ces filtres." /> : (
          <div className="scroll-x"><table className="data-table min-w-[1080px]"><thead><tr><th>Entreprise</th><th>Secteur / formule</th><th>Clé d'activation</th><th>Échéance</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
            {liste.map((a) => {
              const e = etat(a); const j = joursAvant(a.fin);
              return (
                <tr key={a.id}>
                  <td><p className="font-semibold leading-snug">{a.entreprise}</p><p className="text-xs leading-5 text-muted-foreground">{a.contact}{a.telephone && ` · ${a.telephone}`}{a.ville && ` · ${a.ville}`}</p></td>
                  <td className="text-sm"><p className="font-medium">{SECTEUR[a.secteur]}</p><p className="text-xs text-muted-foreground">{formule(a.formule)?.nom} · {formule(a.formule)?.utilisateurs} utilisateurs</p></td>
                  <td><button className="flex items-center gap-2 font-mono text-[13px] font-semibold hover:text-primary" title="Copier la clé" onClick={async () => toast((await copier(a.cle)) ? "Clé copiée." : `Clé : ${a.cle}`)}>{a.cle}<Copy size={13} /></button><p className="text-xs text-muted-foreground">{a.activeLe ? `Activée le ${dateFr(a.activeLe.slice(0, 10))}` : "Pas encore activée"}</p></td>
                  <td className="text-sm tabular"><p className="font-medium">{dateFr(a.fin)}</p><p className={`text-xs ${j < 0 ? "text-destructive" : "text-muted-foreground"}`}>{j >= 0 ? `dans ${nb(j)} j` : `échue depuis ${nb(-j)} j`}</p></td>
                  <td><span className={`tag ${ETATS[e][1]}`}>{ETATS[e][0]}</span></td>
                  <td><div className="flex flex-wrap justify-end gap-2">
                    {a.statut !== "resilie" && <button className="btn btn-success btn-sm" onClick={() => encaisser(a)}><Wallet />Encaisser</button>}
                    {a.telephone && <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href={lienWhatsApp(a.telephone, `Bonjour ${a.contact}, voici votre clé d'activation Project Performance Manager : ${a.cle}. ${CABINET.nom}`)} title="Envoyer par WhatsApp"><MessageCircle /></a>}
                    <button className="btn btn-ghost btn-icon btn-sm" title="Supprimer l'entreprise et restituer ses données" aria-label={`Supprimer ${a.entreprise}`} onClick={() => { setSuppr(a); setNomSuppr(""); }}><Trash2 /></button>
                    {a.statut === "suspendu" || a.statut === "resilie" ? <button className="btn btn-outline btn-sm" onClick={() => setConfirmer({ a, statut: "actif" })}><BadgeCheck />Réactiver</button>
                      : <button className="btn btn-outline btn-sm" onClick={() => setConfirmer({ a, statut: "suspendu" })}><Ban />Suspendre</button>}
                  </div></td>
                </tr>
              );
            })}
          </tbody></table></div>
        )}
      </Panel>
      <Dialog large ouvert={!!suppr} fermer={() => setSuppr(null)} icone={Trash2} titre={`Supprimer ${suppr?.entreprise ?? ""}`} sousTitre="Résiliation de l'abonnement, restitution des données puis effacement (loi n° 2024/017, RGPD)."
        pied={<><button className="btn btn-outline" onClick={() => setSuppr(null)}>Annuler</button><button className="btn btn-danger" disabled={!suppr || nomSuppr.trim().toLowerCase() !== suppr.entreprise.trim().toLowerCase() || (!!profilLocal && !exporteSuppr)} onClick={() => {
          if (!suppr) return;
          if (profilLocal) supprimerProfil(profilLocal.id);
          c.changerStatut(admin, suppr.id, "resilie");
          c.tracer(admin, profilLocal ? "Entreprise supprimée (données restituées puis effacées)" : "Demande de suppression enregistrée", `${suppr.entreprise} · ${suppr.cle}`);
          setSuppr(null); toast(profilLocal ? "Entreprise supprimée de cet appareil." : "Abonnement résilié, demande de suppression consignée.");
        }}><Trash2 />{profilLocal ? "Supprimer définitivement" : "Résilier et consigner la demande"}</button></>}>
        {suppr && <div className="grid gap-4 text-sm leading-6">
          <div className="grid gap-2 rounded-lg border p-4">
            <p className="font-semibold">Points à régler avant de supprimer</p>
            <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
              <li>Échéance actuelle : {dateFr(suppr.fin)}. La suppression ne déclenche aucun remboursement automatique de la période restante.</li>
              <li>Restituer les données à l'entreprise avant tout effacement, uniquement à son dirigeant ({suppr.contact}{suppr.telephone ? `, ${suppr.telephone}` : ""}).</li>
              <li>Pièces comptables : obligation de conservation (en général 10 ans en droit OHADA) qui revient à l'entreprise avec son export.</li>
            </ul>
          </div>
          {profilLocal ? (
            <div className="grid gap-3">
              <p>Les données de cette entreprise sont présentes sur cet appareil. Exportez-les avant suppression :</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-outline btn-sm" onClick={() => exporterProfil("xlsx")}><FileSpreadsheet />Excel</button>
                <button className="btn btn-outline btn-sm" onClick={() => exporterProfil("csv")}><FileArchive />CSV</button>
                {suppr.telephone && <a className={`btn btn-success btn-sm ${!exporteSuppr ? "pointer-events-none opacity-50" : ""}`} target="_blank" rel="noopener noreferrer" href={`https://wa.me/${suppr.telephone.replace(/\D/g, "")}?text=${encodeURIComponent(`Bonjour ${suppr.contact}, voici la restitution des données de ${suppr.entreprise} (Project Performance Manager) avant la suppression demandée. Le fichier est joint à ce message. ${CABINET.nom}`)}`}><MessageCircle />Envoyer par WhatsApp</a>}
              </div>
              {exporteSuppr && <p className="flex items-center gap-1.5 text-xs font-semibold text-success"><Check size={14} />Export téléchargé</p>}
            </div>
          ) : <p className="rounded-md bg-secondary px-3 py-2.5 text-xs leading-5 text-muted-foreground">Aucune donnée de cette entreprise sur cet appareil : ses données sont sur les appareils de l'entreprise. L'abonnement sera résilié et la demande consignée ; l'entreprise peut exporter puis supprimer elle-même ses données depuis Paramètres › Données. Avec le serveur, l'effacement se fera d'ici, après restitution.</p>}
          <Field label={`Recopiez le nom de l'entreprise : ${suppr.entreprise}`}><input className="input" value={nomSuppr} onChange={(e) => setNomSuppr(e.target.value)} /></Field>
        </div>}
      </Dialog>
      <Dialog ouvert={!!confirmer} fermer={() => setConfirmer(null)} icone={confirmer?.statut === "actif" ? BadgeCheck : Ban} titre={confirmer?.statut === "actif" ? `Réactiver ${confirmer?.a.entreprise} ?` : `Suspendre ${confirmer?.a.entreprise} ?`} sousTitre={confirmer?.statut === "actif" ? "L'entreprise retrouve l'accès complet jusqu'à la date d'échéance." : "L'application de l'entreprise passe en lecture seule : ses données restent consultables et exportables."}
        pied={<><button className="btn btn-outline" onClick={() => setConfirmer(null)}>Annuler</button>{confirmer?.statut === "suspendu" && <button className="btn btn-outline text-destructive" onClick={() => { c.changerStatut(admin, confirmer.a.id, "resilie"); setConfirmer(null); toast("Abonnement résilié."); }}>Résilier</button>}<button className={`btn ${confirmer?.statut === "actif" ? "btn-primary" : "btn-danger"}`} onClick={() => { if (confirmer) { c.changerStatut(admin, confirmer.a.id, confirmer.statut); toast(confirmer.statut === "actif" ? "Abonnement réactivé." : "Abonnement suspendu."); } setConfirmer(null); }}>{confirmer?.statut === "actif" ? "Réactiver" : "Suspendre"}</button></>}>
        <p className="text-sm leading-6 text-muted-foreground">L'opération est inscrite au journal de la console avec votre nom.</p>
      </Dialog>
    </>
  );
}

// ─────────── Paiements ───────────
function ListePaiements({ c }: { c: ReturnType<typeof useConsole> }) {
  const { paiements, abonnements } = c.d;
  const total = paiements.reduce((s, p) => s + p.montant, 0);
  const parMoyen = (Object.keys(MOYENS) as Moyen[]).map((m) => ({ m, v: paiements.filter((p) => p.moyen === m).reduce((s, p) => s + p.montant, 0) })).filter((x) => x.v > 0);
  return (
    <>
      <div><p className="eyebrow">Console Yapithe</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">Paiements reçus</h1></div>
      {parMoyen.length > 0 && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{parMoyen.map(({ m, v }) => <Metric key={m} label={MOYENS[m]} icone={Wallet} valeur={fcfa(v)} sous={`${Math.round((v / total) * 100)} % des encaissements`} detail={() => ({ colonnes: ["Date", "Entreprise", "Référence", "Montant"], lignes: paiements.filter((p) => p.moyen === m).sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => [dateFr(p.date), abonnements.find((a) => a.id === p.aboId)?.entreprise ?? "—", p.reference || "—", fcfa(p.montant)]) })} />)}</div>}
      <Panel titre={`${nb(paiements.length)} paiements · ${fcfa(total)}`}>
        {paiements.length === 0 ? <Vide titre="Aucun paiement" texte="Utilisez « Encaisser » sur un abonnement pour enregistrer un paiement et prolonger la licence." /> : (
          <div className="scroll-x"><table className="data-table min-w-[860px]"><thead><tr><th>Date</th><th>Entreprise</th><th>Moyen</th><th>Référence</th><th>Durée</th><th>Montant</th></tr></thead><tbody>
            {[...paiements].sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => <tr key={p.id}><td className="text-sm tabular">{dateFr(p.date)}</td><td className="font-semibold">{abonnements.find((a) => a.id === p.aboId)?.entreprise ?? "—"}<p className="text-xs font-normal text-muted-foreground">par {p.par}</p></td><td className="text-sm">{MOYENS[p.moyen]}</td><td className="font-mono text-xs">{p.reference || "—"}</td><td className="text-sm tabular">{p.mois} mois</td><td className="font-semibold tabular">{fcfa(p.montant)}</td></tr>)}
          </tbody></table></div>
        )}
      </Panel>
    </>
  );
}

// ─────────── Formules ───────────
function Formules({ c, admin }: { c: ReturnType<typeof useConsole>; admin: string }) {
  const toast = useToast();
  const [f, setF] = useState<Formule[]>(c.d.formules);
  return (
    <>
      <div><p className="eyebrow">Console Yapithe</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">Formules et tarifs</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Le nombre d'utilisateurs s'applique à l'activation du profil. Les tarifs servent au calcul du revenu récurrent et pré-remplissent les encaissements.</p></div>
      <div className="grid gap-4 md:grid-cols-3">
        {f.map((x, i) => (
          <div key={x.id} className="panel p-5">
            <p className="text-lg font-bold">{x.nom}</p>
            <div className="mt-4 grid gap-3">
              <Field label="Utilisateurs inclus"><input className="input tabular" inputMode="numeric" value={x.utilisateurs} onChange={(e) => setF(f.map((y, j) => (j === i ? { ...y, utilisateurs: Number(e.target.value.replace(/\D/g, "")) || 0 } : y)))} /></Field>
              <Field label="Prix mensuel (F CFA)"><input className="input tabular" inputMode="numeric" value={x.prixMensuel.toLocaleString("fr-FR")} onChange={(e) => setF(f.map((y, j) => (j === i ? { ...y, prixMensuel: Number(e.target.value.replace(/\D/g, "")) || 0 } : y)))} /></Field>
              <p className="text-xs text-muted-foreground">Soit {fcfa(x.prixMensuel * 12)} par an</p>
              <button className="btn btn-outline btn-sm" disabled={JSON.stringify(x) === JSON.stringify(c.d.formules[i])} onClick={() => { c.changerFormule(admin, x); toast(`Formule ${x.nom} enregistrée.`); }}>Enregistrer</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ─────────── Dialogues ───────────
function NouvelAbonnement({ ouvert, fermer, formules, creer }: { ouvert: boolean; fermer: () => void; formules: Formule[]; creer: (v: Parameters<ReturnType<typeof useConsole>["creerAbonnement"]>[1]) => void }) {
  const init = { entreprise: "", contact: "", telephone: "+237 ", ville: "Yaoundé", secteur: "BTP" as Secteur, formule: "essentiel" as FormuleId, essai: true, mois: 12, note: "" };
  const [v, setV] = useState(init);
  const [err, setErr] = useState("");
  useEffect(() => { if (ouvert) { setV(init); setErr(""); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert]);
  const ok = () => {
    if (!v.entreprise.trim() || !v.contact.trim()) return setErr("Le nom de l'entreprise et le contact sont obligatoires.");
    if (v.telephone.replace(/\D/g, "").length < 9) return setErr("Indiquez un numéro WhatsApp complet pour envoyer la clé.");
    creer({ ...v, entreprise: v.entreprise.trim(), contact: v.contact.trim() });
  };
  return (
    <Dialog large ouvert={ouvert} fermer={fermer} icone={KeyRound} titre="Nouvel abonnement" sousTitre="Une clé d'activation est générée pour le secteur choisi. Elle ne servira qu'une fois." pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-primary" onClick={ok}><KeyRound />Générer la clé</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
          {(["BTP", "AGRI"] as Secteur[]).map((s) => <button type="button" key={s} onClick={() => setV({ ...v, secteur: s })} className={`coverage-tile flex items-center gap-3 p-4 text-left ${v.secteur === s ? "is-selected" : ""}`}>{s === "BTP" ? <HardHat className="text-primary" /> : <Sprout className="text-success" />}<span><span className="block font-semibold">Profil {SECTEUR[s]}</span><span className="text-xs text-muted-foreground">{s === "BTP" ? "Chantiers, lots, décomptes" : "Campagnes, parcelles, récoltes"}</span></span></button>)}
        </div>
        <Field label="Entreprise"><input className="input" value={v.entreprise} onChange={(e) => setV({ ...v, entreprise: e.target.value })} /></Field>
        <Field label="Ville"><input className="input" value={v.ville} onChange={(e) => setV({ ...v, ville: e.target.value })} /></Field>
        <Field label="Contact (DG ou responsable)"><input className="input" value={v.contact} onChange={(e) => setV({ ...v, contact: e.target.value })} /></Field>
        <Field label="WhatsApp du contact"><input className="input tabular" inputMode="tel" value={v.telephone} onChange={(e) => setV({ ...v, telephone: e.target.value })} /></Field>
        <Field label="Formule"><select className="input" value={v.formule} onChange={(e) => setV({ ...v, formule: e.target.value as FormuleId })}>{formules.map((f) => <option key={f.id} value={f.id}>{f.nom} · {f.utilisateurs} utilisateurs · {fcfa(f.prixMensuel)}/mois</option>)}</select></Field>
        <Field label="Démarrage"><select className="input" value={v.essai ? "essai" : String(v.mois)} onChange={(e) => setV({ ...v, essai: e.target.value === "essai", mois: e.target.value === "essai" ? 12 : Number(e.target.value) })}><option value="essai">Essai gratuit de {JOURS_ESSAI} jours</option><option value="1">Payé · 1 mois</option><option value="3">Payé · 3 mois</option><option value="6">Payé · 6 mois</option><option value="12">Payé · 12 mois</option></select></Field>
        {!v.essai && <p className="rounded-md bg-secondary px-3 py-2.5 text-xs leading-5 text-muted-foreground sm:col-span-2">Pensez à enregistrer le paiement correspondant avec « Encaisser » pour qu'il apparaisse dans les encaissements.</p>}
        <Field label="Note interne (facultatif)"><input className="input" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Ex. : recommandé par…" /></Field>
        {err && <p className="text-sm font-semibold text-destructive sm:col-span-2">{err}</p>}
      </div>
    </Dialog>
  );
}

function CleCreee({ abo, fermer }: { abo: Abonnement | null; fermer: () => void }) {
  const toast = useToast();
  if (!abo) return null;
  const msg = `Bonjour ${abo.contact}, bienvenue sur Project Performance Manager. Votre clé d'activation (profil ${SECTEUR[abo.secteur]}) : ${abo.cle}. À saisir dans votre espace : « Saisir ma clé d'activation ». ${abo.statut === "essai" ? `Essai gratuit jusqu'au ${dateFr(abo.fin)}.` : `Abonnement valable jusqu'au ${dateFr(abo.fin)}.`} ${CABINET.nom}`;
  return (
    <Dialog ouvert fermer={fermer} icone={BadgeCheck} titre="Clé d'activation générée" sousTitre={`${abo.entreprise} · profil ${SECTEUR[abo.secteur]} · ${abo.statut === "essai" ? `essai jusqu'au ${dateFr(abo.fin)}` : `jusqu'au ${dateFr(abo.fin)}`}`}
      pied={<><button className="btn btn-outline" onClick={async () => toast((await copier(abo.cle)) ? "Clé copiée." : "Copie impossible ici : sélectionnez la clé.")}><Copy />Copier</button><a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={lienWhatsApp(abo.telephone, msg)}><MessageCircle />Envoyer par WhatsApp</a></>}>
      <p className="select-all rounded-lg border bg-background px-4 py-5 text-center font-mono text-2xl font-bold tracking-wider">{abo.cle}</p>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">L'entreprise la saisit dans son espace : bandeau « Saisir ma clé d'activation » ou Paramètres › Licence. La clé ne sert qu'une fois et doit correspondre au domaine de son profil.</p>
    </Dialog>
  );
}

function Encaissement({ abo, formules, fermer, valider }: { abo: Abonnement | null; formules: Formule[]; fermer: () => void; valider: (p: { montant: number; moyen: Moyen; reference: string; mois: number; date: string }) => void }) {
  const [mois, setMois] = useState(12);
  const [moyen, setMoyen] = useState<Moyen>("mtn_momo");
  const [reference, setReference] = useState("");
  const [montant, setMontant] = useState(0);
  const [err, setErr] = useState("");
  const prix = abo ? formules.find((f) => f.id === abo.formule)?.prixMensuel ?? 0 : 0;
  useEffect(() => { if (abo) { setMois(12); setMoyen("mtn_momo"); setReference(""); setMontant(prix * 12); setErr(""); } }, [abo, prix]);
  if (!abo) return null;
  const ok = () => {
    if (montant <= 0) return setErr("Indiquez le montant reçu.");
    if (moyen !== "especes" && reference.trim().length < 4) return setErr("La référence de la transaction est obligatoire (identifiant Mobile Money ou de virement).");
    valider({ montant, moyen, reference: reference.trim(), mois, date: aujourdhui() });
  };
  return (
    <Dialog ouvert fermer={fermer} icone={Wallet} titre={`Encaisser · ${abo.entreprise}`} sousTitre={`Échéance actuelle : ${dateFr(abo.fin)}. Le paiement prolonge l'abonnement et lève une éventuelle suspension liée à l'échéance.`} pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-success" onClick={ok}><BadgeCheck />Valider le paiement</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Durée payée"><select className="input" value={mois} onChange={(e) => { const m = Number(e.target.value); setMois(m); setMontant(prix * m); }}>{[1, 3, 6, 12, 24].map((m) => <option key={m} value={m}>{m} mois</option>)}</select></Field>
        <Field label="Montant reçu (F CFA)"><input className="input tabular" inputMode="numeric" value={montant.toLocaleString("fr-FR")} onChange={(e) => setMontant(Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
        <Field label="Moyen de paiement"><select className="input" value={moyen} onChange={(e) => setMoyen(e.target.value as Moyen)}>{Object.entries(MOYENS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Référence de la transaction"><input className="input font-mono" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={moyen === "especes" ? "N° de reçu (facultatif)" : "Ex. : MP241209.1530.A12345"} /></Field>
        {err && <p className="text-sm font-semibold text-destructive sm:col-span-2">{err}</p>}
      </div>
    </Dialog>
  );
}
