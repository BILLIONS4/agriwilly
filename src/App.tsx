import { NOMS_KPI, type IdKpi } from "./lib/kpiNoms";
import { Component, lazy, Suspense, useEffect, type ReactNode } from "react";
import { useRoute, remplacer } from "@/lib/router";
import { useStore } from "@/lib/store";
import { peut, accueilRole } from "@/lib/perm";
import { Shell } from "@/components/shell";
import { FenetresLegales } from "@/components/legal";
import { Activation, Connexion, EspaceEntreprise } from "@/pages/Acces";
import type { Fait } from "@/pages/Faits";

// Pages chargées à la demande : l'ouverture de l'application est plus rapide, surtout sur téléphone
const Comprendre = lazy(() => import("./pages/Comprendre").then((m) => ({ default: m.Comprendre })));
const MainOeuvre = lazy(() => import("@/pages/Agri").then((m) => ({ default: m.MainOeuvre })));
const Magasin = lazy(() => import("@/pages/Agri").then((m) => ({ default: m.Magasin })));
const CahierCulture = lazy(() => import("@/pages/Agri").then((m) => ({ default: m.CahierCulture })));
const Rapports = lazy(() => import("@/pages/Agri").then((m) => ({ default: m.Rapports })));
const SanteCultures = lazy(() => import("@/pages/Agri").then((m) => ({ default: m.SanteCultures })));
const Carte = lazy(() => import("@/pages/Carte").then((m) => ({ default: m.Carte })));
const Analytique = lazy(() => import("@/pages/Analytique").then((m) => ({ default: m.Analytique })));
const CentrePilotage = lazy(() => import("@/pages/Pilotage").then((m) => ({ default: m.CentrePilotage })));
const Tresorerie = lazy(() => import("@/pages/Tresorerie").then((m) => ({ default: m.Tresorerie })));
const Distribution = lazy(() => import("@/pages/Distribution").then((m) => ({ default: m.Distribution })));
const Prospection = lazy(() => import("@/pages/Prospection").then((m) => ({ default: m.Prospection })));
const Aujourdhui = lazy(() => import("@/pages/Aujourdhui").then((m) => ({ default: m.Aujourdhui })));
const RapportSemaine = lazy(() => import("@/pages/RapportSemaine").then((m) => ({ default: m.RapportSemaine })));
const RapportJour = lazy(() => import("@/pages/RapportJour").then((m) => ({ default: m.RapportJour })));
const Achats = lazy(() => import("@/pages/Achats").then((m) => ({ default: m.Achats })));
const Historique = lazy(() => import("@/pages/Achats").then((m) => ({ default: m.Historique })));
const Fournisseurs = lazy(() => import("@/pages/Achats").then((m) => ({ default: m.Fournisseurs })));
const TableauxAchats = lazy(() => import("@/pages/Achats").then((m) => ({ default: m.TableauxAchats })));
const Console = lazy(() => import("@/pages/Console").then((m) => ({ default: m.Console })));
const Tableau = lazy(() => import("@/pages/Tableau").then((m) => ({ default: m.Tableau })));
const Projets = lazy(() => import("@/pages/Projets").then((m) => ({ default: m.Projets })));
const ProjetDetail = lazy(() => import("@/pages/ProjetDetail").then((m) => ({ default: m.ProjetDetail })));
const Terrain = lazy(() => import("@/pages/Terrain").then((m) => ({ default: m.Terrain })));
const Validations = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.Validations })));
const Alertes = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.Alertes })));
const JournalAudit = lazy(() => import("@/pages/Historique").then((m) => ({ default: m.JournalAudit })));
const Parametres = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.Parametres })));
const Adapter = lazy(() => import("@/pages/Adapter").then((m) => ({ default: m.Adapter })));
const Registre = lazy(() => import("@/pages/Faits").then((m) => ({ default: m.Registre })));
const Analyses = lazy(() => import("@/pages/Faits").then((m) => ({ default: m.Analyses })));

