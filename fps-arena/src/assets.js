// Photo-scanned assets (CC0, Poly Haven) and the rigged soldier: loaded per map before a match starts.
// Everything degrades gracefully: if a file cannot be loaded the procedural fallback stays in place.
import { MOBILE } from './device.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getMaterial } from './textures.js';
import { buildMap } from './maps.js';

const BASE = './assets/';

// game material -> [photo texture id, real size of one texture repeat in metres, colour target (0 = keep photo colour)]
export const PHOTO = {
  concrete: ['concrete_wall_005', 1.6, 0xa19e97], trim: ['concrete_wall_004', 2, 0],
  concreteFloor: ['concrete_floor_worn_001', 3, 0], floorTile: ['concrete_floor_02', 2, 0],
  asphalt: ['asphalt_02', 3, 0], sidewalk: ['concrete_pavement', 1.8, 0], tile: ['large_grey_tiles', 3, 0],
  roof: ['tarred_gravel', 2.2, 0],
  paint: ['painted_plaster_wall', 2, 0], plaster: ['plastered_wall_04', 3.2, 0xd8cfbd], plasterWhite: ['white_plaster_rough_01', 1.6, 0],
  plasterBlue: ['blue_plaster_weathered', 2, 0x8fa9c4], plasterYellow: ['yellow_plaster', 2, 0xd9b877],
  brick: ['brick_wall_02', 2, 0], brickRed: ['brick_wall_006', 3, 0],
  wood: ['wood_planks', 1.5, 0], woodDark: ['dark_wooden_planks', 2, 0], planter: ['dark_wooden_planks', 1.5, 0],
  crate: ['raw_plank_wall', 1.2, 0], pallet: ['old_planks_02', 1.4, 0],
  metal: ['metal_plate_02', 2, 0], metalDark: ['metal_plate', 1, 0x4a4e54], darkpanel: ['metal_plate', 1, 0x2e333b],
  metalWall: ['corrugated_iron_02', 2.7, 0],
  containerR: ['corrugated_iron', 1.4, 0x9c3a2c], containerB: ['corrugated_iron', 1.4, 0x2d5e8e],
  containerY: ['corrugated_iron', 1.4, 0xc0922a], containerG: ['corrugated_iron', 1.4, 0x3f6a44],
  sand: ['coast_sand_01', 5, 0xc9ab80], adobe: ['clay_plaster', 2, 0xc49a6c], rock: ['rock_face', 2.4, 0],
  dune: ['coast_sand_01', 8, 0xc9ab80], hill: ['grass_ground', 4, 0], cliff: ['rock_face', 5, 0],
  grass: ['sparse_grass', 2, 0], grassDark: ['grass_ground', 2.5, 0],
  railing: ['rusty_metal_02', 1, 0xb08a2a], canvas: ['denim_fabric', 0.6, 0xb5a682],
};

