import { SKILLS, SKILL_ORDER, type SkillId } from '../data/skills';
import type { MapData } from '../game/mapgen';
import { h } from './dom';

export interface HudData {
  hp: number; maxHp: number; mana: number; maxMana: number; barrier: number;
  xp: number; xpNext: number; level: number;
  cds: Record<SkillId, number>;          // 0..1 доля оставшейся перезарядки
  cdLeft: Record<SkillId, number>;
  manaCost: Record<SkillId, number>;
  dashCharges: number; dashMax: number;
  flask: number; flaskMax: number; flaskProg: number;
  points: number;
  bloodMagic: boolean;
}

const SKILL_GLYPH: Record<SkillId, string> = {
  staff: '<svg viewBox="0 0 40 40"><path d="M8 34 L30 8" stroke="#c9a45a" stroke-width="4" stroke-linecap="round"/><circle cx="31" cy="7" r="5" fill="#7ff3e0"/><path d="M14 10 A 16 16 0 0 1 34 22" stroke="#bffff4" stroke-width="2" fill="none" opacity=".8"/></svg>',
  dash: '<svg viewBox="0 0 40 40"><path d="M6 26 Q 18 22 34 12" stroke="#9fe8ff" stroke-width="3" fill="none"/><path d="M6 32 Q 20 28 30 22" stroke="#6fc3ff" stroke-width="2" fill="none" opacity=".7"/><path d="M8 18 Q 16 16 24 10" stroke="#cdf6ff" stroke-width="2" fill="none" opacity=".6"/></svg>',
  thunder: '<svg viewBox="0 0 40 40"><path d="M22 4 L12 22 H20 L16 36 L30 16 H22 Z" fill="#fff2a0" stroke="#ffd36b" stroke-width="1.5"/></svg>',
  feather: '<svg viewBox="0 0 40 40"><path d="M8 32 Q 14 10 34 6 Q 28 24 8 32 Z" fill="#ff8a2a"/><path d="M8 32 L30 9" stroke="#fff2b0" stroke-width="1.5"/></svg>',
};

export class Hud {
  el: HTMLElement;
  private hpFill: HTMLElement; private hpText: HTMLElement; private barrierFill: HTMLElement;
  private mpFill: HTMLElement; private mpText: HTMLElement;
  private xpFill: HTMLElement; private xpText: HTMLElement;
  private slots: Record<string, { el: HTMLElement; cd: HTMLElement; txt: HTMLElement; lock: HTMLElement; badge: HTMLElement }> = {};
  private zoneEl: HTMLElement; private mapEl: HTMLElement; private clearEl: HTMLElement; private clearFill: HTMLElement;
  private toasts: HTMLElement; private banner: HTMLElement; private bossEl: HTMLElement; private bossFill: HTMLElement; private bossName: HTMLElement;
  private mm: HTMLCanvasElement; private mmCtx: CanvasRenderingContext2D;
  private mmBase: HTMLCanvasElement | null = null; private mmBaseCtx: CanvasRenderingContext2D | null = null;
  private mmMap: MapData | null = null;
  private ptsBadge: HTMLElement;
  private hurtEl: HTMLElement;
  private lastText = 0;
  onButton: (b: 'inv' | 'tree' | 'menu') => void = () => {};

