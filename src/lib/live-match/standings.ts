import { z } from "zod";

/** One team's result in a single match, as returned by matchstats. */
export const matchTeamSchema = z.object({
  name: z.string().max(80),
  kills: z.number().int().min(0),
  booyah: z.number().int().min(0),
  placePts: z.number().int(),
  killPts: z.number().int(),
  points: z.number().int(),
  damage: z.number().int().min(0),
});

const count = z.number().int().min(0).max(1_000_000);

/** One weapon a player used in the match (matchstats "Operation → Weapon"). */
export const playerWeaponSchema = z.object({
  name: z.string().max(40),
  kills: count,
  damage: count,
  headshots: count.default(0),
});

/**
 * What matchstats shows under a player's "Operation" buttons: the skills
 * (active character, passive characters, pet), every weapon and the extra stats.
 */
export const playerOpSchema = z.object({
  active: z.string().max(60).nullable().default(null),
  passives: z.array(z.string().max(60)).max(4).default([]),
  pet: z.string().max(60).nullable().default(null),
  weapons: z.array(playerWeaponSchema).max(6).default([]),
  knockdowns: count.default(0),
  headshots: count.default(0),
  /** seconds alive in the match */
  survival: count.default(0),
  revives: count.default(0),
  /** e.g. "38.60%" */
  accuracy: z.string().max(12).default(""),
  headshotRate: z.string().max(12).default(""),
  gloowalls: count.default(0),
  /** metres moved */
  distance: count.default(0),
});
export type PlayerOp = z.infer<typeof playerOpSchema>;

export const matchPlayerSchema = z.object({
  name: z.string().max(80),
  /** in-game player ID from matchstats ("" for results fetched before it was kept) */
  id: z.string().max(24).optional(),
  team: z.string().max(80),
  kills: z.number().int().min(0),
  damage: z.number().int().min(0),
  assists: z.number().int().min(0).default(0),
  /** loadout + extra stats (results fetched before this existed have none) */
  op: playerOpSchema.nullable().optional(),
});

/** Compact result of one match (one MATCH ID). */
export const matchResultSchema = z.object({
  matchId: z.string().max(32),
  startTime: z.number().nullable(),
  teams: z.array(matchTeamSchema).max(60),
  players: z.array(matchPlayerSchema).max(240),
});

export type MatchTeam = z.infer<typeof matchTeamSchema>;
export type MatchPlayer = z.infer<typeof matchPlayerSchema>;
export type MatchResult = z.infer<typeof matchResultSchema>;

export const LIVE_ROWS = 15;
export const LIVE_MATCHES = 4;

/** Case/space-insensitive key so the same team matches across games. */
export const teamKey = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

/** Cleans what the user typed/pasted into a MATCH ID box: digits only. */
export function cleanMatchId(input: string) {
  return input.replace(/\D/g, "").slice(0, 25);
}

export interface StandingRow {
  key: string;
  name: string;
  booyah: number;
  kills: number;
  /** kill points (ELIMS PTS) */
  killPts: number;
  /** placement points */
  placePts: number;
  points: number;
}

export interface MvpResult {
  player: string;
  team: string;
  kills: number;
  damage: number;
  assists: number;
}

export interface Standings {
  rows: StandingRow[];
  /** Booyah team per match slot ("" = no data). */
  winners: string[];
  mvp: MvpResult | null;
}

/** Sort by points, then booyah, then kills (all descending). */
export function compareRows(a: StandingRow, b: StandingRow) {
  return b.points - a.points || b.booyah - a.booyah || b.kills - a.kills;
}

/** Most kills wins MVP; damage breaks ties. */
function pickMvp(players: Iterable<MvpResult>): MvpResult | null {
  let mvp: MvpResult | null = null;
  for (const p of players) {
    if (!mvp || p.kills > mvp.kills || (p.kills === mvp.kills && p.damage > mvp.damage)) mvp = p;
  }
  return mvp;
}

/**
 * Adds up every fetched match: total booyah, kills and points per team, the booyah
 * team of each match, and the MVP (most kills over all matches, damage breaks ties).
 */
