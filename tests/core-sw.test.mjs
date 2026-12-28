// The service worker (site/sw.js, BLUEPRINT 2.2.6) run in a node vm with a small imitation of the
// worker globals: what it keeps, under which key, and what it never keeps.
//  - a sign-in form sent by the browser itself (index.html?email=…&password=…) is never stored;
//  - the site's own files are kept under their path (a page with ?id= falls back to its one copy);
//  - every pinned jsDelivr library the site loads (scoped packages included) is kept and used first;
//  - *.supabase.co and non-GET requests are never touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { swWorld } from "./sw-engine.mjs";
import { NOT_KEPT } from "./sw-not-kept.mjs";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const SRC = readFileSync(join(SITE, "sw.js"), "utf8");
const ORIGIN = "https://portal.example.test";
const CACHE = /const CACHE = "([^"]+)"/.exec(SRC)[1];          // the worker's own cache name (bumped per release)

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

/** A worker on a phone of its own (tests/sw-engine.mjs): Cache Storage in memory, a line that answers 200 (or fails when offline). */
function worker() {
  const w = swWorld({ scope: ORIGIN + "/" });
  const sw = w.start();
  return { stores: w.stores, net: w.net, fire: sw.fire, get: sw.get, ctx: { caches: w.caches } };
}

test("sw: a sign-in sent by the browser itself is never stored, only the page's path is", async () => {
  const w = worker();
  await w.fire("install", {});
  await w.fire("activate", {});
  const url = ORIGIN + "/index.html?email=field%40example.com&password=Made-up-Pass-2026";
  const r = await w.get(url, "navigate");
  assert.ok(r.responded);
  const kept = Array.from(w.stores.get(CACHE).keys());
  assert.ok(kept.every((k) => !/password=|email=/.test(k)), kept.join("\n"));
  assert.ok(kept.every((k) => !new URL(k).search), "no key carries a query string");
  assert.ok(kept.includes(ORIGIN + "/index.html"));
});

test("sw: offline, a page with ?id= gets the one kept copy of its path", async () => {
  const w = worker();
  await w.get(ORIGIN + "/project.html?id=268", "navigate");
  w.net.offline = true;
  const r = await w.get(ORIGIN + "/project.html?id=999&tab=journal", "navigate");
  assert.equal(r.out.url, ORIGIN + "/project.html?id=268");
});

test("sw: an older worker's copies with a query string are dropped on activate", async () => {
  const w = worker();
  const c = w.ctx.caches;
  const cache = await c.open(CACHE);
  await cache.put(ORIGIN + "/index.html?email=a%40b.c&password=x", { ok: true });
  await cache.put(ORIGIN + "/board.html", { ok: true });
  await cache.put("https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js", { ok: true });
  await w.fire("activate", {});
  const kept = Array.from(w.stores.get(CACHE).keys());
  assert.deepEqual(kept.sort(), [ORIGIN + "/board.html", "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"].sort());
});

