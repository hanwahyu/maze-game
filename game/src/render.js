// render.js — draws the maze, the lantern-bearer, the embers and the Sun Gate.
//
// The maze is drawn whole (walls read instantly), and a warm lantern glow is
// laid over the player so the eye always knows where the light is. The exit
// is a golden Sun Gate: dim and barred while it is sealed, blazing once the
// three embers are home. Nothing here loads an image: every mark is canvas.

/** Where the maze sits on the canvas, given the canvas and the maze size. */
export function mazeLayout(width, height, cols, rows) {
  const topPad = 76; // room for the HUD bar
  const pad = 18;
  const availW = width - pad * 2;
  const availH = height - topPad - pad;
  const cell = Math.max(10, Math.floor(Math.min(availW / cols, availH / rows)));
  const w = cell * cols;
  const h = cell * rows;
  return {
    cell,
    ox: Math.floor((width - w) / 2),
    oy: topPad + Math.floor((availH - h) / 2),
    w,
    h,
  };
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

export function drawMaze(ctx, game, layout, now) {
  const { maze, level, player, particles } = game;
  const { cell, ox, oy, w, h } = layout;
  const pal = level;

  ctx.save();
  // Floor: a quiet checker so corridors read as a path, not a void.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? pal.floor : pal.floorAlt;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  // Start cell: a soft doorstep where the run begins.
  ctx.fillStyle = 'rgba(242, 181, 68, 0.16)';
  ctx.fillRect(ox + maze.start.x * cell + 2, oy + maze.start.y * cell + 2, cell - 4, cell - 4);

  // Embers: pulsing amber diamonds, each with a halo.
  const pulse = 0.75 + 0.25 * Math.sin(now / 280);
  for (const e of maze.embers) {
    if (e.taken) continue;
    const cx = ox + (e.x + 0.5) * cell;
    const cy = oy + (e.y + 0.5) * cell;
    const r = cell * 0.26 * pulse;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.7);
    glow.addColorStop(0, 'rgba(245, 192, 74, 0.55)');
    glow.addColorStop(1, 'rgba(245, 192, 74, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cell * 0.7, cy - cell * 0.7, cell * 1.4, cell * 1.4);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f7c44e';
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-r * 0.45, -r * 0.45, r * 0.9, r * 0.9);
    ctx.restore();
  }

  // The Sun Gate: the way out. Sealed it is dim and barred; open it blazes.
  const gx = ox + (maze.exit.x + 0.5) * cell;
  const gy = oy + (maze.exit.y + 0.5) * cell;
  const open = game.embersLeft === 0;
  const gatePulse = open ? 0.8 + 0.2 * Math.sin(now / 240) : 1;
  const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, cell * (open ? 1.1 : 0.6));
  gg.addColorStop(0, open ? `rgba(255, 214, 110, ${0.75 * gatePulse})` : 'rgba(180, 160, 110, 0.25)');
  gg.addColorStop(1, 'rgba(255, 214, 110, 0)');
  ctx.fillStyle = gg;
  ctx.fillRect(gx - cell * 1.1, gy - cell * 1.1, cell * 2.2, cell * 2.2);
  ctx.beginPath();
  ctx.arc(gx, gy, cell * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = open ? '#ffd66e' : '#8a7a52';
  ctx.fill();
  ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.strokeStyle = open ? '#fff3c4' : '#6b5f42';
  ctx.stroke();
  // Sun rays while open; bars while sealed.
  ctx.strokeStyle = open ? '#ffe9a8' : '#6b5f42';
  ctx.lineWidth = Math.max(1.5, cell * 0.05);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (open ? now / 3000 : 0);
    const r1 = cell * 0.38;
    const r2 = cell * (open ? 0.52 : 0.46);
    ctx.beginPath();
    ctx.moveTo(gx + Math.cos(a) * r1, gy + Math.sin(a) * r1);
    ctx.lineTo(gx + Math.cos(a) * r2, gy + Math.sin(a) * r2);
    ctx.stroke();
  }
  if (!open) {
    // Ember slots on the sealed gate: filled dots show what is still missing.
    for (let i = 0; i < 3; i++) {
      const sx = gx + (i - 1) * cell * 0.22;
      const sy = gy + cell * 0.52;
      ctx.beginPath();
      ctx.arc(sx, sy, cell * 0.06, 0, Math.PI * 2);
      ctx.fillStyle = i < 3 - game.embersLeft ? '#f7c44e' : 'rgba(255,255,255,0.25)';
      ctx.fill();
    }
  }

  // Walls: thick strokes with a lit top edge, so the maze reads at a glance.
  ctx.lineCap = 'square';
  const wallW = Math.max(3, Math.round(cell * 0.16));
  for (let y = 0; y < maze.rows; y++) {
    for (const x of range(maze.cols)) {
      const c = maze.cells[y][x];
      const px = ox + x * cell;
      const py = oy + y * cell;
      ctx.strokeStyle = pal.wall;
      ctx.lineWidth = wallW;
      if (c.walls.north) line(ctx, px, py, px + cell, py);
      if (c.walls.south) line(ctx, px, py + cell, px + cell, py + cell);
      if (c.walls.west) line(ctx, px, py, px, py + cell);
      if (c.walls.east) line(ctx, px + cell, py, px + cell, py + cell);
      // A lit top edge on the north and west walls gives the walls depth.
      ctx.strokeStyle = pal.wallTop;
      ctx.lineWidth = Math.max(1, Math.round(wallW * 0.35));
      if (c.walls.north) line(ctx, px, py + wallW * 0.5, px + cell, py + wallW * 0.5);
      if (c.walls.west) line(ctx, px + wallW * 0.5, py, px + wallW * 0.5, py + cell);
    }
  }
  // A frame around the whole maze.
  ctx.strokeStyle = pal.wallTop;
  ctx.lineWidth = 2;
  ctx.strokeRect(ox - 1, oy - 1, w + 2, h + 2);

  // The lantern-bearer: a warm glow, then a small hooded figure with a lamp.
  const p = player.pixel(cell, ox, oy);
  const sway = Math.sin(player.bob / 300) * cell * 0.03;
  const glowR = cell * (1.6 + 0.1 * Math.sin(now / 350));
  const lg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
  lg.addColorStop(0, 'rgba(255, 200, 90, 0.34)');
  lg.addColorStop(0.6, 'rgba(255, 180, 70, 0.12)');
  lg.addColorStop(1, 'rgba(255, 180, 70, 0)');
  ctx.fillStyle = lg;
  ctx.fillRect(p.x - glowR, p.y - glowR, glowR * 2, glowR * 2);
  // Body: a deep-blue cloak.
  ctx.fillStyle = '#2c3a6e';
  ctx.beginPath();
  ctx.arc(p.x + sway, p.y + cell * 0.08, cell * 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#1d2750';
  ctx.beginPath();
  ctx.arc(p.x + sway, p.y - cell * 0.08, cell * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(p.x + sway, p.y - cell * 0.08, cell * 0.07, 0, Math.PI * 2);
  ctx.fill();
  // The lamp, held out in front, swinging gently.
  const lampX = p.x + sway + (player.facing === 'west' ? -cell * 0.26 : player.facing === 'east' ? cell * 0.26 : 0);
  const lampY = p.y + cell * 0.1 + (player.facing === 'north' ? -cell * 0.12 : player.facing === 'south' ? cell * 0.12 : 0);
  const lampGlow = ctx.createRadialGradient(lampX, lampY, 0, lampX, lampY, cell * 0.45);
  lampGlow.addColorStop(0, 'rgba(255, 220, 130, 0.9)');
  lampGlow.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(lampX, lampY, cell * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd66e';
  ctx.beginPath();
  ctx.arc(lampX, lampY, cell * 0.09, 0, Math.PI * 2);
  ctx.fill();

  // Particles: sparks from pickups and the win burst.
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function* range(n) {
  for (let i = 0; i < n; i++) yield i;
}

/** A soft vignette over the whole canvas, for the dusk mood. */
export function drawVignette(ctx, width, height) {
  const g = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.45,
    width / 2, height / 2, Math.max(width, height) * 0.75,
  );
  g.addColorStop(0, 'rgba(6, 8, 18, 0)');
  g.addColorStop(1, 'rgba(6, 8, 18, 0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}
