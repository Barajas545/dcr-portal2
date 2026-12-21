/* Handing a plan to the takeoff app (Professional Takeoff Tools on the web, takeoff-web; owner 2026-10-26, and on a
   phone or a tablet inside the portal: owner decision Q4, 2026-11-04).

   Two ways to reach the app, ONE conversation with it (takeoff-web js/core/portal-handoff.js is the other half):
     · a computer: takeoff-web on its own site (map/plans.js TAKEOFF_ORIGIN) in a new tab - nothing of this portal's
       storage can be read there and nothing of a plan may travel in an address (a download link is a credential);
     · a phone or a tablet (map/plans.js planRoute; the home-screen app and Safari alike): the portal's own copy of
       takeoff-web (site/takeoff/, tools/vendor-takeoff.mjs) in a full-screen frame over the page (js/plan-frame.js) -
       an iPhone or iPad home-screen app opens another site in Safari, without an opener and without the app's
       storage, so only a page of this site can be handed a plan there; the frame shares the app's storage, so the
       Plans Library's own File is handed over and opens with no signal too.
   The conversation (talk(), the same rules for both):
     1. openInTakeoff() opens the app at #portal=<a random word> - the tab in the click itself (no popup blocker stops
        it), or the frame - and keeps that window as the PEER: {win, origin} (the tab: TAKEOFF_ORIGIN; the frame: this
        site's own origin, location.origin);
     2. the app answers {type: "ptt-ready", v: 1, nonce} to this window;
     3. this window posts the plan, to the peer's origin only: {type: "ptt-open", v: 1, nonce, kind: "file", file, ...}
        (a copy saved on this device: a File out of the Plans Library, nothing copied) or {kind: "link", url, ...}
        (a plan in OneDrive, opened over byte ranges) - in the frame with `who` too (map/plans.js whoWord: an opaque
        word for the person, so the app keeps one person's drafts apart from another's on a shared tablet; C2b) and
        `plan` (map/plans.js planWord: an opaque word for the plan - its project's number, folder and name - so one
        plan copied into two lots' folders never shares a draft; contract addendum 4 E4);
     4. for a link, the app asks {type: "ptt-renew", v: 1, nonce, req} when it expires; this window answers
        {type: "ptt-link", v: 1, nonce, req, url} ('' when there is none) for as long as the app is open;
     5. once the app really keeps itself on this device for offline use (its service worker and program), it says
        {type: "ptt-offline", v: 1, nonce}: onOffline() - the Plans Library notes it (READY_KEY);
     6. the save back (owner decisions Q1-Q3, 2026-11-04; contract C2): a plan handed to the FRAME as a file, for a
        person who may save it back (map/plans.js saveBackFor), comes with canSave: true. The app's Save then hands the
        whole saved project over - {type: "ptt-save", v: 1, nonce, req, name, size, file} (saveOf: req at most 20
        characters, the opened plan's file name, size === file.size) - and this window answers
        {type: "ptt-save-state", v: 1, nonce, req, state, why?}: "kept" once the Plans Library has the bytes in its own
        storage (spooled and checked: only then does the app mark the project saved), "refused", "no-room" or "failed".
        While it is being kept, "keeping" (pct) - the spool worker's own progress, at most every 2 s - restarts the
        app's 120 s wait each time (takeoff-web's heartbeat; a stalled worker goes silent, so both waits still end it);
        a save queued behind it hears "keeping" without a pct then too. Later, while the app is open, the send to
        OneDrive's news: "sending" (pct), "checking" (the broker's version check waits on OneDrive: never "failed"),
        "sent", "copy" (name, and plan: the copy's own word, map/plans.js planWord - the one this window hands that copy
        to the app with) or "failed" (the app goes on listening after it: the save is sent again - takeoff-web d1cbf16).
        Such a conversation lasts as long as the frame is open (a Save can come any time). A tab is never offered a
        save, and a ptt-save there - or for a plan not offered - is refused.
   A message counts only from the peer's window, from the peer's origin, with its word (accepted()).

   With the frame switched off (map/plans.js PLAN_FRAME) a phone or a tablet opens the tab as a computer does, and an
   iPhone or iPad home-screen app is told to open the portal in Safari (handoffProblem).

   Plans for everyone (IM step 5, the owner's D1-D8 of 2026-12-19): the hand-over is exactly what the vendored copy
   (takeoff-web v38) understands, the same for everyone - the plan the Plans Library hands over, with canSave only for a
   person who may save back - and the takeoff app shows the prices to everyone. Until the app says it is ready its page
   is looked at (bootLook, review BOOT-1): an older copy's own line (old_app) or a page whose program never started
   (not_started: its main.js never ran, or threw as it started) is said at once, and the frame closed. */

