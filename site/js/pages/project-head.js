/* The project page's header (DCR Desktop 2 docs/PORTAL-PARITY.md §2.1 H1, H5-H9, §3.3; Desktop 2's
   ui/pages/project/workspace.py).

   A phone: the picture, number and name, the status under them, one row with Call, Directions and Add photo, and
   everything else behind "⋯". From 700 px Desktop 2's header: the address (it opens Google Maps), the client's line
   (call, text, mail), tags and dates; the rest of the buttons as they were.

   * Status: a menu for admin and manager; the database's trigger writes the activity line. The message has Undo (not
     after an Undo). Somebody was faster: the same status - said; another one - "theirs or yours"; only other fields
     changed - it goes through on their version, nothing of theirs is touched. No answer for a while is said; a lost one
     is looked up: a change that went in is said as every other, with its Undo. The status note stands beside it.
   * Picture (admin, manager; D13, owner 2026-10-24): choose, take off; on a computer drop one on it, or paste one while
     it has the keyboard. thumb-prep.js makes it in the browser: at most 800 px, re-drawn so no EXIF / GPS goes up, JPEG
     or PNG; repo/files addThumbnail, then the project's pointer (one versioned column). A pointer that cannot be set
     takes its new file back (best effort, as Desktop 2 does).
   * The client: several numbers in one box become a list; a fax or a line with an extension is not offered for a text.
   * Who is here: their first letters; a tap lists the names. Presence is what each device says about itself: a label,
     never markup or style.
   * Words typed by people are shown, and copied, as Overview shows them: an amount in them is hidden from a person
     without "Sees prices" (map/shown-words.js "project"). */

import { el, esc, toast, confirmBox, errorText } from "./shell.js";
import { presenceColor } from "../common2.js";
import * as projectsRepo from "../repo/projects.js";
import * as filesRepo from "../repo/files.js";
import { nameBook } from "../repo/people.js";
import { STATUS_ORDER, statusLabel, laneColor } from "../map/status.js";
import { projectTitle, switcherLabel, addressLine } from "../map/projects.js";
import { fullName, mapsUrl, directionsUrl, mailAddresses } from "../map/project-links.js";
import { dialNumbers, textNumbers, callsOf as numbersOf, oneNumber, telHref, smsHref } from "../map/phone.js";
import { PHONE } from "../map/project-tabs.js";
import { oldPortalUrl } from "../map/legacy.js";
import { fmtDay } from "../map/pacific.js";
import { pictureFiles, asksClipboard, clipboardPicture } from "../picture-files.js";
import { openMenu, copyWords } from "./menu.js";
import { sayWhenSlow, unanswered } from "./patience.js";
import { inTime } from "./kept-words.js";

let ctx = null, hooks = {};
const TAGS_SHOWN = 4;                        // as Desktop 2's header

/** Once, before the project is there. hooks: {poke(place), refresh(), keys(), newProject(), photo()} */
export function wireHead(c, h) {
  ctx = c; hooks = h || {};
  el("pjThumbEdit").hidden = !ctx.canWrite;       // the picture: can_edit('projects') (rows, Storage, the pointer)
  el("pjThumbEdit").addEventListener("click", function () { el("pjThumbIn").click(); });
  el("pjThumbIn").addEventListener("change", function () {
    const f = this.files && this.files[0];
    this.value = "";
    changeThumb(f);
  });
  el("pjThumbDel").addEventListener("click", dropThumb);
  if (ctx.canWrite) wirePicture(el("pjThumb").parentNode);
  el("pjMore").addEventListener("click", function () { openMore(el("pjMore")); });
  // a right-click on the names opens the same menu (over marked words or a link the browser's own stays)
  el("pjName").addEventListener("contextmenu", function (e) {
    const t = e.target;
    if (!ctx.project || (t.closest && t.closest("a, select, input")) || String(window.getSelection && window.getSelection()) !== "") return;
    e.preventDefault();
    openMore(el("pjMore"));
  });
  el("pjHere").addEventListener("click", function () { openMenu({ title: "Who has this project open", items: hereItems(), from: el("pjHere") }); });
  el("pjPhoto").hidden = !ctx.canFiles;
  el("pjPhoto").addEventListener("click", function () { hooks.photo(); });
  el("pjCall").addEventListener("click", function (e) {
    const n = callsOf(ctx.project);
    if (n.length < 2) return;                                    // one number: the link itself
    e.preventDefault();
    openMenu({ title: "Call " + clientName(), from: el("pjCall"), items: n.map(function (x) { return { label: x.shown, href: telHref(x.dial) }; }) });
  });
}

