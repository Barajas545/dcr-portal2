/* What can be done to a task that is there already, besides an update and the tick (DCR Desktop 2 docs/PORTAL-PARITY.md
   §2.5 T4, T5): hand it over, change it (pages/task-edit.js), delete it. Used by the project page's Open tasks and by My
   Tasks. The database decides who may (map/tasks.js says the same, so nobody is offered what it would refuse).

   env: { me, words(source) -> the mask of those words, prices, live() -> js/live.js or null, back() (the page tells the
   others again what it shows), toast, errorText, changed(row) (the row as it is now, or null: read again), gone(id, mine)
   (mine: this person deleted it; else the page shows what was typed for it) }.

   sendUpdate(env, id, say) and finishTask(env, t, o): an update goes, and the tick that takes one along, the same on the
   project page, on My Tasks and on the map. What is kept of them, and how a send without an answer ends, is kept-words.js. */

import * as tasksRepo from "../repo/tasks.js";
import { nameBook } from "../repo/people.js";
import { assigneeChoices, canAssignAnyone, canEditTask, canDeleteTask, cleanNote, NOTE_MAX } from "../map/tasks.js";
import { assignRule } from "../map/task-edit.js";
import { shortWords } from "../map/activity-view.js";
import { saveVersioned } from "../map/merge.js";
import { confirmBox } from "./shell.js";
import { openMenu } from "./menu.js";
import { sayWhenSlow, unanswered } from "./patience.js";
import { UPDATE, keyOf, kept, drop, onItsWay, send, again, settle, inTime, judge, refused } from "./kept-words.js";

const named = function (t) { return "“" + shortWords(t.title) + "”"; };
const slow = function (env, p) { return sayWhenSlow(p, function (w) { env.toast(w, "info"); }); };
const missing = function (e) { return !!e && (e.code === "PT404" || e.status === 404); };
/** The task as it is now, after a write without an answer: its row; null: it is not there; undefined: nobody knows. */
const looked = function (t) { return inTime(tasksRepo.row(t.id)).catch(function () { return undefined; }); };
/** The row somebody else left: for saveVersioned (null: there is none any more; undefined: another failure). */
export function staleRow(e) { return e && e.code === "PT409" ? e.current || null : missing(e) ? null : undefined; }

/** The lines of a task's "⋯" that change it: "Change the task…", "Hand over…", and - last, in red - "Delete the task…".
    find: the list's own way back to its button (the menu that follows stands there). */
export function changeItems(env, t, from) {
  return [canEditTask(env.me, t) ? { label: "Change the task…", run: function () { change(env, t); } } : null,
    mayHandOver(env.me, t) ? { label: "Hand over…", run: function () { handOver(env, t, from); } } : null].filter(Boolean);
}
export function deleteItems(env, t) {
  return canDeleteTask(env.me, t) ? [{ label: "Delete the task…", danger: true, line: true, run: function () { removeTask(env, t); } }] : [];
}

/** The Change sheet: its code comes when it is asked for. */
export async function change(env, t) {
  let m;
  try { m = await slow(env, import("./task-edit.js")); }
  catch (e) { env.toast("The form did not come: the connection, or the Portal was updated meanwhile. Try again.", "error"); return null; }
  return m.openTaskEdit(env, t);
}

/** Editors give an open task to anybody; the others take back one they made, or take one they made that has no name. */
export function mayHandOver(me, t) {
  if (!t || t.done || !canEditTask(me, t)) return false;
  return canAssignAnyone(me) || others(me, t).length > 0;
}
/** For the people who only have their own tasks: what they may say (map/task-edit.js assignRule). */
function others(me, t) {
  const rule = assignRule(me, { assigned_to: t.assignedTo, created_by: t.createdByMe ? me.id : null });
  return [String(t.assignedTo || "") !== String(me.id) ? { id: me.id, label: t.assignedTo ? "Take it back" : "Take it: " + (me.name || "me") } : null,
    rule.nobody && t.assignedTo ? { id: null, label: "Leave it without a name" } : null].filter(Boolean);
}

