// main.js — Wick & Gate: game state, the run loop, and every rule that
// turns walking into a timed, counted, starred descent.
//
// Five fogged labyrinths (9x9 to 25x25), 3 embers a floor to unseal the
// Sun Gate, a minimap that inks as you explore, steps against par for
// 1-3 stars (15 in all), spark hints, chalk, moon wells, twelve feats,
// saved bests — then Endless Night, procedural floors without a shore.

import { growMaze, DIR_BY_NAME, key, sameCell } from './maze.js';
import {
  FLOORS, DIFFICULTIES, TOTAL_STARS, difficultyById, endlessFloor,
  starsFor, formatTime,
} from './levels.js';
import { loadSave, storeSave, recordFloor, recordEndless, totalStars } from './save.js';
import { FeatTracker, FEATS } from './feats.js';
import { SoundBank } from './audio.js';
import { Particles } from './particles.js';
import { mazeLayout, cellCenter, cellAtPixel, drawMaze } from './render.js';
import { revealAround, exploredRatio, drawMinimap } from './minimap.js';
import {
  bindHud, showToast, showFeatBanner, updateRunHud, renderLadder, renderFeats,
} from './hud.js';
import { bindInput } from './input.js';
import { freshSeed } from './rng.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');
const hud = bindHud();
const $ = (id) => document.getElementById(id);

const save = loadSave();
const feats = new FeatTracker(save);
const sound = new SoundBank(save.muted);
const particles = new Particles();

let viewW = window.innerWidth;
let viewH = window.innerHeight;
let mode = 'title'; // title | playing | won
let helpOpen = false;
let selectedFloor = 0;
let run = null;
let layout = null;
let shake = 0;
let lastFrame = performance.now();
let clock = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (run) layout = mazeLayout(viewW, viewH, run.maze);
}
window.addEventListener('resize', resize);

/** Begin a campaign floor (0-4) or, with endlessDepth > 0, an endless floor. */
function startFloor(floorIndex, { endlessDepth = 0, seed = null } = {}) {
  const spec = endlessDepth > 0 ? endlessFloor(endlessDepth) : FLOORS[floorIndex];
  const difficulty = difficultyById(save.difficulty);
  const mazeSeed = seed ?? (endlessDepth > 0
    ? freshSeed()
    : `wick-floor-${floorIndex + 1}`);
  const maze = growMaze(spec, mazeSeed);
  feats.beginRun();
  run = {
    spec, maze, floorIndex, endlessDepth, seed: mazeSeed,
    player: { ...maze.start },
    facing: 'east',
    fromPx: null, toPx: null, animT: 1, moving: false,
    autoPath: [],
    explored: new Set(),
    visited: new Map(),
    chalk: new Set(),
    steps: 0, bumps: 0, backtracks: 0,
    embersGot: 0, embersTotal: spec.embers,
    par: Math.max(1, Math.ceil(maze.par * difficulty.parSlack)),
    sparksLeft: difficulty.sparks, sparksUsed: 0,
    hintPath: null, hintLeft: 0,
    elapsedMs: 0, timerRunning: false,
    gateOpen: false, wellArmed: true,
    bumpCooldown: 0, gateToastCooldown: 0,
    exploredRatio: 0, chalkCount: 0,
    won: false,
  };
  layout = mazeLayout(viewW, viewH, maze);
  const startPx = cellCenter(layout, run.player.x, run.player.y);
  run.fromPx = { ...startPx };
  run.toPx = { ...startPx };
  run.visited.set(key(run.player.x, run.player.y), 1);
  reveal();
  particles.clear();
  mode = 'playing';
  $('overlay-title').classList.add('hidden');
  $('overlay-win').classList.add('hidden');
  refreshPanels();
  showToast(hud, endlessDepth > 0
    ? `☾ Endless Night, floor ${endlessDepth} — ${spec.embers} embers, then the gate.`
    : `Floor ${floorIndex + 1} · ${spec.name} — gather ${spec.embers} embers, unseal the Sun Gate.`);
  return run;
}

function lightCells() {
  return Math.max(1.4, run.spec.light + difficultyById(save.difficulty).lightBonus);
}

function reveal() {
  revealAround(run.maze, run.explored, run.player.x, run.player.y, lightCells());
  run.exploredRatio = exploredRatio(run.maze, run.explored);
}

