import Phaser from 'phaser';
import type { GameScene, TeleOpts } from '../scenes/GameScene';
import type { BossLike } from './types';
import type { Enemy } from './Enemy';
import { sheetOrigin } from '../gfx/assets';

export type BossState = 'wait' | 'windup' | 'recover' | 'transition' | 'dash';

/**
 * Общая основа боссов актов II–III: машина состояний «ожидание → замах (метка на земле) → удар →
 * окно уязвимости», пауза на смене фаз, ожог/замедление/оглушение, спрайт с позами.
 */
export abstract class BossBase implements BossLike {
  isBoss = true;
  abstract name: string;
  x: number; y: number; r = 40;
  hp: number; maxHp: number;
  dead = false;
  active = false;
  phase = 1;
  state: BossState = 'wait';
  stateT = 1.6;
  recoverT = 1.5;
  stats = { windows: 0 };
  marks: number[] = [0.66, 0.33];
  curTeles: { cancelled: boolean }[] = [];
  adds: Enemy[] = [];
  scale: number;
  speed = 60;
  speedMult = 1;
  keepDist = 140;
  flashT = 0; stunT = 0; slowT = 0; igniteDps = 0; igniteT = 0;
  contactT = 0; poseT = 0; bob = 0;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  baseScale: number;

  constructor(public scene: GameScene, x: number, y: number, hp: number, level: number, tex: string, sc: number, glowTint: number) {
    this.x = x; this.y = y; this.maxHp = this.hp = hp;
    this.scale = 1 + 0.12 * (level - 1);
    this.baseScale = sc;
    this.shadow = scene.add.image(x, y, 'shadow').setScale(3, 2.2).setDepth(1);
    this.glow = scene.add.image(x, y, 'soft').setTint(glowTint).setBlendMode(Phaser.BlendModes.ADD).setScale(3.6, 1.4).setAlpha(0.5).setDepth(2);
    this.sprite = scene.add.sprite(x, y, tex, 0).setOrigin(0.5, sheetOrigin(tex)).setScale(sc).setAlpha(0);
  }

  /** Множитель входящего урона (бессмертие, окна уязвимости). */
  protected dmgMult() { return this.state === 'recover' ? 1.25 : this.state === 'transition' ? 0.5 : 1; }
  /** Нижний порог здоровья, ниже которого босс не опускается (бессмертие Кощея). */
  protected hpFloor() { return 0; }

  takeHit(amount: number) {
    if (this.dead || !this.active) return 0;
    amount *= this.dmgMult();
    const floor = this.hpFloor();
    if (floor > 0) amount = Math.max(0, Math.min(amount, this.hp - floor));
    this.hp -= amount;
    if (amount > 0) this.flashT = 0.07;
    return amount;
  }
  applyIgnite(dps: number, t: number) { this.igniteDps = Math.max(this.igniteDps * (this.igniteT > 0 ? 1 : 0), dps); this.igniteT = Math.max(this.igniteT, t); }
  applyStun(t: number) { this.stunT = Math.max(this.stunT, t * 0.25); }
  applySlow(t: number) { this.slowT = Math.max(this.slowT, t * 0.5); }
  igniteActive() { return this.igniteT > 0; }

  get vulnerable() { return this.state === 'recover'; }

  protected tele(o: TeleOpts) { const t = this.scene.addTele({ ...o, owner: this }); this.curTeles.push(t); return t; }
  protected cancelTeles() { for (const t of this.curTeles) t.cancelled = true; this.curTeles = []; }
  protected aliveAdds() { this.adds = this.adds.filter((e) => !e.dead); return this.adds.length; }
  protected summon(ids: string[], dist = 150) {
    const s = this.scene;
    for (const id of ids) {
      const a = Math.random() * Math.PI * 2;
      const x = this.x + Math.cos(a) * dist, y = this.y + Math.sin(a) * dist;
      s.fx('violet', 18, x, y);
      const e = s.spawnEnemy(id as Parameters<GameScene['spawnEnemy']>[0], 'normal', x, y, { minion: true });
      if (e) { e.aggro = true; e.dmg *= 0.7; this.adds.push(e); }
    }
  }

  protected enterPhase(p: number) {
    this.cancelTeles();
    this.state = 'transition'; this.stateT = 2.0; this.poseT = 2.0;
    this.scene.cameras.main.shake(500, 0.006);
    this.phase = p;
    this.onPhase(p);
  }

