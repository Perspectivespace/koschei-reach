import Phaser from 'phaser';
import { TILE } from '../data/constants';
import type { EnemyId } from '../data/enemies';
import { CHAMPION_MODS } from '../data/modifiers';
import { Enemy } from '../entities/Enemy';
import type { Target } from '../entities/types';
import type { GameScene } from '../scenes/GameScene';
import { UI } from '../ui/UI';
import { sfx } from './audio';
import { rollDrops, rollItem, rollRuneItem, setRuneBonus } from './loot';
import { pick, shuffle } from './rng';

export type PotionKind = 'red' | 'blue' | 'green';
export type BuffId = 'perun' | 'spring' | 'chur' | 'haste' | 'mokosh';
type ShrineKind = 'perun' | 'spring' | 'chur';

export const BUFF_INFO: Record<BuffId, { name: string; icon: string; desc: string }> = {
  perun: { name: 'Перунов идол', icon: 'buff_perun', desc: 'Молнии бьют ближайших врагов' },
  spring: { name: 'Родник', icon: 'buff_spring', desc: 'Восстановление здоровья и маны' },
  chur: { name: 'Чур', icon: 'buff_chur', desc: '+60% к находкам, чаще руны' },
  haste: { name: 'Живица', icon: 'pot_green', desc: '+30% скорости, +20% скорости атак' },
  mokosh: { name: 'Дар Мокоши', icon: 'buff_spring', desc: '+20% урона' },
};

/** Разбиваемые урны, бочки и гробы — простые цели с 1 ударом. */
class Breakable implements Target {
  isBoss = false; breakable = true; dead = false;
  r = 14; hp = 1; maxHp = 1; name = 'урна';
  img: Phaser.GameObjects.Image;
  constructor(public w: World, public x: number, public y: number, public frame: string) {
    this.img = w.s.add.image(x, y, 'props2', frame).setOrigin(0.5, 0.9).setDepth(y);
    if (frame === 'coffin') this.r = 20;
  }
  takeHit(a: number) { if (this.dead) return 0; this.hp -= a; return a; }
  applyIgnite() { /* не горит */ }
  applyStun() { /* — */ }
  applySlow() { /* — */ }
  igniteActive() { return false; }
}

interface Shrine { kind: ShrineKind; x: number; y: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; used: boolean; }
interface Potion { kind: PotionKind; x: number; y: number; img: Phaser.GameObjects.Image; t: number; }
interface Ambush { x: number; y: number; img: Phaser.GameObjects.Image; state: 'idle' | 'fight' | 'done'; wave: number; alive: Enemy[]; kind: 'chest' | 'ritual'; t: number; prog: number; ring?: Phaser.GameObjects.Image; }

/**
 * «Живая» карта: урны, святилища, зелья, засады, обряды, анчутка с мешком и бродячий мини-босс.
 * Цель — что-то новое каждые 1–2 минуты.
 */
export class World {
  breakables: Breakable[] = [];
  shrines: Shrine[] = [];
  potions: Potion[] = [];
  events: Ambush[] = [];
  buffs = new Map<BuffId, number>();
  perunT = 0;
  wanderer: Enemy | null = null;
  wanderTarget: { x: number; y: number } | null = null;
  stats = { urns: 0, shrines: 0, events: 0, potions: 0, sacks: 0, elites: 0 };

  constructor(public s: GameScene) {}

