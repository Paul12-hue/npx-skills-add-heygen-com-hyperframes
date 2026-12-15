// Small authoring toolkit used by the map definitions. Produces a plain data description of a map.

export class MapBuilder {
  constructor(id) {
    this.id = id;
    this.boxes = [];
    this.lights = [];
    this.spawns = { A: [], B: [] };
    this.hardpoints = [];
    this.buildings = [];
    this.houses = [];
    this.cars = [];
    this.theme = {};
    this.bounds = null;
    this.killY = -10;
  }

  // min/max form
  box(x0, y0, z0, x1, y1, z1, mat = 'concrete', opts = {}) {
    const b = {
      min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
      max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)],
      mat, collide: opts.collide !== false, visual: opts.visual !== false, shadow: opts.shadow !== false,
    };
    this.boxes.push(b);
    return b;
  }

  // centre form: centre x/z, width (x), depth (z), height, base y
  b(cx, cz, w, d, h, y = 0, mat = 'concrete', opts) {
    return this.box(cx - w / 2, y, cz - d / 2, cx + w / 2, y + h, cz + d / 2, mat, opts);
  }

  // Architecture for a decorative block (roof, windows, door), built by houses.js
  house(x0, z0, x1, z1, H, opts = {}) { this.houses.push({ x0, z0, x1, z1, H, ...opts }); }

  // Decorative only (no collision)
  deco(x0, y0, z0, x1, y1, z1, mat, shadow = false) { return this.box(x0, y0, z0, x1, y1, z1, mat, { collide: false, shadow }); }

  // Invisible blocker
  clip(x0, y0, z0, x1, y1, z1) { return this.box(x0, y0, z0, x1, y1, z1, 'clip', { visual: false }); }

  // Invisible movement-only blocker (bullets and sight pass through), e.g. above roof ledges
  fence(x0, y0, z0, x1, y1, z1) { return this.box(x0, y0, z0, x1, y1, z1, 'fence', { visual: false }); }

  light(x, y, z, color = 0xffffff, intensity = 8, dist = 18) { this.lights.push({ x, y, z, color, intensity, dist }); }

  spawn(team, x, y, z, yaw = 0) { this.spawns[team].push({ x, y, z, yaw }); }

  hardpoint(x, y, z, r = 4, name = '') { this.hardpoints.push({ x, y, z, r, name }); }

  // Wall running along an axis with openings. axis 'x': runs from a to b at z=c (thickness t centred)
  wall(axis, c, a, b, y0, y1, t, mat, openings = []) {
    const ops = openings.map((o) => ({ ...o })).sort((p, q) => p.a - q.a);
    let cur = a;
    const piece = (p0, p1, q0, q1) => {
      if (p1 - p0 < 0.01 || q1 - q0 < 0.01) return;
      if (axis === 'x') this.box(p0, q0, c - t / 2, p1, q1, c + t / 2, mat);
      else this.box(c - t / 2, q0, p0, c + t / 2, q1, p1, mat);
    };
    for (const o of ops) {
      piece(cur, o.a, y0, y1);
      const oy0 = o.y0 ?? y0, oy1 = o.y1 ?? y1;
      if (oy0 > y0) piece(o.a, o.b, y0, oy0);
      if (oy1 < y1) piece(o.a, o.b, oy1, y1);
      cur = o.b;
    }
    piece(cur, b, y0, y1);
  }

  // Staircase filling rectangle [x0,x1]x[z0,z1], ascending toward dir ('+x','-x','+z','-z') from yBase to yTop.
  stairs(x0, z0, x1, z1, dir, yBase, yTop, mat = 'concrete', rise = 0.4) {
    const n = Math.max(1, Math.ceil((yTop - yBase) / rise));
    const dy = (yTop - yBase) / n;
    const along = dir[1];
    const len = along === 'x' ? x1 - x0 : z1 - z0;
    const run = len / n;
    for (let i = 0; i < n; i++) {
      const top = yBase + dy * (i + 1);
      let s0, s1;
      if (dir[0] === '+') { s0 = (along === 'x' ? x0 : z0) + run * i; s1 = s0 + run; }
      else { s1 = (along === 'x' ? x1 : z1) - run * i; s0 = s1 - run; }
      if (along === 'x') this.box(s0, yBase, z0, s1, top, z1, mat);
      else this.box(x0, yBase, s0, x1, top, s1, mat);
    }
  }

  // Floor slab with an optional rectangular hole {x0,z0,x1,z1}
  slab(x0, z0, x1, z1, y, t, mat, hole = null) {
    if (!hole) { this.box(x0, y - t, z0, x1, y, z1, mat); return; }
    this.box(x0, y - t, z0, hole.x0, y, z1, mat);
    this.box(hole.x1, y - t, z0, x1, y, z1, mat);
    this.box(hole.x0, y - t, z0, hole.x1, y, hole.z0, mat);
    this.box(hole.x0, y - t, hole.z1, hole.x1, y, z1, mat);
  }

  // Generic hollow building. sides: n (z0), s (z1), w (x0), e (x1)
  // opts: floors, fh (floor height), wallMat, floorMat, roofMat, doors: [{side, at, w}] (at = offset from the side's min coordinate),
  // windows: {n:[offsets], s:[], ...} per floor (applied to every floor), stair: {side:'w'|'e'|'n'|'s', at, len} placed along a wall
  building(x0, z0, x1, z1, o = {}) {
    const floors = o.floors || 1, fh = o.fh || 3.4, t = 0.3;
    const wm = o.wallMat || 'plaster', fm = o.floorMat || 'wood', rm = o.roofMat || 'roof';
    const H = floors * fh;
    const doors = o.doors || [];
    const win = o.windows || {};
    const winW = o.winW || 1.4;
    const sides = {
      n: { axis: 'x', c: z0 + t / 2, a: x0, b: x1 },
      s: { axis: 'x', c: z1 - t / 2, a: x0, b: x1 },
      w: { axis: 'z', c: x0 + t / 2, a: z0 + t, b: z1 - t },
      e: { axis: 'z', c: x1 - t / 2, a: z0 + t, b: z1 - t },
    };
    for (const k of Object.keys(sides)) {
      const s = sides[k];
      for (let f = 0; f < floors; f++) {
        const fy0 = f * fh, fy1 = (f + 1) * fh;
        const ops = [];
        const base = k === 'n' || k === 's' ? x0 : z0;
        for (const d of doors) if (d.side === k && (d.floor || 0) === f) ops.push({ a: base + d.at - (d.w || 2.0) / 2, b: base + d.at + (d.w || 2.0) / 2, y0: fy0, y1: fy0 + (d.h || 2.5) });
        const wl = (win[k] || []);
        for (const w of wl) {
          const a = base + w - winW / 2, b = base + w + winW / 2;
          if (ops.some((p) => !(b < p.a || a > p.b))) continue;
          ops.push({ a, b, y0: fy0 + (o.sill ?? 1.05), y1: fy0 + (o.sill ?? 1.05) + (o.winH || 1.2) });
        }
        this.wall(s.axis, s.c, s.a, s.b, fy0, fy1, t, wm, ops);
      }
    }
    // floors
    if (!o.noFloor) this.box(x0 + t, 0, z0 + t, x1 - t, 0.05, z1 - t, fm, { shadow: false });
    const st = o.stair;
    for (let f = 1; f <= floors; f++) {
      const y = f * fh;
      if (f === floors) {
        this.box(x0, y, z0, x1, y + 0.3, z1, rm);
        if (o.parapet) {
          this.box(x0, y + 0.3, z0, x1, y + 1.2, z0 + 0.3, wm);
          this.box(x0, y + 0.3, z1 - 0.3, x1, y + 1.2, z1, wm);
          this.box(x0, y + 0.3, z0 + 0.3, x0 + 0.3, y + 1.2, z1 - 0.3, wm);
          this.box(x1 - 0.3, y + 0.3, z0 + 0.3, x1, y + 1.2, z1 - 0.3, wm);
        }
      } else {
        let hole = null;
        if (st) {
          hole = { ...this._stairRect(x0 + t, z0 + t, x1 - t, z1 - t, st) };
          const g = 0.6;
          if (st.side === 'w') hole.x1 += g; else if (st.side === 'e') hole.x0 -= g; else if (st.side === 'n') hole.z1 += g; else hole.z0 -= g;
        }
        this.slab(x0 + t, z0 + t, x1 - t, z1 - t, y, 0.3, fm, hole && { x0: hole.x0, z0: hole.z0, x1: hole.x1, z1: hole.z1 });
      }
    }
    if (st && floors > 1) {
      for (let f = 0; f < floors - 1; f++) {
        const r = this._stairRect(x0 + t, z0 + t, x1 - t, z1 - t, st);
        this.stairs(r.x0, r.z0, r.x1, r.z1, r.dir, f * fh, (f + 1) * fh, o.stairMat || 'wood');
      }
    }
    this.buildings.push({ x0, z0, x1, z1, H, floors, fh, doors, parapet: !!o.parapet, win, winW, winH: o.winH || 1.2, sill: o.sill ?? 1.05, wallMat: wm, style: o.style || null });
    return { x0, z0, x1, z1, H };
  }

  _stairRect(ix0, iz0, ix1, iz1, st) {
    const w = st.w || 2.2, len = st.len || 5.2, at = st.at || 0;
    switch (st.side) {
      case 'w': return { x0: ix0, x1: ix0 + w, z0: iz0 + at, z1: iz0 + at + len, dir: st.dir || '+z' };
      case 'e': return { x0: ix1 - w, x1: ix1, z0: iz0 + at, z1: iz0 + at + len, dir: st.dir || '+z' };
      case 'n': return { x0: ix0 + at, x1: ix0 + at + len, z0: iz0, z1: iz0 + w, dir: st.dir || '+x' };
      default: return { x0: ix0 + at, x1: ix0 + at + len, z0: iz1 - w, z1: iz1, dir: st.dir || '+x' };
    }
  }

  // Shipping container (solid) oriented along x or z
  container(cx, cz, along = 'x', y = 0, mat = 'containerR') {
    const L = 6.1, W = 2.45, H = 2.6;
    if (along === 'x') this.b(cx, cz, L, W, H, y, mat); else this.b(cx, cz, W, L, H, y, mat);
  }

  crate(cx, cz, s = 1.2, y = 0, mat = 'crate') { return this.b(cx, cz, s, s, s, y, mat); }

  car(cx, cz, along = 'x', mat = 'carRed') {
    const L = 4.4, W = 1.9;
    const first = this.boxes.length;
    if (along === 'x') {
      this.b(cx, cz, L, W, 0.95, 0.25, mat);
      this.b(cx - 0.2, cz, 2.3, W - 0.2, 0.6, 1.2, 'glassDark');
      this.deco(cx - L / 2 + 0.5, 0, cz - W / 2, cx - L / 2 + 1.1, 0.5, cz + W / 2, 'tire');
      this.deco(cx + L / 2 - 1.1, 0, cz - W / 2, cx + L / 2 - 0.5, 0.5, cz + W / 2, 'tire');
    } else {
      this.b(cx, cz, W, L, 0.95, 0.25, mat);
      this.b(cx, cz - 0.2, W - 0.2, 2.3, 0.6, 1.2, 'glassDark');
      this.deco(cx - W / 2, 0, cz - L / 2 + 0.5, cx + W / 2, 0.5, cz - L / 2 + 1.1, 'tire');
      this.deco(cx - W / 2, 0, cz + L / 2 - 1.1, cx + W / 2, 0.5, cz + L / 2 - 0.5, 'tire');
    }
    // collision for the underbody gap
    if (along === 'x') this.clip(cx - L / 2, 0, cz - W / 2, cx + L / 2, 0.25, cz + W / 2);
    else this.clip(cx - W / 2, 0, cz - L / 2, cx + W / 2, 0.25, cz + L / 2);
    this.cars.push({ cx, cz, along, mat, boxes: this.boxes.slice(first) });
  }

  // Low jersey barrier / sandbag wall
  barrier(x0, z0, x1, z1, h = 1.1, mat = 'barrier') { this.box(x0, 0, z0, x1, h, z1, mat); }

  // Perimeter walls around bounds
  perimeter(h, mat, t = 1) {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    this.box(minX - t, 0, minZ - t, maxX + t, h, minZ, mat);
    this.box(minX - t, 0, maxZ, maxX + t, h, maxZ + t, mat);
    this.box(minX - t, 0, minZ, minX, h, maxZ, mat);
    this.box(maxX, 0, minZ, maxX + t, h, maxZ, mat);
    // tall invisible clip above so nobody leaves the arena
    this.clip(minX - t, h, minZ - t, maxX + t, 60, minZ);
    this.clip(minX - t, h, maxZ, maxX + t, 60, maxZ + t);
    this.clip(minX - t, h, minZ, minX, 60, maxZ);
    this.clip(maxX, h, minZ, maxX + t, 60, maxZ);
  }

  // Invisible world border: movement-only walls at the arena edge, the world outside stays visible
  border(t = 1) {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    this.fence(minX - t, -1, minZ - t, maxX + t, 80, minZ);
    this.fence(minX - t, -1, maxZ, maxX + t, 80, maxZ + t);
    this.fence(minX - t, -1, minZ, minX, 80, maxZ);
    this.fence(maxX, -1, minZ, maxX + t, 80, maxZ);
  }

  // mirror helper: calls fn(sign) for +1 and -1
  mirror(fn) { fn(1); fn(-1); }

  build() {
    return {
      id: this.id, boxes: this.boxes, lights: this.lights, spawns: this.spawns, hardpoints: this.hardpoints, buildings: this.buildings, houses: this.houses, cars: this.cars,
      theme: this.theme, bounds: this.bounds, killY: this.killY,
    };
  }
}
