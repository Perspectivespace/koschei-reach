import type { EquipSlot, Item } from '../data/items';
import type { SkillId } from '../data/skills';
import { rollItem } from './loot';
import { PASSIVE_BY_ID } from '../data/passives';

export const INVENTORY_SIZE = 24;
const SAVE_KEY = 'koschei-reach-save-v1';

export interface GameState {
  version: 1;
  level: number;
  xp: number;
  equipment: Record<EquipSlot, Item | null>;
  inventory: (Item | null)[];
  passives: string[];          // выбранные узлы (кроме стартового)
  bonusPoints: number;         // очки за боссов
  upgrades: Partial<Record<SkillId, 0 | 1>>;
  act: number;
  mapIndex: number;            // 0..2 карты, 3 — арена босса
  tier: number;                // круг прохождения (сложность)
  bossesKilled: string[];
  kills: number;
  deaths: number;
  playTime: number;
  actCleared: boolean;
  introSeen: boolean;
  /** Выбранная альтернатива навыка (вьюга вместо грома, чур вместо пера). */
  alt: Partial<Record<SkillId, boolean>>;
  /** Развилка уже предложена. */
  choices: Partial<Record<SkillId, boolean>>;
  /** «Живая вода» — валюта кузни Сварога. */
  water: number;
  seenEnemies: string[];
  /** Пределы Нави: 0 — не начаты, иначе номер предела. */
  endless: number;
  endlessUnlocked: boolean;
  endlessBest: number;
  actTimes: number[];
  likhoAct: number[];
}

export function newState(): GameState {
  const weapon = rollItem(1, 'normal', 'weapon');
  // стартовый посох — всегда «Ясеневый посох»
  weapon.baseId = 'staff1'; weapon.name = 'Ясеневый посох'; weapon.dmg = [6, 10];
  const armor = rollItem(1, 'normal', 'armor');
  armor.baseId = 'armor1'; armor.name = 'Льняная рубаха'; armor.armor = 8;
  return {
    version: 1, level: 1, xp: 0,
    equipment: { weapon, armor, ring1: null, ring2: null },
    inventory: new Array(INVENTORY_SIZE).fill(null),
    passives: [], bonusPoints: 0, upgrades: {},
    act: 1, mapIndex: 0, tier: 0, bossesKilled: [], kills: 0, deaths: 0, playTime: 0, actCleared: false, introSeen: false,
    alt: {}, choices: {}, water: 0, seenEnemies: [], endless: 0, endlessUnlocked: false, endlessBest: 0, actTimes: [], likhoAct: [],
  };
}

export function passivePointsTotal(s: GameState) { return s.level - 1 + s.bonusPoints; }
export function passivePointsFree(s: GameState) { return passivePointsTotal(s) - s.passives.length; }

export function saveGame(s: GameState) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* приватный режим без storage — игра работает и без сохранений */ }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    if (s.version !== 1) return null;
    while (s.inventory.length < INVENTORY_SIZE) s.inventory.push(null);
    // поля этапа 4 для старых сохранений
    s.alt ??= {}; s.choices ??= {}; s.water ??= 0; s.seenEnemies ??= []; s.endless ??= 0; s.endlessUnlocked ??= false; s.endlessBest ??= 0; s.actTimes ??= []; s.likhoAct ??= [];
    // древо v3: узлы старого древа больше не существуют — очки возвращаются
    if (s.passives.some((id) => !PASSIVE_BY_ID[id])) s.passives = [];
    return s;
  } catch { return null; }
}

export function hasSave() { return loadGame() !== null; }
export function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } }

export function addToInventory(s: GameState, item: Item): boolean {
  const i = s.inventory.findIndex((x) => x === null);
  if (i < 0) return false;
  s.inventory[i] = item;
  return true;
}
