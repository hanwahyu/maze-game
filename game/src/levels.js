// levels.js — the five levels of Lantern Maze, each bigger and darker than the last.
//
// A level is a maze size plus the mood it is lit in. The palette stays one
// family (deep indigo night, warm amber lantern light, gold exit) so the game
// reads as one world; only the accent and the dusk deepen as the mazes grow.

export const LEVELS = [
  {
    name: 'First Light',
    cols: 9,
    rows: 9,
    sky: '#1b2340',
    floor: '#232c4a',
    floorAlt: '#202842',
    wall: '#0e1428',
    wallTop: '#3a4a7d',
    accent: '#f2b544',
  },
  {
    name: 'Hedge Rows',
    cols: 13,
    rows: 13,
    sky: '#182036',
    floor: '#202948',
    floorAlt: '#1d2540',
    wall: '#0d1226',
    wallTop: '#35447a',
    accent: '#f2b544',
  },
  {
    name: 'Twilight Turn',
    cols: 17,
    rows: 17,
    sky: '#151d33',
    floor: '#1e2747',
    floorAlt: '#1b233e',
    wall: '#0c1022',
    wallTop: '#31407a',
    accent: '#f5c04a',
  },
  {
    name: 'Deep Dark',
    cols: 21,
    rows: 21,
    sky: '#121a30',
    floor: '#1c2544',
    floorAlt: '#19203c',
    wall: '#0b0f20',
    wallTop: '#2d3c74',
    accent: '#f5c04a',
  },
  {
    name: 'The Long Night',
    cols: 25,
    rows: 25,
    sky: '#0f162c',
    floor: '#1a2342',
    floorAlt: '#171e3a',
    wall: '#0a0e1e',
    wallTop: '#2a386e',
    accent: '#f7c44e',
  },
];

/** A seed for a level: fixed per level so a shared link always grows the same maze. */
export function levelSeed(levelIndex, salt) {
  return 1000 + levelIndex * 7919 + (salt || 0) * 104729;
}
