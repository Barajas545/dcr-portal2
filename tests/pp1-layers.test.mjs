// The one owner of Back on the project page (site/js/pages/layers.js, DCR Desktop 2 docs/PORTAL-PARITY.md §3.2), run
// over a made-up browser history whose go() answers later, as a real one does: Back closes the top layer only, a layer
// that says no (or asks) keeps its step, a link straight into a line has the job's page under it, a reload over an open
// layer starts again from the page's own step - and no other file of the page adds a step to the history.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { makeLayers } from "../site/js/pages/layers.js";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const later = (ms) => new Promise((r) => setTimeout(r, ms || 60));
const PAGE = "https://portal.example.test/project.html?id=9";

/** A window with a history of its own. before: the pages one came from. */
function browser(href, state) {
  const listeners = {};
  const entries = [{ href: "https://portal.example.test/board.html", state: null, doc: "board" }, { href: href || PAGE, state: state || null, doc: "page" }];
  let at = 1;
  const win = {
    URL, setTimeout, clearTimeout,
    left: false,
    addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); },
    location: { get href() { return entries[at].href; } },
    history: {
      get state() { return entries[at].state; },
      get length() { return entries.length; },
      pushState(st, t, u) { entries.splice(at + 1); entries.push({ href: u || entries[at].href, state: st, doc: entries[at].doc }); at += 1; },
      replaceState(st, t, u) { entries[at] = { href: u || entries[at].href, state: st, doc: entries[at].doc }; },
      go(n) {
        setTimeout(() => {
          const to = at + n;
          if (to < 0 || to >= entries.length) return;
          const was = entries[at].doc;
          at = to;
          if (entries[at].doc !== was) { win.left = true; return; }
          (listeners.popstate || []).forEach((fn) => fn({ state: entries[at].state }));
        }, 1);
      },
      back() { win.history.go(-1); },
    },
    entries, at: () => at,
  };
  return win;
}

test("Back closes the top layer and nothing else; the last Back leaves the page", async () => {
  const win = browser();
  const L = makeLayers(win);
  await L.start();
  const shut = [];
  for (const name of ["section", "line", "sheet", "viewer"]) L.open({ name, close: () => shut.push(name) });
  assert.equal(L.depth(), 4);
  assert.equal(win.history.state.dcrLayer, 4);
  for (const want of [["viewer"], ["viewer", "sheet"], ["viewer", "sheet", "line"], ["viewer", "sheet", "line", "section"]]) {
    win.history.back(); await later();
    assert.deepEqual(shut, want);
    assert.equal(win.left, false, "still on the page");
  }
  assert.equal(L.depth(), 0);
  win.history.back(); await later();
  assert.equal(win.left, true, "nothing lies over the page: Back is the browser's");
});

test("a layer that closes itself takes its own step along, and every layer's over it", async () => {
  const win = browser();
  const L = makeLayers(win);
  await L.start();
  const shut = [];
  L.open({ name: "section", close: () => shut.push("section") });
  const line = L.open({ name: "line", close: () => shut.push("line") });
  L.open({ name: "sheet", close: () => shut.push("sheet") });
  await line.done();
  assert.deepEqual(shut, ["sheet", "line"], "the one on top first");
  assert.equal(L.top(), "section");
  assert.equal(win.history.state.dcrLayer, 1);
  assert.equal(line.isOpen(), false);
  await line.done();                                   // twice does nothing
  win.history.back(); await later();
  assert.deepEqual(shut, ["sheet", "line", "section"]);
  assert.equal(win.left, false);
});

test("a layer opened right after another one closed keeps the history straight", async () => {
  const win = browser();
  const L = makeLayers(win);
  await L.start();
  const a = L.open({ name: "group", close: () => {} });
  a.done();                                            // not waited for: its step is still on its way out
  let shut = 0;
  L.open({ name: "item", close: () => { shut += 1; } });
  await later();
  assert.equal(L.depth(), 1);
  assert.equal(win.history.state.dcrLayer, 1);
  win.history.back(); await later();
  assert.equal(shut, 1);
  assert.equal(win.left, false);
  // opened and closed before its step was ever made: no step too many is taken back
  const b = L.open({ name: "x", close: () => {} });
  b.done();
  const c = L.open({ name: "y", close: () => {} });
  const d = c.done();
  await d; await later();
  assert.equal(L.depth(), 0);
  assert.equal(win.left, false);
  assert.equal(win.location.href, PAGE);
});

