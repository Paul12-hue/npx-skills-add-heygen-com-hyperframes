// The wider town around the lane: more streets lined with houses, the
// Christmas market, strings of lights everywhere and villagers out walking.
import * as THREE from '../vendor/three.module.min.js';
import { T } from './tex.js';
import { MAT, boxG, tr, wobble, snowCap, icicles, drift, fir, lampPost, halo, pool, bench, barrel, crate, fence, Bulbs, V3 } from './build.js';
import { villager } from './chars.js';
import { HOUSES, X, K, walkY } from './world.js';

const WARM = '#ffd98a';
const MULTI = ['#ff5a4a', '#ffd34a', '#5ab0ff', '#7aff9a', '#ff9ad8'];
const WALLS = ['#d8c0a0', '#b8a0b8', '#a8b8c8', '#c89a88', '#e0d0b0', '#9aa890', '#c8b0c8', '#d0a878'];
const AWN = [['#e8dcc0', '#a83a3a'], ['#e8dcc0', '#2f6a4a'], ['#e8dcc0', '#3a5a9a']];

export function buildTown(B, root, W, G, addLight, act, circ) {
  const bulbs = new Bulbs();
  const r = rng(2024);
  const wallMat = (i, brick) => brick ? MAT.lam(T.brick(['#a06058', '#8a5a60', '#9a6a5a'][i % 3], 51 + (i % 3))) : MAT.lam(T.plaster(WALLS[i % WALLS.length], 70 + (i % WALLS.length)));
  const tile = MAT.lam(T.tiles('#5b4a5e', 60)), snowT = MAT.lam(T.roofSnow(61, 0.3)), frame = MAT.col('#ece2d2');
  const litGlass = [MAT.basic(T.windowGlass('lit', '#a33a4e', 201)), MAT.basic(T.windowGlass('lit', '#d7c27a', 202)), MAT.basic(T.windowGlass('lit', '#5d7a4e', 203)), MAT.basic(T.windowGlass('lit', null, 204)), MAT.basic(T.windowGlass('tree', '#a33a4e', 205)), MAT.basic(T.windowGlass('lit', '#7a4c8c', 207, true))];
  const darkGlass = MAT.lam(T.windowGlass('dark', null, 206));
  const doorMats = ['#8a3f3c', '#2f6152', '#4a5a72', '#6b4530', '#a8463a', '#2c5c48'].map((c, i) => MAT.lam(T.planks(c, 90 + i)));

  // ---------------------------------------------------------- a town house
  function house(o) {
    const { cx, fz, ry, w, h, D, seed } = o, rr = rng(seed);
    const Mx = new THREE.Matrix4().makeRotationY(ry), off = V3(w / 2, 0, 0).applyMatrix4(Mx);
    Mx.setPosition(cx - off.x, 0, fz - off.z);
    const P = (x, y, z) => V3(x, y, z).applyMatrix4(Mx);
    B.xf = Mx;
    const wm = wallMat(seed, rr() < 0.25), gable = rr() < 0.5, o2 = 0.45, rh = 1.6 + rr() * 1.4;
    let g = boxG(w, h, D, 1); tr(g, w / 2, h / 2, -D / 2); wobble(g, 0.05, 0.6, seed); B.add(wm, g, { map: 3 });
    g = boxG(w + 0.06, 0.4, 0.1); tr(g, w / 2, 0.2, 0.03); B.add(MAT.lam(T.stone('#6a6680', 7)), g, { map: 2 });
    // roof
    if (!gable) {
      const run = D / 2 + o2, L = Math.hypot(run, rh), a = Math.atan2(rh, run);
      for (const s of [1, -1]) {
        g = boxG(w + 2 * o2, 0.22, L, 0.8); tr(g, w / 2, h + rh / 2 - 0.05, -D / 2 + s * run / 2, s * a); B.add(tile, g, { map: 2 });
        g = boxG(w + 2 * o2 + 0.12, 0.26, L + 0.1, 2); tr(g, 0, 0.2, 0); tr(g, w / 2, h + rh / 2 - 0.05, -D / 2 + s * run / 2, s * a); wobble(g, 0.06, 1.2, seed + s); B.add(snowT, g, { map: 4 });
      }
      for (const x of [0, w]) { const sh = new THREE.Shape(); sh.moveTo(-D / 2, 0); sh.lineTo(D / 2, 0); sh.lineTo(0, rh); sh.lineTo(-D / 2, 0); g = new THREE.ShapeGeometry(sh); tr(g, x, h - 0.01, -D / 2, 0, Math.PI / 2); B.add(wm, g, { map: 3 }); }
      g = new THREE.CylinderGeometry(0.2, 0.22, w + 2 * o2 + 0.15, 8, 4); tr(g, w / 2, h + 0.02, o2, 0, 0, Math.PI / 2); wobble(g, 0.08, 1.6, seed); B.add(MAT.snow(), g, { map: 3 });
      icicles(B, -o2, w + o2, h - 0.15, o2 + 0.1, seed, 1.2);
      for (let x = -o2 + 0.2; x < w + o2; x += 0.42) bulbs.add(P(x, h - 0.12, o2 + 0.12), seed % 3 ? WARM : MULTI[(x * 2.4 | 0) % 5], 0.3);
    } else {
      const run = w / 2 + o2, L = Math.hypot(run, rh), a = Math.atan2(rh, run);
      for (const s of [-1, 1]) {
        g = boxG(L, 0.22, D + 2 * o2, 0.8); tr(g, w / 2 + s * run / 2, h + rh / 2 - 0.05, -D / 2, 0, 0, -s * a); B.add(tile, g, { map: 2 });
        g = boxG(L + 0.1, 0.26, D + 2 * o2 + 0.12, 2); tr(g, 0, 0.2, 0); tr(g, w / 2 + s * run / 2, h + rh / 2 - 0.05, -D / 2, 0, 0, -s * a); wobble(g, 0.06, 1.2, seed + s); B.add(snowT, g, { map: 4 });
      }
      for (const z of [0, -D]) { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, rh); sh.lineTo(-w / 2, 0); g = new THREE.ShapeGeometry(sh); tr(g, w / 2, h - 0.01, z, 0, z ? Math.PI : 0); B.add(wm, g, { map: 3 }); }
      // lights follow the gable outline
      for (let i = 0; i <= 14; i++) { const t = i / 14, x = -o2 + t * (w + 2 * o2), y = h + 0.05 + rh * (1 - Math.abs(t - 0.5) * 2) * 1.05 - 0.1; bulbs.add(P(x, y, o2 + 0.15), seed % 2 ? WARM : MULTI[i % 5], 0.3); }
      const aw = 0.55, ay = h + rh * 0.4; g = new THREE.PlaneGeometry(aw, aw); tr(g, w / 2, ay, 0.02); B.add(rr() < 0.5 ? litGlass[seed % litGlass.length] : darkGlass, g);
      icicles(B, -o2, 0.3, h - 0.05, o2, seed, 1.4); icicles(B, w - 0.3, w + o2, h - 0.05, o2, seed + 1, 1.4);
    }
    // windows on each floor, a door or a shop front on the ground
    const floors = Math.max(1, Math.floor(h / 2.3)), cols = Math.max(1, Math.floor((w - 0.4) / 1.5)), dx = w / cols;
    const doorCol = (rr() * cols) | 0;
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      const x = dx * (c + 0.5), y = 1.5 + f * 2.3;
      if (f === 0 && o.shop) continue;
      if (f === 0 && c === doorCol) {
        const dw = 0.95, dh = 2.05;
        (W.townDoors ||= []).push({ pos: P(x, 0, 1.0), inner: P(x, 0, 0.25), yaw: ry });
        // a deep frame with the leaf set back inside it, so the door sits in the wall
        for (const sx of [-1, 1]) { g = boxG(0.15, dh + 0.15, 0.2); tr(g, x + sx * (dw / 2 + 0.075), (dh + 0.15) / 2, 0.06); B.add(frame, g); }
        g = boxG(dw + 0.3, 0.15, 0.2); tr(g, x, dh + 0.075, 0.06); B.add(frame, g);
        g = new THREE.PlaneGeometry(dw, dh); tr(g, x, dh / 2, -0.02); B.add(MAT.col('#1a1418'), g);
        g = boxG(dw, dh, 0.06); tr(g, x, dh / 2, 0.0); B.add(doorMats[seed % doorMats.length], g, { map: 1.2 });
        g = boxG(dw + 0.6, 0.18, 0.6); tr(g, x, 0.09, 0.35); B.add(MAT.lam(T.stone('#8a88a4', 4)), g, { map: 1.5 });
        snowCap(B, x, dh + 0.15, 0.08, dw + 0.35, 0.15, 0.09, seed);
        if (rr() < 0.7) { g = new THREE.TorusGeometry(0.2, 0.07, 6, 16); tr(g, x, dh - 0.45, 0.1); B.add(MAT.lam(T.needles('#2f6a3e', 5)), g, { map: 0.3 }); for (let k = 0; k < 7; k++) bulbs.add(P(x + Math.cos(k * 0.9) * 0.2, dh - 0.45 + Math.sin(k * 0.9) * 0.2, 0.19), k % 2 ? '#ff5a4a' : WARM, 0.18); }
        if (rr() < 0.5) { g = boxG(0.2, 0.3, 0.2); tr(g, x + dw / 2 + 0.3, dh * 0.75, 0.3); B.add(MAT.glow('#ffe2a0'), g); }
        g = new THREE.PlaneGeometry(2.2, 1.8); tr(g, x, 0.03, 1.0, -Math.PI / 2); B.add(MAT.pool('#ffa850'), g);
        continue;
      }
      const lit = rr() < 0.7, ww = 0.8, wh = 1.1;
      g = new THREE.PlaneGeometry(ww, wh); tr(g, x, y, 0.02); B.add(lit ? litGlass[(seed + c + f * 3) % litGlass.length] : darkGlass, g);
      g = boxG(ww + 0.16, 0.08, 0.1); tr(g, x, y + wh / 2 + 0.04, 0.04); B.add(frame, g);
      for (const s of [-1, 1]) { g = boxG(0.08, wh, 0.1); tr(g, x + s * (ww / 2 + 0.04), y, 0.04); B.add(frame, g); }
      g = boxG(0.05, wh, 0.06); tr(g, x, y, 0.05); B.add(frame, g);
      g = boxG(ww + 0.3, 0.09, 0.26); tr(g, x, y - wh / 2 - 0.05, 0.12); B.add(MAT.col('#d8cbb8'), g);
      snowCap(B, x, y - wh / 2, 0.14, ww + 0.3, 0.26, 0.08, seed + c + f);
      if (lit && f === 0) { g = new THREE.PlaneGeometry(1.8, 1.4); tr(g, x, 0.03, 1.1, -Math.PI / 2); B.add(MAT.pool('#ffa850'), g); }
      if (lit && rr() < 0.25) { // a candle arch in the window, as in old mountain towns
        for (let k = 0; k <= 6; k++) { const a = Math.PI * k / 6; bulbs.add(P(x - Math.cos(a) * 0.32, y - wh / 2 + 0.12 + Math.sin(a) * 0.36, 0.06), WARM, 0.16); }
      }
      if (!lit && rr() < 0.4) for (const s of [-1, 1]) { g = boxG(0.38, wh + 0.1, 0.05); tr(g, x + s * (ww / 2 + 0.27), y, 0.05); B.add(MAT.lam(T.planks(['#4a6a96', '#7b5a4a', '#4a7a5a'][seed % 3], 12)), g, { map: 1 }); }
    }
    if (o.shop) {
      const sw = w * 0.72, sx = w / 2, kind = ['bread', 'toys', 'lit', 'tree'][seed % 4];
      g = new THREE.PlaneGeometry(sw, 1.6); tr(g, sx, 1.4, 0.03); B.add(MAT.basic(T.windowGlass(kind, null, 300 + (seed % 4))), g);
      g = boxG(sw + 0.2, 0.12, 0.12); tr(g, sx, 2.25, 0.06); B.add(MAT.col('#5d3d2c'), g); g = boxG(sw + 0.3, 0.14, 0.3); tr(g, sx, 0.55, 0.12); B.add(MAT.col('#5d3d2c'), g);
      for (const s of [-1, 0, 1]) { g = boxG(0.07, 1.6, 0.08); tr(g, sx + s * sw / 2, 1.4, 0.06); B.add(MAT.col('#5d3d2c'), g); }
      const [a1, a2] = AWN[seed % 3]; g = boxG(sw + 0.4, 0.05, 1.2); tr(g, sx, 2.75, 0.55, 0.42); B.add(MAT.lam(T.stripes(a1, a2)), g);
      g = boxG(sw + 0.5, 0.14, 1.2, 3); tr(g, sx, 2.85, 0.55, 0.42); wobble(g, 0.05, 2, seed); B.add(MAT.snow(), g, { map: 3 });
      for (let x = sx - sw / 2; x <= sx + sw / 2; x += 0.35) bulbs.add(P(x, 2.42, 1.12), MULTI[(x * 3 | 0) % 5], 0.26);
      g = new THREE.PlaneGeometry(sw + 1, 2.2); tr(g, sx, 0.03, 1.4, -Math.PI / 2); B.add(MAT.pool('#ffb060'), g);
      addLight(P(sx, 1.4, 1.2), '#ffb060', 0.9, 7);
      // hanging sign
      g = boxG(0.05, 0.05, 0.9); tr(g, 0.4, 3.1, 0.45); B.add(MAT.col('#251d2a'), g);
      g = boxG(0.05, 0.5, 0.65); tr(g, 0.4, 2.75, 0.75); B.add(MAT.lam(T.sign(['pretzel', 'horse', 'book', 'clock'][seed % 4])), g);
      // door beside the window
      for (const sx of [-1, 1]) { g = boxG(0.12, 2.1, 0.2); tr(g, w - 0.6 + sx * 0.51, 1.05, 0.06); B.add(frame, g); } g = boxG(1.14, 0.12, 0.2); tr(g, w - 0.6, 2.06, 0.06); B.add(frame, g);
      g = boxG(0.9, 2.0, 0.06); tr(g, w - 0.6, 1.0, 0.0); B.add(doorMats[(seed + 2) % doorMats.length], g, { map: 1.2 });
    }
    // chimney
    if (rr() < 0.8) {
      const chx = w * (0.2 + rr() * 0.6), chz = gable ? -D * 0.35 : -D * 0.3, top = h + rh + 0.6;
      g = boxG(0.55, top - h, 0.55, 2); tr(g, chx, (top + h) / 2, chz); B.add(MAT.lam(T.brick('#8a5058', 9)), g, { map: 2 });
      g = boxG(0.7, 0.14, 0.7); tr(g, chx, top + 0.05, chz); B.add(MAT.col('#5a3640'), g);
      W.chimneys.push({ pos: P(chx, top + 0.25, chz), amt: 0.4 + rr() * 0.8 });
    }
    // drifts along the wall
    for (let x = 0.5; x < w; x += 1.4 + rr()) drift(B, x, 0.25, 1.4 + rr(), 0.22 + rr() * 0.15, 0.8, seed + x);
    B.xf = null;
    const c1 = P(0, 0, 0), c2 = P(w, 0, -D);
    W.boxes.push({ x0: Math.min(c1.x, c2.x) - 0.2, x1: Math.max(c1.x, c2.x) + 0.2, z0: Math.min(c1.z, c2.z) - 0.2, z1: Math.max(c1.z, c2.z) + 0.2 });
  }
  function row(x0, x1, fz, ry, gaps, seed, shopRate = 0.25) {
    const rr = rng(seed); let x = x0, i = 0;
    while (x < x1 - 3.5) {
      const w = Math.min(4.5 + rr() * 3.5, x1 - x);
      const gap = gaps.find(([a, b]) => x < b && x + w > a);
      if (gap) { x = gap[1] + 0.3; continue; }
      house({ cx: x + w / 2, fz, ry, w, h: 3.6 + ((rr() * 3) | 0) * 1.4 + rr() * 0.6, D: 6, seed: seed + i * 7, shop: rr() < shopRate });
      x += w + 0.2 + rr() * 0.9; i++;
    }
  }
  // the opposite side of the lane, the north street (both sides)
  row(-44, 47, 9, Math.PI, [[-21, -18], [20.5, 23.5]], 3100, 0.3);
  row(-44, 50, -24, Math.PI, [[-30.2, -23.2], [1.7, 11.2], [25.4, 27.9]], 3300, 0.35);
  row(-44, 50, -36, 0, [[4, 9]], 3500, 0.3);

  // eave lights on the lane's own houses too
  for (const b of HOUSES) {
    const x0 = X(b.x), w = b.w * K, h = b.wallH * K, FZ = b.roof === 'church' ? -8 : -5;
    for (let x = x0 - 0.3; x < x0 + w + 0.3; x += 0.42) bulbs.add(V3(x, h - 0.15, FZ + (b.jetty ? 0.75 : 0.6)), b.id === 'church' ? WARM : (b.id.length % 2 ? WARM : MULTI[(x * 2.4 | 0) % 5]), 0.3);
  }

  // ------------------------------------------------ strings across the streets
  for (let x = -42, i = 0; x < 46; x += 6.5, i++) { bulbs.string(V3(x, 4.3, -4.7), V3(x + 1.5, 4.3, 8.8), 0.9, i % 2 ? WARM : MULTI, 0.4, B); if (i % 2 === 0) addLight(V3(x + 0.8, 3.4, 2.0), '#ffd9a0', 0.5, 9, 0.05); }
  for (let x = -42, i = 0; x < 49; x += 6.5, i++) { bulbs.string(V3(x, 4.3, -24.2), V3(x + 1.5, 4.3, -35.8), 0.8, i % 2 ? MULTI : WARM, 0.4, B); if (i % 2 === 0) addLight(V3(x + 0.8, 3.4, -30), '#ffd9a0', 0.5, 9, 0.05); }
  for (let z = -12; z > -24; z -= 2.2) bulbs.string(V3(1.9, 4.6, z), V3(11.0, 4.6, z - 0.8), 0.7, z % 4.4 ? WARM : MULTI, 0.35, B);
  for (const ax of [-26.6, 26.6]) for (let z = -6; z > -23; z -= 3) bulbs.string(V3(ax - 2.8, 4.0, z), V3(ax + 2.8, 4.0, z - 1), 0.5, WARM, 0.4, B);
  for (const [x, z] of [[-30, -30], [-10, -30], [16, -30], [36, -30], [-26.6, -14], [26.6, -14], [2.2, -18], [10.6, -18], [-2, 8.2], [24, 8.2]]) { const p = lampPost(B, x, z); halo(root, p, '#ffd890', 2.2); pool(root, x, z + (z > 0 ? -0.6 : 0.6), '#ffc070', 4.5); addLight(p, '#ffcf80', 1.1, 9, 0.12); circ(x, z, 0.25); }

  // --------------------------------------------------- the Christmas market
  function stall(x, z, ry, seed) {
    const rr = rng(seed), Mx = new THREE.Matrix4().makeRotationY(ry); Mx.setPosition(x, 0, z); B.xf = Mx;
    const P = (a, b, c) => V3(a, b, c).applyMatrix4(Mx), wood = MAT.lam(T.planks(['#7a4a30', '#6a5040', '#5a3a28'][seed % 3], 140 + (seed % 3)));
    let g = boxG(2.6, 2.3, 0.1); tr(g, 0, 1.15, -0.8); B.add(wood, g, { map: 1 });
    for (const s of [-1, 1]) { g = boxG(0.1, 2.3, 1.6); tr(g, s * 1.3, 1.15, 0); B.add(wood, g, { map: 1 }); }
    g = boxG(2.6, 1.0, 0.5); tr(g, 0, 0.5, 0.6); B.add(wood, g, { map: 1 });
    g = boxG(2.8, 0.08, 0.7); tr(g, 0, 1.03, 0.65); B.add(MAT.lam(T.wood('#a87a50', 16)), g, { map: 1 });
    g = new THREE.PlaneGeometry(2.4, 1.2); tr(g, 0, 1.7, -0.74); B.add(MAT.glow(['#ffc070', '#ffb060', '#ffd090'][seed % 3]), g);
    for (const s of [-1, 1]) { g = boxG(3.1, 0.12, 1.4); tr(g, 0, 2.6, s * 0.55, s * 0.55); B.add(MAT.lam(T.planks('#4a3a3a', 3)), g, { map: 1 }); g = boxG(3.2, 0.2, 1.4, 3); tr(g, 0, 2.72, s * 0.55, s * 0.55); wobble(g, 0.06, 2, seed + s); B.add(MAT.snow(), g, { map: 3 }); }
    icicles(B, -1.5, 1.5, 2.3, 1.15, seed, 1.5);
    const goods = [['#c8803a', '#a85a28', '#e8c070'], ['#c83a3a', '#3a6aa8', '#e8c050', '#4a8a5a'], ['#e8e0d0', '#c83a3a', '#2f6a3e'], ['#8a5a3a', '#efe6d0', '#c8a06a']][seed % 4];
    for (let i = 0; i < 9; i++) { const gs = new THREE.SphereGeometry(0.08 + rr() * 0.05, 8, 6); tr(gs, -1.1 + i * 0.27, 1.13, 0.55 + (i % 2) * 0.15, 0, 0, 0, 1.2, 0.8, 1); B.add(MAT.col(goods[i % goods.length]), gs); }
    for (let i = 0; i < 5; i++) { const gs = new THREE.ConeGeometry(0.07, 0.24, 6); tr(gs, -1 + i * 0.5, 2.0, -0.6, Math.PI); B.add(MAT.col(goods[(i + 1) % goods.length]), gs); }
    B.xf = null;
    for (let t = 0; t <= 1.001; t += 1 / 9) bulbs.add(P(-1.5 + t * 3, 2.28, 1.12 + Math.sin(t * Math.PI * 4) * 0.02), seed % 2 ? WARM : MULTI[(t * 9 | 0) % 5], 0.3);
    for (let t = 0; t <= 1.001; t += 1 / 6) bulbs.add(P(-1.2 + t * 2.4, 2.15 - Math.sin(t * Math.PI) * 0.25, 0.9), WARM, 0.22);
    addLight(P(0, 1.6, 1.4), '#ffb060', 0.9, 6, 0.15);
    g = new THREE.PlaneGeometry(3.6, 2.6); tr(g, 0, 0.03, 2.0, -Math.PI / 2); B.xf = Mx; B.add(MAT.pool('#ffb060'), g); B.xf = null;
    const c1 = P(-1.4, 0, -0.9), c2 = P(1.4, 0, 0.9);
    W.boxes.push({ x0: Math.min(c1.x, c2.x), x1: Math.max(c1.x, c2.x), z0: Math.min(c1.z, c2.z), z1: Math.max(c1.z, c2.z) });
  }
  [-14.2, -17.6, -21].forEach((z, i) => { stall(2.9, z, Math.PI / 2, 10 + i); stall(9.9, z - 0.8, -Math.PI / 2, 20 + i); });
  stall(-20, -29, 0, 31); stall(-14, -30.5, Math.PI, 32); stall(20, -29, 0, 33); stall(31, -30.5, Math.PI, 34);
  // a second tree, at the top of the market lane
  { const tx = 6.5, tz = -29.5; fir(B, tx, tz, 7, 777, { col: '#2a5040' });
    const rr = rng(778); for (let i = 0; i < 160; i++) { const hy = 0.9 + rr() * 5.5, rad = 2.38 * (1 - (hy - 0.84) / 6.16) + 0.15, a = i * 0.45 + hy; bulbs.add(V3(tx + Math.cos(a) * rad, hy, tz + Math.sin(a) * rad), i % 3 ? WARM : MULTI[i % 5], 0.34); }
    halo(root, V3(tx, 7.1, tz), '#ffe08a', 2.5); addLight(V3(tx, 3, tz + 3), '#ffd0a0', 1.0, 10, 0.1); circ(tx, tz, 1.4); pool(root, tx, tz + 1.5, '#ffc080', 8); }
  // lights wound round the plaza tree and the young firs
  { const tx = 6.5, tz = -10.2; for (let i = 0; i < 140; i++) { const hy = 1.0 + i / 140 * 6.8, rad = 2.9 * (1 - (hy - 1) / 7.4) + 0.25, a = i * 0.5; bulbs.add(V3(tx + Math.cos(a) * rad, hy, tz + Math.sin(a) * rad), WARM, 0.3); } }

  // ----------------------------------------- backyards: sheds, fences, trees
  { const rr = rng(909);
    for (let i = 0; i < 14; i++) { const x = -42 + rr() * 88, z = -12.5 - rr() * 4.5; if (Math.abs(x - 6.5) < 6 || Math.abs(x + 26.6) < 4 || Math.abs(x - 26.6) < 2.5 || (x > -9 && x < 2)) continue; if (rr() < 0.5) { fir(B, x, z, 3 + rr() * 2.5, 950 + i); for (let k = 0; k < 30; k++) { const hy = 0.4 + rr() * 2.4, a = rr() * 6.3; bulbs.add(V3(x + Math.cos(a) * (0.9 - hy * 0.25), hy, z + Math.sin(a) * (0.9 - hy * 0.25)), MULTI[k % 5], 0.25); } } else { barrel(B, x, z, 960 + i); crate(B, x + 0.8, 0, z + 0.2, 0.6, 970 + i); } circ(x, z, 0.6); }
    fence(B, -44, -31, -17.6, 980, 4); fence(B, 12, 24, -17.6, 981, 3); fence(B, 29, 46, -17.6, 982, 6);
    for (let i = 0; i < 6; i++) { const x = -40 + i * 15 + rr() * 4; bench(B, x, 7.6, Math.PI, 990 + i); circ(x - 0.7, 7.6, 0.5); circ(x + 0.7, 7.6, 0.5); }
  }

  // ------------------------------------------------------------ villagers
  const kinds = [
    { fur: '#c8c0b8', coat: '#a83a3a', hat: '#2f6a4a', ears: 'long', lantern: true },
    { fur: '#8a6a4a', coat: '#3a5a8a', hat: 'top', ears: 'round' },
    { fur: '#b89070', coat: '#5a7a3e', hat: '#c8402f', ears: 'point', lantern: true, scale: 0.75 },
    { fur: '#6a5a50', coat: '#7a4c8c', ears: 'round', scarf: '#e8c050', lantern: true },
    { fur: '#d8a070', coat: '#2f6152', hat: '#e8dcc0', ears: 'point' },
    { fur: '#e8e0d8', coat: '#c87a3a', hat: '#3a5a9a', ears: 'long', scale: 0.8 },
    { fur: '#9a7a5a', coat: '#4a4a6a', hat: 'top', ears: 'round', lantern: true },
    { fur: '#a8886a', coat: '#a8463a', hat: '#2c5c48', ears: 'point' },
  ];
  const paths = [
    [[-40, 1], [-10, 2.5], [20, 1.2], [44, 2.8], [20, 3.5], [-10, 0.8]],
    [[30, -1.2], [5, -2], [6, -12], [6.5, -26], [-20, -27], [-26.6, -18], [-26.6, -3], [5, -1]],
    [[-35, -30], [0, -31], [40, -29.5], [0, -28.5]],
    [[6.2, -13], [6.6, -24], [6.4, -13]],
    [[44, 5], [10, 6.5], [-30, 5.5], [10, 4.6]],
    [[-12, -26.5], [26.6, -26], [26.6, -8], [12, -2.6], [-12, -3.2], [-26.6, -8], [-26.6, -25]],
    [[-44, 3], [-55, 1.5], [-44, 0]],
    [[14, -33], [-30, -33.5], [14, -32.5]],
  ];
  const folk = kinds.map((k, i) => {
    const v = villager(root, k), pts = paths[i].map(([x, z]) => V3(x, 0, z));
    v.g.position.copy(pts[0]); if (v.lantern) { v.glow = addLight(V3(), '#ffcf80', 0.45, 4, 0.2); }
    return Object.assign(v, { pts, i: 1, wait: 0, speed: 0.9 + (i % 3) * 0.15, ph: i, wave: 0 });
  });
  const tmp = V3();
  W.upd.push((t, dt, pl) => {
    for (const v of folk) {
      const g = v.g, tgt = v.pts[v.i];
      const dp = Math.hypot(pl.x - g.position.x, pl.z - g.position.z);
      let moving = false;
      if (v.wait > 0) v.wait -= dt;
      else if (dp < 1.3) { v.wave = Math.max(v.wave, 1.5); }
      else {
        tmp.subVectors(tgt, g.position); tmp.y = 0; const d = tmp.length();
        if (d < 0.3) { v.i = (v.i + 1) % v.pts.length; if (Math.random() < 0.35) v.wait = 2 + Math.random() * 4; }
        else { tmp.multiplyScalar(1 / d); g.position.x += tmp.x * v.speed * dt; g.position.z += tmp.z * v.speed * dt; const ty = Math.atan2(tmp.x, tmp.z); let dd = ty - g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); g.rotation.y += dd * Math.min(1, dt * 4); moving = true; }
      }
      if (dp < 3 && !moving) { const ty = Math.atan2(pl.x - g.position.x, pl.z - g.position.z); let dd = ty - g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); g.rotation.y += dd * Math.min(1, dt * 3); }
      v.wave = Math.max(0, v.wave - dt);
      g.position.y = walkY(g.position.x, g.position.z);
      // on twos, like the fox
      const tq = Math.floor(t * 12) / 12, ph = tq * 6.5 * v.speed + v.ph;
      const sw = moving ? 0.55 : 0;
      v.legs[0].rotation.x = Math.sin(ph) * sw; v.legs[1].rotation.x = -Math.sin(ph) * sw;
      v.arms[0].rotation.x = -Math.sin(ph) * sw * 0.6;
      v.arms[1].rotation.x = v.lantern ? -0.5 : Math.sin(ph) * sw * 0.6;
      if (v.wave > 0 && !v.lantern) { v.arms[1].rotation.x = -2.6; v.arms[1].rotation.z = -0.3 + Math.sin(tq * 14) * 0.4; } else v.arms[1].rotation.z = 0;
      v.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.04 : Math.sin(tq * 2 + v.ph) * 0.01;
      if (v.lantern) { v.lantern.rotation.x = 0.5 + Math.sin(ph) * 0.15 * (moving ? 1 : 0.2); v.lantern.getWorldPosition(v.glow.pos); }
    }
  });

  bulbs.build(root);
  W.bulbs = bulbs;
  W.upd.push((t) => { bulbs.mat.uniforms.time.value = t; });
}
