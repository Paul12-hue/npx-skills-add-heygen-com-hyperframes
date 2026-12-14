// Real building facades from photo-scanned modular kits (Poly Haven "urban apartments" and "factory" facades).
// Backdrop blocks get a full facade (walls with recessed windows, doors, plinth, cornices, roof crown);
// playable buildings keep their gameplay walls and get the kit's plinth, string courses and crown along the outside.
// All pieces are instanced, so a whole street of facades costs a handful of draw calls.
import * as THREE from 'three';
import { Assets } from './assets.js';

const KITS = {
  apartments: {
    id: 'modular_urban_apartments_facade',
    ground: [['wall_door_centered_large_01', 'door_centered_large_01'], ['wall_standard_standard_01'], ['wall_door_centered_small_01', 'door_centered_small_01'], ['wall_window_centered_large_01', 'window_centered_large_01']],
    upper: [['wall_window_centered_large_01', 'window_centered_large_01'], ['wall_window_centered_double_01', 'window_centered_double_01'], ['wall_door_window_small_01', 'door_window_small_01'], ['wall_window_centered_large_02', 'window_centered_large_02']],
    base: ['base_standard_01'], band: ['cornice_standard_standard_01'], crown: ['crown_standard_standard_01'],
  },
  factory: {
    id: 'modular_factory_facade',
    ground: [['wall_door_centered_large_01', 'door_centered_large_01'], ['wall_standard_standard_01'], ['wall_door_recessed_small_01', 'door_recessed_small_01'], ['wall_window_tall_large_01', 'window_tall_large_01']],
    upper: [['wall_window_centered_large_01', 'window_centered_large_01'], ['wall_window_tall_large_02', 'window_tall_large_02'], ['wall_window_centered_large_02', 'window_centered_large_02']],
    base: ['base_standard_standard_01'], band: ['cornice02_standard_standard_01'], crown: ['crown_standard_standard_01'],
  },
};
export const FACADE_KIT_IDS = Object.values(KITS).map((k) => k.id);
const MAP_KIT = { urban: ['apartments', 'apartments'], town: ['apartments', 'apartments'], rooftops: ['apartments', 'factory'] };

// how far beyond the playable bounds a backdrop facade still gets the scanned kit (metres)
const FACADE_REACH = 14;

function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// a module = several kit nodes kept in their relative layout; parts carry geometry, material and matrix
const moduleCache = new Map();
function getModule(kit, names) {
  const key = kit.id + ':' + names.join('+');
  if (moduleCache.has(key)) return moduleCache.get(key);
  const g = Assets.model(kit.id);
  let parts = null;
  if (g) {
    g.scene.updateMatrixWorld(true);
    const first = g.scene.getObjectByName(names[0]);
    if (first) {
      const inv = new THREE.Matrix4().makeTranslation(first.getWorldPosition(new THREE.Vector3()).negate());
      parts = [];
      for (const n of names) {
        const node = g.scene.getObjectByName(n);
        if (!node) continue;
        node.traverse((o) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, rel: inv.clone().multiply(o.matrixWorld) }); });
      }
      if (!parts.length) parts = null;
    }
  }
  moduleCache.set(key, parts);
  return parts;
}

class Batch {
  constructor() { this.map = new Map(); }
  add(parts, M) {
    if (!parts) return;
    for (const p of parts) {
      const k = p.geo.uuid + p.mat.uuid;
      if (!this.map.has(k)) this.map.set(k, { geo: p.geo, mat: p.mat, list: [] });
      this.map.get(k).list.push(M.clone().multiply(p.rel));
    }
  }
  build(group, quality) {
    let n = 0;
    for (const { geo, mat, list } of this.map.values()) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = quality !== 'low' && !mat.transparent;
      im.receiveShadow = quality !== 'low';
      if (/glass/i.test(mat.name)) im.userData.reflective = true;
      group.add(im);
      n += list.length;
    }
    return n;
  }
}

const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function placeM(x, y, z, yaw, sx, sy) { return _M.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, yaw), _s.set(sx, sy, 1)).clone(); }

// face: { ax, az (start point), nx, nz (outward normal), len, y0, y1, off, ground, full, gaps: [[t0,t1]] }
function clad(batch, kit, f, rnd, full) {
  const yaw = Math.atan2(f.nx, f.nz);
  const ux = Math.cos(yaw), uz = -Math.sin(yaw); // kit +x in world
  const cols = Math.max(1, Math.round(f.len / 3)), cw = f.len / cols, sx = cw / 3;
  const at = (t, y, sy, sxx = sx) => placeM(f.ax + ux * t + f.nx * f.off, y, f.az + uz * t + f.nz * f.off, yaw, sxx, sy);
  const H = f.y1 - f.y0;
  const crownH = 0.75;
  if (full) {
    const rows = Math.max(1, Math.round((H - 0.4) / 3.2)), rh = (H - 0.4) / rows, sy = rh / 3;
    const upperPick = kit.upper[(rnd() * kit.upper.length) | 0];
    const altPick = kit.upper[(rnd() * kit.upper.length) | 0];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        let names;
        if (r === 0 && f.ground) names = kit.ground[(rnd() * kit.ground.length) | 0];
        else names = (c % 3 === 1 ? altPick : upperPick);
        batch.add(getModule(kit, names), at((c + 1) * cw, f.y0 + r * rh, sy));
        if (r > 0) batch.add(getModule(kit, kit.band), at((c + 1) * cw, f.y0 + r * rh - 0.1, 1));
      }
      if (f.ground) batch.add(getModule(kit, kit.base), at((c + 1) * cw, f.y0, 1));
      batch.add(getModule(kit, kit.crown), at((c + 1) * cw, f.y1 - crownH * 0.75, 1));
    }
  } else {
    // trims only: plinth (skipping door gaps), string courses at floor lines, crown on top
    const segs = [];
    let cur = 0;
    for (const [g0, g1] of (f.gaps || []).sort((a, b) => a[0] - b[0])) { if (g0 > cur + 0.3) segs.push([cur, g0]); cur = Math.max(cur, g1); }
    if (f.len > cur + 0.3) segs.push([cur, f.len]);
    if (f.ground) for (const [s0, s1] of segs) {
      const n = Math.max(1, Math.round((s1 - s0) / 3)), w = (s1 - s0) / n;
      for (let i = 0; i < n; i++) batch.add(getModule(kit, kit.base), at(s0 + (i + 1) * w, f.y0, 0.75, w / 3));
    }
    for (const y of f.bands || []) for (let c = 0; c < cols; c++) batch.add(getModule(kit, kit.band), at((c + 1) * cw, y - 0.1, 1));
    for (let c = 0; c < cols; c++) batch.add(getModule(kit, kit.crown), at((c + 1) * cw, f.y1 - crownH * 0.8, 0.8));
  }
}

