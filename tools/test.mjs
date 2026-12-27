// Playwright-Test Auralis Neu: Spiel + Editor durchklicken, Screenshots, Messzahlen.
// Aufruf (aus ~/workspace/tools/playwright wegen node_modules):
//   node ~/workspace/auralis-neu/tools/test.mjs [basisUrl]
import { chromium } from '/home/hatch/workspace/tools/playwright/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:8735';
const OUT = process.env.HOME + '/workspace/auralis-neu/test-screenshots';
mkdirSync(OUT, { recursive: true });
const exe = process.env.HOME + '/workspace/tools/playwright/browsers/linux-160.0.8195.19/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (extra ? ' – ' + extra : '')); if (!ok) fails++; };

// --- Spiel ---
await page.goto(BASE + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__auralis?.ready === true, null, { timeout: 60000 }).catch(() => {});
check('Spiel ready', await page.evaluate(() => window.__auralis?.ready === true));
await sleep(1500);
await page.screenshot({ path: OUT + '/01-spiel-start.png' });
// Spielen-Knopf falls Menü offen
const playBtn = page.locator('button:has-text("Spielen")').first();
if (await playBtn.count()) { await playBtn.click().catch(() => {}); await sleep(800); }
const pos0 = await page.evaluate(() => window.__auralis?.playerPos?.());
await page.keyboard.down('Shift'); await page.keyboard.down('w'); await sleep(4000); await page.keyboard.up('w'); await page.keyboard.up('Shift');
const pos1 = await page.evaluate(() => window.__auralis?.playerPos?.());
const moved = pos0 && pos1 ? Math.hypot(pos1.x - pos0.x, pos1.z - pos0.z) : 0;
check('Spieler bewegt sich (W)', moved > 1, `Distanz ${moved.toFixed(1)} m`);
await page.screenshot({ path: OUT + '/02-spiel-laufen.png' });
const perf = await page.evaluate(() => window.__auralis?.perf?.());
console.log('PERF Spiel:', JSON.stringify(perf));
check('Draw Calls Stadt < 150', !!perf && (perf.drawCalls ?? 9999) < 150, `calls=${perf?.drawCalls}`);
check('Map ist Grauwacht', (await page.evaluate(() => window.__auralis?.mapId?.())) === 'grauwacht');
// Portal: in Keller teleportieren (Test-Hook) falls vorhanden
const hasTp = await page.evaluate(() => typeof window.__auralis?.teleport === 'function');
if (hasTp) {
  await page.evaluate(() => window.__auralis.teleport(11.5, 26));
  await sleep(800);
  await page.keyboard.press('e');
  await sleep(2500);
  const mid = await page.evaluate(() => window.__auralis?.mapId?.());
  check('Portal in Keller', mid === 'keller', `map=${mid}`);
  await page.screenshot({ path: OUT + '/03-spiel-keller.png' });
  const kp = await page.evaluate(() => window.__auralis?.playerPos?.());
  console.log('Keller-Position:', JSON.stringify(kp));
  await sleep(1500);
  await page.evaluate(() => window.__auralis.teleport(0, 15.2));
  await sleep(800);
  await page.keyboard.press('e');
  await sleep(2500);
  const back = await page.evaluate(() => window.__auralis?.mapId?.());
  const bp = await page.evaluate(() => window.__auralis?.playerPos?.());
  check('Portal zurueck exakt Grauwacht', back === 'grauwacht' && Math.hypot(bp.x - 11.5, bp.z - 24.5) < 6, `map=${back} pos=${JSON.stringify(bp)}`);
}
const quest = await page.evaluate(() => window.__auralis?.questState?.());
console.log('Quest:', JSON.stringify(quest));

// --- Editor ---
await page.goto(BASE + '/editor.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__editor?.ready === true, null, { timeout: 60000 }).catch(() => {});
check('Editor ready', await page.evaluate(() => window.__editor?.ready === true));
await sleep(1500);
await page.screenshot({ path: OUT + '/04-editor.png' });
const count0 = await page.evaluate(() => window.__editor?.objectCount?.());
const added = await page.evaluate(() => window.__editor?.addObject?.('haus', 20, 20));
await sleep(600);
const count1 = await page.evaluate(() => window.__editor?.objectCount?.());
check('Editor Objekt hinzufügen', typeof count0 === 'number' && count1 === count0 + 1, `${count0} -> ${count1}, id=${added}`);
await page.screenshot({ path: OUT + '/05-editor-objekt.png' });
await page.evaluate(() => window.__editor?.undo?.());
await sleep(400);
const count2 = await page.evaluate(() => window.__editor?.objectCount?.());
check('Editor Undo', count2 === count0, `${count1} -> ${count2}`);
const json = await page.evaluate(() => window.__editor?.saveJson?.());
check('Editor JSON speichern', !!json && JSON.parse(json).version === 1);

console.log('Fehler im Browser:', errors.length ? errors.slice(0, 10) : 'keine');
check('Keine Seitenfehler', errors.length === 0);
await browser.close();
console.log(fails === 0 ? 'ALLE TESTS OK' : `${fails} TESTS FEHLGESCHLAGEN`);
process.exit(fails ? 1 : 0);
