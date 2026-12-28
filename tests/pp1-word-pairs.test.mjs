// Words a person typed, whatever happens to them on the way (site/js/map/sent-words.js, site/js/pages/kept-words.js; DCR
// Desktop 2 docs/PORTAL-PARITY.md §6.3, §6.5). First the small machine alone, through every row of steps; then each kind of
// kept thing, over the real modules and the demo database, through every pair of the things that happen to a piece that was
// sent: its answer comes late or never, more is typed, it is pressed again, somebody else changes the task, finishes it, deletes it, a right is
// taken away, the person signs out, a second window is open, the page is killed. After each: no words are lost, nothing is
// written twice, no amount is shown or kept for a person who does not see prices any more. Made-up words and amounts only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, door, place, store, clock, PID } from "./pp1-page-kit.mjs";
import * as M from "../site/js/map/sent-words.js";

/* ── the machine alone ─────────────────────────────────────────────── */
test("the machine: whatever happens in whatever order, a word stands in the box, or is on its way, or is in: in one place, never in none", () => {
  const NAMES = ["type", "press", "in", "no", "not there", "ended", "again", "again and there"];
  let seen = 0;
  const has = (b, w) => String((b && b.t) || "").split("\n").includes(w);
  function step(s, name) {
    const n = Object.assign({}, s, { typed: s.typed.slice(), inn: s.inn.slice() }), piece = s.v && s.v.sent;
    if (name === "type") { const w = "w" + (s.typed.length + 1), box = M.boxOf(s.v); n.typed.push(w); n.v = M.typed(s.v, { t: (box ? box.t + "\n" : "") + w }); return n; }
    if (name === "press") {
      const box = M.boxOf(s.v);
      if (!box) return null;
      const got = M.pressed(s.v, { t: box.t, id: M.idFor(box, "id" + s.n), since: s.n }, null);
      if (piece) { assert.equal(got, null, "one piece is out at a time"); return null; }
      n.n = s.n + 1; n.v = got;
      return n;
    }
    if (!piece) return null;
    if (name === "in" || name === "again and there") {
      if (name === "again and there" && !M.isOver(s.v, 0)) return null;
      n.v = M.cameIn(s.v, piece.id);
      n.inn.push(...piece.t.split("\n"));
      assert.deepEqual(M.cameIn(n.v, piece.id), n.v, "whoever hears it second changes nothing");
      return n;
    }
    if (name === "ended") { n.v = M.ended(s.v, piece.id); assert.ok(M.isOver(n.v, 0)); return n; }
    if (name === "again") { if (!M.isOver(s.v, 0)) return null; n.v = M.resent(s.v, piece.id, s.n + 1); assert.ok(!M.isOver(n.v, s.n + 1)); return n; }
    if (name === "not there" && !M.isOver(s.v, 0)) return null;           // (nobody may say so before its send is over)
    const back = M.cameBack(s.v, piece.id, []);
    n.v = back.v;
    assert.equal(back.apart, null);
    assert.ok(M.boxOf(n.v).t.startsWith(piece.t), "above what was typed since");
    return n;
  }
  function holds(s, way) {
    for (const w of s.typed) {
      const places = [has(M.boxOf(s.v), w), has(s.v && s.v.sent, w), s.inn.includes(w)].filter(Boolean).length;
      assert.equal(places, 1, w + " after " + way.join(", "));
    }
    assert.equal(new Set(s.inn).size, s.inn.length, "in once: " + way.join(", "));
  }
  (function walk(s, way) {
    holds(s, way);
    seen++;
    if (way.length === 9) return;
    for (const name of NAMES) { const n = step(s, name); if (n) walk(n, way.concat(name)); }
  })({ v: null, typed: [], inn: [], n: 1 }, []);
  assert.ok(seen > 5000, seen + " ways");
});
test("the machine: the same words go with the same id again; other words, and words typed on, with a new one", () => {
  const out = M.pressed(M.typed(null, { t: "Two walls" }), { t: "Two walls", id: "a", since: 1 }, null);
  const back = M.cameBack(out, "a", []).v;
  assert.equal(M.idFor(M.boxOf(back), "b"), "a");
  assert.equal(M.idFor(M.boxOf(M.typed(back, { t: "Two walls are up" })), "b"), "b");
  const more = M.cameBack(M.typed(out, { t: "and the roof" }), "a", []).v;
  assert.deepEqual([more.t, M.idFor(M.boxOf(more), "b")], ["Two walls\nand the roof", "b"]);
  // it came back, and was there after all (another window saw it): it goes, what was changed since stays
  assert.equal(M.cameIn(back, "a"), null);
  assert.equal(M.cameIn(M.typed(back, { t: "Two walls are up" }), "a").t, "Two walls are up");
});
test("the machine: a form is about one thing: what comes back does not mix with the next one; a change comes back over the boxes it had", () => {
  const f = M.cameBack({ t: "Order straps", f: { tkName: "Order straps" }, sent: { t: "Order hangers", f: { tkName: "Order hangers" }, id: "a", since: 1, over: true } }, "a", ["f"]);
  assert.deepEqual([f.v.f.tkName, f.v.sent, f.apart.f.tkName], ["Order straps", undefined, "Order hangers"]);
  const c = M.cameBack({ t: "", sent: { t: "Title: x", boxes: { title: "x" }, base: { title: "y" }, v: 4, p: 9, pr: true, id: "a", since: 1 } }, "a", ["boxes", "base", "v", "pr"]);
  assert.deepEqual([c.v.boxes, c.v.base, c.v.v, c.v.p, c.v.pr], [{ title: "x" }, { title: "y" }, 4, 9, true]);
});
test("the machine: an update as the version before this one kept it: what went stands beside the box, what was typed after it in it", () => {
  assert.deepEqual(M.fromBefore({ t: "Walls up.\nRoof next", key: "k", keyFor: "Walls up.", at: 5, p: 9 }), { at: 5, t: "Roof next", p: 9, sent: { t: "Walls up.", id: "k", since: 5, over: true, p: 9 } });
  assert.deepEqual(M.fromBefore({ t: "Walls", at: 5 }), { t: "Walls", at: 5 });
  const all = M.fromBefore({ t: "Two walls\nare up", key: "k", keyFor: "Two walls are up", at: 5 });
  assert.deepEqual([M.boxOf(all), all.sent.t], [null, "Two walls are up"]);
});

