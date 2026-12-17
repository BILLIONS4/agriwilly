// Grue en origami en 3D : l'icône de l'assistant. Papier blanc à facettes, plis marqués,
// rotation lente et battement d'ailes. Chargée à la demande (three.js).
import * as THREE from "three";

type V = [number, number, number];
const tri = (pos: number[], a: V, b: V, c: V) => pos.push(...a, ...b, ...c);

function geometrie(faces: [V, V, V][]) {
  const pos: number[] = [];
  faces.forEach(([a, b, c]) => tri(pos, a, b, c));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Corps, cou, tête et queue (x : vers l'avant, y : vers le haut, z : sur le côté) */
function corps() {
  const F: V = [0.5, 0.15, 0], B: V = [-0.5, 0.15, 0], G: V = [0, 0.24, 0.24], D: V = [0, 0.24, -0.24], Bas: V = [0, -0.34, 0], H: V = [0, 0.3, 0];
  const e = 0.028; // épaisseur du papier plié
  const pli = (a: [number, number], b: [number, number], pointe: V): [V, V, V][] => {
    const a1: V = [a[0], a[1], e], a2: V = [a[0], a[1], -e], b1: V = [b[0], b[1], e], b2: V = [b[0], b[1], -e];
    return [[a1, b1, pointe], [a2, pointe, b2], [a1, pointe, a2], [b1, b2, pointe]];
  };
  // cou et queue : deux pointes plates dans le plan vertical, comme une vraie grue pliée
  const cou = pli([0.1, -0.24], [0.46, 0.15], [1.08, 0.96, 0]);
  const queue = pli([-0.1, -0.24], [-0.46, 0.15], [-1.12, 0.9, 0]);
  // tête repliée vers l'avant et le bas
  const nt: V = [1.08, 0.96, 0], tb: V = [1.32, 0.74, 0], h1: V = [0.99, 0.84, 0.022], h2: V = [0.99, 0.84, -0.022];
  return geometrie([
    [F, G, Bas], [G, B, Bas], [F, Bas, D], [D, Bas, B],
    [F, H, G], [H, B, G], [F, D, H], [H, D, B],
    ...cou, ...queue,
    [nt, h1, tb], [nt, tb, h2], [h1, h2, tb],
  ]);
}

/** Aile gauche (z positif) ; la droite est son miroir. Pli central pour l'effet papier. */
function aile(signe: 1 | -1) {
  const z = (v: V): V => [v[0], v[1], v[2] * signe];
  const r1 = z([0.38, 0, 0.03]), r2 = z([-0.38, 0, 0.03]), pli = z([-0.02, 0.2, 0.56]), bout = z([-0.24, 0.78, 1.1]);
  const faces: [V, V, V][] = [[r1, pli, bout], [pli, r2, bout], [r1, r2, pli]];
  return geometrie(signe === 1 ? faces : faces.map(([a, b, c]) => [a, c, b]));
}

export interface Grue { detruire: () => void; vitesse: (v: number) => void }

export function monterGrue(canvas: HTMLCanvasElement, opts: { traits?: boolean; animer?: boolean; pose?: { y: number; ailes: number }; recul?: number; vol?: boolean; chaud?: boolean } = {}): Grue | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" }); } catch { return null; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  const rc = opts.recul ?? 1;
  camera.position.set(1.48 * rc, 1.26 * rc, 2.95 * rc);
  camera.lookAt(0.05, 0.3, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c7d6, 2.1));
  const soleil = new THREE.DirectionalLight(0xffffff, 1.9); soleil.position.set(1.2, 3.2, 2.6); scene.add(soleil);
  const contre = new THREE.DirectionalLight(opts.chaud ? 0xffb47a : 0xe4ecf4, opts.chaud ? 1.6 : 0.9); contre.position.set(-2.5, 1, -2); scene.add(contre);

  const papier = new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.9, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  const trait = new THREE.LineBasicMaterial({ color: 0x7f93ab, transparent: true, opacity: 0.55 });
  const grue = new THREE.Group();
  const habiller = (g: THREE.BufferGeometry) => {
    const m = new THREE.Group();
    m.add(new THREE.Mesh(g, papier));
    if (opts.traits) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 1), trait));
    return m;
  };
  grue.add(habiller(corps()));
  const ailes = ([1, -1] as const).map((sg) => {
    const pivot = new THREE.Group(); pivot.position.set(0, 0.22, 0.04 * sg);
    pivot.add(habiller(aile(sg)));
    grue.add(pivot);
    return { pivot, sg };
  });
  grue.rotation.set(0.04, -0.3, 0);
  scene.add(grue);

  const taille = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  taille();
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(taille) : null; ro?.observe(canvas);

  let v = 1, t = 0, dernier = performance.now(), raf = 0, visible = true;
  const dessiner = () => {
    if (opts.vol) {
      // en vol : tour complet lent, roulis et tangage légers, battement d'ailes ample
      grue.rotation.set(0.04 + Math.sin(t * 0.9) * 0.06, -0.6 + t * 0.55, Math.sin(t * 1.1) * 0.1);
      grue.position.y = Math.sin(t * 1.6) * 0.07;
      ailes.forEach(({ pivot, sg }) => { pivot.rotation.x = sg * (-0.1 + Math.sin(t * 3.2) * 0.38); });
      renderer.render(scene, camera);
      return;
    }
    grue.rotation.y = opts.pose ? opts.pose.y : -0.3 + Math.sin(t * 0.45) * 0.5;
    grue.position.y = opts.pose ? 0 : Math.sin(t * 1.3) * 0.04;
    ailes.forEach(({ pivot, sg }) => { pivot.rotation.x = sg * (opts.pose ? opts.pose.ailes : -0.05 + Math.sin(t * 2.2) * 0.22); });
    renderer.render(scene, camera);
  };
  const boucle = (now: number) => {
    const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now; t += dt * v;
    dessiner();
    raf = visible ? requestAnimationFrame(boucle) : 0;
  };
  const animer = opts.animer !== false && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => {
    visible = e.isIntersecting && !document.hidden;
    if (visible && animer && !raf) { dernier = performance.now(); raf = requestAnimationFrame(boucle); }
  }) : null;
  if (animer) { io?.observe(canvas); raf = requestAnimationFrame(boucle); } else { t = 0.9; dessiner(); }

  return {
    vitesse: (x) => { v = x; },
    detruire: () => {
      cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
      papier.dispose(); trait.dispose(); renderer.dispose();
    },
  };
}
