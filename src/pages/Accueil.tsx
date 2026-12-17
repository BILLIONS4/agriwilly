// Page d'accueil de Chronos : écran d'ouverture et de connexion (identifiant + code personnel),
// avec les profils de test des deux démonstrations (BTP et Agriculture).
import { useMemo, useRef, useState } from "react";
import { Eye, EyeOff, HardHat, Sprout, Truck, Warehouse, Users, Coins, ChartNoAxesCombined, Settings, Building2, Plus, CircleHelp, FileText, CircleCheck, WifiOff, LogIn, FlaskConical } from "lucide-react";
import { useStore } from "@/lib/store";
import { UTILISATEURS_DEMO, CODE_DEMO } from "@/lib/seed";
import { accueilRole } from "@/lib/perm";
import { JOURS_ESSAI } from "@/lib/console";
import { aller } from "@/lib/router";
import { CABINET, ouvrirLegal } from "@/components/legal";
import { Dialog, LogoYapithe, formulaire, envoyer } from "@/components/ui";
import { BoutonInstaller } from "@/components/pwa";
import type { Role, Secteur } from "@/lib/types";
import logo from "@/assets/chronos-logo.png";

const SOUVENIR = "chronos-souvenir";
const VERSION = "2026.12";
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const initiales = (nom: string) => nom.replace(/^(Dr|M\.|Mme|Mlle)\s+/i, "").split(/[\s-]+/).filter(Boolean).slice(0, 2).map((m) => m[0]?.toUpperCase()).join("");
const lireSouvenir = () => { try { return JSON.parse(localStorage.getItem(SOUVENIR) ?? "null") as { identifiant: string; profilId?: string } | null; } catch { return null; } };

interface Candidat { profilId: string; userId: string; role: Role; entreprise: string; ville: string; demo: boolean; secteur: Secteur }

