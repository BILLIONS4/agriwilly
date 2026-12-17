import { createContext, isValidElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X, CircleCheck, Phone } from "lucide-react";
import { numeroAppel, numeroLisible, dansUnCadre, appareilQuiAppelle, noterAppel } from "@/lib/appel";
import { useCoucheRetour, coucheDuDessus } from "@/lib/router";
import { createPortal } from "react-dom";
import type { Couleur } from "@/lib/calc";
import { telecharger } from "@/lib/telecharger";

// Logo Yapithe & Partners selon la charte : « yapithe » manuscrit bleu, « & PARTNERS » vert, « PERFORMANCE SOLUTIONS » bleu
// (utilisé uniquement dans le pied de page, avec les informations du cabinet)
export function LogoYapithe({ blanc = false, taille = 1 }: { blanc?: boolean; taille?: number }) {
  const bleu = blanc ? "#ffffff" : "#0e4778", vert = blanc ? "#9fe0b0" : "#40ad5b";
  return (
    <span className={`logo-yapithe ${blanc ? "logo-blanc" : ""}`} style={{ fontSize: `${taille}rem` }} role="img" aria-label="Yapithe & Partners, Performance Solutions">
      <span className="ly-l1" aria-hidden="true"><span className="ly-y" style={{ color: bleu }}>yapithe</span><span className="ly-p" style={{ color: vert }}>&amp; PARTNERS</span></span>
      <span className="ly-ps" style={{ color: bleu }} aria-hidden="true">PERFORMANCE SOLUTIONS</span>
    </span>
  );
}

export function Brand({ clair = false }: { large?: boolean; clair?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div>
        <span className={`block font-display text-[15px] font-semibold leading-tight ${clair ? "text-[var(--intro-paper)]" : ""}`}>Project<span className="text-primary">.</span></span>
        <p className={`text-[10px] font-medium uppercase leading-tight ${clair ? "text-[var(--intro-paper)] opacity-80" : "text-muted-foreground"}`}>Performance Manager</p>
      </div>
    </div>
  );
}

export function Pastille({ c }: { c: Couleur }) {
  return <span className={`pastille pastille-${c}`} aria-label={c === "vert" ? "Sous contrôle" : c === "orange" ? "À surveiller" : "En danger"} />;
}

export function Field({ label, children, aide }: { label: string; children: ReactNode; aide?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {aide && <small className="font-medium text-muted-foreground">{aide}</small>}
    </label>
  );
}

export function Panel({ titre, action, children, className = "" }: { titre?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {titre && <div className="panel-head"><h2>{titre}</h2>{action}</div>}
      {children}
    </section>
  );
}

/** Détail d'un indicateur : les lignes qui composent le chiffre (qui, quoi, combien) */
export interface DetailKpi { texte?: string; colonnes: string[]; lignes: ReactNode[][]; vide?: string; total?: ReactNode }

