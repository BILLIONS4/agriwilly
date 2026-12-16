import { ChoixStyle, LogoEntreprise } from "@/components/style";
import { NUANCIER, useStyleEntreprise } from "@/lib/style";
import { JOURS_ESSAI } from "@/lib/console";
import { problemeCode } from "@/lib/securite";
import { CODES_DEMO } from "@/lib/seed";
import { ouvrirLegal, PiedDePage, CABINET } from "@/components/legal";
import type { StyleEntreprise } from "@/lib/types";
import { lazy, Suspense, useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ChoixPersonne } from "@/components/choixPersonne";
import { ChoixFiliere, ApercuFiliere } from "@/components/filiere";
import { construireFiliere, type ModeleFiliere } from "@/lib/filiere";
import { ArrowRight, Pause, Play, Wallet, Ruler, ChartNoAxesCombined, KeyRound, ShieldCheck, WifiOff, HardHat, Sprout, LockKeyhole, Repeat2, ArrowLeft, Plus } from "lucide-react";
import { BoutonInstaller } from "@/components/pwa";
import { Brand, Field, useToast, envoyer, formulaire } from "@/components/ui";
import { useStore } from "@/lib/store";
import { ROLES, accueilRole } from "@/lib/perm";
import { CLES_DEMO } from "@/lib/cles";
import { voc } from "@/lib/vocab";
import type { Secteur } from "@/lib/types";
import carteAfrique from "@/assets/carte-afrique.png";
import { aller, retour } from "@/lib/router";

// La vitrine animée de la page de connexion (gsap, 3D) se charge à part, sans retarder l'ouverture
const VitrineConnexion = lazy(() => import("@/components/vitrine").then((m) => ({ default: m.VitrineConnexion })));

const chapitres = [
  { titre: "Chaque projet commence par un budget.", texte: "Un chantier, une parcelle, une campagne : le prévu est posé, lot par lot, poste par poste.", icon: Wallet, label: "01 / PRÉVOIR" },
  { titre: "Ce qui est dépensé. Ce qui est réalisé.", texte: "Les dépenses et l'avancement remontent du terrain, photo à l'appui, même sans réseau.", icon: Ruler, label: "02 / MESURER" },
  { titre: "Savoir où l'on gagne. Et où l'on perd.", texte: "Coût et marge à terminaison, alertes : la direction décide avant qu'il ne soit trop tard.", icon: ChartNoAxesCombined, label: "03 / DÉCIDER" },
] as const;

// Mosaïque animée de photos de terrain : trois colonnes qui défilent lentement (chantiers et champs)
const photos = import.meta.glob("@/assets/intro/*.jpg", { eager: true, import: "default" }) as Record<string, string>;
const img = (n: string) => Object.entries(photos).find(([k]) => k.includes(n))?.[1] ?? "";
const COLONNES = [
  ["btp-grue", "agri-cueillette", "btp-coffrage", "agri-tablette"],
  ["agri-drone", "btp-engin", "agri-riz", "btp-chantier"],
  ["agri-champ", "btp-chantier", "agri-maraichage", "btp-grue"],
];

function Mosaique() {
  return (
    <div className="intro-mosaic" aria-hidden="true">
      {COLONNES.map((col, i) => (
        <div key={i} className={`intro-col intro-col-${i}`}>
          {[...col, ...col].map((n, j) => (
            <figure key={j} className="intro-tile"><img src={img(n)} alt="" loading="eager" /></figure>
          ))}
        </div>
      ))}
    </div>
  );
}

// Entrée façon applications Yapithe : clic sur le logo → cercle qui s'ouvre depuis le logo
function useEntree() {
  const [t, setT] = useState<{ x: number; y: number; r: number } | null>(null);
  const entrer = (e: React.MouseEvent, cible: string) => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    setT({ x, y, r });
    setTimeout(() => { aller(cible); setT(null); }, 620);
  };
  const voile = t && <div className="entree-transition" style={{ left: t.x - t.r, top: t.y - t.r, width: t.r * 2, height: t.r * 2 }} />;
  return { entrer, voile };
}

