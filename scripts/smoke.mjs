// Дымовой тест: открывает сборку в headless Chrome, проверяет отсутствие ошибок,
// играет немного ботом и делает скриншоты. Запуск: node scripts/smoke.mjs <url> <папка_для_скринов>
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:4173/';
const out = process.argv[3] ?? './shots';
const quick = process.argv.includes('--quick');
const exe = process.env.CHROME ?? '/usr/bin/google-chrome';

const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); // новый контекст = «приватное окно»
const errors = [];
const watch = (page) => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 4).join(' | ')));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Титульный экран
const page = await ctx.newPage();
watch(page);
const resp = await page.goto(url, { waitUntil: 'load' });
console.log('HTTP', resp.status());
await page.waitForSelector('.game-title', { timeout: 20000 });
await sleep(1500);
const canvasOk = await page.evaluate(() => { const c = document.querySelector('#game canvas'); return !!c && c.width > 0 && c.height > 0; });
console.log('canvas', canvasOk);
await page.screenshot({ path: out + '/00-title.png' });
if (quick) { console.log('errors', errors.length, errors.slice(0, 10)); await browser.close(); process.exit(errors.length ? 1 : 0); }

// 2. Новая игра через меню
await page.click('text=Новая игра');
await page.waitForSelector('text=В путь');
await page.click('text=В путь');
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.player, null, { timeout: 20000 });
await sleep(1200);
console.log('game started, enemies', await page.evaluate(() => window.KR.scene.enemies.length));

// Бот: идёт к ближайшему врагу и бьёт
async function bot(seconds, opts = {}) {
  const t0 = Date.now();
  let lastKey = null;
  while (Date.now() - t0 < seconds * 1000) {
    const card = await page.$('.choice-card');
    if (card) { await card.click(); await sleep(200); continue; }
    const info = await page.evaluate((god) => {
      const s = window.KR.scene, p = s.player;
      if (god) p.hp = Math.max(p.hp, s.d.maxHp * 0.6);
      const ts = s.foes();
      let best = null, bd = 1e9;
      for (const t of ts) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < bd) { bd = d; best = t; } }
      const cam = s.cameras.main;
      if (!best) {
        const pp = s.portal ? { x: s.portalPos.x, y: s.portalPos.y } : null;
        return { none: true, px: p.x, py: p.y, portal: pp, sx: 640, sy: 360 };
      }
      return { none: false, d: bd, dx: best.x - p.x, dy: best.y - p.y, sx: best.x - cam.scrollX, sy: best.y - 15 - cam.scrollY, dead: p.dead, lvl: s.state.level };
    }, !!opts.god);
    if (info.dead) break;
    let key = null;
    if (info.none) {
      if (info.portal) { const dx = info.portal.x - info.px, dy = info.portal.y - info.py; key = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'KeyD' : 'KeyA') : (dy > 0 ? 'KeyS' : 'KeyW'); }
    } else {
      await page.mouse.move(Math.max(5, Math.min(1275, info.sx)), Math.max(5, Math.min(715, info.sy)));
      if (info.d > 70) key = Math.abs(info.dx) > Math.abs(info.dy) ? (info.dx > 0 ? 'KeyD' : 'KeyA') : (info.dy > 0 ? 'KeyS' : 'KeyW');
      if (info.d < 120) { await page.mouse.down(); await sleep(60); await page.mouse.up(); }
      if (info.d < 380 && Math.random() < 0.3) await page.keyboard.press('KeyQ');
      if (info.d < 450 && Math.random() < 0.3) await page.keyboard.press('KeyE');
    }
    if (key !== lastKey) { if (lastKey) await page.keyboard.up(lastKey); if (key) await page.keyboard.down(key); lastKey = key; }
    await sleep(90);
  }
  if (lastKey) await page.keyboard.up(lastKey);
}

// подходим к ближайшей стае
await page.evaluate(() => {
  const s = window.KR.scene, p = s.player;
  let best = null, bd = 1e9;
  for (const e of s.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; best = e; } }
  if (best) { for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, r = 150 + Math.random() * 60; const x = best.x + Math.cos(a) * r, y = best.y + Math.sin(a) * r; if (!s.blocked(x, y, 14)) { p.x = x; p.y = y; break; } } }
});
await bot(12, { god: true });
await page.screenshot({ path: out + '/01-combat.png' });
await bot(25, { god: true });
const st1 = await page.evaluate(() => { const s = window.KR.scene; return { lvl: s.state.level, xp: Math.round(s.state.xp), kills: s.state.kills, inv: s.state.inventory.filter(Boolean).length, left: s.enemies.length, fps: Math.round(s.game.loop.actualFps) }; });
console.log('after bot', JSON.stringify(st1));

// инвентарь с подсказкой
await page.evaluate(() => { const s = window.KR.scene; const L = s.state; const lt = window.KR.loot; const extra = [lt.rollItem(4, 'rare', 'weapon'), lt.rollItem(3, 'magic'), lt.rollItem(4, 'rare'), lt.makeUnique(undefined, 4), lt.rollItem(2, 'normal')]; let k = 0; for (let i = 0; i < L.inventory.length && k < extra.length; i++) if (!L.inventory[i]) L.inventory[i] = extra[k++]; });
await page.keyboard.press('KeyI');
await sleep(300);
const cell = (await page.$('.inv-grid .cell.r-rare')) || (await page.$('.inv-grid .cell[class*=" r-"]'));
if (cell) { await cell.hover(); await sleep(300); }
await page.screenshot({ path: out + '/02-inventory.png' });
await page.keyboard.press('KeyI');
await page.keyboard.press('KeyP');
await sleep(300);
await page.screenshot({ path: out + '/03-passives.png' });
await page.keyboard.press('KeyP');

// 3. Босс (dev-режим, не трогает сохранение)
const page2 = await ctx.newPage();
watch(page2);
await page2.goto(url + (url.includes('?') ? '&' : '?') + 'dev=boss', { waitUntil: 'load' });
await page2.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.boss, null, { timeout: 20000 });
await sleep(3500);
await page2.evaluate(() => { const s = window.KR.scene; s.boss.hp = s.boss.maxHp * 0.5; s.player.x = s.boss.x + 40; s.player.y = s.boss.y + 230; });
await page2.mouse.move(660, 250);
for (let i = 0; i < 14; i++) { await page2.evaluate(() => { const s = window.KR.scene; s.player.hp = s.d.maxHp; }); await page2.keyboard.press('KeyQ'); await sleep(220); }
await page2.screenshot({ path: out + '/04-boss.png' });
const bossInfo = await page2.evaluate(() => { const s = window.KR.scene; return { phase: s.boss.phase, hp: Math.round(s.boss.hp), fps: Math.round(s.game.loop.actualFps) }; });
console.log('boss', JSON.stringify(bossInfo));
// добиваем босса и проверяем награду + портал
await page2.evaluate(() => { const s = window.KR.scene; s.damage(s.boss, 1e6, false, {}); });
await sleep(3500);
const after = await page2.evaluate(() => { const s = window.KR.scene; return { dead: s.boss.dead, portal: !!s.portal, bonus: s.state.bonusPoints, level: s.state.level }; });
console.log('boss killed', JSON.stringify(after));

console.log('errors', errors.length, errors.slice(0, 15));
await browser.close();
process.exit(errors.length ? 1 : 0);
