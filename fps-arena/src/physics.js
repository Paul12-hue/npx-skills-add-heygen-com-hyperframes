// Rigid-body physics (cannon-es): static level geometry, dynamic props, ragdolls, shell casings and grenades.
// Real units: metres, kilograms, seconds, g = 9.81 m/s².
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { audio } from './audio.js';
import { getMaterial } from './textures.js';
import { Assets, PROP_MODELS } from './assets.js';

const G_STATIC = 1, G_PROP = 2, G_RAG = 4, G_SMALL = 8;
const STEP = 1 / 90;

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1);
const _cv = new CANNON.Vec3(), _cv2 = new CANNON.Vec3();
const toC = (v, out = new CANNON.Vec3()) => out.set(v.x, v.y, v.z);

// deterministic random per map so props sit in the same places every match
function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }

// ------------------------------------------------------------------ prop catalogue
// mass in kg (roughly real), hp: bullets needed to destroy (explosive barrels only), kind: impact sound/effect
const PROPS = {
  barrel: { mass: 28, kind: 'metal', r: 0.29, h: 0.88 },
  barrelRed: { mass: 30, kind: 'metal', r: 0.29, h: 0.88, explosive: 70, blast: 'big', debris: 'barrel', burn: 1.4 },
  crate: { mass: 22, kind: 'wood', w: 0.7, h: 0.7, d: 0.7 },
  cardboard: { mass: 1.6, kind: 'cardboard', w: 0.55, h: 0.4, d: 0.45, soft: true },
  cardboardS: { mass: 0.9, kind: 'cardboard', w: 0.4, h: 0.3, d: 0.34, soft: true },
  cone: { mass: 1.2, kind: 'plastic', r: 0.17, h: 0.55, soft: true },
  bin: { mass: 7, kind: 'plastic', r: 0.26, h: 0.78 },
  can: { mass: 0.25, kind: 'metal', r: 0.034, h: 0.12, soft: true },
  bucket: { mass: 1.0, kind: 'plastic', r: 0.15, h: 0.3, soft: true },
  techbox: { mass: 9, kind: 'metal', w: 0.6, h: 0.32, d: 0.42 },
  // scanned-only props (dimensions come from the model)
  jerrycan: { mass: 9, kind: 'metal', w: 0.35, h: 0.46, d: 0.17, scanOnly: true, explosive: 45, blast: 'fuel', debris: 'can', burn: 1.8 },
  tyre: { mass: 9, kind: 'plastic', r: 0.3, h: 0.17, scanOnly: true },
  propane: { mass: 14, kind: 'metal', r: 0.17, h: 0.55, scanOnly: true, explosive: 35, blast: 'big', debris: 'tank', burn: 1.1, vent: true },
  pcrate: { mass: 1.4, kind: 'plastic', w: 0.3, h: 0.26, d: 0.41, soft: true, scanOnly: true },
  trashbag: { mass: 3, kind: 'cardboard', w: 0.5, h: 0.55, d: 0.45, soft: true, scanOnly: true },
  ammo: { mass: 4, kind: 'metal', w: 0.09, h: 0.18, d: 0.26, scanOnly: true },
};
// bring physics shapes in line with the scanned models' real dimensions
function syncPropDims() {
  for (const [type, spec] of Object.entries(PROP_MODELS)) {
    const P = PROPS[type];
    if (!P || !Assets.hasModel(spec.id)) continue;
    if (!spec.size) { const inst = Assets.instance(spec, true); if (!inst) continue; spec.size = inst.size.clone(); }
    const z = spec.size;
    if (P.r !== undefined) { P.r = (z.x + z.z) / 4; P.h = z.y; } else { P.w = z.x; P.h = z.y; P.d = z.z; }
    P.scanned = true;
  }
}
const THEMES = {
  urban: [['barrels', 2], ['cones', 3], ['bins', 2], ['boxes', 2], ['cans', 2], ['trash', 2], ['tyres', 1], ['pcrates', 1]],
  warehouse: [['boxes', 4], ['crates', 3], ['barrels', 3], ['cans', 1], ['jerrycans', 2], ['propane', 1], ['pcrates', 2]],
  town: [['bins', 2], ['boxes', 2], ['cones', 1], ['cans', 2], ['buckets', 1], ['trash', 2], ['pcrates', 1]],
  desert: [['barrels', 4], ['crates', 3], ['boxes', 1], ['buckets', 1], ['jerrycans', 2], ['tyres', 2], ['ammo', 2]],
  facility: [['techboxes', 3], ['boxes', 2], ['cans', 2], ['barrels', 1], ['cones', 1], ['propane', 1], ['pcrates', 1]],
  rooftops: [['barrels', 2], ['cones', 2], ['boxes', 2], ['buckets', 1], ['cans', 1], ['propane', 1], ['tyres', 1], ['trash', 1]],
};

