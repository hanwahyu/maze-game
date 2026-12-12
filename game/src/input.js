// input.js — keyboard and mouse, translated into game intentions.
//
// Hold a direction to keep walking (the game polls held keys each frame, so
// movement answers at once and never waits for key-repeat). Clicking a
// corridor asks the game to walk there; right-click chalks. Every binding
// is listed on the poster and in the panel — no secret controls.

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

/**
 * Wire input. `handlers` supplies: onDirection(dir) for a fresh press,
 * onAction(name) for f/c/r/n/m/h/escape/enter, onClickCell(px,py,button).
 * Returns {held: Set of direction names, destroy()}.
 */
export function bindInput(canvas, handlers) {
  const held = new Set();
  const heldOrder = [];

  const onKeyDown = (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.has(dir)) {
        held.add(dir);
        heldOrder.push(dir);
        handlers.onDirection?.(dir);
      }
      return;
    }
    const actions = {
      KeyF: 'spark', KeyC: 'chalk', KeyR: 'restart', KeyN: 'new',
      KeyM: 'mute', KeyH: 'help', Escape: 'escape', Enter: 'confirm',
      Space: 'confirm',
    };
    const action = actions[event.code];
    if (action && !event.repeat) {
      if (action === 'confirm') event.preventDefault();
      handlers.onAction?.(action);
    }
  };

  const onKeyUp = (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      held.delete(dir);
      const i = heldOrder.indexOf(dir);
      if (i >= 0) heldOrder.splice(i, 1);
    }
  };

  const onBlur = () => {
    held.clear();
    heldOrder.length = 0;
  };

  const onPointerDown = (event) => {
    const rect = canvas.getBoundingClientRect();
    handlers.onClickCell?.(
      event.clientX - rect.left,
      event.clientY - rect.top,
      event.button,
    );
  };

  const onContextMenu = (event) => event.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    held,
    /** Most recently pressed still-held direction, or null. */
    currentDirection() {
      return heldOrder.length > 0 ? heldOrder[heldOrder.length - 1] : null;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
