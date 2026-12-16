import { BRANCHES, BRANCH_ANGLE, BRANCH_COLOR, BRANCH_ICON, BRANCH_NAME, PASSIVES, PASSIVE_BY_ID, canRefund, pathTo, type PassiveNode } from '../data/passives';
import { iconUrl } from '../gfx/assets';
import { SKILLS, SKILL_ALT, SKILL_ORDER, SKILL_UPGRADE_LEVEL, skillDef } from '../data/skills';
import { sfx } from '../game/audio';
import { passivePointsFree, passivePointsTotal } from '../game/state';
import { esc, h } from './dom';
import type { GameHost } from './host';

const NS = 'http://www.w3.org/2000/svg';
const R = { start: 30, small: 11, notable: 25, keystone: 35 } as const;
const KIND_NAME = { start: 'Начало пути', small: 'Малый узел', notable: 'Значимый узел', keystone: 'Ключевой узел' } as const;
const treeIcon = (n: string) => './assets/tree/' + n + '.png';

function mix(a: string, b: string) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round((v + pb[i]) / 2).toString(16).padStart(2, '0')).join('');
}
const colorOf = (n: PassiveNode) => (n.branch ? (n.branch2 ? mix(BRANCH_COLOR[n.branch], BRANCH_COLOR[n.branch2]) : BRANCH_COLOR[n.branch]) : '#f2d24b');

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.append(e);
  return e;
}

export class PassiveTreeUI {
  el: HTMLElement;
  isOpen = false;
  private host: GameHost | null = null;
  private view: HTMLElement; private pointsEl: HTMLElement; private upEl: HTMLElement;
  private svg: SVGSVGElement; private cam: SVGGElement;
  private cx = 0; private cy = 0; private k = 0;      // камера: центр в координатах древа и масштаб
  private nodeEls = new Map<string, SVGGElement>();
  private linkEls = new Map<string, SVGElement>();
  private labels: { t: SVGTextElement; y0: number; r: number; size: number }[] = [];
  private titles: { img: SVGImageElement; t: SVGTextElement; x: number; y: number; len: number }[] = [];
  private upOpen = false;
  private upBtn: HTMLElement;
  private justAdded = new Set<string>();
  private preview: string[] = [];
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;

  constructor(root: HTMLElement, private tip: HTMLElement, private toUi: (e: MouseEvent) => { x: number; y: number }) {
    this.view = h('div', { class: 'tree-view' });
    this.view.style.background = "radial-gradient(ellipse at center, rgba(10,8,6,.1), rgba(4,3,2,.8) 78%), url('./assets/tree/bg.jpg') center / cover";
    this.pointsEl = h('div', { class: 'tree-points' });
    this.upEl = h('div', { class: 'upgrades' });
    const close = h('button', { class: 'x-btn' }, '✕');
    close.addEventListener('click', () => this.hide());
    const reset = h('button', { class: 'btn small' }, 'Сбросить все очки');
    reset.addEventListener('click', () => { if (!this.host) return; this.host.state.passives = []; sfx.click(); this.host.applyStateChange(); this.render(); });
    this.upBtn = h('button', { class: 'btn small' }, 'Улучшения навыков');
    this.upBtn.addEventListener('click', () => { this.upOpen = !this.upOpen; this.upEl.classList.toggle('hidden', !this.upOpen); this.upBtn.classList.toggle('on', this.upOpen); sfx.click(); });
    const center = h('button', { class: 'btn small' }, 'Весь обзор');
    center.addEventListener('click', () => { this.fit(); sfx.click(); });
    this.el = h('div', { class: 'panel tree hidden' },
      h('div', { class: 'panel-title' }, 'Древо волхва', close),
      h('div', { class: 'tree-head' }, this.pointsEl, h('div', { class: 'tree-btns' }, this.upBtn, center, reset)),
      this.view);
    this.upEl.classList.add('hidden');
    this.view.append(this.upEl);
    root.append(this.el);

    this.svg = el('svg', { class: 'tree-svg' });
    this.cam = el('g', {}, this.svg);
    this.view.append(this.svg);
    this.view.addEventListener('contextmenu', (e) => e.preventDefault());
    this.view.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.view.getBoundingClientRect();
      const sx = (e.clientX - r.left) / r.width * this.vw(), sy = (e.clientY - r.top) / r.height * this.vh();
      const before = this.toTree(sx, sy);
      this.k = Math.max(this.minK() * 0.9, Math.min(1.9, this.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const after = this.toTree(sx, sy);
      this.cx += before.x - after.x; this.cy += before.y - after.y;
      this.applyCam();
    }, { passive: false });
    this.view.addEventListener('mousedown', (e) => { if (e.button === 0) this.drag = { x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy, moved: false }; });
    window.addEventListener('mousemove', (e) => {
      if (!this.drag) return;
      const r = this.view.getBoundingClientRect();
      const dx = (e.clientX - this.drag.x) / r.width * this.vw(), dy = (e.clientY - this.drag.y) / r.height * this.vh();
      if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
      if (this.drag.moved) { this.cx = this.drag.cx - dx / this.k; this.cy = this.drag.cy - dy / this.k; this.applyCam(); this.view.classList.add('grabbing'); }
    });
    window.addEventListener('mouseup', () => { setTimeout(() => { this.drag = null; }, 0); this.view.classList.remove('grabbing'); });
  }

