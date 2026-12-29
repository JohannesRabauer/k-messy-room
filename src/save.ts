import { noLevels, SHOP, type Levels, type ShopId } from './sim/data';
import { newSeed } from './sim/rng';
import { browserLang, type Lang } from './ui/i18n';

export interface Save { v: 1; stage: number; seed: number; coins: number; stars: number; levels: Levels; name: string; ch: number; lang: Lang | null; sound: boolean; best: number | null; hints: string[]; started: boolean }
const KEY = 'k-messy-room';
export const fresh = (): Save => ({ v: 1, stage: 0, seed: newSeed(), coins: 0, stars: 0, levels: noLevels(), name: '', ch: Math.floor(Math.random() * 6), lang: null, sound: true, best: null, hints: [], started: false });

export function load(): Save {
  const s = fresh();
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (o?.v !== 1) return s;
    const num = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);
    Object.assign(s, { stage: Math.floor(num(o.stage, 0)), seed: num(o.seed, s.seed), coins: num(o.coins, 0), stars: num(o.stars, 0), name: String(o.name ?? '').slice(0, 12), ch: num(o.ch, s.ch) % 6, sound: o.sound !== false, best: typeof o.best === 'number' ? o.best : null, hints: Array.isArray(o.hints) ? o.hints : [], started: !!o.started, lang: o.lang === 'de' || o.lang === 'en' ? o.lang : null });
    for (const k of Object.keys(s.levels) as ShopId[]) s.levels[k] = Math.min(SHOP[k].max, Math.floor(num(o.levels?.[k], 0)));
  } catch { /* A broken or blocked storage starts a new game. */ }
  return s;
}
export function store(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* Private mode: play without saving. */ } }
export const langOf = (s: Save): Lang => s.lang ?? browserLang();
