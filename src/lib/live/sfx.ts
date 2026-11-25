/**
 * Broadcast sound for the live board: instrumental dark heavy electro clips in the style of the organiser's reference track (no voices; generated once,
 * hits placed on each reveal, loudness-matched) played through Web Audio so every cue lands on the
 * AudioContext clock in sync with the CSS timeline.
 */
import { COUNT, DROP, INTRO_TOTAL, LINEUP, RUNDOWN } from "./intro-timeline";
import boardUrl from "@/assets/sfx/board.mp3.asset.json";
import booyahUrl from "@/assets/sfx/booyah.mp3.asset.json";
import championUrl from "@/assets/sfx/champion.mp3.asset.json";
import introUrl from "@/assets/sfx/intro.mp3.asset.json";
import mvpUrl from "@/assets/sfx/mvp.mp3.asset.json";
import slamUrl from "@/assets/sfx/slam.mp3.asset.json";
import stingerUrl from "@/assets/sfx/stinger.mp3.asset.json";
import waitUrl from "@/assets/sfx/wait.mp3.asset.json";
import wipeUrl from "@/assets/sfx/wipe.mp3.asset.json";

const CLIPS = { board: boardUrl.url, booyah: booyahUrl.url, champion: championUrl.url, intro: introUrl.url, mvp: mvpUrl.url, slam: slamUrl.url, stinger: stingerUrl.url, wait: waitUrl.url, wipe: wipeUrl.url };
export type Clip = keyof typeof CLIPS;
type Synth = { kind: "shot" | "boom" | "canopy" | "land" | "wind" | "whoosh"; at: number; dur?: number; gain?: number };
/** clips the live board plays (the waiting screen and map intro load only their own) */
const BOARD_CLIPS: Clip[] = ["stinger", "wipe", "slam", "booyah", "mvp", "board", "champion"];

const PREF_KEY = "custom-at-sfx";
export type SfxPrefs = { on: boolean; volume: number };
/** `dead`: stopped on purpose, so clips still downloading never start on it */
type Bus = { gain: GainNode; dead?: boolean };

