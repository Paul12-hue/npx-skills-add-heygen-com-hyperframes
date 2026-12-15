// Builds a playable world (meshes, collision, navigation, sky, lights) from a map description.
import { MOBILE } from './device.js';
import * as THREE from 'three';
import { CollisionWorld } from './collision.js';
import { NavGrid } from './nav.js';
import { buildDetails, updateDetails } from './details.js';
import { buildMap } from './maps.js';
import { placeDecor } from './decor.js';
import { prepareCars, buildCars } from './cars.js';
import { prepareCrates, buildCrates } from './crates.js';
import { buildFacades } from './facade.js';
import { buildHouses } from './houses.js';
import { pomCompile } from './assets.js';
import { getMaterial, materialTile, materialOffset } from './textures.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

// Preetham sky with an exposure uniform so its radiance can be normalised to the scene lighting
function makeSky() {
  const sky = new Sky();
  const m = sky.material;
  m.uniforms.skyScale = { value: 1 };
  m.fragmentShader = m.fragmentShader
    .replace('uniform float time;', 'uniform float time;\n\t\tuniform float skyScale;')
    .replace('gl_FragColor = vec4( texColor, 1.0 );', `vec3 skyC = texColor * skyScale; float skyL = dot(skyC, vec3(0.2126, 0.7152, 0.0722));
		skyC *= min(1.0, (2.2 + log(1.0 + max(skyL - 2.2, 0.0))) / max(skyL, 1e-4));
		gl_FragColor = vec4( skyC, 1.0 );`);
  return sky;
}

const _u = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);


