import * as THREE from 'three';
import { TAKES_BACK, type Cat, type Kind, type Source } from '../sim/data';
import { distTo, heightAt, type Level, type Thing } from '../sim/level';
import { isContainer, takes, type Ev, type State } from '../sim/sim';
import { buildRoom, isSourceKind, type RoomView } from './room';
import { clips, geo, group, ICONS, iconSprite, itemMesh, KIDS, mat, mesh, model, PARENT, PLAYER_COLORS, robotMesh, textSprite } from './models';

interface Kid { root: THREE.Group; body: THREE.Object3D; stack: THREE.Group; mixer: THREE.AnimationMixer; acts: Record<string, THREE.AnimationAction>; now: string; hold: THREE.AnimationAction; ids: number[]; x: number; z: number; y: number; r: number; lean: number; ouch: number; char: number }
interface Loose { o: THREE.Object3D; t: number; len: number; from: THREE.Vector3; to: THREE.Vector3; how: string; spin: number }
interface Fly { o: THREE.Object3D; t: number; len: number; from: THREE.Vector3; to: () => THREE.Vector3; up: number; then?: () => void }
interface Puff { o: THREE.Sprite | THREE.Mesh; v: THREE.Vector3; t: number; len: number; text: boolean }

const STEP = 0.2;
const ARM_TRACK = /arm-(left|right)/;

