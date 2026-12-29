import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Cat, Kind } from '../sim/data';

const FILES = {
  home: ['bed_single_A', 'bed_single_B', 'cabinet_medium', 'cabinet_medium_decorated', 'cabinet_small_decorated', 'couch_pillows', 'armchair_pillows', 'lamp_standing', 'cactus_medium_A', 'cactus_medium_B', 'table_low', 'table_small', 'chair_stool', 'rug_oval_A', 'rug_oval_B', 'rug_rectangle_A', 'rug_rectangle_stripes_A', 'rug_rectangle_stripes_B', 'pictureframe_large_A', 'pictureframe_large_B', 'pictureframe_medium', 'pillow_A', 'pillow_B'],
  food: ['apple-half', 'soda-can-crushed', 'chocolate-wrapper', 'pizza-box', 'fish-bones', 'banana', 'donut', 'soda-can', 'carton-small', 'cookie', 'fries-empty'],
  cars: ['vehicle-racer', 'vehicle-truck', 'vehicle-suv', 'vehicle-monster-truck', 'track-narrow-straight'],
  chars: ['character-male-a', 'character-male-f', 'character-male-g', 'character-female-c', 'character-female-b', 'character-female-d', 'character-female-f'],
  pets: ['animal-dog', 'animal-cat', 'animal-bunny']
} as const;
/** The last female character is the parent, the others are children to choose from. */
export const KIDS = ['character-male-a', 'character-female-c', 'character-male-f', 'character-female-b', 'character-male-g', 'character-female-f'];
export const PARENT = 'character-female-d';

export const COLORS: Record<Cat, string> = { laundry: '#3f8fd6', books: '#3fa66b', toys: '#f2a62b', trash: '#7d6f8c' };
export const PLAYER_COLORS = ['#e8543f', '#2f86d1', '#37a35c', '#b05fd0'];

const loaded = new Map<string, { scene: THREE.Object3D; clips: THREE.AnimationClip[] }>();

export async function loadModels(progress: (p: number) => void) {
  const loader = new GLTFLoader(), jobs = Object.entries(FILES).flatMap(([dir, names]) => names.map(n => [n, `./models/${dir}/${n}.${dir === 'home' ? 'gltf' : 'glb'}`]));
  let done = 0;
  await Promise.all(jobs.map(async ([name, url]) => {
    const g = await loader.loadAsync(url);
    g.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      const m = o.material as THREE.MeshStandardMaterial;
      m.metalness = 0; m.roughness = 0.85;
    });
    loaded.set(name, { scene: g.scene, clips: g.animations });
    progress(++done / jobs.length);
  }));
}
export const model = (name: string) => cloneSkinned(loaded.get(name)!.scene);
export const clips = (name: string) => loaded.get(name)!.clips;

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, extra: THREE.MeshStandardMaterialParameters = {}) {
  const key = color + JSON.stringify(extra);
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra })));
  return m;
}
const geos = new Map<string, THREE.BufferGeometry>();
export function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geos.get(key);
  if (!g) geos.set(key, (g = make()));
  return g as T;
}
type V3 = [number, number, number];
export function mesh(g: THREE.BufferGeometry, m: THREE.Material, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]) {
  const o = new THREE.Mesh(g, m);
  o.position.set(...at); o.rotation.set(...turn);
  o.castShadow = o.receiveShadow = true;
  return o;
}
export const box = (w: number, h: number, d: number, color: string, at?: V3, turn?: V3, r = Math.min(w, h, d) * 0.22) =>
  mesh(geo(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, r)), mat(color), at, turn);
export const ball = (r: number, color: string, at?: V3) => mesh(geo(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12)), mat(color), at);
export const tube = (r0: number, r1: number, h: number, color: string, at?: V3, turn?: V3, n = 20) => mesh(geo(`c${r0},${r1},${h},${n}`, () => new THREE.CylinderGeometry(r0, r1, h, n)), mat(color), at, turn);
export const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };

const CLOTH = ['#e8543f', '#2f86d1', '#f2b632', '#37a35c', '#b05fd0', '#f07fa8'];
const outline = (pts: Array<[number, number]>, depth: number) => {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 });
  g.rotateX(-Math.PI / 2);
  return g;
};

function scaled(name: string, s: number, turn?: V3, lift = 0) {
  const o = model(name);
  o.scale.setScalar(s);
  if (turn) o.rotation.set(...turn);
  o.position.y = lift;
  return group(o);
}

