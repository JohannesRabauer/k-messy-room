import * as THREE from 'three';
import { heightAt, type Level, type Rect, type Thing, type Zone } from '../sim/level';
import { SOURCES, type Source } from '../sim/data';
import { basket, bin, bookshelf, box, brickBox, carTrack, craftTable, dockStation, geo, group, mat, mesh, model, petBed, snackCorner, toybox } from './models';

interface Theme { wall: string; stripe: string; floor: string; line: string }
const THEMES: Theme[] = [
  { wall: '#a9d8dd', stripe: '#9accd3', floor: '#d9a066', line: '#c08a52' },
  { wall: '#f7cf86', stripe: '#f3c36f', floor: '#c98f62', line: '#b07a4f' },
  { wall: '#f4b3a5', stripe: '#efa494', floor: '#e0b27c', line: '#c99a64' },
  { wall: '#b9d6a3', stripe: '#aacb91', floor: '#d3995f', line: '#ba824b' },
  { wall: '#c9bfe6', stripe: '#bcb0de', floor: '#cfa073', line: '#b5875c' }
];
const WALL = 2.6;

function tex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
const floorTex = (t: Theme) => tex(256, 256, c => {
  c.fillStyle = t.floor; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = `rgba(${i % 2 ? '255,240,210' : '90,45,10'},${i % 2 ? 0.1 : 0.05})`; c.fillRect(0, i * 64, 256, 64);
    c.fillStyle = t.line; c.fillRect(0, i * 64, 256, 2.5); c.fillRect((i * 101) % 256, i * 64, 2.5, 64);
  }
});
const wallTex = (t: Theme) => tex(128, 32, c => { c.fillStyle = t.wall; c.fillRect(0, 0, 128, 32); c.fillStyle = t.stripe; c.fillRect(0, 0, 64, 32); });

function slab(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) {
  const o = mesh(new THREE.BoxGeometry(w, h, d), m, [x, y, z]);
  return o;
}
function windowPane() {
  const g = group(box(1.7, 1.3, 0.08, '#fffaf0', [0, 0, 0], undefined, 0.03), mesh(geo('pane', () => new THREE.BoxGeometry(1.46, 1.06, 0.1)), new THREE.MeshBasicMaterial({ color: '#cdeeff' })), box(0.06, 1.06, 0.13, '#fffaf0'), box(1.46, 0.06, 0.13, '#fffaf0'), box(1.9, 0.08, 0.26, '#fffaf0', [0, -0.68, 0.08]));
  g.add(box(0.36, 1.6, 0.08, '#e8543f', [-0.98, -0.02, 0.1], undefined, 0.035), box(0.36, 1.6, 0.08, '#e8543f', [0.98, -0.02, 0.1], undefined, 0.035));
  return g;
}

/** Furniture as it stands in the room; the toys to buy are added later. */
function furniture(t: Thing, seed: number): THREE.Object3D {
  const odd = (seed + Math.round(t.x * 4)) % 2;
  const m = (name: string, s: [number, number, number] = [1, 1, 1]) => { const o = model(name); o.scale.set(...s); return group(o); };
  switch (t.kind) {
    case 'laundry': return basket();
    case 'books': return bookshelf();
    case 'toys': return toybox();
    case 'trash': return bin();
    case 'bed': return m(odd ? 'bed_single_A' : 'bed_single_B');
    case 'dock': return dockStation();
    case 'bricks': return brickBox();
    case 'craft': return craftTable();
    case 'cars': return carTrack();
    case 'snacks': return snackCorner();
    case 'pet': return petBed();
    case 'cabinet': return m(odd ? 'cabinet_medium' : 'cabinet_medium_decorated');
    case 'cabinetSmall': return m('cabinet_small_decorated');
    case 'couch': return m('couch_pillows');
    case 'armchair': return m('armchair_pillows');
    case 'lamp': return m('lamp_standing', [0.85, 0.85, 0.85]);
    case 'cactus': return m(odd ? 'cactus_medium_A' : 'cactus_medium_B');
    case 'tableLow': return m('table_low');
    case 'stool': return m('chair_stool');
  }
}

