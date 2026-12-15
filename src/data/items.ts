import type { Flag, StatBlock, StatKey } from './stats';

export type Slot = 'weapon' | 'armor' | 'ring';
export type EquipSlot = 'weapon' | 'armor' | 'ring1' | 'ring2';
export type WeaponType = 'staff' | 'axe' | 'mace';

export interface BaseDef {
  id: string;
  name: string;
  slot: Slot;
  weaponType?: WeaponType;
  dmg?: [number, number];
  armor?: number;
  implicit?: StatBlock;
  minLevel: number;
  icon: string;
}

export const BASES: BaseDef[] = [
  { id: 'staff1', name: 'Ясеневый посох', slot: 'weapon', weaponType: 'staff', dmg: [6, 10], implicit: { spellPct: 10 }, minLevel: 1, icon: 'staff' },
  { id: 'staff2', name: 'Резной посох', slot: 'weapon', weaponType: 'staff', dmg: [9, 14], implicit: { spellPct: 12 }, minLevel: 4, icon: 'staff' },
  { id: 'staff3', name: 'Посох волхва', slot: 'weapon', weaponType: 'staff', dmg: [12, 19], implicit: { spellPct: 15 }, minLevel: 8, icon: 'staff' },
  { id: 'axe1', name: 'Плотницкий топор', slot: 'weapon', weaponType: 'axe', dmg: [7, 11], implicit: { meleePct: 12 }, minLevel: 1, icon: 'axe' },
  { id: 'axe2', name: 'Бородовидный топор', slot: 'weapon', weaponType: 'axe', dmg: [11, 16], implicit: { meleePct: 15 }, minLevel: 5, icon: 'axe' },
  { id: 'mace1', name: 'Дубина', slot: 'weapon', weaponType: 'mace', dmg: [7, 12], implicit: { stunChance: 8 }, minLevel: 1, icon: 'mace' },
  { id: 'mace2', name: 'Шестопёр', slot: 'weapon', weaponType: 'mace', dmg: [11, 17], implicit: { stunChance: 10 }, minLevel: 5, icon: 'mace' },
  { id: 'armor1', name: 'Льняная рубаха', slot: 'armor', armor: 8, minLevel: 1, icon: 'armor' },
  { id: 'armor2', name: 'Овчинный тулуп', slot: 'armor', armor: 18, minLevel: 3, icon: 'armor' },
  { id: 'armor3', name: 'Кольчуга', slot: 'armor', armor: 30, minLevel: 6, icon: 'armor' },
  { id: 'ring1', name: 'Медное кольцо', slot: 'ring', implicit: { maxHp: 8 }, minLevel: 1, icon: 'ring' },
  { id: 'ring2', name: 'Серебряное кольцо', slot: 'ring', implicit: { maxMana: 8 }, minLevel: 1, icon: 'ring' },
  { id: 'ring3', name: 'Костяное кольцо', slot: 'ring', implicit: { critChance: 2 }, minLevel: 3, icon: 'ring' },
  { id: 'ring4', name: 'Янтарное кольцо', slot: 'ring', implicit: { fireDmgPct: 8 }, minLevel: 4, icon: 'ring' },
];

export const BASE_BY_ID: Record<string, BaseDef> = Object.fromEntries(BASES.map((b) => [b.id, b]));

export interface UniqueDef {
  id: string;
  name: string;
  baseId: string;
  dmg?: [number, number];
  armor?: number;
  stats: StatBlock;
  flags: Flag[];
  effect: string;   // описание особого эффекта
  lore: string;
}

// Образцы уникальных предметов (раздел 6)
export const UNIQUES: UniqueDef[] = [
  { id: 'igla', name: 'Игла Кощеева', baseId: 'staff3', dmg: [11, 17], stats: { critDmgPct: 40 }, flags: ['koscheiNeedle'],
    effect: 'Убийство редкого врага даёт 3 с неуязвимости (перезарядка 20 с)', lore: 'Смерть его на конце иглы…' },
  { id: 'likho', name: 'Жезл Лихо Одноглазого', baseId: 'staff2', dmg: [10, 15], stats: { spellPct: 30, missChance: 20, maxHpPct: -10 }, flags: [],
    effect: 'Враги промахиваются на 20% чаще', lore: 'Не буди лихо, пока оно тихо.' },
  { id: 'perun', name: 'Топор Перуна', baseId: 'axe2', dmg: [12, 18], stats: { meleePct: 35 }, flags: ['perunChain'],
    effect: '15% шанс вызвать цепную молнию при ударе', lore: 'Гром гремит — Перун рубит.' },
  { id: 'pero', name: 'Перо Жар-птицы', baseId: 'ring4', stats: { pierce: 1, fireDmgPct: 20 }, flags: [],
    effect: 'Снаряды пробивают на 1 цель больше', lore: 'Светло как днём, хоть и ночь кругом.' },
  { id: 'veles', name: 'Кольцо Велеса', baseId: 'ring1', stats: { leech: 4, itemFind: 15 }, flags: [],
    effect: 'Скотий бог щедр к своим', lore: 'Велес хранит стада и богатство.' },
  { id: 'klubok', name: 'Клубок Путеводный', baseId: 'ring2', stats: { dashCdPct: 30 }, flags: ['dashSlowTrail'],
    effect: 'Рывок оставляет замедляющий след', lore: 'Куда клубок покатится, туда и ступай.' },
  { id: 'beregina', name: 'Рубаха Берегини', baseId: 'armor2', armor: 14, stats: {}, flags: ['bereginaBarrier'],
    effect: 'Барьер на 40 здоровья, восстанавливается через 6 с без урона', lore: 'Вышита обережным узором.' },
  { id: 'svyatogor', name: 'Кольчуга Святогора', baseId: 'armor3', armor: 30, stats: { armorPct: 80, moveSpeedPct: -15, meleePct: 20 }, flags: [],
    effect: 'Тяжела, как земная тяга', lore: 'Не держит её мать сыра земля.' },
];

export const UNIQUE_BY_ID: Record<string, UniqueDef> = Object.fromEntries(UNIQUES.map((u) => [u.id, u]));

export interface AffixRoll { stat: StatKey; value: number; }

export interface Item {
  uid: string;
  baseId: string;
  name: string;
  slot: Slot;
  rarity: 'normal' | 'magic' | 'rare' | 'unique';
  ilvl: number;
  dmg?: [number, number];
  armor?: number;
  affixes: AffixRoll[];
  uniqueId?: string;
}

// Имена редких предметов: «Шёпот Омута», «Клык Нави»
export const RARE_ITEM_A = ['Гибель', 'Песнь', 'Зов', 'Шёпот', 'Клык', 'Слеза', 'Тень', 'Жар', 'Коготь', 'Вой', 'Сон', 'Оберег', 'Заговор', 'Печать'];
export const RARE_ITEM_B = ['Топи', 'Мрака', 'Нави', 'Ворона', 'Полыни', 'Омута', 'Луны', 'Кургана', 'Змея', 'Пепла', 'Тумана', 'Волхва', 'Лихолесья', 'Ветра'];
