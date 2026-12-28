/* The section Open tasks (DCR Desktop 2's name for it: docs/PORTAL-PARITY.md §2.5 T1-T6, §4.1; its frame is
   side-panel.js; MODULES §3 "Tasks", BLUEPRINT 3.3.7): what is left on this job.

   * The project's tasks as cards - by the due day, none last, then the urgency (DCR Desktop 2's open_tasks.py) - and
     under them the open to-dos of Activity, with the same tick. "Open / Done / All" (nothing of the old tab is lost).
   * The tick completes a task in one tap (rpc complete_task) and opens it again (a versioned PATCH), with Undo in the
     message; an update that still waits in the task's box is offered as its closing note first, as My Tasks does. A card
     opens its updates and, for whoever may work on it, a box to add one (rpc add_task_note - the same draft My Tasks
     keeps on this device).
   * "⋯" (or a right-click, or a long press): change the task, hand it over, copy its words, delete it
     (pages/task-acts.js, task-edit.js). What this person may not do is not there; the database decides.
   * "＋ New task" is the shared form (Q8). What was typed and not sent - an update, a new task, a change - is said here
     until it is sent or thrown away; what is on its way stands with its clock, and when it can't go any more it is shown
     once, to copy (kept-words.js; §6.3, §6.5).

   The old tab's priced columns (quantity, unit price, markup, invoiced, paid) are never read: they do not exist in this
   database. Who sees which task is its rule (Q3). Live: the project's tasks, their updates, its activity; a card somebody
   else changed lights up. */

import * as tasksRepo from "../repo/tasks.js";
import * as activityRepo from "../repo/activity.js";
import { nameBook } from "../repo/people.js";
import { lineOf } from "../repo/estimate-lines.js";
import { toTask, canWork, canChange, canCreate, canEditTask, whenText, dueText, cleanNote, NOTE_MAX, noteLabel, dayText, dayOf, recurLabel, byDue, byDoneAt, overdue } from "../map/tasks.js";
import { lineLabel } from "../map/task-edit.js";
import { checkHtml, doneLabel } from "../map/activity.js";
import { newestFirst, shortWords } from "../map/activity-view.js";
import { fmtWhen } from "../map/pacific.js";
import { companyToday } from "../common2.js";
import { D } from "./shell.js";
import { readFailed, readWell, sayWhenSlow, unanswered, makeReads, readAnew } from "./patience.js";
import { rowMenu, redraw, glow, fill } from "./rows.js";
import { openMenu, copyWords, menuOpen } from "./menu.js";
import { wireTicks, tick } from "./note-ticks.js";
import { changeItems, deleteItems, change, sendUpdate, updateEnded, updateAgain, finishTask, notDone, STILL } from "./task-acts.js";
import { UPDATE, TASK_EDIT, NEW_TASK, keyOf, kept, type, drop, paint, sentHtml, onKept, again as onceMore, newTasks, judge, tickedHere } from "./kept-words.js";
import { keyboardPx, onView } from "./foot.js";

const reads = makeReads();
let watching = null, kb = 0, deaf = null;
let host = null, timer = null, filter = "open", rows = [], todos = [], openId = "", busy = {}, drawn = false;
let lineNames = {}, seen = null, own = {}, focusTask = "", saying = {}, titles = {};      // titles: of every task that stood here
let struck = null;                         // a to-do ticked here while the list was being read: it stays over the read that follows
const today = function () { return companyToday(); };
const FILTERS = [["open", "Open"], ["done", "Done"], ["all", "All"]];

const updateKey = function (ctx, id) { return keyOf(UPDATE, ctx.me, id); };
const sameId = function (a, b) { return String(a) === String(b); };
function byId(id) { return rows.find(function (t) { return sameId(t.id, id); }) || null; }
function todoOf(id) { return todos.find(function (l) { return sameId(l.id, id); }) || null; }

