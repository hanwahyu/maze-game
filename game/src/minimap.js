// minimap.js — the map that fills as you go.
//
// The minimap shows only what the lantern-bearer has seen: a cell is drawn
// once the player has stood in it (or next to it), so the map grows with the
// run. The player is a bright dot, the Sun Gate a gold dot once its cell is
// seen, and an ember a small amber dot once its cell is seen. Unseen cells
// stay dark — the map is a record of where you have been, not a spoiler.

/** Draw the minimap in the top-right of the canvas; returns its rectangle. */
export function drawMinimap(ctx, game, canvasWidth) {
  const { maze, player } = game;
  const size = 168;
  const pad = 14;
  const x0 = canvasWidth - size - pad;
  const y0 = 92; // clear of the 56px HUD bar
  const cell = size / Math.max(maze.cols, maze.rows);
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  const ox = x0 + (size - w) / 2;
  const oy = y0 + (size - h) / 2;

  ctx.save();
  // Panel.
  ctx.fillStyle = 'rgba(10, 14, 30, 0.82)';
  roundRect(ctx, x0 - 8, y0 - 26, size + 16, size + 34, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 181, 68, 0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x0 - 8, y0 - 26, size + 16, size + 34, 10);
  ctx.stroke();
  ctx.fillStyle = '#e8dcc0';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('M A P', x0 - 2, y0 - 14);

  // Seen cells: floor where explored, walls as thin dark lines.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!game.seen[y][x]) continue;
      ctx.fillStyle = 'rgba(120, 140, 200, 0.5)';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = 'rgba(8, 12, 26, 0.9)';
  ctx.lineWidth = 1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!game.seen[y][x]) continue;
      const c = maze.cells[y][x];
      const px = ox + x * cell;
      const py = oy + y * cell;
      ctx.beginPath();
      if (c.walls.north) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (c.walls.south) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (c.walls.west) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (c.walls.east) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }
  // Embers and the gate, only where their cell has been seen.
  for (const e of maze.embers) {
    if (e.taken || !game.seen[e.y][e.x]) continue;
    ctx.fillStyle = '#f7c44e';
    ctx.fillRect(ox + (e.x + 0.5) * cell - 2, oy + (e.y + 0.5) * cell - 2, 4, 4);
  }
  if (game.seen[maze.exit.y][maze.exit.x]) {
    ctx.fillStyle = game.embersLeft === 0 ? '#ffd66e' : '#8a7a52';
    ctx.beginPath();
    ctx.arc(ox + (maze.exit.x + 0.5) * cell, oy + (maze.exit.y + 0.5) * cell, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // The player: a bright dot with a soft ring.
  const px = ox + (player.cell.x + 0.5) * cell;
  const py = oy + (player.cell.y + 0.5) * cell;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2b544';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  return { x: x0 - 8, y: y0 - 26, w: size + 16, h: size + 34 };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
