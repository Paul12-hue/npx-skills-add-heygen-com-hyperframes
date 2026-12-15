// Main menu, play setup, loadout, armory, map select, settings and pause screens.
import { MOBILE } from './device.js';
import * as THREE from 'three';
import { settings, saveSettings, resetSettings, KEY_LABELS, keyName } from './settings.js';
import { WEAPONS, PRIMARIES, SECONDARIES, EQUIPMENT, SKINS, CROSSHAIRS, MODES, DIFFICULTY } from './config.js';
import { MAP_LIST } from './maps.js';
import { buildWeapon } from './models.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { audio } from './audio.js';
import { input } from './input.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

export class Menu {
  constructor(app) {
    this.app = app;
    this.current = 'main';
    this.thumbs = {};
    this.selectedSkinWeapon = settings.loadout.primary;
    this.wpSelected = 'm4';
    this.settingsReturn = 'main';
    this.setTab = 'game';
    // navigation
    document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      const go = b.dataset.go;
      audio.init(); audio.ui(go === 'main' ? 'back' : 'click');
      if (go === 'back-settings') { this.show(this.settingsReturn); return; }
      if (go === 'settings') this.settingsReturn = 'main';
      this.show(go);
    }));
    document.addEventListener('mouseover', (e) => { if (e.target.closest && e.target.closest('button') && this.app.state !== 'game') audio.ui('hover'); });
    $('quick-card').addEventListener('click', () => { audio.init(); audio.ui('start'); this.app.startMatch(); });
    $('btn-start').addEventListener('click', () => { audio.init(); audio.ui('start'); this.app.startMatch(); });
    $('btn-resume').addEventListener('click', () => { audio.ui('click'); this.app.resume(); });
    $('btn-pause-settings').addEventListener('click', () => { audio.ui('click'); this.settingsReturn = 'pause'; this.show('settings'); });
    $('btn-restart').addEventListener('click', () => { audio.ui('start'); this.app.startMatch(); });
    $('btn-quit').addEventListener('click', () => { audio.ui('back'); this.app.quitToMenu(); });
    $('btn-again').addEventListener('click', () => { audio.ui('start'); this.app.startMatch(); });
    $('btn-end-menu').addEventListener('click', () => { audio.ui('back'); this.app.quitToMenu(); });
    $('bots-minus').addEventListener('click', () => { settings.play.bots = Math.max(1, settings.play.bots - 1); this.renderPlay(); });
    $('bots-plus').addEventListener('click', () => { settings.play.bots = Math.min(11, settings.play.bots + 1); this.renderPlay(); });
    document.querySelectorAll('#set-tabs button').forEach((b) => b.addEventListener('click', () => { this.setTab = b.dataset.tab; this.renderSettings(); audio.ui('click'); }));
    // weapon preview renderer (small, separate context)
    this.previews = [];
    this.renderAll();
    this.show('main');
  }

  show(name) {
    this.current = name;
    document.querySelectorAll('#menu .screen').forEach((s) => s.classList.toggle('show', s.id === 'menu-' + name));
    $('menu').style.display = 'block';
    $('menu').classList.toggle('cine', name === 'main');
    if (name === 'play') this.renderPlay();
    if (name === 'loadout') this.renderLoadout();
    if (name === 'weapons') this.renderWeapons();
    if (name === 'maps') this.renderMaps();
    if (name === 'settings') this.renderSettings();
    if (name === 'main') this.renderQuick();
    // the 3D background only shows behind non-pause screens
    $('menu').querySelector('.menu-bg-shade').style.display = name === 'pause' ? 'none' : 'block';
  }

  hide() { $('menu').style.display = 'none'; }

  renderAll() { this.renderQuick(); }

  renderQuick() {
    const p = settings.play;
    const map = MAP_LIST.find((m) => m.id === p.map);
    const mode = MODES[p.mode];
    const thumb = this.thumbs[map.id] ? `style="background-image:url(${this.thumbs[map.id]})"` : '';
    $('quick-card').innerHTML = `<div class="dp-thumb" ${thumb}></div>
      <div class="dp-body">
        <div class="dp-kicker">NÄCHSTER AUFTRAG</div>
        <div class="dp-mode">${mode.name.toUpperCase()}</div>
        <div class="dp-meta"><span>${map.name.toUpperCase()}</span><span>${DIFFICULTY[p.difficulty].name.toUpperCase()}</span><span>${p.mode === 'duel' ? 1 : p.bots} BOTS</span><span>${p.limit} ${mode.limitLabel.toUpperCase()}</span></div>
      </div>
      <div class="dp-go"><span>DEPLOY</span><i class="tri"></i></div>`;
    const lo = settings.loadout;
    $('top-info').innerHTML = `<div class="ti"><small>PRIMARY</small><b>${WEAPONS[lo.primary].name.toUpperCase()}</b></div>
      <div class="ti"><small>SECONDARY</small><b>${WEAPONS[lo.secondary].name.toUpperCase()}</b></div>
      <div class="ti"><small>MAP</small><b>${map.name.toUpperCase()}</b></div>`;
  }

  // ---------------------------------------------------------------- play
  renderPlay() {
    const p = settings.play;
    const ml = $('mode-list'); ml.innerHTML = '';
    for (const m of Object.values(MODES)) {
      if (m.legacy) continue;
      const b = el('button', 'opt mission' + (p.mode === m.id ? ' on' : ''), `<i class="m-ico">${m.icon || ''}</i><b>${m.name.toUpperCase()}</b><small>${m.desc}</small>`);
      b.onclick = () => { p.mode = m.id; if (!m.limits.includes(p.limit)) p.limit = m.defLimit; audio.ui('click'); this.renderPlay(); };
      ml.appendChild(b);
    }
    const dl = $('diff-list'); dl.innerHTML = '';
    for (const [k, d] of Object.entries(DIFFICULTY)) {
      const b = el('button', `diff-${k}` + (p.difficulty === k ? ' on' : ''), d.name.toUpperCase());
      b.onclick = () => { p.difficulty = k; audio.ui('click'); this.renderPlay(); };
      dl.appendChild(b);
    }
    const pm = $('play-maps'); pm.innerHTML = '';
    for (const m of MAP_LIST) {
      const b = el('div', 'map-mini' + (p.map === m.id ? ' on' : ''), `<span>${m.name.toUpperCase()}</span>`);
      if (this.thumbs[m.id]) b.style.backgroundImage = `url(${this.thumbs[m.id]})`;
      b.onclick = () => { p.map = m.id; audio.ui('click'); this.app.setMenuMap(m.id); this.renderPlay(); };
      pm.appendChild(b);
    }
    const mode = MODES[p.mode];
    $('bots-val').textContent = mode.fixedBots ? 1 : p.bots;
    $('bots-minus').disabled = $('bots-plus').disabled = !!mode.fixedBots;
    $('bots-note').textContent = mode.mission ? `Dein Trupp: ${Math.max(1, Math.round(p.bots * 0.35)) + 1} · Feinde: ${p.bots - Math.max(1, Math.round(p.bots * 0.35))} (mit Verstärkung)` : mode.fixedBots ? 'Duel is always 1v1' : mode.teams ? `${Math.floor((p.bots - 1) / 2) + 1} vs ${p.bots - Math.floor((p.bots - 1) / 2)} (you + allies vs enemies)` : `${p.bots + 1} players, everyone for themselves`;
    $('limit-label').textContent = mode.limitLabel.toUpperCase();
    const ll = $('limit-list'); ll.innerHTML = '';
    for (const l of mode.limits) {
      const b = el('button', p.limit === l ? 'on' : '', String(l));
      b.onclick = () => { p.limit = l; audio.ui('click'); this.renderPlay(); };
      ll.appendChild(b);
    }
    const map = MAP_LIST.find((m) => m.id === p.map);
    $('play-summary').innerHTML = mode.mission ? `<b>${mode.name}</b> in <b>${map.name}</b> · Zeit ${Math.round(mode.time / 60)} min · ${p.limit} Leben.<br>Gegner: <b>${DIFFICULTY[p.difficulty].name}</b> — ${diffDesc(p.difficulty)}` : `<b>${mode.name}</b> on <b>${map.name}</b> (${map.type}, ${map.size}). ${map.desc}<br>Bots: <b>${DIFFICULTY[p.difficulty].name}</b> — ${diffDesc(p.difficulty)}`;
    saveSettings();
  }

  // ---------------------------------------------------------------- loadout
  renderLoadout() {
    const lo = settings.loadout;
    const fill = (id, list, key) => {
      const c = $(id); c.innerHTML = '';
      for (const w of list) {
        const d = WEAPONS[w];
        const b = el('button', 'wpick' + (lo[key] === w ? ' on' : ''), `<b>${d.name}</b><small>${d.cls}</small>`);
        b.onclick = () => { lo[key] = w; this.selectedSkinWeapon = w; audio.ui('click'); this.renderLoadout(); };
        c.appendChild(b);
      }
    };
    fill('lo-primary', PRIMARIES, 'primary');
    fill('lo-secondary', SECONDARIES, 'secondary');
    const eq = $('lo-equip'); eq.innerHTML = '';
    for (const e of Object.values(EQUIPMENT)) {
      const b = el('button', 'wpick' + (lo.equipment === e.id ? ' on' : ''), `<b>${e.name}</b><small>${e.count ? '×' + e.count : '—'}</small>`);
      b.title = e.desc;
      b.onclick = () => { lo.equipment = e.id; audio.ui('click'); this.renderLoadout(); };
      eq.appendChild(b);
    }
    const w = this.selectedSkinWeapon;
    $('skin-for').textContent = WEAPONS[w].name.toUpperCase();
    const sl = $('lo-skins'); sl.innerHTML = '';
    lo.skins = lo.skins || {};
    for (const [k, s] of Object.entries(SKINS)) {
      const c1 = s.color ?? WEAPONS[w].color, c2 = s.accent ?? 0x333333;
      const b = el('button', 'skin' + ((lo.skins[w] || 'default') === k ? ' on' : ''), `<i style="background:linear-gradient(120deg,#${c1.toString(16).padStart(6, '0')} 55%,#${c2.toString(16).padStart(6, '0')} 55%)"></i>${s.name}`);
      b.onclick = () => { lo.skins[w] = k; audio.ui('click'); this.renderLoadout(); };
      sl.appendChild(b);
    }
    const cl = $('lo-cross'); cl.innerHTML = '';
    for (const [k, name] of Object.entries(CROSSHAIRS)) {
      const b = el('button', settings.crosshair.style === k ? 'on' : '', name.toUpperCase());
      b.onclick = () => { settings.crosshair.style = k; audio.ui('click'); this.renderLoadout(); };
      cl.appendChild(b);
    }
    $('preview-name').textContent = WEAPONS[w].name.toUpperCase();
    this.setPreview('weapon-preview', w, lo.skins[w] || 'default');
    saveSettings();
  }

  // ---------------------------------------------------------------- weapons / armory
  renderWeapons() {
    const list = $('wp-list'); list.innerHTML = '';
    const byCls = {};
    for (const w of Object.values(WEAPONS)) (byCls[w.cls] = byCls[w.cls] || []).push(w);
    for (const [cls, ws] of Object.entries(byCls)) {
      list.appendChild(el('div', 'wp-cls', cls.toUpperCase() + 'S'));
      for (const w of ws) {
        const b = el('button', 'wp-item' + (this.wpSelected === w.id ? ' on' : ''), w.name);
        b.onclick = () => { this.wpSelected = w.id; audio.ui('click'); this.renderWeapons(); };
        list.appendChild(b);
      }
    }
    const d = WEAPONS[this.wpSelected];
    const pellets = d.pellets || 1;
    const dmg = d.damage[0] * pellets;
    const dps = dmg * d.rpm / 60;
    const ttk = Math.ceil(100 / d.damage[0]);
    const stats = [
      ['DAMAGE', dmg / 140, `${Math.round(d.damage[0])}${pellets > 1 ? '×' + pellets : ''}`],
      ['FIRE RATE', d.rpm / 1200, `${d.rpm} RPM`],
      ['RANGE', d.range[1] / 120, `${d.range[0]}–${d.range[1]} m`],
      ['ACCURACY', 1 - d.hipSpread / (8 * Math.PI / 180), `${(d.adsSpread * 180 / Math.PI).toFixed(2)}° ADS`],
      ['CONTROL', 1 - d.recoil.up / (4.5 * Math.PI / 180), `${(d.recoil.up * 180 / Math.PI).toFixed(2)}°`],
      ['MOBILITY', (d.speedMult - 0.85) / 0.25, `${Math.round(d.speedMult * 100)}%`],
      ['HANDLING', 1 - d.adsTime / 0.4, `${Math.round(d.adsTime * 1000)} ms ADS`],
      ['MAGAZINE', d.mag / 40, `${d.mag} / ${d.reserve}`],
      ['RELOAD', 1 - (d.reloadTime || d.shellTime * d.mag) / 4, d.reloadType === 'shell' ? `${d.shellTime}s / shell` : `${d.reloadTime}s`],
      ['HEADSHOT', (d.headMult - 1) / 1.1, `×${d.headMult}`],
    ];
    $('wp-stats').innerHTML = `<div class="wp-desc"><b>${d.name.toUpperCase()}</b>${d.cls} · ${d.mode.toUpperCase()}${d.mode === 'burst' ? ' (' + d.burstCount + ')' : ''} · ${pellets > 1 ? 'shots to kill ~1–2' : `${ttk} body shots to kill`} · DPS ≈ ${Math.round(dps)}</div>` +
      stats.map(([k, v, t]) => `<div class="stat-row"><span>${k}</span><div class="sbar"><i style="width:${Math.max(4, Math.min(100, v * 100))}%"></i></div><span>${t}</span></div>`).join('');
    this.setPreview('weapon-preview2', d.id, (settings.loadout.skins || {})[d.id] || 'default');
  }

  setPreview(canvasId, weaponId, skin) {
    let pv = this.previews.find((p) => p.id === canvasId);
    if (!pv) {
      const canvas = $(canvasId);
      const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      r.setSize(640, 360, false);
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.15;
      const scene = new THREE.Scene();
      const pm = new THREE.PMREMGenerator(r);
      scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.9;
      pm.dispose();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.6));
      const d0 = new THREE.DirectionalLight(0xffffff, 1.4); d0.position.set(0, 0.5, 3); scene.add(d0);
      const d1 = new THREE.DirectionalLight(0xffffff, 2.2); d1.position.set(2, 3, 2); scene.add(d1);
      const d2 = new THREE.DirectionalLight(0x88aaff, 1.2); d2.position.set(-3, 1, -2); scene.add(d2);
      const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.01, 20);
      cam.position.set(0, 0.15, 1.9); cam.lookAt(0, 0, 0);
      pv = { id: canvasId, r, scene, cam, holder: new THREE.Group() };
      scene.add(pv.holder);
      this.previews.push(pv);
    }
    pv.holder.clear();
    const m = buildWeapon(weaponId, skin, false, undefined, true);
    const box = new THREE.Box3().setFromObject(m.root);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    m.root.position.sub(c);
    const s = 1.35 / Math.max(size.x, size.y, size.z);
    const g = new THREE.Group(); g.add(m.root); g.scale.setScalar(s);
    pv.holder.add(g);
  }

  animatePreviews(dt) {
    for (const pv of this.previews) {
      const canvas = pv.r.domElement;
      if (!canvas.offsetParent) continue;
      pv.t = (pv.t || 0) + dt;
      pv.holder.rotation.y = -Math.PI / 2 + Math.sin(pv.t * 0.6) * 0.55;
      pv.holder.rotation.x = Math.sin(performance.now() / 2000) * 0.08;
      pv.r.render(pv.scene, pv.cam);
    }
  }

  // ---------------------------------------------------------------- maps
  renderMaps() {
    const g = $('map-grid'); g.innerHTML = '';
    for (const m of MAP_LIST) {
      const b = el('button', 'map-card' + (settings.play.map === m.id ? ' on' : ''), `<div class="thumb"></div><div class="info"><b>${m.name.toUpperCase()}</b><span class="tag">${m.type.toUpperCase()}</span><span class="tag">${m.size.toUpperCase()}</span><p>${m.desc}</p></div>`);
      if (this.thumbs[m.id]) b.querySelector('.thumb').style.backgroundImage = `url(${this.thumbs[m.id]})`;
      b.onclick = () => { settings.play.map = m.id; saveSettings(); audio.ui('click'); this.app.setMenuMap(m.id); this.renderMaps(); };
      b.ondblclick = () => { this.show('play'); };
      g.appendChild(b);
    }
  }

  setThumb(id, url) {
    this.thumbs[id] = url;
    if (this.current === 'maps') this.renderMaps();
    if (this.current === 'play') this.renderPlay();
    if (this.current === 'main' && id === settings.play.map) this.renderQuick();
  }

  // ---------------------------------------------------------------- settings
  renderSettings() {
    document.querySelectorAll('#set-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.setTab));
    const body = $('set-body'); body.innerHTML = '';
    const slider = (label, get, set, min, max, step, fmt = (v) => v) => {
      const row = el('div', 'set-row', `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}"><span class="val"></span>`);
      const inp = row.querySelector('input'), val = row.querySelector('.val');
      inp.value = get(); val.textContent = fmt(get());
      inp.oninput = () => { set(parseFloat(inp.value)); val.textContent = fmt(parseFloat(inp.value)); saveSettings(); this.app.applySettings(); };
      body.appendChild(row);
    };
    const toggle = (label, get, set) => {
      const row = el('div', 'set-row', `<span>${label}</span><button class="toggle"></button><span></span>`);
      const b = row.querySelector('.toggle');
      b.classList.toggle('on', !!get());
      b.onclick = () => { set(!get()); b.classList.toggle('on', !!get()); saveSettings(); this.app.applySettings(); audio.ui('click'); };
      body.appendChild(row);
    };
    const choice = (label, opts, get, set) => {
      const row = el('div', 'set-row', `<span>${label}</span><div class="seg"></div><span></span>`);
      const seg = row.querySelector('.seg');
      for (const [k, n] of opts) {
        const b = el('button', get() === k ? 'on' : '', n);
        b.onclick = () => { set(k); saveSettings(); this.app.applySettings(); audio.ui('click'); this.renderSettings(); };
        seg.appendChild(b);
      }
      body.appendChild(row);
    };
    const cs = settings.crosshair;
    switch (this.setTab) {
      case 'game':
        slider('Mouse sensitivity', () => settings.sensitivity, (v) => { settings.sensitivity = v; }, 0.1, 4, 0.05, (v) => v.toFixed(2));
        slider('ADS sensitivity multiplier', () => settings.adsSensitivity, (v) => { settings.adsSensitivity = v; }, 0.3, 1.5, 0.05, (v) => v.toFixed(2));
        slider('Field of view', () => settings.fov, (v) => { settings.fov = v; }, 70, 120, 1, (v) => `${v}°`);
        toggle('Invert mouse Y', () => settings.invertY, (v) => { settings.invertY = v; });
        toggle('Toggle aim (instead of hold)', () => settings.toggleAds, (v) => { settings.toggleAds = v; });
        toggle('Damage numbers', () => settings.damageNumbers, (v) => { settings.damageNumbers = v; });
        toggle('Blut & Verletzungen', () => settings.blood !== false, (v) => { settings.blood = v; });
        break;
      case 'video':
        choice('Graphics quality', [['low', 'LOW'], ['medium', 'MEDIUM'], ['high', 'HIGH'], ['ultra', 'ULTRA']], () => settings.quality, (v) => { settings.quality = v; });
        toggle('Auto quality (lowers textures and effects if it stutters)', () => settings.autoRes, (v) => { settings.autoRes = v; });
        toggle('Show FPS counter', () => settings.showFps, (v) => { settings.showFps = v; });
        body.appendChild(el('div', 'set-note', 'ULTRA: physically based sky lighting, ambient occlusion, bloom, sharp dynamic shadows, film grade and SMAA. HIGH drops ambient occlusion to half resolution, MEDIUM turns post effects off, LOW also disables shadows. Shadow changes apply on the next match.'));
        break;
      case 'touch': {
        const t = settings.touch;
        toggle('Einfache Steuerung (wenige große Knöpfe, automatisch nachladen)', () => t.simple, (v) => { t.simple = v; });
        toggle('Automatisch schießen, wenn ein Gegner im Fadenkreuz ist', () => t.autoFire, (v) => { t.autoFire = v; });
        slider('Look sensitivity', () => t.lookSens, (v) => { t.lookSens = v; }, 0.3, 3, 0.05, (v) => v.toFixed(2));
        slider('Button size', () => t.buttonScale, (v) => { t.buttonScale = v; }, 0.75, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`);
        slider('Button opacity', () => t.opacity, (v) => { t.opacity = v; }, 0.3, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
        toggle('Aim assist', () => t.aimAssist, (v) => { t.aimAssist = v; });
        toggle('Second fire button (left)', () => t.leftFire, (v) => { t.leftFire = v; });
        const hb = el('button', 'btn', 'SHOW CONTROLS HELP AGAIN');
        hb.style.marginTop = '12px'; hb.style.alignSelf = 'flex-start';
        hb.onclick = () => { t.helpSeen = false; t.helpSeen2 = false; saveSettings(); audio.ui('click'); hb.textContent = 'SHOWN ON NEXT MATCH / RESUME'; };
        body.appendChild(hb);
        body.appendChild(el('div', 'set-note', 'Touch controls appear automatically on tablets. Left thumb: move (push fully forward to sprint). Right side: swipe to look.'));
        break;
      }
      case 'audio':
        slider('Master volume', () => settings.masterVolume, (v) => { settings.masterVolume = v; }, 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`);
        slider('Effects volume', () => settings.sfxVolume, (v) => { settings.sfxVolume = v; }, 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`);
        slider('Ambience volume', () => settings.ambientVolume, (v) => { settings.ambientVolume = v; }, 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`);
        break;
      case 'cross': {
        choice('Style', Object.entries(CROSSHAIRS).map(([k, n]) => [k, n.toUpperCase()]), () => cs.style, (v) => { cs.style = v; });
        const row = el('div', 'set-row', '<span>Color</span><input type="color"><span></span>');
        const ci = row.querySelector('input'); ci.value = cs.color; ci.oninput = () => { cs.color = ci.value; saveSettings(); };
        body.appendChild(row);
        slider('Line length', () => cs.size, (v) => { cs.size = v; }, 2, 20, 1);
        slider('Gap', () => cs.gap, (v) => { cs.gap = v; }, 0, 20, 1);
        slider('Thickness', () => cs.thickness, (v) => { cs.thickness = v; }, 1, 6, 1);
        toggle('Outline', () => cs.outline, (v) => { cs.outline = v; });
        toggle('Dynamic spread', () => cs.dynamic, (v) => { cs.dynamic = v; });
        break;
      }
      case 'keys': {
        for (const [action, label] of Object.entries(KEY_LABELS)) {
          const row = el('div', 'set-row', `<span>${label}</span><button class="keybtn">${keyName(settings.keys[action])}</button><span></span>`);
          const b = row.querySelector('.keybtn');
          b.onclick = () => {
            b.textContent = 'PRESS A KEY…'; b.classList.add('wait');
            input.captureKey = (code) => {
              if (code !== 'Escape') {
                // swap if used elsewhere
                for (const [a, c] of Object.entries(settings.keys)) if (c === code && a !== action) settings.keys[a] = settings.keys[action];
                settings.keys[action] = code;
              }
              saveSettings(); this.renderSettings();
            };
          };
          body.appendChild(row);
        }
        body.appendChild(el('div', 'set-note', 'Fire: Left mouse · Aim: Right mouse · Pause: Esc. Mouse side buttons can be bound too.'));
        const rb = el('button', 'btn', 'RESET ALL SETTINGS');
        rb.style.marginTop = '12px'; rb.style.alignSelf = 'flex-start';
        rb.onclick = () => { resetSettings(); this.app.applySettings(); this.renderSettings(); };
        body.appendChild(rb);
        break;
      }
      default: break;
    }
  }
}

function diffDesc(k) {
  return {
    easy: 'slow reactions, loose aim, passive.',
    normal: 'average aim, chase you, sometimes use cover.',
    hard: 'fast reactions, good aim, sprint, slide and flank.',
    expert: 'deadly aim, aggressive, dodge shots, use cover and movement tech.',
  }[k];
}
