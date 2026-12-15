import type { Flag, StatBlock } from './stats';

export type NodeKind = 'start' | 'small' | 'notable' | 'keystone';
export type Branch = 'root' | 'fire' | 'wind';

export interface PassiveNode {
  id: string;
  name: string;
  kind: NodeKind;
  branch?: Branch;
  desc: string;
  stats: StatBlock;
  flags: Flag[];
  links: string[];
  x: number;
  y: number;
}

export const BRANCH_NAME: Record<Branch, string> = { root: 'Корень', fire: 'Огонь', wind: 'Ветер' };
export const BRANCH_COLOR: Record<Branch, string> = { root: '#8fd16a', fire: '#ff9a3c', wind: '#6fe3ff' };

interface Spec { name: string; desc: string; stats?: StatBlock; flags?: Flag[] }

// Форма ветки: 6 малых, 2 значимых, 1 ключевой (9 узлов). Координаты: вдоль ветки / поперёк.
const SHAPE: { key: string; kind: NodeKind; a: number; s: number; links: string[] }[] = [
  { key: 's1', kind: 'small', a: 1.1, s: 0, links: ['start'] },
  { key: 's2', kind: 'small', a: 2.0, s: -0.9, links: ['s1'] },
  { key: 's3', kind: 'small', a: 2.0, s: 0.9, links: ['s1'] },
  { key: 'n1', kind: 'notable', a: 3.0, s: -1.35, links: ['s2'] },
  { key: 's4', kind: 'small', a: 3.0, s: 1.35, links: ['s3'] },
  { key: 'n2', kind: 'notable', a: 4.0, s: 1.25, links: ['s4'] },
  { key: 's5', kind: 'small', a: 4.0, s: -1.1, links: ['n1'] },
  { key: 's6', kind: 'small', a: 4.8, s: 0, links: ['s5', 'n2'] },
  { key: 'k', kind: 'keystone', a: 5.8, s: 0, links: ['s6'] },
];

function branch(id: Branch, angleDeg: number, specs: Record<string, Spec>): PassiveNode[] {
  const ang = (angleDeg * Math.PI) / 180;
  const ax = Math.cos(ang), ay = Math.sin(ang);
  const px = -ay, py = ax;
  const U = 62;
  return SHAPE.map((sh) => {
    const sp = specs[sh.key];
    return {
      id: `${id}_${sh.key}`,
      name: sp.name,
      kind: sh.kind,
      branch: id,
      desc: sp.desc,
      stats: sp.stats ?? {},
      flags: sp.flags ?? [],
      links: sh.links.map((l) => (l === 'start' ? 'start' : `${id}_${l}`)),
      x: Math.round((ax * sh.a + px * sh.s) * U),
      y: Math.round((ay * sh.a + py * sh.s) * U),
    };
  });
}

export const PASSIVES: PassiveNode[] = [
  { id: 'start', name: 'Волхв', kind: 'start', desc: 'Начало пути. От него расходятся три ветки.', stats: {}, flags: [], links: [], x: 0, y: 0 },
  ...branch('root', 150, {
    s1: { name: 'Крепкие кости', desc: '+25 здоровья', stats: { maxHp: 25 } },
    s2: { name: 'Тяжёлая рука', desc: '+8% урона ближнего боя', stats: { meleePct: 8 } },
    s3: { name: 'Толстая шкура', desc: '+15% брони', stats: { armorPct: 15 } },
    n1: { name: 'Медвежья хватка', desc: 'Каждый третий удар посохом оглушает на 0,4 с', flags: ['staffStun3'] },
    s4: { name: 'Живица', desc: '+1 здоровья в секунду', stats: { hpRegen: 1 } },
    n2: { name: 'Дубовая кожа', desc: '−15% получаемого урона, −5% скорости', stats: { dmgTakenPct: -15, moveSpeedPct: -5 } },
    s5: { name: 'Лихая сноровка', desc: '+10% скорости ближних ударов', stats: { atkSpeedPct: 10 } },
    s6: { name: 'Заговор от яда', desc: '+15% сопротивления яду', stats: { poisonRes: 15 } },
    k: { name: 'Стоять насмерть', desc: 'Раз в 30 с смертельный удар оставляет 1 здоровья', flags: ['unyielding'] },
  }),
  ...branch('fire', 30, {
    s1: { name: 'Искра', desc: '+10% урона заклинаний', stats: { spellPct: 10 } },
    s2: { name: 'Колодец силы', desc: '+15 маны', stats: { maxMana: 15 } },
    s3: { name: 'Острое перо', desc: '+10% урона снарядов', stats: { projPct: 10 } },
    n1: { name: 'Крыло Жар-птицы', desc: 'Снаряды пробивают на 2 цели больше', stats: { pierce: 2 } },
    s4: { name: 'Тлеющий уголь', desc: '+10% шанс поджога', stats: { igniteChance: 10 } },
    n2: { name: 'Купальская ночь', desc: 'Поджог перекидывается на соседних врагов', flags: ['igniteSpread'] },
    s5: { name: 'Тихий родник', desc: '+1 маны в секунду', stats: { manaRegen: 1 } },
    s6: { name: 'Широкий замах', desc: '+8% радиус областей', stats: { aoePct: 8 } },
    k: { name: 'Кровь за огонь', desc: 'Навыки тратят здоровье вместо маны, +25% урона заклинаний', stats: { spellPct: 25 }, flags: ['bloodMagic'] },
  }),
  ...branch('wind', -90, {
    s1: { name: 'Лёгкая поступь', desc: '+6% скорости передвижения', stats: { moveSpeedPct: 6 } },
    s2: { name: 'Зоркий глаз', desc: '+5% шанс крита', stats: { critChance: 5 } },
    s3: { name: 'Быстрые ноги', desc: '−10% перезарядки рывка', stats: { dashCdPct: 10 } },
    n1: { name: 'Шаг-невидимка', desc: 'После рывка 1 с +30% урона', flags: ['postDashDmg'] },
    s4: { name: 'Тугая тетива', desc: '+10% скорости всех атак', stats: { atkSpeedPct: 10 } },
    n2: { name: 'Двойной шаг', desc: 'Рывок получает второй заряд', flags: ['extraDash'] },
    s5: { name: 'Меткий удар', desc: '+15% урона крита', stats: { critDmgPct: 15 } },
    s6: { name: 'Увёртка', desc: '+8% шанс уклониться от снарядов', stats: { evadeProj: 8 } },
    k: { name: 'Лешей тропой', desc: '+25% скорости передвижения, −30% брони', stats: { moveSpeedPct: 25, armorPct: -30 } },
  }),
];

export const PASSIVE_BY_ID: Record<string, PassiveNode> = Object.fromEntries(PASSIVES.map((p) => [p.id, p]));

// Соседи (связи двусторонние)
export const PASSIVE_NEIGHBORS: Record<string, string[]> = (() => {
  const m: Record<string, string[]> = {};
  for (const p of PASSIVES) m[p.id] = m[p.id] ?? [];
  for (const p of PASSIVES) for (const l of p.links) { m[p.id].push(l); m[l].push(p.id); }
  return m;
})();
