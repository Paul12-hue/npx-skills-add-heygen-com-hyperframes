// Architecture layer: turns the gameplay boxes of every building into a real building that fits its
// surroundings. The walls and openings stay exactly as the map defines them (collision is unchanged);
// on top come roofs, window frames, sills, glass, shutters, balconies, awnings, signs, gutters,
// chimneys and rooftop clutter. Each map has its own building culture:
//   city   – downtown blocks: stone window surrounds, roller-shutter boxes, iron balconies, AC units,
//            shopfronts with awnings and signs, water tanks on flat roofs
//   suburb – family houses: tiled gable / hip roofs with overhang, chimney, gutters, shutters, porch roof
//   adobe  – desert compound: projecting wooden roof beams (vigas), timber lintels, iron grilles, canvas shade
//   modern – research labs: dark aluminium frames, glass, metal fascia and glass entrance canopies
// Everything is merged per material, so a whole map costs a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getMaterial, materialTile } from './textures.js';
import { MOBILE } from './device.js';

function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const CULTURE = { urban: 'city', rooftops: 'city', town: 'suburb', desert: 'adobe', facility: 'modern', warehouse: 'modern' };
const KIT_TRIMS = new Set(['urban', 'town', 'rooftops']); // facade.js already adds plinth, bands and crown there

// ------------------------------------------------------------------ textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function hash(a, b) { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }

