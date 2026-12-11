// maze.js — builds a perfect maze and places the goal and the embers.
//
// A perfect maze (exactly one route between any two cells) is carved with the
// recursive backtracker over a grid of cells. The exit is the cell farthest
// from the start by breadth-first search, and the three embers are the next
// farthest cells, so collecting them forces a real tour of the maze instead of
// a straight dash. The par is the length of a short route that visits every
// ember and then the exit (greedy nearest-neighbour over BFS distances).

/** A small deterministic PRNG (mulberry32) so a seed always grows the same maze. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Directions: name, delta, and the wall each side of a cell owns. */
export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'north', opposite: 'south' },
  { name: 'south', dx: 0, dy: 1, wall: 'south', opposite: 'north' },
  { name: 'east', dx: 1, dy: 0, wall: 'east', opposite: 'west' },
  { name: 'west', dx: -1, dy: 0, wall: 'west', opposite: 'east' },
];

/** Carve a perfect maze of cols x rows cells. Returns the cell grid. */
export function carveMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ x, y, walls: { north: true, south: true, east: true, west: true }, seen: false });
    }
    cells.push(row);
  }
  // Recursive backtracker, iterative so deep mazes never blow the stack.
  const stack = [{ x: 0, y: 0 }];
  cells[0][0].seen = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const neighbours = [];
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !cells[ny][nx].seen) {
        neighbours.push({ d, nx, ny });
      }
    }
    if (neighbours.length === 0) {
      stack.pop();
      continue;
    }
    const pick = neighbours[Math.floor(rng() * neighbours.length)];
    const cell = cells[cur.y][cur.x];
    const next = cells[pick.ny][pick.nx];
    cell.walls[pick.d.wall] = false;
    next.walls[pick.d.opposite] = false;
    next.seen = true;
    stack.push({ x: pick.nx, y: pick.ny });
  }
  for (const row of cells) for (const c of row) c.seen = false;
  return cells;
}

/** Breadth-first distances from (sx, sy) over the carved passages. */
export function bfsDistances(cells, cols, rows, sx, sy) {
  const dist = Array.from({ length: rows }, () => new Array(cols).fill(-1));
  dist[sy][sx] = 0;
  const queue = [{ x: sx, y: sy }];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const d of DIRS) {
      if (cells[cur.y][cur.x].walls[d.wall]) continue;
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      if (dist[ny][nx] !== -1) continue;
      dist[ny][nx] = dist[cur.y][cur.x] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** Shortest route between two cells as a list of direction names, or null. */
export function shortestPath(cells, cols, rows, from, to) {
  const prev = Array.from({ length: rows }, () => new Array(cols).fill(null));
  const queue = [{ x: from.x, y: from.y }];
  prev[from.y][from.x] = { x: -1, y: -1, dir: null };
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    for (const d of DIRS) {
      if (cells[cur.y][cur.x].walls[d.wall]) continue;
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      if (prev[ny][nx] !== null) continue;
      prev[ny][nx] = { x: cur.x, y: cur.y, dir: d.name };
      queue.push({ x: nx, y: ny });
    }
  }
  if (prev[to.y][to.x] === null) return null;
  const path = [];
  let cur = { x: to.x, y: to.y };
  while (!(cur.x === from.x && cur.y === from.y)) {
    const p = prev[cur.y][cur.x];
    path.unshift(p.dir);
    cur = { x: p.x, y: p.y };
  }
  return path;
}

/** A full maze for one level: cells, start, exit, embers and par. */
export function buildMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = carveMaze(cols, rows, rng);
  const start = { x: 0, y: 0 };
  const dist = bfsDistances(cells, cols, rows, start.x, start.y);
  // Cells ordered farthest-first; the exit is the farthest, the embers the
  // next three farthest, so the tour is long and the embers are spread out.
  const byDistance = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x === start.x && y === start.y) continue;
      byDistance.push({ x, y, d: dist[y][x] });
    }
  }
  byDistance.sort((a, b) => b.d - a.d);
  const exit = { x: byDistance[0].x, y: byDistance[0].y };
  // The embers are the farthest cells, but spread apart: each new ember must
  // sit a good walk away from the ones already placed, so the three are not
  // huddled in one corner and the tour crosses the maze. The bar relaxes
  // until three are found, so a small maze still gets three embers.
  const embers = [];
  const distFrom = (p) => bfsDistances(cells, cols, rows, p.x, p.y);
  const pickedDist = [];
  for (const bar of [10, 6, 3, 0]) {
    for (const c of byDistance) {
      if (embers.length >= 3) break;
      if (c.x === exit.x && c.y === exit.y) continue;
      if (embers.some((e) => e.x === c.x && e.y === c.y)) continue;
      let farEnough = true;
      for (let i = 0; i < embers.length; i++) {
        if (pickedDist[i][c.y][c.x] < bar) { farEnough = false; break; }
      }
      if (!farEnough) continue;
      embers.push({ x: c.x, y: c.y, taken: false });
      pickedDist.push(distFrom({ x: c.x, y: c.y }));
    }
    if (embers.length >= 3) break;
  }
  // Par: a greedy tour start -> nearest ember -> ... -> exit, by BFS length.
  let par = 0;
  let at = start;
  const remaining = embers.map((e) => ({ x: e.x, y: e.y }));
  while (remaining.length > 0) {
    let best = null;
    let bestLen = Infinity;
    for (const e of remaining) {
      const path = shortestPath(cells, cols, rows, at, e);
      if (path && path.length < bestLen) {
        bestLen = path.length;
        best = e;
      }
    }
    par += bestLen;
    at = best;
    remaining.splice(remaining.indexOf(best), 1);
  }
  const tail = shortestPath(cells, cols, rows, at, exit);
  par += tail ? tail.length : 0;
  return { cols, rows, cells, start, exit, embers, par };
}

/** True when the wall of cell (x, y) blocks movement in direction d. */
export function blockedByWall(cells, x, y, dirName) {
  const d = DIRS.find((dd) => dd.name === dirName);
  if (!d) return true;
  return cells[y][x].walls[d.wall];
}
