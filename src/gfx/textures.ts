import Phaser from 'phaser';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;


function canvas(w: number, h: number, draw: Draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  return c;
}

function add(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const c = canvas(w, h, draw);
  scene.textures.addCanvas(key, c);
  return c;
}

const radial = (g: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][]) => {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};


/** Процедурные текстуры эффектов (свет, частицы, туман, следы ударов). Спрайты существ, окружения и иконки грузятся из public/assets. */
export function createTextures(scene: Phaser.Scene) {
  // Мягкие пятна света/частиц
  add(scene, 'soft', 64, 64, (g) => radial(g, 32, 32, 32, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]));
  add(scene, 'light', 256, 256, (g) => radial(g, 128, 128, 128, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]));
  add(scene, 'spark', 8, 8, (g) => radial(g, 4, 4, 4, [[0, '#fff'], [1, 'rgba(255,255,255,0)']]));
  add(scene, 'shard', 6, 2, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 6, 2); });
  add(scene, 'shadow', 48, 20, (g) => radial(g, 24, 10, 24, [[0, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]));
  add(scene, 'ring', 64, 64, (g) => {
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.globalAlpha = 0.9;
    g.beginPath(); g.ellipse(32, 32, 28, 28, 0, 0, Math.PI * 2); g.stroke();
  });
  add(scene, 'bubble', 64, 64, (g) => {
    radial(g, 32, 32, 30, [[0, 'rgba(160,120,255,0)'], [0.75, 'rgba(160,120,255,0.18)'], [0.95, 'rgba(200,170,255,0.75)'], [1, 'rgba(200,170,255,0)']]);
  });
  add(scene, 'glowFeet', 64, 32, (g) => radial(g, 32, 16, 30, [[0, 'rgba(255,255,255,0.9)'], [0.6, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]));
  // Дуга удара посохом (120°), центр в (64,64)
  add(scene, 'slash', 128, 128, (g) => {
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      g.strokeStyle = `rgba(190,255,245,${0.08 + t * 0.5})`;
      g.lineWidth = 2 + t * 6;
      g.beginPath(); g.arc(64, 64, 44 + t * 14, -Math.PI / 3, Math.PI / 3); g.stroke();
    }
  });
  add(scene, 'slashCircle', 128, 128, (g) => {
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      g.strokeStyle = `rgba(190,255,245,${0.06 + t * 0.4})`;
      g.lineWidth = 2 + t * 5;
      g.beginPath(); g.arc(64, 64, 44 + t * 14, 0, Math.PI * 2); g.stroke();
    }
  });
  // Туман (большое мягкое облако, бесшовное)
  add(scene, 'fog', 512, 512, (g) => {
    const r = (s: number) => { const x = Math.sin(s * 12.9898) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < 70; i++) {
      const x = r(i) * 512, y = r(i + 100) * 512, rad = 40 + r(i + 200) * 110;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
        radial(g, x + ox, y + oy, rad, [[0, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]);
      }
    }
  });
  add(scene, 'vignette', 1280, 720, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.95);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.75)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });

  // === Герой: Волхв ===
  add(scene, 'feather', 34, 14, (g) => {
    radial(g, 22, 7, 12, [[0, 'rgba(255,240,180,1)'], [0.5, 'rgba(255,140,40,0.7)'], [1, 'rgba(255,80,20,0)']]);
    const gr = g.createLinearGradient(0, 7, 34, 7);
    gr.addColorStop(0, 'rgba(255,60,20,0)'); gr.addColorStop(0.5, '#ff8a2a'); gr.addColorStop(1, '#fff2b0');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 7); g.quadraticCurveTo(16, -1, 32, 7); g.quadraticCurveTo(16, 15, 0, 7); g.fill();
    g.strokeStyle = '#fff6d0'; g.lineWidth = 1; g.beginPath(); g.moveTo(4, 7); g.lineTo(32, 7); g.stroke();
  });
  add(scene, 'sprout', 20, 20, (g) => {
    radial(g, 10, 10, 10, [[0, 'rgba(200,255,150,0.9)'], [0.5, 'rgba(90,200,80,0.6)'], [1, 'rgba(40,120,40,0)']]);
    g.fillStyle = '#2f7a2a';
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.beginPath(); g.moveTo(10, 10); g.lineTo(10 + Math.cos(a) * 8, 10 + Math.sin(a) * 8); g.lineTo(10 + Math.cos(a + 0.5) * 4, 10 + Math.sin(a + 0.5) * 4); g.fill(); }
  });
  add(scene, 'jet', 26, 14, (g) => {
    radial(g, 15, 7, 11, [[0, 'rgba(220,255,255,1)'], [0.5, 'rgba(80,190,230,0.7)'], [1, 'rgba(40,120,200,0)']]);
  });

  // === Окружение ===
  // Луч добычи в духе PoE: яркое ядро, мягкий ореол, затухание вверх
  add(scene, 'beam', 48, 256, (g) => {
    for (let x = 0; x < 48; x++) {
      const d = Math.abs(x - 23.5) / 24;
      const a = Math.max(0, 1 - d) ** 2.2;
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.55, `rgba(255,255,255,${(a * 0.35).toFixed(3)})`);
      gr.addColorStop(1, `rgba(255,255,255,${(a * 0.95).toFixed(3)})`);
      g.fillStyle = gr; g.fillRect(x, 0, 1, 256);
    }
  });
  // Светлячок / пылинка
  add(scene, 'mote', 16, 16, (g) => radial(g, 8, 8, 8, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]));
}
