// WebGL2 renderer for the Intelligence Sphere.
//
// The particle data (positions, normals, sizes, tones) is uploaded to the GPU
// once. Every frame the CPU only sends a handful of numbers; the vertex shader
// does what projectSphere() does on the CPU (rotation, perspective, lighting,
// breathing, drift, brightness band) and the GPU draws the points.
//
// The lights, gains and motion constants come from sphere-engine.ts, so both
// renderers read the same numbers. The FORMULAS in the shader mirror
// projectSphere(): if one changes, change the other. The two are compared by
// rendering the same pose with both and measuring the pixel difference
// (docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md, section 4.8).
//
// Measured against the Canvas 2D renderer (docs/reviews): 5 to 19 times the
// frame rate, with about the same memory.

import {
  BREATH_LIGHT,
  BREATH_PERIOD,
  BREATH_SCALE,
  DRIFT_DISTANCE,
  FILL_LIGHT,
  KEY_LIGHT,
  LAYER_GAIN,
  LAYER_RIM,
  RING_ALPHA,
  RING_FAR,
  RING_OCCLUDED,
  RING_SPIN_PERIOD,
  SCAN_GAIN,
  SCAN_PERIOD,
  SCAN_WIDTH,
  SPHERE_PALETTE,
  TONE_GAIN,
  type SphereData,
} from "./sphere-engine";
import type { SphereFrame, SphereSurface } from "./sphere-surface";

const TAU = Math.PI * 2;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

// GLSL needs a decimal point in every float literal.
const glsl = (value: number): string => (Number.isInteger(value) ? `${value}.0` : String(value));

// ---------------------------------------------------------------------------
// Shaders (GLSL ES 3.00)
// ---------------------------------------------------------------------------

const PARTICLE_VERTEX = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;    // object-space position
layout(location = 1) in vec3 aDir;    // unit direction (the normal)
layout(location = 2) in vec4 aMisc;   // size, layer, tone, glint
layout(location = 3) in vec3 aDrift;  // drift period (s, 0 = none), phase, ring fade

uniform vec4 uView;    // cos(yaw), sin(yaw), cos(pitch), sin(pitch)
uniform float uCamera; // camera distance
uniform vec4 uFrame;   // half size (css px), scale (px per radius), size factor, thinning
uniform vec4 uMotion;  // animated (0/1), time (s), breath light, scan Y
uniform vec2 uRing;    // cos, sin of the ring's own turn
uniform float uCanvas; // canvas size in css px
uniform float uDpr;
uniform int uPass;     // 0 = behind (normal blend), 1 = front (additive), 2 = glints
uniform vec3 uKey;
uniform vec3 uFill;
uniform float uToneGain[5];
uniform float uLayerGain[3];
uniform float uLayerRim[3];
uniform vec3 uPalette[5];

out vec3 vColor;
out float vAlpha;
out float vRadius; // device px
out float vSize;   // point size, device px

const float PI = 3.14159265359;
const float DRIFT_DISTANCE = ${glsl(DRIFT_DISTANCE)};
const float SCAN_GAIN = ${glsl(SCAN_GAIN)};
const float SCAN_WIDTH = ${glsl(SCAN_WIDTH)};
const float RING_ALPHA = ${glsl(RING_ALPHA)};
const float RING_OCCLUDED = ${glsl(RING_OCCLUDED)};
const float RING_FAR = ${glsl(RING_FAR)};

void discardVertex() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 0.0;
  vColor = vec3(0.0);
  vAlpha = 0.0;
  vRadius = 0.0;
  vSize = 0.0;
}

