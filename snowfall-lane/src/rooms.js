// The four rooms you can step into. Each is a little stage set seen from the
// open fourth wall, like a cut-away background painting.
import * as THREE from '../vendor/three.module.min.js';
import { T } from './tex.js';
import { MAT, Batch, boxG, tr, wobble, fir, halo, pool, Fire, V3, snowCap, drift, Bulbs } from './build.js';
import { part, dog, cat, badger, villager } from './chars.js';

export const ROOM = { x0: -5.9, x1: 5.9, z0: -2.75, z1: 3.0 };

function box(B, mat, w, h, d, x, y, z, ry = 0, map = 1, wob = 0.015, seed = 1) {
  const g = boxG(w, h, d, 2); tr(g, x, y, z, 0, ry, 0); if (wob) wobble(g, wob, 2, seed + x * 3 + z * 7);
  B.add(mat, g, map ? { map } : {}); return g;
}
function cyl(B, mat, r0, r1, h, x, y, z, seg = 10, rx = 0, rz = 0) { const g = new THREE.CylinderGeometry(r0, r1, h, seg); tr(g, x, y, z, rx, 0, rz); B.add(mat, g, { map: 0.6 }); return g; }

// back wall with rectangular holes (windows/doors) cut into it
function holeWall(B, mat, x0, x1, H, z, d, holes) {
  const hs = holes.slice().sort((a, b) => a.x - b.x);
  let cx = x0;
  const piece = (a, b, y0, y1) => { if (b - a > 0.01 && y1 - y0 > 0.01) box(B, mat, b - a, y1 - y0, d, (a + b) / 2, (y0 + y1) / 2, z, 0, 2.5, 0.025); };
  for (const h of hs) {
    const a = h.x - h.w / 2, b = h.x + h.w / 2;
    piece(cx, a, 0, H); piece(a, b, 0, h.y0); piece(a, b, h.y1, H); cx = b;
  }
  piece(cx, x1, 0, H);
}

function makeR(scene) {
  const R = { scene, group: new THREE.Group(), lights: [], acts: [], boxes: [], circles: [], upd: [], fires: [], bounds: ROOM };
  scene.add(R.group);
  R.light = (pos, col, power = 1, dist = 7, flick = 0) => { const L = { pos, col: new THREE.Color(col), power, dist, flick }; R.lights.push(L); return L; };
  R.act = (x, z, r, icon, go, o = {}) => { const a = Object.assign({ pos: V3(x, 0, z), r, icon, go, py: 2 }, o); R.acts.push(a); return a; };
  R.box = (x0, x1, z0, z1) => R.boxes.push({ x0, x1, z0, z1 });
  R.circ = (x, z, r) => R.circles.push({ x, z, r });
  return R;
}

