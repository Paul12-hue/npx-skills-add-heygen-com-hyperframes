// Snowfall Lane: game loop, camera, input, lights, transitions.
import * as THREE from '../vendor/three.module.min.js';
import { T } from './tex.js';
import { PaintFX } from './paintfx.js';
import { Fox } from './chars.js';
import { Particles, V3 } from './build.js';
import { buildVillage, walkY, zMin, STREET } from './world.js';
import { buildRoom, ROOM } from './rooms.js';
import { setupCozyVideo } from './cozyvid.js';

const canvas = document.getElementById('c');
const touch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const fx = new PaintFX(renderer);
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 260);

// overlay for prompts
const ui = document.createElement('canvas'); ui.id = 'ui';
Object.assign(ui.style, { position: 'fixed', inset: '0', width: '100vw', height: '100dvh', pointerEvents: 'none', zIndex: 2 });
document.body.appendChild(ui);
const uctx = ui.getContext('2d');

let quality = 1;
function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  const maxH = (touch ? 900 : 1200) * quality;
  const s = Math.min(dpr, maxH / h);
  const W = Math.max(320, Math.round(w * s)), H = Math.max(180, Math.round(h * s));
  renderer.setSize(W, H, false); fx.setSize(W, H);
  G.pointScale = H * 1.07;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const us = Math.min(devicePixelRatio || 1, 2); ui.width = w * us; ui.height = h * us; uctx.setTransform(us, 0, 0, us, 0, 0);
}
addEventListener('resize', resize);

// ------------------------------------------------------------ game state
const G = window.G = { time: 0, wind: 0.6, choirT: 0, mode: 'out', fade: 1, fadeTarget: 0, busy: false };
const outdoor = new THREE.Scene();
outdoor.background = new THREE.Color('#1c1f48');
outdoor.fog = new THREE.Fog('#454679', 30, 120);
const hemiOut = new THREE.HemisphereLight('#9aa4e8', '#4a3f5e', 1.5); outdoor.add(hemiOut);
const moon = new THREE.DirectionalLight('#b8c4ff', 1.1); moon.position.set(-30, 50, 40); outdoor.add(moon);
// sky dome: painted panorama, drawn behind everything
{
  const tex = T.sky();
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(200, 200, 150, 48, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.position.y = 40; sky.renderOrder = -10; outdoor.add(sky); G.sky = sky;
  const moonD = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color: '#fff4d8', depthWrite: false, fog: false, transparent: true }));
  moonD.scale.set(26, 26, 1); moonD.position.set(-60, 75, -150); moonD.renderOrder = -9; outdoor.add(moonD);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshBasicMaterial({ color: '#fff6e0', fog: false, depthWrite: false })); disc.position.copy(moonD.position); disc.lookAt(0, 0, 0); disc.renderOrder = -8; outdoor.add(disc);
}
G.soft = new Particles(outdoor, 2200, false, T.puff());
G.glow = new Particles(outdoor, 500, true, T.glow());
// little hearts and music notes that float up when something is happy
function shapeTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.strokeStyle = 'rgba(40,24,48,0.9)'; x.lineWidth = 4; x.lineJoin = 'round'; draw(x); const t = new THREE.CanvasTexture(c); return t; }
G.hearts = new Particles(outdoor, 160, false, shapeTex((x) => { x.beginPath(); x.moveTo(32, 54); x.bezierCurveTo(4, 34, 10, 8, 32, 22); x.bezierCurveTo(54, 8, 60, 34, 32, 54); x.stroke(); x.fill(); }));
G.notes = new Particles(outdoor, 120, false, shapeTex((x) => { x.beginPath(); x.ellipse(22, 46, 11, 8, -0.4, 0, 7); x.stroke(); x.fill(); x.fillRect(29, 10, 5, 36); x.beginPath(); x.moveTo(31, 10); x.quadraticCurveTo(50, 14, 48, 30); x.lineTo(44, 28); x.quadraticCurveTo(44, 20, 31, 18); x.fill(); }));
G.love = (x, y, z, n = 6) => { for (let i = 0; i < n; i++) setTimeout(() => G.hearts.emit({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 0.3, vy: 0.7 + Math.random() * 0.3, life: 1.8, size: 0.2 + Math.random() * 0.08, col: [1, 0.45, 0.5], jitter: 0.6 }), i * 120); };
G.tune = (x, y, z, n = 6) => { for (let i = 0; i < n; i++) setTimeout(() => G.notes.emit({ x: x + (Math.random() - 0.5) * 0.3, y, z, vx: (Math.random() - 0.5) * 0.5, vy: 0.5 + Math.random() * 0.3, life: 2.2, size: 0.2, col: [1, 0.9, 0.55], jitter: 0.8 }), i * 260); };
const W = buildVillage(outdoor, G); G.W = W; G.cam = camera; setupCozyVideo(G);

// light pool: a few real point lights handed to the nearest glowing things
const POOL = [];
for (let i = 0; i < 8; i++) { const L = new THREE.PointLight('#ffb060', 0, 8, 1.6); outdoor.add(L); POOL.push({ L, src: null, cur: 0 }); }

