// WebAudioの簡易電子音（BGMループ＋効果音）
export class GameAudio {
  constructor(settings) {
    this.settings = settings; // {bgm, se} 0..1
    this.ctx = null;
    this.bgmTimer = null;
    this.bgmStep = 0;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.connect(this.ctx.destination);
      this.seGain = this.ctx.createGain();
      this.seGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }
  applyVolumes() {
    if (!this.ctx) return;
    this.bgmGain.gain.value = this.settings.bgm * 0.16;
    this.seGain.gain.value = this.settings.se * 0.5;
  }
  tone(freq, dur, type, vol, when = 0, slideTo = null, dest = null) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(dest || this.seGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  noise(dur, vol, when = 0) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime + when;
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1200;
    src.connect(f); f.connect(g); g.connect(this.seGain);
    src.start(t);
  }
  click() { this.tone(660, 0.06, 'square', 0.15); }
  swing() { this.noise(0.12, 0.25); }
  swingHeavy() { this.noise(0.2, 0.35); this.tone(140, 0.18, 'sawtooth', 0.12, 0, 60); }
  hit() { this.tone(180, 0.08, 'square', 0.3, 0, 90); this.noise(0.06, 0.2); }
  hurt() { this.tone(110, 0.15, 'sawtooth', 0.3, 0, 55); }
  die() { this.tone(320, 0.3, 'square', 0.25, 0, 40); }
  heal() { this.tone(520, 0.12, 'sine', 0.25); this.tone(780, 0.16, 'sine', 0.25, 0.09); }
  reward() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.14, 'square', 0.2, i * 0.09)); }
  bossWarn() { this.tone(98, 0.5, 'sawtooth', 0.3); this.tone(98, 0.5, 'sawtooth', 0.3, 0.6); }
  startBgm() {
    if (!this.ensure() || this.bgmTimer) return;
    const bass = [55, 55, 65.4, 49]; // A1 A1 C2 G1
    const arp = [220, 261.6, 329.6, 440, 329.6, 261.6];
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || this.settings.bgm <= 0) return;
      const s = this.bgmStep++;
      if (s % 4 === 0) this.tone(bass[(s / 4 | 0) % bass.length], 1.6, 'triangle', 0.5, 0, null, this.bgmGain);
      this.tone(arp[s % arp.length], 0.22, 'square', 0.06, 0, null, this.bgmGain);
    }, 420);
  }
  stopBgm() {
    if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
  }
}
