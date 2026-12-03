// Geometry helpers, materials and a batcher that merges static parts per
// material (few draw calls, so it stays smooth on phones).
import * as THREE from '../vendor/three.module.min.js';
import { T } from './tex.js';

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- materials
const matCache = new Map();
export function M(key, make) { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); }
export const MAT = {
  lam: (tex, col = '#ffffff', extra = {}) => M('lam' + (tex ? tex.uuid : '') + col + JSON.stringify(extra), () => new THREE.MeshLambertMaterial(Object.assign({ map: tex || null, color: new THREE.Color(col) }, extra))),
  col: (col) => M('c' + col, () => new THREE.MeshLambertMaterial({ color: new THREE.Color(col) })),
  glow: (col) => M('g' + col, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(col) })),
  basic: (tex, col = '#ffffff') => M('b' + tex.uuid + col, () => new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(col) })),
  snow: () => M('snow', () => new THREE.MeshLambertMaterial({ map: T.snow(), color: new THREE.Color('#ffffff') })),
  ink: () => M('ink', () => new THREE.MeshBasicMaterial({ color: '#1c1424', side: THREE.BackSide })),
  halo: (col) => M('halo' + col, () => new THREE.SpriteMaterial({ map: T.glow(), color: new THREE.Color(col), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })),
  pool: (col) => M('pool' + col, () => new THREE.MeshBasicMaterial({ map: T.glow(), color: new THREE.Color(col), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })),
};
// cel-shaded material for characters
let _grad;
export function toon(col) {
  if (!_grad) { const d = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 230, 230, 230, 255, 255, 255, 255, 255]); _grad = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat); _grad.minFilter = _grad.magFilter = THREE.NearestFilter; _grad.needsUpdate = true; }
  return M('toon' + col, () => new THREE.MeshToonMaterial({ color: new THREE.Color(col), gradientMap: _grad }));
}

// ---------------------------------------------------------------- geometry
// box-projected UVs in world units so textures keep the same scale everywhere
export function boxMap(geo, scale = 2) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u / scale, v / scale);
  }
  uv.needsUpdate = true;
  return geo;
}
function hash3(x, y, z) { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = smooth(x - ix), fy = smooth(y - iy), fz = smooth(z - iz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), fx), l(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), fx), fy),
    l(l(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), fx), l(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), fx), fy), fz) - 0.5;
}
// hand-built wobble: displace vertices by smooth noise (in world space after transform)
// after a wobble, press one face flat again so windows and doors painted onto it never sink into the wall
export function flatFace(geo, axis, v, tol = 0.15) {
  const p = geo.attributes.position, get = { x: 'getX', y: 'getY', z: 'getZ' }[axis], set = { x: 'setX', y: 'setY', z: 'setZ' }[axis];
  for (let i = 0; i < p.count; i++) if (Math.abs(p[get](i) - v) < tol) p[set](i, v);
  geo.computeVertexNormals(); return geo;
}
export function wobble(geo, amp = 0.05, freq = 0.8, seed = 0) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + vnoise(x * freq + seed, y * freq, z * freq) * amp, y + vnoise(x * freq, y * freq + seed + 7, z * freq) * amp, z + vnoise(x * freq, y * freq, z * freq + seed + 13) * amp);
  }
  geo.computeVertexNormals();
  return geo;
}
export function boxG(w, h, d, seg = 1) { return new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w * seg)), Math.max(1, Math.round(h * seg)), Math.max(1, Math.round(d * seg))); }
export function tr(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(sx, sy, sz));
  geo.applyMatrix4(m); return geo;
}