// falling snow around the camera
const SNOW_N = touch ? 3200 : 5000;
const snowGeo = new THREE.BufferGeometry(), sp = new Float32Array(SNOW_N * 3), sv = new Float32Array(SNOW_N);
for (let i = 0; i < SNOW_N; i++) { sp[i * 3] = (Math.random() - 0.5) * 40; sp[i * 3 + 1] = Math.random() * 18; sp[i * 3 + 2] = (Math.random() - 0.5) * 40; sv[i] = 0.5 + Math.random(); }
snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: T.glow(), size: 0.16, transparent: true, depthWrite: false, color: '#f4f4ff', opacity: 0.95 }));
snow.frustumCulled = false; outdoor.add(snow);
// big soft flakes drifting right past the lens
const BIG_N = 220, bigGeo = new THREE.BufferGeometry(), bp = new Float32Array(BIG_N * 3);
for (let i = 0; i < BIG_N; i++) { bp[i * 3] = (Math.random() - 0.5) * 14; bp[i * 3 + 1] = Math.random() * 10; bp[i * 3 + 2] = (Math.random() - 0.5) * 14; }
bigGeo.setAttribute('position', new THREE.BufferAttribute(bp, 3));
const bigSnow = new THREE.Points(bigGeo, new THREE.PointsMaterial({ map: T.glow(), size: 0.42, transparent: true, depthWrite: false, color: '#ffffff', opacity: 0.7 }));
bigSnow.frustumCulled = false; outdoor.add(bigSnow);

// the player
const fox = G.fox = new Fox(outdoor);
const pl = G.player = { x: -27.5, z: 1.6, yaw: Math.PI, speed: 0, vx: 0, vz: 0, pose: 'stand', poseT: 0, snow: 0.2, yOff: 0, view: null, stepT: 0,
  faceTo(x, z) { this.yaw = Math.atan2(x - this.x, z - this.z); } };

// ------------------------------------------------------------ rooms
const rooms = {};
let room = null, scene = outdoor, retDoor = null;
function getRoom(kind) {
  if (!rooms[kind]) {
    const s = new THREE.Scene(); s.background = new THREE.Color('#0e0a12'); s.fog = new THREE.Fog('#2a1a18', 18, 40);
    s.add(new THREE.HemisphereLight('#ffe0c0', '#6a4a40', 2.3));
    const d = new THREE.DirectionalLight('#ffd8b0', 0.8); d.position.set(2, 6, 8); s.add(d);
    rooms[kind] = buildRoom(kind, s, G);
  }
  return rooms[kind];
}
function moveShared(s) { for (const p of POOL) s.add(p.L); s.add(fox.root); for (const P of [G.soft, G.glow, G.hearts, G.notes]) { s.add(P.points); P.clear(); } }
function transition(fn) {
  if (G.busy) return; G.busy = true; G.fadeTarget = 1;
  setTimeout(() => { fn(); G.fadeTarget = 0; setTimeout(() => { G.busy = false; }, 450); }, 520);
}
G.sitAt = (x, z, yaw, y, view = null) => { pl.seat = { x, z, yaw, y, view, ex: pl.x, ez: pl.z, eyaw: pl.yaw, t: 0, mode: 'in' }; pl.poseT = 0; Sound.creak && Sound.creak(0.25); };
G.enter = (kind, id) => {
  Sound.door(true);
  transition(() => {
    const R = getRoom(kind); room = R; scene = R.scene; G.mode = 'in';
    retDoor = W.doors[id];
    moveShared(R.scene);
    pl.x = R.spawn.x; pl.z = R.spawn.z; pl.yaw = R.spawn.yaw; pl.pose = 'stand'; pl.view = null; pl.yOff = 0; pl.seat = null; pl.vx = pl.vz = 0;
    G.wetT = 9; snapCam = true;
    if (kind === 'bakery') Sound.shopBell(); else Sound.door(false);
  });
};
G.exit = () => {
  Sound.door(true);
  transition(() => {
    room = null; scene = outdoor; G.mode = 'out'; moveShared(outdoor);
    const o = retDoor && retDoor.out; if (o) { pl.x = o.x; pl.z = o.z; } else if (retDoor) { pl.x = retDoor.x; pl.z = retDoor.z + 0.4; }
    pl.yaw = o ? o.yaw : 0; pl.pose = 'stand'; pl.yOff = 0; pl.seat = null; pl.view = null; snapCam = true; camYaw = camYawT = pl.yaw;
    setTimeout(() => Sound.door(false), 200);
  });
};