export function render(ctx, el) {
  host = el;
  host.classList.add("pt-tk");
  rows = []; todos = []; busy = {}; own = {}; lineNames = {}; saying = {}; titles = {}; struck = null; openId = ""; filter = "open";
  seen = null; drawn = false; last = "";
  tickedHere();
  host.innerHTML = '<div class="pj-bar" id="tkBar"></div><div class="pj-msg" id="tkMsg" role="status" aria-live="polite" style="margin:-4px 0 8px"></div>' +
    '<div id="tkWaits"></div><div id="tkList"><div class="pj-empty">Loading tasks…</div></div>';
  host.addEventListener("click", function (e) { onClick(ctx, e); });
  host.addEventListener("change", function (e) { onChange(ctx, e); });
  host.addEventListener("input", function (e) {
    const ta = e.target.closest && e.target.closest("[data-note]");
    if (!ta) return;
    type(updateKey(ctx, ta.getAttribute("data-note")), { t: ta.value, p: Number(ctx.pid) });
    sayAt(ta.getAttribute("data-note"), "", ta.value.trim() ? "Kept on this device until you send it." : "");
  });
  if (deaf) deaf();
  deaf = onKept(function (key, news) { heard(ctx, key, news); });
  rowMenu(host, { rows: ".pt-row", words: ".pt-more", open: function (row, from) { openRow(ctx, row, from); } });
  if (!watching) watching = onView(function () { setTimeout(keyboardOpen, 40); });
  wireTicks(host, todoWays(ctx));
  // a link to one task (&task=N) opens its updates; a finished one is under Done: every task is shown then
  if (/^\d{1,18}$/.test(String(ctx.taskFocus || ""))) { openId = focusTask = String(ctx.taskFocus); filter = "all"; ctx.taskFocus = null; }
  return load(ctx);
}

/** Reads it again ("Try again"). */
export function read(ctx) { return load(ctx); }

/** A change of this task that was typed here and is not saved. */
function changedHere(ctx, t) { return canEditTask(ctx.me, t) ? kept(keyOf(TASK_EDIT, ctx.me, t.id)) : null; }
/** Something kept has changed: here, in another window, or a look found out how it ended (news). */
function heard(ctx, key, news) {
  if (!host || !drawn) return;
  const t = rows.find(function (x) { return key === updateKey(ctx, x.id); });
  if (t) {
    paint(key, ctx.me, boxOf(t.id), host.querySelector("#tkSent" + t.id));
    if (news) { updateEnded(env(ctx), t.id, news, sayer(t.id)); again(ctx); }
  }
  if (key.indexOf(NEW_TASK) === 0) {
    drawWaits(ctx);
    if (news) newEnded(ctx, news);
  }
  if (key.indexOf(TASK_EDIT) === 0) { draw(ctx); if (news && news.end === "in") { ctx.toast("Your change of the task is saved.", "ok"); again(ctx); } }
  if (ctx.dots) ctx.dots();
}
/** Cmd/Ctrl+Enter in an update's box: sends it. */
export function send(ctx, from) {
  const id = from && from.getAttribute ? from.getAttribute("data-note") : null;
  if (!id) return false;
  sendNote(ctx, id);
  return true;
}

/* ── drawing ────────────────────────────────────────────────────────── */
function bar(ctx) {
  const n = { open: rows.filter(function (t) { return !t.done; }).length, done: rows.filter(function (t) { return t.done; }).length, all: rows.length };
  return FILTERS.map(function (f) {
    return '<button type="button" class="pj-chip' + (filter === f[0] ? " on" : "") + '" data-tf="' + f[0] + '" aria-pressed="' + String(filter === f[0]) + '">' + f[1] + " (" + n[f[0]] + ")</button>";
  }).join("") + '<span class="pt-sp"></span>' + (canCreate(ctx.me) ? '<button type="button" class="pj-btn pj-btn-primary pj-btn-sm" id="tkAddBtn">＋ New task</button>' : "") +
    '<a class="pj-btn pj-btn-sm" href="tasks-map.html">🗺️ Map</a>';
}

