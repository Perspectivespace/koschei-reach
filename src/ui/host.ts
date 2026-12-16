import type { Item } from '../data/items';
import type { GameState } from '../game/state';
import type { Derived } from '../game/stats';

export interface GameHost {
  state: GameState;
  d: Derived;
  applyStateChange(): void;
  discardItem(item: Item): void;
  refreshSkills(): void;
  /** Уровень области — предел закалки в кузне. */
  zoneLevel: number;
}