// ------------------------------------------------------------ input
const keys = {};
let stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }, camYaw = 0, camYawT = 0, camH = 3.6, camDist = 8.5, lastDrag = -9, look = { id: null, x: 0, y: 0 };
addEventListener('keydown', (e) => { keys[e.code] = true; if (['KeyE', 'Space', 'Enter'].includes(e.code)) { act(); e.preventDefault(); } if (e.code === 'KeyM') toggleMute(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
const zone = document.getElementById('stickzone'), base = document.getElementById('stickbase'), knob = document.getElementById('knob');
zone.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; stick.id = t.identifier; stick.ox = t.clientX; stick.oy = t.clientY; base.style.left = t.clientX + 'px'; base.style.top = t.clientY + 'px'; base.classList.add('on'); e.preventDefault(); }, { passive: false });
addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === stick.id) { let dx = t.clientX - stick.ox, dy = t.clientY - stick.oy; const d = Math.hypot(dx, dy), m = 50; if (d > m) { dx *= m / d; dy *= m / d; } stick.x = dx / m; stick.y = dy / m; knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; }
    if (t.identifier === look.id) { camYawT -= (t.clientX - look.x) * 0.008; camH = clamp(camH + (t.clientY - look.y) * 0.02, 1.8, 7); look.x = t.clientX; look.y = t.clientY; lastDrag = G.time; }
  }
}, { passive: false });
addEventListener('touchend', (e) => { for (const t of e.changedTouches) { if (t.identifier === stick.id) { stick.id = null; stick.x = stick.y = 0; base.classList.remove('on'); knob.style.transform = ''; } if (t.identifier === look.id) look.id = null; } });
canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; if (look.id === null) { look.id = t.identifier; look.x = t.clientX; look.y = t.clientY; } }, { passive: true });
let mdown = false, mx = 0;
canvas.addEventListener('mousedown', (e) => { mdown = true; mx = e.clientX; });
addEventListener('mouseup', () => { mdown = false; });
let my = 0;
canvas.addEventListener('mousedown', (e) => { my = e.clientY; });
addEventListener('mousemove', (e) => { if (mdown) { camYawT -= (e.clientX - mx) * 0.006; camH = clamp(camH + (e.clientY - my) * 0.015, 1.8, 7); mx = e.clientX; my = e.clientY; lastDrag = G.time; } });
const actbtn = document.getElementById('actbtn'), acticon = document.getElementById('acticon').getContext('2d');
actbtn.addEventListener('touchstart', (e) => { actbtn.classList.add('press'); act(); e.preventDefault(); }, { passive: false });
actbtn.addEventListener('touchend', () => actbtn.classList.remove('press'));

// ------------------------------------------------------------ interaction
let near = null, lastIcon = '';
function findNear() {
  const list = room ? room.acts : W.acts; let best = null, bd = 1e9;
  for (const a of list) { if (a.when && !a.when()) continue; const d = Math.hypot(pl.x - a.pos.x, pl.z - a.pos.z); if (d < a.r && d < bd) { bd = d; best = a; } }
  return best;
}
function puffAt(x, z, n) { const y = room ? 0 : walkY(x, z); for (let i = 0; i < n; i++) G.soft.emit({ x: x + (Math.random() - 0.5) * 0.4, y: y + 0.05, z: z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 1.4, vy: 0.4 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 1.4, grav: -4, drag: 1.2, life: 0.7, size: 0.07, col: [0.95, 0.96, 1], a: 0.8, floor: y + 0.03 }); }
function act() {
  if (!G.started || G.busy) return;
  if (!near) return;
  const a = near, before = pl.pose;
  a.go(pl); a.flash = 1;
  if (a.icon === 'door' || a.icon === 'sit') return;
  // every press gets an answer: the fox reaches out, sparkles pop, the camera looks at the thing
  if (pl.pose === before && pl.pose !== 'warm') { pl.pose = 'toss'; pl.poseT = 0; pl.poseDur = 0.7; }
  const gy = room ? 0 : walkY(a.pos.x, a.pos.z), fy = gy + a.py * 0.55, ax = a.at ? a.at.x : a.pos.x, az = a.at ? a.at.z : a.pos.z;
  for (let i = 0; i < 22; i++) { const an = i / 22 * 6.283; G.glow.emit({ x: ax + Math.cos(an) * 0.15, y: fy, z: az + Math.sin(an) * 0.15, vx: Math.cos(an) * 1.6, vy: (Math.random() - 0.3) * 1.4, vz: Math.sin(an) * 1.6, drag: 3, life: 0.7 + Math.random() * 0.4, size: 0.06, col: [1, 0.85, 0.5] }); }
  G.focus = { x: ax, y: fy, z: az, t: 2.4 };
}

// ------------------------------------------------------------ physics
function collide(nx, nz) {
  const rad = 0.3, boxes = room ? room.boxes : W.boxes, circles = room ? room.circles : W.circles;
  for (const b of boxes) {
    if (nx > b.x0 - rad && nx < b.x1 + rad && nz > b.z0 - rad && nz < b.z1 + rad) {
      const dl = nx - (b.x0 - rad), dr = b.x1 + rad - nx, dt = nz - (b.z0 - rad), db = b.z1 + rad - nz, m = Math.min(dl, dr, dt, db);
      if (m === dl) nx = b.x0 - rad; else if (m === dr) nx = b.x1 + rad; else if (m === dt) nz = b.z0 - rad; else nz = b.z1 + rad;
    }
  }
  for (const c of circles) { const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), r = c.r + rad; if (d < r && d > 1e-4) { nx = c.x + dx / d * r; nz = c.z + dz / d * r; } }
  if (room) { nx = clamp(nx, ROOM.x0, ROOM.x1); nz = clamp(nz, ROOM.z0, ROOM.z1); }
  else { nx = clamp(nx, STREET.x0, STREET.x1); nz = clamp(nz, zMin(nx), STREET.z1); }
  return [nx, nz];
}
function surface() {
  if (!room) { if (Math.abs(pl.x + 48.5) < 4.3 && pl.z > -5 && pl.z < 6) return 'stone'; return 'snow'; }
  if (room.kind === 'bakery') return 'stone';
  return 'wood';
}
function placePrint(wet) {
  const P = wet ? room && room.prints : W.prints; if (!P) return;
  const side = (P._s = -(P._s || 1)), yaw = pl.yaw, px = pl.x + Math.cos(yaw) * side * 0.1, pz = pl.z - Math.sin(yaw) * side * 0.1;
  const i = P.next; P.next = P.next + 1 >= P.N ? P.fixed : P.next + 1;
  P.put(i, px, pz, yaw, 0.8); P.mesh.count = Math.max(P.mesh.count, i + 1); P.mesh.instanceMatrix.needsUpdate = true;
}
function roomPrints(R) {
  if (R.prints) return;
  const N = 40, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.24), new THREE.MeshBasicMaterial({ map: T.sil('print'), color: '#3a3050', transparent: true, opacity: 0.5, depthWrite: false }), N);
  mesh.count = 0; R.group.add(mesh);
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  R.prints = { mesh, N, fixed: 0, next: 0, put(i, x, z, yaw, s) { q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, yaw + Math.PI, 'YXZ')); M4.compose(V3(x, 0.015, z), q, V3(s, s, s)); mesh.setMatrixAt(i, M4); } };
}

