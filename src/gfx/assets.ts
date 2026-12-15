import Phaser from 'phaser';

/**
 * Пиксель-арт ассеты (public/assets). Исходники и лицензии — в CREDITS.md.
 * Спрайт-листы собраны скриптом из сгенерированных изображений: фон вырезан,
 * кадры выровнены по ногам, размер приведён к игровому масштабу.
 */
export const ENEMY_SHEETS = ['upyr', 'anchutka', 'kikimora', 'mavka'] as const;
/** Видимая высота существа (без пустых полей кадра) — для полосок здоровья и подписей. */
export const VIS_H: Record<string, number> = { upyr: 60, anchutka: 48, kikimora: 62, mavka: 66, hero: 68 };
/** Кадр: ноги стоят на 4 px выше нижнего края. */
export const ORIGIN_Y = { hero: (96 - 4) / 96, enemy: (84 - 4) / 84, boss: (240 - 4) / 240 };

export const ICON_NAMES = ['staff', 'staff2', 'staff3', 'axe', 'axe2', 'club', 'mace', 'shirt', 'coat', 'mail',
  'ring_copper', 'ring_silver', 'ring_bone', 'ring_amber', 'igla', 'pero',
  'sk_staff', 'sk_wind', 'sk_thunder', 'sk_feather', 'sk_potion', 'br_thunder', 'br_root', 'br_fire', 'br_skull'] as const;

const ICON_BY_BASE: Record<string, string> = {
  staff1: 'staff', staff2: 'staff2', staff3: 'staff3', axe1: 'axe', axe2: 'axe2', mace1: 'club', mace2: 'mace',
  armor1: 'shirt', armor2: 'coat', armor3: 'mail', ring1: 'ring_copper', ring2: 'ring_silver', ring3: 'ring_bone', ring4: 'ring_amber',
};
const UNIQUE_ICON: Record<string, string> = { igla: 'igla', pero: 'pero' };

export function itemIcon(it: { baseId: string; uniqueId?: string }): string {
  return (it.uniqueId && UNIQUE_ICON[it.uniqueId]) || ICON_BY_BASE[it.baseId] || 'staff';
}
export const iconUrl = (name: string) => 'assets/icons/' + name + '.png';

export function preloadAssets(scene: Phaser.Scene) {
  const L = scene.load;
  L.spritesheet('hero', 'assets/hero.png', { frameWidth: 112, frameHeight: 96 });
  for (const k of ENEMY_SHEETS) L.spritesheet(k, 'assets/' + k + '.png', { frameWidth: 96, frameHeight: 84 });
  L.spritesheet('vodyanik', 'assets/vodyanik.png', { frameWidth: 300, frameHeight: 240 });
  L.atlas('props', 'assets/props.png', 'assets/props.json');
  L.image('tex_ground', 'assets/tex_ground.png');
  L.image('tex_water', 'assets/tex_water.png');
  L.image('title', 'assets/title.jpg');
  for (const n of ICON_NAMES) L.image('icon-' + n, iconUrl(n));
}

export const HERO_DIRS = ['down', 'left', 'right', 'up'] as const;
export type HeroDir = (typeof HERO_DIRS)[number];
/** Кадры атаки (смотрят вправо, влево — отражение). */
export const HERO_FRAMES = { strikeA: 16, strikeB: 17, castA: 18, castB: 19 };
export const ENEMY_CORPSE_FRAME = 4;

export function createAnims(scene: Phaser.Scene) {
  const a = scene.anims;
  HERO_DIRS.forEach((d, i) => {
    if (!a.exists('hero-walk-' + d)) a.create({ key: 'hero-walk-' + d, frames: a.generateFrameNumbers('hero', { start: i * 4, end: i * 4 + 3 }), frameRate: 9, repeat: -1 });
  });
  for (const k of ENEMY_SHEETS) {
    if (!a.exists(k + '-move')) a.create({ key: k + '-move', frames: a.generateFrameNumbers(k, { start: 0, end: 3 }), frameRate: 6, repeat: -1 });
  }
}
