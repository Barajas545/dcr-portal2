// Activity and Open tasks on a job site's line, and with somebody else at work on the same rows (DCR Desktop 2
// docs/PORTAL-PARITY.md §6.2-6.5): an answer that comes late, never, or after the page moved on; words typed meanwhile; a
// task finished or deleted under somebody's unsent words. Nothing typed goes without a word, and nothing is written twice.
// Over the demo database; made-up words only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, door, place, $, $$, type, change, menu, pick, modal, answer, until, settle, sleep, store, PID } from "./pp1-page-kit.mjs";
const log = await import("../site/js/pages/project-log.js");
const tab = await import("../site/js/pages/project-tasks.js");
const form = await import("../site/js/pages/task-form.js");
const words = await import("../site/js/pages/kept-words.js");
const { change: openChange } = await import("../site/js/pages/task-acts.js");
await import("../site/js/pages/task-edit.js");
const { SLOW_MS, makeReads } = await import("../site/js/pages/patience.js");
const { db } = await import("../site/js/repo/_db.js");
const { forgetAtSignOut } = await import("../site/js/kept.js");

const opts = { skip: !available };
const INSPECT = "Schedule the framing inspection";
const says = (sel) => { const n = $(sel); return n ? n.textContent.replace(/\s+/g, " ").trim() : ""; };
const card = (words) => { const c = $$("#tkList .pt-row").find((n) => n.textContent.includes(words)); assert.ok(c, words); return c; };
const row = (e, words) => e.rows.tasks.find((t) => t.title.includes(words));
const uid = (e, role) => e.rows.profiles.find((p) => p.role === role).id;
const byId = (id) => ({ filters: [{ col: "id", op: "eq", val: id }] });
const keptKeys = (re) => Array.from(store.keys()).filter((k) => (re || /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/).test(k));
const keptOf = (re) => { const k = keptKeys(re)[0]; return k ? JSON.parse(store.get(k)) : null; };
const sheet = () => { const n = $("#pjSheet"); return n && !n.hidden ? n : null; };
const act = (a) => $('#pjSheet [data-act="' + a + '"]').click();
const shown = () => modal().querySelector("textarea").value;
const submit = (sel) => document._dispatch($(sel), { type: "submit" });
const pushes = async () => { const c = await db(), n = { count: 0 }; c.functions = { invoke: async () => { n.count++; return { data: null, error: null }; } }; return n; };
/** weak.on for one kind of request; the others go through. */
const only = (what, how, does) => { weak.on = (t, m) => (t === what && m === how ? does : undefined); };

async function tasks(e, key) {
  const s = await signIn(e, key || "manager");
  s.ctx.newTask = (o) => form.openNewTask(Object.assign({ me: s.me, project: s.ctx.project, over: undefined }, o));
  await tab.render(s.ctx, place());
  await settle();
  return s;
}
async function activity(e, key) {
  const s = await signIn(e, key || "admin");
  await log.render(s.ctx, place());
  await settle();
  return s;
}
async function changing(words) {
  card(words).querySelector("[data-dots]").click();
  pick("Change the task");
  await until(() => $("#teTitle"));
  await settle();
}
async function newTask(name, who) {
  $("#tkAddBtn").click();
  await until(() => $("#tkName") && $$("#tkAssign option").length > 1);
  await settle();
  const sel = $("#tkAssign");
  if (!sel.selectedOptions) Object.defineProperty(sel, "selectedOptions", { get() { return this.options.filter((o) => o.value === this.value); } });
  type("#tkName", name);
  change("#tkAssign", who || "-");
}
const closed = () => until(() => !$(".tk-overlay"), 4000);

