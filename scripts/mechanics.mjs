// Проверка механик этапа 4 (святилища, засады, урны, мешок, развилка, вьюга/чур, руны).
// node scripts/mechanics.mjs <url> [shotsDir]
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
// бессмертие на время теста
await ev(() => { const s = window.KR.scene; s.__hp = setInterval(() => { s.player.hp = s.d.maxHp; s.player.mana = s.d.maxMana; }, 50); });
// 1. урны
res.urns = await ev(async () => {
  const s = window.KR.scene, w = s.world; const b = w.breakables[0]; const n0 = w.stats.urns;
  s.player.x = b.x - 30; s.player.y = b.y; s.player.aim = 0;
  await new Promise((r) => setTimeout(r, 200));
  for (const t of w.breakables.slice(0, 6)) s.damage(t, 99, false, {});
  return { smashed: w.stats.urns - n0, potionsOnGround: w.potions.length };
});
// 2. святилище
res.shrine = await ev(async () => {
  const s = window.KR.scene, w = s.world; const sh = w.shrines[0];
  s.player.x = sh.x + 30; s.player.y = sh.y + 20;
  await new Promise((r) => setTimeout(r, 400));
  return { kind: sh.kind, used: sh.used, buffs: w.buffList().map((b) => b.id) };
});
if (shots) await page.screenshot({ path: shots + '/v4-event-shrine.png' });
// 3. событие (засада/обряд)
res.event = await ev(async () => {
  const s = window.KR.scene, w = s.world; const e = w.events[0];
  s.player.x = e.x + 20; s.player.y = e.y + 30;
  await new Promise((r) => setTimeout(r, 2500));
  return { kind: e.kind, state: e.state, wave: e.wave, alive: e.alive.length };
});
if (shots) await page.screenshot({ path: shots + '/v4-event.png' });
res.eventDone = await ev(async () => {
  const s = window.KR.scene, w = s.world; const e = w.events[0];
  for (let k = 0; k < 40 && e.state === 'fight'; k++) {
    if (e.kind === 'ritual') { s.player.x = e.x + 20; s.player.y = e.y + 30; }
    for (const a of e.alive) if (!a.dead) s.damage(a, 1e5, false, {});
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { state: e.state, choice: !!document.querySelector('.choice-card') };
});
if (await page.$('.choice-card')) { if (shots) await page.screenshot({ path: shots + '/v4-choice.png' }); await page.click('.choice-card'); }
// 4. анчутка с мешком
res.sack = await ev(async () => {
  const s = window.KR.scene, w = s.world; const e = s.enemies.find((x) => x.def.id === 'sack');
  if (!e) return 'none';
  s.player.x = e.x - 200; s.player.y = e.y;
  await new Promise((r) => setTimeout(r, 1200));
  const moved = Math.round(Math.hypot(e.x - s.player.x, e.y - s.player.y));
  s.damage(e, 1e5, false, {});
  await new Promise((r) => setTimeout(r, 300));
  return { fleeDist: moved, sacks: w.stats.sacks, grounds: s.grounds.length };
});
// 5. развилка навыков + вьюга + чур
res.fork = await ev(async () => {
  const s = window.KR.scene; s.state.choices = {}; s.offerSkillChoice('thunder');
  return !!document.querySelector('.choice-card');
});
if (res.fork) { const cards = await page.$$('.choice-card'); await cards[1].click(); }
await sleep(300);
if (await page.$('.choice-card')) { const cards = await page.$$('.choice-card'); await cards[1].click(); }
res.alt = await ev(async () => {
  const s = window.KR.scene; s.state.alt.feather = true; s.state.choices.feather = true; s.refreshSkills();
  const e = s.enemies.find((x) => !x.dead && x.def.behavior === 'melee');
  if (e) { s.player.x = e.x - 60; s.player.y = e.y; }
  s.player.cd.thunder = 0; s.castThunder();
  await new Promise((r) => setTimeout(r, 200));
  s.player.cd.feather = 0; s.castFeather();
  await new Promise((r) => setTimeout(r, 1500));
  return { alt: s.state.alt, churs: s.churs.length, slowed: e ? e.slowT > 0 || e.dead : null, icon: document.querySelectorAll('.slot-icon img')[2].getAttribute('src') };
});
if (shots) await page.screenshot({ path: shots + '/v4-frost.png' });
// 6. руны
res.rune = await ev(() => {
  const s = window.KR.scene; const it = window.KR.loot.rollItem(5, 'rare', 'weapon'); it.rune = 'runeIce'; s.state.equipment.weapon = it; s.applyStateChange();
  return s.d.flags.has('runeIce');
});
await sleep(500);
console.log(JSON.stringify(res));
console.log('errors', errors.length, errors.slice(0, 8).join('\n'));
await browser.close();
process.exit(errors.length ? 1 : 0);