// roof covering painted from a height field: colour map + matching normal map
function roofTextures(kind, color) {
  const S = MOBILE ? 256 : 512;
  const H = new Float32Array(S * S), C = new Float32Array(S * S);
  const base = new THREE.Color(color);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    let h, c;
    if (kind === 'clay') {
      // curved clay tiles: 10 columns, 6 courses; each course overlaps the one below it
      const row = Math.floor(v * 6), fy = v * 6 - row;
      const col = Math.floor(u * 10 + (row % 2) * 0.5), fx = u * 10 + (row % 2) * 0.5 - col;
      const arch = Math.sqrt(Math.max(0, Math.sin(Math.PI * fx)));
      h = arch * (0.45 + 0.55 * fy);
      c = 0.62 + 0.38 * arch + (hash(col, row) - 0.5) * 0.28 - (fy < 0.07 ? 0.35 : 0);
    } else if (kind === 'slate') {
      const row = Math.floor(v * 9), fy = v * 9 - row;
      const col = Math.floor(u * 6 + (row % 2) * 0.5), fx = u * 6 + (row % 2) * 0.5 - col;
      h = 0.3 + 0.7 * fy - (fx < 0.03 || fx > 0.97 ? 0.4 : 0);
      c = 0.78 + (hash(col, row) - 0.5) * 0.3 - (fy < 0.06 ? 0.3 : 0) + (hash(x * 0.3, y * 0.3) - 0.5) * 0.06;
    } else { // standing-seam metal
      const fx = (u * 4) % 1;
      const rib = Math.max(0, 1 - Math.abs(fx - 0.5) * 30);
      h = rib;
      c = 0.85 + rib * 0.2 + (hash(Math.floor(u * 4), Math.floor(v * 3)) - 0.5) * 0.1 + (hash(x, y) - 0.5) * 0.04;
    }
    H[y * S + x] = h; C[y * S + x] = c;
  }
  const map = canvasTex(S, S, (g) => {
    const img = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const k = Math.max(0, C[i]);
      img.data[i * 4] = Math.min(255, base.r * 255 * k); img.data[i * 4 + 1] = Math.min(255, base.g * 255 * k);
      img.data[i * 4 + 2] = Math.min(255, base.b * 255 * k); img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  const nrm = canvasTex(S, S, (g) => {
    const img = g.createImageData(S, S), st = kind === 'metal' ? 3 : 5;
    const at = (x, y) => H[((y + S) % S) * S + ((x + S) % S)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * st, dy = (at(x, y + 1) - at(x, y - 1)) * st;
      const l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
      img.data[i] = (dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
  return { map, nrm };
}

function louvreTex(color) {
  return canvasTex(64, 128, (g, w, h) => {
    const c = new THREE.Color(color);
    g.fillStyle = '#' + c.getHexString(); g.fillRect(0, 0, w, h);
    for (let y = 8; y < h - 8; y += 7) {
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(6, y, w - 12, 2);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(6, y + 2, w - 12, 2);
    }
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
  });
}
function stripeTex(a, b) {
  return canvasTex(128, 16, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 16, 0, 16, h); }
  });
}
function signTex(text, bg, fg) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); g.globalAlpha = 1;
    g.fillStyle = fg; g.font = 'bold 76px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

// ------------------------------------------------------------------ geometry kit
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
class Kit {
  constructor(world) { this.world = world; this.parts = new Map(); this.mats = new Map(); this.owned = []; }
  own(o) { this.owned.push(o); return o; }
  mat(key, make) { if (!this.mats.has(key)) this.mats.set(key, make()); return this.mats.get(key); }
  push(material, geo, shadow = true) {
    const k = material.uuid + (shadow ? 's' : 'n');
    if (!this.parts.has(k)) this.parts.set(k, { material, shadow, list: [] });
    this.parts.get(k).list.push(geo);
  }
  static finish(g, tile) {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
      uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    return g;
  }
  // axis-aligned box in world coordinates, world-space UVs (tile in metres)
  box(material, x0, y0, z0, x1, y1, z1, tile = 1, shadow = true) {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    if (w < 1e-3 || h < 1e-3 || d < 1e-3) return;
    const g = new THREE.BoxGeometry(w, h, d).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.push(material, Kit.finish(g, tile), shadow);
  }
  geo(material, g, tile = 1, shadow = true) { this.push(material, Kit.finish(g, tile), shadow); }
  // planar polygon (3 or 4 points), turned to face `out`; UVs from the face's own axes
  poly(material, pts, out, tile = 2, uDir = null) {
    // drop repeated corners (a hip roof over a square plan meets in one point), Newell normal over all corners
    pts = pts.filter((p, i) => p.distanceToSquared(pts[(i + 1) % pts.length]) > 1e-8);
    if (pts.length < 3) return;
    const newell = (q) => {
      _n.set(0, 0, 0);
      for (let i = 0; i < q.length; i++) { const c = q[i], d = q[(i + 1) % q.length]; _n.x += (c.y - d.y) * (c.z + d.z); _n.y += (c.z - d.z) * (c.x + d.x); _n.z += (c.x - d.x) * (c.y + d.y); }
      return _n.normalize();
    };
    if (newell(pts).dot(out) < 0) pts = pts.slice().reverse();
    newell(pts);
    if (_n.lengthSq() < 0.5) return;
    const U = (uDir ? uDir.clone() : new THREE.Vector3(-_n.z, 0, _n.x)).normalize();
    if (U.lengthSq() < 1e-6) U.set(1, 0, 0);
    const V = new THREE.Vector3().crossVectors(_n, U).normalize();
    const tris = pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    const P = [], N = [], UV = [], CO = [];
    for (const i of tris) {
      const p = pts[i];
      P.push(p.x, p.y, p.z); N.push(_n.x, _n.y, _n.z); UV.push(p.dot(U) / tile, p.dot(V) / tile); CO.push(1, 1, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3));
    this.push(material, g, true);
  }
  build(group, quality) {
    let n = 0;
    for (const { material, shadow, list } of this.parts.values()) {
      const g = mergeGeometries(list, false);
      for (const l of list) l.dispose();
      if (!g) continue;
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.castShadow = shadow && quality !== 'low' && !material.transparent;
      m.receiveShadow = quality !== 'low';
      m.matrixAutoUpdate = false;
      if (material.userData.reflective) m.userData.reflective = true;
      group.add(m);
      this.owned.push(g);
      n++;
    }
    for (const m of this.mats.values()) this.owned.push(m);
    return n;
  }
}

// ------------------------------------------------------------------ materials
function materials(kit) {
  const std = (key, o) => kit.mat(key, () => new THREE.MeshStandardMaterial(o));
  const M = {
    wall: (key) => getMaterial(key, kit.world.quality),
    stone: () => getMaterial('trim', kit.world.quality),
    white: () => std('white', { color: 0xf1ede4, roughness: 0.5 }),
    alu: () => std('alu', { color: 0x2e3238, roughness: 0.32, metalness: 0.75, envMapIntensity: 1.4 }),
    iron: () => std('iron', { color: 0x24272b, roughness: 0.45, metalness: 0.7 }),
    zinc: () => std('zinc', { color: 0x8a9096, roughness: 0.35, metalness: 0.85, envMapIntensity: 1.3 }),
    timber: () => std('timber', { color: 0x6b4426, roughness: 0.75 }),
    beam: () => std('beam', { color: 0x5a3a22, roughness: 0.85 }),
    darkGlass: () => std('dglass', { color: 0x1d2730, roughness: 0.08, metalness: 0.4, envMapIntensity: 2.2 }),
    glass: () => kit.mat('glass', () => {
      const m = new THREE.MeshPhysicalMaterial({ color: 0xa8c0cc, roughness: 0.04, metalness: 0.05, ior: 1.5, transparent: true, opacity: 0.26, envMapIntensity: 2.6, depthWrite: false, side: THREE.DoubleSide });
      m.userData.reflective = true;
      return m;
    }),
    roof: (kind, color) => kit.mat('roof' + kind + color, () => {
      const t = roofTextures(kind, color);
      kit.own(t.map); kit.own(t.nrm);
      return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.nrm, normalScale: new THREE.Vector2(1.2, 1.2), roughness: kind === 'metal' ? 0.38 : kind === 'slate' ? 0.55 : 0.72, metalness: kind === 'metal' ? 0.7 : 0, side: THREE.DoubleSide, envMapIntensity: 1.2 });
    }),
    shutter: (color) => kit.mat('sh' + color, () => { const t = kit.own(louvreTex(color)); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); }),
    awning: (a, b) => kit.mat('aw' + a + b, () => new THREE.MeshStandardMaterial({ map: kit.own(stripeTex(a, b)), roughness: 0.85, side: THREE.DoubleSide })),
    sign: (text, bg, fg) => kit.mat('sg' + text, () => {
      const t = kit.own(signTex(text, bg, fg)); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.4 });
    }),
    leaf: () => std('leaf', { color: 0x4f7a34, roughness: 0.9 }),
    flower: (c) => std('fl' + c, { color: c, roughness: 0.8 }),
  };
  return M;
}

