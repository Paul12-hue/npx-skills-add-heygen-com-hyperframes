// Map definitions. Each map is authored from boxes via MapBuilder.
import { cityOutskirts, countryOutskirts, desertOutskirts } from './outskirts.js';
import { MapBuilder } from './mapbuilder.js';

export const MAP_LIST = [
  { id: 'urban', name: 'Downtown', type: 'Urban', size: 'Medium', desc: 'Two-storey buildings, a shop with a rooftop and a busy intersection. Mixed ranges.' },
  { id: 'warehouse', name: 'Depot 9', type: 'Warehouse', size: 'Medium', desc: 'A huge storage hall with container lanes, catwalks and tight crate mazes.' },
  { id: 'town', name: 'Training Town', type: 'Suburb', size: 'Small', desc: 'Symmetric suburb with two houses facing off across a cul-de-sac. Fast and chaotic.' },
  { id: 'desert', name: 'Dune Outpost', type: 'Desert', size: 'Large', desc: 'Sun-baked outpost with containers, watchtowers and a fortified compound.' },
  { id: 'facility', name: 'Helix Labs', type: 'Facility', size: 'Medium', desc: 'Night-time research complex with neon labs, roof bridges and a central atrium.' },
  { id: 'rooftops', name: 'Skyline', type: 'Rooftops', size: 'Medium', desc: 'High-rise rooftops linked by bridges and stairways. Long sightlines, vertical fights.' },
];

export function buildMap(id) {
  switch (id) {
    case 'warehouse': return warehouse();
    case 'town': return town();
    case 'desert': return desert();
    case 'facility': return facility();
    case 'rooftops': return rooftops();
    default: return urban();
  }
}