const words = function (t) { return ctx.words("project")(t); };
function clientName() { return words(ctx.project && ctx.project.projectClientName) || "the client"; }
function name() { return words(projectTitle(ctx.project)); }

/** Its address as this person may see it, for the maps too. */
function placeShown(p) {
  return { projectAddress: words(p.projectAddress), projectCity: words(p.projectCity), projectState: words(p.projectState), projectZip: words(p.projectZip) };
}
/** The client's numbers and mail addresses, the same way: an amount typed beside a number is no number. */
function phoneShown(p) { return words(p && p.projectPhoneNumber); }
/** The numbers to call and to text, words beside them or not (map/phone.js callsOf). */
function callsOf(p) { return numbersOf(phoneShown(p)); }
function textsOf(p) { const t = phoneShown(p); return dialNumbers(t).length ? textNumbers(t) : /fax|landline|\bext|\bx ?[0-9]/i.test(t) ? [] : oneNumber(t); }

/* ── what it shows ─────────────────────────────────────────────────── */
export function renderHead() {
  const p = ctx.project;
  if (!p) return;
  document.title = "DCR — " + words([p.internalIDNumber, p.projectName].filter(Boolean).join(" "));
  el("pjTitle").textContent = name();
  const sub = el("pjSub"), place = words(addressLine(p, ", ")), map = mapsUrl(placeShown(p));
  sub.innerHTML = place && map ? '<a href="' + esc(map) + '" target="_blank" rel="noopener" title="Open in Google Maps">' + esc(place) + "</a>" : esc(place || "No address yet");
  paintStatus(p);
  paintClient(p);
  const tags = (p.checkTagNames || []).map(words).filter(Boolean);
  const dates = [["Created", p.projectDate], ["Start", p.projectStartDate], ["Completed", p.projectCompletedDate]]
    .filter(function (d) { return d[1]; }).map(function (d) { return d[0] + " " + fmtDay(d[1]); });
  const facts = el("pjTags");
  facts.innerHTML = tags.slice(0, TAGS_SHOWN).map(function (t) { return '<span class="pj-chiptag">' + esc(t) + "</span>"; }).join("") +
    (tags.length > TAGS_SHOWN ? '<span class="pj-chiptag" title="' + esc(tags.slice(TAGS_SHOWN).join(", ")) + '">+' + (tags.length - TAGS_SHOWN) + "</span>" : "") +
    (dates.length ? '<span class="pj-dates">' + esc(dates.join(" · ")) + "</span>" : "");
  const old = oldPortalUrl(p);
  el("pjOldPortal").hidden = !old;
  if (old) el("pjOldPortal").href = old;
  el("pjPm").href = "pm.html?id=" + encodeURIComponent(p.id);
  const calls = callsOf(p), way = directionsUrl(placeShown(p));
  el("pjCall").hidden = !calls.length;
  if (calls.length) {
    el("pjCall").href = telHref(calls[0].dial);
    el("pjCall").setAttribute("aria-label", "Call " + clientName());
    if (calls.length > 1) el("pjCall").setAttribute("aria-haspopup", "menu"); else el("pjCall").removeAttribute("aria-haspopup");
  }
  el("pjWay").hidden = !way;
  if (way) el("pjWay").href = way;
}

function paintClient(p) {
  const box = el("pjClient"), who = words(p.projectClientName);
  const calls = callsOf(p), texts = textsOf(p), mails = mailAddresses(words(p.projectEmailAddress)), typed = phoneShown(p).trim();
  const link = function (href, text, title) { return '<a href="' + esc(href) + '" title="' + esc(title) + '">' + esc(text) + "</a>"; };
  // (what is no number is still what somebody wrote there: it stands as it is)
  const parts = [who ? "<b>" + esc(who) + "</b>" : "", calls.length ? "" : esc(typed)]
    .concat(calls.map(function (n) { return link(telHref(n.dial), n.shown, "Call"); }),
      texts.map(function (n) { return link(smsHref(n.dial), texts.length > 1 ? "Text " + n.shown : "Text", "Text message to " + n.shown); }),
      mails.map(function (a) { return link("mailto:" + encodeURIComponent(a).replace(/%40/g, "@"), a, "E-mail"); })).filter(Boolean);
  box.innerHTML = parts.join(' <span class="pj-dot">·</span> ');
  box.hidden = !parts.length;
}

