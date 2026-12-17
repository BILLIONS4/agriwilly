// Avatar d'un utilisateur : sa photo réelle si elle a été ajoutée, sinon ses initiales.
// ChoixPhotoProfil : prendre la photo avec l'appareil photo du téléphone ou choisir une image, recadrée et compressée.
import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { photoProfil } from "@/lib/photo";

export const initiales = (nom: string) => nom.replace(/^(Dr|M\.|Mme|Mlle)\s+/i, "").split(/[\s-]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase();

/** className : la classe de taille et de couleur de l'endroit (avatar-initials, hist-avatar, chr-avatar…) */
export function Avatar({ nom, photo, className = "avatar-initials", titre }: { nom: string; photo?: string; className?: string; titre?: string }) {
  if (photo) return <span className={`${className} avatar-a-photo`} title={titre}><img src={photo} alt={`Photo de ${nom}`} loading="lazy" decoding="async" /></span>;
  return <span className={className} title={titre} aria-hidden={titre ? undefined : true}>{initiales(nom)}</span>;
}

export function ChoixPhotoProfil({ nom, photo, changer }: { nom: string; photo?: string; changer: (p: string | undefined) => void }) {
  const camera = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const [enCours, setEnCours] = useState(false);
  const lire = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr(""); setEnCours(true);
    try { changer(await photoProfil(f)); }
    catch { setErr("Cette image ne peut pas être lue. Essayez une photo JPEG ou PNG."); }
    finally { setEnCours(false); }
  };
  return (
    <div className="photo-profil">
      <Avatar nom={nom || "?"} photo={photo} className="photo-profil-apercu" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Photo de profil</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">Une vraie photo du visage : on reconnaît tout de suite qui a saisi et qui a validé.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => camera.current?.click()} disabled={enCours}><Camera />Prendre une photo</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => galerie.current?.click()} disabled={enCours}><ImagePlus />Choisir une image</button>
          {photo && <button type="button" className="btn btn-ghost btn-sm text-destructive" onClick={() => changer(undefined)} disabled={enCours}><Trash2 />Retirer</button>}
        </div>
        {enCours && <p className="mt-2 text-xs text-muted-foreground">Préparation de la photo…</p>}
        {err && <p className="mt-2 text-xs font-semibold text-destructive">{err}</p>}
        <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" onChange={lire} aria-label="Prendre une photo de profil" />
        <input ref={galerie} type="file" accept="image/*" className="hidden" onChange={lire} aria-label="Choisir une photo de profil" />
      </div>
    </div>
  );
}
