import type { EnemyId } from './enemies';

export interface Palette {
  ground: string[];   // варианты земли
  moss: string[];
  grass: string[];
  shallow: string;
  deep: string;
  deepGlow: string;
  fogTint: number;
  lightTint: number;
  darkness: number;
  darkAlpha: number;
}

export interface MapDef { name: string; fill: number; size: number; rooms: number; }

export interface ZoneDef {
  act: number;
  id: string;
  name: string;
  subtitle: string;
  available: boolean;
  xpMult: number;
  levelBase: number;
  palette: Palette;
  maps: MapDef[];
  enemies: { id: EnemyId; w: number }[];
  boss: { id: string; name: string; hp: number; arena: string; xp: number };
}

export const ZONES: ZoneDef[] = [
  {
    act: 1, id: 'swamp', name: 'Гнилая Топь', subtitle: 'Акт I', available: true, xpMult: 1, levelBase: 1,
    palette: {
      ground: ['#1e231d', '#22281f', '#1a1f19'],
      moss: ['#1c2c24', '#203428', '#1a2820'],
      grass: ['#253423', '#2b3b27', '#212f1f'],
      shallow: '#1f6460', deep: '#08222e', deepGlow: '#14505c',
      fogTint: 0x7fd6c8, lightTint: 0x7ff3e0, darkness: 0x05060f, darkAlpha: 0.62,
    },
    maps: [
      { name: 'Топкий берег', fill: 0.44, size: 56, rooms: 6 },
      { name: 'Гать мертвецов', fill: 0.47, size: 60, rooms: 7 },
      { name: 'Омут', fill: 0.49, size: 62, rooms: 7 },
    ],
    enemies: [ { id: 'upyr', w: 5 }, { id: 'anchutka', w: 2 }, { id: 'kikimora', w: 2 }, { id: 'mavka', w: 2 } ],
    boss: { id: 'vodyanik', name: 'Водяник', hp: 2400, arena: 'Логово Водяника', xp: 600 },
  },
  // Этап 4: акты II и III добавляются данными + новыми поведениями врагов/боссов
  {
    act: 2, id: 'forest', name: 'Лихолесье', subtitle: 'Акт II', available: false, xpMult: 1.5, levelBase: 5,
    palette: {
      ground: ['#14161f', '#181a24', '#11131b'], moss: ['#141c2a', '#18223a', '#121a26'], grass: ['#152018', '#1a281d', '#121b14'],
      shallow: '#1a2c44', deep: '#05080f', deepGlow: '#0e1a2c', fogTint: 0x6f86c8, lightTint: 0xffc070, darkness: 0x03040a, darkAlpha: 0.7,
    },
    maps: [ { name: 'Опушка', fill: 0.45, size: 60, rooms: 7 }, { name: 'Волчья тропа', fill: 0.47, size: 62, rooms: 7 }, { name: 'Бурелом', fill: 0.49, size: 64, rooms: 8 } ],
    enemies: [ { id: 'upyr', w: 3 }, { id: 'anchutka', w: 1 }, { id: 'kikimora', w: 2 }, { id: 'mavka', w: 2 }, { id: 'volkolak', w: 2 }, { id: 'leshy', w: 1 } ],
    boss: { id: 'yaga', name: 'Баба-Яга', hp: 9000, arena: 'Избушка', xp: 1200 },
  },
  {
    act: 3, id: 'pogost', name: 'Кощеев Погост', subtitle: 'Акт III', available: false, xpMult: 2.2, levelBase: 9,
    palette: {
      ground: ['#2a2626', '#2e2a29', '#242121'], moss: ['#2c2524', '#332a28', '#28211f'], grass: ['#2a2622', '#30291f', '#25211c'],
      shallow: '#4a2424', deep: '#120607', deepGlow: '#3a1010', fogTint: 0xc8b8a0, lightTint: 0xffd36b, darkness: 0x080404, darkAlpha: 0.66,
    },
    maps: [ { name: 'Курганы', fill: 0.45, size: 60, rooms: 7 }, { name: 'Мёртвое поле', fill: 0.42, size: 64, rooms: 8 }, { name: 'Чертог', fill: 0.48, size: 60, rooms: 8 } ],
    enemies: [ { id: 'upyr', w: 3 }, { id: 'mavka', w: 2 }, { id: 'volkolak', w: 2 }, { id: 'leshy', w: 1 }, { id: 'druzhinnik', w: 2 }, { id: 'poludnitsa', w: 2 } ],
    boss: { id: 'koschei', name: 'Кощей Бессмертный', hp: 22000, arena: 'Чертог Кощея', xp: 2500 },
  },
];
