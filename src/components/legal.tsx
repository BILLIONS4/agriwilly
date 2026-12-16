import { useEffect, useState, type ReactNode } from "react";
import { MapPin, MessageCircle, Globe, Scale, ShieldCheck, FileText, Lock, Navigation } from "lucide-react";
import { Dialog, LogoYapithe } from "./ui";
import { INACTIVITE_MIN, ESSAIS_MAX } from "@/lib/securite";

// Informations du cabinet — compléter RCCM, NIU et e-mail quand ils seront communiqués (les champs vides ne s'affichent pas)
export const CABINET = {
  nom: "Yapithe & Partners",
  signature: "Performance Solutions",
  adresse: "Carrefour Bastos, Immeuble BICEC / Pharmacie Bastos, 4e étage, porte 1",
  repere: "À côté du Moulin de France, face à la station Neptune",
  ville: "Yaoundé, Cameroun",
  whatsapp: "+237 699 94 84 21",
  site: "yapithepartners.com",
  email: "",
  rccm: "",
  carte: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Immeuble BICEC Pharmacie Bastos, Carrefour Bastos, Yaoundé, Cameroun"),
  niu: "",
};
const wa = `https://wa.me/${CABINET.whatsapp.replace(/\D/g, "")}`;

type Page = "mentions" | "confidentialite" | "conditions" | "securite";
export const ouvrirLegal = (p: Page) => dispatchEvent(new CustomEvent("ppm-legal", { detail: p }));

const S = ({ t, children }: { t: string; children: ReactNode }) => <section className="legal-section"><h4>{t}</h4>{children}</section>;

