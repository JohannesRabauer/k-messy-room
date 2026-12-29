import '@fontsource-variable/fredoka';
import './style.css';
import qrcode from 'qrcode-generator';
import { Net, PROTOCOL, cleanCode, type Msg, type NetError } from './net/net';
import { langOf, load, store, fresh } from './save';
import { armsOf, CAT_OF, costOf, grabOf, HELPERS, KNOCK, newToy, RACE_ROUNDS, SHOP, type ShopId } from './sim/data';
import { heightAt, moveBody, type Level, type Rect } from './sim/level';
import { newSeed } from './sim/rng';
import { applyEvent, nearBed, Sim, solidsOf, speedNow, type Ev, type Player, type State } from './sim/sim';
import { buildLevel } from './sim/level';
import { Controls } from './ui/controls';
import { btn, h, put } from './ui/dom';
import { getLang, setLang, t, type Key, type Lang } from './ui/i18n';
import { setSound, sfx, unlock } from './ui/sound';
import { loadModels, COLORS, PLAYER_COLORS } from './view/models';
import { View } from './view/view';

const $ = (id: string) => document.getElementById(id)!;
const screenEl = $('screen'), hud = $('hud'), noteEl = $('note'), hintEl = $('hints');
const save = load();
setLang(langOf(save)); setSound(save.sound);
let view!: View;                      // Needs the models, so it is made after loading.
const controls = new Controls($('game'), $('stick'), $('stick').firstElementChild as HTMLElement);

type Phase = 'menu' | 'lobby' | 'home' | 'race';
interface Person { id: string; name: string; ch: number }
interface Row { id: string; name: string; left: number; total: number; done: boolean; time: number; pts: number; gain: number }

let phase: Phase = 'menu';
let sim: Sim | null = null;           // Missing only on a guest in co-op, who mirrors the host.
let state: State;
let level: Level;
let solids: Rect[] = [], solidKey = '';
let me = 'host';
let net: Net | null = null;
let people: Person[] = [];
let lobbyMode: 'home' | 'race' = 'home';
let paused = false, shopOpen = false, dialog = false;
let countdown = 0;
let dashT = 0, dashCool = 0, ouchT = 0, dir = { x: 0, z: 1 };
let outbox: Ev[] = [], tickT = 0, saveT = 0, boardT = 0;
let race: { round: number; rows: Row[]; over: boolean; seed: number; stage: number; grace: number; sentDone: boolean } | null = null;
let wake: WakeLockSentinel | null = null;

const myName = () => save.name.trim() || (getLang() === 'de' ? 'Kind' : 'Kid');
const online = () => !!net;
const isHost = () => !net || net.host;

// ---------------------------------------------------------------- short messages

const notes: Array<{ e: HTMLElement; t: number; key?: string }> = [];
function note(text: string, sec = 3, key?: string) {
  if (key) { const old = notes.find(n => n.key === key); if (old) { put(old.e, text); old.t = sec; return; } }
  const e = h('div', {}, text);
  noteEl.append(e); notes.push({ e, t: sec, key });
  while (notes.length > 2) notes.shift()!.e.remove();
}
function dropNote(key: string) { const i = notes.findIndex(n => n.key === key); if (i >= 0) notes.splice(i, 1)[0].e.remove(); }
function clearNotes() { notes.splice(0).forEach(n => n.e.remove()); }

// ---------------------------------------------------------------- screens

function show(...els: HTMLElement[]) { screenEl.className = ''; screenEl.replaceChildren(...els); }
function modal(el: HTMLElement) { show(el); screenEl.className = 'shade'; (el.querySelector('button.main') as HTMLElement | null)?.focus({ preventScroll: true }); }
function clearScreen() { show(); shopOpen = dialog = false; controls.enabled = phase === 'home' || phase === 'race'; }

function kidPicker() {
  const name = h('input', { maxlength: 12, value: save.name, autocomplete: 'off', id: 'name', enterkeyhint: 'done' });
  name.addEventListener('input', () => { save.name = name.value; store(save); });
  name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur(); });
  const turn = (d: number) => { save.ch = (save.ch + d + 6) % 6; const p = state.players.find(q => q.id === me); if (p) p.ch = save.ch; store(save); };
  return h('div', { class: 'row' },
    h('div', { class: 'grow' }, h('label', { for: 'name' }, t('name')), name),
    h('div', {}, h('label', {}, t('child')), h('div', { class: 'kid' }, h('button', { type: 'button', 'aria-label': t('prev'), onclick: () => turn(-1) }, '‹'), h('button', { type: 'button', 'aria-label': t('next'), onclick: () => turn(1) }, '›'))));
}