export function handOver(env, t, from) {
  const pick = function (id, name) { give(env, t, id, name); };
  if (!canAssignAnyone(env.me)) {
    openMenu({ title: "Hand over " + named(t), from: from, items: others(env.me, t).map(function (x) { return { label: x.label, run: function () { pick(x.id, x.id ? env.me.name || "you" : ""); } }; }) });
    return;
  }
  let people = null, why = "Reading the people…", words = "";
  const items = function (w) {
    words = w || "";
    if (!people) return [{ label: why }];
    const has = words.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = function (n) { const l = n.toLowerCase(); return has.every(function (x) { return l.indexOf(x) !== -1; }); };
    return people.filter(function (p) { return hit(p.name); }).map(function (p) {
      const on = String(p.id) === String(t.assignedTo || "");
      return { label: p.name + (String(p.id) === String(env.me.id) ? " (you)" : ""), on: on, run: on ? function () {} : function () { pick(p.id, p.name); } };
    }).concat(!t.assignedTo || !hit("nobody yet") ? [] : [{ label: "Nobody yet", line: true, run: function () { pick(null, ""); } }]);
  };
  const menu = openMenu({ title: "Who does " + named(t) + "?", from: from, find: { placeholder: "Find a person…", items: items } });
  sayWhenSlow(tasksRepo.people(), function (w) { why = w; menu.show(items(words)); }).then(function (list) { people = assigneeChoices(env.me, list); }, function (e) { why = env.errorText(e); })
    .then(function () { menu.show(items(words)); });
}

async function give(env, t, id, name) {
  const done = function (row) {
    env.changed(row);
    env.toast(id ? named(t) + " is with " + (String(id) === String(env.me.id) ? "you" : name) + " now." : named(t) + " has no name on it now.", "ok");
  };
  try {
    const r = await slow(env, saveVersioned({
      base: { version: t.version, assigned_to: t.assignedTo || null }, changes: { assigned_to: id }, staleRow: staleRow,
      send: function (base, ch) { return tasksRepo.update(t.id, base.version, ch, env.me); },
      ask: async function (plan, base, now) {
        const nameOf = await nameBook(), has = now.assigned_to ? nameOf(now.assigned_to) || "somebody else" : "nobody";
        const by = (nameOf(now.updated_by) || "").split(/\s+/)[0] || "Someone else";
        return await confirmBox(by + " just gave " + named(t) + " to " + has + ".", { title: "Hand it over anyway?", okText: "Hand it over", cancelText: "Leave it" }) ? "mine" : null;
      },
    }));
    if (r.end === "saved") { done(r.row); return; }
    if (r.row) env.changed(r.row); else { env.gone(t.id); env.toast("This task is not there any more.", "error"); }
  } catch (e) {
    if (unanswered(e)) {
      const row = await looked(t);
      if (row && String(row.assigned_to || "") === String(id || "")) { tasksRepo.announce(id, env.me); done(row); return; }
      env.toast(row === undefined ? "No answer came: look at the task before you try again." : "It was not saved: try again.", "error");
    } else env.toast(env.errorText(e), "error");
    env.changed(null);
  }
}

/* ── an update, and the tick that takes one along ───────────────────── */
/** How the last send of an update ended, said in the line under its box: say(kind, text). What can't go any more is shown. */
export function updateEnded(env, id, r, say) {
  const key = keyOf(UPDATE, env.me, id), left = String((kept(key) || {}).t || "").trim();
  if (r.end === "in") { if (left) say("", "Your update is saved. What stands in the box now is not sent yet."); else say("ok", "Saved ✓"); }
  else if (r.end === "back") say("err", "It was not saved: try again. Your update is kept here.");
  else if (r.end === "wait") say("", "Your last update may still be on its way: one moment.");
  else if (r.end === "maybe" || r.end === "cant") say("err", "No signal: no answer came, so it may be saved. It is kept on this device and looked for by itself; it comes back to the box if it is not there.");
  else if (r.err) say("err", r.err.complete ? "The task is already complete, so your update was not added." : env.errorText(r.err) + " Your update is kept here.");
  const no = refused(r.err) ? "Your account may not add updates to this task." : r.err && r.err.complete ? "The task is already complete, so your update was not added." : "";
  if (no || r.end === "cant") judge(env.me, no ? { no: { [key]: no } } : {});
}
const LOOKING = "Looking whether your last update was saved…";
/** What stands in the box of an update goes. say(kind, text): the line under it. -> as kept-words.js send. */
export async function sendUpdate(env, id, say) {
  const key = keyOf(UPDATE, env.me, id), v = kept(key) || {}, text = cleanNote(v.t);
  if (onItsWay(key)) { say("", "Your last update is still being sent: one moment." + (text ? " This one is kept on this device." : "")); return { end: "busy" }; }
  if (!v.sent && !text) { say("err", "Write an update first."); return { end: "none" }; }
  if (text.length > NOTE_MAX) { say("err", "Keep it under 2,000 characters."); return { end: "none" }; }
  say("", v.sent ? LOOKING : "Sending…");
  const r = await send(key, env.me, { say: function (w) { say("", w); }, next: function () { say("", "Sending…"); } });
  updateEnded(env, id, r, say);
  return r;
}
/** "Try again" beside the update whose answer never came: its page hears how it ended (kept-words.js onKept). */
export function updateAgain(env, id, say) {
  say("", LOOKING);
  again(keyOf(UPDATE, env.me, id), env.me, { say: function (w) { say("", w); } });
}
/** Marks a task complete. o: { ask(words that wait in the update's box, waited) -> the closing note, "" (none: they are
    taken out), null (leave the task as it is), undefined (nobody was asked: they stay) or false (waited: an update from
    before was looked for first, and the person is somewhere else by now: no question comes up there, the task stays open);
    looks(on): that look is on its way: the button rests; now() -> the task as the list has it by then; busy(): it goes now;
    say(words): what happens, and when the answer takes long }.
    -> { end: "left" } or { end: "busy", say } or, as send says it, with note. */
