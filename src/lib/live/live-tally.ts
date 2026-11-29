/**
 * In-game live standings panel (right side, over the game's own team list): which teams, in
 * which order, and when the panel is out. Pure so the OBS page and tests agree.
 */
import type { BoardView } from "@/lib/live-match/board";
import { LIVE_ROWS, teamKey, type MatchTeam } from "@/lib/live-match/standings";

type LiveTeam = Pick<MatchTeam, "name" | "kills" | "points"> & { eliminated?: boolean };
import type { Rect } from "./mascot-motion";

/** First slide-out after the intro, then every … seconds; stays out for LIVE_TABLE_SHOW seconds. */
export const LIVE_TABLE_EVERY = 300;
export const LIVE_TABLE_SHOW = 30;
/** How often the panel asks for fresh numbers while it is out (ms). */
export const LIVE_TABLE_POLL_MS = 100;

/** Panel rect: covers the game's own team list on the right, stops above the GAME panel. */
export const LIVE_TABLE: Rect = { x: 1562, y: 252, w: 350, h: 690 };

/** Seconds into the current slide-out, or null while the panel is tucked away. */
export function liveTableLocal(t: number): number | null {
  if (t < LIVE_TABLE_EVERY) return null;
  const local = (t - LIVE_TABLE_EVERY) % LIVE_TABLE_EVERY;
  return local < LIVE_TABLE_SHOW ? local : null;
}

export interface TallyRow {
  key: string;
  name: string;
  /** total points (earlier matches + this match so far) */
  points: number;
  kills: number;
  /** kills in the match being played */
  liveKills: number;
  /** the recorded match says this team was eliminated (the Booyah team is the survivor) */
  eliminated: boolean;
}

/**
 * Overall totals of the matches already on the board plus the match being played (when
 * matchstats has it), top LIVE_ROWS by points then kills. A live result that is already the
 * board's latest match is not counted twice, but its elimination state is still applied.
 */
export function liveTally(view: Pick<BoardView, "rows" | "teams" | "match">, live: { matchId: string; teams: LiveTeam[] } | null): TallyRow[] {
  const rows = new Map<string, TallyRow>();
  for (const t of view.teams) rows.set(t.key, { key: t.key, name: t.name, points: 0, kills: 0, liveKills: 0, eliminated: false });
  for (const r of view.rows) rows.set(r.key, { key: r.key, name: r.name, points: r.points, kills: r.kills, liveKills: 0, eliminated: false });
  const counted = !!live && !!view.match && view.match.matchId === live.matchId;
  if (live) {
    for (const t of live.teams) {
      const key = teamKey(t.name);
      if (!key) continue;
      const row = rows.get(key) ?? { key, name: t.name, points: 0, kills: 0, liveKills: 0, eliminated: false };
      rows.set(key, counted
        ? { ...row, eliminated: t.eliminated ?? false }
        : { ...row, points: row.points + t.points, kills: row.kills + t.kills, liveKills: t.kills, eliminated: t.eliminated ?? false });
    }
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.kills - a.kills || a.name.localeCompare(b.name)).slice(0, LIVE_ROWS);
}

/** Positive kill deltas since the previous refresh; new teams and decreases do not flash. */
export function killGains(prev: Readonly<Record<string, number>>, rows: readonly Pick<TallyRow, "key" | "kills">[]): Record<string, number> {
  const gained: Record<string, number> = {};
  for (const row of rows) {
    const old = prev[row.key];
    if (old !== undefined && row.kills > old) gained[row.key] = row.kills - old;
  }
  return gained;
}

/** Rank change since the last refresh, per team key: + moved up, - moved down (0 = same or new). */
export function rankMoves(prev: readonly string[], next: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  next.forEach((k, i) => {
    const before = prev.indexOf(k);
    out[k] = before < 0 ? 0 : before - i;
  });
  return out;
}
