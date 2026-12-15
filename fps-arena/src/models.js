// Procedural weapon and character models (stylised, built from primitives).
import * as THREE from 'three';
import { SKINS, WEAPONS } from './config.js';
import { makeTexture, makeSurface } from './textures.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Assets } from './assets.js';
import { MOBILE } from './device.js';
import { bloodTextures, bloodMaterial } from './blood.js';

const SCANNED = {
  bolt: { id: 'bolt_action_rifle_7_62', drop: /bullet/, dz: -0.23, dy: -0.03, muzzleY: -0.01, sight: 'bolt_action_rifle_7_62_scope', scope: true, left: [0, -0.06, -0.4], bolt: ['bolt_action_rifle_7_62_bolt_a', 'bolt_action_rifle_7_62_bolt_b'], magZ: -0.05 },
  pistol: { id: 'service_pistol', drop: /_b$|magazine|bullet/, dz: 0.017, dy: -0.03, muzzleY: 0.03, slide: ['service_pistol_slide_a', 'service_pistol_hammer_a'], left: [-0.02, -0.07, 0.03], magZ: 0.03 },
};

const boxGeoCache = new Map();
function boxGeo(w, h, d) {
  const k = `${w}|${h}|${d}`;
  if (!boxGeoCache.has(k)) {
    // bevelled edges catch highlights like machined / moulded parts
    const r = Math.min(w, h, d) * 0.3;
    boxGeoCache.set(k, r > 0.0015 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d));
  }
  return boxGeoCache.get(k);
}
const cylGeoCache = new Map();
function cylGeo(r, len, seg = 20) {
  const k = `${r}|${len}|${seg}`;
  if (!cylGeoCache.has(k)) { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); cylGeoCache.set(k, g); }
  return cylGeoCache.get(k);
}

// ---- surface maps for firearms (generated once): brushed/machined metal, stippled polymer, varnished walnut grain
const WTEX = {};
function canvasTex(size, paint, color = false, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4;
  return t;
}
// height field -> tangent-space normal map
function heightToNormal(h, size, strength) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const H = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function weaponTextures() {
  if (WTEX.ready) return WTEX;
  const S = 128;
  // brushed metal: fine streaks along one axis + a few machining marks
  const hb = new Float32Array(S * S);
  for (let y = 0; y < S; y++) { let v = Math.random(); for (let x = 0; x < S; x++) { v = v * 0.93 + Math.random() * 0.07; hb[y * S + x] = v * 0.6 + Math.random() * 0.05; } }
  WTEX.brushN = heightToNormal(hb, S, 1.6);
  WTEX.brushR = canvasTex(S, (g, n) => { g.fillStyle = '#777'; g.fillRect(0, 0, n, n); for (let i = 0; i < 260; i++) { const v = 90 + Math.random() * 90 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, Math.random() * n, n, 0.5 + Math.random()); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(200,200,200,0.35)'; g.beginPath(); g.arc(Math.random() * n, Math.random() * n, 2 + Math.random() * 6, 0, 6.3); g.fill(); } });
  // stippled polymer grip texture: random bumps
  const hp = new Float32Array(S * S);
  for (let i = 0; i < 900; i++) { const cx = Math.random() * S | 0, cy = Math.random() * S | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const d = dx * dx + dy * dy; if (d <= 4) hp[((cy + dy + S) % S) * S + ((cx + dx + S) % S)] += (1 - d / 5) * 0.5; } }
  WTEX.polyN = heightToNormal(hp, S, 1.4); WTEX.polyN.repeat.set(3, 3);
  // walnut: long wavy grain, darker figure lines, lighter rays
  WTEX.wood = canvasTex(256, (g, n) => {
    g.fillStyle = '#6b3a1c'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) {
      const y0 = Math.random() * n, a = 2 + Math.random() * 6, f = 0.01 + Math.random() * 0.03, ph = Math.random() * 6;
      const l = Math.random() < 0.5 ? `rgba(40,18,6,${0.15 + Math.random() * 0.35})` : `rgba(150,90,45,${0.1 + Math.random() * 0.25})`;
      g.strokeStyle = l; g.lineWidth = 0.6 + Math.random() * 2.4; g.beginPath();
      for (let x = 0; x <= n; x += 4) { const y = y0 + Math.sin(x * f + ph) * a + Math.sin(x * f * 3.1 + ph) * a * 0.3; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
  }, true);
  const hw = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) hw[y * S + x] = Math.sin(y * 0.9 + Math.sin(x * 0.05) * 4) * 0.15 + Math.random() * 0.05;
  WTEX.woodN = heightToNormal(hw, S, 1.2);
  // rubber: fine cross-hatch
  const hr = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) hr[y * S + x] = ((x + y) % 8 < 2 ? 0.5 : 0) + ((x - y + S) % 8 < 2 ? 0.5 : 0);
  WTEX.rubberN = heightToNormal(hr, S, 1.4);
  WTEX.ready = true;
  return WTEX;
}

function weaponMaterials(def, skinId, hero = true) {
  const skin = SKINS[skinId] || SKINS.default;
  const T = weaponTextures();
  const baseColor = skin.color ?? def.color;
  const v2 = (a) => new THREE.Vector2(a, a);
  // receiver: hard-anodised / Cerakote-coated aluminium with a thin satin clearcoat -> metallic sheen on edges
  // painted skins keep their paint; the factory finish is bare hard-anodised aluminium: lighter metal albedo, so it really shines
  const factory = !skin.color;
  const col = new THREE.Color(baseColor);
  if (factory) col.lerp(new THREE.Color(0x7d828a), 0.38);
  const body = new THREE.MeshPhysicalMaterial({
    color: col, metalness: factory ? 0.92 : Math.max(0.5, skin.metal), roughness: factory ? 0.24 : Math.min(0.45, skin.rough * 0.7 + 0.06),
    normalMap: T.brushN, normalScale: v2(0.22), roughnessMap: T.brushR,
    anisotropy: 0.55, clearcoat: skin.pattern === 'camo' ? 0.1 : 0.55, clearcoatRoughness: 0.18, envMapIntensity: 2.0,
  });
  if (skin.pattern === 'camo') { body.map = makeTexture('camo', baseColor, { size: 128 }); body.color.setHex(0xffffff); body.metalness = 0.25; body.anisotropy = 0; }
  // polymer furniture (grip, handguard, stock, mags): non-metal, stippled, satin
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x25272c, roughness: 0.5, metalness: 0.0, normalMap: T.polyN, normalScale: v2(0.22), sheen: 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x4a4e56), clearcoat: 0.15, clearcoatRoughness: 0.4, envMapIntensity: 1.3 });
  // barrel, pins, muzzle device: polished blued steel with brushed anisotropic highlights
  const metal = new THREE.MeshPhysicalMaterial({ color: 0x70757e, roughness: 0.13, metalness: 1, normalMap: T.brushN, normalScale: v2(0.1), roughnessMap: T.brushR, anisotropy: 0.75, clearcoat: 0.7, clearcoatRoughness: 0.06, iridescence: 0.1, envMapIntensity: 2.3 });
  // bright machined steel for bolt carrier, springs, ejector
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xcfd3d9, roughness: 0.09, metalness: 1, normalMap: T.brushN, normalScale: v2(0.12), anisotropy: 0.6, envMapIntensity: 2.3 });
  const accent = new THREE.MeshPhysicalMaterial({ color: skin.accent ?? 0x3a3d43, roughness: 0.2, metalness: 0.95, clearcoat: 0.5, clearcoatRoughness: 0.12, envMapIntensity: 2.0 });
  if (skin.emissive) { accent.emissive = new THREE.Color(skin.accent); accent.emissiveIntensity = 1.6; }
  // oiled walnut with a varnish clearcoat
  const wood = new THREE.MeshPhysicalMaterial({ map: skin.color ? null : T.wood, color: skin.color ? baseColor : 0xffffff, roughness: 0.48, metalness: 0, normalMap: T.woodN, normalScale: v2(0.3), clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.92, metalness: 0, normalMap: T.rubberN, normalScale: v2(0.6) });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x5aa8d8, roughness: 0.02, metalness: 0.1, emissive: 0x0b2233, transparent: true, opacity: 0.6, clearcoat: 1, iridescence: 0.6, iridescenceIOR: 1.6 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd6ae55, roughness: 0.16, metalness: 1, envMapIntensity: 2 });
  const red = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  // guns held by other characters are small on screen: drop the costly physical layers
  if (!hero) for (const m of [body, dark, metal, steel, accent, wood, glass]) { m.clearcoat = 0; m.sheen = 0; m.iridescence = 0; m.anisotropy = 0; }
  return { body, dark, metal, steel, accent, wood, rubber, glass, brass, red };
}

