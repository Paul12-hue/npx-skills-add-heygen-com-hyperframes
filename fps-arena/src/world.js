// Builds a playable world (meshes, collision, navigation, sky, lights) from a map description.
import * as THREE from 'three';
import { CollisionWorld } from './collision.js';
import { NavGrid } from './nav.js';
import { buildDetails, updateDetails } from './details.js';
import { buildMap } from './maps.js';
import { placeDecor } from './decor.js';
import { prepareCars, buildCars } from './cars.js';
import { buildFacades } from './facade.js';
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
    .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * skyScale, 1.0 );');
  return sky;
}

const _u = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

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
    for (const b of this.def.boxes) if (b.collide) this.col.add(b.min, b.max, b.mat);
    this.buildMeshes();
    buildCars(this);
    this.facadeCount = buildFacades(this);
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
    const shared = (b, nrm, p) => {
      const list = hash.get(Math.floor(p[0] / CELL) * 73856093 ^ Math.floor(p[2] / CELL) * 19349663);
      if (!list) return false;
      const ax = nrm[0] !== 0 ? 0 : nrm[1] !== 0 ? 1 : 2, sgn = nrm[ax];
      const f = sgn > 0 ? b.max[ax] : b.min[ax];
      for (const o of list) {
        if (o === b) continue;
        if (p[0] < o.min[0] || p[0] > o.max[0] || p[1] < o.min[1] || p[1] > o.max[1] || p[2] < o.min[2] || p[2] > o.max[2]) continue;
        if (Math.abs((sgn > 0 ? o.max[ax] : o.min[ax]) - f) < 0.003) return true;
      }
      return false;
    };
    for (const [key, boxes] of groups) {
      const [mat, sh] = key.split('|');
      const tile = materialTile(mat);
      const off = materialOffset(mat) ? 0.5 : 0;
      const n = boxes.length * 24;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), colr = new Float32Array(n * 3);
      const edge = new Float32Array(n * 4), tan = new Float32Array(n * 3), bit = new Float32Array(n * 3); // bevel data
      const idx = new Uint32Array(boxes.length * 36);
      let v = 0, ii = 0;
      for (const b of boxes) {
        const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
        const tint = 0.96 + rnd() * 0.04;
        const faces = [
          // normal, 4 corners
          [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
          [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
          [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
          [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
          [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
          [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
        ];
        for (const [nrm, corners] of faces) {
          // skip bottom faces resting on the ground
          if (nrm[1] === -1 && y0 <= 0.001) continue;
          // face frame for the bevel shader: corner 0->1 is the U axis, 1->2 the V axis
          const [c0, c1, c2] = corners;
          const FW = Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]), FH = Math.hypot(c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]);
          const T = [(c1[0] - c0[0]) / FW, (c1[1] - c0[1]) / FW, (c1[2] - c0[2]) / FW], Bv = [(c2[0] - c1[0]) / FH, (c2[1] - c1[1]) / FH, (c2[2] - c1[2]) / FH];
          const fuv = [[0, 0], [FW, 0], [FW, FH], [0, FH]];
          // edges that continue into a neighbouring coplanar box get no bevel (no seams on walls built from pieces)
          const sh = (ea, eb, dir) => shared(b, nrm, [(ea[0] + eb[0]) / 2 + dir[0] * 0.03 - nrm[0] * 0.02, (ea[1] + eb[1]) / 2 + dir[1] * 0.03 - nrm[1] * 0.02, (ea[2] + eb[2]) / 2 + dir[2] * 0.03 - nrm[2] * 0.02]) ? 6 : 0;
          const sL = sh(corners[0], corners[3], [-T[0], -T[1], -T[2]]), sR = sh(corners[1], corners[2], T);
          const sB = sh(corners[0], corners[1], [-Bv[0], -Bv[1], -Bv[2]]), sT = sh(corners[3], corners[2], Bv);
          let ci = 0;
          for (const c of corners) {
            edge[v * 4] = fuv[ci][0] + sL; edge[v * 4 + 1] = fuv[ci][1] + sB; edge[v * 4 + 2] = FW + sL + sR; edge[v * 4 + 3] = FH + sB + sT; ci++;
            tan[v * 3] = T[0]; tan[v * 3 + 1] = T[1]; tan[v * 3 + 2] = T[2];
            bit[v * 3] = Bv[0]; bit[v * 3 + 1] = Bv[1]; bit[v * 3 + 2] = Bv[2];
            pos[v * 3] = c[0]; pos[v * 3 + 1] = c[1]; pos[v * 3 + 2] = c[2];
            nor[v * 3] = nrm[0]; nor[v * 3 + 1] = nrm[1]; nor[v * 3 + 2] = nrm[2];
            let u, w;
            if (nrm[0] !== 0) { u = c[2] * nrm[0]; w = c[1]; }
            else if (nrm[1] !== 0) { u = c[0]; w = -c[2]; }
            else { u = -c[0] * nrm[2]; w = c[1]; }
            // vertical faces: anchor V at box bottom so patterns line up with edges
            if (nrm[1] === 0) w = c[1] - y0 + (y0 % tile);
            uv[v * 2] = u / tile + off; uv[v * 2 + 1] = w / tile + off;
            let shadeF = nrm[1] === 1 ? 1 : nrm[1] === -1 ? 0.7 : 0.97;
            // grime / contact darkening toward the bottom of walls
            if (nrm[1] === 0 && c[1] === y0 && y0 < 0.05 && y1 - y0 > 0.25) shadeF *= 0.82;
            colr[v * 3] = colr[v * 3 + 1] = colr[v * 3 + 2] = tint * shadeF;
            v++;
          }
          const a = v - 4;
          idx[ii++] = a; idx[ii++] = a + 1; idx[ii++] = a + 2; idx[ii++] = a; idx[ii++] = a + 2; idx[ii++] = a + 3;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv.subarray(0, v * 2), 2));
      g.setAttribute('color', new THREE.BufferAttribute(colr.subarray(0, v * 3), 3));
      g.setAttribute('aEdge', new THREE.BufferAttribute(edge.subarray(0, v * 4), 4));
      g.setAttribute('aTan', new THREE.BufferAttribute(tan.subarray(0, v * 3), 3));
      g.setAttribute('aBit', new THREE.BufferAttribute(bit.subarray(0, v * 3), 3));
      g.setIndex(new THREE.BufferAttribute(idx.subarray(0, ii), 1));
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
    this.fog = this.quality === 'low' ? new THREE.Fog(hor, th.fog[0], th.fog[1]) : new THREE.FogExp2(hor, 1.45 / th.fog[1]);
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
          this.fog.color.setRGB(acc.x * k, acc.y * k, acc.z * k, THREE.LinearSRGBColorSpace);
          this.background = this.fog.color;
        }
      } catch (e) { /* keep theme fog colour */ }
    }
    const pm = new THREE.PMREMGenerator(renderer);
    this.envMap = pm.fromScene(envScene, 0.03, 0.1, 200).texture;
    pm.dispose();
    this.envIntensity = th.night ? 0.6 : th.indoor ? 0.5 : 0.85;
    skyCopy.geometry.dispose();
    if (this.physicalSky) skyCopy.material.dispose();
    ground.geometry.dispose(); ground.material.dispose();
  }

  update(dt, focus) {
    if (this.physicalSky) this.sky.material.uniforms.time.value += dt;
    updateDetails(dt);
    if (focus && this.followShadow) this.updateShadow(focus);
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
    const hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemiI * (ibl ? (th.indoor ? 0.95 : 0.42) : 1));
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(th.sunColor, th.sunI * (ibl && !th.night ? 1.12 : 1));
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
        this.shadowSize = this.quality === 'ultra' ? 4096 : 2048;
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
    const maxLights = this.quality === 'low' ? 2 : 8;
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
