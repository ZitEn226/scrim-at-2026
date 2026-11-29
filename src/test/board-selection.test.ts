import { expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "@/lib/zalo/boards";
import { automaticReleaseSlot, boardAutoPostReady, boardHasNotEnded, boardReleaseAt, boardReleased, missingReminderBucket, parseBoardSelection } from "@/lib/zalo/board-selection";
const slots = [{ code: "10H", start: "10:00", end: "12:00" }, { code: "23H40", start: "23:40", end: "01:30" }];
it("selects both room kinds for a whole slot or all slots", () => {
  expect(parseBoardSelection("/guiall 10h", DEFAULT_TEMPLATES)).toEqual({ type: "slot", slot: "10H" });
  expect(parseBoardSelection("/guiall 18h", DEFAULT_TEMPLATES)).toEqual({ type: "slot", slot: "18H" });
  expect(parseBoardSelection("/guiall all", DEFAULT_TEMPLATES)).toEqual({ type: "all" });
});
it("parses every explicit deletion target without guessing a missing board", () => {
  expect(parseBoardSelection("/xoabang 10h b1 25k, 13h b2 25k", DEFAULT_TEMPLATES, true)).toEqual({ type: "boards", boards: [{ slot: "10H", boardNo: 1, kind: "giai" }, { slot: "13H", boardNo: 2, kind: "giai" }] });
  expect(parseBoardSelection("/xoabang 10h 25k", DEFAULT_TEMPLATES, true)).toBeNull();
});
it("excludes ended boards, includes running and upcoming boards", () => {
  const b = { play_date: "2026-11-29", time_slot: "10H" };
  expect(boardHasNotEnded(b, slots, Date.parse("2026-11-29T09:00:00+07:00"))).toBe(true);
  expect(boardHasNotEnded(b, slots, Date.parse("2026-11-29T11:59:59+07:00"))).toBe(true);
  expect(boardHasNotEnded(b, slots, Date.parse("2026-11-29T12:00:00+07:00"))).toBe(false);
});
it("keeps a running cross-midnight board until 01:30", () => {
  const b = { play_date: "2026-11-29", time_slot: "23H40" };
  expect(boardHasNotEnded(b, slots, Date.parse("2026-11-30T01:29:00+07:00"))).toBe(true);
  expect(boardHasNotEnded(b, slots, Date.parse("2026-11-30T01:30:00+07:00"))).toBe(false);
});
it("reminds every five minutes from one hour before, stopping at the five-minute lock", () => {
  const at = (t: string) => Date.parse(`2026-11-29T${t}+07:00`);
  expect(missingReminderBucket("2026-11-29", "10H", slots, null, at("08:59:59"))).toBeNull();
  expect(missingReminderBucket("2026-11-29", "10H", slots, null, at("09:00:00"))).toBe(at("09:00:00"));
  expect(missingReminderBucket("2026-11-29", "10H", slots, "2026-11-29T09:00:01+07:00", at("09:04:59"))).toBeNull();
  expect(missingReminderBucket("2026-11-29", "10H", slots, "2026-11-29T09:00:01+07:00", at("09:05:00"))).toBe(at("09:05:00"));
  expect(missingReminderBucket("2026-11-29", "10H", slots, null, at("09:55:00"))).toBeNull();
});
it("releases 13H at 10:08 and 15H at 13:08, keeping a 20H registration silent earlier", () => {
  const schedule = [...slots, { code: "13H", start: "13:00", end: "15:00" }, { code: "15H", start: "15:00", end: "17:00" }, { code: "20H", start: "20:00", end: "21:30" }];
  expect(boardReleaseAt("2026-11-29", "13H", schedule)).toBe(Date.parse("2026-11-29T10:08:00+07:00"));
  expect(boardReleaseAt("2026-11-29", "15H", schedule)).toBe(Date.parse("2026-11-29T13:08:00+07:00"));
  expect(boardReleased({ play_date: "2026-11-29", time_slot: "20H" }, schedule, Date.parse("2026-11-29T10:30:00+07:00"))).toBe(false);
  expect(boardReleased({ play_date: "2026-11-29", time_slot: "13H" }, schedule, Date.parse("2026-11-29T10:07:59+07:00"))).toBe(false);
  expect(boardReleased({ play_date: "2026-11-29", time_slot: "13H" }, schedule, Date.parse("2026-11-29T10:08:00+07:00"))).toBe(true);
});
it("auto-posts only 18H after 15:08 instead of backfilling the missed 15H board", () => {
  const schedule = [...slots, { code: "13H", start: "13:00", end: "15:00" }, { code: "15H", start: "15:00", end: "17:00" }, { code: "18H", start: "17:00", end: "19:40" }, { code: "20H", start: "20:00", end: "21:30" }];
  expect(automaticReleaseSlot("2026-11-29", schedule, Date.parse("2026-11-29T13:08:00+07:00"))).toBe("15H");
  expect(automaticReleaseSlot("2026-11-29", schedule, Date.parse("2026-11-29T15:07:59+07:00"))).toBe("15H");
  expect(automaticReleaseSlot("2026-11-29", schedule, Date.parse("2026-11-29T15:08:00+07:00"))).toBe("18H");
  expect(automaticReleaseSlot("2026-11-29", schedule, Date.parse("2026-11-29T15:54:00+07:00"))).toBe("18H");
});
it("requires exact slot, board and room kind for /autobang, including several boards", () => {
  expect(parseBoardSelection("/autobang 18H B1 25K", DEFAULT_TEMPLATES, true)).toEqual({ type: "boards", boards: [{ slot: "18H", boardNo: 1, kind: "giai" }] });
  expect(parseBoardSelection("/autobang 18H B1 25K, 20H B2 8K, 23H40 B3 25K", DEFAULT_TEMPLATES, true)).toEqual({ type: "boards", boards: [
    { slot: "18H", boardNo: 1, kind: "giai" },
    { slot: "20H", boardNo: 2, kind: "thuong" },
    { slot: "23H40", boardNo: 3, kind: "giai" },
  ] });
  expect(parseBoardSelection("/autobang 18H", DEFAULT_TEMPLATES, true)).toBeNull();
  expect(parseBoardSelection("/autobang 18H B1", DEFAULT_TEMPLATES, true)).toBeNull();
});
it("never auto-posts a board unless that board is enabled and its release time has arrived", () => {
  const schedule = [...slots, { code: "13H", start: "13:00", end: "15:00" }];
  const atRelease = Date.parse("2026-11-29T10:08:00+07:00");
  const disabled = { play_date: "2026-11-29", time_slot: "13H", auto_board_enabled: false };
  const enabled = { ...disabled, auto_board_enabled: true };
  expect(boardAutoPostReady(disabled, schedule, atRelease)).toBe(false);
  expect(boardAutoPostReady(enabled, schedule, atRelease - 1)).toBe(false);
  expect(boardAutoPostReady(enabled, schedule, atRelease)).toBe(true);
});