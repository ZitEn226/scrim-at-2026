import { CODE_NAME_RE, MEMBER_SLOTS } from "./members";
import type { MemberInput } from "./team-sharing";
import { plainName } from "@/lib/name-code/name-code";

/** One row on the public registration form: the member's game ID and the name code shown in game, on BOOYAH and MVP. */
export interface MemberCodeRow { gameId: string; codeName: string }

export const emptyCodeRows = (): MemberCodeRow[] => Array.from({ length: MEMBER_SLOTS }, () => ({ gameId: "", codeName: "" }));

/** First problem with the rows, or null. Empty rows are skipped; a filled row needs both an ID and a name code. */
export function codeRowsError(rows: MemberCodeRow[]): string | null {
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const id = r.gameId.trim(); const code = r.codeName.trim();
    if (!id && !code) continue;
    if (!/^\d{6,20}$/.test(id)) return `Thành viên ${i + 1}: ID game phải là 6–20 chữ số.`;
    if (!code) return `Thành viên ${i + 1}: nhập tên code muốn hiện trong game.`;
    if (!CODE_NAME_RE.test(code)) return `Thành viên ${i + 1}: tên code không được có dấu ngoặc kép " hoặc dấu \\.`;
    if (seen.has(id)) return `Thành viên ${i + 1}: ID game bị trùng với thành viên khác.`;
    seen.add(id);
  }
  return null;
}

/** Filled rows as member slots for saving (no photos yet; the plain member name is derived from the code). */
export function codeRowsPayload(rows: MemberCodeRow[]): MemberInput[] {
  return rows
    .filter((r) => r.gameId.trim() || r.codeName.trim())
    .map((r) => ({ name: plainName(r.codeName.trim()), gameId: r.gameId.trim(), photo: null, codeName: r.codeName.trim() }));
}
