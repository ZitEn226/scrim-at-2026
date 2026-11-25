import { LIVE_MATCHES, compareRows, computeStandings, teamKey, type MatchResult, type StandingRow } from "./standings";

/**
 * Waiting-screen analysis pages: head-to-head of the 2 standout players of the latest match,
 * the 2 leading teams over the day, and each team's chance to finish top 1. Pure functions so
 * the editor, the OBS page and the tests all get the same numbers.
 */

export const PLAYER_AXES = ["kills", "damage", "assists", "knockdowns", "headshots", "survival"] as const;
export type PlayerAxis = (typeof PLAYER_AXES)[number];
export type PlayerStats = Record<PlayerAxis, number>;

export const TEAM_AXES = ["points", "kills", "placePts", "booyah", "damage", "avgRank"] as const;
export type TeamAxis = (typeof TEAM_AXES)[number];
export type TeamStats = Record<TeamAxis, number>;

const zeroPlayer = (): PlayerStats => ({ kills: 0, damage: 0, assists: 0, knockdowns: 0, headshots: 0, survival: 0 });

/** One player's stats in one match (knockdowns / headshots / survival come from matchstats "Operation"). */
export function playerStats(result: MatchResult, name: string): PlayerStats {
  const k = teamKey(name);
  const p = result.players.find((x) => teamKey(x.name) === k);
  if (!p) return zeroPlayer();
  return {
    kills: p.kills,
    damage: p.damage,
    assists: p.assists ?? 0,
    knockdowns: p.op?.knockdowns ?? 0,
    headshots: p.op?.headshots ?? 0,
    survival: p.op?.survival ?? 0,
  };
}

/** Best value of each stat in the whole lobby of that match (the radar's 100). */
export function lobbyPlayerMax(result: MatchResult): PlayerStats {
  const max = zeroPlayer();
  for (const p of result.players) {
    const s = playerStats(result, p.name);
    for (const a of PLAYER_AXES) max[a] = Math.max(max[a], s[a]);
  }
  return max;
}

/** Placement rank of each team in one match (1 = best), from its placement points. */
function matchRanks(m: MatchResult): Map<string, number> {
  const sorted = [...m.teams].filter((t) => teamKey(t.name)).sort((a, b) => b.placePts - a.placePts || b.booyah - a.booyah || b.points - a.points);
  return new Map(sorted.map((t, i) => [teamKey(t.name), i + 1]));
}

/** Every team's day totals plus total damage and average placement over the matches it played. */
export function teamStatsAll(results: (MatchResult | null)[]): Map<string, TeamStats & { name: string }> {
  const st = computeStandings(results);
  const out = new Map<string, TeamStats & { name: string }>();
  const rankSum = new Map<string, { sum: number; n: number }>();
  const dmg = new Map<string, number>();
  for (const m of results) {
    if (!m) continue;
    const ranks = matchRanks(m);
    for (const t of m.teams) {
      const k = teamKey(t.name);
      if (!k) continue;
      dmg.set(k, (dmg.get(k) ?? 0) + t.damage);
      const r = rankSum.get(k) ?? { sum: 0, n: 0 };
      r.sum += ranks.get(k) ?? m.teams.length;
      r.n += 1;
      rankSum.set(k, r);
    }
  }
  for (const row of st.rows) {
    const r = rankSum.get(row.key);
    out.set(row.key, {
      name: row.name,
      points: row.points,
      kills: row.kills,
      placePts: row.placePts,
      booyah: row.booyah,
      damage: dmg.get(row.key) ?? 0,
      avgRank: r && r.n ? Math.round((r.sum / r.n) * 10) / 10 : 0,
    });
  }
  return out;
}

/** Best value per team stat (for average rank: the lowest one). */
export function teamMax(all: Iterable<TeamStats>): TeamStats {
  const max: TeamStats = { points: 0, kills: 0, placePts: 0, booyah: 0, damage: 0, avgRank: 0 };
  for (const s of all) {
    for (const a of TEAM_AXES) {
      if (a === "avgRank") max.avgRank = s.avgRank > 0 && (max.avgRank === 0 || s.avgRank < max.avgRank) ? s.avgRank : max.avgRank;
      else max[a] = Math.max(max[a], s[a]);
    }
  }
  return max;
}

/**
 * 0–100 score of one stat against the best of the lobby (best = 100). Average rank is
 * "lower is better", so it scores best / value.
 */
export function axisScore(axis: PlayerAxis | TeamAxis, value: number, best: number): number {
  if (axis === "avgRank") return value > 0 && best > 0 ? Math.round((best / value) * 100) : 0;
  if (best <= 0) return 0;
  return Math.round((Math.max(0, value) / best) * 100);
}

