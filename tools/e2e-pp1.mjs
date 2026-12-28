#!/usr/bin/env node
/* DCR Portal 2 — the end-to-end walk of the project page's shell in the DEMO (development only; DCR Desktop 2
   docs/PORTAL-PARITY.md §3.1, §3.4, §6.4, §11.1 PP1).

     node tools/e2e-pp1.mjs [--out <dir>] [--chrome <path>] [--shots all|none] [--only tabs,side,activity,tasks,head,links,back,line,hand,room,lost,silent,amounts,gone,auth]

   Starts tools/devserve.mjs (the in-browser stand-in database; nothing goes to Supabase) behind a line of its own on
   127.0.0.1 that can leave requests unanswered and can publish another version of the site, and drives a local Chrome or
   Edge headless on a phone (375 px), a tablet (820 px) and a desk (1280 and 1600 px):
   - tabs: Desktop 2's names in its order, one tab stop with the arrow keys, each tab's code fetched when it is opened,
     the row at the top of a phone while the page scrolls, no sideways scroll, targets of 44 px and boxes of 16 px;
   - side: Activity and Open tasks beside a wide page, over it on a tablet, the whole phone above its bar; pin, width and
     "closed" are remembered; Back, Esc and a tap beside close it; words typed stay and wear a dot; the bar and "+";
   - activity: the days, the chips, older lines, a note kept over a reload and a killed page and sent once on a dead line,
     the usual steps, a long press, the tick with Undo, a colleague's note, a right taken away while the page is open;
   - tasks: the cards and the to-dos, "⋯" and a right-click, the Change sheet with two people at once, handing over,
     deleting, a new task that waits on the device; what is wrong in a form stands in sight on five sizes; an update typed
     over a phone's keyboard, sent with the keyboard alone, or offered when its task is ticked off; the same on My Tasks,
     where Back closes the sheet and then the task;
   - head: status with Undo and "theirs or yours", the client's line, Call / Directions / Add photo, "⋯", the picture, the
     keys, the project deleted meanwhile with the words typed to copy;
   - links: every old address for an admin, the accountant, a lead, a field hand and a view-only person: the tab it opens
     and the address it becomes; who does not see money is on the Overview, is told why, and fetches no money code;
   - back: the phone's Back closes the estimate editor's sheet (asks over typed words), and leaves the page only then;
     the same after a reload;
   - line: a page opened with no answer, with every second request unanswered, and just after a publish on such a line is
     one version, whole, within seconds; a tab whose code or data does not come says so, and "Try again" brings it;
   - hand: a menu with a box and the New task form over the phone's keyboard, the message with Undo over the writing row,
     a long press that marks no words, the installed app's arrows after a section was closed;
   - room: what stands where on a small screen and on paper: the New task form over a tablet's and a sideways phone's
     keyboard, the message with Undo over its buttons, the question at a tick, a tablet's menu, the tabs under an iPhone's
     clock, the page printed without what stands beside it;
   - lost: My Tasks when an answer never came: an update and a closing note that went in are never called "not sent", a task
     somebody else completed included; "New task" on a slow line is one form that can be closed;
   - silent: nothing says so when an answer does not come: an update without one stays in sight on a phone while the list says
     that it was not read again; "Mark complete" over it says what it waits for, and asks nothing once the person is
     somewhere else; the lists are there without the people's names, which come in by themselves, on the Journal, the Board
     and Log History too; a sheet whose save does not go through keeps the keyboard; an item's note in the Progress Chart
     says how it ended without touching the item that is open by then;
   - amounts: an amount typed into every word of the project is seen by nobody without "Sees prices", wherever it stands;
   - gone: rows and the project deleted for good elsewhere leave the open page, with the words typed for them to copy;
   - auth: signing out asks about words not sent, and another person never finds them; an unanswered sign-in check opens the page with the profile read last; when the real one differs, the page is
     loaded again with it;
   - no Content-Security-Policy violation and no console error.
   Screenshots (--shots all): pp1_<scene>_<light|dark>_<width>.png into --out. Prints a JSON summary; exit code 1 when a
   check failed. */
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startServer } from "./devserve.mjs";
import { launch, newPage, sleep, Page, STAYS_HERE } from "./cdp.mjs";

const args = process.argv.slice(2);
const arg = (name, dflt) => { const i = args.indexOf(name); return i === -1 ? dflt : args[i + 1]; };
const OUT = resolve(arg("--out", join(tmpdir(), "dcr2-e2e-pp1")));
const SHOTS = arg("--shots", "all");
const ONLY = arg("--only", "").split(",").filter(Boolean);
const PID = 268;            // A267, the sandbox project
const J = JSON.stringify;

/* ── the line: devserve behind a server that can keep silent, and can be "published" to ───────────────────────── */
function weakLine(target) {
  const st = { line: null, version: 0, calls: [], n: new Map() };
  const waiting = new Set();
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1) || "index.html";
    st.calls.push(path);
    const n = st.n.get(path) || 0;
    st.n.set(path, n + 1);
    const how = st.line ? st.line(path, n) : "ok";
    if (how === "never") { waiting.add(res); res.on("close", () => waiting.delete(res)); return; }
    if (how === "fail") { req.socket.destroy(); return; }
    try {
      const r = await fetch(target + req.url, { redirect: "manual" });
      let body = Buffer.from(await r.arrayBuffer());
      const head = Object.fromEntries(r.headers);
      delete head["content-length"]; delete head["content-encoding"]; delete head["transfer-encoding"]; delete head.connection;
      if (st.version && path === "sw.js") body = Buffer.from(body.toString("utf8").replace(/^const CACHE = "dcr-portal2-v\d+";$/m, 'const CACHE = "dcr-portal2-v' + st.version + '";'));
      else if (st.version && /^js\/.*\.js$/.test(path)) body = Buffer.concat([body, Buffer.from("\n;(globalThis.__files = globalThis.__files || []).push(" + J(st.version + " " + path) + ");\n")]);
      else if (st.version && /\.html$/.test(path)) body = Buffer.from(body.toString("utf8").replace(/<body\b/, '<body data-v="' + st.version + '"'));
      res.writeHead(r.status, head);
      res.end(body);
    } catch (e) { req.socket.destroy(); }
  });
  st.server = server;
  st.reset = () => { st.line = null; st.n.clear(); st.calls.length = 0; for (const r of waiting) r.destroy(); waiting.clear(); };
  return st;
}

// the stand-in database's client, slowed down by the walk: sessionStorage "pp1-hold" = "auth", or a table's name; every
// held answer comes with window.__go(). "pp1-lost" = the name of a database function: it is done, its answer never comes;
// "pp1-none" = the same, but it never got there; "pp1-down" = a table's name: a read of it is not answered;
// "pp1-slow" = a table's name: its answers take three seconds;
// "pp1-names" = "never": the list of the people is asked for, and nothing ever says that no answer comes
const HOLD = `(() => {
  let lib;
  const held = [];
  window.__go = () => { sessionStorage.removeItem("pp1-hold"); held.splice(0).forEach((f) => f()); };
  const on = (what) => { try { return sessionStorage.getItem("pp1-hold") === what; } catch (e) { return false; } };
  const later = (run) => new Promise((ok, no) => held.push(() => Promise.resolve().then(run).then(ok, no)));
  Object.defineProperty(window, "supabase", { configurable: true, get: () => lib, set(v) {
    lib = Object.assign({}, v, { createClient(...a) {
      const c = v.createClient(...a);
      const getSession = c.auth.getSession.bind(c.auth), from = c.from.bind(c), rpc = c.rpc.bind(c);
      const said = (what) => { try { return sessionStorage.getItem(what); } catch (e) { return null; } };
      const NONE = { data: null, error: { message: "TypeError: Failed to fetch", details: "", hint: "", code: "" }, status: 0 };
      c.auth.getSession = () => (on("auth") ? later(getSession) : getSession());
      c.rpc = (name, ...b) => (said("pp1-none") === name ? Promise.resolve(NONE) : said("pp1-lost") === name ? Promise.resolve(rpc(name, ...b)).then(() => NONE) : rpc(name, ...b));
      c.from = (table) => {
        const q = from(table);
        if (table === "profiles" && said("pp1-names") === "never") {
          const select = q.select.bind(q);
          q.select = (cols, ...b) => { const x = select(cols, ...b); if (/^id, full_name, color/.test(cols)) x.then = () => new Promise(() => {}); return x; };
        }
        if (said("pp1-down") === table) { q.then = (ok, no) => Promise.resolve(NONE).then(ok, no); }
        if (said("pp1-slow") === table) { const then = q.then.bind(q); q.then = (ok, no) => new Promise((r) => setTimeout(r, 3000)).then(() => new Promise((y, n) => then(y, n))).then(ok, no); }
        if (!on(table)) return q;
        const steps = [];
        const p = new Proxy({}, { get: (t, k) => (k === "then" ? (ok, no) => later(() => steps.reduce((x, [m, b]) => x[m](...b), q)).then(ok, no)
          : (...b) => { steps.push([k, b]); return p; }) });
        return p;
      };
      return c;
    } });
  } });
})();`;