// ---------------------------------------------------------------- URBAN
function urban() {
  const m = new MapBuilder('urban');
  m.bounds = { minX: -38, maxX: 38, minZ: -42, maxZ: 42 };
  m.theme = { look: 'golden', sky: [0x4f8fd6, 0xe8c9a4], fog: [55, 200], sun: [0.62, 0.36, 0.42], sunColor: 0xffc890, sunI: 3.4, turbidity: 2.8, rayleigh: 2.0, hemi: [0xcfe3ff, 0x6a6258], hemiI: 1.15, ambient: 'city' };
  m.box(-40, -1, -44, 40, 0, 44, 'asphalt');
  // sidewalks (visual)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    m.deco(sx > 0 ? 6 : -38, 0, sz > 0 ? 6 : -42, sx > 0 ? 38 : -6, 0.02, sz > 0 ? 42 : -6, 'sidewalk');
  }
  // road markings
  for (let z = -40; z < 40; z += 6) if (Math.abs(z) > 8) m.deco(-0.12, 0, z, 0.12, 0.025, z + 3, 'paint');
  for (let x = -36; x < 36; x += 6) if (Math.abs(x) > 8) m.deco(x, 0, -0.12, x + 3, 0.025, 0.12, 'paint');
  m.border();
  cityOutskirts(m);

  // NE: two-storey office
  m.building(10, -26, 26, -10, {
    floors: 2, wallMat: 'brickRed', floorMat: 'wood',
    doors: [{ side: 'w', at: 8 }, { side: 's', at: 4 }, { side: 'e', at: 12, floor: 0 }],
    windows: { w: [3, 13], s: [9, 13], n: [4, 8, 12], e: [5] },
    stair: { side: 'e', at: 1.4, len: 5.4, dir: '+z' },
    // downtown office: stone window surrounds, glass entrance canopies, plant on the flat roof
    style: { canopy: 'glass', ac: 0.15, rollerBox: false },
  });
  m.b(14, -22, 2.5, 1, 1.0, 0, 'woodDark'); // desks
  m.b(19, -14, 1, 3, 1.0, 0, 'woodDark');
  m.b(16, -20, 3, 1, 1.0, 3.4, 'woodDark');
  m.b(20, -14, 1.2, 1.2, 1.2, 3.4, 'crate');
  // back alley NE
  m.b(31, -16, 2, 4, 1.5, 0, 'containerG');
  m.crate(31, -22); m.crate(32.4, -22); m.crate(31.6, -22, 1.2, 1.2);
  m.b(30, -32, 8, 0.6, 1.3, 0, 'brick');
  m.car(20, -33, 'x', 'carBlue');
  m.b(10, -36, 3, 3, 2.2, 0, 'metal'); // generator
  m.crate(15, -38); m.crate(15, -39.4, 1.2);

  // NW: shop with rooftop
  m.building(-28, -24, -10, -10, {
    floors: 1, fh: 4, wallMat: 'plasterBlue', floorMat: 'tile', winW: 2.4, winH: 1.6, sill: 0.9,
    doors: [{ side: 'e', at: 7, w: 2 }, { side: 's', at: 9, w: 2 }, { side: 'n', at: 4 }],
    windows: { e: [2.5, 11.5], s: [3, 14.5], n: [10, 14] },
    // corner grocery: aluminium shopfront, striped awnings and a sign band
    style: { roofAccess: true, frame: 'alu', rollerBox: false, ac: 0, canopy: null, shop: { sides: ['e', 's'], text: 'MARKT', bg: '#1f5a3a', fg: '#f4f0e0', awning: ['#2f7a4a', '#f2efe6'] } },
  });
  // parapet with gap for stairs
  m.box(-28, 4.3, -24, -10, 5.0, -23.7, 'plasterBlue');
  m.box(-28, 4.3, -10.3, -10, 5.0, -10, 'plasterBlue');
  m.box(-10.3, 4.3, -23.7, -10, 5.0, -10.3, 'plasterBlue');
  m.box(-28, 4.3, -23.7, -27.7, 5.0, -21, 'plasterBlue');
  m.box(-28, 4.3, -18.5, -27.7, 5.0, -10.3, 'plasterBlue');
  m.stairs(-31, -21, -28, -10, '-z', 0, 4.3, 'metal');
  m.box(-31, 3.9, -21, -28, 4.3, -18.5, 'metal'); // landing
  // shelves inside the shop
  m.b(-22, -20, 6, 0.8, 1.6, 0, 'woodDark');
  m.b(-22, -15, 6, 0.8, 1.6, 0, 'woodDark');
  m.b(-14, -21, 2.5, 1, 1.1, 0, 'trim');
  m.b(-20, -12, 1.5, 1.5, 0.6, 4.3, 'metal'); // rooftop AC
  m.b(-16, -18, 2, 2, 1.2, 4.3, 'metal');
  // NW yard
  m.container(-30, -33, 'x', 0, 'containerB');
  m.crate(-22, -33); m.crate(-22, -34.4); m.crate(-22.6, -33.7, 1.2, 1.2);
  m.b(-16, -32, 0.6, 6, 1.2, 0, 'brick');
  m.car(-24, -38.5, 'x', 'carWhite');

  // SW: apartments
  m.building(-26, 10, -10, 24, {
    floors: 2, wallMat: 'plasterYellow', floorMat: 'wood',
    doors: [{ side: 'e', at: 7 }, { side: 'n', at: 4 }, { side: 'w', at: 10, floor: 0 }],
    windows: { e: [3, 11], n: [9, 13], s: [4, 8, 12], w: [4] },
    stair: { side: 'w', at: 1.4, len: 5.4, dir: '+z' },
    // tenement: iron balconies, AC units, water tank on the roof
    style: { waterTank: true, ac: 0.45, balconies: [{ side: 's', at: 4 }, { side: 's', at: 12 }] },
  });
  m.b(-15, 20, 2.5, 1, 1.0, 0, 'woodDark');
  m.b(-18, 13, 1, 2.5, 1.0, 3.4, 'woodDark');
  m.b(-13, 21, 1.2, 1.2, 1.2, 3.4, 'crate');
  m.b(-31, 20, 4, 1.8, 1.5, 0, 'containerG'); // dumpster
  m.b(-33, 30, 1, 10, 1.3, 0, 'brick');
  m.crate(-20, 30); m.crate(-18.8, 30); m.crate(-19.4, 30, 1.2, 1.2);
  m.car(-14, 34, 'z', 'carYellow');

  // SE: parking lot + kiosk
  m.building(16, 28, 24, 34, { floors: 1, fh: 3.2, wallMat: 'plasterWhite', floorMat: 'tile', doors: [{ side: 'n', at: 4, w: 2 }], windows: { w: [3], e: [3] },
    style: { rollerBox: false, ac: 0, canopy: null, shop: { sides: ['n'], text: 'KIOSK', bg: '#c8302a', fg: '#fff4d8', awning: ['#c8302a', '#f4efe4'], signY: 3.6, awningDoors: true } } });
  m.car(14, 12, 'z', 'carRed'); m.car(19, 12, 'z', 'carBlue'); m.car(29, 12.6, 'z', 'carWhite');
  m.car(24, 21, 'x', 'carYellow'); m.car(13, 21.5, 'x', 'carWhite');
  m.barrier(10, 17, 32, 17.5, 0.5, 'paintYellow');
  m.barrier(31, 26, 32, 34, 1.1, 'barrier');
  m.crate(33, 20); m.crate(33, 21.3);
  m.b(10, 30, 0.8, 0.8, 3.5, 0, 'metal'); // lamp post
  m.b(35, 36, 2, 4, 1.5, 0, 'containerG');

  // streets: cover objects
  m.box(-6.5, 0, -2.5, -2.5, 3.1, 2.5, 'busBody'); // bus across intersection
  m.box(-9.5, 0, -1.4, -6.5, 3.1, 1.4, 'busBody');
  m.deco(-9.52, 1.5, -1.42, -2.48, 2.5, 1.42, 'glassDark');
  m.car(3, -15, 'z', 'carRed');
  m.car(-3.5, -28, 'z', 'carWhite');
  m.car(3.5, 26, 'z', 'carBlue');
  m.car(-3, 15, 'z', 'carYellow');
  m.car(17, -3.5, 'x', 'carWhite');
  m.car(-20, 3.5, 'x', 'carRed');
  m.barrier(2, 4, 6, 4.6); m.barrier(4, -5, 4.6, -1);
  m.barrier(-28, -4.5, -24, -3.9); m.barrier(26, 3.9, 30, 4.5);
  m.barrier(-2, -36, 2, -35.4); m.barrier(-2, 35.4, 2, 36);
  m.crate(10, 2); m.crate(11.3, 2); m.crate(-12, -2.2);
  m.b(8, -8, 0.5, 0.5, 4.5, 0, 'metal'); m.b(-8, 8, 0.5, 0.5, 4.5, 0, 'metal'); // traffic lights

  // spawns
  for (const x of [-20, -12, -4, 4, 12, 20]) m.spawn('A', x, 0, 38, 0);
  m.spawn('A', -30, 0, 36, 0.5); m.spawn('A', 30, 0, 37, -0.5);
  for (const x of [-20, -12, -4, 4, 12, 20]) m.spawn('B', x, 0, -39, Math.PI);
  m.spawn('B', -33, 0, -38, Math.PI); m.spawn('B', 33, 0, -38, Math.PI);

  m.hardpoint(0, 0, 0, 5.5, 'Intersection');
  m.hardpoint(18, 3.4, -18, 4, 'Office');
  m.hardpoint(-18, 0, 17, 4, 'Apartments');
  m.hardpoint(22, 0, 16, 5, 'Parking');
  m.hardpoint(-19, 0, -17, 4.5, 'Shop');
  return m.build();
}

