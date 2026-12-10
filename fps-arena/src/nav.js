// Auto-generated 2.5D navigation grid (multi-level) + A* pathfinding for bots.

const CS = 1.0; // cell size
const AGENT_R = 0.38, AGENT_H = 1.7, STEP = 0.5, MAX_DROP = 6;

export class NavGrid {
  constructor(col, bounds, killY) {
    this.col = col;
    this.minX = bounds.minX; this.minZ = bounds.minZ;
    this.nx = Math.ceil((bounds.maxX - bounds.minX) / CS);
    this.nz = Math.ceil((bounds.maxZ - bounds.minZ) / CS);
    this.columns = new Array(this.nx * this.nz); // each: array of node indices
    this.nodes = []; // {x,y,z,ix,iz,links:[{n,c}]}
    this.killY = killY;
    this.build();
  }

  build() {
    const col = this.col;
    // candidate floor heights per column from box tops
    const cand = new Array(this.nx * this.nz);
    for (const b of col.boxes) {
      const top = b.max[1];
      if (top <= this.killY + 0.5 || b.mat === 'fence') continue;
      // every column whose agent footprint touches the box top
      const ix0 = Math.max(0, Math.ceil((b.min[0] - AGENT_R - this.minX) / CS - 0.5));
      const ix1 = Math.min(this.nx - 1, Math.floor((b.max[0] + AGENT_R - this.minX) / CS - 0.5));
      const iz0 = Math.max(0, Math.ceil((b.min[2] - AGENT_R - this.minZ) / CS - 0.5));
      const iz1 = Math.min(this.nz - 1, Math.floor((b.max[2] + AGENT_R - this.minZ) / CS - 0.5));
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const k = ix * this.nz + iz;
        (cand[k] || (cand[k] = [])).push(top);
      }
    }
    for (let ix = 0; ix < this.nx; ix++) for (let iz = 0; iz < this.nz; iz++) {
      const k = ix * this.nz + iz;
      const list = cand[k];
      if (!list) continue;
      const x = this.minX + (ix + 0.5) * CS, z = this.minZ + (iz + 0.5) * CS;
      const ys = [...new Set(list.map((y) => Math.round(y * 100) / 100))].sort((a, b) => a - b);
      const arr = [];
      for (const y of ys) {
        if (col.overlaps(x, y + 0.02, z, AGENT_R, AGENT_H)) continue;
        // require floor support under the agent centre
        if (!col.overlaps(x, y - 0.05, z, AGENT_R * 0.92, 0.06)) continue;
        // skip if a node in this column is within step height (duplicate surface)
        if (arr.some((n) => Math.abs(this.nodes[n].y - y) < 0.3)) continue;
        const node = { x, y, z, ix, iz, links: [], id: this.nodes.length, cover: 0 };
        this.nodes.push(node);
        arr.push(node.id);
      }
      if (arr.length) this.columns[k] = arr;
    }
    // links
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (const n of this.nodes) {
      for (const [dx, dz] of dirs) {
        const ix = n.ix + dx, iz = n.iz + dz;
        if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) continue;
        const arr = this.columns[ix * this.nz + iz];
        if (!arr) continue;
        for (const id of arr) {
          const m = this.nodes[id];
          const dy = m.y - n.y;
          if (dy > 1.2 || dy < -MAX_DROP) continue;
          if (dy > STEP && !this.stairBetween(n, m)) continue;
          // diagonal: both orthogonal neighbours must be walkable at similar height
          if (dx && dz) {
            if (!this.nodeNear(n.ix + dx, n.iz, n.y, STEP) || !this.nodeNear(n.ix, n.iz + dz, n.y, STEP)) continue;
          }
          // clearance at midpoint (at higher of both heights)
          const mx = (n.x + m.x) / 2, mz = (n.z + m.z) / 2, my = Math.max(n.y, m.y);
          if (this.col.overlaps(mx, my + 0.05, mz, AGENT_R * 0.8, AGENT_H - 0.1)) continue;
          const c = Math.hypot(m.x - n.x, m.z - n.z) + Math.max(0, dy) * 0.5 + (dy < -STEP ? 1.5 : 0);
          n.links.push({ n: id, c, drop: dy < -STEP });
        }
      }
    }
    // cover score: number of blocked neighbouring directions (near walls / boxes)
    for (const n of this.nodes) {
      let blocked = 0;
      for (const [dx, dz] of dirs) {
        if (this.col.overlaps(n.x + dx * 0.9, n.y + 0.6, n.z + dz * 0.9, 0.2, 0.6)) blocked++;
      }
      n.cover = blocked;
    }
    // connected components over two-way links only (one-way drops do not join regions)
    const twoWay = (a, b) => this.nodes[b].links.some((l) => l.n === a);
    this.component = new Int32Array(this.nodes.length).fill(-1);
    let best = -1, bestSize = 0, comp = 0;
    for (const start of this.nodes) {
      if (this.component[start.id] !== -1) continue;
      const stack = [start.id]; this.component[start.id] = comp; let size = 0;
      while (stack.length) {
        const id = stack.pop(); size++;
        for (const l of this.nodes[id].links) if (this.component[l.n] === -1 && twoWay(id, l.n)) { this.component[l.n] = comp; stack.push(l.n); }
      }
      if (size > bestSize) { bestSize = size; best = comp; }
      comp++;
    }
    this.mainComp = best;
    this.mainNodes = this.nodes.filter((n) => this.component[n.id] === best);
  }

  // steep link: walk the segment and make sure every rise along the way is climbable (staircase)
  stairBetween(n, m) {
    const top = Math.max(n.y, m.y) + 0.45;
    let prev = n.y;
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const hit = this.col.raycast(n.x + (m.x - n.x) * t, top, n.z + (m.z - n.z) * t, 0, -1, 0, 3);
      if (!hit || hit.t < 0.01) return false;
      if (hit.y - prev > STEP + 0.02) return false;
      prev = hit.y;
    }
    return m.y - prev <= STEP + 0.02;
  }

  nodeNear(ix, iz, y, tol) {
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return false;
    const arr = this.columns[ix * this.nz + iz];
    if (!arr) return false;
    return arr.some((id) => Math.abs(this.nodes[id].y - y) <= tol);
  }

  // nearest node to a world position (searching nearby columns)
  find(x, y, z, radius = 2) {
    const cix = Math.floor((x - this.minX) / CS), ciz = Math.floor((z - this.minZ) / CS);
    let best = null, bestD = Infinity;
    for (let r = 0; r <= radius; r++) {
      for (let ix = cix - r; ix <= cix + r; ix++) for (let iz = ciz - r; iz <= ciz + r; iz++) {
        if (Math.max(Math.abs(ix - cix), Math.abs(iz - ciz)) !== r) continue;
        if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) continue;
        const arr = this.columns[ix * this.nz + iz];
        if (!arr) continue;
        for (const id of arr) {
          const n = this.nodes[id];
          const dy = n.y - y;
          if (dy > 1.0) continue; // node is above us
          const d = (n.x - x) ** 2 + (n.z - z) ** 2 + dy * dy * 4;
          if (d < bestD) { bestD = d; best = n; }
        }
      }
      if (best) return best;
    }
    return best;
  }

  // Is there walkable ground near (x,z) at roughly height y (no big drop)?
  walkable(x, y, z, maxDrop = 1.2) {
    const ix = Math.floor((x - this.minX) / CS), iz = Math.floor((z - this.minZ) / CS);
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return false;
    const arr = this.columns[ix * this.nz + iz];
    if (!arr) return false;
    for (const id of arr) { const dy = this.nodes[id].y - y; if (dy <= STEP + 0.05 && dy >= -maxDrop) return true; }
    return false;
  }

  randomNode(filter) {
    const list = this.mainNodes;
    for (let i = 0; i < 30; i++) {
      const n = list[(Math.random() * list.length) | 0];
      if (!filter || filter(n)) return n;
    }
    return list[(Math.random() * list.length) | 0];
  }

  // A* search. Returns array of nodes (excluding start) or null.
  path(start, goal, maxIter = 6000) {
    if (!start || !goal) return null;
    if (start === goal) return [goal];
    const N = this.nodes.length;
    if (!this.g || this.g.length !== N) { this.g = new Float32Array(N); this.from = new Int32Array(N); this.seen = new Uint32Array(N); this.closed = new Uint32Array(N); this.gen = 0; }
    const gen = ++this.gen;
    const g = this.g, from = this.from, seen = this.seen, closed = this.closed;
    const heap = new MinHeap();
    const h = (n) => Math.hypot(n.x - goal.x, n.z - goal.z) + Math.abs(n.y - goal.y) * 0.5;
    g[start.id] = 0; from[start.id] = -1; seen[start.id] = gen;
    heap.push(start.id, h(start));
    let iter = 0;
    let bestId = start.id, bestH = h(start);
    while (heap.size && iter++ < maxIter) {
      const id = heap.pop();
      if (closed[id] === gen) continue;
      closed[id] = gen;
      if (id === goal.id) { bestId = id; break; }
      const n = this.nodes[id];
      const hh = h(n);
      if (hh < bestH) { bestH = hh; bestId = id; }
      for (const l of n.links) {
        if (closed[l.n] === gen) continue;
        const ng = g[id] + l.c;
        if (seen[l.n] !== gen || ng < g[l.n]) {
          seen[l.n] = gen; g[l.n] = ng; from[l.n] = id;
          heap.push(l.n, ng + h(this.nodes[l.n]));
        }
      }
    }
    const out = [];
    let cur = bestId;
    while (cur !== -1 && cur !== start.id) { out.push(this.nodes[cur]); cur = from[cur]; }
    out.reverse();
    return out.length ? this.smooth(start, out) : null;
  }

  // remove intermediate nodes when a straight walk is possible (same height band)
  smooth(start, path) {
    const out = [];
    let anchor = start;
    for (let i = 0; i < path.length; i++) {
      const next = path[i + 1];
      if (next && this.straight(anchor, next)) continue;
      out.push(path[i]);
      anchor = path[i];
    }
    return out;
  }

  straight(a, b) {
    if (Math.abs(a.y - b.y) > 0.05) return false;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(d / 0.5);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      if (!this.walkable(x, a.y, z, 0.05)) return false;
      if (this.col.overlaps(x, a.y + 0.05, z, AGENT_R, AGENT_H - 0.1)) return false;
    }
    return true;
  }
}

class MinHeap {
  constructor() { this.ids = []; this.ks = []; }
  get size() { return this.ids.length; }
  push(id, k) {
    const ids = this.ids, ks = this.ks;
    let i = ids.length; ids.push(id); ks.push(k);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (ks[p] <= k) break;
      ids[i] = ids[p]; ks[i] = ks[p]; i = p;
    }
    ids[i] = id; ks[i] = k;
  }
  pop() {
    const ids = this.ids, ks = this.ks;
    const top = ids[0];
    const lastId = ids.pop(), lastK = ks.pop();
    if (ids.length) {
      let i = 0; const n = ids.length;
      while (true) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && ks[c + 1] < ks[c]) c++;
        if (ks[c] >= lastK) break;
        ids[i] = ids[c]; ks[i] = ks[c]; i = c;
      }
      ids[i] = lastId; ks[i] = lastK;
    }
    return top;
  }
}
