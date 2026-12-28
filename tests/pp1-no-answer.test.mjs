// Nothing answers, and nothing ever says so (DCR Desktop 2 docs/PORTAL-PARITY.md §6.3-6.5): a look has a limit and comes
// again by itself, names hold nobody, a tap always gets a word; and what a clash, a hidden amount or a page that drew itself
// anew must not do to somebody's words and keyboard. Over the demo database; made-up people, words and amounts only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, door, place, $, $$, type, change, pick, modal, answer, until, settle, sleep, store, clock, PID } from "./pp1-page-kit.mjs";
const world = [];
window.addEventListener = (what, fn) => { world.push([what, fn]); };
const browser = (what) => world.filter((x) => x[0] === what).forEach((x) => x[1]({ type: what }));
const log = await import("../site/js/pages/project-log.js");
const tab = await import("../site/js/pages/project-tasks.js");
const form = await import("../site/js/pages/task-form.js");
const { change: openChange, finishTask, notDone } = await import("../site/js/pages/task-acts.js");
await import("../site/js/pages/task-edit.js");
const words = await import("../site/js/pages/kept-words.js");
const people = await import("../site/js/repo/people.js");
const tasksRepo = await import("../site/js/repo/tasks.js");
const activityRepo = await import("../site/js/repo/activity.js");
const { versioned } = await import("../site/js/repo/_db.js");
const { fill, wayBack } = await import("../site/js/pages/rows.js");
const { readFailed, readWell } = await import("../site/js/pages/patience.js");
const { LOOK_MS, LIMIT_MS } = await import("../site/js/map/sent-words.js");
const { toTask } = await import("../site/js/map/tasks.js");

const opts = { skip: !available };
const INSPECT = "Schedule the framing inspection", REVIEW = "Review the change order wording";
const row = (e, w) => e.rows.tasks.find((t) => t.title.includes(w));
const uid = (e, role) => e.rows.profiles.find((p) => p.role === role).id;
const byId = (id) => ({ filters: [{ col: "id", op: "eq", val: id }] });
const says = (sel) => { const n = $(sel); return n ? n.textContent.replace(/\s+/g, " ").trim() : ""; };
const card = (w) => { const c = $$("#tkList .pt-row").find((n) => n.textContent.includes(w)); assert.ok(c, w); return c; };
const sheet = () => { const n = $("#pjSheet"); return n && !n.hidden ? n : null; };
const act = (a) => $('#pjSheet [data-act="' + a + '"]').click();
const keptKeys = (re) => Array.from(store.keys()).filter((k) => (re || /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/).test(k));
const quick = (more) => { clock.short = (ms) => (ms === LOOK_MS ? 20 : more ? more(ms) : undefined); };
function clean() { clock.stop(); clock.short = null; weak.on = null; store.clear(); document.hidden = false; }
async function tasks(e, key, more) {
  const s = await signIn(e, key || "manager", more);
  s.ctx.newTask = (o) => form.openNewTask(Object.assign({ me: s.me, project: s.ctx.project, over: undefined }, o));
  await tab.render(s.ctx, place());
  await settle();
  return s;
}
async function changing(w) {
  card(w).querySelector("[data-dots]").click();
  pick("Change the task");
  await until(() => $("#teTitle"));
  await settle();
}
/** An update that went in; its answer never came, and none to the look. */
async function lostUpdate(e, s, w, text, look) {
  const id = row(e, w).id, key = words.keyOf(words.UPDATE, s.me, id);
  weak.on = (what) => (what === "add_task_note" ? "lost" : what === "task_notes" ? look || "silent" : undefined);
  words.type(key, { t: text, p: PID });
  const r = await words.send(key, s.me);
  return { id, key, r };
}

