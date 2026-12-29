import { makeRng, pick, range, shuffle, type Rng } from './rng';
import { CATS, SOURCES, type Cat, type Source } from './data';

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Zone extends Rect { h: number; theme: number }
/** Stairs climb towards the back (smaller z). */
export interface Stairs extends Rect { h: number }
export type ThingKind = Cat | Source | 'bed' | 'dock' | 'cabinet' | 'cabinetSmall' | 'couch' | 'armchair' | 'lamp' | 'cactus' | 'tableLow' | 'stool';
/** rot counts quarter turns; w and d are the footprint after turning. */
export interface Thing extends Rect { kind: ThingKind; x: number; z: number; rot: number; zone: number }
export type Template = 'single' | 'double' | 'loft' | 'loftDouble' | 'quad';
export interface Rug { x: number; z: number; rot: number; zone: number; style: number }

export interface Level {
  seed: number; template: Template; zones: Zone[]; stairs: Stairs[]; doorways: Rect[];
  walls: Rect[]; rails: Rect[]; things: Thing[]; rugs: Rug[];
  spawn: { x: number; z: number }; door: { x: number; z: number };
  bounds: Rect; area: number; grid: Grid;
}

export const RISE = 1.8;
const GAP = 0.4;
const CELL = 0.25;
const BODY = 0.3;

export function templateFor(stage: number, rng: Rng): Template {
  const story: Template[] = ['single', 'single', 'double', 'loft', 'loftDouble', 'quad'];
  return story[stage] ?? pick(rng, ['double', 'loft', 'loftDouble', 'quad'] as Template[]);
}

const SIZE: Record<ThingKind, [number, number]> = {
  laundry: [0.9, 0.9], books: [2, 0.6], toys: [1.4, 0.9], trash: [0.7, 0.7],
  bed: [1.6, 3], dock: [0.9, 0.7], bricks: [1.2, 1.1], craft: [1.4, 1], cars: [1.8, 1], snacks: [1.6, 1], pet: [1.2, 1],
  cabinet: [2, 1], cabinetSmall: [1, 1], couch: [3, 1.6], armchair: [1.8, 1.6], lamp: [0.8, 0.8], cactus: [0.8, 0.8], tableLow: [2.4, 1.5], stool: [0.75, 0.75]
};
type Anchor = 'back' | 'left' | 'right' | 'front' | 'free';
const LOW: ThingKind[] = ['laundry', 'toys', 'trash', 'dock', 'bricks', 'craft', 'cars', 'snacks', 'pet', 'stool'];