test("what is typed is asked about: no keeps the layer and its step, yes closes it, and a second Back meanwhile never leaves the page", async () => {
  const win = browser();
  const L = makeLayers(win);
  await L.start();
  let answer = null, asked = 0, shut = 0, kept = 0;
  L.open({ name: "sheet", close: () => { shut += 1; }, kept: () => { kept += 1; },
    mayClose: () => { asked += 1; return new Promise((r) => { answer = r; }); } });
  win.history.back(); await later();
  assert.equal(asked, 1);
  assert.equal(win.history.state.dcrLayer, 1, "the step is there again while the question is open");
  win.history.back(); await later();
  assert.deepEqual([asked, shut, win.left], [1, 0, false], "asked once, nothing closed, nobody thrown out");
  assert.equal(win.history.state.dcrLayer, 1);
  answer(false); await later();
  assert.deepEqual([shut, kept, L.depth()], [0, 1, 1]);
  win.history.back(); await later();
  answer(true); await later();
  assert.deepEqual([shut, L.depth(), win.left], [1, 0, false]);
  assert.equal(depth(win), 0);
  // a plain no
  L.open({ name: "busy", mayClose: () => false, close: () => { shut += 1; } });
  win.history.back(); await later();
  assert.deepEqual([shut, L.depth(), win.history.state.dcrLayer], [1, 1, 1]);
});

test("a link from outside straight into a line has the job's page under it", async () => {
  const win = browser(PAGE + "&tab=estimates&item=5");
  const L = makeLayers(win);
  await L.start();
  L.open({ name: "line", words: { item: 5 }, close: () => {} });
  assert.equal(win.location.href, PAGE + "&tab=estimates&item=5");
  win.history.back(); await later();
  assert.equal(win.location.href, PAGE + "&tab=estimates", "Back: the page, without the line");
  assert.equal(win.left, false);
});

test("a reload over open layers starts from the page's own step again, with the address it had", async () => {
  const win = browser();
  const first = makeLayers(win);
  await first.start();
  first.open({ name: "section", close: () => {} });
  first.open({ name: "line", words: { item: 5 }, close: () => {} });
  assert.equal(win.at(), 3);
  // the page is loaded again: a new program, the same history
  const fresh = browser();
  fresh.entries.length = 0;
  win.entries.forEach((e) => fresh.entries.push(e));
  fresh.history.go(2); await later();
  assert.equal(fresh.history.state.dcrLayer, 2);
  const L = makeLayers(fresh);
  await L.start();
  assert.equal(L.depth(), 0);
  assert.equal(fresh.history.state.dcrLayer, undefined);
  assert.equal(fresh.location.href, PAGE + "&item=5", "what the address named can be opened again");
  L.open({ name: "line", words: { item: 5 }, close: () => {} });
  fresh.history.back(); await later();
  assert.equal(fresh.location.href, PAGE);
  assert.equal(fresh.left, false);
});

test("Forward into the step of a layer that is closed goes back again", async () => {
  const win = browser();
  const L = makeLayers(win);
  await L.start();
  L.open({ name: "sheet", close: () => {} });
  win.history.back(); await later();
  win.history.go(1); await later();
  assert.equal(L.depth(), 0);
  assert.equal(depth(win), 0);
  assert.equal(win.location.href, PAGE);
});
function depth(win) { return (win.history.state && win.history.state.dcrLayer) || 0; }

test("the page is told after every change (it writes its address again)", async () => {
  const win = browser();
  const L = makeLayers(win);
  await L.start();
  const seen = [];
  const stop = L.onChange((n) => seen.push(n));
  const a = L.open({ name: "a", close: () => {} });
  await a.done();
  L.open({ name: "b", close: () => {} });
  win.history.back(); await later();
  assert.deepEqual(seen, [1, 0, 1, 0]);
  stop();
  L.open({ name: "c", close: () => {} });
  assert.equal(seen.length, 4);
});

test("no other file of the project page adds a step to the history", () => {
  const dir = join(SITE, "js", "pages");
  const page = readdirSync(dir).filter((f) => /^(project|est-|shell|sheet|patience|layers|note-ticks|plan-buttons|file-viewer|file-drop|expense-dialog|new-project|task-form|uploads|menu|side-panel|thumb-bar|capture-bar|foot)/.test(f));
  assert.ok(page.includes("project.js") && page.includes("layers.js"));
  for (const f of page) {
    const src = readFileSync(join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
    if (f === "layers.js") continue;
    assert.ok(!/pushState\s*\(|history\.(back|go|forward)\s*\(/.test(src), f + ": the history belongs to layers.js");
  }
});