function notesHtml(ctx, t) {
  const esc = ctx.esc;
  const notes = (t.notes || []).slice().reverse();
  const list = notes.length ? '<ol class="mt-history">' + notes.map(function (n) {
    const who = [n.who, n.viaLabel && n.viaLabel !== "old portal" ? n.viaLabel : ""].filter(Boolean).join(" · ");
    return '<li class="mt-note"><div class="mt-nday">' + esc(noteLabel(n, today())) + (who ? ' · <span class="mt-nwho">' + esc(who) + "</span>" : "") + "</div>" +
      '<div class="mt-ntext">' + esc(n.text || "—") + "</div></li>";
  }).join("") + "</ol>" : '<div class="mt-none">No updates yet.</div>';
  const work = canWork(ctx.me, t) && !t.done;
  const words = String((kept(updateKey(ctx, t.id)) || {}).t || ""), said = saying[t.id];
  const facts = [t.itemId !== null && lineNames[t.itemId] ? "Estimate line: " + lineNames[t.itemId] : "",
    t.requested ? "Requested " + dayText(t.requested, today()) + (t.requestedBy ? " by " + t.requestedBy : "") : ""].filter(Boolean).join(" · ");
  return '<div class="tk-notes">' + (t.description ? '<p class="mt-desc" style="margin:0 0 10px">' + esc(t.description) + "</p>" : "") +
    (facts ? '<p class="pj-sub pt-facts">' + esc(facts) + "</p>" : "") +
    '<div class="mt-h3" style="margin:4px 0 8px">Updates <span class="mt-n">' + (t.notes || []).length + "</span></div>" + list +
    (work ? '<div class="tk-add" data-stay><label class="tk-lab" for="tkNote' + esc(t.id) + '">Add an update</label>' +
      '<textarea class="tk-in" id="tkNote' + esc(t.id) + '" data-note="' + esc(t.id) + '" rows="2" maxlength="' + NOTE_MAX + '" placeholder="What was done? What is next?">' +
        esc(words) + "</textarea>" +
      '<div class="pj-row"><button type="button" class="pj-btn pj-btn-primary pj-btn-sm" data-send="' + esc(t.id) + '">Send update</button>' +
      '<span class="pj-msg ' + (said ? said[0] : "") + '" id="tkSt' + esc(t.id) + '" role="status" aria-live="polite">' + esc(said ? said[1] : words ? "Not sent yet: kept on this device." : "") + "</span></div>" +
      '<div id="tkSent' + esc(t.id) + '">' + sentHtml(updateKey(ctx, t.id), ctx.me) + "</div></div>" : "") +
    '<a class="pj-more" href="my-tasks.html?task=' + encodeURIComponent(t.id) + '">Open in My Tasks ›</a></div>';
}

function cardHtml(ctx, t) {
  const esc = ctx.esc, now = today(), late = overdue(t, now), isOpen = sameId(openId, t.id), changed = changedHere(ctx, t);
  // the box sits in a label that is the finger's target (44 px on a phone: project.html)
  const tickBox = canChange(ctx.me, t)
    ? '<label class="pt-tick"><input type="checkbox" data-tk="' + esc(t.id) + '"' + (t.done ? " checked" : "") + (busy[t.id] ? ' aria-disabled="true"' : "") + ' aria-label="' + esc((t.done ? "Open again: " : "Mark complete: ") + t.title) + '"></label>'
    : '<span class="pt-mark" role="img" aria-label="' + (t.done ? "Done" : "Open") + '">' + (t.done ? "✅" : "⬜") + "</span>";
  const facts = [t.assignedTo ? t.assigneeName || "Someone" : "Unassigned", t.dueDate && !t.done ? dueText(t, now) : "",
    [t.category, t.subCategory].filter(Boolean).join(" / ")].filter(Boolean).join(" · ");
  const flags = [t.recurring ? recurLabel(t) : "", t.photo ? "📷 shoot" : "", t.legacy ? "old portal" : ""].filter(Boolean).join(" · ");
  const words = !isOpen && t.description ? shortWords(t.description, 120) : "";
  return '<div class="pt-row' + (t.done ? " done" : "") + (t.needsUpdate ? " needs" : "") + '" data-task="' + esc(t.id) + '"><div class="pt-c">' + tickBox + "</div>" +
    '<div class="pt-t"><button type="button" class="pt-open" data-open="' + esc(t.id) + '" aria-expanded="' + String(isOpen) + '">' +
      '<span class="pt-name">' + esc(t.title) + "</span></button>" +
      '<div class="pt-line">' + (t.priority !== "normal" && !t.done ? '<span class="pt-pri ' + esc(t.priority) + '">' + esc(t.priorityLabel) + "</span> " : "") +
        '<span class="pt-who' + (late ? " warn" : "") + '">' + esc(facts) + "</span></div>" +
      '<span class="pj-sub pt-when' + (t.needsUpdate ? " warn" : "") + '">' + esc(t.done ? "Completed" + (t.completedAt ? " " + dayText(dayOf(t.completedAt), now) : "") : whenText(t)) + "</span>" +
      (words ? '<span class="pj-sub pt-words">' + esc(words) + "</span>" : "") + (flags ? '<span class="pj-sub">' + esc(flags) + "</span>" : "") +
      (changed ? '<span class="pt-kept">' + (changed.sent ? "A change of this task may be saved: no answer came yet." : "A change of this task is not saved yet.") + ' <button type="button" class="pj-more" data-goon="' + esc(t.id) + '">Go on with it</button></span>' : "") + "</div>" +
    '<button type="button" class="row-dots" data-dots aria-haspopup="menu" aria-label="' + esc("More about " + t.title) + '">⋯</button>' +
    (isOpen ? '<div class="pt-more">' + notesHtml(ctx, t) + "</div>" : "") + "</div>";
}
function todoHtml(ctx, l) {
  const esc = ctx.esc;
  return '<div class="pt-row pt-todo nt-has-box' + (l.done ? " done nt-is-done" : "") + '" data-task="n' + esc(l.id) + '">' + checkHtml(l, esc, ctx.canLog) +
    '<div class="pt-t"><div class="pj-log-text">' + esc(l.logDescription) + "</div>" +
      '<span class="pj-sub">' + esc([l.logUserName || (l.createdBy ? "Someone" : ""), fmtWhen(l.logDate)].filter(Boolean).join(" · ")) + (l.done ? " · " + esc(doneLabel(l)) : "") + "</span></div>" +
    '<button type="button" class="row-dots" data-dots aria-haspopup="menu" aria-label="' + esc("More about " + (shortWords(l.logDescription) || "this to-do")) + '">⋯</button></div>';
}
function headHtml(title, n) { return '<h3 class="pt-h">' + title + " <i>" + n + "</i></h3>"; }

