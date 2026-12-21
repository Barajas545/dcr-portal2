/* The 📐 plan buttons of Search and the project page (owner decisions 2026-10-26; js/map/plans.js).

   A page draws an empty, hidden slot where a project's button may go:
     <span data-plans="<project id>" data-plans-style="icon | button" data-plans-title="<the project>" hidden></span>
   paintPlans() then asks the broker once for every slot on the page (js/repo/onedrive.js plansFor, op plans_for) and
   fills the slots of the projects whose takeoff folder holds at least one .takeoff file: a link to takeoff-web at the
   project's number, in a new tab (a navigation: nothing new in the security policy). Everyone who can see the project
   sees it (decision 2). When no answer comes (the takeoff folder not set up, the function not deployed, the broker
   busy, offline) nothing is said and the slots stay hidden: the page works as before.

   The Plans Library (owner 2026-10-26): for everyone signed in, prices or not (map/plans.js planFilesFor - IM step 5,
   the owner's D1 of 2026-12-19: every active person but the agents account), 📐 opens a menu of the project's plan
   files instead (op plans_list): each one opens in the takeoff app (online, over byte ranges), or is saved on this
   device to open with no signal - and kept up to date by itself (js/plan-library.js). Offline, the menu lists what is
   saved for the project. The page's own link (the Plans Archive on this computer) stays at its foot.

   On a phone or a tablet (owner decision Q4, 2026-11-04; map/plans.js handheld) the Plans Archive is no door (a folder
   only Chrome or Edge on a computer opens): the menu's foot leads to the Plans Library only; Open puts the plan on the
   device first (its green bar), then opens it in the portal's own copy of the takeoff app, in a frame over the page
   (js/plan-library.js openOnDevice, js/plan-frame.js) - the home-screen app included, so it saves there too; and an
   account plans are not open to gets a plain map/plans.js PLANS_CLOSED from 📐 (data-plan-none) instead of a dead end.
   openPlans() is the same 📐 for another door (the Takeoffs tab's).

   The save back (owner decisions Q1-Q3, 2026-11-04): a Save in the frame's takeoff app is kept on this device and sent
   to OneDrive by the Plans Library (js/plan-library.js keepSave / sendSaved); a row says where it is - "Saved on this
   iPad", "Sending 45%", "Sent", "Saved as a separate file", "Not sent — tap to retry" (map/plan-library.js saveText) -
   with Send now / Retry - only for a person who holds "Can upload to OneDrive" (map/plans.js saveBackFor; one who lost
   it reads map/plan-library.js heldSaveWords, or heldLandedWords for a save that may be in OneDrive: reviews MR2-1,
   R3-FLOW-1) - and no download is offered over a save waiting there.
   Every plan name is shown as typed (D2). */

import * as onedrive from "../repo/onedrive.js";
import { planButtonHtml, planFilesFor, plansLink, handheld, deviceWord, PLANS_CLOSED, saveBackFor, PLAN_SAVE_BACK } from "../map/plans.js";
import { folderLabel, sortFiles, fmtSize, statusText, progressOf, progressHtml, saveTextFor, sendBar, hasLocal } from "../map/plan-library.js";
import { handoffProblem, iosHomeRefused, usesFrame, frameOpen, IOS_HOME } from "../plan-handoff.js";

const wired = new WeakSet();
let lib = null;
/** js/plan-library.js, loaded the first time a page needs it (a menu opened, the saved plans kept fresh); a failed load is
    tried again next time, never kept. */
function library() {
  if (!lib) lib = import("../plan-library.js").catch(function (e) { lib = null; throw e; });
  return lib;
}

/** The user ids that have plans saved on this device (js/plan-library.js keeps this list: ids only), and those that
    opened the takeoff app in the frame here (js/takeoff-stores.js: its drafts go in the same purge). */
function ownersHere() {
  const ids = [];
  ["dcr2-plan-owners", "dcr2-takeoff-users"].forEach(function (k) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || "[]");
      if (Array.isArray(v)) v.forEach(function (x) { ids.push(x); });
    } catch (e) { /* none */ }
  });
  return ids;
}

