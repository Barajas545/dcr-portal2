/* The Plans Library page (owner 2026-10-26: the old portal's plans-library.html, for Portal 2).

   The plan files this person saved on this device (js/plan-library.js), by project: each opens in the takeoff app in a
   new tab - with no signal too, once the app said it keeps itself on this device - and shows whether it is the version
   OneDrive holds, downloading, paused or stopped. A newer version downloads by itself while a portal page is open and
   online; "Check now" asks at once. Remove takes a copy off the device.

   Works offline: the page is in the service worker's list, and the sign-in this device holds is read without the
   network (boot's offline mode). For everyone signed in, prices or not (map/plans.js planFilesFor - IM step 5, the
   owner's D1 of 2026-12-19: every active person but the agents account; the broker refuses anyone else); an account
   plans are no longer open to (turned off, the agents account - never for Sees prices: D8) finds its saved plans gone
   from the device once this page (or Search, a project, Home) reads its profile online.

   On a phone or a tablet (owner decision Q4, 2026-11-04) Open first brings the copy here up to the version OneDrive
   holds (when online), then opens it in the portal's own copy of the takeoff app, in a frame over this page
   (js/plan-library.js openOnDevice, js/plan-frame.js) - the home-screen app included: it shares this storage, so it is
   no longer told to use Safari, and its saved plans download by themselves too.

   The save back (owner decisions Q1-Q3, 2026-11-04): a Save in the frame's takeoff app is kept on this device and sent
   to OneDrive (js/plan-library.js keepSave / sendSaved); its row says "Saved on this iPad", "Sending 45% — keep this
   screen open", "Sent", "Saved as a separate file" or "Not sent — tap to retry" (map/plan-library.js saveText), with
   Send now / Retry - only for a person who holds "Can upload to OneDrive" (map/plans.js saveBackFor; one who lost it
   reads map/plan-library.js heldSaveWords / heldLandedWords: reviews MR2-1, R3-FLOW-1); it is never downloaded over, and
   Remove says first that it is not in OneDrive yet. Every plan name is shown as typed (D2). */

import { boot, el, esc, confirmBox, maskFor } from "./shell.js";
import { planFilesFor, deviceWord, saveBackFor, PLAN_SAVE_BACK, PLANS_CLOSED } from "../map/plans.js";
import { folderLabel, fmtSize, fmtAgo, statusText, readyFresh, progressOf, progressHtml, saveTextFor, sendBar, hasLocal, purgeText } from "../map/plan-library.js";
import { handoffProblem, lastReady, iosHomeRefused, usesFrame, IOS_HOME } from "../plan-handoff.js";
import * as L from "../plan-library.js";

const state = { me: null, rows: [], busy: false, timer: null, pics: {}, picsFor: null, picsBusy: false, picsAgain: false };

function day(iso) {
  const t = Date.parse(iso || "");
  return isFinite(t) ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
}
function say(text, kind) {
  el("libSay").textContent = text || "";
  el("libSay").className = "lib-say" + (kind ? " " + kind : "");
}

async function paintBar() {
  const u = await L.usage();
  const last = await L.lastChecked();
  const free = u.quota != null && u.usage != null ? Math.max(0, u.quota - u.usage) : null;
  el("libBar").innerHTML =
    "<span><b>" + u.plans + " plan" + (u.plans === 1 ? "" : "s") + "</b> · " + esc(fmtSize(u.bytes)) + " on this device" +
    (free != null ? " · " + esc(fmtSize(free)) + " free for the portal" : "") + "</span>" +
    "<span>" + (last ? "Checked for new versions " + esc(fmtAgo(last, Date.now())) : "Not checked for new versions yet") + "</span>" +
    '<button type="button" class="btn btn-ghost btn-sm" id="libCheck"' + (navigator.onLine === false ? " disabled" : "") + ">Check now</button>";
}

