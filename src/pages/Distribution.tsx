// Ventes et distribution : bons de livraison du magasin au client (chargement, réception, pertes en transport),
// fichier clients, reporting du chiffre d'affaires et rentabilité par client.
import { useMemo, useState } from "react";
import { Truck, Plus, PackageMinus, Check, Printer, Users, TrendingUp, Target, AlertTriangle, Camera, Ban, Pencil, FileText, Coins, Scale } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut, projetsVisibles } from "@/lib/perm";
import { aujourdhui, dateFr, fcfa, kg, pct, devise } from "@/lib/calc";
import { compresserPhoto } from "@/lib/photo";
import { ajouterJours } from "@/lib/terrain";
import { TYPES_CLIENT, prochainNumeroBL, etatLivraison, kgParUnite, pertesTransport, caParMois, parClient, parProduit } from "@/lib/ventes";
import { Dialog, Field, Metric, Panel, Tel, Vide, useToast } from "@/components/ui";
import { Photo } from "@/components/listes";
import { Entete, Onglets, Colonnes } from "@/pages/Achats";
import type { Client, Livraison, Recette, TypeClient } from "@/lib/types";

const nb = (n: number) => Math.round(n).toLocaleString("fr-FR");
const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", ".")) || 0;
const qu = (q: number, u: string) => `${q.toLocaleString("fr-FR")} ${q > 1 && !/(s|kg|x)$/.test(u) ? u + "s" : u}`;
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
type Onglet = "livraisons" | "clients" | "ca";

export function Distribution() {
  const { d, moi } = useStore();
  const [onglet, setOnglet] = useState<Onglet>("livraisons");
  if (!d || !moi) return null;
  if (!peut.distribution(moi.role)) return <Vide titre="Accès réservé" texte="Les ventes et la distribution sont réservées à la direction, au contrôle de gestion, au comptable, au chef d'exploitation et au magasinier." />;
  const liste: [Onglet, string][] = [["livraisons", "Livraisons"], ["clients", "Clients"], ...(peut.voirCA(moi.role) ? [["ca", "Chiffre d'affaires et rentabilité"] as [Onglet, string]] : [])];
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Exploitation · ventes et distribution" titre="Ventes et distribution" texte="De la sortie du magasin jusqu'au client : chaque bon de livraison est chargé par le magasinier, puis confirmé à la réception avec le bon signé. Les pertes en transport, les retards et le chiffre d'affaires par client en découlent." />
      <Onglets liste={liste} val={onglet} set={setOnglet} />
      {onglet === "livraisons" ? <Livraisons /> : onglet === "clients" ? <Clients /> : <ChiffreAffaires />}
    </div>
  );
}

