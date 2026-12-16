// Быстрая проверка режима: node scripts/probe.mjs <url> <dev-mode> <seconds> [shot.png]
import { chromium } from 'playwright-core';
const [url = 'http://localhost:4173/', mode = 'map', secs = '6', shot] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(url + '?dev=' + mode, { waitUntil: 'load' });
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.player, null, { timeout: 30000 });
await new Promise((r) => setTimeout(r, +secs * 1000));
const info = await page.evaluate(() => {
  const s = window.KR.scene;
  const ids = {};
  for (const e of s.enemies) ids[e.def.id + (e.champion ? '*' : '') + (e.rarity !== 'normal' ? ':' + e.rarity[0] : '')] = (ids[e.def.id + (e.champion ? '*' : '') + (e.rarity !== 'normal' ? ':' + e.rarity[0] : '')] || 0) + 1;
  return { act: s.act, map: s.state.mapIndex, lvl: s.zoneLevel, enemies: s.enemies.length, ids, urns: s.world.breakables.length, shrines: s.world.shrines.map((x) => x.kind), events: s.world.events.map((x) => x.kind), boss: s.boss ? { name: s.boss.name, hp: s.boss.hp, active: s.boss.active, state: s.boss.state } : null, fps: Math.round(s.game.loop.actualFps) };
});
console.log(JSON.stringify(info));
if (shot) await page.screenshot({ path: shot });
console.log('errors', errors.length, errors.slice(0, 6).join('\n'));
await browser.close();
