import { describe, expect, it } from "vitest";
import { clampZoom, logoDrawRect, zoomFillCircle, zoomInsideCircle } from "@/lib/live-match/logo-crop";

describe("logo crop", () => {
  it("zoom 1 fits the whole logo centred in the square", () => {
    expect(logoDrawRect(400, 200, 100, { zoom: 1, x: 0, y: 0 })).toEqual({ dx: 0, dy: 25, dw: 100, dh: 50 });
  });
  it("offset moves the logo by a share of the frame", () => {
    const r = logoDrawRect(100, 100, 200, { zoom: 0.5, x: 0.25, y: -0.1 });
    expect(r).toEqual({ dx: 100, dy: 30, dw: 100, dh: 100 });
  });
  it("inside-circle zoom keeps a square logo's corners on the circle", () => {
    const z = zoomInsideCircle(100, 100);
    const r = logoDrawRect(100, 100, 100, { zoom: z, x: 0, y: 0 });
    expect(Math.hypot(r.dw, r.dh)).toBeCloseTo(100);
  });
  it("fill zoom makes the short side cover the circle", () => {
    const r = logoDrawRect(300, 100, 90, { zoom: zoomFillCircle(300, 100), x: 0, y: 0 });
    expect(r.dh).toBeCloseTo(90);
  });
  it("zoom is limited", () => {
    expect(clampZoom(0.01)).toBe(0.3);
    expect(clampZoom(99)).toBe(5);
  });
});
