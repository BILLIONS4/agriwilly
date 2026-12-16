// Bouton « Installer l'application », aide pour iPhone et bandeau de mise à jour
import { useState } from "react";
import { Download, RefreshCw, Share, SquarePlus } from "lucide-react";
import { usePwa } from "@/lib/pwa";
import { Dialog } from "./ui";

export function BoutonInstaller({ className = "btn btn-outline w-full" }: { className?: string }) {
  const p = usePwa();
  const [aide, setAide] = useState(false);
  if (!p.installable && !p.iosInstallable) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => (p.installable ? p.installer() : setAide(true))}><Download />Installer l'application</button>
      <Dialog ouvert={aide} fermer={() => setAide(false)} icone={Download} titre="Installer sur iPhone ou iPad" sousTitre="L'application s'ouvrira en plein écran, comme une application de l'App Store." pied={<button className="btn btn-primary" onClick={() => setAide(false)}>J'ai compris</button>}>
        <ol className="space-y-4 text-sm leading-6">
          <li className="flex gap-3"><span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-muted"><Share size={17} /></span><span>Dans Safari, touchez le bouton <b>Partager</b>, en bas de l'écran (en haut sur iPad).</span></li>
          <li className="flex gap-3"><span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-muted"><SquarePlus size={17} /></span><span>Faites défiler et choisissez <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.</span></li>
        </ol>
      </Dialog>
    </>
  );
}

export function BandeauMiseAJour() {
  const p = usePwa();
  if (!p.miseAJour) return null;
  return (
    <div className="maj-bandeau no-print" role="status">
      <RefreshCw size={18} />
      <span>Une nouvelle version de l'application est prête.</span>
      <button type="button" className="btn btn-primary btn-sm" onClick={p.appliquer}>Mettre à jour</button>
    </div>
  );
}
