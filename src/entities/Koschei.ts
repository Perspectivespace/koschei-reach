import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import type { Enemy } from './Enemy';
import { BossBase } from './BossBase';
import { UI } from '../ui/UI';

type Attack = 'sword' | 'bolts' | 'bones' | 'summon' | 'nova';
type Seal = 'none' | 'hare' | 'duck' | 'egg' | 'needle';

/**
 * Босс Акта III «Кощей Бессмертный». Смерть его спрятана в сосудах:
 * на 70% он бессмертен, пока не пойманы заяц и утка; на 35% — пока не разбиты яйцо и игла.
 * После иглы Кощей смертен и в ярости (фаза 3). Атаки: меч (сектор), веер навьих стрел,
 * костяные круги, призыв дружинников, в ярости — кольцо смерти вокруг себя.
 */
export class Koschei extends BossBase {
  name = 'Кощей Бессмертный';
  marks = [0.7, 0.35];
  cd: Record<Attack, number> = { sword: 0, bolts: 2, bones: 4, summon: 8, nova: 4 };
  last: Attack = 'bones';
  seal: Seal = 'none';
  vessel: Enemy | null = null;
  vesselsBroken = 0;

  constructor(scene: GameScene, x: number, y: number, hp: number, level: number) {
    super(scene, x, y, hp, level, 'koschei', 0.9, 0xa060ff);
    this.speed = 62;
    this.r = 40;
  }

  get immortal() { return this.seal !== 'none'; }

  status() {
    switch (this.seal) {
      case 'hare': return 'бессмертен — догони зайца';
      case 'duck': return 'бессмертен — сбей утку';
      case 'egg': return 'бессмертен — разбей яйцо';
      case 'needle': return 'бессмертен — сломай иглу';
      default: return this.phase === 3 ? 'смертен!' : '';
    }
  }

  protected hpFloor() {
    if (this.immortal) return this.hp;
    if (this.phase === 1) return this.maxHp * this.marks[0];
    if (this.phase === 2) return this.maxHp * this.marks[1];
    return 0;
  }

  takeHit(amount: number) {
    const got = super.takeHit(amount);
    if (this.immortal && amount > 0 && this.active && Math.random() < 0.15) this.scene.floatText(this.x, this.y - 170, 'Бессмертен', '#b48cff', 13);
    return got;
  }

  rise() {
    const s = this.scene;
    this.sprite.setFrame(3).setDepth(this.y);
    s.tweens.add({ targets: this.sprite, alpha: 1, duration: 1200 });
    s.cameras.main.flash(400, 80, 40, 120);
    UI.hud.showBanner('Кощей Бессмертный', 'Царь Нави');
    this.poseT = 1.6;
    s.sfxRoar();
    s.fx('violet', 60, this.x, this.y - 60);
    s.time.delayedCall(1100, () => { s.cameras.main.shake(500, 0.008); this.active = true; });
  }

  protected tickCds(dt: number) {
    // пока герой ловит сосуд, Кощей атакует реже — погоня не превращается в мясорубку
    const m = this.immortal ? 0.7 : 1;
    for (const k of Object.keys(this.cd) as Attack[]) this.cd[k] -= dt * m;
  }

  protected checkPhase(frac: number) {
    if (this.seal !== 'none') return;
    if (this.phase === 1 && frac <= this.marks[0] + 1e-6) this.seal1();
    else if (this.phase === 2 && frac <= this.marks[1] + 1e-6) this.seal2();
  }

  private seal1() {
    const s = this.scene;
    this.cancelTeles();
    this.state = 'transition'; this.stateT = 2.2; this.poseT = 2.2;
    s.toast('Кощей бессмертен! Его смерть — в зайце. Догони его!', 'warn');
    s.sfxRoar();
    this.seal = 'hare';
    this.spawnVessel('hare', this.x + 260, this.y + 120);
  }

  private seal2() {
    const s = this.scene;
    this.cancelTeles();
    this.state = 'transition'; this.stateT = 2.2; this.poseT = 2.2;
    s.toast('Кощей снова бессмертен! Разбей яйцо, в нём — игла.', 'warn');
    s.sfxRoar();
    this.seal = 'egg';
    const p = s.player;
    // яйцо ложится в дальний от героя угол арены
    const cx = s.map.w * 16, cy = s.map.h * 16;
    const a = Math.atan2(cy - p.y, cx - p.x);
    this.spawnVessel('egg', cx + Math.cos(a) * 220, cy + Math.sin(a) * 160);
  }

  private spawnVessel(id: 'hare' | 'duck' | 'egg' | 'needle', x: number, y: number) {
    const s = this.scene;
    const e = s.spawnEnemy(id, 'normal', x, y, { minion: true });
    if (e) { e.aggro = true; this.vessel = e; s.fx('violet', 30, e.x, e.y); s.flash(e.x, e.y, 80); }
    else this.onVessel({ def: { id } } as unknown as Enemy);
  }

  /** Вызывается сценой, когда убит любой враг: проверяем, не сосуд ли это. */
  onVessel(e: Enemy) {
    const s = this.scene;
    const id = e.def.id;
    if (id !== this.seal) return;
    this.vesselsBroken++;
    if (id === 'hare') {
      s.toast('Из зайца вылетела утка!', 'warn');
      this.seal = 'duck';
      this.spawnVessel('duck', e.x, e.y);
    } else if (id === 'duck') {
      s.toast('Кощей уязвим! Бей его!', 'good');
      this.seal = 'none';
      this.enterPhase(2);
    } else if (id === 'egg') {
      s.toast('В яйце — игла! Сломай её!', 'warn');
      this.seal = 'needle';
      this.spawnVessel('needle', e.x, e.y);
    } else if (id === 'needle') {
      s.toast('Игла сломана — Кощей смертен!', 'good');
      this.seal = 'none';
      this.enterPhase(3);
    }
  }

