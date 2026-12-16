// Moissonneuse-batteuse en 3D (three.js), construite par géométrie : plateau tournant au milieu d'un champ de blé.
// Pas de modèle externe à charger : tout est dessiné ici, donc l'application reste un seul fichier.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const JAUNE = 0xe8ad1f, NOIR = 0x26292d, PNEU = 0x1a1b1d, JANTE = 0xb7bcc2, ACIER = 0x6d737a;

function materiaux() {
  return {
    jaune: new THREE.MeshPhysicalMaterial({ color: JAUNE, roughness: 0.38, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    noir: new THREE.MeshStandardMaterial({ color: NOIR, roughness: 0.55, metalness: 0.2 }),
    pneu: new THREE.MeshStandardMaterial({ color: PNEU, roughness: 0.92, metalness: 0 }),
    jante: new THREE.MeshStandardMaterial({ color: JANTE, roughness: 0.35, metalness: 0.6 }),
    acier: new THREE.MeshStandardMaterial({ color: ACIER, roughness: 0.4, metalness: 0.7 }),
    vitre: new THREE.MeshPhysicalMaterial({ color: 0x9fc4d8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.38, clearcoat: 1 }),
    feu: new THREE.MeshStandardMaterial({ color: 0xff8a1d, emissive: 0xff7a00, emissiveIntensity: 1.6 }),
    blanc: new THREE.MeshStandardMaterial({ color: 0xf1f1ee, emissive: 0xfff4d6, emissiveIntensity: 0.9 }),
  };
}
type Mat = ReturnType<typeof materiaux>;

const boite = (l: number, h: number, w: number, m: THREE.Material, r = 0.08) =>
  new THREE.Mesh(r > 0 ? new RoundedBoxGeometry(l, h, w, 3, r) : new THREE.BoxGeometry(l, h, w), m);
function place<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rz = 0, ry = 0): T { o.position.set(x, y, z); o.rotation.set(0, ry, rz); return o; }

/** Prisme : un profil dessiné dans le plan x-y, extrudé sur la largeur z (centré) */
function prisme(points: [number, number][], largeur: number, m: THREE.Material, biseau = 0.04) {
  const f = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(f, { depth: largeur, bevelEnabled: biseau > 0, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 2 });
  g.translate(0, 0, -largeur / 2);
  return new THREE.Mesh(g, m);
}

/** Roue agricole : pneu, crampons en chevron, jante et moyeu */
function roue(rayon: number, largeur: number, m: Mat) {
  const g = new THREE.Group();
  const pneu = new THREE.Mesh(new THREE.CylinderGeometry(rayon * 0.93, rayon * 0.93, largeur, 48), m.pneu);
  pneu.rotation.x = Math.PI / 2;
  const flanc = new THREE.Mesh(new THREE.TorusGeometry(rayon * 0.86, largeur * 0.2, 12, 48), m.pneu);
  const flanc2 = flanc.clone(); flanc.position.z = largeur * 0.36; flanc2.position.z = -largeur * 0.36;
  const crampons: THREE.BufferGeometry[] = [];
  const n = Math.round(rayon * 30);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const cote of [-1, 1]) {
      const b = new THREE.BoxGeometry(rayon * 0.13, rayon * 0.1, largeur * 0.46);
      const mat = new THREE.Matrix4().makeRotationZ(a)
        .multiply(new THREE.Matrix4().makeTranslation(0, rayon * 0.95, cote * largeur * 0.23))
        .multiply(new THREE.Matrix4().makeRotationY(cote * 0.38));
      b.applyMatrix4(mat); crampons.push(b);
    }
  }
  const cr = new THREE.Mesh(mergeGeometries(crampons), m.pneu);
  const jante = new THREE.Mesh(new THREE.CylinderGeometry(rayon * 0.6, rayon * 0.6, largeur * 0.82, 36), m.jante);
  jante.rotation.x = Math.PI / 2;
  const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(rayon * 0.22, rayon * 0.26, largeur * 0.95, 16), m.acier);
  moyeu.rotation.x = Math.PI / 2;
  const ecrous: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const e = new THREE.CylinderGeometry(rayon * 0.035, rayon * 0.035, largeur * 0.98, 8);
    e.rotateX(Math.PI / 2); e.translate(Math.cos(a) * rayon * 0.34, Math.sin(a) * rayon * 0.34, 0); ecrous.push(e);
  }
  g.add(pneu, flanc, flanc2, cr, jante, moyeu, new THREE.Mesh(mergeGeometries(ecrous), m.noir));
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

