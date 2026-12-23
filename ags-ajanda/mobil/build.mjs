// ../index.html dosyasından telefon için www/ klasörünü üretir (yazı tipleri dahil, internetsiz çalışır).
import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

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
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="AGS Ajanda">
<script src="native.js"></script>`);
await writeFile('www/index.html', html);
await cp('src/manifest.webmanifest', 'www/manifest.webmanifest');
await cp('assets/web', 'www', { recursive: true });

// Çevrimdışı kopya: dosyalardan biri değişince sürüm de değişir ve telefon yenisini alır.
const files = (await readdir('www', { recursive: true, withFileTypes: true })).filter(f => f.isFile()).map(f => relative('www', join(f.parentPath, f.name))).sort();
const hash = createHash('sha256').update(await readFile('src/sw.js'));
for (const f of files) hash.update(f).update(await readFile(join('www', f)));
await writeFile('www/sw.js', swap(await readFile('src/sw.js', 'utf8'), '/*DOSYALAR*/', `const V = '${hash.digest('hex').slice(0, 12)}', F = ${JSON.stringify(['./', ...files.filter(f => f !== 'index.html')])};`));

// --site: GitHub Pages'in yayınladığı klasör
if (process.argv.includes('--site')) {
  await rm('../../docs', { recursive: true, force: true });
  await cp('www', '../../docs', { recursive: true });
  await writeFile('../../docs/.nojekyll', '');
}
console.log('hazır');
