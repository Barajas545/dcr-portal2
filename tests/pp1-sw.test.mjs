// One version per page load (site/sw.js v13; DCR Desktop 2 docs/PORTAL-PARITY.md §6.4, §11.1 PP1: "a page load wholly
// old or wholly new, also on a line where every second request is never answered"). A made-up site of eight files whose
// words say their version; a phone that has version 13 whole; and a line that answers, stalls or fails. The worker's
// own numbers are run 25 times faster (SLOW_MS 100 ms, SILENT_MS 800 ms).
import { test } from "node:test";
import assert from "node:assert/strict";
import { swWorld, SW_SOURCE } from "./sw-engine.mjs";

const FILES = ["js/config.js", "js/common2.js", "js/pages/shell.js", "js/pages/project.js", "js/map/project-tabs.js", "js/pages/layers.js", "css/styles.css"];
const LATER = "js/pages/project-tasks.js";            // a tab's file, fetched when it is opened
const NEVER_KEPT = "js/pages/project-money.js";       // not on the worker's list
const PAGE = "project.html";
const SLOW = 100, SILENT = 800;

const source = (v) => {
  const s = SW_SOURCE.replace(/^const CACHE = "dcr-portal2-v\d+";$/m, 'const CACHE = "dcr-portal2-v' + v + '";')
    .replace("const SLOW_MS = 2500;", "const SLOW_MS = " + SLOW + ";").replace("const SILENT_MS = 20000;", "const SILENT_MS = " + SILENT + ";");
  assert.ok(s.includes("SLOW_MS = " + SLOW + ";") && s.includes("SILENT_MS = " + SILENT + ";"));
  return s;
};
const siteOf = (v) => (path) => (path === "sw.js" ? source(v) : path + " of v" + v);

/** A phone with version 13 whole, its worker running. */
async function phone() {
  const w = swWorld();
  w.net.site = siteOf(13);
  const sw = w.start(source(13));
  await sw.fire("install", {});
  await sw.fire("activate", {});
  w.net.calls.length = 0;
  return { w, sw };
}
const verOf = (r) => { const m = / of v(\d+)$/.exec(r.words); return m ? Number(m[1]) : null; };

/** Opens a page as a browser does: its HTML, then its files; then (all here) the page says it started. */
async function load(w, sw, o) {
  const url = w.scope + PAGE + "?id=7";
  const p = w.page(url);
  const from = Date.now();
  const named = !(o && o.unnamed);
  const html = await sw.get(url, "navigate", { resultingClientId: named ? p.id : "" });
  const files = await Promise.all(FILES.map((f) => sw.get(w.scope + f, "cors", { clientId: p.id }).then((r) => r.out, () => null)));
  const all = [html.out].concat(files);
  const out = { p, ms: Date.now() - from, all, versions: Array.from(new Set(all.filter((a) => a && a.ok).map(verOf))), whole: all.every((a) => a && a.ok) };
  if (p.moved.length && !(o && o.second)) { w.pages.delete(p.id); return Object.assign(await load(w, sw, { second: true }), { again: true, first: out }); }
  if (out.whole) await sw.fire("message", { data: { type: "dcr2-started" }, source: { id: p.id } });
  return out;
}
const tab = async (w, sw, p, f) => { const r = await sw.get(w.scope + f, "cors", { clientId: p.id }).catch(() => null); return r && r.out; };

test("a good line: everything fresh, kept as it comes", async () => {
  const { w, sw } = await phone();
  const l = await load(w, sw);
  assert.deepEqual([l.whole, l.versions, l.p.moved], [true, [13], []]);
  assert.ok(l.all.every((a) => a.from === "net"));
});

