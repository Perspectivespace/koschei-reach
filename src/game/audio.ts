// Звуки синтезируются WebAudio прямо в коде — без файлов.
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private last: Record<string, number> = {};
  private ambient: AudioNode[] = [];
  muted = false;

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  private ok(key: string, gapMs: number) {
    if (!this.ctx || !this.master || this.muted) return false;
    const now = performance.now();
    if (now - (this.last[key] ?? 0) < gapMs) return false;
    this.last[key] = now;
    return true;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, freq: number, type: BiquadFilterType = 'lowpass', delay = 0, q = 1) {
    const c = this.ctx!, t = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master!);
    src.start(t);
  }

  swing() { if (this.ok('swing', 60)) this.noise(0.12, 0.25, 1800, 'bandpass', 0, 2); }
  hit() { if (this.ok('hit', 45)) { this.noise(0.08, 0.35, 900); this.tone(140, 0.08, 'square', 0.06, 70); } }
  crit() { if (this.ok('crit', 80)) { this.tone(880, 0.12, 'triangle', 0.12, 1320); this.noise(0.1, 0.3, 2400, 'highpass'); } }
  dash() { if (this.ok('dash', 100)) this.noise(0.22, 0.3, 600, 'bandpass', 0, 0.7); }
  thunderCast() { if (this.ok('tcast', 80)) this.tone(300, 0.25, 'sawtooth', 0.04, 900); }
  thunder() { if (this.ok('thunder', 70)) { this.noise(0.6, 0.6, 300); this.noise(0.15, 0.5, 4000, 'highpass'); this.tone(60, 0.5, 'sine', 0.25, 30); } }
  fire() { if (this.ok('fire', 70)) { this.noise(0.2, 0.25, 1200, 'bandpass', 0, 1.5); this.tone(220, 0.15, 'triangle', 0.05, 440); } }
  explode() { if (this.ok('explode', 60)) { this.noise(0.45, 0.6, 500); this.tone(90, 0.35, 'sine', 0.2, 40); } }
  hurt() { if (this.ok('hurt', 160)) { this.tone(180, 0.15, 'sawtooth', 0.08, 90); this.noise(0.1, 0.2, 700); } }
  enemyShoot() { if (this.ok('eshoot', 120)) this.tone(520, 0.12, 'sine', 0.05, 260); }
  pickup(rare: boolean) {
    if (!this.ok('pickup', 60)) return;
    this.tone(660, 0.1, 'triangle', 0.1); this.tone(990, 0.14, 'triangle', 0.08, undefined, 0.07);
    if (rare) this.tone(1320, 0.3, 'sine', 0.08, undefined, 0.15);
  }
  drop(rarity: string) {
    if (!this.ok('drop', 50)) return;
    if (rarity === 'unique') { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.09, undefined, i * 0.08)); }
    else if (rarity === 'rare') { this.tone(784, 0.3, 'sine', 0.08); this.tone(1175, 0.4, 'sine', 0.06, undefined, 0.1); }
    else this.tone(440, 0.08, 'triangle', 0.04);
  }
  levelUp() { if (this.ok('lvl', 300)) [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.11, undefined, i * 0.09)); }
  portal() { if (this.ok('portal', 300)) { this.tone(200, 1.2, 'sine', 0.1, 600); this.tone(300, 1.2, 'sine', 0.06, 900); } }
  death() { if (this.ok('death', 500)) { this.tone(220, 1.2, 'sawtooth', 0.1, 50); this.noise(1, 0.3, 400); } }
  roar() { if (this.ok('roar', 600)) { this.tone(70, 1.0, 'sawtooth', 0.18, 40); this.noise(1.0, 0.4, 250); } }
  splash() { if (this.ok('splash', 90)) this.noise(0.35, 0.35, 1400, 'bandpass', 0, 0.6); }
  click() { if (this.ok('click', 40)) this.tone(500, 0.05, 'square', 0.04); }

  startAmbient() {
    if (!this.ctx || !this.master || this.ambient.length) return;
    const c = this.ctx;
    const len = c.sampleRate * 4;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
    const g = c.createGain(); g.gain.value = 0.22;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
    // тихий низкий гул
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 55;
    const og = c.createGain(); og.gain.value = 0.025;
    o.connect(og); og.connect(this.master); o.start();
    this.ambient.push(src, o);
  }
}

export const sfx = new Sfx();
