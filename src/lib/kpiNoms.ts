// Noms des pages « Comprendre ce chiffre » (module léger, chargé au démarrage)
export type IdKpi = "marge" | "cout" | "tresorerie" | "creances" | "avancement" | "cout-revient" | "structure" | "ecarts" | "caisse";
export const NOMS_KPI: Record<IdKpi, string> = {
  marge: "Marge à terminaison", cout: "Coût à terminaison", tresorerie: "Trésorerie des projets", creances: "Créances clients",
  avancement: "Avancement et performance des coûts", "cout-revient": "Coût de revient et seuil de rentabilité",
  structure: "Marge nette et frais de structure", ecarts: "Écarts sur les campagnes terminées", caisse: "Caisse et plan de trésorerie",
};