// shared stage set: floor, walls, ceiling beams, skirting, window with a view
function shell(R, B, o) {
  const H = o.H || 4.6, backH = o.backH || H;
  let g = boxG(14, 0.2, 11, 1); tr(g, 0, -0.1, 1.8); B.add(o.floor, g, { map: o.floorMap || 2.2 });
  holeWall(B, o.wall, -6.6, 6.6, backH, -3.65, 0.3, o.holes || []);
  for (const s of [-1, 1]) { g = boxG(0.3, o.sideH || H, 9.5, 1); tr(g, s * 6.75, (o.sideH || H) / 2, 1.1); wobble(g, 0.03, 0.6, s); B.add(o.wall, g, { map: 2.5 }); }
  const trim = MAT.lam(T.wood(o.trim || '#4a3028', 4));
  box(B, trim, 13.2, 0.22, 0.06, 0, 0.11, -3.48, 0, 1, 0.005);
  for (const s of [-1, 1]) box(B, trim, 0.06, 0.22, 9.4, s * 6.58, 0.11, 1.1, 0, 1, 0.005);
  if (!o.noCeil) {
    g = boxG(14, 0.25, 9.5, 1); tr(g, 0, H + 0.12, 1.1); B.add(o.ceil || MAT.lam(T.plaster('#d8c8b0', 5)), g, { map: 2.5 });
    for (const z of [-2.6, -0.5, 1.6, 3.7]) { const b = boxG(13.4, 0.3, 0.34, 2); tr(b, 0, H - 0.14, z); wobble(b, 0.03, 1.5, z); B.add(MAT.lam(T.wood('#4a3428', 2)), b, { map: 1 }); }
  }
  // a big dark proscenium in front so the set never shows its edges
  for (const s of [-1, 1]) { g = boxG(3, 7, 0.3); tr(g, s * 8.1, 3, 4.6); B.add(MAT.col('#140e18'), g); }
}
// a window with a deep sill, curtains and the snowy night outside
function nightWindow(R, B, x, y0, w, h, o = {}) {
  const z = -3.65, frame = MAT.col(o.frame || '#e8dccc');
  box(B, frame, w + 0.24, 0.12, 0.42, x, y0 - 0.04, z + 0.14, 0, 0, 0.01);
  box(B, frame, w + 0.24, 0.1, 0.34, x, y0 + h + 0.05, z, 0, 0, 0.01);
  for (const s of [-1, 1]) box(B, frame, 0.1, h, 0.34, x + s * (w / 2 + 0.05), y0 + h / 2, z, 0, 0, 0.01);
  box(B, frame, 0.05, h, 0.06, x, y0 + h / 2, z - 0.05, 0, 0, 0);
  box(B, frame, w, 0.05, 0.06, x, y0 + h * 0.55, z - 0.05, 0, 0, 0);
  // outside: sky, a neighbour's snowy roof, falling snow
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(w * 3, h * 3), new THREE.MeshBasicMaterial({ map: T.sky(), fog: false }));
  sky.material.map = T.sky(); sky.position.set(x, y0 + h / 2 + 0.6, z - 2.5); R.group.add(sky);
  const roof = boxG(w * 2.6, 1.2, 1, 3); tr(roof, x - 0.4, y0 - 0.25, z - 1.8, 0, 0, 0.32); wobble(roof, 0.08, 1.2, x); B.add(MAT.lam(T.roofSnow(4, 0.2), '#aab0dd'), roof, { map: 2 });
  const lit = new THREE.PlaneGeometry(0.35, 0.4); tr(lit, x + w * 0.5, y0 + 0.1, z - 2.2); B.add(MAT.glow('#ffb860'), lit);
  snowCap(B, x, y0 + 0.02, z - 0.25, w, 0.15, 0.08, x * 3);
  if (o.curtains) for (const s of [-1, 1]) {
    const c = boxG(0.42, h + 0.5, 0.12, 4); tr(c, x + s * (w / 2 + 0.12), y0 + h / 2 - 0.1, z + 0.24, 0, 0, s * 0.03); wobble(c, 0.06, 3, s + x); B.add(MAT.lam(T.cloth(o.curtains, 3)), c, { map: 1 });
  }
  if (o.curtains) cyl(B, MAT.col('#4a3020'), 0.03, 0.03, w + 1.2, x, y0 + h + 0.22, z + 0.24, 6, 0, Math.PI / 2);
  pool(R.group, x, z + 1.6, '#5a6ad0', w * 1.8);
  R.light(V3(x, y0 + h / 2, z + 0.6), '#8090ff', 0.35, 5);
  R.upd.push(() => { if (Math.random() < 0.35) R.G.soft.emit({ x: x + (Math.random() - 0.5) * w * 1.4, y: y0 + h + 0.3, z: z - 0.4 - Math.random() * 0.8, vy: -0.45, vx: 0.1, life: 5, size: 0.04 + Math.random() * 0.03, col: [0.9, 0.92, 1], jitter: 0.6, floor: y0 - 0.2 }); });
}
function fireplace(R, B, x, w, stone, top) {
  const z = -3.5, d = 0.75, wood = MAT.lam(T.wood('#5a3a2a', 2));
  box(B, stone, 0.55, 1.45, d, x - w / 2 + 0.275, 0.72, z + d / 2, 0, 1.2, 0.03);
  box(B, stone, 0.55, 1.45, d, x + w / 2 - 0.275, 0.72, z + d / 2, 0, 1.2, 0.03);
  box(B, stone, w, 0.32, d, x, 1.33, z + d / 2, 0, 1.2, 0.03);
  box(B, wood, w + 0.5, 0.14, d + 0.25, x, 1.56, z + d / 2 + 0.08, 0, 1, 0.01);
  if (top) box(B, stone, w - 0.3, top - 1.63, 0.5, x, (top + 1.63) / 2, z + 0.25, 0, 1.4, 0.03);
  box(B, MAT.col('#1a1014'), w - 1.1, 1.2, 0.1, x, 0.6, z + 0.06, 0, 0, 0);
  box(B, MAT.col('#2a1c1c'), w - 1.1, 0.06, d - 0.1, x, 0.03, z + d / 2, 0, 0, 0);
  box(B, MAT.lam(T.flagstone('#8a7a78', 3)), w + 0.6, 0.08, 0.9, x, 0.04, z + d + 0.42, 0, 1, 0.01);
  for (const [lx, ly, rz] of [[-0.25, 0.1, 0.1], [0.22, 0.1, -0.1], [0, 0.26, 0.04]]) cyl(B, MAT.lam(T.wood('#6a4a34', 3)), 0.09, 0.1, 0.8, x + lx, ly, z + 0.38, 7, Math.PI / 2 + 0.2, rz);
  // fire irons leaning by the hearth
  cyl(B, MAT.col('#2a2230'), 0.02, 0.02, 1.0, x + w / 2 + 0.2, 0.5, z + 0.9, 5, 0, -0.15);
  cyl(B, MAT.col('#2a2230'), 0.02, 0.02, 1.0, x + w / 2 + 0.3, 0.5, z + 0.95, 5, 0.05, -0.1);
  const f = new Fire(R.group, V3(x, 0.08, z + 0.38), 1.05, 1.0, 0.9);
  const L = R.light(V3(x, 0.8, z + 1.5), '#ff9040', 2.2, 9, 0.75);
  pool(R.group, x, z + 1.8, '#ff8030', 5);
  halo(R.group, V3(x, 0.55, z + 0.75), '#ff9a40', 2.2);
  const fr = { x, z: z + 1, level: 1, range: 4, f };
  R.fires.push(fr);
  R.upd.push((t, dt, pl, cam) => {
    f.update(t, dt, cam); L.power = 2.0 + f.boost * 2.5; fr.level = 0.8 + f.boost;
    if (Math.random() < dt * (3 + f.boost * 20)) R.G.glow.emit({ x: x + (Math.random() - 0.5) * 0.6, y: 0.5, z: z + 0.4, vy: 0.8 + Math.random(), vz: 0.1, life: 1.2, size: 0.04, col: [1, 0.6, 0.25], jitter: 3, drag: 0.6 });
  });
  R.box(x - w / 2, x + w / 2, -3.6, z + d + 0.15);
  R.act(x, z + 1.55, 1.2, 'flame', () => { f.boost = 0.6; Sound.stoke(); for (let i = 0; i < 40; i++) R.G.glow.emit({ x: x + (Math.random() - 0.5) * 0.5, y: 0.35, z: z + 0.45, vx: (Math.random() - 0.5), vy: 1.5 + Math.random() * 2, vz: 0.3, life: 0.9 + Math.random(), size: 0.05, col: [1, 0.65, 0.3], jitter: 4, drag: 0.8 }); }, { py: 2.1 });
  return f;
}
function armchair(R, B, x, z, ry, col, sitIcon = true) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; R.group.add(g);
  const cl = MAT.lam(T.cloth(col, 4)), add = (w, h, d, px, py, pz, wob = 0.03) => { const m = new THREE.Mesh(wobble(boxG(w, h, d, 4), wob, 3, px + pz), cl); m.position.set(px, py, pz); g.add(m); return m; };
  add(1.2, 0.45, 1.0, 0, 0.32, 0); add(1.25, 1.05, 0.28, 0, 0.75, -0.42, 0.05); add(0.24, 0.7, 1.0, -0.6, 0.48, 0); add(0.24, 0.7, 1.0, 0.6, 0.48, 0);
  const cush = add(0.95, 0.18, 0.8, 0, 0.6, 0.05, 0.05); cush.material = MAT.lam(T.cloth(shade(col, 0.12), 5));
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.4, 0.4]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.12, 6), MAT.col('#3a2420')); l.position.set(sx, 0.06, sz); g.add(l); }
  R.circ(x, z, 0.75);
  if (sitIcon) {
    const fx = Math.sin(ry), fz = Math.cos(ry);
    R.act(x + fx * 1.0, z + fz * 1.0, 1.0, 'sit', () => { R.G.sitAt(x + fx * 0.12, z + fz * 0.12, ry, 0.52); }, { py: 1.8, when: () => !R.G.player.seat });
  }
  return g;
}
function table(B, x, z, w, d, h, mat) { box(B, mat, w, 0.08, d, x, h, z, 0, 1, 0.01); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(B, mat, 0.08, h, 0.08, x + sx * (w / 2 - 0.08), h / 2, z + sz * (d / 2 - 0.08), 0, 1, 0.005); }
function frame(B, x, y, w, h, col, seed) {
  box(B, MAT.col('#8a6a3a'), w + 0.12, h + 0.12, 0.05, x, y, -3.48, 0, 0, 0.005);
  const g = new THREE.PlaneGeometry(w, h); tr(g, x, y, -3.45); B.add(MAT.lam(T.cloth(col, seed)), g, { map: 1 });
}
function door(R, B, x, w = 1.1, h = 2.3, col = '#6a4030') {
  box(B, MAT.col('#e2d6c2'), w + 0.3, h + 0.15, 0.08, x, (h + 0.15) / 2, -3.46, 0, 0, 0.005);
  box(B, MAT.lam(T.planks(col, 8)), w, h, 0.08, x, h / 2, -3.41, 0, 1, 0.005);
  const k = new THREE.SphereGeometry(0.05, 8, 6); tr(k, x + w / 2 - 0.15, 1.05, -3.34); B.add(MAT.col('#d4b062'), k);
  // the cold draught: a strip of snow blown under the door
  drift(B, x, -3.3, w * 0.9, 0.04, 0.3, 3);
  R.door = { x, z: -2.7 };
  R.act(x, -2.6, 1.1, 'door', () => R.G.exit(), { py: h + 0.3 });
}
function treeLights(R, x, z, h, seed) {
  const tb = new Batch(); fir(tb, x, z, h, seed, { col: '#2a5040', snow: false }); tb.build(R.group);
  const n = 44, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial(), n);
  const r = rng(seed), info = [], M4 = new THREE.Matrix4(), palette = ['#ff5a4a', '#ffd34a', '#5ab0ff', '#7aff9a', '#ff9ad8'].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) { const hy = h * 0.15 + r() * h * 0.75, rad = h * 0.34 * (1 - (hy - h * 0.12) / (h * 0.88)) + 0.06, a = r() * 6.28; M4.setPosition(x + Math.cos(a) * rad, hy, z + Math.sin(a) * rad); bulbs.setMatrixAt(i, M4); info.push({ c: palette[i % 5], p: r() * 6, y: hy }); bulbs.setColorAt(i, info[i].c); }
  R.group.add(bulbs);
  for (let i = 0; i < 10; i++) { const a = r() * 6.28, rad = h * 0.25 * (1 - (0.3 + r() * 0.5) * 0.7); const o = part(R.group, new THREE.SphereGeometry(0.07, 8, 6), pick(r, ['#c8302f', '#e8c050', '#4a7ac8', '#e8e8f0']), x + Math.cos(a) * rad, h * (0.25 + r() * 0.5), z + Math.sin(a) * rad, 1, 1, 1, 0); void o; }
  const star = part(R.group, new THREE.OctahedronGeometry(0.16), '#ffe48a', x, h * 0.97, z, 1, 1, 0.4, 0); star.material = MAT.glow('#ffe48a');
  halo(R.group, V3(x, h * 0.97, z + 0.1), '#ffe08a', 0.9); halo(R.group, V3(x, h * 0.5, z + 0.5), '#ffc090', 3);
  R.light(V3(x, h * 0.55, z + 0.9), '#ffc890', 0.6, 5, 0.1);
  // presents
  const pr = [['#b8352f', '#e8d060'], ['#2f6a4a', '#e8e0d0'], ['#3a5a9a', '#d84a4a']];
  pr.forEach(([c, rb], i) => { const px = x - 0.6 + i * 0.55, pz = z + 0.6 + (i % 2) * 0.2, s = 0.32 + (i % 2) * 0.12; part(R.group, new THREE.BoxGeometry(s, s * 0.8, s), c, px, s * 0.4, pz, 1, 1, 1, 0.01).rotation.y = i * 0.4; part(R.group, new THREE.BoxGeometry(s + 0.02, s * 0.8 + 0.02, 0.06), rb, px, s * 0.4, pz, 1, 1, 1, 0).rotation.y = i * 0.4; });
  let mode = 0; const tmp = new THREE.Color(), off = new THREE.Color('#3a3050');
  R.upd.push((t) => { for (let i = 0; i < n; i++) { const b = info[i]; const on = mode === 0 ? 0.55 + 0.45 * Math.sin(t * 1.6 + b.p) : mode === 1 ? (Math.floor(t * 4 + b.y * 2) % 3 === 0 ? 1 : 0.2) : mode === 2 ? 0.5 + 0.5 * Math.sin(t * 6 + i) : 0; tmp.copy(off).lerp(b.c, on); bulbs.setColorAt(i, tmp); } bulbs.instanceColor.needsUpdate = true; });
  R.circ(x, z, h * 0.3);
  R.act(x, z + h * 0.34 + 0.6, 1.2, 'sparkle', () => { mode = (mode + 1) % 4; if (mode === 3) Sound.click(); else { const base = [784, 988, 1175][mode]; [1, 1.26, 1.5].forEach((m, i) => setTimeout(() => Sound.chime(base * m, 0.06), i * 120)); } }, { py: h + 0.2 });
}
function steam(R, x, y, z, rate = 1) { R.upd.push((t, dt) => { if (Math.random() < dt * rate * 3) R.G.soft.emit({ x: x + (Math.random() - 0.5) * 0.05, y, z, vy: 0.3, vx: 0.05, life: 2.4, size: 0.1, grow: 0.25, a: 0.35, col: [1, 1, 1], jitter: 0.3 }); }); }
function lamp(R, x, y, z, on = true, standing = false) {
  const g = new THREE.Group(); g.position.set(x, y, z); R.group.add(g);
  const shadeOn = MAT.glow('#ffd890'), shadeOff = MAT.col('#c8a070');
  if (standing) part(g, new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6), '#3a2a24', 0, -0.75, 0, 1, 1, 1, 0.01);
  else part(g, new THREE.CylinderGeometry(0.1, 0.16, 0.35, 10), '#5a7a6a', 0, -0.25, 0, 1, 1, 1, 0.01);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.3, 0.32, 12, 1, true), on ? shadeOn : shadeOff); sh.material.side = THREE.DoubleSide; sh.position.y = 0.08; g.add(sh);
  const L = R.light(V3(x, y + 0.1, z + 0.3), '#ffbe6a', on ? 1.3 : 0, 6, 0.05);
  const h1 = halo(g, V3(0, 0.05, 0.05), '#ffd090', 1.4); h1.visible = on;
  const st = { on };
  R.act(x, z + 0.9, 1.0, 'light', () => { st.on = !st.on; sh.material = st.on ? shadeOn : shadeOff; L.power = st.on ? 1.3 : 0; h1.visible = st.on; Sound.click(); }, { py: y + 0.6 });
  return st;
}
function bookRow(B, x0, x1, y, z, seed, d = 0.28) {
  const r = rng(seed); let x = x0;
  const cols = ['#8a2f2a', '#2f4a6a', '#5a6a3a', '#7a5a2a', '#4a2a4a', '#a87a3a', '#2a4a4a'];
  while (x < x1 - 0.06) {
    const w = 0.05 + r() * 0.07, h = 0.24 + r() * 0.16;
    if (r() < 0.08 && x < x1 - 0.3) { const g = boxG(h, w * 1.2, d * 0.9); tr(g, x + h / 2, y + w * 0.6, z); B.add(MAT.col(pick(r, cols)), g); x += h + 0.02; continue; }
    const tilt = r() < 0.1 ? 0.25 : 0;
    const g = boxG(w, h, d * (0.85 + r() * 0.15)); tr(g, x + w / 2 + tilt * h * 0.5, y + h / 2, z, 0, 0, -tilt); B.add(MAT.lam(T.cloth(pick(r, cols), 6)), g, { map: 1 });
    x += w + 0.005 + tilt * h;
  }
}
// ------------------------------------------------------------------ rooms
const BUILD = {
  cottage(R, B) {
    shell(R, B, { wall: MAT.lam(T.wallpaper('#7e3a40', '#e8c070')), floor: MAT.lam(T.planks('#7a5238', 3, false)), holes: [{ x: -0.3, w: 1.6, y0: 1.0, y1: 2.7 }], trim: '#3a2420' });
    nightWindow(R, B, -0.3, 1.0, 1.6, 1.7, { curtains: '#a8484e' });
    const stone = MAT.lam(T.stone('#9a8c88', 4));
    fireplace(R, B, -3.6, 2.6, stone, 4.6);
    // mantel: clock, candles, garland, stockings
    const mclock = part(R.group, new THREE.BoxGeometry(0.4, 0.42, 0.2), '#6a3a28', -3.6, 1.84, -3.15); void mclock;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.13, 18), MAT.basic(T.clockFace(), '#ffffff')); face.position.set(-3.6, 1.88, -3.04); R.group.add(face);
    for (const cx of [-4.5, -2.7]) { part(R.group, new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), '#efe6d0', cx, 1.75, -3.15, 1, 1, 1, 0.01); const fl = new Fire(R.group, V3(cx, 1.87, -3.15), 0.08, 0.14, 1); R.upd.push((t, dt, pl, cam) => fl.update(t, dt, cam)); halo(R.group, V3(cx, 1.92, -3.1), '#ffd080', 0.5); }
    const gar = new THREE.CatmullRomCurve3([V3(-4.95, 1.66, -2.82), V3(-4.3, 1.42, -2.78), V3(-3.6, 1.6, -2.8), V3(-2.9, 1.42, -2.78), V3(-2.25, 1.66, -2.82)]);
    B.add(MAT.lam(T.needles('#2f6a3e', 5)), new THREE.TubeGeometry(gar, 30, 0.07, 6), { map: 0.3 });
    const rr = rng(77); for (let i = 0; i < 9; i++) { const p = gar.getPoint(i / 8 * 0.9 + 0.05); const bb = new THREE.SphereGeometry(0.035, 6, 4); tr(bb, p.x, p.y - 0.04, p.z + 0.06); B.add(MAT.col(rr() < 0.5 ? '#d43a3a' : '#e8c050'), bb); }
    [['#b8352f', -4.4], ['#2f6a4a', -3.6], ['#3a5a9a', -2.8]].forEach(([c, sx], i) => {
      const g = new THREE.Group(); g.position.set(sx, 1.5, -2.83); R.group.add(g);
      part(g, new THREE.BoxGeometry(0.2, 0.42, 0.08), c, 0, -0.22, 0, 1, 1, 1, 0.01); part(g, new THREE.BoxGeometry(0.28, 0.12, 0.09), c, 0.06, -0.46, 0, 1, 1, 1, 0.01); part(g, new THREE.BoxGeometry(0.24, 0.1, 0.1), '#f0ece0', 0, -0.02, 0, 1, 1, 1, 0.01);
      R.upd.push((t) => { g.rotation.z = Math.sin(t * 1.3 + i) * 0.03; });
    });
    // rug, armchair, knitting basket with yarn trailing to the chair
    { const g = new THREE.PlaneGeometry(4.2, 2.8); tr(g, -2.7, 0.012, -0.5, -Math.PI / 2); B.add(MAT.lam(T.carpet('#8a3038', '#e8c070')), g); }
    armchair(R, B, -1.3, -0.9, -0.9, '#4a6a8a');
    { const kb = new THREE.CylinderGeometry(0.28, 0.22, 0.3, 12, 1, true); tr(kb, -0.4, 0.15, 0.2); B.add(MAT.lam(T.planks('#a8865a', 2)), kb, { map: 0.4 });
      const y1 = part(R.group, new THREE.SphereGeometry(0.12, 10, 8), '#c84a4a', -0.45, 0.3, 0.2, 1, 1, 1, 0.01), y2 = part(R.group, new THREE.SphereGeometry(0.1, 10, 8), '#e8d060', -0.3, 0.28, 0.12, 1, 1, 1, 0.01); void y1; void y2;
      const n1 = new THREE.CylinderGeometry(0.01, 0.01, 0.6); tr(n1, -0.35, 0.42, 0.2, 0.3, 0, 0.6); B.add(MAT.col('#d8c8a0'), n1); const n2 = n1.clone(); n2.translate(0.08, 0, 0); B.add(MAT.col('#d8c8a0'), n2);
      const yarn = new THREE.CatmullRomCurve3([V3(-0.45, 0.32, 0.2), V3(-0.6, 0.02, 0.55), V3(-1.0, 0.02, 0.4), V3(-1.2, 0.02, 0.0), V3(-1.25, 0.6, -0.35)]); B.add(MAT.col('#c84a4a'), new THREE.TubeGeometry(yarn, 20, 0.012, 4));
      R.circ(-0.4, 0.2, 0.32); }
    // the old dog asleep by the fire: pet it and its tail thumps the floor
    { const d = dog(R.group); d.g.position.set(-3.3, 0.02, -0.7); d.g.rotation.y = 0.35; d.g.scale.setScalar(1.1);
      let wag = 0;
      R.upd.push((t, dt) => { d.g.rotation.z = wag > 0.3 ? Math.sin(t * 9) * 0.1 * wag : 0; d.g.position.y = 0.02 + (wag > 0.6 ? Math.abs(Math.sin(t * 7)) * 0.05 : 0); d.g.children[0].scale.y = 0.25 * (1 + Math.sin(t * 1.4) * 0.06); wag = Math.max(0, wag - dt * 0.4); d.tail.rotation.y = Math.sin(t * 14) * 0.7 * wag; d.ear.rotation.z = Math.sin(t * 0.7) * 0.05; if (Math.random() < dt * 0.15) R.G.soft.emit({ x: -2.6, y: 0.35, z: -0.5, vy: 0.2, life: 1.2, size: 0.12, a: 0.12, col: [1, 1, 1] }); });
      R.circ(-3.2, -0.6, 0.75);
      R.act(-2.7, 0.3, 1.1, 'paw', () => { wag = 1; Sound.thump(); setTimeout(() => Sound.wuff(), 500); R.G.love(-3.2, 0.8, -0.6, 6); }, { py: 1.0, at: V3(-3.2, 0, -0.6) }); }
    // cookies and milk left on the hearth stool
    { table(B, -1.95, -2.25, 0.5, 0.5, 0.45, MAT.lam(T.wood('#6a4a34', 5)));
      const plate = new THREE.CylinderGeometry(0.2, 0.17, 0.03, 16); tr(plate, -1.95, 0.5, -2.25); B.add(MAT.col('#f0ece4'), plate);
      const milk = part(R.group, new THREE.CylinderGeometry(0.05, 0.045, 0.18, 10), '#f6f4ec', -1.8, 0.6, -2.4, 1, 1, 1, 0.01); void milk;
      const cookies = [0, 1, 2].map((i) => part(R.group, new THREE.CylinderGeometry(0.07, 0.07, 0.025, 10), '#c08040', -2.0 + i * 0.07, 0.53 + i * 0.02, -2.2 + (i % 2) * 0.05, 1, 1, 1, 0.006));
      let left = 3;
      R.circ(-1.95, -2.25, 0.4);
      R.act(-1.95, -1.6, 0.9, 'cookie', (pl) => { left--; cookies[left].visible = false; Sound.pop(); pl.pose = 'eat'; pl.poseT = 0; pl.poseDur = 1.5; setTimeout(() => Sound.munch(), 300); R.G.love(pl.x, 1.3, pl.z, 3); for (let i = 0; i < 10; i++) R.G.soft.emit({ x: -1.95, y: 0.55, z: -2.2, vx: (Math.random() - 0.5) * 0.8, vy: 0.6, vz: (Math.random() - 0.5) * 0.8, grav: -6, life: 0.8, size: 0.03, col: [0.75, 0.5, 0.25], floor: 0.02 }); }, { py: 1.2, when: () => left > 0 }); }
    // dresser with lamp and a music box
    { const wood = MAT.lam(T.wood('#5a3a2a', 9)); box(B, wood, 1.8, 0.9, 0.55, 1.6, 0.45, -3.2, 0, 1, 0.01);
      for (const y of [0.25, 0.6]) for (const sx of [-0.45, 0.45]) { box(B, MAT.lam(T.wood('#6a4632', 10)), 0.8, 0.28, 0.04, 1.6 + sx, y, -2.92, 0, 1, 0.004); const k = new THREE.SphereGeometry(0.03, 6, 4); tr(k, 1.6 + sx, y, -2.88); B.add(MAT.col('#d4b062'), k); }
      R.box(0.7, 2.5, -3.5, -2.9);
      lamp(R, 1.0, 1.15, -3.2, true);
      const mb = new THREE.Group(); mb.position.set(2.05, 0.9, -3.15); R.group.add(mb);
      part(mb, new THREE.BoxGeometry(0.36, 0.16, 0.26), '#7a3a5a', 0, 0.08, 0, 1, 1, 1, 0.01);
      const lid = new THREE.Group(); lid.position.set(0, 0.16, -0.13); mb.add(lid); part(lid, new THREE.BoxGeometry(0.37, 0.04, 0.27), '#8a4a6a', 0, 0.02, 0.135, 1, 1, 1, 0.01);
      const dancer = new THREE.Group(); dancer.position.y = 0.16; mb.add(dancer); part(dancer, new THREE.ConeGeometry(0.05, 0.1, 8), '#f0b8c8', 0, 0.05, 0, 1, 1, 1, 0.005); part(dancer, new THREE.SphereGeometry(0.025, 6, 5), '#f6e0c8', 0, 0.13, 0, 1, 1, 1, 0.005); dancer.visible = false;
      let play = 0; R.upd.push((t, dt) => { play = Math.max(0, play - dt); lid.rotation.x = approach(lid.rotation.x, play > 0 ? -1.6 : 0, 4, dt); dancer.visible = lid.rotation.x < -0.8; dancer.rotation.y += dt * 2.5; if (play > 0.5 && Math.random() < dt * 2.5) R.G.notes.emit({ x: 2.05, y: 1.2, z: -3.0, vx: (Math.random() - 0.5) * 0.3, vy: 0.4, vz: 0.2, life: 2.4, size: 0.16, col: [1, 0.85, 0.6], jitter: 0.6 }); });
      R.act(2.05, -2.4, 0.8, 'note', () => { if (play > 0) return; play = 7.5; Sound.musicBox(); }, { py: 1.6 });
      frame(B, 1.2, 2.3, 0.7, 0.55, '#6a7a5a', 2); frame(B, 2.2, 2.15, 0.45, 0.6, '#8a6a7a', 3); }
    treeLights(R, 3.5, -2.3, 2.9, 333);
    // coat and boots by the door; puddles where snow melted off them
    { door(R, B, 5.4, 1.1, 2.35, '#7a3a2a');
      for (const s of [0, 1]) { const g = new THREE.Group(); g.position.set(4.5 + s * 0.26, 0, -3.1); R.group.add(g); part(g, new THREE.BoxGeometry(0.16, 0.34, 0.16), '#3a2a24', 0, 0.17, 0); part(g, new THREE.BoxGeometry(0.16, 0.12, 0.3), '#3a2a24', 0, 0.06, 0.08); }
      pool(R.group, 4.63, -2.9, '#7080b0', 0.8, 0.015);
      box(B, MAT.lam(T.wood('#4a3020', 3)), 0.6, 0.08, 0.1, 4.6, 2.0, -3.45, 0, 1, 0.005);
      const coat = new THREE.SphereGeometry(1, 10, 8); tr(coat, 4.5, 1.55, -3.3, 0, 0, 0, 0.25, 0.5, 0.12); wobble(coat, 0.04, 3, 3); B.add(MAT.lam(T.cloth('#3a4a6a', 3)), coat, { map: 1 });
      const sc = new THREE.Group(); sc.position.set(4.75, 1.95, -3.32); R.group.add(sc); part(sc, new THREE.BoxGeometry(0.12, 0.9, 0.04), '#d8a040', 0, -0.45, 0, 1, 1, 1, 0.01); R.circ(4.6, -3.1, 0.3); }
    // a mouse who lives behind the skirting board
    { const hole = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12, 0, Math.PI), MAT.col('#120a0e')); hole.position.set(-5.5, 0.02, -3.47); R.group.add(hole);
      const m = new THREE.Group(); R.group.add(m); part(m, new THREE.SphereGeometry(0.07, 10, 8), '#8a8090', 0, 0.06, 0, 1, 0.8, 1.4, 0.008); for (const s of [-1, 1]) part(m, new THREE.SphereGeometry(0.03, 6, 5), '#c8a0a8', s * 0.04, 0.12, 0.05, 1, 1, 0.4, 0.004);
      let tt = 6, out = 0; m.position.set(-5.5, 0, -3.5);
      R.upd.push((t, dt, pl) => { tt -= dt; const scared = Math.hypot(pl.x + 5.5, pl.z + 3) < 1.6; if (tt < 0) { out = 1; if (tt < -3 || scared) { tt = 10 + Math.random() * 12; } } else out = 0; if (scared) out = 0; m.position.z = approach(m.position.z, out ? -3.2 : -3.55, 1.2, dt); m.visible = m.position.z > -3.5; }); }
    R.spawn = { x: 5.4, z: -2.1, yaw: 0 };
  },
  bakery(R, B) {
    shell(R, B, { wall: MAT.lam(T.plaster('#e2cca2', 21)), floor: MAT.lam(T.flagstone('#b8a898', 4)), floorMap: 3, holes: [{ x: 3.6, w: 1.4, y0: 1.1, y1: 2.6 }], trim: '#5a3a28', ceil: MAT.lam(T.plaster('#d8c0a0', 22)) });
    nightWindow(R, B, 3.6, 1.1, 1.4, 1.5, { curtains: '#d8c27a', frame: '#6a4530' });
    // brick oven with an iron door that swings open on the embers
    { const brick = MAT.lam(T.brick('#a85a4a', 7));
      box(B, brick, 2.6, 1.0, 1.6, -4.2, 0.5, -2.85, 0, 1, 0.03);
      const dome = new THREE.SphereGeometry(1.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); tr(dome, -4.2, 1.0, -2.85, 0, 0, 0, 1.1, 1.0, 0.75); wobble(dome, 0.05, 2, 3); B.add(brick, dome, { map: 1 });
      box(B, brick, 0.7, 2.6, 0.7, -4.2, 3.3, -3.2, 0, 1, 0.02);
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16, 0, Math.PI), MAT.glow('#ff8a3a')); mouth.position.set(-4.2, 1.02, -2.0); R.group.add(mouth);
      const piv = new THREE.Group(); piv.position.set(-4.62, 1.02, -1.98); R.group.add(piv);
      const dr = part(piv, new THREE.CircleGeometry(0.43, 16, 0, Math.PI), '#2a2630', 0.42, 0, 0.01, 1, 1, 1, 0); dr.material = MAT.col('#2a2630'); dr.material.side = THREE.DoubleSide;
      const L = R.light(V3(-4.2, 1.3, -1.4), '#ff8a3a', 0.5, 6, 0.5);
      const h = halo(R.group, V3(-4.2, 1.15, -1.8), '#ff9040', 1.6); h.visible = false;
      let open = false, a = 0; const fr = { x: -4.2, z: -1.8, level: 0.2, range: 4 }; R.fires.push(fr);
      R.upd.push((t, dt) => { a = approach(a, open ? 1 : 0, 2.5, dt); piv.rotation.y = -a * 1.9; L.power = 0.3 + a * 1.6; h.visible = a > 0.2; fr.level = 0.2 + a * 0.8; if (a > 0.5 && Math.random() < dt * 8) R.G.glow.emit({ x: -4.2 + (Math.random() - 0.5) * 0.4, y: 1.2, z: -1.9, vy: 0.6, vz: 0.3, life: 1, size: 0.04, col: [1, 0.6, 0.2], jitter: 2 }); if (a > 0.5 && Math.random() < dt * 2) R.G.soft.emit({ x: -4.2, y: 1.4, z: -1.8, vy: 0.4, life: 2.5, size: 0.3, grow: 0.3, a: 0.2, col: [1, 0.95, 0.9] }); });
      // peel and loaves waiting
      cyl(B, MAT.lam(T.wood('#a8865a', 2)), 0.03, 0.03, 2.4, -5.6, 1.2, -3.0, 6, 0, 0.2);
      R.box(-5.6, -2.8, -3.6, -1.95);
      R.act(-4.2, -1.3, 1.1, 'flame', () => { open = !open; Sound.oven(open); }, { py: 2.3 }); }
    // work table, dough, flour; the badger baker kneading behind it
    { const wood = MAT.lam(T.wood('#8a6a4a', 12)); table(B, -1.5, -1.6, 2.2, 1.0, 0.95, wood);
      const dough = new THREE.Group(); dough.position.set(-1.5, 1.02, -1.6); R.group.add(dough); part(dough, new THREE.SphereGeometry(0.22, 12, 8), '#f2e2c0', 0, 0, 0, 1.2, 0.45, 1, 0.01);
      const fl = new THREE.CircleGeometry(0.5, 12); tr(fl, -1.0, 0.995, -1.6, -Math.PI / 2); B.add(MAT.col('#f6f2ea'), fl);
      const pin = new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8); tr(pin, -0.7, 1.03, -1.5, 0, 0.3, Math.PI / 2); B.add(MAT.lam(T.wood('#c8a070', 2)), pin);
      for (let i = 0; i < 4; i++) { const g = new THREE.SphereGeometry(0.07, 8, 6); tr(g, -2.3 + i * 0.12, 1.02, -1.3, 0, 0, 0, 1.2, 0.6, 1); B.add(MAT.col('#e8cfa0'), g); }
      R.box(-2.65, -0.35, -2.15, -1.05);
      const bk = badger(R.group); bk.g.position.set(-1.5, 0, -2.6); R.circ(-1.5, -2.6, 0.4);
      let wave = 0;
      R.upd.push((t, dt) => { wave = Math.max(0, wave - dt); const k = Math.sin(t * 3.2); if (wave > 0) { bk.arms[1].rotation.x = -2.6; bk.arms[1].rotation.z = -0.3 + Math.sin(t * 12) * 0.35; bk.arms[0].rotation.x = -0.6; bk.head.rotation.x = -0.1; } else { bk.arms[0].rotation.x = -0.75 + k * 0.25; bk.arms[1].rotation.x = -0.75 - k * 0.25; bk.arms[1].rotation.z = 0; bk.head.rotation.x = 0.25 + k * 0.03; dough.scale.y = 1 - Math.abs(k) * 0.15; } bk.g.position.y = Math.abs(k) * 0.01; });
      R.act(-1.5, -0.6, 1.2, 'basket', () => { wave = 2.2; R.G.quests.baker.go(); }, { when: () => !!(R.G.quests && R.G.quests.baker && R.G.quests.baker.ready()), py: 2.2 });
      R.act(-1.5, -0.6, 1.2, 'wave', () => { wave = 2.2; Sound.flourPuff(); for (let i = 0; i < 40; i++) R.G.soft.emit({ x: -1.5 + (Math.random() - 0.5) * 0.6, y: 1.1, z: -1.6, vx: (Math.random() - 0.5) * 1.2, vy: 0.4 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 1.2 + 0.3, drag: 1.5, grav: -0.3, life: 2, size: 0.12, grow: 0.15, a: 0.5, col: [1, 0.98, 0.94] }); }, { py: 2.4 }); }
    // shelves of bread on the back wall
    { const wood = MAT.lam(T.wood('#6a4632', 13)), r = rng(55);
      for (const y of [1.0, 1.65, 2.3]) { box(B, wood, 3.0, 0.07, 0.45, 0.9, y, -3.25, 0, 1, 0.01); for (let x = -0.4; x < 2.3; x += 0.32 + r() * 0.1) { const kind = r(); if (kind < 0.5) { const g = new THREE.SphereGeometry(0.15, 10, 8); tr(g, x, y + 0.1, -3.2, 0, r(), 0, 1.3, 0.7, 0.9); wobble(g, 0.02, 4, x); B.add(MAT.col(pick(r, ['#b8702e', '#c8803a', '#a85a28'])), g); } else if (kind < 0.8) { const g = new THREE.TorusGeometry(0.09, 0.035, 6, 12); tr(g, x, y + 0.13, -3.2); B.add(MAT.col('#a85a28'), g); } else { const g = new THREE.CylinderGeometry(0.07, 0.07, 0.2, 8); tr(g, x, y + 0.14, -3.2); B.add(MAT.col(pick(r, ['#d8c8a8', '#c8a06a', '#8a5a3a'])), g); } } }
      for (const sx of [-0.6, 2.4]) box(B, wood, 0.08, 1.6, 0.45, sx, 1.65, -3.25, 0, 1, 0.01); }
    // counter with the day's bread and a candle
    { const wood = MAT.lam(T.planks('#7a4a30', 15));
      box(B, wood, 3.6, 1.05, 0.8, 2.3, 0.52, -0.9, 0, 1, 0.02); box(B, MAT.lam(T.wood('#a87a50', 16)), 3.8, 0.08, 0.9, 2.3, 1.08, -0.9, 0, 1, 0.01);
      R.box(0.4, 4.2, -1.35, -0.45);
      const r = rng(9); for (let i = 0; i < 5; i++) { const g = new THREE.SphereGeometry(0.17, 10, 8); tr(g, 1.4 + i * 0.4, 1.2, -1.0 + (r() - 0.5) * 0.2, 0, r(), 0, 1.4, 0.7, 0.9); wobble(g, 0.02, 4, i); B.add(MAT.col(pick(r, ['#b8702e', '#c8803a'])), g); }
      const bk = new THREE.CylinderGeometry(0.3, 0.24, 0.2, 12, 1, true); tr(bk, 3.6, 1.22, -0.9); B.add(MAT.lam(T.planks('#a8865a', 3)), bk, { map: 0.4 });
      for (let i = 0; i < 4; i++) { const g = new THREE.TorusGeometry(0.08, 0.03, 6, 12); tr(g, 3.5 + (i % 2) * 0.15, 1.33, -0.95 + (i >> 1) * 0.1, -1.2); B.add(MAT.col('#a85a28'), g); }
      const cand = new THREE.Group(); cand.position.set(0.8, 1.12, -0.9); R.group.add(cand); part(cand, new THREE.CylinderGeometry(0.1, 0.12, 0.03, 10), '#c8a050', 0, 0.015, 0, 1, 1, 1, 0.01); part(cand, new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8), '#efe6d0', 0, 0.14, 0, 1, 1, 1, 0.008);
      const fl = new Fire(cand, V3(0, 0.26, 0), 0.09, 0.15, 1); const L = R.light(V3(0.8, 1.6, -0.6), '#ffc070', 0.7, 4, 0.3); const h = halo(cand, V3(0, 0.33, 0.05), '#ffd080', 0.6);
      let lit = true; R.upd.push((t, dt, pl, cam) => fl.update(t, dt, cam));
      R.act(0.8, -0.1, 0.9, 'flame', () => { lit = !lit; fl.mesh.visible = lit; h.visible = lit; L.power = lit ? 0.7 : 0; Sound.snuff(lit); if (!lit) for (let i = 0; i < 6; i++) R.G.soft.emit({ x: 0.8, y: 1.42, z: -0.9, vy: 0.4, vx: 0.05, jitter: 0.5, life: 2.2, size: 0.06, grow: 0.12, a: 0.5, col: [0.7, 0.7, 0.75] }); }, { py: 1.9 }); }
    // pots hanging from a rail over the table
    { cyl(B, MAT.col('#3a2a24'), 0.025, 0.025, 2.6, -1.5, 3.4, -1.6, 6, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) { const x = -2.5 + i * 0.5, g = new THREE.Group(); g.position.set(x, 3.38, -1.6); R.group.add(g); part(g, new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4), '#2a2230', 0, -0.15, 0, 1, 1, 1, 0); const c = i % 2 ? '#b87a4a' : '#5a5a6a'; part(g, new THREE.CylinderGeometry(0.13 + (i % 3) * 0.03, 0.1 + (i % 3) * 0.02, 0.16, 12), c, 0, -0.38, 0, 1, 1, 1, 0.01); R.upd.push((t) => { g.rotation.z = Math.sin(t * 0.9 + i) * 0.02; }); } }
    // the cat purring on its stool by the window
    { const s = MAT.lam(T.wood('#6a4632', 4)); cyl(B, s, 0.25, 0.25, 0.06, 4.9, 0.7, 0.4, 12); for (const a of [0, 2.1, 4.2]) cyl(B, s, 0.025, 0.03, 0.7, 4.9 + Math.cos(a) * 0.17, 0.35, 0.4 + Math.sin(a) * 0.17, 5);
      const c = cat(R.group, '#c87a3a'); c.g.position.set(4.9, 0.72, 0.4); c.g.rotation.y = -2.2;
      let purr = 0;
      R.upd.push((t, dt) => { purr = Math.max(0, purr - dt); c.tail.rotation.z = Math.sin(t * (purr > 0 ? 1 : 0.6)) * 0.4; c.g.children[0].scale.x = 0.3 * (purr > 4.5 ? 1.25 : 1); c.head.rotation.z = purr > 0 ? Math.sin(t * 2) * 0.25 : 0; c.g.children[0].scale.y = 0.15 * (1 + Math.sin(t * (purr > 0 ? 18 : 1.5)) * (purr > 0 ? 0.03 : 0.05)); if (purr <= 0 && Sound.loops && Sound.loops.purr && Sound.loops.purr.target > 0) Sound.setLoop('purr', 0); });
      R.circ(4.9, 0.4, 0.35);
      R.act(4.9, 1.2, 0.9, 'paw', () => { purr = 6; Sound.setLoop('purr', 0.5); R.G.love(4.9, 1.2, 0.4, 7); }, { py: 1.4, at: V3(4.9, 0, 0.4) }); }
    // flour sacks and a trail of floury paw prints
    { for (let i = 0; i < 3; i++) { const g = new THREE.SphereGeometry(0.3, 10, 8); tr(g, -5.7 + i * 0.45, 0.33, -1.0 + (i % 2) * 0.3, 0, i, 0, 1, 1.3, 0.85); wobble(g, 0.04, 4, i); B.add(MAT.lam(T.cloth('#e0d4b8', 7)), g, { map: 1 }); } R.circ(-5.3, -0.9, 0.6);
      for (let i = 0; i < 9; i++) { const g = new THREE.CircleGeometry(0.06, 8); tr(g, -4.9 + i * 0.4, 0.011, 0.1 + Math.sin(i) * 0.3 + (i % 2) * 0.12, -Math.PI / 2); B.add(MAT.col('#ece6da'), g); } }
    door(R, B, 5.5, 1.1, 2.35, '#6b4530');
    R.spawn = { x: 5.5, z: -2.1, yaw: 0 };
  },
  attic(R, B) {
    // low knee wall at the back, the roof slopes up towards you
    const planks = MAT.lam(T.planks('#8a6a50', 31));
    shell(R, B, { wall: planks, floor: MAT.lam(T.planks('#6a4a34', 32, false)), holes: [{ x: -0.9, w: 0.9, y0: 0.8, y1: 1.7 }], backH: 2.1, sideH: 6.5, noCeil: true, trim: '#3a2a20' });
    nightWindow(R, B, -0.9, 0.8, 0.9, 0.9, {});
    { const L = 8.6, a = -Math.atan2(4.0, 7.6); const g = boxG(14, 0.2, L, 1); tr(g, 0, 2.1 + 2.0, -3.6 + 3.8, a); B.add(MAT.lam(T.planks('#7a5a42', 33)), g, { map: 2 });
      for (let x = -6; x <= 6; x += 1.5) { const rf = boxG(0.22, 0.26, L, 2); tr(rf, x, 2.1 + 1.88, -3.6 + 3.8, a); wobble(rf, 0.03, 1.4, x); B.add(MAT.lam(T.wood('#4a3428', 2)), rf, { map: 1 }); }
      const tie = boxG(13.4, 0.24, 0.26, 2); tr(tie, 0, 4.3, 0.6); wobble(tie, 0.04, 1.2, 4); B.add(MAT.lam(T.wood('#4a3428', 2)), tie, { map: 1 });
      // cobweb in the corner, catching the lamplight
      const web = new THREE.CircleGeometry(0.5, 6, 0, Math.PI / 2); tr(web, -6.55, 2.1, -3.4, 0, Math.PI / 2, Math.PI); B.add(new THREE.MeshBasicMaterial({ color: '#c8c8d8', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }), web); }
    const stone = MAT.lam(T.stone('#8a8090', 9));
    fireplace(R, B, 3.6, 2.4, stone, 6.0);
    // bookcase full to bursting; one book wants to be pulled out
    { const wood = MAT.lam(T.wood('#4a2e22', 34)); for (const sx of [-1, 1]) box(B, wood, 0.1, 2.0, 0.45, -3.8 + sx * 1.45, 1.0, -3.3, 0, 1, 0.005); box(B, wood, 3.0, 0.1, 0.47, -3.8, 1.97, -3.3, 0, 1, 0.005);
      box(B, MAT.col('#2a1a16'), 2.9, 1.95, 0.05, -3.8, 1.0, -3.5, 0, 0, 0);
      for (const y of [0.08, 0.55, 1.02, 1.49]) { box(B, wood, 2.9, 0.06, 0.42, -3.8, y, -3.28, 0, 1, 0.005); bookRow(B, -5.2, -2.4, y + 0.03, -3.3, 70 + y * 10); }
      R.box(-5.35, -2.25, -3.6, -3.0);
      const bk = part(R.group, new THREE.BoxGeometry(0.1, 0.36, 0.3), '#2f5a4a', -3.0, 1.26, -3.28, 1, 1, 1, 0.006);
      let pulled = 0, t0 = -1;
      R.upd.push((t, dt) => { if (t0 >= 0) { const k = t - t0; pulled = k < 0.6 ? k / 0.6 : k < 5 ? 1 : Math.max(0, 1 - (k - 5) / 0.6); if (k > 5.7) t0 = -1; } bk.position.z = -3.28 + pulled * 0.3; bk.rotation.z = pulled * 0.25; });
      R.act(-3.0, -2.3, 1.0, 'book', () => { if (t0 >= 0) return; t0 = R.G.time; for (let i = 0; i < 4; i++) setTimeout(() => Sound.page(), 700 + i * 500); for (let i = 0; i < 25; i++) R.G.glow.emit({ x: -3.0 + (Math.random() - 0.5) * 0.6, y: 1.3 + Math.random() * 0.4, z: -2.9, vx: (Math.random() - 0.5) * 0.15, vy: 0.05, life: 4, size: 0.02, a: 0.5, col: [1, 0.9, 0.7], jitter: 0.2, drag: 0.5 }); }, { py: 2.3 }); }
    // reading corner: armchair, side table with teapot, standing lamp
    armchair(R, B, 1.6, -1.0, 0.6, '#7a4a3a');
    { table(B, 0.4, -1.4, 0.6, 0.6, 0.6, MAT.lam(T.wood('#5a3a2a', 3)));
      const tp = new THREE.Group(); tp.position.set(0.35, 0.64, -1.4); R.group.add(tp);
      part(tp, new THREE.SphereGeometry(0.13, 12, 10), '#3a6a8a', 0, 0.11, 0, 1, 0.85, 1, 0.01); const sp = part(tp, new THREE.CylinderGeometry(0.02, 0.035, 0.18, 6), '#3a6a8a', 0.15, 0.13, 0, 1, 1, 1, 0.006); sp.rotation.z = -0.8; part(tp, new THREE.TorusGeometry(0.07, 0.015, 5, 10, Math.PI), '#3a6a8a', -0.13, 0.12, 0, 1, 1, 1, 0.005).rotation.z = Math.PI / 2;
      const cup = part(R.group, new THREE.CylinderGeometry(0.05, 0.04, 0.07, 10), '#efe6d8', 0.6, 0.68, -1.3, 1, 1, 1, 0.006); void cup;
      steam(R, 0.6, 0.74, -1.3, 0.4);
      let pour = 0; R.upd.push((t, dt) => { pour = Math.max(0, pour - dt); tp.rotation.z = approach(tp.rotation.z, pour > 0 ? -0.7 : 0, 3, dt); if (pour > 0.4 && pour < 1.8 && Math.random() < dt * 30) R.G.soft.emit({ x: 0.55, y: 0.8, z: -1.35, vy: -0.6, life: 0.3, size: 0.02, a: 0.8, col: [0.6, 0.35, 0.2] }); });
      R.circ(0.4, -1.4, 0.45);
      R.act(0.4, -0.6, 0.9, 'cup', (pl) => { if (pour > 0) return; pour = 2.4; Sound.pour(); setTimeout(() => { pl.pose = 'eat'; pl.poseT = 0; pl.poseDur = 1.6; R.G.love(pl.x, 1.4, pl.z, 4); }, 2500); for (let i = 0; i < 12; i++) setTimeout(() => R.G.soft.emit({ x: 0.6, y: 0.76, z: -1.3, vy: 0.4, life: 2.4, size: 0.1, grow: 0.25, a: 0.4, col: [1, 1, 1], jitter: 0.3 }), 1000 + i * 90); }, { py: 1.5 });
      lamp(R, 2.7, 1.55, -1.9, true, true); }
    // grandfather clock with a swinging pendulum, ticking
    { const wood = MAT.lam(T.wood('#4a2a1e', 35)); box(B, wood, 0.6, 2.0, 0.4, 1.2, 1.0, -3.3, 0, 1, 0.01); box(B, wood, 0.7, 0.15, 0.45, 1.2, 2.05, -3.3, 0, 1, 0.01);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), MAT.basic(T.clockFace(), '#ffffff')); face.position.set(1.2, 1.7, -3.09); R.group.add(face);
      const glass = new THREE.PlaneGeometry(0.34, 0.9); tr(glass, 1.2, 0.85, -3.095); B.add(MAT.col('#1a1418'), glass);
      const pend = new THREE.Group(); pend.position.set(1.2, 1.3, -3.08); R.group.add(pend); part(pend, new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4), '#c8a050', 0, -0.3, 0, 1, 1, 1, 0); part(pend, new THREE.CylinderGeometry(0.08, 0.08, 0.02, 14), '#d8b060', 0, -0.62, 0, 1, 1, 1, 0).rotation.x = Math.PI / 2;
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.18, 0.01), MAT.col('#1a1420')); hand.geometry.translate(0, 0.09, 0); hand.position.set(1.2, 1.7, -3.08); R.group.add(hand);
      let last = 0;
      R.upd.push((t) => { pend.rotation.z = Math.sin(t * Math.PI) * 0.22; hand.rotation.z = -t * 0.1; const s = Math.floor(t); if (s !== last) { last = s; Sound.tick(s % 2); } });
      R.box(0.85, 1.55, -3.6, -3.05); }
    // binder's press, stacks of books, papers drifting from a table
    { table(B, -1.4, -2.7, 1.6, 0.8, 0.85, MAT.lam(T.wood('#6a4632', 36)));
      box(B, MAT.lam(T.wood('#5a3a2a', 4)), 0.6, 0.12, 0.45, -1.7, 0.95, -2.7, 0, 1, 0.005); box(B, MAT.lam(T.wood('#5a3a2a', 4)), 0.6, 0.1, 0.45, -1.7, 1.25, -2.7, 0, 1, 0.005);
      for (const s of [-1, 1]) cyl(B, MAT.col('#2a2230'), 0.025, 0.025, 0.6, -1.7 + s * 0.25, 1.15, -2.7, 6);
      cyl(B, MAT.col('#2a2230'), 0.03, 0.03, 0.5, -1.7, 1.5, -2.7, 6); cyl(B, MAT.col('#2a2230'), 0.02, 0.02, 0.6, -1.7, 1.72, -2.7, 6, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) { const g = new THREE.PlaneGeometry(0.3, 0.4); tr(g, -1.0 + (i % 3) * 0.15, 0.9 + i * 0.004, -2.7 + (i % 2) * 0.1, -Math.PI / 2, 0, i * 0.4); B.add(MAT.col('#efe6d0'), g); }
      R.box(-2.25, -0.55, -3.15, -2.25);
      const r = rng(4); for (const [px, pz] of [[-5.4, -1.6], [-5.0, 0.9], [0.1, -2.9], [5.2, -0.2]]) { let y = 0; for (let k = 0; k < 4 + (r() * 4 | 0); k++) { const w = 0.35 + r() * 0.15, hh = 0.06 + r() * 0.05; const g = boxG(w, hh, w * 0.75); tr(g, px + (r() - 0.5) * 0.05, y + hh / 2, pz, 0, (r() - 0.5) * 0.5, 0); B.add(MAT.lam(T.cloth(pick(r, ['#8a2f2a', '#2f4a6a', '#5a6a3a', '#7a5a2a']), 9)), g, { map: 1 }); y += hh; } R.circ(px, pz, 0.3); }
      // trunk with a quilt spilling out
      box(B, MAT.lam(T.planks('#5a3a28', 37)), 1.1, 0.6, 0.6, 5.0, 0.3, 1.6, 0.2, 1, 0.02); const q = boxG(0.9, 0.1, 0.7, 4); tr(q, 5.0, 0.62, 1.7, 0.15, 0.2, 0); wobble(q, 0.05, 3, 2); B.add(MAT.lam(T.carpet('#a84a3a', '#e8c070', 3)), q); R.circ(5.0, 1.6, 0.65); }
    // stair hatch down to the shop: the way out
    { const hole = new THREE.PlaneGeometry(1.6, 1.4); tr(hole, -5.0, 0.012, 1.7, -Math.PI / 2); B.add(MAT.col('#140c10'), hole);
      for (let i = 0; i < 3; i++) box(B, MAT.lam(T.wood('#6a4a34', 2)), 1.4, 0.06, 0.3, -5.0, -0.2 - i * 0.25, 1.2 + i * 0.3, 0, 1, 0.005);
      for (const x of [-5.85, -4.15]) { box(B, MAT.lam(T.wood('#4a3428', 2)), 0.08, 0.9, 0.08, x, 0.45, 1.0, 0, 1, 0.005); box(B, MAT.lam(T.wood('#4a3428', 2)), 0.08, 0.9, 0.08, x, 0.45, 2.4, 0, 1, 0.005); }
      box(B, MAT.lam(T.wood('#4a3428', 2)), 0.08, 0.06, 1.5, -4.15, 0.9, 1.7, 0, 1, 0.005);
      R.light(V3(-5.0, -0.5, 1.7), '#ffb060', 0.4, 3); halo(R.group, V3(-5.0, 0.05, 1.7), '#ffb060', 1.5);
      R.box(-5.9, -4.1, 0.95, 2.45);
      R.door = { x: -3.6, z: 1.7 };
      R.act(-3.75, 1.7, 1.0, 'door', () => R.G.exit(), { py: 1.4 }); }
    R.spawn = { x: -3.5, z: 1.7, yaw: Math.PI / 2 };
  },
  workshop(R, B) {
    shell(R, B, { wall: MAT.lam(T.planks('#5e7e7a', 41)), floor: MAT.lam(T.planks('#7a5a3e', 42, false)), holes: [{ x: 1.2, w: 1.5, y0: 1.6, y1: 2.9 }], trim: '#3a2a20', ceil: MAT.lam(T.planks('#6a5040', 43, false)) });
    nightWindow(R, B, 1.2, 1.6, 1.5, 1.3, { frame: '#d8ccb8' });
    // long workbench under the window, tools on a pegboard
    { const wood = MAT.lam(T.wood('#8a6a4a', 44)); table(B, 1.0, -3.0, 3.6, 0.9, 0.95, wood); box(B, wood, 3.4, 0.06, 0.8, 1.0, 0.3, -3.0, 0, 1, 0.005);
      box(B, MAT.lam(T.plaster('#c8b08a', 5)), 1.6, 1.3, 0.04, -1.2, 1.9, -3.46, 0, 1, 0.005);
      const tools = [['#4a3a30', 0.04, 0.5, -1.7, 2.0, 0], ['#8a8a9a', 0.12, 0.3, -1.45, 2.1, 0.3], ['#a8432f', 0.05, 0.35, -1.2, 1.9, 0], ['#6a5a4a', 0.4, 0.05, -0.85, 2.3, 0], ['#8a8a9a', 0.06, 0.4, -0.75, 1.75, -0.2], ['#3a5a7a', 0.25, 0.15, -1.5, 1.55, 0]];
      for (const [c, w, h, x, y, rz] of tools) box(B, MAT.col(c), w, h, 0.04, x, y, -3.42, 0, 0, 0.005, rz);
      for (let i = 0; i < 10; i++) { const g = new THREE.SphereGeometry(0.04 + Math.random() * 0.04, 5, 4); tr(g, -0.6 + Math.random() * 3.2, 0.02, -2.3 + Math.random() * 0.7, 0, 0, 0, 1.6, 0.4, 1); B.add(MAT.col('#d8b888'), g); }
      const r = rng(8); for (let i = 0; i < 8; i++) { const g = new THREE.TorusGeometry(0.05, 0.012, 4, 8, 4); tr(g, 0.2 + r() * 2, 1.0, -2.8 + r() * 0.3, Math.PI / 2, 0, r() * 6); B.add(MAT.col('#e8c898'), g); }
      cyl(B, MAT.col('#3a3a4a'), 0.08, 0.08, 0.25, 2.6, 1.1, -2.7, 8, 0, Math.PI / 2);
      R.box(-0.85, 2.85, -3.5, -2.5);
      const mug = part(R.group, new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), '#c84a3a', 2.4, 1.05, -2.75, 1, 1, 1, 0.008); void mug; steam(R, 2.4, 1.13, -2.75, 0.4); }
    // the wind-up soldier marching along the bench
    { const s = new THREE.Group(); s.position.set(-0.2, 1.0, -2.75); R.group.add(s);
      part(s, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), '#c83a3a', 0, 0.2, 0, 1, 1, 1, 0.008); const legs = [-0.03, 0.03].map((x) => part(s, new THREE.CylinderGeometry(0.025, 0.025, 0.12, 6), '#2a3a6a', x, 0.06, 0, 1, 1, 1, 0.006));
      part(s, new THREE.SphereGeometry(0.045, 8, 6), '#f0d0b0', 0, 0.32, 0, 1, 1, 1, 0.006); part(s, new THREE.CylinderGeometry(0.045, 0.045, 0.12, 8), '#1a1a2a', 0, 0.42, 0, 1, 1, 1, 0.006);
      const key = part(s, new THREE.TorusGeometry(0.04, 0.01, 4, 10), '#d8b060', 0, 0.2, -0.09, 1, 1, 1, 0);
      let go = 0, x = -0.2, dir = 1;
      R.upd.push((t, dt) => { if (go > 0) { go -= dt; x += dir * 0.22 * dt; if (x > 2.0 || x < -0.5) { dir *= -1; s.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; } legs[0].rotation.x = Math.sin(t * 14) * 0.5; legs[1].rotation.x = -Math.sin(t * 14) * 0.5; key.rotation.z += dt * 4; s.position.y = 1.0 + Math.abs(Math.sin(t * 14)) * 0.01; } s.position.x = x; });
      s.rotation.y = Math.PI / 2;
      R.act(0.4, -2.1, 1.0, 'hand', () => { if (go > 0) return; go = 3.2; Sound.windup(); }, { py: 1.9 }); }
    // toy shelves
    { const wood = MAT.lam(T.wood('#6a4632', 45)), r = rng(46);
      for (const y of [0.6, 1.3, 2.0, 2.7]) box(B, wood, 2.6, 0.07, 0.5, -3.6, y, -3.25, 0, 1, 0.01);
      for (const sx of [-4.9, -2.3]) box(B, wood, 0.08, 2.8, 0.5, sx, 1.4, -3.25, 0, 1, 0.01);
      for (const y of [0.64, 1.34, 2.04, 2.74]) for (let x = -4.6; x < -2.6; x += 0.38 + r() * 0.2) {
        const k = r(), c = pick(r, ['#c83a3a', '#3a6aa8', '#e8c050', '#4a8a5a', '#a85aa8']);
        if (k < 0.3) part(R.group, new THREE.SphereGeometry(0.11, 10, 8), c, x, y + 0.11, -3.2, 1, 1, 1, 0.008);
        else if (k < 0.55) { const hs = part(R.group, new THREE.BoxGeometry(0.22, 0.2, 0.2), c, x, y + 0.1, -3.2, 1, 1, 1, 0.008); part(hs, new THREE.ConeGeometry(0.18, 0.15, 4), '#8a3a2a', 0, 0.17, 0, 1, 1, 1, 0.006).rotation.y = Math.PI / 4; }
        else if (k < 0.75) part(R.group, new THREE.ConeGeometry(0.1, 0.2, 10), c, x, y + 0.12, -3.2, 1, -1, 1, 0.008);
        else { const d = part(R.group, new THREE.CylinderGeometry(0.06, 0.09, 0.22, 8), c, x, y + 0.11, -3.2, 1, 1, 1, 0.008); part(d, new THREE.SphereGeometry(0.06, 8, 6), '#f0d0b0', 0, 0.16, 0, 1, 1, 1, 0.006); }
      }
      R.box(-4.95, -2.25, -3.6, -2.95); }
    // rocking horse: give it a push
    { const h = new THREE.Group(); h.position.set(-2.0, 0, 0.0); h.rotation.y = 0.5; R.group.add(h);
      const rock = new THREE.Group(); h.add(rock);
      for (const s of [-1, 1]) { const rc = part(rock, new THREE.TorusGeometry(1.1, 0.04, 5, 20, 1.4), '#8a4a2a', 0, 1.1, s * 0.2, 1, 1, 1, 0.01); rc.rotation.z = -Math.PI / 2 - 0.7; }
      part(rock, new THREE.SphereGeometry(1, 12, 10), '#e8dcc8', 0, 0.65, 0, 0.45, 0.2, 0.18); const neck = part(rock, new THREE.CylinderGeometry(0.09, 0.12, 0.4, 8), '#e8dcc8', 0.35, 0.85, 0); neck.rotation.z = -0.6;
      part(rock, new THREE.BoxGeometry(0.3, 0.16, 0.14), '#e8dcc8', 0.55, 1.05, 0); part(rock, new THREE.BoxGeometry(0.28, 0.06, 0.2), '#a83a3a', -0.05, 0.84, 0);
      for (let i = 0; i < 5; i++) part(rock, new THREE.SphereGeometry(0.04, 6, 5), '#5a3a2a', 0.25 + i * 0.05, 0.95 + i * 0.03, 0, 1, 1, 1, 0);
      const tail = part(rock, new THREE.ConeGeometry(0.06, 0.3, 6), '#5a3a2a', -0.48, 0.65, 0); tail.rotation.z = 2.4;
      for (const [x, z] of [[-0.25, -0.12], [-0.25, 0.12], [0.25, -0.12], [0.25, 0.12]]) part(rock, new THREE.CylinderGeometry(0.035, 0.035, 0.42, 6), '#e8dcc8', x, 0.35, z, 1, 1, 1, 0.008);
      for (const [x, y] of [[-0.2, 0.62], [0.1, 0.7], [-0.35, 0.68]]) part(rock, new THREE.SphereGeometry(0.035, 6, 5), '#4a6a9a', x, y, 0.18, 1, 1, 0.4, 0);
      let a = 0, va = 0;
      R.upd.push((t, dt) => { va += -a * 18 * dt; va *= Math.exp(-0.5 * dt); a += va * dt; rock.rotation.z = a; });
      R.circ(-2.0, 0, 0.7);
      R.act(-1.3, 0.8, 1.0, 'hand', () => { va += 1.6; Sound.rock(); setTimeout(() => Sound.rock(), 700); }, { py: 1.6 }); }
    // iron stove with the kettle
    { const iron = MAT.col('#2a2630');
      cyl(B, iron, 0.45, 0.45, 1.0, 4.6, 0.6, -2.7, 14); cyl(B, iron, 0.5, 0.5, 0.06, 4.6, 1.12, -2.7, 14); cyl(B, iron, 0.09, 0.09, 3.6, 4.6, 2.9, -2.9, 8);
      for (const a of [0.6, 2.4, 4.0]) cyl(B, iron, 0.04, 0.04, 0.2, 4.6 + Math.cos(a) * 0.35, 0.08, -2.7 + Math.sin(a) * 0.35, 5);
      const win = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), MAT.glow('#ff8a3a')); win.position.set(4.6, 0.55, -2.24); R.group.add(win);
      const L = R.light(V3(4.6, 0.8, -1.8), '#ff8a3a', 1.0, 6, 0.6); halo(R.group, V3(4.6, 0.55, -2.1), '#ff9040', 1.1); pool(R.group, 4.6, -1.8, '#ff8030', 2.4);
      R.fires.push({ x: 4.6, z: -2.4, level: 0.5, range: 3.5 });
      const k = new THREE.Group(); k.position.set(4.55, 1.15, -2.65); R.group.add(k); part(k, new THREE.SphereGeometry(0.17, 12, 10), '#5a6a7a', 0, 0.13, 0, 1, 0.8, 1, 0.01); const spt = part(k, new THREE.CylinderGeometry(0.02, 0.04, 0.18, 6), '#5a6a7a', 0.18, 0.15, 0, 1, 1, 1, 0.006); spt.rotation.z = -0.9;
      let boil = 0; R.upd.push((t, dt) => { boil = Math.max(0, boil - dt); k.position.y = 1.15 + (boil > 0.5 ? Math.abs(Math.sin(t * 30)) * 0.01 : 0); if (Math.random() < dt * (boil > 0.5 ? 25 : 0.8)) R.G.soft.emit({ x: 4.8, y: 1.38, z: -2.65, vx: 0.4, vy: 0.5, life: 2, size: 0.1, grow: 0.3, a: 0.4, col: [1, 1, 1], jitter: 0.3 }); });
      R.circ(4.6, -2.7, 0.65);
      R.act(4.4, -1.7, 1.0, 'cup', () => { if (boil > 0) return; boil = 3.2; Sound.kettle(); setTimeout(() => R.G.tune(4.8, 1.6, -2.65, 4), 1200); }, { py: 2.0 }); void L; }
    // chair with a cardigan over the back
    { const wood = MAT.lam(T.wood('#6a4632', 47)); box(B, wood, 0.55, 0.06, 0.55, 3.0, 0.55, -1.2, 0, 1, 0.01); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(B, wood, 0.05, 0.55, 0.05, 3.0 + sx * 0.23, 0.27, -1.2 + sz * 0.23, 0, 1, 0.005); box(B, wood, 0.55, 0.6, 0.05, 3.0, 0.9, -1.48, 0, 1, 0.01);
      const cd = boxG(0.62, 0.5, 0.14, 4); tr(cd, 3.0, 1.0, -1.45); wobble(cd, 0.04, 3, 4); B.add(MAT.lam(T.cloth('#7a8a4a', 4)), cd, { map: 1 }); R.circ(3.0, -1.2, 0.4); }
    // the lamp over the bench, swaying a touch in the draught
    { const g = new THREE.Group(); g.position.set(1.0, 4.6, -2.7); R.group.add(g); part(g, new THREE.CylinderGeometry(0.006, 0.006, 1.2, 4), '#2a2230', 0, -0.6, 0, 1, 1, 1, 0); const sh = part(g, new THREE.ConeGeometry(0.32, 0.28, 14, 1, true), '#3a5a4a', 0, -1.3, 0, 1, 1, 1, 0.01); sh.material = MAT.col('#3a5a4a'); sh.material.side = THREE.DoubleSide; const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), MAT.glow('#fff0c0')); bulb.position.y = -1.42; g.add(bulb);
      halo(g, V3(0, -1.45, 0), '#ffd890', 1.2);
      const L = R.light(V3(1.0, 3.1, -2.6), '#ffcf80', 1.4, 7, 0.05); pool(R.group, 1.0, -2.2, '#ffc070', 3);
      R.upd.push((t) => { g.rotation.z = Math.sin(t * 0.8) * 0.03; g.rotation.x = Math.sin(t * 0.6 + 1) * 0.02; L.pos.x = 1.0 + g.rotation.z * -1.4; }); }
    { const g = new THREE.PlaneGeometry(3.5, 2.4); tr(g, 0.6, 0.012, 0.4, -Math.PI / 2); B.add(MAT.lam(T.carpet('#3a5a6a', '#d8b060', 5)), g); }
    door(R, B, -5.7, 1.0, 2.3, '#a8463a');
    R.spawn = { x: -5.7, z: -2.1, yaw: 0 };
  },
};


