// player.js — the lantern-bearer: one cell at a time, sliding smoothly.
//
// The player lives on the grid (cell) but is drawn at a pixel position that
// eases toward the cell it is walking to, so movement reads as a glide rather
// than a teleport. A step only starts when the wall ahead is open and the
// previous slide has finished, which keeps the step counter honest: one step
// is one cell entered, never a half-step.

import { blockedByWall, DIRS } from './maze.js';

export const SLIDE_MS = 110;

export class Player {
  constructor(maze) {
    this.maze = maze;
    this.cell = { x: maze.start.x, y: maze.start.y };
    this.from = { x: maze.start.x, y: maze.start.y };
    this.to = { x: maze.start.x, y: maze.start.y };
    this.slide = 1; // 1 = settled in a cell, 0..1 = mid-slide
    this.facing = 'east';
    this.bob = 0; // lantern sway phase, advanced by the game loop
  }

  get moving() {
    return this.slide < 1;
  }

  /** Try to step one cell in direction `dirName`. Returns true if the step began. */
  tryStep(dirName) {
    if (this.moving) return false;
    const d = DIRS.find((dd) => dd.name === dirName);
    if (!d) return false;
    if (blockedByWall(this.maze.cells, this.cell.x, this.cell.y, dirName)) return false;
    const nx = this.cell.x + d.dx;
    const ny = this.cell.y + d.dy;
    if (nx < 0 || nx >= this.maze.cols || ny < 0 || ny >= this.maze.rows) return false;
    this.from = { x: this.cell.x, y: this.cell.y };
    this.to = { x: nx, y: ny };
    this.cell = { x: nx, y: ny };
    this.slide = 0;
    this.facing = dirName;
    return true;
  }

  /** Advance the slide by dt milliseconds; returns true when a slide just settled. */
  update(dt) {
    this.bob += dt;
    if (this.slide >= 1) return false;
    this.slide = Math.min(1, this.slide + dt / SLIDE_MS);
    return this.slide >= 1;
  }

  /** Pixel position of the lantern, eased between `from` and `to`. */
  pixel(cellSize, ox, oy) {
    const t = this.slide < 1 ? this.slide * this.slide * (3 - 2 * this.slide) : 1;
    const x = this.from.x + (this.to.x - this.from.x) * t;
    const y = this.from.y + (this.to.y - this.from.y) * t;
    return { x: ox + (x + 0.5) * cellSize, y: oy + (y + 0.5) * cellSize };
  }

  reset(maze) {
    this.maze = maze;
    this.cell = { x: maze.start.x, y: maze.start.y };
    this.from = { x: maze.start.x, y: maze.start.y };
    this.to = { x: maze.start.x, y: maze.start.y };
    this.slide = 1;
    this.facing = 'east';
  }
}
