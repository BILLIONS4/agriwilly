import { useEffect, useState, type ReactNode } from "react";
import { Gauge, Landmark, Truck, Map as MapIcon, Calculator, LayoutDashboard, FolderKanban, Smartphone, CheckCheck, ScrollText, Settings, LogOut, Menu, X, WifiOff, Plus, ShieldAlert, Wallet, Ruler, Receipt, Wheat, ChevronDown, Bell, Printer, Clock3, BellRing, ArrowRight, ArrowLeft, KeyRound, Users, Package, NotebookPen, FileText, Bug, Send, ShoppingCart, History, Store, BarChart3 } from "lucide-react";
import { Brand, Pastille, useToast } from "./ui";
import { PiedDePage } from "./legal";
import { ActivationCle } from "./licence";
import { INACTIVITE_MIN } from "@/lib/securite";
import { LogoEntreprise } from "./style";
import { useStyleEntreprise } from "@/lib/style";
import { useStore } from "@/lib/store";
import { peut, ROLES, accueilRole, roleLimite } from "@/lib/perm";
import { alertes, aujourdhui, dateFr } from "@/lib/calc";
import { aller, retour } from "@/lib/router";
import { voc } from "@/lib/vocab";
import { PERIODES, usePeriode, type Periode } from "@/lib/periode";

type Lien = { to: string; label: string; icon: React.ComponentType<{ size?: number }>; sous?: { to: string; label: string }[] };

