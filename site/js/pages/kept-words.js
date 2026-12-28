/* Words a person typed, kept on this device until the database has them (DCR Desktop 2 docs/PORTAL-PARITY.md §6.3, §6.5):
   a note of Activity, an update of a task, a new task, a change of a task. The one module that reads, writes, sends and
   ends them; the pages draw what it says. The rules, and how a piece ends, are the machine in map/sent-words.js; the
   names are in js/kept.js, which also says when they go.

   What is kept is JSON with its words in t, never an amount box: none of these forms has one. Nothing is written for a
   person who is not signed in on this device any more (kept.js ours): what signing out removed never comes back from a
   page that is still open. A browser that keeps nothing keeps them as long as the page is open (unkept says so).

   * type(key, box) after every letter; paint(key, me, textarea, line) draws a box and, beside it, the piece that is on its
     way, from what is kept; onKept(fn): something kept has changed, here or in another window of this browser, or a look
     has found out how a piece ended (fn(key, news));
   * send(key, me, o): the box goes. A piece from before that had no answer goes first: it is looked for, and sent once
     more only if it is not there. again(key, me, o): that alone, "Try again" beside it. settle(key, me): the look
     alone, nobody pressed anything: what is not there comes back to the box. No look waits longer than LOOK_MS, and a
     piece nobody knows about is looked for again by itself: every so often while somebody can see the page, and at once
     when the connection is back or the page is looked at again;
   * judge(me, o): after a good read of a list and when a page opens, of everything kept: may this person still send this
     there, now? What may not is shown, all of it in one box, to copy, and leaves the device when the box was closed
     with its button or the words were copied: nothing else closes it, and a page that goes while it is open shows it again;
   * tickedHere(id, on): a task was ticked off here and Undo is offered: what is typed for it after that waits until the
     list is opened again, whichever part of the page asks judge meanwhile;
   * lose(me, id, o): words of a change that can't go any more while the rest of it can (somebody saved an amount this
     person may not see into that box): a thing of their own from then on, that judge shows as soon as nothing is open;
   * keptText(v, me): its words as this person may read them now. Every box and list takes them from there;
   * written(go, look): one write whose answer may be lost, for what is not typed (a usual step of Activity);
   * noteOnce(me, pid, text, o): a note from a box that keeps nothing on the device yet: never written twice;
   * showWords(o): words that can't go, in a box with Copy. */

import { D, can, esc, seesPrices, store, toast } from "./shell.js";
import { copyWords } from "./menu.js";
import { unanswered, sayWhenSlow, giveUp } from "./patience.js";
import { fill } from "./rows.js";
import * as tasksRepo from "../repo/tasks.js";
import * as activityRepo from "../repo/activity.js";
import { keptBy, ours } from "../kept.js";
import * as M from "../map/sent-words.js";
import { canCreate, canEditTask, canWork, cleanNote, clientKey, toTask } from "../map/tasks.js";
import { boxesOf, columnOf } from "../map/task-edit.js";
import { shortWords } from "../map/activity-view.js";
import { shownWords, wordsAsTyped } from "../map/shown-words.js";

/** Older than this: nobody waits for it any more. */
const DAYS = 30;

export const NOTE = "dcr2:noteDraft:", NEW_TASK = "dcr2:newTask:", TASK_EDIT = "dcr2:taskEdit:", UPDATE = "dcr2:taskDraft:", TASK_LOST = "dcr2:taskLost:";
const mask = function (me, source) { return shownWords(source, seesPrices(me)); };
const sameId = function (a, b) { return String(a) === String(b); };

/* what each kind is: has: what its box holds besides words; go: how it is sent (a change is asked about: its sheet sends
   it); look: the row it became, null: it is not there, undefined: this person can't see whether it is */
