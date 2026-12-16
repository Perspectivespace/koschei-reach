// Модель прогрессии: опыт и уровень героя, добыча и экипировка, DPS/EHP против переписи врагов.
// Сборка и запуск: npx rolldown scripts/sim/progress.ts --file /tmp/sim.mjs --platform node && node /tmp/sim.mjs census.json
import { readFileSync } from 'node:fs';
import { computeDerived, summary } from '../../src/game/stats';
import { rollDrops } from '../../src/game/loot';
import { xpToNext } from '../../src/data/xp';
import { ZONES } from '../../src/data/zones';
import { PASSIVE_BY_ID } from '../../src/data/passives';
import type { Item, EquipSlot } from '../../src/data/items';
import type { GameState } from '../../src/game/state';

const census: { act: number; map: number; zl: number; enemies: number; avgHpNormal: number; avgDmgNormal: number; maxDmg: number; totalHp: number; xp: number }[] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const RUNS = 300, KILL = 0.85;
// типичная сборка «гром + огонь», как в dev-режимах
const PATH = ['thunder_e1', 'thunder_m1', 'thunder_m2', 'thunder_nM', 'fire_e1', 'fire_m1', 'root_e1', 'root_m1', 'wind_e1', 'wind_m1', 'thunder_r1', 'thunder_r2', 'thunder_nR', 'fire_m2', 'fire_nM', 'root_l1', 'root_l2', 'thunder_l1', 'thunder_l2'].filter((id) => PASSIVE_BY_ID[id]);

function fresh(): GameState {
  return { level: 1, xp: 0, passives: [], bonusPoints: 0, upgrades: {}, equipment: { weapon: null, armor: null, ring1: null, ring2: null }, alt: {}, choices: {} } as unknown as GameState;
}
const score = (st: GameState) => { const d = computeDerived(st); const s = summary(d); return { dps: s.meleeDps * 0.5 + (s.thunderHit / 1.5) * 0.5, ehp: s.defense, lvl: st.level }; };
function tryEquip(st: GameState, it: Item) {
  const slots: EquipSlot[] = it.slot === 'ring' ? ['ring1', 'ring2'] : [it.slot as EquipSlot];
  for (const sl of slots) {
    const before = score(st); const old = st.equipment[sl];
    st.equipment[sl] = it;
    const after = score(st);
    // игрок берёт вещь, если она добавляет урон или живучесть без сильного провала другого
    const gain = after.dps / before.dps + after.ehp / before.ehp;
    if (gain > 2.02) return true;
    st.equipment[sl] = old;
  }
  return false;
}
function addXp(st: GameState, n: number) { st.xp += n; while (st.xp >= xpToNext(st.level)) { st.xp -= xpToNext(st.level); st.level++; } st.passives = PATH.slice(0, st.level - 1 + st.bonusPoints); }

const acc: Record<string, { lvl: number; dps: number; ehp: number; wmax: number; n: number }> = {};
for (let r = 0; r < RUNS; r++) {
  const st = fresh();
  for (const c of census) {
    const key = c.act + '.' + c.map;
    // состояние на входе в карту
    const sc = score(st); const d = computeDerived(st);
    const a = (acc[key] ??= { lvl: 0, dps: 0, ehp: 0, wmax: 0, n: 0 });
    a.lvl += st.level; a.dps += sc.dps; a.ehp += sc.ehp; a.wmax += d.weaponMax; a.n++;
    // добыча с карты: ~70% обычных, ~25% магических, 1 редкий + сундук
    const kills = Math.round(c.enemies * KILL);
    const drops: Item[] = [];
    for (let k = 0; k < kills * 0.7; k++) drops.push(...rollDrops('normal', c.zl, 0));
    for (let k = 0; k < kills * 0.25; k++) drops.push(...rollDrops('magic', c.zl, 0));
    drops.push(...rollDrops('rare', c.zl, 0), ...rollDrops('chest', c.zl, 0));
    for (const it of drops) tryEquip(st, it);
    addXp(st, c.xp * KILL);
    if (c.map === 2) { // босс акта
      const z = ZONES[c.act - 1];
      addXp(st, z.boss.xp); st.bonusPoints++; st.passives = PATH.slice(0, st.level - 1 + st.bonusPoints);
      for (const it of rollDrops('rare', c.zl + 1, 0).concat(rollDrops('rare', c.zl + 1, 0))) tryEquip(st, it);
    }
  }
}
const rows = census.map((c) => {
  const a = acc[c.act + '.' + c.map];
  const lvl = a.lvl / a.n, dps = a.dps / a.n, ehp = a.ehp / a.n;
  return { map: c.act + '.' + (c.map + 1), zl: c.zl, heroLvl: +lvl.toFixed(1), weaponMax: +(a.wmax / a.n).toFixed(1), dps: +dps.toFixed(1), ehp: Math.round(ehp),
    ttkNormal: +(c.avgHpNormal / dps).toFixed(2), mapWorkSec: Math.round(c.totalHp * KILL / dps), hitsToDie: +(ehp / c.avgDmgNormal).toFixed(1), hitsToDieMax: +(ehp / c.maxDmg).toFixed(1) };
});
console.table(rows);
