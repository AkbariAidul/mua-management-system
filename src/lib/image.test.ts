import { describe, expect, it } from "vitest";
import { cropViewportLayout } from "./image";

describe("cropViewportLayout", () => {
  it("crops a centered 4:5 viewport from a landscape image", () => {
    const layout = cropViewportLayout({ imageWidth: 1600, imageHeight: 900, aspect: 4 / 5, zoom: 1 });
    expect(layout.crop.sx).toBeCloseTo(440, 1);
    expect(layout.crop.sy).toBeCloseTo(0, 1);
    expect(layout.crop.sw).toBeCloseTo(720, 1);
    expect(layout.crop.sh).toBeCloseTo(900, 1);
  });

  it("keeps crop inside source bounds and clamps pan offset", () => {
    const layout = cropViewportLayout({
      imageWidth: 1000,
      imageHeight: 1000,
      aspect: 1,
      zoom: 2,
      offsetX: 99999,
      offsetY: -99999,
    });
    expect(layout.offsetX).toBe(layout.maxOffsetX);
    expect(layout.offsetY).toBe(-layout.maxOffsetY);
    expect(layout.crop.sx).toBeGreaterThanOrEqual(0);
    expect(layout.crop.sy).toBeGreaterThanOrEqual(0);
    expect(layout.crop.sx + layout.crop.sw).toBeLessThanOrEqual(1000.001);
    expect(layout.crop.sy + layout.crop.sh).toBeLessThanOrEqual(1000.001);
    expect(layout.crop.sw).toBeCloseTo(layout.crop.sh, 5);
  });

  it("never leaves empty space at zoom 1", () => {
    const layout = cropViewportLayout({ imageWidth: 800, imageHeight: 1200, aspect: 4 / 3, zoom: 1, offsetX: 500 });
    expect(layout.left).toBeLessThanOrEqual(0);
    expect(layout.top).toBeLessThanOrEqual(0);
    expect(layout.left + layout.displayWidth).toBeGreaterThanOrEqual(layout.viewportWidth - 0.001);
    expect(layout.top + layout.displayHeight).toBeGreaterThanOrEqual(layout.viewportHeight - 0.001);
  });
});