const half = (n: number) => Math.round(n * 2) / 2;
const overlap = (a: Rect, b: Rect, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
export const inside = (r: Rect, x: number, z: number, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
export const distTo = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

function plan(template: Template, big: number, rng: Rng) {
  const zones: Zone[] = [], stairs: Stairs[] = [], doorways: Rect[] = [];
  const themes = shuffle(rng, [0, 1, 2, 3, 4]);
  const zone = (x0: number, z0: number, x1: number, z1: number, h: number) => zones.push({ x0, z0, x1, z1, h, theme: themes[zones.length] });
  const two = template === 'double' || template === 'loftDouble' || template === 'quad';
  const d = half(range(rng, 7, 8) + big);
  let width: number;
  if (two) {
    const a = half(range(rng, 7, 8)), b = half(range(rng, 6.5, 8));
    zone(0, 0, a, d, 0);
    zone(a + GAP, 0, a + GAP + b, d, 0);
    const z = half(range(rng, 3.8, d - 1.6));
    doorways.push({ x0: a, x1: a + GAP, z0: z - 0.9, z1: z + 0.9 });
    width = a + GAP + b;
  } else {
    width = half(range(rng, 9.5, 11) + big);
    zone(0, 0, width, d, 0);
  }
  if (template === 'loft' || template === 'loftDouble' || template === 'quad') {
    const back = -GAP - half(range(rng, 5, 5.5));
    if (template === 'quad') {
      const mid = half(range(rng, 6.5, width - 6.5));
      zone(0, back, mid, -GAP, RISE);
      zone(mid + GAP, back, width, -GAP, RISE);
      doorways.push({ x0: mid, x1: mid + GAP, z0: -3.4, z1: -1.6 });
      stairs.push({ x0: 0, x1: 1.4, z0: -GAP, z1: 2.4, h: RISE });
    } else zone(0, back, width, -GAP, RISE);
    stairs.push({ x0: width - 1.4, x1: width, z0: -GAP, z1: 2.4, h: RISE });
  }
  return { zones, stairs, doorways, door: { x: 0, z: d - 1.5 } };
}

/** The four sides of every room as blocks, with holes for doorways and stairs. */
function wallsOf(zones: Zone[], holes: Rect[]): Rect[] {
  const out: Rect[] = [];
  for (const r of zones) {
    const sides: Array<[Rect, 'x' | 'z']> = [
      [{ x0: r.x0 - GAP, x1: r.x1 + GAP, z0: r.z0 - GAP, z1: r.z0 }, 'x'], [{ x0: r.x0 - GAP, x1: r.x1 + GAP, z0: r.z1, z1: r.z1 + GAP }, 'x'],
      [{ x0: r.x0 - GAP, x1: r.x0, z0: r.z0, z1: r.z1 }, 'z'], [{ x0: r.x1, x1: r.x1 + GAP, z0: r.z0, z1: r.z1 }, 'z']
    ];
    for (const [side, axis] of sides) {
      let parts = [side];
      for (const h of holes) parts = parts.flatMap(p => {
        if (!overlap(p, h, -0.01)) return [p];
        return axis === 'x' ? [{ ...p, x1: h.x0 }, { ...p, x0: h.x1 }].filter(q => q.x1 - q.x0 > 0.01) : [{ ...p, z1: h.z0 }, { ...p, z0: h.z1 }].filter(q => q.z1 - q.z0 > 0.01);
      });
      out.push(...parts);
    }
  }
  return out;
}

export function heightAt(l: Pick<Level, 'zones' | 'stairs'>, x: number, z: number): number {
  for (const s of l.stairs) if (inside(s, x, z)) return s.h * Math.min(1, Math.max(0, (s.z1 - z) / (s.z1 - s.z0 - 0.2)));
  let best = 0, near = Infinity;
  for (const r of l.zones) { const d = distTo(r, x, z); if (d < near) { near = d; best = r.h; } }
  return best;
}

export class Grid {
  readonly cols: number; readonly rows: number; readonly open: Uint8Array;
  /** Every cell that can be walked to from the start. */
  reach: number[] = [];
  constructor(readonly b: Rect, isOpen: (x: number, z: number) => boolean) {
    this.cols = Math.ceil((b.x1 - b.x0) / CELL); this.rows = Math.ceil((b.z1 - b.z0) / CELL);
    this.open = new Uint8Array(this.cols * this.rows);
    for (let i = 0; i < this.open.length; i++) { const p = this.at(i); this.open[i] = isOpen(p.x, p.z) ? 1 : 0; }
  }
  at(i: number) { return { x: this.b.x0 + ((i % this.cols) + 0.5) * CELL, z: this.b.z0 + (Math.floor(i / this.cols) + 0.5) * CELL }; }
  cell(x: number, z: number) {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.b.x0) / CELL))), r = Math.min(this.rows - 1, Math.max(0, Math.floor((z - this.b.z0) / CELL)));
    return r * this.cols + c;
  }
  /** The closest open cell, searched in growing rings. */
  snap(x: number, z: number) {
    const c = this.cell(x, z);
    if (this.open[c]) return c;
    let best = c, near = Infinity;
    for (const i of this.reach) { const p = this.at(i), d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < near) { near = d; best = i; } }
    return best;
  }
  /** Breadth-first search; returns the way to the first cell that is a goal, or null. */
  path(from: number, goal: (i: number) => boolean): Array<{ x: number; z: number }> | null {
    const prev = new Int32Array(this.open.length).fill(-1), queue = [from];
    prev[from] = from;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      if (goal(i)) {
        const way = [];
        for (let k = i; k !== from; k = prev[k]) way.push(this.at(k));
        return way.reverse();
      }
      const c = i % this.cols, r = Math.floor(i / this.cols);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
        const n = nr * this.cols + nc;
        if (prev[n] !== -1 || !this.open[n]) continue;
        if (dc && dr && (!this.open[r * this.cols + nc] || !this.open[nr * this.cols + c])) continue;
        prev[n] = i; queue.push(n);
      }
    }
    return null;
  }
  flood(from: number) {
    const seen = new Uint8Array(this.open.length), queue = [from];
    seen[from] = 1;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q], c = i % this.cols;
      for (const n of [c + 1 < this.cols ? i + 1 : -1, c > 0 ? i - 1 : -1, i + this.cols, i - this.cols])
        if (n >= 0 && n < seen.length && !seen[n] && this.open[n]) { seen[n] = 1; queue.push(n); }
    }
    this.reach = queue;
  }
}

