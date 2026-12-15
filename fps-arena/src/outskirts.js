// The world beyond the playable area. The arena edge is an invisible border (MapBuilder.border); past it
// the city / countryside / desert continues: streets, building blocks and a skyline, rolling hills and
// farmsteads, dunes and rock outcrops. All of it is decoration (no collision) and fades into the haze.
// true when a footprint reaches into the playable area (plus a margin)
function intrudes(B, x0, z0, x1, z1, mgn = 4) { return x1 > B.minX - mgn && x0 < B.maxX + mgn && z1 > B.minZ - mgn && z0 < B.maxZ + mgn; }
function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// split [a,b] into lots of random width, leaving gaps (street openings)
function lots(a, b, rnd, minW, maxW, gaps = []) {
  const out = [];
  let x = a;
  while (x < b - minW * 0.6) {
    const gap = gaps.find((g) => x >= g[0] - 0.01 && x < g[1]);
    if (gap) { x = gap[1]; continue; }
    let w = minW + rnd() * (maxW - minW);
    const next = gaps.find((g) => g[0] > x && g[0] < x + w);
    if (next) w = next[0] - x;
    w = Math.min(w, b - x);
    if (w > 3) out.push([x, x + w]);
    x += w;
  }
  return out;
}

export function cityOutskirts(m, opts = {}) {
  const rnd = seeded(4242);
  const B = m.bounds, road = opts.road ?? 12, walk = 4, depth = 16;
  const streets = opts.streets ?? [[-6, 6]];
  // outer ground, the ring road and its kerbs
  m.deco(-260, -1.02, -260, 260, -0.01, 260, 'asphalt');
  const ix0 = B.minX - road, ix1 = B.maxX + road, iz0 = B.minZ - road, iz1 = B.maxZ + road;
  // pavement band beyond the ring road, with a real kerb height
  const pave = (x0, z0, x1, z1) => m.deco(x0, 0, z0, x1, 0.15, z1, 'sidewalk');
  pave(ix0 - walk, iz0 - walk, ix1 + walk, iz0); pave(ix0 - walk, iz1, ix1 + walk, iz1 + walk);
  pave(ix0 - walk, iz0, ix0, iz1); pave(ix1, iz0, ix1 + walk, iz1);
  // lane markings on the ring road
  const dash = (x0, z0, x1, z1) => m.deco(x0, 0, z0, x1, 0.012, z1, 'paint');
  for (let x = ix0; x < ix1; x += 6) { dash(x, B.minZ - road / 2 - 0.1, x + 3, B.minZ - road / 2 + 0.1); dash(x, B.maxZ + road / 2 - 0.1, x + 3, B.maxZ + road / 2 + 0.1); }
  for (let z = iz0; z < iz1; z += 6) { dash(B.minX - road / 2 - 0.1, z, B.minX - road / 2 + 0.1, z + 3); dash(B.maxX + road / 2 - 0.1, z, B.maxX + road / 2 + 0.1, z + 3); }
  // building blocks around, with the arena's streets continuing out between them
  const mats = opts.mats || ['facade', 'facadeB'];
  const block = (x0, z0, x1, z1) => {
    const H = 9 + Math.floor(rnd() * 6) * 3.2 + (rnd() < 0.2 ? 12 : 0);
    const mat = mats[(rnd() * mats.length) | 0];
    m.deco(x0, 0, z0, x1, H, z1, mat, true);
    // roof parapet and rooftop clutter for a real skyline silhouette
    m.deco(x0 - 0.15, H, z0 - 0.15, x1 + 0.15, H + 0.6, z1 + 0.15, 'trim');
    if (rnd() < 0.6) { const cx = x0 + (x1 - x0) * (0.2 + rnd() * 0.5), cz = z0 + (z1 - z0) * (0.2 + rnd() * 0.5); m.deco(cx, H, cz, cx + 2.5, H + 2.2, cz + 2, 'metalDark'); }
    if (rnd() < 0.35) { const cx = x0 + (x1 - x0) * 0.6, cz = z0 + (z1 - z0) * 0.5; m.deco(cx, H, cz, cx + 1.6, H + 3.2, cz + 1.6, 'woodDark'); }
  };
  const o = walk;
  const gx = streets.map((s) => [s[0], s[1]]);
  for (const [a, b] of lots(ix0 - o - depth, ix1 + o + depth, rnd, 10, 22, gx)) { block(a, iz0 - o - depth, b, iz0 - o); block(a, iz1 + o, b, iz1 + o + depth); }
  for (const [a, b] of lots(iz0 - o, iz1 + o, rnd, 10, 22, gx)) { block(ix0 - o - depth, a, ix0 - o, b); block(ix1 + o, a, ix1 + o + depth, b); }
  // parked cars along the far kerb (visual only)
  if (opts.cars !== false) {
    const carMats = ['carRed', 'carBlue', 'carWhite', 'carYellow'];
    const park = (cx, cz, along) => {
      const first = m.boxes.length;
      m.car(cx, cz, along, carMats[(rnd() * 4) | 0]);
      for (let i = first; i < m.boxes.length; i++) m.boxes[i].collide = false;
    };
    for (let x = ix0 + 6; x < ix1 - 6; x += 7 + rnd() * 9) if (!gx.some((g) => x > g[0] - 3 && x < g[1] + 3)) { park(x, iz0 + 1.4, 'x'); if (rnd() < 0.7) park(x + 3, iz1 - 1.4, 'x'); }
    for (let z = iz0 + 6; z < iz1 - 6; z += 7 + rnd() * 9) if (!gx.some((g) => z > g[0] - 3 && z < g[1] + 3)) { park(ix0 + 1.4, z, 'z'); if (rnd() < 0.7) park(ix1 - 1.4, z + 3, 'z'); }
  }
  // distant skyline
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, d = 95 + rnd() * 90;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, w = 14 + rnd() * 18, dd = 14 + rnd() * 18, h = 20 + rnd() * 55;
    m.deco(x - w / 2, 0, z - dd / 2, x + w / 2, h, z + dd / 2, rnd() < 0.5 ? 'facade' : 'facadeB');
  }
}

