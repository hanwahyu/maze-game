// input.js — keyboard and mouse, both of which can play the whole game.
//
// Keys: arrows or WASD to walk, R to restart the level, N for a fresh maze,
// M to mute, H for help, Enter or Space to start from the title screen.
// Mouse: click a neighbouring open cell to step into it, and click the HUD
// buttons (they are real <button> elements, so they work with a mouse and
// with a keyboard's Tab + Enter too). A held key repeats through the operating
// system's key repeat, and each repeat is one more step — walking feels like
// holding a direction down.

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
  ArrowRight: 'east', KeyD: 'east',
};

/** Wire the game's keyboard and mouse. `game` is the LanternMaze instance. */
export function attachInput(game) {
  const canvas = game.canvas;
  let heldDir = null;
  let heldTimer = null;

  function press(dirName) {
    game.sounds.ensure();
    game.step(dirName);
  }

  // Hold-to-walk: after a short pause, keep stepping in the held direction.
  function holdStart(dirName) {
    holdStop();
    heldDir = dirName;
    heldTimer = setTimeout(function tick() {
      if (!heldDir) return;
      if (game.state !== 'playing') { holdStop(); return; }
      game.step(heldDir);
      heldTimer = setTimeout(tick, 135);
    }, 260);
  }
  function holdStop() {
    heldDir = null;
    if (heldTimer) clearTimeout(heldTimer);
    heldTimer = null;
  }

  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Tab') return; // let focus move between buttons
    const dir = KEY_DIRS[ev.code];
    if (dir) {
      ev.preventDefault();
      if (game.state === 'title' || game.state === 'won') {
        if (ev.code === 'Enter' || ev.code === 'Space') return;
        return; // arrows do nothing on the overlays
      }
      if (ev.repeat) {
        // A held key: step at once, then the hold timer takes over.
        if (!heldDir) holdStart(dir);
        press(dir);
        return;
      }
      press(dir);
      holdStart(dir);
      return;
    }
    if (ev.code === 'Enter' || ev.code === 'Space') {
      if (game.state === 'title') { ev.preventDefault(); game.startFromTitle(); }
      else if (game.state === 'won') { ev.preventDefault(); game.nextLevel(); }
      return;
    }
    if (ev.code === 'KeyR') { game.restartLevel(); return; }
    if (ev.code === 'KeyN') { game.newMaze(); return; }
    if (ev.code === 'KeyM') { game.toggleMute(); return; }
    if (ev.code === 'KeyH') { game.toggleHelp(); return; }
    if (ev.code === 'Escape') { game.toggleHelp(true); return; }
  });
  window.addEventListener('keyup', (ev) => {
    if (KEY_DIRS[ev.code] && heldDir === KEY_DIRS[ev.code]) holdStop();
  });
  window.addEventListener('blur', holdStop);

  // Mouse: click a neighbouring open cell to walk into it.
  canvas.addEventListener('click', (ev) => {
    if (game.state !== 'playing') return;
    game.sounds.ensure();
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const layout = game.layout;
    if (!layout) return;
    const cx = Math.floor((mx - layout.ox) / layout.cell);
    const cy = Math.floor((my - layout.oy) / layout.cell);
    const p = game.player.cell;
    const dx = cx - p.x;
    const dy = cy - p.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return; // only a neighbour
    const dir = dx === 1 ? 'east' : dx === -1 ? 'west' : dy === 1 ? 'south' : 'north';
    game.step(dir);
  });

  return { holdStop };
}
