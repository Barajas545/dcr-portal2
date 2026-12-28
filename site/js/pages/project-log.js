/* The section Activity (DCR Desktop 2's name for the log; docs/PORTAL-PARITY.md §2.3 A1-A9, §4.1; its frame is
   side-panel.js): what happened on the project - notes, status changes, updates - under the day it happened, the newest
   first, as DCR Desktop 2 draws it (dcrdesk/ui/pages/project/activity.py). The rules are map/activity-view.js.

   * The 300 newest lines, "Show older" for 300 more, and every open to-do however old, under its own day (the to-dos
     alone are one tap away: the filter "Open to-dos", and the section Open tasks).
   * Filters: the kinds, the open to-dos, words. They look at the words as they are shown: an amount this person may not
     see is hidden before anything is searched, drawn or copied (§5.4).
   * A note is written at the top - on a phone above the keyboard -, as a to-do from the start when "To-do" is on.
     "Steps" adds the company's usual steps (settings.note_steps), one or all that are missing. What is typed is kept on
     this device until the database has it (kept-words.js): a note that is on its way stands under the box with its clock,
     and the box is free for the next one at once.
   * The people who may write notes tick any note off and back (note-ticks.js, with Undo); its author and an admin make it
     a to-do or not. Row level security decides; the page only leaves out what would be refused.
   * Live: a line somebody else wrote or changed lights up.

   project.html?id=N&side=activity&log=<line> (a Search hit for a note) scrolls to that line and marks it; a line that is
   not among those shown is read on its own (repo oneLine) and shown on top under "Found by Search"; a line no longer
   there says so. The mark stays for the visit, only the first read scrolls, and the line is drawn whole. A failed read of
   that line says so and the next read tries again. */

import * as activityRepo from "../repo/activity.js";
import { nameBook } from "../repo/people.js";
import { foldText, withTodos, checkHtml, doneHtml, doneLabel, toLogLine, cleanNote, NOTE_MAX } from "../map/activity.js";
import { KINDS, countKinds, statusNote, filterWords, matches, filtering, byDay, timeLine, shortWords } from "../map/activity-view.js";
import { cleanStep, missingSteps, stepKey, stepStates } from "../map/note-steps.js";
import { statusLabel, laneColor } from "../map/status.js";
import { fmtWhen } from "../map/pacific.js";
import { wireTicks, tick, markTodo } from "./note-ticks.js";
import { readFailed, readWell, sayWhenSlow, makeReads, readAnew } from "./patience.js";
import { rowMenu, redraw, glow, fill, finePointer } from "./rows.js";
import { openMenu, copyWords } from "./menu.js";
import { NOTE, keyOf, kept, type, paint, onKept, onItsWay, send as sendWords, again as onceMore, written, judge, refused, unkept as unkeptWords } from "./kept-words.js";
import { setFoot, onView } from "./foot.js";

let host = null, timer = null, drawn = false;
const reads = makeReads();
let focus = "", scrolled = false;          // the line a Search hit opened, kept for the page visit
let lines = [], limit = 0, more = false;   // what was read last; whether there is more
let found = null, gone = false, failed = null;
let filter = { kinds: [], todos: false, words: [] };
let whole = {}, seen = null, own = {};     // lines opened with "more"; the versions seen (for the glow); changed here
let deaf = null;                           // stops hearing what happens to the kept note

/** The line a Search hit opened (&log=<activity id>), or "" */
function focusOf(ctx) {
  const v = ctx && ctx.logFocus != null ? String(ctx.logFocus) : "";
  return /^\d{1,18}$/.test(v) ? v : "";
}
const $ = function (sel) { return host ? host.querySelector(sel) : null; };
const draftKey = function (ctx) { return keyOf(NOTE, ctx.me, ctx.pid); };
const sameId = function (a, b) { return String(a) === String(b); };

/* ── drawn once ─────────────────────────────────────────────────────── */
function boxHtml() {
  return '<form class="ac-box" id="lgBox" novalidate>' +
    '<textarea id="lgText" class="pj-ta" rows="2" maxlength="' + NOTE_MAX + '" aria-label="Add a note" placeholder="Add a note: everyone on the project reads it…"></textarea>' +
    '<div class="ac-row"><label class="ac-todo" title="Keep it with the open to-dos until it is ticked off"><input type="checkbox" id="lgTodo"> To-do</label>' +
    '<button class="pj-btn pj-btn-sm" id="lgSteps" type="button" aria-haspopup="menu" title="Add one of the usual steps as a to-do">Steps</button>' +
    '<button class="pj-btn pj-btn-primary pj-btn-sm" id="lgSave" type="submit" title="Saved with your name and the time (Ctrl+Enter)">Add note</button></div>' +
    '<div class="pj-msg ac-msg" id="lgMsg" role="status" aria-live="polite"></div><div id="lgSent"></div></form>';
}

