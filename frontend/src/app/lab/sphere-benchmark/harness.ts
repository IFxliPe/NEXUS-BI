// LAB (development only): benchmark harness for the sphere renderers. It drives
// the same SphereSurface implementations the product uses (Canvas 2D and
// WebGL2) under identical conditions: same data, same view, same loop.
//
// It exposes `window.__bench`, which an external script (Chrome DevTools
// Protocol) drives and measures. See docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md.
// The page is a 404 in production builds (see ../layout.tsx).

import { createCanvas2dSurface } from "@/components/visualization/sphere-canvas";
import {
  DEFAULT_SPHERE_VIEW,
  createSphereData,
  type SphereData,
  type SphereQuality,
  type SphereView,
} from "@/components/visualization/sphere-engine";
import { createSphereSurface, type SphereSurface } from "@/components/visualization/sphere-surface";
import { createWebglSurface } from "@/components/visualization/sphere-webgl";

export type RendererName = "canvas2d" | "webgl2";
export type ParticleCount = 3500 | 8000 | 16000;

export type BenchConfig = {
  renderer: RendererName;
  count: ParticleCount;
  /** Square size in CSS pixels. */
  size: number;
  /** Pretend WebGL2 does not exist, to test the fallback. */
  forceNoWebgl2?: boolean;
};

const COUNT_TO_QUALITY: Record<ParticleCount, SphereQuality> = {
  3500: "low",
  8000: "medium",
  16000: "high",
};

// Same motion settings as IntelligenceSphere.tsx (those constants are private
// to that file).
const TAU = Math.PI * 2;
const ROTATION_PERIOD_S = 120;
const NOD_AMPLITUDE = 0.05;
const NOD_PERIOD_S = 45;

function viewAt(time: number): SphereView {
  return {
    yaw: DEFAULT_SPHERE_VIEW.yaw + (TAU * time) / ROTATION_PERIOD_S,
    pitch: DEFAULT_SPHERE_VIEW.pitch + NOD_AMPLITUDE * Math.sin((TAU * time) / NOD_PERIOD_S),
    cameraDistance: DEFAULT_SPHERE_VIEW.cameraDistance,
  };
}

const heapBytes = (): number | null =>
  (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;

function summarise(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    n: values.length,
    mean: round(mean),
    p50: round(at(0.5)),
    p95: round(at(0.95)),
    p99: round(at(0.99)),
    max: round(sorted[sorted.length - 1]),
  };
}

// Forces the browser to finish drawing, so a frame can be timed end to end.
function finishDrawing(surface: SphereSurface): void {
  if (surface.kind === "canvas2d") {
    surface.canvas.getContext("2d")?.getImageData(0, 0, 1, 1);
  } else {
    const gl = surface.canvas.getContext("webgl2");
    gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
}

// Makes getContext("webgl2") return null, to test the fallback path.
function blockWebgl2(): () => void {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    type: string,
    ...rest: unknown[]
  ) {
    if (type === "webgl2") return null;
    return original.apply(this, [type, ...rest] as unknown as Parameters<typeof original>);
  } as typeof original;
  return () => {
    HTMLCanvasElement.prototype.getContext = original;
  };
}

// ---- The API driven from outside ----

export type InitReport = {
  requested: RendererName;
  used: RendererName;
  description: string;
  fallbackReason: string | null;
  particles: number;
  sizeCss: number;
  dpr: number;
  dataMs: number;
  initMs: number;
  firstFrameMs: number;
};

export type BenchApi = {
  init(config: BenchConfig): Promise<InitReport>;
  runRealtime(seconds: number): Promise<unknown>;
  runSync(frames: number): unknown;
  freeze(time: number, animated: boolean): string;
  resize(size: number): { cssSize: number; pixelWidth: number; pixelHeight: number };
  /** Whether WebGL2 can be created on this device, and on which GPU. */
  support(): { available: boolean; description: string; reason: string | null };
  simulateContextLoss(): Promise<unknown>;
  cycle(renderer: RendererName, count: ParticleCount, times: number): Promise<unknown>;
  heapMB(): number | null;
  dispose(): void;
};