export interface RoomView { root: THREE.Group; things: Array<{ t: Thing; o: THREE.Object3D }>; bed: THREE.Object3D; door: THREE.Object3D }

export function buildRoom(level: Level): RoomView {
  const root = new THREE.Group(), things: RoomView['things'] = [];
  const front = Math.max(...level.zones.map(z => z.z1));
  for (const z of level.zones) {
    const th = THEMES[z.theme], w = z.x1 - z.x0, d = z.z1 - z.z0, cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2;
    const ft = floorTex(th); ft.repeat.set(w / 3, d / 3);
    const wt = wallTex(th), wm = (len: number) => { const c = wt.clone(); c.repeat.set(Math.round(len / 1.1), 1); return new THREE.MeshStandardMaterial({ map: c, roughness: 0.95 }); };
    root.add(slab(w + 0.4, 0.3, d + 0.4, new THREE.MeshStandardMaterial({ map: ft, roughness: 0.75 }), cx, z.h - 0.15, cz));
    if (z.h > 0) {
      // The front of the upper storey is the back wall of the rooms below.
      root.add(slab(w + 0.4, 0.16, 0.44, mat('#fffaf0'), cx, z.h - 0.02, z.z1 + 0.2));
      for (const s of railParts(z, level.stairs)) {
        root.add(box(s[1] - s[0], 0.08, 0.1, '#fffaf0', [(s[0] + s[1]) / 2, z.h + 0.62, z.z1 + 0.2], undefined, 0.03));
        const n = Math.round((s[1] - s[0]) / 0.45);
        for (let i = 0; i <= n; i++) root.add(box(0.06, 0.6, 0.06, '#fffaf0', [s[0] + ((s[1] - s[0]) * i) / n, z.h + 0.32, z.z1 + 0.2], undefined, 0.015));
      }
    }
    const above = level.zones.some(o => o.h > z.h), backH = above ? level.zones[level.zones.length - 1].h - 0.3 : WALL;
    for (const [a, b] of cut(z.x0 - (z.x0 > level.bounds.x0 ? 0.2 : 0), z.x1 + (z.x1 < level.bounds.x1 ? 0.2 : 0), level.stairs.filter(() => above).map(s => [s.x0, s.x1])))
      root.add(slab(b - a, backH, 0.2, wm(b - a), (a + b) / 2, z.h + backH / 2, z.z0 - 0.1), slab(b - a, 0.16, 0.05, mat('#fffaf0'), (a + b) / 2, z.h + 0.08, z.z0 + 0.02));
    if (above) for (const s of level.stairs) root.add(slab(s.x1 - s.x0, 0.05, 0.4, mat('#fffaf0'), (s.x0 + s.x1) / 2, s.h - 0.03, -0.2));
    for (const [x, side] of [[z.x0, -1], [z.x1, 1]] as const) {
      const outer = side < 0 ? z.x0 === level.bounds.x0 : z.x1 === level.bounds.x1;
      const holes = outer ? [] : level.doorways.filter(o => o.z0 > z.z0 && o.z1 < z.z1).map(o => [o.z0, o.z1] as [number, number]);
      const hh = outer ? WALL : 1.1;
      for (const [a, b] of cut(z.z0 - 0.2, z.z1 + (outer ? 0 : 0.2), holes)) {
        root.add(slab(0.2, hh, b - a, wm(b - a), x + side * 0.1, z.h + hh / 2, (a + b) / 2));
        if (!outer) root.add(slab(0.24, 0.08, b - a, mat('#fffaf0'), x + side * 0.1, z.h + hh + 0.04, (a + b) / 2));
      }
    }
    if (z.z1 === front) root.add(slab(w + 0.6, 0.34, 0.16, mat('#fffaf0'), cx, z.h - 0.15, z.z1 + 0.22));
    if (!above) {
      const tall = level.things.filter(t => t.zone === level.zones.indexOf(z) && ['books', 'cabinet', 'cabinetSmall', 'lamp'].includes(t.kind) && t.rot === 0);
      const free: number[] = [];
      for (let x = z.x0 + 1.4; x <= z.x1 - 1.4; x += 0.25) if (!tall.some(t => x > t.x0 - 1.2 && x < t.x1 + 1.2)) free.push(x);
      if (free.length) {
        const wx = free[Math.floor(free.length / 2)], win = windowPane();
        win.position.set(wx, z.h + 1.6, z.z0 + 0.05); root.add(win);
        const px = free.find(x => Math.abs(x - wx) > 2);
        if (px !== undefined) { const p = model(['pictureframe_large_A', 'pictureframe_medium', 'pictureframe_large_B'][z.theme % 3]); p.position.set(px, z.h + 1.65, z.z0 + 0.02); root.add(p); }
      }
    }
  }
  for (const s of level.stairs) {
    const n = 7, w = s.x1 - s.x0, run = s.z1 - 0;
    for (let i = 0; i < n; i++) root.add(slab(w, (s.h * (i + 1)) / n, run / n + 0.01, mat(i % 2 ? '#e8b877' : '#f0c78c'), s.x0 + w / 2, (s.h * (i + 1)) / n / 2, s.z1 - (run * (i + 0.5)) / n));
    for (const x of [s.x0 - 0.04, s.x1 + 0.04]) root.add(box(0.08, 0.1, Math.hypot(run, s.h), '#fffaf0', [x, s.h / 2 + 0.12, run / 2], [Math.atan2(s.h, run), 0, 0], 0.02));
  }
  for (const d of level.doorways) { const h = heightAt(level, d.x0, d.z0); root.add(slab(d.x1 - d.x0 + 0.1, 0.02, d.z1 - d.z0, mat('#fffaf0'), (d.x0 + d.x1) / 2, h + 0.005, (d.z0 + d.z1) / 2)); }
  for (const r of level.rugs) {
    const z = level.zones[r.zone], o = model(['rug_oval_A', 'rug_oval_B', 'rug_rectangle_A', 'rug_rectangle_stripes_A', 'rug_rectangle_stripes_B'][r.style]);
    o.scale.set(1.15, 0.35, 1.15); o.position.set(r.x, z.h, r.z); root.add(o);
  }
  let bed!: THREE.Object3D;
  for (const t of level.things) {
    const o = furniture(t, level.seed);
    o.position.set(t.x, level.zones[t.zone].h, t.z); o.rotation.y = (t.rot * Math.PI) / 2;
    if ((SOURCES as string[]).includes(t.kind) || t.kind === 'dock') o.visible = false;
    if (t.kind === 'bed') bed = o;
    root.add(o); things.push({ t, o });
  }
  const leaf = group(box(0.1, 2.1, 1.1, '#f7f1e3', [0, 1.05, 0.55], undefined, 0.04), box(0.13, 0.7, 0.7, '#e6dcc4', [0, 1.5, 0.55], undefined, 0.03), box(0.13, 0.7, 0.7, '#e6dcc4', [0, 0.6, 0.55], undefined, 0.03), mesh(geo('knob', () => new THREE.SphereGeometry(0.07)), mat('#f2b632'), [0.1, 1, 0.95]));
  const door = group(leaf); door.position.set(level.door.x + 0.04, 0, level.door.z - 0.55);
  root.add(box(0.12, 2.3, 1.36, '#d9b98a', [level.door.x + 0.0, 1.1, level.door.z], undefined, 0.03), door);
  return { root, things, bed, door };
}

const railParts = (z: Zone, stairs: Rect[]) => cut(z.x0, z.x1, stairs.map(s => [s.x0, s.x1]));
function cut(a: number, b: number, holes: Array<[number, number]>): Array<[number, number]> {
  let parts: Array<[number, number]> = [[a, b]];
  for (const [h0, h1] of holes) parts = parts.flatMap(([p, q]) => (h1 <= p || h0 >= q ? [[p, q]] : [[p, h0], [h1, q]]) as Array<[number, number]>).filter(([p, q]) => q - p > 0.05);
  return parts;
}
export const isSourceKind = (k: string): k is Source => (SOURCES as string[]).includes(k);
