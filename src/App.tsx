import { useEffect } from "react";
import { useRoute, aller } from "@/lib/router";
import { useStore } from "@/lib/store";
import { peut, accueilRole } from "@/lib/perm";
import { MainOeuvre, Magasin, CahierCulture, Rapports, SanteCultures } from "@/pages/Agri";
import { Carte } from "@/pages/Carte";
import { Analytique } from "@/pages/Analytique";
import { CentrePilotage } from "@/pages/Pilotage";
import { Tresorerie } from "@/pages/Tresorerie";
import { Distribution } from "@/pages/Distribution";
import { RapportJour } from "@/pages/RapportJour";
import { Achats, Historique, Fournisseurs, TableauxAchats } from "@/pages/Achats";
import { Shell } from "@/components/shell";
import { FenetresLegales } from "@/components/legal";
import { SuppressionTerminee } from "@/components/suppression";
import { Intro, Activation, Connexion, EspaceEntreprise } from "@/pages/Acces";
import { Console } from "@/pages/Console";
import { Tableau } from "@/pages/Tableau";
import { Projets } from "@/pages/Projets";
import { ProjetDetail } from "@/pages/ProjetDetail";
import { Terrain } from "@/pages/Terrain";
import { Validations, Alertes, JournalAudit, Parametres } from "@/pages/Admin";
import { Registre, Analyses, type Fait } from "@/pages/Faits";

export default function App() {
  return <><Routes /><FenetresLegales /></>;
}

function Routes() {
  const route = useRoute();
  const { d, moi } = useStore();
  const prive = route.startsWith("/app");
  const cible = prive && !d ? "/acces" : prive && !moi ? "/connexion" : route === "/connexion" && !d ? "/acces" : null;
  useEffect(() => { if (cible) aller(cible); }, [cible]);
  if (cible) return null;

  if (route === "/console") return <Console />;
  if (route === "/suppression-terminee") return <SuppressionTerminee />;
  if (route.startsWith("/acces")) return <EspaceEntreprise secteur={route.endsWith("/btp") ? "BTP" : route.endsWith("/agriculture") ? "AGRI" : undefined} />;
  if (route.startsWith("/activation")) return <Activation secteurChoisi={route.endsWith("/btp") ? "BTP" : route.endsWith("/agriculture") ? "AGRI" : undefined} />;
  if (route === "/connexion") return <Connexion />;
  if (!prive || !moi) return <Intro />;

  const r = moi.role;
  const agri = d!.entreprise.secteur === "AGRI";
  const faitPermis = (fait: string, vue: string) => (fait === "recettes" ? peut.voirVentes(r) : fait === "depenses" ? peut.voirFinances(r) : peut.voirTechnique(r) && peut.voirFinances(r)) && (vue === "registre" || peut.voirAnalyses(r));
  let page;
  const m = /^\/app\/projets\/(.+)$/.exec(route);
  const f = /^\/app\/f\/(depenses|avancement|recettes|recoltes)\/(registre|analyses)$/.exec(route);
  if (m) page = <ProjetDetail id={m[1]} />;
  else if (f && !(f[1] === "recoltes" && !agri) && faitPermis(f[1], f[2])) page = f[2] === "registre" ? <Registre key={route} fait={f[1] as Fait} /> : <Analyses key={route} fait={f[1] as Fait} />;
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
  else if (agri && route === "/app/rapports" && peut.rapports(r)) page = <Rapports />;
  else if (route === "/app/terrain" && peut.saisir(r)) page = <Terrain />;
  else if (route === "/app/validations" && peut.valider(r)) page = <Validations />;
  else if (route === "/app/alertes" && peut.voirTableauDG(r)) page = <Alertes />;
  else if (route === "/app/journal" && peut.voirJournal(r)) page = <JournalAudit />;
  else if (route === "/app/parametres" && (r === "dg" || r === "controleur")) page = <Parametres />;
  else if (route !== accueilRole(r) && route !== "/app/projets") { setTimeout(() => aller(accueilRole(r))); return null; }
  else page = <Projets />;
  return <Shell route={route}>{page}</Shell>;
}
