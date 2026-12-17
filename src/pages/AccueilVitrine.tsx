// Page d'accueil de Project Performance Manager, construite avec le moteur scroll-craft.
// Grammaire « scène partagée » : deux colonnes tenues pendant tout le défilement, sans pilotage à gauche,
// avec l'application à droite. Le séparateur porte les deux noms et l'avancée de l'argument ; à la fin
// il glisse jusqu'au bord et la colonne de droite prend toute la largeur pour la clôture.
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import "@/vendor/scrollcraft/scrollcraft.js";
import "@/accueil.css";
import { ouvrirLegal, CABINET } from "@/components/legal";
import { aller } from "@/lib/router";
import pointage from "@/assets/accueil/pointage.jpg";
import magasin from "@/assets/accueil/magasin.jpg";
import terrainMobile from "@/assets/accueil/terrain-mobile.jpg";
import avances from "@/assets/accueil/avances.jpg";
import tresorerie from "@/assets/accueil/tresorerie.jpg";
import ecarts from "@/assets/accueil/ecarts.jpg";
import pAerienne from "@/assets/accueil/palmeraie-aerienne.jpg";
import pPalmeraie from "@/assets/accueil/palmeraie.jpg";
import pMaraichage from "@/assets/intro/agri-maraichage.jpg";
import pRegimes from "@/assets/accueil/regimes.jpg";
import pRecolte from "@/assets/accueil/recolte-palme.jpg";
import pMoisson from "@/assets/accueil/moisson-soir.jpg";
import planCiel from "@/assets/accueil/plans/ciel.webp";
import planChamp from "@/assets/accueil/plans/champ.webp";
import planTracteur from "@/assets/accueil/plans/tracteur.webp";
import planSol from "@/assets/accueil/plans/sol-avant.webp";
import { LogoYapithe } from "@/components/ui";

declare global { interface Window { ScrollCraft: { mount: (root: Element, opts?: object) => { destroy: () => void; layout: () => void } } } }


// Les cinq étapes de l'argument : ce qui fuit sans pilotage, ce que l'outil fait à la place
const ETAPES = [
  { nom: "Équipes", photo: pPalmeraie, alt: "Allée d'une palmeraie à huile",
    sans: "Un cahier de pointage, et des heures que personne ne peut vérifier.",
    titre: "Chaque personne pointée sur sa parcelle.", texte: "Photo ou émargement, position GPS quand le réseau suit, et rien ne se perd quand il ne suit pas.",
    ecran: pointage, legende: "Pointages de la semaine" },
  { nom: "Intrants", photo: pMaraichage, alt: "Productrice au travail dans une parcelle maraîchère",
    sans: "Des sacs d'engrais sortis du magasin, jamais arrivés au champ.",
    titre: "Du magasin à la parcelle, chaque sac a une trace.", texte: "Le chef d'équipe confirme ce qu'il a reçu, appliqué et rapporté. Un écart déclenche une alerte.",
    ecran: magasin, telephone: terrainMobile, legende: "Sorties du magasin et confirmation sur le terrain" },
  { nom: "Avances", photo: pRegimes, alt: "Régimes de noix de palme mûrs sur le palmier",
    sans: "Des avances données de la main à la main, oubliées le jour de la paie.",
    titre: "Les avances se retiennent seules sur la paie.", texte: "Un reçu à signer pour ceux qui n'ont pas de téléphone, et le reste à retenir suivi personne par personne.",
    ecran: avances, legende: "Avances et retenues" },
  { nom: "Trésorerie", photo: pRecolte, alt: "Tas de régimes de palme récoltés, prêts à partir",
    sans: "Le trou dans la caisse, on le découvre en fin de mois.",
    titre: "Le point du soir arrive sur WhatsApp.", texte: "Ce qui est entré, ce qui est sorti, le solde en caisse et en banque, ce qu'il faudra payer dans les sept jours.",
    ecran: tresorerie, legende: "Trésorerie du jour" },
  { nom: "Marge", photo: pMoisson, alt: "Moissonneuse-batteuse dans un champ de blé au coucher du soleil",
    sans: "La marge de la campagne se devine, une fois la récolte vendue.",
    titre: "La marge se lit au franc près, avant la fin.", texte: "Coût au kilo, seuil de rentabilité et écarts expliqués : prix de vente, rendement, dépenses.",
    ecran: ecarts, legende: "Analyse des écarts" },
] as const;

