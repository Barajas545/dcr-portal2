// An answer that never came, and what the page says about it afterwards (site/js/pages/project-tasks.js, task-form.js,
// task-acts.js, kept-words.js, repo/tasks.js; DCR Desktop 2 docs/PORTAL-PARITY.md §5.4, §6.3, §6.5): nobody is told that words
// were not sent when they are among the task's updates, nothing is written twice, a new task is never taken for another
// one, a form holds nobody once its work is done, and one kept thing has one box - without an amount for a person who does
// not see prices any more. Over the demo database; made-up words and amounts only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, door, place, $, $$, type, change, pick, modal, answer, until, settle, sleep, store, PID } from "./pp1-page-kit.mjs";
const tab = await import("../site/js/pages/project-tasks.js");
const form = await import("../site/js/pages/task-form.js");
await import("../site/js/pages/task-edit.js");
const words = await import("../site/js/pages/kept-words.js");
const repo = await import("../site/js/repo/tasks.js");

const opts = { skip: !available };
const INSPECT = "Schedule the framing inspection";
const says = (sel) => { const n = $(sel); return n ? n.textContent.replace(/\s+/g, " ").trim() : ""; };
const card = (w) => { const c = $$("#tkList .pt-row").find((n) => n.textContent.includes(w)); assert.ok(c, w); return c; };
const row = (e, w) => e.rows.tasks.find((t) => t.title.includes(w));
const uid = (e, role) => e.rows.profiles.find((p) => p.role === role).id;
const byId = (id) => ({ filters: [{ col: "id", op: "eq", val: id }] });
const keptKeys = (re) => Array.from(store.keys()).filter((k) => (re || /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/).test(k));
const keptOf = (re) => { const k = keptKeys(re)[0]; return k ? JSON.parse(store.get(k)) : null; };
const only = (what, how, does) => { weak.on = (t, m) => (t === what && m === how ? does : undefined); };
const updates = (e, w) => e.rows.task_notes.filter((n) => n.task_id === row(e, w).id).map((n) => n.text);
const made = (e, title) => e.rows.tasks.filter((t) => t.title === title);
const act = (a) => $('#pjSheet [data-act="' + a + '"]').click();
const go = () => $("#tkGo").click();
const closed = (ms) => until(() => !$(".tk-overlay"), ms || 4000);
const tickOff = (w) => document._dispatch(Object.assign(card(w).querySelector("[data-tk]"), { checked: true }), { type: "change" });
async function tasks(e, key) {
  const s = await signIn(e, key || "manager");
  s.ctx.newTask = (o) => form.openNewTask(Object.assign({ me: s.me, project: s.ctx.project }, o));
  await tab.render(s.ctx, place());
  await settle();
  return s;
}
function box(e, w) {
  if (!card(w).querySelector("[data-note]")) card(w).querySelector("[data-open]").click();
  return '[data-note="' + row(e, w).id + '"]';
}
async function newTask(name, who) {
  $("#tkAddBtn").click();
  await until(() => $("#tkAssign") && $$("#tkAssign option").length > 1);
  await settle();
  const sel = $("#tkAssign");
  if (!sel.selectedOptions) Object.defineProperty(sel, "selectedOptions", { get() { return sel.querySelectorAll("option").filter((o) => o.getAttribute("value") === sel.value); } });
  change("#tkAssign", who || "-");
  type("#tkName", name);
}
/** Sent, and neither the answer nor the look for it came through. */
const allLost = () => { weak.on = (t, m) => (t === "add_task_note" ? "lost" : /^task/.test(t) ? (m === "insert" || m === "update" ? "lost" : "down") : undefined); };
async function changing(w) {
  card(w).querySelector("[data-dots]").click();
  pick("Change the task");
  await until(() => $("#teTitle"));
  await settle();
}

