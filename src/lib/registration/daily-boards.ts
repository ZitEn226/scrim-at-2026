import type { TimeSlotDef } from "@/lib/time-slots/time-slots";

export type RoomKind = "giai" | "thuong";

export function dailyBoardRows(slots: TimeSlotDef[], playDate: string) {
  return slots.flatMap((slot, index) =>
    (["giai", "thuong"] as const).map((kind) => ({
      title: `${slot.code} ${kind === "giai" ? "PG" : "PT"} - Bảng 1`,
      kind,
      time_slot: slot.code,
      board_no: 1,
      play_date: playDate,
      seats: kind === "giai" ? 15 : 12,
      is_open: true,
      sort_order: index,
    })),
  );
}

export function nextBoardNumber(boards: { board_no?: number; boardNo?: number }[]) {
  const numbers = boards.map((b) => b.board_no ?? b.boardNo ?? 0);
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}