// Calendrier de l'acte unique (fraction du défilement)
const T = { etapes: 0.08, pas: 0.118, pliage: [0.69, 0.76], fin: 0.745 } as const;
const fen = (i: number) => [T.etapes + i * T.pas, T.etapes + i * T.pas + T.pas * 1.16] as const;
const lisse = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

// ── Scène d'ouverture en profondeur (méthode « hero-depth » de scroll-craft) ──
// Une photo découpée en plans : ciel et soleil, champ, tracteur détouré, poussière, sol du premier plan.
// Chaque plan grandit à sa vitesse autour de son point d'appui (le tracteur reste posé sur sa roue arrière),
// le titre est rangé entre le champ et le tracteur, et le pointeur décale légèrement chaque plan.
const IMG = { w: 1197, h: 702 };
const PLANS: Record<string, { pivot: [number, number]; echelle: number; pointeur: number; glisse?: number }> = {
  ciel: { pivot: [710, 298], echelle: 0.05, pointeur: 5 },
  champ: { pivot: [600, 329], echelle: 0.1, pointeur: 10 },
  tracteur: { pivot: [301, 551], echelle: 0.22, pointeur: 17, glisse: 0.018 },
  poussiere: { pivot: [400, 540], echelle: 0.28, pointeur: 24 },
  sol: { pivot: [600, 702], echelle: 0.34, pointeur: 30 },
};

