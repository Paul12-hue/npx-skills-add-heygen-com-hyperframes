// Environmental detail layer: wind-blown grass, leaf-card trees and rain puddles.
// Purely visual (no collision), built once per map from the map's own surfaces.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const windUniforms = { uTime: { value: 0 } };
export function updateDetails(dt) { windUniforms.uTime.value += dt; }

// bend vertices with height above the instance base (uv.y), gusting across the map
function addWind(mat, strength) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniforms.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float h = uv.y * uv.y;
        float gust = sin(uTime * 1.3 + wp.x * 0.15 + wp.z * 0.1) * 0.5 + 0.5;
        float w = sin(uTime * 2.4 + wp.x * 0.9 + wp.z * 0.7) * (0.35 + gust * 0.65);
        transformed.x += w * h * ${strength.toFixed(3)};
        transformed.z += cos(uTime * 1.9 + wp.z * 0.8) * h * ${(strength * 0.5).toFixed(3)};
      }`);
  };
  mat.customProgramCacheKey = () => 'wind' + strength;
}

// ------------------------------------------------------------------ grass
function grassTuftGeometry() {
  const blades = [];
  const rnd = seeded(7);
  for (let i = 0; i < 5; i++) {
    const h = 0.13 + rnd() * 0.2, w = 0.03 + rnd() * 0.02;
    const segs = 3;
    const pos = [], uv = [], col = [], idx = [];
    const lean = (rnd() - 0.5) * 0.5, ang = rnd() * Math.PI;
    const ox = (rnd() - 0.5) * 0.18, oz = (rnd() - 0.5) * 0.18;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, ww = w * (1 - t * 0.92), y = h * t, bend = lean * t * t * h;
      for (const side of [-1, 1]) {
        const lx = side * ww * 0.5;
        pos.push(ox + Math.cos(ang) * lx + Math.sin(ang) * bend, y, oz + Math.sin(ang) * lx - Math.cos(ang) * bend);
        uv.push(side < 0 ? 0 : 1, t);
        const k = 0.45 + t * 0.55;
        col.push(0.36 * k + 0.04, 0.46 * k + 0.05, 0.24 * k + 0.02);
      }
      if (s < segs) { const a = s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // normals mostly up: grass is lit like a lawn, not like flat cards
    const n = g.attributes.normal;
    for (let j = 0; j < n.count; j++) { n.setXYZ(j, n.getX(j) * 0.3, 1, n.getZ(j) * 0.3); }
    n.needsUpdate = true;
    blades.push(g);
  }
  return mergeGeometries(blades);
}

function buildGrass(world, group, density, rnd) {
  const def = world.def;
  const surfaces = def.boxes.filter((b) => b.visual && /^grass/.test(b.mat) && b.max[1] < 1.5);
  if (!surfaces.length) return;
  const covers = def.boxes.filter((b) => b.visual && !/^grass/.test(b.mat));
  const B = def.bounds;
  const pts = [];
  for (const s of surfaces) {
    const x0 = Math.max(s.min[0], B.minX - 6), x1 = Math.min(s.max[0], B.maxX + 6);
    const z0 = Math.max(s.min[2], B.minZ - 6), z1 = Math.min(s.max[2], B.maxZ + 6);
    if (x1 <= x0 || z1 <= z0) continue;
    const y = s.max[1];
    const n = Math.min(26000, Math.floor((x1 - x0) * (z1 - z0) * density));
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      let hidden = false;
      for (const c of covers) {
        if (x > c.min[0] - 0.05 && x < c.max[0] + 0.05 && z > c.min[2] - 0.05 && z < c.max[2] + 0.05 && c.min[1] <= y + 0.05 && c.max[1] > y) { hidden = true; break; }
      }
      if (!hidden) pts.push(x, y, z);
    }
  }
  const count = pts.length / 3;
  if (!count) return;
  const geo = grassTuftGeometry();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, color: 0xa8b088 });
  addWind(mat, 0.09);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    p.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
    q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    const s = 0.7 + rnd() * 0.7; sc.set(s, s * (0.8 + rnd() * 0.5), s);
    m.compose(p, q, sc);
    mesh.setMatrixAt(i, m);
    c.setHSL(0.17 + rnd() * 0.08, 0.22 + rnd() * 0.18, 0.5 + rnd() * 0.16);
    mesh.setColorAt(i, c);
  }
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.noAO = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  world.disposables.push(geo, mat);
}

// ------------------------------------------------------------------ trees
function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const rnd = seeded(11);
  for (let i = 0; i < 260; i++) {
    const x = 128 + (rnd() - 0.5) * 220 * Math.sqrt(rnd()), y = 128 + (rnd() - 0.5) * 220 * Math.sqrt(rnd());
    const l = 30 + rnd() * 25;
    g.fillStyle = `hsl(${95 + rnd() * 25}, ${40 + rnd() * 25}%, ${l}%)`;
    g.beginPath(); g.ellipse(x, y, 7 + rnd() * 6, 3 + rnd() * 3, rnd() * Math.PI, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(40,60,20,0.4)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x + 5, y); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function treeGeometries(rnd) {
  const bark = [], leaves = [];
  const H = 4.4;
  const trunk = new THREE.CylinderGeometry(0.13, 0.24, H, 9, 4); trunk.translate(0, H / 2, 0);
  bark.push(trunk);
  const crown = new THREE.Vector3(0, H * 0.95, 0);
  const tips = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd() * 0.6, y = H * (0.45 + rnd() * 0.35), len = 1.7 + rnd() * 1.2;
    const dir = new THREE.Vector3(Math.cos(a), 0.55 + rnd() * 0.5, Math.sin(a)).normalize();
    const br = new THREE.CylinderGeometry(0.035, 0.08, len, 6); br.translate(0, len / 2, 0);
    br.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    br.translate(0, y, 0);
    bark.push(br);
    tips.push(new THREE.Vector3(0, y, 0).addScaledVector(dir, len));
  }
  tips.push(crown);
  const card = new THREE.PlaneGeometry(2.0, 2.0);
  for (const tip of tips) {
    for (let k = 0; k < 11; k++) {
      const g = card.clone();
      g.rotateX(rnd() * Math.PI); g.rotateY(rnd() * Math.PI * 2); g.rotateZ(rnd() * Math.PI);
      const off = new THREE.Vector3((rnd() - 0.5) * 1.8, (rnd() - 0.35) * 1.4, (rnd() - 0.5) * 1.8);
      g.translate(tip.x + off.x, tip.y + off.y, tip.z + off.z);
      leaves.push(g);
    }
  }
  const lg = mergeGeometries(leaves);
  // canopy-shaped normals: leaves are lit as one soft volume instead of flat cards
  const centre = new THREE.Vector3(0, H * 0.82, 0);
  const pos = lg.attributes.position, nor = lg.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).sub(centre).normalize(); nor.setXYZ(i, v.x, v.y, v.z); }
  // uv.y used by the wind shader: sway more at the outside of the canopy
  const uv = lg.attributes.uv;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setY(i, Math.min(1, Math.max(0.2, (v.y - H * 0.45) / (H * 0.6)))); }
  // keep the original texture coordinates on a second set for the leaf map
  const uv2 = new Float32Array(uv.count * 2);
  const card0 = card.attributes.uv.array;
  for (let i = 0; i < uv.count; i++) { uv2[i * 2] = card0[(i % 4) * 2]; uv2[i * 2 + 1] = card0[(i % 4) * 2 + 1]; }
  lg.setAttribute('uv1', new THREE.BufferAttribute(uv2, 2));
  return { bark: mergeGeometries(bark), leaves: lg };
}

function buildTrees(world, group, rnd) {
  const def = world.def, B = def.bounds;
  // tree line on the raised hedges / hills around the map (outside the playable area)
  const spots = [];
  for (const b of def.boxes) {
    if (!b.visual || !/^grass/.test(b.mat) || b.max[1] < 3) continue;
    const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2];
    const n = Math.floor((w * d) / 30);
    for (let i = 0; i < n; i++) {
      const x = b.min[0] + 1 + rnd() * (w - 2), z = b.min[2] + 1 + rnd() * (d - 2);
      const out = Math.max(B.minX - x, x - B.maxX, B.minZ - z, z - B.maxZ);
      if (out < 1.5 || out > 22) continue;
      spots.push([x, b.max[1], z]);
    }
  }
  if (!spots.length) return;
  const { bark, leaves } = treeGeometries(rnd);
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.95 });
  const tex = leafTexture();
  const leafMat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, color: 0xc8d8a8 });
  // leaf map lives in uv1; uv (y) carries the wind weight
  leafMat.map.channel = 1;
  addWind(leafMat, 0.25);
  const mb = new THREE.InstancedMesh(bark, barkMat, spots.length), ml = new THREE.InstancedMesh(leaves, leafMat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, y, z], i) => {
    p.set(x, y - 0.1, z); q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    const s = 0.8 + rnd() * 0.6; sc.set(s, s * (0.9 + rnd() * 0.3), s);
    m.compose(p, q, sc); mb.setMatrixAt(i, m); ml.setMatrixAt(i, m);
  });
  for (const o of [mb, ml]) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; group.add(o); }
  ml.userData.noAO = true;
  world.disposables.push(bark, leaves, barkMat, leafMat, tex);
}

// ------------------------------------------------------------------ puddles
function puddleTexture(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  g.filter = 'blur(5px)';
  g.fillStyle = '#fff';
  for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(64 + (rnd() - 0.5) * 50, 64 + (rnd() - 0.5) * 50, 14 + rnd() * 22, 10 + rnd() * 16, rnd() * 3, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  return t;
}

function buildPuddles(world, group, rnd) {
  const nodes = world.nav?.mainNodes;
  if (!nodes || !nodes.length) return;
  const ground = new Set(['asphalt', 'concrete', 'concreteFloor', 'sidewalk', 'roof', 'helipad', 'tile']);
  const n = world.def.id === 'rooftops' ? 14 : 18;
  const tex = puddleTexture(rnd);
  const mat = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.03, metalness: 0.0, alphaMap: tex, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 1.6 });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  let made = 0;
  for (let tries = 0; tries < 400 && made < n; tries++) {
    const node = nodes[(rnd() * nodes.length) | 0];
    if (node.cover > 0 && rnd() < 0.6) continue;
    // must be open sky and a hard surface
    if (world.col.raycast(node.x, node.y + 0.5, node.z, 0, 1, 0, 60)) continue;
    const below = world.col.raycast(node.x, node.y + 0.2, node.z, 0, -1, 0, 0.6);
    if (!below || !ground.has(below.box.mat)) continue;
    const mesh = new THREE.Mesh(geo, mat);
    const s = 1.6 + rnd() * 2.6;
    mesh.scale.set(s, 1, s * (0.6 + rnd() * 0.6));
    mesh.rotation.y = rnd() * Math.PI;
    mesh.position.set(node.x + (rnd() - 0.5), node.y + 0.012, node.z + (rnd() - 0.5));
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    mesh.userData.reflective = true;
    group.add(mesh);
    made++;
  }
  world.disposables.push(geo, mat, tex);
}

export function buildDetails(world) {
  const q = world.quality;
  if (q === 'low') return;
  const id = world.def.id;
  const rnd = seeded(1234 + id.length * 97);
  const group = new THREE.Group();
  const dense = q === 'ultra' ? 5 : q === 'high' ? 3.2 : 1.5;
  buildGrass(world, group, dense, rnd);
  buildTrees(world, group, rnd);
  if (!world.def.theme.indoor && !world.def.theme.night && id !== 'desert') buildPuddles(world, group, rnd);
  world.group.add(group);
}
