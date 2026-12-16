import { STAT_LABEL, type Flag, type StatBlock, type StatKey } from './stats';

export type NodeKind = 'start' | 'small' | 'notable' | 'keystone';
export type Branch = 'root' | 'fire' | 'wind' | 'thunder';

export interface PassiveNode {
  id: string;
  name: string;
  kind: NodeKind;
  branch?: Branch;
  /** Второй цвет для узлов-перемычек между ветками */
  branch2?: Branch;
  desc: string;
  flavor?: string;
  icon?: string;
  stats: StatBlock;
  flags: Flag[];
  links: string[];
  x: number;
  y: number;
}

export const BRANCHES: Branch[] = ['wind', 'fire', 'thunder', 'root'];
export const BRANCH_NAME: Record<Branch, string> = { root: 'Корень', fire: 'Огонь', wind: 'Ветер', thunder: 'Гром' };
export const BRANCH_COLOR: Record<Branch, string> = { root: '#8fd16a', fire: '#ff9a3c', wind: '#6fe3ff', thunder: '#b9a6ff' };
export const BRANCH_ICON: Record<Branch, string> = { root: 'br_root', fire: 'br_fire', wind: 'sk_wind', thunder: 'br_thunder' };
/** Угол ветки на экране (по часовой стрелке): Ветер вверху, Огонь справа, Гром внизу, Корень слева */
export const BRANCH_ANGLE: Record<Branch, number> = { wind: -90, fire: 0, thunder: 90, root: 180 };

const U = 74;
interface Spec { name?: string; desc?: string; stats?: StatBlock; flags?: Flag[]; flavor?: string; icon?: string }

// Форма ветки: вход, три тропы (левая/центральная/правая) к значимым узлам, внешняя дуга и ключевой узел.
// a — вдоль оси ветки, s — поперёк (плюс — по часовой стрелке, к следующей ветке).
const SHAPE: { key: string; kind: NodeKind; a: number; s: number; links: string[] }[] = [
  { key: 'e1', kind: 'small', a: 1.25, s: 0, links: ['start'] },
  { key: 'l1', kind: 'small', a: 2.1, s: -0.85, links: ['e1'] },
  { key: 'l2', kind: 'small', a: 2.85, s: -1.55, links: ['l1'] },
  { key: 'nL', kind: 'notable', a: 3.7, s: -2.15, links: ['l2'] },
  { key: 'r1', kind: 'small', a: 2.1, s: 0.85, links: ['e1'] },
  { key: 'r2', kind: 'small', a: 2.85, s: 1.55, links: ['r1'] },
  { key: 'nR', kind: 'notable', a: 3.7, s: 2.15, links: ['r2'] },
  { key: 'm1', kind: 'small', a: 2.55, s: 0, links: ['e1'] },
  { key: 'm2', kind: 'small', a: 3.5, s: 0, links: ['m1'] },
  { key: 'nM', kind: 'notable', a: 4.5, s: 0, links: ['m2'] },
  { key: 'o1', kind: 'small', a: 4.75, s: -1.35, links: ['nL', 'nM'] },
  { key: 'o2', kind: 'small', a: 4.75, s: 1.35, links: ['nR', 'nM'] },
  { key: 'k1', kind: 'small', a: 5.5, s: 0, links: ['nM'] },
  { key: 'K', kind: 'keystone', a: 6.55, s: 0, links: ['k1'] },
];

function local(b: Branch, a: number, s: number) {
  const ang = (BRANCH_ANGLE[b] * Math.PI) / 180;
  const ax = Math.cos(ang), ay = Math.sin(ang);
  return { x: Math.round((ax * a - ay * s) * U), y: Math.round((ay * a + ax * s) * U) };
}
function polar(b: Branch, dDeg: number, r: number) {
  const ang = ((BRANCH_ANGLE[b] + dDeg) * Math.PI) / 180;
  return { x: Math.round(Math.cos(ang) * r * U), y: Math.round(Math.sin(ang) * r * U) };
}

