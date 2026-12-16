// Скриншоты древа: обзор, зум с подсказкой. usage: node scripts/treeshot.mjs <url> <outdir>
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:4173/', out = process.argv[3] || '/tmp';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto(url + (url.includes('?') ? '&' : '?') + 'dev=lvl8', { waitUntil: 'load' });
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.player, null, { timeout: 30000 });
await sleep(1500);
await page.evaluate(() => { const s = window.KR.scene; s.state.level = 9; s.state.bonusPoints = 1; s.state.passives = ['thunder_e1','thunder_m1','thunder_m2','thunder_nM','fire_e1','fire_m1','root_e1']; s.applyStateChange ? s.applyStateChange() : 0; });
await page.keyboard.press('KeyP');
await sleep(600);
await page.screenshot({ path: out + '/tree-overview.png' });
// путь-превью к ключевому узлу + подсказка
const pos = async (id) => page.evaluate((id) => { const g = [...document.querySelectorAll('.tree-svg .node')].find((n) => n.__id === id); return null; }, id);
void pos;
const box = await page.evaluate(() => {
  const nodes = [...document.querySelectorAll('.tree-svg g.node.k-keystone')];
  const r = nodes.map((n) => n.getBoundingClientRect());
  return r.map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));
});
// зум к правой нижней части (Сварожий горн / Обет Перуна)
const target = box.sort((a, b) => (b.x + b.y) - (a.x + a.y))[0];
for (let i = 0; i < 5; i++) { await page.mouse.move(target.x, target.y); await page.mouse.wheel(0, -200); await sleep(120); }
await sleep(300);
const box2 = await page.evaluate(() => [...document.querySelectorAll('.tree-svg g.node.k-keystone')].map((n) => { const b = n.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width }; }).filter((b) => b.x > 0 && b.x < 1280 && b.y > 80 && b.y < 640));
const t2 = box2.sort((a, b) => Math.abs(a.x - 640) + Math.abs(a.y - 360) - Math.abs(b.x - 640) - Math.abs(b.y - 360))[0];
if (t2) { await page.mouse.move(t2.x, t2.y); await sleep(400); }
await page.screenshot({ path: out + '/tree-zoom.png' });
console.log('keystones visible after zoom', box2.length, 'errors', errors.length, errors.slice(0, 5));
await browser.close();