function paintTool() {
  const n = el("libTool");
  if (iosHomeRefused()) {                                   // the frame switched off: the home-screen app is told to use Safari
    n.hidden = false;
    n.className = "lib-note warn";
    n.textContent = IOS_HOME;
    return;
  }
  if (!state.rows.length) { n.hidden = true; return; }
  n.hidden = false;
  const at = lastReady();
  const ok = readyFresh(at, Date.now());
  n.className = "lib-note" + (ok ? " ok" : " warn");
  n.textContent = ok
    ? "The takeoff app is kept on this device (it said so " + fmtAgo(at, Date.now()) + "): saved plans open with no signal."
    : "Open one plan while online now and then: this device then keeps the takeoff app, and saved plans open with no signal.";
}

function paintNet() {
  const n = el("libNet");
  n.hidden = navigator.onLine !== false;
  n.textContent = "You're offline. Saved plans still open; new versions download once you're back online.";
}

function stateLine(r, done, size) {
  // the person's own save (kept here, on its way to OneDrive, sent, not sent) says more than the copy's status
  // (for the person: a waiting save they may not send reads so, one that may be in OneDrive says that - reviews MR2-1,
  // R3-FLOW-1)
  if (r.save && r.status !== "downloading") return { text: saveTextFor(r.save, deviceWord(window), saveBackFor(state.me), !PLAN_SAVE_BACK), bar: sendBar(r.save) };
  const pct = size ? Math.min(99, Math.floor((done / size) * 100)) : null;
  let s = r.status === "downloading" && pct !== null ? "Downloading " + pct + "%" +
    (r.job && r.job.rate ? " · " + fmtSize(r.job.rate) + "/s" : "") : statusText(r.status, !!r.file);
  if (r.savedAt && r.status === "saved") s += " · " + day(r.savedAt);
  if (r.dl && r.dl.error && r.status !== "downloading") s += " — " + r.dl.error;
  return { text: s, bar: progressOf(r, done, size) };
}

/** A row's bar moved in place (progressHtml's). */
function setBar(bar, p) {
  if (!bar) return;
  bar.hidden = !p;
  bar.className = "plan-prog" + (p ? " " + p.kind : "");
  bar.setAttribute("aria-valuenow", String(p ? p.pct : 0));
  bar.firstChild.style.width = (p ? p.pct : 0) + "%";
}

function rowHtml(r) {
  const meta = [folderLabel(r.folder), r.size ? fmtSize(r.size) : r.latest && r.latest.size ? fmtSize(r.latest.size) : "",
    r.modified ? "version of " + day(r.modified) : ""].filter(Boolean).join(" · ");
  const line = stateLine(r, r.job ? r.job.done : 0, r.job ? r.job.size : 0);
  const sv = r.save && r.status !== "downloading" ? r.save.state : "";
  const kind = sv ? (sv === "sent" ? " ok" : sv === "failed" || sv === "lost" ? " warn" : "")
    : r.status === "saved" ? " ok" : r.status === "stopped" || r.status === "gone" || r.status === "denied" ? " warn" : "";
  const b = [];
  if (r.file || hasLocal(r)) b.push('<button type="button" class="btn btn-sm" data-act="open" data-id="' + esc(r.itemId) + '">Open</button>');
  if (r.status === "downloading") b.push('<button type="button" class="btn btn-ghost btn-sm" data-act="pause" data-id="' + esc(r.itemId) + '">Pause</button>');
  if (hasLocal(r)) {
    // the person's own save waits here: it is sent (Send now / Retry), never downloaded over - offered only to a person
    // who may save back (one who lost "Can upload to OneDrive" keeps it on the device: review MR2-1)
    if (saveBackFor(state.me) && (sv === "kept" || sv === "failed")) {
      b.push('<button type="button" class="btn btn-ghost btn-sm" data-act="send" data-id="' + esc(r.itemId) + '"' +
        (navigator.onLine === false ? " disabled" : "") + ">" + (sv === "failed" ? "Retry" : "Send now") + "</button>");
    }
  } else if (r.status === "paused" || r.status === "stopped" || r.status === "missing" || r.status === "outdated") {
    b.push('<button type="button" class="btn btn-ghost btn-sm" data-act="resume" data-id="' + esc(r.itemId) + '"' +
      (navigator.onLine === false ? " disabled" : "") + ">" + (r.status === "stopped" ? "Try again" : r.status === "outdated" ? "Update now" : "Resume") + "</button>");
  }
  b.push('<button type="button" class="btn btn-ghost btn-sm" data-act="remove" data-id="' + esc(r.itemId) + '">Remove</button>');
  return '<div class="lib-row" data-key="' + esc(r.key) + '">' +
    '<div class="lib-name">' + esc(r.name) + "</div>" +
    (meta ? '<div class="lib-meta">' + esc(meta) + "</div>" : "") +
    '<div class="lib-state' + kind + '"><span class="lib-state-t">' + esc(line.text) + "</span>" + progressHtml(line.bar) + "</div>" +
    '<div class="lib-btns">' + b.join("") + "</div></div>";
}

