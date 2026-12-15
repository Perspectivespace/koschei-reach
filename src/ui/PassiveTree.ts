import { BRANCH_COLOR, BRANCH_NAME, PASSIVES, PASSIVE_BY_ID, PASSIVE_NEIGHBORS, type PassiveNode } from '../data/passives';
import { iconUrl } from '../gfx/assets';
import { SKILLS, SKILL_ORDER, SKILL_UPGRADE_LEVEL } from '../data/skills';
import { sfx } from '../game/audio';
import { passivePointsFree, passivePointsTotal } from '../game/state';
import { esc, h } from './dom';
import type { GameHost } from './host';

const R = { start: 22, small: 12, notable: 18, keystone: 24 } as const;

export class PassiveTreeUI {
  el: HTMLElement;
  isOpen = false;
  private host: GameHost | null = null;
  private svgWrap: HTMLElement; private pointsEl: HTMLElement; private upEl: HTMLElement;

  constructor(root: HTMLElement, private tip: HTMLElement, private toUi: (e: MouseEvent) => { x: number; y: number }) {
    this.svgWrap = h('div', { class: 'tree-svg' });
    this.pointsEl = h('div', { class: 'tree-points' });
    this.upEl = h('div', { class: 'upgrades' });
    const close = h('button', { class: 'x-btn' }, '✕');
    close.addEventListener('click', () => this.hide());
    const reset = h('button', { class: 'btn small' }, 'Сбросить все очки');
    reset.addEventListener('click', () => { if (!this.host) return; this.host.state.passives = []; sfx.click(); this.host.applyStateChange(); this.render(); });
    this.el = h('div', { class: 'panel tree hidden' },
      h('div', { class: 'panel-title' }, 'Древо волхва', close),
      h('div', { class: 'tree-head' }, this.pointsEl, reset),
      this.svgWrap, this.upEl);
    root.append(this.el);
  }

  toggle(host: GameHost) { if (this.isOpen) this.hide(); else this.show(host); }
  show(host: GameHost) { this.host = host; this.isOpen = true; this.el.classList.remove('hidden'); this.render(); }
  hide() { this.isOpen = false; this.el.classList.add('hidden'); this.tip.classList.add('hidden'); }

  private allocatable(id: string): boolean {
    const st = this.host!.state;
    if (st.passives.includes(id) || id === 'start') return false;
    return PASSIVE_NEIGHBORS[id].some((n) => n === 'start' || st.passives.includes(n));
  }

  private nodeTip(e: MouseEvent, n: PassiveNode) {
    const kind = n.kind === 'small' ? 'Малый узел' : n.kind === 'notable' ? 'Значимый узел' : n.kind === 'keystone' ? 'Ключевой узел' : 'Старт';
    const br = n.branch ? ` · ветка «${BRANCH_NAME[n.branch]}»` : '';
    this.tip.innerHTML = `<div class="card"><div class="card-name" style="color:${n.branch ? BRANCH_COLOR[n.branch] : '#f2d24b'}">${esc(n.name)}</div><div class="card-type">${kind}${br}</div><div class="card-aff">${esc(n.desc)}</div></div>`;
    this.tip.classList.remove('hidden');
    const p = this.toUi(e);
    this.tip.style.left = Math.min(1280 - 300, p.x + 16) + 'px';
    this.tip.style.top = Math.min(640, p.y + 10) + 'px';
  }