  protected abstract onPhase(p: number): void;
  protected abstract tryAttack(dist: number, ang: number): boolean;
  protected abstract frameFor(): number;
  protected abstract tickCds(dt: number): void;
  /** Проверка порогов фаз; вызывается каждый кадр. */
  protected abstract checkPhase(frac: number): void;
  /** Доп. логика каждый кадр (вне оглушения). */
  protected tick(_dt: number) {}
  /** Движение в состоянии dash. */
  protected dashUpdate(_dt: number) {}

  abstract rise(): void;

  protected startWindup(windup: number, recover: number) {
    this.state = 'windup'; this.stateT = windup; this.recoverT = recover; this.poseT = 0;
  }

  update(dt: number) {
    const s = this.scene, p = s.player;
    if (this.flashT > 0) this.flashT -= dt;
    if (this.igniteT > 0) { this.igniteT -= dt; s.dot(this, this.igniteDps * dt, 'fire'); }
    if (this.dead) return;
    if (this.active && !p.dead) {
      this.checkPhase(this.hp / this.maxHp);
      this.tickCds(dt);
      this.tick(dt);
      const dx = p.x - this.x, dy = p.y - this.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (this.stunT > 0 && this.state !== 'dash') this.stunT -= dt;
      else {
        this.stateT -= dt;
        if (this.state === 'wait') {
          if (dist > this.keepDist) {
            const sp = this.speed * this.speedMult * (this.slowT > 0 ? 0.8 : 1);
            s.moveCircle(this, (dx / dist) * sp * dt, (dy / dist) * sp * dt, 30);
          }
          if (this.stateT <= 0 && !this.tryAttack(dist, Math.atan2(dy, dx))) this.stateT = 0.3;
        } else if (this.state === 'dash') {
          this.dashUpdate(dt);
        } else if (this.state === 'windup') {
          if (this.stateT <= 0) {
            this.state = 'recover'; this.stateT = this.recoverT;
            this.stats.windows++;
            s.floatText(this.x, this.y - 150, this.female ? 'Открылась!' : 'Открылся!', '#ffd36b');
          }
        } else if (this.state === 'recover') {
          if (this.stateT <= 0) { this.state = 'wait'; this.stateT = this.phase === 3 ? 0.5 + Math.random() * 0.4 : 0.8 + Math.random() * 0.6; }
        } else if (this.state === 'transition') {
          if (this.stateT <= 0) { this.state = 'wait'; this.stateT = 0.6; }
        }
        this.contactT -= dt;
        if (dist < this.r + p.r && this.contactT <= 0) { this.contactT = 1; s.hurtPlayer(6 * this.scale, { kind: 'phys', bossName: this.name }); }
      }
      if (this.slowT > 0) this.slowT -= dt;
    }
    this.bob += dt * 2;
    this.poseT = Math.max(0, this.poseT - dt);
    const sp = this.sprite;
    sp.setFrame(this.frameFor());
    const b = this.baseScale;
    sp.setScale(b * (1 + Math.sin(this.bob) * 0.01), b * (1 - Math.sin(this.bob) * 0.015));
    if (this.active) sp.setPosition(this.x, this.y + Math.sin(this.bob) * 2).setDepth(this.y);
    sp.setFlipX(p.x < this.x);
    const st = this.state;
    if (this.flashT > 0) sp.setTintFill(0xffffff);
    else if (st === 'windup' && Math.sin(this.bob * 9) > 0) sp.setTint(0xffd0a0);
    else if (st === 'recover') sp.setTint(0x8fa4b0);
    else this.idleTint(sp);
    this.shadow.setPosition(this.x, this.y + 4);
    this.glow.setPosition(this.x, this.y + 4).setAlpha(0.4 + Math.sin(this.bob * 2) * 0.15);
  }

  female = false;
  protected idleTint(sp: Phaser.GameObjects.Sprite) { if (this.phase === 3) sp.setTint(0xffa0a0); else sp.clearTint(); }

  protected extraDestroy() {}

  destroyVisuals() {
    const s = this.scene;
    this.cancelTeles();
    this.extraDestroy();
    this.sprite.setTint(0x506060);
    s.tweens.add({ targets: this.sprite, y: this.y + 40, scaleY: this.baseScale * 0.5, duration: 1600, ease: 'Quad.in' });
    s.tweens.add({ targets: [this.sprite, this.glow, this.shadow], alpha: 0, duration: 1600, onComplete: () => { this.sprite.destroy(); this.glow.destroy(); this.shadow.destroy(); } });
  }
}
