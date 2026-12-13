// Bundles the game into dist/index.html (code + CSS inline) and copies the photo-scanned assets to dist/assets/
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'fs';

const res = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false, target: 'es2020', legalComments: 'none' });
const js = res.outputFiles[0].text;
const css = readFileSync('style.css', 'utf8');
let html = readFileSync('index.html', 'utf8');
html = html.replace('<link rel="stylesheet" href="./style.css">', () => `<style>${css}</style>`);
html = html.replace('<script type="module" src="./src/main.js"></script>', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
if (existsSync('public/assets')) { cpSync('public/assets', 'dist/assets', { recursive: true }); console.log('dist/assets copied'); }
