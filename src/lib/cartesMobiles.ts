// Sur téléphone, chaque tableau de l'application devient une liste de cartes :
// la première colonne sert de titre, les 3 suivantes restent visibles, le reste passe sous « Plus de détails ».
// Les cellules qui portent une action (bouton, lien, case à cocher) restent toujours visibles.
const TELEPHONE = "(max-width: 640px)";
const VISIBLES = 4; // titre + 3 informations

function etiqueter(t: HTMLTableElement) {
  if (t.dataset.cartes === "non") return;
  const entetes = [...t.querySelectorAll(":scope > thead > tr:last-child > th")].map((th) => (th.textContent ?? "").trim());
  t.querySelectorAll<HTMLTableRowElement>(":scope > tbody > tr, :scope > tfoot > tr").forEach((tr) => {
    let secondaires = 0, titre = false, principales = 0;
    [...tr.children].forEach((c, i) => {
      const cell = c as HTMLTableCellElement;
      const label = cell.colSpan > 1 ? "" : entetes[i] ?? "";
      if (cell.dataset.label !== label) cell.dataset.label = label;
      const action = !!cell.querySelector("button, a, input, select, textarea");
      const texte = !!(cell.textContent ?? "").trim();
      const image = !!cell.querySelector("svg, img");
      const vide = !texte && !action && !image;
      // le titre de la carte : la première cellule de texte (pas une photo ni un bouton)
      let etat: string;
      if (vide) etat = "vide";
      else if (!texte && image) etat = "image"; // une vignette (même cliquable) ou une icône seule, en haut de la carte
      else if (action && !(i === 0 && texte && !titre)) etat = "action"; // un nom cliquable en première colonne reste le titre de la carte
      else if (!titre) { etat = "titre"; titre = true; }
      else etat = ++principales < VISIBLES ? "principal" : "secondaire";
      if (cell.dataset.role !== etat) cell.dataset.role = etat;
      if (etat === "secondaire") secondaires++;
    });
    const plus = secondaires ? "1" : "0";
    if (tr.dataset.plus !== plus) tr.dataset.plus = plus;
  });
  if (t.dataset.cartes !== "oui") t.dataset.cartes = "oui";
}

export function demarrerCartesMobiles() {
  if (typeof window === "undefined" || typeof MutationObserver === "undefined") return;
  const tout = () => document.querySelectorAll<HTMLTableElement>("table.data-table").forEach(etiqueter);
  let prevu = 0;
  new MutationObserver(() => { if (!prevu) prevu = requestAnimationFrame(() => { prevu = 0; tout(); }); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
  tout();
  // toucher une carte ouvre ou ferme ses informations secondaires
  document.addEventListener("click", (e) => {
    if (!window.matchMedia(TELEPHONE).matches) return;
    const el = e.target as HTMLElement;
    if (el.closest("button, a, input, select, textarea, label, summary")) return;
    const tr = el.closest("table.data-table > tbody > tr") as HTMLElement | null;
    if (tr?.dataset.plus === "1") tr.dataset.ouvert = tr.dataset.ouvert === "1" ? "0" : "1";
  });
}
