import Phaser from 'phaser';
import { RARITY_HEX, TILE } from '../data/constants';
import type { EnemyDef } from '../data/enemies';
import { MODIFIERS, type ModId } from '../data/modifiers';
import type { GameScene } from '../scenes/GameScene';
import { ORIGIN_Y, VIS_H } from '../gfx/assets';
import type { Target } from './types';

export type EnemyRarity = 'normal' | 'magic' | 'rare';
type St = 'idle' | 'chase' | 'windup' | 'recover' | 'lunge' | 'retreat' | 'fuse' | 'leap';

const HP_MULT: Record<EnemyRarity, number> = { normal: 1, magic: 2, rare: 4.5 };
const DMG_MULT: Record<EnemyRarity, number> = { normal: 1, magic: 1.1, rare: 1.25 };

export class Enemy implements Target {
  isBoss = false;
  x: number; y: number; r: number;
  hp: number; maxHp: number;
  shield = 0; maxShield = 0; shieldIdle = 0;
  speed: number; dmg: number;
  dmgTakenMult = 1; atkCdMult = 1;
  st: St = 'idle'; t = 0; atkCd = 0;
  dirX = 0; dirY = 0;
  stunT = 0; slowT = 0; slowAmt = 0; flashT = 0;
  igniteDps = 0; igniteT = 0;
  summonT = 8; trailT = 0; jumpT = 3; minions = 0;
  dead = false; aggro = false; minion = false; countsForClear = true;
  lastHurt = 0;
  name: string;
  sprite: Phaser.GameObjects.Sprite;
  kbx = 0; kby = 0;
  shadow: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
  bubble?: Phaser.GameObjects.Image;
  label?: Phaser.GameObjects.Text;
  bob = Math.random() * 10;
  hitCount = 0;
  tele: { cancelled: boolean } | null = null;

