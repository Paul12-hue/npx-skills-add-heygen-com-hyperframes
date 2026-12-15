// Visual effects: particles, tracers, bullet decals, muzzle flashes, explosions.
import * as THREE from 'three';
import { bloodTextures, bloodMaterial } from './blood.js';

function radialTexture(inner, outer, size = 64, star = false) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner); grd.addColorStop(1, outer);
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  if (star) {
    g.globalCompositeOperation = 'lighter';
    g.translate(size / 2, size / 2);
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3 + (Math.random() - 0.5) * 0.3);
      const gg = g.createLinearGradient(0, 0, size / 2, 0);
      gg.addColorStop(0, 'rgba(255,240,200,0.9)'); gg.addColorStop(1, 'rgba(255,160,40,0)');
      g.fillStyle = gg; g.beginPath(); g.moveTo(0, -size * 0.04); g.lineTo(size / 2, 0); g.lineTo(0, size * 0.04); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const TEX = {};
export function initEffectTextures() {
  if (TEX.flash) return;
  TEX.flash = radialTexture('rgba(255,250,220,1)', 'rgba(255,140,30,0)', 128, true);
  TEX.soft = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(10,10,10,1)'); grd.addColorStop(0.35, 'rgba(25,22,20,0.95)'); grd.addColorStop(0.6, 'rgba(40,36,30,0.4)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  TEX.hole = new THREE.CanvasTexture(c); TEX.hole.colorSpace = THREE.SRGBColorSpace;
  // billowy fire/smoke puffs: many soft blobs inside a round falloff (4 variants in a 2x2 atlas-free set)
  TEX.puff = [0, 1, 2, 3].map(() => puffTexture());
  // scorch mark: dark burnt centre with sooty ragged rim
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sg = sc.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * 6.28, r = Math.random() * 44, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, rr = 10 + Math.random() * 22;
    const gg = sg.createRadialGradient(x, y, 0, x, y, rr);
    gg.addColorStop(0, `rgba(8,6,5,${0.25 + (1 - r / 44) * 0.35})`); gg.addColorStop(1, 'rgba(8,6,5,0)');
    sg.fillStyle = gg; sg.fillRect(0, 0, 128, 128);
  }
  for (let i = 0; i < 26; i++) { // streaks radiating out
    const a = Math.random() * 6.28, l = 40 + Math.random() * 22;
    sg.strokeStyle = 'rgba(10,8,6,0.25)'; sg.lineWidth = 1 + Math.random() * 3;
    sg.beginPath(); sg.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18); sg.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); sg.stroke();
  }
  TEX.scorch = new THREE.CanvasTexture(sc); TEX.scorch.colorSpace = THREE.SRGBColorSpace;
}

function puffTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.28, r = Math.pow(Math.random(), 0.7) * S * 0.28;
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r, rr = S * (0.1 + Math.random() * 0.16);
    const gg = g.createRadialGradient(x, y, 0, x, y, rr);
    const v = 200 + Math.random() * 55;
    gg.addColorStop(0, `rgba(${v},${v},${v},0.55)`); gg.addColorStop(0.6, `rgba(${v},${v},${v},0.25)`); gg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gg; g.fillRect(0, 0, S, S);
  }
  // round mask so the sprite never shows a square edge
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S / 2);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const MAX_P = 2500;
let settingsBlood = true;
export function setBlood(v) { settingsBlood = v; }

