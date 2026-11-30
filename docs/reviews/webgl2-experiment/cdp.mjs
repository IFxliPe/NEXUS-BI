// Small Chrome DevTools Protocol helper shared by the experiment scripts.
import { spawn } from "node:child_process";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

export async function launchChrome({ port, profileDir, extraArgs = [] }) {
  const child = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      ...extraArgs,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let version = null;
  for (let i = 0; i < 80 && !version; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) version = await res.json();
    } catch {}
    if (!version) await sleep(500);
  }
  if (!version) {
    child.kill();
    throw new Error("Chrome did not start");
  }
  return { child, version, port };
}

export function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const handlers = new Map();
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        const { ok, fail } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) fail(new Error(message.error.message));
        else ok(message.result);
      } else if (message.method && handlers.has(message.method)) {
        for (const fn of handlers.get(message.method)) fn(message.params);
      }
    };
    ws.onerror = reject;
    ws.onopen = () =>
      resolve({
        call: (method, params = {}) =>
          new Promise((ok, fail) => {
            const my = ++id;
            pending.set(my, { ok, fail });
            ws.send(JSON.stringify({ id: my, method, params }));
          }),
        on: (method, fn) => {
          if (!handlers.has(method)) handlers.set(method, []);
          handlers.get(method).push(fn);
        },
        close: () => ws.close(),
      });
  });
}

/** Opens the first page target and returns helpers, collecting console problems. */
export async function openPage(chrome) {
  const list = await (await fetch(`http://127.0.0.1:${chrome.port}/json/list`)).json();
  const target = list.find((t) => t.type === "page");
  const page = await connect(target.webSocketDebuggerUrl);
  const problems = [];
  page.on("Runtime.exceptionThrown", (p) =>
    problems.push({ kind: "exception", text: p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text }),
  );
  page.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error" || p.type === "warning" || p.type === "assert")
      problems.push({ kind: `console.${p.type}`, text: (p.args ?? []).map((a) => a.value ?? a.description).join(" ") });
  });
  page.on("Log.entryAdded", (p) => {
    if (p.entry.level === "error" || p.entry.level === "warning")
      problems.push({ kind: `log.${p.entry.level}`, source: p.entry.source, text: p.entry.text });
  });
  await page.call("Page.enable");
  await page.call("Runtime.enable");
  await page.call("Log.enable");
  await page.call("Performance.enable");

  const ev = async (expression, awaitPromise = true) => {
    const res = await page.call("Runtime.evaluate", { expression, awaitPromise, returnByValue: true });
    if (res.exceptionDetails)
      throw new Error(res.exceptionDetails.text + " " + (res.exceptionDetails.exception?.description ?? ""));
    return res.result.value;
  };
  const metrics = async () => {
    const { metrics: m } = await page.call("Performance.getMetrics");
    return Object.fromEntries(m.map((x) => [x.name, x.value]));
  };
  return { page, ev, metrics, problems };
}

export async function gotoBench(p, url, { width = 1440, height = 900, dpr = 1 } = {}) {
  await p.page.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile: false });
  await p.page.call("Page.navigate", { url });
  for (let i = 0; i < 100; i++) {
    await sleep(300);
    try {
      if (await p.ev("typeof window.__bench === 'object'", false)) return;
    } catch {}
  }
  throw new Error("window.__bench never appeared");
}

export { join };
