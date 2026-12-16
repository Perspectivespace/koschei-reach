import Phaser from 'phaser';
import { RARITY_HEX, TILE } from '../data/constants';
import type { EnemyDef } from '../data/enemies';
import { AURA_COLOR, MODIFIERS, type ModId } from '../data/modifiers';
import type { GameScene } from '../scenes/GameScene';
import { sheetOrigin, VIS_H } from '../gfx/assets';
import type { Target } from './types';

export type EnemyRarity = 'normal' | 'magic' | 'rare';
type St = 'idle' | 'chase' | 'windup' | 'recover' | 'lunge' | 'retreat' | 'fuse' | 'leap' | 'dazed' | 'flee';

const HP_MULT: Record<EnemyRarity, number> = { normal: 1, magic: 2, rare: 4.5 };
const DMG_MULT: Record<EnemyRarity, number> = { normal: 1, magic: 1.1, rare: 1.25 };

type BruteAtk = 'slam' | 'beam' | 'leap';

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
  aura?: Phaser.GameObjects.Image;
  bubble?: Phaser.GameObjects.Image;
  label?: Phaser.GameObjects.Text;
  bob = Math.random() * 10;
  hitCount = 0;
  tele: { cancelled: boolean } | null = null;
  /** Чемпион — член «стаи с аурой». */
  champion = false;
  /** Распавшийся двоедушник не делится повторно. */
  splitChild = false;
  // новые поведения
  blinkCd = 2; mirrorT = 3; mirrorOn = 0; buffT = 1.5; fleeT = 0; face = 0;
  orbitA = Math.random() * Math.PI * 2; orbitDir = Math.random() < 0.5 ? 1 : -1;
  lungeSpd = 0; bruteAtk: BruteAtk = 'slam'; tx = 0; ty = 0; seen = false;
  baseScale: number;
  private shieldG?: Phaser.GameObjects.Graphics;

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
    const sz = (rarity === 'rare' ? 1.3 : rarity === 'magic' ? 1.12 : 1);
    this.baseScale = sz * (def.scale ?? 1);
    this.r = def.radius * sz;
    const lv = 1 + 0.2 * (level - 1);
    this.maxHp = Math.round(def.hp * HP_MULT[rarity] * lv);
    this.hp = this.maxHp;
    this.dmg = def.dmg * DMG_MULT[rarity] * (1 + 0.12 * (level - 1));
    this.speed = def.speed * TILE * (0.92 + Math.random() * 0.16);
    if (mods.has('fast')) { this.speed *= 1.4; this.atkCdMult *= 0.8; }
    if (mods.has('hasteAura')) { this.speed *= 1.3; this.atkCdMult *= 0.75; }
    if (mods.has('stone')) { this.speed *= 0.85; this.dmgTakenMult *= 0.67; }
    if (mods.has('navShield')) { this.maxShield = this.shield = Math.round(this.maxHp * 0.3); }
    this.name = rareName ?? def.name;
    if (def.behavior === 'thief' || def.behavior === 'vessel') this.aggro = true;

    const sc = scene;
    this.shadow = sc.add.image(x, y, 'shadow').setScale(this.r / 14, this.r / 18).setDepth(1);
    if (rarity !== 'normal' && !this.isStatic) {
      this.glow = sc.add.image(x, y, 'glowFeet').setTint(RARITY_HEX[rarity]).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(this.r / 15, this.r / 20).setAlpha(0.8).setDepth(2);
    }
    const auraMod = [...mods].find((m) => MODIFIERS[m].aura);
    if (auraMod) {
      this.aura = sc.add.image(x, y, 'ring').setTint(AURA_COLOR(auraMod)).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(this.r / 17, this.r / 26).setAlpha(0.85).setDepth(2);
    }
    if (def.frame) {
      this.sprite = sc.add.sprite(x, y, 'props2', def.frame).setOrigin(0.5, 0.94).setScale(this.baseScale);
    } else {
      this.sprite = sc.add.sprite(x, y, def.texture, 0).setOrigin(0.5, sheetOrigin(def.texture)).setScale(this.baseScale);
      this.sprite.play({ key: def.texture + '-move', startFrame: Math.floor(Math.random() * 4) });
    }
    if (this.maxShield > 0 || mods.has('mirror') || def.behavior === 'totem') {
      this.bubble = sc.add.image(x, y, 'bubble').setBlendMode(Phaser.BlendModes.ADD).setDepth(9015);
    }
    if (def.behavior === 'totem') {
      this.glow = sc.add.image(x, y, 'soft').setTint(0xb48cff).setBlendMode(Phaser.BlendModes.ADD).setScale(1.2, 0.7).setAlpha(0.6).setDepth(2);
      this.bubble?.setVisible(false);
    }
    if (def.behavior === 'guard') this.shieldG = sc.add.graphics().setDepth(9010);
    const big = def.behavior === 'brute' || def.behavior === 'vessel' || def.behavior === 'thief';
    if (rarity !== 'normal' || big) {
      const modsText = [...mods].map((m) => MODIFIERS[m].name).join(' · ');
      const col = def.behavior === 'vessel' ? '#ffd36b' : def.behavior === 'thief' ? '#ffb86b' : big ? '#ff8a2a' : rarity === 'rare' ? '#f2d24b' : '#8ea5ff';
      this.label = sc.add.text(x, y, modsText ? this.name + '\n' + modsText : this.name, {
        fontFamily: 'Handjet, monospace', fontSize: big ? '18px' : '16px', align: 'center',
        color: col, stroke: '#000', strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(9400);
      this.label.setLineSpacing(-2);
    }
    this.syncVisual(0);
  }

  get isStatic() { return this.def.speed === 0; }
  /** Не сдвигается от ударов (идолы, яйцо, игла). */
  get anchored() { return this.isStatic; }
  get spriteTop() { return this.y - (VIS_H[this.def.frame ?? this.def.texture] ?? 60) * this.sprite.scaleY; }

  /** Отброс от удара: импульс гаснет за ~0,15 с, стены учитываются. */
  knock(angle: number, force: number) {
    if (this.anchored || this.def.behavior === 'brute') return;
    const k = this.mods.has('stone') ? 0.4 : 1;
    this.kbx += Math.cos(angle) * force * k; this.kby += Math.sin(angle) * force * k;
  }

  takeHit(amount: number): number {
    if (this.dead) return 0;
    let a = amount * this.dmgTakenMult;
    if (this.st === 'dazed') a *= 1.3;
    const s = this.scene, p = s.player;
    // дружинник: щит спереди режет урон от посоха и снарядов
    if (this.def.behavior === 'guard' && s.hitFrom !== 'aoe' && this.st !== 'dazed') {
      let da = Math.atan2(p.y - this.y, p.x - this.x) - this.face;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) < 1.05) { a *= 0.3; if (Math.random() < 0.3) s.floatText(this.x, this.y - 50, 'Щит', '#cfcfcf', 13); }
    }
    if (this.mirrorOn > 0 && a > 0) {
      s.hurtPlayer(a * 0.3, { kind: 'phys', bossName: 'Зерцало', dot: true });
      s.boltFx(this.x, this.y - 20, p.x, p.y - 20, 0xe8e8ff, 1);
    }
    this.shieldIdle = 0;
    this.aggro = true;
    if (this.shield > 0) {
      const ab = Math.min(this.shield, a);
      this.shield -= ab; a -= ab;
    }
    this.hp -= a;
    this.flashT = 0.08;
    this.lastHurt = s.time.now;
    return amount * this.dmgTakenMult;
  }
  applyIgnite(dps: number, t: number) { if (dps >= this.igniteDps || this.igniteT < 0.5) this.igniteDps = dps; this.igniteT = Math.max(this.igniteT, t); }
  applyStun(t: number) {
    if (this.def.behavior === 'brute' || this.def.behavior === 'vessel') t *= 0.35;
    this.stunT = Math.max(this.stunT, t);
    if (this.st === 'windup' && this.tele) { this.tele.cancelled = true; this.st = 'recover'; this.t = 0.2; }
  }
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

  private move(vx: number, vy: number, mult: number, dt: number) {
    const sp = this.effSpeed() * mult;
    this.scene.moveCircle(this, vx * sp * dt, vy * sp * dt, this.r);
  }

  update(dt: number) {
    const s = this.scene;
    const p = s.player;
    const dx = p.x - this.x, dy = p.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;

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
    if (this.maxShield > 0 && this.def.behavior !== 'totem') {
      this.shieldIdle += dt;
      if (this.shieldIdle > 6 && this.shield < this.maxShield) this.shield = this.maxShield;
    }
    if (!this.aggro) {
      if (dist < 520 || (s.time.now - this.lastHurt < 200)) this.aggro = true;
      else { this.syncVisual(dt); return; }
    }
    if (!this.seen && dist < 560) { this.seen = true; s.onEnemySeen(this); }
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
          const e = s.spawnEnemy(s.minionId(), 'normal', this.x + (Math.random() - 0.5) * 50, this.y + (Math.random() - 0.5) * 50, { minion: true });
          if (e) { e.aggro = true; this.minions++; }
        }
        s.fxSummon(this.x, this.y);
      }
    }
    const moving = this.st === 'chase' || this.st === 'lunge' || this.st === 'leap' || this.st === 'flee';
    if (this.mods.has('fireTrail') || this.mods.has('frostTrail')) {
      this.trailT -= dt;
      if (this.trailT <= 0 && moving) {
        this.trailT = 0.35;
        if (this.mods.has('fireTrail')) s.spawnHazard({ x: this.x, y: this.y, r: 22, life: 2.4, dps: this.dmg * 0.7, kind: 'fire' });
        else s.spawnHazard({ x: this.x, y: this.y, r: 26, life: 3.2, dps: 0, kind: 'frost' });
      }
    }
    if (this.mods.has('mirror')) {
      this.mirrorT -= dt;
      if (this.mirrorOn > 0) this.mirrorOn -= dt;
      if (this.mirrorT <= 0) { this.mirrorT = 5.5; this.mirrorOn = 1.6; s.floatText(this.x, this.spriteTop - 26, 'Зерцало!', '#e8e8ff', 13); }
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

    const b = this.def.behavior;
    if (b === 'totem') { this.updateTotem(dt); this.syncVisual(dt); return; }
    if (b === 'thief' || b === 'vessel') { this.updateFleer(dt, dx, dy, dist); this.syncVisual(dt); return; }
    if (b === 'brute') { this.updateBrute(dt, dx, dy, dist); this.syncVisual(dt); return; }
    if (b === 'flyer') { this.updateFlyer(dt, dx, dy, dist); this.syncVisual(dt); return; }
    if (b === 'guard') {
      // щит медленно поворачивается к герою — можно зайти сбоку рывком
      let da = Math.atan2(dy, dx) - this.face; da = Math.atan2(Math.sin(da), Math.cos(da));
      const turn = (this.st === 'windup' || this.st === 'recover' ? 0.6 : 2.2) * dt;
      this.face += Math.max(-turn, Math.min(turn, da));
    }

    const reach = this.r + p.r + 14;
    switch (this.st) {
      case 'idle': this.st = 'chase'; break;
      case 'chase': {
        const los = s.lineOfSight(this.x, this.y, p.x, p.y);
        if (b === 'ranged' || b === 'caster') {
          let mx = 0, my = 0;
          const near = b === 'caster' ? 220 : 170, far = b === 'caster' ? 340 : 300;
          if (b === 'caster' && dist < 140 && this.blinkCd <= 0) { this.blink(); break; }
          if (dist < near && los) { mx = -dx / dist; my = -dy / dist; }
          else if (dist > far || !los) { const v = s.steer(this.x, this.y); mx = v.x; my = v.y; }
          else { mx = -dy / dist * 0.6 * this.orbitDir; my = dx / dist * 0.6 * this.orbitDir; }
          this.move(mx, my, 1, dt);
          if (this.atkCd <= 0 && dist < (b === 'caster' ? 470 : 420) && los && (b !== 'caster' || s.casterCanCast())) {
            this.st = 'windup'; this.t = b === 'caster' ? 0.9 : 0.4;
            this.tx = p.x; this.ty = p.y;
          }
          break;
        }
        if (b === 'bomber' && dist < reach + 26) { this.st = 'fuse'; this.t = 0.55; this.tele = s.addTele({ kind: 'circle', x: this.x, y: this.y, r: 70, dur: 0.55, color: 0xff5a2a, owner: this }); break; }
        if (b === 'skirmisher' && dist < 150 && this.atkCd <= 0 && los) {
          this.st = 'windup'; this.t = 0.25; this.dirX = dx / dist; this.dirY = dy / dist; break;
        }
        if (b === 'charger' && dist > reach + 30 && dist < 380 && this.atkCd <= 0 && los) {
          // разгон: длинная линия-метка, направление фиксируется в начале
          const len = Math.min(dist + 90, 430);
          this.dirX = dx / dist; this.dirY = dy / dist;
          this.st = 'windup'; this.t = 0.75; this.lungeSpd = 660; this.hitCount = 0;
          this.tele = s.addTele({ kind: 'line', x: this.x, y: this.y, angle: Math.atan2(dy, dx), len, width: this.r * 2 + 16, dur: 0.75, color: 0xff6a3a, owner: this });
          this.tx = len / 660;
          break;
        }
        if ((b === 'melee' || b === 'charger' || b === 'guard') && dist < reach && this.atkCd <= 0) {
          const wind = b === 'guard' ? 0.55 : 0.38;
          this.st = 'windup'; this.t = wind;
          this.dirX = dx / dist; this.dirY = dy / dist;
          this.tele = s.addTele({ kind: 'sector', x: this.x, y: this.y, r: reach + 12, angle: Math.atan2(dy, dx), arc: Math.PI * (b === 'guard' ? 0.75 : 0.6), dur: wind, color: 0xff3b3b, owner: this, faint: true });
          break;
        }
        if (dist > reach * 0.8 || b === 'bomber' || b === 'skirmisher') {
          const v = dist < 70 ? { x: dx / dist, y: dy / dist } : s.steer(this.x, this.y);
          this.move(v.x, v.y, 1, dt);
        }
        break;
      }
      case 'windup': {
        if (this.t <= 0) {
          if (b === 'melee' || b === 'guard' || (b === 'charger' && this.lungeSpd === 0)) {
            const d2 = Math.hypot(p.x - this.x, p.y - this.y);
            if (d2 < reach + 12) this.strike(b === 'guard' ? 1.25 : 1);
            this.st = 'recover'; this.t = b === 'guard' ? 0.6 : 0.3; this.atkCd = (b === 'guard' ? 1.6 : 1.15) * this.atkCdMult;
          } else if (b === 'charger') {
            this.st = 'lunge'; this.t = this.tx; this.hitCount = 0;
          } else if (b === 'ranged') {
            const ang = Math.atan2(dy, dx);
            const n = this.rarity === 'rare' ? 3 : 1;
            for (let i = 0; i < n; i++) {
              const a = ang + (i - (n - 1) / 2) * 0.22;
              s.spawnEnemyProjectile(this, this.x, this.y - 14, Math.cos(a) * 270, Math.sin(a) * 270, this.dmg, 'sprout');
            }
            this.st = 'recover'; this.t = 0.25; this.atkCd = 1.9 * this.atkCdMult;
          } else if (b === 'caster') {
            this.curse(this.tx, this.ty);
            if (this.rarity !== 'normal') {
              for (let k = 0; k < (this.rarity === 'rare' ? 2 : 1); k++) {
                const a = Math.random() * Math.PI * 2;
                this.curse(p.x + Math.cos(a) * 90, p.y + Math.sin(a) * 90);
              }
            }
            s.casterCast();
            this.st = 'recover'; this.t = 0.6; this.atkCd = 5.6 * this.atkCdMult;
          } else if (b === 'skirmisher') {
            this.st = 'lunge'; this.t = 0.26; this.hitCount = 0;
          }
          this.tele = null;
        }
        break;
      }
      case 'lunge': case 'leap': {
        const charge = b === 'charger' && this.st === 'lunge';
        const sp = this.st === 'leap' ? 820 : charge ? this.lungeSpd : this.effSpeed() * 3.2;
        const ox = this.x, oy = this.y;
        s.moveCircle(this, this.dirX * sp * dt, this.dirY * sp * dt, this.r);
        const hitWall = charge && Math.hypot(this.x - ox, this.y - oy) < sp * dt * 0.3;
        if (this.hitCount === 0 && Math.hypot(p.x - this.x, p.y - this.y) < reach) {
          this.strike(this.st === 'leap' ? 1.3 : charge ? 1.4 : 1); this.hitCount = 1;
          if (charge) s.pushPlayer(Math.atan2(this.dirY, this.dirX), 260);
        }
        if (this.t <= 0 || hitWall) {
          if (b === 'skirmisher') { this.st = 'retreat'; this.t = 0.35; }
          else if (charge) {
            // после разгона — оглушён: окно для ответа
            this.st = 'dazed'; this.t = hitWall ? 1.6 : 1.1; this.lungeSpd = 0;
            if (hitWall) { s.cameras.main.shake(90, 0.004); s.floatText(this.x, this.spriteTop - 16, 'Оглушён!', '#fff3a0', 14); }
          } else { this.st = 'recover'; this.t = 0.3; }
          this.atkCd = (charge ? 3.2 : 1.6) * this.atkCdMult;
        }
        break;
      }
      case 'retreat': {
        this.move(-dx / dist, -dy / dist, 1.5, dt);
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
      case 'dazed': if (this.t <= 0) this.st = 'chase'; break;
      case 'recover': if (this.t <= 0) this.st = 'chase'; break;
      default: this.st = 'chase';
    }
    this.syncVisual(dt);
  }

  /** Проклятие ведьмы/Баюна: круг на земле, через 0,85 с — урон и замедляющая трясина. */
  private curse(x: number, y: number) {
    const s = this.scene;
    const col = this.def.id === 'bayun' ? 0xc08aff : 0x7fff9a;
    s.addTele({ kind: 'circle', x, y, r: 58, dur: 1.15, color: col, owner: this, swirl: true, onDone: () => {
      const p = s.player;
      if (Math.hypot(p.x - x, p.y - y) < 58 + p.r) {
        s.hurtPlayer(this.dmg, { kind: 'poison', source: this, frost: this.def.id === 'bayun' });
      }
      s.spawnHazard({ x, y, r: 50, life: 2.5, dps: 0, kind: 'frost' });
      s.fx(this.def.id === 'bayun' ? 'violet' : 'poison', 14, x, y);
    } });
  }

  private blink() {
    const s = this.scene, p = s.player;
    this.blinkCd = 5;
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2, d = 230 + Math.random() * 90;
      const nx = p.x + Math.cos(a) * d, ny = p.y + Math.sin(a) * d;
      if (!s.blocked(nx, ny, this.r) && s.lineOfSight(nx, ny, p.x, p.y)) {
        s.fx('violet', 16, this.x, this.y - 20);
        this.x = nx; this.y = ny;
        s.fx('violet', 16, this.x, this.y - 20);
        this.atkCd = Math.max(this.atkCd, 1.6); // после телепорта не колдует сразу
        return;
      }
    }
  }

  private updateTotem(dt: number) {
    const s = this.scene;
    this.buffT -= dt;
    if (this.buffT <= 0) {
      this.buffT = 4;
      let n = 0;
      for (const e of s.enemies) {
        if (e === this || e.dead || e.def.behavior === 'totem' || Math.hypot(e.x - this.x, e.y - this.y) > 240) continue;
        if (!e.bubble) e.bubble = s.add.image(e.x, e.y, 'bubble').setBlendMode(Phaser.BlendModes.ADD).setDepth(9015);
        e.maxShield = Math.max(e.maxShield, Math.round(e.maxHp * 0.35));
        e.shield = e.maxShield; e.shieldIdle = 0;
        s.boltFx(this.x, this.y - 50, e.x, e.y - 20, 0xb48cff, 1);
        if (++n >= 5) break;
      }
    }
  }

  /** Анчутка с мешком и сосуды Кощея убегают от героя. */
  private updateFleer(dt: number, dx: number, dy: number, dist: number) {
    const s = this.scene;
    if (this.isStatic) return;
    const id = this.def.id;
    if (id === 'sack') {
      if (dist > 420 && this.fleeT === 0) return; // ещё не заметил
      this.fleeT += dt;
      if (this.fleeT > 20) { s.thiefEscaped(this); return; }
    }
    if (id === 'duck') {
      // утка кружит по дальней орбите и не даёт подойти
      this.orbitA += this.orbitDir * dt * 1.1;
      const R = 250;
      const gx = s.player.x + Math.cos(this.orbitA) * R, gy = s.player.y + Math.sin(this.orbitA) * R * 0.8;
      const vx = gx - this.x, vy = gy - this.y, L = Math.hypot(vx, vy) || 1;
      const ox = this.x, oy = this.y;
      this.move(vx / L, vy / L, 1, dt);
      if (Math.hypot(this.x - ox, this.y - oy) < 0.5) this.orbitDir *= -1;
      return;
    }
    if (dist < 380) {
      const v = s.steer(this.x, this.y);
      let mx = -v.x * 0.6 - dx / dist * 0.6, my = -v.y * 0.6 - dy / dist * 0.6;
      const L = Math.hypot(mx, my) || 1; mx /= L; my /= L;
      const ox = this.x, oy = this.y;
      this.move(mx, my, 1, dt);
      if (Math.hypot(this.x - ox, this.y - oy) < 0.3) this.move(-my, mx, 1, dt);
    }
  }

  private updateFlyer(dt: number, dx: number, dy: number, dist: number) {
    const s = this.scene, p = s.player;
    const reach = this.r + p.r + 10;
    if (this.st === 'lunge') {
      s.moveCircle(this, this.dirX * 700 * dt, this.dirY * 700 * dt, this.r);
      if (this.hitCount === 0 && dist < reach) { this.strike(); this.hitCount = 1; }
      if (this.t <= 0) { this.st = 'recover'; this.t = 0.5; this.atkCd = 2.6 * this.atkCdMult; }
      return;
    }
    if (this.st === 'windup') {
      if (this.t <= 0) { this.st = 'lunge'; this.t = 0.38; this.hitCount = 0; this.tele = null; }
      return;
    }
    if (this.st === 'recover' && this.t > 0) { this.move(-dx / dist, -dy / dist, 0.7, dt); return; }
    this.st = 'chase';
    this.orbitA += this.orbitDir * dt * 1.6;
    const R = 150;
    const gx = p.x + Math.cos(this.orbitA) * R, gy = p.y + Math.sin(this.orbitA) * R;
    const vx = gx - this.x, vy = gy - this.y, L = Math.hypot(vx, vy) || 1;
    const v = L > 240 ? s.steer(this.x, this.y) : { x: vx / L, y: vy / L };
    this.move(v.x, v.y, 1, dt);
    if (this.atkCd <= 0 && dist < 240 && s.lineOfSight(this.x, this.y, p.x, p.y)) {
      this.st = 'windup'; this.t = 0.45;
      this.dirX = dx / dist; this.dirY = dy / dist;
      this.tele = s.addTele({ kind: 'line', x: this.x, y: this.y, angle: Math.atan2(dy, dx), len: 270, width: 34, dur: 0.45, color: 0xff6a3a, owner: this, faint: true });
    }
  }

  /** Крупные враги (Лихо, Леший, Костомах): три меченые атаки и окно после каждой. */
  private updateBrute(dt: number, dx: number, dy: number, dist: number) {
    const s = this.scene, p = s.player;
    const id = this.def.id;
    if (this.st === 'idle') this.st = 'chase';
    if (this.st === 'chase') {
      if (this.atkCd <= 0 && dist < 420 && s.lineOfSight(this.x, this.y, p.x, p.y)) {
        const ang = Math.atan2(dy, dx);
        let atk: BruteAtk = dist < 130 ? 'slam' : Math.random() < 0.55 ? 'beam' : 'leap';
        if (atk === this.bruteAtk && Math.random() < 0.6) atk = atk === 'slam' ? 'beam' : 'slam';
        if (atk === 'slam' && dist > 160) atk = 'leap';
        this.bruteAtk = atk;
        this.st = 'windup';
        const col = id === 'likho' ? 0xff4a4a : id === 'leshy' ? 0x8fd16a : 0xe0d0b0;
        if (atk === 'slam') {
          this.t = 0.9;
          this.tele = s.addTele({ kind: 'circle', x: this.x, y: this.y, r: 120, dur: 0.9, color: col, owner: this });
          this.tx = this.x; this.ty = this.y;
        } else if (atk === 'beam') {
          this.t = 0.85; this.face = ang;
          this.tele = s.addTele({ kind: 'line', x: this.x, y: this.y, angle: ang, len: 420, width: 48, dur: 0.85, color: col, owner: this });
        } else {
          this.t = 0.95; this.tx = p.x; this.ty = p.y;
          this.tele = s.addTele({ kind: 'circle', x: p.x, y: p.y, r: 86, dur: 0.95, color: col, owner: this });
        }
        return;
      }
      if (dist > 90) { const v = s.steer(this.x, this.y); this.move(v.x, v.y, 1, dt); }
      return;
    }
    if (this.st === 'windup') {
      if (this.bruteAtk === 'leap' && this.t < 0.35) {
        // прыжок: летит к метке последние 0,35 с
        const vx = this.tx - this.x, vy = this.ty - this.y, L = Math.hypot(vx, vy);
        if (L > 4) s.moveCircle(this, (vx / L) * Math.min(L, 900 * dt), (vy / L) * Math.min(L, 900 * dt), this.r);
      }
      if (this.t <= 0) {
        const pp = s.player;
        if (this.bruteAtk === 'slam') {
          if (Math.hypot(pp.x - this.tx, pp.y - this.ty) < 120 + pp.r) this.strike(1.3);
          s.shockFx(this.tx, this.ty, 120);
        } else if (this.bruteAtk === 'beam') {
          if (s.inLine(pp.x, pp.y, this.x, this.y, this.face, 420, 24 + pp.r)) this.strike(1.2, id === 'likho' ? 'fire' : 'phys');
          s.beamFx(this.x, this.y - 30, this.face, 420, id === 'likho' ? 0xff5a3a : id === 'leshy' ? 0x8fd16a : 0xe0d0b0);
        } else {
          if (Math.hypot(pp.x - this.tx, pp.y - this.ty) < 86 + pp.r) this.strike(1.4);
          s.shockFx(this.tx, this.ty, 86);
        }
        this.tele = null;
        this.st = 'dazed'; this.t = 1.0;
        this.atkCd = (this.rarity === 'normal' ? 2.4 : 1.9) * this.atkCdMult;
      }
      return;
    }
    if (this.t <= 0) this.st = 'chase';
  }

  syncVisual(dt: number) {
    if (!this.sprite || !this.sprite.active || !this.sprite.scene) return;
    const moving = this.st === 'chase' || this.st === 'flee' || (this.def.behavior === 'thief' && this.fleeT > 0);
    this.bob += dt * (moving ? 10 : 3);
    const fly = this.def.behavior === 'flyer' || this.def.id === 'duck';
    const by = fly ? -18 + Math.sin(this.bob * 0.6) * 4 : moving ? Math.abs(Math.sin(this.bob)) * -2.5 : Math.sin(this.bob) * 0.8;
    const sp = this.sprite;
    sp.setPosition(this.x, this.y + by).setDepth(this.y);
    if (!this.isStatic) sp.setFlipX(this.def.behavior === 'thief' || this.def.id === 'hare' ? this.scene.player.x > this.x : this.scene.player.x < this.x);
    const base = this.baseScale;
    if (!this.def.frame && sp.anims) sp.anims.timeScale = this.stunT > 0 || this.st === 'dazed' ? 0 : moving || this.st === 'lunge' || this.st === 'retreat' ? 1.6 : 0.7;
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
      else if (this.stunT > 0 || this.st === 'dazed') sp.setTint(0xfff3a0);
      else if (this.mirrorOn > 0) sp.setTint(0xe8e8ff);
      else if (this.igniteT > 0) sp.setTint(0xffb08a);
      else {
        let tint: number | undefined;
        for (const m of this.mods) tint = tint ?? MODIFIERS[m].tint;
        if (tint) sp.setTint(tint); else sp.clearTint();
      }
    }
    this.shadow.setPosition(this.x, this.y + 2);
    this.glow?.setPosition(this.x, this.y + 2);
    if (this.def.behavior === 'totem' && this.glow) this.glow.setAlpha(0.45 + Math.sin(this.scene.gameTime * 4) * 0.2);
    if (this.aura) this.aura.setPosition(this.x, this.y + 2).setRotation(this.scene.gameTime * 1.5).setAlpha(0.6 + Math.sin(this.scene.gameTime * 5) * 0.25);
    if (this.bubble) {
      const on = this.shield > 0 || this.mirrorOn > 0;
      this.bubble.setVisible(on).setTint(this.mirrorOn > 0 ? 0xffffff : 0xb48cff);
      this.bubble.setPosition(this.x, this.y - sp.displayHeight * 0.45).setScale((this.r * 2.6) / 64);
    }
    if (this.shieldG) {
      const g = this.shieldG; g.clear();
      g.lineStyle(4, 0xd8d0b0, this.st === 'dazed' ? 0.2 : 0.75);
      g.beginPath(); g.arc(this.x, this.y - 14, this.r + 10, this.face - 1.05, this.face + 1.05); g.strokePath();
    }
    this.label?.setPosition(this.x, this.spriteTop - 8 + (fly ? -18 : 0));
    if (this.blinkCd > 0) this.blinkCd -= dt;
  }

  /** Убирает всё, кроме спрайта (он растворяется отдельно при смерти). */
  detach() {
    this.shadow.destroy(); this.glow?.destroy(); this.bubble?.destroy(); this.label?.destroy(); this.aura?.destroy(); this.shieldG?.destroy();
    this.glow = undefined; this.bubble = undefined; this.label = undefined; this.aura = undefined; this.shieldG = undefined;
  }

  destroy() {
    this.sprite.destroy(); this.shadow.destroy();
    this.glow?.destroy(); this.bubble?.destroy(); this.label?.destroy(); this.aura?.destroy(); this.shieldG?.destroy();
  }
}
