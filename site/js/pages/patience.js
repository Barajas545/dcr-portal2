/* What a page says while an answer is on its way (DCR Desktop 2 docs/PORTAL-PARITY.md §6.4): on a job site nothing fails,
   everything waits. So no part of the page says "Loading" for ever:

   * bring(pane, opts): opens a part whose code is fetched when it is opened. While its file comes it says so; after
     SLOW_MS it says the signal is weak and offers "Try again"; when the file does not come it says that, with "Try
     again", and from the second time on "Open the page again" too (a browser may remember that a file failed).
   * watchWait(pane, promise, again): the same for the data of a part already drawn: a line over it after SLOW_MS, gone
     with the first answer. again() starts a fresh read and gives its promise back.
   * sayWhenSlow(promise, say): the same for one tap, whose answer has no pane of its own.
   * giveUp(promise, ms): an answer that has not come after ms is none: it fails as a request without an answer does.
     soon(promise, instead): what a form can do without for now (the names of the people): `instead` after SLOW_MS.
   * comeIn(line, opts): what a form chooses from (the people, the projects) comes into the form that is open already; its
     line says when that takes long, or that it did not come, with "Try again".
   * failHtml(ctx, error): what a part shows instead of its data when a read failed, with the same button. The page
     hears the button (data-again) and reads that part again.
   * The Portal was updated while this page was open, and this phone no longer has the open version's file: the service
     worker says so (dcr2-old-page), and the part offers "Open the page again" at once.
   * readFailed(ctx, pane, error, list): a failed read of a part, said the right way: over data that is on the screen
     (it stays: list is null) or in its place. readWell(pane) takes the line off with the next good one, and the line of
     a wait too. Such a line comes in over what somebody reads or writes, and leaves again: what they are at (the
     element with the keyboard, else one marked data-stay that is in view) stays where it is on the screen.
   * makeReads(): the order of one list's reads. An answer is left out only when a NEWER one is on the screen already:
     when the live channel joins, a second read starts, and it must not throw away the first one's good answer while it
     waits for its own. readAnew(pane, empty, read): that second read; while nothing is drawn yet it is watched too.

   Browser module; every text goes in as text. */

import { scrollerOf, finePointer } from "./rows.js";

/** Nobody looks at an unexplained "Loading…" longer than this (PP §6.4: the page's one number for "slow"). */
export const SLOW_MS = 2500;

const esc = function (v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
};

export const WEAK = "The signal is weak: still waiting for an answer.";

/** fn() puts a line over the pane, or takes it away: what a person is at in it does not move. over: the pane lies over the
    page, which stays as it is. */
function steady(pane, fn, over) {
  const on = document.activeElement, seen = function (n) { const r = n.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; };
  const at = (on && on !== pane && pane.contains(on) && !on.closest(".pj-slow") ? [on] : Array.from(pane.querySelectorAll("[data-stay]"))).find(seen);
  const y = at ? at.getBoundingClientRect().top : 0;
  fn();
  const by = at && pane.contains(at) ? at.getBoundingClientRect().top - y : 0, box = by ? scrollerOf(pane) : null;
  if (box && !(over && box === document.scrollingElement)) box.scrollTop += by;
}

/** A failed read, in words, with "Try again". ctx: the page's ({esc, errorText}). */
export function failHtml(ctx, err) {
  const say = ctx && typeof ctx.errorText === "function" ? ctx.errorText(err) : (err && err.message) || "Something went wrong.";
  return '<div class="pj-empty pj-fail" role="alert"><span>' + esc(say) + '</span> <button type="button" class="pj-btn pj-btn-sm" data-again>Try again</button></div>';
}

/** A read failed. list: the element whose data did not come, or null when what was read last is still on the screen. */
export function readFailed(ctx, pane, err, list) {
  if (list) { readWell(pane); list.innerHTML = failHtml(ctx, err); return; }
  if (!pane) return;
  steady(pane, function () { stale(ctx, pane, err); });
}
function stale(ctx, pane, err) {
  over(pane);
  const n = document.createElement("div");
  n.className = "pj-slow pj-stale";
  n.setAttribute("role", "status");
  n.innerHTML = '<span></span> <button type="button" class="pj-btn pj-btn-sm" data-again>Try again</button>';
  n.querySelector("span").textContent = "Not read again: what you see is what was read last. " + (ctx && ctx.errorText ? ctx.errorText(err) : "");
  pane.insertBefore(n, pane.firstChild);
}
const waits = new WeakMap();          // pane -> {bar}: the wait it is in now