/* ── the status ────────────────────────────────────────────────────── */
function paintStatus(p) {
  const st = el("pjStatus");
  st.style.setProperty("--st", laneColor(p.status));
  if (ctx.canWrite) {
    if (!el("pjStatusSel")) {
      st.innerHTML = '<select id="pjStatusSel" aria-label="Project status">' + STATUS_ORDER.map(function (s) {
        return '<option value="' + s + '">' + esc(statusLabel(s)) + "</option>";
      }).join("") + "</select>";
      el("pjStatusSel").addEventListener("change", function () { changeStatus(el("pjStatusSel").value); });
    }
    const sel = el("pjStatusSel");
    if (p.status && !Array.prototype.some.call(sel.options, function (o) { return o.value === p.status; })) sel.add(new Option(p.statusLabel, p.status));
    sel.value = p.status;
    sel.disabled = moving;
  } else st.textContent = p.statusLabel;
  const note = words(p.estimateStatusDescription).trim(), n = el("pjStatusNote");
  n.textContent = note;
  n.title = note;
  n.hidden = !note;
}

let moving = false, said = null;
/** One message about the status at a time: an older Undo would undo something else. */
function tell(text, opts) { if (said) said.remove(); said = toast(text, opts); }
async function changeStatus(want, undoOf) {
  const p = ctx.project;
  if (!p || moving) return;
  if (want === p.status) { renderHead(); return; }
  const was = p.status;
  moving = true;
  renderHeadStatus();
  let again = false;
  const done = function (now) {
    ctx.setProject(now);
    hooks.poke("activity");
    tell("Status changed to " + statusLabel(want) + ".", undoOf ? { kind: "ok" } : { kind: "ok", action: { label: "Undo", run: function () {
      if (ctx.project.status === want) changeStatus(was, want);
      else toast("Somebody changed the status to " + ctx.project.statusLabel + " meanwhile: nothing was undone.", "info");
    } } });
  };
  // this person's own change, whose answer never came (§6.5)
  const mine = function (now) { return now.status === want && !!ctx.me && String(now.updatedBy) === String(ctx.me.id); };
  const slow = function () { tell("Changing the status to " + statusLabel(want) + ": still waiting for an answer.", { kind: "info", ms: 8000 }); };
  try {
    done(await sayWhenSlow(move(p, want), slow));
  } catch (e) {
    if (e && e.code === "PT409" && e.current) {
      if (mine(e.current)) done(e.current);
      else {
        ctx.setProject(e.current);
        if (e.current.status === want) tell("It is already " + statusLabel(want) + " — someone else changed it.", "info");
        else again = await mineOrTheirs(e.current, want);
      }
    } else if (unanswered(e)) {
      const now = await sayWhenSlow(inTime(projectsRepo.getProject(p.id)).catch(function () { return null; }), slow);
      if (now && mine(now)) done(now);
      else if (now) {
        ctx.setProject(now);
        if (now.status === want) tell("It is " + statusLabel(want) + " now.", "info");
        else tell("No answer came, and nothing was changed: the status is " + now.statusLabel + ". Pick it again.", "error");
      } else tell("No answer came. The status may have been changed already: look at it again when the signal is back.", "error");
    } else tell(errorText(e), "error");
  }
  moving = false;
  renderHeadStatus();
  if (again) changeStatus(want, undoOf);
}
function renderHeadStatus() { if (ctx.project) paintStatus(ctx.project); }

/** Sends it once more on their version when they did not touch the status itself: nothing of theirs is overwritten. */
async function move(p, want) {
  try { return await projectsRepo.setStatus(p, want); } catch (e) {
    if (!(e && e.code === "PT409" && e.current) || e.current.status !== p.status) throw e;
    ctx.setProject(e.current);
    return projectsRepo.setStatus(e.current, want);
  }
}