/* ── each kind, over the real modules ──────────────────────────────── */
const heard = [];                                                     // every window of this browser hears the others' writes
window.addEventListener = (what, fn) => { if (what === "storage") heard.push(fn); };
const setItem = localStorage.setItem, removeItem = localStorage.removeItem;
localStorage.setItem = (k, v) => { setItem(k, v); heard.forEach((f) => f({ key: k })); };
localStorage.removeItem = (k) => { removeItem(k); heard.forEach((f) => f({ key: k })); };
const repo = await import("../site/js/repo/tasks.js");
const { forgetAtSignOut } = await import("../site/js/kept.js");
const { toTask } = await import("../site/js/map/tasks.js");
const { can } = await import("../site/js/pages/shell.js");
let windows = 0;
const openWindow = () => import("../site/js/pages/kept-words.js?window=" + ++windows);

/** Whatever can happen without the network has happened. */
const quiet = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

const FIRST = "The north wall is framed", MORE = "The roof comes Tuesday", OTHER = "Written in the other window", PRICE = "$7,510.01", AMOUNT = /7,?510/;
const admin = (e) => e.rows.profiles.find((p) => p.role === "admin").id;
const byId = (id) => ({ filters: [{ col: "id", op: "eq", val: id }] });
/** What a kind is made of here: how it is typed and sent, and where its words are when they are in. */
const KINDS = {
  "a note": { name: "NOTE", of: () => PID, write: ["activity", "insert"], box: (t) => ({ t, p: PID }), how: (s) => ({ after: s.newest }), rows: (e) => e.rows.activity.filter((a) => !a.deleted_at).map((a) => a.text) },
  "an update": { name: "UPDATE", of: (s) => s.task.id, write: ["add_task_note", "rpc"], box: (t) => ({ t, p: PID }), how: () => ({}), rows: (e) => e.rows.task_notes.map((n) => n.text) },
  "a closing note": { name: "UPDATE", of: (s) => s.task.id, write: ["complete_task", "rpc"], box: (t) => ({ t, p: PID }), how: (s) => ({ after: s.newest }), rows: (e) => e.rows.task_notes.map((n) => n.text),
    first: (s) => ({ as: { t: FIRST, closing: true, p: PID }, from: FIRST, go: () => repo.complete(s.task, FIRST, s.me.id) }) },
  "a new task": { name: "NEW_TASK", of: () => PID, write: ["tasks", "insert"], box: (t) => ({ t, f: { tkName: t }, p: PID }), rows: (e) => e.rows.tasks.map((t) => t.title), form: true,
    how: (s, v) => ({ form: { title: (v.f || v.sent.f).tkName, priority: "normal", assignedTo: s.me.id, projectId: PID }, after: s.newest, seen: 0 }) },
  "a change": { name: "TASK_EDIT", of: (s) => s.task.id, write: ["tasks", "update"], rows: (e) => e.rows.tasks.map((t) => t.description || ""), rests: true, prices: true,
    box: (t, s) => ({ t: "Description: " + t + ", " + PRICE, boxes: { description: t + ", " + PRICE }, base: { description: s.task.description || "" }, v: s.task.version, p: PID, pr: true }), how: () => ({}),
    go: (s, v) => async () => { const now = weak.on && weak.on("tasks", "select") ? null : await repo.row(s.task.id).catch(() => null); return repo.update(s.task.id, (now || s.task).version, { description: (v.boxes || v.sent.boxes).description }, s.me); } },
};
/** One person at work: a window, a piece that is on its way behind a door. there: it reached the database already; blind:
    nothing the page asks is answered either: "down" (it hears that at once) or "silent" (nothing ever says so). */
