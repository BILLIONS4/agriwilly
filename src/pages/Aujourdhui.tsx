// « Aujourd'hui » : l'écran d'arrivée sur téléphone. Pour chaque rôle, l'essentiel seulement :
// trois chiffres, ce qui attend une action (validation en un geste), et les actions rapides du terrain.
import { useState, type ReactNode } from "react";
import { History, Target, UserPlus, Map as MapIcon, Wallet, Ruler, ShoppingCart, Users, ScanLine, Package, Send, LayoutDashboard, NotebookPen, CheckCheck, Check, X, ChevronRight, Camera, WifiOff, TriangleAlert, PartyPopper, MapPin, Siren } from "lucide-react";
import { useStore } from "@/lib/store";
import { peut, projetsVisibles, roleLimite } from "@/lib/perm";
import { indicateurs, alertes, exigeDG, depassePoste, fcfa, dateFr } from "@/lib/calc";
import { stockArticle } from "@/lib/achats";
import { useKpi } from "@/lib/useKpi";
import { voc } from "@/lib/vocab";
import { aller } from "@/lib/router";
import { BoutonAppel, DetailMetric, Dialog, Field, Tel, useToast, type DetailKpi } from "@/components/ui";
import { Scanner, ouvrirMouvement } from "@/components/scanner";
import { Avatar } from "@/components/avatar";
import { prospectsVisibles, suivi, etapeDe, converti, ETAPES, ETATS_SUIVI, ouvrirFicheProspect, nouveauProspect } from "@/lib/prospection";
import type { Avancement, Depense } from "@/lib/types";

interface Chiffre { label: string; valeur: string; detail?: string; href?: string; ton?: "bon" | "alerte" | "neutre"; liste?: () => DetailKpi }
interface Action { label: string; texte: string; icone: typeof Wallet; faire: () => void; ton?: "principal" }

const ouvrirSaisie = (mode: "depense" | "avancement") => { sessionStorage.setItem("ppm-terrain-mode", mode); aller("/app/terrain"); };
const court = (n: number) => {
  const a = Math.abs(n);
  const t = a >= 1e9 ? `${(a / 1e9).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Md` : a >= 1e6 ? `${(a / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M` : a.toLocaleString("fr-FR");
  return (n < 0 ? "−" : "") + t.replace(/\u202f| /g, "\u00a0");
};