/* ── what a list shows ─────────────────────────────────────────────── */
test("a good answer is drawn, also when a second read was asked for meanwhile; an older one never lies over a newer one", async () => {
  const r = makeReads();
  const one = r.next(), two = r.next();
  assert.deepEqual([r.late(one), r.last(one), r.busy()], [false, false, true]);      // nothing is drawn yet: it is welcome
  r.drew(two);
  assert.deepEqual([r.late(one), r.late(two), r.busy()], [true, false, false]);
  const three = r.next();
  r.past();                                                                         // something was changed here since it was asked for
  assert.deepEqual([r.late(three), r.late(r.next())], [true, false]);
});
for (const [name, mod, table, empty] of [["Activity", log, "activity", /Loading the activity/], ["Open tasks", tab, "tasks", /Loading tasks/]]) {
  test(name + ": live joins while the first read is on its way, and the second is never answered: the first one is shown", opts, async () => {
    const e = await database(), first = door(), never = door();
    store.clear();
    const s = await signIn(e, "manager");
    const host = place();
    let n = 0;
    weak.on = (t, m) => (t === table && m === "select" ? (n++ < (table === "activity" ? 2 : 1) ? first : never) : undefined);
    mod.render(s.ctx, host);
    await settle();
    assert.match(host.textContent, empty);
    mod.reload(s.ctx);                                                              // what the page does when the channel joins
    await sleep(320);
    first.open();
    await sleep(60);
    assert.doesNotMatch(host.textContent, empty);
    assert.ok(host.querySelectorAll(".pj-log, .pt-row").length > 1);
    weak.on = null;
    never.open();
    await sleep(40);
  });
}
test("nothing came and nothing comes: the read that live started says so too, with “Try again”", opts, async () => {
  const e = await database(), never = door();
  store.clear();
  const s = await signIn(e, "manager"), host = place();
  only("tasks", "select", never);
  tab.render(s.ctx, host);
  await settle();
  tab.reload(s.ctx);
  await sleep(SLOW_MS + 500);
  assert.match(says(".pj-slow"), /still waiting for an answer.*Try again/);
  weak.on = null;
  $(".pj-slow button").click();
  await until(() => $$("#tkList .pt-row").length > 1);
  await sleep(40);
  assert.equal($(".pj-slow"), null);
  never.open();
  await sleep(40);
});