export function makeKid(name: string) {
  const body = model(name), mixer = new THREE.AnimationMixer(body), acts: Record<string, THREE.AnimationAction> = {};
  for (const c of clips(name)) if (['idle', 'walk', 'sprint', 'emote-yes', 'emote-no'].includes(c.name)) {
    acts[c.name] = mixer.clipAction(c);
    // The same movement without the arms, for walking with a pile of things.
    acts[c.name + '-'] = mixer.clipAction(new THREE.AnimationClip(c.name + '-', c.duration, c.tracks.filter(t => !ARM_TRACK.test(t.name))));
  }
  const hold = mixer.clipAction(clips(name).find(c => c.name === 'holding-both')!);
  return { body, mixer, acts, hold };
}

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.5, 90);
  private sun = new THREE.DirectionalLight('#fff0d0', 2.5);
  private room: RoomView | null = null;
  private level!: Level;
  private kids = new Map<string, Kid>();
  private items = new Map<number, Loose>();
  private flies: Fly[] = [];
  private puffs: Puff[] = [];
  private icons: Array<{ s: THREE.Sprite; t: Thing; cat: Cat; sign: string; x: number; z: number; y: number; pop: number; o: THREE.Object3D }> = [];
  private robot: THREE.Object3D | null = null;
  private pet: { root: THREE.Group; mixer: THREE.AnimationMixer; walk: THREE.AnimationAction; carry: Kind | null; load: THREE.Object3D | null } | null = null;
  private parent: ReturnType<typeof makeKid> & { root: THREE.Group };
  private visitT = -1; private happy = true;
  private bedWobble = 0; private shake = 0; private time = 0;
  private ratio = Math.min(devicePixelRatio, 2); private slow = 0;
  private look = new THREE.Vector3(); private first = true;
  /** Behind the menus the camera shows the child from close up, beside the menu. */
  menu = true;
  /** Containers for what the player carries that are outside the picture. */
  hints: Array<{ cat: Cat; sign: string; x: number; y: number; a: number }> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color('#33314f');
    this.scene.add(new THREE.HemisphereLight('#fff6ea', '#b08a80', 1.7), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 4;
    const p = makeKid(PARENT), root = group(p.body);
    p.body.scale.setScalar(2.9); root.visible = false; p.acts.idle.play();
    this.parent = { ...p, root };
    this.scene.add(root);
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  load(level: Level, s: State) {
    this.level = level;
    if (this.room) { this.scene.remove(this.room.root); this.room.root.traverse(o => { if (o instanceof THREE.Mesh && o.geometry.type === 'BoxGeometry') o.geometry.dispose(); }); }
    for (const k of this.kids.values()) this.scene.remove(k.root);
    for (const i of this.items.values()) this.scene.remove(i.o);
    for (const f of this.flies) this.scene.remove(f.o);
    for (const p of this.puffs) this.scene.remove(p.o);
    for (const i of this.icons) this.scene.remove(i.s);
    if (this.robot) this.scene.remove(this.robot);
    if (this.pet) this.scene.remove(this.pet.root);
    this.kids.clear(); this.items.clear(); this.flies = []; this.puffs = []; this.icons = []; this.robot = this.pet = null; this.visitT = -1; this.parent.root.visible = false;
    this.room = buildRoom(level);
    this.scene.add(this.room.root);
    for (const { t, o } of this.room.things) if (isContainer(t) || TAKES_BACK[t.kind as Source]) {
      const cat = isContainer(t) ? (t.kind as Cat) : 'toys', sign = isContainer(t) ? ICONS[cat] : t.kind === 'bricks' ? '🧱' : '🏎️', icon = iconSprite(cat, sign), y = level.zones[t.zone].h + (t.kind === 'books' ? 2.15 : 1.35);
      this.scene.add(icon); this.icons.push({ s: icon, t, cat, sign, x: t.x, z: t.z, y, pop: 0, o });
    }
    const b = level.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 1.5;
    this.sun.position.set(cx - 7, 16, cz + 9); this.sun.target.position.set(cx, 0, cz);
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 45 }); this.sun.shadow.camera.updateProjectionMatrix();
    for (const it of s.items) this.placeItem(it.id, it.k, it.x, it.z);
    this.first = true;
  }

  private ground(x: number, z: number) { return heightAt(this.level, x, z); }
  private placeItem(id: number, k: Kind, x: number, z: number, from?: THREE.Vector3, how = '') {
    const o = itemMesh(k, id), to = new THREE.Vector3(x, this.ground(x, z) + 0.02, z);
    o.rotation.y = (id * 2.4) % 6.28; o.position.copy(from ?? to);
    this.scene.add(o);
    this.items.set(id, { o, t: 0, len: from ? (how === 'slide' ? 1.1 : how === 'fall' ? 0.6 : 0.7) : 0, from: from ?? to, to, how, spin: how === 'slide' ? 0 : 5 });
  }
  private chest(k: Kid, n: number) { return new THREE.Vector3(k.x + Math.sin(k.r) * 0.42, k.y + 0.62 + n * STEP, k.z + Math.cos(k.r) * 0.42); }
  private say(text: string, at: THREE.Vector3, color: string, size = 0.45) { this.addPuff(textSprite(text, color, size), at, new THREE.Vector3(0, 1.1, 0), 1.1, true); }
  private addPuff(o: Puff['o'], at: THREE.Vector3, v: THREE.Vector3, len: number, text = false) { o.position.copy(at); this.scene.add(o); this.puffs.push({ o, v, t: 0, len, text }); }
  confetti(at: THREE.Vector3, n = 14) {
    for (let i = 0; i < n; i++) this.addPuff(mesh(geo('conf', () => new THREE.BoxGeometry(0.1, 0.02, 0.07)), mat(PLAYER_COLORS[i % 4])), at, new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4), 1.1);
  }

  handle(ev: Ev, s: State) {
    const lv = this.level, bed = lv.things.find(t => t.kind === 'bed')!;
    switch (ev.e) {
      case 'add': {
        const y = this.ground(ev.fx, ev.fz) + (ev.how === 'fall' ? 7 : ev.how === 'slide' ? 0.1 : 0.7);
        this.placeItem(ev.it.id, ev.it.k, ev.it.x, ev.it.z, new THREE.Vector3(ev.fx, y, ev.fz), ev.how);
        break;
      }
      case 'pick': case 'rpick': {
        const it = this.items.get(ev.id);
        if (!it) break;
        this.items.delete(ev.id);
        const k = ev.e === 'pick' ? this.kids.get(ev.p) : undefined;
        if (k) { const n = k.ids.length; k.ids.push(ev.id); this.fly(it.o, () => this.chest(k, n), 0.18, 0.4, () => { if (k.ids.includes(ev.id)) this.pile(k, it.o, ev.id); }); }
        else this.fly(it.o, () => this.robot?.position ?? it.o.position, 0.2, 0.1);
        break;
      }
      case 'put': {
        const k = this.kids.get(ev.p), t = lv.things[ev.c], at = new THREE.Vector3(t.x, lv.zones[t.zone].h + 0.8, t.z);
        if (!k) break;
        k.ids = k.ids.filter(i => i !== ev.id);
        const o = k.stack.children.find(c => c.userData.id === ev.id);
        if (o) { const from = o.getWorldPosition(new THREE.Vector3()); k.stack.remove(o); o.position.copy(from); this.scene.add(o); this.fly(o, () => at, 0.28, 1.1, () => { const i = this.icons.find(q => q.x === t.x && q.z === t.z); if (i) i.pop = 1; }); }
        if (ev.pay) this.say(`+${ev.pay}`, at.clone().setY(at.y + 0.6), '#c77700', 0.36 + Math.min(0.25, ev.combo * 0.015));
        if (ev.combo % 5 === 0) { this.say(`x${ev.combo}`, this.chest(k, k.ids.length + 2), '#e8543f', 0.7); this.confetti(at, 8); }
        break;
      }
      case 'rput': if (this.robot) this.say(`+${ev.pay}`, this.robot.position.clone().setY(this.robot.position.y + 0.8), '#1f9a5a', 0.4); break;
      case 'stash': {
        const k = this.kids.get(ev.p);
        if (!k) break;
        k.ids = [];
        for (const o of [...k.stack.children]) { const from = o.getWorldPosition(new THREE.Vector3()); k.stack.remove(o); o.position.copy(from); this.scene.add(o); this.fly(o, () => new THREE.Vector3(bed.x, lv.zones[bed.zone].h + 0.1, bed.z), 0.3, 0.2); }
        break;
      }
      case 'creak': this.bedWobble = 2.5; break;
      case 'burst': this.bedWobble = 0; this.shake = 0.5; this.confetti(new THREE.Vector3(bed.x, lv.zones[bed.zone].h + 0.8, bed.z), 20); break;
      case 'visit': this.visitT = 0; this.happy = ev.stars >= 2; break;
      case 'buy': {
        const t = this.room!.things.find(q => q.t.kind === (ev.id === 'robot' ? 'dock' : ev.id));
        if (t && s.levels[ev.id] === 1) this.confetti(new THREE.Vector3(t.t.x, lv.zones[t.t.zone].h + 1, t.t.z), 20);
        break;
      }
      case 'ouch': { const k = this.kids.get(ev.p); if (k) { k.ouch = 0.6; this.say('!', this.chest(k, 5), '#e8543f', 0.9); } break; }
      case 'steal': if (this.pet) this.say('🧦', this.pet.root.position.clone().setY(this.pet.root.position.y + 1.2), '#e8543f'); break;
      case 'dump': this.shake = 0.4; break;
    }
  }
  private fly(o: THREE.Object3D, to: () => THREE.Vector3, len: number, up: number, then?: () => void) { this.flies.push({ o, t: 0, len, from: o.position.clone(), to, up, then }); }
  private pile(k: Kid, o: THREE.Object3D, id: number) { this.scene.remove(o); o.userData.id = id; o.scale.setScalar(0.85); o.rotation.set(0, (id * 1.7) % 6.28, 0); o.position.set(0, k.stack.children.length * STEP, 0); k.stack.add(o); }

  private kid(id: string, ch: number, name: string, index: number, many: boolean): Kid {
    let k = this.kids.get(id);
    if (k && k.char === ch) return k;
    if (k) this.scene.remove(k.root);
    const m = makeKid(KIDS[ch % KIDS.length]), stack = new THREE.Group(), root = group(m.body, stack);
    m.body.scale.setScalar(2.1); stack.position.set(0, 0.62, 0.42);
    if (many) {
      const ring = mesh(geo('ring', () => new THREE.RingGeometry(0.36, 0.46, 32)), new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[index % 4] }), [0, 0.04, 0], [-Math.PI / 2, 0, 0]); ring.castShadow = false;
      const tag = textSprite(name, '#ffffff', 0.34, PLAYER_COLORS[index % 4]); tag.position.y = 1.95; root.add(ring, tag);
    }
    this.scene.add(root);
    m.acts.idle.play();
    k = { root, stack, ...m, now: 'idle', ids: [], x: NaN, z: 0, y: 0, r: 0, lean: 0, ouch: 0, char: ch };
    this.kids.set(id, k);
    return k;
  }

  render(s: State, me: string, dt: number) {
    this.time += dt;
    const lv = this.level, many = s.players.length > 1;
    for (const [id, k] of this.kids) if (!s.players.some(p => p.id === id)) { this.scene.remove(k.root); this.kids.delete(id); }
    s.players.forEach((p, index) => {
      const k = this.kid(p.id, p.ch, p.name, index, many || p.id !== me), snap = isNaN(k.x) || Math.hypot(p.x - k.x, p.z - k.z) > 3, f = p.id === me ? 1 : Math.min(1, dt * 14);
      const px = k.x, pz = k.z;
      if (snap) { k.x = p.x; k.z = p.z; k.y = this.ground(p.x, p.z); k.r = p.r; } else { k.x += (p.x - k.x) * f; k.z += (p.z - k.z) * f; k.y += (this.ground(k.x, k.z) - k.y) * Math.min(1, dt * 18); }
      k.r += Math.atan2(Math.sin(p.r - k.r), Math.cos(p.r - k.r)) * Math.min(1, dt * 14);
      k.ouch = Math.max(0, k.ouch - dt);
      k.root.position.set(k.x, k.y + (k.ouch ? Math.abs(Math.sin(k.ouch * 16)) * 0.35 : 0), k.z); k.root.rotation.y = k.r;
      // Things that were already carried when this device joined.
      if (k.ids.length === 0 && k.stack.children.length === 0) for (const it of p.stack) { k.ids.push(it.id); this.pile(k, itemMesh(it.k, it.id), it.id); }
      const holding = p.stack.length > 0, want = (p.mv ? 'sprint' : 'idle') + (holding ? '-' : '');
      if (want !== k.now) { k.acts[k.now].fadeOut(0.12); k.acts[want].reset().fadeIn(0.12).play(); k.now = want; }
      if (holding !== k.hold.isRunning()) { if (holding) k.hold.reset().fadeIn(0.1).play(); else k.hold.stop(); }
      if (p.mv) k.acts[k.now].timeScale = 1.15;
      k.mixer.update(dt);
      const pace = snap ? 0 : Math.min(1, Math.hypot(k.x - px, k.z - pz) / Math.max(dt, 0.001) / 5);
      k.lean += (pace - k.lean) * Math.min(1, dt * 6);
      k.stack.children.forEach((o, i) => {
        const sway = Math.sin(this.time * 9 + i * 0.35) * 0.006 * i * k.lean;
        o.position.set(sway + Math.sin(this.time * 2 + i) * 0.002 * i, i * STEP, -k.lean * 0.0022 * i * i);
      });
    });

    for (const i of this.items.values()) if (i.t < i.len) {
      i.t = Math.min(i.len, i.t + dt);
      const f = i.t / i.len, e = i.how === 'fall' ? f * f : i.how === 'slide' ? 1 - (1 - f) ** 3 : f;
      i.o.position.lerpVectors(i.from, i.to, e);
      if (i.how === 'toss') i.o.position.y += Math.sin(f * Math.PI) * 1.6;
      if (i.how === 'slide') i.o.rotation.y = Math.atan2(i.to.x - i.from.x, i.to.z - i.from.z) + (f > 0.7 ? (f - 0.7) * 6 : 0); else i.o.rotation.y += i.spin * dt;
      const squash = f > 0.9 && i.how !== 'slide' ? 1 - Math.sin(((f - 0.9) / 0.1) * Math.PI) * 0.35 : 1;
      i.o.scale.set(2 - squash, squash, 2 - squash);
    }
    this.flies = this.flies.filter(f => {
      f.t += dt;
      const p = Math.min(1, f.t / f.len);
      f.o.position.lerpVectors(f.from, f.to(), p); f.o.position.y += Math.sin(p * Math.PI) * f.up;
      if (p < 1) return true;
      this.scene.remove(f.o); f.then?.();
      return false;
    });
    this.puffs = this.puffs.filter(p => {
      p.t += dt; p.o.position.addScaledVector(p.v, dt);
      if (p.text) { p.v.multiplyScalar(1 - dt * 2); (p.o.material as THREE.SpriteMaterial).opacity = Math.min(1, (p.len - p.t) * 3); } else { p.v.y -= 9 * dt; p.o.rotation.x += dt * 9; p.o.rotation.z += dt * 7; }
      if (p.t < p.len) return true;
      this.scene.remove(p.o);
      if (p.text) { const m = p.o.material as THREE.SpriteMaterial; m.map?.dispose(); m.dispose(); }
      return false;
    });

    for (const { t, o } of this.room!.things) {
      const own = isSourceKind(t.kind) ? s.mode === 'home' && s.levels[t.kind] > 0 : t.kind === 'dock' ? s.mode === 'home' && s.levels.robot > 0 : true;
      if (own && !o.visible) o.scale.setScalar(0.01);
      o.visible = own;
      if (own && o.scale.x < 1) o.scale.setScalar(Math.min(1, o.scale.x + dt * 3));
    }
    this.bedWobble = Math.max(0, this.bedWobble - dt);
    const bed = this.room!.bed, bulge = Math.min(1, s.bed / 12);
    bed.scale.y = 1 + bulge * 0.16 + (this.bedWobble > 0 ? Math.sin(this.time * 40) * 0.07 : 0);
    bed.position.y = lv.zones[lv.things.find(t => t.kind === 'bed')!.zone].h + bulge * 0.1;
    this.actors(s, dt);
    this.visitor(dt);
    this.follow(s, me, dt);
    this.renderer.render(this.scene, this.camera);
    // Two slow seconds in a row: draw fewer pixels, which helps weak phones most.
    this.slow = dt > 1 / 38 ? this.slow + dt : Math.max(0, this.slow - dt * 2);
    if (this.slow > 2 && this.ratio > 0.8) { this.slow = 0; this.ratio = Math.max(0.8, this.ratio - 0.3); this.resize(); }
  }

  private actors(s: State, dt: number) {
    if (s.robot) {
      if (!this.robot) { this.robot = robotMesh(); this.robot.position.set(s.robot.x, 0, s.robot.z); this.scene.add(this.robot); }
      const o = this.robot, f = Math.min(1, dt * 12);
      o.position.x += (s.robot.x - o.position.x) * f; o.position.z += (s.robot.z - o.position.z) * f; o.position.y = this.ground(o.position.x, o.position.z);
      o.rotation.y += Math.atan2(Math.sin(s.robot.r - o.rotation.y), Math.cos(s.robot.r - o.rotation.y)) * f;
    }
    if (s.pet) {
      if (!this.pet) {
        const name = ['animal-dog', 'animal-cat', 'animal-bunny'][s.seed % 3], body = model(name), mixer = new THREE.AnimationMixer(body), root = group(body);
        body.scale.setScalar(0.42); root.position.set(s.pet.x, 0, s.pet.z); this.scene.add(root);
        this.pet = { root, mixer, walk: mixer.clipAction(clips(name).find(c => c.name === 'walk')!), carry: null, load: null };
        this.pet.walk.play();
      }
      const p = this.pet, o = p.root, f = Math.min(1, dt * 12), riding = s.pet.on === 2;
      o.position.x += (s.pet.x - o.position.x) * f; o.position.z += (s.pet.z - o.position.z) * f; o.position.y = this.ground(o.position.x, o.position.z) + (riding ? 0.26 : 0);
      o.rotation.y += Math.atan2(Math.sin(s.pet.r - o.rotation.y), Math.cos(s.pet.r - o.rotation.y)) * f;
      p.walk.timeScale = s.pet.on === 1 ? 1.4 : 0; p.mixer.update(dt);
      if (p.carry !== s.pet.carry) { if (p.load) o.remove(p.load); p.carry = s.pet.carry; p.load = p.carry ? itemMesh(p.carry, 3) : null; if (p.load) { p.load.position.set(0, 0.3, 0.48); o.add(p.load); } }
    }
  }
  private visitor(dt: number) {
    const door = this.room!.door, p = this.parent;
    if (this.visitT >= 0) this.visitT += dt;
    const on = this.visitT >= 0 && this.visitT < 4, t = this.visitT;
    door.rotation.y += ((on ? 1.45 : 0) - door.rotation.y) * Math.min(1, dt * 8);
    p.root.visible = on;
    if (!on) return;
    const step = Math.min(1, t / 0.5) * Math.min(1, (4 - t) / 0.5);
    p.root.position.set(this.level.door.x + 0.15 + step * 0.65, 0, this.level.door.z); p.root.rotation.y = Math.PI / 2 - 0.5;
    const want = this.happy ? 'emote-yes' : 'emote-no';
    if (!p.acts[want].isRunning()) { p.mixer.stopAllAction(); p.acts[want].reset().play(); }
    p.mixer.update(dt);
  }

  private follow(s: State, me: string, dt: number) {
    const k = this.kids.get(me), b = this.level.bounds, cam = this.camera, pitch = cam.aspect < 1 ? 1.12 : 0.98;
    const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), th = tv * cam.aspect;
    // Show the whole home when it fits; otherwise a piece of it that is good to play in.
    const w = b.x1 - b.x0 + 1, d = (b.z1 - b.z0) * Math.sin(pitch) + 2.4, fit = Math.max(w / 2 / th, d / 2 / tv);
    const near = Math.max(cam.aspect < 1 ? 3.9 / th : 6.2 / th, cam.aspect < 1 ? 5 / tv : 4.4 / tv), dist = this.menu ? Math.max(2.1 / th, 3.4 / tv) : Math.min(fit, near) + 1;
    const vx = th * dist, vz = (tv * dist) / Math.sin(pitch), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2 - 0.3;
    const rx = Math.max(0, (b.x1 - b.x0) / 2 + 0.6 - vx), rz = Math.max(0, (b.z1 - b.z0) / 2 + 1.3 - vz);
    const px = k ? k.x : cx, pz = k ? k.z : cz;
    const to = this.menu ? new THREE.Vector3(px + (cam.aspect > 1 ? -th * dist * 0.4 : 0), k ? k.y + 0.4 : 0, pz + (cam.aspect > 1 ? 0 : tv * dist * 0.72)) : new THREE.Vector3(THREE.MathUtils.clamp(px, cx - rx, cx + rx), k && fit > near ? k.y * 0.6 : 0, THREE.MathUtils.clamp(pz, cz - rz, cz + rz));
    if (this.first) { this.look.copy(to); this.first = false; } else this.look.lerp(to, Math.min(1, dt * 5));
    this.shake = Math.max(0, this.shake - dt);
    const q = this.shake * 0.25;
    cam.position.set(this.look.x + (Math.random() - 0.5) * q, this.look.y + Math.sin(pitch) * dist + (Math.random() - 0.5) * q, this.look.z + Math.cos(pitch) * dist);
    cam.lookAt(this.look.x, this.look.y, this.look.z);
    cam.updateMatrixWorld();

    const mine = s.players.find(p => p.id === me), carry = [...new Set(mine?.stack.map(i => i.k))];
    const away: Array<View['hints'][number] & { t: Thing; d: number }> = [], shown: Thing[] = [];
    for (const i of this.icons) {
      const on = carry.some(c => takes(i.t, c, s)), v = new THREE.Vector3(i.x, i.y, i.z).project(cam);
      i.pop = Math.max(0, i.pop - dt * 4);
      const size = (on ? 0.72 + Math.sin(this.time * 6) * 0.06 : 0.42) + i.pop * 0.25;
      i.s.visible = isContainer(i.t) || (s.mode === 'home' && s.levels[i.t.kind as Source] > 0);
      i.s.scale.setScalar(size); i.s.position.set(i.x, i.y + (on ? Math.abs(Math.sin(this.time * 3)) * 0.14 : 0), i.z);
      i.s.material.opacity = on || !carry.length ? 1 : 0.35;
      i.o.scale.set(1 + i.pop * 0.12, 1 - i.pop * 0.12, 1 + i.pop * 0.12);
      if (!on) continue;
      if (Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98) shown.push(i.t);
      else { const m = Math.max(Math.abs(v.x) / 0.88, Math.abs(v.y) / 0.72); away.push({ t: i.t, cat: i.cat, sign: i.sign, x: v.x / m, y: v.y / m, a: Math.atan2(-v.y, v.x), d: mine ? distTo(i.t, mine.x, mine.z) : 0 }); }
    }
    // One arrow for each kind of thing that has no place inside the picture.
    const best = new Set(carry.filter(c => !shown.some(t => takes(t, c, s))).map(c => away.filter(q => takes(q.t, c, s)).sort((q, z) => q.d - z.d)[0]));
    this.hints = [...best].filter(Boolean);
  }
  /** Where the child's head is on the screen, for the label that counts what it carries. */
  headAt(id: string) {
    const k = this.kids.get(id);
    if (!k) return null;
    const v = new THREE.Vector3(k.x, k.y + 1.35, k.z).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }
  /** Where a point of the screen lies on the floor, for steering with the mouse. */
  pointAt(x: number, y: number, h: number) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3());
  }
}