// ---------------------------------------------------------------- WAREHOUSE
function warehouse() {
  const m = new MapBuilder('warehouse');
  m.bounds = { minX: -34, maxX: 34, minZ: -24, maxZ: 24 };
  m.theme = { look: 'industrial', sky: [0x2a3340, 0x5a6470], fog: [40, 120], sun: [0.3, 1, 0.2], sunColor: 0xfff0d8, sunI: 0.7, hemi: [0xd8e4f0, 0x4a4036], hemiI: 1.5, ambient: 'indoor', indoor: true, noShadowSun: false };
  m.box(-36, -1, -26, 36, 0, 26, 'concreteFloor');
  m.perimeter(11, 'metalWall');
  // roof with skylights (visual only so light comes in)
  for (let x = -34; x < 34; x += 8.5) {
    m.deco(x, 11, -24, x + 6.5, 11.6, 24, 'metalDark', true);
    m.deco(x + 6.5, 11.5, -24, x + 8.5, 11.55, 24, 'skylight');
  }
  for (let x = -30; x <= 30; x += 10) m.deco(x - 0.2, 9.4, -24, x + 0.2, 10, 24, 'metalDark');
  // hanging lamps
  for (const x of [-22, 0, 22]) for (const z of [-11, 11]) { m.deco(x - 1.2, 8.6, z - 0.3, x + 1.2, 8.75, z + 0.3, 'lamp'); m.light(x, 8, z, 0xffe8c8, 30, 26); }

  // catwalks north and south (y = 4)
  for (const s of [-1, 1]) {
    const zIn = s * 20.5, zOut = s * 24;
    m.box(-26, 3.7, Math.min(zIn, zOut), 26, 4, Math.max(zIn, zOut), 'grate');
    m.box(-30, 4, s > 0 ? 20.5 : -20.6, 30, 5, s > 0 ? 20.6 : -20.5, 'railing', {}); // railing
    // stairs at both ends going up toward the walls
    m.stairs(-33, s > 0 ? 20.6 : -24, -26, s > 0 ? 24 : -20.6, '+x', 0, 4, 'grate');
    m.stairs(26, s > 0 ? 20.6 : -24, 33, s > 0 ? 24 : -20.6, '-x', 0, 4, 'grate');
    // supports
    for (let x = -24; x <= 24; x += 12) m.b(x, s * 21, 0.3, 0.3, 3.7, 0, 'metalDark');
  }
  // railing gaps for drops
  m.boxes = m.boxes.filter((b) => !(b.mat === 'railing'));
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? 20.5 : -20.6, z1 = s > 0 ? 20.6 : -20.5;
    m.box(-26, 4, z0, -8, 5, z1, 'railing');
    m.box(-4, 4, z0, 4, 5, z1, 'railing');
    m.box(8, 4, z0, 26, 5, z1, 'railing');
  }

  // central container stack with access
  m.container(0, 0, 'x', 0, 'containerR');
  m.container(0, -2.45, 'x', 0, 'containerB');
  m.container(0, -1.2, 'x', 2.6, 'containerY');
  m.stairs(3.05, -3.7, 6.5, 1.25, '-x', 0, 2.6, 'crate', 0.45);
  m.box(-3.05, 0, 2.5, -1, 1.2, 4, 'crate');

  // container lanes
  m.container(-14, -8, 'z', 0, 'containerB');
  m.container(-14, 8, 'z', 0, 'containerG');
  m.container(14, -8, 'z', 0, 'containerY');
  m.container(14, 8, 'z', 0, 'containerR');
  m.container(-14, 8, 'z', 2.6, 'containerR');
  m.container(14, -8, 'z', 2.6, 'containerB');
  m.container(-24, 0, 'x', 0, 'containerY');
  m.container(24, 0, 'x', 0, 'containerG');

  // shelving racks
  for (const x of [-26, 26]) {
    m.b(x, -11, 1.2, 7, 4.5, 0, 'rack');
    m.b(x, 11, 1.2, 7, 4.5, 0, 'rack');
  }
  for (const x of [-6, 6]) { m.b(x, -14, 7, 1.2, 3.0, 0, 'rack'); m.b(x, 14, 7, 1.2, 3.0, 0, 'rack'); }

  // crate clusters
  const cl = (x, z) => { m.crate(x, z); m.crate(x + 1.25, z); m.crate(x, z + 1.25); m.crate(x + 0.6, z + 0.6, 1.2, 1.2); m.crate(x + 1.9, z + 1.3, 0.7); };
  cl(-20, -17); cl(18, 15); cl(-21, 13.5); cl(19, -18); cl(-8, 5); cl(6, -7);
  m.crate(-9, -6, 0.8); m.crate(9, 6, 0.8);
  m.b(-31, -6, 3, 2, 1.0, 0, 'pallet'); m.b(31, 6, 3, 2, 1.0, 0, 'pallet');
  // forklift
  m.b(8, 18, 1.6, 2.6, 1.4, 0, 'paintYellow'); m.b(8, 18.4, 1.4, 1.2, 1.0, 1.4, 'metalDark'); m.b(8, 16.4, 1.4, 0.2, 2.6, 0, 'metalDark');
  m.b(-8, -18, 1.6, 2.6, 1.4, 0, 'paintYellow'); m.b(-8, -18.4, 1.4, 1.2, 1.0, 1.4, 'metalDark'); m.b(-8, -16.4, 1.4, 0.2, 2.6, 0, 'metalDark');
  // floor markings
  m.deco(-34, 0, -0.15, -18, 0.02, 0.15, 'paintYellow'); m.deco(18, 0, -0.15, 34, 0.02, 0.15, 'paintYellow');

  for (const z of [-15, -9, -3, 3, 9, 15]) m.spawn('A', -31, 0, z, -Math.PI / 2);
  m.spawn('A', -24, 4, -22.3, -Math.PI / 2); m.spawn('A', -24, 4, 22.3, -Math.PI / 2);
  for (const z of [-15, -9, -3, 3, 9, 15]) m.spawn('B', 31, 0, z, Math.PI / 2);
  m.spawn('B', 24, 4, -22.3, Math.PI / 2); m.spawn('B', 24, 4, 22.3, Math.PI / 2);

  m.hardpoint(0, 0, 6, 4.5, 'Center Dock');
  m.hardpoint(0, 4, -22, 4, 'North Catwalk');
  m.hardpoint(-20, 0, -4, 4.5, 'West Lane');
  m.hardpoint(20, 0, 4, 4.5, 'East Lane');
  m.hardpoint(0, 4, 22, 4, 'South Catwalk');
  return m.build();
}

