// Dépenses et achats : le cycle d'achat en 7 étapes, l'historique complet des dépenses,
// les fournisseurs et les tableaux de bord par rôle. Chaque action est tracée au journal d'audit.
import { useMemo, useState, type ReactNode } from "react";
import {
  ShoppingCart, Plus, Check, X, FileText, Truck, Receipt, Wallet, Lock, Search, AlertTriangle, Package, Star, MessageCircle, Mail, Printer, Camera,
  ClipboardCheck, Ban, FileSpreadsheet, FileDown, TrendingUp, Clock, ShieldAlert, ChevronLeft, ChevronRight, Store, Eye, CalendarDays, Trophy,
} from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut, projetsVisibles, nomRole } from "@/lib/perm";
import { voc } from "@/lib/vocab";
import { POSTES } from "@/lib/seed";
import { aujourdhui, avancementUnite, dateFr, dateHeureFr, fcfa, devise, regles } from "@/lib/calc";
import {
  MODES, TYPES_FRS, NATURES, actif, cleProduit, cloture, controleDemande, ecartPrix, engage, etapeNum, etatPaiement, jours, libelleEtape, lundi, ajouterJ,
  montantCommande, nomFournisseur, numeroDepense, paye, perfFournisseur, prixMoyen, prochainNumero, prochainNumeroDepense, rapprochement, recu, regleDe, resteAPayer, sansPreuve,
  statutDepense, stockArticle, ttc, alertesAchats,
} from "@/lib/achats";
import { compresserPhoto } from "@/lib/photo";
import { telecharger } from "@/lib/telecharger";
import { BoutonAppel, Dialog, Field, Metric, Panel, Tel, Vide, useToast } from "@/components/ui";
import { Photo } from "@/components/listes";
import type { Achat, Depense, Donnees, Fournisseur, Paiement, Poste, TypeFournisseur, Utilisateur } from "@/lib/types";
import * as XLSX from "xlsx";

const nb = (n: number) => Math.round(n).toLocaleString("fr-FR");
const qu = (q: number, u: string) => `${q.toLocaleString("fr-FR")} ${q > 1 && !/(s|x|³|²)$/.test(u) ? u + "s" : u}`;
const num = (s: string) => Number(String(s).replace(/\s/g, "").replace(",", ".")) || 0;
const wa = (tel: string, t: string) => `https://wa.me/${tel.replace(/\D/g, "")}?text=${encodeURIComponent(t)}`;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const moisDe = (iso: string) => `${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export function Entete({ sur, titre, texte, action }: { sur: string; titre: string; texte: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="eyebrow">{sur}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">{titre}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{texte}</p></div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
export function Onglets<T extends string>({ liste, val, set }: { liste: [T, string][]; val: T; set: (v: T) => void }) {
  return <div className="tabs">{liste.map(([k, l]) => <button key={k} className={`tab ${val === k ? "is-active" : ""}`} onClick={() => set(k)}>{l}</button>)}</div>;
}
function Etoiles({ n, set, taille = 15 }: { n: number | null; set?: (v: number) => void; taille?: number }) {
  return <span className="inline-flex items-center gap-0.5" aria-label={n ? `${n.toFixed(1)} sur 5` : "Pas de note"}>{[1, 2, 3, 4, 5].map((i) => {
    const plein = (n ?? 0) >= i - 0.25;
    const s = <Star size={taille} className={plein ? "fill-[var(--accent)] text-[var(--accent)]" : "text-muted-foreground/40"} />;
    return set ? <button key={i} type="button" onClick={() => set(i)} aria-label={`${i} étoile${i > 1 ? "s" : ""}`} className="p-0.5">{s}</button> : <span key={i}>{s}</span>;
  })}</span>;
}
/** Barres horizontales : un libellé, une valeur, une part */
export function Barres({ lignes, total }: { lignes: { label: string; valeur: number; sous?: string }[]; total?: number }) {
  const max = Math.max(1, ...lignes.map((l) => l.valeur));
  const t = total ?? lignes.reduce((s, l) => s + l.valeur, 0);
  if (!lignes.length) return <p className="py-4 text-sm text-muted-foreground">Aucune donnée.</p>;
  return (
    <div className="space-y-3">{lignes.map((l) => (
      <div key={l.label} title={`${l.label} : ${fcfa(l.valeur)}`}>
        <div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 font-medium leading-snug">{l.label}{l.sous && <span className="ml-1 text-xs font-normal text-muted-foreground">{l.sous}</span>}</span><span className="shrink-0 tabular font-semibold">{fcfa(l.valeur)} <span className="text-xs font-normal text-muted-foreground">{t ? Math.round((l.valeur / t) * 100) : 0} %</span></span></div>
        <div className="barre-h mt-1.5"><span style={{ width: `${(l.valeur / max) * 100}%` }} /></div>
      </div>
    ))}</div>
  );
}
/** Colonnes verticales : évolution semaine par semaine */
export function Colonnes({ points }: { points: { label: string; valeur: number; titre: string }[] }) {
  const max = Math.max(1, ...points.map((p) => p.valeur));
  return (
    <div className="colonnes">{points.map((p, i) => (
      <div key={i} className="colonne" title={p.titre}>
        <div className="colonne-piste"><span style={{ height: `${Math.max(2, (p.valeur / max) * 100)}%` }}><b>{p.valeur >= 1e6 ? (p.valeur / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " M" : p.valeur ? Math.round(p.valeur / 1000) + " k" : ""}</b></span></div>
        <p>{p.label}</p>
      </div>
    ))}</div>
  );
}
/** Courbe simple (prix d'un produit mois par mois) */
export function Courbe({ points, unite }: { points: { label: string; valeur: number | null }[]; unite: string }) {
  const vals = points.map((p) => p.valeur).filter((v): v is number => v !== null);
  if (vals.length < 1) return <p className="py-4 text-sm text-muted-foreground">Pas encore d'achat de ce produit sur la période.</p>;
  const min = Math.min(...vals) * 0.9, max = Math.max(...vals) * 1.05;
  const W = 600, H = 200, x = (i: number) => 30 + (i * (W - 60)) / Math.max(1, points.length - 1), y = (v: number) => H - 30 - ((v - min) / Math.max(1, max - min)) * (H - 60);
  const pts = points.map((p, i) => (p.valeur === null ? null : [x(i), y(p.valeur), p] as const)).filter(Boolean) as [number, number, typeof points[0]][];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="courbe" role="img" aria-label="Évolution du prix">
      <line x1="20" x2={W - 20} y1={H - 30} y2={H - 30} className="courbe-axe" />
      <polyline points={pts.map(([a, b]) => `${a},${b}`).join(" ")} className="courbe-trait" />
      {pts.map(([a, b, p]) => <g key={p.label}><circle cx={a} cy={b} r="5" className="courbe-point"><title>{`${p.label} : ${nb(p.valeur!)} par ${unite}`}</title></circle><text x={a} y={b - 12} textAnchor="middle" className="courbe-val">{nb(p.valeur!)}</text></g>)}
      {points.map((p, i) => <text key={p.label} x={x(i)} y={H - 10} textAnchor="middle" className="courbe-lbl">{p.label}</text>)}
    </svg>
  );
}

// ═══════════════════════ Accès commun ═══════════════════════
function useAchats() {
  const s = useStore();
  const { d, moi } = s;
  const projets = d && moi ? projetsVisibles(moi, d.projets) : [];
  const vis = new Set(projets.map((p) => p.id));
  const achats = (d?.achats ?? []).filter((a) => vis.has(a.projetId));
  const nomUser = (id?: string) => d?.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const nomProjet = (id: string) => d?.projets.find((p) => p.id === id)?.nom ?? "—";
  const nomLot = (pid: string, uid2: string) => d?.projets.find((p) => p.id === pid)?.unites.find((u) => u.id === uid2)?.nom ?? "—";
  return { ...s, projets, vis, achats, nomUser, nomProjet, nomLot, fournisseurs: d?.fournisseurs ?? [] };
}

// ═══════════════════════ 1. Cycle des achats ═══════════════════════
type Filtre = "tous" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "rejete";
const NOMS_ETAPES = ["Demande", "Validation", "Bon de commande", "Réception", "Facture", "Paiement", "Clôture"];

export function Achats() {
  const g = useAchats();
  const { d, moi, achats, projets, lectureSeule, nomUser, nomProjet, nomLot } = g;
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [projetId, setProjetId] = useState("");
  const [q, setQ] = useState("");
  const [nouvelle, setNouvelle] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  if (!d || !moi) return null;
  const r = moi.role;
  const v = voc(d.entreprise.secteur);
  // ce qui attend chaque rôle (la séparation des tâches est appliquée dans la fiche)
  const aFaire = (a: Achat) => {
    if (lectureSeule || !actif(a)) return null;
    if (a.etape === "demande" && peut.validerAchat(r) && a.demandeurId !== moi.id && !a.validation?.some((x) => x.par === moi.id)) return "Valider";
    if (a.etape === "valide" && peut.commander(r)) return "Émettre le BC";
    if ((a.etape === "commande" || a.etape === "livre_partiel") && peut.receptionner(r)) return "Réceptionner";
    if (a.receptions.length && !a.facture && peut.facturerFournisseur(r)) return "Saisir la facture";
    if (a.facture && resteAPayer(a) > 0 && peut.payerFournisseur(r)) return "Payer";
    return null;
  };
  const visibles = achats.filter((a) => (!projetId || a.projetId === projetId) && (filtre === "tous" || (filtre === "rejete" ? !actif(a) : actif(a) && String(etapeNum(a)) === filtre)) && (!q || `${a.numero} ${a.bc ?? ""} ${a.designation} ${nomFournisseur(d, a.fournisseurId)} ${nomProjet(a.projetId)}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (Number(!!aFaire(b)) - Number(!!aFaire(a))) || (a.demandeLe < b.demandeLe ? 1 : -1));
  const compte = (n: number) => achats.filter((a) => actif(a) && etapeNum(a) === n).length;
  const mesActions = achats.filter((a) => aFaire(a)).length;
  const engageT = achats.reduce((s, a) => s + engage(a), 0);
  const aPayer = achats.reduce((s, a) => s + resteAPayer(a), 0);
  const ach = ouvert ? d.achats?.find((a) => a.id === ouvert) : undefined;
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Dépenses et achats · cycle d'achat" titre="Demandes d'achat et commandes" texte={`Un achat suit 7 étapes : demande, validation, bon de commande, réception, facture, paiement, clôture. À chaque étape, l'application contrôle le stock, le budget du ${v.unite}, le prix et la cohérence commande = réception = facture.`}
        action={!lectureSeule && peut.demanderAchat(r) && <button className="btn btn-primary" onClick={() => setNouvelle(true)}><Plus />Nouvelle demande d'achat</button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="À traiter par vous" icone={ClipboardCheck} valeur={nb(mesActions)} sous={mesActions ? "Achats qui attendent votre action" : "Rien en attente"}
          detail={() => ({ texte: "Achats qui attendent votre action, avec ce qu'il faut faire.", colonnes: ["N°", "Désignation", v.Projet, "Fournisseur", "Action attendue", "Montant", "Demandé par"], vide: "Rien en attente.", lignes: achats.filter((a) => aFaire(a)).map((a) => [a.bc ?? a.numero, a.designation, nomProjet(a.projetId), nomFournisseur(d, a.fournisseurId), <b className="text-primary">{aFaire(a)}</b>, fcfa(montantCommande(a)), nomUser(a.demandeurId)]) })} />
        <Metric label="Engagé non facturé" icone={Lock} ton="accent" ligne="line-2" valeur={fcfa(engageT)} sous="Validé ou commandé : déjà pris sur le budget"
          detail={() => ({ texte: "Achats validés ou commandés, pas encore facturés : déjà pris sur le budget.", colonnes: ["N°", "Désignation", v.Projet, "Fournisseur", "Étape", "Montant", "Demandé par"], vide: "Aucun engagement.", lignes: achats.filter((a) => engage(a) > 0).sort((a, b) => engage(b) - engage(a)).map((a) => [a.bc ?? a.numero, a.designation, nomProjet(a.projetId), nomFournisseur(d, a.fournisseurId), <span className={`tag ${libelleEtape(a)[1]}`}>{libelleEtape(a)[0]}</span>, fcfa(montantCommande(a)), nomUser(a.demandeurId)]), total: `Total engagé ${fcfa(engageT)}` })} />
        <Metric label="Reste à payer" icone={Wallet} ton="chart-4" ligne="line-3" valeur={fcfa(aPayer)} sous="Factures fournisseurs non soldées"
          detail={() => ({ colonnes: ["N°", "Fournisseur", "Téléphone", "Facture", "Échéance", "Facturé TTC", "Reste à payer"], vide: "Toutes les factures sont soldées.", lignes: achats.filter((a) => resteAPayer(a) > 0).sort((a, b) => ((a.facture?.echeance ?? "") < (b.facture?.echeance ?? "") ? -1 : 1)).map((a) => { const fr = (d.fournisseurs ?? []).find((x) => x.id === a.fournisseurId); return [a.bc ?? a.numero, fr?.nom ?? "—", fr?.telephone ? <Tel n={fr.telephone} /> : "—", a.facture?.numero ?? "—", a.facture?.echeance ? <span className={a.facture.echeance < aujourdhui() ? "text-destructive font-semibold" : ""}>{dateFr(a.facture.echeance)}</span> : "—", a.facture ? fcfa(ttc(a)) : "—", <b>{fcfa(resteAPayer(a))}</b>]; }), total: `Total ${fcfa(aPayer)}` })} />
        <Metric label="En cours" icone={ShoppingCart} ton="success" ligne="line-1" valeur={nb(achats.filter((a) => actif(a) && !cloture(a)).length)} sous={`${nb(achats.filter(cloture).length)} clôturés`}
          detail={() => ({ colonnes: ["N°", "Désignation", v.Projet, "Fournisseur", "Étape", "Montant", "Demandé par"], vide: "Aucun achat en cours.", lignes: achats.filter((a) => actif(a) && !cloture(a)).sort((a, b) => etapeNum(a) - etapeNum(b)).map((a) => [a.bc ?? a.numero, a.designation, nomProjet(a.projetId), nomFournisseur(d, a.fournisseurId), <span className={`tag ${libelleEtape(a)[1]}`}>{libelleEtape(a)[0]}</span>, fcfa(montantCommande(a)), nomUser(a.demandeurId)]) })} />
      </div>
      <div className="etapes-achat no-print">
        <button className={`etape-achat ${filtre === "tous" ? "is-on" : ""}`} onClick={() => setFiltre("tous")}><b>{nb(achats.length)}</b><span>Tous</span></button>
        {NOMS_ETAPES.map((n, i) => <button key={n} className={`etape-achat ${filtre === String(i + 1) ? "is-on" : ""}`} onClick={() => setFiltre(String(i + 1) as Filtre)}><b>{nb(compte(i + 1))}</b><span>{i + 1}. {n}</span></button>)}
        <button className={`etape-achat ${filtre === "rejete" ? "is-on" : ""}`} onClick={() => setFiltre("rejete")}><b>{nb(achats.filter((a) => !actif(a)).length)}</b><span>Rejetés</span></button>
      </div>
      <div className="filtres">
        <Field label={v.Projet}><select className="select-field" value={projetId} onChange={(e) => setProjetId(e.target.value)}><option value="">Tous</option>{projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select></Field>
        <Field label="Recherche"><span className="recherche"><Search size={15} /><input className="select-field w-72 !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, produit, fournisseur…" /></span></Field>
      </div>
      <Panel titre={`${nb(visibles.length)} achat${visibles.length > 1 ? "s" : ""}`}>
        {visibles.length === 0 ? <Vide titre="Aucun achat" texte={peut.demanderAchat(r) ? "Créez une demande d'achat : elle part en validation." : "Les demandes d'achat apparaîtront ici."} /> : (
          <div className="scroll-x"><table className="data-table min-w-[980px]"><thead><tr><th>N°</th><th>Produit</th><th>{v.Projet} · {v.Unite}</th><th>Fournisseur</th><th className="text-right">Montant</th><th>Étape</th><th>Demandé par</th><th></th></tr></thead><tbody>
            {visibles.map((a) => { const [l, c] = libelleEtape(a); const act = aFaire(a); const e = ecartPrix(d, a); return (
              <tr key={a.id} className="cursor-pointer" onClick={() => setOuvert(a.id)}>
                <td className="whitespace-nowrap"><p className="font-mono text-xs font-semibold">{a.numero}</p>{a.bc && <p className="font-mono text-xs text-muted-foreground">{a.bc}</p>}{a.urgent && <span className="tag tag-rejet mt-1">Urgent</span>}</td>
                <td><p className="font-semibold leading-snug">{a.designation}</p><p className="text-xs leading-5 text-muted-foreground">{qu(a.quantite, a.uniteMesure)} × {fcfa(a.prixUnitaire)}{e !== null && e > regles(d).prixAnormalPct && <span className="ml-1 font-semibold text-destructive">· prix +{Math.round(e)} %</span>}</p></td>
                <td className="text-sm"><p className="font-medium leading-snug">{nomProjet(a.projetId)}</p><p className="text-xs text-muted-foreground">{nomLot(a.projetId, a.uniteId)}</p></td>
                <td className="text-sm">{nomFournisseur(d, a.fournisseurId)}</td>
                <td className="whitespace-nowrap text-right font-semibold tabular">{fcfa(a.facture ? ttc(a) : montantCommande(a))}<p className="text-xs font-normal text-muted-foreground">{a.facture ? "TTC facturé" : "commandé HT"}</p></td>
                <td><span className={`tag ${c}`}>{l}</span><div className="etape-barre mt-1.5" aria-label={`Étape ${etapeNum(a)} sur 7`}>{[1, 2, 3, 4, 5, 6, 7].map((i) => <i key={i} className={!actif(a) ? "" : i <= etapeNum(a) ? "is-on" : ""} />)}</div></td>
                <td className="text-sm">{nomUser(a.demandeurId)}<p className="text-xs text-muted-foreground">{dateFr(a.demandeLe.slice(0, 10))}</p></td>
                <td className="text-right">{act ? <button className="btn btn-primary btn-sm whitespace-nowrap" onClick={(ev) => { ev.stopPropagation(); setOuvert(a.id); }}>{act}</button> : <button className="btn btn-ghost btn-sm" aria-label="Ouvrir"><Eye /></button>}</td>
              </tr>
            ); })}
          </tbody></table></div>
        )}
      </Panel>
      {nouvelle && <DemandeAchat fermer={() => setNouvelle(false)} />}
      {ach && <FicheAchat a={ach} fermer={() => setOuvert(null)} />}
    </div>
  );
}