export function computeStandings(matches: (MatchResult | null)[]): Standings {
  const teams = new Map<string, StandingRow>();
  const players = new Map<string, MvpResult>();
  const winners: string[] = [];

  for (const m of matches) {
    if (!m) {
      winners.push("");
      continue;
    }
    let winner = "";
    for (const t of m.teams) {
      const key = teamKey(t.name);
      if (!key) continue;
      const row = teams.get(key) ?? { key, name: t.name.trim(), booyah: 0, kills: 0, killPts: 0, placePts: 0, points: 0 };
      row.booyah += t.booyah;
      row.killPts += t.killPts;
      row.placePts += t.placePts;
      row.kills += t.kills;
      row.points += t.points;
      teams.set(key, row);
      if (t.booyah > 0 && !winner) winner = t.name.trim();
    }
    winners.push(winner);
    for (const p of m.players) {
      const key = p.name.trim().toUpperCase();
      if (!key) continue;
      const cur = players.get(key) ?? { player: p.name.trim(), team: p.team.trim(), kills: 0, damage: 0, assists: 0 };
      cur.kills += p.kills;
      cur.damage += p.damage;
      cur.assists += p.assists ?? 0; // results saved before assists existed have none
      players.set(key, cur);
    }
  }

  return { rows: [...teams.values()].sort(compareRows), winners, mvp: pickMvp(players.values()) };
}

/**
 * The MVP race: best players over every played match (kills summed, damage breaks ties), with the
 * in-game id of their latest appearance so a registered member photo can be found.
 */
export function topOverall(matches: (MatchResult | null)[], n = 5): (MvpResult & { id?: string | undefined; played: number })[] {
  const players = new Map<string, MvpResult & { id?: string | undefined; played: number }>();
  for (const m of matches) {
    if (!m) continue;
    for (const p of m.players) {
      const key = p.name.trim().toUpperCase();
      if (!key) continue;
      const cur = players.get(key) ?? { player: p.name.trim(), team: p.team.trim(), kills: 0, damage: 0, assists: 0, played: 0 };
      cur.kills += p.kills;
      cur.damage += p.damage;
      cur.assists += p.assists ?? 0;
      cur.played += 1;
      if (p.id) cur.id = p.id;
      cur.team = p.team.trim() || cur.team;
      players.set(key, cur);
    }
  }
  return [...players.values()].sort((a, b) => b.kills - a.kills || b.damage - a.damage).slice(0, n);
}

/** Index of the most recent match slot that has a result (-1 when none). */
export function latestMatchIndex(matches: (MatchResult | null)[]) {
  for (let i = matches.length - 1; i >= 0; i--) if (matches[i]) return i;
  return -1;
}

export interface SingleMatch {
  rows: StandingRow[];
  /** booyah team of this match ("" if none) */
  winner: string;
  /** in-game names of the booyah team's players */
  winnerPlayers: string[];
  /** top killer of the booyah team in this match */
  mvp: MvpResult | null;
}

/** The match's best players across the whole lobby: most kills first, damage breaks ties. */
export function topPlayers(m: MatchResult, n = 5): MvpResult[] {
  return m.players
    .filter((p) => p.name.trim())
    .map((p) => ({ player: p.name.trim(), team: p.team.trim(), kills: p.kills, damage: p.damage, assists: p.assists ?? 0 }))
    .sort((a, b) => b.kills - a.kills || b.damage - a.damage)
    .slice(0, n);
}

/** Ranking, booyah team and MVP of one single match. */
export function computeMatch(m: MatchResult): SingleMatch {
  const st = computeStandings([m]);
  const winner = st.winners[0] ?? "";
  const wk = teamKey(winner);
  const squad = wk ? m.players.filter((p) => teamKey(p.team) === wk) : [];
  const winnerPlayers = squad.map((p) => p.name.trim());
  // match MVP = top killer of that match's booyah team (whole lobby only when the booyah team has no player data)
  const own = pickMvp(squad.map((p) => ({ player: p.name.trim(), team: p.team.trim(), kills: p.kills, damage: p.damage, assists: p.assists ?? 0 })));
  return { rows: st.rows, winner, winnerPlayers, mvp: own ?? st.mvp };
}

/**
 * How many places each team moved in the overall table compared with before the
 * latest match (positive = climbed). Teams that were not ranked before get null.
 */
export function rankMoves(before: StandingRow[], after: StandingRow[]) {
  const prev = new Map(before.map((r, i) => [r.key, i]));
  const moves = new Map<string, number | null>();
  after.forEach((r, i) => {
    const p = prev.get(r.key);
    moves.set(r.key, p === undefined ? null : p - i);
  });
  return moves;
}