/** Numéro de téléphone cliquable : appel (application Téléphone, numéro déjà composé) et WhatsApp */
export function Tel({ n, nom }: { n?: string | null; nom?: string }) {
  const num = numeroAppel(n);
  if (!n || !num) return <span className="text-muted-foreground">{n || "—"}</span>;
  return <span className="tel-lien"><BoutonAppel tel={n} nom={nom ?? n} className="tel-appel">{n}</BoutonAppel><a href={`https://wa.me/${num.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="tel-wa">WhatsApp</a></span>;
}

/** Bouton « Appeler » : sur téléphone, ouvre l'application Téléphone avec le numéro composé (il ne reste qu'à valider).
 *  Sur ordinateur : le numéro, un bouton pour appeler par l'ordinateur (FaceTime, Lien avec Windows) et un code à scanner
 *  avec le téléphone, qui propose directement l'appel. Pour un prospect, le compte rendu est proposé au retour. */
export function BoutonAppel({ tel, nom, prospectId, className = "btn btn-outline", children, taille = 18 }: { tel?: string | null; nom: string; prospectId?: string; className?: string; children?: ReactNode; taille?: number }) {
  const [ordi, setOrdi] = useState(false);
  const num = numeroAppel(tel);
  if (!num) return <button type="button" className={className} disabled title="Aucun numéro de téléphone enregistré">{children ?? <><Phone size={taille} />Appeler</>}</button>;
  const clic = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (prospectId) noterAppel({ prospectId, nom, numero: num });
    if (!appareilQuiAppelle()) { e.preventDefault(); setOrdi(true); } // un ordinateur ne compose pas seul : on propose les moyens d'appeler
  };
  return (
    <>
      <a className={className} href={`tel:${num}`} target={dansUnCadre() ? "_blank" : undefined} rel="noopener" onClick={clic} aria-label={`Appeler ${nom} au ${numeroLisible(num)}`} title={`Appeler ${numeroLisible(num)}`}>{children ?? <><Phone size={taille} />Appeler</>}</a>
      {ordi && <AppelDepuisOrdinateur nom={nom} num={num} fermer={() => { setOrdi(false); if (prospectId) dispatchEvent(new Event("ppm-appel-fin")); }} />}
    </>
  );
}

function AppelDepuisOrdinateur({ nom, num, fermer }: { nom: string; num: string; fermer: () => void }) {
  const [qr, setQr] = useState("");
  const [copie, setCopie] = useState(false);
  useEffect(() => {
    let vivant = true;
    import("qrcode").then((Q) => Q.toString(`tel:${num}`, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#14382a", light: "#ffffff" } })).then((t) => { if (vivant) setQr(t); }).catch(() => {});
    return () => { vivant = false; };
  }, [num]);
  const copier = async () => { try { await navigator.clipboard.writeText(num); setCopie(true); } catch { setCopie(false); } };
  return (
    <Dialog ouvert fermer={fermer} icone={Phone} titre={`Appeler ${nom}`} sousTitre="Cet ordinateur ne compose pas seul : scannez le code avec votre téléphone, il propose l'appel, vous n'avez plus qu'à valider."
      pied={<><button className="btn btn-outline" onClick={copier}>{copie ? "Numéro copié" : "Copier le numéro"}</button><a className="btn btn-ghost" href={`tel:${num}`} target={dansUnCadre() ? "_blank" : undefined} rel="noopener">Appeler depuis l'ordinateur</a><button className="btn btn-primary" onClick={fermer}>Terminé</button></>}>
      <div className="appel-ordi">
        <div className="appel-ordi-qr" aria-label={`Code à scanner pour appeler le ${numeroLisible(num)}`} role="img">{qr ? <span dangerouslySetInnerHTML={{ __html: qr }} /> : <span className="text-xs text-muted-foreground">Préparation du code…</span>}</div>
        <div className="min-w-0">
          <p className="appel-ordi-num tabular">{numeroLisible(num)}</p>
          <ol className="appel-ordi-etapes">
            <li>Ouvrez l'appareil photo de votre téléphone.</li>
            <li>Visez le code : le téléphone propose « Appeler ».</li>
            <li>Touchez pour valider l'appel.</li>
          </ol>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">Avec FaceTime (Mac) ou Lien avec Windows, « Appeler depuis l'ordinateur » passe l'appel par votre téléphone relié.</p>
        </div>
      </div>
    </Dialog>
  );
}
/** Texte d'un contenu React (recherche et export) */
export const texteDe = (n: ReactNode): string => n == null || typeof n === "boolean" ? "" : typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(texteDe).join(" ").replace(/\s+/g, " ").trim() : isValidElement(n) ? texteDe((n.props as { children?: ReactNode }).children) : "";

/** Indicateur : un clic ouvre le détail du chiffre ; avec href seul, la page « Comprendre ce chiffre » */
export function Metric({ label, valeur, sous, icone: Icone, ton = "primary", ligne = "", href, detail }: { label: string; valeur: ReactNode; sous?: ReactNode; icone: React.ComponentType<{ size?: number }>; ton?: "primary" | "success" | "accent" | "chart-4"; ligne?: string; href?: string; detail?: DetailKpi | (() => DetailKpi) }) {
  const [ouvert, setOuvert] = useState(false);
  const corps = (
    <>
      <div className="mb-4 flex items-center justify-between gap-3"><p className="eyebrow">{label}</p><Icone size={20} /></div>
      <p className="kpi-value tabular">{valeur}</p>
      {sous && <p className="kpi-sub">{sous}</p>}
      {(detail || href) && <span className="metric-comprendre no-print">{detail ? "Voir le détail" : "Comprendre ce chiffre"}<span aria-hidden="true">→</span></span>}
      <span className={`metric-line ${ligne}`} />
    </>
  );
  if (detail) return (
    <>
      <button type="button" className={`metric-card metric-${ton} metric-cliquable`} onClick={() => setOuvert(true)} aria-haspopup="dialog" title={`Détail : ${label}`}>{corps}</button>
      {ouvert && <DetailMetric label={label} valeur={valeur} sous={sous} icone={Icone} href={href} detail={typeof detail === "function" ? detail() : detail} fermer={() => setOuvert(false)} />}
    </>
  );
  return href
    ? <a href={href} className={`metric-card metric-${ton}`} title={`Comprendre : ${label}`}>{corps}</a>
    : <div className={`metric-card metric-${ton}`}>{corps}</div>;
}

export function DetailMetric({ label, valeur, sous, icone, href, lienTexte = "Comprendre ce chiffre", detail, fermer }: { label: string; valeur: ReactNode; sous?: ReactNode; icone: React.ComponentType<{ size?: number }>; href?: string; lienTexte?: string; detail: DetailKpi; fermer: () => void }) {
  const [q, setQ] = useState("");
  const textes = detail.lignes.map((l) => l.map(texteDe));
  const visibles = detail.lignes.map((l, i) => ({ l, i })).filter(({ i }) => !q || textes[i].join(" ").toLowerCase().includes(q.toLowerCase()));
  const exporter = () => {
    const csv = "\ufeff" + [detail.colonnes, ...visibles.map(({ i }) => textes[i])].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    void telecharger(`${label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }));
  };
  return (
    <Dialog ouvert fermer={fermer} large icone={icone} titre={label}
      pied={<>{href && <a className="btn btn-ghost" href={href} onClick={fermer}>{lienTexte}<span aria-hidden="true">→</span></a>}<button className="btn btn-outline" onClick={exporter} disabled={!visibles.length}>Exporter (Excel)</button><button className="btn btn-primary" onClick={fermer}>Fermer</button></>}>
      <div className="space-y-4">
        <div className="detail-kpi-tete"><span className="kpi-value tabular">{valeur}</span>{sous && <span className="text-sm leading-6 text-muted-foreground">{sous}</span>}</div>
        {detail.texte && <p className="text-sm leading-6 text-muted-foreground">{detail.texte}</p>}
        {detail.lignes.length > 6 && <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Rechercher parmi les ${detail.lignes.length} lignes…`} aria-label="Rechercher dans le détail" />}
        {visibles.length === 0 ? <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{q ? "Aucune ligne ne correspond à la recherche." : detail.vide ?? "Rien à afficher pour ce chiffre."}</p> : (
          <div className="scroll-x"><table className="data-table min-w-[560px]">
            <thead><tr>{detail.colonnes.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{visibles.map(({ l, i }) => <tr key={i}>{l.map((c, j) => <td key={j} className={j === 0 ? "font-semibold" : "text-sm"}>{c}</td>)}</tr>)}</tbody>
          </table></div>
        )}
        <p className="text-xs text-muted-foreground">{visibles.length} ligne{visibles.length > 1 ? "s" : ""}{q ? ` sur ${detail.lignes.length}` : ""}{detail.total ? <> · {detail.total}</> : null}</p>
      </div>
    </Dialog>
  );
}

export function Dialog({ ouvert, fermer, titre, sousTitre, icone: Icone, children, pied, large = false }: { ouvert: boolean; fermer: () => void; titre: string; sousTitre?: string; icone?: React.ComponentType<{ size?: number }>; children: ReactNode; pied?: ReactNode; large?: boolean }) {
  // le retour du téléphone ou du navigateur ferme la fenêtre ; Échap ne ferme que la fenêtre du dessus
  const couche = useCoucheRetour(ouvert, fermer);
  const fermerRef = useRef(fermer);
  fermerRef.current = fermer;
  useEffect(() => {
    if (!ouvert) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && (!couche.current || coucheDuDessus(couche.current))) { e.stopImmediatePropagation(); fermerRef.current(); } };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [ouvert, couche]);
  if (!ouvert) return null;
  return createPortal(
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && fermer()}>
      <div className={`dialog ${large ? "dialog-large" : ""}`} role="dialog" aria-modal="true" aria-label={titre}>
        <div className="dialog-head">
          {Icone && <div className="dialog-icon"><Icone size={20} /></div>}
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold leading-snug">{titre}</h3>
            {sousTitre && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{sousTitre}</p>}
          </div>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={fermer} aria-label="Fermer"><X /></button>
        </div>
        <div className="dialog-body">{children}</div>
        {pied && <div className="dialog-foot">{pied}</div>}
      </div>
    </div>,
    document.body,
  );
}

const ToastCtx = createContext<(m: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const montrer = useCallback((m: string) => setMsg(m), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 4500);
    return () => clearTimeout(t);
  }, [msg]);
  return <ToastCtx.Provider value={montrer}>{children}{msg && createPortal(<div className="toast" role="status" aria-live="polite"><CircleCheck size={17} className="shrink-0 text-[var(--sidebar-primary)]" /><span className="flex-1">{msg}</span><button className="toast-x" onClick={() => setMsg(null)} aria-label="Fermer"><X size={15} /></button></div>, document.body)}</ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);

export function Vide({ titre, texte, action }: { titre: string; texte: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-semibold">{titre}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{texte}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

// Envoi des formulaires sans passer par l'événement « submit » : certains cadres (aperçus intégrés)
// bloquent l'envoi des formulaires. Le clic et la touche Entrée déclenchent l'action directement,
// après la vérification des champs obligatoires du formulaire.
type Action = (e: React.FormEvent) => unknown;
export const envoyer = (fn: Action) => (e: React.MouseEvent<HTMLButtonElement>) => {
  e.preventDefault();
  const f = e.currentTarget.form;
  if (f && !f.reportValidity()) return;
  fn(e as unknown as React.FormEvent);
};
export const formulaire = (fn: Action) => ({
  onSubmit: (e: React.FormEvent) => e.preventDefault(),
  onKeyDown: (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || (e.target as HTMLElement).tagName !== "INPUT") return;
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    fn(e as unknown as React.FormEvent);
  },
});
