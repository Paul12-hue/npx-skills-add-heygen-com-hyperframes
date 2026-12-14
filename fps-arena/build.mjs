// Bundles the game into dist/index.html (code + CSS inline) and copies the photo-scanned assets to dist/assets/
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, readdirSync } from 'fs';
import { MeshoptSimplifier } from 'meshoptimizer';

// Photo scans arrive far denser than a game needs (a cardboard box had 17k triangles). Reduce every
// indexed static primitive within a small geometric error (relative to the mesh size), keeping open
// borders and UV seams locked so nothing cracks, then repack the buffer without the old index data.
await MeshoptSimplifier.ready;
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function readAccessor(g, bin, ai) {
  const a = g.accessors[ai], bv = g.bufferViews[a.bufferView], T = CT[a.componentType], n = NCOMP[a.type];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || n * T.BYTES_PER_ELEMENT;
  const out = new T(a.count * n);
  for (let i = 0; i < a.count; i++) {
    const src = new T(bin.buffer, bin.byteOffset + off + i * stride, n);
    out.set(src, i * n);
  }
  return out;
}
let triIn = 0, triOut = 0;
function simplifyGltf(g, bin, error = 0.006) {
  const extra = [];
  let tail = bin.length;
  for (const m of g.meshes) for (const pr of m.primitives) {
    if (pr.indices === undefined || pr.mode !== undefined && pr.mode !== 4 || pr.attributes.POSITION === undefined || pr.attributes.JOINTS_0 !== undefined || pr.targets) continue;
    const idx = Uint32Array.from(readAccessor(g, bin, pr.indices));
    triIn += idx.length / 3;
    if (idx.length < 3 * 600) { triOut += idx.length / 3; continue; }
    const pos = readAccessor(g, bin, pr.attributes.POSITION);
    const [res] = MeshoptSimplifier.simplify(idx, pos, 3, Math.max(3 * 300, Math.floor(idx.length * 0.12 / 3) * 3), error, ['LockBorder']);
    if (res.length >= idx.length * 0.9) { triOut += idx.length / 3; continue; }
    triOut += res.length / 3;
    const vcount = g.accessors[pr.attributes.POSITION].count;
    const T = vcount < 65536 ? Uint16Array : Uint32Array, data = T.from(res);
    const pad = (4 - (tail % 4)) % 4; tail += pad; extra.push(Buffer.alloc(pad));
    g.bufferViews.push({ buffer: 0, byteOffset: tail, byteLength: data.byteLength, target: 34963 });
    extra.push(Buffer.from(data.buffer)); tail += data.byteLength;
    g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType: T === Uint16Array ? 5123 : 5125, count: data.length, type: 'SCALAR' });
    pr.indices = g.accessors.length - 1;
  }
  return repack(g, Buffer.concat([bin, ...extra]));
}
// keep only buffer views that something still references
function repack(g, bin) {
  const used = new Set();
  for (const a of g.accessors) if (a.bufferView !== undefined) used.add(a.bufferView);
  for (const im of g.images || []) if (im.bufferView !== undefined) used.add(im.bufferView);
  const map = new Map(), views = [], parts = [];
  let off = 0;
  g.bufferViews.forEach((bv, i) => {
    if (!used.has(i)) return;
    const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
    parts.push(bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength));
    map.set(i, views.length); views.push({ ...bv, buffer: 0, byteOffset: off }); off += bv.byteLength;
  });
  for (const a of g.accessors) if (a.bufferView !== undefined) a.bufferView = map.get(a.bufferView);
  for (const im of g.images || []) if (im.bufferView !== undefined) im.bufferView = map.get(im.bufferView);
  g.bufferViews = views;
  const out = Buffer.concat(parts);
  g.buffers = [{ byteLength: out.length }];
  return out;
}

const res = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false, target: 'es2020', legalComments: 'none' });
const js = res.outputFiles[0].text;
const css = readFileSync('style.css', 'utf8');
let html = readFileSync('index.html', 'utf8');
html = html.replace('<link rel="stylesheet" href="./style.css">', () => `<style>${css}</style>`);
html = html.replace('<script type="module" src="./src/main.js"></script>', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
// Models ship as self-contained glTF JSON (.json, geometry embedded as base64), a type every static host serves
if (existsSync('public/assets')) {
  rmSync('dist/assets', { recursive: true, force: true });
  cpSync('public/assets', 'dist/assets', { recursive: true, filter: (src) => !/\.(gltf|bin|glb)$/.test(src) });
  const mdir = 'public/assets/models';
  for (const id of readdirSync(mdir)) {
    const f = `${mdir}/${id}/${id}.gltf`;
    if (!existsSync(f)) continue;
    const g = JSON.parse(readFileSync(f, 'utf8'));
    if (g.buffers.length !== 1) throw new Error(id + ': expected one buffer');
    const bin = simplifyGltf(g, readFileSync(`${mdir}/${id}/${g.buffers[0].uri}`));
    g.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');
    writeFileSync(`dist/assets/models/${id}/${id}.json`, JSON.stringify(g));
  }
  if (existsSync(`${mdir}/soldier.glb`)) {
    const glb = readFileSync(`${mdir}/soldier.glb`);
    const jl = glb.readUInt32LE(12);
    const g = JSON.parse(glb.subarray(20, 20 + jl).toString('utf8'));
    const bl = glb.readUInt32LE(20 + jl);
    g.buffers = [{ byteLength: bl, uri: 'data:application/octet-stream;base64,' + glb.subarray(28 + jl, 28 + jl + bl).toString('base64') }];
    writeFileSync('dist/assets/models/soldier.json', JSON.stringify(g));
  }
  console.log('dist/assets written; model triangles', triIn, '->', triOut);
}