// Merge many geometries per material into single meshes.
export class Batch {
  constructor() { this.groups = new Map(); }
  add(mat, geo, opts = {}) {
    let g = this.groups.get(mat); if (!g) { g = []; this.groups.set(mat, g); }
    const gg = geo.index ? geo.toNonIndexed() : geo;
    if (this.xf) gg.applyMatrix4(this.xf);
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
    if (opts.map) boxMap(gg, opts.map);
    g.push(gg);
    return gg;
  }
  build(parent) {
    const meshes = [];
    for (const [mat, list] of this.groups) {
      let n = 0; for (const g of list) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      let o = 0;
      for (const g of list) {
        if (!g.attributes.normal) g.computeVertexNormals();
        pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
        o += g.attributes.position.count;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.matrixAutoUpdate = false;
      parent.add(mesh); meshes.push(mesh);
    }
    this.groups.clear();
    return meshes;
  }
}

// ---------------------------------------------------------------- snow bits
export function snowCap(B, x, y, z, w, d, thick = 0.18, seed = 1, axis = 'x') {
  // a soft lumpy pillow of snow lying on a ledge
  const g = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  tr(g, x, y, z, 0, axis === 'z' ? Math.PI / 2 : 0, 0, (axis === 'x' ? w : d) / 2 + 0.05, thick, (axis === 'x' ? d : w) / 2 + 0.05);
  wobble(g, thick * 0.4, 2.2, seed);
  B.add(MAT.snow(), g, { map: 3 });
}
export function icicles(B, x0, x1, y, z, seed = 1, dens = 1.2) {
  const r = rng(seed), n = Math.floor((x1 - x0) * dens * 3);
  for (let i = 0; i < n; i++) {
    if (r() > 0.55) continue;
    const L = 0.08 + r() * r() * 0.5;
    const g = new THREE.ConeGeometry(0.025 + r() * 0.02, L, 5);
    tr(g, lerp(x0, x1, r()), y - L / 2, z, Math.PI, 0, 0);
    B.add(MAT.col('#d8e4ff'), g);
  }
}
export function drift(B, x, z, w, h, d, seed = 1) {
  const g = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  tr(g, x, -0.02, z, 0, 0, 0, w / 2, h, d / 2);
  wobble(g, Math.min(h, 0.3) * 0.5, 1.4, seed);
  B.add(MAT.snow(), g, { map: 3 });
}

// ---------------------------------------------------------------- props
// props register their own footprint while the village is being built
export const COL = { circ: null, box: null };
const colC = (x, z, r) => { if (COL.circ) COL.circ(x, z, r); };
const colB = (x0, z0, x1, z1) => { if (COL.box) COL.box(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)); };
export function fir(B, x, z, h, seed = 1, opt = {}) {
  colC(x, z, h * 0.3);
  const r = rng(seed);
  const needle = MAT.lam(T.needles(opt.col || '#2c4a40', 3), '#ffffff');
  const trunk = new THREE.CylinderGeometry(h * 0.03, h * 0.045, h * 0.18, 6); tr(trunk, x, h * 0.09, z);
  B.add(MAT.lam(T.bark()), trunk, { map: 1 });
  const tiers = opt.tiers || 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, rad = h * 0.34 * (1 - t * 0.72) * (0.9 + r() * 0.2), th = h * 0.34;
    const y = h * 0.12 + t * h * 0.68 + th / 2;
    const g = new THREE.ConeGeometry(rad, th, 10, 2, true); tr(g, x, y, z, 0, r() * 6, 0); wobble(g, rad * 0.12, 1.5, seed + i);
    B.add(needle, g, { map: 1.2 });
    if (opt.snow !== false) {
      const s = new THREE.ConeGeometry(rad * 0.86, th * 0.62, 10, 1, true); tr(s, x + (r() - 0.5) * 0.05, y + th * 0.21, z, 0, r() * 6, 0); wobble(s, rad * 0.14, 1.8, seed + i + 50);
      B.add(MAT.snow(), s, { map: 2 });
    }
  }
  if (opt.snow !== false) drift(B, x, z, h * 0.5, 0.12, h * 0.5, seed + 99);
}
export function bareTree(B, x, z, h, seed = 1) {
  colC(x, z, 0.3);
  const r = rng(seed), bark = MAT.lam(T.bark(), '#9a8a8a');
  const branch = (p, dir, len, rad, depth) => {
    const end = p.clone().addScaledVector(dir, len);
    const g = new THREE.CylinderGeometry(rad * 0.68, rad, len, 5, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir);
    const m = new THREE.Matrix4().compose(p.clone().addScaledVector(dir, len / 2), q, V3(1, 1, 1));
    g.applyMatrix4(m); B.add(bark, g);
    if (rad > 0.04 && dir.y > 0.2) { // a line of snow along the top of thick branches
      const s = new THREE.CylinderGeometry(rad * 0.55, rad * 0.75, len * 0.7, 5); s.applyMatrix4(new THREE.Matrix4().compose(p.clone().addScaledVector(dir, len / 2).add(V3(0, rad * 0.8, 0)), q, V3(1, 1, 0.6)));
      B.add(MAT.snow(), s);
    }
    if (depth > 0) {
      const n = depth > 3 ? 2 : 2 + (r() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const nd = dir.clone().add(V3((r() - 0.5) * 1.3, 0.25 + r() * 0.4, (r() - 0.5) * 1.3)).normalize();
        branch(end, nd, len * (0.62 + r() * 0.18), rad * 0.62, depth - 1);
      }
    }
  };
  branch(V3(x, 0, z), V3(0, 1, 0), h * 0.32, h * 0.045, 5);
  drift(B, x, z, 1.2, 0.15, 1.2, seed);
}
export function lampPost(B, x, z, h = 3.6) {
  colC(x, z, 0.25);
  const iron = MAT.col('#2a2634');
  let g = new THREE.CylinderGeometry(0.06, 0.09, h, 8); tr(g, x, h / 2, z); B.add(iron, g);
  g = new THREE.CylinderGeometry(0.16, 0.2, 0.4, 8); tr(g, x, 0.2, z); B.add(iron, g);
  g = new THREE.BoxGeometry(0.5, 0.05, 0.05); tr(g, x, h - 0.3, z); B.add(iron, g);
  g = new THREE.CylinderGeometry(0.2, 0.14, 0.42, 4, 1); tr(g, x, h + 0.2, z, 0, Math.PI / 4, 0); B.add(MAT.glow('#ffe3a0'), g);
  g = new THREE.ConeGeometry(0.3, 0.26, 4); tr(g, x, h + 0.54, z, 0, Math.PI / 4, 0); B.add(iron, g);
  g = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 4); tr(g, x, h - 0.02, z, 0, Math.PI / 4, 0); B.add(iron, g);
  snowCap(B, x, h + 0.62, z, 0.42, 0.42, 0.1, x * 3);
  icicles(B, x - 0.25, x + 0.25, h + 0.42, z + 0.2, x, 2);
  return V3(x, h + 0.2, z);
}
export function fence(B, x0, x1, z, seed = 1, broken = -1) {
  colB(x0 - 0.12, z - 0.12, x1 + 0.12, z + 0.16);
  const r = rng(seed), wood = MAT.lam(T.wood('#6a554c', 5), '#ffffff');
  let i = 0;
  for (let x = x0; x <= x1 + 0.01; x += 1.4, i++) {
    if (i === broken) continue;
    const g = new THREE.BoxGeometry(0.12, 1.1, 0.12); tr(g, x, 0.5, z, (r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.12); B.add(wood, g, { map: 1 });
    snowCap(B, x, 1.06, z, 0.16, 0.16, 0.07, seed + i);
  }
  for (const y of [0.4, 0.85]) {
    const segs = broken >= 0 ? [[x0, x0 + broken * 1.4 - 0.2], [x0 + (broken + 1) * 1.4 + 0.2, x1]] : [[x0, x1]];
    for (const [a, b] of segs) if (b - a > 0.2) { const g = new THREE.BoxGeometry(b - a, 0.1, 0.05); tr(g, (a + b) / 2, y, z + 0.08); B.add(wood, g, { map: 1 }); snowCap(B, (a + b) / 2, y + 0.05, z + 0.08, b - a, 0.08, 0.05, seed + y * 10); }
  }
}
export function barrel(B, x, z, seed = 1) {
  colC(x, z, 0.44);
  const g = new THREE.CylinderGeometry(0.36, 0.36, 0.9, 12, 3); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + 0.12 * (1 - (y / 0.45) ** 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals(); tr(g, x, 0.45, z); B.add(MAT.lam(T.planks('#6b4a34', 9), '#ffffff'), g, { map: 1 });
  for (const y of [0.18, 0.72]) { const h = new THREE.TorusGeometry(0.4, 0.025, 4, 16); tr(h, x, y, z, Math.PI / 2); B.add(MAT.col('#2d2630'), h); }
  snowCap(B, x, 0.9, z, 0.72, 0.72, 0.14, seed);
}
export function crate(B, x, y, z, s, seed = 1) {
  if (y < 1) colC(x, z, s * 0.7);
  const g = boxG(s, s, s, 2); tr(g, x, y + s / 2, z, 0, (seed % 7) * 0.2, 0); wobble(g, 0.02, 2, seed); B.add(MAT.lam(T.planks('#7a5d40', 10, false), '#ffffff'), g, { map: 1 });
  snowCap(B, x, y + s, z, s, s, 0.12, seed);
}
export function bench(B, x, z, ry = 0, seed = 1) {
  { const c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry)), hx = 1.15 * c + 0.32 * sn, hz = 1.15 * sn + 0.32 * c; colB(x - hx, z - hz, x + hx, z + hz); }
  const wood = MAT.lam(T.wood('#6a4a34', 11), '#ffffff'), iron = MAT.col('#2a2430');
  const grp = [];
  const add = (mat, g, ...t) => { tr(g, ...t); g.rotateY(ry); g.translate(x, 0, z); B.add(mat, g, { map: 1 }); };
  add(wood, new THREE.BoxGeometry(2.2, 0.08, 0.5), 0, 0.5, 0);
  add(wood, new THREE.BoxGeometry(2.2, 0.32, 0.06), 0, 0.85, -0.26, -0.15);
  for (const lx of [-0.95, 0.95]) { add(iron, new THREE.BoxGeometry(0.08, 0.5, 0.45), lx, 0.25, 0); add(iron, new THREE.BoxGeometry(0.08, 0.9, 0.06), lx, 0.6, -0.27); }
  const s = new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2); tr(s, 0, 0.54, 0, 0, 0, 0, 1.12, 0.09, 0.27); wobble(s, 0.04, 3, seed); s.rotateY(ry); s.translate(x, 0, z); B.add(MAT.snow(), s, { map: 3 });
  return grp;
}

