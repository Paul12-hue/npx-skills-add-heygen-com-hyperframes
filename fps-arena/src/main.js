// Application bootstrap: renderer, menu background, match lifecycle, pointer lock, main loop.
import { MOBILE, PHONE } from './device.js';
import * as THREE from 'three';
import { settings, saveSettings } from './settings.js';
import { input } from './input.js';
import { TouchControls } from './touch.js';
import { audio } from './audio.js';
import { World } from './world.js';
import { Game } from './game.js';
import { HUD } from './hud.js';
import { Menu } from './menu.js';
import { ViewModel } from './viewmodel.js';
import { MAP_LIST } from './maps.js';
import { MODES } from './config.js';
import { Graphics } from './gfx.js';
import { setTextureQuality } from './textures.js';
import { Assets } from './assets.js';
import { CharacterModel, soldierLook } from './models.js';
import { TEAM_COLORS } from './config.js';

const $ = (id) => document.getElementById(id);

// Crash guard: a mobile browser that runs out of memory kills the tab without any error. A flag is set
// while the menu or a match is loading and cleared once it has run for a while; if it is still set on the
// next start, the page died, so start one graphics level lower.
const BOOT_KEY = 'arena-boot-v1';
let bootTimer = 0;
function markBoot(phase, okAfter) {
  if (!MOBILE) return;
  try { localStorage.setItem(BOOT_KEY, phase); } catch (e) { return; }
  clearTimeout(bootTimer);
  bootTimer = setTimeout(() => { try { localStorage.removeItem(BOOT_KEY); } catch (e) { /* ignore */ } }, okAfter);
}
// a normal close or reload is not a crash
if (MOBILE && typeof window !== 'undefined') window.addEventListener('pagehide', () => { try { localStorage.removeItem(BOOT_KEY); } catch (e) { /* ignore */ } });
function bootGuard() {
  if (!MOBILE) return null;
  let prev = null;
  try { prev = localStorage.getItem(BOOT_KEY); } catch (e) { return null; }
  if (!prev) return null;
  const order = ['ultra', 'high', 'medium', 'low'];
  const i = order.indexOf(settings.quality);
  if (i < 0 || i >= order.length - 1) return null;
  settings.quality = order[i + 1]; settings.autoRes = true; saveSettings();
  return 'Das Spiel wurde beim letzten Start vom Browser beendet (zu wenig Speicher). Grafik auf ' + settings.quality.toUpperCase() + ' gesenkt.';
}
function toast(text) {
  const d = document.createElement('div');
  d.textContent = text;
  d.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:9999;width:max-content;max-width:min(560px,90vw);box-sizing:border-box;padding:10px 16px;border-radius:10px;background:rgba(20,22,26,.9);color:#fff;font:600 13px/1.4 system-ui,sans-serif;text-align:center;pointer-events:none;transition:opacity .6s';
  document.body.appendChild(d);
  // stays until the first tap or key press (a slow phone may still be loading when it appears)
  const close = () => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); };
  setTimeout(() => { window.addEventListener('pointerdown', close, { once: true }); window.addEventListener('keydown', close, { once: true }); }, 1500);
}