// a wall face of a building: u runs along the wall (world x for n/s, world z for w/e), d is the distance
// out of the wall's outer plane
function wallFace(bd, side) {
  const { x0, z0, x1, z1 } = bd;
  const ns = side === 'n' || side === 's';
  const plane = side === 'n' ? z0 : side === 's' ? z1 : side === 'w' ? x0 : x1;
  const sg = side === 'n' || side === 'w' ? -1 : 1;
  return {
    side, ns, base: ns ? x0 : z0, len: ns ? x1 - x0 : z1 - z0, normal: new THREE.Vector3(ns ? 0 : sg, 0, ns ? sg : 0),
    // box spanning u0..u1, y0..y1, d0..d1 (d out of the wall)
    box(kit, mat, u0, u1, y0, y1, d0, d1, tile = 1, shadow = true) {
      const a = plane + sg * d0, b = plane + sg * d1;
      if (ns) kit.box(mat, u0, y0, a, u1, y1, b, tile, shadow); else kit.box(mat, a, y0, u0, b, y1, u1, tile, shadow);
    },
    p(u, y, d) { return ns ? new THREE.Vector3(u, y, plane + sg * d) : new THREE.Vector3(plane + sg * d, y, u); },
  };
}

// openings of a building, as the map builder cut them
function openings(bd) {
  const out = [];
  for (const side of ['n', 's', 'w', 'e']) {
    const f = wallFace(bd, side);
    for (let fl = 0; fl < bd.floors; fl++) {
      const doors = [];
      for (const d of bd.doors || []) if (d.side === side && (d.floor || 0) === fl) {
        const w = d.w || 2;
        const o = { kind: 'door', face: f, floor: fl, u0: f.base + d.at - w / 2, u1: f.base + d.at + w / 2, y0: fl * bd.fh, y1: fl * bd.fh + (d.h || 2.5) };
        doors.push(o); out.push(o);
      }
      for (const w of (bd.win && bd.win[side]) || []) {
        const u0 = f.base + w - bd.winW / 2, u1 = f.base + w + bd.winW / 2;
        if (doors.some((p) => !(u1 < p.u0 || u0 > p.u1))) continue;
        const y0 = fl * bd.fh + bd.sill;
        out.push({ kind: 'win', face: f, floor: fl, u0, u1, y0, y1: y0 + bd.winH, at: w });
      }
    }
  }
  // free wall beside each opening (half the gap to the next opening or corner), for shutters
  for (const o of out) {
    let room = Math.min(o.u0 - o.face.base, o.face.base + o.face.len - o.u1) - 0.3;
    for (const p of out) if (p !== o && p.face === o.face && p.floor === o.floor) {
      if (p.u0 >= o.u1) room = Math.min(room, (p.u0 - o.u1) / 2);
      else if (p.u1 <= o.u0) room = Math.min(room, (o.u0 - p.u1) / 2);
    }
    o.room = room;
  }
  return out;
}