  private vw() { return this.view.clientWidth || 1200; }
  private vh() { return this.view.clientHeight || 480; }
  private minK() { return Math.min(this.vw() / 1420, this.vh() / 1460); }
  private toTree(sx: number, sy: number) { return { x: (sx - this.vw() / 2) / this.k + this.cx, y: (sy - this.vh() / 2) / this.k + this.cy }; }
  private fit() { this.k = this.minK(); this.cx = 0; this.cy = 0; this.applyCam(); }

  private applyCam() {
    const W = this.vw(), H = this.vh();
    this.svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    const lim = 620;
    this.cx = Math.max(-lim, Math.min(lim, this.cx)); this.cy = Math.max(-lim, Math.min(lim, this.cy));
    this.cam.setAttribute('transform', 'translate(' + (W / 2 - this.cx * this.k) + ' ' + (H / 2 - this.cy * this.k) + ') scale(' + this.k + ')');
    // подписи держат постоянный экранный размер
    const z = Math.max(0.8, Math.min(1.2, 0.65 + this.k * 0.55));
    for (const l of this.labels) {
      const fs = (l.size * z) / this.k;
      l.t.setAttribute('font-size', fs.toFixed(1));
      l.t.setAttribute('y', (l.y0 + (l.r ? l.r + 4 + fs * 0.85 : 0)).toFixed(1));
    }
    for (const b of this.titles) {
      const fs = (22 * z) / this.k, is = (38 * z) / this.k;
      const top = b.y - (is + fs * 1.1) / 2;
      b.t.setAttribute('font-size', fs.toFixed(1)); b.t.setAttribute('x', b.x.toFixed(1)); b.t.setAttribute('y', (top + is + fs * 0.95).toFixed(1));
      b.img.setAttribute('width', is.toFixed(1)); b.img.setAttribute('height', is.toFixed(1));
      b.img.setAttribute('x', (b.x - is / 2).toFixed(1)); b.img.setAttribute('y', top.toFixed(1));
    }
    this.view.style.backgroundPosition = (50 - this.cx * 0.02) + '% ' + (50 - this.cy * 0.02) + '%';
  }

  toggle(host: GameHost) { if (this.isOpen) this.hide(); else this.show(host); }
  show(host: GameHost) {
    this.host = host; this.isOpen = true; this.el.classList.remove('hidden');
    this.render();
    if (!this.k) requestAnimationFrame(() => this.fit()); else this.applyCam();
  }
  hide() { this.isOpen = false; this.el.classList.add('hidden'); this.tip.classList.add('hidden'); }

  private allocated() { return new Set(['start', ...this.host!.state.passives]); }

