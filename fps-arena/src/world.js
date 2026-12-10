// Builds a playable world (meshes, collision, navigation, sky, lights) from a map description.
import * as THREE from 'three';
import { CollisionWorld } from './collision.js';
import { NavGrid } from './nav.js';
import { buildMap } from './maps.js';
import { getMaterial, materialTile, materialOffset } from './textures.js';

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
    for (const b of this.def.boxes) if (b.collide) this.col.add(b.min, b.max, b.mat);
    this.buildMeshes();
    this.buildSky();
    this.buildLights();
    if (withNav) {
      const t0 = performance.now();
      this.nav = new NavGrid(this.col, this.def.bounds, this.def.killY);
      this.navTime = performance.now() - t0;
    }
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
    for (const [key, boxes] of groups) {
      const [mat, sh] = key.split('|');
      const tile = materialTile(mat);
      const off = materialOffset(mat) ? 0.5 : 0;
      const n = boxes.length * 24;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), colr = new Float32Array(n * 3);
      const idx = new Uint32Array(boxes.length * 36);
      let v = 0, ii = 0;
      for (const b of boxes) {
        const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
        const tint = 0.9 + rnd() * 0.14;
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
          for (const c of corners) {
            pos[v * 3] = c[0]; pos[v * 3 + 1] = c[1]; pos[v * 3 + 2] = c[2];
            nor[v * 3] = nrm[0]; nor[v * 3 + 1] = nrm[1]; nor[v * 3 + 2] = nrm[2];
            let u, w;
            if (nrm[0] !== 0) { u = c[2] * nrm[0]; w = c[1]; }
            else if (nrm[1] !== 0) { u = c[0]; w = -c[2]; }
            else { u = -c[0] * nrm[2]; w = c[1]; }
            // vertical faces: anchor V at box bottom so patterns line up with edges
            if (nrm[1] === 0) w = c[1] - y0 + (y0 % tile);
            uv[v * 2] = u / tile + off; uv[v * 2 + 1] = w / tile + off;
            const shadeF = nrm[1] === 1 ? 1 : nrm[1] === -1 ? 0.7 : 0.94;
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
      g.setIndex(new THREE.BufferAttribute(idx.subarray(0, ii), 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, getMaterial(mat));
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
    this.fog = new THREE.Fog(hor, th.fog[0], th.fog[1]);
    this.background = hor;
  }

  buildLights() {
    const th = this.def.theme, b = this.def.bounds;
    const hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemiI);
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(th.sunColor, th.sunI);
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 4;
    sun.position.set(cx + this.sunDir.x * 80, this.sunDir.y * 80 + 10, cz + this.sunDir.z * 80);
    sun.target.position.set(cx, 0, cz);
    if (this.quality !== 'low') {
      sun.castShadow = true;
      const sz = this.quality === 'high' ? 4096 : 2048;
      sun.shadow.mapSize.set(sz, sz);
      const c = sun.shadow.camera;
      c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 1; c.far = 220;
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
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
    for (const d of this.disposables) d.dispose();
    this.group.clear();
  }
}