// props: physics type -> model (node filter picks one variant out of a multi-object scan)
export const PROP_MODELS = {
  barrel: { id: 'Barrel_02' }, barrelRed: { id: 'Barrel_01' },
  crate: { id: 'wooden_military_crate' }, crateLong: { id: 'wooden_crate_02' },
  cardboard: { id: 'cardboard_box_01' }, cardboardS: { id: 'cardboard_box_01', scale: 0.72 },
  bin: { id: 'metal_trash_can', keep: /^metal_trash_can_rust(_handle_(left|right))?$/ },
  techbox: { id: 'metal_toolbox' }, ammo: { id: 'ammo_box' },
  jerrycan: { id: 'metal_jerrycan' }, tyre: { id: 'old_tyre', lay: true }, propane: { id: 'propane_tank' },
  pcrate: { id: 'plastic_crate_01' }, trashbag: { id: 'trashbag' },
};
// static decoration placed along walls (solid, part of the level collision)
export const DECOR_MODELS = {
  hydrant: { id: 'fire_hydrant', keep: /_aged$/ },
  lamp: { id: 'street_lamp_01' },
  utility: { id: 'utility_box_01' },
  barrier: { id: 'concrete_road_barrier' },
  boulder: { id: 'namaqualand_boulder_02' },
  shrubA: { id: 'shrub_02', keep: /^shrub_02_a$/ }, shrubB: { id: 'shrub_02', keep: /^shrub_02_b$/ }, shrubD: { id: 'shrub_02', keep: /^shrub_02_d$/ },
};
export const MAP_MODELS = {
  urban: ['wooden_crate_02', 'covered_car', 'old_tyre', 'modular_urban_apartments_facade', 'Barrel_02', 'Barrel_01', 'cardboard_box_01', 'metal_trash_can', 'trashbag', 'fire_hydrant', 'street_lamp_01', 'utility_box_01', 'concrete_road_barrier', 'old_tyre', 'plastic_crate_01'],
  warehouse: ['Barrel_02', 'Barrel_01', 'cardboard_box_01', 'wooden_military_crate', 'wooden_crate_02', 'metal_jerrycan', 'propane_tank', 'plastic_crate_01', 'metal_toolbox', 'utility_box_01'],
  town: ['wooden_crate_02', 'covered_car', 'old_tyre', 'modular_urban_apartments_facade', 'metal_trash_can', 'cardboard_box_01', 'trashbag', 'fire_hydrant', 'street_lamp_01', 'shrub_02', 'plastic_crate_01', 'Barrel_02', 'utility_box_01'],
  desert: ['wooden_crate_02', 'covered_car', 'old_tyre', 'Barrel_02', 'Barrel_01', 'wooden_military_crate', 'ammo_box', 'metal_jerrycan', 'old_tyre', 'namaqualand_boulder_02', 'shrub_02', 'concrete_road_barrier', 'cardboard_box_01'],
  facility: ['wooden_crate_02', 'metal_toolbox', 'cardboard_box_01', 'Barrel_02', 'Barrel_01', 'propane_tank', 'utility_box_01', 'plastic_crate_01', 'concrete_road_barrier'],
  rooftops: ['wooden_crate_02', 'covered_car', 'old_tyre', 'modular_urban_apartments_facade', 'modular_factory_facade', 'Barrel_02', 'Barrel_01', 'cardboard_box_01', 'utility_box_01', 'propane_tank', 'metal_jerrycan', 'old_tyre', 'trashbag'],
};
const ALWAYS = ['bolt_action_rifle_7_62', 'service_pistol'];

// relief depth of each scan in metres (parallax occlusion mapping: bricks, stones and planks get real depth)
const DEPTH = {
  brick_wall_02: 0.035, brick_wall_006: 0.04, rock_face: 0.09, coast_sand_01: 0.03, tarred_gravel: 0.025, asphalt_02: 0.012,
  concrete_wall_005: 0.018, concrete_wall_004: 0.015, concrete_floor_worn_001: 0.012, concrete_floor_02: 0.01, concrete_pavement: 0.025,
  large_grey_tiles: 0.012, painted_plaster_wall: 0.012, plastered_wall_04: 0.014, white_plaster_rough_01: 0.012, blue_plaster_weathered: 0.018,
  yellow_plaster: 0.014, clay_plaster: 0.02, wood_planks: 0.015, dark_wooden_planks: 0.015, raw_plank_wall: 0.02, old_planks_02: 0.02,
  metal_plate: 0.004, metal_plate_02: 0.006, corrugated_iron: 0.03, corrugated_iron_02: 0.035, sparse_grass: 0.03, grass_ground: 0.03,
  rusty_metal_02: 0.006, denim_fabric: 0.002,
};