/** On a page that opens often (Search, a project, the home page): for everyone signed in (map/plans.js planFilesFor),
    ask OneDrive for new versions of the plans saved on this device now and then, and (opts.download !== false)
    download what needs it - quietly. For a profile plans are no longer open to (turned off, the agents account - never
    for Sees prices: the owner's D8 of 2026-12-19), read online just now, the plans they saved here go. Never throws. */
export function keepPlansFresh(me, opts) {
  if (!onedrive.LIVE || !me) return;
  const fresh = !!(typeof window !== "undefined" && window.DCR2 && window.DCR2.offline === false);
  if (!planFilesFor(me) && !(fresh && ownersHere().indexOf(me.id) !== -1)) return;
  const o = Object.assign({}, opts || {}, { fresh });
  library().then(function (L) { return L.maybeCheck(me, o); }).catch(function () { /* the next page asks again */ });
}

/** Fill the plan slots under `root` for `me`; `still()` false (the page moved on: a newer search) draws nothing.
    -> how many buttons were drawn. Never throws. */
export async function paintPlans(root, me, still) {
  if (!root || typeof root.querySelectorAll !== "function" || !onedrive.plansShownFor(me)) return 0;
  const slots = Array.prototype.slice.call(root.querySelectorAll("[data-plans]"));
  const ids = slots.map(function (s) { return s.getAttribute("data-plans"); }).filter(Boolean);
  if (!ids.length) return 0;
  let got = {};
  try { got = await onedrive.plansFor(ids); } catch (e) { return 0; }
  if (typeof still === "function" && !still()) return 0;
  const menu = planFilesFor(me);
  const hand = handheld(typeof window !== "undefined" ? window : null);
  let drawn = 0;
  slots.forEach(function (s) {
    const html = planButtonHtml(got[s.getAttribute("data-plans")], s.getAttribute("data-plans-style"), menu, hand);
    s.innerHTML = html;
    s.hidden = !html;
    if (html) drawn++;
  });
  if ((menu || hand) && drawn && typeof root.addEventListener === "function" && !wired.has(root)) {
    wired.add(root);
    root.addEventListener("click", function (ev) {
      const a = ev.target && ev.target.closest ? ev.target.closest("[data-plan-menu], [data-plan-none]") : null;
      if (!a || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      ev.preventDefault();
      const slot = a.closest("[data-plans]");
      const none = a.hasAttribute("data-plan-none");
      openMenu({ projectId: slot.getAttribute("data-plans"), number: a.getAttribute(none ? "data-plan-none" : "data-plan-menu"),
        title: slot.getAttribute("data-plans-title") || "", me, from: a, root, none });
    });
  }
  return drawn;
}

/** The 📐 of a project for another door (the Takeoffs tab's on a phone or a tablet): the menu of its plan files for
    everyone signed in, the plain PLANS_CLOSED for an account plans are not open to. o: {projectId, number, title, me,
    from}. */
export function openPlans(o) {
  openMenu(Object.assign({}, o, { none: !planFilesFor(o.me) }));
}

/* ── the menu ──────────────────────────────────────────────────────────── */

function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function day(iso) {
  const t = Date.parse(iso || "");
  return isFinite(t) ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
}

let current = null;

/** The menu's rows: the files OneDrive has (online) or the ones saved here (offline), each with what can be done. */
export function menuRows(files, saved) {
  const rows = sortFiles(files).map(function (f) {
    const s = saved[f.id] || null;
    return { id: f.id, name: f.name, where: folderLabel(f.folder), size: f.size, modified: f.modified, file: f, saved: s,
      status: s ? s.status : "" };
  });
  Object.keys(saved).forEach(function (id) {
    if (!rows.some((r) => r.id === id)) {
      const s = saved[id];
      rows.push({ id, name: s.name, where: folderLabel(s.folder), size: s.size, modified: s.modified, file: null, saved: s, status: s.status });
    }
  });
  return rows;
}

/** A row's state line: "Downloading 45%", the person's own save ("Saved on this iPad", "Sending 45%", "Sent", "Saved as
    a separate file", "Not sent — tap to retry"; for `me` - a person who may not save back reads that a waiting save is
    not sent, or may already be in OneDrive: reviews MR2-1, R3-FLOW-1), or what its status says. */
function stateText(s, done, size, me) {
  if (!s) return "";
  if (s.status === "downloading" && size) return "Downloading " + Math.min(99, Math.floor((done / size) * 100)) + "%";
  if (s.save && s.status !== "downloading") return saveTextFor(s.save, deviceWord(typeof window !== "undefined" ? window : null), saveBackFor(me), !PLAN_SAVE_BACK);
  return statusText(s.status, !!s.file) + (s.dl && s.dl.error && s.status !== "downloading" ? " — " + s.dl.error : "");
}
/** A row's bar: its download's, or its save's on the way to OneDrive. */
function barOf(s, done, size) {
  if (s && s.save && s.status !== "downloading") return sendBar(s.save);
  return s ? progressOf(s, done, size) : null;
}

/** A row for `me` (the signed-in person): the name as typed (D2), Send now / Retry only for a person who may save back
    (saveBackFor: "Can upload to OneDrive" - review MR2-1). Exported for tests/p11-plans-all.test.mjs. */
export function rowHtml(r, noSave, me) {
  const s = r.saved;
  const meta = [r.where, r.size != null ? fmtSize(r.size) : "", day(r.modified)].filter(Boolean).join(" · ");
  const state = s ? stateText(s, s.job ? s.job.done : 0, s.job ? s.job.size : 0, me) : "";
  const openable = (s && (s.file || hasLocal(s))) || r.file;
  const btns = [];
  if (openable) btns.push('<button type="button" class="btn btn-sm" data-pl-act="open" data-id="' + esc(r.id) + '">Open</button>');
  if (noSave) { /* an iPhone or iPad home-screen app: no saving here (IOS_HOME) */ }
  else if (s && hasLocal(s)) {
    // the person's own save waits here: it is sent (Send now / Retry), never downloaded over - offered only to a person
    // who may save back (one who lost "Can upload to OneDrive" keeps it on the device: review MR2-1)
    if (saveBackFor(me) && s.save && (s.save.state === "kept" || s.save.state === "failed")) {
      btns.push('<button type="button" class="btn btn-ghost btn-sm" data-pl-act="send" data-id="' + esc(r.id) + '">' +
        (s.save.state === "failed" ? "Retry" : "Send now") + "</button>");
    }
  }
  else if (!s && r.file) btns.push('<button type="button" class="btn btn-ghost btn-sm" data-pl-act="save" data-id="' + esc(r.id) + '">Save to this device</button>');
  else if (s && s.status === "downloading") btns.push('<button type="button" class="btn btn-ghost btn-sm" data-pl-act="pause" data-id="' + esc(r.id) + '">Pause</button>');
  else if (s && (s.status === "paused" || s.status === "stopped" || s.status === "missing" || s.status === "outdated") && r.file) {
    btns.push('<button type="button" class="btn btn-ghost btn-sm" data-pl-act="save" data-id="' + esc(r.id) + '">' +
      (s.status === "stopped" ? "Try again" : s.status === "outdated" ? "Update now" : "Resume") + "</button>");
  }
  return '<div class="pl-row" data-id="' + esc(r.id) + '">' +
    '<div class="pl-name">' + esc(r.name) + "</div>" +
    (meta ? '<div class="pl-meta">' + esc(meta) + "</div>" : "") +
    '<div class="pl-state' + (s && (s.save ? s.save.state === "sent" : s.status === "saved") ? " ok" : "") + '"' + (state ? "" : " hidden") + ">" + esc(state) + "</div>" +
    progressHtml(barOf(s, s && s.job ? s.job.done : 0, s && s.job ? s.job.size : 0)) +
    '<div class="pl-btns">' + btns.join("") + "</div></div>";
}

/** A row's bar moved in place (progressHtml's). */
function setBar(bar, p) {
  if (!bar) return;
  bar.hidden = !p;
  bar.className = "plan-prog" + (p ? " " + p.kind : "");
  bar.setAttribute("aria-valuenow", String(p ? p.pct : 0));
  bar.firstChild.style.width = (p ? p.pct : 0) + "%";
}

function focusables(c) {
  return Array.prototype.slice.call(c.host.querySelectorAll(".pl-card button, .pl-card a[href]")).filter((n) => !n.disabled);
}

function closeMenu() {
  if (!current) return;
  const c = current;
  current = null;
  if (c.off) c.off();
  clearTimeout(c.repaint);
  document.removeEventListener("keydown", c.onKey, true);
  c.host.remove();
  // back to the 📐 that opened it - or, when the page redrew it meanwhile, to this project's new one
  let to = c.from && c.from.isConnected ? c.from : null;
  if (!to && c.o.root && c.o.root.querySelector) {
    to = c.o.root.querySelector('[data-plans="' + String(c.o.projectId).replace(/["\\]/g, "") + '"] [data-plan-menu]');
  }
  try { if (to && to.focus) to.focus(); } catch (e) { /* */ }
}

function say(text, kind) {
  if (!current) return;
  const n = current.host.querySelector(".pl-say");
  n.textContent = text || "";
  n.className = "pl-say" + (kind ? " " + kind : "");
}

/** The menu's words for this device and person: its lead and its foot (pure: the tests read them). `none`: an account
    plans are not open to (map/plans.js planFilesFor false: no list, no library - PLANS_CLOSED). */
export function menuText(number, hand, none) {
  if (none) return { lead: PLANS_CLOSED, foot: "" };
  return {
    lead: hand
      ? "Open puts the plan on this device first (the green bar), then opens it in the takeoff app — with no signal next time too. " +
        "Saved plans update by themselves while the portal is open."
      : "Open a plan in the takeoff app, or save it on this device to open with no signal. Saved plans update by themselves while the portal is open.",
    // the Plans Archive is a folder only Chrome or Edge on a computer opens: never offered on a phone or a tablet
    foot: '<a href="plans-library.html">Plans Library</a>' +
      (hand ? "" : '<a href="' + esc(plansLink(number)) + '" target="_blank" rel="noopener">Plans Archive (Edge or Chrome on a computer) ↗</a>'),
  };
}

async function openMenu(o) {
  closeMenu();
  const hand = handheld(window);
  const words = menuText(o.number, hand, !!o.none);
  const host = document.createElement("div");
  host.className = "pl-sheet";
  host.innerHTML = '<div class="pl-card" role="dialog" aria-modal="true" aria-labelledby="plMenuT">' +
    '<div class="pl-hd"><span id="plMenuT">📐 Plans for ' + esc(o.number) + "</span>" +
    '<button type="button" class="pl-x" aria-label="Close">✕</button></div>' +
    (o.title ? '<div class="pl-proj">' + esc(o.title) + "</div>" : "") +
    '<div class="pl-lead">' + esc(words.lead) + "</div>" +
    (o.none ? "" : '<div class="pl-list"><div class="pl-empty">Loading the plan files…</div></div>' +
      '<div class="pl-say" role="status" aria-live="polite"></div>' +
      '<div class="pl-ft">' + words.foot + "</div>") + "</div>";
  document.body.appendChild(host);
  const c = current = { host, from: o.from, o, files: null, off: null, onKey: null, repaint: null, keys: {} };
  c.onKey = function (e) {
    // the takeoff app's frame over the menu has its own keys (its bar's Escape closes the frame, not this)
    if (current !== c || frameOpen()) return;
    if (e.key === "Escape") { e.preventDefault(); closeMenu(); return; }
    if (e.key === "Tab") {
      // the sheet is modal: Tab goes round inside it
      const f = focusables(c);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener("keydown", c.onKey, true);
  // the backdrop closes the sheet only when the press began on it too (not a drag out of the card), and not in the first
  // half second (the second click of a double click on 📐)
  let downOnBackdrop = false;
  const openedAt = Date.now();
  host.addEventListener("pointerdown", function (e) { downOnBackdrop = e.target === host && Date.now() - openedAt > 500; });
  host.addEventListener("click", function (e) {
    if (e.target === host) { if (downOnBackdrop) closeMenu(); return; }
    if (e.target.closest && e.target.closest(".pl-x")) { closeMenu(); return; }
    const b = e.target.closest ? e.target.closest("[data-pl-act]") : null;
    if (b && !b.disabled) act(c, b.getAttribute("data-pl-act"), b.getAttribute("data-id"));
  });
  setTimeout(function () { const x = host.querySelector(".pl-x"); if (x) x.focus(); }, 20);
  // an account that may not open plans (a profile missing, turned off or the agents account: planFilesFor - D1): the
  // plain sentence, nothing asked of the broker, the library never loaded
  if (o.none) return;

  try {
    c.L = await library();
  } catch (e) {
    if (current === c) c.host.querySelector(".pl-list").innerHTML = '<div class="pl-empty">The plan files could not be opened on this page just now. Reload the page and try again.</div>';
    return;
  }
  if (current !== c) return;
  c.off = c.L.onChange(function (m) {
    if (current !== c || !m || !c.keys[m.key]) return;          // another project's plan: nothing to redraw here
    if (m.t === "progress") { paintProgress(c, m); return; }
    if (m.t === "send") { paintSend(c, m); return; }
    clearTimeout(c.repaint);
    c.repaint = setTimeout(function () { if (current === c) paint(c); }, 150);
  });
  try {
    const got = await onedrive.plansList([o.projectId]);
    if (current !== c) return;
    c.files = got[String(o.projectId)] ? got[String(o.projectId)].files : [];
  } catch (e) {
    if (current !== c) return;
    c.files = null;
    c.error = e && e.code === "offline" ? "You're offline — only the plans saved on this device can open."
      : (e && e.message) || "The plan files could not be listed just now.";
  }
  paint(c);
}

/** Only the state line and the bar of the row that is downloading change: its buttons stay where the pointer is. */
function paintProgress(c, m) {
  const id = String(m.key).slice(String(m.key).indexOf("|") + 1);
  const row = Array.prototype.find.call(c.host.querySelectorAll(".pl-row"), (n) => n.getAttribute("data-id") === id);
  const s = c.savedIndex && c.savedIndex[id];
  if (!row || !s) return;
  if (s.status !== "downloading") { clearTimeout(c.repaint); c.repaint = setTimeout(function () { if (current === c) paint(c); }, 150); return; }
  const n = row.querySelector(".pl-state");
  n.hidden = false;
  n.textContent = stateText(s, m.done, m.size, c.o.me);
  setBar(row.querySelector(".plan-prog"), progressOf(s, m.done, m.size));
}

/** A save on its way to OneDrive: only its row's line and bar change. */
function paintSend(c, m) {
  const id = String(m.key).slice(String(m.key).indexOf("|") + 1);
  const row = Array.prototype.find.call(c.host.querySelectorAll(".pl-row"), (n) => n.getAttribute("data-id") === id);
  const s = c.savedIndex && c.savedIndex[id];
  if (!row || !s || !hasLocal(s)) return;
  s.save = { state: "sending", pct: m.size ? Math.min(99, Math.floor((m.sent / m.size) * 100)) : 0 };
  const n = row.querySelector(".pl-state");
  n.hidden = false;
  n.textContent = stateText(s, 0, 0, c.o.me);
  setBar(row.querySelector(".plan-prog"), sendBar(s.save));
}

async function paint(c) {
  let saved = {};
  let readError = "";
  if (c.L.supported()) {
    try { saved = await c.L.savedFor(c.o.projectId); } catch (e) {
      saved = {};
      readError = "The plans saved on this device could not be read just now.";
    }
  }
  if (current !== c) return;
  c.savedIndex = saved;
  const who = c.L.owner();
  c.keys = {};
  (c.files || []).concat(Object.keys(saved).map((id) => ({ id }))).forEach(function (f) { c.keys[who + "|" + f.id] = true; });
  const rows = menuRows(c.files || [], saved);
  const list = c.host.querySelector(".pl-list");
  const notes = [c.error, readError].filter(Boolean).map((t) => '<div class="pl-empty">' + esc(t) + "</div>").join("");
  // the button that had the focus is drawn again: the focus goes back to it (or to ✕), never to the page behind
  const a = document.activeElement;
  const wasId = a && list.contains(a) ? a.getAttribute("data-id") || "" : null;
  const wasAct = wasId !== null && a.getAttribute ? a.getAttribute("data-pl-act") : null;
  // an iPhone or iPad home-screen app with the frame switched off: no saving (IOS_HOME); with the frame, it saves here
  const ios = iosHomeRefused();
  if (!rows.length) {
    list.innerHTML = notes || '<div class="pl-empty">' + esc(c.files ? "No plan files for this project in OneDrive." : "Nothing is saved on this device for this project.") + "</div>";
  } else {
    list.innerHTML = notes + rows.map(function (r) { return rowHtml(r, ios, c.o.me); }).join("");
  }
  if (wasId !== null) {
    // the same button of the same row; else that row's last one (the Save / Pause / Resume that took its place)
    const mine = Array.prototype.filter.call(list.querySelectorAll("[data-pl-act]"), (x) => x.getAttribute("data-id") === wasId);
    const n = mine.find((x) => x.getAttribute("data-pl-act") === wasAct) || mine[mine.length - 1];
    try { (n || c.host.querySelector(".pl-x")).focus(); } catch (e) { /* */ }
  }
  if (ios) say(IOS_HOME, "warn");
  else if (!c.L.supported()) say(c.L.UNSUPPORTED, "warn");
}

function act(c, what, id) {
  const L = c.L;
  if (!L) return;
  const f = c.files ? c.files.find((x) => x.id === id) : null;
  if (what === "open") {
    const s = c.savedIndex && c.savedIndex[id];
    const done = function (r) { if (current === c) say(r.ok ? (r.note || "") : handoffProblem(r), r.ok && !r.note ? "" : "warn"); };
    if (usesFrame()) {
      // a phone or a tablet: on this device first (the row's green bar), then the frame - nothing opens a tab, so
      // nothing has to happen inside the click; the menu closed meanwhile opens nothing
      say("Opening…");
      L.openOnDevice({ projectId: c.o.projectId, number: c.o.number, projectTitle: c.o.title, itemId: id, name: (f || s || {}).name, file: f,
        still: function () { return current === c; }, me: c.o.me }, done, function (text) { if (current === c) say(text); });
      return;
    }
    // in the click itself: the new tab must open now, before anything is awaited
    say("Opening in the takeoff app…");
    // a copy saved here opens from the device (no signal needed); otherwise the file in OneDrive, over byte ranges
    if (s && s.file) L.open(id, done);
    else if (f) L.openOnline(c.o.projectId, c.o.number, f, done);
    return;
  }
  if (what === "save" && f) {
    say("Saving " + f.name + " on this device…");
    L.save({ projectId: c.o.projectId, number: c.o.number, projectTitle: c.o.title, file: f }).then(function (r) {
      if (current === c) say(r && r.paused ? "Paused." : "Saved on this device — it opens with no signal.", r && r.paused ? "" : "ok");
    }, function (e) {
      if (current === c) say((e && e.message) || "Could not save.", "warn");
    });
    return;
  }
  if (what === "pause") { L.pause(id); return; }
  if (what === "send") {
    // the person's own Retry / Send now (no wait after earlier failures)
    say("Sending your save to OneDrive…");
    L.sendSaved(id, { manual: true }).then(function (r) {
      if (current !== c) return;
      if (r && r.sent) say(r.mode === "copy" ? "Saved in OneDrive as a separate file: " + r.name + " — nothing was overwritten." : "Sent to OneDrive.", "ok");
      else say("");
    }, function (e) {
      if (current === c) say((e && e.message) || "The save was not sent.", "warn");
    });
  }
}
