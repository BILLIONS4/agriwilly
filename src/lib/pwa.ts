// Application installable (PWA) : invite d'installation, service worker et mises à jour visibles
import { useEffect, useState } from "react";

interface InviteInstallation extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
let invite: InviteInstallation | null = null;
let enAttente: ServiceWorker | null = null;
let demandee = false; // l'utilisateur a accepté la mise à jour
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());

export const estInstallee = () => matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const estIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const safariIos = () => estIos() && /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);

/** À appeler une fois au démarrage, avant l'affichage : l'invite d'installation peut arriver très tôt */
export function demarrerPwa() {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); invite = e as InviteInstallation; prevenir(); });
  addEventListener("appinstalled", () => { invite = null; prevenir(); });
  const local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (!("serviceWorker" in navigator) || (location.protocol !== "https:" && !local) || import.meta.env.MODE === "unfichier") return;
  const avaitUneVersion = !!navigator.serviceWorker.controller;
  let recharge = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if ((avaitUneVersion || demandee) && !recharge) { recharge = true; location.reload(); } });
  addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const suivre = (w: ServiceWorker | null) => {
        if (!w) return;
        const voir = () => { if (w.state === "installed" && navigator.serviceWorker.controller) { enAttente = w; prevenir(); } };
        voir(); w.addEventListener("statechange", voir);
      };
      suivre(reg.waiting);
      reg.addEventListener("updatefound", () => suivre(reg.installing));
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    } catch { /* l'application marche aussi sans service worker */ }
  });
}

export function usePwa() {
  const [, maj] = useState(0);
  useEffect(() => { const f = () => maj((x) => x + 1); abonnes.add(f); return () => { abonnes.delete(f); }; }, []);
  return {
    installable: !!invite && !estInstallee(),
    iosInstallable: safariIos() && !estInstallee(),
    miseAJour: !!enAttente,
    installer: async () => { if (!invite) return; await invite.prompt(); await invite.userChoice.catch(() => null); invite = null; prevenir(); },
    appliquer: () => { demandee = true; enAttente?.postMessage({ type: "ACTIVER" }); },
  };
}