function refreshPanels() {
  renderLadder(hud, save, run && run.endlessDepth === 0 ? run.floorIndex : -1,
    (i) => { selectedFloor = i; startFloor(i); });
  renderFeats(hud, save);
  if (run) updateRunHud(hud, run, save);
  hud.soundBtn.textContent = save.muted ? 'Sound off' : 'Sound on';
}

function awardFeats(list) {
  for (const feat of list) {
    showFeatBanner(hud, feat);
    sound.feat();
  }
  if (list.length > 0) {
    storeSave(save);
    renderFeats(hud, save);
  }
}

/** One attempted step. Returns true if the bearer actually moved. */
function tryStep(dirName, { countBump = true } = {}) {
  if (mode !== 'playing' || !run || run.won || run.animT < 1) return false;
  const dir = DIR_BY_NAME[dirName];
  run.facing = dirName;
  if (!run.maze.canStep(run.player.x, run.player.y, dir)) {
    if (countBump && run.bumpCooldown <= 0) {
      run.bumps++;
      run.bumpCooldown = 0.28;
      shake = Math.max(shake, 3.2);
      sound.bump();
      updateRunHud(hud, run, save);
    }
    return false;
  }
  const from = { ...run.player };
  run.player = { x: run.player.x + dir.dx, y: run.player.y + dir.dy };
  run.fromPx = cellCenter(layout, from.x, from.y);
  run.toPx = cellCenter(layout, run.player.x, run.player.y);
  run.animT = 0;
  run.moving = true;
  run.timerRunning = true;
  sound.step();
  arrive({ countStep: true });
  return true;
}

/** Everything that happens because the bearer now stands on a cell. */
function arrive({ countStep }) {
  const { x, y } = run.player;
  if (countStep) {
    run.steps++;
    const k = key(x, y);
    const seenBefore = run.visited.get(k) || 0;
    if (seenBefore > 0) run.backtracks++;
    run.visited.set(k, seenBefore + 1);
    save.totalSteps++;
  }
  reveal();
  awardFeats(feats.onEvent('explore', run));

  // Ember pickup.
  const ember = run.maze.embers.find((e) => !e.taken && e.x === x && e.y === y);
  if (ember) {
    ember.taken = true;
    run.embersGot++;
    save.totalEmbers++;
    const p = cellCenter(layout, x, y);
    particles.burst(p.x, p.y, '#ffb347', 26, 150);
    particles.floatText(p.x, p.y - layout.cell * 0.5,
      `EMBER ${run.embersGot}/${run.embersTotal}`);
    sound.ember(run.embersGot);
    awardFeats(feats.onEvent('ember', run));
    if (run.embersGot >= run.embersTotal && !run.gateOpen) {
      run.gateOpen = true;
      const g = cellCenter(layout, run.maze.gate.x, run.maze.gate.y);
      particles.burst(g.x, g.y, '#ffd66e', 44, 190);
      particles.floatText(g.x, g.y - layout.cell * 0.8, 'SUN GATE OPEN', '#ffd66e');
      sound.gate();
      showToast(hud, 'The Sun Gate is open — walk through it!');
    } else {
      showToast(hud, `Ember ${run.embersGot} of ${run.embersTotal}. The gate still wants ${run.embersTotal - run.embersGot}.`);
    }
    storeSave(save);
  }

  // Moon well: swap across the maze, once per landing.
  const partner = run.maze.wellPartner(x, y);
  if (partner && run.wellArmed && !sameCell(run.player, run.maze.gate)) {
    run.wellArmed = false;
    const p = cellCenter(layout, x, y);
    particles.burst(p.x, p.y, '#57d8c9', 30, 160);
    run.player = { ...partner };
    run.autoPath = run.autoPath.filter((c) => !sameCell(c, partner));
    const q = cellCenter(layout, partner.x, partner.y);
    run.fromPx = { ...q };
    run.toPx = { ...q };
    run.animT = 1;
    run.moving = false;
    particles.burst(q.x, q.y, '#57d8c9', 30, 160);
    particles.floatText(q.x, q.y - layout.cell * 0.6, 'MOON WELL', '#57d8c9');
    sound.well();
    awardFeats(feats.onEvent('well', run));
    reveal();
    showToast(hud, 'The moon well swaps you across the maze.');
    return;
  }
  if (!partner) run.wellArmed = true;

  // The gate itself.
  if (sameCell(run.player, run.maze.gate)) {
    if (run.gateOpen) {
      winFloor();
    } else if (run.gateToastCooldown <= 0) {
      run.gateToastCooldown = 2.5;
      showToast(hud, `Sealed. The Sun Gate wants ${run.embersTotal - run.embersGot} more ember(s).`);
      sound.bump();
    }
  }
  updateRunHud(hud, run, save);
}