// ---------------------------------------------------------------- TRAINING TOWN (symmetric)
function town() {
  const m = new MapBuilder('town');
  m.bounds = { minX: -30, maxX: 30, minZ: -22, maxZ: 22 };
  m.theme = { look: 'overcast', sky: [0x8aa8c8, 0xd8dde0], fog: [60, 220], sun: [-0.5, 0.62, 0.5], sunColor: 0xfff0d8, sunI: 3.0, clouds: 0.45, turbidity: 2.8, hemi: [0xdbeaff, 0x5f7a4a], hemiI: 1.2, ambient: 'wind' };
  m.box(-32, -1, -24, 32, 0, 24, 'grass');
  m.deco(-12, 0, -22, 12, 0.02, 22, 'asphalt');
  m.deco(-30, 0, -2, 30, 0.02, 2, 'sidewalk');
  m.border();
  countryOutskirts(m);

  m.mirror((s) => {
    const X = (v) => v * s; // mirror x
    const xa = X(-24), xb = X(-12);
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    // house (front faces centre)
    const front = s > 0 ? 'e' : 'w', back = s > 0 ? 'w' : 'e';
    m.building(x0, 2, x1, 14, {
      floors: 2, wallMat: s > 0 ? 'plasterBlue' : 'plasterYellow', floorMat: 'wood',
      doors: [{ side: front, at: 3 }, { side: back, at: 2.6 }, { side: 'n', at: 6 }],
      windows: { [front]: [7.5, 10], s: [3, 9], n: [10] },
      stair: { side: back, at: 4.5, len: 5.4, dir: '+z' },
      // two different family houses: slate gable roof with white shutters vs. clay hip roof, green shutters and a balcony
      style: s > 0
        ? { roof: 'gable', cover: 'slate', roofColor: 0x4d545e, shutters: '#eeeae0', chimney: 0.25, along: 'z' }
        : { roof: 'hip', cover: 'clay', roofColor: 0x9a5034, shutters: '#3f6b3a', chimney: 0.72, balconies: [{ side: front, at: 7.5, wide: 0.4 }], balconyMat: 'timber', balconyRail: 'timber' },
    });
    m.b(X(-16), 11, 1, 2.5, 1.0, 0, 'woodDark');
    m.b(X(-20), 5, 2, 1, 1.0, 3.4, 'woodDark');
    m.b(X(-15), 12, 1.2, 1.2, 1.2, 3.4, 'crate');
    // garage (open front)
    const g0 = Math.min(X(-24), X(-15)), g1 = Math.max(X(-24), X(-15));
    m.box(g0, 0, -12, g1, 3, -11.7, 'plasterWhite');
    m.box(s > 0 ? g0 : g1 - 0.3, 0, -11.7, s > 0 ? g0 + 0.3 : g1, 3, -4, 'plasterWhite');
    m.box(g0, 3, -12, g1, 3.3, -4, 'roof');
    m.car(X(-20), -8, 'x', s < 0 ? 'carBlue' : 'carRed');
    m.b(X(-23), -10.5, 1, 1, 1.2, 0, 'crate');
    // backyard fences (jumpable)
    const fx0 = Math.min(X(-28), X(-24.5)), fx1 = Math.max(X(-28), X(-24.5));
    m.box(fx0, 0, 6, fx1, 1.1, 6.2, 'fence');
    m.box(fx0, 0, -6, fx1, 1.1, -5.8, 'fence');
    m.b(X(-27), 16, 2.2, 2.2, 1.2, 0, 'woodDark'); // shed
    m.b(X(-26), 18.5, 3, 0.3, 1.1, 0, 'fence');
    m.b(X(-17), 18, 5, 0.3, 1.1, 0, 'fence');
    m.b(X(-12), 18, 1.4, 1.4, 1.4, 0, 'crate');
    m.b(X(-27), -16, 3, 3, 2.4, 0, 'woodDark');
    m.b(X(-20), -17, 4, 1.2, 0.8, 0, 'planter');
    // front yard cover
    m.b(X(-9), 7, 0.3, 4, 1.1, 0, 'fence');
    m.b(X(-9), -7, 0.3, 4, 1.1, 0, 'fence');
    m.b(X(-10), 17, 1.2, 1.2, 1.2, 0, 'crate');
    m.b(X(-8.5), -16, 2.4, 1.6, 1.3, 0, 'containerG');
    // spawns
    const team = s > 0 ? 'A' : 'B';
    const yaw = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    m.spawn(team, X(-27.5), 0, -18, yaw); m.spawn(team, X(-27.5), 0, 0, yaw); m.spawn(team, X(-27.5), 0, 10, yaw);
    m.spawn(team, X(-27), 0, 20.2, yaw); m.spawn(team, X(-20), 0, 20, yaw); m.spawn(team, X(-20), 0, -19.5, yaw);
  });
  // centre: bus + truck
  m.box(-1.3, 0, -8, 1.3, 3, 3, 'busBody');
  m.deco(-1.32, 1.6, -7.8, 1.32, 2.5, 2.8, 'glassDark');
  m.box(-1.2, 0, 9, 1.2, 2.6, 13, 'containerR');
  m.box(-1.2, 0, 13, 1.2, 2, 15, 'carWhite');
  m.b(4, -14, 1.2, 1.2, 1.2, 0, 'crate'); m.b(-4, 15, 1.2, 1.2, 1.2, 0, 'crate');
  m.b(-4.5, -3, 0.6, 2.6, 1.0, 0, 'barrier'); m.b(4.5, 4, 0.6, 2.6, 1.0, 0, 'barrier');
  m.b(0, 19, 6, 0.6, 1.0, 0, 'barrier'); m.b(0, -19, 6, 0.6, 1.0, 0, 'barrier');

  m.hardpoint(0, 0, 0, 5, 'Cul-de-sac');
  m.hardpoint(0, 0, 17, 4.5, 'South Street');
  m.hardpoint(0, 0, -15, 4.5, 'North Street');
  m.hardpoint(-18, 3.4, 8, 4, 'Blue House');
  m.hardpoint(18, 3.4, 8, 4, 'Yellow House');
  return m.build();
}