export async function finishTask(env, t, o) {
  const key = keyOf(UPDATE, env.me, t.id);
  if (asked.has(key)) return asked.get(key) ? { end: "busy", say: STILL } : { end: "left" };      // (a second tap)
  asked.set(key, false);
  try { return await finish(env, t, o, key); } finally { asked.delete(key); }
}
const asked = new Map();                           // the update's key -> is it looked for (or is the person asked)?
export const STILL = "Still looking whether your last update was saved: one moment.";
async function finish(env, t, o, key) {
  const say = o.say || function () {}, waited = !onItsWay(key) && !!(kept(key) || {}).sent;
  const looks = function (on) { asked.set(key, on); if (o.looks) o.looks(on); };
  let was = onItsWay(key) ? "wait" : "";
  if (waited) {
    looks(true);
    say(LOOKING);
    try { was = await sayWhenSlow(settle(key, env.me), say); } finally { looks(false); }
  }
  if (was === "wait") return { end: "busy", say: "Your update of this task is still being sent: one moment." };
  if (was === "maybe") return { end: "busy", say: "No answer came to your last update of this task yet, so it may be there already. Try again in a moment." };
  const box = String((kept(key) || {}).t || ""), note = await o.ask(box.trim(), waited);
  if (note === null) return { end: "left" };
  if (note === false) return { end: "busy", say: named(t) + " is still open: mark it complete again when you are back at it." };
  const task = o.now && o.now() || t;
  if (o.busy) o.busy();
  if (!note) {
    try {
      const row = await sayWhenSlow(tasksRepo.complete(task, "", env.me.id), say);
      if (note === "" && box && (kept(key) || {}).t === box) drop(key);
      return { end: "in", row: row, note: "" };
    } catch (e) { return { end: unanswered(e) ? "maybe" : "no", err: e, note: "" }; }
  }
  const after = (task.notes || []).reduce(function (n, x) { return Math.max(n, Number(x.id) || 0); }, 0);
  return Object.assign({ note: note }, await send(key, env.me, { as: { t: note, closing: true, p: task.projectId || undefined }, from: box, how: { after: after }, say: say,
    go: function () { return tasksRepo.complete(task, note, env.me.id); } }));
}

/** Why a task is not complete, in words, after a send that did not go through; null: the database said no (r.err). */
export function notDone(r) {
  return r.end === "no" ? null : r.end === "back" ? "It was not saved: the task is still open. Try again."
    : "No answer came: the task may still be open. Look at it again when you have signal.";
}

/** Asked first, with the task's own words. Somebody else's change since it was read is said, and nothing is deleted.
    -> true when it is gone. */
export async function removeTask(env, t) {
  if (!await confirmBox(named(t) + " and its updates will be deleted. This can't be undone.", { title: "Delete this task?", okText: "Delete the task", danger: true, safe: true })) return false;
  const over = function () { env.gone(t.id, true); env.toast(named(t) + " was deleted.", "ok"); return true; };
  try { await slow(env, tasksRepo.remove(t)); return over(); }
  catch (e) {
    if (e && e.code === "PT409") {
      env.changed(e.current || null);
      env.toast("Someone changed this task a moment ago, so it was not deleted. Look at their change, then delete it again if it should still go.", "error");
      return false;
    }
    if (unanswered(e)) {
      const row = await looked(t);
      if (row === null) return over();
      env.toast(row === undefined ? "No answer came: look whether the task is still there before you try again." : "It was not deleted: try again.", "error");
    } else env.toast(env.errorText(e), "error");
    env.changed(null);
    return false;
  }
}