/** The data came: a line about an earlier failure, or about the wait for it, goes. */
export function readWell(pane) { if (pane && pane.querySelector && pane.querySelector(".pj-slow")) steady(pane, function () { over(pane); }); else over(pane); }
function over(pane) {
  const n = pane && pane.querySelector ? pane.querySelector(".pj-stale") : null;
  if (n) n.remove();
  if (pane && waits.has(pane)) { clearBar(pane); waits.delete(pane); }
}

/** The reads of one list. next() -> its number; late(n): leave this answer out; drew(n); past(): something was changed
    here just now, so an answer that was asked for before would take it back; last(n): nobody asked again since (only
    then is a failure said: a newer read is still on its way otherwise); asked(): the number of the last one; busy():
    one is on its way, or the last one failed. */
export function makeReads() {
  let asked = 0, drawn = 0, floor = 0;
  return {
    next: function () { return ++asked; },
    late: function (n) { return drawn > 0 && (n < drawn || n <= floor); },
    drew: function (n) { drawn = n; },
    past: function () { floor = asked; },
    last: function (n) { return n === asked; },
    busy: function () { return drawn < asked; },
    asked: function () { return asked; },
  };
}
/** A read nobody pressed for (live, another part of the page). empty: nothing is drawn yet. */
export function readAnew(pane, empty, read) {
  const p = read();
  if (empty) watchWait(pane, p, read);
  return p;
}

function clearBar(pane) {
  const w = waits.get(pane);
  if (w && w.bar) { const b = w.bar; w.bar = null; if (pane.contains(b)) steady(pane, function () { b.remove(); }); }
}

/** Says so over the pane when nothing has come after SLOW_MS; the first answer (or failure) takes the line away. */
export function watchWait(pane, promise, again) {
  if (!pane || !promise || typeof promise.then !== "function") return;
  const before = waits.get(pane);
  // (a part that drew itself anew took the line with it)
  const w = { bar: before && before.bar && before.bar.parentNode === pane ? before.bar : null };
  waits.set(pane, w);
  const mine = function () { return waits.get(pane) === w; };
  const timer = setTimeout(function () {
    if (!mine() || w.bar) return;
    w.bar = document.createElement("div");
    w.bar.className = "pj-slow";
    w.bar.setAttribute("role", "status");
    const text = document.createElement("span");
    text.textContent = WEAK;
    w.bar.appendChild(text);
    if (typeof again === "function") {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pj-btn pj-btn-sm";
      b.textContent = "Try again";
      b.addEventListener("click", function () { watchWait(pane, again(), again); });
      w.bar.appendChild(b);
    }
    steady(pane, function () { pane.insertBefore(w.bar, pane.firstChild); });
  }, SLOW_MS);
  const over = function () { clearTimeout(timer); if (mine()) clearBar(pane); };
  promise.then(over, over);
}

/** The same for one tap (a tick, a task handed over, a delete): say(words) once when its answer takes that long.
    Gives the promise back. */
export function sayWhenSlow(promise, say) {
  const timer = setTimeout(function () { say(WEAK); }, SLOW_MS);
  const over = function () { clearTimeout(timer); };
  promise.then(over, over);
  return promise;
}

/**
 * Something a form chooses from is read behind the open form. line: an element (hidden) with a span and a button. opts:
 * { read() -> its promise, take(list), open() (is the form still there?), slow, none (said when it takes long, and when it
 * did not come), now (it takes long already), without() (what the form offers till then), box: where the keyboard goes when
 * the button leaves }. Gives back what asks again.
 */
export function comeIn(line, opts) {
  const o = opts, b = line.querySelector("button");
  let asked = 0;
  const say = function (text, retry) {
    if (!line.hidden === !!text && line.querySelector("span").textContent === text && b.hidden === !retry) return;
    const had = document.activeElement === b;
    steady(line.parentNode, function () {
      line.hidden = !text;
      line.querySelector("span").textContent = text;
      b.hidden = !retry;
    }, true);
    if (had && !retry && o.box && finePointer()) o.box.focus({ preventScroll: true });
    if (text && o.without) o.without();
  };
  const ask = function (now) {
    const my = ++asked, here = function () { return my === asked && o.open(); };
    if (now) say(o.slow);
    sayWhenSlow(Promise.resolve().then(o.read), function () { if (here()) say(o.slow); }).then(function (list) {
      if (!here()) return;
      say("");
      o.take(list);
    }, function () { if (here()) say(o.none, true); });
  };
  b.addEventListener("click", function () { ask(true); });
  ask(o.now);
  return function () { ask(!line.hidden); };
}

