// Bundles the game into a single self-contained HTML file: dist/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';

const res = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false, target: 'es2020', legalComments: 'none' });
const js = res.outputFiles[0].text;
const css = readFileSync('style.css', 'utf8');
let html = readFileSync('index.html', 'utf8');
html = html.replace('<link rel="stylesheet" href="./style.css">', () => `<style>${css}</style>`);
html = html.replace('<script type="module" src="./src/main.js"></script>', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