function useScenePlans(acte: React.RefObject<HTMLElement | null>, boite: React.RefObject<HTMLDivElement | null>, poussiere: React.RefObject<HTMLCanvasElement | null>, entree: React.MouseEvent | null) {
  void entree;
  useEffect(() => {
    const a = acte.current, b = boite.current, cv = poussiere.current;
    if (!a || !b || !cv) return;
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fin = matchMedia("(hover: hover) and (pointer: fine)").matches && !reduit;
    const ctx = cv.getContext("2d");
    const plans = [...b.querySelectorAll<HTMLElement>("[data-plan]")];
    const texte = a.querySelector<HTMLElement>(".ppm-heros-titre"), suite = a.querySelector<HTMLElement>(".ppm-heros-suite"), nuit = a.querySelector<HTMLElement>(".ppm-heros-nuit");
    let W = 0, H = 0, s = 1, ox = 0, oy = 0, f = 0, visible = true, mx = 0, my = 0, cx = 0, cy = 0;
    const versBoite = (x: number, y: number) => [ox + x * s, oy + y * s] as const;
    // Correspondance image → boîte (object-fit: cover, position lue dans le CSS)
    const mesurer = () => {
      W = b.clientWidth; H = b.clientHeight;
      s = Math.max(W / IMG.w, H / IMG.h);
      const pos = getComputedStyle(b).getPropertyValue("--cadre-x").trim();
      const px = pos ? parseFloat(pos) / 100 : 0.5;
      ox = (W - IMG.w * s) * px; oy = (H - IMG.h * s) * 0.5;
      for (const el of plans) {
        const d = PLANS[el.dataset.plan!]; if (!d) continue;
        const [x, y] = versBoite(d.pivot[0], d.pivot[1]);
        el.style.transformOrigin = `${x}px ${y}px`;
      }
      const r = Math.min(devicePixelRatio, 1.5);
      cv.width = Math.round(W * r); cv.height = Math.round(H * r); ctx?.setTransform(r, 0, 0, r, 0, 0);
      b.style.setProperty("--ox", `${ox}px`); b.style.setProperty("--oy", `${oy}px`); b.style.setProperty("--iw", `${IMG.w * s}px`); b.style.setProperty("--ih", `${IMG.h * s}px`);
    };
    // Poussière soulevée par les roues, et quelques grains dans la lumière du soleil
    const grains = Array.from({ length: 130 }, (_, i) => ({ i, t: Math.random(), v: 0.04 + Math.random() * 0.09, x0: 250 + Math.random() * 380, y0: 470 + Math.random() * 90, dx: -(60 + Math.random() * 260), dy: -(30 + Math.random() * 150), r: 0.6 + Math.random() * 2.2, a: 0.12 + Math.random() * 0.4, soleil: i % 5 === 0 }));
    const dessiner = (p: number, dt: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (const g of grains) {
        g.t = (g.t + dt * g.v * (1 + p * 1.5)) % 1;
        const k = g.t;
        const x = g.soleil ? 560 + (g.x0 - 250) * 0.9 + g.dx * 0.2 * k : g.x0 + g.dx * k;
        const y = g.soleil ? 180 + (g.y0 - 470) * 1.6 + g.dy * 0.3 * k : g.y0 + g.dy * k;
        const [bx, by] = versBoite(x, y);
        const al = g.a * Math.sin(Math.PI * k) * (g.soleil ? 0.7 : 1);
        ctx.fillStyle = `rgba(255, 214, 160, ${al.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(bx, by, g.r * s * (1 + p * 0.4), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    };
    let avant = performance.now();
    const image = () => {
      f = 0;
      if (!visible) return;
      const t = performance.now(), dt = Math.min(0.05, (t - avant) / 1000); avant = t;
      const p = reduit ? 0 : Math.max(0, Math.min(1, parseFloat(a.style.getPropertyValue("--sc-p")) || 0));
      cx += (mx - cx) * Math.min(1, dt * 4); cy += (my - cy) * Math.min(1, dt * 4);
      const e = p * p * (3 - 2 * p);
      for (const el of plans) {
        const d = PLANS[el.dataset.plan!]; if (!d) continue;
        const k = 1 + d.echelle * e;
        el.style.transform = `translate3d(${(cx * d.pointeur + (d.glisse ?? 0) * e * W).toFixed(2)}px, ${(cy * d.pointeur * 0.6).toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
      }
      if (texte) { texte.style.transform = `translate3d(${(cx * 7).toFixed(2)}px, ${(-46 * e + cy * 4).toFixed(2)}px, 0) scale(${(1 - 0.07 * e).toFixed(4)})`; texte.style.opacity = String(1 - Math.max(0, Math.min(1, (p - 0.38) / 0.36))); }
      if (suite) suite.style.opacity = String(1 - Math.max(0, Math.min(1, (p - 0.22) / 0.28)));
      if (nuit) nuit.style.opacity = String(Math.max(0, Math.min(1, (p - 0.66) / 0.34)) * 0.88);
      dessiner(p, reduit ? 0 : dt);
      f = requestAnimationFrame(image);
    };
    const bouge = (ev: PointerEvent) => { mx = (ev.clientX / innerWidth - 0.5) * 2; my = (ev.clientY / innerHeight - 0.5) * 2; };
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting && !document.hidden; if (visible && !f) { avant = performance.now(); f = requestAnimationFrame(image); } });
    io.observe(b);
    const ro = new ResizeObserver(mesurer); ro.observe(b);
    if (fin) addEventListener("pointermove", bouge, { passive: true });
    mesurer(); f = requestAnimationFrame(image);
    return () => { cancelAnimationFrame(f); io.disconnect(); ro.disconnect(); removeEventListener("pointermove", bouge); };
  }, [acte, boite, poussiere]);
}

// Entrée façon applications Yapithe : un cercle s'ouvre depuis le bouton
function useEntree() {
  const [t, setT] = useState<{ x: number; y: number; r: number } | null>(null);
  const entrer = (e: React.MouseEvent, cible: string) => {
    e.preventDefault();
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { aller(cible); return; }
    setT({ x, y, r });
    setTimeout(() => { aller(cible); setT(null); }, 620);
  };
  const voile = t && <div className="entree-transition" style={{ left: t.x - t.r, top: t.y - t.r, width: t.r * 2, height: t.r * 2 }} />;
  return { entrer, voile };
}

