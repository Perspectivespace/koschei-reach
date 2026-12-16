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

/** Рост базового урона/брони с уровнем предмета: +6% урона и +7% брони за уровень сверх минимального уровня базы. */
export function baseScale(slot: Slot, ilvl: number, minLevel: number) {
  const over = Math.max(0, ilvl - minLevel);
  return slot === 'armor' ? 1 + 0.07 * over : 1 + 0.06 * over;
}
const scaleDmg = (d: [number, number] | undefined, k: number): [number, number] | undefined => (d ? [Math.round(d[0] * k), Math.round(d[1] * k)] : undefined);

export function rollItem(ilvl: number, rarity: Exclude<Rarity, 'unique'>, slot?: Slot): Item {
  const s: Slot = slot ?? weighted([['weapon', 35], ['armor', 30], ['ring', 35]] as const);
  const pool = BASES.filter((b) => b.slot === s && b.minLevel <= ilvl + 1);
  // чем выше уровень предмета, тем чаще лучшая база
  const base = weighted(pool.map((b) => [b, 1 + b.minLevel * 0.6] as const));
  const n = rarity === 'normal' ? 0 : rarity === 'magic' ? rndInt(1, 2) : rndInt(3, 5);
  const options = shuffle(AFFIXES.filter((a) => a.slots.includes(s)).map((a) => a.stat));
  const affixes = options.slice(0, n).map((stat) => ({ stat, value: rollAffixValue(stat, ilvl) }));
  const name = rarity === 'rare' ? `${pick(RARE_ITEM_A)} ${pick(RARE_ITEM_B)}` : base.name;
  const k = baseScale(s, ilvl, base.minLevel);
  const it: Item = { uid: uid(), baseId: base.id, name, slot: s, rarity, ilvl, dmg: scaleDmg(base.dmg, k), armor: base.armor ? Math.round(base.armor * k) : undefined, affixes };
  const runeChance = rarity === 'rare' ? 0.22 : rarity === 'magic' ? 0.07 : 0;
  if (s !== 'armor' && Math.random() < runeChance + runeBonus) it.rune = pick(Object.keys(RUNES) as RuneId[]);
  return it;
}

/** Случайные уники по актам: общие + уники акта (в Акте II — ещё «Кистень Соловья» и «Оберег Мокоши»). */
export const ACT_UNIQUES: Record<number, string[]> = {
  1: ['igla', 'likho', 'perun', 'pero', 'veles', 'klubok', 'beregina', 'svyatogor'],
  2: ['igla', 'likho', 'perun', 'pero', 'veles', 'klubok', 'beregina', 'svyatogor', 'solovei', 'mokosh'],
};
ACT_UNIQUES[3] = UNIQUES.map((u) => u.id);
/** Гарантированный уник со стража акта. */
export const BOSS_UNIQUES: Record<number, string[]> = {
  2: ['broom', 'bayunCoat', 'solovei', 'mokosh'],
  3: ['kladenets', 'koscheiRing', 'voevoda'],
};
export function randomUniqueId(act?: number): string {
  const pool = act ? ACT_UNIQUES[Math.min(3, Math.max(1, act))] : undefined;
  return pool ? pick(pool) : pick(UNIQUES).id;
}

export function makeUnique(id?: string, ilvl = 1, act?: number): Item {
  const u = UNIQUE_BY_ID[id ?? randomUniqueId(act)];
  const base = BASE_BY_ID[u.baseId];
  const k = baseScale(base.slot, ilvl, base.minLevel);
  const ua = u.armor ?? base.armor;
  return {
    uid: uid(), baseId: base.id, name: u.name, slot: base.slot, rarity: 'unique', ilvl,
    dmg: scaleDmg(u.dmg ?? base.dmg, k), armor: ua ? Math.round(ua * k) : undefined,
    affixes: Object.entries(u.stats).map(([stat, value]) => ({ stat: stat as StatKey, value: value as number })),
    uniqueId: u.id,
  };
}