/* ── a look ────────────────────────────────────────────────────────── */
test("a look that nobody answers ends: “Try again” is there, the next one may go, and a step says that nobody knows", opts, async () => {
  const e = await database();
  clean();
  quick();
  const s = await signIn(e, "manager"), { id, key, r } = await lostUpdate(e, s, INSPECT, "Two walls are up");
  assert.deepEqual([r.end, words.onItsWay(key)], ["maybe", false]);
  assert.match(words.sentHtml(key, s.me), /No answer came: it may be saved\..*Try again<\/button>/);
  assert.equal(await words.settle(key, s.me), "maybe");
  const t = toTask(row(e, INSPECT), { me: s.me.id }), said = [];
  const end = await finishTask({ me: s.me, toast: () => {}, errorText: (x) => x.message }, t, { ask: () => assert.fail("asked"), say: (w) => said.push(w) });
  assert.deepEqual([end.end, /No answer came to your last update/.test(end.say), /^Looking whether/.test(said[0])], ["busy", true, true]);
  await assert.rejects(words.written(() => Promise.reject(Object.assign(new Error("Failed to fetch"), { status: 0 })), () => new Promise(() => {})), (x) => x.maybe === true);
  weak.on = null;
  await words.again(key, s.me);
  assert.deepEqual([keptKeys(), e.rows.task_notes.filter((n) => n.task_id === id && n.text === "Two walls are up").length], [[], 1]);
  clean();
});
test("… and the piece is looked for again by itself: every so often while somebody sees the page, at once when the connection is back or the page is looked at again", opts, async () => {
  const e = await database();
  clean();
  quick((ms) => (ms === 15000 ? 40 : undefined));
  const s = await signIn(e, "manager"), news = [], deaf = words.onKept((k, n) => { if (n) news.push(n.end); });
  await lostUpdate(e, s, INSPECT, "Two walls are up");
  weak.on = null;
  await until(() => news.length);
  assert.deepEqual([news, keptKeys()], [["in"], []], "nobody pressed anything");
  // nobody sees the page: nothing is asked until somebody does
  let looks = 0;
  document.hidden = true;
  await lostUpdate(e, s, INSPECT, "The roof is next");
  weak.on = (what) => { if (what === "task_notes") looks++; return undefined; };
  await sleep(120);
  assert.deepEqual([looks, keptKeys().length], [0, 1]);
  document.hidden = false;
  document._dispatch(document.body, { type: "visibilitychange" });
  await until(() => !keptKeys().length);
  // the connection is back
  clock.short = (ms) => (ms === LOOK_MS ? 20 : undefined);
  await lostUpdate(e, s, REVIEW, "Two lines are missing");
  weak.on = null;
  browser("online");
  await until(() => !keptKeys().length);
  deaf();
  clean();
});
test("a save that somebody else was faster with, and the row that is read then never comes: it ends too", opts, async () => {
  const e = await database();
  clean();
  quick();
  await signIn(e, "manager");
  const t = row(e, INSPECT);
  weak.on = (what, how) => (what === "tasks" && how === "select" ? "silent" : undefined);
  await assert.rejects(versioned("tasks", t.id, t.version + 5, { priority: "low" }), (x) => x.status === 0 && /no answer in time/.test(x.message));
  clean();
});