export function countryOutskirts(m) {
  const rnd = seeded(9001);
  const B = m.bounds;
  m.deco(-260, -1.02, -260, 260, -0.01, 260, 'grassDark');
  // the village road continues out of the arena, a dirt track crosses it
  m.deco(-4, 0, B.maxZ, 4, 0.02, 220, 'asphalt'); m.deco(-4, 0, -220, 4, 0.02, B.minZ, 'asphalt');
  m.deco(-220, 0, -1.5, B.minX, 0.02, 1.5, 'sand'); m.deco(B.maxX, 0, -1.5, 220, 0.02, 1.5, 'sand');
  // rolling hills (sunk into the ground so only the rounded cap shows)
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, d = 70 + rnd() * 130;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, w = 40 + rnd() * 60, dd = 40 + rnd() * 60, h = 6 + rnd() * 16;
    if (Math.abs(x) < 8 || Math.abs(z) < 6 || intrudes(B, x - w / 2, z - dd / 2, x + w / 2, z + dd / 2, 6)) continue;
    m.deco(x - w / 2, -h, z - dd / 2, x + w / 2, h * 0.7, z + dd / 2, 'hill');
  }
  // farmsteads: house, barn, stepped roofs, hay bales and fences
  const farm = (x, z, rot) => {
    const w = rot ? 8 : 11, d = rot ? 11 : 8;
    m.deco(x - w / 2, 0, z - d / 2, x + w / 2, 5.5, z + d / 2, rnd() < 0.5 ? 'plasterWhite' : 'plaster', true);
    const roofs = [[0x9c4a2c, 'clay'], [0x4a5058, 'slate'], [0x7a4a32, 'clay']][(rnd() * 3) | 0];
    const wm = m.boxes[m.boxes.length - 1].mat;
    m.house(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 5.5, { along: rot ? 'z' : 'x', color: roofs[0], cover: roofs[1], wallMat: wm, windows: true, floors: 2, chimney: 0.3, shutters: rnd() < 0.5 ? '#3f6b3a' : '#7a3a2a' });
    m.deco(x + w / 2 + 3, 0, z - 5, x + w / 2 + 15, 7, z + 5, 'woodDark', true);
    m.house(x + w / 2 + 3, z - 5, x + w / 2 + 15, z + 5, 7, { along: 'x', cover: 'metal', color: 0x8a3a2c, wallMat: 'woodDark', gutters: false, trim: 'timber', pitch: 30 });
    for (let k = 0; k < 4; k++) m.deco(x - w / 2 - 4 - k * 1.7, 0, z + d / 2 + 1, x - w / 2 - 2.6 - k * 1.7, 1.4, z + d / 2 + 2.4, 'canvas');
    for (let k = -3; k <= 3; k++) m.deco(x - 14 + k * 0.02, 0, z + 12 + k * 3, x - 13.85, 1.1, z + 12.15 + k * 3, 'wood');
    m.deco(x - 14, 0.8, z + 3, x - 13.9, 0.92, z + 21, 'wood');
  };
  farm(-58, -40, false); farm(64, 36, true); farm(-70, 52, true); farm(50, -62, false); farm(110, -10, false);
}

export function desertOutskirts(m) {
  const rnd = seeded(31337), B = m.bounds;
  m.deco(-260, -1.02, -260, 260, -0.01, 260, 'sand');
  // dunes
  for (let i = 0; i < 55; i++) {
    const a = rnd() * Math.PI * 2, d = 66 + rnd() * 150;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, w = 24 + rnd() * 50, dd = 18 + rnd() * 40, h = 3 + rnd() * 11;
    if (intrudes(B, x - w / 2, z - dd / 2, x + w / 2, z + dd / 2, 5)) continue;
    m.deco(x - w / 2, -h, z - dd / 2, x + w / 2, h * 0.65, z + dd / 2, 'dune');
  }
  // rock outcrops framing the arena
  for (let i = 0; i < 40; i++) {
    const a = rnd() * Math.PI * 2, d = 56 + rnd() * 60;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, s = 6 + rnd() * 14, h = 5 + rnd() * 16;
    if (intrudes(B, x - s / 2, z - s * 0.4, x + s * 0.9, z + s * 0.5, 3)) continue;
    m.deco(x - s / 2, -2, z - s * 0.4, x + s / 2, h, z + s * 0.4, 'cliff', true);
    if (rnd() < 0.6) m.deco(x + s * 0.3, -2, z - s * 0.2, x + s * 0.3 + s * 0.6, h * 0.55, z + s * 0.5, 'cliff');
  }
  // a ruined village and a mesa on the horizon
  const ruin = (x, z) => {
    m.deco(x - 4, 0, z - 4, x + 4, 4 + rnd() * 3, z + 4, 'adobe', true);
    m.deco(x + 5, 0, z - 2, x + 9, 3, z + 3, 'adobe', true);
    m.deco(x - 4.3, 4, z - 4.3, x + 4.3, 4.4, z + 4.3, 'adobe');
  };
  ruin(-70, 20); ruin(-78, 34); ruin(66, 70); ruin(80, -55);
  m.deco(120, -10, -160, 210, 38, -90, 'cliff'); m.deco(-200, -10, 90, -110, 30, 170, 'cliff');
}
