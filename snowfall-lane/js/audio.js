'use strict';
// ---------------------------------------------------------------------------
// Fully synthesised sound: ambience beds (wind, fire, room tone), positional
// loops and one-shot effects. Nothing is loaded from files.
// ---------------------------------------------------------------------------
const Sound = {
  ctx: null, ready: false, muted: false,
  init() {
    if (this.ctx) { if (this._wake) this._wake(); else if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iOS: treat the game as media playback, so it sounds right away and not only after a later tap
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    // iOS (also inside apps): web audio stays silent until a real media element plays, so a
    // looped silent track is started inside this first tap and switches the audio on for good
    try {
      const n = 4000, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
      str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
      const el = this.keepAlive = document.createElement('audio');
      el.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })); el.loop = true; el.setAttribute('playsinline', '');
      const p = el.play(); if (p) p.catch(() => {});
    } catch (e) {}
    const ctx = this.ctx = new AC();
    if (ctx.state !== 'running') ctx.resume();
    // iOS: play a silent buffer inside the gesture to unlock output
    const sb = ctx.createBuffer(1, 1, 22050); const ss = ctx.createBufferSource(); ss.buffer = sb; ss.connect(ctx.destination); ss.start(0);
    // keep waking the output on every touch until it really runs (Safari can start it suspended or interrupted)
    // the first few touches also start a tiny, inaudible sound through the whole mixer: on iOS that is
    // what really opens the output (a sound effect from a button press did it, the start tap alone did not)
    this._kicks = 0;
    const wake = () => {
      if (ctx.state !== 'running') ctx.resume();
      if (this.keepAlive && this.keepAlive.paused) this.keepAlive.play().catch(() => {});
      if (this._kicks < 8 && this.sfx) {
        this._kicks++;
        const b = ctx.createBuffer(1, 2205, 22050), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() - 0.5) * 1e-4;
        const s = ctx.createBufferSource(); s.buffer = b; s.connect(this.sfx); s.start();
      }
    };
    this._wake = wake;
    for (const ev of ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown']) addEventListener(ev, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 0.0; this.music.connect(this.master);
    this.musicIn = ctx.createGain(); this.musicIn.connect(this.music);
    // a small room reverb for interiors / distant bells
    this.verb = ctx.createConvolver(); this.verb.buffer = this._impulse(2.2, 2.6);
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.35; this.verbIn.connect(this.verb); this.verb.connect(this.master);
    const ms = ctx.createGain(); ms.gain.value = 0.8; this.music.connect(ms); ms.connect(this.verbIn);

    // noise sources
    this.noise = this._noiseBuf(4);
    this.brown = this._noiseBuf(4, true);

    // wind bed: two band-passed noises with slow sweeps; muffled indoors
    this.windOut = ctx.createGain(); this.windOut.gain.value = 0;
    this.windMuffle = ctx.createBiquadFilter(); this.windMuffle.type = 'lowpass'; this.windMuffle.frequency.value = 9000;
    this.windOut.connect(this.windMuffle); this.windMuffle.connect(this.master);
    this.windBands = [];
    for (const [f, q, g] of [[380, 0.9, 0.55], [900, 2.2, 0.22], [160, 0.6, 0.5]]) {
      const src = ctx.createBufferSource(); src.buffer = f < 200 ? this.brown : this.noise; src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gn = ctx.createGain(); gn.gain.value = g;
      src.connect(bp); bp.connect(gn); gn.connect(this.windOut); src.start();
      this.windBands.push({ bp, gn, f, g });
    }
    // fire bed: low rumble + scheduled crackles
    this.fireGain = ctx.createGain(); this.fireGain.gain.value = 0; this.fireGain.connect(this.master);
    const fsrc = ctx.createBufferSource(); fsrc.buffer = this.brown; fsrc.loop = true;
    const flp = ctx.createBiquadFilter(); flp.type = 'lowpass'; flp.frequency.value = 520;
    const fg = ctx.createGain(); fg.gain.value = 0.55;
    fsrc.connect(flp); flp.connect(fg); fg.connect(this.fireGain); fsrc.start();
    this.fireLevel = 0; this._nextCrackle = 0;
    // indoor room tone (very soft)
    this.room = ctx.createGain(); this.room.gain.value = 0; this.room.connect(this.master);
    const rs = ctx.createBufferSource(); rs.buffer = this.brown; rs.loop = true;
    const rlp = ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 220;
    rs.connect(rlp); rlp.connect(this.room); rs.start();

    this.loops = {}; // purr, choir
    this.ready = true;
    this._musicT = ctx.currentTime + 2; this._bar = 0;
    this.setMuted(this.muted);
    wake();
  },
  _noiseBuf(sec, brown) {
    const ctx = this.ctx, n = ctx.sampleRate * sec, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  },
  _impulse(sec, decay) {
    const ctx = this.ctx, n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  },
  setMuted(m) {
    this.muted = m;
    this._applyGain();
  },
  // silence everything (music, wind, fire, effects) while the player's own video plays
  setDucked(d) {
    this.ducked = d;
    this._applyGain();
  },
  _applyGain() {
    if (this.master) this.master.gain.setTargetAtTime(this.muted || this.ducked ? 0 : 0.9, this.ctx.currentTime, this.ducked ? 0.3 : 0.08);
  },
  // called each frame with the scene's ambience state
  update(dt, st) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    // wind: gusty, louder outdoors
    const gust = 0.55 + 0.45 * noise1(t * 0.13, 3) + 0.25 * noise1(t * 0.6, 8);
    const windTarget = (st.indoor ? 0.05 : 0.16) * gust * (st.windMul || 1);
    this.windOut.gain.setTargetAtTime(windTarget, t, 0.3);
    this.windMuffle.frequency.setTargetAtTime(st.indoor ? 420 : 6000, t, 0.25);
    for (let i = 0; i < this.windBands.length; i++) {
      const b = this.windBands[i];
      b.bp.frequency.setTargetAtTime(b.f * (0.7 + 0.6 * noise1(t * 0.21 + i * 9, 5)), t, 0.4);
    }
    // fire
    this.fireLevel = st.fire || 0;
    this.fireGain.gain.setTargetAtTime(this.fireLevel * 0.32, t, 0.2);
    if (this.fireLevel > 0.02 && t > this._nextCrackle) {
      this._crackle(this.fireLevel);
      this._nextCrackle = t + 0.03 + Math.random() * Math.random() * 0.45 / (0.4 + this.fireLevel);
    }
    this.room.gain.setTargetAtTime(st.indoor ? 0.05 : 0, t, 0.4);
    // music: soft, a touch louder inside
    if (st.song) this.setSong(st.song);
    this.music.gain.setTargetAtTime((st.musicVol || 0) * (this._duckT > t ? 0.12 : 1), t, this._duckT > t ? 0.3 : 1.2);
    if (t > this._musicT - 0.2) this._musicBar();
    for (const k in this.loops) { const L = this.loops[k]; L.g.gain.setTargetAtTime(L.target, t, 0.25); }
  },
  _env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  },
  _noiseHit(t, { f = 1000, q = 1, type = 'bandpass', dur = 0.08, vol = 0.3, rate = 1, att = 0.002, dest, pan = 0 }) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate;
    const f1 = ctx.createBiquadFilter(); f1.type = type; f1.frequency.value = f; f1.Q.value = q;
    const g = ctx.createGain();
    this._env(g, t, att, vol, dur);
    s.connect(f1); f1.connect(g);
    let out = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); out = p; }
    out.connect(dest || this.sfx);
    s.start(t, Math.random() * 3, att + dur + 0.05);
    return g;
  },
  _tone(t, { f = 440, type = 'sine', dur = 0.5, vol = 0.2, att = 0.005, dest, glide, detune = 0, verb = 0 }) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = ctx.createGain(); this._env(g, t, att, vol, dur);
    o.connect(g); g.connect(dest || this.sfx);
    if (verb) { const vg = ctx.createGain(); vg.gain.value = verb; g.connect(vg); vg.connect(this.verbIn); }
    o.start(t); o.stop(t + att + dur + 0.05);
    return o;
  },
  _crackle(level) {
    const t = this.ctx.currentTime + 0.01;
    const big = Math.random() < 0.12;
    this._noiseHit(t, { f: big ? 1800 : 2500 + Math.random() * 3000, q: big ? 1.5 : 4, dur: big ? 0.05 : 0.012 + Math.random() * 0.02, vol: (big ? 0.35 : 0.12 + Math.random() * 0.16) * level, type: 'bandpass', pan: (Math.random() - 0.5) * 0.4 });
  },
  // ---- one-shots ------------------------------------------------------------
  step(surface, pan = 0, heavy = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (surface === 'snow') {
      // crunch = a cluster of tiny bright grains over a soft thud
      this._noiseHit(t, { f: 260, q: 0.8, type: 'lowpass', dur: 0.09, vol: 0.18 * heavy, pan });
      const n = 5 + (Math.random() * 5) | 0;
      for (let i = 0; i < n; i++) this._noiseHit(t + Math.random() * 0.07, { f: 1800 + Math.random() * 3500, q: 3, dur: 0.012, vol: (0.05 + Math.random() * 0.07) * heavy, pan });
    } else if (surface === 'wood') {
      this._noiseHit(t, { f: 180 + Math.random() * 60, q: 1.2, type: 'lowpass', dur: 0.08, vol: 0.22 * heavy, pan });
      this._tone(t, { f: 95 + Math.random() * 20, type: 'sine', dur: 0.07, vol: 0.07 * heavy });
      if (Math.random() < 0.08) this.creak(0.35);
    } else if (surface === 'stone') {
      this._noiseHit(t, { f: 900, q: 1, type: 'bandpass', dur: 0.04, vol: 0.12 * heavy, pan });
      this._noiseHit(t, { f: 200, q: 1, type: 'lowpass', dur: 0.06, vol: 0.12 * heavy, pan });
    } else if (surface === 'rug') {
      this._noiseHit(t, { f: 300, q: 0.7, type: 'lowpass', dur: 0.08, vol: 0.12 * heavy, pan });
    }
  },
  creak(vol = 0.6) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const base = 70 + Math.random() * 50;
    o.frequency.setValueAtTime(base, t);
    o.frequency.linearRampToValueAtTime(base * 1.6, t + 0.25);
    o.frequency.linearRampToValueAtTime(base * 1.2, t + 0.55);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6;
    const am = ctx.createGain(); am.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 26 + Math.random() * 12; const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(am.gain);
    const g = ctx.createGain(); this._env(g, t, 0.06, 0.11 * vol, 0.55);
    o.connect(bp); bp.connect(am); am.connect(g); g.connect(this.sfx);
    o.start(t); lfo.start(t); o.stop(t + 0.7); lfo.stop(t + 0.7);
  },
  door(open = true) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._noiseHit(t, { f: 2600, q: 5, dur: 0.03, vol: 0.18 }); // latch click
    this._tone(t, { f: 1400, type: 'square', dur: 0.02, vol: 0.03 });
    this.creak(1);
    if (!open) this._noiseHit(t + 0.5, { f: 140, q: 1, type: 'lowpass', dur: 0.18, vol: 0.4 });
    // gust of wind as the door opens
    this._noiseHit(t + 0.05, { f: 700, q: 0.6, dur: 0.6, vol: 0.12, att: 0.15 });
  },
  shopBell() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let k = 0; k < 4; k++) {
      const tt = t + k * 0.09 + Math.random() * 0.03;
      for (const [m, v] of [[1, 0.08], [2.76, 0.04], [5.4, 0.02]]) this._tone(tt, { f: 1320 * m * (1 + k * 0.005), dur: 0.9 - k * 0.15, vol: v * (1 - k * 0.2), verb: 0.4 });
    }
  },
  knock(times = 3) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < times; i++) {
      const tt = t + i * 0.22;
      this._noiseHit(tt, { f: 160, q: 1.4, type: 'lowpass', dur: 0.09, vol: 0.55 });
      this._tone(tt, { f: 110, dur: 0.08, vol: 0.18, verb: 0.3 });
    }
  },
  churchBell(vol = 0.5) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (const [m, v] of [[0.5, 0.25], [1, 0.3], [1.19, 0.16], [1.5, 0.12], [2, 0.1], [2.53, 0.06], [3.01, 0.04]]) this._tone(t, { f: 196 * m, dur: 5.5 / (0.6 + m * 0.4), vol: v * vol * 0.4, att: 0.01, verb: 0.9, dest: this.windMuffle });
  },
  chime(f = 1046, vol = 0.12) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone(t, { f, dur: 1.6, vol, verb: 0.4 });
    this._tone(t, { f: f * 2.01, dur: 0.6, vol: vol * 0.3 });
  },
  poof(vol = 0.5) { // snow falling off a branch
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._noiseHit(t, { f: 500, q: 0.5, type: 'lowpass', dur: 0.35, vol: 0.3 * vol, att: 0.02 });
    for (let i = 0; i < 6; i++) this._noiseHit(t + 0.05 + Math.random() * 0.4, { f: 2000 + Math.random() * 2000, q: 2, dur: 0.02, vol: 0.05 * vol });
  },
  flutter() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 9; i++) this._noiseHit(t + i * 0.045 + Math.random() * 0.01, { f: 1200 + Math.random() * 600, q: 1.5, dur: 0.03, vol: 0.13 * (1 - i / 10) });
    this._tone(t + 0.05, { f: 4200, glide: 5200, dur: 0.08, vol: 0.025 });
  },
  chirp() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const f = 3800 + Math.random() * 900;
    this._tone(t, { f, glide: f * 1.25, dur: 0.06, vol: 0.02 });
    this._tone(t + 0.09, { f: f * 1.1, glide: f * 0.9, dur: 0.05, vol: 0.016 });
  },
  page() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._noiseHit(t, { f: 3000, q: 0.7, type: 'highpass', dur: 0.18, vol: 0.12, att: 0.04 });
    this._noiseHit(t + 0.12, { f: 1500, q: 1, dur: 0.05, vol: 0.06 });
  },
  pour() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 8;
    bp.frequency.setValueAtTime(700, t); bp.frequency.linearRampToValueAtTime(1500, t + 1.4);
    const g = ctx.createGain(); this._env(g, t, 0.08, 0.16, 1.4);
    s.connect(bp); bp.connect(g); g.connect(this.sfx); s.start(t, 0, 1.6);
    this._tone(t + 1.55, { f: 2400, dur: 0.25, vol: 0.05 }); // cup clink
    this._tone(t + 1.55, { f: 3700, dur: 0.15, vol: 0.03 });
  },
  clink() { if (!this.ready) return; const t = this.ctx.currentTime; this._tone(t, { f: 2200, dur: 0.3, vol: 0.06 }); this._tone(t, { f: 3300, dur: 0.2, vol: 0.03 }); },
  click() { if (!this.ready) return; const t = this.ctx.currentTime; this._noiseHit(t, { f: 3500, q: 4, dur: 0.015, vol: 0.2 }); this._noiseHit(t + 0.06, { f: 2400, q: 4, dur: 0.015, vol: 0.12 }); },
  tick(hi) { if (!this.ready) return; const t = this.ctx.currentTime; this._noiseHit(t, { f: hi ? 4200 : 3300, q: 8, dur: 0.012, vol: 0.06, dest: this.sfx }); },
  stoke() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._noiseHit(t, { f: 300, q: 0.8, type: 'lowpass', dur: 0.25, vol: 0.35 }); // log thunk
    this._noiseHit(t + 0.05, { f: 900, q: 0.4, dur: 0.6, vol: 0.18, att: 0.1 }); // whoosh
    for (let i = 0; i < 10; i++) setTimeout(() => this._crackle(1), 80 + Math.random() * 700);
  },
  oven(open) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._noiseHit(t, { f: 1800, q: 6, dur: 0.05, vol: 0.2 }); // iron latch
    this._tone(t, { f: 320, type: 'triangle', dur: 0.12, vol: 0.08, glide: open ? 260 : 380 });
    this._noiseHit(t + 0.04, { f: 150, q: 1, type: 'lowpass', dur: 0.2, vol: 0.3 });
    if (open) this._noiseHit(t + 0.08, { f: 500, q: 0.5, dur: 0.9, vol: 0.14, att: 0.2 });
  },
  kettle() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    this._noiseHit(t, { f: 2600, q: 0.6, dur: 1.2, vol: 0.06, att: 0.4 });
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(1700, t + 0.5); o.frequency.linearRampToValueAtTime(2250, t + 1.6); o.frequency.linearRampToValueAtTime(2150, t + 2.6);
    const v = ctx.createOscillator(); v.frequency.value = 6; const vg = ctx.createGain(); vg.gain.value = 18; v.connect(vg); vg.connect(o.frequency);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + 0.5); g.gain.linearRampToValueAtTime(0.05, t + 1.3); g.gain.linearRampToValueAtTime(0.0001, t + 2.8);
    o.connect(g); g.connect(this.sfx); o.start(t + 0.5); v.start(t + 0.5); o.stop(t + 2.9); v.stop(t + 2.9);
  },
  windup() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 8; i++) this._noiseHit(t + i * 0.07, { f: 3200, q: 6, dur: 0.01, vol: 0.12 });
    for (let i = 0; i < 26; i++) this._noiseHit(t + 0.7 + i * 0.11, { f: 2600, q: 5, dur: 0.008, vol: 0.05 });
  },
  rock() { if (!this.ready) return; const t = this.ctx.currentTime; this.creak(0.8); this._noiseHit(t + 0.3, { f: 200, q: 1, type: 'lowpass', dur: 0.08, vol: 0.15 }); },
  thump() { if (!this.ready) return; const t = this.ctx.currentTime; for (let i = 0; i < 3; i++) this._noiseHit(t + i * 0.28, { f: 120, q: 1, type: 'lowpass', dur: 0.08, vol: 0.25 }); },
  flourPuff() { if (!this.ready) return; this._noiseHit(this.ctx.currentTime, { f: 900, q: 0.5, dur: 0.3, vol: 0.12, att: 0.04 }); },
  pop() { if (!this.ready) return; const t = this.ctx.currentTime; this._tone(t, { f: 600, glide: 300, dur: 0.08, vol: 0.12 }); this._noiseHit(t, { f: 1200, q: 2, dur: 0.03, vol: 0.1 }); },
  snuff(on) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (on) { this._noiseHit(t, { f: 3000, q: 1, dur: 0.08, vol: 0.12 }); this._noiseHit(t + 0.05, { f: 800, q: 0.6, dur: 0.4, vol: 0.08, att: 0.05 }); }
    else this._noiseHit(t, { f: 1200, q: 0.5, dur: 0.25, vol: 0.12, att: 0.03 });
  },
  latch() { if (!this.ready) return; const t = this.ctx.currentTime; this._noiseHit(t, { f: 2200, q: 5, dur: 0.03, vol: 0.18 }); this._noiseHit(t + 0.12, { f: 1600, q: 5, dur: 0.03, vol: 0.12 }); },
  // music box: an original little tune, plucked and bell-like
  meow(vol = 0.5) { // a small cat somewhere
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (const [m, v] of [[1, 1], [2, 0.35], [3, 0.15]]) this._tone(t, { f: 520 * m, glide: 760 * m, dur: 0.18, vol: 0.05 * vol * v, att: 0.04, type: 'triangle' });
    for (const [m, v] of [[1, 1], [2, 0.35]]) this._tone(t + 0.2, { f: 760 * m, glide: 430 * m, dur: 0.32, vol: 0.05 * vol * v, type: 'triangle' });
  },
  purr() {
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (let i = 0; i < 26; i++) this._noiseHit(t + i * 0.07, { f: 140, q: 1, type: 'lowpass', dur: 0.05, vol: 0.12 * Math.sin(Math.PI * i / 26) });
  },
  pickup() { // little "got it" two-note pluck
    if (!this.ready) return; const t = this.ctx.currentTime;
    this._tone(t, { f: 784, dur: 0.25, vol: 0.07, type: 'triangle', verb: 0.3 }); this._tone(t + 0.09, { f: 1175, dur: 0.4, vol: 0.06, type: 'triangle', verb: 0.3 });
  },
  jingle() { // a side story finished: sleigh bells + a warm arpeggio
    if (!this.ready) return; const t = this.ctx.currentTime;
    [523, 659, 784, 1046, 1318].forEach((f, i) => this._tone(t + i * 0.11, { f, dur: 1.2, vol: 0.06, type: 'triangle', verb: 0.5 }));
    for (let i = 0; i < 14; i++) this._noiseHit(t + i * 0.07 + Math.random() * 0.02, { f: 7000, q: 6, dur: 0.05, vol: 0.05 });
  },
  sparkle() {
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) this._tone(t + i * 0.06, { f: 1800 + Math.random() * 1600, dur: 0.3, vol: 0.02, verb: 0.6 });
  },
  crunch() { // rolling a snowball
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (let i = 0; i < 8; i++) this._noiseHit(t + i * 0.06 + Math.random() * 0.03, { f: 900 + Math.random() * 600, q: 1.2, dur: 0.05, vol: 0.08 });
  },
  giggle() {
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) this._tone(t + i * 0.11, { f: 880 - i * 40, glide: 1000 - i * 40, dur: 0.08, vol: 0.03, type: 'triangle' });
  },
  whistle() { // toy train toot
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (const [d, f] of [[0, 1180], [0.32, 1180]]) { this._tone(t + d, { f, dur: 0.26, vol: 0.035, type: 'triangle', att: 0.03 }); this._tone(t + d, { f: f * 1.26, dur: 0.26, vol: 0.025, type: 'triangle', att: 0.03 }); this._noiseHit(t + d, { f: 2400, q: 2, dur: 0.25, vol: 0.03 }); }
  },
  boing() {
    if (!this.ready) return; const t = this.ctx.currentTime;
    const o = this._tone(t, { f: 180, glide: 520, dur: 0.35, vol: 0.06, type: 'triangle' }); void o;
    this._tone(t + 0.05, { f: 300, glide: 900, dur: 0.25, vol: 0.02 });
  },
  whirr(sec = 1.5) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (let i = 0; i < sec * 14; i++) this._noiseHit(t + i / 14, { f: 900 + i * 10, q: 3, dur: 0.04, vol: 0.05 * (1 - i / (sec * 14)) });
  },
  wuff() {
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (const d of [0, 0.22]) { this._tone(t + d, { f: 220, glide: 140, dur: 0.12, vol: 0.06, type: 'sawtooth' }); this._noiseHit(t + d, { f: 500, q: 1, dur: 0.1, vol: 0.06 }); }
  },
  munch() {
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) this._noiseHit(t + i * 0.16 + Math.random() * 0.04, { f: 1500 + Math.random() * 800, q: 1.5, dur: 0.05, vol: 0.07 });
  },
  pianoNote(n) { if (!this.ready) return; this._inst('piano', this.ctx.currentTime, 440 * Math.pow(2, (n - 69) / 12), 0.5, this.sfx, 0); },
  cuckoo() { if (!this.ready) return; const t = this.ctx.currentTime; for (let i = 0; i < 3; i++) { this._tone(t + i * 0.55, { f: 784, dur: 0.18, vol: 0.12, verb: 0.3 }); this._tone(t + i * 0.55 + 0.2, { f: 622, dur: 0.3, vol: 0.12, verb: 0.3 }); } },
  wish() { // a pebble's wish: a soft harp glissando up
    if (!this.ready) return; const t = this.ctx.currentTime;
    [67, 71, 74, 79, 83, 86, 91].forEach((n, i) => this._tone(t + i * 0.08, { f: 440 * Math.pow(2, (n - 69) / 12), dur: 1.4, vol: 0.04, type: 'triangle', verb: 0.6 }));
  },
  musicBox() {
    if (!this.ready) return 0;
    this.duck(9.5);
    const t = this.ctx.currentTime + 0.05;
    const tune = [[0, 76], [1, 79], [2, 84], [3, 83], [4, 79], [5, 76], [6, 77], [8, 74], [9, 77], [10, 81], [11, 79], [12, 76], [13, 72], [14, 74], [16, 76], [17, 79], [18, 84], [19, 86], [20, 84], [21, 81], [22, 79], [24, 77], [25, 76], [26, 74], [27, 72], [28, 72]];
    const beat = 0.3;
    for (const [b, n] of tune) {
      const f = 440 * Math.pow(2, (n - 69) / 12);
      const tt = t + b * beat * (1 + b * 0.004); // winding down slightly
      this._tone(tt, { f, dur: 1.1, vol: 0.07, verb: 0.3 });
      this._tone(tt, { f: f * 3.01, dur: 0.25, vol: 0.02 });
    }
    return 28 * beat + 1;
  },
  setLoop(name, target) {
    if (!this.ready) return;
    let L = this.loops[name];
    if (!L) {
      const ctx = this.ctx, g = ctx.createGain(); g.gain.value = 0; g.connect(this.sfx);
      if (name === 'purr') {
        const s = ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
        const am = ctx.createGain(); am.gain.value = 0.4;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 24; const lg = ctx.createGain(); lg.gain.value = 0.4; lfo.connect(lg); lg.connect(am.gain);
        const slow = ctx.createOscillator(); slow.frequency.value = 0.45; const sg = ctx.createGain(); sg.gain.value = 0.25; slow.connect(sg); sg.connect(am.gain);
        s.connect(lp); lp.connect(am); am.connect(g); s.start(); lfo.start(); slow.start();
      } else if (name === 'choir') { // soft wordless choir heard through the church door
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(g);
        const notes = [55, 62, 67, 71, 74];
        notes.forEach((n, i) => {
          for (const d of [-7, 6]) {
            const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12); o.detune.value = d;
            const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 700; f1.Q.value = 3;
            const og = ctx.createGain(); og.gain.value = 0.05;
            const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + i * 0.03; const lg = ctx.createGain(); lg.gain.value = 0.04; lfo.connect(lg); lg.connect(og.gain);
            o.connect(f1); f1.connect(og); og.connect(lp); o.start(); lfo.start();
          }
        });
        const vg = ctx.createGain(); vg.gain.value = 0.6; g.connect(vg); vg.connect(this.verbIn);
      }
      L = this.loops[name] = { g, target: 0 };
    }
    L.target = target;
  },
  // ---- music: one old carol per place, scheduled a bar ahead
  setSong(name) { if (!SONGS[name]) name = 'out'; if (this._songName !== name) { this._songName = name; this._nextSong = name; } },
  duck(sec) { if (this.ready) this._duckT = this.ctx.currentTime + sec; },
  _voice(t, f, { type = 'sine', vol = 0.05, att = 0.005, dur = 0.5, sus = false, dest, det = 0, lp = 0, vib = 0 }) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att);
    if (sus) { g.gain.setValueAtTime(vol, t + att + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dur + 0.18); }
    else g.gain.exponentialRampToValueAtTime(0.0001, t + att + dur);
    let n = o; if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
    n.connect(g); g.connect(dest);
    const end = t + att + dur + 0.25;
    if (vib) { const l = ctx.createOscillator(); l.frequency.value = 5.2; const lg = ctx.createGain(); lg.gain.value = vib; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(end); }
    o.start(t); o.stop(end);
  },
  _inst(kind, t, f, d, dest, det) {
    const V = (o) => this._voice(t, o.f || f, Object.assign({ dest, det }, o));
    if (kind === 'celesta') { V({ vol: 0.055, dur: Math.max(d, 0.5) + 0.5 }); V({ f: f * 4, vol: 0.012, dur: 0.25 }); V({ f: f * 2, vol: 0.01, dur: 0.6 }); }
    else if (kind === 'musicbox') { V({ vol: 0.06, dur: 1.5 }); V({ f: f * 3.01, vol: 0.016, dur: 0.3 }); }
    else if (kind === 'reed') { V({ type: 'square', lp: 1500, vol: 0.022, att: 0.03, dur: d * 0.92, sus: true, vib: 9 }); V({ vol: 0.02, att: 0.03, dur: d * 0.92, sus: true }); }
    else if (kind === 'flute') { V({ vol: 0.05, att: 0.07, dur: d * 0.95, sus: true, vib: 12 }); V({ type: 'triangle', f: f * 2, vol: 0.005, att: 0.07, dur: d * 0.9, sus: true }); }
    else if (kind === 'glock') { V({ f: f * 2, vol: 0.045, dur: 0.55 }); V({ f: f * 2 * 2.76, vol: 0.01, dur: 0.15 }); }
    else if (kind === 'organ') { V({ type: 'square', lp: 1100, vol: 0.02, att: 0.05, dur: d * 0.97, sus: true }); V({ f: f * 2, vol: 0.012, att: 0.05, dur: d * 0.97, sus: true }); V({ f: f / 2, vol: 0.015, att: 0.05, dur: d * 0.97, sus: true }); }
    else if (kind === 'piano') { V({ type: 'triangle', lp: 2400, vol: 0.06, dur: Math.max(0.6, d * 1.4) }); V({ f: f * 2, vol: 0.012, dur: 0.4 }); }
    else if (kind === 'harp') { V({ type: 'triangle', lp: 2600, vol: 0.03, dur: 1.3 }); }
    else if (kind === 'pad') { V({ type: 'triangle', lp: 800, vol: 0.03, att: 0.4, dur: d, sus: true }); }
    else if (kind === 'bass') { V({ type: 'triangle', lp: 700, vol: 0.075, dur: 0.45 }); }
    else if (kind === 'tuba') { V({ type: 'sawtooth', lp: 420, vol: 0.05, att: 0.02, dur: 0.28, sus: true }); }
    else if (kind === 'stab') { V({ type: 'triangle', lp: 1800, vol: 0.022, dur: 0.2 }); }
  },
  _musicBar() {
    const ctx = this.ctx, now = ctx.currentTime;
    if (this._nextSong || !this._song) {
      if (this._bus) { const old = this._bus; old.gain.setTargetAtTime(0, now, 0.3); setTimeout(() => old.disconnect(), 8000); }
      this._bus = ctx.createGain(); this._bus.connect(this.musicIn);
      this._song = SONGS[this._nextSong || this._songName || 'out']; this._nextSong = null; this._bar = 0;
      this._musicT = now + 0.7;
    }
    const S = this._song, B = S.beat, t0 = this._musicT, bi = this._bar % S.bars, bus = this._bus;
    const chord = CH[S.ch[bi % S.ch.length]], b0 = bi * S.bar, b1 = b0 + S.bar;
    const mf = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const wow = (tt) => Math.sin(tt * 2.1) * 6 + Math.sin(tt * 0.37) * 5; // a worn record
    const at = (beat) => t0 + (beat + (S.swing && Math.abs((beat % 1) - 0.5) < 0.01 ? S.swing : 0)) * B;
    const mel = { sleigh: 'celesta', lullaby: 'musicbox', oompah: 'reed', carol: 'flute', toy: 'glock', march: 'reed', organ: 'organ', swing: 'piano', waltz: 'celesta' }[S.style];
    for (const e of S.ev) if (e.n && e.at >= b0 && e.at < b1) { const tt = at(e.at - b0); this._inst(mel, tt, mf(e.n), e.d * B, bus, wow(tt)); }
    const root = mf(chord[0]), tones = chord.slice(1).map(mf), barT = S.bar * B;
    if (S.style === 'sleigh') {
      this._inst('bass', t0, root, B, bus, 0); this._inst('bass', at(2), root * 1.5, B, bus, 0);
      tones.forEach((f) => this._inst('pad', t0, f, barT, bus, wow(t0)));
      for (let b = 0; b < 4; b += 0.5) this._noiseHit(at(b), { f: 7500, q: 3, dur: b % 1 ? 0.04 : 0.07, vol: b % 1 ? 0.012 : 0.028, dest: bus });
    } else if (S.style === 'lullaby') {
      tones.forEach((f) => this._inst('pad', t0, f, barT, bus, wow(t0)));
      this._inst('bass', t0, root, B, bus, 0);
      for (let b = 1; b < 3; b++) this._inst('harp', at(b), tones[b % 3] * 2, B, bus, 0);
    } else if (S.style === 'oompah') {
      this._inst('tuba', t0, root, B, bus, 0);
      for (const b of [1, 2]) tones.forEach((f) => this._inst('stab', at(b), f, B, bus, 0));
    } else if (S.style === 'carol') {
      tones.forEach((f) => this._inst('pad', t0, f, barT, bus, wow(t0)));
      this._inst('bass', t0, root, B, bus, 0);
      for (let k = 0; k < 8; k++) this._inst('harp', at(k * 0.5), tones[k % 3] * (k > 3 ? 2 : 1), B, bus, 0);
    } else if (S.style === 'toy') {
      this._inst('bass', t0, root * 2, B, bus, 0); this._inst('bass', at(2), root * 3, B, bus, 0);
      for (const b of [1, 3]) tones.forEach((f) => this._inst('stab', at(b), f * 2, B, bus, 0));
      for (let b = 0.5; b < 4; b += 1) this._noiseHit(at(b), { f: 1900, q: 9, dur: 0.03, vol: 0.03, dest: bus });
    }
    else if (S.style === 'march') {
      this._inst('tuba', t0, root, B, bus, 0); this._inst('tuba', at(2), root * 1.5, B, bus, 0);
      for (const b of [1, 3]) tones.forEach((f) => this._inst('stab', at(b), f, B, bus, 0));
      for (let b = 0; b < 4; b++) this._noiseHit(at(b + 0.5), { f: 3000, q: 1.2, dur: 0.05, vol: 0.015, dest: bus });
    } else if (S.style === 'organ') {
      tones.forEach((f) => this._inst('organ', t0, f, barT, bus, 0));
      this._inst('organ', t0, root, barT, bus, 0);
    } else if (S.style === 'swing') {
      for (let b = 0; b < 4; b++) this._inst('bass', at(b), mf(chord[b % 2 ? 2 : 0] - (b % 2 ? 12 : 0)), B, bus, 0);
      for (const b of [1, 3]) { tones.forEach((f) => this._inst('stab', at(b), f, B, bus, 0)); this._noiseHit(at(b), { f: 5000, q: 0.6, dur: 0.12, vol: 0.02, dest: bus }); }
    } else if (S.style === 'waltz') {
      this._inst('bass', t0, root, B, bus, 0);
      for (const b of [1, 2]) tones.forEach((f) => this._inst('harp', at(b), f, B * 0.5, bus, 0));
    }
    // the crackle of an old record
    for (let i = 0; i < 4; i++) if (Math.random() < 0.7) this._noiseHit(t0 + Math.random() * barT, { f: 2500 + Math.random() * 2000, q: 0.8, dur: 0.004, vol: 0.02, dest: bus });
    this._bar++;
    this._musicT += barT;
  },
};
