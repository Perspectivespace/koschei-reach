import Phaser from 'phaser';
import '@fontsource/tiny5/400.css';
import '@fontsource/handjet/400.css';
import '@fontsource/handjet/600.css';
import './style.css';
import { VIEW_H, VIEW_W } from './data/constants';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { TitleScene } from './scenes/TitleScene';
import { UI } from './ui/UI';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#05070c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, roundPixels: true, powerPreference: 'high-performance' },
  fps: { target: 60 },
  disableContextMenu: true,
  scene: [BootScene, TitleScene, GameScene],
});

game.events.once(Phaser.Core.Events.READY, () => {
  UI.init();
  game.scale.on(Phaser.Scale.Events.RESIZE, () => requestAnimationFrame(() => UI.fit()));
  setTimeout(() => UI.fit(), 50);
});

(window as unknown as { __game: Phaser.Game }).__game = game;
