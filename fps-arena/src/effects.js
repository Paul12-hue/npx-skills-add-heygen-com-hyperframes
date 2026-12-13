// Visual effects: particles, tracers, bullet decals, muzzle flashes, explosions.
import * as THREE from 'three';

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
}

const MAX_P = 2500;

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
    this._v = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._m = new THREE.Matrix4();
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
      p.size = (o.size || 0.4) * (0.7 + Math.random() * 0.6); p.grow = o.grow || 1.2;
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
    this.emit(x, y, z, head ? 14 : 8, { dir: [-dir.x, -dir.y + 0.3, -dir.z], spread: 0.8, speed: 4, life: 0.35, size: head ? 0.08 : 0.06, colors: head ? [0xfff070, 0xffffff, 0xffb030] : [0xff5050, 0xff9090, 0xffffff], grav: 8, drag: 2 });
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
      const L = this.lights[this.lNext]; this.lNext = (this.lNext + 1) % this.lights.length;
      L.l.position.copy(pos); L.t = L.dur = 0.06; L.peak = 6 * scale; L.l.intensity = L.peak;
    }
  }

  explosion(pos) {
    this.emit(pos.x, pos.y + 0.2, pos.z, 70, { speed: 11, life: 0.5, size: 0.35, colors: [0xffd070, 0xff8a30, 0xffffff, 0xff5020], grav: 3, drag: 3, up: 2 });
    this.emit(pos.x, pos.y + 0.2, pos.z, 30, { speed: 16, life: 0.6, size: 0.06, colors: [0xffe0a0], grav: 12, drag: 1 });
    this.emitSmoke(pos.x, pos.y + 0.6, pos.z, 26, { size: 1.6, life: 2.2, speed: 3, up: 1.2, color: 0x4a4744, alpha: 0.55, jitter: 1.2, grow: 1.4 });
    const L = this.lights[this.lNext]; this.lNext = (this.lNext + 1) % this.lights.length;
    L.l.position.set(pos.x, pos.y + 1, pos.z); L.t = L.dur = 0.35; L.peak = 40; L.l.distance = 22;
  }

  flashbang(pos) {
    this.emit(pos.x, pos.y + 0.2, pos.z, 60, { speed: 9, life: 0.35, size: 0.4, colors: [0xffffff, 0xe8f0ff], grav: 0, drag: 4 });
    this.emitSmoke(pos.x, pos.y + 0.3, pos.z, 12, { size: 1.0, life: 1.8, speed: 1.5, color: 0xdedede, alpha: 0.4, jitter: 0.6 });
    const L = this.lights[this.lNext]; this.lNext = (this.lNext + 1) % this.lights.length;
    L.l.position.set(pos.x, pos.y + 1, pos.z); L.t = L.dur = 0.3; L.peak = 60; L.l.distance = 25;
  }

  update(dt) {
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
    for (const L of this.lights) {
      if (L.t <= 0) { L.l.intensity = 0; continue; }
      L.t -= dt; L.l.intensity = Math.max(0, L.peak * (L.t / (L.dur || 0.06)));
      if (L.t <= 0) { L.l.intensity = 0; L.l.distance = 9; }
    }
    void k;
  }

  setScale(h) { this.pMat.uniforms.scale.value = h; this.sMat.uniforms.scale.value = h; }

  clearDecals() { for (const d of this.decals) d.visible = false; }

  dispose() {
    this.scene.remove(this.points, this.smoke);
    for (const t of this.tracers) this.scene.remove(t.mesh);
    for (const d of this.decals) this.scene.remove(d);
    for (const f of this.flashes) this.scene.remove(f.sp);
    for (const L of this.lights) this.scene.remove(L.l);
  }
}
