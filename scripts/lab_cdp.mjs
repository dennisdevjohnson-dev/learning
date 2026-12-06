// Minimal CDP harness for lab tests: serves the repo under /learning/, launches headless
// Chrome or Edge (BROWSER=/path overrides), and gives eval/goto/screenshot helpers.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BROWSER = process.env.BROWSER || [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].find(existsSync);
const children = [];
export const quit = (code) => { children.forEach((c) => c.kill()); process.exit(code); };
export async function start() {
  if (!BROWSER) { console.error("No Chrome/Edge found; set BROWSER=/path/to/binary"); process.exit(2); }
  const root = mkdtempSync(join(tmpdir(), "iac-site-"));
  symlinkSync(REPO, join(root, "learning"));
  const port = 8900 + Math.floor(Math.random() * 90);
  children.push(spawn("python3", ["-m", "http.server", "-d", root, String(port)], { stdio: "ignore" }));
  const BASE = `http://localhost:${port}/learning/`;
  for (let i = 0; i < 50; i++) { await sleep(100); try { if ((await fetch(BASE)).ok) break; } catch {} }
  const dport = 9500 + Math.floor(Math.random() * 90);
  children.push(spawn(BROWSER, ["--headless=new", "--disable-gpu", "--disable-extensions", `--remote-debugging-port=${dport}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), "edge-"))}`, "--window-size=1200,900", "about:blank"], { stdio: "ignore" }));
  let targets;
  for (let i = 0; i < 75 && !targets; i++) { await sleep(200); try { targets = await (await fetch(`http://localhost:${dport}/json`)).json(); } catch {} }
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const problems = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") problems.push("EXCEPTION " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) problems.push("console " + m.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error("eval failed: " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text) + "\n  in: " + expr.slice(0, 200));
    return r.result?.result?.value;
  };
  await send("Runtime.enable"); await send("Page.enable");
  const goto = async (url) => { await send("Page.navigate", { url }); await sleep(1000); };
  const shot = async (path, width, dark) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await sleep(400);
    const h = await ev("Math.ceil(document.documentElement.scrollHeight)");
    await send("Emulation.setDeviceMetricsOverride", { width, height: Math.min(h, 16000), deviceScaleFactor: 1, mobile: width < 500 });
    await sleep(300);
    const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(path, Buffer.from(r.result.data, "base64"));
    const overflow = await ev("document.documentElement.scrollWidth > document.documentElement.clientWidth");
    await send("Emulation.clearDeviceMetricsOverride");
    return { height: h, overflow };
  };
  return { BASE, send, ev, goto, shot, problems };
}
