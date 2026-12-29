export interface Move { x: number; z: number }

/** Keys, a stick that appears under the finger, or walking towards the mouse. */
export class Controls {
  private keys = new Set<string>();
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  mouse: { x: number; y: number } | null = null;
  touch = matchMedia('(pointer: coarse)').matches;
  enabled = false;
  onAction = () => {}; onShop = () => {}; onShove = () => {}; onMenu = () => {};

  constructor(canvas: HTMLElement, private base: HTMLElement, private knob: HTMLElement) {
    const typing = (e: Event) => e.target instanceof HTMLInputElement;
    addEventListener('keydown', e => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape' && !e.repeat) { this.onMenu(); return; }
      if (!this.enabled) return;
      if (e.code === 'KeyE' && !e.repeat) { this.onShop(); return; }
      if (e.code === 'KeyF' && !e.repeat) { this.onShove(); return; }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.onAction(); return; }
      if (e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());
    canvas.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType === 'mouse') { if (e.button === 0) this.mouse = { x: e.clientX, y: e.clientY }; return; }
      this.touch = true;
      if (!this.stick) { this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; this.draw(); }
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { if (this.mouse) this.mouse = { x: e.clientX, y: e.clientY }; return; }
      const s = this.stick;
      if (!s || s.id !== e.pointerId) return;
      s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
      const d = Math.hypot(s.dx, s.dy), R = 56;
      // The stick follows a finger that wanders off, so turning around stays quick.
      if (d > R) { s.x += s.dx * (1 - R / d); s.y += s.dy * (1 - R / d); s.dx *= R / d; s.dy *= R / d; }
      this.draw();
    });
    const up = (e: PointerEvent) => { if (e.pointerType === 'mouse') this.mouse = null; else if (this.stick?.id === e.pointerId) { this.stick = null; this.draw(); } };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }
  clear() { this.keys.clear(); this.stick = null; this.mouse = null; this.draw(); }
  private draw() {
    const s = this.stick;
    this.base.hidden = !s;
    if (!s) return;
    this.base.style.transform = `translate(${s.x - 60}px, ${s.y - 60}px)`;
    this.knob.style.transform = `translate(${s.dx}px, ${s.dy}px)`;
  }
  read(toFloor: (x: number, y: number) => { dx: number; dz: number } | null): Move {
    if (!this.enabled) return { x: 0, z: 0 };
    const k = (...c: string[]) => (c.some(q => this.keys.has(q)) ? 1 : 0);
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), z = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
    if (!x && !z && this.stick) { const d = Math.hypot(this.stick.dx, this.stick.dy); if (d > 8) { const f = Math.min(1, d / 40) / d; x = this.stick.dx * f; z = this.stick.dy * f; } return { x, z }; }
    if (!x && !z && this.mouse) { const p = toFloor(this.mouse.x, this.mouse.y); if (p) { const d = Math.hypot(p.dx, p.dz); if (d > 0.25) return { x: p.dx / d, z: p.dz / d }; } }
    const l = Math.hypot(x, z);
    return l > 1 ? { x: x / l, z: z / l } : { x, z };
  }
}
