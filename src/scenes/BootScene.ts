import Phaser from 'phaser';
import { createAnims, preloadAssets } from '../gfx/assets';
import { setMapTextures } from '../gfx/mapRender';
import { createTextures } from '../gfx/textures';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    const bar = document.getElementById('boot-progress');
    this.load.on('progress', (v: number) => { if (bar) bar.style.width = Math.round(v * 100) + '%'; });
    preloadAssets(this);
  }
  async create() {
    createTextures(this);
    createAnims(this);
    const src = (k: string) => this.textures.get(k).getSourceImage() as HTMLImageElement;
    setMapTextures(src('tex_ground'), src('tex_water'));
    try { await Promise.all(['16px Tiny5', '16px Handjet', '600 16px Handjet'].map((f) => document.fonts.load(f, 'Ая'))); } catch { /* шрифт не обязателен */ }
    document.getElementById('boot')?.remove();
    this.scene.start('Title');
  }
}