/** Rabatteur : croisillons à six bras et barres de rabat ; il tourne pendant l'animation */
function rabatteur(largeur: number, m: Mat) {
  const g = new THREE.Group();
  const axe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, largeur, 16), m.noir);
  axe.rotation.x = Math.PI / 2; g.add(axe);
  const R = 0.78, bras = 6;
  for (const z of [-largeur * 0.46, -largeur * 0.16, largeur * 0.16, largeur * 0.46]) {
    for (let i = 0; i < bras; i++) {
      const a = (i / bras) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, R, 0.05), m.noir);
      b.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, z); b.rotation.z = a - Math.PI / 2; g.add(b);
    }
  }
  for (let i = 0; i < bras; i++) {
    const a = (i / bras) * Math.PI * 2;
    const barre = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, largeur * 0.96, 8), m.noir);
    barre.rotation.x = Math.PI / 2; barre.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); g.add(barre);
    // dents de rabat
    const dents: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 18; k++) {
      const d = new THREE.CylinderGeometry(0.012, 0.012, 0.26, 4);
      d.translate(0, -0.13, 0); d.rotateZ(a - Math.PI / 2 + 0.35); d.translate(Math.cos(a) * R, Math.sin(a) * R, -largeur * 0.45 + (k / 17) * largeur * 0.9); dents.push(d);
    }
    g.add(new THREE.Mesh(mergeGeometries(dents), m.acier));
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

