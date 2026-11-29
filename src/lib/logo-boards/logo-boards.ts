import { z } from "zod";

import { slotCodeSchema } from "@/lib/time-slots/time-slots";

/** One player game ID: digits only. */
export const gameIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{5,15}$/, "ID game chỉ gồm 5–15 chữ số.");

/** What a team sends on the logo link of a normal Custom AT room: logo, team name, 1–2 game IDs. */
export const logoEntryInputSchema = z.object({
  boardId: z.string().uuid(),
  teamName: z.string().trim().min(1, "Nhập tên team.").max(40),
  /** the player's Zalo name, so the admin can check it is the right person */
  zaloName: z.string().trim().min(1, "Nhập tên Zalo của bạn.").max(80),
  gameIds: z.array(gameIdSchema).min(1, "Nhập ít nhất 1 ID game.").max(2, "Tối đa 2 ID game."),
  logo: z.string().startsWith("data:image/").max(1_900_000),
  codeNames: z.array(z.string().trim().max(30)).max(2).default([]),
});
export type LogoEntryInput = z.infer<typeof logoEntryInputSchema>;

/** Picking another board replaces the selection; picking the current one clears it. */
export function selectSingleBoard(selected: string[], boardId: string): string[] {
  return selected.includes(boardId) ? [] : [boardId];
}

export const logoBoardInputSchema = z.object({
  title: z.string().trim().min(1, "Nhập tên bảng.").max(60),
  timeSlot: slotCodeSchema.nullable(),
  seats: z.number().int().min(1).max(60),
  isOpen: z.boolean(),
  kind: z.enum(["giai", "thuong"]).default("thuong"),
  boardNo: z.number().int().min(1).max(99).default(1),
  playDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type LogoBoardInput = z.infer<typeof logoBoardInputSchema>;

export interface LogoBoard {
  id: string;
  title: string;
  timeSlot: string | null;
  seats: number;
  isOpen: boolean;
  count: number;
  kind: "giai" | "thuong";
  boardNo: number;
  playDate: string;
  registrationOverride: boolean;
}
export interface LogoEntry {
  id: string;
  teamName: string;
  gameName?: string;
  zaloName: string;
  gameIds: string[];
  logo: string | null;
  createdAt: string;
}

/** Same team name check everywhere: case/space-insensitive. */
export const sameTeam = (a: string, b: string) =>
  a.trim().replace(/\s+/g, " ").toUpperCase() === b.trim().replace(/\s+/g, " ").toUpperCase();

/** Why a board refuses a new entry, or null when it accepts it. */
export function boardRefusal(
  board: { is_open: boolean; seats: number },
  entries: { team_name: string }[],
  teamName: string,
): string | null {
  if (!board.is_open) return "Bảng này đã đóng đăng ký.";
  if (entries.some((e) => sameTeam(e.team_name, teamName)))
    return "Tên team này đã có trong bảng. Liên hệ admin nếu cần sửa.";
  if (entries.length >= board.seats) return "Bảng đã đủ team, hãy chọn bảng khác.";
  return null;
}

/** File name for a logo in the admin's ZIP: "01 - TEAM NAME.png". */
export const logoFileName = (seat: number, teamName: string, ext: string) =>
  `${String(seat).padStart(2, "0")} - ${teamName.replace(/[\\/:*?"<>|]+/g, "").trim() || "team"}.${ext}`;

/** Boards of one time slot, for the public logo page (slot first, then its boards). */
export interface LogoSlotGroup<B extends Pick<LogoBoard, "timeSlot" | "seats" | "count">> {
  slot: string | null;
  boards: B[];
  open: number;
}

/** Groups boards by time slot, keeping the admin's board order; boards with no slot go last. */
export function groupBoardsBySlot<B extends Pick<LogoBoard, "timeSlot" | "seats" | "count">>(
  boards: B[],
): LogoSlotGroup<B>[] {
  const groups = new Map<string | null, LogoSlotGroup<B>>();
  for (const b of boards) {
    const g = groups.get(b.timeSlot) ?? { slot: b.timeSlot, boards: [], open: 0 };
    g.boards.push(b);
    if (b.count < b.seats) g.open += 1;
    groups.set(b.timeSlot, g);
  }
  const list = [...groups.values()];
  return [...list.filter((g) => g.slot !== null), ...list.filter((g) => g.slot === null)];
}

/** Board name without its slot prefix ("10H - BẢNG 1" → "BẢNG 1"), since the slot is already picked. */
export function boardShortName(title: string, slot: string | null): string {
  if (!slot) return title;
  const esc = slot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const short = title
    .replace(new RegExp(`^\\s*(khung\\s+)?${esc}\\s*[-–—:·|]?\\s*`, "i"), "")
    .trim();
  return short || title;
}