  render() {
    const host = this.host!;
    const st = host.state;
    const free = passivePointsFree(st);
    this.pointsEl.innerHTML = `Свободных очков: <b class="${free > 0 ? 'hl' : ''}">${free}</b> из ${passivePointsTotal(st)} · очки дают уровни (со 2-го) и боссы`;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '-470 -440 940 720');
    const allocated = new Set(['start', ...st.passives]);
    for (const n of PASSIVES) for (const l of n.links) {
      const m = PASSIVE_BY_ID[l];
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', String(n.x)); line.setAttribute('y1', String(n.y));
      line.setAttribute('x2', String(m.x)); line.setAttribute('y2', String(m.y));
      const on = allocated.has(n.id) && allocated.has(m.id);
      line.setAttribute('class', 'tl' + (on ? ' on' : ''));
      if (on && n.branch) line.style.stroke = BRANCH_COLOR[n.branch];
      svg.append(line);
    }
    for (const b of ['root', 'fire', 'wind'] as const) {
      const k = PASSIVES.find((p) => p.id === b + '_k')!;
      const t = document.createElementNS(NS, 'text');
      const lx = k.x, ly = k.y > 0 ? k.y + 62 : k.y - 30;
      t.setAttribute('x', String(lx + 20)); t.setAttribute('y', String(ly));
      t.setAttribute('class', 'branch-label'); t.setAttribute('fill', BRANCH_COLOR[b]);
      t.textContent = BRANCH_NAME[b];
      svg.append(t);
      const ic = document.createElementNS(NS, 'image');
      const ix = lx - 46, iy = ly - 25;
      ic.setAttribute('href', iconUrl(b === 'wind' ? 'sk_wind' : b === 'root' ? 'br_root' : 'br_fire'));
      ic.setAttribute('x', String(ix - 18)); ic.setAttribute('y', String(iy)); ic.setAttribute('width', '36'); ic.setAttribute('height', '36');
      ic.setAttribute('class', 'branch-icon');
      svg.append(ic);
    }
    for (const n of PASSIVES) {
      const g = document.createElementNS(NS, 'g');
      const isOn = allocated.has(n.id);
      const can = free > 0 && this.allocatable(n.id);
      g.setAttribute('class', `node k-${n.kind}${isOn ? ' on' : ''}${can ? ' can' : ''}`);
      const c = document.createElementNS(NS, n.kind === 'keystone' ? 'rect' : 'circle');
      const r = R[n.kind];
      if (n.kind === 'keystone') {
        c.setAttribute('x', String(n.x - r)); c.setAttribute('y', String(n.y - r));
        c.setAttribute('width', String(r * 2)); c.setAttribute('height', String(r * 2));
        c.setAttribute('transform', `rotate(45 ${n.x} ${n.y})`);
      } else {
        c.setAttribute('cx', String(n.x)); c.setAttribute('cy', String(n.y)); c.setAttribute('r', String(r));
      }
      const col = n.branch ? BRANCH_COLOR[n.branch] : '#f2d24b';
      c.setAttribute('stroke', col);
      if (isOn) c.setAttribute('fill', col);
      g.append(c);
      if (n.kind !== 'small') {
        const t = document.createElementNS(NS, 'text');
        t.setAttribute('x', String(n.x)); t.setAttribute('y', String(n.y + r + 17));
        t.setAttribute('class', 'node-label');
        t.textContent = n.name;
        g.append(t);
      }
      g.addEventListener('mouseenter', (e) => this.nodeTip(e as MouseEvent, n));
      g.addEventListener('mousemove', (e) => this.nodeTip(e as MouseEvent, n));
      g.addEventListener('mouseleave', () => this.tip.classList.add('hidden'));
      g.addEventListener('click', () => {
        if (!can) return;
        st.passives.push(n.id);
        sfx.levelUp();
        host.applyStateChange();
        this.render();
      });
      svg.append(g);
    }
    this.svgWrap.innerHTML = '';
    this.svgWrap.append(svg);

    // Улучшения навыков (ур. 8)
    this.upEl.innerHTML = '';
    if (st.level < SKILL_UPGRADE_LEVEL) {
      this.upEl.append(h('div', { class: 'up-locked' }, `Улучшения навыков откроются на ${SKILL_UPGRADE_LEVEL} уровне: у каждого навыка выбор из двух вариантов, менять можно бесплатно.`));
      return;
    }
    this.upEl.append(h('div', { class: 'panel-sub' }, 'Улучшения навыков (можно менять бесплатно)'));
    const grid = h('div', { class: 'up-grid' });
    for (const id of SKILL_ORDER) {
      const def = SKILLS[id];
      const row = h('div', { class: 'up-row' }, h('div', { class: 'up-name' }, def.name));
      def.upgrades.forEach((u, i) => {
        const b = h('button', { class: 'up-btn' + (st.upgrades[id] === i ? ' on' : '') }, h('b', {}, u.name), h('span', {}, u.desc));
        b.addEventListener('click', () => {
          st.upgrades[id] = st.upgrades[id] === i ? undefined : (i as 0 | 1);
          if (st.upgrades[id] === undefined) delete st.upgrades[id];
          sfx.click(); host.applyStateChange(); this.render();
        });
        row.append(b);
      });
      grid.append(row);
    }
    this.upEl.append(grid);
  }
}
