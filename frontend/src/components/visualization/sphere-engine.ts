// Pure logic for the NEXUS BI Intelligence Sphere.
// No React, no DOM, no canvas. It creates the particles and projects them to
// 2D with lighting. Both renderers (WebGL2 and Canvas 2D) draw the result;
// the WebGL2 vertex shader repeats projectSphere() on the GPU.
//
// Coordinates: the sphere has radius 1 and is centred on the origin.
// +x is right, +y is up, +z points toward the viewer.

export type SphereQuality = "high" | "medium" | "low";

export const PARTICLE_COUNTS: Record<SphereQuality, number> = {
  high: 16000,
  medium: 8000,
  low: 3500,
};

/**
 * Particles of the orbital time ring, by quality. They are added to the sphere
 * particles above (the sphere counts stay as approved).
 */
export const RING_COUNTS: Record<SphereQuality, number> = {
  high: 1500,
  medium: 1000,
  low: 700,
};

/** The most particles any quality has: sphere plus ring. Sizes the buffers. */
export const MAX_PARTICLES = PARTICLE_COUNTS.high + RING_COUNTS.high;

/** Pick a quality from the size (in CSS pixels) the sphere is drawn at. */
export function qualityForSize(sizePx: number): SphereQuality {
  if (sizePx >= 560) return "high";
  if (sizePx >= 400) return "medium";
  return "low";
}

// Tone indices. Order matches SPHERE_PALETTE and TONE_SHARE.
export const TONE_ICE = 0;
export const TONE_COBALT = 1;
export const TONE_VIOLET = 2;
export const TONE_BONE = 3;
export const TONE_GOLD = 4;

// Same values as the design tokens in globals.css.
export const SPHERE_PALETTE: ReadonlyArray<{
  name: string;
  rgb: readonly [number, number, number];
}> = [
  { name: "ice", rgb: [159, 232, 255] }, // #9FE8FF
  { name: "cobalt", rgb: [47, 91, 255] }, // #2F5BFF
  { name: "violet", rgb: [139, 108, 255] }, // #8B6CFF
  { name: "bone", rgb: [236, 232, 223] }, // #ECE8DF
  { name: "gold", rgb: [230, 184, 92] }, // #E6B85C
];

/** Target share of each tone: ice, cobalt, violet, bone, gold. */
export const TONE_SHARE: readonly number[] = [0.38, 0.27, 0.14, 0.13, 0.08];

// Layers: the visible shell, a thin volume inside it, and a sparse halo.
export const LAYER_SURFACE = 0;
export const LAYER_INTERIOR = 1;
export const LAYER_HALO = 2;
// The orbital time ring: a thin line of particles with graduation marks that
// circles the sphere in its equatorial plane. Seen from above (the view's
// pitch), its near half passes in front of the sphere and its far half behind.
export const LAYER_RING = 3;

// Ring geometry, in sphere radii, and motion.
export const RING_RADIUS = 1.4;
// The ring is an open arc: a timeline has a start. This share of the circle is
// empty, just behind the leading "now" mark.
const RING_GAP = 0.07;
const RING_TICKS = 60; // graduation marks along the arc
const RING_MAJOR_EVERY = 5; // every fifth mark is longer and gold
// The ring turns a little on its own, on top of the sphere's turn, so the two
// read as separate objects. Seconds per extra turn.
export const RING_SPIN_PERIOD = 240;
// Light of the ring. The far half is dimmed where the sphere covers it.
export const RING_ALPHA = 0.7;
export const RING_OCCLUDED = 0.1;
// The far half is also a little dimmer where nothing covers it.
export const RING_FAR = 0.75;