let last = "";
function draw(ctx) {
  if (!host) return;
  const box = host.querySelector("#tkBar");
  fill(box, bar(ctx));
  drawWaits(ctx);
  const list = host.querySelector("#tkList"), openOnes = rows.filter(function (t) { return !t.done; }).sort(byDue), doneOnes = rows.filter(function (t) { return t.done; }).sort(byDoneAt);
  const shown = filter === "open" ? openOnes : filter === "done" ? doneOnes : openOnes.concat(doneOnes);
  const none = filter === "open" ? "No open tasks on this project." : filter === "done" ? "No task of this project is done yet." : "No tasks on this project.";
  const left = newestFirst(todos).reverse();
  const html = headHtml("Tasks", shown.length) + (shown.length ? shown.map(function (t) { return cardHtml(ctx, t); }).join("") : '<div class="pj-empty">' + none + "</div>") +
    (filter === "done" ? '<p class="pj-sub pt-note">To-dos that are ticked off are in Activity.</p>'
      : headHtml("To-dos from Activity", left.filter(function (l) { return !l.done; }).length) +
        (left.length ? left.map(function (l) { return todoHtml(ctx, l); }).join("") : '<div class="pj-empty">No open to-dos in this project\'s Activity.</div>'));
  if (html === last && list.innerHTML) return;                 // nothing to say anew: what is being typed or marked stays
  last = html;
  const ta = document.activeElement, id = ta && ta.getAttribute && list.contains(ta) ? ta.getAttribute("data-note") : null;
  const at = id ? [ta.selectionStart, ta.selectionEnd, ta.scrollTop] : null;
  redraw(list, html, "data-task", function () { return box.querySelector("[data-tf].on"); });
  const again = id ? list.querySelector('[data-note="' + id + '"]') : null;
  if (again) { again.focus({ preventScroll: true }); try { again.setSelectionRange(at[0], at[1]); again.scrollTop = at[2]; } catch (e) { /* */ } }
}
/** The new tasks typed here that wait: the person's own words, as they typed them. */
function drawWaits(ctx) {
  fill(host.querySelector("#tkWaits"), (canCreate(ctx.me) ? newTasks(ctx.me, ctx.pid) : []).map(function (w) {
    return w.sent ? sentHtml(w.key, ctx.me)
      : '<div class="pt-waits"><span>A new task waits on this device, not created yet: <b>' + ctx.esc(w.title) + '</b></span><button type="button" class="pj-btn pj-btn-sm" data-new-on="' + ctx.esc(w.key) + '">Go on with it</button>' +
        '<button type="button" class="pj-btn pj-btn-sm" data-new-off="' + ctx.esc(w.key) + '">Throw it away</button></div>';
  }).join(""), host.querySelector("#tkAddBtn"));
}