// ------------------------------------------------------------------ roofs
// pitched roof over [x0,x1]x[z0,z1] starting at wall-top y; type gable | hip; ridge along the longer side
function pitchedRoof(kit, M, r) {
  const { x0, z0, x1, z1, y, type } = r;
  const ov = r.overhang ?? 0.55, pitch = (r.pitch ?? 34) * Math.PI / 180, tan = Math.tan(pitch);
  const alongX = r.along ? r.along === 'x' : (x1 - x0) >= (z1 - z0);
  // work in a local frame: L along the ridge, D across it
  const L0 = alongX ? x0 : z0, L1 = alongX ? x1 : z1, D0 = alongX ? z0 : x0, D1 = alongX ? z1 : x1;
  const P = (l, yy, d) => (alongX ? new THREE.Vector3(l, yy, d) : new THREE.Vector3(d, yy, l));
  const dm = (D0 + D1) / 2, half = (D1 - D0) / 2;
  const ridgeY = y + half * tan, eaveY = y - ov * tan;
  const mat = M.roof(r.cover || 'clay', r.color || 0xa9502e);
  const up = new THREE.Vector3(0, 1, 0);
  const lDir = alongX ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const outD = (s) => (alongX ? new THREE.Vector3(0, 1, s) : new THREE.Vector3(s, 1, 0)).normalize();
  const outL = (s) => (alongX ? new THREE.Vector3(s, 1, 0) : new THREE.Vector3(0, 1, s)).normalize();
  const E0 = D0 - ov, E1 = D1 + ov;
  let r0, r1, A0, A1;
  if (type === 'hip') {
    A0 = L0 - ov; A1 = L1 + ov;
    const hw = half + ov;
    r0 = Math.min(A0 + hw, (A0 + A1) / 2); r1 = Math.max(A1 - hw, (A0 + A1) / 2);
    kit.poly(mat, [P(A0, eaveY, E0), P(A1, eaveY, E0), P(r1, ridgeY, dm), P(r0, ridgeY, dm)], outD(-1), 2, lDir);
    kit.poly(mat, [P(A1, eaveY, E1), P(A0, eaveY, E1), P(r0, ridgeY, dm), P(r1, ridgeY, dm)], outD(1), 2, lDir);
    kit.poly(mat, [P(A0, eaveY, E1), P(A0, eaveY, E0), P(r0, ridgeY, dm)], outL(-1), 2, alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0));
    kit.poly(mat, [P(A1, eaveY, E0), P(A1, eaveY, E1), P(r1, ridgeY, dm)], outL(1), 2, alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0));
  } else {
    A0 = L0 - ov * 0.7; A1 = L1 + ov * 0.7; r0 = A0; r1 = A1;
    kit.poly(mat, [P(A0, eaveY, E0), P(A1, eaveY, E0), P(A1, ridgeY, dm), P(A0, ridgeY, dm)], outD(-1), 2, lDir);
    kit.poly(mat, [P(A1, eaveY, E1), P(A0, eaveY, E1), P(A0, ridgeY, dm), P(A1, ridgeY, dm)], outD(1), 2, lDir);
    // gable walls in the building's own wall material
    const wm = M.wall(r.wallMat), wt = materialTile(r.wallMat);
    for (const [l, s] of [[L0, -1], [L1, 1]]) {
      const n = alongX ? new THREE.Vector3(s, 0, 0) : new THREE.Vector3(0, 0, s);
      kit.poly(wm, [P(l, y - 0.02, D0), P(l, y - 0.02, D1), P(l, ridgeY - 0.05, dm)], n, wt, alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0));
      // barge boards along the verge
      const bb = r.trim || M.white();
      const slopeLen = Math.hypot(half + ov, ridgeY - eaveY);
      for (const sd of [-1, 1]) {
        const g = new THREE.BoxGeometry(0.06, 0.22, slopeLen);
        const ang = Math.atan2(ridgeY - eaveY, half + ov);
        g.rotateX(sd < 0 ? -ang : ang);
        if (!alongX) g.rotateY(Math.PI / 2);
        const mid = P(s < 0 ? A0 + 0.03 : A1 - 0.03, (eaveY + ridgeY) / 2 + 0.05, dm + sd * (half + ov) / 2);
        g.translate(mid.x, mid.y, mid.z);
        kit.geo(bb, g, 1);
      }
    }
  }
  // ridge cap
  const cap = new THREE.CylinderGeometry(0.11, 0.11, Math.max(0.1, r1 - r0), 8, 1);
  cap.rotateZ(Math.PI / 2); if (!alongX) cap.rotateY(Math.PI / 2);
  const cm = P((r0 + r1) / 2, ridgeY + 0.02, dm); cap.translate(cm.x, cm.y, cm.z);
  kit.geo(mat, cap, 2);
  // fascia boards, gutters and downpipes along both eaves
  const fascia = r.trim || M.white();
  for (const [e, s] of [[E0, -1], [E1, 1]]) {
    const a = P(A0, eaveY - 0.2, e + s * 0.01), b = P(A1, eaveY + 0.02, e + s * 0.04);
    kit.box(fascia, Math.min(a.x, b.x), a.y, Math.min(a.z, b.z), Math.max(a.x, b.x), b.y, Math.max(a.z, b.z));
    if (r.gutters !== false) {
      const gl = new THREE.CylinderGeometry(0.075, 0.075, A1 - A0, 8, 1, true);
      gl.rotateZ(Math.PI / 2); if (!alongX) gl.rotateY(Math.PI / 2);
      const gm = P((A0 + A1) / 2, eaveY - 0.1, e + s * 0.1); gl.translate(gm.x, gm.y, gm.z);
      kit.geo(M.zinc(), gl, 1);
      for (const l of [L0 + 0.12, L1 - 0.12]) {
        const dp = new THREE.CylinderGeometry(0.045, 0.045, eaveY - 0.1, 8, 1);
        const pm = P(l, (eaveY - 0.1) / 2, e + s * 0.1 - s * (ov - 0.08)); dp.translate(pm.x, pm.y, pm.z);
        kit.geo(M.zinc(), dp, 1);
      }
    }
  }
  // chimney through the roof
  if (r.chimney) {
    const cl = L0 + (L1 - L0) * r.chimney, cd = dm + half * 0.35;
    const c = P(cl, 0, cd);
    const top = ridgeY + 0.7;
    kit.box(M.wall(r.chimneyMat || 'brickRed'), c.x - 0.32, y, c.z - 0.32, c.x + 0.32, top, c.z + 0.32, materialTile(r.chimneyMat || 'brickRed'));
    kit.box(M.stone(), c.x - 0.4, top, c.z - 0.4, c.x + 0.4, top + 0.12, c.z + 0.4, 2);
    kit.box(M.iron(), c.x - 0.12, top + 0.12, c.z - 0.12, c.x + 0.12, top + 0.35, c.z + 0.12);
  }
  void up;
  return ridgeY;
}

