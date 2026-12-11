// main.js — Lantern Maze: the game itself.
//
// You are a lantern-bearer in a hedge maze at dusk. Three embers are hidden
// in the far corners; gather them all and the Sun Gate — the way out — opens.
// Every level is a fresh maze, bigger and darker than the last, and a run is
// timed and counted against its par.
//
// State machine: title -> playing -> won, then the next level (or back to the
// title after the fifth). The timer starts on the first step and stops at the
// gate. The minimap fills as you go: a cell is drawn only once you have seen
// it. The whole game is canvas and DOM, no images, no network.

import { buildMaze } from './maze.js';
import { LEVELS, levelSeed } from './levels.js';
import { Player } from './player.js';
import { drawMaze, drawVignette, mazeLayout } from './render.js';
import { drawMinimap } from './minimap.js';
import { attachInput } from './input.js';
import { SoundBank } from './audio.js';
import { Hud, formatTime, starsFor } from './hud.js';

const $ = (id) => document.getElementById(id);

export class LanternMaze {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sounds = new SoundBank();
    this.hud = new Hud();
    this.particles = [];
    this.levelIndex = 0;
    this.salt = 0;
    this.state = 'title';
    this.steps = 0;
    this.embersLeft = 3;
    this.elapsedMs = 0;
    this.timerStarted = false;
    this.lastTick = 0;
    this.starsEarned = 0;
    this.layout = null;
    this.seen = [];
    this.helpOpen = false;

    const params = new URLSearchParams(window.location.search);
    const levelParam = parseInt(params.get('level') || '1', 10);
    if (levelParam >= 1 && levelParam <= LEVELS.length) this.levelIndex = levelParam - 1;
    const seedParam = parseInt(params.get('seed') || '0', 10);
    if (!Number.isNaN(seedParam) && seedParam !== 0) this.salt = seedParam;

    this.buildLevel(this.levelIndex, this.salt);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    attachInput(this);
    this.bindButtons();
    this.showTitle();
    this.hud.update(this);
    requestAnimationFrame((t) => this.loop(t));

