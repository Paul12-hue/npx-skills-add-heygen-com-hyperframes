// Application bootstrap: renderer, menu background, match lifecycle, pointer lock, main loop.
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

const $ = (id) => document.getElementById(id);

class App {
  constructor() {
    this.canvas = $('gl');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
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
    this.applySettings();
    this.viewmodel = new ViewModel(this.renderer);
    this.hud = new HUD();
    this.state = 'menu';
    this.game = null;
    // menu background
    this.menuScene = new THREE.Scene();
    this.menuCam = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    this.menuT = 0;
    this.setMenuMap(settings.play.map);
    this.menu = new Menu(this);
    this.softLock = false;
    this.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
    this.touchUI = new TouchControls(this);
    if (!settings.gfxV2) {
      // graphics overhaul: desktops start on ULTRA, tablets on HIGH (same lighting, lighter AO/AA); auto resolution keeps it smooth
      settings.gfxV2 = true; settings.quality = this.touch ? 'high' : 'ultra'; settings.autoRes = true; saveSettings(); this.applySettings();
    }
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

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.gfx.applyPixelRatio();
    if (this.menuCam) { this.menuCam.aspect = w / h; this.menuCam.updateProjectionMatrix(); }
    if (this.game) this.game.resize(w, h);
  }

  setMenuMap(id, force = false) {
    if (!force && this.menuWorld && this.menuWorld.mapId === id) return;
    // swap in the photo-scanned version as soon as its assets are in
    if (!force) Assets.prepare(id, settings.quality).then(() => { if (this.state === 'menu' && this.menuWorld && this.menuWorld.mapId === id) this.setMenuMap(id, true); }).catch(() => {});
    if (this.menuWorld) { this.menuScene.remove(this.menuWorld.group); this.menuWorld.dispose(); }
    this.menuWorld = new World(id, settings.quality, false);
    this.menuWorld.initEnvironment(this.renderer);
    this.menuScene.add(this.menuWorld.group);
    this.menuScene.fog = this.menuWorld.fog;
    this.menuScene.background = this.menuWorld.background;
    this.menuScene.environment = this.menuWorld.envMap || null;
    this.menuScene.environmentIntensity = this.menuWorld.envIntensity || 1;
  }

  // ---------------------------------------------------------------- match lifecycle
  async startMatch() {
    if (this.starting) return;
    this.starting = true;
    $('loading').classList.add('show');
    $('end-screen').classList.remove('show');
    const lt = $('loading-text');
    lt.textContent = 'LOADING ASSETS…';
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
    this.menuT += dt * 0.06;
    const b = this.menuWorld.def.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const r = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.42;
    const baseY = this.menuWorld.def.killY > 0 ? 22 : 12;
    this.menuCam.position.set(cx + Math.cos(this.menuT) * r, baseY + Math.sin(this.menuT * 0.7) * 2, cz + Math.sin(this.menuT) * r);
    this.menuCam.lookAt(cx, this.menuWorld.def.killY > 0 ? 10 : 1, cz);
    this.renderer.render(this.menuScene, this.menuCam);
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
