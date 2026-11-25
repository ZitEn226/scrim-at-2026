/**
 * Timeline of the map intro (`MapIntro`) in seconds from the start, shared by the animation and its
 * sound so whooshes, slams and impacts stay in sync. About 28 s in total.
 *
 * Shot 1 (0 → CUT): map name + overhead map card.
 * Shot 2 (DROP): drop-zone dive — the overhead map card tilts flat and zooms in, a HUD scans it, a
 *   red brush circle locks on the drop point, flash.
 * Shot 3 (RUNDOWN): today's four maps as board cards, this match's card circled in red brush.
 * Shot 4 (LINEUP): the three map characters slam in on red brush bars, thorned "TRẬN" + the number
 *   on a red brush bar, then the info bar.
 * Shot 5 (COUNT): 3 · 2 · 1 slam in, then "BẮT ĐẦU!", and the intro fades so OBS shows the game.
 */
export const INTRO_CUT = 7;

const C = INTRO_CUT;

/** drop-zone dive: start, when the target locks onto the drop point, flash that cuts on */
export const DROP = { start: C, lock: C + 3, flash: C + 4.6 };

const R = DROP.flash;
/** today's maps: cards deal in one by one, this match's card gets the brush circle, flash out */
export const RUNDOWN = { start: R, cards: [R + 0.5, R + 0.7, R + 0.9, R + 1.1] as const, pick: R + 2.0, out: R + 6 };

const U = RUNDOWN.out;
/** lineup shot: the three map characters slam in, then "TRẬN", the number and the info bar */
export const LINEUP = {
  start: U,
  chars: [U + 0.3, U + 0.6, U + 0.9] as const,
  word: U + 1.3,
  num: U + 1.7,
  bar: U + 2.4,
  out: U + 7,
};

const K = LINEUP.out;
/** countdown: 3 · 2 · 1, then "BẮT ĐẦU!" */
export const COUNT = { start: K, ticks: [K + 0.2, K + 1.0, K + 1.8] as const, go: K + 2.6 };

/** the whole intro fades out at TOTAL - 0.8 s so OBS shows the game again */
export const INTRO_TOTAL = COUNT.go + 2.2;
