// Icône de l'assistant : grue en origami. En 3D (three.js) quand c'est possible, sinon dessin à facettes.
import { useEffect, useRef, useState } from "react";
import type { Grue } from "@/lib/grue3d";

/** Version fixe : même grue, facettes en nuances de la couleur courante */
export function GrueSvg({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden="true">
      <g fill="currentColor" stroke="currentColor" strokeWidth="0.6" strokeLinejoin="round">
        <path d="M4 12 L16 29 L19 27 Z" fillOpacity=".78" />
        <path d="M44 9 L31 28 L28 27 Z" fillOpacity=".9" />
        <path d="M44 9 L47 15 L42.6 12 Z" fillOpacity=".7" />
        <path d="M17 27 L24 4 L25 22 Z" fillOpacity=".95" />
        <path d="M25 22 L24 4 L31 27 Z" fillOpacity=".72" />
        <path d="M16 28 L32 28 L24 39 Z" fillOpacity=".85" />
        <path d="M16 28 L24 24 L32 28 Z" fillOpacity=".6" />
      </g>
    </svg>
  );
}

/** Grue en 3D qui tourne et bat des ailes ; retombe sur la version fixe si la 3D n'est pas disponible */
export function GrueAssistant({ taille = 40, traits = false, vitesse = 1, className = "", vol = false, recul }: { taille?: number | string; traits?: boolean; vitesse?: number; className?: string; vol?: boolean; recul?: number }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const grue = useRef<Grue | null>(null);
  const [etat, setEtat] = useState<"charge" | "ok" | "non">("charge");
  useEffect(() => {
    let vivant = true;
    import("@/lib/grue3d").then(({ monterGrue }) => {
      if (!vivant || !toile.current) return;
      const g = monterGrue(toile.current, { traits, vol, chaud: vol, recul });
      grue.current = g; setEtat(g ? "ok" : "non");
    }).catch(() => { if (vivant) setEtat("non"); });
    return () => { vivant = false; grue.current?.detruire(); grue.current = null; };
  }, [traits, vol, recul]);
  useEffect(() => { grue.current?.vitesse(vitesse); }, [vitesse, etat]);
  return (
    <span className={`grue ${className}`} style={{ width: taille, height: taille }} aria-hidden="true">
      {etat !== "ok" && <GrueSvg size={typeof taille === "number" ? taille : 48} className="grue-fixe" />}
      {etat !== "non" && <canvas ref={toile} className="grue-toile" style={{ opacity: etat === "ok" ? 1 : 0 }} />}
    </span>
  );
}
