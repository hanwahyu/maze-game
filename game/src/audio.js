// audio.js — every sound is synthesized with WebAudio; no audio files.
//
// A tiny synth: pitched footsteps that climb as you walk, a low thud for a
// wall (a dead end you can feel), ember chimes, a gate arpeggio, a moon-well
// whoosh, a feat sting and a win fanfare. The context is created lazily and
// resumed on the first gesture, so the title screen never needs permission.

export class SoundBank {
  constructor(muted = false) {
    this.ctx = null;
    this.master = null;
    this.muted = muted;
    this.stepPitch = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch {
      return false;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** One tone: frequency, seconds, wave, volume, optional slide + delay. */
  tone(freq, seconds, { type = 'sine', volume = 0.18, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.03);
  }

  /** Filtered noise burst — chalk scratch, well whoosh, gate rumble. */
  noise(seconds, { volume = 0.12, from = 800, to = 200, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + seconds);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t0);
  }

  /** Footstep: pitch walks up a scale, resets at junctions of the ear. */
  step() {
    if (!this.ensure()) return;
    this.stepPitch = (this.stepPitch + 1) % 8;
    this.tone(185 + this.stepPitch * 15, 0.07, { type: 'triangle', volume: 0.11 });
  }

  /** Wall bump: the dead end announces itself. */
  bump() {
    if (!this.ensure()) return;
    this.stepPitch = 0;
    this.tone(92, 0.13, { volume: 0.22, slideTo: 54 });
    this.noise(0.08, { volume: 0.05, from: 300, to: 120 });
  }

  /** Ember gathered: a bright two-note chime, higher each time. */
  ember(count = 1) {
    if (!this.ensure()) return;
    const base = 587 * Math.pow(1.122, count - 1);
    this.tone(base, 0.14, { volume: 0.2 });
    this.tone(base * 1.5, 0.22, { volume: 0.2, delay: 0.07 });
  }

  /** The Sun Gate unseals: stone rumble, then a rising arpeggio. */
  gate() {
    if (!this.ensure()) return;
    this.noise(0.5, { volume: 0.1, from: 160, to: 60 });
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.26, { type: 'triangle', volume: 0.18, delay: 0.1 + i * 0.1 }));
  }

  /** Moon well: a downward-then-up whoosh, arriving somewhere else. */
  well() {
    if (!this.ensure()) return;
    this.noise(0.45, { volume: 0.16, from: 1400, to: 240 });
    this.tone(880, 0.4, { type: 'sine', volume: 0.12, slideTo: 220 });
    this.tone(440, 0.3, { type: 'sine', volume: 0.12, slideTo: 880, delay: 0.3 });
  }

  /** Spark hint: one struck match of a note. */
  spark() {
    if (!this.ensure()) return;
    this.noise(0.12, { volume: 0.08, from: 2400, to: 900 });
    this.tone(1319, 0.3, { volume: 0.14, slideTo: 1568 });
  }

  /** Chalk on hedge-stone. */
  chalk() {
    if (!this.ensure()) return;
    this.noise(0.09, { volume: 0.07, from: 1800, to: 700 });
  }

  click() {
    if (!this.ensure()) return;
    this.tone(440, 0.05, { type: 'square', volume: 0.07 });
  }

  /** Feat earned: a small heraldic sting. */
  feat() {
    if (!this.ensure()) return;
    [784, 988, 1175].forEach((f, i) =>
      this.tone(f, 0.24, { type: 'triangle', volume: 0.16, delay: i * 0.09 }));
  }

  /** Floor cleared: fanfare, and dawn if it was the last floor. */
  win(finale = false) {
    if (!this.ensure()) return;
    const notes = finale ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => this.tone(f, 0.34, { type: 'triangle', volume: 0.2, delay: i * 0.11 }));
    if (finale) this.tone(262, 1.1, { type: 'sine', volume: 0.14, delay: 0.2 });
  }
}