const KINDS = {
  [NOTE]: { what: "A note for Activity", may: function (me) { return can(me, "activity"); }, has: ["todo"],
    go: function (s, of, me) { return activityRepo.addNote(of, s.t, { todo: s.todo, mask: mask(me, "activity") }); },
    look: function (s, of, me) { return activityRepo.findNote(of, s.t, { me: me.id, after: s.after, since: new Date(Number(s.since) - 600000), mask: mask(me, "activity") }); } },
  [UPDATE]: { what: "An update of a task", your: "Your update of ", may: canCreate, has: [],
    go: function (s, of) { return tasksRepo.addNote({ id: of }, s.t, s.id); },
    look: async function (s, of, me) {
      const got = await Promise.all([tasksRepo.row(of), s.closing ? tasksRepo.updatesOf(of) : tasksRepo.sentUpdate(of, s.id)]);
      const is = s.closing ? got[1].some(function (n) { return sameId(n.on_behalf_of || n.created_by, me.id) && Number(n.id) > Number(s.after || 0) && cleanNote(n.text) === cleanNote(s.t); }) : got[1];
      return is ? got[0] || { id: of } : got[0] ? null : undefined;
    } },
  [NEW_TASK]: { what: "A new task", may: canCreate, has: ["f"],
    go: function (s, of, me) { return tasksRepo.create(s.form, me); },
    look: function (s, of, me) { return tasksRepo.findCreated(s.form, me, s); },
    found: function (row, s, me) { tasksRepo.announce(row.assigned_to, me); } },
  [TASK_EDIT]: { what: "A change of a task", your: "Your change of ", ends: "saved", may: canCreate, has: ["boxes", "base", "v", "pr"],
    look: async function (s, of) { const row = await tasksRepo.row(of); return !row ? undefined : allIn(s, row) ? row : null; },
    found: function (row, s, me) { if (s.boxes.assigned_to) tasksRepo.announce(row.assigned_to, me); } },
  // (never: it is not sent, only shown)
  [TASK_LOST]: { what: "What you wrote in a task", your: "What you wrote in ", ends: "saved", may: function () { return true; }, has: [],
    never: "Somebody else saved an amount there that your account does not show, so theirs stays." },
};
/** The row holds every box of a change. */
function allIn(s, row) {
  const is = boxesOf(row), names = Object.keys(s.boxes || {});
  return names.length > 0 && names.every(function (k) { return columnOf(k, s.boxes[k]) === columnOf(k, is[k]); });
}
const nameOf = function (key) { return Object.keys(KINDS).find(function (n) { return String(key).indexOf(n) === 0; }) || ""; };
/** Whose it is and what it is about: the two parts behind its name. */
function partsOf(key) {
  const name = nameOf(key), rest = String(key).slice(name.length), i = rest.indexOf(":");
  return { kind: KINDS[name], name: name, who: rest.slice(0, i), of: rest.slice(i + 1) };
}
export function keyOf(name, me, of) { return name + me.id + ":" + of; }

/* ── on the device ──────────────────────────────────────────────────── */
const unwritten = new Map();                       // what this browser did not keep, as long as the page is open
const ears = new Set();
export function onKept(fn) { ears.add(fn); return function () { ears.delete(fn); }; }
function tell(key, news) { Array.from(ears).forEach(function (f) { f(key, news); }); }
if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("storage", function (e) { if (e.key && nameOf(e.key)) tell(e.key); });
}

/** One kept thing, or null. */
export function kept(key) {
  if (unwritten.has(key)) return unwritten.get(key);
  try {
    const v = JSON.parse(store.get(key, "") || "null");
    return v && Date.now() - Number(v.at || 0) < DAYS * 86400000 && (String(v.t || "").trim() || v.sent || v.key) ? M.fromBefore(v) : null;
  } catch (e) { return null; }
}
function put(key, v) {
  const now = v && Object.assign({}, v, { at: Date.now() }), text = v ? JSON.stringify(now) : null, out = !ours(partsOf(key).who);
  if (!v || !out) store.set(key, text);
  if (v && (out || store.get(key, "") !== text)) unwritten.set(key, now); else unwritten.delete(key);
  tell(key);
}
function change(key, fn) {
  const v = kept(key), now = fn(v);
  if (now === v) return false;
  put(key, now);
  return true;
}
export function drop(key) { put(key, null); }
/** o: { text: what can't go, title: the task's name as this person may see it, p: its project }. */
export function lose(me, id, o) {
  const key = keyOf(TASK_LOST, me, id), was = String((kept(key) || {}).t || "");
  if (was.indexOf(o.text) === -1) put(key, { t: [was, o.text].filter(Boolean).join("\n"), n: o.title, p: o.p });
}
/** Words that go with the page: this browser does not keep them. (After signing out nothing is asked about.) */
export function unkept(key) { return unwritten.has(key) && ours(partsOf(key).who); }