/* ── the names ─────────────────────────────────────────────────────── */
test("the names never come: Activity and Open tasks are there all the same, a note is saved at once, and the next request brings the names", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager");
  let asked = 0, came = 0;
  const deaf = people.onNames(() => { came++; });
  clock.short = (ms) => (ms > 2000 && ms <= people.WAIT_MS ? 60 : ms === 5000 ? 60 : undefined);
  weak.on = (what) => (what === "profiles" ? (++asked < 3 ? "silent" : undefined) : undefined);
  await log.render(s.ctx, place());
  assert.ok($$(".pj-log[data-log]").length > 3);
  const who = Array.from(new Set($$(".pj-log-user").map((n) => n.textContent)));
  assert.ok(who.includes("Someone") && who.includes(s.me.name), who.join(" / "));
  assert.equal($$(".pj-log").filter((n) => n.querySelector(".pj-log-user").textContent === "Automatic").every((n) => !e.rows.activity.find((a) => String(a.id) === n.getAttribute("data-log")).created_by), true, "only what the database wrote by itself");
  const line = await activityRepo.addNote(PID, "Lumber is here");
  assert.equal(line.logDescription, "Lumber is here");
  await tab.render(s.ctx, place());
  assert.ok($$("#tkList .pt-row").length > 2);
  await until(() => came === 1);
  await log.render(s.ctx, place());
  assert.ok(!$$(".pj-log-user").some((n) => n.textContent === "Someone"));
  assert.equal(asked, 3);
  deaf();
  clean();
});
test("no request for the names is ever answered: who asks for the people hears so in the end, and the next one asks anew", opts, async () => {
  const e = await database();
  clean();
  await signIn(e, "manager");
  clock.short = (ms) => (ms >= 2500 ? 5 : undefined);
  let asked = 0;
  weak.on = (what) => (what === "profiles" ? (asked++, "silent") : undefined);
  await assert.rejects(tasksRepo.people(), /no answer in time/);
  assert.equal(asked, 5);
  weak.on = null;
  assert.ok((await tasksRepo.people()).length > 2);
  clean();
});
test("New task without the names: “you” or “nobody yet” after a moment; the list comes in when it comes, and what was chosen stays", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager");
  const names = door();
  clock.short = (ms) => (ms === 2500 ? 20 : undefined);
  weak.on = (what) => (what === "profiles" ? { later: names.later } : undefined);
  place();
  form.openNewTask({ me: s.me, project: s.ctx.project });
  const options = () => $("#tkAssign").querySelectorAll("option").map((n) => n.textContent);
  await until(() => options().length > 1);
  assert.deepEqual(options(), ["Choose who it is for…", s.me.name + " (you)", "Nobody yet (unassigned)"]);
  type("#tkName", "Order straps");
  change("#tkAssign", "-");
  names.open();
  await until(() => options().length > 3);
  assert.equal($("#tkAssign").value, "-", "the choice stays");
  // … and whom a kept one was for is chosen again when the names are here, not lost by the next letter
  const other = e.rows.profiles.find((p) => p.role === "field" && p.active !== false).id;
  change("#tkAssign", other);
  $("#tkX").click();
  await until(modal);
  answer("Keep it for later");
  await until(() => !$("#tkOverlay"));
  people.clearPeople();
  const late = door();
  weak.on = (what) => (what === "profiles" ? { later: late.later } : undefined);
  form.openNewTask({ me: s.me, project: s.ctx.project });
  await until(() => options().length === 3);
  type("#tkName", "Order straps and nails");
  assert.equal(JSON.parse(store.get(keptKeys(/newTask/)[0])).f.tkAssign, other);
  late.open();
  await until(() => options().length > 3);
  assert.equal($("#tkAssign").value, other);
  $("#tkX").click();
  await until(modal);
  answer("Throw it away");
  await until(() => !$("#tkOverlay"));
  clean();
});
test("the Change sheet without the names: it opens, and the people come into its list", opts, async () => {
  const e = await database();
  clean();
  const s = await tasks(e), names = door();
  people.clearPeople();
  clock.short = (ms) => (ms > 2000 && ms <= 2500 ? 20 : undefined);
  weak.on = (what) => (what === "profiles" ? { later: names.later } : undefined);
  await changing(INSPECT);
  const n = () => $("#teWho").querySelectorAll("option").length, few = n();
  names.open();
  await until(() => n() > few);
  assert.equal($("#teWho").value, String(row(e, INSPECT).assigned_to || ""));
  act("close");
  await until(() => !sheet());
  void s;
  clean();
});

