// Keyboard / mouse input with rebindable actions. Mouse buttons are exposed as codes Mouse0..Mouse4.
import { settings } from './settings.js';

class Input {
  constructor() {
    this.down = new Set();
    this.pressedSet = new Set();
    this.releasedSet = new Set();
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.locked = false;
    this.captureKey = null; // callback used by the keybind menu
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      if (this.captureKey) { e.preventDefault(); const cb = this.captureKey; this.captureKey = null; cb(e.code); return; }
      if (['Tab', 'Space'].includes(e.code) && this.locked) e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      if (!this.down.has(e.code)) this.pressedSet.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.releasedSet.add(e.code);
    });
    window.addEventListener('mousedown', (e) => {
      const code = 'Mouse' + e.button;
      if (this.captureKey && e.button !== 0) { e.preventDefault(); const cb = this.captureKey; this.captureKey = null; cb(code); return; }
      if (!this.locked) return;
      this.pressedSet.add(code);
      this.down.add(code);
    });
    window.addEventListener('mouseup', (e) => {
      const code = 'Mouse' + e.button;
      this.down.delete(code);
      this.releasedSet.add(code);
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // clamp absurd spikes some browsers emit on pointer lock
      const mx = Math.max(-300, Math.min(300, e.movementX || 0));
      const my = Math.max(-300, Math.min(300, e.movementY || 0));
      this.dx += mx; this.dy += my;
    });
    window.addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.clear());
  }

  clear() { this.down.clear(); this.pressedSet.clear(); this.releasedSet.clear(); this.dx = this.dy = this.wheel = 0; }

  code(action) { return settings.keys[action]; }
  isDown(action) { return this.down.has(settings.keys[action]); }
  pressed(action) { return this.pressedSet.has(settings.keys[action]); }
  released(action) { return this.releasedSet.has(settings.keys[action]); }
  rawDown(code) { return this.down.has(code); }
  rawPressed(code) { return this.pressedSet.has(code); }
  rawReleased(code) { return this.releasedSet.has(code); }

  endFrame() { this.pressedSet.clear(); this.releasedSet.clear(); this.dx = 0; this.dy = 0; this.wheel = 0; }
}

export const input = new Input();
