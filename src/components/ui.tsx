import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { X, CircleCheck } from "lucide-react";
import { createPortal } from "react-dom";
import type { Couleur } from "@/lib/calc";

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

/** Indicateur ; avec href, toute la carte ouvre la page « Comprendre ce chiffre » */
export function Metric({ label, valeur, sous, icone: Icone, ton = "primary", ligne = "", href }: { label: string; valeur: ReactNode; sous?: ReactNode; icone: React.ComponentType<{ size?: number }>; ton?: "primary" | "success" | "accent" | "chart-4"; ligne?: string; href?: string }) {
  const corps = (
    <>
      <div className="mb-4 flex items-center justify-between gap-3"><p className="eyebrow">{label}</p><Icone size={20} /></div>
      <p className="kpi-value tabular">{valeur}</p>
      {sous && <p className="kpi-sub">{sous}</p>}
      {href && <span className="metric-comprendre no-print">Comprendre ce chiffre<span aria-hidden="true">→</span></span>}
      <span className={`metric-line ${ligne}`} />
    </>
  );
  return href
    ? <a href={href} className={`metric-card metric-${ton}`} title={`Comprendre : ${label}`}>{corps}</a>
    : <div className={`metric-card metric-${ton}`}>{corps}</div>;
}

export function Dialog({ ouvert, fermer, titre, sousTitre, icone: Icone, children, pied, large = false }: { ouvert: boolean; fermer: () => void; titre: string; sousTitre?: string; icone?: React.ComponentType<{ size?: number }>; children: ReactNode; pied?: ReactNode; large?: boolean }) {
  useEffect(() => {
    if (!ouvert) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [ouvert, fermer]);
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
