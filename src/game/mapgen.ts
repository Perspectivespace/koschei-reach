import type { MapDef } from '../data/zones';
import { mulberry32, type RNG } from './rng';

export interface Pt { x: number; y: number; }

export interface MapData {
  w: number;
  h: number;
  grid: Uint8Array;      // 1 — вода (непроходимо), 0 — суша
  kind: Uint8Array;      // 0 грязь, 1 мох, 2 трава
  start: Pt;
  exit: Pt;
  packs: Pt[];
  chest: Pt | null;
  dist: Int16Array;      // расстояние от старта (BFS), -1 — недостижимо
  arena: boolean;
  seed: number;
}

const idx = (m: { w: number }, x: number, y: number) => y * m.w + x;

function valueNoise(w: number, h: number, cell: number, r: RNG): Float32Array {
  const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
  const g = new Float32Array(gw * gh).map(() => r());
  const out = new Float32Array(w * h);
  const sm = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / cell, fy = y / cell;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = sm(fx - ix), ty = sm(fy - iy);
    const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
    out[y * w + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }
  return out;
}

function countWalls(grid: Uint8Array, w: number, h: number, x: number, y: number): number {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h || grid[ny * w + nx]) n++;
  }
  return n;
}

export function bfs(grid: Uint8Array, w: number, h: number, sx: number, sy: number): Int16Array {
  const dist = new Int16Array(w * h).fill(-1);
  const q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  dist[sy * w + sx] = 0; q[qt++] = sy * w + sx;
  while (qh < qt) {
    const c = q[qh++]; const cx = c % w, cy = (c / w) | 0;
    const nd = dist[c] + 1;
    const nb = [c - 1, c + 1, c - w, c + w];
    for (let k = 0; k < 4; k++) {
      const n = nb[k];
      if (k === 0 && cx === 0) continue; if (k === 1 && cx === w - 1) continue;
      if (k === 2 && cy === 0) continue; if (k === 3 && cy === h - 1) continue;
      if (grid[n] || dist[n] >= 0) continue;
      dist[n] = nd; q[qt++] = n;
    }
  }
  return dist;
}

function carveDisc(grid: Uint8Array, w: number, h: number, cx: number, cy: number, r: number) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) continue;
    if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) grid[y * w + x] = 0;
  }
}

/** Процедурная карта болота: ячеистый автомат + комнаты-поляны, соединённые гатями. */
export function generateMap(def: MapDef, seed: number, packCount: number): MapData {
  const r = mulberry32(seed);
  const w = def.size, h = def.size;
  let grid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const border = x < 2 || y < 2 || x >= w - 2 || y >= h - 2;
    grid[y * w + x] = border || r() < def.fill ? 1 : 0;
  }
  for (let it = 0; it < 4; it++) {
    const next = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = countWalls(grid, w, h, x, y);
      next[y * w + x] = n >= 5 || (it < 2 && n <= 1) ? 1 : 0;
    }
    grid = next;
  }
  // Комнаты-поляны по сетке, чтобы они расходились по карте
  const rooms: Pt[] = [];
  const cells = Math.ceil(Math.sqrt(def.rooms));
  const order: Pt[] = [];
  for (let gy = 0; gy < cells; gy++) for (let gx = 0; gx < cells; gx++) order.push({ x: gy % 2 ? cells - 1 - gx : gx, y: gy });
  for (let i = 0; i < order.length; i++) {
    const c = order[i];
    const cw = (w - 10) / cells, ch = (h - 10) / cells;
    rooms.push({ x: Math.round(5 + c.x * cw + cw * (0.3 + r() * 0.4)), y: Math.round(5 + c.y * ch + ch * (0.3 + r() * 0.4)) });
  }
  for (const rm of rooms) carveDisc(grid, w, h, rm.x, rm.y, 3 + r() * 2.5);
  for (let i = 1; i < rooms.length; i++) {
    let x = rooms[i - 1].x, y = rooms[i - 1].y;
    const tx = rooms[i].x, ty = rooms[i].y;
    let guard = 0;
    while ((Math.abs(x - tx) > 1 || Math.abs(y - ty) > 1) && guard++ < 600) {
      if (r() < 0.25) { x += r() < 0.5 ? 1 : -1; } else if (r() < 0.25) { y += r() < 0.5 ? 1 : -1; }
      else if (Math.abs(tx - x) > Math.abs(ty - y)) x += Math.sign(tx - x); else y += Math.sign(ty - y);
      x = Math.max(3, Math.min(w - 4, x)); y = Math.max(3, Math.min(h - 4, y));
      carveDisc(grid, w, h, x, y, 1.6);
    }
  }
  // Сглаживание
  {
    const next = new Uint8Array(grid);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const n = countWalls(grid, w, h, x, y);
      if (n >= 6) next[y * w + x] = 1; else if (n <= 2) next[y * w + x] = 0;
    }
    grid = next;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) grid[y * w + x] = 1;

  const start = rooms[0];
  if (grid[start.y * w + start.x]) carveDisc(grid, w, h, start.x, start.y, 3);
  const dist = bfs(grid, w, h, start.x, start.y);
  // Отрезаем недостижимые острова
  for (let i = 0; i < w * h; i++) if (dist[i] < 0) grid[i] = 1;

  let exit = start, best = -1;
  for (let i = 0; i < w * h; i++) if (dist[i] > best) { best = dist[i]; exit = { x: i % w, y: (i / w) | 0 }; }

  // Паки
  const open: Pt[] = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x;
    if (grid[i] || dist[i] < 11) continue;
    if (countWalls(grid, w, h, x, y) > 0) continue;
    open.push({ x, y });
  }
  for (let i = open.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [open[i], open[j]] = [open[j], open[i]]; }
  const packs: Pt[] = [];
  for (const spacing of [9, 7, 5]) {
    for (const p of open) {
      if (packs.length >= packCount) break;
      if (packs.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < spacing * spacing)) continue;
      packs.push(p);
    }
  }
  let chest: Pt | null = null;
  for (const p of open) {
    if (dist[p.y * w + p.x] < best * 0.4) continue;
    if (packs.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 25)) continue;
    if ((exit.x - p.x) ** 2 + (exit.y - p.y) ** 2 < 64) continue;
    chest = p; break;
  }

  const noise = valueNoise(w, h, 7, r);
  const kind = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) kind[i] = noise[i] < 0.38 ? 0 : noise[i] < 0.66 ? 1 : 2;

  return { w, h, grid, kind, start, exit, packs, chest, dist, arena: false, seed };
}

/** Круглая арена босса посреди омута. */
export function generateArena(seed: number): MapData {
  const r = mulberry32(seed);
  const w = 38, h = 38, c = 19, rad = 14;
  const grid = new Uint8Array(w * h).fill(1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.atan2(y - c, x - c);
    const rr = rad + Math.sin(a * 5 + seed) * 0.8 + Math.sin(a * 11) * 0.4;
    if ((x - c) ** 2 + (y - c) ** 2 <= rr * rr) grid[y * w + x] = 0;
  }
  const start = { x: c, y: c + 11 };
  const dist = bfs(grid, w, h, start.x, start.y);
  const noise = valueNoise(w, h, 6, r);
  const kind = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) kind[i] = noise[i] < 0.45 ? 0 : 1;
  return { w, h, grid, kind, start, exit: { x: c, y: c }, packs: [], chest: null, dist, arena: true, seed };
}

export function isWall(m: MapData, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return true;
  return m.grid[idx(m, tx, ty)] === 1;
}
