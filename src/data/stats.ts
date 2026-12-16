// Все характеристики героя. Предметы, пассивки и навыки ссылаются на эти ключи.
export type StatKey =
  | 'maxHp' | 'maxHpPct' | 'maxMana' | 'hpRegen' | 'manaRegen'
  | 'armor' | 'armorPct' | 'moveSpeedPct'
  | 'dmgPct' | 'meleePct' | 'spellPct' | 'projPct' | 'fireDmgPct'
  | 'critChance' | 'critDmgPct' | 'atkSpeedPct' | 'igniteChance' | 'aoePct' | 'pierce'
  | 'dashCdPct' | 'evadeProj' | 'poisonRes' | 'resist' | 'dmgTakenPct'
  | 'fireFlat' | 'manaOnHit' | 'leech' | 'xpPct' | 'itemFind' | 'stunChance' | 'missChance'
  | 'lightningPct' | 'castSpeedPct' | 'evasion' | 'manaCostPct' | 'featherExtra' | 'thunderChains' | 'lifeOnKill';

// Особые эффекты (значимые/ключевые пассивки, уникальные предметы, улучшения навыков)
export type Flag =
  | 'staffStun3' | 'unyielding' | 'igniteSpread' | 'bloodMagic' | 'postDashDmg'
  | 'extraDash' | 'dashSlowTrail' | 'koscheiNeedle' | 'perunChain' | 'bereginaBarrier'
  | 'staffCircle' | 'thunderChain' | 'thunderRadius' | 'featherPierce' | 'featherFan'
  | 'stribogWave' | 'burnGround' | 'thunderStun' | 'perunVow' | 'koscheiBlood' | 'leshyPath' | 'svarog' | 'chur' | 'critIgnite' | 'wolfFrenzy'
  | 'runeIce' | 'runeFire' | 'runeThunder' | 'yagaBroom' | 'kladenets';

export type StatBlock = Partial<Record<StatKey, number>>;

const n = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
const sg = (v: number) => (v >= 0 ? '+' : '−') + n(Math.abs(v));

export const STAT_LABEL: Record<StatKey, (v: number) => string> = {
  maxHp: (v) => `${sg(v)} к здоровью`,
  maxHpPct: (v) => `${sg(v)}% к максимуму здоровья`,
  maxMana: (v) => `${sg(v)} к мане`,
  hpRegen: (v) => `${sg(v)} здоровья в секунду`,
  manaRegen: (v) => `${sg(v)} маны в секунду`,
  armor: (v) => `${sg(v)} к броне`,
  armorPct: (v) => `${sg(v)}% к броне`,
  moveSpeedPct: (v) => `${sg(v)}% к скорости передвижения`,
  dmgPct: (v) => `${sg(v)}% к урону`,
  meleePct: (v) => `${sg(v)}% к урону ближнего боя`,
  spellPct: (v) => `${sg(v)}% к урону заклинаний`,
  projPct: (v) => `${sg(v)}% к урону снарядов`,
  fireDmgPct: (v) => `${sg(v)}% к огненному урону`,
  critChance: (v) => `${sg(v)}% к шансу крита`,
  critDmgPct: (v) => `${sg(v)}% к урону крита`,
  atkSpeedPct: (v) => `${sg(v)}% к скорости атаки`,
  igniteChance: (v) => `${sg(v)}% к шансу поджога`,
  aoePct: (v) => `${sg(v)}% к радиусу областей`,
  pierce: (v) => `Снаряды пробивают ${sg(v)} цели`,
  dashCdPct: (v) => `${sg(-v)}% к перезарядке рывка`,
  evadeProj: (v) => `${sg(v)}% к шансу уклониться от снарядов`,
  poisonRes: (v) => `${sg(v)}% к сопротивлению яду`,
  resist: (v) => `${sg(v)}% к сопротивлению стихиям`,
  dmgTakenPct: (v) => `${sg(v)}% получаемого урона`,
  fireFlat: (v) => `${sg(v)} огненного урона к ударам`,
  manaOnHit: (v) => `${sg(v)} маны за удар`,
  leech: (v) => `${n(v)}% урона похищается как здоровье`,
  xpPct: (v) => `${sg(v)}% к получаемому опыту`,
  itemFind: (v) => `${sg(v)}% к шансу выпадения предметов`,
  stunChance: (v) => `${sg(v)}% к шансу оглушить`,
  missChance: (v) => `Враги промахиваются на ${n(v)}% чаще`,
  lightningPct: (v) => `${sg(v)}% к урону молнией`,
  castSpeedPct: (v) => `${sg(v)}% к скорости чар`,
  evasion: (v) => `${sg(v)}% к шансу уклониться от удара`,
  manaCostPct: (v) => `${sg(-v)}% к стоимости навыков`,
  featherExtra: (v) => `Жар-перо: ${sg(v)} перо`,
  thunderChains: (v) => `Гром перекидывается на ${sg(v)} цели`,
  lifeOnKill: (v) => `${sg(v)} здоровья за убийство`,
};

// Короткие названия для сравнения предметов
export const STAT_SHORT: Record<StatKey, string> = {
  maxHp: 'Здоровье', maxHpPct: 'Здоровье %', maxMana: 'Мана', hpRegen: 'Реген. здоровья', manaRegen: 'Реген. маны',
  armor: 'Броня', armorPct: 'Броня %', moveSpeedPct: 'Скорость', dmgPct: 'Урон %', meleePct: 'Ближний бой %',
  spellPct: 'Заклинания %', projPct: 'Снаряды %', fireDmgPct: 'Огонь %', critChance: 'Шанс крита', critDmgPct: 'Урон крита',
  atkSpeedPct: 'Скорость атаки', igniteChance: 'Шанс поджога', aoePct: 'Радиус', pierce: 'Пробитие', dashCdPct: 'Перезарядка рывка',
  evadeProj: 'Уклонение', poisonRes: 'Сопр. яду', resist: 'Сопр. стихиям', dmgTakenPct: 'Получаемый урон', fireFlat: 'Огн. урон',
  manaOnHit: 'Мана за удар', leech: 'Вампиризм', xpPct: 'Опыт', itemFind: 'Находка предметов', stunChance: 'Оглушение', missChance: 'Промахи врагов',
  lightningPct: 'Молния %', castSpeedPct: 'Скорость чар', evasion: 'Уклонение от ударов', manaCostPct: 'Экономия маны', featherExtra: 'Доп. перья', thunderChains: 'Цепи грома', lifeOnKill: 'Здоровье за убийство',
};

// Чем меньше, тем лучше
export const LOWER_IS_BETTER: Partial<Record<StatKey, true>> = { dmgTakenPct: true };