// ------------------------------------------------- the cosy layer, every room
const WARM = '#ffd98a', MULTI = ['#ff5a4a', '#ffd34a', '#5ab0ff', '#7aff9a', '#ff9ad8'];
function plant(R, x, z, s = 1, pot = '#a85a3a') {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); R.group.add(g);
  part(g, new THREE.CylinderGeometry(0.2, 0.15, 0.32, 10), pot, 0, 0.16, 0, 1, 1, 1, 0.01);
  const r = rng(x * 10 + z); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, l = part(g, new THREE.SphereGeometry(0.16, 8, 6), i % 2 ? '#3a6a3a' : '#4a7a40', Math.cos(a) * 0.15, 0.5 + r() * 0.35, Math.sin(a) * 0.15, 0.7, 1.3, 0.7, 0.008); l.rotation.z = Math.cos(a) * 0.5; l.rotation.x = Math.sin(a) * 0.5; }
  R.circ(x, z, 0.3 * s);
}
function wallShelf(R, B, x, y, z, w, seed, side = 0) {
  const r = rng(seed), wood = MAT.lam(T.wood('#5a3a2a', 50));
  const g = boxG(w, 0.06, 0.32); tr(g, x, y, z, 0, side, 0); B.add(wood, g, { map: 1 });
  for (let i = 0; i < Math.floor(w / 0.22); i++) {
    const t = -w / 2 + 0.15 + i * 0.22, px = x + Math.cos(side) * t, pz = z - Math.sin(side) * t, k = r();
    if (k < 0.35) part(R.group, new THREE.CylinderGeometry(0.06, 0.06, 0.16 + r() * 0.08, 8), pick(r, ['#c8a050', '#a85a3a', '#e8dcc0', '#4a7a9a']), px, y + 0.12, pz, 1, 1, 1, 0.006);
    else if (k < 0.55) part(R.group, new THREE.SphereGeometry(0.07, 8, 6), pick(r, ['#c83a3a', '#3a6aa8', '#e8c050']), px, y + 0.1, pz, 1, 1, 1, 0.006);
    else if (k < 0.75) { const b = boxG(0.06, 0.22, 0.18); tr(b, px, y + 0.14, pz, 0, side, 0); B.add(MAT.col(pick(r, ['#8a2f2a', '#2f4a6a', '#5a6a3a'])), b); }
  }
}
function cozy(R, B, o) {
  const bl = R.bulbs = new Bulbs();
  // fairy lights scalloped along the beams / ties
  for (const [y, z] of o.beams || []) for (let x = -6.3; x < 6.2; x += 2.1) bl.string(V3(x, y, z), V3(x + 2.1, y, z), 0.3, o.multi ? MULTI : WARM, 0.22, B);
  // pine garland with lights across the back wall
  if (o.garland) { const [y0, x0, x1] = o.garland; const pts = []; for (let x = x0; x <= x1 + 0.01; x += 0.25) pts.push(V3(x, y0 - Math.abs(Math.sin((x - x0) / (x1 - x0) * Math.PI * 3)) * 0.35, -3.42));
    B.add(MAT.lam(T.needles('#2f6a3e', 5)), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.08, 6), { map: 0.3 });
    pts.forEach((p, i) => { if (i % 2) bl.add(V3(p.x, p.y - 0.05, -3.3), i % 4 === 1 ? '#ff5a4a' : WARM, 0.2); }); }
  for (const [x, y, z, p] of o.lights || []) R.light(V3(x, y, z), '#ffcf90', p || 0.7, 7, 0.05);
  for (const [x, z, s] of o.plants || []) plant(R, x, z, s);
  for (const [x, y, z, w, sd] of o.shelves || []) wallShelf(R, B, x, y, z, w, x * 7 + y, sd);
  // paper stars glowing in the window
  for (const [x, y] of o.stars || []) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), MAT.glow('#ffe0a0')); st.scale.z = 0.3; st.position.set(x, y, -3.3); R.group.add(st); halo(R.group, V3(x, y, -3.2), '#ffd890', 0.9); R.upd.push((t) => { st.rotation.y = Math.sin(t * 0.6 + x) * 0.5; }); }
  bl.build(R.group);
  R.upd.push((t) => { bl.mat.uniforms.time.value = t; });
}
function trainLoop(R, B, cx, cz, rad) {
  const g = new THREE.TorusGeometry(rad, 0.03, 4, 48); tr(g, cx, 0.03, cz, Math.PI / 2); B.add(MAT.col('#5a4a4a'), g);
  const g2 = new THREE.TorusGeometry(rad + 0.12, 0.03, 4, 48); tr(g2, cx, 0.03, cz, Math.PI / 2); B.add(MAT.col('#5a4a4a'), g2);
  const cars = []; let ang = 0, boost = 0;
  for (let i = 0; i < 4; i++) { const c = new THREE.Group(); R.group.add(c); const col = ['#c83a3a', '#3a6aa8', '#e8c050', '#4a8a5a'][i]; part(c, new THREE.BoxGeometry(0.3, 0.18, 0.16), col, 0, 0.14, 0, 1, 1, 1, 0.008); if (!i) { part(c, new THREE.CylinderGeometry(0.04, 0.05, 0.14, 8), '#2a2230', 0.08, 0.3, 0, 1, 1, 1, 0.006); part(c, new THREE.BoxGeometry(0.12, 0.12, 0.17), '#2a2230', -0.08, 0.28, 0, 1, 1, 1, 0.006); } for (const s of [-1, 1]) part(c, new THREE.CylinderGeometry(0.05, 0.05, 0.18, 10), '#2a2230', s * 0.09, 0.05, 0, 1, 1, 1, 0).rotation.x = Math.PI / 2; cars.push(c); }
  R.act(cx - rad - 0.55, cz, 0.9, 'hand', () => { boost = 4; Sound.whistle(); setTimeout(() => Sound.whistle(), 1800); }, { py: 1.2, at: V3(cx, 0, cz) });
  R.upd.push((t, dt) => { boost = Math.max(0, boost - dt); ang += dt * (0.5 + Math.min(1, boost) * 1.8); if (boost > 0 && Math.random() < dt * 10) R.G.soft.emit({ x: cars[0].position.x, y: 0.42, z: cars[0].position.z, vy: 0.7, life: 1.4, size: 0.12, grow: 0.2, a: 0.5, col: [1, 1, 1] }); cars.forEach((c, i) => { const a = ang - i * 0.28; c.position.set(cx + Math.cos(a) * (rad + 0.06), 0, cz + Math.sin(a) * (rad + 0.06)); c.rotation.y = -a; }); if (Math.random() < dt * 1.5) R.G.soft.emit({ x: cars[0].position.x, y: 0.4, z: cars[0].position.z, vy: 0.4, life: 1.5, size: 0.08, grow: 0.15, a: 0.4, col: [1, 1, 1] }); });
}
const EXTRA = {
  cottage(R, B) {
    cozy(R, B, { beams: [[4.25, -2.6], [4.25, -0.5], [4.25, 1.6]], garland: [3.6, -2.2, 5.8], multi: false,
      lights: [[-3, 3.6, -1], [2.5, 3.6, -1], [0, 3.6, 1.6], [-4.5, 2, 1.5], [4, 2, 1]], plants: [[-6.0, 2.4, 1.1], [6.0, 1.2, 0.9]],
      shelves: [[-6.45, 2.2, 0.8, 1.8, Math.PI / 2], [6.45, 2.0, 1.2, 1.6, -Math.PI / 2], [2.2, 2.9, -3.3, 1.4, 0]], stars: [[-0.7, 2.3], [0.1, 2.15]] });
    trainLoop(R, B, 3.5, -2.3, 1.45);
    // rocking chair and tea table in the front corner
    const wood = MAT.lam(T.wood('#6a4632', 52)); table(B, 3.6, 1.2, 0.9, 0.9, 0.7, wood);
    const cl = new THREE.CircleGeometry(0.55, 16); tr(cl, 3.6, 0.745, 1.2, -Math.PI / 2); B.add(MAT.lam(T.carpet('#e8dcc0', '#c84a4a', 4)), cl);
    part(R.group, new THREE.SphereGeometry(0.11, 10, 8), '#e8e0d0', 3.5, 0.84, 1.15, 1, 0.8, 1, 0.008); part(R.group, new THREE.CylinderGeometry(0.05, 0.04, 0.07, 8), '#e8e0d0', 3.85, 0.79, 1.3, 1, 1, 1, 0.006);
    const cand = new Fire(R.group, V3(3.3, 0.96, 1.35), 0.07, 0.12, 1); part(R.group, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), '#efe6d0', 3.3, 0.85, 1.35, 1, 1, 1, 0.006); R.upd.push((t, dt, pl, cam) => cand.update(t, dt, cam)); R.light(V3(3.3, 1.3, 1.5), '#ffc070', 0.5, 4, 0.3);
    R.circ(3.6, 1.2, 0.6);
    armchair(R, B, 5.0, 1.6, -1.2, '#8a5a3a', false);
    const rg = new THREE.PlaneGeometry(3, 2); tr(rg, 3.8, 0.012, 1.4, -Math.PI / 2); B.add(MAT.lam(T.carpet('#3a5a6a', '#e8c070', 6)), rg);
  },
  bakery(R, B) {
    cozy(R, B, { beams: [[4.25, -2.6], [4.25, -0.5], [4.25, 1.6]], garland: [3.4, -0.8, 2.6], multi: false,
      lights: [[-3, 3.6, -1], [2.5, 3.6, -0.5], [0, 3.6, 1.6], [3.6, 2, 1.5]], plants: [[-2.6, 2.6, 0.9], [6.0, 2.4, 1]], shelves: [[-6.45, 2.0, 1.0, 2.2, Math.PI / 2], [6.45, 1.8, -1.5, 1.6, -Math.PI / 2]], stars: [[3.2, 2.2], [4.0, 2.4]] });
    // a little café corner: two tables, chairs, cups and cake
    const wood = MAT.lam(T.wood('#7a5a3e', 53));
    for (const [tx, tz] of [[-3.2, 1.4], [1.6, 1.8]]) {
      const top = new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16); tr(top, tx, 0.75, tz); B.add(wood, top); const leg = new THREE.CylinderGeometry(0.05, 0.08, 0.75, 8); tr(leg, tx, 0.37, tz); B.add(MAT.col('#2a2230'), leg);
      const cl = new THREE.CircleGeometry(0.42, 16); tr(cl, tx, 0.785, tz, -Math.PI / 2); B.add(MAT.lam(T.stripes('#e8dcc0', '#c84a4a')), cl);
      for (const s of [-1, 1]) { const ch = boxG(0.42, 0.05, 0.42); tr(ch, tx + s * 0.8, 0.45, tz); B.add(wood, ch); for (const lx of [-0.17, 0.17]) for (const lz of [-0.17, 0.17]) { const l = boxG(0.04, 0.45, 0.04); tr(l, tx + s * 0.8 + lx, 0.22, tz + lz); B.add(wood, l); } const bk = boxG(0.05, 0.5, 0.42); tr(bk, tx + s * 1.0, 0.72, tz); B.add(wood, bk); }
      part(R.group, new THREE.CylinderGeometry(0.05, 0.04, 0.08, 10), '#efe6d8', tx + 0.15, 0.82, tz, 1, 1, 1, 0.006);
      part(R.group, new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14), '#e8c8a0', tx - 0.1, 0.84, tz - 0.05, 1, 1, 1, 0.008); part(R.group, new THREE.CylinderGeometry(0.19, 0.18, 0.03, 14), '#f6f0f0', tx - 0.1, 0.91, tz - 0.05, 1, 1, 1, 0); part(R.group, new THREE.SphereGeometry(0.03, 6, 5), '#c83a3a', tx - 0.1, 0.94, tz - 0.05, 1, 1, 1, 0);
      steam(R, tx + 0.15, 0.88, tz, 0.3);
      R.circ(tx, tz, 1.1);
      // a slice of cake for the fox (three bites, then the baker brings a new one)
      const cake = R.group.children.filter((m) => Math.abs(m.position.x - (tx - 0.1)) < 0.01 && Math.abs(m.position.z - (tz - 0.05)) < 0.01);
      let bites = 3;
      R.act(tx, tz - 1.25, 0.9, 'cookie', (pl) => {
        bites--; pl.pose = 'eat'; pl.poseT = 0; pl.poseDur = 1.5; pl.faceTo(tx, tz); setTimeout(() => Sound.munch(), 250); R.G.love(pl.x, 1.3, pl.z, 3);
        for (const m of cake) m.scale.x = m.scale.z = 0.35 + bites * 0.22;
        if (!bites) { for (const m of cake) m.visible = false; setTimeout(() => { bites = 3; for (const m of cake) { m.visible = true; m.scale.x = m.scale.z = 1; } Sound.shopBell(); }, 30000); }
      }, { py: 1.4, when: () => bites > 0, at: V3(tx, 0, tz) });
    }
    // bread baskets on the floor by the counter
    for (let i = 0; i < 3; i++) { const bx = 0.6 + i * 0.7, bk = new THREE.CylinderGeometry(0.28, 0.22, 0.3, 12, 1, true); tr(bk, bx, 0.15, 0.0); B.add(MAT.lam(T.planks('#a8865a', 3)), bk, { map: 0.4 }); for (let k = 0; k < 3; k++) { const ln = new THREE.CapsuleGeometry(0.05, 0.4, 3, 6); tr(ln, bx - 0.08 + k * 0.08, 0.4, 0, 0.3 * (k - 1), 0, 0.2); B.add(MAT.col('#c8883a'), ln); } }
    R.box(0.3, 2.3, -0.3, 0.3);
  },
  attic(R, B) {
    cozy(R, B, { beams: [[4.0, 0.6]], garland: [2.0, -3.2, 3.0], multi: true,
      lights: [[-3, 2.5, -1.5], [0, 3.5, 0.5], [3, 2.5, 0.5], [-4, 1.6, 1.0]], plants: [[-2.2, -3.0, 0.9], [5.6, 0.0, 1.1]], shelves: [[-6.45, 1.8, 0.5, 2.0, Math.PI / 2]], stars: [[-0.9, 1.45]] });
    // hanging bundles of dried herbs and a paper lantern
    for (let i = 0; i < 5; i++) { const x = -2.5 + i * 0.5; part(R.group, new THREE.ConeGeometry(0.1, 0.35, 6), ['#8a8a4a', '#6a7a4a', '#a88a5a'][i % 3], x, 3.75, 0.6, 1, -1, 1, 0.008); }
    const ln = part(R.group, new THREE.SphereGeometry(0.3, 12, 10), '#ffd890', 2.0, 3.6, 0.6, 1, 1.2, 1, 0.01); ln.material = MAT.glow('#ffc870'); halo(R.group, V3(2.0, 3.6, 0.8), '#ffc870', 1.6); R.light(V3(2.0, 3.3, 1.0), '#ffc070', 1.0, 6);
    // globe and telescope by the little window
    const gl = new THREE.Group(); gl.position.set(-2.3, 0, 0.6); R.group.add(gl); part(gl, new THREE.CylinderGeometry(0.15, 0.2, 0.7, 8), '#5a3a2a', 0, 0.35, 0, 1, 1, 1, 0.008); const ball = part(gl, new THREE.SphereGeometry(0.28, 14, 10), '#4a7aa0', 0, 0.98, 0, 1, 1, 1, 0.01); part(ball, new THREE.SphereGeometry(0.12, 8, 6), '#8aa060', 0.2, 0.08, 0.13, 1, 0.8, 0.5, 0); let spin = 0.2; R.upd.push((t, dt) => { spin = approach(spin, 0.2, 0.8, dt); ball.rotation.y += spin * dt; }); R.circ(-2.3, 0.6, 0.35); R.act(-2.3, 1.4, 0.9, 'hand', () => { spin = 9; Sound.whirr(1.6); }, { py: 1.7, at: V3(-2.3, 0, 0.6) });
    const ts = part(R.group, new THREE.CylinderGeometry(0.06, 0.09, 1.0, 10), '#c8a050', -0.4, 1.2, -2.2, 1, 1, 1, 0.01); ts.rotation.z = 0.9; ts.rotation.y = 0.6;
    R.act(-0.3, -1.4, 0.9, 'sparkle', (pl) => { pl.pose = 'gaze'; pl.poseT = 0; pl.poseDur = 2.6; setTimeout(() => { Sound.sparkle(); for (let i = 0; i < 30; i++) setTimeout(() => R.G.glow.emit({ x: 0.6 - i * 0.05, y: 2.6 - i * 0.02, z: -2.9, vy: -0.1, life: 1.2, size: 0.08, col: [1, 0.95, 0.75] }), i * 25); }, 700); }, { py: 1.9, at: V3(-0.4, 0, -2.2) });
    for (const a of [0, 2.1, 4.2]) { const l = new THREE.CylinderGeometry(0.02, 0.02, 1.1, 5); tr(l, -0.3 + Math.cos(a) * 0.2, 0.55, -2.2 + Math.sin(a) * 0.2, Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); B.add(MAT.col('#4a3428'), l); } R.circ(-0.3, -2.2, 0.35);
    const rg = new THREE.PlaneGeometry(4, 2.6); tr(rg, 1.4, 0.012, -0.5, -Math.PI / 2); B.add(MAT.lam(T.carpet('#6a3a5a', '#e8c070', 7)), rg);
  },
  workshop(R, B) {
    cozy(R, B, { beams: [[4.25, -2.6], [4.25, -0.5], [4.25, 1.6]], garland: [3.3, -3.0, 3.6], multi: true,
      lights: [[-3, 3.6, -1], [2.5, 3.6, -0.5], [0, 3.6, 1.6], [-4, 2, 1.5]], plants: [[6.0, 2.4, 1.0]], shelves: [[-6.45, 2.2, 0.5, 2.4, Math.PI / 2], [6.45, 2.2, 0.5, 2.0, -Math.PI / 2], [-4.5, 3.3, -3.3, 1.6, 0]], stars: [[0.8, 2.35], [1.6, 2.2]] });
    trainLoop(R, B, 1.8, 1.4, 1.2);
    // crates of toys waiting to be wrapped, ribbon and paper on the floor
    for (const [x, z, c] of [[-4.6, 1.6, '#c83a3a'], [-5.2, 0.8, '#3a6aa8'], [4.8, 1.8, '#e8c050']]) { const cr = boxG(0.7, 0.5, 0.6, 2); tr(cr, x, 0.25, z, 0, x, 0); B.add(MAT.lam(T.planks('#8a6a4a', 54, false)), cr, { map: 1 }); const toys = []; let hopT = -1; R.upd.push((t, dt) => { if (hopT < 0) return; hopT += dt; toys.forEach((b, k) => { const tt = hopT - k * 0.15; b.position.y = 0.55 + (tt > 0 && tt < 0.9 ? Math.sin(tt / 0.9 * Math.PI) * 0.9 : 0); b.rotation.x += dt * 8; }); if (hopT > 1.4) hopT = -1; }); R.act(x + (x > 0 ? -0.9 : 0.9), z, 0.9, 'hand', () => { if (hopT >= 0) return; hopT = 0; Sound.boing(); setTimeout(() => Sound.boing(), 150); setTimeout(() => Sound.giggle(), 500); }, { py: 1.3, at: V3(x, 0, z) }); for (let k = 0; k < 3; k++) toys.push(part(R.group, new THREE.SphereGeometry(0.1, 8, 6), c, x - 0.15 + k * 0.15, 0.55, z, 1, 1, 1, 0.006)); R.circ(x, z, 0.45); }
    const pp = new THREE.PlaneGeometry(1.2, 0.8); tr(pp, -3.4, 0.015, 2.2, -Math.PI / 2, 0, 0.4); B.add(MAT.lam(T.stripes('#c83a3a', '#e8dcc0')), pp);
    const rib = new THREE.TorusGeometry(0.25, 0.02, 4, 16, 4); tr(rib, -3.0, 0.03, 2.0, Math.PI / 2); B.add(MAT.col('#e8c050'), rib);
  },
};

