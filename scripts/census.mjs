// Перепись врагов по картам актов I–III (реальный спавнер): HP, урон, опыт. node scripts/census.mjs <url> [seeds=3]
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:4173/';
const seeds = +(process.argv[3] || 3);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
await page.goto(url + '?dev=map', { waitUntil: 'load' });
await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.player, null, { timeout: 30000 });
const XP = { normal: 10, magic: 30, rare: 80 };
const rows = [];
for (const act of [1, 2, 3]) for (let map = 0; map < 3; map++) {
  const acc = { n: 0, hp: 0, dmg: 0, xp: 0, hpN: 0, nN: 0, dmgN: 0, maxDmg: 0, ids: {} };
  for (let sd = 0; sd < seeds; sd++) {
    await page.evaluate(([act, map]) => { const s = window.KR.scene; s.state.act = act; s.state.mapIndex = map; s.state.endless = 0; s.scene.restart(); }, [act, map]);
    await page.waitForFunction(([act, map]) => { const s = window.KR.scene; return s.player && s.act === act && s.state.mapIndex === map && s.enemies.length > 10; }, [act, map], { timeout: 20000 });
    await page.waitForTimeout(300);
    const c = await page.evaluate((XP) => {
      const s = window.KR.scene; const out = { zl: s.zoneLevel, list: [] };
      for (const e of s.enemies) {
        if (e.minion || !e.countsForClear) continue;
        const xp = XP[e.rarity] * s.zone.xpMult * (1 + 0.1 * (s.zoneLevel - 1)) * (e.def.xp ?? 1) * (e.champion ? 1.5 : 1);
        out.list.push({ id: e.def.id, r: e.rarity, hp: e.maxHp + (e.maxShield || 0), dmg: e.dmg, xp });
      }
      return out;
    }, XP);
    acc.zl = c.zl;
    for (const e of c.list) { acc.n++; acc.hp += e.hp; acc.dmg += e.dmg; acc.xp += e.xp; acc.maxDmg = Math.max(acc.maxDmg, e.dmg); acc.ids[e.id] = (acc.ids[e.id] || 0) + 1; if (e.r === 'normal') { acc.nN++; acc.hpN += e.hp; acc.dmgN += e.dmg; } }
  }
  rows.push({ act, map, zl: acc.zl, enemies: +(acc.n / seeds).toFixed(0), avgHp: +(acc.hp / acc.n).toFixed(0), avgHpNormal: +(acc.hpN / acc.nN).toFixed(0), avgDmgNormal: +(acc.dmgN / acc.nN).toFixed(1), maxDmg: +acc.maxDmg.toFixed(1), totalHp: +(acc.hp / seeds).toFixed(0), xp: +(acc.xp / seeds).toFixed(0), top: Object.entries(acc.ids).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k).join(',') });
}
console.log(JSON.stringify(rows));
await browser.close();
