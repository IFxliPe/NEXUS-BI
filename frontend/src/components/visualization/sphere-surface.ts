// The common interface of the two sphere renderers, and the logic that picks
// one. The component only talks to a SphereSurface and never needs to know
// whether WebGL2 or Canvas 2D is behind it.
//
// Strategy (see docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md):
//   - WebGL2 is the primary renderer: it holds the display refresh rate where
//     Canvas 2D reaches 8 to 29 fps with the approved particle density.
//   - Canvas 2D is the fallback, and also draws the still image used for
//     reduced motion (no GPU context is created for a single frame).
//   - Software WebGL renderers are NOT rejected by name: measured on the
//     Windows software renderer, WebGL2 was still faster than Canvas 2D. The
//     component's frame-time monitor decides at run time instead.

import { createCanvas2dSurface } from "./sphere-canvas";
import { createWebglSurface } from "./sphere-webgl";
import type { SphereData, SphereView } from "./sphere-engine";

export type SphereFrame = {
  view: SphereView;
  /** Seconds the animation has run. */
  time: number;
  /** false draws the approved static sphere (no breathing, band or drift). */
  animated: boolean;
  /** Share of the particles to draw, 0 to 1. Only used when animated. */
  fraction: number;
};

export type SphereSurface = {
  readonly kind: "webgl2" | "canvas2d";
  /** The canvas element to put in the page. */
  readonly canvas: HTMLCanvasElement;
  /** Human-readable description, for diagnostics (for example the GPU name). */
  readonly description: string;
  /** Replaces the particles (used when the screen size changes tier). */
  setData(data: SphereData): void;
  resize(sizeCss: number, dpr: number): void;
  render(frame: SphereFrame): void;
  /** True while a WebGL context is lost. Always false for Canvas 2D. */
  isLost(): boolean;
  /** Releases everything, including the GPU context. */
  dispose(): void;
};

export type SurfaceChoice = {
  surface: SphereSurface;
  /** Why WebGL2 was not used, when it was wanted. */
  fallbackReason: string | null;
};

/**
 * Creates the best available surface. With `preferWebgl` false (reduced motion)
 * it goes straight to Canvas 2D without touching WebGL.
 */
export function createSphereSurface(data: SphereData, preferWebgl: boolean): SurfaceChoice {
  let fallbackReason: string | null = null;

  if (preferWebgl) {
    try {
      const webgl = createWebglSurface(data);
      if (webgl) return { surface: webgl, fallbackReason: null };
      fallbackReason = "WebGL2 is not available";
    } catch (error) {
      fallbackReason = `WebGL2 failed to start: ${String(error)}`;
    }
  }

  return { surface: createCanvas2dSurface(data), fallbackReason };
}