function autoDesc(st: StatBlock): string { return Object.entries(st).map(([k, v]) => STAT_LABEL[k as StatKey](v as number)).join(', '); }

function branch(id: Branch, specs: Record<string, Spec>): PassiveNode[] {
  return SHAPE.map((sh) => {
    const sp = specs[sh.key] ?? {};
    return {
      id: id + '_' + sh.key, name: sp.name ?? '', kind: sh.kind, branch: id,
      desc: sp.desc ?? autoDesc(sp.stats ?? {}), flavor: sp.flavor, icon: sp.icon,
      stats: sp.stats ?? {}, flags: sp.flags ?? [],
      links: sh.links.map((l) => (l === 'start' ? 'start' : id + '_' + l)),
      ...local(id, sh.a, sh.s),
    };
  });
}

/** Перемычки между соседними ветками A и B (B — следующая по часовой стрелке). */
function bridge(A: Branch, B: Branch, inner: Spec, outer: { q1: Spec; Q: Spec & { kind: NodeKind }; q2: Spec; q3: Spec }): PassiveNode[] {
  const p = 'x_' + A + '_' + B + '_';
  const mk = (key: string, kind: NodeKind, sp: Spec, pos: { x: number; y: number }, links: string[]): PassiveNode => ({
    id: p + key, name: sp.name ?? '', kind, branch: A, branch2: B, flavor: sp.flavor, icon: sp.icon,
    stats: sp.stats ?? {}, flags: sp.flags ?? [], links, ...pos, desc: sp.desc ?? autoDesc(sp.stats ?? {}),
  });
  return [
    mk('i1', 'small', inner, polar(A, 45, 2.55), [A + '_r1', B + '_l1']),
    mk('q1', 'small', outer.q1, polar(A, 37, 5.05), [A + '_nR']),
    mk('Q', outer.Q.kind, outer.Q, polar(A, 45, 5.6), [p + 'q1']),
    mk('q2', 'small', outer.q2, polar(A, 53, 5.05), [p + 'Q', B + '_nL']),
    mk('q3', 'small', outer.q3, polar(A, 45, 6.75), [p + 'Q']),
  ];
}