// ------------------------------------------------------------ camera
let snapCam = true;
const camPos = V3(0, 4, 10), camLook = V3(0, 1, 0);
function camBlocked(x, z) {
  for (const b of W.boxes) if (x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3) return true;
  for (const c of W.circles) if (c.r >= 0.6 && Math.hypot(x - c.x, z - c.z) < c.r + 0.9) return true;
  return false;
}
function updateCamera(dt) {
  if (keys.KeyQ) { camYawT += dt * 1.8; lastDrag = G.time; }
  if (keys.KeyR) { camYawT -= dt * 1.8; lastDrag = G.time; }
  let tp, tl;
  if (room) {
    const cx = clamp(pl.x, -3.2, 3.2);
    tp = V3(cx * 0.8, 2.7, Math.min(pl.z + 6.0, 7.2)); tl = V3(cx * 0.92, 1.15, pl.z - 1.6);
    camera.fov = approach(camera.fov, 52, 20, dt);
  } else {
    // follow behind the fox when it walks forward and the player isn't steering the view
    if (G.time - lastDrag > 1.5 && pl.speed > 0.8 && !pl.view) {
      const behind = pl.yaw + Math.PI; let d = behind - camYawT; d = Math.atan2(Math.sin(d), Math.cos(d));
      const fwd = Math.cos(d); camYawT += d * Math.min(1, dt * 1.1) * fwd * fwd;
    }
    let d = camYawT - camYaw; camYaw += d * Math.min(1, dt * 6);
    let yaw = camYaw, dist = 8.5, h = camH;
    if (pl.view) { yaw = pl.view.yaw; dist = pl.view.dist; h = pl.view.h; }
    const gy = walkY(pl.x, pl.z), fx0 = pl.x, fz0 = pl.z;
    // pull in when a house stands between the fox and the camera
    let free = dist;
    for (let s = 0.8; s <= dist; s += 0.3) if (camBlocked(fx0 + Math.sin(yaw) * s, fz0 + Math.cos(yaw) * s)) { free = Math.max(1.8, s - 0.5); break; }
    camDist = free < camDist ? approach(camDist, free, 25, dt) : approach(camDist, free, 2.5, dt);
    const k = camDist / dist;
    tp = V3(fx0 + Math.sin(yaw) * camDist, gy + 1.6 + (h - 1.6) * (0.4 + 0.6 * k), fz0 + Math.cos(yaw) * camDist);
    tp.y = Math.max(tp.y, walkY(tp.x, tp.z) + 1.2);
    tl = V3(fx0 - Math.sin(yaw) * 1.5 * k, gy + 1.1, fz0 - Math.cos(yaw) * 1.5 * k);
    camera.fov = approach(camera.fov, 52, 20, dt);
  }
  if (G.focus && G.focus.t > 0) { // glance at whatever was just touched
    const f = G.focus; f.t -= dt; const k = Math.min(1, f.t * 1.5) * 0.45;
    tl.x += (f.x - tl.x) * k; tl.y += (f.y - tl.y) * k; tl.z += (f.z - tl.z) * k;
    tp.x += (f.x - tp.x) * k * 0.35; tp.z += (f.z - tp.z) * k * 0.35; if (!room) tp.y = Math.max(tp.y, walkY(tp.x, tp.z) + 1.2);
  }
  // the fireside film: slow drifting shots while the fox sits in the cosy nook
  if (G.cozy && !room) {
    const C = G.cozy, seat = pl.seat;
    if (!seat || seat.mode === 'out') { G.cozy = null; G.fadeTarget = 0; snapCam = true; document.body.classList.remove('cozy'); G.cozyVidStop && G.cozyVidStop(); }
    else if (seat.mode === 'sat') {
      document.body.classList.add('cozy');
      const shots = G.cozyShots, S = shots[C.shot % shots.length];
      C.st += dt; const k = smooth(clamp(C.st / S.dur, 0, 1));
      const a = (v0, v1) => V3(lerp(v0[0], v1[0], k), lerp(v0[1], v1[1], k), lerp(v0[2], v1[2], k));
      tp = a(S.p0, S.p1); tl = a(S.l0, S.l1);
      if (S.train && W.train && Math.abs(W.train.z) < 60) { tl.set(W.train.x, W.train.y, W.train.z); }
      tp.y += Math.sin(G.time * 0.4) * 0.05; // a breath of handheld drift
      camera.fov = approach(camera.fov, 46, 2, dt);
      G.fadeTarget = C.st > S.dur - 0.9 || C.st < 0.25 ? 1 : 0;
      if (C.st === dt || C.jump) { snapCam = true; C.jump = false; }
      if (C.st >= S.dur) { C.st = 0; C.shot++; C.jump = true; }
      G.cozySong = S.song;
    }
  }
  if (snapCam) { camPos.copy(tp); camLook.copy(tl); snapCam = false; camYaw = camYawT; }
  if (G.cozy && G.cozy.jump === false && pl.seat && pl.seat.mode === 'sat') { camPos.lerp(tp, 1 - Math.exp(-dt * 2)); camLook.lerp(tl, 1 - Math.exp(-dt * 2)); camera.position.copy(camPos); camera.lookAt(camLook); camera.updateProjectionMatrix(); G.cam = camera; return; }
  camPos.lerp(tp, 1 - Math.exp(-dt * 6)); camLook.lerp(tl, 1 - Math.exp(-dt * 8));
  camera.position.copy(camPos); camera.lookAt(camLook); camera.updateProjectionMatrix(); G.cam = camera;
}

