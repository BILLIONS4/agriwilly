// Export PowerPoint (.pptx) d'une présentation construite par l'application : texte modifiable,
// graphiques natifs (modifiables dans PowerPoint), notes de l'orateur, charte vert forêt / ivoire / ambre.
import PptxGenJS from "pptxgenjs";
import type { Bloc, Diapo, Presentation, Ton } from "./presentation";

const C = { foret: "0E2A1F", foret2: "163A2B", os: "F2EEE4", carte: "FBF8F0", bord: "DDD5C4", ambre: "F2A516", ambreTexte: "8A5806", encre: "13231C", texte: "4A5A51", doux: "56625B", clair: "C9D6CC", gain: "1F6B45", perte: "A63D1F", entete: "EBE4D4", zebre: "F6F1E6", acBord: "C2912E", acFond: "FBF1D9" };
const POLICE = "Segoe UI";
const W = 13.333, MX = 0.89; // format large 13,333 × 7,5 pouces
type Zone = { x: number; y: number; w: number; h: number };
type Diap = ReturnType<PptxGenJS["addSlide"]>;

const couleurTon = (t?: Ton, def = C.encre) => (t === "gain" ? C.gain : t === "perte" ? C.perte : t === "alerte" ? C.ambreTexte : def);
/** Nombre de lignes estimé pour un texte dans une largeur donnée (pouces) */
const lignes = (t: string, pt: number, w: number, k = 0.56) => t.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * pt * k) / 72 / Math.max(0.3, w))), 0);
const hauteur = (t: string, pt: number, w: number, lh = 1.25, k = 0.56) => (lignes(t, pt, w, k) * pt * lh) / 72;
/** Tailles de texte d'une carte selon sa largeur */
const taillesCarte = (cw: number) => ({ tt: cw < 3 ? 12 : 14, tv: cw < 3 ? 20 : cw < 4.2 ? 22 : 26, tp: cw < 3 ? 11 : 12 });
function hauteurCarte(x: { titre: string; valeur?: string; texte: string; detail?: string }, cw: number) {
  const { tt, tv, tp } = taillesCarte(cw), iw = cw - 0.45;
  return 0.16 + hauteur(x.titre, tt, iw) + 0.08 + (x.valeur ? hauteur(x.valeur, tv, iw, 1.1, 0.62) + 0.08 : 0) + hauteur(x.texte, tp, iw, 1.3) + (x.detail ? hauteur(x.detail, tp, iw, 1.3, 0.6) + 0.06 : 0) + 0.18;
}

function fondCarte(s: Diap, z: Zone, sombre = false, accent?: string) {
  s.addShape("roundRect", { x: z.x, y: z.y, w: z.w, h: z.h, rectRadius: 0.12, fill: { color: sombre ? C.foret2 : C.carte }, line: { color: sombre ? "2C5442" : C.bord, width: 0.75 } });
  if (accent) s.addShape("rect", { x: z.x, y: z.y + 0.08, w: 0.06, h: z.h - 0.16, fill: { color: accent }, line: { color: accent, width: 0 } });
}

function chiffres(s: Diap, b: Extract<Bloc, { t: "chiffres" }>, z: Zone) {
  const n = b.items.length, cols = n === 4 ? 2 : Math.min(3, n), rangs = Math.ceil(n / cols), g = 0.22;
  const cw = (z.w - g * (cols - 1)) / cols, ch = Math.min(2.3, (z.h - g * (rangs - 1)) / rangs);
  b.items.forEach((x, i) => {
    const cx = z.x + (i % cols) * (cw + g), cy = z.y + Math.floor(i / cols) * (ch + g);
    fondCarte(s, { x: cx, y: cy, w: cw, h: ch });
    s.addText(x.label.toUpperCase(), { x: cx + 0.25, y: cy + 0.2, w: cw - 0.5, h: 0.32, fontFace: POLICE, fontSize: 11, bold: true, color: C.ambreTexte, charSpacing: 1.5, margin: 0, valign: "top" });
    s.addText([{ text: x.valeur, options: { fontSize: 40, bold: true, color: couleurTon(x.ton, C.foret) } }, ...(x.unite ? [{ text: ` ${x.unite}`, options: { fontSize: 16, bold: true, color: couleurTon(x.ton, C.foret) } }] : [])], { x: cx + 0.25, y: cy + 0.56, w: cw - 0.5, h: 0.8, fontFace: POLICE, margin: 0, valign: "middle" });
    if (x.note) s.addText(x.note, { x: cx + 0.25, y: cy + 1.42, w: cw - 0.5, h: ch - 1.55, fontFace: POLICE, fontSize: 12, color: C.doux, margin: 0, valign: "top" });
  });
}

