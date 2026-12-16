import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { BossBase } from './BossBase';
import { UI } from '../ui/UI';

type Attack = 'sweep' | 'mortar' | 'curse' | 'summon' | 'izba' | 'ring';

/**
 * Босс Акта II «Баба-Яга». Фаза 1: метла (сектор) + ступа (рывок по линии) + проклятые круги.
 * Фаза 2 (66%): призывает гусей-лебедей и Баюна, избушка на курьих ножках топчет арену (три удара
 * по следам героя). Фаза 3 (33%): двойной рывок ступы и кольцо колючих семян. Все атаки — с меткой.
 */
export class Yaga extends BossBase {
  name = 'Баба-Яга';
  female = true;
  cd: Record<Attack, number> = { sweep: 0, mortar: 2, curse: 3.5, summon: 4, izba: 6, ring: 5 };
  last: Attack = 'curse';
  izba: Phaser.GameObjects.Image;
  izbaShadow: Phaser.GameObjects.Image;
  dashV = { x: 0, y: 0 };
  dashT = 0;
  dashHit = false;
  dashLeft = 0;

  constructor(scene: GameScene, x: number, y: number, hp: number, level: number) {
    super(scene, x, y, hp, level, 'yaga', 0.95, 0x8fe060);
    this.speed = 70;
    this.r = 36;
    // избушка стоит у края арены, пока Яга не позовёт её
    const W = scene.map.w * 32;
    this.izba = scene.add.image(W * 0.5 - 330, y - 230, 'props2', 'izba').setOrigin(0.5, 0.95).setScale(1.5).setDepth(y - 230).setAlpha(0.95);
    this.izbaShadow = scene.add.image(this.izba.x, this.izba.y, 'shadow').setScale(2.6, 1.6).setDepth(1);
  }

  rise() {
    const s = this.scene;
    this.sprite.setFrame(3).setDepth(this.y);
    this.sprite.y = this.y - 200;
    s.tweens.add({ targets: this.sprite, alpha: 1, duration: 500 });
    s.tweens.add({ targets: this.sprite, y: this.y, duration: 1000, ease: 'Bounce.out' });
    s.cameras.main.flash(300, 90, 140, 60);
    UI.hud.showBanner('Баба-Яга', 'Хозяйка Лихолесья');
    this.poseT = 1.4;
    s.sfxRoar();
    s.time.delayedCall(950, () => { s.cameras.main.shake(400, 0.008); s.shockFx(this.x, this.y, 120); this.active = true; });
  }

  protected tickCds(dt: number) { for (const k of Object.keys(this.cd) as Attack[]) this.cd[k] -= dt; }

  protected checkPhase(frac: number) {
    if (this.phase === 1 && frac <= this.marks[0]) this.enterPhase(2);
    else if (this.phase === 2 && frac <= this.marks[1]) this.enterPhase(3);
  }

  protected onPhase(p: number) {
    const s = this.scene;
    s.sfxRoar();
    if (p === 2) {
      s.toast('Баба-Яга зовёт слуг и избушку!', 'warn');
      this.summon(['gus', 'gus']);
      this.cd.summon = 14; this.cd.izba = 3;
    } else {
      s.toast('Баба-Яга в ярости: ступа быстрее!', 'warn');
      this.speedMult = 1.2;
      this.cd.ring = 2;
    }
  }

  protected frameFor() {
    if (this.state === 'dash' || (this.state === 'windup' && this.last === 'mortar')) return 3;
    if (this.state === 'windup' || this.poseT > 0 || this.state === 'transition') return 2;
    if (this.state === 'recover') return 1;
    return Math.sin(this.bob * 0.8) > 0 ? 0 : 1;
  }

