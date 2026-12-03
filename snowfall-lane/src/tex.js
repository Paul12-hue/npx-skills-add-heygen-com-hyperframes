// Painted textures, generated at load with brush strokes (gouache-like).
import * as THREE from '../vendor/three.module.min.js';

const cache = new Map();
export function canvasTex(key, w, h, draw, opt = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = opt.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.colorSpace = opt.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  cache.set(key, t);
  return t;
}

// Strokes that wrap around the edges so the texture tiles without seams.
function strokes(g, w, h, base, n, opt = {}) {
  const r = rng(opt.seed || 1);
  const v = opt.var ?? 0.16, len = opt.len ?? 18;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h;
    const col = opt.cols ? opt.cols[(r() * opt.cols.length) | 0] : shade(base, (r() - 0.5) * 2 * v);
    const a = (opt.dir ?? 0) + (r() - 0.5) * (opt.spread ?? 0.6);
    const l = len * (0.5 + r());
    const lw = (opt.lw ?? 3) * (0.5 + r());
    const al = (opt.alpha ?? 0.35) * (0.6 + r() * 0.6);
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const x0 = x + ox, y0 = y + oy;
      if (x0 + l < -10 || x0 - l > w + 10 || y0 + l < -10 || y0 - l > h + 10) continue;
      g.strokeStyle = col; g.globalAlpha = al; g.lineWidth = lw;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y0 + Math.sin(a) * l * 0.5, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); g.stroke();
    }
  }
  g.globalAlpha = 1;
}
function wash(g, w, h, base, seed) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  // soft blotches like watery gouache
  const r = rng(seed);
  for (let i = 0; i < 30; i++) {
    const x = r() * w, y = r() * h, rad = 30 + r() * 90;
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      const c = shade(base, (r() - 0.5) * 0.25);
      gr.addColorStop(0, c.replace('rgb', 'rgba').replace(')', ',0.35)')); gr.addColorStop(1, c.replace('rgb', 'rgba').replace(')', ',0)'));
      g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
}
function edgeLines(g, pts, col = '#2a2030', lw = 2, a = 0.55) {
  g.save(); g.strokeStyle = col; g.lineWidth = lw; g.globalAlpha = a; g.lineCap = 'round';
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); g.restore();
}