/** Floor cleared: stars, records, feats, fanfare, the win card. */
function winFloor() {
  if (run.won) return;
  run.won = true;
  run.timerRunning = false;
  mode = 'won';
  run.stars = starsFor(run.steps, run.par);
  run.timeMs = run.elapsedMs;
  run.floorIndex = run.endlessDepth > 0 ? 99 : run.floorIndex;

  let improved = { stars: false, time: false, steps: false };
  let depthRecord = false;
  if (run.endlessDepth > 0) {
    depthRecord = recordEndless(save, run.endlessDepth, run.timeMs);
  } else {
    improved = recordFloor(save, run.floorIndex, {
      stars: run.stars, timeMs: run.timeMs, steps: run.steps,
    });
  }
  const newFeats = feats.onFloorCleared(run, totalStars(save));
  storeSave(save);

  const g = cellCenter(layout, run.maze.gate.x, run.maze.gate.y);
  particles.burst(g.x, g.y, '#ffd66e', 70, 230);
  particles.burst(g.x, g.y, '#57d8c9', 36, 170);
  sound.win(run.floorIndex === 4 || run.endlessDepth > 0);

  const finale = run.floorIndex === 4;
  $('win-title').textContent = run.endlessDepth > 0
    ? `☾ Endless floor ${run.endlessDepth} cleared!`
    : finale ? '☀ Dawn! All five labyrinths cleared!' : `Floor ${run.floorIndex + 1} cleared!`;
  $('win-sub').textContent = run.endlessDepth > 0
    ? 'The night deepens. Endless Night floor ' + (run.endlessDepth + 1) + ' is already growing.'
    : finale
      ? 'The wick did its work. Endless Night is unlocked — how deep can you go?'
      : `${run.spec.name} is behind you. ${FLOORS[run.floorIndex + 1].name} waits below.`;
  $('win-stars').innerHTML =
    '★'.repeat(run.stars) + `<span class="off">${'★'.repeat(3 - run.stars)}</span>`;
  $('win-time').textContent = formatTime(run.timeMs);
  $('win-steps').textContent = `${run.steps} / ${run.par}`;
  $('win-explored').textContent = `${Math.round(run.exploredRatio * 100)}%`;
  $('win-total').textContent = `★ ${totalStars(save)}/${TOTAL_STARS}`;
  $('win-feats').innerHTML = newFeats.length > 0
    ? newFeats.map((f) => `<div class="feat got"><span class="dot">✦</span><span><b>${f.name}</b> — ${f.desc}</span></div>`).join('')
    : `<div class="feat"><span class="dot">○</span><span>Feats held: <b>${save.feats.length}/${FEATS.length}</b> — the panel lists the rest.</span></div>`;
  $('win-best').textContent = run.endlessDepth > 0
    ? (depthRecord ? 'New deepest Endless Night floor!' : `Deepest Endless Night floor: ${save.endlessBest}.`)
    : improved.time && improved.stars
      ? 'New best time and new best stars on this floor!'
      : improved.time ? 'New best time on this floor!'
        : improved.stars ? 'New best stars on this floor!'
          : `Best here: ${'★'.repeat(save.bestStars[run.floorIndex])} · ${formatTime(save.bestTimeMs[run.floorIndex] ?? run.timeMs)}`;
  $('btn-win-next').textContent = run.endlessDepth > 0
    ? `Descend to endless ${run.endlessDepth + 1} →`
    : finale ? '☾ Enter Endless Night →' : `Next floor: ${FLOORS[run.floorIndex + 1].name} →`;
  $('overlay-win').classList.remove('hidden');
  awardFeats(newFeats);
  refreshPanels();
}