import { TAKEOFF_ORIGIN, handoffLink, frameLink, planRoute, WHO_RE, PLAN_RE } from "./map/plans.js";
import * as frame from "./plan-frame.js";

/** The frame is open (a page's own keys - the 📐 menu's Escape - wait while it is). */
export const frameOpen = frame.isOpen;

export const VERSION = 1;
/** How long the app has to say it is ready (a slow phone on a weak signal, the app's first load); the app itself waits
    120 s for the plan after it said so. */
export const READY_WAIT_MS = 90 * 1000;
/** How long, after the app said it is ready, the plan may take (a OneDrive walk for a link): under the app's own 120 s
    wait for it (takeoff-web HANDOFF_WAIT_MS), so it never posts a plan the app has stopped waiting for. */
export const PLAN_WAIT_MS = 100 * 1000;
/** What an iPhone or iPad home-screen app says when the frame is switched off (it opens another site without an
    opener, in Safari - and its storage is not Safari's, so plans are saved and opened from the portal in Safari). */
export const IOS_HOME = "On an iPhone or iPad, open the portal in Safari (not from its home-screen icon) to save and open plans: " +
  "the home-screen app cannot hand a plan to the takeoff app, and Safari does not see plans saved in it.";
/** After a saved copy is handed over, how long this window still listens for "kept for offline use". */
const OFFLINE_WAIT_MS = 4 * 60 * 1000;
/** When the takeoff app last said it keeps itself on this device for offline use (localStorage; an ISO time). */
export const READY_KEY = "dcr2-takeoff-ready-at";

