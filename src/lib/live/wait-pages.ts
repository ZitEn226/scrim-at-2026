/**
 * The waiting screen's right-hand box (where the 15-team table sits) slides between pages:
 * the team table, then — once a match has data — the latest match's top 5 MVP, the head-to-head
 * of its 2 standout players, the 2 leading teams compared, and each team's chance of top 1;
 * then each advertising poster that is switched on. Pages with nothing to show are skipped.
 */
export type WaitPage =
  | { kind: "table" }
  | { kind: "mvp" }
  | { kind: "duel" }
  | { kind: "teams" }
  | { kind: "odds" }
  | { kind: "poster"; index: number };

/** seconds each page stays on screen */
export const WAIT_PAGE_SECONDS = { table: 15, mvp: 12, duel: 14, teams: 14, odds: 12, poster: 10 } as const;

export function waitPages(o: {
  played: number;
  topPlayers: number;
  posters: number;
  /** the latest match has 2 players to compare */
  duel?: boolean;
  /** the day has 2 teams to compare */
  teams?: boolean;
  /** top-1 chances are worked out (matches still to play) */
  odds?: boolean;
}): WaitPage[] {
  const pages: WaitPage[] = [{ kind: "table" }];
  if (o.played > 0 && o.topPlayers > 0) pages.push({ kind: "mvp" });
  if (o.played > 0 && o.duel) pages.push({ kind: "duel" });
  if (o.played > 0 && o.teams) pages.push({ kind: "teams" });
  if (o.played > 0 && o.odds) pages.push({ kind: "odds" });
  for (let i = 0; i < o.posters; i++) pages.push({ kind: "poster", index: i });
  return pages;
}

/** Page shown `elapsed` seconds after the screen opened; `key` changes on every slide (so the page replays its entrance). */
export function waitPageAt(pages: WaitPage[], elapsed: number): { page: WaitPage; key: number; left: number; length: number } {
  const len = (p: WaitPage) => WAIT_PAGE_SECONDS[p.kind];
  const cycle = pages.reduce((s, p) => s + len(p), 0);
  if (pages.length <= 1) return { page: pages[0] ?? { kind: "table" }, key: 0, left: Infinity, length: Infinity };
  const t = Math.max(0, elapsed);
  const round = Math.floor(t / cycle);
  let at = t - round * cycle;
  for (let i = 0; i < pages.length; i++) {
    const l = len(pages[i]!);
    if (at < l) return { page: pages[i]!, key: round * pages.length + i, left: l - at, length: l };
    at -= l;
  }
  return { page: pages[0]!, key: (round + 1) * pages.length, left: len(pages[0]!), length: len(pages[0]!) };
}
