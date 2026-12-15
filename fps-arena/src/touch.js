// On-screen touch controls for iPad / tablets.
// Left side: visible move stick (floats to where the thumb lands; push fully forward = sprint,
// past the rim = tactical sprint). Right side: drag anywhere to look (with acceleration and aim
// assist), large labelled buttons arranged around the right thumb. Everything feeds the shared
// Input object, so the game logic is the same as with keyboard and mouse.
import { input } from './input.js';
import { settings, saveSettings } from './settings.js';

const SVG = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const S = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const ICON = {
  fire: SVG(`<circle cx="12" cy="12" r="7" ${S}/><path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5" ${S}/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>`),
  aim: SVG(`<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" ${S}/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>`),
  jump: SVG(`<path d="M12 3.5 4.5 11.5h4.5v8.5h6v-8.5h4.5z" fill="currentColor"/>`),
  crouch: SVG(`<path d="M5 5.5l7 6 7-6M5 12l7 6 7-6" ${S}/>`),
  reload: SVG(`<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" ${S}/><path d="M19.5 3.5v5h-5" ${S}/>`),
  swap: SVG(`<path d="M4 8h15l-4-4M20 16H5l4 4" ${S}/>`),
  nade: SVG(`<circle cx="11" cy="14.5" r="6.5" fill="currentColor"/><rect x="8.5" y="4" width="5" height="4" rx="1" fill="currentColor"/><path d="M13.5 5.5h4v3" ${S}/>`),
  melee: SVG(`<path d="M4 20l5.5-5.5M9.5 14.5 20 4c.5 4.5-1.5 9-6.5 12.5z" ${S}/>`),
  pause: SVG(`<rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor"/>`),
  score: SVG(`<path d="M5 7h14M5 12h14M5 17h14" ${S}/>`),
  help: SVG(`<path d="M9.2 9a3 3 0 1 1 4.3 2.7c-1 .5-1.5 1.2-1.5 2.3M12 17.5v.5" ${S}/>`),
};

