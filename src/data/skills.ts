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

export const SKILL_UPGRADE_LEVEL = 6;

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

/** Развилка навыков: на 3-м уровне — гром или вьюга (ПКМ/Q), на 5-м — перо или чур (E). */
export const SKILL_ALT: Partial<Record<SkillId, SkillDef & { icon: string }>> = {
  thunder: {
    id: 'thunder', name: 'Морозная вьюга', keyHint: 'ПКМ / Q', unlockLevel: 3, mana: 16, cooldown: 2.2, dmgMult: 1.6, icon: 'sk_ice',
    desc: 'Ледяная волна вокруг волхва: радиус 3 клетки, 160% урона, замедляет на 40%. Уже застуженных сковывает льдом на 0,8 с.',
    upgrades: [
      { name: 'Лютая стужа', desc: 'Радиус +30%', flag: 'thunderRadius' },
      { name: 'Ледяные иглы', desc: 'Выпускает 8 ледяных игл во все стороны', flag: 'thunderChain' },
    ],
  },
  feather: {
    id: 'feather', name: 'Чур-оберег', keyHint: 'E', unlockLevel: 5, mana: 26, cooldown: 6, dmgMult: 0.9, icon: 'sk_chur',
    desc: 'Ставит идол-оберег у курсора на 10 с: каждые 0,7 с бьёт молнией ближайшего врага (90% урона), рядом с ним волхв лечится на 2% здоровья в секунду.',
    upgrades: [
      { name: 'Крепкий чур', desc: 'Оберег стоит 16 с', flag: 'featherPierce' },
      { name: 'Два чура', desc: 'Ставит сразу два оберега', flag: 'featherFan' },
    ],
  },
};
export const SKILL_ICON: Record<SkillId, string> = { staff: 'sk_staff', dash: 'sk_wind', thunder: 'sk_thunder', feather: 'sk_feather' };
export function skillDef(st: { alt?: Partial<Record<SkillId, boolean>> }, id: SkillId): SkillDef {
  return (st.alt?.[id] && SKILL_ALT[id]) || SKILLS[id];
}
export function skillIcon(st: { alt?: Partial<Record<SkillId, boolean>> }, id: SkillId): string {
  const a = st.alt?.[id] ? SKILL_ALT[id] : undefined;
  return a ? a.icon : SKILL_ICON[id];
}