// ------------------------------------------------------------ lights
let poolT = 0;
function updateLights(dt, t) {
  const list = room ? room.lights : W.lights;
  poolT -= dt;
  if (poolT <= 0) {
    poolT = 0.3;
    const ref = room ? V3(pl.x, 1, pl.z) : G.cozy ? camLook.clone().lerp(camera.position, 0.4) : V3((pl.x + camera.position.x) / 2, 1, (pl.z * 2 + camera.position.z) / 3 - 2);
    const cand = list.filter((s) => s.power > 0.01).map((s) => ({ s, d: s.pos.distanceToSquared(ref) - s.power * 4 })).sort((a, b) => a.d - b.d).slice(0, POOL.length).map((o) => o.s);
    // keep lights on the same source where possible to avoid pops
    const free = POOL.filter((p) => !cand.includes(p.src)); for (const p of free) p.src = null;
    for (const s of cand) if (!POOL.some((p) => p.src === s)) { const p = POOL.find((q) => !q.src); if (p) { p.src = s; p.cur = 0; } }
  }
  for (const p of POOL) {
    const s = p.src;
    if (!s) { p.cur = approach(p.cur, 0, 6, dt); p.L.intensity = p.cur; continue; }
    const fl = s.flick ? 1 - s.flick * 0.35 * (0.5 + 0.5 * noise1(t * 9 + s.pos.x, 2)) : 1;
    const target = s.power * fl * (room ? 14 : 9);
    p.cur = approach(p.cur, target, 30, dt);
    p.L.intensity = p.cur * 0.66; p.L.position.copy(s.pos); p.L.color.copy(s.col); p.L.distance = s.dist * 1.6; p.L.decay = 0.9; // soft falloff: no blown-out hot spots on nearby tables
  }
}

// ------------------------------------------------------------ prompts
const proj = V3();
function drawUI(dt) {
  const w = innerWidth, h = innerHeight; uctx.clearRect(0, 0, w, h);
  if (G.cozy && pl.seat && pl.seat.mode === 'sat') { near = null; return; } // the film plays without any prompts
  near = G.started && !G.busy ? findNear() : null;
  if (pl.pose === 'sit' && near && near.icon === 'sit') near = null;
  const list = room ? room.acts : W.acts;
  for (const a of list) {
    a.vis = approach(a.vis || 0, a === near ? 1 : 0, 6, dt);
    a.flash = Math.max(0, (a.flash || 0) - dt * 2);
    if (a.vis < 0.02) continue;
    proj.set(a.pos.x, (room ? 0 : walkY(a.pos.x, a.pos.z)) + a.py, a.pos.z).project(camera);
    if (proj.z > 1) continue;
    const x = (proj.x * 0.5 + 0.5) * w, y = (-proj.y * 0.5 + 0.5) * h - Math.sin(G.time * 3) * 3;
    drawIcon(uctx, a.icon, x, y, 1.35 + a.flash * 0.5, a.vis);
  }
  drawQuests(w, h);
  if (touch) {
    const ic = near ? near.icon : '';
    actbtn.classList.toggle('ready', !!near);
    if (ic !== lastIcon) { lastIcon = ic; acticon.clearRect(0, 0, 64, 64); if (ic) drawIcon(acticon, ic, 32, 32, 2.1, 1); }
  }
}

