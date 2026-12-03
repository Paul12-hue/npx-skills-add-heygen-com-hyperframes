'use strict';
// ---------------------------------------------------------------------------
// Shared helpers: seeded randomness, math, colour mixing, smooth noise.
// All world coordinates are "units": the view is always 540 units tall.
// ---------------------------------------------------------------------------
const VH = 540;

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);
const approach = (v, target, rate, dt) => v + (target - v) * (1 - Math.exp(-rate * dt));

// 1D value noise, smooth, deterministic
function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => {
    let v = Math.sin((n + seed * 57.13) * 127.1) * 43758.5453;
    return v - Math.floor(v);
  };
  return lerp(h(i), h(i + 1), smooth(f));
}

const _rgbCache = new Map();
function hexToRgb(h) {
  let c = _rgbCache.get(h); if (c) return c;
  if (h[0] === 'r') { c = h.slice(h.indexOf('(') + 1, -1).split(',').map(Number).slice(0, 3); _rgbCache.set(h, c); return c; }
  const key = h;
  if (h[0] === '#') h = h.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (_rgbCache.size > 3000) _rgbCache.clear();
  _rgbCache.set(key, c);
  return c;
}
const _mixCache = new Map();
function mix(a, b, t) {
  t = clamp(t, 0, 1);
  const key = a + b + ((t * 64) | 0);
  let c = _mixCache.get(key);
  if (c) return c;
  const A = hexToRgb(a), B = hexToRgb(b);
  c = 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')';
  if (_mixCache.size > 4000) _mixCache.clear();
  _mixCache.set(key, c);
  return c;
}
function rgba(h, a) {
  const c = hexToRgb(h);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}
// shade a colour: amt < 0 darker, > 0 lighter
function shade(h, amt) {
  return amt < 0 ? mix(h, '#120e1e', -amt) : mix(h, '#fff6e8', amt);
}
function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