export class Physics {
  constructor(game, quality) {
    this.game = game;
    this.quality = quality;
    const w = this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: true });
    w.broadphase = new CANNON.SAPBroadphase(w);
    w.solver.iterations = 10;
    w.defaultContactMaterial.friction = 0.55;
    w.defaultContactMaterial.restitution = 0.12;
    w.defaultContactMaterial.contactEquationStiffness = 5e7;
    w.defaultContactMaterial.contactEquationRelaxation = 4;
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.props = [];
    this.ragdolls = [];
    this.casings = [];
    this.pending = [];
    this.geos = new Map();
    this.mats = new Map();
    this.acc = 0;
    this.buildStatic(game.world);
    syncPropDims();
    this.spawnProps(game.world);
    this.initCasings(quality === 'low' ? 0 : quality === 'medium' ? 16 : 36);
  }

  // ---------------------------------------------------------------- level geometry (static, chunked for the broadphase)
  buildStatic(world) {
    const CH = 20, chunks = new Map();
    for (const b of world.def.boxes) {
      if (!b.collide) continue;
      const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2, cz = (b.min[2] + b.max[2]) / 2;
      const k = Math.floor(cx / CH) + ',' + Math.floor(cz / CH);
      let body = chunks.get(k);
      if (!body) { body = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC, collisionFilterGroup: G_STATIC, collisionFilterMask: G_PROP | G_RAG | G_SMALL }); chunks.set(k, body); }
      const hx = (b.max[0] - b.min[0]) / 2, hy = (b.max[1] - b.min[1]) / 2, hz = (b.max[2] - b.min[2]) / 2;
      if (hx < 0.005 || hy < 0.005 || hz < 0.005) continue;
      body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), new CANNON.Vec3(cx, cy, cz));
    }
    for (const body of chunks.values()) if (body.shapes.length) this.world.addBody(body);
  }

  geo(key, make) { if (!this.geos.has(key)) this.geos.set(key, make()); return this.geos.get(key); }
  mat(key, make) { if (!this.mats.has(key)) this.mats.set(key, make()); return this.mats.get(key); }

  // ---------------------------------------------------------------- props
  makePropMesh(type) {
    const g = new THREE.Group();
    const P = PROPS[type];
    const add = (geo, mat, y = 0, x = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    // photo-scanned model where available
    const spec = PROP_MODELS[type];
    const inst = spec && P.scanned ? Assets.instance(spec, true) : null;
    if (inst) { g.add(inst.obj); return g; }
    const std = (k, o) => this.mat(k, () => new THREE.MeshStandardMaterial(o));
    switch (type) {
      case 'barrel': case 'barrelRed': {
        const red = type === 'barrelRed';
        const col = red ? 0xb3261e : [0x2f5d8a, 0x3c6b3a, 0x6e6e6a][(Math.random() * 3) | 0];
        const body = std('barrel' + col, { color: col, roughness: 0.5, metalness: 0.55 });
        add(this.geo('barrel', () => new THREE.CylinderGeometry(P.r, P.r, P.h, 28, 1)), body);
        const rib = this.geo('rib', () => new THREE.TorusGeometry(P.r + 0.004, 0.012, 6, 28).rotateX(Math.PI / 2));
        for (const y of [-0.15, 0.15]) add(rib, body, y * P.h * 2 / 1.0 * 0.5);
        const cap = this.geo('cap', () => new THREE.CylinderGeometry(P.r * 0.97, P.r * 0.97, 0.01, 28));
        add(cap, std('capdark', { color: 0x2a2c30, roughness: 0.6, metalness: 0.6 }), P.h / 2);
        add(this.geo('bung', () => new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10)), std('capdark', {}), P.h / 2 + 0.01, 0.15, 0);
        if (red) {
          add(this.geo('band', () => new THREE.CylinderGeometry(P.r + 0.002, P.r + 0.002, 0.12, 28, 1, true)), std('hazard', { color: 0xf2c230, roughness: 0.6, metalness: 0.2 }), 0.05);
        }
        break;
      }
      case 'crate': add(this.geo('crate', () => new THREE.BoxGeometry(P.w, P.h, P.d)), getMaterial('crate')); break;
      case 'techbox': {
        add(this.geo('techbox', () => new THREE.BoxGeometry(P.w, P.h, P.d)), std('tech', { color: 0x3a4250, roughness: 0.45, metalness: 0.6 }));
        add(this.geo('techlid', () => new THREE.BoxGeometry(P.w + 0.01, 0.03, P.d + 0.01)), std('techlid', { color: 0x1f242c, roughness: 0.5, metalness: 0.5 }), P.h / 2 - 0.05);
        add(this.geo('techled', () => new THREE.BoxGeometry(0.06, 0.02, 0.005)), std('led', { color: 0x29f0ff, emissive: 0x29f0ff, emissiveIntensity: 2 }), 0, 0.18, -P.d / 2 - 0.003);
        break;
      }
      case 'cardboard': case 'cardboardS': {
        const cb = std('cardboard', { color: 0xb08a5c, roughness: 0.95 });
        add(this.geo(type, () => new THREE.BoxGeometry(P.w, P.h, P.d)), cb);
        add(this.geo(type + 't', () => new THREE.BoxGeometry(0.06, 0.004, P.d + 0.004)), std('tape', { color: 0xc9b48c, roughness: 0.4 }), P.h / 2);
        break;
      }
      case 'cone': {
        add(this.geo('cone', () => new THREE.CylinderGeometry(0.03, P.r, P.h - 0.03, 20)), std('cone', { color: 0xff5a14, roughness: 0.55 }), 0.015);
        add(this.geo('coneband', () => new THREE.CylinderGeometry(0.09, 0.115, 0.1, 20, 1, true)), std('reflect', { color: 0xf4f4f0, roughness: 0.3 }), 0.06);
        add(this.geo('conebase', () => new THREE.BoxGeometry(0.38, 0.03, 0.38)), std('conebase', { color: 0x1a1a1a, roughness: 0.8 }), -P.h / 2 + 0.015);
        break;
      }
      case 'bin': {
        add(this.geo('bin', () => new THREE.CylinderGeometry(P.r, P.r * 0.88, P.h, 24)), std('bin', { color: 0x2f4a35, roughness: 0.6 }));
        add(this.geo('binlid', () => new THREE.CylinderGeometry(P.r + 0.02, P.r + 0.02, 0.04, 24)), std('binlid', { color: 0x263a2a, roughness: 0.55 }), P.h / 2);
        break;
      }
      case 'bucket': add(this.geo('bucket', () => new THREE.CylinderGeometry(P.r, P.r * 0.85, P.h, 20)), std('bucket' + (Math.random() < 0.5), { color: Math.random() < 0.5 ? 0xd9d2c0 : 0x3d6fb3, roughness: 0.5 })); break;
      case 'can': {
        const c = [0xc0302a, 0x2c6fb0, 0x3a9a4a, 0xd9d9d9][(Math.random() * 4) | 0];
        add(this.geo('can', () => new THREE.CylinderGeometry(P.r, P.r, P.h, 14)), std('can' + c, { color: c, roughness: 0.3, metalness: 0.8 }));
        break;
      }
    }
    return g;
  }

  makePropBody(type) {
    const P = PROPS[type];
    const body = new CANNON.Body({
      mass: P.mass, collisionFilterGroup: G_PROP, collisionFilterMask: G_STATIC | G_PROP | G_RAG | G_SMALL,
      linearDamping: 0.04, angularDamping: 0.12, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.5, allowSleep: true,
    });
    if (P.w) body.addShape(new CANNON.Box(new CANNON.Vec3(P.w / 2, P.h / 2, P.d / 2)));
    else if (type === 'cone') {
      body.addShape(new CANNON.Cylinder(0.03, P.r, P.h - 0.03, 10), new CANNON.Vec3(0, 0.015, 0));
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.19, 0.015, 0.19)), new CANNON.Vec3(0, -P.h / 2 + 0.015, 0));
    } else body.addShape(new CANNON.Cylinder(P.r, type === 'bin' && !P.scanned ? P.r * 0.88 : type === 'bucket' ? P.r * 0.85 : P.r, P.h, type === 'can' ? 8 : 14));
    return body;
  }

  addProp(type, x, y, z, yaw = 0) {
    const P = PROPS[type];
    const mesh = this.makePropMesh(type);
    const body = this.makePropBody(type);
    body.position.set(x, y + P.h / 2 + 0.002, z);
    body.quaternion.setFromEuler(0, yaw, 0);
    this.world.addBody(body);
    body.sleep();
    const prop = { type, P, mesh, body, hp: P.explosive || 0, start: { p: body.position.clone(), q: body.quaternion.clone() }, lastHit: 0, alive: true };
    body.userData = { prop };
    body.addEventListener('collide', (e) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      const now = performance.now();
      if (v > 1.1 && now - prop.lastHit > 90) { prop.lastHit = now; audio.propHit(body.position, P.kind, Math.min(1, v / 7)); }
    });
    this.group.add(mesh);
    this.syncMesh(mesh, body);
    this.props.push(prop);
    return prop;
  }

  spawnProps(world) {
    const def = world.def, col = world.col;
    const nodes = (world.nav && world.nav.mainNodes) || [];
    if (!nodes.length) return;
    const rnd = seeded(hashStr(def.id || 'map'));
    const spawns = [...def.spawns.A, ...def.spawns.B];
    const plan = THEMES[def.id] || THEMES.urban;
    const budget = this.quality === 'low' ? 0.5 : 1;
    const fits = (x, y, z, r, h) => !col.overlaps(x, y + 0.04, z, r, h) && col.overlaps(x, y - 0.12, z, Math.min(r, 0.1), 0.1);
    const farFromSpawns = (x, z) => spawns.every((s) => (s.x - x) ** 2 + (s.z - z) ** 2 > 16);
    const used = [];
    const pickNode = () => {
      for (let tries = 0; tries < 40; tries++) {
        const n = nodes[(rnd() * nodes.length) | 0];
        if (n.cover < 1 && rnd() < 0.7) continue; // prefer spots next to walls/cover, like real clutter
        if (!farFromSpawns(n.x, n.z)) continue;
        if (used.some((u) => (u.x - n.x) ** 2 + (u.z - n.z) ** 2 < 25)) continue;
        used.push(n);
        return n;
      }
      return null;
    };
    const place = (type, n, dx, dz, dy = 0) => {
      const P = PROPS[type];
      const r = P.r || Math.max(P.w, P.d) * 0.6;
      const x = n.x + dx, z = n.z + dz, y = n.y + dy;
      if (dy === 0 && !fits(x, y, z, r, P.h)) return null;
      return this.addProp(type, x, y, z, rnd() * Math.PI * 2);
    };
    const J = () => (rnd() - 0.5) * 0.5;
    const clusters = {
      barrels: (n) => { const c = 1 + ((rnd() * 3) | 0); for (let i = 0; i < c; i++) place(rnd() < 0.35 ? 'barrelRed' : 'barrel', n, (i % 2) * 0.62 + J() * 0.2, ((i / 2) | 0) * 0.62 + J() * 0.2); },
      crates: (n) => { const a = place('crate', n, J(), J()); if (a && rnd() < 0.6) this.addProp(rnd() < 0.5 ? 'crate' : 'cardboard', a.body.position.x + J() * 0.2, a.body.position.y + 0.35, a.body.position.z + J() * 0.2, rnd() * 6); if (rnd() < 0.6) place('crate', n, 0.78, J() * 0.3); },
      boxes: (n) => {
        const c = 2 + ((rnd() * 3) | 0);
        for (let i = 0; i < c; i++) {
          const t = rnd() < 0.5 ? 'cardboard' : 'cardboardS';
          const a = place(t, n, (i % 3) * 0.6 + J() * 0.2, ((i / 3) | 0) * 0.55 + J() * 0.2);
          if (a && rnd() < 0.45) this.addProp('cardboardS', a.body.position.x + J() * 0.15, a.body.position.y + PROPS[t].h / 2, a.body.position.z + J() * 0.15, rnd() * 6);
        }
      },
      cones: (n) => { const c = 2 + ((rnd() * 3) | 0); for (let i = 0; i < c; i++) place('cone', n, i * 0.9 + J(), J()); },
      bins: (n) => { place('bin', n, J() * 0.3, J() * 0.3); if (rnd() < 0.5) place('bin', n, 0.62, J() * 0.2); if (rnd() < 0.6) place('can', n, -0.5 + J(), J()); },
      cans: (n) => { const c = 4 + ((rnd() * 5) | 0); for (let i = 0; i < c; i++) place('can', n, J() * 2.4, J() * 2.4); },
      buckets: (n) => { place('bucket', n, J(), J()); if (rnd() < 0.5) place('bucket', n, 0.4 + J() * 0.3, J()); },
      jerrycans: (n) => { const c = 1 + ((rnd() * 3) | 0); for (let i = 0; i < c; i++) place('jerrycan', n, i * 0.4 + J() * 0.1, J() * 0.2); },
      tyres: (n) => { const a = place('tyre', n, J() * 0.3, J() * 0.3); if (a && rnd() < 0.7) this.addProp('tyre', a.body.position.x + J() * 0.08, a.body.position.y + PROPS.tyre.h / 2 + 0.01, a.body.position.z + J() * 0.08, rnd() * 6); if (rnd() < 0.5) place('tyre', n, 0.75, J()); },
      propane: (n) => { const c = 1 + ((rnd() * 3) | 0); for (let i = 0; i < c; i++) place('propane', n, i * 0.42 + J() * 0.1, J() * 0.15); },
      pcrates: (n) => { const a = place('pcrate', n, J() * 0.3, J() * 0.3); if (a && rnd() < 0.6) this.addProp('pcrate', a.body.position.x, a.body.position.y + PROPS.pcrate.h + 0.005, a.body.position.z, rnd() * 0.3); place('pcrate', n, 0.5, J() * 0.2); },
      trash: (n) => { const c = 2 + ((rnd() * 3) | 0); for (let i = 0; i < c; i++) place('trashbag', n, (i % 2) * 0.5 + J() * 0.2, ((i / 2) | 0) * 0.45 + J() * 0.2); if (rnd() < 0.6) place('bin', n, -0.7, J() * 0.2); },
      ammo: (n) => { const c = 2 + ((rnd() * 3) | 0); for (let i = 0; i < c; i++) place('ammo', n, i * 0.16 + J() * 0.05, J() * 0.2); },
      techboxes: (n) => { const a = place('techbox', n, J() * 0.3, J() * 0.3); if (a && rnd() < 0.6) this.addProp('techbox', a.body.position.x, a.body.position.y + PROPS.techbox.h / 2 + 0.001, a.body.position.z, rnd() * 0.4); place('techbox', n, 0.7, J() * 0.3); },
    };
    for (const [kind, count] of plan) {
      const n = Math.max(1, Math.round(count * budget));
      const needs = { jerrycans: 'jerrycan', tyres: 'tyre', propane: 'propane', pcrates: 'pcrate', trash: 'trashbag', ammo: 'ammo' }[kind];
      if (needs && !PROPS[needs].scanned) continue; // scanned-only prop whose model is not available
      for (let i = 0; i < n; i++) { const node = pickNode(); if (node) clusters[kind](node); }
    }
    // let stacks settle before the match starts
    for (const p of this.props) p.body.wakeUp();
    for (let i = 0; i < 90; i++) this.world.step(STEP);
    for (const p of this.props) { p.start.p.copy(p.body.position); p.start.q.copy(p.body.quaternion); this.syncMesh(p.mesh, p.body); }
  }

  resetProps() {
    this.pending.length = 0;
    if (this.debrisPool) for (const d of this.debrisPool) if (d.active) { d.active = false; d.mesh.visible = false; this.world.removeBody(d.body); }
    for (const p of this.props) {
      if (!p.alive) { p.alive = true; this.world.addBody(p.body); this.group.add(p.mesh); p.hp = p.P.explosive || 0; }
      p.burning = false; p.dying = false; p.fire = null;
      p.body.position.copy(p.start.p); p.body.quaternion.copy(p.start.q);
      p.body.velocity.setZero(); p.body.angularVelocity.setZero(); p.body.sleep();
      this.syncMesh(p.mesh, p.body);
    }
    for (const r of [...this.ragdolls]) r.model.revive();
  }

  syncMesh(mesh, body) { mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); }

  // ---------------------------------------------------------------- interaction
  // bullet ray vs props/ragdolls; returns {t, prop|rag, point, normal} or null
  raycast(o, d, maxT) {
    const from = toC(o, _cv), to = _cv2.set(o.x + d.x * maxT, o.y + d.y * maxT, o.z + d.z * maxT);
    const res = new CANNON.RaycastResult();
    this.world.raycastClosest(from, to, { collisionFilterMask: G_PROP | G_RAG, skipBackfaces: true }, res);
    if (!res.hasHit) return null;
    return { t: res.distance, body: res.body, point: new THREE.Vector3().copy(res.hitPointWorld), normal: new THREE.Vector3().copy(res.hitNormalWorld) };
  }

  // a bullet hits a prop: push it at the hit point. Returns true if the bullet is stopped.
  bulletHit(hit, dir, dmg, shooter) {
    const b = hit.body, prop = b.userData?.prop;
    const J = Math.min(8, 0.06 * dmg + 0.5); // bullet momentum (exaggerated a little so light objects visibly react)
    b.wakeUp();
    b.applyImpulse(_cv.set(dir.x * J, dir.y * J, dir.z * J), toC(hit.point, _cv2));
    if (!prop) return true;
    if (prop.P.explosive && prop.alive) {
      prop.hp -= dmg;
      if (prop.hp <= 0) this.ignite(prop, shooter);
      else if (dmg > 0) this.game.effects.emit(hit.point.x, hit.point.y, hit.point.z, 3, { speed: 3, life: 0.3, size: 0.05, colors: [0xffe0a0, 0xffffff], grav: 10, drag: 1 });
    }
    return !prop.P.soft;
  }

  // a shot-up fuel container catches fire first (burning, venting), then blows. Chain reactions skip the fuse.
  ignite(prop, owner) {
    if (prop.burning || prop.dying || !prop.alive) return;
    prop.burning = true;
    const fx = this.game.effects;
    const fire = fx.fire(prop.body.position, { life: 99, size: 0.55, light: true });
    const fuse = (prop.P.burn || 1.4) * (0.8 + Math.random() * 0.4);
    prop.fire = fire;
    let t = 0;
    this.pending.push({ t: 0, tick: (dt) => {
      t += dt;
      if (!prop.alive) { fire.t = Math.min(fire.t, 0.3); return true; }
      const p = prop.body.position;
      fire.x = p.x; fire.y = p.y + prop.P.h * 0.35; fire.z = p.z;
      // a gas tank vents a roaring jet that shoves it around
      if (prop.P.vent) {
        prop.body.wakeUp();
        const up = _cv.set(0, 1, 0); prop.body.quaternion.vmult(up, up);
        fx.emit(p.x + up.x * 0.3, p.y + up.y * 0.3, p.z + up.z * 0.3, 3, { dir: [up.x, up.y, up.z], spread: 0.25, speed: 7, life: 0.25, size: 0.18, colors: [0xffd080, 0xffa040, 0xbfe0ff], grav: -1, drag: 2 });
        prop.body.applyForce(_cv2.set(-up.x * 260, -up.y * 120, -up.z * 260), prop.body.position);
      }
      if (Math.random() < dt * 6) fx.emit(p.x, p.y + prop.P.h / 2, p.z, 2, { speed: 2, life: 0.4, size: 0.04, colors: [0xffd070], grav: 9, drag: 1, up: 1 });
      if (t >= fuse) { fire.t = 0.01; this.detonate(prop, owner, 0); return true; }
      return false;
    } });
  }

  detonate(prop, owner, delay) {
    if (prop.dying) return;
    prop.dying = true;
    this.pending.push({ t: delay, fn: () => {
      if (!prop.alive) return;
      prop.alive = false;
      prop.burning = false;
      if (prop.fire) { prop.fire.t = 0.01; prop.fire = null; }
      this.world.removeBody(prop.body);
      this.group.remove(prop.mesh);
      prop.dying = false;
      const pos = new THREE.Vector3().copy(prop.body.position);
      this.game.explode({ pos, owner: owner || null, type: 'frag', barrel: true, big: prop.P.blast === 'big', fuel: true, debris: prop.P.debris });
    } });
  }

  // ---------------------------------------------------------------- explosion debris
  // real rigid-body shards: thrown out of the blast, spinning, bouncing off walls and floors, some trailing smoke
  initDebris(n) {
    this.debrisPool = [];
    const shapes = {
      plate: this.geo('dbPlate', () => { const g = new THREE.BoxGeometry(0.22, 0.012, 0.16, 3, 1, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 14) * 0.02 + p.getZ(i) * 0.08); g.computeVertexNormals(); return g; }),
      shard: this.geo('dbShard', () => new THREE.TetrahedronGeometry(0.07, 0)),
      ring: this.geo('dbRing', () => new THREE.TorusGeometry(0.16, 0.012, 5, 14, 3.2)),
    };
    const mats = [
      this.mat('dbRed', () => new THREE.MeshStandardMaterial({ color: 0x6b1712, roughness: 0.55, metalness: 0.6 })),
      this.mat('dbChar', () => new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.8, metalness: 0.4 })),
      this.mat('dbSteel', () => new THREE.MeshStandardMaterial({ color: 0x8a8a86, roughness: 0.35, metalness: 1 })),
      this.mat('dbHot', () => new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xff5a14, emissiveIntensity: 2.2, roughness: 0.7, metalness: 0.5 })),
    ];
    this.debrisMats = mats;
    for (let i = 0; i < n; i++) {
      const kind = i % 3 === 0 ? 'shard' : i % 5 === 1 ? 'ring' : 'plate';
      const mesh = new THREE.Mesh(shapes[kind], mats[0]); mesh.visible = false; mesh.castShadow = true;
      const body = new CANNON.Body({ mass: kind === 'plate' ? 0.7 : 0.35, collisionFilterGroup: G_SMALL, collisionFilterMask: G_STATIC | G_PROP, linearDamping: 0.03, angularDamping: 0.18, allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.4 });
      body.addShape(kind === 'plate' ? new CANNON.Box(new CANNON.Vec3(0.11, 0.015, 0.08)) : kind === 'ring' ? new CANNON.Box(new CANNON.Vec3(0.16, 0.03, 0.08)) : new CANNON.Sphere(0.05));
      const d = { mesh, body, kind, active: false, t: 0, smoke: 0, hot: 0, clanks: 0 };
      body.addEventListener('collide', (e) => { if (d.clanks < 3 && Math.abs(e.contact.getImpactVelocityAlongNormal()) > 2) { d.clanks++; audio.propHit(body.position, 'metal', 0.35); } });
      this.group.add(mesh);
      this.debrisPool.push(d);
    }
    this.dbNext = 0;
  }

  debris(pos, kind = 'barrel', n = 10) {
    if (!this.debrisPool) this.initDebris(this.quality === 'low' ? 14 : 30);
    const cam = this.game.camera.position;
    if ((pos.x - cam.x) ** 2 + (pos.z - cam.z) ** 2 > 3600) return;
    if (this.quality === 'low') n = Math.ceil(n / 2);
    const fx = this.game.effects;
    for (let i = 0; i < n; i++) {
      const d = this.debrisPool[this.dbNext]; this.dbNext = (this.dbNext + 1) % this.debrisPool.length;
      if (!d.active) this.world.addBody(d.body);
      d.active = true; d.t = 7 + Math.random() * 3; d.mesh.visible = true; d.clanks = 0;
      d.hot = Math.random() < 0.4 ? 2.5 + Math.random() * 2 : 0;
      d.smoke = kind === 'grenade' ? 0 : Math.random() < 0.5 ? 1.2 + Math.random() : 0;
      d.mesh.material = d.hot ? this.debrisMats[3] : kind === 'barrel' ? this.debrisMats[i % 2] : kind === 'grenade' ? this.debrisMats[1] : this.debrisMats[i % 3 === 0 ? 1 : 2];
      const s = kind === 'grenade' ? 0.35 : kind === 'can' ? 0.6 : 0.8 + Math.random() * 0.5;
      d.mesh.scale.setScalar(s);
      const b = d.body;
      // fragments fly out mostly sideways and up; real shrapnel speeds are far higher, but this reads right on screen
      const a = Math.random() * 6.28, el = 0.15 + Math.random() * 0.9, sp = (kind === 'grenade' ? 9 : 7) + Math.random() * 7;
      b.position.set(pos.x + Math.cos(a) * 0.2, pos.y + 0.2 + Math.random() * 0.3, pos.z + Math.sin(a) * 0.2);
      b.quaternion.setFromEuler(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      b.velocity.set(Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp + 2, Math.sin(a) * Math.cos(el) * sp);
      b.angularVelocity.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
      b.wakeUp();
      void fx;
    }
  }

  updateDebris(dt) {
    if (!this.debrisPool) return;
    const fx = this.game.effects;
    for (const d of this.debrisPool) {
      if (!d.active) continue;
      d.t -= dt;
      const p = d.body.position;
      if (d.t <= 0 || p.y < -60) { d.active = false; d.mesh.visible = false; this.world.removeBody(d.body); continue; }
      if (d.smoke > 0) { d.smoke -= dt; if (Math.random() < dt * 30) fx.emitSmoke(p.x, p.y, p.z, 1, { size: 0.22, life: 1.1, up: 0.5, speed: 0.15, color: 0x2a2725, alpha: 0.5, grow: 2, jitter: 0.02 }); }
      if (d.hot > 0) { d.hot -= dt; if (d.hot <= 0) d.mesh.material = this.debrisMats[1]; else if (Math.random() < dt * 12) fx.emit(p.x, p.y, p.z, 1, { speed: 0.5, life: 0.5, size: 0.04, colors: [0xff8a30], grav: -0.5, drag: 1 }); }
      if (d.t < 1) d.mesh.scale.multiplyScalar(Math.max(0.9, 1 - dt * 3));
      if (d.body.sleepState !== CANNON.Body.SLEEPING) this.syncMesh(d.mesh, d.body);
    }
  }

  // radial blast impulse (Friedlander-ish falloff) on everything dynamic
  explosion(pos, radius = 9, power = 14, owner = null) {
    const push = (b, scale = 1) => {
      const dx = b.position.x - pos.x, dy = b.position.y - pos.y, dz = b.position.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > radius) return 0;
      const f = Math.pow(1 - d / radius, 1.6) * power * scale;
      const J = f * Math.min(b.mass, 40);
      b.wakeUp();
      b.applyImpulse(_cv.set((dx / (d || 1)) * J, (dy / (d || 1) + 0.6) * J, (dz / (d || 1)) * J), _cv2.set(b.position.x + (Math.random() - 0.5) * 0.1, b.position.y - 0.05, b.position.z + (Math.random() - 0.5) * 0.1));
      return d;
    };
    for (const p of this.props) {
      if (!p.alive) continue;
      const d = push(p.body);
      if (p.P.explosive && d && d < 4.5) this.detonate(p, owner, 0.12 + Math.random() * 0.25);
      else if (p.P.explosive && d && d < 7) this.ignite(p, owner);
    }
    for (const r of this.ragdolls) { r.maxV = Math.max(r.maxV, 9); r.age = 0; for (const b of r.bodies) push(b, 0.45); }
    for (const c of this.casings) if (c.active) push(c.body, 0.3);
    if (this.debrisPool) for (const d of this.debrisPool) if (d.active) push(d.body, 0.15);
  }

  // walking/sliding characters shove light props out of the way
  pushByCharacters(list) {
    for (const p of this.props) {
      if (!p.alive) continue;
      const b = p.body, P = p.P;
      const r = (P.r || Math.max(P.w, P.d) * 0.55) + 0.36;
      for (const c of list) {
        if (!c.alive) continue;
        const dx = b.position.x - c.pos.x, dz = b.position.z - c.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > r * r) continue;
        if (b.position.y + P.h / 2 < c.pos.y - 0.05 || b.position.y - P.h / 2 > c.pos.y + 1.8) continue;
        const d = Math.sqrt(d2) || 0.01, nx = dx / d, nz = dz / d;
        const vn = c.vel.x * nx + c.vel.z * nz; // character speed toward the prop
        const target = Math.max(0.6, vn * 1.05);
        const cur = b.velocity.x * nx + b.velocity.z * nz;
        if (cur >= target) continue;
        const k = Math.min(1, 30 / P.mass); // heavy props barely budge
        const dv = (target - cur) * k;
        b.wakeUp();
        b.velocity.x += nx * dv; b.velocity.z += nz * dv;
        if (P.h > 0.5 && vn > 3) b.angularVelocity.x += (Math.random() - 0.5) * vn * 0.6 * k; // tall things topple
      }
    }
  }

  // ---------------------------------------------------------------- shell casings
  initCasings(n) {
    const geo = this.geo('casing', () => new THREE.CylinderGeometry(0.0055, 0.0055, 0.03, 8).rotateX(Math.PI / 2));
    const mat = this.mat('brass', () => new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 1 }));
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.castShadow = false;
      const body = new CANNON.Body({ mass: 0.012, collisionFilterGroup: G_SMALL, collisionFilterMask: G_STATIC | G_PROP, linearDamping: 0.02, angularDamping: 0.2, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.3, allowSleep: true });
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.008, 0.008, 0.016)));
      const c = { mesh, body, active: false, t: 0, tinks: 0 };
      body.addEventListener('collide', (e) => { if (c.tinks < 2 && Math.abs(e.contact.getImpactVelocityAlongNormal()) > 0.7) { c.tinks++; audio.tink(body.position); } });
      this.group.add(mesh);
      this.casings.push(c);
    }
    this.cNext = 0;
  }

  ejectCasing(pos, right, baseVel) {
    if (!this.casings.length) return;
    const cam = this.game.camera.position;
    if ((pos.x - cam.x) ** 2 + (pos.z - cam.z) ** 2 > 900) return;
    const c = this.casings[this.cNext]; this.cNext = (this.cNext + 1) % this.casings.length;
    if (!c.active) this.world.addBody(c.body);
    c.active = true; c.t = 7; c.tinks = 0; c.mesh.visible = true;
    const b = c.body;
    b.position.set(pos.x, pos.y, pos.z);
    b.quaternion.setFromEuler(Math.random() * 6, Math.random() * 6, 0);
    const s = 2.2 + Math.random() * 1.2;
    b.velocity.set(right.x * s + baseVel.x, 1.6 + Math.random() + baseVel.y * 0.5, right.z * s + baseVel.z);
    b.angularVelocity.set((Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40);
    b.wakeUp();
  }

  // ---------------------------------------------------------------- grenades
  grenadeBody(pos, vel) {
    const body = new CANNON.Body({ mass: 0.4, collisionFilterGroup: G_SMALL, collisionFilterMask: G_STATIC | G_PROP, linearDamping: 0.01, angularDamping: 0.25, allowSleep: false });
    body.addShape(new CANNON.Sphere(0.07));
    body.position.set(pos.x, pos.y, pos.z);
    body.velocity.set(vel.x, vel.y, vel.z);
    body.angularVelocity.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    body.material = this.grenadeMat || (this.grenadeMat = (() => {
      const m = new CANNON.Material('grenade');
      this.world.addContactMaterial(new CANNON.ContactMaterial(m, this.world.defaultMaterial, { friction: 0.6, restitution: 0.38 }));
      return m;
    })());
    this.world.addBody(body);
    return body;
  }
  removeBody(b) { this.world.removeBody(b); }

  // ---------------------------------------------------------------- ragdolls
  ragdoll(model, info = {}) {
    const r = new Ragdoll(this, model, info);
    this.ragdolls.push(r);
    return r;
  }

  // ---------------------------------------------------------------- frame
  update(dt, characters) {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if (p.tick) { if (p.tick(dt)) this.pending.splice(i, 1); continue; }
      p.t -= dt; if (p.t <= 0) { this.pending.splice(i, 1); p.fn(); }
    }
    if (characters) this.pushByCharacters(characters);
    // no continuous collision detection in cannon: cap speeds so nothing tunnels through thin floors
    for (const b of this.world.bodies) {
      if (b.type !== CANNON.Body.DYNAMIC || b.sleepState === CANNON.Body.SLEEPING) continue;
      const v2 = b.velocity.lengthSquared(), max = b.mass < 0.05 ? 9 : 15;
      if (v2 > max * max) b.velocity.scale(max / Math.sqrt(v2), b.velocity);
    }
    this.world.step(STEP, Math.min(dt, 0.1), 6);
    for (const p of this.props) {
      if (!p.alive || p.body.sleepState === CANNON.Body.SLEEPING) continue;
      this.syncMesh(p.mesh, p.body);
      if (p.body.position.y < this.game.world.col.killY - 5) { p.alive = false; this.world.removeBody(p.body); this.group.remove(p.mesh); }
    }
    for (const c of this.casings) {
      if (!c.active) continue;
      c.t -= dt;
      if (c.t <= 0 || c.body.position.y < -60) { c.active = false; c.mesh.visible = false; this.world.removeBody(c.body); continue; }
      this.syncMesh(c.mesh, c.body);
    }
    this.updateDebris(dt);
    for (const r of this.ragdolls) { r.limit(dt); r.sync(); }
  }

  dispose() {
    for (const r of [...this.ragdolls]) r.model.revive?.();
    this.game.scene.remove(this.group);
    for (const g of this.geos.values()) g.dispose();
    for (const m of this.mats.values()) m.dispose();
  }
}