function menu() {
  stopNet();
  phase = 'menu'; race = null; paused = false; hud.hidden = true; clearNotes(); clearScreen();
  startSim(new Sim({ mode: 'home', seed: save.seed, stage: save.stage, coins: save.coins, stars: save.stars, levels: save.levels }), 'host');
  show(h('main', { class: 'sheet menu' },
    h('h1', {}, t('title')), h('p', { class: 'tag' }, t('tag')), kidPicker(),
    btn(save.started ? t('cont', save.stage + 1) : t('play'), () => { unlock(); playHome(); }, 'main'),
    btn(t('together'), () => { unlock(); together(); }),
    btn(t('speed'), () => { unlock(); startRace(newSeed(), 6, 0); }),
    h('div', { class: 'foot' }, h('button', { class: 'link', type: 'button', onclick: settings }, t('settings')))));
}

function settings() {
  const reset = btn(t('reset'), () => {
    dialog = true;
    modal(h('div', { class: 'sheet center', role: 'dialog' }, h('h2', {}, t('reset')), h('p', {}, t('resetAsk')),
      btn(t('resetYes'), () => { const keep = { name: save.name, ch: save.ch, lang: save.lang, sound: save.sound }; Object.assign(save, fresh(), keep); store(save); menu(); }), btn(t('cancel'), settings, 'main')));
  });
  show(h('main', { class: 'sheet menu' }, h('h2', {}, t('settings')),
    h('div', { class: 'row' }, h('span', { class: 'grow' }, t('lang')), ...(['de', 'en'] as Lang[]).map(l => btn(l === 'de' ? 'Deutsch' : 'English', () => { save.lang = l; store(save); setLang(l); settings(); }, 'small', { 'aria-pressed': getLang() === l, style: getLang() === l ? 'outline:3px solid var(--red)' : '' }))),
    h('div', { class: 'row' }, h('span', { class: 'grow' }, t('sound')), soundBtn()),
    reset, btn(t('back'), menu, 'main'),
    h('div', { class: 'foot' }, h('a', { href: 'https://rabauer.dev/impressum/', target: '_blank', rel: 'noopener' }, t('imprint')), h('a', { href: './privacy.html', target: '_blank', rel: 'noopener' }, t('privacy')), h('span', {}, t('credits')))));
}
const soundBtn = () => { const b = btn(save.sound ? t('on') : t('off'), () => { save.sound = !save.sound; setSound(save.sound); store(save); put(b, save.sound ? t('on') : t('off')); if (save.sound) { unlock(); sfx.pick(3); } }, 'small'); return b; };

function together(error?: string, code = '') {
  stopNet();
  phase = 'menu';
  const input = h('input', { class: 'code', maxlength: 5, value: code, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', id: 'code' }), msg = h('p', { class: 'err', role: 'alert' }, error ?? '');
  msg.hidden = !error;
  const busy = (text: string) => { msg.hidden = false; msg.className = ''; put(msg, text); el.querySelectorAll('button').forEach(b => { b.disabled = true; }); };
  const joinIt = () => { const c = cleanCode(input.value); if (c.length !== 5) { input.focus(); return; } busy(t('joining')); void join(c); };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') joinIt(); });
  const el = h('main', { class: 'sheet menu' }, h('h2', {}, t('together')), h('p', { class: 'tag' }, t('togetherText')), kidPicker(),
    btn(t('open'), () => { busy(t('opening')); void open(); }, code ? '' : 'main'),
    h('div', {}, h('label', { for: 'code' }, t('enter')), h('div', { class: 'row' }, h('div', { class: 'grow' }, input), btn(t('join'), joinIt, code ? 'main' : ''))),
    msg, btn(t('back'), menu, 'small'));
  show(el);
}

function lobby() {
  phase = 'lobby'; hud.hidden = true; clearNotes(); clearScreen(); controls.enabled = false;
  drawLobby();
}
function drawLobby() {
  if (phase !== 'lobby' || !net) return;
  const link = `${location.origin}${location.pathname}?room=${net.code}`;
  const list = h('ul', { class: 'people' }, ...people.map((p, i) => h('li', {}, h('span', { class: 'dot', style: `background:${PLAYER_COLORS[i]}` }), p.name + (p.id === me ? ` (${t('you')})` : ''))));
  const modes = h('div', { class: 'modes' }, ...([['home', 'coop', 'coopText'], ['race', 'versus', 'versusText']] as const).map(([m, a, b]) =>
    h('button', { type: 'button', 'aria-pressed': lobbyMode === m, disabled: !net!.host, onclick: () => { lobbyMode = m; sendLobby(); drawLobby(); } }, h('b', {}, t(a)), t(b))));
  const share = btn(t('share'), async () => {
    try { if (navigator.share && controls.touch) await navigator.share({ title: t('title'), url: link }); else { await navigator.clipboard.writeText(link); put(share, t('copied')); } } catch { /* The player closed the share window. */ }
  }, 'small');
  const few = lobbyMode === 'race' && people.length < 2;
  const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
  show(h('main', { class: 'sheet menu' },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('label', {}, t('code')), h('div', { class: 'bigcode', style: 'text-align:left' }, net.code), net.host && share), net.host && h('img', { class: 'qr', alt: 'QR', src: qr.createDataURL(5, 8) })),
    list, modes,
    net.host ? btn(t('start'), hostStart, 'main', { disabled: few }) : h('p', {}, t('waitHost')),
    net.host && few ? h('p', {}, t('needTwo')) : null,
    btn(t('leave'), () => together(), 'small')));
}

