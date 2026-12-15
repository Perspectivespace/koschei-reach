import { sfx } from '../game/audio';
import { h } from './dom';

export class Screens {
  el: HTMLElement;
  active: string | null = null;
  constructor(root: HTMLElement) {
    this.el = h('div', { class: 'screen hidden' });
    root.append(this.el);
  }

  private open(name: string, ...children: (HTMLElement | null)[]) {
    this.active = name;
    this.el.className = 'screen s-' + name;
    this.el.innerHTML = '';
    for (const c of children) if (c) this.el.append(c);
  }
  hide() { this.active = null; this.el.className = 'screen hidden'; this.el.innerHTML = ''; }

  private btn(label: string, fn: () => void, cls = '') {
    const b = h('button', { class: 'btn ' + cls }, label);
    b.addEventListener('click', () => { sfx.ensure(); sfx.click(); fn(); });
    return b;
  }

  private controls() {
    return h('div', { class: 'controls', html:
      '<div><kbd>W A S D</kbd> движение</div><div><kbd>ЛКМ</kbd> удар посохом</div><div><kbd>Пробел</kbd> Шаг Ветра</div>' +
      '<div><kbd>ПКМ</kbd>/<kbd>Q</kbd> Перунов гром</div><div><kbd>E</kbd> Жар-перо</div><div><kbd>R</kbd> Живая вода</div>' +
      '<div><kbd>I</kbd> персонаж и котомка</div><div><kbd>P</kbd> древо пассивок</div><div><kbd>Esc</kbd> пауза · <kbd>M</kbd> звук</div>' });
  }

  title(o: { hasSave: boolean; onContinue: () => void; onNew: () => void }) {
    let confirmNew = false;
    const newBtn = this.btn('Новая игра', () => {
      if (o.hasSave && !confirmNew) { confirmNew = true; newBtn.textContent = 'Точно? Прогресс сотрётся'; newBtn.classList.add('danger'); return; }
      o.onNew();
    }, o.hasSave ? '' : 'primary');
    this.open('title',
      h('div', { class: 'title-wrap' },
        h('div', { class: 'title-ornament' }, '✦ ✦ ✦'),
        h('h1', { class: 'game-title' }, 'Предел Кощея'),
        h('div', { class: 'game-sub' }, "Koschei's Reach"),
        h('div', { class: 'tagline' }, 'Печати Кощея треснули. Нечисть лезет из Нави в Явь. Последний волхв выходит на тропу.'),
        h('div', { class: 'menu' }, o.hasSave ? this.btn('Продолжить', o.onContinue, 'primary') : null, newBtn),
        this.controls(),
        h('div', { class: 'build' }, 'Прототип · этап 3 · Акт I «Гнилая Топь» · прогресс сохраняется в браузере')));
  }

  intro(onGo: () => void) {
    this.open('intro', h('div', { class: 'modal story' },
      h('h2', {}, 'Гнилая Топь'),
      h('p', {}, 'Сотни лет Кощеевы печати держали нечисть за кромкой мира. Этой осенью они треснули: из болот полезли упыри, по гатям заплясали анчутки, а в омутах запели мавки.'),
      h('p', {}, 'Ты — волхв, последний хранитель обрядов. Пройди Топь, сразись с Водяником и найди, где начинается дорога к Кощею.'),
      h('p', { class: 'muted' }, 'Совет: зачисти 70% карты — откроется портал дальше. Синие враги — магические, жёлтые — редкие: опаснее, но с лучшей добычей.'),
      this.btn('В путь', onGo, 'primary')));
  }

  pause(o: { muted: boolean; onResume: () => void; onMute: () => void; onMenu: () => void }) {
    const mute = this.btn(o.muted ? 'Звук: выкл' : 'Звук: вкл', () => { o.onMute(); mute.textContent = sfx.muted ? 'Звук: выкл' : 'Звук: вкл'; });
    this.open('pause', h('div', { class: 'modal' },
      h('h2', {}, 'Пауза'),
      h('div', { class: 'menu' }, this.btn('Продолжить', o.onResume, 'primary'), mute, this.btn('Выйти в главное меню', o.onMenu)),
      this.controls()));
  }

  death(killer: string, onRespawn: () => void) {
    this.open('death', h('div', { class: 'death' },
      h('div', { class: 'death-title' }, 'Ты пал'),
      h('div', { class: 'death-sub' }, `Тебя одолел: ${killer}`),
      h('div', { class: 'muted' }, 'Предметы и уровень сохранены. Карта начнётся заново.'),
      this.btn('Воскреснуть', onRespawn, 'primary')));
  }

  victory(o: { time: string; kills: number; level: number; deaths: number; tier: number; onNext: () => void; onMenu: () => void }) {
    this.open('victory', h('div', { class: 'modal story' },
      h('div', { class: 'title-ornament' }, '✦ ✦ ✦'),
      h('h2', {}, 'Акт I пройден'),
      h('p', {}, 'Водяник ушёл на дно, и над Топью впервые за много ночей видна луна. Но тропа ведёт дальше, в чёрный бор Лихолесья, где ждёт Баба-Яга.'),
      h('div', { class: 'stats-line' }, `Время: ${o.time} · Уровень: ${o.level} · Убито: ${o.kills} · Смертей: ${o.deaths}`),
      h('p', { class: 'muted' }, 'Акты II «Лихолесье» и III «Кощеев Погост» появятся на следующем этапе разработки. Пока можно пройти Топь ещё раз: враги станут сильнее, добыча лучше.'),
      h('div', { class: 'menu' }, this.btn(`Новый круг Топи (${o.tier + 2}-й)`, o.onNext, 'primary'), this.btn('В главное меню', o.onMenu))));
  }
}