// small parts that make a box model read as a real firearm: trigger guard + trigger, cross pins, muzzle device,
// rubber butt pad, sling swivel, ejection port with a brass case visible inside
// grip: [y, z] of the pistol grip, w: receiver half-width, butt: [y, z, h] of the stock end, br: barrel radius, md: muzzle device
const DETAIL = {
  m4: { grip: [-0.08, 0.06], w: 0.031, butt: [-0.02, 0.365, 0.1], br: 0.012, md: 'bird', port: -0.02 },
  ak: { grip: [-0.08, 0.06], w: 0.032, butt: [-0.045, 0.38, 0.085], br: 0.012, md: 'brake', port: -0.05 },
  burst: { grip: [-0.09, -0.05], w: 0.036, butt: [-0.03, 0.29, 0.06], br: 0.014, md: 'bird', port: 0.02 },
  mp5: { grip: [-0.08, 0.04], w: 0.026, butt: [-0.02, 0.265, 0.08], br: 0.012, md: 'nub', port: -0.16 },
  vector: { grip: [-0.1, 0.03], w: 0.033, butt: [0.0, 0.31, 0.09], br: 0.012, md: 'nub', port: -0.04 },
  pump: { grip: [-0.07, 0.08], w: 0.03, butt: [-0.05, 0.4, 0.09], br: 0.018, md: null, port: -0.04 },
  tac: { grip: [-0.09, 0.08], w: 0.035, butt: [-0.02, 0.4, 0.1], br: 0.02, md: 'brake', port: -0.02 },
  bolt: { grip: [-0.08, 0.06], w: 0.03, butt: [-0.03, 0.42, 0.1], br: 0.014, md: 'brake', port: null },
  semi: { grip: [-0.09, 0.06], w: 0.033, butt: [-0.03, 0.44, 0.11], br: 0.014, md: 'brake', port: -0.04 },
  pistol: { grip: [-0.06, 0.03], w: 0.015, butt: null, br: 0, md: null, port: null, pistol: true },
  deagle: { grip: [-0.065, 0.03], w: 0.018, butt: null, br: 0, md: null, port: null, pistol: true },
};
const DGEO = {};
function dgeo(k, make) { return DGEO[k] || (DGEO[k] = make()); }
function addFirearmDetail(root, M, D, muzzleZ, muzzleY, add) {
  const [gy, gz] = D.grip;
  const ps = D.pistol ? 0.75 : 1;
  // trigger guard (half loop in the y-z plane) and a curved trigger blade
  const guard = dgeo('guard' + ps, () => new THREE.TorusGeometry(0.026 * ps, 0.0035, 6, 18, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2));
  add(root, guard, D.pistol ? M.dark : M.metal, 0, gy + 0.05 * ps, gz - 0.05 * ps);
  add(root, dgeo('trig', () => new THREE.BoxGeometry(0.006, 0.022, 0.006)), M.steel, 0, gy + 0.045 * ps, gz - 0.045 * ps, 0.35);
  // receiver cross pins (takedown / pivot) and screws, both sides
  const pin = dgeo('pin', () => new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 12).rotateZ(Math.PI / 2));
  for (const sx of [-1, 1]) {
    add(root, pin, M.metal, sx * (D.w + 0.001), gy + 0.075 * ps, gz - 0.02);
    if (!D.pistol) add(root, pin, M.metal, sx * (D.w + 0.001), gy + 0.085, gz - 0.16);
  }
  // ejection port: dark recess on the right with a brass case caught inside
  if (D.port != null) {
    add(root, dgeo('port', () => new THREE.BoxGeometry(0.003, 0.016, 0.05)), new THREE.MeshBasicMaterial({ color: 0x050505 }), D.w + 0.0015, 0.01, D.port);
    add(root, dgeo('case', () => new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 10).rotateX(Math.PI / 2)), M.brass, D.w - 0.002, 0.01, D.port);
  }
  // muzzle device
  if (D.md && D.br) {
    const r = D.br * 1.55, z = muzzleZ + 0.026;
    add(root, dgeo('md' + r, () => new THREE.CylinderGeometry(r, r, 0.052, 18).rotateX(Math.PI / 2)), M.metal, 0, muzzleY, z);
    const slot = new THREE.MeshBasicMaterial({ color: 0x070707 });
    if (D.md === 'bird') for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.6; add(root, dgeo('slot' + r, () => new THREE.BoxGeometry(0.003, 0.0035, 0.03)), slot, Math.cos(a) * r, muzzleY + Math.sin(a) * r, z - 0.004, 0, 0, a); }
    if (D.md === 'brake') for (const zz of [-0.012, 0.004]) for (const sx of [-1, 1]) add(root, dgeo('bslot' + r, () => new THREE.BoxGeometry(0.003, r * 1.2, 0.008)), slot, sx * r, muzzleY, z + zz);
    add(root, dgeo('bore' + r, () => new THREE.CircleGeometry(D.br * 0.6, 12)), slot, 0, muzzleY, muzzleZ - 0.0005, 0, Math.PI, 0);
  } else if (D.br) add(root, dgeo('bore' + D.br, () => new THREE.CircleGeometry(D.br * 0.6, 12)), new THREE.MeshBasicMaterial({ color: 0x070707 }), 0, muzzleY, muzzleZ - 0.0005, 0, Math.PI, 0);
  // rubber butt pad + sling swivel
  if (D.butt) {
    const [by, bz, bh] = D.butt;
    add(root, dgeo('pad' + bh, () => new RoundedBoxGeometry(0.054, bh, 0.016, 2, 0.006)), M.rubber, 0, by, bz + 0.006);
    add(root, dgeo('swivel', () => new THREE.TorusGeometry(0.011, 0.0022, 6, 14).rotateY(Math.PI / 2)), M.steel, 0, by - bh / 2 - 0.006, bz - 0.06);
  }
}

