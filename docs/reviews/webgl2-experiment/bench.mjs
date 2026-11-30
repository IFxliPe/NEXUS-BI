// Controlled benchmark: Canvas 2D vs WebGL2 sphere renderers.
// Reads an already-running server only.
// Usage: node bench.mjs <scratchpad-dir> <config.json>
// config.json: { "label": "...", "chromeArgs": [], "allowSoftware": false, "scenarios": [...] }
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { launchChrome, openPage, gotoBench, connect, join, sleep } from "./cdp.mjs";

const [sp, configPath] = process.argv.slice(2);
const config = JSON.parse(readFileSync(configPath, "utf8"));
const { label, chromeArgs, scenarios } = config;
const allowSoftware = config.allowSoftware === true;
const URL = "http://localhost:3000/lab/sphere-benchmark";
const PORT = 9350 + Math.floor(Math.random() * 40);

const chrome = await launchChrome({ port: PORT, profileDir: join(sp, `chrome-bench-profile-${label}`), extraArgs: chromeArgs });
const results = { label, chromeArgs, browser: chrome.version.Browser, scenarios: [] };

// --- Process CPU, through a browser-level connection ---
const browser = await connect(chrome.version.webSocketDebuggerUrl);
async function processes() {
  try {
    const { processInfo } = await browser.call("SystemInfo.getProcessInfo");
    return processInfo; // [{ type, id, cpuTime }]
  } catch {
    return null;
  }
}
const cpuByType = (list) => {
  const sums = {};
  for (const p of list ?? []) sums[p.type] = (sums[p.type] ?? 0) + p.cpuTime;
  return sums;
};

// --- GPU utilisation and memory from Windows performance counters ---
function psJson(script) {
  try {
    const text = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      encoding: "utf8",
      timeout: 60000,
    }).trim();
    return text ? JSON.parse(text) : [];
  } catch {
    return null;
  }
}
function startGpuSampler(pid, seconds) {
  const script = `$s = Get-Counter -Counter '\\GPU Engine(pid_${pid}_*)\\Utilization Percentage' -SampleInterval 1 -MaxSamples ${seconds} -ErrorAction SilentlyContinue; $rows = foreach ($sample in $s) { foreach ($c in $sample.CounterSamples) { [pscustomobject]@{ t = $sample.Timestamp.ToString('o'); inst = $c.InstanceName; v = [math]::Round($c.CookedValue, 2) } } }; if ($rows) { @($rows) | ConvertTo-Json -Compress } else { '[]' }`;
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { stdio: ["ignore", "pipe", "ignore"] });
  let text = "";
  child.stdout.on("data", (d) => (text += d));
  return new Promise((resolve) => {
    child.on("close", () => {
      try {
        resolve(text.trim() ? JSON.parse(text) : []);
      } catch {
        resolve(null);
      }
    });
  });
}
function summariseGpu(rows) {
  if (!rows) return { available: false };
  const list = Array.isArray(rows) ? rows : [rows];
  if (list.length === 0) return { available: false, note: "no GPU engine counters for the GPU process" };
  const byTimeAndEngine = new Map();
  for (const r of list) {
    const eng = (r.inst.match(/engtype_(\w+)/) ?? [])[1] ?? "?";
    const phys = (r.inst.match(/phys_(\d+)/) ?? [])[1] ?? "?";
    const key = `${r.t}|${eng}|${phys}`;
    byTimeAndEngine.set(key, (byTimeAndEngine.get(key) ?? 0) + r.v);
  }
  const perEngine = {};
  for (const [key, v] of byTimeAndEngine) {
    const [, eng, phys] = key.split("|");
    const name = `${eng}@phys${phys}`;
    (perEngine[name] ??= []).push(v);
  }
  const summary = {};
  for (const [name, values] of Object.entries(perEngine)) {
    summary[name] = {
      samples: values.length,
      meanPct: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(1),
      maxPct: +Math.max(...values).toFixed(1),
    };
  }
  return { available: true, perEngine: summary };
}
function gpuMemoryMB(pid) {
  const script = `$c = Get-Counter -Counter '\\GPU Process Memory(pid_${pid}_*)\\Dedicated Usage','\\GPU Process Memory(pid_${pid}_*)\\Shared Usage' -ErrorAction SilentlyContinue; $rows = foreach ($s in $c.CounterSamples) { [pscustomobject]@{ path = $s.Path; v = $s.CookedValue } }; if ($rows) { @($rows) | ConvertTo-Json -Compress } else { '[]' }`;
  const rows = psJson(script);
  if (!rows) return null;
  const list = Array.isArray(rows) ? rows : [rows];
  const sum = { dedicatedMB: 0, sharedMB: 0 };
  for (const r of list) {
    if (/dedicated usage/i.test(r.path)) sum.dedicatedMB += r.v / 1048576;
    else if (/shared usage/i.test(r.path)) sum.sharedMB += r.v / 1048576;
  }
  return { dedicatedMB: +sum.dedicatedMB.toFixed(1), sharedMB: +sum.sharedMB.toFixed(1) };
}