const ticked = new Set();                          // tasks ticked off here, with Undo beside them
/** on: ticked off; else it is open again. No id: the list is opened again, nothing waits for an Undo. */
export function tickedHere(id, on) { if (id === undefined) ticked.clear(); else if (on) ticked.add(String(id)); else ticked.delete(String(id)); }

const shown = new Map();                           // key -> the words this window's box had last
/** What stands in the box now: { t, p, … }. Did another window of this browser type into it meanwhile, both stay. (A form
    has its boxes: there the window that is typed in has it, the other one still shows its own.) */
export function type(key, box) {
  const v = kept(key), was = String((v && v.t) || ""), mine = shown.get(key);
  const t = was && !box.f && !box.boxes && mine !== undefined && mine !== was && box.t.indexOf(was) === -1 ? was + "\n" + box.t : box.t;
  shown.set(key, t);
  change(key, function (now) { return M.typed(now, Object.assign({}, box, { t: t })); });
}
/** ta: the box; line: the place beside it for the piece that is on its way. Words that come back stand above what the
    person is writing: the cursor stays where it was in it. */
export function paint(key, me, ta, line) {
  const v = kept(key), t = v ? keptText(v, me) : "";
  shown.set(key, t);
  if (ta && ta.value !== t) {
    const was = ta.value, by = document.activeElement === ta && t.endsWith(was) ? t.length - was.length : 0;
    const at = [ta.selectionStart, ta.selectionEnd, ta.scrollTop, ta.scrollHeight];
    ta.value = t;
    if (by) {
      try { ta.setSelectionRange(at[0] + by, at[1] + by); ta.scrollTop = at[2] + ta.scrollHeight - at[3]; } catch (e) { /* a box without a cursor */ }
    }
  }
  fill(line, sentHtml(key, me), ta);
}
/** The piece that is out, with its clock. "Try again" is the page's to hear: [data-again-for] holds the key. While what it
    asked for is on its way it rests, and keeps the keyboard. */
export function sentHtml(key, me) {
  const s = (kept(key) || {}).sent, here = flying.has(key);
  if (!s) return "";
  return '<div class="kw-sent"><span class="kw-clock" aria-hidden="true">🕓</span><div class="kw-what"><div class="kw-words">' + esc(keptText(s, me)) + '</div><div class="kw-how">' +
    (here ? "On its way…" : M.isOver({ sent: s }, Date.now()) ? "No answer came: it may be saved." : "Sent; not answered yet.") + "</div></div>" +
    (here && !tapped.has(key) ? "" : '<button type="button" class="kw-again" data-again-for="' + esc(key) + '"' + (here ? ' aria-disabled="true"' : "") + ">Try again</button>") + "</div>";
}