class Engine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  prefs: SfxPrefs = { on: true, volume: 0.8 };
  buffers = new Map<Clip, Promise<AudioBuffer | null>>();
  buses = new Set<Bus>();
  listeners = new Set<(p: SfxPrefs) => void>();

  constructor() {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) this.prefs = { ...this.prefs, ...JSON.parse(raw) };
    } catch {}
    const unlock = () => this.ensure()?.resume();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
  }

  setPrefs(p: Partial<SfxPrefs>) {
    this.prefs = { ...this.prefs, ...p };
    try { localStorage.setItem(PREF_KEY, JSON.stringify(this.prefs)); } catch {}
    if (this.ctx) this.master.gain.setTargetAtTime(this.prefs.on ? this.prefs.volume : 0, this.ctx.currentTime, 0.05);
    if (!this.prefs.on) this.buses.forEach((b) => this.stop(b, 0.15));
    this.listeners.forEach((l) => l(this.prefs));
  }

  ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.prefs.on ? this.prefs.volume : 0;
    this.master.connect(ctx.destination);
    return ctx;
  }

  load(k: Clip) {
    let p = this.buffers.get(k);
    if (!p) {
      const ctx = this.ctx!;
      p = fetch(CLIPS[k]).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).catch(() => null);
      this.buffers.set(k, p);
    }
    return p;
  }

  bus(level: number): Bus | null {
    const ctx = this.ensure();
    if (!ctx || !this.prefs.on) return null;
    if (ctx.state === "suspended") void ctx.resume();
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(this.master);
    const b = { gain };
    this.buses.add(b);
    return b;
  }

  fade(b: Bus, inSec = 0, dur = 0.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + inSec;
    const g = b.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.0001, t + dur);
    setTimeout(() => { b.gain.disconnect(); this.buses.delete(b); }, (inSec + dur + 0.2) * 1000);
  }

  /** fade `b` out now and drop any of its clips that have not started yet */
  stop(b: Bus, dur = 0.5) {
    b.dead = true;
    this.fade(b, 0, dur);
  }

  /** play `clip` on bus `b`, `at` seconds from the moment the cue was requested */
  async play(b: Bus, clip: Clip, requestedAt: number, at: number, opts: { loop?: boolean; gain?: number } = {}) {
    const buf = await this.load(clip);
    const ctx = this.ctx;
    if (!buf || !ctx || b.dead || !this.buses.has(b)) return;
    const when = requestedAt + at;
    const late = Math.max(0, ctx.currentTime - when);
    if (!opts.loop && late > buf.duration - 0.2) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !!opts.loop;
    const g = ctx.createGain();
    g.gain.value = opts.gain ?? 1;
    src.connect(g).connect(b.gain);
    src.start(Math.max(when, ctx.currentTime), late % buf.duration);
  }

  private noiseBuf: AudioBuffer | null = null;
  private noise(ctx: AudioContext) {
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.noiseBuf;
  }

  /** synthesised one-shots for the map intro action (no clip download): gunshot, blast, canopy, landing, plane flyby */
  synth(b: Bus, requestedAt: number, fx: Synth) {
    const ctx = this.ctx;
    if (!ctx || b.dead || !this.buses.has(b)) return;
    const t = requestedAt + fx.at;
    if (t < ctx.currentTime - 0.05) return;
    const g0 = fx.gain ?? 1;
    const env = ctx.createGain();
    env.connect(b.gain);
    const n = ctx.createBufferSource();
    n.buffer = this.noise(ctx);
    const f = ctx.createBiquadFilter();
    n.connect(f).connect(env);
    const g = env.gain;
    g.setValueAtTime(0.0001, t);
    const tone = (from: number, to: number, dur: number, type: OscillatorType, level: number) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + dur);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(level * g0, t + 0.01);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(og).connect(b.gain);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    let dur = 0.2;
    if (fx.kind === "shot") {
      dur = 0.16;
      f.type = "lowpass";
      f.frequency.setValueAtTime(5200, t);
      f.frequency.exponentialRampToValueAtTime(700, t + dur);
      g.exponentialRampToValueAtTime(0.55 * g0, t + 0.003);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
      tone(150, 55, 0.09, "sine", 0.5);
    } else if (fx.kind === "boom") {
      dur = 1.8;
      f.type = "lowpass";
      f.frequency.setValueAtTime(1400, t);
      f.frequency.exponentialRampToValueAtTime(90, t + dur);
      g.exponentialRampToValueAtTime(0.9 * g0, t + 0.012);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
      tone(80, 28, 1.1, "sine", 0.9);
    } else if (fx.kind === "canopy") {
      dur = 0.35;
      f.type = "bandpass";
      f.frequency.setValueAtTime(380, t);
      f.Q.value = 0.8;
      g.exponentialRampToValueAtTime(0.5 * g0, t + 0.04);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
    } else if (fx.kind === "land") {
      dur = 0.3;
      f.type = "lowpass";
      f.frequency.setValueAtTime(500, t);
      g.exponentialRampToValueAtTime(0.5 * g0, t + 0.01);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
      tone(90, 40, 0.2, "sine", 0.55);
    } else if (fx.kind === "whoosh") {
      // something flying past the camera: band-passed noise sweeping up then down
      dur = fx.dur ?? 0.9;
      f.type = "bandpass";
      f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(2400, t + dur * 0.7);
      f.frequency.exponentialRampToValueAtTime(600, t + dur);
      g.exponentialRampToValueAtTime(0.6 * g0, t + dur * 0.7);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
    } else {
      // free-fall wind: low rumble swelling while the camera falls
      dur = fx.dur ?? 3;
      f.type = "lowpass";
      f.frequency.setValueAtTime(260, t);
      f.frequency.linearRampToValueAtTime(900, t + dur * 0.8);
      g.exponentialRampToValueAtTime(0.4 * g0, t + dur * 0.35);
      g.exponentialRampToValueAtTime(0.25 * g0, t + dur * 0.85);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    n.start(t, Math.random());
    n.stop(t + dur + 0.05);
  }
}

