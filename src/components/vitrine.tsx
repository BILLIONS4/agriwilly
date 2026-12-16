// Vitrine de la page de connexion : la photo de moisson, les plans de la machine, puis la moissonneuse en 3D qui tourne.
// Enchaînement animé avec GSAP ; la scène 3D (three.js) ne calcule que lorsqu'elle est à l'écran.
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { Hand, Sprout, HardHat } from "lucide-react";
import photoMoisson from "@/assets/connexion/moisson.jpg";
import plansMoisson from "@/assets/connexion/plans.jpg";
import type { Secteur } from "@/lib/types";
import type { Scene3D } from "@/lib/moissonneuse3d";

type Id = "photo" | "plans" | "3d";
const SCENES: { id: Id; duree: number; legende: string }[] = [
  { id: "photo", duree: 6.5, legende: "La moisson" },
  { id: "plans", duree: 7.5, legende: "Les plans de la machine" },
  { id: "3d", duree: 13, legende: "La machine en 3D" },
];

export function VitrineConnexion({ secteur }: { secteur: Secteur }) {
  const racine = useRef<HTMLElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const scene3d = useRef<Scene3D | null>(null);
  const [sans3d, setSans3d] = useState(false);
  const [pret, setPret] = useState(false);
  const [i, setI] = useState(0);
  const [visible, setVisible] = useState(true);
  const reduit = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scenes = sans3d ? SCENES.filter((s) => s.id !== "3d") : SCENES;
  const cur = scenes[i % scenes.length];

  // Scène 3D montée une seule fois, quand le navigateur est libre (pas pendant la saisie du code) ;
  // repli sur les deux images si le navigateur n'a pas WebGL
  useEffect(() => {
    let fini = false;
    const marges = () => {
      const el = racine.current; const H = el?.clientHeight || 1;
      const past = el?.querySelector<HTMLElement>(".vitrine-pastille"), ast = el?.querySelector<HTMLElement>(".vitrine-astuce"), txt = el?.querySelector<HTMLElement>(".vitrine-texte");
      const hautPx = Math.max(past ? past.offsetTop + past.offsetHeight : 0, ast && getComputedStyle(ast).display !== "none" ? ast.offsetTop + ast.offsetHeight : 0) + 10;
      const basPx = txt ? H - txt.offsetTop + 6 : H * 0.3;
      return { haut: hautPx / H, bas: basPx / H };
    };
    const monter = () => import("@/lib/moissonneuse3d").then(({ monterMoissonneuse }) => {
      if (fini || !toile.current) return;
      try { scene3d.current = monterMoissonneuse(toile.current, { marges, gsap }); setPret(true); }
      catch { setSans3d(true); }
    }).catch(() => setSans3d(true));
    const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const t = ric ? ric(() => { monter(); }, { timeout: 2500 }) : window.setTimeout(monter, 1200);
    return () => {
      fini = true;
      if (!ric) clearTimeout(t); else (window as Window & { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback?.(t);
      scene3d.current?.detruire(); scene3d.current = null;
    };
  }, []);

  // Pause quand la vitrine sort de l'écran ou que l'onglet est caché
  useEffect(() => {
    const el = racine.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting && !document.hidden), { threshold: 0.15 });
    io.observe(el);
    const vis = () => setVisible(!document.hidden && el.getBoundingClientRect().bottom > 0);
    document.addEventListener("visibilitychange", vis);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", vis); };
  }, []);

  // Passage automatique à la scène suivante
  useEffect(() => {
    if (!visible || reduit) return;
    const t = setTimeout(() => setI((x) => (x + 1) % scenes.length), cur.duree * 1000);
    return () => clearTimeout(t);
  }, [i, visible, reduit, cur.duree, scenes.length]);

  // Transitions et mouvements de caméra
  useEffect(() => {
    const el = racine.current; if (!el) return;
    const ctx = gsap.context(() => {
      el.querySelectorAll<HTMLElement>(".vitrine-scene").forEach((s) => {
        const actif = s.dataset.scene === cur.id;
        gsap.to(s, { autoAlpha: actif ? 1 : 0, duration: 1.1, ease: "power2.inOut", overwrite: "auto" });
      });
      if (reduit) return;
      if (cur.id === "photo") gsap.fromTo(".vitrine-photo", { scale: 1.16, xPercent: 3, yPercent: 1 }, { scale: 1.02, xPercent: -2, yPercent: 0, duration: cur.duree + 1.2, ease: "sine.inOut" });
      if (cur.id === "plans") {
        const img = el.querySelector<HTMLImageElement>(".vitrine-plans");
        const deb = img ? Math.max(0, img.offsetWidth - el.clientWidth) : 0;
        gsap.fromTo(".vitrine-plans", { x: 0, scale: 1.08 }, { x: -deb, scale: 1, duration: cur.duree + 1.2, ease: "sine.inOut" });
      }
    }, el);
    return () => ctx.kill();
  }, [cur.id, cur.duree, reduit]);

  // La 3D ne tourne que lorsqu'elle est affichée
  useEffect(() => {
    const s = scene3d.current; if (!s) return;
    const actif = cur.id === "3d" && visible;
    s.activer(actif);
    if (actif) s.intro();
  }, [cur.id, visible, pret]);

  const agri = secteur === "AGRI";
  return (
    <aside ref={racine} className="vitrine" aria-label="Présentation animée : la moissonneuse en photo, en plans et en 3D">
      <div className="vitrine-scene" data-scene="photo"><img className="vitrine-photo" src={photoMoisson} alt="Moissonneuse-batteuse au travail dans un champ de blé" /></div>
      <div className="vitrine-scene vitrine-scene-plans" data-scene="plans"><img className="vitrine-plans" src={plansMoisson} alt="Plans de la moissonneuse-batteuse : vues de face, de dos, de côté et de dessus" /></div>
      <div className="vitrine-scene vitrine-scene-3d" data-scene="3d">
        <canvas ref={toile} className="vitrine-3d" aria-label="Moissonneuse-batteuse en 3D : faites-la tourner en la faisant glisser" />
        <span className="vitrine-astuce"><Hand size={14} />Faites-la tourner du doigt</span>
      </div>
      <div className="vitrine-voile" />
      <span className="vitrine-pastille">{agri ? <Sprout size={14} /> : <HardHat size={14} />}<b>{agri ? "Agriculture" : "BTP"}</b>· Project Performance Manager</span>
      <div className="vitrine-texte">
        <p className="vitrine-sur">LE CHAMP. LE CHANTIER. LA MARGE.</p>
        <p className="vitrine-titre">{agri
          ? "Chaque heure pointée, chaque sac d'engrais, chaque kilo récolté : la marge de la campagne, suivie au franc près."
          : "Chaque heure pointée, chaque sac de ciment, chaque mètre réalisé : la marge du chantier, suivie au franc près."}</p>
        <div className="vitrine-nav" role="tablist" aria-label="Vues de la présentation">
          {scenes.map((s, k) => (
            <button key={s.id} type="button" role="tab" aria-selected={k === i % scenes.length} className={`vitrine-onglet ${k === i % scenes.length ? "is-actif" : ""}`} onClick={() => setI(k)}>
              <span className="vitrine-barre"><span key={`${i}-${visible}`} style={{ animationDuration: `${s.duree}s`, animationPlayState: visible && !reduit ? "running" : "paused" }} /></span>
              <span className="vitrine-legende-texte">{s.legende}</span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
