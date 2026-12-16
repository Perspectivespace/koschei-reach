// Проверка кузни Сварога (живая вода): закалка, перековка, возвышение + скриншоты UI.
// usage: node scripts/forge.mjs <url> [shotsDir]
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:4173/';
const shots = process.argv[3] || '';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); };
await page.goto(url + '?dev=act2', { waitUntil: 'load' });
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.player, null, { timeout: 30000 });
await page.waitForTimeout(1200);
// живая вода с редкого врага
const w0 = await page.evaluate(() => {
  const s = window.KR.scene; s.state.water = 0;
  let got = 0;
  for (let i = 0; i < 12; i++) { const e = s.spawnEnemy('volkolak', 'rare', s.player.x + 300, s.player.y); if (e) s.damage(e, 1e7, false, {}); }
  got = s.state.water;
  // подготовка: обычный предмет в котомке, вода 10
  const L = window.KR.loot; const st = s.state;
  st.inventory[0] = L.rollItem(5, 'normal', 'weapon'); st.inventory[1] = L.rollItem(5, 'magic', 'ring'); st.inventory[2] = L.makeUnique('solovei', 6);
  for (const e of s.enemies) if (!e.dead) s.damage(e, 1e7, false, {});
  st.equipment.weapon = L.rollItem(s.zoneLevel - 1, 'magic', 'weapon'); s.applyStateChange();
  st.water = 10;
  return got;
});
ok(w0 >= 4, 'живая вода падает с редких врагов: ' + w0 + ' из 12');
// уники Акта II «Кистень Соловья» и «Оберег Мокоши» выпадают
const uq = await page.evaluate(() => {
  const L = window.KR.loot; const N = 40000;
  const cnt = (fn) => { const c = { solovei: 0, mokosh: 0, uniq: 0, n: 0 }; for (let i = 0; i < N; i++) { const d = fn(); for (const it of d) { c.n++; if (it.rarity === 'unique') { c.uniq++; if (it.uniqueId === 'solovei') c.solovei++; if (it.uniqueId === 'mokosh') c.mokosh++; } } } return c; };
  return {
    yaga: L.BOSS_UNIQUES[2],
    rare2: cnt(() => L.rollDrops('rare', 6, 0, 2)),
    champ2: cnt(() => L.rollDrops('rare', 6, 100, 2, true)),
    rare1: cnt(() => L.rollDrops('rare', 3, 0, 1)),
    likho2: cnt(() => [L.makeUnique(undefined, 6, 2)]),
  };
});
const pct = (x) => (100 * x / 40000).toFixed(2) + '%';
ok(uq.yaga.includes('solovei') && uq.yaga.includes('mokosh'), 'Баба-Яга: пул уников ' + uq.yaga.join(', '));
ok(uq.rare2.solovei > 0 && uq.rare2.mokosh > 0, 'редкие Акта II: Соловей ' + pct(uq.rare2.solovei) + ', Мокошь ' + pct(uq.rare2.mokosh) + ', уники всего ' + pct(uq.rare2.uniq));
ok(uq.champ2.uniq > uq.rare2.uniq * 1.5 && uq.champ2.solovei > 0, 'вожаки Акта II: уники ' + pct(uq.champ2.uniq) + ' против ' + pct(uq.rare2.uniq) + ' у редких');
ok(uq.likho2.solovei > 0 && uq.likho2.mokosh > 0, 'Лихо в Акте II: Соловей ' + pct(uq.likho2.solovei) + ', Мокошь ' + pct(uq.likho2.mokosh));
ok(uq.rare1.solovei === 0 && uq.rare1.mokosh === 0, 'в Акте I уники Акта II не выпадают');

