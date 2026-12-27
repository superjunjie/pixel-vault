#!/usr/bin/env node
/**
 * Self-contained browser UI smoke test using Chrome DevTools Protocol.
 * Runs against the browser preview adapter; Rust crypto/stego pipelines are tested by cargo test.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const APP_URL = process.env.APP_URL ?? "http://127.0.0.1:1421/";
const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const DEBUG_PORT = Number(process.env.DEBUG_PORT ?? 9346);
const PROFILE_DIR = join(tmpdir(), `pixelvault-ui-smoke-${process.pid}`);
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR ?? join(ROOT, "docs", "screenshots");

if (!existsSync(CHROME)) {
  throw new Error(`Chrome not found at ${CHROME}; set CHROME_PATH.`);
}
mkdirSync(PROFILE_DIR, { recursive: true });
mkdirSync(SCREENSHOT_DIR, { recursive: true });

const viteBin = join(ROOT, "node_modules", "vite", "bin", "vite.js");
const server = spawn(process.execPath, [viteBin, "--host", "127.0.0.1", "--port", "1421", "--strictPort"], {
  cwd: ROOT,
  stdio: "ignore",
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const serverReady = (async () => {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(APP_URL);
      if (res.ok) return;
    } catch {}
    await sleep(150);
  }
  throw new Error("Vite preview server did not become ready");
})();

// Delay Chrome startup until Vite accepts HTTP requests.
await serverReady;

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${PROFILE_DIR}`,
    "--window-size=1280,860",
    "--force-device-scale-factor=1",
    "about:blank",
  ],
  { stdio: "ignore" },
);

let socket;
let nextId = 1;
const pending = new Map();
const runtimeErrors = [];

async function getTarget() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page");
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // Retry until Chrome DevTools is ready.
    }
    await sleep(120);
  }
  throw new Error("Chrome DevTools endpoint did not become ready");
}

function cdp(method, params = {}) {
  const id = nextId++;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP request timed out: ${method}`));
    }, 15_000);
    pending.set(id, {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
  });
}

async function evaluate(expression) {
  const response = await cdp("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (response.exceptionDetails) {
    throw new Error(
      response.exceptionDetails.exception?.description ??
        response.exceptionDetails.text ??
        "Runtime evaluation failed",
    );
  }
  return response.result?.value;
}

async function waitFor(expression, description, timeout = 10_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for: ${description}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function click(selector) {
  return evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error("Missing element: " + ${JSON.stringify(selector)});
    el.click();
    return true;
  })()`);
}

async function text(selector) {
  return evaluate(
    `document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, " ").trim() ?? ""`,
  );
}

async function screenshot(name) {
  const result = await cdp("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  const file = join(SCREENSHOT_DIR, name);
  writeFileSync(file, Buffer.from(result.data, "base64"));
  console.log(`  screenshot: ${file}`);
}

async function main() {
  const target = await getTarget();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", () => reject(new Error("DevTools WebSocket failed")), { once: true });
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      runtimeErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    }
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      runtimeErrors.push(message.params.args.map((a) => a.value ?? a.description).join(" "));
    }
  });

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 860,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp("Page.navigate", { url: APP_URL });

  await waitFor(`document.querySelector('[data-testid="hide-panel"]')`, "hide panel");
  assert(await evaluate(`document.querySelector('[data-testid="hide-submit"]').disabled`), "submit starts disabled");
  await click('[data-testid="fill-demo"]');
  await waitFor(`!document.querySelector('[data-testid="hide-submit"]').disabled`, "demo source and covers loaded");
  assert((await text(".source-name-row")).includes("nebula-web"), "demo repository name appears");
  await sleep(400);
  await screenshot("pixelvault-hide-ready.png");

  await click('[data-testid="hide-submit"]');
  await waitFor(`document.querySelector('[data-testid="hide-result"]')`, "hide result");
  assert((await text('[data-testid="hide-result"]')).includes("已藏入 3 张图片"), "multi-shard result rendered");
  assert((await text('[data-testid="hide-result"]')).includes("PNG 文件总计"), "PNG total size shown");
  assert((await text('[data-testid="hide-result"]')).includes("藏入"), "payload vs PNG size shown");
  await evaluate(`document.querySelector('[data-testid="hide-result"]').scrollIntoView({ block: "center" })`);
  await sleep(200);
  await screenshot("pixelvault-hide-result.png");

  await click('[data-testid="nav-extract"]');
  await waitFor(`document.querySelector('[data-testid="extract-panel"]')?.offsetParent !== null`, "extract panel visible");
  await click('[data-testid="extract-demo"]');
  await waitFor(`!document.querySelector('[data-testid="extract-submit"]').disabled`, "extract group ready");
  await click('[data-testid="extract-submit"]');
  await waitFor(`document.querySelector('[data-testid="inspect-result"]')`, "decrypted file tree preview");
  assert((await text(".preview-title-line")).includes("nebula-web"), "preview shows archive root");
  assert((await text(".verified-pill")).includes("认证通过"), "AEAD verified badge visible");
  await evaluate(`document.querySelector('[data-testid="inspect-result"]').scrollIntoView({ block: "center" })`);
  await sleep(150);
  await screenshot("pixelvault-extract-preview.png");

  await click('[data-testid="export-submit"]');
  await waitFor(`document.querySelector('[data-testid="export-result"]')`, "export result");
  assert((await text('[data-testid="export-result"]')).includes("已成功还原"), "export success message shown");

  await click('[data-testid="nav-guide"]');
  await waitFor(`document.querySelector('[data-testid="guide-panel"]')`, "guide page");
  assert((await evaluate(`document.querySelectorAll(".comparison-table tbody tr").length`)) === 4, "research comparison table has 4 rows");
  await evaluate(`document.querySelector(".main-scroll").scrollTop = 0`);
  await sleep(100);
  await screenshot("pixelvault-guide.png");

  const overflow = await evaluate(`document.documentElement.scrollWidth > window.innerWidth`);
  assert(!overflow, "no horizontal page overflow at 1280px");
  assert(runtimeErrors.length === 0, `browser runtime errors: ${runtimeErrors.join(" | ")}`);
  console.log("UI smoke passed: hide -> multi-shard result -> scan/group -> decrypt preview -> export -> research guide.");
}

const globalWatchdog = setTimeout(() => {
  console.error("UI smoke exceeded global 90s watchdog");
  process.exit(1);
}, 90_000);

try {
  await main();
  clearTimeout(globalWatchdog);
} finally {
  try { socket?.close(); } catch {}
  chrome.kill("SIGKILL");
  server.kill("SIGTERM");
  rmSync(PROFILE_DIR, { recursive: true, force: true });
}