  private nodeTip(e: MouseEvent, n: PassiveNode) {
    const st = this.host!.state;
    const alloc = this.allocated();
    const free = passivePointsFree(st);
    const col = colorOf(n);
    const br = n.branch ? (n.branch2 ? ' · ' + BRANCH_NAME[n.branch] + ' / ' + BRANCH_NAME[n.branch2] : ' · ветка «' + BRANCH_NAME[n.branch] + '»') : '';
    let foot = '';
    if (n.id === 'start') foot = '';
    else if (alloc.has(n.id)) foot = canRefund(n.id, alloc) ? '<span class="tf-ok">ПКМ — вернуть очко</span>' : '<span class="tf-no">Нельзя снять: разорвёт путь</span>';
    else {
      const cost = pathTo(n.id, alloc).length;
      foot = cost <= free ? '<span class="tf-ok">ЛКМ — взять' + (cost > 1 ? ' путь: ' + cost + ' очк.' : '') + '</span>' : '<span class="tf-no">Нужно очков: ' + cost + ' (есть ' + free + ')</span>';
    }
    const lines = n.desc.split(/;\s*|\.\s+(?=[А-ЯA-Z+−])/).filter(Boolean).map((s) => '<div class="card-aff">' + esc(s.replace(/\.$/, '')) + '</div>').join('');
    this.tip.innerHTML = '<div class="card tree-card k-' + n.kind + '"><div class="card-name" style="color:' + col + '">' + esc(n.name) + '</div><div class="card-type">' + KIND_NAME[n.kind] + br + '</div>' +
      lines + (n.flavor ? '<div class="card-lore">«' + esc(n.flavor) + '»</div>' : '') + (foot ? '<div class="card-sep"></div><div class="tree-foot">' + foot + '</div>' : '') + '</div>';
    this.tip.classList.remove('hidden');
    const p = this.toUi(e);
    this.tip.style.left = Math.min(1280 - 310, p.x + 18) + 'px';
    this.tip.style.top = Math.min(720 - this.tip.offsetHeight - 8, p.y + 12) + 'px';
  }

  private setPreview(ids: string[]) {
    for (const id of this.preview) this.nodeEls.get(id)?.classList.remove('preview');
    for (const l of this.linkEls.values()) l.classList.remove('preview');
    this.preview = ids;
    if (!ids.length) return;
    const alloc = this.allocated();
    const set = new Set(ids);
    for (const id of ids) {
      this.nodeEls.get(id)?.classList.add('preview');
      for (const nb of PASSIVES.find((p) => p.id === id) ? neighborsOf(id) : []) {
        if (set.has(nb) || alloc.has(nb)) this.linkEls.get(key(id, nb))?.classList.add('preview');
      }
    }
  }

  private allocate(n: PassiveNode) {
    const st = this.host!.state;
    const path = pathTo(n.id, this.allocated());
    if (!path.length || path.length > passivePointsFree(st)) { sfx.click(); return; }
    st.passives.push(...path);
    path.forEach((id) => this.justAdded.add(id));
    sfx.levelUp();
    this.host!.applyStateChange();
    this.render();
  }

  private refund(n: PassiveNode) {
    const st = this.host!.state;
    if (!canRefund(n.id, this.allocated())) return;
    st.passives = st.passives.filter((id) => id !== n.id);
    sfx.click();
    this.host!.applyStateChange();
    this.render();
  }