export type SphereData = {
  count: number;
  /** Position (object space). */
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** Unit direction from the centre (used as the surface normal). */
  ux: Float32Array;
  uy: Float32Array;
  uz: Float32Array;
  layer: Uint8Array;
  tone: Uint8Array;
  /** Base radius in pixels, for a sphere drawn 720 px wide. */
  size: Float32Array;
  /** 1 for the few particles that get a faint glow. */
  glint: Uint8Array;
  /**
   * A fixed shuffle of 0..count-1. Drawing only the first N entries thins the
   * sphere evenly, keeping its shape, colours and density balance.
   */
  order: Uint32Array;
  /** Seconds one slow outward drift takes, or 0 for particles that never drift. */
  driftPeriod: Float32Array;
  /** Where in its drift each particle starts (0 to 1). */
  driftPhase: Float32Array;
  /**
   * Brightness of ring particles along the arc: 1 at the leading "now" mark,
   * fading toward the oldest end. 1 for every sphere particle (unused there).
   */
  fade: Float32Array;
};

export type SphereView = {
  /** Turn around the vertical axis, in radians. */
  yaw: number;
  /** Tilt toward the viewer, in radians. */
  pitch: number;
  /** Camera distance in sphere radii. Smaller means stronger perspective. */
  cameraDistance: number;
};

export const DEFAULT_SPHERE_VIEW: SphereView = {
  yaw: -0.55,
  pitch: 0.38,
  cameraDistance: 4.2,
};

export type ProjectedSphere = {
  count: number;
  sx: Float32Array;
  sy: Float32Array;
  /** Radius in CSS pixels. */
  radius: Float32Array;
  /** 0 to 1, already includes lighting and depth. */
  alpha: Float32Array;
  tone: Uint8Array;
  glint: Uint8Array;
  /** 0 = behind the sphere or inside it, 1 = in front. */
  group: Uint8Array;
};

type Vec3 = [number, number, number];

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const SEED = 7319;
const RING_SEED = 2207;

// Particle budget split. Surface carries the form, the rest adds volume.
const HALO_SHARE = 0.06;
const INTERIOR_SHARE = 0.14;

// Motion. Everything is slow and smooth; none of it is random per frame.
const DRIFT_SHARE = 0.012; // share of surface particles that sometimes drift out
// The ones that are exported are also read by the WebGL renderer, so both
// renderers stay in step.
export const DRIFT_DISTANCE = 0.16; // how far they go, in sphere radii
export const BREATH_PERIOD = 9; // seconds: the whole sphere swells and eases back
export const BREATH_SCALE = 0.012; // size change, 1.2%
export const BREATH_LIGHT = 0.03; // brightness change, 3%
export const SCAN_PERIOD = 18; // seconds for the brighter band to cross the sphere
export const SCAN_GAIN = 0.14; // how much brighter the band is
export const SCAN_WIDTH = 0.3; // band half-width, in sphere radii

// Lights in view space (direction toward the light).
export const KEY_LIGHT = normalize([-0.55, 0.62, 0.56]);
export const FILL_LIGHT = normalize([0.62, -0.38, 0.45]);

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

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

// 0 below `edge0`, 1 above `edge1`, smooth in between (same as GLSL smoothstep).
const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// View space back to object space. The forward rotation (turn around y by
// `yaw`, then tilt around x by `pitch`) is written inline in projectSphere.
function rotateFromView(v: Vec3, view: SphereView): Vec3 {
  const cy = Math.cos(-view.yaw);
  const sy = Math.sin(-view.yaw);
  const cp = Math.cos(-view.pitch);
  const sp = Math.sin(-view.pitch);
  const y1 = v[1] * cp - v[2] * sp;
  const z1 = v[1] * sp + v[2] * cp;
  return [v[0] * cy + z1 * sy, y1, -v[0] * sy + z1 * cy];
}

// A smooth, repeatable "noise": a few sine waves in 3D. Range about -1 to 1.
function createField(random: () => number): (p: Vec3) => number {
  const waves = Array.from({ length: 4 }, () => {
    const direction = (): number => (random() < 0.5 ? -1 : 1) * (1 + random() * 1.6);
    return { fx: direction(), fy: direction(), fz: direction(), phase: random() * TAU };
  });
  return (p) => {
    let sum = 0;
    for (const wave of waves) {
      sum += Math.sin(wave.fx * p[0] + wave.fy * p[1] + wave.fz * p[2] + wave.phase);
    }
    return clamp(sum / 3, -1, 1);
  };
}