/** Both changed the status: which one stays? */
async function mineOrTheirs(theirs, want) {
  const nameOf = await nameBook().catch(function () { return function () { return ""; }; });
  const who = (nameOf(theirs.updatedBy) || "Someone").split(/\s+/)[0];
  return confirmBox(who + " changed the status to " + theirs.statusLabel + ". You picked " + statusLabel(want) + ".",
    { title: "Someone changed this project first", okText: "Use mine", cancelText: "Keep theirs", safe: true });
}

/* ── the picture ───────────────────────────────────────────────────── */
export async function loadThumb() {
  const box = el("pjThumb"), p = ctx.project;
  el("pjThumbDel").hidden = !ctx.canWrite || !p || p.thumbnailFileId == null;
  if (!p || p.thumbnailFileId == null) { box.textContent = "no preview"; return; }
  try {
    const urls = await filesRepo.thumbnailUrls([p]);
    const u = urls[String(p.id)];
    box.innerHTML = u ? '<img src="' + esc(u) + '" alt="">' : "no preview";
  } catch (e) { box.textContent = "no preview"; }
}

let thumbBusy = false;
function thumbState(on) {
  thumbBusy = on;
  el("pjThumb").classList.toggle("busy", on);
  ["pjThumbEdit", "pjThumbDel"].forEach(function (id) { const b = el(id); if (b) b.disabled = on; });
}
async function changeThumb(file) {
  if (!file || thumbBusy || !ctx.project || !ctx.canWrite) return;
  thumbState(true);
  ctx.notice("", "Making the picture…");
  let row = null;
  try {
    const pic = await (await import("../thumb-prep.js")).prepare(file);
    row = await filesRepo.addThumbnail(ctx.project.id, pic);
    const moved = await projectsRepo.setThumbnail(ctx.project, row.id);
    filesRepo.forgetThumbnails();
    ctx.setProject(moved);                        // draws the new picture
    ctx.notice("ok", "✓ Picture changed");
  } catch (e) {
    if (row) { try { await filesRepo.removeFile(row); } catch (x) { /* it stays an unused older picture */ } }
    ctx.notice("err", e && e.code === "23514" ? "That file is not a live picture of this project." : errorText(e));
  }
  thumbState(false);
}
async function dropThumb() {
  if (thumbBusy || !ctx.project || ctx.project.thumbnailFileId == null) return;
  if (!(await confirmBox("Take this project's picture off? The picture file stays in the project's history.", { title: "Take the picture off", okText: "Take it off" }))) return;
  thumbState(true);
  try {
    const moved = await projectsRepo.setThumbnail(ctx.project, null);
    filesRepo.forgetThumbnails();
    ctx.setProject(moved);
    ctx.notice("ok", "✓ Picture taken off");
  } catch (e) { ctx.notice("err", errorText(e)); }
  thumbState(false);
}
const NO_PICTURE = "There is no picture to paste. Copy a picture first.";
/** A computer's ways: drop one on it, or paste one while it has the keyboard. */
function wirePicture(box) {
  const pic = el("pjThumb");
  pic.tabIndex = 0;
  pic.setAttribute("role", "group");
  pic.setAttribute("aria-label", "Project picture: drop or paste one here");
  box.addEventListener("dragover", function (e) {
    if (!Array.prototype.some.call((e.dataTransfer && e.dataTransfer.types) || [], function (t) { return t === "Files"; })) return;
    e.preventDefault();
    pic.classList.add("over");
  });
  box.addEventListener("dragleave", function (e) { if (!box.contains(e.relatedTarget)) pic.classList.remove("over"); });
  box.addEventListener("drop", function (e) {
    e.preventDefault();
    pic.classList.remove("over");
    const got = pictureFiles(e.dataTransfer);
    if (got.length) changeThumb(got[0]); else toast("That is not a picture: drop a JPEG, PNG, WebP or HEIC photo.", "info");
  });
  document.addEventListener("paste", function (e) {
    if (!box.contains(document.activeElement)) return;
    e.preventDefault();
    const got = pictureFiles(e.clipboardData);
    if (got.length) changeThumb(got[0]); else toast(NO_PICTURE, "info");
  });
}
async function pasteThumb() {
  let f = null;
  try { f = await clipboardPicture(); } catch (e) { toast("The clipboard can't be read here: click the picture and press Ctrl+V, or choose a file.", "info"); return; }
  if (f) changeThumb(f); else toast(NO_PICTURE, "info");
}