try {
  for (const sc of scenarios) {
    const p = await openPage(chrome);
    await gotoBench(p, URL, { width: 1440, height: 900, dpr: sc.dpr ?? 1 });
    await sleep(1500);

    const procs0 = await processes();
    const gpuPid = (procs0 ?? []).find((x) => x.type === "GPU")?.id ?? null;
    const gpuMemBefore = gpuPid ? gpuMemoryMB(gpuPid) : null;
    const heapBefore = await p.ev("window.__bench.heapMB()", false);

    const init = await p.ev(`window.__bench.init(${JSON.stringify({ renderer: sc.renderer, count: sc.count, size: sc.size ?? 736, allowSoftware })})`);
    await sleep(1500);

    // Real-time run, with CPU and GPU sampling around it.
    const seconds = sc.seconds ?? 15;
    const m0 = await p.metrics();
    const proc0 = await processes();
    const samplerPromise = gpuPid ? startGpuSampler(gpuPid, seconds) : Promise.resolve(null);
    await sleep(1200); // the sampler needs about a second to start
    const wallStart = Date.now();
    const realtime = await p.ev(`window.__bench.runRealtime(${seconds})`);
    const wallSeconds = (Date.now() - wallStart) / 1000;
    const m1 = await p.metrics();
    const proc1 = await processes();
    const gpuRows = await samplerPromise;

    const gpuMemDuring = gpuPid ? gpuMemoryMB(gpuPid) : null;
    const heapAfter = await p.ev("window.__bench.heapMB()", false);

    // Throughput run.
    const sync = await p.ev(`window.__bench.runSync(${sc.syncFrames ?? 120})`, false);

    const c0 = cpuByType(proc0);
    const c1 = cpuByType(proc1);
    const cpuPct = {};
    for (const type of Object.keys(c1)) cpuPct[type] = +(((c1[type] - (c0[type] ?? 0)) / wallSeconds) * 100).toFixed(1);

    const entry = {
      scenario: sc,
      init,
      realtime,
      sync,
      cpu: {
        rendererMainThreadBusyPct: +(((m1.TaskDuration - m0.TaskDuration) / (m1.Timestamp - m0.Timestamp)) * 100).toFixed(1),
        rendererScriptPct: +(((m1.ScriptDuration - m0.ScriptDuration) / (m1.Timestamp - m0.Timestamp)) * 100).toFixed(1),
        processCpuPctOfOneCore: cpuPct,
      },
      gpu: { pid: gpuPid, utilisation: summariseGpu(gpuRows), memoryBefore: gpuMemBefore, memoryDuring: gpuMemDuring },
      jsHeapMB: { before: heapBefore, after: heapAfter },
      consoleProblems: p.problems,
    };
    results.scenarios.push(entry);
    console.log(
      `${sc.renderer} ${sc.count} @${sc.dpr ?? 1}x: used=${init.used} fps=${realtime.fpsMean} p95=${realtime.frameIntervalMs?.p95}ms sync=${sync.msPerFrame?.mean}ms (max ${sync.maxFps} fps)`,
    );
    p.page.close();
  }
} catch (error) {
  results.error = String(error.stack ?? error);
} finally {
  browser.close();
  chrome.child.kill();
}
writeFileSync(join(sp, `bench-${label}.json`), JSON.stringify(results, null, 2));
console.log("DONE", label, results.error ?? "");
