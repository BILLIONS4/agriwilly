// Historique des modifications : tout ce que l'équipe a fait dans Chronos — qui, quoi, quand,
// et la valeur avant / après. Filtres par personne, rôle, chantier, type d'opération et période.
// Le journal est scellé : la vérification d'intégrité signale toute entrée modifiée ou supprimée.
import { useMemo, useState } from "react";
import { Download, ShieldCheck, ShieldAlert, Search, LogIn, UserCog, CheckCheck, PencilLine, FilePlus2, Trash2, History, ArrowRight, TriangleAlert, Printer, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { verifierJournal } from "@/lib/sceau";
import { nomRole } from "@/lib/perm";
import { voc } from "@/lib/vocab";
import { telecharger } from "@/lib/telecharger";
import { Field, Vide } from "@/components/ui";
import type { Journal, Role } from "@/lib/types";

type Categorie = "connexion" | "acces" | "validation" | "modification" | "saisie" | "suppression";
export const CATEGORIES: Record<Categorie, { nom: string; icone: typeof LogIn; classe: string }> = {
  saisie: { nom: "Saisies", icone: FilePlus2, classe: "hist-saisie" },
  validation: { nom: "Validations et rejets", icone: CheckCheck, classe: "hist-validation" },
  modification: { nom: "Modifications", icone: PencilLine, classe: "hist-modification" },
  acces: { nom: "Accès, rôles et codes", icone: UserCog, classe: "hist-acces" },
  suppression: { nom: "Suppressions et annulations", icone: Trash2, classe: "hist-suppression" },
  connexion: { nom: "Connexions", icone: LogIn, classe: "hist-connexion" },
};
export function categorie(j: Journal): Categorie {
  const a = j.action.toLowerCase();
  if (a.startsWith("connexion")) return "connexion";
  if (/utilisateur|accès|acces|rôle|code personnel|droit/.test(a)) return "acces";
  if (/supprim|annul|retiré|détach/.test(a)) return "suppression";
  if (/valid|rejet|refus/.test(a)) return "validation";
  if (/modifi|révis|paramètre|adaptation|module|champ|règle|compte|tva|exercice|intégration|organisation|filiale|groupe|renomm|réactiv|appliqué|partagé/.test(a)) return "modification";
  return "saisie";
}
/** Modifications qui méritent l'œil du DG */
export const sensible = (j: Journal) => /budget révisé|paramètres modifiés|rôle modifié|accès modifié|code personnel|droit|module retiré|projet modifié|supprim|connexion refusée|seuil|exige le dg|tva|compte comptable/i.test(j.action);

const PERIODES = { jour: "Aujourd'hui", semaine: "7 derniers jours", mois: "30 derniers jours", tout: "Depuis le début" } as const;
type Periode = keyof typeof PERIODES;
const jourCle = (iso: string) => iso.slice(0, 10);
const libelleJour = (cle: string) => {
  const auj = new Date(); const hier = new Date(Date.now() - 86400000);
  if (cle === auj.toISOString().slice(0, 10)) return "Aujourd'hui";
  if (cle === hier.toISOString().slice(0, 10)) return "Hier";
  return new Date(cle + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};
const heure = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const depuis = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "à l'instant"; if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60); if (h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24); return j < 31 ? `il y a ${j} jour${j > 1 ? "s" : ""}` : new Date(iso).toLocaleDateString("fr-FR");
};
const initiales = (n: string) => n.replace(/^(Dr|M\.|Mme|Mlle)\s+/i, "").split(/[\s-]+/).filter(Boolean).slice(0, 2).map((m) => m[0]?.toUpperCase()).join("");