function tryBuild(seed: number, stage: number, attempt: number): Level | null {
  const base = makeRng(seed);
  const template = templateFor(stage, base);
  const rng = makeRng((seed ^ Math.imul(attempt + 1, 0x9e3779b1)) >>> 0);
  const { zones, stairs, doorways, door } = plan(template, stage === 1 ? 1.5 : template === 'single' ? 0.5 : 0, rng);
  const walls = wallsOf(zones, [...doorways, ...stairs]);
  const rails = stairs.flatMap(s => [{ x0: s.x0 - 0.1, x1: s.x0, z0: 0, z1: s.z1 - 0.3 }, { x0: s.x1, x1: s.x1 + 0.1, z0: 0, z1: s.z1 - 0.3 }]);
  const keep: Rect[] = [
    { x0: 0, x1: 1.5, z0: door.z - 0.9, z1: door.z + 0.9 },
    ...doorways.map(d => ({ x0: d.x0 - 1.1, x1: d.x1 + 1.1, z0: d.z0, z1: d.z1 })),
    ...stairs.map(s => ({ x0: s.x0 - 0.1, x1: s.x1 + 0.1, z0: s.z0 - 1.2, z1: s.z1 + 1.2 }))
  ];
  const mid = { x: (zones[0].x0 + zones[0].x1) / 2, z: zones[0].z1 - 3 };
  keep.push({ x0: mid.x - 1.1, x1: mid.x + 1.1, z0: mid.z - 0.9, z1: mid.z + 0.9 });
  const things: Thing[] = [];

  const place = (kind: ThingKind, inZones: number[], anchors: Anchor[]): boolean => {
    const [w, d] = SIZE[kind];
    for (const zi of inZones) {
      const r = zones[zi], spots: Array<[number, number, number]> = [];
      for (const a of anchors) {
        if (a === 'back' || a === 'front') for (let x = r.x0 + w / 2 + 0.1; x <= r.x1 - w / 2 - 0.05; x += 0.25) spots.push([x, a === 'back' ? r.z0 + d / 2 + 0.05 : r.z1 - d / 2 - 0.05, 0]);
        else if (a === 'free') for (let x = r.x0 + w / 2 + 1; x <= r.x1 - w / 2 - 1; x += 0.5) for (let z = r.z0 + d / 2 + 1; z <= r.z1 - d / 2 - 1; z += 0.5) spots.push([x, z, 0]);
        else for (let z = r.z0 + w / 2 + 0.1; z <= r.z1 - w / 2 - 0.05; z += 0.25) spots.push([a === 'left' ? r.x0 + d / 2 + 0.05 : r.x1 - d / 2 - 0.05, z, a === 'left' ? 1 : 3]);
      }
      for (const [x, z, rot] of shuffle(rng, spots)) {
        const [hw, hd] = rot % 2 ? [d / 2, w / 2] : [w / 2, d / 2];
        const t: Thing = { kind, x, z, rot, zone: zi, x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd };
        if (keep.some(k => overlap(k, t)) || things.some(o => overlap(o, t, 0.12))) continue;
        things.push(t);
        return true;
      }
    }
    return false;
  };
  const wallAnchors: Anchor[] = ['back', 'left', 'right'];
  const anywhere = (first?: number) => { const list = shuffle(rng, zones.map((_, i) => i)); return first === undefined ? list : [first, ...list.filter(i => i !== first)]; };
  const spread = shuffle(rng, zones.map((_, i) => i));
  if (!place('bed', anywhere(), ['back', 'left', 'right'])) return null;
  // The robot stays on its storey, so its station and a bin share the first room.
  if (!place('dock', [0], [...wallAnchors, 'front'])) return null;
  if (!place('trash', [0], [...wallAnchors, 'front'])) return null;
  let n = 0;
  for (const c of ['books', 'laundry', 'toys'] as Cat[]) if (!place(c, anywhere(spread[n++ % spread.length]), c === 'books' ? wallAnchors : [...wallAnchors, 'front'])) return null;
  for (let i = 1; i < zones.length; i++) place(pick(rng, CATS.filter(c => !things.some(t => t.kind === c && t.zone === i))), [i], wallAnchors);
  for (const s of SOURCES) if (!place(s, anywhere(), rng() < 0.3 ? ['free', ...wallAnchors] : [...wallAnchors, 'front'])) return null;
  const decor: ThingKind[] = shuffle(rng, ['cabinet', 'cabinetSmall', 'couch', 'armchair', 'lamp', 'cactus', 'tableLow', 'stool', 'cactus', 'lamp']);
  for (const k of decor.slice(0, 1 + zones.length * 2)) place(k, anywhere(), k === 'tableLow' ? ['free'] : LOW.includes(k) ? ['left', 'right', 'front'] : wallAnchors);

  const bounds = { x0: Math.min(...zones.map(r => r.x0)), x1: Math.max(...zones.map(r => r.x1)), z0: Math.min(...zones.map(r => r.z0)), z1: Math.max(...zones.map(r => r.z1)) };
  const solids = [...walls, ...rails, ...things], ground = [...zones, ...stairs, ...doorways];
  const grid = new Grid(bounds, (x, z) => ground.some(g => inside(g, x, z)) && solids.every(s => distTo(s, x, z) >= BODY));
  const start = grid.cell(mid.x, mid.z);
  if (!grid.open[start]) return null;
  grid.flood(start);
  const reachable = grid.reach.map(i => grid.at(i));
  if (things.some(t => !reachable.some(p => distTo(t, p.x, p.z) < 0.55) && !['lamp', 'cactus', 'cabinetSmall', 'stool'].includes(t.kind))) return null;
  // Places to put things need room in front of them, not just one lucky spot.
  if (things.some(t => ([...CATS, 'bricks', 'cars', 'bed'] as string[]).includes(t.kind) && reachable.filter(p => distTo(t, p.x, p.z) < 0.6 && Math.abs(heightAt({ zones, stairs }, p.x, p.z) - zones[t.zone].h) < 0.9).length < 8)) return null;
  if (!reachable.some(p => distTo({ x0: 0, x1: 0, z0: door.z, z1: door.z }, p.x, p.z) < 0.7)) return null;
  const area = zones.reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
  for (const r of zones) if (reachable.filter(p => inside(r, p.x, p.z)).length * CELL * CELL < 0.3 * (r.x1 - r.x0) * (r.z1 - r.z0)) return null;
  const rugs = zones.map((r, i) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 + 0.3, rot: 0, zone: i, style: Math.floor(rng() * 5) }));
  return { seed, template, zones, stairs, doorways, walls, rails, things, rugs, spawn: mid, door, bounds, area, grid };
}