// ---------------------------------------------------------------- playing

function startSim(s: Sim, id: string) {
  sim = s; me = id; state = s.s; level = s.level; outbox = [];
  s.join(id, myName(), save.ch);
  view.load(level, state);
  solidKey = '';
}
function startMirror(s: State) {
  sim = null; state = s; level = buildLevel(s.seed, s.stage); solidKey = '';
  view.load(level, state);
}
function enter(p: 'home' | 'race') {
  phase = p; paused = false; dashT = dashCool = ouchT = 0;
  controls.clear(); clearNotes(); clearScreen(); buildHud(); hud.hidden = false;
  if ('wakeLock' in navigator) navigator.wakeLock.request('screen').then(w => { wake = w; }, () => {});
}
function playHome() {
  save.started = true;
  startSim(new Sim({ mode: 'home', seed: save.seed, stage: save.stage, coins: save.coins, stars: save.stars, levels: save.levels }), 'host');
  if (net) for (const p of people) if (p.id !== me) sim!.join(p.id, p.name, p.ch);
  enter('home');
  if (net) net.send({ t: 'home', s: state });
  welcome();
  keep();
}
function welcome() {
  const toy = newToy(state.stage);
  note(`${t('home', state.stage + 1)}: ${t(`t_${level.template}` as Key)}. ${toy ? `${t('newToy', t(toy))} ${t(`${toy}_d` as Key)}` : t('wilder')}`, 5);
}
function keep() {
  if (phase !== 'home' || !sim) return;
  Object.assign(save, { stage: state.stage, seed: state.seed, coins: state.coins, stars: state.stars, levels: { ...state.levels } });
  store(save);
}
function nextHome() {
  if (!isHost()) return;
  save.stage = state.stage + 1; save.seed = newSeed(); save.coins = state.coins; save.stars = 0; save.levels = { ...state.levels };
  playHome();
}

function startRace(seed: number, stage: number, round: number) {
  const s = new Sim({ mode: 'race', seed, stage });
  if (!race || round <= 1) race = { round, rows: [], over: false, seed, stage, grace: 0, sentDone: false };
  Object.assign(race, { round, over: false, seed, stage, grace: 0, sentDone: false });
  startSim(s, net ? net.id : 'host');
  race.rows = people.length && net ? people.map(p => ({ id: p.id, name: p.name, left: s.s.left, total: s.s.left, done: false, time: 0, pts: race!.rows.find(r => r.id === p.id)?.pts ?? 0, gain: 0 })) : [];
  enter('race');
  countdown = 3.6;
  if (round > 0) note(t('round', round, RACE_ROUNDS), 3);
}

function act() {
  if (phase === 'menu' || phase === 'lobby' || paused || countdown > 0.6) return;
  const p = mine();
  if (!p) return;
  if (dashCool <= 0) { dashT = 0.2; dashCool = 2; sfx.dash(); }
}
/** Has its own button, so that nobody loses a pile by dashing past the bed. */
function shove() {
  const p = mine();
  if (phase !== 'home' || paused || dialog || !p?.stack.length || !nearBed(level, p)) return;
  if (sim) sim.shove(me); else net?.send({ t: 'shove' });
}
const mine = (): Player | undefined => state.players.find(p => p.id === me);

function buy(id: ShopId) {
  if (sim) { if (!sim.buy(id, me)) sfx.no(); } else net?.send({ t: 'buy', id });
}
function toggleShop() {
  if (phase !== 'home' || dialog || paused) return;
  if (shopOpen) { clearScreen(); return; }
  shopOpen = true; controls.clear(); drawShop(); dropNote('hint');
}
let shopKey = '';
const PIC: Record<ShopId, string> = { arms: '💪', shoes: '🥿', grabber: '🦾', boxes: '📦', robot: '🤖' };
function drawShop() {
  shopKey = HELPERS.map(i => `${state.levels[i]}${state.coins >= costOf(i, state.levels[i])}`).join() + Math.floor(state.coins);
  const ware = (id: ShopId) => {
    const lv = state.levels[id], cost = costOf(id, lv), full = lv >= SHOP[id].max;
    const text = id === 'arms' ? t('arms_d', armsOf({ ...state.levels, arms: Math.min(SHOP.arms.max, lv + 1) })) : t(`${id}_d` as Key);
    return h('div', { class: 'ware' }, h('span', { class: 'pic', 'aria-hidden': 'true' }, PIC[id]), h('div', {}, h('b', {}, t(id)), h('small', {}, text + (lv ? ` · ${t('level', lv)}` : ''))),
      full ? h('span', { class: 'full' }, t('maxed')) : btn(short(cost), () => buy(id), 'small price', { disabled: state.coins < cost, 'aria-label': `${t(id)}: ${cost} ${t('coins')}`, 'data-buy': id }));
  };
  const old = screenEl.querySelector('.wish'), top = old?.scrollTop ?? 0, focus = (document.activeElement as HTMLElement)?.dataset?.buy;
  const el = h('section', { class: 'sheet wish', role: 'dialog', 'aria-label': t('shop') },
    h('header', {}, h('h2', {}, t('shop')), h('span', { class: 'pill' }, h('i', { class: 'coin' }), short(state.coins)), h('button', { class: 'square', type: 'button', 'aria-label': t('close'), onclick: toggleShop }, '✕')),
    ...HELPERS.map(ware));
  show(el); el.scrollTop = top;
  if (focus) (el.querySelector(`[data-buy=${focus}]`) as HTMLElement | null)?.focus({ preventScroll: true });
}
const short = (n: number) => { n = Math.floor(n); const f = (v: number, u: string) => `${new Intl.NumberFormat(getLang(), { maximumSignificantDigits: 3 }).format(v)} ${u}`; return n < 10000 ? new Intl.NumberFormat(getLang()).format(n) : n < 1e6 ? f(n / 1e3, getLang() === 'de' ? 'Tsd.' : 'k') : f(n / 1e6, getLang() === 'de' ? 'Mio.' : 'm'); };

