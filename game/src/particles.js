// particles.js — sparks, chalk dust, gate rays and floating words.
//
// Feel is a judging criterion, so pickups burst, the gate breathes light,
// chalk puffs, and "+EMBER" floats up where it happened. All of it is plain
// canvas shapes with lifetimes; nothing here can affect the run's numbers.

export class Particles {
  constructor() {
    this.sparks = [];
    this.texts = [];
  }

  clear() {
    this.sparks = [];
    this.texts = [];
  }

  /** A radial burst of sparks at a pixel position. */
  burst(x, y, color, count = 22, speed = 130) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.sparks.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 26,
        life: 0, max: 0.45 + Math.random() * 0.55,
        size: 1.6 + Math.random() * 2.6,
        color,
      });
    }
  }

  /** Slow embers drifting up from the open gate, emitted per frame. */
  drift(x, y, color) {
    this.sparks.push({
      x: x + (Math.random() - 0.5) * 26, y,
      vx: (Math.random() - 0.5) * 16, vy: -26 - Math.random() * 30,
      life: 0, max: 1.1 + Math.random() * 0.8,
      size: 1.4 + Math.random() * 2.2, color,
    });
  }

  /** Chalk dust: a short, pale, low puff. */
  puff(x, y) {
    for (let i = 0; i < 10; i++) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 34, vy: -8 - Math.random() * 22,
        life: 0, max: 0.35 + Math.random() * 0.3,
        size: 2 + Math.random() * 3, color: '#e8e4d8',
      });
    }
  }

  /** A word that rises and fades: "+EMBER", "GATE OPEN", "PAR BEATEN". */
  floatText(x, y, text, color = '#ffd66e') {
    this.texts.push({ x, y, text, color, life: 0, max: 1.5 });
  }

  update(dt) {
    for (const p of this.sparks) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt; // gentle gravity, sparks settle
      p.vx *= 1 - 1.6 * dt;
    }
    this.sparks = this.sparks.filter((p) => p.life < p.max);
    for (const t of this.texts) {
      t.life += dt;
      t.y -= 30 * dt;
    }
    this.texts = this.texts.filter((t) => t.life < t.max);
  }

  draw(ctx) {
    for (const p of this.sparks) {
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, 1 - t.life / t.max);
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillStyle = '#0a0e24';
      ctx.fillText(t.text, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
