// Opens the PTCL quick bill page and writes the network log while you submit it.
// Usage: node scripts/ptcl-network-log.mjs [url]
// Stop with Ctrl+C. The log is backend/logs/ptcl-network.jsonl

import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const logPath = join(root, "logs", "ptcl-network.jsonl");
const port = Number(process.env.PTCL_DEBUG_PORT || 9333);
const startUrl = process.argv[2] || "https://dbill.ptcl.net.pk/PTCLSearchInvoice.aspx";
const profileDir = join(root, "logs", "ptcl-chrome-profile");

const chromeCandidates = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "google-chrome",
  "chromium",
].filter(Boolean);

function interesting(url, type) {
  if (type === "Image" || type === "Font" || type === "Stylesheet" || type === "Media") return false;
  if (/\.(png|jpe?g|gif|webp|svg|ico|css|woff2?|mp4)(\?|$)/i.test(url)) return false;
  if (/google-analytics|googletagmanager|doubleclick|facebook\.com|hotjar/i.test(url)) return false;
  return true;
}

function redact(headers) {
  if (!headers) return headers;
  const copy = { ...headers };
  for (const key of Object.keys(copy)) {
    if (/cookie|authorization|set-cookie/i.test(key)) copy[key] = "[redacted]";
  }
  return copy;
}

function chromePath() {
  return chromeCandidates[0];
}

mkdirSync(profileDir, { recursive: true });
mkdirSync(dirname(logPath), { recursive: true });
const log = createWriteStream(logPath, { flags: "a" });

function write(entry) {
  log.write(`${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

const chrome = spawn(
  chromePath(),
  [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    startUrl,
  ],
  { stdio: "ignore" },
);

chrome.on("error", (error) => {
  console.error(`Could not start Chrome at ${chromePath()}. Set CHROME_PATH.`);
  console.error(error.message);
  process.exit(1);
});

async function pageTarget() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) {
        const pages = await response.json();
        const page = pages.find((item) => item.type === "page" && item.webSocketDebuggerUrl);
        if (page) return page;
      }
    } catch {
      // Chrome is still starting.
    }
    await delay(200);
  }
  throw new Error(`Chrome did not open a debugger on port ${port}.`);
}

const page = await pageTarget();
const socket = new WebSocket(page.webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
const requests = new Map();

function send(method, params = {}) {
  const id = ++nextId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
  });
}

socket.addEventListener("message", async (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const waiter = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error(message.error.message));
    else waiter.resolve(message.result);
    return;
  }

  const params = message.params || {};
  if (message.method === "Network.requestWillBeSent") {
    const request = params.request || {};
    if (!interesting(request.url, params.type)) return;
    requests.set(params.requestId, {
      url: request.url,
      method: request.method,
      type: params.type,
      postData: request.postData || null,
      requestHeaders: redact(request.headers),
    });
    const line = `${request.method} ${request.url}`;
    console.log(line);
    write({ event: "request", ...requests.get(params.requestId) });
  }

  if (message.method === "Network.responseReceived") {
    const saved = requests.get(params.requestId);
    if (!saved) return;
    const response = params.response || {};
    saved.status = response.status;
    saved.mimeType = response.mimeType;
    saved.responseHeaders = redact(response.headers);
    write({
      event: "response",
      url: saved.url,
      method: saved.method,
      status: saved.status,
      mimeType: saved.mimeType,
    });
  }

  if (message.method === "Network.loadingFinished") {
    const saved = requests.get(params.requestId);
    if (!saved) return;
    requests.delete(params.requestId);
    try {
      const body = await send("Network.getResponseBody", { requestId: params.requestId });
      const text = body.base64Encoded ? Buffer.from(body.body, "base64").toString("utf8") : body.body;
      const snippet = text.length > 8000 ? `${text.slice(0, 8000)}…` : text;
      console.log(`  ${saved.status || "?"} ${saved.mimeType || ""} ${snippet.slice(0, 180).replace(/\s+/g, " ")}`);
      write({
        event: "body",
        url: saved.url,
        method: saved.method,
        status: saved.status,
        mimeType: saved.mimeType,
        postData: saved.postData,
        body: snippet,
      });
    } catch {
      write({ event: "body-unavailable", url: saved.url, status: saved.status });
    }
  }
});

await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", () => reject(new Error("Could not connect to Chrome.")), { once: true });
});

await send("Network.enable");
await send("Page.enable");
console.log(`Logging ${startUrl}`);
console.log(`Writing ${logPath}`);
console.log("Submit the bill form in the Chrome window. Ctrl+C stops the log.");

function shutdown() {
  log.end();
  chrome.kill();
  socket.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
