// Prints the benchmark results as compact tables.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const sp = process.argv[2];
const load = (name) => JSON.parse(readFileSync(join(sp, name), "utf8"));
const f = (v, d = 1) => (v === null || v === undefined ? "n/a" : Number(v).toFixed(d));

function row(s) {
  const r = s.realtime;
  const sync = s.sync;
  const gpu = s.gpu?.utilisation?.perEngine?.["3d@phys0"];
  const cpu = s.cpu.processCpuPctOfOneCore;
  return {
    renderer: s.init.used + (s.init.used !== s.init.requested ? ` (asked ${s.init.requested})` : ""),
    particles: s.init.particles,
    dpr: s.init.dpr,
    fps: r.fpsMean,
    intervalMean: r.frameIntervalMs.mean,
    p50: r.frameIntervalMs.p50,
    p95: r.frameIntervalMs.p95,
    p99: r.frameIntervalMs.p99,
    max: r.frameIntervalMs.max,
    over20: r.over20ms,
    frames: r.frames,
    jsMean: r.jsWorkMs.mean,
    jsP95: r.jsWorkMs.p95,
    gpuTimerMean: r.gpuMs?.mean ?? null,
    gpuTimerP95: r.gpuMs?.p95 ?? null,
    syncMean: sync.msPerFrame.mean,
    syncP95: sync.msPerFrame.p95,
    maxFps: sync.maxFps,
    mainBusy: s.cpu.rendererMainThreadBusyPct,
    scriptPct: s.cpu.rendererScriptPct,
    cpuRenderer: cpu.renderer,
    cpuGpu: cpu.GPU,
    cpuBrowser: cpu.browser,
    gpu3d: gpu?.meanPct ?? null,
    gpu3dMax: gpu?.maxPct ?? null,
    dataMs: s.init.dataMs,
    initMs: s.init.initMs,
    firstFrameMs: s.init.firstFrameMs,
    heapDelta: s.init.heapDeltaMB,
    heapBefore: s.jsHeapMB.before,
    heapAfter: s.jsHeapMB.after,
    gpuMemBefore: s.gpu?.memoryBefore?.sharedMB ?? null,
    gpuMemDuring: s.gpu?.memoryDuring?.sharedMB ?? null,
    bufferKB: s.init.webgl?.bufferKB ?? null,
    problems: s.consoleProblems.length,
    stab: r.stability,
    perSecond: r.perSecondFps,
  };
}

const main = load("bench-main.json").scenarios.map(row);
console.log("=== MAIN (736 px) ===");
for (const r of main)
  console.log(
    `${r.renderer.padEnd(9)} ${String(r.particles).padStart(5)} @${r.dpr}x | fps ${f(r.fps)} | interval mean ${f(r.intervalMean, 2)} p50 ${f(r.p50)} p95 ${f(r.p95)} p99 ${f(r.p99)} max ${f(r.max)} | >20ms ${r.over20}/${r.frames} | JS ${f(r.jsMean, 2)}/${f(r.jsP95, 2)} ms | gpuTimer ${f(r.gpuTimerMean, 2)}/${f(r.gpuTimerP95, 2)} | sync ${f(r.syncMean, 2)}/${f(r.syncP95, 2)} ms -> ${f(r.maxFps)} fps`,
  );
console.log("--- cpu / gpu ---");
for (const r of main)
  console.log(
    `${r.renderer.padEnd(9)} ${String(r.particles).padStart(5)} @${r.dpr}x | mainThreadBusy ${f(r.mainBusy)}% script ${f(r.scriptPct)}% | procCPU(of 1 core) renderer ${f(r.cpuRenderer)} GPU ${f(r.cpuGpu)} browser ${f(r.cpuBrowser)} | GPU 3D engine ${f(r.gpu3d)}% (max ${f(r.gpu3dMax)})`,
  );
console.log("--- init / memory ---");
for (const r of main)
  console.log(
    `${r.renderer.padEnd(9)} ${String(r.particles).padStart(5)} @${r.dpr}x | data ${f(r.dataMs)} ms | init ${f(r.initMs)} ms | first frame ${f(r.firstFrameMs)} ms | heap delta ${f(r.heapDelta, 2)} MB (before ${f(r.heapBefore, 2)} after ${f(r.heapAfter, 2)}) | GPU proc shared mem ${f(r.gpuMemBefore)} -> ${f(r.gpuMemDuring)} MB | buffer ${r.bufferKB ?? "n/a"} KB | console problems ${r.problems}`,
  );

console.log("\n=== SUSTAINED (45 s, 16000, 736 px, 1x) ===");
for (const r of load("bench-sustained.json").scenarios.map(row)) {
  console.log(
    `${r.renderer}: fps ${f(r.fps)} p95 ${f(r.p95)} ms p99 ${f(r.p99)} max ${f(r.max)} | first third ${r.stab.firstThirdFps} fps, last third ${r.stab.lastThirdFps} fps, change ${r.stab.changePct}% | heap ${f(r.heapBefore, 2)} -> ${f(r.heapAfter, 2)} MB | GPU 3D ${f(r.gpu3d)}%`,
  );
  console.log("  per-second fps:", r.perSecond.join(" "));
}

for (const name of ["bench-software-fallback.json", "bench-software-forced.json"]) {
  console.log(`\n=== ${name} (Chrome --disable-gpu) ===`);
  for (const r of load(name).scenarios.map(row))
    console.log(
      `${r.renderer.padEnd(24)} ${String(r.particles).padStart(5)} | fps ${f(r.fps)} | interval mean ${f(r.intervalMean, 2)} p95 ${f(r.p95)} max ${f(r.max)} | JS ${f(r.jsMean, 2)} ms | sync ${f(r.syncMean, 2)} ms -> ${f(r.maxFps)} fps | init ${f(r.initMs)} ms`,
    );
}
