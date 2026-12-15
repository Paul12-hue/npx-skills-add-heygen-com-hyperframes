// Procedural canvas textures and the world material palette.
import { MOBILE } from './device.js';
import * as THREE from 'three';

let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function canvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

const hex = (n) => '#' + n.toString(16).padStart(6, '0');
function shade(color, f) {
  const c = new THREE.Color(color);
  c.multiplyScalar(f);
  return '#' + c.getHexString();
}

function speckle(g, size, color, amount = 0.08, count = 4000, px = 2) {
  for (let i = 0; i < count; i++) {
    const f = 1 + (rnd() * 2 - 1) * amount;
    g.fillStyle = shade(color, f);
    g.fillRect(rnd() * size, rnd() * size, px, px);
  }
}

const PAINTERS = {
  noise(g, s, c, o) { g.fillStyle = hex(c); g.fillRect(0, 0, s, s); speckle(g, s, c, o.amount || 0.08, 5000, 2); },
  concrete(g, s, c) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    speckle(g, s, c, 0.07, 6000, 2);
    for (let i = 0; i < 40; i++) { g.fillStyle = shade(c, 0.9 + rnd() * 0.15); g.globalAlpha = 0.25; g.beginPath(); g.arc(rnd() * s, rnd() * s, 6 + rnd() * 26, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    g.strokeStyle = shade(c, 0.78); g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
  },
  asphalt(g, s, c) { g.fillStyle = hex(c); g.fillRect(0, 0, s, s); speckle(g, s, c, 0.25, 9000, 1.5); },
  brick(g, s, c) {
    g.fillStyle = shade(c, 0.6); g.fillRect(0, 0, s, s);
    const rows = 8, cols = 4, bh = s / rows, bw = s / cols;
    for (let r = 0; r < rows; r++) for (let k = -1; k < cols; k++) {
      const x = k * bw + (r % 2 ? bw / 2 : 0);
      g.fillStyle = shade(c, 0.85 + rnd() * 0.25);
      g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
    }
    speckle(g, s, c, 0.1, 2000, 2);
  },
  planks(g, s, c) {
    const n = 6, h = s / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = shade(c, 0.85 + rnd() * 0.25); g.fillRect(0, i * h, s, h);
      g.strokeStyle = shade(c, 0.75); g.globalAlpha = 0.35;
      for (let k = 0; k < 6; k++) { g.beginPath(); const y = i * h + rnd() * h; g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + 3, s * 0.6, y - 3, s, y); g.stroke(); }
      g.globalAlpha = 1;
      g.fillStyle = shade(c, 0.55); g.fillRect(0, i * h, s, 2);
    }
  },
  crate(g, s, c) {
    PAINTERS.planks(g, s, c);
    const b = s * 0.12;
    g.fillStyle = shade(c, 0.72);
    g.fillRect(0, 0, s, b); g.fillRect(0, s - b, s, b); g.fillRect(0, 0, b, s); g.fillRect(s - b, 0, b, s);
    g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4); g.fillRect(-s * 0.7, -b / 2, s * 1.4, b); g.restore();
    g.strokeStyle = shade(c, 0.45); g.lineWidth = 3; g.strokeRect(1, 1, s - 2, s - 2);
  },
  corrugated(g, s, c) {
    for (let x = 0; x < s; x += 16) {
      const grd = g.createLinearGradient(x, 0, x + 16, 0);
      grd.addColorStop(0, shade(c, 0.75)); grd.addColorStop(0.5, shade(c, 1.12)); grd.addColorStop(1, shade(c, 0.75));
      g.fillStyle = grd; g.fillRect(x, 0, 16, s);
    }
    speckle(g, s, c, 0.15, 1500, 2);
    g.fillStyle = shade(c, 0.55); g.fillRect(0, 0, s, 6); g.fillRect(0, s - 6, s, 6);
  },
  tiles(g, s, c, o) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    speckle(g, s, c, 0.04, 2000, 2);
    const n = o.n || 4;
    g.strokeStyle = shade(c, o.line || 0.8); g.lineWidth = 3;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s / n, 0); g.lineTo(i * s / n, s); g.stroke(); g.beginPath(); g.moveTo(0, i * s / n); g.lineTo(s, i * s / n); g.stroke(); }
  },
  panel(g, s, c) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    const grd = g.createLinearGradient(0, 0, s, s); grd.addColorStop(0, 'rgba(255,255,255,0.08)'); grd.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    g.strokeStyle = shade(c, 0.7); g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4);
    g.strokeStyle = shade(c, 0.85); g.lineWidth = 2; g.strokeRect(s * 0.1, s * 0.1, s * 0.8, s * 0.8);
    g.fillStyle = shade(c, 0.6);
    for (const [x, y] of [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  },
  grate(g, s, c) {
    g.fillStyle = shade(c, 0.4); g.fillRect(0, 0, s, s);
    g.fillStyle = hex(c);
    const n = 16, w = s / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g.fillRect(i * w + 1, j * w + 1, w - 5, w - 5);
  },
  // building facade: one tile = 2 storeys x 3 window bays (tile is 6 m, so 3 m floors and 2 m bays)
  windows(g, s, c, o) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    speckle(g, s, c, 0.06, 1800, 2);
    const fh = s / 2, bw = s / 3;
    for (let f = 0; f < 2; f++) {
      const y0 = f * fh;
      // spandrel band + panel joints
      g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, y0 + fh * 0.8, s, fh * 0.2);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y0 + fh * 0.8, s, 1.2);
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, y0 + fh * 0.8 + 1.5, s, 1);
      for (let i = 0; i < 3; i++) {
        const x = i * bw, wx = x + bw * 0.16, ww = bw * 0.68, wy = y0 + fh * 0.12, wh = fh * 0.58;
        // recess shadow / reveal
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 5);
        const lit = rnd() < (o.lit || 0.25), blinds = !lit && rnd() < 0.3;
        if (lit) {
          const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, '#fff4d8'); gr.addColorStop(0.5, '#f0c880'); gr.addColorStop(1, '#8a6a48');
          g.fillStyle = gr;
        } else {
          // glass reflects the sky: bright at the top, darker towards the bottom
          const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, '#9fb8d0'); gr.addColorStop(0.45, '#4a6078'); gr.addColorStop(1, '#1e2a38');
          g.fillStyle = gr;
        }
        g.fillRect(wx, wy, ww, wh);
        if (blinds) { g.fillStyle = 'rgba(220,210,190,0.85)'; const bh = wh * (0.3 + rnd() * 0.6); g.fillRect(wx, wy, ww, bh); g.fillStyle = 'rgba(0,0,0,0.12)'; for (let yy = wy; yy < wy + bh; yy += 3) g.fillRect(wx, yy, ww, 1); }
        // diagonal reflection streak
        g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip();
        g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(wx + ww * 0.1, wy + wh); g.lineTo(wx + ww * 0.45, wy); g.lineTo(wx + ww * 0.62, wy); g.lineTo(wx + ww * 0.27, wy + wh); g.fill();
        g.restore();
        // frame + mullion + transom
        g.strokeStyle = '#3a3d42'; g.lineWidth = 2.2; g.strokeRect(wx, wy, ww, wh);
        g.fillStyle = '#3a3d42'; g.fillRect(wx + ww / 2 - 1, wy, 2, wh); g.fillRect(wx, wy + wh * 0.28, ww, 1.6);
        // sill with drip shadow
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(wx - 4, wy + wh + 2, ww + 8, 3);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(wx - 4, wy + wh + 5, ww + 8, 3);
        // rain streaks under the sill
        g.fillStyle = 'rgba(0,0,0,0.05)'; for (let k = 0; k < 4; k++) g.fillRect(wx + rnd() * ww, wy + wh + 8, 1.5, fh * 0.12 * rnd());
      }
      // vertical panel joints between bays
      g.fillStyle = 'rgba(0,0,0,0.14)'; for (let i = 0; i <= 3; i++) g.fillRect(i * bw - 0.6, y0, 1.2, fh);
    }
  },
  stripes(g, s, c, o) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    g.fillStyle = hex(o.c2 || 0x111111);
    for (let i = -s; i < s * 2; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 0); g.lineTo(i + 32 - s, s); g.lineTo(i - s, s); g.fill(); }
  },
  sand(g, s, c) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    speckle(g, s, c, 0.08, 8000, 1.5);
    g.strokeStyle = shade(c, 0.88); g.globalAlpha = 0.5; g.lineWidth = 2;
    for (let i = 0; i < 10; i++) { g.beginPath(); const y = rnd() * s; g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + 10, s * 0.6, y - 10, s, y); g.stroke(); }
    g.globalAlpha = 1;
  },
  grass(g, s, c) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    for (let i = 0; i < 6000; i++) { g.fillStyle = shade(c, 0.75 + rnd() * 0.5); g.fillRect(rnd() * s, rnd() * s, 1.5, 3 + rnd() * 3); }
  },
  sandbag(g, s, c) {
    g.fillStyle = shade(c, 0.6); g.fillRect(0, 0, s, s);
    const rows = 4, h = s / rows, w = s / 2;
    for (let r = 0; r < rows; r++) for (let k = -1; k < 3; k++) {
      const x = k * w + (r % 2 ? w / 2 : 0);
      g.fillStyle = shade(c, 0.9 + rnd() * 0.2);
      g.beginPath(); g.roundRect(x + 3, r * h + 3, w - 6, h - 6, 14); g.fill();
    }
    speckle(g, s, c, 0.1, 2000, 2);
  },
  fence(g, s, c) {
    const n = 8, w = s / n;
    for (let i = 0; i < n; i++) { g.fillStyle = shade(c, 0.85 + rnd() * 0.25); g.fillRect(i * w, 0, w - 3, s); g.fillStyle = shade(c, 0.5); g.fillRect(i * w + w - 3, 0, 3, s); }
    g.fillStyle = shade(c, 0.7); g.fillRect(0, s * 0.2, s, 10); g.fillRect(0, s * 0.75, s, 10);
  },
  rack(g, s, c) {
    g.fillStyle = shade(c, 0.35); g.fillRect(0, 0, s, s);
    const levels = 4, h = s / levels;
    for (let l = 0; l < levels; l++) {
      g.fillStyle = hex(0xe07a1f); g.fillRect(0, l * h, s, 8);
      for (let k = 0; k < 4; k++) { g.fillStyle = shade(0xb08850, 0.8 + rnd() * 0.4); const bw = 30 + rnd() * 20, bh = 20 + rnd() * (h - 34); g.fillRect(k * 64 + 6, l * h + h - bh, bw, bh); }
    }
    g.fillStyle = hex(0x2d5d9a); g.fillRect(0, 0, 8, s); g.fillRect(s - 8, 0, 8, s);
  },
  server(g, s, c) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    for (let y = 8; y < s; y += 16) {
      g.fillStyle = shade(c, 1.5); g.fillRect(8, y, s - 16, 10);
      for (let k = 0; k < 6; k++) { g.fillStyle = rnd() < 0.5 ? '#38ff9c' : (rnd() < 0.5 ? '#29d8ff' : '#ff3d6e'); g.fillRect(14 + k * 8, y + 3, 4, 4); }
    }
  },
  helipad(g, s) {
    g.fillStyle = '#4a4d52'; g.fillRect(0, 0, s, s); speckle(g, s, 0x4a4d52, 0.12, 6000, 2);
    g.strokeStyle = '#f2c230'; g.lineWidth = s * 0.03; g.beginPath(); g.arc(s / 2, s / 2, s * 0.36, 0, 7); g.stroke();
    g.fillStyle = '#ffffff'; const u = s * 0.05;
    g.fillRect(s / 2 - u * 3, s / 2 - u * 4, u * 1.4, u * 8); g.fillRect(s / 2 + u * 1.6, s / 2 - u * 4, u * 1.4, u * 8); g.fillRect(s / 2 - u * 3, s / 2 - u * 0.7, u * 6, u * 1.4);
  },
  billboard(g, s) {
    const grd = g.createLinearGradient(0, 0, s, s); grd.addColorStop(0, '#ff3d8b'); grd.addColorStop(1, '#3d7bff');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff'; g.font = `bold ${s * 0.16}px sans-serif`; g.textAlign = 'center'; g.fillText('ARENA', s / 2, s * 0.45);
    g.font = `${s * 0.07}px sans-serif`; g.fillText('DROP IN. FRAG OUT.', s / 2, s * 0.6);
  },
  camo(g, s, c, o) {
    g.fillStyle = hex(c); g.fillRect(0, 0, s, s);
    const cols = o.cols || [0x2b3020, 0x6b6a40, 0x3a4a28];
    for (let i = 0; i < 60; i++) { g.fillStyle = hex(cols[i % cols.length]); g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 10 + rnd() * 30, 6 + rnd() * 18, rnd() * 3, 0, 7); g.fill(); }
  },
};