// ------------------------------------------------------------------ openings dressing
function dressWindow(kit, M, o, st, rnd) {
  const f = o.face, w = o.u1 - o.u0, mid = (o.u0 + o.u1) / 2;
  const frame = st.frame;
  // frame around the opening
  const fw = st.frameW ?? 0.09, fd = st.frameD ?? 0.07;
  f.box(kit, frame, o.u0 - fw, o.u0, o.y0 - fw, o.y1 + fw, -0.02, fd);
  f.box(kit, frame, o.u1, o.u1 + fw, o.y0 - fw, o.y1 + fw, -0.02, fd);
  f.box(kit, frame, o.u0, o.u1, o.y1, o.y1 + fw, -0.02, fd);
  // glass with mullions, set back into the wall
  if (st.glass !== false) {
    f.box(kit, M.glass(), o.u0, o.u1, o.y0, o.y1, -0.17, -0.15, 1, false);
    const ifr = st.innerFrame || frame;
    f.box(kit, ifr, mid - 0.03, mid + 0.03, o.y0, o.y1, -0.19, -0.12);
    if (st.transom !== false) { const ty = o.y0 + (o.y1 - o.y0) * 0.68; f.box(kit, ifr, o.u0, o.u1, ty - 0.03, ty + 0.03, -0.19, -0.12); }
    f.box(kit, ifr, o.u0, o.u1, o.y0, o.y0 + 0.05, -0.2, -0.1);
  }
  // iron grille instead of glass
  if (st.grille) {
    for (let u = o.u0 + 0.15; u < o.u1 - 0.05; u += 0.16) f.box(kit, M.iron(), u - 0.012, u + 0.012, o.y0, o.y1, -0.05, -0.03);
    f.box(kit, M.iron(), o.u0, o.u1, o.y0 + (o.y1 - o.y0) * 0.5 - 0.015, o.y0 + (o.y1 - o.y0) * 0.5 + 0.015, -0.06, -0.02);
  }
  // sill
  const sm = st.sill || M.stone();
  f.box(kit, sm, o.u0 - 0.14, o.u1 + 0.14, o.y0 - 0.07, o.y0, -0.05, 0.16, 2);
  // header: stone lintel, timber lintel or a keystone arch suggestion
  if (st.header) f.box(kit, st.header, o.u0 - 0.18, o.u1 + 0.18, o.y1 + fw, o.y1 + fw + (st.headerH || 0.22), -0.02, st.headerD ?? 0.1, 2);
  // roller-shutter box
  if (st.rollerBox) f.box(kit, M.white(), o.u0 - 0.02, o.u1 + 0.02, o.y1 + 0.02, o.y1 + 0.24, -0.02, 0.05);
  // shutters, folded open beside the window
  if (st.shutters) {
    const sw = Math.min(w / 2 + 0.05, 0.85, (o.room ?? 9) - fw - 0.04), shm = M.shutter(st.shutters);
    if (sw > 0.3) f.box(kit, shm, o.u0 - fw - sw, o.u0 - fw - 0.02, o.y0, o.y1 + 0.02, 0.02, 0.06, 1);
    if (sw > 0.3) f.box(kit, shm, o.u1 + fw + 0.02, o.u1 + fw + sw, o.y0, o.y1 + 0.02, 0.02, 0.06, 1);
  }
  // flower box under some suburban windows
  if (st.flowers && rnd() < st.flowers) {
    f.box(kit, M.timber(), o.u0 + 0.05, o.u1 - 0.05, o.y0 - 0.32, o.y0 - 0.07, 0.16, 0.42);
    f.box(kit, M.leaf(), o.u0 + 0.1, o.u1 - 0.1, o.y0 - 0.07, o.y0 + 0.08, 0.2, 0.4, 1, false);
    const cols = [0xd8323c, 0xf0c020, 0xe86aa8, 0xffffff];
    for (let u = o.u0 + 0.15; u < o.u1 - 0.15; u += 0.18) {
      const c = cols[(rnd() * cols.length) | 0], yy = o.y0 + 0.06 + rnd() * 0.06, dd = 0.24 + rnd() * 0.12;
      f.box(kit, M.flower(c), u - 0.045, u + 0.045, yy, yy + 0.08, dd, dd + 0.07, 1, false);
    }
  }
  // air conditioner hanging under a city window
  if (st.ac && o.floor > 0 && rnd() < st.ac) {
    const u = o.u0 + rnd() * Math.max(0.01, w - 0.8);
    f.box(kit, M.wall('metal'), u, u + 0.8, o.y0 - 0.75, o.y0 - 0.2, 0.0, 0.42);
    f.box(kit, M.iron(), u + 0.05, u + 0.75, o.y0 - 0.7, o.y0 - 0.25, 0.42, 0.44, 1, false);
  }
}