function pause() {
  if (phase !== 'home' && phase !== 'race') return;
  if (shopOpen) { toggleShop(); return; }
  if (dialog && !paused) return;
  if (paused) { paused = false; clearScreen(); return; }
  paused = dialog = true; controls.clear(); controls.enabled = false;
  modal(h('div', { class: 'sheet center', role: 'dialog' }, h('h2', {}, t('pause')),
    btn(t('resume'), pause, 'main'), h('div', { class: 'row' }, h('span', { class: 'grow' }, t('sound')), soundBtn()), btn(online() ? t('leave') : t('quit'), quit)));
}
function quit() { keep(); menu(); }

// ---------------------------------------------------------------- heads-up display

let ui: Record<string, HTMLElement> = {};
function buildHud() {
  const pill = (cls: string, sign: HTMLElement | null) => { const v = h('span'); return [h('div', { class: `pill ${cls}` }, sign, v), v] as const; };
  const [coinP, coins] = pill('', h('i', { class: 'coin' })), [starP, stars] = pill('', h('span', { class: 'star' }, '★')), [timeP, time] = pill('', null), [leftP, left] = pill('', null);
  const meter = h('i'), rank = h('div', { class: 'rank' }), knock = h('div', { class: 'knock' }), action = h('button', { class: 'act', type: 'button' });
  action.addEventListener('pointerdown', e => { e.preventDefault(); act(); });
  action.addEventListener('keydown', e => { if (e.key === 'Enter') act(); });
  const bed = h('button', { class: 'act bed', type: 'button' }, t('shove'));
  bed.addEventListener('pointerdown', e => { e.preventDefault(); shove(); });
  bed.addEventListener('keydown', e => { if (e.key === 'Enter') shove(); });
  const load = h('div', { class: 'load', 'aria-hidden': 'true' });
  const wish = btn(t('shop'), toggleShop, 'wishbtn'), move = btn(t('moveBtn'), goalDialog, 'main movebtn');
  const menuB = h('button', { class: 'square', type: 'button', 'aria-label': t('pause'), onclick: pause }, '☰');
  const home = phase === 'home';
  hud.replaceChildren(h('div', { class: 'top' }, ...(home ? [coinP, starP] : [timeP, leftP]), h('div', { class: 'grow' }), menuB),
    home ? h('div', { class: 'meter' }, t('chaos'), h('div', { class: 'bar' }, meter)) : rank, load, knock, action, ...(home ? [bed, wish, move] : []));
  put(action, t('dash'));
  ui = { coins, stars, time, left, meter, rank, knock, action, bed, load, wish, move };
}
function drawHud() {
  const p = mine();
  if (state.mode === 'home') {
    put(ui.coins, short(state.coins)); put(ui.stars, `${state.stars} / ${state.goal}`);
    ui.meter.style.width = `${Math.round(state.chaos * 100)}%`;
    ui.meter.style.background = state.chaos <= 0.12 ? '#37a35c' : state.chaos <= 0.3 ? '#8fbf3f' : state.chaos <= 0.55 ? '#f7b733' : '#e8543f';
    const k = state.timer <= KNOCK && state.visit <= 0;
    ui.knock.hidden = !k; if (k) put(ui.knock, t('knock', Math.max(0, Math.ceil(state.timer))));
    ui.wish.classList.toggle('can', HELPERS.some(i => state.levels[i] < SHOP[i].max && state.coins >= costOf(i, state.levels[i])));
    ui.move.hidden = !state.done || dialog || shopOpen || !isHost();
  } else {
    ui.knock.hidden = true;
    put(ui.time, `${Math.floor(Math.ceil(state.timer) / 60)}:${String(Math.ceil(state.timer) % 60).padStart(2, '0')}`); put(ui.left, t('left', state.left));
    const rows = race?.rows ?? [];
    if (ui.rank.childElementCount !== rows.length) ui.rank.replaceChildren(...rows.map((_, i) => h('div', { style: `--c:${PLAYER_COLORS[i]}` }, h('span', {}, h('em'), h('b')), h('div', { class: 'bar' }, h('i')))));
    rows.forEach((r, i) => { const e = ui.rank.children[i] as HTMLElement; put(e.querySelector('em')!, r.name); put(e.querySelector('b')!, r.done && !r.left ? '✓' : String(r.left)); (e.querySelector('.bar i') as HTMLElement).style.width = `${Math.max(0, 100 - (r.left / Math.max(1, r.total)) * 100)}%`; });
  }
  if (ui.bed) ui.bed.hidden = state.mode !== 'home' || !p?.stack.length || !nearBed(level, p);
  ui.action.classList.toggle('wait', dashCool > 0);
  drawLoad(p);
}
let fullT = 0;
/** Counts what the child carries right above its head, and says so when nothing more fits. */
function drawLoad(p: Player | undefined) {
  const at = p && view.headAt(me), cap = armsOf(state.levels), n = p?.stack.length ?? 0;
  ui.load.hidden = !at || !n;
  if (!at || !p || !n) return;
  const full = n >= cap;
  put(ui.load, full ? `${t('full')} ${n}/${cap}` : `${n}/${cap}`);
  ui.load.classList.toggle('full', full);
  ui.load.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
  // Reaching for something with full arms: the label jumps, so it is clear why nothing happens.
  const now = performance.now(), reach = grabOf(state.levels), h = heightAt(level, p.x, p.z);
  if (full && now > fullT && state.items.some(i => Math.hypot(i.x - p.x, i.z - p.z) < reach && Math.abs(heightAt(level, i.x, i.z) - h) < 0.7)) {
    fullT = now + 1600; sfx.full();
    ui.load.animate([{ scale: 1 }, { scale: 1.45 }, { scale: 0.95 }, { scale: 1 }], { duration: 380 });
  }
}
let hintKey = '';
function drawHints() {
  const key = view.hints.map(x => x.sign).join();
  if (key !== hintKey) { hintKey = key; hintEl.replaceChildren(...view.hints.map(x => h('div', { style: `background:${COLORS[x.cat]}` }, h('i'), x.sign))); }
  view.hints.forEach((x, i) => { const e = hintEl.children[i] as HTMLElement; e.style.transform = `translate(${((x.x + 1) / 2) * innerWidth}px, ${((1 - x.y) / 2) * innerHeight}px)`; (e.firstElementChild as HTMLElement).style.transform = `rotate(${x.a}rad)`; });
}
/** Explains one thing at a time, and only until the player has done it once. */
function teach() {
  if (state.mode !== 'home' || dialog || shopOpen) return;
  const p = mine(), known = (k: string) => save.hints.includes(k), learn = (k: string) => { if (!known(k)) { save.hints.push(k); store(save); dropNote('hint'); } };
  if (p?.stack.length) learn('walk');
  if (shopOpen || Object.values(state.levels).some(Boolean)) learn('buy');
  if (!known('walk')) note(t(controls.touch ? 'h_walk_touch' : 'h_walk_keys'), 1, 'hint');
  else if (!known('put')) note(t('h_put'), 1, 'hint');
  else if (!known('buy') && state.coins >= 20) note(t('h_buy'), 1, 'hint');
  else if (!known('check') && state.timer <= KNOCK) { note(t('h_check'), 7, 'check'); learn('check'); }
}