/* ── a right taken away, and the task gone with it ─────────────────── */
/** An admin types a change of a task that holds an amount; then they are a manager without prices, and more happens. */
async function losesPrices(then) {
  const e = await database(), t = row(e, INSPECT);
  store.clear();
  Object.assign(t, { description: "Crane day $4,310.01 agreed" });
  await tasks(e, "admin");
  await changing(INSPECT);
  type("#teDesc", "Crane day $4,310.01 agreed, Tuesday at seven");
  $("#pjSheet").remove();
  assert.match(keptOf(/taskEdit/).t, /4,310/);
  if (then) then(e, t);
  Object.assign(e.rows.profiles.find((p) => p.role === "admin"), { role: "manager", can_see_prices: false });
  return { e, s: await signIn(e, "admin") };
}
/** Every box from here on, closed one after the other. */
async function boxesSaid() {
  const seen = [];
  for (let i = 0; i < 4; i++) {
    for (let n = 0; n < 60 && !modal(); n++) await sleep(5);
    if (!modal()) break;
    seen.push(says("#dcrModalHost") + " // " + modal().querySelector("textarea").value);
    answer(/no longer here/.test(says("#dcrModalHost")) ? "Stay here" : "Close");
    await until(() => !modal());
    await sleep(30);
  }
  return seen;
}
for (const [where, read] of [
  ["the project's Open tasks", (s) => tab.render(s.ctx, place())],
  ["My Tasks", (s) => { place(); return words.judge(s.me); }],
]) {
  test("prices taken away and the task deleted, " + where + ": one box, without the amount", opts, async () => {
    const { e, s } = await losesPrices((e, t) => e.delete({ uid: uid(e, "admin") }, "tasks", byId(t.id)));
    assert.equal(s.ctx.prices, false);
    words.judge(s.me);                                                     // as the page does when it opens, …
    read(s);                                                                        // … and its list is read meanwhile
    const seen = await boxesSaid();
    assert.equal(seen.length, 1, seen.join("\n"));
    assert.match(seen[0], /does not show prices any more.*\/\/.*Tuesday at seven/s);
    assert.doesNotMatch(seen.join(), /4,?310/);
    assert.deepEqual(keptKeys(), []);
    assert.ok(!row(e, INSPECT));
  });
}
test("prices taken away and the project gone: what the page shows to copy holds no amount, whichever box is first", opts, async () => {
  const { s } = await losesPrices();
  document.body.innerHTML = "";
  const asks = () => words.judge(s.me, { project: PID, said: "It was deleted, or your account can no longer see it.", typed: [{ what: "Overview", text: "Gate code first" }] });
  const one = asks();
  await until(modal);
  asks();                                                                           // (a box is open about them: nobody else shows them)
  const seen = await boxesSaid();
  assert.match(seen[0], /This project is no longer here.*Overview:\nGate code first\n\nA change of a task:\n.*Tuesday at seven/s);
  assert.doesNotMatch(seen.join(), /4,?310/);
  assert.doesNotMatch(seen.slice(1).join(), /Tuesday at seven/);
  assert.equal(await one, true);
  assert.deepEqual(keptKeys(), []);
});
test("a lead is made view-only: the update that waited is shown once, with that reason", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e, "lead");
  type(box(e, INSPECT), "The crane comes Tuesday");
  e.rows.profiles.find((p) => p.role === "lead").role = "viewer";
  const s = await signIn(e, "lead");
  words.judge(s.me);
  tab.render(s.ctx, place());
  const seen = await boxesSaid();
  assert.equal(seen.length, 1, seen.join("\n"));
  assert.match(seen[0], /may no longer send this.*The crane comes Tuesday/s);
  assert.deepEqual(keptKeys(), []);
});
test("the line of a new task that waits shows the person's own words as they typed them, an amount too", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e, "field");
  await newTask("Pick up anchors, $45.50 cash");
  $("#tkCancel").click();
  await until(modal);
  answer("Keep it for later");
  await closed();
  await settle();
  assert.match(says("#tkWaits"), /not created yet: Pick up anchors, \$45\.50 cash/);
});