function dressDoor(kit, M, o, st) {
  const f = o.face;
  const fw = 0.12;
  f.box(kit, st.doorFrame || st.frame, o.u0 - fw, o.u0, o.y0, o.y1 + fw, -0.02, 0.08);
  f.box(kit, st.doorFrame || st.frame, o.u1, o.u1 + fw, o.y0, o.y1 + fw, -0.02, 0.08);
  f.box(kit, st.doorFrame || st.frame, o.u0 - fw, o.u1 + fw, o.y1, o.y1 + fw, -0.02, 0.08);
  if (st.header) f.box(kit, st.header, o.u0 - 0.25, o.u1 + 0.25, o.y1 + fw, o.y1 + fw + (st.headerH || 0.22), -0.02, st.headerD ?? 0.1, 2);
  if (o.floor > 0) return;
  if (st.canopySides && !st.canopySides.includes(f.side)) st = { ...st, canopy: null };
  // door step
  f.box(kit, M.stone(), o.u0 - 0.25, o.u1 + 0.25, 0, 0.1, 0, 0.45, 2);
  const c = st.canopy;
  if (!c) return;
  const y = o.y1 + fw + 0.25, a = o.u0 - 0.5, b = o.u1 + 0.5;
  if (c === 'slab') {
    f.box(kit, M.stone(), a, b, y, y + 0.14, 0, 1.0, 2);
    for (const u of [a + 0.15, b - 0.25]) f.box(kit, M.iron(), u, u + 0.06, y - 0.5, y, 0, 0.06);
  } else if (c === 'glass') {
    f.box(kit, M.alu(), a, b, y, y + 0.08, 0, 1.3);
    f.box(kit, M.glass(), a + 0.05, b - 0.05, y + 0.08, y + 0.1, 0.05, 1.25, 1, false);
    for (const u of [a + 0.2, b - 0.2]) {
      const g = new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6);
      const p0 = f.p(u, y + 0.08, 1.2), p1 = f.p(u, y + 1.1, 0.02);
      const mid = p0.clone().add(p1).multiplyScalar(0.5), dir = p1.clone().sub(p0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
      g.scale(1, 1, 1); g.translate(mid.x, mid.y, mid.z);
      kit.geo(M.zinc(), g);
    }
  } else if (c === 'porch') {
    // small tiled porch roof on timber brackets
    const mat = M.roof(st.cover || 'clay', st.roofColor || 0xa9502e);
    const out = 1.25, drop = 0.45;
    kit.poly(mat, [f.p(a, y + drop, 0.0), f.p(b, y + drop, 0.0), f.p(b, y, out), f.p(a, y, out)], f.normal.clone().add(new THREE.Vector3(0, 2.5, 0)).normalize(), 2, f.ns ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
    f.box(kit, M.white(), a, b, y - 0.14, y, out - 0.04, out + 0.02);
    for (const u of [a + 0.1, b - 0.18]) {
      f.box(kit, M.timber(), u, u + 0.08, y - 0.65, y + drop * 0.6, 0, 0.1);
      const g = new THREE.BoxGeometry(0.08, 0.08, 1.2);
      g.rotateX(f.ns ? 0.6 * (f.normal.z > 0 ? -1 : 1) : 0);
      if (!f.ns) g.rotateY(Math.PI / 2), g.rotateZ(0.6 * (f.normal.x > 0 ? 1 : -1));
      const m = f.p(u + 0.04, y - 0.3, out * 0.42); g.translate(m.x, m.y, m.z);
      kit.geo(M.timber(), g);
    }
  } else if (c === 'canvas') {
    const mat = M.awning(st.awning?.[0] || '#d9c7a0', st.awning?.[1] || '#b8a27a');
    const out = 1.8;
    kit.poly(mat, [f.p(a - 0.3, y + 0.3, 0), f.p(b + 0.3, y + 0.3, 0), f.p(b + 0.3, y - 0.05, out), f.p(a - 0.3, y - 0.05, out)], f.normal.clone().add(new THREE.Vector3(0, 3, 0)).normalize(), 1);
    for (const u of [a - 0.25, b + 0.2]) {
      const g = new THREE.CylinderGeometry(0.05, 0.06, y, 6); const m = f.p(u, y / 2, out - 0.05); g.translate(m.x, m.y, m.z);
      kit.geo(M.beam(), g);
    }
  }
}

// flat textured plate on a wall face (texture spans it exactly once)
function plate(kit, mat, f, u0, u1, y0, y1, d) {
  const g = new THREE.PlaneGeometry(u1 - u0, y1 - y0);
  g.rotateY(Math.atan2(f.normal.x, f.normal.z));
  const m = f.p((u0 + u1) / 2, (y0 + y1) / 2, d);
  g.translate(m.x, m.y, m.z);
  const ng = g.toNonIndexed();
  ng.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 3).fill(1), 3));
  kit.push(mat, ng, false);
}

// shop awning over a ground-floor opening
function awning(kit, M, o, colors, depth = 1.2) {
  const f = o.face, a = o.u0 - 0.2, b = o.u1 + 0.2, y = o.y1 + 0.45;
  const mat = M.awning(colors[0], colors[1]);
  kit.poly(mat, [f.p(a, y, 0), f.p(b, y, 0), f.p(b, y - 0.55, depth), f.p(a, y - 0.55, depth)], f.normal.clone().add(new THREE.Vector3(0, 2, 0)).normalize(), 0.5, f.ns ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
  kit.poly(mat, [f.p(a, y - 0.55, depth), f.p(b, y - 0.55, depth), f.p(b, y - 0.8, depth), f.p(a, y - 0.8, depth)], f.normal, 0.5, f.ns ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
  for (const u of [a + 0.05, b - 0.08]) f.box(kit, M.iron(), u, u + 0.03, y - 0.6, y - 0.56, 0, depth);
}

// iron or timber balcony in front of an upper floor opening
function balcony(kit, M, world, bd, o, st) {
  const f = o.face, a = o.u0 - 0.35, b = o.u1 + 0.35, y = o.floor * bd.fh, depth = st.balconyDepth || 1.1;
  const slab = st.balconyMat || M.stone();
  f.box(kit, slab, a, b, y - 0.16, y + 0.02, 0, depth, 2);
  // walkable: the slab is solid, a player climbing out of the window can stand on it
  const p0 = f.p(a, y - 0.16, 0), p1 = f.p(b, y + 0.02, depth);
  world.col.add([Math.min(p0.x, p1.x), p0.y, Math.min(p0.z, p1.z)], [Math.max(p0.x, p1.x), p1.y, Math.max(p0.z, p1.z)], 'concrete');
  const rail = st.balconyRail || M.iron(), top = y + 1.0;
  f.box(kit, rail, a, b, top - 0.05, top, depth - 0.06, depth);
  f.box(kit, rail, a, a + 0.05, y, top, 0, depth);
  f.box(kit, rail, b - 0.05, b, y, top, 0, depth);
  f.box(kit, rail, a, a + 0.05, top - 0.05, top, 0, depth);
  f.box(kit, rail, b - 0.05, b, top - 0.05, top, 0, depth);
  if (st.balconyGlass) f.box(kit, M.glass(), a + 0.05, b - 0.05, y + 0.1, top - 0.05, depth - 0.04, depth - 0.02, 1, false);
  else for (let u = a + 0.12; u < b - 0.08; u += 0.13) f.box(kit, rail, u, u + 0.022, y + 0.02, top - 0.05, depth - 0.045, depth - 0.02, 1, false);
  // brackets under the slab
  for (const u of [a + 0.2, b - 0.26]) f.box(kit, slab, u, u + 0.08, y - 0.5, y - 0.16, 0, depth * 0.7, 2);
}

// wooden water tank on steel legs (downtown roofs)
function waterTank(kit, M, x, y, z) {
  const legs = 1.4, r = 1.15, h = 2.1;
  for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) kit.box(M.iron(), x + dx - 0.06, y, z + dz - 0.06, x + dx + 0.06, y + legs, z + dz + 0.06);
  kit.box(M.iron(), x - 1, y + legs - 0.1, z - 1, x + 1, y + legs, z + 1);
  const c = new THREE.CylinderGeometry(r, r * 1.04, h, 18, 1, true).translate(x, y + legs + h / 2, z);
  const uv = c.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 1.2);
  const g = c.index ? c.toNonIndexed() : c;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  kit.push(M.wall('woodDark'), g, true);
  for (const k of [0.25, 0.75]) { const band = new THREE.TorusGeometry(r * 1.03, 0.03, 4, 18).rotateX(Math.PI / 2).translate(x, y + legs + h * k, z); kit.geo(M.iron(), band); }
  const cone = new THREE.ConeGeometry(r * 1.1, 0.7, 18, 1).translate(x, y + legs + h + 0.35, z);
  kit.geo(M.roof('metal', 0x5b6168), cone, 1);
}