  protected tryAttack(dist: number, ang: number) {
    const ph = this.phase;
    const opts: [Attack, number][] = [];
    if (this.cd.sweep <= 0 && dist < 220) opts.push(['sweep', 3]);
    if (this.cd.mortar <= 0 && dist > 160) opts.push(['mortar', dist > 300 ? 3 : 2]);
    if (this.cd.curse <= 0) opts.push(['curse', 2]);
    if (ph >= 2 && this.cd.summon <= 0 && this.aliveAdds() < 3) opts.push(['summon', 2]);
    if (ph >= 2 && this.cd.izba <= 0) opts.push(['izba', 2.5]);
    if (ph >= 3 && this.cd.ring <= 0) opts.push(['ring', 2]);
    const pool = opts.filter((o) => o[0] !== this.last || opts.length === 1);
    if (!pool.length) return false;
    let r = Math.random() * pool.reduce((a, o) => a + o[1], 0);
    let pickA = pool[0][0];
    for (const o of pool) { r -= o[1]; if (r <= 0) { pickA = o[0]; break; } }
    this.start(pickA, ang);
    return true;
  }

  private start(a: Attack, ang: number) {
    const s = this.scene, p = s.player, k = this.scale, ph = this.phase;
    this.last = a;
    this.curTeles = [];
    if (a === 'sweep') {
      const dur = ph === 3 ? 0.7 : 0.85, arc = (140 * Math.PI) / 180;
      this.tele({ kind: 'sector', x: this.x, y: this.y, r: 190, angle: ang, arc, dur, color: 0xff3b3b,
        onDone: () => {
          if (s.inSector(p.x, p.y, this.x, this.y, 190 + p.r, ang, arc)) { s.hurtPlayer(16 * k, { kind: 'phys', bossName: 'Метла Яги' }); s.pushPlayer(ang, 900); }
          s.fx('ichor', 16, this.x + Math.cos(ang) * 100, this.y + Math.sin(ang) * 100);
          s.cameras.main.shake(160, 0.005); this.poseT = 0.4;
        } });
      this.startWindup(dur, ph === 3 ? 1.2 : 1.6); this.cd.sweep = 4;
    } else if (a === 'mortar') {
      this.dashLeft = ph === 3 ? 2 : 1;
      this.mortarTele(ang);
      this.cd.mortar = ph === 3 ? 6 : 7.5;
    } else if (a === 'curse') {
      const dur = 1.1;
      const n = ph === 1 ? 3 : ph === 2 ? 4 : 5;
      const spots = [{ x: p.x, y: p.y }];
      for (let i = 1; i < n; i++) { const a2 = Math.random() * Math.PI * 2, d = 120 + Math.random() * 140; spots.push({ x: p.x + Math.cos(a2) * d, y: p.y + Math.sin(a2) * d }); }
      for (const sp of spots) {
        this.tele({ kind: 'circle', x: sp.x, y: sp.y, r: 85, dur, color: 0x8fe060, swirl: true,
          onDone: () => {
            if (Math.hypot(p.x - sp.x, p.y - sp.y) < 85 + p.r * 0.5) s.hurtPlayer(13 * k, { kind: 'poison', poison: 3 * k, bossName: 'Проклятие Яги' });
            s.fx('poison', 22, sp.x, sp.y);
            s.spawnHazard({ x: sp.x, y: sp.y, r: 60, life: 4, dps: 0, kind: 'frost' });
          } });
      }
      this.poseT = dur;
      this.startWindup(dur, 1.6); this.cd.curse = 6.5;
    } else if (a === 'summon') {
      s.sfxRoar();
      this.summon(this.aliveAdds() < 2 ? ['gus', 'bayun'] : ['gus']);
      this.poseT = 0.8;
      this.startWindup(0.8, 1.2); this.cd.summon = 16;
    } else if (a === 'izba') {
      this.izbaStomp();
      this.startWindup(0.6, 3.2); this.cd.izba = 13;
    } else {
      // кольцо колючих семян: метка вокруг Яги, затем 12 снарядов по кругу
      const dur = 0.8;
      this.tele({ kind: 'circle', x: this.x, y: this.y, r: 70, dur, color: 0xc0ff60,
        onDone: () => {
          const n = 12, off = Math.random();
          for (let i = 0; i < n; i++) { const a2 = ((i + off) / n) * Math.PI * 2; s.spawnEnemyProjectile(null, this.x, this.y - 40, Math.cos(a2) * 230, Math.sin(a2) * 230, 11 * k, 'sprout', 'Семя Яги'); }
          this.poseT = 0.5;
        } });
      this.startWindup(dur, 1.4); this.cd.ring = 7;
    }
  }