function tableau(s: Diap, b: Extract<Bloc, { t: "tableau" }>, z: Zone) {
  const pt = b.lignes.length > 7 ? 11 : 12;
  const larg = b.largeurs ?? b.colonnes.map(() => 100 / b.colonnes.length);
  const tot = larg.reduce((a, c) => a + c, 0);
  const colW = larg.map((l) => (l / tot) * z.w);
  const ent = b.colonnes.map((c, i) => ({ text: c.toUpperCase(), options: { bold: true, color: C.doux, fill: { color: C.entete }, fontSize: 10, align: (b.droite?.includes(i) ? "right" : "left") as "right" | "left", charSpacing: 1 } }));
  const corps = b.lignes.map((l, j) => l.map((c, i) => ({ text: c.v, options: { color: c.v === "à compléter" ? C.ambreTexte : couleurTon(c.ton), italic: c.v === "à compléter", bold: i === 0, fill: { color: j % 2 ? C.zebre : C.carte }, align: (b.droite?.includes(i) ? "right" : "left") as "right" | "left" } })));
  s.addTable([ent, ...corps], { x: z.x, y: z.y, w: z.w, colW, fontFace: POLICE, fontSize: pt, color: C.encre, border: { type: "solid", pt: 0.75, color: "E4DCCB" }, margin: [0.06, 0.12, 0.06, 0.12], rowH: 0.42, valign: "middle", autoPage: false });
  if (b.note) s.addText(b.note, { x: z.x, y: Math.min(z.y + 0.42 * (b.lignes.length + 1) + 0.12, z.y + z.h - 0.3), w: z.w, h: 0.3, fontFace: POLICE, fontSize: 11, color: C.doux, margin: 0 });
}

function barres(p: PptxGenJS, s: Diap, b: Extract<Bloc, { t: "barres" }>, z: Zone) {
  fondCarte(s, z);
  s.addText(b.titre.replace(/\s*\(pointillés[^)]*\)/i, "").toUpperCase() + (b.ref && b.ref.valeur !== 0 ? `  ·  ${b.ref.label.toUpperCase()} : ${b.ref.valeur}${b.items.every((x) => x.affiche.trim().endsWith("%")) ? " %" : ""}` : ""), { x: z.x + 0.25, y: z.y + 0.16, w: z.w - 0.5, h: 0.3, fontFace: POLICE, fontSize: 11, bold: true, color: C.ambreTexte, charSpacing: 1.5, margin: 0 });
  const enM = b.items.some((x) => / M /.test(x.affiche) || x.affiche.endsWith(" M"));
  const enPct = !enM && b.items.every((x) => x.affiche.trim().endsWith("%"));
  const vals = b.items.map((x) => (enM ? Math.round((x.valeur / 1e6) * 10) / 10 : Math.round(x.valeur * 10) / 10));
  const etiquettes = b.items.map((x) => (x.sous ? `${x.label}\n${x.sous}` : x.label));
  const couleurs = b.items.map((x) => (x.ton === "perte" ? "C0603C" : x.ton === "gain" ? C.gain : "2F7A58"));
  p; // le graphique est natif : il reste modifiable dans PowerPoint
  s.addChart("bar", [{ name: b.titre, labels: etiquettes, values: vals }], {
    x: z.x + 0.15, y: z.y + 0.5, w: z.w - 0.3, h: z.h - 0.62, barDir: "col", barGapWidthPct: 70,
    chartColors: couleurs, valAxisHidden: true, valGridLine: { style: "none" }, catAxisLabelColor: C.encre, catAxisLabelFontSize: 10, catAxisLabelFontFace: POLICE, catAxisLineShow: true,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, dataLabelFontBold: true, dataLabelColor: C.encre, dataLabelFontFace: POLICE,
    dataLabelFormatCode: enPct ? '0" %"' : enM ? '#,##0.0" M"' : "#,##0", showLegend: false, valAxisMinVal: Math.min(0, ...vals) * 1.15, valAxisMaxVal: Math.max(0, ...vals, b.ref?.valeur ?? 0) * 1.18 || 1,
  } as PptxGenJS.IChartOpts);
}

