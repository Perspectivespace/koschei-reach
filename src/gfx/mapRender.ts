import { TILE } from '../data/constants';
import type { Palette } from '../data/zones';
import type { MapData } from '../game/mapgen';
import { mulberry32 } from '../game/rng';

function mk(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d')! };
}

type TexSet = { ground: CanvasImageSource; water: CanvasImageSource };
let TEXS: Record<number, TexSet> = {};
let TEX: TexSet | null = null;
/** Бесшовные пиксель-арт текстуры земли и воды для каждого акта (грузятся в BootScene). */
export function setMapTextures(sets: Record<number, TexSet>) { TEXS = sets; }

/**
 * Рисует всю карту в один canvas: пиксельная текстура земли с оттенком зоны,
 * мокрая кромка берега, тёмная вода с бликами. Декор (деревья, камыш) — отдельными спрайтами.
 */
export function renderMapCanvas(m: MapData, pal: Palette, act = 1): HTMLCanvasElement {
  TEX = TEXS[act] ?? TEXS[1] ?? null;
  const W = m.w * TILE, H = m.h * TILE;
  const r = mulberry32(m.seed ^ 0x9e3779b9);
  const out = mk(W, H);
  const o = out.g;
  o.imageSmoothingEnabled = false;

  // 1. Земля: текстура + крупные пятна оттенков зоны (мох/трава/грязь)
  if (TEX) {
    o.fillStyle = o.createPattern(TEX.ground, 'repeat')!;
    o.fillRect(0, 0, W, H);
  } else { o.fillStyle = pal.ground[0]; o.fillRect(0, 0, W, H); }
  const tint = mk(W, H);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const k = m.kind[y * m.w + x];
    const set = k === 0 ? pal.ground : k === 1 ? pal.moss : pal.grass;
    tint.g.fillStyle = set[Math.floor(r() * set.length)];
    tint.g.fillRect(x * TILE, y * TILE, TILE, TILE);
  }
  o.save();
  o.filter = 'blur(18px)';
  o.globalCompositeOperation = 'soft-light';
  o.globalAlpha = 0.9;
  o.drawImage(tint.c, 0, 0);
  o.globalCompositeOperation = 'multiply';
  o.globalAlpha = 0.35;
  o.drawImage(tint.c, 0, 0);
  o.restore();

  // 2. Маски воды: широкая (мокрый берег) и узкая (глубина)
  const maskWide = mk(W, H), maskDeep = mk(W, H);
  maskWide.g.fillStyle = maskDeep.g.fillStyle = '#fff';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.grid[y * m.w + x] !== 1) continue;
    const cx = (x + 0.5) * TILE + (r() - 0.5) * 6, cy = (y + 0.5) * TILE + (r() - 0.5) * 6;
    maskWide.g.beginPath(); maskWide.g.arc(cx, cy, TILE * (0.86 + r() * 0.12), 0, Math.PI * 2); maskWide.g.fill();
    maskDeep.g.beginPath(); maskDeep.g.arc(cx, cy, TILE * (0.72 + r() * 0.08), 0, Math.PI * 2); maskDeep.g.fill();
  }
  const layer = (mask: HTMLCanvasElement, blur: number, fill: (gg: CanvasRenderingContext2D) => void, alpha = 1, op: GlobalCompositeOperation = 'source-over') => {
    const t = mk(W, H);
    t.g.filter = blur ? `blur(${blur}px)` : 'none';
    t.g.drawImage(mask, 0, 0);
    t.g.filter = 'none';
    const f = mk(W, H);
    f.g.imageSmoothingEnabled = false;
    fill(f.g);
    t.g.globalCompositeOperation = 'source-in';
    t.g.drawImage(f.c, 0, 0);
    o.globalAlpha = alpha;
    o.globalCompositeOperation = op;
    o.drawImage(t.c, 0, 0);
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'source-over';
  };
  // мокрая тёмная грязь у кромки
  layer(maskWide.c, 16, (gg) => { gg.fillStyle = '#0b0f0c'; gg.fillRect(0, 0, W, H); }, 0.55, 'multiply');
  // мелководье цвета зоны
  layer(maskWide.c, 6, (gg) => { gg.fillStyle = pal.shallow; gg.fillRect(0, 0, W, H); }, 0.85);
  // глубокая вода: пиксельная текстура + свечение глубины
  layer(maskDeep.c, 3, (gg) => {
    if (TEX) { gg.fillStyle = gg.createPattern(TEX.water, 'repeat')!; gg.fillRect(0, 0, W, H); }
    else { gg.fillStyle = pal.deep; gg.fillRect(0, 0, W, H); }
    gg.globalCompositeOperation = 'multiply';
    gg.fillStyle = pal.deep; gg.globalAlpha = 0.25; gg.fillRect(0, 0, W, H);
    gg.globalCompositeOperation = 'screen'; gg.globalAlpha = 1;
    for (let i = 0; i < (m.w * m.h) / 22; i++) {
      const x = r() * W, y = r() * H, rad = 30 + r() * 70;
      const gr = gg.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, pal.deepGlow); gr.addColorStop(1, 'rgba(0,0,0,0)');
      gg.fillStyle = gr; gg.globalAlpha = 0.5; gg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
  // 3. Кромка: светлая полоска пены по границе глубокой воды
  const rim = mk(W, H);
  rim.g.filter = 'blur(1.5px)'; rim.g.drawImage(maskDeep.c, 0, 0); rim.g.filter = 'none';
  rim.g.globalCompositeOperation = 'destination-out';
  rim.g.drawImage(maskDeep.c, 0, 2);
  rim.g.globalCompositeOperation = 'source-in';
  rim.g.fillStyle = 'rgba(150,215,200,0.22)'; rim.g.fillRect(0, 0, W, H);
  o.drawImage(rim.c, 0, 0);
  // 4. Блики на воде (пиксельные штрихи)
  for (let i = 0; i < m.w * m.h * 0.35; i++) {
    const x = Math.round(r() * W / 2) * 2, y = Math.round(r() * H / 2) * 2;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (m.grid[ty * m.w + tx] !== 1) continue;
    o.fillStyle = `rgba(150,225,215,${0.06 + r() * 0.14})`;
    o.fillRect(x, y, 4 + Math.round(r() * 4) * 2, 2);
  }
  return out.c;
}