// ------------------------------------------------------------------ styles
function styleFor(culture, bd, M, rnd) {
  const s = bd.style || {};
  const st = { frame: M.white(), canopy: null, ...s };
  if (culture === 'city') {
    st.header = st.header ?? M.stone(); st.frameW = 0.1; st.rollerBox = st.rollerBox ?? true; st.ac = st.ac ?? 0.3;
    st.canopy = s.canopy ?? 'slab';
  } else if (culture === 'suburb') {
    st.frame = M.white(); st.flowers = st.flowers ?? 0.5; st.canopy = s.canopy ?? 'porch';
    st.roof = s.roof || (rnd() < 0.5 ? 'gable' : 'hip');
  } else if (culture === 'adobe') {
    st.frame = M.timber(); st.header = M.beam(); st.headerH = 0.18; st.headerD = 0.14; st.glass = false; st.grille = true; st.sill = M.timber();
    st.frameW = 0.07; st.canopy = s.canopy ?? 'canvas';
  } else {
    st.frame = M.alu(); st.innerFrame = M.alu(); st.frameW = 0.07; st.transom = false; st.sill = M.alu(); st.canopy = s.canopy ?? 'glass';
  }
  for (const k of ['frame', 'balconyMat', 'balconyRail']) if (typeof st[k] === 'string') st[k] = M[st[k]]();
  return st;
}

