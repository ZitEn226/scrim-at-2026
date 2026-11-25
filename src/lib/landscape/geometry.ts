/**
 * Pixel geometry of the landscape (1920×1080) OBS poster.
 * Measured from the user's template; re-measure every constant if the image changes.
 */
export const LW = 1920;
export const LH = 1080;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* ----- ranking table ----- */
export const ROW_Y = Array.from({ length: 15 }, (_, i) => 361.5 + 44 * i);
export const ROW_H = 42;
export const RANK_COL: Rect = { x: 672, y: 341, w: 84, h: 658 };
export const TEAM_CELL = { x0: 765, x1: 1317 };
export const ROW_LOGO = { x: 791.5, r: 12.5 };
export const NAME_X = 816;
export const NAME_MAX = 488;
export const COLS = { booyah: 1411, kill: 1589, points: 1777 };
export const COL_W = 150;
export const TABLE: Rect = { x: 672, y: 340, w: 1200, h: 660 };

/* ----- header bars ----- */
export const DATE_BOX = { x0: 294, y0: 234, x1: 482, y1: 279 };
export const CHIPS: Array<[number, number]> = [
  [913, 985],
  [1078, 1150],
  [1243, 1315],
  [1408, 1484],
  [1577, 1653],
  [1746, 1845],
];
export const CHIP_Y0 = 237;
export const CHIP_Y1 = 276;

/* ----- match cards ----- */
export const MATCH_CIRCLES = [
  { x: 77.5, y: 422.5 },
  { x: 383.5, y: 422.5 },
  { x: 77.5, y: 574.5 },
  { x: 383.5, y: 574.5 },
];
export const MATCH_R = 14.5;
/** Winner name starts right after the baked "BOOYAH!" label. */
export const MATCH_NAME_X = [174, 480, 174, 480];
export const MATCH_NAME_MAX = 158;
export const CARD_PICS: Rect[] = [
  { x: 50, y: 309, w: 290, h: 92 },
  { x: 356, y: 309, w: 290, h: 92 },
  { x: 50, y: 461, w: 290, h: 92 },
  { x: 356, y: 461, w: 290, h: 92 },
];

/* ----- MVP / champion panel ----- */
export const SPOT_PANEL: Rect = { x: 48, y: 611, w: 600, h: 385 };
export const SPOT_LABEL: Rect = { x: 48, y: 611, w: 222, h: 175 };
export const SPOT_CIRCLE = { x: 449.5, y: 719.5, r: 74 };
export const SPOT_VALUE_Y = [823.5, 857.5, 898.5, 944.5];
export const SPOT_VALUE_RIGHT = 630;
export const SPOT_VALUE_MAX = 400;
export const CROWN = { x: 160, y: 633 };

/* ----- branding ----- */
export const LOGO_BOX: Rect = { x: 606, y: 42, w: 171, h: 178 };
export const LOGO_C = { x: LOGO_BOX.x + LOGO_BOX.w / 2, y: LOGO_BOX.y + LOGO_BOX.h / 2 };
export const TITLE_BOX: Rect = { x: 772, y: 86, w: 508, h: 90 };
export const TITLE_SPLIT_X = 1013; // SCORE | BOARD

/* ----- footer ----- */
export const LIVE_DOT = { x: 603, y: 1049.5, r: 4.5 };
export const PILLS: Rect[] = [
  { x: 850, y: 1025, w: 229, h: 45 },
  { x: 1103, y: 1025, w: 220, h: 45 },
];

/**
 * Everything that is "foreground" UI. Background effects (lightning, fire,
 * embers) are clipped to the area outside these rects so they appear behind
 * the panels. The rects must not overlap (even-odd clipping).
 */
export const FOREGROUND: Rect[] = [
  { x: 44, y: 218, w: 608, h: 782 }, // left column
  { x: 668, y: 218, w: 1208, h: 785 }, // ranking table
  { x: 600, y: 40, w: 690, h: 176 }, // logo + title
  { x: 50, y: 22, w: 412, h: 24 }, // CUSTOM AT · FREE FIRE
  { x: 50, y: 86, w: 152, h: 104 }, // CUSTOM ROOM OVERALL
  { x: 1460, y: 22, w: 412, h: 24 }, // BOOYAH · SEASON 2026
  { x: 1688, y: 86, w: 182, h: 104 }, // FREE FIRE STANDINGS TOP 15
];

export function inRect(r: Rect, x: number, y: number) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}