// Build a weapon model. Returns { root, muzzle, parts, sightY, sightZ, mats }
export function buildWeapon(id, skinId = 'default', withArms = false, armColor = 0x2b2f36, hero = withArms) {
  const def = WEAPONS[id];
  const M = weaponMaterials(def, skinId, hero);
  const root = new THREE.Group();
  const parts = {};
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m);
    return m;
  };
  const B = (p, w, h, d, mat, x, y, z, rx, ry, rz) => add(p, boxGeo(w, h, d), mat, x, y, z, rx, ry, rz);
  const C = (p, r, len, mat, x, y, z, seg) => add(p, cylGeo(r, len, seg), mat, x, y, z);
  const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  // open reflex sight: thin frame around the line of sight, nearly clear glass, glowing dot at the sight line
  const redDot = (y, zf, zb, w, h, base = true) => {
    const t = 0.0035, len = zb - zf, zc = (zf + zb) / 2;
    const frame = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.4, metalness: 0.6 });
    // hood: top, sides and bottom lip, longer at the front like a real reflex sight
    add(root, new THREE.BoxGeometry(w + 2 * t, t, len), frame, 0, y + h / 2 + t / 2, zc);
    add(root, new THREE.BoxGeometry(t, h + t, len), frame, -(w / 2 + t / 2), y, zc);
    add(root, new THREE.BoxGeometry(t, h + t, len), frame, w / 2 + t / 2, y, zc);
    add(root, new THREE.BoxGeometry(w + 2 * t, t * 1.4, len), frame, 0, y - h / 2 - t * 0.7, zc);
    if (base) add(root, new THREE.BoxGeometry(w * 0.9, 0.012, len * 0.8), M.dark, 0, y - h / 2 - t * 1.4 - 0.006, zc);
    const lens = new THREE.MeshStandardMaterial({ color: 0xa8d8ff, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, emissive: 0x0a1a2a, emissiveIntensity: 0.4 });
    add(root, new THREE.PlaneGeometry(w, h), lens, 0, y, zf + 0.002);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0011, 16), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }));
    dot.position.set(0, y, zf + 0.004); root.add(dot);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.0034, 16), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.28, toneMapped: false, depthWrite: false }));
    glow.position.set(0, y, zf + 0.0035); root.add(glow);
  };
  let muzzleZ = -0.6, muzzleY = 0.02, sightY = 0.08, sightZ = 0, leftHand = new THREE.Vector3(0, -0.03, -0.3);
  let scope = false;

  // photo-scanned firearms (Poly Haven): placed so grip, sight line and muzzle line up with the rig
  const scan = SCANNED[def.model];
  const scanned = scan && (skinId === 'default' || !SKINS[skinId]) && Assets.hasModel(scan.id);
  if (scanned) {
    const g = Assets.model(scan.id).scene.clone(true);
    const drop = [];
    g.traverse((o) => { if (o.isMesh && scan.drop.test(o.name)) drop.push(o); });
    for (const o of drop) o.parent.remove(o);
    const holder = new THREE.Group();
    holder.rotation.y = Math.PI / 2; // scans run along +x: turn the muzzle to -z
    holder.position.set(0, scan.dy, scan.dz);
    holder.add(g);
    root.add(holder);
    root.updateMatrixWorld(true);
    g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.envMapIntensity = 1.9; if (o.material.metalness > 0.3) o.material.roughness = Math.max(0.12, o.material.roughness * 0.75); o.castShadow = false; o.receiveShadow = false; } });
    const box = new THREE.Box3().setFromObject(g);
    const local = (o) => new THREE.Box3().setFromObject(o).applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert());
    muzzleZ = box.min.z + 0.01; muzzleY = scan.muzzleY;
    const sightNode = scan.sight && g.getObjectByName(scan.sight);
    if (sightNode) { const sb = local(sightNode); sightY = (sb.min.y + sb.max.y) / 2; } else sightY = box.max.y + 0.004;
    leftHand.set(...scan.left);
    scope = !!scan.scope;
    const regroup = (names, key) => {
      const grp = group(root);
      for (const n of names) { const o = g.getObjectByName(n); if (o) grp.attach(o); }
      parts[key] = grp;
    };
    if (scan.bolt) regroup(scan.bolt, 'bolt');
    if (scan.slide) regroup(scan.slide, 'slide');
    parts.mag = group(root, 0, -0.07, scan.magZ);
  }
  if (!scanned) switch (def.model) {
    case 'm4': {
      B(root, 0.06, 0.08, 0.36, M.body, 0, 0.0, -0.06);
      B(root, 0.068, 0.075, 0.26, M.dark, 0, 0.005, -0.36);
      for (let i = 0; i < 5; i++) B(root, 0.072, 0.012, 0.02, M.metal, 0, 0.045, -0.26 - i * 0.045);
      C(root, 0.012, 0.22, M.metal, 0, 0.01, -0.58); C(root, 0.018, 0.05, M.dark, 0, 0.01, -0.7);
      B(root, 0.05, 0.07, 0.2, M.body, 0, -0.005, 0.22); B(root, 0.055, 0.1, 0.05, M.dark, 0, -0.02, 0.34);
      B(root, 0.035, 0.1, 0.045, M.dark, 0, -0.08, 0.06, 0.3);
      parts.mag = group(root, 0, -0.08, -0.1); B(parts.mag, 0.032, 0.13, 0.065, M.dark, 0, -0.03, 0, -0.15);
      redDot(0.084, -0.078, 0.0, 0.036, 0.03);
      B(root, 0.012, 0.02, 0.1, M.accent, 0.031, 0.0, -0.06);
      parts.bolt = group(root, 0.032, 0.012, -0.02); B(parts.bolt, 0.008, 0.015, 0.05, M.steel, 0, 0, 0);
      muzzleZ = -0.74; muzzleY = 0.01; sightY = 0.084; leftHand.set(0, -0.035, -0.36);
      break;
    }
    case 'ak': {
      B(root, 0.062, 0.085, 0.38, M.dark, 0, 0, -0.05);
      B(root, 0.07, 0.065, 0.22, M.wood, 0, -0.005, -0.34); B(root, 0.05, 0.03, 0.2, M.wood, 0, 0.04, -0.33);
      C(root, 0.012, 0.3, M.metal, 0, 0.012, -0.58); C(root, 0.008, 0.2, M.metal, 0, 0.045, -0.48);
      B(root, 0.01, 0.03, 0.01, M.dark, 0, 0.05, -0.7); B(root, 0.02, 0.02, 0.03, M.dark, 0, 0.055, 0.05);
      B(root, 0.05, 0.08, 0.26, M.wood, 0, -0.03, 0.25, 0.12); B(root, 0.035, 0.1, 0.045, M.wood, 0, -0.08, 0.06, 0.3);
      parts.mag = group(root, 0, -0.07, -0.13);
      B(parts.mag, 0.03, 0.09, 0.07, M.body, 0, -0.03, 0, -0.2); B(parts.mag, 0.03, 0.09, 0.07, M.body, 0, -0.1, -0.04, -0.55);
      B(root, 0.012, 0.03, 0.12, M.accent, 0.032, 0.01, -0.02);
      parts.bolt = group(root, 0.034, 0.02, -0.05); B(parts.bolt, 0.01, 0.015, 0.03, M.steel, 0, 0, 0);
      muzzleZ = -0.74; muzzleY = 0.012; sightY = 0.062; leftHand.set(0, -0.04, -0.34);
      break;
    }
    case 'burst': {
      B(root, 0.07, 0.1, 0.5, M.body, 0, 0, -0.08); B(root, 0.072, 0.04, 0.4, M.accent, 0, 0.06, -0.12);
      B(root, 0.06, 0.06, 0.18, M.dark, 0, -0.03, 0.2); C(root, 0.014, 0.18, M.metal, 0, 0.0, -0.42); C(root, 0.02, 0.06, M.dark, 0, 0.0, -0.52);
      B(root, 0.035, 0.1, 0.045, M.dark, 0, -0.09, -0.05, 0.25);
      parts.mag = group(root, 0, -0.06, 0.12); B(parts.mag, 0.03, 0.11, 0.07, M.dark, 0, -0.04, 0, 0.1);
      redDot(0.122, -0.092, -0.012, 0.042, 0.036);
      parts.bolt = group(root, 0.036, 0.02, 0.0); B(parts.bolt, 0.008, 0.015, 0.04, M.steel, 0, 0, 0);
      muzzleZ = -0.56; muzzleY = 0.0; sightY = 0.122; leftHand.set(0, -0.045, -0.3);
      break;
    }
    case 'mp5': {
      C(root, 0.032, 0.32, M.body, 0, 0.01, -0.12, 12); B(root, 0.05, 0.06, 0.3, M.body, 0, -0.01, -0.1);
      B(root, 0.06, 0.055, 0.14, M.dark, 0, -0.005, -0.32); C(root, 0.012, 0.1, M.metal, 0, 0.01, -0.44);
      B(root, 0.03, 0.03, 0.2, M.metal, 0, 0.0, 0.14); B(root, 0.045, 0.08, 0.03, M.dark, 0, -0.02, 0.25);
      B(root, 0.034, 0.1, 0.045, M.dark, 0, -0.08, 0.04, 0.3);
      parts.mag = group(root, 0, -0.06, -0.15); B(parts.mag, 0.026, 0.13, 0.05, M.dark, 0, -0.05, -0.02, -0.35);
      B(root, 0.012, 0.035, 0.012, M.dark, 0, 0.055, -0.38); B(root, 0.025, 0.035, 0.02, M.dark, 0, 0.055, 0.02);
      parts.bolt = group(root, 0, 0.035, -0.24); B(parts.bolt, 0.012, 0.03, 0.02, M.steel, 0, 0, 0);
      B(root, 0.01, 0.02, 0.12, M.accent, 0.034, 0.005, -0.1);
      muzzleZ = -0.5; muzzleY = 0.01; sightY = 0.07; leftHand.set(0, -0.04, -0.32);
      break;
    }
    case 'vector': {
      B(root, 0.065, 0.12, 0.34, M.body, 0, 0, -0.08); B(root, 0.06, 0.07, 0.15, M.dark, 0, 0.02, -0.31);
      C(root, 0.012, 0.1, M.metal, 0, 0.03, -0.42); B(root, 0.05, 0.04, 0.2, M.dark, 0, 0.02, 0.18); B(root, 0.05, 0.09, 0.04, M.dark, 0, 0.0, 0.29);
      B(root, 0.034, 0.1, 0.045, M.dark, 0, -0.1, 0.03, 0.25);
      parts.mag = group(root, 0, -0.07, -0.12); B(parts.mag, 0.03, 0.16, 0.05, M.dark, 0, -0.07, 0, -0.05);
      B(root, 0.08, 0.012, 0.3, M.accent, 0, 0.065, -0.1);
      redDot(0.104, -0.115, -0.045, 0.036, 0.03);
      parts.bolt = group(root, 0.034, 0.04, -0.04); B(parts.bolt, 0.008, 0.02, 0.03, M.steel, 0, 0, 0);
      muzzleZ = -0.47; muzzleY = 0.03; sightY = 0.104; leftHand.set(0, -0.03, -0.3);
      break;
    }
    case 'pump': {
      B(root, 0.06, 0.08, 0.24, M.dark, 0, 0, -0.02);
      C(root, 0.018, 0.56, M.metal, 0, 0.02, -0.42); C(root, 0.016, 0.44, M.dark, 0, -0.025, -0.36);
      B(root, 0.05, 0.085, 0.3, M.wood, 0, -0.035, 0.25, 0.15); B(root, 0.035, 0.09, 0.045, M.wood, 0, -0.07, 0.08, 0.35);
      parts.pump = group(root, 0, -0.025, -0.36); B(parts.pump, 0.055, 0.05, 0.16, M.wood, 0, 0, 0);
      for (let i = 0; i < 4; i++) B(parts.pump, 0.058, 0.006, 0.01, M.dark, 0, 0.0, -0.06 + i * 0.04);
      B(root, 0.006, 0.012, 0.006, M.accent, 0, 0.045, -0.68);
      B(root, 0.012, 0.03, 0.18, M.accent, 0.032, 0.0, -0.02);
      parts.mag = group(root, 0, -0.04, 0.02);
      muzzleZ = -0.7; muzzleY = 0.02; sightY = 0.05; leftHand.set(0, -0.06, -0.36);
      break;
    }
    case 'tac': {
      B(root, 0.07, 0.1, 0.36, M.body, 0, 0, -0.04); B(root, 0.065, 0.07, 0.22, M.dark, 0, 0.0, -0.32);
      C(root, 0.02, 0.2, M.metal, 0, 0.02, -0.5); C(root, 0.026, 0.05, M.dark, 0, 0.02, -0.62);
      B(root, 0.05, 0.07, 0.22, M.dark, 0, -0.01, 0.26); B(root, 0.055, 0.1, 0.04, M.dark, 0, -0.02, 0.38);
      B(root, 0.035, 0.1, 0.045, M.dark, 0, -0.09, 0.08, 0.3);
      parts.mag = group(root, 0, -0.08, -0.12); B(parts.mag, 0.045, 0.12, 0.09, M.dark, 0, -0.04, 0, -0.1);
      B(root, 0.072, 0.012, 0.34, M.accent, 0, 0.055, -0.15);
      redDot(0.096, -0.09, -0.01, 0.036, 0.03);
      parts.bolt = group(root, 0.037, 0.02, -0.02); B(parts.bolt, 0.008, 0.02, 0.05, M.steel, 0, 0, 0);
      muzzleZ = -0.66; muzzleY = 0.02; sightY = 0.096; leftHand.set(0, -0.04, -0.34);
      break;
    }
    case 'bolt': {
      B(root, 0.06, 0.07, 0.4, M.body, 0, 0, -0.05); B(root, 0.05, 0.05, 0.36, M.body, 0, -0.01, -0.4);
      C(root, 0.014, 0.55, M.metal, 0, 0.015, -0.68); C(root, 0.022, 0.08, M.dark, 0, 0.015, -0.97);
      B(root, 0.05, 0.1, 0.3, M.body, 0, -0.03, 0.27, 0.1); B(root, 0.055, 0.03, 0.12, M.accent, 0, 0.02, 0.27);
      B(root, 0.035, 0.1, 0.045, M.body, 0, -0.08, 0.06, 0.35);
      parts.mag = group(root, 0, -0.06, -0.05); B(parts.mag, 0.035, 0.06, 0.08, M.dark, 0, -0.01, 0);
      // scope
      C(root, 0.024, 0.3, M.dark, 0, 0.085, -0.08, 16); C(root, 0.034, 0.06, M.dark, 0, 0.085, -0.25, 16); C(root, 0.03, 0.05, M.dark, 0, 0.085, 0.09, 16);
      add(root, new THREE.CircleGeometry(0.028, 16), M.glass, 0, 0.085, -0.281, 0, Math.PI, 0);
      B(root, 0.02, 0.03, 0.02, M.dark, 0, 0.05, -0.15); B(root, 0.02, 0.03, 0.02, M.dark, 0, 0.05, 0.0);
      parts.bolt = group(root, 0.03, 0.02, 0.06); B(parts.bolt, 0.06, 0.012, 0.012, M.steel, 0.03, 0, 0); add(parts.bolt, new THREE.SphereGeometry(0.014, 8, 8), M.metal, 0.065, 0, 0);
      muzzleZ = -1.02; muzzleY = 0.015; sightY = 0.085; leftHand.set(0, -0.04, -0.4); scope = true;
      break;
    }
    case 'semi': {
      B(root, 0.065, 0.09, 0.44, M.body, 0, 0, -0.06); B(root, 0.06, 0.07, 0.26, M.dark, 0, 0.0, -0.4);
      C(root, 0.014, 0.32, M.metal, 0, 0.015, -0.66); C(root, 0.022, 0.07, M.dark, 0, 0.015, -0.84);
      B(root, 0.05, 0.08, 0.28, M.dark, 0, -0.02, 0.28); B(root, 0.055, 0.11, 0.04, M.dark, 0, -0.03, 0.42);
      B(root, 0.035, 0.1, 0.045, M.dark, 0, -0.09, 0.06, 0.3);
      parts.mag = group(root, 0, -0.07, -0.1); B(parts.mag, 0.035, 0.1, 0.07, M.dark, 0, -0.03, 0);
      C(root, 0.026, 0.28, M.dark, 0, 0.095, -0.1, 16); C(root, 0.034, 0.05, M.accent, 0, 0.095, -0.26, 16);
      add(root, new THREE.CircleGeometry(0.03, 16), M.glass, 0, 0.095, -0.286, 0, Math.PI, 0);
      B(root, 0.02, 0.04, 0.02, M.dark, 0, 0.06, -0.18); B(root, 0.02, 0.04, 0.02, M.dark, 0, 0.06, 0.0);
      parts.bolt = group(root, 0.036, 0.02, -0.04); B(parts.bolt, 0.008, 0.02, 0.05, M.steel, 0, 0, 0);
      muzzleZ = -0.88; muzzleY = 0.015; sightY = 0.095; leftHand.set(0, -0.04, -0.38); scope = true;
      break;
    }
    case 'pistol': {
      parts.slide = group(root, 0, 0.03, -0.06); B(parts.slide, 0.032, 0.035, 0.19, M.body, 0, 0, 0); B(parts.slide, 0.006, 0.012, 0.006, M.accent, 0, 0.022, -0.085); B(parts.slide, 0.016, 0.01, 0.006, M.accent, 0, 0.022, 0.085);
      B(root, 0.03, 0.03, 0.17, M.dark, 0, 0.0, -0.05); B(root, 0.032, 0.11, 0.045, M.dark, 0, -0.06, 0.03, 0.22);
      parts.mag = group(root, 0, -0.06, 0.03); B(parts.mag, 0.026, 0.08, 0.036, M.metal, 0, -0.04, 0.0, 0.22);
      muzzleZ = -0.16; muzzleY = 0.03; sightY = 0.055; leftHand.set(-0.02, -0.07, 0.03);
      break;
    }
    case 'deagle': {
      parts.slide = group(root, 0, 0.035, -0.08); B(parts.slide, 0.04, 0.045, 0.25, M.body, 0, 0, 0); B(parts.slide, 0.008, 0.015, 0.008, M.accent, 0, 0.03, -0.115); B(parts.slide, 0.02, 0.012, 0.008, M.accent, 0, 0.03, 0.115);
      for (let i = 0; i < 4; i++) B(parts.slide, 0.042, 0.03, 0.006, M.dark, 0, 0, 0.06 + i * 0.012);
      B(root, 0.036, 0.035, 0.22, M.dark, 0, 0.0, -0.07); B(root, 0.036, 0.12, 0.05, M.dark, 0, -0.065, 0.03, 0.22);
      parts.mag = group(root, 0, -0.065, 0.03); B(parts.mag, 0.03, 0.08, 0.04, M.metal, 0, -0.04, 0.0, 0.22);
      muzzleZ = -0.22; muzzleY = 0.035; sightY = 0.07; leftHand.set(-0.02, -0.075, 0.03);
      break;
    }
    default: B(root, 0.06, 0.08, 0.5, M.body, 0, 0, -0.2);
  }
  if (!scanned && DETAIL[def.model]) addFirearmDetail(root, M, DETAIL[def.model], muzzleZ, muzzleY, add);
  if (!parts.mag) parts.mag = group(root, 0, -0.08, -0.1);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, muzzleY, muzzleZ); root.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(0.04, 0.03, -0.04); root.add(eject);

  let arms = null;
  if (withArms) {
    const fab = makeSurface('camo', 0x4a4f45, { size: 256, cols: [0x3b4036, 0x5a5a48, 0x2f342b, 0x4d5446] }, 0.95);
    fab.map.repeat.set(2, 3); fab.normalMap?.repeat.set(2, 3);
    const sleeve = new THREE.MeshStandardMaterial({ map: fab.map, normalMap: fab.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.97, color: new THREE.Color(armColor).lerp(new THREE.Color(0xffffff), 0.6) });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0x2a2c27, roughness: 0.9, normalMap: fab.normalMap });
    const glove = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.62, normalMap: fab.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) });
    const knuckle = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.45, metalness: 0.05 });
    const pistol = def.cls === 'Pistol';
    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);
    // tapered forearm along +z (wrist at z=0), cuffs and a rolled jacket sleeve
    const forearm = (p, x, y, z, rx, ry) => {
      const g = group(p, x, y, z); g.rotation.set(rx, ry, 0);
      const pts = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(0.034 + 0.022 * Math.sin(t * Math.PI * 0.55) + 0.004 * Math.sin(t * 19), t * 0.42)); }
      const lathe = new THREE.LatheGeometry(pts, 18); lathe.rotateX(Math.PI / 2);
      add(g, lathe, sleeve, 0, 0, 0.02).scale.set(1.08, 0.92, 1);
      const cuff = new THREE.TorusGeometry(0.037, 0.009, 8, 20);
      add(g, cuff, cuffMat, 0, 0, 0.03).scale.set(1.08, 0.92, 1);
      add(g, new THREE.TorusGeometry(0.056, 0.014, 8, 20), sleeve, 0, 0, 0.27).scale.set(1.08, 0.92, 1);
      add(g, new THREE.CylinderGeometry(0.031, 0.034, 0.05, 14).rotateX(Math.PI / 2), glove, 0, 0, 0.0);
      return g;
    };
    // gloved hand closing around a vertical grip (axis y), palm on +x*side, fingers wrapping the front
    const gripHand = (p, side) => {
      const h = group(p, 0, 0, 0);
      add(h, cap(0.03, 0.04), glove, 0.024 * side, -0.005, 0.012).scale.set(0.62, 1, 1.05);
      for (let i = 0; i < 4; i++) {
        const y = 0.018 - i * 0.019, r = 0.021 - i * 0.0015;
        const arc = new THREE.TorusGeometry(r, 0.0085, 6, 12, Math.PI * 1.15); arc.rotateX(Math.PI / 2);
        const f = add(h, arc, glove, 0.004 * side, y, -0.002);
        f.rotation.y = side > 0 ? Math.PI * 0.4 : Math.PI * 0.45 + Math.PI;
        add(h, new THREE.SphereGeometry(0.0095, 8, 6), knuckle, 0.012 * side, y + 0.004, -0.022).scale.set(1, 0.8, 0.9);
      }
      const th = add(h, cap(0.0095, 0.035), glove, -0.012 * side, 0.03, -0.005); th.rotation.set(Math.PI / 2 - 0.3, 0, 0.6 * side);
      return h;
    };
    // support hand under a horizontal handguard (axis z): fingers wrap up the far side, thumb along the near side
    const guardHand = (p) => {
      const h = group(p, 0, 0, 0);
      { const pm = add(h, cap(0.03, 0.045), glove, -0.006, -0.03, 0.0, Math.PI / 2, 0, 0); pm.scale.set(1.05, 0.6, 1); }
      for (let i = 0; i < 4; i++) {
        const z = -0.03 + i * 0.019;
        const arc = new THREE.TorusGeometry(0.03, 0.0085, 6, 12, Math.PI * 0.95);
        const f = add(h, arc, glove, 0, -0.004, z); f.rotation.z = -Math.PI * 0.35;
        add(h, new THREE.SphereGeometry(0.0095, 8, 6), knuckle, 0.029, -0.012, z);
      }
      const th = add(h, cap(0.0095, 0.04), glove, -0.03, 0.0, -0.01); th.rotation.set(Math.PI / 2, 0.15, 0);
      return h;
    };
    // right arm: hand on grip, forearm going back/right/down
    const right = group(root, 0, -0.07, pistol ? 0.04 : 0.07);
    gripHand(right, 1);
    forearm(right, 0.012, -0.03, 0.04, 0.25, 0.35);
    const left = group(root, leftHand.x, leftHand.y, leftHand.z);
    if (pistol) {
      // support hand cups the shooting hand
      const h = gripHand(left, -1); h.position.set(-0.03, -0.012, -0.01); h.rotation.y = -0.25;
      forearm(left, -0.06, -0.05, 0.02, 0.2, -0.6);
    } else {
      guardHand(left);
      forearm(left, -0.03, -0.045, 0.04, 0.25, -0.55);
    }
    arms = { right, left, leftRest: left.position.clone() };
    // left hand rides on the pump for shotguns
    if (parts.pump) { root.remove(left); parts.pump.add(left); left.position.set(0, -0.02, 0); arms.leftRest.set(0, -0.02, 0); arms.onPump = true; }
  }
  root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const pistolGrip = def.cls === 'Pistol';
  const grips = { r: new THREE.Vector3(0, -0.07, pistolGrip ? 0.04 : 0.06), l: leftHand.clone() };
  return { root, muzzle, eject, parts, sightY, sightZ, arms, scope, def, mats: M, grips };
}

