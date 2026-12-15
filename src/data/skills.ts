import type { Flag } from './stats';

export type SkillId = 'staff' | 'dash' | 'thunder' | 'feather';

export interface SkillUpgrade { name: string; desc: string; flag: Flag; }

export interface SkillDef {
  id: SkillId;
  name: string;
  keyHint: string;
  unlockLevel: number;
  mana: number;
  cooldown: number;      // секунды (для удара посохом — длительность удара)
  dmgMult: number;       // множитель урона оружия
  desc: string;
  upgrades: [SkillUpgrade, SkillUpgrade];
}

export const SKILL_UPGRADE_LEVEL = 8;

export const SKILLS: Record<SkillId, SkillDef> = {
  staff: {
    id: 'staff', name: 'Удар посохом', keyHint: 'ЛКМ', unlockLevel: 1, mana: 0, cooldown: 0.55, dmgMult: 1.0,
    desc: 'Ближний удар по сектору 120°. 100% урона оружия.',
    upgrades: [
      { name: 'Вихрь', desc: 'Удар по кругу 360°', flag: 'staffCircle' },
      { name: 'Тяжёлый посох', desc: 'Каждый третий удар оглушает на 0,4 с', flag: 'staffStun3' },
    ],
  },
  dash: {
    id: 'dash', name: 'Шаг Ветра', keyHint: 'Пробел', unlockLevel: 2, mana: 0, cooldown: 4, dmgMult: 0,
    desc: 'Рывок к курсору на 5 клеток, 0,2 с неуязвимости.',
    upgrades: [
      { name: 'Два вихря', desc: 'Два заряда рывка', flag: 'extraDash' },
      { name: 'Студёный след', desc: 'След замедляет врагов на 30%', flag: 'dashSlowTrail' },
    ],
  },
  thunder: {
    id: 'thunder', name: 'Перунов гром', keyHint: 'ПКМ / Q', unlockLevel: 3, mana: 18, cooldown: 1.5, dmgMult: 2.2,
    desc: 'Молния бьёт в точку через 0,6 с. Радиус 2,5 клетки, 220% урона.',
    upgrades: [
      { name: 'Гроза', desc: 'Радиус +30%', flag: 'thunderRadius' },
      { name: 'Цепная молния', desc: 'Перекидывается на 2 соседние цели', flag: 'thunderChain' },
    ],
  },
  feather: {
    id: 'feather', name: 'Жар-перо', keyHint: 'E', unlockLevel: 5, mana: 12, cooldown: 0.4, dmgMult: 1.4,
    desc: 'Огненный снаряд, 140% урона, поджигает цель на 3 с.',
    upgrades: [
      { name: 'Калёное перо', desc: '+1 пробитие', flag: 'featherPierce' },
      { name: 'Веер перьев', desc: 'Разделяется на 3 пера веером', flag: 'featherFan' },
    ],
  },
};

export const SKILL_ORDER: SkillId[] = ['staff', 'dash', 'thunder', 'feather'];
