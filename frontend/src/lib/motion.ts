/** Pure helpers for scroll-driven motion. All inputs and outputs are plain numbers. */

export function clamp(v: number, min = 0, max = 1): number {
  return v < min ? min : v > max ? max : v;
}

/** Progress of p through [a, b], clamped to 0..1. */
export function range(p: number, a: number, b: number): number {
  return clamp((p - a) / (b - a));
}

/** Cubic ease-out: fast start, soft landing. */
export function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Cubic ease-in-out. */
export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
