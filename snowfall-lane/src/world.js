// The village street in 3D: houses, church square, bridge, props and their
// little interactions. Layout follows the original lane (west -> east).
import * as THREE from '../vendor/three.module.min.js';
import { T } from './tex.js';
import { buildTown } from './town.js';
import { buildQuests } from './quests.js';
import { buildLife } from './life.js';
import { buildOutskirts } from './outskirts.js';
import { inCozyView } from './cozyshots.js';
import { COL, flatFace, MAT, Batch, boxG, tr, wobble, boxMap, snowCap, icicles, drift, fir, bareTree, lampPost, fence, barrel, crate, bench, halo, pool, Fire, V3, toon } from './build.js';
import { part, bird, owl } from './chars.js';

export const K = 1 / 36;
export const X = (v) => (v - 2200) * K;
export const STREET = { x0: -59, x1: 58, z0: -35.4, z1: 8.4 };
export const STREAM_X = -48.5;

export function groundY(x, z) {
  let h = 0;
  if (z < -44) h += (-44 - z) * 0.16 + 0.6 * noise1(x * 0.08, 3) * Math.min(1, (-44 - z) / 6);
  if (z > 16) h -= Math.min((z - 16) * 0.3, 8) - Math.max(0, z - 82) * 0.4;
  const sx = Math.abs(x - STREAM_X);
  if (sx < 3.4) h -= 1.6 * smooth(clamp((3.4 - sx) / 1.6, 0, 1));
  if (x > 59) h -= Math.min((x - 59) * 0.35, 9.5) - Math.max(0, x - 126) * 0.5; // the east valley: a slope, a flat floor with a lake, then the far hills
  if (x < -62) h += (-62 - x) * 0.2;
  return h;
}
export function walkY(x, z) {
  if (Math.abs(x - STREAM_X) < 4.6 && z > -5 && z < 6) return 0.12;
  return groundY(x, z);
}
export function zMin() { return STREET.z0; }

export const HOUSES = [
  { id: 'cottage', x: 640, w: 250, wallH: 150, mat: 'stone', wall: '#9a95b0', roof: 'eave', roofH: 95, seed: 11,
    door: { x: 0.36, w: 46, h: 82, style: 'arch', col: '#8a3f3c', wreath: true, mat: 'clear', lantern: -1 },
    windows: [{ x: 0.1, y: 52, w: 46, h: 46, lit: 1, style: 'cross', curtains: '#a33a4e', box: true }, { x: 0.64, y: 52, w: 50, h: 46, lit: 1, style: 'cross', curtains: '#a33a4e', box: true, kind: 'tree' }],
    chimneys: [{ x: 0.78, w: 26, h: 52, smoke: 1 }], melt: 0.5, enter: 'cottage' },
  { id: 'timber', x: 905, w: 215, wallH: 235, mat: 'timber', wall: '#cbbfc4', roof: 'gable', roofH: 120, seed: 23, jetty: true,
    door: { x: 0.18, w: 40, h: 78, style: 'plain', col: '#4a5a72', mat: 'clear' },
    windows: [{ x: 0.55, y: 40, w: 40, h: 44, lit: 0, style: 'lattice', shutters: '#4a6a96' }, { x: 0.2, y: 135, w: 40, h: 42, lit: 0, style: 'lattice', shutters: '#4a6a96', wake: true }, { x: 0.62, y: 135, w: 40, h: 42, lit: 0.45, style: 'lattice', shutters: '#4a6a96' }],
    chimneys: [{ x: 0.2, w: 22, h: 46, smoke: 0.35 }], melt: 0.2, knock: 'wake' },
  { id: 'bakery', x: 1360, w: 300, wallH: 205, mat: 'plaster', wall: '#e0c6a4', roof: 'eave', roofH: 100, seed: 37,
    door: { x: 0.72, w: 46, h: 88, style: 'glass', col: '#6b4530', mat: 'clear', lantern: 1 },
    windows: [{ x: 0.06, y: 95, w: 160, h: 82, lit: 1.2, style: 'shop', kind: 'bread' }, { x: 0.12, y: 22, w: 40, h: 40, lit: 0.8, style: 'cross', curtains: '#d7c27a' }, { x: 0.62, y: 22, w: 40, h: 40, lit: 0, style: 'cross' }],
    chimneys: [{ x: 0.28, w: 30, h: 60, smoke: 1.4 }, { x: 0.8, w: 22, h: 40, smoke: 0.5 }], melt: 0.85, awning: true, sign: 'pretzel', enter: 'bakery' },
  { id: 'narrow', x: 1675, w: 185, wallH: 270, mat: 'brick', wall: '#b07074', roof: 'gable', roofH: 115, seed: 41,
    door: { x: 0.56, w: 40, h: 80, style: 'arch', col: '#2f6152', mat: 'drift' },
    windows: [{ x: 0.12, y: 150, w: 56, h: 60, lit: 1, style: 'bay', curtains: '#5d7a4e', sil: 'cat' }, { x: 0.22, y: 40, w: 38, h: 48, lit: 0, style: 'arch' }, { x: 0.6, y: 40, w: 38, h: 48, lit: 0.6, style: 'arch', curtains: '#c4a050', sil: 'reader' }],
    chimneys: [{ x: 0.75, w: 22, h: 50, smoke: 0.8 }], melt: 0.4, knock: 'cat' },
  { id: 'church', x: 1890, w: 370, wallH: 185, mat: 'stone', wall: '#9696b2', roof: 'church', roofH: 115, seed: 53,
    door: { x: 0.42, w: 70, h: 112, style: 'church', col: '#5a3a30', mat: 'clear' },
    windows: [{ x: 0.08, y: 50, w: 40, h: 96, lit: 0.9, style: 'gothic' }, { x: 0.81, y: 50, w: 40, h: 96, lit: 0.9, style: 'gothic' }],
    chimneys: [], melt: 0.1, knock: 'listen' },
  { id: 'toys', x: 2600, w: 270, wallH: 195, mat: 'planks', wall: '#7fa0a0', roof: 'gable', roofH: 105, seed: 61,
    door: { x: 0.12, w: 44, h: 84, style: 'plain', col: '#a8463a', mat: 'clear', lantern: 1, wreath: true },
    windows: [{ x: 0.36, y: 90, w: 140, h: 76, lit: 1.1, style: 'shop', kind: 'toys' }, { x: 0.38, y: 18, w: 42, h: 40, lit: 0.7, style: 'cross', curtains: '#7a4c8c' }],
    chimneys: [{ x: 0.82, w: 22, h: 46, smoke: 0.9 }], melt: 0.6, sign: 'horse', enter: 'workshop' },
  { id: 'empty', x: 2890, w: 230, wallH: 180, mat: 'plaster', wall: '#a8a2a4', roof: 'eave', roofH: 90, seed: 71,
    door: { x: 0.42, w: 42, h: 80, style: 'plain', col: '#5b5554', mat: 'drift', boarded: true },
    windows: [{ x: 0.1, y: 50, w: 44, h: 46, lit: 0, style: 'boarded' }, { x: 0.72, y: 50, w: 44, h: 46, lit: 0, style: 'boarded' }],
    chimneys: [{ x: 0.3, w: 24, h: 44, smoke: 0 }], melt: 0, forSale: true, knock: 'hollow' },
  { id: 'bookbinder', x: 3200, w: 300, wallH: 250, mat: 'timber', wall: '#d2c2a6', roof: 'eave', roofH: 120, seed: 83, jetty: true,
    door: { x: 0.12, w: 42, h: 82, style: 'arch', col: '#3c5d78', mat: 'clear', lantern: 1 },
    windows: [{ x: 0.42, y: 140, w: 46, h: 46, lit: 0.5, style: 'lattice' }, { x: 0.72, y: 140, w: 46, h: 46, lit: 0, style: 'lattice', shutters: '#7b5a4a' }, { x: 0.18, y: 30, w: 42, h: 46, lit: 0.4, style: 'lattice' }, { x: 0.68, y: 30, w: 42, h: 46, lit: 0.3, style: 'lattice' }],
    dormer: { x: 0.45, lit: 1.1 }, chimneys: [{ x: 0.86, w: 28, h: 58, smoke: 1 }], melt: 0.45, sign: 'book', enter: 'attic' },
  { id: 'family', x: 3520, w: 220, wallH: 160, mat: 'planks', wall: '#b27a68', roof: 'gable', roofH: 95, seed: 97,
    door: { x: 0.58, w: 42, h: 80, style: 'plain', col: '#2c5c48', mat: 'clear', wreath: true, opens: true },
    windows: [{ x: 0.1, y: 50, w: 50, h: 46, lit: 1, style: 'cross', curtains: '#e0a640', box: true, sil: 'family' }],
    chimneys: [{ x: 0.3, w: 22, h: 40, smoke: 1 }], melt: 0.6, knock: 'peek' },
];

function archShape(w, h, gothic) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2);
  if (gothic) { s.quadraticCurveTo(w / 2, h - w * 0.1, 0, h + w * 0.25); s.quadraticCurveTo(-w / 2, h - w * 0.1, -w / 2, h - w / 2); }
  else s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return s;
}
function shapePlane(shape, w, h) {
  const g = new THREE.ShapeGeometry(shape, 12), p = g.attributes.position, uv = g.attributes.uv;
  let top = 0; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i));
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / top);
  return g;
}