/** Spark hint: burn a charge, light the true path to the next objective. */
function useSpark() {
  if (mode !== 'playing' || !run || run.won) return;
  if (run.sparksLeft <= 0) {
    showToast(hud, 'No sparks left on this floor. Chalk and the map must do.');
    return;
  }
  const targets = run.maze.embers.filter((e) => !e.taken);
  const goal = targets.length > 0
    ? targets.sort((a, b) => run.maze.distance(run.player, a) - run.maze.distance(run.player, b))[0]
    : run.maze.gate;
  const path = run.maze.pathBetween(run.player, goal);
  if (!path || path.length < 2) return;
  run.sparksLeft--;
  run.sparksUsed++;
  run.hintPath = path;
  run.hintLeft = 3.2;
  sound.spark();
  showToast(hud, targets.length > 0
    ? `The spark shows the way to an ember (${path.length - 1} steps).`
    : `The spark shows the way to the Sun Gate (${path.length - 1} steps).`);
  updateRunHud(hud, run, save);
}

/** Chalk a cell (default: the bearer's) so a dead end is paid for once. */
function toggleChalk(cell = run?.player) {
  if (mode !== 'playing' || !run || !cell) return;
  const k = key(cell.x, cell.y);
  if (run.chalk.has(k)) {
    run.chalk.delete(k);
  } else {
    run.chalk.add(k);
    const p = cellCenter(layout, cell.x, cell.y);
    particles.puff(p.x, p.y);
    sound.chalk();
  }
  run.chalkCount = run.chalk.size;
  awardFeats(feats.onEvent('chalk', run));
  updateRunHud(hud, run, save);
}

/** Click-to-walk: pathfind through corridors (and wells) and stroll there. */
function walkTo(cell) {
  if (mode !== 'playing' || !run || run.won) return;
  const path = run.maze.pathBetween(run.player, cell);
  if (!path || path.length < 2) return;
  run.autoPath = path.slice(1);
  sound.click();
}

function directionTo(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 1 && dy === 0) return 'east';
  if (dx === -1 && dy === 0) return 'west';
  if (dx === 0 && dy === 1) return 'south';
  if (dx === 0 && dy === -1) return 'north';
  return null;
}

/** Advance click-to-walk by one cell when the bearer is idle. */
function followAutoPath() {
  if (!run || run.autoPath.length === 0 || run.animT < 1) return;
  const next = run.autoPath[0];
  if (sameCell(next, run.player)) {
    run.autoPath.shift();
    return;
  }
  const dir = directionTo(run.player, next);
  if (dir) {
    run.autoPath.shift();
    tryStep(dir, { countBump: false });
  } else if (run.maze.wellPartner(run.player.x, run.player.y)) {
    // The path's next cell is the well twin; stepping in already swapped us,
    // so just drop it and keep walking from the far side.
    run.autoPath.shift();
  } else {
    run.autoPath = [];
  }
}

/** Instant walk along a path — used by screenshot staging and tests only. */
function walkCellsInstant(cells) {
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (sameCell(cell, run.player)) continue;
    const dir = directionTo(run.player, cell);
    if (dir) run.facing = dir;
    run.player = { x: cell.x, y: cell.y };
    run.timerRunning = true;
    const p = cellCenter(layout, cell.x, cell.y);
    run.fromPx = { ...p };
    run.toPx = { ...p };
    run.animT = 1;
    arrive({ countStep: true });
    if (run.won) break;
    // A moon well may have swapped us onto a later cell of this very path
    // (the path's well edge). Skip ahead to it instead of walking back.
    const ahead = cells.findIndex((c, j) => j > i && sameCell(c, run.player));
    if (ahead > i) i = ahead;
  }
  updateRunHud(hud, run, save);
}