// faces of an axis-aligned rectangle (outward normals), extended a little at the corners
function rectFaces(x0, z0, x1, z1, ext = 0.15) {
  return [
    { nx: 0, nz: -1, p0: [x0 - ext, z0], p1: [x1 + ext, z0], side: 'n' },
    { nx: 0, nz: 1, p0: [x0 - ext, z1], p1: [x1 + ext, z1], side: 's' },
    { nx: -1, nz: 0, p0: [x0, z0 - ext], p1: [x0, z1 + ext], side: 'w' },
    { nx: 1, nz: 0, p0: [x1, z0 - ext], p1: [x1, z1 + ext], side: 'e' },
  ];
}
// start point so that walking along the kit's +x covers the face
function orient(face) {
  const yaw = Math.atan2(face.nx, face.nz);
  const ux = Math.cos(yaw), uz = -Math.sin(yaw);
  const t0 = face.p0[0] * ux + face.p0[1] * uz, t1 = face.p1[0] * ux + face.p1[1] * uz;
  const start = t0 <= t1 ? face.p0 : face.p1;
  return { ax: start[0], az: start[1], len: Math.abs(t1 - t0), ux, uz, startT: Math.min(t0, t1) };
}

export function buildFacades(world) {
  const def = world.def;
  const kits = MAP_KIT[def.id];
  if (!kits) return 0;
  const kitA = KITS[kits[0]], kitB = KITS[kits[1]];
  if (!Assets.hasModel(kitA.id)) return 0;
  const rnd = seeded(77 + def.id.length * 13);
  const batch = new Batch();
  const b = def.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const inB = (x, z, m) => x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m;
  // 1) backdrop / block buildings: tall facade boxes
  for (const bx of def.boxes) {
    if (!/^facade/.test(bx.mat) || !bx.visual) continue;
    const H = bx.max[1] - bx.min[1];
    if (H < 5.5) continue;
    const kit = bx.mat === 'facadeB' && Assets.hasModel(kitB.id) ? kitB : kitA;
    for (const fc of rectFaces(bx.min[0], bx.min[2], bx.max[0], bx.max[2], 0.0)) {
      const o = orient(fc);
      if (o.len < 5) continue;
      const mx = (fc.p0[0] + fc.p1[0]) / 2 + fc.nx * 1.5, mz = (fc.p0[1] + fc.p1[1]) / 2 + fc.nz * 1.5;
      const facing = (cx - mx) * fc.nx + (cz - mz) * fc.nz > 0;
      if (!inB(mx, mz, 1) && !(facing && !bx.collide)) continue; // faces nobody can see
      // scanned modules only where a player can get close; distant blocks keep their textured facade box
      if (!inB(mx, mz, FACADE_REACH)) continue;
      // skip faces pressed against another solid block
      if (world.col.overlaps(mx, bx.min[1] + 1, mz, 0.3, 1)) continue;
      clad(batch, kit, { ...o, nx: fc.nx, nz: fc.nz, y0: bx.min[1], y1: bx.max[1], off: 0.26, ground: bx.min[1] < 0.5 }, rnd, true);
    }
  }
  // 2) playable buildings: trims along the outside walls
  for (const bd of def.buildings || []) {
    const top = bd.H + (bd.parapet ? 1.2 : 0.3);
    for (const fc of rectFaces(bd.x0, bd.z0, bd.x1, bd.z1)) {
      const o = orient(fc);
      const base = fc.side === 'n' || fc.side === 's' ? bd.x0 : bd.z0;
      const gaps = [];
      for (const d of bd.doors || []) if (d.side === fc.side && !(d.floor > 0)) {
        const a = base + d.at - (d.w || 2) / 2, c = base + d.at + (d.w || 2) / 2;
        // convert world coordinate along the face into the kit's running coordinate
        const pa = fc.side === 'n' || fc.side === 's' ? [a, fc.p0[1]] : [fc.p0[0], a];
        const pc = fc.side === 'n' || fc.side === 's' ? [c, fc.p0[1]] : [fc.p0[0], c];
        const ta = pa[0] * o.ux + pa[1] * o.uz - o.startT, tc = pc[0] * o.ux + pc[1] * o.uz - o.startT;
        gaps.push([Math.min(ta, tc), Math.max(ta, tc)]);
      }
      const bands = [];
      for (let f = 1; f < bd.floors; f++) bands.push(f * bd.fh);
      clad(batch, kitA, { ...o, nx: fc.nx, nz: fc.nz, y0: 0, y1: top, off: 0.0, ground: true, gaps, bands }, rnd, false);
    }
  }
  return batch.build(world.group, world.quality);
}