await page.keyboard.press('i');
await page.waitForSelector('.inventory:not(.hidden) .forge');
ok(await page.isVisible('text=Живая вода: 10'), 'счётчик живой воды в окне персонажа');
const snap = () => page.evaluate(() => { const s = window.KR.scene, st = s.state; return { water: st.water, w: JSON.parse(JSON.stringify(st.equipment.weapon)), i0: JSON.parse(JSON.stringify(st.inventory[0])), i1: JSON.parse(JSON.stringify(st.inventory[1])), i2: st.inventory[2] && JSON.parse(JSON.stringify(st.inventory[2])), dps: s.d.weaponMax } });
let a = await snap();
// закалка надетого оружия
await page.click('[data-forge=temper]');
await page.hover('.eq-weapon');
await page.waitForTimeout(250);
if (shots) await page.screenshot({ path: shots + '/v5-forge-temper.png' });
await page.click('.eq-weapon');
let b = await snap();
ok(b.water === a.water - 1 && b.w.ilvl === a.w.ilvl + 2, 'закалка: ур. ' + a.w.ilvl + '→' + b.w.ilvl + ', вода ' + a.water + '→' + b.water);
ok(b.w.dmg[1] > a.w.dmg[1], 'закалка не уменьшает урон: ' + a.w.dmg + ' → ' + b.w.dmg);
// предел закалки
await page.evaluate(() => { const s = window.KR.scene; s.state.equipment.weapon.ilvl = s.zoneLevel + 3; });
await page.click('.eq-weapon');
let c = await snap();
ok(c.water === b.water, 'предел закалки не списывает воду');
// возвышение обычного → магический
await page.click('[data-forge=temper]'); // снять режим
await page.click('[data-forge=ascend]');
await page.click('.inv-grid .cell >> nth=0');
c = await snap();
ok(c.i0.rarity === 'magic' && c.i0.affixes.length === a.i0.affixes.length + 1 && c.water === b.water - 3, 'возвышение: обычный → магический, свойств ' + a.i0.affixes.length + '→' + c.i0.affixes.length);
// магический → редкий
const w1 = c.water;
await page.click('[data-forge=ascend]').catch(() => {});
if (!(await page.isVisible('.forge-btn.on[data-forge=ascend]'))) await page.click('[data-forge=ascend]');
await page.click('.inv-grid .cell >> nth=1');
let d = await snap();
ok(d.i1.rarity === 'rare' && d.i1.affixes.length >= 3 && d.water === w1 - 3, 'возвышение: магический → редкий «' + d.i1.name + '», свойств ' + d.i1.affixes.length);
// перековка
await page.click('[data-forge=reroll]');
const before = d.i1.affixes.map((x) => x.stat).join(',');
await page.click('.inv-grid .cell >> nth=1');
let e = await snap();
ok(e.water === d.water - 2 && e.i1.affixes.length === d.i1.affixes.length, 'перековка: ' + before + ' → ' + e.i1.affixes.map((x) => x.stat).join(','));
// уникальный нельзя перековать
await page.evaluate(() => { window.KR.scene.state.water = 5; });
await page.click('[data-forge=reroll]').catch(() => {});
if (!(await page.isVisible('.forge-btn.on[data-forge=reroll]'))) await page.click('[data-forge=reroll]');
await page.click('.inv-grid .cell >> nth=2');
let f = await snap();
ok(f.water === 5 && (await page.isVisible('text=Уникальный предмет можно только закалить')), 'уникальный не перековывается, вода не списана');
await page.hover('.inv-grid .cell >> nth=2');
await page.waitForTimeout(250);
if (shots) await page.screenshot({ path: shots + '/v5-forge-unique.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
ok(!(await page.isVisible('.forge-btn.on')) && (await page.isVisible('.inventory .forge')), 'Esc снимает режим кузни, окно остаётся открытым');
await page.mouse.move(600, 650);
await page.waitForTimeout(200);
if (shots) await page.screenshot({ path: shots + '/v5-forge.png' });
// сохранение
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.includes('koschei')) || '') || '{}').water);
ok(saved === e.water, 'живая вода сохраняется: ' + saved);
ok(errors.length === 0, 'ошибок консоли: ' + errors.length + ' ' + errors.slice(0, 2).join(' | '));
console.log(JSON.stringify({ fail: fail.length }));
await browser.close();
process.exit(fail.length ? 1 : 0);