// edge radius (m), noise displacement amplitude (m), noise frequency and subdivision length per material
const ROUND = [
  [/^(dune|hill)$/, { r: 40, rf: 0.49, amp: 1.4, f: 0.045, seg: 4 }],
  [/^(cliff)$/, { r: 26, rf: 0.42, amp: 1.6, f: 0.12, seg: 2 }],
  [/^(sand)$/, { r: 0.45, amp: 0.1, f: 0.35, seg: 1.2 }],
  [/^(rock)$/, { r: 0.4, amp: 0.16, f: 0.6, seg: 0.6 }],
  [/^(sandbag)$/, { r: 0.14, amp: 0.035, f: 3.5, seg: 0.25 }],
  [/^(adobe|clay)$/, { r: 0.14, amp: 0.035, f: 0.8, seg: 0.8 }],
  [/^(grass|grassDark)$/, { r: 0.15, amp: 0.03, f: 0.7, seg: 1.5 }],
  [/^plaster/, { r: 0.07, amp: 0.012, f: 0.9, seg: 1.2 }],
  [/^(concrete|trim|roof|sidewalk|barrier|concreteFloor)$/, { r: 0.05, amp: 0.006, f: 1.1, seg: 2 }],
  [/^brick/, { r: 0.035, amp: 0.008, f: 1, seg: 2 }],
  [/^(wood|woodDark|crate|pallet|planter|canvas)$/, { r: 0.025, amp: 0, f: 1, seg: 1 }],
  [/^(metal|metalDark|metalWall|container|panel|darkpanel|techCrate|server|tile|floorTile|helipad|asphalt|facade)/, { r: 0.018, amp: 0, f: 1, seg: 1 }],
];
function roundSpec(mat) {
  for (const [re, sp] of ROUND) if (re.test(mat)) return sp;
  return { r: 0, amp: 0, f: 1, seg: 1 };
}
// positions along a face side of length L: bevel rows near the rounded ends, regular rows inside
function breaks(L, s0, s1, seg) {
  const out = [0];
  if (s0 > 0) out.push(s0 * 0.5, s0);
  const a = s0, b = L - s1, n = Math.min(24, Math.max(1, Math.ceil((b - a) / seg)));
  for (let i = 1; i < n; i++) out.push(a + (b - a) * i / n);
  if (s1 > 0) out.push(L - s1, L - s1 * 0.5);
  out.push(L);
  const res = [];
  for (const x of out) if (!res.length || x - res[res.length - 1] > 1e-4) res.push(Math.min(x, L));
  return res;
}
function boxFaces(mn, mx) {
  const [x0, y0, z0] = mn, [x1, y1, z1] = mx;
  return [
    [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
    [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
    [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
    [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
    [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
  ];
}
// smooth 3D value noise, two octaves (0..1)
function hash3(x, y, z) { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
function fbm(x, y, z) { return vnoise(x, y, z) * 0.65 + vnoise(x * 2.3 + 17, y * 2.3, z * 2.3) * 0.35; }

// Rounded-edge look for the box geometry: bend the shading normal toward each face edge over a few centimetres,
// so corners catch light like real bevelled concrete, wood and steel instead of being razor sharp.
function bevelMaterial(base) {
  const m = base.clone();
  const pom = base.pom;
  m.pom = pom;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aEdge; attribute vec3 aTan; attribute vec3 aBit;
        varying vec4 vEdge; varying vec3 vBT; varying vec3 vBB;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vEdge = aEdge;
        vBT = normalize((viewMatrix * vec4(aTan, 0.0)).xyz);
        vBB = normalize((viewMatrix * vec4(aBit, 0.0)).xyz);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vEdge; varying vec3 vBT; varying vec3 vBB;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float r = min(0.045, 0.22 * min(vEdge.z, vEdge.w));
          vec4 dEdge = vec4(vEdge.x, vEdge.z - vEdge.x, vEdge.y, vEdge.w - vEdge.y);
          vec4 w = 1.0 - clamp(dEdge / r, 0.0, 1.0);
          w *= w;
          vec3 bend = vBT * (w.y - w.x) + vBB * (w.w - w.z);
          normal = normalize(normal + bend * 1.25);
        }`);
  };
  if (pom) {
    const bevel = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => { bevel(sh); pomCompile(sh, m); };
  }
  m.customProgramCacheKey = () => 'bevel' + (pom ? 'pom' + pom.steps : '');
  return m;
}

export class World {
  constructor(mapId, quality = 'high', withNav = true) {
    this.mapId = mapId;
    this.def = buildMap(mapId);
    this.group = new THREE.Group();
    this.col = new CollisionWorld();
    this.col.bounds = { ...this.def.bounds, minY: -10, maxY: 60 };
    this.col.killY = this.def.killY;
    this.quality = quality;
    this.disposables = [];
    prepareCars(this);
    prepareCrates(this);
    for (const b of this.def.boxes) if (b.collide) this.col.add(b.min, b.max, b.mat);
    this.buildMeshes();
    buildCars(this);
    this.crateCount = buildCrates(this);
    this.facadeCount = buildFacades(this);
    this.houseCount = buildHouses(this);
    placeDecor(this);
    this.buildSky();
    this.buildLights();
    if (withNav) {
      const t0 = performance.now();
      this.nav = new NavGrid(this.col, this.def.bounds, this.def.killY);
      this.navTime = performance.now() - t0;
    }
    buildDetails(this);
  }

  buildMeshes() {
    const groups = new Map();
    let s = 99;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (const b of this.def.boxes) {
      if (!b.visual) continue;
      const key = b.mat + (b.shadow ? '|s' : '|n');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }
    // spatial hash of visual boxes for the shared-edge test
    const CELL = 4, hash = new Map();
    for (const b of this.def.boxes) {
      if (!b.visual) continue;
      for (let x = Math.floor(b.min[0] / CELL); x <= Math.floor(b.max[0] / CELL); x++) for (let z = Math.floor(b.min[2] / CELL); z <= Math.floor(b.max[2] / CELL); z++) {
        const k = x * 73856093 ^ z * 19349663;
        if (!hash.has(k)) hash.set(k, []);
        hash.get(k).push(b);
      }
    }
    // real rounded geometry instead of sharp boxes: every visual box becomes a rounded solid (edge radius per
    // material: soft plaster/adobe/sandbags/rock get big organic radii, steel and wood stay crisp) and soft
    // materials are subdivided and gently displaced with noise so walls, dunes and rocks are not dead flat.
    const hiQ = this.quality === 'high' || this.quality === 'ultra';
    const covered = (b, p) => {
      const list = hash.get(Math.floor(p[0] / CELL) * 73856093 ^ Math.floor(p[2] / CELL) * 19349663);
      if (!list) return false;
      for (const o of list) if (o !== b && p[0] >= o.min[0] && p[0] <= o.max[0] && p[1] >= o.min[1] && p[1] <= o.max[1] && p[2] >= o.min[2] && p[2] <= o.max[2]) return true;
      return false;
    };
    for (const [key, boxes] of groups) {
      const [mat, sh] = key.split('|');
      const tile = materialTile(mat);
      const off = materialOffset(mat) ? 0.5 : 0;
      const shape = roundSpec(mat);
      const P = [], N = [], UV = [], CO = [], I = [];
      for (const b of boxes) {
        const mn = b.min, mx = b.max, y0 = mn[1];
        const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
        const tint = 0.96 + rnd() * 0.04;
        const r = Math.min(shape.r, Math.min(ext[0], ext[1], ext[2]) * (shape.rf || 0.3));
        // sides attached to a neighbour (or resting on the ground) stay square so joined pieces read as one wall
        const sLo = [0, 0, 0], sHi = [0, 0, 0];
        for (let ax = 0; ax < 3; ax++) for (const hi of [0, 1]) {
          let att = ax === 1 && !hi && y0 <= 0.001;
          if (!att && r > 0) {
            const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3;
            for (const [f1, f2] of [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.15], [0.5, 0.85]]) {
              const q = [0, 0, 0];
              q[ax] = hi ? mx[ax] + 0.03 : mn[ax] - 0.03; q[o1] = mn[o1] + ext[o1] * f1; q[o2] = mn[o2] + ext[o2] * f2;
              if (covered(b, q)) { att = true; break; }
            }
          }
          (hi ? sHi : sLo)[ax] = att ? 0 : r;
        }
        const inLo = [mn[0] + sLo[0], mn[1] + sLo[1], mn[2] + sLo[2]], inHi = [mx[0] - sHi[0], mx[1] - sHi[1], mx[2] - sHi[2]];
        const amp = hiQ ? shape.amp : shape.amp * 0.5, seg = amp > 0 ? (hiQ ? shape.seg : shape.seg * 2) : 1e9;
        for (const [nrm, corners] of boxFaces(mn, mx)) {
          if (nrm[1] === -1 && y0 <= 0.001) continue;
          const [c0, c1, , c3] = corners;
          const FW = Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]), FH = Math.hypot(c3[0] - c0[0], c3[1] - c0[1], c3[2] - c0[2]);
          if (FW < 1e-5 || FH < 1e-5) continue;
          const T = [(c1[0] - c0[0]) / FW, (c1[1] - c0[1]) / FW, (c1[2] - c0[2]) / FW], V = [(c3[0] - c0[0]) / FH, (c3[1] - c0[1]) / FH, (c3[2] - c0[2]) / FH];
          const ta = T[0] ? 0 : T[1] ? 1 : 2, va = V[0] ? 0 : V[1] ? 1 : 2;
          const us = breaks(FW, T[ta] > 0 ? sLo[ta] : sHi[ta], T[ta] > 0 ? sHi[ta] : sLo[ta], seg);
          const vs = breaks(FH, V[va] > 0 ? sLo[va] : sHi[va], V[va] > 0 ? sHi[va] : sLo[va], seg);
          const base = P.length / 3, nu = us.length;
          for (const v of vs) for (const u of us) {
            const p = [c0[0] + T[0] * u + V[0] * v, c0[1] + T[1] * u + V[1] * v, c0[2] + T[2] * u + V[2] * v];
            const q = [Math.min(Math.max(p[0], inLo[0]), inHi[0]), Math.min(Math.max(p[1], inLo[1]), inHi[1]), Math.min(Math.max(p[2], inLo[2]), inHi[2])];
            let d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
            const dl = Math.hypot(d[0], d[1], d[2]);
            let pos = p, n = nrm;
            if (dl > 1e-6) { n = [d[0] / dl, d[1] / dl, d[2] / dl]; pos = [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r]; }
            if (amp > 0) {
              // keep the displacement off the ground line and inside the collision box on walkable tops
              const k = amp * (pos[1] - y0 < 0.3 && y0 <= 0.001 ? Math.max(0, (pos[1] - y0) / 0.3) : 1) * (n[1] > 0.5 ? 0.5 : 1);
              const h = (fbm(pos[0] * shape.f, pos[1] * shape.f, pos[2] * shape.f) - 0.5) * 2 * k - (n[1] > 0.5 ? k * 0.5 : 0);
              pos = [pos[0] + n[0] * h, pos[1] + n[1] * h, pos[2] + n[2] * h];
            }
            P.push(pos[0], pos[1], pos[2]); N.push(n[0], n[1], n[2]);
            let uu, ww;
            if (nrm[0] !== 0) { uu = p[2] * nrm[0]; ww = p[1]; }
            else if (nrm[1] !== 0) { uu = p[0]; ww = -p[2]; }
            else { uu = -p[0] * nrm[2]; ww = p[1]; }
            if (nrm[1] === 0) ww = p[1] - y0 + (y0 % tile);
            UV.push(uu / tile + off, ww / tile + off);
            let shadeF = nrm[1] === 1 ? 1 : nrm[1] === -1 ? 0.7 : 0.97;
            if (nrm[1] === 0 && y0 < 0.05 && ext[1] > 0.25) shadeF *= 0.82 + 0.18 * Math.min(1, (p[1] - y0) / 0.35);
            CO.push(tint * shadeF, tint * shadeF, tint * shadeF);
          }
          for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < nu - 1; i++) {
            const a0 = base + j * nu + i;
            I.push(a0, a0 + 1, a0 + nu + 1, a0, a0 + nu + 1, a0 + nu);
          }
        }
      }
      const nv = P.length / 3;
      const edge = new Float32Array(nv * 4).fill(50), tan = new Float32Array(nv * 3), bit = new Float32Array(nv * 3);
      for (let i = 0; i < nv; i++) { edge[i * 4 + 2] = edge[i * 4 + 3] = 100; tan[i * 3] = 1; bit[i * 3 + 1] = 1; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3));
      g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4));
      g.setAttribute('aTan', new THREE.BufferAttribute(tan, 3));
      g.setAttribute('aBit', new THREE.BufferAttribute(bit, 3));
      g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
      g.computeBoundingSphere();
      let material = getMaterial(mat);
      if (material.isMeshStandardMaterial && !material.transparent && this.quality !== 'low') {
        if (!this.bevelMats) this.bevelMats = new Map();
        if (!this.bevelMats.has(mat)) { const bm = bevelMaterial(material); this.bevelMats.set(mat, bm); this.disposables.push(bm); }
        material = this.bevelMats.get(mat);
      }
      const mesh = new THREE.Mesh(g, material);
      // floors and polished surfaces get screen-space reflections on ULTRA
      if (/^(asphalt|concreteFloor|floorTile|tile|helipad|roof|metal|panel|darkpanel|glassDark|carRed|carBlue|carWhite|carYellow|busBody|server)$/.test(mat)) mesh.userData.reflective = true;
      mesh.castShadow = sh === 's' && this.quality !== 'low';
      mesh.receiveShadow = this.quality !== 'low';
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.disposables.push(g);
    }
  }

  buildSky() {
    const th = this.def.theme;
    const top = new THREE.Color(th.sky[0]), hor = new THREE.Color(th.sky[1]);
    const sunDir = new THREE.Vector3(...th.sun).normalize();
    this.sunDir = sunDir;
    this.physicalSky = !th.night && this.quality !== 'low';
    if (this.physicalSky) {
      // physically based atmosphere (Preetham) with animated clouds
      const sky = makeSky();
      sky.scale.setScalar(1500);
      const u = sky.material.uniforms;
      u.turbidity.value = th.turbidity ?? (th.sunset ? 6 : 2.6);
      u.rayleigh.value = th.rayleigh ?? (th.sunset ? 2.2 : 1.4);
      u.mieCoefficient.value = th.sunset ? 0.006 : 0.004;
      u.mieDirectionalG.value = 0.82;
      u.sunPosition.value.copy(sunDir);
      u.cloudCoverage.value = th.clouds ?? 0.38;
      u.cloudDensity.value = 0.55;
      u.cloudElevation.value = 0.55;
      sky.frustumCulled = false;
      sky.renderOrder = -1;
      this.sky = sky;
      this.group.add(sky);
      this.disposables.push(sky.geometry, sky.material);
    } else {
      const geo = new THREE.SphereGeometry(600, 32, 16);
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: top }, hor: { value: hor }, sun: { value: sunDir }, sunCol: { value: new THREE.Color(th.sunColor) }, night: { value: th.night ? 1 : 0 } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
        fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform vec3 sunCol; uniform float night; varying vec3 vP;
          void main(){ float h = max(vP.y, 0.0); vec3 c = mix(hor, top, pow(h, 0.55));
            if (vP.y < 0.0) c = hor * (1.0 + vP.y * 0.6);
            float s = max(dot(vP, sun), 0.0);
            c += sunCol * (pow(s, 600.0) * (1.0 - night) * 2.0 + pow(s, 8.0) * 0.25 + pow(s, 64.0) * 0.4 * night);
            gl_FragColor = vec4(c, 1.0); }`,
      });
      const sky = new THREE.Mesh(geo, mat);
      sky.frustumCulled = false;
      sky.renderOrder = -1;
      this.sky = sky;
      this.group.add(sky);
      this.disposables.push(geo, mat);
    }
    if (th.stars) {
      const n = 1500, p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 0.9 + 0.1, Math.random() * 2 - 1).normalize().multiplyScalar(550);
        p.set([v.x, v.y, v.z], i * 3);
      }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
      const sm = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 });
      const stars = new THREE.Points(sg, sm); stars.frustumCulled = false;
      this.group.add(stars); this.disposables.push(sg, sm);
    }
    // exponential fog reads more like real atmosphere than a linear ramp; colour refined in initEnvironment
    this.fog = this.quality === 'low' ? new THREE.Fog(hor, th.fog[0], th.fog[1]) : new THREE.FogExp2(hor, (th.haze ?? 0.6) / th.fog[1]);
    this.background = hor;
  }

  // Needs the renderer: image based lighting from the sky and a fog colour matched to the horizon.
  initEnvironment(renderer) {
    if (this.envMap || this.quality === 'low') return;
    const th = this.def.theme;
    const envScene = new THREE.Scene();
    let skyCopy;
    if (this.physicalSky) {
      skyCopy = makeSky();
      for (const k of Object.keys(this.sky.material.uniforms)) skyCopy.material.uniforms[k].value = this.sky.material.uniforms[k].value;
      skyCopy.material.uniforms.skyScale.value = 1;
      skyCopy.material.uniforms.sunPosition.value = this.sunDir.clone();
      skyCopy.material.uniforms.showSunDisc.value = 0;
      skyCopy.scale.setScalar(50);
    } else {
      skyCopy = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.sky.material);
    }
    envScene.add(skyCopy);
    // ground bounce below the horizon
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(th.hemi[1]).multiplyScalar(th.night ? 0.15 : 0.55) }));
    ground.position.y = -2;
    envScene.add(ground);
    // measure the average sky radiance around the horizon, normalise the sky to the scene's light level
    if (this.physicalSky) {
      try {
        const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.FloatType });
        const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
        const buf = new Float32Array(16 * 16 * 4);
        const acc = new THREE.Vector3(); let n = 0;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          cam.position.set(0, 0, 0); cam.lookAt(Math.cos(a), 0.05, Math.sin(a)); cam.updateMatrixWorld();
          renderer.setRenderTarget(rt); renderer.render(envScene, cam);
          renderer.readRenderTargetPixels(rt, 0, 0, 16, 16, buf);
          for (let y = 6; y < 11; y++) for (let x = 0; x < 16; x++) { const o = (y * 16 + x) * 4; if (isFinite(buf[o])) { acc.x += buf[o]; acc.y += buf[o + 1]; acc.z += buf[o + 2]; n++; } }
        }
        renderer.setRenderTarget(null);
        rt.dispose();
        if (n) {
          acc.multiplyScalar(1 / n);
          const lum = acc.x * 0.2126 + acc.y * 0.7152 + acc.z * 0.0722;
          const target = th.sunset ? 0.55 : 0.8;
          const k = lum > 1e-5 ? target / lum : 1;
          this.sky.material.uniforms.skyScale.value = k;
          skyCopy.material.uniforms.skyScale.value = k;
          // aerial perspective: blue-tinted, slightly richer than the measured horizon (no grey veil)
          const f = new THREE.Color().setRGB(acc.x * k, acc.y * k, acc.z * k, THREE.LinearSRGBColorSpace);
          const hsl = f.getHSL({});
          f.setHSL(hsl.h, Math.min(1, hsl.s * 1.35 + 0.05), hsl.l * 0.92);
          this.fog.color.copy(f);
          this.background = this.fog.color;
        }
      } catch (e) { /* keep theme fog colour */ }
    }
    this.envIntensity = th.night ? 0.6 : th.indoor ? 0.5 : 0.85;
    const pm = new THREE.PMREMGenerator(renderer);
    this.envMap = pm.fromScene(envScene, 0.03, 0.1, 200).texture;
    pm.dispose();
    // real reflections: capture the map itself (buildings, roofs, streets lit by the sun) into the environment,
    // so glass, cars, puddles and weapons mirror the surroundings instead of only the sky
    if (!MOBILE && (this.quality === 'high' || this.quality === 'ultra') && !th.indoor) {
      try {
        const b = this.def.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
        let y = 6;
        while (y < 30 && this.col.overlaps(cx, y, cz, 0.5, 1)) y += 2;
        const rt = new THREE.WebGLCubeRenderTarget(this.quality === 'ultra' ? 256 : 128, { type: THREE.HalfFloatType });
        const cc = new THREE.CubeCamera(0.3, 2500, rt);
        cc.position.set(cx, y, cz);
        const parent = this.group.parent, cap = new THREE.Scene();
        cap.add(this.group);
        cap.environment = this.envMap; cap.environmentIntensity = this.envIntensity; cap.fog = this.fog; cap.background = this.background;
        cc.update(renderer, cap);
        if (parent) parent.add(this.group); else cap.remove(this.group);
        const pm2 = new THREE.PMREMGenerator(renderer);
        const env = pm2.fromCubemap(rt.texture).texture;
        pm2.dispose(); rt.dispose();
        this.envMap.dispose();
        this.envMap = env;
        this.envCaptured = true;
      } catch (e) { console.warn('environment capture skipped', e); }
    }
    skyCopy.geometry.dispose();
    if (this.physicalSky) skyCopy.material.dispose();
    ground.geometry.dispose(); ground.material.dispose();
  }

  update(dt, focus) {
    if (this.physicalSky) this.sky.material.uniforms.time.value += dt;
    updateDetails(dt);
    if (focus && this.followShadow) {
      // tablets: redraw the shadow map every second frame (it is the most expensive pass after the scene)
      if (MOBILE && this.sun) {
        this.shadowTick = (this.shadowTick || 0) ^ 1;
        this.sun.shadow.autoUpdate = false;
        if (this.shadowTick) { this.updateShadow(focus); this.sun.shadow.needsUpdate = true; }
      } else this.updateShadow(focus);
    }
  }

  // keep a tight, texel-snapped shadow frustum around the viewer for crisp shadows
  updateShadow(p) {
    const s = this.sun, d = this.sunDir, E = this.shadowExt;
    const tex = (2 * E) / this.shadowSize;
    const u = _u.crossVectors(d, _up).normalize(), v = _w.crossVectors(u, d).normalize();
    const pu = Math.round((p.x * u.x + p.y * u.y + p.z * u.z) / tex) * tex;
    const pv = Math.round((p.x * v.x + p.y * v.y + p.z * v.z) / tex) * tex;
    const pd = p.x * d.x + p.y * d.y + p.z * d.z;
    const c = _c.set(0, 0, 0).addScaledVector(u, pu).addScaledVector(v, pv).addScaledVector(d, pd);
    s.target.position.copy(c);
    s.position.copy(c).addScaledVector(d, 150);
    s.target.updateMatrixWorld();
  }

  buildLights() {
    const th = this.def.theme, b = this.def.bounds;
    const ibl = this.quality !== 'low';
    // with image based lighting the hemisphere light only adds a little coloured fill
    const hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemiI * (ibl ? (th.indoor ? 0.95 : 0.36) : 1));
    // ceilings and undersides only see light bounced off the ground: brighter bounce so rooms are not black
    if (ibl && !th.night) hemi.groundColor.multiplyScalar(1.7);
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(th.sunColor, th.sunI * (ibl && !th.night ? 1.3 : 1));
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 4;
    sun.position.set(cx + this.sunDir.x * 80, this.sunDir.y * 80 + 10, cz + this.sunDir.z * 80);
    sun.target.position.set(cx, 0, cz);
    this.followShadow = false;
    if (this.quality !== 'low') {
      sun.castShadow = true;
      const c = sun.shadow.camera;
      if (this.quality === 'ultra' || this.quality === 'high') {
        this.followShadow = true;
        this.shadowExt = this.quality === 'ultra' ? 42 : 36;
        this.shadowSize = this.quality === 'ultra' && !MOBILE ? 4096 : 2048;
        c.left = -this.shadowExt; c.right = this.shadowExt; c.top = this.shadowExt; c.bottom = -this.shadowExt; c.near = 1; c.far = 320;
        sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.025;
      } else {
        this.shadowSize = 2048;
        c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 1; c.far = 220;
        sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
      }
      sun.shadow.mapSize.set(this.shadowSize, this.shadowSize);
      sun.shadow.radius = 2.5;
    }
    this.group.add(sun, sun.target);
    this.sun = sun;
    // every point light is evaluated for every lit pixel: keep tablets to a few
    const maxLights = this.quality === 'low' ? 2 : MOBILE ? 3 : 8;
    for (const l of this.def.lights.slice(0, maxLights)) {
      const pl = new THREE.PointLight(l.color, l.intensity, l.dist, 1.6);
      pl.position.set(l.x, l.y, l.z);
      this.group.add(pl);
    }
  }

  // pick a spawn point for a team (or any) that is far from enemies and out of their sight
  pickSpawn(team, enemies) {
    let list;
    if (team === 'A' || team === 'B') list = this.def.spawns[team];
    else list = [...this.def.spawns.A, ...this.def.spawns.B, ...this.ffaSpawns()];
    let best = null, bestScore = -Infinity;
    for (const sp of list) {
      let score = Math.random() * 4;
      let minD = Infinity;
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - sp.x, e.pos.z - sp.z);
        minD = Math.min(minD, d);
        if (d < 30 && this.col.lineOfSight({ x: sp.x, y: sp.y + 1.6, z: sp.z }, { x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z })) score -= 25;
      }
      if (minD < Infinity) score += Math.min(minD, 40);
      // avoid spawning inside each other
      if (this.col.overlaps(sp.x, sp.y + 0.05, sp.z, 0.4, 1.7)) score -= 100;
      if (score > bestScore) { bestScore = score; best = sp; }
    }
    return best;
  }

  ffaSpawns() {
    if (this._ffa) return this._ffa;
    // extra spawns spread across the navmesh
    const out = [];
    const nodes = this.nav.mainNodes;
    for (let i = 0; i < 24 && nodes.length; i++) {
      const n = nodes[Math.floor((i + 0.5) / 24 * nodes.length * 0.999 + Math.random() * 3) % nodes.length];
      if (n.cover < 1) continue;
      out.push({ x: n.x, y: n.y, z: n.z, yaw: Math.random() * Math.PI * 2 });
    }
    this._ffa = out;
    return out;
  }

  dispose() {
    if (this.envMap) this.envMap.dispose();
    for (const d of this.disposables) d.dispose();
    this.group.clear();
  }
}