// Parallax occlusion mapping for MeshStandardMaterial: ray-march the height map in tangent space (frame from screen
// derivatives, so it works on any UV layout), then sample albedo / normal / roughness at the displaced coordinate.
export function pomCompile(sh, mat) {
  const P = mat.pom;
  if (!P || !sh.fragmentShader.includes('#include <map_fragment>')) return;
  sh.uniforms.pomMap = { value: P.tex };
  sh.uniforms.pomScale = { value: P.scale };
  sh.uniforms.pomFade = { value: P.fade };
  const sub = (chunk, v) => THREE.ShaderChunk[chunk].replaceAll(v, `(${v} + pomOff)`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform sampler2D pomMap; uniform float pomScale; uniform float pomFade;`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec2 pomOff = vec2(0.0);
      {
        vec3 Vv = normalize(vViewPosition);
        vec3 Ng = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition)));
        if (dot(Ng, Vv) < 0.0) Ng = -Ng;
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
        vec2 st0 = dFdx(vMapUv), st1 = dFdy(vMapUv);
        vec3 q1p = cross(q1, Ng), q0p = cross(Ng, q0);
        vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
        float dist = length(vViewPosition);
        float fade = 1.0 - smoothstep(pomFade * 0.5, pomFade, dist);
        if (fade > 0.0 && dot(T, T) > 0.0 && dot(B, B) > 0.0) {
          T = normalize(T); B = normalize(B);
          vec3 vt = vec3(dot(Vv, T), dot(Vv, B), max(dot(Vv, Ng), 0.12));
          float n = floor(mix(float(POM_STEPS), 6.0, vt.z));
          float layer = 1.0 / n;
          vec2 dUV = vt.xy / vt.z * pomScale * fade * layer;
          vec2 uv = vMapUv, prev = uv;
          float cur = 0.0, h = 1.0 - textureGrad(pomMap, uv, st0, st1).r, hPrev = h;
          for (int i = 0; i < POM_STEPS; i++) {
            if (cur >= h || float(i) >= n) break;
            prev = uv; hPrev = h;
            uv -= dUV; cur += layer;
            h = 1.0 - textureGrad(pomMap, uv, st0, st1).r;
          }
          float after = h - cur, before = hPrev - (cur - layer);
          float w = after / (after - before + 1e-5);
          pomOff = mix(uv, prev, clamp(w, 0.0, 1.0)) - vMapUv;
        }
      }`)
    .replace('#include <map_fragment>', sub('map_fragment', 'vMapUv'))
    .replace('#include <normal_fragment_maps>', sub('normal_fragment_maps', 'vNormalMapUv'))
    .replace('#include <roughnessmap_fragment>', sub('roughnessmap_fragment', 'vRoughnessMapUv'));
  sh.defines = sh.defines || {};
  sh.defines.POM_STEPS = P.steps;
}

