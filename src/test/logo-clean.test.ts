import { describe, expect, it } from "vitest";

import { edgeBackground, removeFlatBackground, visibleBox } from "@/lib/live-match/logo-clean";

/** 10×10 white square with a 4×4 red logo in the middle. */
function sample() {
  const w = 10, h = 10, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const logo = x >= 3 && x < 7 && y >= 3 && y < 7;
    d.set(logo ? [220, 20, 20, 255] : [255, 255, 255, 255], i);
  }
  return { w, h, d };
}

describe("automatic logo background removal", () => {
  it("finds the flat white background and clears it while keeping the logo", () => {
    const { w, h, d } = sample();
    const bg = edgeBackground(d, w, h);
    expect(bg).toEqual([255, 255, 255]);
    const out = removeFlatBackground(d, w, h, bg!);
    expect(out[3]).toBe(0);
    expect(out[(5 * w + 5) * 4 + 3]).toBe(255);
    expect(visibleBox(out, w, h)).toMatchObject({ x0: 3, y0: 3, x1: 6, y1: 6 });
  });

  it("leaves a logo that already has a transparent edge alone", () => {
    const { w, h, d } = sample();
    for (let i = 0; i < d.length; i += 4) if (d[i + 1] === 255) d[i + 3] = 0;
    expect(edgeBackground(d, w, h)).toBeNull();
  });
});

import { boardRefusal } from "@/lib/logo-boards/logo-boards";

describe("logo board sign-up rules", () => {
  it("refuses a closed board", () => {
    expect(boardRefusal({ is_open: false, seats: 15 }, [], "AT")).toMatch(/đóng/);
  });
  it("refuses the same team name twice on one board", () => {
    expect(boardRefusal({ is_open: true, seats: 15 }, [{ team_name: "at  esport" }], "AT ESPORT")).toMatch(/đã có/);
  });
  it("refuses a full board and accepts while seats are left", () => {
    expect(boardRefusal({ is_open: true, seats: 1 }, [{ team_name: "A" }], "B")).toMatch(/đủ/);
    expect(boardRefusal({ is_open: true, seats: 2 }, [{ team_name: "A" }], "B")).toBeNull();
  });
});
