// Скриншоты босса: фаза 2 (паводок) с меткой атаки. usage: node scripts/bossshot.mjs <url> <outdir>
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:4173/', out = process.argv[3] || '/tmp';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto(url + (url.includes('?') ? '&' : '?') + 'dev=boss', { waitUntil: 'load' });
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.boss && window.KR.scene.boss.active, null, { timeout: 30000 });
await page.evaluate(() => { const s = window.KR.scene; s.player.x = s.boss.x + 60; s.player.y = s.boss.y + 210; });
await sleep(2500);
await page.screenshot({ path: out + '/boss-p1.png' });
await page.evaluate(() => { const s = window.KR.scene; s.boss.hp = s.boss.maxHp * 0.58; });
await sleep(4500);
await page.evaluate(() => { const s = window.KR.scene, b = s.boss; const is = b.islands[0]; s.player.x = is.x + is.r * 1.3; s.player.y = is.y; });
for (let i = 0; i < 40; i++) { const st = await page.evaluate(() => { const s = window.KR.scene; s.player.hp = s.d.maxHp; return s.boss.state; }); if (st === 'windup') break; await sleep(150); }
await sleep(350);
await page.screenshot({ path: out + '/boss-p2.png' });
const info = await page.evaluate(() => { const s = window.KR.scene; return { phase: s.boss.phase, state: s.boss.state, flood: s.boss.floodAlpha }; });
console.log(JSON.stringify(info), 'errors', errors.length, errors.slice(0, 5));
await browser.close();