function goalDialog() {
  if (dialog) return;
  dialog = true; controls.clear(); controls.enabled = false;
  modal(h('div', { class: 'sheet center', role: 'dialog' }, h('h2', {}, t('goal')), h('p', {}, state.stage === 5 ? t('goalLast') : t('goalText')), h('p', {}, newToy(state.stage + 1) ? t('nextToy', t(newToy(state.stage + 1)!)) : t('wilder')),
    isHost() ? btn(t('move'), nextHome, 'main') : h('p', {}, t('waitMove')), btn(isHost() ? t('later') : t('close'), clearScreen)));
}

// ---------------------------------------------------------------- what happens in the game

function react(ev: Ev) {
  view.handle(ev, state);
  const own = 'p' in ev && ev.p === me;
  switch (ev.e) {
    case 'pick': if (own) sfx.pick(mine()?.stack.length ?? 0); break;
    case 'put': if (own) { sfx.put(ev.combo); if (!save.hints.includes('put')) { save.hints.push('put'); store(save); dropNote('hint'); } } break;
    case 'stash': if (own) sfx.shove(); break;
    case 'creak': sfx.creak(); note(t('creak'), 2.4); break;
    case 'burst': sfx.burst(); note(t('burst')); break;
    case 'knock': sfx.knock(); break;
    case 'visit': sfx.visit(ev.stars); note(`${'★'.repeat(ev.stars)} ${t(`visit${ev.stars}` as Key)} ${ev.found ? t('found') : ''} ${ev.pay ? t('pay', short(ev.pay)) : ''}`, 4); break;
    case 'goal': sfx.win(); setTimeout(() => { if (phase === 'home' && state.done && !paused) { if (shopOpen) clearScreen(); goalDialog(); } }, 1800); break;
    case 'buy': sfx.buy(); solidKey = ''; break;
    case 'ouch': if (own) { ouchT = 0.6; sfx.ouch(); } break;
    case 'ride': note(t('ride')); break;
    case 'attack': if (net) { if (net.host) attack(me, ev.n); else net.send({ t: 'attack', n: ev.n }); } break;
    case 'dump': sfx.dump(); note(t('dumped', ev.from)); break;
    case 'finish': finishRace(ev.time); break;
  }
}