/* ── a new task ────────────────────────────────────────────────────── */
test("the same task for a second person with no signal: it is made for them, never taken for the first one's", opts, async () => {
  const e = await database(), lead = uid(e, "lead"), field = uid(e, "field");
  store.clear();
  await tasks(e);
  await newTask("Turn in the time sheet", lead);
  go();
  await closed();
  only("tasks", "select", "down");                                                  // the newest one is not known when the form opens
  await newTask("Turn in the time sheet", field);
  weak.on = (t) => (t === "tasks" ? "down" : undefined);
  go();
  await until(() => /may have been created/.test(says("#tkSay")));
  weak.on = null;
  go();
  await until(() => $("#tkSay").className.includes("ok"));
  assert.doesNotMatch(says("#tkSay"), /It was saved/);
  await closed();
  assert.deepEqual(made(e, "Turn in the time sheet").map((t) => t.assigned_to), [lead, field]);
});
test("a task found after a lost answer that somebody gave to another person meanwhile: said, with whose it is", opts, async () => {
  const e = await database(), lead = uid(e, "lead"), field = uid(e, "field");
  store.clear();
  await tasks(e);
  await newTask("Order the hangers", lead);
  allLost();
  go();
  await until(() => /may have been created/.test(says("#tkSay")));
  weak.on = null;
  e.update({ uid: uid(e, "admin") }, "tasks", { assigned_to: field }, byId(made(e, "Order the hangers")[0].id));
  go();
  await until(() => $("#tkSay").className.includes("ok"));
  assert.match(says("#tkSay"), /changed since: it is with Jordan Field now/);
  await closed();
  assert.equal(made(e, "Order the hangers").length, 1);
});
test("created, and the list behind it is not answered: the form lets go at once, without a question, and closes by itself", opts, async () => {
  for (const how of ["by hand", "by itself"]) {
    const e = await database(), list = door();
    store.clear();
    await tasks(e);
    await newTask("Order the hangers");
    weak.on = (t, m) => (t === "tasks" && m === "select" && made(e, "Order the hangers").length ? list : undefined);
    go();
    await until(() => /Task created/.test(says("#tkSay")));
    if (how === "by hand") { $("#tkX").click(); await settle(); assert.equal(!!$(".tk-overlay"), false); } else await closed(1500);
    assert.deepEqual([!!modal(), keptKeys(), made(e, "Order the hangers").length], [false, [], 1]);
    weak.on = null;
    list.open();
    await until(() => $$("#tkList .pt-row").some((n) => n.textContent.includes("Order the hangers")));
  }
});
test("the form is there before its projects are; two taps make one form, and it closes", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await signIn(e, "manager"), JOBS = [{ id: PID, internalIDNumber: "A267", projectName: "Sandbox" }];
  place();
  const openIt = () => form.openNewTask({ me: s.me, pickProject: () => late.later.then(() => JOBS) });
  const first = openIt();
  assert.equal($$(".tk-overlay").length, 1, "at once");
  const second = openIt();
  assert.equal($$(".tk-overlay").length, 1);
  assert.equal(await first, null);
  await until(() => $$("#tkAssign option").length > 2);
  change("#tkAssign", "-");
  type("#tkName", "Order the hangers");
  type("#tkProject", "A267");
  go();
  await settle();
  assert.match(says("#tkSay"), /did not come yet: wait for them, or leave the project empty/);
  await until(() => /still on their way/.test(says("#tkJobs")), 3500);
  late.open();
  await until(() => $$("#tkProjects option").length === 1);
  assert.equal($("#tkJobs").hidden, true);
  assert.deepEqual([keptOf(/newTask/).f.job, keptOf(/newTask/).f.tkProject], [String(PID), ""], "a project by its number, not by its words");
  $("#tkX").click();
  await until(modal);
  answer("Keep it for later");
  await closed();
  assert.deepEqual([await second, form.isOpen()], [null, false]);
  // opened again: the project comes back with the list
  form.openNewTask({ me: s.me, pickProject: async () => JOBS });
  await until(() => $("#tkProject").value);
  assert.match($("#tkProject").value, /A267/);
  // the list does not come: said, and asked for again with one tap
  let tries = 0;
  form.openNewTask({ me: s.me, pickProject: async () => { if (!tries++) throw new Error("no line"); return JOBS; } });
  await until(() => /did not come/.test(says("#tkJobs")));
  $("#tkJobs button").click();
  await until(() => $("#tkProject").value);
  $("#tkX").click();
  await until(modal);
  answer("Throw it away");
  await closed();
});
test("created without an answer: nothing says “not created yet”, nobody is asked, and the next read of the list knows", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e);
  await newTask("Order the hangers");
  allLost();
  go();
  await until(() => /may have been created/.test(says("#tkSay")));
  $("#tkX").click();
  await closed();
  assert.ok(!modal());
  await settle();
  assert.equal(says("#tkWaits"), "🕓Order the hangersNo answer came: it may be saved.Try again");
  weak.on = null;
  tab.reload(s.ctx);
  await until(() => s.said.some((x) => /“Order the hangers” was created/.test(x.text)));
  await until(() => $$("#tkList .pt-row").some((n) => n.textContent.includes("Order the hangers")));
  assert.deepEqual([says("#tkWaits"), keptKeys(), words.waitsIn("tasks", s.me, PID), made(e, "Order the hangers").length], ["", [], false, 1]);
});
test("… another one is written before the list knew: each is its own, and “Try again” looks before it makes anything", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e);
  await newTask("Order the hangers");
  allLost();
  go();
  await until(() => /may have been created/.test(says("#tkSay")));
  $("#tkX").click();
  await closed();
  await newTask("Order the straps");
  $("#tkX").click();
  await until(modal);
  assert.match(modal().textContent, /It is not created yet/);
  answer("Keep it for later");
  await closed();
  await settle();
  assert.match(says("#tkWaits"), /Order the hangersNo answer came.*not created yet: Order the straps/);
  weak.on = null;
  $("#tkWaits [data-again-for]").click();
  await until(() => s.said.some((x) => /“Order the hangers” was created/.test(x.text)));
  assert.deepEqual([made(e, "Order the hangers").length, made(e, "Order the straps").length, words.newTasks(s.me, PID).map((x) => [x.title, x.sent])], [1, 0, [["Order the straps", false]]]);
});
test("a new task made here leaves the words that another window of this phone keeps for its own", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  await newTask("Order the hangers");
  const k = keptKeys()[0], v = JSON.parse(store.get(k));
  store.set(k, JSON.stringify({ ...v, t: "Call the crane company", f: { ...v.f, tkName: "Call the crane company" } }));
  go();
  await closed();
  assert.equal(made(e, "Order the hangers").length, 1);
  assert.equal(keptOf(/newTask/).f.tkName, "Call the crane company");
});

