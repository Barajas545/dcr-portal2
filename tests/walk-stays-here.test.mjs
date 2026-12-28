// The headless walks and the other programs of the PC they run on: a mail link a walk pressed went on to Windows, and a new
// message opened in the person's own mail program. The walks' pages keep every such address to themselves. No browser is
// started here (the ways out themselves were tried in Chrome, with an address no program answers).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { newPage, STAYS_HERE } from "../tools/cdp.mjs";

const TOOLS = new URL("../tools/", import.meta.url), read = (f) => readFileSync(new URL(f, TOOLS), "utf8");

/** A window as small as the guard needs it: links with an address, a click that travels to the window first. */
function windowOf() {
  const went = [], heard = [], listeners = { click: [], navigate: [] };
  class HTMLElement {
    constructor() { this.own = []; }
    addEventListener(type, f) { this.own.push(f); }
    closest() { return this; }
    click() {
      const e = { target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      if (this.isConnected) listeners.click.forEach((f) => f(e));
      this.own.splice(0).forEach((f) => f(e));
      heard.push(this.href);
      if (!e.defaultPrevented) went.push(this.href);
    }
  }
  class HTMLAnchorElement extends HTMLElement { constructor(href, isConnected) { super(); this.href = href; this.isConnected = isConnected; } }
  const w = { HTMLElement, HTMLAnchorElement, String, RegExp, went, heard,
    addEventListener: (type, f) => listeners[type].push(f), open: (u) => { went.push(u); return {}; },
    navigation: { addEventListener: (type, f) => listeners[type].push(f) } };
  w.window = w;
  w.go = (url) => { const e = { destination: { url }, cancelable: true, stopped: false, preventDefault() { this.stopped = true; } }; listeners.navigate.forEach((f) => f(e)); if (!e.stopped) went.push(url); };
  runInNewContext(STAYS_HERE, w);
  return w;
}

test("a mail, phone, text or Office address never leaves the page, however it is pressed; its click is still heard", () => {
  const w = windowOf(), OUT = ["mailto:parker@example.com?subject=a", "tel:+18055550123", "sms:+18055550123?&body=x", "ms-word:ofe|u|https://x.example/a.docx", "MAILTO:b@example.com"];
  for (const u of OUT) {
    new w.HTMLAnchorElement(u, true).click();
    new w.HTMLAnchorElement(u, false).click();
    assert.equal(w.open(u), null, u);
    w.go(u);
  }
  assert.deepEqual(w.went, []);
  assert.equal(w.heard.length, 2 * OUT.length);
  assert.equal(w.window.__handedOut.length, 4 * OUT.length);
});

test("the pages' own addresses go where they went before", () => {
  const w = windowOf(), IN = ["https://portal.example/pm.html", "http://127.0.0.1:1/a", "blob:http://127.0.0.1:1/x", "data:text/plain,a", "about:blank"];
  for (const u of IN) { new w.HTMLAnchorElement(u, true).click(); new w.HTMLAnchorElement(u, false).click(); w.open(u); w.go(u); }
  assert.equal(w.went.length, 4 * IN.length);
  assert.equal(w.window.__handedOut, undefined);
});

test("every page a walk opens has the guard, before the page's own script", async () => {
  const sent = [], cdp = { handlers: new Set(), async send(method, params) { sent.push([method, params]); return { targetId: "t", sessionId: "s", browserContextId: "c" }; } };
  await newPage(cdp, "one", null, true);
  assert.ok(sent.some(([m, p]) => m === "Page.addScriptToEvaluateOnNewDocument" && p.source === STAYS_HERE));
  for (const f of readdirSync(TOOLS).filter((f) => /\.mjs$/.test(f))) {
    const s = read(f), opens = s.split(/send\("Target\.createTarget"/).length - 1, kept = s.split("{ source: STAYS_HERE }").length - 1;
    assert.ok(kept >= opens, f + ": opens " + opens + " pages, " + kept + " with the guard");
  }
});
