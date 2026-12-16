// Liste déroulante « Qui se connecte ? » : initiales, nom et fonction de chaque utilisateur, au clavier comme à la souris
import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface Personne { id: string; nom: string; detail: string }
const initiales = (nom: string) => nom.split(" ").filter(Boolean).map((m) => m[0]).slice(0, 2).join("").toUpperCase();

export function ChoixPersonne({ personnes, valeur, changer, libelle }: { personnes: Personne[]; valeur: string | null; changer: (id: string) => void; libelle: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(0);
  const boite = useRef<HTMLDivElement>(null);
  const liste = useRef<HTMLUListElement>(null);
  const id = useId();
  const choisi = personnes.find((p) => p.id === valeur);
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => { if (!boite.current?.contains(e.target as Node)) setOuvert(false); };
    document.addEventListener("mousedown", dehors);
    return () => document.removeEventListener("mousedown", dehors);
  }, [ouvert]);
  useEffect(() => { if (ouvert) liste.current?.querySelector<HTMLElement>(`[data-i="${actif}"]`)?.scrollIntoView({ block: "nearest" }); }, [ouvert, actif]);
  const ouvrir = () => { setActif(Math.max(0, personnes.findIndex((p) => p.id === valeur))); setOuvert(true); };
  const prendre = (k: number) => { const p = personnes[k]; if (p) changer(p.id); setOuvert(false); };
  const clavier = (e: React.KeyboardEvent) => {
    if (!ouvert && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); ouvrir(); return; }
    if (!ouvert) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActif((k) => Math.min(personnes.length - 1, k + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActif((k) => Math.max(0, k - 1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); prendre(actif); }
    else if (e.key === "Escape" || e.key === "Tab") setOuvert(false);
  };
  return (
    <div ref={boite} className="choix-personne">
      <button type="button" className={`input choix-personne-bouton ${ouvert ? "is-ouvert" : ""}`} aria-haspopup="listbox" aria-expanded={ouvert} aria-controls={id} aria-label={libelle}
        aria-activedescendant={ouvert ? `${id}-${actif}` : undefined} onClick={() => (ouvert ? setOuvert(false) : ouvrir())} onKeyDown={clavier}>
        {choisi ? (
          <><span className="avatar-initials">{initiales(choisi.nom)}</span><span className="min-w-0 flex-1 text-left"><span className="block font-semibold leading-snug">{choisi.nom}</span><span className="block text-xs font-medium leading-snug text-muted-foreground">{choisi.detail}</span></span></>
        ) : <span className="flex-1 text-left font-medium text-muted-foreground">Choisissez votre nom</span>}
        <ChevronDown size={18} className="shrink-0 text-muted-foreground transition-transform" style={{ transform: ouvert ? "rotate(180deg)" : undefined }} />
      </button>
      {ouvert && (
        <ul ref={liste} id={id} role="listbox" aria-label={libelle} className="choix-personne-liste">
          {personnes.map((p, k) => (
            <li key={p.id} id={`${id}-${k}`} data-i={k} role="option" aria-selected={p.id === valeur} className={`choix-personne-option ${k === actif ? "is-actif" : ""}`}
              onMouseEnter={() => setActif(k)} onMouseDown={(e) => e.preventDefault()} onClick={() => prendre(k)}>
              <span className="avatar-initials">{initiales(p.nom)}</span>
              <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug">{p.nom}</span><span className="block text-xs leading-snug text-muted-foreground">{p.detail}</span></span>
              {p.id === valeur && <Check size={16} className="shrink-0 text-primary" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