function nonce() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode.apply(null, Array.from(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** When the takeoff app last said it is kept for offline use here (an ISO time), or null. */
export function lastReady() {
  try { return localStorage.getItem(READY_KEY) || null; } catch (e) { return null; }
}

/** An iPhone or iPad home-screen app (another site opens without an opener there). */
export function iosHomeScreen(win) {
  const w = win || (typeof window !== "undefined" ? window : null);
  if (!w || !w.navigator) return false;
  const ua = String(w.navigator.userAgent || "");
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (w.navigator.maxTouchPoints || 0) > 1);
  let standalone = w.navigator.standalone === true;
  try { standalone = standalone || (typeof w.matchMedia === "function" && w.matchMedia("(display-mode: standalone)").matches); } catch (e) { /* */ }
  return ios && standalone;
}

/** This device opens the takeoff app in the frame (a phone or a tablet, the frame switched on): nothing is refused for
    the home-screen app then - the frame is this site, in this window. */
export function usesFrame(win) {
  const w = win || (typeof window !== "undefined" ? window : null);
  return planRoute(w) === "frame";
}

/** The home-screen app's refusal applies here: an iPhone or iPad home-screen app that would open a tab. */
export function iosHomeRefused(win) {
  return iosHomeScreen(win) && !usesFrame(win);
}

/** What the person is told when the takeoff app on this device is an older copy (why old_app: its page's own line,
    takeoff-web's #oldAppLine, shows these very words - bootLook): the frame closes, and the next opening finds the copy
    updated (its own worker updates it). Kept word for word: takeoff-web's js/ui-mode-boot.js carries them. */
export const OLD_APP = "The takeoff app on this device is being updated. Close this and open the plan again.";
/** ...and when the takeoff app's page loaded on this device but its program never started (why not_started, review
    BOOT-1: bootLook) - a page whose files are part one version, part another (an older copy's boot script beside a
    newer main.js), one of its files did not load, or its main.js threw as it started. The frame closes as it is said (so the person reads it on the
    Plans Library page or the plan's menu, with nothing left to close: review R1-BEHAVE-2); the next opening may find
    the copy whole (its own worker updates it), and online it fetches the app again. */
export const NOT_STARTED = "The takeoff app did not start on this device. Open the plan again. " +
  "If it happens again, open a plan once while online so this device gets the takeoff app again.";
/** While the app has not said it is ready, how often its page is looked at (bootLook), and how long its page may stand
    loaded without TakeoffApp before it counts as one that never started (main.js runs before the page's load
    ends - no top-level await in its module graph, p11 holds it with Node's own check - so a slow app is already
    running by then: this only allows for the browser's own order). p11 pins both (500 ms, 3 s: IM §8.5). */
export const PEEK_MS = 500;
export const START_GRACE_MS = 3000;
/**
 * What the page in a peer's window shows before its ptt-ready (review BOOT-1):
 *   "line" - takeoff-web's own line for a page whose files did not link (#oldAppLine: from v38 its js/ui-mode-boot.js
 *            shows Portal 2's OLD_APP words there when a SyntaxError comes before main.js has started);
 *   "idle" - the takeoff app's own page (the origin and path of `at`, the address it was opened at: never about:blank,
 *            never another page) loaded (readyState "complete") without window.TakeoffApp - main.js never ran (it
 *            sets TakeoffApp as it runs, in every copy): an older copy's boot script beside a newer main.js, a file that
 *            did not load; or main.js threw as it ran - from v38 it marks its first line (window.__pttMainStarted) and
 *            sets TakeoffApp later in the same run, so the mark without TakeoffApp is a main.js that threw, never a slow
 *            one (the v38 review's BOOT-1, 2026-12-20): the mark is not read here, a page is idle with it or without it;
 *   ""     - anything else: still loading, another page, the app running (TakeoffApp: a slow one is waited for), a
 *            window this page cannot read (a tab of another site, a browser's error page: they throw).
 * Why the mark never means "still starting": a page this window can read is of its own origin, reached through its
 * window reference, so it shares this window's event loop; main.js's top level runs in one task (a deferred module, no
 * top-level await in its graph: p11 holds both), and a look is a task of this window, never in the middle of that run.
 * So a look sees main.js not run yet (neither), run (TakeoffApp) or thrown (the mark alone), at any readyState. Before
 * "complete" the page is still left alone, mark or not ("loading" cannot even show the mark: main.js runs after the
 * page's parsing): a script's failure does not stop the page's load, so it reaches "complete" and is said then - one
 * rule for every copy (v37 never sets the mark).
 * Reads only those, writes nothing; never throws.
 */
export function bootLook(win, at) {
  try {
    const d = win && win.document;
    if (!d || typeof d.getElementById !== "function") return "";
    if (d.getElementById("oldAppLine")) return "line";
    if (typeof at !== "string" || !at) return "";
    const here = new URL(String(win.location.href)), want = new URL(at);
    if (here.origin !== want.origin || here.pathname !== want.pathname) return "";
    if (d.readyState !== "complete" || win.TakeoffApp) return "";
    return "idle";
  } catch (e) {
    return "";
  }
}
/** A message from the app, or null: only from the peer's window, from the peer's origin, protocol v1, with the word. */
export function accepted(ev, peer, word) {
  if (!ev || !peer || ev.source !== peer.win || ev.origin !== peer.origin) return null;
  const d = ev.data;
  if (!d || typeof d !== "object" || d.v !== VERSION || d.nonce !== word) return null;
  return d;
}

/** A save's own word (takeoff-web's newSaveReq: "s" and nine more; at most 20 of these characters). */
export const REQ_RE = /^[A-Za-z0-9_-]{1,20}$/;
/** The opened plan's file name, as takeoff-web sends it (never a path) - the rule of a plan's name (map/plan-library.js). */
const SAVE_NAME = /^[^\u0000-\u001f\u007f/\\]{1,250}\.takeoff$/i;
/** The words the app is told back, a sentence at most this long. */
const WHY_MAX = 300;

/**
 * A ptt-save as the Plans Library takes it ({req, name, size, file}), {req, why} when it is not one to keep (answered
 * "refused" with that why: one plain clause, which the app puts in its own "Not saved: the portal did not take this
 * save (<why>)..." - contract addendum 3 D7), or null when it carries no word to answer to (nothing is said). The file is the saved
 * project itself - a Blob (or File) of exactly `size` bytes, handed over by reference: never read here.
 */
export function saveOf(d) {
  if (!d || typeof d !== "object" || d.type !== "ptt-save" || typeof d.req !== "string" || !REQ_RE.test(d.req)) return null;
  const req = d.req;
  if (typeof d.name !== "string" || !SAVE_NAME.test(d.name)) return { req, why: "that is not a takeoff project file's name" };
  if (!Number.isSafeInteger(d.size) || d.size <= 0) return { req, why: "the save did not say how big it is" };
  const f = d.file;
  const blob = !!f && typeof f === "object" && typeof f.slice === "function" && (typeof Blob === "undefined" || f instanceof Blob);
  if (!blob || f.size !== d.size) return { req, why: "the save did not arrive whole" };
  return { req, name: d.name, size: d.size, file: f };
}

/** The answers that end a save's wait in the app (one each); every other word about a save is news. */
export const SAVE_FINAL = Object.freeze(["kept", "refused", "no-room", "failed"]);

/** The answer about save `req` ({type: "ptt-save-state", v, nonce, req, state, why?, pct?, name?, plan?}). "keeping"
    (pct?) is the heartbeat while the save is being kept: takeoff-web restarts its 120 s wait at each one (its
    portal-handoff.js SAVE_PROGRESS) and shows the pct on its bar. "copy" carries the copy's name and its plan word
    (PLAN_RE only): the app keeps the work done after the save with the copy, under that word. */
export function saveState(word, req, state, extra) {
  const x = extra || {};
  const m = { type: "ptt-save-state", v: VERSION, nonce: word, req, state };
  if (x.why) m.why = String(x.why).replace(/[\u0000-\u001f\u007f]+/g, " ").slice(0, WHY_MAX);
  if ((state === "sending" || state === "keeping") && typeof x.pct === "number" && isFinite(x.pct)) m.pct = Math.max(0, Math.min(100, Math.round(x.pct)));
  if (state === "copy" && typeof x.name === "string" && SAVE_NAME.test(x.name)) m.name = x.name;
  if (state === "copy" && typeof x.plan === "string" && PLAN_RE.test(x.plan)) m.plan = x.plan;
  return m;
}

/**
 * The conversation with the app in `peer` ({win, origin, via: "tab" | "frame", closed(), close(), url - the address its
 * page was opened at, and the frame's closeNow(): js/plan-frame.js peerOf}), whose page was opened at #portal=<word>.
 * `host` is the window that hears the app's messages (this window; a test's stand-in).
 * Until the app says it is ready, its page is looked at every PEEK_MS where this window may read it (bootLook, review
 * BOOT-1): its own line for an older copy -> old_app at once; loaded without TakeoffApp (main.js never ran, or threw)
 * for START_GRACE_MS -> not_started - each said, then the peer closed, as no_answer is. Nothing is posted because of it.
 * plan(), renew(), done(), onOffline(), onSave() as openInTakeoff's. -> {stop()}: this side stops listening (the frame
 * closed).
 */
export function talk(peer, word, plan, renew, done, onOffline, host, onSave) {
  const listen = host || window;
  const via = peer.via;
  const got = Promise.resolve().then(plan);
  got.catch(function () { /* said when the app asks */ });
  let posted = false, finished = false, kind = "", saving = false;
  let saves = Promise.resolve();          // the saves, one at a time in the order they came
  const heard = new Set();                // the save words answered (or being): one answer each
  const queued = new Set();               // the save words waiting behind another one (not started yet)
  const answered = new Set();             // the save words given their answer (no "keeping" after it)
  // said first, then closed: closing the frame stops this conversation too (its onClose), which must not say "closed"
  let timer = setTimeout(function () {
    if (posted) return;
    finish({ ok: false, why: "no_answer", via });
    closeUnposted(false);
  }, READY_WAIT_MS);
  // the tab closed (or the frame): nothing more to answer
  const watch = setInterval(function () { if (peer.closed()) finish(posted ? null : { ok: false, why: "closed", via }); }, 5000);
  // the page, until its ready (review BOOT-1): a page whose files did not link says so itself (its line: old_app), and
  // the takeoff app's page standing loaded without TakeoffApp never answers either (not_started) - each said now
  // rather than after READY_WAIT_MS with the offline words. The same page (document) idle for START_GRACE_MS: a page
  // the app reloads starts its grace again
  const at = typeof peer.url === "string" ? peer.url : "";
  let idleDoc = null, idleLooks = 0;
  const peek = setInterval(function () {
    if (posted || finished) { clearInterval(peek); return; }
    let look = "", doc = null;
    try {
      if (!peer.closed()) look = bootLook(peer.win, at);
      if (look === "idle") doc = peer.win.document;
    } catch (e) { look = ""; }
    if (look === "line") { early("old_app"); return; }
    if (look !== "idle" || !doc) { idleDoc = null; idleLooks = 0; return; }
    if (doc !== idleDoc) { idleDoc = doc; idleLooks = 0; return; }
    idleLooks++;
    if (idleLooks * PEEK_MS >= START_GRACE_MS) early("not_started");
  }, PEEK_MS);
  /** said first, then closed (as no_answer: the frame's own close then cannot turn it into "closed") - at once: the
      app never came up (no TakeoffApp), so nothing of it can be lost (review R2-BEHAVE-1) */
  function early(why) {
    finish({ ok: false, why, via });
    closeUnposted(true);
  }
  /** The peer closed after a finish before anything was posted (review R2-BEHAVE-1): the frame's own close at once
      (peer.closeNow, its frame only) when `now` (early: the app never came up); otherwise the hand-over's close
      (closeIfIdle - it refuses over unsaved work or a save in flight: a frame on screen may hold work). A tab's peer has
      no closeNow: its close. */
  function closeUnposted(now) {
    try {
      if (typeof peer.closeNow === "function" && now) peer.closeNow();
      else peer.close();
    } catch (e) { /* not ours to close */ }
  }
  function finish(result) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    clearInterval(watch);
    clearInterval(peek);
    listen.removeEventListener("message", onMessage);
    if (result) done(result);
  }
  async function onMessage(ev) {
    const d = accepted(ev, peer, word);
    if (!d) return;
    if (d.type === "ptt-ready" && !posted) {
      posted = true;
      clearTimeout(timer);
      clearInterval(peek);                                    // the app runs: its page is not looked at any more
      let p;
      let slow = null;
      try {
        p = await Promise.race([got, new Promise(function (_, no) {
          slow = setTimeout(function () {
            no(Object.assign(new Error("OneDrive took too long to answer. Try again in a minute."), { code: "slow" }));
          }, PLAN_WAIT_MS);
        })]);
      } catch (e) {
        finish({ ok: false, why: "failed", error: e, via });
        closeUnposted(false);
        return;
      } finally {
        clearTimeout(slow);
      }
      if (finished) return;                                   // closed meanwhile: nothing to report as opened
      // the save back: offered only to the frame, for a file, when the Plans Library takes it (onSave) and the plan
      // says so (map/plans.js saveBackFor) - never to a tab, never for a link
      saving = via === "frame" && p.kind === "file" && p.canSave === true && typeof onSave === "function";
      const open = Object.assign({}, p, { type: "ptt-open", v: VERSION, nonce: word });
      if (saving) open.canSave = true; else delete open.canSave;
      // the person's opaque word (map/plans.js whoWord, contract C2b): the frame's app keys its drafts by it - only to
      // the frame (a tab's drafts are on another site), only in its own shape
      if (!(via === "frame" && typeof p.who === "string" && WHO_RE.test(p.who))) delete open.who;
      // and the plan's (map/plans.js planWord, contract addendum 4 E4): its drafts are this plan's, not every file of
      // its name's - the same rules
      if (!(via === "frame" && typeof p.plan === "string" && PLAN_RE.test(p.plan))) delete open.plan;
      try {
        peer.win.postMessage(open, peer.origin);
      } catch (e) {
        finish({ ok: false, why: "failed", error: e, via });
        return;
      }
      kind = p.kind;
      done({ ok: true, via, kind });
      // a saved copy needs nothing more but the "kept for offline use" word - unless its saves are taken: then, as a
      // link's renewals, for as long as the app is open; a link may be asked again while the app is open
      if (kind !== "link" && !saving) timer = setTimeout(function () { finish(null); }, OFFLINE_WAIT_MS);
      return;
    }
    if (d.type === "ptt-offline" && posted) {
      if (typeof onOffline === "function") { try { onOffline(); } catch (e) { /* a note only */ } }
      if (kind !== "link" && !saving) finish(null);
      return;
    }
    if (d.type === "ptt-save" && posted) {
      const s = saveOf(d);
      if (!s || heard.has(s.req)) return;                     // no word to answer to, or answered already
      heard.add(s.req);
      if (!saving || !s.file) {
        tell(s.req, "refused", { why: s.why || "the portal does not take a save of this plan here" });
        return;
      }
      queued.add(s.req);
      saves = saves.then(async function () {
        queued.delete(s.req);
        let out = null;
        try {
          out = await onSave(s, function (state, extra) {
            // the heartbeat of the save being kept goes to the ones waiting behind it too (no pct: not started)
            if (state === "keeping") queued.forEach(function (q) { tell(q, "keeping"); });
            tell(s.req, state, extra);
          });
        } catch (e) {
          out = { state: "failed", why: (e && e.message) || "The save could not be kept on this device." };
        }
        const state = out && SAVE_FINAL.indexOf(out.state) !== -1 ? out.state : "failed";
        tell(s.req, state, { why: out && out.why });
      });
      return;
    }
    if (d.type === "ptt-renew" && posted && kind === "link" && typeof d.req === "string" && d.req.length <= 20) {
      let url = "";
      try { url = String((typeof renew === "function" ? await renew() : "") || ""); } catch (e) { url = ""; }
      try { peer.win.postMessage({ type: "ptt-link", v: VERSION, nonce: word, req: d.req, url }, peer.origin); } catch (e) { /* gone */ }
    }
  }
  /** A word about save `req` to the app (its answer, then the send's news while it is open). */
  function tell(req, state, extra) {
    if (finished) return;
    if (state === "keeping" && answered.has(req)) return;   // its answer is out: the heartbeat is over
    if (SAVE_FINAL.indexOf(state) !== -1) answered.add(req);
    try { peer.win.postMessage(saveState(word, req, state, extra), peer.origin); } catch (e) { /* the frame went */ }
  }
  listen.addEventListener("message", onMessage);
  return { stop: function () { finish(posted ? null : { ok: false, why: "closed", via }); } };
}