/** Contrôle budget + stock + prix, affiché à la demande et à la validation */
function Controles({ d, x, cle, sauf }: { d: Donnees; x: { projetId: string; uniteId: string; poste: Poste; articleId?: string; quantite: number; prixUnitaire: number; uniteMesure: string }; cle: string; sauf?: string }) {
  const c = controleDemande(d, { ...x, id: sauf });
  const pm = prixMoyen(d, cle, sauf);
  const av = avancementUnite(d, x.projetId, x.uniteId);
  const fin = c.depense + c.attente + c.engage + c.montant;
  const projection = av > 0 && av < 100 ? (fin / av) * 100 : null;
  const lot = d.projets.find((p) => p.id === x.projetId)?.unites.find((u) => u.id === x.uniteId)?.nom ?? "";
  return (
    <div className="space-y-2">
      {c.stock !== null && c.stock > 0 && <p className="controle controle-orange"><Package size={15} /><span>Il reste déjà <b>{qu(c.stock, x.uniteMesure)}</b> en stock au magasin. Avez-vous vraiment besoin de {qu(x.quantite || 0, x.uniteMesure)} ?</span></p>}
      {c.budget > 0 ? (
        <div className={`controle ${c.depassement > 0 ? "controle-rouge" : "controle-neutre"}`}><Wallet size={15} /><div>
          <p><b>Budget {POSTES[x.poste].toLowerCase()} · {lot} : {fcfa(c.budget)}</b></p>
          <p>Déjà dépensé {fcfa(c.depense)}{c.attente ? ` · en attente ${fcfa(c.attente)}` : ""} · engagé (commandé, non payé) {fcfa(c.engage)} · <b>reste disponible {fcfa(Math.max(0, c.reste))}</b></p>
          {c.depassement > 0 && c.montant > 0 && <p className="mt-1 font-semibold">Avec cet achat de {fcfa(c.montant)}, le budget est dépassé de {fcfa(c.depassement)} : la validation du DG est obligatoire.</p>}
          {projection !== null && projection > c.budget && <p className="mt-1 font-semibold">Le {voc(d.entreprise.secteur).unite} n'est qu'à {av} % d'avancement : à ce rythme, ce poste finira à {fcfa(projection)}, soit {fcfa(projection - c.budget)} au-dessus du budget.</p>}
        </div></div>
      ) : <p className="controle controle-neutre"><Wallet size={15} /><span>Aucun budget prévu pour ce poste sur ce {voc(d.entreprise.secteur).unite} : l'achat sera signalé au contrôleur.</span></p>}
      {pm && pm.n >= 1 && x.prixUnitaire > 0 && (() => { const e = ((x.prixUnitaire - pm.prix) / pm.prix) * 100; const R2 = regles(d); return <p className={`controle ${e > R2.prixAnormalPct ? "controle-rouge" : "controle-neutre"}`}><TrendingUp size={15} /><span>Prix moyen constaté : <b>{fcfa(pm.prix)}</b> par {x.uniteMesure} ({pm.n} achat{pm.n > 1 ? "s" : ""}). {e > R2.prixAnormalPct ? `Ce prix est ${Math.round(e)} % plus cher : justifiez-le ou négociez.` : e < -2 ? `Ce prix est ${Math.round(-e)} % moins cher que la moyenne.` : "Ce prix est dans la moyenne."}</span></p>; })()}
    </div>
  );
}

function DemandeAchat({ fermer }: { fermer: () => void }) {
  const { d, moi, projets, modifier, fournisseurs } = useAchats();
  const toast = useToast();
  const articles = (d?.agri?.articles ?? []).filter((a) => a.type === "intrant");
  const [f, setF] = useState({ projetId: projets[0]?.id ?? "", uniteId: "", poste: "materiaux" as Poste, articleId: "", designation: "", uniteMesure: "sac", quantite: "", prix: "", fournisseurId: "", souhait: ajouterJ(aujourdhui(), 2), motif: "", urgent: false });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const p = d.projets.find((x) => x.id === f.projetId);
  const uniteId = f.uniteId || p?.unites[0]?.id || "";
  const art = articles.find((a) => a.id === f.articleId);
  const designation = art?.nom ?? f.designation;
  const cle = cleProduit({ articleId: f.articleId || undefined, designation });
  const choisirArticle = (id: string) => {
    const a = articles.find((x) => x.id === id);
    const pm = a ? prixMoyen(d, a.id) : null;
    const frs = a?.fournisseur ? fournisseurs.find((x) => x.nom === a.fournisseur)?.id : "";
    setF({ ...f, articleId: id, uniteMesure: a?.unite ?? f.uniteMesure, prix: a ? String(Math.round(pm?.prix ?? a.prixUnitaire ?? 0)) : f.prix, fournisseurId: frs || f.fournisseurId });
  };
  const ok = () => {
    const q = num(f.quantite), pu = num(f.prix);
    if (!p || !uniteId) return setErr(`Choisissez le ${voc(d.entreprise.secteur).projet} et le ${voc(d.entreprise.secteur).unite}.`);
    if (!designation.trim()) return setErr("Indiquez le produit ou le service à acheter.");
    if (!q) return setErr("Indiquez la quantité.");
    if (!pu) return setErr("Indiquez un prix unitaire estimé : il sert au contrôle du budget.");
    const numero = prochainNumero(d.achats ?? [], "DA");
    const a: Achat = { id: uid("ach"), numero, projetId: p.id, uniteId, poste: f.poste, articleId: f.articleId || undefined, designation: designation.trim(), uniteMesure: f.uniteMesure.trim() || "unité", quantiteDemandee: q, quantite: q, prixUnitaire: pu, fournisseurId: f.fournisseurId || undefined, livraisonSouhaitee: f.souhait, motif: f.motif.trim() || "—", urgent: f.urgent, demandeurId: moi.id, demandeLe: new Date().toISOString(), etape: "demande", receptions: [], reglements: [] };
    modifier("Demande d'achat", p.nom, `${numero} · ${qu(q, a.uniteMesure)} ${a.designation} · ${fcfa(q * pu)}${f.urgent ? " · urgent" : ""}`, (x) => ({ ...x, achats: [a, ...(x.achats ?? [])] }));
    toast(`Demande ${numero} envoyée en validation.`); fermer();
  };
  return (
    <Dialog ouvert fermer={fermer} large icone={ShoppingCart} titre="Nouvelle demande d'achat" sousTitre="Étape 1 sur 7 · la demande part en validation, avec le contrôle du stock et du budget."
      pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-primary" onClick={ok}><Check />Envoyer la demande</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={voc(d.entreprise.secteur).Projet}><select className="input" value={f.projetId} onChange={(e) => setF({ ...f, projetId: e.target.value, uniteId: "" })}>{projets.filter((x) => x.statut === "actif").map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Field>
        <Field label={voc(d.entreprise.secteur).Unite}><select className="input" value={uniteId} onChange={(e) => setF({ ...f, uniteId: e.target.value })}>{p?.unites.map((u) => <option key={u.id} value={u.id}>{u.nom} · avancement {avancementUnite(d, p.id, u.id)} %</option>)}</select></Field>
        <Field label="Catégorie (poste du budget)"><select className="input" value={f.poste} onChange={(e) => setF({ ...f, poste: e.target.value as Poste })}>{Object.entries(POSTES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Article du magasin (facultatif)"><select className="input" value={f.articleId} onChange={(e) => choisirArticle(e.target.value)}><option value="">Autre produit ou service</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.nom} · stock {qu(Math.max(0, stockArticle(d, a.id) ?? 0), a.unite)}</option>)}</select></Field>
        {!f.articleId && <Field label="Produit ou service"><input className="input" value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} placeholder="Ex. : location bétonnière" /></Field>}
        <Field label="Unité"><input className="input" value={f.uniteMesure} onChange={(e) => setF({ ...f, uniteMesure: e.target.value })} disabled={!!art} /></Field>
        <Field label="Quantité demandée"><input className="input tabular" inputMode="decimal" value={f.quantite} onChange={(e) => setF({ ...f, quantite: e.target.value })} placeholder="0" /></Field>
        <Field label={`Prix unitaire estimé (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.prix} onChange={(e) => setF({ ...f, prix: e.target.value })} placeholder="0" /></Field>
        <Field label="Fournisseur proposé"><select className="input" value={f.fournisseurId} onChange={(e) => setF({ ...f, fournisseurId: e.target.value })}><option value="">À choisir par le valideur</option>{fournisseurs.filter((x) => x.actif).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Field>
        <Field label="Livraison souhaitée"><input type="date" className="input" value={f.souhait} min={aujourdhui()} onChange={(e) => setF({ ...f, souhait: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="Pour quoi faire ?"><input className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder="Ex. : coulage de la dalle de demain" /></Field></div>
        <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2"><input type="checkbox" checked={f.urgent} onChange={(e) => setF({ ...f, urgent: e.target.checked })} />Achat urgent (les urgences répétées sont signalées au contrôleur)</label>
      </div>
      {p && uniteId && <div className="mt-4"><Controles d={d} cle={cle} x={{ projetId: p.id, uniteId, poste: f.poste, articleId: f.articleId || undefined, quantite: num(f.quantite), prixUnitaire: num(f.prix), uniteMesure: f.uniteMesure }} /></div>}
      {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
    </Dialog>
  );
}

// ── Fiche d'un achat : l'histoire complète et l'action de l'étape en cours ──
function FicheAchat({ a, fermer }: { a: Achat; fermer: () => void }) {
  const { d, moi, lectureSeule, modifier, nomUser, nomProjet, nomLot, fournisseurs } = useAchats();
  const toast = useToast();
  const [mode, setMode] = useState<null | "rejet" | "bc" | "reception" | "facture" | "paiement">(null);
  const [val, setVal] = useState({ quantite: String(a.quantite), prix: String(a.prixUnitaire), fournisseurId: a.fournisseurId ?? "", note: "" });
  const [motif, setMotif] = useState("");
  const [rec, setRec] = useState({ quantite: String(Math.max(0, a.quantite - recu(a))), conforme: true, etat: "Bon état", bl: "", date: aujourdhui(), photo: "" });
  const [fa, setFa] = useState({ numero: "", date: aujourdhui(), echeance: ajouterJ(aujourdhui(), 30), ht: String(recu(a) * a.prixUnitaire), tvaOn: true, photo: "" });
  const [pa, setPa] = useState({ montant: String(resteAPayer(a)), mode: "banque" as Paiement, reference: "", date: aujourdhui(), photo: "" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const r = moi.role;
  const frs = fournisseurs.find((f) => f.id === (a.fournisseurId ?? val.fournisseurId));
  const nomP = nomProjet(a.projetId);
  const maj = (action: string, detail: string, f: (x: Achat, y: Donnees) => Achat, extra?: (y: Donnees) => Donnees) =>
    modifier(action, nomP, `${a.numero} · ${detail}`, (y) => { const z = extra ? extra(y) : y; return { ...z, achats: (z.achats ?? []).map((x) => (x.id === a.id ? f(x, z) : x)) }; });
  const photo = async (e: React.ChangeEvent<HTMLInputElement>, set: (s: string) => void) => { const fi = e.target.files?.[0]; if (fi) try { set(await compresserPhoto(fi)); } catch { toast("Photo illisible."); } };

  // ── Étape 2 : validation ──
  const valider = () => {
    const q = num(val.quantite), pu = num(val.prix);
    if (a.demandeurId === moi.id) return setErr("Vous ne pouvez pas valider une demande que vous avez faite vous-même.");
    if (!q || !pu) return setErr("Quantité et prix sont obligatoires.");
    if (!val.fournisseurId) return setErr("Choisissez le fournisseur.");
    const c = controleDemande(d, { projetId: a.projetId, uniteId: a.uniteId, poste: a.poste, articleId: a.articleId, quantite: q, prixUnitaire: pu, id: a.id });
    const exigeDG = q * pu > d.entreprise.seuilDoubleValidation || (regles(d).depassementExigeDG && c.depassement > 0);
    const niveau = r === "dg" ? "dg" : "controleur";
    const validation = [...(a.validation ?? []), { par: moi.id, le: new Date().toISOString(), niveau, note: val.note || undefined } as const];
    const definitive = !exigeDG || validation.some((x) => x.niveau === "dg");
    const modif = q !== a.quantiteDemandee ? ` (quantité ramenée de ${a.quantiteDemandee} à ${q})` : "";
    maj(definitive ? "Achat validé" : "Achat pré-validé", `${qu(q, a.uniteMesure)} × ${fcfa(pu)} chez ${nomFournisseur(d, val.fournisseurId)}${modif}`, (x) => ({ ...x, quantite: q, prixUnitaire: pu, fournisseurId: val.fournisseurId, validation, etape: definitive ? "valide" : "demande" }));
    toast(definitive ? `${a.numero} validé.` : c.depassement > 0 ? "Pré-validé : l'achat dépasse le budget, la validation du DG est requise." : "Pré-validé : au-dessus du seuil, la validation du DG est requise.");
    setErr("");
  };
  const rejeter = () => {
    if (!motif.trim()) return setErr("Le motif du rejet est obligatoire.");
    maj("Achat rejeté", `motif : ${motif.trim()}`, (x) => ({ ...x, etape: "rejete", motifRejet: motif.trim(), validation: [...(x.validation ?? []), { par: moi.id, le: new Date().toISOString(), niveau: r === "dg" ? "dg" : "controleur", note: "Rejet" }] }));
    toast("Demande rejetée."); setMode(null);
  };
  // ── Étape 3 : bon de commande ──
  const commander = () => {
    const bc = prochainNumero((d.achats ?? []).map((x) => ({ numero: x.bc })), "BC");
    maj("Bon de commande émis", `${bc} · ${nomFournisseur(d, a.fournisseurId)} · ${fcfa(montantCommande(a))}`, (x) => ({ ...x, bc, etape: "commande", commandeLe: aujourdhui(), commandePar: moi.id }));
    toast(`Bon de commande ${bc} émis.`); setMode("bc");
  };
  // Agriculture : preuve photo obligatoire pour chaque réception et chaque facture
  const preuveObligatoire = d.entreprise.secteur === "AGRI";
  // ── Étape 4 : réception ──
  const receptionner = () => {
    const q = num(rec.quantite);
    if (q <= 0) return setErr("Indiquez la quantité réellement reçue.");
    if (preuveObligatoire && !rec.photo) return setErr("La photo du bon de livraison ou de la marchandise reçue est obligatoire.");
    const total = recu(a) + q;
    const ecart = total - a.quantite;
    maj("Livraison réceptionnée", `${qu(q, a.uniteMesure)} reçus${ecart < 0 ? ` · écart ${ecart}` : ecart > 0 ? ` · surplus +${ecart}` : ""}${rec.conforme ? "" : " · non conforme"}`,
      (x) => ({ ...x, receptions: [...x.receptions, { id: uid("rc"), date: rec.date, quantite: q, conforme: rec.conforme, etat: rec.etat || (rec.conforme ? "Bon état" : "Non conforme"), photo: rec.photo || undefined, par: moi.id, bl: rec.bl || undefined }], etape: total >= x.quantite ? "livre" : "livre_partiel" }),
      (y) => a.articleId ? { ...y, agri: { ...(y.agri ?? { ouvriers: [], pointages: [], contrats: [], articles: [], mouvements: [], cahier: [] }), mouvements: [{ id: uid("mv"), articleId: a.articleId, date: rec.date, sens: "entree", quantite: q, projetId: a.projetId, uniteId: a.uniteId, motif: `Réception ${a.bc ?? a.numero}${rec.bl ? " · BL " + rec.bl : ""}`, auteurId: moi.id }, ...(y.agri?.mouvements ?? [])] } } : y);
    toast(ecart < 0 ? `Réception enregistrée. Écart de réception : il manque ${qu(-ecart, a.uniteMesure)}.` : "Réception enregistrée, stock mis à jour."); setMode(null); setErr("");
  };
  // ── Étape 5 : facture (rapprochement 3 voies) ──
  const htF = num(fa.ht), tvaF = fa.tvaOn ? Math.round(htF * 0.1925) : 0;
  const ecartsF = rapprochement(a, { montantHT: htF, numero: fa.numero }, d);
  const facturer = () => {
    if (!fa.numero.trim() || !htF) return setErr("Numéro et montant de la facture obligatoires.");
    if (preuveObligatoire && !fa.photo) return setErr("La photo de la facture est obligatoire : c'est la preuve de la dépense.");
    const numero = prochainNumeroDepense(d.depenses);
    const depId = uid("d");
    const dep: Depense = {
      id: depId, numero, projetId: a.projetId, uniteId: a.uniteId, poste: a.poste, libelle: `${a.designation} – ${a.bc ?? a.numero}`, fournisseur: nomFournisseur(d, a.fournisseurId), montant: htF + tvaF, date: fa.date,
      paiement: "banque", photo: fa.photo || undefined, auteurId: moi.id, statut: "validee", validations: (a.validation ?? []).map((v) => ({ par: v.par, le: v.le, niveau: v.niveau })), creeLe: new Date().toISOString(),
      quantite: recu(a), uniteMesure: a.uniteMesure, prixUnitaire: a.prixUnitaire, numeroFacture: fa.numero.trim(), regle: 0, achatId: a.id, nature: "achat", urgent: a.urgent,
    };
    maj("Facture fournisseur enregistrée", `n° ${fa.numero} · ${fcfa(htF + tvaF)} TTC${ecartsF.length ? " · ÉCART : " + ecartsF.join(" ") : " · rapprochement conforme"}`,
      (x) => ({ ...x, depenseId: depId, facture: { numero: fa.numero.trim(), date: fa.date, echeance: fa.echeance, montantHT: htF, tva: tvaF, photo: fa.photo || undefined, par: moi.id, le: new Date().toISOString(), ecarts: ecartsF } }),
      (y) => ({ ...y, depenses: [dep, ...y.depenses] }));
    toast(ecartsF.length ? "Facture enregistrée avec un écart : le paiement est signalé." : "Facture enregistrée : budget et coût du chantier mis à jour."); setMode(null); setErr("");
  };
  // ── Étape 6 : paiement ──
  const payer = () => {
    const m = num(pa.montant);
    if (m <= 0) return setErr("Indiquez le montant payé.");
    if (m > resteAPayer(a) + 1) return setErr(`Le reste à payer est de ${fcfa(resteAPayer(a))}.`);
    const nouveau = paye(a) + m;
    maj(nouveau >= ttc(a) ? "Achat payé et clôturé" : "Paiement partiel fournisseur", `${fcfa(m)} · ${MODES[pa.mode]}${pa.reference ? " · réf. " + pa.reference : ""}`,
      (x) => ({ ...x, reglements: [...x.reglements, { id: uid("rg"), date: pa.date, montant: m, mode: pa.mode, reference: pa.reference || undefined, preuve: pa.photo || undefined, par: moi.id }] }),
      (y) => ({ ...y, depenses: y.depenses.map((x) => (x.id === a.depenseId ? { ...x, regle: nouveau, regleLe: pa.date, paiement: pa.mode } : x)) }));
    toast(nouveau >= ttc(a) ? `${a.numero} payé : achat clôturé.` : "Paiement partiel enregistré."); setMode(null); setErr("");
  };
  const annuler = () => { maj("Demande d'achat annulée", "par le demandeur", (x) => ({ ...x, etape: "annule" })); toast("Demande annulée."); fermer(); };

  const [l, c] = libelleEtape(a);
  const n = etapeNum(a);
  const peutValider = !lectureSeule && a.etape === "demande" && peut.validerAchat(r) && a.demandeurId !== moi.id && !a.validation?.some((x) => x.par === moi.id);
  const histo: [string, string, ReactNode][] = [
    ["Demande", `${nomUser(a.demandeurId)} · ${dateHeureFr(a.demandeLe)}`, <>{qu(a.quantiteDemandee, a.uniteMesure)} · {a.motif}{a.urgent ? " · urgent" : ""}</>],
    ...(a.validation ?? []).map((v) => [v.note === "Rejet" ? "Rejet" : v.niveau === "dg" ? "Validation du DG" : "Validation", `${nomUser(v.par)} (${nomRole(d.utilisateurs.find((u) => u.id === v.par)?.role ?? "controleur")}) · ${dateHeureFr(v.le)}`, v.note && v.note !== "Rejet" ? v.note : v.note === "Rejet" ? a.motifRejet : `${qu(a.quantite, a.uniteMesure)} × ${fcfa(a.prixUnitaire)}`] as [string, string, ReactNode]),
    ...(a.bc ? [["Bon de commande", `${a.bc} · ${nomUser(a.commandePar)} · ${dateFr(a.commandeLe ?? "")}`, `${nomFournisseur(d, a.fournisseurId)} · ${fcfa(montantCommande(a))} HT`] as [string, string, ReactNode]] : []),
    ...a.receptions.map((x) => ["Réception", `${nomUser(x.par)} · ${dateFr(x.date)}${x.bl ? " · BL " + x.bl : ""}`, <>{qu(x.quantite, a.uniteMesure)} reçus · {x.etat}{x.photo && <span className="ml-2 inline-block align-middle"><Photo src={x.photo} /></span>}</>] as [string, string, ReactNode]),
    ...(a.facture ? [["Facture", `n° ${a.facture.numero} · ${nomUser(a.facture.par)} · ${dateFr(a.facture.date)}`, <>{fcfa(a.facture.montantHT)} HT + TVA {fcfa(a.facture.tva)} = <b>{fcfa(ttc(a))}</b> · échéance {dateFr(a.facture.echeance)}{a.facture.ecarts.length > 0 && <span className="block text-destructive">{a.facture.ecarts.join(" ")}</span>}</>] as [string, string, ReactNode]] : []),
    ...a.reglements.map((x) => ["Paiement", `${nomUser(x.par)} · ${dateFr(x.date)}`, <>{fcfa(x.montant)} · {MODES[x.mode]}{x.reference ? " · réf. " + x.reference : ""}{x.preuve && <span className="ml-2 inline-block align-middle"><Photo src={x.preuve} /></span>}</>] as [string, string, ReactNode]),
    ...(cloture(a) ? [["Clôture", "Automatique", "Stock, budget et coût du chantier mis à jour. L'achat passe à l'historique définitif."] as [string, string, ReactNode]] : []),
  ];
  return (
    <>
      <Dialog ouvert={!mode || mode === "rejet"} fermer={fermer} large icone={ShoppingCart} titre={`${a.numero}${a.bc ? " · " + a.bc : ""} · ${a.designation}`} sousTitre={`${nomP} · ${nomLot(a.projetId, a.uniteId)} · ${POSTES[a.poste]}`}
        pied={<>
          {!lectureSeule && a.etape === "demande" && a.demandeurId === moi.id && <button className="btn btn-ghost mr-auto" onClick={annuler}><Ban />Annuler ma demande</button>}
          <button className="btn btn-outline" onClick={fermer}>Fermer</button>
          {a.bc && <button className="btn btn-outline" onClick={() => setMode("bc")}><FileText />Bon de commande</button>}
          {peutValider && mode !== "rejet" && <><button className="btn btn-outline" onClick={() => { setMode("rejet"); setErr(""); }}><X />Rejeter</button><button className="btn btn-primary" onClick={valider}><Check />Valider</button></>}
          {mode === "rejet" && <button className="btn btn-primary" onClick={rejeter}><X />Confirmer le rejet</button>}
          {!lectureSeule && a.etape === "valide" && peut.commander(r) && <button className="btn btn-primary" onClick={commander}><FileText />Émettre le bon de commande</button>}
          {!lectureSeule && (a.etape === "commande" || a.etape === "livre_partiel") && peut.receptionner(r) && <button className="btn btn-primary" onClick={() => { setRec({ ...rec, quantite: String(Math.max(0, a.quantite - recu(a))) }); setMode("reception"); setErr(""); }}><Truck />Réceptionner</button>}
          {!lectureSeule && a.receptions.length > 0 && !a.facture && actif(a) && peut.facturerFournisseur(r) && <button className="btn btn-primary" onClick={() => { setFa({ ...fa, ht: String(recu(a) * a.prixUnitaire) }); setMode("facture"); setErr(""); }}><Receipt />Saisir la facture</button>}
          {!lectureSeule && a.facture && resteAPayer(a) > 0 && peut.payerFournisseur(r) && <button className="btn btn-primary" onClick={() => { setPa({ ...pa, montant: String(resteAPayer(a)) }); setMode("paiement"); setErr(""); }}><Wallet />Enregistrer un paiement</button>}
        </>}>
        <div className="flex flex-wrap items-center gap-3"><span className={`tag ${c}`}>{l}</span>{a.urgent && <span className="tag tag-rejet">Urgent</span>}<span className="text-sm text-muted-foreground">Étape {actif(a) ? n : "—"} sur 7 · {NOMS_ETAPES[n - 1]}</span></div>
        <div className="etapes-fiche mt-4">{NOMS_ETAPES.map((e, i) => <div key={e} className={`etape-fiche ${!actif(a) ? "" : i + 1 < n || cloture(a) ? "is-fait" : i + 1 === n ? "is-cours" : ""}`}><span>{i + 1}</span><p>{e}</p></div>)}</div>
        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="chiffre"><p>Commandé</p><b>{qu(a.quantite, a.uniteMesure)}</b><span>{fcfa(montantCommande(a))} HT</span></div>
          <div className="chiffre"><p>Reçu</p><b className={recu(a) < a.quantite && a.receptions.length ? "text-destructive" : ""}>{qu(recu(a), a.uniteMesure)}</b><span>{a.receptions.length ? (recu(a) - a.quantite ? `Écart ${recu(a) - a.quantite}` : "Conforme") : "—"}</span></div>
          <div className="chiffre"><p>Facturé</p><b>{a.facture ? fcfa(ttc(a)) : "—"}</b><span>{a.facture ? `n° ${a.facture.numero}` : "TTC"}</span></div>
          <div className="chiffre"><p>Payé</p><b>{fcfa(paye(a))}</b><span>{a.facture ? `Reste ${fcfa(resteAPayer(a))}` : "—"}</span></div>
        </div>
        {peutValider && (
          <div className="mt-5 rounded-lg border p-4">
            <p className="mb-3 text-sm font-bold">Validation · vous pouvez modifier la quantité, le prix négocié et le fournisseur</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={`Quantité (demandée : ${a.quantiteDemandee})`}><input className="input tabular" inputMode="decimal" value={val.quantite} onChange={(e) => setVal({ ...val, quantite: e.target.value })} /></Field>
              <Field label={`Prix unitaire (${devise()})`}><input className="input tabular" inputMode="numeric" value={val.prix} onChange={(e) => setVal({ ...val, prix: e.target.value })} /></Field>
              <Field label="Fournisseur"><select className="input" value={val.fournisseurId} onChange={(e) => setVal({ ...val, fournisseurId: e.target.value })}><option value="">Choisir</option>{fournisseurs.filter((x) => x.actif).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Field>
              <div className="sm:col-span-3"><Field label="Note (facultatif)"><input className="input" value={val.note} onChange={(e) => setVal({ ...val, note: e.target.value })} placeholder="Ex. : prix négocié à la baisse" /></Field></div>
            </div>
            <div className="mt-3"><Controles d={d} cle={cleProduit(a)} sauf={a.id} x={{ projetId: a.projetId, uniteId: a.uniteId, poste: a.poste, articleId: a.articleId, quantite: num(val.quantite), prixUnitaire: num(val.prix), uniteMesure: a.uniteMesure }} /></div>
            <ComparatifPrix d={d} a={a} />
          </div>
        )}
        {mode === "rejet" && <div className="mt-4"><Field label="Motif du rejet (transmis au demandeur)"><input className="input" autoFocus value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : trop cher, négociez" /></Field></div>}
        {a.etape === "demande" && a.validation?.length ? <p className="controle controle-orange mt-4"><ShieldAlert size={15} /><span>Pré-validé : en attente de la validation du DG (au-dessus du seuil ou hors budget).</span></p> : null}
        {a.etape === "rejete" && <p className="controle controle-rouge mt-4"><X size={15} /><span>Rejeté : {a.motifRejet}</span></p>}
        <h4 className="mt-6 text-sm font-bold">Historique de l'achat</h4>
        <ol className="histo mt-3">{histo.map(([t, qui, quoi], i) => <li key={i}><b>{t}</b><span className="text-xs text-muted-foreground">{qui}</span><span className="text-sm">{quoi}</span></li>)}</ol>
        {frs && <p className="mt-4 text-sm text-muted-foreground">Fournisseur : <b className="text-foreground">{frs.nom}</b> · {frs.telephone} · {frs.quartier}</p>}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      {mode === "bc" && <BonCommande a={(d.achats ?? []).find((x) => x.id === a.id) ?? a} fermer={() => setMode(null)} />}

      <Dialog ouvert={mode === "reception"} fermer={() => setMode(null)} icone={Truck} titre={`Réception · ${a.bc}`} sousTitre={`Étape 4 sur 7 · commandé ${qu(a.quantite, a.uniteMesure)}, déjà reçu ${qu(recu(a), a.uniteMesure)}.`}
        pied={<><button className="btn btn-outline" onClick={() => setMode(null)}>Annuler</button><button className="btn btn-primary" onClick={receptionner}><Check />Enregistrer la réception</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Quantité réellement reçue (${a.uniteMesure})`}><input className="input text-xl font-bold tabular" inputMode="decimal" value={rec.quantite} onChange={(e) => setRec({ ...rec, quantite: e.target.value })} /></Field>
          <Field label="Date de livraison"><input type="date" className="input" value={rec.date} max={aujourdhui()} onChange={(e) => setRec({ ...rec, date: e.target.value })} /></Field>
          <Field label="N° du bon de livraison"><input className="input" value={rec.bl} onChange={(e) => setRec({ ...rec, bl: e.target.value })} /></Field>
          <Field label="État de la marchandise"><select className="input" value={rec.conforme ? "1" : "0"} onChange={(e) => setRec({ ...rec, conforme: e.target.value === "1", etat: e.target.value === "1" ? "Bon état" : "" })}><option value="1">Conforme, bon état</option><option value="0">Non conforme (abîmé, mauvaise qualité)</option></select></Field>
          {!rec.conforme && <div className="sm:col-span-2"><Field label="Décrire le problème"><input className="input" value={rec.etat} onChange={(e) => setRec({ ...rec, etat: e.target.value })} placeholder="Ex. : 5 sacs déchirés" /></Field></div>}
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3 sm:col-span-2">{rec.photo ? <img src={rec.photo} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{rec.photo ? "Photo du bon de livraison ajoutée" : `Photo du bon de livraison${preuveObligatoire ? " (obligatoire)" : ""}`}</span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => photo(e, (s) => setRec({ ...rec, photo: s }))} /></label>
        </div>
        {(() => { const e = recu(a) + num(rec.quantite) - a.quantite; return num(rec.quantite) > 0 && e !== 0 ? <p className={`controle mt-4 ${e < 0 ? "controle-rouge" : "controle-orange"}`}><AlertTriangle size={15} /><span>{e < 0 ? `Écart de réception : il manque ${qu(-e, a.uniteMesure)}. La commande restera « livrée partiellement ».` : `Surplus de ${qu(e, a.uniteMesure)} par rapport à la commande.`}</span></p> : null; })()}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={mode === "facture"} fermer={() => setMode(null)} large icone={Receipt} titre={`Facture fournisseur · ${a.bc}`} sousTitre="Étape 5 sur 7 · rapprochement à trois voies : commande = réception = facture."
        pied={<><button className="btn btn-outline" onClick={() => setMode(null)}>Annuler</button><button className="btn btn-primary" onClick={facturer}><Check />Enregistrer la facture</button></>}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="N° de facture"><input className="input" value={fa.numero} onChange={(e) => setFa({ ...fa, numero: e.target.value })} /></Field>
          <Field label="Date"><input type="date" className="input" value={fa.date} onChange={(e) => setFa({ ...fa, date: e.target.value })} /></Field>
          <Field label="Échéance"><input type="date" className="input" value={fa.echeance} onChange={(e) => setFa({ ...fa, echeance: e.target.value })} /></Field>
          <Field label={`Montant HT (${devise()})`}><input className="input tabular" inputMode="numeric" value={fa.ht} onChange={(e) => setFa({ ...fa, ht: e.target.value })} /></Field>
          <Field label="TVA"><select className="input" value={fa.tvaOn ? "1" : "0"} onChange={(e) => setFa({ ...fa, tvaOn: e.target.value === "1" })}><option value="1">19,25 % ({fcfa(Math.round(htF * 0.1925))})</option><option value="0">Sans TVA</option></select></Field>
          <div className="chiffre"><p>Total TTC</p><b>{fcfa(htF + tvaF)}</b></div>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3 sm:col-span-3">{fa.photo ? <img src={fa.photo} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{fa.photo ? "Photo de la facture ajoutée" : `Photo de la facture (preuve${preuveObligatoire ? " obligatoire" : ""})`}</span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => photo(e, (s) => setFa({ ...fa, photo: s }))} /></label>
        </div>
        <table className="data-table mt-5"><thead><tr><th>Rapprochement</th><th>Commande</th><th>Réception</th><th>Facture</th><th></th></tr></thead><tbody>
          <tr><td className="font-semibold">Quantité</td><td className="tabular">{qu(a.quantite, a.uniteMesure)}</td><td className="tabular">{qu(recu(a), a.uniteMesure)}</td><td className="tabular">{a.prixUnitaire ? qu(Math.round((htF / a.prixUnitaire) * 100) / 100, a.uniteMesure) : "—"}</td><td>{recu(a) === a.quantite && Math.abs(htF - recu(a) * a.prixUnitaire) < 2 ? <Check size={16} className="text-success" /> : <AlertTriangle size={16} className="text-destructive" />}</td></tr>
          <tr><td className="font-semibold">Montant HT</td><td className="tabular">{fcfa(montantCommande(a))}</td><td className="tabular">{fcfa(recu(a) * a.prixUnitaire)}</td><td className="tabular">{fcfa(htF)}</td><td>{Math.abs(htF - recu(a) * a.prixUnitaire) < 2 ? <Check size={16} className="text-success" /> : <AlertTriangle size={16} className="text-destructive" />}</td></tr>
        </tbody></table>
        {ecartsF.length ? <div className="controle controle-rouge mt-3"><AlertTriangle size={15} /><div>{ecartsF.map((e) => <p key={e}>{e}</p>)}<p className="mt-1 font-semibold">La facture peut être enregistrée, mais l'écart sera signalé et le paiement mis en alerte.</p></div></div> : fa.numero && <p className="controle controle-neutre mt-3"><Check size={15} /><span>Commande, réception et facture concordent.</span></p>}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={mode === "paiement"} fermer={() => setMode(null)} icone={Wallet} titre={`Paiement · facture ${a.facture?.numero ?? ""}`} sousTitre={`Étape 6 sur 7 · total ${fcfa(ttc(a))}, déjà payé ${fcfa(paye(a))}, reste ${fcfa(resteAPayer(a))}.`}
        pied={<><button className="btn btn-outline" onClick={() => setMode(null)}>Annuler</button><button className="btn btn-primary" onClick={payer}><Check />Enregistrer le paiement</button></>}>
        {a.facture?.ecarts.length ? <p className="controle controle-rouge mb-4"><ShieldAlert size={15} /><span>Attention : cette facture présente un écart au rapprochement. {a.facture.ecarts.join(" ")}</span></p> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Montant payé (${devise()})`}><input className="input text-xl font-bold tabular" inputMode="numeric" value={pa.montant} onChange={(e) => setPa({ ...pa, montant: e.target.value })} /></Field>
          <Field label="Date"><input type="date" className="input" value={pa.date} max={aujourdhui()} onChange={(e) => setPa({ ...pa, date: e.target.value })} /></Field>
          <Field label="Mode de paiement"><select className="input" value={pa.mode} onChange={(e) => setPa({ ...pa, mode: e.target.value as Paiement })}>{Object.entries(MODES).map(([k, l2]) => <option key={k} value={k}>{l2}</option>)}</select></Field>
          <Field label="Référence (n° de chèque, de virement, de transaction)"><input className="input" value={pa.reference} onChange={(e) => setPa({ ...pa, reference: e.target.value })} /></Field>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3 sm:col-span-2">{pa.photo ? <img src={pa.photo} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{pa.photo ? "Preuve de paiement ajoutée" : "Photo du reçu ou de l'avis de virement"}</span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => photo(e, (s) => setPa({ ...pa, photo: s }))} /></label>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </>
  );
}

/** Prix de ce produit chez chaque fournisseur */
function ComparatifPrix({ d, a }: { d: Donnees; a: Achat }) {
  const cle = cleProduit(a);
  const parF = new Map<string, { q: number; v: number }>();
  for (const x of (d.achats ?? []).filter((y) => actif(y) && y.etape !== "demande" && y.id !== a.id && cleProduit(y) === cle && y.fournisseurId)) {
    const p = parF.get(x.fournisseurId!) ?? { q: 0, v: 0 }; p.q += x.quantite; p.v += x.quantite * x.prixUnitaire; parF.set(x.fournisseurId!, p);
  }
  if (!parF.size) return null;
  const l = [...parF].map(([f, p]) => ({ f, prix: p.v / p.q })).sort((x, y) => x.prix - y.prix);
  return <p className="mt-3 text-xs leading-5 text-muted-foreground"><b className="text-foreground">Prix déjà payés pour ce produit :</b> {l.map((x, i) => <span key={x.f}>{i > 0 && " · "}{nomFournisseur(d, x.f)} <b className={i === 0 ? "text-success" : ""}>{fcfa(x.prix)}</b></span>)}</p>;
}

/** Bon de commande imprimable (PDF par « Imprimer → Enregistrer en PDF ») et envoi au fournisseur */
function BonCommande({ a, fermer }: { a: Achat; fermer: () => void }) {
  const { d, nomUser, nomProjet, nomLot } = useAchats();
  if (!d) return null;
  const f = (d.fournisseurs ?? []).find((x) => x.id === a.fournisseurId);
  const e = d.entreprise;
  const texte = `Bonjour ${f?.nom ?? ""},\n\n${e.nom} vous passe le BON DE COMMANDE ${a.bc} du ${dateFr(a.commandeLe ?? aujourdhui())} :\n• ${qu(a.quantite, a.uniteMesure)} de ${a.designation}\n• Prix unitaire : ${fcfa(a.prixUnitaire)} HT\n• Total : ${fcfa(montantCommande(a))} HT\n• Livraison : ${nomProjet(a.projetId)} (${d.projets.find((p) => p.id === a.projetId)?.lieu ?? ""}), ${nomLot(a.projetId, a.uniteId)}\n• Date souhaitée : ${dateFr(a.livraisonSouhaitee)}\n\nMerci de rappeler le n° ${a.bc} sur le bon de livraison et la facture.\n${nomUser(a.commandePar)}, ${e.nom}`;
  const imprimer = () => { document.body.classList.add("imprime-rapport"); setTimeout(() => { print(); document.body.classList.remove("imprime-rapport"); }, 50); };
  return (
    <Dialog ouvert fermer={fermer} large icone={FileText} titre={`Bon de commande ${a.bc}`} sousTitre="Étape 3 sur 7 · à imprimer ou enregistrer en PDF, et à envoyer au fournisseur."
      pied={<><button className="btn btn-outline" onClick={fermer}>Fermer</button><button className="btn btn-outline" onClick={imprimer}><Printer />Imprimer / PDF</button>{f?.email && <a className="btn btn-outline" href={`mailto:${f.email}?subject=${encodeURIComponent(`Bon de commande ${a.bc} – ${e.nom}`)}&body=${encodeURIComponent(texte)}`}><Mail />E-mail</a>}{f?.telephone && <a className="btn btn-primary" target="_blank" rel="noreferrer" href={wa(f.telephone, texte)}><MessageCircle />Envoyer par WhatsApp</a>}</>}>
      <div className="rapport-doc bc-doc">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
          <div><p className="text-lg font-bold">{e.nom}</p><p className="text-sm text-muted-foreground">{e.ville}</p></div>
          <div className="text-right"><p className="text-xl font-bold">BON DE COMMANDE</p><p className="font-mono font-semibold">{a.bc}</p><p className="text-sm text-muted-foreground">du {dateFr(a.commandeLe ?? aujourdhui())} · demande {a.numero}</p></div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
          <div><p className="eyebrow">Fournisseur</p><p className="mt-1 font-semibold">{f?.nom ?? "—"}</p><p>{f?.quartier}</p><p>{f?.telephone}</p></div>
          <div><p className="eyebrow">Livraison</p><p className="mt-1 font-semibold">{nomProjet(a.projetId)} · {nomLot(a.projetId, a.uniteId)}</p><p>{d.projets.find((p) => p.id === a.projetId)?.lieu}</p><p>Date souhaitée : <b>{dateFr(a.livraisonSouhaitee)}</b></p></div>
        </div>
        <table className="data-table mt-5"><thead><tr><th>Désignation</th><th className="text-right">Quantité</th><th className="text-right">Prix unitaire HT</th><th className="text-right">Total HT</th></tr></thead><tbody>
          <tr><td className="font-semibold">{a.designation}</td><td className="text-right tabular">{qu(a.quantite, a.uniteMesure)}</td><td className="text-right tabular">{fcfa(a.prixUnitaire)}</td><td className="text-right font-semibold tabular">{fcfa(montantCommande(a))}</td></tr>
          <tr><td colSpan={3} className="text-right">TVA 19,25 % (indicative)</td><td className="text-right tabular">{fcfa(Math.round(montantCommande(a) * 0.1925))}</td></tr>
          <tr><td colSpan={3} className="text-right font-bold">Total TTC</td><td className="text-right font-bold tabular">{fcfa(Math.round(montantCommande(a) * 1.1925))}</td></tr>
        </tbody></table>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 text-sm">
          <div><p className="eyebrow">Commandé par</p><p className="mt-1">{nomUser(a.commandePar)}</p></div>
          <div><p className="eyebrow">Validé par</p><p className="mt-1">{(a.validation ?? []).map((v) => `${nomUser(v.par)} le ${dateHeureFr(v.le)}`).join(" · ")}</p></div>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">Merci de rappeler le n° {a.bc} sur le bon de livraison et sur la facture. Toute livraison non conforme à ce bon sera refusée.</p>
      </div>
    </Dialog>
  );
}

// ═══════════════════════ 2. Historique des dépenses ═══════════════════════
type Axe = "liste" | "projet" | "lot" | "categorie" | "nature" | "fournisseur" | "jour" | "semaine" | "mois";
const AXES: [Axe, string][] = [["liste", "Toutes les dépenses"], ["projet", "Par chantier"], ["lot", "Par lot"], ["categorie", "Par catégorie"], ["nature", "Par type de dépense"], ["fournisseur", "Par fournisseur"], ["jour", "Par jour"], ["semaine", "Par semaine"], ["mois", "Par mois"]];
const PAR_PAGE = 25;

export function Historique() {
  const g = useAchats();
  const { d, moi, projets, nomUser, nomProjet, nomLot, lectureSeule, modifier } = g;
  const toast = useToast();
  const [f, setF] = useState({ projetId: "", uniteId: "", poste: "", nature: "", fournisseur: "", statut: "", du: "", au: "", preuve: "", q: "" });
  const [axe, setAxe] = useState<Axe>("liste");
  const [page, setPage] = useState(1);
  const [fiche, setFiche] = useState<string | null>(null);
  const vis = new Set(projets.map((p) => p.id));
  const toutes = useMemo(() => (d ? d.depenses.filter((x) => vis.has(x.projetId)) : []), [d, projets]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d || !moi) return null;
  const v = voc(d.entreprise.secteur);
  const p = d.projets.find((x) => x.id === f.projetId);
  const meta = (x: Depense) => { const pr = d.projets.find((q) => q.id === x.projetId); return `${numeroDepense(d, x)} ${x.libelle} ${x.fournisseur} ${pr?.nom ?? ""} ${pr?.lieu ?? ""} ${nomLot(x.projetId, x.uniteId)} ${POSTES[x.poste]} ${x.nature ? NATURES[x.nature]?.libelle ?? "" : ""} ${moisDe(x.date)} ${nomUser(x.auteurId)} ${x.numeroFacture ?? ""}`.toLowerCase(); };
  // recherche instantanée : tous les mots doivent se retrouver (« ciment mars odza »)
  const mots = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const l = toutes.filter((x) => (!f.projetId || x.projetId === f.projetId) && (!f.uniteId || x.uniteId === f.uniteId) && (!f.poste || x.poste === f.poste) && (!f.nature || (x.nature ?? "") === f.nature) && (!f.fournisseur || x.fournisseur === f.fournisseur)
    && (!f.statut || statutDepense(x)[0] === f.statut) && (!f.du || x.date >= f.du) && (!f.au || x.date <= f.au) && (!f.preuve || (f.preuve === "sans" ? sansPreuve(x) : !!x.photo))
    && (!mots.length || ((m) => mots.every((w) => m.includes(w)))(meta(x)))).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.creeLe < b.creeLe ? 1 : -1));
  const comptees = l.filter((x) => x.statut !== "rejetee" && x.statut !== "annulee");
  const total = comptees.reduce((s, x) => s + x.montant, 0);
  const dates = comptees.map((x) => x.date).sort();
  const nbJours = dates.length ? jours(dates[0], dates[dates.length - 1]) + 1 : 0;
  const sem = lundi(aujourdhui()), semP = ajouterJ(sem, -7);
  const cetteSem = comptees.filter((x) => x.date >= sem).reduce((s, x) => s + x.montant, 0);
  const semPrec = comptees.filter((x) => x.date >= semP && x.date < sem).reduce((s, x) => s + x.montant, 0);
  const evol = semPrec ? ((cetteSem - semPrec) / semPrec) * 100 : null;
  const sp = comptees.filter(sansPreuve);
  const top5 = [...comptees].sort((a, b) => b.montant - a.montant).slice(0, 5);
  const fournisseursL = [...new Set(toutes.map((x) => x.fournisseur).filter(Boolean))].sort();
  const cleAxe = (x: Depense): string => ({ liste: "", projet: nomProjet(x.projetId), lot: `${nomLot(x.projetId, x.uniteId)} — ${nomProjet(x.projetId)}`, categorie: POSTES[x.poste], nature: x.nature ? NATURES[x.nature]?.groupe ?? x.nature : "Non précisé", fournisseur: x.fournisseur || "Non renseigné", jour: dateFr(x.date), semaine: `Semaine du ${dateFr(lundi(x.date))}`, mois: moisDe(x.date) })[axe];
  const groupes = axe === "liste" ? [] : [...comptees.reduce((m, x) => { const k = cleAxe(x); const e = m.get(k) ?? { n: 0, v: 0, tri: x.date }; e.n++; e.v += x.montant; if (x.date > e.tri) e.tri = x.date; m.set(k, e); return m; }, new Map<string, { n: number; v: number; tri: string }>())]
    .sort((a, b) => (["jour", "semaine", "mois"].includes(axe) ? (a[1].tri < b[1].tri ? 1 : -1) : b[1].v - a[1].v));
  const max = Math.max(1, Math.ceil(l.length / PAR_PAGE)); const pg = Math.min(page, max);
  const filtres = Object.values(f).filter(Boolean).length;
  const set = (k: keyof typeof f, val: string) => { setF({ ...f, [k]: val, ...(k === "projetId" ? { uniteId: "" } : {}) }); setPage(1); };
  const exporter = async (format: "xlsx" | "csv") => {
    const lignes = l.map((x) => { const [st] = statutDepense(x); return { "N°": numeroDepense(d, x), Date: x.date, [v.Projet]: nomProjet(x.projetId), [v.Unite]: nomLot(x.projetId, x.uniteId), Catégorie: POSTES[x.poste], Type: x.nature ? NATURES[x.nature]?.libelle ?? x.nature : "", Libellé: x.libelle, Quantité: x.quantite ?? "", Unité: x.uniteMesure ?? "", "Prix unitaire": x.prixUnitaire ?? "", Montant: x.montant, "Payé": regleDe(x), "Reste à payer": Math.max(0, x.montant - regleDe(x)), Fournisseur: x.fournisseur, "Mode de paiement": MODES[x.paiement], "N° facture": x.numeroFacture ?? "", Preuve: x.photo ? "Oui" : "Non", "Demandé par": nomUser(x.auteurId), "Validé par": x.validations.map((y) => `${nomUser(y.par)} (${dateHeureFr(y.le)})`).join(" ; "), Statut: st, "Motif de rejet": x.motifRejet ?? "" }; });
    const nom = `Historique-depenses-${d.entreprise.nom.replace(/[^\p{L}\p{N}]+/gu, "-")}-${aujourdhui()}`;
    let blob: Blob;
    if (format === "xlsx") { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lignes.length ? lignes : [{ Information: "Aucune dépense" }]), "Dépenses"); blob = new Blob([XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }); }
    else { const cols = Object.keys(lignes[0] ?? { Information: "" }); const cell = (s: unknown) => { const t = String(s ?? ""); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }; blob = new Blob(["﻿" + [cols.join(";"), ...lignes.map((x) => cols.map((c) => cell((x as Record<string, unknown>)[c])).join(";"))].join("\r\n")], { type: "text/csv;charset=utf-8" }); }
    const r = await telecharger(`${nom}.${format}`, blob);
    toast(r === "ok" ? `${nb(l.length)} dépenses exportées.` : "Le téléchargement n'a pas abouti.");
  };
  const dep = fiche ? d.depenses.find((x) => x.id === fiche) : undefined;
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Dépenses et achats · historique" titre="Historique complet des dépenses" texte="Le journal de toutes les sorties d'argent, du premier jour à aujourd'hui. Chaque dépense répond à six questions : quoi, combien, pour quel chantier, pour quel lot, qui a demandé, qui a validé et avec quelle preuve."
        action={<><button className="btn btn-outline" onClick={() => exporter("xlsx")}><FileSpreadsheet />Excel</button><button className="btn btn-outline" onClick={() => exporter("csv")}><FileDown />CSV comptable</button></>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Dépense totale" icone={Wallet} valeur={fcfa(total)} sous={`${nb(comptees.length)} dépenses${filtres ? " (filtrées)" : ""}`}
          detail={() => ({ colonnes: ["N°", "Date", "Dépense", v.Projet, "Catégorie", "Fournisseur", "Montant", "Saisie par"], lignes: [...comptees].sort((a, b) => b.montant - a.montant).map((x: Depense) => [numeroDepense(d, x), dateFr(x.date), x.libelle, nomProjet(x.projetId), POSTES[x.poste], x.fournisseur || "—", fcfa(x.montant), nomUser(x.auteurId)]), total: `Total ${fcfa(total)}` })} />
        <Metric label="Dépense moyenne par jour" icone={CalendarDays} ton="success" ligne="line-1" valeur={fcfa(nbJours ? total / nbJours : 0)} sous={nbJours ? `Sur ${nb(nbJours)} jours, du ${dateFr(dates[0])} au ${dateFr(dates[dates.length - 1])}` : "—"}
          detail={() => { const m = new Map<string, { n: number; v: number }>(); comptees.forEach((x) => { const e = m.get(x.date) ?? { n: 0, v: 0 }; e.n++; e.v += x.montant; m.set(x.date, e); }); return { texte: "Dépenses jour par jour, du plus récent au plus ancien.", colonnes: ["Jour", "Nombre", "Montant"], lignes: [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([j, e]) => [dateFr(j), nb(e.n), fcfa(e.v)]) }; }} />
        <Metric label="Cette semaine" icone={TrendingUp} ton="accent" ligne="line-2" valeur={fcfa(cetteSem)} sous={evol === null ? `Semaine précédente : ${fcfa(semPrec)}` : <span className={evol > 0 ? "font-semibold text-destructive" : "font-semibold text-success"}>{evol > 0 ? "+" : ""}{Math.round(evol)} % par rapport à la semaine précédente ({fcfa(semPrec)})</span>}
          detail={() => ({ texte: `Dépenses depuis le lundi ${dateFr(sem)}.`, colonnes: ["N°", "Date", "Dépense", v.Projet, "Catégorie", "Fournisseur", "Montant", "Saisie par"], vide: "Aucune dépense cette semaine.", lignes: comptees.filter((x) => x.date >= sem).sort((a, b) => (a.date < b.date ? 1 : -1)).map((x: Depense) => [numeroDepense(d, x), dateFr(x.date), x.libelle, nomProjet(x.projetId), POSTES[x.poste], x.fournisseur || "—", fcfa(x.montant), nomUser(x.auteurId)]), total: `Semaine précédente : ${fcfa(semPrec)}` })} />
        <Metric label="Dépenses sans preuve" icone={ShieldAlert} ton="chart-4" ligne="line-3" valeur={<span className={sp.length ? "text-destructive" : ""}>{nb(sp.length)}</span>} sous={sp.length ? <button className="font-semibold text-primary underline-offset-2 hover:underline" onClick={() => set("preuve", "sans")}>{fcfa(sp.reduce((s, x) => s + x.montant, 0))} non justifiés · voir</button> : "Toutes les dépenses sont justifiées"}
          detail={() => ({ texte: "Dépenses sans photo de justificatif : à compléter.", colonnes: ["N°", "Date", "Dépense", v.Projet, "Catégorie", "Fournisseur", "Montant", "Saisie par"], vide: "Toutes les dépenses ont leur preuve.", lignes: sp.map((x: Depense) => [numeroDepense(d, x), dateFr(x.date), x.libelle, nomProjet(x.projetId), POSTES[x.poste], x.fournisseur || "—", fcfa(x.montant), nomUser(x.auteurId)]) })} />
      </div>
      <Panel>
        <div className="filtres">
          <Field label="Recherche instantanée"><span className="recherche"><Search size={15} /><input className="select-field w-80 !pl-9" value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Ex. : ciment mars Odza" /></span></Field>
          <Field label={v.Projet}><select className="select-field" value={f.projetId} onChange={(e) => set("projetId", e.target.value)}><option value="">Tous</option>{projets.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Field>
          <Field label={v.Unite}><select className="select-field" value={f.uniteId} disabled={!p} onChange={(e) => set("uniteId", e.target.value)}><option value="">{p ? "Tous" : `Choisir d'abord le ${v.projet}`}</option>{p?.unites.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>
          <Field label="Catégorie"><select className="select-field" value={f.poste} onChange={(e) => set("poste", e.target.value)}><option value="">Toutes</option>{Object.entries(POSTES).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></Field>
          <Field label="Type"><select className="select-field" value={f.nature} onChange={(e) => set("nature", e.target.value)}><option value="">Tous</option>{Object.entries(NATURES).map(([k, x]) => <option key={k} value={k}>{x.libelle}</option>)}</select></Field>
          <Field label="Fournisseur"><select className="select-field" value={f.fournisseur} onChange={(e) => set("fournisseur", e.target.value)}><option value="">Tous</option>{fournisseursL.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Statut"><select className="select-field" value={f.statut} onChange={(e) => set("statut", e.target.value)}><option value="">Tous</option>{["Demandé", "Validé", "Payé partiellement", "Payé", "Rejeté"].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Preuve"><select className="select-field" value={f.preuve} onChange={(e) => set("preuve", e.target.value)}><option value="">Toutes</option><option value="avec">Avec justificatif</option><option value="sans">Sans justificatif</option></select></Field>
          <Field label="Du"><input type="date" className="select-field" value={f.du} onChange={(e) => set("du", e.target.value)} /></Field>
          <Field label="Au"><input type="date" className="select-field" value={f.au} onChange={(e) => set("au", e.target.value)} /></Field>
          {filtres > 0 && <button className="btn btn-ghost btn-sm mb-1" onClick={() => { setF({ projetId: "", uniteId: "", poste: "", nature: "", fournisseur: "", statut: "", du: "", au: "", preuve: "", q: "" }); setPage(1); }}><X />Effacer ({filtres})</button>}
        </div>
      </Panel>
      <Onglets liste={AXES} val={axe} set={(x) => { setAxe(x); setPage(1); }} />
      {axe === "liste" ? (
        <Panel titre={`${nb(l.length)} dépense${l.length > 1 ? "s" : ""} · ${fcfa(total)}`}>
          {l.length === 0 ? <Vide titre="Aucune dépense" texte="Aucune dépense ne correspond à ces critères." /> : (
            <div className="scroll-x"><table className="data-table min-w-[1100px]"><thead><tr><th>N° · date</th><th>Quoi</th><th>{v.Projet} · {v.Unite}</th><th className="text-right">Combien</th><th>Fournisseur · mode</th><th>Demandé par</th><th>Validé par</th><th>Preuve</th><th>Statut</th></tr></thead><tbody>
              {l.slice((pg - 1) * PAR_PAGE, pg * PAR_PAGE).map((x) => { const [st, sc] = statutDepense(x); return (
                <tr key={x.id} className="cursor-pointer" onClick={() => setFiche(x.id)}>
                  <td className="whitespace-nowrap"><p className="font-mono text-xs font-semibold">{numeroDepense(d, x)}</p><p className="text-xs text-muted-foreground">{dateFr(x.date)}</p></td>
                  <td><p className="font-semibold leading-snug">{x.libelle}</p><p className="text-xs text-muted-foreground">{POSTES[x.poste]}{x.nature ? ` · ${NATURES[x.nature]?.libelle ?? ""}` : ""}</p></td>
                  <td className="text-sm"><p className="font-medium leading-snug">{nomProjet(x.projetId)}</p><p className="text-xs text-muted-foreground">{nomLot(x.projetId, x.uniteId)}</p></td>
                  <td className="whitespace-nowrap text-right"><p className="font-semibold tabular">{fcfa(x.montant)}</p>{x.quantite ? <p className="text-xs text-muted-foreground">{qu(x.quantite, x.uniteMesure ?? "")} × {fcfa(x.prixUnitaire ?? 0)}</p> : null}</td>
                  <td className="text-sm">{x.fournisseur || "—"}<p className="text-xs text-muted-foreground">{MODES[x.paiement]}</p></td>
                  <td className="text-sm">{nomUser(x.auteurId)}</td>
                  <td className="text-sm">{x.validations.length ? x.validations.map((y) => nomUser(y.par)).join(", ") : "—"}</td>
                  <td>{x.photo ? <Photo src={x.photo} /> : <span className="tag tag-rejet">Sans preuve</span>}</td>
                  <td><span className={`tag ${sc}`}>{st}</span></td>
                </tr>
              ); })}
            </tbody></table></div>
          )}
          {max > 1 && <div className="pagination"><p className="text-sm text-muted-foreground"><b className="text-foreground tabular">{nb((pg - 1) * PAR_PAGE + 1)}–{nb(Math.min(l.length, pg * PAR_PAGE))}</b> sur {nb(l.length)}</p><div className="flex gap-1.5"><button className="btn btn-outline btn-sm" disabled={pg === 1} onClick={() => setPage(pg - 1)}><ChevronLeft />Précédent</button><span className="page-num is-on">{pg}</span><button className="btn btn-outline btn-sm" disabled={pg === max} onClick={() => setPage(pg + 1)}>Suivant<ChevronRight /></button></div></div>}
        </Panel>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Panel titre={AXES.find((x) => x[0] === axe)![1]}>
            <div className="scroll-x"><table className="data-table min-w-[520px]"><thead><tr><th>{AXES.find((x) => x[0] === axe)![1].replace("Par ", "").replace(/^./, (c) => c.toUpperCase())}</th><th className="text-right">Nombre</th><th className="text-right">Montant</th><th className="text-right">Part</th></tr></thead><tbody>
              {groupes.map(([k, x]) => <tr key={k}><td className="font-semibold">{k}</td><td className="text-right tabular">{nb(x.n)}</td><td className="text-right font-semibold tabular">{fcfa(x.v)}</td><td className="text-right tabular">{total ? Math.round((x.v / total) * 100) : 0} %</td></tr>)}
              <tr><td className="font-bold">Total</td><td className="text-right font-bold tabular">{nb(comptees.length)}</td><td className="text-right font-bold tabular">{fcfa(total)}</td><td className="text-right font-bold">100 %</td></tr>
            </tbody></table></div>
          </Panel>
          <Panel titre="Répartition"><Barres lignes={groupes.slice(0, 10).map(([k, x]) => ({ label: k, valeur: x.v }))} total={total} />{groupes.length > 10 && <p className="mt-3 text-xs text-muted-foreground">Les 10 premiers sur {groupes.length}.</p>}</Panel>
        </div>
      )}
      <Panel titre="Les 5 plus grosses dépenses">
        {top5.length === 0 ? <Vide titre="Aucune dépense" texte="—" /> : top5.map((x, i) => <button key={x.id} className="alert-row w-full text-left hover:bg-muted" onClick={() => setFiche(x.id)}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary">{i + 1}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-snug">{x.libelle}</p><p className="text-xs text-muted-foreground">{nomProjet(x.projetId)} · {nomLot(x.projetId, x.uniteId)} · {x.fournisseur} · {dateFr(x.date)}</p></div><span className="font-semibold tabular">{fcfa(x.montant)}</span></button>)}
      </Panel>
      {dep && <FicheDepense dep={dep} fermer={() => setFiche(null)} lectureSeule={lectureSeule} modifier={modifier} moi={moi} d={d} nomUser={nomUser} nomProjet={nomProjet} nomLot={nomLot} />}
    </div>
  );
}

/** Fiche dépense : les six questions, la preuve, le paiement */
function FicheDepense({ dep, fermer, lectureSeule, modifier, moi, d, nomUser, nomProjet, nomLot }: { dep: Depense; fermer: () => void; lectureSeule: boolean; modifier: ReturnType<typeof useStore>["modifier"]; moi: Utilisateur; d: Donnees; nomUser: (id?: string) => string; nomProjet: (id: string) => string; nomLot: (p: string, u: string) => string }) {
  const toast = useToast();
  const [pay, setPay] = useState<null | { montant: string; mode: Paiement }>(null);
  const [st, sc] = statutDepense(dep);
  const reste = Math.max(0, dep.montant - regleDe(dep));
  const achat = dep.achatId ? d.achats?.find((a) => a.id === dep.achatId) : undefined;
  const ajouterPreuve = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fi = e.target.files?.[0]; if (!fi) return;
    const photo = await compresserPhoto(fi);
    modifier("Justificatif ajouté", nomProjet(dep.projetId), `${numeroDepense(d, dep)} · ${dep.libelle}`, (x) => ({ ...x, depenses: x.depenses.map((y) => (y.id === dep.id ? { ...y, photo } : y)) }));
    toast("Justificatif ajouté.");
  };
  const payer = () => {
    const m = num(pay!.montant);
    if (m <= 0 || m > reste + 1) return toast(`Montant entre 1 et ${fcfa(reste)}.`);
    modifier("Dépense payée", nomProjet(dep.projetId), `${numeroDepense(d, dep)} · ${fcfa(m)} · ${MODES[pay!.mode]}`, (x) => ({ ...x, depenses: x.depenses.map((y) => (y.id === dep.id ? { ...y, regle: regleDe(y) + m, regleLe: aujourdhui(), paiement: pay!.mode } : y)) }));
    toast("Paiement enregistré."); setPay(null);
  };
  const Q = ({ n, q, children }: { n: number; q: string; children: ReactNode }) => <div className="six-q"><span>{n}</span><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{q}</p><div className="mt-0.5 text-sm">{children}</div></div></div>;
  return (
    <Dialog ouvert fermer={fermer} large icone={Wallet} titre={`${numeroDepense(d, dep)} · ${dep.libelle}`} sousTitre={`${dateFr(dep.date)} · saisie le ${dateHeureFr(dep.creeLe)}`}
      pied={<>
        <button className="btn btn-outline" onClick={fermer}>Fermer</button>
        {!lectureSeule && !dep.photo && (dep.auteurId === moi.id || peut.payerFournisseur(moi.role)) && <label className="btn btn-outline cursor-pointer"><Camera />Ajouter la preuve<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={ajouterPreuve} /></label>}
        {!lectureSeule && !dep.achatId && dep.statut === "validee" && reste > 0 && peut.payerFournisseur(moi.role) && !pay && <button className="btn btn-primary" onClick={() => setPay({ montant: String(reste), mode: "especes" })}><Wallet />Payer</button>}
        {pay && <button className="btn btn-primary" onClick={payer}><Check />Confirmer le paiement</button>}
      </>}>
      <div className="flex flex-wrap items-center gap-2"><span className={`tag ${sc}`}>{st}</span>{sansPreuve(dep) && <span className="tag tag-rejet">Sans justificatif</span>}{dep.urgent && <span className="tag tag-rejet">Urgent</span>}</div>
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_200px]">
        <div className="grid gap-3 sm:grid-cols-2">
          <Q n={1} q="Quoi ?">{dep.libelle}<p className="text-xs text-muted-foreground">{POSTES[dep.poste]}{dep.nature ? ` · ${NATURES[dep.nature]?.libelle ?? ""}` : ""}</p></Q>
          <Q n={2} q="Combien ?"><b className="tabular">{fcfa(dep.montant)}</b>{dep.quantite ? <p className="text-xs text-muted-foreground">{qu(dep.quantite, dep.uniteMesure ?? "")} × {fcfa(dep.prixUnitaire ?? 0)}</p> : null}<p className="text-xs text-muted-foreground">Payé {fcfa(regleDe(dep))} · reste {fcfa(reste)} · {MODES[dep.paiement]}</p></Q>
          <Q n={3} q="Pour quel chantier ?">{nomProjet(dep.projetId)}</Q>
          <Q n={4} q="Pour quel lot ?">{nomLot(dep.projetId, dep.uniteId)}</Q>
          <Q n={5} q="Qui a demandé ?">{nomUser(dep.auteurId)}<p className="text-xs text-muted-foreground">{nomRole(d.utilisateurs.find((u) => u.id === dep.auteurId)?.role ?? "chef_terrain")}</p></Q>
          <Q n={6} q="Qui a validé, avec quelle preuve ?">{dep.validations.length ? dep.validations.map((v) => <p key={v.le}>{nomUser(v.par)} · {dateHeureFr(v.le)}</p>) : dep.statut === "rejetee" ? <p className="text-destructive">Rejetée : {dep.motifRejet}</p> : <p className="text-muted-foreground">Pas encore validée</p>}<p className="text-xs text-muted-foreground">{dep.photo ? "Justificatif photo" : "Aucun justificatif"}{dep.numeroFacture ? ` · facture n° ${dep.numeroFacture}` : ""}{achat ? ` · achat ${achat.numero} / ${achat.bc}` : ""}</p></Q>
        </div>
        <div>{dep.photo ? <img src={dep.photo} alt="Justificatif" className="w-full rounded-lg border object-cover" /> : <div className="grid h-48 place-items-center rounded-lg border-2 border-dashed text-center text-sm text-muted-foreground"><span><ShieldAlert className="mx-auto mb-2" />Aucune preuve</span></div>}</div>
      </div>
      {dep.fournisseur && <p className="mt-4 text-sm text-muted-foreground">Fournisseur / bénéficiaire : <b className="text-foreground">{dep.fournisseur}</b></p>}
      {pay && <div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label={`Montant (${devise()})`}><input className="input tabular" inputMode="numeric" value={pay.montant} onChange={(e) => setPay({ ...pay, montant: e.target.value })} /></Field><Field label="Mode"><select className="input" value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value as Paiement })}>{Object.entries(MODES).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></Field></div>}
    </Dialog>
  );
}

// ═══════════════════════ 3. Fournisseurs ═══════════════════════
export function Fournisseurs() {
  const { d, moi, lectureSeule, modifier, fournisseurs, nomProjet } = useAchats();
  const toast = useToast();
  const [fiche, setFiche] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState(false);
  const [nf, setNf] = useState({ nom: "", telephone: "", email: "", quartier: "", type: "materiaux" as TypeFournisseur });
  const [q, setQ] = useState("");
  if (!d || !moi) return null;
  const perfs = fournisseurs.map((f) => perfFournisseur(d, f));
  const l = perfs.filter((p) => !q || `${p.f.nom} ${p.f.quartier} ${TYPES_FRS[p.f.type]}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.achete - a.achete);
  const chers = perfs.filter((p) => p.indicePrix !== null).sort((a, b) => b.indicePrix! - a.indicePrix!).slice(0, 3);
  const retards = perfs.filter((p) => p.retardMoyen !== null && p.retardMoyen > 0).sort((a, b) => b.retardMoyen! - a.retardMoyen!).slice(0, 3);
  const score = (p: typeof perfs[0]) => (p.tauxConformite ?? 80) - Math.max(0, p.retardMoyen ?? 0) * 8 + (p.note ?? 3) * 6 - Math.max(0, (p.indicePrix ?? 100) - 100);
  const fiables = perfs.filter((p) => p.livraisons > 0).sort((a, b) => score(b) - score(a)).slice(0, 3);
  const creer = () => {
    if (!nf.nom.trim() || !nf.telephone.trim()) return toast("Nom et téléphone obligatoires.");
    const f: Fournisseur = { id: uid("frs"), nom: nf.nom.trim(), telephone: nf.telephone.trim(), email: nf.email.trim() || undefined, quartier: nf.quartier.trim(), type: nf.type, notes: [], creeLe: new Date().toISOString(), actif: true };
    modifier("Fournisseur créé", f.nom, `${TYPES_FRS[f.type]} · ${f.quartier}`, (x) => ({ ...x, fournisseurs: [...(x.fournisseurs ?? []), f] }));
    toast("Fournisseur ajouté."); setNouveau(false); setNf({ nom: "", telephone: "", email: "", quartier: "", type: "materiaux" });
  };
  const p = fiche ? perfs.find((x) => x.f.id === fiche) : undefined;
  const Podium = ({ titre, icone: I, liste, valeur }: { titre: string; icone: React.ComponentType<{ size?: number }>; liste: typeof perfs; valeur: (p: typeof perfs[0]) => ReactNode }) => (
    <Panel titre={<span className="flex items-center gap-2"><I size={17} />{titre}</span>}>
      {liste.length === 0 ? <p className="text-sm text-muted-foreground">Pas encore assez de données.</p> : liste.map((x, i) => <button key={x.f.id} onClick={() => setFiche(x.f.id)} className="alert-row w-full text-left hover:bg-muted"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary">{i + 1}</span><span className="min-w-0 flex-1 text-sm font-semibold">{x.f.nom}</span><span className="text-sm">{valeur(x)}</span></button>)}
    </Panel>
  );
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Dépenses et achats · fournisseurs" titre="Fournisseurs" texte="Pour chaque fournisseur : tout ce qui a été acheté, payé et reste dû, le prix moyen par produit comparé au marché, le retard moyen de livraison, le taux de conformité et la note des chefs de chantier."
        action={!lectureSeule && peut.gererFournisseurs(moi.role) && <button className="btn btn-primary" onClick={() => setNouveau(true)}><Plus />Nouveau fournisseur</button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Fournisseurs actifs" icone={Store} valeur={nb(fournisseurs.filter((f) => f.actif).length)} sous={Object.entries(fournisseurs.reduce((m, f) => ({ ...m, [f.type]: (m[f.type] ?? 0) + 1 }), {} as Record<string, number>)).map(([k, n]) => `${n} ${TYPES_FRS[k as TypeFournisseur].toLowerCase()}`).join(" · ")}
          detail={() => ({ colonnes: ["Fournisseur", "Type", "Téléphone", "Quartier", "Acheté", "Payé", "Reste à payer"], vide: "Aucun fournisseur.", lignes: perfs.filter((x) => x.f.actif).sort((a, b) => b.achete - a.achete).map((x: typeof perfs[0]) => [x.f.nom, TYPES_FRS[x.f.type], <Tel n={x.f.telephone} />, x.f.quartier || "—", fcfa(x.achete), fcfa(x.paye), x.reste > 0 ? <b>{fcfa(x.reste)}</b> : "—"]) })} />
        <Metric label="Total acheté" icone={ShoppingCart} ton="success" ligne="line-1" valeur={fcfa(perfs.reduce((s, x) => s + x.achete, 0))} sous="Factures et commandes en cours"
          detail={() => ({ colonnes: ["Fournisseur", "Type", "Téléphone", "Quartier", "Acheté", "Payé", "Reste à payer"], lignes: perfs.filter((x) => x.achete > 0).sort((a, b) => b.achete - a.achete).map((x: typeof perfs[0]) => [x.f.nom, TYPES_FRS[x.f.type], <Tel n={x.f.telephone} />, x.f.quartier || "—", fcfa(x.achete), fcfa(x.paye), x.reste > 0 ? <b>{fcfa(x.reste)}</b> : "—"]) })} />
        <Metric label="Reste à payer" icone={Wallet} ton="accent" ligne="line-2" valeur={fcfa(perfs.reduce((s, x) => s + x.reste, 0))} sous={`Seuil d'alerte par fournisseur : ${fcfa(regles(d).fournisseurImpaye)}`}
          detail={() => ({ colonnes: ["Fournisseur", "Type", "Téléphone", "Quartier", "Acheté", "Payé", "Reste à payer"], vide: "Rien à payer.", lignes: perfs.filter((x) => x.reste > 0).sort((a, b) => b.reste - a.reste).map((x: typeof perfs[0]) => [x.f.nom, TYPES_FRS[x.f.type], <Tel n={x.f.telephone} />, x.f.quartier || "—", fcfa(x.achete), fcfa(x.paye), x.reste > 0 ? <b>{fcfa(x.reste)}</b> : "—"]) })} />
        <Metric label="Le plus fiable" icone={Trophy} ton="chart-4" ligne="line-3" valeur={<span className="text-xl">{fiables[0]?.f.nom ?? "—"}</span>} sous={fiables[0] ? `${Math.round(fiables[0].tauxConformite ?? 0)} % conforme · retard moyen ${Math.max(0, Math.round(fiables[0].retardMoyen ?? 0))} j` : "—"}
          detail={() => ({ texte: "Classement des fournisseurs livrés : conformité, retard, note et prix.", colonnes: ["Fournisseur", "Téléphone", "Livraisons", "Conformes", "Retard moyen", "Note"], vide: "Pas encore assez de livraisons.", lignes: perfs.filter((x) => x.livraisons > 0).sort((a, b) => score(b) - score(a)).map((x) => [x.f.nom, <Tel n={x.f.telephone} />, nb(x.livraisons), nb(x.livraisons - Math.min(x.livraisons, x.nonConformes)), x.retardMoyen === null ? "—" : `${Math.max(0, Math.round(x.retardMoyen))} j`, x.note === null ? "—" : `${x.note.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`]) })} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Podium titre="Les plus chers" icone={TrendingUp} liste={chers} valeur={(x) => <span className={x.indicePrix! > 105 ? "font-semibold text-destructive" : "font-semibold"}>{x.indicePrix! >= 100 ? "+" : ""}{Math.round(x.indicePrix! - 100)} % vs marché</span>} />
        <Podium titre="Les plus en retard" icone={Clock} liste={retards} valeur={(x) => <span className="font-semibold text-destructive">{x.retardMoyen!.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} j de retard</span>} />
        <Podium titre="Les plus fiables" icone={Trophy} liste={fiables} valeur={(x) => <Etoiles n={x.note} />} />
      </div>
      <Panel titre={`${nb(l.length)} fournisseur${l.length > 1 ? "s" : ""}`} action={<span className="recherche"><Search size={15} /><input className="select-field w-60 !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, quartier, type…" /></span>}>
        {l.length === 0 ? <Vide titre="Aucun fournisseur" texte="Ajoutez vos fournisseurs pour suivre leurs prix, délais et impayés." /> : (
          <div className="scroll-x"><table className="data-table min-w-[1000px]"><thead><tr><th>Fournisseur</th><th className="text-right">Acheté</th><th className="text-right">Payé</th><th className="text-right">Reste à payer</th><th>Délai moyen</th><th>Conformité</th><th>Prix vs marché</th><th>Note</th></tr></thead><tbody>
            {l.map((x) => (
              <tr key={x.f.id} className="cursor-pointer" onClick={() => setFiche(x.f.id)}>
                <td><p className="font-semibold">{x.f.nom}</p><p className="text-xs text-muted-foreground">{TYPES_FRS[x.f.type]} · {x.f.quartier} · {x.f.telephone}</p></td>
                <td className="text-right font-semibold tabular">{fcfa(x.achete)}</td>
                <td className="text-right tabular">{fcfa(x.paye)}</td>
                <td className={`text-right font-semibold tabular ${x.reste >= regles(d).fournisseurImpaye ? "text-destructive" : ""}`}>{fcfa(x.reste)}</td>
                <td className="text-sm">{x.retardMoyen === null ? "—" : x.retardMoyen > 0.4 ? <span className="text-destructive">{x.retardMoyen.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} j de retard</span> : "À l'heure"}</td>
                <td className="text-sm">{x.tauxConformite === null ? "—" : <span className={x.tauxConformite < 90 ? "text-destructive" : ""}>{Math.round(x.tauxConformite)} % <span className="text-xs text-muted-foreground">({x.livraisons - Math.min(x.livraisons, x.nonConformes)}/{x.livraisons})</span></span>}</td>
                <td className="text-sm">{x.indicePrix === null ? "—" : <span className={x.indicePrix > 100 + regles(d).prixAnormalPct / 2 ? "font-semibold text-destructive" : x.indicePrix < 98 ? "font-semibold text-success" : ""}>{x.indicePrix >= 100 ? "+" : ""}{Math.round(x.indicePrix - 100)} %</span>}</td>
                <td><Etoiles n={x.note} /></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </Panel>
      {p && <FicheFournisseur p={p} perfs={perfs} fermer={() => setFiche(null)} nomProjet={nomProjet} />}
      <Dialog ouvert={nouveau} fermer={() => setNouveau(false)} icone={Store} titre="Nouveau fournisseur" pied={<><button className="btn btn-outline" onClick={() => setNouveau(false)}>Annuler</button><button className="btn btn-primary" onClick={creer}><Check />Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom"><input className="input" value={nf.nom} onChange={(e) => setNf({ ...nf, nom: e.target.value })} /></Field>
          <Field label="Type"><select className="input" value={nf.type} onChange={(e) => setNf({ ...nf, type: e.target.value as TypeFournisseur })}>{Object.entries(TYPES_FRS).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></Field>
          <Field label="Téléphone (WhatsApp)"><input className="input" value={nf.telephone} onChange={(e) => setNf({ ...nf, telephone: e.target.value })} placeholder="+237 6XX XX XX XX" /></Field>
          <Field label="Quartier"><input className="input" value={nf.quartier} onChange={(e) => setNf({ ...nf, quartier: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="E-mail (facultatif)"><input className="input" type="email" value={nf.email} onChange={(e) => setNf({ ...nf, email: e.target.value })} /></Field></div>
        </div>
      </Dialog>
    </div>
  );
}

function FicheFournisseur({ p, perfs, fermer, nomProjet }: { p: ReturnType<typeof perfFournisseur>; perfs: ReturnType<typeof perfFournisseur>[]; fermer: () => void; nomProjet: (id: string) => string }) {
  const { d, moi, lectureSeule, modifier } = useStore();
  const toast = useToast();
  const [etoiles, setEtoiles] = useState(0);
  const [com, setCom] = useState("");
  if (!d || !moi) return null;
  const noter = () => {
    if (!etoiles) return toast("Choisissez une note de 1 à 5.");
    modifier("Fournisseur noté", p.f.nom, `${etoiles}/5${com ? " · " + com : ""}`, (x) => ({ ...x, fournisseurs: (x.fournisseurs ?? []).map((f) => (f.id === p.f.id ? { ...f, notes: [...f.notes, { par: moi.id, le: new Date().toISOString(), etoiles, commentaire: com || undefined }] } : f)) }));
    toast("Note enregistrée."); setEtoiles(0); setCom("");
  };
  // comparaison des prix par produit avec les autres fournisseurs
  const autres = (cle: string) => perfs.filter((x) => x.f.id !== p.f.id).flatMap((x) => x.prixParProduit.filter((y) => y.cle === cle).map((y) => ({ nom: x.f.nom, prix: y.prix })));
  return (
    <Dialog ouvert fermer={fermer} large icone={Store} titre={p.f.nom} sousTitre={`${TYPES_FRS[p.f.type]} · ${p.f.quartier} · ${p.f.telephone}${p.f.email ? " · " + p.f.email : ""}`}
      pied={<><button className="btn btn-outline" onClick={fermer}>Fermer</button><BoutonAppel tel={p.f.telephone} nom={p.f.nom} className="btn btn-outline" /><a className="btn btn-primary" target="_blank" rel="noreferrer" href={wa(p.f.telephone, `Bonjour ${p.f.nom}, `)}><MessageCircle />WhatsApp</a></>}>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="chiffre"><p>Total acheté</p><b>{fcfa(p.achete)}</b></div>
        <div className="chiffre"><p>Total payé</p><b>{fcfa(p.paye)}</b></div>
        <div className="chiffre"><p>Reste à payer</p><b className={p.reste >= regles(d).fournisseurImpaye ? "text-destructive" : ""}>{fcfa(p.reste)}</b></div>
        <div className="chiffre"><p>Note moyenne</p><b><Etoiles n={p.note} /></b><span>{p.f.notes.length} avis</span></div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
        <p className="controle controle-neutre"><Clock size={15} /><span>{p.retardMoyen === null ? "Pas encore de livraison." : p.retardMoyen > 0.4 ? <>Livre en moyenne avec <b>{p.retardMoyen.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} jour{p.retardMoyen >= 2 ? "s" : ""} de retard</b>.</> : "Livre à la date demandée."}</span></p>
        <p className="controle controle-neutre"><ClipboardCheck size={15} /><span>{p.livraisons ? <>Sur {p.livraisons} livraison{p.livraisons > 1 ? "s" : ""}, <b>{p.nonConformes}</b> avec manque ou non-conformité.</> : "Aucune livraison enregistrée."}</span></p>
      </div>
      <h4 className="mt-6 text-sm font-bold">Prix moyen par produit</h4>
      {p.prixParProduit.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Aucun achat validé.</p> : (
        <table className="data-table mt-2"><thead><tr><th>Produit</th><th className="text-right">Chez lui</th><th className="text-right">Moyenne du marché</th><th>Chez les autres</th></tr></thead><tbody>
          {p.prixParProduit.map((x) => <tr key={x.cle}><td className="font-semibold">{x.designation}</td><td className="text-right font-semibold tabular">{fcfa(x.prix)} / {x.unite}</td><td className={`text-right tabular ${x.prix > x.moyenne * 1.02 ? "text-destructive" : x.prix < x.moyenne * 0.98 ? "text-success" : ""}`}>{fcfa(x.moyenne)}</td><td className="text-sm">{autres(x.cle).map((y) => `${y.nom} : ${fcfa(y.prix)}`).join(" · ") || "—"}</td></tr>)}
        </tbody></table>
      )}
      <h4 className="mt-6 text-sm font-bold">Historique des achats ({p.achats.length})</h4>
      {p.achats.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Aucun achat.</p> : (
        <div className="scroll-x"><table className="data-table mt-2 min-w-[640px]"><thead><tr><th>N°</th><th>Produit</th><th>Chantier</th><th className="text-right">Montant</th><th>État</th></tr></thead><tbody>
          {[...p.achats].sort((a, b) => (a.demandeLe < b.demandeLe ? 1 : -1)).map((a) => { const [l, c] = libelleEtape(a); return <tr key={a.id}><td className="font-mono text-xs">{a.bc ?? a.numero}<p className="text-muted-foreground">{dateFr(a.demandeLe.slice(0, 10))}</p></td><td className="text-sm">{qu(a.quantite, a.uniteMesure)} {a.designation}</td><td className="text-sm">{nomProjet(a.projetId)}</td><td className="text-right tabular">{fcfa(a.facture ? ttc(a) : montantCommande(a))}</td><td><span className={`tag ${c}`}>{l}</span>{a.facture && <span className={`tag ml-1 ${etatPaiement(a)[1]}`}>{etatPaiement(a)[0]}</span>}</td></tr>; })}
        </tbody></table></div>
      )}
      {!lectureSeule && peut.noterFournisseur(moi.role) && (
        <div className="mt-6 rounded-lg border p-4"><p className="text-sm font-bold">Noter ce fournisseur</p><div className="mt-2 flex flex-wrap items-center gap-3"><Etoiles n={etoiles || null} set={setEtoiles} taille={22} /><input className="input min-w-[220px] flex-1" value={com} onChange={(e) => setCom(e.target.value)} placeholder="Commentaire (facultatif)" /><button className="btn btn-primary" onClick={noter}><Check />Noter</button></div></div>
      )}
      {p.f.notes.length > 0 && <div className="mt-4 space-y-1 text-xs text-muted-foreground">{[...p.f.notes].reverse().slice(0, 5).map((n) => <p key={n.le}><Etoiles n={n.etoiles} taille={12} /> · {d.utilisateurs.find((u) => u.id === n.par)?.nom ?? "—"} · {dateFr(n.le.slice(0, 10))}{n.commentaire ? ` · « ${n.commentaire} »` : ""}</p>)}</div>}
    </Dialog>
  );
}

// ═══════════════════════ 4. Tableaux de bord dépenses et achats ═══════════════════════
type Vue = "direction" | "controle" | "chantier";
export function TableauxAchats() {
  const { d, moi, projets, achats, nomProjet, nomLot, nomUser } = useAchats();
  const r = moi?.role;
  const vues: [Vue, string][] = r ? [
    ...(peut.voirTableauDG(r) ? [["direction", "Direction"] as [Vue, string]] : []),
    ...(["dg", "controleur", "comptable", "auditeur"].includes(r) ? [["controle", "Contrôle de gestion"] as [Vue, string]] : []),
    ...(["chef_terrain", "chef_exploitation", "magasinier", "dg", "controleur", "auditeur"].includes(r) ? [["chantier", d?.entreprise.secteur === "AGRI" ? "Terrain" : "Chef de chantier"] as [Vue, string]] : []),
  ] : [];
  const [vue, setVue] = useState<Vue>(vues[0]?.[0] ?? "chantier");
  const [projetC, setProjetC] = useState("");
  const [produit, setProduit] = useState("");
  const [mois, setMois] = useState(aujourdhui().slice(0, 7));
  const [rapport, setRapport] = useState(false);
  if (!d || !moi || !r) return null;
  const v = voc(d.entreprise.secteur);
  const vis = new Set(projets.map((p) => p.id));
  const deps = d.depenses.filter((x) => vis.has(x.projetId) && x.statut !== "rejetee" && x.statut !== "annulee");
  const auj = aujourdhui();
  const moisC = auj.slice(0, 7);
  // ── Direction ──
  const duMois = deps.filter((x) => x.date.startsWith(moisC));
  const parProjet = projets.map((p) => ({ label: p.nom, valeur: duMois.filter((x) => x.projetId === p.id).reduce((s, x) => s + x.montant, 0), sous: p.lieu })).sort((a, b) => b.valeur - a.valeur);
  const semaines = Array.from({ length: 10 }, (_, i) => ajouterJ(lundi(auj), -7 * (9 - i)));
  const parSemaine = semaines.map((s) => ({ label: dateFr(s).replace(/ \d{4}$/, ""), valeur: deps.filter((x) => x.date >= s && x.date < ajouterJ(s, 7)).reduce((t, x) => t + x.montant, 0), titre: `Semaine du ${dateFr(s)}` }));
  // ── Contrôle : écarts prévu / réel par poste ──
  const pc = projets.filter((p) => !projetC || p.id === projetC);
  const ecarts = (Object.keys(POSTES) as Poste[]).map((po) => {
    const budget = pc.flatMap((p) => p.budget).filter((l) => l.poste === po).reduce((s, l) => s + l.montant, 0);
    const reel = deps.filter((x) => pc.some((p) => p.id === x.projetId) && x.poste === po && x.statut === "validee").reduce((s, x) => s + x.montant, 0);
    const eng = achats.filter((a) => pc.some((p) => p.id === a.projetId) && a.poste === po).reduce((s, a) => s + engage(a), 0);
    // budget « prévu à date » : budget × avancement de chaque lot
    const prevuADate = pc.reduce((s, p) => s + p.budget.filter((l) => l.poste === po).reduce((t, l) => t + (l.montant * avancementUnite(d, p.id, l.uniteId)) / 100, 0), 0);
    return { po, budget, reel, eng, prevuADate, ecart: reel + eng - prevuADate };
  }).filter((x) => x.budget || x.reel);
  // ── Contrôle : prix d'un produit sur 6 mois ──
  const produits = [...new Map(achats.filter((a) => actif(a) && a.etape !== "demande").map((a) => [cleProduit(a), a])).values()];
  const prodSel = produit || (produits[0] ? cleProduit(produits[0]) : "");
  const moisListe = Array.from({ length: 6 }, (_, i) => { const x = new Date(auj + "T12:00"); x.setDate(1); x.setMonth(x.getMonth() - (5 - i)); return x.toISOString().slice(0, 7); });
  const courbe = moisListe.map((m) => { const l = achats.filter((a) => actif(a) && a.etape !== "demande" && cleProduit(a) === prodSel && (a.commandeLe ?? a.demandeLe).startsWith(m)); const q = l.reduce((s, a) => s + a.quantite, 0); return { label: MOIS[Number(m.slice(5)) - 1].slice(0, 4) + ".", valeur: q ? l.reduce((s, a) => s + a.quantite * a.prixUnitaire, 0) / q : null }; });
  const prodA = produits.find((a) => cleProduit(a) === prodSel);
  // ── Chef de chantier ──
  const mesDeps = deps.filter((x) => x.auteurId === moi.id && x.creeLe.slice(0, 10) === auj);
  const mesDemandes = achats.filter((a) => a.demandeurId === moi.id && actif(a) && !cloture(a));
  const mesAttente = d.depenses.filter((x) => x.auteurId === moi.id && x.statut === "en_attente");
  const articles = (d.agri?.articles ?? []).filter((a) => a.type === "intrant");
  const al = alertesAchats(d).filter((a) => !a.projetId || vis.has(a.projetId));
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Dépenses et achats · tableaux de bord" titre="Tableaux de bord dépenses et achats" texte="Le juste nécessaire pour décider : où va l'argent, où sont les écarts, et ce qui attend chacun sur le terrain." />
      {vues.length > 1 && <Onglets liste={vues} val={vue} set={setVue} />}
      {vue === "direction" && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Metric label={`Dépenses de ${MOIS[Number(moisC.slice(5)) - 1]}`} icone={Wallet} valeur={fcfa(duMois.reduce((s, x) => s + x.montant, 0))} sous={`${nb(duMois.length)} dépenses sur ${projets.length} ${v.projets.toLowerCase()}`}
              detail={() => ({ colonnes: ["Date", "Dépense", v.Projet, v.Unite, "Catégorie", "Montant", "Saisie par"], vide: "Aucune dépense ce mois.", lignes: [...duMois].sort((a, b) => (a.date < b.date ? 1 : -1)).map((x) => [dateFr(x.date), x.libelle, nomProjet(x.projetId), nomLot(x.projetId, x.uniteId), POSTES[x.poste], fcfa(x.montant), nomUser(x.auteurId)]) })} />
            <Metric label="Engagé non facturé" icone={Lock} ton="accent" ligne="line-2" valeur={fcfa(achats.reduce((s, a) => s + engage(a), 0))} sous="Commandes qui vont devenir des dépenses"
              detail={() => ({ colonnes: ["N°", "Désignation", v.Projet, "Fournisseur", "Étape", "Montant", "Demandé par"], vide: "Aucun engagement.", lignes: achats.filter((a) => engage(a) > 0).sort((a, b) => engage(b) - engage(a)).map((a) => [a.bc ?? a.numero, a.designation, nomProjet(a.projetId), nomFournisseur(d, a.fournisseurId), <span className={`tag ${libelleEtape(a)[1]}`}>{libelleEtape(a)[0]}</span>, fcfa(montantCommande(a)), nomUser(a.demandeurId)]) })} />
            <Metric label="Alertes achats" icone={ShieldAlert} ton="chart-4" ligne="line-3" valeur={<span className={al.some((a) => a.gravite === "rouge") ? "text-destructive" : ""}>{nb(al.length)}</span>} sous={`${nb(al.filter((a) => a.gravite === "rouge").length)} rouges : prix, doublons, preuves, impayés`}
              detail={() => ({ colonnes: ["Alerte", "Gravité", v.Projet, "Détail", "Décision attendue"], vide: "Aucune alerte.", lignes: [...al].sort((a, b) => (a.gravite === "rouge" ? -1 : 1) - (b.gravite === "rouge" ? -1 : 1)).map((a) => [a.titre, a.gravite === "rouge" ? <span className="tag tag-rejet">Rouge</span> : <span className="tag tag-attente">Orange</span>, a.projetId ? nomProjet(a.projetId) : "—", a.detail, a.decision]) })} />
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <Panel titre={`Dépenses du mois par ${v.projet}`}><Barres lignes={parProjet.filter((x) => x.valeur)} /></Panel>
            <Panel titre={`Top 3 des ${v.projets.toLowerCase()} qui dépensent le plus`}>{parProjet.filter((x) => x.valeur).slice(0, 3).map((x, i) => <div key={x.label} className="alert-row"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-sm font-bold text-primary">{i + 1}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{x.label}</p><p className="text-xs text-muted-foreground">{x.sous}</p></div><span className="font-semibold tabular">{fcfa(x.valeur)}</span></div>)}{!parProjet.some((x) => x.valeur) && <p className="text-sm text-muted-foreground">Aucune dépense ce mois-ci.</p>}</Panel>
          </div>
          <Panel titre="Évolution des dépenses, semaine par semaine"><Colonnes points={parSemaine} /></Panel>
          <Panel titre="Alertes de contrôle sur les achats">{al.length === 0 ? <p className="text-sm text-muted-foreground">Aucune alerte.</p> : al.slice(0, 8).map((a, i) => <a key={i} href={a.projetId ? `#/app/projets/${a.projetId}` : "#/app/achats"} className="alert-row hover:bg-muted"><span className={`pastille ${a.gravite === "rouge" ? "pastille-rouge" : "pastille-orange"}`} /><div className="min-w-0"><p className="text-sm font-semibold leading-snug">{a.titre}</p><p className="text-xs leading-5 text-muted-foreground">{a.detail} {a.decision}</p></div></a>)}</Panel>
        </>
      )}
      {vue === "controle" && (
        <>
          <div className="filtres"><Field label={v.Projet}><select className="select-field" value={projetC} onChange={(e) => setProjetC(e.target.value)}><option value="">Tous</option>{projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select></Field><button className="btn btn-outline mb-0.5" onClick={() => setRapport(true)}><FileText />Rapport mensuel</button></div>
          <Panel titre="Analyse des écarts : prévu et réel par poste">
            <div className="scroll-x"><table className="data-table min-w-[860px]"><thead><tr><th>Poste</th><th className="text-right">Budget</th><th className="text-right">Prévu à date</th><th className="text-right">Dépensé</th><th className="text-right">Engagé</th><th className="text-right">Écart</th><th className="text-right">Reste</th></tr></thead><tbody>
              {ecarts.map((x) => <tr key={x.po}><td className="font-semibold">{POSTES[x.po]}</td><td className="text-right tabular">{fcfa(x.budget)}</td><td className="text-right tabular">{fcfa(x.prevuADate)}</td><td className="text-right tabular">{fcfa(x.reel)}</td><td className="text-right tabular">{fcfa(x.eng)}</td><td className={`text-right font-semibold tabular ${x.ecart > 0 ? "text-destructive" : "text-success"}`}>{x.ecart > 0 ? "+" : ""}{fcfa(x.ecart)}{x.prevuADate > 0 && <p className="text-xs font-normal">{x.ecart > 0 ? "+" : ""}{Math.round((x.ecart / x.prevuADate) * 100)} %</p>}</td><td className={`text-right tabular ${x.budget - x.reel - x.eng < 0 ? "font-semibold text-destructive" : ""}`}>{fcfa(x.budget - x.reel - x.eng)}</td></tr>)}
            </tbody></table></div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">« Prévu à date » = budget × avancement validé de chaque {v.unite}. Un écart positif signifie qu'on a dépensé (ou engagé) plus que ce que l'avancement justifie.</p>
          </Panel>
          <Panel titre="Analyse des prix sur 6 mois" action={<select className="select-field" value={prodSel} onChange={(e) => setProduit(e.target.value)}>{produits.map((a) => <option key={cleProduit(a)} value={cleProduit(a)}>{a.designation}</option>)}</select>}>
            {prodA ? <Courbe points={courbe} unite={prodA.uniteMesure} /> : <p className="text-sm text-muted-foreground">Aucun achat validé.</p>}
          </Panel>
        </>
      )}
      {vue === "chantier" && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Metric label="Mes dépenses d'aujourd'hui" icone={Wallet} valeur={fcfa(mesDeps.reduce((s, x) => s + x.montant, 0))} sous={`${nb(mesDeps.length)} saisie${mesDeps.length > 1 ? "s" : ""}`}
              detail={() => ({ colonnes: ["Dépense", v.Projet, "Catégorie", "Montant", "État"], vide: "Aucune saisie aujourd'hui.", lignes: mesDeps.map((x) => [x.libelle, nomProjet(x.projetId), POSTES[x.poste], fcfa(x.montant), <span className={`tag ${statutDepense(x)[1]}`}>{statutDepense(x)[0]}</span>]) })} />
            <Metric label="Mes demandes en cours" icone={ShoppingCart} ton="accent" ligne="line-2" valeur={nb(mesDemandes.length + mesAttente.length)} sous={`${nb(mesDemandes.filter((a) => a.etape === "demande").length)} achats et ${nb(mesAttente.length)} dépenses à valider`}
              detail={() => ({ colonnes: ["N°", "Objet", v.Projet, "Étape", "Montant"], vide: "Aucune demande en cours.", lignes: [...mesDemandes.map((a) => [a.bc ?? a.numero, a.designation, nomProjet(a.projetId), <span className={`tag ${libelleEtape(a)[1]}`}>{libelleEtape(a)[0]}</span>, fcfa(montantCommande(a))]), ...mesAttente.map((x) => [numeroDepense(d, x), x.libelle, nomProjet(x.projetId), <span className="tag tag-attente">Dépense à valider</span>, fcfa(x.montant)])] })} />
            <Metric label="Articles en stock bas" icone={Package} ton="chart-4" ligne="line-3" valeur={nb(articles.filter((a) => (stockArticle(d, a.id) ?? 0) <= a.seuilAlerte).length)} sous={`sur ${articles.length} suivis au magasin`}
              detail={() => ({ colonnes: ["Article", "Code", "En stock", "Seuil d'alerte", "Fournisseur habituel"], vide: "Aucun article en stock bas.", lignes: articles.filter((a) => (stockArticle(d, a.id) ?? 0) <= a.seuilAlerte).map((a) => [a.nom, a.code ?? "—", <b className="text-destructive">{qu(stockArticle(d, a.id) ?? 0, a.unite)}</b>, qu(a.seuilAlerte, a.unite), a.fournisseur ?? "—"]) })} />
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <Panel titre="Mes demandes d'achat">{mesDemandes.length === 0 ? <p className="text-sm text-muted-foreground">Aucune demande en cours.</p> : mesDemandes.map((a) => { const [l, c] = libelleEtape(a); return <a key={a.id} href="#/app/achats" className="alert-row hover:bg-muted"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{a.numero} · {qu(a.quantite, a.uniteMesure)} {a.designation}</p><p className="text-xs text-muted-foreground">{nomProjet(a.projetId)} · {nomLot(a.projetId, a.uniteId)} · {dateFr(a.demandeLe.slice(0, 10))}</p></div><span className={`tag ${c}`}>{l}</span></a>; })}</Panel>
            <Panel titre="Mon stock restant">{articles.length === 0 ? <p className="text-sm text-muted-foreground">Aucun article suivi au magasin.</p> : <table className="data-table"><thead><tr><th>Article</th><th className="text-right">Stock</th><th>État</th></tr></thead><tbody>{articles.map((a) => { const s = Math.max(0, stockArticle(d, a.id) ?? 0); return <tr key={a.id}><td className="font-semibold">{a.nom}</td><td className="text-right tabular">{qu(s, a.unite)}</td><td><span className={`tag ${s <= 0 ? "tag-rejet" : s <= a.seuilAlerte ? "tag-attente" : "tag-ok"}`}>{s <= 0 ? "Rupture" : s <= a.seuilAlerte ? "Stock bas" : "Disponible"}</span></td></tr>; })}</tbody></table>}</Panel>
          </div>
          {mesDeps.length > 0 && <Panel titre="Mes saisies d'aujourd'hui">{mesDeps.map((x) => <div key={x.id} className="alert-row"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{x.libelle}</p><p className="text-xs text-muted-foreground">{nomProjet(x.projetId)} · {nomLot(x.projetId, x.uniteId)}</p></div><span className="font-semibold tabular">{fcfa(x.montant)}</span><span className={`tag ${statutDepense(x)[1]}`}>{statutDepense(x)[0]}</span></div>)}</Panel>}
        </>
      )}
      {rapport && <RapportMensuel mois={mois} setMois={setMois} fermer={() => setRapport(false)} projetsIds={pc.map((p) => p.id)} nomProjet={nomProjet} nomUser={nomUser} />}
    </div>
  );
}

/** Rapport mensuel imprimable : « Rapport Dépenses & Achats – mois » */
function RapportMensuel({ mois, setMois, fermer, projetsIds, nomProjet, nomUser }: { mois: string; setMois: (m: string) => void; fermer: () => void; projetsIds: string[]; nomProjet: (id: string) => string; nomUser: (id?: string) => string }) {
  const { d } = useStore();
  if (!d) return null;
  const deps = d.depenses.filter((x) => projetsIds.includes(x.projetId) && x.date.startsWith(mois) && x.statut !== "rejetee" && x.statut !== "annulee");
  const achats = (d.achats ?? []).filter((a) => projetsIds.includes(a.projetId) && a.demandeLe.startsWith(mois));
  const total = deps.reduce((s, x) => s + x.montant, 0);
  const al = alertesAchats(d).filter((a) => projetsIds.includes(a.projetId));
  const imprimer = () => { document.body.classList.add("imprime-rapport"); setTimeout(() => { print(); document.body.classList.remove("imprime-rapport"); }, 50); };
  const titre = `Rapport Dépenses & Achats – ${moisDe(mois + "-01").replace(/^./, (c) => c.toUpperCase())}`;
  return (
    <Dialog ouvert fermer={fermer} large icone={FileText} titre={titre} sousTitre={d.entreprise.nom}
      pied={<><input type="month" className="input mr-auto w-44 no-print" value={mois} onChange={(e) => setMois(e.target.value)} /><button className="btn btn-outline" onClick={fermer}>Fermer</button><button className="btn btn-primary" onClick={imprimer}><Printer />Imprimer / PDF</button></>}>
      <div className="rapport-doc space-y-5">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="chiffre"><p>Dépenses du mois</p><b>{fcfa(total)}</b><span>{deps.length} dépenses</span></div>
          <div className="chiffre"><p>Demandes d'achat</p><b>{achats.length}</b><span>{achats.filter((a) => a.etape === "rejete").length} rejetées</span></div>
          <div className="chiffre"><p>Sans justificatif</p><b>{deps.filter(sansPreuve).length}</b><span>{fcfa(deps.filter(sansPreuve).reduce((s, x) => s + x.montant, 0))}</span></div>
          <div className="chiffre"><p>Achats urgents</p><b>{achats.filter((a) => a.urgent).length}</b></div>
        </div>
        <div className="rapport-bloc"><h4>Dépenses par chantier</h4><table className="data-table"><tbody>{[...new Set(deps.map((x) => x.projetId))].map((id) => { const t = deps.filter((x) => x.projetId === id).reduce((s, x) => s + x.montant, 0); return <tr key={id}><td>{nomProjet(id)}</td><td className="text-right font-semibold tabular">{fcfa(t)}</td></tr>; })}</tbody></table></div>
        <div className="rapport-bloc"><h4>Dépenses par catégorie</h4><table className="data-table"><tbody>{(Object.keys(POSTES) as Poste[]).map((po) => ({ po, t: deps.filter((x) => x.poste === po).reduce((s, x) => s + x.montant, 0) })).filter((x) => x.t).map((x) => <tr key={x.po}><td>{POSTES[x.po]}</td><td className="text-right font-semibold tabular">{fcfa(x.t)} · {total ? Math.round((x.t / total) * 100) : 0} %</td></tr>)}</tbody></table></div>
        <div className="rapport-bloc"><h4>Les 5 plus grosses dépenses</h4><table className="data-table"><tbody>{[...deps].sort((a, b) => b.montant - a.montant).slice(0, 5).map((x) => <tr key={x.id}><td>{numeroDepense(d, x)} · {x.libelle} · {nomProjet(x.projetId)} · {nomUser(x.auteurId)}</td><td className="text-right font-semibold tabular">{fcfa(x.montant)}</td></tr>)}</tbody></table></div>
        <div className="rapport-bloc"><h4>Points de contrôle</h4>{al.length === 0 ? <p className="text-sm">Aucune anomalie détectée.</p> : <ul className="list-disc space-y-1 pl-5 text-sm">{al.map((a, i) => <li key={i}><b>{a.titre}</b> — {a.detail}</li>)}</ul>}</div>
        <p className="text-xs text-muted-foreground">Édité le {dateHeureFr(new Date().toISOString())} · {d.entreprise.nom}</p>
      </div>
    </Dialog>
  );
}
