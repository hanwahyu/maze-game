// hud.js — the top bar, the side panel, toasts and feat banners.
//
// DOM over canvas, so numbers stay crisp. The panel is the game's memory:
// minimap, this run's numbers, the five-floor ladder with stars, and the
// twelve feats — every system visible at once, all the time.

import { FLOORS, TOTAL_STARS, formatTime } from './levels.js';
import { FEATS } from './feats.js';
import { totalStars } from './save.js';

const $ = (id) => document.getElementById(id);

export function bindHud() {
  return {
    floor: $('hud-floor'), time: $('hud-time'), steps: $('hud-steps'),
    embers: $('hud-embers'), stars: $('hud-stars'), toast: $('toast'),
    status: $('status'),
    pFloor: $('p-floor'), pTime: $('p-time'), pSteps: $('p-steps'),
    pExplored: $('p-explored'), pBumps: $('p-bumps'), pBack: $('p-back'),
    pBest: $('p-best'), parBar: $('par-bar'), embersRow: $('embers-row'),
    ladder: $('ladder'), featlist: $('featlist'), featCount: $('feat-count'),
    totalStars: $('p-total-stars'), endlessBest: $('p-endless-best'),
    mapNote: $('map-note'),
    sparkBtn: $('tool-spark'), chalkBtn: $('tool-chalk'),
    hintBtn: $('btn-hint'), soundBtn: $('btn-sound'),
    featBanner: $('featbanner'),
  };
}

let toastTimer = null;
/** A short message under the top bar; also spoken to assistive tech. */
export function showToast(hud, message, ms = 2600) {
  hud.toast.textContent = message;
  hud.toast.classList.add('show');
  hud.status.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hud.toast.classList.remove('show'), ms);
}

let featTimer = null;
/** The feat banner: name and promise, low over the maze, then gone. */
export function showFeatBanner(hud, feat) {
  hud.featBanner.querySelector('.n').textContent = `✦ ${feat.name}`;
  hud.featBanner.querySelector('.d').textContent = feat.desc;
  hud.featBanner.classList.add('show');
  hud.status.textContent = `Feat earned: ${feat.name}. ${feat.desc}`;
  clearTimeout(featTimer);
  featTimer = setTimeout(() => hud.featBanner.classList.remove('show'), 3400);
}

const emberIcons = (got, total) =>
  Array.from({ length: total }, (_, i) => (i < got ? '◆' : '○')).join(' ');
const starIcons = (n) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));

/** Refresh every number that changes while walking. Cheap; called per frame-ish. */
export function updateRunHud(hud, run, save) {
  const floorLabel = run.endlessDepth > 0
    ? `☾ ${run.spec.name}`
    : `Floor ${run.floorIndex + 1} · ${run.spec.name}`;
  hud.floor.textContent = floorLabel;
  hud.pFloor.textContent = floorLabel;
  const time = formatTime(run.elapsedMs);
  hud.time.textContent = time;
  hud.pTime.textContent = time;
  hud.steps.textContent = `${run.steps} / par ${run.par}`;
  hud.pSteps.textContent = `${run.steps} / ${run.par}${run.steps > run.par ? ` (+${run.steps - run.par})` : ''}`;
  hud.embers.textContent = `Embers ${emberIcons(run.embersGot, run.embersTotal)}`;
  hud.embersRow.textContent = emberIcons(run.embersGot, run.embersTotal);
  hud.stars.textContent = `★ ${totalStars(save)}/${TOTAL_STARS}`;
  hud.pExplored.textContent = `${Math.round(run.exploredRatio * 100)}%`;
  hud.pBumps.textContent = String(run.bumps);
  hud.pBack.textContent = String(run.backtracks);
  const fill = hud.parBar.querySelector('i');
  fill.style.width = `${Math.min(100, (run.steps / Math.max(1, run.par)) * 100)}%`;
  hud.parBar.classList.toggle('over', run.steps > run.par);
  hud.sparkBtn.textContent = `✦ Spark hint ×${run.sparksLeft}`;
  hud.sparkBtn.disabled = run.sparksLeft <= 0;
  hud.hintBtn.textContent = `✦ Spark ×${run.sparksLeft}`;
  hud.hintBtn.disabled = run.sparksLeft <= 0;
  hud.chalkBtn.textContent = `Chalk mark ×${run.chalkCount} (C)`;
  hud.mapNote.textContent = run.gateOpen
    ? 'The Sun Gate is open — the gold ring on the map is your way out.'
    : `Only corridors you have walked are inked. ${run.embersTotal - run.embersGot} ember(s) still burn somewhere in the blank.`;
  hud.pBest.textContent = run.endlessDepth > 0
    ? (save.endlessBest > 0 ? `depth ${save.endlessBest}` : '—')
    : bestLabel(save, run.floorIndex);
}

function bestLabel(save, floorIndex) {
  const stars = save.bestStars[floorIndex] || 0;
  const time = save.bestTimeMs[floorIndex];
  if (!stars && time == null) return '—';
  return `${starIcons(stars)} · ${time == null ? '—' : formatTime(time)}`;
}

/** The five-floor ladder with stars and best times; click to jump floors. */
export function renderLadder(hud, save, currentFloor, onPick) {
  hud.ladder.innerHTML = '';
  FLOORS.forEach((floor, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `rung${i === currentFloor ? ' on' : ''}`;
    const best = save.bestTimeMs[i];
    btn.innerHTML =
      `<span class="no">${i + 1}</span>` +
      `<span class="nm">${floor.name}<small>${floor.w}×${floor.h} · ${floor.embers} embers` +
      `${best == null ? '' : ` · best ${formatTime(best)}`}</small></span>` +
      `<span class="st">${starIcons(save.bestStars[i] || 0)}</span>`;
    btn.title = floor.blurb;
    btn.addEventListener('click', () => onPick(i));
    hud.ladder.appendChild(btn);
  });
  hud.totalStars.textContent = `★ ${totalStars(save)} / ${TOTAL_STARS}`;
  hud.endlessBest.textContent = save.endlessBest > 0
    ? `floor ${save.endlessBest}` : (save.campaignDone ? 'unlocked' : 'clear floor 5');
}

/** All twelve feats, earned lit, unearned dim — the meta-game at a glance. */
export function renderFeats(hud, save) {
  hud.featlist.innerHTML = '';
  for (const feat of FEATS) {
    const got = save.feats.includes(feat.id);
    const row = document.createElement('div');
    row.className = `feat${got ? ' got' : ''}`;
    row.innerHTML = `<span class="dot">${got ? '✦' : '○'}</span><span><b>${feat.name}</b> — ${feat.desc}</span>`;
    hud.featlist.appendChild(row);
  }
  hud.featCount.textContent = `· ${save.feats.length}/${FEATS.length}`;
}