export const PASSIVES: PassiveNode[] = [
  { id: 'start', name: 'Волхв', kind: 'start', desc: 'Начало пути. Четыре тропы — Ветер, Огонь, Гром и Корень — и перемычки между ними.', stats: {}, flags: [], links: [], x: 0, y: 0 },

  // ── ВЕТЕР: скорость, криты, рывок, уклонение
  ...branch('wind', {
    e1: { name: 'Попутный ветер', stats: { moveSpeedPct: 5 } },
    l1: { name: 'Зоркий глаз', stats: { critChance: 3 } },
    l2: { name: 'Меткий удар', stats: { critDmgPct: 15 } },
    nL: { name: 'Шаг-невидимка', icon: 'n_ghoststep', desc: 'После рывка 1,5 с: +30% урона и +20% шанса крита', flags: ['postDashDmg'], stats: { critChance: 2 }, flavor: 'Был — и нет. Только трава шелохнулась.' },
    r1: { name: 'Тугая тетива', stats: { atkSpeedPct: 6 } },
    r2: { name: 'Быстрые ноги', stats: { dashCdPct: 10 } },
    nR: { name: 'Двойной шаг', icon: 'n_doublestep', desc: 'Рывок получает второй заряд, −10% перезарядки рывка', flags: ['extraDash'], stats: { dashCdPct: 10 }, flavor: 'Ветер не ходит одной дорогой.' },
    m1: { name: 'Лёгкая поступь', stats: { moveSpeedPct: 4, evasion: 3 } },
    m2: { name: 'Увёртка', stats: { evasion: 6 } },
    nM: { name: 'Вихрь Стрибога', icon: 'n_stribog', desc: 'Каждый удар посохом выпускает воздушный серп: 50% урона оружия, пробивает 2 цели', flags: ['stribogWave'], stats: { atkSpeedPct: 6 }, flavor: 'Стрибожьи внуки свищут над болотом.' },
    o1: { name: 'Птичий глаз', stats: { critChance: 2, critDmgPct: 10 } },
    o2: { name: 'Вертлявость', stats: { atkSpeedPct: 5, moveSpeedPct: 3 } },
    k1: { name: 'Тень ветра', stats: { evasion: 6 } },
    K: { name: 'Лешей тропой', icon: 'k_leshy', desc: '+25% скорости передвижения, 20% шанса уклониться от любого удара. Броня не действует (0).', stats: { moveSpeedPct: 25, evasion: 20 }, flags: ['leshyPath'], flavor: 'Леший водит кругами — но не своих.' },
  }),

  // ── ОГОНЬ: Жар-перо, поджог, снаряды, мана
  ...branch('fire', {
    e1: { name: 'Искра', stats: { fireDmgPct: 10 } },
    l1: { name: 'Тлеющий уголь', stats: { igniteChance: 8 } },
    l2: { name: 'Сухой хворост', stats: { fireDmgPct: 12 } },
    nL: { name: 'Купальская ночь', icon: 'n_kupala', desc: 'Поджог перекидывается на соседних врагов при смерти цели; +10% шанса поджога', flags: ['igniteSpread'], stats: { igniteChance: 10 }, flavor: 'В Купальскую ночь цветёт папоротник — и горит всё.' },
    r1: { name: 'Колодец силы', stats: { maxMana: 15 } },
    r2: { name: 'Калёное остриё', stats: { pierce: 1 } },
    nR: { name: 'Палящий след', icon: 'n_burntrail', desc: 'Жар-перо оставляет за собой горящую землю (жжёт врагов 2 с); +10% огненного урона', flags: ['burnGround'], stats: { fireDmgPct: 10 }, flavor: 'Где пролетела Жар-птица — там пепел.' },
    m1: { name: 'Острое перо', stats: { projPct: 10 } },
    m2: { name: 'Широкий жар', stats: { aoePct: 8, fireDmgPct: 5 } },
    nM: { name: 'Перо Жар-птицы', icon: 'n_firefeather', desc: 'Жар-перо выпускает +1 перо, +10% урона снарядов', stats: { featherExtra: 1, projPct: 10 }, flavor: 'Одно перо освещает целую горницу.' },
    o1: { name: 'Сила пламени', stats: { spellPct: 8, fireDmgPct: 8 } },
    o2: { name: 'Бережливость', stats: { manaCostPct: 8 } },
    k1: { name: 'Огненное слово', stats: { spellPct: 12 } },
    K: { name: 'Кровь за огонь', icon: 'k_bloodfire', desc: 'Навыки тратят здоровье вместо маны. +35% урона заклинаний.', stats: { spellPct: 35 }, flags: ['bloodMagic'], flavor: 'Огонь не просит дров — он просит крови.' },
  }),

  // ── ГРОМ: Перунов гром, молнии, скорость чар, мана
  ...branch('thunder', {
    e1: { name: 'Гул в небе', stats: { lightningPct: 10 } },
    l1: { name: 'Быстрое слово', stats: { castSpeedPct: 8 } },
    l2: { name: 'Грозовая чаша', stats: { maxMana: 15 } },
    nL: { name: 'Цепь Перуна', icon: 'n_perunchain', desc: 'Перунов гром перекидывается на +2 цели (цепь, 60% урона)', stats: { thunderChains: 2 }, flavor: 'Одна молния — одна смерть? Перун щедрее.' },
    r1: { name: 'Раскат', stats: { aoePct: 8 } },
    r2: { name: 'Стрела Перуна', stats: { lightningPct: 12 } },
    nR: { name: 'Гремучая туча', icon: 'n_thundercloud', desc: 'Перунов гром оглушает на 0,8 с (боссов — короче); +10% радиуса', flags: ['thunderStun'], stats: { aoePct: 10 }, flavor: 'Туча чёрная — нечисть прячется.' },
    m1: { name: 'Небесный родник', stats: { manaRegen: 1.5 } },
    m2: { name: 'Скорый суд', stats: { castSpeedPct: 8 } },
    nM: { name: 'Громовержец', icon: 'n_thunderer', desc: '+25% урона молнией; удары посохом с шансом 15% бьют цепной молнией', flags: ['perunChain'], stats: { lightningPct: 25 }, flavor: 'Секира Перуна не знает промаха.' },
    o1: { name: 'Грозовой разряд', stats: { lightningPct: 10, aoePct: 5 } },
    o2: { name: 'Искры в ладони', stats: { manaOnHit: 2 } },
    k1: { name: 'Небесный огонь', stats: { lightningPct: 12 } },
    K: { name: 'Обет Перуна', icon: 'k_perunvow', desc: 'Перунов гром бьёт дважды (второй удар через 0,45 с, 70% урона). Все навыки стоят на 50% больше маны.', flags: ['perunVow'], flavor: 'Дал обет громовнику — держи слово.' },
  }),

  // ── КОРЕНЬ: здоровье, броня, ближний бой, вампиризм
  ...branch('root', {
    e1: { name: 'Крепкие кости', stats: { maxHp: 20 } },
    l1: { name: 'Толстая шкура', stats: { armorPct: 15 } },
    l2: { name: 'Дубовая кора', stats: { armor: 20 } },
    nL: { name: 'Дубовая кожа', icon: 'n_oakskin', desc: '−12% получаемого урона, +20% брони', stats: { dmgTakenPct: -12, armorPct: 20 }, flavor: 'Дуб в грозу стоит — и ты стой.' },
    r1: { name: 'Тяжёлая рука', stats: { meleePct: 10 } },
    r2: { name: 'Лихая сноровка', stats: { atkSpeedPct: 7 } },
    nR: { name: 'Медвежья хватка', icon: 'n_bearpaw', desc: 'Каждый третий удар посохом оглушает на 0,4 с; +15% урона ближнего боя', flags: ['staffStun3'], stats: { meleePct: 15 }, flavor: 'Хозяин леса бьёт один раз.' },
    m1: { name: 'Живица', stats: { hpRegen: 1.2 } },
    m2: { name: 'Сила земли', stats: { maxHpPct: 8 } },
    nM: { name: 'Стоять насмерть', icon: 'n_standfast', desc: 'Раз в 30 с смертельный удар оставляет 1 здоровья; +20 здоровья', flags: ['unyielding'], stats: { maxHp: 20 }, flavor: 'Мёртвым — в Навь. Живым — стоять.' },
    o1: { name: 'Кровопийца', stats: { leech: 0.6 } },
    o2: { name: 'Добыча', stats: { lifeOnKill: 3 } },
    k1: { name: 'Корни глубоко', stats: { maxHpPct: 10 } },
    K: { name: 'Кощеева кровь', icon: 'k_koschei', desc: '+40% к максимуму здоровья, 2% урона похищается как здоровье. Регенерация здоровья и фляги не действуют.', stats: { maxHpPct: 40, leech: 2 }, flags: ['koscheiBlood'], flavor: 'Смерть его — на конце иглы. А иглы у тебя нет.' },
  }),

  // ── ПЕРЕМЫЧКИ (внутреннее кольцо — дешёвые гибриды, внешнее — значимые и ключевые узлы)
  ...bridge('wind', 'fire',
    { name: 'Перекрёсток ветра и огня', stats: { critChance: 3, fireDmgPct: 8 } },
    { q1: { name: 'Острый взгляд', stats: { critDmgPct: 12 } },
      Q: { kind: 'notable', name: 'Глаз Гамаюна', icon: 'n_gamayun', desc: 'Критические удары всегда поджигают; +3% шанса крита', flags: ['critIgnite'], stats: { critChance: 3 }, flavor: 'Птица вещая видит, где тонко.' },
      q2: { name: 'Жаркий ветер', stats: { fireDmgPct: 10 } },
      q3: { name: 'Клад у дороги', stats: { itemFind: 12 } } }),
  ...bridge('fire', 'thunder',
    { name: 'Перекрёсток огня и грома', stats: { spellPct: 8, maxMana: 10 } },
    { q1: { name: 'Горн разгорается', stats: { fireDmgPct: 10 } },
      Q: { kind: 'keystone', name: 'Сварожий горн', icon: 'k_svarog', desc: 'Шанс поджога удвоен, горящие враги получают +25% урона. Вы не наносите критических ударов.', flags: ['svarog'], flavor: 'Сварог куёт без промаха — и без удачи.' },
      q2: { name: 'Небесный жар', stats: { lightningPct: 10 } },
      q3: { name: 'Наука волхвов', stats: { xpPct: 10 } } }),
  ...bridge('thunder', 'root',
    { name: 'Перекрёсток грома и корня', stats: { maxHp: 15, lightningPct: 6 } },
    { q1: { name: 'Громовой камень', stats: { lightningPct: 10 } },
      Q: { kind: 'keystone', name: 'Чуров круг', icon: 'k_chur', desc: 'Каждые 9 с рядом встаёт идол-чур: 7 с бьёт молнией ближайших врагов (80% урона оружия). Удар посохом −30% урона.', flags: ['chur'], flavor: 'Чур меня! — и идол отвечает громом.' },
      q2: { name: 'Корень и камень', stats: { armorPct: 12, maxHp: 10 } },
      q3: { name: 'Курганное золото', stats: { itemFind: 12 } } }),
  ...bridge('root', 'wind',
    { name: 'Перекрёсток корня и ветра', stats: { armorPct: 10, evasion: 4 } },
    { q1: { name: 'Волчий нюх', stats: { meleePct: 10 } },
      Q: { kind: 'notable', name: 'Серый волк', icon: 'n_wolf', desc: 'После убийства 3 с: +20% скорости атаки и передвижения; +3 здоровья за убийство', flags: ['wolfFrenzy'], stats: { lifeOnKill: 3 }, flavor: 'Серый волк служит тому, кто его накормил.' },
      q2: { name: 'Лесная тропка', stats: { moveSpeedPct: 5 } },
      q3: { name: 'Опыт странника', stats: { xpPct: 8 } } }),
];

