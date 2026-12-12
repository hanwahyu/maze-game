// maze.js — growing labyrinths and proving things about them.
//
// A maze is a grid of cells, each with four walls. Growth is an iterative
// recursive backtracker (a spanning tree: exactly one route between any two
// cells), then "braiding" knocks through a share of dead-end walls so later
// floors have loops and route choices. On top of the grid sit the start, the
// Sun Gate, the embers and the moon wells, placed by breadth-first distance
// so the tour is a real walk, and par is the shortest possible tour.

import { Rng } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];
export const DIR_BY_NAME = Object.fromEntries(DIRS.map((d) => [d.name, d]));

export const key = (x, y) => `${x},${y}`;
export const sameCell = (a, b) => a.x === b.x && a.y === b.y;

/** One cell: coordinates plus which of its four walls still stand. */
function makeCell(x, y) {
  return { x, y, walls: { n: true, e: true, s: true, w: true }, visited: false };
}

export class Maze {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.cells = [];
    for (let y = 0; y < h; y++) {
      const row = [];
      for (let x = 0; x < w; x++) row.push(makeCell(x, y));
      this.cells.push(row);
    }
    this.start = { x: 0, y: h - 1 };
    this.gate = { x: w - 1, y: 0 };
    this.embers = [];
    this.wells = []; // [{a:{x,y}, b:{x,y}}] teleport pairs
    this.par = 0;
    this.seed = 0;
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  cell(x, y) {
    return this.inside(x, y) ? this.cells[y][x] : null;
  }

  /** Can the bearer step from (x,y) in direction dir without crossing a wall? */
  canStep(x, y, dir) {
    const c = this.cell(x, y);
    return !!c && !c.walls[dir.wall] && this.inside(x + dir.dx, y + dir.dy);
  }

  /** Open neighbours of a cell, as {x, y, dir}. */
  neighbours(x, y) {
    const out = [];
    for (const dir of DIRS) {
      if (this.canStep(x, y, dir)) out.push({ x: x + dir.dx, y: y + dir.dy, dir });
    }
    return out;
  }

  /** Degree of a cell: 1 is a dead end, 3+ is a junction worth chalking. */
  degree(x, y) {
    return this.neighbours(x, y).length;
  }

  /** The well partner of a cell, or null. Stepping in swaps you across. */
  wellPartner(x, y) {
    for (const pair of this.wells) {
      if (pair.a.x === x && pair.a.y === y) return pair.b;
      if (pair.b.x === x && pair.b.y === y) return pair.a;
    }
    return null;
  }

  /**
   * Breadth-first distances (and parents) from a cell. Moon wells count as
   * one step, because for the bearer they are. Returns {dist, parent} maps
   * keyed "x,y"; unreachable cells are absent.
   */
  bfs(from) {
    const dist = new Map([[key(from.x, from.y), 0]]);
    const parent = new Map();
    const queue = [{ x: from.x, y: from.y }];
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head];
      const d = dist.get(key(cur.x, cur.y));
      const nexts = this.neighbours(cur.x, cur.y).map((n) => ({ x: n.x, y: n.y }));
      const partner = this.wellPartner(cur.x, cur.y);
      if (partner) nexts.push({ x: partner.x, y: partner.y });
      for (const n of nexts) {
        const k = key(n.x, n.y);
        if (!dist.has(k)) {
          dist.set(k, d + 1);
          parent.set(k, cur);
          queue.push(n);
        }
      }
    }
    return { dist, parent };
  }

  /** Shortest path from a to b as a list of cells (a first, b last). */
  pathBetween(a, b) {
    const { dist, parent } = this.bfs(a);
    if (!dist.has(key(b.x, b.y))) return null;
    const path = [{ x: b.x, y: b.y }];
    let cur = b;
    while (!sameCell(cur, a)) {
      cur = parent.get(key(cur.x, cur.y));
      path.push({ x: cur.x, y: cur.y });
    }
    return path.reverse();
  }

  distance(a, b) {
    const { dist } = this.bfs(a);
    return dist.get(key(b.x, b.y)) ?? Infinity;
  }

  /** Every dead end, for ember placement and decoration. */
  deadEnds() {
    const out = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.degree(x, y) === 1) out.push({ x, y });
      }
    }
    return out;
  }
}

/** Knock the wall between two adjacent cells down, from both sides. */
function carve(maze, a, b) {
  const dir = DIRS.find((d) => a.x + d.dx === b.x && a.y + d.dy === b.y);
  if (!dir) return;
  maze.cell(a.x, a.y).walls[dir.wall] = false;
  maze.cell(b.x, b.y).walls[dir.opposite] = false;
}

/**
 * Grow a maze for a floor spec from a seed: backtracker, braid, then place
 * gate, embers and wells by distance, then measure the par tour.
 */
