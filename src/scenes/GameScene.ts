import Phaser from 'phaser';
import { RARITY_COLOR, RARITY_HEX, TILE, VIEW_H, VIEW_W } from '../data/constants';
import { ENEMIES, RARE_EPITHETS, type EnemyId } from '../data/enemies';
import type { Item } from '../data/items';
import { MODIFIERS, type ModId } from '../data/modifiers';
import { World } from '../game/World';
import type { BossLike } from '../entities/types';
import { SKILLS, SKILL_ALT, SKILL_UPGRADE_LEVEL, skillDef, skillIcon, type SkillId } from '../data/skills';
import { XP_REWARD, xpToNext } from '../data/xp';
import { ZONES, type ZoneDef } from '../data/zones';
import { Enemy, type EnemyRarity } from '../entities/Enemy';
import type { Target } from '../entities/types';
import { makeBoss } from '../entities/bosses';
import { sfx } from '../game/audio';
import { BOSS_UNIQUES, makeUnique, rollDrops, rollItem } from '../game/loot';
import { bfs, generateArena, generateMap, type MapData } from '../game/mapgen';
import { pick, rndInt, shuffle, weighted } from '../game/rng';
import { addToInventory, passivePointsFree, saveGame, type GameState } from '../game/state';
import { computeDerived, type Derived } from '../game/stats';
import { renderMapCanvas } from '../gfx/mapRender';
import { ENEMY_CORPSE_FRAME, HERO_DIRS, HERO_FRAMES, ORIGIN_Y, itemIcon, sheetOrigin, type HeroDir } from '../gfx/assets';
import type { GameHost } from '../ui/host';
import { UI } from '../ui/UI';

type Img = Phaser.GameObjects.Image;

export interface PlayerRt {
  x: number; y: number; r: number; hp: number; mana: number; dead: boolean;
  sprite: Phaser.GameObjects.Sprite; shadow: Img; aura: Img;
  pose: 'strike' | 'cast' | null; poseT: number; poseDur: number; dir: HeroDir;
  aim: number; attackT: number; combo: number;
  dashT: number; dashVx: number; dashVy: number; charges: number; chargeT: number;
  iframes: number; invulnT: number; slowT: number;
  poisonDps: number; poisonT: number;
  healRate: number; healT: number;
  barrier: number; barrierIdle: number;
  unyieldCd: number; needleCd: number; postDashT: number;
  frenzyT: number; churT: number;
  cd: Record<SkillId, number>;
  flask: number; flaskProg: number;
  bob: number; moving: boolean; trailT: number;
}

export interface TeleOpts {
  kind: 'circle' | 'sector' | 'line';
  x: number; y: number; r?: number; angle?: number; arc?: number; len?: number; width?: number;
  dur: number; color: number;
  owner?: { dead: boolean };
  onDone?: () => void;
  faint?: boolean; friendly?: boolean; swirl?: boolean;
}
interface Tele extends TeleOpts { t: number; cancelled: boolean; }
export type HazardKind = 'fire' | 'slow' | 'pfire' | 'frost';
interface Hazard { x: number; y: number; r: number; life: number; t: number; dps: number; kind: HazardKind; img: Img; tick: number; }
interface Chur { img: Img; glow: Img; x: number; y: number; t: number; zap: number; totem?: boolean; fire?: boolean; }
interface Proj {
  active: boolean; img: Img; x: number; y: number; vx: number; vy: number; life: number; r: number; dmg: number;
  owner: 'player' | 'enemy'; pierce: number; hit: Set<Target>; kind: string; source?: Enemy; crit: boolean; trail: number; bname?: string;
}
interface GroundItem { item: Item; x: number; y: number; img: Img; label: Phaser.GameObjects.Text; beam?: Img; t: number; }
interface DmgNum { txt: Phaser.GameObjects.Text; t: number; active: boolean; vx: number; pop: number; }
interface Bolt { pts: { x: number; y: number }[]; t: number; dur: number; color: number; width: number; }
interface Light { x: number; y: number; r: number; a: number; }
interface Wisp { img: Img; bx: number; by: number; ph: number; }

export interface HurtOpts { kind: 'phys' | 'poison' | 'fire' | 'water'; source?: Enemy; bossName?: string; poison?: number; frost?: boolean; projectile?: boolean; dot?: boolean; }

const DARK_RES = 4;
const KEYMAP: Record<string, string> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

export class GameScene extends Phaser.Scene implements GameHost {
  state!: GameState;
  d!: Derived;
  zone!: ZoneDef;
  map!: MapData;
  zoneLevel = 1;
  isBossMap = false;
  player!: PlayerRt;
  enemies: Enemy[] = [];
  boss: BossLike | null = null;
  world!: World;
  /** Акт, чьи враги/текстуры на карте (в Пределах Нави — по кругу). */
  act = 1;
  /** Номер предела Нави (0 — сюжет). */
  endless = 0;
  endlessMods = new Set<string>();
  /** Откуда пришёл текущий удар — для щита дружинника. */
  hitFrom: 'melee' | 'proj' | 'aoe' = 'aoe';
  churs: Chur[] = [];
  lightImg!: Img;

  private teles: Tele[] = [];
  private hazards: Hazard[] = [];
  private projs: Proj[] = [];
  private grounds: GroundItem[] = [];
  private dmgNums: DmgNum[] = [];
  private bolts: Bolt[] = [];
  private timers: { t: number; fn: () => void }[] = [];
  private wisps: Wisp[] = [];
  private mushrooms: { x: number; y: number }[] = [];
  private flashes: Light[] = [];
  private flow: Int16Array = new Int16Array(0);
  private flowTile = -1;
  private dotAcc = new Map<Target, number>();
  private explored!: Uint8Array;
  private exploreT = 0;
  private keys = new Set<string>();
  private teleG!: Phaser.GameObjects.Graphics;
  private barsG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;
  private dark!: Phaser.GameObjects.RenderTexture;
  private fogTS!: Phaser.GameObjects.TileSprite;
  private vignetteImg!: Img;
  private slash!: Img;
  private emit: Record<string, Phaser.GameObjects.Particles.ParticleEmitter> = {};
  private totalForClear = 0;
  private killedForClear = 0;
  private portal: Img | null = null;
  private portalPos = { x: 0, y: 0 };
  private portalKind: 'next' | 'victory' | 'act' | 'endless' = 'next';
  private chest: Img | null = null;
  private chestPos = { x: 0, y: 0 };
  gameTime = 0;
  private camX = 0; private camY = 0;
  private fullToastT = 0;
  private killerName = '';
  private leaving = false;
  private noResTime = 0;
  private hitStop = 0;
  private dryKills = 0;
  private corpses: Img[] = [];
  private decor: Img[] = [];
  private cullT = 0;
  private motes: { img: Img; x: number; y: number; ph: number; sp: number }[] = [];

  constructor() { super('Game'); }

  // ================== Создание карты ==================
  create() {
    this.state = this.registry.get('state') as GameState;
    this.enemies = []; this.teles = []; this.hazards = []; this.projs = []; this.grounds = []; this.dmgNums = [];
    this.bolts = []; this.timers = []; this.wisps = []; this.mushrooms = []; this.flashes = []; this.boss = null;
    this.churs = []; this.corpses = []; this.decor = []; this.cullT = 0; this.motes = []; this.hitStop = 0; this.lockedAt = {};
    this.portal = null; this.chest = null; this.killedForClear = 0; this.totalForClear = 0; this.flowTile = -1;
    this.dotAcc.clear(); this.keys.clear(); this.leaving = false; this.gameTime = 0;
    this.d = computeDerived(this.state);
    const st0 = this.state;
    this.endless = st0.endless;
    this.act = this.endless ? ((this.endless - 1) % 3) + 1 : st0.act;
    this.zone = ZONES[this.act - 1];
    this.endlessMods = new Set(this.endless ? endlessMods(this.endless) : []);
    this.isBossMap = this.endless ? st0.mapIndex >= 2 : st0.mapIndex >= this.zone.maps.length;
    this.zoneLevel = this.endless ? 14 + this.endless * 2 + st0.mapIndex : this.zone.levelBase + st0.mapIndex + st0.tier * 4;
    const seed = (Math.random() * 1e9) | 0;
    const mapDef = this.zone.maps[Math.min(st0.mapIndex, this.zone.maps.length - 1)];
    this.map = this.isBossMap ? generateArena(seed) : generateMap(mapDef, seed, rndInt(10, 12) + (this.endlessMods.has('swarm') ? 3 : 0));
    const m = this.map;
    this.flow = new Int16Array(m.w * m.h);
    this.explored = new Uint8Array(m.w * m.h);

    if (this.textures.exists('mapbg')) this.textures.remove('mapbg');
    this.textures.addCanvas('mapbg', renderMapCanvas(m, this.zone.palette, this.act));
    this.add.image(0, 0, 'mapbg').setOrigin(0).setDepth(0);

    this.lightImg = this.make.image({ key: 'light', add: false });
    this.decorate();

    // герой
    const px = (m.start.x + 0.5) * TILE, py = (m.start.y + 0.5) * TILE;
    const shadow = this.add.image(px, py, 'shadow').setScale(0.75, 0.7).setDepth(1);
    const aura = this.add.image(px, py, 'glowFeet').setTint(0x7ff3e0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setScale(1, 0.8).setDepth(2);
    const sprite = this.add.sprite(px, py, 'hero', 0).setOrigin(0.5, ORIGIN_Y.hero);
    this.player = {
      x: px, y: py, r: 13, hp: this.d.maxHp, mana: this.d.maxMana, dead: false, sprite, shadow, aura,
      aim: 0, attackT: 0, combo: 0, dashT: 0, dashVx: 0, dashVy: 0, charges: this.d.dashCharges, chargeT: 0,
      iframes: 0, invulnT: 0, slowT: 0, poisonDps: 0, poisonT: 0, healRate: 0, healT: 0,
      barrier: this.d.flags.has('bereginaBarrier') ? 40 : 0, barrierIdle: 0, unyieldCd: 0, needleCd: 0, postDashT: 0, frenzyT: 0, churT: 3,
      cd: { staff: 0, dash: 0, thunder: 0, feather: 0 }, flask: 3, flaskProg: 0, bob: 0, moving: false, trailT: 0,
      pose: null, poseT: 0, poseDur: 0, dir: 'down',
    };

    this.teleG = this.add.graphics().setDepth(9020);
    this.fxG = this.add.graphics().setDepth(9060).setBlendMode(Phaser.BlendModes.ADD);
    this.barsG = this.add.graphics().setDepth(9300);
    this.slash = this.add.image(0, 0, 'slash').setDepth(9030).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.makeEmitters();

    this.world = new World(this);
    if (this.isBossMap) {
      const c = { x: m.exit.x * TILE + 16, y: m.exit.y * TILE };
      const hpMul = this.endless ? 1.6 + 0.35 * this.endless : 1 + 0.6 * this.state.tier;
      this.boss = makeBoss(this, this.act, c.x, c.y, Math.round(this.zone.boss.hp * hpMul), this.zoneLevel);
      UI.hud.bossGoal = 'Победи: ' + this.zone.boss.name;
      UI.hud.setBossMarks(this.boss.marks ?? [0.6, 0.25]);
      this.later(1.6, () => this.boss?.rise());
    } else {
      this.spawnPacks();
      this.world.setup();
      if (m.chest) {
        this.chestPos = { x: (m.chest.x + 0.5) * TILE, y: (m.chest.y + 0.5) * TILE };
        this.chest = this.add.image(this.chestPos.x, this.chestPos.y, 'props', 'chest').setOrigin(0.5, 0.85).setDepth(this.chestPos.y);
      }
    }

    // атмосфера
    const pal = this.zone.palette;
    // Темнота, туман и виньетка рисуются в один слой низкого разрешения (1/4 экрана):
    // свет мягкий, потери качества не видно, а нагрузка на заполнение пикселей в 16 раз меньше.
    this.dark = this.add.renderTexture(0, 0, VIEW_W / DARK_RES, VIEW_H / DARK_RES).setOrigin(0).setScrollFactor(0).setScale(DARK_RES).setDepth(9000);
    this.fogTS = this.make.tileSprite({ x: 0, y: 0, width: VIEW_W / DARK_RES, height: VIEW_H / DARK_RES, key: 'fog', add: false }).setOrigin(0).setTint(pal.fogTint).setAlpha(0.2).setTileScale(1 / DARK_RES);
    this.vignetteImg = this.make.image({ x: 0, y: 0, key: 'vignette', add: false }).setOrigin(0).setScale(1 / DARK_RES);

    this.camX = px - VIEW_W / 2; this.camY = py - VIEW_H / 2;
    this.updateCamera(1);

    // ввод
    this.input.mouse?.disableContextMenu();
    const kd = (e: KeyboardEvent) => this.onKey(e, true);
    const ku = (e: KeyboardEvent) => this.onKey(e, false);
    const blur = () => this.keys.clear();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
    });

    // интерфейс
    UI.screens.hide();
    UI.hud.show(true);
    UI.hud.onButton = (b) => {
      if (b === 'inv') { UI.tree.hide(); UI.inv.toggle(this); }
      else if (b === 'tree') { UI.inv.hide(); UI.tree.toggle(this); }
      else this.openPause();
    };
    UI.hud.setMinimap(m);
    const mapName = this.isBossMap ? this.zone.boss.arena : mapDef.name;
    const tierTxt = this.endless ? '' : this.state.tier > 0 ? ` · круг ${this.state.tier + 1}` : '';
    const zoneTitle = this.endless ? `Пределы Нави · предел ${this.endless}` : `${this.zone.subtitle} · ${this.zone.name}${tierTxt}`;
    UI.hud.setZone(zoneTitle, `${mapName} · ур. зоны ${this.zoneLevel}`);
    UI.hud.showBanner(mapName, zoneTitle);
    if (this.endless && this.state.mapIndex === 0) {
      const mods = [...this.endlessMods].map((k) => ENDLESS_MODS[k].name + ' — ' + ENDLESS_MODS[k].desc);
      this.later(2.2, () => { for (const t of mods) UI.hud.toast(t, 'warn'); });
    }
    for (const id of ['thunder', 'feather'] as SkillId[]) {
      const def = skillDef(this.state, id);
      UI.hud.setSkill(id, skillIcon(this.state, id), def.name + ' — ' + def.desc);
      if (this.state.level >= def.unlockLevel && !this.state.choices[id]) this.later(1.2, () => this.offerSkillChoice(id));
    }
    UI.hud.setObjective(null);
    UI.hud.boss(null);
    this.updateClear();
    sfx.startAmbient();
    saveGame(this.state);

