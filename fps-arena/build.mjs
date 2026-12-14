// Bundles the game into dist/index.html (code + CSS inline) and copies the photo-scanned assets to dist/assets/
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, readdirSync } from 'fs';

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
    for (const b of g.buffers) b.uri = 'data:application/octet-stream;base64,' + readFileSync(`${mdir}/${id}/${b.uri}`).toString('base64');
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
  console.log('dist/assets written');
}
