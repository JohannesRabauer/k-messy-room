import { describe, expect, it } from 'vitest';
import { play } from './bot';
import { applyEvent, Sim, type State } from '../src/sim/sim';
import { noLevels } from '../src/sim/data';

describe('home', () => {
  it('a guest who only gets the events ends up with the same things', () => {
    const levels = { ...noLevels(), bricks: 3, craft: 2, cars: 2, snacks: 3, pet: 3, robot: 2 };
    const sim = new Sim({ mode: 'home', seed: 77, stage: 2, coins: 5000, levels });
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
  it('cannot buy without money or above the top level', () => {
    const sim = new Sim({ mode: 'home', seed: 3, stage: 0, coins: 19 });
    expect(sim.buy('arms', 'a')).toBe(false);
    sim.s.coins = 1e9;
    for (let i = 0; i < 20; i++) sim.buy('arms', 'a');
    expect(sim.s.levels.arms).toBe(6);
  });
});