    (window as unknown as { KR: unknown }).KR = { scene: this, state: this.state, world: this.world, loot: { rollItem, makeUnique, rollDrops, BOSS_UNIQUES } };
    this.game.events.emit('kr-ready');
  }

  private decorate() {
    const m = this.map;
    const near = (x: number, y: number) => {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || m.grid[ny * m.w + nx]) n++;
      }
      return n;
    };
    const startX = m.start.x, startY = m.start.y;
    const rnd = Math.random;
    const pickF = (arr: string[]) => arr[Math.floor(rnd() * arr.length)];
    const A = this.act;
    const prop = (x: number, y: number, frame: string, depth: number, scale = 1, oy = 0.92) => {
      const [atlas, fr] = frame.includes(':') ? frame.split(':') : ['props', frame];
      const im = this.add.image(x, y, atlas, fr).setOrigin(0.5, oy).setDepth(depth).setScale(atlas === 'props2' ? scale * 0.9 : scale).setFlipX(rnd() < 0.5);
      if (A === 3 && fr.startsWith('tree')) im.setTint(0x9a9090);
      this.decor.push(im);
      return im;
    };
    const far = (x: number, y: number, pt: { x: number; y: number } | null | undefined, d: number) => !pt || Math.abs(x - pt.x) > d || Math.abs(y - pt.y) > d;
    const isolated = (x: number, y: number) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || m.grid[ny * m.w + nx] === 2) return false;
      }
      return true;
    };
    let trees = 0;
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      const i = y * m.w + x;
      const wx = (x + 0.5) * TILE + (rnd() - 0.5) * 16, wy = (y + 0.5) * TILE + (rnd() - 0.5) * 16;
      const nearStart = Math.abs(x - startX) < 3 && Math.abs(y - startY) < 3;
      if (m.grid[i] === 1) {
        const nb = near(x, y);
        if (nb < 9) {
          if (rnd() < 0.2) prop(wx, wy + 6, pickF(['reeds1', 'reeds2', 'reeds3']), wy + 6, 0.85 + rnd() * 0.35);
          else if (rnd() < 0.03 && trees < 60) { trees++; prop(wx, wy + 14, pickF(A === 2 ? ['props2:fir', 'props2:birch', 'tree1'] : ['tree1', 'tree2', 'tree3']), wy + 14, 0.8 + rnd() * 0.3, 0.95).setTint(A === 3 ? 0x8a8080 : 0xa8b0a8); }
        } else if (rnd() < 0.04) prop(wx, wy, pickF(['lily1', 'lily2', 'lily3']), 3, 0.9 + rnd() * 0.3, 0.5).setAlpha(0.9);
        continue;
      }
      if (nearStart) continue;
      const nb = near(x, y);
      // Крупные препятствия (деревья, валуны, руины, идолы) занимают клетку: у них есть коллизия и их обходят враги
      if (!this.isBossMap && nb === 0 && rnd() < (A === 2 ? 0.024 : A === 3 ? 0.018 : 0.014) && far(x, y, m.exit, 3) && far(x, y, m.chest, 2) && isolated(x, y)) {
        const k = rnd();
        const frame = A === 2
          ? (k < 0.68 ? pickF(['props2:fir', 'props2:fir', 'props2:birch', 'tree1', 'tree3']) : k < 0.84 ? pickF(['rock1', 'rock2']) : k < 0.92 ? 'idol' : 'horseskull')
          : A === 3
            ? (k < 0.28 ? 'props2:gravestone' : k < 0.46 ? 'props2:golubets' : k < 0.58 ? 'props2:skullpole' : k < 0.68 ? 'props2:runestone' : k < 0.84 ? 'tree2' : pickF(['rock1', 'ruin']))
            : (k < 0.5 ? pickF(['tree1', 'tree2', 'tree3']) : k < 0.72 ? pickF(['rock1', 'rock2']) : k < 0.84 ? 'ruin' : k < 0.93 ? 'idol' : 'horseskull');
        const cx = (x + 0.5) * TILE, cy = (y + 0.5) * TILE + 10;
        const isTree = frame.startsWith('tree') || frame.includes('fir') || frame.includes('birch');
        prop(cx, cy, frame, cy, isTree ? 0.9 + rnd() * 0.25 : 1, 0.95);
        m.grid[i] = 2;
        continue;
      }
      if (nb > 0 && rnd() < 0.1) prop(wx, wy, pickF(['reeds1', 'reeds2', 'grass']), wy, 0.8 + rnd() * 0.3);
      else if (rnd() < 0.04) prop(wx, wy, 'grass', wy, 0.7 + rnd() * 0.4);
      else if (rnd() < 0.006) { prop(wx, wy, 'mushrooms', wy, 0.8 + rnd() * 0.3); this.mushrooms.push({ x: wx, y: wy - 10 }); }
      else if (rnd() < (A === 3 ? 0.016 : 0.006)) prop(wx, wy, A === 3 && rnd() < 0.5 ? 'props2:bonepile' : 'bones', 4, 0.9, 0.6);
      else if (rnd() < 0.004) {
        const f = pickF(['grave', 'sign', 'fence', 'lantern']);
        prop(wx, wy, f, wy);
        if (f === 'lantern') this.mushrooms.push({ x: wx, y: wy - 20 });
      }
    }
    // идол-чур у входа
    prop((startX + 0.5) * TILE - 40, (startY + 0.5) * TILE - 20, 'idol', (startY + 0.5) * TILE - 20, 0.85, 0.95).setFlipX(false);
    // светлячки — живые точки света над болотом
    for (let k = 0; k < (this.isBossMap ? 24 : 46); k++) {
      const x = rnd() * m.w * TILE, y = rnd() * m.h * TILE;
      const img = this.add.image(x, y, 'mote').setBlendMode(Phaser.BlendModes.ADD).setDepth(9050)
        .setTint(rnd() < 0.3 ? 0xffc870 : this.zone.palette.lightTint).setScale(0.25 + rnd() * 0.25);
      this.motes.push({ img, x, y, ph: rnd() * 10, sp: 0.4 + rnd() * 0.8 });
    }
    this.mushrooms.push({ x: (startX + 0.5) * TILE - 40, y: (startY + 0.5) * TILE - 50 });
    // блуждающие огни
    const nW = this.isBossMap ? 6 : 12;
    for (let k = 0; k < nW; k++) {
      let x = 0, y = 0;
      for (let tries = 0; tries < 50; tries++) {
        x = 2 + Math.floor(Math.random() * (m.w - 4)); y = 2 + Math.floor(Math.random() * (m.h - 4));
        if (m.grid[y * m.w + x] === 1) break;
      }
      const img = this.add.image(x * TILE, y * TILE, 'soft').setTint(this.zone.palette.lightTint).setBlendMode(Phaser.BlendModes.ADD).setDepth(9050).setScale(0.35);
      this.wisps.push({ img, bx: x * TILE, by: y * TILE, ph: Math.random() * 10 });
    }
  }

  private spawnPacks() {
    const m = this.map;
    const packs = [...m.packs].sort((a, b) => m.dist[b.y * m.w + b.x] - m.dist[a.y * m.w + a.x]);
    const types: ('rare' | 'magic' | 'normal')[] = packs.map(() => 'normal');
    if (types.length > 0) types[0] = 'rare';
    const magicIdx = shuffle(packs.map((_, i) => i).slice(1)).slice(0, this.endlessMods.has('elite') ? 5 : 3);
    for (const i of magicIdx) types[i] = 'magic';
    const champIdx = new Set(magicIdx.slice(0, this.endlessMods.has('elite') ? 4 : 2));
    const ids = this.pool();
    const md = this.mapDef();
    // ближние к старту стаи — из простых врагов, новые типы дальше по карте
    const order = packs.map((pk, i) => ({ i, d: m.dist[pk.y * m.w + pk.x] })).sort((a, b) => a.d - b.d).map((o) => o.i);
    const near = new Set(order.slice(0, 2));
    let totems = md?.totems ?? (this.endless ? 2 : 0);
    packs.forEach((pk, i) => {
      const t = types[i];
      const cx = (pk.x + 0.5) * TILE, cy = (pk.y + 0.5) * TILE;
      const pool = near.has(i) && md?.intro?.length ? ids.filter(([id]) => !md.intro!.includes(id)) : ids;
      const a = weighted(pool.length ? pool : ids), b = weighted(pool.length ? pool : ids);
      const big = ENEMIES[a].behavior === 'brute';
      let n = t === 'normal' ? rndInt(4, 6) : t === 'magic' ? rndInt(3, 4) : rndInt(2, 3);
      if (big) n = Math.max(1, n - 3);
      if (this.endlessMods.has('swarm')) n += 2;
      const champ = champIdx.has(i);
      const aura: ModId[] = champ ? [this.world.championMod()] : [];
      if (champ) this.world.stats.elites++;
      if (t !== 'normal') { const e = this.spawnEnemy(a, t, cx, cy, { mods: aura }); if (e && champ) { e.champion = true; e.name = 'Вожак ' + e.name.toLowerCase(); e.label?.setText(e.name + '\n' + [...e.mods].map((x) => MODIFIERS[x].name).join(' · ')); } }
      for (let k = 0; k < n; k++) {
        const ang = Math.random() * Math.PI * 2, d = 20 + Math.random() * 60;
        const e = this.spawnEnemy(k % 2 ? b : a, 'normal', cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, { mods: aura });
        if (e && champ) e.champion = true;
      }
      if (totems > 0 && !near.has(i) && Math.random() < 0.45) { totems--; this.spawnEnemy('idol', 'normal', cx + 30, cy - 20); }
    });
    this.totalForClear = this.enemies.length;
  }

  private mapDef() { return this.zone.maps[Math.min(this.state.mapIndex, this.zone.maps.length - 1)]; }
  /** Враги текущей карты с весами. */
  pool(): (readonly [EnemyId, number])[] {
    const md = this.mapDef();
    const list = (this.endless ? this.zone.enemies : md?.enemies ?? this.zone.enemies).filter((e) => ENEMIES[e.id].implemented && ENEMIES[e.id].behavior !== 'totem');
    return list.map((e) => [e.id, e.w] as const);
  }
  /** Случайный обычный враг карты (засады, волны обряда). */
  packEnemy(): EnemyId {
    const ids = this.pool().filter(([id]) => ENEMIES[id].behavior !== 'brute');
    return ids.length ? weighted(ids) : 'upyr';
  }
  /** Кого вызывают призыватели в этом акте. */
  minionId(): EnemyId { return this.act === 2 ? 'gus' : this.act === 3 ? 'voron' : 'upyr'; }

  spawnEnemy(id: EnemyId, rarity: EnemyRarity, x: number, y: number, o: { minion?: boolean; mods?: ModId[]; name?: string } = {}): Enemy | null {
    if (this.blocked(x, y, 10)) {
      let found = false;
      for (let r = 16; r < 120 && !found; r += 16) for (let a = 0; a < 8 && !found; a++) {
        const nx = x + Math.cos(a * 0.785) * r, ny = y + Math.sin(a * 0.785) * r;
        if (!this.blocked(nx, ny, 10)) { x = nx; y = ny; found = true; }
      }
      if (!found) return null;
    }
    const def = ENEMIES[id];
    const mods = new Set<ModId>();
    const n = rarity === 'magic' ? 1 : rarity === 'rare' ? 3 : 0;
    const pool = shuffle([...def.mods]);
    for (let i = 0; i < n && i < pool.length; i++) mods.add(pool[i]);
    if (rarity === 'rare' && def.behavior !== 'brute' && !pool.some((m) => MODIFIERS[m].aura)) mods.add(this.world.championMod());
    for (const m of o.mods ?? []) mods.add(m);
    if (this.endless && def.behavior !== 'vessel' && def.behavior !== 'thief') {
      if (this.endlessMods.has('stone')) mods.add('stone');
      if (this.endlessMods.has('fire') && rarity !== 'normal') mods.add('fireTrail');
    }
    const nm = o.name ?? (rarity === 'rare' ? `${def.name} ${pick(RARE_EPITHETS)}` : undefined);
    const e = new Enemy(this, def, rarity, x, y, this.zoneLevel, mods, nm);
    if (this.endlessMods.has('blood')) e.dmg *= 1.3;
    if (this.endlessMods.has('haste')) e.speed *= 1.25;
    if (o.minion) { e.minion = true; e.countsForClear = false; }
    this.enemies.push(e);
    return e;
  }

  private makeEmitters() {
    const mk = (key: string, tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = 9040) => {
      this.emit[key] = this.add.particles(0, 0, tex, { emitting: false, ...cfg }).setDepth(depth);
    };
    mk('ichor', 'spark', { speed: { min: 40, max: 170 }, lifespan: { min: 300, max: 650 }, scale: { start: 1.1, end: 0 }, tint: [0x7fbf6a, 0x4a8a5a, 0xa0d08a], gravityY: 160 }, 50000);
    mk('spark', 'spark', { speed: { min: 60, max: 260 }, lifespan: 380, scale: { start: 1, end: 0 }, tint: [0xffffff, 0xbffff4], blendMode: 'ADD' });
    mk('fire', 'soft', { speed: { min: 20, max: 120 }, lifespan: { min: 300, max: 700 }, scale: { start: 0.35, end: 0 }, tint: [0xff8a2a, 0xffd36b, 0xff4a1a], blendMode: 'ADD', gravityY: -60 });
    mk('bolt', 'spark', { speed: { min: 80, max: 340 }, lifespan: 420, scale: { start: 1.4, end: 0 }, tint: [0xffffff, 0xc8f0ff, 0xfff2a0], blendMode: 'ADD' });
    mk('water', 'spark', { speed: { min: 60, max: 260 }, lifespan: { min: 300, max: 700 }, scale: { start: 1.3, end: 0 }, tint: [0x9fe8ff, 0x4fc3ff, 0xffffff], gravityY: 300 }, 50000);
    mk('gold', 'soft', { speed: { min: 30, max: 140 }, lifespan: 1100, scale: { start: 0.3, end: 0 }, tint: [0xffd36b, 0xfff2a0], blendMode: 'ADD', gravityY: -90 });
    mk('poison', 'soft', { speed: { min: 10, max: 50 }, lifespan: 600, scale: { start: 0.22, end: 0 }, tint: [0x9cff7a, 0x5fd04a], blendMode: 'ADD', gravityY: -40 });
    mk('violet', 'soft', { speed: { min: 20, max: 120 }, lifespan: 900, scale: { start: 0.3, end: 0 }, tint: [0xb48cff, 0x7a5aff, 0xe0d0ff], blendMode: 'ADD' });
    mk('soul', 'soft', { speed: { min: 8, max: 40 }, lifespan: { min: 500, max: 1000 }, scale: { start: 0.45, end: 0.1 }, tint: [0x8fa898, 0x5f7a6a, 0xb0c8b8], alpha: { start: 0.55, end: 0 }, gravityY: -70 }, 8500);
    mk('dash', 'soft', { speed: { min: 5, max: 30 }, lifespan: 380, scale: { start: 0.3, end: 0 }, tint: [0x9fe8ff, 0xffffff], blendMode: 'ADD', alpha: { start: 0.6, end: 0 } });
  }

  // ================== Ввод ==================
  private onKey(e: KeyboardEvent, down: boolean) {
    const k = KEYMAP[e.code];
    if (k) { if (down) this.keys.add(k); else this.keys.delete(k); }
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!down || e.repeat) return;
    sfx.ensure();
    const blockedByScreen = UI.screens.active !== null;
    switch (e.code) {
      case 'Escape':
        if (UI.inv.isOpen && UI.inv.forgeMode) UI.inv.cancelForge();
        else if (UI.inv.isOpen || UI.tree.isOpen) UI.closePanels();
        else if (UI.screens.active === 'pause') this.closePause();
        else if (!blockedByScreen) this.openPause();
        break;
      case 'KeyI': case 'KeyC': if (!blockedByScreen) { UI.tree.hide(); UI.inv.toggle(this); } break;
      case 'KeyP': case 'KeyT': if (!blockedByScreen) { UI.inv.hide(); UI.tree.toggle(this); } break;
      case 'KeyM': sfx.setMuted(!sfx.muted); UI.hud.toast(sfx.muted ? 'Звук выключен' : 'Звук включён'); break;
      case 'Space': if (!UI.blocking()) this.castDash(); break;
      case 'KeyQ': if (!UI.blocking()) this.castThunder(); break;
      case 'KeyE': if (!UI.blocking()) this.castFeather(); break;
      case 'KeyR': if (!UI.blocking()) this.useFlask(); break;
    }
  }

  private openPause() {
    UI.closePanels();
    UI.screens.pause({
      muted: sfx.muted,
      onResume: () => this.closePause(),
      onMute: () => sfx.setMuted(!sfx.muted),
      onMenu: () => { saveGame(this.state); UI.screens.hide(); UI.hud.show(false); this.scene.start('Title'); },
    });
  }
  private closePause() { UI.screens.hide(); }

  // ================== Главный цикл ==================
  update(_t: number, deltaMs: number) {
    if (UI.blocking()) { this.renderDarkness(); return; }
    let dt = Math.min(0.05, deltaMs / 1000);
    // «стоп-кадр» на сильных попаданиях — ощущение веса удара
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.12; }
    this.gameTime += dt;
    this.state.playTime += dt;
    const p = this.player;
    const ptr = this.input.activePointer;
    const wx = ptr.x + this.camX, wy = ptr.y + this.camY;
    p.aim = Math.atan2(wy - (p.y - 20), wx - p.x);

    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); }
    }

    if (!p.dead) {
      this.updatePlayer(dt);
      if (ptr.leftButtonDown()) this.castStaff();
      if (ptr.rightButtonDown()) this.castThunder();
    }
    this.updateFlow();
    for (const e of this.enemies) if (!e.dead) e.update(dt);
    this.separate();
    this.boss?.update(dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateChurs(dt);
    this.world.update(dt);
    this.updateTeles(dt);
    this.updateGround(dt);
    this.updateDmgNums(dt);
    this.updatePortalAndChest();
    this.updateWisps(dt);
    this.updateCamera(dt);
    this.drawBars();
    this.drawFx(dt);
    this.renderDarkness();
    this.updateExplore(dt);
    this.updateHud();
  }

  private updatePlayer(dt: number) {
    const p = this.player, d = this.d;
    for (const k of ['staff', 'dash', 'thunder', 'feather'] as SkillId[]) p.cd[k] = Math.max(0, p.cd[k] - dt);
    p.attackT = Math.max(0, p.attackT - dt);
    p.iframes = Math.max(0, p.iframes - dt);
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.slowT = Math.max(0, p.slowT - dt);
    p.unyieldCd = Math.max(0, p.unyieldCd - dt);
    p.needleCd = Math.max(0, p.needleCd - dt);
    p.postDashT = Math.max(0, p.postDashT - dt);
    p.frenzyT = Math.max(0, p.frenzyT - dt);
    const dashCd = SKILLS.dash.cooldown * (1 - d.s.dashCdPct / 100);
    if (p.charges < d.dashCharges) {
      p.chargeT += dt;
      if (p.chargeT >= dashCd) { p.chargeT = 0; p.charges++; }
    } else p.chargeT = 0;
    p.charges = Math.min(p.charges, d.dashCharges);
    p.mana = Math.min(d.maxMana, p.mana + (2 + d.s.manaRegen) * dt);
    if (d.s.hpRegen > 0 && !d.flags.has('koscheiBlood')) p.hp = Math.min(d.maxHp, p.hp + d.s.hpRegen * dt);
    if (p.healT > 0) { p.healT -= dt; p.hp = Math.min(d.maxHp, p.hp + p.healRate * dt); if (Math.random() < 0.3) this.emit.gold.explode(1, p.x + (Math.random() - 0.5) * 20, p.y - 10); }
    if (p.poisonT > 0) {
      p.poisonT -= dt;
      this.hurtPlayer(p.poisonDps * dt, { kind: 'poison', dot: true, bossName: 'яд' });
      if (Math.random() < 0.25) this.emit.poison.explode(1, p.x + (Math.random() - 0.5) * 16, p.y - 20);
      if (p.dead) return;
    }
    if (d.flags.has('bereginaBarrier')) {
      p.barrierIdle += dt;
      if (p.barrierIdle > 6) p.barrier = 40;
    } else p.barrier = 0;

    let mx = 0, my = 0;
    if (this.keys.has('up')) my -= 1;
    if (this.keys.has('down')) my += 1;
    if (this.keys.has('left')) mx -= 1;
    if (this.keys.has('right')) mx += 1;
    if (p.dashT > 0) {
      p.dashT -= dt;
      this.moveCircle(p, p.dashVx * dt, p.dashVy * dt, p.r);
      this.emit.dash.explode(1, p.x, p.y - 20);
      if (d.flags.has('dashSlowTrail')) {
        p.trailT -= dt;
        if (p.trailT <= 0) { p.trailT = 0.04; this.spawnHazard({ x: p.x, y: p.y, r: 30, life: 3, dps: 0, kind: 'slow' }); }
      }
      if (d.flags.has('yagaBroom')) {
        p.trailT -= dt;
        if (p.trailT <= 0) { p.trailT = 0.035; this.spawnHazard({ x: p.x, y: p.y, r: 24, life: 2.5, dps: (d.weaponMin + d.weaponMax) * 0.5, kind: 'pfire' }); }
      }
      if (p.dashT <= 0 && d.flags.has('runeThunder')) this.dashDischarge();
      if (p.dashT <= 0 && d.flags.has('postDashDmg')) p.postDashT = 1.5;
      p.moving = true;
    } else if (mx || my) {
      const len = Math.hypot(mx, my);
      let sp = d.moveSpeed;
      if (p.frenzyT > 0) sp *= 1.2;
      if (this.world.has('haste')) sp *= 1.3;
      if (p.slowT > 0) sp *= 0.7;
      if (p.attackT > 0) sp *= 0.6;
      this.moveCircle(p, (mx / len) * sp * dt, (my / len) * sp * dt, p.r);
      p.moving = true;
    } else p.moving = false;

    p.bob += dt * (p.moving ? 10 : 2.4);
    const by = p.moving ? -Math.abs(Math.sin(p.bob)) * 2 : 0;
    // дыхание в покое, лёгкое «пружинение» при ходьбе
    const breath = p.moving ? Math.abs(Math.sin(p.bob)) * 0.03 : Math.sin(p.bob) * 0.015;
    p.sprite.setPosition(p.x, p.y + by).setDepth(p.y).setScale(1 - breath * 0.5, 1 + breath);
    p.poseT = Math.max(0, p.poseT - dt);
    if (p.poseT <= 0) p.pose = null;
    if (p.pose) {
      p.sprite.anims.stop();
      const first = p.poseT > p.poseDur * 0.55;
      p.sprite.setFrame(p.pose === 'strike' ? (first ? HERO_FRAMES.strikeA : HERO_FRAMES.strikeB) : (first ? HERO_FRAMES.castA : HERO_FRAMES.castB));
      p.sprite.setFlipX(Math.cos(p.aim) < 0);
    } else {
      p.sprite.setFlipX(false);
      let vx = Math.cos(p.aim), vy = Math.sin(p.aim);
      if (p.dashT > 0) { vx = p.dashVx; vy = p.dashVy; } else if (mx || my) { vx = mx; vy = my; }
      p.dir = Math.abs(vx) > Math.abs(vy) * 0.9 ? (vx < 0 ? 'left' : 'right') : (vy < 0 ? 'up' : 'down');
      const key = 'hero-walk-' + p.dir;
      if (p.moving) { if (p.sprite.anims.currentAnim?.key !== key || !p.sprite.anims.isPlaying) p.sprite.play(key, true); }
      else { p.sprite.anims.stop(); p.sprite.setFrame(HERO_DIRS.indexOf(p.dir) * 4); }
    }
    p.sprite.setAlpha(p.iframes > 0 || p.invulnT > 0 ? 0.55 : 1);
    if (p.invulnT > 0) p.sprite.setTint(0xffe9a0); else if (p.postDashT > 0) p.sprite.setTint(0xbff6ff); else if (!p.sprite.tintFill) p.sprite.clearTint();
    p.shadow.setPosition(p.x, p.y + 2);
    p.aura.setPosition(p.x, p.y + 2).setAlpha(0.28 + Math.sin(this.gameTime * 3) * 0.08);
  }

  // ================== Навыки ==================
  private rollHit(mult: number, tags: { melee?: boolean; spell?: boolean; proj?: boolean; fire?: boolean; lightning?: boolean }) {
    const d = this.d;
    let base = d.weaponMin + Math.random() * (d.weaponMax - d.weaponMin);
    if (tags.melee) base += d.s.fireFlat;
    let pct = d.s.dmgPct;
    if (tags.melee) pct += d.s.meleePct;
    if (tags.spell) pct += d.s.spellPct;
    if (tags.proj) pct += d.s.projPct;
    if (tags.fire) pct += d.s.fireDmgPct;
    if (tags.lightning) pct += d.s.lightningPct;
    let a = base * mult * (1 + pct / 100);
    if (tags.melee && d.flags.has('chur')) a *= 0.7;
    if (this.world?.has('mokosh')) a *= 1.2;
    const post = this.player.postDashT > 0;
    if (post) a *= 1.3;
    const crit = d.critChance > 0 && Math.random() < d.critChance + (post ? 0.2 : 0);
    if (crit) a *= d.critMulti;
    return { amount: a, crit };
  }

  hitRoll(mult: number, tags: { melee?: boolean; spell?: boolean; proj?: boolean; fire?: boolean; lightning?: boolean }) { return this.rollHit(mult, tags); }

  private payCost(cost: number): boolean {
    const p = this.player;
    if (cost <= 0) return true;
    cost = cost * Math.max(0.3, 1 - this.d.s.manaCostPct / 100) * (this.d.flags.has('perunVow') ? 1.5 : 1);
    if (this.d.flags.has('bloodMagic')) {
      if (p.hp <= cost + 1) { this.noResource('Мало здоровья'); return false; }
      p.hp -= cost; return true;
    }
    if (p.mana < cost) { this.noResource('Не хватает маны'); return false; }
    p.mana -= cost; return true;
  }
  private noResource(msg: string) {
    if (this.gameTime - this.noResTime < 1.2) return;
    this.noResTime = this.gameTime;
    this.floatText(this.player.x, this.player.y - 60, msg, '#8fb0ff');
  }

  targets(): Target[] {
    const out: Target[] = this.enemies.filter((e) => !e.dead);
    if (this.boss && this.boss.active && !this.boss.dead) out.push(this.boss);
    for (const b of this.world.targets()) out.push(b);
    return out;
  }
  /** Цели для автонаведения (без урн и бочек). */
  foes(): Target[] { return this.targets().filter((t) => !this.world.isBreakable(t));
  }

  private castStaff() {
    const p = this.player, d = this.d;
    if (p.attackT > 0 || p.dashT > 0) return;
    p.attackT = SKILLS.staff.cooldown / (1 + (d.s.atkSpeedPct + (p.frenzyT > 0 ? 20 : 0) + (this.world.has('haste') ? 20 : 0)) / 100);
    p.cd.staff = p.attackT;
    if (d.flags.has('stribogWave')) this.windWave();
    p.combo++;
    if (d.flags.has('kladenets') && p.combo % 4 === 0) this.windWave(1.1);
    this.hitFrom = 'melee';
    p.pose = 'strike'; p.poseDur = p.poseT = Math.min(0.32, p.attackT);
    const circle = d.flags.has('staffCircle');
    const reach = 82;
    const cx = p.x, cy = p.y - 16;
    this.slash.setTexture(circle ? 'slashCircle' : 'slash').setPosition(cx, cy).setRotation(p.aim).setVisible(true).setAlpha(1).setScale(1.1);
    this.tweens.killTweensOf(this.slash);
    this.tweens.add({ targets: this.slash, alpha: 0, scale: 1.35, duration: 200, onComplete: () => this.slash.setVisible(false) });
    sfx.swing();
    let hits = 0;
    const stun3 = d.flags.has('staffStun3') && p.combo % 3 === 0;
    for (const t of this.targets()) {
      const ty = t.y - (t.isBoss ? 40 : 10);
      const dist = Math.hypot(t.x - cx, ty - cy);
      if (dist > reach + t.r) continue;
      if (!circle) {
        let da = Math.atan2(ty - cy, t.x - cx) - p.aim;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) > Math.PI / 3 + Math.atan2(t.r, Math.max(1, dist))) continue;
      }
      const h = this.rollHit(1, { melee: true });
      const stun = stun3 || Math.random() * 100 < d.s.stunChance ? 0.4 : 0;
      if (d.flags.has('runeIce') && t instanceof Enemy) {
        // руна мороза: посох раскалывает лёд
        if (t.slowT > 0) { h.amount *= 1.4; this.emit.water.explode(5, t.x, t.y - 16); }
        t.applySlow(2, 0.3);
      }
      this.damage(t, h.amount, h.crit, { stun, igniteChance: d.s.igniteChance / 100 });
      hits++;
      if (d.s.manaOnHit > 0) p.mana = Math.min(d.maxMana, p.mana + d.s.manaOnHit);
      if (d.flags.has('perunChain') && Math.random() < 0.15) this.chainLightning(t.x, t.y, h.amount * 0.6, new Set([t]), 2);
      if (t instanceof Enemy && !t.dead && !t.anchored) {
        const ang = Math.atan2(t.y - p.y, t.x - p.x);
        this.moveCircle(t, Math.cos(ang) * 10, Math.sin(ang) * 10, t.r);
      }
      this.emit.spark.explode(5, t.x, t.y - 14);
    }
    this.hitFrom = 'aoe';
    if (hits) { sfx.hit(); this.hitStop = Math.max(this.hitStop, hits >= 3 ? 0.06 : 0.035); if (hits >= 3) this.cameras.main.shake(70, 0.003); }
  }

  /** «Вихрь Стрибога»: воздушный серп вслед за ударом посохом. */
  private windWave(mult = 0.5) {
    const p = this.player;
    const a = p.aim;
    const h = this.rollHit(mult, { melee: true });
    const pr = this.getProj('slash');
    Object.assign(pr, { x: p.x + Math.cos(a) * 30, y: p.y - 18 + Math.sin(a) * 30, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, life: 0.5, r: 16,
      dmg: h.amount, crit: h.crit, owner: 'player', pierce: 2, kind: 'wind', source: undefined, trail: 0 });
    pr.hit.clear();
    pr.img.setTexture('slash').setBlendMode(Phaser.BlendModes.ADD).setTint(0x9fe8ff).setRotation(a).setVisible(true).setScale(0.55, 0.8);
  }

  /** «Чуров круг»: идол-чур встаёт рядом и бьёт молнией ближайших врагов. */
  private removeChur(c: Chur) {
    this.emit.soul.explode(8, c.x, c.y - 20);
    const img = c.img, glow = c.glow;
    this.tweens.killTweensOf(img);
    this.tweens.add({ targets: [img, glow], alpha: 0, duration: 250, onComplete: () => { img.destroy(); glow.destroy(); } });
  }

  private updateChurs(dt: number) {
    const p = this.player, d = this.d;
    if (d.flags.has('chur') && !p.dead) {
      p.churT -= dt;
      if (p.churT <= 0 && this.targets().some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 420)) {
        p.churT = 9;
        const x = p.x + (Math.random() - 0.5) * 60, y = p.y + 30;
        const img = this.add.image(x, y, 'props', 'idol').setOrigin(0.5, 0.92).setScale(0.55).setDepth(y).setAlpha(0);
        const glow = this.add.image(x, y, 'glowFeet').setTint(0xb9a6ff).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6, 1.1).setDepth(2).setAlpha(0.7);
        this.tweens.add({ targets: img, alpha: 1, y: { from: y + 20, to: y }, duration: 350, ease: 'Back.out' });
        this.emit.bolt.explode(12, x, y - 20);
        this.churs.push({ img, glow, x, y, t: 7, zap: 0.4 });
      }
    }
    for (let i = this.churs.length - 1; i >= 0; i--) {
      const c = this.churs[i];
      c.t -= dt; c.zap -= dt;
      c.glow.setAlpha(0.5 + Math.sin(this.gameTime * 6) * 0.2);
      if (c.totem && !p.dead && Math.hypot(p.x - c.x, p.y - c.y) < 150) p.hp = Math.min(d.maxHp, p.hp + d.maxHp * 0.02 * dt);
      if (c.zap <= 0 && c.t > 0) {
        c.zap = c.totem ? 0.7 : 1;
        let best: Target | null = null, bd = c.totem ? 320 : 280;
        for (const t of this.foes()) { const dd = Math.hypot(t.x - c.x, t.y - c.y); if (dd < bd) { bd = dd; best = t; } }
        if (best) {
          this.boltFx(c.x, c.y - 70, best.x, best.y - 16, c.fire ? 0xffb070 : 0xc8b8ff, 2);
          const h = this.rollHit(c.totem ? SKILL_ALT.feather!.dmgMult : 0.8, { spell: true, lightning: true, fire: c.fire });
          this.damage(best, h.amount, h.crit, c.fire ? { ignite: h.amount * 0.25 } : {});
        }
      }
      if (c.t <= 0) {
        this.churs.splice(i, 1);
        this.tweens.add({ targets: [c.img, c.glow], alpha: 0, duration: 400, onComplete: () => { c.img.destroy(); c.glow.destroy(); } });
      }
    }
  }

  private castDash() {
    const p = this.player;
    if (this.state.level < SKILLS.dash.unlockLevel) { this.lockedMsg('dash'); return; }
    if (p.charges <= 0 || p.dashT > 0 || p.dead) return;
    p.charges--;
    const range = 5 * TILE, dur = 0.16;
    p.dashT = dur;
    p.dashVx = Math.cos(p.aim) * (range / dur);
    p.dashVy = Math.sin(p.aim) * (range / dur);
    p.iframes = 0.2;
    p.trailT = 0;
    sfx.dash();
    for (let i = 0; i < 3; i++) {
      this.later(i * 0.04, () => {
        const g = this.add.image(p.x, p.y, 'hero', p.sprite.frame.name).setOrigin(0.5, ORIGIN_Y.hero).setTintFill(0x9fe8ff).setAlpha(0.5).setDepth(p.y - 1).setFlipX(p.sprite.flipX).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
      });
    }
  }

  /** Светящийся след руны на земле после удара грома. */
  private groundMark(x: number, y: number, r: number) {
    const img = this.add.image(x, y, 'props', 'runes').setDepth(5).setBlendMode(Phaser.BlendModes.ADD).setTint(0x9fe8ff)
      .setScale((r * 2.2) / 120, (r * 1.4) / 120).setAlpha(0.9);
    this.tweens.add({ targets: img, alpha: 0, angle: 40, duration: 900, ease: 'Quad.in', onComplete: () => img.destroy() });
    const scorch = this.add.image(x, y, 'shadow').setDepth(4).setScale(r / 18, r / 26).setAlpha(0.7);
    this.tweens.add({ targets: scorch, alpha: 0, duration: 2500, delay: 800, onComplete: () => scorch.destroy() });
  }

  private lockedAt: Partial<Record<SkillId, number>> = {};
  /** Сообщение о закрытом навыке — не чаще раза в 6 с на навык (раньше всплывало на каждое нажатие). */
  private lockedMsg(id: SkillId) {
    const last = this.lockedAt[id];
    if (last !== undefined && this.gameTime - last < 6) { UI.hud.flashLocked(id); return; }
    this.lockedAt[id] = this.gameTime;
    UI.hud.flashLocked(id);
    UI.hud.toast(`${SKILLS[id].name} откроется на ${SKILLS[id].unlockLevel} уровне`, 'info');
  }

  private castThunder() {
    const p = this.player, d = this.d;
    if (p.dead) return;
    if (this.state.level < SKILLS.thunder.unlockLevel) { this.lockedMsg('thunder'); return; }
    if (p.cd.thunder > 0) return;
    if (this.state.alt.thunder) { this.castFrost(); return; }
    if (!this.payCost(SKILLS.thunder.mana)) return;
    p.cd.thunder = SKILLS.thunder.cooldown / (1 + d.s.castSpeedPct / 100);
    p.pose = 'cast'; p.poseDur = p.poseT = 0.35;
    const ptr = this.input.activePointer;
    let tx = ptr.x + this.camX, ty = ptr.y + this.camY;
    const dd = Math.hypot(tx - p.x, ty - p.y), maxR = 400;
    if (dd > maxR) { tx = p.x + ((tx - p.x) / dd) * maxR; ty = p.y + ((ty - p.y) / dd) * maxR; }
    const radius = 2.5 * TILE * (1 + d.s.aoePct / 100) * (d.flags.has('thunderRadius') ? 1.3 : 1);
    sfx.thunderCast();
    this.thunderStrike(tx, ty, radius, 0.6, 1);
    if (d.flags.has('perunVow')) this.thunderStrike(tx, ty, radius, 1.05, 0.7);
  }

  private thunderStrike(tx: number, ty: number, radius: number, delay: number, mult: number) {
    const d = this.d;
    this.addTele({ kind: 'circle', x: tx, y: ty, r: radius, dur: delay, color: 0x9fe8ff, friendly: true, faint: mult < 1, onDone: () => {
      sfx.thunder();
      this.boltFx(tx, ty - 420, tx, ty, 0xe8f6ff, 4);
      this.boltFx(tx + 30, ty - 380, tx, ty, 0xb0d8ff, 2);
      this.emit.bolt.explode(26, tx, ty);
      this.flashes.push({ x: tx, y: ty, r: 340, a: 1 });
      this.cameras.main.shake(140, 0.006);
      this.hitStop = Math.max(this.hitStop, 0.05);
      this.groundMark(tx, ty, radius);
      const hitSet = new Set<Target>();
      for (const t of this.targets()) {
        if (Math.hypot(t.x - tx, t.y - ty) > radius + t.r) continue;
        const h = this.rollHit(SKILLS.thunder.dmgMult * mult, { spell: true, lightning: true });
        this.damage(t, h.amount, h.crit, { igniteChance: d.s.igniteChance / 100, stun: d.flags.has('thunderStun') ? 0.8 : 0 });
        hitSet.add(t);
      }
      const chains = (d.flags.has('thunderChain') ? 2 : 0) + Math.round(d.s.thunderChains);
      if (chains > 0 && hitSet.size) {
        const first = [...hitSet][0];
        const h = this.rollHit(SKILLS.thunder.dmgMult * 0.6 * mult, { spell: true, lightning: true });
        this.chainLightning(first.x, first.y, h.amount, hitSet, chains);
      }
    } });
  }

  private chainLightning(x: number, y: number, dmg: number, exclude: Set<Target>, n: number) {
    let cx = x, cy = y;
    for (let i = 0; i < n; i++) {
      let best: Target | null = null, bd = 230;
      for (const t of this.targets()) {
        if (exclude.has(t)) continue;
        const dd = Math.hypot(t.x - cx, t.y - cy);
        if (dd < bd) { bd = dd; best = t; }
      }
      if (!best) break;
      exclude.add(best);
      this.boltFx(cx, cy - 14, best.x, best.y - 14, 0xc8f0ff, 2);
      this.damage(best, dmg, false, {});
      cx = best.x; cy = best.y;
    }
  }

  /** «Морозная вьюга» — альтернатива грому: ледяная волна вокруг волхва. */
  private castFrost() {
    const p = this.player, d = this.d, def = SKILL_ALT.thunder!;
    if (!this.payCost(def.mana)) return;
    p.cd.thunder = def.cooldown / (1 + d.s.castSpeedPct / 100);
    p.pose = 'cast'; p.poseDur = p.poseT = 0.3;
    const radius = 3 * TILE * (1 + d.s.aoePct / 100) * (d.flags.has('thunderRadius') ? 1.3 : 1) * (d.flags.has('runeIce') ? 1.25 : 1);
    const nova = (mult: number) => {
      sfx.thunderCast();
      const ring = this.add.image(p.x, p.y, 'ring').setTint(0xbfeaff).setBlendMode(Phaser.BlendModes.ADD).setDepth(9030).setScale(0.3, 0.2);
      this.tweens.add({ targets: ring, scaleX: radius / 28, scaleY: (radius * 0.7) / 28, alpha: 0, duration: 380, ease: 'Quad.out', onComplete: () => ring.destroy() });
      this.emit.water.explode(30, p.x, p.y - 10);
      this.flashes.push({ x: p.x, y: p.y, r: radius * 1.6, a: 0.8 });
      this.cameras.main.shake(90, 0.003);
      for (const t of this.targets()) {
        if (Math.hypot(t.x - p.x, t.y - p.y) > radius + t.r) continue;
        const h = this.rollHit(def.dmgMult * mult, { spell: true });
        const chilled = t instanceof Enemy && t.slowT > 0;
        this.damage(t, h.amount, h.crit, { stun: chilled ? (d.flags.has('thunderStun') ? 1.2 : 0.8) : 0 });
        t.applySlow(2, 0.4);
        if (chilled && !t.dead) this.emit.water.explode(6, t.x, t.y - 20);
      }
      if (d.flags.has('thunderChain')) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const h = this.rollHit(0.6 * mult, { spell: true, proj: true });
          const pr = this.getProj('feather');
          Object.assign(pr, { x: p.x, y: p.y - 18, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, life: 0.7, r: 9, dmg: h.amount, crit: h.crit, owner: 'player', pierce: 1, kind: 'ice', source: undefined, trail: 0 });
          pr.hit.clear();
          pr.img.setTexture('props', 'featherfx').setTint(0x9fe8ff).setBlendMode(Phaser.BlendModes.ADD).setRotation(a).setVisible(true).setScale(0.9);
        }
      }
    };
    nova(1);
    if (d.flags.has('perunVow')) this.later(0.45, () => nova(0.7));
  }

  /** «Чур-оберег» — альтернатива перу: идол у курсора бьёт молнией и лечит рядом. */
  private castChurTotem() {
    const p = this.player, d = this.d, def = SKILL_ALT.feather!;
    if (!this.payCost(def.mana)) return;
    p.cd.feather = def.cooldown / (1 + d.s.castSpeedPct / 100);
    p.pose = 'cast'; p.poseDur = p.poseT = 0.3;
    const ptr = this.input.activePointer;
    let tx = ptr.x + this.camX, ty = ptr.y + this.camY;
    const dd = Math.hypot(tx - p.x, ty - p.y);
    if (dd > 300) { tx = p.x + ((tx - p.x) / dd) * 300; ty = p.y + ((ty - p.y) / dd) * 300; }
    if (this.blocked(tx, ty, 10)) { tx = p.x; ty = p.y + 24; }
    const n = d.flags.has('featherFan') ? 2 : 1;
    const life = d.flags.has('featherPierce') ? 16 : 10;
    sfx.thunderCast();
    for (let i = 0; i < n; i++) {
      const x = tx + (n > 1 ? (i ? 40 : -40) : 0), y = ty;
      const img = this.add.image(x, y, 'props', 'idol').setOrigin(0.5, 0.92).setScale(0.7).setDepth(y).setAlpha(0);
      const glow = this.add.image(x, y, 'glowFeet').setTint(d.flags.has('runeFire') ? 0xffb070 : 0x9fe8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(2, 1.3).setDepth(2).setAlpha(0.7);
      this.tweens.add({ targets: img, alpha: 1, y: { from: y + 24, to: y }, duration: 300, ease: 'Back.out' });
      this.emit.bolt.explode(14, x, y - 20);
      this.churs.push({ img, glow, x, y, t: life, zap: 0.3, totem: true, fire: d.flags.has('runeFire') });
    }
    // лишние старые тотемы убираем сразу (раньше здесь ставили t = 0, но тотем оставался
    // в списке до следующего кадра — цикл не заканчивался и игра зависала)
    let extra = this.churs.filter((c) => c.totem).length - n;
    for (let i = 0; i < this.churs.length && extra > 0; i++) {
      const c = this.churs[i];
      if (!c.totem) continue;
      this.removeChur(c);
      this.churs.splice(i, 1);
      i--; extra--;
    }
  }

  /** Руна грома: разряд в конце рывка. */
  private dashDischarge() {
    const p = this.player;
    const R = 100;
    this.flashes.push({ x: p.x, y: p.y, r: 240, a: 0.9 });
    this.emit.bolt.explode(18, p.x, p.y - 10);
    sfx.thunder();
    for (const t of this.foes()) {
      if (Math.hypot(t.x - p.x, t.y - p.y) > R + t.r) continue;
      const h = this.rollHit(1.2, { spell: true, lightning: true });
      this.boltFx(p.x, p.y - 30, t.x, t.y - 16, 0xc8f0ff, 2);
      this.damage(t, h.amount, h.crit, {});
    }
  }

  /** Развилка навыка: гром/вьюга (3 ур.), перо/чур (5 ур.). */
  offerSkillChoice(id: SkillId) {
    const st = this.state;
    if (st.choices[id] || UI.screens.active) { if (!st.choices[id]) this.later(1.5, () => this.offerSkillChoice(id)); return; }
    const base = SKILLS[id], alt = SKILL_ALT[id]!;
    const pickAlt = (v: boolean) => {
      st.alt[id] = v; st.choices[id] = true;
      const def = skillDef(st, id);
      UI.hud.setSkill(id, skillIcon(st, id), def.name + ' — ' + def.desc);
      UI.hud.toast(`Новый навык: ${def.name} (${def.keyHint})`, 'good');
      saveGame(st);
    };
    this.offerChoice(id === 'thunder' ? 'Развилка: стихия волхва' : 'Развилка: второй дар', 'Выбери навык для ' + base.keyHint + '. Сменить можно в древе (P) — раздел улучшений.', [
      { icon: id === 'thunder' ? 'sk_thunder' : 'sk_feather', name: base.name, desc: base.desc, fn: () => pickAlt(false) },
      { icon: alt.icon, name: alt.name, desc: alt.desc, fn: () => pickAlt(true) },
    ]);
  }

  offerChoice(title: string, sub: string, opts: { icon: string; name: string; desc: string; fn: () => void }[]) {
    UI.closePanels();
    this.keys.clear();
    UI.screens.choice(title, sub, opts, () => { UI.screens.hide(); this.applyStateChange(); });
  }

  /** «Живая вода» для кузни Сварога (окно персонажа, I). */
  gainWater(n: number, x: number, y: number) {
    const st = this.state;
    const first = st.water === 0 && !st.bossesKilled.length && !this.waterHinted;
    st.water += n;
    this.floatText(x, y - 50, '+' + n + ' живая вода', '#7fe8ff', 16);
    this.emit.water.explode(12, x, y - 20);
    sfx.pickup(false);
    if (first) { this.waterHinted = true; UI.hud.toast('Живая вода! Открой окно персонажа (I) — кузня Сварога закаляет и перековывает вещи', 'good'); }
    saveGame(st);
  }
  private waterHinted = false;

  /** Общий лимит ведьм: между началами колдовства любых ведьм/Баюнов не меньше 2,2 с. */
  casterGate = 0;
  casterCanCast() { return this.gameTime >= this.casterGate; }
  casterCast() { this.casterGate = this.gameTime + 2.2; }

  refreshSkills() {
    for (const id of ['thunder', 'feather'] as SkillId[]) {
      const def = skillDef(this.state, id);
      UI.hud.setSkill(id, skillIcon(this.state, id), def.name + ' — ' + def.desc);
    }
    saveGame(this.state);
  }

  // ---- небольшие публичные помощники для систем мира, врагов и боссов ----
  fx(name: string, n: number, x: number, y: number) { this.emit[name]?.explode(n, x, y); }
  flash(x: number, y: number, r: number) { this.flashes.push({ x, y, r, a: 1 }); }
  addLight(x: number, y: number, _a = 0.5) { this.mushrooms.push({ x, y }); }
  markBlocked(x: number, y: number) { const m = this.map, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); if (tx >= 0 && ty >= 0 && tx < m.w && ty < m.h && m.grid[ty * m.w + tx] === 0) m.grid[ty * m.w + tx] = 2; }
  dropUnique(id: string | undefined, x: number, y: number) { this.dropItem(makeUnique(id, this.zoneLevel, this.endless ? 3 : this.act), x, y); }
  pushPlayer(ang: number, force: number) { const p = this.player; this.moveCircle(p, Math.cos(ang) * force * 0.15, Math.sin(ang) * force * 0.15, p.r); }
  onEnemySeen(e: Enemy) {
    const st = this.state, def = e.def;
    if (!def.intro || st.seenEnemies.includes(def.id)) return;
    st.seenEnemies.push(def.id);
    UI.hud.toast('Новый враг — ' + def.intro, 'warn');
  }
  thiefEscaped(e: Enemy) {
    this.emit.violet.explode(24, e.x, e.y - 20);
    UI.hud.toast('Анчутка с мешком удрал в Навь…', 'info');
    e.hp = 0; e.dead = true; e.detach(); e.sprite.destroy();
  }
  shockFx(x: number, y: number, r: number) {
    const ring = this.add.image(x, y, 'ring').setTint(0xffe0b0).setBlendMode(Phaser.BlendModes.ADD).setDepth(6).setScale(0.3, 0.2);
    this.tweens.add({ targets: ring, scaleX: r / 28, scaleY: (r * 0.7) / 28, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
    this.emit.soul.explode(14, x, y);
    this.cameras.main.shake(140, 0.005);
    sfx.explode();
  }
  beamFx(x: number, y: number, ang: number, len: number, color: number) {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    this.boltFx(x, y, ex, ey, color, 5);
    this.boltFx(x, y, ex, ey, 0xffffff, 2);
    for (let i = 0; i < 6; i++) this.emit.spark.explode(2, x + Math.cos(ang) * len * (i / 6), y + Math.sin(ang) * len * (i / 6));
    this.cameras.main.shake(100, 0.004);
  }

  private castFeather() {
    const p = this.player, d = this.d;
    if (p.dead) return;
    if (this.state.level < SKILLS.feather.unlockLevel) { this.lockedMsg('feather'); return; }
    if (p.cd.feather > 0) return;
    if (this.state.alt.feather) { this.castChurTotem(); return; }
    if (!this.payCost(SKILLS.feather.mana)) return;
    p.cd.feather = SKILLS.feather.cooldown / (1 + d.s.atkSpeedPct / 200 + d.s.castSpeedPct / 100);
    const fan = d.flags.has('featherFan');
    const count = (fan ? 3 : 1) + Math.round(d.s.featherExtra);
    const angles = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 0.2);
    p.pose = 'cast'; p.poseDur = p.poseT = 0.22;
    sfx.fire();
    for (const da of angles) {
      const a = p.aim + da;
      const h = this.rollHit(SKILLS.feather.dmgMult * (count > 1 ? 0.75 : 1), { spell: true, proj: true, fire: true });
      const pr = this.getProj('feather');
      Object.assign(pr, { x: p.x + Math.cos(a) * 18, y: p.y - 20 + Math.sin(a) * 18, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, life: 0.95, r: 10,
        dmg: h.amount, crit: h.crit, owner: 'player', pierce: Math.round(d.s.pierce), kind: 'feather', source: undefined });
      pr.hit.clear();
      pr.img.setTexture('props', 'featherfx').clearTint().setBlendMode(Phaser.BlendModes.NORMAL).setRotation(a).setVisible(true).setScale(1.1);
    }
  }

  private useFlask() {
    const p = this.player;
    if (p.dead || p.flask <= 0) return;
    if (this.d.flags.has('koscheiBlood')) { this.noResource('Кощеева кровь: фляги не действуют'); return; }
    if (p.hp >= this.d.maxHp && p.poisonT <= 0) { this.noResource('Здоровье полное'); return; }
    p.flask--;
    p.healT = 1.5;
    p.healRate = (this.d.maxHp * 0.6) / 1.5;
    p.poisonT = 0;
    sfx.pickup(false);
    this.emit.gold.explode(14, p.x, p.y - 20);
  }

  // ================== Урон ==================
  damage(t: Target, amount: number, crit: boolean, o: { stun?: number; igniteChance?: number; ignite?: number; color?: 'hit' | 'fire' }) {
    if (t.dead) return;
    if (this.d.flags.has('svarog') && t.igniteActive()) amount *= 1.25;
    const dealt = t.takeHit(amount);
    if (dealt <= 0) return;
    if (t.breakable) { if (t.hp <= 0) this.onTargetDeath(t); return; }
    this.dmgNumber(t.x, t.y - (t.isBoss ? 90 : 34), dealt, crit ? 'crit' : o.color ?? 'hit');
    if (crit) { sfx.crit(); this.cameras.main.shake(60, 0.002); }
    if (t instanceof Enemy) {
      const e = t, p = this.player;
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      e.knock(ang, (crit ? 260 : 150) * (e.rarity === 'rare' ? 0.5 : 1));
    }
    const d = this.d;
    if (d.s.leech > 0) this.player.hp = Math.min(d.maxHp, this.player.hp + dealt * d.s.leech / 100);
    if (o.stun) t.applyStun(o.stun);
    let ign = o.ignite ?? 0;
    if (!ign && ((o.igniteChance && Math.random() < o.igniteChance) || (crit && d.flags.has('critIgnite')))) ign = dealt * 0.2 * (1 + d.s.fireDmgPct / 100);
    if (ign) { t.applyIgnite(ign, 3); this.emit.fire.explode(4, t.x, t.y - 16); }
    if (t.hp <= 0) this.onTargetDeath(t);
  }

  /** Урон со временем (поджог) — без вспышки, цифры порциями. */
  dot(t: Target, amount: number, _kind: 'fire') {
    if (t.dead) return;
    t.hp -= amount;
    const acc = (this.dotAcc.get(t) ?? 0) + amount;
    if (acc >= Math.max(3, t.maxHp * 0.02)) { this.dmgNumber(t.x, t.y - (t.isBoss ? 80 : 30), acc, 'fire'); this.dotAcc.set(t, 0); }
    else this.dotAcc.set(t, acc);
    if (Math.random() < 0.2) this.emit.fire.explode(1, t.x + (Math.random() - 0.5) * 14, t.y - 18);
    if (t.hp <= 0) this.onTargetDeath(t);
  }

  private onTargetDeath(t: Target) {
    if (t.dead) return;
    if (this.world.isBreakable(t)) { this.world.smash(t); return; }
    if (t.isBoss) this.onBossKilled();
    else this.killEnemy(t as Enemy);
  }

  killEnemy(e: Enemy, selfDestruct = false) {
    if (e.dead) return;
    e.dead = true;
    this.dotAcc.delete(e);
    const d = this.d, p = this.player;
    this.emit.ichor.explode(e.rarity === 'normal' ? 10 : 22, e.x, e.y - 14);
    if (e.rarity === 'rare') this.emit.gold.explode(16, e.x, e.y - 14);
    e.detach();
    const sp = e.sprite;
    sp.anims.stop();
    sp.setTintFill(0xffffff);
    this.later(0.06, () => sp.setTint(0x6a5050));
    // растворение: силуэт тает и уходит вверх дымкой, на земле остаётся тело
    this.tweens.add({ targets: sp, alpha: 0, y: sp.y - 10, scaleX: sp.scaleX * 0.7, scaleY: sp.scaleY * 1.15, duration: 420, delay: 60, ease: 'Quad.in', onComplete: () => sp.destroy() });
    this.emit.soul.explode(e.rarity === 'normal' ? 8 : 18, e.x, e.y - 24);
    if (!e.def.frame) {
      const corpse = this.add.image(e.x, e.y + 2, e.def.texture, ENEMY_CORPSE_FRAME).setOrigin(0.5, sheetOrigin(e.def.texture)).setDepth(4)
        .setTint(0x8a8078).setAlpha(0).setFlipX(e.x < this.player.x).setScale(sp.scaleY);
      this.tweens.add({ targets: corpse, alpha: 0.85, duration: 300, delay: 250 });
      this.tweens.add({ targets: corpse, alpha: 0, duration: 1500, delay: 9000, onComplete: () => { corpse.destroy(); this.corpses = this.corpses.filter((c) => c !== corpse); } });
      this.corpses.push(corpse);
      if (this.corpses.length > 36) this.corpses.shift()?.destroy();
    }
    this.world.onEnemyKilled(e);
    this.boss?.onVessel?.(e);
    if (e.mods.has('splitter') && !e.splitChild && e.def.behavior !== 'brute') {
      for (let k = 0; k < 2; k++) {
        const c = this.spawnEnemy(e.def.id, 'normal', e.x + (k ? 18 : -18), e.y, { minion: true });
        if (c) { c.splitChild = true; c.aggro = true; c.maxHp = c.hp = Math.round(c.maxHp * 0.5); c.baseScale *= 0.8; this.emit.poison.explode(6, c.x, c.y - 10); }
      }
    }
    const xpMul = this.zone.xpMult * (1 + 0.1 * (this.zoneLevel - 1)) * (1 + d.s.xpPct / 100) * (e.minion ? 0.4 : 1) * (selfDestruct ? 0.7 : 1) * (e.def.xp ?? 1) * (e.champion ? 1.5 : 1);
    this.addXp(XP_REWARD[e.rarity] * xpMul);
    this.state.kills++;
    if (d.s.lifeOnKill > 0 && !p.dead) p.hp = Math.min(d.maxHp, p.hp + d.s.lifeOnKill);
    if (d.flags.has('wolfFrenzy')) p.frenzyT = 3;
    if (e.countsForClear) { this.killedForClear++; this.updateClear(); }
    p.flaskProg += e.rarity === 'rare' ? 8 : e.rarity === 'magic' ? 3 : 1;
    while (p.flaskProg >= 12) { p.flaskProg -= 12; if (p.flask < 3) p.flask++; else { p.flaskProg = 0; break; } }
    if (!e.minion && e.def.behavior !== 'vessel') {
      let drops = rollDrops(e.rarity, this.zoneLevel, d.s.itemFind + this.world.itemFindBonus() + (e.champion ? 100 : 0), this.endless ? 3 : this.act, !!e.champion);
      // защита от «пустых» серий: после 10 убийств без добычи что-то обязательно выпадет
      if (drops.length) this.dryKills = 0;
      else if (++this.dryKills >= 10) { this.dryKills = 0; drops = [rollItem(this.zoneLevel, Math.random() < 0.75 ? 'magic' : 'normal')]; }
      for (const it of drops) this.dropItem(it, e.x, e.y);
      // живая вода: редкие — почти всегда, чемпионы и магические — иногда
      const wch = e.rarity === 'rare' ? 0.65 : e.rarity === 'magic' ? 0.08 : 0.006;
      const wn = (Math.random() < wch ? 1 : 0) + (e.champion && Math.random() < 0.35 ? 1 : 0) + (e.def.behavior === 'brute' ? 1 : 0);
      if (wn) this.gainWater(wn, e.x, e.y);
    }
    if (e.mods.has('explosive')) {
      const x = e.x, y = e.y, dmg = e.dmg * 1.6;
      this.addTele({ kind: 'circle', x, y, r: 80, dur: 0.8, color: 0xff5a2a, onDone: () => this.explosion(x, y, 80, dmg) });
    }
    if (d.flags.has('igniteSpread') && e.igniteT > 0) {
      for (const o of this.enemies) if (!o.dead && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 130) { o.applyIgnite(e.igniteDps, 3); this.emit.fire.explode(5, o.x, o.y - 14); }
    }
    if (e.rarity === 'rare' && d.flags.has('koscheiNeedle') && p.needleCd <= 0) {
      p.invulnT = 3; p.needleCd = 20;
      this.floatText(p.x, p.y - 70, 'Неуязвимость!', '#ffd36b');
    }
  }

  explosion(x: number, y: number, r: number, dmg: number, src?: Enemy) {
    sfx.explode();
    this.emit.fire.explode(30, x, y);
    this.flashes.push({ x, y, r: 220, a: 0.9 });
    this.cameras.main.shake(120, 0.005);
    const p = this.player;
    if (Math.hypot(p.x - x, p.y - y) < r + p.r) this.hurtPlayer(dmg, { kind: 'fire', source: src, bossName: src ? undefined : 'взрыв нечисти' });
  }

  hurtPlayer(amount: number, o: HurtOpts): number {
    const p = this.player, d = this.d;
    if (p.dead || amount <= 0) return 0;
    if (!o.dot && (p.iframes > 0 || p.invulnT > 0)) return 0;
    if (o.dot && p.invulnT > 0) return 0;
    if (o.source && !o.dot && d.s.missChance > 0 && Math.random() * 100 < d.s.missChance) { this.floatText(p.x, p.y - 50, 'Промах', '#cfcfcf'); return 0; }
    if (!o.dot && d.evasion > 0 && Math.random() < d.evasion) { this.floatText(p.x, p.y - 50, 'Уклонение', '#9fe8ff'); return 0; }
    if (o.projectile && Math.random() * 100 < d.s.evadeProj) { this.floatText(p.x, p.y - 50, 'Уклонение', '#9fe8ff'); return 0; }
    let a = amount;
    if (o.kind === 'phys') a *= 1 - d.damageReduction;
    else if (o.kind === 'poison') a *= 1 - Math.min(75, d.s.poisonRes + d.s.resist) / 100;
    else a *= 1 - Math.min(75, d.s.resist) / 100;
    a *= Math.max(0.2, 1 + d.s.dmgTakenPct / 100);
    if (p.barrier > 0) { const ab = Math.min(p.barrier, a); p.barrier -= ab; a -= ab; }
    p.barrierIdle = 0;
    p.hp -= a;
    if (!o.dot) {
      this.dmgNumber(p.x, p.y - 50, a, 'player');
      sfx.hurt();
      UI.hud.hurt();
      p.sprite.setTintFill(0xff5050);
      this.later(0.07, () => { if (!p.dead) p.sprite.clearTint(); });
    }
    if (o.poison && o.poison > 0) { p.poisonDps = Math.max(p.poisonT > 0 ? p.poisonDps : 0, o.poison); p.poisonT = 4; }
    if (o.frost) p.slowT = Math.max(p.slowT, 2);
    if (p.hp <= 0) {
      if (d.flags.has('unyielding') && p.unyieldCd <= 0) {
        p.hp = 1; p.unyieldCd = 30; p.iframes = 0.5;
        this.floatText(p.x, p.y - 70, 'Стоять насмерть!', '#8fd16a');
      } else {
        this.killerName = o.source ? o.source.name : o.bossName ?? 'нечисть';
        this.playerDie();
      }
    }
    return a;
  }

  private playerDie() {
    const p = this.player;
    if (p.dead) return;
    p.dead = true; p.hp = 0;
    this.state.deaths++;
    saveGame(this.state);
    sfx.death();
    this.cameras.main.shake(300, 0.01);
    p.sprite.setTint(0x806080);
    this.tweens.add({ targets: p.sprite, angle: 90, alpha: 0.4, duration: 600 });
    this.emit.violet.explode(30, p.x, p.y - 20);
    this.time.delayedCall(1100, () => {
      UI.closePanels();
      UI.screens.death(this.killerName, () => { UI.screens.hide(); this.scene.restart(); });
    });
  }

  addXp(n: number) {
    const st = this.state;
    st.xp += n;
    let leveled = false;
    while (st.xp >= xpToNext(st.level)) {
      st.xp -= xpToNext(st.level);
      st.level++;
      leveled = true;
      for (const s of Object.values(SKILLS)) if (s.unlockLevel === st.level) {
        if (SKILL_ALT[s.id] && !st.choices[s.id]) this.later(0.9, () => this.offerSkillChoice(s.id));
        else this.later(0.6, () => UI.hud.toast(`Новый навык: ${s.name} (${s.keyHint})`, 'good'));
      }
      if (st.level === SKILL_UPGRADE_LEVEL) this.later(1.2, () => UI.hud.toast('Открыты улучшения навыков — загляни в древо (P)', 'good'));
    }
    if (leveled) {
      this.d = computeDerived(st);
      const p = this.player;
      p.hp = this.d.maxHp; p.mana = this.d.maxMana;
      sfx.levelUp();
      this.emit.gold.explode(40, p.x, p.y - 20);
      this.flashes.push({ x: p.x, y: p.y, r: 380, a: 1 });
      const pillar = this.add.image(p.x, p.y, 'beam').setOrigin(0.5, 1).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setDepth(9055).setScale(2.2, 1.4);
      this.tweens.add({ targets: pillar, alpha: 0, scaleX: 0.5, duration: 1200, onComplete: () => pillar.destroy() });
      this.floatText(p.x, p.y - 80, `Уровень ${st.level}!`, '#ffd36b', 26);
      UI.hud.toast(`Новый уровень: ${st.level}. Свободных очков пассивок: ${passivePointsFree(st)} (P)`, 'good');
      saveGame(st);
    }
  }

  // ================== Добыча ==================
  dropItem(item: Item, x: number, y: number) {
    let gx = x + (Math.random() - 0.5) * 40, gy = y + (Math.random() - 0.5) * 30;
    if (this.blocked(gx, gy, 4)) { gx = x; gy = y; }
    const img = this.add.image(x, y - 10, 'icon-' + itemIcon(item)).setDepth(gy - 6).setScale(0.55);
    const label = this.add.text(gx, gy - 22, item.name, {
      fontFamily: 'Handjet, monospace', fontSize: '17px', color: RARITY_COLOR[item.rarity],
      backgroundColor: 'rgba(5,8,12,0.82)', padding: { x: 5, y: 2 },
    }).setOrigin(0.5, 1).setDepth(9400).setAlpha(0);
    // Лучи добычи в духе PoE: цвет по редкости, уникальные — выше и ярче
    let beam: Img | undefined;
    if (item.rarity !== 'normal') {
      const tall = item.rarity === 'unique' ? 1.6 : item.rarity === 'rare' ? 1.15 : 0.6;
      beam = this.add.image(gx, gy + 4, 'beam').setOrigin(0.5, 1).setTint(RARITY_HEX[item.rarity]).setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9045).setAlpha(0).setScale(item.rarity === 'magic' ? 0.6 : 0.9, 0.05);
      this.tweens.add({ targets: beam, scaleY: tall, alpha: 0.8, duration: 420, delay: 380, ease: 'Back.out' });
    }
    // предмет вылетает дугой и падает на землю
    this.tweens.add({ targets: img, x: gx, duration: 380, ease: 'Linear' });
    this.tweens.add({ targets: img, y: { from: y - 10, to: gy - 46 }, duration: 190, ease: 'Quad.out', yoyo: false,
      onComplete: () => this.tweens.add({ targets: img, y: gy, duration: 190, ease: 'Bounce.out', onComplete: () => {
        this.emit.spark.explode(item.rarity === 'normal' ? 3 : 8, gx, gy);
        this.tweens.add({ targets: label, alpha: 1, duration: 150 });
      } }) });
    this.tweens.add({ targets: img, angle: { from: -180, to: 0 }, duration: 380 });
    sfx.drop(item.rarity);
    if (item.rarity === 'unique') UI.hud.toast(`Уникальный предмет: ${item.name}!`, 'loot');
    this.grounds.push({ item, x: gx, y: gy, img, label, beam, t: 0 });
  }

  discardItem(item: Item) {
    const p = this.player;
    this.dropItem(item, p.x + 50, p.y + 12);
    this.grounds[this.grounds.length - 1].t = -2.5; // пауза перед автоподбором
  }

  private updateGround(dt: number) {
    const p = this.player;
    this.fullToastT -= dt;
    for (let i = this.grounds.length - 1; i >= 0; i--) {
      const g = this.grounds[i];
      g.t += dt;
      if (g.beam && g.t > 0.8) g.beam.setAlpha(0.55 + Math.sin(g.t * 3) * 0.2);
      if (p.dead || g.t < 0.5) continue;
      const dist = Math.hypot(p.x - g.x, p.y - g.y);
      // «магнит»: предметы рядом сами тянутся к герою
      if (dist < 80 && dist > 4 && !(this.fullToastT > 0 && this.state.inventory.every(Boolean))) {
        const k = Math.min(1, dt * 7);
        g.x += (p.x - g.x) * k; g.y += (p.y - g.y) * k;
        g.img.setPosition(g.x, g.y); g.label.setPosition(g.x, g.y - 22); g.beam?.setPosition(g.x, g.y + 4);
      }
      if (dist < 34) {
        if (addToInventory(this.state, g.item)) {
          sfx.pickup(g.item.rarity === 'rare' || g.item.rarity === 'unique');
          this.floatText(g.x, g.y - 30, g.item.name, RARITY_COLOR[g.item.rarity], 13);
          g.img.destroy(); g.label.destroy(); g.beam?.destroy();
          this.grounds.splice(i, 1);
          if (UI.inv.isOpen) UI.inv.render();
          saveGame(this.state);
        } else if (this.fullToastT <= 0) {
          this.fullToastT = 3;
          UI.hud.toast('Котомка полна — выброси лишнее (I, ПКМ по предмету)', 'warn');
        }
      }
    }
  }

  applyStateChange() {
    const p = this.player;
    const hpFrac = p.hp / this.d.maxHp, mpFrac = p.mana / this.d.maxMana;
    this.d = computeDerived(this.state);
    if (!p.dead) p.hp = Math.max(1, Math.min(this.d.maxHp, hpFrac * this.d.maxHp));
    p.mana = Math.min(this.d.maxMana, mpFrac * this.d.maxMana);
    p.charges = Math.min(p.charges, this.d.dashCharges);
    if (this.d.flags.has('bereginaBarrier') && p.barrier === 0) p.barrierIdle = 6;
    saveGame(this.state);
  }

  // ================== Портал, сундук, зачистка ==================
  private updateClear() {
    const frac = this.totalForClear ? this.killedForClear / this.totalForClear : 0;
    UI.hud.setClear(frac, !!this.portal, this.isBossMap && !this.portal);
    if (!this.isBossMap && !this.portal && frac >= 0.7) {
      const m = this.map;
      this.openPortal((m.exit.x + 0.5) * TILE, (m.exit.y + 0.5) * TILE, 'next');
      const nextName = this.endless ? (this.state.mapIndex + 1 >= 2 ? 'Страж предела' : 'Следующая тропа') : this.state.mapIndex + 1 < this.zone.maps.length ? this.zone.maps[this.state.mapIndex + 1].name : this.zone.boss.arena;
      UI.hud.toast(`Портал открыт → «${nextName}». Он отмечен на миникарте.`, 'good');
      UI.hud.setClear(frac, true, false);
    }
  }

  private openPortal(x: number, y: number, kind: 'next' | 'victory' | 'act' | 'endless') {
    this.portalPos = { x, y };
    this.portalKind = kind;
    const ring = this.add.image(x, y + 4, 'props', 'runes').setDepth(5).setBlendMode(Phaser.BlendModes.ADD).setScale(0.2, 0.1).setTint(0xb48cff);
    this.tweens.add({ targets: ring, scaleX: 1.5, scaleY: 0.75, duration: 700, ease: 'Back.out' });
    this.tweens.add({ targets: ring, angle: 360, duration: 12000, repeat: -1 });
    const glow = this.add.image(x, y - 50, 'soft').setDepth(y - 1).setBlendMode(Phaser.BlendModes.ADD).setTint(0x9a6aff).setScale(0.1).setAlpha(0.8);
    this.tweens.add({ targets: glow, scale: 2.4, duration: 700, ease: 'Back.out' });
    this.tweens.add({ targets: glow, alpha: 0.45, duration: 900, yoyo: true, repeat: -1, delay: 700 });
    this.portal = this.add.image(x, y, 'props', 'portal').setOrigin(0.5, 0.95).setDepth(y).setScale(0.2);
    this.tweens.add({ targets: this.portal, scale: 1, duration: 700, ease: 'Back.out' });
    this.flashes.push({ x, y: y - 40, r: 300, a: 1 });
    sfx.portal();
    this.emit.violet.explode(30, x, y - 30);
  }

  private updatePortalAndChest() {
    const p = this.player;
    if (this.portal) {
      if (Math.random() < 0.15) this.emit.violet.explode(1, this.portalPos.x + (Math.random() - 0.5) * 40, this.portalPos.y - 30 - Math.random() * 40);
      if (!p.dead && !this.leaving && Math.hypot(p.x - this.portalPos.x, p.y - this.portalPos.y) < 34) this.enterPortal();
    }
    if (this.chest && !p.dead && Math.hypot(p.x - this.chestPos.x, p.y - this.chestPos.y) < 34) {
      const c = this.chest;
      this.chest = null;
      c.setTint(0x777777);
      this.tweens.add({ targets: c, scaleY: 0.85, duration: 80, yoyo: true });
      this.flashes.push({ x: this.chestPos.x, y: this.chestPos.y, r: 200, a: 1 });
      sfx.drop('rare');
      this.emit.gold.explode(24, this.chestPos.x, this.chestPos.y - 10);
      for (const it of rollDrops('chest', this.zoneLevel, this.d.s.itemFind)) this.dropItem(it, this.chestPos.x, this.chestPos.y + 10);
      this.gainWater(1, this.chestPos.x, this.chestPos.y);
      UI.hud.toast('Тайник волхвов открыт', 'loot');
    }
  }

  private enterPortal() {
    this.leaving = true;
    sfx.portal();
    this.cameras.main.fadeOut(450, 10, 0, 25);
    const st = this.state;
    const fmt = (t: number) => `${Math.floor(t / 60)} мин ${Math.floor(t % 60)} с`;
    this.time.delayedCall(480, () => {
      const kind = this.portalKind;
      if (kind === 'next') {
        st.mapIndex++;
        saveGame(st);
        this.scene.restart();
      } else if (kind === 'endless') {
        st.endlessBest = Math.max(st.endlessBest, st.endless);
        st.endless++; st.mapIndex = 0;
        saveGame(st);
        this.scene.restart();
      } else if (kind === 'act') {
        st.actTimes[st.act - 1] = st.playTime;
        const done = st.act;
        st.act++; st.mapIndex = 0;
        saveGame(st);
        UI.closePanels();
        const z = ZONES[st.act - 1];
        const text = done === 1
          ? 'Водяник ушёл на дно, и над Топью впервые за много ночей видна луна. Тропа ведёт в чёрный бор Лихолесья — там, в избушке на курьих ножках, ждёт Баба-Яга.'
          : 'Избушка рухнула, ступа треснула пополам. Яга шепнула напоследок: «Смерть Кощея — в игле, игла в яйце, яйцо в утке, утка в зайце…» Впереди — Кощеев Погост.';
        UI.screens.actClear({ act: done, title: `Акт ${done === 1 ? 'I' : 'II'} пройден`, text, next: `В путь: ${z.subtitle} «${z.name}»`, time: fmt(st.playTime),
          onNext: () => { UI.screens.hide(); this.scene.restart(); } });
      } else {
        st.actTimes[2] = st.playTime;
        st.actCleared = true; st.endlessUnlocked = true;
        saveGame(st);
        UI.closePanels();
        UI.screens.victory({
          time: fmt(st.playTime), kills: st.kills, level: st.level, deaths: st.deaths, tier: st.tier,
          onNext: () => { st.endless = 1; st.mapIndex = 0; saveGame(st); UI.screens.hide(); this.scene.restart(); },
          onMenu: () => { UI.screens.hide(); UI.hud.show(false); this.scene.start('Title'); },
        });
      }
    });
  }

  private onBossKilled() {
    const b = this.boss;
    if (!b || b.dead) return;
    b.dead = true;
    b.destroyVisuals();
    for (const e of this.enemies) if (!e.dead && (e.minion || e.def.behavior === 'vessel')) this.killEnemy(e);
    this.teles = this.teles.filter((t) => t.owner !== b);
    sfx.roar();
    this.cameras.main.shake(800, 0.01);
    this.emit[this.act === 1 ? 'water' : 'violet'].explode(80, b.x, b.y - 40);
    this.emit.gold.explode(50, b.x, b.y - 40);
    this.flashes.push({ x: b.x, y: b.y, r: 500, a: 1 });
    UI.hud.boss(null);
    UI.hud.toast(`${b.name} повержен!`, 'good');
    const st = this.state;
    const key = this.endless ? `navi-${this.endless}` : `${this.zone.boss.id}@${st.tier}`;
    if (!st.bossesKilled.includes(key)) {
      st.bossesKilled.push(key);
      if (!this.endless || this.endless % 3 === 0) {
        st.bonusPoints++;
        this.later(1.5, () => UI.hud.toast('+1 очко пассивок за победу над стражем', 'good'));
      }
    }
    this.addXp(this.zone.boss.xp * (1 + 0.5 * st.tier) * (this.endless ? 1 + 0.3 * this.endless : 1));
    const pool = this.endless ? undefined : BOSS_UNIQUES[this.act];
    const uniq = pool ? pick(pool) : undefined;
    this.dropItem(makeUnique(uniq, this.zoneLevel), b.x - 30, b.y);
    this.dropItem(rollItem(this.zoneLevel, 'rare'), b.x + 30, b.y);
    this.dropItem(rollItem(this.zoneLevel, 'magic'), b.x, b.y + 30);
    this.world.dropPotion(b.x + 40, b.y + 40, 'red');
    this.gainWater(3, b.x, b.y);
    saveGame(st);
    const nextAvail = this.act < 3 && ZONES[this.act]?.available;
    this.later(2.2, () => {
      const kind = this.endless ? 'endless' : this.act >= 3 ? 'victory' : nextAvail ? 'act' : 'victory';
      this.openPortal(b.x, b.y + 90, kind);
      UI.hud.toast('Портал открыт — собери добычу и войди в него', 'info');
    });
  }

  // ================== Физика и поиск пути ==================
  blocked(x: number, y: number, r: number): boolean {
    const m = this.map;
    const k = r * 0.7;
    const pts = [0, 0, r, 0, -r, 0, 0, r, 0, -r, k, k, -k, k, k, -k, -k, -k];
    for (let i = 0; i < pts.length; i += 2) {
      const tx = Math.floor((x + pts[i]) / TILE), ty = Math.floor((y + pts[i + 1]) / TILE);
      if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h || m.grid[ty * m.w + tx]) return true;
    }
    return false;
  }

  moveCircle(o: { x: number; y: number }, dx: number, dy: number, r: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 8));
    const sx = dx / n, sy = dy / n;
    for (let i = 0; i < n; i++) {
      if (!this.blocked(o.x + sx, o.y, r)) o.x += sx;
      if (!this.blocked(o.x, o.y + sy, r)) o.y += sy;
    }
  }

  lineOfSight(x0: number, y0: number, x1: number, y1: number): boolean {
    const m = this.map;
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(d / 14);
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
      if (m.grid[ty * m.w + tx]) return false;
    }
    return true;
  }

  private updateFlow() {
    const m = this.map, p = this.player;
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    const t = ty * m.w + tx;
    if (t === this.flowTile) return;
    this.flowTile = t;
    this.flow = bfs(m.grid, m.w, m.h, tx, ty);
  }

  steer(x: number, y: number): { x: number; y: number } {
    const m = this.map, p = this.player;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    let best = this.flow[ty * m.w + tx];
    const direct = () => { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; return { x: dx / d, y: dy / d }; };
    if (best === undefined || best < 0 || best <= 1) return direct();
    let bx = -1, by = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = tx + dx, ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      if (m.grid[ny * m.w + nx]) continue;
      if (dx && dy && (m.grid[ty * m.w + nx] || m.grid[ny * m.w + tx])) continue;
      const v = this.flow[ny * m.w + nx];
      if (v >= 0 && v < best) { best = v; bx = nx; by = ny; }
    }
    if (bx < 0) return direct();
    const cx = (bx + 0.5) * TILE - x, cy = (by + 0.5) * TILE - y;
    const d = Math.hypot(cx, cy) || 1;
    return { x: cx / d, y: cy / d };
  }

  private separate() {
    const es = this.enemies, p = this.player;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (a.dead || !a.aggro) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const min = a.r + b.r;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < min) {
          const push = (min - d) / 2, nx = dx / d, ny = dy / d;
          this.moveCircle(a, -nx * push, -ny * push, a.r);
          this.moveCircle(b, nx * push, ny * push, b.r);
        }
      }
      const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + p.r;
      if (d < min && a.st !== 'lunge' && a.st !== 'leap') this.moveCircle(a, (dx / d) * (min - d), (dy / d) * (min - d), a.r);
    }
  }

  inSector(px: number, py: number, cx: number, cy: number, r: number, ang: number, arc: number) {
    const d = Math.hypot(px - cx, py - cy);
    if (d > r) return false;
    let da = Math.atan2(py - cy, px - cx) - ang;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    return Math.abs(da) <= arc / 2;
  }
  inLine(px: number, py: number, x0: number, y0: number, ang: number, len: number, halfW: number) {
    const dx = px - x0, dy = py - y0;
    const along = dx * Math.cos(ang) + dy * Math.sin(ang);
    const across = -dx * Math.sin(ang) + dy * Math.cos(ang);
    return along >= 0 && along <= len && Math.abs(across) <= halfW;
  }

  // ================== Снаряды, опасные зоны, метки ==================
  private getProj(tex: string): Proj {
    let pr = this.projs.find((q) => !q.active);
    if (!pr) {
      pr = { active: false, img: this.add.image(0, 0, tex).setDepth(9050).setBlendMode(Phaser.BlendModes.ADD), x: 0, y: 0, vx: 0, vy: 0, life: 0, r: 8, dmg: 0, owner: 'enemy', pierce: 0, hit: new Set(), kind: tex, crit: false, trail: 0 };
      this.projs.push(pr);
    }
    pr.active = true;
    return pr;
  }

  spawnEnemyProjectile(src: Enemy | null, x: number, y: number, vx: number, vy: number, dmg: number, tex: string, bname?: string) {
    const pr = this.getProj(tex);
    Object.assign(pr, { x, y, vx, vy, life: 2.6, r: 8, dmg, owner: 'enemy', pierce: 0, kind: tex, source: src ?? undefined, crit: false, bname });
    pr.hit.clear();
    pr.img.setTexture(tex).clearTint().setBlendMode(Phaser.BlendModes.ADD).setVisible(true).setRotation(Math.atan2(vy, vx)).setScale(1);
    sfx.enemyShoot();
  }

  private updateProjectiles(dt: number) {
    const p = this.player, m = this.map;
    for (const pr of this.projs) {
      if (!pr.active) continue;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      const tx = Math.floor(pr.x / TILE), ty = Math.floor((pr.y + 20) / TILE);
      const outside = tx < 0 || ty < 0 || tx >= m.w || ty >= m.h;
      let kill = pr.life <= 0 || outside;
      if (!kill && pr.owner === 'player') {
        const isWind = pr.kind === 'wind' || pr.kind === 'ice';
        if (!isWind && Math.random() < 0.6) this.emit.fire.explode(1, pr.x, pr.y);
        if (!isWind && this.d.flags.has('burnGround')) { pr.trail -= dt; if (pr.trail <= 0) { pr.trail = 0.07; this.spawnHazard({ x: pr.x, y: pr.y + 18, r: 22, life: 2, dps: pr.dmg * 0.35, kind: 'pfire' }); } }
        for (const t of this.targets()) {
          if (pr.hit.has(t)) continue;
          if (Math.hypot(t.x - pr.x, t.y - (t.isBoss ? 40 : 18) - pr.y) > t.r + pr.r) continue;
          pr.hit.add(t);
          this.hitFrom = 'proj';
          if (isWind) { this.damage(t, pr.dmg, pr.crit, {}); this.emit.spark.explode(4, pr.x, pr.y); }
          else if (pr.kind === 'ice') { this.damage(t, pr.dmg, pr.crit, {}); t.applySlow(2, 0.4); this.emit.water.explode(5, pr.x, pr.y); }
          else {
            this.damage(t, pr.dmg, pr.crit, { ignite: pr.dmg * 0.2 * (1 + this.d.s.fireDmgPct / 100) }); this.emit.fire.explode(8, pr.x, pr.y);
            if (this.d.flags.has('runeFire')) {
              // руна жара: перо взрывается
              this.hitFrom = 'aoe';
              this.flashes.push({ x: pr.x, y: pr.y, r: 160, a: 0.8 });
              this.emit.fire.explode(16, pr.x, pr.y);
              for (const o of this.foes()) if (o !== t && Math.hypot(o.x - pr.x, o.y - 16 - pr.y) < 70 + o.r) this.damage(o, pr.dmg * 0.6, false, { ignite: pr.dmg * 0.1 });
            }
          }
          this.hitFrom = 'aoe';
          if (pr.pierce > 0) pr.pierce--; else { kill = true; break; }
        }
      } else if (!kill && pr.owner === 'enemy' && !p.dead) {
        if (Math.hypot(p.x - pr.x, p.y - 18 - pr.y) < p.r + pr.r) {
          const src = pr.source;
          const dealt = this.hurtPlayer(pr.dmg, { kind: 'phys', source: src, bossName: pr.bname, projectile: true, frost: src?.mods.has('frost'), poison: src?.mods.has('poison') ? pr.dmg * 0.35 : 0 });
          if (dealt > 0 && src && !src.dead && src.mods.has('vampire')) src.hp = Math.min(src.maxHp, src.hp + dealt * 0.25);
          this.emit.ichor.explode(6, pr.x, pr.y);
          kill = true;
        }
      }
      if (kill) { pr.active = false; pr.img.setVisible(false); continue; }
      pr.img.setPosition(pr.x, pr.y);
      if (pr.kind === 'sprout') pr.img.rotation += dt * 8;
    }
  }

  spawnHazard(o: { x: number; y: number; r: number; life: number; dps: number; kind: HazardKind }) {
    if (this.hazards.length > 160) return;
    const img = this.add.image(o.x, o.y, 'soft').setDepth(5).setBlendMode(Phaser.BlendModes.ADD)
      .setTint(o.kind === 'slow' ? 0x8fdcff : o.kind === 'frost' ? 0x9fb8ff : o.kind === 'pfire' ? 0xffa030 : 0xff6a1a).setScale((o.r * 2.4) / 64, (o.r * 1.6) / 64).setAlpha(o.kind === 'slow' ? 0.35 : o.kind === 'frost' ? 0.5 : 0.8);
    this.hazards.push({ ...o, t: 0, img, tick: 0 });
  }

  private updateHazards(dt: number) {
    const p = this.player;
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.t += dt; hz.tick -= dt;
      const k = 1 - hz.t / hz.life;
      hz.img.setAlpha((hz.kind === 'slow' ? 0.35 : hz.kind === 'frost' ? 0.5 : 0.8) * Math.min(1, k * 2));
      if (hz.kind === 'pfire') {
        if (Math.random() < 0.08) this.emit.fire.explode(1, hz.x + (Math.random() - 0.5) * hz.r, hz.y - 6);
        if (hz.tick <= 0) { hz.tick = 0.4; for (const t of this.targets()) if (Math.hypot(t.x - hz.x, t.y - hz.y) < hz.r + t.r) this.dot(t, hz.dps * 0.4, 'fire'); }
      } else if (hz.kind === 'fire') {
        if (Math.random() < 0.1) this.emit.fire.explode(1, hz.x + (Math.random() - 0.5) * hz.r, hz.y);
        if (hz.tick <= 0 && Math.hypot(p.x - hz.x, p.y - hz.y) < hz.r + p.r * 0.5) { hz.tick = 0.4; this.hurtPlayer(hz.dps * 0.4, { kind: 'fire', dot: true, bossName: 'огненный след' }); }
      } else if (hz.kind === 'frost') {
        // ледяной след / трясина: замедляет героя
        if (Math.hypot(p.x - hz.x, p.y - hz.y) < hz.r + p.r * 0.5) p.slowT = Math.max(p.slowT, 0.3);
      } else {
        for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - hz.x, e.y - hz.y) < hz.r + e.r) e.applySlow(0.4, 0.3);
      }
      if (hz.t >= hz.life) { hz.img.destroy(); this.hazards.splice(i, 1); }
    }
  }

  addTele(o: TeleOpts): Tele {
    const t: Tele = { ...o, t: 0, cancelled: false };
    this.teles.push(t);
    return t;
  }

  private updateTeles(dt: number) {
    const g = this.teleG;
    g.clear();
    for (let i = this.teles.length - 1; i >= 0; i--) {
      const t = this.teles[i];
      if (t.cancelled || (t.owner && t.owner.dead)) { this.teles.splice(i, 1); continue; }
      t.t += dt;
      if (t.t >= t.dur) {
        this.teles.splice(i, 1);
        t.onDone?.();
        continue;
      }
      const p = t.t / t.dur;
      const col = t.color;
      const baseA = t.faint ? 0.08 : 0.14, edgeA = t.faint ? 0.35 : 0.85;
      if (t.kind === 'circle') {
        const r = t.r ?? 50;
        g.fillStyle(col, baseA); g.fillCircle(t.x, t.y, r);
        g.fillStyle(col, 0.28); g.fillCircle(t.x, t.y, r * p);
        g.lineStyle(2, col, edgeA); g.strokeCircle(t.x, t.y, r);
        if (t.swirl) {
          for (let k = 0; k < 3; k++) { const a = this.gameTime * 4 + k * 2.1; g.lineStyle(2, 0xbfe8ff, 0.5); g.beginPath(); g.arc(t.x, t.y, r * (0.3 + k * 0.22), a, a + 1.6); g.strokePath(); }
        }
      } else if (t.kind === 'sector') {
        const r = t.r ?? 60, a = t.angle ?? 0, arc = t.arc ?? 1;
        g.fillStyle(col, baseA); g.beginPath(); g.slice(t.x, t.y, r, a - arc / 2, a + arc / 2, false); g.fillPath();
        g.fillStyle(col, 0.3); g.beginPath(); g.slice(t.x, t.y, r * p, a - arc / 2, a + arc / 2, false); g.fillPath();
        g.lineStyle(2, col, edgeA); g.beginPath(); g.slice(t.x, t.y, r, a - arc / 2, a + arc / 2, false); g.strokePath();
      } else {
        const len = t.len ?? 300, w = (t.width ?? 30) / 2, a = t.angle ?? 0;
        const c = Math.cos(a), s = Math.sin(a);
        const pt = (al: number, ac: number) => new Phaser.Math.Vector2(t.x + c * al - s * ac, t.y + s * al + c * ac);
        g.fillStyle(col, baseA); g.fillPoints([pt(0, -w), pt(len, -w), pt(len, w), pt(0, w)], true);
        g.fillStyle(col, 0.3); g.fillPoints([pt(0, -w), pt(len * p, -w), pt(len * p, w), pt(0, w)], true);
        g.lineStyle(2, col, edgeA); g.strokePoints([pt(0, -w), pt(len, -w), pt(len, w), pt(0, w)], true);
      }
    }
  }

  // ================== Эффекты ==================
  boltFx(x0: number, y0: number, x1: number, y1: number, color: number, width: number) {
    const pts = [{ x: x0, y: y0 }];
    const n = 9;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      pts.push({ x: x0 + (x1 - x0) * t + (Math.random() - 0.5) * 34, y: y0 + (y1 - y0) * t + (Math.random() - 0.5) * 14 });
    }
    pts.push({ x: x1, y: y1 });
    this.bolts.push({ pts, t: 0, dur: 0.18, color, width });
  }
  splashFx(x: number, y: number, n: number) { this.emit.water.explode(n, x, y); sfx.splash(); }
  waterJetFx(x: number, y: number, ang: number, len: number) {
    for (let i = 0; i < 8; i++) {
      const d = (i / 8) * len;
      this.later(i * 0.025, () => this.emit.water.explode(4, x + Math.cos(ang) * d, y + Math.sin(ang) * d));
    }
  }
  fxSummon(x: number, y: number) { this.emit.violet.explode(20, x, y - 10); }
  sfxRoar() { sfx.roar(); }
  sfxSplash() { sfx.splash(); }
  toast(msg: string, kind: 'info' | 'warn' | 'good' | 'loot' = 'info') { UI.hud.toast(msg, kind); }
  later(t: number, fn: () => void) { this.timers.push({ t, fn }); }

  private drawFx(dt: number) {
    const g = this.fxG;
    g.clear();
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      if (b.t >= b.dur) { this.bolts.splice(i, 1); continue; }
      const a = 1 - b.t / b.dur;
      const vs = b.pts.map((q) => new Phaser.Math.Vector2(q.x, q.y));
      g.lineStyle(b.width * 4, b.color, a * 0.25); g.strokePoints(vs, false);
      g.lineStyle(b.width, 0xffffff, a); g.strokePoints(vs, false);
    }
  }

  private dmgNumber(x: number, y: number, v: number, kind: 'hit' | 'crit' | 'fire' | 'player') {
    const n = Math.round(v);
    if (n <= 0) return;
    const color = kind === 'crit' ? '#ffd36b' : kind === 'fire' ? '#ff9a4a' : kind === 'player' ? '#ff5a5a' : '#f0ece0';
    this.floatText(x + (Math.random() - 0.5) * 16, y, kind === 'crit' ? `${n}!` : String(n), color, kind === 'crit' ? 22 : kind === 'player' ? 16 : 15);
  }

  floatText(x: number, y: number, s: string, color: string, size = 15) {
    let dn = this.dmgNums.find((q) => !q.active);
    if (!dn) {
      if (this.dmgNums.length >= 80) dn = this.dmgNums.reduce((a, b) => (a.t > b.t ? a : b));
      else {
        const txt = this.add.text(0, 0, '', { fontFamily: 'Tiny5, monospace', fontSize: '20px', color: '#fff', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(9500);
        dn = { txt, t: 0, active: false, vx: 0, pop: 1.4 };
        this.dmgNums.push(dn);
      }
    }
    dn.active = true; dn.t = 0; dn.vx = (Math.random() - 0.5) * 30; dn.pop = size >= 20 ? 1.9 : 1.4;
    dn.txt.setText(s).setColor(color).setFontSize(Math.round(size * 1.3)).setPosition(x, y).setAlpha(1).setVisible(true).setScale(size >= 20 ? 1.9 : 1.4);
  }

  private updateDmgNums(dt: number) {
    for (const d of this.dmgNums) {
      if (!d.active) continue;
      d.t += dt;
      d.txt.y -= (50 - d.t * 30) * dt;
      d.txt.x += d.vx * dt;
      // «поп»: цифра выскакивает крупной и быстро оседает
      d.txt.setScale(d.t < 0.12 ? d.pop - (d.pop - 1) * (d.t / 0.12) : 1);
      d.txt.setAlpha(d.t > 0.55 ? Math.max(0, 1 - (d.t - 0.55) / 0.35) : 1);
      if (d.t > 0.9) { d.active = false; d.txt.setVisible(false); }
    }
  }

  private updateWisps(dt: number) {
    for (const mo of this.motes) {
      mo.ph += dt * mo.sp;
      mo.img.setPosition(mo.x + Math.sin(mo.ph * 0.7) * 50, mo.y + Math.cos(mo.ph * 0.5) * 30 + Math.sin(mo.ph * 3.1) * 5);
      mo.img.setAlpha(Math.max(0, Math.sin(mo.ph * 1.7)) * 0.9);
    }
    for (const w of this.wisps) {
      w.ph += dt;
      w.img.setPosition(w.bx + Math.sin(w.ph * 0.5) * 40, w.by + Math.cos(w.ph * 0.37) * 30 - 20 + Math.sin(w.ph * 3) * 4);
      w.img.setAlpha(0.6 + Math.sin(w.ph * 2.3) * 0.25);
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].a -= dt * 3;
      if (this.flashes[i].a <= 0) this.flashes.splice(i, 1);
    }
  }

  /** Ручной отсев декора вне экрана: сотни спрайтов камыша и деревьев не рисуются зря. */
  private cullDecor(dt: number) {
    this.cullT -= dt;
    if (this.cullT > 0) return;
    this.cullT = 0.2;
    const x0 = this.camX - 120, y0 = this.camY - 60, x1 = this.camX + VIEW_W + 120, y1 = this.camY + VIEW_H + 200;
    for (const im of this.decor) im.setVisible(im.x > x0 && im.x < x1 && im.y > y0 && im.y < y1);
    for (const mo of this.motes) mo.img.setVisible(mo.x > x0 && mo.x < x1 && mo.y > y0 && mo.y < y1);
  }

  private updateCamera(dt: number) {
    this.cullDecor(dt);
    const p = this.player, m = this.map;
    const tx = p.x - VIEW_W / 2, ty = p.y - 20 - VIEW_H / 2;
    const k = Math.min(1, dt * 8);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    const W = m.w * TILE, H = m.h * TILE;
    this.camX = W <= VIEW_W ? (W - VIEW_W) / 2 : Math.max(0, Math.min(W - VIEW_W, this.camX));
    this.camY = H <= VIEW_H ? (H - VIEW_H) / 2 : Math.max(0, Math.min(H - VIEW_H, this.camY));
    this.cameras.main.setScroll(Math.round(this.camX), Math.round(this.camY));
    this.fogTS.setTilePosition(this.camX * 0.9 + this.gameTime * 9, this.camY * 0.9 + this.gameTime * 3);
  }

  private drawBars() {
    const g = this.barsG;
    g.clear();
    const cx = this.camX, cy = this.camY;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.x < cx - 50 || e.x > cx + VIEW_W + 50 || e.y < cy - 50 || e.y > cy + VIEW_H + 80) continue;
      if (e.hp >= e.maxHp && e.rarity === 'normal' && e.shield >= e.maxShield) continue;
      const w = e.rarity === 'rare' ? 46 : e.rarity === 'magic' ? 38 : 30;
      const x = Math.round(e.x - w / 2), y = Math.round(e.spriteTop - (e.rarity === 'normal' ? 6 : 4));
      g.fillStyle(0x000000, 0.7); g.fillRect(x - 1, y - 1, w + 2, 5);
      g.fillStyle(e.rarity === 'rare' ? 0xd8a020 : e.rarity === 'magic' ? 0x5a70e0 : 0xb03030, 1); g.fillRect(x, y, w * Math.max(0, e.hp / e.maxHp), 3);
      if (e.maxShield > 0 && e.shield > 0) { g.fillStyle(0xc8a8ff, 1); g.fillRect(x, y - 3, w * (e.shield / e.maxShield), 2); }
    }
    const b = this.boss;
    if (b && b.active && !b.dead) { const stt = b.status?.() ?? ''; UI.hud.boss(`${b.name}${b.phase > 1 ? ' · фаза ' + b.phase : ''}${stt ? ' · ' + stt : ''}`, b.hp / b.maxHp); }
  }

  private renderDarkness() {
    const rt = this.dark;
    if (!rt) return;
    const pal = this.zone.palette, p = this.player, cx = this.camX, cy = this.camY;
    rt.clear();
    rt.fill(pal.darkness, Math.min(0.85, pal.darkAlpha + (this.endlessMods.has('dark') ? 0.12 : 0)));
    const L = this.lightImg;
    const draw = (x: number, y: number, r: number, a: number) => {
      const sx = x - cx, sy = y - cy;
      if (sx < -r || sy < -r || sx > VIEW_W + r || sy > VIEW_H + r) return;
      L.setScale((r * 2) / 256 / DARK_RES).setAlpha(a);
      rt.erase(L, sx / DARK_RES, sy / DARK_RES);
    };
    draw(p.x, p.y - 20, 330, 1);
    draw(p.x, p.y - 20, 150, 0.6);
    for (const w of this.wisps) draw(w.img.x, w.img.y, 130, 0.75);
    for (const m of this.mushrooms) draw(m.x, m.y, 60, 0.45);
    for (const pr of this.projs) if (pr.active && pr.owner === 'player') draw(pr.x, pr.y, 110, 0.7);
    for (const f of this.flashes) draw(f.x, f.y, f.r, Math.min(1, f.a));
    if (this.portal) draw(this.portalPos.x, this.portalPos.y - 30, 220, 0.9);
    if (this.chest) draw(this.chestPos.x, this.chestPos.y, 70, 0.5);
    for (const g of this.grounds) if (g.item.rarity !== 'normal') draw(g.x, g.y, 60, 0.4);
    if (this.boss && !this.boss.dead) draw(this.boss.x, this.boss.y - 40, 260, 0.6);
    for (const hz of this.hazards) if (hz.kind === 'fire') draw(hz.x, hz.y, 50, 0.3);
    rt.draw(this.fogTS, 0, 0);
    rt.draw(this.vignetteImg, 0, 0);
  }

  private updateExplore(dt: number) {
    this.exploreT -= dt;
    if (this.exploreT > 0) return;
    this.exploreT = 0.2;
    const m = this.map, p = this.player;
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE), R = 9;
    const newly: number[] = [];
    for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
      if ((x - tx) ** 2 + (y - ty) ** 2 > R * R) continue;
      const i = y * m.w + x;
      if (!this.explored[i]) { this.explored[i] = 1; newly.push(i); }
    }
    if (newly.length) UI.hud.reveal(newly);
    const marks: { x: number; y: number; c: string; r: number }[] = [];
    for (const e of this.enemies) {
      const i = Math.floor(e.y / TILE) * m.w + Math.floor(e.x / TILE);
      if (!this.explored[i]) continue;
      marks.push({ x: e.x / TILE, y: e.y / TILE, c: e.rarity === 'rare' ? '#f2d24b' : e.rarity === 'magic' ? '#7b95ff' : '#d04040', r: e.rarity === 'normal' ? 1.4 : 2.4 });
    }
    if (this.chest) marks.push({ x: this.chestPos.x / TILE, y: this.chestPos.y / TILE, c: '#ffd36b', r: 3 });
    if (this.portal) marks.push({ x: this.portalPos.x / TILE, y: this.portalPos.y / TILE, c: '#c08cff', r: 4.5 });
    if (this.boss && !this.boss.dead) marks.push({ x: this.boss.x / TILE, y: this.boss.y / TILE, c: '#40e0c0', r: 5 });
    for (const mk of this.world.marks()) marks.push(mk);
    UI.hud.setBuffs(this.world.buffList());
    UI.hud.drawMinimap(p.x / TILE, p.y / TILE, marks);
  }

  private updateHud() {
    const p = this.player, d = this.d, st = this.state;
    const dashCd = SKILLS.dash.cooldown * (1 - d.s.dashCdPct / 100);
    const staffDur = SKILLS.staff.cooldown / (1 + d.s.atkSpeedPct / 100);
    UI.hud.update({
      hp: p.hp, maxHp: d.maxHp, mana: p.mana, maxMana: d.maxMana, barrier: p.barrier,
      xp: st.xp, xpNext: xpToNext(st.level), level: st.level,
      cds: {
        staff: p.cd.staff / staffDur,
        dash: p.charges > 0 ? 0 : 1 - p.chargeT / dashCd,
        thunder: p.cd.thunder / SKILLS.thunder.cooldown,
        feather: p.cd.feather / SKILLS.feather.cooldown,
      },
      cdLeft: { staff: 0, dash: p.charges > 0 ? 0 : dashCd - p.chargeT, thunder: p.cd.thunder, feather: 0 },
      manaCost: { staff: 0, dash: 0, thunder: SKILLS.thunder.mana, feather: SKILLS.feather.mana },
      dashCharges: p.charges, dashMax: d.dashCharges,
      flask: p.flask, flaskMax: 3, flaskProg: p.flaskProg / 12,
      points: passivePointsFree(st),
      bloodMagic: d.flags.has('bloodMagic'),
    });
  }
}

/** Законы Пределов Нави — накапливаются с каждым пределом. */
export const ENDLESS_MODS: Record<string, { name: string; desc: string }> = {
  blood: { name: 'Кровавая луна', desc: '+30% урона нечисти' },
  swarm: { name: 'Стая', desc: 'больше врагов в стаях' },
  stone: { name: 'Каменная кожа', desc: 'все враги каменные' },
  fire: { name: 'Огненная земля', desc: 'сильные враги оставляют огонь' },
  haste: { name: 'Буйство Нави', desc: 'враги быстрее на 25%' },
  dark: { name: 'Навья мгла', desc: 'вокруг темнее' },
  elite: { name: 'Чемпионы', desc: 'больше чемпионских стай' },
};
export function endlessMods(tier: number): string[] {
  const keys = Object.keys(ENDLESS_MODS);
  const n = Math.min(4, 1 + Math.floor(tier / 2));
  // детерминированно по номеру предела: один и тот же предел — те же законы
  let seed = tier * 2654435761 >>> 0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  const pool = [...keys];
  const out: string[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}