/* ── what waits where ───────────────────────────────────────────────── */
/** Everything this person keeps here: [{ key, name, of, v }]. */
function all(me) {
  const keys = keptBy(me.id).map(function (x) { return x.key; }).concat(Array.from(unwritten.keys()));
  return Array.from(new Set(keys)).map(function (key) { const p = partsOf(key); return { key: key, name: p.name, of: p.of, v: p.kind && sameId(p.who, me.id) ? kept(key) : null }; }).filter(function (x) { return x.v; });
}
const projectOf = function (x) { return x.name === NOTE || x.name === NEW_TASK ? x.of.split(":")[0] : String((x.v.p !== undefined ? x.v : x.v.sent || {}).p); };
/** Does something wait in this section of a project (its button wears the dot)? */
export function waitsIn(section, me, pid) {
  return all(me).some(function (x) { return (x.name === NOTE ? "activity" : "tasks") === section && projectOf(x) === String(pid); });
}
/** The new tasks of a project (0: of no project's page) that wait: [{ key, title, sent }]; sent: that piece is out. */
export function newTasks(me, pid) {
  const title = function (b) { return String((b.f && b.f.tkName) || "").trim() || "no name yet"; };
  return all(me).filter(function (x) { return x.name === NEW_TASK && projectOf(x) === String(pid || 0); })
    .map(function (x) { return { key: x.key, title: title(x.v.sent || x.v), sent: !!x.v.sent }; });
}
/** The key of one more new task there. */
export function newTaskKey(me, pid) {
  const first = keyOf(NEW_TASK, me, pid || 0);
  return kept(first) ? first + ":" + clientKey() : first;
}

/* ── on its way ─────────────────────────────────────────────────────── */
const flying = new Set();                          // sent, or looked for before it is sent again, from this window
const tapped = new Set();                          // of these: "Try again" was pressed
export function onItsWay(key) { return flying.has(key); }

/** One look: without an answer it ends too. */
export function inTime(look) { return giveUp(look, M.LOOK_MS); }
/** -> { row, looked }; it fails with the database's own no, with err.not (it is not there) or err.maybe (nobody knows). */
export async function written(go, look) {
  try { return { row: await go(), looked: false }; }
  catch (e) {
    if (!unanswered(e)) throw e;
    let row;
    try { row = await inTime(look()); } catch (x) { row = undefined; }
    if (row) return { row: row, looked: true };
    throw Object.assign(new Error(row === null ? "It was not saved: try again." : "It may have been saved: no answer came."), row === null ? { not: true } : { maybe: true });
  }
}
function lookFor(key, me, s) { const p = partsOf(key); return p.kind.look(s, p.of, me); }
function isIn(key, me, s, row, looked) {
  const did = change(key, function (v) { return M.cameIn(v, s.id); }), found = partsOf(key).kind.found;
  if (did && looked && found) found(row, s, me);
  return did;
}
/** Is it this piece, sent this one time, that is out? (It may have ended, or gone again, in another window.) */
function isOut(key, s) { const now = (kept(key) || {}).sent; return !!now && now.id === s.id && now.since === s.since; }
function isBack(key, me, s) {
  const p = partsOf(key), v = kept(key);
  if (!isOut(key, s)) return false;
  const r = M.cameBack(v, s.id, p.kind.has);
  put(key, r.v);
  if (r.apart) put(newTaskKey(me, p.of.split(":")[0]), r.apart);
  return true;
}
/** Is the piece there? -> "in", "back" (it is not, and its send is over), "wait" (it may still arrive), "maybe" (no
    answer), "cant" (this person can't see whether it is). */
async function find(key, me, s) {
  const over = M.isOver({ sent: s }, Date.now());
  let row;
  try { row = await inTime(lookFor(key, me, s)); } catch (e) { return { end: "maybe" }; }
  return row ? { end: "in", row: row, looked: true } : { end: !over ? "wait" : row === null ? "back" : "cant" };
}
const LATER = [15000, 30000, 60000];
const later = new Map();                           // key -> { n: the timer, me, of: which piece, times }
const unseen = function () { return typeof document !== "undefined" && document.hidden === true; };
/** A piece that is out and that nobody asks about is looked for by itself: when its minute is over (its page was killed, or
    another window sends it), and as long as no look says how it ended every so often, while somebody can see the page. */