// The artifact viewer's Content-Security-Policy refuses fetch() of data: URIs (connect-src allows
// 'self' and blob: only), and the models ship with their geometry embedded as base64 data URIs.
// Hand every data: URI to the loader as an equivalent blob: URL instead.
const dataBlobs = new Map();
function dataToBlobURL(url) {
  if (!url.startsWith('data:')) return url;
  let u = dataBlobs.get(url);
  if (!u) {
    const comma = url.indexOf(',');
    const head = url.slice(5, comma);
    const type = head.split(';')[0] || 'application/octet-stream';
    const body = url.slice(comma + 1);
    let bytes;
    if (/;base64/i.test(head)) {
      const bin = atob(body);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else bytes = new TextEncoder().encode(decodeURIComponent(body));
    u = URL.createObjectURL(new Blob([bytes], { type }));
    dataBlobs.set(url, u);
  }
  return u;
}
const manager = new THREE.LoadingManager();
manager.setURLModifier(dataToBlobURL);
// release each blob (and the base64 text it came from) as soon as the loader has read it
const baseEnd = manager.itemEnd.bind(manager);
manager.itemEnd = (url) => {
  baseEnd(url);
  if (!url.startsWith('blob:')) return;
  for (const [k, v] of dataBlobs) if (v === url) { dataBlobs.delete(k); URL.revokeObjectURL(v); break; }
};
const loader = new GLTFLoader(manager);
const imgCache = new Map(); // texture id -> Promise<{d,n,r,avg}>
const modelCache = new Map(); // model id -> Promise<gltf|null>
const modelReady = new Map(); // model id -> gltf (sync access)

export const Assets = {
  renderer: null,
  soldier: null, // { gltf, maps: {a, b} }
  quality: 'high',
  init(renderer) { this.renderer = renderer; },
  hasModel(id) { return modelReady.has(id); },
  model(id) { return modelReady.get(id) || null; },

  // load everything the given map needs; onProgress(0..1)
  async prepare(mapId, quality, onProgress) {
    this.quality = quality;
    const def = buildMap(mapId);
    const mats = new Set();
    for (const b of def.boxes) if (b.visual && PHOTO[b.mat]) mats.add(b.mat);
    const texIds = [...new Set([...mats].map((k) => PHOTO[k][0]))];
    const modelIds = [...new Set([...(MAP_MODELS[mapId] || []), ...ALWAYS])];
    const jobs = [
      ...texIds.map((id) => loadTexSet(id, quality)),
      ...modelIds.map((id) => loadModel(id)),
      this.loadSoldier(),
    ];
    let done = 0;
    if (onProgress) onProgress(0);
    await Promise.all(jobs.map((p) => p.then(() => { done++; if (onProgress) onProgress(done / jobs.length); })));
    for (const k of mats) await applyPhoto(k, quality);
    // free GPU memory held by photo textures other maps used (they re-upload if needed again)
    const keep = new Set(texIds);
    for (const [id, p] of imgCache) if (!keep.has(id)) p.then((s) => s && s.textures.forEach((t) => t.dispose()));
  },

  loadSoldier() {
    if (this._soldierP) return this._soldierP;
    this._soldierP = (async () => {
      try {
        const gltf = await loader.loadAsync(BASE + 'models/soldier.json');
        if (MOBILE) gltf.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k]) shrinkTex(m[k], 512); });
        const tl = new THREE.TextureLoader();
        const load = (f) => tl.loadAsync(BASE + 'models/' + f).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; if (MOBILE) shrinkTex(t, 512); return t; }).catch(() => null);
        const [a, b] = await Promise.all([load('soldier_a.webp'), load('soldier_b.webp')]);
        this.soldier = { gltf, maps: { a, b } };
      } catch (e) { console.warn('soldier model unavailable', e); this.soldier = null; }
      return this.soldier;
    })();
    return this._soldierP;
  },

  // clone a model (optionally filtering nodes) normalised so its bounding box is centred on x/z, base at y=0.
  // Returns { obj, size } or null.
  instance(spec, centreY = false) {
    const g = modelReady.get(spec.id);
    if (!g) return null;
    const src = g.scene.clone(true);
    if (spec.keep) {
      const drop = [];
      src.traverse((o) => { if (o.isMesh && !spec.keep.test(o.name) && !(o.parent && spec.keep.test(o.parent.name))) drop.push(o); });
      for (const o of drop) o.parent.remove(o);
    }
    const holder = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(src);
    if (spec.lay) inner.rotation.x = Math.PI / 2;
    holder.add(inner);
    if (spec.scale) inner.scale.setScalar(spec.scale);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(src);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    inner.position.set(-c.x, centreY ? -c.y : -box.min.y, -c.z);
    src.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return { obj: holder, size };
  },
};

function loadModel(id) {
  if (modelCache.has(id)) return modelCache.get(id);
  const p = loader.loadAsync(`${BASE}models/${id}/${id}.json`).then((g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) { m[k].anisotropy = 4; const cap = texCap(k); if (cap) shrinkTex(m[k], cap); }
      if (/glass/i.test(m.name)) { m.transparent = true; m.opacity = 0.35; m.depthWrite = false; m.roughness = 0.05; }
    });
    modelReady.set(id, g);
    return g;
  }).catch((e) => { console.warn('model unavailable', id, e); return null; });
  modelCache.set(id, p);
  return p;
}

// Phones and tablets: the scanned models ship 1024px maps (about 5.6 MB of GPU memory each with mipmaps).
// Dozens of them exceed a mobile tab's memory and the browser silently kills the page, so shrink them on load.
const hiQ = () => Assets.quality === 'high' || Assets.quality === 'ultra';
const shrunk = new WeakSet();
// texture size per graphics level: lower levels get smaller textures (the picture itself stays sharp)
function texCap(kind) {
  const q = Assets.quality, colour = kind === 'map';
  if (q === 'low') return colour ? 512 : 256;
  if (q === 'medium') return colour ? 512 : MOBILE ? 256 : 512;
  return MOBILE ? 512 : 0;
}
function shrinkTex(t, cap) {
  const im = t && t.image;
  if (!im || shrunk.has(t) || !(im.width > cap)) return;
  shrunk.add(t);
  const c = document.createElement('canvas');
  c.width = cap; c.height = Math.max(1, Math.round(cap * im.height / im.width));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, c.width, c.height);
  if (typeof im.close === 'function') im.close();
  t.image = c; t.needsUpdate = true;
}

