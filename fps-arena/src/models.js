// Procedural weapon and character models (stylised, built from primitives).
import * as THREE from 'three';
import { SKINS, WEAPONS } from './config.js';
import { makeTexture } from './textures.js';

const boxGeoCache = new Map();
function boxGeo(w, h, d) {
  const k = `${w}|${h}|${d}`;
  if (!boxGeoCache.has(k)) boxGeoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return boxGeoCache.get(k);
}
const cylGeoCache = new Map();
function cylGeo(r, len, seg = 10) {
  const k = `${r}|${len}|${seg}`;
  if (!cylGeoCache.has(k)) { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); cylGeoCache.set(k, g); }
  return cylGeoCache.get(k);
}

function weaponMaterials(def, skinId) {
  const skin = SKINS[skinId] || SKINS.default;
  const baseColor = skin.color ?? def.color;
  const body = new THREE.MeshStandardMaterial({ color: baseColor, roughness: skin.rough, metalness: skin.metal });
  if (skin.pattern === 'camo') { body.map = makeTexture('camo', baseColor, { size: 128 }); body.color.setHex(0xffffff); }
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.5, metalness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.3, metalness: 0.9 });
  const accent = new THREE.MeshStandardMaterial({ color: skin.accent ?? 0x2a2d32, roughness: 0.4, metalness: 0.5 });
  if (skin.emissive) { accent.emissive = new THREE.Color(skin.accent); accent.emissiveIntensity = 1.6; }
  const wood = new THREE.MeshStandardMaterial({ color: skin.color ? baseColor : 0x8a4f26, roughness: 0.6, metalness: 0.05 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x66ccff, roughness: 0.05, metalness: 0.2, emissive: 0x113344, transparent: true, opacity: 0.55 });
  const red = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  return { body, dark, metal, accent, wood, glass, red };
}

