import type { GameScene } from '../scenes/GameScene';
import type { BossLike } from './types';
import { Vodyanik } from './Vodyanik';

/** Страж акта: Водяник (I), Баба-Яга (II), Кощей (III). */
export function makeBoss(scene: GameScene, act: number, x: number, y: number, hp: number, level: number): BossLike {
  void act;
  return new Vodyanik(scene, x, y, hp, level);
}