/* ── "⋯" ───────────────────────────────────────────────────────────── */
async function copy(text, short) {
  toast((await copyWords(text)) ? "Copied “" + (short || text) + "”." : "This browser did not let the page copy.", "info");
}

function openMore(from) {
  const p = ctx.project;
  if (!p) return;
  const phone = window.innerWidth < PHONE, who = clientName();
  const calls = callsOf(p), texts = textsOf(p), mails = mailAddresses(words(p.projectEmailAddress));
  const place = words(addressLine(p, ", ")), full = words(fullName(p)), map = mapsUrl(placeShown(p)), old = oldPortalUrl(p);
  const fine = !!(window.matchMedia && window.matchMedia("(pointer: fine)").matches);
  const group = function (items) { const g = items.filter(Boolean); if (g.length) g[0].line = true; return g; };
  const items = [].concat(
    group([].concat(
      texts.map(function (n) { return { label: "Text " + who, note: n.shown, href: smsHref(n.dial) }; }),
      mails.map(function (a) { return { label: "E-mail " + who, note: a, href: "mailto:" + encodeURIComponent(a).replace(/%40/g, "@") }; }),
      calls.map(function (n) { return { label: "Copy the client’s number", note: n.shown, run: function () { copy(n.shown); } }; }))),
    group([
      { label: "Copy the full name", note: full, run: function () { copy(full); } },
      { label: "Copy the name", run: function () { copy(words(p.projectName)); } },
      place && { label: "Copy the address", run: function () { copy(place); } },
      map && { label: "Address in Google Maps ↗", href: map, blank: true }]),
    group([
      { label: "Refresh", note: "read everything again", run: function () { hooks.refresh(); } },
      phone && { label: "Progress chart", href: "pm.html?id=" + encodeURIComponent(p.id) },
      { label: "Day report", href: "report-journal.html?id=" + encodeURIComponent(p.id) },
      phone && old && { label: "Old portal ↗", href: old, blank: true },
      phone && { label: "Jump to another project…", run: function () { openJump(from); } },
      phone && here().length > 0 && { label: "Who is here", note: String(here().length), run: function () { openMenu({ title: "Who has this project open", items: hereItems(), from: from }); } },
      fine && { label: "Keys", note: "?", run: function () { hooks.keys(from); } }]),
    ctx.canWrite ? group([
      { label: "Change the picture…", run: function () { el("pjThumbIn").click(); } },
      fine && asksClipboard() && { label: "Paste a picture", run: pasteThumb },
      p.thumbnailFileId != null && { label: "Take the picture off…", run: dropThumb },
      { label: "New project…", run: function () { hooks.newProject(); } }]) : []);
  if (items.length) items[0].line = false;
  openMenu({ title: name(), items: items, from: from });
}

/* ── another project ───────────────────────────────────────────────── */
let list = null;
const go = function (p) { location.href = "project.html?id=" + encodeURIComponent(p.id); };
export async function loadSwitcher() {
  try { list = await projectsRepo.loadProjects(); } catch (e) { return; }
  el("pjJumpList").innerHTML = list.map(function (p) { return '<option value="' + esc(words(switcherLabel(p))) + '"></option>'; }).join("");
  function jump() {
    const v = el("pjJump").value.trim().toLowerCase();
    if (!v) return;
    const hit = list.find(function (p) { return words(switcherLabel(p)).toLowerCase() === v; }) || findJobs(v)[0];
    if (hit && String(hit.id) !== String(ctx.pid)) go(hit);
  }
  el("pjJump").addEventListener("change", jump);
  el("pjJump").addEventListener("keydown", function (e) { if (e.key === "Enter") jump(); });
}
/** The jobs that hold every word, the one with that number first. */
function findJobs(text) {
  const v = text.toLowerCase(), all = v.split(/\s+/).filter(Boolean);
  const hits = (list || []).filter(function (p) {
    const label = words(switcherLabel(p)).toLowerCase();
    return all.every(function (w) { return label.indexOf(w) !== -1; });
  });
  const at = hits.findIndex(function (p) { return String(p.internalIDNumber || "").toLowerCase() === v; });
  if (at > 0) hits.unshift(hits.splice(at, 1)[0]);
  return hits;
}
function openJump(from) {
  if (!list) { toast("The list of projects is still on its way. Try again in a moment.", "info"); return; }
  openMenu({ title: "Jump to another project", from: from, find: {
    placeholder: "Number, name, client, address",
    items: function (text) {
      return findJobs(text).filter(function (p) { return String(p.id) !== String(ctx.pid); }).slice(0, 40).map(function (p) {
        return { label: words(projectTitle(p)), note: words([p.projectClientName, addressLine(p, ", ")].filter(Boolean).join(" · ")), href: "project.html?id=" + encodeURIComponent(p.id) };
      });
    } } });
}