function msg(kind, text) {
  const m = host && host.querySelector("#tkMsg");
  if (!m) return;
  m.className = "pj-msg " + (kind || "");
  m.textContent = text || "";
  if (kind === "ok") setTimeout(function () { if (m.textContent === text) m.textContent = ""; }, 3500);
}

/* ── reading ────────────────────────────────────────────────────────── */
async function load(ctx) {
  if (!host) return;
  const at = host, my = reads.next();
  try {
    const got = await Promise.all([
      tasksRepo.forProject(ctx.pid, { me: ctx.me.id, mask: ctx.words("task"), project: ctx.project }),
      activityRepo.openTodos(ctx.pid, { mask: ctx.words("activity") }),
    ]);
    if (at !== host || reads.late(my)) return;
    rows = got[0]; todos = got[1];
    if (struck && !todoOf(struck.id)) todos = todos.concat(struck);
    struck = null;
    rows.forEach(function (t) { titles[t.id] = t.title; });
    reads.drew(my);
    drawn = true;
    readWell(host);
    draw(ctx);
    lightUp();
    nameLine(ctx);
    if (focusTask) {
      const n = host.querySelector('.pt-row[data-task="' + focusTask + '"]');
      if (n && n.scrollIntoView) n.scrollIntoView({ block: "nearest" });
      if (!n) notThere(ctx);
      focusTask = "";
    }
    if (ctx.dots) ctx.dots();
    judge(ctx.me, { titleOf: function (id) { return titles[id] || ""; } });
  } catch (e) {
    if (at !== host || !reads.last(my)) return;
    last = "";
    readFailed(ctx, host, e, drawn ? null : host.querySelector("#tkList"));
  }
}
/** Read again without anybody's press. */
function again(ctx) { return readAnew(host, !drawn, function () { return load(ctx); }); }
/** A link to one task that is not here: said, the open tasks as always, and the address does not ask for it again. */
function notThere(ctx) {
  if (openId === focusTask) openId = "";
  filter = "open";
  draw(ctx);
  msg("err", "That task is no longer here, or your account can not see it.");
  try {
    const u = new URL(location.href);
    if (u.searchParams.has("task")) { u.searchParams.delete("task"); history.replaceState(history.state, "", u); }
  } catch (e) { /* not important */ }
}
/** What somebody else added or changed since the last read lights up. */
function lightUp() {
  const now = new Map(rows.map(function (t) { return [String(t.id), t.version + "/" + (t.notes || []).length]; }).concat(todos.map(function (l) { return ["n" + l.id, String(l.version)]; })));
  if (seen) glow(host.querySelector("#tkList"), "data-task", Array.from(now.keys()).filter(function (k) { return !own[k] && seen.get(k) !== now.get(k); }));
  own = {};
  seen = now;
}
/** The open card's estimate line, by its name (read once, when a card with one is opened). */
async function nameLine(ctx) {
  const t = byId(openId);
  if (!t || t.itemId === null || t.itemId === undefined || lineNames[t.itemId] !== undefined) return;
  lineNames[t.itemId] = "";
  try { const l = await lineOf(t.itemId, ctx.words("line elsewhere")); lineNames[t.itemId] = l ? lineLabel(l) : ""; }
  catch (e) { delete lineNames[t.itemId]; return; }
  if (sameId(openId, t.id)) draw(ctx);
}