/* ── the Change sheet: amounts, and whose words stay ───────────────── */
test("prices gone while a change with an amount had no answer: it comes into no box, it is shown once without the amount, and leaves the device", opts, async () => {
  const e = await database();
  clean();
  let s = await tasks(e, "manager_prices");
  e.update({ uid: uid(e, "admin") }, "tasks", { title: "Buy beams $7,501.01 at the yard" }, byId(row(e, INSPECT).id));
  await tab.read(s.ctx);
  await settle();
  await changing("Buy beams");
  type("#teTitle", "Buy beams $7,501.01 at the yard, call first");
  weak.on = (what, how) => (what === "tasks" ? (how === "update" ? "down" : "silent") : undefined);
  quick();
  act("save");
  await until(() => /No answer came: it may be saved/.test(says("#esSheetErr")));
  $("#pjSheet").remove();
  Object.assign(e.rows.profiles.find((p) => p.id === s.me.id), { can_see_prices: false });
  weak.on = null;
  s = await signIn(e, "manager_prices");
  assert.equal(s.ctx.prices, false);
  place();
  const env = { me: s.me, words: s.ctx.words, prices: false, toast: s.ctx.toast, errorText: s.ctx.errorText, live: () => null, changed() {}, gone() {} };
  openChange(env, toTask(row(e, "Buy beams"), { me: s.me.id }));
  await until(modal);
  assert.equal(sheet(), null, "no box holds it");
  assert.match(modal().textContent, /your account does not show prices any more/);
  assert.match(modal().querySelector("textarea").value, /Buy beams \(amount hidden\) at the yard, call first/);
  assert.doesNotMatch(document.body.innerHTML, /7,501/);
  answer("Close");
  await until(() => !modal() && !keptKeys().length);
  // … and the sheet is itself again
  openChange(env, toTask(row(e, "Buy beams"), { me: s.me.id }));
  await until(() => $("#teTitle"));
  assert.deepEqual([$("#teTitle").disabled, /7,501/.test($("#pjSheet").innerHTML)], [true, false]);
  act("close");
  await until(() => !sheet());
  clean();
});
test("both changed the same words, and theirs hold an amount this person may not see: nobody is asked, theirs stay, the person's own are shown to copy", opts, async () => {
  const e = await database();
  clean();
  const s = await tasks(e, "manager"), id = row(e, INSPECT).id;
  await changing(INSPECT);
  type("#teDesc", "Ask the yard and call first");
  change("#tePri", "low");
  e.update({ uid: uid(e, "admin") }, "tasks", { description: "Agreed with the yard: $7,503.01 a day" }, byId(id));     // (at the very moment of the press)
  act("save");
  await until(modal);
  assert.equal($(".es-choose"), null);
  assert.deepEqual([row(e, INSPECT).description, row(e, INSPECT).priority], ["Agreed with the yard: $7,503.01 a day", "low"]);
  assert.match(modal().textContent, /Not all of it was saved/);
  assert.match(modal().querySelector("textarea").value, /Ask the yard and call first/);
  assert.doesNotMatch(document.body.innerHTML, /7,503/);
  answer("Close");
  await until(() => !modal() && !sheet());
  assert.deepEqual(keptKeys(), []);
  // … and it was the only thing they changed: theirs stays, the words are still shown
  await changing(REVIEW);
  type("#teDesc", "Two lines are missing");
  e.update({ uid: uid(e, "admin") }, "tasks", { description: "They want $7,504.01 for it" }, byId(row(e, REVIEW).id));
  act("save");
  await until(modal);
  assert.match(modal().querySelector("textarea").value, /Two lines are missing/);
  assert.match(s.said.map((x) => x.text).join("\n"), /Their version stays\. Nothing of yours was saved\./);
  assert.equal(row(e, REVIEW).description, "They want $7,504.01 for it");
  answer("Close");
  await until(() => !modal() && !sheet());
  clean();
});
test("a box locked by an amount is the person's again when the amount is gone", opts, async () => {
  const e = await database();
  clean();
  const s = await tasks(e, "manager"), id = row(e, INSPECT).id;
  const save = (ch) => { e.update({ uid: uid(e, "admin") }, "tasks", ch, byId(id)); s.live.tell("tasks", "UPDATE", id); };
  await changing(INSPECT);
  save({ description: "Crane $7,505.01 a day" });
  await until(() => $("#teDesc").disabled);
  assert.match($("#teDescSaid").parentNode.textContent, /It holds an amount/);
  save({ description: "Crane day is Tuesday" });
  await until(() => $("#teDesc").value === "Crane day is Tuesday");
  assert.deepEqual([$("#teDesc").disabled, $$("#pjSheet .te-lock").length], [false, 0]);
  act("close");
  await until(() => !sheet());
  clean();
});
test("“theirs” for one box, “mine” for another, and the answer is lost: what is looked for is what went; not there, only that comes back", opts, async () => {
  const e = await database();
  for (const there of [true, false]) {
    clean();
    const s = await tasks(e, "manager"), id = row(e, INSPECT).id, n = there ? "one" : "two";
    await changing(INSPECT);
    type("#teDesc", "My words " + n);
    type("#teCat", "Framing " + n);
    e.update({ uid: uid(e, "admin") }, "tasks", { description: "Their words " + n, category: "Site " + n }, byId(id));
    act("save");
    await until(() => $(".es-choose"));
    $('.es-pick[data-field="description"][data-side="theirs"]').click();
    $('.es-pick[data-field="category"][data-side="mine"]').click();
    weak.on = (what, how) => (what === "tasks" && how === "update" ? (there ? "lost" : "down") : undefined);
    $("[data-act=pickDone]").click();
    if (there) {
      await until(() => !sheet());
      assert.match(s.said.map((x) => x.text).join("\n"), /Task saved\./);
      assert.deepEqual([row(e, INSPECT).description, row(e, INSPECT).category, keptKeys()], ["Their words " + n, "Framing " + n, []]);
      continue;
    }
    await until(() => /It was not saved: try again/.test(says("#esSheetErr")));
    assert.deepEqual([$("#teDesc").value, $("#teCat").value], ["Their words " + n, "Framing " + n]);
    assert.deepEqual(Object.keys(JSON.parse(store.get(keptKeys()[0])).boxes), ["category"]);
    weak.on = null;
    act("save");
    await until(() => !sheet());
    assert.equal($(".es-choose"), null, "nobody is asked again");
    assert.deepEqual([row(e, INSPECT).description, row(e, INSPECT).category], ["Their words " + n, "Framing " + n]);
  }
  clean();
});

