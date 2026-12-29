import { buildLevel, distTo, heightAt, inside, type Level, type Rect, type Thing } from './level';
import { makeRng, pick, type Rng } from './rng';
import {
  ATTACK_EVERY, BED_MAX, CAT_OF, CATS, COMBO_TIME, EVERYDAY, FLOOR_MAX, INSPECT_EVERY, KNOCK, RACE_TIME, SHOP, SOURCE, SOURCES, TAKES_BACK,
  armsOf, costOf, grabOf, noLevels, robotCargo, robotSpeed, speedOf, starGoal, starsFor, withToys,
  type Kind, type Levels, type ShopId, type Source
} from './data';

export interface Item { id: number; k: Kind; v: number; x: number; z: number }
export interface Player { id: string; name: string; ch: number; x: number; z: number; r: number; mv: number; stack: Item[]; combo: number; comboT: number }
export interface Actor { x: number; z: number; r: number; on: number; carry: Kind | null }
export type Mode = 'home' | 'race';

/** Everything a guest needs to know. Plain data, so it can be sent as it is. */
export interface State {
  mode: Mode; stage: number; seed: number; items: Item[]; players: Player[]; levels: Levels;
  coins: number; stars: number; goal: number; chaos: number; timer: number; visit: number; bed: number; done: boolean;
  left: number; robot: Actor | null; pet: Actor | null;
}

export type Ev =
  | { e: 'add'; it: Item; fx: number; fz: number; how: 'toss' | 'slide' | 'fall' }
  | { e: 'pick'; id: number; p: string }
  | { e: 'put'; id: number; p: string; c: number; pay: number; combo: number }
  | { e: 'rpick'; id: number }
  | { e: 'rput'; pay: number }
  | { e: 'stash'; p: string; n: number }
  | { e: 'creak' } | { e: 'burst' } | { e: 'knock' }
  | { e: 'visit'; stars: number; pay: number; found: boolean }
  | { e: 'goal' }
  | { e: 'buy'; id: ShopId; p: string }
  | { e: 'ouch'; p: string }
  | { e: 'ride' } | { e: 'steal' }
  | { e: 'attack'; p: string; n: number }
  | { e: 'dump'; n: number; from: string }
  | { e: 'finish'; time: number };

export const isContainer = (t: Thing) => (CATS as string[]).includes(t.kind);
const isSource = (t: Thing) => (SOURCES as string[]).includes(t.kind);
/** Whether a thing can be tidied away here. The brick box and the car track take their own toys back. */
export const takes = (t: Thing, k: Kind, s: Pick<State, 'mode' | 'levels'>) =>
  isContainer(t) ? CAT_OF[k] === t.kind : isSource(t) && s.mode === 'home' && s.levels[t.kind as Source] > 0 && TAKES_BACK[t.kind as Source] === k;

/** What blocks a child: walls, furniture and the toys bought so far. */
export function solidsOf(l: Level, levels: Levels, mode: Mode): Rect[] {
  return [...l.walls, ...l.rails, ...l.things.filter(t => isSource(t) ? mode === 'home' && levels[t.kind as Source] > 0 : t.kind === 'dock' ? mode === 'home' && levels.robot > 0 : true)];
}
export const raceLevels = (): Levels => ({ ...noLevels(), arms: 2, shoes: 2, grabber: 1 });
export const speedNow = (s: State) => speedOf(s.levels) * (s.mode === 'home' && s.chaos > 0.85 ? 0.8 : 1);
export const nearBed = (l: Level, p: { x: number; z: number }) => l.things.some(t => t.kind === 'bed' && distTo(t, p.x, p.z) < 0.9);

/** Changes to the lists, shared by the host and the guests so both stay the same. */
export function applyEvent(s: State, ev: Ev) {
  switch (ev.e) {
    case 'add': s.items.push(ev.it); break;
    case 'rpick': s.items = s.items.filter(i => i.id !== ev.id); break;
    case 'pick': {
      const i = s.items.findIndex(x => x.id === ev.id), p = s.players.find(x => x.id === ev.p);
      if (i >= 0) { const [it] = s.items.splice(i, 1); p?.stack.push(it); }
      break;
    }
    case 'put': { const p = s.players.find(x => x.id === ev.p); if (p) p.stack = p.stack.filter(i => i.id !== ev.id); break; }
    case 'stash': { const p = s.players.find(x => x.id === ev.p); if (p) p.stack = []; break; }
    case 'buy': s.levels[ev.id]++; break;
  }
}