/* ── doing ──────────────────────────────────────────────────────────── */
/** One row changed here: drawn at once from the database's answer, then read again. */
async function took(ctx, row) {
  if (row) {
    const nameOf = await nameBook().catch(function () { return function () { return ""; }; }), t = byId(row.id);
    if (t) own[String(t.id)] = true;
    if (t && !(Number(row.version) < Number(t.version))) {           // (the list may have been read again meanwhile: newer stays)
      if (row.title !== undefined) {
        const is = toTask(row, { me: ctx.me.id, nameOf: nameOf, mask: ctx.words("task"), today: today() });
        ["title", "description", "category", "subCategory", "priority", "priorityLabel", "priKey", "assignedTo", "assigneeName", "mine", "dueDate", "dueTime", "itemId"].forEach(function (k) { t[k] = is[k]; });
      }
      t.status = row.status || t.status;
      t.done = t.status === "done";
      if (row.version !== undefined && row.version !== null) t.version = Number(row.version);
      t.completedAt = row.completed_at || null;
      t.completedBy = row.completed_by || null;
      reads.past();
      last = "";
      draw(ctx);
    }
  }
  return again(ctx);
}
/** What task-acts.js and the Change sheet need of this page. */
function env(ctx) {
  return { me: ctx.me, words: ctx.words, prices: ctx.prices, toast: ctx.toast, errorText: ctx.errorText, live: function () { return ctx.live; }, back: function () { if (ctx.announce) ctx.announce(); if (ctx.dots) ctx.dots(); if (host && drawn) draw(ctx); },
    changed: function (row) { took(ctx, row); },
    // mine: this person deleted it; else what was typed for it is shown with the next read
    gone: function (id, mine) {
      if (mine) { drop(updateKey(ctx, id)); drop(keyOf(TASK_EDIT, ctx.me, id)); }
      rows = rows.filter(function (x) { return !sameId(x.id, id); });
      if (sameId(openId, id)) openId = "";
      reads.past();
      last = "";
      draw(ctx);
      again(ctx);
    } };
}
function todoWays(ctx) {
  return { me: function () { return ctx.me; }, mask: function () { return ctx.words("activity"); }, find: todoOf, toast: ctx.toast, errorText: ctx.errorText,
    changed: function (l) {
      if (l) {
        const reading = reads.busy();
        own["n" + l.id] = true;
        reads.past();
        todos = todos.some(function (x) { return sameId(x.id, l.id); }) ? todos.map(function (x) { return sameId(x.id, l.id) ? l : x; }) : l.todo && !l.done ? todos.concat(l) : todos;
        last = "";
        draw(ctx);
        // (that read is left out, or it failed: the list is still to be read)
        if (reading) { struck = l.done ? l : null; again(ctx); }
      } else again(ctx);
      // (one ticked here stays, struck through, until the list is read again: Undo is in the message)
      if (ctx.poke) ctx.poke("activity");
    } };
}

async function copy(ctx, text) {
  const ok = await copyWords(text);
  ctx.toast(ok ? "Copied." : "This browser did not let the page copy: mark the words and copy them.", "info");
}
/** A row's "⋯". What this person may not do is not in it. */
function openRow(ctx, row, from) {
  const id = row.getAttribute("data-task");
  if (id.charAt(0) === "n") {
    const l = todoOf(id.slice(1));
    if (l) {
      openMenu({ title: shortWords(l.logDescription) || "To-do", from: from, items: [
        ctx.canLog ? { label: l.done ? "Take the tick off" : "Tick it off", run: function () { tick(todoWays(ctx), l, !l.done); } } : null,
        { label: "Copy", run: function () { copy(ctx, l.logDescription); } }] });
    }
    return;
  }
  const t = byId(id);
  if (!t) return;
  const e = env(ctx);
  openMenu({ title: shortWords(t.title), from: from, items: [
    canChange(ctx.me, t) ? { label: t.done ? "Open it again" : "Mark complete", run: function () { finish(ctx, t, !t.done); } } : null,
    canWork(ctx.me, t) && !t.done ? { label: "Add an update", run: function () { openCard(ctx, id, true); } } : null,
  ].concat(changeItems(e, t, from), [
    { label: "Copy", run: function () { copy(ctx, [t.title, t.description].filter(Boolean).join("\n")); } },
    { label: "Open in My Tasks", href: "my-tasks.html?task=" + encodeURIComponent(t.id) },
  ], deleteItems(e, t)) });
}
function openCard(ctx, id, write) {
  if (openId !== String(id)) delete saying[id];
  openId = String(id);
  draw(ctx);
  nameLine(ctx);
  const ta = write ? host.querySelector('[data-note="' + openId + '"]') : null;
  if (ta) { ta.focus({ preventScroll: true }); if (ta.scrollIntoView) ta.scrollIntoView({ block: "center" }); }
}
/** A phone's keyboard came over the section while an update's box is written in: the box and its "Send update" stand above it. */
function keyboardOpen() {
  const px = keyboardPx(), grown = px > kb;                     // (what the person scrolls after that is theirs)
  kb = px;
  const ta = document.activeElement, add = ta && host && host.contains(ta) && ta.hasAttribute("data-note") ? ta.closest(".tk-add") : null;
  if (add && grown && add.scrollIntoView) add.scrollIntoView({ block: "nearest" });
}