function frise(s: Diap, b: Extract<Bloc, { t: "frise" }>, z: Zone) {
  fondCarte(s, z);
  const lib = 3.0, rx = z.x + lib + 0.2, rw = z.w - lib - 0.45;
  const t0 = new Date(b.debut + "T12:00").getTime(), t1 = new Date(b.fin + "T12:00").getTime(), span = t1 - t0 || 1;
  const pos = (d: string) => Math.min(1, Math.max(0, (new Date(d + "T12:00").getTime() - t0) / span));
  const mois: { l: string; x: number }[] = []; const c = new Date(b.debut + "T12:00");
  while (c.getTime() < t1 && mois.length < 24) { mois.push({ l: c.toLocaleDateString("fr-FR", { month: "short" }) + (c.getMonth() === 0 || !mois.length ? ` ${String(c.getFullYear()).slice(2)}` : ""), x: pos(c.toISOString().slice(0, 10)) }); c.setMonth(c.getMonth() + 1); }
  mois.forEach((m, i) => {
    const nx = i + 1 < mois.length ? mois[i + 1].x : 1;
    s.addText(m.l, { x: rx + m.x * rw, y: z.y + 0.15, w: Math.max(0.3, (nx - m.x) * rw), h: 0.3, fontFace: POLICE, fontSize: 9, color: C.doux, margin: 0.02 });
    s.addShape("line", { x: rx + m.x * rw, y: z.y + 0.18, w: 0, h: z.h - 0.3, line: { color: "E4DCCB", width: 0.5 } });
  });
  const lh = Math.min(0.8, (z.h - 0.6) / Math.max(1, b.lignes.length));
  b.lignes.forEach((l, i) => {
    const y = z.y + 0.55 + i * lh;
    s.addText([{ text: l.label, options: { bold: true, fontSize: 13, color: C.foret, breakLine: true } }, { text: l.sous, options: { fontSize: 10, color: couleurTon(l.ton, C.doux) } }], { x: z.x + 0.25, y, w: lib, h: lh - 0.05, fontFace: POLICE, margin: 0, valign: "middle" });
    s.addShape("roundRect", { x: rx + pos(l.debut) * rw, y: y + lh / 2 - 0.13, w: Math.max(0.08, (pos(l.fin) - pos(l.debut)) * rw), h: 0.26, rectRadius: 0.13, fill: { color: l.termine ? "9FBFA8" : l.ton === "perte" ? C.perte : C.gain }, line: { color: l.termine ? "9FBFA8" : l.ton === "perte" ? C.perte : C.gain, width: 0 } });
  });
  if (b.aujourdhui >= b.debut && b.aujourdhui <= b.fin) {
    const x = rx + pos(b.aujourdhui) * rw;
    s.addShape("line", { x, y: z.y + 0.45, w: 0, h: z.h - 0.55, line: { color: C.ambre, width: 2.25 } });
    s.addText("aujourd'hui", { x: x - 0.6, y: z.y + z.h - 0.02, w: 1.2, h: 0.26, fontFace: POLICE, fontSize: 9, bold: true, color: C.ambreTexte, align: "center", margin: 0 });
  }
}

