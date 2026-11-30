"use client";

import { useEffect, useRef } from "react";
import {
  installBenchmark,
  type ParticleCount,
  type RendererName,
} from "./harness";

// Experiment page: compares the Canvas 2D and WebGL2 sphere renderers.
//
// Automated tests drive it through window.__bench (see harness.ts).
// Manual mode, for looking at it yourself:
//   /lab/sphere-benchmark?renderer=webgl2&count=16000&size=736&seconds=10
//   renderer: canvas2d | webgl2    count: 3500 | 8000 | 16000
//   size: square size in CSS px    seconds: how long to run (default 10)
// The result is printed below the sphere when the run ends.

export default function SphereBenchmarkPage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const outputRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const output = outputRef.current;
    if (!stage || !output) return;

    const cleanup = installBenchmark(stage);
    let cancelled = false;

    const params = new URLSearchParams(window.location.search);
    const renderer = params.get("renderer") as RendererName | null;
    if (renderer && window.__bench) {
      const bench = window.__bench;
      const count = Number(params.get("count") ?? 16000) as ParticleCount;
      const size = Number(params.get("size") ?? 736);
      const seconds = Number(params.get("seconds") ?? 10);
      void (async () => {
        output.textContent = "Running...";
        const init = await bench.init({ renderer, count, size });
        if (cancelled) return;
        const realtime = await bench.runRealtime(seconds);
        if (cancelled) return;
        const sync = bench.runSync(100);
        output.textContent = JSON.stringify({ init, realtime, sync }, null, 2);
      })();
    }

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-wide flex-1 px-gutter py-12">
      <h1 className="font-display text-heading">Sphere renderer benchmark</h1>
      <p className="mt-4 max-w-measure text-bone-soft">
        Experiment page. It compares the Canvas 2D and WebGL2 versions of the
        Intelligence Sphere. It is not part of the site. See the comment at the
        top of this file for the URL parameters.
      </p>
      <div ref={stageRef} className="mt-8" />
      <pre
        ref={outputRef}
        className="mt-8 overflow-x-auto text-small text-bone-mute"
        aria-live="polite"
      />
    </main>
  );
}