function wake(key, me) {
  const s = (kept(key) || {}).sent, was = later.get(key), of = s && s.id + "/" + s.since, same = !!was && was.of === of;
  if (same && was.n) return;
  if (was) { clearTimeout(was.n); later.delete(key); }
  if (!s) return;
  const over = M.isOver({ sent: s }, Date.now()), times = same ? was.times : 0;
  const w = { me: me, of: of, times: times + (over ? 1 : 0), n: 0 };
  w.n = setTimeout(function () { w.n = 0; if (!unseen()) settle(key, me); },
    over ? LATER[Math.min(times, LATER.length - 1)] : Math.max(0, M.LIMIT_MS - Math.abs(Date.now() - Number(s.since))) + 500);
  if (w.n && typeof w.n.unref === "function") w.n.unref();
  later.set(key, w);
}
/** The connection is back, or somebody looks at the page again: at once. */
function lookNow() {
  if (!unseen()) Array.from(later).forEach(function (x) { clearTimeout(x[1].n); x[1].n = 0; settle(x[0], x[1].me); });
}
if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("online", lookNow);
if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", lookNow);

export async function settle(key, me) {
  const s = (kept(key) || {}).sent;
  if (!s) return "";
  if (flying.has(key)) return "wait";
  const r = await find(key, me, s);
  if (r.end === "in") { if (isIn(key, me, s, r.row, true)) tell(key, { end: "in", row: r.row, sent: s }); }
  else if (flying.has(key)) return "wait";
  else if (r.end === "back") { if (isBack(key, me, s)) tell(key, { end: "back", sent: s }); }
  if (r.end !== "cant") wake(key, me);              // (what this person can't see, they can't see in a minute either)
  return r.end;
}

async function deliver(key, me, s, o) {
  const p = partsOf(key), go = o.go || function () { return p.kind.go(s, p.of, me); };
  // (less of it may have gone in the end: goesAs)
  const piece = function () { const now = (kept(key) || {}).sent; return now && now.id === s.id ? now : s; };
  try {
    const r = await sayWhenSlow(written(go, function () { return lookFor(key, me, piece()); }), o.say || function () {});
    isIn(key, me, s, r.row, r.looked);
    return { end: "in", row: r.row, looked: r.looked, sent: s };
  } catch (e) {
    if (e.maybe) change(key, function (v) { return M.ended(v, s.id); }); else isBack(key, me, s);
    return { end: e.maybe ? "maybe" : e.not ? "back" : "no", err: e, sent: s };
  }
}
/** Somebody else's words stay in some boxes of the change that is on its way: this is what goes ({ t, boxes, base, v }). */
export function goesAs(key, piece) { const s = (kept(key) || {}).sent; if (s) change(key, function (v) { return M.goesAs(v, s.id, piece); }); }
async function fly(key, me, fn) {
  flying.add(key);
  tell(key);
  try { return await fn(); } finally { flying.delete(key); wake(key, me); tell(key); }
}
/** The piece that had no answer: looked for, and sent once more only if it is not there. */
async function once(key, me, o) {
  const s = kept(key).sent, r = await sayWhenSlow(find(key, me, s), o.say || function () {});
  if (r.end === "in") isIn(key, me, s, r.row, true);
  if (r.end !== "back") return Object.assign({ sent: s }, r);
  // another window of this browser was faster: it sends it now, or it knows how it ended
  if (!isOut(key, s)) return Object.assign({ sent: s }, (kept(key) || {}).sent ? { end: "wait" } : await find(key, me, s));
  if (s.closing || !partsOf(key).kind.go) { isBack(key, me, s); return { end: "back", sent: s }; }
  change(key, function (v) { return M.resent(v, s.id, Date.now()); });
  return deliver(key, me, kept(key).sent, { say: o.say });
}
/** "Try again" beside it: who listens (onKept) hears how it ended. */
export async function again(key, me, o) {
  if (flying.has(key) || !(kept(key) || {}).sent) return;
  tapped.add(key);
  tell(key, await fly(key, me, function () { return once(key, me, o || {}).finally(function () { tapped.delete(key); }); }));
}
/**
 * What stands in the box goes. o: { how: what is needed to look for it, or a function that says it; go: another way to
 * send it; say(words): the answer takes long; next(): the piece from before is in, now the box goes; as: { t, closing }
 * and from: these words go instead of what stands in the box (a closing note), which held `from` when they were asked }.
 * -> { end, row, looked, sent, err }. end: "in" | "back" (it was not saved) | "no" (err: the database's own no; it is in
 * the box again) | "maybe" (no answer, and none to the look) | "wait" | "cant" | "busy" | "none" (the box is empty).
 */
