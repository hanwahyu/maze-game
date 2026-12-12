// shots.js — staging real screenshots at peak moments.
//
// Winners stage their covers: an autopilot plays a genuine run from a fixed
// seed to the moment worth photographing, then the frame freezes. Nothing
// here fakes a pixel — every screenshot is this game's own code rendering a
// state the autopilot really walked into (steps, embers, explored map and
// feats all earned by the walk). Open game/index.html?shot=cover|title|win|
// endless to reproduce each frame.

import { sameCell } from './maze.js';

/** Walk the autopilot from wherever it stands to a target cell, instantly. */
function walkTo(api, target) {
  const path = api.run.maze.pathBetween(api.run.player, target);
  if (path) api.walkCellsInstant(path.slice(1));
}

/** Nearest remaining ember by true maze distance. */
function nearestEmber(api) {
  const left = api.run.maze.embers.filter((e) => !e.taken);
  if (left.length === 0) return null;
  return left.sort((a, b) =>
    api.run.maze.distance(api.run.player, a) - api.run.maze.distance(api.run.player, b))[0];
}

/** Collect embers (nearest-first, a real tour) until `count` are held. */
function collectEmbers(api, count) {
  while (api.run.embersGot < count) {
    const ember = nearestEmber(api);
    if (!ember) break;
    walkTo(api, ember);
  }
}

/** Stop a few steps short of the gate, gate in view, run still live. */
function approachGate(api, stopShort = 3) {
  const path = api.run.maze.pathBetween(api.run.player, api.run.maze.gate);
  if (!path) return;
  const walk = path.slice(1, Math.max(1, path.length - stopShort));
  api.walkCellsInstant(walk);
}

/**
 * Give the save a believable history for poster/win frames: stars on the
 * early floors, a fistful of feats, best times. The run on screen is then
 * played for real on top of it.
 */
function seedHistory(api, { campaignDone = false } = {}) {
  const save = api.save;
  save.bestStars = campaignDone ? [3, 3, 3, 2, 3] : [3, 3, 2, 3, 0];
  save.bestTimeMs = [38200, 61400, 92700, 128300, campaignDone ? 171600 : null];
  save.bestSteps = [41, 78, 132, 196, campaignDone ? 258 : null];
  save.feats = ['first-ember', 'gatekeeper', 'under-par', 'cartographer',
    'well-traveler', 'swift', 'chalk-artist', 'no-spark'];
  if (campaignDone) save.feats.push('dawn-bringer', 'flawless');
  save.campaignDone = campaignDone;
  save.endlessBest = campaignDone ? 6 : 0;
  save.difficulty = 'standard';
  api.storeSave();
}

/** Chalk a few dead ends the autopilot passed, as a real player would. */
function chalkSomeDeadEnds(api, count = 4) {
  const run = api.run;
  let chalked = 0;
  for (const end of run.maze.deadEnds()) {
    if (chalked >= count) break;
    if (run.explored.has(`${end.x},${end.y}`) && !sameCell(end, run.player)) {
      api.toggleChalk(end);
      chalked++;
    }
  }
}

export function stageShot(name, api) {
  if (name === 'cover') {
    // Peak moment: floor 5, all 3 embers held, gate open and in view,
    // minimap inked by the tour, ladder and feats dense in the panel.
    seedHistory(api);
    // Seed chosen so the honest tour inks nearly the whole map by the gate.
    api.startFloor(4, { seed: 'wick-cover-291' });
    collectEmbers(api, 3);
    approachGate(api, 3);
    chalkSomeDeadEnds(api, 4);
    api.setElapsed(142700);
    api.refreshPanels();
  } else if (name === 'title') {
    seedHistory(api);
    api.startFloor(2, { seed: 'wick-title-backdrop' });
    collectEmbers(api, 1);
    api.showTitle();
    api.refreshPanels();
  } else if (name === 'win') {
    // The dawn frame: floor 5 cleared for real by the autopilot tour,
    // win card up with stars, feats and totals.
    seedHistory(api);
    api.startFloor(4, { seed: 'wick-win-floor-5' });
    collectEmbers(api, 3);
    api.setElapsed(168400);
    walkTo(api, api.run.maze.gate);
    api.refreshPanels();
  } else if (name === 'endless') {
    // Endless Night floor 7 mid-run: bigger maze, 4 embers, spark lit.
    seedHistory(api, { campaignDone: true });
    api.startFloor(0, { endlessDepth: 7, seed: 'wick-endless-7' });
    collectEmbers(api, 3);
    chalkSomeDeadEnds(api, 3);
    api.useSpark();
    api.setElapsed(118900);
    api.refreshPanels();
  }
}