// Texture quality: resolution of generated surfaces and anisotropic filtering (set from the renderer)
let TEX_RES = 1024, MAX_ANISO = 8, DETAIL_MAPS = true;
export function setTextureQuality(quality, maxAniso) {
  const res = quality === 'ultra' ? 1024 : quality === 'low' || quality === 'medium' ? 256 : 512, det = quality !== 'low';
  if (res !== TEX_RES || det !== DETAIL_MAPS) clearMaterialCache();
  TEX_RES = res; DETAIL_MAPS = det;
  MAX_ANISO = Math.max(1, Math.min(16, maxAniso || 8));
}

// relief strength of the derived normal map per pattern (0 = flat)
const RELIEF = {
  concrete: 2.2, asphalt: 2.6, brick: 3.8, planks: 3.5, crate: 3.5, corrugated: 7, tiles: 3.5, panel: 3.5, grate: 7,
  windows: 2.5, stripes: 0.6, sand: 2.4, grass: 3, sandbag: 5, fence: 3.5, rack: 2.5, server: 2.5, helipad: 1.2,
  billboard: 0, camo: 0.6, noise: 1.6,
};

// paint a pattern at TEX_RES (painters are written for a 256 base canvas), plus fine grain and weathering
function paintCanvas(pattern, color, opts) {
  const base = opts.size || 256;
  const res = Math.min(MOBILE ? 512 : 1024, Math.round(base * TEX_RES / 256));
  seed = 1000 + (color % 9973);
  const [c, g] = canvas(res);
  g.save(); g.scale(res / base, res / base);
  (PAINTERS[pattern] || PAINTERS.noise)(g, base, color, opts);
  g.restore();
  if (pattern !== 'billboard' && pattern !== 'server') {
    // large soft weathering blotches (dirt, sun bleaching)
    for (let i = 0; i < 18; i++) {
      const x = rnd() * res, y = rnd() * res, r = res * (0.05 + rnd() * 0.16);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const dark = rnd() < 0.65;
      grd.addColorStop(0, dark ? 'rgba(30,24,18,0.055)' : 'rgba(255,250,240,0.04)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      for (const ox of [-res, 0, res]) for (const oy of [-res, 0, res]) { g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
    }
    // per-pixel grain
    const img = g.getImageData(0, 0, res, res), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = 1 + (rnd() - 0.5) * 0.07;
      d[i] = Math.min(255, d[i] * n); d[i + 1] = Math.min(255, d[i + 1] * n); d[i + 2] = Math.min(255, d[i + 2] * n);
    }
    g.putImageData(img, 0, 0);
  }
  return c;
}

