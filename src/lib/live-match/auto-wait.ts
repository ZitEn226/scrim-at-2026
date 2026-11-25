/**
 * Waiting for matchstats: right after a match ends its MATCH ID is not on matchstats yet,
 * so the editor keeps retrying on a fixed rhythm until the result appears (or it gives up).
 */
export const WAIT_RETRY_MS = 20_000;
export const WAIT_MAX_MS = 90 * 60_000;

export interface MatchWait {
  /** the MATCH ID being waited for */
  id: string;
  since: number;
  /** time of the next attempt */
  next: number;
  /** attempts made so far */
  tries: number;
}

export const startWait = (id: string, now: number): MatchWait => ({ id, since: now, next: now + WAIT_RETRY_MS, tries: 1 });

/** What to do with a wait at `now`: keep waiting, try again, or give up. */
export function waitStep(w: MatchWait, now: number): "wait" | "try" | "expired" {
  if (now - w.since >= WAIT_MAX_MS) return "expired";
  return now >= w.next ? "try" : "wait";
}

/** After another miss: schedule the next attempt. */
export const afterMiss = (w: MatchWait, now: number): MatchWait => ({ ...w, next: now + WAIT_RETRY_MS, tries: w.tries + 1 });

/** Whole seconds until the next attempt (never negative). */
export const secondsLeft = (w: MatchWait, now: number) => Math.max(0, Math.ceil((w.next - now) / 1000));
