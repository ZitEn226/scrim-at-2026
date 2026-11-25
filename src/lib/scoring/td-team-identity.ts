import { teamKey } from "@/lib/live-match/standings";

export interface TdSavedTeam {
  key: string;
  name: string;
  logoPath: string | null;
  ids: string[];
  boardId: string | null;
  slot: string | null;
}

/** Garena hides the last digits; only equal-length masks with a substantial visible prefix count. */
export function tdIdMatches(saved: string, played: string): boolean {
  if (!/^\d{5,15}$/.test(saved)) return false;
  if (/^\d+$/.test(played)) return saved === played;
  if (!/^\d{5,}\*{1,4}$/.test(played) || saved.length !== played.length) return false;
  return saved.startsWith(played.replace(/\*+$/, ""));
}

/**
 * The regular-room logo board the pasted game ID belongs to: the newest board holding that ID,
 * preferring one of the scored slot. `list` is newest-first.
 */
export function tdAnchorBoard(list: TdSavedTeam[], gameId: string, slot: string | null): string | null {
  const holding = list.filter((t) => t.boardId && t.ids.includes(gameId));
  const inSlot = slot ? holding.find((t) => t.slot === slot) : undefined;
  return (inSlot ?? holding[0])?.boardId ?? null;
}

/**
 * ID is authoritative, then the board of the pasted ID, then the scored slot, then the newest
 * registration anywhere. Inside the pasted ID's own board two different teams sharing an ID are
 * never guessed; outside it the newest registration wins so old boards cannot blank a team.
 */
export function tdTeamResolver(list: TdSavedTeam[], gameId: string, slot: string | null) {
  const board = tdAnchorBoard(list, gameId, slot);
  const priority = (t: TdSavedTeam) => (t.boardId ? (board && t.boardId === board ? 3 : slot && t.slot === slot ? 2 : 1) : 0);
  const ordered = list.map((t, i) => ({ t, i })).sort((a, b) => priority(b.t) - priority(a.t) || a.i - b.i).map((x) => x.t);
  const unique = (candidates: TdSavedTeam[]) => {
    const highest = candidates[0];
    if (!highest) return null;
    const sameScope = candidates.filter((t) => priority(t) === priority(highest));
    const identities = new Set(sameScope.map((t) => `${t.boardId ?? "profile"}:${teamKey(t.name)}`));
    if (identities.size === 1) return highest;
    // several boards in a lower scope: the newest board's registration wins
    const sameBoard = new Set(sameScope.filter((t) => t.boardId === highest.boardId).map((t) => teamKey(t.name)));
    return priority(highest) < 3 && highest.boardId && sameBoard.size === 1 ? highest : null;
  };
  return (row: { name: string; ids: string[] }): TdSavedTeam | null => {
    const exact = ordered.filter((t) => t.ids.some((id) => row.ids.includes(id)));
    if (exact.length) return unique(exact);
    const masked = ordered.filter((t) => t.ids.some((id) => row.ids.some((played) => tdIdMatches(id, played))));
    if (masked.length) return unique(masked);
    const key = teamKey(row.name);
    return key ? unique(ordered.filter((t) => teamKey(t.name) === key)) : null;
  };
}
