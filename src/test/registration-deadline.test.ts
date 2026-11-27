import { describe, expect, it } from "vitest";
import { registrationClosed, registrationDeadline } from "@/lib/registration/deadline";
import { DEFAULT_TIME_SLOTS } from "@/lib/time-slots/time-slots";
describe("registration closes 20 minutes before configured start in Vietnam", () => {
  it("10H closes at 09:40, not a minute earlier", () => {
    expect(
      registrationClosed(
        "2026-11-27",
        "10H",
        DEFAULT_TIME_SLOTS,
        Date.parse("2026-11-27T09:39:59+07:00"),
      ),
    ).toBe(false);
    expect(
      registrationClosed(
        "2026-11-27",
        "10H",
        DEFAULT_TIME_SLOTS,
        Date.parse("2026-11-27T09:40:00+07:00"),
      ),
    ).toBe(true);
  });
  it("uses configured 21:40 instead of code 22H", () => {
    expect(registrationDeadline("2026-11-27", "22H", DEFAULT_TIME_SLOTS)).toBe(
      Date.parse("2026-11-27T21:20:00+07:00"),
    );
  });
  it("overnight slot closes on its explicit play date", () => {
    expect(registrationDeadline("2026-11-28", "1H", DEFAULT_TIME_SLOTS)).toBe(
      Date.parse("2026-11-28T01:20:00+07:00"),
    );
  });
  it("new admin-defined slots use the same 20-minute rule", () => {
    expect(
      registrationDeadline("2026-11-27", "9H", [{ code: "9H", start: "09:10", end: "11:00" }]),
    ).toBe(Date.parse("2026-11-27T08:50:00+07:00"));
  });
});
