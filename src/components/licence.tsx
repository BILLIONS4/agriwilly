import { useState } from "react";
import { KeyRound, BadgeCheck, MessageCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { dateFr } from "@/lib/calc";
import { Dialog, Field, useToast } from "./ui";
import { CABINET } from "./legal";

/** Fenêtre de saisie de la clé d'activation remise par Yapithe & Partners */
export function ActivationCle({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const { d, activerCle } = useStore();
  const toast = useToast();
  const [cle, setCle] = useState("");
  const [err, setErr] = useState("");
  if (!d) return null;
  const agri = d.entreprise.secteur === "AGRI";
  const prefixe = agri ? "AGR" : "BTP";
  const wa = `https://wa.me/${CABINET.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Bonjour Yapithe & Partners, je souhaite activer Project Performance Manager (profil ${agri ? "Agriculture" : "BTP"}) pour ${d.entreprise.nom}, ${d.entreprise.ville}. Merci de m'indiquer la formule et le paiement.`)}`;
  const valider = () => {
    const e = activerCle(cle);
    if (e) return setErr(e);
    toast("Licence activée. Merci de votre confiance !"); setCle(""); setErr(""); fermer();
  };
  return (
    <Dialog ouvert={ouvert} fermer={fermer} icone={KeyRound} titre="Activer votre licence" sousTitre={`Saisissez la clé ${agri ? "Agriculture" : "BTP"} reçue de Yapithe & Partners après le paiement de votre abonnement.`}
      pied={<><a className="btn btn-ghost mr-auto" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle />Obtenir une clé</a><button className="btn btn-outline" onClick={fermer}>Plus tard</button><button className="btn btn-primary" onClick={valider} disabled={cle.replace(/[^A-Za-z0-9]/g, "").length < 15}><BadgeCheck />Activer</button></>}>
      <Field label="Clé d'activation"><input autoFocus className="input text-lg tabular uppercase tracking-wider" placeholder={`${prefixe}-XXXX-XXXX-XXXX`} value={cle} onChange={(e) => { setCle(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && valider()} /></Field>
      {err && <p className="mt-3 rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-2.5 text-sm font-semibold text-destructive">{err}</p>}
      <p className="mt-4 text-xs leading-5 text-muted-foreground">La clé ne sert qu'une fois et correspond à votre domaine. Toutes les données saisies pendant l'essai sont conservées.{d.entreprise.licence.statut === "essai" && ` Essai valable jusqu'au ${dateFr(d.entreprise.licence.fin)}.`}</p>
    </Dialog>
  );
}
