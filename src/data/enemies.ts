import type { ModId } from './modifiers';

export type EnemyId = 'upyr' | 'anchutka' | 'kikimora' | 'mavka' | 'volkolak' | 'leshy' | 'druzhinnik' | 'poludnitsa';
export type Behavior = 'melee' | 'bomber' | 'skirmisher' | 'ranged';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  hp: number;
  dmg: number;
  speed: number;       // клеток в секунду
  radius: number;      // px
  behavior: Behavior;
  mods: ModId[];
  texture: string;
  implemented: boolean; // false — враги следующих актов (этап 4)
}

const ALL_BUT_SUMMONER: ModId[] = ['fast', 'explosive', 'vampire', 'stone', 'poison', 'fireTrail', 'jumper', 'navShield', 'frost'];

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  upyr: { id: 'upyr', name: 'Упырь', hp: 30, dmg: 6, speed: 2.6, radius: 13, behavior: 'melee', mods: ALL_BUT_SUMMONER, texture: 'upyr', implemented: true },
  anchutka: { id: 'anchutka', name: 'Анчутка', hp: 18, dmg: 10, speed: 3.8, radius: 10, behavior: 'bomber', mods: ['fast', 'fireTrail', 'poison'], texture: 'anchutka', implemented: true },
  kikimora: { id: 'kikimora', name: 'Кикимора', hp: 40, dmg: 7, speed: 3.1, radius: 12, behavior: 'skirmisher', mods: ['fast', 'poison', 'vampire', 'frost'], texture: 'kikimora', implemented: true },
  mavka: { id: 'mavka', name: 'Мавка', hp: 28, dmg: 9, speed: 2.3, radius: 12, behavior: 'ranged', mods: ['summoner', 'navShield', 'frost', 'vampire'], texture: 'mavka', implemented: true },
  // Акты II–III — данные готовы, поведение и спрайты появятся на этапе 4
  volkolak: { id: 'volkolak', name: 'Волколак', hp: 80, dmg: 14, speed: 3.4, radius: 15, behavior: 'skirmisher', mods: ['jumper', 'fast', 'vampire', 'stone'], texture: 'upyr', implemented: false },
  leshy: { id: 'leshy', name: 'Леший-дубовик', hp: 220, dmg: 25, speed: 1.6, radius: 22, behavior: 'melee', mods: ['stone', 'navShield', 'summoner'], texture: 'upyr', implemented: false },
  druzhinnik: { id: 'druzhinnik', name: 'Навий дружинник', hp: 120, dmg: 16, speed: 2.4, radius: 15, behavior: 'melee', mods: ['navShield', 'stone', 'fireTrail'], texture: 'upyr', implemented: false },
  poludnitsa: { id: 'poludnitsa', name: 'Полудница', hp: 70, dmg: 12, speed: 2.8, radius: 13, behavior: 'ranged', mods: ['fast', 'explosive', 'summoner'], texture: 'mavka', implemented: false },
};

// Генерация имён редких врагов: «Упырь Гнилозуб», «Мавка Тихий Омут»
export const RARE_EPITHETS = [
  'Гнилозуб', 'Тихий Омут', 'Костогрыз', 'Чёрная Тина', 'Лунный Вой', 'Мокрая Коса', 'Кривой Коготь',
  'Болотный Шёпот', 'Студёная Кровь', 'Сизый Морок', 'Полынь', 'Чёртов Палец', 'Утопленник', 'Ряска',
  'Гнилая Лучина', 'Мёртвый Глаз', 'Плакун', 'Безродный', 'Тинник', 'Кость-в-Горле',
];
