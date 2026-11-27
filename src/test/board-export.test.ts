import { describe, expect, it } from "vitest";
import { shouldSaveBoardImages } from "@/lib/live-match/board-export";

describe("overall images for /tongtran", () => {
  it("saves restored four-match results without requiring a fetch on this device", () => {
    expect(shouldSaveBoardImages(true, 4, "13H", "restored-four-matches", "")).toBe(true);
  });
  it("does not automatically save an unfinished room", () => {
    expect(shouldSaveBoardImages(true, 3, "13H", "three-matches", "")).toBe(false);
  });
  it("requires the room slot and hydration", () => {
    expect(shouldSaveBoardImages(true, 4, "", "four-matches", "")).toBe(false);
    expect(shouldSaveBoardImages(false, 4, "13H", "four-matches", "")).toBe(false);
  });
  it("does not repeat a successful save of the same results", () => {
    expect(shouldSaveBoardImages(true, 4, "13H", "saved", "saved")).toBe(false);
  });
});