/* ── ticked off while an update is out ─────────────────────────────── */
test("ticked off while the last update had no answer: said at once, a second tap gets a word, and no question comes up over other words", opts, async () => {
  const e = await database();
  clean();
  const s = await tasks(e), id = row(e, INSPECT).id, tick = () => card(INSPECT).querySelector("[data-tk]");
  const tap = () => { const n = tick(); n.checked = !n.checked; document._dispatch(n, { type: "change" }); };
  await lostUpdate(e, s, INSPECT, "The city wants Friday", "down");
  words.type(words.keyOf(words.UPDATE, s.me, id), { t: "And the roof is next", p: PID });
  const look = door();
  weak.on = (what) => (what === "task_notes" ? { later: look.later } : undefined);
  tap();
  assert.match(s.said.at(-1).text, /^Looking whether your last update was saved/, "at once");
  assert.equal(tick().getAttribute("aria-disabled"), "true", "it rests");
  tap();
  assert.match(s.said.at(-1).text, /^Still looking whether your last update was saved/);
  // the person goes on, in another task's box
  if (!card(REVIEW).querySelector("[data-note]")) card(REVIEW).querySelector("[data-open]").click();
  type('[data-note="' + row(e, REVIEW).id + '"]', "Two lines").focus();
  look.open();
  await until(() => /is still open/.test(s.said.at(-1).text));
  assert.deepEqual([modal(), row(e, INSPECT).status !== "done", document.activeElement === $('[data-note="' + row(e, REVIEW).id + '"]')], [null, true, true]);
  weak.on = null;
  // … and at the task itself the question comes
  document.activeElement.blur();
  await settle();
  tap();
  await until(modal);
  assert.equal(modal().querySelector("textarea").value, "And the roof is next");
  answer("Cancel");
  await until(() => !modal());
  clean();
});
test("why a task is not complete: “not saved” only when that is known", () => {
  assert.equal(notDone({ end: "no" }), null);
  assert.match(notDone({ end: "back" }), /It was not saved: the task is still open/);
  for (const end of ["maybe", "wait", "cant"]) assert.match(notDone({ end }), /No answer came: the task may still be open/);
});
test("a closing note, and another window's update is still out: that one first, then the task is finished with its note; not there, the closing words wait in the box", opts, async () => {
  for (const there of [true, false]) {
    const e = await database();
    clean();
    const s = await signIn(e, "manager"), { id, key } = await lostUpdate(e, s, INSPECT, "The city wants Friday", "down"), t = toTask(row(e, INSPECT), { me: s.me.id });
    if (!there) e.rows.task_notes = e.rows.task_notes.filter((n) => n.text !== "The city wants Friday");
    weak.on = there ? null : (what) => (what === "add_task_note" ? "down" : undefined);
    let done = 0;
    const r = await words.send(key, s.me, { as: { t: "All framed", closing: true, p: PID }, from: "", how: { after: 0 }, go: () => { done++; return tasksRepo.complete(t, "All framed", s.me.id); } });
    const v = words.kept(key), text = e.rows.task_notes.filter((n) => n.task_id === id).map((n) => n.text);
    if (there) assert.deepEqual([r.end, done, row(e, INSPECT).status, v, text.filter((x) => x === "The city wants Friday").length, text.includes("All framed")], ["in", 1, "done", null, 1, true]);
    else assert.deepEqual([r.end, done, row(e, INSPECT).status !== "done", v.t], ["back", 0, true, "The city wants Friday\nAll framed"]);
  }
  clean();
});
test("another window settles the piece while this one looks for it: no error, and it is not sent twice", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager"), key = words.keyOf(words.NOTE, s.me, PID), look = door();
  weak.on = (what, how) => (what === "activity" && how === "insert" ? "down" : what === "activity" ? "down" : undefined);
  words.type(key, { t: "Lumber is here", p: PID });
  assert.equal((await words.send(key, s.me, { how: { after: 0 } })).end, "maybe");
  weak.on = (what, how) => (what === "activity" && how === "select" ? { later: look.later } : undefined);
  const sending = words.send(key, s.me, { how: { after: 0 } });
  await settle();
  const v = JSON.parse(store.get(key));                                   // the other one found that it is not there: it is in the box again
  store.set(key, JSON.stringify({ t: v.sent.t, p: PID, again: { id: v.sent.id, t: v.sent.t }, at: Date.now() }));
  look.open();
  const r = await sending;
  assert.deepEqual([r.end, words.kept(key).t, e.rows.activity.filter((a) => a.text === "Lumber is here").length], ["back", "Lumber is here", 0]);
  clean();
});

