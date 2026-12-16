import { AFFIXES } from '../data/affixes';
import { BASES, BASE_BY_ID, RARE_ITEM_A, RARE_ITEM_B, RUNES, UNIQUES, UNIQUE_BY_ID, type Item, type RuneId, type Slot } from '../data/items';

/** Временная прибавка к шансу руны (святилище Чура). */
let runeBonus = 0;
export function setRuneBonus(v: number) { runeBonus = v; }
/** Предмет с гарантированной руной. */
export function rollRuneItem(ilvl: number): Item {
  const it = rollItem(ilvl, Math.random() < 0.4 ? 'rare' : 'magic', Math.random() < 0.6 ? 'weapon' : 'ring');
  it.rune = it.rune ?? pick(Object.keys(RUNES) as RuneId[]);
  return it;
}
import type { Flag, StatBlock, StatKey } from '../data/stats';
import type { Rarity } from '../data/constants';
import { pick, rndInt, shuffle, uid, weighted } from './rng';

export type DropSource = 'normal' | 'magic' | 'rare' | 'chest';

export function rollAffixValue(stat: StatKey, ilvl: number): number {
  const a = AFFIXES.find((x) => x.stat === stat)!;
  const k = 1 + a.perLevel * (ilvl - 1);
  const v = (a.min + Math.random() * (a.max - a.min)) * k;
  const d = a.decimals ?? 0;
  const p = Math.pow(10, d);
  return Math.max(d ? 0.1 : 1, Math.round(v * p) / p);
}

export function rollItem(ilvl: number, rarity: Exclude<Rarity, 'unique'>, slot?: Slot): Item {
  const s: Slot = slot ?? weighted([['weapon', 35], ['armor', 30], ['ring', 35]] as const);
  const pool = BASES.filter((b) => b.slot === s && b.minLevel <= ilvl + 1);
  // чем выше уровень предмета, тем чаще лучшая база
  const base = weighted(pool.map((b) => [b, 1 + b.minLevel * 0.6] as const));
  const n = rarity === 'normal' ? 0 : rarity === 'magic' ? rndInt(1, 2) : rndInt(3, 5);
  const options = shuffle(AFFIXES.filter((a) => a.slots.includes(s)).map((a) => a.stat));
  const affixes = options.slice(0, n).map((stat) => ({ stat, value: rollAffixValue(stat, ilvl) }));
  const name = rarity === 'rare' ? `${pick(RARE_ITEM_A)} ${pick(RARE_ITEM_B)}` : base.name;
  const it: Item = { uid: uid(), baseId: base.id, name, slot: s, rarity, ilvl, dmg: base.dmg, armor: base.armor, affixes };
  const runeChance = rarity === 'rare' ? 0.22 : rarity === 'magic' ? 0.07 : 0;
  if (s !== 'armor' && Math.random() < runeChance + runeBonus) it.rune = pick(Object.keys(RUNES) as RuneId[]);
  return it;
}

export function makeUnique(id?: string, ilvl = 1): Item {
  const u = id ? UNIQUE_BY_ID[id] : pick(UNIQUES);
  const base = BASE_BY_ID[u.baseId];
  return {
    uid: uid(), baseId: base.id, name: u.name, slot: base.slot, rarity: 'unique', ilvl,
    dmg: u.dmg ?? base.dmg, armor: u.armor ?? base.armor,
    affixes: Object.entries(u.stats).map(([stat, value]) => ({ stat: stat as StatKey, value: value as number })),
    uniqueId: u.id,
  };
}

/** Сколько и каких предметов выпадает с врага. itemFind — % к шансу. */
export function rollDrops(source: DropSource, ilvl: number, itemFind: number): Item[] {
  const f = 1 + itemFind / 100;
  const out: Item[] = [];
  const roll = (table: readonly (readonly [Rarity, number])[]) => {
    const r = weighted(table);
    out.push(r === 'unique' ? makeUnique(undefined, ilvl) : rollItem(ilvl, r));
  };
  if (source === 'normal') {
    if (Math.random() < 0.04 * f) roll([['normal', 55], ['magic', 42], ['rare', 3]]);
  } else if (source === 'magic') {
    if (Math.random() < 0.25 * f) roll([['normal', 30], ['magic', 58], ['rare', 12]]);
  } else if (source === 'rare') {
    roll([['magic', 60], ['rare', 37], ['unique', 3]]);
    if (Math.random() < 0.35 * f) roll([['magic', 70], ['rare', 30]]);
  } else if (source === 'chest') {
    roll([['magic', 70], ['rare', 30]]);
    roll([['normal', 30], ['magic', 55], ['rare', 15]]);
  }
  return out;
}

export function itemStats(item: Item): StatBlock {
  const out: StatBlock = {};
  const base = BASE_BY_ID[item.baseId];
  if (base?.implicit) for (const [k, v] of Object.entries(base.implicit)) out[k as StatKey] = (out[k as StatKey] ?? 0) + (v as number);
  for (const a of item.affixes) out[a.stat] = (out[a.stat] ?? 0) + a.value;
  return out;
}

export function itemFlags(item: Item): Flag[] {
  const f: Flag[] = item.uniqueId ? [...(UNIQUE_BY_ID[item.uniqueId]?.flags ?? [])] : [];
  if (item.rune) f.push(item.rune);
  return f;
}

export function baseOf(item: Item) { return BASE_BY_ID[item.baseId]; }