export function render(ctx, el) {
  host = el;
  focus = focusOf(ctx);
  scrolled = drawn = more = gone = false;
  found = failed = seen = null;
  lines = []; whole = {}; own = {};
  limit = activityRepo.HISTORY_LIMIT;
  filter = { kinds: [], todos: false, words: [] };
  ctx.logFocus = null;                     // handed over once; this module keeps it for the visit
  if (host.classList) host.classList.add("ac");
  host.innerHTML = (ctx.canLog ? boxHtml() : "") +
    '<div class="ac-filter"><div class="ac-chips" id="lgChips" role="group" aria-label="Show only"></div>' +
    '<input type="search" id="lgFind" class="pj-search" placeholder="Filter the activity…" aria-label="Filter the activity" autocomplete="off"></div>' +
    '<div class="ac-list" id="lgList"><div class="pj-empty">Loading the activity…</div></div>';
  if ($("#lgText")) wireBox(ctx);
  wireTicks(host, { me: function () { return ctx.me; }, mask: function () { return ctx.words("activity"); }, find: byId,
    changed: function (l) { changed(ctx, l); }, toast: ctx.toast, errorText: ctx.errorText });
  rowMenu(host, { rows: ".pj-log[data-log]", open: function (row, from) { openRow(ctx, row.getAttribute("data-log"), from); } });
  host.addEventListener("click", function (e) {
    const b = e.target.closest && e.target.closest("[data-more], [data-lk], [data-older], [data-clear]");
    if (!b) return;
    if (b.hasAttribute("data-more")) { whole[b.closest("[data-log]").getAttribute("data-log")] = true; draw(ctx); }
    else if (b.hasAttribute("data-lk")) pickFilter(ctx, b.getAttribute("data-lk"));
    else if (b.hasAttribute("data-older")) older(ctx, b);
    else if (b.hasAttribute("data-clear")) { filter = { kinds: [], todos: false, words: [] }; $("#lgFind").value = ""; draw(ctx); $("#lgFind").focus(); }
  });
  const find = $("#lgFind");
  if (find) find.addEventListener("input", function () { filter.words = filterWords(find.value); draw(ctx); });
  // Esc empties the filter first; with nothing in it, it closes the section as everywhere
  if (find) find.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !find.value) return;
    e.preventDefault();
    e.stopPropagation();
    find.value = "";
    filter.words = [];
    draw(ctx);
  });
  clock(ctx);
  return load(ctx);
}

let ticking = null;
/** "3 min ago" goes on while the page is open: once a minute, while somebody can see it. */
function clock(ctx) {
  if (ticking) clearInterval(ticking);
  ticking = setInterval(function () { if (drawn && host && host.offsetParent && !document.hidden) draw(ctx); }, 60000);
  if (ticking && typeof ticking.unref === "function") ticking.unref();
}

/* ── the box ────────────────────────────────────────────────────────── */
function say(kind, text) {
  const m = $("#lgMsg");
  if (!m) return;
  m.className = "pj-msg ac-msg" + (kind ? " " + kind : "");
  m.textContent = text || "";
}
const KEPT = "Kept on this device until you send it.";
function grow() {
  const t = $("#lgText");
  if (!t || !t.style || !t.scrollHeight) return;
  t.style.height = "auto";
  t.style.height = Math.min(t.scrollHeight + 2, 170) + "px";
}
/** A phone has the box at the foot of the screen, over the thumb bar or the keyboard: the message with Undo stands on it
    (pages/foot.js), and leaves with it when the section is closed or another one is open. */
