import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { Target } from './types';
import type { Enemy } from './Enemy';
import { ORIGIN_Y } from '../gfx/assets';
import { UI } from '../ui/UI';

type Attack = 'tail' | 'jets' | 'whirl' | 'summon';
type BossState = 'wait' | 'windup' | 'recover' | 'transition';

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
  state: BossState = 'wait';
  stateT = 1.6;
  recoverT = 1.5;
  cd: Record<Attack, number> = { tail: 0, jets: 1.5, whirl: 3, summon: 6 };
  curTeles: { cancelled: boolean }[] = [];
  adds: Enemy[] = [];
  floodGrace = 0;
  safeRings: Phaser.GameObjects.Image[] = [];
  /** Счётчики для автотеста баланса */
  stats = { windows: 0 };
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
    this.glow = scene.add.image(x, y, 'soft').setTint(0x40e0c0).setBlendMode(Phaser.BlendModes.ADD).setScale(4.2, 1.6).setAlpha(0.6).setDepth(2);
    this.sprite = scene.add.sprite(x, y, 'vodyanik', 0).setOrigin(0.5, ORIGIN_Y.boss).setScale(0.85).setAlpha(0);
    const W = scene.map.w * 32, H = scene.map.h * 32;
    this.flood = scene.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(3).setAlpha(0);
    this.waterTS = scene.make.tileSprite({ x: 0, y: 0, width: W, height: H, key: 'tex_water', add: false }).setOrigin(0);
  }

  takeHit(amount: number) {
    if (this.dead || !this.active) return 0;
    amount *= this.state === 'recover' ? 1.25 : this.state === 'transition' ? 0.5 : 1;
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
    // золотой контур безопасной суши — читается даже в темноте
    for (const r of this.safeRings) r.destroy();
    this.safeRings = this.islands.map((is) => this.scene.add.image(is.x, is.y, 'ring').setDepth(4).setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffe08a).setScale((is.r * 0.95) / 28, (is.r * 0.95) / 28).setAlpha(0));
    void W; void H;
  }

  private enterPhase(p: number) {
    // смена фазы: короткая пауза, все заряженные атаки отменяются
    this.cancelTeles();
    this.state = 'transition'; this.stateT = 2.0; this.poseT = 2.0;
    this.scene.cameras.main.shake(500, 0.006);
    this.setPhase(p);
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
      this.islandT = 12;
      this.redrawFlood();
      s.tweens.add({ targets: this, floodAlpha: 1, duration: 1500 });
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        const e = s.spawnEnemy('mavka', 'normal', this.x + Math.cos(a) * 160, this.y + Math.sin(a) * 160, { minion: true });
        if (e) { e.aggro = true; e.dmg *= 0.7; this.adds.push(e); }
      }
      this.cd.summon = 16;
    } else if (p === 3) {
      s.toast('Водяник в ярости!', 'warn');
      s.sfxRoar();
      s.tweens.add({ targets: this, floodAlpha: 0, duration: 1500 });
      for (const r of this.runeImgs) s.tweens.add({ targets: r, alpha: 0, duration: 1200, onComplete: () => r.destroy() });
      this.runeImgs = [];
      this.speedMult = 1.2;
      for (const r of this.safeRings) r.destroy();
      this.safeRings = [];
    }
  }

  inFlood(px: number, py: number) {
    if (this.phase !== 2 || this.floodAlpha < 0.5) return false;
    for (const is of this.islands) if ((px - is.x) ** 2 + (py - is.y) ** 2 < (is.r * 0.9) ** 2) return false;
    return true;
  }

  /** Уязвимость в окне восстановления: +25% получаемого урона; во время смены фазы — −50%. */
  get vulnerable() { return this.state === 'recover'; }

  private cancelTeles() { for (const t of this.curTeles) t.cancelled = true; this.curTeles = []; }

  private startAttack(a: Attack, dist: number, ang: number) {
    const s = this.scene, p = s.player;
    const k = this.scale, ph = this.phase;
    this.lastAttack = a;
    this.state = 'windup';
    this.poseT = 0;
    this.curTeles = [];
    const tele = (o: Parameters<GameScene['addTele']>[0]) => { const t = s.addTele(o); this.curTeles.push(t); return t; };
    void dist;
    if (a === 'tail') {
      const dur = ph === 3 ? 0.75 : 0.95;
      const arc = (150 * Math.PI) / 180;
      tele({ kind: 'sector', x: this.x, y: this.y, r: 200, angle: ang, arc, dur, color: 0xff3b3b, owner: this,
        onDone: () => {
          if (s.inSector(p.x, p.y, this.x, this.y, 200 + p.r, ang, arc)) s.hurtPlayer(15 * k, { kind: 'phys', bossName: this.name });
          s.splashFx(this.x + Math.cos(ang) * 110, this.y + Math.sin(ang) * 110, 24);
          s.cameras.main.shake(180, 0.006);
          this.poseT = 0.5;
        } });
      this.stateT = dur; this.recoverT = ph === 3 ? 1.3 : 1.7; this.cd.tail = 4.5;
    } else if (a === 'jets') {
      const dur = ph === 3 ? 0.85 : 1.05;
      const n = ph === 1 ? 3 : ph === 2 ? 4 : 5;
      let hit = false;
      for (let i = 0; i < n; i++) {
        const la = ang + (i - (n - 1) / 2) * 0.36;
        tele({ kind: 'line', x: this.x, y: this.y - 10, angle: la, len: 620, width: 40, dur, color: 0x4fc3ff, owner: this,
          onDone: () => {
            // один залп ранит не больше одного раза
            if (!hit && s.inLine(p.x, p.y, this.x, this.y - 10, la, 620, 20 + p.r)) { hit = true; s.hurtPlayer(12 * k, { kind: 'water', bossName: this.name }); }
            s.waterJetFx(this.x, this.y - 10, la, 620);
            this.poseT = 0.5;
          } });
      }
      s.sfxSplash();
      this.stateT = dur; this.recoverT = ph === 3 ? 1.5 : 2.0; this.cd.jets = 6;
    } else if (a === 'whirl') {
      const dur = 1.25;
      const spots = [{ x: p.x, y: p.y }];
      if (ph === 3) spots.push({ x: p.x + Math.cos(ang + 1.6) * 150, y: p.y + Math.sin(ang + 1.6) * 150 });
      for (const sp of spots) {
        tele({ kind: 'circle', x: sp.x, y: sp.y, r: 110, dur, color: 0x3aa0ff, owner: this, swirl: true,
          onDone: () => {
            if (Math.hypot(p.x - sp.x, p.y - sp.y) < 110 + p.r * 0.5) s.hurtPlayer(20 * k, { kind: 'water', bossName: this.name });
            s.splashFx(sp.x, sp.y, 50);
            s.cameras.main.shake(220, 0.008);
          } });
      }
      this.stateT = dur; this.recoverT = 1.5; this.cd.whirl = 7;
    } else {
      // призыв: короткий рёв, из омута встают помощники (не больше двух живых)
      s.sfxRoar();
      s.cameras.main.shake(300, 0.004);
      const ids = ph === 3 ? (['mavka', 'upyr'] as const) : (['upyr', 'upyr'] as const);
      for (const id of ids) {
        const a2 = Math.random() * Math.PI * 2;
        const x = this.x + Math.cos(a2) * 150, y = this.y + Math.sin(a2) * 150;
        s.splashFx(x, y, 20);
        const e = s.spawnEnemy(id, 'normal', x, y, { minion: true });
        if (e) { e.aggro = true; e.dmg *= 0.7; this.adds.push(e); }
      }
      this.poseT = 0.8;
      this.stateT = 0.8; this.recoverT = 1.2; this.cd.summon = 18;
    }
    this.atkT = this.stateT;
  }

  private chooseAttack(dist: number): Attack | null {
    const ph = this.phase;
    const opts: [Attack, number][] = [];
    const aliveAdds = this.adds.filter((e) => !e.dead).length;
    if (this.cd.tail <= 0 && dist < 240) opts.push(['tail', 3]);
    if (this.cd.jets <= 0) opts.push(['jets', dist > 240 ? 3 : 1.5]);
    if (ph >= 2 && this.cd.whirl <= 0) opts.push(['whirl', 2]);
    if (ph >= 2 && this.cd.summon <= 0 && aliveAdds < 2) opts.push(['summon', 2.5]);
    const pool = opts.filter((o) => o[0] !== this.lastAttack || opts.length === 1);
    if (!pool.length) return null;
    let r = Math.random() * pool.reduce((a, o) => a + o[1], 0);
    for (const o of pool) { r -= o[1]; if (r <= 0) return o[0]; }
    return pool[0][0];
  }

  update(dt: number) {
    const s = this.scene, p = s.player;
    if (this.flashT > 0) this.flashT -= dt;
    if (this.igniteT > 0) { this.igniteT -= dt; s.dot(this, this.igniteDps * dt, 'fire'); }
    if (this.dead) return;
    this.flood.setAlpha(this.floodAlpha);
    for (const r of this.safeRings) r.setAlpha(this.floodAlpha * (0.55 + Math.sin(this.bob * 3) * 0.25));
    if (this.active && !p.dead) {
      const frac = this.hp / this.maxHp;
      if (this.phase === 1 && frac <= 0.6) this.enterPhase(2);
      else if (this.phase === 2 && frac <= 0.25) this.enterPhase(3);

      if (this.phase === 2) {
        this.islandT -= dt;
        if (this.islandT <= 0) {
          this.islandT = 12;
          for (const is of this.islands) is.r = Math.max(62, is.r * 0.85);
          this.redrawFlood();
          s.toast('Островки уходят под воду…', 'warn');
        }
        this.floodTick -= dt;
        if (this.inFlood(p.x, p.y)) {
          p.slowT = Math.max(p.slowT, 0.3);
          this.floodGrace += dt;
          if (this.floodGrace > 0.8 && this.floodTick <= 0) { this.floodTick = 0.6; s.hurtPlayer(3 * this.scale, { kind: 'water', bossName: 'Омут', dot: true }); }
        } else this.floodGrace = 0;
      }

      for (const kk of Object.keys(this.cd) as Attack[]) this.cd[kk] -= dt;
      const dx = p.x - this.x, dy = p.y - this.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (this.stunT > 0) this.stunT -= dt;
      else {
        this.stateT -= dt;
        if (this.state === 'wait') {
          if (dist > 140) {
            const sp = 58 * this.speedMult * (this.slowT > 0 ? 0.8 : 1);
            s.moveCircle(this, (dx / dist) * sp * dt, (dy / dist) * sp * dt, 30);
          }
          if (this.stateT <= 0) {
            const a = this.chooseAttack(dist);
            if (a) this.startAttack(a, dist, Math.atan2(dy, dx)); else this.stateT = 0.3;
          }
        } else if (this.state === 'windup') {
          if (this.stateT <= 0) {
            this.state = 'recover'; this.stateT = this.recoverT;
            this.stats.windows++;
            s.floatText(this.x, this.y - 150, 'Открылся!', '#ffd36b');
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
    const st = this.state;
    sp.setFrame(st === 'transition' || this.phase === 3 ? 3 : st === 'windup' || this.poseT > 0 ? 2 : st === 'recover' ? 1 : Math.sin(this.bob * 0.8) > 0 ? 0 : 1);
    sp.setScale(0.85 * (1 + Math.sin(this.bob) * 0.01), 0.85 * (1 - Math.sin(this.bob) * 0.015));
    if (this.active) sp.setPosition(this.x, this.y + Math.sin(this.bob) * 2).setDepth(this.y);
    sp.setFlipX(p.x < this.x);
    if (this.flashT > 0) sp.setTintFill(0xffffff);
    else if (st === 'windup' && Math.sin(this.bob * 9) > 0) sp.setTint(0xffd0a0);
    else if (st === 'recover') sp.setTint(0x8fa4b0);
    else if (this.phase === 3) sp.setTint(0xffa0a0);
    else sp.clearTint();
    this.shadow.setPosition(this.x, this.y + 4);
    this.glow.setPosition(this.x, this.y + 4).setAlpha(0.45 + Math.sin(this.bob * 2) * 0.15);
  }

  destroyVisuals() {
    const s = this.scene;
    for (const r of this.runeImgs) r.destroy();
    this.runeImgs = [];
    for (const r of this.safeRings) r.destroy();
    this.safeRings = [];
    this.cancelTeles();
    this.sprite.setTint(0x506060);
    s.tweens.add({ targets: this.sprite, y: this.y + 50, scaleY: 0.5, duration: 1600, ease: 'Quad.in' });
    s.tweens.add({ targets: [this.sprite, this.glow, this.shadow], alpha: 0, duration: 1600, onComplete: () => { this.sprite.destroy(); this.glow.destroy(); this.shadow.destroy(); } });
    s.tweens.add({ targets: this, floodAlpha: 0, duration: 1000, onUpdate: () => this.flood.setAlpha(this.floodAlpha) });
  }
}
