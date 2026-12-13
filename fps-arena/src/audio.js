// Procedural WebAudio sound engine. Every sound is synthesised at runtime (no asset files).
import { settings } from './settings.js';

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ambient = null;
    this.listenerPos = { x: 0, y: 0, z: 0 };
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 10; this.comp.ratio.value = 5;
    this.comp.attack.value = 0.002; this.comp.release.value = 0.15;
    this.master = c.createGain();
    this.sfx = c.createGain();
    this.amb = c.createGain();
    this.sfx.connect(this.comp); this.amb.connect(this.comp);
    this.comp.connect(this.master); this.master.connect(c.destination);
    // muffle filter for flashbang/low health
    this.applyVolumes();
    // noise buffers
    const len = c.sampleRate * 2;
    this.white = c.createBuffer(1, len, c.sampleRate);
    const w = this.white.getChannelData(0);
    for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
    this.brown = c.createBuffer(1, len, c.sampleRate);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = settings.masterVolume;
    this.sfx.gain.value = settings.sfxVolume;
    this.amb.gain.value = settings.ambientVolume * 0.6;
  }

  setListener(pos, fwd) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    this.listenerPos = pos;
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setTargetAtTime(pos.x, t, 0.01); l.positionY.setTargetAtTime(pos.y, t, 0.01); l.positionZ.setTargetAtTime(pos.z, t, 0.01);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.01); l.forwardY.setTargetAtTime(fwd.y, t, 0.01); l.forwardZ.setTargetAtTime(fwd.z, t, 0.01);
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
    }
  }

  // Output node: either direct (local sounds) or a 3D panner for world sounds
  out(pos, vol = 1) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.value = vol;
    if (pos) {
      const dx = pos.x - this.listenerPos.x, dy = pos.y - this.listenerPos.y, dz = pos.z - this.listenerPos.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > 90) return null;
      const p = c.createPanner();
      p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
      p.refDistance = 4; p.rolloffFactor = 1.1; p.maxDistance = 120;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      // distant sounds lose highs
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(900, 16000 - d * 260);
      g.connect(lp); lp.connect(p); p.connect(this.sfx);
    } else g.connect(this.sfx);
    return g;
  }

  noise(dest, t, dur, { type = 'lowpass', freq = 1000, q = 0.7, gain = 1, attack = 0.001, decay = null, buffer = null, freqEnd = null } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buffer || this.white;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (decay || dur));
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    return src;
  }

  tone(dest, t, dur, { type = 'sine', freq = 440, freqEnd = null, gain = 0.5, attack = 0.002 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // ---------- Weapon sounds ----------
  shot(snd, pos = null, local = false, suppressed = false) {
    if (!this.ctx) return;
    const vol = local ? 0.55 : 0.9;
    const d = this.out(pos, vol);
    if (!d) return;
    const t = this.ctx.currentTime;
    const p = snd.pitch * (0.96 + Math.random() * 0.08);
    const body = snd.body, tail = snd.tail;
    // crack
    this.noise(d, t, 0.03, { type: 'highpass', freq: 2500 * p, gain: 0.7 * body });
    // body
    this.noise(d, t, 0.09 + 0.08 * body, { type: 'lowpass', freq: 1800 * p, q: 1.2, gain: 1.0 * body, freqEnd: 300 * p });
    // thump
    this.tone(d, t, 0.09 + 0.05 * body, { type: 'triangle', freq: 160 * p, freqEnd: 40, gain: 0.9 * body });
    if (snd.kind === 'shotgun' || snd.kind === 'sniper') {
      this.tone(d, t, 0.22, { type: 'sine', freq: 90 * p, freqEnd: 30, gain: 0.9 });
      this.noise(d, t, 0.2, { type: 'bandpass', freq: 700 * p, q: 0.8, gain: 0.6 * body });
    }
    // reverb-ish tail
    this.noise(d, t + 0.01, tail + 0.1, { type: 'lowpass', freq: 520 * p, q: 0.5, gain: 0.3 * tail + 0.05, attack: 0.02, buffer: this.brown });
    if (local && snd.kind !== 'shotgun') this.noise(d, t + 0.015, 0.03, { type: 'bandpass', freq: 4200, q: 3, gain: 0.12 }); // mechanism
  }

  click(pos = null, freq = 2500, vol = 0.4, t0 = 0) {
    if (!this.ctx) return;
    const d = this.out(pos, vol); if (!d) return;
    const t = this.ctx.currentTime + t0;
    this.noise(d, t, 0.035, { type: 'bandpass', freq, q: 4, gain: 0.9 });
    this.tone(d, t, 0.03, { type: 'square', freq: freq * 0.5, gain: 0.08 });
  }

  mech(kind, pos = null, t0 = 0) {
    if (!this.ctx) return;
    switch (kind) {
      case 'magOut': this.click(pos, 1400, 0.5, t0); this.click(pos, 900, 0.3, t0 + 0.05); break;
      case 'magIn': this.click(pos, 1800, 0.55, t0); this.click(pos, 2600, 0.45, t0 + 0.07); break;
      case 'chamber': this.click(pos, 3000, 0.5, t0); this.click(pos, 2000, 0.5, t0 + 0.09); break;
      case 'boltUp': this.click(pos, 2200, 0.45, t0); break;
      case 'boltBack': this.click(pos, 1600, 0.5, t0); this.click(pos, 1100, 0.35, t0 + 0.06); break;
      case 'pump': {
        const d = this.out(pos, 0.55); if (!d) return; const t = this.ctx.currentTime + t0;
        this.noise(d, t, 0.08, { type: 'bandpass', freq: 900, q: 2, gain: 0.8 });
        this.noise(d, t + 0.16, 0.08, { type: 'bandpass', freq: 1300, q: 2, gain: 0.9 });
        this.click(pos, 2400, 0.4, t0 + 0.2);
        break;
      }
      case 'shell': this.click(pos, 1200, 0.45, t0); this.click(pos, 700, 0.3, t0 + 0.04); break;
      case 'draw': this.click(pos, 1500, 0.25, t0); this.noise(this.out(pos, 0.3) || this.sfx, this.ctx.currentTime + t0, 0.12, { type: 'bandpass', freq: 600, gain: 0.3 }); break;
      case 'empty': this.click(pos, 3200, 0.35, t0); break;
      default: this.click(pos, 2000, 0.4, t0);
    }
  }

  // ---------- Movement ----------
  footstep(pos = null, intensity = 1, local = false) {
    if (!this.ctx) return;
    const d = this.out(pos, (local ? 0.22 : 0.5) * intensity); if (!d) return;
    const t = this.ctx.currentTime;
    this.noise(d, t, 0.08, { type: 'lowpass', freq: 500 + Math.random() * 300, q: 1, gain: 0.9 });
    this.noise(d, t, 0.03, { type: 'highpass', freq: 3000, gain: 0.15 });
  }

  land(pos = null, intensity = 1) {
    if (!this.ctx) return;
    const d = this.out(pos, 0.35 * Math.min(1.5, intensity)); if (!d) return;
    const t = this.ctx.currentTime;
    this.noise(d, t, 0.14, { type: 'lowpass', freq: 380, gain: 1 });
    this.tone(d, t, 0.1, { freq: 90, freqEnd: 40, gain: 0.5 });
  }

  jump(local = true) {
    if (!this.ctx) return;
    const d = this.out(null, 0.12); const t = this.ctx.currentTime;
    this.noise(d, t, 0.08, { type: 'bandpass', freq: 800, gain: 0.6 });
  }

  slide(pos = null, local = true) {
    if (!this.ctx) return null;
    const d = this.out(pos, local ? 0.3 : 0.4); if (!d) return null;
    const t = this.ctx.currentTime;
    const src = this.noise(d, t, 0.75, { type: 'bandpass', freq: 1800, q: 0.9, gain: 0.8, attack: 0.03, freqEnd: 500 });
    this.noise(d, t, 0.6, { type: 'lowpass', freq: 300, gain: 0.6, attack: 0.02, buffer: this.brown });
    return src;
  }

  whoosh() {
    if (!this.ctx) return;
    const d = this.out(null, 0.15); const t = this.ctx.currentTime;
    this.noise(d, t, 0.25, { type: 'bandpass', freq: 500, q: 0.7, gain: 0.7, attack: 0.05, freqEnd: 1600 });
  }

  // ---------- Feedback ----------
  hit(head = false) {
    if (!this.ctx) return;
    const d = this.out(null, 0.45); const t = this.ctx.currentTime;
    if (head) {
      this.tone(d, t, 0.22, { type: 'sine', freq: 2700, gain: 0.5 });
      this.tone(d, t, 0.18, { type: 'sine', freq: 4050, gain: 0.25 });
      this.noise(d, t, 0.03, { type: 'highpass', freq: 5000, gain: 0.4 });
    } else {
      this.noise(d, t, 0.04, { type: 'bandpass', freq: 3200, q: 2, gain: 0.8 });
      this.tone(d, t, 0.05, { type: 'triangle', freq: 1500, gain: 0.25 });
    }
  }

  kill(head = false) {
    if (!this.ctx) return;
    const d = this.out(null, 0.5); const t = this.ctx.currentTime;
    this.tone(d, t, 0.35, { type: 'triangle', freq: 880, gain: 0.35 });
    this.tone(d, t + 0.06, 0.4, { type: 'triangle', freq: 1320, gain: 0.3 });
    if (head) this.tone(d, t + 0.12, 0.45, { type: 'sine', freq: 1760, gain: 0.25 });
    this.tone(d, t, 0.2, { type: 'sine', freq: 120, freqEnd: 50, gain: 0.5 });
  }

  hurt() {
    if (!this.ctx) return;
    const d = this.out(null, 0.5); const t = this.ctx.currentTime;
    this.tone(d, t, 0.15, { type: 'sine', freq: 110, freqEnd: 55, gain: 0.8 });
    this.noise(d, t, 0.1, { type: 'lowpass', freq: 600, gain: 0.5 });
  }

  impact(pos, kind = 'concrete') {
    if (!this.ctx) return;
    const d = this.out(pos, 0.25); if (!d) return;
    const t = this.ctx.currentTime;
    const f = kind === 'metal' ? 3500 : kind === 'wood' ? 900 : 1800;
    this.noise(d, t, 0.05, { type: 'bandpass', freq: f, q: kind === 'metal' ? 8 : 1.5, gain: 0.8 });
    if (kind === 'metal') this.tone(d, t, 0.12, { freq: 2400 + Math.random() * 800, gain: 0.12 });
  }

  whiz(pos) { // bullet passing close to the player
    if (!this.ctx) return;
    const d = this.out(pos, 0.35); if (!d) return;
    const t = this.ctx.currentTime;
    this.noise(d, t, 0.12, { type: 'bandpass', freq: 2600, q: 3, gain: 0.7, attack: 0.03, freqEnd: 1200 });
  }

  explosion(pos) {
    if (!this.ctx) return;
    const d = this.out(pos, 1.3); if (!d) return;
    const t = this.ctx.currentTime;
    this.noise(d, t, 1.4, { type: 'lowpass', freq: 1400, gain: 1, freqEnd: 120, buffer: this.white });
    this.noise(d, t, 1.8, { type: 'lowpass', freq: 300, gain: 1, buffer: this.brown });
    this.tone(d, t, 0.6, { type: 'sine', freq: 70, freqEnd: 25, gain: 1 });
  }

  flashRing(strength) {
    if (!this.ctx) return;
    const d = this.out(null, 0.25 * strength); const t = this.ctx.currentTime;
    this.tone(d, t, 2.5 * strength + 0.3, { type: 'sine', freq: 3600, gain: 0.5, attack: 0.05 });
  }

  bounce(pos) { this.click(pos, 1100, 0.25); }

  // brass casing hitting the floor
  tink(pos) {
    if (!this.ctx) return;
    const d = this.out(pos, 0.09); if (!d) return;
    const t = this.ctx.currentTime, f = 5200 + Math.random() * 2200;
    this.tone(d, t, 0.09, { freq: f, gain: 0.25 });
    this.tone(d, t + 0.05 + Math.random() * 0.04, 0.06, { freq: f * 1.07, gain: 0.12 });
  }

  // physics prop collision; vol 0..1 from impact speed
  propHit(pos, kind, vol) {
    if (!this.ctx) return;
    const d = this.out(pos, 0.08 + vol * 0.35); if (!d) return;
    const t = this.ctx.currentTime;
    if (kind === 'metal') { // hollow barrel / can ring
      this.noise(d, t, 0.06, { type: 'bandpass', freq: 1500, q: 2, gain: 0.7 });
      this.tone(d, t, 0.35, { freq: 320 + Math.random() * 120, gain: 0.25 });
      this.tone(d, t, 0.25, { freq: 1180 + Math.random() * 300, gain: 0.08 });
    } else if (kind === 'wood') {
      this.noise(d, t, 0.09, { type: 'lowpass', freq: 700, gain: 0.9, buffer: this.brown });
      this.noise(d, t, 0.04, { type: 'bandpass', freq: 1300, q: 2, gain: 0.4 });
    } else if (kind === 'cardboard') {
      this.noise(d, t, 0.07, { type: 'lowpass', freq: 500, gain: 0.7 });
    } else if (kind === 'plastic') {
      this.noise(d, t, 0.05, { type: 'bandpass', freq: 900, q: 1.5, gain: 0.6 });
    } else if (kind === 'body') {
      this.noise(d, t, 0.12, { type: 'lowpass', freq: 260, gain: 1, buffer: this.brown });
    } else this.noise(d, t, 0.06, { type: 'lowpass', freq: 900, gain: 0.6 });
  }

  stim() {
    if (!this.ctx) return;
    const d = this.out(null, 0.4); const t = this.ctx.currentTime;
    this.noise(d, t, 0.25, { type: 'highpass', freq: 3000, gain: 0.5 });
    this.tone(d, t + 0.05, 0.4, { type: 'sine', freq: 600, freqEnd: 1400, gain: 0.25 });
  }

  melee(hitSomething) {
    if (!this.ctx) return;
    const d = this.out(null, 0.4); const t = this.ctx.currentTime;
    this.noise(d, t, 0.15, { type: 'bandpass', freq: 700, q: 0.8, gain: 0.8, attack: 0.02, freqEnd: 1800 });
    if (hitSomething) this.tone(d, t + 0.08, 0.12, { type: 'triangle', freq: 160, freqEnd: 60, gain: 0.8 });
  }

  ui(kind = 'click') {
    if (!this.ctx) return;
    const d = this.out(null, 0.25); const t = this.ctx.currentTime;
    if (kind === 'hover') this.tone(d, t, 0.04, { type: 'sine', freq: 1900, gain: 0.08 });
    else if (kind === 'back') this.tone(d, t, 0.08, { type: 'triangle', freq: 600, freqEnd: 400, gain: 0.25 });
    else if (kind === 'start') { this.tone(d, t, 0.15, { type: 'triangle', freq: 660, gain: 0.3 }); this.tone(d, t + 0.1, 0.3, { type: 'triangle', freq: 990, gain: 0.3 }); }
    else this.tone(d, t, 0.06, { type: 'triangle', freq: 1100, freqEnd: 1400, gain: 0.25 });
  }

  announce(kind) {
    if (!this.ctx) return;
    const d = this.out(null, 0.35); const t = this.ctx.currentTime;
    if (kind === 'countdown') this.tone(d, t, 0.12, { type: 'square', freq: 880, gain: 0.12 });
    else if (kind === 'go') { this.tone(d, t, 0.35, { type: 'square', freq: 1320, gain: 0.14 }); }
    else if (kind === 'win') { [523, 659, 784, 1046].forEach((f, i) => this.tone(d, t + i * 0.12, 0.45, { type: 'triangle', freq: f, gain: 0.3 })); }
    else if (kind === 'lose') { [392, 330, 262].forEach((f, i) => this.tone(d, t + i * 0.16, 0.5, { type: 'triangle', freq: f, gain: 0.3 })); }
    else if (kind === 'streak') { this.tone(d, t, 0.2, { type: 'triangle', freq: 990, gain: 0.25 }); this.tone(d, t + 0.08, 0.3, { type: 'triangle', freq: 1480, gain: 0.25 }); }
    else if (kind === 'capture') { this.tone(d, t, 0.25, { type: 'sine', freq: 740, gain: 0.25 }); this.tone(d, t + 0.1, 0.25, { type: 'sine', freq: 988, gain: 0.25 }); }
  }

  // ---------- Ambient beds per map ----------
  startAmbient(kind) {
    if (!this.ctx) return;
    this.stopAmbient();
    const c = this.ctx;
    const nodes = [];
    const g = c.createGain(); g.gain.value = 0; g.connect(this.amb);
    g.gain.setTargetAtTime(1, c.currentTime, 1.5);
    const loopNoise = (buffer, type, freq, gain, lfoRate = 0, lfoDepth = 0) => {
      const s = c.createBufferSource(); s.buffer = buffer; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.6;
      const gg = c.createGain(); gg.gain.value = gain;
      s.connect(f); f.connect(gg); gg.connect(g); s.start();
      nodes.push(s);
      if (lfoRate) {
        const l = c.createOscillator(); l.frequency.value = lfoRate;
        const lg = c.createGain(); lg.gain.value = lfoDepth; l.connect(lg); lg.connect(f.frequency); l.start(); nodes.push(l);
      }
    };
    const hum = (freq, gain) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      const gg = c.createGain(); gg.gain.value = gain; o.connect(gg); gg.connect(g); o.start(); nodes.push(o);
    };
    switch (kind) {
      case 'wind': loopNoise(this.brown, 'lowpass', 500, 0.35, 0.08, 300); loopNoise(this.white, 'bandpass', 1200, 0.02, 0.13, 500); break;
      case 'city': loopNoise(this.brown, 'lowpass', 260, 0.4); loopNoise(this.white, 'bandpass', 800, 0.015, 0.05, 300); hum(55, 0.02); break;
      case 'indoor': loopNoise(this.brown, 'lowpass', 180, 0.4); hum(60, 0.03); hum(120, 0.012); break;
      case 'tech': loopNoise(this.brown, 'lowpass', 220, 0.3); hum(48, 0.035); hum(96, 0.015); hum(1440, 0.002); break;
      case 'high': loopNoise(this.brown, 'lowpass', 700, 0.45, 0.06, 450); loopNoise(this.white, 'highpass', 4000, 0.006); break;
      default: loopNoise(this.brown, 'lowpass', 400, 0.3);
    }
    this.ambient = { g, nodes };
  }

  stopAmbient() {
    if (!this.ambient || !this.ctx) return;
    const { g, nodes } = this.ambient;
    g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    setTimeout(() => { nodes.forEach((n) => { try { n.stop(); } catch (e) { /* */ } }); g.disconnect(); }, 1500);
    this.ambient = null;
  }
}

export const audio = new AudioEngine();
