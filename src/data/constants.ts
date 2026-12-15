export const TILE = 32;
export const VIEW_W = 1280;
export const VIEW_H = 720;

export type Rarity = 'normal' | 'magic' | 'rare' | 'unique';

export const RARITY_COLOR: Record<Rarity, string> = {
  normal: '#d9d6cf',
  magic: '#7b95ff',
  rare: '#f2d24b',
  unique: '#ff8a2a',
};
export const RARITY_HEX: Record<Rarity, number> = {
  normal: 0xd9d6cf,
  magic: 0x7b95ff,
  rare: 0xf2d24b,
  unique: 0xff8a2a,
};
export const RARITY_NAME: Record<Rarity, string> = {
  normal: 'Обычный',
  magic: 'Магический',
  rare: 'Редкий',
  unique: 'Уникальный',
};
