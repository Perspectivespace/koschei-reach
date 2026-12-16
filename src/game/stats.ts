import type { EquipSlot, Item, WeaponType } from '../data/items';
import { PASSIVE_BY_ID } from '../data/passives';
import { SKILLS, SKILL_UPGRADE_LEVEL, type SkillId } from '../data/skills';
import type { Flag, StatKey } from '../data/stats';
import { baseOf, itemFlags, itemStats } from './loot';
import type { GameState } from './state';

export type Stats = Record<StatKey, number>;

const ZERO: Stats = {
  maxHp: 0, maxHpPct: 0, maxMana: 0, hpRegen: 0, manaRegen: 0, armor: 0, armorPct: 0, moveSpeedPct: 0,
  dmgPct: 0, meleePct: 0, spellPct: 0, projPct: 0, fireDmgPct: 0, critChance: 0, critDmgPct: 0, atkSpeedPct: 0,
  igniteChance: 0, aoePct: 0, pierce: 0, dashCdPct: 0, evadeProj: 0, poisonRes: 0, resist: 0, dmgTakenPct: 0,
  fireFlat: 0, manaOnHit: 0, leech: 0, xpPct: 0, itemFind: 0, stunChance: 0, missChance: 0,
  lightningPct: 0, castSpeedPct: 0, evasion: 0, manaCostPct: 0, featherExtra: 0, thunderChains: 0, lifeOnKill: 0,
};

export interface Derived {
  s: Stats;               // суммарные модификаторы
  flags: Set<Flag>;
  maxHp: number;
  maxMana: number;
  armor: number;
  damageReduction: number; // от брони, 0..0.6
  moveSpeed: number;       // px/с
  weaponMin: number;
  weaponMax: number;
  weaponType: WeaponType | null;
  critChance: number;      // 0..1
  critMulti: number;
  dashCharges: number;
  evasion: number;         // 0..0.5, уклонение от любого удара
}

export function computeDerived(state: GameState, override?: { slot: EquipSlot; item: Item | null }): Derived {
  const s: Stats = { ...ZERO };
  const flags = new Set<Flag>();
  const add = (k: StatKey, v: number) => { s[k] += v; };

  const eq = { ...state.equipment };
  if (override) eq[override.slot] = override.item;
  for (const it of Object.values(eq)) {
    if (!it) continue;
    for (const [k, v] of Object.entries(itemStats(it))) add(k as StatKey, v as number);
    for (const f of itemFlags(it)) flags.add(f);
  }
  for (const id of state.passives) {
    const p = PASSIVE_BY_ID[id];
    if (!p) continue;
    for (const [k, v] of Object.entries(p.stats)) add(k as StatKey, v as number);
    for (const f of p.flags) flags.add(f);
  }
  if (state.level >= SKILL_UPGRADE_LEVEL) {
    for (const [sid, choice] of Object.entries(state.upgrades)) {
      if (choice === undefined) continue;
      flags.add(SKILLS[sid as SkillId].upgrades[choice].flag);
    }
  }
  if (flags.has('featherPierce')) s.pierce += 1;
  if (flags.has('svarog')) s.igniteChance *= 2;

  const lvl = state.level;
  const maxHp = Math.round((100 + 12 * (lvl - 1) + s.maxHp) * (1 + s.maxHpPct / 100));
  const maxMana = Math.round(40 + 4 * (lvl - 1) + s.maxMana);
  let armorFlat = s.armor;
  for (const it of Object.values(eq)) if (it?.armor) armorFlat += it.armor;
  const armor = flags.has('leshyPath') ? 0 : Math.max(0, Math.round(armorFlat * (1 + s.armorPct / 100)));
  const damageReduction = Math.min(0.6, armor / (armor + 90));
  const w = eq.weapon;
  const wb = w ? baseOf(w) : null;
  return {
    s, flags, maxHp, maxMana, armor, damageReduction,
    moveSpeed: 4.5 * 32 * Math.max(0.4, 1 + s.moveSpeedPct / 100),
    weaponMin: w?.dmg?.[0] ?? 3,
    weaponMax: w?.dmg?.[1] ?? 5,
    weaponType: wb?.weaponType ?? null,
    critChance: flags.has('svarog') ? 0 : Math.min(0.75, (5 + s.critChance) / 100),
    critMulti: 1.5 + s.critDmgPct / 100,
    dashCharges: flags.has('extraDash') ? 2 : 1,
    evasion: Math.min(0.5, s.evasion / 100),
  };
}

/** Средний урон удара посохом и «Перунова грома» — для сравнения предметов и окна персонажа. */
export function summary(d: Derived) {
  const avg = (d.weaponMin + d.weaponMax) / 2 + d.s.fireFlat;
  const critK = 1 + d.critChance * (d.critMulti - 1);
  const melee = avg * (1 + (d.s.dmgPct + d.s.meleePct) / 100) * critK * (1 + d.s.atkSpeedPct / 100) / 0.55;
  const spell = avg * 2.2 * (1 + (d.s.dmgPct + d.s.spellPct + d.s.lightningPct) / 100) * critK;
  const defense = d.maxHp / (1 - d.damageReduction) / (1 + d.s.dmgTakenPct / 100);
  return { meleeDps: melee, thunderHit: spell, defense };
}
