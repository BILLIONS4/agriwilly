// Modules propres aux profils Agriculture : main-d'œuvre, magasin, cahier de culture, rapports
import { useCoucheRetour } from "@/lib/router";
import { Avatar, ChoixPhotoProfil } from "@/components/avatar";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { travauxDe, unitesDe } from "@/lib/filiere";
import { createPortal } from "react-dom";
import { PackageCheck, ClipboardList, ShieldCheck, Siren, HeartPulse, Camera, Users, UsersRound, Clock, Pencil, Trash2, Lock, MapPin, Crosshair, UserPlus, Check, MessageCircle, Wallet, Handshake, ClipboardCheck, Package, PackagePlus, PackageMinus, AlertTriangle, CloudRain, Bug, SprayCan, Stethoscope, Eye, NotebookPen, FileText, Printer, Store, Landmark, Building2, Plus, Tractor, Wheat } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut, projetsVisibles, nomRole } from "@/lib/perm";
import { aujourdhui, dateFr, fcfa, kg, pct, devise, regles } from "@/lib/calc";
import { InventairePhysique } from "@/pages/Inventaire";
import { SortiesParcelles } from "@/pages/Intrants";
import { Avances, Accidents, DeclarerAccident, FeuilleEmargement, RecuASigner, aTelephone } from "@/pages/Personnel";
import { pointDansPolygone, distanceParcelle, centre } from "@/lib/foncier";
import { sha256 } from "@/lib/sceau";
import { compresserPhoto } from "@/lib/photo";
import { enArret, heuresDuJour, HEURES_MAX_JOUR, DISTANCE_MAX_M, ajouterJours, ecartJours, avancesARetenir, avancesOuvrier, resteAvance, retenir } from "@/lib/terrain";
import { Plan } from "@/pages/Carte";
import { Dialog, Field, Metric, Panel, Tel, Vide, useToast } from "@/components/ui";
import type { Incident, StatutIncident, Donnees, DonneesAgri, ModePaie, CategorieOuvrier, Ouvrier, Equipe, Bareme, Pointage, Contrat, Article, MouvementStock, NoteCulture, TypeNote, Projet, Depense, Paiement } from "@/lib/types";

const nb = (n: number) => n.toLocaleString("fr-FR");
const MODES: Record<ModePaie, [string, string]> = { jour: ["À la journée", "jour"], tache: ["À la tâche", "tâche"], sac: ["Au sac", "sac"], heure: ["À l'heure", "heure"] };
const pluriel = (n: number, mot: string) => `${nb(n)} ${mot}${n > 1 && !mot.endsWith("s") ? "s" : ""}`;
/** « 4 sacs », « 3 litres », « 1 kg » */
const qu = (q: number, unite: string) => `${nb(q)} ${q > 1 && !/(s|kg|x)$/.test(unite) ? unite + "s" : unite}`;
export const lienWhatsApp = (tel: string, texte: string) => `https://wa.me/${tel.replace(/\D/g, "")}?text=${encodeURIComponent(texte)}`;
const vide = (): DonneesAgri => ({ ouvriers: [], pointages: [], contrats: [], articles: [], mouvements: [], cahier: [] });

export function useAgri() {
  const s = useStore();
  const { d, moi } = s;
  const a = d?.agri ?? vide();
  const projets = d && moi ? projetsVisibles(moi, d.projets) : [];
  const vis = new Set(projets.map((p) => p.id));
  const parcelles = projets.flatMap((p) => p.unites.map((u) => ({ p, u, cle: `${p.id}|${u.id}`, nom: `${u.nom} — ${p.nom}` })));
  const nomParcelle = (pid: string, uid2: string) => { const p = d?.projets.find((x) => x.id === pid); const u = p?.unites.find((x) => x.id === uid2); return u ? `${u.nom} — ${p!.nom}` : "—"; };
  const nomUser = (id: string) => d?.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  return { ...s, a, projets, vis, parcelles, nomParcelle, nomUser };
}