    // A handle for play-testing (and nothing else): the driver reads the maze
    // to plan a route, then plays it with real keyboard events.
    window.__lanternMaze = {
      game: this,
      snapshot: () => this.snapshot(),
      step: (dir) => this.step(dir),
      start: () => this.startFromTitle(),
      next: () => this.nextLevel(),
    };
  }

  /** A plain snapshot of the run, for the play-test driver. */
  snapshot() {
    return {
      state: this.state,
      levelIndex: this.levelIndex,
      levelName: LEVELS[this.levelIndex].name,
      cols: this.maze.cols,
      rows: this.maze.rows,
      walls: this.maze.cells.map((row) => row.map((c) => c.walls)),
      start: { ...this.maze.start },
      exit: { ...this.maze.exit },
      embers: this.maze.embers.map((e) => ({ x: e.x, y: e.y, taken: e.taken })),
      player: { ...this.player.cell },
      embersLeft: this.embersLeft,
      steps: this.steps,
      par: this.maze.par,
      elapsedMs: this.elapsedMs,
    };
  }

  buildLevel(levelIndex, salt) {
    this.levelIndex = levelIndex;
    this.salt = salt;
    this.level = LEVELS[levelIndex];
    const seed = levelSeed(levelIndex, salt);
    this.maze = buildMaze(this.level.cols, this.level.rows, seed);
    this.player = new Player(this.maze);
    this.seen = Array.from({ length: this.maze.rows }, () => new Array(this.maze.cols).fill(false));
    this.markSeen(this.maze.start.x, this.maze.start.y);
    this.steps = 0;
    this.embersLeft = 3;
    this.elapsedMs = 0;
    this.timerStarted = false;
    this.starsEarned = 0;
    this.particles = [];
    document.body.style.background = this.level.sky;
  }

  /** Mark a cell and its neighbours as seen, for the minimap. */
  markSeen(x, y) {
    const dirs = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < this.maze.cols && ny >= 0 && ny < this.maze.rows) {
        this.seen[ny][nx] = true;
      }
    }
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = w;
    this.viewH = h;
    this.layout = mazeLayout(w, h, this.maze.cols, this.maze.rows);
  }

  bindButtons() {
    $('btn-start').addEventListener('click', () => { this.sounds.ensure(); this.sounds.click(); this.startFromTitle(); });
    $('btn-win-next').addEventListener('click', () => { this.sounds.ensure(); this.sounds.click(); this.nextLevel(); });
    $('btn-win-retry').addEventListener('click', () => { this.sounds.ensure(); this.sounds.click(); this.restartLevel(); });
    $('btn-help-close').addEventListener('click', () => this.toggleHelp(true));
    this.hud.el.soundBtn.addEventListener('click', () => this.toggleMute());
    this.hud.el.helpBtn.addEventListener('click', () => this.toggleHelp());
    this.hud.el.restartBtn.addEventListener('click', () => this.restartLevel());
    this.hud.el.newMazeBtn.addEventListener('click', () => this.newMaze());
    document.querySelectorAll('.level-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sounds.ensure();
        this.sounds.click();
        this.buildLevel(parseInt(btn.dataset.level, 10), this.salt);
        this.showTitle();
        this.hud.update(this);
      });
    });
  }

  showTitle() {
    this.state = 'title';
    $('overlay-title').classList.remove('hidden');
    $('overlay-win').classList.add('hidden');
    $('overlay-help').classList.add('hidden');
    this.helpOpen = false;
  }

  startFromTitle() {
    if (this.state !== 'title') return;
    $('overlay-title').classList.add('hidden');
    this.state = 'playing';
    this.hud.toast('Find the 3 embers, then reach the Sun Gate.', 3200);
  }

  /** One attempted step in direction `dirName`. Returns true if the player moved. */
  step(dirName) {
    if (this.state !== 'playing') return false;
    const moved = this.player.tryStep(dirName);
    if (!moved) {
      this.sounds.bump();
      return false;
    }
    if (!this.timerStarted) this.timerStarted = true;
    this.steps += 1;
    this.sounds.step();
    this.markSeen(this.player.cell.x, this.player.cell.y);
    this.checkCell();
    this.hud.update(this);
    return true;
  }

  /** What the cell the player just entered holds: an ember, or the gate. */
  checkCell() {
    const { x, y } = this.player.cell;
    for (const e of this.maze.embers) {
      if (!e.taken && e.x === x && e.y === y) {
        e.taken = true;
        this.embersLeft -= 1;
        this.sounds.ember();
        this.burst(x, y, '#f7c44e', 16);
        if (this.embersLeft === 0) {
          this.sounds.gate();
          this.hud.toast('All embers home — the Sun Gate is open!', 3200);
        } else {
          this.hud.toast(`Ember found! ${this.embersLeft} left.`, 2000);
        }
        this.hud.update(this);
      }
    }
    if (x === this.maze.exit.x && y === this.maze.exit.y) {
      if (this.embersLeft === 0) {
        this.winLevel();
      } else {
        this.sounds.bump();
        this.hud.toast(`Sealed! The gate needs ${this.embersLeft} more ember${this.embersLeft === 1 ? '' : 's'}.`, 2600);
      }
    }
  }

  winLevel() {
    this.state = 'won';
    this.timerStarted = false;
    this.starsEarned = starsFor(this.steps, this.maze.par);
    this.sounds.win();
    const p = this.player.pixel(this.layout.cell, this.layout.ox, this.layout.oy);
    this.burstPx(p.x, p.y, '#ffd66e', 40);
    const last = this.levelIndex === LEVELS.length - 1;
    $('win-title').textContent = last ? 'Every gate is lit!' : `Level ${this.levelIndex + 1} complete!`;
    $('win-sub').textContent = last
      ? 'You carried the lantern through all five mazes.'
      : `${this.level.name} is behind you. The next maze is bigger.`;
    $('win-time').textContent = formatTime(this.elapsedMs);
    $('win-steps').textContent = `${this.steps} steps (par ${this.maze.par})`;
    $('win-stars').textContent = '★'.repeat(this.starsEarned) + '☆'.repeat(3 - this.starsEarned);
    $('btn-win-next').textContent = last ? 'Play again' : 'Next level →';
    $('overlay-win').classList.remove('hidden');
    this.hud.update(this);
  }

  nextLevel() {
    if (this.state !== 'won') return;
    const next = this.levelIndex + 1;
    if (next >= LEVELS.length) {
      this.buildLevel(0, this.salt);
      this.showTitle();
    } else {
      this.buildLevel(next, this.salt);
      this.state = 'playing';
      $('overlay-win').classList.add('hidden');
      this.hud.toast(`Level ${next + 1}: ${LEVELS[next].name}`, 2600);
    }
    this.hud.update(this);
  }

  restartLevel() {
    this.buildLevel(this.levelIndex, this.salt);
    $('overlay-win').classList.add('hidden');
    $('overlay-title').classList.add('hidden');
    this.state = 'playing';
    this.hud.toast('Same maze, fresh run.', 1800);
    this.hud.update(this);
  }

  newMaze() {
    this.salt = (this.salt + 1) % 100000;
    this.buildLevel(this.levelIndex, this.salt);
    $('overlay-win').classList.add('hidden');
    $('overlay-title').classList.add('hidden');
    this.state = 'playing';
    this.hud.toast('A brand-new maze.', 1800);
    this.hud.update(this);
  }

  toggleMute() {
    this.sounds.ensure();
    this.sounds.setMuted(!this.sounds.muted);
    this.hud.update(this);
  }

  toggleHelp(forceClose = false) {
    this.helpOpen = forceClose ? false : !this.helpOpen;
    $('overlay-help').classList.toggle('hidden', !this.helpOpen);
  }

  /** A burst of sparks at a cell, for pickups. */
  burst(cx, cy, color, n) {
    const px = this.layout.ox + (cx + 0.5) * this.layout.cell;
    const py = this.layout.oy + (cy + 0.5) * this.layout.cell;
    this.burstPx(px, py, color, n);
  }

  burstPx(px, py, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 120;
      this.particles.push({
        x: px,
        y: py,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 40,
        life: 500 + Math.random() * 500,
        max: 1000,
        size: 1.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dt = this.lastTick ? Math.min(50, t - this.lastTick) : 16;
    this.lastTick = t;
    if (this.state === 'playing' && this.timerStarted) {
      this.elapsedMs += dt;
    }
    this.player.update(dt);
    // Particles drift and fade.
    for (const p of this.particles) {
      p.x += (p.vx * dt) / 1000;
      p.y += (p.vy * dt) / 1000;
      p.vy += 160 * (dt / 1000);
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    // Draw.
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    ctx.fillStyle = this.level.sky;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
    drawMaze(ctx, this, this.layout, t);
    drawMinimap(ctx, this, this.viewW);
    drawVignette(ctx, this.viewW, this.viewH);
    if (this.state === 'playing' || this.state === 'won') {
      this.hud.update(this);
    }
  }
}

const canvas = document.getElementById('game');
new LanternMaze(canvas);