export function Intro() {
  const { d, profils } = useStore();
  const [ch, setCh] = useState(0);
  const [lecture, setLecture] = useState(true);
  const { entrer, voile } = useEntree();
  useEffect(() => {
    if (!lecture || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setCh((c) => (c + 1) % chapitres.length), 5500);
    return () => clearInterval(t);
  }, [lecture]);
  const c = chapitres[ch];
  const Icon = c.icon;
  void d; void profils;
  const cible = "/acces";
  return (
    <div className="intro-page">
      <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5 md:px-10">
        <button onClick={(e) => entrer(e, cible)} aria-label="Entrer dans l'application" className="rounded-lg p-1 text-left transition hover:scale-[1.03]"><Brand /></button>
        <button className="btn btn-outline" onClick={(e) => entrer(e, cible)}>Mon espace<ArrowRight /></button>
      </header>
      <main>
        <section className="intro-scene">
          <Mosaique />
          <div className="intro-shade" />
          <div className="intro-content mx-auto max-w-7xl px-6 md:px-10">
            <p className="mb-5 flex items-center gap-2 text-sm font-medium"><span className="intro-rule" />LE CHANTIER. LE CHAMP. LA MARGE.</p>
            <h1 className="text-5xl font-semibold leading-[1.05] md:text-6xl"><span className="font-serif-it text-accent">Project</span><br />Performance Manager<span className="text-accent">.</span></h1>
            <div key={ch} className="intro-chapter mt-8 max-w-lg">
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold"><Icon size={17} />{c.label}</p>
              <h2 className="text-3xl font-medium md:text-4xl">{c.titre}</h2>
              <p className="mt-4 max-w-sm text-base leading-7">{c.texte}</p>
            </div>
            <button className="btn btn-primary btn-lg mt-2" onClick={(e) => entrer(e, cible)}>Accéder à mon espace<ArrowRight /></button>
            <div className="mt-8 flex items-center gap-3">
              {chapitres.map((x, i) => <button key={x.label} className={`btn btn-icon intro-step ${ch === i ? "is-active" : ""}`} aria-label={`Chapitre ${i + 1}`} aria-pressed={ch === i} onClick={() => setCh(i)}>{String(i + 1).padStart(2, "0")}</button>)}
              <button className="btn btn-icon intro-step" aria-label={lecture ? "Mettre en pause" : "Lire la présentation"} onClick={() => setLecture((p) => !p)}>{lecture ? <Pause size={16} /> : <Play size={16} />}</button>
            </div>
          </div>
        </section>
        <div className="intro-bande" aria-hidden="true"><div className="intro-bande-piste">{[...COLONNES.flat().slice(0, 8), ...COLONNES.flat().slice(0, 8)].map((n, j) => <figure key={j}><img src={img(n)} alt="" /></figure>)}</div></div>
        <section className="mx-auto grid max-w-7xl gap-6 px-6 py-8 md:grid-cols-3 md:px-10">
          {[
            { icon: HardHat, titre: "Profil BTP", texte: "Chantiers, lots, décomptes : budget, avancement validé et marge à terminaison." },
            { icon: Sprout, titre: "Profil Agriculture", texte: "Campagnes, parcelles, récoltes : coût au kilo, seuil de rentabilité et pertes." },
            { icon: ShieldCheck, titre: "Contrôle interne", texte: "Validation à deux niveaux, justificatifs photo et journal d'audit non modifiable." },
          ].map((it) => (
            <div key={it.titre} className="flex gap-4"><it.icon className="mt-1 shrink-0 text-primary" size={21} /><div><h3 className="font-semibold">{it.titre}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{it.texte}</p></div></div>
          ))}
        </section>
      </main>
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 border-t px-6 py-5 text-xs text-muted-foreground md:px-10"><span className="powered">Powered by <b className="text-foreground">Yapithe &amp; Partners</b> · Performance Solutions</span><span>Un projet. Un budget. Une marge.</span></footer>
      {voile}
    </div>
  );
}