// ---------------------------------------------------------------- DESERT
function desert() {
  const m = new MapBuilder('desert');
  m.bounds = { minX: -42, maxX: 42, minZ: -42, maxZ: 42 };
  m.theme = { look: 'frontier', sky: [0x5f9ad0, 0xf0d0a0], fog: [50, 210], sun: [0.7, 0.42, -0.35], sunColor: 0xffd6a8, sunI: 3.4, turbidity: 3.2, rayleigh: 2.2, hemi: [0xfff0d0, 0x9a7a50], hemiI: 1.0, ambient: 'wind' };
  m.box(-44, -1, -44, 44, 0, 44, 'sand');
  // cliffs around
  const cliff = (x0, z0, x1, z1, h) => m.box(x0, 0, z0, x1, h, z1, 'rock');
  m.border();
  desertOutskirts(m);
  cliff(-42, -42, -34, -30, 7); cliff(34, 32, 42, 42, 8); cliff(-42, 34, -30, 42, 6); cliff(36, -42, 42, -34, 9);

  // central compound
  m.building(-8, -7, 8, 7, {
    floors: 2, wallMat: 'adobe', floorMat: 'woodDark', roofMat: 'adobe', parapet: false,
    doors: [{ side: 'n', at: 8, w: 2 }, { side: 's', at: 8, w: 2 }, { side: 'w', at: 3 }, { side: 'e', at: 1.9 }],
    windows: { n: [3, 13], s: [3, 13], w: [10], e: [3] },
    stair: { side: 'w', at: 5.5, len: 5.4, dir: '+z' },
    style: { canopySides: ['n', 's'] },
  });
  // roof access: external stairs and parapet with gaps
  m.stairs(8, -4, 10.6, 8.5, '-z', 0, 7.1, 'adobe');
  m.box(8, 6.7, -7, 10.6, 7.1, -4, 'adobe');
  m.box(-8, 7.1, -7, 8, 7.9, -6.7, 'adobe'); m.box(-8, 7.1, 6.7, 8, 7.9, 7, 'adobe');
  m.box(-8, 7.1, -6.7, -7.7, 7.9, 6.7, 'adobe');
  m.box(7.7, 7.1, -4, 8, 7.9, 6.7, 'adobe');
  m.b(3, -4, 3, 1, 1.0, 7.1, 'sandbag'); m.b(-4, 3, 1.2, 1.2, 1.2, 7.1, 'crate');
  m.b(3, -3, 1.6, 1.0, 1.0, 0, 'crate'); m.b(-3, 2, 1, 1, 1, 3.4, 'crate');

  // container yards
  m.container(-24, -20, 'x', 0, 'containerR'); m.container(-24, -17.5, 'x', 0, 'containerB'); m.container(-24, -18.7, 'x', 2.6, 'containerY');
  m.stairs(-31, -20, -27.05, -17.5, '+x', 0, 2.6, 'crate', 0.45);
  m.container(24, 20, 'x', 0, 'containerG'); m.container(24, 17.5, 'x', 0, 'containerR'); m.container(24, 18.7, 'x', 2.6, 'containerB');
  m.stairs(27.05, 17.5, 31, 20, '-x', 0, 2.6, 'crate', 0.45);
  m.container(-22, 18, 'z', 0, 'containerY'); m.container(22, -18, 'z', 0, 'containerG');
  m.container(-12, 28, 'x', 0, 'containerB'); m.container(12, -28, 'x', 0, 'containerR');
  m.container(30, 2, 'z', 0, 'containerB'); m.container(-30, -2, 'z', 0, 'containerG');

  // watchtowers
  const tower = (x, z) => {
    for (const dx of [-1.4, 1.4]) for (const dz of [-1.4, 1.4]) m.b(x + dx, z + dz, 0.3, 0.3, 4.5, 0, 'woodDark');
    m.b(x, z, 3.4, 3.4, 0.25, 4.5, 'wood');
    m.b(x, z - 1.6, 3.4, 0.15, 1, 4.75, 'wood'); m.b(x, z + 1.6, 3.4, 0.15, 1, 4.75, 'wood');
    m.b(x - 1.6, z + 0.5, 0.15, 2.4, 1, 4.75, 'wood');
    m.stairs(x + 1.7, z - 1.7, x + 3.3, z + 1.7, '-z', 0, 4.75, 'wood');
    m.deco(x - 1.8, 6.8, z - 1.8, x + 1.8, 7.0, z + 1.8, 'wood', true);
  };
  tower(-30, 30); tower(30, -30);

  // sandbag walls & rocks
  m.barrier(-6, -16, 6, -15, 1.1, 'sandbag'); m.barrier(-6, 15, 6, 16, 1.1, 'sandbag');
  m.barrier(-17, -6, -16, 6, 1.1, 'sandbag'); m.barrier(16, -6, 17, 6, 1.1, 'sandbag');
  const rock = (x, z, s) => { m.b(x, z, s, s * 0.8, s * 0.7, 0, 'rock'); m.b(x + s * 0.3, z - s * 0.2, s * 0.6, s * 0.6, s * 1.0, 0, 'rock'); };
  rock(-14, -30, 3); rock(14, 30, 3); rock(-32, 12, 2.6); rock(32, -12, 2.6); rock(-8, -24, 1.8); rock(8, 24, 1.8); rock(18, 6, 1.6); rock(-18, -6, 1.6);
  // ruined walls
  m.box(-26, 0, 6, -18, 3, 6.4, 'adobe'); m.box(-26, 0, 6.4, -25.6, 2, 11, 'adobe');
  m.box(18, 0, -6.4, 26, 3, -6, 'adobe'); m.box(25.6, 0, -11, 26, 2, -6.4, 'adobe');
  m.b(-12, 12, 3, 3, 2.2, 0, 'adobe'); m.b(12, -12, 3, 3, 2.2, 0, 'adobe');
  m.b(-34, -22, 1.2, 1.2, 1.2, 0, 'crate'); m.b(34, 22, 1.2, 1.2, 1.2, 0, 'crate');
  // tents / canopies
  m.deco(-20, 2.6, 24, -14, 2.8, 30, 'canvas', true); for (const [dx, dz] of [[-20, 24], [-14, 24], [-20, 30], [-14, 30]]) m.b(dx, dz, 0.15, 0.15, 2.6, 0, 'woodDark');
  m.deco(14, 2.6, -30, 20, 2.8, -24, 'canvas', true); for (const [dx, dz] of [[14, -24], [20, -24], [14, -30], [20, -30]]) m.b(dx, dz, 0.15, 0.15, 2.6, 0, 'woodDark');
  m.b(-17, 27, 2, 1.2, 0.9, 0, 'woodDark'); m.b(17, -27, 2, 1.2, 0.9, 0, 'woodDark');

  for (const z of [-24, -14, -4, 6, 16, 26]) m.spawn('A', -38, 0, z, -Math.PI / 2);
  m.spawn('A', -36, 0, -34 + 60, -Math.PI / 2); m.spawn('A', -37, 0, 0, -Math.PI / 2);
  for (const z of [-26, -16, -6, 4, 14, 24]) m.spawn('B', 38, 0, z, Math.PI / 2);
  m.spawn('B', 36, 0, -26, Math.PI / 2); m.spawn('B', 37, 0, 0, Math.PI / 2);

  m.hardpoint(0, 0, 0, 5, 'Compound');
  m.hardpoint(0, 7.1, 0, 4.5, 'Rooftop');
  m.hardpoint(-24, 0, -10, 5, 'West Yard');
  m.hardpoint(24, 0, 10, 5, 'East Yard');
  m.hardpoint(0, 0, 30, 5, 'Canyon');
  m.hardpoint(0, 0, -30, 5, 'Ridge');
  return m.build();
}