export function Accueil() {
  const { profils, donneesProfil, connecterDans, chargerDemo, enLigne } = useStore();
  const memo = useMemo(lireSouvenir, []);
  const [identifiant, setIdentifiant] = useState(memo?.identifiant ?? "");
  const [code, setCode] = useState("");
  const [voir, setVoir] = useState(false);
  const [souvenir, setSouvenir] = useState(!!memo);
  const [oubli, setOubli] = useState(false);
  const [erreur, setErreur] = useState("");
  const [patiente, setPatiente] = useState(false);
  const [prefere, setPrefere] = useState<string | undefined>(memo?.profilId); // id d'entreprise, ou « demo:BTP » / « demo:AGRI »
  const [choix, setChoix] = useState<Candidat[] | null>(null);
  const [onglet, setOnglet] = useState<Secteur>("BTP");
  const [doc, setDoc] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);

  const candidats = (): Candidat[] => {
    const n = norm(identifiant);
    if (!n) return [];
    return profils.flatMap((pr) => (donneesProfil(pr.id)?.utilisateurs ?? [])
      .filter((u) => u.actif && norm(u.nom) === n)
      .map((u) => ({ profilId: pr.id, userId: u.id, role: u.role, entreprise: pr.nom, ville: pr.ville, demo: pr.demo, secteur: pr.secteur })));
  };

  const ouvrir = async (c: Candidat) => {
    setPatiente(true);
    const err = await connecterDans(c.profilId, c.userId, code);
    setPatiente(false);
    if (err) { setErreur(err); setCode(""); setChoix(null); return; }
    try { if (souvenir) localStorage.setItem(SOUVENIR, JSON.stringify({ identifiant: identifiant.trim(), profilId: c.profilId })); else localStorage.removeItem(SOUVENIR); } catch { /* stockage indisponible */ }
    aller(accueilRole(c.role));
  };

  const entrer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (patiente) return;
    setErreur(""); setChoix(null);
    if (!identifiant.trim()) { setErreur("Saisissez votre identifiant : votre prénom et votre nom, tels que votre entreprise les a enregistrés."); return; }
    if (code.length < 4) { setErreur("Saisissez votre code personnel (4 à 6 chiffres)."); return; }
    let cs = candidats();
    if (cs.length === 0) { setErreur("Identifiant inconnu sur cet appareil. Vérifiez l'orthographe, choisissez un profil de test ou ouvrez votre espace entreprise."); return; }
    if (cs.length > 1 && prefere) {
      const p = prefere.startsWith("demo:") ? cs.filter((c) => c.demo && c.secteur === prefere.slice(5)) : cs.filter((c) => c.profilId === prefere);
      if (p.length === 1) cs = p;
    }
    if (cs.length > 1) { setChoix(cs); return; }
    await ouvrir(cs[0]);
  };

  // Un profil de test remplit l'identifiant et le code : il ne reste qu'à cliquer sur « Se connecter »
  const choisirTest = (s: Secteur, nom: string) => {
    chargerDemo(s);
    setIdentifiant(nom); setCode(CODE_DEMO); setPrefere("demo:" + s); setErreur(""); setChoix(null); setOubli(false);
    requestAnimationFrame(() => bouton.current?.focus());
  };

  return (
    <div className="chr-page">
      <aside className="chr-visuel" aria-hidden="true"><Illustration /></aside>

      <div className="chr-droite">
        <main className="chr-contenu page-enter">
          <div className="chr-marque">
            <img src={logo} alt="" width={52} height={52} className="chr-logo" />
            <div className="min-w-0">
              <p className="chr-nom">CHRONOS</p>
              <p className="chr-baseline">Pilotage des projets de terrain · BTP et Agriculture</p>
            </div>
          </div>

          <h1 className="chr-titre">Bienvenue sur Chronos</h1>
          <p className="chr-sous">Votre espace de travail unifié pour piloter vos chantiers, vos campagnes et vos équipes</p>

          <section className="chr-carte" aria-labelledby="chr-carte-titre">
            <h2 id="chr-carte-titre" className="chr-carte-titre">Bonjour et bienvenue dans votre espace de pilotage</h2>
            <p className="chr-carte-sous">Connectez-vous pour accéder à vos projets, vos validations et vos tableaux de bord</p>

            <form {...formulaire(entrer)} className="mt-5 grid gap-4">
              <div className="chr-champ">
                <label htmlFor="chr-id">Identifiant</label>
                <input id="chr-id" className="input" autoComplete="username" value={identifiant} placeholder="Prénom et nom, ex. Aïcha Bello"
                  onChange={(e) => { setIdentifiant(e.target.value); setErreur(""); setChoix(null); setPrefere(undefined); }} />
              </div>
              <div className="chr-champ">
                <label htmlFor="chr-code">Code personnel</label>
                <div className="relative">
                  <input id="chr-code" className="input tabular pr-12" inputMode="numeric" autoComplete="current-password" maxLength={6} type={voir ? "text" : "password"}
                    value={code} placeholder="4 à 6 chiffres" onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErreur(""); }} />
                  <button type="button" className="chr-oeil" onClick={() => setVoir((v) => !v)} aria-label={voir ? "Masquer le code" : "Afficher le code"} aria-pressed={voir}>{voir ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="chr-coche"><input type="checkbox" checked={souvenir} onChange={(e) => setSouvenir(e.target.checked)} />Se souvenir de moi</label>
                <button type="button" className="chr-lien" onClick={() => setOubli((o) => !o)} aria-expanded={oubli}>Code oublié ?</button>
              </div>
              {oubli && <p className="chr-note">Seul le responsable de votre entreprise peut vous attribuer un nouveau code, depuis « Paramètres et accès », rubrique « Utilisateurs et rôles ».</p>}

              {choix && (
                <div className="chr-choix" role="group" aria-label="Choisir votre entreprise">
                  <p className="text-sm font-semibold">Ce nom existe dans plusieurs entreprises de cet appareil : laquelle ?</p>
                  <div className="mt-2 grid gap-2">
                    {choix.map((c) => (
                      <button key={c.profilId} type="button" className="chr-choix-item" onClick={() => ouvrir(c)} disabled={patiente}>
                        {c.secteur === "BTP" ? <HardHat size={17} /> : <Sprout size={17} />}
                        <span className="min-w-0 flex-1 text-left"><span className="block font-semibold">{c.entreprise}</span><span className="block text-xs text-muted-foreground">{c.ville}{c.demo ? " · démonstration" : ""}</span></span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {erreur && <p className="chr-erreur" role="alert">{erreur}</p>}

              <button ref={bouton} type="button" onClick={envoyer(entrer)} className="chr-bouton" disabled={patiente}>
                <LogIn size={18} />{patiente ? "Vérification…" : "Se connecter"}
              </button>
            </form>

            <div className="chr-alternatives">
              <button type="button" className="chr-secondaire" onClick={() => aller("/acces")}><Building2 size={16} />Mon espace entreprise</button>
              <button type="button" className="chr-secondaire" onClick={() => aller("/activation")}><Plus size={16} />Créer mon entreprise</button>
            </div>

            <div className="chr-tests">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="chr-tests-titre"><FlaskConical size={15} />Profils de test</p>
                <span className="chr-tests-code">Code de tous les profils : <b className="tabular">{CODE_DEMO}</b></span>
              </div>
              <div className="chr-onglets" role="tablist" aria-label="Démonstration">
                {(["BTP", "AGRI"] as Secteur[]).map((s) => (
                  <button key={s} type="button" role="tab" aria-selected={onglet === s} className={`chr-onglet ${onglet === s ? "actif" : ""}`} onClick={() => setOnglet(s)}>
                    {s === "BTP" ? <HardHat size={15} /> : <Sprout size={15} />}{s === "BTP" ? "BTP · Bâtir Plus SARL" : "Agriculture · Ferme Les Collines"}
                  </button>
                ))}
              </div>
              <div className="chr-profils" role="tabpanel">
                {UTILISATEURS_DEMO[onglet].map((u) => {
                  const actif = prefere === "demo:" + onglet && norm(identifiant) === norm(u.nom);
                  return (
                    <button key={u.id} type="button" className={`chr-profil ${actif ? "actif" : ""}`} onClick={() => choisirTest(onglet, u.nom)} aria-pressed={actif}>
                      <span className="chr-avatar">{initiales(u.nom)}</span>
                      <span className="min-w-0 flex-1 text-left"><span className="block text-[13px] font-semibold leading-snug">{u.nom}</span><span className="block text-[11.5px] leading-snug text-muted-foreground">{u.fonction}</span></span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </main>

        <footer className="chr-pied">
          <div className="chr-pied-liens">
            <a href={`https://wa.me/${CABINET.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"><CircleHelp size={15} />Besoin d'aide ? Contacter le support technique</a>
            <button type="button" onClick={() => setDoc(true)}><FileText size={15} />Documentation</button>
            <span className={enLigne ? "chr-etat" : "chr-etat hors"}>{enLigne ? <CircleCheck size={15} /> : <WifiOff size={15} />}État du système : <b>{enLigne ? "Opérationnel" : "Hors connexion, vos données restent disponibles"}</b></span>
            <BoutonInstaller className="chr-installer" />
          </div>
          <div className="chr-pied-bas">
            <span>Version {VERSION} · © {new Date().getFullYear()} Chronos</span>
            <span className="chr-powered">Powered by <LogoYapithe taille={0.42} /></span>
            <span>{CABINET.nom} · Carrefour Bastos, Yaoundé · <a href={`https://${CABINET.site}`} target="_blank" rel="noopener noreferrer">{CABINET.site}</a></span>
            <span><button type="button" onClick={() => ouvrirLegal("confidentialite")}>Confidentialité</button> · <button type="button" onClick={() => ouvrirLegal("conditions")}>Conditions</button></span>
          </div>
        </footer>
      </div>

      <Dialog ouvert={doc} fermer={() => setDoc(false)} icone={FileText} titre="Documentation" sousTitre="L'essentiel pour bien démarrer avec Chronos"
        pied={<button className="btn btn-primary" onClick={() => setDoc(false)}>J'ai compris</button>}>
        <ol className="grid gap-4 text-sm leading-6">
          <li className="chr-doc"><span>1</span><p><b>Se connecter.</b> Saisissez votre prénom et votre nom, tels que votre entreprise les a enregistrés, puis votre code personnel. « Se souvenir de moi » garde votre identifiant sur cet appareil.</p></li>
          <li className="chr-doc"><span>2</span><p><b>Découvrir avec les profils de test.</b> Choisissez un profil BTP ou Agriculture : l'identifiant et le code se remplissent, il ne reste qu'à cliquer sur « Se connecter ». Chaque profil ne voit que ce que son rôle permet.</p></li>
          <li className="chr-doc"><span>3</span><p><b>Créer votre entreprise.</b> « Créer mon entreprise » ouvre un essai gratuit de {JOURS_ESSAI} jours, sans clé d'activation. La clé se saisit ensuite depuis votre espace.</p></li>
          <li className="chr-doc"><span>4</span><p><b>Adapter Chronos à votre entreprise.</b> Une fois connecté, le responsable active les modules utiles, fixe ses règles de validation et ajoute ses champs sur mesure, dans « Adapter à mon entreprise ».</p></li>
          <li className="chr-doc"><span>5</span><p><b>Travailler partout.</b> Chronos s'installe sur téléphone et ordinateur et fonctionne sans réseau : les saisies sont gardées sur l'appareil.</p></li>
        </ol>
      </Dialog>
    </div>
  );
}

// Engrenage : dents régulières autour d'un cercle
function engrenage(cx: number, cy: number, r: number, dents: number, h = r * 0.2) {
  const pas = (Math.PI * 2) / dents;
  const pt = (rr: number, a: number) => `${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
  let d = "";
  for (let i = 0; i < dents; i++) {
    const a = i * pas;
    d += `${i ? "L" : "M"}${pt(r - h, a)} L${pt(r, a + pas * 0.14)} L${pt(r, a + pas * 0.44)} L${pt(r - h, a + pas * 0.58)} `;
  }
  return d + "Z";
}

const C = { x: 200, y: 290 };
const NOEUDS = [
  { a: -90, Icone: Settings, chaud: true },
  { a: -38, Icone: ChartNoAxesCombined },
  { a: 0, Icone: Truck },
  { a: 38, Icone: Sprout, chaud: true },
  { a: 90, Icone: Coins },
  { a: 142, Icone: Users },
  { a: 180, Icone: Warehouse },
  { a: -142, Icone: HardHat, chaud: true },
].map((n) => ({ ...n, x: C.x + 158 * Math.cos((n.a * Math.PI) / 180), y: C.y + 158 * Math.sin((n.a * Math.PI) / 180) }));

// Pistes de circuit qui partent des nœuds vers les bords
const PISTES = ["M200 106 L200 58 L138 58", "M339 170 L366 143 L366 86", "M384 290 L400 290", "M339 410 L370 441 L370 512", "M200 474 L200 524 L262 524", "M61 410 L30 441 L30 468", "M16 290 L0 290", "M61 170 L34 143 L34 70"];
const FINS = [[138, 58], [366, 86], [370, 512], [262, 524], [30, 468], [34, 70]];

function Illustration() {
  return (
    <div className="chr-scene">
      <svg viewBox="0 0 400 560" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="chr-acier" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f6f5" /><stop offset=".55" stopColor="#c9d3ce" /><stop offset="1" stopColor="#8c9d95" /></linearGradient>
          <linearGradient id="chr-acier2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e9eeeb" /><stop offset="1" stopColor="#7f9189" /></linearGradient>
          <filter id="chr-lueur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <radialGradient id="chr-halo"><stop offset="0" stopColor="#f2a65a" stopOpacity=".38" /><stop offset="1" stopColor="#f2a65a" stopOpacity="0" /></radialGradient>
        </defs>

        <circle cx={C.x} cy={C.y} r="150" fill="url(#chr-halo)" />
        {/* pistes de circuit */}
        <g stroke="rgba(255,255,255,.34)" strokeWidth="1.3" fill="none">
          {PISTES.map((d) => <path key={d} d={d} />)}
          {NOEUDS.map((n) => {
            const r = (n.a * Math.PI) / 180;
            return <line key={n.a} x1={C.x + 100 * Math.cos(r)} y1={C.y + 100 * Math.sin(r)} x2={C.x + 131 * Math.cos(r)} y2={C.y + 131 * Math.sin(r)} />;
          })}
        </g>
        {FINS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.4" fill="#f4a259" filter="url(#chr-lueur)" className="chr-pulse" />)}

        {/* anneaux */}
        <g className="chr-rot-lent" style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
          <circle cx={C.x} cy={C.y} r="118" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1.2" strokeDasharray="2 7" />
        </g>
        <g className="chr-rot-inv" style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
          <circle cx={C.x} cy={C.y} r="98" fill="none" stroke="#f2a65a" strokeWidth="2.4" strokeDasharray="96 30 46 70 30 60" strokeLinecap="round" filter="url(#chr-lueur)" opacity=".9" />
          {[0, 120, 240].map((a) => <circle key={a} cx={C.x + 98 * Math.cos((a * Math.PI) / 180)} cy={C.y + 98 * Math.sin((a * Math.PI) / 180)} r="3.6" fill="#ffd2a6" filter="url(#chr-lueur)" />)}
        </g>
        {NOEUDS.map((n) => {
          const r = (n.a * Math.PI) / 180;
          return <circle key={n.a} cx={C.x + 118 * Math.cos(r)} cy={C.y + 118 * Math.sin(r)} r="3" fill="#f4a259" filter="url(#chr-lueur)" className="chr-pulse" />;
        })}

        {/* engrenage central */}
        <g className="chr-rot" style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
          <path d={engrenage(C.x, C.y, 74, 12, 15)} fill="url(#chr-acier)" stroke="rgba(255,255,255,.7)" strokeWidth="1" />
          <circle cx={C.x} cy={C.y} r="44" fill="none" stroke="rgba(30,60,48,.35)" strokeWidth="6" />
        </g>
        <circle cx={C.x} cy={C.y} r="29" fill="#0c2c20" stroke="rgba(255,255,255,.55)" strokeWidth="1.5" />
        <circle cx={C.x} cy={C.y} r="12" fill="none" stroke="#f2a65a" strokeWidth="2" filter="url(#chr-lueur)" />

        {/* petits engrenages */}
        <g className="chr-rot-inv-vite" style={{ transformOrigin: "112px 500px" }}>
          <path d={engrenage(112, 500, 28, 9, 7)} fill="url(#chr-acier2)" stroke="rgba(255,255,255,.6)" strokeWidth=".8" />
          <circle cx="112" cy="500" r="10" fill="#123a2b" />
        </g>
        <g className="chr-rot-vite" style={{ transformOrigin: "300px 92px" }} opacity=".75">
          <path d={engrenage(300, 92, 18, 8, 5)} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.4" />
          <circle cx="300" cy="92" r="6" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.4" />
        </g>

        {/* petits graphiques et documents décoratifs */}
        <g fill="rgba(255,255,255,.32)">
          {[0, 1, 2, 3].map((i) => <rect key={i} x={46 + i * 9} y={234 - [10, 18, 14, 26][i]} width="5" height={[10, 18, 14, 26][i]} rx="1.2" />)}
          {[0, 1, 2, 3].map((i) => <rect key={i} x={324 + i * 9} y={560 - 22 - [12, 20, 28, 16][i]} width="5" height={[12, 20, 28, 16][i]} rx="1.2" />)}
        </g>
        <g stroke="rgba(255,255,255,.3)" strokeWidth="1.6" strokeLinecap="round">
          {[0, 1, 2, 3].map((i) => <line key={i} x1="334" x2={i === 3 ? 352 : 372} y1={346 + i * 7} y2={346 + i * 7} />)}
        </g>
      </svg>
      {NOEUDS.map(({ a, x, y, Icone, chaud }) => (
        <span key={a} className={`chr-noeud ${chaud ? "chaud" : ""}`} style={{ left: `${(x / 400) * 100}%`, top: `${(y / 560) * 100}%` }}><Icone /></span>
      ))}
    </div>
  );
}
