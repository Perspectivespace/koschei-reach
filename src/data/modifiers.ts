// Свойства магических и редких врагов (раздел 4 prototype-content.md) + ауры чемпионов (этап 4)
export type ModId =
  | 'fast' | 'explosive' | 'vampire' | 'stone' | 'poison'
  | 'summoner' | 'fireTrail' | 'jumper' | 'navShield' | 'frost'
  | 'frostTrail' | 'mirror' | 'splitter' | 'hasteAura';

export interface ModDef { id: ModId; name: string; desc: string; tint?: number; aura?: number; }

export const MODIFIERS: Record<ModId, ModDef> = {
  fast: { id: 'fast', name: 'Быстрый', desc: '+40% скорости' },
  explosive: { id: 'explosive', name: 'Взрывной', desc: 'Взрывается при смерти через 0,8 с' },
  vampire: { id: 'vampire', name: 'Вампир', desc: 'Лечится на 25% от нанесённого урона', tint: 0xff8a8a },
  stone: { id: 'stone', name: 'Каменный', desc: '+50% брони, −15% скорости', tint: 0xb0b0a0 },
  poison: { id: 'poison', name: 'Ядовитый', desc: 'Атаки накладывают яд на 4 с', tint: 0x9cff7a },
  summoner: { id: 'summoner', name: 'Призыватель', desc: 'Каждые 8 с вызывает 2 упырей' },
  fireTrail: { id: 'fireTrail', name: 'Огненный след', desc: 'Оставляет горящую землю', tint: 0xffb070 },
  jumper: { id: 'jumper', name: 'Скакун', desc: 'Периодически прыгает на героя' },
  navShield: { id: 'navShield', name: 'Навий щит', desc: 'Щит на 30% здоровья, восстанавливается через 6 с' },
  frost: { id: 'frost', name: 'Морозко', desc: 'Попадание замедляет героя на 30% на 2 с', tint: 0x9fdcff },
  // ауры чемпионов: вся стая получает одно свойство, под ногами светится кольцо
  frostTrail: { id: 'frostTrail', name: 'Стужа', desc: 'Оставляет ледяной след, замедляющий героя', tint: 0xbfeaff, aura: 0x7fd8ff },
  mirror: { id: 'mirror', name: 'Зерцало', desc: 'Периодически поднимает зеркальный щит: отражает 30% урона', aura: 0xe8e8ff },
  splitter: { id: 'splitter', name: 'Двоедушник', desc: 'При смерти распадается на двух меньших', aura: 0x9cff7a },
  hasteAura: { id: 'hasteAura', name: 'Буйство', desc: '+30% скорости и атак всей стаи', aura: 0xff7a3a },
};

export const CHAMPION_MODS: ModId[] = ['frostTrail', 'mirror', 'splitter', 'hasteAura', 'vampire', 'fireTrail'];
export const AURA_COLOR = (m: ModId) => MODIFIERS[m].aura ?? MODIFIERS[m].tint ?? 0xffd36b;