/** La moissonneuse complète. L'avant (barre de coupe) est vers +x. */
export function construireMoissonneuse(m: Mat) {
  const mo = new THREE.Group();
  const add = (...o: THREE.Object3D[]) => o.forEach((x) => mo.add(x));
  // Caisse principale, capot moteur, trémie à grain
  add(place(boite(5.3, 2.05, 2.75, m.jaune, 0.22), -0.25, 1.95, 0));
  add(place(boite(3.7, 0.95, 2.6, m.jaune, 0.2), -0.95, 3.35, 0));
  const tremie = new THREE.Group();
  tremie.add(place(prisme([[-1.6, 0], [1.6, 0], [1.85, 0.78], [-1.85, 0.78]], 2.95, m.noir, 0.05), -0.95, 3.78, 0));
  tremie.add(place(boite(3.9, 0.08, 3.08, m.noir, 0), -0.95, 4.62, 0));
  add(tremie);
  // Bandeau noir en diagonale sur les deux flancs
  for (const s of [-1, 1]) {
    const bande = prisme([[-2.6, 1.15], [1.2, 2.45], [1.9, 2.45], [-2.0, 1.15]], 0.03, m.noir, 0);
    bande.position.z = s * 1.395; add(bande);
    const bande2 = prisme([[-2.6, 2.55], [-0.2, 2.75], [-0.1, 2.9], [-2.6, 2.75]], 0.03, m.noir, 0);
    bande2.position.z = s * 1.395; add(bande2);
  }
  // Cabine : vitrage, montants, toit jaune, gyrophare
  const cab = new THREE.Group();
  cab.add(place(boite(1.75, 1.55, 1.95, m.vitre, 0.06), 0, 0.78, 0));
  for (const [x, z] of [[0.86, 0.96], [0.86, -0.96], [-0.86, 0.96], [-0.86, -0.96]]) cab.add(place(boite(0.08, 1.6, 0.08, m.noir, 0), x, 0.8, z));
  cab.add(place(boite(2.15, 0.3, 2.25, m.jaune, 0.1), 0.05, 1.68, 0));
  cab.add(place(boite(1.9, 0.14, 2.05, m.noir, 0.05), 0.05, 1.88, 0));
  cab.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 16), m.feu), -0.6, 2.02, 0.7));
  for (const z of [-0.55, 0.55]) cab.add(place(boite(0.06, 0.12, 0.3, m.blanc, 0), 1.12, 1.62, z));
  for (const s of [-1, 1]) { // rétroviseurs
    cab.add(place(boite(0.5, 0.04, 0.04, m.noir, 0), 0.75, 1.35, s * 1.2, 0, s * 0.5));
    cab.add(place(boite(0.05, 0.36, 0.22, m.noir, 0.02), 1.0, 1.2, s * 1.42));
  }
  cab.position.set(1.65, 2.95, -0.05); add(cab);
  // Plateforme, garde-corps et échelle (côté gauche)
  add(place(boite(1.0, 0.08, 2.6, m.noir, 0), 2.75, 2.95, 0));
  for (const z of [-1.28, 1.28]) add(place(boite(1.0, 0.05, 0.05, m.noir, 0), 2.75, 3.75, z));
  for (const [x, z] of [[3.22, -1.28], [3.22, 1.28], [2.3, -1.28], [2.3, 1.28]]) add(place(boite(0.05, 0.8, 0.05, m.noir, 0), x, 3.35, z));
  const echelle = new THREE.Group();
  for (const dz of [-0.22, 0.22]) echelle.add(place(boite(0.05, 2.5, 0.05, m.noir, 0), 0, 0, dz));
  for (let i = 0; i < 7; i++) echelle.add(place(boite(0.05, 0.04, 0.44, m.acier, 0), 0, -1.1 + i * 0.36, 0));
  echelle.position.set(2.55, 1.75, -1.45); echelle.rotation.x = 0; echelle.rotation.z = -0.12; add(echelle);
  // Calandre arrière, éparpilleur de paille, feux
  const moteur = new THREE.Group();
  moteur.add(place(boite(0.25, 1.1, 2.3, m.noir, 0.06), -2.95, 3.05, 0));
  for (let i = 0; i < 6; i++) moteur.add(place(boite(0.04, 0.05, 2.1, m.acier, 0), -3.08, 2.65 + i * 0.16, 0));
  moteur.add(place(boite(0.9, 0.85, 2.5, m.noir, 0.12), -3.05, 1.45, 0));
  for (const z of [-1.2, 1.2]) moteur.add(place(boite(0.06, 0.18, 0.16, m.feu, 0), -2.92, 2.35, z));
  add(moteur);
  tremie.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.9, 16), m.noir), -1.9, 5.0, -0.9));
  // Vis de déchargement repliée le long du toit
  const vis = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5.0, 20), m.noir);
  tube.rotation.z = Math.PI / 2 - 0.04; tube.position.set(0.3, 4.6, 1.62); vis.add(tube);
  vis.add(place(boite(0.45, 0.3, 0.3, m.noir, 0.05), 2.85, 4.48, 1.62, 0.3));
  vis.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 16), m.noir), -2.0, 4.05, 1.62));
  add(vis);
  // Convoyeur incliné vers la barre de coupe
  add(place(boite(1.9, 0.95, 1.45, m.jaune, 0.1), 2.95, 1.25, 0, -0.42));
  // Barre de coupe : fond, dos incliné, lèvre, diviseurs, vis d'alimentation, rabatteur
  const coupe = new THREE.Group();
  const L = 7.2;
  coupe.add(place(boite(1.35, 0.12, L, m.jaune, 0.04), 0.1, 0.0, 0));
  coupe.add(place(boite(0.14, 1.05, L, m.jaune, 0.05), -0.6, 0.48, 0, 0.18));
  coupe.add(place(boite(0.22, 0.1, L + 0.1, m.noir, 0.03), 0.82, -0.02, 0));
  const doigts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 70; i++) { const d = new THREE.ConeGeometry(0.035, 0.22, 4); d.rotateZ(-Math.PI / 2); d.translate(0.98, -0.02, -L / 2 + 0.1 + (i / 69) * (L - 0.2)); doigts.push(d); }
  coupe.add(new THREE.Mesh(mergeGeometries(doigts), m.acier));
  for (const s of [-1, 1]) {
    const div = prisme([[-0.7, -0.05], [0.9, -0.05], [1.35, 0.05], [0.3, 0.9], [-0.7, 1.05]], 0.12, m.jaune, 0.03);
    div.position.z = s * (L / 2 + 0.02); coupe.add(div);
    const bras = boite(1.6, 0.14, 0.14, m.jaune, 0.04); place(bras, 0.05, 1.12, s * (L / 2 - 0.2), -0.28); coupe.add(bras);
  }
  const visAlim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, L - 0.4, 24), m.jaune);
  visAlim.rotation.x = Math.PI / 2; visAlim.position.set(-0.25, 0.32, 0); coupe.add(visAlim);
  const spire: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 160; i++) { const t = i / 159; const a = t * Math.PI * 28; const b = new THREE.BoxGeometry(0.06, 0.05, 0.05); b.translate(Math.cos(a) * 0.3, Math.sin(a) * 0.3, -L / 2 + 0.25 + t * (L - 0.5)); spire.push(b); }
  const sp = new THREE.Mesh(mergeGeometries(spire), m.acier); sp.position.set(-0.25, 0.32, 0); coupe.add(sp);
  const rab = rabatteur(L - 0.5, m); rab.position.set(0.55, 1.45, 0); coupe.add(rab);
  coupe.position.set(4.25, 0.42, 0); add(coupe);
  // Roues : grandes à l'avant, directrices à l'arrière
  const roues: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const av = roue(1.0, 0.78, m); av.position.set(1.15, 1.0, s * 1.83); roues.push(av); add(av);
    const ar = roue(0.62, 0.48, m); ar.position.set(-2.25, 0.62, s * 1.55); roues.push(ar); add(ar);
  }
  mo.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  mo.position.x = -0.7; // centre visuel sur le plateau
  // Vue éclatée : chaque pièce s'écarte de sa place (repère de la machine, mètres) ; ancre = point où l'on accroche l'étiquette
  type Piece = { id: string; o: THREE.Object3D; ecart: THREE.Vector3; ancre: THREE.Vector3 };
  const parties = ([
    { id: "coupe", o: coupe, ecart: new THREE.Vector3(2.5, -0.05, 0), ancre: new THREE.Vector3(0.6, 1.2, -2.6) },
    { id: "cabine", o: cab, ecart: new THREE.Vector3(0.5, 2.1, 0), ancre: new THREE.Vector3(0.1, 2.0, 0) },
    { id: "tremie", o: tremie, ecart: new THREE.Vector3(-0.3, 3.1, 0), ancre: new THREE.Vector3(-0.95, 4.8, 0) },
    { id: "vis", o: vis, ecart: new THREE.Vector3(0.3, 2.4, 1.8), ancre: new THREE.Vector3(1.8, 4.6, 1.62) },
    { id: "moteur", o: moteur, ecart: new THREE.Vector3(-2.0, 0.3, 0), ancre: new THREE.Vector3(-3.1, 2.4, 0) },
    ...roues.map((r, k) => ({ id: k % 2 === 0 ? "roue-av" : "roue-ar", o: r as THREE.Object3D, ecart: new THREE.Vector3(0, 0, Math.sign(r.position.z) * (k % 2 === 0 ? 1.8 : 1.5)), ancre: new THREE.Vector3(0, 0, 0) })),
  ] as Piece[]).map((x) => ({ ...x, base: x.o.position.clone() }));
  const eclater = (t: number) => { for (const x of parties) x.o.position.copy(x.base).addScaledVector(x.ecart, t); };
  return { mo, rabatteur: rab, roues, parties, eclater };
}