/* ── words typed while a save is on its way ────────────────────────── */
test("the Change sheet: while it saves its boxes rest, so nothing is typed that would not be in it; a refusal gives them back", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await tasks(e);
  await changing(INSPECT);
  const rests = () => ["teTitle", "teDesc", "teWho"].map((id) => !!$("#" + id).closest("[inert]"));
  type("#teTitle", INSPECT + " with the city");
  only("tasks", "update", { code: "23514", message: "no", status: 400 });
  act("save");
  await until(() => $("#esSheetErr").textContent);
  assert.deepEqual([rests(), $("#teTitle").value], [[false, false, false], INSPECT + " with the city"]);
  only("tasks", "update", late);
  act("save");
  await settle();
  assert.deepEqual(rests(), [true, true, true]);
  weak.on = null;
  late.open();
  await until(() => !sheet());
  assert.equal(s.said.at(-1).text, "Task saved.");
  assert.deepEqual([row(e, INSPECT).title, keptKeys().length], [INSPECT + " with the city", 0]);
});
test("… somebody else changed the same box: it is asked about, and while the answer goes the boxes rest still", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await tasks(e);
  await changing(INSPECT);
  type("#teTitle", INSPECT + " with the city");
  e.update({ uid: uid(e, "admin") }, "tasks", { title: "Call the city first" }, byId(row(e, INSPECT).id));
  act("save");
  await until(() => $(".es-choose"));
  assert.ok(!$(".es-choose").closest("[inert]") && $("#teDesc").closest("[inert]"));
  only("tasks", "update", late);
  $(".es-pick[data-side=mine]").click();
  await settle();
  assert.ok($("#teDesc").closest("[inert]"), "what is typed now would be in no save");
  weak.on = null;
  late.open();
  await until(() => !sheet());
  assert.deepEqual([s.said.at(-1).text, keptKeys().length, e.rows.tasks.filter((t) => t.title === INSPECT + " with the city").length], ["Task saved.", 0, 1]);
});
test("a change that went and had no answer: opened again with no answer to the look the sheet waits; saved in another window it closes; not there it is the person's again", opts, async () => {
  const lost = (how) => { weak.on = (t, m) => (t === "tasks" ? (m === "update" ? how : "down") : undefined); };
  for (const how of ["lost", "down"]) {
    const e = await database();
    store.clear();
    const s = await tasks(e);
    await changing(INSPECT);
    type("#teTitle", INSPECT + " with the city");
    lost(how);
    act("save");
    await until(() => /it may be saved/.test(says("#esSheetErr")));
    assert.ok($("#teTitle").closest("[inert]"));
    act("close");
    await until(() => !sheet());
    assert.ok(!modal());
    let first = true;
    weak.on = (t) => { if (t !== "tasks" || !first) return undefined; first = false; return "down"; };         // (the look, and nothing after it)
    card(INSPECT).querySelector("[data-goon]").click();                             // (the list still has the old name)
    await until(() => /Try again/.test(says("#teWait")));
    weak.on = null;
    if (how === "lost") {
      $("#teWait [data-again]").click();
      await until(() => $("#teTitle"));
      assert.deepEqual([$("#teTitle").value, $("#teKept").hidden, keptKeys().length], [INSPECT + " with the city", true, 0]);
      act("close");
    } else {
      $("#teWait [data-again]").click();
      await until(() => $("#teTitle"));
      assert.deepEqual([$("#teTitle").value, !!$("#teTitle").closest("[inert]"), says("#teKept")], [INSPECT + " with the city", false, "Your change is here again: it was not saved yet. It is kept on this device until you save it."]);
      // it goes, and no answer comes; the look of the list, or another window, finds it: the sheet is done
      lost("lost");
      act("save");
      await until(() => /it may be saved/.test(says("#esSheetErr")));
      weak.on = null;
      const said = s.said.length;
      tab.reload(s.ctx);
      await until(() => !sheet());
      await sleep(30);
      assert.deepEqual(s.said.slice(said).map((x) => x.text).filter((x) => /saved/i.test(x)).filter((x, i, a) => a.indexOf(x) !== i), [], "said once");
    }
    await until(() => !sheet());
    assert.deepEqual([row(e, INSPECT).title, keptKeys().length], [INSPECT + " with the city", 0]);
  }
});
test("a change that went and had no answer, and the task is deleted: the sheet says so, and its words are shown as what may have been saved", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  await changing(INSPECT);
  const id = row(e, INSPECT).id;
  type("#teTitle", INSPECT + " with the city");
  weak.on = (t, m) => (t === "tasks" ? (m === "update" ? "lost" : "down") : undefined);
  act("save");
  await until(() => /it may be saved/.test(says("#esSheetErr")));
  e.delete({ uid: uid(e, "admin") }, "tasks", byId(id));
  weak.on = null;
  if (!/deleted this task/.test(says("#esSheetErr"))) act("save");
  await until(() => /deleted this task/.test(says("#esSheetErr")));
  act("close");
  await until(() => modal());
  assert.match(modal().textContent, /This may not have been saved/);
  assert.doesNotMatch(modal().textContent, /was not saved/);
  assert.match($("#dcrModalHost textarea").value, /it may have been saved\):\nTitle: Schedule the framing inspection with the city/);
  $("#dcrMoNo").click();
  await until(() => !modal() && !keptKeys().length);
});
test("a new task: while it is created nothing can be typed that would not be in it; a refusal gives the boxes back", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  await tasks(e);
  await newTask("Order the hangers");
  const rests = () => ["tkName", "tkDesc", "tkAssign", "tkDue"].map((id) => !!$("#" + id).closest("[inert]"));
  only("tasks", "insert", late);
  submit("#tkForm");
  await settle();
  assert.deepEqual([rests(), $("#tkGo").getAttribute("aria-disabled"), $("#tkGo").disabled], [[true, true, true, true], "true", false]);
  submit("#tkForm");                                                                // (a second press does nothing)
  weak.on = null;
  late.open();
  await closed();
  assert.equal(e.rows.tasks.filter((t) => t.title === "Order the hangers").length, 1);
  await newTask("Order the straps");
  only("tasks", "insert", { code: "23514", message: "no", status: 400 });
  submit("#tkForm");
  await until(() => $("#tkSay").className.includes("err"));
  assert.deepEqual([rests(), $("#tkGo").hasAttribute("aria-disabled")], [[false, false, false, false], false]);
  weak.on = null;
  $("#tkCancel").click();
  await until(modal);
  answer("Throw it away");
  await closed();
});
test("an update: the card is closed while it sends, with more typed: the words that went leave the device, the others stay", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  await tasks(e);
  const box = '[data-note="' + row(e, INSPECT).id + '"]';
  card(INSPECT).querySelector("[data-open]").click();
  type(box, "Two walls are up");
  only("add_task_note", "rpc", late);
  $("[data-send]").click();
  await settle();
  assert.equal($(box).value, "", "what went stands beside the box");
  assert.match(card(INSPECT).textContent, /Two walls are up.*On its way/);
  type(box, "The third waits for lumber");
  card(INSPECT).querySelector("[data-open]").click();                               // closed
  assert.equal($(box), null);
  weak.on = null;
  late.open();
  await sleep(120);
  assert.equal(keptOf(/taskDraft/).t, "The third waits for lumber");
  card(INSPECT).querySelector("[data-open]").click();
  assert.equal($(box).value, "The third waits for lumber");
  assert.deepEqual(e.rows.task_notes.filter((n) => n.text.startsWith("Two walls")).map((n) => n.text), ["Two walls are up"]);
});

