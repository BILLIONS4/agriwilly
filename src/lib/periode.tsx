import { createContext, useContext, useState, type ReactNode } from "react";
import { aujourdhui } from "./calc";

// Filtre de période du ruban : il s'applique aux registres et aux analyses des faits
export type Periode = "tout" | "30j" | "mois" | "trimestre" | "annee";
export const PERIODES: Record<Periode, string> = { tout: "Depuis le début", "30j": "30 derniers jours", mois: "Ce mois", trimestre: "Ce trimestre", annee: "Cette année" };

export function debutPeriode(p: Periode): string {
  const t = new Date(aujourdhui() + "T12:00:00");
  if (p === "tout") return "0000-01-01";
  if (p === "30j") { t.setDate(t.getDate() - 30); return t.toISOString().slice(0, 10); }
  if (p === "mois") return aujourdhui().slice(0, 8) + "01";
  if (p === "trimestre") { const m = Math.floor(t.getMonth() / 3) * 3 + 1; return `${t.getFullYear()}-${String(m).padStart(2, "0")}-01`; }
  return `${t.getFullYear()}-01-01`;
}

const Ctx = createContext<{ periode: Periode; setPeriode: (p: Periode) => void; dans: (date: string) => boolean }>({ periode: "tout", setPeriode: () => {}, dans: () => true });
export function PeriodeProvider({ children }: { children: ReactNode }) {
  const [periode, setPeriode] = useState<Periode>("tout");
  const d0 = debutPeriode(periode);
  return <Ctx.Provider value={{ periode, setPeriode, dans: (date) => date >= d0 }}>{children}</Ctx.Provider>;
}
export const usePeriode = () => useContext(Ctx);