// speech bubbles with a picture of the wish, and a small row of quests in the corner
function bubbleAt(x, y, icon, a, s, pips) {
  uctx.save(); uctx.globalAlpha = a; uctx.fillStyle = 'rgba(30,24,48,0.78)';
  uctx.beginPath(); uctx.moveTo(x - 6 * s, y + 11 * s); uctx.lineTo(x + 2 * s, y + 22 * s); uctx.lineTo(x + 6 * s, y + 10 * s); uctx.fill(); uctx.restore();
  drawIcon(uctx, icon, x, y, s, a);
  if (pips) { const [g, n] = pips; for (let i = 0; i < n; i++) { uctx.globalAlpha = a; uctx.fillStyle = i < g ? '#ffd890' : 'rgba(255,231,176,0.3)'; uctx.beginPath(); uctx.arc(x + (i - (n - 1) / 2) * 7 * s * 0.8, y - 17 * s, 2.2 * s, 0, 7); uctx.fill(); } uctx.globalAlpha = 1; }
}
function drawQuests(w, h) {
  const Qs = G.quests; if (!Qs || !G.started) return;
  const list = room ? (Qs.room[room.kind] ? Qs.room[room.kind]() : []) : Qs.bubbles.map((b) => b.get()).filter(Boolean);
  for (const b of list) {
    const d = Math.hypot(b.x - pl.x, b.z - pl.z), far = room ? 12 : 18;
    if (d > far) continue;
    proj.set(b.x, b.y, b.z).project(camera); if (proj.z > 1 || Math.abs(proj.x) > 1.1 || Math.abs(proj.y) > 1.1) continue;
    const a = clamp((far - d) / 5, 0, 1) * (b.a ?? 1) * (near && Math.hypot(near.pos.x - b.x, near.pos.z - b.z) < 1.6 ? 0.25 : 0.95);
    const x = (proj.x * 0.5 + 0.5) * w, y = (-proj.y * 0.5 + 0.5) * h - Math.sin(G.time * 2 + b.x) * 2;
    bubbleAt(x, y, b.icon, a, (b.small ? 1.05 : 1.3) * clamp(1.4 - d / 20, 0.75, 1.3), b.pips);
  }
  // corner: running quests with progress, hearts for finished ones
  const run = Qs.list.filter((q) => q.state === 'active');
  let y = 34; const x0 = 28;
  if (Qs.hearts || run.length) {
    for (let i = 0; i < Qs.total; i++) { uctx.globalAlpha = i < Qs.hearts ? 0.95 : 0.3; drawMiniHeart(x0 - 8 + i * 15, 22, i < Qs.hearts); }
    uctx.globalAlpha = 1; y = 56;
  }
  for (const q of run) { drawIcon(uctx, q.icon, x0, y, 1, 0.9); for (let i = 0; i < q.need; i++) { uctx.fillStyle = i < q.got ? '#ffd890' : 'rgba(255,231,176,0.3)'; uctx.beginPath(); uctx.arc(x0 + 22 + i * 9, y, 3, 0, 7); uctx.fill(); } y += 32; }
}
function drawMiniHeart(x, y, full) {
  uctx.save(); uctx.translate(x, y); uctx.beginPath(); uctx.moveTo(0, 5); uctx.bezierCurveTo(-8, -1, -3, -7, 0, -2.5); uctx.bezierCurveTo(3, -7, 8, -1, 0, 5);
  if (full) { uctx.fillStyle = '#ff8a7a'; uctx.fill(); } uctx.strokeStyle = 'rgba(255,226,160,0.8)'; uctx.lineWidth = 1.2; uctx.stroke(); uctx.restore();
}

