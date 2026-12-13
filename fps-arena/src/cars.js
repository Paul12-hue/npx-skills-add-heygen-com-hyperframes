// Parked cars: a photo-scanned car under a tarp, or a modelled saloon with clear-coated paint, glass, lights and
// scanned tyres. Replaces the box cars of the map definitions (their collision is trimmed to the real silhouette).
import * as THREE from 'three';
import { Assets } from './assets.js';

const PAINT = { carRed: 0x8e1d18, carBlue: 0x1d3a63, carWhite: 0xd9d9d6, carYellow: 0xc79a1e };
const cache = {};

function bodyGeo() {
  if (cache.body) return cache.body;
  const s = new THREE.Shape();
  const arch = (cx, r) => { s.lineTo(cx - r, 0.3); s.absarc(cx, 0.33, r, Math.PI, 0, true); };
  s.moveTo(-2.2, 0.32);
  arch(-1.38, 0.41);
  arch(1.34, 0.41);
  s.lineTo(2.2, 0.32);
  s.bezierCurveTo(2.26, 0.4, 2.26, 0.62, 2.18, 0.7);
  s.lineTo(1.95, 0.8);
  s.bezierCurveTo(1.4, 0.88, 1.1, 0.9, 0.9, 0.93);
  s.lineTo(-1.55, 1.0);
  s.lineTo(-2.08, 0.98);
  s.bezierCurveTo(-2.22, 0.92, -2.26, 0.7, -2.24, 0.5);
  s.lineTo(-2.2, 0.32);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.66, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 4, curveSegments: 16 });
  g.translate(0, 0, -0.83);
  g.computeVertexNormals();
  return (cache.body = g);
}
function cabinGeo() {
  if (cache.cabin) return cache.cabin;
  const s = new THREE.Shape();
  s.moveTo(0.95, 0.9);
  s.bezierCurveTo(0.6, 1.12, 0.3, 1.36, 0.05, 1.41);
  s.lineTo(-0.85, 1.42);
  s.bezierCurveTo(-1.15, 1.38, -1.4, 1.14, -1.62, 0.98);
  s.lineTo(0.95, 0.9);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.46, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 3, curveSegments: 12 });
  g.translate(0, 0, -0.73);
  g.computeVertexNormals();
  return (cache.cabin = g);
}
function mats(paint) {
  const k = 'm' + paint;
  if (cache[k]) return cache[k];
  const m = {
    paint: new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.45, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0c1014, metalness: 0.2, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.6, metalness: 0.1 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.15, metalness: 1 }),
    head: new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: 0.05, metalness: 0.5, emissive: 0x404040 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x8a0a08, roughness: 0.15, emissive: 0x2a0000 }),
    plate: new THREE.MeshStandardMaterial({ color: 0xe9e7df, roughness: 0.5 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.3, metalness: 0.9 }),
  };
  return (cache[k] = m);
}

function saloon(paint) {
  const M = mats(paint);
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  add(bodyGeo(), M.paint);
  add(cabinGeo(), M.glass);
  // roof panel over the glass house
  const roof = add(new THREE.BoxGeometry(0.95, 0.03, 1.5), M.paint, -0.4, 1.455, 0);
  roof.geometry.translate(0, 0, 0);
  // pillars between windows
  for (const z of [-0.79, 0.79]) add(new THREE.BoxGeometry(0.08, 0.42, 0.03), M.trim, -0.32, 1.18, z);
  // bumpers, sills, grille
  add(new THREE.BoxGeometry(0.16, 0.2, 1.84), M.trim, 2.22, 0.42, 0);
  add(new THREE.BoxGeometry(0.16, 0.2, 1.84), M.trim, -2.25, 0.42, 0);
  for (const z of [-0.91, 0.91]) add(new THREE.BoxGeometry(2.2, 0.08, 0.04), M.trim, 0, 0.36, z);
  add(new THREE.BoxGeometry(0.04, 0.14, 0.9), M.trim, 2.27, 0.62, 0);
  // lights and plates
  for (const z of [-0.62, 0.62]) {
    add(new THREE.BoxGeometry(0.06, 0.1, 0.36), M.head, 2.24, 0.7, z);
    add(new THREE.BoxGeometry(0.06, 0.12, 0.38), M.tail, -2.27, 0.78, z);
    add(new THREE.BoxGeometry(0.16, 0.08, 0.06), M.trim, 0.82, 0.98, z * 1.55); // mirrors
  }
  add(new THREE.BoxGeometry(0.02, 0.11, 0.5), M.plate, 2.31, 0.42, 0);
  add(new THREE.BoxGeometry(0.02, 0.11, 0.5), M.plate, -2.34, 0.62, 0);
  // wheels: scanned tyres with a steel rim
  const tyre = Assets.model('old_tyre');
  for (const x of [-1.38, 1.34]) for (const z of [-0.8, 0.8]) {
    let w;
    if (tyre) {
      w = tyre.scene.clone(true);
      w.scale.setScalar(0.66 / 0.6);
      w.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    } else {
      w = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.08, 10, 24), M.trim);
    }
    w.position.set(x, 0.33, z);
    g.add(w);
    const rim = add(cache.rimGeo || (cache.rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.16, 18).rotateX(Math.PI / 2)), M.rim, x, 0.33, z);
    rim.castShadow = false;
  }
  return g;
}

// call before the level collision is built
export function prepareCars(world) {
  const def = world.def;
  world.carSpecs = [];
  for (const [i, c] of (def.cars || []).entries()) {
    const covered = Assets.hasModel('covered_car');
    const saloonOk = true;
    if (!covered && !saloonOk) continue;
    const [body, glass, t1, t2] = c.boxes;
    for (const b of [body, glass, t1, t2]) if (b) b.visual = false;
    // collision follows the new silhouette
    if (glass) { glass.max[1] = covered ? 1.3 : 1.45; if (covered) glass.min[1] = Math.min(glass.min[1], 1.2); }
    world.carSpecs.push({ ...c, covered, flip: (i * 5) % 2 === 1 });
  }
}

export function buildCars(world) {
  for (const c of world.carSpecs || []) {
    let o;
    if (c.covered) {
      const inst = Assets.instance({ id: 'covered_car' });
      if (!inst) continue;
      o = new THREE.Group();
      inst.obj.rotation.y = Math.PI / 2; // scan is long along z: turn it to run along x
      // tarps in different colours so a row of parked cars does not look copy-pasted
      const tint = [[2.3, 2.3, 2.25], [1.0, 1.45, 2.4], [1.7, 1.8, 1.35], [2.5, 2.2, 1.75], [1.35, 1.35, 1.35]][(Math.abs(Math.round(c.cx * 3 + c.cz * 7))) % 5];
      inst.obj.traverse((m) => { if (m.isMesh && !/wheel/i.test(m.name)) { m.material = m.material.clone(); m.material.color.setRGB(...tint); } });
      inst.obj.scale.set(1.9 / 1.79, 1, 4.4 / 4.38);
      o.add(inst.obj);
    } else o = saloon(PAINT[c.mat] ?? 0x777777);
    o.position.set(c.cx, 0, c.cz);
    o.rotation.y = (c.along === 'x' ? 0 : Math.PI / 2) + (c.flip ? Math.PI : 0);
    o.updateMatrixWorld(true);
    o.traverse((m) => { if (m.isMesh) { m.matrixAutoUpdate = false; m.updateMatrix(); if (world.quality === 'ultra' && m.material.clearcoat) m.userData.reflective = true; } });
    world.group.add(o);
  }
}