function finishRace(time: number) {
  controls.clear();
  if (state.left === 0) { sfx.win(); note(t('done')); } else note(t('timeUp', state.left));
  if (net) { sendProgress(); if (!race?.over) note(t('waitOthers'), 60, 'wait'); return; }
  const best = state.left === 0 && (save.best === null || time < save.best);
  if (best) { save.best = Math.round(time * 10) / 10; store(save); }
  setTimeout(() => {
    if (phase !== 'race' || !state.done) return;
    dialog = true; controls.enabled = false;
    const f = new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1 });
    modal(h('div', { class: 'sheet center', role: 'dialog' }, h('h2', {}, best ? t('newBest') : state.left ? t('timeUp', state.left) : t('done')), state.left ? null : h('p', { style: 'font-size:34px;color:inherit;font-weight:700' }, t('time', f.format(time))), save.best ? h('p', {}, t('best', f.format(save.best))) : null,
      btn(t('again'), () => startRace(newSeed(), 6, 0), 'main'), btn(t('quit'), menu)));
  }, 1500);
}

// ---------------------------------------------------------------- versus: the host keeps the score

const progress = () => ({ left: state.left, done: state.done, time: state.done ? 150 - state.timer : 0 });
function sendProgress() { if (!net || !race) return; if (net.host) gotProgress(me, progress()); else net.send({ t: 'prog', round: race.round, ...progress() }); }
function gotProgress(id: string, m: { left: number; done: boolean; time: number }) {
  const r = race?.rows.find(q => q.id === id);
  if (r && !race!.over) Object.assign(r, { left: m.left, done: m.done, time: m.time });
}
function attack(from: string, n: number) {
  const rows = race?.rows.filter(r => r.id !== from && !r.done) ?? [];
  if (!rows.length || race!.over) return;
  const to = rows.sort((a, b) => a.left - b.left)[0], name = race!.rows.find(r => r.id === from)?.name ?? '?';
  if (to.id === me) sim?.dump(n, name); else net!.send({ t: 'dump', n, from: name }, to.id);
}
function judge(dt: number) {
  if (!net?.host || !race || race.over || countdown > 0) return;
  const all = race.rows.every(r => r.done);
  // A device that sends nothing any more must not hold up the others.
  if (state.timer <= 0) race.grace += dt;
  if (!all && race.grace < 4) return;
  race.over = true;
  const rank = [...race.rows].sort((a, b) => a.left - b.left || a.time - b.time);
  rank.forEach((r, i) => { const same = i > 0 && r.left === rank[i - 1].left && Math.abs(r.time - rank[i - 1].time) < 0.05; r.gain = same ? rank[i - 1].gain : rank.length - i; r.pts += r.gain; });
  net.send({ t: 'result', round: race.round, rows: race.rows });
  result();
}
function result() {
  if (!race) return;
  dropNote('wait'); controls.clear();
  const last = race.round >= RACE_ROUNDS, rows = [...race.rows].sort((a, b) => b.pts - a.pts), top = rows.filter(r => r.pts === rows[0].pts);
  const round = race.round;
  setTimeout(() => {
    if (phase !== 'race' || race?.round !== round || !race.over) return;
    dialog = true; controls.enabled = false;
    if (last) sfx.win();
    modal(h('div', { class: 'sheet center', role: 'dialog' }, h('h2', {}, last ? (top.length > 1 ? t('tie') : t('winner', top[0].name)) : t('round', round, RACE_ROUNDS)),
      h('div', { class: 'score' }, ...rows.map((r, i) => h('div', {}, h('span', {}, `${i + 1}.`), h('span', {}, r.name), h('small', {}, r.left ? t('left', r.left) : t('time', Math.round(r.time))), h('b', {}, `${r.pts === 1 ? t('point') : t('points', r.pts)}${r.gain ? ` (+${r.gain})` : ''}`)))),
      net?.host ? btn(last ? t('again') : t('nextRound'), () => hostRace(last ? 1 : round + 1), 'main') : h('p', {}, t('waitHost')), btn(t('leave'), menu)));
  }, 1200);
}
function hostRace(round: number) {
  const seed = newSeed(), stage = [2, 3, 6][round - 1] ?? 6;
  net!.send({ t: 'race', seed, stage, round, people });
  startRace(seed, stage, round);
}

// ---------------------------------------------------------------- connecting devices

function stopNet() { net?.close(); net = null; people = []; me = 'host'; history.replaceState(null, '', location.pathname + location.search.replace(/([?&])room=[^&]*&?/, '$1').replace(/[?&]$/, '')); if (wake) { void wake.release(); wake = null; } }
function sendLobby() { net?.send({ t: 'lobby', people, mode: lobbyMode }); }
function hostStart() { if (lobbyMode === 'home') playHome(); else if (people.length > 1) hostRace(1); }