test("no line, and a line that never answers: the kept page, whole; the silent line costs 2.5 seconds once, not per file", async () => {
  for (const how of ["offline", "never", "stall"]) {
    const { w, sw } = await phone();
    if (how === "offline") w.net.offline = true; else w.net.line = () => how;
    const l = await load(w, sw);
    assert.deepEqual([l.whole, l.versions], [true, [13]], how);
    assert.ok(l.ms < SLOW * 1.9, how + ": " + l.ms + " ms");
    if (how !== "offline") assert.ok(l.ms >= SLOW * 0.9, how + ": it waited its time (" + l.ms + " ms)");
  }
});

test("a line where every second request is never answered: wholly old or wholly new, whatever half answers, before and after a publish, and within its time", async () => {
  let old = 0, fresh = 0, again = 0;
  for (const served of [13, 14]) {
    for (let mask = 0; mask < 10; mask++) {
      const { w, sw } = await phone();
      w.net.site = siteOf(served);
      let n = mask;                          // which half: alternating from a different start, and by file for the later ones
      w.net.line = mask < 2 ? () => (n++ % 2 ? "ok" : "never") : (url) => ((url.length * (mask + 3) + mask) % 2 ? "ok" : "never");
      const l = await load(w, sw);
      assert.ok(l.whole, "served v" + served + ", mask " + mask + ": every file came");
      assert.equal(l.versions.length, 1, "served v" + served + ", mask " + mask + ": one version, not " + l.versions.join(" and "));
      assert.ok(l.versions[0] === 13 || l.versions[0] === served);
      const ms = l.again ? l.first.ms + l.ms : l.ms;
      assert.ok(ms < SLOW * 3, "served v" + served + ", mask " + mask + ": " + ms + " ms");
      if (l.versions[0] === 14) fresh += 1; else old += 1;
      if (l.again) { again += 1; assert.equal(l.p.moved.length, 0, "opened again once"); }
      // nothing of the newer version got into the older one's set
      for (const [k, v] of w.stores.get("dcr-portal2-v13")) if (/ of v/.test(v.words || "")) assert.equal(verOf(v), 13, k);
    }
  }
  assert.ok(old > 0 && again > 0, "both ways were taken (" + [old, fresh, again].join(", ") + ")");
});

test("just after a publish on a good line: the new version at once, whole, and none of it goes into the old set", async () => {
  const { w, sw } = await phone();
  w.net.site = siteOf(14);
  const l = await load(w, sw);
  assert.deepEqual([l.whole, l.versions, l.again], [true, [14], undefined]);
  for (const [k, v] of w.stores.get("dcr-portal2-v13")) if (/ of v/.test(v.words || "")) assert.equal(verOf(v), 13, k);
});

test("a page that has started is never opened again; its later tabs are of its own version, also after a publish and under the next worker", async () => {
  const { w, sw } = await phone();
  const l = await load(w, sw);
  assert.equal(verOf(await tab(w, sw, l.p, LATER)), 13);
  // a publish while the page is open: the old worker first
  w.net.site = siteOf(14);
  await new Promise((r) => setTimeout(r, 5));
  const fresh = w.start(source(13));                                     // (this worker was stopped and started again: its memory is empty)
  assert.equal(verOf(await tab(w, fresh, l.p, LATER)), 13, "the site serves v14 now: the kept one of the page's version");
  // the next worker takes over: the former set stays for the open page
  const next = w.start(source(14), { replaces: true });
  await next.fire("install", {});
  await next.fire("activate", {});
  assert.ok(w.stores.has("dcr-portal2-v13") && w.stores.has("dcr-portal2-v14"));
  assert.equal(verOf(await tab(w, next, l.p, LATER)), 13);
  assert.deepEqual(l.p.messages, []);
  // a file nobody kept: the page is told, and gets no file of another version
  const m = await tab(w, next, l.p, NEVER_KEPT);
  assert.equal(m.ok, false);
  assert.deepEqual(l.p.messages.map((x) => x.type), ["dcr2-old-page"]);
  assert.deepEqual(l.p.moved, [], "never by itself");
  // a new page is the new version; when the old one is closed its set goes
  const l2 = await load(w, next);
  assert.deepEqual(l2.versions, [14]);
  w.pages.delete(l.p.id);
  const notes = w.stores.get("dcr-portal2-loads");
  for (const [k, v] of notes) { const d = JSON.parse(v.words); d.at -= 120000; notes.set(k, new w.Answer(JSON.stringify(d))); }   // two minutes later
  await load(w, next);
  assert.deepEqual(Array.from(w.stores.keys()).sort(), ["dcr-portal2-loads", "dcr-portal2-v14"]);
});

