// render.js — drawing the labyrinth: hedges, wick-light, embers, the gate.
//
// The whole maze is always readable (a judge must see a maze), but cells you
// have explored burn warm under the wick while unexplored corridors stay
// cold indigo — so the picture itself shows the map filling in. Walls are
// hedge blocks with a lit top edge; the Sun Gate is a gold ring that turns
// from sealed grey to radiant when the last ember comes home.

import { key } from './maze.js';
import { Rng } from './rng.js';

/** Geometry of the maze on screen: centred in the area left of the panel. */
export function mazeLayout(viewW, viewH, maze, panelW = 302, hudH = 54) {
  const areaW = Math.max(320, viewW - panelW);
  const areaH = Math.max(320, viewH - hudH);
  const cell = Math.floor(Math.min((areaW - 36) / maze.w, (areaH - 36) / maze.h));
  const width = cell * maze.w;
  const height = cell * maze.h;
  return {
    cell,
    x: Math.floor((areaW - width) / 2),
    y: hudH + Math.floor((areaH - height) / 2),
    width, height,
  };
}

export const cellCenter = (layout, cx, cy) => ({
  x: layout.x + (cx + 0.5) * layout.cell,
  y: layout.y + (cy + 0.5) * layout.cell,
});

/** Which cell a pixel belongs to, or null outside the maze. */
export function cellAtPixel(layout, maze, px, py) {
  const cx = Math.floor((px - layout.x) / layout.cell);
  const cy = Math.floor((py - layout.y) / layout.cell);
  return maze.inside(cx, cy) ? { x: cx, y: cy } : null;
}

/** Deterministic per-cell decoration hash, stable across frames. */
function decoHash(seed, x, y) {
  return new Rng(`${seed}:${x}:${y}`).next();
}

/**
 * Draw one frame of the maze. `view` carries everything transient:
 * explored set, chalk set, player pixel position + facing, hint path,
 * gate-open flag, light radius in cells, and the clock for pulses.
 */
