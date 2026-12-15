import { RARITY_COLOR } from '../data/constants';
import type { EquipSlot, Item } from '../data/items';
import { baseOf } from '../game/loot';
import { sfx } from '../game/audio';
import { computeDerived, summary } from '../game/stats';
import { ICON_URLS } from '../gfx/textures';
import { h } from './dom';
import type { GameHost } from './host';
import { compareBlock, itemCard } from './Tooltip';

const EQ_LABEL: Record<EquipSlot, string> = { weapon: 'Оружие', armor: 'Броня', ring1: 'Кольцо', ring2: 'Кольцо' };

export class InventoryUI {
  el: HTMLElement;
  isOpen = false;
  private host: GameHost | null = null;
  private eqEl: HTMLElement; private gridEl: HTMLElement; private statsEl: HTMLElement;
  private shift = false;
  private hoverIdx: number | null = null;

  constructor(root: HTMLElement, private tip: HTMLElement, private toUi: (e: MouseEvent) => { x: number; y: number }) {
    this.eqEl = h('div', { class: 'equip' });
    this.gridEl = h('div', { class: 'inv-grid' });
    this.statsEl = h('div', { class: 'char-stats' });
    const close = h('button', { class: 'x-btn' }, '✕');
    close.addEventListener('click', () => this.hide());
    this.el = h('div', { class: 'panel inventory hidden' },
      h('div', { class: 'panel-title' }, 'Волхв', close),
      h('div', { class: 'inv-top' }, this.eqEl, this.statsEl),
      h('div', { class: 'panel-sub' }, 'Котомка'),
      this.gridEl,
      h('div', { class: 'hint' }, 'ЛКМ — надеть · Shift+ЛКМ — во второе кольцо · ПКМ — выбросить · ЛКМ по надетому — снять'));
    root.append(this.el);
    window.addEventListener('keydown', (e) => { if (e.key === 'Shift') { this.shift = true; this.refreshTip(); } });
    window.addEventListener('keyup', (e) => { if (e.key === 'Shift') { this.shift = false; this.refreshTip(); } });
  }

  toggle(host: GameHost) { if (this.isOpen) this.hide(); else this.show(host); }
  show(host: GameHost) { this.host = host; this.isOpen = true; this.el.classList.remove('hidden'); this.render(); }
  hide() { this.isOpen = false; this.el.classList.add('hidden'); this.tip.classList.add('hidden'); }

  private ringTarget(toRing2: boolean): EquipSlot {
    const eq = this.host!.state.equipment;
    if (toRing2) return 'ring2';
    if (!eq.ring1) return 'ring1';
    if (!eq.ring2) return 'ring2';
    return 'ring1';
  }
  private targetSlot(it: Item, toRing2: boolean): EquipSlot {
    return it.slot === 'ring' ? this.ringTarget(toRing2) : it.slot;
  }

  private cell(it: Item | null, extraClass = '') {
    const c = h('div', { class: 'cell ' + extraClass + (it ? ' r-' + it.rarity : '') });
    if (it) {
      const b = baseOf(it);
      c.append(h('img', { src: ICON_URLS[b.icon] ?? '', alt: '' }));
      c.style.setProperty('--rc', RARITY_COLOR[it.rarity]);
    }
    return c;
  }

