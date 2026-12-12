// save.js — what the night remembers between visits.
//
// Best stars, best time and best steps per floor, feats earned, the deepest
// Endless Night floor, difficulty and mute — kept in localStorage (never a
// network request). Every read is defensive: a corrupt or absent save is a
// fresh night, not a crash.

const SAVE_KEY = 'wick-and-gate-save-v1';

export function freshSave() {
  return {
    bestStars: [0, 0, 0, 0, 0],
    bestTimeMs: [null, null, null, null, null],
    bestSteps: [null, null, null, null, null],
    feats: [],
    campaignDone: false,
    endlessBest: 0,
    endlessBestTimeMs: null,
    totalEmbers: 0,
    totalSteps: 0,
    difficulty: 'standard',
    muted: false,
  };
}

export function loadSave(storage = safeStorage()) {
  const base = freshSave();
  if (!storage) return base;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      ...parsed,
      bestStars: pad5(parsed.bestStars, 0),
      bestTimeMs: pad5(parsed.bestTimeMs, null),
      bestSteps: pad5(parsed.bestSteps, null),
      feats: Array.isArray(parsed.feats) ? parsed.feats.filter((f) => typeof f === 'string') : [],
    };
  } catch {
    return base;
  }
}

function pad5(value, fill) {
  const list = Array.isArray(value) ? value.slice(0, 5) : [];
  while (list.length < 5) list.push(fill);
  return list;
}

export function storeSave(save, storage = safeStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false; // private mode, quota — the game plays on regardless
  }
}

function safeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Total campaign stars, 0..15 — the number the poster brags about. */
export function totalStars(save) {
  return save.bestStars.reduce((sum, s) => sum + (s || 0), 0);
}

/**
 * Record a cleared campaign floor. Returns what improved, so the win screen
 * can say "new best time!" honestly instead of always cheering.
 */
export function recordFloor(save, floorIndex, { stars, timeMs, steps }) {
  const improved = { stars: false, time: false, steps: false };
  if (stars > (save.bestStars[floorIndex] || 0)) {
    save.bestStars[floorIndex] = stars;
    improved.stars = true;
  }
  if (save.bestTimeMs[floorIndex] == null || timeMs < save.bestTimeMs[floorIndex]) {
    save.bestTimeMs[floorIndex] = timeMs;
    improved.time = true;
  }
  if (save.bestSteps[floorIndex] == null || steps < save.bestSteps[floorIndex]) {
    save.bestSteps[floorIndex] = steps;
    improved.steps = true;
  }
  if (floorIndex === 4) save.campaignDone = true;
  return improved;
}

/** Record an Endless Night clear; returns true if it is a new depth record. */
export function recordEndless(save, depth, timeMs) {
  let record = false;
  if (depth > save.endlessBest) {
    save.endlessBest = depth;
    record = true;
  }
  if (save.endlessBestTimeMs == null || timeMs < save.endlessBestTimeMs) {
    save.endlessBestTimeMs = timeMs;
  }
  return record;
}