// ---------------------------------------------------------------- FACILITY (night, neon)
function facility() {
  const m = new MapBuilder('facility');
  m.bounds = { minX: -34, maxX: 34, minZ: -30, maxZ: 30 };
  m.theme = { look: 'neon', sky: [0x05070f, 0x1a2440], fog: [35, 140], sun: [-0.3, 0.9, 0.4], sunColor: 0x9fb8ff, sunI: 1.0, hemi: [0x7f96d0, 0x202634], hemiI: 1.25, ambient: 'tech', night: true, stars: true };
  m.box(-36, -1, -32, 36, 0, 32, 'floorTile');
  m.perimeter(8, 'darkpanel');
  for (let x = -32; x <= 32; x += 8) { m.deco(x - 0.1, 6.5, -30.01, x + 0.1, 7.5, -29.9, 'neonC'); m.deco(x - 0.1, 6.5, 29.9, x + 0.1, 7.5, 30.01, 'neonC'); }
  m.deco(-34, 7.6, -30, 34, 7.7, -29.85, 'neonC'); m.deco(-34, 7.6, 29.85, 34, 7.7, 30, 'neonC');

  // central atrium platform with pillar
  m.b(0, 0, 10, 10, 1.2, 0, 'panel');
  m.stairs(-2, 5, 2, 7, '-z', 0, 1.2, 'panel'); m.stairs(-2, -7, 2, -5, '+z', 0, 1.2, 'panel');
  m.stairs(5, -2, 7, 2, '-x', 0, 1.2, 'panel'); m.stairs(-7, -2, -5, 2, '+x', 0, 1.2, 'panel');
  m.b(0, 0, 1.8, 1.8, 6, 1.2, 'darkpanel');
  m.deco(-0.95, 1.4, -0.95, 0.95, 6.8, 0.95, 'neonC');
  m.light(0, 4, 0, 0x29f0ff, 25, 22);
  for (const [x, z] of [[-3.5, -3.5], [3.5, 3.5]]) m.b(x, z, 1.6, 0.6, 1.1, 1.2, 'darkpanel');
  m.b(3.5, -3.5, 0.6, 1.6, 1.1, 1.2, 'darkpanel'); m.b(-3.5, 3.5, 0.6, 1.6, 1.1, 1.2, 'darkpanel');

  // four lab buildings with walkable roofs (y = 3.6)
  const lab = (sx, sz, neon) => {
    const x0 = sx > 0 ? 12 : -28, x1 = x0 + 16;
    const z0 = sz > 0 ? 10 : -24, z1 = z0 + 14;
    const front = sz > 0 ? 'n' : 's'; const side = sx > 0 ? 'w' : 'e';
    m.building(x0, z0, x1, z1, {
      floors: 1, fh: 3.6, wallMat: 'panel', floorMat: 'floorTile', roofMat: 'darkpanel', winW: 2.6, winH: 1.3, sill: 1.0,
      doors: [{ side: front, at: 4, w: 2 }, { side: side, at: 7, w: 2 }, { side: front, at: 12, w: 2 }],
      windows: { [front]: [8], [side]: [3, 11], [front === 'n' ? 's' : 'n']: [4, 12] },
    });
    // server racks + desks
    m.b(x0 + 3, (z0 + z1) / 2, 1, 5, 2.4, 0, 'server'); m.deco(x0 + 3.51, 0.3, (z0 + z1) / 2 - 2.3, x0 + 3.53, 2.2, (z0 + z1) / 2 + 2.3, neon);
    m.b(x1 - 4, (z0 + z1) / 2, 4, 1.2, 1.0, 0, 'trim');
    m.b(x0 + 8, (z0 + z1) / 2 + (sz > 0 ? 2.5 : -2.5), 2, 1, 1.0, 0, 'trim');
    m.light((x0 + x1) / 2, 3, (z0 + z1) / 2, neon === 'neonP' ? 0xff3ddc : 0x29f0ff, 10, 12);
    // roof parapet with gaps + stairs on the outer side
    const rz = sz > 0 ? z1 : z0; // outer edge
    m.stairs(sx > 0 ? x1 - 7 : x0 + 1, sz > 0 ? z1 : z0 - 2.5, sx > 0 ? x1 - 1 : x0 + 7, sz > 0 ? z1 + 2.5 : z0, sx > 0 ? '-x' : '+x', 0, 3.9, 'panel');
    if (sx > 0) m.box(x0, 3.9, rz - 0.2, x1 - 8, 4.8, rz + 0.2, 'glassRail'); else m.box(x0 + 8, 3.9, rz - 0.2, x1, 4.8, rz + 0.2, 'glassRail');
    m.deco(x0, 3.6, (sz > 0 ? z0 : z1) - 0.05, x1, 3.75, (sz > 0 ? z0 : z1) + 0.05, neon);
    m.b((x0 + x1) / 2, (z0 + z1) / 2, 2.5, 2.5, 1.4, 3.9, 'darkpanel'); // roof vent cover
    void rz;
  };
  lab(1, 1, 'neonC'); lab(-1, 1, 'neonP'); lab(1, -1, 'neonP'); lab(-1, -1, 'neonC');
  // bridges between lab roofs over the east and west corridors (y = 3.9)
  m.box(-27, 3.6, -10, -23, 3.9, 10, 'grate'); m.box(23, 3.6, -10, 27, 3.9, 10, 'grate');
  m.box(-27.2, 3.9, -10, -27, 4.9, 10, 'glassRail'); m.box(-23, 3.9, -10, -22.8, 4.9, 10, 'glassRail');
  m.box(22.8, 3.9, -10, 23, 4.9, 10, 'glassRail'); m.box(27, 3.9, -10, 27.2, 4.9, 10, 'glassRail');
  for (const z of [-6, 0, 6]) { m.b(-25, z, 0.4, 0.4, 3.6, 0, 'metalDark'); m.b(25, z, 0.4, 0.4, 3.6, 0, 'metalDark'); }

  // corridor cover
  m.barrier(-18, -1, -16, 1, 1.1, 'darkpanel'); m.barrier(16, -1, 18, 1, 1.1, 'darkpanel');
  m.b(-10, -15, 2, 1.2, 1.2, 0, 'techCrate'); m.b(10, 15, 2, 1.2, 1.2, 0, 'techCrate');
  m.b(10, -16, 1.2, 1.2, 1.2, 0, 'techCrate'); m.b(-10, 16, 1.2, 1.2, 1.2, 0, 'techCrate');
  m.b(0, -18, 6, 0.8, 1.2, 0, 'darkpanel'); m.b(0, 18, 6, 0.8, 1.2, 0, 'darkpanel');
  m.b(-31, -27, 2, 2, 2, 0, 'techCrate'); m.b(31, 27, 2, 2, 2, 0, 'techCrate');
  m.b(-31, 27, 2, 2, 2, 0, 'techCrate'); m.b(31, -27, 2, 2, 2, 0, 'techCrate');
  // pipes along north/south walls
  m.box(-34, 0, -29.2, 34, 0.8, -28.4, 'metalDark'); m.box(-34, 0, 28.4, 34, 0.8, 29.2, 'metalDark');
  m.deco(-34, 0.0, -0.05, -12, 0.03, 0.05, 'neonC'); m.deco(12, 0.0, -0.05, 34, 0.03, 0.05, 'neonP');

  for (const z of [-18, -10, -3, 3, 10, 18]) m.spawn('A', -32, 0, z, -Math.PI / 2);
  m.spawn('A', -32, 0, -23, -Math.PI / 2); m.spawn('A', -32, 0, 23, -Math.PI / 2);
  for (const z of [-18, -10, -3, 3, 10, 18]) m.spawn('B', 32, 0, z, Math.PI / 2);
  m.spawn('B', 31, 0, 25, Math.PI / 2); m.spawn('B', 31, 0, -25, Math.PI / 2);

  m.hardpoint(0, 1.2, 0, 4.5, 'Atrium');
  m.hardpoint(-20, 0, 17, 4.5, 'Lab Gamma');
  m.hardpoint(20, 0, -17, 4.5, 'Lab Alpha');
  m.hardpoint(-25, 3.9, 0, 3.5, 'West Bridge');
  m.hardpoint(25, 3.9, 0, 3.5, 'East Bridge');
  return m.build();
}

