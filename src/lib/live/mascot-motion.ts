/**
 * Mascot motion engine for the in-game overlay (GameHud).
 *
 * The mascot is a set of transparent 3D-rendered poses. Motion is computed here from time alone —
 * position, facing (a real rotateY turn), lean, squash & stretch, walk/run bob, hops, falls and a
 * gentle 3D sway — so the overlay can write transforms straight to the DOM every animation frame
 * without re-rendering React. Pure functions: same time → same frame (testable, no drift).
 */

export type Pose =
  | "idle" | "run" | "pant" | "dodge" | "curious" | "dazzled" | "pull" | "like" | "gaming"
  | "trophy" | "carry" | "cheer" | "push" | "fall" | "point" | "wave" | "lean";

export type Gait = "still" | "breathe" | "walk" | "run" | "hop" | "fall" | "shake" | "sit" | "pull";

export interface Beat {
  /** seconds this beat lasts */
  dur: number;
  pose: Pose;
  /** x (stage px) reached at the end of the beat; omitted = stay */
  x?: number;
  /** height above the ground reached at the end of the beat (px, up = positive); omitted = 0 */
  y?: number;
  gait?: Gait;
  /** 1 = native (right), -1 = mirrored (left); omitted = keep */
  face?: 1 | -1;
  /** arc height of a hop (gait "hop") */
  jump?: number;
  /** start height of a fall (gait "fall") */
  from?: number;
  /** speech bubble text shown during the beat */
  say?: string;
}

export interface Script {
  start: { x: number; y?: number; face: 1 | -1 };
  intro: Beat[];
  /** played forever after the intro */
  loop: Beat[];
}