export class Effects {
  constructor(scene) {
    initEffectTextures();
    this.scene = scene;
    // ---- particles
    this.pPos = new Float32Array(MAX_P * 3);
    this.pCol = new Float32Array(MAX_P * 4);
    this.pSize = new Float32Array(MAX_P);
    this.p = [];
    for (let i = 0; i < MAX_P; i++) this.p.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.1, r: 1, g: 1, b: 1, grav: 0, drag: 0, grow: 0, fade: 1 });
    this.pNext = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { map: { value: TEX.soft }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb, vC.a * t.a); }`,
    });
    this.points = new THREE.Points(geo, this.pMat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    // smoke uses normal blending
    this.sPos = new Float32Array(400 * 3); this.sCol = new Float32Array(400 * 4); this.sSize = new Float32Array(400);
    this.s = []; for (let i = 0; i < 400; i++) this.s.push({ alive: false });
    this.sNext = 0;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('color', new THREE.BufferAttribute(this.sCol, 4).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('size', new THREE.BufferAttribute(this.sSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.sMat = this.pMat.clone(); this.sMat.blending = THREE.NormalBlending; this.sMat.uniforms = { map: { value: TEX.soft }, scale: { value: 600 } };
    this.smoke = new THREE.Points(sg, this.sMat); this.smoke.frustumCulled = false; scene.add(this.smoke);

    // ---- tracers
    this.tracers = [];
    const tg = new THREE.BoxGeometry(1, 1, 1); tg.translate(0, 0, -0.5);
    this.tracerGeo = tg;
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; scene.add(m);
      this.tracers.push({ mesh: m, t: 0, life: 0, from: new THREE.Vector3(), dir: new THREE.Vector3(), dist: 0, speed: 0 });
    }
    this.tNext = 0;

    // ---- decals
    this.decals = [];
    const dg = new THREE.PlaneGeometry(0.14, 0.14);
    this.decalMat = new THREE.MeshBasicMaterial({ map: TEX.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (let i = 0; i < 160; i++) { const m = new THREE.Mesh(dg, this.decalMat); m.visible = false; m.matrixAutoUpdate = false; scene.add(m); this.decals.push(m); }
    this.dNext = 0;

    // ---- world muzzle flash sprites + dynamic lights
    this.flashes = [];
    for (let i = 0; i < 16; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flash, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.visible = false; scene.add(sp); this.flashes.push({ sp, t: 0 });
    }
    this.fNext = 0;
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffb060, 0, 9, 2); scene.add(l); this.lights.push({ l, t: 0, peak: 0 }); }
    this.lNext = 0;
    // ---- fireball / smoke-cloud sprites (textured billboards that grow, cool down and fade)
    this.balls = [];
    for (let i = 0; i < 100; i++) {
      const add = i < 36;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.puff[i % 4], transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add }));
      sp.visible = false; scene.add(sp);
      this.balls.push({ sp, add, t: 0, life: 1, v: new THREE.Vector3(), s0: 1, s1: 2, kind: 0, rot: 0 });
    }
    // ---- ground shockwave ring + scorch marks
    const rg = new THREE.RingGeometry(0.55, 1, 48, 1); rg.rotateX(-Math.PI / 2);
    if (!TEX.ringA) { // soft radial falloff across the ring's width (uv.x runs along the radius for RingGeometry? no: use planar uv) -> gradient by distance
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 35, 64, 64, 64); gr.addColorStop(0, '#000'); gr.addColorStop(0.75, '#fff'); gr.addColorStop(1, '#000');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); TEX.ringA = new THREE.CanvasTexture(c);
    }
    this.waves = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xcfc2ae, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, alphaMap: TEX.ringA }));
      m.visible = false; scene.add(m); this.waves.push({ m, t: 0, life: 0.45, r: 6 });
    }
    this.scorches = [];
    const scg = new THREE.PlaneGeometry(1, 1); scg.rotateX(-Math.PI / 2);
    const scm = new THREE.MeshBasicMaterial({ map: TEX.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(scg, scm); m.visible = false; scene.add(m); this.scorches.push(m); }
    this.scNext = 0;
    // ---- blood decals (wet: low roughness, lit by the scene) and pools that spread under bodies
    const BT = bloodTextures();
    this.bloodMats = {};
    for (const k of ['splat', 'spray', 'pool']) this.bloodMats[k] = BT[k].map((t) => bloodMaterial(t, k === 'pool' ? -4 : -5));
    const bg = new THREE.PlaneGeometry(1, 1);
    this.bloods = [];
    for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(bg, this.bloodMats.splat[0]); m.visible = false; m.matrixAutoUpdate = false; m.receiveShadow = true; scene.add(m); this.bloods.push(m); }
    this.blNext = 0;
    // runs: drips that creep down a wall below a spray (plane hangs from its top edge)
    this.runMats = BT.run.map((t) => bloodMaterial(t, -6));
    const runGeo = new THREE.PlaneGeometry(1, 1); runGeo.translate(0, -0.5, 0);
    this.runs = [];
    for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(runGeo, this.runMats[i % 2]); m.visible = false; m.matrixAutoUpdate = false; scene.add(m); this.runs.push({ m, t: 0, dur: 1, len: 0, w: 0, done: true, pos: new THREE.Vector3(), q: new THREE.Quaternion() }); }
    this.runNext = 0;
    this.pools = [];
    // ---- lingering fires (fuel puddles, burning debris, ignited props before they blow)
    this.fires = [];
    this._v = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._m = new THREE.Matrix4();
  }

  ball(x, y, z, o) {
    // additive fire lives in slots 0..35, smoke/dust in 36..99; each half has its own ring index
    const add = !!o.add, lo = add ? 0 : 36, n = add ? 36 : 64;
    const key = add ? 'bA' : 'bS';
    // prefer a free slot, else recycle the oldest in ring order
    let b = null;
    for (let k = 0; k < n; k++) { this[key] = ((this[key] || 0) + 1) % n; const c = this.balls[lo + this[key]]; if (!c.sp.visible) { b = c; break; } }
    if (!b) b = this.balls[lo + this[key]];
    b.sp.position.set(x, y, z); b.sp.visible = true;
    b.t = 0; b.life = o.life; b.s0 = o.s0; b.s1 = o.s1; b.kind = o.kind || 0; b.rise = o.rise || 0;
    b.v.set(o.vx || 0, o.vy || 0, o.vz || 0); b.drag = o.drag ?? 2.5;
    b.rot = (Math.random() - 0.5) * 0.8; b.sp.material.rotation = Math.random() * 6.28;
    b.a = o.alpha ?? 1; b.dark = o.dark ?? 0.18;
    b.sp.scale.setScalar(o.s0);
  }

  // a persistent fire: a flame tongue column that flickers and lights its surroundings
  fire(pos, o = {}) {
    const f = { x: pos.x, y: pos.y, z: pos.z, t: o.life || 6, life: o.life || 6, size: o.size || 1, acc: 0, follow: o.follow || null, light: null };
    if (o.light !== false) {
      const L = this.lights.find((l) => !l.fire) || null;
      if (L) { L.fire = f; f.light = L; L.l.distance = 10 * f.size + 4; }
    }
    this.fires.push(f);
    return f;
  }

  scorch(x, y, z, r) {
    const m = this.scorches[this.scNext]; this.scNext = (this.scNext + 1) % this.scorches.length;
    m.position.set(x, y + 0.012, z); m.rotation.y = Math.random() * 6.28; m.scale.set(r * 2, 1, r * 2); m.visible = true;
  }

  emit(x, y, z, n, o) {
    for (let i = 0; i < n; i++) {
      const p = this.p[this.pNext]; this.pNext = (this.pNext + 1) % MAX_P;
      p.alive = true; p.x = x; p.y = y; p.z = z;
      const sp = o.speed * (0.4 + Math.random() * 0.6);
      let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1;
      if (o.dir) { dx = o.dir[0] + dx * o.spread; dy = o.dir[1] + dy * o.spread; dz = o.dir[2] + dz * o.spread; }
      const l = Math.hypot(dx, dy, dz) || 1;
      p.vx = dx / l * sp; p.vy = dy / l * sp + (o.up || 0); p.vz = dz / l * sp;
      p.max = p.life = o.life * (0.6 + Math.random() * 0.6);
      p.size = o.size * (0.7 + Math.random() * 0.6);
      const c = o.colors ? o.colors[(Math.random() * o.colors.length) | 0] : o.color;
      p.r = ((c >> 16) & 255) / 255; p.g = ((c >> 8) & 255) / 255; p.b = (c & 255) / 255;
      p.grav = o.grav ?? 9; p.drag = o.drag ?? 1; p.grow = o.grow || 0; p.fade = o.alpha ?? 1;
    }
  }

  emitSmoke(x, y, z, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const p = this.s[this.sNext]; this.sNext = (this.sNext + 1) % this.s.length;
      p.alive = true; p.x = x + (Math.random() - 0.5) * (o.jitter || 0.2); p.y = y + (Math.random() - 0.5) * (o.jitter || 0.2); p.z = z + (Math.random() - 0.5) * (o.jitter || 0.2);
      const sp = o.speed || 0.6;
      p.vx = (Math.random() - 0.5) * sp; p.vy = Math.random() * sp * 0.8 + (o.up || 0.3); p.vz = (Math.random() - 0.5) * sp;
      p.max = p.life = (o.life || 1.2) * (0.7 + Math.random() * 0.5);
      p.size = (o.size || 0.4) * (0.7 + Math.random() * 0.6); p.grow = o.grow || 1.2; p.grav = o.grav || 0;
      const c = o.color || 0x9a958e; p.r = ((c >> 16) & 255) / 255; p.g = ((c >> 8) & 255) / 255; p.b = (c & 255) / 255; p.a = o.alpha || 0.35;
    }
  }

  impact(hit, kind, dir, noDecal = false) {
    const n = hit.normal;
    const x = hit.x + n[0] * 0.02, y = hit.y + n[1] * 0.02, z = hit.z + n[2] * 0.02;
    const col = kind === 'metal' ? [0xffe0a0, 0xffb040, 0xffffff] : kind === 'wood' ? [0xc89a60, 0x8a6038] : kind === 'dirt' ? [0xd8b98a, 0xa88a60] : [0xd0ccc4, 0xa09a90];
    this.emit(x, y, z, kind === 'metal' ? 9 : 6, { dir: n, spread: 0.7, speed: kind === 'metal' ? 7 : 4, life: kind === 'metal' ? 0.25 : 0.4, size: kind === 'metal' ? 0.04 : 0.06, colors: col, grav: 12, drag: 2 });
    this.emitSmoke(x, y, z, 2, { size: 0.18, life: 0.6, up: 0.2, speed: 0.4, color: kind === 'dirt' ? 0xc8a878 : 0x9a958e, alpha: 0.4, grow: 1.5 });
    if (noDecal) return; // moving props: no stuck-on bullet hole
    // decal
    const d = this.decals[this.dNext]; this.dNext = (this.dNext + 1) % this.decals.length;
    const nv = this._v.set(n[0], n[1], n[2]);
    this._q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nv);
    const rot = new THREE.Quaternion().setFromAxisAngle(nv, Math.random() * 6.28);
    this._q.premultiply(rot);
    const s = 0.7 + Math.random() * 0.6;
    this._m.compose(new THREE.Vector3(x, y, z), this._q, new THREE.Vector3(s, s, s));
    d.matrix.copy(this._m); d.visible = true;
    void dir;
  }

  bodyHit(x, y, z, dir, head) {
    if (settingsBlood === false) { this.emit(x, y, z, 6, { dir: [-dir.x, -dir.y + 0.3, -dir.z], spread: 0.8, speed: 3, life: 0.3, size: 0.05, colors: [0xd0ccc4], grav: 8, drag: 2 }); return; }
    // entry mist back toward the shooter, and the heavier exit spray carried forward by the bullet
    this.emitSmoke(x, y, z, head ? 4 : 2, { size: head ? 0.16 : 0.11, life: 0.4, up: 0, speed: 0.8, color: 0x4a0504, alpha: 0.6, grow: 2, jitter: 0.05 });
    this.mist(x, y, z, -dir.x, -dir.y + 0.2, -dir.z, head ? 10 : 6, 2.2, 0.05);
    this.mist(x, y, z, dir.x, dir.y + 0.1, dir.z, head ? 34 : 20, 6.5, 0.06);
    this.mist(x, y, z, dir.x * 0.6, dir.y + 0.4, dir.z * 0.6, head ? 10 : 5, 2.5, 0.09); // heavier drops that arc down
    // splatter on whatever is behind them, and drops on the floor below
    const col = this.col;
    if (col) {
      const h = col.raycast(x, y, z, dir.x, dir.y, dir.z, head ? 3.2 : 2.4);
      if (h && Math.abs(h.normal[1]) < 0.5) {
        const sz = (head ? 1.5 : 1.1) * (1 - h.t / 5);
        this.bloodDecal(h.x, h.y, h.z, h.normal, 'spray', sz, dir);
        const nr = head ? 3 : 1 + (Math.random() < 0.6 ? 1 : 0);
        for (let i = 0; i < nr; i++) this.bloodRun(h.x, h.y, h.z, h.normal, sz);
      }
      const f = col.raycast(x + dir.x * 0.5, y, z + dir.z * 0.5, 0, -1, 0, 2.5);
      if (f && f.normal[1] > 0.5) this.bloodDecal(f.x, f.y, f.z, f.normal, 'splat', 0.45 + Math.random() * 0.3);
    }
  }

  // blood droplets: normal-blended (not glowing), falling under gravity
  mist(x, y, z, dx, dy, dz, n, speed, size) {
    for (let i = 0; i < n; i++) {
      const p = this.s[this.sNext]; this.sNext = (this.sNext + 1) % this.s.length;
      p.alive = true; p.x = x; p.y = y; p.z = z;
      const sp = speed * (0.3 + Math.random() * 0.8);
      const ex = dx + (Math.random() - 0.5) * 0.7, ey = dy + (Math.random() - 0.5) * 0.7, ez = dz + (Math.random() - 0.5) * 0.7;
      const l = Math.hypot(ex, ey, ez) || 1;
      p.vx = ex / l * sp; p.vy = ey / l * sp; p.vz = ez / l * sp;
      p.max = p.life = 0.35 + Math.random() * 0.35;
      p.size = size * (0.5 + Math.random()); p.grow = 0.2; p.grav = 9.8;
      p.r = 0.3 + Math.random() * 0.12; p.g = 0.01; p.b = 0.01; p.a = 0.95;
    }
  }

  drip(x, y, z, floorY) {
    this.mist(x, y, z, 0, -1, 0, 2, 0.5, 0.03);
    if (Math.random() < 0.5) this.bloodDecal(x, floorY, z, [0, 1, 0], 'splat', 0.08 + Math.random() * 0.08);
  }

  bloodDecal(x, y, z, n, kind, size, dir) {
    const m = this.bloods[this.blNext]; this.blNext = (this.blNext + 1) % this.bloods.length;
    const mats = this.bloodMats[kind];
    m.material = mats[(Math.random() * mats.length) | 0];
    const nv = this._v.set(n[0], n[1], n[2]);
    this._q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nv);
    let ang = Math.random() * 6.28;
    if (kind === 'spray' && dir) {
      // orient the streaks along the bullet's travel projected on the wall, with a downward bias (gravity)
      const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(this._q), yAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(this._q);
      const tx = dir.x * xAxis.x + dir.y * xAxis.y + dir.z * xAxis.z, ty = dir.x * yAxis.x + (dir.y - 0.35) * yAxis.y + dir.z * yAxis.z;
      ang = Math.atan2(ty, tx) + (Math.random() - 0.5) * 0.4;
    }
    this._q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang));
    const s = Math.max(0.12, size);
    this._m.compose(new THREE.Vector3(x + n[0] * 0.006, y + n[1] * 0.006, z + n[2] * 0.006), this._q, new THREE.Vector3(s, s, s));
    m.matrix.copy(this._m); m.visible = true; m.matrixWorldNeedsUpdate = true;
    return m;
  }

  // a drip running down the wall from somewhere inside a fresh spray
  bloodRun(x, y, z, n, size) {
    const r = this.runs[this.runNext]; this.runNext = (this.runNext + 1) % this.runs.length;
    const N = new THREE.Vector3(n[0], n[1], n[2]).normalize();
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(N, -N.y).normalize();
    const side = new THREE.Vector3().crossVectors(up, N);
    const o = (Math.random() - 0.5) * size * 0.5;
    r.pos.set(x, y, z).addScaledVector(side, o).addScaledVector(up, (Math.random() - 0.3) * size * 0.15).addScaledVector(N, 0.007);
    r.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, N));
    r.w = 0.018 + Math.random() * 0.022; r.len = 0.15 + Math.random() * 0.55 * Math.min(1.4, size + 0.3);
    r.t = 0; r.dur = 1.5 + Math.random() * 3.5; r.done = false;
    r.m.visible = true;
    this.setRun(r, 0.02);
  }

  setRun(r, k) {
    r.m.matrix.compose(r.pos, r.q, this._v.set(r.w, Math.max(0.01, r.len * k), 1));
    r.m.matrixWorldNeedsUpdate = true;
  }

  // a pool that slowly spreads under a body; `at` is read each frame until it settles
  bloodPool(at, size = 1.1) {
    const p = { at, t: 0, size, m: null };
    this.pools.push(p);
    if (this.pools.length > 10) this.pools.shift();
  }

  tracer(from, to, color = 0xffd890, width = 0.025) {
    const t = this.tracers[this.tNext]; this.tNext = (this.tNext + 1) % this.tracers.length;
    t.from.copy(from); t.dir.copy(to).sub(from); t.dist = t.dir.length();
    if (t.dist < 1) return;
    t.dir.divideScalar(t.dist);
    t.speed = 320; t.t = 0; t.life = t.dist / t.speed + 0.02;
    t.mesh.material.color.setHex(color);
    t.mesh.scale.set(width, width, 0.01);
    t.mesh.visible = true;
    t.mesh.position.copy(from);
    t.mesh.lookAt(to.x, to.y, to.z);
    // lookAt points +z at target for objects; our geometry extends along -z so flip
    t.mesh.rotateY(Math.PI);
  }

  muzzle(pos, scale = 1, light = true) {
    const f = this.flashes[this.fNext]; this.fNext = (this.fNext + 1) % this.flashes.length;
    f.sp.position.copy(pos); f.sp.scale.setScalar(0.5 * scale); f.sp.material.rotation = Math.random() * 6.28; f.sp.visible = true; f.t = 0.05;
    if (light) {
      const L = this.freeLight();
      if (!L) return;
      L.l.position.copy(pos); L.t = L.dur = 0.06; L.peak = 6 * scale; L.l.intensity = L.peak;
    }
  }

  freeLight() {
    for (let k = 0; k < this.lights.length; k++) {
      const L = this.lights[this.lNext]; this.lNext = (this.lNext + 1) % this.lights.length;
      if (!L.fire) return L;
    }
    return null;
  }

  // ground: where the blast's shockwave and scorch mark go (null if it went off in the air)
  explosion(pos, o = {}) {
    const big = o.big ? 1 : 0, fuel = o.fuel ? 1 : 0;
    const { x, z } = pos, y = pos.y;
    const gy = o.ground ?? y;
    // 1) white-hot core flash
    this.emit(x, y + 0.2, z, 24 + big * 20, { speed: 6 + big * 4, life: 0.18, size: 0.9 + big * 0.6, colors: [0xffffff, 0xfff2c0], grav: 0, drag: 6 });
    // 2) fireball: additive billows rising and expanding, cooling white -> orange -> deep red
    const nb = big ? 14 : fuel ? 9 : 5;
    for (let i = 0; i < nb; i++) {
      const a = Math.random() * 6.28, e = Math.random() * 0.9, sp = (big ? 5 : 3.2) * (0.5 + Math.random());
      this.ball(x + Math.cos(a) * 0.2, y + 0.3 + Math.random() * 0.3, z + Math.sin(a) * 0.2, {
        add: true, life: (big ? 1.0 : 0.6) * (0.7 + Math.random() * 0.6), s0: 0.6 + big * 0.5, s1: (big ? 4.2 : fuel ? 3 : 2.2) * (0.7 + Math.random() * 0.5),
        vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp + 1.5 + big * 1.5, vz: Math.sin(a) * Math.cos(e) * sp, rise: 2.2 + big, drag: 3,
      });
    }
    // 3) the fireball turns into a rolling column of black/brown smoke
    const ns = big ? 12 : 7;
    for (let i = 0; i < ns; i++) {
      const a = Math.random() * 6.28, sp = 1.5 + Math.random() * 2.5;
      this.ball(x + Math.cos(a) * 0.4, y + 0.6 + Math.random(), z + Math.sin(a) * 0.4, {
        add: false, life: (big ? 5 : 3.2) * (0.7 + Math.random() * 0.6), s0: 1 + big * 0.6, s1: (big ? 7 : 4.5) * (0.7 + Math.random() * 0.5),
        vx: Math.cos(a) * sp, vy: 1 + Math.random() * 1.5, vz: Math.sin(a) * sp, rise: 0.7 + big * 0.3, drag: 1.4, kind: 1,
        dark: fuel || big ? 0.13 : 0.3, alpha: 1,
      });
    }
    // 4) sparks & hot fragments flung out on ballistic arcs, embers drifting up afterwards
    this.emit(x, y + 0.3, z, 50 + big * 40, { speed: 22, life: 0.9, size: 0.05, colors: [0xffe0a0, 0xffb040, 0xffffff], grav: 14, drag: 0.6, up: 3 });
    this.emit(x, y + 0.5, z, 30 + big * 30, { speed: 3, life: 3.2, size: 0.045, colors: [0xff9a30, 0xff6a10, 0xffc060], grav: -0.6, drag: 1.2, up: 1.5 });
    // 5) dust kicked up radially along the ground + shockwave ring
    if (y - gy < 1.6) {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * 6.28 + Math.random() * 0.3, sp = 5 + Math.random() * 4;
        this.ball(x + Math.cos(a) * 0.6, gy + 0.3, z + Math.sin(a) * 0.6, {
          add: false, life: 1.6 + Math.random(), s0: 0.6, s1: 2.6 + Math.random() * 1.5,
          vx: Math.cos(a) * sp, vy: 0.4 + Math.random() * 0.4, vz: Math.sin(a) * sp, rise: 0.25, drag: 2.6, kind: 2, dark: o.dust ?? 0.55, alpha: 0.6,
        });
      }
      const w = this.waves.find((w) => !w.m.visible) || this.waves[0];
      w.m.position.set(x, gy + 0.05, z); w.t = 0; w.r = 5 + big * 4; w.m.visible = true; w.m.scale.setScalar(0.3);
      this.scorch(x, gy, z, 1.1 + big * 0.9 + fuel * 0.5);
    }
    // 6) the light: a hard flash, then the fire's warm glow
    const L = this.freeLight() || this.lights[0];
    L.l.position.set(x, y + 1, z); L.t = L.dur = 0.5 + big * 0.3; L.peak = 50 + big * 40; L.l.distance = 24 + big * 8; L.l.color.setHex(0xffa050);
    // 7) burning fuel left behind
    if (fuel || big) this.fire({ x, y: gy, z }, { life: 5 + Math.random() * 4, size: big ? 1.3 : 0.9 });
  }

  flashbang(pos) {
    this.emit(pos.x, pos.y + 0.2, pos.z, 60, { speed: 9, life: 0.35, size: 0.4, colors: [0xffffff, 0xe8f0ff], grav: 0, drag: 4 });
    this.emitSmoke(pos.x, pos.y + 0.3, pos.z, 12, { size: 1.0, life: 1.8, speed: 1.5, color: 0xdedede, alpha: 0.4, jitter: 0.6 });
    const L = this.freeLight();
    if (L) { L.l.position.set(pos.x, pos.y + 1, pos.z); L.t = L.dur = 0.3; L.peak = 60; L.l.distance = 25; L.l.color.setHex(0xf0f4ff); }
  }

  update(dt) {
    for (const r of this.runs) {
      if (r.done) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      this.setRun(r, 1 - Math.pow(1 - k, 2.2)); // creeps fast at first, then slows as it thins
      if (k >= 1) r.done = true;
    }
    // particles
    let k = 0;
    for (let i = 0; i < MAX_P; i++) {
      const p = this.p[i];
      if (!p.alive) { this.pSize[i] = 0; continue; }
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; this.pSize[i] = 0; continue; }
      const dr = Math.max(0, 1 - p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = p.life / p.max;
      this.pPos[i * 3] = p.x; this.pPos[i * 3 + 1] = p.y; this.pPos[i * 3 + 2] = p.z;
      this.pCol[i * 4] = p.r; this.pCol[i * 4 + 1] = p.g; this.pCol[i * 4 + 2] = p.b; this.pCol[i * 4 + 3] = t * p.fade;
      this.pSize[i] = p.size * (1 + (1 - t) * p.grow);
      k++;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
    for (let i = 0; i < this.s.length; i++) {
      const p = this.s[i];
      if (!p.alive) { this.sSize[i] = 0; continue; }
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; this.sSize[i] = 0; continue; }
      p.vx *= 0.98; p.vz *= 0.98; p.vy *= 0.98;
      if (p.grav) p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = p.life / p.max;
      this.sPos[i * 3] = p.x; this.sPos[i * 3 + 1] = p.y; this.sPos[i * 3 + 2] = p.z;
      this.sCol[i * 4] = p.r; this.sCol[i * 4 + 1] = p.g; this.sCol[i * 4 + 2] = p.b; this.sCol[i * 4 + 3] = Math.min(1, t * 2) * p.a;
      this.sSize[i] = p.size * (1 + (1 - t) * p.grow);
    }
    const sg = this.smoke.geometry;
    sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true; sg.attributes.size.needsUpdate = true;
    // tracers
    for (const t of this.tracers) {
      if (!t.mesh.visible) continue;
      t.t += dt;
      if (t.t >= t.life) { t.mesh.visible = false; continue; }
      const head = Math.min(t.dist, t.t * t.speed);
      const tail = Math.max(0, head - Math.min(5, t.dist * 0.5));
      t.mesh.position.copy(t.from).addScaledVector(t.dir, tail);
      t.mesh.scale.z = Math.max(0.01, head - tail);
      t.mesh.material.opacity = 0.85 * (1 - t.t / t.life * 0.5);
    }
    for (const f of this.flashes) { if (!f.sp.visible) continue; f.t -= dt; if (f.t <= 0) f.sp.visible = false; }
    this.updateBlasts(dt);
    for (const L of this.lights) {
      if (L.fire) continue;
      if (L.t <= 0) { L.l.intensity = 0; continue; }
      L.t -= dt; L.l.intensity = Math.max(0, L.peak * (L.t / (L.dur || 0.06)));
      if (L.t <= 0) { L.l.intensity = 0; L.l.distance = 9; L.l.color.setHex(0xffb060); }
    }
    void k;
  }

  updateBlasts(dt) {
    const C = this._c || (this._c = new THREE.Color());
    for (const p of this.pools) {
      if (p.done) continue;
      p.t += dt;
      if (p.t < 1.2) continue; // let the body come to rest
      const a = p.at();
      if (!a) { p.done = true; continue; }
      if (!p.m) {
        const f = this.col?.raycast(a.x, a.y + 0.4, a.z, 0, -1, 0, 1.5);
        if (!f) { p.done = true; continue; }
        p.y = f.y; p.x = a.x; p.z = a.z;
        p.m = this.bloodDecal(p.x, p.y, p.z, [0, 1, 0], 'pool', 0.2);
      }
      const k = Math.min(1, (p.t - 1.2) / 9), s = 0.2 + (p.size - 0.2) * (1 - Math.pow(1 - k, 2));
      this._q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, p.rot || (p.rot = Math.random() * 6)));
      p.m.matrix.compose(new THREE.Vector3(p.x, p.y + 0.008, p.z), this._q, new THREE.Vector3(s, s, s));
      p.m.matrixWorldNeedsUpdate = true;
      if (k >= 1) p.done = true;
    }
    for (const b of this.balls) {
      if (!b.sp.visible) continue;
      b.t += dt;
      const u = b.t / b.life;
      if (u >= 1) { b.sp.visible = false; continue; }
      const dr = Math.max(0, 1 - b.drag * dt);
      b.v.multiplyScalar(dr); b.v.y += b.rise * dt;
      b.sp.position.addScaledVector(b.v, dt);
      const e = 1 - Math.pow(1 - u, 3); // fast expansion that slows down
      b.sp.scale.setScalar(b.s0 + (b.s1 - b.s0) * e);
      b.sp.material.rotation += b.rot * dt;
      if (b.add) {
        // blackbody cooling: white-yellow -> orange -> dull red, fading out
        if (u < 0.15) C.setRGB(1, 0.92, 0.7); else if (u < 0.5) C.setRGB(1, 0.75 - (u - 0.15) * 0.9, 0.35 - (u - 0.15) * 0.6); else C.setRGB(0.9 - (u - 0.5) * 0.8, 0.3 - (u - 0.5) * 0.4, 0.08);
        b.sp.material.color.copy(C);
        b.sp.material.opacity = Math.min(1, (1 - u) * 1.6) * b.a;
      } else {
        // smoke: starts lit from below by the fire (warm), then settles to grey/black
        const warm = b.kind === 1 ? Math.max(0, 1 - u * 5) : 0;
        const v = b.dark + (b.kind === 2 ? 0.1 : 0);
        C.setRGB(v + warm * 0.6, v * 0.95 + warm * 0.25, v * 0.88);
        b.sp.material.color.copy(C);
        b.sp.material.opacity = Math.min(1, Math.min(1, u * 8) * Math.pow(1 - u, 1.1) * b.a * 1.5);
      }
    }
    for (const w of this.waves) {
      if (!w.m.visible) continue;
      w.t += dt;
      const u = w.t / w.life;
      if (u >= 1) { w.m.visible = false; continue; }
      w.m.scale.setScalar(0.3 + w.r * (1 - Math.pow(1 - u, 2)));
      w.m.material.opacity = 0.22 * (1 - u) * (1 - u);
    }
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.t -= dt;
      if (f.follow) { f.x = f.follow.x; f.y = f.follow.y; f.z = f.follow.z; }
      const k = Math.min(1, f.t / 1.5) * f.size; // dies down at the end
      if (f.t <= 0) {
        this.fires.splice(i, 1);
        if (f.light) { f.light.fire = null; f.light.t = 0; f.light.l.intensity = 0; f.light.l.color.setHex(0xffb060); }
        continue;
      }
      f.acc += dt;
      while (f.acc > 0.045) {
        f.acc -= 0.045;
        const r = 0.35 * f.size;
        // flame tongues: additive, licking upward, quickly cooling
        this.emit(f.x + (Math.random() - 0.5) * r, f.y + 0.1, f.z + (Math.random() - 0.5) * r, 2, { speed: 0.4, life: 0.55, size: 0.35 * k + 0.1, colors: [0xffb040, 0xff7a20, 0xffd060], grav: -3.2, drag: 1.5, up: 0.8, grow: -0.6 });
        if (Math.random() < 0.35) this.emitSmoke(f.x, f.y + 0.8 * f.size, f.z, 1, { size: 0.5 * f.size, life: 2.2, up: 1.4, speed: 0.4, color: 0x1e1b19, alpha: 0.42, grow: 2.2, jitter: r });
        if (Math.random() < 0.12) this.emit(f.x, f.y + 0.4, f.z, 1, { speed: 1, life: 2, size: 0.035, colors: [0xffa040], grav: -1, drag: 0.8, up: 1.5 });
      }
      if (f.light) {
        const L = f.light.l;
        L.position.set(f.x, f.y + 0.7, f.z); L.color.setHex(0xff8a3a);
        L.intensity = (7 + Math.sin(f.t * 23) * 1.4 + Math.sin(f.t * 37 + 1) * 1.1 + Math.random() * 1.2) * k;
      }
    }
  }

  setScale(h) { this.pMat.uniforms.scale.value = h; this.sMat.uniforms.scale.value = h; }

  clearDecals() {
    for (const d of this.decals) d.visible = false;
    for (const m of this.scorches) m.visible = false;
    for (const m of this.bloods) m.visible = false;
    for (const r of this.runs) { r.m.visible = false; r.done = true; }
    this.pools.length = 0;
    for (const f of this.fires) if (f.light) { f.light.fire = null; f.light.l.intensity = 0; }
    this.fires.length = 0;
  }

  dispose() {
    this.scene.remove(this.points, this.smoke);
    for (const t of this.tracers) this.scene.remove(t.mesh);
    for (const d of this.decals) this.scene.remove(d);
    for (const f of this.flashes) this.scene.remove(f.sp);
    for (const L of this.lights) this.scene.remove(L.l);
    for (const b of this.balls) { this.scene.remove(b.sp); b.sp.material.dispose(); }
    for (const w of this.waves) this.scene.remove(w.m);
    for (const m of this.scorches) this.scene.remove(m);
    for (const m of this.bloods) this.scene.remove(m);
    for (const r of this.runs) this.scene.remove(r.m);
    for (const k in this.bloodMats) for (const m of this.bloodMats[k]) m.dispose();
    for (const m of this.runMats) m.dispose();
  }
}