/* ── somebody else finishes or deletes the task under the words ─────── */
for (const [how, run, why] of [
  ["completed", (e, t) => e.rpc({ uid: uid(e, "admin") }, "complete_task", { p_id: t.id, p_version: t.version, p_note: null }), /somebody completed it/],
  ["deleted", (e, t) => e.delete({ uid: uid(e, "admin") }, "tasks", byId(t.id)), /it is not here any more/],
]) {
  test("an unsent update and an unsaved change of a task that is " + how + " elsewhere are shown once, to copy, and leave the device", opts, async () => {
    const e = await database();
    store.clear();
    const s = await tasks(e), t = row(e, INSPECT);
    await changing(INSPECT);
    type("#teDesc", "Two more straps at the north wall");
    act("close");
    await until(modal);
    answer("Cancel");                                                               // (stays open)
    await until(() => !modal());
    $("#pjSheet").remove();                                                         // the page was closed over it
    await tasks(e);
    card(INSPECT).querySelector("[data-open]").click();
    type('[data-note="' + t.id + '"]', "The city wants Friday");
    assert.equal(keptKeys().length, 2);
    run(e, t);
    tab.reload(s.ctx);
    await until(modal, 3000);
    assert.match(shown(), how === "deleted" ? /The city wants Friday[\s\S]*Two more straps|Two more straps[\s\S]*The city wants Friday/ : /The city wants Friday/);
    assert.match(shown(), why);
    answer("Close");
    await until(() => !modal());
    await sleep(30);
    assert.equal(keptKeys(/taskDraft/).length, 0);
    if (how === "deleted") assert.equal(keptKeys().length, 0);
    assert.equal(words.waitsIn("tasks", s.me, PID), how !== "deleted");                              // (a done task still takes a change)
  });
}
test("words typed while the task is being ticked off here: Undo brings both back, nobody asks", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await tasks(e), t = row(e, INSPECT);
  card(INSPECT).querySelector("[data-open]").click();
  only("complete_task", "rpc", late);
  document._dispatch(Object.assign(card(INSPECT).querySelector("[data-tk]"), { checked: true }), { type: "change" });
  await settle();
  type('[data-note="' + t.id + '"]', "The city wants Friday");
  weak.on = null;
  late.open();
  await until(() => s.said.some((x) => x.action));
  await sleep(350);
  assert.ok(modal() === null);
  s.said.find((x) => x.action).action.run();
  await until(() => $$("#tkList .pt-row").some((n) => n.textContent.includes(INSPECT)));
  assert.equal(keptOf(/taskDraft/).t, "The city wants Friday");
});
test("“Go on with it” on a change whose task is gone: the words are shown", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  await changing(INSPECT);
  type("#teDesc", "Two more straps, asked by the city");
  $("#pjSheet").remove();
  await tasks(e);
  e.delete({ uid: uid(e, "admin") }, "tasks", byId(row(e, INSPECT).id));
  card(INSPECT).querySelector("[data-goon]").click();
  await until(modal, 3000);
  assert.match(shown(), /Two more straps, asked by the city/);
  answer("Close");
  await until(() => !modal());
  await sleep(30);
  assert.equal(keptKeys().length, 0);
});