type Cluster = { center: Vec3; weight: number };

// A few spots on the sphere where particles gather, like groups of related data.
function createClusters(random: () => number): Cluster[] {
  return Array.from({ length: 6 }, (_, k) => {
    const y = -0.7 + 1.4 * (((k * 0.6180339887 + 0.17) % 1 + 1) % 1);
    const theta = k * GOLDEN_ANGLE;
    const ring = Math.sqrt(1 - y * y);
    return {
      center: [Math.cos(theta) * ring, y, Math.sin(theta) * ring] as Vec3,
      weight: 0.7 + random() * 0.3,
    };
  });
}

function clusterAngle(p: Vec3, cluster: Cluster): number {
  return Math.acos(clamp(dot(p, cluster.center), -1, 1));
}

function clusterField(p: Vec3, clusters: Cluster[], sigma: number): number {
  let total = 0;
  for (const cluster of clusters) {
    const angle = clusterAngle(p, cluster);
    total += cluster.weight * Math.exp(-((angle / sigma) ** 2));
  }
  return total;
}

/**
 * Creates the particles. Deterministic: the same quality always gives the same
 * sphere. Nothing here uses Math.random.
 */
export function createSphereData(
  quality: SphereQuality,
  view: SphereView = DEFAULT_SPHERE_VIEW,
): SphereData {
  const random = createRandom(SEED);
  const sphereCount = PARTICLE_COUNTS[quality];
  const ringCount = RING_COUNTS[quality];
  const total = sphereCount + ringCount;
  const haloCount = Math.round(sphereCount * HALO_SHARE);
  const interiorCount = Math.round(sphereCount * INTERIOR_SHARE);
  const surfaceCount = sphereCount - haloCount - interiorCount;

  const reliefField = createField(random);
  const densityField = createField(random);
  const toneFieldA = createField(random);
  const toneFieldB = createField(random);
  const clusters = createClusters(random);

  const data: SphereData = {
    count: total,
    x: new Float32Array(total),
    y: new Float32Array(total),
    z: new Float32Array(total),
    ux: new Float32Array(total),
    uy: new Float32Array(total),
    uz: new Float32Array(total),
    layer: new Uint8Array(total),
    tone: new Uint8Array(total),
    size: new Float32Array(total),
    glint: new Uint8Array(total),
    order: new Uint32Array(total),
    driftPeriod: new Float32Array(total),
    driftPhase: new Float32Array(total),
    fade: new Float32Array(total).fill(1),
  };

  let next = 0;
  const place = (direction: Vec3, radius: number, layer: number, size: number): void => {
    data.x[next] = direction[0] * radius;
    data.y[next] = direction[1] * radius;
    data.z[next] = direction[2] * radius;
    data.ux[next] = direction[0];
    data.uy[next] = direction[1];
    data.uz[next] = direction[2];
    data.layer[next] = layer;
    data.size[next] = size;
    next++;
  };

  // --- Surface: an even lattice (Fibonacci), thinned by a density map. ---
  // The lattice gives the structured look. The density map (soft noise, six
  // clusters, faint latitude bands) removes particles in some places and keeps
  // them in others, so the surface has natural variation instead of a grid.
  const latticeCount = surfaceCount * 2;
  const spacing = Math.sqrt((4 * Math.PI) / latticeCount);
  // Plain typed arrays (not one object per candidate): much faster to build and sort.
  const candidateDirections = new Float64Array(latticeCount * 3);
  const candidateScores = new Float64Array(latticeCount);

  for (let i = 0; i < latticeCount; i++) {
    const y = 1 - (2 * (i + 0.5)) / latticeCount;
    const ring = Math.sqrt(1 - y * y);
    const theta = i * GOLDEN_ANGLE;
    let p: Vec3 = [Math.cos(theta) * ring, y, Math.sin(theta) * ring];

    const t1 = normalize(cross(p, Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const t2 = cross(p, t1);
    const j1 = (random() - 0.5) * spacing * 0.7;
    const j2 = (random() - 0.5) * spacing * 0.7;
    p = normalize([
      p[0] + t1[0] * j1 + t2[0] * j2,
      p[1] + t1[1] * j1 + t2[1] * j2,
      p[2] + t1[2] * j1 + t2[2] * j2,
    ]);

    // Faint bands of density, bent by the noise so they are never ruler-straight.
    const noise = densityField(p);
    const strata = 0.88 + 0.12 * Math.cos(9 * (Math.asin(p[1]) + 0.35 * noise) + 0.7);
    const density = (0.4 + 0.2 * noise + 0.65 * clusterField(p, clusters, 0.36)) * strata;
    candidateDirections[i * 3] = p[0];
    candidateDirections[i * 3 + 1] = p[1];
    candidateDirections[i * 3 + 2] = p[2];
    candidateScores[i] = density * (0.6 + 0.8 * random());
  }

  const bestFirst = Array.from({ length: latticeCount }, (_, i) => i).sort(
    (a, b) => candidateScores[b] - candidateScores[a],
  );

  for (let i = 0; i < surfaceCount; i++) {
    const chosen = bestFirst[i] * 3;
    let p: Vec3 = [
      candidateDirections[chosen],
      candidateDirections[chosen + 1],
      candidateDirections[chosen + 2],
    ];

    // Pull particles slightly toward the nearest cluster centres: tighter groups.
    for (const cluster of clusters) {
      const angle = clusterAngle(p, cluster);
      const pull = 0.14 * cluster.weight * Math.exp(-((angle / 0.3) ** 2));
      p = normalize([
        p[0] + (cluster.center[0] - p[0]) * pull,
        p[1] + (cluster.center[1] - p[1]) * pull,
        p[2] + (cluster.center[2] - p[2]) * pull,
      ]);
    }

    const radius = 1 + 0.028 * reliefField(p) + (random() - 0.5) * 0.012;
    const gather = clamp(clusterField(p, clusters, 0.36), 0, 1);
    const size = (0.75 + 1.0 * Math.pow(random(), 2.4)) * (1 + 0.25 * gather);
    place(p, radius, LAYER_SURFACE, size);
  }

  // --- Interior: a thin volume under the shell, seen through the front. ---
  const randomDirection = (): Vec3 => {
    const y = 2 * random() - 1;
    const theta = TAU * random();
    const ring = Math.sqrt(1 - y * y);
    return [Math.cos(theta) * ring, y, Math.sin(theta) * ring];
  };

  let made = 0;
  for (let tries = 0; made < interiorCount && tries < interiorCount * 40; tries++) {
    const p = randomDirection();
    const accept = 0.35 + 0.25 * densityField(p) + 0.7 * clusterField(p, clusters, 0.4);
    if (random() > accept) continue;
    place(p, 0.45 + 0.5 * Math.sqrt(random()), LAYER_INTERIOR, 0.5 + 0.55 * random());
    made++;
  }
  while (made < interiorCount) {
    place(randomDirection(), 0.45 + 0.5 * Math.sqrt(random()), LAYER_INTERIOR, 0.5 + 0.55 * random());
    made++;
  }

  // --- Halo: sparse particles just outside the shell, mostly above clusters. ---
  made = 0;
  for (let tries = 0; made < haloCount && tries < haloCount * 40; tries++) {
    const p = randomDirection();
    const accept = 0.25 + 0.9 * clusterField(p, clusters, 0.42);
    if (random() > accept) continue;
    place(p, 1.05 + 0.27 * Math.pow(random(), 1.7), LAYER_HALO, 0.5 + 0.55 * random());
    made++;
  }
  while (made < haloCount) {
    place(randomDirection(), 1.05 + 0.27 * Math.pow(random(), 1.7), LAYER_HALO, 0.5 + 0.55 * random());
    made++;
  }

  assignTones(data, sphereCount, view, random, clusters, toneFieldA, toneFieldB);

  // A few bright particles get a faint glow.
  for (let i = 0; i < sphereCount; i++) {
    const warm = data.tone[i] === TONE_BONE || data.tone[i] === TONE_GOLD;
    if (warm && data.layer[i] === LAYER_SURFACE && random() < 0.14) data.glint[i] = 1;
  }

  // Motion data. Created last on purpose: it uses random numbers only after
  // everything above, so the static sphere stays exactly as it was approved.
  const sphereOrder = new Uint32Array(sphereCount);
  for (let i = 0; i < sphereCount; i++) sphereOrder[i] = i;
  for (let i = sphereCount - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const held = sphereOrder[i];
    sphereOrder[i] = sphereOrder[j];
    sphereOrder[j] = held;
  }
  for (let i = 0; i < sphereCount; i++) {
    if (data.layer[i] === LAYER_SURFACE && random() < DRIFT_SHARE) {
      data.driftPeriod[i] = 7 + random() * 5;
      data.driftPhase[i] = random();
    }
  }

  // The ring has its own random numbers, so adding it changed nothing above.
  const ringOrder = placeRing(data, sphereCount, ringCount);

  // One drawing order for both: ring entries spread evenly between the sphere
  // entries, so thinning keeps the same share of each.
  let fromSphere = 0;
  let fromRing = 0;
  for (let k = 0; k < total; k++) {
    const ringDue = Math.floor(((k + 1) * ringCount) / total) > fromRing;
    data.order[k] = ringDue ? ringOrder[fromRing++] : sphereOrder[fromSphere++];
  }

  return data;
}

// The orbital time ring, written into the particles after the sphere.
//   - A thin line along an open arc, brightest at its leading end ("now") and
//     fading toward its oldest end.
//   - Graduation marks across the line, every fifth one longer and gold.
//   - One larger gold mark at the leading end.
// The angle grows from the leading end toward the tail; the motion turns the
// ring toward smaller angles, so the "now" mark leads.
function placeRing(data: SphereData, start: number, count: number): Uint32Array {
  const random = createRandom(RING_SEED);
  const arc = TAU * (1 - RING_GAP);
  // Where the leading mark sits in the approved static pose: front right.
  const headAngle = 0.7 + DEFAULT_SPHERE_VIEW.yaw;

  const marksIn = (tick: number): number => (tick % RING_MAJOR_EVERY === 0 ? 11 : 5);
  let markCount = 0;
  for (let t = 0; t < RING_TICKS; t++) markCount += marksIn(t);
  const lineCount = count - markCount - 1;

  let next = start;
  const put = (age: number, height: number, tone: number, size: number, glint: number): void => {
    const angle = headAngle + age * arc;
    const radius = RING_RADIUS + (random() - 0.5) * 0.008;
    data.x[next] = Math.cos(angle) * radius;
    data.y[next] = height;
    data.z[next] = Math.sin(angle) * radius;
    // The ring is not lit like the sphere; its direction is only kept tidy.
    data.ux[next] = Math.cos(angle);
    data.uy[next] = 0;
    data.uz[next] = Math.sin(angle);
    data.layer[next] = LAYER_RING;
    data.tone[next] = tone;
    data.size[next] = size;
    data.glint[next] = glint;
    data.fade[next] = 0.35 + 0.65 * Math.pow(1 - age, 1.6);
    next++;
  };

  // The leading "now" mark.
  put(0, 0, TONE_GOLD, 1.7, 1);

  // The line: evenly spaced along the arc, with a little jitter.
  for (let i = 0; i < lineCount; i++) {
    const age = (i + 0.5 + (random() - 0.5) * 0.6) / lineCount;
    put(age, (random() - 0.5) * 0.006, TONE_ICE, 0.7 + 0.2 * random(), 0);
  }

  // Graduation marks: short vertical rows of particles across the line.
  for (let t = 0; t < RING_TICKS; t++) {
    const major = t % RING_MAJOR_EVERY === 0;
    const age = (t + 0.5) / RING_TICKS;
    const n = marksIn(t);
    const half = major ? 0.06 : 0.025;
    for (let j = 0; j < n; j++) {
      const height = -half + (2 * half * j) / (n - 1);
      put(age, height, major ? TONE_GOLD : TONE_BONE, major ? 0.8 : 0.7, 0);
    }
  }

  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) order[i] = start + i;
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const held = order[i];
    order[i] = order[j];
    order[j] = held;
  }
  return order;
}