// ------------------------------------------------------------------ title
function buildTitle() {
  const diffRow = $('difficulty-row');
  diffRow.innerHTML = '';
  for (const d of DIFFICULTIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = d.name;
    btn.title = d.blurb;
    btn.className = save.difficulty === d.id ? 'on' : '';
    btn.addEventListener('click', () => {
      save.difficulty = d.id;
      storeSave(save);
      sound.click();
      buildTitle();
      showToast(hud, `${d.name}: ${d.blurb}`);
    });
    diffRow.appendChild(btn);
  }
  const pick = $('floorpick');
  pick.innerHTML = '';
  FLOORS.forEach((floor, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = i === selectedFloor ? 'on' : '';
    btn.innerHTML = `<b>${i + 1} · ${floor.name}</b><small>${floor.w}×${floor.h} · ` +
      `${'★'.repeat(save.bestStars[i] || 0)}${'☆'.repeat(3 - (save.bestStars[i] || 0))}` +
      `${save.bestTimeMs[i] == null ? '' : ` · ${formatTime(save.bestTimeMs[i])}`}</small>`;
    btn.title = floor.blurb;
    btn.addEventListener('click', () => {
      selectedFloor = i;
      sound.click();
      buildTitle();
    });
    pick.appendChild(btn);
  });
  $('title-feats').textContent = FEATS.map((f) =>
    `${save.feats.includes(f.id) ? '✦' : '○'} ${f.name}`).join(' · ');
  $('title-best').innerHTML =
    `Stars <b>★ ${totalStars(save)}/${TOTAL_STARS}</b> · Feats <b>${save.feats.length}/${FEATS.length}</b>` +
    (save.endlessBest > 0 ? ` · Endless best <b>floor ${save.endlessBest}</b>` : '');
  const endlessBtn = $('btn-endless');
  endlessBtn.disabled = !save.campaignDone;
  endlessBtn.textContent = save.campaignDone
    ? `☾ Endless Night${save.endlessBest > 0 ? ` (best floor ${save.endlessBest})` : ''}`
    : '☾ Endless Night — clear floor 5 to unlock';
  $('title-bestline').innerHTML = save.campaignDone
    ? 'Dawn reached once already. The Long Night keeps growing — beat par, ink the map, earn the last feats.'
    : 'Best times, stars and feats are saved on this device. No network, no account — just the wick.';
}

function showTitle() {
  mode = 'title';
  $('overlay-win').classList.add('hidden');
  $('overlay-help').classList.add('hidden');
  helpOpen = false;
  buildTitle();
  $('overlay-title').classList.remove('hidden');
}

// ------------------------------------------------------------------ input
const input = bindInput(canvas, {
  onDirection(dir) {
    sound.ensure();
    if (mode === 'playing' && run) {
      run.autoPath = [];
      tryStep(dir);
    }
  },
  onAction(action) {
    sound.ensure();
    if (action === 'spark') useSpark();
    else if (action === 'chalk') toggleChalk();
    else if (action === 'restart' && run) {
      startFloor(run.floorIndex === 99 ? 0 : run.floorIndex,
        { endlessDepth: run.endlessDepth, seed: run.seed });
    } else if (action === 'new' && run) {
      startFloor(run.floorIndex === 99 ? 0 : run.floorIndex,
        { endlessDepth: run.endlessDepth, seed: freshSeed() });
    } else if (action === 'mute') toggleMute();
    else if (action === 'help') toggleHelp();
    else if (action === 'escape') {
      if (helpOpen) toggleHelp();
      else showTitle();
    } else if (action === 'confirm') {
      if (mode === 'title') startFloor(selectedFloor);
      else if (mode === 'won') nextAfterWin();
    }
  },
  onClickCell(px, py, button) {
    sound.ensure();
    if (mode !== 'playing' || !run || !layout) return;
    const cell = cellAtPixel(layout, run.maze, px, py);
    if (!cell) return;
    if (button === 2) toggleChalk(cell);
    else walkTo(cell);
  },
});

function toggleMute() {
  save.muted = !save.muted;
  sound.setMuted(save.muted);
  storeSave(save);
  refreshPanels();
  showToast(hud, save.muted ? 'Sound off.' : 'Sound on.');
}

function toggleHelp() {
  helpOpen = !helpOpen;
  $('overlay-help').classList.toggle('hidden', !helpOpen);
}

function nextAfterWin() {
  if (!run) return;
  if (run.endlessDepth > 0) startFloor(0, { endlessDepth: run.endlessDepth + 1 });
  else if (run.floorIndex >= 4) startFloor(0, { endlessDepth: 1 });
  else {
    selectedFloor = run.floorIndex + 1;
    startFloor(selectedFloor);
  }
}