/**
 * Open the takeoff app and hand it a plan: in the frame on a phone or a tablet, else in a new tab - call it IN the click
 * (a tab must open at once).
 *   plan()   async -> {kind: "file", file, name, size, lastModified, number, updateAvailable}
 *                  | {kind: "link", url, name, size, lastModified, number}; asked at once (it runs while the app loads);
 *                  either with who? and plan? (the frame only: the person's and the plan's words)
 *   renew()  async -> a fresh link ("" when none) - for kind "link"
 *   onDone({ok, why, error, via})  the plan was posted (ok), or why not: "blocked" (no tab: a popup blocker),
 *            "no_answer" (the app did not answer: offline before it was ever kept on this device), "failed" (plan()
 *            failed: error), "ios_home" (the frame switched off, an iPhone or iPad home-screen app), "closed" (the
 *            person closed the frame first), "busy" (the frame already open with something that would be lost),
 *            "old_app" (an older copy of the app on this device: its page's own line - bootLook), "not_started" (its
 *            page loaded but its program never started: bootLook).
 *            via: "tab" | "frame". (openOnDevice adds "paused": the person paused the plan's download.)
 *   onOffline()  the app said it keeps itself on this device for offline use
 *   opts.title   the frame's title (the plan's name)
 *   opts.onClose()  the frame closed (the frame only): the app no longer reads what it was handed
 *   opts.onSave(save, tell)  the frame only (a tab is never offered a save): the app's ptt-save ({req, name, size,
 *            file}: saveOf) -> {state: "kept" | "refused" | "no-room" | "failed", why} - its answer; tell(state, extra)
 *            says the send's news ("sending" {pct}, "checking", "sent", "copy" {name, plan}, "failed" {why}) while the
 *            app is open. Only a plan() that says canSave: true is offered it.
 */
