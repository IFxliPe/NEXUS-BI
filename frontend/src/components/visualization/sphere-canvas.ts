// Canvas 2D renderer for the Intelligence Sphere.
// It only draws what sphere-engine.ts projected. To switch to Three.js later,
// replace this file and the component that calls it; the engine stays.

import {
  PARTICLE_COUNTS,
  SPHERE_PALETTE,
  createProjectedSphere,
  projectSphere,
  type ProjectedSphere,
  type SphereData,
} from "./sphere-engine";
import type { SphereFrame, SphereSurface } from "./sphere-surface";

const TAU = Math.PI * 2;
const TONE_COUNT = SPHERE_PALETTE.length;

// Particles are grouped by pass, tone and brightness so each group is drawn
// with a single fill, instead of changing the paint colour thousands of times.
const ALPHA_LEVELS = 20;
const ALPHA_MIN = 0.05;
const ALPHA_MAX = 0.92;
const ALPHA_STEP = (ALPHA_MAX - ALPHA_MIN) / ALPHA_LEVELS;
const BUCKETS_PER_GROUP = TONE_COUNT * ALPHA_LEVELS;
const BUCKET_COUNT = 2 * BUCKETS_PER_GROUP;

export type SphereRenderer = {
  /**
   * Draws one frame. `size` is the width and height in CSS pixels; `dpr` is the
   * device pixel ratio the canvas was sized for.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    sphere: ProjectedSphere,
    size: number,
    dpr: number,
  ): void;
};

/**
 * Creates a renderer for up to `capacity` particles. All its working memory is
 * allocated here, once, so drawing a frame creates no garbage.
 */
export function createSphereRenderer(capacity: number): SphereRenderer {
  const bucketOf = new Uint8Array(capacity);
  const starts = new Int32Array(BUCKET_COUNT + 1);
  const cursors = new Int32Array(BUCKET_COUNT);
  const sorted = new Uint32Array(capacity);

  // The ambient glow gradient only depends on the size, so it is kept.
  let glow: CanvasGradient | null = null;
  let glowSize = 0;
  let glowContext: CanvasRenderingContext2D | null = null;

  // Counting sort of the particles into buckets (no arrays of arrays).
  function sortIntoBuckets(sphere: ProjectedSphere): void {
    starts.fill(0);
    for (let i = 0; i < sphere.count; i++) {
      const level = Math.min(
        ALPHA_LEVELS - 1,
        Math.max(0, Math.floor((sphere.alpha[i] - ALPHA_MIN) / ALPHA_STEP)),
      );
      const bucket = sphere.group[i] * BUCKETS_PER_GROUP + sphere.tone[i] * ALPHA_LEVELS + level;
      bucketOf[i] = bucket;
      starts[bucket + 1]++;
    }
    for (let b = 0; b < BUCKET_COUNT; b++) starts[b + 1] += starts[b];
    for (let b = 0; b < BUCKET_COUNT; b++) cursors[b] = starts[b];
    for (let i = 0; i < sphere.count; i++) sorted[cursors[bucketOf[i]]++] = i;
  }

  function drawGroup(
    ctx: CanvasRenderingContext2D,
    sphere: ProjectedSphere,
    group: number,
    composite: GlobalCompositeOperation,
  ): void {
    ctx.globalCompositeOperation = composite;

    for (let local = 0; local < BUCKETS_PER_GROUP; local++) {
      const bucket = group * BUCKETS_PER_GROUP + local;
      const from = starts[bucket];
      const to = starts[bucket + 1];
      if (from === to) continue;

      const tone = Math.floor(local / ALPHA_LEVELS);
      const level = local % ALPHA_LEVELS;
      const [r, g, b] = SPHERE_PALETTE[tone].rgb;
      const alpha = ALPHA_MIN + (level + 0.5) * ALPHA_STEP;

      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      for (let k = from; k < to; k++) {
        const i = sorted[k];
        const radius = sphere.radius[i];
        ctx.moveTo(sphere.sx[i] + radius, sphere.sy[i]);
        ctx.arc(sphere.sx[i], sphere.sy[i], radius, 0, TAU);
      }
      ctx.fill();
    }
  }

  return {
    draw(ctx, sphere, size, dpr) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, size, size);

      // A very faint ambient light behind the particles. It never draws the
      // sphere itself; the form comes from the particles.
      if (glow === null || glowSize !== size || glowContext !== ctx) {
        glow = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
        glow.addColorStop(0, "rgba(47, 91, 255, 0.07)");
        glow.addColorStop(0.55, "rgba(139, 108, 255, 0.04)");
        glow.addColorStop(1, "rgba(139, 108, 255, 0)");
        glowSize = size;
        glowContext = ctx;
      }
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      sortIntoBuckets(sphere);
      // Pass 1: far side and inside, normal blending (they sit behind).
      drawGroup(ctx, sphere, 0, "source-over");
      // Pass 2: near side and halo, additive blending (light adds up).
      drawGroup(ctx, sphere, 1, "lighter");

      // Faint glow around the few bright particles.
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < sphere.count; i++) {
        if (sphere.glint[i] === 0 || sphere.group[i] !== 1) continue;
        const [r, g, b] = SPHERE_PALETTE[sphere.tone[i]].rgb;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(sphere.alpha[i] * 0.12).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sphere.sx[i], sphere.sy[i], sphere.radius[i] * 3.2, 0, TAU);
        ctx.fill();
      }

      ctx.globalCompositeOperation = "source-over";
    },
  };
}

/**
 * The Canvas 2D renderer as a SphereSurface: projects on the CPU, then draws.
 * Used as the fallback and for the still image of reduced motion.
 */
export function createCanvas2dSurface(initialData: SphereData): SphereSurface {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");

  const renderer = createSphereRenderer(PARTICLE_COUNTS.high);
  const projected = createProjectedSphere(PARTICLE_COUNTS.high);
  let data = initialData;
  let size = 0;
  let dpr = 1;

  return {
    kind: "canvas2d",
    canvas,
    description: "Canvas 2D",
    setData(next) {
      data = next;
    },
    resize(nextSize, nextDpr) {
      size = nextSize;
      dpr = nextDpr;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    },
    render(frame: SphereFrame) {
      const motion = frame.animated ? { time: frame.time, fraction: frame.fraction } : undefined;
      projectSphere(data, frame.view, size, projected, motion);
      renderer.draw(context, projected, size, dpr);
    },
    isLost: () => false,
    dispose() {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
