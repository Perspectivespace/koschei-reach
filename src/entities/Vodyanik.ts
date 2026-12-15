import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { Target } from './types';
import { ORIGIN_Y } from '../gfx/assets';
import { UI } from '../ui/UI';

type Attack = 'tail' | 'jets' | 'whirl';

/** Босс Акта I. Три фазы по prototype-content.md, все атаки с метками на земле. */
export class Vodyanik implements Target {
  isBoss = true;
  name = 'Водяник';
  x: number; y: number; r = 46;
  hp: number; maxHp: number;
  dead = false;
  active = false;
  phase = 1;
  atkT = 2.2;
  castT = 0;
  contactT = 0;
  speedMult = 1;
  scale: number;
  flashT = 0; stunT = 0; slowT = 0;
  igniteDps = 0; igniteT = 0;
  islands: { x: number; y: number; r: number }[] = [];
  islandT = 10;
  floodAlpha = 0;
  floodTick = 0;
  lastAttack: Attack = 'jets';
  sprite: Phaser.GameObjects.Sprite;
  poseT = 0;
  runeImgs: Phaser.GameObjects.Image[] = [];
  waterTS: Phaser.GameObjects.TileSprite;
  shadow: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  flood: Phaser.GameObjects.RenderTexture;
  bob = 0;

  constructor(public scene: GameScene, x: number, y: number, hp: number, level: number) {
    this.x = x; this.y = y; this.maxHp = this.hp = hp;
    this.scale = 1 + 0.12 * (level - 1);
    this.shadow = scene.add.image(x, y, 'shadow').setScale(3.6, 2.6).setDepth(1);
    this.glow = scene.add.image(x, y, 'glowFeet').setTint(0x40e0c0).setBlendMode(Phaser.BlendModes.ADD).setScale(4, 3).setAlpha(0.6).setDepth(2);
    this.sprite = scene.add.sprite(x, y, 'vodyanik', 0).setOrigin(0.5, ORIGIN_Y.boss).setScale(0.85).setAlpha(0);
    const W = scene.map.w * 32, H = scene.map.h * 32;
    this.flood = scene.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(3).setAlpha(0);
    this.waterTS = scene.make.tileSprite({ x: 0, y: 0, width: W, height: H, key: 'tex_water', add: false }).setOrigin(0);
  }

  takeHit(amount: number) {
    if (this.dead || !this.active) return 0;
    this.hp -= amount;
    this.flashT = 0.07;
    return amount;
  }
  applyIgnite(dps: number, t: number) { this.igniteDps = Math.max(this.igniteDps * (this.igniteT > 0 ? 1 : 0), dps); this.igniteT = Math.max(this.igniteT, t); }
  applyStun(t: number) { this.stunT = Math.max(this.stunT, t * 0.25); }
  applySlow(t: number) { this.slowT = Math.max(this.slowT, t * 0.5); }
  igniteActive() { return this.igniteT > 0; }

  rise() {
    const s = this.scene;
    // выход босса: поднимается из омута, вспышка, имя крупно
    this.sprite.setFrame(2).setDepth(this.y);
    this.sprite.y = this.y + 60;
    s.tweens.add({ targets: this.sprite, alpha: 1, duration: 700 });
    s.tweens.add({ targets: this.sprite, y: this.y, duration: 1100, ease: 'Back.out' });
    s.cameras.main.flash(350, 30, 90, 100);
    UI.hud.showBanner('Водяник', 'Хозяин Гнилой Топи');
    this.poseT = 1.4;
    s.sfxRoar();
    s.cameras.main.shake(600, 0.006);
    s.splashFx(this.x, this.y, 40);
    s.time.delayedCall(900, () => { this.active = true; });
  }

