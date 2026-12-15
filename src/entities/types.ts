export interface Target {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  isBoss: boolean;
  name: string;
  /** Применяет урон с учётом щитов/брони, возвращает фактический урон. */
  takeHit(amount: number): number;
  applyIgnite(dps: number, t: number): void;
  applyStun(t: number): void;
  applySlow(t: number, amount: number): void;
  igniteActive(): boolean;
}
