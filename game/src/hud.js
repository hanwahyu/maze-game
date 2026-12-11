// hud.js — the top bar: timer, steps, embers, level, and the toast line.
//
// The HUD is plain DOM over the canvas, so its text stays crisp at any size.
// The timer runs only while a level is being played, and the step counter
// shows the run's steps against the level's par, so a careful run is visible
// at a glance.

/** Format milliseconds as M:SS.t (tenths). */
export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 100));
  const minutes = Math.floor(total / 600);
  const seconds = Math.floor((total % 600) / 10);
  const tenths = total % 10;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

/** Stars for a finished run: 3 for a near-par run, 2 for a decent one, else 1. */
export function starsFor(steps, par) {
  if (steps <= Math.ceil(par * 1.15)) return 3;
  if (steps <= Math.ceil(par * 1.7)) return 2;
  return 1;
}

/** The HUD element handles, looked up once. */
export function bindHud() {
  const $ = (id) => document.getElementById(id);
  return {
    level: $('hud-level'),
    timer: $('hud-time'),
    steps: $('hud-steps'),
    embers: $('hud-embers'),
    stars: $('hud-stars'),
    toast: $('toast'),
    soundBtn: $('btn-sound'),
    helpBtn: $('btn-help'),
    restartBtn: $('btn-restart'),
    newMazeBtn: $('btn-newmaze'),
  };
}

export class Hud {
  constructor() {
    this.el = bindHud();
    this.toastTimer = null;
  }

  /** Refresh the numbers from the game state. */
  update(game) {
    const level = game.level;
    this.el.level.textContent = `Level ${game.levelIndex + 1} · ${level.name}`;
    this.el.timer.textContent = formatTime(game.elapsedMs);
    this.el.steps.textContent = `Steps ${game.steps} / par ${game.maze.par}`;
    const dots = [];
    for (let i = 0; i < 3; i++) {
      dots.push(i < 3 - game.embersLeft ? '●' : '○');
    }
    this.el.embers.textContent = `Embers ${dots.join(' ')}`;
    this.el.stars.textContent = game.starsEarned > 0 ? '★'.repeat(game.starsEarned) : '';
    this.el.soundBtn.textContent = game.sounds.muted ? '🔇 Sound' : '🔊 Sound';
  }

  /** A short message under the top bar; it fades on its own. */
  toast(message, ms = 2600) {
    const el = this.el.toast;
    el.textContent = message;
    el.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }
}