// ═══════════════════════ LIVRAISONS ═══════════════════════
function Livraisons() {
  const { d, moi, lectureSeule, modifierAgri } = useStore();
  const toast = useToast();
  const [nouveau, setNouveau] = useState(false);
  const [charger, setCharger] = useState<Livraison | null>(null);
  const [recevoir, setRecevoir] = useState<Livraison | null>(null);
  const [annuler, setAnnuler] = useState<Livraison | null>(null);
  const [bl, setBl] = useState<Livraison | null>(null);
  const [f, setF] = useState({ client: "", projet: "", article: "", quantite: "", prix: "", date: ajouterJours(aujourdhui(), 1), transporteur: "", vehicule: "", chauffeur: "" });
  const [g, setG] = useState({ quantite: "", date: aujourdhui(), encaisse: "", note: "", preuve: "", motif: "" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const a = d.agri;
  const auj = aujourdhui();
  const r = moi.role;
  const clients = a?.clients ?? [];
  const recoltes = (a?.articles ?? []).filter((x) => x.type === "recolte");
  const projets = projetsVisibles(moi, d.projets).filter((p) => p.secteur === "AGRI");
  const vis = new Set(projets.map((p) => p.id));
  const liste = (a?.livraisons ?? []).filter((x) => vis.has(x.projetId)).sort((x, y) => (x.creeLe < y.creeLe ? 1 : -1));
  const stock = (id: string) => (a?.mouvements ?? []).filter((m) => m.articleId === id).reduce((s, m) => s + (m.sens === "entree" ? m.quantite : -m.quantite), 0);
  const art = (id: string) => a?.articles.find((x) => x.id === id);
  const nomC = (id: string) => clients.find((c) => c.id === id)?.nom ?? "—";
  const telC = (id: string) => { const t = clients.find((c) => c.id === id)?.telephone; return t ? <Tel n={t} /> : "—"; };
  const nomU = (id?: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const nomP = (id: string) => d.projets.find((p) => p.id === id)?.nom ?? "—";
  const mois = auj.slice(0, 7), annee = auj.slice(0, 4);
  const livreesMois = liste.filter((x) => x.reception?.le.startsWith(mois));
  const kgMois = livreesMois.reduce((s, x) => s + x.reception!.quantite * kgParUnite(d, x.articleId), 0);
  const chargeesAn = liste.filter((x) => x.reception && x.chargement && x.reception.le.startsWith(annee));
  const pertesAn = chargeesAn.reduce((s, x) => s + pertesTransport(x) * kgParUnite(d, x.articleId), 0), chargeAn = chargeesAn.reduce((s, x) => s + x.chargement!.quantite * kgParUnite(d, x.articleId), 0);
  const enRetard = liste.filter((x) => !x.annulation && !x.reception && etatLivraison(x, auj).retard > 0);
  const enRoute = liste.filter((x) => etatLivraison(x, auj).etat === "en_route");
  const choisirPreuve = async (e: React.ChangeEvent<HTMLInputElement>) => { const fi = e.target.files?.[0]; if (fi) try { setG({ ...g, preuve: await compresserPhoto(fi) }); } catch { toast("Photo illisible."); } };

  const creer = () => {
    const q = num(f.quantite), prix = num(f.prix);
    if (!f.client || !f.projet || !f.article) return setErr("Choisissez le client, la campagne d'origine et le produit.");
    if (q <= 0 || prix <= 0) return setErr("Indiquez la quantité commandée et le prix unitaire convenu.");
    const l: Livraison = { id: uid("bl"), numero: prochainNumeroBL(a?.livraisons ?? [], Number(auj.slice(0, 4))), clientId: f.client, projetId: f.projet, articleId: f.article, quantite: q, prixUnitaire: prix, datePrevue: f.date, creeLe: new Date().toISOString(), par: moi.id, transporteur: f.transporteur.trim() || undefined, vehicule: f.vehicule.trim() || undefined, chauffeur: f.chauffeur.trim() || undefined };
    modifierAgri("Bon de livraison créé", nomC(f.client), `${l.numero} · ${qu(q, art(f.article)?.unite ?? "")} de ${art(f.article)?.nom} · ${fcfa(q * prix)} · livraison prévue le ${dateFr(f.date)}`, (x, ag) => ({ ...x, agri: { ...ag, livraisons: [...(ag.livraisons ?? []), l] } }));
    toast(`${l.numero} créé : à charger au magasin.`); setNouveau(false);
  };
  const okCharger = () => {
    const l = charger!; const q = num(g.quantite); const ar = art(l.articleId)!;
    if (q <= 0) return setErr("Indiquez la quantité réellement chargée.");
    if (q > stock(l.articleId)) return setErr(`Stock insuffisant : ${qu(Math.max(0, stock(l.articleId)), ar.unite)} en magasin.`);
    modifierAgri("Livraison chargée", nomC(l.clientId), `${l.numero} · ${qu(q, ar.unite)} chargés${q !== l.quantite ? ` (commandé : ${qu(l.quantite, ar.unite)})` : ""}${l.vehicule ? ` · ${l.vehicule}` : ""}`, (x, ag) => ({ ...x, agri: { ...ag,
      livraisons: (ag.livraisons ?? []).map((y) => (y.id === l.id ? { ...y, chargement: { le: g.date, quantite: q, par: moi.id } } : y)),
      mouvements: [{ id: uid("mv"), articleId: l.articleId, date: g.date, sens: "sortie", quantite: q, projetId: l.projetId, motif: `Chargement ${l.numero} · ${nomC(l.clientId)}`, auteurId: moi.id }, ...ag.mouvements] } }));
    toast(`${l.numero} chargé : le stock est mis à jour.`); setCharger(null);
  };
  const okRecevoir = () => {
    const l = recevoir!; const q = num(g.quantite); const ar = art(l.articleId)!; const c = clients.find((x) => x.id === l.clientId);
    if (q < 0 || q > l.chargement!.quantite) return setErr(`La quantité reçue ne peut pas dépasser la quantité chargée (${qu(l.chargement!.quantite, ar.unite)}).`);
    if (!g.preuve) return setErr("La photo du bon de livraison signé par le client est obligatoire.");
    const perte = l.chargement!.quantite - q;
    if (perte > 0 && g.note.trim().length < 5) return setErr(`Il manque ${qu(perte, ar.unite)} à l'arrivée : expliquez la perte (avarie, vol, refus du client…).`);
    const montant = Math.round(q * l.prixUnitaire), enc = Math.min(montant, num(g.encaisse));
    const rec: Recette = { id: uid("r"), projetId: l.projetId, type: "vente", libelle: `Vente ${ar.nom.toLowerCase()} – ${l.numero} – ${c?.nom ?? ""}`, montant, encaisse: enc, quantiteKg: q * (ar.kgParUnite ?? 1), date: g.date, echeance: ajouterJours(g.date, c?.delaiPaiementJours ?? 0), auteurId: moi.id, clientId: l.clientId, livraisonId: l.id };
    modifierAgri("Livraison confirmée", c?.nom ?? "", `${l.numero} · reçu ${qu(q, ar.unite)} sur ${qu(l.chargement!.quantite, ar.unite)} chargés${perte > 0 ? ` · PERTE ${qu(perte, ar.unite)} : ${g.note.trim()}` : ""} · ${fcfa(montant)} facturés, ${fcfa(enc)} encaissés`, (x, ag) => ({ ...x, recettes: [rec, ...x.recettes], agri: { ...ag,
      livraisons: (ag.livraisons ?? []).map((y) => (y.id === l.id ? { ...y, recetteId: rec.id, reception: { le: g.date, quantite: q, par: moi.id, preuve: g.preuve, note: g.note.trim() || undefined, encaisse: enc } } : y)) } }));
    toast(perte > 0 ? `Livraison confirmée avec une perte de ${qu(perte, ar.unite)} : elle est signalée.` : "Livraison confirmée : la vente est enregistrée."); setRecevoir(null);
  };
  const imprimer = () => { document.body.classList.add("imprime-rapport"); setTimeout(() => { print(); document.body.classList.remove("imprime-rapport"); }, 50); };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Livré ce mois" icone={Truck} valeur={kg(kgMois)} sous={`${nb(livreesMois.length)} livraison${livreesMois.length > 1 ? "s" : ""} · ${fcfa(livreesMois.reduce((s, x) => s + x.reception!.quantite * x.prixUnitaire, 0))}`}
          detail={() => ({ colonnes: ["Bon", "Client", "Produit", "Reçu le", "Quantité reçue", "Montant", "Encaissé"], vide: "Aucune livraison reçue ce mois.", lignes: livreesMois.map((x) => [x.numero, nomC(x.clientId), art(x.articleId)?.nom ?? "—", dateFr(x.reception!.le.slice(0, 10)), kg(x.reception!.quantite * kgParUnite(d, x.articleId)), fcfa(x.reception!.quantite * x.prixUnitaire), fcfa(x.reception!.encaisse)]) })} />
        <Metric label="Pertes en transport" icone={AlertTriangle} ton="accent" ligne="line-2" valeur={<span className={chargeAn && pertesAn / chargeAn > 0.05 ? "text-destructive" : ""}>{chargeAn ? pct((pertesAn / chargeAn) * 100, 1) : "—"}</span>} sous={`${kg(pertesAn)} perdus sur ${kg(chargeAn)} chargés en ${annee}`}
          detail={() => ({ texte: `Livraisons ${annee} : chargé au magasin contre reçu par le client.`, colonnes: ["Bon", "Client", "Chauffeur", "Chargé", "Reçu", "Perte"], vide: "Aucune livraison reçue cette année.", lignes: [...chargeesAn].sort((x, y) => pertesTransport(y) * kgParUnite(d, y.articleId) - pertesTransport(x) * kgParUnite(d, x.articleId)).map((x) => [x.numero, nomC(x.clientId), x.chauffeur ?? "—", kg(x.chargement!.quantite * kgParUnite(d, x.articleId)), kg(x.reception!.quantite * kgParUnite(d, x.articleId)), pertesTransport(x) > 0 ? <b className="text-destructive">{kg(pertesTransport(x) * kgParUnite(d, x.articleId))}</b> : "—"]) })} />
        <Metric label="Livraisons en retard" icone={Truck} ton="chart-4" ligne="line-3" valeur={<span className={enRetard.length ? "text-destructive" : ""}>{nb(enRetard.length)}</span>} sous={enRetard.length ? `La plus ancienne : ${etatLivraison(enRetard.sort((x, y) => etatLivraison(y, auj).retard - etatLivraison(x, auj).retard)[0], auj).retard} j de retard` : "Aucune livraison en retard"}
          detail={() => ({ texte: "Livraisons non reçues après la date prévue : appelez le client ou le chauffeur.", colonnes: [...["Bon", "Client", "Téléphone", "Produit", "Prévue le", "Chauffeur", "État"], "Retard"], vide: "Aucune livraison en retard.", lignes: [...enRetard].sort((x, y) => etatLivraison(y, auj).retard - etatLivraison(x, auj).retard).map((x) => [...((x: Livraison) => [x.numero, nomC(x.clientId), telC(x.clientId), art(x.articleId)?.nom ?? "—", dateFr(x.datePrevue), x.chauffeur ? `${x.chauffeur}${x.vehicule ? " · " + x.vehicule : ""}` : "—", <span className={`tag ${etatLivraison(x, auj).classe}`}>{etatLivraison(x, auj).libelle}</span>])(x), <b className="text-destructive">{etatLivraison(x, auj).retard} j</b>]) })} />
        <Metric label="En route" icone={Truck} ton="success" ligne="line-1" valeur={nb(enRoute.length)} sous="Chargées, pas encore reçues par le client"
          detail={() => ({ colonnes: ["Bon", "Client", "Téléphone", "Produit", "Prévue le", "Chauffeur", "État"], vide: "Aucune livraison en route.", lignes: enRoute.map((x: Livraison) => [x.numero, nomC(x.clientId), telC(x.clientId), art(x.articleId)?.nom ?? "—", dateFr(x.datePrevue), x.chauffeur ? `${x.chauffeur}${x.vehicule ? " · " + x.vehicule : ""}` : "—", <span className={`tag ${etatLivraison(x, auj).classe}`}>{etatLivraison(x, auj).libelle}</span>]) })} />
      </div>
      {!lectureSeule && peut.creerLivraison(r) && <div><button className="btn btn-primary" onClick={() => { setErr(""); setF({ client: clients[0]?.id ?? "", projet: "", article: "", quantite: "", prix: "", date: ajouterJours(auj, 1), transporteur: "", vehicule: "", chauffeur: "" }); setNouveau(true); }}><Plus />Nouveau bon de livraison</button></div>}
      <Panel titre={`Bons de livraison · ${nb(liste.length)}`}>
        {liste.length === 0 ? <Vide titre="Aucune livraison" texte="Créez un bon de livraison pour chaque commande d'un client : il suit la marchandise du magasin jusqu'au client." /> : (
          <div className="scroll-x"><table className="data-table min-w-[1040px]"><thead><tr><th>Bon</th><th>Client</th><th>Produit</th><th className="text-right">Commandé · chargé · reçu</th><th className="text-right">Montant</th><th>Statut</th><th className="text-right">Actions</th></tr></thead><tbody>
            {liste.map((l) => {
              const ar = art(l.articleId); const e = etatLivraison(l, auj); const perte = pertesTransport(l);
              return (
                <tr key={l.id}>
                  <td className="whitespace-nowrap"><p className="font-semibold">{l.numero}</p><p className="text-xs text-muted-foreground">prévue le {dateFr(l.datePrevue)}</p></td>
                  <td className="cellule-nom"><p className="font-semibold leading-snug">{nomC(l.clientId)}</p>{l.vehicule && <p className="text-xs text-muted-foreground">{[l.transporteur, l.vehicule, l.chauffeur].filter(Boolean).join(" · ")}</p>}</td>
                  <td className="cellule-nom text-sm">{ar?.nom}<p className="text-xs text-muted-foreground">{nomP(l.projetId)}</p></td>
                  <td className="num">{qu(l.quantite, ar?.unite ?? "")}<p className="text-xs text-muted-foreground">{l.chargement ? `chargé ${nb(l.chargement.quantite)}` : "pas chargé"}{l.reception ? ` · reçu ${nb(l.reception.quantite)}` : ""}</p>{perte > 0 && <p className="text-xs font-semibold text-destructive">perte {qu(perte, ar?.unite ?? "")}</p>}</td>
                  <td className="num font-semibold">{fcfa((l.reception?.quantite ?? l.quantite) * l.prixUnitaire)}<p className="text-xs font-normal text-muted-foreground">{fcfa(l.prixUnitaire)} / {ar?.unite}</p></td>
                  <td className="cellule-nom"><span className={`tag ${e.classe}`}>{e.libelle}</span>{l.reception?.note && <p className="mt-1 text-xs text-muted-foreground">« {l.reception.note} »</p>}</td>
                  <td><div className="flex flex-wrap items-center justify-end gap-1.5">
                    {l.reception?.preuve && <Photo src={l.reception.preuve} />}
                    <button className="btn btn-ghost btn-sm" onClick={() => setBl(l)}><FileText />Bon</button>
                    {!lectureSeule && !l.annulation && !l.chargement && peut.chargerLivraison(r) && <button className="btn btn-primary btn-sm" onClick={() => { setErr(""); setG({ ...g, quantite: String(l.quantite), date: auj }); setCharger(l); }}><PackageMinus />Charger</button>}
                    {!lectureSeule && l.chargement && !l.reception && peut.confirmerLivraison(r) && (l.chargement.par !== moi.id ? <button className="btn btn-primary btn-sm" onClick={() => { setErr(""); setG({ quantite: String(l.chargement!.quantite), date: auj, encaisse: "0", note: "", preuve: "", motif: "" }); setRecevoir(l); }}><Check />Livrée</button> : <span className="text-xs text-muted-foreground">À confirmer par un autre</span>)}
                    {!lectureSeule && !l.annulation && !l.chargement && peut.creerLivraison(r) && <button className="btn btn-ghost btn-sm text-destructive" onClick={() => { setErr(""); setG({ ...g, motif: "" }); setAnnuler(l); }} aria-label={`Annuler ${l.numero}`}><Ban /></button>}
                  </div></td>
                </tr>
              );
            })}
          </tbody></table></div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Le magasinier charge : le stock de récolte baisse. Une autre personne confirme la livraison avec la quantité reçue et la photo du bon signé par le client : la vente et sa date d'échéance sont créées. Toute différence entre chargé et reçu est une perte en transport, expliquée et signalée.</p>
      </Panel>

      <Dialog large ouvert={nouveau} fermer={() => setNouveau(false)} icone={Truck} titre="Nouveau bon de livraison" sousTitre="Une commande d'un client : produit, quantité, prix convenu et transport." pied={<><button className="btn btn-outline" onClick={() => setNouveau(false)}>Annuler</button><button className="btn btn-primary" onClick={creer}><Check />Créer le bon</button></>}>
        {clients.length === 0 && <p className="mb-4 rounded-md bg-muted px-3 py-2.5 text-sm">Aucun client enregistré : ajoutez-le d'abord dans l'onglet « Clients ».</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client"><select className="input" value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}><option value="">Choisir</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.nom} · {TYPES_CLIENT[c.type].toLowerCase()}</option>)}</select></Field>
          <Field label="Campagne d'origine"><select className="input" value={f.projet} onChange={(e) => setF({ ...f, projet: e.target.value })}><option value="">Choisir</option>{projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select></Field>
          <Field label="Produit en magasin"><select className="input" value={f.article} onChange={(e) => { const ar = art(e.target.value); setF({ ...f, article: e.target.value, prix: f.prix || String(ar?.prixUnitaire ?? "") }); }}><option value="">Choisir</option>{recoltes.map((x) => <option key={x.id} value={x.id}>{x.nom} · stock {qu(Math.max(0, stock(x.id)), x.unite)}</option>)}</select></Field>
          <Field label="Livraison prévue le"><input type="date" className="input" value={f.date} min={aujourdhui()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={`Quantité commandée${f.article ? ` (${art(f.article)?.unite})` : ""}`}><input className="input tabular" inputMode="decimal" value={f.quantite} onChange={(e) => setF({ ...f, quantite: e.target.value })} /></Field>
          <Field label={`Prix unitaire convenu (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.prix} onChange={(e) => setF({ ...f, prix: e.target.value })} /></Field>
          <Field label="Transporteur"><input className="input" value={f.transporteur} onChange={(e) => setF({ ...f, transporteur: e.target.value })} placeholder="Ex. : Transports Ndi" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Véhicule"><input className="input" value={f.vehicule} onChange={(e) => setF({ ...f, vehicule: e.target.value })} placeholder="Immatriculation" /></Field><Field label="Chauffeur"><input className="input" value={f.chauffeur} onChange={(e) => setF({ ...f, chauffeur: e.target.value })} /></Field></div>
        </div>
        {f.quantite && f.prix && <p className="mt-4 text-sm font-semibold tabular">Montant de la commande : {fcfa(num(f.quantite) * num(f.prix))}</p>}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={!!charger} fermer={() => setCharger(null)} icone={PackageMinus} titre={`Charger ${charger?.numero ?? ""}`} sousTitre={charger ? `${nomC(charger.clientId)} · commandé ${qu(charger.quantite, art(charger.articleId)?.unite ?? "")} · en magasin ${qu(Math.max(0, stock(charger.articleId)), art(charger.articleId)?.unite ?? "")}` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setCharger(null)}>Annuler</button><button className="btn btn-primary" onClick={okCharger}><Check />Chargement effectué</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quantité réellement chargée"><input className="input tabular" inputMode="decimal" value={g.quantite} onChange={(e) => setG({ ...g, quantite: e.target.value })} /></Field>
          <Field label="Date du chargement"><input type="date" className="input" value={g.date} max={aujourdhui()} onChange={(e) => setG({ ...g, date: e.target.value })} /></Field>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={!!recevoir} fermer={() => setRecevoir(null)} icone={Check} titre={`Livraison ${recevoir?.numero ?? ""} reçue par le client`} sousTitre={recevoir ? `${nomC(recevoir.clientId)} · chargé ${qu(recevoir.chargement?.quantite ?? 0, art(recevoir.articleId)?.unite ?? "")} le ${dateFr(recevoir.chargement?.le ?? "")}` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setRecevoir(null)}>Annuler</button><button className="btn btn-primary" onClick={okRecevoir}><Check />Confirmer la livraison</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quantité reçue et acceptée par le client"><input className="input tabular" inputMode="decimal" value={g.quantite} onChange={(e) => setG({ ...g, quantite: e.target.value })} /></Field>
          <Field label="Date de livraison"><input type="date" className="input" value={g.date} max={aujourdhui()} onChange={(e) => setG({ ...g, date: e.target.value })} /></Field>
          <Field label={`Encaissé à la livraison (${devise()})`}><input className="input tabular" inputMode="numeric" value={g.encaisse} onChange={(e) => setG({ ...g, encaisse: e.target.value })} /></Field>
          <Field label={recevoir && num(g.quantite) < (recevoir.chargement?.quantite ?? 0) ? "Explication de la perte (obligatoire)" : "Observation (facultatif)"}><input className="input" value={g.note} onChange={(e) => setG({ ...g, note: e.target.value })} placeholder="Ex. : 3 caisses écrasées pendant le trajet" /></Field>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3 sm:col-span-2">{g.preuve ? <img src={g.preuve} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{g.preuve ? "Bon signé ajouté" : "Photo du bon de livraison signé par le client (obligatoire)"}</span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choisirPreuve} /></label>
        </div>
        {recevoir && <p className="mt-4 rounded-md bg-muted px-3 py-2.5 text-xs leading-5">Vente créée : {fcfa(num(g.quantite) * recevoir.prixUnitaire)}, échéance de paiement le {dateFr(ajouterJours(g.date || aujourdhui(), clients.find((c) => c.id === recevoir.clientId)?.delaiPaiementJours ?? 0))}.{num(g.quantite) < (recevoir.chargement?.quantite ?? 0) && <b className="text-destructive"> Perte en transport : {qu((recevoir.chargement?.quantite ?? 0) - num(g.quantite), art(recevoir.articleId)?.unite ?? "")}.</b>}</p>}
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={!!annuler} fermer={() => setAnnuler(null)} icone={Ban} titre={`Annuler ${annuler?.numero ?? ""} ?`} sousTitre="Possible tant que rien n'est chargé. L'annulation reste inscrite au journal d'audit."
        pied={<><button className="btn btn-outline" onClick={() => setAnnuler(null)}>Retour</button><button className="btn btn-danger" onClick={() => {
          const l = annuler!; if (g.motif.trim().length < 3) return setErr("Le motif d'annulation est obligatoire.");
          modifierAgri("Bon de livraison annulé", nomC(l.clientId), `${l.numero} · ${g.motif.trim()}`, (x, ag) => ({ ...x, agri: { ...ag, livraisons: (ag.livraisons ?? []).map((y) => (y.id === l.id ? { ...y, annulation: { le: new Date().toISOString(), par: moi.id, motif: g.motif.trim() } } : y)) } }));
          toast("Bon de livraison annulé."); setAnnuler(null);
        }}><Ban />Annuler le bon</button></>}>
        <Field label="Motif"><input className="input" value={g.motif} onChange={(e) => setG({ ...g, motif: e.target.value })} placeholder="Ex. : commande annulée par le client" /></Field>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog large ouvert={!!bl} fermer={() => setBl(null)} icone={FileText} titre={`Bon de livraison ${bl?.numero ?? ""}`} sousTitre={`${d.entreprise.nom} · ${d.entreprise.ville}`} pied={<><button className="btn btn-outline" onClick={() => setBl(null)}>Fermer</button><button className="btn btn-primary" onClick={imprimer}><Printer />Imprimer</button></>}>
        {bl && (() => { const ar = art(bl.articleId); const c = clients.find((x) => x.id === bl.clientId); return (
          <div className="rapport-doc">
            <section className="rapport-bloc"><table className="data-table"><tbody>
              <tr><td>Client</td><td>{c?.nom}{c?.ville ? ` · ${c.ville}` : ""}{c?.telephone ? ` · ${c.telephone}` : ""}</td></tr>
              <tr><td>Produit</td><td>{ar?.nom} · campagne {nomP(bl.projetId)}</td></tr>
              <tr><td>Quantité commandée</td><td>{qu(bl.quantite, ar?.unite ?? "")}{ar?.kgParUnite ? ` (${kg(bl.quantite * ar.kgParUnite)})` : ""}</td></tr>
              <tr><td>Quantité chargée</td><td>{bl.chargement ? `${qu(bl.chargement.quantite, ar?.unite ?? "")} le ${dateFr(bl.chargement.le)} · ${nomU(bl.chargement.par)}` : "………………"}</td></tr>
              <tr><td>Prix unitaire convenu</td><td>{fcfa(bl.prixUnitaire)} / {ar?.unite}</td></tr>
              <tr><td>Transport</td><td>{[bl.transporteur, bl.vehicule, bl.chauffeur].filter(Boolean).join(" · ") || "………………"}</td></tr>
              <tr><td>Livraison prévue</td><td>{dateFr(bl.datePrevue)}</td></tr>
              <tr><td>Quantité reçue par le client</td><td>{bl.reception ? `${qu(bl.reception.quantite, ar?.unite ?? "")} le ${dateFr(bl.reception.le)}` : "………………"}</td></tr>
            </tbody></table></section>
            <div className="grid grid-cols-3 gap-6 pt-8 text-xs text-muted-foreground"><p className="border-t pt-2">L'expéditeur (magasin)</p><p className="border-t pt-2">Le transporteur</p><p className="border-t pt-2">Le client : quantité reçue, signature</p></div>
          </div>
        ); })()}
      </Dialog>
    </>
  );
}

// ═══════════════════════ CLIENTS ═══════════════════════
function Clients() {
  const { d, moi, lectureSeule, modifierAgri } = useStore();
  const toast = useToast();
  const [edit, setEdit] = useState<Client | "nouveau" | null>(null);
  const [f, setF] = useState({ nom: "", type: "grossiste" as TypeClient, telephone: "+237 ", ville: "", delai: "15" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const clients = d.agri?.clients ?? [];
  const gerer = peut.creerLivraison(moi.role) && !lectureSeule;
  const auj = aujourdhui(), annee = auj.slice(0, 4);
  const stats = (id: string) => { const l = d.recettes.filter((r) => r.type === "vente" && r.clientId === id); return { ca: l.filter((r) => r.date.startsWith(annee)).reduce((s, r) => s + r.montant, 0), reste: l.reduce((s, r) => s + r.montant - r.encaisse, 0), echu: l.filter((r) => r.echeance && r.echeance < auj).reduce((s, r) => s + r.montant - r.encaisse, 0) }; };
  const ouvrir = (c: Client | "nouveau") => { setErr(""); setF(c === "nouveau" ? { nom: "", type: "grossiste", telephone: "+237 ", ville: "", delai: "15" } : { nom: c.nom, type: c.type, telephone: c.telephone ?? "", ville: c.ville ?? "", delai: String(c.delaiPaiementJours) }); setEdit(c); };
  const ok = () => {
    if (!f.nom.trim()) return setErr("Le nom du client est obligatoire.");
    const c: Client = { id: edit && edit !== "nouveau" ? edit.id : uid("cl"), nom: f.nom.trim(), type: f.type, telephone: f.telephone.replace(/\D/g, "").length >= 8 ? f.telephone.trim() : undefined, ville: f.ville.trim() || undefined, delaiPaiementJours: Math.max(0, Math.round(num(f.delai))) };
    modifierAgri(edit === "nouveau" ? "Client créé" : "Client modifié", c.nom, `${TYPES_CLIENT[c.type]} · paiement à ${c.delaiPaiementJours} jours`, (x, ag) => ({ ...x, agri: { ...ag, clients: edit === "nouveau" ? [...(ag.clients ?? []), c] : (ag.clients ?? []).map((y) => (y.id === c.id ? c : y)) } }));
    toast(edit === "nouveau" ? "Client enregistré." : "Client modifié."); setEdit(null);
  };
  return (
    <>
      <Panel titre={`Clients · ${nb(clients.length)}`} action={gerer && <button className="btn btn-primary btn-sm" onClick={() => ouvrir("nouveau")}><Plus />Nouveau client</button>}>
        {clients.length === 0 ? <Vide titre="Aucun client" texte="Enregistrez vos grossistes, bayam-sellam, coopératives et industriels, avec leur délai de paiement." /> : (
          <div className="scroll-x"><table className="data-table min-w-[860px]"><thead><tr><th>Client</th><th>Contact</th><th className="text-right">Délai de paiement</th><th className="text-right">CA {annee}</th><th className="text-right">Reste dû</th>{gerer && <th className="text-right">Action</th>}</tr></thead><tbody>
            {clients.map((c) => { const s = stats(c.id); return (
              <tr key={c.id}><td className="cellule-nom"><p className="font-semibold">{c.nom}</p><p className="text-xs text-muted-foreground">{TYPES_CLIENT[c.type]}</p></td><td className="text-sm">{c.ville ?? "—"}<p className="text-xs text-muted-foreground">{c.telephone ?? "pas de téléphone"}</p></td><td className="num">{c.delaiPaiementJours ? `${c.delaiPaiementJours} jours` : "Comptant"}</td><td className="num font-semibold">{fcfa(s.ca)}</td><td className="num">{fcfa(s.reste)}{s.echu > 0 && <p className="text-xs font-semibold text-destructive">dont {fcfa(s.echu)} échus</p>}</td>{gerer && <td><div className="flex justify-end"><button className="btn btn-ghost btn-sm" onClick={() => ouvrir(c)} aria-label={`Modifier ${c.nom}`}><Pencil />Modifier</button></div></td>}</tr>
            ); })}
          </tbody></table></div>
        )}
      </Panel>
      <Dialog ouvert={!!edit} fermer={() => setEdit(null)} icone={Users} titre={edit === "nouveau" ? "Nouveau client" : "Modifier le client"} sousTitre="Le délai de paiement fixe l'échéance de chaque vente à ce client."
        pied={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Annuler</button><button className="btn btn-primary" onClick={ok}>Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom ou raison sociale"><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></Field>
          <Field label="Type de client"><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as TypeClient })}>{Object.entries(TYPES_CLIENT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Téléphone"><input className="input tabular" inputMode="tel" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></Field>
          <Field label="Ville ou marché"><input className="input" value={f.ville} onChange={(e) => setF({ ...f, ville: e.target.value })} placeholder="Ex. : marché Mfoundi, Yaoundé" /></Field>
          <Field label="Délai de paiement (jours, 0 = comptant)"><input className="input tabular" inputMode="numeric" value={f.delai} onChange={(e) => setF({ ...f, delai: e.target.value })} /></Field>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </>
  );
}

// ═══════════════════════ CHIFFRE D'AFFAIRES ET RENTABILITÉ ═══════════════════════
function ChiffreAffaires() {
  const { d, moi, majEntreprise, lectureSeule } = useStore();
  const toast = useToast();
  const auj = aujourdhui();
  const [annee, setAnnee] = useState(auj.slice(0, 4));
  const [obj, setObj] = useState<string | null>(null);
  const ids = useMemo(() => (d && moi ? new Set(projetsVisibles(moi, d.projets).filter((p) => p.secteur === "AGRI").map((p) => p.id)) : new Set<string>()), [d, moi]);
  if (!d || !moi) return null;
  const moisAn = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}`);
  const parMois = caParMois(d, ids, moisAn);
  const ca = parMois.reduce((s, m) => s + m.ca, 0), kgV = parMois.reduce((s, m) => s + m.kg, 0);
  const objectif = d.entreprise.objectifsCA?.[annee];
  const enCours = annee === auj.slice(0, 4);
  const prorata = objectif ? (enCours ? objectif * ((Number(auj.slice(5, 7)) - 1 + Number(auj.slice(8, 10)) / 31) / 12) : objectif) : null;
  const clients = parClient(d, ids, annee, auj);
  const produits = parProduit(d, ids, annee);
  const prixPrevuGlobal = kgV ? produits.reduce((s, p) => s + (p.prixPrevu ?? 0) * p.kg, 0) / kgV : null;
  const ecartPrix = kgV && prixPrevuGlobal ? ((ca / kgV - prixPrevuGlobal) / prixPrevuGlobal) * 100 : null;
  const annees = [...new Set([auj.slice(0, 4), ...d.recettes.filter((r) => r.type === "vente").map((r) => r.date.slice(0, 4))])].sort().reverse();
  const voirMarge = peut.voirMarge(moi.role);
  const echu = clients.reduce((s, c) => s + c.echu, 0);
  return (
    <>
      <div className="filtres">
        <Field label="Année"><select className="select-field" value={annee} onChange={(e) => setAnnee(e.target.value)}>{annees.map((a) => <option key={a}>{a}</option>)}</select></Field>
        {moi.role === "dg" && !lectureSeule && <button className="btn btn-outline mb-0.5" onClick={() => setObj(objectif ? String(objectif) : "")}><Target />Objectif {annee}</button>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label={`Chiffre d'affaires ${annee}`} icone={TrendingUp} valeur={fcfa(ca)} sous={`${kg(kgV)} vendus`}
          detail={() => ({ colonnes: ["Mois", "Chiffre d'affaires", "Quantité vendue", "Prix moyen"], lignes: parMois.map((m) => [m.mois.slice(5) + "/" + m.mois.slice(0, 4), fcfa(m.ca), kg(m.kg), m.kg ? `${nb(m.ca / m.kg)} ${devise()}/kg` : "—"]), total: `Total ${fcfa(ca)} · ${kg(kgV)}` })} />
        <Metric label="Objectif" icone={Target} ton="accent" ligne="line-2" valeur={objectif ? <span className={prorata && ca < prorata ? "text-destructive" : "text-success"}>{pct((ca / objectif) * 100)}</span> : "—"} sous={objectif ? `${fcfa(ca)} sur ${fcfa(objectif)}${enCours && prorata ? ` · attendu à date : ${fcfa(prorata)}` : ""}` : "Objectif annuel non fixé par la direction"}
          detail={() => ({ colonnes: ["Élément", "Montant"], lignes: [["Objectif de l'année", objectif ? fcfa(objectif) : "Non fixé"], ["Attendu à ce jour (au prorata)", prorata ? fcfa(prorata) : "—"], ["Réalisé", fcfa(ca)], ["Reste à vendre", objectif ? fcfa(Math.max(0, objectif - ca)) : "—"]] })} />
        <Metric label="Prix moyen obtenu" icone={Coins} ton="chart-4" ligne="line-3" valeur={kgV ? `${nb(ca / kgV)} ${devise()}/kg` : "—"} sous={ecartPrix !== null ? <span className={ecartPrix < 0 ? "text-destructive" : "text-success"}>{ecartPrix > 0 ? "+" : ""}{pct(ecartPrix, 1)} par rapport au prix prévu</span> : "Pas encore de vente"}
          detail={() => ({ colonnes: ["Produit", "Quantité vendue", "Chiffre d'affaires", "Prix obtenu", "Prix prévu", "Écart"], vide: "Aucune vente.", lignes: produits.map((x) => [x.culture, kg(x.kg), fcfa(x.ca), x.prixKg ? `${nb(x.prixKg)} ${devise()}/kg` : "—", x.prixPrevu ? `${nb(x.prixPrevu)} ${devise()}/kg` : "—", x.ecartPct === null ? "—" : <span className={x.ecartPct < 0 ? "text-destructive font-semibold" : "text-success font-semibold"}>{x.ecartPct > 0 ? "+" : ""}{pct(x.ecartPct, 1)}</span>]) })} />
        <Metric label="Créances échues" icone={Scale} ton="primary" ligne="line-1" valeur={<span className={echu ? "text-destructive" : ""}>{fcfa(echu)}</span>} sous="Ventes non payées après l'échéance"
          detail={() => ({ texte: "Clients qui doivent de l'argent après l'échéance : à relancer.", colonnes: ["Client", "Type", "Téléphone", "Vendu", "Reste dû", "Échu"], vide: "Aucune créance échue.", lignes: clients.filter((c) => c.echu > 0).sort((a, b) => b.echu - a.echu).map((c) => { const t = (d.agri?.clients ?? []).find((x) => x.id === c.cle)?.telephone; return [c.nom, c.type ?? "—", t ? <Tel n={t} /> : "—", fcfa(c.ca), fcfa(c.reste), <b className="text-destructive">{fcfa(c.echu)}</b>]; }) })} />
      </div>
      <Panel titre={`Chiffre d'affaires mois par mois · ${annee}`}><div className="p-5"><Colonnes points={parMois.map((m, i) => ({ label: MOIS[i], valeur: m.ca, titre: `${MOIS[i]} ${annee} : ${fcfa(m.ca)} · ${kg(m.kg)}` }))} /></div></Panel>
      <Panel titre="Par client : chiffre d'affaires, encaissement et rentabilité">
        {clients.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucune vente sur cette année.</p> : (
          <div className="scroll-x"><table className="data-table min-w-[980px]"><thead><tr><th>Client</th><th className="text-right">Chiffre d'affaires</th><th className="text-right">Quantité</th><th className="text-right">Prix moyen</th><th className="text-right">Reste dû</th><th className="text-right">Pertes en transport</th>{voirMarge && <th className="text-right">Marge estimée</th>}</tr></thead><tbody>
            {clients.map((c) => (
              <tr key={c.cle}>
                <td className="cellule-nom"><p className="font-semibold">{c.nom}</p><p className="text-xs text-muted-foreground">{c.type ?? "ventes sans client renseigné"}{c.livraisons ? ` · ${c.livraisons} livraison${c.livraisons > 1 ? "s" : ""}${c.retards ? `, ${c.retards} en retard` : ""}` : ""}</p></td>
                <td className="num font-semibold">{fcfa(c.ca)}<p className="text-xs font-normal text-muted-foreground">{ca ? pct((c.ca / ca) * 100) : "—"} du total</p></td>
                <td className="num">{kg(c.kg)}</td>
                <td className="num">{c.prixKg ? `${nb(c.prixKg)} ${devise()}/kg` : "—"}</td>
                <td className="num">{fcfa(c.reste)}{c.echu > 0 && <p className="text-xs font-semibold text-destructive">{fcfa(c.echu)} échus</p>}</td>
                <td className="num">{c.pertesKg ? kg(c.pertesKg) : "—"}</td>
                {voirMarge && <td className={`num font-semibold ${c.marge !== null && c.marge < 0 ? "text-destructive" : "text-success"}`}>{c.marge === null ? "—" : fcfa(c.marge)}{c.marge !== null && c.ca > 0 && <p className="text-xs font-normal text-muted-foreground">{pct((c.marge / c.ca) * 100)} du CA</p>}</td>}
              </tr>
            ))}
          </tbody></table></div>
        )}
        {voirMarge && <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Marge estimée = chiffre d'affaires du client − quantités vendues × coût de revient complet au kilo de la campagne d'origine (comptabilité analytique).</p>}
      </Panel>
      <Panel titre="Par produit : prix obtenu et prix prévu">
        {produits.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aucune vente sur cette année.</p> : (
          <div className="scroll-x"><table className="data-table min-w-[720px]"><thead><tr><th>Produit</th><th className="text-right">Chiffre d'affaires</th><th className="text-right">Quantité</th><th className="text-right">Prix obtenu</th><th className="text-right">Prix prévu</th><th className="text-right">Écart</th></tr></thead><tbody>
            {produits.map((p) => <tr key={p.culture}><td className="font-semibold">{p.culture}</td><td className="num font-semibold">{fcfa(p.ca)}</td><td className="num">{kg(p.kg)}</td><td className="num">{p.prixKg ? `${nb(p.prixKg)} ${devise()}/kg` : "—"}</td><td className="num">{p.prixPrevu ? `${nb(p.prixPrevu)} ${devise()}/kg` : "—"}</td><td className={`num font-semibold ${p.ecartPct !== null && p.ecartPct < 0 ? "text-destructive" : "text-success"}`}>{p.ecartPct === null ? "—" : `${p.ecartPct > 0 ? "+" : ""}${pct(p.ecartPct, 1)}`}</td></tr>)}
          </tbody></table></div>
        )}
      </Panel>
      <Dialog ouvert={obj !== null} fermer={() => setObj(null)} icone={Target} titre={`Objectif de chiffre d'affaires ${annee}`} sousTitre="Il sert de repère : le chiffre d'affaires réalisé est comparé à ce qui était attendu à la date du jour."
        pied={<><button className="btn btn-outline" onClick={() => setObj(null)}>Annuler</button><button className="btn btn-primary" onClick={() => { const m = num(obj ?? ""); if (m <= 0) return; majEntreprise({ objectifsCA: { ...(d.entreprise.objectifsCA ?? {}), [annee]: m } }); toast("Objectif enregistré."); setObj(null); }}>Enregistrer</button></>}>
        <Field label={`Montant (${devise()})`}><input className="input tabular" inputMode="numeric" value={obj ?? ""} onChange={(e) => setObj(e.target.value)} /></Field>
      </Dialog>
    </>
  );
}
