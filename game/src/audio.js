// audio.js — every sound is synthesized with WebAudio; no audio files.
//
// A tiny synth: short sine/triangle blips with an exponential decay, plus a
// little noise burst for the bump. The AudioContext is created lazily and
// resumed on the first key or click, so the game never needs a user gesture
// before the title screen. M toggles mute.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.stepPitch = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** One tone: frequency, seconds, wave shape, volume, and an optional slide to. */
  tone(freq, seconds, type = 'sine', volume = 0.2, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** A soft footstep: pitch walks up a little with every step, then resets. */
  step() {
    this.ensure();
    this.stepPitch = (this.stepPitch + 1) % 8;
    this.tone(190 + this.stepPitch * 14, 0.07, 'triangle', 0.12);
  }

  /** A wall bump: a low thud, so a dead end can be felt. */
  bump() {
    this.ensure();
    this.tone(90, 0.12, 'sine', 0.22, 55);
  }

  /** An ember picked up: a bright two-note chime. */
  ember() {
    this.ensure();
    this.tone(660, 0.12, 'sine', 0.2);
    setTimeout(() => this.tone(990, 0.18, 'sine', 0.2), 70);
  }

  /** The Sun Gate opening: a rising arpeggio. */
  gate() {
    this.ensure();
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.18), i * 90));
  }

  /** A button click. */
  click() {
    this.ensure();
    this.tone(440, 0.05, 'square', 0.08);
  }

  /** Winning a level: a small fanfare. */
  win() {
    this.ensure();
    [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'triangle', 0.2), i * 110));
  }
}