/* ── who is here ───────────────────────────────────────────────────── */
let nameOfPerson = null, lastPresence = null;
/** Names of known people for the faces (never waited for: presence starts at once). */
export function namesFrom(fn) { nameOfPerson = fn; if (lastPresence) paintPresence(lastPresence); }

function here() { return people(lastPresence); }
function people(raw) {
  // live.onPresence may hand a list of states or a map {user_id: state | [metas]}
  let states = [];
  if (Array.isArray(raw)) states = raw;
  else if (raw && typeof raw === "object") {
    Object.keys(raw).forEach(function (k) {
      const v = raw[k];
      if (Array.isArray(v)) v.forEach(function (m) { states.push(Object.assign({ user_id: k }, m)); });
      else if (v && typeof v === "object") states.push(Object.assign({ user_id: k }, v));
    });
  }
  const on = {};
  states.forEach(function (s) {
    if (!s || !s.user_id || (ctx.me && String(s.user_id) === String(ctx.me.id))) return;
    const onIt = String(s.project || "") === String(ctx.pid) || String(s.view || "") === "project:" + ctx.pid ||
      (Array.isArray(s.projects) && s.projects.map(String).indexOf(String(ctx.pid)) !== -1);
    if (!onIt) return;
    const uid = String(s.user_id), prev = on[uid];
    // every field of a presence payload is what that device says about itself: a label, never markup
    // or style (a colour that is not "#rrggbb" is not drawn; the name of a known person is the one
    // the profiles table has)
    on[uid] = { id: uid, name: presenceName(uid, s.name), color: presenceColor(s.color), editing: !!(s.editing || (prev && prev.editing)) };
  });
  return Object.keys(on).map(function (k) { return on[k]; });
}
function presenceName(uid, said) {
  let known = "";
  try { known = nameOfPerson ? String(nameOfPerson(uid) || "") : ""; } catch (e) { known = ""; }
  const text = known || (typeof said === "string" ? said : "");
  return text.replace(/\s+/g, " ").trim().slice(0, 60) || "Someone";
}
function hereItems() {
  const ps = here();
  return ps.length ? ps.map(function (s) { return { label: s.name, note: s.editing ? "is editing" : "" }; }) : [{ label: "Nobody else just now." }];
}

export function paintPresence(raw) {
  lastPresence = raw;
  const ps = people(raw), box = el("pjHere"), ban = el("pjEditing");
  box.textContent = "";
  box.hidden = !ps.length;
  box.setAttribute("aria-label", "Who else has this project open: " + ps.map(function (s) { return s.name; }).join(", "));
  ps.slice(0, 5).forEach(function (s) {
    const ini = s.name.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase();
    const av = document.createElement("span");
    av.className = "pj-av";
    av.style.background = s.color;
    av.title = s.name + (s.editing ? " is editing" : " has this project open");
    av.textContent = ini || "?";
    if (s.editing) {
      const pen = document.createElement("i");
      pen.className = "pj-av-pen";
      pen.textContent = "✎";
      av.appendChild(pen);
    }
    box.appendChild(av);
  });
  if (ps.length > 5) {
    const more = document.createElement("span");
    more.className = "pj-av more";
    more.textContent = "+" + (ps.length - 5);
    box.appendChild(more);
  }
  const editors = ps.filter(function (s) { return s.editing; });
  ban.hidden = !editors.length;
  if (editors.length) {
    ban.textContent = editors.map(function (s) { return s.name.split(/\s+/)[0]; }).join(", ") +
      (editors.length === 1 ? " is" : " are") + " editing this project right now.";
  }
}