// unit-quad billboard-ish glow halo
export function halo(parent, pos, col, size) {
  const s = new THREE.Sprite(MAT.halo(col)); s.position.copy(pos); s.scale.set(size, size, 1); parent.add(s); return s;
}
export function pool(parent, x, z, col, size, y = 0.03) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.8), MAT.pool(col));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); parent.add(m); return m;
}

// ------------------------------------------------- fire (shader billboard)
const fireVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const fireFrag = `
uniform float time; uniform float level; uniform float seed; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 uv = vUv; float t = time * 1.6 + seed;
  float x = uv.x - 0.5;
  float f = n(vec2(uv.x * 5.0, uv.y * 3.0 - t * 2.4)) * 0.6 + n(vec2(uv.x * 11.0, uv.y * 6.0 - t * 4.0)) * 0.4;
  float shape = 1.0 - abs(x) * (2.2 + uv.y * 3.0) - uv.y * (1.15 - level * 0.45) + f * 0.75 - 0.18;
  float tongues = n(vec2(uv.x * 7.0 + seed, t * 1.3)) ;
  shape += (tongues - 0.5) * 0.35 * uv.y;
  if (shape < 0.0) discard;
  float k = clamp(shape * 2.2, 0.0, 1.0);
  vec3 c = mix(vec3(0.75, 0.15, 0.05), vec3(1.0, 0.55, 0.12), smoothstep(0.1, 0.5, k));
  c = mix(c, vec3(1.0, 0.92, 0.55), smoothstep(0.6, 1.0, k));
  gl_FragColor = vec4(c * 1.15, smoothstep(0.0, 0.08, shape));
}`;
export class Fire {
  constructor(parent, pos, w, h, level = 1) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: fireVert, fragmentShader: fireFrag, transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, level: { value: level }, seed: { value: Math.random() * 10 } } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat);
    this.mesh.position.copy(pos).add(V3(0, h / 2 - 0.05, 0));
    parent.add(this.mesh);
    this.base = level; this.boost = 0;
    // a second, smaller sheet crossing the first so it reads from any angle
    this.m2 = new THREE.Mesh(this.mesh.geometry, this.mat); this.m2.rotation.y = Math.PI / 2; this.m2.scale.set(0.7, 0.9, 1); this.mesh.add(this.m2);
  }
  update(t, dt, cam) {
    this.boost = Math.max(0, this.boost - dt * 0.12);
    this.mat.uniforms.time.value = t;
    this.mat.uniforms.level.value = Math.min(1.4, this.base + this.boost);
    this.mesh.rotation.y = Math.atan2(cam.position.x - this.mesh.position.x, cam.position.z - this.mesh.position.z) * 0.6;
  }
}