// a phone's keyboard, as Safari and Chrome report it: the window stays, the part of it one sees gets shorter: __kb(px)
const KEYBOARD = `(() => {
  const t = new EventTarget();
  let h = null;
  const vv = { get height() { return h === null ? innerHeight : h; }, get width() { return innerWidth; }, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1,
    addEventListener: t.addEventListener.bind(t), removeEventListener: t.removeEventListener.bind(t), dispatchEvent: t.dispatchEvent.bind(t) };
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });
  window.__kb = (px) => { h = px ? innerHeight - px : null; t.dispatchEvent(new Event("resize")); };
})();`;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const inner = startServer(0);
  await new Promise((r) => inner.once("listening", r));
  const line = weakLine("http://127.0.0.1:" + inner.address().port);
  await new Promise((r) => line.server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + line.server.address().port;
  const { cdp, proc } = await launch(arg("--chrome"));
  const results = [], shots = [], pages = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok: !!ok, detail: detail === undefined ? "" : detail });
    process.stderr.write((ok ? "  ok   " : "  FAIL ") + name + (ok ? "" : " :: " + String(detail).slice(0, 400)) + "\n");
  };
  const attempt = async (part, name, fn, page) => {
    if (ONLY.length && !ONLY.includes(part)) return;
    line.reset();
    try { await fn(); } catch (e) {
      let where = "";
      if (page && page()) {
        try { where = " @ " + await page().eval("location.href + ' :: ' + (document.body ? document.body.innerText.replace(/\\s+/g, ' ').slice(0, 500) : '')"); }
        catch (x) { where = " @ (page not answering: " + x.message + ")"; }
      }
      check(name, false, String(e && e.message || e).slice(0, 400) + where);
    }
    line.reset();
  };
  let p = null;
  /** A person on a device of their own, signed in to stay. */
  async function person(key, width) {
    p = await newPage(cdp, key, OUT, true);
    pages.push(p);
    await p.call("Page.addScriptToEvaluateOnNewDocument", { source: HOLD });
    const w = width || 375;
    await p.size(w, w < 700 ? 812 : 900, w < 1000);
    await p.dark(false);
    await p.goto(base + "/index.html?next=dashboard.html", 100);
    await p.until("!!document.getElementById('loginForm') && !!window.DCR2Demo && !document.getElementById('loginFields').disabled", 9000);
    await p.eval("document.getElementById('email').value=" + J(key + "@demo.test") + ";document.getElementById('password').value='demo-password-1';" +
      "document.getElementById('remember').checked=true;document.getElementById('loginForm').requestSubmit();true");
    await p.until("!/index\\.html/.test(location.pathname)", 10000);
    return p;
  }
  const READY = "!!document.querySelector('.pj-tab[aria-selected=true]') && document.querySelectorAll('.pj-tab').length > 5";
  const open = async (path, more) => { await p.goto(base + "/" + path, 60); await p.until(READY + (more ? " && (" + more + ")" : ""), 12000); };
  const job = (q) => "project.html?id=" + PID + (q ? "&" + q : "");
  // the words of the open tab and the open section are there. On a new device the worker keeps its files while the first pages load:
  // a tab may then take the whole 2.5 seconds, and a look after a fixed while finds "Loading Journal…"
  const DRAWN = "!Array.from(document.querySelectorAll('.pj-pane.active .pj-empty, .ps-pane.on .pj-empty')).some(n => /^Loading/.test(n.textContent))";
  const state = () => p.eval("({ tab: document.querySelector('.pj-tab[aria-selected=true]').dataset.tab, q: location.search, tabs: Array.from(document.querySelectorAll('.pj-tab')).map(b => b.textContent.trim()), " +
    "side: document.getElementById('pjSide').hidden ? '' : (document.querySelector('.ps-pane.on') || { id: '' }).id.slice(5), frame: document.getElementById('pjSide').dataset.frame, " +
    "part: (document.querySelector('[data-part].on') || { dataset: {} }).dataset.part || '', wide: document.documentElement.scrollWidth - innerWidth })");
  const click = (sel) => p.eval("(() => { const n = document.querySelector(" + J(sel) + "); if (!n) throw new Error('no ' + " + J(sel) + "); n.click(); return true; })()");
  const CODES = { Enter: 13, Escape: 27, Tab: 9 };
  const key = async (k, mods) => {
    const o = { key: k, code: /^[a-z]$/i.test(k) ? "Key" + k.toUpperCase() : /^\d$/.test(k) ? "Digit" + k : k, modifiers: mods || 0, windowsVirtualKeyCode: CODES[k] || k.toUpperCase().charCodeAt(0) };
    if (k.length === 1 && !mods) o.text = k;
    if (k === "Enter" && !mods) o.text = "\r";                  // (a button is pressed by it)
    await p.call("Input.dispatchKeyEvent", Object.assign({ type: "keyDown" }, o)); await p.call("Input.dispatchKeyEvent", Object.assign({ type: "keyUp" }, o)); await sleep(60);
  };
  const type = (sel, text) => p.eval("(() => { const n = document.querySelector(" + J(sel) + "); n.focus(); n.value = " + J(text) + "; n.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
  const menu = () => p.eval("Array.from(document.querySelectorAll('.mn .mn-i')).map(n => n.querySelector('.mn-l').textContent)");
  const pick = (label) => p.eval("(() => { const n = Array.from(document.querySelectorAll('.mn .mn-i')).find(b => b.querySelector('.mn-l').textContent.includes(" + J(label) + ")); if (!n) throw new Error('no line ' + " + J(label) + "); n.click(); return true; })()");
  const toastSaid = (re, ms) => p.until("Array.from(document.querySelectorAll('#dcr2Toasts .dcr2-toast')).some(n => " + re + ".test(n.innerText))", ms || 4000);
  async function shoot(name, widths) {
    if (SHOTS === "none") return;
    const was = await p.eval("innerWidth");
    for (const w of widths || [375, 820, 1280]) for (const dark of [false, true]) {
      await p.size(w, w < 700 ? 812 : 900, w < 1000);
      await p.dark(dark);
      await sleep(350);
      shots.push(await p.shot("pp1_" + name + "_" + (dark ? "dark" : "light") + "_" + w + ".png"));
    }
    await p.size(was, was < 700 ? 812 : 900, was < 1000);
    await p.dark(false);
  }

  const ALL = ["Overview", "Estimates", "Takeoffs", "Money", "Invoices", "Journal", "Files", "E-mail"];
  const MONEY_CODE = /js\/(pages\/(project-(money|invoices|payments|expenses)|expense-dialog)|repo\/ledger|map\/(ledger|payments|cost-form))\.js|css\/ledger\.css/;

  try {
    /* ── tabs ─────────────────────────────────────────────────────────── */
    await attempt("tabs", "the tab row on three widths", async () => {
      await person("admin", 1280);
      line.calls.length = 0;
      await open(job(), "!!document.querySelector('#pane-overview .pj-card, #pane-overview .pj-f')");
      let s = await state();
      check("tabs: Desktop 2's names in its order; Overview is open; nothing in the address about it", J(s.tabs) === J(ALL) && s.tab === "overview" && s.q === "?id=" + PID, J(s));
      // (what the page itself asked for: the service worker fills its cache at the same time)
      const early = (await p.eval("performance.getEntriesByType('resource').filter(e => e.initiatorType !== 'fetch').map(e => new URL(e.name).pathname)"))
        .filter((f) => /js\/pages\/project-(estimate|takeoffs|journal|files|log|tasks|mailing|money|invoices)\.js$/.test(f));
      check("tabs: no other tab's code was fetched by the page", early.length === 0, early.join(", "));
      check("tabs: the news of the moved names is said once", await p.eval("!document.getElementById('pjMoved').hidden && /Activity \\(the log\\)/.test(document.getElementById('pjMoved').innerText)"));
      await shoot("overview_admin");
      await click("#pjMoved button");
      // one tab stop, the arrows between the tabs
      const roles = await p.eval("({ list: document.getElementById('pjTabs').getAttribute('role'), stops: document.querySelectorAll('.pj-tab[tabindex=\"0\"]').length, " +
        "panels: Array.from(document.querySelectorAll('.pj-tab')).every(b => { const n = document.getElementById(b.getAttribute('aria-controls')); return !!n && n.getAttribute('role') === 'tabpanel' && n.getAttribute('aria-labelledby') === b.id; }) })");
      check("tabs: a tab list for a screen reader - one tab stop, every tab names its panel and the panel its tab", roles.list === "tablist" && roles.stops === 1 && roles.panels, J(roles));
      await p.eval("document.querySelector('.pj-tab[aria-selected=true]').focus(); true");
      await key("ArrowRight");
      await p.until("document.activeElement.dataset.tab === 'estimates'", 3000);
      await key("End");
      await p.until("document.activeElement.dataset.tab === 'email'", 3000);
      await key("Home");
      await p.until("document.activeElement.dataset.tab === 'overview'", 3000);
      check("tabs: the arrow keys, Home and End move between them", true);
      // each one: it opens, its address, no sideways scroll
      for (const [tab, want] of [["estimates", "tab=estimates"], ["takeoffs", "tab=takeoffs"], ["money", "tab=money"], ["invoices", "tab=invoices"], ["journal", "tab=journal"], ["files", "tab=files"],
        ["email", "tab=email"], ["overview", ""]]) {
        await click(".pj-tab[data-tab=" + tab + "]");
        await p.until("document.querySelector('.pj-tab[aria-selected=true]').dataset.tab === " + J(tab) + " && document.getElementById('pane-" + tab + "').innerText.trim().length > 20 && !/^Loading/.test(document.getElementById('pane-" + tab + "').innerText.trim())", 9000);
        s = await state();
        check("tabs: " + tab + " opens, the address says ?id=" + (want ? "&" + want : ""), s.q === "?id=" + PID + (want ? "&" + want : ""), s.q);
      }
      check("tabs: the news is not said again", (await open(job()), await p.eval("document.getElementById('pjMoved').hidden")));
      // Money's two parts
      await open(job("tab=money"), "!!document.querySelector('[data-part-pane=bills] table')");
      await click("[data-part=costs]");
      await p.until("!!document.querySelector('[data-part-pane=costs] table')", 9000);
      s = await state();
      check("tabs: Money's parts are Bills and Costs; Costs is in the address", s.part === "costs" && /tab=money&part=costs/.test(s.q), J(s));
      for (const w of [375, 820]) {
        await p.size(w, 812, true);
        for (const q of ["", "tab=estimates", "tab=takeoffs", "tab=money", "tab=money&part=costs", "tab=invoices", "tab=journal", "tab=files", "tab=email", "side=activity", "side=tasks"]) {
          await open(job(q));
          await sleep(500);
          const at = await p.eval("({ over: document.documentElement.scrollWidth - innerWidth, tab: (() => { const t = document.querySelector('.pj-tab[aria-selected=true]').getBoundingClientRect(); return t.left >= -1 && t.right <= innerWidth + 1; })() })");
          if (at.over > 1 || !at.tab) check("tabs: " + w + " px, ?" + q + ": no sideways scroll, the open tab is in view", false, J(at));
        }
        check("tabs: " + w + " px: no page scrolls sideways and the open tab is in view on every tab", true);
      }
      await p.size(375, 812, true);
      await open(job(), "!!document.querySelector('#pane-overview .pj-f, #pane-overview .pj-card') && document.documentElement.scrollHeight > 1700");
      await p.eval("window.scrollTo(0, 700); true");
      await sleep(200);
      check("tabs: on a phone the row stays at the top while the page scrolls, with nothing over it", await p.eval("(() => { const r = document.getElementById('pjTabs').getBoundingClientRect(); " +
        "return Math.abs(r.top) < 2 && document.querySelector('.topbar').getBoundingClientRect().bottom <= 1 && !!document.elementFromPoint(190, r.top + 20).closest('#pjTabs'); })()"));
      await open(job("side=activity"), "document.querySelectorAll('#pane-activity .pj-log').length > 0");
      await shoot("scrolled_admin", [375]);
      const small = await p.eval("Array.from(document.querySelectorAll('.pj button, .pj a.pj-btn, .pj select, .pj input:not([type=file]):not([type=checkbox]), .ps button, .ps a.pj-btn, .ps select, .ps input:not([type=checkbox]), .ps textarea, .tb button')).filter(n => { const r = n.getBoundingClientRect(); const s = getComputedStyle(n); " +
        "if (!r.width || s.visibility === 'hidden') return false; const extra = Math.max.apply(null, ['::before', '::after'].map(x => { const e = getComputedStyle(n, x); return e.content !== 'none' && e.position === 'absolute' ? Math.max(0, -parseFloat(e.top) || 0) + Math.max(0, -parseFloat(e.bottom) || 0) : 0; })); const box = /INPUT|SELECT|TEXTAREA/.test(n.tagName); " +
        "return r.height + extra < 43.5 && !(n.closest('.pj-status')) || (box && parseFloat(s.fontSize) < 16 && !n.closest('.pj-status')); }).map(n => n.outerHTML.slice(0, 90))");
      check("tabs: a finger's targets are 44 px and its boxes 16 px (header, tabs, Activity, the bar)", small.length === 0, small.join("\n"));
      await open(job("tab=money&part=costs"), "!!document.querySelector('[data-part-pane=costs] table')");
      await shoot("money_costs_admin", [375, 1280]);
      await open(job("tab=estimates"), "!!document.querySelector('#pane-estimates .es-card')");
      await shoot("estimates_admin", [375, 1280]);
    }, () => p);

    /* ── the sections and the thumb's bar ─────────────────────────────── */
    const LOGS = "document.querySelectorAll('#pane-activity .pj-log').length > 0", TASKS = "document.querySelectorAll('#pane-tasks .pt-row').length > 0";
    await attempt("side", "a wide window: beside the page", async () => {
      await person("admin", 1600);
      await open(job(), LOGS);
      let s = await state();
      const box = () => p.eval("(() => { const a = document.getElementById('pjSide').getBoundingClientRect(), b = document.querySelector('.pj').getBoundingClientRect(); return { w: Math.round(a.width), left: Math.round(a.left), page: Math.round(b.width), end: Math.round(b.right), bottom: Math.round(a.bottom), role: document.getElementById('pjSide').getAttribute('role'), inert: document.querySelector('.pj').inert }; })()");
      let b = await box();
      check("side: 1600 px: Activity stands open beside the page the first time, 400 px wide, and the address says nothing about it", s.side === "activity" && s.frame === "beside" && s.q === "?id=" + PID && b.w === 400 && b.end <= b.left + 1 && b.role === "complementary" && !b.inert && b.bottom <= 900, J([s, b]));
      await shoot("beside_admin", [1600]);
      await click("[data-ps=width]");
      check("side: its width goes 400, 480, 320", (await box()).w === 480);
      await click(".pj-sidebtn[data-side=tasks]");
      await p.until(TASKS, 6000);
      s = await state();
      check("side: its button turns it to Open tasks; the address names what somebody pressed", s.side === "tasks" && s.q === "?id=" + PID + "&side=tasks", J(s));
      await click(".pj-sidebtn[data-side=tasks]");
      s = await state();
      check("side: the button of the open one closes it", s.side === "" && s.q === "?id=" + PID, J(s));
      await open(job());
      await sleep(400);
      check("side: closed beside the page stays closed on the next load", (await state()).side === "");
      await key("g"); await key("a");
      await p.until(LOGS, 6000);
      b = await box();
      check("side: G then A opens Activity with the keyboard in it, at the width chosen before", (await state()).side === "activity" && b.w === 480 && await p.eval("document.activeElement.id === 'side-activity'"), J(b));
      await p.eval("document.getElementById('lgText').focus(); true");
      await type("#lgText", "Hangers are short");
      check("side: words typed: a dot on its button, said to a screen reader", await p.eval("document.querySelector('.pj-sidebtn[data-side=activity]').hasAttribute('data-dot') && /not sent yet/.test(document.querySelector('.pj-sidebtn[data-side=activity]').getAttribute('aria-label'))"));
      await key("Escape");
      s = await state();
      check("side: Esc in it hides it; the words and the dot stay", s.side === "" && await p.eval("document.getElementById('lgText').value === 'Hangers are short' && document.querySelector('.pj-sidebtn[data-side=activity]').hasAttribute('data-dot')"));
      await click(".pj-sidebtn[data-side=activity]");
      await p.eval("document.getElementById('lgText').focus(); true");
      await key("Enter", 2);
      await p.until("Array.from(document.querySelectorAll('#pane-activity .pj-log')).some(n => /Hangers are short/.test(n.innerText))", 6000);
      check("side: Ctrl+Enter saves the note; the dot goes", await p.eval("document.getElementById('lgText').value === '' && !document.querySelector('.pj-sidebtn[data-side=activity]').hasAttribute('data-dot')"));
      for (const tab of ["estimates", "money"]) {
        await click(".pj-tab[data-tab=" + tab + "]");
        await p.until("document.getElementById('pane-" + tab + "').innerText.trim().length > 40", 9000);
        await sleep(300);
        s = await state();
        if (s.wide > 1) check("side: 1600 px, " + tab + " beside a section: no sideways scroll", false, J(s));
      }
      check("side: 1600 px: no sideways scroll with a section beside Estimates and Money", true);
      await shoot("beside_money_admin", [1600]);
    }, () => p);

    await attempt("side", "a small laptop and a tablet: over the page", async () => {
      await person("manager", 1280);
      await open(job(), "!!document.querySelector('#pane-overview .pj-card, #pane-overview .pj-f')");
      check("side: 1280 px: nothing opens by itself", (await state()).side === "");
      await click(".pj-sidebtn[data-side=activity]");
      await p.until(LOGS, 6000);
      let s = await state();
      check("side: 1280 px: over the page from the right, a dialog, the page under it out of the keyboard's reach", s.frame === "drawer" && s.q === "?id=" + PID + "&side=activity" &&
        await p.eval("document.getElementById('pjSide').getAttribute('role') === 'dialog' && document.querySelector('.pj').inert && document.getElementById('pjSide').contains(document.activeElement)"), J(s));
      await shoot("drawer_manager", [820, 1280]);
      await key("Escape");
      await sleep(250);
      s = await state();
      check("side: Esc closes it, the keyboard is on its button again, the address is the page's", s.side === "" && s.q === "?id=" + PID && await p.eval("document.activeElement.matches('.pj-sidebtn[data-side=activity]')"), J(s));
      await click(".pj-sidebtn[data-side=tasks]");
      await p.until(TASKS, 6000);
      await click(".ps-shade");
      await sleep(250);
      check("side: a tap beside it closes it", (await state()).side === "");
      await click(".pj-sidebtn[data-side=tasks]");
      await click("[data-ps=pin]");
      await sleep(300);
      s = await state();
      const w = await p.eval("Math.round(document.querySelector('.pj').getBoundingClientRect().width)");
      check("side: pinned at 1280 px it stands beside the page and 900 px stay for the page", s.frame === "beside" && s.side === "tasks" && w >= 885 && s.wide < 1 && !(await p.eval("document.querySelector('.pj').inert")), J([s, w]));
      await shoot("pinned_manager", [1280]);
      await open(job(), TASKS);
      check("side: the pin and the section are remembered", (await state()).side === "tasks" && (await state()).frame === "beside");
      await p.size(820, 900, true);
      await sleep(400);
      check("side: the window becomes a tablet's: it steps aside, the page is whole", (await state()).side === "" && !(await p.eval("document.querySelector('.pj').inert")));
    }, () => p);

    await attempt("side", "a phone: the whole screen above the bar", async () => {
      await person("field", 375);
      await open(job(), "!!document.querySelector('#pane-overview .pj-card, #pane-overview .pj-f')");
      const bar = () => p.eval("Array.from(document.querySelectorAll('#pjBar .tb-b')).map(b => b.innerText.trim())");
      check("side: a field hand's bar: Files, Journal, Tasks, Activity, Add", J(await bar()) === J(["Files", "Journal", "Tasks", "Activity", "Add"]), J(await bar()));
      const reach = await p.eval("(() => { const r = document.getElementById('pjBar').getBoundingClientRect(); return { h: r.height, at: r.bottom - innerHeight, min: Math.min.apply(null, Array.from(document.querySelectorAll('.tb-b')).map(b => Math.min(b.offsetWidth, b.offsetHeight))) }; })()");
      check("side: the bar stands at the foot, each place at least 44 px", Math.abs(reach.at) < 1 && reach.min >= 44, J(reach));
      await shoot("phone_field", [375]);
      await click("#pjBar [data-place=tasks]");
      await p.until(TASKS, 6000);
      let s = await state();
      const sheet = await p.eval("(() => { const a = document.getElementById('pjSide').getBoundingClientRect(), b = document.getElementById('pjBar').getBoundingClientRect(); return { top: a.top, w: a.width, gap: Math.abs(a.bottom - b.top), on: document.querySelector('.tb-b.on').dataset.place, current: document.querySelector('.tb-b.on').getAttribute('aria-current') }; })()");
      check("side: Tasks fills the phone above the bar, the bar says where one is", s.side === "tasks" && s.frame === "sheet" && sheet.top === 0 && sheet.w === 375 && sheet.gap < 2 && sheet.on === "tasks" && sheet.current === "true", J([s, sheet]));
      await shoot("tasks_field", [375]);
      await click("#pjBar [data-place=activity]");
      await p.until(LOGS, 6000);
      s = await state();
      check("side: the bar turns it to Activity", s.side === "activity" && /side=activity/.test(s.q), J(s));
      await shoot("activity_field", [375]);
      const depth = await p.eval("history.length");
      await p.eval("history.back(); true");
      await sleep(400);
      s = await state();
      check("side: Back closes the section, not the page", s.side === "" && s.q === "?id=" + PID && /project/.test(await p.eval("location.pathname")), J([s, depth]));
      await click("#tbAdd");
      await sleep(150);
      const less = await menu();
      check("side: “+” offers a field hand no note (they read Activity)", less.length > 3 && !less.some((l) => /Note$/.test(l) && !/site note/i.test(l)), J(less));
      await person("lead", 375);
      await open(job(), "!!document.querySelector('#pane-overview .pj-card, #pane-overview .pj-f')");
      // words typed stay
      await click("#pjBar [data-place=activity]");
      await p.until("!!document.getElementById('lgText')", 6000);
      await type("#lgText", "Need more nails");
      await click("#pjBar [data-place=files]");
      await p.until("document.querySelector('.pj-tab[aria-selected=true]').dataset.tab === 'files' && document.getElementById('pjSide').hidden", 5000);
      await sleep(300);
      s = await state();
      check("side: Files from an open section: the section goes, the tab opens, its address; the words wait under a dot on the bar", s.tab === "files" && s.q === "?id=" + PID + "&tab=files" &&
        await p.eval("document.querySelector('#pjBar [data-place=activity]').hasAttribute('data-dot') && document.getElementById('lgText').value === 'Need more nails'"), J(s));
      await shoot("files_dot_lead", [375]);
      // "+"
      await click("#tbAdd");
      await sleep(150);
      const lines = await menu();
      check("side: “+” offers what a lead may add", ["photo", "video", "Voice", "Journal", "Note", "Task"].every((w) => lines.some((l) => l.toLowerCase().includes(w.toLowerCase()))), J(lines));
      await shoot("plus_lead", [375]);
      await p.eval("history.back(); true");
      await sleep(300);
      check("side: Back closes the menu only", !(await p.eval("!!document.querySelector('.mn')")) && (await state()).tab === "files");
      await click("#tbAdd"); await pick("Task");
      await p.until("!!document.querySelector('.tk-overlay #tkName')", 4000);
      await type("#tkName", "Order hangers");
      await p.eval("history.back(); true");
      await p.until("(() => { const h = document.getElementById('dcrModalHost'); return h && h.classList.contains('open'); })()", 4000);
      await click("#dcrMoNo"); await sleep(250);
      check("side: Back over the new task asks first; “no” keeps the words", await p.eval("document.getElementById('tkName').value === 'Order hangers'"));
      await p.eval("document.getElementById('tkAssign').value = '-'; true");
      await click("#tkGo");
      await p.until("!document.querySelector('.tk-overlay')", 6000);
      await sleep(400);
      check("side: a task made from “+”: the page is as it was", (await state()).tab === "files", J(await state()));
      await click("#tbAdd"); await pick("Note");
      await p.until("document.activeElement.id === 'lgText'", 6000);
      await sleep(400);
      s = await state();
      check("side: “+” Note: Activity opens over the tab with the box ready, and the menu's step of Back is gone", s.side === "activity" && s.q === "?id=" + PID + "&tab=files&side=activity", J(s));
      await p.eval("history.back(); true"); await sleep(400);
      check("side: Back from it leads to the tab", (await state()).side === "" && (await state()).q === "?id=" + PID + "&tab=files", J(await state()));
      await click("#tbAdd"); await pick("Journal");
      await p.until("document.activeElement.id === 'jrBody'", 9000);
      check("side: “+” Journal entry: the words' box has the keyboard", (await state()).tab === "journal");
      const asks = () => p.eval("(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()");
      const typed = await p.eval("document.getElementById('lgText').value = 'x y'; document.getElementById('lgText').dispatchEvent(new Event('input', { bubbles: true })); true") && await asks();
      await p.eval("Storage.prototype.setItem = function () { throw new Error('full'); }; true");
      await type("#lgText", "half a note");
      const full = await asks();
      await type("#lgText", "");
      check("side: leaving the page over a note is asked about only where this browser keeps nothing", !typed && full && !(await asks()), J([typed, full]));
      // a link straight into a section: the project is under it
      await open(job("tab=log"), LOGS);
      await p.eval("history.back(); true");
      await sleep(400);
      s = await state();
      check("side: from a link straight into Activity, Back leads to the project", s.side === "" && s.q === "?id=" + PID, J(s));
      await click("#pjBar [data-place=tasks]");
      await p.until(TASKS, 5000);
      await p.call("Page.reload"); await sleep(400);
      await p.until(READY + " && " + TASKS, 12000);
      await p.eval("history.back(); true");
      await sleep(400);
      s = await state();
      check("side: after a reload the section is there, and one Back closes it", s.side === "" && s.q === "?id=" + PID, J(s));
      for (const [who, want] of [["admin", ["Activity", "Files", "Tasks", "Journal", "Add"]], ["viewer", ["Files", "Journal", "Tasks", "Activity"]]]) {
        await person(who, 375);
        await open(job());
        const got = await bar();
        check("side: the bar of " + who, J(got) === J(want), J(got));
      }
    }, () => p);

    /* ── Activity and Open tasks in full (PP1c) ───────────────────────── */
    const small = (root) => p.eval("Array.from(document.querySelectorAll(" + J(root) + ")).filter(n => { const r = n.getBoundingClientRect(), s = getComputedStyle(n); if (!r.width || s.visibility === 'hidden') return false; " +
      "const lab = n.closest('label.pt-tick, label.ac-todo'); const e = getComputedStyle(n, '::before'); const extra = e.content !== 'none' && e.position === 'absolute' ? Math.max(0, -parseFloat(e.top) || 0) + Math.max(0, -parseFloat(e.bottom) || 0) : 0; " +
      "const h = lab ? lab.getBoundingClientRect().height : r.height + extra; return h < 43.5 || (/INPUT|SELECT|TEXTAREA/.test(n.tagName) && !/checkbox/.test(n.type) && parseFloat(s.fontSize) < 16); }).map(n => n.outerHTML.slice(0, 90))");
    const hold = (table) => p.eval("sessionStorage.setItem('pp1-hold', " + J(table) + "); true");
    const go = () => p.eval("window.__go(); true");
    const uidOf = (role) => p.eval("DCR2Demo.engine.rows.profiles.find(x => x.role === " + J(role) + ").id");
    const taskOf = (words) => p.eval("(() => { const t = DCR2Demo.engine.rows.tasks.find(x => x.title.includes(" + J(words) + ")); return t ? { id: t.id, title: t.title, who: t.assigned_to, priority: t.priority, due: t.due_date, version: t.version, status: t.status } : null; })()");
    const logRow = (words) => "Array.from(document.querySelectorAll('#pane-activity .pj-log')).find(n => n.innerText.includes(" + J(words) + "))";
    const taskRow = (words) => "Array.from(document.querySelectorAll('#pane-tasks .pt-row')).find(n => n.innerText.includes(" + J(words) + "))";
    const on = (row, sel) => p.eval("(() => { const r = " + row + "; if (!r) throw new Error('no row'); const n = r.querySelector(" + J(sel) + "); if (!n) throw new Error('nothing to tap'); n.click(); return true; })()");
    const answered = async (words) => { await p.until("(() => { const h = document.getElementById('dcrModalHost'); return !!h && h.classList.contains('open') && " + words + ".test(h.innerText); })()", 5000); };
    /** The page is killed and the project opened in another tab of the same browser. */
    async function killed(path, more) {
      const was = p, { targetId } = await cdp.send("Target.createTarget", { url: "about:blank", browserContextId: was.contextId });
      const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
      await cdp.send("Target.closeTarget", { targetId: was.targetId });
      p = new Page(cdp, sessionId, was.name + " again");
      p.targetId = targetId; p.contextId = was.contextId; p.out = was.out;
      pages.push(p);
      await p.call("Page.enable"); await p.call("Runtime.enable"); await p.call("Log.enable");
      await p.call("Page.addScriptToEvaluateOnNewDocument", { source: STAYS_HERE });
      await p.call("Page.addScriptToEvaluateOnNewDocument", { source: HOLD });
      await p.size(375, 812, true);
      await open(path, more);
    }

    await attempt("activity", "Activity on a phone", async () => {
      await person("lead", 375);
      await open(job("side=activity"), LOGS);
      const box = await p.eval("(() => { const b = document.getElementById('lgBox').getBoundingClientRect(), n = document.getElementById('pjBar').getBoundingClientRect(); return { gap: Math.abs(b.bottom - n.top), days: document.querySelectorAll('#lgList .ac-day h3').length, moves: document.querySelectorAll('#lgList .ac-move .ac-st').length }; })()");
      check("activity: on a phone the box stands at the foot, over the bar, and the lines are by day with the moves as chips", box.gap < 2 && box.days > 1 && box.moves > 1, J(box));
      await p.eval("document.querySelector('.ps-body').scrollTo(0, 500); true"); await sleep(150);
      check("activity: … and stays there while the lines scroll", await p.eval("Math.abs(document.getElementById('lgBox').getBoundingClientRect().bottom - document.getElementById('pjBar').getBoundingClientRect().top) < 2 && document.querySelector('.ps-body').scrollTop > 300"));
      await p.eval("document.querySelector('.ps-body').scrollTo(0, 0); true");
      const little = await small("#pane-activity button, #pane-activity input, #pane-activity textarea");
      check("activity: a finger's targets are 44 px, the boxes 16 px", little.length === 0, little.join("\n"));
      await shoot("activity_lead");
      // the words are kept: over a reload, and when the browser killed the page
      await type("#lgText", "Need two more bundles of studs");
      await p.until("/Kept on this device until you send it/.test(document.getElementById('lgMsg').innerText)", 2000);
      const asks = await p.eval("(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()");
      await p.call("Page.reload"); await sleep(400);
      await p.until(READY + " && " + LOGS, 12000);
      check("activity: words typed are there again after a reload, and nobody is asked about leaving", !asks && await p.eval("document.getElementById('lgText').value === 'Need two more bundles of studs'"));
      await killed(job("side=activity"), LOGS);
      check("activity: … and after the browser killed the page; its button wears the dot", await p.eval("document.getElementById('lgText').value === 'Need two more bundles of studs' && document.querySelector('#pjBar [data-place=activity]').hasAttribute('data-dot')"));
      // no answer: it is said, and goes through when the answer comes
      await hold("activity");
      await click("#lgSave");
      await p.until("document.getElementById('lgMsg').innerText.length > 12 && !/^Sending/.test(document.getElementById('lgMsg').innerText)", 4000);
      const slow = await p.eval("document.getElementById('lgMsg').innerText");
      await go();
      await p.until("document.getElementById('lgText').value === '' && !!" + logRow("Need two more bundles"), 6000);
      check("activity: a send without an answer says so within three seconds, and the note is there once when it comes", /signal|answer/i.test(slow) &&
        await p.eval("DCR2Demo.engine.rows.activity.filter(a => a.text === 'Need two more bundles of studs').length === 1"), slow);
      // the usual steps
      await click("#lgSteps");
      await p.until("document.querySelectorAll('.mn .mn-i').length > 3", 4000);
      await shoot("steps_lead");
      await pick("Prepare labor estimate");
      await toastSaid("/Added to the to-dos/");
      check("activity: one of the usual steps is added from the menu, which stays open and says so", (await menu()).length > 3 && await p.eval("Array.from(document.querySelectorAll('.mn .mn-i')).some(n => /Prepare labor estimate[^]*on the list/.test(n.innerText))"));
      await p.eval("history.back(); true"); await sleep(300);
      // a long press opens the row's menu
      const at = await p.eval("(() => { const r = " + logRow("Morning check-in") + "; r.scrollIntoView({ block: 'center' }); const b = r.querySelector('.pj-log-text').getBoundingClientRect(); return [b.left + 40, b.top + b.height / 2]; })()");
      await p.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at[0], y: at[1] }] }); await sleep(750);
      const lines = await menu();
      await p.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(250);
      check("activity: a long press on a line opens its menu, and it stays when the finger goes", J(lines) === J(["Tick it off", "Make it a to-do", "Copy"]) && (await menu()).length === 3, J(lines));
      await shoot("line_menu_lead", [375, 1280]);
      await pick("Make it a to-do"); await toastSaid("/is a to-do now/");
      await click("[data-lk=todos]");
      check("activity: “Open to-dos” leaves the open to-dos", await p.eval("Array.from(document.querySelectorAll('#lgList .pj-log')).every(n => /to-do/i.test(n.innerText)) && document.querySelectorAll('#lgList .pj-log').length === 3"));
      await on(logRow("Study drawings"), "[data-tick]"); await toastSaid("/Ticked off — “Study drawings”/");
      await p.eval("Array.from(document.querySelectorAll('#dcr2Toasts button')).find(b => /Undo/.test(b.innerText)).click(); true");
      await p.until("!!(" + logRow("Study drawings") + ") && !DCR2Demo.engine.rows.activity.find(a => a.text === 'Study drawings').done_at", 4000);
      check("activity: a tick is taken back with Undo in the message", true);
      await click("[data-lk=todos]");
      // somebody else, meanwhile
      await type("#lgText", "half a word");
      await p.eval("DCR2Demo.engine.insert({ uid: DCR2Demo.engine.rows.profiles.find(x => x.role === 'manager').id }, 'activity', { project_id: " + PID + ", kind: 'note', text: 'Lumber comes Tuesday' }); true");
      await p.until("!!(" + logRow("Lumber comes Tuesday") + ")", 6000);
      check("activity: a colleague's note comes in and lights up; the words in the box stay", await p.eval("(" + logRow("Lumber comes Tuesday") + ").classList.contains('pj-glow') && document.getElementById('lgText').value === 'half a word'"));
      await type("#lgFind", "tuesday");
      check("activity: the words choose the lines", await p.eval("document.querySelectorAll('#lgList .pj-log').length === 1"));
    }, () => p);

    await attempt("activity", "a right taken away while the page is open", async () => {
      await person("lead", 375);
      await open(job("side=activity"), LOGS);
      await type("#lgText", "Nails for the deck");
      const me = await uidOf("lead");
      await p.eval("DCR2Demo.remoteEdit('profiles', " + J(me) + ", { role: 'field' }, 'admin'); true");
      await answered("/This was not sent/");
      check("activity: the page opens again with the rights of now, and shows the words once", await p.eval("document.querySelector('#dcrModalHost textarea').value === 'A note for Activity:\\nNails for the deck' && !document.getElementById('lgText')"));
      await shoot("not_sent_lead", [375]);
      await click("#dcrMoNo"); await sleep(300);
      const left = await p.eval("Object.keys(localStorage).filter(k => /noteDraft/.test(k))");
      await open(job("side=activity"), LOGS); await sleep(500);
      check("activity: then they are gone from the device, and not shown again", left.length === 0 && !(await p.eval("(() => { const h = document.getElementById('dcrModalHost'); return !!h && h.classList.contains('open'); })()")), J(left));
    }, () => p);

    await attempt("tasks", "Open tasks and the Change sheet, two people at once", async () => {
      await person("manager", 1280);
      await open(job("side=tasks"), TASKS);
      const INSPECT = "Schedule the framing inspection", lead = await uidOf("lead");
      await shoot("tasks_manager");
      await p.size(375, 812, true); await sleep(200);
      const little = await small("#pane-tasks button, #pane-tasks input, #pane-tasks a");
      const wide = await p.eval("document.documentElement.scrollWidth - innerWidth");
      check("tasks: 375 px: targets of 44 px, no sideways scroll", little.length === 0 && wide < 1, J([little, wide]));
      await p.size(1280, 900, false); await sleep(200);
      // right-click opens the row's menu
      const at = await p.eval("(() => { const b = (" + taskRow(INSPECT) + ").querySelector('.pt-line').getBoundingClientRect(); return [b.left + 30, b.top + 6]; })()");
      for (const t of ["mousePressed", "mouseReleased"]) await p.call("Input.dispatchMouseEvent", { type: t, x: at[0], y: at[1], button: "right", buttons: 2, clickCount: 1 });
      await sleep(250);
      check("tasks: a right-click opens the row's menu; deleting is last", J(await menu()) === J(["Mark complete", "Add an update", "Change the task…", "Hand over…", "Copy", "Open in My Tasks", "Delete the task…"]), J(await menu()));
      await pick("Change the task");
      await p.until("!!document.getElementById('teTitle')", 6000);
      await shoot("change_manager");
      const t0 = await taskOf(INSPECT);
      await type("#teTitle", INSPECT + " with the city");
      await p.eval("DCR2Demo.remoteEdit('tasks', " + t0.id + ", { title: 'Framing inspection: call first', priority: 'low' }, 'lead'); true");
      await p.until("!document.getElementById('teTitleSaid').hidden", 6000);
      let now = await p.eval("({ title: document.getElementById('teTitle').value, pri: document.getElementById('tePri').value, said: document.getElementById('teTitleSaid').innerText, line: document.getElementById('teSaid').innerText })");
      check("tasks: a colleague saves the open task: the untouched box takes it, under the touched one stands theirs", now.title === INSPECT + " with the city" && now.pri === "low" && /Riley saved “Framing inspection: call first”/.test(now.said) && /priority/.test(now.line), J(now));
      await click("#esSave");
      await p.until("!!document.querySelector('.es-choose')", 5000);
      check("tasks: at Save only the title is asked about, each side with its words", J(await p.eval("Array.from(document.querySelectorAll('.es-pick span')).map(n => n.innerText)")) === J(["Framing inspection: call first", INSPECT + " with the city"]));
      await shoot("clash_manager");
      await click(".es-pick[data-side=mine]");
      await toastSaid("/Task saved/");
      const t1 = await taskOf("with the city");
      check("tasks: “yours” is saved, their other change stays", t1 && t1.id === t0.id && t1.priority === "low", J(t1));
      // hand it over
      await on(taskRow("with the city"), "[data-dots]"); await sleep(150); await pick("Hand over");
      await p.until("document.querySelectorAll('.mn .mn-i').length > 4", 5000);
      await shoot("hand_manager");
      await pick("Jordan"); await toastSaid("/is with Jordan/");
      check("tasks: handed over", (await taskOf("with the city")).who === await uidOf("field"));
      // an open sheet whose task goes
      await on(taskRow("with the city"), "[data-dots]"); await sleep(150); await pick("Change the task");
      await p.until("!!document.getElementById('teDesc')", 6000);
      await type("#teDesc", "Ring the inspector first");
      await p.eval("DCR2Demo.engine.delete({ uid: " + J(lead) + " }, 'tasks', { filters: [{ col: 'id', op: 'eq', val: " + t0.id + " }] }); true");
      await p.until("/deleted this task/.test(document.getElementById('esSheetErr').innerText)", 6000);
      await click("#pjSheet .es-x"); await answered("/was not saved/");
      check("tasks: somebody deletes the task under an open sheet: it cannot be saved, and the words are there to copy", await p.eval("/Ring the inspector first/.test(document.querySelector('#dcrModalHost textarea').value)"));
      await click("#dcrMoNo"); await sleep(300);
      // no answer
      await hold("tasks");
      await on(taskRow("Review the change order"), "[data-dots]"); await sleep(150); await pick("Change the task");
      await p.until("/Try again/.test((document.getElementById('teWait') || {}).innerText || '')", 4000);
      check("tasks: the Change sheet with no answer says so within three seconds and offers “Try again”", true);
      await go();
      await p.until("!!document.getElementById('teTitle')", 6000);
      await key("Escape"); await sleep(400);
      check("tasks: … and opens when the answer comes; Esc closes it", await p.eval("document.getElementById('pjSheet').hidden"));
      // delete
      await on(taskRow("Review the change order"), "[data-dots]"); await sleep(150); await pick("Delete the task");
      await answered("/This can't be undone/");
      await click("#dcrMoYes"); await toastSaid("/was deleted/");
      check("tasks: deleted after a question that names it", (await taskOf("Review the change order")) === null);
    }, () => p);

    await attempt("tasks", "a new task that waits, on a phone", async () => {
      await person("field", 375);
      await open(job("side=tasks"), TASKS);
      await click("#tkAddBtn"); await p.until("!!document.getElementById('tkName')", 4000);
      await type("#tkName", "Bring the long ladder");
      await killed(job("side=tasks"), TASKS);
      check("tasks: a new task is typed and the browser kills the page: Open tasks says that it waits, under a dot", await p.eval("/Bring the long ladder/.test(document.getElementById('tkWaits').innerText) && document.querySelector('#pjBar [data-place=tasks]').hasAttribute('data-dot')"));
      await shoot("waits_field", [375]);
      await click("[data-new-on]"); await p.until("!!document.getElementById('tkName')", 4000);
      await sleep(400);
      check("tasks: “Go on with it” brings the words back", await p.eval("document.getElementById('tkName').value === 'Bring the long ladder'"));
      await shoot("new_task_field", [375]);
      await click("#tkGo");
      await p.until("!!(" + taskRow("Bring the long ladder") + ")", 6000);
      check("tasks: created once, and nothing waits any more", await p.eval("DCR2Demo.engine.rows.tasks.filter(t => t.title === 'Bring the long ladder').length === 1 && document.getElementById('tkWaits').innerText === '' && !Object.keys(localStorage).some(k => /newTask/.test(k))"));
      await click(".pt-row [data-tk]"); await toastSaid("/^Done —/");
      check("tasks: a tap on the tick completes it", true);
    }, () => p);

    await attempt("tasks", "what is wrong stands in sight, whatever the size", async () => {
      await person("manager", 1280);
      const INSPECT = "Schedule the framing inspection", bad = {};
      // -> "" when its words are inside the window with nothing over them
      const sight = (sel) => p.eval("(() => { const n = document.querySelector(" + J(sel) + "); if (!n || !n.textContent.trim()) return 'nothing said'; const r = n.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); " +
        "return r.height > 8 && r.top >= 0 && r.bottom <= innerHeight + 1 && n.contains(at) ? '' : JSON.stringify([Math.round(r.top), Math.round(r.bottom), innerHeight, at && (at.id || at.className)]); })()");
      const said = (where, why) => { if (why) bad[where] = why; };
      for (const [w, h] of [[375, 812], [390, 664], [820, 1180], [1180, 820], [1440, 900]]) {
        await p.size(w, h, w < 1200);
        await open(job("side=tasks"), TASKS);
        await click("#tkAddBtn"); await p.until("!!document.getElementById('tkName') && document.querySelectorAll('#tkAssign option').length > 1", 5000);
        await click("#tkGo"); await sleep(200);
        said("new task " + w, await sight(".tk-overlay .tk-msg"));
        if (await p.eval("!!document.getElementById('tkMsg').textContent")) bad["list " + w] = "said on the list behind the form";
        await click("#tkCancel"); await p.until("!document.querySelector('.tk-overlay')", 4000);
        await on(taskRow(INSPECT), "[data-dots]"); await sleep(200); await pick("Change the task");
        await p.until("!!document.getElementById('teTitle')", 6000);
        const title = await p.eval("document.getElementById('teTitle').value");
        await type("#teTitle", ""); await click("#esSave"); await sleep(200);
        said("change " + w, await sight("#esSheetErr"));
        await type("#teTitle", title); await click("#pjSheet .es-x"); await p.until("document.getElementById('pjSheet').hidden", 4000);
      }
      check("tasks: what is wrong in the New task form and in the Change sheet stands in sight at 375, 390 x 664, 820, 1180 x 820 and 1440 px", !Object.keys(bad).length, J(bad));
    }, () => p);

    await attempt("tasks", "an update: a phone's keyboard, a long press on its words, the keyboard alone, the tick", async () => {
      await person("lead", 375);
      await p.call("Page.addScriptToEvaluateOnNewDocument", { source: KEYBOARD });
      const INSPECT = "Schedule the framing inspection";
      await open(job("side=tasks"), TASKS);
      const last = await p.eval("(() => { const all = Array.from(document.querySelectorAll('#pane-tasks .pt-row')).filter(n => n.querySelector('[data-open]')); return all.pop().getAttribute('data-task'); })()");
      const row = "document.querySelector('#pane-tasks .pt-row[data-task=\"" + last + "\"]')";
      await on(row, "[data-open]"); await sleep(200);
      await p.eval("(" + row + ").querySelector('[data-note]').focus(); true"); await p.eval("__kb(336); true"); await sleep(300);
      const send = await p.eval("(() => { const r = (" + row + ").querySelector('[data-send]').getBoundingClientRect(), b = document.activeElement.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(r.bottom), on: document.activeElement.hasAttribute('data-note') }; })()");
      check("tasks: a phone's keyboard comes up under an update: its box and “Send update” stand above it", send.on && send.top >= 0 && send.bottom <= 812 - 336, J(send));
      await p.eval("__kb(0); true"); await p.eval("document.activeElement.blur(); true"); await sleep(200);
      check("tasks: the words of an opened card can be marked; the row around them keeps the press for its menu", await p.eval("getComputedStyle((" + row + ").querySelector('.pt-more')).userSelect === 'text' && getComputedStyle(" + row + ").userSelect === 'none' && Array.from((" + row + ").querySelectorAll('.pt-more *')).every(n => getComputedStyle(n).userSelect !== 'none')"));
      const at = await p.eval("(() => { const r = (" + row + ").querySelector('.pt-more').getBoundingClientRect(); return [r.left + 20, r.top + 8]; })()");
      await p.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at[0], y: at[1] }] }); await sleep(750);
      await p.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(250);
      check("tasks: … a long press on them opens no menu", (await menu()).length === 0, J(await menu()));
      // with the keyboard alone: Enter on "Send update" leaves the focus in the card
      await person("manager", 1280);
      await open(job("side=tasks"), TASKS);
      await on(taskRow(INSPECT), "[data-open]"); await sleep(200);
      const box = "(" + taskRow(INSPECT) + ").querySelector('[data-note]')";
      const write = (words) => p.eval("(() => { const n = " + box + "; n.focus(); n.value = " + J(words) + "; n.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
      await write("Two walls are up");
      await p.eval("(" + taskRow(INSPECT) + ").querySelector('[data-send]').focus(); true"); await key("Enter");
      await p.until("/Saved/.test((" + taskRow(INSPECT) + ").innerText)", 5000); await sleep(500);
      const focus = await p.eval("(() => { const n = document.activeElement; return n === document.body ? 'BODY' : (" + taskRow(INSPECT) + ").contains(n) ? '' : n.outerHTML.slice(0, 80); })()");
      check("tasks: Enter on “Send update”: the keyboard stays in the card", focus === "", focus);
      // ticked off with another update in the box: it goes along as the closing note
      await write("The city wants Friday");
      await on(taskRow(INSPECT), "[data-tk]"); await answered("/Mark this task complete/");
      await shoot("closing_note_manager", [1280]);
      check("tasks: a task ticked off with an unsent update offers it as the closing note", await p.eval("document.querySelector('#dcrModalHost textarea').value === 'The city wants Friday'"));
      await click("#dcrMoYes"); await toastSaid("/went along as the closing note/");
      check("tasks: … it is among the task's updates, and gone from the device", await p.eval("DCR2Demo.engine.rows.task_notes.some(n => n.text === 'The city wants Friday') && !Object.keys(localStorage).some(k => /taskDraft/.test(k))"));
    }, () => p);

    await attempt("tasks", "My Tasks: change, hand over, delete, and the phone's Back", async () => {
      await person("lead", 375);
      await p.until("!!window.DCR2Demo", 9000);
      const t = await p.eval("(() => { const me = DCR2Demo.engine.rows.profiles.find(x => x.role === 'lead').id; const t = DCR2Demo.engine.rows.tasks.find(x => x.assigned_to === me && x.status === 'open' && !x.agent_kind); return { id: t.id, title: t.title }; })()");
      await p.goto(base + "/my-tasks.html?task=" + t.id, 60);
      await p.until("!!document.getElementById('mtChange')", 12000);
      await shoot("mytask_lead", [375, 1280]);
      await click("#mtChange");
      await p.until("!!document.getElementById('teTitle')", 6000);
      await shoot("mytask_change_lead", [375]);
      await p.eval("history.back(); true"); await sleep(500);
      check("tasks: My Tasks: Back closes the Change sheet and leaves the task open", await p.eval("document.getElementById('pjSheet').hidden && document.getElementById('mtDetail').classList.contains('open') && /task=/.test(location.search)"));
      await click("#mtChange"); await p.until("!!document.getElementById('teTitle')", 6000);
      await type("#teTitle", t.title + ", today"); await click("#esSave");
      await toastSaid("/Task saved/");
      await p.until("document.getElementById('mtDTitle').innerText === " + J(t.title + ", today"), 6000);
      check("tasks: My Tasks: the open task shows its new words", true);
      await click("#mtHand"); await p.until("document.querySelectorAll('.mn .mn-i').length > 4", 5000);
      await pick("Avery"); await toastSaid("/is with Avery/");
      check("tasks: My Tasks: handed over", (await taskOf(t.title)).who === await uidOf("admin"));
      await p.eval("history.back(); true"); await sleep(500);
      check("tasks: My Tasks: Back closes the task, not the page", await p.eval("!document.getElementById('mtDetail').classList.contains('open') && /my-tasks/.test(location.pathname)"));
      const mine = await p.eval("(() => { const me = DCR2Demo.engine.rows.profiles.find(x => x.role === 'lead').id; const t = DCR2Demo.engine.rows.tasks.find(x => x.assigned_to === me && x.status === 'open'); return t ? { id: t.id, title: t.title } : null; })()");
      if (mine) {
        await click('#mtList [data-open="' + mine.id + '"]'); await p.until("!!document.getElementById('mtDel')", 4000);
        await click("#mtDel"); await answered("/This can't be undone/"); await click("#dcrMoYes"); await toastSaid("/was deleted/"); await sleep(500);
        check("tasks: My Tasks: deleted: the list is back", (await taskOf(mine.title)) === null && await p.eval("!document.getElementById('mtDetail').classList.contains('open')"));
      }
    }, () => p);

    await attempt("tasks", "My Tasks: a task they made that somebody else has", async () => {
      await person("field", 375);
      await p.until("!!window.DCR2Demo", 9000);
      const [me, other] = [await uidOf("field"), await uidOf("lead")];
      const id = await p.eval("(() => { DCR2Demo.engine.insert({ uid: " + J(me) + " }, 'tasks', [{ title: 'Order the straps', project_id: " + PID + ", assigned_to: " + J(me) + " }]); return DCR2Demo.engine.rows.tasks.find(t => t.title === 'Order the straps').id; })()");
      const own = async () => { await p.goto(base + "/my-tasks.html?task=" + id, 60); await p.until("!!document.getElementById('mtText')", 12000); return p.eval("({ box: !!document.getElementById('mtSend'), done: !!document.getElementById('mtDoneBtn'), complete: !!document.getElementById('mtComplete'), line: (document.getElementById('mtOther') || { innerText: '' }).innerText })"); };
      const mine = await own();
      // an update that waits knows its project
      await type("#mtText", "Ten bundles"); await sleep(700);
      const kept = await p.eval("JSON.parse(localStorage.getItem('dcr2:taskDraft:' + " + J(me) + " + ':" + id + "') || 'null')");
      check("tasks: My Tasks: an update that is not sent is kept with its project", !!kept && kept.t === "Ten bundles" && kept.p === PID, J(kept));
      await p.eval("DCR2Demo.remoteEdit('tasks', " + id + ", { assigned_to: " + J(other) + " }, 'admin'); true");
      const theirs = await own();
      check("tasks: My Tasks: their own task offers “Mark complete”; one they made that somebody else has takes updates only, and says why", mine.box && mine.done && mine.complete && !mine.line && theirs.box && !theirs.done && !theirs.complete && /has this task: take it back to finish it/.test(theirs.line), J([mine, theirs]));
      await shoot("mytask_other_field", [375]);
    }, () => p);

    /* ── the header ───────────────────────────────────────────────────── */
    await attempt("head", "the header on a desk", async () => {
      await person("admin", 1280);
      await open(job(), "document.getElementById('pjStatusSel') && document.getElementById('pjStatusSel').value !== ''");
      const was = await p.eval("document.getElementById('pjStatusSel').value");
      const want = was === "completed" ? "in_progress" : "completed";
      const status = (v) => p.eval("(() => { const n = document.getElementById('pjStatusSel'); n.value = " + J(v) + "; n.dispatchEvent(new Event('change')); return true; })()");
      const at = () => p.eval("document.getElementById('pjStatusSel').value");
      await status(want);
      await toastSaid("/Status changed to/");
      await p.eval("Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Undo').click(); true");
      await p.until("document.getElementById('pjStatusSel').value === " + J(was), 5000);
      check("head: a status change says so with Undo, and Undo takes it back", true);
      const other = (patch) => p.eval("DCR2Demo.remoteEdit('projects', " + PID + ", " + J(patch) + ", 'manager'); true");
      await other({ client_phone: "(805) 555-0142 / 805-555-0177 fax", client_email: "client@example.com", tags: ["ADU", "Framing", "Siding", "Rush", "Decks"], status_note: "Waits for the permit" });
      await p.until("document.querySelectorAll('#pjClient a').length > 2", 6000);
      await shoot("header_admin", [820, 1280, 1600]);
      const client = await p.eval("({ line: document.getElementById('pjClient').innerText, hrefs: Array.from(document.querySelectorAll('#pjClient a')).map(a => a.getAttribute('href')), map: (document.querySelector('#pjSub a') || {}).href || '' })");
      check("head: the client's line calls, texts and mails; the address opens Google Maps", client.hrefs.some((h) => /^tel:/.test(h)) && client.hrefs.some((h) => /^sms:/.test(h)) && client.hrefs.some((h) => /^mailto:/.test(h)) && /google\.com\/maps/.test(client.map), J(client));
      check("head: Call, Directions and Add photo are a phone's", await p.eval("['pjCall','pjWay','pjPhoto'].every(i => getComputedStyle(document.getElementById(i)).display === 'none')"));
      await click("#pjMore"); await sleep(120);
      const lines = await menu();
      check("head: “⋯” copies, refreshes, leads to the day report and the picture; nothing that is a later step", ["Copy the full name", "Refresh", "Day report", "Change the picture…", "New project…", "Keys"].every((l) => lines.includes(l)) && !lines.some((l) => /Delete|Houzz/.test(l)), J(lines));
      await shoot("more_admin", [1280]);
      await key("Escape"); await sleep(200);
      check("head: Esc closes the menu, the keyboard is on “⋯”", !(await p.eval("!!document.querySelector('.mn')")) && await p.eval("document.activeElement.id === 'pjMore'"));
      await p.eval("document.activeElement.blur(); true");
      await key("?"); await sleep(150);
      check("head: “?” lists the keys", /Save now/i.test(await p.eval("(document.querySelector('.mn') || {}).innerText || ''")), J(await menu()));
      await shoot("keys_admin", [1280]);
      await key("Escape"); await sleep(200);
      await key("g"); await key("3"); await sleep(300);
      check("head: G then 3 opens the third tab", (await state()).tab === "takeoffs", J(await state()));
      await click("#pjMore"); await sleep(120); await pick("Refresh");
      await toastSaid("/Read again/", 8000);
      check("head: Refresh reads everything again and says so", true);
      // … once what is on the screen was read, not before
      await open(job("side=tasks"), TASKS);
      await hold("tasks");
      await click("#pjMore"); await sleep(120); await pick("Refresh"); await sleep(1200);
      const early = await p.eval("Array.from(document.querySelectorAll('#dcr2Toasts .dcr2-toast')).some(n => /Read again/.test(n.innerText))");
      await go(); await toastSaid("/Read again/", 8000);
      check("head: … “Read again.” comes when the open section was read, not while it still waits", !early);
      await open(job(), "document.getElementById('pjStatusSel') && document.getElementById('pjStatusSel').value !== ''");
      // two pick a status at the same moment: theirs is there before this page heard of it
      const race = (patch, v) => p.eval("(() => { const n = document.getElementById('pjStatusSel'); n.value = " + J(v) + "; DCR2Demo.remoteEdit('projects', " + PID + ", " + J(patch) + ", 'manager'); n.dispatchEvent(new Event('change')); return true; })()");
      const db = (col) => p.eval("DCR2Demo.engine.rows.projects.find(x => x.id === " + PID + ")." + col);
      await race({ status: "on_hold" }, "approved");
      await p.until("/changed the status to On hold/.test((document.getElementById('dcrModalHost') || {}).innerText || '')", 6000);
      await shoot("theirs_or_yours_admin", [1280]);
      await click("#dcrMoNo"); await sleep(300);
      check("head: two status changes at once: it asks; “Keep theirs” keeps theirs", (await db("status")) === "on_hold" && (await at()) === "on_hold");
      await race({ status: "sent" }, "approved");
      await p.until("(document.getElementById('dcrModalHost') || { classList: { contains() { return false; } } }).classList.contains('open')", 6000);
      await click("#dcrMoYes");
      await p.until("DCR2Demo.engine.rows.projects.find(x => x.id === " + PID + ").status === 'approved'", 6000);
      check("head: “Use mine” puts mine on their version", (await at()) === "approved");
      await sleep(600);
      await race({ client_name: "Alex Kim" }, "in_progress");
      await p.until("DCR2Demo.engine.rows.projects.find(x => x.id === " + PID + ").status === 'in_progress'", 6000);
      check("head: somebody changed another field at that moment: the status goes through, theirs stays", (await db("client_name")) === "Alex Kim");
      // the picture: a paste with the keyboard on it
      await sleep(500);
      const before = await db("thumbnail_file_id");
      await p.eval("(async () => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30); const b = await new Promise((r) => c.toBlob(r, 'image/png')); " +
        "const dt = new DataTransfer(); dt.items.add(new File([b], 'p.png', { type: 'image/png' })); document.getElementById('pjThumb').focus(); document.getElementById('pjThumb').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return true; })()");
      await p.until("DCR2Demo.engine.rows.projects.find(x => x.id === " + PID + ").thumbnail_file_id !== " + before, 9000);
      check("head: a picture pasted on the thumbnail becomes the project's", true);
      // deleted meanwhile, with a note typed
      await sleep(500);
      await key("g"); await key("a");
      await p.until("!!document.getElementById('lgText')", 6000);
      await type("#lgText", "Call the inspector about $1,200");
      await other({ deleted_at: "2026-12-26T18:00:00Z" });
      await p.until("/no longer here/.test((document.getElementById('dcrModalHost') || {}).innerText || '')", 6000);
      check("head: deleted meanwhile: said once, with the words typed to copy", /Call the inspector/.test(await p.eval("document.querySelector('#dcrModalHost textarea').value")));
      await shoot("gone_admin", [1280]);
    }, () => p);

    await attempt("head", "the header on a phone", async () => {
      await person("field", 375);
      await open(job(), "!!document.querySelector('#pjStatus').textContent");
      await p.eval("DCR2Demo.remoteEdit('projects', " + PID + ", { client_phone: '(805) 555-0142, (805) 555-0177', client_name: 'Alex Kim', status_note: 'Quoted $12,400 to the client' }, 'manager'); true");
      await p.until("!document.getElementById('pjCall').hidden", 6000);
      check("head: an amount in the status note is not shown to who does not see prices", !/12,400/.test(await p.eval("document.body.innerText")) && /amount hidden/.test(await p.eval("document.getElementById('pjStatusNote').textContent")));
      await shoot("header_field", [375]);
      const b = await p.eval("['pjCall','pjWay','pjPhoto'].map(i => { const n = document.getElementById(i), r = n.getBoundingClientRect(); return { i, t: n.textContent, h: Math.round(r.height), top: Math.round(r.top), href: n.getAttribute('href') || '' }; })");
      check("head: a phone has Call, Directions and Add photo in one row of 44 px", b.every((x) => x.h >= 44 && x.top === b[0].top) && /^tel:/.test(b[0].href) && /google\.com\/maps\/dir/.test(b[1].href), J(b));
      await click("#pjMoved button");
      check("head: the tabs begin on the first screen's upper half", await p.eval("document.getElementById('pjTabs').getBoundingClientRect().top < 406"), await p.eval("document.getElementById('pjTabs').getBoundingClientRect().top"));
      await click("#pjMore"); await sleep(150);
      const lines = await menu();
      check("head: the rest is behind “⋯”; what a field hand may not do is not there", ["Copy the address", "Progress chart", "Day report", "Refresh"].every((l) => lines.includes(l)) && !lines.some((l) => /picture|New project|Keys/.test(l)), J(lines));
      await shoot("more_field", [375]);
      check("head: “⋯” texts both of the client's numbers", lines.filter((l) => /^Text Alex Kim/.test(l)).length === 2, J(lines));
      await key("Escape"); await sleep(200);
      await click("#pjCall"); await sleep(150);
      check("head: Call with two numbers asks which one", (await menu()).length === 2 && await p.eval("Array.from(document.querySelectorAll('.mn a')).every(a => /^tel:/.test(a.getAttribute('href')))"), J(await menu()));
      await key("Escape"); await sleep(200);
      await click("#pjMore"); await sleep(150);
      await pick("Jump to another project"); await sleep(250);
      await p.until("!!document.querySelector('.mn-find')", 3000);
      check("head: another project is found by typing", (await menu()).length > 1);
      await shoot("jump_field", [375]);
      await p.goto(base + "/project.html?id=999999&side=activity", 60);
      await p.until("/not found/i.test(document.getElementById('pjTitle').textContent)", 9000);
      await sleep(500);
      check("head: a project that is not there: it says so, and offers nothing to add to it", await p.eval("document.getElementById('pjSide').hidden && !document.querySelector('.pj').inert && ['pjPhoto', 'pjBar', 'pjMore', 'pjSides'].every(i => document.getElementById(i).offsetParent === null && document.getElementById(i).getBoundingClientRect().height === 0)"),
        await p.eval("document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300)"));
    }, () => p);

    /* ── every old address, for each role ─────────────────────────────── */
    // [old words, the tab, the address it becomes, for the ones who do not see money: the tab, the section over it]
    const OLD = [
      ["", "overview", ""], ["tab=estimate", "estimates", "tab=estimates"], ["tab=takeoffs", "takeoffs", "tab=takeoffs"], ["tab=log", "overview", "side=activity", "", "activity"],
      ["tab=journal", "journal", "tab=journal"], ["tab=mailing", "email", "tab=email"], ["tab=files&folder=photos", "files", "folder=photos&tab=files"],
      ["tab=tasks", "overview", "side=tasks", "", "tasks"], ["tab=files&side=tasks", "files", "tab=files&side=tasks", "", "tasks"], ["tab=expenses", "money", "tab=money&part=costs", "overview"], ["tab=payments", "money", "tab=money", "overview"],
      ["tab=nothing", "overview", ""],
    ];
    for (const who of ["admin", "accountant", "manager", "lead", "field", "viewer"]) {
      await attempt("links", who + ": every old address", async () => {
        await person(who, 375);
        const sees = who === "admin" || who === "accountant";
        line.calls.length = 0;
        const wrong = [];
        for (const [q, tab, now, otherwise, side] of OLD) {
          await open(job(q));
          await sleep(150);
          const s = await state();
          const want = otherwise && !sees ? otherwise : tab;
          const addr = "?id=" + PID + (want === tab && now ? "&" + now : "");
          if (s.tab !== want || s.q !== addr || s.side !== (side || "")) wrong.push("?" + q + " -> " + s.tab + " + " + s.side + " " + s.q + " (wanted " + want + " + " + (side || "") + " " + addr + ")");
          if (otherwise && !sees) {
            const why = await p.until("Array.from(document.querySelectorAll('.pj-notice, #pjNotice')).map(n => n.innerText).join(' ')", 3000).catch(() => "");
            if (!/Sees financials/.test(why)) wrong.push("?" + q + ": no reason given (" + why + ")");
          }
        }
        check(who + ": every old address opens its tab and becomes the new one" + (sees ? "" : "; the money links open the Overview and say why"), wrong.length === 0, wrong.join("; "));
        const row = (await state()).tabs;
        check(who + ": the tabs of this person", J(row) === J(ALL.filter((t) => sees || (t !== "Money" && t !== "Invoices"))), J(row));
        const money = line.calls.filter((f) => MONEY_CODE.test(f));
        check(who + ": money code " + (sees ? "is fetched when Money is opened" : "is never fetched"), sees ? money.length > 0 : money.length === 0, money.join(", "));
        if (!sees) {
          const shown = [];
          for (const q of ["", "tab=estimates", "tab=takeoffs", "side=activity", "side=tasks", "tab=journal", "tab=email"]) {
            await open(job(q), DRAWN); await sleep(500);
            const m = await p.eval("(document.body.innerText.match(/.{0,30}\\$\\s?\\d[\\d,.]*/) || [''])[0]");
            if (m) shown.push("?" + q + ": " + m);
          }
          check(who + ": not one amount on any tab", shown.length === 0, shown.join("; "));
        }
        if (who === "field") await shoot("overview_field", [375]);
      }, () => p);
    }

    /* ── the phone's Back ─────────────────────────────────────────────── */
    await attempt("back", "the phone's Back over the estimate editor's sheet", async () => {
      await person("estimator", 375);
      await open("dashboard.html".replace("dashboard.html", job()));
      await open(job("tab=estimates"), "!!document.querySelector('#pane-estimates.es-editor .es-card')");
      const isOpen = "!!document.querySelector('#esSheet:not([hidden]) .es-sheet-card')";
      const item = () => p.eval("(() => { const r = document.querySelector('#pane-estimates tr[data-act=item]'); r.scrollIntoView(); r.click(); return true; })()");
      const back = async () => { await p.eval("history.back(); true"); await sleep(350); };
      await item();
      await p.until(isOpen, 5000);
      await shoot("sheet_estimator", [375, 1280]);
      const seen = await p.eval("(() => { const b = document.getElementById('esSave').getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.height >= 43.5; })()");
      check("back: a sheet is the whole screen with Save in view", seen);
      await back();
      check("back: Back closes the sheet, and the page stays on Estimates", !(await p.eval(isOpen)) && /tab=estimates/.test(await p.eval("location.search")));
      await item();
      await p.until(isOpen, 5000);
      await p.eval("(() => { const n = document.querySelector('#esSheet textarea, #esSheet input:not([disabled])'); n.value += ' x'; n.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
      await back();
      const asked = await p.until("(() => { const h = document.getElementById('dcrModalHost'); return h && h.classList.contains('open') && /Save changes/.test(h.innerText); })()", 4000);
      check("back: over typed words it asks “Save changes?” and the sheet is still there", asked && await p.eval(isOpen));
      await p.eval("Array.from(document.querySelectorAll('#dcrModalHost button')).find(b => /Cancel/.test(b.textContent)).click(); true");
      await sleep(300);
      check("back: Cancel leaves the sheet open", await p.eval(isOpen));
      await back();
      await p.until("(() => { const h = document.getElementById('dcrModalHost'); return h && h.classList.contains('open'); })()", 4000);
      await click("#dcrMoAlt");
      await p.until("!(" + isOpen + ")", 4000);
      await sleep(300);
      check("back: Don't save closes it; the page is still the project's", /project\.html/.test(await p.eval("location.pathname")));
      // a live change draws the list anew while a question asked from one of its rows is open
      await p.eval(`(() => { const box = document.createElement("div"); box.id = "wkBox"; document.getElementById("pjPanes").appendChild(box);
        const draw = () => { box.innerHTML = '<button data-act="wk" data-id="1">one</button><button data-act="wk" data-id="2">two</button>'; };
        draw(); box.lastChild.focus();
        window.wkAsk = import("./js/common2.js").then((m) => { const a = m.confirm("Remove it?"); draw(); return a; }); return true; })()`);
      await p.until("(() => { const h = document.getElementById('dcrModalHost'); return h && h.classList.contains('open'); })()", 4000);
      await key("Escape");
      check("back: after a question the keyboard is on its button again, though the list was drawn anew", (await p.eval("window.wkAsk")) === false &&
        (await p.eval("(document.activeElement.dataset || {}).id")) === "2");
      await p.eval("document.getElementById('wkBox').remove(); true");
      // a reload with a sheet open: the page comes without the sheet, and one Back leaves the page's step as it was
      await item();
      await p.until(isOpen, 5000);
      await p.call("Page.reload");
      await sleep(400);
      await p.until(READY + " && !!document.querySelector('#pane-estimates .es-card')", 12000);
      const depth = await p.eval("history.length");
      await item();
      await p.until(isOpen, 5000);
      await back();
      check("back: after a reload with a sheet open the sheet opens and closes as before", !(await p.eval(isOpen)) && /project\.html/.test(await p.eval("location.pathname")), depth);
      await back();
      await p.until("true", 500);
      check("back: the next Back leaves this address", !/tab=estimates/.test(await p.eval("location.search")) || !/project/.test(await p.eval("location.pathname")), await p.eval("location.href"));
    }, () => p);

    /* ── the line ─────────────────────────────────────────────────────── */
    await attempt("line", "a page load is one version, whole, on a bad line", async () => {
      line.version = 13;
      await person("admin", 375);
      await p.until("navigator.serviceWorker.ready.then(() => !!navigator.serviceWorker.controller)", 60000);
      await open(job());
      const versions = "({ html: document.body.dataset.v, js: Array.from(new Set((window.__files || []).map(f => f.split(' ')[0]))), n: (window.__files || []).length })";
      let v = await p.eval(versions);
      check("line: the page is version 13, whole", v.html === "13" && J(v.js) === J(["13"]) && v.n > 20, J(v));
      const load = async (how, path) => {
        line.n.clear();
        line.line = how;
        const t = Date.now();
        p.call("Page.navigate", { url: base + "/" + (path || job("x=" + t)) }).catch(() => {});
        await sleep(300);
        await p.until(READY, 25000);
        const ms = Date.now() - t;
        const got = await p.eval(versions);
        line.reset();
        return Object.assign({ ms }, got);
      };
      const never = () => "never";
      v = await load(never);
      check("line: no request answered: the kept page opens in seconds, whole", v.html === "13" && J(v.js) === J(["13"]) && v.ms < 7000, J(v));
      let i = 0;
      v = await load(() => (i++ % 2 ? "ok" : "never"));
      check("line: every second request unanswered: one version, whole", J(v.js) === J([v.html]) && v.ms < 9000, J(v));
      // a publish: on a good line the new version at once; on the bad one old or new, never both
      line.version = 14;
      const seen = [];
      for (const start of [0, 1, 2]) {
        let k = start;
        v = await load((path) => (/^(sw\.js|project\.html)$/.test(path) ? "ok" : (k++ % 3 === 0 ? "never" : "ok")));
        seen.push(v);
        check("line: just after a publish, requests unanswered (" + (start + 1) + "): one version, whole", J(v.js) === J([v.html]) && ["13", "14"].includes(v.html) && v.ms < 12000, J(v));
        if (v.html === "14") break;
      }
      v = await load(null);
      check("line: on a good line the published version is there at once", v.html === "14" && J(v.js) === J(["14"]), J(v));
      // a tab's code that does not come, and its data
      await p.until("caches.keys().then(k => k.includes('dcr-portal2-v14'))", 60000);
      await sleep(1500);
      line.version = 15;
      await open(job());
      line.line = (path) => (/project-money\.js$/.test(path) ? "never" : "ok");
      await click(".pj-tab[data-tab=money]");
      await p.until("/signal is weak/.test(document.getElementById('pane-money').innerText)", 6000);
      check("line: a tab whose code does not come says so after 2.5 seconds, with “Try again”", await p.eval("!!document.querySelector('#pane-money .pj-slow button')"));
      await shoot("weak_tab_admin", [375]);
    }, () => p);

    await attempt("line", "a tab whose data does not come", async () => {
      await person("lead", 375);
      await open(job());
      await p.eval("sessionStorage.setItem('pp1-hold', 'activity'); true");
      await click("#pjBar [data-place=activity]");
      await p.until("/signal is weak/.test(document.getElementById('pane-activity').innerText)", 7000);
      check("line: a tab whose data does not come says so, with “Try again”", await p.eval("!!document.querySelector('#pane-activity .pj-slow button')"));
      await p.eval("sessionStorage.removeItem('pp1-hold'); document.querySelector('#pane-activity .pj-slow button').click(); true");
      await p.until("document.querySelectorAll('#pane-activity .pj-log').length > 0 && !document.querySelector('#pane-activity .pj-slow')", 7000);
      check("line: “Try again” brings it, and the line goes", true);
    }, () => p);

    /* ── what is kept on the phone, and whose it is ───────────────────── */
    await attempt("auth", "words kept on a phone that changes hands", async () => {
      await person("field", 375);
      await open(job());
      const uid = await p.eval("JSON.parse(localStorage.getItem('dcr2-auth-profile')).id");
      // (a task they have: words for one that is gone would be shown to copy first, and nothing is asked over that box)
      await p.until("!!window.DCR2Demo", 9000);
      const key1 = "dcr2:taskDraft:" + uid + ":" + await p.eval("DCR2Demo.engine.rows.tasks.find(t => t.assigned_to === " + J(uid) + " && t.status !== 'done').id");
      const has = (k) => p.eval("localStorage.getItem(" + J(k) + ") !== null");
      const type = () => p.eval("localStorage.setItem(" + J(key1) + ", JSON.stringify({ t: 'Two joists short', at: Date.now() })); localStorage.setItem('dcr2JrnDraft:" + uid + ":268', '{}'); true");
      await type();
      await open(job());
      await click("#logoutBtn");
      await p.until("/Not sent yet: an update of a task/.test((document.getElementById('dcrModalHost') || {}).innerText || '')", 4000);
      await shoot("signout_field", [375]);
      await click("#dcrMoNo");
      await sleep(400);
      check("auth: signing out names what is not sent first; “Stay here” changes nothing", /project\.html/.test(await p.eval("location.pathname")) && await has(key1));
      await click("#logoutBtn");
      await p.until("(document.getElementById('dcrModalHost') || { classList: { contains() { return false; } } }).classList.contains('open')", 4000);
      await click("#dcrMoYes");
      await p.until("/index\\.html/.test(location.pathname)", 9000);
      check("auth: “Sign out” removes the words; the journal's queue waits", !(await has(key1)) && await has("dcr2JrnDraft:" + uid + ":268"));
      // another person signs in after a sign-in that ended by itself
      await type();
      await p.eval("localStorage.setItem('dcr2:keptFor', JSON.stringify({ id: " + J(uid) + ", ended: Date.now() })); true");
      await p.until("!document.getElementById('loginFields').disabled", 5000);
      await p.eval("document.getElementById('email').value='lead@demo.test';document.getElementById('password').value='demo-password-1';document.getElementById('loginForm').requestSubmit();true");
      await p.until("!/index\\.html/.test(location.pathname)", 10000);
      check("auth: another person signs in: the words of the first are gone, their journal waits", !(await has(key1)) && await has("dcr2JrnDraft:" + uid + ":268"));
    }, () => p);

    /* ── a phone's keyboard, the thumb, the arrows of an installed app ─── */
    await attempt("hand", "the phone's keyboard over a menu and a form", async () => {
      await person("lead", 375);
      await p.call("Page.addScriptToEvaluateOnNewDocument", { source: KEYBOARD });
      const at = (sel) => p.eval("(() => { const n = document.querySelector(" + J(sel) + "); if (!n) return null; const r = n.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; })()");
      const keyboard = async (px) => { await p.eval("__kb(" + px + "); true"); await sleep(150); };
      const seen = 812 - 336;
      await open(job("side=tasks"), TASKS);
      await on(taskRow("Schedule the framing inspection"), "[data-dots]"); await sleep(150);
      await pick("Hand over"); await p.until("!!document.querySelector('.mn-find') && document.querySelectorAll('.mn-list .mn-i').length > 3", 4000);
      await p.eval("document.querySelector('.mn-find').focus(); true"); await keyboard(336);
      const full = [await at(".mn"), await at(".mn-find")];
      await type(".mn-find", "mor"); await sleep(200);
      const few = [await at(".mn"), await at(".mn-find"), await at(".mn-list .mn-i")];
      check("hand: a menu with a box stands on the keyboard, and does not jump while a name is typed", full[0].bottom <= seen + 1 && full[1].top >= 0 && full[1].h >= 44 && few[1].top === full[1].top && few[2].bottom <= seen, J([full, few]));
      await shoot("menu_keyboard_lead", [375]);
      await keyboard(0); await key("Escape"); await sleep(250);
      await click("#tkAddBtn"); await p.until("!!document.getElementById('tkGo')", 4000);
      await p.eval("document.getElementById('tkName').focus(); true"); await keyboard(336);
      const form = [await at(".tk-overlay"), await at("#tkName"), await at("#tkGo")];
      check("hand: the New task form keeps its button above the keyboard", form[0].bottom <= seen + 1 && form[1].top >= 0 && form[2].bottom <= seen + 1, J(form));
      await keyboard(0);
      const little = await small(".tk-overlay button, .tk-overlay input, .tk-overlay select, .tk-overlay textarea");
      check("hand: every target of the form is 44 px", little.length === 0, little.join("\n"));
      await type("#tkName", "Order hangers"); await p.eval("document.getElementById('tkAssign').value = '-'; true");
      await p.eval("document.getElementById('tkName').focus(); true"); await key("Enter", 2);
      await p.until("!document.querySelector('.tk-overlay')", 6000);
      check("hand: Ctrl+Enter creates the task, once", await p.eval("DCR2Demo.engine.rows.tasks.filter(t => t.title === 'Order hangers').length === 1"));
    }, () => p);

    await attempt("hand", "a message with Undo, a long press, a dialog that is none", async () => {
      await person("lead", 375);
      await open(job("side=activity"), LOGS);
      await on(logRow("Study drawings"), "[data-tick]"); await toastSaid("/Ticked off/"); await sleep(400);
      const lie = await p.eval("(() => { const t = Array.from(document.querySelectorAll('#dcr2Toasts .dcr2-toast')).pop().getBoundingClientRect(), b = document.getElementById('lgBox').getBoundingClientRect(); return { toast: Math.round(t.bottom), box: Math.round(b.top) }; })()");
      check("hand: the message with Undo stands over Activity's writing row, not on it", lie.toast <= lie.box + 1, J(lie));
      await shoot("undo_over_box_lead", [375]);
      check("hand: a long press on a row marks no words; the words in its boxes can be marked", await p.eval("getComputedStyle(document.querySelector('#pane-activity .pj-log')).userSelect === 'none'"));
      check("hand: over the whole phone the section is a dialog that leaves the bar in use", await p.eval("document.getElementById('pjSide').getAttribute('role') === 'dialog' && !document.getElementById('pjSide').hasAttribute('aria-modal')"));
      await open(job("side=tasks"), TASKS);
      await on(taskRow("Schedule the framing inspection"), "[data-open]"); await sleep(150);
      check("hand: … and in a task's own box too", await p.eval("getComputedStyle(document.querySelector('#pane-tasks .pt-row')).userSelect === 'none' && getComputedStyle(document.querySelector('[data-note]')).userSelect !== 'none'"));
      await open(job("tab=journal"), "document.querySelectorAll('#pane-journal .pj-jrn .pj-tag').length > 0");
      const tags = await p.eval("Array.from(document.querySelectorAll('#pane-journal .pj-jrn .pj-tag')).map(n => Math.round(n.getBoundingClientRect().height))");
      check("hand: the journal's words in a frame are as high as words, not as buttons", tags.every((x) => x < 34), J(tags));
      await open(job("side=tasks"), TASKS);
      await p.size(820, 900, true); await sleep(300);
      check("hand: beside a tablet's page it is one", await p.eval("(() => { const n = document.getElementById('pjSide'); return n.hidden || n.getAttribute('aria-modal') === 'true'; })()"));
      await open(job());
      const jump = await p.eval("(() => { const r = document.getElementById('pjJump').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), wide: document.documentElement.scrollWidth - innerWidth }; })()");
      check("hand: a tablet's list of projects is wide enough to read, and 44 px", (jump.w === 0 || jump.w >= 180) && (jump.w === 0 || jump.h >= 44) && jump.wide < 1, J(jump));
      // a window made narrower while somebody types: the keyboard stays in the box
      await person("manager", 1600);
      await open(job("side=activity"), LOGS);
      await p.eval("document.getElementById('lgText').focus(); true"); await type("#lgText", "Half a");
      await p.size(1280, 900, false); await sleep(400);
      const kept = await p.eval("({ on: document.activeElement.id, hidden: document.getElementById('pjSide').hidden, v: document.getElementById('lgText').value })");
      check("hand: a window made narrower: the words stay, and the keyboard with them where the section stays", kept.v === "Half a" && (kept.hidden || kept.on === "lgText"), J(kept));
    }, () => p);

    await attempt("hand", "the installed app's arrows", async () => {
      await person("manager", 1280);
      await p.call("Page.addScriptToEvaluateOnNewDocument", { source: "(() => { const m = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode/.test(q) ? { matches: /standalone/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : m(q)); })();" });
      await open(job(), "!!document.querySelector('#pane-overview .pj-card, #pane-overview .pj-f')");
      const fwd = () => p.eval("(() => { const b = document.querySelector('[data-nav=fwd]'); return b ? !b.disabled : null; })()");
      check("hand: the installed app has its own arrows; nothing is ahead", (await fwd()) === false, J(await fwd()));
      await click(".pj-sidebtn[data-side=activity]"); await p.until(LOGS, 6000);
      await key("Escape"); await sleep(400);
      check("hand: a section that was closed is nothing to go forward to", (await state()).side === "" && (await fwd()) === false, J(await fwd()));
    }, () => p);

    /* ── room: a keyboard, a clock, a sheet of paper ──────────────────── */
    const rect = (sel) => p.eval("(() => { const n = document.querySelector(" + J(sel) + "); if (!n) return null; const r = n.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) }; })()");
    const keys = async (px) => { await p.eval("__kb(" + px + "); true"); await sleep(200); };
    await attempt("room", "the New task form and the message with Undo, over a keyboard", async () => {
      await person("lead", 375);
      await p.call("Page.addScriptToEvaluateOnNewDocument", { source: KEYBOARD });
      await open(job("side=tasks"), TASKS);
      await on(taskRow("Schedule the framing inspection"), "[data-tk]"); await toastSaid("/Schedule the framing/");
      const undo = await p.eval("(() => { const t = Array.from(document.querySelectorAll('.dcr2-toast.has-act')).pop(), r = t.querySelector('.dcr2-toast-act').getBoundingClientRect(); const c = t.cloneNode(true); c.style.cssText = 'position:fixed; width:max-content;'; document.body.appendChild(c); const own = Math.round(c.querySelector('.dcr2-toast-act').getBoundingClientRect().width); c.remove(); return { w: Math.round(r.width), own: own, h: Math.round(r.height), lines: Math.round(t.getBoundingClientRect().height) }; })()");
      check("room: Undo keeps its whole width beside words of two lines, and 44 px", undo.w === undo.own && undo.w >= 44 && undo.h >= 44, J(undo));
      await click("#tkAddBtn"); await p.until("document.querySelectorAll('#tkAssign option').length > 2", 6000);
      await p.eval("document.getElementById('tkName').focus(); true"); await keys(336);
      const s = { toast: await rect(".dcr2-toast.has-act"), go: await rect("#tkGo"), hit: await p.eval("(() => { const r = document.getElementById('tkGo').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width * .8, r.top + r.height / 2).id; })()") };
      check("room: the message with Undo stands over the form's buttons while the keyboard is open, not on them", !!s.toast && s.toast.bottom <= s.go.top && s.hit === "tkGo", J(s));
      await shoot("newtask_undo_keyboard_lead", [375]);
      await keys(0); await click("#tkCancel"); await sleep(250);
      for (const [w, h, kb] of [[1180, 820, 400], [1024, 768, 398], [844, 390, 200]]) {
        await p.size(w, h, true);
        await open(job("side=tasks"), TASKS);
        await click("#tkAddBtn"); await p.until("document.querySelectorAll('#tkAssign option').length > 2", 6000);
        await keys(kb);
        const seen = h - kb, at = { title: await rect("#tkTitle"), go: await rect("#tkGo"), box: await rect(".tk-overlay") };
        if (kb > 390) check("room: New task at " + w + " x " + h + " over a keyboard: its title and its buttons are both in view", at.title.top >= 0 && at.go.bottom <= seen && at.box.bottom <= seen + 1, J(at));
        else {
          await p.eval("document.querySelector('.tk-overlay').scrollTop = 9999; true"); await sleep(100);
          const end = await rect("#tkGo");
          await click("#tkGo"); await sleep(200);
          const line = await rect("#tkSay");
          check("room: New task on a phone on its side: the whole form scrolls, from its title to its buttons, and says in view what is missing", at.title.top >= 0 && end.bottom <= seen && line.h > 10 && line.bottom <= seen + 1 && line.top >= 0, J([at, end, line]));
        }
        await p.shot("pp1_newtask_keyboard_" + w + ".png");
        await keys(0);
      }
    }, () => p);

    await attempt("room", "the question at a tick, and a tablet's menu, over a keyboard", async () => {
      await person("lead", 375);
      await p.call("Page.addScriptToEvaluateOnNewDocument", { source: KEYBOARD });
      await p.size(375, 667, true);
      await open(job("side=tasks"), TASKS);
      const id = (await taskOf("Schedule the framing inspection")).id;
      await on(taskRow("Schedule the framing inspection"), "[data-open]"); await sleep(150);
      await type("[data-note='" + id + "']", "Called the inspector");
      await on(taskRow("Schedule the framing inspection"), "[data-tk]"); await p.until("!!document.querySelector('.dcr-mo.open textarea')", 4000);
      await sleep(150); await keys(260);
      const m = { box: await p.eval("getComputedStyle(document.querySelector('.dcr-mo textarea')).fontSize"), yes: await rect("#dcrMoYes"), no: await rect("#dcrMoNo"),
        mark: await p.eval("(() => { const n = document.querySelector('.dcr-mo textarea'); return [n.selectionStart, n.selectionEnd, n.value.length, document.activeElement === n]; })()") };
      check("room: the question at a tick: 16 px words, 44 px buttons, both over the keyboard", m.box === "16px" && m.yes.h >= 44 && m.no.h >= 44 && m.yes.bottom <= 667 - 260, J(m));
      check("room: … and the first letter goes on at the end of the update, not over it", J(m.mark) === J([20, 20, 20, true]), J(m.mark));
      await shoot("closing_keyboard_lead", [375]);
      await keys(0); await click("#dcrMoNo"); await sleep(200);
      check("room: … the dialog leaves nothing behind", (await p.eval("document.getElementById('dcrModalHost').style.bottom")) === "");
      await p.size(1180, 820, true);
      await open(job("side=tasks"), TASKS);
      await on(taskRow("Schedule the framing inspection"), "[data-dots]"); await sleep(150);
      await pick("Hand over"); await p.until("!!document.querySelector('.mn-find') && document.querySelectorAll('.mn-list .mn-i').length > 3", 4000);
      await keys(400);
      const mn = { menu: await rect(".mn"), find: await rect(".mn-find"), touch: await p.eval("matchMedia('(pointer: coarse)').matches") };
      check("room: a tablet's menu with a box: 44 px, and it ends where the keyboard begins", mn.touch && mn.find.h >= 44 && mn.menu.top >= 0 && mn.menu.bottom <= 420, J(mn));
    }, () => p);

    await attempt("room", "under an iPhone's clock, in the dark, and on paper", async () => {
      await person("lead", 393);
      await p.call("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34, left: 0, right: 0 } });
      await open(job(), "!!document.querySelector('#pane-overview .pj-f')"); await sleep(500);
      await p.eval("window.scrollTo(0, 700); true"); await sleep(250);
      const s = { tabs: await rect(".pj-tabline"), over: await p.eval("(() => { const n = getComputedStyle(document.body, '::before'); return [n.position, n.height, n.backgroundColor === getComputedStyle(document.querySelector('.pj-tabline')).backgroundColor]; })()") };
      check("room: the tabs stop under the phone's clock, and nothing of the page shows beside it", s.tabs.top === 59 && J(s.over) === J(["fixed", "59px", true]), J(s));
      await p.shot("pp1_clock_393.png");
      await person("admin", 1600);
      await open(job("side=tasks"), TASKS);
      check("room: the section's scroll bar takes the page's colors", /rgba\(0, 0, 0, 0\)|transparent/.test(await p.eval("getComputedStyle(document.querySelector('.ps-body')).scrollbarColor")), await p.eval("getComputedStyle(document.querySelector('.ps-body')).scrollbarColor"));
      const page = { w: await p.eval("document.documentElement.clientWidth") };
      await p.call("Emulation.setEmulatedMedia", { media: "print" }); await sleep(200);
      Object.assign(page, { side: await rect(".ps"), bar: await rect(".pj-acts"), pj: await rect(".pj"), tabs: await p.eval("getComputedStyle(document.querySelector('.pj-tabline')).position") });
      check("room: on paper the page is alone, over the whole width", !page.side.w && !page.bar.w && page.pj.w >= page.w - 2 && page.tabs === "static", J(page));
      await p.size(375, 812, true); await sleep(250);
      const small = { bar: await rect(".tb"), side: await rect(".ps"), lock: await p.eval("getComputedStyle(document.documentElement).overflowY + ' ' + getComputedStyle(document.body).overflowY") };
      check("room: … from a phone too: no bar, no section, nothing locked", !small.bar.w && !small.side.w && !/hidden/.test(small.lock), J(small));
      await p.call("Emulation.setEmulatedMedia", { media: "" });
    }, () => p);

    /* ── My Tasks, when an answer never came ──────────────────────────── */
    await attempt("lost", "an update that went in, and the task completed by a colleague", async () => {
      for (const where of ["open", "in the list"]) {
        await person("field", 375);
        await p.goto(base + "/my-tasks.html", 60); await p.until("document.querySelectorAll('#mtList .mt-open').length > 0", 12000); await sleep(500);
        const id = await p.eval("document.querySelector('#mtList .mt-open').getAttribute('data-open')"), admin = await uidOf("admin");
        const words = () => p.eval("DCR2Demo.engine.rows.task_notes.filter(n => n.task_id === " + id + ").map(n => n.text)");
        await click("#mtList [data-open='" + id + "']"); await p.until("!!document.getElementById('mtText')", 4000);
        await p.eval("sessionStorage.setItem('pp1-lost', 'add_task_note'); sessionStorage.setItem('pp1-down', 'task_notes'); true");
        await type("#mtText", "Two walls are up"); await click("#mtSend");
        await p.until("/No signal/.test(document.getElementById('mtStatus').textContent)", 5000);
        const out = await p.eval("({ box: document.getElementById('mtText').value, sent: document.getElementById('mtSent').innerText })");
        check("lost: My Tasks: no answer, and none to the look: the update stands beside its empty box, with “Try again”", out.box === "" && /Two walls are up/.test(out.sent) && /may be saved/.test(out.sent) && /Try again/.test(out.sent), J(out));
        await p.eval("sessionStorage.removeItem('pp1-lost'); sessionStorage.removeItem('pp1-down'); true");
        if (where === "open") {
          await p.eval("document.dispatchEvent(new Event('visibilitychange')); true");
          await p.until("document.getElementById('mtSent').innerText === ''", 6000);
          check("lost: My Tasks: the next read shows the update among the task's: nothing stands beside the box, and it says so", /Saved ✓/.test(await p.eval("document.getElementById('mtStatus').textContent")) && (await words()).filter((t) => t === "Two walls are up").length === 1);
        } else {
          await p.eval("history.back(); true"); await p.until("!document.getElementById('mtDetail').classList.contains('open')", 4000);
        }
        await p.eval("DCR2Demo.engine.update({ uid: " + J(admin) + " }, 'tasks', { status: 'done' }, { filters: [{ col: 'id', op: 'eq', val: " + id + " }] }); document.dispatchEvent(new Event('visibilitychange')); true");
        await p.until("!document.querySelector('#mtList [data-open=\"" + id + "\"]')", 6000); await sleep(900);
        const said = await p.eval("document.getElementById('mtNotice').innerText + ' | ' + ((document.querySelector('.dcr-mo.open') || {}).innerText || '')");
        check("lost: My Tasks: completed by a colleague while it was " + where + ": nobody is told that the update was not sent", !/not added|not sent|What you wrote/i.test(said) && (where !== "open" || /Nothing more to do/.test(said)), said);
        check("lost: … and nothing of it waits on the device", await p.eval("Object.keys(localStorage).filter(k => /taskDraft/.test(k)).length === 0"));
      }
    }, () => p);

    await attempt("lost", "their own “Mark complete” with a closing note", async () => {
      await person("field", 375);
      await p.goto(base + "/my-tasks.html", 60); await p.until("document.querySelectorAll('#mtList .mt-open').length > 0", 12000); await sleep(500);
      const id = await p.eval("document.querySelector('#mtList .mt-open').getAttribute('data-open')");
      await click("#mtList [data-open='" + id + "']"); await p.until("!!document.getElementById('mtComplete')", 4000);
      await p.eval("sessionStorage.setItem('pp1-lost', 'complete_task'); true");
      await click("#mtComplete"); await p.until("!!document.querySelector('.dcr-mo.open textarea')", 4000);
      await type(".dcr-mo.open textarea", "All framed,\nphotos taken"); await click("#dcrMoYes"); await sleep(500);
      await p.eval("sessionStorage.removeItem('pp1-lost'); document.dispatchEvent(new Event('visibilitychange')); true");
      // (the list's own reading may see it before the look does: "was marked complete" then)
      await p.until("/(is|was) marked complete/.test(document.getElementById('mtNotice').innerText) && !Object.keys(localStorage).some(k => /taskDraft/.test(k))", 6000);
      const s = await p.eval("({ said: document.getElementById('mtNotice').innerText, notes: DCR2Demo.engine.rows.task_notes.filter(n => n.task_id === " + id + " && /All framed/.test(n.text)).length, kept: Object.keys(localStorage).filter(k => /taskDraft/.test(k)).length })");
      check("lost: My Tasks: “Mark complete” that went in without an answer: the closing note is there once, and is not called “not added”", s.notes === 1 && s.kept === 0 && !/not added|What you wrote/.test(s.said), J(s));
    }, () => p);

    await attempt("lost", "“New task” in My Tasks, on a slow line", async () => {
      await person("manager", 375);
      await p.goto(base + "/my-tasks.html", 60); await p.until("document.querySelectorAll('#mtList .mt-open').length > 0", 12000); await sleep(500);
      await p.eval("sessionStorage.setItem('pp1-slow', 'projects'); true");
      await click("#mtNew"); await sleep(200);
      check("lost: the form is there before its projects are", await p.eval("document.querySelectorAll('.tk-overlay').length === 1 && document.querySelectorAll('#tkProjects option').length === 0"));
      await click("#mtNew"); await sleep(2700);
      check("lost: … and says that they are on their way", /still on their way/.test(await p.eval("document.getElementById('tkJobs').innerText")));
      await p.until("document.querySelectorAll('#tkProjects option').length > 1", 6000);
      check("lost: two taps made one form", await p.eval("document.querySelectorAll('.tk-overlay').length === 1 && document.getElementById('tkJobs').hidden"));
      await click("#tkCancel"); await sleep(300);
      check("lost: … and it closes", await p.eval("!document.querySelector('.tk-overlay')"));
      await p.eval("sessionStorage.removeItem('pp1-slow'); true");
    }, () => p);

    /* ── an answer that never comes, and nothing says so ──────────────── */
    await attempt("silent", "an update without an answer stays in sight", async () => {
      for (const [width, kb] of [[375, 0], [375, 300], [820, 0], [1440, 0]]) {
        await person("field", width);
        await p.call("Page.addScriptToEvaluateOnNewDocument", { source: KEYBOARD });
        await open(job("side=tasks"), "!!document.querySelector('#pane-tasks .pt-open')"); await sleep(500);
        const id = await p.eval("Array.from(document.querySelectorAll('#pane-tasks .pt-row')).filter(r => r.querySelector('[data-tk]')).pop().getAttribute('data-task')"), box = "[data-note='" + id + "']";
        await click("#pane-tasks [data-open='" + id + "']"); await p.until("!!document.querySelector(\"" + box + "\")", 4000);
        await p.eval("document.querySelector(\"" + box + "\").focus(); " + (kb ? "__kb(" + kb + "); " : "") + "document.querySelector(\"" + box + "\").closest('.tk-add').scrollIntoView({ block: 'nearest' }); true"); await sleep(300);
        await type(box, "The crew's north wall is up");
        await p.eval("sessionStorage.setItem('pp1-lost', 'add_task_note'); sessionStorage.setItem('pp1-down', 'task_notes'); true");
        const at = () => p.eval("(() => { const b = document.querySelector(\"" + box + "\"), s = document.getElementById('tkSent" + id + "'), t = s.querySelector('button'), low = innerHeight - " + kb + ", in_ = n => { if (!n) return false; const r = n.getBoundingClientRect(), x = document.elementFromPoint(r.left + 12, r.top + r.height / 2); return r.top >= 0 && r.bottom <= low + 1 && !!x && (n.contains(x) || x.contains(n)); }; " +
          "return { y: Math.round(b.getBoundingClientRect().top), box: in_(b), again: in_(t), stale: !!document.querySelector('#pane-tasks .pj-stale'), on: document.activeElement === b }; })()");
        const before = await at();
        await click("[data-send='" + id + "']");
        await p.until("!!document.querySelector('#pane-tasks .pj-stale') && !!document.querySelector('#tkSent" + id + " button:not([aria-disabled])')", 6000); await sleep(400);
        const after = await at();
        check("silent: " + width + " px" + (kb ? " with a phone's keyboard open" : "") + ": the list says it was not read again, and the box, the piece and “Try again” are in view", after.stale && after.again && after.box, J({ before, after }));
        const y = after.y;
        await p.eval("sessionStorage.removeItem('pp1-down'); sessionStorage.removeItem('pp1-lost'); sessionStorage.setItem('pp1-slow', 'task_notes'); true");
        await p.eval("(() => { const b = document.querySelector('#tkSent" + id + " button'); b.focus(); b.click(); return true; })()"); await sleep(300);
        check("silent: … “Try again” rests while it looks, and keeps the keyboard", await p.eval("(() => { const b = document.querySelector('#tkSent" + id + " button'); return !!b && b.getAttribute('aria-disabled') === 'true' && document.activeElement === b; })()"));
        await p.until("document.getElementById('tkSent" + id + "').innerText === ''", 9000);
        await p.until("!document.querySelector('#pane-tasks .pj-stale')", 9000); await sleep(300);
        const end = await at();
        check("silent: … it was there; the line over the list goes, and the box is where it was", Math.abs(end.y - y) < 80 && end.box, J({ y, end }));
        await p.eval("sessionStorage.removeItem('pp1-slow'); true");
      }
    }, () => p);

    await attempt("silent", "“Mark complete” over an update without an answer", async () => {
      await person("field", 375);
      await p.goto(base + "/my-tasks.html", 60); await p.until("document.querySelectorAll('#mtList .mt-open').length > 1", 12000); await sleep(500);
      const [id, other] = await p.eval("Array.from(document.querySelectorAll('#mtList .mt-open')).map(b => b.getAttribute('data-open'))");
      const flags = (o) => p.eval("['pp1-lost', 'pp1-none', 'pp1-down', 'pp1-slow'].forEach(k => sessionStorage.removeItem(k)); " + Object.keys(o).map((k) => "sessionStorage.setItem('pp1-" + k + "', " + J(o[k]) + ");").join(" ") + " true");
      const openTask = async (n) => { await click("#mtList [data-open='" + n + "']"); await p.until("!!document.getElementById('mtText')", 4000); await sleep(200); };
      const back = async () => { await p.eval("history.back(); true"); await p.until("!document.getElementById('mtDetail').classList.contains('open')", 4000); };
      const said = () => p.eval("document.getElementById('mtNotice').innerText");
      // with the keyboard alone: the button rests while its request is out, and has the keyboard again
      await openTask(id);
      await type("#mtText", "Hold-downs are in"); await p.eval("document.getElementById('mtSend').focus(); true"); await key("Enter");
      await p.until("/Saved ✓/.test(document.getElementById('mtStatus').textContent)", 5000);
      const sentBy = await p.eval("document.activeElement.id");
      await flags({ none: "complete_task" });
      await p.eval("document.getElementById('mtComplete').focus(); true"); await key("Enter"); await p.until("!!document.querySelector('.dcr-mo.open')", 6000); await click("#dcrMoYes");
      await p.until("/may still be open/.test(document.getElementById('mtEnds').textContent)", 5000); await sleep(200);
      const tickedBy = await p.eval("document.activeElement.id");
      check("silent: My Tasks: “Send update” and a “Mark complete” that did not go through leave the keyboard on their button", sentBy === "mtSend" && tickedBy === "mtComplete", J({ sentBy, tickedBy }));
      await flags({}); await back();
      // sent, and the person goes back to the list before anybody knows
      await openTask(id);
      await flags({ lost: "add_task_note", down: "task_notes", slow: "task_notes" });
      await type("#mtText", "Two walls are up"); await click("#mtSend"); await sleep(200);
      await back();
      await p.until("document.getElementById('mtNotice').innerText.length > 5", 9000);
      check("silent: My Tasks: an update nobody knows about is not called “not saved”", /may have been saved/.test(await said()) && !/was not saved/.test(await said()), await said());
      // Mark complete looks for it first: said at once, and a second tap gets a word
      await openTask(id);
      await flags({ slow: "task_notes" });
      await p.eval("document.getElementById('mtComplete').scrollIntoView({ block: 'end' }); true"); await sleep(150);
      const top = () => p.eval("Math.round(document.getElementById('mtComplete').getBoundingClientRect().top)"), before = await top();
      await click("#mtComplete"); await sleep(150);
      const said1 = await p.eval("(r => ({ top: r.top, bottom: r.bottom, h: innerHeight }))(document.getElementById('mtEnds').getBoundingClientRect())");
      check("silent: … at the foot of a task the words stand beside its button, in view, and the button stays under the finger", said1.top >= 0 && said1.bottom <= said1.h && Math.abs(await top() - before) <= 1, J({ said1, before, after: await top() }));
      const one = await p.eval("({ line: document.getElementById('mtEnds').textContent, rests: document.getElementById('mtComplete').getAttribute('aria-disabled') })");
      await click("#mtComplete"); await sleep(100);
      const two = await p.eval("document.getElementById('mtEnds').textContent");
      check("silent: … “Mark complete” says at once that it looks for it, its button rests, a second tap gets a word", /^Looking whether/.test(one.line) && one.rests === "true" && /^Still looking/.test(two), J({ one, two }));
      // the person writes on another task meanwhile: no question comes up there
      await back(); await openTask(other); await p.eval("document.getElementById('mtText').focus(); true");
      await p.until("/is still open/.test(document.getElementById('mtNotice').innerText)", 9000);
      check("silent: … and asks nothing over another task: it stays open, and that is said", await p.eval("!document.querySelector('.dcr-mo.open') && document.activeElement.id === 'mtText' && DCR2Demo.engine.rows.tasks.find(t => t.id === " + id + ").status !== 'done'"));
      // at the task the question comes; the tick never gets there, and nobody can look whether it did
      await flags({}); await back(); await openTask(id);
      await click("#mtComplete"); await p.until("!!document.querySelector('.dcr-mo.open')", 6000);
      await flags({ none: "complete_task", down: "tasks", slow: "tasks" });
      await type(".dcr-mo.open textarea", "All framed"); await click("#dcrMoYes"); await sleep(200); await back();
      await p.until("/may still be open|was not marked complete|is marked complete/.test(document.getElementById('mtNotice').innerText)", 9000);
      check("silent: … a tick without an answer: “may still be open”, never “was not marked complete”; its closing note waits with the task", /may still be open/.test(await said()) && !/was not marked complete/.test(await said()) &&
        await p.eval("Object.keys(localStorage).some(k => /taskDraft/.test(k) && /All framed/.test(localStorage.getItem(k)))"), await said());
      await flags({});
    }, () => p);

    await attempt("silent", "the people's names never come", async () => {
      await person("manager", 375);
      await p.eval("sessionStorage.setItem('pp1-names', 'never'); true");
      let t0 = Date.now();
      await open(job("side=tasks"), "!!document.querySelector('#pane-tasks .pt-row')");
      check("silent: Open tasks is there without the names", Date.now() - t0 < 9000, (Date.now() - t0) + " ms");
      t0 = Date.now();
      await open(job("side=activity"), "!!document.querySelector('#pane-activity .pj-log')");
      const who = () => p.eval("Array.from(new Set(Array.from(document.querySelectorAll('#pane-activity .pj-log-user')).map(n => n.textContent)))");
      check("silent: … Activity too: a colleague's line says “Someone”, never “Automatic”", (await who()).includes("Someone") && Date.now() - t0 < 9000, J(await who()));
      await type("#lgText", "Lumber is here"); await click("#lgSave");
      await p.until("document.getElementById('lgText').value === '' && /Lumber is here/.test(document.querySelector('#pane-activity .ac-list').innerText)", 4000);
      check("silent: … and a note is saved at once", true);
      await p.eval("sessionStorage.removeItem('pp1-names'); true");
      await p.until("!Array.from(document.querySelectorAll('#pane-activity .pj-log-user')).some(n => n.textContent === 'Someone')", 25000);
      check("silent: … they are asked for again, and come into the list by themselves", true);
      // the pages that show who wrote a line, opened while the names are on their way
      for (const [page, line, what] of [[job("tab=journal"), "#pane-journal .jr-by, #pane-journal [data-jrn-row]", "the Journal"], ["logs.html", ".lg-user, #lgList", "Log History"], ["board.html?open=" + PID, "#bdLogs", "the Board"]]) {
        await p.eval("sessionStorage.setItem('pp1-names', 'never'); true");
        await p.goto(base + "/" + page, 60);
        const text = "Array.from(document.querySelectorAll(" + J(line) + ")).map(n => n.innerText).join(' ')";
        await p.until("/Someone/.test(" + text + ")", 9000);
        await p.eval("sessionStorage.removeItem('pp1-names'); true");
        await p.until("!/Someone/.test(" + text + ") && /Riley Lead|Morgan Manager|Jordan Field/.test(" + text + ")", 25000);
        check("silent: … " + what + ": “Someone” until the names are here, then the names", true);
      }
    }, () => p);

    await attempt("silent", "the keyboard in a sheet whose save does not go through", async () => {
      await person("lead", 1280);
      await open(job("side=tasks"), TASKS);
      const on = () => p.eval("(n => ({ in: !!n.closest('#pjSheet'), at: n.id || n.className }))(document.activeElement)"), isOpen = () => p.eval("(n => !!n && !n.hidden)(document.getElementById('pjSheet'))");
      const change = async () => { await p.eval("document.querySelector('.pt-row [data-dots]').click(); true"); await p.until("!!document.querySelector('.mn')", 3000); await pick("Change the task"); await p.until("!!document.getElementById('teTitle')", 5000); await sleep(200); };
      await change();
      await type("#teDesc", "Gate code is on the board");
      await p.eval("sessionStorage.setItem('pp1-down', 'tasks'); document.getElementById('esSave').focus(); true"); await key("Enter");
      await p.until("document.getElementById('esSheetErr').textContent.length > 5", 6000); await sleep(100);
      const after = await on();
      await p.eval("document.activeElement.blur(); true"); await key("Tab");
      const tab = await on();
      await p.eval("document.activeElement.blur(); true"); await key("Escape"); await sleep(300);
      check("silent: a save that did not go through leaves the keyboard on its button; from the page behind Tab leads into the sheet and Esc closes it", after.in && after.at === "esSave" && tab.in && !(await isOpen()), J({ after, tab, open: await isOpen() }));
      await p.eval("sessionStorage.removeItem('pp1-down'); true");
    }, () => p);

    await attempt("silent", "a note on an item of the Progress Chart, and another item is opened", async () => {
      await person("lead", 1280);
      const page = (item) => "/pm.html?id=" + PID + (item ? "&item=" + item : "");
      await p.goto(base + page(), 60); await p.until("document.querySelectorAll('[data-pm^=\"lane:i\"]').length > 0", 9000);
      const [a, b] = await p.eval("Array.from(new Set(Array.from(document.querySelectorAll('[data-pm^=\"lane:i\"]')).map(n => n.dataset.pm.split(':')[1]))).slice(0, 2)");
      await p.goto(base + page(a), 60); await p.until("!!document.getElementById('pmNote')", 9000); await sleep(300);
      const go = (k) => p.eval("document.querySelector('[data-pm=\"lane:" + k + ":label\"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); true"), box = () => p.eval("({ note: document.getElementById('pmNote').value, line: document.getElementById('pmNoteMsg').textContent })");
      await p.eval("sessionStorage.setItem('pp1-slow', 'activity'); true");
      await type("#pmNote", "Short two sheets"); await click("#pmNoteSave"); await sleep(200);
      await go(b); await sleep(300);
      await type("#pmNote", "Nails are here");
      await toastSaid("/^Your note on “.+” is in the project log/", 9000);
      const other = await box();
      await p.eval("sessionStorage.removeItem('pp1-slow'); true");
      await go(a); await sleep(200); const first = await box();
      await go(b); await sleep(200); const again = await box();
      check("silent: Progress Chart: how an item's note ended is said with its item's name; the open item's box and line are left alone, and its words wait for it", other.note === "Nails are here" && other.line === "" && first.note === "" && again.note === "Nails are here", J({ other, first, again }));
    }, () => p);

    /* ── the project's own words with an amount in them ───────────────── */
    await attempt("amounts", "typed into every word of the project", async () => {
      const AMOUNT = "\\$\\s?7,\\d{3}\\.01";
      for (const who of ["lead", "manager", "admin"]) {
        await person(who, 1600);
        await p.until("!!window.DCR2Demo", 6000);
        await p.eval("DCR2Demo.remoteEdit('projects', " + PID + ", { name: 'Sandbox $7,101.01', address: '0000 Test Way $7,102.01', city: 'Sampleton $7,103.01', client_name: 'Alex Kim $7,104.01', status_note: 'Quoted $7,105.01', tags: ['Framing', 'Paid $7,106.01'] }, 'admin'); " +
          "DCR2Demo.engine.rows.journal_entries.filter(r => r.project_id === " + PID + ").slice(0, 3).forEach(r => DCR2Demo.remoteEdit('journal_entries', r.id, { weather: 'Clear $7,107.01' }, 'admin')); true");
        const seen = {}, seesNone = who !== "admin";
        for (const q of ["", "tab=email", "tab=journal", "side=tasks", "side=activity"]) {
          await open(job(q), DRAWN + (q === "tab=journal" ? " && !!document.querySelector('#pane-journal [data-jrn-row]')" : "")); await sleep(700);
          if (q === "side=tasks") { await click("#tkAddBtn"); await p.until("!!document.getElementById('tkWhere')", 4000); }
          if (q === "tab=journal" && seesNone) {
            // the amount stands in the weather alone: the pencil of such an entry is not in use, and another entry's form shows none
            const pens = await p.eval("(() => { const at = DCR2Demo.engine.rows.journal_entries.filter(r => /7,107/.test(r.weather || '')).map(r => String(r.id)); return { with: at.filter(i => document.querySelector('[data-jrn-edit=\"' + i + '\"]')), rows: at.filter(i => document.querySelector('[data-jrn-row=\"' + i + '\"]')).length }; })()");
            if (pens.with.length || !pens.rows) seen.pencil = pens;
            await p.eval("(() => { const b = document.querySelector('[data-jrn-edit]'); if (b) b.click(); return true; })()"); await sleep(200);
          }
          const hit = await p.eval("(() => { const re = new RegExp(" + J(AMOUNT) + "); const all = [document.title, document.body.innerText].concat(Array.from(document.querySelectorAll('input, textarea')).map(n => n.value), Array.from(document.querySelectorAll('a[href], option')).map(n => n.getAttribute('href') || n.textContent), Array.from(document.querySelectorAll('[title], [aria-label], [data-tag]')).map(n => [n.title, n.getAttribute('aria-label'), n.getAttribute('data-tag')].join(' '))); " +
            "return all.map(t => { let d = t || ''; try { d = decodeURIComponent(d); } catch (e) {} const m = re.exec(d); return m ? d.slice(Math.max(0, m.index - 40), m.index + 12) : ''; }).filter(Boolean); })()");
          if (hit.length) seen[q || "overview"] = hit.slice(0, 4);
        }
        await p.goto(base + "/report-journal.html?id=" + PID, 900);
        const sheet = await p.eval("new RegExp(" + J(AMOUNT) + ").test(document.body.innerText)");
        if (sheet) seen.report = true;
        await p.goto(base + "/my-tasks.html", 1200);
        if (await p.eval("new RegExp(" + J(AMOUNT) + ").test(document.body.innerText)")) seen.mine = true;
        // every other page that lists or names projects; and what the browser keeps
        const lists = ["tasks-map.html", "board.html?open=" + PID, "logs.html", "search.html?q=" + encodeURIComponent("sandbox"), "pm.html", "pm.html?id=" + PID, "capture.html", "timesheet.html?view=desktop",
          "timesheet-mobile.html", "timesheet-manager.html", "timesheet-batch.html", "marketing.html", "report-takeoff.html?id=" + PID, "report-estimate.html?id=" + PID, "report-pm.html?id=" + PID];
        const named = [];
        for (const page of lists) {
          await p.goto(base + "/" + page, 1800);
          const at = await p.eval("(() => { const all = [document.title, document.body.innerText].concat(Array.from(document.querySelectorAll('option')).map(n => n.value + ' ' + n.textContent), Array.from(document.querySelectorAll('input')).map(n => n.value), Object.keys(localStorage).filter(k => /^dcr2:|^dcr2Capture/.test(k)).map(k => localStorage.getItem(k))).join('\\n'); return { amount: new RegExp(" + J(AMOUNT) + ").test(all), named: /Sandbox/.test(all) }; })()");
          if (at.amount) seen[page] = true;
          if (at.named) named.push(page);
        }
        check("amounts: the pages that list projects name it to a " + who, named.length >= lists.length - 2, J(lists.filter((x) => !named.includes(x))));
        await p.goto(base + "/search.html?q=" + encodeURIComponent("7,101"), 1500);
        const found = await p.eval("!!document.querySelector('.se-proj')");
        if (seesNone) check("amounts: … and the search does not find it by a hidden one", !found);
        else check("amounts: … the search finds it by one", found);
        if (seesNone) check("amounts: a " + who + " sees none of them: Overview, E-mail, Journal and its form, Open tasks, New task, Activity, the day report, My Tasks, the tasks map, the Board, Log History, the search, the Progress chart, Site Photos, the time sheets, Marketing, the papers", !Object.keys(seen).length, J(seen));
        else check("amounts: who sees prices reads them as typed", !!seen.overview && !!seen["tab=email"] && !!seen.report && !!seen["board.html?open=" + PID] && !!seen["pm.html"], J(Object.keys(seen)));
      }
    }, () => p);

    /* ── deleted for good, elsewhere ──────────────────────────────────── */
    await attempt("gone", "rows, and the project, deleted while somebody looks", async () => {
      await person("lead", 1600);
      await open(job("side=tasks"), TASKS);
      const uid = await uidOf("admin"), t = await taskOf("Schedule the framing inspection");
      await p.eval("DCR2Demo.engine.delete({ uid: " + J(uid) + " }, 'tasks', { filters: [{ col: 'id', op: 'eq', val: " + t.id + " }] }); true");
      await p.until("!(" + taskRow("Schedule the framing inspection") + ")", 5000);
      check("gone: a task deleted for good leaves the open list by itself", true);
      await click(".pj-sidebtn[data-side=activity]"); await p.until(LOGS, 6000);
      const id = await p.eval("Number((" + logRow("Study drawings") + ").getAttribute('data-log'))");
      await p.eval("DCR2Demo.engine.delete({ uid: " + J(uid) + " }, 'activity', { filters: [{ col: 'id', op: 'eq', val: " + id + " }] }); true");
      await p.until("!(" + logRow("Study drawings") + ")", 5000);
      check("gone: … and so does a line of the activity", true);
      // My Tasks: an update typed for a task that is not the open one, and the task is deleted
      const next = await p.eval("DCR2Demo.engine.rows.tasks.find(x => x.assigned_to === " + J(await uidOf("lead")) + " && x.status !== 'done').id");
      await p.eval("localStorage.setItem('dcr2:taskDraft:' + " + J(await uidOf("lead")) + " + ':" + next + "', JSON.stringify({ t: 'Two walls are up', at: Date.now() })); true");
      await p.goto(base + "/my-tasks.html", 60); await p.until("document.querySelectorAll('#mtList .mt-open').length > 0", 9000); await sleep(600);
      await p.eval("DCR2Demo.engine.delete({ uid: " + J(uid) + " }, 'tasks', { filters: [{ col: 'id', op: 'eq', val: " + next + " }] }); true");
      await p.until("/was not sent/i.test((document.getElementById('dcrModalHost') || {}).innerText || '')", 6000);
      check("gone: My Tasks: a task deleted under an update nobody sent: the words are shown to copy, and leave the device when that is closed", /Two walls are up/.test(await p.eval("document.querySelector('#dcrModalHost textarea').value")) &&
        await p.eval("document.querySelector('#dcrModalHost #dcrMoNo').click(); true") && (await sleep(400), await p.eval("localStorage.getItem('dcr2:taskDraft:' + " + J(await uidOf("lead")) + " + ':" + next + "') === null")));
      // words for a task kept on the device, their section not opened; the project is deleted
      await person("admin", 1600);
      await p.until("!!window.DCR2Demo", 9000);
      const other = await p.eval("DCR2Demo.engine.rows.tasks.find(x => x.project_id === " + PID + " && x.status !== 'done').id"), me = await uidOf("admin");
      await p.eval("localStorage.setItem('dcr2:taskDraft:' + " + J(me) + " + ':" + other + "', JSON.stringify({ t: 'The city wants Friday', at: Date.now(), p: " + PID + " })); true");
      await open(job("side=activity"), LOGS); await sleep(500);
      await p.eval("DCR2Demo.remoteEdit('projects', " + PID + ", { deleted_at: '2026-12-26T18:00:00Z' }, 'admin'); true");
      await p.until("/no longer here/.test((document.getElementById('dcrModalHost') || {}).innerText || '')", 6000);
      check("gone: the project deleted: the words kept on the device for one of its tasks are shown to copy too", /The city wants Friday/.test(await p.eval("document.querySelector('#dcrModalHost textarea').value")));
    }, () => p);

    await attempt("auth", "signing out with words in the open boxes", async () => {
      await person("lead", 1600);
      await open(job("side=activity"), LOGS);
      await type("#lgText", "Gate code is on the plans"); await sleep(150);
      const kept = () => p.eval("Object.keys(localStorage).filter(k => /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/.test(k))");
      const before = await kept();
      await click("#logoutBtn");
      await p.until("(document.getElementById('dcrModalHost') || { classList: { contains() { return false; } } }).classList.contains('open')", 4000);
      await click("#dcrMoYes");
      await p.until("/index\\.html/.test(location.pathname)", 9000);
      await sleep(400);
      check("auth: signed out over a note in its open box: the page writes nothing back while it is left", before.length === 1 && (await kept()).length === 0, J([before, await kept()]));
    }, () => p);

    /* ── the sign-in check ────────────────────────────────────────────── */
    await attempt("auth", "an unanswered sign-in check", async () => {
      await person("field", 375);
      await open(job());
      await p.eval("sessionStorage.setItem('pp1-hold', 'auth'); true");
      let t = Date.now();
      await open(job("side=tasks"));
      const ms = Date.now() - t;
      check("auth: the page opens with the profile read last, in about 2.5 seconds", ms > 2000 && ms < 7000, ms + " ms");
      await p.eval("window.__here = 1; window.__go(); true");
      await sleep(900);
      check("auth: the real answer is the same: nothing happens to the page", (await p.eval("window.__here")) === 1);
      // the kept profile says more than the real one: the page is loaded again with the real one
      await p.eval("(() => { const k = 'dcr2-auth-profile'; const x = JSON.parse(localStorage.getItem(k)); x.can_see_financials = true; localStorage.setItem(k, JSON.stringify(x)); sessionStorage.setItem('pp1-hold', 'auth'); return true; })()");
      await open(job());
      check("auth: (the kept profile shows Money)", (await state()).tabs.includes("Money"));
      await p.eval("window.__here = 1; window.__go(); true");
      await p.until("window.__here !== 1 && " + READY, 9000);
      check("auth: the real answer differs: the page is loaded again, with this person's own tabs", !(await state()).tabs.includes("Money"));
      // no kept profile: it waits, and says so
      await p.eval("localStorage.removeItem('dcr2-auth-profile'); sessionStorage.setItem('pp1-hold', 'auth'); true");
      await p.goto(base + "/" + job(), 60);
      await p.until("/still waiting for an answer/.test((document.getElementById('dcr2Waiting') || {}).innerText || '')", 6000);
      await shoot("waiting_field", [375]);
      await p.eval("window.__go(); true");
      await p.until(READY + " && !document.getElementById('dcr2Waiting')", 9000);
      check("auth: with no profile on this device the page waits and says so; the answer opens it", true);
    }, () => p);
  } finally {
    const all = pages.flatMap((q) => q.log.map((e) => Object.assign({ page: q.name }, e)));
    const csp = all.filter((e) => /CSP-VIOLATION|Content Security Policy|Refused to (load|execute|apply|connect|frame)/i.test(e.text));
    // (requests this walk left unanswered or cut are "net::ERR_…" lines of the browser)
    const errors = all.filter((e) => e.level === "exception" || (e.level === "error" && !/CSP-VIOLATION/.test(e.text) && !/favicon\.ico|net::ERR_/.test(e.text + " " + (e.url || ""))));
    results.push({ name: "no Content-Security-Policy violation on any page", ok: csp.length === 0, detail: csp.slice(0, 10) });
    results.push({ name: "no console error on any page", ok: errors.length === 0, detail: errors.slice(0, 10) });
    const failed = results.filter((x) => !x.ok);
    console.log(JSON.stringify({ ok: !failed.length, passed: results.length - failed.length, failed: failed.length, results, shots: shots.length, screenshots: shots, out: OUT }, null, 2));
    try { await cdp.send("Browser.close"); } catch (e) { /* */ }
    try { proc.kill(); } catch (e) { /* */ }
    line.reset();
    line.server.closeAllConnections(); line.server.close();
    inner.closeAllConnections(); inner.close();
    process.exitCode = failed.length ? 1 : 0;
  }
}

main().catch((e) => { console.error(e); process.exit(2); });