/* ── an answer that never came ─────────────────────────────────────── */
async function lostTask(e, name, who) {
  await newTask(name, who);
  weak.on = (t, how) => (t === "tasks" ? (how === "insert" ? "lost" : "down") : undefined);
  submit("#tkForm");
  await until(() => /may have been created/.test(says("#tkSay")));
  weak.on = null;
}
test("a new task whose answer was lost: its boxes rest, the next press finds it and makes no second one; what a colleague did to it since is said", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  const push = await pushes();
  await lostTask(e, "Order hangers", uid(e, "lead"));
  assert.ok($("#tkName").closest("[inert]"));
  assert.deepEqual([$("#tkName").value, $("#tkEmpty").textContent], ["Order hangers", "Start another"]);
  e.update({ uid: uid(e, "admin") }, "tasks", { priority: "urgent", assigned_to: uid(e, "field") }, byId(row(e, "Order hangers").id));
  submit("#tkForm");
  await until(() => $("#tkSay").className.includes("ok"));
  assert.match(says("#tkSay"), /^It was created, and it was changed since: it is with .+ now\.$/);
  await closed();
  assert.deepEqual(e.rows.tasks.filter((t) => /hangers/.test(t.title)).map((t) => [t.priority, t.assigned_to]), [["urgent", uid(e, "field")]]);
  assert.ok(push.count > 0);
  assert.equal(keptKeys().length, 0);
});
test("… “Start another” leaves it to be looked for: the form is empty for the next one, and each is made once", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e);
  await newTask("Order hangers");
  weak.on = (t, how) => (t === "tasks" ? "down" : undefined);                       // it never got there, and no look is answered
  submit("#tkForm");
  await until(() => /may have been created/.test(says("#tkSay")));
  $("#tkEmpty").click();
  assert.deepEqual([$("#tkName").value, !!$("#tkName").closest("[inert]"), says("#tkSents")], ["", false, "🕓Order hangersNo answer came: it may be saved.Try again"]);
  weak.on = null;
  type("#tkName", "Order straps");
  change("#tkAssign", "-");
  submit("#tkForm");
  await until(() => $("#tkSay").className.includes("ok"));
  await closed();
  // the list is read again: it is not there, so it is this person's again; nothing went a second time by itself
  await until(() => $("[data-new-on]"));
  assert.match(says("#tkWaits"), /not created yet: Order hangers/);
  assert.deepEqual(e.rows.tasks.filter((t) => /^Order (hangers|straps)$/.test(t.title)).map((t) => t.title), ["Order straps"]);
  $("[data-new-on]").click();
  await until(() => $("#tkName") && $$("#tkAssign option").length > 1);
  assert.equal($("#tkName").value, "Order hangers");
  change("#tkAssign", "-");
  submit("#tkForm");
  await closed();
  assert.deepEqual([e.rows.tasks.filter((t) => t.title === "Order hangers").length, keptKeys().length, words.newTasks(s.me, PID)], [1, 0, []]);
});
test("nothing was known before the send, and the page is opened again much later: looked for by the time it was sent", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  weak.on = (t) => (t === "tasks" ? "down" : undefined);                            // the number of the newest one is not known
  await lostTask(e, "Order the hangers");
  const key = keptKeys()[0], k = JSON.parse(store.get(key)), ago = 40 * 60000;
  assert.equal(k.sent.after, null);
  const made = row(e, "Order the hangers");
  made.created_at = new Date(Date.parse(made.created_at) - ago).toISOString();
  k.at -= ago; k.sent.since -= ago;
  $("#tkCancel").click();                                                           // (nothing is asked: it went, or it comes back)
  await closed();
  assert.ok(modal() === null);
  store.set(key, JSON.stringify(k));
  const s = await tasks(e);
  await until(() => s.said.some((x) => /was created/.test(x.text)));
  await until(() => keptKeys().length === 0);
  assert.equal(e.rows.tasks.filter((t) => t.title === "Order the hangers").length, 1);
});
test("given to somebody while the answer is lost: they are told all the same", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  const push = await pushes();
  await newTask("Order the hangers", uid(e, "lead"));
  only("tasks", "insert", "lost");
  submit("#tkForm");
  await until(() => $("#tkSay").className.includes("ok"));
  assert.match(says("#tkSay"), /^It was saved/);
  assert.equal(push.count, 1);
  await closed();
  weak.on = null;
  await changing(INSPECT);
  change("#teWho", uid(e, "field"));
  only("tasks", "update", "lost");
  act("save");
  await until(() => !sheet());
  weak.on = null;
  assert.deepEqual([row(e, INSPECT).assigned_to, push.count], [uid(e, "field"), 2]);
});
test("a note whose answer was lost, and another one sent after it: the first one is looked for, both are there once", opts, async () => {
  const e = await database();
  store.clear();
  const s = await activity(e);
  weak.on = (t, how) => (t === "activity" ? (how === "insert" ? "lost" : "down") : undefined);
  type("#lgText", "Two joist are short");
  submit("#lgBox");
  await until(() => /may have been saved/.test(says("#lgMsg")));
  assert.deepEqual([$("#lgText").value, says("#lgSent")], ["", "🕓Two joist are shortNo answer came: it may be saved.Try again"]);
  weak.on = null;
  type("#lgText", "Two joists are short");
  submit("#lgBox");
  await until(() => s.said.some((x) => x.text === "Note added."));
  assert.deepEqual(e.rows.activity.filter((a) => /are short/.test(a.text)).map((a) => a.text).sort(), ["Two joist are short", "Two joists are short"]);
  assert.deepEqual([$("#lgText").value, says("#lgSent"), keptKeys().length], ["", "", 0]);
});
test("a list that was read before the note went says nothing about it", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await activity(e);
  only("activity", "select", late);
  log.reload(s.ctx);                                                                // read now, answered later
  await sleep(300);
  weak.on = (t, how) => (t === "activity" ? (how === "insert" ? "lost" : "down") : undefined);
  type("#lgText", "Two joists are short");
  submit("#lgBox");
  await until(() => /may have been saved/.test(says("#lgMsg")));
  late.open();                                                                      // (and no look of its own is answered)
  await sleep(60);
  assert.match(says("#lgMsg"), /may have been saved/);
  assert.match(says("#lgSent"), /Two joists are short/);
  weak.on = null;
  log.reload(s.ctx);                                                                // one that began after the send: it is there
  await until(() => says("#lgSent") === "");
  assert.equal(e.rows.activity.filter((a) => a.text === "Two joists are short").length, 1);
});
test("the usual steps: a colleague adds some while the menu is open; the menu shows it, and none is written twice", opts, async () => {
  const e = await database();
  store.clear();
  const s = await activity(e);
  $("#lgSteps").click();
  await until(() => menu().length > 3);
  const texts = $$(".mn .mn-i").slice(1).filter((n) => { const x = n.querySelector(".mn-n"); return !x || !x.textContent; }).map((n) => n.querySelector(".mn-l").textContent);
  assert.ok(texts.length > 2);
  const theirs = (t) => e.insert({ uid: uid(e, "manager") }, "activity", { project_id: PID, kind: "note", text: t, todo: true });
  const count = (t) => e.rows.activity.filter((a) => a.project_id === PID && a.text === t).length;
  theirs(texts[0]);
  pick(texts[0]);                                                                   // the menu does not know it yet
  await until(() => s.said.length);
  assert.deepEqual([s.said[0].text, count(texts[0])], ["That step is on this project already.", 1]);
  theirs(texts[1]);
  log.reload(s.ctx);
  await until(() => menu()[0] === "Add all not yet on this project (" + (texts.length - 2) + ")");
  pick("Add all");
  await until(() => menu()[0] === "Every step is on this project");
  assert.deepEqual(texts.map(count), texts.map(() => 1));
});

