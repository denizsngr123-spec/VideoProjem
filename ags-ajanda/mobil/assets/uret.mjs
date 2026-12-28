// Simge ve açılış görsellerini assets/icon.svg'den üretir. Playwright gerekir: node assets/uret.mjs
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const svg = await readFile('assets/icon.svg', 'utf8');
const art = svg.match(/<g id="art">[\s\S]*<\/g>/)[0], bg = '#1f6fe0';
const b = await pw.chromium.launch(), p = await b.newPage();
// scale: çizimin tuvale oranı; ground: zemin rengi ya da boş (saydam)
async function out(path, w, h, scale, ground, { round, mono } = {}) {
  await p.setViewportSize({ width: w, height: h });
  const s = Math.min(w, h) * scale;
  await p.setContent(`<body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;display:grid;place-items:center;${ground ? `background:${round ? 'transparent' : ground}` : ''}">${round ? `<div style="position:absolute;inset:0;border-radius:50%;background:${ground}"></div>` : ''}<svg style="position:relative;${mono ? 'filter:brightness(0) invert(1)' : ''}" width="${s}" height="${s}" viewBox="0 0 1024 1024">${mono ? art.replace(/<path[^>]*dasharray[^>]*>/, '') : art}</svg>`);
  await p.screenshot({ path, omitBackground: !ground || !!round });
}
await out('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024, 1024, 1, bg);
for (const n of ['', '-1', '-2']) await out(`ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${n}.png`, 2732, 2732, .22, bg);
const R = 'android/app/src/main/res/';
for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  await out(`${R}mipmap-${d}/ic_launcher.png`, 48 * k, 48 * k, 1, bg);
  await out(`${R}mipmap-${d}/ic_launcher_round.png`, 48 * k, 48 * k, .82, bg, { round: true });
  await out(`${R}mipmap-${d}/ic_launcher_foreground.png`, 108 * k, 108 * k, .68, '');
  await out(`${R}drawable-${d}/ic_stat_ajanda.png`, 24 * k, 24 * k, 1.2, '', { mono: true });
}
for (const f of (await readdir(R)).filter(f => f.startsWith('drawable'))) for (const g of await readdir(R + f)) if (g === 'splash.png') {
  const buf = await readFile(R + f + '/' + g); await out(R + f + '/' + g, buf.readUInt32BE(16), buf.readUInt32BE(20), .3, bg);
}
await out('assets/web/icon-180.png', 180, 180, 1, bg);
await out('assets/web/icon-192.png', 192, 192, 1, bg);
await out('assets/web/icon-512.png', 512, 512, 1, bg);
await out('assets/web/icon-maskable.png', 512, 512, .8, bg);
await b.close();
