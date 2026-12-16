// Couleur du design choisie par l'utilisateur : blanc (par défaut, comme avant) ou vert
import { useEffect, useState } from "react";
export type Theme = "blanc" | "vert";
const CLE = "ppm-theme";
export const lireTheme = (): Theme => { try { const t = localStorage.getItem(CLE); return t === "vert" || t === "sombre" ? "vert" : "blanc"; } catch { return "blanc"; } };
export function appliquerTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "vert" ? "#07130e" : "#12301f");
}
export function useTheme() {
  const [t, setT] = useState<Theme>(lireTheme);
  useEffect(() => { appliquerTheme(t); try { localStorage.setItem(CLE, t); } catch { /* rien */ } }, [t]);
  return { theme: t, basculer: () => setT((x) => (x === "vert" ? "blanc" : "vert")), vert: t === "vert" };
}
