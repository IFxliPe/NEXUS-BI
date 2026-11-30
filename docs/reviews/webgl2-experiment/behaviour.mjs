// Behaviour checks: fallback, leaks, context loss, resize, console errors.
// Usage: node behaviour.mjs <scratchpad-dir>
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { launchChrome, openPage, gotoBench, connect, join, sleep } from "./cdp.mjs";

const sp = process.argv[2];
const URL = "http://localhost:3000/lab/sphere-benchmark";
const chrome = await launchChrome({ port: 9390, profileDir: join(sp, "chrome-behaviour-profile") });
const browser = await connect(chrome.version.webSocketDebuggerUrl);
const results = { browser: chrome.version.Browser };

function gpuMemoryMB(pid) {
  try {
    const script = `$c = Get-Counter -Counter '\\GPU Process Memory(pid_${pid}_*)\\Shared Usage' -ErrorAction SilentlyContinue; ($c.CounterSamples | Measure-Object -Property CookedValue -Sum).Sum`;
    const text = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", timeout: 60000 }).trim();
    return +(Number(text) / 1048576).toFixed(1);
  } catch {
    return null;
  }
}
const gpuPid = async () => {
  const { processInfo } = await browser.call("SystemInfo.getProcessInfo");
  return processInfo.find((p) => p.type === "GPU")?.id ?? null;
};

try {
  const p = await openPage(chrome);
  await gotoBench(p, URL);
  await sleep(1000);
  const ev = p.ev;
  const pngBytes = async (time = 3) => (await ev(`window.__bench.freeze(${time}, true).length`, false));

  // 1. Fallback when WebGL2 is unavailable (getContext('webgl2') returns null).
  const noWebgl = await ev(`window.__bench.init({ renderer: 'webgl2', count: 3500, size: 320, forceNoWebgl2: true })`);
  results.fallbackNoWebgl2 = {
    requested: noWebgl.requested,
    used: noWebgl.used,
    reason: noWebgl.fallbackReason,
    supportReason: noWebgl.support?.reason,
    drawsAfterFallback: (await pngBytes()) > 2000,
    consoleProblems: p.problems.length,
  };

  // 2. Resource leaks: create and destroy the renderer many times.
  const pid = await gpuPid();
  const before = { heapMB: await ev("window.__bench.heapMB()", false), gpuSharedMB: pid ? gpuMemoryMB(pid) : null };
  const webglCycles = await ev(`window.__bench.cycle('webgl2', 3500, 60)`);
  await sleep(1500);
  const afterWebgl = { heapMB: await ev("window.__bench.heapMB()", false), gpuSharedMB: pid ? gpuMemoryMB(pid) : null };
  const canvasCycles = await ev(`window.__bench.cycle('canvas2d', 3500, 60)`);
  await sleep(1500);
  const afterCanvas = { heapMB: await ev("window.__bench.heapMB()", false), gpuSharedMB: pid ? gpuMemoryMB(pid) : null };
  results.cycles = { before, webglCycles, afterWebgl, canvasCycles, afterCanvas };
  results.cycleConsoleProblems = p.problems.filter((x) => /context|webgl|gl/i.test(x.text ?? ""));

  // 3. Context loss and recovery.
  await ev(`window.__bench.init({ renderer: 'webgl2', count: 16000, size: 480 })`);
  const bytesBefore = await pngBytes(1);
  results.contextLoss = await ev(`window.__bench.simulateContextLoss()`);
  results.contextLoss.pngBytesBeforeLoss = bytesBefore;

  // 4. Resize and DPR (canvas pixel size follows css size times dpr).
  await ev(`window.__bench.init({ renderer: 'webgl2', count: 16000, size: 736 })`);
  results.resize = [];
  for (const size of [480, 320, 736, 240]) {
    const r = await ev(`window.__bench.resize(${size})`, false);
    results.resize.push({ ...r, drawnPngBytes: await pngBytes(2) });
  }
  await p.page.call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await sleep(500);
  await ev(`window.__bench.init({ renderer: 'webgl2', count: 16000, size: 736 })`);
  results.dpr2 = { devicePixelRatio: await ev("devicePixelRatio", false), canvas: await ev("(() => { const c = document.querySelector('canvas'); return { w: c.width, h: c.height, cssW: c.style.width }; })()", false) };

  await ev("window.__bench.dispose()", false);
  results.allConsoleProblems = p.problems;
} catch (error) {
  results.error = String(error.stack ?? error);
} finally {
  browser.close();
  chrome.child.kill();
}
writeFileSync(join(sp, "behaviour-results.json"), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