export interface ActorFrame {
  pose: Pose;
  x: number;
  /** height above ground (px, up = positive) */
  y: number;
  /** rotateY in degrees (0 = native facing, 180 = mirrored), including the 3D sway */
  turn: number;
  /** lean (rotateZ, degrees) */
  lean: number;
  sx: number;
  sy: number;
  /** 0..1 contact-shadow scale */
  shadow: number;
  say: string | null;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeIO = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeIn = (k: number) => k * k * k;

export const scriptLength = (beats: Beat[]) => beats.reduce((s, b) => s + b.dur, 0);
export const introLength = (s: Script) => scriptLength(s.intro);

interface Located { beat: Beat; local: number; x0: number; y0: number; face0: 1 | -1; t: number }

/** Finds the beat playing at time t together with where the previous beat left the actor. */
function locate(s: Script, t: number): Located {
  let x = s.start.x;
  let y = s.start.y ?? 0;
  let face = s.start.face;
  const intro = introLength(s);
  const walk = (beats: Beat[], local: number): Located | null => {
    let acc = 0;
    for (const b of beats) {
      if (local < acc + b.dur) return { beat: b, local: local - acc, x0: x, y0: y, face0: face, t };
      acc += b.dur;
      x = b.x ?? x;
      y = b.y ?? 0;
      face = b.face ?? face;
    }
    return null;
  };
  if (t < intro) {
    const hit = walk(s.intro, Math.max(0, t));
    if (hit) return hit;
  } else {
    walk(s.intro, intro + 1); // carry the end state of the intro into the loop
  }
  const period = scriptLength(s.loop) || 1;
  const startX = x, startY = y, startFace = face;
  const local = (t - intro) % period;
  // the loop always restarts from the intro's end state
  x = startX; y = startY; face = startFace;
  const hit = walk(s.loop, local);
  if (hit) return hit;
  const last = s.loop[s.loop.length - 1]!;
  return { beat: last, local: last.dur, x0: x, y0: y, face0: face, t };
}

/** The actor's full pose and transform at time t (seconds since the overlay appeared). */
export function evalActor(s: Script, t: number): ActorFrame {
  const { beat: b, local, x0, y0, face0 } = locate(s, t);
  const k = clamp01(local / b.dur);
  const gait = b.gait ?? "breathe";
  const x1 = b.x ?? x0;
  const y1 = b.y ?? 0;
  const face = b.face ?? face0;
  const moving = x1 !== x0;
  const ease = gait === "walk" || gait === "run" || gait === "pull" ? (k: number) => k : gait === "hop" ? easeIO : easeOut;
  let x = x0 + (x1 - x0) * ease(k);
  let y = y0 + (y1 - y0) * easeIO(k);
  let lean = 0;
  let sx = 1;
  let sy = 1;
  const dir = Math.sign(x1 - x0) || face;

  switch (gait) {
    case "walk": {
      const ph = t * Math.PI * 2 * 2.2;
      y += Math.abs(Math.sin(ph)) * 7;
      lean = 3 * dir + Math.sin(ph) * 1.5;
      sy = 1 - Math.abs(Math.cos(ph)) * 0.03;
      break;
    }
    case "run": {
      const ph = t * Math.PI * 2 * 3.4;
      y += Math.abs(Math.sin(ph)) * 13;
      lean = 9 * dir;
      sy = 1 + Math.sin(ph * 2) * 0.035;
      break;
    }
    case "pull": {
      const ph = t * Math.PI * 2 * 1.8;
      y += Math.abs(Math.sin(ph)) * 4;
      lean = -10 * face + Math.sin(ph) * 2; // leans back, away from what it pulls
      break;
    }
    case "hop": {
      const h = b.jump ?? 40;
      y += 4 * h * k * (1 - k);
      lean = moving ? 6 * dir : 0;
      sy = 1 + Math.sin(k * Math.PI) * 0.08;
      sx = 1 - Math.sin(k * Math.PI) * 0.05;
      break;
    }
    case "fall": {
      const h = b.from ?? 500;
      y = h * (1 - easeIn(clamp01(k / 0.75)));
      if (k > 0.75) { const q = (k - 0.75) / 0.25; sy = 1 - Math.sin(q * Math.PI) * 0.2; sx = 1 + Math.sin(q * Math.PI) * 0.14; }
      break;
    }
    case "shake":
      x += Math.sin(t * 60) * 3;
      lean = Math.sin(t * 47) * 3;
      break;
    case "sit":
      sy = 1 + Math.sin(t * Math.PI * 2 * 0.5) * 0.012;
      lean = Math.sin(t * 2.3) * 1.2;
      break;
    case "still":
      break;
    case "breathe":
    default:
      sy = 1 + Math.sin(t * Math.PI * 2 * 0.55) * 0.018;
      sx = 1 - Math.sin(t * Math.PI * 2 * 0.55) * 0.008;
      lean = Math.sin(t * 1.3) * 1.4;
  }

  // squash & stretch "hit" when a new pose starts, like an animator's keyframe pop
  if (gait !== "fall" && local < 0.24) {
    const q = local / 0.24;
    const s2 = (1 - q) * Math.sin(q * Math.PI * 2) * 0.09;
    sy *= 1 - s2;
    sx *= 1 + s2 * 0.6;
  }

  // facing: a real 3D half-turn over 0.28 s when the beat changes direction
  const from = face0 === 1 ? 0 : 180;
  const to = face === 1 ? 0 : 180;
  let turn = from + (to - from) * easeIO(clamp01(local / 0.28));
  // gentle 3D sway while not travelling, so the figure reads as a body in space
  if (!moving && gait !== "fall") turn += Math.sin(t * 0.9) * 9;

  const shadow = Math.max(0.25, 1 - Math.max(0, y) / 260);
  return { pose: b.pose, x, y: Math.max(0, y), turn, lean, sx, sy, shadow, say: b.say ?? null };
}

/* ───────────── overlay layout (1920×1080 OBS stage) ───────────── */

export interface Rect { x: number; y: number; w: number; h: number }

/**
 * Free Fire spectator HUD areas the overlay must never cover (1920×1080), measured from a real
 * Custom AT broadcast: minimap + alive counter (top-left), observed-player card (left), team
 * kill list (bottom-left), player HUD (bottom-centre), team list (right), timer & kill feed (top-right).
 */
export const GAME_UI = {
  minimap: { x: 0, y: 0, w: 305, h: 346 },
  playerCard: { x: 0, y: 450, w: 655, h: 185 },
  killList: { x: 0, y: 760, w: 420, h: 320 },
  playerHud: { x: 680, y: 885, w: 760, h: 195 },
  teamList: { x: 1690, y: 545, w: 230, h: 185 },
  topRight: { x: 1500, y: 0, w: 420, h: 175 },
} satisfies Record<string, Rect>;

/** Where the two overlay panels sit: exactly where the old Custom AT boards were on stream. */
export const HUD_LAYOUT = {
  room: { x: 10, y: 350, w: 470, h: 88 } satisfies Rect,
  game: { x: 1466, y: 952, w: 442, h: 118 } satisfies Rect,
  /** standing line of the left mascot (bottom of the room panel) and of the right one (top of the game panel) */
  roomGround: 438,
  gameGround: 952,
  roomMascotH: 150,
  gameMascotH: 128,
} as const;

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/* ───────────── scripts ───────────── */

/** Left mascot: runs in, a supply crate drops, the Custom AT logo bursts out, then it pulls the room panel open. */
export const ROOM_SCRIPT: Script = {
  start: { x: 830, face: -1 },
  intro: [
    { dur: 1.2, pose: "run", gait: "run", x: 575, face: -1 },
    { dur: 1.1, pose: "pant", gait: "breathe", say: "Phù…!" },
    { dur: 0.7, pose: "dodge", gait: "hop", x: 605, jump: 34 },
    { dur: 1.4, pose: "curious", gait: "walk", x: 455, say: "Gì đây ta?" },
    { dur: 0.5, pose: "curious", gait: "still" },
    { dur: 1.7, pose: "dazzled", gait: "hop", jump: 22, say: "WOW!" },
    { dur: 0.6, pose: "run", gait: "run", x: 75, face: -1 },
    { dur: 1.7, pose: "pull", gait: "pull", x: 548, face: -1 },
    { dur: 1.3, pose: "like", gait: "breathe", face: 1, say: "Vào trận thôi!" },
  ],
  loop: [
    { dur: 4, pose: "idle", gait: "breathe" },
    { dur: 1.6, pose: "carry", gait: "walk", x: 650, face: 1 },
    { dur: 3, pose: "like", gait: "breathe", say: "GG!" },
    { dur: 1.6, pose: "carry", gait: "walk", x: 552, face: -1 },
    { dur: 6, pose: "gaming", gait: "sit", face: 1 },
    { dur: 0.6, pose: "cheer", gait: "hop", jump: 46 },
    { dur: 0.6, pose: "cheer", gait: "hop", jump: 36, say: "BOOYAH!" },
    { dur: 1.8, pose: "cheer", gait: "breathe", say: "BOOYAH!" },
    { dur: 3.5, pose: "trophy", gait: "breathe", say: "TOP 1!" },
    { dur: 2.5, pose: "wave", gait: "breathe", say: "Hello!" },
    { dur: 0.8, pose: "point", gait: "still" },
    { dur: 2, pose: "point", gait: "breathe" },
  ],
};

/** Moments of the left story the props follow (crate, logo burst, panel unroll). */
export const ROOM_CUES = {
  crateDrop: 2.0,
  crateLand: 2.45,
  crateShake: 4.7,
  burst: 5.25,
  logoFly: 6.6,
  logoLand: 7.15,
  pullStart: 7.2,
  pullEnd: 8.9,
} as const;

/** Right mascot: a different entrance for each match, then it stands on the GAME panel. */
export function gameScript(match: number): { script: Script; panel: (t: number) => { dx: number; dy: number } } {
  const g = HUD_LAYOUT;
  const restX = g.game.x + 70;
  const loop: Beat[] = [
    { dur: 5, pose: "point", gait: "breathe", face: 1 },
    { dur: 1.5, pose: "carry", gait: "walk", x: restX + 90, face: 1 },
    { dur: 3.5, pose: "like", gait: "breathe", say: "GG!" },
    { dur: 1.5, pose: "carry", gait: "walk", x: restX, face: -1 },
    { dur: 3, pose: "wave", gait: "breathe", face: 1 },
    { dur: 4, pose: "idle", gait: "breathe" },
    { dur: 0.6, pose: "cheer", gait: "hop", jump: 40 },
    { dur: 2.4, pose: "cheer", gait: "breathe", say: "Cố lên!" },
    { dur: 2.5, pose: "idle", gait: "breathe" },
  ];
  const slideIn = (t: number, t0: number, t1: number, from: number) => ({ dx: from * (1 - easeOut(clamp01((t - t0) / (t1 - t0)))), dy: 0 });
  const m = Math.max(1, Math.min(4, Math.round(match)));
  if (m === 2) {
    return {
      script: { start: { x: restX, y: 1150, face: 1 }, loop, intro: [
        { dur: 0.5, pose: "fall", gait: "still", y: 1150 },
        { dur: 0.9, pose: "fall", gait: "fall", from: 1150 },
        { dur: 0.8, pose: "dodge", gait: "breathe", say: "Ối!" },
        { dur: 1.2, pose: "pant", gait: "breathe" },
      ] },
      panel: (t) => {
        if (t >= 1.05) return { dx: 0, dy: 0 };
        if (t < 0.7) return { dx: 0, dy: -700 * (1 - easeIn(t / 0.7)) };
        return { dx: 0, dy: -Math.sin(((t - 0.7) / 0.35) * Math.PI) * 18 }; // small landing bounce
      },
    };
  }
  if (m === 3) {
    return {
      script: { start: { x: 2060, face: -1 }, loop, intro: [
        { dur: 0.9, pose: "run", gait: "run", x: restX + 160, face: -1 },
        { dur: 0.7, pose: "dodge", gait: "hop", x: restX, jump: 70 },
        { dur: 1.2, pose: "dazzled", gait: "breathe", face: 1, say: "Trận 3!" },
      ] },
      panel: (t) => slideIn(t, 0, 0.9, 520),
    };
  }
  if (m === 4) {
    return {
      script: { start: { x: g.game.x + 30, face: 1 }, loop, intro: [
        { dur: 1.9, pose: "pull", gait: "pull", x: g.game.x + 10, face: 1, say: "Kéo nào!" },
        { dur: 0.6, pose: "cheer", gait: "hop", x: restX, jump: 50 },
        { dur: 1.0, pose: "like", gait: "breathe", say: "Trận cuối!" },
      ] },
      panel: (t) => slideIn(t, 0.2, 1.9, 520),
    };
  }
  // match 1 (default): walks in standing on the panel as it slides in
  return {
    script: { start: { x: restX + 520, face: -1 }, loop, intro: [
      { dur: 1.6, pose: "carry", gait: "walk", x: restX, face: -1 },
      { dur: 1.2, pose: "point", gait: "breathe", face: 1, say: "Trận 1!" },
    ] },
    panel: (t) => slideIn(t, 0, 1.6, 520),
  };
}
