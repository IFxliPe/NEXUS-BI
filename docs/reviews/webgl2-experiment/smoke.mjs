// Smoke test + visual equivalence capture. Reads a running server only.
// Usage: node smoke.mjs <scratchpad-dir>
import { mkdirSync, writeFileSync } from "node:fs";
import { launchChrome, openPage, gotoBench, join, sleep } from "./cdp.mjs";

const sp = process.argv[2];
const out = join(sp, "webgl-shots");
mkdirSync(out, { recursive: true });
const URL = "http://localhost:3000/lab/sphere-benchmark";

const chrome = await launchChrome({ port: 9341, profileDir: join(sp, "chrome-webgl-profile") });
const results = { browser: chrome.version.Browser };
try {
  const p = await openPage(chrome);
  await gotoBench(p, URL);
  await sleep(1000);

  results.support = await p.ev("window.__bench.support()");
  results.supportAllowSoftware = await p.ev("window.__bench.support({ allowSoftware: true })");

  const tiers = [
    { count: 16000, size: 736 },
    { count: 8000, size: 480 },
    { count: 3500, size: 320 },
  ];
  results.inits = [];
  for (const { count, size } of tiers) {
    for (const renderer of ["canvas2d", "webgl2"]) {
      const init = await p.ev(`window.__bench.init(${JSON.stringify({ renderer, count, size })})`);
      results.inits.push(init);
      for (const [label, time, animated] of [["static", 0, false], ["motion", 12.5, true]]) {
        const url = await p.ev(`window.__bench.freeze(${time}, ${animated})`, false);
        writeFileSync(join(out, `${renderer}_${count}_${label}.png`), Buffer.from(url.split(",")[1], "base64"));
      }
    }
  }
  await p.ev("window.__bench.dispose()", false);
  results.consoleProblems = p.problems;
} catch (error) {
  results.error = String(error.stack ?? error);
} finally {
  chrome.child.kill();
}
writeFileSync(join(sp, "smoke-results.json"), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