interface Walker extends Actor { path: Array<{ x: number; z: number }>; wait: number }

export interface Start { mode: Mode; seed: number; stage: number; coins?: number; stars?: number; levels?: Levels }

export class Sim {
  readonly level: Level;
  readonly s: State;
  private out: Ev[] = [];
  private rng: Rng;
  private nextId = 1;
  private spawnT = 2;
  private sourceT: Record<Source, number> = { bricks: 2, craft: 4, cars: 3, snacks: 5, pet: 6 };
  private stash: Item[] = [];
  private burstT = 0;
  private pickT: Record<string, number> = {};
  private putT: Record<string, number> = {};
  private ouchT: Record<string, number> = {};
  private robot: (Walker & { cargo: Item[]; ride: number }) | null = null;
  private pet: (Walker & { rideCool: number; loot: number }) | null = null;
  private time = 0;
  private spots: Array<{ x: number; z: number }>;

  constructor(o: Start) {
    this.level = buildLevel(o.seed, o.stage);
    this.rng = makeRng(o.mode === 'race' ? o.seed ^ 0x5bd1e995 : (Math.random() * 2 ** 32) >>> 0);
    this.spots = this.level.grid.reach.map(i => this.level.grid.at(i)).filter(p => !this.level.stairs.some(st => inside(st, p.x, p.z, 0.2)));
    this.s = {
      mode: o.mode, stage: o.stage, seed: o.seed, items: [], players: [], levels: o.mode === 'race' ? raceLevels() : withToys(o.levels ?? noLevels(), o.stage),
      coins: o.coins ?? 0, stars: o.stars ?? 0, goal: starGoal(o.stage), chaos: 0, timer: o.mode === 'race' ? RACE_TIME : INSPECT_EVERY + 15, visit: 0, bed: 0, done: false,
      left: 0, robot: null, pet: null
    };
    const n = o.mode === 'race' ? 32 + this.level.zones.length * 4 : Math.round(this.level.area * 0.2);
    for (let i = 0; i < n; i++) {
      const p = this.spot();
      this.s.items.push({ id: this.nextId++, k: o.mode === 'race' ? pick(this.rng, [...EVERYDAY, 'brick', 'car', 'can', 'banana'] as Kind[]) : pick(this.rng, EVERYDAY), v: this.base(), ...p });
    }
    this.measure();
  }

  private base() { return 1.35 ** this.s.stage; }
  private emit(ev: Ev) { applyEvent(this.s, ev); this.out.push(ev); }
  private spot(near?: { x: number; z: number }, reach = 99) {
    const l = this.level;
    if (near && reach < 50) {
      const h = heightAt(l, near.x, near.z);
      const close = this.spots.filter(p => { const d = Math.hypot(p.x - near.x, p.z - near.z); return d > 0.8 && d < reach && Math.abs(heightAt(l, p.x, p.z) - h) < 0.1; });
      if (close.length) return { ...pick(this.rng, close) };
    }
    return { ...pick(this.rng, this.spots) };
  }
  private add(k: Kind, v: number, from: { x: number; z: number }, to: { x: number; z: number }, how: 'toss' | 'slide' | 'fall') {
    this.emit({ e: 'add', it: { id: this.nextId++, k, v, x: to.x, z: to.z }, fx: from.x, fz: from.z, how });
  }
  private measure() {
    const s = this.s;
    s.chaos = Math.min(1, s.items.length / (this.level.area * 0.33));
    s.left = s.items.length + s.players.reduce((a, p) => a + p.stack.length, 0);
    s.bed = this.stash.length;
  }

  join(id: string, name: string, ch: number): Player {
    const old = this.s.players.find(p => p.id === id);
    if (old) return old;
    const p: Player = { id, name, ch, x: this.level.spawn.x + (this.s.players.length % 2) * 0.7 - 0.35, z: this.level.spawn.z + Math.floor(this.s.players.length / 2) * 0.7 - 0.35, r: 0, mv: 0, stack: [], combo: 0, comboT: 0 };
    this.s.players.push(p);
    return p;
  }
  leave(id: string) {
    const p = this.s.players.find(q => q.id === id);
    if (!p) return;
    const stack = p.stack;
    this.s.players = this.s.players.filter(q => q !== p);
    for (const it of stack) this.add(it.k, it.v, p, this.spot(p, 2), 'toss');
  }