// derive a tangent-space normal map and a roughness map from the painted luminance
function deriveMaps(c, strength, roughBase) {
  const res = c.width;
  const src = c.getContext('2d').getImageData(0, 0, res, res).data;
  const N = res * res;
  let L = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
  // soften the height field a little so grain does not become noise
  const H = new Float32Array(N);
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) {
    let a = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += L[((y + dy + res) % res) * res + ((x + dx + res) % res)];
    H[y * res + x] = a / 9;
  }
  let mean = 0; for (let i = 0; i < N; i++) mean += H[i]; mean /= N;
  const nc = document.createElement('canvas'); nc.width = nc.height = res;
  const rc = document.createElement('canvas'); rc.width = rc.height = res;
  const nImg = nc.getContext('2d').createImageData(res, res), rImg = rc.getContext('2d').createImageData(res, res);
  const nd = nImg.data, rd = rImg.data;
  const k = strength * res / 256;
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) {
    const i = y * res + x;
    const l = H[y * res + (x + res - 1) % res], r = H[y * res + (x + 1) % res];
    const u = H[((y + res - 1) % res) * res + x], dn = H[((y + 1) % res) * res + x];
    let nx = -(r - l) * k, ny = -(u - dn) * k, nz = 1;
    const il = 1 / Math.hypot(nx, ny, nz);
    nd[i * 4] = (nx * il * 0.5 + 0.5) * 255; nd[i * 4 + 1] = (ny * il * 0.5 + 0.5) * 255; nd[i * 4 + 2] = (nz * il * 0.5 + 0.5) * 255; nd[i * 4 + 3] = 255;
    // darker (dirtier / recessed) areas are rougher, bright worn areas a bit smoother
    const rough = Math.max(0.04, Math.min(1, roughBase + (mean - L[i]) * 0.55));
    rd[i * 4] = rd[i * 4 + 1] = rd[i * 4 + 2] = rough * 255; rd[i * 4 + 3] = 255;
  }
  nc.getContext('2d').putImageData(nImg, 0, 0); rc.getContext('2d').putImageData(rImg, 0, 0);
  return [nc, rc];
}