function foot() {
  const b = $("#lgBox"), n = b && b.closest ? b.closest(".ps") : null;
  const on = !!n && n.getAttribute("data-frame") === "sheet" && b.getBoundingClientRect().height > 0;
  setFoot("write", on ? window.innerHeight - b.getBoundingClientRect().top : 0);
}
/** What is in the box goes to the device. */
function keepBox(ctx) { type(draftKey(ctx), { t: $("#lgText").value, todo: $("#lgTodo").checked || undefined, p: Number(ctx.pid) }); }
/** The box and the note that is on its way, as they are kept. */
function drawBox(ctx) {
  const t = $("#lgText"), was = t && t.value, v = kept(draftKey(ctx));
  if (!t) return;
  paint(draftKey(ctx), ctx.me, t, $("#lgSent"));
  if (v && v.t) $("#lgTodo").checked = !!v.todo; else if (t.value !== was) $("#lgTodo").checked = false;      // (it went with the note)
  if (t.value !== was) grow();
}
/** Something happened to it: here, in another window, or a look found out how it ended. */
function heard(ctx, news) {
  drawBox(ctx);
  if (ctx.dots) ctx.dots();
  if (news) ended(ctx, news);
}
function wireBox(ctx) {
  const t = $("#lgText"), key = draftKey(ctx);
  if (deaf) deaf();
  deaf = onKept(function (k, news) { if (k === key) heard(ctx, news); });
  drawBox(ctx);
  if (t.value) say("", "Not sent yet. " + KEPT);
  if (kept(key) && ctx.dots) ctx.dots();
  setTimeout(grow, 0);
  if (typeof ResizeObserver === "function") { new ResizeObserver(foot).observe($("#lgBox")); onView(foot); }
  t.addEventListener("input", function () {
    grow();
    keepBox(ctx);
    say("", !t.value.trim() ? "" : !unkeptWords(key) ? KEPT : "Not sent yet, and this browser does not keep it: send it before you leave the page.");
  });
  $("#lgTodo").addEventListener("change", function () { keepBox(ctx); });
  $("#lgBox").addEventListener("submit", function (e) { e.preventDefault(); add(ctx); });
  $("#lgSent").addEventListener("click", function (e) { if (e.target.closest("[data-again-for]")) { say("", LOOKING); onceMore(key, ctx.me, { say: function (w) { say("", w); } }); } });
  $("#lgSteps").addEventListener("click", function () { openSteps(ctx, $("#lgSteps")); });
}

/** The newest line this page knows, before a note is sent (null: nothing was read yet). */
function newest() { return drawn ? lines.reduce(function (n, l) { return Math.max(n, Number(l.id)); }, 0) : null; }
const LOOKING = "Looking whether your last note was saved…";
async function add(ctx) {
  const t = $("#lgText"), b = $("#lgSave"), key = draftKey(ctx), at = host, last = (kept(key) || {}).sent;
  if (onItsWay(key)) { say("", "Your last note is still being sent: one moment." + (t.value.trim() ? " This one is kept on this device." : "")); return; }
  if (!last && !cleanNote(t.value)) { say("err", "Write something first."); t.focus(); return; }
  keepBox(ctx);
  b.setAttribute("aria-disabled", "true");            // (not disabled: a button that is disabled loses the keyboard)
  say("", last ? LOOKING : "Sending…");
  const r = await sendWords(key, ctx.me, { how: function () { return { after: newest() }; }, say: function (w) { say("", w + " " + KEPT); },
    next: function (first) { say("", "Sending…"); land(first.row); } });
  if (at !== host) return;
  b.removeAttribute("aria-disabled");
  ended(ctx, r);
}
/** How a send ended. */
function ended(ctx, r) {
  if (r.end === "in") through(ctx, r);
  else if (r.end === "maybe") say("err", "It may have been saved: no answer came. It is looked for by itself, and comes back to the box if it is not there.");
  else if (r.end === "wait") say("", "Your last note may still be on its way: one moment.");
  else if (r.end === "back") say("err", "It was not saved: try again. " + KEPT);
  // this account may not write it (a right was taken away, the project is gone): shown once, to copy, and removed
  else if (refused(r.err)) { say("", ""); judge(ctx.me, { no: { [draftKey(ctx)]: "Your account can no longer add notes here, or the project is no longer here." } }); }
  else if (r.err) say("err", ctx.errorText(r.err) + " " + KEPT);
}
/** It is saved. What was typed meanwhile stands in the box. */
function through(ctx, r) {
  const t = $("#lgText"), line = r.row, more = !!t && t.value.trim() !== "";
  say("", more ? KEPT : "");
  // a keyboard writes the next one; a finger's keyboard stays as it is
  if (t && document.activeElement === $("#lgSave") && finePointer()) t.focus({ preventScroll: true });
  land(line);
  ctx.toast(r.looked ? "It was saved." : line.todo ? "To-do added." : "Note added.", "ok");
  if (ctx.poke) ctx.poke("tasks");
  if (drawn) { reads.past(); draw(ctx); }
  again(ctx);
}
function land(line) { own[line.id] = true; if (!lines.some(function (l) { return sameId(l.id, line.id); })) lines = [line].concat(lines); }

