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
  { id: 'staff4', name: 'Посох из морёного дуба', slot: 'weapon', weaponType: 'staff', dmg: [15, 24], implicit: { spellPct: 18 }, minLevel: 10, icon: 'staff' },
  { id: 'axe1', name: 'Плотницкий топор', slot: 'weapon', weaponType: 'axe', dmg: [7, 11], implicit: { meleePct: 12 }, minLevel: 1, icon: 'axe' },
  { id: 'axe2', name: 'Бородовидный топор', slot: 'weapon', weaponType: 'axe', dmg: [11, 16], implicit: { meleePct: 15 }, minLevel: 5, icon: 'axe' },
  { id: 'axe3', name: 'Секира-чекан', slot: 'weapon', weaponType: 'axe', dmg: [14, 21], implicit: { meleePct: 18 }, minLevel: 9, icon: 'axe' },
  { id: 'mace1', name: 'Дубина', slot: 'weapon', weaponType: 'mace', dmg: [7, 12], implicit: { stunChance: 8 }, minLevel: 1, icon: 'mace' },
  { id: 'mace2', name: 'Шестопёр', slot: 'weapon', weaponType: 'mace', dmg: [11, 17], implicit: { stunChance: 10 }, minLevel: 5, icon: 'mace' },
  { id: 'mace3', name: 'Палица-кистень', slot: 'weapon', weaponType: 'mace', dmg: [14, 22], implicit: { stunChance: 12 }, minLevel: 9, icon: 'mace' },
  { id: 'armor1', name: 'Льняная рубаха', slot: 'armor', armor: 8, minLevel: 1, icon: 'armor' },
  { id: 'armor2', name: 'Овчинный тулуп', slot: 'armor', armor: 18, minLevel: 3, icon: 'armor' },
  { id: 'armor3', name: 'Кольчуга', slot: 'armor', armor: 30, minLevel: 6, icon: 'armor' },
  { id: 'armor4', name: 'Зерцальный доспех', slot: 'armor', armor: 44, minLevel: 10, icon: 'armor' },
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
  // Акт II — Лихолесье
  { id: 'solovei', name: 'Кистень Соловья-Разбойника', baseId: 'mace2', dmg: [13, 20], stats: { atkSpeedPct: 18, stunChance: 10, critChance: 4 }, flags: [],
    effect: 'Свистнет — с дубов листья осыпаются', lore: 'Засел Соловей на девяти дубах.' },
  { id: 'mokosh', name: 'Оберег Мокоши', baseId: 'ring1', stats: { maxHp: 30, lifeOnKill: 4, resist: 12 }, flags: [],
    effect: 'Пряха судьбы бережёт свою нить', lore: 'Мокошь прядёт — смерть подождёт.' },
  { id: 'broom', name: 'Помело Бабы-Яги', baseId: 'staff3', dmg: [13, 20], stats: { castSpeedPct: 20, moveSpeedPct: 10 }, flags: ['yagaBroom'],
    effect: 'Шаг Ветра оставляет огненный след', lore: 'Пестом погоняет, помелом след заметает.' },
  { id: 'bayunCoat', name: 'Шуба Кота Баюна', baseId: 'armor2', armor: 24, stats: { evasion: 12, manaRegen: 2 }, flags: [],
    effect: '12% шанса уклониться от удара', lore: 'Мурлычет так, что враг засыпает на ходу.' },
  // Акт III — Кощеев Погост
  { id: 'kladenets', name: 'Меч-кладенец', baseId: 'axe2', dmg: [16, 23], stats: { meleePct: 40, critChance: 5 }, flags: ['kladenets'],
    effect: 'Каждый 4-й удар посылает рассекающую волну', lore: 'Сам рубит, сам сечёт.' },
  { id: 'koscheiRing', name: 'Перстень Кощея', baseId: 'ring3', stats: { spellPct: 35, lifeOnKill: 3, maxHpPct: -10 }, flags: ['unyielding'],
    effect: 'Смертельный удар оставляет 1 здоровья (раз в 30 с)', lore: 'Смерть его не здесь — она далеко.' },
  { id: 'voevoda', name: 'Броня навьего воеводы', baseId: 'armor3', armor: 46, stats: { armorPct: 50, maxHp: 40, dmgTakenPct: -8 }, flags: [],
    effect: 'Холодная, как могильный курган', lore: 'Воевода служил Кощею триста лет.' },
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
  /** Руна — меняет поведение навыка. */
  rune?: RuneId;
}

export type RuneId = 'runeIce' | 'runeFire' | 'runeThunder';
export const RUNES: Record<RuneId, { name: string; desc: string; icon: string }> = {
  runeIce: { name: 'Руна Мороза', desc: 'Посох раскалывает лёд: удары студят врагов, по застуженным +40% урона. Вьюга шире на 25%', icon: 'rune_ice' },
  runeFire: { name: 'Руна Жара', desc: 'Жар-перо взрывается при попадании (60% урона по области). Чур-оберег поджигает', icon: 'rune_fire' },
  runeThunder: { name: 'Руна Грома', desc: 'Шаг Ветра завершается разрядом молнии вокруг (120% урона)', icon: 'rune_thunder' },
};

// Имена редких предметов: «Шёпот Омута», «Клык Нави»
export const RARE_ITEM_A = ['Гибель', 'Песнь', 'Зов', 'Шёпот', 'Клык', 'Слеза', 'Тень', 'Жар', 'Коготь', 'Вой', 'Сон', 'Оберег', 'Заговор', 'Печать'];
export const RARE_ITEM_B = ['Топи', 'Мрака', 'Нави', 'Ворона', 'Полыни', 'Омута', 'Луны', 'Кургана', 'Змея', 'Пепла', 'Тумана', 'Волхва', 'Лихолесья', 'Ветра'];