export function AccueilVitrine() {
  const racine = useRef<HTMLDivElement>(null);
  const acte = useRef<HTMLElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const heros = useRef<HTMLElement>(null);
  const plans = useRef<HTMLDivElement>(null);
  const grains = useRef<HTMLCanvasElement>(null);
  const { entrer, voile } = useEntree();
  useScenePlans(heros, plans, grains, null);
  const CTA = "Accéder à mon espace";

  useEffect(() => {
    const el = racine.current, a = acte.current, st = scene.current;
    if (!el || !a || !st) return;
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const api = window.ScrollCraft.mount(el);
    let f = 0;

    // Lecture de l'avancée de l'acte (publiée par le moteur) et calcul de la scène
    const lire = () => {
      f = requestAnimationFrame(lire);
      const p = parseFloat(a.style.getPropertyValue("--sc-p")) || 0;
      // Séparateur : 50 % au départ, la balance penche à chaque étape, puis il glisse au bord
      const avance = lisse((p - T.etapes) / (T.pas * 5));
      let sep = reduit ? 0.5 : 0.5 - 0.13 * avance;
      const pli = lisse((p - T.pliage[0]) / (T.pliage[1] - T.pliage[0]));
      sep = reduit ? (pli > 0.5 ? 0 : 0.5) : sep * (1 - pli);
      const enEtape = p > T.etapes + 0.02 && p < T.pliage[0] + 0.02;
      st.style.setProperty("--sep", sep.toFixed(4));
      st.style.setProperty("--recul", (enEtape ? 1 : 0).toString());
      const pas = Math.max(1, Math.min(5, Math.floor((p - T.etapes) / T.pas + 0.15) + 1));
      st.dataset.pas = String(p < T.etapes ? 0 : pas);
      st.dataset.phase = p < T.etapes ? "accueil" : p < T.pliage[0] ? "etapes" : "fin";
    };
    f = requestAnimationFrame(lire);


    return () => { cancelAnimationFrame(f); api.destroy(); };
  }, []);

  return (
    <div ref={racine} className="vitrine-ppm">
      <span data-sc-progress aria-hidden="true" />
      <div className="sc-grain" aria-hidden="true" />
      <main>
        <section ref={heros} data-sc-act="pin" data-sc-span="2.3" aria-label="Accueil">
          <div data-sc-stage className="sc-stage ppm-heros">
            <div ref={plans} className="ppm-plans">
              <img className="ppm-plan" data-plan="ciel" src={planCiel} alt="" />
              <img className="ppm-plan" data-plan="champ" src={planChamp} alt="" />
              <div className="ppm-heros-titre">
                <h1 className="ppm-titre ppm-titre--heros">Du champ au chantier, chaque franc laisse une trace.</h1>
              </div>
              <img className="ppm-plan" data-plan="tracteur" src={planTracteur} alt="Tracteur au travail dans un champ, au coucher du soleil" />
              <canvas ref={grains} className="ppm-plan ppm-poussiere" data-plan="poussiere" aria-hidden="true" />
              <img className="ppm-plan" data-plan="sol" src={planSol} alt="" />
            </div>
            <div className="ppm-heros-coin" aria-hidden="true" />
            <div className="ppm-heros-nuit" aria-hidden="true" />
            <header className="ppm-heros-barre">
              <a href="#/acces" className="ppm-cta ppm-cta--petit" onClick={(e) => entrer(e, "/acces")}>{CTA}</a>
            </header>
            <div className="ppm-heros-suite">
              <p className="ppm-sous">Le pilotage des exploitations agricoles et des chantiers, heure par heure : équipes, intrants, avances, trésorerie, marge.</p>
              <a href="#/acces" className="ppm-cta" onClick={(e) => entrer(e, "/acces")}>{CTA}<ArrowRight size={18} /></a>
            </div>
          </div>
        </section>
        <section ref={acte} data-sc-act="pin" data-sc-span="8.5" aria-label="Sans pilotage, avec Project Performance Manager">
          <div ref={scene} data-sc-stage className="ppm-scene" data-phase="accueil" data-pas="0">
            {/* Fond : la photo d'ouverture recomposée (ciel, champ, tracteur, premier plan), sans mouvement */}
            <div className="ppm-fond" aria-hidden="true"><img src={planCiel} alt="" /><img src={planChamp} alt="" /><img src={planTracteur} alt="" /><img src={planSol} alt="" /></div>
            <div className="ppm-voile-droit" aria-hidden="true" />

            {/* Colonne de gauche : sans pilotage. Découpée par le séparateur. */}
            <div className="ppm-gauche">
              <figure className="ppm-photo" data-sc-cue={`0 ${fen(0)[0] + 0.03} 0`}><img src={pAerienne} alt="Vue aérienne d'une grande palmeraie traversée par une piste" /></figure>
              {ETAPES.map((e, i) => (
                <figure key={e.nom} className="ppm-photo" data-sc-cue={i === 4 ? `${fen(i)[0] - 0.02} ${T.pliage[1]} 0.25 0.1` : `${fen(i)[0] - 0.02} ${fen(i)[1]} 0.25`}><img src={e.photo} alt={e.alt} /></figure>
              ))}
              <div className="ppm-voile-gauche" aria-hidden="true" />
              <div className="ppm-texte-gauche">
                <div data-sc-cue={`0 ${fen(0)[0] + 0.02} 0`}>
                  <h2 className="ppm-titre-sans">Sans pilotage, l'argent part sans bruit.</h2>
                  <p className="ppm-sous">Au champ comme au chantier.</p>
                </div>
                {ETAPES.map((e, i) => <p key={e.nom} className="ppm-phrase-sans" data-sc-cue={`${fen(i)[0]} ${fen(i)[1]}`}>{e.sans}</p>)}
              </div>
            </div>

            {/* Séparateur : les deux noms et l'avancée de l'argument */}
            <div className="ppm-sep" aria-hidden="true">
              <span className="ppm-sep-trait" />
              <span className="ppm-sep-nom ppm-sep-nom--g">Sans pilotage</span>
              <span className="ppm-sep-nom ppm-sep-nom--d">Avec Project Performance Manager</span>
              <ol className="ppm-sep-pas">{ETAPES.map((e, i) => <li key={e.nom} data-i={i + 1}><span>{e.nom}</span></li>)}</ol>
            </div>

            <header className="ppm-marque">
              <a href="#/acces" className="ppm-cta ppm-cta--petit" onClick={(e) => entrer(e, "/acces")}>{CTA}</a>
            </header>
            {/* Colonne de droite : l'application */}
            <div className="ppm-droite">
              <div className="ppm-texte-droit">
                <div className="ppm-bloc" data-sc-cue={`0 ${fen(0)[0] + 0.02} 0`}>
                  <h2 className="ppm-titre-etape" data-sc-kinetic="lines">Avec Project Performance Manager, chaque dépense a un nom.</h2>
                  <p className="ppm-sous">Cinq moments de la journée où tout se joue.</p>
                </div>
                {ETAPES.map((e, i) => (
                  <div key={e.nom} className="ppm-bloc" data-sc-cue={`${fen(i)[0]} ${fen(i)[1]}`}>
                    <h2 className="ppm-titre-etape">{e.titre}</h2>
                    <p className="ppm-sous">{e.texte}</p>
                  </div>
                ))}
              </div>
              {ETAPES.map((e, i) => (
                <figure key={e.nom} className={`ppm-ecran ${"telephone" in e ? "ppm-ecran--double" : ""}`} data-sc-cue={`${fen(i)[0] + 0.01} ${fen(i)[1] - 0.01}`}>
                  <div className="ppm-ecran-cadre" data-sc-reveal="up" data-sc-reveal-at={`${fen(i)[0] + 0.004} ${fen(i)[0] + 0.034}`}>
                    <img src={e.ecran} alt={`Écran réel de l'application : ${e.legende.toLowerCase()}`} loading="lazy" />
                  </div>
                  {"telephone" in e && <div className="ppm-telephone"><img src={e.telephone} alt="Écran réel sur téléphone : intrants à confirmer sur la parcelle" loading="lazy" /></div>}
                  <figcaption>{e.legende} · écran réel, données de démonstration</figcaption>
                </figure>
              ))}
            </div>

            {/* Clôture : la colonne de droite a gagné toute la largeur */}
            <div className="ppm-fin" data-sc-cue={`${T.fin - 0.025} 2 0.05 0`} data-sc-rise="0">
              <h2 className="ppm-titre">Reprenez la main sur votre campagne ou votre chantier.</h2>
              <p className="ppm-sous">Profil Agriculture et profil BTP dans la même application. La démonstration est ouverte à tous.</p>
              <a href="#/acces" className="ppm-cta" onClick={(e) => entrer(e, "/acces")}>{CTA}<ArrowRight size={18} /></a>
              <footer className="ppm-pied">
                <LogoYapithe blanc taille={0.5} />
                <span>{CABINET.nom} · Carrefour Bastos, Yaoundé · {CABINET.site}</span>
                <button type="button" onClick={() => ouvrirLegal("confidentialite")}>Confidentialité</button>
                <button type="button" onClick={() => ouvrirLegal("conditions")}>Conditions</button>
              </footer>
            </div>
          </div>
        </section>
      </main>
      {voile}
    </div>
  );
}
