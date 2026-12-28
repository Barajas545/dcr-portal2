/* People (profiles) for names on log lines, journal entries and "changed by …" messages.

   Only names and colours are read here, although Q29 lets every signed-in person read colleagues'
   e-mail and phone: the project pages never need them. One read per page, shared by every caller.

   Names are a nicety (DCR Desktop 2 docs/PORTAL-PARITY.md §6.4):
   * They are asked for until they come. A request that breaks off, or that nobody answers, is no answer yet: another one
     goes beside it after a while, and at once when the connection is back; the first answer is everybody's. Whoever asked
     for the people themselves (listPeople: a form's list) hears after the last one that they did not come; the database's
     own no ends it at once.
   * No answer to a tap, and no list of a page that hears of them (onNames), waits longer than WAIT_MS, nor for the next
     request after a broken one: it is drawn without names and takes them in when they come. The page goes on asking as
     long as somebody can see it.
   * A list on a page that does not hear of them (a paper, the money lists) waits for them as long as the request is out,
     as it always did: it is drawn once, and stays as it is (listBook). When a request breaks off it waits ONE_MORE_MS for
     the next one, and is drawn without them then.
   * The person's own name is known without asking (itsMe, from pages/shell.js boot). */

import { db, must } from "./_db.js";

/** So long a list waits for the names. */
export const WAIT_MS = 2500;
/** … and one that is drawn once for the names after a request has broken off: the next one starts within WAIT_MS. */
export const ONE_MORE_MS = 2 * WAIT_MS;
/** A request that had no answer after this has another one beside it; after the last one nobody waits any more. */
const AGAIN_MS = [WAIT_MS, 5000, 10000, 20000, 20000];
/** … and somebody who went on without them has them asked for anew after this. */
const LATER_MS = 60000;

let names = new Map();     // id -> {id, name, color, role, active}: the last answer
let asking = null;         // {all: Promise<names>, since, again, broken, brokeAt}: the question that is out, or answered; again():
                           // one more request; broken: a promise that one of them broke off (brokeAt: the first, when)
let missed = false;        // somebody went on without them
let later = null;          // the timer of the next question
let self = null;           // who is signed in here
const ears = new Set();

export function clearPeople() { asking = null; names = new Map(); missed = false; clearTimeout(later); }
/** fn(): the names have come after somebody went on without them. Gives back what stops it. */
export function onNames(fn) { ears.add(fn); return function () { ears.delete(fn); }; }
/** The person at this page: {id, name}. */
export function itsMe(me) { self = me && me.id ? me : null; }

async function read() {
  const c = await db(), m = new Map();
  (must(await c.from("profiles").select("id, full_name, color, role, active")) || []).forEach(function (r) {
    m.set(String(r.id), { id: r.id, name: (r.full_name || "").trim(), color: r.color || "", role: r.role || "", active: r.active !== false });
  });
  return m;
}
/** The database's own no; everything else is the line. */
const refused = function (e) { const st = Number(e && e.status) || 0; return !!e && ((!!e.code && e.code !== "NETWORK") || (st >= 400 && st < 500 && st !== 408)); };

export function listPeople() {
  if (asking) return asking.all;
  const mine = { since: Date.now(), all: null, again: null, broken: null, brokeAt: 0 };
  asking = mine;
  clearTimeout(later);
  let broke;
  mine.broken = new Promise(function (r) { broke = r; });
  mine.all = new Promise(function (ok, no) {
    let timer = null, n = 0;
    const over = function (fn) { return function (x) { clearTimeout(timer); mine.again = null; fn(x); }; };
    const yes = over(ok), not = over(no);
    mine.again = function () {
      clearTimeout(timer);
      read().then(yes, function (e) { if (refused(e)) not(e); else { mine.brokeAt = mine.brokeAt || Date.now(); broke(); } });
      timer = setTimeout(function () { if (++n < AGAIN_MS.length) mine.again(); else not(Object.assign(new Error("Failed to fetch: no answer in time."), { status: 0 })); }, AGAIN_MS[n]);
      if (timer && typeof timer.unref === "function") timer.unref();
    };
    mine.again();
  }).then(function (m) {
    if (asking !== mine) return m;                          // (somebody else signed in meanwhile)
    names = m;
    if (missed) { missed = false; Array.from(ears).forEach(function (f) { f(); }); }
    return m;
  }, function (e) {
    if (asking === mine) {
      asking = null;
      missed = true;
      if (ears.size && !refused(e)) { later = setTimeout(anew, LATER_MS); if (later && typeof later.unref === "function") later.unref(); }
    }
    throw e;
  });
  return mine.all;
}
/** They are missed: asked for again, while somebody can see the page. */
function anew() {
  if (asking) { if (asking.again) asking.again(); return; }
  if (missed && ears.size && !(typeof document !== "undefined" && document.hidden === true)) listPeople().catch(function () { /* later again */ });
}
if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("online", anew);
if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", function () { if (!asking) anew(); });

function nameOf(uid) {
  const p = uid ? names.get(String(uid)) || (self && String(self.id) === String(uid) ? self : null) : null;
  if (uid && !p && !names.size) missed = true;
  return p ? p.name || "" : "";
}
/** A nameOf(uid) function over the people ("" for an unknown id); never throws, and never waits longer than WAIT_MS after
    they were asked for: then with the names known by now. */
export async function nameBook() {
  const all = listPeople(), late = until(asking.since + WAIT_MS);
  try { await Promise.race([all, late.over, asking.broken]); } catch (e) { /* without names */ } finally { late.stop(); }
  return nameOf;
}
/** The same for a list: on a page that does not hear of the names it waits for them, once a request has broken off only for
    the next one. (A module that a page fetches only later asks for it through list-names.js, which says why.) */
export async function listBook() {
  if (ears.size) return nameBook();
  const all = listPeople(), q = asking;
  let late = null;
  const over = q.broken.then(function () { late = until(q.brokeAt + ONE_MORE_MS); return late.over; });
  try { await Promise.race([all, over]); } catch (e) { /* they did not come: without names */ } finally { if (late) late.stop(); }
  return nameOf;
}
function until(when) {
  let timer = null;
  const over = new Promise(function (r) { timer = setTimeout(r, Math.max(0, when - Date.now())); if (timer && typeof timer.unref === "function") timer.unref(); });
  return { over: over, stop: function () { clearTimeout(timer); } };
}

export async function firstName(uid) {
  const nameOf = await nameBook();
  return (nameOf(uid).split(/\s+/)[0]) || "";
}
