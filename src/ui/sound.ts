/** All sounds are made on the spot; there are no audio files. */
let ctx: AudioContext | null = null, out: GainNode;
let on = true;
export const setSound = (v: boolean) => { on = v; };
export function unlock() {
  if (!ctx) { try { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.35; out.connect(ctx.destination); } catch { return; } }
  if (ctx.state === 'suspended') void ctx.resume();
}
function tone(f: number, len: number, o: { type?: OscillatorType; vol?: number; to?: number; at?: number } = {}) {
  if (!ctx || !on) return;
  const t = ctx.currentTime + (o.at ?? 0), osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = o.type ?? 'triangle'; osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol ?? 0.4, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(g).connect(out); osc.start(t); osc.stop(t + len + 0.02);
}
function noise(len: number, freq: number, vol: number, at = 0) {
  if (!ctx || !on) return;
  const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(ctx.currentTime + at);
}
const SCALE = [0, 2, 4, 7, 9];
const note = (n: number) => 392 * 2 ** ((SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12);
export const sfx = {
  pick: (n: number) => tone(260 + n * 22, 0.09, { to: 420 + n * 26, vol: 0.25 }),
  put: (combo: number) => { tone(note(Math.min(16, combo - 1)), 0.16, { vol: 0.35 }); tone(note(Math.min(16, combo - 1)) * 2, 0.1, { type: 'sine', vol: 0.15, at: 0.02 }); },
  buy: () => [0, 2, 4, 5].forEach((n, i) => tone(note(n), 0.18, { at: i * 0.07 })),
  no: () => tone(180, 0.18, { to: 120, type: 'square', vol: 0.12 }),
  knock: () => [0, 0.17, 0.34].forEach(a => { noise(0.08, 500, 1.6, a); tone(130, 0.09, { to: 80, vol: 0.6, at: a }); }),
  visit: (stars: number) => { if (!stars) { tone(300, 0.5, { to: 150, vol: 0.3 }); return; } for (let i = 0; i < stars; i++) { tone(note(3 + i * 2), 0.35, { at: 0.15 + i * 0.22 }); tone(note(5 + i * 2), 0.35, { at: 0.15 + i * 0.22, vol: 0.2 }); } },
  shove: () => { noise(0.3, 900, 0.7); tone(220, 0.25, { to: 90, vol: 0.25 }); },
  creak: () => [0, 0.5, 1, 1.5, 2].forEach(a => tone(110, 0.3, { type: 'sawtooth', to: 190, vol: 0.1, at: a })),
  burst: () => { noise(0.6, 1800, 1.4); tone(160, 0.5, { to: 45, vol: 0.7 }); },
  ouch: () => tone(700, 0.22, { to: 330, type: 'square', vol: 0.1 }),
  full: () => { tone(240, 0.1, { to: 200, vol: 0.3 }); tone(190, 0.14, { to: 150, vol: 0.3, at: 0.1 }); },
  dash: () => noise(0.18, 2600, 0.35),
  count: (last: boolean) => tone(last ? 784 : 392, last ? 0.4 : 0.15),
  dump: () => { tone(900, 0.5, { to: 160, type: 'sine', vol: 0.3 }); noise(0.3, 700, 0.8, 0.45); },
  win: () => [0, 2, 4, 5, 7, 9, 10].forEach((n, i) => tone(note(n), 0.3, { at: i * 0.09 }))
};