function dressBuilding(kit, M, world, bd, culture, rnd) {
  const st = styleFor(culture, bd, M, rnd);
  const ops = openings(bd);
  for (const o of ops) {
    if (o.kind === 'win') dressWindow(kit, M, o, st, rnd);
    else dressDoor(kit, M, o, st);
  }
  // shopfront: awnings over the ground floor openings of the fronts named, a sign band above
  if (st.shop) {
    for (const o of ops) if (o.floor === 0 && st.shop.sides.includes(o.face.side) && (!st.shop.awningDoors || o.kind === 'door')) awning(kit, M, o, st.shop.awning, o.kind === 'door' ? 1.0 : 1.3);
    for (const side of st.shop.sides) {
      const f = wallFace(bd, side), y = (st.shop.signY ?? bd.fh - 0.95);
      const a = f.base + f.len * 0.2, b = f.base + f.len * 0.8;
      f.box(kit, M.iron(), a - 0.05, b + 0.05, y - 0.05, y + 0.75, 0, 0.1);
      plate(kit, M.sign(st.shop.text, st.shop.bg, st.shop.fg), f, a, b, y, y + 0.7, 0.11);
    }
  }
  for (const b of st.balconies || []) {
    const o = ops.find((p) => p.kind === 'win' && p.face.side === b.side && p.floor === (b.floor ?? 1) && Math.abs(p.at - b.at) < 0.5);
    if (o) balcony(kit, M, world, bd, b.wide ? { ...o, u0: o.u0 - b.wide, u1: o.u1 + b.wide } : o, st);
  }
  const top = bd.H + 0.3;
  // plinth and eaves cornice where the scanned kit trims are not used
  if (!KIT_TRIMS.has(world.def.id) && culture !== 'adobe') {
    for (const side of ['n', 's', 'w', 'e']) {
      const f = wallFace(bd, side);
      const gaps = ops.filter((o) => o.kind === 'door' && o.floor === 0 && o.face.side === side).sort((p, q) => p.u0 - q.u0);
      let cur = f.base - 0.06;
      const pm = culture === 'modern' ? M.alu() : M.stone();
      for (const g of [...gaps, { u0: f.base + f.len + 0.06, u1: 1e9 }]) { if (g.u0 - cur > 0.05) f.box(kit, pm, cur, g.u0 - 0.12, 0, culture === 'modern' ? 0.25 : 0.45, 0, 0.05, 2); cur = g.u1 + 0.12; }
      f.box(kit, culture === 'modern' ? M.alu() : M.stone(), f.base - 0.12, f.base + f.len + 0.12, top - 0.4, top + (culture === 'modern' ? 0.25 : 0.05), 0, culture === 'modern' ? 0.12 : 0.28, 2);
    }
  }
  // desert: projecting roof beams (vigas) and a softened parapet coping
  if (culture === 'adobe') {
    for (const side of ['n', 's', 'w', 'e']) {
      const f = wallFace(bd, side);
      for (let u = f.base + 0.9; u < f.base + f.len - 0.5; u += 1.15) {
        const g = new THREE.CylinderGeometry(0.11, 0.12, 0.75, 7);
        g.rotateX(Math.PI / 2); if (!f.ns) g.rotateY(Math.PI / 2);
        const m = f.p(u, top - 0.45, 0.3); g.translate(m.x, m.y, m.z);
        kit.geo(M.beam(), g);
      }
      // rain spout
      const sp = f.p(f.base + f.len * 0.5 + 1.7, top - 0.2, 0.35);
      kit.box(M.timber(), sp.x - (f.ns ? 0.1 : 0.35), sp.y - 0.08, sp.z - (f.ns ? 0.35 : 0.1), sp.x + (f.ns ? 0.1 : 0.35), sp.y + 0.08, sp.z + (f.ns ? 0.35 : 0.1));
    }
  }
  // roofs
  if (st.roof === 'gable' || st.roof === 'hip') {
    pitchedRoof(kit, M, { x0: bd.x0, z0: bd.z0, x1: bd.x1, z1: bd.z1, y: top, type: st.roof, cover: st.cover || 'clay', color: st.roofColor || 0xa9502e, pitch: st.pitch, along: st.along, wallMat: bd.wallMat, chimney: st.chimney, chimneyMat: st.chimneyMat });
  } else if (culture === 'city' && !bd.parapet && !st.roofAccess) {
    // flat city roof: low parapet coping, vents and maybe a water tank
    const cx = (bd.x0 + bd.x1) / 2, cz = (bd.z0 + bd.z1) / 2;
    if (st.waterTank) waterTank(kit, M, bd.x0 + (bd.x1 - bd.x0) * 0.3, top, bd.z0 + (bd.z1 - bd.z0) * 0.35);
    kit.box(M.wall('metal'), cx + 1.5, top, cz - 1, cx + 3.2, top + 1.1, cz + 0.6);
    kit.box(M.iron(), cx + 1.6, top + 1.1, cz - 0.9, cx + 3.1, top + 1.15, cz + 0.5);
    for (const [dx, dz] of [[-2, 2.5], [-4, -1]]) {
      const g = new THREE.CylinderGeometry(0.18, 0.18, 0.9, 10).translate(cx + dx, top + 0.45, cz + dz);
      kit.geo(M.zinc(), g);
    }
    const ant = new THREE.CylinderGeometry(0.03, 0.03, 3.5, 5).translate(bd.x1 - 1.2, top + 1.75, bd.z1 - 1.2);
    kit.geo(M.iron(), ant);
  }
}

// farmhouses and barns in the country beyond the arena: real roofs and window inserts on the deco blocks
function dressHouse(kit, M, h) {
  const bd = { x0: h.x0, z0: h.z0, x1: h.x1, z1: h.z1 };
  pitchedRoof(kit, M, { ...bd, y: h.H, type: h.roof || 'gable', cover: h.cover || 'clay', color: h.color || 0x9c4a2c, along: h.along, wallMat: h.wallMat, pitch: h.pitch ?? 38, chimney: h.chimney, gutters: h.gutters, overhang: h.overhang ?? 0.6, trim: h.trim === 'timber' ? M.timber() : undefined });
  if (!h.windows) return;
  for (const side of ['n', 's', 'w', 'e']) {
    const f = wallFace(bd, side);
    const n = Math.max(1, Math.floor(f.len / 2.8));
    for (let fl = 0; fl < (h.floors || 2); fl++) for (let i = 0; i < n; i++) {
      const c = f.base + (i + 0.5) * (f.len / n);
      if (fl === 0 && i === Math.floor(n / 2) && (side === 's' || side === 'e')) {
        // front door
        f.box(kit, M.timber(), c - 0.55, c + 0.55, 0, 2.2, 0, 0.04);
        f.box(kit, M.white(), c - 0.67, c + 0.67, 2.2, 2.32, 0, 0.08);
        continue;
      }
      const y0 = 0.95 + fl * 2.6, y1 = y0 + 1.3;
      f.box(kit, M.darkGlass(), c - 0.5, c + 0.5, y0, y1, 0, 0.02);
      dressWindow(kit, M, { face: f, u0: c - 0.5, u1: c + 0.5, y0, y1, floor: fl }, { frame: M.white(), glass: false, shutters: h.shutters, frameW: 0.08 }, () => 1);
      f.box(kit, M.white(), c - 0.025, c + 0.025, y0, y1, 0, 0.05);
    }
  }
}

export function buildHouses(world) {
  const def = world.def;
  const culture = CULTURE[def.id];
  if (!culture && !(def.houses && def.houses.length)) return 0;
  const kit = new Kit(world);
  const M = materials(kit);
  const rnd = seeded(515 + def.id.length * 31);
  if (culture) for (const bd of def.buildings || []) dressBuilding(kit, M, world, bd, bd.style?.culture || culture, rnd);
  for (const h of def.houses || []) dressHouse(kit, M, h);
  const group = new THREE.Group();
  const n = kit.build(group, world.quality);
  world.group.add(group);
  world.disposables.push(...kit.owned);
  return n;
}
