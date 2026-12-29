import { describe, expect, it } from 'vitest';
import { play } from './bot';
import { Sim } from '../src/sim/sim';
import { noLevels } from '../src/sim/data';

describe('homes in a row', () => {
  it('a plain player gets through the first seven homes', () => {
    let coins = 0, levels = noLevels();
    const log: string[] = [];
    for (let stage = 0; stage < 7; stage++) {
      const sim = new Sim({ mode: 'home', seed: 100 + stage, stage, coins, levels });
      const t = play(sim, ['a'], 1800);
      log.push(`${stage + 1} ${sim.level.template}: ${Math.round(t)} s, ${sim.s.stars} stars, ${Math.round(sim.s.coins)} coins, ${JSON.stringify(sim.s.levels)}`);
      expect(sim.s.done, log.join('\n')).toBe(true);
      coins = sim.s.coins; levels = sim.s.levels;
    }
  }, 60000);
  it('four players work in the same home', () => {
    const sim = new Sim({ mode: 'home', seed: 9, stage: 5 });
    play(sim, ['a', 'b', 'c', 'd'], 900);
    expect(sim.s.done).toBe(true);
  }, 60000);
});