// ---------------------------------------------------------------- ROOFTOPS
function rooftops() {
  const m = new MapBuilder('rooftops');
  m.bounds = { minX: -40, maxX: 40, minZ: -34, maxZ: 34 };
  m.killY = 4;
  m.theme = { look: 'neon', sky: [0x23305e, 0xff9a62], fog: [80, 260], sun: [-0.85, 0.2, 0.25], sunColor: 0xffb27a, sunI: 2.6, hemi: [0xffc8a8, 0x3a3048], hemiI: 1.15, ambient: 'high', sunset: true };
  // street far below (visual)
  m.deco(-200, -0.1, -200, 200, 0, 200, 'asphalt');
  const roof = (x0, z0, x1, z1, y, mat = 'roof', wall = 'facade') => {
    m.box(x0, 0, z0, x1, y - 0.3, z1, wall);
    m.box(x0, y - 0.3, z0, x1, y, z1, mat);
  };
  const ledge = (x0, z0, x1, z1, y) => { m.box(x0, y, z0, x1, y + 0.7, z1, 'trim'); m.fence(x0, y + 0.7, z0, x1, y + 2.6, z1); };
  const rail = (x0, y0, z0, x1, y1, z1) => { m.box(x0, y0, z0, x1, y1, z1, 'railing'); m.fence(x0, y1, z0, x1, Math.max(y1 + 1.8, 15), z1); };

  // A roof (west) y=10
  roof(-38, -12, -22, 12, 10);
  // B roof (east)
  roof(22, -12, 38, 12, 10);
  // north roof y=10
  roof(-30, -32, 30, -17, 10, 'roof', 'facadeB');
  // south roof y=11
  roof(-30, 17, 30, 32, 11, 'roof', 'facadeB');
  // central tower y=13
  roof(-8, -8, 8, 8, 13, 'helipad', 'facade');

  // ledges along roof edges (with gaps where bridges attach)
  // ledgeRun(axis, fixed0, fixed1, from, to, gaps, y)
  const ledgeRun = (axis, f0, f1, a, b, gaps, y) => {
    let cur = a;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > cur) (axis === 'x' ? ledge(cur, f0, g0, f1, y) : ledge(f0, cur, f1, g0, y)); cur = g1; }
    if (b > cur) (axis === 'x' ? ledge(cur, f0, b, f1, y) : ledge(f0, cur, f1, b, y));
  };
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -38 : 22, x1 = s < 0 ? -22 : 38;
    const gap = s < 0 ? [-28, -24] : [24, 28];
    ledgeRun('z', s < 0 ? -38 : 37.4, s < 0 ? -37.4 : 38, -12, 12, [], 10); // outer
    ledgeRun('x', -12, -11.4, x0, x1, [gap], 10);
    ledgeRun('x', 11.4, 12, x0, x1, [gap], 10);
    ledgeRun('z', s < 0 ? -22.6 : 22, s < 0 ? -22 : 22.6, -12, 12, [[-1.5, 1.5]], 10); // inner
  }
  const nsGaps = [[-28, -24], [-1.5, 1.5], [24, 28]];
  ledgeRun('x', -32, -31.4, -30, 30, [], 10); ledgeRun('x', -17.6, -17, -30, 30, nsGaps, 10);
  ledgeRun('z', -30, -29.4, -32, -17, [], 10); ledgeRun('z', 29.4, 30, -32, -17, [], 10);
  ledgeRun('x', 31.4, 32, -30, 30, [], 11); ledgeRun('x', 17, 17.6, -30, 30, nsGaps, 11);
  ledgeRun('z', -30, -29.4, 17, 32, [], 11); ledgeRun('z', 29.4, 30, 17, 32, [], 11);
  ledgeRun('x', -8, -7.6, -8, 8, [[-1.5, 1.5]], 13); ledgeRun('x', 7.6, 8, -8, 8, [[-1.5, 1.5]], 13);
  ledgeRun('z', -8, -7.6, -7.6, 7.6, [[-1.5, 1.5]], 13); ledgeRun('z', 7.6, 8, -7.6, 7.6, [[-1.5, 1.5]], 13);

  // bridges A/B roof -> north roof (y=10) at x [-28,-24] and [24,28]
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -28 : 24, x1 = s < 0 ? -24 : 28;
    m.box(x0, 9.7, -17, x1, 10, -12, 'grate');
    rail(x0 - 0.15, 10, -17, x0, 11, -12); rail(x1, 10, -17, x1 + 0.15, 11, -12);
    // to south roof (y=11): ramp of steps
    m.box(x0, 9.7, 12, x1, 10, 13.5, 'grate');
    m.stairs(x0, 13.5, x1, 17, '+z', 9.7, 11, 'grate', 0.35);
    rail(x0 - 0.15, 10, 12, x0, 11.5, 17); rail(x1, 10, 12, x1 + 0.15, 11.5, 17);
  }
  // bridges to the central tower (stairs up to 13)
  for (const s of [-1, 1]) {
    const xa = s * 22, xb = s * 13;
    m.box(Math.min(xa, xb), 9.7, -1.5, Math.max(xa, xb), 10, 1.5, 'grate');
    m.stairs(s < 0 ? -13 : 8, -1.5, s < 0 ? -8 : 13, 1.5, s < 0 ? '+x' : '-x', 9.7, 13, 'metal', 0.4);
    rail(Math.min(xa, s * 8), 10, -1.65, Math.max(xa, s * 8), 11, -1.5);
    rail(Math.min(xa, s * 8), 10, 1.5, Math.max(xa, s * 8), 11, 1.65);
  }
  // north roof (10) -> tower (13) and south roof (11) -> tower
  m.box(-1.5, 9.7, -17, 1.5, 10, -13, 'grate');
  m.stairs(-1.5, -13, 1.5, -8, '+z', 9.7, 13, 'metal', 0.4);
  rail(-1.65, 10, -17, -1.5, 11, -8); rail(1.5, 10, -17, 1.65, 11, -8);
  m.box(-1.5, 10.7, 13, 1.5, 11, 17, 'grate');
  m.stairs(-1.5, 8, 1.5, 13, '-z', 10.7, 13, 'metal', 0.4);
  rail(-1.65, 11, 8, -1.5, 12, 17); rail(1.5, 11, 8, 1.65, 12, 17);
  // props on A/B roofs
  for (const s of [-1, 1]) {
    const X = (v) => v * s;
    m.b(X(-31), -6, 3, 2, 1.6, 10, 'metal'); // AC units
    m.b(X(-31), 6, 3, 2, 1.6, 10, 'metal');
    m.b(X(-26), 0, 2, 5, 2.6, 10, 'facadeB'); // stair hut
    m.b(X(-35), 0, 1.2, 1.2, 1.2, 10, 'crate');
    m.b(X(-24.5), -8, 1.2, 1.2, 1.2, 10, 'crate');
    m.b(X(-24.5), 8.5, 1.2, 1.2, 1.2, 10, 'crate');
  }
  // north roof props: water tower, vents, billboard
  for (const [lx, lz] of [[-12, -26], [-9, -26], [-12, -23], [-9, -23]]) m.b(lx, lz, 0.3, 0.3, 3, 10, 'metalDark');
  m.box(-13, 13, -27, -8, 16, -22, 'woodDark');
  m.b(10, -24, 4, 2, 1.4, 10, 'metal'); m.b(20, -27, 2, 2, 2.2, 10, 'metal');
  m.b(-22, -22, 1.2, 1.2, 1.2, 10, 'crate'); m.b(-20.8, -22, 1.2, 1.2, 1.2, 10, 'crate');
  m.b(0, -28, 8, 0.5, 1.2, 10, 'trim');
  m.b(4, -20, 2, 0.6, 1.1, 10, 'barrier'); m.b(-6, -20.5, 2.2, 0.6, 1.1, 10, 'barrier');
  // billboard on south roof
  m.box(-8, 11, 29, 8, 11.4, 29.6, 'metalDark');
  for (const x of [-7, 0, 7]) m.b(x, 29.3, 0.3, 0.3, 2.5, 11, 'metalDark');
  m.box(-8, 13.5, 29.2, 8, 17.5, 29.4, 'billboard', { collide: false });
  m.b(-16, 24, 4, 2, 1.4, 11, 'metal'); m.b(16, 24, 4, 2, 1.4, 11, 'metal');
  m.b(-24, 20, 1.2, 1.2, 1.2, 11, 'crate'); m.b(24, 20, 1.2, 1.2, 1.2, 11, 'crate');
  m.b(6, 21, 2, 0.6, 1.1, 11, 'barrier'); m.b(-6, 21.5, 2, 0.6, 1.1, 11, 'barrier');
  // central tower props
  m.b(-5, -5, 1.6, 1.6, 1.4, 13, 'metal'); m.b(5, 5, 1.6, 1.6, 1.4, 13, 'metal');
  m.b(5.5, -5.5, 1.2, 1.2, 1.2, 13, 'crate'); m.b(-5.5, 5.5, 1.2, 1.2, 1.2, 13, 'crate');

  // skyline backdrop
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const ang = rnd() * Math.PI * 2, dist = 70 + rnd() * 110;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    const w = 8 + rnd() * 14, d = 8 + rnd() * 14, h = 15 + rnd() * 70;
    m.deco(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, rnd() > 0.5 ? 'facade' : 'facadeB');
  }

  for (const z of [-9, -4, 4, 9]) m.spawn('A', -34, 10, z, -Math.PI / 2);
  m.spawn('A', -28, 10, -8, -Math.PI / 2); m.spawn('A', -28, 10, 8, -Math.PI / 2); m.spawn('A', -34, 10, 0, -Math.PI / 2);
  for (const z of [-9, -4, 4, 9]) m.spawn('B', 34, 10, z, Math.PI / 2);
  m.spawn('B', 28, 10, -8, Math.PI / 2); m.spawn('B', 28, 10, 8, Math.PI / 2); m.spawn('B', 34, 10, 0, Math.PI / 2);

  m.hardpoint(0, 13, 0, 5, 'Helipad');
  m.hardpoint(-18, 10, -25, 4.5, 'Water Tower');
  m.hardpoint(18, 11, 25, 4.5, 'Billboard');
  m.hardpoint(14, 10, -25, 4.5, 'North Vents');
  m.hardpoint(-14, 11, 25, 4.5, 'South Roof');
  return m.build();
}
