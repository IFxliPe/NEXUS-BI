import { describe, expect, test } from "vitest";
import { clamp, easeInOut, easeOut, lerp, range } from "./motion";

describe("motion helpers", () => {
  test("clamp", () => {
    expect(clamp(2)).toBe(1);
    expect(clamp(-1)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
  });
  test("range is clamped to 0..1", () => {
    expect(range(0.5, 0, 1)).toBe(0.5);
    expect(range(-1, 0, 1)).toBe(0);
    expect(range(2, 0, 1)).toBe(1);
    expect(range(0.3, 0.2, 0.4)).toBeCloseTo(0.5);
  });
  test("easings", () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeCloseTo(0.875);
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
  });
  test("lerp", () => {
    expect(lerp(10, 20, 0.25)).toBe(12.5);
  });
});