declare global {
  interface Window {
    __bench?: BenchApi;
  }
}

/** Installs window.__bench on the page. Returns a cleanup function. */
export function installBenchmark(stage: HTMLElement): () => void {
  let current: { surface: SphereSurface; data: SphereData } | null = null;
  let dpr = 1;

  function dispose() {
    if (!current) return;
    current.surface.canvas.remove();
    current.surface.dispose();
    current = null;
  }

  const raf = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const api: BenchApi = {
    async init(config) {
      dispose();
      dpr = window.devicePixelRatio || 1;

      const dataStart = performance.now();
      const data = createSphereData(COUNT_TO_QUALITY[config.count]);
      const dataMs = performance.now() - dataStart;

      const initStart = performance.now();
      let surface: SphereSurface;
      let fallbackReason: string | null = null;
      if (config.renderer === "webgl2") {
        const restore = config.forceNoWebgl2 ? blockWebgl2() : null;
        try {
          const choice = createSphereSurface(data, true);
          surface = choice.surface;
          fallbackReason = choice.fallbackReason;
        } finally {
          restore?.();
        }
      } else {
        surface = createCanvas2dSurface(data);
      }

      surface.resize(config.size, dpr);
      surface.canvas.style.width = `${config.size}px`;
      surface.canvas.style.height = `${config.size}px`;
      stage.appendChild(surface.canvas);
      const initMs = performance.now() - initStart;

      const frameStart = performance.now();
      surface.render({ view: viewAt(0), time: 0, animated: true, fraction: 1 });
      finishDrawing(surface);
      const firstFrameMs = performance.now() - frameStart;

      current = { surface, data };
      return {
        requested: config.renderer,
        used: surface.kind,
        description: surface.description,
        fallbackReason,
        particles: data.count,
        sizeCss: config.size,
        dpr,
        dataMs: Math.round(dataMs * 10) / 10,
        initMs: Math.round(initMs * 10) / 10,
        firstFrameMs: Math.round(firstFrameMs * 10) / 10,
      };
    },

    // Real-time run: frames are paced by the browser (requestAnimationFrame).
    runRealtime(seconds) {
      return new Promise((resolve) => {
        if (!current) throw new Error("init first");
        const { surface } = current;
        const intervals: number[] = [];
        const work: number[] = [];
        const bucketFrames: number[] = [];
        const warmup = 10;
        let last = performance.now();
        const start = last;
        let sim = 0;
        let count = 0;

        function frame(now: number) {
          const elapsed = now - last;
          last = now;
          sim += Math.min(elapsed, 50) / 1000;
          const t0 = performance.now();
          surface.render({ view: viewAt(sim), time: sim, animated: true, fraction: 1 });
          const spent = performance.now() - t0;

          count++;
          if (count > warmup) {
            intervals.push(elapsed);
            work.push(spent);
            const bucket = Math.floor((now - start) / 1000);
            bucketFrames[bucket] = (bucketFrames[bucket] ?? 0) + 1;
          }
          if (now - start < seconds * 1000) requestAnimationFrame(frame);
          else finish();
        }

        function finish() {
          const interval = summarise(intervals);
          // Per-second frame counts; the first and last buckets are partial.
          const perSecond = bucketFrames.slice(1, -1);
          const third = Math.max(1, Math.floor(perSecond.length / 3));
          const mean = (list: number[]) =>
            list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
          const firstFps = mean(perSecond.slice(0, third));
          const lastFps = mean(perSecond.slice(-third));
          resolve({
            seconds,
            frames: intervals.length,
            fpsMean: interval ? Math.round((1000 / interval.mean) * 10) / 10 : 0,
            frameIntervalMs: interval,
            over20ms: intervals.filter((v) => v > 20).length,
            over34ms: intervals.filter((v) => v > 34).length,
            jsWorkMs: summarise(work),
            perSecondFps: perSecond,
            stability: {
              firstThirdFps: Math.round(firstFps * 10) / 10,
              lastThirdFps: Math.round(lastFps * 10) / 10,
              changePct: firstFps ? Math.round(((lastFps - firstFps) / firstFps) * 1000) / 10 : 0,
            },
          });
        }

        requestAnimationFrame(frame);
      });
    },

    // Throughput run: back-to-back frames, each forced to finish before the next.
    // Not limited by the display refresh, so it shows the true cost per frame.
    runSync(frames) {
      if (!current) throw new Error("init first");
      const { surface } = current;
      for (let i = 0; i < 10; i++) {
        surface.render({ view: viewAt(i / 30), time: i / 30, animated: true, fraction: 1 });
        finishDrawing(surface);
      }
      const times: number[] = [];
      for (let i = 0; i < frames; i++) {
        const time = (i + 10) / 30;
        const t0 = performance.now();
        surface.render({ view: viewAt(time), time, animated: true, fraction: 1 });
        finishDrawing(surface);
        times.push(performance.now() - t0);
      }
      const summary = summarise(times);
      return {
        frames,
        msPerFrame: summary,
        maxFps: summary ? Math.round((1000 / summary.mean) * 10) / 10 : 0,
      };
    },

    freeze(time, animated) {
      if (!current) throw new Error("init first");
      current.surface.render({
        view: animated ? viewAt(time) : DEFAULT_SPHERE_VIEW,
        time,
        animated,
        fraction: 1,
      });
      return current.surface.canvas.toDataURL("image/png"); // same task: buffer still valid
    },

    resize(size) {
      if (!current) throw new Error("init first");
      current.surface.resize(size, dpr);
      current.surface.canvas.style.width = `${size}px`;
      current.surface.canvas.style.height = `${size}px`;
      current.surface.render({ view: viewAt(1), time: 1, animated: true, fraction: 1 });
      return {
        cssSize: size,
        pixelWidth: current.surface.canvas.width,
        pixelHeight: current.surface.canvas.height,
      };
    },

    support() {
      const probe = createWebglSurface(createSphereData("low"));
      if (!probe) return { available: false, description: "none", reason: "WebGL2 is not available" };
      const description = probe.description;
      probe.dispose();
      return { available: true, description, reason: null };
    },

    // Loses the WebGL context and lets the browser restore it.
    async simulateContextLoss() {
      if (!current || current.surface.kind !== "webgl2") return { skipped: "not a WebGL2 sphere" };
      const { surface } = current;
      const extension = surface.canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context");
      if (!extension) return { skipped: "WEBGL_lose_context is not available" };

      extension.loseContext();
      await wait(150);
      const lost = surface.isLost();
      extension.restoreContext();
      for (let i = 0; i < 30 && surface.isLost(); i++) await wait(100);
      const restored = !surface.isLost();

      await raf();
      surface.render({ view: viewAt(2), time: 2, animated: true, fraction: 1 });
      return {
        lost,
        restored,
        pngBytesAfterRestore: surface.canvas.toDataURL("image/png").length,
      };
    },

    // Creates and destroys the renderer many times, to expose resource leaks.
    async cycle(renderer, count, times) {
      const used: Record<string, number> = {};
      const failures: string[] = [];
      for (let i = 0; i < times; i++) {
        try {
          const report = await api.init({ renderer, count, size: 320 });
          used[report.used] = (used[report.used] ?? 0) + 1;
          if (report.fallbackReason) failures.push(`#${i}: ${report.fallbackReason}`);
        } catch (error) {
          failures.push(`#${i}: ${String(error)}`);
        }
        dispose();
        await raf();
      }
      return { requested: renderer, times, used, failures: failures.slice(0, 5), failureCount: failures.length };
    },

    heapMB: () => {
      const bytes = heapBytes();
      return bytes === null ? null : Math.round((bytes / 1048576) * 100) / 100;
    },

    dispose,
  };

  window.__bench = api;
  return () => {
    dispose();
    delete window.__bench;
  };
}
