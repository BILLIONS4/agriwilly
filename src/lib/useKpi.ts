import { useStore } from "./store";
import { lienKpi, permisKpi, type IdKpi } from "./comprendre";

/** Lien vers la page « Comprendre ce chiffre », seulement si le rôle y a accès */
export function useKpi() {
  const { d, moi } = useStore();
  return (id: IdKpi, projetId?: string) => (d && moi && permisKpi(id, moi.role, d.entreprise.secteur) ? lienKpi(id, projetId) : undefined);
}