  protected onPhase(p: number) {
    const s = this.scene;
    s.sfxRoar();
    if (p === 2) { this.cd.summon = 1; }
    else { this.speedMult = 1.25; this.cd.nova = 2; s.cameras.main.flash(300, 160, 30, 30); }
  }

  protected frameFor() {
    if (this.state === 'recover' || this.state === 'transition') return 3;
    if (this.state === 'windup' || this.poseT > 0) return 2;
    return Math.sin(this.bob * 0.8) > 0 ? 0 : 1;
  }

  protected idleTint(sp: Phaser.GameObjects.Sprite) {
    if (this.immortal) sp.setTint(0xc8b0ff);
    else if (this.phase === 3) sp.setTint(0xffa0a0);
    else sp.clearTint();
  }

  protected tryAttack(dist: number, ang: number) {
    const ph = this.phase;
    const opts: [Attack, number][] = [];
    if (this.cd.sword <= 0 && dist < 240) opts.push(['sword', 3]);
    if (this.cd.bolts <= 0) opts.push(['bolts', dist > 260 ? 3 : 1.5]);
    if (this.cd.bones <= 0) opts.push(['bones', 2]);
    if (ph >= 2 && this.cd.summon <= 0 && this.aliveAdds() < 2) opts.push(['summon', 2]);
    if (ph >= 3 && this.cd.nova <= 0 && dist < 300) opts.push(['nova', 2.5]);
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
    const rec = (base: number) => (ph === 3 ? base - 0.3 : base) + (this.immortal ? 0.4 : 0);
    if (a === 'sword') {
      const dur = ph === 3 ? 0.7 : 0.85, arc = (120 * Math.PI) / 180;
      this.tele({ kind: 'sector', x: this.x, y: this.y, r: 215, angle: ang, arc, dur, color: 0xff3b3b,
        onDone: () => {
          if (s.inSector(p.x, p.y, this.x, this.y, 215 + p.r, ang, arc)) s.hurtPlayer(16 * k, { kind: 'phys', bossName: 'Меч Кощея' });
          s.beamFx(this.x, this.y - 30, ang, 200, 0xb48cff);
          s.cameras.main.shake(180, 0.006); this.poseT = 0.4;
        } });
      this.startWindup(dur, rec(1.6)); this.cd.sword = 4;
    } else if (a === 'bolts') {
      const dur = 0.8, n = ph === 1 ? 5 : 7;
      for (let i = 0; i < n; i++) {
        const la = ang + (i - (n - 1) / 2) * 0.22;
        this.tele({ kind: 'line', x: this.x, y: this.y - 30, angle: la, len: 420, width: 24, dur, color: 0xb48cff, faint: true,
          onDone: i === 0 ? () => {
            for (let j = 0; j < n; j++) {
              const a2 = ang + (j - (n - 1) / 2) * 0.22;
              s.spawnEnemyProjectile(null, this.x, this.y - 40, Math.cos(a2) * 300, Math.sin(a2) * 300, 10 * k, 'shard', 'Навья стрела');
            }
            this.poseT = 0.5;
          } : undefined });
      }
      this.startWindup(dur, rec(1.7)); this.cd.bolts = 6;
    } else if (a === 'bones') {
      const dur = 1.15, n = ph === 1 ? 3 : ph === 2 ? 4 : 6;
      const spots = [{ x: p.x, y: p.y }];
      for (let i = 1; i < n; i++) { const a2 = Math.random() * Math.PI * 2, d = 110 + Math.random() * 160; spots.push({ x: p.x + Math.cos(a2) * d, y: p.y + Math.sin(a2) * d }); }
      for (const sp of spots) {
        this.tele({ kind: 'circle', x: sp.x, y: sp.y, r: 90, dur, color: 0xe8e0d0, swirl: true,
          onDone: () => {
            if (Math.hypot(p.x - sp.x, p.y - sp.y) < 90 + p.r * 0.5) s.hurtPlayer(14 * k, { kind: 'phys', bossName: 'Костяные шипы' });
            s.fx('soul', 18, sp.x, sp.y); s.shockFx(sp.x, sp.y, 70);
          } });
      }
      this.poseT = dur;
      this.startWindup(dur, rec(1.6)); this.cd.bones = 7;
    } else if (a === 'summon') {
      s.sfxRoar();
      this.summon(ph === 3 ? ['druzhinnik', 'voron'] : ['druzhinnik']);
      this.poseT = 0.8;
      this.startWindup(0.8, 1.2); this.cd.summon = 18;
    } else {
      // кольцо смерти: большой круг вокруг Кощея — успей выйти
      const dur = 1.4, R = 250;
      this.tele({ kind: 'circle', x: this.x, y: this.y, r: R, dur, color: 0xff2040,
        onDone: () => {
          if (Math.hypot(p.x - this.x, p.y - this.y) < R + p.r * 0.5) s.hurtPlayer(26 * k, { kind: 'phys', bossName: 'Кольцо смерти' });
          s.shockFx(this.x, this.y, R); s.fx('violet', 60, this.x, this.y); s.cameras.main.shake(320, 0.01);
        } });
      this.poseT = dur;
      this.startWindup(dur, 2.2); this.cd.nova = 10;
    }
  }

  protected extraDestroy() {
    if (this.vessel && !this.vessel.dead) this.scene.damage(this.vessel, 1e9, false, {});
  }
}
