// Home page check at three widths: layout facts, console problems, screenshots.
// Usage: node home-check.mjs <scratchpad-dir> [url] [--reduced] [--tag name]
import { mkdirSync, writeFileSync } from "node:fs";
import { launchChrome, openPage, join, sleep } from "../webgl2-experiment/cdp.mjs";

const sp = process.argv[2];
const url = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : "http://localhost:3000/";
const reduced = process.argv.includes("--reduced");
const tagIndex = process.argv.indexOf("--tag");
const tag = tagIndex > 0 ? process.argv[tagIndex + 1] : reduced ? "reduced" : "home";
const out = join(sp, "home-shots");
mkdirSync(out, { recursive: true });

const chrome = await launchChrome({ port: 9460, profileDir: join(sp, "chrome-home") });
const report = { browser: chrome.version.Browser, url, reduced, widths: {} };
try {
  const p = await openPage(chrome);
  if (reduced) {
    await p.page.call("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
  }
  for (const [name, width, height, touch, dpr] of [
    ["1440", 1440, 900, false, 1],
    ["768", 768, 1024, true, 2],
    ["390", 390, 844, true, 2],
  ]) {
    await p.page.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile: touch });
    await p.page.call("Emulation.setTouchEmulationEnabled", { enabled: touch });
    await p.page.call("Page.navigate", { url });
    await sleep(7000);
    const facts = await p.ev(`(() => {
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
      const visible = (el) => getComputedStyle(el).display !== 'none';
      const stats = (window.__sphereStats || []).map((s) => ({ renderer: s.renderer.slice(0, 40), size: s.size, quality: s.quality, running: s.running, frames: s.frames, interval: +s.frameIntervalMs.toFixed(1), step: s.fractionStep, reduced: s.reducedMotion, static: s.degradedToStatic }));
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth,
        overflow: document.documentElement.scrollWidth > innerWidth,
        h1: rect(document.querySelector('h1')),
        h1FontPx: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize),
        cta: rect(document.querySelector('a[href="#capabilities"]')),
        canvas: rect(document.querySelector('.hero canvas')),
        cards: [...document.querySelectorAll('.planned-cards > li')].filter(visible).map((li) => ({ title: li.querySelector('p').textContent, ...rect(li) })),
        capabilities: rect(document.getElementById('capabilities')),
        pageHeight: document.documentElement.scrollHeight,
        stats,
      };
    })()`);
    // Frame rate over 3 s, measured by requestAnimationFrame in the page.
    facts.rafFps = await p.ev(`new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); }; requestAnimationFrame(f); })`);
    report.widths[name] = facts;
    const { data } = await p.page.call("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(out, `${tag}_${name}_viewport.png`), Buffer.from(data, "base64"));
    const full = await p.page.call("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(join(out, `${tag}_${name}_full.png`), Buffer.from(full.data, "base64"));
  }
  report.consoleProblems = p.problems;
} catch (e) {
  report.error = String(e.stack ?? e);
} finally {
  chrome.child.kill();
}
writeFileSync(join(sp, `${tag}-results.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
