// Rapport de la semaine : chaque lundi, le contrôleur de gestion (ou le DG) envoie à chacun la semaine écoulée,
// dans la version qui correspond à son rôle. Un clic par personne : WhatsApp, e-mail ou partage du téléphone.
// Gratuit : ni serveur, ni clé API, ni envoi automatique.
import { useMemo, useState } from "react";
import { CalendarRange, CheckCircle2, Circle, Copy, Eye, Info, Mail, MessageCircle, Share2, Trash2, UserPlus, Users } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { projetsVisibles, ROLES } from "@/lib/perm";
import { regles } from "@/lib/calc";
import { voc } from "@/lib/vocab";
import { semaine, texteHebdo, VOLETS, voletDuRole } from "@/lib/rapportSemaine";
import type { Destinataire, Volet } from "@/lib/types";
import { Dialog, Field, Panel, Vide, useToast } from "@/components/ui";

const nb = (n: number) => n.toLocaleString("fr-FR");

export function RapportSemaine() {
  const { d, moi, lectureSeule, majEntreprise } = useStore();
  const toast = useToast();
  const [decalage, setDecalage] = useState(0);
  const [apercu, setApercu] = useState<Destinataire | null>(null);
  const [ajout, setAjout] = useState(false);
  const [f, setF] = useState({ qui: "", nom: "", telephone: "+237 ", email: "", volet: "direction" as Volet, tous: true, projets: [] as string[] });
  const [err, setErr] = useState("");
  const sem = useMemo(() => semaine(undefined, decalage), [decalage]);
  if (!d || !moi) return null;
  const A = d.entreprise.secteur === "AGRI", v = voc(d.entreprise.secteur);
  const R = regles(d);
  const dest = R.destinataires;
  const envois = R.envoisHebdo ?? {};
  const faits = new Set(envois[sem.debut] ?? []);
  const modif = (moi.role === "dg" || moi.role === "controleur") && !lectureSeule;
  const projets = projetsVisibles(moi, d.projets);
  const volets = (Object.keys(VOLETS) as Volet[]).filter((x) => A || x !== "sante");
  const voletDe = (x: Destinataire): Volet => x.volet ?? "direction";

  const majDest = (l: Destinataire[]) => majEntreprise({ regles: { ...R, destinataires: l } });
  const noter = (id: string, envoye = true) => {
    if (lectureSeule) return;
    const l = new Set(envois[sem.debut] ?? []); envoye ? l.add(id) : l.delete(id);
    // on garde les douze dernières semaines
    const garder = Object.keys(envois).sort().slice(-11);
    majEntreprise({ regles: { ...R, envoisHebdo: { ...Object.fromEntries(garder.map((k) => [k, envois[k]])), [sem.debut]: [...l] } } });
  };
  const texte = (x: Destinataire) => texteHebdo(d, voletDe(x), x.projets, sem);
  const sujet = `Rapport de la semaine · ${d.entreprise.nom} · ${sem.libelle}`;
  const wa = (x: Destinataire) => `https://wa.me/${(x.telephone ?? "").replace(/\D/g, "")}?text=${encodeURIComponent(texte(x))}`;
  const mail = (x: Destinataire) => `mailto:${x.email}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte(x).replace(/\*/g, ""))}`;
  const partager = async (x: Destinataire) => {
    try { await navigator.share({ title: sujet, text: texte(x) }); noter(x.id); } catch { /* annulé */ }
  };
  const copier = async (t: string) => { try { await navigator.clipboard.writeText(t); toast("Rapport copié."); } catch { toast("Copie impossible ici : sélectionnez le texte."); } };
  const peutPartager = typeof navigator !== "undefined" && "share" in navigator;

  const membres = d.utilisateurs.filter((u) => u.actif && u.role !== "auditeur" && u.id !== moi.id && !dest.some((x) => x.utilisateurId === u.id));
  const choisir = (qui: string) => {
    const u = d.utilisateurs.find((x) => x.id === qui);
    if (!u) return setF({ ...f, qui, nom: "", volet: "direction", tous: true, projets: [] });
    setF({ ...f, qui, nom: `${u.nom} (${u.fonction || ROLES[u.role]})`, volet: voletDuRole(u.role) ?? "direction", tous: u.projets === "tous", projets: u.projets === "tous" ? [] : u.projets });
  };
  const ajouter = () => {
    const tel = f.telephone.replace(/\D/g, "").length >= 9 ? f.telephone.trim() : "";
    if (!f.nom.trim()) return setErr("Le nom est obligatoire.");
    if (!tel && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr("Indiquez un numéro WhatsApp ou une adresse e-mail valide.");
    if (!f.tous && !f.projets.length) return setErr(`Choisissez au moins ${v.unPprojet.startsWith("une") ? "une" : "un"} ${v.projet}.`);
    majDest([...dest, { id: uid("dst"), nom: f.nom.trim(), telephone: tel || undefined, email: f.email.trim() || undefined, projets: f.tous ? "tous" : f.projets, volet: f.volet, utilisateurId: f.qui || undefined }]);
    setAjout(false); setF({ qui: "", nom: "", telephone: "+237 ", email: "", volet: "direction", tous: true, projets: [] }); toast("Destinataire ajouté.");
  };

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">Outils · rapports à envoyer</p>
          <h1 className="mt-2 text-2xl font-bold md:text-3xl">Rapport de la semaine</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Chaque lundi, envoyez à chacun la semaine écoulée, dans la version qui correspond à son rôle. Un clic par personne, par WhatsApp ou par e-mail : c'est gratuit, sans abonnement ni clé API.</p>
        </div>
        <div className="w-full min-w-0 sm:w-auto"><Field label="Semaine">
          <span className="flex min-w-0 items-center gap-2"><CalendarRange size={16} className="shrink-0 text-muted-foreground" />
            <select className="select-field w-full min-w-0 sm:w-auto" value={decalage} onChange={(e) => setDecalage(Number(e.target.value))}>
              {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{i === 0 ? "Semaine dernière" : `Il y a ${i + 1} semaines`} · {semaine(undefined, i).libelle}</option>)}
            </select>
          </span>
        </Field></div>
      </div>

      <div className="hebdo-progres">
        <div className="hebdo-barre"><i style={{ width: `${dest.length ? (faits.size / dest.length) * 100 : 0}%` }} /></div>
        <p><b className="tabular">{nb([...faits].filter((id) => dest.some((x) => x.id === id)).length)} sur {nb(dest.length)}</b> {dest.length > 1 ? "destinataires ont" : "destinataire a"} reçu le rapport de la semaine {sem.libelle}.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.25fr]">
        <Panel titre={<span className="flex items-center gap-2"><Users size={17} />Qui reçoit quoi</span>}>
          <ul className="hebdo-volets">
            {volets.map((k) => {
              const n = dest.filter((x) => voletDe(x) === k).length;
              return (
                <li key={k}>
                  <div className="flex items-start justify-between gap-3"><p className="font-semibold">{VOLETS[k].nom}</p><span className={`tag ${n ? "" : "opacity-60"}`}>{n ? `${nb(n)} destinataire${n > 1 ? "s" : ""}` : "personne"}</span></div>
                  <p className="text-xs leading-5 text-muted-foreground">Pour : {VOLETS[k].pour}</p>
                  <p className="text-sm leading-6">{VOLETS[k].contenu}.</p>
                </li>
              );
            })}
          </ul>
          <p className="flex gap-2 border-t px-5 py-3 text-xs leading-5 text-muted-foreground"><Info size={14} className="mt-0.5 shrink-0" />Chaque version ne contient que ce que le rôle a le droit de voir : un chef d'équipe ne reçoit ni les marges ni les coûts, et seulement ses {v.projets.toLowerCase()}. L'auditeur consulte l'application lui-même.</p>
        </Panel>

        <Panel titre={`Destinataires · ${nb(dest.length)}`} action={modif && <button className="btn btn-primary btn-sm" onClick={() => { setAjout(true); setErr(""); }}><UserPlus />Ajouter</button>}>
          {dest.length === 0 ? <Vide titre="Aucun destinataire" texte="Ajoutez les membres de l'équipe et, si besoin, un associé ou un bailleur : chacun recevra sa version du rapport." /> : dest.map((x) => {
            const ok = faits.has(x.id);
            return (
              <div key={x.id} className="alert-row hebdo-dest">
                <button type="button" className={`hebdo-coche ${ok ? "is-ok" : ""}`} onClick={() => noter(x.id, !ok)} disabled={lectureSeule} aria-label={ok ? `${x.nom} : marqué comme envoyé, annuler` : `Marquer comme envoyé à ${x.nom}`} title={ok ? "Envoyé cette semaine" : "Pas encore envoyé"}>{ok ? <CheckCircle2 size={20} /> : <Circle size={20} />}</button>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{x.nom}</p>
                  <p className="text-xs leading-5 text-muted-foreground">{[x.telephone, x.email].filter(Boolean).join(" · ")} · {x.projets === "tous" ? `tous les ${v.projets.toLowerCase()}` : `${nb(x.projets.length)} ${x.projets.length > 1 ? v.projets.toLowerCase() : v.projet}`}</p>
                  {modif ? (
                    <select className="select-field hebdo-volet" value={voletDe(x)} onChange={(e) => majDest(dest.map((y) => (y.id === x.id ? { ...y, volet: e.target.value as Volet } : y)))} aria-label={`Volet du rapport pour ${x.nom}`}>
                      {volets.map((k) => <option key={k} value={k}>Volet {VOLETS[k].nom.toLowerCase()}</option>)}
                    </select>
                  ) : <span className="tag mt-1">Volet {VOLETS[voletDe(x)].nom.toLowerCase()}</span>}
                </div>
                <div className="hebdo-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setApercu(x)}><Eye />Voir</button>
                  {x.telephone && <a className="btn btn-success btn-sm" target="_blank" rel="noopener noreferrer" href={wa(x)} onClick={() => noter(x.id)}><MessageCircle />WhatsApp</a>}
                  {x.email && <a className="btn btn-outline btn-sm" href={mail(x)} onClick={() => noter(x.id)}><Mail />E-mail</a>}
                  {peutPartager && <button className="btn btn-outline btn-sm" onClick={() => partager(x)}><Share2 />Partager</button>}
                  {modif && <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Retirer ${x.nom}`} onClick={() => { majDest(dest.filter((y) => y.id !== x.id)); toast("Destinataire retiré."); }}><Trash2 /></button>}
                </div>
              </div>
            );
          })}
          <p className="flex gap-2 border-t px-5 py-3 text-xs leading-5 text-muted-foreground"><Info size={14} className="mt-0.5 shrink-0" />WhatsApp ou la messagerie s'ouvre avec le rapport déjà écrit : il reste à appuyer sur Envoyer. La personne est alors cochée pour la semaine. Le lundi, la cloche rappelle les rapports qui restent à envoyer.</p>
        </Panel>
      </div>

      <Dialog ouvert={!!apercu} fermer={() => setApercu(null)} large icone={Eye} titre={apercu ? `Rapport de ${apercu.nom}` : ""} sousTitre={apercu ? `Volet ${VOLETS[voletDe(apercu)].nom.toLowerCase()} · semaine ${sem.libelle}` : ""} pied={apercu && <><button className="btn btn-outline" onClick={() => copier(texte(apercu))}><Copy />Copier</button>{apercu.telephone && <a className="btn btn-success" target="_blank" rel="noopener noreferrer" href={wa(apercu)} onClick={() => { noter(apercu.id); setApercu(null); }}><MessageCircle />Envoyer par WhatsApp</a>}</>}>
        {apercu && <pre className="rapport-texte">{texte(apercu)}</pre>}
      </Dialog>

      <Dialog ouvert={ajout} fermer={() => setAjout(false)} icone={UserPlus} titre="Nouveau destinataire du rapport de la semaine" pied={<><button className="btn btn-outline" onClick={() => setAjout(false)}>Annuler</button><button className="btn btn-primary" onClick={ajouter}>Ajouter</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Qui ?" aide="Un membre de l'équipe reçoit automatiquement le volet et les projets de son rôle.">
            <select className="select-field" value={f.qui} onChange={(e) => choisir(e.target.value)}>
              <option value="">Une autre personne (associé, bailleur, banque…)</option>
              {membres.map((u) => <option key={u.id} value={u.id}>{u.nom} · {u.fonction || ROLES[u.role]}</option>)}
            </select>
          </Field></div>
          <div className="sm:col-span-2"><Field label="Nom et fonction"><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} placeholder="Ex. : M. Ndzana, associé" /></Field></div>
          <Field label="WhatsApp"><input className="input tabular" inputMode="tel" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></Field>
          <Field label="E-mail"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="Volet du rapport">
            <select className="select-field" value={f.volet} onChange={(e) => setF({ ...f, volet: e.target.value as Volet })}>{volets.map((k) => <option key={k} value={k}>{VOLETS[k].nom} : {VOLETS[k].contenu.toLowerCase()}</option>)}</select>
          </Field></div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="accent-[var(--primary)]" checked={f.tous} onChange={(e) => setF({ ...f, tous: e.target.checked })} />Tous les {v.projets.toLowerCase()}</label>
            {!f.tous && <div className="mt-3 grid gap-2 sm:grid-cols-2">{projets.map((p) => <label key={p.id} className="flex items-center gap-2 rounded-md border p-2.5 text-sm"><input type="checkbox" checked={f.projets.includes(p.id)} onChange={(e) => setF({ ...f, projets: e.target.checked ? [...f.projets, p.id] : f.projets.filter((y) => y !== p.id) })} />{p.nom}</label>)}</div>}
          </div>
        </div>
        {err && <p className="mt-3 text-sm font-semibold text-destructive">{err}</p>}
      </Dialog>
    </div>
  );
}