function newTask(ctx, key) {
  Promise.resolve(ctx.newTask({ key: key, onCreated: function (row) { if (row) own[String(row.id)] = true; filter = filter === "done" ? "open" : filter; return load(ctx); } }));
}

function onClick(ctx, e) {
  const t = e.target;
  if (t.closest("button, a, input")) msg("", "");              // the next thing is done: what was wrong before is over
  const chip = t.closest("[data-tf]");
  if (chip) { filter = chip.getAttribute("data-tf"); draw(ctx); return; }
  const on = t.closest("[data-new-on]"), off = t.closest("[data-new-off]"), more = t.closest("[data-again-for]");
  if (on || t.closest("#tkAddBtn")) { newTask(ctx, on ? on.getAttribute("data-new-on") : undefined); return; }
  if (off) {
    ctx.confirm("What you typed for it is thrown away.", { title: "Throw the new task away?", okText: "Throw it away", danger: true })
      .then(function (ok) { if (ok) drop(off.getAttribute("data-new-off")); });
    return;
  }
  if (more) {
    const key = more.getAttribute("data-again-for"), row = more.closest("[data-task]");
    if (row) updateAgain(env(ctx), row.getAttribute("data-task"), sayer(row.getAttribute("data-task")));
    else { msg("", "Looking whether it was created…"); onceMore(key, ctx.me, { say: function (w) { msg("", w); } }); }
    return;
  }
  const goon = t.closest("[data-goon]");
  if (goon) { const task = byId(goon.getAttribute("data-goon")); if (task) change(env(ctx), task); return; }
  const op = t.closest("[data-open]");
  if (op) { const id = op.getAttribute("data-open"); if (openId === id) { openId = ""; draw(ctx); } else openCard(ctx, id); return; }
  const send = t.closest("[data-send]");
  if (send) sendNote(ctx, send.getAttribute("data-send"));
}

/** How a new task that was sent, and had no answer, ended. */
function newEnded(ctx, r) {
  msg("", "");
  if (r.end === "in") { ctx.toast("The task “" + shortWords(ctx.words("task")(r.row.title)) + "” was created.", "ok"); if (!byId(r.row.id)) again(ctx); }
  else if (r.end === "maybe") msg("err", "No answer came: the new task may have been created. It is looked for by itself.");
  else if (r.end === "wait") msg("", "The new task may still be on its way: one moment.");
  else msg("err", (r.end === "back" ? "The new task was not created: go on with it below." : ctx.errorText(r.err)) + " It is kept on this device.");
}

function onChange(ctx, e) {
  const cb = e.target.closest && e.target.closest("[data-tk]");
  if (!cb) return;
  const t = byId(cb.getAttribute("data-tk"));
  if (!t || busy[t.id]) { cb.checked = !cb.checked; if (t) still(ctx, t); return; }
  finish(ctx, t, cb.checked);
}
/** An update that waits in the box of a task that is ticked off: it goes along as the closing note, or the person takes it
    out, or the task stays open. */
async function closingNote(t, words) {
  if (!words || typeof D().modal !== "function") return cleanNote(words);
  const v = await D().modal({
    title: "Mark this task complete?",
    message: "You wrote an update for “" + shortWords(t.title) + "” that is not sent yet. It goes along as the closing note; empty the box to leave it out.",
    okText: "Mark complete",
    fields: [{ name: "note", type: "textarea", rows: 3, label: "Closing note", value: words }],
    validate: function (x) { return cleanNote(x.note).length > NOTE_MAX ? "Keep the closing note under 2,000 characters." : ""; },
  });
  return v ? cleanNote(v.note) : null;
}
/** A second tap while the first one is on its way. */
function still(ctx, t) { ctx.toast(busy[t.id] === "look" ? STILL : "Your tick is still being saved: one moment.", "info"); }
/** May a question about this task come up now? Not when the section is closed, something else is open, or the person writes
    somewhere else: it would take their keyboard away. */