// ---------------------------------------------------------------- Characters

const charMatCache = new Map();
function charMats(teamColor) {
  if (charMatCache.has(teamColor)) return charMatCache.get(teamColor);
  const tc = new THREE.Color(teamColor);
  const fabric = makeSurface('camo', 0x4a4f45, { size: 256, cols: [0x3b4036, 0x5a5a48, 0x2f342b, 0x4d5446] }, 0.95);
  const vestTex = makeSurface('noise', 0x3a3d36, { amount: 0.12 }, 0.85);
  const m = {
    suit: new THREE.MeshStandardMaterial({ map: fabric.map, normalMap: fabric.normalMap, roughnessMap: fabric.roughnessMap, roughness: 1, color: 0xffffff }),
    vest: new THREE.MeshStandardMaterial({ map: vestTex.map, normalMap: vestTex.normalMap, roughness: 0.9, color: 0xd8d8d0 }),
    team: new THREE.MeshStandardMaterial({ color: tc.clone().multiplyScalar(0.85), roughness: 0.6, metalness: 0.05 }),
    teamBright: new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.4, emissive: teamColor, emissiveIntensity: 0.35 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc99572, roughness: 0.62 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.7 }),
    helmet: new THREE.MeshStandardMaterial({ color: tc.clone().lerp(new THREE.Color(0x3c4136), 0.55), roughness: 0.75, metalness: 0.05 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.08, metalness: 0.6, emissive: teamColor, emissiveIntensity: 0.25 }),
    boots: new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.85 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x23252a, roughness: 0.8 }),
  };
  charMatCache.set(teamColor, m);
  return m;
}