  /** The one button next to the bed: everything you carry disappears underneath. */
  shove(id: string) {
    const p = this.s.players.find(q => q.id === id);
    if (!p || !p.stack.length || this.s.mode !== 'home' || this.burstT > 0 || !nearBed(this.level, p)) return;
    this.stash.push(...p.stack);
    this.emit({ e: 'stash', p: id, n: p.stack.length });
    if (this.stash.length >= BED_MAX) { this.burstT = 2.5; this.out.push({ e: 'creak' }); }
  }
  buy(id: ShopId, by: string): boolean {
    const s = this.s, lv = s.levels[id];
    if (s.mode !== 'home' || !SHOP[id] || lv >= SHOP[id].max || s.coins < costOf(id, lv)) return false;
    s.coins -= costOf(id, lv);
    this.emit({ e: 'buy', id, p: by });
    return true;
  }
  /** Mess sent over by another player in versus mode. */
  dump(n: number, from: string) {
    if (this.s.done) return;
    this.out.push({ e: 'dump', n, from });
    for (let i = 0; i < n; i++) { const p = this.spot(); this.add(pick(this.rng, EVERYDAY), 1, p, p, 'fall'); }
  }

  update(dt: number): Ev[] {
    const s = this.s;
    this.time += dt;
    for (const p of s.players) this.hands(p, dt);
    if (s.mode === 'race') this.race(dt); else this.home(dt);
    this.measure();
    if (s.mode === 'race' && !s.done && s.left === 0) { s.done = true; this.out.push({ e: 'finish', time: RACE_TIME - s.timer }); }
    const ev = this.out;
    this.out = [];
    return ev;
  }

  private race(dt: number) {
    if (this.s.done) return;
    this.s.timer = Math.max(0, this.s.timer - dt);
    if (this.s.timer === 0) { this.s.done = true; this.out.push({ e: 'finish', time: RACE_TIME }); }
  }