let engine: Engine | null = null;
const E = () => (engine ??= new Engine());

/** Creates the audio engine and downloads the page's clips now (OBS needs no click to start audio). */
export function preloadSfx(clips: Clip[] = BOARD_CLIPS) {
  const e = E();
  const ctx = e.ensure();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  clips.forEach((k) => e.load(k));
}
export function getSfxPrefs(): SfxPrefs { return E().prefs; }
export function setSfxPrefs(p: Partial<SfxPrefs>) { E().setPrefs(p); }
export function onSfxPrefs(fn: (p: SfxPrefs) => void) { E().listeners.add(fn); return () => { E().listeners.delete(fn); }; }

let sceneBus: Bus | null = null;

/** clips: [clip, start offset (s), options]; `life` = seconds until the bus fades out */
function cue(level: number, clips: [Clip, number, { loop?: boolean; gain?: number }?][], life: number, scene = false): Bus | null {
  const e = E();
  const b = e.bus(level);
  if (!b || !e.ctx) return null;
  if (scene) {
    if (sceneBus) e.stop(sceneBus, 0.8);
    sceneBus = b;
  }
  const now = e.ctx.currentTime + 0.02;
  clips.forEach(([c, at, o]) => void e.play(b, c, now, at, o));
  if (Number.isFinite(life)) e.fade(b, life, 1.2);
  return b;
}

/** stop function for a cue: effects call it on cleanup so a re-run never stacks two copies */
const stopper = (b: Bus | null, dur = 0.3) => () => { if (b) E().stop(b, dur); };

/** Intro stinger: a riser peaks and the heavy electro drop (impact + saw bass) hits as the board is revealed (STINGER_REVEAL = 2.05 s). */
export function sfxStinger(): () => void {
  return stopper(cue(1, [["stinger", 0]], 4.6));
}

/** Scene wipe: reverse whoosh swelling into an 808 slam as the paint band covers the screen (WIPE_SWAP). */
export function sfxWipe() {
  cue(0.95, [["wipe", 0.12]], 1.9);
}

/**
 * Map intro before a match: the electro groove plays filtered under a riser while the map name slams
 * in; after the cut the drop-zone dive gets free-fall wind, whooshes, a hit on the target lock and the flash,
 * slams as today's map cards deal in, a thump per character in the lineup, a boom on the number,
 * slams on 3 · 2 · 1 and a boom on BẮT ĐẦU; the waiting-screen bed loops under the second half.
 * Times come from intro-timeline.
 */
