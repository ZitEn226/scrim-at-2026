import { expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "@/lib/zalo/boards";
import { autoSlotActive, boardHasNotEnded, missingReminderBucket, parseAutoSlotsCommand, parseBoardSelection } from "@/lib/zalo/board-selection";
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
it("parses one or several auto slots, with commas or spaces", () => {
  expect(parseAutoSlotsCommand("/autobang 18h")).toEqual(["18H"]);
  expect(parseAutoSlotsCommand("/autobang 18H,20h,23h40")).toEqual(["18H", "20H", "23H40"]);
  expect(parseAutoSlotsCommand("/stopautobang 18H 20H 18H")).toEqual(["18H", "20H"]);
  expect(parseAutoSlotsCommand("/autobang 18H B1 25K")).toBeNull();
});
it("starts auto as soon as admin enables it and stops at the slot code's named time plus eight minutes", () => {
  const schedule = [...slots, { code: "18H", start: "17:00", end: "19:40" }, { code: "20H", start: "20:00", end: "21:30" }];
  const at = (time: string) => Date.parse(`2026-11-29T${time}+07:00`);
  expect(autoSlotActive("2026-11-29", "18H", schedule, at("16:00:00"))).toBe(true);
  expect(autoSlotActive("2026-11-29", "18H", schedule, at("18:00:00"))).toBe(true);
  expect(autoSlotActive("2026-11-29", "18H", schedule, at("18:07:59"))).toBe(true);
  expect(autoSlotActive("2026-11-29", "18H", schedule, at("18:08:00"))).toBe(false);
  expect(autoSlotActive("2026-11-29", "20H", schedule, at("20:08:00"))).toBe(false);
});