export function JournalAudit() {
  const { d } = useStore();
  const [personne, setPersonne] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [projet, setProjet] = useState("");
  const [cat, setCat] = useState<Categorie | "">("");
  const [periode, setPeriode] = useState<Periode>("tout");
  const [seulSensibles, setSeulSensibles] = useState(false);
  const [q, setQ] = useState("");
  const [nb, setNb] = useState(80);
  const [verif, setVerif] = useState<ReturnType<typeof verifierJournal> | null>(null);

  const users = useMemo(() => new Map((d?.utilisateurs ?? []).map((u) => [u.id, u])), [d?.utilisateurs]);
  if (!d) return null;
  const v = voc(d.entreprise.secteur);
  const nom = (id: string) => users.get(id)?.nom ?? (id === "groupe" ? "Groupe" : id === "?" ? "Système" : id);
  const limite = periode === "tout" ? "" : new Date(Date.now() - (periode === "jour" ? 0 : periode === "semaine" ? 6 : 29) * 86400000).toISOString().slice(0, 10);
  const nomProjet = projet ? d.projets.find((p) => p.id === projet)?.nom ?? "" : "";
  const base = d.journal.filter((j) => !limite || jourCle(j.le) >= limite);
  const lignes = base.filter((j) =>
    (!personne || j.par === personne) && (!role || users.get(j.par)?.role === role) && (!cat || categorie(j) === cat) && (!seulSensibles || sensible(j)) &&
    (!nomProjet || j.objet === nomProjet || j.detail.includes(nomProjet) || (j.avant ?? "").includes(nomProjet) || (j.apres ?? "").includes(nomProjet)) &&
    (!q || `${j.action} ${j.objet} ${j.detail} ${j.avant ?? ""} ${j.apres ?? ""} ${nom(j.par)}`.toLowerCase().includes(q.toLowerCase())));
  const filtres = [personne, role, projet, cat, q, seulSensibles ? "1" : ""].filter(Boolean).length + (periode !== "tout" ? 1 : 0);
  const effacer = () => { setPersonne(""); setRole(""); setProjet(""); setCat(""); setQ(""); setPeriode("tout"); setSeulSensibles(false); setNb(80); };

  // qui a fait quoi sur la période
  const parPersonne = [...base.reduce((m, j) => {
    const x = m.get(j.par) ?? { id: j.par, n: 0, sensibles: 0, dernier: j.le };
    x.n++; if (sensible(j)) x.sensibles++; if (j.le > x.dernier) x.dernier = j.le;
    return m.set(j.par, x);
  }, new Map<string, { id: string; n: number; sensibles: number; dernier: string }>()).values()].filter((x) => users.has(x.id)).sort((a, b) => (a.dernier < b.dernier ? 1 : -1));

  const visibles = lignes.slice(0, nb);
  const jours: [string, Journal[]][] = [];
  visibles.forEach((j) => { const k = jourCle(j.le); const g = jours[jours.length - 1]; if (g && g[0] === k) g[1].push(j); else jours.push([k, [j]]); });

  const exporter = () => {
    const csv = ["Date;Heure;Personne;Rôle;Type;Action;Objet;Détail;Avant;Après;Sensible", ...lignes.map((j) => {
      const u = users.get(j.par);
      return [j.le.slice(0, 10), heure(j.le), nom(j.par), u ? nomRole(u.role, d.entreprise.secteur) : "", CATEGORIES[categorie(j)].nom, j.action, j.objet, j.detail, j.avant ?? "", j.apres ?? "", sensible(j) ? "oui" : ""].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";");
    })].join("\r\n");
    void telecharger(`historique-modifications-${new Date().toISOString().slice(0, 10)}.csv`, new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  };

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{d.journal.length.toLocaleString("fr-FR")} opérations tracées · journal scellé</p>
          <h1 className="mt-2 text-2xl font-bold md:text-3xl">Historique des modifications</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Tout ce que votre équipe fait dans Chronos : qui, quoi, quand, et la valeur avant et après chaque modification. Rien ne peut être effacé ni réécrit sans que la vérification le signale.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => setVerif(verifierJournal(d.journal))}><ShieldCheck />Vérifier l'intégrité</button>
          <button className="btn btn-outline" onClick={exporter}><Download />Exporter (Excel)</button>
          <button className="btn btn-ghost max-sm:hidden" onClick={() => print()}><Printer />Imprimer</button>
        </div>
      </div>
      {verif && (verif.ok ? (
        <div className="hist-verif ok"><ShieldCheck size={20} /><p><b>Journal intact.</b> Les {verif.controlees.toLocaleString("fr-FR")} opérations sont enchaînées et scellées : aucune n'a été modifiée, insérée ou supprimée.</p></div>
      ) : (
        <div className="hist-verif ko"><ShieldAlert size={20} /><p><b>Rupture détectée : {verif.rupture?.raison}.</b> Entrée du {verif.rupture ? new Date(verif.rupture.entree.le).toLocaleString("fr-FR") : ""} ({verif.rupture?.entree.action}). Contactez le cabinet.</p></div>
      ))}

      {parPersonne.length > 0 && (
        <section aria-labelledby="hist-qui">
          <h2 id="hist-qui" className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">Qui a fait quoi · {PERIODES[periode].toLowerCase()}</h2>
          <div className="hist-personnes">
            {parPersonne.map((x) => {
              const u = users.get(x.id)!;
              const actif = personne === x.id;
              return (
                <button key={x.id} type="button" className={`hist-personne ${actif ? "actif" : ""}`} aria-pressed={actif} onClick={() => { setPersonne(actif ? "" : x.id); setNb(80); }}>
                  <span className="hist-avatar">{initiales(u.nom)}</span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block font-semibold leading-snug">{u.nom}</span>
                    <span className="block text-xs leading-snug text-muted-foreground">{nomRole(u.role, d.entreprise.secteur)}{u.actif ? "" : " · accès coupé"}</span>
                    <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs"><b className="tabular">{x.n.toLocaleString("fr-FR")} opération{x.n > 1 ? "s" : ""}</b>{x.sensibles > 0 && <span className="font-semibold text-[#a8741a]">{x.sensibles} sensible{x.sensibles > 1 ? "s" : ""}</span>}<span className="text-muted-foreground">{depuis(x.dernier)}</span></span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="filtres">
        <Field label="Personne"><select className="select-field" value={personne} onChange={(e) => { setPersonne(e.target.value); setNb(80); }}><option value="">Toute l'équipe</option>{d.utilisateurs.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>
        <Field label="Rôle"><select className="select-field" value={role} onChange={(e) => { setRole(e.target.value as Role | ""); setNb(80); }}><option value="">Tous les rôles</option>{[...new Set(d.utilisateurs.map((u) => u.role))].map((r) => <option key={r} value={r}>{nomRole(r, d.entreprise.secteur)}</option>)}</select></Field>
        <Field label={v.Projet}><select className="select-field" value={projet} onChange={(e) => { setProjet(e.target.value); setNb(80); }}><option value="">Tous</option>{d.projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select></Field>
        <Field label="Type"><select className="select-field" value={cat} onChange={(e) => { setCat(e.target.value as Categorie | ""); setNb(80); }}><option value="">Toutes les opérations</option>{Object.entries(CATEGORIES).map(([k, c]) => <option key={k} value={k}>{c.nom}</option>)}</select></Field>
        <Field label="Période"><select className="select-field" value={periode} onChange={(e) => { setPeriode(e.target.value as Periode); setNb(80); }}>{Object.entries(PERIODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Recherche"><span className="recherche"><Search size={15} /><input className="select-field w-60 !pl-9" value={q} onChange={(e) => { setQ(e.target.value); setNb(80); }} placeholder="Action, objet, montant…" /></span></Field>
        <label className="hist-sensibles"><input type="checkbox" checked={seulSensibles} onChange={(e) => setSeulSensibles(e.target.checked)} />Seulement les modifications sensibles</label>
        {filtres > 0 && <button className="btn btn-ghost btn-sm mb-1" onClick={effacer}><X />Effacer les filtres ({filtres})</button>}
      </div>

      <p className="text-sm text-muted-foreground"><b className="text-foreground">{lignes.length.toLocaleString("fr-FR")}</b> opération{lignes.length > 1 ? "s" : ""}{filtres ? " correspondent aux filtres" : ""}.</p>

      {lignes.length === 0 ? <Vide titre="Aucune opération" texte="Modifiez les filtres ou la période." /> : (
        <div className="space-y-6">
          {jours.map(([k, l]) => (
            <section key={k} aria-label={libelleJour(k)}>
              <h3 className="hist-jour">{libelleJour(k)}<span>{l.length}</span></h3>
              <ol className="hist-liste">
                {l.map((j) => {
                  const c = CATEGORIES[categorie(j)];
                  const u = users.get(j.par);
                  return (
                    <li key={j.id} className={`hist-ligne ${c.classe}`}>
                      <span className="hist-icone" aria-hidden="true"><c.icone size={16} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="hist-tete"><span className="hist-heure tabular">{heure(j.le)}</span><b>{nom(j.par)}</b>{u && <span className="text-muted-foreground">{nomRole(u.role, d.entreprise.secteur)}</span>}{sensible(j) && <span className="hist-tag"><TriangleAlert size={12} />Sensible</span>}</p>
                        <p className="hist-action"><b>{j.action}</b>{j.objet && <> · {j.objet}</>}</p>
                        {j.detail && <p className="hist-detail">{j.detail}</p>}
                        {(j.avant || j.apres) && (
                          <div className="hist-diff">
                            {j.avant && <p><span>Avant</span>{j.avant}</p>}
                            <ArrowRight size={15} className="hist-fleche" aria-hidden="true" />
                            {j.apres && <p><span>Après</span>{j.apres}</p>}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {lignes.length > nb && <button className="btn btn-outline w-full" onClick={() => setNb(nb + 150)}><History />Afficher les opérations plus anciennes ({(lignes.length - nb).toLocaleString("fr-FR")} restantes)</button>}
        </div>
      )}
    </div>
  );
}
