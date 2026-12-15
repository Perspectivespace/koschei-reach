import { TILE } from '../data/constants';
import type { Palette } from '../data/zones';
import type { MapData } from '../game/mapgen';
import { mulberry32 } from '../game/rng';

function mk(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d')! };
}

/** Рисует всю карту в один canvas: земля с мягкими переходами, размытые берега, мерцающая вода. */
export function renderMapCanvas(m: MapData, pal: Palette): HTMLCanvasElement {
  const W = m.w * TILE, H = m.h * TILE;
  const r = mulberry32(m.seed ^ 0x9e3779b9);
  const ground = mk(W, H);
  const g = ground.g;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const k = m.kind[y * m.w + x];
    const set = k === 0 ? pal.ground : k === 1 ? pal.moss : pal.grass;
    g.fillStyle = set[Math.floor(r() * set.length)];
    g.fillRect(x * TILE, y * TILE, TILE, TILE);
  }
  const out = mk(W, H);
  const o = out.g;
  o.filter = 'blur(14px)';
  o.drawImage(ground.c, 0, 0);
  o.filter = 'none';
  // Фактура: пятна, травинки, кочки
  for (let i = 0; i < m.w * m.h * 3; i++) {
    const x = r() * W, y = r() * H;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (m.grid[ty * m.w + tx]) continue;
    const k = m.kind[ty * m.w + tx];
    const a = 0.08 + r() * 0.12;
    if (k === 2 && r() < 0.6) {
      o.strokeStyle = `rgba(120,170,110,${a + 0.08})`;
      o.lineWidth = 1;
      o.beginPath(); o.moveTo(x, y); o.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 5); o.stroke();
    } else {
      o.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(150,200,180,${a * 0.5})`;
      const s = 1 + r() * 3;
      o.beginPath(); o.ellipse(x, y, s * 1.4, s, 0, 0, Math.PI * 2); o.fill();
    }
  }
  // Маска воды
  const mask = mk(W, H);
  mask.g.fillStyle = '#fff';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!m.grid[y * m.w + x]) continue;
    // круги вместо квадратов дают «живой» берег без ступенек
    mask.g.beginPath();
    mask.g.arc((x + 0.5) * TILE + (r() - 0.5) * 6, (y + 0.5) * TILE + (r() - 0.5) * 6, TILE * (0.78 + r() * 0.12), 0, Math.PI * 2);
    mask.g.fill();
  }

  const layer = (blur: number, fill: (gg: CanvasRenderingContext2D) => void, alpha = 1) => {
    const t = mk(W, H);
    t.g.filter = `blur(${blur}px)`;
    t.g.drawImage(mask.c, 0, 0);
    t.g.filter = 'none';
    // заливка рисуется отдельно и накладывается по маске одним проходом
    const f = mk(W, H);
    fill(f.g);
    t.g.globalCompositeOperation = 'source-in';
    t.g.drawImage(f.c, 0, 0);
    o.globalAlpha = alpha;
    o.drawImage(t.c, 0, 0);
    o.globalAlpha = 1;
  };
  // мелководье (широкая мягкая кромка)
  layer(22, (gg) => { gg.fillStyle = pal.shallow; gg.fillRect(0, 0, W, H); }, 0.8);
  // глубокая вода
  layer(7, (gg) => {
    gg.fillStyle = pal.deep; gg.fillRect(0, 0, W, H);
    for (let i = 0; i < (m.w * m.h) / 18; i++) {
      const x = r() * W, y = r() * H, rad = 20 + r() * 60;
      const gr = gg.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, pal.deepGlow); gr.addColorStop(1, 'rgba(0,0,0,0)');
      gg.fillStyle = gr; gg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
  // блики и ряска на воде
  for (let i = 0; i < m.w * m.h * 0.5; i++) {
    const x = r() * W, y = r() * H;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (!m.grid[ty * m.w + tx]) continue;
    if (r() < 0.7) {
      o.strokeStyle = `rgba(140,230,220,${0.05 + r() * 0.12})`;
      o.lineWidth = 1;
      const l = 4 + r() * 10;
      o.beginPath(); o.moveTo(x, y); o.lineTo(x + l, y); o.stroke();
    } else {
      o.fillStyle = `rgba(60,110,70,${0.25 + r() * 0.3})`;
      o.beginPath(); o.ellipse(x, y, 3 + r() * 4, 2 + r() * 2, 0, 0, Math.PI * 2); o.fill();
    }
  }
  return out.c;
}
