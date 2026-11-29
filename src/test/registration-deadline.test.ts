import { describe, expect, it } from "vitest";
import { registrationClosed, registrationDeadline, registrationIsOpen } from "@/lib/registration/deadline";
import { DEFAULT_TIME_SLOTS } from "@/lib/time-slots/time-slots";

describe("registration closes 5 minutes before configured start in Vietnam", () => {
  it("10H closes at 09:55, not a minute earlier", () => {
    expect(registrationClosed("2026-11-27", "10H", DEFAULT_TIME_SLOTS, Date.parse("2026-11-27T09:54:59+07:00"))).toBe(false);
    expect(registrationClosed("2026-11-27", "10H", DEFAULT_TIME_SLOTS, Date.parse("2026-11-27T09:55:00+07:00"))).toBe(true);
  });
  it("uses configured 21:40 instead of code 22H", () => {
    expect(registrationDeadline("2026-11-27", "22H", DEFAULT_TIME_SLOTS)).toBe(Date.parse("2026-11-27T21:35:00+07:00"));
  });
  it("overnight slot closes on its explicit play date", () => {
    expect(registrationDeadline("2026-11-28", "1H", DEFAULT_TIME_SLOTS)).toBe(Date.parse("2026-11-28T01:35:00+07:00"));
  });
  it("new admin-defined slots use the same 5-minute rule", () => {
    expect(registrationDeadline("2026-11-27", "9H", [{ code: "9H", start: "09:10", end: "11:00" }])).toBe(Date.parse("2026-11-27T09:05:00+07:00"));
  });
  it("only an explicit admin reopen overrides the elapsed cutoff", () => {
    const board = { is_open: true, registration_override: false, play_date: "2026-11-27", time_slot: "10H" };
    const afterCutoff = Date.parse("2026-11-27T10:30:00+07:00");
    expect(registrationIsOpen(board, DEFAULT_TIME_SLOTS, afterCutoff)).toBe(false);
    expect(registrationIsOpen({ ...board, registration_override: true }, DEFAULT_TIME_SLOTS, afterCutoff)).toBe(true);
    expect(registrationIsOpen({ ...board, is_open: false, registration_override: true }, DEFAULT_TIME_SLOTS, afterCutoff)).toBe(false);
  });
});