function cartes(s: Diap, b: Extract<Bloc, { t: "cartes" }>, z: Zone, sombre: boolean) {
  const n = b.items.length, cols = b.colonnes ?? Math.min(4, n), rangs = Math.ceil(n / cols), g = 0.2;
  const cw = (z.w - g * (cols - 1)) / cols, ch = (z.h - g * (rangs - 1)) / rangs;
  const { tt, tv, tp } = taillesCarte(cw);
  b.items.forEach((x, i) => {
    const cx = z.x + (i % cols) * (cw + g), cy = z.y + Math.floor(i / cols) * (ch + g), iw = cw - 0.45;
    fondCarte(s, { x: cx, y: cy, w: cw, h: ch }, sombre, x.ton === "gain" ? C.gain : x.ton === "perte" ? C.perte : x.ton === "alerte" ? C.ambre : "C9BFA8");
    let y = cy + 0.16;
    const ht = hauteur(x.titre, tt, iw);
    s.addText(x.titre, { x: cx + 0.25, y, w: iw, h: ht + 0.04, fontFace: POLICE, fontSize: tt, bold: true, color: sombre ? C.os : C.foret, margin: 0, valign: "top" });
    y += ht + 0.08;
    if (x.valeur) { const hv = hauteur(x.valeur, tv, iw, 1.1, 0.62); s.addText(x.valeur, { x: cx + 0.25, y, w: iw, h: hv + 0.04, fontFace: POLICE, fontSize: tv, bold: true, color: sombre ? C.ambre : couleurTon(x.ton, C.foret), margin: 0, valign: "top" }); y += hv + 0.08; }
    const corps = [{ text: x.texte, options: { color: sombre ? C.clair : C.texte, breakLine: !!x.detail } }, ...(x.detail ? [{ text: x.detail, options: { color: sombre ? C.os : couleurTon(x.ton), bold: true } }] : [])];
    s.addText(corps, { x: cx + 0.25, y, w: iw, h: Math.max(0.3, cy + ch - y - 0.1), fontFace: POLICE, fontSize: tp, margin: 0, valign: "top", paraSpaceAfter: 4 });
  });
}

function repartition(s: Diap, b: Extract<Bloc, { t: "repartition" }>, z: Zone) {
  s.addText(b.titre.toUpperCase(), { x: z.x, y: z.y, w: z.w, h: 0.3, fontFace: POLICE, fontSize: 11, bold: true, color: C.ambreTexte, charSpacing: 1.5, margin: 0 });
  const tot = b.items.reduce((t, x) => t + x.valeur, 0) || 1; let x = z.x;
  b.items.forEach((it) => { const w = (it.valeur / tot) * z.w; s.addShape("rect", { x, y: z.y + 0.38, w: Math.max(0.02, w - 0.02), h: 0.38, fill: { color: it.couleur.replace("#", "") }, line: { color: it.couleur.replace("#", ""), width: 0 } }); x += w; });
  const lw = z.w / b.items.length;
  b.items.forEach((it, i) => {
    s.addShape("rect", { x: z.x + i * lw, y: z.y + 0.95, w: 0.16, h: 0.16, fill: { color: it.couleur.replace("#", "") }, line: { color: "BFB6A2", width: 0.5 } });
    s.addText([{ text: it.label + "  ", options: { bold: true, color: C.encre } }, { text: it.affiche, options: { color: C.doux } }], { x: z.x + i * lw + 0.24, y: z.y + 0.88, w: lw - 0.3, h: 0.3, fontFace: POLICE, fontSize: 11, margin: 0 });
  });
}

function etapes(s: Diap, b: Extract<Bloc, { t: "etapes" }>, z: Zone) {
  const n = b.etapes.length, cw = z.w / n;
  s.addShape("line", { x: z.x + cw / 2, y: z.y + 0.27, w: z.w - cw, h: 0, line: { color: C.bord, width: 2 } });
  b.etapes.forEach((e, i) => {
    const ici = b.marques.filter((m) => m.etape === i), cx = z.x + i * cw + cw / 2;
    s.addShape("ellipse", { x: cx - 0.26, y: z.y + 0.01, w: 0.52, h: 0.52, fill: { color: ici.length ? C.foret : C.carte }, line: { color: ici.length ? C.foret : "C9BFA8", width: 2 } });
    s.addText(String(i + 1), { x: cx - 0.26, y: z.y + 0.01, w: 0.52, h: 0.52, fontFace: POLICE, fontSize: 13, bold: true, color: ici.length ? C.ambre : C.doux, align: "center", valign: "middle", margin: 0 });
    s.addText(e, { x: z.x + i * cw + 0.04, y: z.y + 0.6, w: cw - 0.08, h: 0.5, fontFace: POLICE, fontSize: 10.5, bold: true, color: C.encre, align: "center", valign: "top", margin: 0 });
    ici.forEach((m, j) => s.addText(m.label, { x: cx - 0.65, y: z.y + 1.14 + j * 0.32, w: 1.3, h: 0.28, fontFace: POLICE, fontSize: 10, bold: true, color: C.encre, fill: { color: C.ambre }, align: "center", valign: "middle", margin: 0, rectRadius: 0.14, shape: "roundRect" } as PptxGenJS.TextPropsOptions));
  });
}

