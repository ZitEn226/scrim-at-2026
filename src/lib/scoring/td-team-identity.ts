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

/** ID is authoritative, then the requester's board/slot, then a unique name fallback. */
export function tdTeamResolver(list: TdSavedTeam[], gameId: string, slot: string | null) {
  const slotEntries = list.filter((t) => t.boardId && (!slot || t.slot === slot));
  const boards = new Set(slotEntries.filter((t) => t.ids.includes(gameId)).map((t) => t.boardId));
  const board = boards.size === 1 ? [...boards][0] : null;
  const priority = (t: TdSavedTeam) => t.boardId ? (board && t.boardId === board ? 3 : slot && t.slot === slot ? 2 : 1) : 0;
  const ordered = [...list].sort((a, b) => priority(b) - priority(a));
  const unique = (candidates: TdSavedTeam[]) => {
    const highest = candidates[0];
    if (!highest) return null;
    const sameScope = candidates.filter((t) => priority(t) === priority(highest));
    // Repeat submissions in one board are newest-first; distinct teams must not be guessed.
    const identities = new Set(sameScope.map((t) => `${t.boardId ?? "profile"}:${teamKey(t.name)}`));
    return identities.size === 1 ? highest : null;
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