const Accueil = lazy(() => import("@/pages/Accueil").then((m) => ({ default: m.Accueil })));
const SuppressionTerminee = lazy(() => import("@/components/suppression").then((m) => ({ default: m.SuppressionTerminee })));
/** Une page qui n'arrive pas à se charger (hors connexion, mise à jour) affiche un message au lieu de tout bloquer */
const versionRemplacee = (e: unknown) => /dynamically imported module|Importing a module script failed|error loading dynamically|Unable to preload CSS|Failed to fetch|MIME type|ChunkLoadError/i.test(String((e as Error)?.message ?? e));
class GardePage extends Component<{ children: ReactNode; cle: string }, { erreur: boolean; detail: string }> {
  state = { erreur: false, detail: "" };
  static getDerivedStateFromError(e: unknown) { return { erreur: true, detail: String((e as Error)?.message ?? e).slice(0, 300) }; }
  componentDidCatch(e: unknown) {
    console.error("[Project Performance Manager] page non ouverte :", e);
    // Une nouvelle version vient d'être mise en ligne : on recharge une fois pour prendre la version complète
    if (versionRemplacee(e) && navigator.onLine) {
      const cle = "ppm-rechargement-" + this.props.cle;
      try { if (!sessionStorage.getItem(cle)) { sessionStorage.setItem(cle, "1"); location.reload(); } } catch { /* stockage indisponible : on laisse le bouton */ }
    }
  }
  componentDidUpdate(p: { cle: string }) { if (p.cle !== this.props.cle && this.state.erreur) this.setState({ erreur: false, detail: "" }); }
  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <div className="panel mx-auto max-w-xl p-8 text-center">
        <h1 className="text-xl font-bold">Cette page n'a pas pu s'ouvrir</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{navigator.onLine ? "Une nouvelle version de l'application vient peut-être d'être installée." : "Vous êtes hors connexion et cette page n'a pas encore été enregistrée sur l'appareil. Elle le sera dès la prochaine ouverture avec Internet."} Les autres pages restent utilisables.</p>
        <button className="btn btn-primary mt-5" onClick={() => location.reload()}>Réessayer</button>
        {this.state.detail && <details className="mt-5 text-left text-xs text-muted-foreground"><summary className="cursor-pointer">Détail technique (à transmettre au support)</summary><p className="mt-2 break-words font-mono">{this.state.detail}</p></details>}
      </div>
    );
  }
}

const Chargement = () => <div className="chargement-page" role="status" aria-label="Chargement"><span /></div>;

export default function App() {
  return <><Routes /><FenetresLegales /></>;
}

