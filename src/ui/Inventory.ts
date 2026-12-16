import { RARITY_COLOR } from '../data/constants';
import type { EquipSlot, Item } from '../data/items';
import { sfx } from '../game/audio';
import { FORGE_COST, FORGE_INFO, forgeApply, forgeCheck, type ForgeAction } from '../game/loot';
import { computeDerived, summary } from '../game/stats';
import { iconUrl, itemIcon } from '../gfx/assets';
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
  private forgeEl: HTMLElement;
  /** Выбранное действие кузни: следующий клик по предмету применяет его. */
  forgeMode: ForgeAction | null = null;

  constructor(root: HTMLElement, private tip: HTMLElement, private toUi: (e: MouseEvent) => { x: number; y: number }) {
    this.eqEl = h('div', { class: 'equip' });
    this.gridEl = h('div', { class: 'inv-grid' });
    this.statsEl = h('div', { class: 'char-stats' });
    this.forgeEl = h('div', { class: 'forge' });
    const close = h('button', { class: 'x-btn' }, '✕');
    close.addEventListener('click', () => this.hide());
    this.el = h('div', { class: 'panel inventory hidden' },
      h('div', { class: 'panel-title' }, 'Волхв', close),
      h('div', { class: 'inv-top' }, this.eqEl, this.statsEl),
      this.forgeEl,
      h('div', { class: 'panel-sub' }, 'Котомка'),
      this.gridEl,
      h('div', { class: 'hint' }, 'ЛКМ — надеть · Shift+ЛКМ — во второе кольцо · ПКМ — выбросить · ЛКМ по надетому — снять'));
    root.append(this.el);
    window.addEventListener('keydown', (e) => { if (e.key === 'Shift') { this.shift = true; this.refreshTip(); } });
    window.addEventListener('keyup', (e) => { if (e.key === 'Shift') { this.shift = false; this.refreshTip(); } });
  }

  toggle(host: GameHost) { if (this.isOpen) this.hide(); else this.show(host); }
  show(host: GameHost) { this.host = host; this.isOpen = true; this.el.classList.remove('hidden'); this.render(); }
  /** Esc в режиме кузни снимает режим, не закрывая окно. */
  cancelForge() { this.forgeMode = null; this.msg = ''; this.tip.classList.add('hidden'); this.render(); }
  hide() { this.forgeMode = null; this.isOpen = false; this.el.classList.add('hidden'); this.tip.classList.add('hidden'); }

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
      c.append(h('img', { src: iconUrl(itemIcon(it)), alt: '' }));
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
  private forgeTip(it: Item) {
    const host = this.host!, a = this.forgeMode!;
    const why = forgeCheck(it, a, host.zoneLevel);
    const cost = FORGE_COST[a];
    const line = why ?? (host.state.water < cost ? 'Не хватает живой воды: нужно ' + cost : a === 'temper' ? 'Закалить: ур. ' + it.ilvl + ' → ' + (it.ilvl + 2) : FORGE_INFO[a].desc);
    return '<div class="forge-tip ' + (why || host.state.water < cost ? 'bad' : 'ok') + '">⚒ ' + line + '</div>' + itemCard(it);
  }
  /** Применить выбранное действие кузни к предмету. */
  private forge(it: Item) {
    const host = this.host!, a = this.forgeMode!, st = host.state;
    const why = forgeCheck(it, a, host.zoneLevel);
    const cost = FORGE_COST[a];
    if (why || st.water < cost) { sfx.click(); this.flashMsg(why ?? 'Не хватает живой воды', true); return; }
    st.water -= cost;
    forgeApply(it, a);
    sfx.drop(it.rarity === 'normal' ? 'normal' : it.rarity === 'magic' ? 'magic' : 'rare');
    if (st.water < cost) this.forgeMode = null;
    host.applyStateChange(); this.render();
    this.flashMsg(FORGE_INFO[a].name + ': ' + it.name + ' (ур. ' + it.ilvl + ')', false);
    this.tip.classList.add('hidden'); this.hoverIdx = null;
  }
  private msg = '';
  private msgBad = false;
  private flashMsg(m: string, bad: boolean) { this.msg = m; this.msgBad = bad; this.renderForge(); }
  private renderForge() {
    const st = this.host!.state;
    this.forgeEl.innerHTML = '';
    const head = h('div', { class: 'forge-head' }, h('span', { class: 'forge-title' }, '⚒ Кузня Сварога'), h('span', { class: 'forge-water' }, '💧 Живая вода: ' + st.water));
    const btns = h('div', { class: 'forge-btns' });
    for (const a of ['temper', 'reroll', 'ascend'] as ForgeAction[]) {
      const b = h('button', { class: 'forge-btn' + (this.forgeMode === a ? ' on' : '') + (st.water < FORGE_COST[a] ? ' poor' : ''), title: FORGE_INFO[a].desc, 'data-forge': a },
        h('b', {}, FORGE_INFO[a].name), h('span', {}, FORGE_COST[a] + ' 💧'));
      b.addEventListener('click', () => {
        this.forgeMode = this.forgeMode === a ? null : a; this.msg = '';
        sfx.click(); this.render();
      });
      btns.append(b);
    }
    const info = this.msg ? this.msg : this.forgeMode ? FORGE_INFO[this.forgeMode].desc + ' — кликни по предмету (Esc — отмена)' : 'Выбери действие, затем кликни по вещи. Живая вода — с редкой нечисти, сундуков, обрядов и стражей';
    this.forgeEl.append(head, btns, h('div', { class: 'forge-info' + (this.msgBad ? ' bad' : '') }, info));
    this.el.classList.toggle('forging', !!this.forgeMode);
  }

  private refreshTip() {
    if (this.hoverIdx === null || !this.host) return;
    const it = this.host.state.inventory[this.hoverIdx];
    if (it) this.tip.innerHTML = this.forgeMode ? this.forgeTip(it) : this.invTipHtml(it);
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
        c.addEventListener('mouseenter', (e) => this.showTip(e, this.forgeMode ? this.forgeTip(it) : itemCard(it, 'Надето')));
        c.addEventListener('mousemove', (e) => this.moveTip(e));
        c.addEventListener('mouseleave', () => this.tip.classList.add('hidden'));
        c.addEventListener('click', () => {
          if (this.forgeMode) { this.forge(it); return; }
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
        c.addEventListener('mouseenter', (e) => { this.hoverIdx = idx; this.showTip(e, this.forgeMode ? this.forgeTip(it) : this.invTipHtml(it)); });
        c.addEventListener('mousemove', (e) => this.moveTip(e));
        c.addEventListener('mouseleave', () => { this.hoverIdx = null; this.tip.classList.add('hidden'); });
        c.addEventListener('click', (e) => {
          if (this.forgeMode) { this.forge(it); return; }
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
    this.renderForge();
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
