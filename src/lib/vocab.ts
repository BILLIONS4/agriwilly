// Vocabulaire du profil : un espace BTP et un espace Agriculture ne partagent aucun libellé métier
import type { Secteur } from "./types";

export const VOC = {
  BTP: {
    espace: "BTP", appli: "Construction", projets: "Chantiers", projet: "chantier", Projet: "Chantier", unPprojet: "un chantier",
    unites: "Lots", unite: "lot", Unite: "Lot", uneUnite: "un lot", client: "Client (maître d'ouvrage)",
    recettes: "Décomptes et encaissements", recette: "décompte", materiaux: "Matériaux", responsable: "Chef de chantier",
    avancement: "Avancement des travaux", accroche: "Du devis au décompte, chaque chantier sous contrôle.",
  },
  AGRI: {
    espace: "Agriculture", appli: "Agri", projets: "Campagnes", projet: "campagne", Projet: "Campagne", unPprojet: "une campagne",
    unites: "Parcelles", unite: "parcelle", Unite: "Parcelle", uneUnite: "une parcelle", client: "Acheteur principal",
    recettes: "Ventes et encaissements", recette: "vente", materiaux: "Intrants", responsable: "Chef d'exploitation",
    avancement: "Stades culturaux", accroche: "Du semis à la vente, chaque campagne sous contrôle.",
  },
} as const;

export const voc = (s: Secteur) => VOC[s];