/* ── new tasks, and the notes of other pages ───────────────────────── */
test("two New task windows, both empty: each keeps its own words; “Keep it for later” keeps what stands in this one", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager"), other = await import("../site/js/pages/task-form.js?window=2");
  place();
  form.openNewTask({ me: s.me, project: s.ctx.project });
  other.openNewTask({ me: s.me, project: s.ctx.project });
  const names = $$("#tkName");
  assert.equal(names.length, 2);
  const letters = (n, t) => { n.value = t; document._dispatch(n, { type: "input" }); };
  letters(names[0], "Order straps");
  letters(names[1], "O");
  letters(names[1], "Order hangers");
  letters(names[0], "Order straps today");
  assert.deepEqual(words.newTasks(s.me, PID).map((w) => w.title).sort(), ["Order hangers", "Order straps today"]);
  // (what it kept went meanwhile: a browser that was cleaned)
  store.clear();
  $$("#tkX")[0].click();
  await until(modal);
  answer("Keep it for later");
  await until(() => $$("#tkOverlay").length === 1);
  assert.deepEqual(words.newTasks(s.me, PID).map((w) => w.title), ["Order straps today"]);
  $("#tkX").click();
  await until(modal);
  answer("Throw it away");
  await until(() => !$("#tkOverlay"));
  clean();
});
test("a note from the Board or the Progress Chart whose answer was lost: the next press looks first, and there is one", opts, async () => {
  const e = await database(), count = (t) => e.rows.activity.filter((a) => a.text === t).length;
  clean();
  quick();
  const s = await signIn(e, "manager");
  weak.on = (what, how) => (what === "activity" ? (how === "insert" ? "lost" : "silent") : undefined);
  await assert.rejects(words.noteOnce(s.me, PID, "Rebar inspection passed"), (x) => x.maybe === true);
  await assert.rejects(words.noteOnce(s.me, PID, "Rebar inspection passed"), (x) => x.maybe === true, "nobody knows yet: nothing is sent");
  weak.on = null;
  assert.equal((await words.noteOnce(s.me, PID, "Rebar inspection passed")).row.logDescription, "Rebar inspection passed");
  assert.equal(count("Rebar inspection passed"), 1);
  await words.noteOnce(s.me, PID, "Rebar inspection passed");
  assert.equal(count("Rebar inspection passed"), 2, "said a second time, after the first was known to be there");
  weak.on = (what, how) => (what === "activity" ? (how === "insert" ? "down" : "silent") : undefined);
  await assert.rejects(words.noteOnce(s.me, PID, "Trusses came"), (x) => x.maybe === true);
  weak.on = null;
  await words.noteOnce(s.me, PID, "Trusses came");
  assert.equal(count("Trusses came"), 1);
  clean();
});

/* ── the keyboard, and what is on the screen ───────────────────────── */
test("“Try again”: its button rests while the look is out and keeps the keyboard; words with an apostrophe are not drawn anew for nothing", opts, async () => {
  const e = await database();
  clean();
  const s = await tasks(e), t = row(e, INSPECT);
  card(INSPECT).querySelector("[data-open]").click();
  const { key } = await lostUpdate(e, s, INSPECT, "The crew's \"north\" wall is up", "down"), line = () => $("#tkSent" + t.id), button = () => line().querySelector("[data-again-for]");
  await tab.read(s.ctx);
  const was = button();
  words.paint(key, s.me, null, line());
  words.paint(key, s.me, null, line());
  const same = button();
  words.paint(key, s.me, null, line());
  assert.ok(same === button() && was, "the same words are the same button");
  const look = door();
  weak.on = (what) => (what === "task_notes" ? { later: look.later } : undefined);
  button().focus();
  button().click();
  await settle();
  assert.deepEqual([button().getAttribute("aria-disabled"), document.activeElement === button()], ["true", true]);
  look.open("lost");
  await until(() => !words.onItsWay(key));
  await settle();
  assert.deepEqual([button().getAttribute("aria-disabled"), document.activeElement === button()], [null, true]);
  const box = document.createElement("div");
  document.body.appendChild(box);
  fill(box, "<i>a</i>");
  const i = box.querySelector("i");
  fill(box, "<i>a</i>");
  assert.ok(i === box.querySelector("i"));
  fill(box, "");
  assert.equal(box.innerHTML, "");
  clean();
});
test("after a change is saved, and after a new task, the keyboard is on the button it came from, drawn anew or not", opts, async () => {
  const e = await database();
  clean();
  const s = await tasks(e);
  card(INSPECT).querySelector("[data-dots]").focus();
  await changing(INSPECT);
  change("#tePri", "low");
  act("save");
  await until(() => !sheet());
  await settle();
  const on = document.activeElement;
  assert.ok(on.isConnected && on.hasAttribute("data-dots") && on.closest(".pt-row").textContent.includes(INSPECT), on.outerHTML);
  $("#tkAddBtn").focus();
  $("#tkAddBtn").click();
  await until(() => $("#tkAssign").querySelectorAll("option").length > 3);
  type("#tkName", "Order straps");
  change("#tkAssign", s.me.id);
  $("#tkGo").click();
  await until(() => row(e, "Order straps"));
  await until(() => !$("#tkOverlay"));
  await settle();
  assert.ok(document.activeElement === $("#tkAddBtn"), document.activeElement.outerHTML);
  await tab.read(s.ctx);                                                  // (another count in the bar: the button is a new one)
  assert.ok(document.activeElement === $("#tkAddBtn"));
  const lost = document.createElement("button");
  document.body.appendChild(lost);
  const back = wayBack(lost);
  lost.remove();
  assert.equal(back(), null);
  clean();
});
test("a line that comes in over the list does not move what the person is at", () => {
  // (heights made up: the small document has none; tools/e2e-pp1.mjs looks at a real phone's)
  place();
  const pane = $("#here"), scroller = { scrollTop: 40 };
  pane.innerHTML = '<div id="list"><div data-stay id="box"></div></div>';
  document.scrollingElement = scroller;
  window.innerHeight = 700;
  const at = () => 600 + (pane.querySelector(".pj-slow") ? 141 : 0) - (scroller.scrollTop - 40);
  $("#box").getBoundingClientRect = () => ({ top: at(), bottom: at() + 50 });
  readFailed({ errorText: () => "No signal." }, pane, new Error("x"), null);
  assert.deepEqual([!!pane.querySelector(".pj-stale"), at()], [true, 600]);
  readWell(pane);
  assert.deepEqual([pane.querySelector(".pj-stale"), at()], [null, 600]);
  delete document.scrollingElement;
  window.innerHeight = 900;
});