$('btn-start').addEventListener('click', () => { sound.ensure(); startFloor(selectedFloor); });
$('btn-endless').addEventListener('click', () => { sound.ensure(); startFloor(0, { endlessDepth: 1 }); });
$('btn-win-next').addEventListener('click', () => { sound.click(); nextAfterWin(); });
$('btn-win-retry').addEventListener('click', () => {
  sound.click();
  startFloor(run.floorIndex === 99 ? 0 : run.floorIndex,
    { endlessDepth: run.endlessDepth, seed: run.seed });
});
$('btn-win-title').addEventListener('click', () => { sound.click(); showTitle(); });
$('btn-help-close').addEventListener('click', toggleHelp);
$('btn-help').addEventListener('click', toggleHelp);
$('btn-hint').addEventListener('click', useSpark);
$('tool-spark').addEventListener('click', useSpark);
$('tool-chalk').addEventListener('click', () => toggleChalk());
$('btn-restart').addEventListener('click', () => {
  if (run) startFloor(run.floorIndex === 99 ? 0 : run.floorIndex,
    { endlessDepth: run.endlessDepth, seed: run.seed });
});
$('btn-new').addEventListener('click', () => {
  if (run) startFloor(run.floorIndex === 99 ? 0 : run.floorIndex,
    { endlessDepth: run.endlessDepth, seed: freshSeed() });
});
$('btn-sound').addEventListener('click', toggleMute);

// ------------------------------------------------------------------- loop
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  clock += dt;
  if (run) {
    run.bumpCooldown = Math.max(0, run.bumpCooldown - dt);
    run.gateToastCooldown = Math.max(0, run.gateToastCooldown - dt);
    if (run.hintLeft > 0) {
      run.hintLeft -= dt;
      if (run.hintLeft <= 0) run.hintPath = null;
    }
    if (mode === 'playing' && run.timerRunning && !run.won) {
      run.elapsedMs += dt * 1000;
    }
    // Movement animation between cells.
    if (run.animT < 1) {
      run.animT = Math.min(1, run.animT + dt / 0.13);
      if (run.animT >= 1) run.moving = false;
    }
    if (mode === 'playing' && !helpOpen) {
      const held = input.currentDirection();
      if (held && run.animT >= 1) tryStep(held, { countBump: false });
      else followAutoPath();
    }
    // The open gate breathes sparks.
    if (run.gateOpen && Math.random() < 0.5) {
      const g = cellCenter(layout, run.maze.gate.x, run.maze.gate.y);
      particles.drift(g.x, g.y + layout.cell * 0.3, '#ffd66e');
    }
    particles.update(dt);
    draw(dt);
    updateRunHud(hud, run, save);
  }
  requestAnimationFrame(frame);
}

function playerPixel() {
  const t = run.animT;
  const ease = t * t * (3 - 2 * t);
  return {
    x: run.fromPx.x + (run.toPx.x - run.fromPx.x) * ease,
    y: run.fromPx.y + (run.toPx.y - run.fromPx.y) * ease,
  };
}

function draw() {
  layout = mazeLayout(viewW, viewH, run.maze);
  ctx.save();
  if (shake > 0.1) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= 0.82;
  } else {
    shake = 0;
  }
  drawMaze(ctx, run.maze, run.spec, layout, {
    width: viewW, height: viewH, time: clock,
    explored: run.explored, chalk: run.chalk,
    playerPx: playerPixel(), facing: run.facing, moving: run.moving,
    gateOpen: run.gateOpen, embersLeft: run.embersTotal - run.embersGot,
    hintPath: run.hintPath, hintLeft: run.hintLeft,
    lightCells: lightCells(), steps: run.steps,
  });
  particles.draw(ctx);
  ctx.restore();
  drawMinimap(minimapCtx, run.maze, {
    explored: run.explored, chalk: run.chalk, player: run.player,
    gateOpen: run.gateOpen, time: clock,
  });
}

// ------------------------------------------------------------------- boot
resize();
startFloor(0); // a live maze behind the poster, so the title has a world
showTitle();
refreshPanels();
requestAnimationFrame(frame);

// Screenshot staging (?shot=cover|title|win|endless) and a small test API.
const api = {
  startFloor, showTitle, useSpark, toggleChalk, walkCellsInstant,
  get run() { return run; },
  get save() { return save; },
  get mode() { return mode; },
  setElapsed(ms) { if (run) { run.elapsedMs = ms; run.timerRunning = true; } },
  refreshPanels, buildTitle,
  storeSave: () => storeSave(save),
};
window.WICK = api;
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) stageShot(shot, api);