export function send(key, me, o) {
  const p = o || {};
  if (flying.has(key)) return Promise.resolve({ end: "busy" });
  return fly(key, me, async function () {
    let first = null, from = p.from, rest = null;             // rest: what stays in the box when the words of `as` go
    if ((kept(key) || {}).sent) {
      // (the words of `as` are the person's own till it is their turn: they wait in the box)
      if (p.as) {
        const b = M.boxOf(kept(key));
        rest = b && b.t !== from ? b : null;
        from = rest ? rest.t + "\n" + p.as.t : p.as.t;
        change(key, function (v) { return M.typed(v, Object.assign({}, b, { t: from, p: p.as.p })); });
      }
      first = await once(key, me, p);
      if (first.end !== "in" || (!p.as && !M.boxOf(kept(key)))) return first;
      if ((kept(key) || {}).sent) return { end: "wait", sent: kept(key).sent };        // (another window's, meanwhile)
      if (p.next) p.next(first);
    }
    const box = p.as ? p.as : M.boxOf(kept(key));
    if (!box) return first || { end: "none" };
    const s = Object.assign({}, box, typeof p.how === "function" ? p.how() : p.how, { id: M.idFor(box, clientKey()), since: Date.now() });
    delete s.again;
    delete s.at;
    change(key, function (v) { const now = M.boxOf(v); return M.pressed(v, s, !p.as || !now ? null : now.t === from ? rest : now); });
    return deliver(key, me, s, p);
  });
}

/** A note from a box that does not keep its words on this device yet (the Board's panel, an item of the Progress Chart):
    what had no answer is looked for before the same words go again, and while they are out nobody sends them a second
    time: who asks meanwhile gets the first one's answer. o: { after: the newest line of the project the page knows, or
    nothing; say(words): the answer takes long }. -> as written(). */
export function noteOnce(me, pid, text, o) {
  const name = pid + "\n" + cleanNote(text);
  if (!out.has(name)) out.set(name, oneNote(name, me, pid, text, o || {}).finally(function () { out.delete(name); }));
  return out.get(name);
}
async function oneNote(name, me, pid, text, p) {
  const before = unsure.get(name);
  const how = before || { me: me.id, after: p.after, since: new Date(Date.now() - 120000) };           // (a device's clock may be this much ahead)
  const look = function () { return activityRepo.findNote(pid, text, how); }, go = function () { return activityRepo.addNote(pid, text); };
  try {
    const r = await sayWhenSlow(written(before ? async function () { return await inTime(look()) || go(); } : go, look), p.say || function () {});
    unsure.delete(name);
    return r;
  } catch (e) { if (e.maybe) unsure.set(name, how); else unsure.delete(name); throw e; }
}
const out = new Map();                             // the note that is on its way -> its answer
const unsure = new Map();                          // the note that may have been saved -> how it is looked for

/* ── what can't go any more ─────────────────────────────────────────── */
let showing = Promise.resolve();
/** Nobody's question is drawn over: this page has one box for them all. */
async function boxFree() {
  while (typeof document !== "undefined" && document.querySelector && document.querySelector(".dcr-mo.open")) await new Promise(function (r) { setTimeout(r, 200); });
}
/** o: { title, message, words: [{ what, text }], close }. Shown in a box, with Copy; one box after the other. It is the
    last place these words are in: only its two buttons close it, and Copy only when the words were copied. Resolves then:
    true when they were; null: this page has no such box, nobody saw them. */
