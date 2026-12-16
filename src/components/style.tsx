import { useRef, useState } from "react";
import { ImagePlus, Check, Trash2, LayoutDashboard, Wallet } from "lucide-react";
import { NUANCIER, couleurLisible, preparerLogo } from "@/lib/style";
import type { StyleEntreprise } from "@/lib/types";

// Choix du style de l'entreprise : logo + couleur principale, avec aperçu immédiat
export function ChoixStyle({ valeur, changer, nom }: { valeur: StyleEntreprise; changer: (s: StyleEntreprise) => void; nom: string }) {
  const fichier = useRef<HTMLInputElement>(null);
  const [erreur, setErreur] = useState("");
  const couleur = valeur.couleur ?? NUANCIER[0].hex;
  const charger = async (f?: File) => {
    if (!f) return;
    try { changer({ ...valeur, logo: await preparerLogo(f) }); setErreur(""); } catch (e) { setErreur((e as Error).message); }
  };
  const perso = !NUANCIER.some((n) => n.hex.toLowerCase() === couleur.toLowerCase());
  return (
    <div className="style-choix">
      <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
        <div>
          <p className="style-label">Logo de l'entreprise</p>
          <div
            className="style-logo"
            onClick={() => fichier.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); charger(e.dataTransfer.files[0]); }}
            role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fichier.current?.click()}
            aria-label="Choisir le logo"
          >
            {valeur.logo ? <img src={valeur.logo} alt="Logo" /> : <span className="grid place-items-center gap-1 text-center text-xs leading-4 text-muted-foreground"><ImagePlus size={22} />Ajouter<br />le logo</span>}
          </div>
          <input ref={fichier} type="file" accept="image/*" hidden onChange={(e) => charger(e.target.files?.[0])} />
          {valeur.logo && <button type="button" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-destructive" onClick={() => changer({ ...valeur, logo: undefined })}><Trash2 size={13} />Retirer</button>}
        </div>
        <div className="min-w-0">
          <p className="style-label">Couleur principale</p>
          <div className="flex flex-wrap gap-2.5">
            {NUANCIER.map((n) => {
              const on = n.hex.toLowerCase() === couleur.toLowerCase();
              return (
                <button key={n.hex} type="button" title={n.nom} aria-label={n.nom} aria-pressed={on} className={`style-pastille ${on ? "is-on" : ""}`} style={{ background: n.hex }} onClick={() => changer({ ...valeur, couleur: n.hex })}>
                  {on && <Check size={15} />}
                </button>
              );
            })}
            <label className={`style-pastille style-perso ${perso ? "is-on" : ""}`} title="Autre couleur (charte de l'entreprise)" style={perso ? { background: couleur } : undefined}>
              {perso ? <Check size={15} /> : <span>+</span>}
              <input type="color" value={couleur} onChange={(e) => { const c = e.target.value; if (couleurLisible(c)) { changer({ ...valeur, couleur: c }); setErreur(""); } else setErreur("Cette couleur est trop claire : le texte blanc des boutons ne serait pas lisible. Choisissez une teinte plus foncée."); }} />
            </label>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{NUANCIER.find((n) => n.hex.toLowerCase() === couleur.toLowerCase())?.nom ?? `Couleur de votre charte : ${couleur.toUpperCase()}`}</p>
        </div>
      </div>
      {erreur && <p className="mt-3 text-xs font-semibold text-destructive">{erreur}</p>}

      <div className="style-apercu" style={{ ["--c" as string]: couleur }}>
        <p className="style-label mb-3">Aperçu</p>
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex min-w-0 items-center gap-2.5">
            {valeur.logo ? <img src={valeur.logo} alt="" className="h-9 w-9 rounded-md border bg-white object-contain p-0.5" /> : <span className="grid h-9 w-9 place-items-center rounded-md text-sm font-bold text-white" style={{ background: couleur }}>{(nom || "E").trim().charAt(0).toUpperCase()}</span>}
            <span className="text-sm font-semibold leading-snug">{nom || "Votre entreprise"}</span>
          </span>
          <span className="style-nav"><LayoutDashboard size={15} />Vue d'ensemble</span>
          <span className="style-btn"><Wallet size={14} />Saisir</span>
        </div>
      </div>
    </div>
  );
}

// Logo ou initiale de l'entreprise (barre latérale, connexion)
export function LogoEntreprise({ style, nom, taille = 36 }: { style?: StyleEntreprise; nom: string; taille?: number }) {
  if (style?.logo) return <img src={style.logo} alt={`Logo ${nom}`} className="shrink-0 rounded-md border bg-white object-contain p-0.5" style={{ width: taille, height: taille }} />;
  return <span className="grid shrink-0 place-items-center rounded-md bg-primary font-bold text-primary-foreground" style={{ width: taille, height: taille, fontSize: taille * 0.4 }}>{nom.trim().charAt(0).toUpperCase()}</span>;
}
