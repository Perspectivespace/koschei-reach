// Автотест баланса босса: ?dev=boss, бот уворачивается от меток, бьёт в окна уязвимости.
// usage: node scripts/bossbot.mjs http://localhost:4173/ [runs=2] [speed=4] [miss=0.2] [mode=boss|yaga|koschei]
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:4173/';
const runs = +(process.argv[3] || 2), speed = +(process.argv[4] || 4), miss = +(process.argv[5] || 0.2);
const mode = process.argv[6] || 'boss';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const results = [];
for (let r = 0; r < runs; r++) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'dev=' + mode, { waitUntil: 'load' });
  await page.waitForFunction(() => window.KR && window.KR.scene && window.KR.scene.boss && window.KR.scene.boss.active, null, { timeout: 30000 });
  const res = await page.evaluate(({ speed, miss }) => new Promise((resolve) => {
    const s = window.KR.scene, p = s.player, b = s.boss, ptr = s.input.activePointer;
    const M = { taken: 0, hits: 0, deaths: 0, flasks: 0, minHp: 1, phaseT: {}, byAtk: {}, t0: s.gameTime, lvl: s.state.level, maxHp: s.d.maxHp, bossHp: b.maxHp, armor: s.d.armor };
    const origHurt = s.hurtPlayer.bind(s);
    s.hurtPlayer = (a, o) => { const d = origHurt(a, o); M.taken += d; if (d > 0 && !o.dot) M.hits++; const k = o.bossName || (o.source ? o.source.name : o.kind); M.byAtk[k] = (M.byAtk[k] || 0) + d; M.minHp = Math.min(M.minHp, p.hp / s.d.maxHp); return d; };
    s.playerDie = () => { M.deaths++; p.hp = s.d.maxHp; p.flask = 3; p.iframes = 1.5; };
    const origFlask = s.useFlask.bind(s); s.useFlask = () => { const f = p.flask; origFlask(); if (p.flask < f) M.flasks++; };
    const ignored = new WeakMap();
    s.tweens.timeScale = speed; s.time.timeScale = speed;
    const aimAt = (x, y) => { ptr.position.x = x - s.camX; ptr.position.y = y - s.camY; };
    function step() {
      if (b.dead || p.dead) return;
      let tgt = b;
      for (const e of s.enemies) if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 160) { tgt = e; break; }
      const vessel = s.enemies.find((e) => !e.dead && e.def.behavior === 'vessel');
      if (vessel) { tgt = vessel; M.vesselT = (M.vesselT || 0) + 0.05; }
      let mvx = 0, mvy = 0, danger = false, urgent = false;
      for (const t of s.teles) {
        if (t.friendly || t.cancelled) continue;
        if (!ignored.has(t)) ignored.set(t, Math.random() < miss);
        if (ignored.get(t) || t.t < 0.28) continue;
        const rem = t.dur - t.t; let inside = false, ex = 0, ey = 0;
        if (t.kind === 'circle') { const d = Math.hypot(p.x - t.x, p.y - t.y) || 1; if (d < t.r + p.r + 15) { inside = true; ex = (p.x - t.x) / d; ey = (p.y - t.y) / d; } }
        else if (t.kind === 'sector') { if (s.inSector(p.x, p.y, t.x, t.y, t.r + p.r + 20, t.angle, t.arc + 0.3)) { inside = true; const d = Math.hypot(p.x - t.x, p.y - t.y) || 1; ex = (p.x - t.x) / d; ey = (p.y - t.y) / d; } }
        else if (s.inLine(p.x, p.y, t.x, t.y, t.angle, t.len, t.width / 2 + p.r + 12)) { inside = true; const c = Math.cos(t.angle), sn = Math.sin(t.angle); const side = ((p.x - t.x) * -sn + (p.y - t.y) * c) >= 0 ? 1 : -1; ex = -sn * side; ey = c * side; }
        if (inside) { danger = true; mvx += ex; mvy += ey; if (rem < 0.3) urgent = true; }
      }
      const dB = Math.hypot(b.x - p.x, b.y - p.y) || 1;
      if (!danger) {
        if (b.inFlood && b.inFlood(p.x, p.y)) {
          let best = null, bd = 1e9; for (const is of b.islands) { const d = Math.hypot(is.x - p.x, is.y - p.y); if (d < bd) { bd = d; best = is; } }
          if (best) { mvx = (best.x - p.x) / bd; mvy = (best.y - p.y) / bd; }
        } else if (tgt !== b) {
          const d = Math.hypot(tgt.x - p.x, tgt.y - p.y) || 1; if (d > 80) { mvx = (tgt.x - p.x) / d; mvy = (tgt.y - p.y) / d; }
        } else if (b.state === 'recover' || b.state === 'transition') {
          if (dB > 95) { mvx = (b.x - p.x) / dB; mvy = (b.y - p.y) / dB; }
        } else if (dB < 200) { mvx = -(b.x - p.x) / dB; mvy = -(b.y - p.y) / dB; }
        else if (dB > 320) { mvx = (b.x - p.x) / dB; mvy = (b.y - p.y) / dB; }
        if (b.inFlood && b.phase === 2 && !b.inFlood(p.x, p.y) && b.inFlood(p.x + mvx * 40, p.y + mvy * 40)) { mvx = 0; mvy = 0; }
      }
      s.keys.clear();
      const L = Math.hypot(mvx, mvy);
      if (L > 0.01) { mvx /= L; mvy /= L; if (mvx > 0.35) s.keys.add('right'); if (mvx < -0.35) s.keys.add('left'); if (mvy > 0.35) s.keys.add('down'); if (mvy < -0.35) s.keys.add('up'); }
      if (urgent && p.charges > 0 && L > 0.01) { aimAt(p.x + mvx * 200, p.y - 20 + mvy * 200); p.aim = Math.atan2(mvy, mvx); s.castDash(); }
      aimAt(tgt.x, tgt.y - (tgt.isBoss ? 40 : 15));
      if (p.hp < s.d.maxHp * 0.45 && p.healT <= 0) s.useFlask();
      const dT = Math.hypot(tgt.x - p.x, tgt.y - p.y);
      if (dT < 125) s.castStaff();
      if (dT < 400 && p.cd.thunder <= 0 && p.mana >= 18) s.castThunder();
      else if (dT < 450 && p.cd.feather <= 0 && p.mana >= 30) s.castFeather();
    }
    let lastPhase = 1;
    const stepAll = () => {
      for (let i = 0; i < speed; i++) {
        step();
        if (i > 0) s.update(0, 50);
        if (b.phase !== lastPhase) { lastPhase = b.phase; M.phaseT[b.phase] = +(s.gameTime - M.t0).toFixed(1); }
      }
      const T = s.gameTime - M.t0;
      if (b.dead || T > 720) {
        resolve({ ...M, killed: b.dead, time: +T.toFixed(1), taken: Math.round(M.taken), minHp: +M.minHp.toFixed(2), windows: b.stats.windows, vesselT: +(M.vesselT || 0).toFixed(1), bossHpLeft: Math.max(0, Math.round(b.hp)), byAtk: Object.fromEntries(Object.entries(M.byAtk).map(([k, v]) => [k, Math.round(v)])) });
        return;
      }
      requestAnimationFrame(stepAll);
    };
    s.events.on('postupdate', () => {});
    requestAnimationFrame(stepAll);
  }), { speed, miss });
  res.errors = errors.length;
  console.log('run', r + 1, JSON.stringify(res));
  results.push(res);
  await page.close();
}
await browser.close();