async function start(kindName, there, blind) {
  const kind = KINDS[kindName], e = await database();
  store.clear();
  heard.length = 0;
  const s = await signIn(e, "manager_prices");
  place();
  const s2 = { kind, e, me: s.me, in: new Set(), typed: [FIRST], boxes: [], gone: "", out: false, newest: 0, live: true };
  const [task] = e.insert({ uid: admin(e) }, "tasks", { title: "Set beams " + PRICE, assigned_to: s.me.id, project_id: PID });
  s2.task = toTask(task, { me: s.me.id });
  s2.newest = Math.max(0, ...e.rows[kindName === "a note" ? "activity" : kindName === "a closing note" ? "task_notes" : "tasks"].map((r) => Number(r.id)));
  window.DCR2.modal = async (o) => { s2.boxes.push(o.title + "\n" + o.message + "\n" + o.fields[0].value); return null; };
  s2.w = await openWindow();
  s2.key = s2.w.keyOf(s2.w[kind.name], s.me, kind.of(s2));
  s2.w.type(s2.key, kind.box(FIRST, s2));
  s2.door = door();
  weak.on = (what, how) => (what === kind.write[0] && how === kind.write[1] ? (there ? { later: s2.door.later } : { first: s2.door.later }) : blind || undefined);
  s2.there = there;
  s2.sending = send(s2, s2.w, s2.key, kind.first && kind.first(s2));
  await quiet();
  look(s2);
  assert.equal(kind.rows(e).some((t) => t.includes(FIRST)), there, "it is " + (there ? "" : "not ") + "there yet");
  return s2;
}
function send(s, w, key, o) {
  const v = w.kept(key), go = s.kind.go && v ? { go: s.kind.go(s, v) } : {};
  return w.send(key, s.me, Object.assign({ how: v && (v.t || v.sent) ? s.kind.how(s, v) : {} }, go, o)).catch((err) => { throw err; });
}
const WORDS = [FIRST, MORE, OTHER];
/** What is in the database now: never one of them twice. */
function look(s) {
  const all = s.kind.rows(s.e);
  for (const w of WORDS) {
    const n = all.filter((t) => t.includes(w)).length;
    assert.ok(n <= 1, "written twice: " + w + " " + JSON.stringify(all.filter((t) => t.includes(w))));
    if (n) s.in.add(w);
  }
}
const mine = (s) => Array.from(store.entries()).filter(([k]) => /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/.test(k)).map(([, v]) => v).join("\n");
/** Types into a window: beside the piece that is out, or, where a form is about one thing, in the next one. */
function types(s, w, words) {
  if (s.kind.rests) return;                                           // (its boxes rest while it is on its way)
  const v = w.kept(s.key), key = s.kind.form && v ? w.newTaskKey(s.me, PID) : s.key, box = w.kept(key);
  s.typed.push(words);
  w.type(key, s.kind.box((box && box.t ? box.t + "\n" : "") + words, s));
}
const DO = {
  "its answer comes": async (s) => { s.door.open(); },
  "its answer is lost": async (s) => { s.door.open(s.there ? "lost" : "never"); },
  "more is typed": async (s) => { if (s.live) types(s, s.w, MORE); },
  "it is pressed again": async (s) => { if (s.live && !s.out) { s.again = (s.again || []).concat(send(s, s.w, s.key)); await quiet(); } },
  "somebody else changes it": async (s) => {
    if (s.kind.name === "NOTE") { s.e.insert({ uid: admin(s.e) }, "activity", { project_id: PID, kind: "note", text: "Lumber is here" }); return; }
    const t = rowOf(s);
    if (t) s.e.update({ uid: admin(s.e) }, "tasks", { priority: "urgent" }, byId(t.id));
  },
  "somebody else finishes it": async (s) => { const t = rowOf(s); if (t && t.status !== "done") s.e.rpc({ uid: admin(s.e) }, "complete_task", { p_id: t.id, p_version: t.version, p_note: null }); },
  "it is deleted": async (s) => {
    const t = rowOf(s);
    if (s.kind.name === "NOTE") { s.gone = "project"; Object.assign(s.e.rows.projects.find((p) => p.id === PID), { deleted_at: new Date().toISOString() }); } else if (t) s.e.delete({ uid: admin(s.e) }, "tasks", byId(t.id));
  },
  "a right is taken away": async (s) => {
    Object.assign(s.e.rows.profiles.find((p) => p.id === s.me.id), s.kind.prices ? { can_see_prices: false } : { can_see_prices: false, role: "viewer" });
    s.lost = true;
  },
  "the person signs out": async (s) => { s.out = true; forgetAtSignOut(); },
  "a second window": async (s) => {
    if (s.out) return;
    s.w2 = await openWindow();
    await s.w2.judge(await me(s));
    if (s.live) types(s, s.w2, OTHER);
  },
  "the page is killed": async (s) => { s.live = false; s.w = null; s.left = Array.from(store); },
};
/** The task it is about; a new one: itself, once it is there. */
function rowOf(s) { return s.e.rows.tasks.find((t) => (s.kind.form ? t.title.includes(FIRST) : t.id === s.task.id)); }
/** The person, as their account is now. */
async function me(s) { const p = s.e.rows.profiles.find((x) => x.id === s.me.id); return Object.assign({}, s.me, { role: p.role, can_see_prices: p.can_see_prices }); }

