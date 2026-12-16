import type { StatKey } from './stats';
import type { Slot } from './items';

export interface AffixDef {
  stat: StatKey;
  slots: Slot[];
  min: number;   // значение на уровне предмета 1
  max: number;
  perLevel: number; // прирост диапазона за уровень предмета (доля)
  decimals?: number;
}

// Пул свойств (раздел 6)
export const AFFIXES: AffixDef[] = [
  // Оружие
  { stat: 'dmgPct', slots: ['weapon'], min: 8, max: 14, perLevel: 0.1 },
  { stat: 'critChance', slots: ['weapon', 'ring'], min: 1, max: 4, perLevel: 0.05 },
  { stat: 'atkSpeedPct', slots: ['weapon'], min: 4, max: 9, perLevel: 0.05 },
  { stat: 'fireFlat', slots: ['weapon'], min: 1, max: 3, perLevel: 0.12 },
  { stat: 'manaOnHit', slots: ['weapon'], min: 1, max: 2, perLevel: 0.06 },
  { stat: 'spellPct', slots: ['weapon'], min: 6, max: 12, perLevel: 0.08 },
  { stat: 'lightningPct', slots: ['weapon', 'ring'], min: 6, max: 12, perLevel: 0.08 },
  { stat: 'fireDmgPct', slots: ['weapon', 'ring'], min: 6, max: 12, perLevel: 0.08 },
  { stat: 'castSpeedPct', slots: ['weapon', 'ring'], min: 4, max: 8, perLevel: 0.05 },
  { stat: 'critDmgPct', slots: ['weapon', 'ring'], min: 8, max: 16, perLevel: 0.06 },
  { stat: 'aoePct', slots: ['weapon'], min: 5, max: 10, perLevel: 0.04 },
  // Броня
  { stat: 'maxHp', slots: ['armor', 'ring'], min: 8, max: 16, perLevel: 0.12 },
  { stat: 'armor', slots: ['armor'], min: 4, max: 10, perLevel: 0.12 },
  { stat: 'resist', slots: ['armor'], min: 5, max: 10, perLevel: 0.05 },
  { stat: 'hpRegen', slots: ['armor'], min: 0.5, max: 1.5, perLevel: 0.1, decimals: 1 },
  { stat: 'moveSpeedPct', slots: ['armor', 'ring'], min: 3, max: 6, perLevel: 0.03 },
  // Кольца
  { stat: 'maxMana', slots: ['ring'], min: 5, max: 10, perLevel: 0.1 },
  { stat: 'leech', slots: ['ring'], min: 0.6, max: 1.5, perLevel: 0.04, decimals: 1 },
  { stat: 'xpPct', slots: ['ring'], min: 3, max: 6, perLevel: 0.04 },
  { stat: 'lifeOnKill', slots: ['armor', 'ring'], min: 1, max: 3, perLevel: 0.08 },
];