// Build a weapon model. Returns { root, muzzle, parts, sightY, sightZ, mats }
export function buildWeapon(id, skinId = 'default', withArms = false, armColor = 0x2b2f36) {
  const def = WEAPONS[id];
  const M = weaponMaterials(def, skinId);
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
  let muzzleZ = -0.6, muzzleY = 0.02, sightY = 0.08, sightZ = 0, leftHand = new THREE.Vector3(0, -0.03, -0.3);
  let scope = false;

  switch (def.model) {
    case 'm4': {
      B(root, 0.06, 0.08, 0.36, M.body, 0, 0.0, -0.06);
      B(root, 0.068, 0.075, 0.26, M.dark, 0, 0.005, -0.36);
      for (let i = 0; i < 5; i++) B(root, 0.072, 0.012, 0.02, M.metal, 0, 0.045, -0.26 - i * 0.045);
      C(root, 0.012, 0.22, M.metal, 0, 0.01, -0.58); C(root, 0.018, 0.05, M.dark, 0, 0.01, -0.7);
      B(root, 0.05, 0.07, 0.2, M.body, 0, -0.005, 0.22); B(root, 0.055, 0.1, 0.05, M.dark, 0, -0.02, 0.34);
      B(root, 0.035, 0.1, 0.045, M.dark, 0, -0.08, 0.06, 0.3);
      parts.mag = group(root, 0, -0.08, -0.1); B(parts.mag, 0.032, 0.13, 0.065, M.dark, 0, -0.03, 0, -0.15);
      B(root, 0.03, 0.045, 0.09, M.dark, 0, 0.065, -0.03); B(root, 0.028, 0.03, 0.005, M.glass, 0, 0.075, -0.075); add(root, new THREE.SphereGeometry(0.0035, 6, 6), M.red, 0, 0.078, -0.07);
      B(root, 0.012, 0.02, 0.1, M.accent, 0.031, 0.0, -0.06);
      parts.bolt = group(root, 0.032, 0.012, -0.02); B(parts.bolt, 0.008, 0.015, 0.05, M.metal, 0, 0, 0);
      muzzleZ = -0.74; muzzleY = 0.01; sightY = 0.078; leftHand.set(0, -0.035, -0.36);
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
      parts.bolt = group(root, 0.034, 0.02, -0.05); B(parts.bolt, 0.01, 0.015, 0.03, M.metal, 0, 0, 0);
      muzzleZ = -0.74; muzzleY = 0.012; sightY = 0.062; leftHand.set(0, -0.04, -0.34);
      break;
    }
    case 'burst': {
      B(root, 0.07, 0.1, 0.5, M.body, 0, 0, -0.08); B(root, 0.072, 0.04, 0.4, M.accent, 0, 0.06, -0.12);
      B(root, 0.06, 0.06, 0.18, M.dark, 0, -0.03, 0.2); C(root, 0.014, 0.18, M.metal, 0, 0.0, -0.42); C(root, 0.02, 0.06, M.dark, 0, 0.0, -0.52);
      B(root, 0.035, 0.1, 0.045, M.dark, 0, -0.09, -0.05, 0.25);
      parts.mag = group(root, 0, -0.06, 0.12); B(parts.mag, 0.03, 0.11, 0.07, M.dark, 0, -0.04, 0, 0.1);
      B(root, 0.04, 0.05, 0.08, M.dark, 0, 0.11, -0.05); B(root, 0.036, 0.036, 0.004, M.glass, 0, 0.12, -0.09); add(root, new THREE.TorusGeometry(0.008, 0.0015, 4, 16), M.red, 0, 0.12, -0.092);
      parts.bolt = group(root, 0.036, 0.02, 0.0); B(parts.bolt, 0.008, 0.015, 0.04, M.metal, 0, 0, 0);
      muzzleZ = -0.56; muzzleY = 0.0; sightY = 0.12; leftHand.set(0, -0.045, -0.3);
      break;
    }
    case 'mp5': {
      C(root, 0.032, 0.32, M.body, 0, 0.01, -0.12, 12); B(root, 0.05, 0.06, 0.3, M.body, 0, -0.01, -0.1);
      B(root, 0.06, 0.055, 0.14, M.dark, 0, -0.005, -0.32); C(root, 0.012, 0.1, M.metal, 0, 0.01, -0.44);
      B(root, 0.03, 0.03, 0.2, M.metal, 0, 0.0, 0.14); B(root, 0.045, 0.08, 0.03, M.dark, 0, -0.02, 0.25);
      B(root, 0.034, 0.1, 0.045, M.dark, 0, -0.08, 0.04, 0.3);
      parts.mag = group(root, 0, -0.06, -0.15); B(parts.mag, 0.026, 0.13, 0.05, M.dark, 0, -0.05, -0.02, -0.35);
      B(root, 0.012, 0.035, 0.012, M.dark, 0, 0.055, -0.38); B(root, 0.025, 0.035, 0.02, M.dark, 0, 0.055, 0.02);
      parts.bolt = group(root, 0, 0.035, -0.24); B(parts.bolt, 0.012, 0.03, 0.02, M.metal, 0, 0, 0);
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
      B(root, 0.034, 0.04, 0.07, M.dark, 0, 0.09, -0.08); B(root, 0.03, 0.03, 0.004, M.glass, 0, 0.1, -0.115); add(root, new THREE.SphereGeometry(0.003, 6, 6), M.red, 0, 0.1, -0.11);
      parts.bolt = group(root, 0.034, 0.04, -0.04); B(parts.bolt, 0.008, 0.02, 0.03, M.metal, 0, 0, 0);
      muzzleZ = -0.47; muzzleY = 0.03; sightY = 0.1; leftHand.set(0, -0.03, -0.3);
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
      B(root, 0.03, 0.045, 0.08, M.dark, 0, 0.08, -0.05); B(root, 0.026, 0.03, 0.004, M.glass, 0, 0.09, -0.09); add(root, new THREE.SphereGeometry(0.0035, 6, 6), M.red, 0, 0.09, -0.085);
      parts.bolt = group(root, 0.037, 0.02, -0.02); B(parts.bolt, 0.008, 0.02, 0.05, M.metal, 0, 0, 0);
      muzzleZ = -0.66; muzzleY = 0.02; sightY = 0.09; leftHand.set(0, -0.04, -0.34);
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
      parts.bolt = group(root, 0.03, 0.02, 0.06); B(parts.bolt, 0.06, 0.012, 0.012, M.metal, 0.03, 0, 0); add(parts.bolt, new THREE.SphereGeometry(0.014, 8, 8), M.metal, 0.065, 0, 0);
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
      parts.bolt = group(root, 0.036, 0.02, -0.04); B(parts.bolt, 0.008, 0.02, 0.05, M.metal, 0, 0, 0);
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
  if (!parts.mag) parts.mag = group(root, 0, -0.08, -0.1);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, muzzleY, muzzleZ); root.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(0.04, 0.03, -0.04); root.add(eject);

  let arms = null;
  if (withArms) {
    const sleeve = new THREE.MeshStandardMaterial({ color: armColor, roughness: 0.8 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.7 });
    const pistol = def.cls === 'Pistol';
    // right arm: hand on grip, forearm going back/right/down
    const right = group(root, 0, -0.07, pistol ? 0.04 : 0.07);
    B(right, 0.055, 0.06, 0.09, glove, 0.0, 0, 0.0);
    B(right, 0.085, 0.085, 0.36, sleeve, 0.05, -0.04, 0.2, 0.25, 0.35, 0);
    const left = group(root, leftHand.x, leftHand.y, leftHand.z);
    if (pistol) {
      B(left, 0.055, 0.06, 0.08, glove, -0.01, 0.0, 0.0);
      B(left, 0.085, 0.085, 0.36, sleeve, -0.12, -0.06, 0.15, 0.2, -0.6, 0);
    } else {
      B(left, 0.06, 0.05, 0.09, glove, 0, 0, 0);
      B(left, 0.085, 0.085, 0.4, sleeve, -0.11, -0.07, 0.17, 0.25, -0.55, 0);
    }
    arms = { right, left, leftRest: left.position.clone() };
    // left hand rides on the pump for shotguns
    if (parts.pump) { root.remove(left); parts.pump.add(left); left.position.set(0, -0.02, 0); arms.leftRest.set(0, -0.02, 0); arms.onPump = true; }
  }
  root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return { root, muzzle, eject, parts, sightY, sightZ, arms, scope, def, mats: M };
}

// ---------------------------------------------------------------- Characters

const charMatCache = new Map();
function charMats(teamColor) {
  if (charMatCache.has(teamColor)) return charMatCache.get(teamColor);
  const m = {
    suit: new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.8 }),
    team: new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.55, metalness: 0.1 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xe0b393, roughness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.6 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x111111, emissive: teamColor, emissiveIntensity: 1.3, roughness: 0.2 }),
    boots: new THREE.MeshStandardMaterial({ color: 0x1f2126, roughness: 0.9 }),
  };
  charMatCache.set(teamColor, m);
  return m;
}