test("a tab opened on a silent line: 2.5 seconds for its first file, none for the next ones; a file this phone does not have is given up after a time without a byte", async () => {
  const { w, sw } = await phone();
  const l = await load(w, sw);
  w.net.line = () => "never";
  let t = Date.now();
  assert.equal(verOf(await tab(w, sw, l.p, LATER)), 13);
  assert.ok(Date.now() - t < SLOW * 1.9);
  t = Date.now();
  assert.equal(verOf(await tab(w, sw, l.p, "js/pages/project-files.js")), 13);
  assert.ok(Date.now() - t < SLOW * 0.6, "it did not wait again");
  t = Date.now();
  assert.equal(await tab(w, sw, l.p, NEVER_KEPT), null);
  assert.ok(Date.now() - t < SILENT * 2.6, "it ended");
  w.net.line = null;
  assert.equal(verOf(await tab(w, sw, l.p, NEVER_KEPT)), 13, "asked again on a good line, it comes");
});

test("a page this phone never opened: waited for, not refused; a slow answer of its files is taken", async () => {
  const w = swWorld();
  w.net.site = siteOf(13);
  const sw = w.start(source(13));                                        // nothing kept
  w.net.line = (url) => (/project\.html|js\//.test(url) ? 160 : "ok");   // slower than SLOW_MS
  const l = await load(w, sw);
  assert.deepEqual([l.whole, l.versions], [true, [13]]);
});

test("a browser that names no client while a page is opened (an older Safari): the first file claims the load, and the rule holds", async () => {
  const { w, sw } = await phone();
  w.net.site = siteOf(14);
  let n = 0;
  w.net.line = (url) => (/html|sw\.js/.test(url) ? "ok" : n++ % 2 ? "ok" : "never");
  const l = await load(w, sw, { unnamed: true });
  assert.ok(l.whole);
  assert.deepEqual(l.versions, [13]);
  assert.ok(l.again);
});

test("a worker replaces another only with a whole set: a file that does not come, or a newer publish meanwhile, fails its install; the first worker of a phone takes what it gets", async () => {
  const { w } = await phone();
  w.net.site = siteOf(14);
  w.net.line = (url) => (/layers\.js$/.test(url) ? "fail" : "ok");
  await assert.rejects(w.start(source(14), { replaces: true }).fire("install", {}));
  w.net.line = null;
  const late = w.start(source(14), { replaces: true });
  w.net.site = (p) => (p === "sw.js" ? source(15) : siteOf(14)(p));
  await assert.rejects(late.fire("install", {}), /another version/);
  const w2 = swWorld();
  w2.net.site = siteOf(13);
  w2.net.line = (url) => (/layers\.js$/.test(url) ? "fail" : "ok");
  await w2.start(source(13)).fire("install", {});
  const kept = w2.stores.get("dcr-portal2-v13");
  assert.ok(kept.has(w2.scope + "js/pages/shell.js") && !kept.has(w2.scope + "js/pages/layers.js"));
});

test("the worker's own file is never answered by it; the version line is the first thing in the file", async () => {
  const { w, sw } = await phone();
  assert.equal((await sw.get(w.scope + "sw.js", "cors")).responded, false);
  assert.ok(SW_SOURCE.indexOf("const CACHE = ") < 400);
  assert.match(SW_SOURCE, /^const SLOW_MS = 2500;$/m);
  assert.match(SW_SOURCE, /^const SILENT_MS = 20000;$/m);
});