function acompleter(s: Diap, b: Extract<Bloc, { t: "acompleter" }>, z: Zone) {
  s.addShape("roundRect", { x: z.x, y: z.y, w: z.w, h: z.h, rectRadius: 0.14, fill: { color: C.acFond }, line: { color: C.acBord, width: 1.5, dashType: "dash" } });
  const t: PptxGenJS.TextProps[] = [{ text: b.titre, options: { fontSize: 18, bold: true, color: C.foret, breakLine: true, paraSpaceAfter: 8 } }];
  b.champs.forEach((c) => {
    t.push({ text: c.label.toUpperCase(), options: { fontSize: 10, bold: true, color: "6B4504", breakLine: true, charSpacing: 1 } });
    t.push({ text: c.valeur?.trim() || "à compléter", options: { fontSize: 15, bold: !!c.valeur?.trim(), italic: !c.valeur?.trim(), color: c.valeur?.trim() ? C.encre : C.ambreTexte, breakLine: true, paraSpaceAfter: 10 } });
  });
  s.addText(t, { x: z.x + 0.3, y: z.y + 0.22, w: z.w - 0.6, h: z.h - 0.4, fontFace: POLICE, margin: 0, valign: "top" });
}

function texte(s: Diap, b: Extract<Bloc, { t: "texte" }>, z: Zone, sombre: boolean) {
  s.addText(b.lignes.map((l) => ({ text: l, options: { bullet: { indent: 18 }, breakLine: true, paraSpaceAfter: 6 } })), { x: z.x, y: z.y, w: z.w, h: z.h, fontFace: POLICE, fontSize: 14, color: sombre ? C.clair : C.encre, margin: 0, valign: "top" });
}

/** Hauteur naturelle d'un bloc, pour répartir la place entre les blocs d'une diapositive */
function besoin(b: Bloc, w: number): number {
  switch (b.t) {
    case "chiffres": { const cols = b.items.length === 4 ? 2 : Math.min(3, b.items.length); return Math.ceil(b.items.length / cols) * 2.0 + 0.22; }
    case "tableau": return 0.42 * (b.lignes.length + 1) + (b.note ? 0.4 : 0);
    case "repartition": return 1.25;
    case "etapes": return 1.15 + 0.32 * Math.max(1, ...b.etapes.map((_, i) => b.marques.filter((m) => m.etape === i).length));
    case "texte": return b.lignes.reduce((t, l) => t + hauteur(l, 14, w) + 0.1, 0);
    case "frise": return 0.7 + b.lignes.length * 0.72;
    case "cartes": {
      const cols = b.colonnes ?? Math.min(4, b.items.length), cw = (w - 0.2 * (cols - 1)) / cols;
      let t = 0; for (let i = 0; i < b.items.length; i += cols) t += Math.max(...b.items.slice(i, i + cols).map((x) => hauteurCarte(x, cw))) + 0.2;
      return Math.max(0.8, t - 0.2);
    }
    case "acompleter": return 0.75 + b.champs.reduce((t, c) => t + 0.32 + hauteur(c.valeur?.trim() || "à compléter", 15, w - 0.6, 1.3), 0);
    default: return 0;
  }
}