class App {
  constructor() {
    this.canvas = $('gl');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !MOBILE || PHONE, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.gfx = new Graphics(this.renderer);
    Assets.init(this.renderer);
    this.gfx.onDowngrade = (q) => {
      settings.quality = q; this.applySettings();
      if (this.hud) this.hud.message('GRAPHICS LOWERED TO ' + q.toUpperCase() + ' FOR A SMOOTH FRAME RATE', 'info');
    };
    // first run: desktops start on ULTRA, tablets on HIGH, phones on MEDIUM (auto resolution keeps it smooth).
    // Set before the menu world is built, or a phone builds it once at full size and runs out of memory.
    if (!settings.gfxV2) { settings.gfxV2 = true; settings.quality = PHONE ? 'medium' : MOBILE ? 'high' : 'ultra'; settings.autoRes = true; saveSettings(); }
    this.crashNote = bootGuard();
    markBoot('menu', 15000);
    this.applySettings();
    this.viewmodel = new ViewModel(this.renderer);
    this.hud = new HUD();
    this.state = 'menu';
    this.game = null;
    // menu background
    this.menuScene = new THREE.Scene();
    this.menuCam = new THREE.PerspectiveCamera(38, 1, 0.05, 900);
    this.menuT = 0;
    this.setMenuMap(settings.play.map);
    this.menu = new Menu(this);
    this.softLock = false;
    this.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
    this.touchUI = new TouchControls(this);
    if (this.crashNote) toast(this.crashNote);
    if (this.touch) { document.body.classList.add('touch'); $('click-to-play').textContent = 'TAP TO PLAY'; }
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('pointerlockchange', () => this.onLockChange());
    this.canvas.addEventListener('click', () => { if (!this.isLocked()) this.requestLock(true); });
    $('click-to-play').addEventListener('click', () => this.requestLock(true));
    document.addEventListener('pointerlockerror', () => { if (this.lockGesture && this.state === 'game') this.enableSoftLock(); });
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.softLock && this.state === 'game') this.pause();
      if (e.code === 'Escape' && this.state === 'paused' && this.menu.current === 'pause') { /* browser already released lock */ }
      if (e.code === 'KeyP' && this.state === 'game') this.pause();
    });
    window.addEventListener('pointerdown', () => audio.init(), { once: true });
    window.addEventListener('keydown', () => audio.init(), { once: true });
    this.last = performance.now();
    this.thumbQueue = MAP_LIST.map((m) => m.id);
    requestAnimationFrame((t) => this.loop(t));
  }

  applySettings() {
    setTextureQuality(settings.quality, this.renderer.capabilities.getMaxAnisotropy());
    this.gfx.configure();
    audio.applyVolumes();
    if (this.touchUI) this.touchUI.applySettings();
    this.resize();
  }

  // Phones: the menu, help card and HUD are laid out for tablet/desktop screens. On a small screen each is laid
  // out at a larger virtual size and scaled down as a whole, so nothing is cut off (touch buttons keep real size).
  fitUI() {
    const w = window.innerWidth, h = window.innerHeight;
    const fit = (el, minH, minW) => {
      if (!el) return;
      const s = Math.min(1, h / minH, w / minW);
      if (s >= 0.999) { el.style.transform = el.style.width = el.style.height = el.style.right = el.style.bottom = ''; return; }
      Object.assign(el.style, { transformOrigin: '0 0', transform: `scale(${s})`, width: w / s + 'px', height: h / s + 'px', right: 'auto', bottom: 'auto' });
    };
    fit($('menu'), 720, 1100);
    fit($('hud'), 540, 820);
    fit(document.querySelector('.t-helpbox'), 620, 900);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.fitUI();
    this.gfx.applyPixelRatio();
    if (this.menuCam) { this.menuCam.aspect = w / h; this.menuCam.updateProjectionMatrix(); }
    if (this.game) this.game.resize(w, h);
  }

  setMenuMap(id, force = false) {
    if (!force && this.menuWorld && this.menuWorld.mapId === id) return;
    // swap in the photo-scanned version as soon as its assets are in
    if (!force) Assets.prepare(id, settings.quality).then(() => { if (this.state === 'menu' && this.menuWorld && this.menuWorld.mapId === id) this.setMenuMap(id, true); }).catch(() => {});
    if (this.gfx.scene === this.menuScene) this.gfx.detach();
    if (this.menuWorld) { this.menuScene.remove(this.menuWorld.group); this.menuWorld.dispose(); }
    this.menuWorld = new World(id, settings.quality, false);
    this.menuWorld.initEnvironment(this.renderer);
    this.menuScene.add(this.menuWorld.group);
    this.menuScene.fog = this.menuWorld.fog;
    this.menuScene.background = this.menuWorld.background;
    this.menuScene.environment = this.menuWorld.envMap || null;
    this.menuScene.environmentIntensity = this.menuWorld.envIntensity || 1;
    this.setupMenuShot();
  }

  // Cinematic menu shot: eye-level camera at a spawn, slow dolly, two operators posed in the foreground
  setupMenuShot() {
    const w = this.menuWorld, d = w.def;
    for (const op of this.menuOps || []) this.menuScene.remove(op.model.root);
    this.menuOps = [];
    const s = d.spawns.A[0] || { x: 0, y: 0, z: 0 };
    const cx = (d.bounds.minX + d.bounds.maxX) / 2, cz = (d.bounds.minZ + d.bounds.maxZ) / 2;
    let fx = cx - s.x, fz = cz - s.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const rx = -fz, rz = fx; // camera right
    const free = (x, z) => !w.col.overlaps(x, s.y + 0.3, z, 0.45, 1.5);
    // operators stand a few metres in, on the right third of the frame
    let dist = 3.4;
    while (dist < 9 && !(free(s.x + fx * dist + rx * 1.1, s.z + fz * dist + rz * 1.1) && free(s.x + fx * (dist + 1.6) + rx * 2.5, s.z + fz * (dist + 1.6) + rz * 2.5))) dist += 0.5;
    this.menuShot = { s, fx, fz, rx, rz, dist };
    const face = Math.atan2(fx, fz); // yaw that looks back at the camera
    const team = TEAM_COLORS ? TEAM_COLORS.A : 0x3aa0ff;
    let mi = (Math.random() * 5) | 0;
    const mk = (weapon, ox, oz, yaw, crouch) => {
      const model = new CharacterModel(team, weapon, 'default', soldierLook('A', mi++));
      this.menuScene.add(model.root);
      const op = { model, x: s.x + fx * oz + rx * ox, z: s.z + fz * oz + rz * ox, y: s.y, yaw, crouch };
      this.menuOps.push(op);
    };
    mk('m4', 1.1, dist, face + 0.55, 0);
    mk('ak', 2.5, dist + 1.6, face + Math.PI * 0.85, 0.0);
  }

  // ---------------------------------------------------------------- match lifecycle
  async startMatch() {
    if (this.starting) return;
    this.starting = true;
    $('loading').classList.add('show');
    $('end-screen').classList.remove('show');
    const lt = $('loading-text');
    lt.textContent = 'LOADING ASSETS…';
    markBoot('match', 20000);
    // mobile: free the menu world before loading the match, so both never sit in memory together
    if (MOBILE && this.menuWorld) { this.menuScene.remove(this.menuWorld.group); this.menuWorld.dispose(); this.menuWorld = null; }
    try {
      await Assets.prepare(settings.play.map, settings.quality, (f) => { lt.textContent = `LOADING ASSETS ${Math.round(f * 100)}%`; });
    } catch (e) { console.warn(e); }
    lt.textContent = 'BUILDING MAP…';
    setTimeout(() => {
      this.starting = false;
      if (this.game) { this.gfx.detach(); this.game.dispose(); this.game = null; }
      const p = settings.play;
      const mode = MODES[p.mode];
      const limit = mode.limits.includes(p.limit) ? p.limit : mode.defLimit;
      saveSettings();
      if (this.menuWorld) { this.menuScene.remove(this.menuWorld.group); this.menuWorld.dispose(); this.menuWorld = null; }
      this.game = new Game(this.renderer, this.viewmodel, this.hud, { mode: p.mode, difficulty: p.difficulty, bots: p.bots, map: p.map, limit });
      this.game.gfx = this.gfx; this.game.app = this;
      this.gfx.attach(this.game.scene, this.game.camera, this.viewmodel);
      this.game.resize(window.innerWidth, window.innerHeight);
      this.state = 'game';
      this.menu.hide();
      $('loading').classList.remove('show');
      this.requestLock();
      if (!this.isLocked()) $('click-to-play').style.display = 'block';
    }, 30);
  }

  quitToMenu() {
    if (this.game) { this.gfx.detach(); this.game.dispose(); this.game = null; }
    this.state = 'menu';
    this.softLock = false;
    this.touchUI.setVisible(false);
    this.canvas.style.cursor = '';
    this.hud.show(false);
    $('click-to-play').style.display = 'none';
    if (document.pointerLockElement) document.exitPointerLock();
    this.setMenuMap(settings.play.map);
    this.menu.show('main');
  }

  pause() {
    if (this.state !== 'game' || !this.game || this.game.state === 'ended') return;
    this.state = 'paused';
    this.softLock = false;
    input.clear();
    this.touchUI.setVisible(false);
    this.canvas.style.cursor = '';
    this.menu.show('pause');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  resume() {
    if (!this.game) return;
    this.state = 'game';
    this.menu.hide();
    this.requestLock(true);
    if (!this.isLocked()) $('click-to-play').style.display = 'block';
  }

  isLocked() { return document.pointerLockElement === this.canvas || this.forceLock || this.softLock; }

  // gesture: true when called directly from a click/tap, so a refusal can fall back to unlocked play
  requestLock(gesture = false) {
    if (this.state !== 'game') return;
    if (this.game && this.game.state === 'ended') return;
    if (this.touch) { this.enableSoftLock(); return; }
    this.lockGesture = gesture;
    const fail = () => { if (gesture && !this.isLocked() && this.state === 'game') this.enableSoftLock(); };
    try {
      const r = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (r && r.catch) r.catch(() => {
        try { const r2 = this.canvas.requestPointerLock(); if (r2 && r2.catch) r2.catch(fail); } catch (e) { fail(); }
      });
    } catch (e) { try { this.canvas.requestPointerLock(); } catch (e2) { fail(); } }
    // some sandboxed frames ignore the request silently
    if (gesture) setTimeout(fail, 700);
  }

  // Play without pointer lock (blocked by the page frame/browser, or touch devices)
  enableSoftLock() {
    if (this.softLock || this.state !== 'game') return;
    this.softLock = true;
    this.onLockChange();
    if (this.touch) this.touchUI.setVisible(true);
    else {
      this.canvas.style.cursor = 'none';
      if (!this.softLockHinted) { this.softLockHinted = true; this.hud.message('MOUSE LOCK BLOCKED: OPEN THE FILE DIRECTLY FOR FULL MOUSE CONTROL', 'info'); }
    }
  }

  onLockChange() {
    const locked = this.isLocked();
    input.locked = locked;
    if (locked) $('click-to-play').style.display = 'none';
    else if (this.state === 'game' && this.game && this.game.state !== 'ended') this.pause();
  }

  // ---------------------------------------------------------------- loop
  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    let dt = (t - this.last) / 1000;
    this.last = t;
    if (!(dt > 0)) dt = 0.016;
    if (this.state === 'game' && this.game) this.gfx.autoResolution(Math.min(dt, 0.25));
    dt = Math.min(dt, 0.05);
    input.locked = this.isLocked();
    const playing = this.state === 'game' && this.game && this.game.state !== 'ended';
    this.touchUI.setVisible(this.touch && this.softLock && playing);
    const cur = !this.touch && this.softLock && playing ? 'none' : '';
    if (this.canvas.style.cursor !== cur) this.canvas.style.cursor = cur;
    if (this.state === 'game' && this.game) {
      this.game.update(dt);
      this.game.render();
    } else if (this.state === 'paused' && this.game) {
      this.game.render();
    } else {
      this.renderMenu(dt);
    }
    if (this.menu && $('menu').style.display !== 'none') this.menu.animatePreviews(dt);
    input.endFrame();
  }

  renderMenu(dt) {
    // generate map thumbnails one per frame
    if (this.thumbQueue.length) { this.makeThumb(this.thumbQueue.shift()); }
    if (!this.menuWorld) return;
    this.menuT += dt;
    const sh = this.menuShot, t = this.menuT;
    // slow lateral dolly with a little handheld breathing
    const sway = Math.sin(t * 0.11) * 1.1, push = Math.sin(t * 0.07) * 0.6;
    const px = sh.s.x + sh.rx * (sway - 0.2) - sh.fx * (0.4 - push), pz = sh.s.z + sh.rz * (sway - 0.2) - sh.fz * (0.4 - push);
    this.menuCam.position.set(px + Math.sin(t * 0.9) * 0.012, sh.s.y + 1.45 + Math.sin(t * 0.6) * 0.02, pz);
    const tx = sh.s.x + sh.fx * (sh.dist + 6) + sh.rx * 0.6, tz = sh.s.z + sh.fz * (sh.dist + 6) + sh.rz * 0.6;
    this.menuCam.lookAt(tx, sh.s.y + 1.25, tz);
    for (const op of this.menuOps) {
      op.model.update(dt, { x: op.x, y: op.y, z: op.z, yaw: op.yaw + Math.sin(t * 0.3 + op.x) * 0.04, pitch: -0.12, speed: 0, crouch: op.crouch, slide: false, air: false, vx: 0, vz: 0 });
    }
    this.menuWorld.update(dt, this.menuCam.position);
    const g = this.gfx;
    if (g.post) {
      if (g.scene !== this.menuScene) {
        g.attach(this.menuScene, this.menuCam, null);
        const th = this.menuWorld.def.theme;
        g.setSun(this.menuWorld.sunDir, th.sunColor, th.indoor || th.night ? 0 : 0.3);
        g.setLook(th.look || 'neutral');
      }
      g.render(false);
    } else this.renderer.render(this.menuScene, this.menuCam);
  }

  makeThumb(id) {
    const w = new World(id, 'low', false);
    const scene = new THREE.Scene();
    scene.add(w.group); scene.fog = w.fog; scene.background = w.background;
    const b = w.def.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 900);
    cam.position.set(cx + ext * 0.55, ext * 0.55 + (w.def.killY > 0 ? 12 : 0), cz + ext * 0.62);
    cam.lookAt(cx, w.def.killY > 0 ? 9 : 0, cz);
    const rt = new THREE.WebGLRenderTarget(480, 270, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.renderer.setRenderTarget(rt);
    this.renderer.render(scene, cam);
    const px = new Uint8Array(480 * 270 * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, 480, 270, px);
    this.renderer.setRenderTarget(null);
    const c = document.createElement('canvas'); c.width = 480; c.height = 270;
    const g = c.getContext('2d');
    const img = g.createImageData(480, 270);
    for (let y = 0; y < 270; y++) img.data.set(px.subarray((269 - y) * 480 * 4, (270 - y) * 480 * 4), y * 480 * 4);
    g.putImageData(img, 0, 0);
    rt.dispose(); w.dispose();
    this.menu.setThumb(id, c.toDataURL('image/jpeg', 0.85));
  }
}

const app = new App();
window.__arena = app;
app.input = input; // debug / automation hook