export function buildVillage(scene, G) {
  const W = { lights: [], acts: [], boxes: [], circles: [], upd: [], chimneys: [], wins: {}, doors: {}, signs: [], prints: null };
  const B = new Batch();
  const root = new THREE.Group(); scene.add(root);
  const addLight = (pos, col, power = 1, dist = 7, flick = 0) => { const L = { pos, col: new THREE.Color(col), power, dist, flick }; W.lights.push(L); return L; };
  const act = (x, z, r, icon, go, o = {}) => { const a = Object.assign({ pos: V3(x, 0, z), r, icon, go, py: 2 }, o); W.acts.push(a); return a; };
  const circ = (x, z, r) => W.circles.push({ x, z, r });
  COL.circ = circ; COL.box = (x0, z0, x1, z1) => W.boxes.push({ x0, x1, z0, z1 });

  // ------------------------------------------------------------------ ground
  {
    const geo = new THREE.PlaneGeometry(190, 100, 190, 100); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -14);
    const p = geo.attributes.position, cols = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, groundY(x, z) + 0.06 * noise1(x * 0.7 + z * 1.3, 2));
      // painted wear: cart ruts, trodden lanes, cobbles peeking through in the square
      let k = 1, warm = 0;
      const rut = Math.exp(-((z - 0.6) ** 2) / 0.05) + Math.exp(-((z - 2.0) ** 2) / 0.05);
      if (x > -44 && x < 52) k -= rut * 0.13;
      const lane = Math.exp(-((z + 1.8 + Math.sin(x * 0.12) * 0.8) ** 2) / 0.9);
      if (x > -44 && x < 46) k -= lane * 0.08 * (0.6 + 0.4 * noise1(x * 0.3, 4));
      const sq = (x > 1.5 && x < 11 && z < -4 && z > -13) ? 1 : 0;
      if (sq && noise1(x * 1.7 + z * 2.3, 6) > 0.55) { k -= 0.2; warm = 0.25; }
      c.setRGB(k, k * (1 - warm * 0.1), k * (1 + 0.02 - warm * 0.2));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals(); boxMap(geo, 5);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: T.snow(), vertexColors: true }));
    root.add(m);
  }
  // frozen stream and the stone bridge (the tunnel runs along the stream)
  {
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 120), MAT.lam(T.ice(), '#ffffff', { }));
    ice.rotation.x = -Math.PI / 2; ice.position.set(STREAM_X, -1.42, -10); root.add(ice);
    T.ice().repeat.set(1, 20);
    const s = new THREE.Shape(); const bw = 8.6;
    const ex = 1.6; // the deck runs out in a gentle slope that sinks into the bank, so no raw stone edge is left standing
    s.moveTo(-bw / 2 - ex, -1.8); s.lineTo(-2.4, -1.8); s.lineTo(-2.4, -0.9); s.absellipse(0, -0.9, 2.4, 0.75, Math.PI, 0, true); // a flat arch: its crown stays under the deck, not through it s.lineTo(2.4, -1.8); s.lineTo(bw / 2 + ex, -1.8); s.lineTo(bw / 2 + ex, -0.7); s.lineTo(bw / 2, 0.1); s.lineTo(-bw / 2, 0.1); s.lineTo(-bw / 2 - ex, -0.7); s.lineTo(-bw / 2 - ex, -1.8);
    const g = new THREE.ExtrudeGeometry(s, { depth: 10.8, bevelEnabled: false, curveSegments: 14 }); tr(g, STREAM_X, 0, -5); wobble(g, 0.05, 1, 3);
    B.add(MAT.lam(T.stone('#9c9ab4', 2)), g, { map: 2 });
    // low parapets in light stone with a capping course and a pillar at each end, so they read as walls, not dark slabs
    const pStone = MAT.lam(T.stone('#c4bfd6', 2));
    for (const z of [-4.95, 5.65]) {
      const pg = boxG(bw, 0.7, 0.35, 2); tr(pg, STREAM_X, 0.45, z); wobble(pg, 0.03, 2, z); B.add(pStone, pg, { map: 2 });
      const cap = boxG(bw + 0.1, 0.12, 0.5); tr(cap, STREAM_X, 0.86, z); B.add(MAT.col('#d8d4e6'), cap);
      snowCap(B, STREAM_X, 0.93, z, bw - 0.6, 0.42, 0.14, 70 + z); icicles(B, STREAM_X - bw / 2 + 0.4, STREAM_X + bw / 2 - 0.4, 0.8, z + (z > 0 ? 0.26 : -0.26), 9, 1.2);
      for (const sx of [-1, 1]) {
        const px = STREAM_X + sx * (bw / 2 - 0.05);
        const pil = boxG(0.6, 1.25, 0.6, 2); tr(pil, px, 0.62, z); wobble(pil, 0.02, 2, px + z); B.add(pStone, pil, { map: 2 });
        const pc = boxG(0.72, 0.12, 0.72); tr(pc, px, 1.3, z); B.add(MAT.col('#d8d4e6'), pc);
        snowCap(B, px, 1.37, z, 0.6, 0.6, 0.16, 80 + px + z);
      }
    }
    icicles(B, STREAM_X - 2.3, STREAM_X + 2.3, -0.9, 5.85, 4, 1.4);
    W.boxes.push({ x0: STREAM_X - bw / 2 - 0.4, x1: STREAM_X + bw / 2 + 0.4, z0: 5.3, z1: 6.5 }, { x0: STREAM_X - bw / 2 - 0.4, x1: STREAM_X + bw / 2 + 0.4, z0: -5.6, z1: -4.6 });
    // a forgotten little skate on the ice
    const sk = new THREE.Group(); part(sk, new THREE.BoxGeometry(0.3, 0.12, 0.1), '#8a3a3a'); part(sk, new THREE.BoxGeometry(0.4, 0.02, 0.03), '#d0d4e0', 0, -0.07, 0); sk.position.set(STREAM_X + 0.6, -1.3, 9); sk.rotation.y = 0.7; root.add(sk);
  }

  // ------------------------------------------------------------------ houses
  for (const b of HOUSES) buildHouse(b);
  function wallMat(b) {
    if (b.mat === 'stone') return MAT.lam(T.stone(b.wall, b.seed));
    if (b.mat === 'brick') return MAT.lam(T.brick(b.wall, b.seed));
    if (b.mat === 'planks') return MAT.lam(T.planks(b.wall, b.seed));
    return MAT.lam(T.plaster(b.wall, b.seed));
  }
  function buildHouse(b) {
    const x0 = X(b.x), w = b.w * K, h = b.wallH * K, church = b.roof === 'church';
    const FZ = church ? -8 : -5, D = church ? 9 : 6, cx = x0 + w / 2, zc = FZ - D / 2;
    const wm = wallMat(b), dark = MAT.col('#3a2c36'), r = rng(b.seed);
    W.wins[b.id] = [];
    const faceZ = (y) => (b.jetty ? (y > h * 0.5 ? FZ + 0.2 : FZ - 0.15) : FZ);
    // walls
    if (b.jetty) {
      let g = boxG(w - 0.3, h * 0.5, D - 0.3, 1.2); tr(g, cx, h * 0.25, zc); wobble(g, 0.05, 0.6, b.seed); flatFace(g, 'z', FZ - 0.15); B.add(wm, g, { map: 3 });
      g = boxG(w + 0.2, h * 0.5, D + 0.4, 1.2); tr(g, cx, h * 0.75, zc + 0.0); wobble(g, 0.06, 0.6, b.seed + 1); flatFace(g, 'z', FZ + 0.2); B.add(wm, g, { map: 3 });
      for (let x = x0; x < x0 + w; x += 0.5) { const e = boxG(0.2, 0.2, 0.3); tr(e, x + 0.1, h * 0.5 - 0.05, FZ + 0.1); B.add(dark, e); }
      snowCap(B, cx, h * 0.5 + 0.03, FZ + 0.3, w + 0.2, 0.25, 0.1, b.seed + 2); icicles(B, x0, x0 + w, h * 0.5, FZ + 0.4, b.seed);
    } else { const g = boxG(w, h, D, 1.2); tr(g, cx, h / 2, zc); wobble(g, 0.05, 0.6, b.seed); flatFace(g, 'z', FZ); B.add(wm, g, { map: 3 }); }
    // plinth darkened by wet snow and quoins on stone / brick corners
    { const g = boxG(w + 0.06, 0.4, 0.1); tr(g, cx, 0.2, faceZ(0) + 0.03); B.add(MAT.lam(T.stone('#6a6680', 7)), g, { map: 2 }); }
    if (b.mat === 'stone' || b.mat === 'brick') for (let y = 0.5, i = 0; y < h - 0.3; y += 0.5, i++) for (const xx of [x0 + 0.2, x0 + w - 0.2]) { const g = boxG(i % 2 ? 0.45 : 0.32, 0.42, 0.08); tr(g, xx, y, FZ + 0.04); wobble(g, 0.02, 3, y + xx); B.add(MAT.col(shade(b.wall, 0.15)), g); }
    if (b.mat === 'timber') { // half-timbering on the façade
      const beam = (x, y, w2, h2, rz = 0, z) => { const g = boxG(w2, h2, 0.1); tr(g, x, y, z, 0, 0, rz); wobble(g, 0.02, 2, x + y); B.add(MAT.lam(T.wood('#3e2c34', 3)), g, { map: 1 }); };
      for (const [y0, y1, z, ww, xs] of [[0, h * 0.5, faceZ(0) + 0.05, w - 0.3, x0 + 0.15], [h * 0.5, h, faceZ(h) + 0.05, w + 0.2, x0 - 0.1]]) {
        beam(xs + ww / 2, y1 - 0.08, ww, 0.16, 0, z); beam(xs + ww / 2, y0 + 0.08, ww, 0.16, 0, z);
        const n = Math.max(2, Math.round(ww / 1.4));
        for (let i = 0; i <= n; i++) {
          const x = xs + ww * i / n; beam(x, (y0 + y1) / 2, 0.16, y1 - y0, 0, z);
          if (i < n && r() < 0.55) { const dx = ww / n, dy = y1 - y0; beam(x + dx / 2, (y0 + y1) / 2, 0.13, Math.hypot(dx, dy) * 0.92, (r() < 0.5 ? 1 : -1) * Math.atan2(dx, dy), z); }
        }
      }
    }
    buildRoof(b, x0, w, h, FZ, D, cx, zc);
    for (const wd of b.windows) buildWindow(b, wd, x0, w, h, faceZ);
    buildDoor(b, x0, w, h, faceZ(0.5));
    // snow drifts banked along the base of the walls
    for (let x = x0; x < x0 + w; x += 1.2 + r()) drift(B, x + 0.5, FZ + 0.25, 1.6 + r(), 0.25 + r() * 0.2, 0.9, b.seed + x);
    W.boxes.push({ x0: x0 - 0.25, x1: x0 + w + 0.25, z0: FZ - D - 0.4, z1: (b.jetty ? FZ + 1.1 : FZ + 1.05) });
    if (b.awning) {
      const ax0 = x0 + 0.1, aw = w * 0.6, ay = h * 0.38;
      const g = boxG(aw, 0.05, 1.3); tr(g, ax0 + aw / 2, ay, FZ + 0.6, 0.42, 0, 0); B.add(MAT.lam(T.stripes('#e8dcc0', '#a83a3a')), g);
      const sg = boxG(aw + 0.1, 0.16, 1.3, 3); tr(sg, ax0 + aw / 2, ay + 0.1, FZ + 0.6, 0.42, 0, 0); wobble(sg, 0.06, 2, 4); B.add(MAT.snow(), sg, { map: 3 });
      const fr = new THREE.CylinderGeometry(0.07, 0.07, aw, 6); tr(fr, ax0 + aw / 2, ay - 0.28, FZ + 1.2, 0, 0, Math.PI / 2); B.add(MAT.col('#a83a3a'), fr);
      icicles(B, ax0, ax0 + aw, ay - 0.32, FZ + 1.24, 5, 1.2);
    }
    if (b.sign) buildSign(b, x0, w, h, FZ);
    if (b.forSale) {
      const sx = x0 + w * 0.82; let g = boxG(0.08, 1.4, 0.08); tr(g, sx, 0.6, FZ + 1.0, 0, 0, 0.08); B.add(MAT.col('#4a3a30'), g);
      const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), MAT.lam(T.sign('sale'))); bd.position.set(sx + 0.06, 1.25, FZ + 1.05); bd.rotation.z = 0.08; root.add(bd);
      snowCap(B, sx + 0.06, 1.6, FZ + 1.05, 1.0, 0.08, 0.08, 12);
    }
    if (church) buildTower(b, x0, w, h, FZ, D, cx);
  }
  function buildRoof(b, x0, w, h, FZ, D, cx, zc) {
    const o = 0.45, rh = b.roofH * K, tile = MAT.lam(T.tiles('#5b4a5e', b.seed)), snowT = MAT.lam(T.roofSnow(b.seed, b.melt));
    const gable = b.roof !== 'eave';
    const tri = (x, z, ry, a, bb, mat) => { const s = new THREE.Shape(); s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(0, bb); s.lineTo(-a, 0); const g = new THREE.ShapeGeometry(s); tr(g, x, h - 0.01, z, 0, ry, 0); B.add(mat, g, { map: 3 }); };
    const slab = (len, wid, px, py, pz, rx, rz, seed) => {
      let g = boxG(wid, 0.22, len, 0.8); tr(g, px, py, pz, rx, 0, rz); B.add(tile, g, { map: 2 });
      g = boxG(wid + 0.12, 0.26, len + 0.1, 2); tr(g, 0, 0.2, 0); tr(g, px, py, pz, rx, 0, rz); wobble(g, 0.06, 1.2, seed); B.add(snowT, g, { map: 4 });
    };
    if (!gable) {
      const run = D / 2 + o, L = Math.hypot(run, rh), a = Math.atan2(rh, run);
      slab(L, w + 2 * o, cx, h + rh / 2 - 0.05, FZ + o - run / 2, a, 0, b.seed);
      slab(L, w + 2 * o, cx, h + rh / 2 - 0.05, FZ - D - o + run / 2, -a, 0, b.seed + 1);
      for (const x of [x0, x0 + w]) tri(x, zc, Math.PI / 2, D / 2, rh, MAT.lam(T.plaster(shade(b.wall, -0.1), b.seed)));
      // thick rounded snow lip at the eave + icicles
      const lip = new THREE.CylinderGeometry(0.2, 0.22, w + 2 * o + 0.15, 8, 4); tr(lip, cx, h + 0.02, FZ + o, 0, 0, Math.PI / 2); wobble(lip, 0.08, 1.6, b.seed); B.add(MAT.snow(), lip, { map: 3 });
      icicles(B, x0 - o, x0 + w + o, h - 0.15, FZ + o + 0.1, b.seed, 1.4);
      const ridge = new THREE.CylinderGeometry(0.22, 0.22, w + 2 * o, 8, 4); tr(ridge, cx, h + rh + 0.08, zc, 0, 0, Math.PI / 2); wobble(ridge, 0.08, 1.4, b.seed + 3); B.add(MAT.snow(), ridge, { map: 3 });
      if (b.dormer) {
        const dx = x0 + w * b.dormer.x, dz = FZ - 0.6, dy = h + rh * 0.35;
        let g = boxG(1.3, 1.1, 1.6); tr(g, dx, dy, dz); B.add(MAT.lam(T.plaster(b.wall, 5)), g, { map: 3 });
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), MAT.basic(T.windowGlass('lit', null, 7, true))); glass.position.set(dx, dy, dz + 0.81); root.add(glass);
        addLight(V3(dx, dy, dz + 1.4), '#ffbe6a', 0.6, 5, 0.3); halo(root, V3(dx, dy, dz + 1.2), '#ffb060', 1.6);
        const s = new THREE.Shape(); s.moveTo(-0.9, 0); s.lineTo(0.9, 0); s.lineTo(0, 0.8); s.lineTo(-0.9, 0);
        g = new THREE.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: false }); tr(g, dx, dy + 0.55, dz - 0.9); B.add(snowT, g, { map: 2 });
        icicles(B, dx - 0.8, dx + 0.8, dy + 0.5, dz + 0.92, 8, 2);
      }
    } else {
      const run = w / 2 + o, L = Math.hypot(run, rh), a = Math.atan2(rh, run);
      slab(D + 2 * o, L, x0 - o + run / 2, h + rh / 2 - 0.05, zc, 0, a, b.seed);
      slab(D + 2 * o, L, x0 + w + o - run / 2, h + rh / 2 - 0.05, zc, 0, -a, b.seed + 1);
      const gm = b.mat === 'brick' ? MAT.lam(T.brick(b.wall, b.seed)) : b.mat === 'stone' ? MAT.lam(T.stone(b.wall, b.seed)) : b.mat === 'planks' ? MAT.lam(T.planks(b.wall, b.seed)) : MAT.lam(T.plaster(b.wall, b.seed));
      const fz = b.jetty ? FZ + 0.2 : FZ;
      tri(cx, fz, 0, w / 2 + (b.jetty ? 0.1 : 0), rh, gm); tri(cx, FZ - D - (b.jetty ? 0.2 : 0), Math.PI, w / 2, rh, gm);
      // bargeboards with snow along them
      for (const s of [-1, 1]) {
        const g = boxG(L + 0.1, 0.18, 0.12); tr(g, cx + s * (run / 2) - s * 0.02, h + rh / 2, fz + o + 0.02, 0, 0, -s * a); B.add(MAT.col(church(b) ? '#55546e' : '#5a3a48'), g);
        const sn = new THREE.CylinderGeometry(0.16, 0.18, L, 8, 4); tr(sn, cx + s * (run / 2), h + rh / 2 + 0.16, fz + o, 0, 0, Math.PI / 2 - s * a); wobble(sn, 0.06, 1.6, b.seed + s); B.add(MAT.snow(), sn, { map: 3 });
      }
      for (const s of [-1, 1]) icicles(B, s < 0 ? x0 - o : x0 + w - 0.2, s < 0 ? x0 + 0.2 : x0 + w + o, h - 0.05, fz + 0.3, b.seed + s, 1.5);
      const eaveL = new THREE.CylinderGeometry(0.18, 0.2, D + 2 * o, 8, 4);
      for (const x of [x0 - o, x0 + w + o]) { const g = eaveL.clone(); tr(g, x, h + 0.05, zc, Math.PI / 2); wobble(g, 0.07, 1.5, x); B.add(MAT.snow(), g, { map: 3 }); }
      if (!church(b)) { // little attic window in the gable
        const aw = 0.6, ay = h + rh * 0.42;
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(aw, aw), MAT.lam(T.windowGlass('dark', null, 3))); glass.position.set(cx, ay, fz + 0.02); root.add(glass);
        const f = boxG(aw + 0.14, 0.1, 0.2); tr(f, cx, ay - aw / 2 - 0.05, fz + 0.08); B.add(MAT.col('#e0d5c4'), f); snowCap(B, cx, ay - aw / 2, fz + 0.1, aw + 0.1, 0.2, 0.06, 3);
      }
    }
    for (const c of b.chimneys) {
      const chx = x0 + w * c.x, cw = c.w * K * 1.2;
      const chz = gable ? zc + D * 0.15 : FZ - D * 0.28;
      const yr = gable ? h + rh * (1 - Math.abs(chx - cx) / (w / 2 + o)) : h + rh * (1 - Math.abs(chz - zc) / (D / 2 + o));
      const top = yr + c.h * K * 1.1 + 0.2;
      let g = boxG(cw, top - h, cw, 2); tr(g, chx, (top + h) / 2, chz); wobble(g, 0.03, 2, chx); B.add(MAT.lam(T.brick('#8a5058', 9)), g, { map: 2 });
      g = boxG(cw + 0.16, 0.14, cw + 0.16); tr(g, chx, top + 0.05, chz); B.add(MAT.col('#5a3640'), g);
      if (c.smoke) { const e = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.08, cw - 0.08), MAT.glow('#5a2a1a')); e.rotation.x = -Math.PI / 2; e.position.set(chx, top + 0.125, chz); root.add(e); W.chimneys.push({ pos: V3(chx, top + 0.25, chz), amt: c.smoke }); }
      else snowCap(B, chx, top + 0.12, chz, cw + 0.2, cw + 0.2, 0.22, c.x * 10);
      drift(B, chx, chz + cw / 2 + 0.1, cw + 0.4, 0.25, 0.4, 7);
      const d2 = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2); tr(d2, chx, yr - 0.05, chz + (gable ? 0 : cw / 2 + 0.05), 0.4, 0, 0, cw / 2 + 0.25, 0.3, 0.35); B.add(MAT.snow(), d2, { map: 3 });
    }
  }
  function church(b) { return b.roof === 'church'; }
  function buildTower(b, x0, w, h, FZ, D, cx) {
    const tw = 2.4, tz = FZ - 1.6, tTop = h + b.roofH * K + 3.2;
    const sm = MAT.lam(T.stone(b.wall, b.seed + 3));
    let g = boxG(tw, tTop, tw, 1); tr(g, cx, tTop / 2, tz); wobble(g, 0.04, 0.8, 5); B.add(sm, g, { map: 3 });
    // belfry opening with a bell that swings when it tolls
    g = boxG(1.0, 1.3, 0.1); tr(g, cx, tTop - 1.0, tz + tw / 2 + 0.01); B.add(MAT.col('#151328'), g);
    snowCap(B, cx, tTop - 1.68, tz + tw / 2 + 0.1, 1.2, 0.25, 0.08, 4);
    const bell = new THREE.Group(); bell.position.set(cx, tTop - 0.5, tz + tw / 2 - 0.2); root.add(bell);
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.38, 0.6, 12, 1, true), MAT.col('#b08a3a')); bm.position.y = -0.4; bm.material.side = THREE.DoubleSide; bell.add(bm);
    W.bell = bell;
    // clock
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), MAT.basic(T.clockFace(), '#d8ccb0')); clock.position.set(cx, tTop - 2.6, tz + tw / 2 + 0.03); root.add(clock);
    for (const [len, ang, wid] of [[0.32, -0.45, 0.06], [0.45, 0.05, 0.035]]) { const hnd = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.02), MAT.col('#1a1420')); hnd.geometry.translate(0, len / 2, 0); hnd.position.copy(clock.position).add(V3(0, 0, 0.02)); hnd.rotation.z = ang; root.add(hnd); }
    addLight(V3(cx, tTop - 2.6, tz + tw / 2 + 0.6), '#ffe2a0', 0.25, 3);
    // spire with snow streaks and weathervane
    g = new THREE.ConeGeometry(tw * 0.78, 5.2, 4, 3); tr(g, cx, tTop + 2.6, tz, 0, Math.PI / 4, 0); B.add(MAT.lam(T.tiles('#4a4a6e', 4)), g, { map: 1.5 });
    g = new THREE.ConeGeometry(tw * 0.8, 3.2, 4, 2, true); tr(g, cx, tTop + 1.3, tz, 0, Math.PI / 4 + 0.02, 0); wobble(g, 0.1, 2, 9); B.add(MAT.snow(), g, { map: 3 });
    snowCap(B, cx, tTop, tz, tw + 0.2, tw + 0.2, 0.2, 5);
    g = new THREE.CylinderGeometry(0.025, 0.025, 1.0); tr(g, cx, tTop + 5.6, tz); B.add(MAT.col('#2a2230'), g);
    g = new THREE.BoxGeometry(0.5, 0.25, 0.03); tr(g, cx + 0.1, tTop + 5.9, tz); B.add(MAT.col('#2a2230'), g);
    // rose window in the gable
    const rose = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), MAT.basic(T.stained(), '#ffffff')); rose.position.set(cx, h + 1.25, FZ + 0.03); root.add(rose);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.08, 6, 24), MAT.col('#d8cfb8')); ring.position.copy(rose.position); root.add(ring);
    halo(root, V3(cx, h + 1.25, FZ + 0.4), '#ffd8a0', 2.4);
    W.church = { cx, FZ };
  }
  function buildWindow(b, wd, x0, w, h, faceZ) {
    const ww = wd.w * K, wh = wd.h * K, wx = x0 + w * wd.x + ww / 2, wyTop = h - wd.y * K, wy = wyTop - wh / 2;
    let fz = faceZ(wy);
    const frame = MAT.col(wd.style === 'shop' ? '#5d3d2c' : '#ece2d2'), r = rng(b.seed + wd.x * 100);
    if (wd.style === 'boarded') {
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), MAT.col('#1b1a2c')); gl.position.set(wx, wy, fz + 0.02); root.add(gl);
      for (let i = 0; i < 3; i++) { const g = boxG(ww + 0.25, 0.2, 0.05); tr(g, wx, wy - wh / 3 + i * wh / 3, fz + 0.07, 0, 0, (r() - 0.5) * 0.35); B.add(MAT.lam(T.wood('#8a7660', 6)), g, { map: 1 }); }
      snowCap(B, wx, wy + wh / 2 + 0.05, fz + 0.05, ww + 0.3, 0.15, 0.07, b.seed + 31);
      return;
    }
    if (wd.style === 'bay') { const g = boxG(ww + 0.5, wh + 0.5, 0.55); tr(g, wx, wy, fz + 0.27); B.add(MAT.lam(T.wood('#6a3a42', 4)), g, { map: 1 }); fz += 0.56; snowCap(B, wx, wy + wh / 2 + 0.25, fz - 0.27, ww + 0.6, 0.6, 0.2, 9); }
    const kind = wd.lit > 0 ? (wd.kind || 'lit') : 'dark';
    let gl;
    if (wd.style === 'gothic') { gl = new THREE.Mesh(shapePlane(archShape(ww, wh, true), ww, wh), MAT.basic(T.stained(), '#e8d8c8')); gl.position.set(wx, wy - wh / 2, fz + 0.02); }
    else if (wd.style === 'arch') { gl = new THREE.Mesh(shapePlane(archShape(ww, wh, false), ww, wh), kind === 'dark' ? MAT.lam(T.windowGlass('dark', null, b.seed)) : MAT.basic(T.windowGlass(kind, wd.curtains || null, b.seed))); gl.position.set(wx, wy - wh / 2, fz + 0.02); }
    else {
      const tex = T.windowGlass(kind, wd.curtains || null, b.seed, wd.style === 'lattice');
      gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), kind === 'dark' ? MAT.lam(tex) : MAT.basic(tex, wd.lit < 0.6 ? '#b08a78' : '#ffffff')); gl.position.set(wx, wy, fz + 0.02);
    }
    root.add(gl);
    W.wins[b.id].push({ mesh: gl, wd, pos: V3(wx, wy, fz) });
    // frame bars, mullions, sill
    const bar = (x, y, bw, bh, d = 0.1) => { const g = boxG(bw, bh, d); tr(g, x, y, fz + 0.04); B.add(frame, g); };
    if (wd.style !== 'arch' && wd.style !== 'gothic') { bar(wx, wy + wh / 2 + 0.04, ww + 0.16, 0.08); bar(wx - ww / 2 - 0.04, wy, 0.08, wh); bar(wx + ww / 2 + 0.04, wy, 0.08, wh); }
    if (wd.style === 'cross' || wd.style === 'bay') { bar(wx, wy, 0.05, wh, 0.06); bar(wx, wy + wh * 0.04, ww, 0.05, 0.06); }
    if (wd.style === 'shop') { bar(wx - ww / 6, wy, 0.06, wh, 0.06); bar(wx + ww / 6, wy, 0.06, wh, 0.06); }
    if (wd.style === 'arch' || wd.style === 'gothic') bar(wx, wy, 0.05, wh, 0.06);
    const sill = boxG(ww + 0.3, 0.09, 0.26); tr(sill, wx, wy - wh / 2 - 0.05, fz + 0.12); B.add(MAT.col('#d8cbb8'), sill);
    snowCap(B, wx, wy - wh / 2, fz + 0.14, ww + 0.3, 0.26, 0.09, b.seed + wd.x * 10);
    icicles(B, wx - ww / 2, wx + ww / 2, wy - wh / 2 - 0.1, fz + 0.25, b.seed + wd.y, 1.2);
    if (wd.style === 'shop') { snowCap(B, wx, wy + wh / 2 + 0.08, fz + 0.1, ww + 0.2, 0.2, 0.12, 4); icicles(B, wx - ww / 2, wx + ww / 2, wy + wh / 2, fz + 0.2, 3, 1.6); }
    if (wd.shutters) for (const s of [-1, 1]) { const g = boxG(ww * 0.45, wh + 0.1, 0.05); tr(g, wx + s * (ww / 2 + ww * 0.25 + 0.08), wy, fz + 0.05); B.add(MAT.lam(T.planks(wd.shutters, 12)), g, { map: 1 }); }
    if (wd.box) {
      const g = boxG(ww + 0.12, 0.24, 0.26); tr(g, wx, wy - wh / 2 - 0.24, fz + 0.16); B.add(MAT.lam(T.wood('#6a4030', 13)), g, { map: 1 });
      snowCap(B, wx, wy - wh / 2 - 0.12, fz + 0.16, ww + 0.1, 0.24, 0.1, 6);
      for (let i = 0; i < 4; i++) { const st = new THREE.CylinderGeometry(0.012, 0.012, 0.3); tr(st, wx - ww / 2 + 0.1 + i * ww / 4, wy - wh / 2 + 0.02, fz + 0.16, 0, 0, (r() - 0.5) * 0.5); B.add(MAT.col('#2f3b2c'), st); }
    }
    if (wd.lit > 0) {
      const col = wd.style === 'gothic' ? '#ffd8a0' : '#ffb45c';
      halo(root, V3(wx, wy, fz + 0.35), col, Math.max(ww, wh) * 1.9 * Math.min(1, wd.lit));
      pool(root, wx, fz + 1.3, '#ffa850', Math.max(1.8, ww * 1.6) * Math.min(1, wd.lit + 0.2));
      addLight(V3(wx, wy, fz + 1.0), '#ffb060', 0.8 * wd.lit, 6, wd.style === 'shop' ? 0 : 0.25);
    }
    // living silhouettes behind the glass
    if (wd.sil === 'cat') {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: T.sil('cat'), transparent: true, depthWrite: false })); c.position.set(wx + 0.2, wy - wh / 2 + 0.25, fz + 0.03); root.add(c);
      const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: T.sil('tail'), transparent: true, depthWrite: false })); tl.geometry.translate(0.02, 0.2, 0); tl.position.set(wx + 0.05, wy - wh / 2 + 0.05, fz + 0.035); root.add(tl);
      const st = { gone: 0 }; W.catWin = st;
      W.upd.push((t, dt) => { st.gone = Math.max(0, st.gone - dt); c.visible = tl.visible = st.gone <= 0; tl.rotation.z = 0.5 + Math.sin(t * 2) * 0.35; });
    } else if (wd.sil === 'reader') {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), new THREE.MeshBasicMaterial({ map: T.sil('reader'), transparent: true, depthWrite: false })); c.position.set(wx - 0.1, wy - wh / 2 + 0.36, fz + 0.03); root.add(c);
      W.upd.push((t) => { c.position.x = wx - 0.1 + Math.sin(t * 0.2) * 0.04; });
    } else if (wd.sil === 'family') {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: T.sil('person'), transparent: true, depthWrite: false })); p.position.set(wx, wy - wh / 2 + 0.3, fz + 0.03); root.add(p);
      const k = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({ map: T.sil('child'), transparent: true, depthWrite: false })); k.position.set(wx - 0.4, wy - wh / 2 + 0.2, fz + 0.035); root.add(k);
      W.upd.push((t) => { p.position.x = wx + 0.1 + Math.sin(t * 0.25) * 0.22; k.position.y = wy - wh / 2 + 0.2 + Math.abs(Math.sin(t * 4)) * 0.12; });
    }
    if (wd.wake) { // asleep upstairs: wakes when someone knocks
      const peek = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: T.sil('person'), transparent: true, depthWrite: false })); peek.position.set(wx, wy - 0.05, fz + 0.03); peek.visible = false; root.add(peek);
      W.wake = { mesh: gl, peek, dark: gl.material, lit: MAT.basic(T.windowGlass('lit', null, 99, true)), pos: V3(wx, wy, fz + 0.9), light: null };
    }
  }
  function buildDoor(b, x0, w, h, fz) {
    const d = b.door, dw = d.w * K, dh = d.h * K, dcx = x0 + w * d.x + dw / 2;
    const arch = d.style === 'arch' || d.style === 'church';
    const shape = arch ? archShape(dw, dh) : (() => { const s = new THREE.Shape(); s.moveTo(-dw / 2, 0); s.lineTo(dw / 2, 0); s.lineTo(dw / 2, dh); s.lineTo(-dw / 2, dh); s.lineTo(-dw / 2, 0); return s; })();
    const surround = arch ? archShape(dw + 0.3, dh + 0.15) : (() => { const s = new THREE.Shape(); s.moveTo(-dw / 2 - 0.15, 0); s.lineTo(dw / 2 + 0.15, 0); s.lineTo(dw / 2 + 0.15, dh + 0.15); s.lineTo(-dw / 2 - 0.15, dh + 0.15); s.lineTo(-dw / 2 - 0.15, 0); return s; })();
    surround.holes.push(new THREE.Path(shape.getPoints(10)));
    let g = new THREE.ExtrudeGeometry(surround, { depth: 0.2, bevelEnabled: false, curveSegments: 10 }); tr(g, dcx, 0, fz - 0.04); B.add(MAT.col(d.style === 'church' ? '#7c7a96' : '#e2d6c2'), g);
        const leafMat = MAT.lam(T.planks(d.col, 21 + b.seed));
    const leafGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false, curveSegments: 10 }); boxMap(leafGeo, 1.2);
    if (d.opens) {
      // hinged leaf + warm room behind it, used when the family peeks out
      const back = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), MAT.glow('#ffcf7a')); back.position.set(dcx, dh / 2, fz + 0.006); root.add(back);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: T.sil('face'), transparent: true, depthWrite: false })); face.position.set(dcx + dw * 0.25, 0.75, fz + 0.012); root.add(face);
      const pivot = new THREE.Group(); pivot.position.set(dcx - dw / 2, 0, fz - 0.03); root.add(pivot);
      const leaf = new THREE.Mesh(leafGeo, leafMat); leaf.geometry.translate(dw / 2, 0, 0); pivot.add(leaf);
      const st = { open: 0, target: 0, light: addLight(V3(dcx, 1, fz + 1.2), '#ffbe6a', 0, 6) };
      W.familyDoor = st;
      W.upd.push((t, dt) => { st.open = approach(st.open, st.target, 4, dt); pivot.rotation.y = -st.open * 1.0; st.light.power = st.open * 1.2; face.visible = st.open > 0.3; });
    } else { tr(leafGeo, dcx, 0, fz - 0.03); B.add(leafMat, leafGeo); }
    if (d.style === 'glass') { const gp = new THREE.Mesh(new THREE.PlaneGeometry(dw * 0.6, dh * 0.35), MAT.basic(T.windowGlass('lit', null, 31))); gp.position.set(dcx, dh * 0.72, fz + 0.06); root.add(gp); }
    if (d.style === 'church') {
      for (const y of [dh * 0.4, dh * 0.75]) { const s2 = boxG(dw, 0.08, 0.04); tr(s2, dcx, y, fz + 0.07); B.add(MAT.col('#1e1a24'), s2); }
      const s2 = boxG(0.05, dh, 0.04); tr(s2, dcx, dh / 2, fz + 0.07); B.add(MAT.col('#1e1a24'), s2);
      for (const s of [-1, 1]) { const rg = new THREE.TorusGeometry(0.12, 0.025, 5, 14); tr(rg, dcx + s * 0.25, dh * 0.55, fz + 0.09); B.add(MAT.col('#2a2430'), rg); }
    } else { const k2 = new THREE.SphereGeometry(0.05, 8, 6); tr(k2, dcx + dw / 2 - 0.15, dh * 0.5, fz + 0.08); B.add(MAT.col('#d4b062'), k2); }
    // doorstep
    g = boxG(dw + 0.6, 0.18, 0.6); tr(g, dcx, 0.09, fz + 0.3); wobble(g, 0.03, 2, 1); B.add(MAT.lam(T.stone('#8a88a4', 4)), g, { map: 1.5 });
    if (d.mat === 'drift') drift(B, dcx, fz + 0.4, dw + 1.6, dh * 0.42, 1.8, b.seed + 5);
    if (d.wreath) {
      const wy = arch ? dh - dw * 0.45 : dh - 0.45;
      const rg = new THREE.TorusGeometry(0.22, 0.08, 6, 18); tr(rg, dcx, wy, fz + 0.1); wobble(rg, 0.03, 8, 2); B.add(MAT.lam(T.needles('#2f6a3e', 5)), rg, { map: 0.3 });
      const r = rng(b.seed); for (let i = 0; i < 6; i++) { const a = r() * 6.28, bb = new THREE.SphereGeometry(0.03, 6, 4); tr(bb, dcx + Math.cos(a) * 0.22, wy + Math.sin(a) * 0.22, fz + 0.17); B.add(MAT.col('#d43a3a'), bb); }
      const bow = boxG(0.2, 0.1, 0.05); tr(bow, dcx, wy - 0.22, fz + 0.18); B.add(MAT.col('#c8302f'), bow);
    }
    if (d.boarded) for (const [y, rz] of [[dh * 0.3, 0.3], [dh * 0.7, -0.25]]) { const pl = boxG(dw + 0.3, 0.2, 0.05); tr(pl, dcx, y, fz + 0.2, 0, 0, rz); B.add(MAT.lam(T.wood('#8a7660', 7)), pl, { map: 1 }); }
    arch ? snowCap(B, dcx, dh + 0.12, fz + 0.06, dw + 0.3, 0.12, 0.08, 4) : (snowCap(B, dcx, dh + 0.15, fz + 0.05, dw + 0.35, 0.15, 0.1, 4), icicles(B, dcx - dw / 2, dcx + dw / 2, dh + 0.1, fz + 0.15, 2, 1.5));
    if (d.lantern) {
      const lx = dcx + d.lantern * (dw / 2 + 0.35), ly = dh * 0.75;
      let g2 = boxG(0.22, 0.32, 0.22); tr(g2, lx, ly, fz + 0.3); B.add(MAT.glow('#ffe2a0'), g2);
      g2 = new THREE.ConeGeometry(0.2, 0.15, 4); tr(g2, lx, ly + 0.23, fz + 0.3, 0, Math.PI / 4); B.add(MAT.col('#2a2230'), g2);
      g2 = boxG(0.04, 0.04, 0.3); tr(g2, lx, ly + 0.25, fz + 0.15); B.add(MAT.col('#2a2230'), g2);
      snowCap(B, lx, ly + 0.3, fz + 0.3, 0.2, 0.2, 0.06, 3);
      halo(root, V3(lx, ly, fz + 0.4), '#ffcf80', 1.3); pool(root, lx, fz + 0.9, '#ffb060', 2.2);
      addLight(V3(lx, ly, fz + 0.6), '#ffc070', 0.9, 5, 0.4);
    }
    W.doors[b.id] = { x: dcx, z: fz + 0.9, enter: b.enter, knock: b.knock };
    if (b.enter) act(dcx, fz + 0.9, 1.3, 'door', () => G.enter(b.enter, b.id), { py: dh + 0.4 });
    else if (b.knock) act(dcx, fz + (b.knock === 'listen' ? 0.6 : 0.9), 1.4, b.knock === 'listen' ? 'listen' : 'knock', () => knock(b), { py: dh + 0.4 });
  }
  function buildSign(b, x0, w, h, FZ) {
    const dx = W.doors[b.id] ? 0 : 0;
    const d = b.door, dw = d.w * K, dcx = x0 + w * d.x + dw / 2;
    const sx = b.sign === 'pretzel' ? x0 + w * 0.66 : b.sign === 'horse' ? x0 + 0.3 : dcx + dw / 2 + 0.9, sy = d.h * K + 0.6;
    const g = boxG(0.05, 0.05, 1.1); tr(g, sx, sy, FZ + 0.55); B.add(MAT.col('#251d2a'), g);
    snowCap(B, sx, sy + 0.03, FZ + 0.55, 0.08, 1.1, 0.05, 6);
    const piv = new THREE.Group(); piv.position.set(sx, sy - 0.03, FZ + 0.85); root.add(piv);
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.74), [MAT.lam(T.sign(b.sign)), MAT.lam(T.sign(b.sign)), MAT.col('#6a4a30'), MAT.col('#6a4a30'), MAT.col('#6a4a30'), MAT.col('#6a4a30')]);
    bd.position.y = -0.36; piv.add(bd);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.76), MAT.snow()); cap.position.y = -0.06; piv.add(cap);
    const st = { a: 0, va: 0, last: 0 };
    W.upd.push((t, dt, pl) => { const push = (G.wind - 0.6) * 0.05; st.va += (push - st.a * 6) * dt * 4; st.va *= Math.exp(-1.2 * dt); st.a += st.va * dt; piv.rotation.x = st.a; if (Math.abs(st.va) > 0.1 && t - st.last > 3 && Math.abs(sx - pl.x) < 12) { st.last = t; Sound.creak(0.18); } });
    void dx; void h;
  }
  function knock(b) {
    const pl = G.player, kind = b.knock;
    if (kind === 'listen') { pl.pose = 'listen'; pl.poseT = 0; Sound.setLoop('choir', 0.5); G.choirT = 9; return; }
    Sound.knock(3); pl.pose = 'knock'; pl.poseT = 0;
    if (kind === 'wake' && W.wake) {
      const wk = W.wake;
      setTimeout(() => { wk.mesh.material = wk.lit; wk.peek.visible = true; Sound.click(); if (!wk.light) wk.light = addLight(wk.pos, '#ffbe6a', 0.9, 6); wk.light.power = 0.9; }, 1100);
      setTimeout(() => { wk.peek.visible = false; }, 5000);
      setTimeout(() => { wk.mesh.material = wk.dark; wk.light.power = 0; Sound.click(); }, 7800);
    } else if (kind === 'cat' && W.catWin) setTimeout(() => { if (W.catWin.gone < 1e9) W.catWin.gone = 12; Sound.flutter(); }, 500);
    else if (kind === 'hollow') {
      setTimeout(() => Sound.knock(2), 900);
      const x0 = X(b.x), w = b.w * K, h = b.wallH * K;
      for (let i = 0; i < 60; i++) G.soft.emit({ x: x0 + Math.random() * w, y: h + 0.2, z: -4.6 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 0.4, vy: -0.3, vz: 0.3, grav: -5, drag: 0.6, life: 1.8, size: 0.06 + Math.random() * 0.06, col: [0.95, 0.96, 1], floor: 0.05 });
      Sound.poof(0.5);
    } else if (kind === 'peek' && W.familyDoor) {
      setTimeout(() => { W.familyDoor.target = 1; Sound.door(true); }, 1200);
      setTimeout(() => { W.familyDoor.target = 0; Sound.latch(); }, 4300);
    }
  }

  // ----------------------------------------------- far hills and forest
  {
    const r = rng(404);
    // trees that would stand in the picture of the cosy film are left out
    const tree = (x, z, h, seed, o) => { if (!inCozyView(x, z, h, groundY(x, z))) fir(B, x, z, h, seed, o); };
    for (let i = 0; i < 150; i++) { const x = -100 + r() * 200, z = -50 - r() * 30; tree(x, z, 5 + r() * 6, i + 900, { col: '#26404c', tiers: 4 }); }
    for (let i = 0; i < 18; i++) tree(52 + r() * 14, -6 - r() * 30, 4 + r() * 4, 1300 + i);
    for (let i = 0; i < 30; i++) tree(-90 + r() * 180, 20 + r() * 14, 4 + r() * 5, 1500 + i);
    for (let i = 0; i < 14; i++) tree(-62 + r() * 10, -14 - r() * 30, 4 + r() * 4, 1700 + i);
  }

  // ------------------------------------------------------------------ props
  // left edge: field, fence, bare tree with owl, signpost, haystack
  bareTree(B, -55.6, -6.5, 8, 1201);
  fence(B, -61, -54, -4.8, 1202, 3);
  fence(B, 44.5, 50, -4.8, 1203, 2);
  { // signpost with pictograms (church one way, forest the other)
    let g = boxG(0.12, 2.4, 0.12); tr(g, -58, 1.2, -3.6); B.add(MAT.col('#4a3a30'), g);
    for (const [y, dir] of [[2.1, 1], [1.7, -1]]) { g = boxG(1.1, 0.26, 0.05); tr(g, -58 + dir * 0.5, y, -3.55); B.add(MAT.lam(T.wood('#8a7a60', 3)), g, { map: 1 }); snowCap(B, -58 + dir * 0.5, y + 0.13, -3.55, 1.1, 0.08, 0.06, y * 10); }
    circ(-58, -3.6, 0.3);
    const hay = new THREE.SphereGeometry(1, 16, 10); tr(hay, -60.5, 0.5, -6, 0, 0, 0, 1.4, 1.0, 1.2); wobble(hay, 0.12, 2, 5); B.add(MAT.lam(T.needles('#b89a5a', 7)), hay, { map: 1 });
    const hs = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2); tr(hs, -60.5, 0.95, -6, 0, 0, 0, 1.45, 0.6, 1.25); wobble(hs, 0.1, 2, 6); B.add(MAT.snow(), hs, { map: 3 });
  }
  // laundry frozen stiff on a line between timber house and bakery
  {
    const lx0 = X(1124), lx1 = X(1356), ly = 3.2, lz = -4.7;
    const curve = new THREE.QuadraticBezierCurve3(V3(lx0, ly, lz), V3((lx0 + lx1) / 2, ly - 0.7, lz), V3(lx1, ly, lz));
    B.add(MAT.col('#2d2638'), new THREE.TubeGeometry(curve, 16, 0.012, 4));
    const items = [['#c9b6a0', 0.7, 0.8], ['#8aa0c8', 0.25, 0.45], ['#b04a4a', 0.25, 0.45], ['#e6e0d0', 0.9, 1.0], ['#6a8a6a', 0.7, 0.8]];
    items.forEach(([col, w, h], i) => { const t = 0.15 + i * 0.17, p = curve.getPoint(t); const g = boxG(w, h, 0.03); tr(g, p.x, p.y - h / 2, p.z, 0, 0, (i % 2 - 0.5) * 0.08); B.add(MAT.lam(T.cloth(col, i)), g, { map: 1 }); snowCap(B, p.x, p.y, p.z, w, 0.05, 0.04, i); });
  }
  { // woodpile under a little roof, axe in the chopping block
    const wx = X(1128) + 0.2, wz = -4.5;
    const lg = new THREE.CylinderGeometry(0.16, 0.16, 0.9, 7);
    const r = rng(1402);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 6; i++) { const g = lg.clone(); tr(g, wx + 0.2 + i * 0.32 + (row % 2) * 0.16, 0.17 + row * 0.3, wz, Math.PI / 2, 0, (r() - 0.5) * 0.1); B.add(MAT.lam(T.wood('#9a7350', 8)), g, { map: 0.5 }); }
    let g = boxG(2.4, 0.1, 1.2); tr(g, wx + 1, 1.8, wz, 0.15); B.add(MAT.lam(T.planks('#4a3a3a', 3)), g, { map: 1 }); snowCap(B, wx + 1, 1.86, wz, 2.4, 1.2, 0.2, 9);
    g = new THREE.CylinderGeometry(0.3, 0.32, 0.5, 9); tr(g, wx + 2.7, 0.25, wz + 0.5); B.add(MAT.lam(T.wood('#6a4b38', 2)), g, { map: 0.5 }); snowCap(B, wx + 2.7, 0.5, wz + 0.5, 0.6, 0.6, 0.06, 4);
    g = new THREE.CylinderGeometry(0.025, 0.025, 0.8); tr(g, wx + 2.8, 0.8, wz + 0.5, 0, 0, -0.5); B.add(MAT.col('#5a3e2a'), g);
    W.boxes.push({ x0: wx, x1: wx + 2.3, z0: wz - 0.7, z1: wz + 0.35 }); circ(wx + 2.7, wz + 0.5, 0.4);
  }
  // alley clutter, flour sacks, sled
  barrel(B, X(3136), -4.4, 1501); crate(B, X(3160), 0, -4.0, 0.8, 1502); crate(B, X(3166), 0.8, -4.1, 0.55, 1503); circ(X(3136), -4.4, 0.5); circ(X(3160), -4.0, 0.6);
  for (let i = 0; i < 3; i++) { const sx = X(1620) + i * 0.4, g = new THREE.SphereGeometry(0.28, 9, 7); tr(g, sx, 0.32, -4.4, 0, 0, 0, 1, 1.35, 0.9); wobble(g, 0.04, 4, i); B.add(MAT.lam(T.cloth('#d8cbb0', 2)), g, { map: 1 }); snowCap(B, sx, 0.66, -4.4, 0.3, 0.3, 0.06, i); }
  { const g = boxG(0.5, 1.6, 0.08); tr(g, X(3750), 0.75, -4.6, -0.35); B.add(MAT.lam(T.wood('#a8432f', 3)), g, { map: 1 }); const rn = boxG(0.04, 1.6, 0.06); tr(rn, X(3750) - 0.2, 0.75, -4.5, -0.35); B.add(MAT.col('#2a2230'), rn); const rn2 = rn.clone(); rn2.translate(0.4, 0, 0); B.add(MAT.col('#2a2230'), rn2); }
  // snow angel and other villagers' footprints
  {
    const ang = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshLambertMaterial({ map: T.sil('angel'), transparent: true, depthWrite: false })); ang.rotation.x = -Math.PI / 2; ang.position.set(X(3460), 0.05, 1.2); root.add(ang);
    const N = 520, pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 0.26), new THREE.MeshLambertMaterial({ map: T.sil('print'), transparent: true, depthWrite: false }), N);
    pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(pm);
    const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const prints = { mesh: pm, list: [], fixed: 0 };
    const put = (i, x, z, yaw, s) => { e.set(-Math.PI / 2, 0, yaw); q.setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))); M4.compose(V3(x, walkY(x, z) + 0.04, z), q, V3(s, s, s)); pm.setMatrixAt(i, M4); };
    const trail = (pts, small) => { for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / (small ? 0.24 : 0.34)), yaw = Math.atan2(bx - ax, bz - az); for (let j = 0; j < n; j++) { const t = j / n, side = j % 2 ? 1 : -1; const px = lerp(ax, bx, t) + Math.cos(yaw) * side * 0.1, pz = lerp(az, bz, t) - Math.sin(yaw) * side * 0.1; if (prints.fixed < 300) put(prints.fixed++, px, pz, yaw, small ? 0.7 : 1); } } };
    trail([[X(1600), -4.2], [X(1640), -3], [X(2400), -2.2], [X(3250), -2.6], [X(3640), -4.1]]);
    trail([[X(2660), -4.1], [X(2620), -3.2], [X(2480), -2.0], [X(2440), 3.4]]);
    trail([[-26.7, -1.2], [-28.2, -2.4], [-25.6, -3.1], [-24.8, -1.0], [-27.6, 0.4], [-28.6, -0.8]], true);
    trail([[X(3560), -1.2], [X(3480), 0.4], [X(3420), -0.4], [X(3460), -2.0], [X(3560), -1.2]], true);
    pm.count = prints.fixed; pm.instanceMatrix.needsUpdate = true;
    prints.put = put; prints.N = N; prints.next = prints.fixed;
    W.prints = prints;
  }
  // lamp posts: back row along the houses, front row by the low wall
  const lampSpots = [[X(600), -4.5], [X(1840), -4.5], [X(3176), -4.5], [X(4040), -4.5], [X(1180), -4.5], [X(2840), -4.5], [-38, -4.5], [-32, 8.2], [-12, 8.2], [14, 8.2], [33, 8.2]];
  for (const [x, z] of lampSpots) { const p = lampPost(B, x, z); halo(root, p, '#ffd890', 2.2); pool(root, x, z + (z > 0 ? -0.4 : 0.6), '#ffc070', 4.5); addLight(p, '#ffcf80', 1.3, 9, 0.12); circ(x, z, 0.25); }
  // ---------------------------------------------- living props + interactions
  const dyn = new THREE.Group(); root.add(dyn);
  // Christmas tree in the square
  {
    const tx = 6.5, tz = -10.2; const tb = new Batch(); fir(tb, tx, tz, 8.5, 4242, { col: '#2a5040' }); tb.build(dyn);
    const n = 70, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial(), n);
    const r = rng(888), info = [], M4 = new THREE.Matrix4(), palette = ['#ff5a4a', '#ffd34a', '#5ab0ff', '#7aff9a', '#ff9ad8'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) { const hgt = 1.2 + r() * 6.6, rad = 2.9 * (1 - (hgt - 1) / 7.4) + 0.2, a = r() * 6.28; const p = V3(tx + Math.cos(a) * rad, hgt, tz + Math.sin(a) * rad); M4.setPosition(p); bulbs.setMatrixAt(i, M4); info.push({ c: palette[i % 5], p: r() * 6, y: hgt }); bulbs.setColorAt(i, info[i].c); }
    dyn.add(bulbs);
    const starS = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.16 : 0.4; i ? starS.lineTo(Math.cos(a) * rr, -Math.sin(a) * rr) : starS.moveTo(Math.cos(a) * rr, -Math.sin(a) * rr); }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starS, { depth: 0.08, bevelEnabled: false }), MAT.glow('#ffe48a')); star.position.set(tx, 8.9, tz); dyn.add(star);
    halo(dyn, V3(tx, 8.9, tz + 0.2), '#ffe08a', 3); halo(dyn, V3(tx, 4, tz + 1), '#ffd0a0', 9); pool(dyn, tx, tz + 1.5, '#ffc080', 9);
    addLight(V3(tx, 3.5, tz + 2.6), '#ffd0a0', 1.2, 10, 0.1);
    let mode = 0; const tmp = new THREE.Color(), off = new THREE.Color('#3a3050');
    W.upd.push((t) => { star.rotation.y = Math.sin(t * 0.5) * 0.3; for (let i = 0; i < n; i++) { const b = info[i]; const on = mode === 0 ? 0.55 + 0.45 * Math.sin(t * 1.6 + b.p) : mode === 1 ? (Math.floor(t * 4 + b.y * 0.8) % 3 === 0 ? 1 : 0.2) : 0.5 + 0.5 * Math.sin(t * 6 + i); tmp.copy(off).lerp(b.c, on); bulbs.setColorAt(i, tmp); } bulbs.instanceColor.needsUpdate = true; });
    circ(tx, tz, 1.6);
    act(tx, tz + 2.1, 1.6, 'sparkle', (pl) => { pl.pose = 'happy'; pl.poseT = 0; pl.poseDur = 1.3; Sound.sparkle(); for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = Math.random() * 2.6, y = 1 + Math.random() * 6.5; G.glow.emit({ x: tx + Math.cos(a) * r * (1 - (y - 1) / 7.5), y, z: tz + Math.sin(a) * r * (1 - (y - 1) / 7.5), vy: 0.3, life: 1 + Math.random(), size: 0.1, col: [1, 0.9, 0.6], drag: 1 }); } mode = (mode + 1) % 3; const base = [784, 988, 1175][mode]; [1, 1.26, 1.5].forEach((m, i) => setTimeout(() => Sound.chime(base * m, 0.06), i * 120)); }, { py: 3.2 });
  }
  // snowman (missing its nose: the carrot lies in the snow, a sparrow pecks at it)
  const smX = -26.7, smZ = -1.6;
  {
    const sm = new THREE.Group(); sm.position.set(smX, 0, smZ); sm.rotation.y = 0.3; dyn.add(sm);
    part(sm, new THREE.SphereGeometry(0.62, 18, 14), '#f0f2fc', 0, 0.55, 0); part(sm, new THREE.SphereGeometry(0.44, 18, 14), '#f2f4fd', 0, 1.3, 0); part(sm, new THREE.SphereGeometry(0.31, 18, 14), '#f6f6ff', 0, 1.88, 0);
    for (const y of [1.15, 1.32, 1.5]) part(sm, new THREE.SphereGeometry(0.04, 6, 5), '#2a2430', 0, y, 0.43, 1, 1, 1, 0);
    for (const x of [-0.1, 0.1]) part(sm, new THREE.SphereGeometry(0.035, 6, 5), '#2a2430', x, 1.96, 0.27, 1, 1, 1, 0);
    const pot = part(sm, new THREE.CylinderGeometry(0.22, 0.26, 0.3, 12), '#5a5a6a', 0.02, 2.25, 0); pot.rotation.z = 0.15;
    part(sm, new THREE.TorusGeometry(0.33, 0.07, 6, 16), '#4a7aa0', 0, 1.62, 0).rotation.x = Math.PI / 2;
    part(sm, new THREE.BoxGeometry(0.14, 0.45, 0.05), '#4a7aa0', 0.18, 1.4, 0.32);
    for (const s of [-1, 1]) { const arm = part(sm, new THREE.CylinderGeometry(0.02, 0.03, 0.8, 5), '#4a3428', s * 0.6, 1.5, 0, 1, 1, 1, 0.01); arm.rotation.z = s * (s < 0 ? -1.0 : 1.2); }
    const nose = part(sm, new THREE.ConeGeometry(0.05, 0.3, 8), '#e8782e', 0, 1.9, 0.42, 1, 1, 1, 0.01); nose.rotation.x = Math.PI / 2; nose.visible = false;
    const carrot = part(dyn, new THREE.ConeGeometry(0.05, 0.3, 8), '#e8782e', smX + 1.4, 0.06, smZ + 0.9, 1, 1, 1, 0.01); carrot.rotation.z = Math.PI / 2; carrot.rotation.y = 0.4;
    let fly = -1, wob = 0;
    W.upd.push((t, dt) => {
      if (fly >= 0) { fly += dt * 1.4; const k = Math.min(1, fly), to = nose.getWorldPosition(V3()); carrot.position.set(lerp(smX + 1.4, to.x, k), lerp(0.06, to.y, k) + Math.sin(k * Math.PI) * 1.2, lerp(smZ + 0.9, to.z, k)); carrot.rotation.x += dt * 12; if (fly >= 1) { fly = -2; carrot.visible = false; nose.visible = true; wob = 1; Sound.pop(); } }
      wob = Math.max(0, wob - dt * 1.5); sm.rotation.z = Math.sin(t * 20) * wob * 0.04;
    });
    circ(smX, smZ, 0.75);
    act(smX + 1.4, smZ + 0.9, 1.0, 'carrot', () => { fly = 0; Sound.poof(0.3); }, { py: 0.9, when: () => fly === -1 });
  }
  // sparrows: by the bakery window and at the carrot; they flee when you hurry close
  {
    const spots = [[-22.8, -3.4], [-21.6, -3.0], [-20.6, -3.6], [-19.4, -2.8], [-18.6, -3.3], [smX + 1.7, smZ + 0.6]];
    const birds = spots.map(([x, z]) => { const b = bird(dyn); b.g.position.set(x, 0.05, z); return Object.assign(b, { hx: x, hz: z, st: 'ground', t: Math.random() * 2, z: 0, vy: 0, vx: 0, vz: 0, peck: 0, away: 0 }); });
    W.upd.push((t, dt, pl) => {
      for (const b of birds) {
        const g = b.g, d = Math.hypot(pl.x - g.position.x, pl.z - g.position.z);
        b.t -= dt;
        if (b.st === 'ground') {
          b.peck = Math.max(0, b.peck - dt * 4);
          if (b.t <= 0) { b.t = 0.4 + Math.random() * 1.6; const r = Math.random(); if (r < 0.45) b.peck = 1; else if (r < 0.8) { const a = Math.random() * 6.28; b.vx = Math.cos(a) * 0.5; b.vz = Math.sin(a) * 0.5; b.vy = 1.6; g.rotation.y = Math.atan2(b.vx, b.vz); } if (Math.random() < 0.06 && d < 15) Sound.chirp(); }
          if (b.vy || b.z > 0) { b.vy -= 9 * dt; b.z += b.vy * dt; g.position.x += b.vx * dt; g.position.z += b.vz * dt; if (b.z <= 0) { b.z = 0; b.vy = 0; b.vx = b.vz = 0; } }
          g.position.x += (b.hx - g.position.x) * dt * 0.3; g.position.z += (b.hz - g.position.z) * dt * 0.3;
          b.head.rotation.x = b.peck > 0 ? Math.sin(b.peck * Math.PI) * 0.9 : 0;
          if (d < 2.4 && pl.speed > 0.4) { b.st = 'fly'; const a = Math.atan2(g.position.x - pl.x, g.position.z - pl.z); b.vx = Math.sin(a) * 3; b.vz = Math.cos(a) * 3 - 1; b.vy = 3; g.rotation.y = Math.atan2(b.vx, b.vz); if (!W._fl || t - W._fl > 0.5) { Sound.flutter(); W._fl = t; } }
        } else if (b.st === 'fly') { g.position.x += b.vx * dt; g.position.z += b.vz * dt; b.z += b.vy * dt; b.vy += 0.5 * dt; if (b.z > 9) { b.st = 'away'; b.away = 14 + Math.random() * 12; g.visible = false; } }
        else if (b.st === 'away') { b.away -= dt; if (b.away <= 0 && Math.hypot(pl.x - b.hx, pl.z - b.hz) > 7) { b.st = 'back'; g.visible = true; g.position.set(b.hx - 5, 0, b.hz - 3); b.z = 6; } }
        else if (b.st === 'back') { g.position.x = approach(g.position.x, b.hx, 1.4, dt); g.position.z = approach(g.position.z, b.hz, 1.4, dt); b.z = approach(b.z, 0, 1.5, dt); g.rotation.y = Math.atan2(b.hx - g.position.x, b.hz - g.position.z); if (b.z < 0.03) { b.z = 0; b.st = 'ground'; } }
        g.position.y = walkY(g.position.x, g.position.z) + b.z;
        const flap = b.st === 'fly' || b.st === 'back'; b.wings[0].rotation.z = flap ? Math.sin(t * 40) * 0.9 : 0; b.wings[1].rotation.z = flap ? -Math.sin(t * 40) * 0.9 : 0;
      }
    });
  }
  // chestnut brazier on its cart (the seller has gone inside to warm up)
  {
    const bx = 9.6, bz = -6.2, b2 = new Batch();
    let g = boxG(2.0, 0.6, 1.0, 2); tr(g, bx, 0.75, bz); B.add(MAT.lam(T.planks('#6a4a34', 14, false)), g, { map: 1 });
    for (const s of [-1, 1]) { g = new THREE.TorusGeometry(0.3, 0.05, 5, 14); tr(g, bx + s * 0.7, 0.3, bz + 0.52); B.add(MAT.col('#2a2230'), g); }
    g = new THREE.CylinderGeometry(0.45, 0.32, 0.4, 12); tr(g, bx - 0.2, 1.25, bz); B.add(MAT.col('#2e2a36'), g);
    for (const s of [-1, 1]) { g = boxG(0.06, 1.6, 0.06); tr(g, bx + s * 0.9, 1.85, bz + 0.4); B.add(MAT.col('#3a2a24'), g); }
    g = boxG(2.3, 0.08, 1.4); tr(g, bx, 2.65, bz + 0.2, 0.12); B.add(MAT.lam(T.stripes('#e8dcc0', '#a8432f')), g);
    snowCap(B, bx, 2.7, bz + 0.2, 2.3, 1.4, 0.22, 7); icicles(B, bx - 1.1, bx + 1.1, 2.55, bz + 0.92, 8, 1.6);
    const cone = new THREE.ConeGeometry(0.1, 0.3, 8); tr(cone, bx + 0.6, 1.2, bz + 0.2, Math.PI); B.add(MAT.col('#e8d8b8'), cone);
    const cup = new THREE.CylinderGeometry(0.08, 0.07, 0.15, 10); tr(cup, bx - 0.85, 1.12, bz + 0.2); B.add(MAT.col('#8a8a9a'), cup);
    void b2;
    const f = new Fire(dyn, V3(bx - 0.2, 1.42, bz), 0.7, 0.7, 0.8);
    const L = addLight(V3(bx - 0.2, 1.9, bz + 0.6), '#ff9a40', 1.6, 8, 0.6);
    pool(dyn, bx, bz + 1.0, '#ff9040', 5);
    W.fires = W.fires || []; W.fires.push({ x: bx, z: bz, level: 0.7, range: 6, f });
    W.upd.push((t, dt, pl, cam) => { f.update(t, dt, cam); if (Math.random() < dt * 6) G.glow.emit({ x: bx - 0.2 + (Math.random() - 0.5) * 0.4, y: 1.6, z: bz, vy: 1.0, life: 1.2, size: 0.05, col: [1, 0.7, 0.3], jitter: 2, drag: 0.4 }); if (Math.random() < dt * 2) G.soft.emit({ x: bx - 0.2, y: 2.0, z: bz, vy: 0.6, life: 4, size: 0.5, grow: 0.4, a: 0.25, col: [0.6, 0.6, 0.72], windK: 0.5, drag: 0.1 }); });
    W.boxes.push({ x0: bx - 1.1, x1: bx + 1.1, z0: bz - 0.6, z1: bz + 0.6 });
    act(bx - 0.2, bz + 1.4, 1.3, 'warm', (pl) => { pl.pose = 'warm'; pl.poseT = 0; pl.faceTo(bx - 0.2, bz); }, { py: 3.1 });
    void L;
  }
  // well in the square: drop a pebble and listen
  {
    const wx = 3.4, wz = -7.6;
    let g = new THREE.CylinderGeometry(0.9, 0.95, 0.9, 16, 1, true); tr(g, wx, 0.45, wz); g.computeVertexNormals(); B.add(MAT.lam(T.stone('#8a88a4', 8)), g, { map: 1.5 });
    g = new THREE.CircleGeometry(0.86, 16); tr(g, wx, 0.6, wz, -Math.PI / 2); B.add(MAT.col('#0e0c1e'), g);
    g = new THREE.TorusGeometry(0.92, 0.12, 6, 20); tr(g, wx, 0.92, wz, Math.PI / 2); wobble(g, 0.05, 3, 1); B.add(MAT.snow(), g, { map: 2 });
    for (const s of [-1, 1]) { g = boxG(0.14, 2.2, 0.14); tr(g, wx + s * 0.85, 1.1, wz); B.add(MAT.lam(T.wood('#4a3428', 2)), g, { map: 1 }); }
    for (const s of [-1, 1]) { g = boxG(2.3, 0.08, 1.0); tr(g, wx + s * 0.55, 2.4, wz, 0, 0, -s * 0.55); B.add(MAT.lam(T.planks('#5a3a30', 4, false)), g, { map: 1 }); snowCap(B, wx + s * 0.55, 2.47, wz, 1.2, 1.0, 0.16, s + 3); }
    g = new THREE.CylinderGeometry(0.06, 0.06, 1.8); tr(g, wx, 1.7, wz, 0, 0, Math.PI / 2); B.add(MAT.col('#5a4030'), g);
    g = new THREE.CylinderGeometry(0.14, 0.12, 0.25, 8); tr(g, wx + 0.1, 1.1, wz); B.add(MAT.lam(T.planks('#6a5a4a', 2)), g, { map: 0.5 });
    circ(wx, wz, 1.15);
    // toss a pebble, hear it plop far below, and a wish comes floating back up
    const peb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), toon('#8a88a4')); peb.visible = false; root.add(peb);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 20), new THREE.MeshBasicMaterial({ color: '#ffe0a0', transparent: true, opacity: 0, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(wx, 0.62, wz); root.add(ring);
    let pt = -1, wishT = -1;
    act(wx, wz + 1.5, 1.2, 'drop', (pl) => { if (pt >= 0) return; pt = 0; pl.faceTo(wx, wz); pl.pose = 'toss'; pl.poseT = 0; pl.poseDur = 0.8; Sound.click(); }, { py: 2.9, at: V3(wx, 0, wz) });
    W.upd.push((t, dt, pl) => {
      if (pt >= 0) {
        pt += dt; peb.visible = pt < 1.0;
        const k = Math.min(1, pt / 0.5); peb.position.set(lerp(pl.x, wx, k), walkY(pl.x, pl.z) + 1.0 + Math.sin(k * Math.PI) * 0.7 - (pt > 0.5 ? (pt - 0.5) * 3 : 0), lerp(pl.z, wz, k));
        if (pt > 1.2 && pt - dt <= 1.2 && Sound.ready) { const tt = Sound.ctx.currentTime; Sound._tone(tt, { f: 900, glide: 500, dur: 0.15, vol: 0.12, verb: 1 }); Sound._noiseHit(tt, { f: 1200, q: 3, dur: 0.06, vol: 0.12 }); ring.material.opacity = 0.9; ring.scale.setScalar(1); }
        if (pt > 2.0 && pt - dt <= 2.0) { wishT = 0; Sound.wish(); }
        if (pt > 2.2) pt = -1;
      }
      if (ring.material.opacity > 0) { ring.scale.multiplyScalar(1 + dt * 3); ring.material.opacity = Math.max(0, ring.material.opacity - dt * 0.8); }
      if (wishT >= 0) { // a spiral of warm motes rising out of the well
        wishT += dt; const n = wishT < 2 ? 3 : 0;
        for (let i = 0; i < n; i++) { const a = wishT * 9 + i * 2.1; G.glow.emit({ x: wx + Math.cos(a) * 0.5, y: 0.7 + wishT * 1.2, z: wz + Math.sin(a) * 0.5, vy: 1.2, vx: -Math.sin(a) * 0.6, vz: Math.cos(a) * 0.6, life: 1.6, size: 0.08, col: [1, 0.85, 0.5], drag: 0.5 }); }
        if (wishT > 1.3 && wishT - dt <= 1.3) { G.love(wx, 2.4, wz, 5); pl.pose = 'happy'; pl.poseT = 0; pl.poseDur = 1.3; }
        if (wishT > 2.5) wishT = -1;
      }
    });
  }
  // bench by the square with a lost red mitten; hang it where its owner will see
  {
    const bx = 4.8, bz = 4.6; bench(B, bx, bz, Math.PI, 3); circ(bx - 0.7, bz, 0.5); circ(bx + 0.7, bz, 0.5);
    const mit = new THREE.Group(); dyn.add(mit); part(mit, new THREE.SphereGeometry(0.1, 10, 8), '#c8402f', 0, 0, 0, 0.9, 1.3, 0.5, 0.01); part(mit, new THREE.SphereGeometry(0.04, 6, 5), '#c8402f', -0.09, 0.03, 0, 1, 1.4, 1, 0.01); part(mit, new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), '#efe6d0', 0, -0.13, 0, 1, 1, 0.6, 0.01);
    mit.position.set(bx - 0.4, 0.62, bz); mit.rotation.z = 1.4;
    let hung = false;
    act(bx, bz - 0.8, 1.2, 'hand', () => { hung = true; mit.position.set(bx + 0.95, 1.18, bz + 0.27); mit.rotation.set(0, 0, 0.1); Sound.poof(0.2); }, { py: 1.6, when: () => !hung });
  }
  // a young fir heavy with snow: shake it
  {
    const fx = 45.8, fz = -4.2;
    const g1 = new THREE.Group(), g2 = new THREE.Group(); dyn.add(g1); g1.add(g2);
    const keep = COL.circ; COL.circ = null;
    const tb = new Batch(); fir(tb, 0, 0, 3.8, 5151, { col: '#284440', snow: false }); tb.build(g1);
    const sb = new Batch(); fir(sb, 0, 0, 3.8, 5151, { col: '#284440' });
    COL.circ = keep; circ(fx, fz, 1.0);
    // keep only the snow part of the second build
    sb.groups.forEach((v, k) => { if (k !== MAT.snow()) sb.groups.delete(k); }); sb.build(g2);
    g1.position.set(fx, 0, fz);
    let shake = 0, regrow = 0;
    W.upd.push((t, dt) => { shake = Math.max(0, shake - dt * 1.5); g1.rotation.z = Math.sin(t * 25) * shake * 0.05; if (!g2.visible) { regrow -= dt; if (regrow <= 0) g2.visible = true; } });
    circ(fx, fz, 0.7);
    act(fx, fz + 1.4, 1.3, 'shake', () => { shake = 1; Sound.creak(0.3); if (g2.visible) { g2.visible = false; regrow = 90; Sound.poof(1); for (let i = 0; i < 160; i++) { const a = Math.random() * 6.28, rr = Math.random() * 1.3, y = 0.4 + Math.random() * 3.2; G.soft.emit({ x: fx + Math.cos(a) * rr, y, z: fz + Math.sin(a) * rr, vx: Math.cos(a) * 0.6, vz: Math.sin(a) * 0.6, vy: 0.2, grav: -6, drag: 1.2, life: 1.4 + Math.random(), size: 0.06 + Math.random() * 0.1, col: [0.95, 0.96, 1], floor: 0.06 }); } } }, { py: 4.2 });
  }
  // the stuck cart (wheels sunk until spring) and the viewpoint bench at the end of the lane
  {
    const cx = 50.5, cz = 2.4, wood = MAT.lam(T.planks('#6a4c34', 16, false));
    let g = boxG(3.6, 0.9, 1.6, 2); tr(g, cx, 0.75, cz, 0, 0.1, 0.06); B.add(wood, g, { map: 1 });
    g = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); tr(g, cx, 1.2, cz, 0, 0.1, 0.06, 1.7, 0.6, 0.8); wobble(g, 0.08, 2, 5); B.add(MAT.lam(T.cloth('#3a5a6a', 2)), g, { map: 1 });
    snowCap(B, cx, 1.7, cz, 3.2, 1.5, 0.3, 9);
    for (const s of [-1, 1]) { g = new THREE.TorusGeometry(0.55, 0.08, 6, 16); tr(g, cx + s * 1.2, 0.35, cz + 0.85, 0, 0.1); B.add(MAT.col('#2a2230'), g); }
    for (const s of [-1, 1]) { g = boxG(1.8, 0.08, 0.08); tr(g, cx + 2.6, 0.55, cz + s * 0.4, 0, 0, -0.2); B.add(MAT.col('#5a4030'), g); }
    drift(B, cx, cz + 0.5, 4.8, 0.55, 2.6, 7);
    W.boxes.push({ x0: cx - 1.9, x1: cx + 2.2, z0: cz - 0.9, z1: cz + 0.95 });
    const vx = 56.2, vz = 0.5; bench(B, vx, vz, -Math.PI / 2, 5); circ(vx, vz - 0.7, 0.4); circ(vx, vz + 0.7, 0.4);
    act(vx - 0.9, vz, 1.3, 'sit', () => { G.sitAt(vx - 0.05, vz, -Math.PI / 2, 0.45, { yaw: -Math.PI / 2 + 0.25, dist: 6, h: 2.6 }); }, { py: 1.6, when: () => !G.player.seat });
  }
  // owl on the bare tree at the village edge
  {
    const o = owl(dyn); o.g.position.set(-55.3, 4.6, -6.2); let blink = 2, hoot = 10;
    W.upd.push((t, dt, pl) => {
      blink -= dt; if (blink < -0.12) blink = 2 + Math.random() * 4;
      for (const e of o.eyes) e.scale.y = blink < 0 ? 0.1 : 1;
      o.head.rotation.y = approach(o.head.rotation.y, clamp(Math.atan2(pl.x - o.g.position.x, pl.z - o.g.position.z), -1.2, 1.2), 2, dt);
      hoot -= dt; if (hoot <= 0) { hoot = 14 + Math.random() * 12; if (Math.abs(pl.x - o.g.position.x) < 25 && Sound.ready) { const tt = Sound.ctx.currentTime; Sound._tone(tt, { f: 380, glide: 340, dur: 0.35, vol: 0.06, att: 0.05, verb: 0.6 }); Sound._tone(tt + 0.55, { f: 360, glide: 330, dur: 0.6, vol: 0.06, att: 0.08, verb: 0.6 }); } }
    });
  }
  // church bell tolls every so often
  {
    let next = 30, tolls = 0, tt = 0, a = 0, va = 0;
    W.upd.push((t, dt) => {
      next -= dt; if (next <= 0) { next = 80; tolls = 3; tt = 0; }
      if (tolls > 0) { tt -= dt; if (tt <= 0) { tolls--; tt = 2.6; va += 2.2; Sound.churchBell(0.5); } }
      va += -a * 9 * dt; va *= Math.exp(-0.6 * dt); a += va * dt; if (W.bell) W.bell.rotation.x = a * 0.5;
      if (G.choirT > 0) { G.choirT -= dt; if (G.choirT <= 0) Sound.setLoop('choir', 0); }
    });
  }

  W.boxes.push({ x0: STREAM_X - 3.3, x1: STREAM_X + 3.3, z0: -80, z1: -5.0 }, { x0: STREAM_X - 3.3, x1: STREAM_X + 3.3, z0: 6.0, z1: 80 });
  buildTown(B, root, W, G, addLight, act, circ);
  // ---- the north street's doors you can step through (each with a hanging sign and a warm lamp)
  {
    const td = W.townDoors || [], used = [];
    const pickN = (x, z) => { let b = null, bd = 1e9; for (const d of td) { if (used.includes(d)) continue; const dd = Math.hypot(d.pos.x - x, d.pos.z - z); if (dd < bd) { bd = dd; b = d; } } if (b) used.push(b); return b; };
    for (const [kind, x, z, col] of [['post', -30, -25, '#c8402f'], ['music', 20, -25, '#7a3a8a'], ['candles', -12, -35, '#d89030'], ['parlor', 32, -35, '#c87a8a']]) {
      const d = pickN(x, z); if (!d) continue;
      d.enter = kind; const id = 'n_' + kind, fx = Math.sin(d.yaw), fz = Math.cos(d.yaw);
      W.doors[id] = { x: d.pos.x, z: d.pos.z, out: { x: d.pos.x + fx * 0.5, z: d.pos.z + fz * 0.5, yaw: d.yaw } };
      act(d.pos.x, d.pos.z, 1.3, 'door', () => G.enter(kind, id), { py: 2.6 });
      // sign on a little bracket beside the door
      const sx = d.pos.x + Math.cos(d.yaw) * 0.95, sz = d.pos.z - Math.sin(d.yaw) * 0.95 - fz * 0.3, sg = new THREE.Group(); sg.position.set(sx, 2.75, sz); sg.rotation.y = d.yaw; root.add(sg);
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d');
      cx.fillStyle = col; cx.beginPath(); cx.arc(64, 64, 62, 0, 7); cx.fill(); cx.lineWidth = 6; cx.strokeStyle = '#f2d890'; cx.stroke();
      drawIcon(cx, { post: 'letter', music: 'note', candles: 'candle', parlor: 'heart' }[kind], 64, 64, 3.8);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const plate = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); plate.position.set(0, -0.4, 0); sg.add(plate);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.6), MAT.col('#2a2230')); arm.position.set(0, 0, -0.3); sg.add(arm);
      W.upd.push((t) => { plate.rotation.y = Math.sin(t * 1.3 + x) * 0.15; });
      halo(root, V3(d.pos.x, 2.6, d.pos.z + fz * 0.2), '#ffc070', 1.2);
      addLight(V3(d.pos.x, 2.8, d.pos.z + fz * 1.0), '#ffbe6a', 0.55, 6, 0.15);
    }
  }
  buildQuests({ W, G, root, addLight, act, circ, walkY });
  buildLife({ W, G, root, addLight, act, circ, walkY });
  buildOutskirts({ W, G, root, addLight, act, circ, groundY });
  COL.circ = COL.box = null;
  B.build(root);
  W.root = root;
  return W;
}