// Colours are placed in groups of related particles, not scattered one by one,
// and the shares match TONE_SHARE exactly (the shares are counted, not hoped for).
//   gold   : the lit upper-left rim (warm light)
//   violet : the lower-right side (cool fill)
//   bone   : bright points, mostly inside the clusters
//   ice    : the lit side; cobalt: the shaded side
function assignTones(
  data: SphereData,
  sphereCount: number,
  view: SphereView,
  random: () => number,
  clusters: Cluster[],
  fieldA: (p: Vec3) => number,
  fieldB: (p: Vec3) => number,
): void {
  const total = sphereCount;
  const goldCount = Math.round(total * TONE_SHARE[TONE_GOLD]);
  const violetCount = Math.round(total * TONE_SHARE[TONE_VIOLET]);
  const boneCount = Math.round(total * TONE_SHARE[TONE_BONE]);
  const iceCount = Math.round(total * TONE_SHARE[TONE_ICE]);

  // Directions are chosen in view space, then converted to object space so the
  // colours stay attached to the sphere if it ever turns.
  const goldAxis = rotateFromView(normalize([-0.6, 0.5, 0.62]), view);
  const violetAxis = rotateFromView(normalize([0.6, -0.5, 0.62]), view);

  let remaining: number[] = Array.from({ length: total }, (_, i) => i);

  // Gives `tone` to the `count` remaining particles with the highest score.
  const scores = new Float64Array(total);
  const take = (count: number, score: (i: number, p: Vec3) => number, tone: number): void => {
    for (const i of remaining) {
      scores[i] = score(i, [data.ux[i], data.uy[i], data.uz[i]]);
    }
    const ordered = remaining.slice().sort((a, b) => scores[b] - scores[a]);
    for (let k = 0; k < count; k++) data.tone[ordered[k]] = tone;
    remaining = ordered.slice(count);
  };

  take(goldCount, (_, p) => dot(p, goldAxis) + 0.3 * fieldA(p) + 0.3 * random(), TONE_GOLD);
  take(violetCount, (_, p) => dot(p, violetAxis) + 0.3 * fieldB(p) + 0.3 * random(), TONE_VIOLET);
  take(
    boneCount,
    (i, p) =>
      0.8 * clusterField(p, clusters, 0.4) +
      0.55 * random() +
      (data.layer[i] === LAYER_SURFACE ? 0.1 : 0),
    TONE_BONE,
  );
  // Ice and cobalt form soft patches spread over the whole sphere (no light
  // axis here: that would put every cobalt particle on the hidden far side).
  take(iceCount, (_, p) => 0.6 * fieldA(p) + 0.4 * fieldB(p) + 0.35 * random(), TONE_ICE);

  for (const i of remaining) data.tone[i] = TONE_COBALT;

  // Bone points are slightly larger: they read as highlights.
  for (let i = 0; i < total; i++) {
    if (data.tone[i] === TONE_BONE) data.size[i] *= 1.3;
    else if (data.tone[i] === TONE_GOLD) data.size[i] *= 1.15;
  }
}