  private hands(p: Player, dt: number) {
    const s = this.s, id = p.id;
    if (p.comboT > 0 && (p.comboT -= dt) <= 0) p.combo = 0;
    this.pickT[id] = (this.pickT[id] ?? 0) - dt; this.putT[id] = (this.putT[id] ?? 0) - dt; this.ouchT[id] = (this.ouchT[id] ?? 0) - dt;
    if (s.mode === 'race' && s.done) return;
    const full = p.stack.length >= armsOf(s.levels);
    if (!full && this.pickT[id] <= 0) {
      let best: Item | null = null, near = grabOf(s.levels);
      const h = heightAt(this.level, p.x, p.z);
      for (const it of s.items) { const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < near && Math.abs(heightAt(this.level, it.x, it.z) - h) < 0.7) { near = d; best = it; } }
      if (best) { this.emit({ e: 'pick', id: best.id, p: id }); this.pickT[id] = 0.08; }
    } else if (full && p.mv > 0 && this.ouchT[id] <= 0 && s.items.some(it => it.k === 'brick' && Math.hypot(it.x - p.x, it.z - p.z) < 0.3)) {
      this.ouchT[id] = 3; this.out.push({ e: 'ouch', p: id });
    }
    if (p.stack.length && this.putT[id] <= 0) {
      const h = heightAt(this.level, p.x, p.z);
      for (let c = 0; c < this.level.things.length; c++) {
        const t = this.level.things[c];
        if (distTo(t, p.x, p.z) > 0.95 || Math.abs(this.level.zones[t.zone].h - h) > 0.9) continue;
        const it = [...p.stack].reverse().find(i => takes(t, i.k, s));
        if (!it) continue;
        p.combo++; p.comboT = COMBO_TIME;
        const pay = s.mode === 'home' ? this.pay(it.v * (1 + Math.min(20, p.combo - 1) * 0.05)) : 0;
        s.coins += pay;
        this.emit({ e: 'put', id: it.id, p: id, c, pay, combo: p.combo });
        if (s.mode === 'race' && p.combo % ATTACK_EVERY === 0) this.out.push({ e: 'attack', p: id, n: 3 });
        this.putT[id] = 0.1;
        break;
      }
    }
  }
  private pay(v: number) {
    const s = this.s, mood = s.chaos > 0.85 ? 0.6 : s.chaos < 0.15 ? 1.25 : 1;
    return Math.max(1, Math.round(v * 1.25 ** s.levels.boxes * mood));
  }

  private home(dt: number) {
    const s = this.s, l = this.level;
    // Inspection. The toys hold their breath while the parent is on the way.
    const before = s.timer;
    s.timer -= dt;
    if (before > KNOCK && s.timer <= KNOCK) this.out.push({ e: 'knock' });
    if (s.visit > 0) s.visit -= dt;
    if (s.timer <= 0) this.inspect();
    const calm = s.timer <= KNOCK || s.visit > 0;

    if (this.burstT > 0 && (this.burstT -= dt) <= 0) this.burst();
    if (this.stash.length > 6 && this.burstT <= 0 && this.rng() < dt * 0.02 * (this.stash.length - 6)) { this.burstT = 2.5; this.out.push({ e: 'creak' }); }

    const crowd = 1 + 0.6 * Math.max(0, s.players.length - 1);
    if (!calm && s.items.length < Math.min(FLOOR_MAX, l.area * 0.45)) {
      this.spawnT -= dt * crowd * (1 + 0.15 * s.stage);
      if (this.spawnT <= 0) { this.spawnT = 4; const p = this.spot(); this.add(pick(this.rng, EVERYDAY), this.base(), p, p, 'fall'); }
      for (const src of SOURCES) {
        const lv = s.levels[src];
        if (!lv || src === 'pet') continue;
        this.sourceT[src] -= dt * crowd * (1 + 0.25 * (lv - 1));
        if (this.sourceT[src] > 0) continue;
        this.sourceT[src] = SOURCE[src].every;
        const t = l.things.find(q => q.kind === src)!;
        this.add(pick(this.rng, SOURCE[src].kinds), this.worth(src), t, this.spot(t, SOURCE[src].reach), src === 'cars' ? 'slide' : 'toss');
      }
    }
    this.moveRobot(dt);
    this.movePet(dt, calm);
  }
  private worth(src: Source) { return SOURCE[src].pay * (1 + 0.6 * (this.s.levels[src] - 1)) * this.base(); }

  private inspect() {
    const s = this.s;
    let stars = starsFor(s.chaos);
    const found = this.stash.length > 0 && this.rng() < 0.08 * this.stash.length;
    if (found) { stars = Math.max(0, stars - 1); this.burst(); }
    const pay = Math.round(stars * 12 * this.base() * 1.25 ** s.levels.boxes);
    s.coins += pay; s.stars += stars; s.visit = 4; s.timer = INSPECT_EVERY;
    this.out.push({ e: 'visit', stars, pay, found });
    if (!s.done && s.stars >= s.goal) { s.done = true; this.out.push({ e: 'goal' }); }
  }
  private burst() {
    const bed = this.level.things.find(t => t.kind === 'bed')!, items = this.stash;
    this.stash = []; this.burstT = 0;
    this.out.push({ e: 'burst' });
    for (const it of items) this.add(it.k, it.v, bed, this.spot(bed, 4.5), 'toss');
  }

  /** Walks along the path; true when it has arrived. */
  private walk(w: Walker, speed: number, dt: number) {
    let go = speed * dt;
    while (go > 0 && w.path.length) {
      const n = w.path[0], dx = n.x - w.x, dz = n.z - w.z, d = Math.hypot(dx, dz);
      if (d > 1e-4) {
        const turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - w.r), Math.cos(Math.atan2(dx, dz) - w.r));
        w.r += turn * Math.min(1, dt * 10);
      }
      if (d <= go) { w.x = n.x; w.z = n.z; w.path.shift(); go -= d; } else { w.x += (dx / d) * go; w.z += (dz / d) * go; go = 0; }
    }
    return w.path.length === 0;
  }
  private moveRobot(dt: number) {
    const s = this.s, g = this.level.grid;
    if (!s.levels.robot) return;
    const dock = this.level.things.find(t => t.kind === 'dock')!, bin = this.level.things.find(t => t.kind === 'trash' && t.zone === 0)!;
    if (!this.robot) { const p = g.at(g.snap(dock.x, dock.z)); this.robot = { ...p, r: 0, on: 1, carry: null, path: [], wait: 1, cargo: [], ride: 0 }; }
    const r = this.robot;
    if (r.ride > 0) {
      r.ride -= dt;
      r.r += dt * 9;
      if (r.cargo.length && this.rng() < dt * 2) { const it = r.cargo.pop()!; this.add(it.k, it.v, r, this.spot(r, 3), 'toss'); }
    } else {
      const arrived = this.walk(r, robotSpeed(s.levels), dt);
      for (const it of s.items) if (r.cargo.length < robotCargo(s.levels) && CAT_OF[it.k] === 'trash' && Math.hypot(it.x - r.x, it.z - r.z) < 0.5) { r.cargo.push(it); this.emit({ e: 'rpick', id: it.id }); break; }
      if (r.cargo.length && distTo(bin, r.x, r.z) < 0.6) {
        const pay = r.cargo.reduce((a, it) => a + this.pay(it.v), 0);
        r.cargo = []; s.coins += pay;
        this.out.push({ e: 'rput', pay });
      }
      if (arrived && (r.wait -= dt) <= 0) {
        r.wait = 0.4;
        const h = heightAt(this.level, r.x, r.z), full = r.cargo.length >= robotCargo(s.levels);
        const targets = new Set(full ? [] : s.items.filter(it => CAT_OF[it.k] === 'trash' && Math.abs(heightAt(this.level, it.x, it.z) - h) < 0.1).map(it => g.snap(it.x, it.z)));
        const goal = targets.size ? (i: number) => targets.has(i) : r.cargo.length ? (i: number) => { const p = g.at(i); return distTo(bin, p.x, p.z) < 0.5; } : null;
        r.path = (goal && g.path(g.snap(r.x, r.z), goal)) || [];
      }
    }
    s.robot = { x: r.x, z: r.z, r: r.r, on: r.path.length || r.ride > 0 ? 1 : 0, carry: null };
  }
  private movePet(dt: number, calm: boolean) {
    const s = this.s, g = this.level.grid, lv = s.levels.pet;
    if (!lv) return;
    if (!this.pet) { const b = this.level.things.find(t => t.kind === 'pet')!, p = g.at(g.snap(b.x, b.z)); this.pet = { ...p, r: 0, on: 1, carry: null, path: [], wait: 1, rideCool: 10, loot: 0 }; }
    const p = this.pet, r = this.robot;
    p.rideCool -= dt;
    if (r && r.ride > 0 && p.on === 2) { p.x = r.x; p.z = r.z; p.r = r.r; }
    else {
      p.on = 1;
      if (this.walk(p, p.carry ? 2.6 : 1.7, dt) && (p.wait -= dt) <= 0) {
        if (p.carry) { this.add(p.carry, this.worth('pet'), p, { x: p.x, z: p.z }, 'toss'); p.carry = null; p.loot = SOURCE.pet.every / (1 + 0.25 * (lv - 1)); }
        const basket = this.level.things.find(t => t.kind === 'laundry')!;
        if (p.loot <= 0 && distTo(basket, p.x, p.z) < 0.7) { p.carry = pick(this.rng, SOURCE.pet.kinds); this.out.push({ e: 'steal' }); }
        const hungry = p.loot <= 0 && !p.carry && !calm && s.items.length < FLOOR_MAX, to = g.cell(...Object.values(this.spot()) as [number, number]);
        p.path = g.path(g.snap(p.x, p.z), hungry ? i => { const q = g.at(i); return distTo(basket, q.x, q.z) < 0.6; } : i => i === to) ?? [];
        if (!p.carry && !hungry) p.path = p.path.slice(0, 14);
        p.wait = p.carry || hungry ? 0 : 0.8;
      }
      p.loot -= dt;
      if (r && r.ride <= 0 && p.rideCool <= 0 && !p.carry && Math.hypot(r.x - p.x, r.z - p.z) < 0.8 && Math.abs(heightAt(this.level, r.x, r.z) - heightAt(this.level, p.x, p.z)) < 0.2) {
        r.ride = 5; p.on = 2; p.rideCool = 45; p.path = [];
        this.out.push({ e: 'ride' });
      }
    }
    s.pet = { x: p.x, z: p.z, r: p.r, on: p.on === 2 ? 2 : p.path.length ? 1 : 0, carry: p.carry };
  }
}
