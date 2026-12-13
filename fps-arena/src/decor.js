// Static street furniture from photo scans (hydrants, lamp posts, utility boxes, road barriers, boulders, shrubs),
// placed along walls. Solid pieces join the level collision before the nav grid is built, so bots path around them.
import { Assets, DECOR_MODELS } from './assets.js';

const PLAN = {
  urban: [['hydrant', 3], ['lamp', 4], ['utility', 3], ['barrier', 3]],
  town: [['hydrant', 2], ['lamp', 3], ['utility', 2], ['shrub', 6]],
  desert: [['boulder', 4], ['shrub', 5], ['barrier', 3]],
  warehouse: [['utility', 3]],
  facility: [['utility', 4], ['barrier', 2]],
  rooftops: [['utility', 3]],
};
const SOLID = { hydrant: 'metal', lamp: 'metal', utility: 'metal', barrier: 'concrete', boulder: 'rock' };

function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }

export function placeDecor(world) {
  const def = world.def, col = world.col;
  const plan = PLAN[def.id];
  if (!plan) return;
  const rnd = seeded(hashStr('decor' + def.id));
  const bnd = def.bounds;
  const spawns = [...def.spawns.A, ...def.spawns.B];
  const walls = def.boxes.filter((b) => b.collide && b.visual && b.max[1] - b.min[1] >= 1.2 && b.min[1] < 12);
  if (!walls.length) return;
  const placed = [];
  for (const [kind, count] of plan) {
    for (let i = 0; i < count; i++) {
      const spec = kind === 'shrub' ? DECOR_MODELS[['shrubA', 'shrubB', 'shrubD'][(rnd() * 3) | 0]] : DECOR_MODELS[kind];
      if (!spec || !Assets.hasModel(spec.id)) break;
      for (let tries = 0; tries < 60; tries++) {
        const w = walls[(rnd() * walls.length) | 0];
        const y0 = w.min[1];
        // pick a side face of the wall and a point along it
        const side = (rnd() * 4) | 0;
        const alongX = side < 2;
        const len = alongX ? w.max[0] - w.min[0] : w.max[2] - w.min[2];
        if (len < 1.6) continue;
        if (!spec._size) { const probe = Assets.instance(spec); if (!probe) break; spec._size = probe.size.clone(); }
        const sz = spec._size;
        // the model's local x runs along the wall, local z points away from it
        const hw = sz.x / 2, hd = sz.z / 2;
        if (len < sz.x + 0.4) continue;
        const t = 0.2 + hw + rnd() * (len - 2 * hw - 0.4);
        const n = side === 0 ? [0, 1] : side === 1 ? [0, -1] : side === 2 ? [1, 0] : [-1, 0];
        const gap = kind === 'shrub' ? -0.15 : 0.06;
        let x, z;
        if (alongX) { x = w.min[0] + t; z = (n[1] > 0 ? w.max[2] : w.min[2]) + n[1] * (hd + gap); }
        else { z = w.min[2] + t; x = (n[0] > 0 ? w.max[0] : w.min[0]) + n[0] * (hd + gap); }
        if (x < bnd.minX + 1 || x > bnd.maxX - 1 || z < bnd.minZ + 1 || z > bnd.maxZ - 1) continue;
        if (spawns.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 64)) continue;
        if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (kind === 'lamp' ? 64 : 9))) continue;
        // footprint (axis aligned: yaw is a multiple of 90°)
        const ex = alongX ? hw : hd, ez = alongX ? hd : hw;
        const fr = Math.max(ex, ez);
        if (kind !== 'shrub') {
          if (col.overlaps(x, y0 + 0.06, z, fr * 0.9, Math.min(1.8, sz.y))) continue;
          if (y0 > 0.01 && !col.overlaps(x, y0 - 0.12, z, 0.1, 0.1)) continue; // needs a floor
          // leave a walkable lane in front of it
          const fx = x + n[0] * (hd + 0.75), fz = z + n[1] * (hd + 0.75);
          if (col.overlaps(fx, y0 + 0.3, fz, 0.42, 1.4)) continue;
        }
        const inst = Assets.instance(spec);
        if (!inst) break;
        const o = inst.obj;
        o.position.set(x, y0, z);
        o.rotation.y = Math.atan2(n[0], n[1]);
        o.updateMatrixWorld(true);
        o.traverse((m) => { if (m.isMesh) { m.matrixAutoUpdate = false; m.updateMatrix(); } });
        world.group.add(o);
        if (SOLID[kind]) {
          // lamp posts: only the pole is solid
          const sx = kind === 'lamp' ? 0.12 : ex, sz2 = kind === 'lamp' ? 0.12 : ez;
          const box = { min: [x - sx, y0, z - sz2], max: [x + sx, y0 + sz.y, z + sz2], mat: SOLID[kind], collide: true, visual: false };
          def.boxes.push(box);
          col.add(box.min, box.max, box.mat);
        }
        placed.push({ x, z });
        break;
      }
    }
  }
  world.decorCount = placed.length;
}