function toTexture(c, srgb) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = MAX_ANISO;
  return t;
}

const texCache = new Map();
export function makeTexture(pattern, color, opts = {}) {
  const key = pattern + color + JSON.stringify(opts) + TEX_RES;
  if (texCache.has(key)) return texCache.get(key);
  const t = toTexture(paintCanvas(pattern, color, opts), true);
  texCache.set(key, t);
  return t;
}

// colour + normal + roughness maps for a world surface
const surfCache = new Map();
export function makeSurface(pattern, color, opts = {}, roughness = 0.8) {
  const key = pattern + color + JSON.stringify(opts) + TEX_RES + DETAIL_MAPS + roughness;
  if (surfCache.has(key)) return surfCache.get(key);
  const c = paintCanvas(pattern, color, opts);
  const out = { map: toTexture(c, true) };
  const relief = RELIEF[pattern] ?? 1.5;
  if (DETAIL_MAPS) {
    const [nc, rc] = deriveMaps(c, relief, roughness);
    if (relief > 0) out.normalMap = toTexture(nc, false);
    out.roughnessMap = toTexture(rc, false);
  }
  surfCache.set(key, out);
  return out;
}

// key: [pattern, color, tile (m), roughness, metalness, extra]
const DEFS = {
  concrete: ['concrete', 0xa9a7a2, 3, 0.9, 0], concreteFloor: ['concrete', 0x8e8c88, 4, 0.85, 0],
  asphalt: ['asphalt', 0x3a3c40, 4, 0.95, 0], sidewalk: ['tiles', 0xb4b0a6, 2, 0.9, 0, { n: 2 }],
  paint: ['noise', 0xf0f0e8, 1, 0.8, 0], paintYellow: ['stripes', 0xf2c230, 1.5, 0.7, 0],
  brick: ['brick', 0x9a8f86, 2.4, 0.9, 0], brickRed: ['brick', 0xa4523c, 2.4, 0.9, 0],
  plaster: ['concrete', 0xe0d8c8, 3, 0.9, 0], plasterBlue: ['concrete', 0x8fb4d6, 3, 0.9, 0],
  plasterYellow: ['concrete', 0xe8c77a, 3, 0.9, 0], plasterWhite: ['concrete', 0xe8e6e0, 3, 0.9, 0],
  wood: ['planks', 0xa77a4c, 2, 0.8, 0], woodDark: ['planks', 0x6a4a30, 2, 0.8, 0],
  crate: ['crate', 0xb58a52, 1.2, 0.8, 0], pallet: ['planks', 0x9a7a52, 1, 0.85, 0],
  metal: ['panel', 0x8f9499, 2, 0.5, 0.35], metalDark: ['noise', 0x3c4046, 2, 0.6, 0.4], metalWall: ['corrugated', 0x6d7a86, 3, 0.7, 0.2],
  containerR: ['corrugated', 0xb2392c, 2.6, 0.7, 0.2], containerB: ['corrugated', 0x2d6aa8, 2.6, 0.7, 0.2],
  containerY: ['corrugated', 0xd9a425, 2.6, 0.7, 0.2], containerG: ['corrugated', 0x3f7d4a, 2.6, 0.7, 0.2],
  sand: ['sand', 0xd8b98a, 6, 1, 0], adobe: ['concrete', 0xc99a6a, 3, 0.95, 0], rock: ['concrete', 0x9a7c5c, 5, 1, 0],
  dune: ['sand', 0xd8b98a, 8, 1, 0], hill: ['grass', 0x557040, 8, 1, 0], cliff: ['concrete', 0x9a7c5c, 6, 1, 0],
  sandbag: ['sandbag', 0xb59f78, 1.2, 1, 0], canvas: ['noise', 0xc2b28a, 2, 1, 0],
  tile: ['tiles', 0xd6d2ca, 2, 0.6, 0], floorTile: ['tiles', 0x9aa3ad, 4, 0.55, 0.1, { n: 4, line: 0.7 }],
  panel: ['panel', 0xd8dde3, 2.4, 0.45, 0.15], darkpanel: ['panel', 0x2a303a, 2.4, 0.45, 0.3], techCrate: ['panel', 0x3a4250, 1.2, 0.5, 0.3],
  server: ['server', 0x1b1f26, 2.4, 0.4, 0.3],
  grass: ['grass', 0x6a8c48, 4, 1, 0], grassDark: ['grass', 0x557040, 8, 1, 0], planter: ['planks', 0x6a4a30, 1.5, 0.9, 0],
  roof: ['concrete', 0x5a5c60, 4, 0.95, 0], trim: ['concrete', 0xcfccc4, 2, 0.8, 0],
  barrier: ['stripes', 0xd8d6d0, 2, 0.8, 0, { c2: 0xc23b2c }], fence: ['fence', 0xc8b49a, 2, 0.9, 0],
  rack: ['rack', 0x333333, 4.5, 0.8, 0.1], grate: ['grate', 0x6f757c, 1.5, 0.6, 0.4], railing: ['noise', 0xd9a425, 1, 0.5, 0.3],
  facade: ['windows', 0x8a8f98, 6, 0.8, 0.1, { lit: 0.25 }], facadeB: ['windows', 0x6d6258, 5, 0.8, 0.1, { lit: 0.35 }],
  helipad: ['helipad', 0x4a4d52, 16, 0.9, 0, { size: 512, offset: true }],
  billboard: ['billboard', 0xffffff, 16, 0.6, 0, { size: 512, emissive: 0.8 }],
  busBody: ['noise', 0xe8b020, 3, 0.6, 0.2], tire: ['noise', 0x1b1b1b, 1, 0.9, 0],
  carRed: ['noise', 0xc0302a, 3, 0.35, 0.4], carBlue: ['noise', 0x2c5ea8, 3, 0.35, 0.4], carWhite: ['noise', 0xe6e6e6, 3, 0.35, 0.3], carYellow: ['noise', 0xe0b42c, 3, 0.35, 0.4],
  glassDark: ['noise', 0x1c2836, 2, 0.1, 0.6],
  // emissive / special
  neonC: ['flat', 0x29f0ff], neonP: ['flat', 0xff3ddc], neonO: ['flat', 0xff9a2a], lamp: ['flat', 0xfff2d0], skylight: ['flat', 0xdfefff],
  glassRail: ['glass', 0x8fd8ff],
};

