import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useMouvement } from "./mouvement";
import { Gauge, Landmark, Truck, Map as MapIcon, Calculator, LayoutDashboard, FolderKanban, Smartphone, CheckCheck, ScrollText, Settings, LogOut, Menu, X, WifiOff, Plus, ShieldAlert, Wallet, Ruler, Receipt, Wheat, ChevronDown, Bell, Printer, Clock3, BellRing, ArrowRight, ArrowLeft, KeyRound, Users, Package, NotebookPen, FileText, Bug, Send, ShoppingCart, History, Store, BarChart3, Presentation as IconePresenter , Keyboard , SlidersHorizontal, House, Target } from "lucide-react";
import { Dialog, Pastille, useToast } from "./ui";
import { BoutonInstaller } from "./pwa";
import { useTheme } from "@/lib/theme";
import { PiedDePage } from "./legal";
import { ActivationCle } from "./licence";
import { INACTIVITE_MIN } from "@/lib/securite";
import { LogoEntreprise } from "./style";
import { Avatar, ChoixPhotoProfil } from "./avatar";
import { CompteRenduAppel } from "./compteRenduAppel";
import { useStyleEntreprise } from "@/lib/style";
import { useStore } from "@/lib/store";
import { peut, ROLES, accueilRole, roleLimite, peutPresenter } from "@/lib/perm";
import { alertes, aujourdhui, dateFr, regles } from "@/lib/calc";
import { restantsHebdo, semaine } from "@/lib/semaine";
import { aller, retour, useCoucheRetour } from "@/lib/router";
import { voc } from "@/lib/vocab";
import { PERIODES, usePeriode, type Periode } from "@/lib/periode";
import { Assistant } from "./assistant";

// Le mode Présenter (diapositives, PowerPoint) n'est chargé qu'à la première ouverture
const ModePresentation = lazy(() => import("./presentation").then((m) => ({ default: m.ModePresentation })));

type Lien = { to: string; label: string; icon: React.ComponentType<{ size?: number }>; sous?: { to: string; label: string }[] };

