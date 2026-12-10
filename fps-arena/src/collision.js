// Axis-aligned box collision world with a 2D spatial hash, character move-and-slide and raycasts.

const CELL = 4;

export class CollisionWorld {
  constructor() {
    this.boxes = []; // {min:[x,y,z], max:[x,y,z], mat}
    this.grid = new Map();
    this.stamp = 0;
    this.bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50, minY: -10, maxY: 60 };
    this.killY = -20;
  }

  add(min, max, mat = 'concrete') {
    const b = { min, max, mat, id: this.boxes.length, _s: 0 };
    this.boxes.push(b);
    const x0 = Math.floor(min[0] / CELL), x1 = Math.floor(max[0] / CELL);
    const z0 = Math.floor(min[2] / CELL), z1 = Math.floor(max[2] / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = x * 73856093 ^ z * 19349663;
      let arr = this.grid.get(k);
      if (!arr) { arr = []; this.grid.set(k, arr); }
      arr.push(b);
    }
    return b;
  }

  cell(x, z) { return this.grid.get(Math.floor(x / CELL) * 73856093 ^ Math.floor(z / CELL) * 19349663); }

  // Collect boxes overlapping an xz-rectangle (deduplicated)
  query(minX, minZ, maxX, maxZ, out) {
    out.length = 0;
    const s = ++this.stamp;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const arr = this.grid.get(x * 73856093 ^ z * 19349663);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) { const b = arr[i]; if (b._s !== s) { b._s = s; out.push(b); } }
    }
    return out;
  }

  // Does an AABB (center x/z, feet y) overlap any box?
  overlaps(x, y, z, r, h, eps = 0.0005) {
    const list = this.query(x - r, z - r, x + r, z + r, _tmp);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (x + r - eps > b.min[0] && x - r + eps < b.max[0] && y + h - eps > b.min[1] && y + eps < b.max[1] && z + r - eps > b.min[2] && z - r + eps < b.max[2]) return b;
    }
    return null;
  }

  // Move along a single axis and resolve penetration. Returns true on collision.
  moveAxis(p, r, h, axis, delta) {
    if (delta === 0) return false;
    p[axis] += delta;
    const list = this.query(p.x - r, p.z - r, p.x + r, p.z + r, _tmp);
    let hit = false;
    const eps = 0.0005;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (p.x + r - eps > b.min[0] && p.x - r + eps < b.max[0] && p.y + h - eps > b.min[1] && p.y + eps < b.max[1] && p.z + r - eps > b.min[2] && p.z - r + eps < b.max[2]) {
        hit = true;
        if (axis === 'y') {
          if (delta > 0) p.y = b.min[1] - h - eps * 0.5; else p.y = b.max[1] + eps * 0.5;
        } else if (axis === 'x') {
          if (delta > 0) p.x = b.min[0] - r - eps * 0.5; else p.x = b.max[0] + r + eps * 0.5;
        } else {
          if (delta > 0) p.z = b.min[2] - r - eps * 0.5; else p.z = b.max[2] + r + eps * 0.5;
        }
      }
    }
    return hit;
  }

  // Character controller: body = {pos:{x,y,z}, vel:{x,y,z}, radius, height, grounded}
  // Returns info about collisions. Handles step-up and ground snapping.
  moveBody(body, dt, stepHeight = 0.5) {
    const p = body.pos, v = body.vel, r = body.radius, h = body.height;
    const info = { hitWall: false, hitCeiling: false, landed: false, stepped: 0, impactVel: 0 };
    const wasGrounded = body.grounded;
    const total = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt;
    const steps = Math.max(1, Math.ceil(total / 0.2));
    const sdt = dt / steps;
    body.grounded = false;
    for (let s = 0; s < steps; s++) {
      // vertical
      const dy = v.y * sdt;
      if (this.moveAxis(p, r, h, 'y', dy)) {
        if (dy < 0) { if (!wasGrounded) { info.landed = true; info.impactVel = -v.y; } body.grounded = true; v.y = 0; }
        else { info.hitCeiling = true; if (v.y > 0) v.y = 0; }
      }
      // horizontal with step-up
      for (const axis of ['x', 'z']) {
        const d = (axis === 'x' ? v.x : v.z) * sdt;
        if (d === 0) continue;
        const ox = p.x, oy = p.y, oz = p.z;
        if (this.moveAxis(p, r, h, axis, d)) {
          // try step up
          const canStep = (wasGrounded || body.grounded) && stepHeight > 0;
          let stepped = false;
          if (canStep) {
            const sx = p.x, sy = p.y, sz = p.z;
            p.x = ox; p.y = oy; p.z = oz;
            if (!this.overlaps(p.x, p.y + stepHeight, p.z, r, h)) {
              p.y += stepHeight;
              const blocked = this.moveAxis(p, r, h, axis, d);
              if (!blocked) {
                this.moveAxis(p, r, h, 'y', -stepHeight - 0.01);
                if (p.y > oy + 0.01) { stepped = true; info.stepped += p.y - oy; body.grounded = true; }
              }
            }
            if (!stepped) { p.x = sx; p.y = sy; p.z = sz; }
          }
          if (!stepped) {
            info.hitWall = true;
            if (axis === 'x') v.x = 0; else v.z = 0;
          }
        }
      }
    }
    // ground snap (walking down stairs / small ledges)
    if (!body.grounded && wasGrounded && v.y <= 0.01) {
      const oy = p.y;
      if (this.moveAxis(p, r, h, 'y', -stepHeight - 0.05)) { body.grounded = true; v.y = 0; }
      else p.y = oy;
    }
    // ground probe (stays grounded while standing still)
    if (!body.grounded && v.y <= 0) {
      if (this.overlaps(p.x, p.y - 0.03, p.z, r * 0.98, 0.04)) body.grounded = true;
    }
    return info;
  }

  // Slab raycast. dir must be normalized. Returns {t, box, normal:[x,y,z]} or null.
  raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    // traverse the 2D grid along the ray with DDA
    const s = ++this.stamp;
    let best = null, bestT = maxDist;
    let cx = Math.floor(ox / CELL), cz = Math.floor(oz / CELL);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(CELL / dx) : Infinity;
    const tDeltaZ = dz !== 0 ? Math.abs(CELL / dz) : Infinity;
    let tMaxX = dx !== 0 ? ((dx > 0 ? (cx + 1) * CELL - ox : ox - cx * CELL) / Math.abs(dx)) : Infinity;
    let tMaxZ = dz !== 0 ? ((dz > 0 ? (cz + 1) * CELL - oz : oz - cz * CELL) / Math.abs(dz)) : Infinity;
    let tCell = 0;
    for (let iter = 0; iter < 400; iter++) {
      const arr = this.grid.get(cx * 73856093 ^ cz * 19349663);
      if (arr) {
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (b._s === s) continue;
          b._s = s;
          if (b.mat === 'fence') continue; // movement-only blocker
          const hit = rayBox(ox, oy, oz, dx, dy, dz, b.min, b.max, bestT);
          if (hit !== null && hit < bestT) { bestT = hit; best = b; }
        }
      }
      if (best && bestT <= Math.min(tMaxX, tMaxZ)) break;
      if (tMaxX < tMaxZ) { tCell = tMaxX; tMaxX += tDeltaX; cx += stepX; }
      else { tCell = tMaxZ; tMaxZ += tDeltaZ; cz += stepZ; }
      if (tCell > bestT || tCell > maxDist) break;
    }
    if (!best) return null;
    const hx = ox + dx * bestT, hy = oy + dy * bestT, hz = oz + dz * bestT;
    // determine face normal
    const e = 0.002;
    let n = [0, 1, 0];
    if (Math.abs(hx - best.min[0]) < e) n = [-1, 0, 0];
    else if (Math.abs(hx - best.max[0]) < e) n = [1, 0, 0];
    else if (Math.abs(hz - best.min[2]) < e) n = [0, 0, -1];
    else if (Math.abs(hz - best.max[2]) < e) n = [0, 0, 1];
    else if (Math.abs(hy - best.min[1]) < e) n = [0, -1, 0];
    return { t: bestT, box: best, normal: n, x: hx, y: hy, z: hz };
  }

  lineOfSight(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 0.001) return true;
    return !this.raycast(a.x, a.y, a.z, dx / d, dy / d, dz / d, d - 0.05);
  }
}

const _tmp = [];

export function rayBox(ox, oy, oz, dx, dy, dz, min, max, maxT) {
  let tmin = 0, tmax = maxT;
  // x
  if (Math.abs(dx) < 1e-9) { if (ox < min[0] || ox > max[0]) return null; }
  else {
    let t1 = (min[0] - ox) / dx, t2 = (max[0] - ox) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return null;
  }
  if (Math.abs(dy) < 1e-9) { if (oy < min[1] || oy > max[1]) return null; }
  else {
    let t1 = (min[1] - oy) / dy, t2 = (max[1] - oy) / dy;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return null;
  }
  if (Math.abs(dz) < 1e-9) { if (oz < min[2] || oz > max[2]) return null; }
  else {
    let t1 = (min[2] - oz) / dz, t2 = (max[2] - oz) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return null;
  }
  return tmin;
}

export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  if (tca < 0) return null;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  if (d2 > r * r) return null;
  return tca - Math.sqrt(r * r - d2);
}