const rbCache = new Map();
function rbox(w, h, d, r = 0.02) {
  const k = `${w}|${h}|${d}|${r}`;
  if (!rbCache.has(k)) rbCache.set(k, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999));
  return rbCache.get(k);
}
const capCache = new Map();
function capsule(r, len) {
  const k = `${r}|${len}`;
  if (!capCache.has(k)) capCache.set(k, new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10));
  return capCache.get(k);
}
const sphCache = new Map();
function sphere(r, part = 1) {
  const k = `${r}|${part}`;
  if (!sphCache.has(k)) sphCache.set(k, new THREE.SphereGeometry(r, 16, 12, 0, Math.PI * 2, 0, Math.PI * part));
  return sphCache.get(k);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _yAxis = new THREE.Vector3(0, 1, 0);
const _t = new THREE.Vector3(), _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3(), _s3 = new THREE.Vector3(), _s4 = new THREE.Vector3();
const _s5 = new THREE.Vector3(), _s6 = new THREE.Vector3(), _s7 = new THREE.Vector3(), _s8 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();

// ------------------------------------------------------------------ soldier looks
// One scanned soldier, many outfits: the uniform texture is recoloured into different camouflage schemes
// (cloth keeps its shading and wear, straps and leather stay dark), and each soldier gets his own gear,
// visor tint and build. Team colour stays readable through armbands and a helmet marker.
export const OUTFITS = {
  // allies: cool, bright colours (blue, turquoise, white) - never the greens and browns of the maps
  A: [
    { name: 'Kobalt', base: [0.16, 0.32, 0.74], camo: [[0.1, 0.2, 0.52], [0.32, 0.5, 0.88], [0.06, 0.1, 0.26]], src: 'a' },
    { name: 'Arktis', base: [0.8, 0.84, 0.9], camo: [[0.52, 0.64, 0.82], [0.94, 0.95, 0.97], [0.28, 0.36, 0.5]], src: 'a' },
    { name: 'Türkis', base: [0.08, 0.52, 0.58], camo: [[0.05, 0.36, 0.4], [0.32, 0.72, 0.74], [0.04, 0.16, 0.2]], src: 'a' },
    { name: 'Marine', base: [0.12, 0.18, 0.46], camo: [[0.08, 0.12, 0.32], [0.3, 0.4, 0.72]], src: 'a' },
    { name: 'Himmel', base: [0.4, 0.6, 0.9], camo: [[0.24, 0.42, 0.74], [0.66, 0.8, 0.96], [0.14, 0.22, 0.4]], src: 'a' },
  ],
  // enemies: warm signal colours (red, orange, yellow, black-red) so they pop against walls, sand and grass
  B: [
    { name: 'Rot', base: [0.74, 0.12, 0.09], camo: [[0.5, 0.07, 0.05], [0.9, 0.3, 0.2], [0.22, 0.04, 0.03]], src: 'b' },
    { name: 'Orange', base: [0.9, 0.42, 0.07], camo: [[0.68, 0.27, 0.04], [0.98, 0.6, 0.2], [0.32, 0.12, 0.03]], src: 'b' },
    { name: 'Schwarz-Rot', base: [0.13, 0.12, 0.12], camo: [[0.7, 0.1, 0.07], [0.26, 0.24, 0.24]], src: 'b' },
    { name: 'Signalgelb', base: [0.9, 0.74, 0.1], camo: [[0.7, 0.52, 0.06], [0.3, 0.24, 0.05]], src: 'b' },
    { name: 'Weinrot', base: [0.48, 0.07, 0.15], camo: [[0.32, 0.04, 0.09], [0.66, 0.18, 0.26], [0.15, 0.03, 0.05]], src: 'b' },
  ],
};
const outfitTex = new Map();
function valueNoise(size, cells, seed) {
  let s = seed >>> 0 || 1; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g = new Float32Array((cells + 1) * (cells + 1)); for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(size * size), k = cells / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x * k, fy = y * k, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), w = cells + 1;
    const a = g[iy * w + ix], b = g[iy * w + ix + 1], c = g[(iy + 1) * w + ix], d = g[(iy + 1) * w + ix + 1];
    out[y * size + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  return out;
}
function outfitTexture(outfit) {
  const S = Assets.soldier;
  const src = S && S.maps[outfit.src];
  if (!outfit.base || !src || !src.image) return src || null;
  if (outfitTex.has(outfit.name)) return outfitTex.get(outfit.name);
  const N = MOBILE ? 512 : 1024;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src.image, 0, 0, N, N);
  const img = g.getImageData(0, 0, N, N), d = img.data;
  // two octaves of blotchy noise -> camo pattern (in texture space; each UV island gets its own blotches)
  const n1 = valueNoise(N, 10, outfit.name.length * 97 + 7), n2 = valueNoise(N, 26, outfit.name.length * 31 + 3);
  const [br, bg, bb] = outfit.base, camo = outfit.camo || [];
  // the source cloth's own hue (green for 'a', coyote for 'b'): leather is what is clearly redder than that
  let sr = 0, sg = 0, sl = 0, sn = 0;
  for (let i = 0; i < d.length; i += 64) { const L = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255; if (L > 0.25) { sr += d[i]; sg += d[i + 1] + 1; sl += L; sn++; } }
  const rg0 = sn ? sr / sg : 1, L0 = sn ? sl / sn : 0.4;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const L = 0.3 * r + 0.59 * gg + 0.11 * b;
    const leather = r / (gg + 0.004) > rg0 * 1.22 && L < L0 * 0.9; // brown straps/holsters keep their colour
    if (L < 0.16 || leather) { // webbing, pouches, rubber: only nudge toward the scheme
      d[i] = (r * 0.8 + br * L * 0.5) * 255; d[i + 1] = (gg * 0.8 + bg * L * 0.5) * 255; d[i + 2] = (b * 0.8 + bb * L * 0.5) * 255;
      continue;
    }
    let cr = br, cg = bg, cb = bb;
    const v = n1[p] * 0.7 + n2[p] * 0.3;
    if (camo[0] && v < 0.36) [cr, cg, cb] = camo[0];
    else if (camo[1] && v > 0.66) [cr, cg, cb] = camo[1];
    if (camo[2] && n2[p] > 0.8) [cr, cg, cb] = camo[2];
    const shade = Math.min(1.6, L / (L0 * 1.15)); // keep folds, seams and dirt from the scan
    d[i] = Math.min(255, cr * shade * 255); d[i + 1] = Math.min(255, cg * shade * 255); d[i + 2] = Math.min(255, cb * shade * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = src.flipY; t.anisotropy = 4;
  t.wrapS = src.wrapS; t.wrapT = src.wrapT;
  outfitTex.set(outfit.name, t);
  return t;
}

// Team-coloured rim light: the silhouette edge glows faintly in the team colour (stronger for the red side),
// so soldiers stand out from walls, shadow and foliage without looking like flat neon.
function addRim(m, color, strength) {
  m.userData.rim = { value: new THREE.Color(color) };
  m.userData.rimK = { value: strength };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rimColor = m.userData.rim; sh.uniforms.rimK = m.userData.rimK;
    sh.fragmentShader = 'uniform vec3 rimColor;\nuniform float rimK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance += rimColor * (pow(rimF, 2.6) * rimK);`);
  };
  m.customProgramCacheKey = () => 'soldier-rim';
}

// deterministic look per soldier: outfit, gear, visor, build
export function soldierLook(team, seed) {
  let s = (seed * 2654435761 + 12345) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const list = OUTFITS[team === 'A' ? 'A' : 'B'];
  return {
    outfit: list[(seed + (team === 'A' ? 0 : 1)) % list.length],
    pack: ['none', 'pack', 'radio', 'pack'][(rnd() * 4) | 0],
    nvg: rnd() < 0.4, headset: rnd() < 0.7, pouches: rnd() < 0.6, holster: rnd() < 0.5,
    visor: [0x0c0d10, 0x3a2a08, 0x1a2a20, 0x101828][(rnd() * 4) | 0],
    build: 0.94 + rnd() * 0.1, width: 0.95 + rnd() * 0.1,
  };
}

// Gait curves over one stride (u = 0: this leg's heel strike), in degrees, from walking/running biomechanics:
// hip flexion (+ = thigh forward), knee flexion, foot pitch (+ = toes up). Stance leg stays nearly straight,
// the swing leg folds; running has a flight phase, deeper knee bend and a longer back-swing.
const GAIT = {
  walk: {
    hip: [[0, 25], [0.1, 22], [0.3, 8], [0.5, -10], [0.6, -5], [0.75, 15], [0.87, 27], [1, 25]],
    knee: [[0, 4], [0.12, 17], [0.3, 7], [0.45, 5], [0.6, 38], [0.72, 60], [0.85, 28], [0.95, 4], [1, 4]],
    foot: [[0, 14], [0.1, 0], [0.4, -3], [0.55, -24], [0.62, -28], [0.72, 6], [0.9, 10], [1, 14]],
  },
  // tactical jog with a rifle: shorter stride, feet stay low, knees soft (no sprinter's high knees / heel kick)
  run: {
    hip: [[0, 24], [0.15, 12], [0.35, -10], [0.45, -9], [0.6, 8], [0.8, 28], [0.92, 27], [1, 24]],
    knee: [[0, 16], [0.14, 30], [0.32, 16], [0.44, 24], [0.58, 62], [0.72, 74], [0.86, 36], [0.95, 16], [1, 16]],
    foot: [[0, 6], [0.15, 0], [0.32, -6], [0.44, -20], [0.56, -10], [0.75, 6], [1, 6]],
  },
};
function curve(c, u) {
  u -= Math.floor(u);
  for (let i = 1; i < c.length; i++) {
    if (u <= c[i][0]) {
      const [u0, v0] = c[i - 1], [u1, v1] = c[i], t = (u - u0) / (u1 - u0 || 1);
      return v0 + (v1 - v0) * (0.5 - 0.5 * Math.cos(t * Math.PI));
    }
  }
  return c[c.length - 1][1];
}
const D2R = Math.PI / 180;
const _footQ = new THREE.Quaternion(), _footE = new THREE.Euler();

const WOUND_RC = new THREE.Raycaster();
const WOUND_MAT = {};
const WOUND_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];
const _wa = new THREE.Vector3(), _wb = new THREE.Vector3(), _wc = new THREE.Vector3();

