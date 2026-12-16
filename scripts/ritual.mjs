// Проверка обряда и скриншот элитной пачки. node scripts/ritual.mjs <url> [shotsDir]
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:4173/';
const shots = process.argv[3];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(url + '?dev=map', { waitUntil: 'load' });
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.player, null, { timeout: 30000 });
await sleep(800);
const ev = (fn, arg) => page.evaluate(fn, arg);
const res = {};
await ev(() => { const s = window.KR.scene; s.__hp = setInterval(() => { s.player.hp = s.d.maxHp; s.player.mana = s.d.maxMana; }, 50); });
// элитная пачка
res.elite = await ev(async () => {
  const s = window.KR.scene;
  const c = s.enemies.find((e) => !e.dead && e.champion);
  if (!c) return 'none';
  s.player.x = c.x - 170; s.player.y = c.y + 40;
  await new Promise((r) => setTimeout(r, 900));
  return { id: c.def.id, mods: [...c.mods], champs: s.enemies.filter((e) => e.champion).length };
});
if (shots) await page.screenshot({ path: shots + '/v4-elite.png' });
// обряд
res.ritual = await ev(async () => {
  const s = window.KR.scene, w = s.world;
  let e = w.events.find((x) => x.kind === 'ritual');
  if (!e) { w.addEvent('ritual', { x: s.player.x + 400, y: s.player.y }); e = w.events[w.events.length - 1]; }
  for (const x of s.enemies) if (!x.dead && Math.hypot(x.x - e.x, x.y - e.y) < 700) s.damage(x, 1e6, false, {});
  s.player.x = e.x + 20; s.player.y = e.y + 20;
  await new Promise((r) => setTimeout(r, 3000));
  return { state: e.state, wave: e.wave, prog: e.prog, alive: e.alive.length };
});
if (shots) await page.screenshot({ path: shots + '/v4-ritual.png' });
res.ritualDone = await ev(async () => {
  const s = window.KR.scene, w = s.world; const e = w.events.find((x) => x.kind === 'ritual');
  for (let k = 0; k < 40 && e.state === 'fight'; k++) {
    s.player.x = e.x + 20; s.player.y = e.y + 20;
    for (const a of e.alive) if (!a.dead) s.damage(a, 1e6, false, {});
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { state: e.state, prog: e.prog, choice: document.querySelectorAll('.choice-card').length };
});
if (await page.$('.choice-card')) { if (shots) await page.screenshot({ path: shots + '/v4-choice.png' }); const c = await page.$$('.choice-card'); await c[2].click(); }
await sleep(400);
res.after = await ev(() => { const s = window.KR.scene; return { buffs: s.world.buffList().map((b) => b.id) }; });
console.log(JSON.stringify(res));
console.log('errors', errors.length, errors.slice(0, 8).join('\n'));
await browser.close();
process.exit(errors.length ? 1 : 0);