// ------------------------------------------------------------ main loop
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsCheck = 0;
G.fps = 60;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = G.time += dt;
  G.wind = 0.6 + 0.4 * noise1(t * 0.1, 7) + 0.3 * noise1(t * 0.43, 9);

  // ---- player movement
  let ix = 0, iz = 0;
  if (G.started && !G.busy) {
    ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x;
    iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y;
  }
  let im = Math.hypot(ix, iz); if (im > 1) { ix /= im; iz /= im; im = 1; }
  const run = keys.ShiftLeft || keys.ShiftRight || (touch && im > 0.92);
  const cy = room ? 0 : camYaw + (pl.view ? 0 : 0);
  const wx = ix * Math.cos(cy) + iz * Math.sin(cy), wz = -ix * Math.sin(cy) + iz * Math.cos(cy);
  const maxV = (run ? 4.3 : 2.3) * (room ? 0.85 : 1) * (pl.snow > 0 && !room ? 1 : 1);
  const tvx = wx * maxV * im, tvz = wz * maxV * im;
  const acc = im > 0.05 ? 9 : 12;
  pl.vx = approach(pl.vx, tvx, acc, dt); pl.vz = approach(pl.vz, tvz, acc, dt);
  // sitting: hop up into the seat, stay there (no collision pushing us off), hop back down when moving
  const seat = pl.seat;
  if (seat) {
    pl.vx = pl.vz = 0;
    if (seat.mode === 'in') {
      seat.t = Math.min(1, seat.t + dt / 0.5); const k = smooth(seat.t);
      pl.x = lerp(seat.ex, seat.x, k); pl.z = lerp(seat.ez, seat.z, k);
      pl.yOff = seat.y * k + Math.sin(k * Math.PI) * 0.28;
      let d = seat.yaw - seat.eyaw; d = Math.atan2(Math.sin(d), Math.cos(d)); pl.yaw = seat.eyaw + d * k;
      pl.pose = seat.t < 0.55 ? 'stand' : 'sit'; if (seat.t < 0.6) pl.poseT = 0;
      if (seat.t >= 1) { seat.mode = 'sat'; if (seat.view) pl.view = seat.view; }
    } else if (seat.mode === 'sat') {
      if (pl.pose !== 'sit') pl.pose = 'sit';
      if (im > 0.1) { seat.mode = 'out'; seat.t = 0; pl.view = null; pl.pose = 'stand'; }
    } else {
      seat.t = Math.min(1, seat.t + dt / 0.35); const k = smooth(seat.t);
      pl.x = lerp(seat.x, seat.ex, k); pl.z = lerp(seat.z, seat.ez, k);
      pl.yOff = seat.y * (1 - k) + Math.sin(k * Math.PI) * 0.22; pl.pose = 'stand';
      if (seat.t >= 1) { pl.seat = null; pl.yOff = 0; }
    }
    im = 0;
  }
  if (im > 0.1 && pl.pose !== 'walk') { pl.pose = 'walk'; pl.poseDur = 0; pl.yOff = 0; pl.view = null; }
  const [nx, nz] = seat ? [pl.x, pl.z] : collide(pl.x + pl.vx * dt, pl.z + pl.vz * dt);
  pl.speed = Math.hypot(nx - pl.x, nz - pl.z) / Math.max(dt, 1e-4);
  pl.x = nx; pl.z = nz;
  if (pl.speed > 0.15) { const ty = Math.atan2(pl.vx, pl.vz); let d = ty - pl.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); pl.yaw += d * Math.min(1, dt * 10); }
  else if (pl.pose === 'walk') pl.pose = 'stand';
  pl.poseT += dt;
  if (pl.pose === 'knock' && pl.poseT > 1.3) pl.pose = 'stand';
  if (pl.pose === 'listen' && pl.poseT > 9) pl.pose = 'stand';
  if (pl.poseDur && pl.poseT > pl.poseDur) { if (pl.pose === 'happy' && !room) puffAt(pl.x, pl.z, 10); pl.pose = 'stand'; pl.poseDur = 0; }
  // standing still a while outdoors: look up and catch snowflakes
  G.idleT = pl.pose === 'stand' && pl.speed < 0.1 ? (G.idleT || 0) + dt : 0;
  if (!room && G.idleT > 7 && !fox.carry) { pl.pose = 'gaze'; pl.poseT = 0; G.idleT = 0; }
  // running kicks up powder
  if (!room && pl.pose === 'walk' && pl.speed > 3.4 && Math.random() < dt * 14) G.soft.emit({ x: pl.x - Math.sin(pl.yaw) * 0.3 + (Math.random() - 0.5) * 0.3, y: walkY(pl.x, pl.z) + 0.06, z: pl.z - Math.cos(pl.yaw) * 0.3 + (Math.random() - 0.5) * 0.3, vx: -pl.vx * 0.15 + (Math.random() - 0.5) * 0.6, vy: 0.6 + Math.random() * 0.8, vz: -pl.vz * 0.15 + (Math.random() - 0.5) * 0.6, grav: -4, drag: 1.2, life: 0.7, size: 0.06 + Math.random() * 0.06, col: [0.95, 0.96, 1], a: 0.8, floor: walkY(pl.x, pl.z) + 0.03 });
  // footsteps + prints
  if (pl.pose === 'walk' && pl.speed > 0.3) {
    pl.stepT -= dt * pl.speed * 1.35;
    if (pl.stepT <= 0) { pl.stepT = 1; Sound.step(surface(), 0, run ? 1.1 : 0.8); if (!room) placePrint(false); else if (G.wetT > 0) { roomPrints(room); placePrint(true); } }
  }
  // hat snow piles up outside, melts indoors or by a fire
  let fireAmt = 0;
  for (const f of (room ? room.fires : W.fires || [])) { const d = Math.hypot(pl.x - f.x, pl.z - f.z); fireAmt = Math.max(fireAmt, f.level * clamp(1 - d / f.range, 0, 1)); }
  if (room) { pl.snow = Math.max(0, pl.snow - dt * (0.05 + fireAmt * 0.2)); if (pl.snow > 0.05 && Math.random() < dt * 2) G.soft.emit({ x: pl.x, y: 1.3, z: pl.z, vy: -2, grav: -6, life: 0.5, size: 0.03, col: [0.7, 0.8, 1], a: 0.8, floor: 0.02 }); }
  else { pl.snow = clamp(pl.snow + dt * (pl.speed < 0.2 ? 0.02 : 0.008) - (pl.pose === 'warm' ? dt * 0.25 : 0) - fireAmt * dt * 0.1, 0, 1); if (pl.pose === 'warm' && pl.snow > 0.02 && Math.random() < dt * 3) G.soft.emit({ x: pl.x, y: 1.4, z: pl.z, vy: 0.4, life: 1.5, size: 0.15, grow: 0.2, a: 0.25, col: [1, 1, 1] }); }
  G.wetT = Math.max(0, (G.wetT || 0) - dt);
  const gy = room ? 0 : walkY(pl.x, pl.z);
  fox.pos.set(pl.x, gy + pl.yOff, pl.z); fox.yaw = pl.yaw;
  // characters move "on twos": 12 drawings a second, like hand-made animation
  G.animAcc = (G.animAcc || 0) + dt;
  if (G.animAcc >= 1 / 12) { fox.animate(Math.floor(t * 12) / 12, G.animAcc, pl.speed, pl.pose, pl.poseT, pl.snow); G.animAcc = 0; }
  fox.shadow.visible = pl.yOff === 0;

  // ---- world updates
  const list = room ? room.upd : W.upd;
  for (const u of list) u(t, dt, pl, camera);
  if (!room) {
    // chimney smoke for chimneys near the view
    for (const c of W.chimneys) {
      if (Math.abs(c.pos.x - camera.position.x) > 50) continue;
      if (Math.random() < dt * c.amt * (c.far ? 1.2 : 3)) G.soft.emit({ x: c.pos.x, y: c.pos.y, z: c.pos.z, vy: 0.7 + Math.random() * 0.3, vx: 0.2, life: c.far ? 5 : 7, size: c.far ? 0.9 : 0.6, grow: 0.5, a: 0.3, col: [0.62, 0.62, 0.76], windK: 0.6, drag: 0.15, jitter: 0.3 });
    }
    // snow
    const p = snowGeo.attributes.position.array, cxp = camera.position.x, czp = camera.position.z;
    for (let i = 0; i < SNOW_N; i++) {
      let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      y -= dt * 1.05 * sv[i]; x += dt * (G.wind * 0.8 + Math.sin(t * sv[i] + i) * 0.3); z += dt * Math.cos(t * 0.7 + i) * 0.2;
      if (y < -1) y += 17;
      if (x - cxp > 20) x -= 40; else if (x - cxp < -20) x += 40;
      if (z - czp > 20) z -= 40; else if (z - czp < -20) z += 40;
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    }
    snowGeo.attributes.position.needsUpdate = true;
    for (let i = 0; i < BIG_N; i++) { let x = bp[i * 3], y = bp[i * 3 + 1], z = bp[i * 3 + 2]; y -= dt * (0.5 + (i % 5) * 0.08); x += dt * (G.wind * 0.6 + Math.sin(t * 0.8 + i) * 0.4); if (y < walkY(cxp, czp) - 1) y += 10; if (x - cxp > 7) x -= 14; else if (x - cxp < -7) x += 14; if (z - czp > 7) z -= 14; else if (z - czp < -7) z += 14; bp[i * 3] = x; bp[i * 3 + 1] = y; bp[i * 3 + 2] = z; }
    bigGeo.attributes.position.needsUpdate = true;
    if (bigSnow.position.y === 0) bigSnow.position.y = 0;
    snow.position.y = Math.max(-2, walkY(cxp, czp) - 2);
    // now and then a clump of snow slides off a roof near you
    if (Math.random() < dt * 0.05) { const x = pl.x + (Math.random() - 0.5) * 14; for (let i = 0; i < 50; i++) G.soft.emit({ x: x + (Math.random() - 0.5) * 0.8, y: 4.4 + Math.random() * 0.4, z: -4.7, vx: (Math.random() - 0.5) * 0.3, vy: -0.5, vz: 0.6, grav: -7, drag: 0.5, life: 1.8, size: 0.07 + Math.random() * 0.06, col: [0.95, 0.96, 1], floor: 0.05 }); if (Math.abs(x - pl.x) < 9) setTimeout(() => Sound.poof(0.25), 500); }
    G.sky.position.x = camera.position.x * 0.9; G.sky.position.z = camera.position.z * 0.9;
  }
  G.soft.update(dt, G.wind); G.glow.update(dt, G.wind); G.hearts.update(dt, 0); G.notes.update(dt, 0);
  for (const m of [G.soft.mat, G.glow.mat, G.hearts.mat, G.notes.mat, W.bulbs && W.bulbs.mat, room && room.bulbs && room.bulbs.mat]) if (m) m.uniforms.scale.value = G.pointScale;
  updateLights(dt, t);
  updateCamera(dt);

  // ---- audio
  // while the film plays the air clears, so the far side of the valley can be seen
  if (outdoor.fog) { outdoor.fog.near = approach(outdoor.fog.near, G.cozy ? 70 : 30, 0.5, dt); outdoor.fog.far = approach(outdoor.fog.far, G.cozy ? 250 : 120, 0.5, dt); }
  Sound.update(dt, { song: room ? room.song || room.kind : G.cozy && G.cozySong ? G.cozySong : 'out', indoor: !!room, fire: fireAmt, musicVol: room ? 0.55 : G.cozy ? (G.cozyVid && G.cozyVid.playing ? 0 : 0.5) : 0.32, windMul: room ? 0.6 : 0.8 + G.wind * 0.4 });

  // ---- render
  G.fade = approach(G.fade, G.fadeTarget, 2.2, dt);
  fx.mat.uniforms.warmth.value = room ? 1.0 : 0.9; fx.mat.uniforms.glow.value = room ? 0.6 : 1.1; fx.mat.uniforms.exposure.value = room ? 1.3 : 1.05;
  fx.render(scene, camera, t, G.fade);
  drawUI(dt);

  // adaptive resolution: keep it smooth on phones
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 2) { G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsCheck++;
    if (G.fps < 42 && quality > 0.5) { quality -= 0.1; resize(); } else if (G.fps > 57 && quality < 1 && fpsCheck > 3) { quality = Math.min(1, quality + 0.05); resize(); } }
}