/* ── a slow save holds nobody ──────────────────────────────────────── */
test("the Change sheet over a save that is not answered: Cancel, ×, Back work once the page says so; the words stay until the answer", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await tasks(e);
  await changing(INSPECT);
  type("#teTitle", INSPECT + " again");
  only("tasks", "update", late);
  act("save");
  await settle();
  const cancel = $('#pjSheet .es-sheet-ft [data-act="close"]');
  assert.equal(cancel.disabled, true);
  await sleep(SLOW_MS + 200);
  assert.match(says("#esSheetNotice"), /still waiting for an answer.*You can close this/);
  assert.equal(cancel.disabled, false);
  cancel.click();
  await until(() => !sheet());
  assert.deepEqual([modal(), keptKeys(/taskEdit/).length], [null, 1]);
  // another task is opened meanwhile: the late answer does not touch it
  await changing("Review the change order wording");
  type("#teDesc", "Two lines are missing");
  weak.on = null;
  late.open();
  await until(() => s.said.some((x) => /Your change of the task is saved/.test(x.text)));
  await settle();
  assert.deepEqual([!!sheet(), $("#teDesc").value, row(e, INSPECT).title], [true, "Two lines are missing", INSPECT + " again"]);
  assert.deepEqual(keptKeys(/taskEdit/).map((k) => JSON.parse(store.get(k)).t), ["Description: Two lines are missing"]);
  act("close");
  await until(modal);
  answer("Don't save");
  await until(() => !sheet());
});
test("the New task form over a create that is not answered: it can be left, and what is opened since is not touched", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await tasks(e);
  await newTask("Order the hangers");
  only("tasks", "insert", late);
  submit("#tkForm");
  await settle();
  $("#tkX").click();
  await settle();
  assert.ok($(".tk-overlay"), "not before the page said that it is slow");
  await sleep(SLOW_MS + 200);
  assert.match(says("#tkSay"), /You can close this/);
  $("#tkX").click();
  await closed();
  assert.deepEqual([modal(), keptOf(/newTask/).sent.t], [null, "Order the hangers"]);
  // opened again: a new one, over the one that is on its way; the answer comes now
  $("#tkAddBtn").click();
  await until(() => $("#tkName") && $$("#tkAssign option").length > 1);
  await settle();
  assert.deepEqual([$("#tkName").value, says("#tkSents")], ["", "🕓Order the hangersOn its way…"]);
  type("#tkName", "Order the straps");
  type("#tkDesc", "The double ones");
  weak.on = null;
  late.open();
  await until(() => $$("#tkList .pt-row").some((n) => n.textContent.includes("Order the hangers")), 3000);
  assert.deepEqual([$("#tkName").value, $("#tkDesc").value, says("#tkSents")], ["Order the straps", "The double ones", ""]);
  change("#tkAssign", "-");
  submit("#tkForm");
  await until(() => $("#tkSay").className.includes("ok"));
  await closed();
  assert.deepEqual(e.rows.tasks.filter((t) => /^Order the (hangers|straps)/.test(t.title)).map((t) => [t.title, t.description]), [["Order the hangers", null], ["Order the straps", "The double ones"]]);
  assert.equal(s.ctx.project.id, PID);
});

/* ── signed out ────────────────────────────────────────────────────── */
test("after signing out nothing typed comes back to the device: not by the page's question at leaving, not by a last key", opts, async () => {
  const e = await database();
  store.clear();
  const s = await activity(e);
  type("#lgText", "The gate code is on the plans");
  assert.equal(keptKeys().length, 1);
  forgetAtSignOut();
  assert.equal(keptKeys().length, 0);
  assert.equal(log.unkept(s.ctx), false);                                           // the page is being left: beforeunload asks this
  type("#lgText", "The gate code is on the plans, page 2");
  const t = await signIn(e, "manager");
  store.clear();
  await tab.render(t.ctx, place());
  await settle();
  forgetAtSignOut();
  card(INSPECT).querySelector("[data-open]").click();
  type('[data-note="' + row(e, INSPECT).id + '"]', "Two walls are up");
  openChange({ me: t.me, prices: true, words: t.ctx.words, live: () => null, back() {}, toast: t.ctx.toast, errorText: String, changed() {}, gone() {} }, row(e, INSPECT));
  await until(() => $("#teTitle"));
  await settle();
  type("#teTitle", "Another name");
  assert.deepEqual(keptKeys(), []);
  $("#pjSheet").remove();
});