  constructor(
    public scene: GameScene,
    public def: EnemyDef,
    public rarity: EnemyRarity,
    x: number, y: number,
    public level: number,
    public mods: Set<ModId>,
    rareName?: string,
  ) {
    this.x = x; this.y = y;
    const sz = rarity === 'rare' ? 1.3 : rarity === 'magic' ? 1.12 : 1;
    this.r = def.radius * sz;
    const lv = 1 + 0.2 * (level - 1);
    this.maxHp = Math.round(def.hp * HP_MULT[rarity] * lv);
    this.hp = this.maxHp;
    this.dmg = def.dmg * DMG_MULT[rarity] * (1 + 0.12 * (level - 1));
    this.speed = def.speed * TILE * (0.92 + Math.random() * 0.16);
    if (mods.has('fast')) { this.speed *= 1.4; this.atkCdMult *= 0.8; }
    if (mods.has('stone')) { this.speed *= 0.85; this.dmgTakenMult *= 0.67; }
    if (mods.has('navShield')) { this.maxShield = this.shield = Math.round(this.maxHp * 0.3); }
    this.name = rareName ?? def.name;

    const sc = scene;
    this.shadow = sc.add.image(x, y, 'shadow').setScale(this.r / 14, this.r / 18).setDepth(1);
    if (rarity !== 'normal') {
      this.glow = sc.add.image(x, y, 'glowFeet').setTint(RARITY_HEX[rarity]).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(this.r / 15, this.r / 20).setAlpha(0.8).setDepth(2);
    }
    this.sprite = sc.add.sprite(x, y, def.texture, 0).setOrigin(0.5, ORIGIN_Y.enemy).setScale(sz);
    this.sprite.play({ key: def.texture + '-move', startFrame: Math.floor(Math.random() * 4) });
    if (this.maxShield > 0) {
      this.bubble = sc.add.image(x, y, 'bubble').setBlendMode(Phaser.BlendModes.ADD).setDepth(9015);
    }
    if (rarity !== 'normal') {
      const modsText = [...mods].map((m) => MODIFIERS[m].name).join(' · ');
      this.label = sc.add.text(x, y, `${this.name}\n${modsText}`, {
        fontFamily: 'Handjet, monospace', fontSize: '16px', align: 'center',
        color: rarity === 'rare' ? '#f2d24b' : '#8ea5ff', stroke: '#000', strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(9400);
      this.label.setLineSpacing(-2);
    }
    this.syncVisual(0);
  }

  get spriteTop() { return this.y - (VIS_H[this.def.texture] ?? 60) * this.sprite.scaleY; }

  /** Отброс от удара: импульс гаснет за ~0,15 с, стены учитываются. */
  knock(angle: number, force: number) {
    const k = this.mods.has('stone') ? 0.4 : 1;
    this.kbx += Math.cos(angle) * force * k; this.kby += Math.sin(angle) * force * k;
  }

  takeHit(amount: number): number {
    if (this.dead) return 0;
    let a = amount * this.dmgTakenMult;
    this.shieldIdle = 0;
    this.aggro = true;
    if (this.shield > 0) {
      const ab = Math.min(this.shield, a);
      this.shield -= ab; a -= ab;
    }
    this.hp -= a;
    this.flashT = 0.08;
    this.lastHurt = this.scene.time.now;
    return amount * this.dmgTakenMult;
  }
  applyIgnite(dps: number, t: number) { if (dps >= this.igniteDps || this.igniteT < 0.5) this.igniteDps = dps; this.igniteT = Math.max(this.igniteT, t); }
  applyStun(t: number) { this.stunT = Math.max(this.stunT, t); if (this.st === 'windup' && this.tele) { this.tele.cancelled = true; this.st = 'recover'; this.t = 0.2; } }
  applySlow(t: number, amount: number) { this.slowT = Math.max(this.slowT, t); this.slowAmt = Math.max(this.slowAmt, amount); }
  igniteActive() { return this.igniteT > 0; }

  private effSpeed() {
    let s = this.speed;
    if (this.slowT > 0) s *= 1 - this.slowAmt;
    return s;
  }

  /** Попытка ударить героя (учитывает промахи, яд, мороз, вампиризм). */
  strike(mult = 1, kind: 'phys' | 'fire' = 'phys') {
    const s = this.scene;
    const dealt = s.hurtPlayer(this.dmg * mult, {
      kind, source: this,
      poison: this.mods.has('poison') ? this.dmg * 0.35 : 0,
      frost: this.mods.has('frost'),
    });
    if (dealt > 0 && this.mods.has('vampire')) this.hp = Math.min(this.maxHp, this.hp + dealt * 0.25);
  }

  update(dt: number) {
    const s = this.scene;
    const p = s.player;
    const dx = p.x - this.x, dy = p.y - this.y;
    const dist = Math.hypot(dx, dy);

    // статусы
    if (this.igniteT > 0) {
      this.igniteT -= dt;
      s.dot(this, this.igniteDps * dt, 'fire');
      if (this.dead) return;
    }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slowAmt = 0; }
    if (this.flashT > 0) this.flashT -= dt;
    if (this.kbx || this.kby) {
      s.moveCircle(this, this.kbx * dt, this.kby * dt, this.r);
      const decay = Math.exp(-dt * 14);
      this.kbx *= decay; this.kby *= decay;
      if (Math.abs(this.kbx) + Math.abs(this.kby) < 8) { this.kbx = 0; this.kby = 0; }
    }
    if (this.maxShield > 0) {
      this.shieldIdle += dt;
      if (this.shieldIdle > 6 && this.shield < this.maxShield) this.shield = this.maxShield;
    }
    if (!this.aggro) {
      if (dist < 520 || (s.time.now - this.lastHurt < 200)) this.aggro = true;
      else { this.syncVisual(dt); return; }
    }
    if (p.dead) { this.syncVisual(dt); return; }
    if (this.stunT > 0) { this.stunT -= dt; this.syncVisual(dt); return; }

    this.atkCd -= dt;
    this.t -= dt;

    // свойства
    if (this.mods.has('summoner')) {
      this.summonT -= dt;
      if (this.summonT <= 0 && this.minions < 6) {
        this.summonT = 8;
        for (let i = 0; i < 2; i++) {
          const e = s.spawnEnemy('upyr', 'normal', this.x + (Math.random() - 0.5) * 50, this.y + (Math.random() - 0.5) * 50, { minion: true });
          if (e) { e.aggro = true; this.minions++; }
        }
        s.fxSummon(this.x, this.y);
      }
    }
    if (this.mods.has('fireTrail')) {
      this.trailT -= dt;
      if (this.trailT <= 0 && (this.st === 'chase' || this.st === 'lunge' || this.st === 'leap')) {
        this.trailT = 0.35;
        s.spawnHazard({ x: this.x, y: this.y, r: 22, life: 2.4, dps: this.dmg * 0.7, kind: 'fire' });
      }
    }
    if (this.mods.has('jumper') && this.st === 'chase') {
      this.jumpT -= dt;
      if (this.jumpT <= 0 && dist > 110 && dist < 320 && s.lineOfSight(this.x, this.y, p.x, p.y)) {
        this.jumpT = 4;
        this.st = 'leap'; this.t = 0.32;
        this.dirX = dx / dist; this.dirY = dy / dist;
        this.hitCount = 0;
      }
    }

    const reach = this.r + p.r + 14;
    switch (this.st) {
      case 'idle': this.st = 'chase'; break;
      case 'chase': {
        const b = this.def.behavior;
        if (b === 'ranged') {
          let mx = 0, my = 0;
          const los = s.lineOfSight(this.x, this.y, p.x, p.y);
          if (dist < 170 && los) { mx = -dx / dist; my = -dy / dist; }
          else if (dist > 300 || !los) { const v = s.steer(this.x, this.y); mx = v.x; my = v.y; }
          else { mx = -dy / dist * 0.6; my = dx / dist * 0.6; }
          s.moveCircle(this, mx * this.effSpeed() * dt, my * this.effSpeed() * dt, this.r);
          if (this.atkCd <= 0 && dist < 420 && los) {
            this.st = 'windup'; this.t = 0.4;
          }
          break;
        }
        if (b === 'bomber' && dist < reach + 26) { this.st = 'fuse'; this.t = 0.55; this.tele = s.addTele({ kind: 'circle', x: this.x, y: this.y, r: 70, dur: 0.55, color: 0xff5a2a, owner: this }); break; }
        if (b === 'skirmisher' && dist < 150 && this.atkCd <= 0 && s.lineOfSight(this.x, this.y, p.x, p.y)) {
          this.st = 'windup'; this.t = 0.25; this.dirX = dx / dist; this.dirY = dy / dist; break;
        }
        if (b === 'melee' && dist < reach && this.atkCd <= 0) {
          this.st = 'windup'; this.t = 0.38;
          this.dirX = dx / dist; this.dirY = dy / dist;
          this.tele = s.addTele({ kind: 'sector', x: this.x, y: this.y, r: reach + 12, angle: Math.atan2(dy, dx), arc: Math.PI * 0.6, dur: 0.38, color: 0xff3b3b, owner: this, faint: true });
          break;
        }
        if (dist > reach * 0.8 || b !== 'melee') {
          const v = dist < 70 ? { x: dx / dist, y: dy / dist } : s.steer(this.x, this.y);
          s.moveCircle(this, v.x * this.effSpeed() * dt, v.y * this.effSpeed() * dt, this.r);
        }
        break;
      }
      case 'windup': {
        if (this.t <= 0) {
          const b = this.def.behavior;
          if (b === 'melee') {
            const d2 = Math.hypot(p.x - this.x, p.y - this.y);
            if (d2 < reach + 12) this.strike();
            this.st = 'recover'; this.t = 0.3; this.atkCd = 1.15 * this.atkCdMult;
          } else if (b === 'ranged') {
            const ang = Math.atan2(dy, dx);
            const n = this.rarity === 'rare' ? 3 : 1;
            for (let i = 0; i < n; i++) {
              const a = ang + (i - (n - 1) / 2) * 0.22;
              s.spawnEnemyProjectile(this, this.x, this.y - 14, Math.cos(a) * 270, Math.sin(a) * 270, this.dmg, 'sprout');
            }
            this.st = 'recover'; this.t = 0.25; this.atkCd = 1.9 * this.atkCdMult;
          } else if (b === 'skirmisher') {
            this.st = 'lunge'; this.t = 0.26; this.hitCount = 0;
          }
          this.tele = null;
        }
        break;
      }
      case 'lunge': case 'leap': {
        const sp = this.st === 'leap' ? 820 : this.effSpeed() * 3.2;
        s.moveCircle(this, this.dirX * sp * dt, this.dirY * sp * dt, this.r);
        if (this.hitCount === 0 && Math.hypot(p.x - this.x, p.y - this.y) < reach) { this.strike(this.st === 'leap' ? 1.3 : 1); this.hitCount = 1; }
        if (this.t <= 0) {
          if (this.def.behavior === 'skirmisher') { this.st = 'retreat'; this.t = 0.35; }
          else { this.st = 'recover'; this.t = 0.3; }
          this.atkCd = 1.6 * this.atkCdMult;
        }
        break;
      }
      case 'retreat': {
        const v = { x: -dx / (dist || 1), y: -dy / (dist || 1) };
        s.moveCircle(this, v.x * this.effSpeed() * 1.5 * dt, v.y * this.effSpeed() * 1.5 * dt, this.r);
        if (this.t <= 0) this.st = 'chase';
        break;
      }
      case 'fuse': {
        if (this.t <= 0) {
          s.explosion(this.x, this.y, 70, this.dmg, this);
          this.hp = 0;
          s.killEnemy(this, true);
          return;
        }
        break;
      }
      case 'recover': if (this.t <= 0) this.st = 'chase'; break;
    }
    this.syncVisual(dt);
  }

  syncVisual(dt: number) {
    this.bob += dt * (this.st === 'chase' ? 10 : 3);
    const by = this.st === 'chase' ? Math.abs(Math.sin(this.bob)) * -2.5 : Math.sin(this.bob) * 0.8;
    const sp = this.sprite;
    sp.setPosition(this.x, this.y + by).setDepth(this.y);
    sp.setFlipX(this.scene.player.x < this.x);
    const base = this.rarity === 'rare' ? 1.3 : this.rarity === 'magic' ? 1.12 : 1;
    // анимация: шаг ускоряется в погоне, замирает при оглушении
    sp.anims.timeScale = this.stunT > 0 ? 0 : this.st === 'chase' || this.st === 'lunge' || this.st === 'retreat' ? 1.6 : 0.7;
    const lean = this.st === 'lunge' || this.st === 'leap' ? (sp.flipX ? -12 : 12) : 0;
    sp.angle += (lean - sp.angle) * Math.min(1, dt * 12);
    if (this.st === 'windup' || this.st === 'fuse') {
      // замах: существо сжимается и наливается красным — читаемый телеграф атаки
      const k = Math.sin(this.scene.time.now / 40) * 0.06;
      sp.setScale(base * (1 + k), base * (0.92 - k));
      sp.setTint(0xff7a6a);
    } else {
      const sq = this.flashT > 0 ? 0.12 : 0;
      sp.setScale(base * (1 + sq), base * (1 - sq));
      if (this.flashT > 0) sp.setTintFill(0xffffff);
      else if (this.stunT > 0) sp.setTint(0xfff3a0);
      else if (this.igniteT > 0) sp.setTint(0xffb08a);
      else {
        let tint: number | undefined;
        for (const m of this.mods) tint = tint ?? MODIFIERS[m].tint;
        if (tint) sp.setTint(tint); else sp.clearTint();
      }
    }
    this.shadow.setPosition(this.x, this.y + 2);
    this.glow?.setPosition(this.x, this.y + 2);
    if (this.bubble) {
      this.bubble.setVisible(this.shield > 0);
      this.bubble.setPosition(this.x, this.y - sp.displayHeight * 0.45).setScale((this.r * 2.6) / 64);
    }
    this.label?.setPosition(this.x, this.spriteTop - 8);
  }

  destroy() {
    this.sprite.destroy(); this.shadow.destroy();
    this.glow?.destroy(); this.bubble?.destroy(); this.label?.destroy();
  }
}