const matCache = new Map();
export function clearMaterialCache() {
  // free the GPU copies too: otherwise every quality change leaves a full set of textures behind
  for (const m of matCache.values()) {
    for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[k] && !m[k].userData?.shared) m[k].dispose();
    m.dispose();
  }
  matCache.clear();
}
export function getMaterial(key, quality = 'high') {
  if (matCache.has(key)) return matCache.get(key);
  const d = DEFS[key] || DEFS.concrete;
  let m;
  if (d[0] === 'flat') m = new THREE.MeshBasicMaterial({ color: d[1], toneMapped: false });
  else if (d[0] === 'glass') m = new THREE.MeshStandardMaterial({ color: d[1], transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2, depthWrite: false });
  else {
    const extra = d[5] || {};
    const surf = makeSurface(d[0], d[1], extra, d[3]);
    const map = surf.map;
    m = new THREE.MeshStandardMaterial({ map, roughness: surf.roughnessMap ? 1 : d[3], metalness: d[4], vertexColors: true });
    if (surf.normalMap) { m.normalMap = surf.normalMap; m.normalScale.set(1, 1); }
    if (surf.roughnessMap) m.roughnessMap = surf.roughnessMap;
    if (extra.emissive) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = map; m.emissiveIntensity = extra.emissive; }
  }
  m.userData.tile = d[2] || 1;
  m.userData.offset = !!(d[5] && d[5].offset);
  matCache.set(key, m);
  return m;
}

export function materialTile(key) { const d = DEFS[key]; return d ? (d[2] || 1) : 3; }
export function materialOffset(key) { const d = DEFS[key]; return !!(d && d[5] && d[5].offset); }

// Surface category for impact effects/sounds
export function surfaceKind(mat) {
  if (/metal|container|grate|rail|server|techCrate|car|bus|darkpanel|panel/.test(mat)) return 'metal';
  if (/wood|crate|pallet|fence|planter/.test(mat)) return 'wood';
  if (/sand|grass|sandbag|rock|adobe|dune|hill|cliff/.test(mat)) return 'dirt';
  return 'concrete';
}