/** The same seed and stage give the same home on every device. */
export function buildLevel(seed: number, stage: number): Level {
  for (let i = 0; i < 400; i++) { const l = tryBuild(seed, stage, i); if (l) return l; }
  return buildLevel((seed + 1) >>> 0, stage);
}

/** Moves a round body and slides it along everything solid. */
export function moveBody(solids: readonly Rect[], p: { x: number; z: number }, dx: number, dz: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15));
  for (let s = 0; s < steps; s++) {
    p.x += dx / steps; p.z += dz / steps;
    for (let k = 0; k < 2; k++) for (const r of solids) {
      const cx = Math.min(r.x1, Math.max(r.x0, p.x)), cz = Math.min(r.z1, Math.max(r.z0, p.z));
      const ox = p.x - cx, oz = p.z - cz, d = Math.hypot(ox, oz);
      if (d >= BODY) continue;
      if (d > 1e-6) { p.x = cx + (ox / d) * BODY; p.z = cz + (oz / d) * BODY; continue; }
      const out = [p.x - r.x0, r.x1 - p.x, p.z - r.z0, r.z1 - p.z], m = out.indexOf(Math.min(...out));
      if (m === 0) p.x = r.x0 - BODY; else if (m === 1) p.x = r.x1 + BODY; else if (m === 2) p.z = r.z0 - BODY; else p.z = r.z1 + BODY;
    }
  }
}