const PAGES: Record<Page, { titre: string; icone: React.ComponentType<{ size?: number }>; corps: ReactNode }> = {
  mentions: {
    titre: "Mentions légales", icone: Scale,
    corps: <>
      <S t="Éditeur"><p><b>{CABINET.nom}</b> · {CABINET.signature}<br />{CABINET.adresse}<br />{CABINET.repere}<br />{CABINET.ville}</p>
        <p>WhatsApp : {CABINET.whatsapp} · Site : {CABINET.site}{CABINET.email && <> · E-mail : {CABINET.email}</>}</p>
        {(CABINET.rccm || CABINET.niu) && <p>{CABINET.rccm && <>RCCM : {CABINET.rccm}</>}{CABINET.rccm && CABINET.niu && " · "}{CABINET.niu && <>NIU : {CABINET.niu}</>}</p>}</S>
      <S t="Application"><p>Project Performance Manager est un logiciel de pilotage de projets de terrain (BTP ou Agriculture) conçu et maintenu par {CABINET.nom}. Il est mis à disposition des entreprises clientes au moyen d'une clé d'activation personnelle.</p></S>
      <S t="Propriété intellectuelle"><p>Le logiciel, sa démarche d'analyse, ses textes, son logo et sa charte graphique sont la propriété de {CABINET.nom}. Les données saisies restent la propriété de l'entreprise cliente.</p></S>
      <S t="Hébergement"><p>Dans la version actuelle, les données sont enregistrées sur l'appareil de l'utilisateur. Lorsque la synchronisation en ligne est activée, l'hébergeur retenu est indiqué ici par le cabinet.</p></S>
    </>,
  },
  confidentialite: {
    titre: "Politique de confidentialité", icone: ShieldCheck,
    corps: <>
      <S t="Cadre"><p>Cette politique applique la loi camerounaise n° 2024/017 du 23 décembre 2024 relative à la protection des données à caractère personnel et, pour les personnes situées dans l'Union européenne, le Règlement général sur la protection des données (RGPD).</p></S>
      <S t="Qui est responsable ?"><p>L'entreprise cliente est responsable des données qu'elle saisit sur ses projets et ses collaborateurs. {CABINET.nom} intervient comme éditeur du logiciel et, si la synchronisation en ligne est activée, comme sous-traitant agissant sur instruction de l'entreprise.</p></S>
      <S t="Données traitées"><ul>
        <li>Utilisateurs : nom, fonction, rôle, projets attribués, empreinte chiffrée du code personnel (jamais le code lui-même).</li>
        <li>Journal d'audit : qui a fait quoi et quand (saisies, validations, rejets, connexions).</li>
        <li>Pièces de gestion : dépenses, justificatifs photographiés, avancements, recettes.</li>
        <li>Position GPS : uniquement au moment d'une saisie terrain, si l'utilisateur l'autorise sur son téléphone.</li>
      </ul></S>
      <S t="Pourquoi ?"><p>Suivre les coûts, l'avancement et la rentabilité des projets, et assurer le contrôle interne : séparation des tâches, double validation, traçabilité. Ces traitements reposent sur le contrat de licence et sur l'intérêt légitime de l'entreprise à contrôler ses dépenses.</p></S>
      <S t="Combien de temps ?"><p>Pendant toute la durée de la licence, puis selon les règles fixées par l'entreprise. Les pièces justificatives comptables sont en général conservées 10 ans (droit comptable OHADA).</p></S>
      <S t="Où sont les données ?"><p>Sur l'appareil tant que la synchronisation n'est pas activée. Avec la synchronisation, elles sont transmises de façon chiffrée (HTTPS) et cloisonnées par entreprise. Tout transfert hors du Cameroun se fait dans les conditions prévues par la loi n° 2024/017.</p></S>
      <S t="Cookies et traceurs"><p>Aucun cookie publicitaire ni outil de mesure d'audience. L'application utilise seulement le stockage de l'appareil, strictement nécessaire à son fonctionnement (profil, session, préférences).</p></S>
      <S t="Vos droits"><p>Toute personne concernée peut demander l'accès, la rectification, l'effacement, la limitation ou la portabilité de ses données, et s'opposer à un traitement. La demande s'adresse d'abord au directeur général de l'entreprise (administrateur de l'application) ou au cabinet par WhatsApp au {CABINET.whatsapp}. L'export complet des données est disponible dans Paramètres.</p>
        <p>En cas de désaccord, une réclamation peut être portée devant l'Autorité de protection des données à caractère personnel du Cameroun, ou devant l'autorité de contrôle du pays de résidence pour les personnes situées dans l'Union européenne.</p></S>
    </>,
  },
  conditions: {
    titre: "Conditions d'utilisation", icone: FileText,
    corps: <>
      <S t="Licence"><p>Chaque entreprise crée librement son profil (BTP ou Agriculture) et dispose d'un essai gratuit de 7 jours. Elle l'active ensuite avec une clé remise par {CABINET.nom} après paiement de l'abonnement. La clé correspond au domaine du profil, fixe le nombre d'utilisateurs et la date de fin, et ne peut servir qu'une fois. Sans clé à la fin de l'essai, l'application passe en lecture seule et les données sont conservées.</p></S>
      <S t="Accès"><p>Chaque collaborateur dispose de son propre accès et de son propre code. Les codes ne doivent jamais être partagés : toutes les actions sont signées au journal d'audit au nom de la personne connectée.</p></S>
      <S t="Fin de licence"><p>À l'échéance, l'application passe en lecture seule : les données restent consultables et exportables jusqu'au renouvellement.</p></S>
      <S t="Responsabilités"><p>L'entreprise reste responsable de l'exactitude des saisies et des décisions de gestion prises à partir des indicateurs. Le cabinet assure le bon fonctionnement du logiciel et l'accompagnement prévu au contrat.</p></S>
    </>,
  },
  securite: {
    titre: "Sécurité", icone: Lock,
    corps: <>
      <S t="Codes personnels"><p>Les codes sont transformés par une fonction de hachage lente (PBKDF2-SHA-256, sel aléatoire par utilisateur, 210 000 itérations) avant d'être enregistrés. Personne, pas même le cabinet, ne peut lire un code en clair. Les codes trop simples (1234, 0000…) sont refusés.</p></S>
      <S t="Tentatives"><p>Après {ESSAIS_MAX} codes faux, l'accès de la personne est bloqué 5 minutes, puis 15, puis 60. Les essais de clés d'activation sont limités de la même façon. Chaque refus est inscrit au journal d'audit.</p></S>
      <S t="Session"><p>La session se ferme automatiquement après {INACTIVITE_MIN} minutes sans activité, et à la fermeture du navigateur.</p></S>
      <S t="Contrôle interne"><p>Personne ne valide sa propre saisie ; au-delà du seuil fixé, le directeur général doit aussi valider ; le journal d'audit ne peut être ni modifié ni effacé depuis l'application ; chaque rôle ne voit que ce qui le concerne.</p></S>
      <S t="Avec la synchronisation en ligne"><p>Authentification par Supabase Auth (mots de passe hachés côté serveur), cloisonnement strict par entreprise grâce aux règles de sécurité de la base (RLS), aucune suppression possible des pièces validées, échanges chiffrés en HTTPS.</p></S>
    </>,
  },
};

/** Fenêtres des pages légales, montées une fois dans l'application */
export function FenetresLegales() {
  const [page, setPage] = useState<Page | null>(null);
  useEffect(() => {
    const f = (e: Event) => setPage((e as CustomEvent<Page>).detail);
    addEventListener("ppm-legal", f);
    return () => removeEventListener("ppm-legal", f);
  }, []);
  if (!page) return null;
  const p = PAGES[page];
  return (
    <Dialog ouvert large fermer={() => setPage(null)} icone={p.icone} titre={p.titre} sousTitre={`${CABINET.nom} · ${CABINET.signature}`} pied={<button className="btn btn-primary" onClick={() => setPage(null)}>J'ai compris</button>}>
      <div className="legal">{p.corps}</div>
    </Dialog>
  );
}

/** Pied de page du cabinet */
export function PiedDePage() {
  const liens: [Page, string][] = [["mentions", "Mentions légales"], ["confidentialite", "Confidentialité"], ["conditions", "Conditions d'utilisation"], ["securite", "Sécurité"]];
  return (
    <footer className="pied no-print">
      <div className="pied-grille">
        <div>
          <LogoYapithe taille={0.8} />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Conseil en performance, contrôle de gestion et tableaux de bord pour les entreprises africaines.</p>
        </div>
        <div>
          <p className="pied-titre">Nous trouver</p>
          <p className="pied-ligne"><MapPin size={15} /><span>{CABINET.adresse}<br /><span className="text-muted-foreground">{CABINET.repere}</span><br />{CABINET.ville}</span></p>
          <a className="pied-ligne pied-lien font-semibold text-primary" href={CABINET.carte} target="_blank" rel="noopener noreferrer"><Navigation size={14} /><span>Voir l'itinéraire sur Google Maps</span></a>
        </div>
        <div>
          <p className="pied-titre">Nous contacter</p>
          <a className="pied-ligne pied-lien" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /><span>WhatsApp {CABINET.whatsapp}</span></a>
          <a className="pied-ligne pied-lien" href={`https://${CABINET.site}`} target="_blank" rel="noopener noreferrer"><Globe size={15} /><span>{CABINET.site}</span></a>
        </div>
        <div>
          <p className="pied-titre">Informations</p>
          {liens.map(([k, l]) => <button key={k} type="button" className="pied-ligne pied-lien" onClick={() => ouvrirLegal(k)}><span>{l}</span></button>)}
          <a className="pied-ligne pied-lien" href="#/console"><Lock size={14} /><span>Console Yapithe (intranet)</span></a>
        </div>
      </div>
      <div className="pied-bas">
        <span>© {new Date().getFullYear()} {CABINET.nom} · {CABINET.signature}. Tous droits réservés.</span>
        <span className="flex items-center gap-1.5"><ShieldCheck size={14} />Données protégées selon la loi n° 2024/017 (Cameroun) et le RGPD</span>
      </div>
    </footer>
  );
}