/** Champ de blé : instances ondulant au vent (déformation dans le shader). zones : [rayon int, rayon ext, angle centre, demi-ouverture, nombre] */
function champ(zones: [number, number, number, number, number][], hauteur = 1, teinte = 0.115) {
  const tige = new THREE.CylinderGeometry(0.012, 0.02, 1.0, 4); tige.translate(0, 0.5, 0);
  const epi = new THREE.SphereGeometry(0.038, 5, 4); epi.scale(0.8, 2.6, 0.8); epi.translate(0, 1.06, 0);
  const geo = mergeGeometries([tige, epi]);
  const temps = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTemps = temps;
    s.vertexShader = "uniform float uTemps;\n" + s.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nfloat ph = instanceMatrix[3].x * 0.55 + instanceMatrix[3].z * 0.4;\ntransformed.x += sin(uTemps * 1.5 + ph) * 0.09 * transformed.y * transformed.y;\ntransformed.z += cos(uTemps * 1.1 + ph) * 0.05 * transformed.y * transformed.y;");
  };
  const n = zones.reduce((t, z) => t + z[4], 0);
  const im = new THREE.InstancedMesh(geo, mat, n);
  const o = new THREE.Object3D(), c = new THREE.Color();
  let i = 0;
  for (const [rInt, rExt, centre, ouv, nb] of zones) for (let k = 0; k < nb; k++, i++) {
    const a = ouv >= Math.PI ? Math.random() * Math.PI * 2 : centre + (Math.random() * 2 - 1) * ouv;
    const r = Math.sqrt(rInt * rInt + Math.random() * (rExt * rExt - rInt * rInt));
    o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    o.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI, (Math.random() - 0.5) * 0.25);
    const h = (0.75 + Math.random() * 0.45) * hauteur; o.scale.set(1, h, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    im.setColorAt(i, c.setHSL(teinte + Math.random() * 0.025, 0.7 + Math.random() * 0.2, 0.3 + Math.random() * 0.12));
  }
  im.receiveShadow = true;
  return { im, temps };
}

