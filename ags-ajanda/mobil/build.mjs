// ../index.html dosyasından telefon için www/ klasörünü üretir (yazı tipleri dahil, internetsiz çalışır).
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

await rm('www', { recursive: true, force: true });
await mkdir('www/fonts', { recursive: true });
await build({ entryPoints: ['src/native.js'], bundle: true, format: 'iife', target: 'es2022', outfile: 'www/native.js' });

let css = '';
for (const [pkg, name, weights] of [['nunito', 'Nunito', [400, 600, 700, 800]], ['caveat', 'Caveat', [700]]])
  for (const w of weights) for (const [set, range] of [['latin-ext', 'U+0100-02BA,U+1E00-1E9F,U+20A0-20C0'], ['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC,U+2212']]) {
    const f = `${pkg}-${set}-${w}-normal.woff2`;
    await cp(`node_modules/@fontsource/${pkg}/files/${f}`, `www/fonts/${f}`);
    css += `@font-face{font-family:${name};font-weight:${w};font-display:block;src:url(fonts/${f}) format("woff2");unicode-range:${range}}\n`;
  }
await writeFile('www/fonts.css', css);

const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('Bulunamadı: ' + a); return s.replace(a, () => b); };
let html = await readFile('../index.html', 'utf8');
html = swap(html, 'content="width=device-width,initial-scale=1"', 'content="width=device-width,initial-scale=1,viewport-fit=cover"');
html = swap(html, html.match(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/)[0], `<link rel="stylesheet" href="fonts.css">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">
<meta name="theme-color" content="#1f6fe0"><meta name="apple-mobile-web-app-title" content="AGS Ajanda">
<script src="native.js"></script>`);
await writeFile('www/index.html', html);
await cp('src/sw.js', 'www/sw.js');
await cp('src/manifest.webmanifest', 'www/manifest.webmanifest');
await cp('assets/web', 'www', { recursive: true });
console.log('www hazır');
