// Mouvement dans l'application, dans l'esprit de scroll-craft mais sans toucher au texte géré par React :
// les blocs (panneaux, chiffres clés, tuiles) arrivent quand on les atteint, et une barre d'ambre
// sous l'en-tête suit la lecture de la page. On ne pose que des attributs data-* que React ignore.
import { useEffect, type RefObject } from "react";

const CIBLES = ".panel, .metric-card, .coverage-tile";

export function useMouvement(main: RefObject<HTMLElement | null>, barre: RefObject<HTMLElement | null>) {
  // Arrivée des blocs
  useEffect(() => {
    const el = main.current;
    if (!el || typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const racine = document.documentElement;
    let lot = 0, lotT = 0;
    const io = new IntersectionObserver((entrees) => {
      const now = performance.now();
      if (now - lotT > 120) lot = 0;
      lotT = now;
      for (const e of entrees) {
        if (!e.isIntersecting) continue;
        const t = e.target as HTMLElement;
        t.style.setProperty("--vu-d", `${Math.min(lot, 6) * 70}ms`);
        t.dataset.vu = "1";
        lot++;
        io.unobserve(t);
      }
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0 });
    const suivre = (n: ParentNode) => n.querySelectorAll<HTMLElement>(CIBLES).forEach((c) => { if (!c.dataset.vu && !c.dataset.suivi) { c.dataset.suivi = "1"; io.observe(c); } });
    suivre(el);
    const mo = new MutationObserver((ms) => { for (const m of ms) m.addedNodes.forEach((n) => { if (n.nodeType === 1) { const h = n as HTMLElement; if (h.matches?.(CIBLES)) suivre(h.parentElement ?? el); else suivre(h); } }); });
    mo.observe(el, { childList: true, subtree: true });
    racine.classList.add("mvt-pret");
    return () => { io.disconnect(); mo.disconnect(); racine.classList.remove("mvt-pret"); };
  }, [main]);

  // Barre de progression de la lecture (comme [data-sc-progress])
  useEffect(() => {
    const b = barre.current; if (!b) return;
    let f = 0;
    const maj = () => {
      f = 0;
      const max = document.documentElement.scrollHeight - innerHeight;
      b.style.transform = `scaleX(${max > 8 ? Math.min(1, scrollY / max) : 0})`;
    };
    const demander = () => { if (!f) f = requestAnimationFrame(maj); };
    addEventListener("scroll", demander, { passive: true }); addEventListener("resize", demander);
    const ro = new ResizeObserver(demander); ro.observe(document.body);
    maj();
    return () => { removeEventListener("scroll", demander); removeEventListener("resize", demander); ro.disconnect(); if (f) cancelAnimationFrame(f); };
  }, [barre]);
}