async function open() {
  try { net = await Net.open(); } catch (e) { together(t(`e_${e as NetError}`)); return; }
  me = 'host'; people = [{ id: me, name: myName(), ch: save.ch }];
  net.onMsg = fromGuest;
  net.onLeave = id => {
    const p = people.find(q => q.id === id);
    if (!p) return;
    people = people.filter(q => q !== p);
    note(t('gone', p.name));
    if (phase === 'home') { sim?.leave(id); net?.send({ t: 'left', id }); }
    if (race) race.rows = race.rows.filter(r => r.id !== id);
    sendLobby(); drawLobby();
  };
  lobby();
}
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : 0);
function fromGuest(id: string, m: Msg) {
  if (m.t === 'hello') {
    if (m.v !== PROTOCOL) { net!.refuse(id, 'version'); return; }
    if (people.some(p => p.id === id)) return;
    const p = { id, name: String(m.name ?? '').trim().slice(0, 12) || 'Kid', ch: Math.floor(Math.abs(num(m.ch))) % 6 };
    people.push(p);
    note(t('joined', p.name));
    if (phase === 'home' && sim) { const q = sim.join(id, p.name, p.ch); net!.send({ t: 'home', s: state }, id); net!.send({ t: 'player', p: q }); }
    sendLobby(); drawLobby();
    if (phase === 'race') net!.send({ t: 'wait' }, id);
    return;
  }
  if (!people.some(p => p.id === id)) return;
  if (m.t === 'pos' && phase === 'home') { const p = state.players.find(q => q.id === id); if (p && m.h === state.seed) { p.x = num(m.x); p.z = num(m.z); p.r = num(m.r); p.mv = m.mv ? 1 : 0; } }
  else if (m.t === 'shove' && phase === 'home') sim?.shove(id);
  else if (m.t === 'buy' && phase === 'home' && typeof m.id === 'string' && m.id in SHOP) sim?.buy(m.id as ShopId, id);
  else if (m.t === 'prog' && race && m.round === race.round) gotProgress(id, { left: num(m.left), done: !!m.done, time: num(m.time) });
  else if (m.t === 'attack' && phase === 'race') attack(id, 3);
}
async function join(code: string) {
  let n: Net;
  try { n = await Net.join(code); } catch (e) { if (phase === 'menu') together(t(`e_${typeof e === 'string' ? (e as NetError) : 'network'}`), code); return; }
  net = n; me = n.id;
  n.onMsg = fromHost;
  n.onError = e => { if (net === n) { menu(); together(t(`e_${e}`)); } };
  n.send({ t: 'hello', v: PROTOCOL, name: myName(), ch: save.ch });
}
function fromHost(_: string, m: Msg) {
  switch (m.t) {
    case 'lobby': people = m.people; lobbyMode = m.mode; if (phase === 'menu') lobby(); else drawLobby(); break;
    case 'home': race = null; startMirror(m.s); enter('home'); welcome(); break;
    case 'player': if (phase === 'home' && !state.players.some(p => p.id === m.p.id)) { state.players.push(m.p); note(t('joined', m.p.name)); } break;
    case 'left': if (phase === 'home') state.players = state.players.filter(p => p.id !== m.id); break;
    case 'tick': {
      if (phase !== 'home' || m.h !== state.seed) break;
      for (const ev of m.ev as Ev[]) { applyEvent(state, ev); react(ev); }
      for (const [id, x, z, r, mv] of m.p) { const p = state.players.find(q => q.id === id); if (p && id !== me) Object.assign(p, { x, z, r, mv }); }
      Object.assign(state, m.m);
      break;
    }
    case 'race': people = m.people; if (m.round === 1) race = null; startRace(m.seed, m.stage, m.round); break;
    case 'board': if (race && !race.over && m.round === race.round) race.rows = m.rows.map((r: Row) => (r.id === me ? { ...r, ...progress() } : r)); break;
    case 'dump': if (phase === 'race') sim?.dump(Math.min(5, num(m.n)), String(m.from)); break;
    case 'result': if (race && m.round === race.round) { race.rows = m.rows; race.over = true; result(); } break;
    case 'wait': note(t('waitNext'), 20); break;
  }
}

// ---------------------------------------------------------------- the clock

function steer(dt: number) {
  const p = mine();
  if (!p) return;
  const key = state.mode + Object.values(state.levels).map(Boolean).join();
  if (key !== solidKey) { solidKey = key; solids = solidsOf(level, state.levels, state.mode); }
  dashCool = Math.max(0, dashCool - dt); ouchT = Math.max(0, ouchT - dt);
  const v = countdown > 0.6 || (state.mode === 'race' && state.done) ? { x: 0, z: 0 } : controls.read((x, y) => { const q = view.pointAt(x, y, heightAt(level, p.x, p.z)); return q && { dx: q.x - p.x, dz: q.z - p.z }; });
  const len = Math.hypot(v.x, v.z);
  p.mv = len > 0.05 ? 1 : 0;
  if (p.mv) { dir = { x: v.x / len, z: v.z / len }; p.r = Math.atan2(v.x, v.z); }
  let sx = v.x, sz = v.z, sp = speedNow(state) * (ouchT > 0 ? 0.35 : 1);
  if (dashT > 0) { dashT -= dt; sx = dir.x; sz = dir.z; sp *= 2.8; }
  if (sx || sz) moveBody(solids, p, sx * sp * dt, sz * sp * dt);
}

