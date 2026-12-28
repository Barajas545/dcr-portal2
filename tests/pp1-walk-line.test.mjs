// The headless walks and the live database (DCR Desktop 2 docs/PORTAL-PARITY.md §11.1): did the stand-in database's script
// not come, the page would load the real library and call the project it is built for. The walks' browser finds no such
// host, and the walk ends with a word about it instead of a wait. No browser is started here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Page, NOT_LIVE } from "../tools/cdp.mjs";

const TOOLS = new URL("../tools/", import.meta.url), read = (f) => readFileSync(new URL(f, TOOLS), "utf8");

test("every browser a walk starts sends the live hosts nowhere", () => {
  assert.match(NOT_LIVE, /^--host-resolver-rules=/);
  for (const host of ["*.supabase.co", "*.supabase.in"]) assert.ok(NOT_LIVE.includes("MAP " + host + " ~NOTFOUND"), host);
  const starts = readdirSync(TOOLS).filter((f) => /\.mjs$/.test(f) && /--remote-debugging-port/.test(read(f)));
  assert.ok(starts.includes("cdp.mjs"));
  for (const f of starts) {
    const s = read(f), from = s.indexOf("spawn(exe, ["), args = s.slice(from, s.indexOf("]", from));
    assert.ok(from > 0 && (/\bNOT_LIVE\b/.test(args) || /MAP \*\.supabase\.co ~NOTFOUND, MAP \*\.supabase\.in ~NOTFOUND/.test(args)), f);
  }
});

test("a page whose stand-in database did not load: the walk says so at once; another file that is missing is not that", async () => {
  const cdp = { handlers: new Set(), async send(method) {
    if (method === "Page.navigate") setTimeout(() => tell("Page.loadEventFired", {}), 1);
    return { result: { value: null } };
  } };
  const tell = (method, params) => cdp.handlers.forEach((h) => h({ method, params, sessionId: "s" }));
  const failed = (url) => tell("Log.entryAdded", { entry: { level: "error", source: "network", text: "Failed to load resource: net::ERR_EMPTY_RESPONSE", url } });
  const p = new Page(cdp, "s", "one"), base = "http://127.0.0.1:1";
  await p.goto(base + "/a.html", 0);
  failed(base + "/img/none.png");
  await assert.rejects(p.until("false", 1), /timed out waiting/);
  failed(base + "/__dev/fake-supabase.js");
  await assert.rejects(p.until("false", 5000), /stand-in database's script did not load.*a\.html/);
  await p.goto(base + "/b.html", 0);                                       // (the next page is another one)
  const next = p.goto(base + "/c.html", 5);
  failed(base + "/__dev/fake-supabase.js");
  await assert.rejects(next, /stand-in database's script did not load.*c\.html/);
});
