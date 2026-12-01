// Sons synthétisés (Web Audio) : aucun fichier audio à charger.
export class Sound {
  constructor() {
    this.ctx = null;
    this.played = {}; // compteur par son, utile aux tests
    this.last = {};
  }

  // À appeler sur un geste de l'utilisateur (bouton « Entrer »).
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(c.destination);
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // boucle du four : souffle + ronflement, volume piloté par la chauffe
      this.ovenGain = c.createGain();
      this.ovenGain.gain.value = 0;
      this.ovenGain.connect(this.master);
      const n = c.createBufferSource();
      n.buffer = this.noiseBuf;
      n.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 520;
      f.Q.value = 0.6;
      n.connect(f).connect(this.ovenGain);
      n.start();
      const hum = c.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = 58;
      const hg = c.createGain();
      hg.gain.value = 0.35;
      const hf = c.createBiquadFilter();
      hf.type = 'lowpass';
      hf.frequency.value = 180;
      hum.connect(hf).connect(hg).connect(this.ovenGain);
      hum.start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, at = 0, slide = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  noise(dur, { freq = 1200, q = 1, gain = 0.2, type = 'bandpass', at = 0, slide = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf;
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    f.Q.value = q;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.03);
  }

  // gap = délai minimum (s) entre deux déclenchements du même son
  play(name, gap = 0) {
    this.played[name] = (this.played[name] || 0) + 1;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (gap && now - (this.last[name] || -9) < gap) return;
    this.last[name] = now;
    switch (name) {
      case 'prend': this.noise(0.07, { freq: 900, q: 0.8, gain: 0.12 }); break;
      case 'depose': this.tone(120, 0.09, { gain: 0.22, slide: -50 }); this.noise(0.05, { freq: 500, gain: 0.1 }); break;
      case 'pose': this.noise(0.06, { freq: 420 + Math.random() * 200, q: 0.7, gain: 0.5, type: 'lowpass' }); break;
      case 'coupe': this.noise(0.28, { freq: 3200, q: 1.4, gain: 0.42, slide: -1800 }); this.noise(0.2, { freq: 2600, q: 1.4, gain: 0.32, at: 0.16, slide: -1200 }); break;
      case 'sauce': this.noise(0.09, { freq: 700 + Math.random() * 300, q: 2.5, gain: 0.5, slide: -300 }); break;
      case 'porte': this.tone(90, 0.14, { gain: 0.3, slide: -40 }); this.noise(0.08, { freq: 300, gain: 0.18, type: 'lowpass' }); break;
      case 'ding': this.tone(1568, 0.9, { gain: 0.25 }); this.tone(3136, 0.5, { gain: 0.08 }); break;
      case 'papier': for (let i = 0; i < 5; i++) this.noise(0.06, { freq: 3500 + Math.random() * 3000, q: 0.5, gain: 0.24, at: i * 0.055 }); break;
      case 'clochette': this.tone(1318, 0.5, { gain: 0.16 }); this.tone(1046, 0.7, { gain: 0.16, at: 0.22 }); break;
      case 'servi': this.tone(660, 0.16, { type: 'triangle', gain: 0.2 }); this.tone(880, 0.28, { type: 'triangle', gain: 0.2, at: 0.13 }); break;
      case 'decu': this.tone(330, 0.2, { type: 'triangle', gain: 0.2 }); this.tone(247, 0.4, { type: 'triangle', gain: 0.2, at: 0.17 }); break;
      case 'caisse': this.noise(0.05, { freq: 5000, q: 0.5, gain: 0.14 }); this.tone(1976, 0.12, { gain: 0.16, at: 0.06 }); this.tone(2637, 0.5, { gain: 0.18, at: 0.15 }); break;
      case 'sirene': for (let i = 0; i < 6; i++) this.tone(i % 2 ? 620 : 880, 0.42, { type: 'sawtooth', gain: 0.17, at: i * 0.42, slide: i % 2 ? 260 : -260 }); break;
      case 'alarme': for (let i = 0; i < 3; i++) this.tone(196, 0.22, { type: 'square', gain: 0.14, at: i * 0.3 }); break;
      case 'erreur': this.tone(160, 0.2, { type: 'square', gain: 0.1 }); break;
      case 'pas': this.noise(0.05, { freq: 180, gain: 0.07, type: 'lowpass' }); break;
    }
  }

  // Niveau de chauffe du four, 0 à 1.
  oven(level) {
    if (!this.ctx) return;
    this.ovenGain.gain.setTargetAtTime(level * 0.22, this.ctx.currentTime, 0.2);
  }
}