  private showTip(e: MouseEvent, html: string) {
    this.tip.innerHTML = html;
    this.tip.classList.remove('hidden');
    this.moveTip(e);
  }
  private moveTip(e: MouseEvent) {
    const p = this.toUi(e);
    const w = this.tip.offsetWidth, hh = this.tip.offsetHeight;
    let x = p.x - w - 18, y = p.y - 20;
    if (x < 8) x = p.x + 18;
    if (y + hh > 712) y = 712 - hh;
    if (y < 8) y = 8;
    this.tip.style.left = x + 'px'; this.tip.style.top = y + 'px';
  }
  private invTipHtml(it: Item) {
    const host = this.host!;
    const slot = this.targetSlot(it, this.shift);
    const eq = host.state.equipment[slot];
    const before = summary(host.d);
    const after = summary(computeDerived(host.state, { slot, item: it }));
    let s = '<div class="tip-row">' + itemCard(it) + (eq ? itemCard(eq, 'Надето') : '') + '</div>';
    s += compareBlock(it, eq, before, after);
    return s;
  }
  private refreshTip() {
    if (this.hoverIdx === null || !this.host) return;
    const it = this.host.state.inventory[this.hoverIdx];
    if (it) this.tip.innerHTML = this.invTipHtml(it);
  }

  render() {
    const host = this.host;
    if (!host) return;
    const st = host.state;
    this.eqEl.innerHTML = '';
    for (const slot of ['weapon', 'armor', 'ring1', 'ring2'] as EquipSlot[]) {
      const it = st.equipment[slot];
      const c = this.cell(it, 'eq eq-' + slot);
      if (!it) c.append(h('span', { class: 'cell-ph' }, EQ_LABEL[slot]));
      else {
        c.addEventListener('mouseenter', (e) => this.showTip(e, itemCard(it, 'Надето')));
        c.addEventListener('mousemove', (e) => this.moveTip(e));
        c.addEventListener('mouseleave', () => this.tip.classList.add('hidden'));
        c.addEventListener('click', () => {
          const i = st.inventory.findIndex((x) => !x);
          if (i < 0) return;
          st.inventory[i] = it; st.equipment[slot] = null;
          sfx.click(); host.applyStateChange(); this.render(); this.tip.classList.add('hidden');
        });
      }
      this.eqEl.append(c);
    }
    this.gridEl.innerHTML = '';
    st.inventory.forEach((it, idx) => {
      const c = this.cell(it);
      if (it) {
        c.addEventListener('mouseenter', (e) => { this.hoverIdx = idx; this.showTip(e, this.invTipHtml(it)); });
        c.addEventListener('mousemove', (e) => this.moveTip(e));
        c.addEventListener('mouseleave', () => { this.hoverIdx = null; this.tip.classList.add('hidden'); });
        c.addEventListener('click', (e) => {
          const slot = this.targetSlot(it, e.shiftKey);
          st.inventory[idx] = st.equipment[slot];
          st.equipment[slot] = it;
          sfx.pickup(false); host.applyStateChange(); this.render();
          this.hoverIdx = null; this.tip.classList.add('hidden');
        });
        c.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          st.inventory[idx] = null;
          host.discardItem(it);
          sfx.click(); host.applyStateChange(); this.render();
          this.hoverIdx = null; this.tip.classList.add('hidden');
        });
      }
      this.gridEl.append(c);
    });
    const d = host.d, sm = summary(d);
    const row = (k: string, v: string) => `<div class="st"><span>${k}</span><b>${v}</b></div>`;
    const pct = (v: number) => (v >= 0 ? '+' : '') + Math.round(v) + '%';
    this.statsEl.innerHTML =
      row('Уровень', String(st.level)) +
      row('Здоровье', String(d.maxHp)) +
      row('Мана', String(d.maxMana)) +
      row('Урон оружия', `${d.weaponMin}–${d.weaponMax}`) +
      row('Урон посохом/с', String(Math.round(sm.meleeDps))) +
      row('Удар грома', String(Math.round(sm.thunderHit))) +
      row('Шанс крита', Math.round(d.critChance * 100) + '%') +
      row('Скорость атаки', pct(d.s.atkSpeedPct)) +
      row('Броня', `${d.armor} (−${Math.round(d.damageReduction * 100)}%)`) +
      row('Сопр. стихиям', Math.round(d.s.resist) + '%') +
      row('Скорость', pct(d.s.moveSpeedPct)) +
      row('Убито нечисти', String(st.kills));
  }
}