  render() {
    const host = this.host!;
    const st = host.state;
    const free = passivePointsFree(st);
    this.pointsEl.innerHTML = 'Свободных очков: <b class="' + (free > 0 ? 'hl' : '') + '">' + free + '</b> из ' + passivePointsTotal(st) +
      ' <span class="tree-hint">· ЛКМ — взять путь · ПКМ — вернуть · колесо — масштаб · тянуть — обзор</span>';
    const alloc = this.allocated();
    const cam = this.cam;
    cam.innerHTML = '';
    this.nodeEls.clear(); this.linkEls.clear(); this.labels = []; this.titles = []; this.preview = [];

    // ---- defs: свечения веток, клип иконок
    const defs = el('defs', {}, cam);
    defs.innerHTML =
      '<clipPath id="tc" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>' +
      '<radialGradient id="tg-core"><stop offset="0" stop-color="#f2d24b" stop-opacity=".35"/><stop offset="1" stop-color="#f2d24b" stop-opacity="0"/></radialGradient>' +
      BRANCHES.map((b) => '<radialGradient id="tg-' + b + '"><stop offset="0" stop-color="' + BRANCH_COLOR[b] + '" stop-opacity=".16"/><stop offset=".6" stop-color="' + BRANCH_COLOR[b] + '" stop-opacity=".05"/><stop offset="1" stop-color="' + BRANCH_COLOR[b] + '" stop-opacity="0"/></radialGradient>').join('') +
      '<linearGradient id="bronze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4d58a"/><stop offset=".45" stop-color="#b08442"/><stop offset="1" stop-color="#5a3c1c"/></linearGradient>' +
      '<linearGradient id="iron" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a8780"/><stop offset="1" stop-color="#3a3834"/></linearGradient>';

    // ---- фон: ореолы веток, резные кольца, лучи
    const deco = el('g', { class: 'tree-deco' }, cam);
    el('circle', { cx: 0, cy: 0, r: 220, fill: 'url(#tg-core)' }, deco);
    for (const b of BRANCHES) {
      const a = (BRANCH_ANGLE[b] * Math.PI) / 180;
      el('circle', { cx: Math.cos(a) * 300, cy: Math.sin(a) * 300, r: 330, fill: 'url(#tg-' + b + ')' }, deco);
      el('line', { x1: Math.cos(a) * 60, y1: Math.sin(a) * 60, x2: Math.cos(a) * 560, y2: Math.sin(a) * 560, class: 'deco-ray' }, deco);
    }
    for (const [r, cls] of [[150, 'deco-ring'], [204, 'deco-ring thin'], [415, 'deco-ring dash'], [560, 'deco-ring'], [575, 'deco-ring thin']] as const) el('circle', { cx: 0, cy: 0, r, class: cls }, deco);

    // ---- связи
    const linksG = el('g', {}, cam);
    const drawn = new Set<string>();
    for (const n of PASSIVES) for (const l of n.links) {
      const kk = key(n.id, l);
      if (drawn.has(kk)) continue;
      drawn.add(kk);
      const m = PASSIVE_BY_ID[l];
      const r1 = Math.hypot(n.x, n.y), r2 = Math.hypot(m.x, m.y);
      let d = 'M' + n.x + ' ' + n.y + ' L' + m.x + ' ' + m.y;
      if (r1 > 150 && Math.abs(r1 - r2) < 40) {
        const rr = (r1 + r2) / 2;
        const sweep = (n.x * m.y - n.y * m.x) > 0 ? 1 : 0;
        d = 'M' + n.x + ' ' + n.y + ' A' + rr + ' ' + rr + ' 0 0 ' + sweep + ' ' + m.x + ' ' + m.y;
      }
      const on = alloc.has(n.id) && alloc.has(m.id);
      const half = !on && (alloc.has(n.id) || alloc.has(m.id));
      const g = el('g', { class: 'tl' + (on ? ' on' : half ? ' half' : '') }, linksG);
      el('path', { d, class: 'tl-base' }, g);
      const inner = el('path', { d, class: 'tl-in' }, g);
      if (on) inner.style.stroke = colorOf(m.kind === 'start' ? n : m);
      this.linkEls.set(kk, g);
    }

    // ---- подписи веток
    for (const b of BRANCHES) {
      // подпись стихии — точно на полюсе ветки, на оси её ключевого узла
      const a = (BRANCH_ANGLE[b] * Math.PI) / 180;
      const pr = Math.sin(a) > 0.5 ? 668 : 615; // снизу — ниже подписи ключевого узла
      const rx = Math.round(Math.cos(a) * pr), ry = Math.round(Math.sin(a) * pr);
      const g = el('g', { class: 'branch-title' }, cam);
      const img = el('image', { href: iconUrl(BRANCH_ICON[b]), class: 'branch-icon' }, g);
      const t = el('text', { class: 'branch-label', fill: BRANCH_COLOR[b] }, g);
      t.textContent = BRANCH_NAME[b];
      this.titles.push({ img, t, x: rx, y: ry, len: BRANCH_NAME[b].length });
    }

    // ---- узлы
    const nodesG = el('g', {}, cam);
    for (const n of PASSIVES) {
      const isOn = alloc.has(n.id);
      const cost = isOn ? 0 : pathTo(n.id, alloc).length;
      const adj = !isOn && cost === 1;
      const can = adj && free > 0;
      const col = colorOf(n);
      const g = el('g', { class: 'node k-' + n.kind + (isOn ? ' on' : adj ? ' adj' : ' locked') + (can ? ' can' : '') + (this.justAdded.has(n.id) ? ' pop' : ''), transform: 'translate(' + n.x + ' ' + n.y + ')' }, nodesG);
      g.style.setProperty('--c', col);
      g.style.color = col;
      const r = R[n.kind];
      el('circle', { r: r + (n.kind === 'small' ? 9 : 16), class: 'n-glow' }, g);
      if (n.kind === 'small') {
        el('circle', { r: r + 2.5, class: 'n-rim' }, g);
        el('circle', { r: r - 1, class: 'n-core' }, g);
        el('circle', { r: r * 0.42, class: 'n-dot' }, g);
      } else if (n.kind === 'notable') {
        for (let i = 0; i < 4; i++) {
          const a = i * 90 + 45;
          const ar = (a * Math.PI) / 180;
          el('rect', { x: -4, y: -4, width: 8, height: 8, transform: 'translate(' + (Math.cos(ar) * (r + 6)).toFixed(1) + ' ' + (Math.sin(ar) * (r + 6)).toFixed(1) + ') rotate(45)', class: 'n-notch' }, g);
        }
        el('circle', { r: r + 4, class: 'n-rim' }, g);
        el('image', { href: n.icon ? treeIcon(n.icon) : iconUrl('sk_staff'), x: -r + 2, y: -r + 2, width: (r - 2) * 2, height: (r - 2) * 2, 'clip-path': 'url(#tc)', class: 'n-icon', preserveAspectRatio: 'xMidYMid slice' }, g);
        el('circle', { r: r - 1, class: 'n-ring' }, g);
      } else if (n.kind === 'keystone') {
        const pts: string[] = [];
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 - Math.PI / 2; const rr = i % 2 ? r + 9 : r + 17; pts.push((Math.cos(a) * rr).toFixed(1) + ',' + (Math.sin(a) * rr).toFixed(1)); }
        el('polygon', { points: pts.join(' '), class: 'n-star' }, g);
        el('circle', { r: r + 5, class: 'n-rim' }, g);
        el('image', { href: n.icon ? treeIcon(n.icon) : iconUrl('sk_staff'), x: -r + 3, y: -r + 3, width: (r - 3) * 2, height: (r - 3) * 2, 'clip-path': 'url(#tc)', class: 'n-icon', preserveAspectRatio: 'xMidYMid slice' }, g);
        el('circle', { r: r - 2, class: 'n-ring' }, g);
      } else {
        el('circle', { r: r + 6, class: 'n-rim' }, g);
        el('image', { href: iconUrl('sk_staff'), x: -r, y: -r, width: r * 2, height: r * 2, 'clip-path': 'url(#tc)', class: 'n-icon' }, g);
        el('circle', { r: r - 1, class: 'n-ring' }, g);
      }
      if (n.kind !== 'small') {
        const t = el('text', { x: n.x, y: n.y + r + 22, class: 'node-label' + (n.kind === 'keystone' ? ' ks' : '') + (isOn ? ' on' : '') }, nodesG);
        t.textContent = n.name;
        this.labels.push({ t, y0: n.y, r: r + (n.kind === 'keystone' ? 16 : n.kind === 'notable' ? 8 : 6), size: n.kind === 'notable' ? 15 : 17 });
      }
      g.addEventListener('mouseenter', (e) => { this.nodeTip(e as MouseEvent, n); this.setPreview(isOn ? [] : pathTo(n.id, alloc)); });
      g.addEventListener('mousemove', (e) => this.nodeTip(e as MouseEvent, n));
      g.addEventListener('mouseleave', () => { this.tip.classList.add('hidden'); this.setPreview([]); });
      g.addEventListener('mouseup', (e) => {
        if (this.drag?.moved) return;
        if ((e as MouseEvent).button === 0 && !isOn) this.allocate(n);
        else if ((e as MouseEvent).button === 2 && isOn) this.refund(n);
      });
      this.nodeEls.set(n.id, g);
    }
    this.justAdded.clear();
    if (this.k) this.applyCam();

