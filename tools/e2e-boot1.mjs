#!/usr/bin/env node
/* DCR Portal 2 — the walk of a takeoff page that never starts, in headless Chrome (development only; IM step 5, the
   v38 re-review's BOOT-1).

     node tools/e2e-boot1.mjs [--old-app <dir>] [--not-started <dir>] [--whole <dir>] [--chrome <path>]

   A device's older takeoff worker can serve a page that is part one version, part another: a newer main.js beside an
   older cached module does not link, and nothing of the app runs. js/plan-handoff.js talk() looks at the frame's page
   until its ptt-ready (bootLook): takeoff-web's own line for such a page (#oldAppLine, its js/ui-mode-boot.js from
   v38) is old_app at once, and the takeoff app's page loaded with no program running is not_started after
   START_GRACE_MS - never the 90 s wait and its offline words. This walk shows it in a real browser, on the frame's
   route, each copy served at /takeoff/ (the demo server's TAKEOFF_DIR) in a browser context of its own (its own takeoff
   worker, a first visit):
   - --old-app <dir>: a copy whose boot script has the line and whose files do not link - e.g. a temp copy written by
     tools/vendor-takeoff.mjs --out from a v38-or-later commit, with "export " taken off "export async function
     openReportCenter" in its js/ui/reports.js (main.js imports it: the copy no longer links, as takeoff-web's
     tests/boot-paint-browser.mjs scene M makes it; not v37's own js/ui/reports.js - v38 links beside every v37 module,
     the v38 review's BOOT-2): OLD_APP on the frame's bar within a few seconds, why old_app, the frame closed, nothing
     shown or posted;
   - --not-started <dir>: the same with js/ui-mode-boot.js the v37 copy's too (no line, main.js never runs):
     NOT_STARTED on the bar a few seconds after the page loaded, why not_started, the frame closed;
   - --whole <dir>: the copy as vendored: the plan posted (ok), nothing said early; and the same copy SLOW - its
     js/main.js, then a module deep in main.js's graph (js/ui/reports.js), held back SLOW_MS (7 s) at the server (the
     takeoff worker's own fetches too): the plan posted (ok) after it, nothing said early, though talk() looked at the
     page several times while main.js had not run yet (review R1-BEHAVE-3);
   - always site/takeoff/ as committed with a plan: posted (ok), and the same with its js/main.js held
     back SLOW_MS - a working page of the vendored copy, however slow, is never taken for one that never started; and
     the same again with the takeoff worker bypassed (CDP Network.setBypassServiceWorker: the page's own requests go to
     the server, so it stands with main.js not run for the whole SLOW_MS - at least START_GRACE_MS + 2 x PEEK_MS, more
     than the grace, with the plan still posted: review R2-TESTS-2);
   - always site/takeoff/ as committed, the worker bypassed, its js/main.js missing (404: a page that never starts)
     while a save is being kept (a busy guard of js/plan-frame.js): NOT_STARTED, and the frame closed at once all the
     same - talk()'s early finish closes its own frame (peer.closeNow), never the hand-over's closeIfIdle, which refuses
     while a guard is busy (review R2-BEHAVE-1);
   - always site/takeoff/ as committed, its js/main.js served marking its first line and then throwing (made from the
     vendored copy at each run, never written: "window.__pttMainStarted = true; throw new TypeError('made-up start
     failure');" as the first statement after its imports - v38's own mark, then a failure; v37 and v38 alike): the
     mark without TakeoffApp is a main.js that threw, never a slow app (the v38 review's BOOT-1) - NOT_STARTED a few
     seconds after the page loaded, why not_started, the frame closed.
   The three copies (each in a temp folder of its own; site/takeoff/ is the vendored v39, 31d2839):
     node tools/vendor-takeoff.mjs <takeoff-web> af87978c06072816420df1f636c13279ea7a6996 --out <temp>/v37
     node tools/vendor-takeoff.mjs <takeoff-web> 31d28390d9b69cae7513080810267ed0a6673cfd --out <temp>/old-app
     (the same with --out <temp>/not-started and --out <temp>/whole), then in old-app's and not-started's
     js/ui/reports.js take "export " off "export async function openReportCenter", and copy <temp>/v37/js/ui-mode-boot.js
     over <temp>/not-started/js/ui-mode-boot.js; <temp>/v37 is only that file's source.
   OLD_APP and NOT_STARTED must come within 8 s of the opening (a fixed limit, not one worked out from START_GRACE_MS:
   review R1-TESTS-1).
   The plan is handed by openInTakeoff itself on the Plans Library page of a made-up lead (no prices: the Plans Library
   is everyone's - IM step 5, the owner's D1 of 2026-12-19) signed in on an iPhone-sized window (a made-up File; nothing
   reaches Supabase, Microsoft or GitHub). Prints a JSON summary; exit code 1 when a
   check failed. Copies are only read; site/takeoff/ is never touched. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { startServer } from "./devserve.mjs";
import { launch, newPage, sleep } from "./cdp.mjs";
import { NOT_STARTED, OLD_APP, PEEK_MS, START_GRACE_MS } from "../site/js/plan-handoff.js";
import { PLANS_CLOSED } from "../site/js/map/plans.js";

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
const PHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1";
const WHO = "AbCdEfGhIjKl";
/** How long a slow scene's file is held back at the server. */
const SLOW_MS = 7000;
/** OLD_APP or NOT_STARTED within this of the opening (never the 90 s wait). */
const SAID_WITHIN_MS = 8000;
/** The statement the throwing scene puts first after main.js's imports (v38's own mark, then a failure). */
const MARK_THEN_THROW = "window.__pttMainStarted = true; throw new TypeError('made-up start failure');";