/* ── the tick of a note, and what is typed after a tick ────────────── */
test("a note is ticked off and no answer ever comes: given up after a minute, the note is looked at once, and the box is the person's again", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "admin");
  await log.render(s.ctx, place());
  const id = $$("#lgList [data-tick]").find((n) => n.getAttribute("data-done") !== "1").getAttribute("data-tick");
  const box = () => $$("#lgList [data-tick]").find((n) => n.getAttribute("data-tick") === id), done = () => !!e.rows.activity.find((a) => String(a.id) === id).done_at;
  clock.short = (ms) => (ms === LIMIT_MS || ms === LOOK_MS ? 30 : undefined);
  // it never got there, and that can be seen
  weak.on = (what) => (what === "set_note_done" ? "silent" : undefined);
  box().click();
  await until(() => s.said.some((x) => x.text === "It was not saved: try again."));
  await until(() => box().getAttribute("aria-disabled") !== "true" && !/busy/.test(box().className));
  assert.equal(done(), false);
  // … nor can anybody look
  weak.on = () => "silent";
  box().click();
  await until(() => s.said.some((x) => /^No answer came: it may be saved\./.test(x.text)));
  await until(() => box().getAttribute("aria-disabled") !== "true");
  // it was done, only the answer was lost: it went through, with Undo
  weak.on = (what) => (what === "set_note_done" ? "lost" : undefined);
  await log.read(s.ctx);
  box().click();
  await until(() => /^Ticked off/.test(s.said.at(-1).text));
  assert.deepEqual([done(), s.said.at(-1).action.label], [true, "Undo"]);
  clean();
});
test("words typed after a tick wait for its Undo, whichever part of the page is read meanwhile", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager");
  document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
  await log.render(s.ctx, $("#a"));
  await tab.render(s.ctx, $("#b"));
  await settle();
  const t = row(e, INSPECT), box = '[data-note="' + t.id + '"]', d = door();
  if (!$(box)) card(INSPECT).querySelector("[data-open]").click();
  weak.on = (what) => (what === "complete_task" ? { later: d.later } : undefined);
  const cb = card(INSPECT).querySelector("[data-tk]");
  cb.checked = true;
  document._dispatch(cb, { type: "change" });
  await settle();
  type(box, "Call the inspector back on Monday");
  d.open();
  weak.on = null;
  await until(() => s.said.some((x) => x.action && x.action.label === "Undo"));
  await log.read(s.ctx);                                                    // (somebody else wrote a note)
  await sleep(40);
  assert.equal(modal(), null, "nothing is said to be lost while Undo is offered");
  s.said.filter((x) => x.action).pop().action.run();
  await until(() => row(e, INSPECT).status !== "done");
  await settle();
  if (!$(box)) card(INSPECT).querySelector("[data-open]").click();
  assert.equal($(box).value, "Call the inspector back on Monday");
  // the list is opened again after a tick: now it is shown
  const again = card(INSPECT).querySelector("[data-tk]");
  weak.on = null;
  again.checked = true;
  document._dispatch(again, { type: "change" });
  await until(modal);
  answer("Cancel");
  await until(() => !modal());
  e.update({ uid: uid(e, "admin") }, "tasks", { status: "done" }, byId(t.id));
  await tab.render(s.ctx, $("#b"));
  await until(modal);
  assert.match(modal().querySelector("textarea").value, /Call the inspector back on Monday/);
  answer("Close");
  await until(() => !modal());
  clean();
});
test("a to-do is ticked off while the list is being read again: that read is asked for once more, and the ticked one stays struck through", opts, async () => {
  const e = await database();
  clean();
  const admin = { uid: uid(e, "admin") };
  e.insert(admin, "activity", { project_id: PID, kind: "note", text: "Order the straps", todo: true });
  const s = await tasks(e), todo = () => $$("#tkList .pt-todo").find((n) => n.textContent.includes("Order the straps"));
  weak.on = () => "down";
  await tab.read(s.ctx);
  await settle();
  assert.ok($(".pj-stale"));
  e.insert(admin, "tasks", { project_id: PID, title: "Pick up the new hangers", status: "open", assigned_to: s.me.id });
  const d = door();
  weak.on = (what, how) => (what === "tasks" && how === "select" ? { later: d.later } : undefined);
  const reading = tab.read(s.ctx);
  await settle();
  todo().querySelector("[data-tick]").click();
  await until(() => /done/.test(todo().className));
  weak.on = null;
  d.open();
  await reading;
  await until(() => $("#tkList").textContent.includes("Pick up the new hangers"));
  assert.equal($(".pj-stale"), null, "the line over the list is gone");
  assert.match(todo().className, /\bdone\b/);
  await tab.read(s.ctx);
  assert.equal(todo(), undefined, "the next read leaves it out");
  clean();
});
test("words that come back stand above what is being written: the cursor stays where it was in it", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager"), key = words.keyOf(words.NOTE, s.me, PID), ta = document.createElement("textarea");
  document.body.appendChild(ta);
  const now = (t) => { words.type(key, { t }); };
  now("Porch beam is short");
  words.paint(key, s.me, ta, null);
  ta.focus();
  ta.setSelectionRange(10, 14);
  now("Trusses land at ten\nPorch beam is short");
  words.paint(key, s.me, ta, null);
  assert.deepEqual([ta.value, ta.selectionStart, ta.selectionEnd], ["Trusses land at ten\nPorch beam is short", 30, 34]);
  // another text altogether: as the browser does it
  now("Something else");
  words.paint(key, s.me, ta, null);
  assert.deepEqual([ta.value, ta.selectionStart], ["Something else", 30]);
  ta.remove();
  clean();
});
test("“Throw it away” beside a new task that waits: the keyboard goes to “＋ New task”", opts, async () => {
  const e = await database();
  clean();
  const s = await tasks(e);
  words.type(words.keyOf(words.NEW_TASK, s.me, PID + ":1"), { t: "Order the hangers", f: { tkName: "Order the hangers" } });
  await tab.read(s.ctx);
  await until(() => $("[data-new-off]"));
  $("[data-new-off]").focus();
  $("[data-new-off]").click();
  await until(() => !$("[data-new-off]"));
  assert.ok(document.activeElement === $("#tkAddBtn"), document.activeElement.outerHTML);
  clean();
});
test("New task on a silent line: what is looked for before the send counts too, one clock from the press", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager");
  place();
  let sent = 0;
  clock.short = (ms) => (ms === 2500 ? 400 : undefined);
  weak.on = (what, how) => (what === "tasks" ? (how === "insert" ? (sent = Date.now()) && "silent" : "silent") : undefined);
  form.openNewTask({ me: s.me, project: s.ctx.project });
  await until(() => $("#tkAssign").querySelectorAll("option").length > 1);
  await settle();
  type("#tkName", "Order the hangers");
  change("#tkAssign", "-");
  document._dispatch($("#tkForm"), { type: "submit" });
  await until(() => /You can close this and go on/.test(says("#tkSay")), 4000);
  assert.ok(!sent || Date.now() - sent < 300, "not the whole wait again after the send began");
  $("#tkX").click();
  await until(() => !$("#tkOverlay"));
  assert.equal(modal(), null);
  clean();
});