// id, label, input code (action name or raw), icon, css class, behaviour
const BUTTONS = [
  ['fire', 'FEUER', 'Mouse0', 'fire', 't-fire', 'hold'],
  ['fireL', 'FEUER', 'Mouse0', 'fire', 't-fireL', 'hold'],
  ['ads', 'ZIELEN', 'Mouse2', 'aim', 't-ads', 'toggle'],
  ['jump', 'SPRUNG', 'jump', 'jump', 't-jump', 'hold'],
  ['crouch', 'DUCKEN', 'crouch', 'crouch', 't-crouch', 'hold'],
  ['reload', 'NACHLADEN', 'reload', 'reload', 't-reload', 'hold'],
  ['swap', 'WAFFE', 'swap', 'swap', 't-swap', 'hold'],
  ['nade', 'GRANATE', 'equipment', 'nade', 't-nade', 'hold'],
  ['melee', 'MESSER', 'melee', 'melee', 't-melee', 'hold'],
  ['score', '', 'scoreboard', 'score', 't-score t-small', 'hold'],
  ['help', '', null, 'help', 't-help t-small', 'help'],
  ['pause', '', null, 'pause', 't-pause t-small', 'pause'],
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
    root.innerHTML = `
      <div class="t-stick"><div class="t-sprint">▲ SPRINT</div><div class="t-ring"></div><div class="t-knob"></div><div class="t-stick-label">BEWEGEN</div></div>
      <div class="t-look-hint">Wischen zum Umsehen</div>
      ${BUTTONS.map(([id, label, , icon, cls]) => `<div class="t-btn ${cls}" data-id="${id}">${ICON[icon]}${label ? `<span>${label}</span>` : ''}</div>`).join('')}
      <div class="t-autofire">AUTO-FEUER</div>
      <div class="t-helpbox">
        <div class="t-help-card t-help-simple">
          <h2>SO EINFACH GEHT'S</h2>
          <div class="t-help-grid t-help-grid2">
            <div><b>Linker Daumen = Laufen</b>Links auflegen und schieben. Ganz nach vorn = sprinten.</div>
            <div><b>Rechter Daumen = Umsehen</b>Rechts wischen. Sobald ein Gegner im Fadenkreuz ist, <b class="y">schießt du automatisch</b>.</div>
            <div><b>ZIELEN</b>Antippen = durchs Visier schauen (genauer). Nochmal = zurück.</div>
            <div><b>SPRUNG · SLIDE</b>Großer Knopf = springen, <b class="y">gedrückt halten = Bunny Hop</b>. SLIDE im Sprint = rutschen, dann SPRUNG = Slide-Jump. Stick über den Rand = Taktik-Sprint.</div>
          </div>
          <p>Nachladen passiert automatisch. Waffe wechseln: kleiner WAFFE-Knopf oder oben auf die Waffe tippen.<br>Mehr Knöpfe (Granate, Messer …): Pause → Settings → Touch → „Einfache Steuerung“ aus.</p>
          <button class="btn primary t-help-ok">LOS GEHT'S</button>
        </div>
        <div class="t-help-card t-help-pro">
          <h2>STEUERUNG</h2>
          <div class="t-help-grid">
            <div><b>Linker Daumen</b>Irgendwo links auflegen und ziehen = laufen. Ganz nach vorn schieben = <b class="y">Sprinten</b>, über den Rand hinaus = <b class="y">Tactical Sprint</b>.</div>
            <div><b>Rechter Daumen</b>Irgendwo rechts wischen = umsehen. <b class="y">FEUER</b> halten schießt, und du kannst dabei weiter zielen (Finger ziehen).</div>
            <div><b>ZIELEN</b>Einmal tippen = über Visier zielen, nochmal tippen = zurück. Die Zielhilfe hält das Fadenkreuz leicht am Gegner.</div>
            <div><b>DUCKEN</b>Im Sprint tippen = <b class="y">Slide</b>. Während des Slides SPRUNG = Slide Cancel. Nach der Landung sofort wieder SPRUNG = Bunny Hop.</div>
            <div><b>NACHLADEN · WAFFE</b>Magazin wechseln · zwischen Primär- und Sekundärwaffe wechseln (oder oben auf die Waffenanzeige tippen).</div>
            <div><b>GRANATE · MESSER</b>Ausrüstung werfen · Nahkampfangriff (von hinten sofort tödlich).</div>
          </div>
          <p>Größe der Buttons, Umsehen-Empfindlichkeit und Zielhilfe: Pause → Settings → Touch.</p>
          <button class="btn primary t-help-ok t-help-ok2">LOS GEHT'S</button>
        </div>
      </div>`;
    document.body.appendChild(root);
    this.root = root;
    this.stickEl = root.querySelector('.t-stick');
    this.knob = root.querySelector('.t-knob');
    this.sprintEl = root.querySelector('.t-sprint');
    this.helpEl = root.querySelector('.t-helpbox');
    this.stick = null; // {id, x, y}
    this.looks = new Map(); // touch id -> {x, y}
    this.btnTouch = new Map(); // touch id -> button def
    this.moveKeys = new Set();
    this.sprintState = 0; // 0 none, 1 sprint, 2 tactical
    const opt = { passive: false };
    root.addEventListener('touchstart', (e) => this.start(e), opt);
    root.addEventListener('touchmove', (e) => this.move(e), opt);
    root.addEventListener('touchend', (e) => this.end(e), opt);
    root.addEventListener('touchcancel', (e) => this.end(e), opt);
    root.querySelectorAll('.t-help-ok').forEach((b) => b.addEventListener('click', () => this.showHelp(false)));
    this.autoEl = root.querySelector('.t-autofire');
    // iOS: no pinch-zoom / double-tap zoom while playing
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    this.applySettings();
    window.addEventListener('resize', () => this.applySettings());
  }

  applySettings() {
    const t = settings.touch;
    // the layout is sized for a tablet (~760px tall); a phone in landscape (~390px) gets proportionally smaller buttons
    const fit = Math.max(0.62, Math.min(1, window.innerHeight / 760));
    this.root.style.setProperty('--ts', String(t.buttonScale * fit));
    this.root.style.setProperty('--to', String(t.opacity));
    this.root.classList.toggle('no-left-fire', !t.leftFire);
    this.root.classList.toggle('simple', !!t.simple);
    // auto-fire shoots for you: no fire button, the right thumb gets big movement buttons instead
    const af = !!(t.simple && t.autoFire);
    this.root.classList.toggle('af', af);
    const cl = this.root.querySelector('.t-crouch span');
    if (cl) cl.textContent = af ? 'SLIDE' : 'DUCKEN';
  }

  setVisible(v) {
    if (v === this.visible) return;
    this.visible = v;
    input.touchActive = v;
    this.root.style.display = v ? 'block' : 'none';
    if (!v) { this.releaseAll(); this.showHelp(false); }
    else {
      this.applySettings();
      this.resetStick();
      if (!(settings.touch.simple ? settings.touch.helpSeen3 : settings.touch.helpSeen)) this.showHelp(true);
    }
  }

  showHelp(v) {
    this.helpEl.style.display = v ? 'flex' : 'none';
    this.helpOpen = v;
    if (v) this.releaseAll();
    else if (settings.touch.simple ? !settings.touch.helpSeen3 : !settings.touch.helpSeen) { if (settings.touch.simple) settings.touch.helpSeen3 = true; else settings.touch.helpSeen = true; saveSettings(); }
  }

  releaseAll() {
    for (const k of this.moveKeys) release(k);
    this.moveKeys.clear();
    for (const [, b] of this.btnTouch) if (b[5] === 'hold') release(codeOf(b[2]));
    release('Mouse2');
    this.btnTouch.clear(); this.looks.clear(); this.stick = null;
    this.sprintState = 0;
    this.resetStick();
    this.root.querySelectorAll('.t-btn.on').forEach((el) => el.classList.remove('on'));
  }

  resetStick() {
    this.stickEl.classList.remove('on', 'sprint', 'tac');
    this.stickEl.style.left = ''; this.stickEl.style.top = '';
    this.knob.style.transform = 'translate(-50%, -50%)';
  }

  // tapping the weapon slots in the HUD swaps weapons
  hitSlots(t) {
    const el = document.getElementById('slots');
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (t.clientX >= r.left - 10 && t.clientX <= r.right + 10 && t.clientY >= r.top - 10 && t.clientY <= r.bottom + 10) {
      press(settings.keys.swap); setTimeout(() => release(settings.keys.swap), 60);
      return true;
    }
    return false;
  }

  start(e) {
    if (this.helpOpen) return; // let the help card's button receive the tap
    e.preventDefault();
    for (const t of e.changedTouches) {
      const btnEl = t.target.closest && t.target.closest('.t-btn');
      if (btnEl) {
        const def = BUTTONS.find((b) => b[0] === btnEl.dataset.id);
        if (def[5] === 'pause') { this.app.pause(); return; }
        if (def[5] === 'help') { this.showHelp(true); return; }
        if (def[5] === 'toggle') {
          const c = codeOf(def[2]);
          if (input.down.has(c)) { release(c); btnEl.classList.remove('on'); } else { press(c); btnEl.classList.add('on'); }
        } else { press(codeOf(def[2])); btnEl.classList.add('on'); }
        this.btnTouch.set(t.identifier, def);
        // fire buttons keep steering the view while held
        if (def[0] === 'fire' || def[0] === 'fireL') this.looks.set(t.identifier, { x: t.clientX, y: t.clientY, t: performance.now() });
        continue;
      }
      if (this.hitSlots(t)) continue;
      const W = window.innerWidth, H = window.innerHeight;
      if (!this.stick && t.clientX < W * 0.42 && t.clientY > H * 0.28) {
        this.stick = { id: t.identifier, x: t.clientX, y: t.clientY };
        this.stickEl.style.left = t.clientX + 'px'; this.stickEl.style.top = t.clientY + 'px';
        this.stickEl.classList.add('on');
        continue;
      }
      this.looks.set(t.identifier, { x: t.clientX, y: t.clientY, t: performance.now() });
    }
  }

  move(e) {
    if (this.helpOpen) return;
    e.preventDefault();
    const sens = settings.touch.lookSens;
    for (const t of e.changedTouches) {
      if (this.stick && t.identifier === this.stick.id) { this.updateStick(t.clientX - this.stick.x, t.clientY - this.stick.y); continue; }
      const l = this.looks.get(t.identifier);
      if (l) {
        const now = performance.now();
        const ddx = t.clientX - l.x, ddy = t.clientY - l.y;
        const dtm = Math.max(4, now - l.t);
        // speed-dependent gain: precise when moving slowly, fast flicks turn quickly
        const v = Math.hypot(ddx, ddy) / dtm; // px per ms
        const gain = 3.2 * sens * (1 + Math.min(1.6, v * 0.9));
        input.dx += ddx * gain; input.dy += ddy * gain * 0.85;
        l.x = t.clientX; l.y = t.clientY; l.t = now;
      }
    }
  }

  end(e) {
    if (this.helpOpen) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.stick && t.identifier === this.stick.id) {
        this.stick = null;
        for (const k of this.moveKeys) release(k);
        this.moveKeys.clear();
        this.sprintState = 0;
        this.resetStick();
      }
      this.looks.delete(t.identifier);
      const def = this.btnTouch.get(t.identifier);
      if (def) {
        this.btnTouch.delete(t.identifier);
        if (def[5] === 'hold') {
          const stillHeld = [...this.btnTouch.values()].some((b) => b[2] === def[2]);
          if (!stillHeld) release(codeOf(def[2]));
          const el = this.root.querySelector(`[data-id="${def[0]}"]`); if (el) el.classList.remove('on');
        }
      }
    }
  }

  // flash the auto-fire badge while it is shooting
  setAutoFire(on) { if (this.autoEl && on !== this._af) { this._af = on; this.autoEl.classList.toggle('on', on); } }

  updateStick(dx, dy) {
    const R = 70 * settings.touch.buttonScale;
    const d = Math.hypot(dx, dy);
    const s = d > R ? R / d : 1;
    this.knob.style.transform = `translate(calc(-50% + ${dx * s}px), calc(-50% + ${dy * s}px))`;
    const nx = dx / Math.max(d, 1), ny = dy / Math.max(d, 1);
    const mag = d / R;
    const K = settings.keys;
    const want = new Set();
    if (mag > 0.15) {
      if (ny < -0.38) want.add(K.forward);
      if (ny > 0.38) want.add(K.back);
      if (nx < -0.38) want.add(K.left);
      if (nx > 0.38) want.add(K.right);
    }
    // sprint when pushed (almost) fully forward; past the rim = tactical sprint
    let sp = 0;
    const simple = settings.touch.simple;
    if (ny < -0.7 && mag > (simple ? 0.6 : 0.85)) sp = mag > (simple ? 1.25 : 1.35) ? 2 : 1;
    if (sp) want.add(K.sprint);
    for (const k of this.moveKeys) if (!want.has(k)) release(k);
    for (const k of want) if (!this.moveKeys.has(k)) press(k);
    if (sp === 2 && this.sprintState === 1) { release(K.sprint); press(K.sprint); } // double-tap → tactical
    this.sprintState = sp;
    this.stickEl.classList.toggle('sprint', sp === 1);
    this.stickEl.classList.toggle('tac', sp === 2);
    this.moveKeys = want;
  }
}