// ------------------------------------------------------------------ Ragdoll
// Each animated joint group of a CharacterModel gets a rigid body (centre of mass offset from the joint pivot),
// linked with cone-twist joints at the real joint positions. The groups are then driven from the bodies.
const PARTS = [
  // name, group path, local centre, half extents or radius, mass (kg), parent index, joint (child-local), cone, twist
  ['pelvis', 'hips', [0, 0.04, 0], [0.17, 0.12, 0.11], 12, -1],
  ['torso', 'upper', [0, 0.38, 0.02], [0.2, 0.23, 0.14], 22, 0, [0, 0.16, 0], 0.45, 0.35],
  ['head', 'neck', [0, 0.15, 0], 0.13, 5, 1, [0, 0, 0], 0.7, 0.6],
  ['arms', 'aim', [0, -0.16, -0.17], [0.27, 0.12, 0.2], 8, 1, [0, 0, 0], 0.9, 0.5],
  ['thighL', 'legL', [0, -0.23, 0], [0.085, 0.23, 0.085], 9, 0, [0, 0, 0], 1.0, 0.3],
  ['shinL', 'legL.knee', [0, -0.24, -0.03], [0.07, 0.24, 0.09], 5, 4, [0, 0, 0], 1.1, 0.15],
  ['thighR', 'legR', [0, -0.23, 0], [0.085, 0.23, 0.085], 9, 0, [0, 0, 0], 1.0, 0.3],
  ['shinR', 'legR.knee', [0, -0.24, -0.03], [0.07, 0.24, 0.09], 5, 6, [0, 0, 0], 1.1, 0.15],
];