/** Words that would go with the page: this browser does not keep them. (After signing out nothing is asked.) */
export function unkept(ctx) { return !!$("#lgText") && unkeptWords(draftKey(ctx)); }
/** Cmd/Ctrl+Enter in the box: adds the note. */
export function send(ctx, from) {
  if (!from || from !== $("#lgText")) return false;
  add(ctx);
  return true;
}

/* ── the usual steps ────────────────────────────────────────────────── */
const steps = { list: null, notes: [], names: null, adding: [], menu: null, busy: false, added: [] };

function openSteps(ctx, from) {
  const wait = function (t) { return [{ label: t || "Checking which steps are on this project…" }]; };
  steps.menu = openMenu({ title: "Usual steps", from: from, later: true, items: wait(), closed: function () { steps.menu = null; } });
  const show = function (items) { if (steps.menu) steps.menu.show(items); };
  const read = async function () {
    show(wait());
    try {
      await sayWhenSlow(readSteps(ctx), function (w) { show(wait(w)); });
      show(stepItems(ctx));
    } catch (e) { show([{ label: ctx.errorText(e) }, { label: "Try again", stay: true, run: read }]); }
  };
  read();
}
async function readSteps(ctx) {
  const list = await activityRepo.steps();
  const got = await Promise.all([activityRepo.stepNotes(ctx.pid, list), nameBook()]);
  steps.list = list;
  steps.notes = got[0];
  steps.names = got[1];
}
function stepItems(ctx) {
  if (!steps.list.length) return [{ label: "No usual steps yet — an admin lists them in DCR Desktop 2: Settings → Company." }];
  const mask = ctx.words("activity"), states = stepStates(steps.list, steps.notes), left = missingSteps(states, steps.adding);
  const busy = function (s) { return steps.adding.some(function (a) { return stepKey(a) === stepKey(s.text); }); };
  return [left.length ? { label: "Add all not yet on this project (" + left.length + ")", stay: true, run: function () { addSteps(ctx, left); } }
    : { label: steps.adding.length ? "Adding them to this project…" : "Every step is on this project" }]
    .concat(states.map(function (s, i) {
      const free = s.state === "new" && !busy(s);
      return { label: mask(s.text), line: i === 0, stay: free, run: free ? function () { addSteps(ctx, [s.text]); } : undefined,
        note: busy(s) ? "adding…" : s.state === "open" ? "on the list" : s.state === "done" ? doneLabel(toLogLine(s.note, steps.names)) : "" };
    }));
}
/** One after another, in the company's order; those added stay when a later one is refused. */
async function addSteps(ctx, texts) {
  steps.adding = steps.adding.concat(texts.map(cleanStep));
  const paint = function () { if (steps.menu) steps.menu.show(stepItems(ctx)); };
  paint();
  if (steps.busy) return;
  steps.busy = true;
  steps.added = [];
  let bad = null, there = 0;
  const mask = ctx.words("activity");
  // somebody else may have added some while the menu was open: read them once more before the first one is written
  try {
    steps.notes = await sayWhenSlow(activityRepo.stepNotes(ctx.pid, steps.list), function (w) { ctx.toast(w, "info"); });
    const left = missingSteps(stepStates(steps.list, steps.notes), []).map(stepKey);
    const has = steps.adding.filter(function (a) { return left.indexOf(stepKey(a)) === -1; });
    there = has.length;
    steps.adding = steps.adding.filter(function (a) { return has.indexOf(a) === -1; });
    paint();
  } catch (e) { /* the line: writing says so too */ }
  while (steps.adding.length && !bad) {
    const text = steps.adding[0];
    try {
      const how = { me: ctx.me.id, after: newest(), since: new Date(Date.now() - 600000), mask: mask };
      const line = (await sayWhenSlow(written(function () { return activityRepo.addNote(ctx.pid, text, { todo: true, mask: mask }); },
        function () { return activityRepo.findNote(ctx.pid, text, how); }), function (w) { ctx.toast(w, "info"); })).row;
      steps.adding.shift();
      steps.added.push(text);
      steps.notes.push({ id: line.id, kind: "note", text: text, todo: true, done_at: null, created_at: line.logDate });
      land(line);
      if (drawn) { reads.past(); draw(ctx); }
    } catch (e) { bad = { text: text, e: e }; steps.adding = []; }
    paint();
  }
  steps.busy = false;
  const n = steps.added.length;
  if (!n && !bad && there) ctx.toast(there === 1 ? "That step is on this project already." : "Those steps are on this project already.", "info");
  if (n && !bad) ctx.toast(n === 1 ? "Added to the to-dos — “" + shortWords(mask(steps.added[0])) + "”." : n + " steps added to the to-dos.", "ok");
  if (bad) {
    const why = bad.e.maybe ? "No answer came: look at the list before you add it again." : bad.e.not ? "It was not saved: try again." : ctx.errorText(bad.e);
    ctx.toast((n ? n + (n === 1 ? " step was" : " steps were") + " added. " : "") + "“" + shortWords(mask(bad.text)) + "” was not: " + why, "error");
    readSteps(ctx).then(paint, function () { /* the menu reads again when it is opened */ });
  }
  if (ctx.poke) ctx.poke("tasks");
  again(ctx);
}
/** The list was read while the menu of steps is open: its lines say what is there now. */
function freshSteps(ctx) {
  if (!steps.menu || !steps.list || steps.busy) return;
  activityRepo.stepNotes(ctx.pid, steps.list).then(function (notes) {
    if (!steps.menu || steps.busy) return;
    steps.notes = notes;
    steps.menu.show(stepItems(ctx));
  }, function () { /* asked again before one is written */ });
}