export function buildRoom(kind, scene, G) {
  const R = makeR(scene); R.G = G; R.kind = kind;
  const B = new Batch();
  BUILD[kind](R, B);
  if (EXTRA[kind]) EXTRA[kind](R, B);
  B.build(R.group);
  return R;
}

// ------------------------------------------------- the north street's rooms
// a shopkeeper who looks up, waves and is glad to see you
function keeper(R, x, z, o, yaw = 0, actAt = null, icon = 'wave', onWave = null) {
  const v = villager(R.group, o); v.g.position.set(x, 0, z); v.g.rotation.y = yaw; R.circ(x, z, 0.35 * (o.scale || 1));
  let wave = 0, hop = 0; v.busy = null;
  R.upd.push((t, dt, pl) => {
    const tq = Math.floor(t * 12) / 12; wave = Math.max(0, wave - dt); hop = Math.max(0, hop - dt);
    const d = Math.hypot(pl.x - x, pl.z - z), ty = d < 4 ? Math.atan2(pl.x - x, pl.z - z) : yaw;
    let dd = ty - v.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); v.g.rotation.y += dd * Math.min(1, dt * 3);
    v.body.position.y = hop > 0 ? Math.abs(Math.sin(hop * 7)) * 0.2 : Math.sin(tq * 2 + x) * 0.012;
    if (v.busy && v.busy(tq, dt)) return;
    if (wave > 0) { v.arms[1].rotation.x = -2.6; v.arms[1].rotation.z = -0.3 + Math.sin(tq * 14) * 0.4; } else { v.arms[1].rotation.x = Math.sin(tq * 1.3) * 0.05; v.arms[1].rotation.z = 0; }
    v.head.rotation.z = Math.sin(tq * 0.9 + x) * 0.06;
  });
  const p = actAt || V3(x, 0, z + 1.1);
  R.act(p.x, p.z, 1.1, icon, () => { wave = 2.2; hop = 0.9; Sound.giggle(); R.G.love(x, 1.7 * (o.scale || 1), z, 4); if (onWave) onWave(); }, { py: 2.1 * (o.scale || 1), at: V3(x, 0, z) });
  v.wave = () => { wave = 2.2; };
  return v;
}
// things that hop when nudged (parcels, drums, kittens' toys)
function hopper(R, objs, x, z, r, icon, sound, py = 1.3) {
  let ht = -1; const base = objs.map((o) => o.position.y);
  R.upd.push((t, dt) => { if (ht < 0) return; ht += dt; objs.forEach((o, k) => { const tt = ht - k * 0.12; o.position.y = base[k] + (tt > 0 && tt < 0.7 ? Math.sin(tt / 0.7 * Math.PI) * 0.45 : 0); o.rotation.z = tt > 0 && tt < 0.7 ? Math.sin(tt * 18) * 0.15 : 0; }); if (ht > 1.4) ht = -1; });
  R.act(x, z, r, icon, () => { if (ht >= 0) return; ht = 0; sound(); }, { py, at: V3(objs[0].position.x, 0, objs[0].position.z) });
}
function ironStove(R, B, x, z) {
  const iron = MAT.col('#2a2630');
  cyl(B, iron, 0.4, 0.4, 0.9, x, 0.55, z, 14); cyl(B, iron, 0.45, 0.45, 0.06, x, 1.02, z, 14); cyl(B, iron, 0.08, 0.08, 3.6, x, 2.8, z - 0.2, 8);
  for (const a of [0.6, 2.4, 4.0]) cyl(B, iron, 0.04, 0.04, 0.15, x + Math.cos(a) * 0.3, 0.07, z + Math.sin(a) * 0.3, 5);
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), MAT.glow('#ff8a3a')); win.position.set(x, 0.5, z + 0.41); R.group.add(win);
  R.light(V3(x, 0.8, z + 0.9), '#ff8a3a', 1.0, 6, 0.6); halo(R.group, V3(x, 0.5, z + 0.5), '#ff9040', 1.1); pool(R.group, x, z + 0.8, '#ff8030', 2.4);
  R.fires.push({ x, z, level: 0.5, range: 3.5 }); R.circ(x, z, 0.6);
}

