// assets/web/ags-program.ics: bütün oturumlar, 10 dakika önce uyarıyla. Program değişirse: node assets/takvim.mjs
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const b = await pw.chromium.launch(), p = await b.newPage({ timezoneId: 'Europe/Istanbul' });
await p.clock.install({ time: new Date('2026-12-23T12:00:00+03:00') });
await p.goto(new URL('../../index.html', import.meta.url).href);
await writeFile('assets/web/ags-program.ics', await p.evaluate(() => window.ajandaIcs()));
await writeFile('assets/web/ags-ek-oturumlar.ics', await p.evaluate(() => window.ajandaIcs(true)));
await writeFile('assets/web/ags-basvuru.ics', await p.evaluate(() => window.ajandaIcs('hat')));
await b.close();