function blocs(p: PptxGenJS, s: Diap, liste: Bloc[], z: Zone, sombre: boolean) {
  const g = 0.22, fixes = liste.map((b) => besoin(b, z.w));
  const libre = Math.max(0.8, z.h - g * (liste.length - 1) - fixes.reduce((a, c) => a + c, 0));
  const nbLibres = liste.filter((_, i) => !fixes[i]).length;
  let y = z.y;
  liste.forEach((b, i) => {
    const h = Math.max(0.3, fixes[i] ? Math.min(fixes[i], z.h - (y - z.y)) : libre / Math.max(1, nbLibres));
    const zz = { x: z.x, y, w: z.w, h };
    if (b.t === "chiffres") chiffres(s, b, zz);
    else if (b.t === "tableau") tableau(s, b, zz);
    else if (b.t === "barres") barres(p, s, b, zz);
    else if (b.t === "frise") frise(s, b, zz);
    else if (b.t === "cartes") cartes(s, b, zz, sombre);
    else if (b.t === "repartition") repartition(s, b, zz);
    else if (b.t === "etapes") etapes(s, b, zz);
    else if (b.t === "acompleter") acompleter(s, b, zz);
    else if (b.t === "texte") texte(s, b, zz, sombre);
    y += h + g;
  });
}

function marque(s: Diap, pres: Presentation, x: number, y: number, t: number, sombre: boolean) {
  const data = pres.logo?.startsWith("data:") ? pres.logo.slice(5) : undefined;
  if (data) s.addImage({ data, x, y, w: t, h: t, sizing: { type: "contain", w: t, h: t } });
  else {
    s.addShape("roundRect", { x, y, w: t, h: t, rectRadius: t * 0.22, fill: { color: sombre ? C.ambre : C.foret }, line: { color: sombre ? C.ambre : C.foret, width: 0 } });
    s.addText(pres.entreprise.trim().charAt(0).toUpperCase(), { x, y, w: t, h: t, fontFace: POLICE, fontSize: t * 30, bold: true, color: sombre ? C.foret : C.ambre, align: "center", valign: "middle", margin: 0 });
  }
}

function deco(s: Diap) {
  s.addShape("ellipse", { x: 7.4, y: -1.3, w: 8.2, h: 8.2, fill: { color: C.foret, transparency: 100 }, line: { color: C.ambre, width: 1.5, transparency: 60 } });
  s.addShape("ellipse", { x: 8.23, y: -0.47, w: 6.54, h: 6.54, fill: { color: C.foret, transparency: 100 }, line: { color: C.ambre, width: 1.5, transparency: 75 } });
  s.addShape("ellipse", { x: 9.48, y: 0.78, w: 4.04, h: 4.04, fill: { color: C.ambre, transparency: 35 }, line: { color: C.ambre, width: 0, transparency: 100 } });
}

