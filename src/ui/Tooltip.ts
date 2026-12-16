import { RARITY_COLOR, RARITY_NAME } from '../data/constants';
import { RUNES, UNIQUE_BY_ID, type Item } from '../data/items';
import { LOWER_IS_BETTER, STAT_LABEL, STAT_SHORT, type StatKey } from '../data/stats';
import { baseOf, itemStats } from '../game/loot';
import { esc } from './dom';

const WTYPE: Record<string, string> = { staff: 'Посох', axe: 'Топор', mace: 'Булава' };
const SLOT_NAME: Record<string, string> = { weapon: 'Оружие', armor: 'Броня', ring: 'Кольцо' };

export function itemCard(it: Item, title?: string): string {
  const b = baseOf(it);
  const color = RARITY_COLOR[it.rarity];
  const typ = b.weaponType ? WTYPE[b.weaponType] : SLOT_NAME[it.slot];
  let s = `<div class="card r-${it.rarity}">`;
  if (title) s += `<div class="card-tag">${title}</div>`;
  s += `<div class="card-name" style="color:${color}">${esc(it.name)}</div>`;
  s += `<div class="card-type">${it.rarity === 'rare' || it.rarity === 'unique' ? esc(b.name) + ' · ' : ''}${RARITY_NAME[it.rarity]} · ${typ} · ур. ${it.ilvl}</div>`;
  if (it.dmg) s += `<div class="card-base">Урон: <b>${it.dmg[0]}–${it.dmg[1]}</b></div>`;
  if (it.armor) s += `<div class="card-base">Броня: <b>${it.armor}</b></div>`;
  if (b.implicit) for (const [k, v] of Object.entries(b.implicit)) s += `<div class="card-impl">${STAT_LABEL[k as StatKey](v as number)}</div>`;
  if (it.affixes.length) s += '<div class="card-sep"></div>';
  for (const a of it.affixes) s += `<div class="card-aff">${STAT_LABEL[a.stat](a.value)}</div>`;
  if (it.rune) {
    const r = RUNES[it.rune];
    s += `<div class="card-rune"><img src="assets/icons/${r.icon}.png" alt=""> <b>${esc(r.name)}</b>: ${esc(r.desc)}</div>`;
  }
  if (it.uniqueId) {
    const u = UNIQUE_BY_ID[it.uniqueId];
    s += `<div class="card-eff">${esc(u.effect)}</div><div class="card-lore">«${esc(u.lore)}»</div>`;
  }
  return s + '</div>';
}

export function compareBlock(it: Item, eq: Item | null, before: { meleeDps: number; thunderHit: number; defense: number }, after: { meleeDps: number; thunderHit: number; defense: number }): string {
  const a = itemStats(it), b = eq ? itemStats(eq) : {};
  const keys = new Set<StatKey>([...Object.keys(a), ...Object.keys(b)] as StatKey[]);
  const rows: string[] = [];
  const row = (label: string, delta: number, lowerBetter = false) => {
    if (Math.abs(delta) < 0.05) return;
    const good = lowerBetter ? delta < 0 : delta > 0;
    const v = Math.round(delta * 10) / 10;
    rows.push(`<div class="cmp-row ${good ? 'up' : 'down'}">${good ? '▲' : '▼'} ${label}: ${v > 0 ? '+' : ''}${String(v).replace('.', ',')}</div>`);
  };
  if (it.dmg || eq?.dmg) {
    const avgA = it.dmg ? (it.dmg[0] + it.dmg[1]) / 2 : 0, avgB = eq?.dmg ? (eq.dmg[0] + eq.dmg[1]) / 2 : 0;
    row('Средний урон оружия', avgA - avgB);
  }
  if (it.armor || eq?.armor) row('Броня (база)', (it.armor ?? 0) - (eq?.armor ?? 0));
  for (const k of keys) row(STAT_SHORT[k], (a[k] ?? 0) - (b[k] ?? 0), !!LOWER_IS_BETTER[k]);
  const pct = (x: number, y: number) => (y === 0 ? 0 : ((x - y) / y) * 100);
  const sumRow = (label: string, x: number, y: number) => {
    const p = pct(x, y);
    const cls = Math.abs(p) < 0.5 ? 'same' : p > 0 ? 'up' : 'down';
    return `<div class="cmp-sum ${cls}">${label}: ${Math.round(y)} → <b>${Math.round(x)}</b> ${cls === 'same' ? '' : (p > 0 ? '▲' : '▼') + ' ' + Math.abs(Math.round(p)) + '%'}</div>`;
  };
  let s = `<div class="cmp"><div class="cmp-title">По сравнению с надетым${eq ? '' : ' (слот пуст)'}</div>`;
  s += rows.length ? rows.join('') : '<div class="cmp-row same">Характеристики совпадают</div>';
  s += '<div class="card-sep"></div>';
  s += sumRow('Урон посохом в сек.', after.meleeDps, before.meleeDps);
  s += sumRow('Удар грома', after.thunderHit, before.thunderHit);
  s += sumRow('Живучесть', after.defense, before.defense);
  return s + '</div>';
}