/** An answer that has not come after ms is none. */
export function giveUp(promise, ms) {
  let timer = null;
  const late = new Promise(function (ok, no) {
    timer = setTimeout(function () { no(Object.assign(new Error("Failed to fetch: no answer in time."), { status: 0 })); }, ms);
    if (timer && typeof timer.unref === "function") timer.unref();
  });
  return Promise.race([promise, late]).finally(function () { clearTimeout(timer); });
}

export function soon(promise, instead) { return giveUp(promise, SLOW_MS).catch(function () { return instead; }); }

/** The connection, not a verdict: the request may have gone in all the same (§6.5). */
export function unanswered(err) {
  if (!err) return false;
  const st = Number(err.status);
  if (err.code === "offline" || err.name === "AbortError" || err.name === "TypeError") return true;
  if (err.status !== undefined && err.status !== null && (st === 0 || st === 408 || st === 502 || st === 503 || st === 504 || st === 544)) return true;
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(String(err.message || ""));
}

const failed = new WeakMap();         // pane -> how often its code did not come

/* the worker's word that this page is of a former version, and the parts that wait for it */
let old = false;
const boxes = new Set();
if (typeof navigator !== "undefined" && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === "function") {
  navigator.serviceWorker.addEventListener("message", function (e) {
    if (!e.data || e.data.type !== "dcr2-old-page") return;
    old = true;
    boxes.forEach(function (offer) { offer(); });
  });
}

/**
 * Opens a part whose code is fetched now. opts: {title, load() -> the module's promise, draw(module) -> the promise of
 * its first read or nothing, again() -> a fresh read's promise, errorText}. Resolves true once it is drawn, false when
 * its code did not come (the pane says so).
 */
export function bring(pane, opts) {
  const o = opts;
  pane.innerHTML = '<div class="pj-empty">Loading ' + esc(o.title) + "…</div>";
  const retry = function () { return bring(pane, o); };
  const coming = Promise.resolve().then(o.load);
  watchWait(pane, coming, retry);
  const turn = {};
  turns.set(pane, turn);
  return coming.then(function (mod) {
    if (turns.get(pane) !== turn) return true;           // a second try was drawn meanwhile
    failed.delete(pane);
    const read = o.draw(mod);
    watchWait(pane, read, o.again);
    return true;
  }, function (e) {
    if (turns.get(pane) !== turn) return false;
    const times = (failed.get(pane) || 0) + 1;
    failed.set(pane, times);
    pane.innerHTML = '<div class="pj-empty pj-fail" role="alert"><span></span> <button type="button" class="pj-btn pj-btn-sm">Try again</button></div>';
    pane.querySelector("span").textContent = o.title + " could not be opened: its part of the program did not come. " + reason(o, e);
    pane.querySelector("button").addEventListener("click", retry);
    const box = pane.firstChild;
    const offer = function () {
      boxes.delete(offer);
      if (!box.isConnected || box.querySelector("[data-reopen]")) return;
      if (old) box.querySelector("span").textContent = o.title + " could not be opened: the Portal was updated since this page was opened.";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pj-btn pj-btn-sm";
      b.setAttribute("data-reopen", "");
      b.textContent = "Open the page again";
      b.addEventListener("click", function () { location.reload(); });
      box.appendChild(b);
    };
    if (times > 1 || old) offer(); else boxes.add(offer);
    return false;
  });
}
const turns = new WeakMap();

function reason(o, e) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "There is no connection.";
  // a script that does not come says only "Failed to fetch dynamically imported module": the connection, or a new
  // version of the Portal went out meanwhile
  if (e && /module|import|fetch|load/i.test(String(e.message || ""))) return "This is the connection, or the Portal was updated meanwhile.";
  return typeof o.errorText === "function" ? String(o.errorText(e) || "") : "";
}