/** A save on its way to OneDrive: only its row's line and bar change. */
function paintSend(m) {
  const r = state.rows.find((x) => x.key === m.key);
  const row = Array.prototype.find.call(document.querySelectorAll(".lib-row"), (n) => n.getAttribute("data-key") === m.key);
  if (!r || !row || !hasLocal(r)) { queueRender(); return; }
  const was = r.save && r.save.state;
  r.save = { state: "sending", pct: m.size ? Math.min(99, Math.floor((m.sent / m.size) * 100)) : 0 };
  if (was !== "sending") { queueRender(); return; }               // its buttons change (no Send now while it goes)
  const line = stateLine(r, 0, 0);
  row.querySelector(".lib-state-t").textContent = line.text;
  setBar(row.querySelector(".plan-prog"), line.bar);
}

/** Only the downloading row's line and bar change while it downloads: its buttons stay where the pointer is. */
function paintProgress(m) {
  const r = state.rows.find((x) => x.key === m.key);
  const row = Array.prototype.find.call(document.querySelectorAll(".lib-row"), (n) => n.getAttribute("data-key") === m.key);
  if (!r || !row) { queueRender(); return; }
  r.job = { done: m.done, size: m.size, rate: m.rate };
  if (r.status !== "downloading") { r.status = "downloading"; queueRender(); return; }
  const line = stateLine(r, m.done, m.size);
  row.querySelector(".lib-state-t").textContent = line.text;
  setBar(row.querySelector(".plan-prog"), line.bar);
}

/* ── the projects' pictures (js/plan-pictures.js: kept on this device, so they show with no signal too) ── */

/** The ids of the projects with a plan of this person's saved here. */
function projectIds() {
  const seen = {};
  state.rows.forEach(function (r) { seen[String(r.projectId)] = true; });
  return Object.keys(seen);
}

function picHtml(pid) {
  const u = state.pics[String(pid)];
  return '<span class="lib-pic" data-pic="' + esc(pid) + '">' + (u ? '<img src="' + esc(u) + '" alt="">' : '<span class="ph">🏠</span>') + "</span>";
}

/** The pictures of these projects: the kept ones at once, then (online) each one as it is now. Once per set of projects,
    again when the connection comes back and every 5 minutes (a picture that failed is fetched again). Never throws. */
async function loadPictures(pids, again) {
  const key = pids.slice().sort().join(",");
  if (!again && key === state.picsFor) return;
  if (state.picsBusy) { state.picsAgain = true; return; }
  state.picsBusy = true;
  state.picsFor = key;
  try {
    const P = await import("../plan-pictures.js");
    const who = L.owner();
    state.pics = await P.shown(who, pids);
    paintPictures();
    if (navigator.onLine !== false) {
      state.pics = await P.refresh(who, pids, L.ownersHere());
      paintPictures();
    }
  } catch (e) { /* the houses stay */ } finally {
    state.picsBusy = false;
    if (state.picsAgain) {
      state.picsAgain = false;
      loadPictures(projectIds(), true);
    }
  }
}

function paintPictures() {
  Array.prototype.forEach.call(document.querySelectorAll("[data-pic]"), function (n) {
    const u = state.pics[n.getAttribute("data-pic")];
    const img = n.querySelector("img");
    if (u && (!img || img.getAttribute("src") !== u)) n.innerHTML = '<img src="' + esc(u) + '" alt="">';
    else if (!u && img) n.innerHTML = '<span class="ph">🏠</span>';
  });
}