/** Texture de sol (paille et terre) dessinée à la volée */
function textureSol() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#b88d4c"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const l = 40 + Math.random() * 25;
    g.strokeStyle = `hsl(${36 + Math.random() * 10} ${45 + Math.random() * 25}% ${l}%)`; g.lineWidth = 0.8 + Math.random() * 1.4;
    const x = Math.random() * 256, y = Math.random() * 256, a = -Math.PI / 2 + (Math.random() - 0.5) * 0.9, len = 4 + Math.random() * 10;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export interface Scene3D { activer(actif: boolean): void; intro(): void; detruire(): void; redimensionner(): void }
/** Pilotage par la page (accueil) : vue éclatée 0..1, bande horizontale visible [gauche, droite] en fraction, angle imposé ou rotation libre */
export interface PilotePage { eclate: number; cadre: [number, number]; rotation: number | null }
export interface Etiquette { id: string; x: number; y: number; profondeur: number }

/** Monte la scène dans un canvas. marges : part de la hauteur occupée en haut (pastille) et en bas (texte posé par-dessus). */
export function monterMoissonneuse(canvas: HTMLCanvasElement, o: { marges?: () => { haut: number; bas: number }; gsap?: typeof import("gsap").gsap; piloter?: () => PilotePage; etiquettes?: (e: Etiquette[]) => void; ratioMax?: number } = {}): Scene3D {
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, o.ratioMax ?? 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap a été retiré de three.js
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env; scene.environmentIntensity = 0.4;
  const brume = new THREE.Fog(0xf0caa0, 30, 80); scene.fog = brume;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400);
  scene.add(new THREE.HemisphereLight(0xffe6c8, 0x6b5a3c, 0.75));
  const soleil = new THREE.DirectionalLight(0xffd2a0, 2.3);
  soleil.position.set(9, 13, 7); soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048); Object.assign(soleil.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 }); soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.02;
  scene.add(soleil);
  const contre = new THREE.DirectionalLight(0xb9cff0, 0.9); contre.position.set(-10, 6, -8); scene.add(contre);

  const m = materiaux();
  const plateau = new THREE.Group(); scene.add(plateau);
  // Sol moissonné (chaumes) et anneau du plateau
  const tex = textureSol(); const texSol = tex.clone(); texSol.repeat.set(6, 6); tex.repeat.set(160, 160);
  const sol = new THREE.Mesh(new THREE.CircleGeometry(7.2, 96), new THREE.MeshStandardMaterial({ color: 0xe3c58c, map: texSol, roughness: 0.95 }));
  sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; plateau.add(sol);
  const anneau = new THREE.Mesh(new THREE.RingGeometry(7.05, 7.2, 96), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0.15, roughness: 0.6, transparent: true, opacity: 0.35 }));
  anneau.rotation.x = -Math.PI / 2; anneau.position.y = 0.01; plateau.add(anneau);
  const chaumes = champ([[0.6, 7.0, 0, Math.PI, 1300]], 0.16, 0.12); plateau.add(chaumes.im); // chaumes courtes après le passage
  const { mo, rabatteur: rab, parties, eclater } = construireMoissonneuse(m);
  let eclat = 0, cadre: [number, number] = [0, 1];
  plateau.add(mo);
  const q = Math.min(1, Math.max(0.45, (canvas.clientWidth * canvas.clientHeight) / (560 * 850)));
  const bles = champ([[7.8, 18, 0, Math.PI, Math.round(3000 * q)], [18, 34, 0.75, 0.5, Math.round(5000 * q)]]); scene.add(bles.im);
  const ciel = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { haut: { value: new THREE.Color(0x5f7aa3) }, milieu: { value: new THREE.Color(0xc9a3b4) }, horizon: { value: new THREE.Color(0xf0caa0) }, soleil: { value: new THREE.Vector3(-0.55, 0.06, -0.83).normalize() } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 haut; uniform vec3 milieu; uniform vec3 horizon; uniform vec3 soleil; varying vec3 vP; void main(){ float y = max(vP.y, 0.0); vec3 c = mix(horizon, milieu, smoothstep(0.0, 0.12, y)); c = mix(c, haut, smoothstep(0.1, 0.45, y)); float s = max(dot(normalize(vP), soleil), 0.0); c += vec3(1.0, 0.82, 0.55) * (pow(s, 900.0) * 1.2 + pow(s, 24.0) * 0.28) * smoothstep(0.0, 0.05, y); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}",
  }));
  scene.add(ciel);
  const terre = new THREE.Mesh(new THREE.CircleGeometry(250, 64), new THREE.MeshStandardMaterial({ color: 0xd8b77a, map: tex, roughness: 1 }));
  terre.rotation.x = -Math.PI / 2; terre.position.y = -0.02; terre.receiveShadow = true; scene.add(terre);

  const cible = new THREE.Vector3(0, 1.9, 0);
  let distance = 26; const hauteur = 0.13; // caméra presque à hauteur d'homme : l'horizon reste visible
  const etat = { rot: -0.05, vitesse: reduit ? 0 : 0.22, elan: 0, actif: false, zoom: 1 };
  const placerCamera = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const asp = w / h;
    camera.aspect = asp;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2, hf = Math.atan(Math.tan(vf) * asp * Math.max(0.2, cadre[1] - cadre[0]));
    // bande libre entre la pastille (en haut) et le texte (en bas), en fraction de la hauteur
    const { haut, bas } = o.marges?.() ?? { haut: 0.12, bas: 0.3 };
    const bande = Math.max(0.3, 1 - haut - bas);
    // demi-hauteur visible (m) : la machine qui tourne (rayon ~6,2 m) tient en largeur, sa hauteur (5,3 m) dans la bande
    const H = Math.max((6.2 / Math.tan(hf)) * Math.tan(vf), 5.3 / (2 * 0.9 * bande)) * (1 + 0.75 * eclat);
    distance = H / Math.tan(vf);
    const d = distance * etat.zoom;
    camera.position.set(Math.cos(0.75) * d * Math.cos(hauteur), cible.y + d * Math.sin(hauteur), Math.sin(0.75) * d * Math.cos(hauteur));
    camera.lookAt(cible);
    brume.near = d + 6; brume.far = d * 2.2 + 30;
    // la machine est centrée dans la bande libre : décalage de la projection
    const t = haut + bande / 2 + 0.375 / H;
    camera.setViewOffset(w, h, (0.5 - (cadre[0] + cadre[1]) / 2) * w, (0.5 - t - 0.06 * eclat) * h, w, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  const redimensionner = () => { placerCamera(); if (!etat.actif) renderer.render(scene, camera); };
  const ro = new ResizeObserver(redimensionner); ro.observe(canvas);

  // Glisser pour faire tourner (souris et doigt), avec inertie
  let tire: { x: number; t: number } | null = null;
  const bas = (e: PointerEvent) => { tire = { x: e.clientX, t: performance.now() }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; };
  const bouge = (e: PointerEvent) => {
    if (!tire) return;
    const dx = e.clientX - tire.x, dt = Math.max(1, performance.now() - tire.t);
    etat.rot += dx * 0.008; etat.elan = (dx * 0.008) / (dt / 1000) * 0.35; tire = { x: e.clientX, t: performance.now() };
    if (!etat.actif) { plateau.rotation.y = etat.rot; renderer.render(scene, camera); }
  };
  const haut = () => { tire = null; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerdown", bas); canvas.addEventListener("pointermove", bouge);
  canvas.addEventListener("pointerup", haut); canvas.addEventListener("pointercancel", haut);
  canvas.style.cursor = "grab"; canvas.style.touchAction = "pan-y";

  // THREE.Clock est déprécié : THREE.Timer, mis à jour à chaque image et mis en pause quand l'onglet est caché
  const horloge = new THREE.Timer(); horloge.connect(document);
  let tps = 0;
  const image = (t?: number) => {
    horloge.update(t);
    const dt = Math.min(horloge.getDelta(), 0.05); tps += dt;
    const pg = o.piloter?.();
    if (pg) {
      eclat += (pg.eclate - eclat) * Math.min(1, dt * (reduit ? 60 : 5));
      eclater(eclat);
      cadre = [cadre[0] + (pg.cadre[0] - cadre[0]) * Math.min(1, dt * 8), cadre[1] + (pg.cadre[1] - cadre[1]) * Math.min(1, dt * 8)];
      if (pg.rotation !== null && !tire) {
        let d = pg.rotation - etat.rot; d = Math.atan2(Math.sin(d), Math.cos(d));
        etat.rot += d * Math.min(1, dt * 2.4); etat.elan = 0;
      }
    }
    if (!tire && !(pg && pg.rotation !== null)) { etat.rot += (etat.vitesse + etat.elan) * dt; etat.elan *= Math.pow(0.04, dt); }
    plateau.rotation.y = etat.rot;
    if (!reduit) { rab.rotation.z -= dt * 2.1; bles.temps.value = tps; chaumes.temps.value = tps * 0.3; }
    placerCamera();
    renderer.render(scene, camera);
    if (o.etiquettes) {
      const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3();
      o.etiquettes(parties.map((x) => { x.o.updateWorldMatrix(true, false); v.copy(x.ancre).applyMatrix4(x.o.matrixWorld).project(camera); return { id: x.id, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, profondeur: v.z }; }));
    }
  };
  placerCamera(); plateau.rotation.y = etat.rot; renderer.render(scene, camera);

  return {
    activer(actif) {
      if (actif === etat.actif) return;
      etat.actif = actif;
      if (actif) { horloge.update(); renderer.setAnimationLoop(image); } else renderer.setAnimationLoop(null);
    },
    intro() {
      const g = o.gsap;
      if (!g || reduit) return;
      g.fromTo(etat, { zoom: 1.45 }, { zoom: 1, duration: 2.2, ease: "power3.out" });
      g.fromTo(mo.position, { y: -0.35 }, { y: 0, duration: 1.4, ease: "power2.out" });
      g.fromTo(etat, { elan: 2.6 }, { elan: 0, duration: 2.4, ease: "power2.out" });
    },
    redimensionner,
    detruire() {
      renderer.setAnimationLoop(null); ro.disconnect();
      canvas.removeEventListener("pointerdown", bas); canvas.removeEventListener("pointermove", bouge);
      canvas.removeEventListener("pointerup", haut); canvas.removeEventListener("pointercancel", haut);
      scene.traverse((x) => { const me = x as THREE.Mesh; if (me.isMesh) { me.geometry.dispose(); (Array.isArray(me.material) ? me.material : [me.material]).forEach((t) => t.dispose()); } });
      env.dispose(); pmrem.dispose(); renderer.dispose(); horloge.dispose();
    },
  };
}