  private redrawFlood() {
    const W = this.scene.map.w * 32, H = this.scene.map.h * 32;
    this.flood.clear();
    // вода паводка: та же пиксельная текстура, что и омуты, но светлее — её видно сразу
    this.waterTS.setTilePosition(this.scene.time.now * 0.01, 0).setTint(0x9fe0e8);
    this.flood.draw(this.waterTS, 0, 0);
    this.flood.fill(0x2a8aa0, 0.35);
    const img = this.scene.lightImg;
    for (const is of this.islands) {
      img.setScale((is.r * 2.3) / 256).setAlpha(1);
      for (let i = 0; i < 3; i++) this.flood.erase(img, is.x, is.y);
    }
    // безопасные островки отмечены светящимися рунами
    for (const r of this.runeImgs) r.destroy();
    this.runeImgs = this.islands.map((is) => {
      const r = this.scene.add.image(is.x, is.y, 'props', 'runes').setDepth(4).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffe9a0)
        .setScale((is.r * 1.9) / 120, (is.r * 1.3) / 120).setAlpha(0);
      this.scene.tweens.add({ targets: r, alpha: 0.75, duration: 600 });
      this.scene.tweens.add({ targets: r, angle: 360, duration: 14000, repeat: -1 });
      return r;
    });
    void W; void H;
  }

  private setPhase(p: number) {
    const s = this.scene;
    this.phase = p;
    if (p === 2) {
      s.toast('Водяник затапливает логово! Держись островков.', 'warn');
      s.sfxRoar();
      const cx = this.scene.map.w * 16, cy = this.scene.map.h * 16;
      this.islands = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.random() * 0.6;
        const d = 150 + Math.random() * 120;
        this.islands.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: 105 });
      }
      this.islandT = 10;
      this.redrawFlood();
      s.tweens.add({ targets: this, floodAlpha: 1, duration: 1500 });
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        const e = s.spawnEnemy('mavka', 'normal', this.x + Math.cos(a) * 160, this.y + Math.sin(a) * 160, { minion: true });
        if (e) e.aggro = true;
      }
    } else if (p === 3) {
      s.toast('Водяник в ярости!', 'warn');
      s.sfxRoar();
      s.tweens.add({ targets: this, floodAlpha: 0, duration: 1500 });
      for (const r of this.runeImgs) s.tweens.add({ targets: r, alpha: 0, duration: 1200, onComplete: () => r.destroy() });
      this.runeImgs = [];
      this.speedMult = 1.3;
    }
  }

  inFlood(px: number, py: number) {
    if (this.phase !== 2 || this.floodAlpha < 0.5) return false;
    for (const is of this.islands) if ((px - is.x) ** 2 + (py - is.y) ** 2 < (is.r * 0.9) ** 2) return false;
    return true;
  }

  private attack() {
    const s = this.scene, p = s.player;
    const dx = p.x - this.x, dy = p.y - this.y;
    const dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    let a: Attack;
    if (this.phase === 3 && this.lastAttack !== 'whirl' && Math.random() < 0.5) a = 'whirl';
    else if (dist < 210) a = Math.random() < 0.7 ? 'tail' : 'jets';
    else a = 'jets';
    this.lastAttack = a;
    this.poseT = 0.8;
    const k = this.scale;
    const cdMul = this.phase === 3 ? 0.77 : this.phase === 2 ? 1.2 : 1;
    if (a === 'tail') {
      const dur = 0.9 / this.speedMult;
      s.addTele({ kind: 'sector', x: this.x, y: this.y, r: 190, angle: ang, arc: (150 * Math.PI) / 180, dur, color: 0xff3b3b, owner: this,
        onDone: () => {
          if (s.inSector(p.x, p.y, this.x, this.y, 190 + p.r, ang, (150 * Math.PI) / 180)) s.hurtPlayer(18 * k, { kind: 'phys', bossName: this.name });
          s.splashFx(this.x + Math.cos(ang) * 110, this.y + Math.sin(ang) * 110, 24);
          s.cameras.main.shake(180, 0.006);
        } });
      this.castT = dur + 0.35;
    } else if (a === 'jets') {
      const dur = 0.85 / this.speedMult;
      const n = this.phase === 1 ? 3 : 5;
      for (let i = 0; i < n; i++) {
        const la = ang + (i - (n - 1) / 2) * 0.32;
        s.addTele({ kind: 'line', x: this.x, y: this.y - 10, angle: la, len: 600, width: 38, dur, color: 0x4fc3ff, owner: this,
          onDone: () => {
            if (s.inLine(p.x, p.y, this.x, this.y - 10, la, 600, 19 + p.r)) s.hurtPlayer(14 * k, { kind: 'water', bossName: this.name });
            s.waterJetFx(this.x, this.y - 10, la, 600);
          } });
      }
      s.sfxSplash();
      this.castT = dur + 0.4;
    } else {
      const dur = 1.4;
      const tx = p.x, ty = p.y;
      s.addTele({ kind: 'circle', x: tx, y: ty, r: 115, dur, color: 0x3aa0ff, owner: this, swirl: true,
        onDone: () => {
          const d = Math.hypot(p.x - tx, p.y - ty);
          if (d < 115 + p.r * 0.5) s.hurtPlayer(26 * k, { kind: 'water', bossName: this.name });
          s.splashFx(tx, ty, 50);
          s.cameras.main.shake(220, 0.008);
        } });
      this.castT = 0.6;
    }
    this.atkT = (1.6 + Math.random() * 0.8) * cdMul;
  }

  update(dt: number) {
    const s = this.scene, p = s.player;
    if (this.flashT > 0) this.flashT -= dt;
    if (this.igniteT > 0) { this.igniteT -= dt; s.dot(this, this.igniteDps * dt, 'fire'); }
    if (this.dead) return;
    this.flood.setAlpha(this.floodAlpha);
    if (this.active && !p.dead) {
      const frac = this.hp / this.maxHp;
      if (this.phase === 1 && frac <= 0.6) this.setPhase(2);
      else if (this.phase === 2 && frac <= 0.25) this.setPhase(3);

      if (this.phase === 2) {
        this.islandT -= dt;
        if (this.islandT <= 0) {
          this.islandT = 10;
          for (const is of this.islands) is.r = Math.max(48, is.r * 0.8);
          this.redrawFlood();
          s.toast('Островки уходят под воду…', 'warn');
        }
        this.floodTick -= dt;
        if (this.inFlood(p.x, p.y)) {
          p.slowT = Math.max(p.slowT, 0.3);
          if (this.floodTick <= 0) { this.floodTick = 0.5; s.hurtPlayer(4 * this.scale, { kind: 'water', bossName: 'Омут', dot: true }); }
        }
      }

      if (this.stunT > 0) this.stunT -= dt;
      else {
        this.castT -= dt;
        this.atkT -= dt;
        const dx = p.x - this.x, dy = p.y - this.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (this.castT <= 0) {
          if (dist > 130) {
            const sp = 62 * this.speedMult * (this.slowT > 0 ? 0.8 : 1);
            s.moveCircle(this, (dx / dist) * sp * dt, (dy / dist) * sp * dt, 30);
          }
          if (this.atkT <= 0) this.attack();
        }
        this.contactT -= dt;
        if (dist < this.r + p.r && this.contactT <= 0) { this.contactT = 1; s.hurtPlayer(9 * this.scale, { kind: 'phys', bossName: this.name }); }
      }
      if (this.slowT > 0) this.slowT -= dt;
    }
    this.bob += dt * 2;
    this.poseT = Math.max(0, this.poseT - dt);
    const sp = this.sprite;
    sp.setFrame(this.phase === 3 ? 3 : this.poseT > 0 ? 2 : Math.sin(this.bob * 0.8) > 0 ? 0 : 1);
    sp.setScale(0.85 * (1 + Math.sin(this.bob) * 0.01), 0.85 * (1 - Math.sin(this.bob) * 0.015));
    if (this.active) sp.setPosition(this.x, this.y + Math.sin(this.bob) * 2).setDepth(this.y);
    sp.setFlipX(p.x < this.x);
    if (this.flashT > 0) sp.setTintFill(0xffffff);
    else if (this.phase === 3) sp.setTint(0xffa0a0);
    else sp.clearTint();
    this.shadow.setPosition(this.x, this.y + 4);
    this.glow.setPosition(this.x, this.y + 4).setAlpha(0.45 + Math.sin(this.bob * 2) * 0.15);
  }

  destroyVisuals() {
    const s = this.scene;
    for (const r of this.runeImgs) r.destroy();
    this.runeImgs = [];
    this.sprite.setTint(0x506060);
    s.tweens.add({ targets: this.sprite, y: this.y + 50, scaleY: 0.5, duration: 1600, ease: 'Quad.in' });
    s.tweens.add({ targets: [this.sprite, this.glow, this.shadow], alpha: 0, duration: 1600, onComplete: () => { this.sprite.destroy(); this.glow.destroy(); this.shadow.destroy(); } });
    s.tweens.add({ targets: this, floodAlpha: 0, duration: 1000, onUpdate: () => this.flood.setAlpha(this.floodAlpha) });
  }
}
