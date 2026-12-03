'use strict';
// ---------------------------------------------------------------------------
// Painterly drawing helpers. Everything static is drawn once into cached
// canvases with these, so they may be generous with strokes.
// ---------------------------------------------------------------------------
const INK = '#21192b';

// Subdivide a polygon so long edges get a slight hand-drawn wobble.
function wobble(pts, amp, seed, step = 14) {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const j = k === 0 ? amp * 0.4 : amp;
      out.push([lerp(a[0], b[0], t) + (r() - 0.5) * j, lerp(a[1], b[1], t) + (r() - 0.5) * j]);
    }
  }
  return out;
}
function pathPts(ctx, pts, close = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}
// Fill a polygon with a base colour plus directional brush strokes, then ink it.
function paintPoly(ctx, pts, base, opt = {}) {
  const seed = opt.seed || 1;
  const w = wobble(pts, opt.wob === undefined ? 1.6 : opt.wob, seed);
  ctx.save();
  pathPts(ctx, w);
  ctx.fillStyle = base;
  ctx.fill();
  if (opt.strokes !== 0) {
    ctx.clip();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    brushArea(ctx, x0, y0, x1 - x0, y1 - y0, base, { seed: seed + 7, dir: opt.dir || 0, density: opt.density || 1, var: opt.var || 0.14, len: opt.len });
    if (opt.grad) { // vertical light/dark gradient, e.g. moonlit top
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, opt.grad[0]); g.addColorStop(1, opt.grad[1]);
      ctx.fillStyle = g; ctx.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    }
  }
  ctx.restore();
  if (opt.ink !== false) {
    ctx.save();
    pathPts(ctx, w);
    ctx.strokeStyle = opt.inkColor || INK;
    ctx.globalAlpha = opt.inkAlpha || 0.8;
    ctx.lineWidth = opt.lw || 1.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }
}
function brushArea(ctx, x, y, w, h, base, opt = {}) {
  const r = rng(opt.seed || 3);
  const n = Math.min(900, Math.floor((w * h) / 90 * (opt.density || 1)));
  const v = opt.var || 0.14;
  const len = opt.len || 10;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = x + r() * w, py = y + r() * h;
    const d = (r() - 0.5) * 2 * v;
    ctx.strokeStyle = shade(base, d);
    ctx.globalAlpha = 0.25 + r() * 0.35;
    ctx.lineWidth = 1 + r() * 2.4;
    const a = (opt.dir || 0) + (r() - 0.5) * 0.5;
    const l = len * (0.5 + r());
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.restore();
}
function inkLine(ctx, pts, lw = 1.4, a = 0.8, col = INK) {
  ctx.save();
  ctx.strokeStyle = col; ctx.globalAlpha = a; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  pathPts(ctx, pts, false); ctx.stroke(); ctx.restore();
}
function rectPts(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
function paintRect(ctx, x, y, w, h, base, opt = {}) { paintPoly(ctx, rectPts(x, y, w, h), base, opt); }
function ellipse(ctx, x, y, rx, ry, fill, ink = 0, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (ink) { ctx.strokeStyle = INK; ctx.globalAlpha *= ink; ctx.lineWidth = 1.3; ctx.stroke(); ctx.globalAlpha /= ink; }
}
function glow(ctx, x, y, r, col, a) {
  if (a <= 0.003 || r <= 1) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(0.35, rgba(col, a * 0.45));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// Snow cap that sits on top of an edge from (x0,y0) to (x1,y1), lumpy with drips.
function snowCap(ctx, x0, y0, x1, y1, thick, seed, opt = {}) {
  const r = rng(seed);
  const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = lerp(x0, x1, t), y = lerp(y0, y1, t);
    const lump = Math.sin(t * Math.PI) * 0.35 + 0.65;
    top.push([x, y - thick * lump - r() * thick * 0.35]);
    bot.push([x + (r() - 0.5) * 2, y + (r() < 0.18 ? thick * (0.6 + r() * 0.8) : r() * thick * 0.35)]);
  }
  const ext = opt.overhang || 4;
  const pts = [[x0 - ext, y0 + 1], ...top, [x1 + ext, y1 + 1], ...bot.reverse()];
  ctx.save();
  pathPts(ctx, pts);
  const g = ctx.createLinearGradient(0, Math.min(y0, y1) - thick, 0, Math.max(y0, y1) + thick);
  g.addColorStop(0, opt.hi || '#eef0fb');
  g.addColorStop(1, opt.lo || '#aab0d6');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#5f5c86'; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  // icicles
  if (opt.icicles) {
    for (let i = 0; i <= n; i++) {
      if (r() < opt.icicles) {
        const t = i / n, x = lerp(x0, x1, t) + (r() - 0.5) * 4, y = lerp(y0, y1, t) + thick * 0.2;
        const L = 4 + r() * 13;
        ctx.save();
        ctx.beginPath(); ctx.moveTo(x - 1.6, y); ctx.lineTo(x + 1.6, y); ctx.lineTo(x + 0.2, y + L); ctx.closePath();
        ctx.fillStyle = 'rgba(214,228,255,0.85)'; ctx.fill();
        ctx.strokeStyle = 'rgba(90,100,150,0.5)'; ctx.lineWidth = 0.6; ctx.stroke();
        ctx.restore();
      }
    }
  }
}

// Cached offscreen layer split into chunks so huge worlds stay within canvas limits.
class ChunkLayer {
  constructor(width, height, scale, draw, chunk = 900, y0 = 0) {
    this.chunks = [];
    this.w = width; this.h = height; this.chunk = chunk; this.y0 = y0;
    for (let x0 = 0; x0 < width; x0 += chunk) {
      const cw = Math.min(chunk, width - x0);
      const c = document.createElement('canvas');
      c.width = Math.ceil(cw * scale); c.height = Math.ceil(height * scale);
      const g = c.getContext('2d');
      g.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
      g.save();
      g.beginPath(); g.rect(x0 - 1, y0, cw + 2, height); g.clip();
      draw(g, x0, x0 + cw);
      g.restore();
      this.chunks.push({ x0, cw, c });
    }
  }
  // draw with camera x (units) and parallax factor
  drawTo(ctx, camX, viewW, par = 1, offX = 0, offY = 0) {
    const left = camX * par - offX;
    for (const ch of this.chunks) {
      const sx = ch.x0 - left;
      if (sx > viewW || sx + ch.cw < 0) continue;
      ctx.drawImage(ch.c, sx, offY + this.y0, ch.cw, this.h);
    }
  }
}
function makeCanvas(wu, hu, scale, draw) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(wu * scale)); c.height = Math.max(1, Math.ceil(hu * scale));
  const g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, 0, 0);
  draw(g);
  return c;
}

// Paper grain used as a light full-screen overlay
function makeGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  const g = c.getContext('2d');
  const id = g.createImageData(192, 192);
  const r = rng(99);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 70;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  return c;
}
