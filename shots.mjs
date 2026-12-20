// Capture screenshots/ from the real game: serve game/ locally, drive
// headless Chromium over CDP at 1280x480, wait for window.__shotReady
// (set by game/src/shots.js after it stages the actual rules), save PNG,
// then convert to JPEG under the 262144-byte cap with Pillow.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 8154;
const CDP_PORT = 9238;
const CHROME = join(homedir(), ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome");
const MAX_BYTES = 262144;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const shots = JSON.parse(readFileSync(join(here, "shots.json"), "utf8"));
mkdirSync(join(here, "screenshots"), { recursive: true });

async function waitHttp(url, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return r; } catch {}
    await sleep(250);
  }
  throw new Error("timed out waiting for " + url);
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const pending = new Map();
    ws.onopen = () => resolve({
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const msgId = ++id;
          pending.set(msgId, { res, rej });
          ws.send(JSON.stringify({ id: msgId, method, params }));
        });
      },
      close() { ws.close(); },
    });
    ws.onerror = reject;
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    };
  });
}

const server = spawn("python3", ["-m", "http.server", String(PORT), "--directory", join(here, "game")], { stdio: "ignore" });
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  `--remote-debugging-port=${CDP_PORT}`, "--window-size=1280,480", "about:blank",
], { stdio: "ignore" });

try {
  await waitHttp(`http://127.0.0.1:${PORT}/index.html`);
  const list = await (await waitHttp(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const target = list.find((t) => t.type === "page");
  const cdp = await connectCdp(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });
  for (const shot of shots) {
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/index.html${shot.query}` });
    let ready = false;
    for (let i = 0; i < 60; i++) {
      const r = await cdp.send("Runtime.evaluate", { expression: "window.__shotReady === true", returnByValue: true });
      if (r.result.value) { ready = true; break; }
      await sleep(200);
    }
    if (!ready) throw new Error("shot never became ready: " + shot.name);
    const errCheck = await cdp.send("Runtime.evaluate", { expression: "window.__shotError || ''", returnByValue: true });
    if (errCheck.result.value) throw new Error("page error: " + errCheck.result.value);
    await sleep(400);
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
    const pngPath = join(here, "screenshots", shot.name.replace(/\.jpg$/, ".png"));
    writeFileSync(pngPath, Buffer.from(data, "base64"));
    const jpgPath = join(here, "screenshots", shot.name);
    const py = spawnSync("python3", ["-c", `
from PIL import Image
import sys, os
img = Image.open(sys.argv[1]).convert("RGB")
q = 88
while True:
    img.save(sys.argv[2], "JPEG", quality=q)
    if os.path.getsize(sys.argv[2]) <= ${MAX_BYTES} or q <= 40: break
    q -= 8
`, pngPath, jpgPath], { encoding: "utf8" });
    if (py.status !== 0) throw new Error("jpeg convert failed: " + py.stderr);
    spawnSync("rm", [pngPath]);
    console.log(shot.name, statSync(jpgPath).size, "bytes");
  }
  cdp.close();
} finally {
  chrome.kill();
  server.kill();
}