test("sw: every pinned jsDelivr library the site loads is kept (scoped packages too) and used first", async () => {
  const urls = new Set();
  for (const f of walk(SITE)) {
    if (!/\.(html|m?js)$/.test(f)) continue;
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/[^"'\s`)]+/g)) urls.add(m[0]);
    // sb.js builds its URL from the version constant
    const v = /SUPABASE_JS_VERSION = "(\d+\.\d+\.\d+)"/.exec(src);
    if (v) urls.add("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@" + v[1] + "/dist/umd/supabase.js");
  }
  const lib = Array.from(urls).filter((u) => /@\d+\.\d+\.\d+\//.test(u));
  assert.ok(lib.some((u) => u.includes("@supabase/supabase-js@")), "supabase-js is among them");
  for (const u of lib) {
    const w = worker();
    const first = await w.get(u);
    assert.ok(first.responded, u + ": the worker must keep it");
    w.net.offline = true;
    const again = await w.get(u);
    assert.ok(again.responded && again.out && again.out.url === u, u + ": the kept copy answers offline");
  }
});

test("sw: the database and non-GET requests are never touched; an unpinned CDN path is not kept", async () => {
  const w = worker();
  assert.equal((await w.get("https://abcdefghijklmnop.supabase.co/rest/v1/projects?select=*")).responded, false);
  assert.equal((await w.fire("fetch", { request: { url: ORIGIN + "/index.html", method: "POST", mode: "navigate" } })).responded, false);
  assert.equal((await w.get("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js")).responded, false);
  assert.equal((await w.get("https://cdn.jsdelivr.net/gh/someone/repo@1.0.0/x.js")).responded, false);
});

test("sw: every precached page comes with everything it loads (stylesheets, its whole static import graph): a cold start offline works; every precached file exists", async () => {
  const shell = JSON.parse("[" + /const SHELL = \[([\s\S]*?)\];/.exec(SRC)[1].replace(/\/\/[^\n]*/g, "").replace(/,\s*$/, "") + "]");
  for (const f of shell) if (f !== "./") assert.ok(statSync(join(SITE, f)).isFile(), f + " exists");
  const need = new Set();
  const local = (u) => !/^(https?:|data:|\/\/)/.test(u);
  function mod(rel) {
    if (need.has(rel)) return;
    need.add(rel);
    const src = readFileSync(join(SITE, rel), "utf8");
    for (const m of src.matchAll(/(?:^|[;\n])\s*(?:import|export)\s+(?:[^'"]*?from\s+)?["']([^"']+)["']/g)) {
      if (m[1].startsWith(".")) mod(new URL(m[1], "https://x/" + rel).pathname.slice(1));
    }
  }
  for (const page of shell.filter((f) => f.endsWith(".html"))) {
    const html = readFileSync(join(SITE, page), "utf8");
    for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) if (local(m[1])) mod(m[1]);
    for (const m of html.matchAll(/<link\b[^>]*>/g)) {
      const href = /\bhref="([^"]+)"/.exec(m[0]);
      if (/\brel="stylesheet"/.test(m[0]) && href && local(href[1])) need.add(href[1]);
    }
  }
  const missing = Array.from(need).filter((f) => !shell.includes(f)).sort();
  assert.deepEqual(missing, [], "add these to SHELL in site/sw.js");
});

test("sw: every module the project page can load is kept ahead, or is on the named list of those that are not, with its reason", () => {
  const shell = JSON.parse("[" + /const SHELL = \[([\s\S]*?)\];/.exec(SRC)[1].replace(/\/\/[^\n]*/g, "").replace(/,\s*$/, "") + "]");
  const seen = new Set();
  // import … from, export … from and import("…"), all written with a plain string (nothing else is used: a computed one could not be followed)
  (function mod(rel) {
    if (seen.has(rel)) return;
    seen.add(rel);
    const src = readFileSync(join(SITE, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
    for (const m of src.matchAll(/\bimport\(([^)]*)\)/g)) {
      const lit = /^\s*["']([^"']+)["']\s*$/.exec(m[1]);
      assert.ok(lit, rel + ": import(" + m[1] + ") is written with a plain string");
      if (lit[1].startsWith(".")) mod(new URL(lit[1], "https://x/" + rel).pathname.slice(1));
    }
    for (const m of src.matchAll(/(?:^|[;\n])\s*(?:import|export)\s+(?:[^'"]*?from\s+)?["']([^"']+)["']/g)) if (m[1].startsWith(".")) mod(new URL(m[1], "https://x/" + rel).pathname.slice(1));
  })("js/pages/project.js");
  const neither = Array.from(seen).filter((f) => !shell.includes(f) && !(f in NOT_KEPT)).sort();
  assert.deepEqual(neither, [], "add each to SHELL in site/sw.js or to tests/sw-not-kept.mjs with its reason");
  for (const f of Object.keys(NOT_KEPT)) {
    assert.ok(seen.has(f), f + ": still loaded by the project page (else take it off the list)");
    assert.ok(!shell.includes(f), f + " is on both lists");
    assert.ok(NOT_KEPT[f].length > 10, f + " has its reason");
  }
  // every module of money is on the second list: none is kept ahead on a phone
  for (const f of seen) if (/(money|invoice|payment|expense|ledger|cost|bill|books)/.test(f.replace("js/money-mask.js", "").replace("js/scrub-money.js", ""))) assert.ok(f in NOT_KEPT, f + " is money code: never kept ahead");
});

test("sw: a new cache name keeps the pinned CDN libraries an older dcr-portal2-* cache held (an update visit, then a cold start offline)", async () => {
  const w = worker();
  const SB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js";
  const LEAF = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js";
  const OLD = "dcr-portal2-v0-test";
  assert.notEqual(OLD, CACHE);
  const old = await w.ctx.caches.open(OLD);
  await old.put(SB, { ok: true, type: "cors", url: SB, from: "old" });
  await old.put(LEAF, { ok: true, type: "cors", url: LEAF, from: "old" });
  await old.put(ORIGIN + "/board.html", { ok: true, type: "basic", url: ORIGIN + "/board.html", from: "old" });
  const theirs = await w.ctx.caches.open("dcr-portal-v9");              // the old portal's: never touched
  await theirs.put(ORIGIN + "/x.html", { ok: true });
  w.net.offline = true;                                                  // nothing can be fetched again
  await w.fire("install", {});
  await w.fire("activate", {});
  assert.ok(!w.stores.has(OLD), "the older cache is gone");
  assert.ok(w.stores.has("dcr-portal-v9"), "the old portal's cache is left alone");
  const kept = w.stores.get(CACHE);
  assert.equal(kept.get(SB) && kept.get(SB).from, "old", "supabase-js moved into " + CACHE);
  assert.equal(kept.get(LEAF) && kept.get(LEAF).from, "old", "Leaflet moved too");
  assert.ok(!kept.has(ORIGIN + "/board.html") || kept.get(ORIGIN + "/board.html").from !== "old", "the site's own files are not copied (fetched fresh)");
  const r = await w.get(SB, "cors");
  assert.ok(r.responded && r.out && r.out.from === "old", "offline: the library answers from the new cache");
});

test("sw: install keeps supabase-js itself (the address js/sb.js loads)", async () => {
  const sbSrc = readFileSync(join(SITE, "js", "sb.js"), "utf8");
  const v = /SUPABASE_JS_VERSION = "(\d+\.\d+\.\d+)"/.exec(sbSrc)[1];
  const want = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@" + v + "/dist/umd/supabase.js";
  const pre = /const PINNED_PRECACHE = \[([\s\S]*?)\];/.exec(SRC);
  assert.ok(pre && pre[1].includes('"' + want + '"'), "PINNED_PRECACHE names " + want);
  const w = worker();
  await w.fire("install", {});
  assert.ok(w.stores.get(CACHE).has(want), "kept at install");
  assert.ok(w.net.calls.includes(want));
  const calls = w.net.calls.length;
  w.net.offline = true;
  const r = await w.get(want, "cors");
  assert.ok(r.responded && r.out && r.out.url === want, "used first, offline too");
  assert.equal(w.net.calls.length, calls, "no second download");
});

test("sw: the Accounting page and its money-message modules stay OUT of the offline list (the Books program, release B; S13)", () => {
  const shell = JSON.parse("[" + /const SHELL = \[([\s\S]*?)\];/.exec(SRC)[1].replace(/\/\/[^\n]*/g, "").replace(/,\s*$/, "") + "]");
  for (const f of ["books-home.html", "js/pages/books-home.js", "js/pages/ask-approval.js", "js/pages/tell-payee.js", "js/pages/money-templates.js",
    "js/pages/books-nav.js", "js/repo/books-home.js", "js/repo/money-messages.js", "js/map/books-home.js", "js/map/money-messages.js",
    "accounting.html", "js/pages/accounting.js", "js/repo/books.js", "js/map/books.js"]) {
    assert.ok(!shell.includes(f), f + " is not precached");
  }
  assert.equal(CACHE, "dcr-portal2-v13", "the cache name (v13: the project page is Desktop's, one version per page load; v12: an admin's assistant reads the company's records; v11: plans for everyone, the prices left out, saves by the upload switch; v10: adding, removing and bringing back shoots; v9: the job's place and the files icon on the shoot schedule; v8: the photo files in the Office OneDrive; v7: the photo files; v6: the shoot schedule; v5: the takeoff frame; v4: check-off notes) - the Books pages never changed it");
});

test("sw v9 (DCR Desktop 2 docs/PHOTO-SHOOT-EDITS.md §1.4): the pictures' module is kept for a cold start; no picture, address or Storage answer ever is", () => {
  const shell = JSON.parse("[" + /const SHELL = \[([\s\S]*?)\];/.exec(SRC)[1].replace(/\/\/[^\n]*/g, "").replace(/,\s*$/, "") + "]");
  assert.ok(shell.includes("js/shoot-pictures.js"), "shoots.html's new module is in the list");
  assert.ok(shell.includes("js/repo/projects.js") && shell.includes("js/repo/files.js"), "and what it reads through");
  assert.ok(!shell.some((f) => /^(https?:|blob:|data:)/.test(f)), "only the site's own files");
  assert.match(SRC, /if \(\/\\\.supabase\\\.\(co\|in\|net\)\$\/i\.test\(url\.hostname\)\) return;/, "Storage's signed links are never answered or kept by the worker");
});