/* ── the list ───────────────────────────────────────────────────────── */
function byId(id) { return lines.concat(found || []).find(function (l) { return sameId(l.id, id); }) || null; }

function chipHtml(key, title, n, on) {
  return '<button type="button" class="pj-chip' + (on ? " on" : "") + '" data-lk="' + key + '" aria-pressed="' + String(on) + '">' + title + " <i>" + n + "</i></button>";
}
function drawChips() {
  const box = $("#lgChips");
  if (!box) return;
  const n = countKinds(lines);
  fill(box, KINDS.map(function (k) { return chipHtml(k.key, k.title, n[k.key], filter.kinds.indexOf(k.key) !== -1); }).join("") + chipHtml("todos", "Open to-dos", n.todos, filter.todos));
}
function pickFilter(ctx, key) {
  if (key === "todos") filter.todos = !filter.todos;
  else filter.kinds = filter.kinds.indexOf(key) === -1 ? filter.kinds.concat(key) : filter.kinds.filter(function (k) { return k !== key; });
  draw(ctx);
}

/** The first words of a line, for the name of its "⋯" (a list of buttons read out: which is which?). */
function nameOfLine(l) {
  return l.fromStatus && l.toStatus ? "Status changed to " + statusLabel(l.toStatus) : shortWords(l.logDescription) || "this line";
}
const stChip = function (esc, s) { return '<span class="ac-st" style="--c:' + laneColor(s) + '">' + esc(statusLabel(s)) + "</span>"; };
function wordsHtml(ctx, l) {
  const esc = ctx.esc;
  if (l.fromStatus && l.toStatus) {
    const note = statusNote(l);
    return '<div class="pj-log-text ac-move"><span>Status changed</span> ' + stChip(esc, l.fromStatus) + " → " + stChip(esc, l.toStatus) + (note ? " <span>— " + esc(note) + "</span>" : "") + "</div>";
  }
  const all = String(l.logDescription == null ? "" : l.logDescription);
  // the line a Search hit opened is drawn whole: the searched words may sit past the fold
  const f = whole[l.id] || (focus && sameId(l.id, focus)) ? { short: all, more: false } : foldText(all);
  return '<div class="pj-log-text">' + esc(f.short) + "</div>" + (f.more ? '<button type="button" class="pj-more" data-more="1">more</button>' : "");
}
/** Whose line it is. The names may not have come yet: only a line the database wrote by itself is "Automatic". */
function whoOf(ctx, l) { return l.logUserName || (!l.createdBy ? "Automatic" : sameId(l.createdBy, ctx.me.id) ? ctx.me.name || "You" : "Someone"); }
function lineHtml(ctx, l, now, dated) {
  const esc = ctx.esc, box = checkHtml(l, esc, ctx.canLog);
  return '<div class="pj-log' + (l.kind !== "note" ? " sys" : "") + (l.imported ? " imp" : "") + (l.done ? " nt-is-done" : "") + (box ? " nt-has-box" : "") +
    '" data-log="' + esc(l.id) + '">' + box +
    '<div class="ac-head"><span class="pj-log-user">' + esc(whoOf(ctx, l)) + '</span><span class="pj-log-date" title="' + esc(fmtWhen(l.logDate)) + '">' +
      esc(dated ? fmtWhen(l.logDate) : timeLine(l, now)) + "</span>" +
      '<button type="button" class="row-dots" data-dots aria-haspopup="menu" aria-label="' + esc("More about " + nameOfLine(l)) + '">⋯</button></div>' +
    wordsHtml(ctx, l) + doneHtml(l, esc) + "</div>";
}
function emptyHtml(ctx) {
  if (filter.todos && !filter.kinds.length && !filter.words.length) {
    return '<div class="pj-empty"><b>No open to-dos</b><br>Every to-do of this project is ticked off.<br><button type="button" class="pj-btn pj-btn-sm" data-clear>Show everything</button></div>';
  }
  if (filtering(filter)) return '<div class="pj-empty"><b>Nothing matches</b><br>No activity matches the filter.<br><button type="button" class="pj-btn pj-btn-sm" data-clear>Clear the filter</button></div>';
  return '<div class="pj-empty"><b>No activity yet</b><br>' + (ctx.canLog ? "Add the first note — status moves, new files and journal entries are recorded automatically."
    : "Status moves, notes, new files and journal entries appear here.") + "</div>";
}