void main() {
  float cy = uView.x, sy = uView.y, cp = uView.z, sp = uView.w;
  float animated = uMotion.x;
  float time = uMotion.y;

  int layer = int(aMisc.y + 0.5);
  int tone = int(aMisc.z + 0.5);

  vec3 p = aPos;
  if (animated > 0.5 && layer == 3) {
    p = vec3(p.x * uRing.x + p.z * uRing.y, p.y, p.z * uRing.x - p.x * uRing.y);
  }
  if (animated > 0.5 && aDrift.x > 0.0) {
    float u = fract(time / aDrift.x + aDrift.y);
    float wave = sin(PI * u);
    p *= 1.0 + DRIFT_DISTANCE * wave * wave * wave * wave;
  }

  float x1 = p.x * cy + p.z * sy;
  float z1 = -p.x * sy + p.z * cy;
  float y2 = p.y * cp - z1 * sp;
  float z2 = p.y * sp + z1 * cp;

  float nx1 = aDir.x * cy + aDir.z * sy;
  float nz1 = -aDir.x * sy + aDir.z * cy;
  float ny = aDir.y * cp - nz1 * sp;
  float nz = aDir.y * sp + nz1 * cp;

  float perspective = uCamera / (uCamera - z2);
  float sx = uFrame.x + x1 * perspective * uFrame.y;
  float syPx = uFrame.x - y2 * perspective * uFrame.y;

  float alpha;
  float radius;
  bool behind;

  if (layer == 3) {
    // The orbital time ring (see projectSphere): lit by its place on the arc,
    // the far half dimmed where the sphere's disc covers it.
    float ringAlpha = RING_ALPHA * aDrift.z * uMotion.z;
    behind = z2 < 0.0;
    if (behind) {
      float uncovered = smoothstep(0.9, 1.08, length(vec2(x1, y2)) * perspective);
      ringAlpha *= (RING_OCCLUDED + (1.0 - RING_OCCLUDED) * uncovered) * RING_FAR;
    }
    alpha = clamp(ringAlpha * uToneGain[tone], 0.05, 0.92);
    radius = clamp(aMisc.x * uFrame.z * perspective * uFrame.w, 0.4, 3.4);
  } else {
    vec3 n = vec3(nx1, ny, nz);
    float key = max(0.0, dot(n, uKey));
    float fill = max(0.0, dot(n, uFill));
    float rim = pow(1.0 - min(1.0, abs(nz)), 2.2);
    behind = nz < 0.0 || layer == 1;

    float facing = max(0.0, nz);
    float light = 0.3 + 0.62 * key + 0.24 * fill + 0.16 * facing + 0.12 * rim * uLayerRim[layer];
    if (nz < 0.0 && layer != 2) light *= 0.5;
    light *= uLayerGain[layer];

    float edgeFade = 0.4 + 0.6 * min(1.0, abs(nz) / 0.5);

    float bright = uMotion.z;
    if (animated > 0.5) {
      float d = (aDir.y - uMotion.w) / SCAN_WIDTH;
      bright *= 1.0 + SCAN_GAIN * exp(-d * d);
  }

  float depthFade = clamp(0.7 + 0.3 * (z2 + 1.35) / 2.7, 0.5, 1.0);
  alpha = clamp(light * depthFade * edgeFade * uToneGain[tone] * bright, 0.05, 0.92);

  float rear = (nz < 0.0 && layer != 2) ? 0.88 : 1.0;
  radius = clamp(
    aMisc.x * uFrame.z * perspective * (0.82 + 0.3 * min(1.0, light)) * rear * uFrame.w,
    0.4, 3.4);
  }

  bool front = !behind;
  bool glint = aMisc.w > 0.5;
  if (uPass == 0 && !behind) { discardVertex(); return; }
  if (uPass == 1 && !front) { discardVertex(); return; }
  if (uPass == 2) {
    if (!(front && glint)) { discardVertex(); return; }
    radius *= 3.2;
    alpha *= 0.12;
  }

  gl_Position = vec4(sx / uCanvas * 2.0 - 1.0, 1.0 - syPx / uCanvas * 2.0, 0.0, 1.0);
  vRadius = radius * uDpr;
  vSize = 2.0 * vRadius + 1.0;
  gl_PointSize = vSize;
  vColor = uPalette[tone];
  vAlpha = alpha;
}
`;

const PARTICLE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
in float vRadius;
in float vSize;
out vec4 outColor;

void main() {
  float dist = length(gl_PointCoord - 0.5) * vSize;
  float coverage = clamp(vRadius + 0.5 - dist, 0.0, 1.0);
  float a = vAlpha * coverage;
  outColor = vec4(vColor * a, a);   // premultiplied
}
`;

// Full-screen triangle for the faint ambient glow behind the particles.
const GLOW_VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

const GLOW_FRAGMENT = `#version 300 es
precision highp float;
uniform float uCanvas; // css px
uniform float uDpr;
out vec4 outColor;

void main() {
  vec2 p = gl_FragCoord.xy / uDpr;
  float d = length(p - vec2(uCanvas * 0.5)) / uCanvas;
  float t = clamp((d - 0.08) / 0.42, 0.0, 1.0);
  vec3 cobalt = vec3(47.0, 91.0, 255.0) / 255.0;
  vec3 violet = vec3(139.0, 108.0, 255.0) / 255.0;
  vec3 color = mix(cobalt, violet, clamp(t / 0.55, 0.0, 1.0));
  float a = t < 0.55 ? mix(0.07, 0.04, t / 0.55) : mix(0.04, 0.0, (t - 0.55) / 0.45);
  outColor = vec4(color * a, a);
}
`;

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