Object.assign(BUILD, {
  // ---------------- the post office: letters to the north pole, parcels, a bell on the counter
  post(R, B) {
    shell(R, B, { wall: MAT.lam(T.wallpaper('#36566a', '#e8d8a0', 21)), floor: MAT.lam(T.planks('#6a4a34', 22, false)), holes: [{ x: 2.4, w: 1.6, y0: 1.0, y1: 2.7 }], trim: '#2a2024' });
    nightWindow(R, B, 2.4, 1.0, 1.6, 1.7, { curtains: '#8a3a3a' });
    door(R, B, 5.0, 1.1, 2.3, '#3a5a4a');
    const wood = MAT.lam(T.wood('#6a4632', 23)), top = MAT.lam(T.wood('#9a6a42', 24));
    // the counter with the clerk behind it
    box(B, wood, 4.2, 1.05, 0.7, -2.6, 0.52, -1.75); box(B, top, 4.4, 0.08, 0.85, -2.6, 1.09, -1.75);
    R.box(-4.8, -0.4, -2.2, -1.3);
    // pigeonholes full of letters
    box(B, wood, 3.4, 2.0, 0.36, -2.6, 2.3, -3.3, 0, 1, 0.01);
    const lr = rng(31);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { const cx = -4.05 + i * 0.48, cy = 1.55 + j * 0.48; box(B, MAT.col('#2a1c18'), 0.4, 0.4, 0.05, cx, cy, -3.1, 0, 0, 0); if (lr() < 0.75) { const n = 1 + (lr() * 3 | 0); for (let k = 0; k < n; k++) box(B, MAT.col(pick(lr, ['#f2ead8', '#e8d8b8', '#d8e0f0', '#f0d8d0'])), 0.3, 0.05 + k * 0.03, 0.22, cx, cy - 0.16 + k * 0.05, -3.0, 0, 0, 0); } }
    const clerk = keeper(R, -2.6, -2.55, { fur: '#b8b0a8', coat: '#2f4a6a', hat: 'top', ears: 'round' }, 0, V3(-3.4, 0, -0.85));
    // counter bell: ring it and a letter gets stamped
    const bell = new THREE.Group(); bell.position.set(-1.3, 1.13, -1.6); R.group.add(bell);
    part(bell, new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#d8b050', 0, 0, 0, 1, 0.8, 1, 0.008); part(bell, new THREE.SphereGeometry(0.025, 6, 4), '#d8b050', 0, 0.09, 0, 1, 1, 1, 0);
    const stamp = part(R.group, new THREE.CylinderGeometry(0.06, 0.08, 0.16, 8), '#5a3a28', -2.2, 1.21, -1.7, 1, 1, 1, 0.008);
    const letter = part(R.group, new THREE.BoxGeometry(0.3, 0.02, 0.2), '#f2ead8', -2.6, 1.14, -1.6, 1, 1, 1, 0.006);
    let ring = -1;
    R.act(-1.3, -0.85, 1.0, 'note', () => { if (ring >= 0) return; ring = 0; Sound.chime(1568, 0.1); setTimeout(() => Sound.chime(1568, 0.07), 160); }, { py: 1.9, at: V3(-1.3, 0, -1.6) });
    R.upd.push((t, dt) => {
      if (ring < 0) return; ring += dt;
      bell.scale.y = 1 + (ring < 0.3 ? Math.sin(ring * 60) * 0.1 : 0);
      stamp.position.y = 1.21 + (ring > 0.6 && ring < 1.4 ? Math.abs(Math.sin((ring - 0.6) * 8)) * 0.25 : 0);
      if (ring > 0.8 && ring - dt <= 0.8) { Sound.thump(); clerk.wave(); }
      if (ring > 1.5) { letter.position.set(lerp(-2.6, 0.4, ring - 1.5), 1.14 + Math.sin((ring - 1.5) * Math.PI) * 0.8, lerp(-1.6, -2.6, ring - 1.5)); letter.rotation.y += dt * 6; }
      if (ring > 2.5) { ring = -1; letter.position.set(-2.6, 1.14, -1.6); letter.rotation.y = 0; R.G.love(0.4, 1.4, -2.6, 3); Sound.poof(0.2); }
    });
    // mail sacks
    for (const [mx, mz, s] of [[0.4, -2.7, 1], [1.0, -2.9, 0.8], [0.2, -2.2, 0.7]]) part(R.group, new THREE.SphereGeometry(0.4 * s, 10, 8), '#b8a07a', mx, 0.38 * s, mz, 1, 1.1, 0.9, 0.012);
    R.circ(0.5, -2.6, 0.7);
    // the red wish-box for letters to the north pole
    const wb = new THREE.Group(); wb.position.set(-0.2, 0, 1.6); R.group.add(wb);
    part(wb, new THREE.BoxGeometry(0.6, 1.0, 0.45), '#b8302a', 0, 0.75, 0, 1, 1, 1, 0.015); part(wb, new THREE.CylinderGeometry(0.3, 0.3, 0.45, 12, 1, false, 0, Math.PI), '#b8302a', 0, 1.25, 0, 1, 1, 1, 0.015).rotation.z = Math.PI / 2;
    part(wb, new THREE.BoxGeometry(0.34, 0.04, 0.05), '#1a1014', 0, 1.05, 0.24, 1, 1, 1, 0); part(wb, new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), '#3a2a2a', 0, 0.12, 0, 1, 1, 1, 0.006);
    const wbStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), MAT.glow('#ffe48a')); wbStar.scale.z = 0.3; wbStar.position.set(0, 0.75, 0.24); wb.add(wbStar);
    R.circ(-0.2, 1.6, 0.4);
    const wish = part(R.group, new THREE.BoxGeometry(0.24, 0.015, 0.16), '#fff6e0', 0, 0, 0, 1, 1, 1, 0.005); wish.visible = false;
    let wt = -1;
    R.act(-0.2, 2.4, 0.9, 'letter', (pl) => { if (wt >= 0) return; wt = 0; pl.pose = 'toss'; pl.poseT = 0; pl.poseDur = 0.8; pl.faceTo(-0.2, 1.6); }, { py: 1.9, at: V3(-0.2, 0, 1.6) });
    R.upd.push((t, dt, pl) => {
      wbStar.rotation.y = t; if (wt < 0) return; wt += dt;
      wish.visible = wt < 0.7; wish.position.set(lerp(pl.x, -0.2, Math.min(1, wt / 0.7)), 1.1 + Math.sin(Math.min(1, wt / 0.7) * Math.PI) * 0.5, lerp(pl.z, 1.8, Math.min(1, wt / 0.7)));
      if (wt > 0.7 && wt - dt <= 0.7) { Sound.wish(); R.G.love(-0.2, 1.6, 1.6, 6); for (let i = 0; i < 30; i++) R.G.glow.emit({ x: -0.2, y: 1.1, z: 1.8, vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 1.5, drag: 1.5, life: 1.4, size: 0.07, col: [1, 0.85, 0.5] }); }
      if (wt > 1.5) wt = -1;
    });
    // parcels tied with string, waiting to go out
    const parcels = [];
    [[3.6, 1.6, 0.6, '#a87a50'], [4.25, 1.7, 0.5, '#8a6a4a'], [3.9, 1.65, 0.42, '#c8a070']].forEach(([px, pz, s, c], i) => { const pr = part(R.group, new THREE.BoxGeometry(s, s * 0.7, s * 0.8), c, px, s * 0.35 + (i === 2 ? 0.42 : 0), pz, 1, 1, 1, 0.012); part(pr, new THREE.BoxGeometry(s + 0.01, s * 0.7 + 0.01, 0.03), '#c83a3a', 0, 0, 0, 1, 1, 1, 0); parcels.push(pr); });
    R.circ(3.9, 1.65, 0.7);
    hopper(R, parcels, 3.9, 0.6, 0.9, 'hand', () => { Sound.boing(); setTimeout(() => Sound.thump(), 500); });
    ironStove(R, B, -5.2, 0.9);
    treeLights(R, -4.9, 2.3, 2.4, 811);
    table(B, 1.6, 0.4, 1.0, 0.6, 0.75, wood); for (let i = 0; i < 4; i++) part(R.group, new THREE.BoxGeometry(0.26, 0.015, 0.18), '#f2ead8', 1.4 + i * 0.12, 0.8 + i * 0.016, 0.4, 1, 1, 1, 0.004).rotation.y = i * 0.3; R.circ(1.6, 0.4, 0.6);
    cozy(R, B, { beams: [[4.3, -2.6], [4.3, -0.5], [4.3, 1.6]], garland: [3.7, -4.4, -0.8], lights: [[-3, 3.6, -1], [2.5, 3.6, -0.5], [0, 3.6, 1.6], [-4, 2, 1.5]], plants: [[5.9, 1.0, 1]], stars: [[2.0, 2.2], [2.8, 2.35]] });
    R.spawn = { x: 5.0, z: -2.1, yaw: 0 };
  },
  // ---------------- the candle maker's: dipping vat, a big candelabra, a Herrnhut star
  candles(R, B) {
    shell(R, B, { wall: MAT.lam(T.plaster('#c8a070', 25)), floor: MAT.lam(T.flagstone('#7a6a68', 26)), holes: [{ x: -1.2, w: 1.4, y0: 1.1, y1: 2.6 }], trim: '#3a2420' });
    nightWindow(R, B, -1.2, 1.1, 1.4, 1.5, { curtains: '#6a4a2a' });
    door(R, B, -5.0, 1.1, 2.3, '#6a3a28');
    const wood = MAT.lam(T.wood('#5a3a2a', 27)), wax = ['#f2e6c8', '#e8c050', '#c8402f', '#e8d8b0', '#c87a3a'];
    // shelves of candles on the back wall, flickering
    const flames = [];
    for (const [sx, w] of [[2.6, 3.6]]) for (let row = 0; row < 3; row++) {
      const y = 0.9 + row * 0.75; box(B, wood, w, 0.06, 0.4, sx, y, -3.3, 0, 1, 0.01);
      for (let i = 0; i < 12; i++) { const x = sx - w / 2 + 0.15 + i * 0.3, h = 0.18 + ((i * 7 + row * 3) % 5) * 0.06; part(R.group, new THREE.CylinderGeometry(0.05, 0.055, h, 8), wax[(i + row) % 5], x, y + h / 2 + 0.03, -3.3, 1, 1, 1, 0.006); if ((i + row) % 3 === 0) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), MAT.glow('#ffd070')); f.scale.y = 1.8; f.position.set(x, y + h + 0.08, -3.3); R.group.add(f); flames.push(f); } }
    }
    for (let i = 0; i < 4; i++) R.light(V3(1.0 + i * 1.1, 1.6, -2.6), '#ffb860', 0.5, 4, 0.4);
    halo(R.group, V3(2.6, 1.6, -3.1), '#ffc070', 4);
    R.box(0.7, 4.5, -3.6, -3.0);
    R.upd.push((t) => { flames.forEach((f, i) => { f.scale.y = 1.6 + Math.sin(t * 13 + i * 2.1) * 0.3; f.position.x += Math.sin(t * 7 + i) * 0.0004; }); });
    // the dipping vat with a rack of wicks above it
    const vx = -2.4, vz = -1.6;
    cyl(B, MAT.col('#3a3438'), 0.7, 0.6, 0.9, vx, 0.45, vz, 16); const wx = new THREE.Mesh(new THREE.CircleGeometry(0.62, 16), MAT.col('#f0e0b0')); wx.rotation.x = -Math.PI / 2; wx.position.set(vx, 0.86, vz); R.group.add(wx);
    for (const s of [-1, 1]) cyl(B, wood, 0.05, 0.05, 2.4, vx + s * 0.9, 1.2, vz, 6);
    cyl(B, wood, 0.05, 0.05, 1.9, vx, 2.35, vz, 6, 0, Math.PI / 2);
    const rack = new THREE.Group(); rack.position.set(vx, 2.3, vz); R.group.add(rack); const dips = [];
    for (let i = 0; i < 6; i++) { part(rack, new THREE.CylinderGeometry(0.004, 0.004, 0.4, 3), '#e8e0d0', -0.5 + i * 0.2, -0.2, 0, 1, 1, 1, 0); const c = part(rack, new THREE.CylinderGeometry(0.035, 0.04, 1, 8), wax[i % 5], -0.5 + i * 0.2, -0.4, 0, 1, 0.2, 1, 0.005); c.geometry.translate(0, -0.5, 0); dips.push(c); }
    R.circ(vx, vz, 0.95); steam(R, vx, 0.95, vz, 0.6);
    let dip = -1, len = 0.2;
    R.act(vx, vz + 1.3, 1.1, 'drop', () => { if (dip >= 0) return; dip = 0; Sound.creak(0.3); }, { py: 2.0, at: V3(vx, 0, vz) });
    R.upd.push((t, dt) => {
      if (dip < 0) return; dip += dt; const k = dip < 1 ? dip : dip < 1.6 ? 1 : Math.max(0, 1 - (dip - 1.6));
      rack.position.y = 2.3 - k * 0.9;
      if (dip > 1 && dip - dt <= 1) { Sound.pour(); for (let i = 0; i < 16; i++) R.G.soft.emit({ x: vx + (Math.random() - 0.5), y: 0.9, z: vz, vy: 0.5, life: 1.5, size: 0.08, grow: 0.2, a: 0.4, col: [1, 0.95, 0.85] }); }
      if (dip > 2.6) { dip = -1; len = Math.min(0.7, len + 0.15); for (const c of dips) c.scale.y = len; Sound.pickup(); if (len >= 0.7) { len = 0.2; R.G.love(vx, 1.8, vz, 5); } }
    });
    // the big candelabra: light it arm by arm
    const cx = 1.6, cz = 0.2;
    cyl(B, MAT.col('#c8a050'), 0.05, 0.25, 1.1, cx, 0.55, cz, 10);
    const arms = [];
    for (let i = 0; i < 7; i++) { const ax = cx - 0.9 + i * 0.3, ay = 1.35 - Math.abs(i - 3) * 0.08; cyl(B, MAT.col('#c8a050'), 0.02, 0.02, 0.3, ax, ay - 0.15, cz, 5); part(R.group, new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), '#f2e6c8', ax, ay + 0.15, cz, 1, 1, 1, 0.006); const fl = new Fire(R.group, V3(ax, ay + 0.31, cz), 0.06, 0.1, 1); fl.group && (fl.group.visible = false); arms.push({ fl, on: false, y: ay + 0.33, x: ax }); }
    cyl(B, MAT.col('#c8a050'), 0.02, 0.02, 1.85, cx, 1.2, cz, 5, 0, Math.PI / 2);
    R.circ(cx, cz, 0.5);
    const cL = R.light(V3(cx, 1.6, cz + 0.6), '#ffc070', 0, 6, 0.3);
    let lit = 0;
    R.upd.push((t, dt, pl, cam) => { for (const a of arms) if (a.on) a.fl.update(t, dt, cam); });
    for (const a of arms) setVis(a.fl, false);
    R.act(cx, cz + 1.0, 1.0, 'flame', () => {
      if (lit >= 7) { arms.forEach((a) => { a.on = false; setVis(a.fl, false); }); lit = 0; cL.power = 0; Sound.snuff(false); return; }
      arms.forEach((a, i) => setTimeout(() => { a.on = true; setVis(a.fl, true); lit++; cL.power = lit * 0.22; Sound.chime([523, 587, 659, 698, 784, 880, 988][i], 0.05); R.G.glow.emit({ x: a.x, y: a.y, z: cz, vy: 0.5, life: 0.8, size: 0.08, col: [1, 0.8, 0.4] }); }, i * 220));
    }, { py: 2.1, at: V3(cx, 0, cz) });
    // a Herrnhut star hanging from the ceiling: change its colour
    const star = new THREE.Group(); star.position.set(-0.2, 3.3, 0.6); R.group.add(star);
    const smats = ['#ffe0a0', '#ff8a7a', '#ffd040', '#f0f0ff'].map((c) => MAT.glow(c)); let sm = 0;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16), smats[0]); star.add(core);
    const ico = new THREE.IcosahedronGeometry(1).attributes.position, dirs = [];
    for (let i = 0; i < ico.count; i++) { const d = V3(ico.getX(i), ico.getY(i), ico.getZ(i)).normalize(); if (!dirs.some((e) => e.distanceTo(d) < 0.1)) dirs.push(d); }
    const spikes = dirs.map((d) => { const s = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 5), smats[0]); s.position.copy(d).multiplyScalar(0.3); s.quaternion.setFromUnitVectors(V3(0, 1, 0), d); star.add(s); return s; });
    part(R.group, new THREE.CylinderGeometry(0.005, 0.005, 1.0, 3), '#2a2230', -0.2, 4.0, 0.6, 1, 1, 1, 0);
    halo(R.group, V3(-0.2, 3.3, 0.8), '#ffe0a0', 2.2); const sL = R.light(V3(-0.2, 3.0, 0.9), '#ffe0a0', 0.9, 7);
    R.upd.push((t) => { star.rotation.y = t * 0.3; });
    R.act(-0.2, 1.3, 1.0, 'sparkle', () => { sm = (sm + 1) % 4; core.material = smats[sm]; for (const s of spikes) s.material = smats[sm]; sL.col.set(['#ffe0a0', '#ff8a7a', '#ffd040', '#f0f0ff'][sm]); Sound.sparkle(); }, { py: 3.9, at: V3(-0.2, 0, 0.6) });
    keeper(R, -4.2, 0.6, { fur: '#8a6a5a', coat: '#7a3a2a', hat: '#e8dcc0', ears: 'round', scale: 1.05 }, 0.6);
    for (let i = 0; i < 5; i++) part(R.group, new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), wax[i], -5.6 + i * 0.12, 1.6, -2.2, 1, 1, 1, 0.006).rotation.z = 0.05 * i; // hanging bundles
    cozy(R, B, { beams: [[4.3, -2.6], [4.3, -0.5], [4.3, 1.6]], garland: [3.6, 0.8, 4.6], lights: [[-3, 3.6, -1, 0.6], [2.5, 3.6, -0.5, 0.6], [0, 3.6, 1.6, 0.6]], plants: [[5.8, 1.6, 0.9]], shelves: [[6.45, 1.8, 0.2, 2.0, -Math.PI / 2]] });
    R.spawn = { x: -5.0, z: -2.1, yaw: 0 };
  },
  // ---------------- the music shop: a piano to play, a gramophone that changes the record, a drum
  music(R, B) {
    shell(R, B, { wall: MAT.lam(T.wallpaper('#5a2a3a', '#d8b060', 28)), floor: MAT.lam(T.planks('#8a5a38', 29, false)), holes: [{ x: 0.6, w: 1.6, y0: 1.0, y1: 2.7 }], trim: '#2a1820' });
    nightWindow(R, B, 0.6, 1.0, 1.6, 1.7, { curtains: '#3a5a4a' });
    door(R, B, 5.0, 1.1, 2.3, '#5a2a2a');
    // upright piano
    const px = -3.4, pz = -3.0, pw = MAT.lam(T.wood('#3a2420', 30));
    box(B, pw, 2.0, 1.5, 0.6, px, 0.75, pz, 0, 1, 0.01); box(B, pw, 2.1, 0.06, 0.66, px, 1.52, pz, 0, 1, 0.005); box(B, pw, 2.0, 0.1, 0.3, px, 0.82, pz + 0.42, 0, 1, 0.005);
    const keys = [];
    for (let i = 0; i < 22; i++) { const k = part(R.group, new THREE.BoxGeometry(0.08, 0.04, 0.24), '#f2eee4', px - 0.9 + i * 0.086, 0.89, pz + 0.43, 1, 1, 1, 0); keys.push(k); if (i % 7 !== 2 && i % 7 !== 6) part(R.group, new THREE.BoxGeometry(0.045, 0.04, 0.14), '#1a1418', px - 0.86 + i * 0.086, 0.92, pz + 0.38, 1, 1, 1, 0); }
    const sheet = new THREE.PlaneGeometry(0.5, 0.36); tr(sheet, px, 1.25, pz + 0.31, -0.2); B.add(MAT.col('#f2ead8'), sheet);
    for (const cx of [px - 0.8, px + 0.8]) { part(R.group, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), '#efe6d0', cx, 1.65, pz, 1, 1, 1, 0.005); const fl = new Fire(R.group, V3(cx, 1.77, pz), 0.07, 0.12, 1); R.upd.push((t, dt, pl, cam) => fl.update(t, dt, cam)); }
    R.light(V3(px, 1.9, pz + 0.7), '#ffc070', 0.6, 4, 0.3);
    R.box(px - 1.05, px + 1.05, -3.6, pz + 0.6);
    let play = -1, ni = 0;
    R.act(px, pz + 1.3, 1.0, 'note', (pl) => { if (play >= 0) return; play = 0; ni = 0; pl.pose = 'push'; pl.poseT = 0; pl.poseDur = 3.2; Sound.duck(4); }, { py: 2.1, at: V3(px, 0, pz) });
    R.upd.push((t, dt) => {
      if (play < 0) return; const S = SONGS[R.song || 'music'], prev = play; play += dt;
      while (ni < S.ev.length && S.ev[ni].at * 0.32 < play) { const e = S.ev[ni++]; if (e.n && e.at * 0.32 >= prev - 1e-6) { Sound.pianoNote(e.n); const k = keys[(e.n - 55) % 22 < 0 ? 0 : (e.n - 55) % 22]; k.position.y = 0.87; setTimeout(() => { k.position.y = 0.89; }, 150); R.G.notes.emit({ x: px + (Math.random() - 0.5), y: 1.6, z: pz + 0.4, vx: (Math.random() - 0.5) * 0.4, vy: 0.6, life: 2, size: 0.17, col: [1, 0.85, 0.6], jitter: 0.6 }); } }
      if (play > 3.2) play = -1;
    });
    // the gramophone: every turn of the handle puts on a different record
    const gx = 2.6, gz = -2.8, gr = new THREE.Group(); gr.position.set(gx, 0, gz); R.group.add(gr);
    table(B, gx, gz, 0.8, 0.6, 0.8, MAT.lam(T.wood('#6a4632', 31))); R.box(gx - 0.45, gx + 0.45, gz - 0.35, gz + 0.35);
    part(gr, new THREE.BoxGeometry(0.5, 0.2, 0.45), '#6a3a28', 0, 0.94, 0, 1, 1, 1, 0.01);
    const disc = part(gr, new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20), '#1a1418', 0, 1.05, 0, 1, 1, 1, 0); part(disc, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), '#c83a3a', 0, 0.005, 0, 1, 1, 1, 0);
    const horn = part(gr, new THREE.ConeGeometry(0.32, 0.6, 16, 1, true), '#d8a840', 0.1, 1.45, -0.05, 1, 1, 1, 0.012); horn.rotation.z = 2.3; horn.material.side = THREE.DoubleSide;
    part(gr, new THREE.CylinderGeometry(0.02, 0.03, 0.4, 6), '#d8a840', 0.12, 1.15, -0.05, 1, 1, 1, 0.006).rotation.z = 0.6;
    const recs = ['music', 'out', 'cottage', 'bakery', 'attic', 'workshop', 'post', 'candles', 'parlor']; let ri = 0;
    R.upd.push((t, dt) => { disc.rotation.y += dt * 3; horn.scale.setScalar(1 + Math.sin(t * 8) * 0.01); });
    R.act(gx, gz + 1.2, 1.0, 'note', () => { ri = (ri + 1) % recs.length; R.song = recs[ri]; Sound.click(); setTimeout(() => Sound.click(), 120); R.G.tune(gx, 1.6, gz, 4); }, { py: 2.0, at: V3(gx, 0, gz) });
    // a big drum and a cymbal
    const drum = new THREE.Group(); drum.position.set(4.6, 0, 0.8); R.group.add(drum);
    part(drum, new THREE.CylinderGeometry(0.45, 0.45, 0.5, 18), '#b8302a', 0, 0.55, 0, 1, 1, 1, 0.015); part(drum, new THREE.CylinderGeometry(0.46, 0.46, 0.04, 18), '#f2ead8', 0, 0.81, 0, 1, 1, 1, 0); part(drum, new THREE.CylinderGeometry(0.46, 0.46, 0.04, 18), '#f2ead8', 0, 0.29, 0, 1, 1, 1, 0);
    for (const a of [0, 2.1, 4.2]) part(drum, new THREE.CylinderGeometry(0.02, 0.02, 0.32, 5), '#2a2230', Math.cos(a) * 0.3, 0.15, Math.sin(a) * 0.3, 1, 1, 1, 0);
    R.circ(4.6, 0.8, 0.55);
    hopper(R, [drum], 4.6, 1.8, 1.0, 'hand', () => { for (let i = 0; i < 3; i++) setTimeout(() => { Sound.thump(); R.G.tune(4.6, 1.2, 0.8, 1); }, i * 200); });
    // violins and a guitar on the wall, sheet music on a stand
    for (let i = 0; i < 3; i++) { const vx2 = -0.8 + i * 0.6; const v = part(R.group, new THREE.SphereGeometry(0.16, 10, 8), '#a85a2a', vx2, 2.1, -3.42, 0.8, 1.2, 0.25, 0.01); part(v, new THREE.BoxGeometry(0.05, 0.5, 0.05), '#3a2420', 0, 0.35, 0, 1 / 0.8, 1 / 1.2, 1 / 0.25, 0); }
    const st = new THREE.Group(); st.position.set(-0.8, 0, 0.2); R.group.add(st); part(st, new THREE.CylinderGeometry(0.02, 0.02, 1.2, 5), '#2a2230', 0, 0.6, 0, 1, 1, 1, 0.005); const sp = part(st, new THREE.BoxGeometry(0.5, 0.36, 0.02), '#f2ead8', 0, 1.25, 0, 1, 1, 1, 0.006); sp.rotation.x = -0.3; R.circ(-0.8, 0.2, 0.25);
    keeper(R, 0.8, -2.5, { fur: '#c8c0b0', coat: '#3a3a5a', hat: 'top', ears: 'long', scale: 0.9 }, 0, V3(0.8, 0, -1.4), 'wave', () => { R.G.tune(0.8, 1.6, -2.5, 4); });
    armchair(R, B, -4.6, 1.4, 0.7, '#6a3a4a');
    // filling the shop: a rug, a harp, a cello, a shelf of sheet music, hanging sleigh bells and a stool
    { const g = new THREE.PlaneGeometry(3.6, 2.4); tr(g, -1.0, 0.012, 0.6, -Math.PI / 2); B.add(MAT.lam(T.carpet('#3a4a6a', '#d8b060', 37)), g); }
    { const hp = new THREE.Group(); hp.position.set(-1.9, 0, -2.5); hp.rotation.y = 0.5; R.group.add(hp);
      part(hp, new THREE.BoxGeometry(0.5, 0.12, 0.3), '#8a5a2a', 0, 0.06, 0, 1, 1, 1, 0.008);
      const col = part(hp, new THREE.CylinderGeometry(0.05, 0.06, 1.7, 8), '#c8a050', -0.2, 0.9, 0, 1, 1, 1, 0.008); void col;
      const nk = part(hp, new THREE.TorusGeometry(0.45, 0.05, 6, 16, 1.6), '#c8a050', 0.1, 1.55, 0, 1, 1, 1, 0.008); nk.rotation.z = 0.5;
      part(hp, new THREE.BoxGeometry(0.12, 1.5, 0.16), '#8a5a2a', 0.32, 0.8, 0, 1, 1, 1, 0.008).rotation.z = -0.35;
      const strings = []; for (let i = 0; i < 9; i++) { const st2 = part(hp, new THREE.CylinderGeometry(0.004, 0.004, 1.2 - i * 0.07, 3), '#f2e6c0', -0.12 + i * 0.05, 0.85 + i * 0.03, 0, 1, 1, 1, 0); strings.push(st2); }
      R.circ(-1.9, -2.5, 0.45);
      let hs = -1;
      R.upd.push((t, dt) => { if (hs < 0) return; const prev = hs; hs += dt; strings.forEach((st2, i) => { const at = i * 0.09; if (hs >= at && prev < at) Sound.chime(440 * Math.pow(2, ([60, 62, 64, 67, 69, 72, 74, 76, 79][i] - 69) / 12), 0.05); st2.position.x = -0.12 + i * 0.05 + (hs > at && hs < at + 0.5 ? Math.sin((hs - at) * 60) * 0.01 : 0); }); if (hs > 1.4) hs = -1; });
      R.act(-1.6, -1.5, 0.9, 'note', () => { if (hs >= 0) return; hs = 0; R.G.tune(-1.9, 1.8, -2.5, 4); }, { py: 2.2, at: V3(-1.9, 0, -2.5) }); }
    { const ce = new THREE.Group(); ce.position.set(4.2, 0, -2.9); ce.rotation.z = 0.12; R.group.add(ce);
      part(ce, new THREE.SphereGeometry(0.32, 12, 10), '#8a4a20', 0, 0.45, 0, 1, 1.0, 0.45, 0.01); part(ce, new THREE.SphereGeometry(0.26, 12, 10), '#8a4a20', 0, 0.95, 0, 1, 0.9, 0.45, 0.01);
      part(ce, new THREE.BoxGeometry(0.06, 0.9, 0.05), '#2a1a14', 0, 1.5, 0.05, 1, 1, 1, 0.006); part(ce, new THREE.SphereGeometry(0.05, 6, 4), '#2a1a14', 0, 1.97, 0.05, 1, 1.4, 1, 0.004);
      R.circ(4.2, -2.9, 0.4); }
    wallShelf(R, B, 3.9, 2.4, -3.45, 1.4, 41, 0);
    for (let i = 0; i < 5; i++) { const bl = part(R.group, new THREE.SphereGeometry(0.07, 8, 6), '#d8b050', -3.6 + i * 0.25, 3.0 - Math.sin(i / 4 * Math.PI) * 0.25, -3.35, 1, 1, 1, 0.005); void bl; }
    part(R.group, new THREE.CylinderGeometry(0.22, 0.2, 0.5, 10), '#5a3a2a', -3.4, 0.25, -1.9, 1, 1, 1, 0.008); part(R.group, new THREE.CylinderGeometry(0.25, 0.25, 0.06, 12), '#8a3a3a', -3.4, 0.52, -1.9, 1, 1, 1, 0.006); R.circ(-3.4, -1.9, 0.3);
    lamp(R, -5.0, 1.55, -2.6, true, true);
    cozy(R, B, { beams: [[4.3, -2.6], [4.3, -0.5], [4.3, 1.6]], garland: [3.7, -2.2, 3.6], multi: true, lights: [[-3, 3.6, -1], [2.5, 3.6, -0.5], [0, 3.6, 1.6]], plants: [[-5.8, -2.6, 1.0]], stars: [[0.2, 2.2], [1.0, 2.35]] });
    R.spawn = { x: 5.0, z: -2.1, yaw: 0 };
  },
  // ---------------- grandma's parlour: knitting in the rocking chair, a cuckoo clock, kittens and yarn
  parlor(R, B) {
    shell(R, B, { wall: MAT.lam(T.wallpaper('#7a5a6a', '#f0d8c0', 32)), floor: MAT.lam(T.planks('#7a5238', 33, false)), holes: [{ x: 2.6, w: 1.6, y0: 1.0, y1: 2.7 }], trim: '#3a2420' });
    nightWindow(R, B, 2.6, 1.0, 1.6, 1.7, { curtains: '#c87a8a' });
    door(R, B, 5.0, 1.1, 2.3, '#6a3a3a');
    fireplace(R, B, -3.2, 2.6, MAT.lam(T.brick('#9a5a50', 34)), 4.6);
    { const g = new THREE.PlaneGeometry(4.4, 3.0); tr(g, -2.0, 0.012, -0.2, -Math.PI / 2); B.add(MAT.lam(T.carpet('#6a3a5a', '#e8c070', 35)), g); }
    // grandma knitting in her rocking chair
    const rc = new THREE.Group(); rc.position.set(0.2, 0, -1.0); rc.rotation.y = -0.6; R.group.add(rc);
    const rw = '#6a4630';
    for (const s of [-1, 1]) { const rk = part(rc, new THREE.TorusGeometry(0.7, 0.03, 4, 20, 1.2), rw, s * 0.32, 0.72, 0, 1, 1, 1, 0.006); rk.rotation.y = Math.PI / 2; rk.rotation.z = -Math.PI / 2 - 0.6; }
    part(rc, new THREE.BoxGeometry(0.7, 0.06, 0.6), rw, 0, 0.45, 0, 1, 1, 1, 0.008); part(rc, new THREE.BoxGeometry(0.7, 0.9, 0.06), rw, 0, 0.9, -0.3, 1, 1, 1, 0.008);
    const gm = villager(rc, { fur: '#f2eee8', coat: '#8a4a6a', hat: null, ears: 'long', scale: 0.85, scarf: '#e8c070' }); gm.g.position.set(0, 0.18, 0.02);
    for (const l of gm.legs) l.rotation.x = -1.4;
    part(gm.head, new THREE.TorusGeometry(0.06, 0.01, 4, 10), '#c8a050', -0.07, 0.03, 0.2, 1, 1, 1, 0); part(gm.head, new THREE.TorusGeometry(0.06, 0.01, 4, 10), '#c8a050', 0.07, 0.03, 0.2, 1, 1, 1, 0);
    const knit = part(rc, new THREE.BoxGeometry(0.3, 0.2, 0.04), '#c8302f', 0, 0.78, 0.4, 1, 1, 1, 0.008);
    R.circ(0.2, -1.0, 0.6);
    let rock = 0, hugT = 0;
    R.upd.push((t, dt) => {
      const tq = Math.floor(t * 12) / 12; rock = approach(rock, 0, 0.3, dt);
      rc.rotation.x = Math.sin(t * 1.6) * (0.06 + rock * 0.12);
      gm.arms[0].rotation.x = -1.0 + Math.sin(tq * 10) * 0.12; gm.arms[1].rotation.x = -1.0 - Math.sin(tq * 10) * 0.12;
      hugT = Math.max(0, hugT - dt); if (hugT > 0) { gm.arms[0].rotation.x = gm.arms[1].rotation.x = -2.4; gm.arms[0].rotation.z = 0.5; gm.arms[1].rotation.z = -0.5; } else gm.arms[0].rotation.z = gm.arms[1].rotation.z = 0;
      knit.scale.y = 1 + Math.min(3, t * 0.01);
      gm.head.rotation.z = Math.sin(tq * 0.8) * 0.08;
    });
    R.act(0.8, -0.1, 1.0, 'wave', () => { rock = 1; hugT = 2; Sound.giggle(); R.G.love(0.2, 1.6, -1.0, 8); }, { py: 1.9, at: V3(0.2, 0, -1.0) });
    // the cuckoo clock
    const ck = new THREE.Group(); ck.position.set(0.6, 2.4, -3.4); R.group.add(ck);
    part(ck, new THREE.BoxGeometry(0.5, 0.55, 0.2), '#5a3420', 0, 0, 0, 1, 1, 1, 0.01); const roof = part(ck, new THREE.ConeGeometry(0.42, 0.3, 4), '#3a2014', 0, 0.42, 0, 1, 1, 0.5, 0.01); roof.rotation.y = Math.PI / 4;
    const cf = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), MAT.basic(T.clockFace(), '#ffffff')); cf.position.set(0, -0.05, 0.11); ck.add(cf);
    const cdoor = part(ck, new THREE.BoxGeometry(0.12, 0.1, 0.02), '#3a2014', 0, 0.2, 0.11, 1, 1, 1, 0);
    const bird2 = part(ck, new THREE.SphereGeometry(0.05, 8, 6), '#e8c050', 0, 0.2, 0.05, 1, 1, 1.4, 0.006);
    const pend = new THREE.Group(); pend.position.set(0, -0.28, 0.06); ck.add(pend); part(pend, new THREE.CylinderGeometry(0.008, 0.008, 0.6, 3), '#c8a050', 0, -0.3, 0, 1, 1, 1, 0); part(pend, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), '#c8a050', 0, -0.6, 0, 1, 1, 1, 0).rotation.x = Math.PI / 2;
    let cu = -1;
    R.upd.push((t, dt) => { pend.rotation.z = Math.sin(t * 3.1) * 0.25; if (cu < 0) return; cu += dt; const out = cu < 1.6 ? Math.min(1, cu * 5) : Math.max(0, 1 - (cu - 1.6) * 5); bird2.position.z = 0.05 + out * 0.15; cdoor.rotation.y = out * 1.5; if (cu > 2) cu = -1; });
    R.act(0.6, -2.3, 1.0, 'note', () => { if (cu >= 0) return; cu = 0; Sound.cuckoo(); }, { py: 3.1, at: V3(0.6, 0, -3.3) });
    // kittens chasing a ball of yarn
    const yarn = part(R.group, new THREE.SphereGeometry(0.1, 10, 8), '#5a8ac8', 1.2, 0.1, 1.0, 1, 1, 1, 0.008);
    const kits = [cat(R.group, '#e8e0d8'), cat(R.group, '#5a5050')]; kits.forEach((k, i) => { k.g.scale.setScalar(0.7); k.g.position.set(0.6 + i * 1.1, 0, 1.6); });
    let yt = -1, yfrom = V3(), yto = V3(1.2, 0.1, 1.0);
    R.upd.push((t, dt) => {
      if (yt >= 0) { yt += dt; const k = Math.min(1, yt / 1.2); yarn.position.lerpVectors(yfrom, yto, 1 - (1 - k) * (1 - k)); yarn.position.y = 0.1 + Math.abs(Math.sin(k * Math.PI * 3)) * 0.3 * (1 - k); yarn.rotation.x += dt * 10; if (yt > 1.2) yt = -1; }
      kits.forEach((k, i) => { const tx = yarn.position.x + (i ? 0.35 : -0.35), tz = yarn.position.z + 0.15, dx = tx - k.g.position.x, dz = tz - k.g.position.z, d = Math.hypot(dx, dz); if (d > 0.1) { const sp = Math.min(d * 3, 3) * dt; k.g.position.x += dx / d * sp; k.g.position.z += dz / d * sp; k.g.rotation.y = Math.atan2(dx, dz) - Math.PI / 2; k.g.position.y = Math.abs(Math.sin(t * 14 + i)) * 0.04 * Math.min(1, d); } k.tail.rotation.z = 0.5 + Math.sin(t * 4 + i) * 0.4; });
    });
    R.act(1.2, 2.0, 1.1, 'paw', () => { if (yt >= 0) return; yfrom.copy(yarn.position); yto.set(-2 + Math.random() * 4.5, 0.1, 0.4 + Math.random() * 2.0); yt = 0; Sound.meow(0.5); setTimeout(() => Sound.giggle(), 300); }, { py: 1.0, at: V3(1.2, 0, 1.0) });
    // the cookie jar on the table
    const wood = MAT.lam(T.wood('#6a4a34', 36)); table(B, 3.6, -0.6, 1.2, 0.8, 0.75, wood); R.circ(3.6, -0.6, 0.75);
    part(R.group, new THREE.CylinderGeometry(0.17, 0.15, 0.3, 12), '#e8dcc8', 3.4, 0.94, -0.6, 1, 1, 1, 0.008); const lid = part(R.group, new THREE.SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#c84a4a', 3.4, 1.09, -0.6, 1, 0.5, 1, 0.008);
    part(R.group, new THREE.CylinderGeometry(0.05, 0.04, 0.08, 10), '#efe6d8', 3.85, 0.83, -0.5, 1, 1, 1, 0.006); steam(R, 3.85, 0.9, -0.5, 0.3);
    let jar = 0; R.upd.push((t, dt) => { jar = Math.max(0, jar - dt); lid.position.y = 1.09 + (jar > 0 ? Math.sin(jar * Math.PI / 1.5) * 0.25 : 0); });
    R.act(3.6, 0.5, 1.0, 'cookie', (pl) => { jar = 1.5; pl.pose = 'eat'; pl.poseT = 0; pl.poseDur = 1.5; setTimeout(() => Sound.munch(), 300); R.G.love(pl.x, 1.3, pl.z, 3); Sound.clink(); }, { py: 1.6, at: V3(3.4, 0, -0.6) });
    treeLights(R, 4.6, -2.6, 2.6, 821);
    armchair(R, B, -4.4, 0.9, 0.8, '#8a6a4a');
    lamp(R, -5.4, 1.5, -0.6, true, true);
    for (let i = 0; i < 6; i++) frame(B, -5.4 + i * 0.5, 2.6 + (i % 2) * 0.35, 0.32, 0.4, ['#6a7a5a', '#8a6a7a', '#5a6a8a'][i % 3], 40 + i);
    cozy(R, B, { beams: [[4.3, -2.6], [4.3, -0.5], [4.3, 1.6]], garland: [1.9, -4.5, -1.9], lights: [[-3, 3.6, -1], [2.5, 3.6, -0.5], [0, 3.6, 1.6], [3.6, 2, 1.5]], plants: [[1.6, -2.9, 0.9], [5.9, 1.4, 1]], stars: [[2.2, 2.3], [3.0, 2.2]] });
    R.spawn = { x: 5.0, z: -2.1, yaw: 0 };
  },
});
function setVis(fire, v) { (fire.group || fire.mesh || fire.root || { visible: true }).visible = v; if (fire.halo) fire.halo.visible = v; }
