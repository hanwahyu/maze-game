// levels.js — the five labyrinths, the difficulties, and Endless Night.
//
// Difficulty is a ladder with a reason: each floor is bigger, grows more
// loops (so a wrong turn is a choice, not a corridor), the wick's light
// shrinks, and from floor 3 a pair of moon wells offers a risky shortcut.
// Endless Night keeps the same grammar and escalates it forever.

/** The campaign: five named floors, 9x9 up to 25x25, 3 embers each. */
export const FLOORS = [
  {
    name: 'First Wick', w: 9, h: 9, embers: 3, braid: 0.04, wells: 0, light: 3.4,
    palette: { wall: '#2e4a3f', wallTop: '#4d7a5f', floor: '#1c2a44', floorAlt: '#20304e', glow: '#f2b544' },
    blurb: 'A small hedge maze. Learn the wick, the embers, the gate.',
  },
  {
    name: 'Hedge Rows', w: 13, h: 13, embers: 3, braid: 0.07, wells: 0, light: 3.1,
    palette: { wall: '#274036', wallTop: '#47755a', floor: '#1a2947', floorAlt: '#1e3054', glow: '#f2b544' },
    blurb: 'Longer rows, first loops. Chalk earns its keep.',
  },
  {
    name: 'Moonwell Turn', w: 17, h: 17, embers: 3, braid: 0.1, wells: 1, light: 2.9,
    palette: { wall: '#2b3550', wallTop: '#4a5a86', floor: '#182444', floorAlt: '#1c2b52', glow: '#57d8c9' },
    blurb: 'A pair of moon wells swaps you across the dark.',
  },
  {
    name: 'Deep Dark', w: 21, h: 21, embers: 3, braid: 0.13, wells: 1, light: 2.6,
    palette: { wall: '#33294d', wallTop: '#5a4785', floor: '#161f3e', floorAlt: '#1a264a', glow: '#b79cff' },
    blurb: 'Thinner light, longer wrong turns, par bites.',
  },
  {
    name: 'The Sun Gate', w: 25, h: 25, embers: 3, braid: 0.16, wells: 2, light: 2.4,
    palette: { wall: '#5a4238', wallTop: '#9a7458', floor: '#232a4e', floorAlt: '#28325a', glow: '#ffd66e' },
    blurb: 'The last labyrinth. Two well pairs, one gate, dawn beyond.',
  },
];

export const TOTAL_STARS = FLOORS.length * 3; // 15
export const TOTAL_EMBERS = FLOORS.reduce((sum, f) => sum + f.embers, 0); // 15

/** Three difficulties: light radius, spark charges and par generosity. */
export const DIFFICULTIES = [
  { id: 'calm', name: 'Calm Dusk', lightBonus: 0.9, sparks: 5, parSlack: 1.3,
    blurb: 'Wider light, 5 sparks, forgiving par.' },
  { id: 'standard', name: 'Standard Night', lightBonus: 0, sparks: 3, parSlack: 1.15,
    blurb: 'The intended night: 3 sparks, honest par.' },
  { id: 'long', name: 'Long Night', lightBonus: -0.5, sparks: 2, parSlack: 1.0,
    blurb: 'Thin light, 2 sparks, par is the shortest tour.' },
];

export function difficultyById(id) {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}

const ENDLESS_NAMES = [
  'Ashen Rows', 'The Ninth Hedge', 'Salt and Cinder', 'Where Maps End',
  'The Undertow', 'Glasshouse Dark', 'Widow’s Orchard', 'The Long Return',
  'Emberless Deep', 'Night Without Shore',
];

const ENDLESS_PALETTES = [
  { wall: '#2e4a3f', wallTop: '#4d7a5f', floor: '#1a2745', floorAlt: '#1f2f52', glow: '#f2b544' },
  { wall: '#2b3550', wallTop: '#4a5a86', floor: '#172240', floorAlt: '#1b2a4e', glow: '#57d8c9' },
  { wall: '#33294d', wallTop: '#5a4785', floor: '#151e3c', floorAlt: '#192548', glow: '#b79cff' },
  { wall: '#3d2f33', wallTop: '#7a5a4a', floor: '#1a203e', floorAlt: '#202848', glow: '#ffd66e' },
];

/**
 * Endless Night floor n (1-based): grows to 31x31, embers creep from 3 to 5,
 * wells multiply, light thins. Procedural, but with the campaign's grammar.
 */
export function endlessFloor(n) {
  const size = Math.min(31, 15 + n * 2);
  return {
    name: `Endless ${n} · ${ENDLESS_NAMES[(n - 1) % ENDLESS_NAMES.length]}`,
    w: size, h: size,
    embers: Math.min(5, 3 + Math.floor(n / 3)),
    braid: Math.min(0.2, 0.08 + n * 0.012),
    wells: Math.min(3, 1 + Math.floor(n / 3)),
    light: Math.max(1.9, 2.9 - n * 0.09),
    palette: ENDLESS_PALETTES[(n - 1) % ENDLESS_PALETTES.length],
    blurb: 'The night keeps growing. How deep does the wick go?',
    endless: n,
  };
}

/** Stars for a finished run: 3 near par, 2 decent, 1 for getting out. */
export function starsFor(steps, par) {
  if (steps <= Math.ceil(par * 1.12)) return 3;
  if (steps <= Math.ceil(par * 1.65)) return 2;
  return 1;
}

/** Format milliseconds as M:SS.t — the run's clock, tenths and all. */
export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 100));
  const minutes = Math.floor(total / 600);
  const seconds = Math.floor((total % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${total % 10}`;
}
