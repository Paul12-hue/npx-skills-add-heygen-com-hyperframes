// The world beyond the lanes: forest all around, an east valley with a frozen lake,
// skaters, a farm and a windmill, a little steam train, lantern paths into the woods,
// far-off village lights, mountains and the northern lights.
// Plus the cosy nook: sit on the blanket bench and the camera drifts through slow,
// peaceful shots of the village and the valley, like a fireside film.
import * as THREE from '../vendor/three.module.min.js';
import { T } from './tex.js';
import { V3, MAT, Fire, halo, pool } from './build.js';
import { part, villager, cat, owl } from './chars.js';

export function buildOutskirts({ W, G, root, addLight, act, circ, groundY }) {
  const upd = (f) => W.upd.push(f);
  const R = rngLocal(4242);
  const inWalk = (x, z, m = 0) => x > -60 - m && x < 59 + m && z > -38 - m && z < 10 + m;
  const inMain = (x, z) => x > -94 && x < 94 && z > -63 && z < 35;
  // hills grow gently the further you get from the village
  const farY = (x, z) => {
    const d = Math.max(0, Math.max(-62 - x, x - 126, -60 - z, z - 70));
    return groundY(x, z) + d * 0.05 * (1 + Math.sin(x * 0.05) * Math.cos(z * 0.04)) * 3;
  };
  const LAKE = { x: 101, z: -6, rx: 12, rz: 17 };
  const inLake = (x, z, m = 0) => ((x - LAKE.x) / (LAKE.rx + m)) ** 2 + ((z - LAKE.z) / (LAKE.rz + m)) ** 2 < 1;
  const TRACK_X = 119;

  // ------------------------------------------------------------- the land beyond the main ground
  {
    const geo = new THREE.PlaneGeometry(440, 420, 110, 105); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -20);
    const p = geo.attributes.position, cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, inMain(x, z) ? farY(x, z) - 0.6 : farY(x, z) - 0.04);
      const k = 0.92 + 0.08 * Math.sin(x * 0.13 + z * 0.07);
      cols[i * 3] = k * 0.97; cols[i * 3 + 1] = k * 0.98; cols[i * 3 + 2] = k * 1.02;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 5, p.getZ(i) / 5);
    root.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: T.snow(), vertexColors: true })));
  }

  // ------------------------------------------------------------- a forest all around (instanced, cheap)
  {
    const tiers = [], snows = [];
    for (let k = 0; k < 3; k++) {
      const c = new THREE.ConeGeometry(0.42 - k * 0.1, 0.42, 7); c.translate(0, 0.32 + k * 0.22, 0); tiers.push(c);
      const sn = new THREE.ConeGeometry(0.3 - k * 0.08, 0.14, 7); sn.translate(0, 0.5 + k * 0.22, 0); snows.push(sn);
    }
    const trunk = new THREE.CylinderGeometry(0.04, 0.06, 0.2, 5); trunk.translate(0, 0.1, 0);
    const needle = mergeGeos(tiers), snowG = mergeGeos(snows);
    const spots = [];
    let tries = 0;
    while (spots.length < 1300 && tries++ < 30000) {
      const x = -185 + R() * 370, z = -175 + R() * 270;
      if (inWalk(x, z, 4)) continue;
      if (inLake(x, z, 3)) continue;
      if (Math.abs(x - TRACK_X) < 4.5) continue;
      if (x > 57 && x < 92 && z > -28 && z < 20) continue; // keep the view over the valley open
      if (Math.hypot(x - 86, z - 26) < 12 || Math.hypot(x - 77, z + 34) < 8 || Math.hypot(x + 80, z + 8) < 11) continue; // farm, windmill, woodcutter
      if (Math.abs(z - 2) < 2.2 && x < -60 && x > -120) continue; // the lantern path west
      // denser near the edge of the lanes, clumped by noise
      const edge = Math.max(0, Math.min(1, (Math.max(-60 - x, x - 59, -38 - z, z - 10)) / 40));
      if (R() > 0.55 + 0.45 * Math.sin(x * 0.09) * Math.cos(z * 0.11) - edge * 0.2) continue;
      spots.push([x, z, 5 + R() * 6]);
    }
    const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, spots.length); root.add(m); return m; };
    const mN = mk(needle, MAT.lam(T.needles('#2c4a40', 3))), mS = mk(snowG, MAT.snow()), mT = mk(trunk, MAT.lam(T.bark()));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const tint = new THREE.Color();
    spots.forEach(([x, z, h], i) => {
      e.set((R() - 0.5) * 0.06, R() * 6.28, (R() - 0.5) * 0.06); q.setFromEuler(e);
      m4.compose(V3(x, farY(x, z) - 0.1, z), q, V3(h * (0.8 + R() * 0.3), h, h * (0.8 + R() * 0.3)));
      mN.setMatrixAt(i, m4); mS.setMatrixAt(i, m4); mT.setMatrixAt(i, m4);
      tint.setHSL(0.42 + R() * 0.06, 0.25 + R() * 0.15, 0.55 + R() * 0.25); mN.setColorAt(i, tint);
    });
    mN.instanceMatrix.needsUpdate = mS.instanceMatrix.needsUpdate = mT.instanceMatrix.needsUpdate = true;
    if (mN.instanceColor) mN.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------- mountains and the night sky
  {
    const band = (r, hMin, hMax, col, top, seed, y0) => {
      const n = 160, pos = [], colA = [], idx = [];
      const c1 = new THREE.Color(col), c2 = new THREE.Color(top);
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2, nz = Math.sin(a * 7 + seed) * 0.5 + Math.sin(a * 17 + seed * 2) * 0.3 + Math.sin(a * 31 + seed * 3) * 0.2;
        const h = hMin + (hMax - hMin) * (0.5 + nz * 0.5);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        pos.push(x, y0, z, x, y0 + h, z);
        colA.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
        if (i < n) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: true })); m.renderOrder = -8; root.add(m);
    };
    band(192, 30, 70, '#2a2a4e', '#9aa4d8', 1.3, -20);
    band(175, 18, 42, '#24223f', '#7880b8', 4.1, -20);
    // far-off village lights on the northern slopes
    const lights = new THREE.Group(); root.add(lights);
    const gm = new THREE.MeshBasicMaterial({ color: '#ffcf80', fog: false });
    for (const [cx, cz, n] of [[-60, -160, 22], [40, -165, 16], [150, -95, 12], [-150, -70, 14], [140, 80, 10]]) {
      const cy = 6 + Math.abs(cx) * 0.06;
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), gm); m.position.set(cx + (R() - 0.5) * 26, cy + R() * 9, cz + (R() - 0.5) * 10); m.lookAt(0, cy, 0); lights.add(m); }
      const h = halo(root, V3(cx, cy + 4, cz), '#ffb860', 30); h.material = h.material.clone(); h.material.fog = false; h.material.opacity = 0.35;
    }
    // northern lights: soft moving curtains
    const auroraMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { time: { value: 0 }, amt: { value: 0.6 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float time; uniform float amt; varying vec2 vUv;
        void main(){
          float x = vUv.x * 12.0, t = time * 0.12;
          float curtain = 0.55 + 0.45 * sin(x * 1.7 + t * 3.0 + sin(x * 0.6 - t) * 2.0);
          float rays = 0.6 + 0.4 * sin(x * 23.0 + sin(x * 3.1 + t * 4.0) * 3.0);
          float fade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y)) * smoothstep(0.0, 0.1, vUv.x) * (1.0 - smoothstep(0.9, 1.0, vUv.x));
          vec3 col = mix(vec3(0.25, 0.95, 0.6), vec3(0.6, 0.35, 0.95), smoothstep(0.35, 0.9, vUv.y));
          gl_FragColor = vec4(col * curtain * rays * fade * amt * 0.55, 1.0);
        }`,
    });
    const auroras = [];
    for (const [a0, a1, y, r] of [[-2.2, -0.9, 62, 165], [-1.3, 0.2, 75, 170]]) {
      const n = 40, pos = [], uvs = [], idx = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, rr = r + Math.sin(i * 0.4) * 8; pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr, Math.cos(a) * rr, y + 45, Math.sin(a) * rr); uvs.push(i / n, 0, i / n, 1); if (i < n) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, auroraMat); m.renderOrder = -7; root.add(m); auroras.push(m);
    }
    upd((t, dt) => { auroraMat.uniforms.time.value = t; auroraMat.uniforms.amt.value = approach(auroraMat.uniforms.amt.value, G.cozy ? 1.0 : 0.55 + 0.25 * Math.sin(t * 0.05), dt * 0.3); });
    // shooting stars now and then, more often while you sit and watch
    const star = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.25), new THREE.MeshBasicMaterial({ color: '#fff4d8', transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    star.renderOrder = -6; root.add(star);
    let st = -1, next = 14, sa = V3(), sb = V3();
    upd((t, dt, pl, cam) => {
      next -= dt * (G.cozy ? 2.2 : 1);
      if (st < 0 && next <= 0) { next = 10 + Math.random() * 14; st = 0; const a = Math.random() * 6.28; sa.set(Math.cos(a) * 150, 85 + Math.random() * 25, Math.sin(a) * 150); sb.copy(sa).add(V3(-Math.sin(a) * 60, -22, Math.cos(a) * 60)); }
      if (st < 0) return; st += dt; const k = st / 1.1;
      star.position.lerpVectors(sa, sb, k); star.lookAt(cam.position); star.rotation.z = Math.atan2(sb.y - sa.y, 1) * 0.4;
      star.material.opacity = Math.sin(Math.min(1, k) * Math.PI) * 0.9;
      if (k >= 1) { st = -1; star.material.opacity = 0; }
    });
  }

  // ------------------------------------------------------------- the frozen lake, skaters and a warming fire
  {
    const ly = farY(LAKE.x, LAKE.z) + 0.05;
    const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 48), MAT.lam(T.ice(), '#d8e4ff')); lake.scale.set(LAKE.rx, LAKE.rz, 1); lake.rotation.x = -Math.PI / 2; lake.position.set(LAKE.x, ly, LAKE.z); root.add(lake);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 4, 48), MAT.snow()); rim.scale.set(LAKE.rx, LAKE.rz, 6); rim.rotation.x = -Math.PI / 2; rim.position.set(LAKE.x, ly + 0.02, LAKE.z); root.add(rim);
    // skaters gliding in loops, one pulling a little sled
    const looks = [['#b8302a', '#d8b890'], ['#3a5a8a', '#8a7a70'], ['#5a7a3a', '#e8e0d8'], ['#8a4a7a', '#c8a888'], ['#c8a040', '#a8907a'], ['#3a6a6a', '#d0c0b0']];
    const skaters = looks.map(([coat, fur], i) => {
      const v = villager(root, { coat, fur, hat: i % 2 ? '#e8dcc0' : '#c8402f', ears: ['round', 'long', 'pointy'][i % 3], scale: i > 3 ? 0.7 : 0.9, scarf: ['#e8c070', '#c8402f', '#3a6a5a'][i % 3] });
      return { v, r: 0.35 + (i % 3) * 0.18, sp: (0.12 + R() * 0.08) * (i % 2 ? 1 : -1), ph: R() * 6.28, wob: R() * 6 };
    });
    upd((t, dt) => {
      for (const s of skaters) {
        s.ph += s.sp * dt;
        const x = LAKE.x + Math.cos(s.ph) * LAKE.rx * s.r * 1.6, z = LAKE.z + Math.sin(s.ph) * LAKE.rz * s.r * 1.4;
        const tx = -Math.sin(s.ph) * Math.sign(s.sp), tz = Math.cos(s.ph) * Math.sign(s.sp);
        s.v.g.position.set(x, ly, z); s.v.g.rotation.y = Math.atan2(tx, tz);
        const tq = Math.floor(t * 12) / 12, push = Math.sin(tq * 2.2 + s.wob);
        s.v.body.rotation.z = push * 0.12; s.v.legs[0].rotation.x = push * 0.5; s.v.legs[1].rotation.x = -push * 0.5;
        s.v.arms[0].rotation.z = 0.5 + push * 0.2; s.v.arms[1].rotation.z = -0.5 + push * 0.2;
      }
    });
    // a fire on the shore with benches and a hut serving hot drinks
    const fx = LAKE.x - LAKE.rx - 3.5, fz = LAKE.z + 4, fy = farY(fx, fz);
    const fire = new Fire(root, V3(fx, fy + 0.1, fz), 1.1, 1.3, 1);
    upd((t, dt, pl, cam) => { fire.update(t, dt, cam); if (Math.random() < dt * 5) G.glow.emit({ x: fx + (Math.random() - 0.5) * 0.5, y: fy + 1, z: fz, vy: 1.4, life: 1.6, size: 0.08, col: [1, 0.7, 0.3], jitter: 2 }); if (Math.random() < dt * 1.5) G.soft.emit({ x: fx, y: fy + 1.6, z: fz, vy: 0.8, life: 4, size: 0.7, grow: 1, a: 0.25, col: [0.8, 0.78, 0.85] }); });
    pool(root, fx, fz, '#ff9040', 9, fy + 0.05); halo(root, V3(fx, fy + 1, fz), '#ff9a50', 5);
    addLight(V3(fx, fy + 1.5, fz), '#ff9a40', 2.2, 14, 0.6);
    for (const a of [0.5, 2.6, 4.4]) { const lg = part(root, new THREE.CylinderGeometry(0.25, 0.25, 1.8, 8), '#5a3a28', fx + Math.cos(a) * 2.2, fy + 0.25, fz + Math.sin(a) * 2.2, 1, 1, 1, 0.01); lg.rotation.z = Math.PI / 2; lg.rotation.y = -a; }
    // two friends warming their paws
    for (const [a, coat] of [[0.5, '#6a3a5a'], [4.4, '#3a5a3a']]) { const v = villager(root, { coat, fur: '#c8a888', hat: '#e8dcc0', ears: 'round' }); v.g.position.set(fx + Math.cos(a) * 2.2, fy + 0.2, fz + Math.sin(a) * 2.2); v.g.rotation.y = Math.atan2(fx - v.g.position.x, fz - v.g.position.z); v.legs.forEach((l) => { l.rotation.x = -1.3; }); v.arms.forEach((ar) => { ar.rotation.x = -1.2; }); }
    hut(fx - 4, fz - 6, 0.9, '#7a3a2a');
    // a string of lights around the shore
    const ring = [];
    for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI * 2; ring.push(V3(LAKE.x + Math.cos(a) * (LAKE.rx + 1.6), 0, LAKE.z + Math.sin(a) * (LAKE.rz + 1.6))); }
    for (let i = 0; i < ring.length; i += 2) { const p0 = ring[i]; const y = farY(p0.x, p0.z); part(root, new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), '#3a2a24', p0.x, y + 1.1, p0.z, 1, 1, 1, 0); p0.y = y + 2.1; }
    const bm = ['#ffd080', '#ff7a6a', '#8ad09a', '#8ab0ff'].map((c) => new THREE.MeshBasicMaterial({ color: c, fog: false }));
    for (let i = 0; i < ring.length - 2; i += 2) { const a = ring[i], b = ring[i + 2]; for (let k = 0; k < 6; k++) { const f = k / 6, m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 3), bm[(i + k) % 4]); m.position.lerpVectors(a, b, f); m.position.y -= Math.sin(f * Math.PI) * 0.4; root.add(m); } }
  }

  // ------------------------------------------------------------- huts, farm, windmill, woodcutter
  function hut(x, z, s, roofCol, lit = true, ry = 0) {
    const y = farY(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); root.add(g);
    part(g, new THREE.BoxGeometry(4, 2.6, 3.4), '#7a5038', 0, 1.3, 0, 1, 1, 1, 0.02);
    for (const sd of [-1, 1]) { const r = part(g, new THREE.BoxGeometry(4.6, 0.25, 2.4), roofCol, 0, 3.1, sd * 0.95, 1, 1, 1, 0.015); r.rotation.x = sd * 0.62; const sn = part(g, new THREE.BoxGeometry(4.7, 0.15, 2.4), '#f4f6ff', 0, 3.25, sd * 0.98, 1, 1, 1, 0); sn.rotation.x = sd * 0.62; }
    const gab = new THREE.Shape(); gab.moveTo(-1.7, 0); gab.lineTo(1.7, 0); gab.lineTo(0, 1.25); gab.lineTo(-1.7, 0);
    for (const sx of [-2, 2]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(gab), MAT.col('#7a5038')); m.position.set(sx, 2.6, 0); m.rotation.y = Math.PI / 2; g.add(m); }
    part(g, new THREE.BoxGeometry(0.45, 1.4, 0.45), '#6a4a4a', 1.2, 3.6, -0.6, 1, 1, 1, 0.01);
    const winMat = new THREE.MeshBasicMaterial({ color: lit ? '#ffc870' : '#2a2840' });
    for (const wx of [-1.1, 1.1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), winMat); w.position.set(wx, 1.5, 1.71); g.add(w); part(g, new THREE.BoxGeometry(0.9, 0.08, 0.1), '#e8dcc0', wx, 1.1, 1.74, 1, 1, 1, 0); }
    part(g, new THREE.BoxGeometry(0.8, 1.6, 0.08), '#4a2a1e', 0, 0.8, 1.72, 1, 1, 1, 0.006);
    if (lit) { halo(root, V3(x, y + 1.5 * s, z + 2 * s), '#ffc070', 4 * s); addLight(V3(x, y + 1.6 * s, z + 2.6 * s), '#ffbe6a', 1.0, 9, 0.1); pool(root, x, z + 3 * s, '#ffa850', 5 * s, y + 0.05); }
    const chim = V3(x + 1.2 * s, y + 4.4 * s, z - 0.6 * s);
    W.chimneys.push({ pos: chim, amt: 0.6, far: true });
    return g;
  }
  // the farm with a barn, a fenced paddock and two sleepy horses
  {
    const fx = 86, fz = 26;
    hut(fx, fz, 1.15, '#8a2a2a', true, -0.3);
    const by = farY(fx + 9, fz + 2), barn = new THREE.Group(); barn.position.set(fx + 9, by, fz + 2); barn.rotation.y = -0.2; root.add(barn);
    part(barn, new THREE.BoxGeometry(6, 4, 5), '#9a3a2a', 0, 2, 0, 1, 1, 1, 0.02);
    for (const sd of [-1, 1]) { const r = part(barn, new THREE.BoxGeometry(6.6, 0.25, 3.4), '#f4f6ff', 0, 4.9, sd * 1.35, 1, 1, 1, 0.012); r.rotation.x = sd * 0.65; }
    part(barn, new THREE.BoxGeometry(2.2, 2.6, 0.1), '#e8dcc0', 0, 1.3, 2.52, 1, 1, 1, 0.006);
    part(barn, new THREE.BoxGeometry(2.4, 0.12, 0.12), '#5a2a1e', 0, 1.3, 2.6, 1, 1, 1, 0).rotation.z = 0.83;
    const lantern = halo(root, V3(fx + 9.4, by + 3.2, fz + 4.8), '#ffc070', 2.4); void lantern; addLight(V3(fx + 9.4, by + 3, fz + 5.4), '#ffbe6a', 0.8, 8);
    for (let i = 0; i < 9; i++) { const x = fx - 6 + i * 1.6, z = fz + 9, y = farY(x, z); part(root, new THREE.BoxGeometry(0.12, 1.1, 0.12), '#5a3a28', x, y + 0.55, z, 1, 1, 1, 0.004); if (i < 8) part(root, new THREE.BoxGeometry(1.6, 0.1, 0.06), '#5a3a28', x + 0.8, y + 0.85, z, 1, 1, 1, 0); }
    // horses in blankets, nodding
    const horses = [[fx - 2, fz + 6, 0.6, '#6a4630'], [fx + 2.5, fz + 6.5, -0.4, '#e8e0d0']].map(([x, z, ry, c]) => {
      const g = new THREE.Group(); g.position.set(x, farY(x, z), z); g.rotation.y = ry; root.add(g);
      part(g, new THREE.CapsuleGeometry(0.42, 1.2, 4, 8), c, 0, 1.25, 0, 1, 1, 1, 0.015).rotation.z = Math.PI / 2;
      part(g, new THREE.BoxGeometry(1.0, 0.7, 0.9), '#b8302a', 0, 1.45, 0, 1, 1, 1, 0.008);
      for (const [lx, lz] of [[-0.6, -0.25], [-0.6, 0.25], [0.6, -0.25], [0.6, 0.25]]) part(g, new THREE.CylinderGeometry(0.09, 0.08, 1.0, 6), c, lx, 0.5, lz, 1, 1, 1, 0.006);
      const neck = new THREE.Group(); neck.position.set(0.8, 1.45, 0); g.add(neck);
      part(neck, new THREE.CapsuleGeometry(0.2, 0.6, 4, 8), c, 0.2, 0.35, 0, 1, 1, 1, 0.012).rotation.z = -0.6;
      part(neck, new THREE.CapsuleGeometry(0.17, 0.4, 4, 8), c, 0.55, 0.62, 0, 1, 1, 1, 0.012).rotation.z = -1.4;
      return neck;
    });
    upd((t) => { horses.forEach((n, i) => { n.rotation.z = -0.15 - Math.max(0, Math.sin(t * 0.4 + i * 2)) * 0.6; }); });
  }
  // a windmill on the rise, sails turning slowly
  {
    const mx = 77, mz = -34, my = farY(mx, mz);
    const g = new THREE.Group(); g.position.set(mx, my, mz); g.rotation.y = -1.2; root.add(g);
    part(g, new THREE.CylinderGeometry(1.4, 2.1, 7, 10), '#e8dcc8', 0, 3.5, 0, 1, 1, 1, 0.02);
    part(g, new THREE.ConeGeometry(1.8, 2, 10), '#5a3a2a', 0, 8, 0, 1, 1, 1, 0.015); part(g, new THREE.ConeGeometry(1.5, 1, 10), '#f4f6ff', 0, 8.6, 0, 1, 1, 1, 0);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshBasicMaterial({ color: '#ffc870' })); w.position.set(0, 4, 1.75); g.add(w);
    part(g, new THREE.BoxGeometry(0.9, 1.6, 0.1), '#4a2a1e', 0, 0.8, 2.08, 1, 1, 1, 0.006);
    const sails = new THREE.Group(); sails.position.set(0, 6.6, 1.9); g.add(sails);
    for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; sails.add(arm); part(arm, new THREE.BoxGeometry(0.15, 5, 0.1), '#5a3a28', 0, 2.5, 0, 1, 1, 1, 0.006); part(arm, new THREE.BoxGeometry(0.9, 3.6, 0.04), '#f2ead8', 0.5, 3, 0.03, 1, 1, 1, 0.006); }
    halo(root, V3(mx, my + 4, mz), '#ffc070', 3); addLight(V3(mx + 1.5, my + 3, mz + 1), '#ffbe6a', 0.7, 8);
    upd((t, dt) => { sails.rotation.z -= dt * 0.35; });
  }
  // the woodcutter's cabin in the western woods, at the end of a lantern path
  {
    hut(-82, -8, 1.0, '#3a4a3a', true, Math.PI / 2 - 0.2);
    for (let x = -64; x > -80; x -= 3.2) { const z = 2 + Math.sin(x * 0.4) * 0.8, y = farY(x, z); part(root, new THREE.CylinderGeometry(0.05, 0.06, 1.6, 5), '#3a2a24', x, y + 0.8, z, 1, 1, 1, 0); const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), new THREE.MeshBasicMaterial({ color: '#ffd080' })); l.position.set(x, y + 1.7, z); root.add(l); halo(root, V3(x, y + 1.7, z), '#ffb860', 1.6); pool(root, x, z, '#ffa850', 3, y + 0.04); }
    addLight(V3(-70, farY(-70, 2) + 1.8, 2), '#ffbe6a', 0.8, 8);
    // a deer family grazing at the forest edge
    for (const [x, z, s] of [[-72, -22, 1], [-74, -20, 0.7], [-70, -25, 1.1]]) {
      const g = new THREE.Group(); g.position.set(x, farY(x, z), z); g.rotation.y = R() * 6; g.scale.setScalar(s); root.add(g);
      part(g, new THREE.CapsuleGeometry(0.3, 0.9, 4, 8), '#8a6a4a', 0, 1.0, 0, 1, 1, 1, 0.012).rotation.z = Math.PI / 2;
      for (const [lx, lz] of [[-0.45, -0.15], [-0.45, 0.15], [0.45, -0.15], [0.45, 0.15]]) part(g, new THREE.CylinderGeometry(0.05, 0.04, 0.85, 5), '#6a4a34', lx, 0.42, lz, 1, 1, 1, 0.004);
      const hd = new THREE.Group(); hd.position.set(0.6, 1.2, 0); g.add(hd); part(hd, new THREE.CapsuleGeometry(0.12, 0.35, 4, 6), '#8a6a4a', 0.15, 0.2, 0, 1, 1, 1, 0.01).rotation.z = -0.7; part(hd, new THREE.SphereGeometry(0.14, 8, 6), '#8a6a4a', 0.35, 0.4, 0, 1.3, 1, 1, 0.01);
      upd((t) => { hd.rotation.z = -Math.max(0, Math.sin(t * 0.3 + x)) * 1.1; });
    }
  }

  // ------------------------------------------------------------- the little steam train through the valley
  {
    // track: rails and sleepers along the valley floor
    const sleep = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.12, 0.35), MAT.col('#4a3428'), 140); root.add(sleep);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 140; i++) { const z = -160 + i * 2.2; m4.makeTranslation(TRACK_X, farY(TRACK_X, z) + 0.06, z); sleep.setMatrixAt(i, m4); }
    for (const dx of [-0.7, 0.7]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 310), MAT.col('#6a6a78')); r.position.set(TRACK_X + dx, farY(TRACK_X, 0) + 0.18, -5); root.add(r); }
    const trainY = farY(TRACK_X, 0) + 0.2;
    const train = new THREE.Group(); root.add(train);
    const loco = new THREE.Group(); train.add(loco);
    part(loco, new THREE.CylinderGeometry(0.75, 0.75, 3.6, 14), '#2a3a4a', 0, 1.6, 0, 1, 1, 1, 0.015).rotation.x = Math.PI / 2;
    part(loco, new THREE.BoxGeometry(1.9, 2.0, 1.6), '#8a2a2a', 0, 2.0, -2.2, 1, 1, 1, 0.015);
    part(loco, new THREE.BoxGeometry(2.1, 0.15, 1.9), '#2a2230', 0, 3.05, -2.2, 1, 1, 1, 0.01);
    part(loco, new THREE.CylinderGeometry(0.25, 0.35, 1.0, 10), '#2a2230', 0, 2.8, 1.2, 1, 1, 1, 0.01);
    part(loco, new THREE.BoxGeometry(1.9, 0.3, 5.4), '#2a2230', 0, 0.75, -0.6, 1, 1, 1, 0.01);
    for (const z of [-2.4, -1.0, 0.6]) for (const sx of [-1, 1]) part(loco, new THREE.CylinderGeometry(0.45, 0.45, 0.15, 12), '#b8302a', sx * 0.85, 0.5, z, 1, 1, 1, 0.006).rotation.z = Math.PI / 2;
    const cabWin = new THREE.MeshBasicMaterial({ color: '#ffc870', fog: false });
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.7), cabWin); w.position.set(sx * 0.96, 2.3, -2.2); w.rotation.y = sx * Math.PI / 2; loco.add(w); }
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), new THREE.MeshBasicMaterial({ color: '#fff0c0', fog: false })); lamp.position.set(0, 1.9, 1.82); loco.add(lamp);
    const beam = halo(loco, V3(0, 1.9, 2.4), '#fff0c0', 5); beam.material = beam.material.clone(); beam.material.fog = false;
    const cars = [];
    const carCols = ['#3a5a3a', '#7a3a2a', '#3a4a6a', '#6a4a2a'];
    for (let c = 0; c < 4; c++) {
      const car = new THREE.Group(); train.add(car); cars.push(car);
      part(car, new THREE.BoxGeometry(1.9, 1.8, 4.2), carCols[c], 0, 1.75, 0, 1, 1, 1, 0.015);
      part(car, new THREE.BoxGeometry(2.1, 0.15, 4.4), '#f4f6ff', 0, 2.72, 0, 1, 1, 1, 0.01);
      part(car, new THREE.BoxGeometry(1.8, 0.3, 4.2), '#2a2230', 0, 0.75, 0, 1, 1, 1, 0.01);
      for (const z of [-1.4, 1.4]) for (const sx of [-1, 1]) part(car, new THREE.CylinderGeometry(0.35, 0.35, 0.12, 10), '#2a2230', sx * 0.8, 0.45, z, 1, 1, 1, 0.004).rotation.z = Math.PI / 2;
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.7), cabWin); w.position.set(sx * 0.96, 1.95, -1.3 + k * 1.3); w.rotation.y = sx * Math.PI / 2; car.add(w); }
    }
    const tL = addLight(V3(TRACK_X, trainY + 2, 0), '#ffc870', 0, 12);
    let tz = -200, wait = 8, whistled = false;
    train.visible = false;
    upd((t, dt) => {
      // during the film, the train always comes by when the camera looks at the line
      const S = G.cozy && G.cozyShots && G.cozyShots[G.cozy.shot % G.cozyShots.length];
      if (S && S.train && G.cozy.st < 1 && (wait > 0 || tz > 10)) { wait = 0; tz = -95; whistled = false; }
      if (wait > 0) { wait -= dt; train.visible = false; tL.power = 0; return; }
      tz += dt * 7.5; train.visible = true;
      loco.position.set(TRACK_X, trainY, tz);
      cars.forEach((c, i) => c.position.set(TRACK_X, trainY, tz - 5.2 - i * 4.8));
      tL.pos.set(TRACK_X - 2, trainY + 2, tz - 8); tL.power = 1.4;
      if (!whistled && tz > -60) { whistled = true; Sound.whistle && Sound.whistle(); }
      if (Math.random() < dt * 9) G.soft.emit({ x: TRACK_X, y: trainY + 3.4, z: tz + 1.2, vy: 1.6, vz: -1.5, life: 5, size: 1.1, grow: 1.6, a: 0.45, col: [0.92, 0.9, 0.95] });
      for (const c of cars) c.position.y = trainY + Math.abs(Math.sin(t * 9 + c.position.z)) * 0.02;
      if (tz > 140) { tz = -200; wait = G.cozy ? 18 : 40; whistled = false; }
      W.train = { x: TRACK_X, y: trainY + 1.5, z: tz - 8 };
    });
  }

  // ------------------------------------------------------------- sky lanterns drifting up over the lake
  {
    const lan = [];
    const lm = new THREE.MeshBasicMaterial({ color: '#ffb860', fog: false });
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.5, 8), lm); m.visible = false; root.add(m); const h = halo(m, V3(0, 0, 0), '#ffb860', 1.8); h.material = h.material.clone(); h.material.fog = false; lan.push({ m, t: -1, x: 0, z: 0, sx: 0 }); }
    let next = 20;
    upd((t, dt) => {
      next -= dt * (G.cozy ? 1.6 : 0.6);
      if (next <= 0) { next = 35; lan.forEach((l, i) => { l.t = -i * 0.7; l.x = LAKE.x + (Math.random() - 0.5) * 12; l.z = LAKE.z + (Math.random() - 0.5) * 16; l.sx = (Math.random() - 0.5) * 0.4; }); }
      const y0 = farY(LAKE.x, LAKE.z);
      for (const l of lan) {
        if (l.t === -1 && !l.m.visible) continue;
        l.t += dt; if (l.t < 0) continue;
        l.m.visible = true; l.m.position.set(l.x + l.sx * l.t + Math.sin(l.t * 0.7 + l.x) * 0.6, y0 + 1 + l.t * 1.1, l.z + Math.cos(l.t * 0.5 + l.z) * 0.6);
        if (l.t > 70) { l.m.visible = false; l.t = -1; }
      }
    });
  }

  // ------------------------------------------------------------- the cosy nook: blanket bench, fire bowl, sleeping cat
  {
    const bx = 56.4, bz = -7.2, by = groundY(bx, bz);
    const g = new THREE.Group(); g.position.set(bx, by, bz); g.rotation.y = -Math.PI / 2; root.add(g); // faces east over the valley
    const wood = '#6a4632';
    part(g, new THREE.BoxGeometry(2.4, 0.1, 0.6), wood, 0, 0.5, 0, 1, 1, 1, 0.01);
    part(g, new THREE.BoxGeometry(2.4, 0.5, 0.08), wood, 0, 0.85, 0.32, 1, 1, 1, 0.01).rotation.x = -0.2;
    for (const sx of [-1.05, 1.05]) part(g, new THREE.BoxGeometry(0.1, 0.5, 0.55), '#3a2a24', sx, 0.25, 0, 1, 1, 1, 0.006);
    part(g, new THREE.BoxGeometry(1.5, 0.08, 0.66), '#b8302a', 0.3, 0.57, 0, 1, 1, 1, 0.008); // the checked blanket
    part(g, new THREE.BoxGeometry(1.5, 0.5, 0.06), '#b8302a', 0.3, 0.3, -0.34, 1, 1, 1, 0.006);
    for (let i = 0; i < 4; i++) part(g, new THREE.BoxGeometry(0.06, 0.09, 0.67), '#f2ead8', -0.25 + i * 0.37, 0.575, 0, 1, 1, 1, 0);
    part(g, new THREE.SphereGeometry(0.28, 10, 8), '#e8c070', -0.75, 0.75, 0.15, 1, 0.75, 0.5, 0.008); // a cushion
    part(g, new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), '#c8402f', 1.0, 0.61, -0.1, 1, 1, 1, 0.004); // a mug of cocoa
    const snowRoof = part(g, new THREE.BoxGeometry(2.8, 0.12, 1.3), '#f4f6ff', 0, 2.3, 0.15, 1, 1, 1, 0.01); snowRoof.rotation.x = -0.25;
    part(g, new THREE.BoxGeometry(2.8, 0.1, 1.3), '#5a3a28', 0, 2.22, 0.15, 1, 1, 1, 0.01).rotation.x = -0.25;
    for (const sx of [-1.3, 1.3]) part(g, new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), '#5a3a28', sx, 1.1, 0.6, 1, 1, 1, 0.006);
    // lantern string under the little roof
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), MAT.glow(['#ffd080', '#ff8a7a', '#8ad09a', '#8ab0ff'][i % 4])); m.position.set(-1.2 + i * 0.4, 2.05 - Math.sin(i / 6 * Math.PI) * 0.18, -0.25); g.add(m); }
    W.boxes.push({ x0: bx - 0.35, x1: bx + 0.35, z0: bz - 1.2, z1: bz + 1.2 });
    // fire bowl in front
    const fx = bx + 1.6, fz = bz, fy = groundY(fx, fz);
    part(root, new THREE.CylinderGeometry(0.45, 0.25, 0.35, 12), '#2a2230', fx, fy + 0.35, fz, 1, 1, 1, 0.01);
    for (const sx of [-1, 1]) part(root, new THREE.CylinderGeometry(0.03, 0.03, 0.4, 4), '#2a2230', fx + sx * 0.25, fy + 0.12, fz, 1, 1, 1, 0);
    const f = new Fire(root, V3(fx, fy + 0.48, fz), 0.55, 0.6, 0.9);
    const fL = addLight(V3(fx, fy + 1.2, fz), '#ff9a40', 1.4, 8, 0.6); void fL;
    pool(root, fx - 0.5, fz, '#ff8a30', 5, fy + 0.04); halo(root, V3(fx, fy + 0.8, fz), '#ff9040', 2);
    circ(fx, fz, 0.5);
    W.fires = W.fires || []; W.fires.push({ x: fx, z: fz, level: 0.8, range: 4, f });
    upd((t, dt, pl, cam) => { f.update(t, dt, cam); if (Math.random() < dt * 3) G.glow.emit({ x: fx + (Math.random() - 0.5) * 0.3, y: fy + 0.9, z: fz, vy: 0.9, life: 1.3, size: 0.05, col: [1, 0.7, 0.3], jitter: 2 }); });
    // a cat curled up on the end of the bench
    const kit = cat(root, '#e8a050'); kit.g.position.set(bx, by + 0.6, bz - 0.95); kit.g.rotation.y = 0.4; kit.g.scale.setScalar(0.75);
    upd((t) => { kit.g.scale.y = 0.75 * (1 + Math.sin(t * 1.6) * 0.03); kit.tail.rotation.z = 0.8 + Math.sin(t * 0.7) * 0.15; });
    // the owl that keeps you company
    const ow = owl(root); ow.g.position.set(bx + 0.2, by + 2.45, bz + 1.2); ow.g.rotation.y = -Math.PI / 2;
    upd((t) => { if (ow.head) ow.head.rotation.y = Math.sin(t * 0.3) * 0.9; });
    act(bx + 0.4, bz, 2.4, 'sit', () => { G.sitAt(bx + 0.02, bz + 0.25, Math.PI / 2, 0.45); G.cozy = { t: 0, shot: 0, st: 0, jump: true }; G.cozyVidStart && G.cozyVidStart(); Sound.purr && Sound.purr(); }, { py: 2.0, when: () => !G.player.seat });
    G.cozyHome = { x: bx, z: bz, y: by, fx, fz };
  }

  // ------------------------------------------------------------- the shots for the fireside film
  const H = G.cozyHome;
  G.cozyShots = [
    { dur: 26, song: 'cottage', p0: [H.x - 3.6, 2.6, H.z - 3.8], p1: [H.x - 3.4, 2.9, H.z + 4.0], l0: [H.x + 20, -2, H.z + 2], l1: [H.x + 24, -3, H.z - 2] },
    { dur: 24, song: 'cottage', p0: [H.x + 2.6, 1.0, H.z + 1.4], p1: [H.x + 2.2, 1.2, H.z + 0.6], l0: [H.x, 0.9, H.z + 0.2], l1: [H.x, 0.8, H.z + 0.2] },
    { dur: 30, song: 'parlor', p0: [64, 2, -18], p1: [68, 1, -6], l0: [101, -9, -6], l1: [101, -9, -4] },
    { dur: 28, song: 'parlor', p0: [86, -6.5, -16], p1: [88, -6.5, 4], l0: [101, -9.8, -6], l1: [101, -9.8, -6] },
    { dur: 28, song: 'candles', train: true, p0: [108, -7, 10], p1: [109, -6.5, -2], l0: [119, -8, -30], l1: [119, -8, 20] },
    { dur: 28, song: 'candles', p0: [44, 10, -13], p1: [14, 10.5, -14], l0: [6, 2, -8], l1: [-14, 2, -8] },
    { dur: 30, song: 'attic', p0: [80, -2, 14], p1: [76, -1, 4], l0: [92, -6, 30], l1: [87, -6, 27] },
    { dur: 30, song: 'attic', p0: [H.x + 3.5, 1.2, H.z + 4.5], p1: [H.x + 4.5, 1.0, H.z + 2.5], l0: [H.x + 50, 45, H.z - 90], l1: [H.x + 30, 60, H.z - 110] },
    { dur: 26, song: 'cottage', p0: [-56, 3, 6], p1: [-62, 3, 3], l0: [-82, 0, -6], l1: [-82, 0, -8] },
  ];
}

// ------------------------------------------------------------- helpers
function mergeGeos(list) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx);
  return out;
}
function rngLocal(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function approach(a, b, rate) { return a + (b - a) * Math.min(1, rate); }