/* ── an update ─────────────────────────────────────────────────────── */
test("an update whose answer was lost: the next read of the list finds it, and the line, the clock and the dot go", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e), b = box(e, INSPECT);
  type(b, "Framed the north wall");
  allLost();
  $("[data-send]").click();
  await until(() => /it may be saved/.test(says("#tkSt" + row(e, INSPECT).id)));
  assert.deepEqual([$(b).value, says("#tkSent" + row(e, INSPECT).id), words.waitsIn("tasks", s.me, PID)], ["", "🕓Framed the north wallNo answer came: it may be saved.Try again", true]);
  weak.on = null;
  tab.reload(s.ctx);
  await until(() => !keptKeys().length);
  assert.deepEqual([says("#tkSt" + row(e, INSPECT).id), says("#tkSent" + row(e, INSPECT).id), $(b).value, words.waitsIn("tasks", s.me, PID)], ["Saved ✓", "", "", false]);
  assert.equal(updates(e, INSPECT).filter((n) => n === "Framed the north wall").length, 1);
});
test("… and the person typed on: only what is new is sent, whether the list was read before or not", opts, async () => {
  for (const read of [false, true]) {
    const e = await database();
    store.clear();
    const s = await tasks(e), b = box(e, INSPECT), before = updates(e, INSPECT);
    type(b, "Framed the north wall.");
    allLost();
    $("[data-send]").click();
    await until(() => /it may be saved/.test(says("#tkSt" + row(e, INSPECT).id)));
    type(b, "The south one is next");
    weak.on = null;
    if (read) { tab.reload(s.ctx); await until(() => !keptOf(/taskDraft/).sent); assert.equal($(b).value, "The south one is next"); }
    $("[data-send]").click();
    await until(() => updates(e, INSPECT).length === before.length + 2);
    await settle();
    assert.deepEqual(updates(e, INSPECT).slice(before.length), ["Framed the north wall.", "The south one is next"]);
    assert.deepEqual([$(b).value, keptKeys()], ["", []]);
  }
});
test("… it never got there: with what was typed since it goes as one update", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  const b = box(e, INSPECT), before = updates(e, INSPECT).length;
  type(b, "Framed the north wall.");
  only("add_task_note", "rpc", "down");
  $("[data-send]").click();
  await until(() => /kept here/.test(says("#tkSt" + row(e, INSPECT).id)));
  type(b, "Framed the north wall. The south one is next");
  weak.on = null;
  $("[data-send]").click();
  await until(() => updates(e, INSPECT).length > before);
  assert.deepEqual(updates(e, INSPECT).slice(before), ["Framed the north wall. The south one is next"]);
});
for (const how of ["sent again", "ticked off"]) {
  test("two lines sent in My Tasks with a lost answer, then " + how + " on the project page: there once", opts, async () => {
    const e = await database();
    store.clear();
    const s = await signIn(e, "manager"), t = row(e, INSPECT), lines = "Two walls are up\nThe third waits for lumber", one = "Two walls are up The third waits for lumber";
    only("add_task_note", "rpc", "lost");
    await repo.addNote({ id: t.id }, lines, "p2-key-1").catch(() => {});
    weak.on = null;
    // (a draft of the version before this one kept both lines as what was sent)
    store.set("dcr2:taskDraft:" + s.me.id + ":" + t.id, JSON.stringify({ t: lines, at: Date.now(), key: "p2-key-1", keyFor: lines, p: PID }));
    await tasks(e);
    if (how === "sent again") {
      if ($(box(e, INSPECT)).value) $("[data-send]").click();
    } else {
      tickOff(INSPECT);
      await sleep(60);
      if (modal()) answer("Mark complete");
      await until(() => row(e, INSPECT).status === "done");
    }
    await sleep(60);
    assert.equal(updates(e, INSPECT).filter((n) => n === one).length, 1);
    assert.deepEqual(keptKeys(), []);
  });
}