/** Counts per tone and per layer, for reports and the preview page. */
// Tone counts cover the sphere only: the ring has its own fixed colours.
export function describeSphere(data: SphereData): {
  count: number;
  sphereCount: number;
  tones: number[];
  layers: number[];
} {
  const tones = [0, 0, 0, 0, 0];
  const layers = [0, 0, 0, 0];
  let sphereCount = 0;
  for (let i = 0; i < data.count; i++) {
    layers[data.layer[i]]++;
    if (data.layer[i] === LAYER_RING) continue;
    tones[data.tone[i]]++;
    sphereCount++;
  }
  return { count: data.count, sphereCount, tones, layers };
}

// How much each layer glows and how strong its rim light is.
export const LAYER_GAIN = [1, 0.55, 0.5];
export const LAYER_RIM = [1, 0.5, 0.5];

// Perceived brightness differs by colour: cobalt is much darker than ice on a
// dark background, so it needs more opacity to carry the same visual weight.
// Order: ice, cobalt, violet, bone, gold.
export const TONE_GAIN = [1, 2, 1.3, 1, 1.05];

/** Arrays the projection writes into. Create once, reuse for every frame. */
export function createProjectedSphere(capacity: number): ProjectedSphere {
  return {
    count: 0,
    sx: new Float32Array(capacity),
    sy: new Float32Array(capacity),
    radius: new Float32Array(capacity),
    alpha: new Float32Array(capacity),
    tone: new Uint8Array(capacity),
    glint: new Uint8Array(capacity),
    group: new Uint8Array(capacity),
  };
}