export function openInTakeoff(plan, renew, onDone, onOffline, opts) {
  const word = nonce();
  const done = typeof onDone === "function" ? onDone : function () {};
  if (usesFrame()) {
    let ctl = null;
    const peer = frame.open(frameLink(word), { title: (opts && opts.title) || "", onClose: function () {
      if (ctl) ctl.stop();
      // the Plans Library lets go of the file the app was reading (js/plan-library.js holdForFrame)
      if (opts && typeof opts.onClose === "function") { try { opts.onClose(); } catch (e) { /* a note only */ } }
    } });
    // none: no page to show it on, or the takeoff app already open with something that would be lost
    if (!peer) { done({ ok: false, why: frame.isOpen() ? "busy" : "blocked", via: "frame" }); return; }
    // the page under the frame cannot be read while it is open: a problem is said on the frame's bar too (the frame
    // stays open when closing it would lose work: js/plan-frame.js closeIfIdle)
    ctl = talk(peer, word, plan, renew, function (r) {
      if (r && !r.ok && r.why !== "closed") frame.say(handoffProblem(r), "warn");
      done(r);
    }, onOffline, null, opts && opts.onSave);
    return;
  }
  if (iosHomeScreen()) { done({ ok: false, why: "ios_home", via: "tab" }); return; }
  let win = null;
  try { win = window.open(handoffLink(word), "_blank"); } catch (e) { win = null; }
  if (!win) { done({ ok: false, why: "blocked", via: "tab" }); return; }
  // (url: the takeoff app's own site - its page cannot be read from here, so bootLook finds nothing there: the 90 s wait)
  talk({ win, origin: TAKEOFF_ORIGIN, via: "tab", closed: function () { return win.closed; },
    close: function () { win.close(); }, url: handoffLink(word) }, word, plan, renew, done, onOffline);
}

/** What to tell the person when a hand-over did not happen. */
export function handoffProblem(result, win) {
  if (!result || result.ok || result.why === "closed") return "";
  const tab = result.via !== "frame";
  if (result.why === "ios_home" ||
    (tab && (result.why === "blocked" || result.why === "no_answer" || result.why === "not_started") && iosHomeScreen(win))) return IOS_HOME;
  if (result.why === "blocked") {
    return tab ? "The browser blocked the new tab. Allow pop-ups for the portal, then try again." : "The takeoff app could not open on this page. Reload the page and try again.";
  }
  if (result.why === "no_answer") {
    return "The takeoff app did not answer. Open a plan once while online so this device keeps the takeoff app for offline use, then try again.";
  }
  if (result.why === "paused") return "The download was paused, so the plan did not open. Tap Open to carry on.";
  if (result.why === "busy") return "The takeoff app is open with changes that are not saved: save or close it first, then open this plan.";
  if (result.why === "old_app") return OLD_APP;
  if (result.why === "not_started") return NOT_STARTED;
  return (result.error && result.error.message) || "The plan could not be handed to the takeoff app.";
}
