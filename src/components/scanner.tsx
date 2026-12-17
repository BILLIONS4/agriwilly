// Scanner un article du magasin : code-barres ou QR code avec la caméra (quand le téléphone le permet),
// sinon saisie du code ou du nom. Le code retrouve l'article, son stock, et ouvre une entrée ou une sortie.
import { useEffect, useRef, useState } from "react";
import { ScanLine, PackagePlus, PackageMinus, Link2, Camera, Search } from "lucide-react";
import { Dialog, Field, useToast } from "./ui";
import { useStore } from "@/lib/store";
import { peut } from "@/lib/perm";
import { stockArticle } from "@/lib/achats";
import { aller } from "@/lib/router";
import type { Article } from "@/lib/types";

type Detecteur = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Ouvre le magasin avec l'entrée ou la sortie de cet article déjà préparée */
export const ouvrirMouvement = (articleId: string, sens: "entree" | "sortie") => {
  sessionStorage.setItem("ppm-magasin", JSON.stringify({ articleId, sens }));
  aller("/app/magasin");
};

export function Scanner({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const { d, moi, lectureSeule, modifierAgri } = useStore();
  const toast = useToast();
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<"attente" | "active" | "indisponible">("attente");
  const [code, setCode] = useState("");
  const [lu, setLu] = useState<string | null>(null);
  const [associer, setAssocier] = useState("");

  // caméra + détection native du navigateur (Chrome Android et la plupart des téléphones récents)
  useEffect(() => {
    if (!ouvert) return;
    setLu(null); setCode(""); setAssocier("");
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detecteur }).BarcodeDetector;
    if (!BD || !navigator.mediaDevices?.getUserMedia) { setCamera("indisponible"); return; }
    let flux: MediaStream | null = null, minuterie = 0, fini = false;
    (async () => {
      try {
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (fini) { flux.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current!; v.srcObject = flux; await v.play();
        setCamera("active");
        const det = new BD({ formats: ["qr_code", "ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf"] });
        minuterie = window.setInterval(async () => {
          if (fini || v.readyState < 2) return;
          try {
            const r = await det.detect(v);
            if (r[0]?.rawValue) { fini = true; clearInterval(minuterie); flux?.getTracks().forEach((t) => t.stop()); navigator.vibrate?.(60); setLu(r[0].rawValue.trim()); }
          } catch { /* image illisible : on réessaie */ }
        }, 350);
      } catch { setCamera("indisponible"); }
    })();
    return () => { fini = true; clearInterval(minuterie); flux?.getTracks().forEach((t) => t.stop()); setCamera("attente"); };
  }, [ouvert]);

  if (!d || !moi) return null;
  const articles: Article[] = d.agri?.articles ?? [];
  const cherche = lu ?? "";
  const trouve = cherche ? articles.find((x) => x.code && norm(x.code) === norm(cherche)) ?? articles.find((x) => norm(x.nom) === norm(cherche)) ?? null : null;
  const proches = cherche && !trouve ? articles.filter((x) => norm(x.nom).includes(norm(cherche))).slice(0, 5) : [];
  const bouger = !lectureSeule && peut.mouvementStock(moi.role);
  const stock = trouve ? stockArticle(d, trouve.id) ?? 0 : 0;
  const lier = () => {
    const art = articles.find((x) => x.id === associer);
    if (!art || !lu) return;
    modifierAgri("Code-barres associé", art.nom, lu, (x, a) => ({ ...x, agri: { ...a, articles: a.articles.map((y) => (y.id === art.id ? { ...y, code: lu } : y)) } }));
    toast(`Code associé à « ${art.nom} ».`);
  };

  return (
    <Dialog ouvert={ouvert} fermer={fermer} icone={ScanLine} titre="Scanner un article" sousTitre="Code-barres ou QR code de l'article, ou son nom">
      {!lu ? (
        <div className="space-y-4">
          {camera !== "indisponible" ? (
            <div className="scan-cadre"><video ref={video} playsInline muted className="h-full w-full object-cover" /><span className="scan-viseur" aria-hidden="true" />{camera === "attente" && <span className="scan-attente"><Camera size={22} />Ouverture de la caméra…</span>}</div>
          ) : (
            <p className="rounded-md bg-muted px-3 py-2.5 text-sm leading-6 text-muted-foreground">La caméra ne peut pas lire les codes sur cet appareil. Saisissez le code inscrit sous le code-barres, ou le nom de l'article.</p>
          )}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) setLu(code.trim()); }}>
            <input className="input text-base" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code ou nom de l'article" aria-label="Code ou nom de l'article" inputMode="text" />
            <button className="btn btn-primary" type="submit" disabled={!code.trim()}><Search />Chercher</button>
          </form>
        </div>
      ) : trouve ? (
        <div className="space-y-4">
          <div className="rounded-xl border p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Article {trouve.code ? `· ${trouve.code}` : ""}</p>
            <p className="mt-1 text-lg font-bold leading-snug">{trouve.nom}</p>
            <p className={`mt-2 text-2xl font-bold tabular ${stock <= 0 ? "text-destructive" : stock <= trouve.seuilAlerte ? "text-[#a8741a]" : "text-success"}`}>{stock.toLocaleString("fr-FR")} {trouve.unite}</p>
            <p className="text-sm text-muted-foreground">en stock · seuil d'alerte {trouve.seuilAlerte.toLocaleString("fr-FR")} {trouve.unite}</p>
          </div>
          {bouger ? (
            <div className="grid grid-cols-2 gap-3">
              <button className="btn btn-primary btn-lg" onClick={() => { fermer(); ouvrirMouvement(trouve.id, "entree"); }}><PackagePlus />Entrée</button>
              <button className="btn btn-outline btn-lg" onClick={() => { fermer(); ouvrirMouvement(trouve.id, "sortie"); }}><PackageMinus />Sortie</button>
            </div>
          ) : <p className="text-sm text-muted-foreground">Les entrées et sorties sont enregistrées par le magasinier ou le chef d'exploitation.</p>}
          <button className="btn btn-ghost btn-sm" onClick={() => { setLu(null); setCode(""); }}><ScanLine />Scanner un autre article</button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm leading-6">Aucun article ne porte le code <b className="break-all">{lu}</b>.</p>
          {proches.length > 0 && <div className="grid gap-2">{proches.map((x) => <button key={x.id} className="coverage-tile flex items-center justify-between gap-3 p-3 text-left" onClick={() => setLu(x.nom)}><span className="font-semibold">{x.nom}</span><span className="text-sm text-muted-foreground">{(stockArticle(d, x.id) ?? 0).toLocaleString("fr-FR")} {x.unite}</span></button>)}</div>}
          {bouger && articles.length > 0 && (
            <div className="rounded-xl border p-4">
              <p className="flex items-center gap-2 font-semibold"><Link2 size={16} />Associer ce code à un article</p>
              <p className="mt-1 text-sm text-muted-foreground">La prochaine fois, le scan le retrouvera directement.</p>
              <div className="mt-3 flex flex-wrap gap-2"><Field label="Article"><select className="input" value={associer} onChange={(e) => setAssocier(e.target.value)}><option value="">Choisir</option>{articles.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Field></div>
              <button className="btn btn-primary mt-3" disabled={!associer} onClick={() => { lier(); setLu(articles.find((x) => x.id === associer)?.code ?? lu); }}><Link2 />Associer</button>
            </div>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => { setLu(null); setCode(""); }}><ScanLine />Réessayer</button>
        </div>
      )}
    </Dialog>
  );
}
