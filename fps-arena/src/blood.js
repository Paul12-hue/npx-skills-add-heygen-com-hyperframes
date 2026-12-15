// Blood surfaces, generated once: wall sprays with teardrop drops, floor splats with crown spikes, pools,
// drips that run down walls and wounds on clothing. Each is painted as a thickness field and then coloured
// like real blood (thin films bright red and see-through, thick parts nearly black-red, a darker dried rim)
// with a normal map from the thickness, so the wet surface catches highlights.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// separable box blur (3 passes ~ gaussian) on a float field
function blur(f, w, h, r) {
  const t = new Float32Array(f.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let acc = 0; const row = y * w;
      for (let x = -r; x <= r; x++) acc += f[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        t[row + x] = acc / (2 * r + 1);
        acc += f[row + Math.min(w - 1, x + r + 1)] - f[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        f[y * w + x] = acc / (2 * r + 1);
        acc += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x];
      }
    }
  }
  return f;
}

// paint(g, w, h, rnd) draws the shape in white; returns { map, normalMap }
function bake(w, h, seed, paint, opt = {}) {
  const rnd = rng(seed);
  const mc = document.createElement('canvas'); mc.width = w; mc.height = h;
  const mg = mc.getContext('2d', { willReadFrequently: true });
  mg.fillStyle = '#fff'; mg.strokeStyle = '#fff'; mg.lineCap = 'round';
  paint(mg, w, h, rnd);
  const src = mg.getImageData(0, 0, w, h).data;
  const mask = new Float32Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = src[i * 4 + 3] / 255;
  const thick = blur(Float32Array.from(mask), w, h, opt.blur ?? 3);
  // colour
  const cc = document.createElement('canvas'); cc.width = w; cc.height = h;
  const cg = cc.getContext('2d');
  const img = cg.createImageData(w, h), d = img.data;
  const dark = opt.dark ?? 0;
  for (let i = 0; i < mask.length; i++) {
    const m = mask[i];
    if (m <= 0.01) { d[i * 4 + 3] = 0; continue; }
    const t = Math.min(1, thick[i] * 1.25);
    const rim = Math.max(0, 1 - Math.abs(t - 0.3) / 0.18) * 0.35; // dried, darker edge ring
    const k = Math.min(1, t * 0.9 + rim + dark);
    const n = 0.92 + rnd() * 0.08;
    d[i * 4] = (150 - 100 * k) * n; d[i * 4 + 1] = (14 - 10 * k) * n; d[i * 4 + 2] = (12 - 8 * k) * n;
    d[i * 4 + 3] = Math.min(255, m * (150 + 105 * Math.min(1, t * 1.6)));
  }
  cg.putImageData(img, 0, 0);
  // normals from thickness
  const nc = document.createElement('canvas'); nc.width = w; nc.height = h;
  const ng = nc.getContext('2d');
  const nimg = ng.createImageData(w, h), nd = nimg.data;
  const H = (x, y) => thick[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  const st = opt.relief ?? 5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * st, dy = (H(x, y + 1) - H(x, y - 1)) * st;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    nd[i] = (-dx / l * 0.5 + 0.5) * 255; nd[i + 1] = (dy / l * 0.5 + 0.5) * 255; nd[i + 2] = (1 / l * 0.5 + 0.5) * 255; nd[i + 3] = 255;
  }
  ng.putImageData(nimg, 0, 0);
  const map = new THREE.CanvasTexture(cc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const normalMap = new THREE.CanvasTexture(nc);
  return { map, normalMap };
}

const ell = (g, x, y, rx, ry, rot) => { g.beginPath(); g.ellipse(x, y, Math.max(0.4, rx), Math.max(0.4, ry), rot, 0, 6.2832); g.fill(); };
// blob with a wobbly outline
function blob(g, x, y, r, rnd, wob = 0.25) {
  g.beginPath();
  const n = 18, ph = rnd() * 6;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 6.2832, rr = r * (1 + Math.sin(a * 3 + ph) * wob * 0.5 + (rnd() - 0.5) * wob);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.fill();
}
// a drop flying along angle a: round head, tapering tail pointing the way it travelled
function teardrop(g, x, y, r, a, len) {
  g.beginPath();
  const ca = Math.cos(a), sa = Math.sin(a);
  g.ellipse(x, y, r * 1.25, r, a, 0, 6.2832); g.fill();
  g.beginPath();
  g.moveTo(x - sa * r * 0.8, y + ca * r * 0.8);
  g.quadraticCurveTo(x + ca * len * 0.6, y + sa * len * 0.6, x + ca * len, y + sa * len);
  g.quadraticCurveTo(x + ca * len * 0.6, y + sa * len * 0.6, x + sa * r * 0.8, y - ca * r * 0.8);
  g.fill();
}

const SPRAY = (g, w, h, rnd) => {
  // impact cluster on the left, drops flung to the right, smaller and more stretched with distance
  const cx = w * 0.18, cy = h * 0.5;
  for (let i = 0; i < 7; i++) blob(g, cx + (rnd() - 0.3) * w * 0.12, cy + (rnd() - 0.5) * h * 0.18, w * (0.03 + rnd() * 0.045), rnd, 0.4);
  for (let i = 0; i < 120; i++) {
    const sp = (rnd() - 0.5) * (0.5 + rnd() * 0.7), dist = Math.pow(rnd(), 0.75) * w * 0.78;
    const x = cx + Math.cos(sp) * dist, y = cy + Math.sin(sp) * dist;
    const r = Math.max(0.7, (w * 0.016) * (1 - dist / (w * 0.9)) * (0.4 + rnd() * 1.1));
    if (rnd() < 0.55) teardrop(g, x, y, r, sp, r * (2 + dist / (w * 0.12)));
    else ell(g, x, y, r, r * (0.8 + rnd() * 0.3), rnd() * 3);
  }
  // fine mist speckle
  for (let i = 0; i < 260; i++) {
    const sp = (rnd() - 0.5) * 1.6, dist = rnd() * w * 0.6;
    ell(g, cx + Math.cos(sp) * dist, cy + Math.sin(sp) * dist, 0.5 + rnd() * 0.8, 0.5 + rnd() * 0.8, 0);
  }
};
const SPLAT = (g, w, h, rnd) => {
  const cx = w / 2, cy = h / 2;
  blob(g, cx, cy, w * (0.13 + rnd() * 0.05), rnd, 0.45);
  for (let i = 0; i < 5; i++) blob(g, cx + (rnd() - 0.5) * w * 0.2, cy + (rnd() - 0.5) * h * 0.2, w * (0.04 + rnd() * 0.05), rnd, 0.4);
  // crown spikes ending in droplets
  const n = 9 + (rnd() * 9 | 0);
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.2832, l = w * (0.16 + rnd() * 0.22), r = w * (0.006 + rnd() * 0.01);
    g.lineWidth = r * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * w * 0.08, cy + Math.sin(a) * w * 0.08);
    g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke();
    ell(g, cx + Math.cos(a) * l, cy + Math.sin(a) * l, r * 1.8, r * 1.6, a);
  }
  for (let i = 0; i < 50; i++) { const a = rnd() * 6.28, dd = w * (0.2 + rnd() * 0.28); ell(g, cx + Math.cos(a) * dd, cy + Math.sin(a) * dd, 0.6 + rnd() * 2.2, 0.6 + rnd() * 2, a); }
};
const POOL = (g, w, h, rnd) => {
  const cx = w / 2, cy = h / 2;
  blob(g, cx, cy, w * 0.3, rnd, 0.3);
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, dd = w * (0.12 + rnd() * 0.16); blob(g, cx + Math.cos(a) * dd, cy + Math.sin(a) * dd, w * (0.08 + rnd() * 0.1), rnd, 0.3); }
};
// vertical run: starts at the top, wavers, thins and ends in a bead
const RUN = (g, w, h, rnd) => {
  let x = w / 2, r = w * 0.2;
  g.beginPath(); g.ellipse(x, h * 0.03, r * 1.4, r * 1.2, 0, 0, 6.28); g.fill();
  for (let y = 0; y < h * 0.9; y += 2) {
    x += (rnd() - 0.5) * 0.8; x = Math.max(w * 0.3, Math.min(w * 0.7, x));
    r = w * (0.2 - 0.08 * (y / h)) * (0.9 + rnd() * 0.2);
    ell(g, x, y, r, 2.5, 0);
  }
  ell(g, x, h * 0.9, w * 0.24, w * 0.3, 0);
};
// entry wound on cloth: dark hole, soaked fabric around it, a short run downward (texture top = up)
const WOUND = (g, w, h, rnd) => {
  const cx = w / 2, cy = h * 0.42;
  g.globalAlpha = 0.55; blob(g, cx, cy + h * 0.04, w * 0.3, rnd, 0.5);
  g.globalAlpha = 0.8; blob(g, cx, cy, w * 0.17, rnd, 0.4);
  g.globalAlpha = 1; ell(g, cx, cy, w * 0.07, w * 0.065, 0);
  g.lineWidth = w * 0.05; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + (rnd() - 0.5) * w * 0.1, cy + h * 0.25, cx + (rnd() - 0.5) * w * 0.08, cy + h * 0.45); g.stroke();
};

let BT = null;
export function bloodTextures() {
  if (BT) return BT;
  BT = {
    spray: [11, 12, 13].map((s) => bake(256, 256, s, SPRAY, { blur: 2, relief: 4 })),
    splat: [21, 22, 23].map((s) => bake(256, 256, s, SPLAT, { blur: 3, relief: 5 })),
    pool: [bake(256, 256, 31, POOL, { blur: 6, relief: 7, dark: 0.15 })],
    run: [bake(32, 256, 41, RUN, { blur: 2, relief: 4 }), bake(32, 256, 42, RUN, { blur: 2, relief: 4 })],
    wound: [bake(128, 128, 51, WOUND, { blur: 2, relief: 3, dark: 0.25 })],
  };
  return BT;
}

// wet blood: lit by the scene, glossy, bumpy at the edges; drawn over the surface it lies on
export function bloodMaterial(t, offset = -5) {
  return new THREE.MeshStandardMaterial({
    map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.14, metalness: 0,
    envMapIntensity: 1.4, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset,
  });
}
