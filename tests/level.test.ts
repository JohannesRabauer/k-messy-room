import { describe, expect, it } from 'vitest';
import { CATS, SOURCES } from '../src/sim/data';
import { buildLevel, distTo, heightAt, moveBody, RISE } from '../src/sim/level';
import { solidsOf } from '../src/sim/sim';
import { noLevels } from '../src/sim/data';

describe('random homes', () => {
  for (let stage = 0; stage < 8; stage++) it(`stage ${stage + 1}: 60 seeds are complete and reachable`, () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const l = buildLevel(seed * 7919, stage), pts = l.grid.reach.map(i => l.grid.at(i));
      expect(l.seed).toBe(seed * 7919);
      for (const k of [...CATS, ...SOURCES, 'bed', 'dock']) {
        const t = l.things.find(q => q.kind === k);
        if (!t || !pts.some(p => distTo(t, p.x, p.z) < 0.6)) bad.push(`${k} in seed ${seed}`);
      }
      for (const z of l.zones) if (!pts.some(p => p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1)) bad.push(`a room in seed ${seed}`);
    }
    expect(bad).toEqual([]);
  }, 60000);
  it('is the same for the same seed', () => {
    const strip = (s: number) => { const { grid, ...l } = buildLevel(s, 6); return JSON.stringify([l, grid.reach.length]); };
    expect(strip(42)).toBe(strip(42));
    expect(strip(42)).not.toBe(strip(43));
  });
  it('two-storey homes can be walked up, and walls hold', () => {
    const l = buildLevel(5, 3), solids = solidsOf(l, noLevels(), 'home'), st = l.stairs[0], p = { x: (st.x0 + st.x1) / 2, z: st.z1 + 0.8 };
    expect(heightAt(l, p.x, p.z)).toBe(0);
    for (let i = 0; i < 100; i++) moveBody(solids, p, 0, -0.05);
    expect(heightAt(l, p.x, p.z)).toBe(RISE);
    for (let i = 0; i < 400; i++) moveBody(solids, p, 0.3, -0.4);
    expect(p.x).toBeLessThan(l.bounds.x1); expect(p.z).toBeGreaterThan(l.bounds.z0);
  });
});
