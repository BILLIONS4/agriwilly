import { useEffect } from "react";
import type { StyleEntreprise } from "./types";

// Couleurs proposées à la création du profil (toutes assez foncées pour un texte blanc lisible)
export const NUANCIER: { nom: string; hex: string }[] = [
  { nom: "Bleu Performance (par défaut)", hex: "#1F6FA8" },
  { nom: "Bleu nuit", hex: "#1E3A6E" },
  { nom: "Vert forêt", hex: "#1F6B45" },
  { nom: "Vert olive", hex: "#4D6B1F" },
  { nom: "Terre cuite", hex: "#A84B26" },
  { nom: "Bordeaux", hex: "#7A1F2E" },
  { nom: "Anthracite", hex: "#334155" },
  { nom: "Violet prune", hex: "#5B2A6E" },
];

// Luminance relative (WCAG) pour refuser les couleurs trop claires
export function luminance(hex: string) {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const couleurLisible = (hex: string) => /^#[0-9a-f]{6}$/i.test(hex) && (1.05 / (luminance(hex) + 0.05)) >= 4.5;

// Logo : redimensionné en PNG pour garder la transparence
export function preparerLogo(fichier: File, cote = 320): Promise<string> {
  return new Promise((ok, ko) => {
    if (!fichier.type.startsWith("image/")) return ko(new Error("Choisissez une image (PNG, JPG ou SVG)."));
    const lecteur = new FileReader();
    lecteur.onerror = () => ko(lecteur.error);
    lecteur.onload = () => {
      const img = new Image();
      img.onerror = () => ko(new Error("Image illisible."));
      img.onload = () => {
        const k = Math.min(1, cote / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL("image/png"));
      };
      img.src = lecteur.result as string;
    };
    lecteur.readAsDataURL(fichier);
  });
}

// Applique la couleur de l'entreprise à l'interface (boutons, menu actif, liens, graphiques)
export function useStyleEntreprise(style?: StyleEntreprise) {
  const couleur = style?.couleur;
  useEffect(() => {
    const r = document.documentElement.style;
    if (!couleur || !couleurLisible(couleur)) return;
    // La couleur de l'entreprise passe par une variable : le thème (clair ou sombre) en déduit les teintes lisibles
    r.setProperty("--couleur-entreprise", couleur);
    return () => { r.removeProperty("--couleur-entreprise"); };
  }, [couleur]);
}