/**
 * A copy's js/main.js `src` with MARK_THEN_THROW as its first statement after its imports (the v38 review's BOOT-1 -
 * v37's main.js and v38's alike: v38's own mark then follows it, never reached). Throws when it finds no import,
 * anything but imports and comments before the place it chose, or an import after it.
 */
function markThenThrow(src) {
  const s = String(src);
  const imports = /^import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"\n]+['"][ \t]*;?/gm;
  let end = -1;
  for (let m; (m = imports.exec(s));) end = m.index + m[0].length;
  if (end === -1) throw new Error("e2e-boot1: no import in js/main.js");
  const before = s.slice(0, end).replace(imports, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  if (before.trim()) throw new Error("e2e-boot1: something but imports before the place chosen in js/main.js");
  const rest = s.slice(end);
  if (/^import(?:\s+[\w{*]|\s*['"])/m.test(rest)) throw new Error("e2e-boot1: an import after the place chosen in js/main.js");
  return s.slice(0, end) + "\n" + MARK_THEN_THROW + rest;
}

async function main() {
  const held = (file) => ", its " + file + " held back " + SLOW_MS / 1000 + " s";
  const scenes = [{ name: "site/takeoff as committed, a plan", dir: null, expect: "ok" },
    { name: "site/takeoff as committed" + held("js/main.js"), dir: null, expect: "ok", slow: "/takeoff/js/main.js" },
    // (review R2-TESTS-2: the page itself waits on the held file - more than START_GRACE_MS - and the plan is still posted)
    { name: "site/takeoff as committed, the takeoff worker bypassed" + held("js/main.js"), dir: null, expect: "ok", slow: "/takeoff/js/main.js",
      bypass: true, span: START_GRACE_MS + 2 * PEEK_MS },
    // (review R2-BEHAVE-1: an early finish closes the frame although a save is being kept)
    { name: "site/takeoff as committed, the takeoff worker bypassed, its js/main.js missing, a save being kept", dir: null, expect: "not_started",
      missing: "/takeoff/js/main.js", bypass: true, busy: true },
    // (the v38 review's BOOT-1: main.js marks its first line, then throws - the mark without TakeoffApp is never a slow app)
    { name: "site/takeoff as committed, its js/main.js marking its first line and then throwing", dir: null, expect: "not_started",
      swap: "/takeoff/js/main.js", marked: true }];
  for (const [flag, expect] of [["--whole", "ok"], ["--old-app", "old_app"], ["--not-started", "not_started"]]) {
    const d = arg(flag);
    if (d === null) continue;
    if (!existsSync(resolve(d, "index.html"))) throw new Error(flag + ": no takeoff copy at " + d);
    scenes.push({ name: flag.slice(2) + " (" + resolve(d) + ")", dir: resolve(d), expect });
    if (flag !== "--whole") continue;
    for (const file of ["js/main.js", "js/ui/reports.js"]) {
      if (!existsSync(resolve(d, file))) throw new Error(flag + ": no " + file + " in " + d);
      scenes.push({ name: "whole" + held(file), dir: resolve(d), expect, slow: "/takeoff/" + file });
    }
  }
  // the throwing scene's js/main.js: made from the vendored copy here, never written anywhere
  const thrown = markThenThrow(readFileSync(new URL("../site/takeoff/js/main.js", import.meta.url), "utf8"));
  const server = startServer(0);
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;
  // a slow scene's file held back at the server (the page's request and the takeoff worker's own alike), a missing one
  // answered 404, the throwing scene's main.js served in place of the copy's, every other request served as it comes
  let hold = null, gone = null, swap = null;
  const serve = server.listeners("request");
  server.removeAllListeners("request");
  server.on("request", (req, res) => {
    const go = () => { for (const h of serve) h.call(server, req, res); };
    let path = "";
    try { path = new URL(req.url, base).pathname; } catch (e) { /* served as it is */ }
    if (gone && path === gone) { res.writeHead(404, { "content-type": "text/plain" }); res.end("not here (e2e)"); return; }
    if (swap && path === swap) {
      res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(req.method === "HEAD" ? "" : thrown);
      return;
    }
    if (hold && path === hold) setTimeout(go, SLOW_MS); else go();
  });
  const { cdp, proc } = await launch(arg("--chrome"));
  const results = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok: !!ok, detail: detail === undefined ? "" : detail });
    process.stderr.write((ok ? "  ok   " : "  FAIL ") + name + (ok ? "" : " :: " + String(detail).slice(0, 400)) + "\n");
  };
  const seen = [];
  try {
    for (const sc of scenes) {
      // (read by the demo server at each request: this scene's copy at /takeoff/)
      if (sc.dir) process.env.TAKEOFF_DIR = sc.dir; else delete process.env.TAKEOFF_DIR;
      hold = null;
      gone = null;
      // (from the start: the page's request and the takeoff worker's own alike get the throwing main.js)
      swap = sc.swap || null;
      const p = await newPage(cdp, "boot1-" + sc.expect, undefined, true);
      try {
        await p.call("Emulation.setUserAgentOverride", { userAgent: PHONE_UA, platform: "iPhone" });
        if (sc.bypass) {
          // every request of this tab (its frame's too) straight to the server, never a service worker's
          await p.call("Network.enable");
          await p.call("Network.setBypassServiceWorker", { bypass: true });
        }
        await p.size(375, 812, true);
        await p.goto(base + "/index.html?next=" + encodeURIComponent("plans-library.html"), 150);
        await p.until("!!document.getElementById('loginForm') && !!window.DCR2Demo && !document.getElementById('loginFields').disabled", 8000);
        await p.eval("document.getElementById('email').value='lead@demo.test';document.getElementById('password').value='demo-password-1';" +
          "document.getElementById('remember').checked=false;document.getElementById('loginForm').requestSubmit();true");
        await p.until("/plans-library\\.html/.test(location.pathname) && !!document.body", 10000);
        await sleep(800);
        const gates = await p.eval("(async () => { const H = await import('/js/plan-handoff.js'); return { frame: H.usesFrame() }; })()");
        check(sc.name + ": the frame route", gates.frame === true, JSON.stringify(gates));
        if (sc === scenes[0]) {
          // the page itself is the lead's (no prices: D1; review R3-TESTS-1): its list, never PLANS_CLOSED
          await p.until("!!document.querySelector('#libList .lib-empty, #libList .lib-row')", 10000);
          const list = await p.eval("document.getElementById('libList').innerText");
          check(sc.name + ": the Plans Library page is open to the lead without prices (nothing saved here yet), never refused",
            /Nothing saved on this device yet/.test(list) && list.indexOf(PLANS_CLOSED) === -1, list);
        }
        hold = sc.slow || null;
        gone = sc.missing || null;
        // the bar's words as they change, the frame's page as it changes (every 100 ms: what talk() could see), and the
        // page as talk() ends (still there: said first, then closed)
        await p.eval("(async () => { const H = await import('/js/plan-handoff.js'); const b = window.__b1 = { t0: performance.now(), bar: [], pages: [], r: null, guarded: false, asked: 0 };" +
          // (a save being kept on this device: js/plan-frame.js's guard says so, as js/plan-library.js's does - closeIfIdle
          // then refuses to close the frame)
          (sc.busy ? " const F = await import('/js/plan-frame.js'); F.guard(() => (b.asked++, 'A save of another plan is being kept on this device (e2e).')); b.guarded = true;" : "") +
          " const at = () => Math.round(performance.now() - b.t0);" +
          " b.samp = setInterval(() => { const f = document.getElementById('ptfFrame'); if (!f) return; let s;" +
          "   try { const w = f.contentWindow; s = { path: w.location.pathname, ready: w.document.readyState, app: !!w.TakeoffApp, started: !!w.__pttMainStarted }; }" +
          "   catch (e) { s = { error: String(e) }; }" +
          "   const k = JSON.stringify(s), last = b.pages[b.pages.length - 1]; if (!last || last.k !== k) b.pages.push(Object.assign({ k, at: at() }, s)); }, 100);" +
          " new MutationObserver(() => { const n = document.getElementById('ptfSay'); if (!n) return; const last = b.bar[b.bar.length - 1];" +
          "   if (!last || last.text !== n.textContent) b.bar.push({ text: n.textContent, at: at() }); })" +
          "   .observe(document.body, { subtree: true, childList: true, characterData: true });" +
          " H.openInTakeoff(async () => ({ kind: 'file', file: new File(['made up'], 'A900 Made Up (e2e).takeoff'), name: 'A900 Made Up (e2e).takeoff', size: 7," +
          "   lastModified: 0, number: 'A900', updateAvailable: false, who: '" + WHO + "' }), null, (r) => {" +
          "   clearInterval(b.samp); const f = document.getElementById('ptfFrame'); let page = null;" +
          "   try { const w = f.contentWindow; page = { path: w.location.pathname, ready: w.document.readyState, line: !!w.document.getElementById('oldAppLine')," +
          "     app: !!w.TakeoffApp, started: !!w.__pttMainStarted }; } catch (e) { page = { error: String(e) }; }" +
          "   b.r = { ok: r.ok, why: r.why || '', via: r.via, at: at(), bar: (document.getElementById('ptfSay') || {}).textContent || '', page }; }," +
          "   null, { title: 'A900 Made Up (e2e)' });" +
          " return true; })()");
        await p.until("!!window.__b1.r", 100000);
        await sleep(600);
        const out = await p.eval("(async () => ({ r: window.__b1.r, bar: window.__b1.bar, pages: window.__b1.pages.map((x) => { const y = Object.assign({}, x); delete y.k; return y; })," +
          " open: !!document.getElementById('ptfFrame'), guarded: window.__b1.guarded, asked: window.__b1.asked," +
          " shell: (document.getElementById('ptfShell') || {}).className || '' }))()");
        seen.push({ scene: sc.name, out });
        const r = out.r;
        if (sc.expect === "ok") {
          check(sc.name + ": the plan posted (ok), nothing said early", r.ok === true && !out.bar.some((x) => x.text === OLD_APP || x.text === NOT_STARTED), JSON.stringify(out));
          check(sc.name + ": a working page - TakeoffApp there when the ready came" + (sc.dir ? ", main.js's first line marked" : ""),
            r.page && r.page.app === true && (!sc.dir || r.page.started === true) && r.page.line === false, JSON.stringify(r.page));
          if (sc.slow) {
            // the takeoff app's page there with main.js not run yet, from its first sighting to the program running (or
            // the ready): talk() looked at it every PEEK_MS meanwhile and said nothing. (The frame's page waits for the
            // takeoff worker, whose install waits for the held file; the page then stands "interactive" while the worker
            // asks the network for the held file again, up to its own NET_TIMEOUT_MS of 2.5 s before its cache - so
            // about five looks)
            const app = out.pages.filter((x) => x.path === "/takeoff/index.html");
            const idle = app.find((x) => !x.app && !x.started);
            const run = app.find((x) => x.app || x.started);
            const span = idle ? (run ? run.at : r.at) - idle.at : 0;
            check(sc.name + ": posted only after the held file (" + SLOW_MS / 1000 + " s)", r.at >= SLOW_MS, JSON.stringify({ at: r.at }));
            const need = sc.span || 4 * PEEK_MS;
            check(sc.name + ": its page stood there with main.js not run yet for several looks (" + span + " ms, at least " + need + "), nothing said",
              span >= need, JSON.stringify(out.pages));
          }
        } else {
          const words = sc.expect === "old_app" ? OLD_APP : NOT_STARTED;
          const said = out.bar.find((x) => x.text === words);
          check(sc.name + ": why " + sc.expect + " within " + SAID_WITHIN_MS / 1000 + " s (never the 90 s wait)", r.ok === false && r.why === sc.expect && r.at < SAID_WITHIN_MS, JSON.stringify(r));
          check(sc.name + ": its words on the frame's bar as it ended", r.bar === words && !!said, JSON.stringify({ bar: r.bar, seen: out.bar }));
          check(sc.name + ": the frame closed", out.open === false, JSON.stringify({ open: out.open }));
          if (sc.busy) {
            // (closeIfIdle asks the guards and refuses on this one's answer; the early close never asks them)
            check(sc.name + ": closed although a save was being kept - at once, the busy guard never asked (never the hand-over's closeIfIdle)",
              out.guarded === true && out.asked === 0 && out.open === false, JSON.stringify({ guarded: out.guarded, asked: out.asked, open: out.open }));
          }
          check(sc.name + ": the page as found - the takeoff app's page, loaded, " +
            (sc.marked ? "main.js's first line marked and no TakeoffApp (it threw)" : "main.js never ran") + (sc.expect === "old_app" ? ", its own line there" : ", no line"),
            r.page && r.page.path === "/takeoff/index.html" && r.page.app === false && r.page.started === !!sc.marked && r.page.line === (sc.expect === "old_app"),
            JSON.stringify(r.page));
        }
      } finally {
        try { await cdp.send("Target.closeTarget", { targetId: p.targetId }); } catch (e) { /* gone */ }
      }
    }
  } finally {
    try { proc.kill(); } catch (e) { /* */ }
    server.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ ok: !failed.length, passed: results.length - failed.length, failed: failed.length, results: failed,
    timeline: seen.map((s) => ({ scene: s.scene, why: s.out.r && (s.out.r.why || "ok"), at: s.out.r && s.out.r.at, bar: s.out.bar,
      pages: s.out.pages.map((x) => x.at + " " + (x.error ? "unreadable" : x.path + " " + x.ready + (x.app ? " app" : "") + (x.started ? " started" : ""))) })) }, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