// ------------------------------------------------------------ title, mute
const title = document.getElementById('title'), mute = document.getElementById('mute');
function start() { if (G.started) return; Sound.init(); G.started = true; title.classList.add('gone'); document.body.classList.add('playing'); G.fadeTarget = 0; }
title.addEventListener('click', start); title.addEventListener('touchstart', () => start(), { passive: true }); title.addEventListener('touchend', (e) => { e.preventDefault(); start(); });
addEventListener('keydown', () => { if (!G.started) start(); });
function toggleMute() { Sound.init(); Sound.setMuted(!Sound.muted); mute.classList.toggle('off', Sound.muted); }
mute.addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
mute.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); toggleMute(); });
document.getElementById('rotate').addEventListener('click', (e) => e.currentTarget.classList.add('gone'));
document.addEventListener('visibilitychange', () => { if (!Sound.ctx) return; if (document.hidden) Sound.ctx.suspend(); else Sound.ctx.resume(); });

resize();
G.fade = 1; G.fadeTarget = 0.35;
requestAnimationFrame(frame);
G.debug = { heroDoors: () => Object.entries(W.doors).map(([id, d]) => ({ id, x: d.x, z: d.z - 0.9, yaw: 0 })), doors: () => (W.townDoors || []).map((d) => ({ x: d.pos.x, z: d.pos.z, yaw: d.yaw })), cam: (y) => { camYaw = camYawT = y; lastDrag = G.time + 3; }, walkY, renderer, scene: () => scene, room: () => room, collide: (x, z) => collide(x, z), near: () => findNear(), use: () => { near = findNear(); act(); return near && near.icon; } };