/** Everything that is still on its way ends, a minute goes by, the page is opened again; then the person sends what stands in the boxes. */
async function theEnd(s) {
  const killed = !s.live;
  s.door.open(s.there ? "lost" : "never");                              // (given up after a minute)
  await s.sending.catch(() => {});
  await Promise.all(s.again || []);
  await quiet();
  weak.on = null;
  if (killed && !s.out) { store.clear(); s.left.forEach(([k, v]) => setItem(k, v)); }      // a page that is killed hears nothing
  look(s);
  if (s.out) { assert.doesNotMatch(mine(s), /wall|roof|window/, "signed out: nothing comes back to the device"); return; }
  for (const [k, v] of Array.from(store)) {
    const x = /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/.test(k) ? JSON.parse(v) : null;
    if (x && x.sent) { x.sent.since -= 61000; setItem(k, JSON.stringify(x)); }
  }
  const w = await openWindow(), now = await me(s);
  const gone = s.gone ? { project: PID, said: "It was deleted." } : {};
  await w.judge(now, gone);
  look(s);
  // the page is open: what can't go any more was shown, and waits nowhere
  if (s.lost && s.kind.prices) assert.doesNotMatch(mine(s), AMOUNT, "an amount is kept");
  if (s.lost && !s.kind.prices) assert.equal(mine(s), "", "a right is gone and words wait");
  const t = s.kind.form ? null : s.e.rows.tasks.find((x) => x.id === s.task.id);
  if (s.gone || (!s.kind.form && s.kind.name !== "NOTE" && (!t || (s.kind.name === "UPDATE" && t.status === "done")))) assert.equal(mine(s), "", "the task is over and words wait for it");
  for (let i = 0; i < 4; i++) {
    const waits = Array.from(store.keys()).filter((k) => /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/.test(k));
    if (!waits.length) break;
    s.me = now;
    for (const k of waits) {
      const r = await send(s, w, k);
      if (r.err && (r.err.code === "42501" || r.err.complete)) await w.judge(now, { no: { [k]: "Refused." } });
      look(s);
    }
    await w.judge(now, gone);
  }
}
function check(s, way) {
  const shown = s.boxes.join("\n"), here = mine(s);
  if (!s.out) for (const t of s.typed) assert.ok(s.in.has(t) || shown.includes(t) || here.includes(t), "lost: " + t + " " + way + "\n" + JSON.stringify({ shown, here }));
  if (s.lost) {
    const after = s.boxes.slice(s.boxesBefore);
    assert.doesNotMatch(after.join("\n"), AMOUNT, "an amount is shown " + way);
    if (!s.out) assert.doesNotMatch(here, AMOUNT, "an amount is kept " + way);
  }
  // nobody is told that something was not sent when it is there
  for (const b of s.boxes) if (/^This was not sent/.test(b)) for (const t of s.typed) if (b.includes(t) && !b.includes("may have been saved")) assert.ok(!s.kind.rows(s.e).some((x) => x.includes(t)), "it is there: " + t + " " + way + "\n" + b);
}
const EVENTS = Object.keys(DO);
clock.short = (ms) => (ms === M.LOOK_MS ? 12 : ms > 2000 && ms <= 2500 ? 1 : ms);      // (a look that nothing answers is given up; so is the wait for the names)
for (const kindName of Object.keys(KINDS)) {
  test(kindName + ": every pair of what may happen to it on its way", { skip: !available }, async () => {
    const wrong = [];
    let n = 0;
    for (const [there, blind] of [[true, ""], [true, "down"], [false, ""], [true, "silent"], [false, "silent"]]) for (const one of EVENTS) for (const two of EVENTS) {
      if (one === two) continue;
      const way = "(" + (there ? "there already" : "not there yet") + (blind ? ", no look is answered: " + blind : "") + "; " + one + ", then " + two + ")";
      const s = await start(kindName, there, blind);
      try {
        for (const ev of [one, two]) {
          if (ev === "a right is taken away") s.boxesBefore = s.boxes.length;
          await DO[ev](s);
          await quiet();
          look(s);
        }
        await theEnd(s);
        check(s, way);
      } catch (err) { wrong.push(way + " " + err.message.split("\n").slice(0, 3).join(" | ")); }
      weak.on = null;
      clock.stop();                                                    // (the windows of this round are closed)
      n++;
    }
    assert.deepEqual(wrong, []);
    assert.equal(n, 5 * EVENTS.length * (EVENTS.length - 1));
  });
}
test("a right is gone, and nobody can look whether the note that went is there: nothing is said until a look is answered", { skip: !available }, async () => {
  for (const there of [true, false]) {
    const s = await start("a note", there, "down");
    assert.ok(can(s.me, "activity") && s.me.can_see_prices);
    s.door.open(there ? "lost" : "never");
    await s.sending;
    await DO["a right is taken away"](s);
    assert.equal(await s.w.judge(await me(s)), false);
    assert.deepEqual([s.boxes, /wall/.test(mine(s))], [[], true]);
    weak.on = null;
    assert.equal(await s.w.judge(await me(s)), !there);
    assert.equal(mine(s), "");
    assert.deepEqual(s.boxes.map((b) => b.split("\n")[0]), there ? [] : ["This was not sent"]);
  }
});
test("the person sees the piece that is on its way, with its clock, and “Try again” once nobody waits for it any more", { skip: !available }, async () => {
  const s = await start("an update", true, "down");
  assert.match(s.w.sentHtml(s.key, s.me), /The north wall is framed.*On its way/);
  assert.doesNotMatch(s.w.sentHtml(s.key, s.me), /<button/);
  s.door.open("lost");
  assert.equal((await s.sending).end, "maybe");
  assert.match(s.w.sentHtml(s.key, s.me), /No answer came: it may be saved\..*<button type="button" class="kw-again" data-again-for="dcr2:taskDraft:/);
  weak.on = null;
  const news = [];
  s.w.onKept((k, n) => { if (n) news.push([k === s.key, n.end]); });
  await s.w.again(s.key, s.me);
  assert.deepEqual([news, s.w.sentHtml(s.key, s.me), mine(s)], [[[true, "in"]], "", ""]);
});