// Короткие описания малых узлов собираются из характеристик (в UI) — здесь только данные.
export const PASSIVE_BY_ID: Record<string, PassiveNode> = Object.fromEntries(PASSIVES.map((p) => [p.id, p]));

// Соседи (связи двусторонние)
export const PASSIVE_NEIGHBORS: Record<string, string[]> = (() => {
  const m: Record<string, string[]> = {};
  for (const p of PASSIVES) m[p.id] = m[p.id] ?? [];
  for (const p of PASSIVES) for (const l of p.links) { m[p.id].push(l); m[l].push(p.id); }
  return m;
})();

/** Кратчайший путь от уже взятых узлов до цели (BFS), без уже взятых. */
export function pathTo(target: string, allocated: Set<string>): string[] {
  if (allocated.has(target)) return [];
  const prev = new Map<string, string | null>();
  const q: string[] = [];
  for (const a of allocated) { prev.set(a, null); q.push(a); }
  while (q.length) {
    const c = q.shift()!;
    if (c === target) break;
    for (const n of PASSIVE_NEIGHBORS[c]) if (!prev.has(n)) { prev.set(n, c); q.push(n); }
  }
  if (!prev.has(target)) return [];
  const path: string[] = [];
  let c: string | null = target;
  while (c && !allocated.has(c)) { path.unshift(c); c = prev.get(c) ?? null; }
  return path;
}

/** Можно ли снять узел: все остальные взятые узлы остаются связаны со стартом. */
export function canRefund(id: string, allocated: Set<string>): boolean {
  if (id === 'start' || !allocated.has(id)) return false;
  const rest = new Set(allocated); rest.delete(id);
  const seen = new Set(['start']); const q = ['start'];
  while (q.length) { const c = q.shift()!; for (const n of PASSIVE_NEIGHBORS[c]) if (rest.has(n) && !seen.has(n)) { seen.add(n); q.push(n); } }
  return seen.size === rest.size;
}