// Devises proposées à la création du profil (code affiché après les montants)
const DEVISES: { code: string; nom: string }[] = [
  { code: "F CFA", nom: "Franc CFA · Afrique centrale (CEMAC) et de l'Ouest (UEMOA)" },
  { code: "NGN", nom: "Naira · Nigeria" },
  { code: "GHS", nom: "Cedi · Ghana" },
  { code: "GNF", nom: "Franc guinéen · Guinée" },
  { code: "CDF", nom: "Franc congolais · RD Congo" },
  { code: "RWF", nom: "Franc rwandais · Rwanda" },
  { code: "BIF", nom: "Franc burundais · Burundi" },
  { code: "KES", nom: "Shilling · Kenya" },
  { code: "UGX", nom: "Shilling · Ouganda" },
  { code: "TZS", nom: "Shilling · Tanzanie" },
  { code: "ETB", nom: "Birr · Éthiopie" },
  { code: "MGA", nom: "Ariary · Madagascar" },
  { code: "ZAR", nom: "Rand · Afrique du Sud" },
  { code: "MAD", nom: "Dirham · Maroc" },
  { code: "DZD", nom: "Dinar · Algérie" },
  { code: "TND", nom: "Dinar · Tunisie" },
  { code: "EGP", nom: "Livre · Égypte" },
  { code: "MUR", nom: "Roupie · Maurice" },
  { code: "EUR", nom: "Euro" },
  { code: "USD", nom: "Dollar américain" },
];

// Carte animée : flux de données entre Yaoundé et les grandes villes du continent
const VILLES: { nom: string; x: number; y: number }[] = [
  { nom: "Dakar", x: 5, y: 30 }, { nom: "Abidjan", x: 18, y: 41.5 }, { nom: "Lagos", x: 33.5, y: 41 },
  { nom: "Casablanca", x: 21, y: 8 }, { nom: "Le Caire", x: 66, y: 14 }, { nom: "Addis-Abeba", x: 81, y: 39 },
  { nom: "Nairobi", x: 78, y: 52 }, { nom: "Kinshasa", x: 49, y: 54 }, { nom: "Johannesburg", x: 61, y: 86 },
];
const HUB = { x: 41.5, y: 45 };
function CarteAnimee() {
  return (
    <figure className="m-0 flex shrink-0 flex-col items-center gap-3">
    <div className="carte-animee" aria-label="Carte de l'Afrique : flux entre les villes du continent">
      <img src={carteAfrique} alt="Carte de l'Afrique" className="carte-img" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="carte-flux" aria-hidden="true">
        {VILLES.map((v, i) => {
          const cx = (HUB.x + v.x) / 2, cy = Math.min(HUB.y, v.y) - 8;
          return <path key={v.nom} d={`M${HUB.x} ${HUB.y} Q${cx} ${cy} ${v.x} ${v.y}`} pathLength={100} className="carte-trait" style={{ animationDelay: `${i * 0.45}s` }} />;
        })}
      </svg>
      {VILLES.map((v, i) => <span key={v.nom} className="carte-point" title={v.nom} style={{ left: `${v.x}%`, top: `${v.y}%`, animationDelay: `${i * 0.45 + 1.1}s` }} />)}
      <span className="carte-point carte-hub" style={{ left: `${HUB.x}%`, top: `${HUB.y}%` }} />
    </div>
    <figcaption>
      <a href={CABINET.carte} target="_blank" rel="noopener noreferrer" className="carte-cabinet" title="Voir sur Google Maps">
        <span className="carte-cabinet-point" />
        <span><b>Yapithe &amp; Partners</b><br />Carrefour Bastos · Yaoundé</span>
      </a>
    </figcaption>
    </figure>
  );
}

