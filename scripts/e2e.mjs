// Plays co-op and versus with several real browsers that connect to each other on this computer.
// Needs Chrome and a finished build: npm run build && npm run test:e2e
// One part alone: node scripts/e2e.mjs coop | versus
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const only = process.argv[2] ?? '', shift = only === 'versus' ? 1 : 0;
const PORT = 4320 + shift, INTRO = 9120 + shift, url = `http://127.0.0.1:${PORT}/?introducer=${INTRO}`;
const server = await preview({ preview: { port: PORT, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
process.argv[2] = String(INTRO);
await import('./introducer.mjs');
const browser = await chromium.launch({ channel: 'chrome', args: process.platform === 'win32' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : [] });
const problems = [];
const limit = setTimeout(() => { console.log('FAIL time limit, last step: ' + step); process.exit(1); }, 100000);
let step = '';
const ok = (name, good, info = '') => { step = name; console.log(`${good ? 'ok  ' : 'FAIL'} ${name} ${good ? '' : info}`); if (!good) problems.push(name); };

async function device(name, query = '') {
  const c = await browser.newContext({ viewport: { width: 360, height: 640 }, locale: 'en-US' }), p = await c.newPage();
  p.on('pageerror', e => ok(`${name}: no error in the page`, false, e.message));
  await p.goto(url + query);
  await p.click('#legal-notice button');
  await p.waitForSelector('.menu', { timeout: 30000 });
  await p.fill('#name', name);
  return p;
}
const until = (p, f, arg, timeout = 12000) => p.waitForFunction(f, arg, { timeout }).then(() => true, () => false);
async function open(name) {
  const host = await device(name);
  await host.click('text=Play together'); await host.click('text=Open a room');
  await host.waitForSelector('.bigcode', { timeout: 15000 });
  return [host, (await host.textContent('.bigcode')).trim()];
}
async function join(name, code) { const p = await device(name, `&room=${code}`); await p.click('button:text-is("Join")'); return p; }
const people = n => `document.querySelectorAll('.people li').length === ${n}`;

async function coop() {
  const [host, code] = await open('Anna');
  const [ben, cem, dana] = await Promise.all(['Ben', 'Cem', 'Dana'].map(n => join(n, code)));
  ok('co-op: four players in the room', (await Promise.all([host, ben, cem, dana].map(p => until(p, people(4))))).every(Boolean));
  const late = await join('Eli', code);
  ok('co-op: a fifth player is turned away', await until(late, "document.querySelector('.err')?.textContent.includes('four players')"));
  await late.context().close();
  await host.click('text="Start"');
  ok('co-op: all play in the same home', (await Promise.all([ben, cem, dana].map(p => until(p, "game.phase === 'home' && game.state.players.length === 4")))).every(Boolean));
  const seeds = await Promise.all([host, ben, cem, dana].map(p => p.evaluate(() => game.state.seed)));
  ok('co-op: same seed everywhere', new Set(seeds).size === 1);

  const id = await ben.evaluate(() => game.me), x0 = await host.evaluate(i => game.state.players.find(p => p.id === i).x, id);
  await ben.keyboard.down('KeyD'); await ben.waitForTimeout(700); await ben.keyboard.up('KeyD'); await ben.waitForTimeout(300);
  const [bx, hx] = [await ben.evaluate(() => game.state.players.find(p => p.id === game.me).x), await host.evaluate(i => game.state.players.find(p => p.id === i).x, id)];
  ok('co-op: the host sees a guest walk', hx > x0 + 0.5 && Math.abs(hx - bx) < 0.1, `${x0} ${hx} ${bx}`);

  // Ben walks onto a book, then to the shelf; the shared purse fills up on every device.
  await host.evaluate(() => { game.state.coins = 0; });
  await ben.evaluate(() => { const m = game.state.players.find(p => p.id === game.me), it = game.state.items.find(i => i.k === 'book'); m.x = it.x; m.z = it.z; });
  ok('co-op: a guest picks something up', await until(ben, 'game.state.players.find(p => p.id === game.me).stack.length > 0'));
  await ben.evaluate(() => { const m = game.state.players.find(p => p.id === game.me), k = game.CAT_OF[m.stack[0].k], t = game.level.things.find(q => q.kind === k); const c = game.level.grid.at(game.level.grid.snap(t.x, t.z)); m.x = c.x; m.z = c.z; });
  ok('co-op: tidying pays into the shared purse', (await Promise.all([host, cem].map(p => until(p, 'game.state.coins > 0')))).every(Boolean));
  await host.evaluate(() => { game.state.coins = 500; });
  await until(cem, 'game.state.coins >= 500');
  await cem.click('.wishbtn'); await cem.click('[data-buy=bricks]');
  ok('co-op: a guest buys for everybody', (await Promise.all([host, ben, dana].map(p => until(p, 'game.state.levels.bricks === 1')))).every(Boolean));
  await cem.click('.wish [aria-label=Close]');
  await host.waitForTimeout(4000);
  await host.evaluate(() => { game.sim.update = () => []; }); await host.waitForTimeout(500);
  const things = await Promise.all([host, ben, cem, dana].map(p => p.evaluate(() => JSON.stringify([game.state.items.map(i => i.id).sort(), game.state.players.map(q => [q.id, q.stack.map(i => i.id)]).sort()]))));
  ok('co-op: the same mess on all four devices', new Set(things).size === 1, things.join('\n'));

  await dana.context().close();
  ok('co-op: a player can leave', await until(host, 'game.state.players.length === 3', null, 15000));
  const finn = await join('Finn', code);
  ok('co-op: a player can join during the game', await until(finn, "game.phase === 'home' && game.state.players.length === 4") && await until(ben, 'game.state.players.length === 4'));
  await host.evaluate(() => { game.state.done = true; });
  await host.click('.movebtn'); await host.click('text="Move"');
  ok('co-op: everybody moves to the next home', (await Promise.all([ben, cem, finn].map(p => until(p, 'game.state.stage === 1 && game.state.players.length === 4')))).every(Boolean));
  await host.context().close();
  ok('co-op: guests are told when the host is gone', await until(ben, "document.querySelector('.err')?.textContent.includes('gone')", null, 20000));
}

async function versus() {
  const [host, code] = await open('Gina');
  const [hugo, ida, jan] = await Promise.all(['Hugo', 'Ida', 'Jan'].map(n => join(n, code))), all = [host, hugo, ida, jan];
  await until(host, people(4));
  await host.click('text=Versus');
  ok('versus: the chosen mode is marked for everybody', (await Promise.all(all.map(p => until(p, "document.querySelector('.modes [aria-pressed=true]')?.textContent.startsWith('Versus')")))).every(Boolean));
  const fits = () => { const c = document.querySelector('.bigcode'); return c.scrollWidth <= c.clientWidth; };
  await host.setViewportSize({ width: 320, height: 640 });
  ok('the room code is readable on a very narrow phone', await host.evaluate(fits));
  await host.setViewportSize({ width: 360, height: 640 });
  ok('the room code is readable on a narrow phone', await host.evaluate(fits));
  await host.screenshot({ path: '.shots/lobby.png' });
  await host.click('text="Start"');
  ok('versus: the round starts on four devices', (await Promise.all(all.map(p => until(p, "game.phase === 'race'")))).every(Boolean));
  const rooms = await Promise.all(all.map(p => p.evaluate(() => JSON.stringify([game.state.seed, game.state.items]))));
  ok('versus: everybody has the same mess', new Set(rooms).size === 1);
  await host.waitForTimeout(4200);
  // Hugo is ahead, so a combo of ten by Ida lands in Hugo's room.
  await hugo.evaluate(() => { game.state.items.splice(0, 30); });
  await host.waitForTimeout(900);
  const before = await hugo.evaluate(() => game.state.items.length);
  await ida.evaluate(() => { const m = game.state.players[0], t = game.level.things.find(q => q.kind === 'books'), c = game.level.grid.at(game.level.grid.snap(t.x, t.z)); m.x = c.x; m.z = c.z; m.combo = 9; m.comboT = 4; m.stack.push({ id: 9999, k: 'book', v: 1, x: 0, z: 0 }); });
  ok('versus: a combo dumps mess on the leader', await until(hugo, n => game.state.items.length >= n + 2, before));
  const clear = p => p.evaluate(() => { game.state.items = []; game.state.players[0].stack = []; });
  await clear(hugo); await host.waitForTimeout(600); await clear(ida); await host.waitForTimeout(600); await clear(host); await host.waitForTimeout(400); await clear(jan);
  ok('versus: result on every device', (await Promise.all(all.map(p => until(p, "document.querySelectorAll('.score > div').length === 4")))).every(Boolean));
  const order = await jan.evaluate(() => game.race.rows.slice().sort((a, b) => b.pts - a.pts).map(r => `${r.name} ${r.pts}`).join());
  ok('versus: fastest wins', order === 'Hugo 4,Ida 3,Gina 2,Jan 1', order);
  await host.screenshot({ path: '.shots/result.png' });
  await jan.context().close(); await until(host, 'game.race.rows.length === 3', null, 15000);
  await host.click('text="Next round"');
  ok('versus: the next round goes on with three', (await Promise.all([host, hugo, ida].map(p => until(p, 'game.race.round === 2 && game.race.rows.length === 3 && !game.race.over')))).every(Boolean));
}
async function wrongCode() { const p = await join('Kim', 'ZZZZZ'); ok('a wrong code is explained', await until(p, "document.querySelector('.err')?.textContent.includes('No room')", null, 20000)); }

try { await Promise.all([only !== 'versus' && coop(), only !== 'coop' && versus(), only !== 'versus' && wrongCode()]); } catch (e) { ok('test run', false, e.message); }
clearTimeout(limit);
console.log(problems.length ? `${problems.length} failed` : 'all passed');
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 5000))]);
process.exit(problems.length ? 1 : 0);
