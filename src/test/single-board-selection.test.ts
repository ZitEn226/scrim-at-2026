import { expect, it } from "vitest";
import { selectSingleBoard } from "@/lib/logo-boards/logo-boards";
it("keeps only one time slot and one board, removing the wrong previous selection", () => {
  expect(selectSingleBoard(["13H-B1"], "20H-B2")).toEqual(["20H-B2"]);
  expect(selectSingleBoard(["13H-B1", "15H-B1"], "20H-B2")).toEqual(["20H-B2"]);
  expect(selectSingleBoard(["20H-B2"], "20H-B2")).toEqual([]);
});