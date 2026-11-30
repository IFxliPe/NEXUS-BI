// Re-test of context loss after fixing the stale-extension bug.
import { writeFileSync } from "node:fs";
import { launchChrome, openPage, gotoBench, join, sleep } from "./cdp.mjs";

const sp = process.argv[2];
const chrome = await launchChrome({ port: 9391, profileDir: join(sp, "chrome-ctxloss-profile") });
const out = {};
try {
  const p = await openPage(chrome);
  await gotoBench(p, "http://localhost:3000/lab/sphere-benchmark");
  await sleep(1000);
  await p.ev(`window.__bench.init({ renderer: 'webgl2', count: 16000, size: 480 })`);
  out.firstLoss = await p.ev(`window.__bench.simulateContextLoss()`);
  // Keep rendering for a while after the restore: timers must work again.
  out.afterRestoreRealtime = await p.ev(`window.__bench.runRealtime(4)`);
  out.secondLoss = await p.ev(`window.__bench.simulateContextLoss()`);
  await p.ev("window.__bench.dispose()", false);
  out.consoleProblems = p.problems;
} catch (e) {
  out.error = String(e.stack ?? e);
} finally {
  chrome.child.kill();
}
writeFileSync(join(sp, "contextloss-results.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ firstLoss: out.firstLoss, secondLoss: out.secondLoss, fpsAfterRestore: out.afterRestoreRealtime?.fpsMean, gpuMsAfterRestore: out.afterRestoreRealtime?.gpuMs?.mean, consoleProblems: out.consoleProblems, error: out.error }, null, 2));