  constructor(root: HTMLElement) {
    const orb = (cls: string) => {
      const fill = h('div', { class: 'orb-fill' });
      const txt = h('div', { class: 'orb-text' });
      const el = h('div', { class: 'orb ' + cls }, fill, h('div', { class: 'orb-gloss' }), txt);
      return { el, fill, txt };
    };
    const hp = orb('orb-hp');
    this.barrierFill = h('div', { class: 'orb-barrier' });
    hp.el.insertBefore(this.barrierFill, hp.el.children[1]);
    const mp = orb('orb-mp');
    this.hpFill = hp.fill; this.hpText = hp.txt; this.mpFill = mp.fill; this.mpText = mp.txt;

    const bar = h('div', { class: 'skillbar' });
    const mkSlot = (id: string, key: string, glyph: string, title: string) => {
      const cd = h('div', { class: 'slot-cd' });
      const txt = h('div', { class: 'slot-cdtxt' });
      const lock = h('div', { class: 'slot-lock' });
      const badge = h('div', { class: 'slot-badge' });
      const el = h('div', { class: 'slot', title }, h('div', { class: 'slot-icon', html: glyph }), cd, txt, lock, badge, h('div', { class: 'slot-key' }, key));
      bar.append(el);
      this.slots[id] = { el, cd, txt, lock, badge };
    };
    for (const id of SKILL_ORDER) mkSlot(id, SKILLS[id].keyHint, SKILL_GLYPH[id], SKILLS[id].name + ' — ' + SKILLS[id].desc);
    mkSlot('flask', 'R', '<svg viewBox="0 0 40 40"><path d="M16 6 H24 V14 L30 24 Q 32 34 20 34 Q 8 34 10 24 L16 14 Z" fill="#1a2a3a" stroke="#9fd" stroke-width="1.5"/><path d="M11 25 Q 20 21 29 25 Q 31 33 20 33 Q 9 33 11 25Z" fill="#4ff0c8"/></svg>', 'Живая вода — лечит 60% здоровья. Заряды копятся за убийства.');

    this.xpFill = h('div', { class: 'xp-fill' });
    this.xpText = h('div', { class: 'xp-text' });
    const xp = h('div', { class: 'xpbar' }, this.xpFill, this.xpText);

    this.zoneEl = h('div', { class: 'zone-act' });
    this.mapEl = h('div', { class: 'zone-map' });
    this.clearFill = h('div', { class: 'clear-fill' });
    this.clearEl = h('div', { class: 'clear-text' });
    const zone = h('div', { class: 'zone panel-lite' }, this.zoneEl, this.mapEl, h('div', { class: 'clear-bar' }, this.clearFill, h('div', { class: 'clear-mark' })), this.clearEl);

    this.mm = h('canvas', { class: 'minimap', width: '190', height: '190' });
    this.mmCtx = this.mm.getContext('2d')!;
    this.ptsBadge = h('span', { class: 'badge' });
    const btn = (label: string, b: 'inv' | 'tree' | 'menu', extra?: HTMLElement) => {
      const e = h('button', { class: 'hud-btn' }, label, extra ?? null);
      e.addEventListener('click', () => this.onButton(b));
      return e;
    };
    const right = h('div', { class: 'hud-right' }, this.mm,
      h('div', { class: 'hud-btns' }, btn('Персонаж · I', 'inv'), btn('Пассивки · P', 'tree', this.ptsBadge), btn('Меню · Esc', 'menu')));

    this.toasts = h('div', { class: 'toasts' });
    this.banner = h('div', { class: 'banner' });
    this.bossName = h('div', { class: 'boss-name' });
    this.bossFill = h('div', { class: 'boss-fill' });
    this.bossEl = h('div', { class: 'bossbar hidden' }, this.bossName, h('div', { class: 'boss-track' }, this.bossFill, h('div', { class: 'boss-mark', style: 'left:60%' }), h('div', { class: 'boss-mark', style: 'left:25%' })));
    this.hurtEl = h('div', { class: 'hurt' });

    this.el = h('div', { class: 'hud hidden' }, this.hurtEl, zone, right, this.bossEl, this.toasts, this.banner, hp.el, mp.el, h('div', { class: 'bottom-center' }, bar, xp));
    root.append(this.el);
  }

  show(v: boolean) { this.el.classList.toggle('hidden', !v); }