// ═══════════ Espace entreprise : se connecter, ou créer son profil en choisissant BTP ou Agriculture ═══════════
export function EspaceEntreprise({ secteur }: { secteur?: Secteur }) {
  const { profils, changerProfil, chargerDemo } = useStore();
  const toast = useToast();
  const ouvrir = (id: string) => { changerProfil(id); aller("/connexion"); };
  const demo = (s: Secteur) => { chargerDemo(s); toast(`Démonstration ${voc(s).espace} ouverte.`); aller("/connexion"); };
  const chemin = (s: Secteur) => (s === "BTP" ? "btp" : "agriculture");
  const nomSecteur = (s: Secteur) => (s === "BTP" ? "BTP" : "Agriculture");
  // Seules les vraies entreprises du domaine choisi apparaissent : jamais les profils de démonstration
  const reels = secteur ? profils.filter((x) => x.secteur === secteur && !x.demo) : [];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6"><div className="flex items-center gap-4"><button className="btn-retour" onClick={() => retour(secteur ? "/acces" : "/")} title="Revenir à la page précédente"><ArrowLeft /><span className="hidden sm:inline">Retour</span></button><a href="#/" aria-label="Page d'accueil"><Brand /></a></div><BoutonInstaller className="btn btn-outline btn-sm" /></header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pb-12 page-enter" key={secteur ?? "choix"}>
        {!secteur ? (
          <>
            <p className="eyebrow">Espace entreprise · étape 1 sur 2</p>
            <h1 className="mt-2 text-3xl font-bold">Quel est votre domaine d'activité ?</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Choisissez le domaine de votre entreprise pour vous connecter ou créer votre profil, sans clé d'activation. Les espaces BTP et Agriculture sont entièrement séparés.</p>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {(["BTP", "AGRI"] as Secteur[]).map((x) => (
                <a key={x} href={`#/acces/${chemin(x)}`} className="categorie-tile categorie-grande">
                  <span className={`categorie-icone ${x === "AGRI" ? "categorie-agri" : ""}`}>{x === "BTP" ? <HardHat size={26} /> : <Sprout size={26} />}</span>
                  <span className="block text-xl font-bold">{nomSecteur(x)}</span>
                  <span className="mt-1.5 block text-sm leading-6 text-muted-foreground">{x === "BTP" ? "Bâtiment et travaux publics : chantiers, lots, décomptes clients, marge à terminaison." : "Exploitations agricoles : campagnes, parcelles, récoltes, ventes et coût au kilo."}</span>
                  <span className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-primary">Continuer<ArrowRight size={15} /></span>
                </a>
              ))}
            </div>
            <p className="mt-8 text-xs text-muted-foreground">Envie de découvrir l'application avant de vous engager ? <button className="font-semibold text-primary hover:underline" onClick={() => demo("BTP")}>Démonstration BTP</button> · <button className="font-semibold text-primary hover:underline" onClick={() => demo("AGRI")}>Démonstration Agriculture</button></p>
          </>
        ) : (
          <>
            <p className="eyebrow flex items-center gap-2">{secteur === "BTP" ? <HardHat size={14} /> : <Sprout size={14} />}Espace {nomSecteur(secteur)} · étape 2 sur 2</p>
            <h1 className="mt-2 text-3xl font-bold">Accéder à mon espace {nomSecteur(secteur)}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Votre entreprise a déjà son profil {nomSecteur(secteur)} sur cet appareil : connectez-vous. Sinon, créez-le en deux minutes et profitez de {JOURS_ESSAI} jours d'essai gratuit. <a href="#/acces" className="font-semibold text-primary hover:underline">Changer de domaine</a></p>
            <div className="mt-8 grid gap-6 lg:grid-cols-2">
              <section className="panel p-6 md:p-7">
                <div className="flex items-center gap-3"><div className="dialog-icon"><LockKeyhole size={20} /></div><div><h2 className="text-lg font-bold">Se connecter</h2><p className="text-sm text-muted-foreground">Entreprises {nomSecteur(secteur)} enregistrées sur cet appareil</p></div></div>
                <div className="mt-5 grid gap-3">
                  {reels.length === 0 && <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm leading-6 text-muted-foreground">Aucune entreprise {nomSecteur(secteur)} sur cet appareil pour l'instant.<br />Créez le profil de votre entreprise pour commencer.</p>}
                  {reels.map((x) => (
                    <button key={x.id} onClick={() => ouvrir(x.id)} className="coverage-tile flex items-center gap-4 p-4 text-left">
                      <LogoEntreprise style={x.style} nom={x.nom} taille={42} />
                      <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug">{x.nom}</span><span className="mt-0.5 block text-xs text-muted-foreground">{x.ville}</span></span>
                      <ArrowRight size={18} className="shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              </section>
              <section className="panel flex flex-col p-6 md:p-7">
                <div className="flex items-center gap-3"><div className="dialog-icon"><KeyRound size={20} /></div><div><h2 className="text-lg font-bold">Créer le profil de mon entreprise</h2><p className="text-sm text-muted-foreground">En deux minutes, sans clé d'activation</p></div></div>
                <ul className="mt-5 grid gap-2.5 text-sm leading-6 text-muted-foreground">
                  <li className="flex gap-2.5"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-primary" />Essai gratuit de {JOURS_ESSAI} jours, toutes fonctions ouvertes</li>
                  <li className="flex gap-2.5"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-primary" />Logo, couleur et devise de votre entreprise</li>
                  <li className="flex gap-2.5"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-primary" />Clé d'activation saisie ensuite, depuis votre espace, une fois l'abonnement réglé</li>
                </ul>
                <a href={`#/activation/${chemin(secteur)}`} className="btn btn-primary btn-lg mt-6 self-start"><KeyRound />Créer le profil {nomSecteur(secteur)}</a>
              </section>
            </div>
          </>
        )}
      </main>
      <PiedDePage />
    </div>
  );
}

export function Activation({ secteurChoisi }: { secteurChoisi?: Secteur }) {
  const { creerProfil, chargerDemo, profils } = useStore();
  const toast = useToast();
  const [f, setF] = useState({ entreprise: "", ville: "Yaoundé", dg: "", code: "", code2: "", telephone: "+237 ", cle: "" });
  const [cat, setCat] = useState<{ categorie: string; modele: ModeleFiliere }>({ categorie: "", modele: "autre" });
  const [avecCle, setAvecCle] = useState(false);
  const filiere = cat.categorie.trim() ? construireFiliere(cat.categorie, cat.modele) : null;
  const [style, setStyle] = useState<StyleEntreprise>({ couleur: NUANCIER[0].hex });
  const [personnaliser, setPersonnaliser] = useState(false);
  const [devise, setDevise] = useState("F CFA");
  const [erreur, setErreur] = useState("");
  const [accepte, setAccepte] = useState(false);
  const [patiente, setPatiente] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setErreur(""); };
  const valider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secteurChoisi) return setErreur("Choisissez d'abord le domaine de votre entreprise : BTP ou Agriculture.");
    if (!f.entreprise.trim()) return setErreur("Indiquez le nom de votre entreprise.");
    if (!f.dg.trim()) return setErreur(`Indiquez votre nom (${secteurChoisi === "AGRI" ? "exploitant" : "directeur général"}).`);
    const chiffresTel = f.telephone.replace(/\D/g, "");
    if (chiffresTel.length > 3 && chiffresTel.length < 8) return setErreur("Le numéro WhatsApp semble incomplet.");
    if (secteurChoisi === "AGRI" && !filiere) return setErreur("Choisissez votre catégorie d'agriculture, ou saisissez-la si elle n'est pas dans la liste.");
    const pb = problemeCode(f.code);
    if (pb) return setErreur(pb);
    if (f.code !== f.code2) return setErreur("Les deux codes ne sont pas identiques.");
    if (!accepte) return setErreur("Acceptez les conditions d'utilisation et la politique de confidentialité.");
    setPatiente(true);
    const err = await creerProfil(secteurChoisi, f.entreprise.trim(), f.ville.trim(), f.dg.trim(), f.code, style, devise, { telephone: chiffresTel.length > 3 ? f.telephone : undefined, filiere: secteurChoisi === "AGRI" && filiere ? filiere : undefined });
    setPatiente(false);
    if (err) return setErreur(err);
    if (avecCle && f.cle.trim()) sessionStorage.setItem("ppm-cle-initiale", f.cle.trim());
    toast(`Bienvenue ! Votre profil ${voc(secteurChoisi).espace} est prêt${secteurChoisi === "AGRI" && filiere ? ` pour « ${filiere.categorie} »` : ""} : ${JOURS_ESSAI} jours d'essai gratuit.`);
    aller("/app/tableau");
  };
  const demo = (s: Secteur) => { chargerDemo(s); toast(`Démonstration ${voc(s).espace} ouverte.`); aller("/connexion"); };
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6"><div className="flex items-center gap-4"><button className="btn-retour" onClick={() => retour(secteurChoisi ? `/acces/${secteurChoisi === "BTP" ? "btp" : "agriculture"}` : "/acces")} title="Revenir à la page précédente"><ArrowLeft /><span className="hidden sm:inline">Retour</span></button><a href="#/" aria-label="Page d'accueil"><Brand /></a></div>{profils.length > 0 && <a href={secteurChoisi ? `#/acces/${secteurChoisi === "BTP" ? "btp" : "agriculture"}` : "#/acces"} className="btn btn-outline btn-sm"><Repeat2 />Profils existants</a>}</header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-6 px-6 pb-12 md:grid-cols-[1.25fr_1fr] page-enter">
        <form className="panel p-6 md:p-8" {...formulaire(valider)}>
          <p className="flex flex-wrap items-center gap-2"><span className="tag tag-ok">Essai gratuit de {JOURS_ESSAI} jours</span><span className="tag">Sans clé d'activation</span></p>
          <h1 className="mt-4 text-2xl font-bold">Créer le profil de votre entreprise</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Deux minutes suffisent. La clé d'activation remise par Yapithe &amp; Partners se saisit maintenant ou plus tard, depuis votre espace.</p>
          <div className="mt-6 grid gap-4">
            <div>
              <p className="field mb-2"><span>Domaine de l'entreprise</span></p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["BTP", "AGRI"] as Secteur[]).map((x) => (
                  <a key={x} href={`#/activation/${x === "BTP" ? "btp" : "agriculture"}`} onClick={() => setErreur("")} className={`coverage-tile flex items-center gap-3 p-4 text-left ${secteurChoisi === x ? "is-selected" : ""}`} aria-pressed={secteurChoisi === x}>
                    {x === "BTP" ? <HardHat className="text-primary" /> : <Sprout className="text-success" />}
                    <span><span className="block font-semibold">{x === "BTP" ? "BTP" : "Agriculture"}</span><span className="text-xs text-muted-foreground">{x === "BTP" ? "Chantiers, lots, décomptes" : "Campagnes, parcelles, récoltes"}</span></span>
                  </a>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom de l'entreprise"><input className="input" value={f.entreprise} onChange={set("entreprise")} autoFocus /></Field>
              <Field label="Ville ou localité"><input className="input" value={f.ville} onChange={set("ville")} placeholder="Ex. : Yaoundé, Douala, Bafoussam, Kribi" /></Field>
              <Field label={secteurChoisi === "AGRI" ? "Votre nom (exploitant principal)" : "Votre nom (directeur général)"}><input className="input" value={f.dg} onChange={set("dg")} /></Field>
              <Field label="Numéro WhatsApp" aide="Pour recevoir les alertes et le rapport du jour."><input className="input tabular" type="tel" inputMode="tel" value={f.telephone} onChange={set("telephone")} placeholder="+237 6XX XX XX XX" /></Field>
              <Field label="Code personnel (4 à 6 chiffres)" aide="Pour vous connecter. Enregistré chiffré."><input className="input tabular" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={f.code} onChange={(e) => { setF({ ...f, code: e.target.value.replace(/\D/g, "") }); setErreur(""); }} /></Field>
              <Field label="Confirmer le code"><input className="input tabular" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={f.code2} onChange={(e) => { setF({ ...f, code2: e.target.value.replace(/\D/g, "") }); setErreur(""); }} /></Field>
              <div className="sm:col-span-2"><Field label="Devise des montants"><select className="input" value={devise} onChange={(e) => setDevise(e.target.value)}>{DEVISES.map((x) => <option key={x.code} value={x.code}>{x.code} · {x.nom}</option>)}</select></Field></div>
            </div>
            {secteurChoisi === "AGRI" && (
              <div className="grid gap-3 rounded-xl border p-4">
                <div><p className="text-sm font-bold">Catégorie d'agriculture</p><p className="mt-0.5 text-xs leading-5 text-muted-foreground">Elle adapte les unités, les étapes de culture, les travaux de terrain et les indicateurs. Votre filière n'est pas dans la liste ? Choisissez « Autre » et écrivez-la.</p></div>
                <ChoixFiliere categorie={cat.categorie} changer={(categorie, modele) => { setCat({ categorie, modele }); setErreur(""); }} />
                {filiere && <ApercuFiliere f={filiere} />}
              </div>
            )}
            {personnaliser ? (
              <div>
                <p className="mb-1 text-sm font-bold">Style de l'entreprise</p>
                <p className="mb-3 text-xs leading-5 text-muted-foreground">Votre logo et votre couleur habillent l'espace de vos équipes. Modifiables à tout moment dans Paramètres.</p>
                <ChoixStyle valeur={style} changer={setStyle} nom={f.entreprise} />
              </div>
            ) : (
              <button type="button" className="flex items-center gap-2 self-start text-sm font-semibold text-primary hover:underline" onClick={() => setPersonnaliser(true)}><Plus size={16} />Ajouter le logo et la couleur de l'entreprise (facultatif)</button>
            )}
            {avecCle ? (
              <Field label="Clé d'activation remise par Yapithe & Partners" aide="Appliquée dès l'ouverture de votre espace. Sans clé, l'essai gratuit démarre."><input className="input tabular uppercase tracking-wider" value={f.cle} onChange={set("cle")} placeholder="XXXX-XXXX-XXXX-XXXX" autoComplete="off" /></Field>
            ) : (
              <button type="button" className="flex items-center gap-2 self-start text-sm font-semibold text-primary hover:underline" onClick={() => setAvecCle(true)}><KeyRound size={16} />J'ai déjà ma clé d'activation</button>
            )}
            <label className="flex items-start gap-3 text-sm leading-6 text-muted-foreground">
              <input type="checkbox" className="mt-1.5 h-4 w-4 shrink-0 accent-[var(--primary)]" checked={accepte} onChange={(e) => { setAccepte(e.target.checked); setErreur(""); }} />
              <span>J'accepte les <button type="button" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={() => ouvrirLegal("conditions")}>conditions d'utilisation</button> et la <button type="button" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={() => ouvrirLegal("confidentialite")}>politique de confidentialité</button>.</span>
            </label>
            {erreur && <p className="rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-2.5 text-sm font-semibold text-destructive">{erreur}</p>}
            <button type="button" onClick={envoyer(valider)} className="btn btn-primary btn-lg" disabled={patiente}><ArrowRight />{patiente ? "Création du profil…" : "Créer mon profil et commencer l'essai"}</button>
            <p className="text-center text-xs leading-5 text-muted-foreground">Après l'essai, l'application passe en lecture seule jusqu'à la saisie de la clé : vos données sont conservées.</p>
          </div>
        </form>
        <aside className="grid content-start gap-6">
          <div className="panel p-6">
            <h2 className="text-lg font-bold">Découvrir avec des données de démonstration</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Deux entreprises fictives, chacune dans son secteur, avec des projets en dérive pour voir les alertes et les validations.</p>
            <div className="mt-5 grid gap-3">
              <button className="coverage-tile flex items-center gap-3 p-4 text-left" onClick={() => demo("BTP")}><HardHat className="text-primary" /><span><span className="block font-semibold">Démonstration BTP</span><span className="text-xs text-muted-foreground">Bâtir Plus SARL · 3 chantiers</span></span></button>
              <button className="coverage-tile flex items-center gap-3 p-4 text-left" onClick={() => demo("AGRI")}><Sprout className="text-success" /><span><span className="block font-semibold">Démonstration Agriculture</span><span className="text-xs text-muted-foreground">Ferme Les Collines SARL · 3 campagnes</span></span></button>
            </div>
          </div>
          <div className="panel flex flex-col items-center gap-5 p-6 sm:flex-row sm:items-center">
            <CarteAnimee />
            <div className="text-sm leading-6 text-muted-foreground">
              <p className="font-semibold text-foreground">Pensé pour les entreprises de toute l'Afrique</p>
              <p className="mt-1">Chaque entreprise travaille dans sa devise : franc CFA, naira, cedi, shilling, rand, dirham… Espèces, banque et mobile money, saisie sur téléphone même sans réseau.</p>
              <p className="mt-2 flex items-center gap-2 text-xs"><WifiOff size={14} className="text-primary" />Les données restent sur l'appareil jusqu'à la synchronisation.</p>
            </div>
          </div>
        </aside>
      </main>
      <PiedDePage />
    </div>
  );
}

