import { h } from './dom';
import { Hud } from './Hud';
import { InventoryUI } from './Inventory';
import { PassiveTreeUI } from './PassiveTree';
import { Screens } from './Screens';

class UIRoot {
  root!: HTMLElement;
  hud!: Hud;
  inv!: InventoryUI;
  tree!: PassiveTreeUI;
  screens!: Screens;
  tip!: HTMLElement;
  scale = 1;

  init() {
    this.root = document.getElementById('ui')!;
    this.tip = h('div', { class: 'tooltip hidden' });
    const toUi = (e: MouseEvent) => {
      const r = this.root.getBoundingClientRect();
      return { x: (e.clientX - r.left) / this.scale, y: (e.clientY - r.top) / this.scale };
    };
    this.hud = new Hud(this.root);
    this.inv = new InventoryUI(this.root, this.tip, toUi);
    this.tree = new PassiveTreeUI(this.root, this.tip, toUi);
    this.screens = new Screens(this.root);
    this.root.append(this.tip);
    window.addEventListener('resize', () => requestAnimationFrame(() => this.fit()));
    this.fit();
  }

  fit() {
    const c = document.querySelector('#game canvas') as HTMLCanvasElement | null;
    if (!c) return;
    const r = c.getBoundingClientRect();
    this.scale = r.width / 1280;
    Object.assign(this.root.style, { left: r.left + 'px', top: r.top + 'px', transform: `scale(${this.scale})` });
  }

  blocking() { return this.inv.isOpen || this.tree.isOpen || this.screens.active !== null; }
  closePanels() { this.inv.hide(); this.tree.hide(); this.tip.classList.add('hidden'); }
}

export const UI = new UIRoot();