  update(d: HudData) {
    this.hpFill.style.height = `${Math.max(0, d.hp / d.maxHp) * 100}%`;
    this.mpFill.style.height = `${Math.max(0, d.mana / d.maxMana) * 100}%`;
    this.barrierFill.style.opacity = d.barrier > 0 ? String(Math.min(1, d.barrier / 40)) : '0';
    this.xpFill.style.width = `${d.xpNext === Infinity ? 100 : Math.min(100, (d.xp / d.xpNext) * 100)}%`;
    for (const id of SKILL_ORDER) {
      const s = this.slots[id], def = SKILLS[id];
      const locked = d.level < def.unlockLevel;
      s.el.classList.toggle('locked', locked);
      s.lock.textContent = locked ? `ур. ${def.unlockLevel}` : '';
      const frac = d.cds[id];
      s.cd.style.background = frac > 0 ? `conic-gradient(rgba(0,0,0,.72) ${frac * 360}deg, rgba(0,0,0,0) 0)` : 'none';
      const noRes = !locked && d.manaCost[id] > 0 && (d.bloodMagic ? d.hp <= d.manaCost[id] : d.mana < d.manaCost[id]);
      s.el.classList.toggle('nomana', noRes);
      if (id === 'dash') s.badge.textContent = d.dashMax > 1 && !locked ? String(d.dashCharges) : '';
    }
    const f = this.slots.flask;
    f.badge.textContent = String(d.flask);
    f.el.classList.toggle('nomana', d.flask <= 0);
    f.cd.style.background = d.flask < d.flaskMax ? `conic-gradient(rgba(0,0,0,0) ${d.flaskProg * 360}deg, rgba(0,0,0,.45) 0)` : 'none';
    const now = performance.now();
    if (now - this.lastText > 120) {
      this.lastText = now;
      this.hpText.textContent = `${Math.ceil(Math.max(0, d.hp))}/${d.maxHp}`;
      this.mpText.textContent = `${Math.floor(d.mana)}/${d.maxMana}`;
      this.xpText.textContent = d.xpNext === Infinity ? `Уровень ${d.level} (макс.)` : `Уровень ${d.level} · ${Math.floor(d.xp)} / ${d.xpNext} опыта`;
      for (const id of SKILL_ORDER) {
        const left = d.cdLeft[id];
        this.slots[id].txt.textContent = left > 0.95 ? left.toFixed(0) : '';
      }
      this.ptsBadge.textContent = d.points > 0 ? String(d.points) : '';
      this.ptsBadge.style.display = d.points > 0 ? 'inline-block' : 'none';
    }
  }

  setZone(act: string, map: string) { this.zoneEl.textContent = act; this.mapEl.textContent = map; }
  setClear(frac: number, portal: boolean, boss: boolean) {
    this.clearFill.style.width = `${Math.min(100, frac * 100)}%`;
    this.clearEl.textContent = boss ? 'Победи Водяника' : portal ? `Зачищено ${Math.round(frac * 100)}% · портал открыт` : `Зачищено ${Math.round(frac * 100)}% · портал с 70%`;
    this.clearEl.parentElement!.classList.toggle('boss', boss);
  }

  hurt() { this.hurtEl.classList.remove('on'); void this.hurtEl.offsetWidth; this.hurtEl.classList.add('on'); }

  toast(msg: string, kind: 'info' | 'warn' | 'good' | 'loot' = 'info') {
    const t = h('div', { class: 'toast ' + kind }, msg);
    this.toasts.append(t);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild!.remove();
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3200);
  }

  showBanner(title: string, sub: string) {
    this.banner.innerHTML = '';
    this.banner.append(h('div', { class: 'banner-sub' }, sub), h('div', { class: 'banner-title' }, title));
    this.banner.classList.remove('on'); void this.banner.offsetWidth; this.banner.classList.add('on');
  }

  boss(name: string | null, frac = 1) {
    this.bossEl.classList.toggle('hidden', !name);
    if (name) { this.bossName.textContent = name; this.bossFill.style.width = `${Math.max(0, frac) * 100}%`; }
  }

  // ===== миникарта =====
  setMinimap(m: MapData) {
    this.mmMap = m;
    this.mmBase = document.createElement('canvas');
    this.mmBase.width = m.w; this.mmBase.height = m.h;
    this.mmBaseCtx = this.mmBase.getContext('2d')!;
  }
  reveal(cells: number[]) {
    if (!this.mmBaseCtx || !this.mmMap) return;
    const m = this.mmMap, g = this.mmBaseCtx;
    for (const i of cells) {
      const x = i % m.w, y = (i / m.w) | 0;
      g.fillStyle = m.grid[i] ? 'rgba(20,70,90,0.55)' : 'rgba(150,200,190,0.55)';
      g.fillRect(x, y, 1, 1);
    }
  }
  drawMinimap(px: number, py: number, markers: { x: number; y: number; c: string; r: number }[]) {
    if (!this.mmBase || !this.mmMap) return;
    const g = this.mmCtx, W = 190, m = this.mmMap;
    const s = Math.min(W / m.w, W / m.h);
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(4,10,14,0.78)'; g.fillRect(0, 0, W, W);
    g.imageSmoothingEnabled = false;
    const ox = (W - m.w * s) / 2, oy = (W - m.h * s) / 2;
    g.drawImage(this.mmBase, ox, oy, m.w * s, m.h * s);
    for (const mk of markers) { g.fillStyle = mk.c; g.beginPath(); g.arc(ox + mk.x * s, oy + mk.y * s, mk.r, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#fff'; g.strokeStyle = '#000';
    g.beginPath(); g.arc(ox + px * s, oy + py * s, 3, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}