function Routes() {
  const route = useRoute();
  const { d, moi } = useStore();
  const prive = route.startsWith("/app");
  const cible = prive && !d ? "/acces" : prive && !moi ? "/connexion" : route === "/connexion" && !d ? "/acces" : null;
  useEffect(() => { if (cible) remplacer(cible); }, [cible]);
  if (cible) return null;

  if (route === "/console") return <GardePage cle={route}><Suspense fallback={<Chargement />}><Console /></Suspense></GardePage>;
  if (route === "/suppression-terminee") return <GardePage cle={route}><Suspense fallback={<Chargement />}><SuppressionTerminee /></Suspense></GardePage>;
  if (route.startsWith("/acces")) return <EspaceEntreprise secteur={route.endsWith("/btp") ? "BTP" : route.endsWith("/agriculture") ? "AGRI" : undefined} />;
  if (route.startsWith("/activation")) return <Activation secteurChoisi={route.endsWith("/btp") ? "BTP" : route.endsWith("/agriculture") ? "AGRI" : undefined} />;
  if (route === "/connexion") return <Connexion />;
  if (!prive || !moi) return <GardePage cle={route}><Suspense fallback={<div className="min-h-screen bg-background" />}><Accueil /></Suspense></GardePage>;

  const r = moi.role;
  const agri = d!.entreprise.secteur === "AGRI";
  const faitPermis = (fait: string, vue: string) => (fait === "recettes" ? peut.voirVentes(r) : fait === "depenses" ? peut.voirFinances(r) : peut.voirTechnique(r) && peut.voirFinances(r)) && (vue === "registre" || peut.voirAnalyses(r));
  let page;
  const m = /^\/app\/projets\/(.+)$/.exec(route);
  const f = /^\/app\/f\/(depenses|avancement|recettes|recoltes)\/(registre|analyses)$/.exec(route);
  const kpi = /^\/app\/kpi\/([a-z-]+)(?:\/([^/]+))?$/.exec(route);
  if (m) page = <ProjetDetail id={m[1]} />;
  else if (f && !(f[1] === "recoltes" && !agri) && faitPermis(f[1], f[2])) page = f[2] === "registre" ? <Registre key={route} fait={f[1] as Fait} /> : <Analyses key={route} fait={f[1] as Fait} />;
  else if (kpi && (NOMS_KPI as Record<string, string>)[kpi[1]]) page = <Comprendre key={route} id={kpi[1] as IdKpi} projetId={kpi[2] ? decodeURIComponent(kpi[2]) : undefined} />;
  else if (route === "/app/tableau" && peut.voirTableauDG(r)) page = <Tableau />;
  else if (agri && route === "/app/main-oeuvre" && peut.mainOeuvre(r)) page = <MainOeuvre />;
  else if (route === "/app/magasin" && peut.magasin(r)) page = <Magasin />;
  else if (route === "/app/achats" && peut.achats(r)) page = <Achats />;
  else if (route === "/app/achats/historique" && peut.historique(r)) page = <Historique />;
  else if (route === "/app/achats/fournisseurs" && peut.achats(r)) page = <Fournisseurs />;
  else if (route === "/app/achats/tableaux" && peut.achats(r)) page = <TableauxAchats />;
  else if (agri && route === "/app/cahier" && peut.cahier(r)) page = <CahierCulture />;
  else if (agri && route === "/app/sante" && peut.cahier(r)) page = <SanteCultures />;
  else if (agri && route === "/app/carte" && peut.voirFoncier(r)) page = <Carte />;
  else if (agri && route === "/app/analytique" && peut.analytique(r)) page = <Analytique />;
  else if (agri && route === "/app/pilotage" && peut.centrePilotage(r)) page = <CentrePilotage />;
  else if (agri && route === "/app/tresorerie" && peut.tresorerie(r)) page = <Tresorerie />;
  else if (agri && route === "/app/distribution" && peut.distribution(r)) page = <Distribution />;
  else if (route === "/app/rapport-jour" && peut.rapportJour(r)) page = <RapportJour />;
  else if (route === "/app/rapport-semaine" && peut.rapportJour(r)) page = <RapportSemaine />;
  else if (route === "/app/aujourdhui") page = <Aujourdhui />;
  else if (/^\/app\/prospection(\/(carte|pipeline|commerciaux))?$/.test(route) && peut.prospection(r)) page = <Prospection key={route} vue={(route.split("/")[3] as "carte" | "pipeline" | "commerciaux" | undefined) ?? "ensemble"} />;
  else if (agri && route === "/app/rapports" && peut.rapports(r)) page = <Rapports />;
  else if (route === "/app/terrain" && peut.saisir(r)) page = <Terrain />;
  else if (route === "/app/validations" && peut.valider(r)) page = <Validations />;
  else if (route === "/app/alertes" && peut.voirTableauDG(r)) page = <Alertes />;
  else if (route === "/app/journal" && peut.voirJournal(r)) page = <JournalAudit />;
  else if (route === "/app/parametres" && (r === "dg" || r === "controleur")) page = <Parametres />;
  else if (route === "/app/adapter" && (r === "dg" || r === "controleur")) page = <Adapter />;
  else if (route !== accueilRole(r) && route !== "/app/projets") { setTimeout(() => remplacer(accueilRole(r))); return null; }
  else page = <Projets />;
  return <Shell route={route}><GardePage cle={route}><Suspense fallback={<Chargement />}>{page}</Suspense></GardePage></Shell>;
}
