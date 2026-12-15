// Опыт до следующего уровня: 14 × уровень^2,2 (округлено, таблица из prototype-content.md)
export const XP_TO_NEXT = [0, 15, 65, 155, 295, 485, 720, 1010, 1360, 1760, 2220, 2735, 3315, 3950, 4650];
export const MAX_LEVEL = 15;

export function xpToNext(level: number): number {
  if (level >= MAX_LEVEL) return Infinity;
  return XP_TO_NEXT[level] ?? Math.round(14 * Math.pow(level, 2.2));
}

export const XP_REWARD = { normal: 10, magic: 30, rare: 80 } as const;