// ----------------------------------------------- particles (soft + glowing)
const pVert = `
attribute float size; attribute float alpha; attribute vec3 tint; varying float vA; varying vec3 vC; uniform float scale;
void main(){ vA = alpha; vC = tint; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const pFrag = `uniform sampler2D map; varying float vA; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); if (gl_FragColor.a < 0.01) discard; }`;
export class Particles {
  constructor(parent, max, additive, tex) {
    this.max = max; this.list = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.tint = new Float32Array(max * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1)); g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3));
    this.mat = new THREE.ShaderMaterial({ vertexShader: pVert, fragmentShader: pFrag, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: tex }, scale: { value: 400 } } });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    parent.add(this.points); this.geo = g;
  }
  emit(o) { if (this.list.length < this.max) this.list.push(Object.assign({ vx: 0, vy: 0, vz: 0, life: 1, age: 0, size: 0.3, grow: 0, a: 1, col: [1, 1, 1], drag: 0, grav: 0, floor: -1e9 }, o)); }
  update(dt, wind = 0) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.age += dt;
      if (p.age >= p.life) { this.list.splice(i, 1); continue; }
      p.vy += p.grav * dt; p.vx += wind * (p.windK || 0) * dt;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d;
      if (p.jitter) { p.vx += (Math.random() - 0.5) * p.jitter * dt; p.vz += (Math.random() - 0.5) * p.jitter * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vx = p.vy = p.vz = 0; }
      p.size += p.grow * dt;
    }
    for (const p of this.list) {
      const k = p.age / p.life, a = p.a * (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88);
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.size[n] = p.size; this.alpha[n] = a; this.tint[n * 3] = p.col[0]; this.tint[n * 3 + 1] = p.col[1]; this.tint[n * 3 + 2] = p.col[2];
      n++;
    }
    for (const k of ['position', 'size', 'alpha', 'tint']) this.geo.attributes[k].needsUpdate = true;
    this.geo.setDrawRange(0, n);
  }
  clear() { this.list.length = 0; }
}

// ------------------------------------------- christmas lights (one draw call)
const bVert = `
attribute vec3 tint; attribute float phase; attribute float size; uniform float time; uniform float scale; varying vec3 vC; varying float vA;
void main(){ vC = tint; float tw = 0.62 + 0.38 * sin(time * (1.3 + fract(phase * 7.1) * 2.2) + phase * 6.2831);
  vA = tw; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z * (0.85 + 0.3 * tw); gl_Position = projectionMatrix * mv; }`;
const bFrag = `uniform sampler2D map; varying vec3 vC; varying float vA;
void main(){ float a = texture2D(map, gl_PointCoord).a; float core = smoothstep(0.55, 0.9, a); gl_FragColor = vec4(mix(vC, vec3(1.0, 0.97, 0.9), core * 0.7) * a * vA * 1.6, 1.0); if (a < 0.02) discard; }`;
export class Bulbs {
  constructor() { this.p = []; this.c = []; this.ph = []; this.s = []; }
  add(pos, col, size = 0.32) { this.p.push(pos.x, pos.y, pos.z); const c = new THREE.Color(col); this.c.push(c.r, c.g, c.b); this.ph.push(Math.random()); this.s.push(size); }
  // a sagging string of lights between two points
  string(a, b, sag, col, step = 0.38, B = null) {
    const L = a.distanceTo(b), n = Math.max(2, Math.round(L / step)), cols = Array.isArray(col) ? col : [col];
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; pts.push(p); if (i > 0 && i < n) this.add(p.clone().add(new THREE.Vector3(0, -0.06, 0)), cols[i % cols.length]); }
    if (B) B.add(MAT.col('#2a2230'), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.012, 3));
  }
  build(parent) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('phase', new THREE.Float32BufferAttribute(this.ph, 1));
    g.setAttribute('size', new THREE.Float32BufferAttribute(this.s, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: bVert, fragmentShader: bFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: T.glow() }, time: { value: 0 }, scale: { value: 400 } } });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; parent.add(this.points);
    return this;
  }
  get count() { return this.s.length; }
}
