// Keyboard focus order and visibility, and the call to action anchor.
import { launchChrome, openPage, join, sleep } from "../webgl2-experiment/cdp.mjs";
const sp = process.argv[2];
const chrome = await launchChrome({ port: 9462, profileDir: join(sp, "chrome-home") });
const report = { focus: [] };
try {
  const p = await openPage(chrome);
  await p.page.call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await p.page.call("Page.navigate", { url: "http://localhost:3000/" });
  await sleep(5000);
  const tab = async () => {
    await p.page.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await p.page.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await sleep(150);
  };
  for (let i = 0; i < 5; i++) {
    await tab();
    report.focus.push(await p.ev(`(() => { const e = document.activeElement; const s = getComputedStyle(e); return { text: e.textContent.trim().slice(0, 30), focusVisible: e.matches(':focus-visible'), outline: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor }; })()`, false));
  }
  await p.page.call("Page.navigate", { url: "http://localhost:3000/" });
  await sleep(4000);
  await p.ev(`document.querySelector('a[href="#capabilities"]').click()`, false);
  await sleep(1500);
  report.anchor = await p.ev(`({ hash: location.hash, sectionTop: Math.round(document.getElementById('capabilities').getBoundingClientRect().top), scrollY: Math.round(scrollY) })`, false);
  report.headings = await p.ev(`[...document.querySelectorAll('h1,h2,h3')].map(h => h.tagName + ' ' + h.textContent.trim())`, false);
  report.landmarks = await p.ev(`[...document.querySelectorAll('header,main,footer,section[aria-labelledby]')].map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''))`, false);
  report.imagesWithoutAlt = await p.ev(`document.querySelectorAll('img:not([alt])').length`, false);
  report.problems = p.problems;
} catch (e) { report.error = String(e.stack ?? e); } finally { chrome.child.kill(); }
console.log(JSON.stringify(report, null, 2));
