import type { ModId } from './modifiers';

export type EnemyId =
  | 'upyr' | 'anchutka' | 'kikimora' | 'mavka' | 'vedma' | 'bolotnik' | 'idol' | 'sack' | 'likho'
  | 'volkolak' | 'leshy' | 'gus' | 'bayun'
  | 'druzhinnik' | 'poludnitsa' | 'voron' | 'kostomakh'
  | 'hare' | 'duck' | 'egg' | 'needle';

/**
 * melee — подходит и бьёт с меткой; bomber — подбегает и взрывается; skirmisher — выпад и отскок;
 * ranged — держит дистанцию и стреляет; caster — колдует метки на земле и телепортируется, если подойти;
 * charger — разгон по линии с долгой меткой; totem — неподвижный идол, щитит союзников рядом;
 * thief — убегает с добычей; brute — крупный враг/мини-босс с набором меченых атак;
 * guard — щит спереди, бьёт сильно; flyer — облетает героя и пикирует; vessel — сосуд смерти Кощея.
 */
export type Behavior = 'melee' | 'bomber' | 'skirmisher' | 'ranged' | 'caster' | 'charger' | 'totem' | 'thief' | 'brute' | 'guard' | 'flyer' | 'vessel';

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
  /** Кадр атласа props2 вместо спрайт-листа (идолы, сосуды Кощея). */
  frame?: string;
  scale?: number;
  xp?: number;         // множитель опыта
  /** Подсказка при первой встрече. */
  intro?: string;
  implemented: boolean;
}