export function showWords(o) {
  const r = showing.then(boxFree).then(function () { return showBox(o); });
  showing = r.catch(function () { /* the next one comes all the same */ });
  return r;
}
async function showBox(o) {
  const words = (o.words || []).filter(function (w) { return w && String(w.text || "").trim(); }).map(function (w) { return w.what + ":\n" + w.text; }).join("\n\n");
  const modal = D().modal;
  if (!words) return false;
  if (typeof modal !== "function") return null;
  const copied = await modal({ title: o.title, message: o.message, fields: [{ name: "words", type: "textarea", rows: 8, label: "Your words", value: words }],
    okText: "Copy the words", cancelText: o.close || "Close", stay: true,
    validate: async function (v) {
      if (await copyWords(String(v.words).trim() ? v.words : words)) return "";
      const box = document.querySelector("#dcrModalHost textarea");
      if (box) { box.focus(); box.select(); }
      return "This browser did not let the page copy. The words are marked: copy them yourself, then close this.";
    } });
  if (copied) toast("Copied.", "info");
  return !!copied;
}

// The words of a kept change are lines, "Title: …", "Project: …": the last two name a project and an estimate line as the
// person read them. A line's words go by the wide rule everywhere outside the estimate (map/shown-words.js).
const OF_LINE = /^Estimate line: /;
const typedAs = function (l) { return OF_LINE.test(l) ? wordsAsTyped("line elsewhere", l, false) : wordsAsTyped("task", l, false); };
const without = function (t) { return String(t).split("\n").map(function (l) { return OF_LINE.test(l) ? shownWords("line elsewhere", false)(l) : shownWords("task", false)(l); }).join("\n"); };
/** What stands in a kept thing, for this person as they are now. Typed while they saw prices (pr), an amount in it may be
    the database's; an amount in the words of a person who never saw any is their own. */
export function keptText(v, me) { return v.pr && !seesPrices(me) ? without(v.t) : String(v.t || ""); }
/** Does a change hold an amount, in its words, in a box or in what the box held before? */
function priced(b) {
  if (!b || !b.pr) return false;
  if (!String(b.t || "").split("\n").every(typedAs)) return true;
  return [b.boxes, b.base].some(function (part) {
    return Object.keys(part || {}).some(function (k) { return typeof part[k] === "string" && !wordsAsTyped("task", part[k], false); });
  });
}
/** It holds an amount and this person sees none any more: it can't go from here, and stands in no box either. */
export function hidden(v, me) { return !!v && !seesPrices(me) && (priced(v) || priced(v.sent)); }
export function refused(err) { return !!err && (err.code === "42501" || Number(err.status) === 403); }

/** Why it can't go: null, or { say, tag, title }. rows: the tasks as they are now, by number; null: no answer. */
function why(x, me, rows, o) {
  if (o.project !== undefined) return { say: o.said };
  if (partsOf(x.key).kind.never) return { say: partsOf(x.key).kind.never, tag: "theirs stays", title: x.v.n || "" };
  if (o.no && o.no[x.key]) return Object.assign({}, ended(x, me, rows, o), { say: o.no[x.key] });
  if (!partsOf(x.key).kind.may(me)) return { say: "Your account may no longer send this." };
  if (hidden(x.v, me)) return { say: "It holds an amount, and your account does not show prices any more: it can't be saved from here." };
  return ended(x, me, rows, o);
}
/** Is the task over for this person? */
function ended(x, me, rows, o) {
  if ((x.name !== UPDATE && x.name !== TASK_EDIT) || !rows) return null;
  const row = rows.get(String(x.of)), t = row && toTask(row, { me: me.id }), title = row ? shortWords(mask(me, "task")(row.title)) : o.titleOf ? o.titleOf(x.of) : "";
  // (a change of a finished task still goes, on its project's page; one without a project is on no list once it is done)
  const tag = !row ? "it is not here any more" : (x.name === UPDATE ? !canWork(me, t) : !canEditTask(me, t)) ? "it is with somebody else now"
    : t.done && (x.name === UPDATE || t.projectId === null) ? (sameId(t.completedBy, me.id) ? "you completed it" : "somebody completed it") : "";
  return tag ? { say: "The task can't take it any more.", tag: tag, title: title } : null;
}
const claimed = new Set();                         // it stands in a box that is open
/**
 * o (all of it may be left out): no: { key: why } for what the database refused just now; project: this project is not
 * there any more (said: in words; typed: what else was typed there, [{ what, text }]); titleOf(id): a task's name, for one
 * that can't be read any more; quiet: something is open over the page; only: this key alone (its form was just closed).
 * An update of a task that was ticked off here a moment ago, with Undo, waits (tickedHere). Resolves true when a box was
 * shown. Over a form that is open nothing is: what had no answer is looked for all the same.
 */