export type SphereMotion = {
  /** Seconds the animation has run (time spent paused does not count). */
  time: number;
  /** Share of the particles to draw, 0 to 1. Lower it to save work. */
  fraction: number;
};

/**
 * Projects the particles to a square of `sizePx` CSS pixels, with perspective
 * and lighting, into `out` (see createProjectedSphere).
 *
 * Without `motion` it draws every particle exactly where the approved static
 * sphere has them. With `motion` it adds the slow effects: a gentle breathing,
 * a brighter band that sweeps over the sphere, a few particles that drift out
 * and return, and an even thinning when `fraction` is below 1.
 */
export function projectSphere(
  data: SphereData,
  view: SphereView,
  sizePx: number,
  out: ProjectedSphere,
  motion?: SphereMotion,
): void {
  const total = data.count;
  const count = motion ? clamp(Math.round(total * motion.fraction), 1, total) : total;
  out.count = count;

  const animated = motion !== undefined;
  const time = motion ? motion.time : 0;
  const breath = animated ? Math.sin((TAU * time) / BREATH_PERIOD) : 0;
  const breathLight = animated
    ? 1 + BREATH_LIGHT * Math.sin((TAU * time) / BREATH_PERIOD + 0.8)
    : 1;
  const scanY = -1.35 + 2.7 * ((time % SCAN_PERIOD) / SCAN_PERIOD);
  // Drawing fewer particles: make each a little larger so the density feel holds.
  const thinning = animated ? Math.pow(total / count, 0.25) : 1;

  const half = sizePx / 2;
  // The sphere fills 60% of the width; the rest is halo.
  const scale = half * 0.6 * (1 + BREATH_SCALE * breath);
  const sizeFactor = clamp(sizePx / 720, 0.7, 1.4);
  const cy = Math.cos(view.yaw);
  const sy = Math.sin(view.yaw);
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  const ringAngle = (TAU * time) / RING_SPIN_PERIOD;
  const ringCos = Math.cos(ringAngle);
  const ringSin = Math.sin(ringAngle);

  for (let k = 0; k < count; k++) {
    const i = animated ? data.order[k] : k;

    let px = data.x[i];
    let py = data.y[i];
    let pz = data.z[i];

    // Drifting particles ease out and back along their own radius.
    if (animated && data.driftPeriod[i] > 0) {
      let u = time / data.driftPeriod[i] + data.driftPhase[i];
      u -= Math.floor(u);
      const wave = Math.sin(Math.PI * u);
      const reach = 1 + DRIFT_DISTANCE * wave * wave * wave * wave;
      px *= reach;
      py *= reach;
      pz *= reach;
    }

    const layer = data.layer[i];

    // The ring turns a little on its own (toward smaller angles: "now" leads).
    if (animated && layer === LAYER_RING) {
      const turnedX = px * ringCos + pz * ringSin;
      pz = pz * ringCos - px * ringSin;
      px = turnedX;
    }

    // Rotate the position.
    const x1 = px * cy + pz * sy;
    const z1 = -px * sy + pz * cy;
    const y2 = py * cp - z1 * sp;
    const z2 = py * sp + z1 * cp;

    // Rotate the direction (the normal), used for the light.
    const nx1 = data.ux[i] * cy + data.uz[i] * sy;
    const nz1 = -data.ux[i] * sy + data.uz[i] * cy;
    const ny = data.uy[i] * cp - nz1 * sp;
    const nz = data.uy[i] * sp + nz1 * cp;

    // Perspective: nearer particles are larger and shifted away from the centre.
    const perspective = view.cameraDistance / (view.cameraDistance - z2);
    out.sx[k] = half + x1 * perspective * scale;
    out.sy[k] = half - y2 * perspective * scale;

    if (layer === LAYER_RING) {
      // Not lit like the sphere: brightness comes from the place along the arc.
      // The far half is dimmed where the sphere's disc covers it (real depth).
      let ringAlpha = RING_ALPHA * data.fade[i] * breathLight;
      const front = z2 >= 0;
      if (!front) {
        const fromCentre = Math.hypot(x1, y2) * perspective;
        const uncovered = smoothstep(0.9, 1.08, fromCentre);
        ringAlpha *= (RING_OCCLUDED + (1 - RING_OCCLUDED) * uncovered) * RING_FAR;
      }
      out.alpha[k] = clamp(ringAlpha * TONE_GAIN[data.tone[i]], 0.05, 0.92);
      out.radius[k] = clamp(data.size[i] * sizeFactor * perspective * thinning, 0.4, 3.4);
      out.group[k] = front ? 1 : 0;
      out.tone[k] = data.tone[i];
      out.glint[k] = data.glint[i];
      continue;
    }

    // Light: warm key from the upper left, cool fill from the lower right,
    // and a rim that brightens the silhouette.
    const key = Math.max(0, nx1 * KEY_LIGHT[0] + ny * KEY_LIGHT[1] + nz * KEY_LIGHT[2]);
    const fill = Math.max(0, nx1 * FILL_LIGHT[0] + ny * FILL_LIGHT[1] + nz * FILL_LIGHT[2]);
    const rim = Math.pow(1 - Math.min(1, Math.abs(nz)), 2.2);
    const behind = nz < 0 || layer === LAYER_INTERIOR;

    // Ambient + key + fill + a gentle lift for faces turned to the viewer + a
    // light rim. The key/fill difference makes one side bright and the other dark.
    const facing = Math.max(0, nz);
    let light = 0.3 + 0.62 * key + 0.24 * fill + 0.16 * facing + 0.12 * rim * LAYER_RIM[layer];
    if (nz < 0 && layer !== LAYER_HALO) light *= 0.5; // far side: dimmer
    light *= LAYER_GAIN[layer];

    // Seen edge-on, many particles pile up in the same pixels and burn to
    // white. Fade them out as the surface turns away from the viewer.
    const edgeFade = 0.4 + 0.6 * Math.min(1, Math.abs(nz) / 0.5);

    // A band of extra light sweeps up the sphere's own vertical axis, and the
    // whole sphere breathes a little. Both are 1 (no change) when static.
    let bright = breathLight;
    if (animated) {
      const distance = (data.uy[i] - scanY) / SCAN_WIDTH;
      bright *= 1 + SCAN_GAIN * Math.exp(-distance * distance);
    }

    const depthFade = clamp(0.7 + (0.3 * (z2 + 1.35)) / 2.7, 0.5, 1);
    out.alpha[k] = clamp(
      light * depthFade * edgeFade * TONE_GAIN[data.tone[i]] * bright,
      0.05,
      0.92,
    );

    const rear = nz < 0 && layer !== LAYER_HALO ? 0.88 : 1;
    out.radius[k] = clamp(
      data.size[i] * sizeFactor * perspective * (0.82 + 0.3 * Math.min(1, light)) * rear * thinning,
      0.4,
      3.4,
    );
    out.group[k] = behind ? 0 : 1;
    out.tone[k] = data.tone[i];
    out.glint[k] = data.glint[i];
  }
}
