// Pure logic for the Flow strands. No React, no DOM, no browser APIs.
// It runs on the server to create the strands and in the browser to bend them.

/** Coordinate system of the SVG. The SVG scales to cover the screen. */
export const VIEWBOX = { width: 1600, height: 900 } as const;

/** Pointer interaction limits, in screen pixels. */
export const MAX_DISPLACEMENT_PX = 14;
export const INFLUENCE_RADIUS_PX = 260;

export const STRAND_COUNT = 72;

export type StrandTone = "warm-grey" | "sand" | "cobalt" | "ice";

/** 1 = shown everywhere, 2 = tablet and desktop, 3 = desktop only. */
export type StrandTier = 1 | 2 | 3;

export type Strand = {
  id: number;
  tier: StrandTier;
  tone: StrandTone;
  /** Stroke width in screen pixels (the stroke does not scale with the SVG). */
  width: number;
  opacity: number;
  /** Entrance delay in milliseconds. */
  delay: number;
  /** How strongly the pointer bends this strand (0 to 1). */
  depth: number;
  /** Anchor points as a flat list: [x0, y0, x1, y1, ...]. */
  points: number[];
};

const ANCHORS = 7;
const SEED = 20260;
const TAU = Math.PI * 2;
const GOLDEN = 0.6180339887;

// Small seeded random generator (mulberry32). Same seed, same numbers, always.
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round1 = (value: number): number => Math.round(value * 10) / 10;
const round2 = (value: number): number => Math.round(value * 100) / 100;
const fractionOf = (value: number): number => value - Math.floor(value);

// Raw data is warm grey and sand. Cobalt and ice are rare accents.
function toneFor(index: number): StrandTone {
  if (index % 18 === 7) return "cobalt";
  if (index % 36 === 21) return "ice";
  return index % 3 === 0 ? "sand" : "warm-grey";
}

function tierFor(index: number): StrandTier {
  if (index < 28) return 1;
  if (index < 48) return 2;
  return 3;
}

/**
 * Creates the raw-data strands. Deterministic: it only depends on SEED, so the
 * server and every build produce the same strands.
 */
export function createStrands(): Strand[] {
  const random = createRandom(SEED);
  const strands: Strand[] = [];
  const xStart = -120;
  const xEnd = VIEWBOX.width + 120;
  const yRange = VIEWBOX.height + 80;

  for (let i = 0; i < STRAND_COUNT; i++) {
    const tone = toneFor(i);
    const accent = tone === "cobalt" || tone === "ice";

    // The golden-ratio step spreads strands evenly over the height, so the
    // first 28 (mobile) and the first 48 (tablet) also cover the whole screen.
    const startY = -40 + fractionOf(i * GOLDEN) * yRange;

    // Each strand = a slow drift + two waves of different size and speed.
    const drift = (random() - 0.5) * 420;
    const slowAmplitude = 40 + random() * 130;
    const slowFrequency = 0.7 + random() * 0.9;
    const slowPhase = random();
    const fastAmplitude = 10 + random() * 50;
    const fastFrequency = 1.6 + random() * 1.6;
    const fastPhase = random();

    const points: number[] = [];
    for (let k = 0; k < ANCHORS; k++) {
      const t = k / (ANCHORS - 1);
      const inside = k > 0 && k < ANCHORS - 1;
      const x = xStart + t * (xEnd - xStart) + (inside ? (random() - 0.5) * 60 : 0);
      const y =
        startY +
        drift * (t - 0.5) +
        slowAmplitude * Math.sin(TAU * (slowFrequency * t + slowPhase)) +
        fastAmplitude * Math.sin(TAU * (fastFrequency * t + fastPhase)) +
        (random() - 0.5) * 28;
      points.push(round1(x), round1(y));
    }

    const opacityBase = tone === "warm-grey" ? 0.18 : tone === "sand" ? 0.2 : 0.42;
    const opacity = round2(opacityBase + random() * (accent ? 0.2 : 0.22));
    const width = round2(accent ? 1.1 + random() * 0.3 : 0.6 + random() * random());

    strands.push({
      id: i,
      tier: tierFor(i),
      tone,
      width,
      opacity,
      delay: Math.round(((startY + 40) / yRange) * 350 + random() * 120),
      depth: round2(0.45 + random() * 0.55),
      points,
    });
  }

  return strands;
}

const fixed = (value: number): string => String(round1(value));

/**
 * Turns anchor points into a smooth SVG path (Catmull-Rom curve written as
 * cubic Béziers). Same points in, same string out, on the server and the client.
 */
export function pathFromPoints(points: readonly number[]): string {
  const count = points.length / 2;
  let d = `M${fixed(points[0])} ${fixed(points[1])}`;

  for (let i = 0; i < count - 1; i++) {
    const before = Math.max(i - 1, 0);
    const next = i + 1;
    const after = Math.min(i + 2, count - 1);

    const c1x = points[2 * i] + (points[2 * next] - points[2 * before]) / 6;
    const c1y = points[2 * i + 1] + (points[2 * next + 1] - points[2 * before + 1]) / 6;
    const c2x = points[2 * next] - (points[2 * after] - points[2 * i]) / 6;
    const c2y = points[2 * next + 1] - (points[2 * after + 1] - points[2 * i + 1]) / 6;

    d += ` C${fixed(c1x)} ${fixed(c1y)} ${fixed(c2x)} ${fixed(c2y)} ${fixed(points[2 * next])} ${fixed(points[2 * next + 1])}`;
  }

  return d;
}

/**
 * Pulls anchor points toward the cursor with a smooth falloff and writes the
 * result into `out` (no new arrays, so no garbage per frame).
 * `radius` and `maxShift` are in viewBox units. Returns true if anything moved.
 */
export function displacePoints(
  points: readonly number[],
  out: number[],
  cursorX: number,
  cursorY: number,
  radius: number,
  maxShift: number,
  depth: number,
  influence: number,
): boolean {
  const radiusSquared = radius * radius;
  let moved = false;

  for (let k = 0; k < points.length; k += 2) {
    const dx = cursorX - points[k];
    const dy = cursorY - points[k + 1];
    const distanceSquared = dx * dx + dy * dy;
    const weight = Math.exp(-distanceSquared / radiusSquared);

    if (weight < 0.01) {
      out[k] = points[k];
      out[k + 1] = points[k + 1];
      continue;
    }

    const distance = Math.sqrt(distanceSquared) || 1;
    // Never move past the cursor itself.
    const shift = Math.min(maxShift * weight * depth * influence, distance);
    out[k] = points[k] + (dx / distance) * shift;
    out[k + 1] = points[k + 1] + (dy / distance) * shift;
    moved = true;
  }

  return moved;
}