/** Small seeded generator so every page that builds the view gets identical odds. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ODDS_SIMS = 2000;

export interface ChampionOdds {
  key: string;
  name: string;
  /** chance (0–100, one decimal) to finish the day top 1 */
  pct: number;
  points: number;
}

/**
 * Chance of each team to end the day top 1: the remaining matches are simulated ODDS_SIMS times.
 * In each simulated match every team plays at its own form so far (average placement + kill points
 * per match, pulled a little toward the lobby average) with random luck, placement points follow the
 * table seen in the played matches, and the final order uses the real tie-breaks (points, booyah, kills).
 */
export function championOdds(results: (MatchResult | null)[], total = LIVE_MATCHES, sims = ODDS_SIMS): ChampionOdds[] {
  // the editor rebuilds the board on every keystroke: the same results reuse the last simulation
  const key = `${total}:${sims}:${results.map((r) => (r ? `${r.matchId}/${r.teams.map((t) => `${t.name}=${t.points},${t.kills},${t.booyah}`).join(";")}` : "-")).join("|")}`;
  const hit = oddsCache.get(key);
  if (hit) return hit.map((o) => ({ ...o }));
  const out = simulateOdds(results, total, sims);
  oddsCache.set(key, out);
  if (oddsCache.size > 8) oddsCache.delete(oddsCache.keys().next().value!);
  return out.map((o) => ({ ...o }));
}

const oddsCache = new Map<string, ChampionOdds[]>();

function simulateOdds(results: (MatchResult | null)[], total: number, sims: number): ChampionOdds[] {
  const played = results.filter(Boolean) as MatchResult[];
  const st = computeStandings(results);
  if (!played.length || !st.rows.length) return [];
  const left = Math.max(0, total - played.length);
  if (left === 0) return st.rows.slice(0, 5).map((r, i) => ({ key: r.key, name: r.name, pct: i === 0 ? 100 : 0, points: r.points }));

  // placement points by rank, averaged over the played matches
  const table: number[] = [];
  const tableN: number[] = [];
  let kills = 0;
  let killPts = 0;
  const apps = new Map<string, number>();
  for (const m of played) {
    [...m.teams].map((t) => t.placePts).sort((a, b) => b - a).forEach((p, i) => {
      table[i] = (table[i] ?? 0) + p;
      tableN[i] = (tableN[i] ?? 0) + 1;
    });
    for (const t of m.teams) {
      kills += t.kills;
      killPts += t.killPts;
      const k = teamKey(t.name);
      if (k) apps.set(k, (apps.get(k) ?? 0) + 1);
    }
  }
  const place = table.map((s, i) => s / (tableN[i] || 1));
  const kpk = kills > 0 ? killPts / kills : 1;

  const teams = st.rows;
  const n = teams.length;
  const avgPts = teams.reduce((s, r) => s + r.points, 0) / Math.max(1, teams.reduce((s, r) => s + (apps.get(r.key) ?? 0), 0));
  const form = teams.map((r) => {
    const a = apps.get(r.key) ?? 0;
    return {
      strength: Math.max(0.5, (r.points + avgPts) / (a + 1)),
      kills: (r.kills + 1) / (a + 1),
    };
  });

  const seed = played.length * 7919 + teams.reduce((s, r, i) => s + r.points * (i + 3) + r.kills, 0);
  const rand = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
  const wins = new Array<number>(n).fill(0);
  const perf = new Array<number>(n).fill(0);
  const order = teams.map((_, i) => i);

  for (let s = 0; s < sims; s++) {
    const sim: StandingRow[] = teams.map((r) => ({ ...r }));
    for (let g = 0; g < left; g++) {
      for (let i = 0; i < n; i++) perf[i] = form[i]!.strength * Math.exp(0.55 * gauss());
      order.sort((a, b) => perf[b]! - perf[a]!);
      order.forEach((ti, rank) => {
        const k = Math.max(0, Math.round(form[ti]!.kills * Math.exp(0.5 * gauss())));
        const row = sim[ti]!;
        row.points += Math.round((place[rank] ?? 0) + k * kpk);
        row.kills += k;
        if (rank === 0) row.booyah += 1;
      });
    }
    let best = 0;
    for (let i = 1; i < n; i++) if (compareRows(sim[i]!, sim[best]!) < 0) best = i;
    wins[best] = (wins[best] ?? 0) + 1;
  }

  return teams
    .map((r, i) => ({ key: r.key, name: r.name, pct: Math.round((wins[i]! / sims) * 1000) / 10, points: r.points, i }))
    .sort((a, b) => b.pct - a.pct || a.i - b.i)
    .slice(0, 5)
    .map(({ i: _i, ...o }) => o);
}