/** One thing on the floor. Its origin is on the ground, and it is roughly 0.2 to 0.4 high. */
export function itemMesh(k: Kind, id: number): THREE.Object3D {
  const c = CLOTH[id % CLOTH.length], c2 = CLOTH[(id * 5 + 2) % CLOTH.length];
  switch (k) {
    case 'sock': return group(
      mesh(geo('sock', () => outline([[-0.09, 0.26], [0.09, 0.26], [0.09, 0], [0.24, -0.1], [0.24, -0.22], [0.14, -0.26], [-0.04, -0.2], [-0.09, -0.08]], 0.08)), mat(c), [0, 0.03, 0]),
      box(0.22, 0.13, 0.08, '#fff6e6', [0, 0.075, -0.25]));
    case 'shirt': return group(
      mesh(geo('shirt', () => outline([[-0.2, -0.28], [0.2, -0.28], [0.2, 0.08], [0.33, -0.02], [0.42, 0.12], [0.2, 0.3], [0.08, 0.3], [0, 0.24], [-0.08, 0.3], [-0.2, 0.3], [-0.42, 0.12], [-0.33, -0.02], [-0.2, 0.08]], 0.07)), mat(c), [0, 0.03, 0]),
      box(0.42, 0.13, 0.07, c2, [0, 0.07, 0.02], undefined, 0.02));
    case 'book': return group(box(0.36, 0.035, 0.46, c, [0, 0.02, 0], undefined, 0.012), box(0.33, 0.08, 0.42, '#fff6e6', [0.01, 0.075, 0], undefined, 0.01), box(0.36, 0.035, 0.46, c, [0, 0.13, 0], undefined, 0.012), box(0.035, 0.14, 0.46, c, [-0.17, 0.075, 0], undefined, 0.012), box(0.16, 0.01, 0.1, '#fff6e6', [0.02, 0.15, -0.08], undefined, 0.003));
    case 'brick': { const g = group(box(0.36, 0.16, 0.2, c, [0, 0.08, 0], undefined, 0.02)); for (const x of [-0.09, 0.09]) for (const z of [-0.05, 0.05]) g.add(tube(0.035, 0.035, 0.05, c, [x, 0.18, z], undefined, 12)); return g; }
    case 'teddy': {
      const b = '#b67a45', l = '#e6bd86';
      return group(ball(0.17, b, [0, 0.17, 0]), ball(0.11, l, [0, 0.17, 0.08]), ball(0.14, b, [0, 0.4, 0.01]), ball(0.07, l, [0, 0.37, 0.11]), ball(0.025, '#2b2440', [0, 0.39, 0.18]), ball(0.02, '#2b2440', [-0.055, 0.44, 0.13]), ball(0.02, '#2b2440', [0.055, 0.44, 0.13]),
        ball(0.055, b, [-0.11, 0.51, 0]), ball(0.055, b, [0.11, 0.51, 0]), ball(0.07, b, [-0.17, 0.23, 0.05]), ball(0.07, b, [0.17, 0.23, 0.05]), ball(0.075, b, [-0.1, 0.06, 0.13]), ball(0.075, b, [0.1, 0.06, 0.13]));
    }
    case 'ball': return group(ball(0.2, c, [0, 0.2, 0]), mesh(geo('band', () => new THREE.TorusGeometry(0.19, 0.03, 8, 28)), mat('#fff6e6'), [0, 0.2, 0], [1.2, 0.3, 0]));
    case 'car': return scaled(['vehicle-racer', 'vehicle-truck', 'vehicle-suv', 'vehicle-monster-truck'][id % 4], 0.6);
    case 'paper': return group(mesh(geo('paper', () => { const g = new THREE.IcosahedronGeometry(0.16, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.8 + 0.35 * Math.abs(Math.sin(p.getX(i) * 91 + p.getY(i) * 57 + p.getZ(i) * 23)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); return g; }), mat('#fdfaf0', { flatShading: true }), [0, 0.13, 0]));
    case 'apple': return scaled('apple-half', 1.6);
    case 'can': return scaled('soda-can-crushed', 1.5, [0, 0, Math.PI / 2], 0.17);
    case 'wrapper': return scaled('chocolate-wrapper', 1.6);
    case 'pizza': return scaled('pizza-box', 0.55);
    case 'bones': return scaled('fish-bones', 1);
    case 'banana': return scaled('banana', 0.9);
  }
}

export function basket() {
  const g = group(tube(0.44, 0.36, 0.7, COLORS.laundry, [0, 0.35, 0]), tube(0.46, 0.46, 0.09, '#fff6e6', [0, 0.7, 0]), tube(0.4, 0.4, 0.02, '#26567f', [0, 0.75, 0]));
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.add(box(0.05, 0.42, 0.02, '#c9e2f7', [Math.sin(a) * 0.41, 0.36, Math.cos(a) * 0.41], [0, a, 0], 0.008)); }
  g.add(box(0.4, 0.1, 0.3, CLOTH[2], [0.08, 0.77, 0.05], [0.1, 0.5, 0.2]), box(0.3, 0.1, 0.28, CLOTH[0], [-0.12, 0.77, -0.06], [0.1, -0.4, -0.2]));
  return g;
}
export function bookshelf() {
  const wood = '#4fb57c', g = group(box(2, 0.08, 0.56, wood, [0, 0.05, 0]), box(2, 0.08, 0.56, wood, [0, 1.72, 0]), box(0.08, 1.7, 0.56, wood, [-0.96, 0.88, 0]), box(0.08, 1.7, 0.56, wood, [0.96, 0.88, 0]), box(1.9, 1.66, 0.05, '#2f7a50', [0, 0.88, -0.24]));
  for (const y of [0.6, 1.16]) g.add(box(1.9, 0.06, 0.52, wood, [0, y, 0]));
  let n = 0;
  for (const y of [0.09, 0.63, 1.19]) for (let x = -0.86; x < 0.8; x += 0.13) {
    if (++n % 6 === 0) { x += 0.12; continue; }
    const h = 0.32 + ((n * 7) % 5) * 0.025;
    g.add(box(0.1, h, 0.34, CLOTH[(n * 5) % 6], [x, y + h / 2, 0.02], [0, 0, n % 7 === 0 ? 0.12 : 0], 0.015));
  }
  return g;
}
export function toybox() {
  return group(box(1.36, 0.6, 0.84, COLORS.toys, [0, 0.33, 0], undefined, 0.07), box(1.4, 0.1, 0.88, '#fff6e6', [0, 0.62, 0], undefined, 0.04), box(1.18, 0.03, 0.66, '#8a5514', [0, 0.67, 0], undefined, 0.01),
    ball(0.17, CLOTH[0], [-0.38, 0.72, 0.08]), box(0.3, 0.2, 0.2, CLOTH[1], [0.05, 0.74, -0.1], [0.3, 0.6, 0.2]), box(0.22, 0.22, 0.22, CLOTH[3], [0.38, 0.73, 0.1], [0.5, 0.3, 0.2]),
    mesh(geo('star', () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.08 : 0.18; s.lineTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }); }), mat('#fff6e6'), [0, 0.32, 0.42]));
}
export function bin() {
  return group(tube(0.33, 0.25, 0.7, COLORS.trash, [0, 0.35, 0]), tube(0.35, 0.35, 0.07, '#cfc4dc', [0, 0.7, 0]), tube(0.29, 0.29, 0.02, '#3d3449', [0, 0.735, 0]), ball(0.13, '#fdfaf0', [0.06, 0.76, 0.03]), box(0.2, 0.05, 0.16, CLOTH[0], [-0.12, 0.76, -0.05], [0.3, 0.4, 0.2]));
}
export function dockStation() { return group(box(0.8, 0.06, 0.6, '#3b3a55', [0, 0.03, 0.02]), box(0.8, 0.5, 0.14, '#e9ecf5', [0, 0.27, -0.24], undefined, 0.05), box(0.3, 0.06, 0.02, '#59d98e', [0, 0.38, -0.165], undefined, 0.01)); }
export function robotMesh() {
  const eye = (x: number) => ball(0.05, '#2b2440', [x, 0.16, 0.36]);
  return group(tube(0.4, 0.42, 0.18, '#f4f5fb', [0, 0.14, 0], undefined, 32), tube(0.3, 0.3, 0.03, '#59d98e', [0, 0.24, 0], undefined, 28), tube(0.1, 0.1, 0.06, '#3b3a55', [0, 0.27, -0.05]), eye(-0.1), eye(0.1), box(0.6, 0.05, 0.12, '#f2b632', [0, 0.05, 0.36], undefined, 0.02));
}
export function brickBox() {
  const g = group(box(1.1, 0.4, 0.9, CLOTH[0], [0, 0.2, 0], undefined, 0.06), box(0.94, 0.05, 0.74, '#7d2418', [0, 0.4, 0], undefined, 0.01));
  for (let i = 0; i < 12; i++) { const b = itemMesh('brick', i); b.position.set(((i * 37) % 80) / 100 - 0.4, 0.36 + (i % 3) * 0.07, ((i * 53) % 56) / 100 - 0.28); b.rotation.set(i * 0.4, i, i * 0.3); g.add(b); }
  return g;
}
export function craftTable() {
  const t = model('table_small'); t.scale.set(1.35, 0.72, 0.95);
  const g = group(t, box(0.4, 0.015, 0.3, '#fdfaf0', [-0.3, 0.73, 0.08], [0, 0.3, 0], 0.005), box(0.4, 0.015, 0.3, '#ffd9e4', [0.05, 0.735, -0.1], [0, -0.4, 0], 0.005), tube(0.09, 0.08, 0.2, CLOTH[1], [0.45, 0.82, -0.15]));
  CLOTH.slice(0, 5).forEach((c, i) => g.add(tube(0.02, 0.02, 0.32, c, [0.42 + i * 0.02, 0.98, -0.18 + (i % 3) * 0.03], [0.15 * (i - 2), 0, 0.12 * (i - 2)], 8)));
  return g;
}
export function carTrack() {
  const g = group(box(0.5, 0.8, 0.8, CLOTH[1], [-0.62, 0.4, 0], undefined, 0.06), box(0.56, 0.06, 0.86, '#fff6e6', [-0.62, 0.8, 0]));
  g.add(box(1.36, 0.05, 0.5, '#f27a2b', [0.2, 0.45, 0], [0, 0, -0.55], 0.02), box(1.36, 0.1, 0.05, '#fff6e6', [0.2, 0.48, 0.25], [0, 0, -0.55], 0.02), box(1.36, 0.1, 0.05, '#fff6e6', [0.2, 0.48, -0.25], [0, 0, -0.55], 0.02));
  const car = scaled('vehicle-racer', 0.55); car.position.set(-0.62, 0.83, 0); car.rotation.y = Math.PI / 2; g.add(car);
  return g;
}
export function snackCorner() {
  const t = model('table_low'); t.scale.set(0.64, 0.9, 0.62);
  const put = (n: string, s: number, x: number, z: number, y = 0) => { const o = scaled(n, s); o.position.set(x, 0.45, z); o.rotation.y = y; return o; };
  return group(t, put('pizza-box', 0.6, -0.42, 0, 0.2), put('donut', 1.4, 0.05, 0.2), put('soda-can', 1.1, 0.3, -0.2), put('carton-small', 1, 0.55, 0.05, 0.5), put('cookie', 1.4, 0.35, 0.22), put('soda-can', 1.1, 0.1, -0.22));
}
export function petBed() { return group(mesh(geo('petbed', () => new THREE.TorusGeometry(0.4, 0.13, 12, 28)), mat(CLOTH[5]), [0, 0.13, 0], [Math.PI / 2, 0, 0]), tube(0.4, 0.4, 0.1, '#ffe3ec', [0, 0.06, 0]), tube(0.14, 0.17, 0.09, CLOTH[1], [0.48, 0.05, 0.34])); }

export function textSprite(text: string, color: string, size = 0.5, bg?: string) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  const font = '700 64px "Fredoka Variable", system-ui, sans-serif';
  x.font = font;
  c.width = Math.ceil(x.measureText(text).width) + 48; c.height = 92;
  x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(2, 6, c.width - 4, 80, 40); x.fill(); }
  else { x.lineWidth = 14; x.lineJoin = 'round'; x.strokeStyle = '#fffaf0'; x.strokeText(text, c.width / 2, 48); }
  x.fillStyle = color; x.fillText(text, c.width / 2, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set((size * c.width) / c.height, size, 1); s.renderOrder = 10;
  return s;
}
export const ICONS: Record<Cat, string> = { laundry: '🧦', books: '📚', toys: '🧸', trash: '🗑️' };
export function iconSprite(cat: Cat, sign: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = COLORS[cat]; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill();
  x.lineWidth = 8; x.strokeStyle = '#fffaf0'; x.stroke();
  x.font = '64px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(sign, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.renderOrder = 9;
  return s;
}