/* ── the task is finished meanwhile ────────────────────────────────── */
test("an update that went in without an answer, then a colleague completes the task: nobody is told it was not sent", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e), t = row(e, INSPECT);
  type(box(e, INSPECT), "Two walls are up");
  allLost();
  $("[data-send]").click();
  await until(() => /it may be saved/.test(says("#tkSt" + t.id)));
  weak.on = null;
  e.update({ uid: uid(e, "admin") }, "tasks", { status: "done" }, byId(t.id));
  // My Tasks: its lists hold open tasks alone
  const p = words.judge(s.me);
  await sleep(80);
  assert.equal(!!modal(), false);
  assert.equal(await p, false);
  assert.deepEqual(keptKeys(), []);
});
test("… what was typed after it is what is shown to copy", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e), t = row(e, INSPECT);
  type(box(e, INSPECT), "Two walls are up.");
  allLost();
  $("[data-send]").click();
  await until(() => /it may be saved/.test(says("#tkSt" + t.id)));
  type(box(e, INSPECT), "The third waits for lumber");
  weak.on = null;
  e.update({ uid: uid(e, "admin") }, "tasks", { status: "done" }, byId(t.id));
  words.judge(s.me);
  const seen = await boxesSaid();
  assert.equal(seen.length, 1);
  assert.match(seen[0], /somebody completed it.*The third waits for lumber/s);
  assert.doesNotMatch(seen[0].split("//")[1], /Two walls/);
});
test("ticked off with a closing note, and the page is left before the answer: the next visit says nothing", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  type(box(e, INSPECT), "The city wants Friday");
  const late = door();
  only("complete_task", "rpc", late);
  tickOff(INSPECT);
  await until(modal);
  answer("Mark complete");
  await until(() => row(e, INSPECT).status === "done");
  assert.equal(keptKeys().length, 1, "kept until the answer is here");
  // (a page that is killed hears no answer: what the device has at that moment is what the next one finds)
  const left = Array.from(store);
  weak.on = null;
  late.open();
  await sleep(40);
  left.forEach(([k, v]) => store.set(k, v));
  const s = await tasks(e);
  await sleep(80);
  assert.equal(!!modal(), false);
  assert.deepEqual([keptKeys(), words.waitsIn("tasks", s.me, PID), updates(e, INSPECT).filter((n) => /Friday/.test(n)).length], [[], false, 1]);
});

/* ── a change ──────────────────────────────────────────────────────── */
test("a change that was saved without an answer: the next read of the list drops what was kept of it, one that was not stays", opts, async () => {
  for (const line of ["lost", "down"]) {
    const e = await database();
    store.clear();
    let s = await tasks(e);
    await changing(INSPECT);
    change("#tePri", "low");
    weak.on = (t, m) => (t === "tasks" ? (m === "update" ? line : "down") : undefined);
    act("save");
    await until(() => /No answer came|kept on this device/.test(says("#esSheetErr")));
    $("#pjSheet").remove();
    weak.on = null;
    s = await tasks(e);
    await sleep(80);
    assert.deepEqual([row(e, INSPECT).priority === "low", keptKeys().length, words.waitsIn("tasks", s.me, PID), !!card(INSPECT).querySelector("[data-goon]")],
      line === "lost" ? [true, 0, false, false] : [false, 1, true, true], line);
  }
});
