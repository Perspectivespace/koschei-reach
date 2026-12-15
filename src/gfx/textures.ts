import Phaser from 'phaser';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export const ICON_URLS: Record<string, string> = {};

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

function eye(g: CanvasRenderingContext2D, x: number, y: number, color: string, r = 1.6) {
  g.save();
  g.shadowColor = color; g.shadowBlur = 6;
  g.fillStyle = color;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** Вся графика рисуется кодом — внешних ассетов нет. */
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
  add(scene, 'volkhv', 48, 64, (g) => {
    // посох
    g.strokeStyle = '#5a3d22'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(37, 60); g.lineTo(40, 10); g.stroke();
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(38, 58); g.lineTo(41, 12); g.stroke();
    radial(g, 40, 9, 9, [[0, 'rgba(200,255,250,1)'], [0.4, 'rgba(127,243,224,0.8)'], [1, 'rgba(127,243,224,0)']]);
    // плащ
    const robe = g.createLinearGradient(10, 20, 34, 62);
    robe.addColorStop(0, '#3b4466'); robe.addColorStop(1, '#1c2033');
    g.fillStyle = robe;
    g.beginPath(); g.moveTo(24, 16); g.quadraticCurveTo(36, 30, 36, 60); g.lineTo(10, 60); g.quadraticCurveTo(10, 32, 24, 16); g.fill();
    // пояс и вышивка
    g.fillStyle = '#7a2a2a'; g.fillRect(14, 40, 20, 3);
    g.fillStyle = '#c9a85a'; for (let i = 0; i < 5; i++) g.fillRect(15 + i * 4, 55, 2, 2);
    // капюшон
    g.fillStyle = '#262b42';
    g.beginPath(); g.moveTo(24, 6); g.quadraticCurveTo(34, 12, 32, 26); g.lineTo(16, 26); g.quadraticCurveTo(14, 12, 24, 6); g.fill();
    g.fillStyle = '#0c0e18';
    g.beginPath(); g.ellipse(24, 20, 6, 6.5, 0, 0, Math.PI * 2); g.fill();
    // борода
    g.fillStyle = '#d9dde0';
    g.beginPath(); g.moveTo(19, 22); g.lineTo(29, 22); g.lineTo(24, 36); g.fill();
    eye(g, 22, 18, '#9ffff0', 1.2); eye(g, 26, 18, '#9ffff0', 1.2);
    // рука на посохе
    g.fillStyle = '#c7a98a'; g.beginPath(); g.arc(38, 36, 2.5, 0, Math.PI * 2); g.fill();
  });

  // === Упырь: сгорбленный, бледно-зелёный ===
  add(scene, 'upyr', 40, 44, (g) => {
    const body = g.createLinearGradient(8, 10, 32, 42);
    body.addColorStop(0, '#9fb59a'); body.addColorStop(1, '#4c5e4c');
    g.fillStyle = body;
    g.beginPath(); g.moveTo(12, 42); g.quadraticCurveTo(6, 22, 18, 14); g.quadraticCurveTo(32, 10, 32, 26); g.lineTo(30, 42); g.fill();
    g.fillStyle = '#3a2f2a'; g.fillRect(12, 32, 19, 10); // лохмотья
    g.fillStyle = '#2a221e'; for (let i = 0; i < 5; i++) g.fillRect(12 + i * 4, 40, 3, 4);
    // голова
    g.fillStyle = '#a9bfa2';
    g.beginPath(); g.ellipse(25, 13, 7, 7.5, 0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1a1a1a'; g.fillRect(22, 17, 7, 2);
    eye(g, 23, 12, '#ff3b3b'); eye(g, 28, 12, '#ff3b3b');
    // когти
    g.strokeStyle = '#e8e3d0'; g.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(33, 28 + i * 2); g.lineTo(38, 30 + i * 2.5); g.stroke(); }
    g.fillStyle = '#8fa58a'; g.beginPath(); g.ellipse(32, 28, 3, 4, 0, 0, Math.PI * 2); g.fill();
  });

  // === Анчутка: мелкий бес ===
  add(scene, 'anchutka', 30, 32, (g) => {
    g.strokeStyle = '#3a0d0d'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(8, 24); g.quadraticCurveTo(0, 22, 3, 14); g.stroke(); // хвост
    const b = g.createRadialGradient(15, 18, 2, 15, 18, 12);
    b.addColorStop(0, '#d9452e'); b.addColorStop(1, '#5a1210');
    g.fillStyle = b;
    g.beginPath(); g.ellipse(15, 20, 9, 9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a0808';
    g.beginPath(); g.moveTo(9, 13); g.lineTo(7, 3); g.lineTo(12, 11); g.fill();
    g.beginPath(); g.moveTo(21, 13); g.lineTo(23, 3); g.lineTo(18, 11); g.fill();
    eye(g, 12, 18, '#ffe14a', 1.8); eye(g, 18, 18, '#ffe14a', 1.8);
    g.fillStyle = '#1a0505'; g.beginPath(); g.arc(15, 23, 3, 0, Math.PI); g.fill();
    g.fillStyle = '#5a1210'; g.fillRect(10, 27, 3, 5); g.fillRect(17, 27, 3, 5);
  });

  // === Кикимора: тонкая, с длинными волосами-тиной ===
  add(scene, 'kikimora', 36, 50, (g) => {
    // волосы-тина
    g.fillStyle = '#1f3d2a';
    g.beginPath(); g.moveTo(18, 4); g.quadraticCurveTo(32, 8, 30, 44); g.lineTo(6, 44); g.quadraticCurveTo(4, 8, 18, 4); g.fill();
    g.strokeStyle = '#2f5a3a'; g.lineWidth = 1;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(8 + i * 3.4, 10); g.quadraticCurveTo(7 + i * 3.6, 30, 8 + i * 3.4, 46); g.stroke(); }
    // лицо
    g.fillStyle = '#c4c9b0';
    g.beginPath(); g.ellipse(18, 15, 5, 6.5, 0, 0, Math.PI * 2); g.fill();
    eye(g, 16, 14, '#b6ff5a', 1.4); eye(g, 20.5, 14, '#b6ff5a', 1.4);
    g.fillStyle = '#2a2a1a'; g.fillRect(16, 19, 5, 1.5);
    // длинные руки
    g.strokeStyle = '#a7ad95'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(9, 22); g.quadraticCurveTo(1, 30, 3, 40); g.stroke();
    g.beginPath(); g.moveTo(27, 22); g.quadraticCurveTo(35, 30, 33, 40); g.stroke();
    g.strokeStyle = '#e8e3d0'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(3, 40); g.lineTo(1, 44); g.moveTo(33, 40); g.lineTo(35, 44); g.stroke();
  });

  // === Мавка: бледная, полупрозрачная, с венком ===
  add(scene, 'mavka', 36, 52, (g) => {
    const dress = g.createLinearGradient(0, 18, 0, 52);
    dress.addColorStop(0, 'rgba(210,240,240,0.95)'); dress.addColorStop(1, 'rgba(120,200,210,0)');
    g.fillStyle = dress;
    g.beginPath(); g.moveTo(18, 16); g.quadraticCurveTo(30, 24, 31, 52); g.lineTo(5, 52); g.quadraticCurveTo(6, 24, 18, 16); g.fill();
    g.fillStyle = '#28313a';
    g.beginPath(); g.ellipse(18, 14, 8, 9, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(10, 14, 3, 20); g.fillRect(23, 14, 3, 20);
    g.fillStyle = '#e9f4f2';
    g.beginPath(); g.ellipse(18, 15, 5, 6, 0, 0, Math.PI * 2); g.fill();
    eye(g, 16, 15, '#5ff0ff', 1.3); eye(g, 20, 15, '#5ff0ff', 1.3);
    // венок
    const cols = ['#ff7aa8', '#ffd36b', '#ffffff', '#a07aff'];
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      g.fillStyle = cols[i % 4];
      g.beginPath(); g.arc(18 + Math.cos(a) * 8, 10 + Math.sin(a) * 4, 1.8, 0, Math.PI * 2); g.fill();
    }
    radial(g, 18, 30, 16, [[0, 'rgba(120,255,240,0.18)'], [1, 'rgba(120,255,240,0)']]);
  });

  // === Водяник: босс Акта I ===
  add(scene, 'vodyanik', 150, 140, (g) => {
    radial(g, 75, 80, 70, [[0, 'rgba(60,220,200,0.18)'], [1, 'rgba(60,220,200,0)']]);
    const body = g.createRadialGradient(70, 70, 10, 75, 85, 62);
    body.addColorStop(0, '#5f9c86'); body.addColorStop(0.7, '#2c5a52'); body.addColorStop(1, '#173430');
    g.fillStyle = body;
    g.beginPath(); g.ellipse(75, 86, 56, 46, 0, 0, Math.PI * 2); g.fill();
    // пятна
    g.fillStyle = 'rgba(20,50,40,0.6)';
    for (const [x, y, r] of [[48, 78, 6], [100, 92, 8], [62, 110, 5], [95, 70, 4], [84, 112, 6]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    // руки-лапы
    g.fillStyle = '#2f6156';
    g.beginPath(); g.ellipse(22, 104, 16, 10, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(128, 104, 16, 10, 0.5, 0, Math.PI * 2); g.fill();
    // рот
    g.fillStyle = '#0b1513';
    g.beginPath(); g.ellipse(75, 88, 30, 9, 0, 0, Math.PI); g.fill();
    g.fillStyle = '#d8d2b0';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(52 + i * 9, 88); g.lineTo(56 + i * 9, 96); g.lineTo(60 + i * 9, 88); g.fill(); }
    // борода из тины
    g.strokeStyle = '#2f6a3a'; g.lineWidth = 3;
    for (let i = 0; i < 11; i++) { g.beginPath(); g.moveTo(48 + i * 5.4, 98); g.quadraticCurveTo(44 + i * 6, 116, 50 + i * 5.2, 134); g.stroke(); }
    // глаза
    g.fillStyle = '#e8f080';
    g.beginPath(); g.ellipse(56, 62, 10, 8, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(94, 62, 10, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1a1a08'; g.fillRect(54, 56, 4, 12); g.fillRect(92, 56, 4, 12);
    // корона из камыша
    for (let i = 0; i < 9; i++) {
      const x = 42 + i * 8.5, hgt = 22 + Math.abs(4 - i) * -2 + 12;
      g.strokeStyle = '#6b7a3a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, 50); g.lineTo(x + (i - 4) * 1.5, 50 - hgt); g.stroke();
      g.fillStyle = '#4a2a1a'; g.beginPath(); g.ellipse(x + (i - 4) * 1.5, 50 - hgt, 2.5, 6, 0, 0, Math.PI * 2); g.fill();
    }
  });

  // === Снаряды ===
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
  add(scene, 'tree', 70, 96, (g) => {
    g.strokeStyle = '#0d0f12'; g.lineCap = 'round';
    g.lineWidth = 8; g.beginPath(); g.moveTo(35, 96); g.quadraticCurveTo(30, 60, 36, 30); g.stroke();
    g.lineWidth = 4;
    const br: [number, number, number, number][] = [[35, 55, 10, 35], [34, 45, 60, 22], [36, 32, 22, 8], [36, 30, 50, 4], [33, 68, 8, 60]];
    for (const [a, b, c, d] of br) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2, b - 12, c, d); g.stroke(); }
    g.lineWidth = 2;
    for (const [, , c, d] of br) { g.beginPath(); g.moveTo(c, d); g.lineTo(c + 6, d - 6); g.stroke(); }
    g.strokeStyle = 'rgba(80,160,140,0.35)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(38, 94); g.quadraticCurveTo(33, 60, 39, 32); g.stroke();
  });
  add(scene, 'reeds', 26, 30, (g) => {
    for (let i = 0; i < 7; i++) {
      const x = 3 + i * 3.3;
      g.strokeStyle = i % 2 ? '#3d5a3a' : '#2c4a30'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, 30); g.quadraticCurveTo(x + 1, 15, x + (i - 3) * 1.2, 4 + (i % 3) * 3); g.stroke();
      if (i % 3 === 0) { g.fillStyle = '#4a3020'; g.beginPath(); g.ellipse(x + (i - 3) * 1.2, 6 + (i % 3) * 3, 1.6, 4, 0, 0, Math.PI * 2); g.fill(); }
    }
  });
  add(scene, 'mushroom', 16, 16, (g) => {
    radial(g, 8, 7, 8, [[0, 'rgba(160,255,230,0.7)'], [1, 'rgba(160,255,230,0)']]);
    g.fillStyle = '#d8fff4'; g.fillRect(7, 8, 2, 6);
    g.fillStyle = '#6fffe0'; g.beginPath(); g.ellipse(8, 8, 5, 3, 0, Math.PI, 0); g.fill();
  });
  add(scene, 'stone', 26, 18, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 18); gr.addColorStop(0, '#4d5458'); gr.addColorStop(1, '#202528');
    g.fillStyle = gr; g.beginPath(); g.ellipse(13, 11, 12, 7, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(80,140,90,0.5)'; g.beginPath(); g.ellipse(10, 7, 6, 2.5, 0, 0, Math.PI * 2); g.fill();
  });
  add(scene, 'bones', 22, 14, (g) => {
    g.strokeStyle = '#c9c2a8'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(3, 11); g.lineTo(16, 4); g.moveTo(6, 4); g.lineTo(18, 12); g.stroke();
    g.fillStyle = '#d9d2b8'; g.beginPath(); g.arc(17, 8, 3.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.fillRect(15.5, 7, 1.2, 1.2); g.fillRect(18, 7, 1.2, 1.2);
  });
  add(scene, 'idol', 30, 62, (g) => {
    const gr = g.createLinearGradient(0, 0, 30, 0); gr.addColorStop(0, '#2a1d14'); gr.addColorStop(0.5, '#4a3524'); gr.addColorStop(1, '#22170f');
    g.fillStyle = gr; g.fillRect(7, 6, 16, 56);
    g.fillStyle = '#18100a'; g.fillRect(5, 4, 20, 5);
    eye(g, 12, 18, '#7ff3e0', 1.6); eye(g, 18, 18, '#7ff3e0', 1.6);
    g.strokeStyle = '#18100a'; g.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(9, 28 + i * 7); g.lineTo(21, 28 + i * 7); g.stroke(); }
  });
  add(scene, 'chest', 34, 28, (g) => {
    g.fillStyle = '#3a2516'; g.fillRect(3, 10, 28, 16);
    g.fillStyle = '#4e331e'; g.beginPath(); g.moveTo(3, 12); g.quadraticCurveTo(17, 0, 31, 12); g.fill();
    g.fillStyle = '#c9a24a'; g.fillRect(3, 11, 28, 2); g.fillRect(15, 9, 4, 8);
    g.fillStyle = '#1a1009'; g.fillRect(16, 13, 2, 3);
  });
  add(scene, 'portal', 80, 110, (g) => {
    radial(g, 40, 60, 40, [[0, 'rgba(180,120,255,0.9)'], [0.5, 'rgba(110,60,220,0.45)'], [1, 'rgba(60,20,160,0)']]);
    g.strokeStyle = 'rgba(220,190,255,0.95)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(40, 60, 24, 38, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(160,240,255,0.6)'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(40, 60, 17, 30, 0, 0, Math.PI * 2); g.stroke();
  });
  add(scene, 'beam', 24, 160, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.8)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(6, 0); g.lineTo(18, 0); g.lineTo(22, 160); g.lineTo(2, 160); g.fill();
  });

  // === Иконки предметов (и для DOM-интерфейса) ===
  const icons: Record<string, Draw> = {
    staff: (g) => {
      g.strokeStyle = '#8a6a3a'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(7, 28); g.lineTo(24, 7); g.stroke();
      radial(g, 25, 6, 6, [[0, '#e8fffb'], [0.5, 'rgba(127,243,224,0.8)'], [1, 'rgba(127,243,224,0)']]);
    },
    axe: (g) => {
      g.strokeStyle = '#6a4a2a'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(8, 28); g.lineTo(22, 6); g.stroke();
      g.fillStyle = '#b8c0c8'; g.beginPath(); g.moveTo(18, 8); g.quadraticCurveTo(30, 6, 28, 18); g.lineTo(20, 13); g.fill();
    },
    mace: (g) => {
      g.strokeStyle = '#6a4a2a'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(8, 28); g.lineTo(20, 12); g.stroke();
      g.fillStyle = '#8c949c'; g.beginPath(); g.arc(22, 9, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d0d6dc'; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.fillRect(22 + Math.cos(a) * 7 - 1, 9 + Math.sin(a) * 7 - 1, 2, 2); }
    },
    armor: (g) => {
      g.fillStyle = '#6b5a48';
      g.beginPath(); g.moveTo(9, 6); g.lineTo(23, 6); g.lineTo(29, 12); g.lineTo(25, 15); g.lineTo(24, 28); g.lineTo(8, 28); g.lineTo(7, 15); g.lineTo(3, 12); g.fill();
      g.fillStyle = '#a03030'; g.fillRect(8, 19, 16, 2);
      g.fillStyle = '#d8b860'; for (let i = 0; i < 4; i++) g.fillRect(10 + i * 3.5, 24, 2, 2);
    },
    ring: (g) => {
      g.strokeStyle = '#d8b860'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(16, 19, 8, 7, 0, 0, Math.PI * 2); g.stroke();
      radial(g, 16, 10, 6, [[0, '#fff'], [0.5, 'rgba(255,120,160,0.9)'], [1, 'rgba(255,120,160,0)']]);
    },
  };
  for (const [k, d] of Object.entries(icons)) {
    const c = add(scene, 'icon-' + k, 32, 32, d);
    ICON_URLS[k] = c.toDataURL();
  }
}
