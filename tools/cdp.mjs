/* DCR Portal 2 — a minimal Chrome DevTools protocol driver for the local checks (development only).
   Used by tools/check-pages.mjs and tools/e2e-demo.mjs: a local Chrome or Edge, headless, with a
   throw-away profile (no account, no extensions), talked to with Node's own WebSocket. Its resolver sends *.supabase.co and
   *.supabase.in nowhere: did the stand-in database's script not come, a page reaches nothing live, and the walk says so. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const CHROMES = [process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);

/* ── a minimal DevTools protocol client ─────────────────────────────── */
export class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.n = 0;
    this.wait = new Map();
    this.handlers = new Set();
    this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(typeof m.data === "string" ? m.data : m.data.toString());
      if (msg.id && this.wait.has(msg.id)) {
        const { res, rej } = this.wait.get(msg.id);
        this.wait.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message)); else res(msg.result);
      } else if (msg.method) {
        for (const h of this.handlers) h(msg);
      }
    };
  }
  send(method, params, sessionId) {
    const id = ++this.n;
    this.ws.send(JSON.stringify({ id, method, params: params || {}, sessionId }));
    return new Promise((res, rej) => this.wait.set(id, { res, rej }));
  }
}

/** What this browser never reaches: the live database, whatever a page asks for. */
export const NOT_LIVE = "--host-resolver-rules=MAP *.supabase.co ~NOTFOUND, MAP *.supabase.in ~NOTFOUND";
const STAND_IN = /\/__dev\/fake-supabase\.js/;
/** What a page hands to another program (mailto:, tel:, sms:, ms-word: ...) stays in the page: Windows opened a new message in
    the person's own Outlook for each mail link a walk pressed. The link's click is heard as always, only its way out is shut;
    window.__handedOut keeps the addresses, for a walk that wants to read them. */
export const STAYS_HERE = "(" + function () {
  var out = function (u) { return /^(?!(https?|blob|data|about|javascript|file|chrome|devtools|view-source):)[a-z][a-z0-9+.-]*:/i.test(String(u || "")); };
  var kept = function (u) { (window.__handedOut = window.__handedOut || []).push(String(u)); };
  var shut = function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href], area[href]") : null;
    if (!a || !out(a.href) || e.__shut) return;
    e.__shut = true;
    if (!e.defaultPrevented) kept(a.href);
    e.preventDefault();
  };
  var click = HTMLElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {          // a link that is in no page is heard by nobody above it
    if (out(this.href) && !this.isConnected) this.addEventListener("click", shut, { once: true });
    return click.call(this);
  };
  window.addEventListener("click", shut, true);
  var open = window.open;
  window.open = function (u) { if (out(u)) { kept(u); return null; } return open.apply(window, arguments); };
  if (window.navigation) window.navigation.addEventListener("navigate", function (e) {   // location.href = "mailto:..."
    if (out(e.destination.url)) { kept(e.destination.url); if (e.cancelable) e.preventDefault(); }
  });
} + ")();";

export class Page {
  constructor(cdp, sessionId, name) {
    this.cdp = cdp; this.s = sessionId; this.name = name;
    this.log = [];
    this.loaded = null;
    cdp.handlers.add((m) => {
      if (m.sessionId !== this.s) return;
      if (m.method === "Runtime.consoleAPICalled") {
        const text = m.params.args.map((a) => (a.value !== undefined ? String(a.value) : a.description || "")).join(" ");
        this.log.push({ level: m.params.type, text, url: this.url });
      } else if (m.method === "Runtime.exceptionThrown") {
        const d = m.params.exceptionDetails;
        this.log.push({ level: "exception", text: (d.exception && d.exception.description) || d.text, url: this.url });
      } else if (m.method === "Log.entryAdded") {
        const e = m.params.entry;
        this.log.push({ level: e.level, text: e.text + (e.url ? " (" + e.url + ")" : ""), source: e.source, url: this.url });
        if (e.level === "error" && STAND_IN.test(e.url || "")) this.alone = true;
      } else if (m.method === "Page.loadEventFired" && this.loaded) {
        const r = this.loaded; this.loaded = null; r();
      }
    });
  }
  call(method, params) { return this.cdp.send(method, params, this.s); }
  async size(width, height, mobile) {
    await this.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: !!mobile });
    await this.call("Emulation.setTouchEmulationEnabled", mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  }
  async dark(on) {
    await this.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: on ? "dark" : "light" }] });
  }
  async goto(url, settle) {
    this.url = url;
    this.alone = false;                                   // the stand-in database did not come with this page
    const done = new Promise((r) => { this.loaded = r; });
    await this.call("Page.navigate", { url });
    await Promise.race([done, sleep(15000)]);
    await sleep(settle === undefined ? 900 : settle);
    if (this.alone) throw new Error(NO_STAND_IN + " (" + url + ")");
  }
  async eval(expression) {
    const r = await this.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval: " + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  }
  async until(expression, ms) {
    const end = Date.now() + (ms || 10000);
    for (;;) {
      let v = null;
      try { v = await this.eval(expression); } catch (e) { v = null; }
      if (v) return v;
      if (this.alone) throw new Error(NO_STAND_IN + " (" + this.url + ")");
      if (Date.now() > end) throw new Error("timed out waiting for " + expression);
      await sleep(150);
    }
  }
  async shot(file) {
    const r = await this.call("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(this.out, file), Buffer.from(r.data, "base64"));
    return file;
  }
}

const NO_STAND_IN = "the stand-in database's script did not load: this page has no database, and the live one is out of reach";

export async function launch(chrome) {
  const exe = [chrome].concat(CHROMES).find((p) => p && existsSync(p));
  if (!exe) throw new Error("no Chrome or Edge found (use --chrome <path>)");
  const profile = mkdtempSync(join(tmpdir(), "dcr2-chrome-"));
  const proc = spawn(exe, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run",
    "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync",
    "--disable-default-apps", "--disable-extensions", "--disable-features=Translate,OptimizationHints,MediaRouter,AutofillServerCommunication",
    "--metrics-recording-only", "--mute-audio", "--password-store=basic", NOT_LIVE, "about:blank"], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const [port, path] = readFileSync(portFile, "utf8").trim().split(/\r?\n/);
  const cdp = new Cdp("ws://127.0.0.1:" + port + path);
  await cdp.ready;
  return { cdp, proc, profile };
}

/** A new tab. isolated: its own browser context (own storage and sign-in, like another person's
    phone); otherwise the tabs share one profile, as tabs of one browser do. */
export async function newPage(cdp, name, out, isolated) {
  const ctx = isolated ? (await cdp.send("Target.createBrowserContext", { disposeOnDetach: true })).browserContextId : undefined;
  // a context of its own has no window yet: headless Chrome opens its first tab only in a window of its own
  const { targetId } = await cdp.send("Target.createTarget", Object.assign({ url: "about:blank", newWindow: !!ctx }, ctx ? { browserContextId: ctx } : {}));
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const p = new Page(cdp, sessionId, name);
  await p.call("Page.enable");
  await p.call("Runtime.enable");
  await p.call("Log.enable");
  await p.call("Page.addScriptToEvaluateOnNewDocument", { source:
    "document.addEventListener('securitypolicyviolation', function (e) { console.error('CSP-VIOLATION ' + e.violatedDirective + ' ' + e.blockedURI + ' ' + (e.sourceFile || '') + ':' + (e.lineNumber || '')); });" });
  await p.call("Page.addScriptToEvaluateOnNewDocument", { source: STAYS_HERE });
  p.targetId = targetId;
  p.contextId = ctx;
  p.out = out || tmpdir();
  return p;
}

