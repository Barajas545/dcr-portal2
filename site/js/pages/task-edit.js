/* The Change sheet of a task (DCR Desktop 2 docs/PORTAL-PARITY.md §2.5 T4, §4.0, §6.1-6.3; DCR Desktop 2's TaskDialog,
   dcrdesk/ui/pages/dashboard_dialogs.py): its words, who, when, how urgent, category, project and estimate line, in one
   piece, saved by its button. The rules of the boxes are map/task-edit.js, what two people's saves come to is
   map/merge.js.

   * It reads the task itself first, as it is stored now: a box holds the stored words. Words that hold an amount this
     person may not see are shown without it and cannot be changed here (§5.4).
   * While it is open the task's row is live: a box nobody touched takes the new value and lights up; under a box that was
     touched stands what the other person saved. At Save only the boxes that really differ are asked about, each with two
     buttons: theirs, mine. What goes after such an answer is what is looked for if its own answer gets lost.
   * Did they save an amount this person may not see, the box is locked as long as it holds one: nobody is asked about it,
     and theirs stays. What was typed can't go any more from that moment on: it stands under the box as long as the sheet is
     open, and however the sheet ends - saved, closed, the page killed - it is shown once in a box to copy
     (kept-words.js lose, judge).
   * The sheet waits for nobody's name: the people come into its list when their names do, and a line under it says so.
   * What is typed is kept on this device until it is saved (kept-words.js), and is there again when the sheet is opened.
     While a save is on its way, and as long as nobody knows whether it went in, the boxes rest; the sheet can be closed,
     and opening it again reads the task: it holds the change, or the change is in the boxes again. A change with an amount
     in it, typed by somebody who saw prices then and sees none now, comes into no box: it is shown once, as they may see
     it, and leaves the device.
   * The person's own words are shown as they typed them; an amount is hidden only in what comes from the database.
   * "Alex is editing this task": from the presence both programs share (view "task:<id>").

   openTaskEdit(env, t): env as pages/task-acts.js says; t: the task as the page's list has it (map/tasks.js toTask). */

import * as tasksRepo from "../repo/tasks.js";
import * as projectsRepo from "../repo/projects.js";
import { linesOf, lineOf } from "../repo/estimate-lines.js";
import { nameBook, onNames } from "../repo/people.js";
import { CATEGORIES, SUB_CATEGORIES, PRIORITIES, PRIORITY_LABELS, DESC_MAX, assigneeChoices, canAssignAnyone, canDeleteTask } from "../map/tasks.js";
import { FIELDS, LABELS, PAIR, TITLE_MOST, CATEGORY_MOST, SUB_MOST, boxesOf, columnOf, changesOf, problemOf, assignRule, lockedBoxes, lineLabel, sayValue } from "../map/task-edit.js";
import { saveVersioned } from "../map/merge.js";
import { switcherLabel } from "../map/projects.js";
import { companyToday } from "../common2.js";
import { esc } from "./shell.js";
import { openForm } from "./sheet.js";
import { openMenu } from "./menu.js";
import { failHtml, watchWait, soon, comeIn } from "./patience.js";
import { TASK_EDIT, TASK_LOST, keyOf, kept, unkept, type, drop, lose, send, goesAs, settle, onItsWay, onKept, judge, hidden, refused } from "./kept-words.js";
import { removeTask, staleRow } from "./task-acts.js";

const BACK = "It was not saved: try again. Your change is kept on this device.";
const LOCKED = "It holds an amount, so it can't be changed here.";
const BOX = { title: "teTitle", description: "teDesc", project_id: "teProject", estimate_item_id: "teLine", category: "teCat", sub_category: "teSub",
  priority: "tePri", assigned_to: "teWho", due_date: "teDue", due_time: "teTime" };
const PICKS = ["project_id", "estimate_item_id"];             // a button that opens a list, its value kept beside it

