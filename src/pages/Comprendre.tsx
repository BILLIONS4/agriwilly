// Page « Comprendre ce chiffre » : ouverte en cliquant sur un indicateur.
// Constat → calcul avec les vrais chiffres → d'où il vient (cliquable) → pourquoi → que décider.
import { useMemo, useState } from "react";
import { ArrowRight, ChevronRight, FileSpreadsheet, FileText, Lightbulb, MessageSquareText, Presentation as IconePres, Scale, Sigma, Target, TrendingDown, TrendingUp } from "lucide-react";
import * as XLSX from "xlsx";
import { useStore } from "@/lib/store";
import { enFeuilles, enPresentation, expliquerKpi, lienKpi, nomKpi, permisKpi, type Barre, type Explication, type IdKpi, type TonK } from "@/lib/comprendre";
import { Panel, Vide, useToast } from "@/components/ui";
import { Impression, enPowerPoint } from "@/components/presentation";
import { telecharger } from "@/lib/telecharger";
import { aller } from "@/lib/router";
import type { Presentation } from "@/lib/presentation";
import "@/comprendre.css";

const COUL: Record<TonK, string> = { gain: "kp-gain", perte: "kp-perte", alerte: "kp-alerte", neutre: "kp-neutre" };
const STATUT: Record<TonK, string> = { gain: "Sous contrôle", perte: "En danger", alerte: "À surveiller", neutre: "Information" };

function Barres({ items }: { items: Barre[] }) {
  const max = Math.max(1, ...items.map((x) => Math.abs(x.valeur)));
  const negatif = items.some((x) => x.valeur < 0) && items.some((x) => x.valeur > 0);
  return (
    <ul className="kp-barres">
      {items.map((x, i) => {
        const w = (Math.abs(x.valeur) / max) * (negatif ? 50 : 100);
        const style = negatif ? (x.valeur < 0 ? { right: "50%", width: `${w}%` } : { left: "50%", width: `${w}%` }) : { left: 0, width: `${w}%` };
        const corps = (
          <>
            <div className="kp-barre-tete"><span className="kp-barre-lib">{x.label}</span><span className={`kp-barre-val tabular ${COUL[x.ton ?? "neutre"]}`}>{x.affiche}</span></div>
            <div className={`kp-piste ${negatif ? "kp-piste-centre" : ""}`}><i className={COUL[x.ton ?? "neutre"]} style={style} /></div>
            {x.sous && <p className="kp-barre-sous">{x.sous}</p>}
          </>
        );
        return (
          <li key={i}>
            {x.lien ? <a href={x.lien} className="kp-barre kp-barre-lien">{corps}<ChevronRight className="kp-chevron" size={18} aria-hidden="true" /></a> : <div className="kp-barre">{corps}</div>}
          </li>
        );
      })}
    </ul>
  );
}

