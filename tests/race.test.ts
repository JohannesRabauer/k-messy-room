import { describe, expect, it } from 'vitest';
import { play } from './bot';
import { Sim } from '../src/sim/sim';

describe('race', () => {
  it('starts the same on every device and can be won in time', () => {
    const a = new Sim({ mode: 'race', seed: 12, stage: 3 }), b = new Sim({ mode: 'race', seed: 12, stage: 3 });
    expect(a.s.items).toEqual(b.s.items);
    const times: number[] = [];
    let attacks = 0;
    for (let seed = 1; seed <= 12; seed++) times.push(play(new Sim({ mode: 'race', seed, stage: 6 }), ['a'], 200, e => { if (e.e === 'attack') attacks++; }));
    expect(times.filter(t => t < 149).length).toBeGreaterThan(6);
    expect(attacks).toBeGreaterThan(0);
  }, 60000);
});