const ALL_BUT_SUMMONER: ModId[] = ['fast', 'explosive', 'vampire', 'stone', 'poison', 'fireTrail', 'jumper', 'navShield', 'frost'];

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  upyr: { id: 'upyr', name: 'Упырь', hp: 30, dmg: 6, speed: 2.6, radius: 13, behavior: 'melee', mods: ALL_BUT_SUMMONER, texture: 'upyr', implemented: true },
  anchutka: { id: 'anchutka', name: 'Анчутка', hp: 18, dmg: 10, speed: 3.8, radius: 10, behavior: 'bomber', mods: ['fast', 'fireTrail', 'poison'], texture: 'anchutka', implemented: true,
    intro: 'Анчутка: подбегает и взрывается — отойди из красного круга' },
  kikimora: { id: 'kikimora', name: 'Кикимора', hp: 40, dmg: 7, speed: 3.1, radius: 12, behavior: 'skirmisher', mods: ['fast', 'poison', 'vampire', 'frost'], texture: 'kikimora', implemented: true },
  mavka: { id: 'mavka', name: 'Мавка', hp: 28, dmg: 9, speed: 2.3, radius: 12, behavior: 'ranged', mods: ['summoner', 'navShield', 'frost', 'vampire'], texture: 'mavka', implemented: true },
  vedma: { id: 'vedma', name: 'Болотная ведьма', hp: 34, dmg: 11, speed: 2.4, radius: 12, behavior: 'caster', mods: ['navShield', 'frost', 'summoner', 'fast'], texture: 'vedma', implemented: true,
    intro: 'Болотная ведьма: проклинает землю под ногами и исчезает, если подойти. Лови её молнией' },
  bolotnik: { id: 'bolotnik', name: 'Болотник', hp: 70, dmg: 13, speed: 2.1, radius: 15, behavior: 'charger', mods: ['stone', 'fast', 'frost', 'vampire'], texture: 'bolotnik', implemented: true,
    intro: 'Болотник: разгоняется по линии. Уйди вбок — и бей, пока он оглушён' },
  idol: { id: 'idol', name: 'Чёрный идол', hp: 90, dmg: 0, speed: 0, radius: 16, behavior: 'totem', mods: [], texture: 'props2', frame: 'skullpole', implemented: true,
    intro: 'Чёрный идол: даёт нечисти рядом навий щит. Разбей его первым' },
  sack: { id: 'sack', name: 'Анчутка с мешком', hp: 120, dmg: 0, speed: 3.3, radius: 11, behavior: 'thief', mods: [], texture: 'anchutka_sack', xp: 3, implemented: true },
  likho: { id: 'likho', name: 'Лихо одноглазое', hp: 520, dmg: 18, speed: 2.0, radius: 22, behavior: 'brute', mods: [], texture: 'likho', xp: 12, implemented: true },
  volkolak: { id: 'volkolak', name: 'Волколак', hp: 80, dmg: 13, speed: 3.4, radius: 15, behavior: 'charger', mods: ['jumper', 'fast', 'vampire', 'stone'], texture: 'volkolak', implemented: true,
    intro: 'Волколак: рвётся в бросок по линии — отскакивай вбок' },
  leshy: { id: 'leshy', name: 'Леший-дубовик', hp: 240, dmg: 20, speed: 1.6, radius: 22, behavior: 'brute', mods: ['stone', 'navShield', 'summoner'], texture: 'leshy', xp: 4, implemented: true,
    intro: 'Леший-дубовик: медленный, но бьёт по площади. Метки на земле — сигнал отойти' },
  gus: { id: 'gus', name: 'Гусь-лебедь', hp: 26, dmg: 9, speed: 4.2, radius: 11, behavior: 'flyer', mods: ['fast', 'frost', 'vampire'], texture: 'gus', implemented: true,
    intro: 'Гуси-лебеди: кружат и пикируют. Бей, когда снижаются' },
  bayun: { id: 'bayun', name: 'Кот Баюн', hp: 60, dmg: 12, speed: 2.8, radius: 13, behavior: 'caster', mods: ['fast', 'navShield', 'poison'], texture: 'bayun', implemented: true,
    intro: 'Кот Баюн: его песня усыпляет — не стой в кругах' },
  druzhinnik: { id: 'druzhinnik', name: 'Навий дружинник', hp: 130, dmg: 16, speed: 2.3, radius: 15, behavior: 'guard', mods: ['navShield', 'stone', 'fireTrail', 'vampire'], texture: 'druzhinnik', implemented: true,
    intro: 'Навий дружинник: щит спереди режет урон на 70%. Заходи сбоку или бей молнией сверху' },
  poludnitsa: { id: 'poludnitsa', name: 'Полудница', hp: 70, dmg: 13, speed: 2.8, radius: 13, behavior: 'ranged', mods: ['fast', 'explosive', 'summoner', 'frost'], texture: 'poludnitsa', implemented: true },
  voron: { id: 'voron', name: 'Чёрный ворон', hp: 34, dmg: 11, speed: 4.6, radius: 10, behavior: 'flyer', mods: ['fast', 'poison', 'vampire'], texture: 'voron', implemented: true },
  kostomakh: { id: 'kostomakh', name: 'Костомах', hp: 300, dmg: 24, speed: 1.7, radius: 22, behavior: 'brute', mods: ['stone', 'navShield', 'explosive'], texture: 'kostomakh', xp: 4, implemented: true,
    intro: 'Костомах: груда костей с тяжёлыми ударами по площади' },
  // Сосуды смерти Кощея: заяц → утка → яйцо → игла
  hare: { id: 'hare', name: 'Заяц (сосуд)', hp: 260, dmg: 0, speed: 3.6, radius: 13, behavior: 'vessel', mods: [], texture: 'props2', frame: 'hare', scale: 1.4, xp: 0, implemented: true },
  duck: { id: 'duck', name: 'Утка (сосуд)', hp: 260, dmg: 0, speed: 4.4, radius: 13, behavior: 'vessel', mods: [], texture: 'props2', frame: 'duck', scale: 1.5, xp: 0, implemented: true },
  egg: { id: 'egg', name: 'Яйцо (сосуд)', hp: 420, dmg: 0, speed: 0, radius: 14, behavior: 'vessel', mods: [], texture: 'props2', frame: 'egg', scale: 1.6, xp: 0, implemented: true },
  needle: { id: 'needle', name: 'Игла Кощеева', hp: 300, dmg: 0, speed: 0, radius: 14, behavior: 'vessel', mods: [], texture: 'props2', frame: 'needle', scale: 1.6, xp: 0, implemented: true },
};

// Генерация имён редких врагов: «Упырь Гнилозуб», «Мавка Тихий Омут»
export const RARE_EPITHETS = [
  'Гнилозуб', 'Тихий Омут', 'Костогрыз', 'Чёрная Тина', 'Лунный Вой', 'Мокрая Коса', 'Кривой Коготь',
  'Болотный Шёпот', 'Студёная Кровь', 'Сизый Морок', 'Полынь', 'Чёртов Палец', 'Утопленник', 'Ряска',
  'Гнилая Лучина', 'Мёртвый Глаз', 'Плакун', 'Безродный', 'Тинник', 'Кость-в-Горле',
];
