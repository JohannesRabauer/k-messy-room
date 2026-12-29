import { describe, expect, it } from 'vitest';
import { play } from './bot';
import { applyEvent, Sim, takes, type State } from '../src/sim/sim';
import { CAT_OF, noLevels, SOURCES, withToys, type Kind } from '../src/sim/data';
import { distTo, heightAt } from '../src/sim/level';

describe('home', () => {
  it('a guest who only gets the events ends up with the same things', () => {
    const levels = { ...noLevels(), bricks: 3, craft: 2, cars: 2, snacks: 3, pet: 3, robot: 2 };
    const sim = new Sim({ mode: 'home', seed: 77, stage: 5, coins: 5000, levels });
    sim.join('a', 'a', 0);
    const mirror: State = structuredClone(sim.s);
    play(sim, ['a'], 200, e => applyEvent(mirror, e));
    expect(mirror.items.map(i => i.id).sort()).toEqual(sim.s.items.map(i => i.id).sort());
    expect(mirror.players[0].stack.map(i => i.id)).toEqual(sim.s.players[0].stack.map(i => i.id));
    expect(mirror.levels).toEqual(sim.s.levels);
  });
  it('the bed bursts when it is full, and nothing gets lost', () => {
    const sim = new Sim({ mode: 'home', seed: 3, stage: 0, levels: { ...noLevels(), arms: 6 } }), p = sim.join('a', 'a', 0), bed = sim.level.things.find(t => t.kind === 'bed')!;
    const all = [...sim.s.items].slice(0, 13);
    sim.s.items = []; p.stack = all;
    p.x = bed.x; p.z = bed.z;
    sim.shove('a');
    expect(p.stack.length).toBe(0);
    let burst = false;
    for (let i = 0; i < 60 && !burst; i++) burst = sim.update(0.05).some(e => e.e === 'burst');
    expect(burst).toBe(true);
    expect(sim.s.items.length + p.stack.length).toBeGreaterThanOrEqual(13);
  });
  it('everything can be put away in every place that takes it, from every side', () => {
    const bad: string[] = [];
    for (let stage = 0; stage < 7; stage++) for (let seed = 1; seed <= 6; seed++) {
      const sim = new Sim({ mode: 'home', seed: seed * 31, stage }), p = sim.join('a', 'a', 0), g = sim.level.grid;
      for (const t of sim.level.things) for (const k of Object.keys(CAT_OF) as Kind[]) if (takes(t, k, sim.s)) {
        const near = g.reach.map(i => g.at(i)).filter(c => distTo(t, c.x, c.z) < 0.6 && Math.abs(heightAt(sim.level, c.x, c.z) - sim.level.zones[t.zone].h) < 0.9);
        if (near.length < 8) bad.push(`${t.kind} is hard to reach in seed ${seed * 31}, home ${stage + 1}`);
        for (const c of near.filter((_, i) => i % 5 === 0)) {
          sim.s.items = []; p.x = c.x; p.z = c.z; p.stack = [{ id: 1e6, k, v: 1, x: 0, z: 0 }];
          sim.update(0.2);
          if (p.stack.some(i => i.id === 1e6)) bad.push(`${k} into ${t.kind}, seed ${seed * 31}, home ${stage + 1}`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60000);
  it('the brick box takes bricks back, but no teddy', () => {
    const sim = new Sim({ mode: 'home', seed: 3, stage: 0 }), box = sim.level.things.find(t => t.kind === 'bricks')!;
    expect(takes(box, 'brick', sim.s)).toBe(true);
    expect(takes(box, 'teddy', sim.s)).toBe(false);
    expect(takes(box, 'brick', new Sim({ mode: 'race', seed: 3, stage: 0 }).s)).toBe(false);
  });
  it('every home brings a new toy without buying it', () => {
    for (let stage = 0; stage < 9; stage++) {
      const l = withToys(noLevels(), stage);
      expect(SOURCES.filter(s => l[s] > 0).length).toBe(Math.min(5, stage + 1));
    }
  });
  it('cannot buy without money or above the top level', () => {
    const sim = new Sim({ mode: 'home', seed: 3, stage: 0, coins: 19 });
    expect(sim.buy('arms', 'a')).toBe(false);
    sim.s.coins = 1e9;
    for (let i = 0; i < 20; i++) sim.buy('arms', 'a');
    expect(sim.s.levels.arms).toBe(6);
  });
});