function Onglets<T extends string>({ liste, val, set }: { liste: [T, string][]; val: T; set: (v: T) => void }) {
  return <div className="tabs">{liste.map(([k, l]) => <button key={k} className={`tab ${val === k ? "is-active" : ""}`} onClick={() => set(k)}>{l}</button>)}</div>;
}
function Entete({ sur, titre, texte, action }: { sur: string; titre: string; texte: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="eyebrow">{sur}</p><h1 className="mt-2 text-2xl font-bold md:text-3xl">{titre}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{texte}</p></div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
export const SelectParcelle = ({ parcelles, val, set }: { parcelles: ReturnType<typeof useAgri>["parcelles"]; val: string; set: (v: string) => void }) => (
  <select className="input" value={val} onChange={(e) => set(e.target.value)}><option value="">Choisir</option>{parcelles.map((x) => <option key={x.cle} value={x.cle}>{x.nom}</option>)}</select>
);
/** Dépense générée par un paiement de main-d'œuvre : elle suit le circuit normal de validation */
const depensePaie = (_x: Donnees, auteurId: string, projetId: string, uniteId: string, libelle: string, fournisseur: string, montant: number, paiement: Paiement, poste: Depense["poste"] = "main_oeuvre"): Depense =>
  ({ id: uid("d"), projetId, uniteId, poste, libelle, fournisseur, montant, date: aujourdhui(), paiement, auteurId, statut: "en_attente", validations: [], creeLe: new Date().toISOString() });

// ═══════════════════════ MAIN-D'ŒUVRE ═══════════════════════
export const CATEGORIES: Record<CategorieOuvrier, string> = { permanent: "Permanent", journalier: "Journalier", tacheron: "Tâcheron" };
export const categorie = (o: Ouvrier): CategorieOuvrier => o.categorie ?? (o.mode === "tache" || o.mode === "sac" ? "tacheron" : "journalier");
/** Heures effectives d'un pointage : saisies, sinon déduites (8 h par jour, l'heure elle-même) */
const heuresDe = (p: Pointage, o?: Ouvrier) => p.heures ?? (o?.mode === "jour" ? p.quantite * 8 : o?.mode === "heure" ? p.quantite : 0);

export function MainOeuvre() {
  const g = useAgri();
  const vacants = (g.a.accidents ?? []).filter((x) => !x.reprise && !x.remplacant);
  const [onglet, setOnglet] = useState<"journaliers" | "avances" | "accidents" | "equipes" | "prestataires">("journaliers");
  const [accident, setAccident] = useState(() => { const v = sessionStorage.getItem("ppm-accident") === "1"; sessionStorage.removeItem("ppm-accident"); return v; });
  if (!g.d || !g.moi) return null;
  const nbAcc = (g.a.accidents ?? []).filter((x) => !x.reprise || !x.cnps).length;
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Exploitation · acteurs du champ" titre="Main-d'œuvre" texte="Permanents, journaliers et tâcherons répartis en équipes et affectés aux parcelles. Le chef d'équipe pointe chaque personne sur la parcelle, photo à l'appui ; la paie se calcule seule à partir du barème, avances déduites. En cas d'accident, le pointage de la victime s'arrête et un remplaçant est demandé."
        action={peut.declarerAccident(g.moi.role) && !g.lectureSeule && <button className="btn btn-danger" onClick={() => setAccident(true)}><Siren />Déclarer un accident</button>} />
      <Onglets liste={[["journaliers", "Pointage et paie"], ["avances", "Avances"], ["accidents", nbAcc ? `Accidents du travail (${nbAcc})` : "Accidents du travail"], ["equipes", "Équipes et barème"], ["prestataires", "Prestataires au forfait"]]} val={onglet} set={setOnglet} />
      {vacants.length > 0 && onglet !== "accidents" && (
        <button className="flex w-full items-center gap-3 rounded-lg border border-[color-mix(in_oklch,var(--destructive)_40%,var(--border))] bg-[color-mix(in_oklch,var(--destructive)_7%,var(--card))] px-4 py-3 text-left text-sm leading-6 text-destructive" onClick={() => setOnglet("accidents")}>
          <Siren size={18} className="shrink-0" /><span className="min-w-0 flex-1"><b>{vacants.length > 1 ? `${vacants.length} postes vacants` : "Poste vacant"} après accident :</b> {vacants.map((x) => `${g.a.ouvriers.find((o) => o.id === x.ouvrierId)?.nom} (${g.nomParcelle(x.projetId, x.uniteId)})`).join(", ")}. Un remplaçant doit être envoyé.</span><span className="shrink-0 font-semibold underline-offset-2 hover:underline">Voir</span>
        </button>
      )}
      {onglet === "journaliers" ? <Journaliers g={g} /> : onglet === "avances" ? <Avances g={g} /> : onglet === "accidents" ? <Accidents g={g} declarer={() => setAccident(true)} /> : onglet === "equipes" ? <Equipes g={g} /> : <Prestataires g={g} />}
      <DeclarerAccident ouvert={accident} fermer={() => setAccident(false)} g={g} />
    </div>
  );
}

function Journaliers({ g }: { g: ReturnType<typeof useAgri> }) {
  const { d, moi, a, vis, nomParcelle, lectureSeule, modifierAgri } = g;
  const toast = useToast();
  const [pointer, setPointer] = useState(false);
  const [nouvel, setNouvel] = useState(false);
  const [payer, setPayer] = useState<string | null>(null);
  const [voirPhoto, setVoirPhoto] = useState<string | null>(null);
  useCoucheRetour(!!voirPhoto, () => setVoirPhoto(null));
  const [photoO, setPhotoO] = useState<{ id: string; photo?: string } | null>(null);
  const [emargement, setEmargement] = useState(false);
  const [releve, setReleve] = useState<string | null>(null);
  if (!d || !moi) return null;
  const r = moi.role;
  const pts = a.pointages.filter((p) => vis.has(p.projetId)).sort((x, y) => (x.date < y.date ? 1 : -1));
  const ouvrier = (id: string) => a.ouvriers.find((o) => o.id === id);
  const aPayer = (oid: string) => pts.filter((p) => p.ouvrierId === oid && p.statut === "validee" && !p.payeLe && p.montant > 0);
  const attente = pts.filter((p) => p.statut === "en_attente");
  const du = pts.filter((p) => p.statut === "validee" && !p.payeLe).reduce((s, p) => s + p.montant, 0);
  const mois = aujourdhui().slice(0, 7);
  const ptsMois = pts.filter((p) => p.date.startsWith(mois));
  const heuresMois = ptsMois.reduce((s, p) => s + heuresDe(p, ouvrier(p.ouvrierId)), 0);
  const ouvriers = a.ouvriers.filter((o) => o.actif);
  const parCat = (c: CategorieOuvrier) => ouvriers.filter((o) => categorie(o) === c).length;
  const permanents = ouvriers.filter((o) => categorie(o) === "permanent" && pts.some((p) => p.ouvrierId === o.id));
  const nomEquipe = (id?: string) => (a.equipes ?? []).find((e) => e.id === id)?.nom;
  const gerePhotos = !lectureSeule && (peut.pointer(r) || peut.validerTravail(r) || peut.gererEquipes(r));
  const av = (o: Ouvrier) => gerePhotos
    ? <button type="button" className="users-avatar-bouton" onClick={() => setPhotoO({ id: o.id, photo: o.photo })} title={o.photo ? "Changer la photo" : "Ajouter une photo"} aria-label={`Photo de ${o.nom}`}><Avatar nom={o.nom} photo={o.photo} className="users-avatar" /></button>
    : <Avatar nom={o.nom} photo={o.photo} className="users-avatar" />;
  const enregistrerPhoto = () => {
    if (!photoO) return;
    const o = ouvrier(photoO.id);
    if (!o || (o.photo ?? "") === (photoO.photo ?? "")) { setPhotoO(null); return; }
    modifierAgri(!o.photo ? "Photo de la personne ajoutée" : photoO.photo ? "Photo de la personne changée" : "Photo de la personne retirée", o.nom, CATEGORIES[categorie(o)],
      (x, ag) => ({ ...x, agri: { ...ag, ouvriers: ag.ouvriers.map((y) => (y.id === o.id ? { ...y, photo: photoO.photo } : y)) } }));
    toast("Photo enregistrée."); setPhotoO(null);
  };
  const valider = (p: Pointage) => modifierAgri("Pointage validé", ouvrier(p.ouvrierId)?.nom ?? "", `${p.travail} · ${fcfa(p.montant)}`, (x, ag) => ({ ...x, agri: { ...ag, pointages: ag.pointages.map((y) => (y.id === p.id ? { ...y, statut: "validee", validePar: moi.id } : y)) } }));
  const message = (oid: string) => {
    const o = ouvrier(oid)!;
    const l = aPayer(oid);
    const q = l.reduce((s, p) => s + p.quantite, 0);
    const m = l.reduce((s, p) => s + p.montant, 0);
    const quoi = o.mode === "sac" ? `tu as récolté ${pluriel(q, "sac")}` : o.mode === "tache" ? `tu as fait ${pluriel(q, "tâche")}` : o.mode === "heure" ? `tu as travaillé ${pluriel(q, "heure")}` : `tu as travaillé ${pluriel(q, "jour")}`;
    const av = avancesARetenir(d, oid), ret = Math.min(av, m);
    const avTxt = ret > 0 ? ` Avances déjà reçues : ${avancesOuvrier(d, oid).filter((x) => resteAvance(x) > 0).map((x) => `${fcfa(resteAvance(x))} le ${dateFr(x.date)}`).join(", ")}. Reste à te payer : ${fcfa(m - ret)}.${av > ret ? ` Il restera ${fcfa(av - ret)} d'avance à retenir sur la prochaine paie.` : ""}` : "";
    return `Bonjour ${o.nom.split(" ")[0]}, ${d.entreprise.nom} : ${quoi} = ${fcfa(m)}.${avTxt} Merci pour ton travail.`;
  };
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Personnel actif" icone={Users} valeur={nb(ouvriers.length)} sous={`${nb(parCat("permanent"))} permanents · ${nb(parCat("journalier"))} journaliers · ${nb(parCat("tacheron"))} tâcherons`}
          detail={() => ({ texte: "Toutes les personnes actives de l'exploitation, avec leur téléphone, leur équipe et leur mode de paie.", colonnes: ["Nom", "Téléphone", "Catégorie", "Équipe", "Travail", "Paie", "Dernier pointage"],
            lignes: [...ouvriers].sort((x, y) => x.nom.localeCompare(y.nom)).map((o) => { const der = pts.find((p) => p.ouvrierId === o.id); return [<span className="inline-flex items-center gap-2.5">{av(o)}{o.nom}</span>, <Tel n={o.telephone} />, { permanent: "Permanent", journalier: "Journalier", tacheron: "Tâcheron" }[categorie(o)], nomEquipe(o.equipeId) ?? "—", o.travail, o.salaireMensuel ? `${fcfa(o.salaireMensuel)} par mois` : `${fcfa(o.tarif)} ${MODES[o.mode][0].toLowerCase()}`, der ? `${dateFr(der.date)} · ${nomParcelle(der.projetId, der.uniteId)}` : "Aucun"]; }) })} />
        <Metric label="Montant dû aux journaliers" icone={Wallet} ton="accent" ligne="line-2" valeur={fcfa(du)} sous="Travail validé, pas encore payé"
          detail={() => { const l = [...new Set(pts.filter((p) => p.statut === "validee" && !p.payeLe && p.montant > 0).map((p) => p.ouvrierId))].map((oid) => ({ o: ouvrier(oid), ps: aPayer(oid) })).sort((x, y) => y.ps.reduce((s, p) => s + p.montant, 0) - x.ps.reduce((s, p) => s + p.montant, 0));
            return { texte: "Chaque personne à payer : travail validé par le chef d'exploitation ou le contrôleur, pas encore réglé.", colonnes: ["Nom", "Téléphone", "Travail validé", "Du", "Au", "Montant dû"],
              lignes: l.map(({ o, ps }) => [o?.nom ?? "—", <Tel n={o?.telephone} />, o ? pluriel(ps.reduce((s, p) => s + p.quantite, 0), MODES[o.mode][1]) : "", dateFr(ps.map((p) => p.date).sort()[0]), dateFr(ps.map((p) => p.date).sort().pop()!), <b className="tabular">{fcfa(ps.reduce((s, p) => s + p.montant, 0))}</b>]), total: `Total ${fcfa(du)}` }; }} />
        <Metric label="Pointages à valider" icone={ClipboardCheck} ton="chart-4" ligne="line-3" valeur={<span className={attente.length ? "text-destructive" : ""}>{nb(attente.length)}</span>} sous="Par le chef d'exploitation ou le contrôleur"
          detail={() => ({ texte: "Pointages déclarés par les chefs d'équipe, en attente de validation.", colonnes: ["Ouvrier", "Téléphone", "Date", "Parcelle", "Travail", "Quantité", "Montant", "Pointé par"], vide: "Aucun pointage en attente.",
            lignes: attente.map((p) => { const o = ouvrier(p.ouvrierId); return [o?.nom ?? "—", <Tel n={o?.telephone} />, dateFr(p.date), nomParcelle(p.projetId, p.uniteId), p.travail, o?.mode === "heure" ? `${nb(p.quantite)} h` : pluriel(p.quantite, MODES[o?.mode ?? "jour"][1]), fcfa(p.montant), g.nomUser(p.auteurId)]; }) })} />
        <Metric label="Heures effectives ce mois" icone={Clock} ton="success" ligne="line-1" valeur={`${nb(Math.round(heuresMois))} h`} sous={`${nb(ptsMois.length)} pointages nominatifs`}
          detail={() => ({ texte: "Heures travaillées ce mois, par personne.", colonnes: ["Nom", "Téléphone", "Heures", "Pointages", "Parcelles", "Montant"],
            lignes: [...new Set(ptsMois.map((p) => p.ouvrierId))].map((oid) => { const o = ouvrier(oid); const l = ptsMois.filter((p) => p.ouvrierId === oid); return { h: l.reduce((s, p) => s + heuresDe(p, o), 0), row: [o?.nom ?? "—", <Tel n={o?.telephone} />, `${nb(Math.round(l.reduce((s, p) => s + heuresDe(p, o), 0)))} h`, nb(l.length), [...new Set(l.map((p) => nomParcelle(p.projetId, p.uniteId)))].join(", "), fcfa(l.reduce((s, p) => s + p.montant, 0))] }; }).sort((x, y) => y.h - x.h).map((x) => x.row) })} />
      </div>
      {!lectureSeule && (peut.pointer(r) || peut.validerTravail(r) || peut.gererEquipes(r)) && (
        <div className="flex flex-wrap gap-2">
          {peut.pointer(r) && <button className="btn btn-primary" onClick={() => setPointer(true)} disabled={!ouvriers.length}><ClipboardCheck />Pointer la journée</button>}
          {(peut.pointer(r) || peut.validerTravail(r) || peut.gererEquipes(r)) && <button className="btn btn-outline" onClick={() => setEmargement(true)}><Printer />Feuille d'émargement</button>}
          <button className="btn btn-outline" onClick={() => setNouvel(true)}><UserPlus />Nouvelle personne</button>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel titre={`Pointages · ${nb(pts.length)}`}>
          {pts.length === 0 ? <Vide titre="Aucun pointage" texte="Le chef d'équipe pointe chaque jour les personnes présentes sur ses parcelles." /> : (
            <div className="scroll-x"><table className="data-table min-w-[820px]"><thead><tr><th>Date</th><th>Personne</th><th>Parcelle · travail</th><th>Quantité</th><th>Statut</th><th>Montant</th></tr></thead><tbody>
              {pts.slice(0, 60).map((p) => {
                const o = ouvrier(p.ouvrierId);
                const h = heuresDe(p, o);
                return (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap text-sm tabular">{dateFr(p.date)}{p.arrivee && <p className="text-xs text-muted-foreground">{p.arrivee}–{p.depart}</p>}{p.photo && <button className="mt-1 flex items-center gap-1 text-xs font-semibold text-primary" onClick={() => setVoirPhoto(p.photo!)}><Camera size={12} />{p.preuve === "emargement" ? "Émargement" : "Photo"}</button>}{p.arrivee && <p className="text-xs text-muted-foreground">{p.geo ? (p.precisionGps && p.precisionGps > 100 ? `GPS imprécis (±${p.precisionGps} m)` : `GPS${p.precisionGps ? ` ±${p.precisionGps} m` : ""}`) : "sans position"}</p>}</td>
                    <td><p className="font-semibold">{o?.nom}</p><p className="text-xs text-muted-foreground">{o ? CATEGORIES[categorie(o)] : ""}{nomEquipe(p.equipeId ?? o?.equipeId) ? ` · ${nomEquipe(p.equipeId ?? o?.equipeId)}` : ""}</p></td>
                    <td className="text-sm">{nomParcelle(p.projetId, p.uniteId)}<p className="text-xs text-muted-foreground">{p.travail}</p></td>
                    <td className="whitespace-nowrap text-sm tabular">{o?.mode === "heure" ? `${nb(p.quantite)} h` : pluriel(p.quantite, MODES[o?.mode ?? "jour"][1])}{o?.mode !== "heure" && h > 0 && <p className="text-xs text-muted-foreground">{nb(h)} h effectives</p>}</td>
                    <td>{p.payeLe ? <span className="tag tag-ok">Payé</span> : p.statut === "validee" ? <span className="tag">Validé</span> : <span className="tag tag-attente">À valider</span>}{p.horsParcelle && <span className="tag tag-rejet mt-1" title={`Téléphone à plus de ${DISTANCE_MAX_M} m de la parcelle`}>Hors parcelle</span>}{p.noteAccident && <span className="tag tag-rejet mt-1" title={p.noteAccident}>Accident</span>}</td>
                    <td><p className="font-semibold tabular">{o && categorie(o) === "permanent" ? <span className="text-xs font-normal text-muted-foreground">Salaire mensuel</span> : fcfa(p.montant)}</p>{p.statut === "en_attente" && peut.validerTravail(r) && !lectureSeule && p.auteurId !== moi.id && <button className="btn btn-success btn-sm mt-2" onClick={() => { valider(p); toast("Pointage validé."); }}><Check />Valider</button>}</td>
                  </tr>
                );
              })}
            </tbody></table></div>
          )}
        </Panel>
        <div className="space-y-6">
          <Panel titre="Paie à verser">
            {ouvriers.filter((o) => aPayer(o.id).length).length === 0 ? <Vide titre="Rien à payer" texte="Les montants apparaissent ici dès que le travail est validé." /> : ouvriers.filter((o) => aPayer(o.id).length).map((o) => {
              const l = aPayer(o.id);
              return (
                <div key={o.id} className="alert-row items-center">
                  {av(o)}
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{o.nom}</p><p className="text-xs leading-5 text-muted-foreground">{pluriel(l.reduce((s, p) => s + p.quantite, 0), MODES[o.mode][1])} · {fcfa(l.reduce((s, p) => s + p.montant, 0))}{avancesARetenir(d, o.id) > 0 && <> · avance <b className="text-destructive">−{fcfa(Math.min(avancesARetenir(d, o.id), l.reduce((s, p) => s + p.montant, 0)))}</b> · net <b className="text-foreground">{fcfa(Math.max(0, l.reduce((s, p) => s + p.montant, 0) - avancesARetenir(d, o.id)))}</b></>}</p></div>
                  <div className="flex shrink-0 gap-2">
                    {aTelephone(o.telephone) ? <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href={lienWhatsApp(o.telephone, message(o.id))} title={message(o.id)}><MessageCircle />Relevé</a> : <button className="btn btn-ghost btn-sm" onClick={() => setReleve(o.id)} title="Pas de téléphone : relevé imprimé à signer"><Printer />Relevé à signer</button>}
                    {peut.payer(r) && !lectureSeule && <button className="btn btn-outline btn-sm" onClick={() => setPayer(o.id)}><Wallet />Payer</button>}
                  </div>
                </div>
              );
            })}
            <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Le relevé WhatsApp montre au journalier son travail et sa paie, rien d'autre. Chaque paie devient une dépense « main-d'œuvre » de la parcelle, à valider.</p>
          </Panel>
          {permanents.length > 0 && (
            <Panel titre="Permanents : salaire ventilé par heures">
              {permanents.map((o) => {
                const l = ptsMois.filter((p) => p.ouvrierId === o.id && p.statut === "validee");
                const h = l.reduce((s, p) => s + heuresDe(p, o), 0);
                const nbParc = new Set(l.map((p) => `${p.projetId}|${p.uniteId}`)).size;
                return (
                  <div key={o.id} className="alert-row items-center">
                    {av(o)}
                    <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{o.nom}</p><p className="text-xs leading-5 text-muted-foreground">{nomEquipe(o.equipeId) ?? "Sans équipe"} · {fcfa(o.salaireMensuel ?? 0)} par mois</p></div>
                    <span className="shrink-0 text-right text-xs leading-5 text-muted-foreground"><b className="block text-sm text-foreground tabular">{nb(h)} h ce mois</b>sur {pluriel(nbParc, "parcelle")}</span>
                  </div>
                );
              })}
              <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Le salaire des permanents est payé par la comptabilité ; il est réparti sur les parcelles au prorata des heures pointées et validées, dans la comptabilité analytique.</p>
            </Panel>
          )}
        </div>
      </div>

      {voirPhoto && createPortal(<div className="dialog-backdrop" onClick={() => setVoirPhoto(null)}><img src={voirPhoto} alt="Équipe présente au pointage" className="max-h-[85dvh] max-w-full rounded-xl bg-white shadow-2xl" /></div>, document.body)}
      <DialogPointage ouvert={pointer} fermer={() => setPointer(false)} g={g} />
      <FeuilleEmargement ouvert={emargement} fermer={() => setEmargement(false)} g={g} />
      {releve && (() => { const o = a.ouvriers.find((x) => x.id === releve)!; const l = aPayer(o.id); const brut = l.reduce((s, p) => s + p.montant, 0), ret = Math.min(avancesARetenir(d, o.id), brut); return (
        <RecuASigner ouvert fermer={() => setReleve(null)} titre={`Relevé de travail et de paie · ${o.nom}`} entreprise={d.entreprise.nom} lignes={[
          ["Travail validé", `${pluriel(l.reduce((s, p) => s + p.quantite, 0), MODES[o.mode][1])} du ${dateFr(l.map((p) => p.date).sort()[0])} au ${dateFr(l.map((p) => p.date).sort().pop()!)}`],
          ["Montant brut", fcfa(brut)], ["Avances déjà reçues, retenues", `− ${fcfa(ret)}`], ["Net à percevoir", fcfa(brut - ret)],
        ]} mention="L'ouvrier reconnaît avoir pris connaissance de son relevé de travail et des avances déjà perçues. À conserver avec la paie." />
      ); })()}
      <DialogOuvrier ouvert={nouvel} fermer={() => setNouvel(false)} g={g} />
      <Dialog ouvert={!!photoO} fermer={() => setPhotoO(null)} icone={Camera} titre={`Photo de ${ouvrier(photoO?.id ?? "")?.nom ?? ""}`} sousTitre="Pour reconnaître la personne au pointage et sur la feuille d'émargement. La photo est réduite avant d'être enregistrée."
        pied={<><button className="btn btn-outline" onClick={() => setPhotoO(null)}>Annuler</button><button className="btn btn-primary" onClick={enregistrerPhoto}>Enregistrer</button></>}>
        {photoO && <ChoixPhotoProfil nom={ouvrier(photoO.id)?.nom ?? ""} photo={photoO.photo} changer={(p) => setPhotoO({ ...photoO, photo: p })} />}
      </Dialog>
      <Dialog ouvert={!!payer} fermer={() => setPayer(null)} icone={Wallet} titre={`Payer ${a.ouvriers.find((o) => o.id === payer)?.nom ?? ""}`} sousTitre="La paie est enregistrée comme dépense main-d'œuvre de chaque parcelle concernée, en attente de validation."
        pied={<><button className="btn btn-outline" onClick={() => setPayer(null)}>Annuler</button>{(["mobile_money", "especes"] as Paiement[]).map((m) => <button key={m} className={`btn ${m === "mobile_money" ? "btn-primary" : "btn-outline"}`} onClick={() => {
          const o = a.ouvriers.find((x) => x.id === payer)!; const l = aPayer(o.id);
          const brut = l.reduce((s, p) => s + p.montant, 0), retenue = Math.min(avancesARetenir(d, o.id), brut);
          modifierAgri("Paie journalier", o.nom, `Brut ${fcfa(brut)}${retenue ? ` · avance retenue ${fcfa(retenue)} · versé ${fcfa(brut - retenue)}` : ""} · ${m === "mobile_money" ? "Mobile money" : "Espèces"}`, (x, ag) => {
            const groupes = new Map<string, Pointage[]>();
            l.forEach((p) => groupes.set(`${p.projetId}|${p.uniteId}`, [...(groupes.get(`${p.projetId}|${p.uniteId}`) ?? []), p]));
            let aRetenir = retenue;
            const deps = [...groupes.entries()].map(([k, ps]) => {
              const [pid, unid] = k.split("|"); const montant = ps.reduce((s, p) => s + p.montant, 0);
              const dep = depensePaie(x, moi.id, pid, unid, `Paie journalier – ${o.nom} (${pluriel(ps.reduce((s, p) => s + p.quantite, 0), MODES[o.mode][1])})`, o.nom, montant, m);
              const ded = Math.min(aRetenir, montant); aRetenir -= ded;
              return ded > 0 ? { ...dep, regle: montant - ded, avanceDeduite: ded } : dep;
            });
            const ids = new Set(l.map((p) => p.id));
            return { ...x, depenses: [...deps, ...x.depenses], agri: { ...ag, avances: retenue ? retenir(ag.avances ?? [], o.id, retenue, moi.id, new Date().toISOString()) : ag.avances, pointages: ag.pointages.map((p) => (ids.has(p.id) ? { ...p, payeLe: aujourdhui() } : p)) } };
          });
          setPayer(null); toast(retenue ? `Paie enregistrée : ${fcfa(retenue)} d'avance retenue, ${fcfa(brut - retenue)} versés.` : "Paie enregistrée : dépense créée, en attente de validation.");
        }}>{m === "mobile_money" ? "Payé par mobile money" : "Payé en espèces"}</button>)}</>}>
        {payer && (() => {
          const brut = aPayer(payer).reduce((s, p) => s + p.montant, 0), av = avancesARetenir(d, payer), ret = Math.min(av, brut);
          return <>
            <table className="data-table mb-4"><tbody>
              <tr><td>Travail validé (brut)</td><td className="num font-semibold">{fcfa(brut)}</td></tr>
              <tr><td>Avances déjà versées, retenues</td><td className="num text-destructive">−{fcfa(ret)}</td></tr>
              <tr><td className="font-semibold">Net à verser aujourd'hui</td><td className="num font-bold">{fcfa(brut - ret)}</td></tr>
              {av > ret && <tr><td>Avance restant à retenir sur la prochaine paie</td><td className="num">{fcfa(av - ret)}</td></tr>}
            </tbody></table>
            <p className="text-sm leading-6 text-muted-foreground">Relevé envoyé à l'ouvrier : « {message(payer)} »</p>
          </>;
        })()}
      </Dialog>
    </>
  );
}

/** Pointage nominatif par équipe : à la tâche (barème) ou au temps, avec les heures effectives ; paie calculée.
 *  Rigueur : photo de l'équipe et position du téléphone, heures d'arrivée et de départ, pas de double pointage,
 *  pas plus de 12 heures par jour, ouvriers en arrêt (accident) exclus. */
function DialogPointage({ ouvert, fermer, g }: { ouvert: boolean; fermer: () => void; g: ReturnType<typeof useAgri> }) {
  const { d, a, moi, parcelles, modifierAgri } = g;
  const toast = useToast();
  const equipes = (a.equipes ?? []).filter((e) => e.actif);
  const bareme = a.bareme ?? [];
  const miennes = equipes.filter((e) => e.chefId === moi?.id);
  const [date, setDate] = useState(aujourdhui());
  const [equipe, setEquipe] = useState(miennes[0]?.id ?? "");
  const [parc, setParc] = useState("");
  const [tache, setTache] = useState("");
  const [travail, setTravail] = useState("");
  const [horaire, setHoraire] = useState({ arrivee: "07:00", depart: "15:00" });
  const [photo, setPhoto] = useState("");
  const [preuve, setPreuve] = useState<"photo" | "emargement">("photo");
  const [occupe, setOccupe] = useState(false);
  const [qte, setQte] = useState<Record<string, string>>({});
  const [hrs, setHrs] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  if (!moi || !d) return null;
  const eq = equipes.find((e) => e.id === equipe);
  const b = bareme.find((x) => x.id === tache);
  const membres = a.ouvriers.filter((o) => o.actif && (!eq || o.equipeId === eq.id));
  const ouvriers = membres.filter((o) => !enArret(o));
  const arretes = membres.filter((o) => enArret(o));
  const parcellesEq = eq?.parcelles.length ? parcelles.filter((x) => eq.parcelles.includes(x.cle)) : parcelles;
  const num = (v?: string) => Number((v ?? "").replace(",", ".")) || 0;
  const min = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
  const heuresEquipe = Math.max(0, Math.round(((min(horaire.depart) - min(horaire.arrivee)) / 60) * 2) / 2);
  const regle = (o: Ouvrier) => (categorie(o) === "permanent" ? null : b ? { unite: b.unite, tarif: b.tarif } : { unite: o.mode, tarif: o.tarif });
  const ligne = (o: Ouvrier) => {
    const rg = regle(o);
    const q = rg ? num(qte[o.id]) : 0;
    const hSaisie = num(hrs[o.id]);
    const heures = rg?.unite === "heure" ? q : hSaisie || (rg && q > 0 ? (rg.unite === "jour" ? Math.min(heuresEquipe, q * 8) : heuresEquipe) : 0);
    return { o, rg, q, heures, montant: rg ? Math.round(q * rg.tarif) : 0 };
  };
  const lignes = ouvriers.map(ligne).filter((l) => (l.rg ? l.q > 0 : l.heures > 0));
  const total = lignes.reduce((s, l) => s + l.montant, 0);
  const choisirEquipe = (id: string) => { setEquipe(id); const e = equipes.find((x) => x.id === id); if (e?.parcelles.length && parc && !e.parcelles.includes(parc)) setParc(""); };
  const choisirPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => { const fi = e.target.files?.[0]; if (!fi) return; setOccupe(true); try { setPhoto(await compresserPhoto(fi)); } catch { toast("Photo illisible, reprenez-la."); } setOccupe(false); };
  // Le GPS du téléphone fonctionne sans réseau mobile (satellites) ; sans signal, le pointage est enregistré sans position
  const gps = () => new Promise<{ pos: [number, number]; precision: number } | undefined>((ok) => { if (!navigator.geolocation) return ok(undefined); navigator.geolocation.getCurrentPosition((p) => ok({ pos: [Math.round(p.coords.latitude * 1e6) / 1e6, Math.round(p.coords.longitude * 1e6) / 1e6], precision: Math.round(p.coords.accuracy) }), () => ok(undefined), { enableHighAccuracy: true, timeout: 15000, maximumAge: 600000 }); });
  const ok = async () => {
    if (!parc) return setErr("Choisissez la parcelle.");
    if (!lignes.length) return setErr("Indiquez la quantité ou les heures d'au moins une personne présente.");
    if (min(horaire.depart) <= min(horaire.arrivee)) return setErr("L'heure de départ doit suivre l'heure d'arrivée.");
    if (!photo) return setErr(preuve === "photo" ? "La photo de l'équipe présente sur la parcelle est obligatoire : c'est la preuve de présence." : "Photographiez la feuille d'émargement signée (ou marquée de l'empreinte du pouce) par chaque personne présente.");
    const [pid, unid] = parc.split("|");
    for (const l of lignes) {
      if (a.pointages.some((p) => p.ouvrierId === l.o.id && p.date === date && p.projetId === pid && p.uniteId === unid)) return setErr(`${l.o.nom} est déjà pointé(e) sur cette parcelle le ${dateFr(date)}.`);
      const deja = heuresDuJour(a.pointages, l.o.id, date);
      if (deja + l.heures > HEURES_MAX_JOUR) return setErr(`${l.o.nom} a déjà ${nb(deja)} h pointées le ${dateFr(date)} : le total dépasserait ${HEURES_MAX_JOUR} heures.`);
    }
    setOccupe(true);
    const fix = await gps();
    setOccupe(false);
    const geo = fix?.pos;
    const u = d.projets.find((x) => x.id === pid)?.unites.find((x) => x.id === unid);
    const pf = a.foncier?.parcelles.find((x) => x.id === u?.parcelleId);
    // Pas de fausse alerte : une position imprécise (plus de 100 m, sous couvert végétal ou sans signal) n'est jamais jugée hors parcelle,
    // et la marge d'erreur annoncée par le téléphone est déduite de la distance.
    const hors = !!(fix && pf && fix.precision <= 100 && distanceParcelle(fix.pos, pf.polygone) > DISTANCE_MAX_M + fix.precision);
    modifierAgri("Pointage", g.nomParcelle(pid, unid), `${lignes.length} personnes${eq ? ` · ${eq.nom}` : ""}${b ? ` · ${b.tache}` : ""} · ${horaire.arrivee}–${horaire.depart} · ${fcfa(total)}${geo ? ` · GPS ${geo[0].toFixed(5)}, ${geo[1].toFixed(5)} (±${fix!.precision} m)` : " · sans position (pas de signal GPS)"}${preuve === "emargement" ? " · feuille d'émargement" : ""}${hors ? " · HORS PARCELLE" : ""}`, (x, ag) => ({ ...x, agri: { ...ag, pointages: [...lignes.map(({ o, q, heures, montant, rg }): Pointage => ({
      id: uid("pt"), ouvrierId: o.id, projetId: pid, uniteId: unid, date, travail: travail || b?.tache || o.travail, quantite: rg ? q : heures, heures: heures || undefined, montant,
      auteurId: moi.id, statut: "en_attente", equipeId: eq?.id ?? o.equipeId, baremeId: b?.id, arrivee: horaire.arrivee, depart: horaire.depart, geo, precisionGps: fix?.precision, photo, preuve, horsParcelle: hors || undefined,
    })), ...ag.pointages] } }));
    toast(hors ? `Pointage enregistré, mais signalé : le téléphone était nettement hors de la parcelle.` : `${lignes.length} personne${lignes.length > 1 ? "s" : ""} pointée${lignes.length > 1 ? "s" : ""}, en attente de validation${geo ? "" : " (sans position GPS)"}.`);
    setQte({}); setHrs({}); setPhoto(""); setErr(""); fermer();
  };
  return (
    <Dialog large ouvert={ouvert} fermer={fermer} icone={ClipboardCheck} titre="Pointer la journée" sousTitre="Saisie nominative par équipe, sur la parcelle : la quantité de chaque personne présente, ses heures effectives et la photo de l'équipe. La position du téléphone est relevée à l'enregistrement." pied={<><span className="mr-auto text-sm font-semibold tabular">Total : {fcfa(total)}</span><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-primary" disabled={occupe} onClick={ok}><Check />{occupe ? "Recherche de la position GPS…" : "Enregistrer le pointage"}</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date"><input type="date" className="input" value={date} min={ajouterJours(aujourdhui(), -2)} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Équipe"><select className="input" value={equipe} onChange={(e) => choisirEquipe(e.target.value)}><option value="">Tout le personnel</option>{equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}</select></Field>
        <Field label="Parcelle"><SelectParcelle parcelles={parcellesEq} val={parc} set={setParc} /></Field>
        <Field label="Tâche du barème"><select className="input" value={tache} onChange={(e) => setTache(e.target.value)}><option value="">Selon le mode de paie de chacun</option>{bareme.map((x) => <option key={x.id} value={x.id}>{x.tache} · {fcfa(x.tarif)} / {MODES[x.unite][1]}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-4"><Field label="Arrivée"><input type="time" className="input tabular" value={horaire.arrivee} onChange={(e) => setHoraire({ ...horaire, arrivee: e.target.value })} /></Field><Field label="Départ"><input type="time" className="input tabular" value={horaire.depart} onChange={(e) => setHoraire({ ...horaire, depart: e.target.value })} /></Field></div>
        <Field label="Précision sur le travail (facultatif)"><input className="input" list="ppm-travaux-pt" value={travail} onChange={(e) => setTravail(e.target.value)} placeholder="Ex. : sarclage du bas de la parcelle" /><datalist id="ppm-travaux-pt">{d ? travauxDe(d).map((x) => <option key={x} value={x} />) : null}</datalist></Field>
        <div className="sm:col-span-2"><p className="field mb-2"><span>Preuve de présence</span></p><div className="flex flex-wrap gap-2">{([["photo", "Photo de l'équipe sur la parcelle"], ["emargement", "Feuille d'émargement signée"]] as const).map(([k, l]) => <button type="button" key={k} onClick={() => setPreuve(k)} className={`btn btn-sm ${preuve === k ? "btn-primary" : "btn-outline"}`}>{l}</button>)}</div></div>
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed p-3 sm:col-span-2">{photo ? <img src={photo} alt="" className="h-14 w-14 rounded object-cover" /> : <Camera size={22} className="text-muted-foreground" />}<span className="text-sm font-semibold">{photo ? (preuve === "photo" ? "Photo de l'équipe ajoutée" : "Feuille d'émargement ajoutée") : preuve === "photo" ? "Photo de l'équipe sur la parcelle (obligatoire)" : "Photo de la feuille d'émargement signée (obligatoire)"}<span className="block text-xs font-normal text-muted-foreground">{preuve === "photo" ? "Prise au moment du pointage : elle prouve qui était présent." : "Chaque ouvrier signe ou appose l'empreinte de son pouce : aucun téléphone n'est demandé aux ouvriers."}</span></span><input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choisirPhoto} /></label>
        <p className="rounded-md bg-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground sm:col-span-2"><b className="text-foreground">Pas de réseau ?</b> Le pointage s'enregistre sur ce téléphone et la position GPS fonctionne sans réseau mobile. Si le signal GPS manque (couvert végétal, bas-fond), le pointage est gardé sans position, sans alerte. <b className="text-foreground">Les ouvriers n'ont besoin d'aucun téléphone</b> : seul le chef d'équipe pointe.</p>
      </div>
      <div className="mt-4 divide-y rounded-lg border">
        {ouvriers.length === 0 && <p className="px-4 py-4 text-sm text-muted-foreground">Aucune personne disponible dans cette équipe.</p>}
        {ouvriers.map((o) => {
          const rg = regle(o);
          const l = ligne(o);
          return (
            <div key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar nom={o.nom} photo={o.photo} className="users-avatar" />
              <span className="min-w-[180px] flex-1"><span className="block text-sm font-semibold">{o.nom}</span><span className="text-xs leading-5 text-muted-foreground">{CATEGORIES[categorie(o)]}{rg ? ` · ${fcfa(rg.tarif)} / ${MODES[rg.unite][1]}` : ` · salaire de ${fcfa(o.salaireMensuel ?? 0)} par mois`}</span></span>
              {rg && rg.unite !== "heure" && <span className="flex items-center gap-1.5"><input className="input w-20 text-right tabular" inputMode="decimal" placeholder="0" value={qte[o.id] ?? ""} onChange={(e) => setQte({ ...qte, [o.id]: e.target.value.replace(/[^\d.,]/g, "") })} aria-label={`Quantité pour ${o.nom}`} /><span className="w-12 text-xs text-muted-foreground">{MODES[rg.unite][1]}(s)</span></span>}
              <span className="flex items-center gap-1.5"><input className="input w-20 text-right tabular" inputMode="decimal" placeholder={l.heures ? String(l.heures).replace(".", ",") : "0"} value={rg?.unite === "heure" ? qte[o.id] ?? "" : hrs[o.id] ?? ""} onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, ""); if (rg?.unite === "heure") setQte({ ...qte, [o.id]: v }); else setHrs({ ...hrs, [o.id]: v }); }} aria-label={`Heures effectives de ${o.nom}`} /><span className="w-12 text-xs text-muted-foreground">heures</span></span>
              <span className="w-28 text-right text-sm font-semibold tabular">{rg ? fcfa(l.montant) : <span className="text-xs font-normal text-muted-foreground">au salaire</span>}</span>
            </div>
          );
        })}
        {arretes.map((o) => (
          <div key={o.id} className="flex flex-wrap items-center gap-3 bg-muted px-4 py-3 opacity-80">
            <span className="min-w-[180px] flex-1"><span className="block text-sm font-semibold">{o.nom}</span><span className="text-xs leading-5 text-muted-foreground">En arrêt depuis l'accident du {dateFr(o.suspendu!.depuis.slice(0, 10))} : pointage suspendu jusqu'à la reprise</span></span>
            <span className="tag tag-rejet"><HeartPulse size={12} />Accident</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">Heures effectives : laissées vides, ce sont les heures de présence de l'équipe ({nb(heuresEquipe)} h). Une même personne ne peut pas dépasser {HEURES_MAX_JOUR} heures par jour, toutes parcelles confondues. Les permanents ne sont pointés qu'en heures.</p>
      {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
    </Dialog>
  );
}

function DialogOuvrier({ ouvert, fermer, g }: { ouvert: boolean; fermer: () => void; g: ReturnType<typeof useAgri> }) {
  const toast = useToast();
  const equipes = (g.a.equipes ?? []).filter((e) => e.actif);
  const init = { nom: "", telephone: "+237 ", categorie: "journalier" as CategorieOuvrier, mode: "jour" as ModePaie, tarif: "", salaire: "", travail: "", equipe: "", photo: undefined as string | undefined };
  const travaux = g.d ? travauxDe(g.d) : [];
  const [f, setF] = useState(init);
  const [err, setErr] = useState("");
  const perm = f.categorie === "permanent";
  const ok = () => {
    const tarif = Number(f.tarif.replace(/\D/g, "")), salaire = Number(f.salaire.replace(/\D/g, ""));
    if (!f.nom.trim() || (perm ? !salaire : !tarif)) return setErr(perm ? "Nom et salaire mensuel obligatoires." : "Nom et tarif obligatoires.");
    const o: Ouvrier = { id: uid("o"), ...(f.photo ? { photo: f.photo } : {}), nom: f.nom.trim(), telephone: f.telephone.trim(), mode: perm ? "heure" : f.mode, tarif: perm ? 0 : tarif, travail: f.travail.trim() || "Travaux divers", actif: true, categorie: f.categorie, equipeId: f.equipe || undefined, salaireMensuel: perm ? salaire : undefined };
    g.modifierAgri(`${CATEGORIES[f.categorie]} enregistré`, o.nom, perm ? `Salaire ${fcfa(salaire)} par mois` : `${MODES[f.mode][0]} · ${fcfa(tarif)}`, (x, ag) => ({ ...x, agri: { ...ag, ouvriers: [...ag.ouvriers, o] } }));
    toast(`${CATEGORIES[f.categorie]} enregistré.`); setF(init); setErr(""); fermer();
  };
  return (
    <Dialog ouvert={ouvert} fermer={fermer} icone={UserPlus} titre="Nouvelle personne" sousTitre="Elle n'a pas d'accès à l'application : elle reçoit son relevé de travail et de paie par WhatsApp." pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-primary" onClick={ok}>Enregistrer</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><ChoixPhotoProfil nom={f.nom} photo={f.photo} changer={(p) => setF({ ...f, photo: p })} /></div>
        <Field label="Nom complet"><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></Field>
        <Field label="Téléphone (WhatsApp)"><input className="input tabular" inputMode="tel" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></Field>
        <Field label="Catégorie"><select className="input" value={f.categorie} onChange={(e) => { const c = e.target.value as CategorieOuvrier; setF({ ...f, categorie: c, mode: c === "tacheron" ? "tache" : c === "journalier" ? "jour" : f.mode }); }}>{Object.entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Équipe"><select className="input" value={f.equipe} onChange={(e) => setF({ ...f, equipe: e.target.value })}><option value="">Sans équipe</option>{equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}</select></Field>
        {perm ? <div className="sm:col-span-2"><Field label={`Salaire mensuel (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.salaire} onChange={(e) => setF({ ...f, salaire: e.target.value })} /></Field></div> : <>
          <Field label="Mode de paie"><select className="input" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as ModePaie })}>{Object.entries(MODES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label={`Tarif par ${MODES[f.mode][1]} (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.tarif} onChange={(e) => setF({ ...f, tarif: e.target.value })} /></Field>
        </>}
        <div className="sm:col-span-2"><Field label="Travail habituel"><input className="input" list="ppm-travaux-ouv" value={f.travail} onChange={(e) => setF({ ...f, travail: e.target.value })} placeholder="Ex. : récolte, sarclage" /><datalist id="ppm-travaux-ouv">{travaux.map((x) => <option key={x} value={x} />)}</datalist></Field></div>
      </div>
      {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
    </Dialog>
  );
}

// ── Équipes et barème des tâches (coûts préétablis) ──
function Equipes({ g }: { g: ReturnType<typeof useAgri> }) {
  const { d, moi, a, parcelles, lectureSeule, modifierAgri } = g;
  const toast = useToast();
  const [edEq, setEdEq] = useState<Equipe | "nouvelle" | null>(null);
  const [edB, setEdB] = useState<Bareme | "nouveau" | null>(null);
  const [supB, setSupB] = useState<Bareme | null>(null);
  const [fe, setFe] = useState({ nom: "", chefId: "", parcelles: [] as string[], membres: [] as string[] });
  const [fb, setFb] = useState({ tache: "", unite: "jour" as ModePaie, tarif: "" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const gerer = peut.gererEquipes(moi.role) && !lectureSeule;
  const equipes = a.equipes ?? [];
  const bareme = a.bareme ?? [];
  const chefs = d.utilisateurs.filter((u) => u.actif && ["chef_terrain", "chef_exploitation"].includes(u.role));
  const actives = parcelles.filter((x) => x.p.statut === "actif");
  const nomU = (id: string) => d.utilisateurs.find((u) => u.id === id)?.nom ?? "—";
  const ouvrirEq = (e: Equipe | "nouvelle") => { setErr(""); setFe(e === "nouvelle" ? { nom: "", chefId: chefs[0]?.id ?? "", parcelles: [], membres: [] } : { nom: e.nom, chefId: e.chefId, parcelles: [...e.parcelles], membres: a.ouvriers.filter((o) => o.equipeId === e.id).map((o) => o.id) }); setEdEq(e); };
  const basc = (l: string[], v: string) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const okEq = () => {
    if (!fe.nom.trim() || !fe.chefId) return setErr("Le nom de l'équipe et son chef sont obligatoires.");
    const id = edEq && edEq !== "nouvelle" ? edEq.id : uid("e");
    const e: Equipe = { id, nom: fe.nom.trim(), chefId: fe.chefId, parcelles: fe.parcelles, actif: true };
    modifierAgri(edEq === "nouvelle" ? "Équipe créée" : "Équipe modifiée", e.nom, `Chef : ${nomU(e.chefId)} · ${fe.membres.length} personnes · ${fe.parcelles.length} parcelles`, (x, ag) => ({
      ...x, agri: { ...ag, equipes: edEq === "nouvelle" ? [...(ag.equipes ?? []), e] : (ag.equipes ?? []).map((y) => (y.id === id ? e : y)),
        ouvriers: ag.ouvriers.map((o) => (fe.membres.includes(o.id) ? { ...o, equipeId: id } : o.equipeId === id ? { ...o, equipeId: undefined } : o)) },
    }));
    toast(edEq === "nouvelle" ? "Équipe créée." : "Équipe modifiée."); setEdEq(null);
  };
  const okB = () => {
    const tarif = Number(fb.tarif.replace(/\D/g, ""));
    if (!fb.tache.trim() || !tarif) return setErr("La tâche et le tarif sont obligatoires.");
    const b: Bareme = { id: edB && edB !== "nouveau" ? edB.id : uid("b"), tache: fb.tache.trim(), unite: fb.unite, tarif };
    modifierAgri(edB === "nouveau" ? "Tarif ajouté au barème" : "Tarif du barème modifié", b.tache, `${fcfa(tarif)} / ${MODES[b.unite][1]}`, (x, ag) => ({ ...x, agri: { ...ag, bareme: edB === "nouveau" ? [...(ag.bareme ?? []), b] : (ag.bareme ?? []).map((y) => (y.id === b.id ? b : y)) } }));
    toast("Barème mis à jour."); setEdB(null);
  };
  return (
    <>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel titre={`Équipes · ${nb(equipes.length)}`} action={gerer && <button className="btn btn-primary btn-sm" onClick={() => ouvrirEq("nouvelle")}><Plus />Nouvelle équipe</button>}>
          {equipes.length === 0 ? <Vide titre="Aucune équipe" texte="Regroupez le personnel en équipes, chacune avec son chef et ses parcelles : le pointage se fait ensuite équipe par équipe." /> : equipes.map((e) => {
            const membres = a.ouvriers.filter((o) => o.actif && o.equipeId === e.id);
            return (
              <div key={e.id} className="alert-row">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-primary"><UsersRound size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{e.nom} <span className="font-normal text-muted-foreground">· chef : {nomU(e.chefId)}</span></p>
                  <p className="text-xs leading-5 text-muted-foreground">{membres.length ? membres.map((o) => `${o.nom} (${CATEGORIES[categorie(o)].toLowerCase()})`).join(", ") : "Aucun membre"}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground"><b className="font-semibold text-foreground">Parcelles :</b> {e.parcelles.length ? e.parcelles.map((k) => parcelles.find((x) => x.cle === k)?.nom ?? "—").join(" ; ") : "toutes"}</p>
                </div>
                {gerer && <button className="btn btn-ghost btn-sm shrink-0" onClick={() => ouvrirEq(e)} aria-label={`Modifier ${e.nom}`}><Pencil />Modifier</button>}
              </div>
            );
          })}
        </Panel>
        <Panel titre="Barème des tâches · coûts préétablis" action={gerer && <button className="btn btn-outline btn-sm" onClick={() => { setErr(""); setFb({ tache: "", unite: "jour", tarif: "" }); setEdB("nouveau"); }}><Plus />Ajouter</button>}>
          {bareme.length === 0 ? <Vide titre="Barème vide" texte="Fixez le prix de chaque tâche : la paie de chaque pointage sera calculée automatiquement." /> : (
            <table className="data-table"><thead><tr><th>Tâche</th><th className="text-right">Tarif</th>{gerer && <th className="text-right">Actions</th>}</tr></thead><tbody>
              {bareme.map((b) => <tr key={b.id}><td className="font-semibold">{b.tache}</td><td className="num">{fcfa(b.tarif)} / {MODES[b.unite][1]}</td>{gerer && <td><div className="flex justify-end gap-1"><button className="btn btn-ghost btn-sm" onClick={() => { setErr(""); setFb({ tache: b.tache, unite: b.unite, tarif: String(b.tarif) }); setEdB(b); }} aria-label={`Modifier ${b.tache}`}><Pencil /></button><button className="btn btn-ghost btn-sm text-destructive" onClick={() => setSupB(b)} aria-label={`Retirer ${b.tache}`}><Trash2 /></button></div></td>}</tr>)}
            </tbody></table>
          )}
          <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Le tarif d'un pointage est figé au moment de la saisie : changer le barème ne modifie pas la paie déjà calculée.</p>
        </Panel>
      </div>
      <Dialog large ouvert={!!edEq} fermer={() => setEdEq(null)} icone={UsersRound} titre={edEq === "nouvelle" ? "Nouvelle équipe" : "Modifier l'équipe"} sousTitre="Le chef d'équipe pointe ses membres sur les parcelles de l'équipe. Une personne n'appartient qu'à une seule équipe."
        pied={<><button className="btn btn-outline" onClick={() => setEdEq(null)}>Annuler</button><button className="btn btn-primary" onClick={okEq}>Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom de l'équipe"><input className="input" value={fe.nom} onChange={(e) => setFe({ ...fe, nom: e.target.value })} placeholder="Ex. : équipe vivriers" /></Field>
          <Field label="Chef d'équipe"><select className="input" value={fe.chefId} onChange={(e) => setFe({ ...fe, chefId: e.target.value })}><option value="">Choisir</option>{chefs.map((u) => <option key={u.id} value={u.id}>{u.nom} · {u.fonction}</option>)}</select></Field>
        </div>
        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div><p className="eyebrow mb-2">Membres</p><div className="divide-y rounded-lg border">{a.ouvriers.filter((o) => o.actif).map((o) => (
            <label key={o.id} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm"><input type="checkbox" checked={fe.membres.includes(o.id)} onChange={() => setFe({ ...fe, membres: basc(fe.membres, o.id) })} /><span className="min-w-0 flex-1"><span className="font-semibold">{o.nom}</span><span className="block text-xs text-muted-foreground">{CATEGORIES[categorie(o)]}{o.equipeId && o.equipeId !== (edEq !== "nouvelle" ? edEq?.id : "") ? ` · aujourd'hui dans ${equipes.find((e) => e.id === o.equipeId)?.nom ?? "une autre équipe"}` : ""}</span></span></label>
          ))}</div></div>
          <div><p className="eyebrow mb-2">Parcelles affectées</p><div className="divide-y rounded-lg border">{actives.length === 0 ? <p className="px-3 py-3 text-sm text-muted-foreground">Aucune campagne en cours.</p> : actives.map((x) => (
            <label key={x.cle} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm"><input type="checkbox" checked={fe.parcelles.includes(x.cle)} onChange={() => setFe({ ...fe, parcelles: basc(fe.parcelles, x.cle) })} /><span className="min-w-0 flex-1 leading-snug">{x.nom}</span></label>
          ))}</div><p className="mt-2 text-xs text-muted-foreground">Sans parcelle cochée, l'équipe peut être pointée sur toutes les parcelles.</p></div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      <Dialog ouvert={!!edB} fermer={() => setEdB(null)} icone={Wallet} titre={edB === "nouveau" ? "Nouvelle tâche au barème" : "Modifier le tarif"} sousTitre="Coût préétabli d'une tâche : il sert à calculer automatiquement la paie des pointages."
        pied={<><button className="btn btn-outline" onClick={() => setEdB(null)}>Annuler</button><button className="btn btn-primary" onClick={okB}>Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Tâche"><input className="input" list="ppm-travaux-bar" value={fb.tache} onChange={(e) => setFb({ ...fb, tache: e.target.value })} placeholder="Ex. : sarclage" /><datalist id="ppm-travaux-bar">{d ? travauxDe(d).map((x) => <option key={x} value={x} />) : null}</datalist></Field></div>
          <Field label="Payée"><select className="input" value={fb.unite} onChange={(e) => setFb({ ...fb, unite: e.target.value as ModePaie })}>{Object.entries(MODES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label={`Tarif par ${MODES[fb.unite][1]} (${devise()})`}><input className="input tabular" inputMode="numeric" value={fb.tarif} onChange={(e) => setFb({ ...fb, tarif: e.target.value })} /></Field>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      <Dialog ouvert={!!supB} fermer={() => setSupB(null)} icone={Trash2} titre="Retirer cette tâche du barème ?" sousTitre={supB ? `${supB.tache} · ${fcfa(supB.tarif)} / ${MODES[supB.unite][1]}. Les pointages déjà saisis gardent leur montant.` : ""}
        pied={<><button className="btn btn-outline" onClick={() => setSupB(null)}>Annuler</button><button className="btn btn-danger" onClick={() => { const b = supB!; modifierAgri("Tâche retirée du barème", b.tache, fcfa(b.tarif), (x, ag) => ({ ...x, agri: { ...ag, bareme: (ag.bareme ?? []).filter((y) => y.id !== b.id) } })); toast("Tâche retirée du barème."); setSupB(null); }}><Trash2 />Retirer</button></>}>
        <p className="text-sm leading-6 text-muted-foreground">Le retrait est inscrit au journal d'audit.</p>
      </Dialog>
    </>
  );
}

function Prestataires({ g }: { g: ReturnType<typeof useAgri> }) {
  const { d, moi, a, vis, parcelles, nomParcelle, lectureSeule, modifierAgri } = g;
  const toast = useToast();
  const [nouveau, setNouveau] = useState(false);
  const [fait, setFait] = useState<Contrat | null>(null);
  const [regler, setRegler] = useState<Contrat | null>(null);
  const [q, setQ] = useState("");
  const [f, setF] = useState({ prestataire: "", telephone: "+237 ", travail: "", parc: "", unite: "ha", quantite: "", prix: "" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const r = moi.role;
  const contrats = a.contrats.filter((c) => vis.has(c.projetId));
  const etat = (c: Contrat) => {
    const faitQ = c.realisations.filter((x) => x.statut === "validee").reduce((s, x) => s + x.quantite, 0);
    const att = c.realisations.filter((x) => x.statut === "en_attente").reduce((s, x) => s + x.quantite, 0);
    const paye = c.paiements.reduce((s, x) => s + x.montant, 0);
    return { faitQ, att, paye, du: Math.round(faitQ * c.prixUnitaire) - paye, total: Math.round(c.quantite * c.prixUnitaire) };
  };
  const releve = (c: Contrat) => { const e = etat(c); return `Bonjour ${c.prestataire}, contrat « ${c.travail} » ${nb(c.quantite)} ${c.unite} à ${fcfa(c.prixUnitaire)}/${c.unite} : ${nb(e.faitQ)} ${c.unite} faits et validés, ${fcfa(e.paye)} déjà payés, reste dû ${fcfa(Math.max(0, e.du))}. ${d.entreprise.nom}`; };
  const totalDu = contrats.reduce((s, c) => s + Math.max(0, etat(c).du), 0);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Contrats en cours" icone={Handshake} valeur={nb(contrats.length)} sous={fcfa(contrats.reduce((s, c) => s + etat(c).total, 0)) + " engagés"}
          detail={() => ({ texte: "Prestataires au forfait : ce qui est prévu, fait, payé et dû.", colonnes: ["Prestataire", "Téléphone", "Travail", "Parcelle", "Contrat", "Réalisé et validé", "Payé", "Reste dû"],
            lignes: contrats.map((c) => { const e = etat(c); return [c.prestataire, <Tel n={c.telephone} />, c.travail, nomParcelle(c.projetId, c.uniteId), `${nb(c.quantite)} ${c.unite} · ${fcfa(e.total)}`, `${nb(e.faitQ)} ${c.unite}`, fcfa(e.paye), fcfa(Math.max(0, e.du))]; }) })} />
        <Metric label="Reste à payer aux prestataires" icone={Wallet} ton="accent" ligne="line-2" valeur={fcfa(totalDu)} sous="Travail validé non réglé"
          detail={() => ({ texte: "Prestataires dont le travail validé n'est pas encore entièrement réglé.", colonnes: ["Prestataire", "Téléphone", "Travail", "Parcelle", "Validé", "Déjà payé", "Reste dû"], vide: "Tous les prestataires sont à jour.",
            lignes: contrats.filter((c) => etat(c).du > 0).sort((x, y) => etat(y).du - etat(x).du).map((c) => { const e = etat(c); return [c.prestataire, <Tel n={c.telephone} />, c.travail, nomParcelle(c.projetId, c.uniteId), `${nb(e.faitQ)} ${c.unite} · ${fcfa(Math.round(e.faitQ * c.prixUnitaire))}`, fcfa(e.paye), <b className="tabular">{fcfa(e.du)}</b>]; }), total: `Total ${fcfa(totalDu)}` })} />
        <Metric label="Travaux à valider" icone={ClipboardCheck} ton="chart-4" ligne="line-3" valeur={nb(contrats.filter((c) => etat(c).att > 0).length)} sous="Déclarés par les chefs d'équipe"
          detail={() => ({ texte: "Travaux déclarés sur le terrain, en attente de validation.", colonnes: ["Prestataire", "Téléphone", "Travail", "Parcelle", "Déclaré le", "Quantité", "Déclaré par"], vide: "Aucun travail en attente.",
            lignes: contrats.flatMap((c) => c.realisations.filter((x) => x.statut === "en_attente").map((x) => [c.prestataire, <Tel n={c.telephone} />, c.travail, nomParcelle(c.projetId, c.uniteId), dateFr(x.date), `${nb(x.quantite)} ${c.unite}`, g.nomUser(x.parId)])) })} />
      </div>
      {!lectureSeule && peut.validerTravail(r) && <div><button className="btn btn-primary" onClick={() => setNouveau(true)}><Plus />Nouveau contrat</button></div>}
      <Panel titre={`Contrats · ${nb(contrats.length)}`}>
        {contrats.length === 0 ? <Vide titre="Aucun contrat" texte="Ex. : labour de 5 ha à 30 000 F/ha. L'application calcule ce qui est dû au fur et à mesure du travail validé." /> : (
          <div className="scroll-x"><table className="data-table min-w-[980px]"><thead><tr><th>Prestataire</th><th>Travail · parcelle</th><th>Contrat</th><th>Réalisé</th><th>Payé / reste dû</th><th>Actions</th></tr></thead><tbody>
            {contrats.map((c) => {
              const e = etat(c);
              return (
                <tr key={c.id}>
                  <td className="font-semibold">{c.prestataire}<p className="text-xs font-normal text-muted-foreground">{c.telephone}</p></td>
                  <td className="text-sm">{c.travail}<p className="text-xs text-muted-foreground">{nomParcelle(c.projetId, c.uniteId)}</p></td>
                  <td className="text-sm tabular">{qu(c.quantite, c.unite)} × {fcfa(c.prixUnitaire)}<p className="text-xs text-muted-foreground">{fcfa(e.total)}</p></td>
                  <td className="w-48"><div className="progress"><i style={{ width: `${Math.min(100, (e.faitQ / c.quantite) * 100)}%` }} /></div><p className="mt-1.5 text-xs tabular text-muted-foreground">{nb(e.faitQ)} / {nb(c.quantite)} {c.unite}{e.att > 0 && <b className="text-foreground"> · {nb(e.att)} à valider</b>}</p></td>
                  <td className="text-sm tabular">{fcfa(e.paye)}<p className={`text-xs font-semibold ${e.du > 0 ? "text-destructive" : "text-success"}`}>reste {fcfa(Math.max(0, e.du))}</p></td>
                  <td><div className="flex flex-wrap justify-end gap-2">
                    {!lectureSeule && peut.pointer(r) && e.faitQ + e.att < c.quantite && <button className="btn btn-outline btn-sm" onClick={() => { setFait(c); setQ(""); }}><Tractor />Travail fait</button>}
                    {!lectureSeule && peut.validerTravail(r) && e.att > 0 && <button className="btn btn-success btn-sm" onClick={() => { modifierAgri("Travail prestataire validé", c.prestataire, `${c.travail} · ${nb(e.att)} ${c.unite}`, (x, ag) => ({ ...x, agri: { ...ag, contrats: ag.contrats.map((y) => (y.id === c.id ? { ...y, realisations: y.realisations.map((z) => (z.statut === "en_attente" ? { ...z, statut: "validee", validePar: moi.id } : z)) } : y)) } })); toast("Travail validé : le montant dû est mis à jour."); }}><Check />Valider {nb(e.att)} {c.unite}</button>}
                    {!lectureSeule && peut.payer(r) && e.du > 0 && <button className="btn btn-outline btn-sm" onClick={() => { setRegler(c); setQ(String(e.du)); }}><Wallet />Payer</button>}
                    {c.telephone && <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href={lienWhatsApp(c.telephone, releve(c))} title={releve(c)}><MessageCircle /></a>}
                  </div></td>
                </tr>
              );
            })}
          </tbody></table></div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-5 text-muted-foreground">Le prestataire reçoit uniquement son contrat, son travail validé et son reste à payer. Il ne voit jamais les autres prestataires.</p>
      </Panel>

      <Dialog ouvert={nouveau} fermer={() => setNouveau(false)} icone={Handshake} titre="Nouveau contrat de prestation" sousTitre="Labour, pulvérisation, transport de récolte… payé à l'unité de travail validée." pied={<><button className="btn btn-outline" onClick={() => setNouveau(false)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        const quantite = Number(f.quantite.replace(",", ".")), prix = Number(f.prix.replace(/\D/g, ""));
        if (!f.prestataire.trim() || !f.travail.trim() || !f.parc || !quantite || !prix) return setErr("Tous les champs sont obligatoires.");
        const [pid, unid] = f.parc.split("|");
        modifierAgri("Contrat prestataire", f.prestataire.trim(), `${f.travail} · ${quantite} ${f.unite} × ${fcfa(prix)}`, (x, ag) => ({ ...x, agri: { ...ag, contrats: [{ id: uid("c"), prestataire: f.prestataire.trim(), telephone: f.telephone.trim(), travail: f.travail.trim(), projetId: pid, uniteId: unid, unite: f.unite, quantite, prixUnitaire: prix, realisations: [], paiements: [] }, ...ag.contrats] } }));
        setNouveau(false); setErr(""); setF({ prestataire: "", telephone: "+237 ", travail: "", parc: "", unite: "ha", quantite: "", prix: "" }); toast("Contrat enregistré.");
      }}>Enregistrer le contrat</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prestataire"><input className="input" value={f.prestataire} onChange={(e) => setF({ ...f, prestataire: e.target.value })} /></Field>
          <Field label="Téléphone (WhatsApp)"><input className="input tabular" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></Field>
          <Field label="Travail"><input className="input" list="ppm-travaux-ct" value={f.travail} onChange={(e) => setF({ ...f, travail: e.target.value })} placeholder="Ex. : labour au tracteur" /><datalist id="ppm-travaux-ct">{d ? travauxDe(d).map((x) => <option key={x} value={x} />) : null}</datalist></Field>
          <Field label="Parcelle"><SelectParcelle parcelles={parcelles} val={f.parc} set={(v) => setF({ ...f, parc: v })} /></Field>
          <Field label="Quantité prévue"><input className="input tabular" inputMode="decimal" value={f.quantite} onChange={(e) => setF({ ...f, quantite: e.target.value })} /></Field>
          <Field label="Unité"><select className="input" value={f.unite} onChange={(e) => setF({ ...f, unite: e.target.value })}>{[...new Set(["ha", ...(d ? unitesDe(d).filter((u) => u !== "ha") : []), "voyage", "tonne", "jour", "forfait"])].map((u) => <option key={u}>{u}</option>)}</select></Field>
          <div className="sm:col-span-2"><Field label={`Prix par ${f.unite} (${devise()})`}><input className="input tabular" inputMode="numeric" value={f.prix} onChange={(e) => setF({ ...f, prix: e.target.value })} /></Field></div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      <Dialog ouvert={!!fait} fermer={() => setFait(null)} icone={Tractor} titre={`Travail fait · ${fait?.prestataire ?? ""}`} sousTitre="Déclaré par le chef d'équipe, validé ensuite par le chef d'exploitation." pied={<><button className="btn btn-outline" onClick={() => setFait(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        const n = Number(q.replace(",", ".")); if (!fait || !n) return;
        const e = etat(fait); if (e.faitQ + e.att + n > fait.quantite) return toast("Cette quantité dépasse le contrat.");
        modifierAgri("Travail prestataire déclaré", fait.prestataire, `${fait.travail} · ${n} ${fait.unite}`, (x, ag) => ({ ...x, agri: { ...ag, contrats: ag.contrats.map((y) => (y.id === fait.id ? { ...y, realisations: [...y.realisations, { id: uid("rz"), date: aujourdhui(), quantite: n, parId: moi.id, statut: "en_attente" }] } : y)) } }));
        setFait(null); toast("Travail déclaré, en attente de validation.");
      }}>Déclarer</button></>}>
        <Field label={`Quantité réalisée (${fait?.unite ?? ""})`}><input autoFocus className="input text-lg tabular" inputMode="decimal" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
      </Dialog>
      <Dialog ouvert={!!regler} fermer={() => setRegler(null)} icone={Wallet} titre={`Payer ${regler?.prestataire ?? ""}`} sousTitre="Le paiement devient une dépense de la parcelle, en attente de validation." pied={<><button className="btn btn-outline" onClick={() => setRegler(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        const m = Number(q.replace(/\D/g, "")); if (!regler || !m) return;
        if (m > etat(regler).du) return toast("Le montant dépasse le reste dû.");
        modifierAgri("Paiement prestataire", regler.prestataire, fcfa(m), (x, ag) => {
          const dep = depensePaie(x, moi.id, regler.projetId, regler.uniteId, `${regler.travail} – ${regler.prestataire}`, regler.prestataire, m, "mobile_money", "sous_traitance");
          return { ...x, depenses: [dep, ...x.depenses], agri: { ...ag, contrats: ag.contrats.map((y) => (y.id === regler.id ? { ...y, paiements: [...y.paiements, { id: uid("pp"), date: aujourdhui(), montant: m, parId: moi.id, depenseId: dep.id }] } : y)) } };
        });
        setRegler(null); toast("Paiement enregistré : dépense créée, en attente de validation.");
      }}>Enregistrer le paiement</button></>}>
        <Field label={`Montant (${devise()})`}><input autoFocus className="input text-lg tabular" inputMode="numeric" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
      </Dialog>
    </>
  );
}

// ═══════════════════════ MAGASIN ═══════════════════════
export function Magasin() {
  const g = useAgri();
  const { d, moi, a, parcelles, nomParcelle, lectureSeule, modifierAgri, nomUser } = g;
  const toast = useToast();
  const [type, setType] = useState<Article["type"]>("intrant");
  const [mvt, setMvt] = useState<MouvementStock["sens"] | null>(null);
  const [nouvel, setNouvel] = useState(false);
  const [inventaire, setInventaire] = useState(false);
  const [f, setF] = useState({ article: "", quantite: "", parc: "", motif: "", date: aujourdhui() });
  const [na, setNa] = useState({ nom: "", unite: "sac", seuil: "", peremption: "", fournisseur: "", prix: "" });
  const [err, setErr] = useState("");
  const stock = useMemo(() => { const m = new Map<string, number>(); (d?.agri?.mouvements ?? []).forEach((x) => m.set(x.articleId, (m.get(x.articleId) ?? 0) + (x.sens === "entree" ? x.quantite : -x.quantite))); return m; }, [d?.agri?.mouvements]);
  useEffect(() => {
    const t = sessionStorage.getItem("ppm-magasin");
    if (!t) return;
    sessionStorage.removeItem("ppm-magasin");
    try {
      const { articleId, sens } = JSON.parse(t) as { articleId: string; sens: MouvementStock["sens"] };
      const art = d?.agri?.articles.find((x) => x.id === articleId);
      if (art) { setType(art.type); setF((x) => ({ ...x, article: art.id })); setMvt(sens); }
    } catch { /* préparation illisible : on ignore */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d || !moi) return null;
  const r = moi.role;
  const btp = d.entreprise.secteur === "BTP";
  const articles = a.articles.filter((x) => x.type === type);
  const joursAvant = (iso: string) => Math.round((new Date(iso + "T12:00").getTime() - new Date(aujourdhui() + "T12:00").getTime()) / 86400000);
  const etat = (x: Article) => {
    const s = stock.get(x.id) ?? 0;
    if (x.peremption && joursAvant(x.peremption) < 0 && s > 0) return ["Périmé", "tag-rejet"] as const;
    if (s <= 0) return ["Rupture", "tag-rejet"] as const;
    if (s <= x.seuilAlerte) return ["Stock bas", "tag-attente"] as const;
    if (x.peremption && joursAvant(x.peremption) <= 30) return ["Péremption proche", "tag-attente"] as const;
    return ["Disponible", "tag-ok"] as const;
  };
  const alertes = a.articles.filter((x) => etat(x)[0] !== "Disponible");
  const mouvements = a.mouvements.filter((m) => a.articles.find((x) => x.id === m.articleId)?.type === type).sort((x, y) => (x.date < y.date ? 1 : -1));
  const valeur = articles.reduce((s, x) => s + Math.max(0, stock.get(x.id) ?? 0) * (x.prixUnitaire ?? 0), 0);
  const ok = () => {
    const art = a.articles.find((x) => x.id === f.article); const q = Number(f.quantite.replace(",", "."));
    if (!art || !q) return setErr("Choisissez l'article et la quantité.");
    if (mvt === "sortie" && q > (stock.get(art.id) ?? 0)) return setErr(`Stock insuffisant : ${nb(stock.get(art.id) ?? 0)} ${art.unite} disponibles.`);
    if (mvt === "sortie" && type === "intrant" && !f.parc) return setErr(btp ? "Indiquez le lot qui reçoit le matériau : c'est ce qui permet le coût par lot." : "Indiquez la parcelle qui reçoit l'intrant : c'est ce qui permet le coût par parcelle.");
    if (mvt === "entree" && type === "recolte" && !f.parc) return setErr("Indiquez la parcelle d'origine : c'est la traçabilité exigée par les acheteurs.");
    const [pid, unid] = f.parc ? f.parc.split("|") : [undefined, undefined];
    modifierAgri(mvt === "entree" ? "Entrée en magasin" : "Sortie de magasin", art.nom, `${nb(q)} ${art.unite}${pid ? " · " + nomParcelle(pid, unid!) : ""}${f.motif ? " · " + f.motif : ""}`, (x, ag) => ({ ...x, agri: { ...ag, mouvements: [{ id: uid("mv"), articleId: art.id, date: f.date, sens: mvt!, quantite: q, projetId: pid, uniteId: unid, motif: f.motif || (mvt === "entree" ? (type === "intrant" ? "Livraison fournisseur" : "Récolte du jour") : (type === "intrant" ? "Distribution parcelle" : "Sortie pour vente")), auteurId: moi.id }, ...ag.mouvements] } }));
    toast(mvt === "entree" ? "Entrée enregistrée." : "Sortie enregistrée."); setMvt(null); setErr(""); setF({ article: "", quantite: "", parc: "", motif: "", date: aujourdhui() });
  };
  return (
    <div className="space-y-6 page-enter">
      <Entete sur={btp ? "Dépenses et achats · magasin" : "Exploitation · magasin"} titre={btp ? "Magasin du chantier" : "Magasin agricole"} texte={btp ? "Matériaux en stock : les réceptions de commandes entrent automatiquement, chaque sortie est rattachée à un lot. C'est ce qui permet le coût réel par lot et le contrôle des demandes d'achat." : "Intrants (semences, engrais, produits phytosanitaires) et récolte stockée. Chaque sortie d'intrant est rattachée à une parcelle, chaque entrée de récolte à sa parcelle d'origine : c'est la traçabilité."}
        action={!lectureSeule && peut.mouvementStock(r) && <><button className="btn btn-primary" onClick={() => { setMvt("entree"); setErr(""); }}><PackagePlus />Entrée</button><button className="btn btn-outline" onClick={() => { setMvt("sortie"); setErr(""); }}><PackageMinus />Sortie</button>{!btp && <button className="btn btn-outline" onClick={() => setInventaire(true)}><ClipboardList />Inventaire</button>}<button className="btn btn-ghost" onClick={() => setNouvel(true)}><Plus />Article</button></>} />
      {!btp && <Onglets liste={[["intrant", "Stock d'intrants"], ["recolte", "Stock de récolte"]]} val={type} set={setType} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Articles suivis" icone={Package} valeur={nb(articles.length)} sous={btp ? "Ciment, fer, sable, parpaings…" : type === "intrant" ? "Semences, engrais, phytosanitaires" : "Produits récoltés en magasin"}
          detail={() => ({ texte: "Chaque article du magasin, son stock et son état.", colonnes: ["Article", "Stock", "Seuil d'alerte", "État", "Péremption", "Prix unitaire", "Valeur", "Fournisseur"], lignes: articles.map((x) => [x.nom, `${nb(stock.get(x.id) ?? 0)} ${x.unite}`, `${nb(x.seuilAlerte)} ${x.unite}`, <span className={`tag ${etat(x)[1]}`}>{etat(x)[0]}</span>, x.peremption ? dateFr(x.peremption) : "—", x.prixUnitaire ? fcfa(x.prixUnitaire) : "—", x.prixUnitaire ? fcfa(Math.max(0, stock.get(x.id) ?? 0) * x.prixUnitaire) : "—", x.fournisseur ?? "—"]) })} />
        <Metric label="Alertes" icone={AlertTriangle} ton="accent" ligne="line-2" valeur={<span className={alertes.length ? "text-destructive" : ""}>{nb(alertes.filter((x) => x.type === type).length)}</span>} sous="Rupture, stock bas, péremption"
          detail={() => ({ texte: "Articles en rupture, en stock bas, périmés ou proches de la péremption.", colonnes: ["Article", "Stock", "Seuil d'alerte", "État", "Péremption", "Prix unitaire", "Valeur", "Fournisseur"], vide: "Aucune alerte de stock.", lignes: alertes.filter((x) => x.type === type).map((x) => [x.nom, `${nb(stock.get(x.id) ?? 0)} ${x.unite}`, `${nb(x.seuilAlerte)} ${x.unite}`, <span className={`tag ${etat(x)[1]}`}>{etat(x)[0]}</span>, x.peremption ? dateFr(x.peremption) : "—", x.prixUnitaire ? fcfa(x.prixUnitaire) : "—", x.prixUnitaire ? fcfa(Math.max(0, stock.get(x.id) ?? 0) * x.prixUnitaire) : "—", x.fournisseur ?? "—"]) })} />
        <Metric label="Valeur du stock" icone={Wallet} ton="chart-4" ligne="line-3" valeur={fcfa(valeur)} sous="Au prix d'achat ou de vente attendu"
          detail={() => ({ texte: "Valeur de chaque article : stock × prix unitaire.", colonnes: ["Article", "Stock", "Seuil d'alerte", "État", "Péremption", "Prix unitaire", "Valeur", "Fournisseur"], lignes: [...articles].sort((x, y) => Math.max(0, stock.get(y.id) ?? 0) * (y.prixUnitaire ?? 0) - Math.max(0, stock.get(x.id) ?? 0) * (x.prixUnitaire ?? 0)).map((x) => [x.nom, `${nb(stock.get(x.id) ?? 0)} ${x.unite}`, `${nb(x.seuilAlerte)} ${x.unite}`, <span className={`tag ${etat(x)[1]}`}>{etat(x)[0]}</span>, x.peremption ? dateFr(x.peremption) : "—", x.prixUnitaire ? fcfa(x.prixUnitaire) : "—", x.prixUnitaire ? fcfa(Math.max(0, stock.get(x.id) ?? 0) * x.prixUnitaire) : "—", x.fournisseur ?? "—"]), total: `Total ${fcfa(valeur)}` })} />
      </div>
      {!btp && type === "intrant" && <SortiesParcelles mode="magasin" />}
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Panel titre="État du stock">
          {articles.length === 0 ? <Vide titre="Aucun article" texte="Ajoutez les intrants et produits à suivre." /> : (
            <div className="scroll-x"><table className="data-table min-w-[620px]"><thead><tr><th>Article</th><th>Stock</th><th>Seuil d'alerte</th><th>Péremption</th><th>État</th></tr></thead><tbody>
              {articles.map((x) => { const [l, c] = etat(x); return (
                <tr key={x.id}><td className="font-semibold">{x.nom}{x.fournisseur && <p className="text-xs font-normal text-muted-foreground">{x.fournisseur}</p>}</td><td className="whitespace-nowrap font-semibold tabular">{qu(Math.max(0, stock.get(x.id) ?? 0), x.unite)}</td><td className="whitespace-nowrap text-sm tabular">{qu(x.seuilAlerte, x.unite)}</td><td className="text-sm">{x.peremption ? dateFr(x.peremption) : "—"}</td><td><span className={`tag ${c}`}>{l}</span></td></tr>
              ); })}
            </tbody></table></div>
          )}
        </Panel>
        <Panel titre="Derniers mouvements">
          {mouvements.length === 0 ? <Vide titre="Aucun mouvement" texte="Les entrées et sorties apparaissent ici." /> : mouvements.slice(0, 12).map((m) => {
            const art = a.articles.find((x) => x.id === m.articleId);
            return (
              <div key={m.id} className="alert-row">
                <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md ${m.sens === "entree" ? "bg-[color-mix(in_srgb,var(--success)_12%,white)] text-success" : "bg-secondary text-primary"}`}>{m.sens === "entree" ? <PackagePlus size={15} /> : <PackageMinus size={15} />}</span>
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-snug">{m.sens === "entree" ? "+" : "−"}{qu(m.quantite, art?.unite ?? "")} · {art?.nom}</p><p className="text-xs leading-5 text-muted-foreground">{dateFr(m.date)} · {m.motif}{m.projetId ? ` · ${nomParcelle(m.projetId, m.uniteId!)}` : ""} · {nomUser(m.auteurId)}</p></div>
              </div>
            );
          })}
        </Panel>
      </div>
      {!btp && <InventairePhysique type={type} ouvert={inventaire} setOuvert={setInventaire} />}
      <Dialog ouvert={!!mvt} fermer={() => setMvt(null)} icone={mvt === "entree" ? PackagePlus : PackageMinus} titre={`${mvt === "entree" ? "Entrée" : "Sortie"} · ${btp ? "matériaux" : type === "intrant" ? "intrants" : "récolte"}`} sousTitre={mvt === "sortie" && type === "intrant" ? (btp ? "Le lot bénéficiaire est obligatoire." : "La parcelle bénéficiaire est obligatoire. Le chef d'équipe devra confirmer sur place la quantité appliquée, photo à l'appui.") : mvt === "entree" && type === "recolte" ? "La parcelle d'origine est obligatoire (traçabilité)." : "Inscrit au journal d'audit."} pied={<><button className="btn btn-outline" onClick={() => setMvt(null)}>Annuler</button><button className="btn btn-primary" onClick={ok}><Check />Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Article"><select className="input" value={f.article} onChange={(e) => setF({ ...f, article: e.target.value })}><option value="">Choisir</option>{articles.map((x) => <option key={x.id} value={x.id}>{x.nom} · stock {qu(Math.max(0, stock.get(x.id) ?? 0), x.unite)}</option>)}</select></Field>
          <Field label="Quantité"><input className="input tabular" inputMode="decimal" value={f.quantite} onChange={(e) => setF({ ...f, quantite: e.target.value })} /></Field>
          <Field label="Date"><input type="date" className="input" value={f.date} max={aujourdhui()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={(mvt === "sortie" && type === "intrant") || (mvt === "entree" && type === "recolte") ? (btp ? "Lot" : "Parcelle") : (btp ? "Lot (facultatif)" : "Parcelle (facultatif)")}><SelectParcelle parcelles={parcelles} val={f.parc} set={(v) => setF({ ...f, parc: v })} /></Field>
          <div className="sm:col-span-2"><Field label="Motif / référence"><input className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder={mvt === "sortie" && type === "recolte" ? "Ex. : vente grossiste, bon n° 12" : "Ex. : bon de livraison n° 45"} /></Field></div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
      <Dialog ouvert={nouvel} fermer={() => setNouvel(false)} icone={Package} titre={`Nouvel article · ${btp ? "matériau" : type === "intrant" ? "intrant" : "récolte"}`} pied={<><button className="btn btn-outline" onClick={() => setNouvel(false)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        if (!na.nom.trim()) return;
        modifierAgri("Article créé", na.nom.trim(), type, (x, ag) => ({ ...x, agri: { ...ag, articles: [...ag.articles, { id: uid("ar"), nom: na.nom.trim(), type, unite: na.unite, seuilAlerte: Number(na.seuil) || 0, peremption: na.peremption || undefined, fournisseur: na.fournisseur || undefined, prixUnitaire: Number(na.prix.replace(/\D/g, "")) || undefined }] } }));
        setNouvel(false); setNa({ nom: "", unite: "sac", seuil: "", peremption: "", fournisseur: "", prix: "" }); toast("Article créé.");
      }}>Créer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Désignation"><input className="input" value={na.nom} onChange={(e) => setNa({ ...na, nom: e.target.value })} placeholder={btp ? "Ex. : Ciment CPJ 42,5" : type === "intrant" ? "Ex. : NPK 20-10-10" : "Ex. : Maïs grain sec"} /></Field>
          <Field label="Unité"><select className="input" value={na.unite} onChange={(e) => setNa({ ...na, unite: e.target.value })}>{[...new Set(["sac", "kg", "litre", "tonne", "carton", "caisse", ...(d ? unitesDe(d).filter((u) => !["ha", "m²"].includes(u)) : [])])].map((u) => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Seuil d'alerte"><input className="input tabular" inputMode="numeric" value={na.seuil} onChange={(e) => setNa({ ...na, seuil: e.target.value })} /></Field>
          <Field label="Date de péremption"><input type="date" className="input" value={na.peremption} onChange={(e) => setNa({ ...na, peremption: e.target.value })} /></Field>
          <Field label={type === "intrant" ? "Fournisseur" : "Acheteur habituel"}><input className="input" value={na.fournisseur} onChange={(e) => setNa({ ...na, fournisseur: e.target.value })} /></Field>
          <Field label={`Prix unitaire (${devise()})`}><input className="input tabular" inputMode="numeric" value={na.prix} onChange={(e) => setNa({ ...na, prix: e.target.value })} /></Field>
        </div>
      </Dialog>
    </div>
  );
}

// ═══════════════════════ CAHIER DE CULTURE ═══════════════════════
const TYPES: Record<TypeNote, [string, typeof CloudRain]> = { meteo: ["Météo", CloudRain], maladie: ["Maladie / ravageur", Bug], traitement: ["Traitement", SprayCan], visite: ["Visite du conseiller", Stethoscope], observation: ["Observation", Eye], application: ["Intrant appliqué", PackageCheck] };

export function CahierCulture() {
  const g = useAgri();
  const { d, moi, a, vis, parcelles, nomParcelle, lectureSeule, modifierAgri, nomUser } = g;
  const toast = useToast();
  const [filtre, setFiltre] = useState("");
  const [type, setType] = useState<"" | TypeNote>("");
  const [ouvert, setOuvert] = useState(false);
  const [f, setF] = useState({ parc: "", date: aujourdhui(), type: "observation" as TypeNote, texte: "", produit: "", recommandation: "", surface: "" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const r = moi.role;
  const notes = a.cahier.filter((n) => vis.has(n.projetId) && (!filtre || `${n.projetId}|${n.uniteId}` === filtre) && (!type || n.type === type)).sort((x, y) => (x.date < y.date ? 1 : -1));
  const derniersTraitements = a.cahier.filter((n) => vis.has(n.projetId) && n.type === "traitement").sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 5);
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Exploitation · suivi technique" titre="Cahier de culture" texte="Météo, maladies et ravageurs, traitements, visites du vétérinaire ou du conseiller : en agriculture, le climat décide aussi. Ce cahier explique les écarts de rendement et sert de traçabilité aux acheteurs."
        action={!lectureSeule && peut.ecrireCahier(r) && <button className="btn btn-primary" onClick={() => { setOuvert(true); setF({ ...f, type: r === "conseiller" ? "visite" : "observation" }); }}><NotebookPen />Nouvelle note</button>} />
      <div className="filtres">
        <Field label="Parcelle"><select className="select-field" value={filtre} onChange={(e) => setFiltre(e.target.value)}><option value="">Toutes</option>{parcelles.map((x) => <option key={x.cle} value={x.cle}>{x.nom}</option>)}</select></Field>
        <Field label="Type"><select className="select-field" value={type} onChange={(e) => setType(e.target.value as TypeNote | "")}><option value="">Tous</option>{Object.entries(TYPES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel titre={`${nb(notes.length)} notes`}>
          {notes.length === 0 ? <Vide titre="Cahier vide" texte="Notez la pluie, les attaques, les traitements et les visites au fil de la campagne." /> : notes.map((n) => {
            const [l, I] = TYPES[n.type];
            const auteur = d.utilisateurs.find((u) => u.id === n.auteurId);
            return (
              <div key={n.id} className="alert-row">
                <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md ${n.type === "maladie" ? "bg-[color-mix(in_srgb,var(--destructive)_10%,white)] text-destructive" : n.type === "meteo" ? "bg-secondary text-primary" : "bg-muted text-foreground"}`}><I size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug">{l} · {nomParcelle(n.projetId, n.uniteId)}</p>
                  <p className="mt-1 text-sm leading-6">{n.texte}</p>
                  {n.produit && <p className="mt-1 text-xs leading-5 text-muted-foreground">Produit : {n.produit}{n.surfaceHa ? ` · surface traitée ${n.surfaceHa.toLocaleString("fr-FR")} ha` : ""}</p>}
                  {n.recommandation && <p className="mt-1.5 rounded-md bg-secondary px-3 py-2 text-xs leading-5"><b>Recommandation :</b> {n.recommandation}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{dateFr(n.date)} · {nomUser(n.auteurId)}{auteur ? ` (${nomRole(auteur.role)})` : ""}</p>
                </div>
              </div>
            );
          })}
        </Panel>
        <Panel titre="Traçabilité : derniers traitements">
          {derniersTraitements.length === 0 ? <Vide titre="Aucun traitement" texte="Les traitements notés ici figurent dans l'offre envoyée aux acheteurs." /> : derniersTraitements.map((n) => (
            <div key={n.id} className="alert-row"><SprayCan size={16} className="mt-0.5 shrink-0 text-primary" /><div><p className="text-sm font-semibold leading-snug">{n.produit || n.texte}</p><p className="text-xs leading-5 text-muted-foreground">{dateFr(n.date)} · {nomParcelle(n.projetId, n.uniteId)}{n.surfaceHa ? ` · ${n.surfaceHa.toLocaleString("fr-FR")} ha` : ""}</p></div></div>
          ))}
        </Panel>
      </div>
      <Dialog ouvert={ouvert} fermer={() => setOuvert(false)} icone={NotebookPen} titre="Nouvelle note de culture" pied={<><button className="btn btn-outline" onClick={() => setOuvert(false)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        if (!f.parc || f.texte.trim().length < 3) return setErr("Choisissez la parcelle et décrivez ce qui a été observé ou fait.");
        if (f.type === "traitement" && (!f.produit.trim() || !(Number(f.surface.replace(",", ".")) > 0))) return setErr("Indiquez le produit, la dose et la surface traitée : ils figurent dans la traçabilité.");
        const [pid, unid] = f.parc.split("|");
        modifierAgri("Note de culture", nomParcelle(pid, unid), `${TYPES[f.type][0]} · ${f.texte.slice(0, 80)}`, (x, ag) => ({ ...x, agri: { ...ag, cahier: [{ id: uid("n"), projetId: pid, uniteId: unid, date: f.date, type: f.type, texte: f.texte.trim(), produit: f.produit.trim() || undefined, surfaceHa: Number(f.surface.replace(",", ".")) || undefined, recommandation: f.recommandation.trim() || undefined, auteurId: moi.id } as NoteCulture, ...ag.cahier] } }));
        setOuvert(false); setErr(""); setF({ parc: "", date: aujourdhui(), type: "observation", texte: "", produit: "", recommandation: "", surface: "" }); toast("Note ajoutée au cahier de culture.");
      }}>Enregistrer</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Parcelle"><SelectParcelle parcelles={parcelles} val={f.parc} set={(v) => setF({ ...f, parc: v })} /></Field>
          <Field label="Date"><input type="date" className="input" value={f.date} max={aujourdhui()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <div className="sm:col-span-2"><p className="field mb-2"><span>Type de note</span></p><div className="flex flex-wrap gap-2">{(Object.keys(TYPES) as TypeNote[]).filter((k) => k !== "application").map((k) => { const [l, I] = TYPES[k]; return <button type="button" key={k} onClick={() => setF({ ...f, type: k })} className={`btn btn-sm ${f.type === k ? "btn-primary" : "btn-outline"}`}><I />{l}</button>; })}</div></div>
          <div className="sm:col-span-2"><Field label="Description"><textarea className="input" value={f.texte} onChange={(e) => setF({ ...f, texte: e.target.value })} placeholder={f.type === "meteo" ? "Ex. : forte pluie, 38 mm, ravinement en bas de parcelle" : f.type === "maladie" ? "Ex. : chenilles légionnaires sur 20 % des plants" : "Ce qui a été observé ou fait"} /></Field></div>
          {f.type === "traitement" && <Field label="Surface traitée (ha)"><input className="input tabular" inputMode="decimal" value={f.surface} onChange={(e) => setF({ ...f, surface: e.target.value.replace(/[^\d.,]/g, "") })} placeholder="Ex. : 1,5" /></Field>}
          {(f.type === "traitement" || f.type === "visite") && <Field label="Produit / dose"><input className="input" value={f.produit} onChange={(e) => setF({ ...f, produit: e.target.value })} placeholder="Ex. : Emamectine 1 L/ha" /></Field>}
          {(f.type === "visite" || f.type === "maladie") && <Field label="Recommandation"><input className="input" value={f.recommandation} onChange={(e) => setF({ ...f, recommandation: e.target.value })} placeholder="Ex. : traiter avant jeudi, repasser dans 10 jours" /></Field>}
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </div>
  );
}

// ═══════════════════════ RAPPORTS POUR LES ACTEURS EXTERNES ═══════════════════════
type Rapport = "tracabilite" | "acheteur" | "bailleur" | "minader" | "travail";
const RAPPORTS: { id: Rapport; titre: string; pour: string; texte: string; icone: typeof Store; cache: string }[] = [
  { id: "tracabilite", titre: "Fiche de traçabilité de la récolte", pour: "Grossistes, industries de transformation, exportateurs", texte: "Parcelles récoltées avec leurs coordonnées, dates et quantités, chaque traitement et chaque intrant appliqué (produit, dose, surface, date), maladies et guérisons, délai entre le dernier traitement et la récolte. Code de vérification.", icone: ShieldCheck, cache: "Jamais le coût de production ni la marge" },
  { id: "acheteur", titre: "Offre de récolte", pour: "Acheteurs : grossistes, bayam-sellam, coopératives, transformateurs", texte: "Quantités disponibles, période, prix proposé et traçabilité (parcelles, traitements).", icone: Store, cache: "Jamais le coût de production ni la marge" },
  { id: "bailleur", titre: "Rapport de campagne", pour: "Bailleurs, ONG, banques agricoles", texte: "Budget utilisé, surfaces, rendement par hectare, emplois créés.", icone: Landmark, cache: "Aucune donnée personnelle des ouvriers" },
  { id: "minader", titre: "Déclaration de campagne", pour: "MINADER / délégation d'agriculture", texte: "Superficies et productions par culture et par campagne.", icone: Building2, cache: "Aucune donnée financière" },
  { id: "travail", titre: "État de la main-d'œuvre", pour: "CNPS / inspection du travail", texte: "Journaliers employés, jours travaillés et sommes versées.", icone: Users, cache: "Aucune donnée de marge" },
];

export function Rapports() {
  const g = useAgri();
  const { d, moi, a, projets } = g;
  const [ouvert, setOuvert] = useState<Rapport | null>(null);
  const [campagne, setCampagne] = useState("");
  const [prix, setPrix] = useState<Record<string, string>>({});
  if (!d || !moi) return null;
  const cibles = projets.filter((p) => !campagne || p.id === campagne);
  const recolte = (p: Projet) => d.avancements.filter((x) => x.projetId === p.id && x.statut === "validee").reduce((s, x) => s + (x.recolteKg ?? 0) - (x.perteKg ?? 0), 0);
  const prevu = (p: Projet) => p.unites.reduce((s, u) => s + u.quantite * (u.rendementPrevuKgHa ?? 0), 0);
  const vendu = (p: Projet) => d.recettes.filter((x) => x.projetId === p.id && x.type === "vente").reduce((s, x) => s + (x.quantiteKg ?? 0), 0);
  const imprimer = () => { document.body.classList.add("imprime-rapport"); setTimeout(() => { print(); document.body.classList.remove("imprime-rapport"); }, 50); };
  const r = RAPPORTS.find((x) => x.id === ouvert);
  const pts = a.pointages.filter((p) => cibles.some((c) => c.id === p.projetId));
  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Exploitation · acteurs externes" titre="Rapports et documents" texte="Les acteurs externes n'entrent jamais dans l'application : ils reçoivent un document préparé pour eux, qui ne montre que ce qui les concerne." />
      <div className="filtres"><Field label="Campagne"><select className="select-field" value={campagne} onChange={(e) => setCampagne(e.target.value)}><option value="">Toutes les campagnes</option>{projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select></Field></div>
      <div className="grid gap-4 md:grid-cols-2">
        {RAPPORTS.map((x) => (
          <button key={x.id} onClick={() => setOuvert(x.id)} className="categorie-tile text-left">
            <span className="categorie-icone"><x.icone size={22} /></span>
            <span className="block text-base font-bold">{x.titre}</span>
            <span className="mt-0.5 block text-xs font-semibold text-primary">{x.pour}</span>
            <span className="mt-2 block text-sm leading-6 text-muted-foreground">{x.texte}</span>
            <span className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-success"><Check size={14} />{x.cache}</span>
          </button>
        ))}
      </div>
      <Dialog large ouvert={!!r} fermer={() => setOuvert(null)} icone={FileText} titre={r?.titre ?? ""} sousTitre={`${d.entreprise.nom} · ${d.entreprise.ville} · édité le ${dateFr(aujourdhui())}`} pied={<><span className="mr-auto flex items-center gap-1.5 text-xs font-semibold text-success"><Check size={14} />{r?.cache}</span><button className="btn btn-outline" onClick={() => setOuvert(null)}>Fermer</button><button className="btn btn-primary" onClick={imprimer}><Printer />Imprimer / PDF</button></>}>
        <div className="rapport-doc">
          {ouvert === "acheteur" && cibles.map((p) => {
            const dispo = Math.max(0, recolte(p) - vendu(p));
            const reste = Math.max(0, prevu(p) - recolte(p));
            const trait = a.cahier.filter((n) => n.projetId === p.id && n.type === "traitement").sort((x, y) => (x.date < y.date ? -1 : 1));
            return (
              <section key={p.id} className="rapport-bloc">
                <h4>{p.unites[0]?.culture ?? p.nom} · {p.nom}</h4>
                <table className="data-table"><tbody>
                  <tr><td>Disponible en magasin</td><td className="tabular font-semibold">{kg(dispo)}</td></tr>
                  <tr><td>Récolte encore attendue</td><td className="tabular">{kg(reste)}{reste > 0 && ` · d'ici le ${dateFr(p.finPrevue)}`}</td></tr>
                  <tr><td>Prix proposé</td><td><input className="input w-40 tabular no-print" inputMode="numeric" placeholder={`${p.prixVenteKg ?? ""}`} value={prix[p.id] ?? ""} onChange={(e) => setPrix({ ...prix, [p.id]: e.target.value.replace(/\D/g, "") })} /><span className="tabular font-semibold">{" "}{fcfa(Number(prix[p.id] || p.prixVenteKg || 0))}/kg</span></td></tr>
                  <tr><td>Origine</td><td>{p.unites.map((u) => `${u.nom} (${u.quantite} ha)`).join(", ")} · {p.lieu}</td></tr>
                  <tr><td>Traitements appliqués</td><td>{trait.length ? trait.map((t) => `${dateFr(t.date)} : ${t.produit || t.texte}`).join(" ; ") : "Aucun traitement enregistré"}</td></tr>
                </tbody></table>
              </section>
            );
          })}
          {ouvert === "bailleur" && cibles.map((p) => {
            const budget = p.budget.reduce((s, l) => s + l.montant, 0);
            const utilise = d.depenses.filter((x) => x.projetId === p.id && x.statut === "validee").reduce((s, x) => s + x.montant, 0);
            const ha = p.unites.reduce((s, u) => s + u.quantite, 0);
            const pp = a.pointages.filter((x) => x.projetId === p.id);
            const jours = pp.reduce((s, x) => s + (a.ouvriers.find((o) => o.id === x.ouvrierId)?.mode === "jour" ? x.quantite : 1), 0);
            return (
              <section key={p.id} className="rapport-bloc">
                <h4>{p.nom}</h4>
                <table className="data-table"><tbody>
                  <tr><td>Budget de la campagne</td><td className="tabular">{fcfa(budget)}</td></tr>
                  <tr><td>Budget utilisé (dépenses validées)</td><td className="tabular font-semibold">{fcfa(utilise)} · {pct(budget ? (utilise / budget) * 100 : 0)}</td></tr>
                  <tr><td>Superficie</td><td className="tabular">{ha.toLocaleString("fr-FR")} ha</td></tr>
                  <tr><td>Rendement prévu</td><td className="tabular">{kg(ha ? prevu(p) / ha : 0)}/ha</td></tr>
                  <tr><td>Rendement obtenu à date</td><td className="tabular">{recolte(p) ? `${kg(recolte(p) / ha)}/ha` : "Récolte non commencée"}</td></tr>
                  <tr><td>Emplois créés</td><td className="tabular">{nb(new Set(pp.map((x) => x.ouvrierId)).size)} journaliers · {nb(jours)} jours de travail</td></tr>
                  <tr><td>Revenus versés aux journaliers</td><td className="tabular">{fcfa(pp.filter((x) => x.payeLe).reduce((s, x) => s + x.montant, 0))}</td></tr>
                </tbody></table>
              </section>
            );
          })}
          {ouvert === "tracabilite" && cibles.map((p) => <FicheTracabilite key={p.id} d={d} p={p} />)}
          {ouvert === "minader" && (
            <table className="data-table"><thead><tr><th>Campagne</th><th>Culture</th><th>Parcelle</th><th>Superficie</th><th>Production prévue</th><th>Récoltée à date</th></tr></thead><tbody>
              {cibles.flatMap((p) => p.unites.map((u) => {
                const rec = d.avancements.filter((x) => x.projetId === p.id && x.uniteId === u.id && x.statut === "validee").reduce((s, x) => s + (x.recolteKg ?? 0), 0);
                return <tr key={p.id + u.id}><td>{p.nom}</td><td>{u.culture ?? "—"}</td><td>{u.nom}</td><td className="tabular">{u.quantite.toLocaleString("fr-FR")} ha</td><td className="tabular">{kg(u.quantite * (u.rendementPrevuKgHa ?? 0))}</td><td className="tabular">{kg(rec)}</td></tr>;
              }))}
            </tbody></table>
          )}
          {ouvert === "travail" && (() => {
            const parOuvrier = a.ouvriers.map((o) => { const l = pts.filter((p) => p.ouvrierId === o.id); return { o, n: l.length, verse: l.filter((p) => p.payeLe).reduce((s, p) => s + p.montant, 0), du: l.filter((p) => !p.payeLe && p.statut === "validee").reduce((s, p) => s + p.montant, 0) }; }).filter((x) => x.n);
            return parOuvrier.length === 0 ? <Vide titre="Aucun pointage" texte="Aucun journalier pointé sur cette sélection." /> : (
              <table className="data-table"><thead><tr><th>Journalier</th><th>Mode de paie</th><th>Jours pointés</th><th>Sommes versées</th><th>Reste dû</th></tr></thead><tbody>
                {parOuvrier.map(({ o, n, verse, du }) => <tr key={o.id}><td>{o.nom}</td><td>{MODES[o.mode][0]}</td><td className="tabular">{nb(n)}</td><td className="tabular">{fcfa(verse)}</td><td className="tabular">{fcfa(du)}</td></tr>)}
              </tbody></table>
            );
          })()}
        </div>
      </Dialog>
    </div>
  );
}

/** Fiche de traçabilité d'une campagne : ce que l'acheteur veut savoir pour payer le juste prix */
function FicheTracabilite({ d, p }: { d: Donnees; p: Projet }) {
  const a = d.agri;
  const recoltes = d.avancements.filter((x) => x.projetId === p.id && x.statut === "validee" && (x.recolteKg ?? 0) > 0).sort((x, y) => (x.date < y.date ? -1 : 1));
  const interventions = (a?.cahier ?? []).filter((n) => n.projetId === p.id && (n.type === "traitement" || n.type === "application")).sort((x, y) => (x.date < y.date ? -1 : 1));
  const foyers = (a?.incidents ?? []).filter((i) => i.projetId === p.id);
  const nomU = (uid2: string) => p.unites.find((u) => u.id === uid2)?.nom ?? "—";
  const lignes = p.unites.map((u) => {
    const rec = recoltes.filter((x) => x.uniteId === u.id);
    const net = rec.reduce((s, x) => s + (x.recolteKg ?? 0) - (x.perteKg ?? 0), 0);
    const premiere = rec[0]?.date;
    const dernierTrait = (a?.cahier ?? []).filter((n) => n.projetId === p.id && n.uniteId === u.id && n.type === "traitement" && (!premiere || n.date <= premiere)).sort((x, y) => (x.date < y.date ? 1 : -1))[0];
    const pf = a?.foncier?.parcelles.find((x) => x.id === u.parcelleId);
    return { u, net, rec, premiere, dernierTrait, gps: pf ? centre(pf.polygone) : null, delai: premiere && dernierTrait ? ecartJours(dernierTrait.date, premiere) : null };
  });
  const contenu = JSON.stringify({ e: d.entreprise.nom, p: p.id, l: lignes.map((l) => [l.u.id, l.net, l.premiere]), i: interventions.map((n) => [n.date, n.uniteId, n.produit, n.surfaceHa]), f: foyers.map((f) => [f.maladie, f.statut, f.detecteLe]) });
  const code = sha256(contenu).slice(0, 12).toUpperCase().replace(/(.{4})(?!$)/g, "$1-");
  return (
    <section className="rapport-bloc">
      <h4>{p.unites[0]?.culture && !p.nom.toLowerCase().startsWith(p.unites[0].culture.toLowerCase()) ? `${p.unites[0].culture} · ` : ""}{p.nom} · {p.lieu}</h4>
      <p className="mb-3 text-xs text-muted-foreground">Campagne du {dateFr(p.debutPrevu)} au {dateFr(p.finPrevue)} · {p.unites.reduce((s, u) => s + u.quantite, 0).toLocaleString("fr-FR")} ha · code de vérification <b className="tabular text-foreground">{code}</b></p>
      <table className="data-table multi"><thead><tr><th>Parcelle</th><th>Surface</th><th>Coordonnées GPS</th><th>Récolte</th><th>Dernier traitement avant récolte</th></tr></thead><tbody>
        {lignes.map((l) => <tr key={l.u.id}><td>{l.u.nom}</td><td className="tabular">{l.u.quantite.toLocaleString("fr-FR")} ha</td><td className="tabular">{l.gps ? `${l.gps[0].toFixed(5)}, ${l.gps[1].toFixed(5)}` : "—"}</td><td className="tabular">{l.net ? `${kg(l.net)} nets · ${l.rec.map((x) => dateFr(x.date)).join(", ")}` : "Pas encore récoltée"}</td><td>{l.dernierTrait ? `${l.dernierTrait.produit ?? l.dernierTrait.texte} le ${dateFr(l.dernierTrait.date)}${l.delai !== null ? ` · ${l.delai} jours avant la récolte` : ""}` : "Aucun traitement phytosanitaire"}</td></tr>)}
      </tbody></table>
      <p className="eyebrow mb-2 mt-4">Traitements et intrants appliqués</p>
      {interventions.length === 0 ? <p className="text-sm text-muted-foreground">Aucun traitement ni intrant enregistré sur cette campagne.</p> : (
        <table className="data-table multi"><thead><tr><th>Date</th><th>Parcelle</th><th>Nature</th><th>Produit et dose</th><th>Surface</th></tr></thead><tbody>
          {interventions.map((n) => <tr key={n.id}><td className="tabular">{dateFr(n.date)}</td><td>{nomU(n.uniteId)}</td><td>{n.type === "traitement" ? "Traitement" : "Intrant appliqué"}</td><td>{n.produit ?? n.texte}</td><td className="tabular">{n.surfaceHa ? `${n.surfaceHa.toLocaleString("fr-FR")} ha` : `${(p.unites.find((u) => u.id === n.uniteId)?.quantite ?? 0).toLocaleString("fr-FR")} ha (parcelle)`}</td></tr>)}
        </tbody></table>
      )}
      <p className="eyebrow mb-2 mt-4">Santé des cultures</p>
      {foyers.length === 0 ? <p className="text-sm text-muted-foreground">Aucune maladie ni attaque de ravageur signalée.</p> : (
        <table className="data-table"><tbody>{foyers.map((f) => <tr key={f.id}><td>{f.maladie} · {nomU(f.uniteId)}</td><td>Détectée le {dateFr(f.detecteLe)} sur {f.surfacePct} % de la parcelle · {f.statut === "gueri" ? `guérie le ${dateFr(f.clotureLe ?? "")}` : f.statut === "perdu" ? "parcelle perdue" : "en cours de traitement : parcelle bloquée"}</td></tr>)}</tbody></table>
      )}
      <p className="mt-4 text-xs leading-5 text-muted-foreground">Établi à partir du registre de l'exploitation : chaque saisie y est datée, signée par son auteur et inscrite au journal d'audit scellé. Le code de vérification change si une seule donnée de cette fiche est modifiée.</p>
      <div className="grid grid-cols-2 gap-6 pt-6 text-xs text-muted-foreground"><p className="border-t pt-2">L'exploitant : nom, date, signature</p><p className="border-t pt-2">L'acheteur : visa</p></div>
    </section>
  );
}

// ═══════════════════════ SANTÉ DES CULTURES ═══════════════════════
const MALADIES = ["Chenille légionnaire d'automne", "Mildiou", "Mosaïque du manioc", "Pourriture des fruits", "Rouille", "Flétrissement bactérien", "Pucerons", "Nématodes", "Criquets / sauterelles", "Autre"];
const ETAT_INC: Record<StatutIncident, [string, string]> = {
  detecte: ["Infectée, non traitée", "tag-rejet"], en_traitement: ["En traitement", "tag-attente"], surveillance: ["Sous surveillance", "tag-attente"], gueri: ["Guérie", "tag-ok"], perdu: ["Perdue", "tag-rejet"],
};
const joursDepuis = (iso: string) => Math.round((new Date(aujourdhui() + "T12:00").getTime() - new Date(iso + "T12:00").getTime()) / 86400000);

export function SanteCultures() {
  const g = useAgri();
  const { d, moi, a, vis, parcelles, nomParcelle, lectureSeule, modifierAgri, nomUser } = g;
  const toast = useToast();
  const [signaler, setSignaler] = useState(false);
  const [traiter, setTraiter] = useState<Incident | null>(null);
  const [controler, setControler] = useState<Incident | null>(null);
  const [voirClos, setVoirClos] = useState(false);
  const [f, setF] = useState({ parc: "", maladie: MALADIES[0], autre: "", gravite: "moyenne" as Incident["gravite"], surface: "", note: "", date: aujourdhui() });
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [t, setT] = useState({ produit: "", dose: "", date: aujourdhui(), controle: "", surface: "" });
  const [c, setC] = useState({ resultat: "gueri" as "gueri" | "surveillance" | "retraiter" | "perdu", perte: "", note: "" });
  const [err, setErr] = useState("");
  if (!d || !moi) return null;
  const r = moi.role;
  const ecrit = !lectureSeule && peut.ecrireCahier(r);
  const R = regles(d);
  const incidents = (a.incidents ?? []).filter((i) => vis.has(i.projetId)).sort((x, y) => (x.detecteLe < y.detecteLe ? 1 : -1));
  const actifs = incidents.filter((i) => i.statut === "detecte" || i.statut === "en_traitement" || i.statut === "surveillance");
  const nonTraites = actifs.filter((i) => i.statut === "detecte" && joursDepuis(i.detecteLe) >= R.incidentJours);
  const perte = incidents.reduce((s, i) => s + (i.perteKg ?? 0), 0);
  const etatParcelle = (pid: string, unid: string) => {
    const l = actifs.filter((i) => i.projetId === pid && i.uniteId === unid);
    if (!l.length) return { niveau: 0, l };
    return { niveau: l.some((i) => i.statut === "detecte" || i.gravite === "forte") ? 2 : 1, l };
  };
  const foncier = a.foncier;
  const parcelleF = (pid: string, unid: string) => { const u = d.projets.find((x) => x.id === pid)?.unites.find((x) => x.id === unid); return foncier?.parcelles.find((x) => x.id === u?.parcelleId); };
  const surfaceUnite = (pid: string, unid: string) => d.projets.find((x) => x.id === pid)?.unites.find((x) => x.id === unid)?.quantite ?? 0;
  /** Urgence d'un foyer : critique (non traité au-delà du seuil fixe, ou grave et non traité), élevée (non traité), modérée (en traitement), faible (surveillance) */
  const urgence = (i: Incident): [string, string] => i.statut === "detecte" ? (joursDepuis(i.detecteLe) >= R.incidentJours || i.gravite === "forte" ? ["Urgence critique", "tag-rejet"] : ["Urgence élevée", "tag-rejet"]) : i.statut === "en_traitement" ? ["Urgence modérée", "tag-attente"] : i.statut === "surveillance" ? ["Suivi post-traitement", "tag-btp"] : ["Clos", "tag-ok"];
  const localiser = () => {
    if (!navigator.geolocation) return toast("La localisation n'est pas disponible sur cet appareil : touchez le plan à l'endroit du foyer.");
    navigator.geolocation.getCurrentPosition((p) => setPos([Math.round(p.coords.latitude * 1e6) / 1e6, Math.round(p.coords.longitude * 1e6) / 1e6]), () => toast("Position indisponible : autorisez la localisation, ou touchez le plan à l'endroit du foyer."), { enableHighAccuracy: true, timeout: 15000 });
  };
  const noteCahier = (pid: string, unid: string, type: NoteCulture["type"], texte: string, extra: Partial<NoteCulture> = {}): NoteCulture => ({ id: uid("n"), projetId: pid, uniteId: unid, date: aujourdhui(), type, texte, auteurId: moi.id, ...extra });
  const majIncident = (inc: Incident, action: string, detail: string, champs: Partial<Incident>, note?: NoteCulture) =>
    modifierAgri(action, nomParcelle(inc.projetId, inc.uniteId), detail, (x, ag) => ({ ...x, agri: { ...ag, incidents: (ag.incidents ?? []).map((i) => (i.id === inc.id ? { ...i, ...champs } : i)), cahier: note ? [note, ...ag.cahier] : ag.cahier } }));

  return (
    <div className="space-y-6 page-enter">
      <Entete sur="Exploitation · santé des cultures" titre="Santé des parcelles" texte={`Chaque foyer de maladie ou de ravageur est suivi de sa détection à sa guérison : localisation, traitements, contrôles, pertes. Une parcelle infectée est bloquée (aucun nouveau stade ni récolte) jusqu'à sa guérison ; sans traitement sous ${R.incidentJours * 24} heures, elle déclenche une alerte rouge.`}
        action={ecrit && <button className="btn btn-primary" onClick={() => { setSignaler(true); setErr(""); }}><Bug />Signaler une maladie</button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Foyers actifs" icone={Bug} valeur={nb(actifs.length)} sous={`${nb(new Set(actifs.map((i) => i.projetId + i.uniteId)).size)} parcelles concernées`}
          detail={() => ({ texte: "Foyers de maladie ou de ravageurs en cours sur les parcelles.", colonnes: ["Maladie ou ravageur", "Parcelle", "Détecté le", "Gravité", "Surface touchée", "Statut", "Traitements", "Signalé par"], vide: "Aucun foyer actif.", lignes: actifs.map((i) => [i.maladie, nomParcelle(i.projetId, i.uniteId), dateFr(i.detecteLe), i.gravite, `${nb(i.surfacePct)} %`, i.statut.replace("_", " "), i.traitements.length ? i.traitements.map((t) => `${dateFr(t.date)} ${t.produit}`).join(" ; ") : "Aucun", g.nomUser(i.auteurId)]) })} />
        <Metric label="Infectées non traitées" icone={AlertTriangle} ton="accent" ligne="line-2" valeur={<span className={nonTraites.length ? "text-destructive" : ""}>{nb(nonTraites.length)}</span>} sous={`Alerte après ${R.incidentJours} jour${R.incidentJours > 1 ? "s" : ""} sans traitement`}
          detail={() => ({ texte: `Foyers détectés depuis au moins ${R.incidentJours} jour${R.incidentJours > 1 ? "s" : ""} sans traitement.`, colonnes: ["Maladie ou ravageur", "Parcelle", "Détecté le", "Jours sans traitement", "Gravité", "Surface touchée", "Signalé par"], vide: "Tous les foyers sont traités.", lignes: nonTraites.map((i) => [i.maladie, nomParcelle(i.projetId, i.uniteId), dateFr(i.detecteLe), <b className="text-destructive">{nb(joursDepuis(i.detecteLe))} j</b>, i.gravite, `${nb(i.surfacePct)} %`, g.nomUser(i.auteurId)]) })} />
        <Metric label="Traitements appliqués" icone={SprayCan} ton="chart-4" ligne="line-3" valeur={nb(incidents.reduce((s, i) => s + i.traitements.length, 0))} sous="Inscrits aussi au cahier de culture"
          detail={() => ({ texte: "Chaque traitement appliqué sur les foyers.", colonnes: ["Date", "Produit", "Dose", "Maladie", "Parcelle", "Surface traitée", "Appliqué par"], lignes: incidents.flatMap((i) => i.traitements.map((t) => ({ t, i }))).sort((x, y) => (x.t.date < y.t.date ? 1 : -1)).map(({ t, i }) => [dateFr(t.date), t.produit, t.dose, i.maladie, nomParcelle(i.projetId, i.uniteId), t.surfaceHa ? `${nb(t.surfaceHa)} ha` : "—", g.nomUser(t.parId)]) })} />
        <Metric label="Pertes dues aux maladies" icone={Wheat} ton="success" ligne="line-1" valeur={kg(perte)} sous="Estimées à la clôture des foyers"
          detail={() => ({ texte: "Pertes estimées à la clôture de chaque foyer.", colonnes: ["Maladie ou ravageur", "Parcelle", "Détecté le", "Clos le", "Perte"], vide: "Aucune perte déclarée.", lignes: incidents.filter((i) => (i.perteKg ?? 0) > 0).sort((x, y) => (y.perteKg ?? 0) - (x.perteKg ?? 0)).map((i) => [i.maladie, nomParcelle(i.projetId, i.uniteId), dateFr(i.detecteLe), i.clotureLe ? dateFr(i.clotureLe) : "En cours", kg(i.perteKg ?? 0)]), total: `Total ${kg(perte)}` })} />
      </div>
      <Panel titre="État sanitaire par parcelle">
        <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
          {parcelles.map((x) => {
            const e = etatParcelle(x.p.id, x.u.id);
            return (
              <div key={x.cle} className={`sante-tuile sante-${e.niveau}`}>
                <p className="flex items-center justify-between gap-2"><span className="text-sm font-bold leading-snug">{x.u.nom}</span><span className={`tag ${e.niveau === 2 ? "tag-rejet" : e.niveau === 1 ? "tag-attente" : "tag-ok"}`}>{e.niveau === 2 ? "Alerte" : e.niveau === 1 ? "Sous suivi" : "Saine"}</span></p>
                <p className="text-xs text-muted-foreground">{x.p.nom} · {x.u.culture ?? ""} · {x.u.quantite} ha</p>
                {e.l.map((i) => <p key={i.id} className="mt-2 text-xs leading-5"><b>{i.maladie}</b> · {i.surfacePct} % · {ETAT_INC[i.statut][0].toLowerCase()} depuis {joursDepuis(i.detecteLe)} j</p>)}
                {e.niveau > 0 && <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-destructive"><Lock size={12} />Bloquée jusqu'à la guérison</p>}
              </div>
            );
          })}
        </div>
      </Panel>
      <Panel titre={`Foyers de maladie · ${nb(voirClos ? incidents.length : actifs.length)}`} action={<label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={voirClos} onChange={(e) => setVoirClos(e.target.checked)} className="accent-[var(--primary)]" />Afficher les foyers clos</label>}>
        {(voirClos ? incidents : actifs).length === 0 ? <Vide titre="Aucun foyer actif" texte="Toutes les parcelles sont saines. Signalez la moindre attaque dès qu'elle est vue : plus le traitement est rapide, plus la perte est faible." /> : (voirClos ? incidents : actifs).map((i) => {
          const dernier = i.traitements[i.traitements.length - 1];
          return (
            <div key={i.id} className="alert-row items-start">
              <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md ${i.statut === "detecte" ? "bg-[color-mix(in_srgb,var(--destructive)_10%,white)] text-destructive" : "bg-muted text-foreground"}`}><Bug size={16} /></span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold leading-snug">{i.maladie} · {nomParcelle(i.projetId, i.uniteId)} <span className={`tag ${ETAT_INC[i.statut][1]}`}>{ETAT_INC[i.statut][0]}</span>{i.gravite === "forte" && <span className="tag tag-rejet">Grave</span>}{(i.statut === "detecte" || i.statut === "en_traitement" || i.statut === "surveillance") && <span className={`tag ${urgence(i)[1]}`}>{urgence(i)[0]}</span>}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Détectée le {dateFr(i.detecteLe)} par {nomUser(i.auteurId)} · {i.surfacePct} % de la parcelle · gravité {i.gravite}{i.note ? ` · ${i.note}` : ""}</p>
                {i.position && <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs leading-5 text-muted-foreground"><MapPin size={12} />Foyer localisé : {i.position[0].toFixed(5)}, {i.position[1].toFixed(5)}{foncier && <a className="font-semibold text-primary underline-offset-2 hover:underline" href="#/app/carte">voir sur le plan</a>}</p>}
                {i.traitements.length > 0 && <p className="mt-1 text-xs leading-5">Traitements : {i.traitements.map((x) => `${dateFr(x.date)} ${x.produit}${x.dose ? " (" + x.dose + ")" : ""}${x.surfaceHa ? " sur " + x.surfaceHa.toLocaleString("fr-FR") + " ha" : ""}`).join(" ; ")}</p>}
                {(i.statut === "detecte" || i.statut === "en_traitement" || i.statut === "surveillance") && <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-destructive"><Lock size={12} />Parcelle bloquée : aucun nouveau stade ni récolte jusqu'à la guérison.</p>}
                {i.prochainControle && (i.statut === "en_traitement" || i.statut === "surveillance") && <p className={`mt-1 text-xs font-semibold ${i.prochainControle < aujourdhui() ? "text-destructive" : "text-muted-foreground"}`}>Prochain contrôle : {dateFr(i.prochainControle)}{i.prochainControle < aujourdhui() ? " (en retard)" : ""}</p>}
                {i.clotureLe && <p className="mt-1 text-xs text-muted-foreground">Clos le {dateFr(i.clotureLe)}{i.perteKg ? ` · perte estimée ${kg(i.perteKg)}` : ""}</p>}
                {!dernier && i.statut === "detecte" && <p className="mt-1 text-xs font-semibold text-destructive">Aucun traitement depuis {joursDepuis(i.detecteLe)} jour{joursDepuis(i.detecteLe) > 1 ? "s" : ""}.</p>}
              </div>
              {ecrit && (i.statut === "detecte" || i.statut === "en_traitement" || i.statut === "surveillance") && <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                <button className="btn btn-primary btn-sm" onClick={() => { setTraiter(i); setErr(""); setT({ produit: "", dose: "", date: aujourdhui(), controle: "", surface: String(Math.round(surfaceUnite(i.projetId, i.uniteId) * i.surfacePct) / 100).replace(".", ",") }); }}><SprayCan />Traiter</button>
                {i.traitements.length > 0 && <button className="btn btn-outline btn-sm" onClick={() => { setControler(i); setErr(""); setC({ resultat: "gueri", perte: "", note: "" }); }}><Eye />Contrôler</button>}
              </div>}
            </div>
          );
        })}
      </Panel>

      <Dialog ouvert={signaler} fermer={() => setSignaler(false)} icone={Bug} titre="Signaler une maladie ou un ravageur" sousTitre="Le foyer apparaît aussitôt dans les alertes et dans le rapport du jour." pied={<><button className="btn btn-outline" onClick={() => setSignaler(false)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        const surface = Number(f.surface.replace(",", "."));
        const maladie = f.maladie === "Autre" ? f.autre.trim() : f.maladie;
        if (!f.parc || !maladie || !surface || surface > 100) return setErr("Parcelle, maladie et surface touchée (1 à 100 %) sont obligatoires.");
        const [pid, unid] = f.parc.split("|");
        const pf = parcelleF(pid, unid);
        if (pos && pf && !pointDansPolygone(pos, pf.polygone)) return setErr(`Le point indiqué est hors de la parcelle « ${pf.nom} » sur le plan : touchez l'intérieur de la parcelle.`);
        const inc: Incident = { id: uid("inc"), projetId: pid, uniteId: unid, maladie, gravite: f.gravite, surfacePct: surface, detecteLe: f.date, auteurId: moi.id, statut: "detecte", traitements: [], note: f.note.trim() || undefined, position: pos ?? undefined };
        modifierAgri("Maladie signalée", nomParcelle(pid, unid), `${maladie} · ${surface} % · gravité ${f.gravite}`, (x, ag) => ({ ...x, agri: { ...ag, incidents: [inc, ...(ag.incidents ?? [])], cahier: [noteCahier(pid, unid, "maladie", `${maladie} sur environ ${surface} % de la parcelle (gravité ${f.gravite}).${f.note ? " " + f.note : ""}`, { date: f.date }), ...ag.cahier] } }));
        setSignaler(false); setPos(null); setF({ ...f, parc: "", surface: "", note: "", autre: "" }); toast("Maladie signalée : la parcelle est bloquée et l'alerte est envoyée au chef d'exploitation.");
      }}>Signaler</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Parcelle"><SelectParcelle parcelles={parcelles} val={f.parc} set={(v) => { setF({ ...f, parc: v }); setPos(null); }} /></Field></div>
          <Field label="Date de détection"><input type="date" className="input" value={f.date} max={aujourdhui()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Maladie ou ravageur"><select className="input" value={f.maladie} onChange={(e) => setF({ ...f, maladie: e.target.value })}>{MALADIES.map((m) => <option key={m}>{m}</option>)}</select></Field>
          {f.maladie === "Autre" ? <Field label="Préciser"><input className="input" value={f.autre} onChange={(e) => setF({ ...f, autre: e.target.value })} /></Field> : <Field label="Surface touchée (%)"><input className="input tabular" inputMode="decimal" value={f.surface} onChange={(e) => setF({ ...f, surface: e.target.value })} placeholder="Ex. : 20" /></Field>}
          {f.maladie === "Autre" && <Field label="Surface touchée (%)"><input className="input tabular" inputMode="decimal" value={f.surface} onChange={(e) => setF({ ...f, surface: e.target.value })} /></Field>}
          <div className="sm:col-span-2"><p className="field mb-2"><span>Gravité</span></p><div className="flex flex-wrap gap-2">{(["faible", "moyenne", "forte"] as const).map((x) => <button type="button" key={x} onClick={() => setF({ ...f, gravite: x })} className={`btn btn-sm ${f.gravite === x ? (x === "forte" ? "btn-danger" : "btn-primary") : "btn-outline"}`}>{x[0].toUpperCase() + x.slice(1)}</button>)}</div></div>
          <div className="sm:col-span-2"><Field label="Observation (facultatif)"><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex. : feuilles trouées, larves dans le cornet" /></Field></div>
          <div className="sm:col-span-2">
            <p className="field mb-2"><span>Localisation du foyer</span></p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={localiser}><Crosshair />Ma position (GPS)</button>
              {pos && <><span className="text-xs text-muted-foreground tabular">{pos[0].toFixed(5)}, {pos[1].toFixed(5)}</span><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPos(null)}>Effacer</button></>}
            </div>
            {f.parc && foncier && parcelleF(f.parc.split("|")[0], f.parc.split("|")[1]) ? (
              <div className="mt-3"><Plan foncier={foncier} choisie={parcelleF(f.parc.split("|")[0], f.parc.split("|")[1])!.id} onChoisir={() => {}} trace={{ cible: "foyer", points: [] }} onPoint={(g) => setPos([Math.round(g[0] * 1e6) / 1e6, Math.round(g[1] * 1e6) / 1e6])} fond={false} foyers={pos ? [{ id: "nouveau", position: pos, titre: "Foyer signalé", grave: f.gravite === "forte" }] : []} bloquees={new Set()} />
                <p className="mt-1 text-xs text-muted-foreground">Touchez le plan à l'endroit du foyer, dans la parcelle surlignée.</p></div>
            ) : <p className="mt-2 text-xs leading-5 text-muted-foreground">{f.parc ? "Cette parcelle n'est pas encore posée sur le plan de l'exploitation : utilisez la position GPS." : "Choisissez la parcelle pour placer le foyer sur le plan."}</p>}
          </div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={!!traiter} fermer={() => setTraiter(null)} icone={SprayCan} titre={`Traiter · ${traiter?.maladie ?? ""}`} sousTitre={traiter ? nomParcelle(traiter.projetId, traiter.uniteId) : ""} pied={<><button className="btn btn-outline" onClick={() => setTraiter(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        if (!traiter || !t.produit.trim()) return setErr("Le produit est obligatoire : il figure dans la traçabilité remise aux acheteurs.");
        const surfaceHa = Number(t.surface.replace(",", "."));
        if (!t.dose.trim() || !(surfaceHa > 0)) return setErr("La dose et la surface traitée sont obligatoires : elles figurent dans la traçabilité.");
        if (surfaceHa > surfaceUnite(traiter.projetId, traiter.uniteId) + 1e-9) return setErr(`La surface traitée dépasse la surface de la parcelle (${surfaceUnite(traiter.projetId, traiter.uniteId).toLocaleString("fr-FR")} ha).`);
        majIncident(traiter, "Traitement appliqué", `${traiter.maladie} · ${t.produit}${t.dose ? " " + t.dose : ""} · ${surfaceHa.toLocaleString("fr-FR")} ha`, { statut: "en_traitement", traitements: [...traiter.traitements, { id: uid("tr"), date: t.date, produit: t.produit.trim(), dose: t.dose.trim(), parId: moi.id, surfaceHa }], prochainControle: t.controle || undefined },
          noteCahier(traiter.projetId, traiter.uniteId, "traitement", `Traitement contre : ${traiter.maladie}.`, { date: t.date, produit: `${t.produit.trim()}${t.dose ? " " + t.dose.trim() : ""}`, surfaceHa }));
        setTraiter(null); toast("Traitement enregistré.");
      }}><Check />Enregistrer le traitement</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Produit"><input autoFocus className="input" value={t.produit} onChange={(e) => setT({ ...t, produit: e.target.value })} placeholder="Ex. : Emamectine benzoate" /></Field>
          <Field label="Dose"><input className="input" value={t.dose} onChange={(e) => setT({ ...t, dose: e.target.value })} placeholder="Ex. : 1 L/ha" /></Field>
          <Field label="Date du traitement"><input type="date" className="input" value={t.date} max={aujourdhui()} onChange={(e) => setT({ ...t, date: e.target.value })} /></Field>
          <Field label="Prochain contrôle"><input type="date" className="input" value={t.controle} min={aujourdhui()} onChange={(e) => setT({ ...t, controle: e.target.value })} /></Field>
          <Field label="Surface traitée (ha)"><input className="input tabular" inputMode="decimal" value={t.surface} onChange={(e) => setT({ ...t, surface: e.target.value.replace(/[^\d.,]/g, "") })} /></Field>
        </div>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">Pensez à sortir le produit du magasin, rattaché à cette parcelle : c'est ce qui permet le coût du traitement par parcelle.</p>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>

      <Dialog ouvert={!!controler} fermer={() => setControler(null)} icone={Eye} titre={`Contrôle · ${controler?.maladie ?? ""}`} sousTitre={controler ? nomParcelle(controler.projetId, controler.uniteId) : ""} pied={<><button className="btn btn-outline" onClick={() => setControler(null)}>Annuler</button><button className="btn btn-primary" onClick={() => {
        if (!controler) return;
        if (c.resultat === "gueri" && controler.traitements[controler.traitements.length - 1]?.parId === moi.id) return setErr("La guérison doit être constatée par une autre personne que celle qui a appliqué le dernier traitement.");
        const perteKg = Number(c.perte.replace(/\s/g, "").replace(",", ".")) || undefined;
        const champs: Partial<Incident> = c.resultat === "gueri" ? { statut: "gueri", clotureLe: aujourdhui(), perteKg } : c.resultat === "perdu" ? { statut: "perdu", clotureLe: aujourdhui(), perteKg } : c.resultat === "surveillance" ? { statut: "surveillance" } : { statut: "detecte", prochainControle: undefined };
        const lib = { gueri: "Foyer guéri", surveillance: "Mis sous surveillance", retraiter: "À traiter de nouveau", perdu: "Parcelle perdue" }[c.resultat];
        majIncident(controler, "Contrôle sanitaire", `${controler.maladie} · ${lib}`, champs, noteCahier(controler.projetId, controler.uniteId, "observation", `Contrôle ${controler.maladie} : ${lib.toLowerCase()}.${c.note ? " " + c.note : ""}${perteKg ? ` Perte estimée ${kg(perteKg)}.` : ""}`));
        setControler(null); toast(`${lib}.`);
      }}><Check />Enregistrer le contrôle</button></>}>
        <p className="field mb-2"><span>Résultat du contrôle</span></p>
        <div className="grid gap-2 sm:grid-cols-2">{([["gueri", "Guérie : clore le foyer"], ["surveillance", "Sous surveillance"], ["retraiter", "Toujours active : retraiter"], ["perdu", "Parcelle perdue"]] as const).map(([k, l]) => <button type="button" key={k} onClick={() => { setC({ ...c, resultat: k }); setErr(""); }} className={`btn ${c.resultat === k ? "btn-primary" : "btn-outline"}`}>{l}</button>)}</div>
        {controler && controler.traitements[controler.traitements.length - 1]?.parId === moi.id && <p className="mt-3 rounded-md bg-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">Vous avez appliqué le dernier traitement : la guérison (qui débloque la parcelle) doit être constatée par une autre personne, par exemple le conseiller agricole ou le chef d'exploitation.</p>}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(c.resultat === "gueri" || c.resultat === "perdu") && <Field label="Perte estimée (kg)"><input className="input tabular" inputMode="numeric" value={c.perte} onChange={(e) => setC({ ...c, perte: e.target.value })} /></Field>}
          <div className={c.resultat === "gueri" || c.resultat === "perdu" ? "" : "sm:col-span-2"}><Field label="Observation"><input className="input" value={c.note} onChange={(e) => setC({ ...c, note: e.target.value })} /></Field></div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </div>
  );
}
