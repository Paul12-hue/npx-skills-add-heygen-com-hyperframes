// Little scenes of life for the dark, empty corners of the village:
// a chestnut fire on the far bank, a Christmas-tree sale at the east end,
// carol singers in the east lane, a bird feeder and a washing line in the back yards,
// rabbits, lantern strings and drifting glow-motes.
import * as THREE from '../vendor/three.module.min.js';
import { V3, MAT, Fire, halo, pool } from './build.js';
import { part, villager, badger, bird, cat } from './chars.js';

export function buildLife({ W, G, root, addLight, act, circ, walkY }) {
  const upd = (f) => W.upd.push(f);
  const near = (x, z, r) => { const p = G.player; return Math.abs(p.x - x) < r && Math.abs(p.z - z) < r; };
  const gy = (x, z) => walkY(x, z);

  // ---------- a lantern on a post, hung with a little warm glow
  function lanternPost(x, z, h = 2.4) {
    const y0 = gy(x, z);
    part(root, new THREE.CylinderGeometry(0.06, 0.08, h, 6), '#3a2a24', x, y0 + h / 2, z, 1, 1, 1, 0.01);
    part(root, new THREE.BoxGeometry(0.5, 0.05, 0.05), '#3a2a24', x + 0.22, y0 + h - 0.05, z, 1, 1, 1, 0.006);
    const lan = new THREE.Group(); lan.position.set(x + 0.42, y0 + h - 0.32, z); root.add(lan);
    part(lan, new THREE.BoxGeometry(0.2, 0.26, 0.2), '#2a2230', 0, 0, 0, 1, 1, 1, 0.008);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.21), MAT.glow('#ffd080')); lan.add(gl);
    const gl2 = gl.clone(); gl2.scale.set(1.4, 1, 0.72); lan.add(gl2);
    halo(root, V3(x + 0.42, y0 + h - 0.32, z), '#ffc070', 1.6);
    pool(root, x + 0.3, z, '#ffa850', 3.2, y0 + 0.03);
    addLight(V3(x + 0.42, y0 + h - 0.2, z + 0.3), '#ffbe6a', 0.7, 7, 0.2);
    circ(x, z, 0.25);
    upd((t) => { lan.rotation.z = Math.sin(t * 1.4 + x) * 0.06; });
  }
  // ---------- a sagging string of coloured bulbs between two points
  function bulbString(a, b, n, cols, sag = 0.6) {
    const ms = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, p = V3().lerpVectors(a, b, k); p.y -= Math.sin(k * Math.PI) * sag;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), MAT.glow(cols[i % cols.length])); m.position.copy(p); root.add(m); ms.push(m);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(ms.map((m) => m.position));
    root.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#1c1424' })));
    return ms;
  }
  const MULTI = ['#ff6a5a', '#ffd060', '#7ad08a', '#7ab0ff', '#ff9ad0'];

  // =========================================== 1. the far bank: a chestnut fire with an old badger
  {
    const fx = -55.4, fz = -9.5, y = gy(fx, fz);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; part(root, new THREE.SphereGeometry(0.16, 6, 4), '#6a6680', fx + Math.cos(a) * 0.5, y + 0.08, fz + Math.sin(a) * 0.5, 1, 0.6, 1, 0.008); }
    for (let i = 0; i < 3; i++) { const l = part(root, new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), '#5a3a28', fx, y + 0.12, fz, 1, 1, 1, 0.006); l.rotation.z = Math.PI / 2; l.rotation.y = i * 1.05; }
    // roasting pan on a tripod
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const s = part(root, new THREE.CylinderGeometry(0.025, 0.025, 1.4, 4), '#2a2230', fx + Math.cos(a) * 0.3, y + 0.65, fz + Math.sin(a) * 0.3, 1, 1, 1, 0.004); s.rotation.z = Math.cos(a) * 0.22; s.rotation.x = -Math.sin(a) * 0.22; }
    const pan = new THREE.Group(); pan.position.set(fx, y + 0.95, fz); root.add(pan);
    part(pan, new THREE.CylinderGeometry(0.32, 0.26, 0.08, 12), '#2a2230', 0, 0, 0, 1, 1, 1, 0.008);
    const nuts = []; for (let i = 0; i < 9; i++) nuts.push(part(pan, new THREE.SphereGeometry(0.05, 6, 4), '#6a3a20', Math.cos(i * 2.4) * 0.18 * Math.sqrt(i / 9 + 0.1), 0.06, Math.sin(i * 2.4) * 0.18 * Math.sqrt(i / 9 + 0.1), 1, 0.8, 1, 0));
    const fire = new Fire(root, V3(fx, y + 0.1, fz), 0.7, 0.8, 0.8);
    const L = addLight(V3(fx, y + 1.2, fz + 0.5), '#ff9a40', 1.7, 9, 0.7);
    pool(root, fx, fz, '#ff8a30', 6, y + 0.03); halo(root, V3(fx, y + 0.6, fz), '#ff9040', 2.4);
    W.fires = W.fires || []; W.fires.push({ x: fx, z: fz, level: 0.8, range: 5, f: fire });
    circ(fx, fz, 0.75);
    // the chestnut-roaster: a badger in a long coat, sitting on a log
    const lg = part(root, new THREE.CylinderGeometry(0.22, 0.22, 1.4, 8), '#5a3a28', fx - 1.3, y + 0.22, fz - 0.6, 1, 1, 1, 0.01); lg.rotation.z = Math.PI / 2; lg.rotation.y = 0.5;
    circ(fx - 1.3, fz - 0.6, 0.6);
    const bg = badger(root); bg.g.position.set(fx - 1.3, y - 0.25, fz - 0.6); bg.g.rotation.y = 0.9; bg.g.scale.setScalar(0.8);
    // a pile of firewood and a basket of chestnuts
    for (let i = 0; i < 6; i++) { const l = part(root, new THREE.CylinderGeometry(0.1, 0.1, 0.9, 6), '#6a4630', fx + 1.4, y + 0.12 + (i > 2 ? 0.19 : 0), fz - 0.9 + (i % 3) * 0.2 + (i > 2 ? 0.1 : 0), 1, 1, 1, 0.006); l.rotation.x = Math.PI / 2; }
    circ(fx + 1.4, fz - 0.7, 0.55);
    let roast = 0, laugh = 0;
    upd((t, dt, pl, cam) => {
      if (!near(fx, fz, 30)) return;
      fire.update(t, dt, cam); roast = Math.max(0, roast - dt); laugh = Math.max(0, laugh - dt);
      L.power = 1.5 + Math.sin(t * 9) * 0.15 + roast * 0.5;
      pan.rotation.y = Math.sin(t * 0.7) * 0.2; for (let i = 0; i < nuts.length; i++) nuts[i].position.y = 0.06 + (roast > 0 ? Math.abs(Math.sin(t * 14 + i)) * 0.08 : 0);
      if (Math.random() < dt * (3 + roast * 20)) G.glow.emit({ x: fx + (Math.random() - 0.5) * 0.4, y: y + 0.8, z: fz, vy: 1 + Math.random(), vx: (Math.random() - 0.5) * 0.4, life: 1.3, size: 0.05, col: [1, 0.7, 0.3], jitter: 2 });
      if (Math.random() < dt * 1.2) G.soft.emit({ x: fx, y: y + 1.1, z: fz, vy: 0.6, life: 3, size: 0.35, grow: 0.5, a: 0.25, col: [0.9, 0.85, 0.85] });
      const tq = Math.floor(t * 12) / 12;
      bg.arms[1].rotation.x = laugh > 0 ? -2.4 + Math.sin(tq * 14) * 0.4 : -0.9 + Math.sin(tq * 1.5) * 0.1; // holds the stick towards the pan
      bg.head.rotation.z = laugh > 0 ? Math.sin(tq * 18) * 0.15 : Math.sin(tq * 0.8) * 0.05;
    });
    act(fx + 0.4, fz + 1.2, 1.4, 'flame', (pl) => {
      roast = 2.2; laugh = 2.4; Sound.stoke(); setTimeout(() => { Sound.pop && Sound.pop(); }, 500);
      for (let i = 0; i < 26; i++) G.glow.emit({ x: fx, y: y + 1.0, z: fz, vx: (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, drag: 1.2, life: 1.2, size: 0.06, col: [1, 0.7, 0.3] });
      setTimeout(() => { pl.pose = 'eat'; pl.poseT = 0; pl.poseDur = 1.5; Sound.munch(); G.love(pl.x, 1.3, pl.z, 3); }, 900);
    }, { py: 2.0, at: V3(fx, 0, fz) });
    lanternPost(-56.8, -20); lanternPost(-56.8, 1.5); lanternPost(-53.5, -27);
  }

  // =========================================== 2. rabbits on the far bank and in the east field
  function rabbits(cx, cz, n, rad) {
    const rs = [];
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(); g.userData.npc = true; root.add(g);
      const col = i % 3 ? '#e8e0d8' : '#a8907a';
      part(g, new THREE.SphereGeometry(0.16, 8, 6), col, 0, 0.16, 0, 1, 0.9, 1.25, 0.01);
      part(g, new THREE.SphereGeometry(0.1, 8, 6), col, 0, 0.3, 0.17, 1, 1, 1, 0.01);
      for (const s of [-1, 1]) { const e = part(g, new THREE.SphereGeometry(0.035, 6, 4), col, s * 0.04, 0.45, 0.14, 1, 3.2, 1, 0.006); e.rotation.z = -s * 0.2; }
      part(g, new THREE.SphereGeometry(0.05, 6, 4), '#ffffff', 0, 0.2, -0.2, 1, 1, 1, 0);
      for (const s of [-1, 1]) part(g, new THREE.SphereGeometry(0.018, 5, 4), '#1a1418', s * 0.05, 0.33, 0.25, 1, 1, 1, 0);
      const r = { g, x: cx + (Math.random() - 0.5) * rad, z: cz + (Math.random() - 0.5) * rad, tx: 0, tz: 0, hop: 0, wait: Math.random() * 3, scare: 0 };
      r.tx = r.x; r.tz = r.z; rs.push(r);
    }
    upd((t, dt, pl) => {
      if (!near(cx, cz, 34)) return;
      for (const r of rs) {
        const dp = Math.hypot(pl.x - r.x, pl.z - r.z);
        if (dp < 2.2 && r.scare <= 0) { r.scare = 1.5; const a = Math.atan2(r.x - pl.x, r.z - pl.z); r.tx = r.x + Math.sin(a) * 3; r.tz = r.z + Math.cos(a) * 3; }
        r.scare -= dt; r.wait -= dt;
        if (r.wait <= 0 && r.scare <= 0) { r.wait = 1.5 + Math.random() * 3; r.tx = cx + (Math.random() - 0.5) * rad; r.tz = cz + (Math.random() - 0.5) * rad; }
        const dx = r.tx - r.x, dz = r.tz - r.z, d = Math.hypot(dx, dz);
        if (d > 0.1) { const sp = (r.scare > 0 ? 4 : 1.6) * dt; r.x += dx / d * Math.min(sp, d); r.z += dz / d * Math.min(sp, d); r.hop += dt * (r.scare > 0 ? 14 : 9); r.g.rotation.y = Math.atan2(dx, dz); } else r.hop = 0;
        r.g.position.set(r.x, gy(r.x, r.z) + Math.abs(Math.sin(r.hop)) * 0.22, r.z);
        r.g.children[1].position.y = 0.3 + (d < 0.1 ? Math.max(0, Math.sin(t * 3 + r.x)) * 0.03 : 0);
      }
    });
    return rs;
  }
  const westRabbits = rabbits(-55.5, -19, 4, 5);
  rabbits(52, -16, 3, 5);

  // =========================================== 3. the east end: a Christmas-tree sale
  {
    const sx = 51.5, sz = -26.5, y = gy(sx, sz);
    // a rack of cut trees leaning on a rail
    part(root, new THREE.BoxGeometry(4.2, 0.1, 0.1), '#5a3a28', sx, y + 1.3, sz - 0.6, 1, 1, 1, 0.006);
    for (const s of [-1, 1]) part(root, new THREE.BoxGeometry(0.1, 1.35, 0.1), '#5a3a28', sx + s * 2.05, y + 0.65, sz - 0.6, 1, 1, 1, 0.006);
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Group(); t.position.set(sx - 1.75 + i * 0.7, y, sz - 0.3); t.rotation.x = -0.25; root.add(t);
      const h = 1.6 + (i % 3) * 0.25;
      for (let k = 0; k < 3; k++) part(t, new THREE.ConeGeometry(0.42 - k * 0.1, h * 0.45, 7), ['#2f5a44', '#355e48', '#2a5040'][i % 3], 0, h * (0.32 + k * 0.22), 0, 1, 1, 1, 0.01);
      part(t, new THREE.ConeGeometry(0.2, 0.15, 7), '#f2f4ff', 0, h * 0.92, 0, 1, 1, 1, 0);
    }
    W.boxes.push({ x0: sx - 2.2, x1: sx + 2.2, z0: sz - 0.9, z1: sz + 0.1 });
    // the seller's little hut with a striped awning
    const hx = sx + 3.6, hz = sz + 0.4;
    part(root, new THREE.BoxGeometry(1.8, 1.1, 1.0), '#7a4a30', hx, y + 0.55, hz, 1, 1, 1, 0.012);
    part(root, new THREE.BoxGeometry(2.0, 0.08, 1.2), '#a87a50', hx, y + 1.12, hz + 0.05, 1, 1, 1, 0.006);
    for (let i = 0; i < 6; i++) { const a = part(root, new THREE.BoxGeometry(0.34, 0.05, 1.0), i % 2 ? '#f2ead8' : '#b8302a', hx - 0.85 + i * 0.34, y + 2.2, hz + 0.25, 1, 1, 1, 0.004); a.rotation.x = 0.35; }
    for (const s of [-1, 1]) part(root, new THREE.CylinderGeometry(0.04, 0.04, 1.2, 5), '#3a2a24', hx + s * 0.9, y + 1.7, hz + 0.6, 1, 1, 1, 0.004);
    W.boxes.push({ x0: hx - 1.0, x1: hx + 1.0, z0: hz - 0.55, z1: hz + 0.55 });
    // steaming cocoa mugs on the counter
    for (let i = 0; i < 3; i++) part(root, new THREE.CylinderGeometry(0.06, 0.05, 0.12, 8), ['#e8dcc8', '#c84a4a', '#5a8ac8'][i], hx - 0.5 + i * 0.4, y + 1.22, hz + 0.3, 1, 1, 1, 0.004);
    const seller = villager(root, { fur: '#c88a5a', coat: '#3a5a3a', hat: '#b8302a', ears: 'round', lantern: true, scarf: '#e8c070' });
    seller.g.position.set(hx, y, hz - 0.95); seller.g.rotation.y = 0;
    circ(hx, hz - 0.95, 0.4);
    const ms = bulbString(V3(sx - 2.1, y + 2.2, sz - 0.6), V3(hx - 0.9, y + 2.3, hz + 0.6), 16, MULTI, 0.4);
    const ms2 = bulbString(V3(hx + 0.9, y + 2.3, hz + 0.6), V3(hx + 2.8, y + 2.5, hz + 2.6), 8, MULTI, 0.3);
    addLight(V3(hx, y + 1.9, hz + 1.2), '#ffbe6a', 1.0, 8, 0.1);
    addLight(V3(sx, y + 1.8, sz + 0.8), '#ffd8a0', 0.8, 8, 0);
    pool(root, sx + 1.5, sz + 0.8, '#ffb060', 7, y + 0.03); halo(root, V3(hx, y + 1.6, hz + 0.8), '#ffc070', 2.2);
    lanternPost(hx + 2.9, hz + 2.6);
    let twinkle = 0, wave = 0;
    const bulbs = ms.concat(ms2), base = bulbs.map((m) => m.material);
    const dim = MAT.col('#3a3040');
    upd((t, dt, pl) => {
      if (!near(sx, sz, 34)) return;
      twinkle = Math.max(0, twinkle - dt); wave = Math.max(0, wave - dt);
      bulbs.forEach((m, i) => { m.material = twinkle > 0 ? (Math.sin(t * 12 + i * 1.7) > 0 ? base[i] : dim) : base[i]; });
      const tq = Math.floor(t * 12) / 12, d = Math.hypot(pl.x - hx, pl.z - (hz - 0.95));
      const ty = d < 6 ? Math.atan2(pl.x - hx, pl.z - (hz - 0.95)) : 0; let dd = ty - seller.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); seller.g.rotation.y += dd * Math.min(1, dt * 3);
      seller.arms[0].rotation.x = wave > 0 ? -2.6 : Math.sin(tq * 1.3) * 0.05; seller.arms[0].rotation.z = wave > 0 ? 0.3 + Math.sin(tq * 14) * 0.4 : 0;
      seller.body.position.y = wave > 0 ? Math.abs(Math.sin(wave * 7)) * 0.12 : 0;
      if (Math.random() < dt * 2) G.soft.emit({ x: hx - 0.1 + (Math.random() - 0.5) * 0.8, y: y + 1.35, z: hz + 0.3, vy: 0.4, life: 2, size: 0.15, grow: 0.25, a: 0.3, col: [1, 0.97, 0.92] });
    });
    act(sx, sz + 1.0, 1.5, 'sparkle', () => { twinkle = 3; wave = 2; Sound.jingle(); Sound.sparkle(); for (let i = 0; i < 40; i++) G.glow.emit({ x: sx + (Math.random() - 0.5) * 4, y: y + 1 + Math.random() * 1.5, z: sz - 0.3, vy: 0.4 + Math.random(), life: 1.4, size: 0.07, col: [1, 0.9, 0.5], jitter: 1 }); }, { py: 2.6, at: V3(sx, 0, sz) });
    act(hx, hz + 1.0, 1.1, 'cup', (pl) => { wave = 2; Sound.pour(); setTimeout(() => { pl.pose = 'eat'; pl.poseT = 0; pl.poseDur = 1.4; Sound.munch(); G.love(pl.x, 1.3, pl.z, 4); }, 500); }, { py: 2.4, at: V3(hx, 0, hz) });
  }

  // =========================================== 4. a snowman family at the east end of the north street
  {
    const fam = [[53.5, -14.5, 1.0], [55.0, -14.0, 0.8], [54.2, -13.0, 0.55]];
    const men = fam.map(([x, z, s], i) => {
      const g = new THREE.Group(); g.position.set(x, gy(x, z), z); g.rotation.y = -0.5 + i * 0.3; g.scale.setScalar(s); root.add(g);
      part(g, new THREE.SphereGeometry(0.55, 12, 8), '#f4f6ff', 0, 0.5, 0, 1, 0.92, 1, 0.012);
      part(g, new THREE.SphereGeometry(0.4, 12, 8), '#f4f6ff', 0, 1.2, 0, 1, 1, 1, 0.012);
      const hd = new THREE.Group(); hd.position.set(0, 1.75, 0); g.add(hd);
      part(hd, new THREE.SphereGeometry(0.28, 12, 8), '#f4f6ff', 0, 0, 0, 1, 1, 1, 0.012);
      const nose = part(hd, new THREE.ConeGeometry(0.05, 0.25, 6), '#e8803a', 0, 0, 0.32, 1, 1, 1, 0.004); nose.rotation.x = Math.PI / 2;
      for (const sx of [-0.09, 0.09]) part(hd, new THREE.SphereGeometry(0.035, 6, 4), '#1a1418', sx, 0.08, 0.25, 1, 1, 1, 0);
      if (i === 0) { part(hd, new THREE.CylinderGeometry(0.18, 0.18, 0.3, 10), '#2a2230', 0, 0.35, 0, 1, 1, 1, 0.008); part(hd, new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12), '#2a2230', 0, 0.2, 0, 1, 1, 1, 0.006); }
      else part(hd, new THREE.SphereGeometry(0.29, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), i === 1 ? '#c8402f' : '#4a8ac8', 0, 0.06, 0, 1, 1, 1, 0.008);
      part(g, new THREE.TorusGeometry(0.3, 0.07, 6, 14), ['#3a6a5a', '#e8c070', '#c8402f'][i], 0, 1.5, 0, 1, 1, 1, 0.008).rotation.x = Math.PI / 2;
      for (const s2 of [-1, 1]) { const a = part(g, new THREE.CylinderGeometry(0.02, 0.03, 0.7, 4), '#5a3a28', s2 * 0.6, 1.35, 0, 1, 1, 1, 0.004); a.rotation.z = s2 * 1.0; }
      for (let k = 0; k < 3; k++) part(g, new THREE.SphereGeometry(0.04, 6, 4), '#1a1418', 0, 1.0 + k * 0.17, 0.39 - Math.abs(k - 1) * 0.02, 1, 1, 1, 0);
      circ(x, z, 0.55 * s);
      return { g, hd, x, z, s };
    });
    lanternPost(56.3, -15.5);
    let dance = 0;
    upd((t, dt) => {
      if (!near(54, -14, 30)) return; dance = Math.max(0, dance - dt);
      men.forEach((m, i) => { const tq = Math.floor(t * 12) / 12; m.hd.rotation.z = dance > 0 ? Math.sin(tq * 9 + i) * 0.3 : Math.sin(tq * 0.6 + i) * 0.04; m.g.position.y = gy(m.x, m.z) + (dance > 0 ? Math.abs(Math.sin(tq * 9 + i * 1.3)) * 0.2 * m.s : 0); });
    });
    act(54.2, -12.0, 1.4, 'snowman', () => { dance = 3; Sound.giggle(); Sound.boing(); G.love(54.2, 2.2, -14, 6); for (let i = 0; i < 20; i++) G.soft.emit({ x: 54.2 + (Math.random() - 0.5) * 2, y: 1, z: -14, vy: 1.5, vx: (Math.random() - 0.5) * 2, life: 1, size: 0.15, a: 0.6, grav: 4, col: [1, 1, 1] }); }, { py: 2.6, at: V3(54.2, 0, -14) });
  }

  // =========================================== 5. carol singers in the east lane
  {
    const cx = 55.2, cz = 3.2;
    const singers = [[-0.8, 0, '#7a3a4a', '#d8b890'], [0, -0.3, '#3a4a6a', '#8a6a5a'], [0.8, 0, '#5a6a3a', '#c8c0b0']].map(([dx, dz, coat, fur], i) => {
      const v = villager(root, { fur, coat, hat: i === 1 ? 'top' : '#e8dcc0', ears: ['round', 'long', 'pointy'][i], lantern: i !== 1, scale: i === 1 ? 1.05 : 0.92 });
      v.g.position.set(cx + dx, gy(cx + dx, cz + dz), cz + dz); v.g.rotation.y = -Math.PI / 2 + dx * 0.25;
      if (i === 1) { const bk = part(v.arms[0], new THREE.BoxGeometry(0.22, 0.28, 0.04), '#7a2a2a', 0, -0.4, 0.12, 1, 1, 1, 0.006); bk.rotation.x = -0.4; }
      circ(cx + dx, cz + dz, 0.35);
      return v;
    });
    addLight(V3(cx - 1.2, 1.6, cz), '#ffbe6a', 1.0, 7, 0.25);
    pool(root, cx - 0.6, cz, '#ffa850', 4.5);
    const mel = (SONGS && SONGS.out && SONGS.out.ev) || [];
    let sing = -1, ni = 0;
    upd((t, dt, pl) => {
      if (!near(cx, cz, 30)) return;
      const tq = Math.floor(t * 12) / 12;
      singers.forEach((v, i) => {
        v.head.rotation.x = sing >= 0 ? -0.15 + Math.sin(tq * 6 + i) * 0.08 : Math.sin(tq * 0.7 + i) * 0.05;
        v.body.position.y = sing >= 0 ? Math.abs(Math.sin(tq * 4 + i)) * 0.05 : 0;
        if (i !== 1) v.arms[1].rotation.x = sing >= 0 ? -1.3 : -0.4;
      });
      if (sing < 0) return; const prev = sing; sing += dt;
      while (ni < mel.length && mel[ni].at * 0.36 < sing) { const e = mel[ni++]; if (e.n && e.at * 0.36 >= prev - 1e-6) { Sound.chime(440 * Math.pow(2, (e.n - 69) / 12), 0.06); if (ni % 2) G.tune(cx + (Math.random() - 0.5) * 1.5, 2.0, cz, 1); } }
      if (sing > 6.5 || ni >= mel.length) sing = -1;
    });
    act(cx - 1.8, cz, 1.5, 'listen', (pl) => { if (sing >= 0) return; sing = 0; ni = 0; Sound.duck(7); pl.pose = 'listen'; pl.poseT = 0; pl.poseDur = 6; pl.faceTo(cx, cz); }, { py: 2.4, at: V3(cx, 0, cz) });
    bulbString(V3(cx - 2.5, 3.2, -1.0), V3(cx + 1.8, 3.4, 6.5), 14, ['#ffd080'], 0.5);
  }

  // =========================================== 6. the back yards: a bird feeder and a washing line
  {
    // bird feeder (between the rows, west)
    const bx = -39.5, bz = -15.5, y = gy(bx, bz);
    part(root, new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6), '#5a3a28', bx, y + 0.75, bz, 1, 1, 1, 0.006);
    part(root, new THREE.BoxGeometry(0.7, 0.05, 0.7), '#7a4a30', bx, y + 1.5, bz, 1, 1, 1, 0.006);
    const rf = part(root, new THREE.ConeGeometry(0.6, 0.35, 4), '#5a3020', bx, y + 1.95, bz, 1, 1, 1, 0.008); rf.rotation.y = Math.PI / 4;
    part(root, new THREE.ConeGeometry(0.58, 0.12, 4), '#f4f6ff', bx, y + 2.12, bz, 1, 1, 1, 0).rotation.y = Math.PI / 4;
    for (const [ox, oz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) part(root, new THREE.CylinderGeometry(0.02, 0.02, 0.4, 4), '#5a3a28', bx + ox, y + 1.72, bz + oz, 1, 1, 1, 0);
    circ(bx, bz, 0.3);
    const birds = [];
    for (let i = 0; i < 5; i++) { const b = bird(root); b.g.scale.setScalar(0.9); const hx = bx + Math.cos(i * 1.3) * 3.5, hz = bz + Math.sin(i * 1.3) * 2.5; birds.push({ b, home: V3(hx, gy(hx, hz) + 2.8 + (i % 2) * 0.6, hz), seat: V3(bx + (i - 2) * 0.13, y + 1.56, bz + (i % 2 ? 0.25 : -0.25)), k: 0, tk: 0 }); }
    lanternPost(bx + 1.8, bz - 1.2);
    let feed = 0;
    upd((t, dt) => {
      if (!near(bx, bz, 28)) return; feed = Math.max(0, feed - dt);
      birds.forEach((o, i) => {
        o.tk = feed > 0 ? 1 : 0; o.k = approach(o.k, o.tk, 0.8, dt);
        const p = V3().lerpVectors(o.home, o.seat, o.k); p.y += Math.sin(o.k * Math.PI) * 1.2;
        if (o.k < 0.02) { p.x += Math.sin(t * 0.8 + i) * 1.5; p.z += Math.cos(t * 0.7 + i * 2) * 1.2; }
        o.b.g.position.copy(p); o.b.g.rotation.y = o.k > 0.98 ? Math.sin(t + i) * 0.6 : t * 0.8 + i;
        const flap = o.k > 0.02 && o.k < 0.98 || o.k < 0.02; if (o.b.wings) o.b.wings.forEach((w, s) => { w.rotation.z = flap ? (s ? -1 : 1) * Math.sin(t * 22 + i) * 0.9 : 0; });
        if (o.k > 0.98 && o.b.head) o.b.head.rotation.x = Math.max(0, Math.sin(t * 7 + i * 1.7)) * 0.7;
      });
    });
    act(bx, bz + 1.2, 1.3, 'seed', (pl) => { feed = 14; Sound.chirp(); setTimeout(() => Sound.chirp(), 400); pl.pose = 'toss'; pl.poseT = 0; pl.poseDur = 0.8; pl.faceTo(bx, bz); for (let i = 0; i < 14; i++) G.soft.emit({ x: bx, y: y + 1.6, z: bz, vx: (Math.random() - 0.5), vy: 1, vz: (Math.random() - 0.5), grav: 4, life: 0.8, size: 0.05, a: 0.9, col: [0.85, 0.7, 0.4] }); }, { py: 2.6, at: V3(bx, 0, bz) });
    // washing line with mittens, socks and a cat watching them
    const wx0 = -18.0, wx1 = -12.6, wz = -15.6, wy = gy(-15, wz);
    for (const x of [wx0, wx1]) { part(root, new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), '#5a3a28', x, wy + 1.1, wz, 1, 1, 1, 0.006); circ(x, wz, 0.2); }
    const line = new THREE.BufferGeometry().setFromPoints([V3(wx0, wy + 2.1, wz), V3((wx0 + wx1) / 2, wy + 1.9, wz), V3(wx1, wy + 2.1, wz)]); root.add(new THREE.Line(line, new THREE.LineBasicMaterial({ color: '#2a2230' })));
    const laundry = [];
    for (let i = 0; i < 7; i++) { const x = wx0 + 0.6 + i * 0.72, k = (x - wx0) / (wx1 - wx0), yy = wy + 2.1 - Math.sin(k * Math.PI) * 0.2; const g = new THREE.Group(); g.position.set(x, yy, wz); root.add(g); const c = ['#c8402f', '#e8c050', '#4a8ac8', '#f2ead8', '#7ad08a', '#c87a8a', '#8a5aa8'][i]; if (i % 2) part(g, new THREE.BoxGeometry(0.2, 0.4, 0.05), c, 0, -0.2, 0, 1, 1, 1, 0.005); else { part(g, new THREE.SphereGeometry(0.14, 8, 6), c, 0, -0.18, 0, 1, 1.3, 0.4, 0.005); part(g, new THREE.SphereGeometry(0.06, 6, 4), c, 0.12, -0.12, 0, 1, 1.3, 0.6, 0.004); } laundry.push(g); }
    const kitty = cat(root, '#3a3438'); kitty.g.position.set(-15.2, wy + 0.55, wz + 1.6); kitty.g.rotation.y = Math.PI * 0.9;
    part(root, new THREE.BoxGeometry(0.9, 0.55, 0.7), '#8a6a4a', -15.2, wy + 0.28, wz + 1.6, 1, 1, 1, 0.01); circ(-15.2, wz + 1.6, 0.55);
    lanternPost(wx1 + 0.8, wz + 1.0);
    let gust = 0, pounce = 0;
    upd((t, dt) => {
      if (!near(-6, wz, 28)) return; gust = Math.max(0, gust - dt); pounce = Math.max(0, pounce - dt);
      laundry.forEach((g, i) => { g.rotation.x = Math.sin(t * 1.6 + i * 0.7) * (0.12 + gust * 0.35) + (G.wind || 0) * 0.1; g.rotation.z = Math.sin(t * 2.3 + i) * 0.05 * (1 + gust); });
      kitty.tail.rotation.z = 0.5 + Math.sin(t * (pounce > 0 ? 9 : 2)) * 0.5;
      kitty.g.position.y = wy + 0.55 + (pounce > 0 ? Math.abs(Math.sin(pounce * Math.PI / 1.2)) * 0.6 : 0);
      if (kitty.head) kitty.head.rotation.x = -0.3 + Math.sin(t * 0.9) * 0.1;
    });
    act(-15.2, wz + 2.8, 1.3, 'cat', (pl) => { gust = 2.5; pounce = 1.2; Sound.meow(0.8); setTimeout(() => Sound.purr && Sound.purr(), 900); G.love(-15.2, 1.5, wz + 1.6, 4); Sound.poof(0.3); }, { py: 1.7, at: V3(-15.2, 0, wz + 1.6) });
  }

  // =========================================== 7. drifting glow motes and a warm lamp in every dark gap
  {
    const glowSpots = [[-55, -24], [-55, -2], [50, -32], [55, -20], [45, -12], [56, 0], [-39, -12], [-15, -13], [-40, -31], [5, -31]];
    upd((t, dt, pl) => {
      for (const [x, z] of glowSpots) {
        if (Math.abs(pl.x - x) > 22 || Math.abs(pl.z - z) > 22) continue;
        if (Math.random() < dt * 1.3) G.glow.emit({ x: x + (Math.random() - 0.5) * 8, y: 0.6 + Math.random() * 1.6, z: z + (Math.random() - 0.5) * 6, vy: 0.08, vx: (Math.random() - 0.5) * 0.2, life: 4, size: 0.06, col: [1, 0.85, 0.5], jitter: 0.5, windK: 0.3 });
      }
    });
    lanternPost(47.5, -32.5); lanternPost(57, -0.5); lanternPost(-41.5, -32.5); lanternPost(6.5, -32.5);
  }

  // =========================================== 8. neighbours out for an evening stroll, lantern in hand
  {
    const pushOut = (x, z) => {
      for (const b of W.boxes) if (x > b.x0 - 0.35 && x < b.x1 + 0.35 && z > b.z0 - 0.35 && z < b.z1 + 0.35) { const dt2 = z - (b.z0 - 0.35), db = b.z1 + 0.35 - z; z = dt2 < db ? b.z0 - 0.35 : b.z1 + 0.35; }
      for (const c of W.circles) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.35; if (d < r && d > 1e-4) { x = c.x + dx / d * r; z = c.z + dz / d * r; } }
      return [x, z];
    };
    const looks = [
      { fur: '#b89a7a', coat: '#6a3a5a', hat: '#e8dcc0', ears: 'round', lantern: true, scarf: '#e8c070' },
      { fur: '#8a7a70', coat: '#2f4a5a', hat: 'top', ears: 'long', lantern: true },
      { fur: '#d8b890', coat: '#7a5a2a', hat: '#c8402f', ears: 'pointy', lantern: true, scarf: '#3a6a5a' },
      { fur: '#e8e0d8', coat: '#4a5a3a', hat: '#4a6a9a', ears: 'round', lantern: true, scale: 0.75 },
    ];
    const paths = [[-44, 50, -0.8], [-30, 44, 1.6], [-40, 50, -32.6], [-20, 40, -31.4]];
    paths.forEach(([xa, xb, pz], i) => {
      const v = villager(root, looks[i]);
      const L = addLight(V3(0, 1.2, 0), '#ffbe6a', 0.6, 5, 0.25);
      const w = { x: lerp(xa, xb, 0.2 + i * 0.2), z: pz, dir: i % 2 ? -1 : 1, pause: 0, wave: 0, ph: i * 1.7 };
      const a = act(w.x, w.z, 1.3, 'wave', () => { w.wave = 2.2; w.pause = 3; Sound.giggle(); G.love(w.x, 1.9, w.z, 5); }, { py: 2.3 });
      upd((t, dt, pl) => {
        const dp = Math.hypot(pl.x - w.x, pl.z - w.z);
        w.wave = Math.max(0, w.wave - dt); w.pause = Math.max(0, w.pause - dt);
        if (dp < 2.4 && w.pause <= 0) w.pause = 0.6; // stop for a chat when the fox comes close
        let moving = false;
        if (w.pause <= 0) {
          const nx = w.x + w.dir * 1.05 * dt; let [px, pz2] = pushOut(nx, w.z + (pz - w.z) * Math.min(1, dt * 0.8));
          if (Math.abs(px - nx) > 0.5) { w.dir *= -1; } else { w.x = px; w.z = pz2; moving = true; }
          if (w.x > xb) w.dir = -1; if (w.x < xa) w.dir = 1;
        }
        const tq = Math.floor(t * 12) / 12;
        const ty = dp < 4 && !moving ? Math.atan2(pl.x - w.x, pl.z - w.z) : (w.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        let dd = ty - v.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); v.g.rotation.y += dd * Math.min(1, dt * 5);
        if (moving) w.ph += dt * 6;
        v.g.position.set(w.x, gy(w.x, w.z), w.z);
        v.body.position.y = moving ? Math.abs(Math.sin(w.ph)) * 0.05 : 0;
        v.legs.forEach((l, k) => { l.rotation.x = moving ? Math.sin(Math.floor(w.ph * 2) / 2 + k * Math.PI) * 0.5 : 0; });
        v.arms[0].rotation.x = w.wave > 0 ? -2.6 : moving ? -Math.sin(w.ph) * 0.3 : 0; v.arms[0].rotation.z = w.wave > 0 ? 0.3 + Math.sin(tq * 14) * 0.4 : 0;
        if (v.lantern) v.lantern.rotation.x = Math.sin(w.ph * 2) * 0.15;
        a.pos.set(w.x, 0, w.z); a.at = a.pos;
        L.pos.set(w.x + Math.sin(v.g.rotation.y + 0.6) * 0.3, gy(w.x, w.z) + 0.9, w.z + Math.cos(v.g.rotation.y + 0.6) * 0.3);
      });
    });
  }

  // =========================================== 9. knock on any front door: someone opens up and says hello
  {
    const doors = (W.townDoors || []).filter((d) => !d.enter && !d.quest);
    const greeters = [
      villager(root, { fur: '#c8a888', coat: '#8a4a3a', hat: null, ears: 'round', scarf: '#e8c070' }),
      villager(root, { fur: '#9a8a80', coat: '#3a5a7a', hat: '#e8dcc0', ears: 'long' }),
      villager(root, { fur: '#e0d0c0', coat: '#5a7a4a', hat: null, ears: 'pointy', scale: 0.7 }),
    ];
    greeters.forEach((v) => { v.g.visible = false; });
    let cur = null;
    const L = addLight(V3(0, -50, 0), '#ffc078', 0, 7, 0.1);
    doors.forEach((d, i) => {
      const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw);
      d.cool = 0;
      act(d.pos.x + fx * 0.4, d.pos.z + fz * 0.4, 1.2, 'knock', (pl) => {
        if (cur || d.cool > 0) return;
        pl.pose = 'knock'; pl.poseT = 0; pl.faceTo(d.pos.x, d.pos.z); Sound.knock(3);
        cur = { d, v: greeters[i % greeters.length], t: -0.9, fx, fz, gift: Math.random() < 0.5 };
      }, { py: 2.4, when: () => !cur && d.cool <= 0 });
    });
    upd((t, dt, pl) => {
      for (const d of doors) d.cool = Math.max(0, d.cool - dt);
      if (!cur) return;
      const c = cur, v = c.v; c.t += dt;
      if (c.t < 0) return;
      const out = c.t < 0.5 ? c.t / 0.5 : c.t < 3.6 ? 1 : Math.max(0, 1 - (c.t - 3.6) / 0.5);
      if (c.t - dt < 0) { Sound.latch && Sound.latch(); v.g.visible = true; }
      v.g.position.set(c.d.pos.x - c.fx * (0.75 - out * 0.85), gy(c.d.pos.x, c.d.pos.z), c.d.pos.z - c.fz * (0.75 - out * 0.85));
      v.g.rotation.y = c.d.yaw;
      L.pos.set(c.d.pos.x + c.fx * 0.6, 1.4, c.d.pos.z + c.fz * 0.6); L.power = out * 1.3;
      const tq = Math.floor(t * 12) / 12;
      v.arms[0].rotation.x = c.t > 0.5 && c.t < 2.2 ? -2.6 : c.t > 2.2 && c.t < 3.2 && c.gift ? -1.3 : 0; v.arms[0].rotation.z = c.t > 0.5 && c.t < 2.2 ? 0.3 + Math.sin(tq * 14) * 0.4 : 0;
      v.head.rotation.z = Math.sin(tq * 3) * 0.1;
      if (c.t > 0.6 && c.t - dt <= 0.6) { Sound.giggle(); G.love(v.g.position.x, 1.8, v.g.position.z, 5); }
      if (c.gift && c.t > 2.4 && c.t - dt <= 2.4) { pl.pose = 'eat'; pl.poseT = 0; pl.poseDur = 1.5; Sound.munch(); G.love(pl.x, 1.3, pl.z, 3); }
      if (!c.gift && c.t > 2.4 && c.t - dt <= 2.4) { Sound.jingle(); for (let k = 0; k < 24; k++) G.glow.emit({ x: v.g.position.x, y: 1.4, z: v.g.position.z, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 2, drag: 1.4, life: 1.2, size: 0.06, col: [1, 0.85, 0.5] }); }
      if (c.t > 4.1) { v.g.visible = false; L.power = 0; c.d.cool = 25; cur = null; Sound.latch && Sound.latch(); }
    });
  }

  // =========================================== 10. a snowball target in the east field
  {
    const tx = 48.5, tz = -15.4, y = gy(tx, tz); // open snow between the houses, clear of every wall
    const board = new THREE.Group(); board.position.set(tx, y + 1.3, tz); root.add(board);
    for (const s2 of [-1, 1]) part(root, new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6), '#5a3a28', tx + s2 * 0.5, y + 0.7, tz - 0.05, 1, 1, 1, 0.006);
    const rings = ['#f2ead8', '#c8402f', '#f2ead8', '#c8402f'].map((c, i) => { const m = part(board, new THREE.CylinderGeometry(0.62 - i * 0.15, 0.62 - i * 0.15, 0.05 + i * 0.01, 20), c, 0, 0, 0, 1, 1, 1, i ? 0 : 0.012); m.rotation.x = Math.PI / 2; return m; });
    const starL = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), MAT.col('#8a7a50')); starL.scale.z = 0.3; starL.position.set(0, 0.95, 0); board.add(starL);
    const starOn = MAT.glow('#ffe48a'), starOff = starL.material;
    circ(tx, tz, 0.6);
    const ball = part(root, new THREE.SphereGeometry(0.11, 8, 6), '#ffffff', 0, -10, 0, 1, 1, 1, 0.006);
    let fly = -1, hits = 0, wob = 0, from = V3(), glowT = 0;
    const tL = addLight(V3(tx, y + 2.2, tz + 0.8), '#ffe0a0', 0, 6);
    upd((t, dt, pl) => {
      wob = Math.max(0, wob - dt); glowT = Math.max(0, glowT - dt);
      board.rotation.x = Math.sin(wob * 25) * wob * 0.25;
      starL.rotation.y = t; starL.material = glowT > 0 ? starOn : starOff; tL.power = glowT > 0 ? 1.2 : 0;
      if (fly < 0) return; fly += dt; const k = Math.min(1, fly / 0.55);
      ball.position.set(lerp(from.x, tx + (Math.random() - 0.5) * 0.02, k), lerp(from.y, y + 1.3, k) + Math.sin(k * Math.PI) * 1.0, lerp(from.z, tz + 0.06, k));
      if (k >= 1) {
        fly = -1; ball.position.y = -10; wob = 0.6; hits++; Sound.poof(0.6); Sound.thump();
        for (let i = 0; i < 18; i++) G.soft.emit({ x: tx, y: y + 1.3, z: tz + 0.1, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 2, vz: Math.random() * 1.5, grav: 5, life: 0.8, size: 0.09, a: 0.9, col: [1, 1, 1] });
        if (hits % 3 === 0) { glowT = 6; Sound.churchBell && Sound.churchBell(0.25); Sound.sparkle(); G.love(tx, y + 2.2, tz, 8); for (let i = 0; i < 50; i++) G.glow.emit({ x: tx, y: y + 2.2, z: tz, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 3, drag: 1.2, life: 1.6, size: 0.07, col: [[1, 0.5, 0.4], [1, 0.9, 0.4], [0.5, 0.9, 0.6], [0.5, 0.7, 1]][i % 4] }); }
      }
    });
    act(tx, tz + 3.6, 1.4, 'snowball', (pl) => { if (fly >= 0) return; pl.pose = 'toss'; pl.poseT = 0; pl.poseDur = 0.7; pl.faceTo(tx, tz); from.set(pl.x, gy(pl.x, pl.z) + 1.0, pl.z); setTimeout(() => { fly = 0; Sound.poof(0.3); }, 180); }, { py: 2.0, at: V3(tx, 0, tz) });
    // a little pile of ready-made snowballs
    for (let i = 0; i < 6; i++) part(root, new THREE.SphereGeometry(0.12, 8, 6), '#f4f6ff', tx + 1.2 + (i % 3) * 0.2, gy(tx + 1.2, tz + 3.6) + 0.1 + (i > 2 ? 0.16 : 0), tz + 3.6 + (i > 2 ? 0 : 0.1) - (i % 3) * 0.05, 1, 1, 1, 0.006);
  }

  // =========================================== 11. icicle chimes on the far bank
  {
    const cx = -57.6, cz = -14.0, y = gy(cx, cz);
    for (const s2 of [-1, 1]) part(root, new THREE.CylinderGeometry(0.06, 0.07, 2.2, 6), '#5a3a28', cx, y + 1.1, cz + s2 * 1.4, 1, 1, 1, 0.008);
    part(root, new THREE.BoxGeometry(0.14, 0.14, 3.1), '#5a3a28', cx, y + 2.2, cz, 1, 1, 1, 0.008);
    part(root, new THREE.BoxGeometry(0.3, 0.12, 3.2), '#f4f6ff', cx, y + 2.33, cz, 1, 1, 1, 0);
    const notes = [72, 74, 76, 79, 81, 84, 86, 88], ice = [];
    notes.forEach((n, i) => {
      const g = new THREE.Group(); g.position.set(cx, y + 2.15, cz - 1.15 + i * 0.33); root.add(g);
      const len = 1.1 - i * 0.08;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.06, len, 6), new THREE.MeshLambertMaterial({ color: '#cfe4ff', emissive: '#203048' })); m.rotation.x = Math.PI; m.position.y = -len / 2; g.add(m);
      ice.push({ g, m, n, sw: 0 });
    });
    circ(cx, cz - 1.4, 0.25); circ(cx, cz + 1.4, 0.25); W.boxes.push({ x0: cx - 0.2, x1: cx + 0.2, z0: cz - 1.4, z1: cz + 1.4 });
    let play = -1;
    upd((t, dt) => {
      for (const c of ice) { c.sw = Math.max(0, c.sw - dt); c.g.rotation.x = Math.sin(c.sw * 18) * c.sw * 0.3 + Math.sin(t * 0.9 + c.n) * 0.02; c.m.material.emissive.setRGB(0.12 + c.sw * 0.6, 0.19 + c.sw * 0.55, 0.28 + c.sw * 0.4); }
      if (play < 0) return; const prev = play; play += dt;
      ice.forEach((c, i) => { const at = i * 0.16 + (i > 3 ? 0.05 : 0); if (play >= at && prev < at) { c.sw = 1; Sound.chime(440 * Math.pow(2, (c.n - 69) / 12), 0.07); G.glow.emit({ x: cx, y: y + 1.5 - i * 0.02, z: c.g.position.z, vy: 0.4, life: 1, size: 0.07, col: [0.75, 0.88, 1] }); } });
      if (play > 2) play = -1;
    });
    act(cx + 1.3, cz, 1.4, 'note', (pl) => { if (play >= 0) return; play = 0; pl.pose = 'push'; pl.poseT = 0; pl.poseDur = 1.2; pl.faceTo(cx, cz); }, { py: 2.6, at: V3(cx, 0, cz) });
  }
  void westRabbits;
}

function approach(a, b, rate, dt) { return a + (b - a) * Math.min(1, rate * dt * 4); }
function lerp(a, b, k) { return a + (b - a) * k; }