export class CharacterModel {
  constructor(teamColor, weaponId, skin = 'default', look = null) {
    this.look = look;
    const base = charMats(teamColor);
    const M = { ...base, suit: base.suit.clone() };
    this.mats = M;
    this.root = new THREE.Group();
    const mesh = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
    const add = (p, w, h, d, mat, x, y, z, r = 0.025) => mesh(p, rbox(w, h, d, r), mat, x, y, z);
    // capsule limb between two points (in parent space)
    const limb = (p, from, to, r, mat) => {
      _a.set(...from); _b.set(...to);
      const len = _a.distanceTo(_b);
      const m = mesh(p, capsule(r, Math.max(0.01, len - r * 0.6)), mat, (_a.x + _b.x) / 2, (_a.y + _b.y) / 2, (_a.z + _b.z) / 2);
      m.quaternion.setFromUnitVectors(_yAxis, _b.sub(_a).normalize());
      return m;
    };
    // legs (pivot at hip) – thigh, knee pad, shin, boot
    this.hips = new THREE.Group(); this.hips.position.y = 0.88; this.root.add(this.hips);
    this.legL = new THREE.Group(); this.legL.position.set(-0.11, 0, 0); this.hips.add(this.legL);
    this.legR = new THREE.Group(); this.legR.position.set(0.11, 0, 0); this.hips.add(this.legR);
    for (const leg of [this.legL, this.legR]) {
      limb(leg, [0, -0.02, 0], [0, -0.44, 0.01], 0.09, M.suit);
      mesh(leg, capsule(0.045, 0.1), M.dark, (leg === this.legL ? -1 : 1) * 0.085, -0.2, 0.0); // thigh pocket
      leg.knee = new THREE.Group(); leg.knee.position.y = -0.46; leg.add(leg.knee);
      limb(leg.knee, [0, 0, 0], [0, -0.36, 0], 0.075, M.suit);
      add(leg.knee, 0.13, 0.12, 0.06, M.dark, 0, -0.02, -0.07, 0.03); // knee pad
      add(leg.knee, 0.13, 0.12, 0.27, M.boots, 0, -0.4, -0.045, 0.04); // boot
      add(leg.knee, 0.135, 0.035, 0.28, M.dark, 0, -0.455, -0.045, 0.012); // sole
    }
    // upper body (pivot at hip for crouch/slide lean)
    this.upper = new THREE.Group(); this.hips.add(this.upper);
    add(this.upper, 0.36, 0.2, 0.22, M.suit, 0, 0.02, 0, 0.07); // pelvis
    add(this.upper, 0.38, 0.05, 0.24, M.dark, 0, 0.1, 0, 0.02); // belt
    this.torso = add(this.upper, 0.42, 0.46, 0.25, M.suit, 0, 0.36, 0, 0.09);
    add(this.upper, 0.44, 0.34, 0.3, M.vest, 0, 0.39, 0, 0.05); // plate carrier
    for (const x of [-0.12, 0, 0.12]) add(this.upper, 0.1, 0.13, 0.06, M.vest, x, 0.31, -0.17, 0.02); // mag pouches
    add(this.upper, 0.16, 0.06, 0.02, M.teamBright, 0, 0.5, -0.155, 0.01); // team patch
    add(this.upper, 0.3, 0.3, 0.13, M.dark, 0, 0.4, 0.2, 0.05); // backpack
    add(this.upper, 0.28, 0.08, 0.12, M.vest, 0, 0.58, 0.2, 0.03);
    // head: neck, head, helmet shell, visor/goggles, headset
    this.neck = new THREE.Group(); this.neck.position.y = 0.62; this.upper.add(this.neck);
    mesh(this.neck, capsule(0.06, 0.06), M.skin, 0, 0.02, 0);
    this.head = mesh(this.neck, sphere(0.115), M.skin, 0, 0.15, -0.005);
    this.head.scale.set(0.95, 1.08, 1.02);
    const helm = mesh(this.neck, sphere(0.14, 0.52), M.helmet, 0, 0.18, 0.005);
    helm.scale.set(1, 0.95, 1.08);
    add(this.neck, 0.27, 0.03, 0.3, M.helmet, 0, 0.18, 0.01, 0.012); // rim
    add(this.neck, 0.2, 0.06, 0.05, M.visor, 0, 0.16, -0.115, 0.02); // goggles
    add(this.neck, 0.06, 0.03, 0.03, M.teamBright, 0, 0.3, 0.02, 0.01); // helmet strobe
    for (const x of [-0.13, 0.13]) add(this.neck, 0.04, 0.09, 0.08, M.dark, x, 0.13, 0.01, 0.018); // headset cups
    // arms holding the weapon (aim pivot at shoulders)
    this.aim = new THREE.Group(); this.aim.position.set(0, 0.52, 0); this.upper.add(this.aim);
    const gm = [0.12, -0.18, -0.34];
    const rHand = [gm[0], gm[1] - 0.07, gm[2] + 0.12], lHand = [gm[0] - 0.02, gm[1] - 0.02, gm[2] - 0.3];
    const rElbow = [0.27, -0.27, -0.02], lElbow = [-0.16, -0.26, -0.24];
    for (const [sh, el, hd] of [[[0.21, 0, 0], rElbow, rHand], [[-0.21, 0, 0], lElbow, lHand]]) {
      mesh(this.aim, sphere(0.085), M.suit, ...sh); // shoulder
      limb(this.aim, sh, el, 0.065, M.suit);
      limb(this.aim, el, hd, 0.055, M.suit);
      mesh(this.aim, sphere(0.05), M.glove, ...hd);
    }
    add(this.aim, 0.1, 0.05, 0.1, M.teamBright, 0.23, -0.07, 0.0, 0.02); // armband
    add(this.aim, 0.1, 0.05, 0.1, M.teamBright, -0.23, -0.07, 0.0, 0.02);
    this.gunMount = new THREE.Group(); this.gunMount.position.set(...gm); this.aim.add(this.gunMount);
    this.setWeapon(weaponId, skin);
    this.attachSoldier(teamColor);
    this.phase = 0;
    this.deathT = -1;
    this.flashT = 0;
  }

  setWeapon(id, skin = 'default') {
    if (this.gun) this.gunMount.remove(this.gun.root);
    this.gun = buildWeapon(id, skin, false);
    this.gun.root.scale.setScalar(this.skinRig ? 1.0 : 1.15);
    this.gunMount.add(this.gun.root);
    this.gun.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }

  muzzleWorld(out) { return this.gun.muzzle.getWorldPosition(out); }