function loadImage(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
}

function downscale(img, size) {
  if (img.width <= size) return img;
  const c = document.createElement('canvas');
  c.width = size; c.height = Math.round(size * img.height / img.width);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function loadTexSet(id, quality) {
  if (imgCache.has(id)) return imgCache.get(id);
  // 1024 px photo sets cost ~5.6 MB of GPU memory per map; tablets keep 512 px (a quarter)
  const res = !MOBILE && (quality === 'ultra' || quality === 'high') ? 1024 : 512;
  const p = Promise.all([...['d', 'n', 'r'].map((k) => loadImage(`${BASE}tex/${id}_${k}.webp`)), loadImage(`${BASE}tex/${id}_h.webp`).catch(() => null)]).then(([d, n, r, hgt]) => {
    // average albedo, used to steer a photo toward the colour a material is meant to have
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(d, 0, 0, 8, 8);
    const px = g.getImageData(0, 0, 8, 8).data;
    let ar = 0, ag = 0, ab = 0;
    for (let i = 0; i < px.length; i += 4) { ar += px[i]; ag += px[i + 1]; ab += px[i + 2]; }
    const avg = new THREE.Color().setRGB(ar / 64 / 255, ag / 64 / 255, ab / 64 / 255, THREE.SRGBColorSpace);
    return { d: downscale(d, res), n: downscale(n, res), r: downscale(r, Math.min(512, res)), h: hgt && MOBILE ? downscale(hgt, 256) : hgt, avg, textures: [] };
  }).catch((e) => { console.warn('texture unavailable', id, e); return null; });
  imgCache.set(id, p);
  return p;
}

async function applyPhoto(key, quality) {
  const [id, size, target] = PHOTO[key];
  const set = await imgCache.get(id);
  if (!set) return;
  const m = getMaterial(key, quality);
  if (!m.isMeshStandardMaterial || m.userData.photo === id) return;
  const tile = m.userData.tile || 1;
  const rep = tile / size;
  const aniso = Assets.renderer ? Math.min(8, Assets.renderer.capabilities.getMaxAnisotropy()) : 4;
  const mk = (img, srgb) => {
    const t = new THREE.Texture(img);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    set.textures.push(t);
    return t;
  };
  const old = [m.map, m.normalMap, m.roughnessMap];
  m.map = mk(set.d, true);
  m.normalMap = mk(set.n, false);
  m.normalScale.set(1, 1);
  m.roughnessMap = mk(set.r, false);
  m.roughness = 1;
  if (m.emissiveMap) m.emissiveMap = null;
  if (target) {
    const t = new THREE.Color(target);
    m.color.setRGB(clampR(t.r / set.avg.r), clampR(t.g / set.avg.g), clampR(t.b / set.avg.b));
  } else m.color.setRGB(1, 1, 1);
  // real depth: parallax occlusion on ULTRA / HIGH, stronger normal relief everywhere
  // ray-marching every pixel is expensive on tablet GPUs: a short march on ULTRA only
  const steps = MOBILE ? (quality === 'ultra' ? 10 : 0) : quality === 'ultra' ? 32 : quality === 'high' ? 18 : 0;
  if (set.h && steps && DEPTH[id]) {
    m.pom = { tex: mk(set.h, false), scale: DEPTH[id] / size, fade: quality === 'ultra' ? 30 : 18, steps };
    m.onBeforeCompile = (sh) => pomCompile(sh, m);
    m.customProgramCacheKey = () => 'pom' + steps;
  } else { m.pom = null; m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'std'; }
  m.normalScale.set(1.35, 1.35);
  m.needsUpdate = true;
  m.userData.photo = id;
  for (const t of old) if (t && !set.textures.includes(t)) t.dispose();
}
const clampR = (v) => Math.max(0.15, Math.min(3, v));
