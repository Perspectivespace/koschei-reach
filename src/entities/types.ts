import type { Enemy } from './Enemy';

export interface Target {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  isBoss: boolean;
  name: string;
  /** Урна/бочка — не цель для автонаведения. */
  breakable?: boolean;
  /** Применяет урон с учётом щитов/брони, возвращает фактический урон. */
  takeHit(amount: number): number;
  applyIgnite(dps: number, t: number): void;
  applyStun(t: number): void;
  applySlow(t: number, amount: number): void;
  igniteActive(): boolean;
}

/** Общий интерфейс боссов (Водяник, Баба-Яга, Кощей). */
export interface BossLike extends Target {
  active: boolean;
  phase: number;
  state: string;
  stats: { windows: number };
  /** Пороги фаз для полосы здоровья. */
  marks?: number[];
  update(dt: number): void;
  rise(): void;
  destroyVisuals(): void;
  /** Подпись под именем (бессмертие Кощея и т. п.). */
  status?(): string;
  onVessel?(e: Enemy): void;
}