export class CharacterModel {
  constructor(teamColor, weaponId, skin = 'default') {
    const base = charMats(teamColor);
    const M = { ...base, suit: base.suit.clone() };
    this.mats = M;
    this.root = new THREE.Group();
    const add = (p, w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(boxGeo(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
    // legs (pivot at hip)
    this.hips = new THREE.Group(); this.hips.position.y = 0.88; this.root.add(this.hips);
    this.legL = new THREE.Group(); this.legL.position.set(-0.12, 0, 0); this.hips.add(this.legL);
    this.legR = new THREE.Group(); this.legR.position.set(0.12, 0, 0); this.hips.add(this.legR);
    for (const leg of [this.legL, this.legR]) {
      add(leg, 0.18, 0.46, 0.2, M.suit, 0, -0.23, 0);
      leg.knee = new THREE.Group(); leg.knee.position.y = -0.46; leg.add(leg.knee);
      add(leg.knee, 0.17, 0.38, 0.19, M.suit, 0, -0.2, 0);
      add(leg.knee, 0.19, 0.1, 0.28, M.boots, 0, -0.38, -0.04);
      add(leg, 0.19, 0.12, 0.21, M.team, 0, -0.05, 0);
    }
    // upper body (pivot at hip for crouch/slide lean)
    this.upper = new THREE.Group(); this.hips.add(this.upper);
    this.torso = add(this.upper, 0.48, 0.58, 0.27, M.suit, 0, 0.32, 0);
    add(this.upper, 0.5, 0.36, 0.3, M.team, 0, 0.38, 0); // vest
    add(this.upper, 0.18, 0.12, 0.05, M.dark, -0.1, 0.36, -0.17); add(this.upper, 0.18, 0.12, 0.05, M.dark, 0.1, 0.36, -0.17);
    add(this.upper, 0.3, 0.18, 0.14, M.dark, 0, 0.42, 0.2); // backpack
    // head
    this.neck = new THREE.Group(); this.neck.position.y = 0.62; this.upper.add(this.neck);
    this.head = add(this.neck, 0.28, 0.28, 0.28, M.skin, 0, 0.15, 0);
    add(this.neck, 0.3, 0.14, 0.3, M.team, 0, 0.27, 0.0); // helmet
    add(this.neck, 0.24, 0.07, 0.04, M.visor, 0, 0.17, -0.14);
    // arms holding the weapon (aim pivot at shoulders)
    this.aim = new THREE.Group(); this.aim.position.set(0, 0.52, 0); this.upper.add(this.aim);
    const armR = add(this.aim, 0.12, 0.12, 0.38, M.suit, 0.2, -0.12, -0.14); armR.rotation.x = 0.35;
    const armL = add(this.aim, 0.12, 0.12, 0.42, M.suit, -0.12, -0.14, -0.26); armL.rotation.set(0.25, 0.45, 0);
    add(this.aim, 0.13, 0.13, 0.13, M.team, 0.24, -0.02, 0.0); add(this.aim, 0.13, 0.13, 0.13, M.team, -0.24, -0.02, 0.0);
    this.gunMount = new THREE.Group(); this.gunMount.position.set(0.12, -0.18, -0.34); this.aim.add(this.gunMount);
    this.setWeapon(weaponId, skin);
    this.phase = 0;
    this.deathT = -1;
    this.flashT = 0;
  }

  setWeapon(id, skin = 'default') {
    if (this.gun) this.gunMount.remove(this.gun.root);
    this.gun = buildWeapon(id, skin, false);
    this.gun.root.scale.setScalar(1.15);
    this.gunMount.add(this.gun.root);
    this.gun.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }

  muzzleWorld(out) { return this.gun.muzzle.getWorldPosition(out); }

  // state: {speed, crouch(0..1), slide(bool), air(bool), pitch, yaw, alive}
  update(dt, st) {
    this.root.position.set(st.x, st.y, st.z);
    this.root.rotation.y = st.yaw;
    if (this.deathT >= 0) {
      this.deathT += dt;
      const t = Math.min(1, this.deathT / 0.45);
      this.root.rotation.x = -t * t * 1.45;
      this.root.position.y = st.y - Math.max(0, this.deathT - 1.4) * 0.8;
      return;
    }
    this.root.rotation.x = 0;
    const sp = Math.min(st.speed, 12);
    if (!st.air && sp > 0.5) this.phase += dt * (4 + sp * 0.9);
    const swing = st.air ? 0.5 : Math.min(0.9, sp * 0.1) * (st.slide ? 0 : 1);
    const s = Math.sin(this.phase) * swing;
    const crouch = st.crouch;
    this.hips.position.y = 0.88 - crouch * 0.38 - (st.slide ? 0.1 : 0);
    this.legL.rotation.x = st.slide ? -1.25 : s - crouch * 1.0;
    this.legR.rotation.x = st.slide ? -1.4 : -s - crouch * 1.0;
    this.legL.knee.rotation.x = st.slide ? 0.2 : Math.max(0, -s) * 0.9 + crouch * 1.9 + (st.air ? 0.8 : 0);
    this.legR.knee.rotation.x = st.slide ? 0.1 : Math.max(0, s) * 0.9 + crouch * 1.9 + (st.air ? 0.6 : 0);
    this.upper.rotation.x = st.slide ? 0.45 : crouch * 0.25 + Math.min(sp, 9) * -0.012;
    this.aim.rotation.x = st.pitch - this.upper.rotation.x;
    this.neck.rotation.x = st.pitch * 0.6 - this.upper.rotation.x * 0.5;
    if (this.flashT > 0) {
      this.flashT -= dt;
      const k = Math.max(0, this.flashT / 0.12);
      this.mats.suit.emissive?.setRGB(k * 0.9, k * 0.15, k * 0.1);
    }
  }

  hitFlash() { this.flashT = 0.12; }

  die() { this.deathT = 0; }
  revive() { this.deathT = -1; this.root.rotation.x = 0; }
}