function free(id) {
  const on = document.activeElement, writes = !!on && /^(TEXTAREA|SELECT|INPUT)$/.test(on.tagName || "") && on.type !== "checkbox" && on !== boxOf(id);
  return host.offsetParent !== null && !writes && !menuOpen() && !document.querySelector(".dcr-mo.open, #tkOverlay, .es-sheet:not([hidden])");
}
/** Completes a task, or opens it again. quiet: it is the Undo of the other. */
async function finish(ctx, t, done, quiet) {
  if (busy[t.id]) { still(ctx, t); return; }
  const at = host, name = "“" + shortWords(t.title) + "”", slow = function (w) { ctx.toast(w, "info"); };
  const paintTick = function () { if (at === host) { last = ""; draw(ctx); } };
  busy[t.id] = true;
  tickedHere(t.id, true);
  let r;
  if (!done || quiet || !kept(updateKey(ctx, t.id))) paintTick();
  if (!done) { r = await sayWhenSlow(tasksRepo.reopen(t), slow).then(function (row) { return { end: "in", row: row }; }, function (e) { return { end: unanswered(e) ? "maybe" : "no", err: e }; }); }
  else r = await finishTask(env(ctx), t, { ask: function (words, waited) { return at !== host || quiet ? undefined : waited && words && !free(t.id) ? false : closingNote(t, words); }, now: function () { return byId(t.id); }, busy: paintTick, say: slow,
    looks: function (on) { busy[t.id] = on ? "look" : true; if (on) paintTick(); } });
  delete busy[t.id];
  if (at !== host) return;
  if (r.end !== "in" || !done) tickedHere(t.id, false);
  if (r.end === "in") {
    // the row as the database answered it, drawn at once (the fresh read follows)
    if (r.row) took(ctx, Object.assign({ id: t.id }, r.row));
    if (r.row && r.row.already) ctx.toast(name + " was already complete." + (r.note ? " Your words were added to its updates." : ""), "info");
    else if (!quiet) ctx.toast(done ? "Done — " + name + "." + (r.note ? " Your words went along as the closing note." : "") : name + " is open again.", { kind: "ok", action: { label: "Undo", run: function () { finish(ctx, byId(t.id) || Object.assign({}, t, { version: Number(r.row.version) }), !done, true); } } });
    return;
  }
  paintTick();                                                   // (the tick goes back)
  if (r.end === "left") return;
  if (r.end === "busy") { ctx.toast(r.say, "info"); return; }
  ctx.toast(notDone(r) || (r.err.code === "PT409" || r.err.status === 409
    ? "Someone else changed this task just now — it is shown as it is now; try again." : ctx.errorText(r.err)), "error");
  again(ctx);
}

/** The line under an update's box; it stands over a list that is drawn again. */
function sayAt(id, kind, text) {
  saying[id] = text ? [kind || "", text] : null;
  const st = host.querySelector("#tkSt" + String(id).replace(/[^0-9]/g, ""));
  if (st) { st.className = "pj-msg " + (kind || ""); st.textContent = text; }
}
const sayer = function (id) { const at = host; return function (kind, text) { if (at === host) sayAt(id, kind, text); }; };
function boxOf(id) { return host.querySelector('[data-note="' + String(id).replace(/[^0-9]/g, "") + '"]'); }
/** The update in a task's box goes. */
async function sendNote(ctx, id) {
  const ta = boxOf(id), at = host;
  if (!byId(id) || !ta) return;
  msg("", "");
  type(updateKey(ctx, id), { t: ta.value, p: Number(ctx.pid) });
  const r = await sendUpdate(env(ctx), id, sayer(id));
  if (at !== host || r.end === "busy" || r.end === "none") return;
  if (r.end === "in") own[String(id)] = true;
  // what had no answer stands under the box with its "Try again": into view (a phone's keyboard may lie over it)
  const piece = r.end === "in" ? null : host.querySelector("#tkSent" + String(id).replace(/[^0-9]/g, ""));
  if (piece && piece.innerHTML && piece.scrollIntoView) piece.scrollIntoView({ block: "nearest" });
  again(ctx);                                                    // (said at once, and the next one may go)
}

/** A change arrived (live): read again, once per burst. */
export function reload(ctx) {
  if (!host) return;
  clearTimeout(timer);
  timer = setTimeout(function () { again(ctx); }, 250);
}

/** Is this row among those shown (project.js: one deleted for good tells its number alone)? A note by its task, a to-do
    of Activity by its line. While a read is on its way nobody knows: yes. */
export function shows(table, id, row) {
  if (!host) return false;
  if (reads.busy()) return true;
  if (table === "tasks") return !!byId(id);
  if (table === "activity") return !!todoOf(id);
  return table === "task_notes" && ((!!row && !!byId(row.task_id)) || rows.some(function (t) { return (t.notes || []).some(function (n) { return sameId(n.id, id); }); }));
}