/** Everything except drawing. Also runs on a timer while the host's page is hidden. */
function step(dt: number) {
  if (phase !== 'home' && phase !== 'race') return;
  if (countdown > 0) {
    const a = Math.ceil(countdown - 0.6);
    countdown -= dt;
    const b = Math.ceil(countdown - 0.6);
    if (a !== b || !document.querySelector('.count')) { document.querySelector('.count')?.remove(); if (countdown > 0) document.body.append(h('div', { class: 'count' }, h('span', {}, b > 0 ? String(b) : t('go')))); sfx.count(b <= 0); }
    if (countdown <= 0) document.querySelector('.count')?.remove();
  }
  const alone = !online(), still = alone && (paused || dialog || shopOpen);
  if (still) return;
  steer(dt);
  if (sim && countdown <= 0.6) for (const ev of sim.update(dt)) { react(ev); if (phase === 'home' && net) outbox.push(ev); }
  if (!net) return;
  tickT -= dt;
  if (tickT <= 0) {
    tickT = 0.075;
    if (phase === 'home' && net.host) {
      const { coins, stars, goal, chaos, timer, visit, bed, done, left, robot, pet } = state, r = (n: number) => Math.round(n * 100) / 100;
      net.send({ t: 'tick', h: state.seed, ev: outbox, p: state.players.map(p => [p.id, r(p.x), r(p.z), r(p.r), p.mv]), m: { coins, stars, goal, chaos: r(chaos), timer: r(timer), visit: r(visit), bed, done, left, robot, pet } });
      outbox = [];
    } else if (phase === 'home') { const p = mine(); if (p) net.send({ t: 'pos', h: state.seed, x: p.x, z: p.z, r: p.r, mv: p.mv }); }
  }
  if (phase === 'race') {
    boardT -= dt;
    if (boardT <= 0) { boardT = 0.3; sendProgress(); if (net.host && race && !race.over) net.send({ t: 'board', round: race.round, rows: race.rows }); }
    judge(dt);
  }
}

let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  step(dt);
  const playing = phase === 'home' || phase === 'race';
  view.menu = !playing;
  view.render(state, me, dt);
  if (playing) { drawHud(); teach(); if (shopOpen) { const k = HELPERS.map(i => `${state.levels[i]}${state.coins >= costOf(i, state.levels[i])}`).join() + Math.floor(state.coins); if (k !== shopKey) drawShop(); } }
  drawHints();
  for (const n of [...notes]) if ((n.t -= dt) <= 0) { n.e.remove(); notes.splice(notes.indexOf(n), 1); }
  if (phase === 'home' && (saveT -= dt) <= 0) { saveT = 5; keep(); }
}
// The host's game must go on for the others while the host looks at another page for a moment.
setInterval(() => { if (!document.hidden) return; const now = performance.now(); let d = Math.min(1.5, (now - last) / 1000); last = now; if (net) for (; d > 0; d -= 0.05) step(Math.min(0.05, d)); }, 200);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); if (!net && !paused && !dialog) pause(); } });
addEventListener('pagehide', keep);
addEventListener('resize', () => view?.resize());
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
controls.onAction = act; controls.onShove = shove; controls.onShop = toggleShop; controls.onMenu = pause;

async function boot() {
  const bar = h('i', { style: 'width:0' });
  show(h('div', { class: 'sheet center' }, h('h2', {}, t('title')), h('p', {}, t('loading')), h('div', { class: 'bar' }, bar)));
  try { await Promise.all([loadModels(p => { bar.style.width = `${Math.round(p * 100)}%`; }), document.fonts.load('700 40px "Fredoka Variable"').catch(() => null)]); }
  catch (e) { console.error(e); show(h('div', { class: 'sheet center' }, h('h2', {}, t('title')), h('p', { class: 'err' }, t('failed')), btn(t('reload'), () => location.reload(), 'main'))); return; }
  view = new View($('game') as HTMLCanvasElement);
  const code = cleanCode(new URLSearchParams(location.search).get('room') ?? '');
  menu();
  if (code.length === 5) together(undefined, code);
  requestAnimationFrame(frame);
}
void boot();

// For the automated tests on this computer only.
if (['localhost', '127.0.0.1'].includes(location.hostname)) Object.assign(window, { game: { get state() { return state; }, get sim() { return sim; }, get level() { return level; }, get phase() { return phase; }, get me() { return me; }, get race() { return race; }, get code() { return net?.code; }, get view() { return view; }, CAT_OF } });