    // ---- улучшения навыков (ур. 8)
    this.upEl.innerHTML = '';
    // развилка навыков (3/5 ур.) — можно сменить бесплатно
    const fork = h('div', { class: 'up-fork' });
    for (const id of ['thunder', 'feather'] as const) {
      if (!st.choices[id]) continue;
      const cur = skillDef(st, id), other = st.alt[id] ? SKILLS[id] : SKILL_ALT[id]!;
      const b = h('button', { class: 'up-btn' }, h('b', {}, cur.name + ' → ' + other.name), h('span', {}, 'Сменить развилку навыка (бесплатно)'));
      b.addEventListener('click', () => { st.alt[id] = !st.alt[id]; sfx.click(); host.applyStateChange(); host.refreshSkills(); this.render(); });
      fork.append(b);
    }
    if (fork.childElementCount) this.upEl.append(fork);
    if (st.level < SKILL_UPGRADE_LEVEL) {
      this.upEl.append(h('div', { class: 'up-locked' }, 'Улучшения навыков откроются на ' + SKILL_UPGRADE_LEVEL + ' уровне: у каждого навыка выбор из двух вариантов, менять можно бесплатно.'));
      return;
    }
    const grid = h('div', { class: 'up-grid' });
    for (const id of SKILL_ORDER) {
      const def = skillDef(st, id);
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

function key(a: string, b: string) { return a < b ? a + '|' + b : b + '|' + a; }
function neighborsOf(id: string) {
  const n = PASSIVE_BY_ID[id];
  const out = [...n.links];
  for (const p of PASSIVES) if (p.links.includes(id)) out.push(p.id);
  return out;
}
