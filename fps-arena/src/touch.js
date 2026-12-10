// On-screen touch controls for phones/tablets: left stick to move (push fully to sprint),
// drag anywhere else to look, buttons for fire/aim/jump/crouch/reload/swap/grenade/melee.
// Everything is fed into the shared Input object, so the game code is unchanged.
import { input } from './input.js';
import { settings } from './settings.js';

const BUTTONS = [
  // id, label, action (settings.keys) or raw code, css position class, mode
  ['fire', 'FIRE', 'Mouse0', 't-fire', 'hold'],
  ['fire2', 'FIRE', 'Mouse0', 't-fire2', 'hold'],
  ['ads', 'AIM', 'Mouse2', 't-ads', 'toggle'],
  ['jump', 'JUMP', 'jump', 't-jump', 'hold'],
  ['crouch', 'SLIDE', 'crouch', 't-crouch', 'hold'],
  ['reload', 'R', 'reload', 't-reload', 'hold'],
  ['swap', '⇄', 'swap', 't-swap', 'hold'],
  ['nade', 'G', 'equipment', 't-nade', 'hold'],
  ['melee', 'V', 'melee', 't-melee', 'hold'],
  ['score', '☰', 'scoreboard', 't-score', 'hold'],
  ['pause', 'II', null, 't-pause', 'pause'],
];

const codeOf = (a) => (a.startsWith('Mouse') ? a : settings.keys[a]);
const press = (code) => { if (!input.down.has(code)) input.pressedSet.add(code); input.down.add(code); };
const release = (code) => { if (input.down.has(code)) { input.down.delete(code); input.releasedSet.add(code); } };

export class TouchControls {
  constructor(app) {
    this.app = app;
    this.visible = false;
    const root = document.createElement('div');
    root.id = 'touch';
    root.innerHTML = '<div class="t-stick"><div class="t-knob"></div></div>' +
      BUTTONS.map(([id, label, , cls]) => `<div class="t-btn ${cls}" data-id="${id}">${label}</div>`).join('');
    document.body.appendChild(root);
    this.root = root;
    this.stickEl = root.querySelector('.t-stick');
    this.knob = root.querySelector('.t-knob');
    this.stick = null; // {id, x, y}
    this.looks = new Map(); // touch id -> {x, y}
    this.btnTouch = new Map(); // touch id -> button def
    this.moveKeys = new Set();
    const opt = { passive: false };
    root.addEventListener('touchstart', (e) => this.start(e), opt);
    root.addEventListener('touchmove', (e) => this.move(e), opt);
    root.addEventListener('touchend', (e) => this.end(e), opt);
    root.addEventListener('touchcancel', (e) => this.end(e), opt);
  }

  setVisible(v) {
    if (v === this.visible) return;
    this.visible = v;
    this.root.style.display = v ? 'block' : 'none';
    if (!v) this.releaseAll();
  }

  releaseAll() {
    for (const k of this.moveKeys) release(k);
    this.moveKeys.clear();
    for (const [, b] of this.btnTouch) if (b[4] === 'hold') release(codeOf(b[2]));
    this.btnTouch.clear(); this.looks.clear(); this.stick = null;
    this.stickEl.classList.remove('on');
    this.root.querySelectorAll('.t-btn.on').forEach((el) => el.classList.remove('on'));
  }

  start(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const btnEl = t.target.closest && t.target.closest('.t-btn');
      if (btnEl) {
        const def = BUTTONS.find((b) => b[0] === btnEl.dataset.id);
        if (def[4] === 'pause') { this.app.pause(); return; }
        if (def[4] === 'toggle') {
          const c = codeOf(def[2]);
          if (input.down.has(c)) { release(c); btnEl.classList.remove('on'); } else { press(c); btnEl.classList.add('on'); }
        } else { press(codeOf(def[2])); btnEl.classList.add('on'); }
        this.btnTouch.set(t.identifier, def);
        // fire buttons also steer the view while held
        if (def[0] === 'fire' || def[0] === 'fire2') this.looks.set(t.identifier, { x: t.clientX, y: t.clientY });
        continue;
      }
      if (!this.stick && t.clientX < window.innerWidth * 0.4 && t.clientY > window.innerHeight * 0.3) {
        this.stick = { id: t.identifier, x: t.clientX, y: t.clientY };
        this.stickEl.style.left = t.clientX + 'px'; this.stickEl.style.top = t.clientY + 'px';
        this.stickEl.classList.add('on');
        this.knob.style.transform = 'translate(-50%, -50%)';
        continue;
      }
      this.looks.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
  }

  move(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.stick && t.identifier === this.stick.id) { this.updateStick(t.clientX - this.stick.x, t.clientY - this.stick.y); continue; }
      const l = this.looks.get(t.identifier);
      if (l) {
        const k = 1.6; // touch drags need more gain than a mouse
        input.dx += (t.clientX - l.x) * k; input.dy += (t.clientY - l.y) * k;
        l.x = t.clientX; l.y = t.clientY;
      }
    }
  }

  end(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.stick && t.identifier === this.stick.id) {
        this.stick = null; this.stickEl.classList.remove('on');
        for (const k of this.moveKeys) release(k);
        this.moveKeys.clear();
      }
      this.looks.delete(t.identifier);
      const def = this.btnTouch.get(t.identifier);
      if (def) {
        this.btnTouch.delete(t.identifier);
        if (def[4] === 'hold') {
          const stillHeld = [...this.btnTouch.values()].some((b) => b[2] === def[2]);
          if (!stillHeld) release(codeOf(def[2]));
          const el = this.root.querySelector(`[data-id="${def[0]}"]`); if (el) el.classList.remove('on');
        }
      }
    }
  }

  updateStick(dx, dy) {
    const R = 56;
    const d = Math.hypot(dx, dy);
    const s = d > R ? R / d : 1;
    this.knob.style.transform = `translate(calc(-50% + ${dx * s}px), calc(-50% + ${dy * s}px))`;
    const nx = dx / R, ny = dy / R;
    const want = new Set();
    if (d > 12) {
      if (ny < -0.35) want.add(settings.keys.forward);
      if (ny > 0.35) want.add(settings.keys.back);
      if (nx < -0.35) want.add(settings.keys.left);
      if (nx > 0.35) want.add(settings.keys.right);
      // push the stick past its rim to sprint
      if (ny < -0.5 && d > R * 1.15) want.add(settings.keys.sprint);
    }
    for (const k of this.moveKeys) if (!want.has(k)) release(k);
    for (const k of want) if (!this.moveKeys.has(k)) press(k);
    this.moveKeys = want;
  }
}
