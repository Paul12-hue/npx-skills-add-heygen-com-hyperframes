// Optional side stories: small, cosy favours for the townsfolk. Nothing has to
// be done; each one ends in a little moment (a snow angel, a tree lighting up,
// birds settling in). Wishes are shown as picture bubbles, never as text.
// Also: ambient life (skaters on the frozen stream, a snowball fight, flocks).
import * as THREE from '../vendor/three.module.min.js';
import { V3, MAT, toon } from './build.js';
import { part, villager, bird, cat } from './chars.js';

const S = (r = 1, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const yawTo = (from, x, z) => Math.atan2(x - from.x, z - from.z);
const turn = (cur, tgt, k) => { let d = tgt - cur; d = Math.atan2(Math.sin(d), Math.cos(d)); return cur + d * Math.min(1, k); };

function starGeo(r = 0.22, depth = 0.04) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r, a = Math.PI / 2 + i * Math.PI / 5; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g;
}

export function buildQuests({ W, G, root, addLight, act, circ, walkY }) {
  const Q = G.quests = { list: [], hearts: 0, bubbles: [], room: {}, total: 7 };
  const upd = (f) => W.upd.push(f);
  const P = () => G.player;
  const sparkle = (x, y, z, n = 24, col = [1, 0.85, 0.45]) => { for (let i = 0; i < n; i++) G.glow.emit({ x, y, z, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 2, life: 1 + Math.random(), size: 0.06, col, drag: 1.5, grav: -0.5, jitter: 1 }); };
  const puff = (x, y, z, n = 20) => { for (let i = 0; i < n; i++) G.soft.emit({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 1.6, vy: Math.random() * 1.4, vz: (Math.random() - 0.5) * 1.6, grav: -4, drag: 1, life: 0.9, size: 0.08 + Math.random() * 0.08, col: [0.95, 0.96, 1], a: 0.9, floor: 0.04 }); };
  const joy = () => { const pl = P(); pl.pose = 'happy'; pl.poseT = 0; pl.poseDur = 1.3; };
  function quest(id, icon, need) { const q = { id, icon, need, got: 0, state: 'new', heartT: 0 }; Q.list.push(q); return q; }
  function finish(q) { q.state = 'done'; q.heartT = 4; Q.hearts++; Sound.jingle(); joy(); const pl = P(); sparkle(pl.x, 1.4, pl.z, 40, [1, 0.6, 0.55]); }
  const bubble = (o) => { Q.bubbles.push(o); return o; };

  // --- quest givers: idle, look at you, wave, hop for joy -------------------
  const givers = [];
  function giver(x, z, opt, yaw) {
    const v = villager(root, opt); v.g.position.set(x, walkY(x, z), z); v.g.rotation.y = yaw;
    Object.assign(v, { yaw0: yaw, hop: 0, wave: 0, ph: Math.random() * 6 }); circ(x, z, 0.35 * (opt.scale || 1));
    givers.push(v); return v;
  }
  upd((t, dt, pl) => {
    const tq = Math.floor(t * 12) / 12;
    for (const v of givers) {
      if (v.custom && v.custom(tq, dt, pl)) continue;
      const g = v.g, d = Math.hypot(pl.x - g.position.x, pl.z - g.position.z);
      g.rotation.y = turn(g.rotation.y, d < 4.5 ? yawTo(g.position, pl.x, pl.z) : v.yaw0, dt * 3);
      v.hop = Math.max(0, v.hop - dt); v.wave = Math.max(0, v.wave - dt);
      const hk = v.hop > 0 ? Math.abs(Math.sin(v.hop * Math.PI * 2.2)) : 0;
      v.body.position.y = hk * 0.3 + Math.sin(tq * 2 + v.ph) * 0.012;
      v.legs[0].rotation.x = v.legs[1].rotation.x = hk * 0.5;
      if (v.hop > 0) { v.arms[0].rotation.x = v.arms[1].rotation.x = -2.6; v.arms[0].rotation.z = 0.3; v.arms[1].rotation.z = -0.3; }
      else if (v.wave > 0 || (d < 2.2 && !v.lantern)) { v.arms[1].rotation.x = -2.6; v.arms[1].rotation.z = -0.3 + Math.sin(tq * 14) * 0.4; v.arms[0].rotation.x = 0; v.arms[0].rotation.z = 0; }
      else { v.arms[0].rotation.x = Math.sin(tq * 1.3 + v.ph) * 0.06; v.arms[1].rotation.x = v.lantern ? -0.5 : -Math.sin(tq * 1.3 + v.ph) * 0.06; v.arms[0].rotation.z = v.arms[1].rotation.z = 0; }
      v.head.rotation.z = Math.sin(tq * 0.9 + v.ph) * 0.06;
    }
  });
  // giver bubble: the wish while open, the progress while running, a heart when done
  function giverBubble(v, q, py, icon) {
    bubble({ get: () => {
      if (q.state === 'done') return q.heartT > 0 ? { x: v.g.position.x, y: v.g.position.y + py, z: v.g.position.z, icon: 'heart' } : null;
      return { x: v.g.position.x, y: v.g.position.y + py, z: v.g.position.z, icon: icon || q.icon, pips: q.state === 'new' ? null : [q.got, q.need] };
    } });
  }
  upd((t, dt) => { for (const q of Q.list) q.heartT = Math.max(0, q.heartT - dt); });

  // ======================================================== 1 · lost mittens
  {
    const q = quest('mittens', 'mitten', 3);
    const kid = giver(-19.5, 7.4, { fur: '#ece2d6', coat: '#5a7ab0', hat: '#d8a040', ears: 'long', scale: 0.7, scarf: '#e0c050' }, Math.PI);
    const gloves = kid.arms.map((a) => { const m = part(a, S(0.08), '#c8302f', 0, -0.34, 0, 1, 1, 1, 0.01); m.visible = false; return m; });
    giverBubble(kid, q, 1.55);
    const mitMesh = () => {
      const g = new THREE.Group(); root.add(g);
      part(g, new THREE.CapsuleGeometry(0.07, 0.1, 4, 8), '#c8302f', 0, 0.04, 0, 1, 1, 0.55, 0.01).rotation.x = Math.PI / 2;
      part(g, S(0.035), '#c8302f', 0.07, 0.04, 0.02, 1, 1, 0.6, 0.008);
      part(g, new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10), '#f2ead8', 0, 0.04, -0.12, 1, 1, 0.6, 0).rotation.x = Math.PI / 2;
      return g;
    };
    for (const [x, z, ry] of [[-26.4, -14.5, 0.6], [5.2, -22.5, 2.1], [-44.5, 3.2, -0.8]]) {
      const m = { g: mitMesh(), taken: false, fly: 0 }; m.g.position.set(x, walkY(x, z) + 0.02, z); m.g.rotation.y = ry; m.g.rotation.z = 0.2;
      act(x, z, 1.2, 'mitten', () => { m.taken = true; m.fly = 0.01; Sound.pickup(); q.got++; if (q.state === 'new') q.state = 'active'; }, { when: () => !m.taken, py: 1.0 });
      upd((t, dt, pl) => {
        if (!m.taken) { if (Math.random() < dt * 0.6) G.glow.emit({ x: x + (Math.random() - 0.5) * 0.2, y: walkY(x, z) + 0.15, z, vy: 0.4, life: 0.8, size: 0.05, col: [1, 0.8, 0.6] }); return; }
        if (m.fly > 0) { m.fly += dt * 2.2; m.g.position.lerp(V3(pl.x, walkY(pl.x, pl.z) + 0.8, pl.z), Math.min(1, dt * 8)); m.g.scale.setScalar(Math.max(0, 1 - m.fly * 0.8)); m.g.rotation.y += dt * 12; if (m.fly > 1.25) { m.fly = 0; m.g.visible = false; } }
      });
    }
    act(-19.5, 7.0, 1.4, 'mitten', () => {
      if (q.got >= 3) {
        finish(q); for (const m of gloves) m.visible = true; kid.hop = 1.6;
        setTimeout(() => { angel = 4.5; Sound.giggle(); }, 1800);
      } else { q.state = 'active'; kid.wave = 1.5; Sound.giggle(); }
    }, { when: () => q.state !== 'done', py: 1.55 });
    // the snow angel: lie down, sweep arms and legs, leave the print behind
    let angel = 0, printed = false;
    const ac = document.createElement('canvas'); ac.width = ac.height = 128; const cx = ac.getContext('2d');
    cx.fillStyle = 'rgba(150,160,215,0.55)'; cx.beginPath(); cx.arc(64, 30, 14, 0, 7); cx.fill();
    cx.beginPath(); cx.moveTo(64, 40); cx.bezierCurveTo(10, 30, 8, 70, 40, 74); cx.lineTo(30, 118); cx.lineTo(64, 96); cx.lineTo(98, 118); cx.lineTo(88, 74); cx.bezierCurveTo(120, 70, 118, 30, 64, 40); cx.fill();
    const imprint = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ac), transparent: true, depthWrite: false, opacity: 0 }));
    imprint.rotation.x = -Math.PI / 2; imprint.position.set(-19.5, walkY(-19.5, 6.2) + 0.035, 6.2); imprint.visible = false; root.add(imprint);
    kid.custom = (tq, dt) => {
      if (angel <= 0) { if (kid.body.rotation.x) { kid.body.rotation.x = 0; kid.g.position.z = 7.4; } return false; }
      angel -= dt;
      kid.g.position.z = 6.75; kid.g.rotation.y = Math.PI;
      kid.body.rotation.x = approach(kid.body.rotation.x, angel > 0.4 ? -Math.PI / 2 : 0, 6, dt); kid.body.position.y = 0.18 * Math.min(1, -kid.body.rotation.x);
      const sw = Math.sin(tq * 7) * 0.7;
      kid.arms[0].rotation.x = kid.arms[1].rotation.x = 0; kid.arms[0].rotation.z = 0.6 + sw; kid.arms[1].rotation.z = -0.6 - sw;
      kid.legs[0].rotation.z = 0.25 + sw * 0.3; kid.legs[1].rotation.z = -0.25 - sw * 0.3;
      if (angel < 3.5 && !printed) { printed = true; imprint.visible = true; }
      if (printed) imprint.material.opacity = Math.min(1, imprint.material.opacity + dt * 0.5);
      if (angel <= 0) { kid.legs[0].rotation.z = kid.legs[1].rotation.z = 0; kid.arms[0].rotation.z = kid.arms[1].rotation.z = 0; kid.hop = 1; puff(-19.5, 0.3, 6.6); }
      return true;
    };
  }

  // ======================================================= 2 · biscuits for the neighbours
  {
    const q = quest('cookies', 'cookie', 3);
    Q.baker = { ready: () => q.state === 'new', go: () => { q.state = 'active'; G.fox && G.fox.setCarry('basket'); Sound.pickup(); } };
    Q.room.bakery = () => (q.state === 'new' ? [{ x: -1.5, y: 2.05, z: -2.6, icon: 'basket' }] : q.heartT > 0 ? [{ x: -1.5, y: 2.05, z: -2.6, icon: 'heart' }] : []);
    const doors = (W.townDoors || []).filter((d) => !d.enter);
    const pickDoor = (x, z) => doors.reduce((b, d) => (Math.hypot(d.pos.x - x, d.pos.z - z) < Math.hypot(b.pos.x - x, b.pos.z - z) ? d : b), doors[0]);
    const targets = doors.length ? [...new Set([pickDoor(-33, 8), pickDoor(14, 8), pickDoor(-8, -25)])] : [];
    q.need = targets.length || 1;
    const furs = ['#b89a7a', '#7a6a60', '#d8b890'], coats = ['#7a5a9a', '#3a6a5a', '#a85a4a'];
    targets.forEach((d, i) => { d.quest = true;
      const L = addLight(d.pos.clone().setY(1.5), '#ffbe6a', 0, 6);
      const nb = villager(root, { fur: furs[i], coat: coats[i], ears: ['round', 'point', 'long'][i], hat: i === 1 ? '#c8402f' : null });
      nb.g.position.copy(d.inner).setY(walkY(d.inner.x, d.inner.z)); nb.g.rotation.y = d.yaw; nb.g.scale.setScalar(0.001); nb.g.visible = false;
      let show = 0;
      act(d.pos.x, d.pos.z, 1.3, 'cookie', (pl) => {
        d.got = true; pl.pose = 'knock'; pl.poseT = 0; pl.faceTo && pl.faceTo(d.inner.x, d.inner.z); Sound.knock(3);
        setTimeout(() => {
          Sound.door(true); show = 6; nb.g.visible = true; Sound.giggle(); sparkle(d.pos.x, 1.2, d.pos.z, 20); q.got++;
          if (q.got >= q.need) { G.fox && G.fox.setCarry(null); finish(q); } else Sound.pickup();
        }, 900);
      }, { when: () => q.state === 'active' && !d.got, py: 2.4 });
      bubble({ get: () => (q.state === 'active' && !d.got ? { x: d.pos.x, y: walkY(d.pos.x, d.pos.z) + 2.4, z: d.pos.z, icon: 'cookie', small: true } : null) });
      upd((t, dt) => {
        if (show <= 0 && !nb.g.visible) return;
        show -= dt; const tq = Math.floor(t * 12) / 12;
        const s = show > 0 ? Math.min(1, nb.g.scale.x + dt * 3) : Math.max(0.001, nb.g.scale.x - dt * 2);
        nb.g.scale.setScalar(s); if (s <= 0.002) nb.g.visible = false;
        L.power = approach(L.power, show > 0 ? 1.4 : 0.45, 2, dt);
        nb.arms[1].rotation.x = -2.6; nb.arms[1].rotation.z = -0.3 + Math.sin(tq * 14) * 0.4;
        nb.arms[0].rotation.x = -1.1; // holding the biscuit
      });
    });
  }

  // ======================================================= 3 · straw stars for the market tree
  {
    const q = quest('stars', 'star', 5);
    const bear = giver(4, -27, { fur: '#7a5a40', coat: '#5a6a3a', hat: '#a8463a', ears: 'round', scale: 1.15 }, 0.4);
    giverBubble(bear, q, 1.95);
    const sg = starGeo(), sm = toon('#e8c060');
    for (const [x, z] of [[-40, -30.2], [45, -30.2], [-56, -2], [28, 6.2], [-6.5, -29.5]]) {
      const s = new THREE.Mesh(sg, sm); s.position.set(x, walkY(x, z) + 1.0, z); root.add(s);
      const o = new THREE.Mesh(sg, MAT.ink()); o.scale.setScalar(1.12); s.add(o);
      const st = { taken: false, fly: 0 };
      act(x, z, 1.2, 'star', () => { st.taken = true; st.fly = 0.01; Sound.pickup(); q.got++; if (q.state === 'new') q.state = 'active'; }, { when: () => !st.taken, py: 1.8 });
      upd((t, dt, pl) => {
        if (!st.taken) { s.rotation.y = t * 1.2 + x; s.position.y = walkY(x, z) + 1.0 + Math.sin(t * 1.6 + z) * 0.08; if (Math.random() < dt * 1.5) G.glow.emit({ x: x + (Math.random() - 0.5) * 0.4, y: s.position.y, z: z + (Math.random() - 0.5) * 0.4, vy: 0.2, life: 1, size: 0.05, col: [1, 0.85, 0.4] }); return; }
        if (st.fly > 0) { st.fly += dt * 2; s.position.lerp(V3(pl.x, walkY(pl.x, pl.z) + 1.0, pl.z), Math.min(1, dt * 7)); s.scale.setScalar(Math.max(0, 1 - st.fly * 0.8)); s.rotation.y += dt * 14; if (st.fly > 1.25) { st.fly = 0; s.visible = false; } }
      });
    }
    // the finale: stars appear on the tree one by one, it glows warmer
    const tx = 6.5, tz = -29.5, onTree = [];
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + 0.5, hy = 1.6 + i * 0.95, r = 2.5 * (1 - (hy - 0.6) / 7.2) + 0.25;
      const s = new THREE.Mesh(sg, sm); s.position.set(tx + Math.sin(a) * r, hy, tz + Math.cos(a) * r); s.rotation.y = a; s.scale.setScalar(0.001); s.visible = false; root.add(s); onTree.push(s);
    }
    const treeL = addLight(V3(tx, 3.5, tz + 2.6), '#ffd890', 0, 11, 0.1);
    let glowT = -1;
    act(4, -26.4, 1.5, 'star', () => {
      if (q.got >= 5) {
        finish(q); bear.hop = 1.4; glowT = 0;
        onTree.forEach((s, i) => setTimeout(() => { s.visible = true; Sound.chime([784, 880, 988, 1175, 1318][i], 0.1); sparkle(s.position.x, s.position.y, s.position.z, 18); }, 900 + i * 450));
        setTimeout(() => { Sound.sparkle(); sparkle(tx, 6.5, tz, 60, [1, 0.95, 0.6]); }, 3300);
      } else { q.state = 'active'; bear.wave = 1.5; Sound.chime(660, 0.05); }
    }, { when: () => q.state !== 'done', py: 1.95 });
    upd((t, dt) => {
      for (const s of onTree) if (s.visible) { s.scale.setScalar(Math.min(1.3, s.scale.x + dt * 3)); s.rotation.y += dt * 0.6; }
      if (glowT >= 0) { glowT += dt; treeL.power = Math.min(1.3, glowT * 0.4) * (0.85 + 0.15 * Math.sin(t * 2)); }
    });
  }

  // ======================================================= 4 · the window cat went wandering
  {
    const q = quest('cat', 'cat', 1);
    if (W.catWin) W.catWin.gone = Infinity;
    const owner = giver(-11.2, -3.4, { fur: '#d8c8b8', coat: '#7a4a6a', hat: '#e8dcc8', ears: 'point', scale: 0.95 }, 0);
    giverBubble(owner, q, 1.75);
    const c = cat(root, '#d88a3a'), home = V3(33.2, 0, -14.6);
    c.g.position.set(home.x, walkY(home.x, home.z), home.z); c.g.rotation.y = 0.8;
    const st = { follow: false, meowT: 3, note: 0, gone: false };
    act(home.x, home.z, 1.3, 'paw', () => { st.follow = true; Sound.meow(1); st.note = 1.2; if (q.state === 'new') q.state = 'active'; }, { when: () => !st.follow && !st.gone, py: 1.0 });
    bubble({ get: () => (st.note > 0 && !st.gone ? { x: c.g.position.x, y: c.g.position.y + 0.9, z: c.g.position.z, icon: 'note', small: true, a: Math.min(1, st.note * 2) } : null) });
    act(-11.2, -2.8, 1.5, 'cat', (pl) => {
      if (st.follow) {
        st.follow = false; st.home = true; q.got = 1; finish(q); owner.hop = 1.6;
        setTimeout(() => { c.g.visible = false; st.gone = true; Sound.purr(); if (W.catWin) W.catWin.gone = 0; sparkle(-11.2, 1.2, -3.4, 24); }, 1600);
      } else { q.state = 'active'; owner.wave = 1.5; Sound.meow(0.3); }
    }, { when: () => q.state !== 'done', py: 1.75 });
    const tgt = V3();
    upd((t, dt, pl) => {
      st.note = Math.max(0, st.note - dt);
      if (st.gone) return;
      const g = c.g, d = Math.hypot(pl.x - g.position.x, pl.z - g.position.z);
      if (!st.follow && !st.home) { // waiting, calling now and then
        st.meowT -= dt; if (st.meowT <= 0 && d < 24) { st.meowT = 5 + Math.random() * 3; Sound.meow(Math.max(0.15, 1 - d / 24)); st.note = 1.2; }
        c.tail.rotation.y = Math.sin(t * 2) * 0.4; c.head.rotation.y = Math.sin(t * 0.7) * 0.3; return;
      }
      if (st.home) tgt.set(-11.2, 0, -3.0); else tgt.set(pl.x - Math.sin(pl.yaw) * 0.9, 0, pl.z - Math.cos(pl.yaw) * 0.9);
      const dx = tgt.x - g.position.x, dz = tgt.z - g.position.z, dd = Math.hypot(dx, dz);
      const moving = dd > 0.25;
      if (moving) { const sp = Math.min(dd * 2.4, 5.5) * dt; g.position.x += dx / dd * sp; g.position.z += dz / dd * sp; g.rotation.y = turn(g.rotation.y, Math.atan2(dx, dz) - Math.PI / 2, dt * 8); }
      g.position.y = walkY(g.position.x, g.position.z) + (moving ? Math.abs(Math.sin(Math.floor(t * 12) / 12 * 9)) * 0.05 : 0);
      c.tail.rotation.z = 0.6 + Math.sin(t * 3) * 0.2;
      if (Math.random() < dt * 0.08) { Sound.meow(0.4); st.note = 1; }
    });
  }

  // ======================================================= 5 · help the lamplighter
  {
    const q = quest('lanterns', 'lantern', 4);
    const lamp = giver(-40, -27, { fur: '#8a8a9a', coat: '#3a4a6a', hat: 'top', ears: 'point', lantern: true }, 0.3);
    lamp.glow = addLight(V3(), '#ffcf80', 0.45, 4, 0.2);
    upd(() => lamp.lantern.getWorldPosition(lamp.glow.pos));
    giverBubble(lamp, q, 1.95);
    act(-40, -26.4, 1.4, 'lantern', () => { if (q.state === 'new') q.state = 'active'; lamp.wave = 1.5; Sound.click(); }, { when: () => q.state === 'new', py: 1.95 });
    const pole = new THREE.CylinderGeometry(0.05, 0.07, 2.6, 7), cage = new THREE.BoxGeometry(0.34, 0.42, 0.34), cap = new THREE.ConeGeometry(0.3, 0.22, 4);
    const dark = MAT.col('#3c3a52'), lit = MAT.glow('#ffd890');
    for (const x of [-16, 3.2, 22, 42]) {
      const z = -26.6, y0 = walkY(x, z);
      part(root, pole, '#2a2232', x, y0 + 1.3, z, 1, 1, 1, 0.015);
      const box = new THREE.Mesh(cage, dark); box.position.set(x, y0 + 2.75, z); root.add(box);
      part(root, cap, '#2a2232', x, y0 + 3.07, z, 1, 1, 1, 0.012).rotation.y = Math.PI / 4;
      part(root, S(0.16), '#f6f6ff', x, y0 + 3.12, z, 1.3, 0.5, 1.3, 0);
      circ(x, z, 0.2);
      const L = addLight(V3(x, y0 + 2.7, z + 0.1), '#ffcf80', 0, 9, 0.12);
      const st = { lit: false, k: 0 };
      act(x, z + 0.8, 1.3, 'flame', (pl) => {
        st.lit = true; pl.pose = 'toss'; pl.poseT = 0; pl.poseDur = 0.8; pl.faceTo && pl.faceTo(x, z);
        setTimeout(() => { box.material = lit; Sound.snuff(true); Sound.chime(660 + q.got * 110, 0.08); sparkle(x, y0 + 2.8, z, 26); q.got++; if (q.state === 'new') q.state = 'active'; if (q.got >= 4) { finish(q); lamp.wave = 3; } }, 420);
      }, { when: () => !st.lit, py: 2.0 });
      upd((t, dt) => { if (st.lit) { st.k = Math.min(1, st.k + dt * 0.8); L.power = st.k * 1.3; } });
    }
  }

  // ======================================================= 6 · seed for the bird feeder
  {
    const q = quest('birds', 'seed', 1);
    const girl = giver(-7.2, 7.3, { fur: '#c89a6a', coat: '#c8586a', hat: '#5a8ac8', ears: 'round', scale: 0.72 }, Math.PI);
    giverBubble(girl, q, 1.6);
    // feeder on a post
    const fx = -5.4, fz = 7.6, fy = walkY(fx, fz);
    part(root, new THREE.CylinderGeometry(0.05, 0.06, 1.3, 6), '#5a3a28', fx, fy + 0.65, fz, 1, 1, 1, 0.012);
    part(root, new THREE.BoxGeometry(0.62, 0.05, 0.5), '#7a5238', fx, fy + 1.32, fz, 1, 1, 1, 0.012);
    for (const s of [-1, 1]) part(root, new THREE.BoxGeometry(0.05, 0.35, 0.05), '#5a3a28', fx + s * 0.26, fy + 1.5, fz, 1, 1, 1, 0.008);
    for (const s of [-1, 1]) { const r = part(root, new THREE.BoxGeometry(0.42, 0.04, 0.6), '#8a3f3c', fx + s * 0.17, fy + 1.76, fz, 1, 1, 1, 0.012); r.rotation.z = -s * 0.6; const sn = part(root, new THREE.BoxGeometry(0.42, 0.05, 0.62), '#f6f6ff', fx + s * 0.19, fy + 1.79, fz, 1, 1, 1, 0); sn.rotation.z = -s * 0.6; }
    circ(fx, fz, 0.2);
    // the sack at the market stall
    const sx = 8.2, sz = -15.2, sk = new THREE.Group(); sk.position.set(sx, walkY(sx, sz), sz); root.add(sk);
    part(sk, S(), '#c8a878', 0, 0.22, 0, 0.24, 0.26, 0.2); part(sk, new THREE.TorusGeometry(0.09, 0.025, 5, 10), '#7a4a2a', 0, 0.45, 0, 1, 1, 1, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) part(sk, S(0.02), '#e8c880', (Math.random() - 0.5) * 0.12, 0.47, (Math.random() - 0.5) * 0.12, 1, 0.6, 1, 0);
    act(sx, sz, 1.2, 'seed', () => { G.fox && G.fox.setCarry('seed'); Sound.pickup(); if (q.state === 'new') q.state = 'active'; }, { when: () => q.state !== 'done' && !(G.fox && G.fox.carry), py: 1.2 });
    bubble({ get: () => (q.state === 'active' && G.fox && G.fox.carry !== 'seed' ? { x: sx, y: walkY(sx, sz) + 1.3, z: sz, icon: 'seed', small: true } : null) });
    act(-7.2, 6.9, 1.3, 'seed', () => { if (q.state === 'new') q.state = 'active'; girl.wave = 1.5; Sound.chirp(); }, { when: () => q.state === 'new', py: 1.6 });
    act(fx, fz - 0.7, 1.3, 'seed', (pl) => {
      G.fox.setCarry(null); pl.pose = 'toss'; pl.poseT = 0; pl.poseDur = 0.9; pl.faceTo && pl.faceTo(fx, fz); q.got = 1;
      for (let i = 0; i < 40; i++) G.soft.emit({ x: fx, y: 1.5, z: fz - 0.3, vx: (Math.random() - 0.5) * 1.5, vy: Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.5, grav: -6, life: 1.2, size: 0.03, col: [0.9, 0.75, 0.45], a: 1, floor: 0.03 });
      setTimeout(() => { finish(q); girl.hop = 1.6; flockIn(); }, 700);
    }, { when: () => G.fox && G.fox.carry === 'seed', py: 2.2 });
    // the flock: flies in, pecks, scatters if you run at them, comes back
    const birds = [];
    function flockIn() {
      for (let i = 0; i < 8; i++) {
        const b = bird(root), onTray = i < 3;
        const spot = onTray ? V3(fx - 0.2 + i * 0.2, fy + 1.35, fz) : V3(fx + Math.cos(i * 1.3) * (0.8 + Math.random()), walkY(fx, fz), fz - 0.4 + Math.sin(i * 1.3) * (0.6 + Math.random() * 0.8));
        const from = V3(fx + (Math.random() - 0.5) * 30, 12 + Math.random() * 4, fz - 25 - Math.random() * 10);
        b.g.position.copy(from);
        birds.push({ b, spot, from, k: -i * 0.25, state: 'in', peck: Math.random() * 3, hop: 0 });
      }
      setTimeout(() => Sound.flutter(), 1500);
    }
    const tmp = V3();
    upd((t, dt, pl) => {
      if (!birds.length) return;
      const tq = Math.floor(t * 12) / 12, dp = Math.hypot(pl.x - fx, pl.z - fz);
      for (const o of birds) {
        const g = o.b.g;
        if (o.state === 'in' || o.state === 'back') {
          o.k += dt * 0.35; const k = clamp(o.k, 0, 1), e = 1 - (1 - k) * (1 - k);
          tmp.lerpVectors(o.from, o.spot, e); tmp.y += Math.sin(k * Math.PI) * 2; g.position.copy(tmp);
          g.rotation.y = Math.atan2(o.spot.x - o.from.x, o.spot.z - o.from.z);
          for (const w of o.b.wings) w.rotation.z = Math.sin(tq * 30) * 0.9 * (w.position.x > 0 ? 1 : -1);
          if (k >= 1) { o.state = 'eat'; for (const w of o.b.wings) w.rotation.z = 0; }
        } else if (o.state === 'eat') {
          o.peck -= dt; if (o.peck < 0) { o.peck = 0.6 + Math.random() * 2; if (Math.random() < 0.3) o.hop = 0.25; if (dp < 10 && Math.random() < 0.3) Sound.chirp(); }
          o.b.head.rotation.x = o.peck < 0.3 ? Math.abs(Math.sin(tq * 20)) * 0.9 : 0;
          if (o.hop > 0) { o.hop -= dt; g.position.y = o.spot.y + Math.sin(o.hop / 0.25 * Math.PI) * 0.06; g.rotation.y += dt * 4; } else g.position.y = o.spot.y;
          if (dp < 1.6 && pl.speed > 3 && o.spot.y < fy + 0.5) { o.state = 'off'; o.k = 0; o.from = g.position.clone(); o.to = V3(g.position.x + (Math.random() - 0.5) * 8, 7, g.position.z - 6); Sound.flutter(); }
        } else if (o.state === 'off') {
          o.k += dt * 0.8; g.position.lerpVectors(o.from, o.to, Math.min(1, o.k));
          for (const w of o.b.wings) w.rotation.z = Math.sin(tq * 30) * 0.9 * (w.position.x > 0 ? 1 : -1);
          if (o.k > 4 && dp > 3) { o.state = 'back'; o.k = 0; o.from = o.to.clone(); }
        }
      }
    });
  }

  // ======================================================= 7 · a snowman with the little ones
  {
    const q = quest('snowman', 'snowman', 3);
    const sx = -55, sz = 0.6, sy = walkY(sx, sz);
    const k1 = giver(-56.2, 2.6, { fur: '#e8c8a0', coat: '#4a8a6a', hat: '#c8402f', ears: 'point', scale: 0.62 }, 2.6);
    const k2 = giver(-53.8, 2.7, { fur: '#9a7a5a', coat: '#d8a040', hat: '#4a5a9a', ears: 'round', scale: 0.6 }, -2.6);
    giverBubble(k1, q, 1.4);
    const sm = new THREE.Group(); sm.position.set(sx, sy, sz); root.add(sm);
    const balls = [[0.55, 0.5], [0.4, 1.25], [0.29, 1.84]].map(([r, y]) => { const b = part(sm, S(r, 16, 12), '#f2f4ff', 0, y, 0, 1, 0.95, 1, 0.02); b.scale.setScalar(0.001); b.visible = false; b.r = r; return b; });
    const face = new THREE.Group(); face.position.y = 1.84; sm.add(face); face.visible = false; face.scale.setScalar(0.001);
    const nose = part(face, new THREE.ConeGeometry(0.05, 0.28, 8), '#e8803a', 0, 0, 0.36); nose.rotation.x = Math.PI / 2;
    for (const x of [-0.1, 0.1]) part(face, S(0.035), '#1e1418', x, 0.08, 0.26, 1, 1, 1, 0);
    for (let i = 0; i < 5; i++) part(face, S(0.022), '#1e1418', -0.12 + i * 0.06, -0.1 - Math.sin(i / 4 * Math.PI) * 0.05, 0.26, 1, 1, 1, 0);
    part(face, new THREE.CylinderGeometry(0.17, 0.19, 0.24, 12), '#2a2230', 0, 0.34, -0.02); part(face, new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14), '#2a2230', 0, 0.22, -0.02);
    part(face, new THREE.TorusGeometry(0.22, 0.06, 6, 14), '#c8302f', 0, -0.25, 0, 1, 1, 1, 0.012).rotation.x = Math.PI / 2;
    const arms = [];
    for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 0.34, 1.32, 0); sm.add(a); const st = part(a, new THREE.CylinderGeometry(0.02, 0.025, 0.6, 5), '#5a3a28', s * 0.28, 0.1, 0, 1, 1, 1, 0.01); st.rotation.z = -s * 1.2; a.visible = false; arms.push(a); }
    circ(sx, sz, 0.55);
    let busy = false, waveT = 0;
    const talk = () => { if (q.state === 'new') q.state = 'active'; k1.hop = k2.hop = 1; Sound.giggle(); };
    act(-55, 2.0, 1.4, 'snowman', talk, { when: () => q.state === 'new', py: 1.4 });
    act(sx, sz + 1.0, 1.3, 'snowball', (pl) => {
      if (busy) return; busy = true; if (q.state === 'new') q.state = 'active';
      pl.pose = 'push'; pl.poseT = 0; pl.poseDur = 1.5; pl.faceTo && pl.faceTo(sx, sz); Sound.crunch();
      const iv = setInterval(() => puff(pl.x + Math.sin(pl.yaw) * 0.5, 0.1, pl.z + Math.cos(pl.yaw) * 0.5, 6), 250);
      setTimeout(() => {
        clearInterval(iv); const b = balls[q.got]; b.visible = true; b.grow = 0; Sound.poof(0.6); puff(sx, sy + 0.4, sz, 26); q.got++; busy = false;
        k1.hop = k2.hop = 1.1;
        if (q.got >= 3) { face.visible = true; for (const a of arms) a.visible = true; setTimeout(() => { finish(q); waveT = 1; sparkle(sx, 2.2, sz, 40); }, 600); } else Sound.giggle();
      }, 1500);
    }, { when: () => q.got < 3 && !busy, py: 2.2 });
    upd((t, dt) => {
      for (const b of balls) if (b.visible && b.scale.x < 1) b.scale.setScalar(Math.min(1, b.scale.x + dt * 2.5));
      if (face.visible && face.scale.x < 1) face.scale.setScalar(Math.min(1, face.scale.x + dt * 2.5));
      if (waveT > 0) { const tq = Math.floor(t * 12) / 12; arms[1].rotation.z = 0.6 + Math.sin(tq * 6) * 0.45; face.rotation.z = Math.sin(tq * 1.5) * 0.08; if (Math.random() < dt * 0.15) { k1.hop = 1; k2.hop = 0.8; } }
    });
  }

  // ======================================================= ambient life
  // skaters on the frozen stream
  for (const [zc, amp, ph, o] of [[-18, 8.5, 0, { fur: '#c8a888', coat: '#a8463a', hat: '#e8dcc8', ears: 'long' }], [-17, 7, 2.6, { fur: '#8a6a5a', coat: '#3a5a8a', hat: '#d8a040', ears: 'round', scale: 0.8 }], [20, 6, 1.2, { fur: '#d8c8b8', coat: '#5a7a4a', hat: '#c8402f', ears: 'point' }]]) {
    const v = villager(root, o);
    upd((t, dt, pl) => {
      if (Math.abs(pl.x - -48.5) > 45) return;
      const s = t * 0.22 + ph, tq = Math.floor(t * 12) / 12;
      const z = zc + Math.sin(s) * amp, x = -48.5 + Math.sin(s * 2.3 + ph) * 0.9;
      const vz = Math.cos(s) * amp, vx = Math.cos(s * 2.3 + ph) * 0.9 * 2.3;
      v.g.position.set(x, -1.42, z); v.g.rotation.y = Math.atan2(vx, vz);
      const glide = Math.sin(tq * 2.6 + ph);
      v.body.rotation.z = glide * 0.18; v.body.rotation.x = 0.18;
      v.legs[0].rotation.x = Math.max(0, glide) * 0.7; v.legs[1].rotation.x = Math.max(0, -glide) * 0.7;
      v.arms[0].rotation.z = 1.0 + glide * 0.2; v.arms[1].rotation.z = -1.0 + glide * 0.2; v.arms[0].rotation.x = v.arms[1].rotation.x = -0.2;
      if (Math.random() < dt * 2) G.soft.emit({ x, y: -1.38, z, vy: 0.2, life: 0.6, size: 0.05, col: [0.9, 0.95, 1], a: 0.6 });
    });
  }
  // two kids in a snowball fight
  {
    const a = villager(root, { fur: '#c8987a', coat: '#3a7a6a', hat: '#e0c050', ears: 'round', scale: 0.62 });
    const b = villager(root, { fur: '#e8e0d8', coat: '#a85a7a', hat: '#5a7ab0', ears: 'long', scale: 0.62 });
    const pa = V3(39.5, 0, 4.2), pb = V3(44.5, 0, 6.4); circ(pa.x, pa.z, 0.25); circ(pb.x, pb.z, 0.25);
    const kids = [a, b], pos = [pa, pb];
    kids.forEach((k, i) => { k.g.position.copy(pos[i]).setY(walkY(pos[i].x, pos[i].z)); k.g.rotation.y = yawTo(pos[i], pos[1 - i].x, pos[1 - i].z); });
    const ball = new THREE.Mesh(S(0.07, 8, 6), toon('#f6f6ff')); root.add(ball); ball.visible = false;
    let phase = 0, thrower = 0, hit = [0, 0];
    upd((t, dt, pl) => {
      if (Math.abs(pl.x - 42) > 40) return;
      const tq = Math.floor(t * 12) / 12; phase += dt;
      const A = kids[thrower], from = pos[thrower], to = pos[1 - thrower];
      if (phase < 0.7) { A.arms[1].rotation.x = 0.6 + phase * 1.5; ball.visible = false; }
      else if (phase < 1.5) {
        const k = (phase - 0.7) / 0.8; A.arms[1].rotation.x = -2.2;
        ball.visible = true; ball.position.set(lerp(from.x, to.x, k), walkY(from.x, from.z) + 0.6 + Math.sin(k * Math.PI) * 1.4, lerp(from.z, to.z, k));
      } else {
        ball.visible = false; const B = 1 - thrower; hit[B] = 0.8; A.arms[1].rotation.x = 0;
        puff(to.x, 0.6, to.z, 14); if (Math.hypot(pl.x - to.x, pl.z - to.z) < 14) { Sound.poof(0.3); if (Math.random() < 0.5) setTimeout(() => Sound.giggle(), 300); }
        phase = -0.6 - Math.random() * 0.8; thrower = B;
      }
      kids.forEach((k, i) => {
        hit[i] = Math.max(0, hit[i] - dt);
        k.body.rotation.z = hit[i] > 0 ? Math.sin(hit[i] * 12) * 0.25 : 0;
        k.body.position.y = hit[i] > 0 ? Math.abs(Math.sin(hit[i] * 8)) * 0.15 : Math.abs(Math.sin(tq * 3 + i)) * 0.04;
        if (i !== thrower || phase < 0) { k.arms[1].rotation.x = approach(k.arms[1].rotation.x, hit[i] > 0 ? -2.4 : -0.3, 6, dt); k.arms[0].rotation.x = hit[i] > 0 ? -2.4 : -0.3; }
      });
    });
  }
  // a flock now and then, high over the roofs
  {
    const fl = new THREE.Group(); root.add(fl); const wings = [];
    const wm = MAT.col('#2a2840');
    for (let i = 0; i < 11; i++) {
      const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, b = new THREE.Group();
      b.position.set(side * row * 0.9, (Math.random() - 0.5) * 0.4, -row * 0.9); fl.add(b);
      for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), wm); w.geometry.translate(s * 0.21, 0, 0); b.add(w); wings.push([w, s, Math.random() * 6]); }
      const bd = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.26), wm); b.add(bd);
    }
    fl.visible = false; let next = 12, k = 0, dir = 1, from = V3(), to = V3();
    upd((t, dt, pl) => {
      if (!fl.visible) { next -= dt; if (next > 0) return; fl.visible = true; k = 0; dir = Math.random() < 0.5 ? 1 : -1; from.set(pl.x - dir * 70, 17 + Math.random() * 5, pl.z - 18 - Math.random() * 14); to.set(pl.x + dir * 70, from.y + 3, pl.z - 10 - Math.random() * 20); fl.rotation.y = Math.atan2(to.x - from.x, to.z - from.z); }
      k += dt / 22; fl.position.lerpVectors(from, to, k);
      const tq = Math.floor(t * 12) / 12;
      for (const [w, s, p] of wings) w.rotation.z = Math.sin(tq * 9 + p) * 0.6 * s;
      if (k >= 1) { fl.visible = false; next = 25 + Math.random() * 25; }
    });
  }

  return Q;
}
