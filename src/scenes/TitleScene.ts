import Phaser from 'phaser';
import { TILE, VIEW_H, VIEW_W } from '../data/constants';
import { ZONES } from '../data/zones';
import { sfx } from '../game/audio';
import { makeUnique, rollItem } from '../game/loot';
import { generateMap } from '../game/mapgen';
import { hasSave, loadGame, newState, saveGame, type GameState } from '../game/state';
import { renderMapCanvas } from '../gfx/mapRender';
import { UI } from '../ui/UI';

export class TitleScene extends Phaser.Scene {
  private wisps: { img: Phaser.GameObjects.Image; bx: number; by: number; ph: number }[] = [];
  private fog!: Phaser.GameObjects.TileSprite;
  private t = 0;
  constructor() { super('Title'); }

  create() {
    const zone = ZONES[0];
    const m = generateMap({ name: 'title', fill: 0.47, size: 44, rooms: 4 }, 1337, 0);
    if (this.textures.exists('titlebg')) this.textures.remove('titlebg');
    this.textures.addCanvas('titlebg', renderMapCanvas(m, zone.palette));
    this.add.image(0, 0, 'titlebg').setOrigin(0);
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * m.w * TILE, y = Math.random() * m.h * TILE;
      this.add.image(x, y, 'tree').setOrigin(0.5, 0.95).setTint(0x7a8890).setScale(0.8 + Math.random() * 0.6).setDepth(y);
    }
    this.wisps = [];
    for (let i = 0; i < 18; i++) {
      const bx = Math.random() * m.w * TILE, by = Math.random() * m.h * TILE;
      const img = this.add.image(bx, by, 'soft').setTint(zone.palette.lightTint).setBlendMode(Phaser.BlendModes.ADD).setScale(0.4).setDepth(5000);
      this.wisps.push({ img, bx, by, ph: Math.random() * 10 });
    }
    this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x04060c, 0.5).setOrigin(0).setScrollFactor(0).setDepth(6000);
    this.fog = this.add.tileSprite(0, 0, VIEW_W, VIEW_H, 'fog').setOrigin(0).setScrollFactor(0).setTint(zone.palette.fogTint).setAlpha(0.25).setDepth(6001);
    this.add.image(0, 0, 'vignette').setOrigin(0).setScrollFactor(0).setDepth(6002);
    this.cameras.main.setScroll(200, 200);

    UI.hud.show(false);
    UI.closePanels();

    const dev = new URLSearchParams(location.search).get('dev');
    if (dev) { this.startDev(dev); return; }

    const showTitle = () => UI.screens.title({
      hasSave: hasSave(),
      onContinue: () => { const s = loadGame(); if (s) this.startGame(s); },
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
    if (mode === 'boss' || mode === 'lvl8') {
      s.level = mode === 'boss' ? 7 : 8;
      s.equipment.weapon = rollItem(6, 'rare', 'weapon');
      s.equipment.armor = makeUnique('beregina', 5);
      s.equipment.ring1 = rollItem(5, 'magic', 'ring');
      s.passives = ['root_s1', 'root_s2', 'fire_s1', 'fire_s3', 'wind_s1', 'wind_s2'];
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
    this.t += dms / 1000;
    this.cameras.main.setScroll(200 + Math.sin(this.t * 0.05) * 120, 200 + this.t * 4 % 300);
    this.fog.setTilePosition(this.t * 12, this.t * 3);
    for (const w of this.wisps) {
      w.ph += dms / 1000;
      w.img.setPosition(w.bx + Math.sin(w.ph * 0.5) * 40, w.by + Math.cos(w.ph * 0.37) * 30);
      w.img.setAlpha(0.6 + Math.sin(w.ph * 2.3) * 0.3);
    }
  }
}
