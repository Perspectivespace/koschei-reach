import Phaser from 'phaser';

/**
 * Пиксель-арт ассеты (public/assets). Исходники и лицензии — в CREDITS.md.
 * Спрайт-листы собраны скриптом из сгенерированных изображений: фон вырезан,
 * кадры выровнены по ногам, размер приведён к игровому масштабу.
 */
/** Размер кадра каждого листа врага (из koschei-art/process*.py → sheets.json). */
export const SHEETS: Record<string, { fw: number; fh: number }> = {
  upyr: { fw: 96, fh: 84 }, anchutka: { fw: 96, fh: 84 }, kikimora: { fw: 96, fh: 84 }, mavka: { fw: 96, fh: 84 },
  bolotnik: { fw: 96, fh: 87 }, vedma: { fw: 96, fh: 84 }, likho: { fw: 103, fh: 125 }, anchutka_sack: { fw: 96, fh: 84 },
  volkolak: { fw: 96, fh: 85 }, leshy: { fw: 128, fh: 120 }, gus: { fw: 96, fh: 84 }, bayun: { fw: 96, fh: 84 },
  druzhinnik: { fw: 96, fh: 84 }, poludnitsa: { fw: 96, fh: 84 }, voron: { fw: 96, fh: 84 }, kostomakh: { fw: 101, fh: 112 },
};
export const ENEMY_SHEETS = Object.keys(SHEETS);
export const BOSS_SHEETS: Record<string, { fw: number; fh: number }> = {
  vodyanik: { fw: 300, fh: 240 }, yaga: { fw: 260, fh: 192 }, koschei: { fw: 260, fh: 240 },
};
/** Видимая высота существа (без пустых полей кадра) — для полосок здоровья и подписей. */
export const VIS_H: Record<string, number> = {
  upyr: 60, anchutka: 48, kikimora: 62, mavka: 66, hero: 68,
  bolotnik: 70, vedma: 62, likho: 100, anchutka_sack: 52, volkolak: 68, leshy: 96, gus: 50, bayun: 50,
  druzhinnik: 64, poludnitsa: 66, voron: 46, kostomakh: 90, skullpole: 58, hare: 34, duck: 30, egg: 30, needle: 40,
};
/** Кадр: ноги стоят на 4 px выше нижнего края. */
export const ORIGIN_Y = { hero: (96 - 4) / 96, enemy: (84 - 4) / 84, boss: (240 - 4) / 240 };
export const sheetOrigin = (tex: string) => { const m = SHEETS[tex] ?? BOSS_SHEETS[tex]; return m ? (m.fh - 4) / m.fh : ORIGIN_Y.enemy; };

export const ICON_NAMES = ['staff', 'staff2', 'staff3', 'axe', 'axe2', 'club', 'mace', 'shirt', 'coat', 'mail',
  'ring_copper', 'ring_silver', 'ring_bone', 'ring_amber', 'igla', 'pero',
  'sk_staff', 'sk_wind', 'sk_thunder', 'sk_feather', 'sk_potion', 'br_thunder', 'br_root', 'br_fire', 'br_skull',
  'sk_ice', 'sk_chur', 'pot_red', 'pot_blue', 'pot_green', 'buff_perun', 'buff_spring', 'buff_chur',
  'u_broom', 'u_kladenets', 'u_koschei_ring', 'u_bayun_coat', 'u_voevoda_mail', 'rune_ice', 'rune_fire', 'rune_thunder'] as const;

const ICON_BY_BASE: Record<string, string> = {
  staff1: 'staff', staff2: 'staff2', staff3: 'staff3', axe1: 'axe', axe2: 'axe2', mace1: 'club', mace2: 'mace',
  armor1: 'shirt', armor2: 'coat', armor3: 'mail', ring1: 'ring_copper', ring2: 'ring_silver', ring3: 'ring_bone', ring4: 'ring_amber',
};
const UNIQUE_ICON: Record<string, string> = {
  igla: 'igla', pero: 'pero', broom: 'u_broom', kladenets: 'u_kladenets', koscheiRing: 'u_koschei_ring', bayunCoat: 'u_bayun_coat', voevoda: 'u_voevoda_mail',
};

export function itemIcon(it: { baseId: string; uniqueId?: string }): string {
  return (it.uniqueId && UNIQUE_ICON[it.uniqueId]) || ICON_BY_BASE[it.baseId] || 'staff';
}
export const iconUrl = (name: string) => 'assets/icons/' + name + '.png';

export function preloadAssets(scene: Phaser.Scene) {
  const L = scene.load;
  L.spritesheet('hero', 'assets/hero.png', { frameWidth: 112, frameHeight: 96 });
  for (const [k, m] of Object.entries(SHEETS)) L.spritesheet(k, 'assets/' + k + '.png', { frameWidth: m.fw, frameHeight: m.fh });
  for (const [k, m] of Object.entries(BOSS_SHEETS)) L.spritesheet(k, 'assets/' + k + '.png', { frameWidth: m.fw, frameHeight: m.fh });
  L.atlas('props', 'assets/props.png', 'assets/props.json');
  L.atlas('props2', 'assets/props2.png', 'assets/props2.json');
  for (const t of ['tex_ground', 'tex_water', 'tex_forest', 'tex_pogost', 'tex_water_forest', 'tex_water_pogost']) L.image(t, 'assets/' + t + '.png');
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
