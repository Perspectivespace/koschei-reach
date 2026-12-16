import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../data/constants';
import { ZONES } from '../data/zones';
import { sfx } from '../game/audio';
import { makeUnique, rollItem } from '../game/loot';
import { hasSave, loadGame, newState, saveGame, type GameState } from '../game/state';
import { UI } from '../ui/UI';

export class TitleScene extends Phaser.Scene {
  private motes: { img: Phaser.GameObjects.Image; bx: number; by: number; ph: number; sp: number }[] = [];
  private fog!: Phaser.GameObjects.TileSprite;
  private fog2!: Phaser.GameObjects.TileSprite;
  private bg!: Phaser.GameObjects.Image;
  private t = 0;
  constructor() { super('Title'); }

  create() {
    const zone = ZONES[0];
    // пиксель-арт заставка: ночная топь, волхв и замок Кощея вдали
    this.bg = this.add.image(VIEW_W / 2, VIEW_H / 2, 'title').setDisplaySize(VIEW_W * 1.06, VIEW_H * 1.06);
    this.fog = this.add.tileSprite(0, VIEW_H * 0.45, VIEW_W, VIEW_H * 0.55, 'fog').setOrigin(0).setTint(zone.palette.fogTint).setAlpha(0.18).setBlendMode(Phaser.BlendModes.SCREEN);
    this.fog2 = this.add.tileSprite(0, VIEW_H * 0.6, VIEW_W, VIEW_H * 0.4, 'fog').setOrigin(0).setTint(0xbfd8e0).setAlpha(0.12).setTileScale(1.6).setBlendMode(Phaser.BlendModes.SCREEN);
    this.motes = [];
    for (let i = 0; i < 40; i++) {
      const bx = Math.random() * VIEW_W, by = VIEW_H * 0.35 + Math.random() * VIEW_H * 0.65;
      const img = this.add.image(bx, by, 'mote').setTint(Math.random() < 0.35 ? 0xffb860 : zone.palette.lightTint).setBlendMode(Phaser.BlendModes.ADD).setScale(0.2 + Math.random() * 0.3);
      this.motes.push({ img, bx, by, ph: Math.random() * 10, sp: 0.4 + Math.random() * 0.8 });
    }
    this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0.9);
    this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x02040a, 0.25).setOrigin(0);
    this.cameras.main.fadeIn(600, 0, 0, 0);

    UI.hud.show(false);
    UI.closePanels();

    const dev = new URLSearchParams(location.search).get('dev');
    if (dev) { this.startDev(dev); return; }

    const showTitle = () => UI.screens.title({
      hasSave: hasSave(),
      onContinue: () => { const s = loadGame(); if (s) this.startGame(s); },
      endless: loadGame()?.endlessUnlocked ? () => { const s = loadGame(); if (s) { s.endless = Math.max(1, s.endless || s.endlessBest || 1); s.mapIndex = 0; this.startGame(s); } } : undefined,
      onNew: () => {
        const s = newState();
        UI.screens.intro(() => { s.introSeen = true; this.startGame(s); });
      },
    });
    if (UI.screens) showTitle();
    else this.time.delayedCall(60, showTitle);
  }

  private startGame(s: GameState) {
    sfx.ensure();
    saveGame(s);
    this.registry.set('state', s);
    UI.screens.hide();
    this.cameras.main.fadeOut(350, 0, 0, 0);
    this.time.delayedCall(360, () => this.scene.start('Game'));
  }

  /** ?dev=map|boss|lvl8 — быстрый старт для автотестов и скриншотов (сохранение не трогает). */
  private startDev(mode: string) {
    const s = newState();
    s.choices = { thunder: true, feather: true };
    const late: Record<string, { act: number; map: number; level: number; endless?: number }> = {
      act2: { act: 2, map: 0, level: 9 }, yaga: { act: 2, map: 3, level: 11 },
      act3: { act: 3, map: 0, level: 12 }, koschei: { act: 3, map: 3, level: 14 },
      endless: { act: 3, map: 0, level: 15, endless: 1 },
    };
    if (late[mode]) {
      const c = late[mode];
      s.act = c.act; s.mapIndex = c.map; s.level = c.level; s.endless = c.endless ?? 0; s.endlessUnlocked = !!c.endless;
      const il = c.level;
      s.equipment.weapon = rollItem(il, 'rare', 'weapon');
      s.equipment.armor = rollItem(il, 'rare', 'armor');
      s.equipment.ring1 = rollItem(il, 'magic', 'ring');
      s.equipment.ring2 = rollItem(il, 'magic', 'ring');
      s.passives = ['thunder_e1', 'thunder_m1', 'thunder_m2', 'thunder_nM', 'fire_e1', 'fire_m1', 'root_e1', 'root_m1', 'wind_e1', 'wind_m1'].slice(0, c.level - 2);
      s.upgrades = { thunder: 1, feather: 1 };
      s.bossesKilled = ['vodyanik@0'];
    } else if (mode === 'boss' || mode === 'lvl8') {
      s.level = mode === 'boss' ? 7 : 8;
      s.equipment.weapon = rollItem(6, 'rare', 'weapon');
      s.equipment.armor = makeUnique('beregina', 5);
      s.equipment.ring1 = rollItem(5, 'magic', 'ring');
      s.passives = ['thunder_e1', 'thunder_m1', 'thunder_m2', 'fire_e1', 'fire_m1', 'root_e1'];
      for (let i = 0; i < 5; i++) s.inventory[i] = rollItem(5, i % 2 ? 'magic' : 'rare');
      s.inventory[5] = makeUnique('igla', 6);
      if (mode === 'boss') s.mapIndex = 3;
      if (mode === 'lvl8') s.upgrades = { thunder: 1, feather: 1 };
    } else {
      s.level = 5;
      s.inventory[0] = rollItem(3, 'rare');
      s.inventory[1] = rollItem(3, 'magic');
    }
    s.introSeen = true;
    this.registry.set('state', s);
    this.registry.set('dev', true);
    this.scene.start('Game');
  }

  update(_t: number, dms: number) {
    const dt = dms / 1000;
    this.t += dt;
    // медленный «наезд» камеры и дрейф тумана
    const z = 1.06 + Math.sin(this.t * 0.08) * 0.02;
    this.bg.setDisplaySize(VIEW_W * z, VIEW_H * z).setPosition(VIEW_W / 2 + Math.sin(this.t * 0.05) * 10, VIEW_H / 2);
    this.fog.setTilePosition(this.t * 14, 0);
    this.fog2.setTilePosition(-this.t * 8, this.t * 2);
    for (const w of this.motes) {
      w.ph += dt * w.sp;
      w.img.setPosition(w.bx + Math.sin(w.ph * 0.6) * 40, w.by + Math.cos(w.ph * 0.4) * 24);
      w.img.setAlpha(Math.max(0, Math.sin(w.ph * 1.5)) * 0.9);
    }
  }
}