let last = "";
function draw(ctx) {
  const list = $("#lgList");
  if (!list) return;
  const esc = ctx.esc, now = new Date();
  drawChips();
  const shown = filtering(filter) ? lines.filter(function (l) { return matches(l, filter, now); }) : lines;
  const old = lines.length > limit;                         // (open to-dos older than the lines shown)
  const html = (found ? '<div class="pj-log-found"><h3>Found by Search</h3>' + lineHtml(ctx, found, now, true) + "</div>" : "") +
    (gone ? '<div class="pj-empty">That note is no longer in this project\'s log.</div>' : "") +
    (failed ? '<div class="pj-empty">The note Search found could not be read: ' + esc(ctx.errorText(failed)) + "</div>" : "") +
    (shown.length ? byDay(shown, now).map(function (d) {
      return '<section class="ac-day"><h3>' + esc(d.title) + (d.sub ? " <span>" + esc(d.sub) + "</span>" : "") + " <i>" + d.lines.length + "</i></h3>" +
        d.lines.map(function (l) { return lineHtml(ctx, l, now); }).join("") + "</section>";
    }).join("") : emptyHtml(ctx)) +
    (more ? '<div class="ac-foot"><span>Showing the latest ' + limit + " entries" + (old ? " and every open to-do" : "") + ".</span> " +
      '<button type="button" class="pj-btn pj-btn-sm" data-older>Show older</button></div>' : "");
  if (html === last && list.innerHTML) return;              // nothing to say anew: what somebody marked stays marked
  last = html;
  redraw(list, html, "data-log", function () { return list.querySelector("[data-clear]") || host.querySelector("#lgChips .on") || host.querySelector("#lgChips [data-lk]"); });
  mark(list);
}
/** The line a Search hit opened wears its mark. */
function mark(list) {
  if (!focus || !list.querySelectorAll) return;
  const hit = Array.prototype.find.call(list.querySelectorAll("[data-log]"), function (d) { return d.getAttribute("data-log") === focus; });
  if (!hit) return;
  hit.classList.add("pj-log-hit");
  // only the first read scrolls; a line taller than most of the screen is brought in at its start, never its middle
  if (!scrolled && typeof hit.scrollIntoView === "function") {
    const tall = typeof hit.getBoundingClientRect === "function" && typeof window !== "undefined" && window.innerHeight > 0 &&
      hit.getBoundingClientRect().height > window.innerHeight * 0.8;
    hit.scrollIntoView({ block: tall ? "start" : "center" });
  }
}

/** Reads it again ("Try again"). */
export function read(ctx) { return load(ctx); }

