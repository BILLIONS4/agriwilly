// Au retour d'un appel à un prospect (l'application Téléphone se ferme, Chronos revient au premier plan),
// on propose d'en noter le résultat en deux gestes : joint ou pas, et la prochaine action.
import { useEffect, useState } from "react";
import { PhoneCall, PhoneOff, Target } from "lucide-react";
import { useStore, uid } from "@/lib/store";
import { peut } from "@/lib/perm";
import { appelEnCours, oublierAppel, numeroLisible, type AppelEnCours } from "@/lib/appel";
import { converti, ouvrirFicheProspect, voitToute, type ActionCommerciale } from "@/lib/prospection";
import { Dialog, Field, useToast } from "./ui";

const auj = () => new Date().toISOString().slice(0, 10);
const plusJours = (n: number) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

export function CompteRenduAppel() {
  const { d, moi, lectureSeule, modifier } = useStore();
  const toast = useToast();
  const [appel, setAppel] = useState<AppelEnCours | null>(null);
  const [joint, setJoint] = useState<boolean | null>(null);
  const [f, setF] = useState({ note: "", objet: "", dateP: "" });

  useEffect(() => {
    // l'appel est parti : à la prochaine fois que Chronos revient au premier plan, on demande le résultat
    const verifier = (immediat = false) => {
      if (document.visibilityState !== "visible") return;
      const a = appelEnCours();
      if (a && (immediat || Date.now() - a.le > 2500)) { setAppel(a); setJoint(null); setF({ note: "", objet: "", dateP: "" }); }
    };
    const visible = () => verifier();
    const fin = () => verifier(true);
    document.addEventListener("visibilitychange", visible);
    addEventListener("focus", visible);
    addEventListener("pageshow", visible);
    addEventListener("ppm-appel-fin", fin);
    return () => { document.removeEventListener("visibilitychange", visible); removeEventListener("focus", visible); removeEventListener("pageshow", visible); removeEventListener("ppm-appel-fin", fin); };
  }, []);

  if (!appel || !d || !moi) return null;
  const p = (d.prospects ?? []).find((x) => x.id === appel.prospectId);
  const autorise = !!p && peut.saisirProspection(moi.role) && !lectureSeule && (voitToute(moi.role) || p.commercialId === moi.id) && !converti(p) && !p.perdu;
  const fermer = () => { oublierAppel(); setAppel(null); };
  if (!p || !autorise) { if (appel) queueMicrotask(fermer); return null; }
  const type: ActionCommerciale["type"] = p.actions.some((a) => a.type === "contact") ? "relance" : "contact";
  const choisir = (j: boolean) => {
    setJoint(j);
    setF((x) => ({ ...x, objet: x.objet || (j ? (type === "contact" ? "Relance" : "Visite de qualification") : "Rappeler"), dateP: x.dateP || plusJours(j ? 3 : 1) }));
  };
  const enregistrer = () => {
    if (joint === null) return toast("Indiquez si l'interlocuteur a répondu.");
    if (f.objet.trim() && !f.dateP) return toast("Indiquez la date de la prochaine action.");
    const a: ActionCommerciale = {
      id: uid("ac"), type, date: auj(), par: moi.id, canal: "Appel téléphonique", abouti: joint, note: f.note.trim() || undefined,
      prochaine: f.objet.trim() && f.dateP ? { objet: f.objet.trim(), date: f.dateP } : undefined,
    };
    const nom = type === "contact" ? "Contact enregistré" : "Relance enregistrée";
    const detail = ["Appel téléphonique", joint ? "" : "non abouti", a.prochaine ? `prochaine action : ${a.prochaine.objet} le ${new Date(a.prochaine.date + "T12:00").toLocaleDateString("fr-FR")}` : ""].filter(Boolean).join(" · ");
    modifier(nom, p.nom, detail, (x) => ({ ...x, prospects: (x.prospects ?? []).map((y) => (y.id === p.id ? { ...y, actions: [...y.actions, a] } : y)) }));
    toast(joint ? `${nom}. Prochaine action notée.` : "Appel sans réponse noté : la relance est planifiée.");
    fermer();
  };
  return (
    <Dialog ouvert fermer={fermer} icone={PhoneCall} titre={`Appel à ${p.nom}`} sousTitre={`${p.interlocuteur ? p.interlocuteur + " · " : ""}${numeroLisible(appel.numero)} · ${type === "contact" ? "premier contact" : "relance"}`}
      pied={<><button className="btn btn-ghost" onClick={fermer}>Je n'ai pas appelé</button><button className="btn btn-outline" onClick={() => { fermer(); ouvrirFicheProspect(p.id); }}><Target />Ouvrir la fiche</button><button className="btn btn-primary" onClick={enregistrer} disabled={joint === null}>Enregistrer</button></>}>
      <div className="space-y-4">
        <p className="text-sm font-semibold">{p.interlocuteur ? `Avez-vous eu ${p.interlocuteur} ?` : "L'interlocuteur a-t-il répondu ?"}</p>
        <div className="cr-appel-choix" role="group" aria-label="Résultat de l'appel">
          <button type="button" className="oui" aria-pressed={joint === true} onClick={() => choisir(true)}><PhoneCall size={18} />Oui, joint</button>
          <button type="button" className="non" aria-pressed={joint === false} onClick={() => choisir(false)}><PhoneOff size={18} />Pas de réponse</button>
        </div>
        {joint !== null && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Ce qui a été dit"><input className="input" value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} placeholder={joint ? "Ex. : intéressé, veut un devis" : "Ex. : répondeur, rappeler le matin"} /></Field></div>
            <Field label="Prochaine action"><input className="input" value={f.objet} onChange={(x) => setF({ ...f, objet: x.target.value })} /></Field>
            <Field label="Prévue le"><input type="date" className="input" min={auj()} value={f.dateP} onChange={(x) => setF({ ...f, dateP: x.target.value })} /></Field>
          </div>
        )}
      </div>
    </Dialog>
  );
}
