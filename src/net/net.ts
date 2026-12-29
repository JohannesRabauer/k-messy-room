import { Peer, type DataConnection, type PeerOptions } from 'peerjs';
import { MAX_PLAYERS } from '../sim/data';

/** Raise this when the messages change, so old and new pages do not play together. */
export const PROTOCOL = 1;
const PREFIX = 'k-messy-room-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b % LETTERS.length]).join('');
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

export type Msg = { t: string; [k: string]: any };
export type NetError = 'notfound' | 'network' | 'full' | 'version' | 'lost';

/** ?introducer=9100 on localhost uses scripts/introducer.mjs instead of the public PeerJS service. */
function options(): PeerOptions {
  const port = new URLSearchParams(location.search).get('introducer');
  if (port && ['localhost', '127.0.0.1'].includes(location.hostname)) return { host: '127.0.0.1', port: Number(port), path: '/', secure: false, config: { iceServers: [] } };
  return {};
}

/** Up to four devices in a star: everybody is connected to the host. */
export class Net {
  readonly id: string;
  private links = new Map<string, { c: DataConnection; seen: number; ready: boolean }>();
  private timer = 0;
  private closed = false;
  onMsg: (from: string, m: Msg) => void = () => {};
  onLeave: (id: string) => void = () => {};
  onError: (e: NetError) => void = () => {};

  private constructor(private peer: Peer, readonly host: boolean, readonly code: string) {
    this.id = host ? 'host' : peer.id;
    this.timer = window.setInterval(() => this.beat(), 2000);
    addEventListener('pagehide', () => this.close());
  }

  static async open(): Promise<Net> {
    for (let i = 0; i < 4; i++) {
      const code = makeCode();
      try {
        const peer = await start(PREFIX + code), net = new Net(peer, true, code);
        peer.on('connection', c => net.welcome(c));
        // Losing the introducer only matters for new players; the others stay connected.
        peer.on('disconnected', () => { if (!net.closed) setTimeout(() => { if (!net.closed && !peer.destroyed) peer.reconnect(); }, 2000); });
        return net;
      } catch (e) { if ((e as { type?: string }).type !== 'unavailable-id') throw 'network' satisfies NetError; }
    }
    throw 'network' satisfies NetError;
  }
  static async join(code: string): Promise<Net> {
    let peer: Peer;
    try { peer = await start(); } catch { throw 'network' satisfies NetError; }
    const net = new Net(peer, false, code), c = peer.connect(PREFIX + code, { reliable: true });
    try {
      await new Promise<void>((ok, no) => {
        const t = setTimeout(() => no('network'), 15000);
        c.on('open', () => { clearTimeout(t); ok(); });
        c.on('error', () => { clearTimeout(t); no('network'); });
        peer.on('error', e => { clearTimeout(t); no(e.type === 'peer-unavailable' ? 'notfound' : 'network'); });
      });
    } catch (e) { net.close(); throw e; }
    net.attach('host', c);
    return net;
  }

  private welcome(c: DataConnection) {
    c.on('open', () => {
      if (this.links.size >= MAX_PLAYERS - 1) { c.send({ t: 'no', why: 'full' }); setTimeout(() => c.close(), 500); return; }
      this.attach(c.peer, c);
    });
  }
  private attach(id: string, c: DataConnection) {
    this.links.set(id, { c, seen: performance.now(), ready: true });
    c.on('data', d => {
      const l = this.links.get(id), m = d as Msg;
      if (!l || typeof m !== 'object' || m === null || typeof m.t !== 'string') return;
      l.seen = performance.now();
      if (m.t === 'no') { this.onError(m.why === 'full' ? 'full' : 'version'); this.close(); return; }
      if (m.t !== 'beat') this.onMsg(id, m);
    });
    c.on('close', () => this.drop(id));
  }
  private beat() {
    this.send({ t: 'beat' });
    for (const [id, l] of this.links) if (performance.now() - l.seen > 12000) this.drop(id);
  }
  private drop(id: string) {
    const l = this.links.get(id);
    if (!l || this.closed) return;
    this.links.delete(id);
    l.c.close();
    if (this.host) this.onLeave(id); else { this.onError('lost'); this.close(); }
  }
  refuse(id: string, why: 'version') { const l = this.links.get(id); l?.c.send({ t: 'no', why }); setTimeout(() => this.drop(id), 500); }
  /** To everybody, or to one device. */
  send(m: Msg, to?: string) { for (const [id, l] of this.links) if ((!to || to === id) && l.c.open) l.c.send(m); }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    for (const l of this.links.values()) l.c.close();
    this.links.clear();
    this.peer.destroy();
  }
}

function start(id?: string): Promise<Peer> {
  return new Promise((ok, no) => {
    const p = id ? new Peer(id, options()) : new Peer(options()), t = setTimeout(() => { p.destroy(); no({ type: 'network' }); }, 12000);
    p.on('open', () => { clearTimeout(t); ok(p); });
    p.on('error', e => { if (!p.open) { clearTimeout(t); p.destroy(); no(e); } });
  });
}