export function Shell({ route, children }: { route: string; children: ReactNode }) {
  const { d, moi, enLigne, lectureSeule, deconnecter, activerCle, photoUtilisateur } = useStore();
  const { periode, setPeriode } = usePeriode();
  const [profil, setProfil] = useState<{ photo?: string } | null>(null);
  const [errProfil, setErrProfil] = useState("");
  const [ouvert, setOuvert] = useState(false);
  useCoucheRetour(ouvert, () => setOuvert(false)); // le retour du téléphone referme le menu
  const [notif, setNotif] = useState(false);
  const zoneNotif = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!notif) return;
    const dehors = (e: PointerEvent) => { if (!zoneNotif.current?.contains(e.target as Node)) setNotif(false); };
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") setNotif(false); };
    document.addEventListener("pointerdown", dehors); document.addEventListener("keydown", echap);
    return () => { document.removeEventListener("pointerdown", dehors); document.removeEventListener("keydown", echap); };
  }, [notif]);
  const [cleOuverte, setCleOuverte] = useState(false);
  const [presenter, setPresenter] = useState(false);
  const [heure, setHeure] = useState(() => new Date());
  const [deplies, setDeplies] = useState<string[]>(() => [route.split("/").slice(0, 4).join("/")]);
  const mainRef = useRef<HTMLElement>(null);
  const barreRef = useRef<HTMLSpanElement>(null);
  useMouvement(mainRef, barreRef);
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
  // Clé d'activation saisie dès la création du compte : appliquée à l'ouverture de l'espace
  useEffect(() => {
    const cle = sessionStorage.getItem("ppm-cle-initiale");
    if (!cle || !d) return;
    sessionStorage.removeItem("ppm-cle-initiale");
    const e = activerCle(cle);
    toast(e ? `Clé d'activation non appliquée : ${e} Vous pourrez la saisir depuis Paramètres.` : "Clé d'activation appliquée : votre licence est active.");
  }, [d, activerCle, toast]);
  // Raccourcis clavier (sur ordinateur) : la table est remplie à chaque rendu, l'écoute est posée une fois
  const [aideClavier, setAideClavier] = useState(false);
  const theme = useTheme();
  const clavier = useRef<{ liens: string[]; presenter: boolean; saisir: boolean }>({ liens: [], presenter: false, saisir: false });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement | null;
      const enSaisie = !!cible && (/^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName) || cible.isContentEditable);
      const c = clavier.current;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); dispatchEvent(new Event("ppm-assistant")); return; }
      if (enSaisie || e.ctrlKey || e.metaKey) return;
      if (e.altKey && /^Digit[1-9]$/.test(e.code)) { const to = c.liens[Number(e.code.slice(5)) - 1]; if (to) { e.preventDefault(); aller(to); } return; }
      if (e.altKey && e.code === "KeyS" && c.saisir) { e.preventDefault(); aller("/app/terrain"); return; }
      if (e.altKey && e.code === "KeyP" && c.presenter) { e.preventDefault(); setPresenter(true); return; }
      if (e.altKey && e.code === "KeyN") { e.preventDefault(); setNotif((x) => !x); return; }
      if (!e.altKey && e.key === "?") { e.preventDefault(); setAideClavier(true); return; }
      if (!e.altKey && e.key === "/") { e.preventDefault(); dispatchEvent(new Event("ppm-assistant")); }
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);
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
    ...(peut.prospection(r) ? [{ titre: "Commercial", liens: [
      { to: "/app/prospection", label: r === "commercial" ? "Ma prospection" : "Prospection", icon: Target, sous: [{ to: "/app/prospection", label: "Vue d'ensemble" }, { to: "/app/prospection/carte", label: "Carte de pénétration" }, { to: "/app/prospection/pipeline", label: "Pipeline" }, ...(r !== "commercial" ? [{ to: "/app/prospection/commerciaux", label: "Résultats par commercial" }] : [])] },
    ] }] : []),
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
      ...(peut.rapportJour(r) ? [{ to: "/app/rapport-", label: "Rapports à envoyer", icon: Send, sous: [{ to: "/app/rapport-jour", label: "Rapport du jour" }, { to: "/app/rapport-semaine", label: "Rapport de la semaine" }] }] : []),
      ...(peut.voirJournal(r) ? [{ to: "/app/journal", label: "Historique des modifications", icon: ScrollText }] : []),
      ...(r === "dg" || r === "controleur" ? [{ to: "/app/parametres", label: "Paramètres et accès", icon: Settings }] : []),
      ...(r === "dg" || r === "controleur" ? [{ to: "/app/adapter", label: "Adapter à mon entreprise", icon: SlidersHorizontal }] : []),
    ] },
  ];
  clavier.current = { liens: groupes.flatMap((g) => g.liens.map((l) => l.sous?.[0]?.to ?? l.to)).slice(0, 9), presenter: peutPresenter(r), saisir: peut.saisir(r) && !lectureSeule };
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
  // Rappel du lundi : le rapport de la semaine écoulée n'a pas encore été envoyé à tout le monde
  const regl = regles(d), semR = semaine();
  const hebdo = peut.rapportJour(r) ? restantsHebdo(regl.destinataires, regl.envoisHebdo, semR).length : 0;
  const nbNotif = al.filter((a) => a.gravite === "rouge").length + (peut.valider(r) ? attente : 0) + (hebdo ? 1 : 0);
  const mobiles = [
    { to: "/app/aujourdhui", label: "Aujourd'hui", icon: House },
    ...(r === "commercial" && peut.prospection(r) ? [{ to: "/app/prospection/pipeline", label: "Pipeline", icon: Target }, { to: "/app/prospection/carte", label: "Carte", icon: MapIcon }] : []),
    ...(peut.voirTableauDG(r) ? [{ to: "/app/tableau", label: "Tableau", icon: LayoutDashboard }] : []),
    ...(r === "magasinier" ? [{ to: "/app/magasin", label: "Magasin", icon: Package }] : []),
    ...(agri && r === "conseiller" ? [{ to: "/app/cahier", label: "Cahier", icon: NotebookPen }] : []),
    { to: "/app/projets", label: v.projets, icon: FolderKanban },
    ...(peut.saisir(r) ? [{ to: "/app/terrain", label: "Saisie", icon: Smartphone }] : []),
    ...(agri && peut.pointer(r) ? [{ to: "/app/main-oeuvre", label: "Pointage", icon: Users }] : []),
    ...(peut.valider(r) ? [{ to: "/app/validations", label: "Valider", icon: CheckCheck }] : peut.voirFinances(r) ? [{ to: "/app/f/depenses/registre", label: "Dépenses", icon: Wallet }] : []),
  ].slice(0, 5);

  return (
    <div className="app-shell min-h-screen">
      <aside className={`app-sidebar no-print ${ouvert ? "is-open" : ""}`}>
        <div className="mx-5 mb-5 mt-6 rounded-md border bg-background px-3 py-3">
          <button type="button" className="carte-moi-bouton" onClick={() => { setErrProfil(""); setProfil({ photo: moi.photo }); }} disabled={lectureSeule} title={moi.photo ? "Changer ma photo de profil" : "Ajouter ma photo de profil"}>
            <span className="carte-moi"><Avatar nom={moi.nom} photo={moi.photo} className="carte-moi-avatar" /><span className="carte-moi-logo"><LogoEntreprise style={d.entreprise.style} nom={d.entreprise.nom} taille={20} /></span></span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold leading-snug">{moi.nom}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{ROLES[r]} · {d.entreprise.nom}</span>
              {!moi.photo && !lectureSeule && <span className="carte-moi-photo mt-1 block">+ Ajouter ma photo</span>}
            </span>
          </button>
          <p className="mt-2"><span className="tag">Profil {v.espace}</span></p>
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
          <BoutonInstaller className="btn btn-outline mb-2 w-full" />
          {/* téléphone : ces réglages quittent l'en-tête pour l'alléger */}
          <div className="mb-2 grid gap-2 sm:hidden">
            {peutPresenter(r) && <button className="btn btn-outline w-full" onClick={() => { setOuvert(false); setPresenter(true); }}><IconePresenter />Présenter les données</button>}
            <button className="btn btn-outline w-full" onClick={theme.basculer}><span className={`theme-pastille ${theme.vert ? "is-vert" : ""}`} aria-hidden="true" />Design {theme.vert ? "vert" : "blanc"} · passer au {theme.vert ? "blanc" : "vert"}</button>
          </div>
          <button className="btn btn-outline w-full" onClick={() => { deconnecter(); aller("/connexion"); }}><LogOut />Se déconnecter</button>
          <button type="button" className="raccourcis-lien" onClick={() => setAideClavier(true)}><Keyboard size={14} />Raccourcis clavier <kbd>?</kbd></button>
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
        <header className="app-entete no-print flex min-h-20 flex-wrap items-center justify-between gap-3 border-b px-5 py-3 md:px-9">
          <span ref={barreRef} className="app-progres" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-3">
            <button className="btn btn-ghost btn-icon md:hidden" onClick={() => setOuvert(!ouvert)} aria-label="Ouvrir le menu"><Menu /></button>
            {route !== accueil && <button className="btn-retour" onClick={() => retour(parent)} title="Revenir à la page précédente"><ArrowLeft /><span className="hidden sm:inline">Retour</span></button>}
            <span className="app-entete-titre leading-snug">{route.startsWith("/app/kpi/") ? "Comprendre ce chiffre" : route === "/app/aujourdhui" ? "Aujourd'hui" : courant?.label ?? "Chronos"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {route.startsWith("/app/f/") && (
              <select className="select-field min-h-9 py-1.5" value={periode} onChange={(e) => setPeriode(e.target.value as Periode)} aria-label="Période">
                {Object.entries(PERIODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            )}
            <span className="horloge tabular hidden sm:inline-flex" title={heure.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })}><Clock3 size={15} /><span className="horloge-date hidden lg:inline">{(() => { const t = heure.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); })()}</span>{heure.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
            {peutPresenter(r) && <button className="btn btn-outline btn-sm max-sm:hidden" onClick={() => setPresenter(true)} title="Présenter les données de l'entreprise"><IconePresenter /><span className="hidden md:inline">Présenter</span></button>}
            <button className="btn btn-ghost btn-sm theme-choix max-sm:hidden" onClick={theme.basculer} title={`Couleur du design : ${theme.vert ? "vert" : "blanc"}. Toucher pour passer au ${theme.vert ? "blanc" : "vert"}.`} aria-label={`Design ${theme.vert ? "vert" : "blanc"}, passer au ${theme.vert ? "blanc" : "vert"}`}><span className={`theme-pastille ${theme.vert ? "is-vert" : ""}`} aria-hidden="true" /><span className="hidden xl:inline">{theme.vert ? "Vert" : "Blanc"}</span></button>
            <button className="btn btn-ghost btn-icon hidden sm:inline-flex" title="Imprimer" aria-label="Imprimer" onClick={() => print()}><Printer /></button>
            <div className="relative" ref={zoneNotif}>
              <button className={`btn btn-ghost btn-icon ${nbNotif ? "cloche-active" : ""}`} title="Centre de notifications" aria-label="Centre de notifications" onClick={() => setNotif(!notif)}><Bell /></button>
              {notif && (
                <div className="notif-panel">
                  <p className="border-b px-4 py-3 text-sm font-bold">Centre de notifications</p>
                  {hebdo > 0 && <a href="#/app/rapport-semaine" onClick={() => setNotif(false)} className="alert-row hover:bg-muted"><Send size={16} className="mt-0.5 text-primary" /><div><p className="text-sm font-semibold">Rapport de la semaine à envoyer</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Semaine {semR.libelle} : {hebdo} destinataire{hebdo > 1 ? "s" : ""} ne l'{hebdo > 1 ? "ont" : "a"} pas encore reçu.</p></div></a>}
                  {peut.valider(r) && attente > 0 && <a href="#/app/validations" onClick={() => setNotif(false)} className="alert-row hover:bg-muted"><CheckCheck size={16} className="mt-0.5 text-primary" /><div><p className="text-sm font-semibold">{attente} saisies à valider</p><p className="text-xs text-muted-foreground">Dépenses et avancements en attente</p></div></a>}
                  {al.slice(0, 6).map((a) => <a key={a.id} href={a.lien ?? `#/app/projets/${a.projetId}`} onClick={() => setNotif(false)} className="alert-row hover:bg-muted"><Pastille c={a.gravite} /><div className="min-w-0"><p className="text-sm font-semibold leading-snug">{a.titre}</p><p className="text-xs leading-5 text-muted-foreground">{d.projets.find((p) => p.id === a.projetId)?.nom}</p></div></a>)}
                  {!al.length && !hebdo && !(peut.valider(r) && attente) && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Aucune notification.</p>}
                  {al.length > 0 && <a href="#/app/alertes" onClick={() => setNotif(false)} className="flex items-center justify-center gap-2 border-t px-4 py-3 text-sm font-semibold text-primary"><BellRing size={15} />Toutes les alertes<ArrowRight size={15} /></a>}
                </div>
              )}
            </div>
            <button type="button" className="hidden rounded-full sm:block" onClick={() => { setErrProfil(""); setProfil({ photo: moi.photo }); }} disabled={lectureSeule} aria-label="Mon profil"><Avatar nom={moi.nom} photo={moi.photo} titre={`${moi.nom} · ${ROLES[r]}`} /></button>
            {peut.saisir(r) && !lectureSeule && route !== "/app/terrain" && <a href="#/app/terrain" className="btn btn-primary btn-sm max-sm:hidden"><Plus />Saisir</a>}
          </div>
        </header>
        <main ref={mainRef} className="mx-auto w-full max-w-[1600px] flex-1 p-5 md:p-9">{children}</main>
        <PiedDePage />
        <CompteRenduAppel />
        <Dialog ouvert={!!profil} fermer={() => setProfil(null)} titre="Mon profil" sousTitre={`${moi.nom} · ${ROLES[r]} · ${d.entreprise.nom}`}
          pied={<><button className="btn btn-outline" onClick={() => setProfil(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
            if (!profil) return;
            const m = photoUtilisateur(moi.id, profil.photo);
            if (m) { setErrProfil(m); return; }
            setProfil(null); toast("Photo de profil enregistrée.");
          }}>Enregistrer</button></>}>
          {profil && <ChoixPhotoProfil nom={moi.nom} photo={profil.photo} changer={(p) => { setErrProfil(""); setProfil({ photo: p }); }} />}
          {errProfil && <p className="mt-3 text-sm font-semibold text-destructive">{errProfil}</p>}
        </Dialog>
        {peutPresenter(r) && presenter && <Suspense fallback={null}><ModePresentation ouvert={presenter} fermer={() => setPresenter(false)} /></Suspense>}
        <Assistant />
        <Dialog ouvert={aideClavier} fermer={() => setAideClavier(false)} icone={Keyboard} titre="Raccourcis clavier" sousTitre="Pour aller plus vite sur ordinateur." pied={<button className="btn btn-primary" onClick={() => setAideClavier(false)}>Fermer</button>}>
          <dl className="raccourcis">
            {([["Ctrl + K  ou  /", "Ouvrir l'assistant"], ...(peut.saisir(r) && !lectureSeule ? [["Alt + S", "Nouvelle saisie terrain"]] : []), ...(peutPresenter(r) ? [["Alt + P", "Présenter les données"]] : []), ["Alt + N", "Ouvrir ou fermer les notifications"], ["Alt + 1 à 9", "Aller aux rubriques du menu, dans l'ordre"], ["Échap", "Fermer une fenêtre"], ["?", "Afficher cette aide"]] as [string, string][]).map(([t, l]) => (
              <div key={t}><dt>{t.split("  ou  ").map((x, i) => <span key={i}>{i > 0 && " ou "}{x.split(" + ").map((y, j) => <span key={j}>{j > 0 && " + "}<kbd>{y}</kbd></span>)}</span>)}</dt><dd>{l}</dd></div>
            ))}
          </dl>
        </Dialog>
      </div>
      <nav className="mobile-nav no-print">
        {mobiles.map((l) => <a key={l.to} href={"#" + l.to} className={route.startsWith(l.to) ? "is-active" : ""}><l.icon size={20} /><span>{l.label}</span></a>)}
      </nav>
    </div>
  );
}