  // state: {speed, vx, vz, crouch(0..1), slide(bool), air(bool), pitch, yaw, reloading}
  update(dt, st) {
    if (this.ragdoll) return; // physics drives the body (and calls retarget)
    this.root.position.set(st.x, st.y, st.z);
    this.root.rotation.y = st.yaw;
    if (this.deathT >= 0) {
      this.deathT += dt;
      const t = Math.min(1, this.deathT / 0.45);
      this.root.rotation.x = -t * t * 1.45;
      this.root.position.y = st.y - Math.max(0, this.deathT - 1.4) * 0.8;
      this.retarget();
      return;
    }
    this.root.rotation.x = 0;
    this.t = (this.t || 0) + dt;
    const k = 1 - Math.exp(-dt * 12); // smoothing
    const sp = Math.min(st.speed, 12);
    // local velocity: forward / strafe
    const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw), rx = Math.cos(st.yaw), rz = -Math.sin(st.yaw);
    const vx = st.vx ?? 0, vz = st.vz ?? 0;
    const vf = vx * fx + vz * fz, vs = vx * rx + vz * rz;
    // landing: compress legs briefly
    if (this.wasAir && !st.air) this.landT = Math.min(0.35, 0.12 + (this.airTime || 0) * 0.3);
    this.airTime = st.air ? (this.airTime || 0) + dt : 0;
    this.wasAir = st.air;
    this.landT = Math.max(0, (this.landT || 0) - dt);
    const land = Math.sin(Math.min(1, this.landT / 0.35) * Math.PI) * 0.35;
    // turning on the spot makes the feet step too
    const dyaw = Math.atan2(Math.sin(st.yaw - (this.prevYaw ?? st.yaw)), Math.cos(st.yaw - (this.prevYaw ?? st.yaw)));
    this.prevYaw = st.yaw;
    const turn = Math.min(1, Math.abs(dyaw) / Math.max(dt, 1e-3) / 2.5);
    const gaitSp = Math.max(sp, sp < 0.8 ? turn * 1.3 : 0);
    // stride cycles per second: walk ~0.9 (1.8 steps/s) -> sprint ~1.7; backpedalling runs the cycle backwards
    const back = vf < -0.3 && -vf > Math.abs(vs) * 0.7 ? -1 : 1;
    if (!st.air && gaitSp > 0.3) this.u = (this.u || 0) + dt * Math.min(1.75, 0.72 + gaitSp * 0.13) * back;
    const ampT = st.air || st.slide ? 0 : Math.min(1, gaitSp / 1.6);
    this.amp = (this.amp || 0) + (ampT - (this.amp || 0)) * (1 - Math.exp(-dt * 8));
    const amp = this.amp, run = Math.min(1, Math.max(0, (sp - 2.6) / 3));
    const swing = amp; // used by gun/aim bob below
    const crouch = Math.min(1, st.crouch + land);
    const u = this.u || 0;
    const G = (leg, ch) => (curve(GAIT.walk[ch], leg) * (1 - run) + curve(GAIT.run[ch], leg) * run);
    const neutral = { hip: 4, knee: 6, foot: 0 };
    const pose = (leg, ch) => (neutral[ch] + (G(leg, ch) - neutral[ch]) * amp) * D2R;
    // legs face the movement direction (strafing / backpedalling), upper body keeps aiming forward
    let legYaw = 0;
    if (sp > 0.8 && !st.slide) { legYaw = Math.atan2(-vs, Math.abs(vf) + 0.001) * (vf < -0.3 ? -1 : 1); legYaw = Math.max(-1.1, Math.min(1.1, legYaw)); }
    this.legYaw = (this.legYaw || 0) + (legYaw - (this.legYaw || 0)) * k;
    // springy hit reaction
    const R = this.react || (this.react = { x: 0, z: 0, vx: 0, vz: 0, h: 0, hv: 0 });
    R.k = R.k || 0; R.kv = R.kv || 0;
    for (const [p, v, stiff] of [['x', 'vx', 160], ['z', 'vz', 160], ['h', 'hv', 220], ['k', 'kv', 60]]) {
      R[v] += (-R[p] * stiff - R[v] * 14) * dt; R[p] += R[v] * dt;
    }
    const buckle = Math.max(0, R.k);
    // badly wounded: favour one leg (shorter, quicker step and a dip of the hips), hunch a little
    const limp = Math.max(0, Math.min(1, ((st.hurt || 0) - 0.45) / 0.4));
    this.kick = Math.max(0, (this.kick || 0) - dt * 9);
    // pelvis: highest at mid-stance when walking, lowest at mid-stance when running (the leg compresses);
    // weight shifts over the stance leg, the pelvis turns with the swinging leg and drops on the free side
    const W = 2 * Math.PI * u;
    const bob = (-Math.cos(2 * W) * 0.022 * (1 - run) - Math.cos(2 * (W - 0.94)) * 0.04 * run) * amp;
    const idle = 1 - amp;
    this.hips.position.y = 0.88 - crouch * 0.38 - (st.slide ? 0.12 : 0) + bob + (st.air ? 0.03 : 0) - idle * 0.01
      - buckle * 0.1 - limp * Math.max(0, Math.sin(W)) * 0.06 * amp;
    this.plantHips = !st.air && !st.slide;
    this.hips.position.x = -Math.sin(W) * (0.024 - run * 0.012) * amp + Math.sin(this.t * 0.45) * 0.014 * idle;
    this.hips.rotation.y = this.legYaw + Math.cos(W) * (0.1 + run * 0.06) * amp;
    this.hips.rotation.z = -Math.cos(W) * (0.045 + limp * 0.08) * amp + Math.sin(this.t * 0.45) * 0.02 * idle;
    // legs (right leg half a stride later)
    const airTuck = st.air ? Math.min(1, this.airTime * 3) : 0;
    const uL = u, uR = u + 0.5;
    const hipL = pose(uL, 'hip'), hipR = pose(uR, 'hip') * (1 - limp * 0.45);
    const kneeL = pose(uL, 'knee'), kneeR = pose(uR, 'knee') * (1 - limp * 0.5);
    this.legL.rotation.x = st.slide ? -1.25 : -hipL - crouch * 1.0 - airTuck * 0.5;
    this.legR.rotation.x = st.slide ? -1.4 : -hipR - crouch * 1.0 - airTuck * 0.2 - buckle * 0.5;
    this.legL.knee.rotation.x = st.slide ? 0.2 : kneeL + crouch * 1.9 + airTuck * 0.9 + buckle * 0.5;
    this.legR.knee.rotation.x = st.slide ? 0.1 : kneeR + crouch * 1.9 + airTuck * 0.5 + buckle * 1.1;
    this.legL.rotation.z = -0.03 - idle * 0.02; this.legR.rotation.z = 0.03 + idle * 0.02;
    // plant the feet: the pelvis sits exactly as high as the more extended (stance) leg reaches, so the
    // stance foot touches the ground and the body dips as that knee gives (thigh 0.46 m, shin+boot 0.47 m)
    if (this.plantHips) {
      const reach = (h, kn) => 0.46 * Math.cos(h) + 0.47 * Math.cos(h - kn);
      const hl = -this.legL.rotation.x, hr = -this.legR.rotation.x;
      const drop = Math.max(reach(hl, this.legL.knee.rotation.x), reach(hr, this.legR.knee.rotation.x));
      const target = drop - 0.035 + (run * amp) * 0.015 * Math.max(0, Math.sin(2 * W)); // tiny flight phase when jogging
      this.hipsY = this.hipsY === undefined ? target : this.hipsY + (target - this.hipsY) * (1 - Math.exp(-dt * 25));
      this.hips.position.y = this.hipsY;
    } else this.hipsY = this.hips.position.y;
    // feet: heel strike, flat stance, toe-off; flat on the ground when crouching, pointed a little in the air
    // (on this rig a positive x rotation points the toes down, so the curve's "toes up" is negated)
    const fp = (leg) => -(st.slide ? 0.25 : st.air ? -0.35 * airTuck : pose(leg, 'foot'));
    this.footPitchL = fp(uL); this.footPitchR = fp(uR);
    this.footYaw = st.yaw + this.hips.rotation.y;
    // sprinting: weapon comes down across the chest; snaps back up as soon as he shoots
    const sprintT = sp > 6.4 && !st.slide && !st.air && !st.reloading && this.kick <= 0.01 ? 1 : 0;
    this.sprintK = (this.sprintK || 0) + (sprintT - (this.sprintK || 0)) * (1 - Math.exp(-dt * (sprintT ? 5 : 14)));
    // upper body: counter-rotate so the torso faces the aim, lean into acceleration, breathe
    const breathe = Math.sin(this.t * 1.7) * 0.018;
    // + rotation.x tilts this rig backwards: sliding leans back, everything else (moving, crouching, hurt) leans forward
    const lean = st.slide ? 0.45 : -(crouch * 0.22 + Math.max(-0.08, Math.min(0.2, vf * 0.03)) + limp * 0.12 + buckle * 0.25 + this.sprintK * 0.1) + breathe;
    // the chest counter-rotates against the pelvis with each stride and rolls over the stance leg; a little
    // forward/back nod as each foot lands
    const twist = Math.cos(W) * (0.1 + run * 0.08) * amp;
    const roll = Math.cos(W) * (0.03 + run * 0.025) * amp;
    const nod = Math.cos(2 * W) * (0.012 + run * 0.025) * amp;
    this.upper.rotation.set(lean + nod + R.x + this.kick * 0.04, -this.hips.rotation.y - twist * 1.5, -vs * 0.012 + roll + R.z, 'YXZ');
    this.aim.rotation.x = st.pitch * (1 - this.sprintK) - lean - R.x * 0.5 + this.kick * 0.12 - this.sprintK * 0.55;
    this.aim.rotation.y = this.sprintK * 0.45 + twist * 1.1; // keep the weapon pointing at the target while the chest turns
    this.aim.position.x = Math.sin(W) * (0.012 + run * 0.012) * amp;
    this.aim.position.y = 0.52 - Math.abs(Math.sin(W)) * (0.012 + run * 0.02) * swing - this.kick * 0.01 - this.sprintK * 0.06;
    this.aim.rotation.z = (st.reloading ? 0.5 : 0) + Math.sin(W) * (0.03 + run * 0.03) * amp;
    this.aim.position.z = this.kick * 0.04;
    this.gunMount.rotation.x = st.reloading ? -0.6 + Math.sin(this.t * 7) * 0.08 : 0;
    this.neck.rotation.x = st.pitch * 0.6 - lean * 0.5 - nod * 0.8 + R.h;
    this.neck.rotation.y = Math.sin(this.t * 0.6) * 0.05;
    if (this.flashT > 0) {
      this.flashT -= dt;
      const kf = Math.max(0, this.flashT / 0.12);
      this.mats.suit.emissive?.setRGB(kf * 0.25, kf * 0.03, kf * 0.02);
      if (this.skinRig) for (const m of this.skinRig.mats) m.emissive.setRGB(kf * 0.15, kf * 0.02, kf * 0.01);
    }
    this.retarget();
  }

  // ---------------------------------------------------------------- photo-real soldier skin
  // The rigged soldier mesh follows the procedural joint groups (hips, spine, head, legs) by copying their
  // world rotations onto the matching bones; the arms reach the weapon with two-bone IK. Ragdolls drive the
  // same groups, so the skinned body falls with physics too.
  attachSoldier(teamColor) {
    const S = Assets.soldier;
    if (!S) return;
    const skin = cloneSkinned(S.gltf.scene);
    const tc = new THREE.Color(teamColor);
    const scheme = tc.b > tc.r ? 'a' : 'b'; // blue team: ranger green, red team / FFA: coyote brown
    const L = this.look;
    const uniform = L ? outfitTexture(L.outfit) : S.maps[scheme];
    const mats = [];
    skin.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const m = o.material.clone();
      const visor = /visor/i.test(m.name);
      if (uniform && !visor) m.map = uniform; else if (S.maps[scheme] && !visor) m.map = S.maps[scheme];
      m.color.setRGB(1, 1, 1); m.roughness = visor ? 0.12 : 0.82; m.metalness = visor ? 0.75 : 0.0;
      if (visor && L) { m.map = null; m.color.setHex(L.visor); }
      m.emissive = new THREE.Color(0); m.envMapIntensity = 0.9;
      if (!visor) addRim(m, tc, scheme === 'a' ? 0.45 : 0.65);
      o.material = m; mats.push(m);
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      (this.skinMeshes || (this.skinMeshes = [])).push(o);
    });
    const holder = new THREE.Group();
    holder.scale.setScalar(0.95);
    if (L) holder.scale.set(0.95 * L.width, 0.95 * L.build, 0.95 * L.width);
    holder.add(skin);
    this.root.add(holder);
    const bones = {};
    skin.traverse((o) => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o; });
    this.bones = bones;
    if (!bones.Hips || !bones.LeftArm || !bones.RightArm) { this.root.remove(holder); return; }
    // face -Z like the procedural rig (the scan faces +Z: its left leg sits at +X)
    this.root.updateMatrixWorld(true);
    if (bones.LeftUpLeg.getWorldPosition(_a).x > 0) holder.rotation.y = Math.PI;
    this.root.updateMatrixWorld(true);
    // hide the primitive body; keep the weapon
    this.root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) { let p = o, inGun = false; while (p) { if (p === this.gunMount) { inGun = true; break; } p = p.parent; } if (!inGun) o.visible = false; } });
    const gq = (g) => g.getWorldQuaternion(new THREE.Quaternion());
    const map = { Hips: this.hips, Spine: this.upper, Head: this.neck, LeftUpLeg: this.legL, LeftLeg: this.legL.knee, RightUpLeg: this.legR, RightLeg: this.legR.knee };
    const order = [];
    bones.Hips.traverse((b) => { if (b.isBone) order.push(b); });
    const idx = new Map(order.map((b, i) => [b, i]));
    const info = order.map((b) => {
      const name = b.name.replace(/^mixamorig:?/, '');
      const g = map[name];
      const e = { bone: b, parent: idx.has(b.parent) ? idx.get(b.parent) : -1, rest: b.quaternion.clone(), wq: new THREE.Quaternion() };
      if (g) { e.group = g; e.off = gq(g).invert().multiply(gq(b)); }
      return e;
    });
    // hips: bone position relative to the hips group
    const hipOff = this.hips.worldToLocal(bones.Hips.getWorldPosition(new THREE.Vector3()));
    // relaxed arms (ragdoll / death): hanging down, attached to the upper body
    const hang = (bone, child, side) => {
      const dirNow = child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize();
      const dq = new THREE.Quaternion().setFromUnitVectors(dirNow, new THREE.Vector3(side * 0.15, -1, 0.05).normalize());
      return gq(this.upper).invert().multiply(dq.multiply(gq(bone)));
    };
    const armL = hang(bones.LeftArm, bones.LeftForeArm, -1), armR = hang(bones.RightArm, bones.RightForeArm, 1);
    // feet: their rest orientation in character space, so retarget can keep them level and roll heel-to-toe
    const rootInv = gq(this.root).invert();
    for (const e of info) {
      if (e.bone === bones.LeftFoot) { e.foot = 'L'; e.footRest = rootInv.clone().multiply(gq(e.bone)); }
      if (e.bone === bones.RightFoot) { e.foot = 'R'; e.footRest = rootInv.clone().multiply(gq(e.bone)); }
    }
    this.skinRig = { holder, skin, bones, info, hipOff, mats, armL, armR, parentQ: new THREE.Quaternion() };
    this.addGear(bones, teamColor);
    if (this.gun) this.gun.root.scale.setScalar(1.0);
    // a rifle hold that fits the scanned body's arm length: stock in the shoulder pocket
    this.gunMount.position.set(0.1, -0.03, -0.2);
    this.headOffsetY = 0;
  }

  // gear placed in rest pose (character space: facing -Z, feet at y=0) and then parented to the bones
  addGear(bones, teamColor) {
    const L = this.look;
    this.root.updateMatrixWorld(true);
    const at = (bone) => this.root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    const put = (bone, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat); m.castShadow = true;
      const b = at(bone); m.position.set(b.x + x, b.y + y, b.z + z); m.rotation.set(rx, ry, rz);
      this.root.add(m); m.updateMatrixWorld(true); bone.attach(m);
      return m;
    };
    const fab = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.35, metalness: 0.85 });
    const tint = L ? new THREE.Color(...(L.outfit.base || (L.outfit.src === 'a' ? [0.4, 0.45, 0.33] : [0.55, 0.45, 0.32]))) : new THREE.Color(0x4a4f3a);
    const gearMat = new THREE.MeshStandardMaterial({ color: tint.clone().multiplyScalar(0.5), roughness: 0.95 });
    const team = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.55, emissive: teamColor, emissiveIntensity: 0.18 });
    const head = bones.Head, chest = bones.Spine2 || bones.Spine1 || bones.Spine;
    // team armbands around both upper arms (the readable team cue)
    for (const [arm, fore] of [[bones.LeftArm, bones.LeftForeArm], [bones.RightArm, bones.RightForeArm]]) {
      if (!arm || !fore) continue;
      const a = at(arm), f = at(fore), mid = a.clone().lerp(f, 0.42), dir = f.clone().sub(a).normalize();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.06, 14, 1, true), team);
      m.material.side = THREE.DoubleSide;
      m.position.copy(mid); m.quaternion.setFromUnitVectors(_yAxis, dir);
      this.root.add(m); m.updateMatrixWorld(true); arm.attach(m);
    }
    if (!L || !head || !chest) return;
    // helmet: IR strobe in team colour, optional NVG mount, headset cups
    put(head, new THREE.BoxGeometry(0.035, 0.02, 0.05), team, 0, 0.2, 0.05);
    if (L.nvg) {
      put(head, new THREE.BoxGeometry(0.06, 0.04, 0.03), metal, 0, 0.14, -0.15);
      put(head, new THREE.CylinderGeometry(0.018, 0.02, 0.06, 10), metal, -0.025, 0.1, -0.19, Math.PI / 2);
      put(head, new THREE.CylinderGeometry(0.018, 0.02, 0.06, 10), metal, 0.025, 0.1, -0.19, Math.PI / 2);
    }
    if (L.headset) for (const x of [-0.115, 0.115]) put(head, new THREE.CylinderGeometry(0.045, 0.045, 0.035, 14), fab(0x1d1f22), x, 0.03, 0.0, 0, 0, Math.PI / 2);
    // back: assault pack or radio with whip antenna
    if (L.pack !== 'none') {
      put(chest, new RoundedBoxGeometry(0.3, L.pack === 'radio' ? 0.28 : 0.38, 0.15, 2, 0.04), gearMat, 0, -0.05, 0.2);
      if (L.pack === 'radio') {
        put(chest, new THREE.BoxGeometry(0.12, 0.2, 0.08), fab(0x24261f), 0.08, 0.02, 0.3);
        put(chest, new THREE.CylinderGeometry(0.004, 0.006, 0.7, 6), metal, 0.11, 0.42, 0.3, 0, 0, -0.15);
      } else put(chest, new RoundedBoxGeometry(0.22, 0.12, 0.08, 2, 0.03), gearMat, 0, -0.12, 0.3);
    }
    // front: extra mag pouches; hip: holster
    if (L.pouches) for (const x of [-0.09, 0, 0.09]) put(chest, new RoundedBoxGeometry(0.075, 0.11, 0.05, 2, 0.015), gearMat, x, -0.17, -0.17);
    if (L.holster && bones.RightUpLeg) put(bones.RightUpLeg, new RoundedBoxGeometry(0.06, 0.16, 0.1, 2, 0.02), fab(0x1b1c1e), 0.11, -0.1, 0);
  }

  retarget() {
    const K = this.skinRig;
    if (!K) return;
    this.root.updateMatrixWorld(true);
    const holderNode = K.bones.Hips.parent;
    holderNode.getWorldQuaternion(K.parentQ);
    const relaxed = !!this.ragdoll || this.deathT >= 0;
    for (const e of K.info) {
      const pq = e.parent >= 0 ? K.info[e.parent].wq : K.parentQ;
      if (e.group) e.wq.copy(e.group.getWorldQuaternion(_q1)).multiply(e.off);
      else if (e.foot && !relaxed && this.footYaw !== undefined) {
        _footE.set(e.foot === 'L' ? this.footPitchL : this.footPitchR, this.footYaw, 0, 'YXZ');
        e.wq.copy(_footQ.setFromEuler(_footE)).multiply(e.footRest);
      }
      else if (relaxed && (e.bone === K.bones.LeftArm || e.bone === K.bones.RightArm)) e.wq.copy(this.upper.getWorldQuaternion(_q1)).multiply(e.bone === K.bones.LeftArm ? K.armL : K.armR);
      else e.wq.copy(pq).multiply(e.rest);
      e.bone.quaternion.copy(_q2.copy(pq).invert().multiply(e.wq));
    }
    K.bones.Hips.position.copy(holderNode.worldToLocal(this.hips.localToWorld(_a.copy(K.hipOff))));
    K.holder.updateMatrixWorld(true);
    if (relaxed || !this.gun || this.gun.root.parent !== this.gunMount) return;
    const gr = this.gun.root;
    this.ik(K.bones.RightArm, K.bones.RightForeArm, K.bones.RightHand, gr.localToWorld(_t.copy(this.gun.grips.r)), 1);
    this.ik(K.bones.LeftArm, K.bones.LeftForeArm, K.bones.LeftHand, gr.localToWorld(_t.copy(this.gun.grips.l)), -1);
  }

  // analytic two-bone IK in world space; side: +1 right arm, -1 left arm (elbow pole down and outward)
  ik(arm, fore, hand, target, side) {
    const S = arm.getWorldPosition(_s1), E0 = fore.getWorldPosition(_s2), H0 = hand.getWorldPosition(_s3);
    const a = S.distanceTo(E0), b = E0.distanceTo(H0);
    const toT = _s4.copy(target).sub(S);
    const d = Math.min(Math.max(toT.length(), 1e-4), (a + b) * 0.999);
    const n = toT.normalize();
    // pole: down and out in character space
    const pole = _s5.set(side * 0.6, -1, 0.25).applyQuaternion(this.root.quaternion);
    pole.sub(_s6.copy(n).multiplyScalar(pole.dot(n))).normalize();
    const cosA = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
    const E = _s6.copy(S).addScaledVector(n, a * cosA).addScaledVector(pole, a * Math.sqrt(1 - cosA * cosA));
    const T = _s7.copy(S).addScaledVector(n, d);
    // upper arm
    arm.parent.getWorldQuaternion(_q3);
    arm.getWorldQuaternion(_q1);
    _q2.setFromUnitVectors(_s4.copy(E0).sub(S).normalize(), _s8.copy(E).sub(S).normalize());
    arm.quaternion.copy(_q3.invert().multiply(_q2.multiply(_q1)));
    arm.updateMatrixWorld(true);
    // forearm
    const E1 = fore.getWorldPosition(_s2), H1 = hand.getWorldPosition(_s3);
    fore.parent.getWorldQuaternion(_q3);
    fore.getWorldQuaternion(_q1);
    _q2.setFromUnitVectors(_s4.copy(H1).sub(E1).normalize(), _s8.copy(T).sub(E1).normalize());
    fore.quaternion.copy(_q3.invert().multiply(_q2.multiply(_q1)));
    fore.updateMatrixWorld(true);
  }

  // flinch away from the shot; head snaps back on headshots
  hitReact(info, yaw) {
    const R = this.react || (this.react = { x: 0, z: 0, vx: 0, vz: 0, h: 0, hv: 0 });
    const d = info.dir;
    const amt = info.explosive ? 9 : info.melee ? 7 : 4.5;
    if (d) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const along = d.x * fx + d.z * fz, side = d.x * rx + d.z * rz;
      R.vx += -along * amt; // shot from the front pushes the chest back
      R.vz += -side * amt;
    } else R.vx -= amt;
    if (info.head) R.hv -= 9;
    // a leg hit buckles the knee for a moment; a heavy hit staggers the whole body sideways
    if (info.part === 'legs') R.kv = (R.kv || 0) + 7;
    else if (!info.head && Math.random() < 0.35) R.kv = (R.kv || 0) + 3;
  }

  fireKick() { this.kick = 1; }

  hitFlash() { this.flashT = 0.12; }

  // A bullet wound where the ray meets the actual (skinned) body: a blood-soaked hole decal stuck to the
  // nearest bone, so it moves with the limb. Up to 6 per soldier; cleared on respawn.
  addWound(origin, dir, maxDist, head) {
    if (!this.skinMeshes || !this.bones) return;
    const rc = WOUND_RC; rc.set(origin, dir); rc.far = maxDist;
    for (const m of this.skinMeshes) m.computeBoundingSphere();
    const hit = rc.intersectObjects(this.skinMeshes, false)[0];
    if (!hit) return;
    const P = hit.point;
    // nearest bone segment (bone -> first child)
    let best = null, bd = 1e9;
    const A = _wa, B = _wb, C = _wc;
    for (const name of WOUND_BONES) {
      const b = this.bones[name]; if (!b) continue;
      const ch = b.children.find((c) => c.isBone); if (!ch) continue;
      b.getWorldPosition(A); ch.getWorldPosition(B);
      const ab = B.sub(A), t = Math.max(0, Math.min(1, C.copy(P).sub(A).dot(ab) / Math.max(1e-6, ab.lengthSq())));
      const q = A.addScaledVector(ab, t), dd = q.distanceTo(P);
      if (dd < bd) { bd = dd; best = { b, q: q.clone() }; }
    }
    if (!best) return;
    const N = P.clone().sub(best.q); if (N.lengthSq() < 1e-6) N.copy(dir).negate(); N.normalize();
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(N, -N.y);
    if (up.lengthSq() < 1e-4) up.set(0, 0, 1); up.normalize();
    const side = new THREE.Vector3().crossVectors(up, N);
    if (!WOUND_MAT.m) { WOUND_MAT.m = bloodMaterial(bloodTextures().wound[0], -4); WOUND_MAT.g = new THREE.PlaneGeometry(1, 1); }
    this.wounds = this.wounds || [];
    let w = this.wounds.length >= 6 ? this.wounds.shift() : new THREE.Mesh(WOUND_MAT.g, WOUND_MAT.m);
    if (w.parent) w.parent.remove(w);
    const s = (head ? 0.07 : 0.1) * (0.8 + Math.random() * 0.4);
    w.position.copy(P).addScaledVector(N, 0.006);
    w.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, N));
    w.scale.set(s, s, s);
    w.updateMatrixWorld(true); // no parent yet: local = world
    best.b.updateWorldMatrix(true, false);
    best.b.attach(w);
    this.wounds.push(w);
  }

  clearWounds() { for (const w of this.wounds || []) w.parent?.remove(w); this.wounds = []; }

  die() { this.deathT = 0; }
  revive() {
    this.clearWounds();
    if (this.ragdoll) { this.ragdoll.remove(); this.ragdoll = null; }
    this.deathT = -1; this.root.rotation.x = 0;
  }
}