function diapo(p: PptxGenJS, pres: Presentation, d: Diapo, i: number) {
  const s = p.addSlide();
  const n = pres.diapos.length;
  if (d.mise === "couverture" || d.mise === "fin") {
    s.background = { color: C.foret };
    deco(s);
    if (d.mise === "couverture") {
      marque(s, pres, MX, 0.75, 0.62, true);
      s.addText([{ text: pres.entreprise, options: { breakLine: true } }, { text: pres.ville }], { x: MX + 0.8, y: 0.75, w: 6, h: 0.62, fontFace: POLICE, fontSize: 13, color: C.clair, margin: 0, valign: "middle" });
    }
    const y0 = d.mise === "couverture" ? 3.05 : 2.6;
    s.addText(d.surTitre.toUpperCase(), { x: MX, y: y0, w: 8.5, h: 0.35, fontFace: POLICE, fontSize: 13, bold: true, color: C.ambre, charSpacing: 2, margin: 0 });
    const ht = hauteur(d.titre, 50, 8.6, 1.05);
    s.addText(d.titre, { x: MX, y: y0 + 0.45, w: 8.6, h: ht + 0.1, fontFace: POLICE, fontSize: 50, bold: true, color: C.os, margin: 0, valign: "top", lineSpacingMultiple: 0.95 });
    let y = y0 + 0.6 + ht;
    if (d.chapo) { s.addText(d.chapo, { x: MX, y, w: 8.6, h: 0.5, fontFace: POLICE, fontSize: 16, color: C.clair, margin: 0, valign: "top" }); y += 0.65; }
    d.blocs.forEach((b) => { if (b.t === "texte") { const t = b.lignes.join(" · "); s.addText(t, d.mise === "couverture" ? { x: MX, y, w: Math.min(8.6, 0.6 + (t.length * 14 * 0.55) / 72), h: 0.42, fontFace: POLICE, fontSize: 14, bold: true, color: C.encre, fill: { color: C.ambre }, margin: [0, 10, 0, 10], valign: "middle", shape: "roundRect", rectRadius: 0.21 } as PptxGenJS.TextPropsOptions : { x: MX, y, w: 8.6, h: 0.4, fontFace: POLICE, fontSize: 13, color: C.clair, margin: 0 }); y += 0.55; } });
    if (d.mise === "couverture") {
      s.addText(`${pres.presentateur} · ${pres.fonction}`, { x: MX, y: 6.85, w: 6, h: 0.3, fontFace: POLICE, fontSize: 11, color: "A9BCB0", margin: 0 });
      s.addText("Project Performance Manager · Yapithe & Partners", { x: W - MX - 6, y: 6.85, w: 6, h: 0.3, fontFace: POLICE, fontSize: 11, color: "A9BCB0", align: "right", margin: 0 });
    }
    s.addNotes(d.notes);
    return;
  }
  const sombre = d.mise === "sombre";
  s.background = { color: sombre ? C.foret : C.os };
  s.addText(d.surTitre.toUpperCase(), { x: MX, y: 0.6, w: W - 2 * MX, h: 0.3, fontFace: POLICE, fontSize: 12, bold: true, color: sombre ? C.ambre : C.ambreTexte, charSpacing: 2, margin: 0 });
  const ht = hauteur(d.titre, 30, W - 2 * MX, 1.1);
  s.addText(d.titre, { x: MX, y: 0.94, w: W - 2 * MX, h: ht + 0.08, fontFace: POLICE, fontSize: 30, bold: true, color: sombre ? C.os : C.foret, margin: 0, valign: "top" });
  let y = 0.98 + ht + 0.12;
  if (d.chapo) { const hc = hauteur(d.chapo, 14, W - 2 * MX, 1.3); s.addText(d.chapo, { x: MX, y, w: W - 2 * MX, h: hc + 0.05, fontFace: POLICE, fontSize: 14, color: sombre ? C.clair : C.texte, margin: 0, valign: "top" }); y += hc + 0.1; }
  y += 0.18;
  const zone: Zone = { x: MX, y, w: W - 2 * MX, h: 6.72 - y };
  if (d.colonnes && d.blocs.length > 1) {
    const wg = (zone.w - 0.3) * 0.6;
    blocs(p, s, [d.blocs[0]], { ...zone, w: wg }, sombre);
    blocs(p, s, d.blocs.slice(1), { x: zone.x + wg + 0.3, y: zone.y, w: zone.w - wg - 0.3, h: zone.h }, sombre);
  } else blocs(p, s, d.blocs, zone, sombre);
  // pied
  marque(s, pres, MX, 6.93, 0.28, sombre);
  s.addText(`${pres.entreprise} · ${pres.titre}`, { x: MX + 0.38, y: 6.93, w: 8, h: 0.28, fontFace: POLICE, fontSize: 10, color: sombre ? "A9BCB0" : C.doux, margin: 0, valign: "middle" });
  s.addText(`${pres.date} · ${i + 1} / ${n}`, { x: W - MX - 4, y: 6.93, w: 4, h: 0.28, fontFace: POLICE, fontSize: 10, color: sombre ? "A9BCB0" : C.doux, margin: 0, align: "right", valign: "middle" });
  s.addNotes(d.notes);
}

export async function exporterPptx(pres: Presentation): Promise<Blob> {
  const p = new PptxGenJS();
  p.layout = "LAYOUT_WIDE";
  p.author = pres.presentateur; p.company = pres.entreprise; p.title = `${pres.titre} - ${pres.entreprise}`; p.subject = "Présentation générée par Project Performance Manager";
  p.theme = { headFontFace: POLICE, bodyFontFace: POLICE };
  pres.diapos.forEach((d, i) => diapo(p, pres, d, i));
  return (await p.write({ outputType: "blob" })) as Blob;
}