class Ragdoll {
  constructor(phys, model, info) {
    this.phys = phys; this.model = model;
    const world = phys.world;
    model.root.updateMatrixWorld(true);
    this.parts = [];
    this.bodies = [];
    this.constraints = [];
    // carry a share of the running speed (the body stumbles on) but never launch it
    const v0 = info.vel || { x: 0, y: 0, z: 0 };
    const hs = Math.hypot(v0.x, v0.z), hk = hs > 3.5 ? 3.5 / hs : 1;
    const baseVel = { x: v0.x * 0.6 * hk, y: Math.min(1.5, v0.y * 0.5), z: v0.z * 0.6 * hk };
    this.maxV = 4.5; this.age = 0;
    for (const [name, path, c, ext, mass, parent, joint, cone, twist] of PARTS) {
      const grp = path.split('.').reduce((o, k) => o[k], model);
      const rest = { p: grp.position.clone(), q: grp.quaternion.clone() };
      grp.matrixWorld.decompose(_v, _q, _s);
      const center = new THREE.Vector3(...c);
      const wp = center.clone().applyQuaternion(_q).add(_v);
      const body = new CANNON.Body({
        mass, collisionFilterGroup: G_RAG, collisionFilterMask: G_STATIC | G_PROP,
        linearDamping: 0.18, angularDamping: 0.6, allowSleep: true, sleepSpeedLimit: 0.15, sleepTimeLimit: 0.6,
      });
      body.addShape(typeof ext === 'number' ? new CANNON.Sphere(ext) : new CANNON.Box(new CANNON.Vec3(...ext)));
      body.position.set(wp.x, wp.y, wp.z);
      body.quaternion.set(_q.x, _q.y, _q.z, _q.w);
      body.velocity.set(baseVel.x, baseVel.y, baseVel.z);
      world.addBody(body);
      if (name === 'torso' || name === 'pelvis') {
        body.addEventListener('collide', (e) => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 2.2 && !this.thudded) { this.thudded = true; audio.propHit(body.position, 'body', Math.min(1, v / 6)); } });
      }
      const part = { name, grp, center, rest, body, parent: grp.parent };
      this.parts.push(part); this.bodies.push(body);
      if (parent >= 0) {
        const pb = this.bodies[parent];
        const jw = new THREE.Vector3(...joint).applyQuaternion(_q).add(_v); // joint in world space
        const dirW = wp.clone().sub(jw); if (dirW.lengthSq() < 1e-6) dirW.set(0, 1, 0); dirW.normalize();
        const pivotA = pb.pointToLocalFrame(toC(jw), new CANNON.Vec3());
        const pivotB = body.pointToLocalFrame(toC(jw), new CANNON.Vec3());
        const axisA = pb.vectorToLocalFrame(toC(dirW), new CANNON.Vec3());
        const axisB = body.vectorToLocalFrame(toC(dirW), new CANNON.Vec3());
        const ct = new CANNON.ConeTwistConstraint(pb, body, { pivotA, pivotB, axisA, axisB, angle: cone, twistAngle: twist, collideConnected: false, maxForce: 1e6 });
        world.addConstraint(ct);
        this.constraints.push(ct);
      }
    }
    // the weapon slips out of the hands and falls on its own
    const gun = model.gun?.root;
    if (gun) {
      gun.updateMatrixWorld(true);
      gun.matrixWorld.decompose(_v, _q, _s);
      this.gun = { obj: gun, parent: gun.parent, p: gun.position.clone(), q: gun.quaternion.clone(), s: gun.scale.clone(), ws: _s.clone() };
      const box = new THREE.Box3().setFromObject(gun);
      const size = box.getSize(new THREE.Vector3());
      const len = Math.max(0.25, Math.min(1.2, Math.max(size.x, size.z)));
      const center = new THREE.Vector3(0, 0, -len * 0.3 / this.gun.ws.z);
      const body = new CANNON.Body({ mass: 3.4, collisionFilterGroup: G_RAG, collisionFilterMask: G_STATIC | G_PROP, linearDamping: 0.05, angularDamping: 0.3, allowSleep: true });
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.035, 0.07, len / 2)));
      const wp = center.clone().multiply(this.gun.ws).applyQuaternion(_q).add(_v);
      body.position.set(wp.x, wp.y, wp.z);
      body.quaternion.set(_q.x, _q.y, _q.z, _q.w);
      body.velocity.set(baseVel.x * 0.8 + (Math.random() - 0.5), baseVel.y + 0.5, baseVel.z * 0.8 + (Math.random() - 0.5));
      body.angularVelocity.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
      body.addEventListener('collide', (e) => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 1.5 && !this.gunThud) { this.gunThud = true; audio.propHit(body.position, 'metal', Math.min(1, v / 6) * 0.6); } });
      world.addBody(body);
      phys.group.attach(gun);
      this.gun.body = body; this.gun.center = center;
      this.bodies.push(body);
    }
    // the hit that killed: impulse at the struck body part
    if (info.dir) {
      const idx = info.part === 'head' ? 2 : info.part === 'legs' ? (Math.random() < 0.5 ? 5 : 7) : 1;
      const b = this.bodies[idx];
      const J = Math.min(info.explosive ? 120 : 26, 6 + (info.impulse || 40) * 0.16) * (info.part === 'head' ? 0.6 : 1);
      const at = info.point ? toC(info.point) : b.position.clone();
      b.applyImpulse(new CANNON.Vec3(info.dir.x * J, info.dir.y * J * 0.3, info.dir.z * J), at);
      // knees give way: the pelvis sinks and slightly back, so the body crumples instead of toppling like a plank
      this.bodies[0].applyImpulse(new CANNON.Vec3(info.dir.x * 4, -10, info.dir.z * 4), this.bodies[0].position);
      if (info.explosive) this.maxV = 11;
    }
  }

  // clamp speeds (penetration recovery after spawning would otherwise fling limbs away);
  // the limit relaxes from the death moment over the first second
  limit(dt) {
    this.age += dt;
    const lim = this.age < 1.2 ? this.maxV : 9;
    for (const b of this.bodies) {
      const v = b.velocity, s = Math.hypot(v.x, v.y, v.z);
      if (s > lim) v.scale(lim / s, v);
      const w = b.angularVelocity, a = Math.hypot(w.x, w.y, w.z);
      if (a > 14) w.scale(14 / a, w);
    }
  }

  sync() {
    const root = this.model.root;
    root.updateMatrixWorld(true);
    for (const p of this.parts) {
      const b = p.body;
      // group world = body pose * T(-centre)
      _q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      _v.copy(p.center).applyQuaternion(_q);
      _m.compose(_v.set(b.position.x - _v.x, b.position.y - _v.y, b.position.z - _v.z), _q, _s.set(1, 1, 1));
      _m2.copy(p.parent.matrixWorld).invert().multiply(_m);
      _m2.decompose(p.grp.position, p.grp.quaternion, _v);
      p.grp.updateMatrix();
      p.grp.matrixWorld.multiplyMatrices(p.parent.matrixWorld, p.grp.matrix);
    }
    if (this.gun) {
      const b = this.gun.body, g = this.gun.obj;
      g.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      _v.copy(this.gun.center).multiply(this.gun.ws).applyQuaternion(g.quaternion);
      g.position.set(b.position.x - _v.x, b.position.y - _v.y, b.position.z - _v.z);
      g.scale.copy(this.gun.ws);
    }
    // keep the model's own bounds sane for culling / shadows
    const pb = this.bodies[0].position;
    this.model.ragPos = pb;
    this.model.retarget?.();
  }

  remove() {
    const w = this.phys.world;
    for (const c of this.constraints) w.removeConstraint(c);
    for (const b of this.bodies) w.removeBody(b);
    for (const p of this.parts) { p.grp.position.copy(p.rest.p); p.grp.quaternion.copy(p.rest.q); }
    if (this.gun) { const g = this.gun; g.parent.add(g.obj); g.obj.position.copy(g.p); g.obj.quaternion.copy(g.q); g.obj.scale.copy(g.s); }
    const i = this.phys.ragdolls.indexOf(this);
    if (i >= 0) this.phys.ragdolls.splice(i, 1);
  }
}
