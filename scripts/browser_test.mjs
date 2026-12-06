// Headless-browser test for the whole site: click through every section and
// topic, exercise each explainer's controls, and check the Learn prompt dialog.
//
// Usage: node scripts/browser_test.mjs            (serves the repo locally)
//        BASE=https://…/learning/ node scripts/browser_test.mjs   (test a live site)
// Needs Chrome or Edge; set BROWSER=/path/to/binary to pick one.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const children = [];
const quit = (code) => { children.forEach((c) => c.kill()); process.exit(code); };

const BROWSER = process.env.BROWSER || [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].find(existsSync);
if (!BROWSER) { console.error("No Chrome/Edge found; set BROWSER=/path/to/binary"); process.exit(2); }

// Serve the repo under /learning/ (the GitHub Pages path) unless BASE is given.
let BASE = process.env.BASE;
if (!BASE) {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const root = mkdtempSync(join(tmpdir(), "learning-site-"));
  symlinkSync(repo, join(root, "learning"));
  const port = 8700 + Math.floor(Math.random() * 200);
  children.push(spawn("python3", ["-m", "http.server", "-d", root, String(port)], { stdio: "ignore" }));
  BASE = `http://localhost:${port}/learning/`;
  for (let i = 0; i < 50; i++) { await sleep(100); try { if ((await fetch(BASE)).ok) break; } catch {} }
}
const ROOT_PATH = new URL(BASE).pathname;

const debugPort = 9300 + Math.floor(Math.random() * 200);
children.push(spawn(BROWSER, ["--headless=new", "--disable-gpu", "--disable-extensions", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), "browser-"))}`, "--window-size=1200,900", "about:blank"], { stdio: "ignore" }));
let targets;
for (let i = 0; i < 75 && !targets; i++) { await sleep(200); try { targets = await (await fetch(`http://localhost:${debugPort}/json`)).json(); } catch {} }
if (!targets) { console.error("Browser did not start"); quit(2); }
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));

let id = 0;
const pending = new Map();
const problems = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") problems.push("EXCEPTION " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type))
    problems.push(`console.${m.params.type} ` + m.params.args.map((a) => a.value ?? a.description).join(" "));
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon\.ico/.test(m.params.entry.url || ""))
    problems.push("LOG " + m.params.entry.text + " " + (m.params.entry.url || ""));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr, userGesture = false) =>
  (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture })).result?.result?.value;
await send("Runtime.enable"); await send("Log.enable"); await send("Page.enable");
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Browser.grantPermissions", { origin: new URL(BASE).origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });

const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  (" + detail + ")" : ""}`);
const goto = async (url) => { await send("Page.navigate", { url }); await sleep(1200); };
const click = async (sel) => { await evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`); await sleep(1000); };
const path = () => evaluate("location.pathname");
const mouse = async (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
const realClick = async (x, y) => { await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); await sleep(150); };
const dialogOpen = () => evaluate("!!document.querySelector('.lp-dialog')?.open");
const openDialog = async () => { await evaluate("document.querySelector('.lp-open')?.click()", true); await sleep(300); };

// Navigation: home -> each section -> each topic -> back
await goto(BASE);
check("home loads", (await evaluate("document.title")) === "Learning");
const sections = await evaluate("[...document.querySelectorAll('.cards .card')].map(a => a.getAttribute('href'))");
check("home lists sections", sections?.length > 0, JSON.stringify(sections));
const topics = [];
for (const [i, href] of sections.entries()) {
  await goto(BASE);
  await click(`.cards li:nth-child(${i + 1}) .card`);
  const sectionPath = ROOT_PATH + href;
  check(`home card -> ${href}`, (await path()) === sectionPath, await path());
  const hrefs = await evaluate("[...document.querySelectorAll('.cards .card')].map(a => a.getAttribute('href'))");
  const count = await evaluate("document.querySelectorAll('.cards .card').length");
  check(`${href} lists topics`, count > 0, `${count}`);
  for (const [j, t] of hrefs.entries()) {
    await goto(BASE + href);
    await click(`.cards li:nth-child(${j + 1}) .card`);
    check(`${href} card ${j + 1} -> ${t}`, (await path()) === sectionPath + t, await path());
    await click('header a[href="./"]');
    check(`${t} back link -> section`, (await path()) === sectionPath, await path());
    topics.push(href + t);
  }
  await click(".crumbs a");
  check(`${href} breadcrumb -> home`, (await path()) === ROOT_PATH, await path());
}

// Every explainer: poke every control, expect no JS errors
for (const t of topics) {
  const before = problems.length;
  await goto(BASE + t);
  const n = await evaluate(`(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    let n = 0;
    for (const el of document.querySelectorAll('main input, main textarea, main select')) {
      if (el.type === 'checkbox' || el.type === 'radio') el.click();
      else if (el.tagName === 'SELECT') el.selectedIndex = el.options.length - 1;
      else el.value = el.value ? el.value + 'x' : 'alice';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      n++; await wait(50);
    }
    for (let round = 0; round < 3; round++)
      for (const b of document.querySelectorAll('main button:not(.lp-open)')) { if (!b.disabled) { b.click(); n++; await wait(80); } }
    return n;
  })()`);
  await sleep(500);
  const errs = problems.slice(before);
  check(`${t}: ${n} interactions, no JS errors`, errs.length === 0, errs.join(" | "));
}

// Learn prompt on every explainer
for (const t of topics) {
  const before = problems.length;
  await goto(BASE + t);
  // Measure after web fonts load: a slower fallback font can wrap long titles.
  const row = await evaluate(`(async () => {
    await document.fonts.ready;
    const h = document.querySelector('header h1'), b = document.querySelector('.lp-open'), d = document.querySelector('.lp-dash');
    if (!h || !b || !d) return null;
    const hr = h.getBoundingClientRect(), br = b.getBoundingClientRect();
    return { h1: h.textContent, label: b.textContent, dash: d.textContent, sameLine: br.left > hr.right && br.top < hr.bottom && br.bottom > hr.top };
  })()`);
  check(`${t}: "<title> – Learn prompt" on one line`, !!row && row.dash === "–" && row.label === "Learn prompt" && row.sameLine, JSON.stringify(row));
  check(`${t}: dialog closed initially`, (await dialogOpen()) === false);

  await openDialog();
  const st = await evaluate(`(() => { const d = document.querySelector('.lp-dialog'); if (!d) return null;
    const t = d.querySelector('.lp-text').value, h1 = document.querySelector('header h1').textContent.toLowerCase();
    // The prompt's first sentence ("I am learning <topic> ...") must name every title word, and
    // the title's first word must come within the first 8 words. Only that sentence counts: the
    // series line lists every page, so it would match anything.
    const intro = ((t.match(/I am learning (.*?)\. Act/i) || [])[1] || '').toLowerCase();
    const lead = intro.split(/[^a-z0-9]+/).filter(Boolean).slice(0, 8).join(' ');
    const stop = ['and', 'the', 'for', 'with', 'end']; const words = h1.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !stop.includes(w));
    return { open: d.open, modal: d.matches(':modal'), len: t.length, intro: intro.slice(0, 80),
      mentionsTopic: words.length > 0 && words.every(w => intro.includes(w.slice(0, 5))) && lead.includes(words[0].slice(0, 5)),
      teaching: t.includes('How to teach me') && t.includes('5-question quiz'), entities: /&(lt|gt|amp);/.test(t) }; })()`);
  check(`${t}: click opens modal with this page's prompt`, !!st && st.open && st.modal && st.len > 500 && st.mentionsTopic && st.teaching && !st.entities, JSON.stringify(st));

  await evaluate("document.querySelector('.lp-copy')?.click()", true);
  await sleep(500);
  const copied = await evaluate("navigator.clipboard.readText()", true);
  const shown = await evaluate("document.querySelector('.lp-text')?.value");
  const status = await evaluate("document.querySelector('.lp-status')?.textContent");
  check(`${t}: Copy puts exact prompt on clipboard`, !!shown && copied === shown && status === "Copied", `status=${status} clip=${(copied || "").length} chars`);

  // Resize grip must actually change the textarea's height
  const grew = await evaluate(`(() => { const a = document.querySelector('.lp-text'); if (!a) return null;
    const h0 = a.offsetHeight; a.style.height = (h0 + 120) + 'px'; const h1 = a.offsetHeight; a.style.height = ''; return { h0, h1 }; })()`);
  check(`${t}: textarea resize changes its height`, !!grew && grew.h1 >= grew.h0 + 100, JSON.stringify(grew));

  // Real mouse clicks: inside the box (padding, gaps) must NOT close; outside must.
  const box = await evaluate(`(() => { const d = document.querySelector('.lp-dialog'), r = d.getBoundingClientRect(),
    a = d.querySelector('.lp-text').getBoundingClientRect(), hint = d.querySelector('.lp-hint').getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, gapY: (hint.bottom + a.top) / 2, ax: a.left + 30, ay: a.top + 20 }; })()`);
  await realClick(box.l + 6, box.t + 6);
  check(`${t}: click in dialog padding keeps it open`, await dialogOpen());
  await realClick(box.l + 60, box.gapY);
  check(`${t}: click in gap between hint and text keeps it open`, await dialogOpen());
  await mouse("mousePressed", box.ax, box.ay);
  await mouse("mouseMoved", box.l + 6, box.b - 6);
  await mouse("mouseReleased", box.l + 6, box.b - 6);
  await sleep(150);
  check(`${t}: drag-select ending in padding keeps it open`, await dialogOpen());
  await realClick(6, 6);
  check(`${t}: click on backdrop closes it`, (await dialogOpen()) === false);

  await openDialog();
  await evaluate("document.querySelector('.lp-close').click()");
  check(`${t}: × closes it`, (await dialogOpen()) === false);
  await openDialog();
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(200);
  check(`${t}: Esc closes it`, (await dialogOpen()) === false);

  const errs = problems.slice(before);
  check(`${t}: no JS errors in learn prompt`, errs.length === 0, errs.join(" | "));
}

console.log(`Testing ${BASE}\n` + results.join("\n"));
const failed = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
quit(failed ? 1 : 0);
