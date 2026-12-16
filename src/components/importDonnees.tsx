// Import de fichiers CSV dans l'espace de l'entreprise : devis BTP → chantiers, exploitations → campagnes agricoles
import { useState } from "react";
import { Upload, Check, FileSpreadsheet, AlertTriangle } from "lucide-react";
import { useStore } from "@/lib/store";
import { fcfa, aujourdhui } from "@/lib/calc";
import { voc } from "@/lib/vocab";
import { lireCsv, detecter, devisDe, chantierDeDevis, exploitationDe, campagnesDe, CLIENT_BTP, PRIX_AGRI, type Ligne } from "@/lib/importCsv";
import { Dialog, Field, useToast } from "./ui";

const nb = (n: number) => Math.round(n).toLocaleString("fr-FR");

export function ImportDonnees({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const { d, moi, modifier } = useStore();
  const toast = useToast();
  const [fichier, setFichier] = useState<{ nom: string; lignes: Ligne[]; type: ReturnType<typeof detecter> } | null>(null);
  const [err, setErr] = useState("");
  const [mult, setMult] = useState("1000");
  const [nombre, setNombre] = useState("10");
  const [debut, setDebut] = useState(aujourdhui());
  const [resp, setResp] = useState("");
  const [recoltees, setRecoltees] = useState(true);
  if (!d || !moi) return null;
  const s = d.entreprise.secteur;
  const v = voc(s);
  const responsables = d.utilisateurs.filter((u) => u.actif && (u.role === "chef_terrain" || u.role === "chef_exploitation" || u.role === "dg" || u.role === "controleur"));
  const respId = resp || responsables.find((u) => u.role === "chef_exploitation" || u.role === "chef_terrain")?.id || moi.id;
  const lire = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setErr(""); setFichier(null);
    if (f.size > 5_000_000) return setErr("Fichier trop volumineux (5 Mo au plus).");
    const { colonnes, lignes } = lireCsv(await f.text());
    const type = detecter(colonnes);
    if (!type) return setErr(`Colonnes non reconnues : ${colonnes.slice(0, 6).join(", ")}… Attendu : un fichier de devis BTP (Material_Cost, Labor_Cost, Profit_Rate, Total_Estimate) ou d'exploitations agricoles (Farm_ID, Crop_Type, Farm_Area, Yield).`);
    if (type !== s) return setErr(`Ce fichier contient des données ${type === "BTP" ? "BTP" : "agricoles"}, alors que votre profil est ${s === "BTP" ? "BTP" : "Agriculture"}.`);
    if (!lignes.length) return setErr("Le fichier ne contient aucune ligne.");
    setFichier({ nom: f.name, lignes, type });
    setNombre(String(Math.min(type === "BTP" ? 10 : lignes.length, lignes.length)));
  };
  const n = Math.max(1, Math.min(Number(nombre) || 1, fichier?.lignes.length ?? 1));
  const m = Number(mult);
  const apercuBtp = fichier?.type === "BTP" ? fichier.lignes.slice(0, n).map((l) => devisDe(l, m)) : [];
  const ex = fichier?.type === "AGRI" ? fichier.lignes.slice(0, n).map(exploitationDe) : [];
  const importer = () => {
    if (!fichier) return;
    if (fichier.type === "BTP") {
      const deja = d.projets.length;
      const projets = apercuBtp.map((dv, i) => chantierDeDevis(dv, { nom: `Devis n° ${deja + i + 1} – ${CLIENT_BTP.find(([re]) => re.test(dv.motif))?.[1].split(" (")[0] ?? "Client"}`, lieu: "À préciser", debut, responsableId: respId }));
      modifier("Données importées", fichier.nom, `${projets.length} devis importés en ${v.projets.toLowerCase()} · marché total ${fcfa(projets.reduce((t, p) => t + (p.montantMarche ?? 0), 0))}`, (x) => ({ ...x, projets: [...x.projets, ...projets] }));
      toast(`${projets.length} ${v.projets.toLowerCase()} créés à partir du fichier.`);
    } else {
      const fin = new Date(debut + "T12:00"); fin.setMonth(fin.getMonth() + 6);
      const opts = { responsableId: respId, auteurId: moi.id, debut, fin: fin.toISOString().slice(0, 10), recoltees };
      const imp = campagnesDe(ex, opts);
      // La mémoire de l'appareil est limitée (~5 Mo) : on vérifie que l'import tient avant de l'appliquer, sinon il serait perdu au rechargement
      const tient = (x: unknown) => { try { localStorage.setItem("ppm-essai-import", JSON.stringify(x) + " ".repeat(30_000)); return true; } catch { return false; } finally { localStorage.removeItem("ppm-essai-import"); } };
      if (!tient(imp)) {
        let lo = 0, hi = ex.length;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tient(campagnesDe(ex.slice(0, m), opts))) lo = m; else hi = m; }
        setErr(`La mémoire de cet appareil ne peut pas contenir ${nb(ex.length)} exploitations${recoltees ? " récoltées" : ""} : rien n'a été importé. ${lo > 0 ? `Vous pouvez en importer au plus ${nb(Math.floor(lo * 0.97))}` : "Libérez de la place (exportez puis effacez d'anciennes données)"}${recoltees ? ", ou décocher « déjà récoltées » pour créer seulement les campagnes et les parcelles" : ""}.`);
        return;
      }
      modifier("Données importées", fichier.nom, `${imp.projets.length} campagnes, ${ex.length} parcelles${recoltees ? `, ${imp.depenses.length} dépenses et ${imp.avancements.length} récoltes` : ""}`, (x) => ({ ...x, projets: [...x.projets, ...imp.projets], depenses: [...imp.depenses, ...x.depenses], avancements: [...imp.avancements, ...x.avancements] }));
      toast(`${imp.projets.length} campagnes créées (${ex.length} parcelles).`);
    }
    setFichier(null); fermer();
  };
  return (
    <Dialog ouvert={ouvert} fermer={fermer} large icone={Upload} titre="Importer des données (CSV)" sousTitre={s === "BTP" ? "Un fichier de devis : chaque ligne devient un chantier, avec son budget par lot et son montant de marché." : "Un fichier d'exploitations : une campagne par culture, une parcelle par exploitation."}
      pied={<><button className="btn btn-outline" onClick={fermer}>Annuler</button><button className="btn btn-primary" disabled={!fichier} onClick={importer}><Check />Importer</button></>}>
      <label className="flex cursor-pointer items-center gap-4 rounded-lg border-2 border-dashed p-5 hover:border-primary">
        <span className="dialog-icon h-12 w-12"><FileSpreadsheet size={22} /></span>
        <span><span className="block font-semibold">{fichier ? fichier.nom : "Choisir un fichier CSV"}</span><span className="text-xs text-muted-foreground">{fichier ? `${nb(fichier.lignes.length)} lignes lues · ${fichier.type === "BTP" ? "devis BTP" : "exploitations agricoles"}` : "Séparateur virgule ou point-virgule, première ligne = intitulés des colonnes"}</span></span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={lire} />
      </label>
      {err && <p className="controle controle-rouge mt-4"><AlertTriangle size={15} /><span>{err}</span></p>}
      {fichier && (
        <>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {fichier.type === "BTP" && <Field label="Unité des montants du fichier"><select className="input" value={mult} onChange={(e) => setMult(e.target.value)}><option value="1">{d.entreprise.devise || "F CFA"} (tels quels)</option><option value="1000">Milliers de {d.entreprise.devise || "F CFA"}</option><option value="600">Dollars US convertis (1 $ ≈ 600 F CFA)</option></select></Field>}
            <Field label={fichier.type === "BTP" ? `Nombre de devis à importer (sur ${nb(fichier.lignes.length)})` : `Nombre d'exploitations à importer (sur ${nb(fichier.lignes.length)})`}><input className="input tabular" inputMode="numeric" value={nombre} onChange={(e) => { setNombre(e.target.value.replace(/\D/g, "")); setErr(""); }} /></Field>
            <Field label="Date de début"><input type="date" className="input" value={debut} onChange={(e) => setDebut(e.target.value)} /></Field>
            <Field label={`Responsable (${v.responsable.toLowerCase()})`}><select className="input" value={respId} onChange={(e) => setResp(e.target.value)}>{responsables.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}</select></Field>
            {fichier.type === "AGRI" && <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" className="mt-1" checked={recoltees} onChange={(e) => { setRecoltees(e.target.checked); setErr(""); }} /><span><b>Ces exploitations sont déjà récoltées</b> : enregistrer les dépenses réelles (engrais, pesticides, main-d'œuvre, irrigation, transport) et les récoltes du fichier.</span></label>}
          </div>
          {fichier.type === "BTP" ? (
            <div className="scroll-x mt-5"><table className="data-table"><thead><tr><th>Devis · client</th><th className="text-right">Matériaux</th><th className="text-right">Main-d'œuvre</th><th className="text-right">Marge</th><th className="text-right">Marché</th></tr></thead><tbody>
              {apercuBtp.slice(0, 6).map((x, i) => <tr key={i}><td><p className="font-semibold">n° {i + 1}</p><p className="text-xs leading-5 text-muted-foreground">{CLIENT_BTP.find(([re]) => re.test(x.motif))?.[1] ?? "—"}</p></td><td className="whitespace-nowrap text-right tabular">{fcfa(x.materiaux)}</td><td className="whitespace-nowrap text-right tabular">{fcfa(x.mainOeuvre)}</td><td className="text-right tabular">{x.marge} %</td><td className="whitespace-nowrap text-right font-semibold tabular">{fcfa(x.total)}</td></tr>)}
              {apercuBtp.length > 6 && <tr><td colSpan={5} className="text-sm text-muted-foreground">… et {apercuBtp.length - 6} autres devis · marché total {fcfa(apercuBtp.reduce((t, x) => t + x.total, 0))}</td></tr>}
            </tbody></table><p className="mt-2 text-xs leading-5 text-muted-foreground">Chaque devis est réparti en 6 lots (terrassement, fondations, gros œuvre, toiture, lots techniques, finitions). Le coût des matériaux est réparti entre matériaux (82 %), matériel (10 %) et transport (8 %).</p></div>
          ) : (
            <div className="scroll-x mt-5"><table className="data-table min-w-[640px]"><thead><tr><th>Culture</th><th className="text-right">Exploitations</th><th className="text-right">Surface</th><th className="text-right">Récolte</th></tr></thead><tbody>
              {[...new Set(ex.map((e) => e.cultureNom))].map((c) => { const l = ex.filter((e) => e.cultureNom === c); return <tr key={c}><td className="font-semibold">{c}</td><td className="text-right tabular">{l.length}</td><td className="text-right tabular">{nb(l.reduce((t, e) => t + e.ha, 0))} ha</td><td className="text-right tabular">{nb(l.reduce((t, e) => t + e.recolteKg, 0) / 1000)} t</td></tr>; })}
            </tbody></table><p className="mt-2 text-xs leading-5 text-muted-foreground">Surfaces converties d'acres en hectares (1 acre = 0,4047 ha). Prix indicatifs utilisés pour chiffrer les quantités : engrais {fcfa(PRIX_AGRI.engraisTonne)} la tonne, pesticides {fcfa(PRIX_AGRI.pesticideKg)} le kg, main-d'œuvre {fcfa(PRIX_AGRI.mainOeuvreHa)} par ha, eau d'irrigation {fcfa(PRIX_AGRI.eauM3)} le m³, transport {fcfa(PRIX_AGRI.transportKg)} par kg récolté. Ils sont modifiables ensuite dans le budget de chaque campagne.</p></div>
          )}
        </>
      )}
    </Dialog>
  );
}