async function render() {
  const mask = maskFor(state.me);                            // (the project's title is kept with a plan: an older copy as typed)
  state.rows = (await L.list()).map(function (r) { return Object.assign({}, r, { projectTitle: mask(r.projectTitle) }); });
  paintTool();
  paintNet();
  await paintBar();
  if (!state.rows.length) {
    el("libList").innerHTML = '<div class="lib-empty">Nothing saved on this device yet.<br>Search a project, tap 📐, then ' +
      "<b>Save to this device</b>.</div>";
    loadPictures([]);                                        // the pictures kept for plans removed go too
    return;
  }
  const groups = [];
  state.rows.forEach(function (r) {
    let g = groups.find((x) => x.pid === r.projectId);
    if (!g) groups.push(g = { pid: r.projectId, number: r.number, title: r.projectTitle, rows: [] });
    g.rows.push(r);
  });
  el("libList").innerHTML = groups.map(function (g) {
    return '<div class="lib-proj"><a class="lib-proj-hd" href="project.html?id=' + encodeURIComponent(g.pid) + '">' + picHtml(g.pid) +
      '<span class="lib-proj-t"><b>' + esc(g.number) + "</b><span>" + esc(g.title && g.title !== g.number ? g.title : "") + "</span></span></a>" +
      g.rows.map(rowHtml).join("") + "</div>";
  }).join("");
  loadPictures(groups.map((g) => String(g.pid)));
}

let queued = false;
function queueRender() {
  if (queued) return;
  queued = true;
  setTimeout(function () { queued = false; render().catch(function () { /* the next change draws again */ }); }, 150);
}

async function checkNow() {
  if (state.busy || navigator.onLine === false) return;
  state.busy = true;
  say("Asking OneDrive for new versions…");
  try {
    const s = await L.checkUpdates();
    await L.clearHolds();
    if (s.revoked) {
      say(purgeText(s.purged, deviceWord(window)) || "Your account no longer opens plan files, so the plans saved here were removed from this device.", "warn");
      return;
    }
    const bits = ["Checked " + s.checked + " plan" + (s.checked === 1 ? "" : "s") + ":"];
    bits.push(s.updates ? s.updates + " with a new version (downloading now)." : "all up to date.");
    if (s.gone) bits.push(s.gone + " no longer in OneDrive.");
    if (s.denied) bits.push(s.denied + " no longer open to your account.");
    say(bits.join(" "));
  } catch (e) {
    say((e && e.message) || "Could not check for new versions.", "warn");
  } finally {
    if (!iosHomeRefused()) L.autoWork();                     // what already needs it goes on, checked or not
    state.busy = false;
    queueRender();
  }
}

function act(what, id) {
  if (what === "open") {
    const told = function (r) { say(r.ok ? (r.note || "") : handoffProblem(r), r.ok && !r.note ? "" : "warn"); queueRender(); };
    if (usesFrame()) {
      // a phone or a tablet: the newest version on this device first (its green bar here), then the frame
      const r = state.rows.find((x) => x.itemId === id);
      say("Opening…");
      L.openOnDevice({ projectId: r && r.projectId, number: r && r.number, projectTitle: r && r.projectTitle, itemId: id, name: r && r.name,
        me: state.me }, told, function (text) { say(text); });
      return;
    }
    // in the click itself: the new tab opens now
    say("Opening in the takeoff app…");
    L.open(id, told);
    return;
  }
  if (what === "pause") { L.pause(id); return; }
  if (what === "send") {
    // the person's own Retry / Send now (no wait after earlier failures)
    say("Sending your save to OneDrive — keep this screen open…");
    L.sendSaved(id, { manual: true }).then(function (r) {
      if (r && r.sent) say(r.mode === "copy" ? "Saved in OneDrive as a separate file: " + r.name + " — nothing was overwritten." : "Sent to OneDrive.");
      else say("");
    }, function (e) { say((e && e.message) || "The save was not sent.", "warn"); }).finally(queueRender);
    return;
  }
  if (what === "resume") {
    L.resume(id).catch(function (e) { say((e && e.message) || "Could not download it.", "warn"); });
    return;
  }
  if (what === "remove") {
    const r = state.rows.find((x) => x.itemId === id);
    // a save of the person's own that is not in OneDrive yet goes with it: said first
    const unsent = r && hasLocal(r);
    confirmBox(unsent ? "Remove " + r.name + " from this device? Your save of it is NOT in OneDrive yet: removing it loses that work. The plan as it was stays in OneDrive."
      : "Remove " + (r ? r.name : "this plan") + " from this device? It stays in OneDrive.", { title: "Remove", okText: "Remove", danger: true })
      .then(function (yes) { if (yes) return L.remove(id).then(function () { say("Removed from this device."); }); return null; })
      .catch(function (e) { say((e && e.message) || "Could not remove it.", "warn"); })
      .finally(queueRender);
  }
}