/** Сколько и каких предметов выпадает с врага. itemFind — % к шансу. */
/** champion — вожак элитной пачки: +4% к шансу уники. act — для выбора пула случайных уников. */
export function rollDrops(source: DropSource, ilvl: number, itemFind: number, act?: number, champion = false): Item[] {
  const f = 1 + itemFind / 100;
  const out: Item[] = [];
  const roll = (table: readonly (readonly [Rarity, number])[]) => {
    const r = weighted(table);
    out.push(r === 'unique' ? makeUnique(undefined, ilvl, act) : rollItem(ilvl, r));
  };
  if (source === 'normal') {
    if (Math.random() < 0.04 * f) roll([['normal', 55], ['magic', 42], ['rare', 3]]);
  } else if (source === 'magic') {
    if (Math.random() < 0.25 * f) roll([['normal', 30], ['magic', 58], ['rare', 12]]);
  } else if (source === 'rare') {
    roll([['magic', 60], ['rare', 37], ['unique', 3]]);
    if (champion && Math.random() < 0.04) out.push(makeUnique(undefined, ilvl, act));
    if (Math.random() < 0.35 * f) roll([['magic', 70], ['rare', 30]]);
  } else if (source === 'chest') {
    roll([['magic', 70], ['rare', 30]]);
    roll([['normal', 30], ['magic', 55], ['rare', 15]]);
  }
  return out;
}

// ================== Кузня Сварога: живая вода ==================
export type ForgeAction = 'temper' | 'reroll' | 'ascend';
export const FORGE_COST: Record<ForgeAction, number> = { temper: 1, reroll: 2, ascend: 3 };
export const FORGE_INFO: Record<ForgeAction, { name: string; desc: string }> = {
  temper: { name: 'Закалить', desc: '+2 к уровню предмета: растут урон, броня и все свойства' },
  reroll: { name: 'Перековать', desc: 'Заменяет одно случайное свойство новым' },
  ascend: { name: 'Возвысить', desc: 'Обычный → магический → редкий; редкий получает ещё одно свойство (до 5)' },
};
/** Можно ли применить действие кузни; возвращает причину отказа или null. */
export function forgeCheck(it: Item, a: ForgeAction, areaLevel: number): string | null {
  if (a === 'temper') return it.ilvl >= areaLevel + 3 ? 'Уже закалён до предела этих земель (ур. ' + (areaLevel + 3) + ')' : null;
  if (it.rarity === 'unique') return 'Уникальный предмет можно только закалить';
  if (a === 'reroll') return it.affixes.length ? null : 'Нет свойств для перековки';
  if (a === 'ascend') return it.rarity === 'rare' && it.affixes.length >= 5 ? 'Больше свойств не вместить' : null;
  return null;
}
function newAffix(it: Item, ilvl: number) {
  const have = new Set(it.affixes.map((x) => x.stat));
  const opts = AFFIXES.filter((x) => x.slots.includes(it.slot) && !have.has(x.stat));
  if (!opts.length) return null;
  const stat = pick(opts).stat;
  return { stat, value: rollAffixValue(stat, ilvl) };
}
export function forgeApply(it: Item, a: ForgeAction): void {
  if (a === 'temper') {
    const base = BASE_BY_ID[it.baseId];
    const from = it.ilvl, to = it.ilvl + 2;
    const kb = baseScale(it.slot, to, base.minLevel) / baseScale(it.slot, from, base.minLevel);
    it.dmg = scaleDmg(it.dmg, kb);
    if (it.armor) it.armor = Math.round(it.armor * kb);
    for (const af of it.affixes) {
      const def = AFFIXES.find((x) => x.stat === af.stat);
      const per = def ? def.perLevel : 0.05;
      const k = (1 + per * (to - 1)) / (1 + per * (from - 1));
      const dcm = def?.decimals ?? 0, p = Math.pow(10, dcm);
      af.value = af.value < 0 ? af.value : Math.round(af.value * k * p) / p;
    }
    it.ilvl = to;
  } else if (a === 'reroll') {
    const i = Math.floor(Math.random() * it.affixes.length);
    const old = it.affixes.splice(i, 1)[0];
    const n = newAffix(it, it.ilvl);
    it.affixes.splice(i, 0, n ?? old);
  } else {
    const add = it.rarity === 'normal' ? 1 : it.rarity === 'magic' ? Math.max(1, 3 - it.affixes.length) + (Math.random() < 0.5 ? 1 : 0) : 1;
    if (it.rarity === 'normal') it.rarity = 'magic';
    else if (it.rarity === 'magic') { it.rarity = 'rare'; it.name = pick(RARE_ITEM_A) + ' ' + pick(RARE_ITEM_B); }
    for (let k = 0; k < add && it.affixes.length < 5; k++) { const n = newAffix(it, it.ilvl); if (n) it.affixes.push(n); }
  }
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