export function Aujourdhui() {
  const { d, moi, enLigne, lectureSeule, deciderDepense, deciderAvancement } = useStore();
  const toast = useToast();
  const kpi = useKpi();
  const [scan, setScan] = useState(false);
  const [confirmer, setConfirmer] = useState<Depense | null>(null);
  const [rejet, setRejet] = useState<{ type: "depense" | "avancement"; id: string; titre: string } | null>(null);
  const [motif, setMotif] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [detailOuvert, setDetailOuvert] = useState<Chiffre | null>(null);
  if (!d || !moi) return null;
  const r = moi.role;
  const v = voc(d.entreprise.secteur);
  const agri = d.entreprise.secteur === "AGRI";
  const projets = projetsVisibles(moi, d.projets);
  const vis = new Set(projets.map((p) => p.id));
  const actifs = projets.filter((p) => p.statut === "actif");
  const k = actifs.map((p) => indicateurs(d, p));
  const somme = (f: (x: (typeof k)[number]) => number) => k.reduce((s, x) => s + f(x), 0);
  const nomP = (id: string) => d.projets.find((p) => p.id === id)?.nom ?? "";
  const nomU = (pid: string, uid: string) => d.projets.find((p) => p.id === pid)?.unites.find((u) => u.id === uid)?.nom ?? "";
  const nomUser = (id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "";
  const articles = d.agri?.articles ?? [];
  const etatStock = articles.map((x) => ({ x, s: stockArticle(d, x.id) ?? 0 }));
  const ruptures = etatStock.filter((e) => e.s <= 0);
  const bas = etatStock.filter((e) => e.s > 0 && e.s <= e.x.seuilAlerte);
  const al = peut.voirTableauDG(r) ? alertes(d).filter((a) => vis.has(a.projetId)) : [];

  // Ce qui attend une validation de ma part (jamais mes propres saisies)
  const depAttente = peut.valider(r) && !lectureSeule ? d.depenses.filter((x) => x.statut === "en_attente" && x.auteurId !== moi.id && vis.has(x.projetId) && !(r !== "dg" && x.validations.some((y) => y.par === moi.id))) : [];
  const avAttente = peut.valider(r) && !lectureSeule ? d.avancements.filter((x) => x.statut === "en_attente" && x.auteurId !== moi.id && vis.has(x.projetId)) : [];
  const mesRejets = d.depenses.filter((x) => x.auteurId === moi.id && x.statut === "rejetee").slice(0, 3);
  const mesAttentes = d.depenses.filter((x) => x.auteurId === moi.id && x.statut === "en_attente").length + d.avancements.filter((x) => x.auteurId === moi.id && x.statut === "en_attente").length;
  const aPayer = d.depenses.filter((x) => x.statut === "validee" && (x.regle ?? x.montant) < x.montant);

  // Prospection : mes prospects et les actions du jour (commercial)
  const mesProspects = peut.prospection(r) ? prospectsVisibles(d, moi.id, r).filter((p) => r !== "commercial" || p.commercialId === moi.id) : [];
  const mesActifs = mesProspects.filter((p) => !converti(p) && !p.perdu);
  const aRelancer = r === "commercial" ? mesActifs.map((p) => ({ p, s: suivi(p) })).filter((x) => x.s.etat === "retard" || x.s.etat === "aujourdhui" || x.s.etat === "sans_action").sort((a, b) => (b.s.retard ?? -1) - (a.s.retard ?? -1)) : [];

  // Trois chiffres, choisis selon le rôle
  const chiffres: Chiffre[] = [];
  if (peut.voirMarge(r)) {
    const marge = somme((x) => x.margeTerminaison);
    chiffres.push({ label: "Marge à terminaison", liste: () => ({ colonnes: [v.Projet, "Chiffre d'affaires", "Coût à terminaison", "Marge à terminaison"], lignes: actifs.map((p, i) => [p.nom, fcfa(k[i].chiffreAffaires), fcfa(k[i].coutTerminaison), <b className={k[i].margeTerminaison < 0 ? "text-destructive" : "text-success"}>{fcfa(k[i].margeTerminaison)}</b>]) }), valeur: court(marge), detail: `${actifs.length} ${v.projets.toLowerCase()} en cours`, href: kpi("marge"), ton: marge < 0 ? "alerte" : "bon" });
    chiffres.push({ label: "Dépensé (validé)", liste: () => ({ colonnes: [v.Projet, "Budget", "Dépensé (validé)", "En attente", "Reste"], lignes: actifs.map((p, i) => [p.nom, fcfa(k[i].budget), fcfa(k[i].reel), fcfa(k[i].engage), <span className={k[i].budget - k[i].reel < 0 ? "text-destructive font-semibold" : ""}>{fcfa(k[i].budget - k[i].reel)}</span>]) }), valeur: court(somme((x) => x.reel)), detail: `sur ${court(somme((x) => x.budget))} de budget`, href: kpi("cout") });
    chiffres.push(peut.voirVentes(r) ? { label: "Créances clients", liste: () => ({ colonnes: ["Facture ou vente", v.Projet, "Client", "Échéance", "Reste dû"], vide: "Tout est encaissé.", lignes: d.recettes.filter((x) => vis.has(x.projetId) && x.montant > x.encaisse).sort((a, b) => (b.montant - b.encaisse) - (a.montant - a.encaisse)).map((x) => [x.libelle, nomP(x.projetId), d.projets.find((p) => p.id === x.projetId)?.client || "—", x.echeance ? <span className={x.echeance < new Date().toISOString().slice(0, 10) ? "text-destructive font-semibold" : ""}>{dateFr(x.echeance)}</span> : "—", fcfa(x.montant - x.encaisse)]) }), valeur: court(somme((x) => x.creances)), detail: "facturé non encaissé", href: kpi("creances") } : { label: "Alertes rouges", liste: () => ({ colonnes: ["Alerte", v.Projet, "Détail", "Décision attendue"], vide: "Aucune alerte rouge.", lignes: al.filter((a) => a.gravite === "rouge").map((a) => [a.titre, a.projetId ? nomP(a.projetId) : "Exploitation", a.detail, a.decision]) }), valeur: String(al.filter((a) => a.gravite === "rouge").length), href: "#/app/alertes", ton: "alerte" });
  } else if (r === "commercial") {
    chiffres.push({ label: "Mes prospects actifs", liste: () => ({ colonnes: ["Prospect", "Interlocuteur", "Téléphone", "Lieu", "Étape", "Suivi"], vide: "Aucun prospect actif.", lignes: mesActifs.map((p: (typeof mesProspects)[number]) => [p.nom, p.interlocuteur ?? "—", p.telephone ? <Tel n={p.telephone} /> : "—", `${p.ville}${p.quartier ? " · " + p.quartier : ""}`, ETAPES[etapeDe(p)], <span className={`tag ${ETATS_SUIVI[suivi(p).etat].classe}`}>{suivi(p).texte}</span>]) }), valeur: String(mesActifs.length), detail: `${mesProspects.length} identifiés au total`, href: "#/app/prospection/pipeline" });
    chiffres.push({ label: "À faire aujourd'hui", liste: () => ({ texte: "Prospects à appeler ou relancer aujourd'hui, les plus en retard d'abord.", colonnes: ["Prospect", "Interlocuteur", "Téléphone", "Lieu", "Étape", "Suivi"], vide: "Rien à faire aujourd'hui.", lignes: aRelancer.map((x) => ((p: (typeof mesProspects)[number]) => [p.nom, p.interlocuteur ?? "—", p.telephone ? <Tel n={p.telephone} /> : "—", `${p.ville}${p.quartier ? " · " + p.quartier : ""}`, ETAPES[etapeDe(p)], <span className={`tag ${ETATS_SUIVI[suivi(p).etat].classe}`}>{suivi(p).texte}</span>])(x.p)) }), valeur: String(aRelancer.length), detail: "actions du jour ou en retard", href: "#/app/prospection/pipeline", ton: aRelancer.length ? "alerte" : "bon" });
    chiffres.push({ label: "Converti", liste: () => ({ colonnes: ["Client", "Interlocuteur", "Téléphone", "Converti le", "Montant"], vide: "Aucun client gagné pour l'instant.", lignes: mesProspects.filter((p) => converti(p)).map((p) => [p.nom, p.interlocuteur ?? "—", p.telephone ? <Tel n={p.telephone} /> : "—", dateFr(converti(p)!.date), fcfa(converti(p)!.montant ?? 0)]) }), valeur: court(mesProspects.reduce((t, p) => t + (converti(p)?.montant ?? 0), 0)), detail: `${mesProspects.filter((p) => converti(p)).length} client${mesProspects.filter((p) => converti(p)).length > 1 ? "s" : ""} gagné${mesProspects.filter((p) => converti(p)).length > 1 ? "s" : ""}`, href: "#/app/prospection", ton: "bon" });
  } else if (r === "comptable") {
    chiffres.push({ label: "À payer", liste: () => ({ colonnes: ["Dépense", v.Projet, "Fournisseur", "Date", "Reste à payer"], vide: "Tout est payé.", lignes: aPayer.map((x) => [x.libelle, nomP(x.projetId), x.fournisseur || "—", dateFr(x.date), fcfa(x.montant - (x.regle ?? x.montant))]) }), valeur: court(aPayer.reduce((s, x) => s + x.montant - (x.regle ?? x.montant), 0)), detail: `${aPayer.length} dépense${aPayer.length > 1 ? "s" : ""} validée${aPayer.length > 1 ? "s" : ""}`, href: "#/app/f/depenses/registre", ton: aPayer.length ? "alerte" : "bon" });
    chiffres.push({ label: "Créances clients", liste: () => ({ colonnes: ["Facture ou vente", v.Projet, "Client", "Échéance", "Reste dû"], vide: "Tout est encaissé.", lignes: d.recettes.filter((x) => vis.has(x.projetId) && x.montant > x.encaisse).sort((a, b) => (b.montant - b.encaisse) - (a.montant - a.encaisse)).map((x) => [x.libelle, nomP(x.projetId), d.projets.find((p) => p.id === x.projetId)?.client || "—", x.echeance ? <span className={x.echeance < new Date().toISOString().slice(0, 10) ? "text-destructive font-semibold" : ""}>{dateFr(x.echeance)}</span> : "—", fcfa(x.montant - x.encaisse)]) }), valeur: court(somme((x) => x.creances)), detail: "facturé non encaissé", href: kpi("creances") });
    chiffres.push({ label: "Encaissé", liste: () => ({ colonnes: [v.Projet, "Facturé", "Encaissé", "Reste dû"], lignes: actifs.map((p, i) => [p.nom, fcfa(k[i].facture), fcfa(k[i].encaisse), fcfa(k[i].creances)]) }), valeur: court(somme((x) => x.encaisse)), detail: `${v.projets.toLowerCase()} en cours` });
  } else if (r === "magasinier") {
    chiffres.push({ label: "En rupture", liste: () => ({ colonnes: ["Article", "Code", "En stock", "Seuil d'alerte", "Fournisseur habituel"], vide: "Aucune rupture.", lignes: ruptures.map((e: (typeof etatStock)[number]) => [e.x.nom, e.x.code ?? "—", <b className={e.s <= 0 ? "text-destructive" : e.s <= e.x.seuilAlerte ? "text-[oklch(0.5_0.12_65)]" : ""}>{`${e.s.toLocaleString("fr-FR")} ${e.x.unite}`}</b>, `${e.x.seuilAlerte.toLocaleString("fr-FR")} ${e.x.unite}`, e.x.fournisseur ?? "—"]) }), valeur: String(ruptures.length), detail: "articles", href: "#/app/magasin", ton: ruptures.length ? "alerte" : "bon" });
    chiffres.push({ label: "Stock bas", liste: () => ({ colonnes: ["Article", "Code", "En stock", "Seuil d'alerte", "Fournisseur habituel"], vide: "Aucun article sous le seuil.", lignes: bas.map((e: (typeof etatStock)[number]) => [e.x.nom, e.x.code ?? "—", <b className={e.s <= 0 ? "text-destructive" : e.s <= e.x.seuilAlerte ? "text-[oklch(0.5_0.12_65)]" : ""}>{`${e.s.toLocaleString("fr-FR")} ${e.x.unite}`}</b>, `${e.x.seuilAlerte.toLocaleString("fr-FR")} ${e.x.unite}`, e.x.fournisseur ?? "—"]) }), valeur: String(bas.length), detail: "sous le seuil d'alerte", href: "#/app/magasin", ton: bas.length ? "alerte" : "bon" });
    chiffres.push({ label: "Articles suivis", liste: () => ({ colonnes: ["Article", "Code", "En stock", "Seuil d'alerte", "Fournisseur habituel"], vide: "Aucun article suivi.", lignes: etatStock.map((e: (typeof etatStock)[number]) => [e.x.nom, e.x.code ?? "—", <b className={e.s <= 0 ? "text-destructive" : e.s <= e.x.seuilAlerte ? "text-[oklch(0.5_0.12_65)]" : ""}>{`${e.s.toLocaleString("fr-FR")} ${e.x.unite}`}</b>, `${e.x.seuilAlerte.toLocaleString("fr-FR")} ${e.x.unite}`, e.x.fournisseur ?? "—"]) }), valeur: String(articles.length), href: "#/app/magasin" });
  } else {
    const moy = k.length ? somme((x) => x.avancement) / k.length : 0;
    chiffres.push({ liste: () => ({ colonnes: [v.Projet, "Lieu", "Avancement", "Fin prévue", "Responsable"], vide: "Aucun projet en cours.", lignes: actifs.map((p, i) => [p.nom, p.lieu, `${Math.round(k[i].avancement)} %`, dateFr(p.finPrevue), nomUser(p.responsableId) || "—"]) }), label: roleLimite(r) ? `Mes ${v.projets.toLowerCase()}` : v.projets, valeur: String(actifs.length), detail: `avancement moyen ${Math.round(moy)} %`, href: "#/app/projets" });
    chiffres.push({ label: "En attente de validation", liste: () => ({ colonnes: ["Saisie", "Type", v.Projet, "Date", "Montant ou avancement", "Saisie par"], vide: "Rien en attente.", lignes: [...(peut.valider(r) ? depAttente : d.depenses.filter((x) => x.auteurId === moi.id && x.statut === "en_attente")).map((x) => [x.libelle, "Dépense", nomP(x.projetId), dateFr(x.date), fcfa(x.montant), nomUser(x.auteurId)]), ...(peut.valider(r) ? avAttente : d.avancements.filter((x) => x.auteurId === moi.id && x.statut === "en_attente")).map((x) => [`${nomU(x.projetId, x.uniteId)}${x.stade ? " · " + x.stade : ""}`, "Avancement", nomP(x.projetId), dateFr(x.date), `${x.pourcentage} %`, nomUser(x.auteurId)])] }), valeur: String(peut.valider(r) ? depAttente.length + avAttente.length : mesAttentes), detail: peut.valider(r) ? "saisies à valider" : "mes saisies", ton: "neutre" });
    chiffres.push({ label: "À corriger", liste: () => ({ texte: "Saisies rejetées : corrigez-les et ressaisissez-les.", colonnes: ["Dépense", v.Projet, "Date", "Montant", "Motif du rejet"], vide: "Rien à corriger.", lignes: mesRejets.map((x) => [x.libelle, nomP(x.projetId), dateFr(x.date), fcfa(x.montant), x.motifRejet ?? "—"]) }), valeur: String(mesRejets.length), detail: "saisies rejetées", ton: mesRejets.length ? "alerte" : "bon" });
  }

  // Actions rapides du terrain, selon le rôle
  const actions: Action[] = [];
  if (!lectureSeule) {
    if (peut.saisir(r)) actions.push({ label: "Une dépense", texte: "Photo du reçu, montant", icone: Wallet, faire: () => ouvrirSaisie("depense"), ton: "principal" }, { label: agri ? "Le stade" : "L'avancement", texte: agri ? "Stade, récolte, photo" : "% réalisé, photo", icone: Ruler, faire: () => ouvrirSaisie("avancement") });
    if (peut.magasin(r)) actions.push({ label: "Scanner", texte: "Code-barres d'un article", icone: ScanLine, faire: () => setScan(true), ton: r === "magasinier" ? "principal" : undefined }, { label: "Magasin", texte: "Entrées, sorties, stock", icone: Package, faire: () => aller("/app/magasin") });
    if (peut.demanderAchat(r)) actions.push({ label: "Demande d'achat", texte: agri ? "Intrants, matériel" : "Matériaux, matériel", icone: ShoppingCart, faire: () => aller("/app/achats") });
    if (agri && peut.pointer(r)) actions.push({ label: "Pointer", texte: "Présence des journaliers", icone: Users, faire: () => aller("/app/main-oeuvre") });
    if (agri && peut.declarerAccident(r)) actions.push({ label: "Accident", texte: "Déclarer une blessure", icone: Siren, faire: () => { sessionStorage.setItem("ppm-accident", "1"); aller("/app/main-oeuvre"); } });
    if (agri && peut.ecrireCahier(r)) actions.push({ label: "Cahier de culture", texte: "Pluie, maladie, traitement", icone: NotebookPen, faire: () => aller("/app/cahier") });
    if (r === "commercial" && peut.saisirProspection(r)) actions.push({ label: "Nouveau prospect", texte: "Identifier un client potentiel", icone: UserPlus, faire: nouveauProspect, ton: "principal" }, { label: "Mon pipeline", texte: "Contacts, relances, conversions", icone: Target, faire: () => aller("/app/prospection/pipeline") }, { label: "Carte", texte: "Mes prospects autour de moi", icone: MapIcon, faire: () => aller("/app/prospection/carte") });
    if (peut.rapportJour(r)) actions.push({ label: "Rapport du jour", texte: "WhatsApp ou e-mail", icone: Send, faire: () => aller("/app/rapport-jour") });
  }
  if (peut.voirTableauDG(r)) actions.push({ label: "Tableau complet", texte: "Graphiques et détails", icone: LayoutDashboard, faire: () => aller("/app/tableau") });
  if (r === "comptable") actions.push({ label: "Dépenses", texte: "Registre et paiements", icone: Wallet, faire: () => aller("/app/f/depenses/registre") });
  // la direction voit d'abord ses outils de pilotage, le terrain ses saisies
  if (peut.voirTableauDG(r)) {
    const ordre = ["Tableau complet", "Rapport du jour"];
    const rang = (a: Action) => { const i = ordre.indexOf(a.label); return i < 0 ? 99 : i; };
    actions.sort((x, y) => rang(x) - rang(y));
  }

  const valider = (dep: Depense, force = false) => {
    if (!force && (dep.montant >= d.entreprise.seuilDoubleValidation || depassePoste(d, dep))) { setConfirmer(dep); return; }
    const m = deciderDepense(dep.id, true);
    toast(m || "Dépense validée.");
    setConfirmer(null);
  };
  const validerAv = (a: Avancement) => { deciderAvancement(a.id, true); toast("Avancement validé."); };
  const rejeter = () => {
    if (!rejet || motif.trim().length < 3) return;
    if (rejet.type === "depense") toast(deciderDepense(rejet.id, false, motif.trim()) || "Dépense rejetée.");
    else { deciderAvancement(rejet.id, false, motif.trim()); toast("Avancement rejeté."); }
    setRejet(null); setMotif("");
  };
  const aFaire = depAttente.length + avAttente.length;
  const prenom = moi.nom.replace(/^(Dr|M\.|Mme|Mlle)\s+/i, "").split(" ")[0];
  const heure = new Date().getHours();

  return (
    <div className="ajd page-enter">
      <header>
        <p className="eyebrow">{new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</p>
        <div className="ajd-tete-moi"><Avatar nom={moi.nom} photo={moi.photo} className="ajd-avatar" /><h1 className="ajd-titre">{heure < 18 ? "Bonjour" : "Bonsoir"} {prenom}</h1></div>
        {!enLigne && <p className="ajd-horsligne"><WifiOff size={16} />Hors connexion : vos saisies restent enregistrées sur ce téléphone.</p>}
      </header>

      <section className="ajd-chiffres" aria-label="L'essentiel">
        {chiffres.map((c) => {
          const corps = <><span className="ajd-chiffre-label">{c.label}</span><span className={`ajd-chiffre-valeur ${c.ton === "alerte" ? "alerte" : c.ton === "bon" ? "bon" : ""}`}>{c.valeur}</span>{c.detail && <span className="ajd-chiffre-detail">{c.detail}</span>}</>;
          if (c.liste) return <button key={c.label} type="button" className="ajd-chiffre" onClick={() => setDetailOuvert(c)} aria-haspopup="dialog">{corps}<ChevronRight size={16} className="ajd-chevron" /></button>;
          return c.href ? <a key={c.label} href={c.href} className="ajd-chiffre">{corps}<ChevronRight size={16} className="ajd-chevron" /></a> : <div key={c.label} className="ajd-chiffre">{corps}</div>;
        })}
      </section>
      {detailOuvert?.liste && <DetailMetric label={detailOuvert.label} valeur={detailOuvert.valeur} sous={detailOuvert.detail} icone={LayoutDashboard} href={detailOuvert.href} lienTexte="Ouvrir la page" detail={detailOuvert.liste()} fermer={() => setDetailOuvert(null)} />}
      {peut.voirMarge(r) && <p className="ajd-note">Montants en {d.entreprise.devise} · M = million, Md = milliard</p>}

      {actions.length > 0 && (
        <section aria-labelledby="ajd-actions">
          <h2 id="ajd-actions" className="ajd-h2">Actions rapides</h2>
          <div className="ajd-actions">
            {actions.slice(0, 6).map((a) => <button key={a.label} type="button" className={`ajd-action ${a.ton === "principal" ? "principal" : ""}`} onClick={a.faire}><a.icone size={24} /><span className="ajd-action-label">{a.label}</span><span className="ajd-action-texte">{a.texte}</span></button>)}
          </div>
        </section>
      )}

      <section aria-labelledby="ajd-afaire">
        <h2 id="ajd-afaire" className="ajd-h2">Ce qui vous attend{aFaire > 0 && <span className="ajd-pastille">{aFaire}</span>}</h2>
        <div className="grid gap-3">
          {depAttente.slice(0, 5).map((x) => {
            const dg = exigeDG(d, x);
            return (
              <Carte key={x.id} haut={<><span>{nomP(x.projetId)} · {nomU(x.projetId, x.uniteId)}</span><span>{dateFr(x.date)}</span></>} titre={x.libelle} montant={fcfa(x.montant)}
                bas={<>Saisie par {nomUser(x.auteurId)}{x.fournisseur ? ` · ${x.fournisseur}` : ""}{dg && <span className="ajd-tag">{r === "dg" ? "Votre validation est requise" : "Le DG validera ensuite"}</span>}</>}
                photo={x.photo ? () => setPhoto(x.photo!) : undefined}
                actions={<><button className="ajd-oui" onClick={() => valider(x)}><Check size={20} />Valider</button><button className="ajd-non" onClick={() => { setRejet({ type: "depense", id: x.id, titre: x.libelle }); setMotif(""); }}><X size={20} />Rejeter</button></>} />
            );
          })}
          {avAttente.slice(0, Math.max(0, 5 - depAttente.length)).map((x) => (
            <Carte key={x.id} haut={<><span>{nomP(x.projetId)} · {nomU(x.projetId, x.uniteId)}</span><span>{dateFr(x.date)}</span></>} titre={x.stade ? `${x.stade} · ${x.pourcentage} %` : `Avancement à ${x.pourcentage} %`}
              montant={x.recolteKg ? `${x.recolteKg.toLocaleString("fr-FR")} kg récoltés` : undefined} bas={<>Déclaré par {nomUser(x.auteurId)}{x.geo && <span className="inline-flex items-center gap-1"> · <MapPin size={12} />{x.geo}</span>}</>}
              photo={x.photo ? () => setPhoto(x.photo!) : undefined}
              actions={<><button className="ajd-oui" onClick={() => validerAv(x)}><Check size={20} />Valider</button><button className="ajd-non" onClick={() => { setRejet({ type: "avancement", id: x.id, titre: nomU(x.projetId, x.uniteId) }); setMotif(""); }}><X size={20} />Rejeter</button></>} />
          ))}
          {aFaire > 5 && <a href="#/app/validations" className="ajd-lien"><CheckCheck size={18} />Voir les {aFaire} saisies à valider<ChevronRight size={16} /></a>}
          {mesRejets.map((x) => (
            <Carte key={x.id} haut={<><span>{nomP(x.projetId)}</span><span>Rejetée</span></>} titre={x.libelle} montant={fcfa(x.montant)} ton="alerte"
              bas={<>Motif : {x.motifRejet ?? "non précisé"}</>} actions={!lectureSeule && peut.saisir(r) ? <button className="ajd-oui" onClick={() => ouvrirSaisie("depense")}><Camera size={19} />Refaire la saisie</button> : undefined} />
          ))}
          {aRelancer.slice(0, 5).map(({ p, s: sv }) => {
            return (
              <Carte key={p.id} haut={<><span>{ETAPES[etapeDe(p)]} · {p.ville}</span><span>{ETATS_SUIVI[sv.etat].nom}</span></>} titre={p.nom} ton={sv.etat === "retard" ? "alerte" : undefined}
                bas={<>{sv.texte}{p.interlocuteur ? ` · ${p.interlocuteur}` : ""}</>}
                actions={<>{p.telephone && <BoutonAppel tel={p.telephone} nom={p.nom} prospectId={p.id} className="ajd-appel" taille={19} />}<button className="ajd-oui" onClick={() => ouvrirFicheProspect(p.id)}><Target size={19} />Ouvrir la fiche</button></>} />
            );
          })}
          {r === "comptable" && aPayer.slice(0, 3).map((x) => (
            <Carte key={x.id} haut={<><span>{nomP(x.projetId)}</span><span>{dateFr(x.date)}</span></>} titre={x.libelle} montant={fcfa(x.montant - (x.regle ?? x.montant))} bas={<>À payer{x.fournisseur ? ` à ${x.fournisseur}` : ""}</>}
              actions={<button className="ajd-oui" onClick={() => aller("/app/f/depenses/registre")}><Wallet size={19} />Ouvrir le registre</button>} />
          ))}
          {peut.magasin(r) && (r === "magasinier" || r === "chef_exploitation") && [...ruptures, ...bas].slice(0, 3).map(({ x, s }) => (
            <Carte key={x.id} haut={<><span>Magasin</span><span>{s <= 0 ? "Rupture" : "Stock bas"}</span></>} titre={x.nom} montant={`${s.toLocaleString("fr-FR")} ${x.unite}`} ton="alerte" bas={<>Seuil d'alerte : {x.seuilAlerte.toLocaleString("fr-FR")} {x.unite}</>}
              actions={peut.mouvementStock(r) && !lectureSeule ? <button className="ajd-oui" onClick={() => ouvrirMouvement(x.id, "entree")}><Package size={19} />Enregistrer une entrée</button> : undefined} />
          ))}
          {al.filter((a) => a.gravite === "rouge").slice(0, 3).map((a) => (
            <Carte key={a.id} haut={<><span>{nomP(a.projetId)}</span><span className="inline-flex items-center gap-1"><TriangleAlert size={13} />Alerte</span></>} titre={a.titre} ton="alerte" bas={<>{a.decision}</>}
              actions={<button className="ajd-oui" onClick={() => aller("/app/alertes")}>Voir l'alerte</button>} />
          ))}
          {aFaire === 0 && !aRelancer.length && !mesRejets.length && !(r === "comptable" && aPayer.length) && !(r === "magasinier" && (ruptures.length || bas.length)) && !al.some((a) => a.gravite === "rouge") && (
            <p className="ajd-vide"><PartyPopper size={22} />Rien ne vous attend pour l'instant.{mesAttentes ? ` ${mesAttentes} de vos saisies sont en cours de validation.` : ""}</p>
          )}
        </div>
      </section>

      {peut.voirJournal(r) && (() => {
        // ce que l'équipe a fait depuis hier (hors connexions), le plus récent d'abord
        const hier = new Date(Date.now() - 2 * 86400000).toISOString();
        const recents = d.journal.filter((j) => j.par !== moi.id && j.le >= hier && !j.action.startsWith("Connexion")).slice(0, 5);
        return (
          <section aria-labelledby="ajd-equipe">
            <h2 id="ajd-equipe" className="ajd-h2"><History size={17} />Activité de l'équipe</h2>
            {recents.length === 0 ? <p className="ajd-vide">Aucune opération de l'équipe depuis hier.</p> : (
              <ol className="ajd-activite">
                {recents.map((j) => (
                  <li key={j.id}>
                    <span className="ajd-activite-heure tabular">{new Date(j.le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
                    <span className="min-w-0"><b>{nomUser(j.par) || "Système"}</b> · {j.action}{j.objet ? ` · ${j.objet}` : ""}{(j.avant || j.apres) && <span className="block text-xs text-muted-foreground">{j.avant ? `${j.avant} → ` : ""}{j.apres}</span>}</span>
                  </li>
                ))}
              </ol>
            )}
            <a href="#/app/journal" className="ajd-lien mt-3"><History size={18} />Tout l'historique des modifications<ChevronRight size={16} /></a>
          </section>
        );
      })()}

      <Scanner ouvert={scan} fermer={() => setScan(false)} />
      <Dialog ouvert={!!confirmer} fermer={() => setConfirmer(null)} icone={CheckCheck} titre="Confirmer la validation" sousTitre={confirmer ? confirmer.libelle : ""}
        pied={<><button className="btn btn-outline" onClick={() => setConfirmer(null)}>Annuler</button><button className="btn btn-primary" onClick={() => confirmer && valider(confirmer, true)}><Check />Valider {confirmer ? fcfa(confirmer.montant) : ""}</button></>}>
        {confirmer && <div className="space-y-3 text-sm leading-6">
          <p className="text-2xl font-bold tabular">{fcfa(confirmer.montant)}</p>
          <p>{nomP(confirmer.projetId)} · {nomU(confirmer.projetId, confirmer.uniteId)} · saisie par {nomUser(confirmer.auteurId)}</p>
          {depassePoste(d, confirmer) && <p className="rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-2 font-semibold text-destructive">Cette dépense fait dépasser le budget de son poste.</p>}
          {confirmer.montant >= d.entreprise.seuilDoubleValidation && <p className="text-muted-foreground">Montant au-delà du seuil de {fcfa(d.entreprise.seuilDoubleValidation)} : {r === "dg" ? "votre validation est définitive." : "le DG devra aussi la valider."}</p>}
        </div>}
      </Dialog>
      <Dialog ouvert={!!rejet} fermer={() => setRejet(null)} icone={X} titre="Rejeter la saisie" sousTitre={rejet?.titre}
        pied={<><button className="btn btn-outline" onClick={() => setRejet(null)}>Annuler</button><button className="btn btn-primary" disabled={motif.trim().length < 3} onClick={rejeter}>Rejeter</button></>}>
        <Field label="Motif (envoyé à l'auteur)"><textarea className="input min-h-24 text-base" value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : reçu illisible, montant différent de la facture" /></Field>
      </Dialog>
      <Dialog ouvert={!!photo} fermer={() => setPhoto(null)} icone={Camera} titre="Justificatif" large>
        {photo && <img src={photo} alt="Justificatif de la saisie" className="mx-auto max-h-[70vh] rounded-lg" />}
      </Dialog>
    </div>
  );
}

function Carte({ haut, titre, montant, bas, actions, photo, ton }: { haut: ReactNode; titre: string; montant?: string; bas?: ReactNode; actions?: ReactNode; photo?: () => void; ton?: "alerte" }) {
  return (
    <article className={`ajd-carte ${ton === "alerte" ? "alerte" : ""}`}>
      <div className="ajd-carte-haut">{haut}</div>
      <div className="flex items-start justify-between gap-3">
        <p className="ajd-carte-titre">{titre}</p>
        {photo && <button className="ajd-photo" onClick={photo} aria-label="Voir le justificatif"><Camera size={18} /></button>}
      </div>
      {montant && <p className="ajd-carte-montant">{montant}</p>}
      {bas && <p className="ajd-carte-bas">{bas}</p>}
      {actions && <div className="ajd-carte-actions">{actions}</div>}
    </article>
  );
}