async function main() {
  state.me = await boot("", { offline: true });
  const fresh = !!(window.DCR2 && window.DCR2.offline === false);
  if (!planFilesFor(state.me)) {
    // an account plans are no longer open to (turned off, the agents account - never for Sees prices: the owner's D8 of
    // 2026-12-19; a fail-safe, as boot turns such an account away first): what it saved here goes - once the profile was
    // read online, never on an old copy of it, and only for a person with a trace here (plans saved, the takeoff app
    // opened: the takeoff app's stores are the device's - anyone else reaching this page takes nothing from anyone;
    // PRICE-2)
    let gone = null;
    if (fresh && L.supported() && L.tracesHere(L.owner())) { try { gone = await L.purgeOwner(L.owner()); } catch (e) { gone = null; } }
    if (fresh) import("../plan-pictures.js").then(function (P) { return P.forgetAll(L.owner()); }).catch(function () { /* none kept */ });
    const said = purgeText(gone, deviceWord(window));
    el("libList").innerHTML = '<div class="lib-empty">' + esc(PLANS_CLOSED) + (said ? "<br>" + esc(said) : "") + "</div>";
    el("libBar").textContent = "";
    return;
  }
  if (!L.supported()) {
    el("libList").innerHTML = '<div class="lib-empty">' + esc(L.UNSUPPORTED) + "</div>";
    return;
  }
  el("libList").addEventListener("click", function (e) {
    const b = e.target.closest ? e.target.closest("button[data-act]") : null;
    if (b && !b.disabled) act(b.getAttribute("data-act"), b.getAttribute("data-id"));
  });
  el("libBar").addEventListener("click", function (e) {
    if (e.target && e.target.id === "libCheck") checkNow();
  });
  L.onChange(function (m) {
    if (m.t === "progress") paintProgress(m);
    else if (m.t === "send") paintSend(m);
    else if (m.t === "ready") paintTool();
    else queueRender();
  });
  window.addEventListener("online", function () {
    queueRender();
    L.maybeCheck(state.me, { fresh: true });
    if (state.picsFor !== null) loadPictures(projectIds(), true);     // after the first draw: the rows are this person's
  });
  window.addEventListener("offline", queueRender);
  window.addEventListener("storage", function (e) { if (e.key === "dcr2-takeoff-ready-at") paintTool(); });
  try { await L.sweep(); } catch (e) { /* leftovers can wait for the next visit */ }
  await render();
  // new versions, interrupted downloads, copies the browser lost: quietly, while this page is open
  L.maybeCheck(state.me, { fresh }).finally(queueRender);
  state.timer = setInterval(function () {
    L.maybeCheck(state.me, { fresh });
    if (navigator.onLine !== false && state.picsFor !== null) loadPictures(projectIds(), true);
  }, 5 * 60 * 1000);
}

main().catch(function (e) {
  if (e && /not signed in|not for this role/.test(String(e.message))) return;
  el("libList").innerHTML = '<div class="lib-empty">' + esc((e && e.message) || "The Plans Library could not open.") + "</div>";
});