export function growMaze(spec, seed) {
  const rng = new Rng(seed);
  const maze = new Maze(spec.w, spec.h);
  maze.seed = seed;

  // --- recursive backtracker, iterative so 31x31 never blows the stack ---
  const stack = [{ x: 0, y: spec.h - 1 }];
  maze.cell(0, spec.h - 1).visited = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ x: cur.x + dir.dx, y: cur.y + dir.dy }))
      .filter((n) => maze.inside(n.x, n.y) && !maze.cell(n.x, n.y).visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = rng.pick(options);
    carve(maze, cur, next);
    maze.cell(next.x, next.y).visited = true;
    stack.push(next);
  }

  // --- braid: open a share of dead ends into loops (route choices) ---
  for (const end of rng.shuffle(maze.deadEnds())) {
    if (!rng.chance(spec.braid)) continue;
    const closed = DIRS.filter((dir) => {
      const nx = end.x + dir.dx;
      const ny = end.y + dir.dy;
      return maze.inside(nx, ny) && maze.cell(end.x, end.y).walls[dir.wall];
    });
    if (closed.length > 0) {
      const dir = rng.pick(closed);
      carve(maze, end, { x: end.x + dir.dx, y: end.y + dir.dy });
    }
  }

  placeGate(maze, rng);
  placeEmbers(maze, spec.embers, rng);
  placeWells(maze, spec.wells, rng);
  maze.par = shortestTour(maze);
  return maze;
}

/** The Sun Gate goes far from the start — the farthest reachable corner-ish cell. */
function placeGate(maze, rng) {
  const { dist } = maze.bfs(maze.start);
  let best = -1;
  let candidates = [];
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const d = dist.get(key(x, y)) ?? 0;
      // Prefer the top-right quadrant so the gate reads as "up and out".
      const score = d + (x / maze.w) * 4 - (y / maze.h) * 4;
      if (score > best + 0.001) {
        best = score;
        candidates = [{ x, y }];
      } else if (score > best - 6) {
        candidates.push({ x, y });
      }
    }
  }
  maze.gate = rng.pick(candidates.slice(0, 12));
}

/**
 * Embers spread out: greedily pick the cell whose shortest distance to the
 * start, the gate and the already-placed embers is largest, favouring dead
 * ends — so each ember is a detour worth planning, never a freebie.
 */
function placeEmbers(maze, count, rng) {
  const anchors = [maze.start, maze.gate];
  const fields = anchors.map((a) => maze.bfs(a).dist);
  const taken = new Set([key(maze.start.x, maze.start.y), key(maze.gate.x, maze.gate.y)]);
  maze.embers = [];
  for (let i = 0; i < count; i++) {
    let bestScore = -1;
    let bestCells = [];
    for (let y = 0; y < maze.h; y++) {
      for (let x = 0; x < maze.w; x++) {
        if (taken.has(key(x, y))) continue;
        let nearest = Infinity;
        for (const field of fields) nearest = Math.min(nearest, field.get(key(x, y)) ?? Infinity);
        const score = nearest + (maze.degree(x, y) === 1 ? maze.w * 0.35 : 0) + rng.next() * 2;
        if (score > bestScore) {
          bestScore = score;
          bestCells = [{ x, y }];
        } else if (score > bestScore - 1.5) {
          bestCells.push({ x, y });
        }
      }
    }
    const chosen = rng.pick(bestCells.slice(0, 10));
    maze.embers.push({ x: chosen.x, y: chosen.y, taken: false });
    taken.add(key(chosen.x, chosen.y));
    fields.push(maze.bfs(chosen).dist);
  }
}

/** Moon wells: pairs of distant, unremarkable cells. A shortcut with a price. */
function placeWells(maze, pairs, rng) {
  maze.wells = [];
  const used = new Set([
    key(maze.start.x, maze.start.y), key(maze.gate.x, maze.gate.y),
    ...maze.embers.map((e) => key(e.x, e.y)),
  ]);
  for (let i = 0; i < pairs; i++) {
    const free = [];
    for (let y = 0; y < maze.h; y++) {
      for (let x = 0; x < maze.w; x++) {
        if (!used.has(key(x, y))) free.push({ x, y });
      }
    }
    if (free.length < 2) break;
    const a = rng.pick(free);
    const { dist } = maze.bfs(a);
    const far = free
      .filter((c) => !sameCell(c, a))
      .sort((p, q) => (dist.get(key(q.x, q.y)) ?? 0) - (dist.get(key(p.x, p.y)) ?? 0))
      .slice(0, 14);
    const b = rng.pick(far);
    maze.wells.push({ a, b });
    used.add(key(a.x, a.y));
    used.add(key(b.x, b.y));
  }
}

/**
 * Par: the shortest tour start -> every ember (best order) -> gate, by BFS
 * distance with wells counted. Brute force over ember orders (at most 5).
 */
export function shortestTour(maze) {
  const stops = maze.embers.map((e) => ({ x: e.x, y: e.y }));
  const points = [maze.start, ...stops, maze.gate];
  const matrix = points.map((p) => {
    const { dist } = maze.bfs(p);
    return points.map((q) => dist.get(key(q.x, q.y)) ?? Infinity);
  });
  let best = Infinity;
  const order = stops.map((_, i) => i + 1);
  const visit = (prefix, rest) => {
    if (rest.length === 0) {
      let total = 0;
      let prev = 0;
      for (const idx of [...prefix, points.length - 1]) {
        total += matrix[prev][idx];
        prev = idx;
      }
      best = Math.min(best, total);
      return;
    }
    for (let i = 0; i < rest.length; i++) {
      visit([...prefix, rest[i]], rest.filter((_, j) => j !== i));
    }
  };
  visit([], order);
  return best;
}