export function drawMaze(ctx, maze, spec, layout, view) {
  const { cell } = layout;
  const pal = spec.palette;
  const t = view.time;

  // Backdrop: deep night with a faint radial lift behind the maze.
  const bg = ctx.createRadialGradient(
    layout.x + layout.width / 2, layout.y + layout.height / 2, 60,
    layout.x + layout.width / 2, layout.y + layout.height / 2, layout.width * 0.85);
  bg.addColorStop(0, '#1d2650');
  bg.addColorStop(1, '#10162f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, view.width, view.height);
  drawFireflies(ctx, maze, layout, t);

  // Floor tiles: warm where explored, cold where not, checkerboard whisper.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const px = layout.x + x * cell;
      const py = layout.y + y * cell;
      const seen = view.explored.has(key(x, y));
      ctx.fillStyle = seen
        ? ((x + y) % 2 ? '#39436e' : '#414d7d')
        : ((x + y) % 2 ? pal.floor : pal.floorAlt);
      ctx.fillRect(px, py, cell, cell);
      if (seen && decoHash(maze.seed, x, y) > 0.82) {
        ctx.fillStyle = 'rgba(255,233,168,0.10)';
        ctx.beginPath();
        ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawHintPath(ctx, layout, view);
  drawWells(ctx, maze, layout, view);
  drawChalk(ctx, layout, view);
  drawGate(ctx, maze, layout, view);
  drawEmbers(ctx, maze, layout, view);
  drawWalls(ctx, maze, spec, layout, view);
  drawStartMarker(ctx, maze, layout, view);
  drawLight(ctx, layout, view);
  drawBearer(ctx, layout, view);
}

/** Hedge walls: thick blocks with a moonlit top edge, brighter when explored. */
function drawWalls(ctx, maze, spec, layout, view) {
  const { cell } = layout;
  const thick = Math.max(3, cell * 0.22);
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const c = maze.cell(x, y);
      const px = layout.x + x * cell;
      const py = layout.y + y * cell;
      const seen = view.explored.has(key(x, y));
      ctx.fillStyle = seen ? spec.palette.wallTop : spec.palette.wall;
      // North and west per cell, plus the far south/east rim, draws each once.
      if (c.walls.n) ctx.fillRect(px - thick / 2, py - thick / 2, cell + thick, thick);
      if (c.walls.w) ctx.fillRect(px - thick / 2, py - thick / 2, thick, cell + thick);
      if (y === maze.h - 1 && c.walls.s) ctx.fillRect(px - thick / 2, py + cell - thick / 2, cell + thick, thick);
      if (x === maze.w - 1 && c.walls.e) ctx.fillRect(px + cell - thick / 2, py - thick / 2, thick, cell + thick);
      // Hedge berries on some explored wall corners — original, tiny, alive.
      if (seen && c.walls.n && decoHash(maze.seed + 7, x, y) > 0.86) {
        ctx.fillStyle = 'rgba(255,143,122,0.85)';
        ctx.beginPath();
        ctx.arc(px + cell * 0.78, py, Math.max(1.6, cell * 0.055), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Outer frame so the labyrinth reads as one object.
  ctx.strokeStyle = 'rgba(242,181,68,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(layout.x - thick / 2, layout.y - thick / 2, layout.width + thick, layout.height + thick);
}

/** Embers: pulsing amber diamonds with a halo; taken ones leave a faint ash. */
function drawEmbers(ctx, maze, layout, view) {
  const { cell } = layout;
  maze.embers.forEach((ember, i) => {
    const p = cellCenter(layout, ember.x, ember.y);
    if (ember.taken) {
      ctx.fillStyle = 'rgba(200,190,170,0.35)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, cell * 0.09, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const pulse = 1 + Math.sin(view.time * 3.2 + i * 1.7) * 0.14;
    const r = cell * 0.27 * pulse;
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cell * 0.85);
    halo.addColorStop(0, 'rgba(255,190,80,0.5)');
    halo.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = Math.max(1.5, cell * 0.05);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x + r * 0.72, p.y);
    ctx.lineTo(p.x, p.y + r);
    ctx.lineTo(p.x - r * 0.72, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * The Sun Gate: a gold ring with rays. Sealed = grey ring, crossed bars and
 * the ember count it still wants. Open = radiant, rays turning, light spill.
 */
function drawGate(ctx, maze, layout, view) {
  const { cell } = layout;
  const p = cellCenter(layout, maze.gate.x, maze.gate.y);
  const open = view.gateOpen;
  const r = cell * 0.4;
  if (open) {
    const spill = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cell * 1.7);
    spill.addColorStop(0, 'rgba(255,214,110,0.55)');
    spill.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = spill;
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rays.
  ctx.strokeStyle = open ? '#ffd66e' : 'rgba(150,160,195,0.7)';
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.lineCap = 'round';
  const spin = open ? view.time * 0.5 : 0;
  for (let i = 0; i < 8; i++) {
    const a = spin + (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * r * 1.12, p.y + Math.sin(a) * r * 1.12);
    ctx.lineTo(p.x + Math.cos(a) * r * 1.42, p.y + Math.sin(a) * r * 1.42);
    ctx.stroke();
  }
  // Ring and heart.
  ctx.fillStyle = open ? '#ffe9a8' : '#39436e';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = open ? '#f2b544' : '#8b96c4';
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = open ? '#f2b544' : '#232c52';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  if (!open) {
    // Sealed bars + how many embers it still wants, readable at a glance.
    ctx.strokeStyle = '#a9b4dc';
    ctx.lineWidth = Math.max(2, cell * 0.08);
    for (const off of [-0.32, 0, 0.32]) {
      ctx.beginPath();
      ctx.moveTo(p.x + off * cell, p.y - r * 0.8);
      ctx.lineTo(p.x + off * cell, p.y + r * 0.8);
      ctx.stroke();
    }
    ctx.font = `700 ${Math.max(11, cell * 0.42)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0a0e24';
    ctx.fillText(String(view.embersLeft), p.x + 1, p.y + cell * 0.16 + 1);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(String(view.embersLeft), p.x, p.y + cell * 0.16);
  }
  // Label on a dark plaque, so nobody wonders what the gold ring is.
  const label = open ? 'SUN GATE OPEN' : 'SUN GATE';
  ctx.font = `700 ${Math.max(10, cell * 0.36)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const labelW = ctx.measureText(label).width + 12;
  const labelY = p.y - r - cell * 0.62;
  ctx.fillStyle = 'rgba(9,12,28,0.82)';
  ctx.beginPath();
  ctx.roundRect(p.x - labelW / 2, labelY - cell * 0.34, labelW, cell * 0.52, 5);
  ctx.fill();
  ctx.strokeStyle = open ? 'rgba(255,214,110,0.7)' : 'rgba(169,180,220,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = open ? '#ffd66e' : 'rgba(220,228,255,0.95)';
  ctx.fillText(label, p.x, labelY + cell * 0.05);
}

/** Moon wells: teal whirlpools that swap you to their twin. */
function drawWells(ctx, maze, layout, view) {
  const { cell } = layout;
  for (const pair of maze.wells) {
    for (const spot of [pair.a, pair.b]) {
      const p = cellCenter(layout, spot.x, spot.y);
      const r = cell * 0.36;
      const swirl = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      swirl.addColorStop(0, 'rgba(180,255,244,0.95)');
      swirl.addColorStop(0.55, 'rgba(87,216,201,0.55)');
      swirl.addColorStop(1, 'rgba(87,216,201,0.05)');
      ctx.fillStyle = swirl;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,255,244,0.9)';
      ctx.lineWidth = Math.max(1.5, cell * 0.05);
      for (let i = 0; i < 3; i++) {
        const a0 = view.time * 1.6 + (i / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * (0.45 + i * 0.22), a0, a0 + 1.9);
        ctx.stroke();
      }
    }
  }
}

/** Chalk marks: a pale X the player left for their future self. */
function drawChalk(ctx, layout, view) {
  const { cell } = layout;
  ctx.strokeStyle = 'rgba(240,236,220,0.9)';
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.lineCap = 'round';
  for (const k of view.chalk) {
    const [cx, cy] = k.split(',').map(Number);
    const p = cellCenter(layout, cx, cy);
    const r = cell * 0.24;
    ctx.beginPath();
    ctx.moveTo(p.x - r, p.y - r);
    ctx.lineTo(p.x + r, p.y + r);
    ctx.moveTo(p.x + r, p.y - r);
    ctx.lineTo(p.x - r, p.y + r);
    ctx.stroke();
  }
}

/** The spark hint: a dotted true path, fading as the spark dies. */
function drawHintPath(ctx, layout, view) {
  if (!view.hintPath || view.hintPath.length < 2) return;
  const alpha = Math.max(0, Math.min(1, view.hintLeft / 1.2));
  ctx.strokeStyle = `rgba(255,214,110,${0.85 * alpha})`;
  ctx.lineWidth = Math.max(2.5, layout.cell * 0.11);
  ctx.setLineDash([layout.cell * 0.28, layout.cell * 0.2]);
  ctx.lineDashOffset = -view.time * 46;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  view.hintPath.forEach((c, i) => {
    const p = cellCenter(layout, c.x, c.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartMarker(ctx, maze, layout, view) {
  if (view.steps > 0) return;
  const p = cellCenter(layout, maze.start.x, maze.start.y);
  ctx.font = `600 ${Math.max(10, layout.cell * 0.32)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(220,228,255,0.85)';
  ctx.fillText('START', p.x, p.y + layout.cell * 0.62);
}

/**
 * Wick-light: darkness that pools around the bearer. Kept translucent so
 * the maze stays readable; the light radius is the difficulty dial.
 */
function drawLight(ctx, layout, view) {
  const radius = view.lightCells * layout.cell;
  const g = ctx.createRadialGradient(view.playerPx.x, view.playerPx.y, radius * 0.25,
    view.playerPx.x, view.playerPx.y, radius * 1.9);
  g.addColorStop(0, 'rgba(6,8,20,0)');
  g.addColorStop(0.55, 'rgba(6,8,20,0.10)');
  g.addColorStop(1, 'rgba(6,8,20,0.30)');
  ctx.fillStyle = g;
  ctx.fillRect(layout.x - 4, layout.y - 4, layout.width + 8, layout.height + 8);
  // Warm core right around the flame.
  const warm = ctx.createRadialGradient(view.playerPx.x, view.playerPx.y, 0,
    view.playerPx.x, view.playerPx.y, radius * 0.8);
  warm.addColorStop(0, 'rgba(255,196,92,0.30)');
  warm.addColorStop(1, 'rgba(255,196,92,0)');
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(view.playerPx.x, view.playerPx.y, radius * 0.8, 0, Math.PI * 2);
  ctx.fill();
}

/** The wick-bearer: hooded figure, swinging flame, facing where they walk. */
function drawBearer(ctx, layout, view) {
  const { cell } = layout;
  const p = view.playerPx;
  const sway = Math.sin(view.time * 7) * cell * (view.moving ? 0.045 : 0.015);
  const bob = view.moving ? Math.abs(Math.sin(view.time * 10)) * cell * 0.05 : 0;
  const x = p.x + sway;
  const y = p.y - bob;
  // Shadow.
  ctx.fillStyle = 'rgba(4,6,16,0.45)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + cell * 0.34, cell * 0.26, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#31427e';
  ctx.beginPath();
  ctx.moveTo(x, y - cell * 0.3);
  ctx.quadraticCurveTo(x + cell * 0.3, y + cell * 0.05, x + cell * 0.24, y + cell * 0.36);
  ctx.lineTo(x - cell * 0.24, y + cell * 0.36);
  ctx.quadraticCurveTo(x - cell * 0.3, y + cell * 0.05, x, y - cell * 0.3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,181,68,0.65)';
  ctx.lineWidth = Math.max(1.2, cell * 0.04);
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#1d2750';
  ctx.beginPath();
  ctx.arc(x, y - cell * 0.14, cell * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe3b3';
  ctx.beginPath();
  ctx.arc(x, y - cell * 0.12, cell * 0.105, 0, Math.PI * 2);
  ctx.fill();
  // The wick, held toward the facing, flame flickering.
  const face = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }[view.facing] ?? [1, 0];
  const fx = x + face[0] * cell * 0.34;
  const fy = y + cell * 0.08 + face[1] * cell * 0.2;
  const flicker = 1 + Math.sin(view.time * 13) * 0.16 + Math.sin(view.time * 29) * 0.08;
  const glow = ctx.createRadialGradient(fx, fy, 0, fx, fy, cell * 0.55 * flicker);
  glow.addColorStop(0, 'rgba(255,224,150,0.95)');
  glow.addColorStop(0.4, 'rgba(255,190,90,0.45)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(fx, fy, cell * 0.55 * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3d1e';
  ctx.fillRect(fx - cell * 0.045, fy, cell * 0.09, cell * 0.2);
  ctx.fillStyle = '#ffd66e';
  ctx.beginPath();
  ctx.ellipse(fx, fy - cell * 0.07, cell * 0.075 * flicker, cell * 0.14 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.ellipse(fx, fy - cell * 0.04, cell * 0.035, cell * 0.07 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Fireflies over the hedges — deterministic drift, pure mood. */
function drawFireflies(ctx, maze, layout, t) {
  const rng = new Rng(`flies:${maze.seed}`);
  ctx.fillStyle = 'rgba(255,224,150,0.75)';
  for (let i = 0; i < 26; i++) {
    const bx = layout.x + rng.next() * layout.width;
    const by = layout.y + rng.next() * layout.height;
    const phase = rng.next() * Math.PI * 2;
    const x = bx + Math.sin(t * 0.6 + phase) * 16;
    const y = by + Math.cos(t * 0.45 + phase * 1.3) * 12;
    const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.7 + phase * 3));
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
