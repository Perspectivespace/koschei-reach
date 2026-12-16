// Частота колдовства ведьм: три ведьмы вокруг бессмертного героя, считаем начала замахов и метки. node scripts/witch.mjs <url>
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url + '?dev=map', { waitUntil: 'load' });
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.player, null, { timeout: 30000 });
await page.waitForTimeout(1000);
const res = await page.evaluate(async () => {
  const s = window.KR.scene, p = s.player;
  for (const e of s.enemies) if (!e.dead) s.damage(e, 1e7, false, {});
  const ws = [];
  for (let i = 0; i < 3; i++) { const a = i * 2.09; const e = s.spawnEnemy(i === 2 ? 'bayun' : 'vedma', 'normal', p.x + Math.cos(a) * 260, p.y + Math.sin(a) * 260); if (e) { e.aggro = true; ws.push(e); } }
  let windups = 0, teles = 0, t = 0; const was = ws.map(() => false); let seen = new Set(s.teles);
  const god = setInterval(() => { p.hp = s.d.maxHp; }, 50);
  while (t < 60) {
    await new Promise((r) => setTimeout(r, 50)); t += 0.05;
    ws.forEach((w, i) => { const wu = w.st === 'windup'; if (wu && !was[i]) windups++; was[i] = wu; });
    for (const tl of s.teles) if (!seen.has(tl)) { seen.add(tl); if (tl.swirl && !tl.friendly) teles++; }
    if (seen.size > 500) seen = new Set(s.teles);
  }
  clearInterval(god);
  return { seconds: t, witches: ws.length, windups, curseTeles: teles, perWitchPerMin: +(windups / ws.length).toFixed(1) };
});
console.log(JSON.stringify(res), 'errors', errors.length);
await browser.close();