  private mortarTele(ang: number) {
    const s = this.scene;
    const dur = this.phase === 3 ? 0.75 : 0.9;
    const len = 520;
    this.tele({ kind: 'line', x: this.x, y: this.y, angle: ang, len, width: 70, dur, color: 0xff7a3b,
      onDone: () => {
        this.state = 'dash'; this.dashT = len / 900; this.dashHit = false;
        this.dashV = { x: Math.cos(ang) * 900, y: Math.sin(ang) * 900 };
        s.fx('dash', 14, this.x, this.y);
      } });
    this.state = 'windup'; this.stateT = 99; this.recoverT = 1.9; this.poseT = 0;
  }

  protected dashUpdate(dt: number) {
    const s = this.scene, p = s.player;
    const ox = this.x, oy = this.y;
    s.moveCircle(this, this.dashV.x * dt, this.dashV.y * dt, 28);
    this.dashT -= dt;
    if (!this.dashHit && Math.hypot(p.x - this.x, p.y - this.y) < 50 + p.r) {
      this.dashHit = true; s.hurtPlayer(18 * this.scale, { kind: 'phys', bossName: 'Ступа Яги' }); s.pushPlayer(Math.atan2(this.dashV.y, this.dashV.x), 1200);
    }
    if (Math.random() < 0.5) s.fx('dash', 2, this.x, this.y);
    const stuck = Math.hypot(this.x - ox, this.y - oy) < 900 * dt * 0.3;
    if (this.dashT <= 0 || stuck) {
      s.shockFx(this.x, this.y, 90);
      this.dashLeft--;
      if (this.dashLeft > 0) {
        this.mortarTele(Math.atan2(p.y - this.y, p.x - this.x));
      } else {
        // приземление: окно уязвимости длиннее, если врезалась в стену
        this.state = 'recover'; this.stateT = this.recoverT + (stuck ? 0.8 : 0);
        this.stats.windows++;
        s.floatText(this.x, this.y - 150, stuck ? 'Застряла!' : 'Открылась!', '#ffd36b');
      }
    }
  }

  private izbaStomp() {
    const s = this.scene, p = s.player, k = this.scale;
    s.toast('Избушка на курьих ножках!', 'warn');
    for (let i = 0; i < 3; i++) {
      s.later(i * 0.75, () => {
        if (this.dead) return;
        const tx = p.x + (Math.random() - 0.5) * 40, ty = p.y + (Math.random() - 0.5) * 40;
        this.tele({ kind: 'circle', x: tx, y: ty, r: 115, dur: 1.0, color: 0xff3b3b,
          onDone: () => {
            if (Math.hypot(p.x - tx, p.y - ty) < 115 + p.r * 0.5) s.hurtPlayer(17 * k, { kind: 'phys', bossName: 'Избушка' });
            s.shockFx(tx, ty, 115); s.cameras.main.shake(220, 0.01);
          } });
        s.tweens.add({ targets: [this.izba, this.izbaShadow], x: tx, duration: 900, ease: 'Quad.inOut' });
        s.tweens.add({ targets: this.izba, y: ty, duration: 900, ease: 'Back.in', onUpdate: () => this.izba.setDepth(this.izba.y) });
        s.tweens.add({ targets: this.izbaShadow, y: ty, duration: 900 });
      });
    }
  }

  protected extraDestroy() {
    const s = this.scene;
    s.tweens.add({ targets: [this.izba, this.izbaShadow], alpha: 0, duration: 1400, onComplete: () => { this.izba.destroy(); this.izbaShadow.destroy(); } });
  }
}
