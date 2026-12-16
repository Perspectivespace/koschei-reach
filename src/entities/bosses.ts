import type { GameScene } from '../scenes/GameScene';
import type { BossLike } from './types';
import { Vodyanik } from './Vodyanik';
import { Yaga } from './Yaga';
import { Koschei } from './Koschei';

/** Страж акта: Водяник (I), Баба-Яга (II), Кощей (III). */
export function makeBoss(scene: GameScene, act: number, x: number, y: number, hp: number, level: number): BossLike {
  if (act === 2) return new Yaga(scene, x, y, hp, level);
  if (act === 3) return new Koschei(scene, x, y, hp, level);
  return new Vodyanik(scene, x, y, hp, level);
}