export function Shell({ route, children }: { route: string; children: ReactNode }) {
  const { d, moi, enLigne, lectureSeule, deconnecter } = useStore();
  const { periode, setPeriode } = usePeriode();
  const [ouvert, setOuvert] = useState(false);
  const [notif, setNotif] = useState(false);
  const [cleOuverte, setCleOuverte] = useState(false);
  const [heure, setHeure] = useState(() => new Date());
  const [deplies, setDeplies] = useState<string[]>(() => [route.split("/").slice(0, 4).join("/")]);
  useStyleEntreprise(d?.entreprise.style);
  const toast = useToast();
  // Fermeture automatique de la session après une période d'inactivité
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const relancer = () => { clearTimeout(t); t = setTimeout(() => { deconnecter(); aller("/connexion"); toast(`Session fermée après ${INACTIVITE_MIN} minutes d'inactivité.`); }, INACTIVITE_MIN * 60000); };
    const ev = ["pointerdown", "keydown", "scroll", "touchstart"];
    ev.forEach((e) => addEventListener(e, relancer, { passive: true }));
    relancer();
    return () => { clearTimeout(t); ev.forEach((e) => removeEventListener(e, relancer)); };
  }, [deconnecter, toast]);
  useEffect(() => { const t = setInterval(() => setHeure(new Date()), 30000); return () => clearInterval(t); }, []);
  if (!d || !moi) return null;
  const r = moi.role;
  const s = d.entreprise.secteur;
  const v = voc(s);

  const fait = (cle: string, label: string, icon: Lien["icon"]): Lien => ({
    to: `/app/f/${cle}`, label, icon,
    sous: [{ to: `/app/f/${cle}/registre`, label: "Registre & suivi qualitatif" }, ...(peut.voirAnalyses(r) ? [{ to: `/app/f/${cle}/analyses`, label: "Analyses" }] : [])],
  });
  const agri = s === "AGRI";
  const groupes: { titre: string; liens: Lien[] }[] = [
    { titre: "Pilotage", liens: [
      ...(peut.voirTableauDG(r) ? [{ to: "/app/tableau", label: "Vue d'ensemble", icon: LayoutDashboard }] : []),
      ...(peut.centrePilotage(r) ? [{ to: "/app/pilotage", label: "Centre de pilotage", icon: Gauge }] : []),
      { to: "/app/projets", label: roleLimite(r) ? `Mes ${v.projets.toLowerCase()}` : v.projets, icon: FolderKanban },
      ...(peut.voirFoncier(r) ? [{ to: "/app/carte", label: "Plan de l'exploitation", icon: MapIcon }] : []),
      ...(peut.tresorerie(r) ? [{ to: "/app/tresorerie", label: "Trésorerie", icon: Landmark }] : []),
      ...(peut.analytique(r) ? [{ to: "/app/analytique", label: "Comptabilité analytique", icon: Calculator }] : []),
    ] },
    { titre: "Faits suivis", liens: [
      ...(peut.voirFinances(r) ? [fait("depenses", "Dépenses", Wallet)] : []),
      ...(peut.voirFinances(r) && peut.voirTechnique(r) ? [fait("avancement", v.avancement, Ruler)] : []),
      ...(peut.voirVentes(r) ? [fait("recettes", s === "BTP" ? "Décomptes" : "Ventes", Receipt)] : []),
      ...(agri && peut.voirFinances(r) && peut.voirTechnique(r) ? [fait("recoltes", "Récoltes et pertes", Wheat)] : []),
    ] },
    ...(peut.achats(r) ? [{ titre: "Dépenses et achats", liens: [
      { to: "/app/achats", label: "Demandes et commandes", icon: ShoppingCart },
      ...(peut.historique(r) ? [{ to: "/app/achats/historique", label: "Historique des dépenses", icon: History }] : []),
      { to: "/app/achats/fournisseurs", label: "Fournisseurs", icon: Store },
      ...(!agri && peut.magasin(r) ? [{ to: "/app/magasin", label: "Magasin du chantier", icon: Package }] : []),
      { to: "/app/achats/tableaux", label: "Tableaux de bord achats", icon: BarChart3 },
    ] }] : []),
    ...(agri ? [{ titre: "Exploitation", liens: [
      ...(peut.mainOeuvre(r) ? [{ to: "/app/main-oeuvre", label: "Main-d'œuvre", icon: Users }] : []),
      ...(peut.magasin(r) ? [{ to: "/app/magasin", label: "Magasin", icon: Package }] : []),
      ...(peut.distribution(r) ? [{ to: "/app/distribution", label: "Ventes et distribution", icon: Truck }] : []),
      ...(peut.cahier(r) ? [{ to: "/app/sante", label: "Santé des parcelles", icon: Bug }] : []),
      ...(peut.cahier(r) ? [{ to: "/app/cahier", label: "Cahier de culture", icon: NotebookPen }] : []),
      ...(peut.rapports(r) ? [{ to: "/app/rapports", label: "Rapports externes", icon: FileText }] : []),
    ] }] : []),
    { titre: "Outils", liens: [
      ...(peut.saisir(r) ? [{ to: "/app/terrain", label: "Saisie terrain", icon: Smartphone }] : []),
      ...(peut.valider(r) ? [{ to: "/app/validations", label: "Validations", icon: CheckCheck }] : []),
      ...(peut.rapportJour(r) ? [{ to: "/app/rapport-jour", label: "Rapport du jour", icon: Send }] : []),
      ...(peut.voirJournal(r) ? [{ to: "/app/journal", label: "Journal d'audit", icon: ScrollText }] : []),
      ...(r === "dg" || r === "controleur" ? [{ to: "/app/parametres", label: "Paramètres et accès", icon: Settings }] : []),
    ] },
  ];
  const tous = groupes.flatMap((g) => g.liens.flatMap((l) => [{ to: l.to, label: l.label }, ...(l.sous ?? []).map((x) => ({ to: x.to, label: `${l.label} · ${x.label}` }))]));
  const courant = [...tous].sort((a, b) => b.to.length - a.to.length).find((l) => route.startsWith(l.to)) ?? tous[0];

  const accueil = accueilRole(r);
  const essai = d.entreprise.licence.statut === "essai";
  const joursEssai = Math.round((new Date(d.entreprise.licence.fin + "T12:00").getTime() - new Date(aujourdhui() + "T12:00").getTime()) / 86400000);
  const peutActiver = r === "dg" || r === "controleur";
  const parent = /^\/app\/projets\/.+/.test(route) ? "/app/projets" : accueil;
  // L'agronome (chef d'exploitation) reçoit toujours les alertes de terrain, même quand la marge lui est masquée
  const al = peut.voirTableauDG(r) ? alertes(d) : r === "chef_exploitation" ? alertes(d).filter((a) => /^(acc|int|pt|liv|inv)-/.test(a.id)) : [];
  const attente = d.depenses.filter((x) => x.statut === "en_attente").length + d.avancements.filter((x) => x.statut === "en_attente").length;
  const nbNotif = al.filter((a) => a.gravite === "rouge").length + (peut.valider(r) ? attente : 0);
  const mobiles = [
    ...(peut.voirTableauDG(r) ? [{ to: "/app/tableau", label: "Vue d'ensemble", icon: LayoutDashboard }] : []),
    ...(r === "magasinier" ? [{ to: "/app/magasin", label: "Magasin", icon: Package }] : []),
    ...(agri && r === "conseiller" ? [{ to: "/app/cahier", label: "Cahier", icon: NotebookPen }] : []),
    { to: "/app/projets", label: v.projets, icon: FolderKanban },
    ...(peut.saisir(r) ? [{ to: "/app/terrain", label: "Saisie", icon: Smartphone }] : []),
    ...(agri && peut.pointer(r) ? [{ to: "/app/main-oeuvre", label: "Pointage", icon: Users }] : []),
    ...(peut.valider(r) ? [{ to: "/app/validations", label: "Validations", icon: CheckCheck }] : peut.voirFinances(r) ? [{ to: "/app/f/depenses/registre", label: "Dépenses", icon: Wallet }] : []),
  ].slice(0, 4);

  return (
    <div className="app-shell min-h-screen">
      <aside className={`app-sidebar no-print ${ouvert ? "is-open" : ""}`}>
        <a href="#/" className="block px-6 pb-5 pt-7" title="Retour à la page de garde"><Brand /></a>
        <div className="mx-5 mb-5 flex items-start gap-3 rounded-md border bg-background px-3 py-3">
          <LogoEntreprise style={d.entreprise.style} nom={d.entreprise.nom} />
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-snug">{moi.nom}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{ROLES[r]} · {d.entreprise.nom}</p>
            <p className="mt-1.5"><span className="tag">Profil {v.espace}</span></p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-4 pb-4">
          {groupes.filter((g) => g.liens.length).map((g) => (
            <div key={g.titre} className="mb-4">
              <p className="nav-groupe">{g.titre}</p>
              <div className="space-y-1">
                {g.liens.map((l) => l.sous ? (
                  <div key={l.to}>
                    <button className={`nav-item w-full ${route.startsWith(l.to) ? "nav-active" : ""}`} onClick={() => setDeplies((x) => (x.includes(l.to) ? x.filter((y) => y !== l.to) : [...x, l.to]))}>
                      <l.icon size={19} /><span className="flex-1 text-left">{l.label}</span><ChevronDown size={15} className={`transition-transform ${deplies.includes(l.to) || route.startsWith(l.to) ? "rotate-180" : ""}`} />
                    </button>
                    {(deplies.includes(l.to) || route.startsWith(l.to)) && (
                      <div className="ml-6 mt-1 space-y-0.5 border-l pl-3">
                        {l.sous.map((x) => <a key={x.to} href={"#" + x.to} onClick={() => setOuvert(false)} className={`nav-sous ${route.startsWith(x.to) ? "is-active" : ""}`}>{x.label}</a>)}
                      </div>
                    )}
                  </div>
                ) : (
                  <a key={l.to} href={"#" + l.to} onClick={() => setOuvert(false)} className={`nav-item ${courant?.to === l.to ? "nav-active" : ""}`}><l.icon size={19} /><span className="flex-1">{l.label}</span></a>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t px-6 pb-5 pt-4">
          <button className="btn btn-outline w-full" onClick={() => { deconnecter(); aller("/connexion"); }}><LogOut />Se déconnecter</button>
          <p className="powered mt-3 text-center text-muted-foreground">Powered by <b className="text-foreground">Yapithe &amp; Partners</b><br />Performance Solutions</p>
        </div>
        <button className="btn btn-ghost btn-icon absolute right-3 top-3 md:hidden" aria-label="Fermer le menu" onClick={() => setOuvert(false)}><X /></button>
      </aside>
      {ouvert && <div className="menu-backdrop md:hidden" onClick={() => setOuvert(false)} />}
      <div className="app-content flex min-h-screen flex-col">
        {!enLigne && <div className="banner banner-off no-print"><WifiOff size={16} />Hors connexion : vos saisies sont enregistrées sur cet appareil.</div>}
        {essai && !lectureSeule && <div className="banner banner-essai no-print"><KeyRound size={16} /><span className="flex-1">Essai gratuit : {joursEssai > 1 ? `${joursEssai} jours restants` : joursEssai === 1 ? "dernier jour" : "se termine aujourd'hui"} (jusqu'au {dateFr(d.entreprise.licence.fin)}).</span>{peutActiver && <button className="btn btn-primary btn-sm" onClick={() => setCleOuverte(true)}>Saisir ma clé d'activation</button>}</div>}
        {lectureSeule && <div className="banner banner-warn no-print"><ShieldAlert size={16} /><span className="flex-1">{r === "auditeur" ? "Accès auditeur : lecture seule." : essai ? "Période d'essai terminée : l'application est en lecture seule jusqu'à la saisie de votre clé d'activation. Vos données sont conservées." : "Licence expirée : l'application est en lecture seule. Vos données restent consultables et exportables."}</span>{r !== "auditeur" && peutActiver && <button className="btn btn-primary btn-sm" onClick={() => setCleOuverte(true)}>Saisir ma clé d'activation</button>}</div>}
        <ActivationCle ouvert={cleOuverte} fermer={() => setCleOuverte(false)} />
        <header className="no-print flex min-h-20 flex-wrap items-center justify-between gap-3 border-b bg-card px-5 py-3 md:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <button className="btn btn-ghost btn-icon md:hidden" onClick={() => setOuvert(!ouvert)} aria-label="Ouvrir le menu"><Menu /></button>
            {route !== accueil && <button className="btn-retour" onClick={() => retour(parent)} title="Revenir à la page précédente"><ArrowLeft /><span className="hidden sm:inline">Retour</span></button>}
            <span className="text-sm font-semibold leading-snug">{courant?.label ?? "Project Performance Manager"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {route.startsWith("/app/f/") && (
              <select className="select-field min-h-9 py-1.5" value={periode} onChange={(e) => setPeriode(e.target.value as Periode)} aria-label="Période">
                {Object.entries(PERIODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            )}
            <span className="hidden items-center gap-1.5 px-2 text-xs font-semibold text-muted-foreground tabular lg:flex"><Clock3 size={15} />{heure.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
            <button className="btn btn-ghost btn-icon hidden sm:inline-flex" title="Imprimer" aria-label="Imprimer" onClick={() => print()}><Printer /></button>
            <div className="relative">
              <button className={`btn btn-ghost btn-icon ${nbNotif ? "cloche-active" : ""}`} title="Centre de notifications" aria-label="Centre de notifications" onClick={() => setNotif(!notif)}><Bell /></button>
              {notif && (
                <div className="notif-panel">
                  <p className="border-b px-4 py-3 text-sm font-bold">Centre de notifications</p>
                  {peut.valider(r) && attente > 0 && <a href="#/app/validations" onClick={() => setNotif(false)} className="alert-row hover:bg-muted"><CheckCheck size={16} className="mt-0.5 text-primary" /><div><p className="text-sm font-semibold">{attente} saisies à valider</p><p className="text-xs text-muted-foreground">Dépenses et avancements en attente</p></div></a>}
                  {al.slice(0, 6).map((a) => <a key={a.id} href={a.lien ?? `#/app/projets/${a.projetId}`} onClick={() => setNotif(false)} className="alert-row hover:bg-muted"><Pastille c={a.gravite} /><div className="min-w-0"><p className="text-sm font-semibold leading-snug">{a.titre}</p><p className="text-xs leading-5 text-muted-foreground">{d.projets.find((p) => p.id === a.projetId)?.nom}</p></div></a>)}
                  {!al.length && !(peut.valider(r) && attente) && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Aucune notification.</p>}
                  {al.length > 0 && <a href="#/app/alertes" onClick={() => setNotif(false)} className="flex items-center justify-center gap-2 border-t px-4 py-3 text-sm font-semibold text-primary"><BellRing size={15} />Toutes les alertes<ArrowRight size={15} /></a>}
                </div>
              )}
            </div>
            <span className="hidden sm:block"><span className="avatar-initials" title={`${moi.nom} · ${ROLES[r]}`}>{moi.nom.split(" ").map((m) => m[0]).slice(0, 2).join("")}</span></span>
            {peut.saisir(r) && !lectureSeule && route !== "/app/terrain" && <a href="#/app/terrain" className="btn btn-primary btn-sm"><Plus />Saisir</a>}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-5 md:p-9">{children}</main>
        <PiedDePage />
      </div>
      <nav className="mobile-nav no-print">
        {mobiles.map((l) => <a key={l.to} href={"#" + l.to} className={route.startsWith(l.to) ? "is-active" : ""}><l.icon size={20} /><span>{l.label}</span></a>)}
      </nav>
    </div>
  );
}
