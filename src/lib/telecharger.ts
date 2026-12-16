// Proposer un fichier au téléchargement : par le visualiseur Claude quand l'application y est affichée,
// sinon par le navigateur (site publié sur cPanel ou Cloudflare).
type Dl = { save: (r: { filename: string; data: Blob }) => Promise<unknown> };
type Fenetre = Window & { claude?: { use?: (n: string) => Promise<unknown> } };
let dl: Promise<Dl | null> | null = null;
const service = () => {
  const c = (window as Fenetre).claude;
  if (!c?.use) return Promise.resolve(null);
  dl ??= Promise.race([c.use("downloads") as Promise<Dl | null>, new Promise<null>((r) => setTimeout(() => r(null), 4000))]).catch(() => null);
  return dl;
};
export async function telecharger(nom: string, blob: Blob): Promise<"ok" | "refuse" | "erreur"> {
  const s = await service();
  if (s) {
    try { await s.save({ filename: nom, data: blob }); return "ok"; }
    catch (e) { return (e as { code?: string })?.code === "declined" ? "refuse" : "erreur"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return "ok";
}