async function load(ctx) {
  if (!host) return;
  const at = host, my = reads.next(), list = $("#lgList"), want = focus, most = limit, mask = ctx.words("activity");
  try {
    const [recent, open] = await Promise.all([
      activityRepo.forProject(ctx.pid, { limit: most, mask: mask }),
      activityRepo.openTodos(ctx.pid, { mask: mask }),
    ]);
    if (at !== host || reads.late(my)) return;
    const all = withTodos(recent, open);
    // the line a Search hit opened, read on its own when it is not among the lines shown
    let hit = null, no = false, bad = null;
    if (want && !all.some(function (l) { return String(l.id) === want; })) {
      // a failed read is not a deleted note: it is said with its error, and the next read (focus kept) tries again
      try { hit = await activityRepo.oneLine(ctx.pid, want, { mask: mask }); } catch (e) { bad = e || new Error("failed"); }
      if (at !== host || reads.late(my)) return;
      no = !bad && !hit;
    }
    lines = all; found = hit; gone = no; failed = bad;
    more = recent.length >= most;
    reads.drew(my);
    drawn = true;
    readWell(host);
    draw(ctx);
    if (want && !bad) scrolled = true;                      // after a failed read the line has not been shown: the next read may scroll
    lightUp(list);
    freshSteps(ctx);
    judge(ctx.me);
  } catch (e) {
    if (at !== host || !reads.last(my)) return;
    last = "";
    readFailed(ctx, host, e, drawn ? null : list);
    return false;
  }
}
/** What somebody else added or changed since the last read lights up. */
function lightUp(list) {
  const now = new Map(lines.map(function (l) { return [String(l.id), l.version]; }));
  if (seen && list.querySelectorAll) {
    const top = Array.from(seen.keys()).reduce(function (n, id) { return Math.max(n, Number(id)); }, 0);
    glow(list, "data-log", lines.filter(function (l) {
      const id = String(l.id);
      return !own[id] && (seen.has(id) ? seen.get(id) !== l.version : Number(id) > top);
    }).map(function (l) { return l.id; }));
  }
  own = {};
  seen = now;
}
/** Read again without anybody's press. */
function again(ctx) { return readAnew(host, !drawn, function () { return load(ctx); }); }
async function older(ctx, b) {
  b.disabled = true;
  b.textContent = "Reading…";
  limit += activityRepo.HISTORY_LIMIT;
  last = "";
  if (await load(ctx) !== false) return;
  limit -= activityRepo.HISTORY_LIMIT;                       // it did not come: said over the list
  b.disabled = false;
  b.textContent = "Show older";
}

/** A tick or a to-do mark from here: drawn at once, then read again. */
function changed(ctx, line) {
  if (line) {
    own[line.id] = true;
    reads.past();
    lines = lines.map(function (l) { return sameId(l.id, line.id) ? line : l; });
    if (found && sameId(found.id, line.id)) found = line;
    last = "";
    draw(ctx);
  }
  again(ctx);
  if (ctx.poke) ctx.poke("tasks");
}

/** A line's "⋯". What this person may not do is not in it. */
function openRow(ctx, id, from) {
  const l = byId(id);
  if (!l) return;
  const note = l.kind === "note", mine = sameId(l.createdBy || "", ctx.me.id) || ctx.me.role === "admin";
  const o = { me: function () { return ctx.me; }, mask: function () { return ctx.words("activity"); }, find: byId, toast: ctx.toast, errorText: ctx.errorText,
    changed: function (x) { changed(ctx, x); } };
  openMenu({ title: shortWords(l.logDescription) || "Activity", from: from, items: [
    note && ctx.canLog ? { label: l.done ? "Take the tick off" : "Tick it off", run: function () { tick(o, l, !l.done); } } : null,
    note && ctx.canLog && mine ? { label: l.todo ? "Not a to-do any more" : "Make it a to-do", run: function () { markTodo(o, l, !l.todo); } } : null,
    { label: "Copy", run: async function () {
      const ok = await copyWords(l.logDescription);
      ctx.toast(ok ? "Copied." : "This browser did not let the page copy: mark the words and copy them.", "info");
    } },
  ] });
}

/** A change arrived (live, or a status move here): read again, once per burst. */
export function reload(ctx) {
  if (!host) return;
  clearTimeout(timer);
  timer = setTimeout(function () { again(ctx); }, 250);
}

/** Is this line among those shown (project.js: a line deleted for good tells its number alone)? While a read is on its
    way nobody knows: yes. */
export function shows(table, id) { return table === "activity" && !!host && (reads.busy() || !!byId(id)); }
