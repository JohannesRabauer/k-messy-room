import { CAT_OF, HELPERS, SHOP, SOURCES, armsOf, costOf, type ShopId } from '../src/sim/data';
import { distTo } from '../src/sim/level';
import { isContainer, speedNow, type Ev, type Sim } from '../src/sim/sim';

/** A plain player: fetches the closest things, brings them home, buys the cheapest upgrade. */
export class Bot {
  private path: Array<{ x: number; z: number }> = [];
  private emptying = false;
  constructor(private sim: Sim, private id: string, private shop = true) {}
  step(dt: number) {
    const { s, level } = this.sim, p = s.players.find(q => q.id === this.id)!, g = level.grid;
    if (this.shop && s.mode === 'home') {
      const open = ([...HELPERS, ...SOURCES] as ShopId[]).filter(i => s.levels[i] < SHOP[i].max).sort((a, b) => costOf(a, s.levels[a]) - costOf(b, s.levels[b]));
      if (open[0]) this.sim.buy(open[0], this.id);
    }
    if (!this.path.length) {
      const from = g.snap(p.x, p.z);
      if (p.stack.length >= armsOf(s.levels) || !s.items.length) this.emptying = true;
      if (!p.stack.length) this.emptying = false;
      const cells = new Set(s.items.map(i => g.snap(i.x, i.z)));
      this.path = g.path(from, this.emptying
        ? i => { const q = g.at(i); return level.things.some(t => isContainer(t) && p.stack.some(it => CAT_OF[it.k] === t.kind) && distTo(t, q.x, q.z) < 0.6); }
        : i => cells.has(i)) ?? [];
    }
    let go = speedNow(s) * 0.85 * dt;
    p.mv = this.path.length ? 1 : 0;
    while (go > 0 && this.path.length) {
      const n = this.path[0], d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d <= go) { p.x = n.x; p.z = n.z; this.path.shift(); go -= d; } else { p.x += ((n.x - p.x) / d) * go; p.z += ((n.z - p.z) / d) * go; go = 0; }
    }
  }
}

export function play(sim: Sim, ids: string[], seconds: number, onEv?: (e: Ev) => void, shop = true) {
  const bots = ids.map(i => { sim.join(i, i, 0); return new Bot(sim, i, shop); });
  let t = 0;
  for (; t < seconds; t += 0.05) { bots.forEach(b => b.step(0.05)); for (const e of sim.update(0.05)) onEv?.(e); if (sim.s.done) break; }
  return t;
}