export async function judge(me, o) {
  const p = o || {}, gone = p.project !== undefined, sheet = document.querySelector("#pjSheet");
  const quiet = p.quiet || !gone && !p.no && ((sheet && !sheet.hidden) || document.querySelector("#tkOverlay"));
  const mine = all(me).filter(function (x) { return (!p.only || x.key === p.only) && !claimed.has(x.key) && !flying.has(x.key) && (!gone || projectOf(x) === String(p.project)) && (gone || (p.no && p.no[x.key]) || x.name !== UPDATE || !!x.v.sent || !ticked.has(x.of)); });
  const ids = mine.filter(function (x) { return x.name === UPDATE || x.name === TASK_EDIT; }).map(function (x) { return x.of; });
  const rows = ids.length ? await inTime(tasksRepo.rowsOf(ids)).catch(function () { return null; }) : new Map();
  const lost = [];
  await Promise.all(mine.map(async function (x) {
    const row = rows && rows.get(String(x.of));
    if (row && row.project_id && projectOf(x) !== String(row.project_id)) change(x.key, function (v) { return Object.assign({}, v, { p: Number(row.project_id) }); });       // (it moved)
    // (of a project that can't be read nobody can see what is in it)
    const r = !x.v.sent ? "" : gone ? "cant" : await settle(x.key, me), v = kept(x.key), no = v && why({ key: x.key, name: x.name, of: x.of, v: v }, me, rows, p);
    if (!no || r === "wait" || flying.has(x.key)) return;
    if (v.sent && r === "maybe") return;                               // no answer: the next read asks again
    lost.push({ key: x.key, v: v, no: no, what: partsOf(x.key).kind });
  }));
  if (quiet) return false;
  const now = lost.filter(function (l) { return !claimed.has(l.key) && !!kept(l.key); });
  const typedToo = (p.typed || []).filter(function (w) { return w && String(w.text || "").trim(); });
  if (!now.length && !typedToo.length) return false;
  now.forEach(function (l) { claimed.add(l.key); });
  const words = [];
  now.forEach(function (l) {
    const name = l.no.tag && l.what.your ? l.what.your + (l.no.title ? "“" + l.no.title + "”" : "a task") : l.what.what;
    const say = function (b, tag) { words.push({ what: name + (tag ? " (" + tag + ")" : ""), text: keptText(b, me) }); };
    if (l.v.sent) say(l.v.sent, (l.no.tag ? l.no.tag + "; " : "") + "it may have been saved");
    if (M.boxOf(l.v)) say(l.v, l.no.tag);
  });
  const maybe = now.length && !typedToo.length && now.every(function (l) { return l.v.sent && !M.boxOf(l.v); });
  const end = now.length && now.every(function (l) { return l.what.ends; }) ? "saved" : "sent", says = Array.from(new Set(now.map(function (l) { return l.no.say; })));
  try {
    const seen = await showWords(gone ? { title: "This project is no longer here", message: p.said + "\nWhat you typed and did not send is below: copy it if you still need it.", words: typedToo.concat(words), close: "Stay here" }
      : { title: now.every(function (l) { return l.what.never; }) ? "Not all of it was saved" : (maybe ? "This may not have been " : "This was not ") + end, message: says.join(" ") + " Copy it if you still need it: it is removed from this device when you close this.", words: words });
    if (seen === null) return false;
    now.forEach(function (l) { change(l.key, function (v) { return v && v.at === l.v.at ? null : v; }); });
  } finally { now.forEach(function (l) { claimed.delete(l.key); }); }
  return true;
}