export function Comprendre({ id, projetId }: { id: IdKpi; projetId?: string }) {
  const { d, moi } = useStore();
  const toast = useToast();
  const [commentaire, setCommentaire] = useState(false);
  const [imprimer, setImprimer] = useState<Presentation | null>(null);
  const [occupe, setOccupe] = useState(false);
  const e: Explication | null = useMemo(() => (d && moi ? expliquerKpi(d, moi, id, projetId) : null), [d, moi, id, projetId]);
  if (!d || !moi) return null;
  if (!e) return <Panel><Vide titre="Ce chiffre n'est pas disponible" texte={permisKpi(id, moi.role, d.entreprise.secteur) ? "Le périmètre demandé n'existe plus ou ne vous est pas ouvert." : "Votre rôle ne donne pas accès au détail de ce chiffre."} action={<a className="btn btn-primary" href="#/app/tableau">Revenir à la vue d'ensemble</a>} /></Panel>;

  const pp = () => enPresentation(d, moi, e);
  const powerpoint = async () => {
    setOccupe(true);
    try { const r = await enPowerPoint(pp()); toast(r === "ok" ? "Présentation PowerPoint téléchargée." : "Le téléchargement n'a pas abouti."); } finally { setOccupe(false); }
  };
  const excel = async () => {
    const wb = XLSX.utils.book_new();
    for (const f of enFeuilles(e)) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(f.lignes), f.nom.slice(0, 31));
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const nom = `${e.titre} - ${e.perimetre} - ${d.entreprise.nom}`.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim() + ".xlsx";
    const r = await telecharger(nom, new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    toast(r === "ok" ? "Classeur Excel téléchargé." : "Le téléchargement n'a pas abouti.");
  };
  const versPortee = (pid: string) => aller(`/app/kpi/${id}${pid ? `/${pid}` : ""}`);
  const autres = e.autres.filter((a) => permisKpi(a, moi.role, d.entreprise.secteur));

  return (
    <div className="kp page-enter">
      <div className="kp-entete">
        <div className="min-w-0">
          <p className="eyebrow">Comprendre ce chiffre · {e.perimetre}</p>
          <h1 className="mt-2 text-2xl font-bold md:text-3xl">{e.titre}</h1>
        </div>
        <div className="kp-outils no-print">
          {e.portee.length > 1 && (
            <select className="select-field min-h-9 py-1.5" value={e.projetId ?? ""} onChange={(x) => versPortee(x.target.value)} aria-label="Périmètre">
              {e.portee.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          )}
          <button className={`btn btn-sm ${commentaire ? "btn-primary" : "btn-outline"}`} onClick={() => setCommentaire(!commentaire)} aria-expanded={commentaire}><MessageSquareText />Commentaire de l'analyste</button>
          <button className="btn btn-outline btn-sm" onClick={() => setImprimer(pp())} title="Télécharger en PDF"><FileText />PDF</button>
          <button className="btn btn-outline btn-sm" onClick={powerpoint} disabled={occupe} title="Télécharger en PowerPoint"><IconePres />PowerPoint</button>
          <button className="btn btn-outline btn-sm" onClick={excel} title="Télécharger en Excel"><FileSpreadsheet />Excel</button>
        </div>
      </div>

      {commentaire && (
        <section className="kp-commentaire" aria-label="Commentaire de l'analyste">
          <p className="kp-commentaire-titre"><MessageSquareText size={17} />Commentaire de l'analyste</p>
          {e.commentaire.filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}
          {!!e.sensibilite.length && <p className="kp-commentaire-sens"><b>Sensibilité.</b> {e.sensibilite.join(" ")}</p>}
        </section>
      )}

      {/* 1. Le constat */}
      <section className={`kp-heros ${COUL[e.ton]}`}>
        <div className="kp-heros-chiffre">
          <span className={`kp-statut ${COUL[e.ton]}`}><i />{STATUT[e.ton]} · {e.statut}</span>
          <p className="kp-valeur tabular">{e.valeur}</p>
          <p className="kp-constat">{e.constat}</p>
          <p className="kp-seuil"><Target size={14} />{e.seuil}</p>
        </div>
        <div className="kp-reperes">
          {e.reperes.map((r, i) => <div key={i} className="kp-repere"><p>{r.label}</p><b className={`tabular ${r.ton ? COUL[r.ton] : ""}`}>{r.valeur}</b></div>)}
        </div>
      </section>

      {/* 2. Le comment */}
      <Panel titre={<span className="flex items-center gap-2"><Sigma size={18} />Comment ce chiffre est calculé</span>}>
        <div className="kp-calcul">
          {e.calcul.termes.map((t, i) => (
            <div key={i} className="kp-terme-bloc">
              {t.op && <span className="kp-op" aria-hidden="true">{t.op}</span>}
              <div className={`kp-terme ${t.op === "=" ? "kp-terme-resultat" : ""} ${t.ton ? COUL[t.ton] : ""}`}><p>{t.label}</p><b className="tabular">{t.valeur}</b></div>
            </div>
          ))}
        </div>
        <p className="kp-note">{e.calcul.note}</p>
      </Panel>

      {/* 3. D'où il vient */}
      {e.decomposition.filter((g) => g.items.length).length > 0 && (
        <div className={`grid gap-6 ${e.decomposition.filter((g) => g.items.length).length > 1 ? "xl:grid-cols-2" : ""}`}>
          {e.decomposition.filter((g) => g.items.length).map((g, i) => (
            <Panel key={i} titre={<span className="flex items-center gap-2"><Scale size={18} />{g.titre}</span>}>
              <div className="p-5">
                {g.aide && <p className="kp-aide">{g.aide}</p>}
                <Barres items={g.items} />
              </div>
            </Panel>
          ))}
        </div>
      )}

      {/* 4. Le pourquoi et 5. la décision */}
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel titre={<span className="flex items-center gap-2"><TrendingDown size={18} />Pourquoi : ce qui explique ce chiffre</span>}>
          {e.causes.length ? (
            <ol className="kp-causes">
              {e.causes.map((c, i) => (
                <li key={i} className={COUL[c.ton ?? "neutre"]}>
                  <div className="kp-cause-tete"><span className="kp-rang">{i + 1}</span><p className="kp-cause-titre">{c.titre}</p>{c.montant && <b className={`kp-montant tabular ${COUL[c.ton ?? "neutre"]}`}>{c.montant}</b>}</div>
                  <p className="kp-cause-texte">{c.texte}</p>
                </li>
              ))}
              {e.causes.length > 1 && <li className="kp-causes-note">Les causes se recoupent en partie (une production plus faible augmente aussi le coût au kilo) : leurs montants ne s'additionnent pas.</li>}
            </ol>
          ) : <Vide titre="Rien d'anormal" texte="Aucune cause de dérive n'apparaît sur ce périmètre." />}
        </Panel>
        <div className="space-y-6">
          <Panel titre={<span className="flex items-center gap-2"><Lightbulb size={18} />Ce qu'il faut décider</span>}>
            {e.decisions.length ? <ol className="kp-decisions">{e.decisions.map((x, i) => <li key={i}><span>{i + 1}</span><p>{x}</p></li>)}</ol>
              : <p className="p-5 text-sm text-muted-foreground">Rien à décider pour l'instant : tenir le rythme et surveiller.</p>}
            {!!e.sensibilite.length && <div className="kp-sens"><p className="kp-sens-titre"><TrendingUp size={15} />Et si…</p>{e.sensibilite.map((x, i) => <p key={i}>{x}</p>)}</div>}
          </Panel>
          {(e.liens.length > 0 || autres.length > 0) && (
            <Panel titre="Pour aller plus loin">
              <div className="kp-liens">
                {e.liens.map((l) => <a key={l.href} href={l.href}>{l.libelle}<ArrowRight size={15} /></a>)}
                {autres.map((a) => <a key={a} href={lienKpi(a, e.projetId && a !== "caisse" ? e.projetId : undefined)} className="kp-lien-kpi">Comprendre : {nomKpi(a, d.entreprise.secteur)}<ArrowRight size={15} /></a>)}
              </div>
            </Panel>
          )}
        </div>
      </div>

      {e.tableau && e.tableau.lignes.length > 0 && (
        <Panel titre={e.tableau.titre}>
          <div className="scroll-x">
            <table className="data-table min-w-[760px]">
              <thead><tr>{e.tableau.colonnes.map((c, i) => <th key={i} className={i ? "" : "!text-left"}>{c}</th>)}</tr></thead>
              <tbody>{e.tableau.lignes.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j} className={j ? "tabular" : "font-semibold"}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </Panel>
      )}
      {imprimer && <Impression pres={imprimer} fin={() => setImprimer(null)} />}
    </div>
  );
}