export const T = {
  plaster(col, seed = 1) {
    return canvasTex('plaster' + col + seed, 512, 512, (g, w, h) => {
      wash(g, w, h, col, seed); strokes(g, w, h, col, 900, { seed, dir: 0.3, spread: 1.2, len: 22, lw: 4, alpha: 0.3 });
      const r = rng(seed + 9);
      for (let i = 0; i < 6; i++) { // patches where the plaster fell off, showing stones
        const x = r() * w, y = r() * h;
        for (let k = 0; k < 5; k++) { g.fillStyle = shade(col, -0.25 - r() * 0.1); g.globalAlpha = 0.6; g.beginPath(); g.ellipse(x + (k % 3) * 14, y + Math.floor(k / 3) * 10, 7, 5, 0, 0, 7); g.fill(); g.globalAlpha = 0.5; g.strokeStyle = '#2a2030'; g.lineWidth = 1.2; g.stroke(); }
        g.globalAlpha = 1;
      }
      for (let i = 0; i < 4; i++) { const x = r() * w, y = r() * h; edgeLines(g, [[x, y], [x + 8, y + 16], [x + 3, y + 30], [x + 12, y + 44]], '#2a2030', 1.2, 0.35); }
    });
  },
  stone(col, seed = 2) {
    return canvasTex('stone' + col + seed, 512, 512, (g, w, h) => {
      wash(g, w, h, shade(col, -0.2), seed);
      const r = rng(seed);
      for (let row = 0, y = 0; y < h; row++) {
        const sh = 34 + r() * 14; let x = -r() * 40;
        while (x < w) {
          const sw = 46 + r() * 50;
          const c = shade(col, (r() - 0.5) * 0.35);
          for (const ox of [-w, 0, w]) {
            g.fillStyle = c; g.beginPath(); g.ellipse(x + ox + sw / 2, y + sh / 2, sw / 2 - 2, sh / 2 - 2, (r() - 0.5) * 0.1, 0, 7); g.fill();
            g.strokeStyle = '#2a2030'; g.globalAlpha = 0.5; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1;
            g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.ellipse(x + ox + sw / 2 - 4, y + sh / 2 - 5, sw / 3, sh / 5, 0, 0, 7); g.fill();
          }
          x += sw + 2;
        }
        y += sh + 2;
        if (y > h - 20) break;
      }
      strokes(g, w, h, col, 500, { seed: seed + 3, len: 10, lw: 3, alpha: 0.2 });
    });
  },
  brick(col, seed = 3) {
    return canvasTex('brick' + col + seed, 512, 512, (g, w, h) => {
      wash(g, w, h, col, seed); strokes(g, w, h, col, 700, { seed, len: 14, lw: 4, alpha: 0.3 });
      const r = rng(seed);
      g.strokeStyle = '#3a2028'; g.lineWidth = 1.6;
      for (let y = 0, row = 0; y < h; y += 32, row++) {
        g.globalAlpha = 0.45; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        for (let x = (row % 2) * 32; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); if (r() < 0.3) { g.fillStyle = shade(col, (r() - 0.5) * 0.4); g.globalAlpha = 0.5; g.fillRect(x + 2, y + 2, 60, 28); } }
      }
      g.globalAlpha = 1;
    });
  },
  planks(col, seed = 4, vertical = true) {
    return canvasTex('planks' + col + seed + vertical, 512, 512, (g, w, h) => {
      g.save(); if (!vertical) { g.translate(w, 0); g.rotate(Math.PI / 2); }
      wash(g, w, h, col, seed);
      strokes(g, w, h, col, 900, { seed, dir: Math.PI / 2, spread: 0.08, len: 50, lw: 2.5, alpha: 0.35 });
      const r = rng(seed);
      for (let x = 0; x < w; x += 64) { edgeLines(g, [[x, 0], [x + 1, h]], '#2a1e20', 2.4, 0.6); g.fillStyle = 'rgba(255,240,220,0.12)'; g.fillRect(x + 3, 0, 4, h); if (r() < 0.6) { g.fillStyle = 'rgba(40,25,20,0.4)'; g.beginPath(); g.ellipse(x + 20 + r() * 24, r() * h, 4, 9, 0, 0, 7); g.fill(); } }
      g.restore();
    });
  },
  wood(col, seed = 5) { return T.planks(col, seed, false); },
  roofSnow(seed = 6, melt = 0) {
    return canvasTex('roofsnow' + seed + melt, 512, 512, (g, w, h) => {
      wash(g, w, h, '#dfe2f4', seed);
      strokes(g, w, h, '#dfe2f4', 1100, { seed, dir: 0, spread: 0.25, len: 40, lw: 5, alpha: 0.35, cols: ['#f6f6ff', '#c9cdea', '#b8bde2', '#eef0fb'] });
      const r = rng(seed + 1);
      for (let i = 0; i < melt * 10; i++) { // wet patches where tiles show through
        const x = r() * w, y = r() * h, rw = 30 + r() * 50;
        g.fillStyle = 'rgba(80,60,80,0.55)'; g.beginPath(); g.ellipse(x, y, rw, 8 + r() * 6, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(40,25,40,0.5)'; g.lineWidth = 1.5; for (let k = -rw + 6; k < rw - 4; k += 12) { g.beginPath(); g.moveTo(x + k, y - 6); g.lineTo(x + k + 2, y + 6); g.stroke(); }
      }
    });
  },
  tiles(col, seed = 7) {
    return canvasTex('tiles' + col + seed, 256, 256, (g, w, h) => {
      wash(g, w, h, col, seed);
      for (let y = 0, row = 0; y < h; y += 22, row++) for (let x = (row % 2) * 16; x < w + 32; x += 32) { g.fillStyle = shade(col, ((x * 7 + y) % 5 - 2) * 0.05); g.beginPath(); g.arc(x, y + 14, 15, 0, Math.PI); g.fill(); g.strokeStyle = 'rgba(30,20,30,0.5)'; g.lineWidth = 1.5; g.stroke(); }
    });
  },
  snow(seed = 8) {
    return canvasTex('snow' + seed, 512, 512, (g, w, h) => {
      wash(g, w, h, '#e4e7f6', seed);
      strokes(g, w, h, '#e4e7f6', 900, { seed, dir: 0.1, spread: 0.6, len: 34, lw: 6, alpha: 0.22, cols: ['#ffffff', '#cdd2ee', '#d8dcf2', '#bfc5e8'] });
      const r = rng(seed + 2);
      for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(r() * w, r() * h, 1.5, 1.5); } // glitter
    });
  },
  bark(seed = 9) { return canvasTex('bark' + seed, 256, 256, (g, w, h) => { wash(g, w, h, '#4a3a3a', seed); strokes(g, w, h, '#4a3a3a', 500, { seed, dir: Math.PI / 2, spread: 0.15, len: 40, lw: 3, alpha: 0.5 }); }); },
  needles(col, seed = 10) { return canvasTex('needles' + col + seed, 256, 256, (g, w, h) => { wash(g, w, h, col, seed); strokes(g, w, h, col, 1400, { seed, dir: 1.2, spread: 1.4, len: 10, lw: 2, alpha: 0.55, var: 0.3 }); }); },
  wallpaper(col, motif, seed = 11) {
    return canvasTex('wp' + col + motif + seed, 256, 256, (g, w, h) => {
      wash(g, w, h, col, seed); strokes(g, w, h, col, 300, { seed, dir: Math.PI / 2, spread: 0.2, len: 30, lw: 3, alpha: 0.18 });
      g.fillStyle = motif; g.globalAlpha = 0.28;
      for (let y = 32; y < h + 32; y += 64) for (let x = ((y / 64) % 2) * 32; x < w + 32; x += 64) {
        g.beginPath(); g.ellipse(x, y, 5, 12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - 9, y + 5, 4, 7, -0.7, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + 9, y + 5, 4, 7, 0.7, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
    });
  },
  carpet(col, border, seed = 12) {
    return canvasTex('carpet' + col + border + seed, 512, 256, (g, w, h) => {
      wash(g, w, h, col, seed); strokes(g, w, h, col, 1200, { seed, len: 6, lw: 2, alpha: 0.35, spread: 6 });
      g.strokeStyle = border; g.lineWidth = 8; g.globalAlpha = 0.8; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 3; g.strokeRect(28, 28, w - 56, h - 56);
      g.globalAlpha = 0.4; for (let x = 60; x < w - 40; x += 50) { g.beginPath(); g.moveTo(x, h / 2 - 20); g.lineTo(x + 20, h / 2); g.lineTo(x, h / 2 + 20); g.lineTo(x - 20, h / 2); g.closePath(); g.stroke(); }
    }, { clamp: true });
  },
  flagstone(col, seed = 13) {
    return canvasTex('flag' + col + seed, 512, 512, (g, w, h) => {
      wash(g, w, h, shade(col, -0.3), seed);
      const r = rng(seed);
      for (let y = 0; y < h; y += 96) for (let x = (y / 96 % 2) * 60; x < w + 120; x += 120) for (const ox of [-w, 0]) {
        g.fillStyle = shade(col, (r() - 0.5) * 0.25); g.beginPath(); g.roundRect(x + ox + 3, y + 3, 114, 90, 10); g.fill(); g.strokeStyle = '#2a2026'; g.globalAlpha = 0.45; g.lineWidth = 2.4; g.stroke(); g.globalAlpha = 1;
      }
      strokes(g, w, h, col, 500, { seed, len: 16, lw: 4, alpha: 0.18 });
    });
  },
  cloth(col, seed = 14) { return canvasTex('cloth' + col + seed, 256, 256, (g, w, h) => { wash(g, w, h, col, seed); strokes(g, w, h, col, 600, { seed, dir: Math.PI / 2, spread: 0.3, len: 28, lw: 3, alpha: 0.3 }); }); },
  ice(seed = 15) {
    return canvasTex('ice' + seed, 512, 512, (g, w, h) => {
      wash(g, w, h, '#9fb0dc', seed); strokes(g, w, h, '#a8b8e2', 300, { seed, dir: 0.2, spread: 0.2, len: 80, lw: 2, alpha: 0.4, cols: ['#ffffff', '#7f90c8', '#c8d4f2'] });
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5; const r = rng(seed); for (let i = 0; i < 8; i++) { const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y - 40, w * 0.6, y + 40, w, y + (r() - 0.5) * 30); g.stroke(); } // skate marks
    });
  },
  // paper used by the post-process to give every frame a drawn-on-paper feel
  paper() {
    return canvasTex('paper', 512, 512, (g, w, h) => {
      const id = g.createImageData(w, h), r = rng(77);
      // fibrous paper: low-freq blotches + fine grain
      const low = new Float32Array(64 * 64); for (let i = 0; i < low.length; i++) low[i] = r();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const lx = x / 8, ly = y / 8, ix = lx | 0, iy = ly | 0, fx = lx - ix, fy = ly - iy;
        const s = (a, b) => low[(b & 63) * 64 + (a & 63)];
        const v = lerp(lerp(s(ix, iy), s(ix + 1, iy), fx), lerp(s(ix, iy + 1), s(ix + 1, iy + 1), fx), fy);
        const n = 0.5 + (v - 0.5) * 0.5 + (r() - 0.5) * 0.35;
        const i = (y * w + x) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = Math.round(clamp(n, 0, 1) * 255); id.data[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1;
      for (let i = 0; i < 400; i++) { const x = r() * w, y = r() * h, a = r() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10); g.stroke(); }
    }, { linear: true });
  },
  noise() {
    return canvasTex('noise', 256, 256, (g, w, h) => {
      const id = g.createImageData(w, h), r = rng(5);
      // soft value noise; blurred by hand (Safari ignores canvas filters), wrapping so it tiles
      let a = new Float32Array(w * h * 3), b = new Float32Array(w * h * 3);
      for (let i = 0; i < a.length; i++) a[i] = r() * 255;
      const R = 2, n = 2 * R + 1;
      for (let pass = 0; pass < 3; pass++) for (const horiz of [true, false]) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let k = -R; k <= R; k++) { const xx = horiz ? (x + k + w) % w : x, yy = horiz ? y : (y + k + h) % h; sum += a[(yy * w + xx) * 3 + c]; }
          b[(y * w + x) * 3 + c] = sum / n;
        }
        [a, b] = [b, a];
      }
      for (let i = 0, j = 0; i < id.data.length; i += 4, j += 3) { for (let c = 0; c < 3; c++) id.data[i + c] = a[j + c]; id.data[i + 3] = 255; }
      g.putImageData(id, 0, 0);
    }, { linear: true });
  },
  // window glass seen from outside: warm room with curtains, or dark night reflections
  windowGlass(kind, curtains, seed = 1, lattice = false) {
    return canvasTex('win' + kind + curtains + seed + lattice, 128, 160, (g, w, h) => {
      const r = rng(seed);
      if (kind === 'dark') {
        const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#46508a'); gr.addColorStop(1, '#161838'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(210,220,255,0.35)'; g.lineWidth = 10; g.beginPath(); g.moveTo(w * 0.1, h); g.lineTo(w * 0.8, 0); g.stroke();
      } else {
        const gr = g.createRadialGradient(w / 2, h * 0.6, 5, w / 2, h / 2, h * 0.7); gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.5, '#ffc45c'); gr.addColorStop(1, '#b85a28'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(120,50,30,0.35)'; g.fillRect(w * (0.15 + r() * 0.4), h * 0.25, w * 0.3, h * 0.2); // picture on the far wall
        if (kind === 'bread') { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#a85a28' : '#c8783a'; g.beginPath(); g.ellipse(14 + i * 20, h - 26 - (i % 2) * 34, 9, 6, 0, 0, 7); g.fill(); } g.fillStyle = '#4a2a1a'; g.fillRect(0, h - 16, w, 4); g.fillRect(0, h - 50, w, 4); }
        if (kind === 'toys') { g.fillStyle = '#b8352f'; g.beginPath(); g.ellipse(24, h - 24, 12, 10, 0, 0, 7); g.fill(); g.fillStyle = '#7a4a2a'; g.beginPath(); g.ellipse(70, h - 34, 18, 9, 0, 0, 7); g.fill(); g.fillStyle = '#4a6aa0'; g.fillRect(100, h - 50, 12, 30); g.fillStyle = '#f0c8a0'; g.beginPath(); g.arc(106, h - 56, 6, 0, 7); g.fill(); }
        if (curtains) { g.fillStyle = curtains; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.32, 0); g.quadraticCurveTo(w * 0.12, h * 0.5, w * 0.22, h); g.lineTo(0, h); g.fill(); g.beginPath(); g.moveTo(w, 0); g.lineTo(w * 0.68, 0); g.quadraticCurveTo(w * 0.88, h * 0.5, w * 0.78, h); g.lineTo(w, h); g.fill(); }
      }
      if (kind === 'tree') { g.fillStyle = '#24503a'; g.beginPath(); g.moveTo(w * 0.5, h * 0.3); g.lineTo(w * 0.78, h); g.lineTo(w * 0.22, h); g.fill(); const r2 = rng(3); for (let i = 0; i < 14; i++) { g.fillStyle = ['#ff5a4a', '#ffe060', '#7ac0ff'][i % 3]; g.beginPath(); g.arc(w * (0.32 + r2() * 0.36), h * (0.45 + r2() * 0.5), 3, 0, 7); g.fill(); } }
      if (lattice) { g.strokeStyle = 'rgba(70,55,50,0.75)'; g.lineWidth = 3; for (let k = -h; k < w + h; k += 26) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke(); } }
      g.fillStyle = 'rgba(235,240,255,0.55)'; g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(4, h - 22, 26, h); g.fill(); g.beginPath(); g.moveTo(w, h); g.quadraticCurveTo(w - 4, h - 18, w - 24, h); g.fill(); // frost
    }, { clamp: true });
  },
  stained() {
    return canvasTex('stained', 128, 256, (g, w, h) => {
      const cols = ['#e7b04a', '#b8453f', '#4f7fb8', '#5aa06a', '#d0a8e0'];
      for (let y = 0; y < h; y += 22) for (let x = 0; x < w; x += 32) { g.fillStyle = cols[((x / 32) + (y / 22) * 2) % 5 | 0]; g.fillRect(x + 2, y + 2, 28, 18); }
      g.strokeStyle = '#2a2230'; g.lineWidth = 4; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    }, { clamp: true });
  },
  sign(kind) {
    return canvasTex('sign' + kind, 128, 96, (g, w, h) => {
      g.fillStyle = '#6a4a30'; g.fillRect(0, 0, w, h); g.fillStyle = '#2e3a5a'; g.fillRect(8, 8, w - 16, h - 16);
      g.strokeStyle = '#e0b860'; g.fillStyle = '#e0b860'; g.lineWidth = 7; g.lineCap = 'round';
      if (kind === 'pretzel') { g.beginPath(); g.arc(50, 50, 17, 0, 7); g.stroke(); g.beginPath(); g.arc(78, 50, 17, 0, 7); g.stroke(); g.beginPath(); g.moveTo(44, 30); g.lineTo(84, 70); g.stroke(); }
      else if (kind === 'horse') { g.beginPath(); g.ellipse(66, 52, 26, 11, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(44, 48); g.lineTo(32, 24); g.lineTo(22, 30); g.lineTo(38, 56); g.fill(); g.lineWidth = 4; g.beginPath(); g.arc(64, 20, 50, 1.1, 2.05); g.stroke(); }
      else if (kind === 'book') { g.beginPath(); g.moveTo(64, 32); g.lineTo(32, 24); g.lineTo(32, 72); g.lineTo(64, 80); g.lineTo(96, 72); g.lineTo(96, 24); g.closePath(); g.fill(); g.strokeStyle = '#2e3a5a'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 32); g.lineTo(64, 80); g.stroke(); }
      else if (kind === 'sale') { g.fillStyle = '#c9b896'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a2f2a'; g.lineWidth = 9; g.beginPath(); g.moveTo(24, 20); g.lineTo(104, 76); g.moveTo(104, 20); g.lineTo(24, 76); g.stroke(); }
      else if (kind === 'clock') { g.fillStyle = '#efe4c8'; g.fillRect(0, 0, w, h); }
      g.strokeStyle = 'rgba(30,20,30,0.6)'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
    }, { clamp: true });
  },
  clockFace() {
    return canvasTex('clockface', 128, 128, (g) => {
      g.fillStyle = '#efe4c8'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#2a2030'; g.lineWidth = 5; g.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineWidth = 4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); g.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); g.stroke(); }
    }, { clamp: true });
  },
  stripes(a, b) { return canvasTex('stripes' + a + b, 256, 64, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? a : b; g.fillRect(x, 0, 32, h); } strokes(g, w, h, a, 200, { seed: 3, dir: Math.PI / 2, spread: 0.1, len: 30, lw: 3, alpha: 0.15 }); }); },
  // dark shapes seen through lit windows (alpha texture)
  sil(kind) {
    return canvasTex('sil' + kind, 128, 128, (g) => {
      g.fillStyle = 'rgba(45,25,35,0.85)';
      if (kind === 'cat') { g.beginPath(); g.ellipse(64, 104, 20, 22, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(66, 72, 15, 14, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(54, 66); g.lineTo(56, 46); g.lineTo(64, 62); g.moveTo(68, 62); g.lineTo(76, 46); g.lineTo(80, 66); g.fill(); g.fillStyle = '#ffe080'; g.fillRect(58, 70, 4, 3); g.fillRect(70, 70, 4, 3); }
      else if (kind === 'tail') { g.strokeStyle = 'rgba(45,25,35,0.85)'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(64, 120); g.quadraticCurveTo(64, 60, 40, 20); g.stroke(); }
      else if (kind === 'person') { g.beginPath(); g.ellipse(64, 50, 16, 18, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(64, 120, 32, 44, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(48, 44); g.lineTo(52, 18); g.lineTo(62, 36); g.moveTo(66, 36); g.lineTo(76, 18); g.lineTo(80, 44); g.fill(); }
      else if (kind === 'child') { g.beginPath(); g.ellipse(64, 70, 12, 13, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(64, 112, 20, 26, 0, 0, 7); g.fill(); }
      else if (kind === 'reader') { g.beginPath(); g.ellipse(50, 56, 15, 17, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(52, 118, 30, 40, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(250,240,210,0.8)'; g.fillRect(70, 78, 26, 18); }
      else if (kind === 'angel') { g.fillStyle = 'rgba(70,72,140,0.35)'; g.beginPath(); g.ellipse(64, 70, 18, 26, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(64, 36, 12, 12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(36, 58, 28, 16, -0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(92, 58, 28, 16, 0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(52, 102, 16, 14, 0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(76, 102, 16, 14, -0.3, 0, 7); g.fill(); }
      else if (kind === 'print') { g.fillStyle = 'rgba(70,72,140,0.55)'; g.beginPath(); g.ellipse(64, 74, 30, 44, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(64, 30, 26, 10, 0, 0, 7); g.fill(); }
      else if (kind === 'face') { g.fillStyle = 'rgba(60,35,40,0.9)'; g.beginPath(); g.ellipse(64, 70, 26, 30, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(42, 56); g.lineTo(46, 22); g.lineTo(60, 46); g.moveTo(68, 46); g.lineTo(82, 22); g.lineTo(86, 56); g.fill(); g.fillStyle = '#ffe9b0'; g.fillRect(52, 64, 5, 5); g.fillRect(71, 64, 5, 5); }
    }, { clamp: true });
  },
  glow() {
    return canvasTex('glow', 128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { clamp: true });
  },
  puff() {
    return canvasTex('puff', 128, 128, (g) => { const r = rng(3); for (let i = 0; i < 9; i++) { const x = 40 + r() * 48, y = 40 + r() * 48, rad = 18 + r() * 22; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); } }, { clamp: true });
  },
  sky() {
    return canvasTex('sky', 2048, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0f1436'); gr.addColorStop(0.45, '#262c62'); gr.addColorStop(0.75, '#4e4f84'); gr.addColorStop(0.92, '#8a7a96'); gr.addColorStop(1, '#b8a0a0');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      strokes(g, w, h * 0.9, '#262c62', 1800, { seed: 4, dir: 0, spread: 0.15, len: 90, lw: 10, alpha: 0.12, cols: ['#3a4078', '#1a1f48', '#5a5a8a', '#2c3268'] });
      const r = rng(9);
      for (let i = 0; i < 450; i++) { const y = r() * h * 0.7, s = r() < 0.06 ? 3 : 1.4; g.fillStyle = 'rgba(255,250,230,' + (0.4 + r() * 0.6) + ')'; g.fillRect(r() * w, y, s, s); if (s > 2) { g.fillRect(0, 0, 0, 0); } }
      // painted cloud banks
      for (let i = 0; i < 14; i++) { const cx = r() * w, cy = h * (0.25 + r() * 0.4); for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(60,62,110,0.22)'; g.beginPath(); g.ellipse(cx + k * 50 - 120, cy + Math.sin(k) * 10, 90, 18, 0, 0, 7); g.fill(); } g.fillStyle = 'rgba(200,200,240,0.07)'; g.beginPath(); g.ellipse(cx, cy - 14, 200, 6, 0, 0, 7); g.fill(); }
      // distant hills with snow and far village lights
      g.fillStyle = '#5a5f94'; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.86 - 50 * noise1(x * 0.006, 1) - 25 * noise1(x * 0.02, 2)); g.lineTo(w, h); g.fill();
      g.fillStyle = '#8f94c8'; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.9 - 40 * noise1(x * 0.004 + 9, 3)); g.lineTo(w, h); g.fill();
      for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,200,110,0.9)'; g.fillRect(r() * w, h * (0.9 + r() * 0.06), 2, 2); }
    }, { clamp: false });
  },
};