export async function openTaskEdit(env, t) {
  const id = String(t.id), key = keyOf(TASK_EDIT, env.me, id), lostKey = keyOf(TASK_LOST, env.me, id), prices = !!env.prices;
  const st = { base: null, now: null, boxes: null, touched: {}, locked: {}, lost: {}, gone: false, names: function () { return ""; }, projects: {}, lines: {}, list: null, listOf: "", people: [], stops: [] };
  const today = companyToday();

  const form = openForm({
    title: "Change task", body: '<div id="teWait"></div>', save: "Save task",
    danger: canDeleteTask(env.me, t) ? { act: "teDelete", text: "Delete…" } : null,
    question: "This task has changes that are not saved yet.",
    kept: function () { return !unkept(key); },
    onSave: save, onTyped: typed, onAct: act, onThrown: function () { drop(key); drop(lostKey); }, onClosed: closed,
  });
  const box = form.frame.box, $ = function (sel) { return box.querySelector(sel); };
  const field = function (k) { return $("#" + BOX[k]); };
  form.saveOff(true);
  watch();
  st.stops.push(onKept(heard));
  start();

  /** A change that went and had no answer ended: in another window, at a read of the list, at a look here. */
  function heard(k) {
    if (k !== key || st.saving || onItsWay(key)) return;
    if (st.waits) { st.waits = false; start(); return; }
    if (!st.sealed || (kept(key) || {}).sent) return;
    if (kept(key)) { seal(false); form.frame.error(BACK); return; }
    tasksRepo.row(id).then(function (row) { if (!st.sealed || !st.boxes) return; if (row) saved(row); else goneNow(); }, function () { /* the save says so */ });
  }
  /* ── reading ──────────────────────────────────────────────────────── */
  function start() {
    const wait = $("#teWait");
    wait.innerHTML = '<div class="pj-empty">Reading the task…</div>';
    const read = async function () {
      let r;
      try {
        // a change that went and was not answered: is it in the task, or this person's again?
        const last = await settle(key, env.me);
        if (last === "maybe") throw Object.assign(new Error("Failed to fetch: no answer."), { status: 0 });
        if (last === "wait") {
          st.waits = true;
          if ($("#teWait")) wait.innerHTML = '<div class="pj-empty">Your last change of this task is still on its way: one moment.</div>';
          return;
        }
        if (hidden(kept(key), env.me)) { await notFor(); return; }
        r = await Promise.all([tasksRepo.row(id), nameBook(), soon(tasksRepo.people(), [])]);
      } catch (e) {
        if (!$("#teWait")) return;
        wait.innerHTML = failHtml({ errorText: env.errorText }, e);
        wait.querySelector("[data-again]").addEventListener("click", start);
        return;
      }
      if (!$("#teWait")) return;
      if (!r[0]) { notHere(); return; }
      st.names = r[1];
      st.people = r[2];
      await learn(r[0]);
      if ($("#teWait")) fill(r[0]);
    };
    watchWait(wait, read(), read);
  }
  /** Somebody deleted it, or gave it away, before the sheet was there: the page shows what was kept for it. */
  async function notHere() {
    const was = kept(key);
    form.dirty(false);
    await form.close(true);
    env.gone(id);
    if (!was) env.toast("This task is not there any more, or it is with somebody else.", "error");
  }
  /** What was typed for it holds an amount, and this account sees none any more: shown once, in its own box. */
  async function notFor() {
    form.dirty(false);
    await form.close(true);
    await judge(env.me);
  }
  /** The names of the row's project and line, for its two buttons and for a clash. */
  async function learn(row) {
    const pid = row.project_id, lid = row.estimate_item_id;
    const asks = [];
    if (pid !== null && pid !== undefined && !st.projects[pid]) {
      asks.push(projectsRepo.getProject(pid).then(function (p) { st.projects[pid] = env.words("project")(switcherLabel(p)); }, function () { st.projects[pid] = "A project"; }));
    }
    if (lid !== null && lid !== undefined && !st.lines[lid]) {
      asks.push(lineOf(lid, env.words("line elsewhere")).then(function (l) { st.lines[lid] = l ? lineLabel(l) : "A line that is not there any more"; }, function () { st.lines[lid] = "Estimate line"; }));
    }
    await Promise.all(asks);
  }

  /* ── the form ─────────────────────────────────────────────────────── */
  function bodyHtml(row) {
    const b = st.boxes, dis = function (k) { return st.locked[k] ? " disabled" : ""; };
    const val = function (k) { return esc(st.locked[k] ? env.words("task")(b[k]) : b[k]); };
    const f = function (k, control) {
      return '<div class="es-f"><label for="' + BOX[k] + '" id="' + BOX[k] + 'Lab">' + LABELS[k] + (k === "title" ? " *" : "") + "</label>" + control +
        (st.locked[k] ? '<div class="te-note te-lock">' + LOCKED + "</div>" : "") + '<div class="te-note" id="' + BOX[k] + 'Said" role="status" hidden></div></div>';
    };
    const rule = assignRule(env.me, row);
    return '<div class="es-form te-form"><p class="es-sheet-sub" id="teHere" role="status" hidden></p><p class="es-sheet-sub" id="teSaid" role="status" aria-live="polite" hidden></p>' +
      f("title", '<input id="teTitle" value="' + val("title") + '" maxlength="' + Math.max(TITLE_MOST, b.title.length) + '" autocomplete="off"' + dis("title") + ">") +
      f("assigned_to", '<select id="teWho">' + whoOptions(row, rule) + "</select>" + (rule.any ? '<div class="te-note" id="tePeople" role="status" hidden><span></span> <button type="button" class="tk-link">Try again</button></div>'
        : '<div class="te-note">Only admins, managers and leads hand tasks to someone else.</div>')) +
      f("description", '<textarea id="teDesc" rows="4" maxlength="' + Math.max(DESC_MAX, b.description.length) + '"' + dis("description") + ">" + val("description") + "</textarea>") +
      '<div class="es-f2">' + f("due_date", '<input id="teDue" type="date" value="' + esc(b.due_date) + '">') + f("due_time", '<input id="teTime" type="time" value="' + esc(b.due_time) + '">') + "</div>" +
      '<div class="es-f2">' + f("priority", '<select id="tePri">' + PRIORITIES.map(function (p) { return '<option value="' + p + '"' + (p === b.priority ? " selected" : "") + ">" + PRIORITY_LABELS[p] + "</option>"; }).join("") + "</select>") +
        f("category", '<input id="teCat" list="teCats" value="' + val("category") + '" maxlength="' + Math.max(CATEGORY_MOST, b.category.length) + '" autocomplete="off"' + dis("category") + ">" + dataList("teCats", CATEGORIES)) + "</div>" +
      f("sub_category", '<input id="teSub" list="teSubs" value="' + val("sub_category") + '" maxlength="' + SUB_MOST + '" autocomplete="off"' + dis("sub_category") + ">" + dataList("teSubs", SUB_CATEGORIES)) +
      f("project_id", pickHtml("project_id")) + f("estimate_item_id", pickHtml("estimate_item_id")) +
      '<p class="es-sheet-sub" id="teKept" hidden></p></div>';
  }
  function dataList(name, list) { return '<datalist id="' + name + '">' + list.map(function (c) { return '<option value="' + esc(c) + '"></option>'; }).join("") + "</datalist>"; }
  function pickHtml(k) { return '<button type="button" class="te-pick" id="' + BOX[k] + '" data-act="' + (k === "project_id" ? "teProject" : "teLine") + '" aria-haspopup="dialog" aria-labelledby="' + BOX[k] + "Lab " + BOX[k] + '">' + esc(pickText(k)) + "</button>"; }
  function pickText(k) {
    const v = st.boxes[k];
    if (k === "project_id") return v ? st.projects[v] || "A project" : "No project";
    return v ? st.lines[v] || "Estimate line" : "No estimate line";
  }
  /** Everybody this person may give it to, and whoever has it now (someone who left keeps their name here). */
  function whoOptions(row, rule) {
    const list = assigneeChoices(env.me, st.people).map(function (p) { return { id: String(p.id), name: p.name }; });
    if (!list.length) list.push({ id: String(env.me.id), name: env.me.name || "Me" });
    [row.assigned_to, st.boxes.assigned_to].filter(Boolean).forEach(function (u) {
      if (!list.some(function (p) { return p.id === String(u); })) list.push({ id: String(u), name: st.names(u) || "Someone" });
    });
    const cur = st.boxes.assigned_to, none = rule.any || rule.nobody || !cur;
    return (none ? '<option value=""' + (cur ? "" : " selected") + ">Unassigned</option>" : "") + list.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === cur ? " selected" : "") + ">" + esc(p.name + (p.id === String(env.me.id) ? " (you)" : "")) + "</option>";
    }).join("");
  }
  function fill(row) {
    st.now = row;
    st.base = row;
    st.boxes = boxesOf(row);
    st.locked = lockedBoxes(row, prices);
    const v = kept(key), was = v && v.boxes ? v : null;
    if (was) restore(was, row);
    box.querySelector(".es-sheet-bd").innerHTML = bodyHtml(row);
    form.saveOff(false);
    if (Object.keys(st.lost).length) { keepWords(); FIELDS.forEach(sayLost); }
    if (!st.people.length && $("#tePeople")) {
      st.stops.push(onNames(comeIn($("#tePeople"), { read: tasksRepo.people, open: function () { return !!st.boxes && !!$("#teWho"); }, box: field("assigned_to"), now: true,
        take: function (all) { st.people = all; drawBox("assigned_to", st.now); here(); },
        slow: "The signal is weak: the other people's names are still on their way.", none: "The other people's names did not come." })));
    }
    if (was && Object.keys(edits()).length) {
      form.dirty(true);
      keptLine("Your change is here again: it was not saved yet. It is kept on this device until you save it.");
      if (st.base !== row) FIELDS.forEach(function (k) { if (st.touched[k]) theirsUnder(k, null); });
      learnBoxes();
    }
    here();
    const first = $("#teTitle:not([disabled])") || field("assigned_to");
    if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) first.focus();
  }
  /** Typed on this device and not saved: the boxes as they were left, over the row as it is now. */
  function restore(was, row) {
    const b = was.boxes || {}, old = was.base || {};
    FIELDS.forEach(function (k) {
      if (typeof b[k] !== "string") return;
      if (st.locked[k]) { cantGo(k, b[k], row); return; }
      st.boxes[k] = b[k];
      st.touched[k] = true;
    });
    rebase(Object.assign({}, row, old, { version: was.v }), row);
  }
  /** Words for a box that holds an amount now: they are out of the change, and wait on the device until they were shown. */
  function cantGo(k, words, row) {
    if (!String(words || "").trim()) return;
    st.lost[k] = words;
    lose(env.me, id, { text: LABELS[k] + ": " + words, title: env.words("task")(row.title), p: row.project_id });
  }
  async function learnBoxes() {
    await learn({ project_id: columnOf("project_id", st.boxes.project_id), estimate_item_id: columnOf("estimate_item_id", st.boxes.estimate_item_id) });
    PICKS.forEach(function (k) { if (field(k)) field(k).textContent = pickText(k); });
  }
  /** The row the next save starts from: as it is now - but where somebody else changed a box that was touched here, that
      box as it was when it was touched, on its old version: the database then says so and it is asked about. */
  function rebase(old, now) {
    const was = {};
    let clash = false;
    FIELDS.forEach(function (k) {
      if (!st.touched[k]) return;
      was[k] = old[k] === undefined ? null : old[k];
      if (boxesOf(old)[k] !== boxesOf(now)[k]) clash = true;
    });
    st.now = now;
    st.base = clash ? Object.assign({}, now, was, { version: old.version }) : now;
  }

  /* ── typing ───────────────────────────────────────────────────────── */
  function fieldOf(n) { return FIELDS.find(function (k) { return n && n.id === BOX[k]; }) || ""; }
  function typed(e) {
    const k = fieldOf(e.target);
    if (!k || !st.boxes) return;
    set(k, e.target.value);
    if (k === "due_date" && !e.target.value && st.boxes.due_time) { set("due_time", ""); field("due_time").value = ""; }
    if (st.gone) form.dirty(false); else form.frame.error("");
  }
  function set(k, v) {
    st.boxes[k] = String(v === null || v === undefined ? "" : v);
    st.touched[k] = true;
    // back to what it is anyway: nothing to save, and nothing to ask about
    if (columnOf(k, st.boxes[k]) === columnOf(k, boxesOf(st.now)[k]) && columnOf(k, boxesOf(st.base)[k]) === columnOf(k, boxesOf(st.now)[k])) delete st.touched[k];
    keepWords();
  }
  function edits() { return st.boxes ? changesOf(st.boxes, st.touched, st.base, st.now) : {}; }
  /** What this person typed, in words: as they typed it. */
  function wordsOf(changes) {
    const o = Object.assign(sayOpts(), { own: true });
    return Object.keys(changes).filter(function (k) { return changes[k] || !((k === "due_time" && "due_date" in changes) || (k === "estimate_item_id" && "project_id" in changes)); })
      .map(function (k) { return LABELS[k] + ": " + sayValue(k, changes[k], o); }).join("\n");
  }
  /** What is changed here, as it is kept and sent; null: nothing. */
  function piece() {
    const ch = edits(), boxes = {}, base = {};
    Object.keys(ch).forEach(function (k) { boxes[k] = st.boxes[k]; base[k] = st.base[k] === undefined ? null : st.base[k]; });
    return Object.keys(ch).length ? { t: wordsOf(ch), boxes: boxes, base: base, v: st.base.version } : null;
  }
  function keepWords() {
    if (st.sealed) return;
    const now = piece();
    if (!now) { drop(key); form.dirty(false); keptLine(""); return; }
    form.dirty(true);
    // pr: typed by somebody who sees prices, so an amount in it may be the database's (kept-words.js keptText)
    type(key, Object.assign(now, { p: st.now.project_id, pr: prices || undefined }));
    keptLine(unkept(key) ? "" : "Kept on this device until you save it.");
  }
  function keptLine(text) { const n = $("#teKept"); if (n) { n.hidden = !text; n.textContent = text; } }

  /* ── the two lists ────────────────────────────────────────────────── */
  function act(name, button) {
    if (name === "teDelete") { del(); return; }
    if (!st.boxes) return;
    if (name === "teProject") pickProject(button);
    if (name === "teLine") pickLine(button);
  }
  /** One of a list that is read when it is asked for: { title, find, none, read() -> [{ v, label, note }], what }. */
  function pick(k, button, o) {
    let all = null, why = o.wait, words = "";
    const items = function (w) {
      words = String(w || "").toLowerCase();
      const has = words.split(/\s+/).filter(Boolean), cur = st.boxes[k];
      const hits = all ? all.filter(function (x) { const l = (x.label + " " + (x.note || "")).toLowerCase(); return has.every(function (h) { return l.indexOf(h) !== -1; }); }) : [];
      return (has.length ? [] : [{ label: o.none, on: !cur, run: function () { o.take("", ""); } }])
        .concat(all ? hits.slice(0, 60).map(function (x) { return { label: x.label, note: x.note, on: String(x.v) === cur, run: function () { o.take(String(x.v), x.label); } }; }) : [{ label: why }],
          all && !all.length ? [{ label: o.empty }] : hits.length > 60 ? [{ label: "And " + (hits.length - 60) + " more: type a word of it." }] : []);
    };
    const menu = openMenu({ title: o.title, from: button, find: { placeholder: o.find, items: items } });
    o.read().then(function (list) { all = list; }, function (e) { why = env.errorText(e); }).then(function () { menu.show(items(words)); });
  }
  function pickProject(button) {
    const mask = env.words("project");
    pick("project_id", button, { title: "Project", find: "Number, name or address…", none: "No project", empty: "No projects.", wait: "Reading the projects…",
      read: function () { return projectsRepo.loadProjects().then(function (list) { return list.slice().reverse().map(function (p) { return { v: p.id, label: mask(switcherLabel(p)) }; }); }); },
      take: function (v, label) {
        if (v === st.boxes.project_id) return;
        if (v) st.projects[v] = label;
        set("project_id", v);
        set("estimate_item_id", "");                                  // a line belongs to its project
        PICKS.forEach(function (k) { field(k).textContent = pickText(k); });
      } });
  }
  function pickLine(button) {
    const pid = st.boxes.project_id;
    if (!pid) { form.frame.error("Pick the project first: an estimate line belongs to one."); return; }
    pick("estimate_item_id", button, { title: "Estimate line", find: "Find a line…", none: "No estimate line", empty: "This project has no estimate lines yet.", wait: "Loading the estimate lines…",
      read: function () {
        if (!st.list || st.listOf !== pid) { st.listOf = pid; st.list = linesOf(Number(pid), env.words("line elsewhere")); st.list.catch(function () { st.list = null; }); }
        return st.list.then(function (all) { return all.map(function (l) { return { v: l.id, label: lineLabel(l), note: l.estimate }; }); });
      },
      take: function (v, label) { if (v) st.lines[v] = label; set("estimate_item_id", v); field("estimate_item_id").textContent = pickText("estimate_item_id"); } });
  }

  /* ── somebody else, meanwhile ─────────────────────────────────────── */
  function sayOpts() {
    return { prices: prices, today: today, names: { person: st.names, project: function (v) { return st.projects[v]; }, line: function (v) { return st.lines[v]; } } };
  }
  const first = function (n) { return String(n || "").trim().split(/\s+/)[0] || ""; };
  function whoSaved(row) { return row && row.updated_by && String(row.updated_by) === String(env.me.id) ? "You (in another window)" : first(row && st.names(row.updated_by)) || "Someone else"; }
  function said(text) { const n = $("#teSaid"); if (n) { n.hidden = !text; n.textContent = text; } }

  function watch() {
    const live = env.live();
    if (!live) return;
    try {
      live.presence("task:" + id, { editing: true, project: t.projectId === null || t.projectId === undefined ? null : String(t.projectId) });
      st.stops.push(live.onPresence(function (states) { st.here = states; here(); }));
      let joined = false;
      st.stops.push(live.watch("tasks", "id=eq." + id, function (e) {
        if (e.type === "SUBSCRIBED") { if (joined || st.boxes) again(); joined = true; return; }
        if (e.type === "DELETE") { again(); return; }
        if (e.new && String(e.new.id) === id) adopt(e.new);
      }));
    } catch (e) { /* live is a nicety: a save finds out by itself */ }
  }
  function again() { tasksRepo.row(id).then(function (row) { if (row) adopt(row); else goneNow(); }, function () { /* the save says so */ }); }
  /** Who else has this task open to change it. */
  function here() {
    const n = $("#teHere");
    if (!n) return;
    const all = Object.keys(st.here || {}).filter(function (u) {
      const s = st.here[u];
      return u !== String(env.me.id) && s && (s.view === "task:" + id || (Array.isArray(s.views) && s.views.indexOf("task:" + id) !== -1));
    }).map(function (u) { return first(st.names(u)) || first(typeof st.here[u].name === "string" ? st.here[u].name.slice(0, 40) : "") || "Someone"; });
    n.hidden = !all.length;
    n.textContent = all.length ? all.join(" and ") + (all.length === 1 ? " is" : " are") + " editing this task." : "";
  }
  /** The row as somebody just saved it: a box nobody touched takes it, under a touched one it is said. */
  async function adopt(row) {
    if (!st.boxes || st.gone || !$("#teTitle") || Number(row.version) <= Number(st.now.version)) return;
    if (st.sealed && !onItsWay(key)) settle(key, env.me);                                  // (is it this one?)
    const before = st.now, was = boxesOf(before), is = boxesOf(row);
    await learn(row);
    if (!$("#teTitle")) return;
    if (st.now !== before) return adopt(row);              // another one came while the names were read: the newer of the two stays
    const moved = FIELDS.filter(function (k) { return was[k] !== is[k]; }), shown = [], typed = Object.keys(st.touched).length;
    st.locked = lockedBoxes(row, prices);
    // an amount this person may not see is in it now: nothing of theirs can go into that box, what they wrote is shown
    const shut = FIELDS.filter(function (k) { return st.locked[k] && st.touched[k]; });
    // the task went to another project: a line picked from the old one can't stay
    if (moved.indexOf(PAIR[0]) !== -1 && !st.touched[PAIR[0]] && st.touched[PAIR[1]]) shut.push(PAIR[1]);
    shut.forEach(function (k) { if (st.locked[k]) cantGo(k, st.boxes[k], row); delete st.touched[k]; });
    FIELDS.forEach(function (k) {
      if (st.touched[k] || (k === PAIR[1] && st.touched[PAIR[0]]) || moved.concat(shut).indexOf(k) === -1) return;
      st.boxes[k] = is[k];
      shown.push(LABELS[k].toLowerCase());
      drawBox(k, row);
      const n = field(k);
      n.classList.remove("pj-glow"); void n.offsetWidth; n.classList.add("pj-glow");
    });
    rebase(st.base, row);
    FIELDS.forEach(sayLost);
    moved.forEach(function (k) { if (st.touched[k]) theirsUnder(k, row); });
    if (typed) keepWords();
    const who = whoSaved(row);
    if (row.status === "done" && before.status !== "done") said(who + " completed the task.");
    else if (row.status !== "done" && before.status === "done") said(who + " opened the task again.");
    else if (shown.length) said(who + " saved changes to " + shown.join(", ") + " — shown here.");
  }
  /** One box as it is in st.boxes now. */
  function drawBox(k, row) {
    const n = field(k), v = st.boxes[k];
    if (PICKS.indexOf(k) !== -1) n.textContent = pickText(k);
    else if (k === "assigned_to") n.innerHTML = whoOptions(row, assignRule(env.me, row));
    else n.value = st.locked[k] ? env.words("task")(v) : v;
    const under = $("#" + BOX[k] + "Said"), lock = under.parentNode.querySelector(".te-lock");
    n.disabled = !!st.locked[k];
    if (lock && !st.locked[k]) lock.remove();
    if (lock || !st.locked[k]) return;
    const why = document.createElement("div");
    why.className = "te-note te-lock";
    why.textContent = LOCKED;
    under.parentNode.insertBefore(why, under);
  }
  /** Under a box that was locked over this person's own words: those words, to copy. */
  function sayLost(k) {
    const n = $("#" + BOX[k] + "Said");
    if (!n || !st.lost[k]) return;
    n.hidden = false;
    n.textContent = "What you wrote is not in it. Copy it if you still need it: “" + st.lost[k] + "”";
  }
  function theirsUnder(k, row) {
    const n = $("#" + BOX[k] + "Said"), now = row || st.now;
    if (!n) return;
    const same = columnOf(k, st.boxes[k]) === columnOf(k, boxesOf(now)[k]), was = boxesOf(st.base)[k] === boxesOf(now)[k];
    n.hidden = same || was;
    n.textContent = same || was ? "" : whoSaved(now) + " saved “" + sayValue(k, now[k], sayOpts()) + "” here — yours is kept; you'll choose when you save.";
  }
  function goneNow() {
    if (st.gone) return;
    st.gone = true;
    form.saveOff(true);
    form.dirty(false);                                    // nothing to save any more: closing shows the words to copy
    form.frame.error("Someone else deleted this task, or it is not yours any more. It can't be saved.");
  }

  /* ── saving ───────────────────────────────────────────────────────── */
  /** The boxes rest, or are the person's again. */
  function seal(on) {
    st.sealed = on;
    if (!$("#teTitle")) return;
    form.frame.still(on);
    if (on) form.dirty(false); else keepWords();
  }
  async function saved(row, theirs) {
    const lost = Object.keys(st.lost).length > 0;
    st.sealed = false;
    form.dirty(false);
    env.changed(row);
    env.toast(theirs ? "Their version stays. Nothing of yours was saved." : lost ? "Task saved, but not all of it." : "Task saved.", theirs || lost ? "info" : "ok");
    await form.close(true);
  }
  async function save() {
    const bad = st.sealed ? null : problemOf(st.boxes, env.me, st.now);
    let changes = edits(), theirs = false, answered = false, last, r;
    if (bad) { form.frame.error(bad.say); const n = field(bad.field); if (n && n.focus) n.focus(); return { stay: true }; }
    if (!st.sealed && !Object.keys(changes).length) { drop(key); return null; }
    if (!st.sealed) keepWords();
    seal(true);
    const go = async function () {
      const x = await saveVersioned({ base: st.base, changes: changes, staleRow: staleRow, pair: PAIR,
        send: async function (base, ch) { const row = await tasksRepo.update(id, base.version, ch, env.me); answered = true; return row; },
        ask: function (plan, base, now) { return ask(plan, base, now, changes); } });
      if (x.end === "not saved") throw Object.assign(new Error("Somebody else changed it first."), { code: "PT409", now: x.row });
      if (x.end === "saved" && !answered && String(x.row.assigned_to || "") === String(changes.assigned_to || "")) tasksRepo.announce(changes.assigned_to, env.me);
      theirs = x.end === "theirs kept";
      return x.row;
    };
    // one that had no answer is looked for first; it goes again when it is not there
    st.saving = true;
    do {
      last = !!(kept(key) || {}).sent;
      r = await send(key, env.me, { go: go });
      if (last && r.end === "back" && st.boxes) {         // (with what another window typed meanwhile, if anything)
        restore(kept(key), st.now);
        FIELDS.forEach(function (k) { if (st.touched[k]) drawBox(k, st.now); });
        changes = edits();
      }
    } while (last && r.end === "back");
    st.saving = false;
    if (!st.boxes) {                                      // the sheet was closed over it: its words are kept
      if (r.end === "in") { env.toast("Your change of the task is saved.", "ok"); env.changed(r.row); return { stay: true }; }
      env.toast((r.end !== "no" && r.end !== "back" ? "No answer came to your change of the task: it may be saved." : "Your change of the task was not saved" + (r.err && r.err.now !== undefined ? ": somebody else changed it first." : ". " + (r.err && r.end === "no" ? env.errorText(r.err) : ""))) +
        (kept(key) ? " It is kept on this device: “Change the task…” goes on with it." : ""), "error");
      env.changed((r.err && r.err.now) || null);
      return { stay: true };
    }
    if (r.end === "in") { await saved(r.row, theirs); return { stay: true }; }
    if (r.end === "cant") { goneNow(); return { stay: true }; }
    if (r.end !== "no" && r.end !== "back") { form.frame.error("No answer came: it may be saved. “Save task” looks first: nothing is saved twice. You can close this; your change is kept on this device."); return { stay: true }; }
    seal(false);
    if (r.end === "back") { form.frame.error(BACK); return { stay: true }; }
    if (r.err.now === null) { goneNow(); return { stay: true }; }
    if (r.err.now) {
      await adopt(r.err.now);
      form.frame.error("Not saved — someone else saved this task first. Save again to choose what to keep, or Cancel to drop your changes.");
      return { stay: true };
    }
    if (refused(r.err)) {
      form.dirty(false);
      await form.close(true);
      judge(env.me, { no: { [key]: "Your account may not change this task that way." } });
      env.changed(null);
      return { stay: true };
    }
    throw r.err;
  }
  /** Which side stays, box by box; the sheet and the piece on its way say so from then on. changes: what is being sent. */
  async function ask(plan, base, now, changes) {
    if (!st.boxes) return null;
    await learn(now);
    if (!st.boxes) return null;
    if (!plan.asks.length) return "mine";
    // the row as they saved it comes into the sheet first: a box that holds an amount now is locked, and what was typed for
    // it stands under it: there is nothing to ask, theirs stays
    const had = Object.assign({}, st.boxes), pair = function (k) { return k === PAIR[0] ? PAIR : [k]; };
    await adopt(now);
    if (!st.boxes) return null;
    const asks = plan.asks.filter(function (k) { return !st.locked[k]; }), picks = {};
    plan.asks.forEach(function (k) { picks[k] = "theirs"; });
    const o = sayOpts(), own = Object.assign(sayOpts(), { own: true }), mine = Object.assign({}, base, changes);
    const words = function (k, row, p) {
      if (k !== PAIR[0]) return sayValue(k, row[k], p);
      return [sayValue(k, row[k], p), row[PAIR[1]] ? sayValue(PAIR[1], row[PAIR[1]], p) : ""].filter(Boolean).join(" · ");
    };
    const lines = asks.map(function (k) { return { field: k, label: LABELS[k] || k, theirs: words(k, now, o), mine: words(k, mine, own) }; });
    const other = plan.others.filter(function (k) { return LABELS[k]; }).map(function (k) { return LABELS[k].toLowerCase(); });
    const side = lines.length ? await form.choose(lines, whoSaved(now), other) : {};
    if (!side || !st.boxes) return side ? Object.assign(picks, side) : null;
    Object.assign(picks, side);
    const is = boxesOf(now);
    asks.forEach(function (k) {
      pair(k).forEach(function (x) {
        const mine = picks[k] === "mine";
        st.boxes[x] = mine ? had[x] : is[x];
        if (mine) st.touched[x] = true; else delete st.touched[x];
        drawBox(x, now);
      });
    });
    rebase(now, now);
    asks.forEach(function (k) { theirsUnder(k, now); });
    const goes = piece();
    if (goes) goesAs(key, goes);
    form.frame.still(true);                               // (it goes on: the boxes rest still)
    return picks;
  }
  async function del() {
    const ok = await removeTask({ me: env.me, toast: env.toast, errorText: env.errorText, gone: function () {}, changed: function (row) { if (row) adopt(row); else again(); } },
      { id: t.id, version: st.now ? st.now.version : t.version, title: st.now ? env.words("task")(st.now.title) : t.title });
    if (!ok) return;
    drop(key);
    form.dirty(false);
    st.gone = false;
    await form.close(true);
    env.gone(id, true);
  }
  function closed() {
    st.stops.forEach(function (f) { try { f(); } catch (e) { /* */ } });
    st.stops = [];
    if (env.back) env.back();
    if (st.gone) env.gone(id);                            // (the page shows what was typed)
    else if (Object.keys(st.lost).length) judge(env.me, { only: lostKey });
    st.boxes = null;
  }
  return form;
}