  // ---------- размещение ----------
  private freeTiles(minDist: number, maxDist: number, avoid: { x: number; y: number }[], gap: number) {
    const m = this.s.map;
    const out: { x: number; y: number }[] = [];
    for (let y = 2; y < m.h - 2; y++) for (let x = 2; x < m.w - 2; x++) {
      const i = y * m.w + x;
      if (m.grid[i] !== 0 || m.dist[i] < minDist || m.dist[i] > maxDist) continue;
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1 && ok; dx++) if (m.grid[(y + dy) * m.w + x + dx] !== 0) ok = false;
      if (!ok) continue;
      if (avoid.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) < gap)) continue;
      out.push({ x, y });
    }
    return shuffle(out);
  }

  private maxDist() { const m = this.s.map; let b = 1; for (let i = 0; i < m.dist.length; i++) if (m.dist[i] > b) b = m.dist[i]; return b; }

  setup() {
    const s = this.s, m = s.map, st = s.state;
    const avoid: { x: number; y: number }[] = [m.start, m.exit, ...m.packs];
    if (m.chest) avoid.push(m.chest);
    const md = this.maxDist();
    const take = (lo: number, hi: number, gap = 6) => {
      const t = this.freeTiles(md * lo, md * hi, avoid, gap)[0];
      if (t) avoid.push(t);
      return t;
    };
    const W = (t: { x: number; y: number }) => ({ x: (t.x + 0.5) * TILE, y: (t.y + 0.5) * TILE });
    // урны и бочки группами
    const frames = s.act === 3 ? ['urn', 'urn', 'coffin', 'barrel'] : s.act === 2 ? ['barrel', 'urn', 'barrel'] : ['urn', 'barrel', 'urn'];
    for (let k = 0; k < 6; k++) {
      const t = take(0.08 + k * 0.14, 0.22 + k * 0.14, 4);
      if (!t) continue;
      const c = W(t);
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random(), d = i === 0 ? 0 : 22 + Math.random() * 12;
        const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
        if (!s.blocked(x, y, 8)) this.breakables.push(new Breakable(this, x, y, pick(frames)));
      }
    }
    // святилища
    const mi = st.mapIndex;
    const kinds = shuffle<ShrineKind>(['perun', 'spring', 'chur']);
    const nShr = s.endless ? 2 : mi === 2 ? 2 : 1;
    for (let k = 0; k < nShr; k++) {
      const t = take(k === 0 ? 0.18 : 0.55, k === 0 ? 0.45 : 0.85);
      if (t) this.addShrine(kinds[(mi + k) % 3], W(t));
    }
    // событие карты: засада у проклятого сундука или обряд у капища
    const evKind: 'chest' | 'ritual' = s.endless ? pick(['chest', 'ritual'] as const) : (mi + st.act) % 2 === 1 ? 'chest' : 'ritual';
    const te = take(0.4, 0.75, 8);
    if (te) this.addEvent(evKind, W(te));
    // анчутка с мешком
    if ((st.act === 1 && mi === 0) || Math.random() < 0.5) {
      const ts = take(0.3, 0.7);
      if (ts) { const p = W(ts); s.spawnEnemy('sack', 'normal', p.x, p.y, { minion: true }); }
    }
    // бродячий мини-босс — один раз за акт (в Пределах — на каждом 3-м пределе)
    const act = st.act;
    const wantWander = s.endless ? s.endless % 3 === 0 && mi === 1 : !st.likhoAct.includes(act) && mi === (act === 1 ? 1 : 0);
    if (wantWander) {
      const tw = take(0.45, 0.8);
      if (tw) {
        const p = W(tw);
        const id: EnemyId = act === 2 ? 'leshy' : act === 3 ? 'kostomakh' : 'likho';
        const e = s.spawnEnemy(id, 'rare', p.x, p.y, { name: act === 2 ? 'Леший-Хозяин' : act === 3 ? 'Костомах-Великан' : 'Лихо одноглазое' });
        if (e) {
          e.countsForClear = false;
          e.maxHp = e.hp = Math.round(e.maxHp * (act === 1 ? 1 : 1.8));
          this.wanderer = e;
          UI.hud.toast(e.name + ' бродит где-то на этой карте…', 'warn');
        }
      }
    }
  }

  private addShrine(kind: ShrineKind, p: { x: number; y: number }) {
    const s = this.s;
    const frame = kind === 'perun' ? 'shrine_perun' : kind === 'spring' ? 'shrine_spring' : 'shrine_chur';
    const col = kind === 'perun' ? 0x9fe8ff : kind === 'spring' ? 0x6fd0ff : 0xffd36b;
    const glow = s.add.image(p.x, p.y, 'soft').setTint(col).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6, 0.9).setAlpha(0.6).setDepth(3);
    const img = s.add.image(p.x, p.y, 'props2', frame).setOrigin(0.5, 0.92).setDepth(p.y);
    s.markBlocked(p.x, p.y);
    this.shrines.push({ kind, x: p.x, y: p.y, img, glow, used: false });
    s.addLight(p.x, p.y - 30, 0.8);
  }

  private addEvent(kind: 'chest' | 'ritual', p: { x: number; y: number }) {
    const s = this.s;
    const img = s.add.image(p.x, p.y, 'props2', kind === 'chest' ? 'chest_cursed' : 'altar').setOrigin(0.5, 0.9).setDepth(p.y);
    if (kind === 'ritual') s.markBlocked(p.x, p.y);
    this.events.push({ x: p.x, y: p.y, img, state: 'idle', wave: 0, alive: [], kind, t: 0, prog: 0 });
  }

  // ---------- цели ----------
  targets(): Target[] { return this.breakables.filter((b) => !b.dead); }
  isBreakable(t: Target): boolean { return (t as Breakable).breakable === true; }

  smash(t: Target) {
    const b = t as Breakable;
    if (b.dead) return;
    b.dead = true;
    const s = this.s;
    this.stats.urns++;
    sfx.hit();
    s.fx('spark', 8, b.x, b.y - 14);
    s.fx('soul', 4, b.x, b.y - 10);
    if (b.frame === 'urn') b.img.setFrame('urn_broken').setOrigin(0.5, 0.85).setTint(0x9a9080);
    else { s.tweens.add({ targets: b.img, alpha: 0, scaleY: 0.4, duration: 260, onComplete: () => b.img.destroy() }); }
    const r = Math.random();
    const lvl = s.zoneLevel;
    const big = b.frame === 'coffin';
    if (r < (big ? 0.12 : 0.06)) {
      // из урны лезет нечисть
      s.floatText(b.x, b.y - 40, 'Засада!', '#ff8a6a', 15);
      for (let i = 0; i < 3; i++) {
        const e = s.spawnEnemy(s.minionId(), 'normal', b.x + (Math.random() - 0.5) * 60, b.y + (Math.random() - 0.5) * 60, { minion: true });
        if (e) e.aggro = true;
      }
    } else if (r < 0.42) this.dropPotion(b.x, b.y);
    else if (r < (big ? 0.6 : 0.47)) s.gainWater(1, b.x, b.y);
    else if (r < (big ? 0.75 : 0.55)) s.dropItem(rollItem(lvl, Math.random() < 0.3 ? 'magic' : 'normal'), b.x, b.y);
  }

  // ---------- зелья ----------
  dropPotion(x: number, y: number, kind?: PotionKind) {
    const s = this.s;
    const k = kind ?? (pick(['red', 'red', 'blue', 'green'] as const));
    const img = s.add.image(x, y - 6, 'icon-pot_' + k).setScale(0.42).setDepth(y);
    s.tweens.add({ targets: img, y: y - 16, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.potions.push({ kind: k, x, y, img, t: 0 });
  }

  private drink(pt: Potion) {
    const s = this.s, p = s.player, d = s.d;
    this.stats.potions++;
    sfx.pickup(false);
    if (pt.kind === 'red') { p.hp = Math.min(d.maxHp, p.hp + d.maxHp * 0.3); s.floatText(p.x, p.y - 60, '+здоровье', '#ff7a6a'); s.fx('gold', 10, p.x, p.y - 20); }
    else if (pt.kind === 'blue') { p.mana = Math.min(d.maxMana, p.mana + d.maxMana * 0.6); s.floatText(p.x, p.y - 60, '+мана', '#7ab0ff'); s.fx('bolt', 10, p.x, p.y - 20); }
    else { this.addBuff('haste', 10); s.floatText(p.x, p.y - 60, 'Живица!', '#9cff7a'); s.fx('poison', 12, p.x, p.y - 20); }
  }

  // ---------- баффы ----------
  addBuff(id: BuffId, t: number) {
    this.buffs.set(id, Math.max(this.buffs.get(id) ?? 0, t));
    if (id === 'chur') setRuneBonus(0.25);
  }
  has(id: BuffId) { return (this.buffs.get(id) ?? 0) > 0; }
  itemFindBonus() { return this.has('chur') ? 60 : 0; }

  private useShrine(sh: Shrine) {
    const s = this.s, p = s.player, d = s.d;
    sh.used = true;
    this.stats.shrines++;
    sh.img.setTint(0x777777);
    s.tweens.add({ targets: sh.glow, alpha: 0, duration: 800 });
    s.flash(sh.x, sh.y - 30, 320);
    sfx.levelUp();
    if (sh.kind === 'perun') {
      this.addBuff('perun', 30);
      UI.hud.toast('Перунов идол: 30 с молнии бьют врагов вокруг', 'good');
      s.boltFx(sh.x, sh.y - 400, sh.x, sh.y - 40, 0xe8f6ff, 4);
    } else if (sh.kind === 'spring') {
      p.hp = d.maxHp; p.mana = d.maxMana; p.flask = Math.min(3, p.flask + 2);
      this.addBuff('spring', 15);
      UI.hud.toast('Родник: здоровье и мана восполнены, фляги +2', 'good');
      s.fx('water', 30, sh.x, sh.y - 20);
    } else {
      this.addBuff('chur', 60);
      UI.hud.toast('Чур: 60 с — больше добычи и рун', 'good');
      s.fx('gold', 30, sh.x, sh.y - 30);
    }
  }

  // ---------- события ----------
  private startEvent(ev: Ambush) {
    const s = this.s;
    ev.state = 'fight'; ev.wave = 0; ev.t = 0;
    this.stats.events++;
    sfx.roar();
    s.cameras.main.shake(200, 0.004);
    if (ev.kind === 'chest') {
      UI.hud.toast('Проклятый сундук! Отбейся от засады', 'warn');
      ev.img.setTint(0xc08aff);
      this.spawnWave(ev);
    } else {
      UI.hud.toast('Обряд у капища: стой в круге, пока горит огонь. Нечисть полезет со всех сторон', 'warn');
      ev.ring = s.add.image(ev.x, ev.y + 4, 'ring').setTint(0xffc070).setBlendMode(Phaser.BlendModes.ADD).setDepth(3).setScale(150 / 28, 105 / 28).setAlpha(0.8);
    }
  }

  private spawnWave(ev: Ambush) {
    const s = this.s;
    ev.wave++;
    const n = 4 + ev.wave + (s.endless ? 2 : 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = 150 + Math.random() * 60;
      const x = ev.x + Math.cos(a) * d, y = ev.y + Math.sin(a) * d;
      const rar = ev.wave === 3 && i === 0 ? 'magic' : 'normal';
      s.addTele({ kind: 'circle', x, y, r: 26, dur: 0.8, color: 0xb48cff, swirl: true, onDone: () => {
        const e = s.spawnEnemy(s.packEnemy(), rar, x, y, { minion: true });
        if (e) { e.aggro = true; ev.alive.push(e); s.fx('violet', 8, x, y - 10); }
      } });
    }
  }

  private finishEvent(ev: Ambush) {
    const s = this.s;
    ev.state = 'done';
    ev.ring?.destroy();
    UI.hud.setObjective(null);
    sfx.drop('rare');
    s.flash(ev.x, ev.y, 260);
    s.fx('gold', 30, ev.x, ev.y - 20);
    if (ev.kind === 'chest') {
      ev.img.clearTint().setTint(0x888888);
      for (const it of rollDrops('chest', s.zoneLevel + 1, s.d.s.itemFind + this.itemFindBonus())) s.dropItem(it, ev.x, ev.y + 10);
      s.dropItem(rollItem(s.zoneLevel + 1, 'rare'), ev.x, ev.y + 10);
      s.gainWater(2, ev.x, ev.y);
      this.dropPotion(ev.x + 30, ev.y + 20);
      UI.hud.toast('Засада отбита — сундук открыт', 'loot');
    } else {
      ev.img.setTint(0xffe0a0);
      s.gainWater(2, ev.x, ev.y);
      s.offerChoice('Обряд завершён', 'Духи капища предлагают дар — выбери один:', [
        { icon: 'staff3', name: 'Дар Велеса', desc: 'Редкий предмет на 2 уровня выше', fn: () => s.dropItem(rollItem(s.zoneLevel + 2, 'rare'), ev.x, ev.y + 20) },
        { icon: 'rune_fire', name: 'Дар Сварога', desc: 'Предмет с руной, меняющей навык', fn: () => s.dropItem(rollRuneItem(s.zoneLevel + 1), ev.x, ev.y + 20) },
        { icon: 'buff_spring', name: 'Дар Мокоши', desc: '+20% урона на 120 с, 3 зелья и полные фляги', fn: () => { this.addBuff('mokosh', 120); s.player.flask = 3; for (let i = 0; i < 3; i++) this.dropPotion(ev.x + (i - 1) * 30, ev.y + 30); } },
      ]);
    }
  }

  onEnemyKilled(e: Enemy) {
    const s = this.s;
    for (const ev of this.events) if (ev.state === 'fight') ev.alive = ev.alive.filter((a) => a !== e);
    if (e.def.id === 'sack') {
      this.stats.sacks++;
      UI.hud.toast('Анчутка выронил мешок!', 'loot');
      for (let i = 0; i < 4; i++) s.dropItem(rollItem(s.zoneLevel, Math.random() < 0.25 ? 'rare' : 'magic'), e.x, e.y);
      this.dropPotion(e.x - 20, e.y + 10); this.dropPotion(e.x + 20, e.y + 10, 'green');
    }
    if (e.champion || e.rarity === 'rare') {
      if (Math.random() < (e.rarity === 'rare' ? 0.6 : 0.25)) this.dropPotion(e.x, e.y + 14);
      if (e.rarity === 'rare' && Math.random() < 0.3 + (this.has('chur') ? 0.3 : 0)) s.dropItem(rollRuneItem(s.zoneLevel), e.x, e.y);
    }
    if (e === this.wanderer) {
      this.wanderer = null;
      const st = s.state;
      if (!s.endless && !st.likhoAct.includes(st.act)) st.likhoAct.push(st.act);
      UI.hud.toast(e.name + ' повержен!', 'good');
      s.dropItem(rollItem(s.zoneLevel + 1, 'rare'), e.x, e.y);
      s.dropItem(rollRuneItem(s.zoneLevel + 1), e.x, e.y);
      if (st.act === 1 && Math.random() < 0.5) s.dropUnique('likho', e.x, e.y);
      else if (Math.random() < 0.3) s.dropUnique(undefined, e.x, e.y);
    }
  }

  /** Чемпионская стая: все члены получают одну ауру. */
  championMod() { return pick(CHAMPION_MODS); }

  // ---------- цикл ----------
  update(dt: number) {
    const s = this.s, p = s.player;
    for (const [k, t] of this.buffs) {
      const nt = t - dt;
      if (nt <= 0) { this.buffs.delete(k); if (k === 'chur') setRuneBonus(0); } else this.buffs.set(k, nt);
    }
    if (this.has('spring') && !p.dead) { p.hp = Math.min(s.d.maxHp, p.hp + s.d.maxHp * 0.03 * dt); p.mana = Math.min(s.d.maxMana, p.mana + s.d.maxMana * 0.05 * dt); }
    if (this.has('perun') && !p.dead) {
      this.perunT -= dt;
      if (this.perunT <= 0) {
        this.perunT = 1.0;
        const near = s.targets().filter((t) => !this.isBreakable(t) && Math.hypot(t.x - p.x, t.y - p.y) < 270)
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 2);
        for (const t of near) {
          const h = s.hitRoll(0.8, { spell: true, lightning: true });
          s.boltFx(p.x, p.y - 40, t.x, t.y - 16, 0xc8f0ff, 2);
          s.damage(t, h.amount, h.crit, {});
        }
        if (near.length) sfx.thunder();
      }
    }
    // зелья
    for (let i = this.potions.length - 1; i >= 0; i--) {
      const pt = this.potions[i];
      pt.t += dt;
      if (p.dead || pt.t < 0.4) continue;
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < 70 && d > 4) { const k = Math.min(1, dt * 6); pt.x += (p.x - pt.x) * k; pt.y += (p.y - pt.y) * k; pt.img.x = pt.x; }
      if (d < 26) { this.drink(pt); s.tweens.killTweensOf(pt.img); pt.img.destroy(); this.potions.splice(i, 1); }
    }
    // святилища
    for (const sh of this.shrines) {
      if (sh.used) continue;
      sh.glow.setAlpha(0.45 + Math.sin(s.gameTime * 3) * 0.2);
      if (!p.dead && Math.hypot(p.x - sh.x, p.y - sh.y) < 56) this.useShrine(sh);
    }
    // события
    for (const ev of this.events) {
      if (ev.state === 'idle') {
        if (!p.dead && Math.hypot(p.x - ev.x, p.y - ev.y) < (ev.kind === 'chest' ? 46 : 110)) this.startEvent(ev);
        continue;
      }
      if (ev.state !== 'fight') continue;
      ev.alive = ev.alive.filter((e) => !e.dead);
      if (ev.kind === 'chest') {
        UI.hud.setObjective(`Засада: волна ${ev.wave}/3 · осталось ${ev.alive.length}`);
        ev.t += dt;
        if (ev.alive.length === 0 && ev.t > 1.2) {
          if (ev.wave >= 3) this.finishEvent(ev);
          else { ev.t = 0; this.spawnWave(ev); }
        }
      } else {
        const inside = Math.hypot(p.x - ev.x, p.y - ev.y) < 150;
        if (inside && !p.dead) ev.prog += dt;
        ev.t += dt;
        ev.ring?.setAlpha(inside ? 0.9 : 0.35 + Math.sin(s.gameTime * 8) * 0.2).setRotation(s.gameTime * 0.6);
        if (Math.random() < 0.3) s.fx('fire', 1, ev.x + (Math.random() - 0.5) * 20, ev.y - 30);
        const need = 25;
        UI.hud.setObjective(`Обряд: ${Math.floor(ev.prog)}/${need} с ${inside ? '' : '· вернись в круг!'}`);
        if (ev.t > 4 + ev.wave * 6 && ev.wave < 4) this.spawnWave(ev);
        if (ev.prog >= need) { for (const e of ev.alive) if (!e.dead) s.killEnemy(e); this.finishEvent(ev); }
      }
    }
    // бродячий мини-босс ходит по карте, пока не заметит героя
    const w = this.wanderer;
    if (w && !w.dead && !w.aggro) {
      if (!this.wanderTarget || Math.hypot(this.wanderTarget.x - w.x, this.wanderTarget.y - w.y) < 20) {
        const t = this.freeTiles(0, 9999, [], 0)[0];
        if (t) this.wanderTarget = { x: (t.x + 0.5) * TILE, y: (t.y + 0.5) * TILE };
      }
      if (this.wanderTarget) {
        const vx = this.wanderTarget.x - w.x, vy = this.wanderTarget.y - w.y, L = Math.hypot(vx, vy) || 1;
        const ox = w.x, oy = w.y;
        s.moveCircle(w, (vx / L) * 40 * dt, (vy / L) * 40 * dt, w.r);
        if (Math.hypot(w.x - ox, w.y - oy) < 0.2) this.wanderTarget = null;
      }
    }
  }

  buffList() { return [...this.buffs.entries()].map(([id, t]) => ({ id, t, ...BUFF_INFO[id] })); }
  marks() {
    const out: { x: number; y: number; c: string; r: number }[] = [];
    for (const sh of this.shrines) if (!sh.used) out.push({ x: sh.x / TILE, y: sh.y / TILE, c: '#9fe8ff', r: 3 });
    for (const ev of this.events) if (ev.state !== 'done') out.push({ x: ev.x / TILE, y: ev.y / TILE, c: '#c08aff', r: 3.5 });
    if (this.wanderer && !this.wanderer.dead) out.push({ x: this.wanderer.x / TILE, y: this.wanderer.y / TILE, c: '#ff5a3a', r: 4 });
    return out;
  }
}
