import Phaser from 'phaser';
import { createTextures } from '../gfx/textures';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create() {
    createTextures(this);
    this.scene.start('Title');
  }
}