export function Connexion() {
  const { d, connecter, profils, changerProfil } = useStore();
  const [choix, setChoix] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [voir, setVoir] = useState(false);
  const [oubli, setOubli] = useState(false);
  const [erreur, setErreur] = useState("");
  const [patiente, setPatiente] = useState(false);
  useStyleEntreprise(d?.entreprise.style);
  if (!d) return null;
  const secteur = d.entreprise.secteur;
  const demo = d.entreprise.licence.cle === CLES_DEMO[secteur];
  const u = d.utilisateurs.find((x) => x.id === choix);
  const autres = profils.filter((x) => x.secteur === secteur && (!x.demo || x.id === d.entreprise.id));
  const chemin = secteur === "BTP" ? "btp" : "agriculture";
  const entrer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!choix || patiente || code.length < 4) return;
    setPatiente(true);
    const err = await connecter(choix, code);
    setPatiente(false);
    if (err) { setErreur(err); setCode(""); return; }
    aller(u ? accueilRole(u.role) : "/app/projets");
  };
  return (
    <div className="cx-page">
      <div className="cx-gauche">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button className="btn-retour" onClick={() => retour(`/acces/${chemin}`)} title="Revenir à la page précédente"><ArrowLeft /><span className="hidden sm:inline">Retour</span></button>
            <LogoEntreprise style={d.entreprise.style} nom={d.entreprise.nom} taille={36} />
            <span className="min-w-0 font-bold leading-snug">{d.entreprise.nom}</span>
          </div>
          <a href="#/acces" className="btn btn-outline btn-sm"><KeyRound />Changer d'entreprise</a>
        </header>
        <main className="cx-form page-enter">
          {autres.length > 1 && (
            <div className="mb-7 flex flex-wrap gap-2">
              {autres.map((x) => <button key={x.id} onClick={() => { changerProfil(x.id); setChoix(null); setCode(""); setErreur(""); }} className={`btn btn-sm ${x.id === d.entreprise.id ? "btn-primary" : "btn-outline"}`}>{x.secteur === "BTP" ? <HardHat /> : <Sprout />}{x.nom}</button>)}
            </div>
          )}
          <p className="eyebrow flex items-center gap-2">{secteur === "BTP" ? <HardHat size={14} /> : <Sprout size={14} />}Profil {voc(secteur).espace}</p>
          <h1 className="cx-titre">Bon retour parmi nous</h1>
          <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{secteur === "AGRI"
            ? "Reprenez vos campagnes, vos parcelles et vos récoltes là où vous les avez laissées."
            : "Reprenez vos chantiers, vos lots et vos décomptes là où vous les avez laissés."}</p>
          <form {...formulaire(entrer)} className="mt-8 grid gap-5">
            <div className="field"><span>Qui se connecte ?</span>
              <ChoixPersonne libelle="Qui se connecte ?" valeur={choix} changer={(id) => { setChoix(id); setCode(""); setErreur(""); }}
                personnes={d.utilisateurs.filter((x) => x.actif).map((x) => ({ id: x.id, nom: x.nom, detail: x.fonction === ROLES[x.role] ? x.fonction : `${x.fonction} · ${ROLES[x.role]}` }))} />
            </div>
            <div className="field">
              <span className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="cx-code">Code personnel{u ? ` de ${u.nom}` : ""}</label><button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setOubli((o) => !o)} aria-expanded={oubli}>Code oublié ?</button></span>
              <div className="relative">
                <input id="cx-code" className="input tabular pr-12 text-lg tracking-[0.45em]" inputMode="numeric" autoComplete="off" maxLength={6} type={voir ? "text" : "password"} value={code} disabled={!u}
                  placeholder={u ? "4 à 6 chiffres" : "Choisissez d'abord votre nom"} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErreur(""); }} />
                <button type="button" className="cx-oeil" onClick={() => setVoir((v) => !v)} aria-label={voir ? "Masquer le code" : "Afficher le code"} aria-pressed={voir} disabled={!u}>{voir ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
              {oubli && <p className="cx-note">Seul le responsable de l'entreprise peut vous attribuer un nouveau code, depuis « Paramètres et accès », rubrique « Utilisateurs et rôles ».</p>}
            </div>
            {erreur && <p className="rounded-md bg-[color-mix(in_oklch,var(--destructive)_9%,var(--card))] px-3 py-2.5 text-sm font-semibold text-destructive">{erreur}</p>}
            <button type="button" onClick={envoyer(entrer)} className="btn btn-primary btn-lg cx-bouton" disabled={patiente || !u || code.length < 4}>{patiente ? "Vérification…" : "Se connecter"}<ArrowRight /></button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">Nouvelle entreprise ? <a href={`#/activation/${chemin}`} className="font-semibold text-primary hover:underline">Créer son profil</a></p>
          {demo && <p className="mt-2 text-center text-xs leading-5 text-muted-foreground">{u ? `Démonstration : le code de ${u.nom} est ${CODES_DEMO[u.id]}.` : "Démonstration : choisissez un nom, son code s'affichera ici."}</p>}
        </main>
        <footer className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} {CABINET.nom} · {CABINET.signature}</span><span aria-hidden="true">·</span>
          <button type="button" className="font-semibold text-foreground hover:underline" onClick={() => ouvrirLegal("confidentialite")}>Confidentialité</button><span aria-hidden="true">·</span>
          <button type="button" className="font-semibold text-foreground hover:underline" onClick={() => ouvrirLegal("conditions")}>Conditions</button>
        </footer>
      </div>
      <div className="cx-droite"><Suspense fallback={null}><VitrineConnexion secteur={secteur} /></Suspense></div>
    </div>
  );
}