export function sfxMapIntro(): () => void {
  const b = cue(1, [["intro", 0], ["slam", 1.05, { gain: 0.5 }], ["slam", 1.55, { gain: 0.6 }], ["slam", LINEUP.word + 0.25, { gain: 0.65 }],
    // the intro clip runs ~12 s; the waiting-screen bed carries the rest of the ~28 s intro
    ["wait", 11.8, { loop: true, gain: 0.75 }],
    ...RUNDOWN.cards.map((at) => ["slam", at + 0.2, { gain: 0.3 }] as [Clip, number, { gain: number }]),
    ["slam", RUNDOWN.pick + 0.2, { gain: 0.6 }],
    ...COUNT.ticks.map((at) => ["slam", at + 0.15, { gain: 0.7 }] as [Clip, number, { gain: number }]),
    ["slam", COUNT.go + 0.2, { gain: 0.8 }],
  ], INTRO_TOTAL);
  const e = E();
  if (b && e.ctx) {
    const now = e.ctx.currentTime + 0.02;
    const fx: Synth[] = [
      { kind: "wind", at: DROP.start, dur: DROP.flash - DROP.start + 0.2, gain: 0.9 },
      { kind: "whoosh", at: DROP.start + 0.3, dur: 0.8, gain: 0.5 },
      { kind: "whoosh", at: DROP.lock - 0.6, dur: 0.7, gain: 0.7 },
      { kind: "boom", at: DROP.lock, gain: 0.55 },
      { kind: "whoosh", at: DROP.flash - 0.5, dur: 0.6, gain: 0.8 },
      { kind: "boom", at: DROP.flash, gain: 0.6 },
      ...LINEUP.chars.map((at) => ({ kind: "land", at: at + 0.5, gain: 0.9 }) as Synth),
      { kind: "boom", at: LINEUP.num + 0.1, gain: 0.8 },
      { kind: "whoosh", at: RUNDOWN.out - 0.5, dur: 0.6, gain: 0.7 },
      { kind: "boom", at: RUNDOWN.out, gain: 0.5 },
      { kind: "whoosh", at: LINEUP.out - 0.4, dur: 0.5, gain: 0.6 },
      { kind: "boom", at: COUNT.go + 0.1, gain: 0.9 },
    ];
    fx.forEach((f) => e.synth(b, now, f));
  }
  return stopper(b);
}

let waitBus: Bus | null = null;

/** Waiting screen: the electro groove loops without a gap until the screen closes; returns the stop function. */
export function sfxWaitMusic(level = 0.85): () => void {
  const b = cue(level, [["wait", 0, { loop: true }]], Infinity);
  waitBus = b;
  return () => {
    if (waitBus === b) waitBus = null;
    stopper(b, 0.6)();
  };
}

/** Glide the waiting music to `level` (ducks it under a video with sound, brings it back after). */
export function sfxWaitLevel(level: number) {
  const e = E();
  if (!waitBus || waitBus.dead || !e.ctx) return;
  const g = waitBus.gain.gain;
  g.cancelScheduledValues(e.ctx.currentTime);
  g.setTargetAtTime(level, e.ctx.currentTime, 0.4);
}

export type SfxScene = "booyah" | "mvp" | "match" | "total" | "mvpRace" | "mvpTotal" | "recap" | "champion";
/** Scene music starting at the scene's reveal (`delay` = its --t0). Music crossfades between scenes. */
export function sfxScene(scene: SfxScene, delay: number) {
  // BOOYAH recap: the electro bed with an impact on each match card (RECAP_STEP apart) and the teaser
  if (scene === "recap") cue(0.9, [["board", delay, { loop: true }], ...[0, 1, 2, 3].map((i) => ["slam", delay + 0.95 + i * 2.4, { gain: 0.55 }] as [Clip, number, { gain: number }]), ["slam", delay + 10.3, { gain: 0.8 }]], delay + 12.5, true);
  // CHAMPION ending: the victory electro anthem loops through the whole ~1 minute scene
  else if (scene === "champion") cue(1, [["slam", delay + 0.62, { gain: 0.8 }], ["champion", delay, { loop: true }]], delay + 59.5, true);
  // BOOYAH: the heavy electro drop starts with the lettering slam
  else if (scene === "booyah") cue(1, [["slam", delay + 0.29, { gain: 0.6 }], ["booyah", delay + 0.1]], delay + 9.2, true);
  // MVP: the opening of the victory anthem over the entrance
  else if (scene === "mvp" || scene === "mvpTotal") cue(0.95, [["slam", delay + 0.05, { gain: 0.5 }], ["mvp", delay]], delay + 11, true);
  // tables: steady electro bed kept lower so casters stay clear over it
  else cue(scene === "total" ? 0.62 : 0.58, [["board", delay, { loop: true }]], scene === "total" ? Infinity : delay + 44, true);
}

export function sfxStopScene() { if (sceneBus) E().stop(sceneBus, 0.4); sceneBus = null; }
