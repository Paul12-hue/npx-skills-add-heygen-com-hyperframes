// Characters: cel-shaded, with an inked outline (inverted hull) like animation cels.
import * as THREE from '../vendor/three.module.min.js';
import { toon, MAT, V3 } from './build.js';

export function part(parent, geo, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, outline = 0.02) {
  const m = new THREE.Mesh(geo, toon(col));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  if (outline) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const wr = Math.max(0.01, geo.boundingSphere.radius * Math.min(sx, sy, sz));
    const o = new THREE.Mesh(geo, MAT.ink()); o.scale.setScalar(1 + Math.min(0.5, outline / wr)); m.add(o);
  }
  parent.add(m); return m;
}
const S = (r = 1, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const C = (r, h, s = 10) => new THREE.ConeGeometry(r, h, s);
const CAP = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);

export class Fox {
  constructor(scene) {
    const g = this.root = new THREE.Group(); scene.add(g);
    this.body = new THREE.Group(); g.add(this.body);
    const fur = '#d8742e', furD = '#a8501e', cream = '#f2e2c8', sock = '#3a2620';
    // blob shadow
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: '#2a2a5a', transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.02; g.add(this.shadow);
    // torso
    this.torso = new THREE.Group(); this.torso.position.y = 0.52; this.body.add(this.torso);
    part(this.torso, S(), fur, 0, 0, 0, 0.27, 0.3, 0.24);
    part(this.torso, S(), cream, 0, 0.02, 0.13, 0.16, 0.22, 0.13, 0);
    // legs
    this.legs = [];
    for (const [x, z] of [[-0.11, 0.05], [0.11, 0.05], [-0.11, -0.08], [0.11, -0.08]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.38, z); this.body.add(hip);
      part(hip, CAP(0.07, 0.16), z > 0 ? fur : furD, 0, -0.15, 0);
      part(hip, S(), sock, 0, -0.31, 0.03, 0.085, 0.06, 0.11);
      this.legs.push(hip);
    }
    // arms
    this.arms = [];
    for (const x of [-0.25, 0.25]) {
      const sh = new THREE.Group(); sh.position.set(x, 0.66, 0.02); this.body.add(sh);
      part(sh, CAP(0.055, 0.17), fur, 0, -0.12, 0);
      part(sh, S(0.065), sock, 0, -0.25, 0);
      this.arms.push(sh);
    }
    // tail
    this.tail = new THREE.Group(); this.tail.position.set(0, 0.45, -0.22); this.body.add(this.tail);
    const tg = new THREE.Group(); tg.rotation.x = -0.9; this.tail.add(tg);
    part(tg, S(), fur, 0, 0, -0.22, 0.15, 0.15, 0.3);
    part(tg, S(), cream, 0, 0.02, -0.48, 0.1, 0.1, 0.12);
    this.tailInner = tg;
    // scarf
    part(this.torso, new THREE.TorusGeometry(0.17, 0.07, 8, 18), '#c8302f', 0, 0.24, 0, 1, 1, 1, 0.02).rotation.x = Math.PI / 2;
    this.scarfTail = []; let prev = this.torso;
    const sg = new THREE.BoxGeometry(0.13, 0.09, 0.05);
    for (let i = 0; i < 5; i++) { const s = part(prev === this.torso ? this.torso : prev, sg, i % 2 ? '#a82424' : '#c8302f', 0, prev === this.torso ? 0.2 : -0.08, prev === this.torso ? -0.2 : 0, 1, 1, 1, 0.012); if (prev === this.torso) s.position.x = -0.08; this.scarfTail.push(s); prev = s; }
    // head
    this.head = new THREE.Group(); this.head.position.set(0, 0.98, 0.02); this.body.add(this.head);
    part(this.head, S(), fur, 0, 0, 0, 0.25, 0.23, 0.23);
    part(this.head, S(), cream, -0.12, -0.06, 0.12, 0.09, 0.08, 0.07, 0); part(this.head, S(), cream, 0.12, -0.06, 0.12, 0.09, 0.08, 0.07, 0);
    const sn = part(this.head, C(0.11, 0.26, 12), fur, 0, -0.05, 0.25); sn.rotation.x = Math.PI / 2;
    part(this.head, S(), cream, 0, -0.1, 0.24, 0.08, 0.04, 0.12, 0);
    part(this.head, S(0.04), '#1e1418', 0, -0.03, 0.39, 1, 0.8, 1, 0);
    this.eyes = [];
    for (const x of [-0.1, 0.1]) { const e = part(this.head, S(0.04), '#1e1418', x, 0.04, 0.2, 0.9, 1.2, 0.5, 0); part(e, S(0.012), '#ffffff', 0.012, 0.015, 0.03, 1, 1, 1, 0); this.eyes.push(e); }
    for (const x of [-0.13, 0.13]) { const ear = part(this.head, C(0.08, 0.2, 4), furD, x, 0.24, -0.02, 1, 1, 0.5); ear.rotation.z = -x * 2.2; part(ear, C(0.035, 0.08, 4), '#2a1a1a', 0, 0.06, 0.015, 1, 1, 0.6, 0); }
    // knitted hat with bobble, and the snow that collects on it
    this.hat = new THREE.Group(); this.hat.position.set(0, 0.1, -0.01); this.head.add(this.hat);
    const hatG = new THREE.SphereGeometry(0.23, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    part(this.hat, hatG, '#3f7a52', 0, 0, 0, 1.03, 1.1, 1.02);
    part(this.hat, new THREE.TorusGeometry(0.225, 0.04, 6, 20), '#2c5a3c', 0, 0.01, 0, 1, 1, 1, 0.015).rotation.x = Math.PI / 2;
    this.bobble = part(this.hat, S(0.08), '#f2ead8', 0, 0.28, -0.03);
    this.hatSnow = part(this.hat, new THREE.SphereGeometry(0.2, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#f6f6ff', 0, 0.12, 0, 1, 0.5, 1, 0);
    // a little pink tongue for catching snowflakes
    this.tongue = part(this.head, S(), '#e8707a', 0, -0.13, 0.28, 0.035, 0.02, 0.05, 0); this.tongue.visible = false;
    // things carried in both paws (basket of biscuits, sack of seed, a snowball)
    this.carryG = new THREE.Group(); this.carryG.position.set(0, 0.5, 0.3); this.body.add(this.carryG);
    const bk = this.carryItems = {};
    bk.basket = new THREE.Group(); part(bk.basket, new THREE.CylinderGeometry(0.16, 0.12, 0.12, 12), '#b0804a', 0, 0, 0);
    part(bk.basket, new THREE.TorusGeometry(0.13, 0.015, 5, 14, Math.PI), '#8a5a30', 0, 0.04, 0, 1, 1, 1, 0.008);
    part(bk.basket, new THREE.CylinderGeometry(0.15, 0.15, 0.03, 12), '#e8e0d0', 0, 0.06, 0, 1, 1, 1, 0);
    for (let i = 0; i < 4; i++) part(bk.basket, new THREE.CylinderGeometry(0.04, 0.04, 0.015, 10), '#d89a50', Math.cos(i * 1.6) * 0.07, 0.085, Math.sin(i * 1.6) * 0.07, 1, 1, 1, 0.006);
    bk.seed = new THREE.Group(); part(bk.seed, S(), '#c8a878', 0, 0, 0, 0.13, 0.16, 0.11); part(bk.seed, new THREE.TorusGeometry(0.05, 0.015, 5, 10), '#7a4a2a', 0, 0.14, 0, 1, 1, 1, 0).rotation.x = Math.PI / 2;
    bk.snowball = new THREE.Group(); part(bk.snowball, S(0.14), '#f2f4ff', 0, 0.02, 0);
    bk.cat = new THREE.Group();
    for (const k in bk) { bk[k].visible = false; this.carryG.add(bk[k]); }
    this.carry = null;
    this.pos = this.root.position; this.yaw = 0; this.phase = 0; this.blinkT = 2;
  }
  setCarry(kind) { this.carry = kind || null; for (const k in this.carryItems) this.carryItems[k].visible = k === kind; }
  // pose: 'stand' | 'walk' | 'sit' | 'warm' | 'knock' | 'listen'
  animate(t, dt, speed, pose, poseT, snow) {
    const walk = pose === 'walk', run = speed > 3.4;
    this.phase += speed * dt * 3.2;
    const ph = this.phase;
    const sw = walk ? (run ? 0.9 : 0.6) : 0;
    this.legs[0].rotation.x = Math.sin(ph) * sw; this.legs[1].rotation.x = -Math.sin(ph) * sw;
    this.legs[2].rotation.x = -Math.sin(ph) * sw; this.legs[3].rotation.x = Math.sin(ph) * sw;
    const bob = walk ? Math.abs(Math.sin(ph)) * (run ? 0.06 : 0.035) : Math.sin(t * 2) * 0.008;
    this.body.position.y = bob;
    this.body.rotation.x = walk ? (run ? 0.18 : 0.08) : 0;
    let aL = walk ? -Math.sin(ph) * 0.5 : 0.08, aR = walk ? Math.sin(ph) * 0.5 : 0.08;
    let headX = 0, headZ = 0, bodyY = 0;
    if (pose === 'warm') { aL = aR = -1.35 + Math.sin(t * 2.5) * 0.1; }
    if (pose === 'knock') { aR = -1.8 + (poseT < 0.7 ? Math.abs(Math.sin(poseT * 14)) * 0.5 : 0); }
    if (pose === 'listen') { headZ = 0.3; aL = -2.4; }
    if (pose === 'happy') { // hop for joy, paws in the air, twice
      const k = poseT < 1.2 ? Math.abs(Math.sin(poseT * Math.PI / 0.6)) : 0;
      bodyY = k * 0.32; aL = aR = -2.7 + Math.sin(t * 12) * 0.2; headX = -0.25;
      for (const l of this.legs) l.rotation.x = k * 0.6;
      this.body.rotation.z = Math.sin(poseT * 10) * 0.08 * k;
    } else this.body.rotation.z = 0;
    if (pose === 'eat') { aR = -2.3 + Math.abs(Math.sin(poseT * 9)) * 0.25; aL = -1.0; headX = 0.12 + Math.sin(poseT * 14) * 0.05; }
    if (pose === 'gaze') { headX = -0.55; aL = aR = 0.15; } // looking up, tongue out for snowflakes
    if (pose === 'push') { aL = aR = -1.2; this.body.rotation.x = 0.35; const p = poseT * 9; for (let i = 0; i < 4; i++) this.legs[i].rotation.x = Math.sin(p + (i % 2) * Math.PI) * 0.5; }
    if (pose === 'toss') { aR = -1.0 - Math.sin(Math.min(1, poseT * 2) * Math.PI) * 1.4; aL = -0.6; }
    if (this.carry && pose !== 'happy') { aL = aR = -1.15; }
    if (pose === 'sit') { bodyY = -0.22; for (const l of this.legs) l.rotation.x = -1.3; aL = aR = -0.4; headX = poseT > 6 ? 0.25 : 0.05; }
    this.arms[0].rotation.x = aL; this.arms[1].rotation.x = aR;
    this.arms[0].rotation.z = 0.15; this.arms[1].rotation.z = -0.15;
    this.body.position.y += bodyY;
    this.head.rotation.x = approach(this.head.rotation.x, headX + (walk ? 0 : Math.sin(t * 0.6) * 0.04), 5, dt);
    this.head.rotation.z = approach(this.head.rotation.z, headZ, 5, dt);
    this.tail.rotation.y = Math.sin(t * (walk ? 7 : 1.8)) * (walk ? 0.35 : 0.18);
    this.tail.rotation.x = walk ? -0.1 : 0;
    this.bobble.position.y = 0.28 + Math.abs(Math.sin(ph)) * (walk ? 0.03 : 0);
    // scarf trails and flutters
    for (let i = 0; i < this.scarfTail.length; i++) { const s = this.scarfTail[i]; s.rotation.x = 0.25 + Math.sin(t * 6 + i) * 0.12 * (walk ? 1.6 : 0.6) - (walk ? speed * 0.06 : 0); s.rotation.y = Math.sin(t * 3 + i * 0.7) * 0.2; }
    // blink (eyes squash), sleepy when sitting long by the fire
    this.blinkT -= dt; if (this.blinkT < -0.12) this.blinkT = 2 + Math.random() * 3;
    const closed = this.blinkT < 0 || (pose === 'sit' && poseT > 6) || (pose === 'happy' && poseT < 1.2);
    this.tongue.visible = pose === 'gaze' && Math.sin(t * 1.3) > -0.2;
    this.carryG.position.y = 0.5 + (walk ? Math.abs(Math.sin(ph)) * 0.03 : 0);
    for (const e of this.eyes) e.scale.y = closed ? 0.15 : 1.2;
    this.hatSnow.visible = snow > 0.05; this.hatSnow.scale.set(0.6 + snow * 0.45, 0.2 + snow * 0.6, 0.6 + snow * 0.45);
    this.root.rotation.y = this.yaw;
  }
}

// --- small creatures --------------------------------------------------------
export function bird(parent) {
  const g = new THREE.Group(); parent.add(g);
  part(g, S(), '#8a5a3a', 0, 0.08, 0, 0.08, 0.065, 0.11, 0.012);
  part(g, S(), '#d8c0a0', 0, 0.065, 0.03, 0.06, 0.045, 0.07, 0);
  const h = part(g, S(0.05), '#6a4630', 0, 0.14, 0.07, 1, 1, 1, 0.01);
  const bk = part(h, C(0.015, 0.05, 6), '#d8a040', 0, -0.005, 0.06, 1, 1, 1, 0); bk.rotation.x = Math.PI / 2;
  part(h, S(0.01), '#1a1010', 0.03, 0.01, 0.03, 1, 1, 1, 0); part(h, S(0.01), '#1a1010', -0.03, 0.01, 0.03, 1, 1, 1, 0);
  const tl = part(g, new THREE.BoxGeometry(0.05, 0.01, 0.09), '#5a3a28', 0, 0.1, -0.12, 1, 1, 1, 0); tl.rotation.x = 0.4;
  const wings = [];
  for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.06, 0.1, 0); g.add(w); part(w, new THREE.BoxGeometry(0.1, 0.012, 0.08), '#6a4630', s * 0.05, 0, 0, 1, 1, 1, 0.008); wings.push(w); }
  return { g, head: h, wings };
}
export function owl(parent) {
  const g = new THREE.Group(); parent.add(g);
  part(g, S(), '#6a5a50', 0, 0, 0, 0.2, 0.28, 0.2);
  part(g, S(), '#c8b8a0', 0, -0.02, 0.1, 0.13, 0.2, 0.11, 0);
  const head = new THREE.Group(); head.position.y = 0.3; g.add(head);
  part(head, S(), '#7a6a5a', 0, 0, 0, 0.18, 0.15, 0.17);
  const eyes = [];
  for (const x of [-0.07, 0.07]) { part(head, S(0.06), '#ffd060', x, 0.01, 0.14, 1, 1, 0.4, 0); eyes.push(part(head, S(0.028), '#1a1010', x, 0.01, 0.165, 1, 1, 0.5, 0)); }
  for (const x of [-0.1, 0.1]) { const t = part(head, C(0.04, 0.1, 4), '#5a4a40', x, 0.14, 0, 1, 1, 0.6, 0.01); t.rotation.z = -x * 3; }
  part(head, C(0.02, 0.05, 4), '#d8a040', 0, -0.04, 0.17, 1, 1, 1, 0).rotation.x = Math.PI;
  part(g, new THREE.SphereGeometry(0.16, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#f2f3fc', 0, 0.42, 0, 1, 0.4, 1, 0);
  return { g, head, eyes };
}
export function badger(parent) {
  // the baker: an old badger in a green dress, apron and orange headscarf
  const g = new THREE.Group(); parent.add(g);
  part(g, new THREE.CylinderGeometry(0.42, 0.55, 1.2, 14), '#5a7a3e', 0, 0.6, 0);
  part(g, new THREE.CylinderGeometry(0.36, 0.5, 1.0, 14, 1, true, -1, 2), '#e8dcc0', 0, 0.55, 0.06, 1, 1, 1, 0);
  part(g, S(), '#5a7a3e', 0, 1.2, 0, 0.42, 0.3, 0.36);
  const head = new THREE.Group(); head.position.set(0, 1.62, 0.05); g.add(head);
  part(head, S(), '#9a9296', 0, 0, 0, 0.3, 0.27, 0.3);
  part(head, S(), '#efe8dc', 0, -0.02, 0.15, 0.1, 0.22, 0.18, 0);
  for (const x of [-0.12, 0.12]) { part(head, S(), '#2e282c', x, 0.03, 0.19, 0.06, 0.2, 0.08, 0); part(head, S(0.035), '#f6f0e6', x, 0.02, 0.25, 1, 1, 0.5, 0); part(head, S(0.018), '#1a1416', x, 0.02, 0.28, 1, 1, 0.5, 0); }
  const sn = part(head, C(0.08, 0.2, 10), '#efe8dc', 0, -0.08, 0.3); sn.rotation.x = Math.PI / 2;
  part(head, S(0.04), '#1a1416', 0, -0.08, 0.41, 1, 1, 1, 0);
  part(head, new THREE.SphereGeometry(0.33, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#e08a2e', 0, 0.02, -0.02, 1, 0.95, 1.05);
  const knot = part(head, C(0.08, 0.2, 4), '#e08a2e', 0.0, -0.05, -0.3); knot.rotation.x = -2.2;
  // spectacles
  const spec = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 4, 12), MAT.col('#c8a050'));
  for (const x of [-0.07, 0.07]) { const s2 = spec.clone(); s2.position.set(x, -0.04, 0.33); head.add(s2); }
  const arms = [];
  for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 0.4, 1.3, 0.05); g.add(a); part(a, CAP(0.09, 0.5), '#5a7a3e', 0, -0.3, 0); part(a, S(0.1), '#e8e0d4', 0, -0.6, 0); arms.push(a); }
  return { g, head, arms };
}
export function dog(parent) {
  const g = new THREE.Group(); parent.add(g);
  part(g, S(), '#9a7048', 0, 0.22, 0, 0.55, 0.25, 0.32);
  const head = part(g, S(), '#a87a50', 0.55, 0.2, 0.05, 0.22, 0.18, 0.2);
  part(head, S(), '#c8a078', 0.8, -0.2, 0, 0.6, 0.5, 0.6, 0);
  part(head, S(0.12), '#2a1a1a', 1.35, -0.1, 0, 1, 0.8, 1, 0);
  const ear = part(head, S(), '#5a3a24', -0.1, -0.1, 0.9, 0.35, 0.7, 0.2, 0.01);
  const tail = new THREE.Group(); tail.position.set(-0.55, 0.25, 0); g.add(tail);
  part(tail, CAP(0.05, 0.35), '#9a7048', 0, 0, 0.2).rotation.x = Math.PI / 2;
  return { g, tail, ear };
}
export function cat(parent, col = '#d88a3a') {
  const g = new THREE.Group(); parent.add(g);
  part(g, S(), col, 0, 0.14, 0, 0.3, 0.15, 0.18);
  const head = part(g, S(), col, 0.28, 0.2, 0.05, 0.13, 0.12, 0.13);
  for (const z of [-0.07, 0.07]) { const e = part(head, C(0.4, 0.8, 4), col, 0.1, 0.8, z * 6, 1, 1, 0.6, 0.01); }
  const tail = new THREE.Group(); tail.position.set(-0.28, 0.12, 0); g.add(tail);
  part(tail, CAP(0.035, 0.3), col, 0, 0, 0.18).rotation.x = Math.PI / 2;
  return { g, tail, head };
}

// villagers: small animal folk out for the evening, some carrying lanterns
export function villager(parent, o = {}) {
  const g = new THREE.Group(); parent.add(g);
  const body = new THREE.Group(); g.add(body);
  const fur = o.fur || '#a8886a', coat = o.coat || '#6a4a7a', s = o.scale || 1;
  part(body, CAP(0.22, 0.42), coat, 0, 0.68, 0);
  part(body, new THREE.CylinderGeometry(0.2, 0.3, 0.35, 12), coat, 0, 0.42, 0);
  part(body, new THREE.TorusGeometry(0.16, 0.06, 6, 14), o.scarf || '#c8402f', 0, 0.98, 0, 1, 1, 1, 0.015).rotation.x = Math.PI / 2;
  const legs = [];
  for (const x of [-0.1, 0.1]) { const hip = new THREE.Group(); hip.position.set(x, 0.3, 0); body.add(hip); part(hip, CAP(0.06, 0.12), '#2a2230', 0, -0.12, 0); part(hip, S(), '#2a2230', 0, -0.27, 0.04, 0.07, 0.05, 0.1, 0.01); legs.push(hip); }
  const arms = [];
  for (const x of [-0.25, 0.25]) { const sh = new THREE.Group(); sh.position.set(x, 0.88, 0); body.add(sh); part(sh, CAP(0.06, 0.24), coat, 0, -0.16, 0); part(sh, S(0.065), fur, 0, -0.33, 0); arms.push(sh); }
  const head = new THREE.Group(); head.position.set(0, 1.22, 0.02); body.add(head);
  part(head, S(), fur, 0, 0, 0, 0.22, 0.21, 0.21);
  const sn = part(head, C(0.09, 0.18, 10), fur, 0, -0.05, 0.2); sn.rotation.x = Math.PI / 2;
  part(head, S(0.035), '#1e1418', 0, -0.04, 0.3, 1, 0.8, 1, 0);
  for (const x of [-0.08, 0.08]) { const e = part(head, S(0.032), '#1e1418', x, 0.04, 0.17, 0.9, 1.2, 0.5, 0); part(e, S(0.01), '#ffffff', 0.01, 0.012, 0.025, 1, 1, 1, 0); }
  if (o.ears === 'long') for (const x of [-0.07, 0.07]) { const e = part(head, CAP(0.045, 0.3), fur, x, 0.32, -0.02); e.rotation.z = -x * 1.5; }
  else if (o.ears === 'round') for (const x of [-0.15, 0.15]) part(head, S(0.07), fur, x, 0.16, 0, 1, 1, 0.5);
  else for (const x of [-0.12, 0.12]) { const e = part(head, C(0.07, 0.16, 4), fur, x, 0.2, 0, 1, 1, 0.5); e.rotation.z = -x * 2; }
  if (o.hat === 'top') { part(head, new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12), '#2a2230', 0, 0.28, -0.02); part(head, new THREE.CylinderGeometry(0.24, 0.24, 0.03, 14), '#2a2230', 0, 0.17, -0.02); }
  else if (o.hat) { part(head, new THREE.SphereGeometry(0.21, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), o.hat, 0, 0.08, -0.01, 1.02, 1.1, 1.02); part(head, S(0.06), '#f2ead8', 0, 0.32, -0.02); }
  let lantern = null;
  if (o.lantern) { lantern = new THREE.Group(); lantern.position.set(0, -0.42, 0.04); arms[1].add(lantern); part(lantern, new THREE.CylinderGeometry(0.004, 0.004, 0.12, 3), '#2a2230', 0, 0.02, 0, 1, 1, 1, 0); const gl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.1), MAT.glow('#ffd890')); gl.position.y = -0.1; lantern.add(gl); part(lantern, C(0.08, 0.06, 4), '#2a2230', 0, -0.01, 0, 1, 1, 1, 0); }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), new THREE.MeshBasicMaterial({ color: '#2a2a5a', transparent: true, opacity: 0.3, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; g.add(shadow);
  g.scale.setScalar(s); g.userData.npc = true;
  return { g, body, legs, arms, head, lantern };
}