const FLOATS_PER_PARTICLE = 13;
// The largest particle is under 8 px across; anything above this is plenty.
const MIN_POINT_SIZE = 64;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("createShader failed");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error("createProgram failed");
  const vs = compile(gl, gl.VERTEX_SHADER, vertex);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Program link error: ${log}`);
  }
  return program;
}

// Interleaved particle buffer, in the engine's shuffled order, so drawing the
// first N vertices thins the sphere evenly (the same as the Canvas 2D path).
function packParticles(data: SphereData): Float32Array {
  const packed = new Float32Array(data.count * FLOATS_PER_PARTICLE);
  for (let k = 0; k < data.count; k++) {
    const i = data.order[k];
    const o = k * FLOATS_PER_PARTICLE;
    packed[o] = data.x[i];
    packed[o + 1] = data.y[i];
    packed[o + 2] = data.z[i];
    packed[o + 3] = data.ux[i];
    packed[o + 4] = data.uy[i];
    packed[o + 5] = data.uz[i];
    packed[o + 6] = data.size[i];
    packed[o + 7] = data.layer[i];
    packed[o + 8] = data.tone[i];
    packed[o + 9] = data.glint[i];
    packed[o + 10] = data.driftPeriod[i];
    packed[o + 11] = data.driftPhase[i];
    packed[o + 12] = data.fade[i];
  }
  return packed;
}

function describeGpu(gl: WebGL2RenderingContext): string {
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  return String(debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}

/**
 * Creates the WebGL2 surface, or returns null if WebGL2 is not usable (the
 * caller then uses Canvas 2D). Throws if shaders fail to build.
 *
 * Software renderers are accepted on purpose: measured on one, WebGL2 was still
 * faster than Canvas 2D. The component's frame-time monitor handles a slow GPU.
 */
export function createWebglSurface(initialData: SphereData): SphereSurface | null {
  const canvas = document.createElement("canvas");
  const created = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  }) as WebGL2RenderingContext | null;
  if (!created) return null;
  // A separately declared, non-null type: TypeScript does not keep the narrowing
  // above inside the nested functions below.
  const gl: WebGL2RenderingContext = created;

  const pointRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array;
  if (pointRange[1] < MIN_POINT_SIZE) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  const description = `WebGL2, ${describeGpu(gl)}`;

  const palette = new Float32Array(SPHERE_PALETTE.length * 3);
  SPHERE_PALETTE.forEach((tone, i) => {
    palette[i * 3] = tone.rgb[0] / 255;
    palette[i * 3 + 1] = tone.rgb[1] / 255;
    palette[i * 3 + 2] = tone.rgb[2] / 255;
  });

  let total = initialData.count;
  let packed = packParticles(initialData);

  let particleProgram: WebGLProgram | null = null;
  let glowProgram: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let emptyVao: WebGLVertexArrayObject | null = null;
  let uniforms: Record<string, WebGLUniformLocation | null> = {};
  let glowUniforms: Record<string, WebGLUniformLocation | null> = {};
  let lost = false;
  let disposed = false;
  let cssSize = 0;
  let dpr = 1;

  function uploadParticles(): void {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, packed, gl.STATIC_DRAW);
  }

  // Builds every GPU object. Also used after a lost context is restored, when
  // all of them (and any extension) must be created again.
  function setup(): void {
    particleProgram = link(gl, PARTICLE_VERTEX, PARTICLE_FRAGMENT);
    glowProgram = link(gl, GLOW_VERTEX, GLOW_FRAGMENT);
    const names = [
      "uView", "uCamera", "uFrame", "uMotion", "uRing", "uCanvas", "uDpr", "uPass",
      "uKey", "uFill", "uToneGain", "uLayerGain", "uLayerRim", "uPalette",
    ];
    uniforms = {};
    for (const name of names) uniforms[name] = gl.getUniformLocation(particleProgram, name);
    glowUniforms = {
      uCanvas: gl.getUniformLocation(glowProgram, "uCanvas"),
      uDpr: gl.getUniformLocation(glowProgram, "uDpr"),
    };

    buffer = gl.createBuffer();
    vao = gl.createVertexArray();
    emptyVao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    uploadParticles();
    const stride = FLOATS_PER_PARTICLE * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 40);
    gl.bindVertexArray(null);
  }

  function teardown(): void {
    if (!gl.isContextLost()) {
      if (buffer) gl.deleteBuffer(buffer);
      if (vao) gl.deleteVertexArray(vao);
      if (emptyVao) gl.deleteVertexArray(emptyVao);
      if (particleProgram) gl.deleteProgram(particleProgram);
      if (glowProgram) gl.deleteProgram(glowProgram);
    }
    buffer = vao = emptyVao = null;
    particleProgram = glowProgram = null;
  }

  const onLost = (event: Event) => {
    event.preventDefault(); // lets the browser restore the context later
    lost = true;
  };
  const onRestored = () => {
    try {
      setup();
      lost = false;
    } catch {
      lost = true;
    }
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  try {
    setup();
  } catch (error) {
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    teardown();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    throw error;
  }

  return {
    kind: "webgl2",
    canvas,
    description,

    setData(next) {
      total = next.count;
      packed = packParticles(next);
      if (!lost && !disposed) {
        gl.bindVertexArray(vao);
        uploadParticles();
        gl.bindVertexArray(null);
      }
    },

    resize(sizeCss, ratio) {
      cssSize = sizeCss;
      dpr = ratio;
      canvas.width = Math.round(sizeCss * ratio);
      canvas.height = Math.round(sizeCss * ratio);
    },

    render(frame: SphereFrame) {
      if (lost || disposed || !particleProgram || !glowProgram) return;

      const count = frame.animated ? clamp(Math.round(total * frame.fraction), 1, total) : total;
      const time = frame.animated ? frame.time : 0;
      const breath = frame.animated ? Math.sin((TAU * time) / BREATH_PERIOD) : 0;
      const breathLight = frame.animated
        ? 1 + BREATH_LIGHT * Math.sin((TAU * time) / BREATH_PERIOD + 0.8)
        : 1;
      const scanY = -1.35 + 2.7 * ((time % SCAN_PERIOD) / SCAN_PERIOD);
      const thinning = frame.animated ? Math.pow(total / count, 0.25) : 1;
      const half = cssSize / 2;
      const scale = half * 0.6 * (1 + BREATH_SCALE * breath);
      const sizeFactor = clamp(cssSize / 720, 0.7, 1.4);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);

      // Ambient glow (normal blending).
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(glowProgram);
      gl.uniform1f(glowUniforms.uCanvas, cssSize);
      gl.uniform1f(glowUniforms.uDpr, dpr);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Particles.
      gl.useProgram(particleProgram);
      gl.uniform4f(
        uniforms.uView,
        Math.cos(frame.view.yaw),
        Math.sin(frame.view.yaw),
        Math.cos(frame.view.pitch),
        Math.sin(frame.view.pitch),
      );
      gl.uniform1f(uniforms.uCamera, frame.view.cameraDistance);
      gl.uniform4f(uniforms.uFrame, half, scale, sizeFactor, thinning);
      gl.uniform4f(uniforms.uMotion, frame.animated ? 1 : 0, time, breathLight, scanY);
      const ringAngle = (TAU * time) / RING_SPIN_PERIOD;
      gl.uniform2f(uniforms.uRing, Math.cos(ringAngle), Math.sin(ringAngle));
      gl.uniform1f(uniforms.uCanvas, cssSize);
      gl.uniform1f(uniforms.uDpr, dpr);
      gl.uniform3fv(uniforms.uKey, KEY_LIGHT);
      gl.uniform3fv(uniforms.uFill, FILL_LIGHT);
      gl.uniform1fv(uniforms.uToneGain, TONE_GAIN);
      gl.uniform1fv(uniforms.uLayerGain, LAYER_GAIN);
      gl.uniform1fv(uniforms.uLayerRim, LAYER_RIM);
      gl.uniform3fv(uniforms.uPalette, palette);
      gl.bindVertexArray(vao);

      // Pass 0: the far side and the inside (normal blending, they sit behind).
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(uniforms.uPass, 0);
      gl.drawArrays(gl.POINTS, 0, count);
      // Pass 1: the near side and the halo (additive, light adds up).
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(uniforms.uPass, 1);
      gl.drawArrays(gl.POINTS, 0, count);
      // Pass 2: the faint glow of the few bright particles.
      gl.uniform1i(uniforms.uPass, 2);
      gl.drawArrays(gl.POINTS, 0, count);

      gl.bindVertexArray(null);
    },

    isLost() {
      return lost || gl.isContextLost();
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      teardown();
      // Releases the GPU context now instead of waiting for garbage collection.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
