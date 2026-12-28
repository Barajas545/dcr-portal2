// What somebody wrote about a task, and the task goes on without it (site/js/pages/project-tasks.js, task-acts.js, task-edit.js,
// kept-words.js, task-form.js, rows.js; DCR Desktop 2 docs/PORTAL-PARITY.md §2.5, §5.4, §6.2-6.5): an update that waits
// while its task is ticked off, two updates on a slow line, a change made while a colleague's comes in, what the device
// keeps of a project's name, and where the keyboard goes. Over the demo database; made-up words only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, door, place, $, $$, type, change, pick, modal, answer, until, settle, sleep, store, PID } from "./pp1-page-kit.mjs";
const tab = await import("../site/js/pages/project-tasks.js");
const log = await import("../site/js/pages/project-log.js");
const form = await import("../site/js/pages/task-form.js");
await import("../site/js/pages/task-edit.js");
const words = await import("../site/js/pages/kept-words.js");
const acts = await import("../site/js/pages/task-acts.js");
const { redraw } = await import("../site/js/pages/rows.js");
const { SLOW_MS } = await import("../site/js/pages/patience.js");
const { toTask } = await import("../site/js/map/tasks.js");

const opts = { skip: !available };
const INSPECT = "Schedule the framing inspection", REVIEW = "Review the change order wording";
const says = (sel) => { const n = $(sel); return n ? n.textContent.replace(/\s+/g, " ").trim() : ""; };
const card = (w) => { const c = $$("#tkList .pt-row").find((n) => n.textContent.includes(w)); assert.ok(c, w); return c; };
const row = (e, w) => e.rows.tasks.find((t) => t.title.includes(w));
const admin = (e) => e.rows.profiles.find((p) => p.role === "admin").id;
const byId = (id) => ({ filters: [{ col: "id", op: "eq", val: id }] });
const keptKeys = (re) => Array.from(store.keys()).filter((k) => (re || /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/).test(k));
const keptOf = (re) => { const k = keptKeys(re)[0]; return k ? JSON.parse(store.get(k)) : null; };
const sheet = () => { const n = $("#pjSheet"); return n && !n.hidden ? n : null; };
const act = (a) => $('#pjSheet [data-act="' + a + '"]').click();
const only = (what, how, does) => { weak.on = (t, m) => (t === what && m === how ? does : undefined); };
const updates = (e, w) => e.rows.task_notes.filter((n) => n.task_id === row(e, w).id).map((n) => n.text);
const toEnd = (w) => { const n = card(w).querySelector("[data-tk]"); n.checked = !n.checked; document._dispatch(n, { type: "change" }); return n; };
async function tasks(e, key, more) {
  const s = await signIn(e, key || "manager", more);
  s.ctx.newTask = (o) => form.openNewTask(Object.assign({ me: s.me, project: s.ctx.project, over: undefined }, o));
  await tab.render(s.ctx, place());
  await settle();
  return s;
}
function writes(e, w, text) {
  if (!card(w).querySelector("[data-note]")) card(w).querySelector("[data-open]").click();
  type('[data-note="' + row(e, w).id + '"]', text);
}
async function changing(w) {
  card(w).querySelector("[data-dots]").click();
  pick("Change the task");
  await until(() => $("#teTitle"));
  await settle();
}

/* ── ticked off, with an update that is not sent ───────────────────── */
test("ticked off with an unsent update: it is offered as the closing note; Cancel leaves the task open and the words in their box", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e);
  writes(e, INSPECT, "The city wants Friday");
  toEnd(INSPECT);
  await until(modal);
  assert.match(modal().textContent, /Mark this task complete\?/);
  assert.equal(modal().querySelector("textarea").value, "The city wants Friday");
  answer("Cancel");
  await until(() => !modal());
  await settle();
  assert.deepEqual([row(e, INSPECT).status !== "done", card(INSPECT).querySelector("[data-tk]").checked, $('[data-note="' + row(e, INSPECT).id + '"]').value, keptOf(/taskDraft/).t],
    [true, false, "The city wants Friday", "The city wants Friday"]);
  // … and this time it goes along, as the person has it now
  toEnd(INSPECT);
  await until(modal);
  modal().querySelector("textarea").value = "The city wants Friday, at nine";
  answer("Mark complete");
  await until(() => s.said.some((x) => x.action));
  await sleep(350);
  assert.ok(modal() === null, "nobody asks about words that went");
  assert.equal(row(e, INSPECT).status, "done");
  assert.ok(updates(e, INSPECT).includes("The city wants Friday, at nine"));
  assert.match(s.said.find((x) => x.action).text, /^Done — .*Your words went along as the closing note\.$/);
  assert.equal(keptKeys().length, 0);
  s.said.find((x) => x.action).action.run();
  await until(() => $$("#tkList .pt-row").some((n) => n.textContent.includes(INSPECT)));
  assert.ok(row(e, INSPECT).status !== "done");
});
test("… with the box emptied it is done without a note; without an answer the words are back in the task's box", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e);
  writes(e, REVIEW, "Never mind this");
  toEnd(REVIEW);
  await until(modal);
  modal().querySelector("textarea").value = "  ";
  answer("Mark complete");
  await until(() => row(e, REVIEW).status === "done" && s.said.some((x) => x.action));
  await settle();
  assert.deepEqual([updates(e, REVIEW).includes("Never mind this"), keptKeys().length], [false, 0]);
  writes(e, INSPECT, "The city wants Friday");
  toEnd(INSPECT);
  await until(modal);
  modal().querySelector("textarea").value = "The city wants Friday, at nine";
  only("complete_task", "rpc", "down");
  answer("Mark complete");
  await until(() => s.said.some((x) => /^It was not saved: the task is still open\. Try again\.$/.test(x.text)));       // (it looked: nobody has to guess)
  weak.on = null;
  await settle();
  assert.deepEqual([row(e, INSPECT).status === "done", card(INSPECT).querySelector("[data-tk]").checked, keptOf(/taskDraft/).t], [false, false, "The city wants Friday, at nine"]);
  // … and with an answer that was lost after it went in: the next read finds the words there and says nothing
  toEnd(INSPECT);
  await until(modal);
  only("complete_task", "rpc", "lost");
  answer("Mark complete");
  await until(() => s.said.some((x) => /^Done — “Schedule the framing inspection”.*went along as the closing note/.test(x.text)));      // (it looks at once)
  weak.on = null;
  assert.equal(row(e, INSPECT).status, "done");
  await tab.read(s.ctx);
  await sleep(60);
  assert.deepEqual([!modal() ? null : "a box", keptKeys().length, updates(e, INSPECT).filter((x) => x === "The city wants Friday, at nine").length], [null, 0, 1]);
});
test("… and what is typed in its box while it is on its way, with no answer at the end, is kept too, beside the note", opts, async () => {
  const e = await database(), slow = door();
  store.clear();
  const s = await tasks(e);
  writes(e, INSPECT, "The city wants Friday");
  toEnd(INSPECT);
  await until(modal);
  weak.on = (t, m) => (t === "complete_task" && m === "rpc" ? slow : t === "tasks" ? "down" : undefined);
  answer("Mark complete");
  await settle();
  writes(e, INSPECT, "Bring the plans");
  slow.open("lost");
  await until(() => s.said.some((x) => /No answer came/.test(x.text)));
  weak.on = null;
  assert.deepEqual([keptOf(/taskDraft/).sent.t, keptOf(/taskDraft/).t], ["The city wants Friday", "Bring the plans"]);
  // … the next read finds the note there: only what was typed after it is this person's still
  await tab.read(s.ctx);
  await until(modal);
  assert.equal(modal().querySelector("textarea").value, "Your update of “" + INSPECT + "” (you completed it):\nBring the plans");
  answer("Close");
  await until(() => !modal() && keptKeys().length === 0);
  assert.equal(updates(e, INSPECT).filter((x) => x === "The city wants Friday").length, 1);
  store.clear();
});
test("an update that was sent, its answer lost: the tick asks nothing about it", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e);
  writes(e, INSPECT, "The city wants Friday");
  weak.on = (t, m) => (t === "add_task_note" ? "lost" : t === "tasks" || t === "task_notes" ? "down" : undefined);
  $("[data-send]").click();
  await until(() => /it may be saved/.test($(".tk-add").textContent));
  weak.on = null;
  await tab.read(s.ctx);
  await settle();
  toEnd(INSPECT);
  await until(() => row(e, INSPECT).status === "done");
  await until(() => s.said.some((x) => x.action));
  assert.ok(modal() === null);
  assert.deepEqual([updates(e, INSPECT).filter((x) => x === "The city wants Friday").length, keptKeys().length], [1, 0]);
});

/* ── the words left on the device, on the next visit ───────────────── */
test("a task that is done while words wait: “you completed it” to who did; what went in already is not asked about", opts, async () => {
  const e = await database();
  let s;
  for (const [by, why] of [["me", /“Schedule the framing inspection” \(you completed it\)/], ["another", /somebody completed it/]]) {
    store.clear();
    s = await tasks(e);
    writes(e, INSPECT, "Two joists are short");
    const t = row(e, INSPECT);
    e.rpc({ uid: by === "me" ? s.me.id : admin(e) }, "complete_task", { p_id: t.id, p_version: t.version, p_note: null });
    s = await tasks(e);
    await until(modal, 3000);
    assert.match(modal().querySelector("textarea").value + modal().textContent, why, by);
    answer("Close");
    await until(() => !modal());
    await sleep(20);
    assert.equal(keptKeys().length, 0);
    const d = row(e, INSPECT);
    e.update({ uid: admin(e) }, "tasks", { status: "open" }, byId(d.id));
  }
  store.clear();
  s = await tasks(e);
  writes(e, INSPECT, "Three walls are up");
  weak.on = (t, m) => (t === "add_task_note" ? "lost" : t === "tasks" || t === "task_notes" ? "down" : undefined);
  $("[data-send]").click();
  await until(() => /it may be saved/.test($(".tk-add").textContent));
  weak.on = null;
  const t = row(e, INSPECT);
  e.rpc({ uid: admin(e) }, "complete_task", { p_id: t.id, p_version: t.version, p_note: null });
  s = await tasks(e);
  await sleep(60);
  assert.deepEqual([!modal() ? null : "a box", keptKeys().length], [null, 0]);
});
test("My Tasks: a kept change of a finished task waits, it can still be saved on its project; one of a task without a project is shown", opts, async () => {
  store.clear();
  const e = await database(), s = await signIn(e, "manager"), t = row(e, INSPECT), key = words.keyOf(words.TASK_EDIT, s.me, t.id);
  words.type(key, { t: "Description: Ring the inspector first", boxes: { description: "Ring the inspector first" }, base: { description: "" }, v: t.version, p: PID });
  e.rpc({ uid: admin(e) }, "complete_task", { p_id: t.id, p_version: t.version, p_note: null });
  const none = words.judge(s.me);
  await sleep(40);
  assert.deepEqual([!modal() ? null : "a box", !!words.kept(key)], [null, true], "it waits");
  assert.equal(await none, false);
  e.update({ uid: admin(e) }, "tasks", { project_id: null, estimate_item_id: null }, byId(t.id));
  const shown = words.judge(s.me);
  await until(modal);
  assert.match(modal().querySelector("textarea").value, /Ring the inspector first/);
  answer("Close");
  assert.equal(await shown, true);
  assert.equal(words.kept(key), null);
  await until(() => !modal());
});
test("“Mark complete” tapped twice while the last update is looked for: asked about once, finished once", opts, async () => {
  store.clear();
  const e = await database(), s = await signIn(e, "field"), t = toTask(row(e, "Order hangers") || e.rows.tasks.find((x) => x.assigned_to === s.me.id && x.status !== "done"), { me: s.me.id });
  const key = words.keyOf(words.UPDATE, s.me, t.id), env = { me: s.me, toast: () => {}, errorText: (x) => x.message }, look = door();
  words.type(key, { t: "Two walls are up", p: PID });
  weak.on = (what) => (what === "add_task_note" || what === "task_notes" ? "down" : undefined);
  assert.equal((await words.send(key, s.me)).end, "maybe");
  only("task_notes", "select", look);
  let asked = 0;
  const go = () => acts.finishTask(env, t, { ask: async (w) => { asked += 1; await sleep(20); return w; } });
  const both = [go(), go()];
  await sleep(10);
  weak.on = null;
  look.open();
  const got = await Promise.all(both), ends = got.map((r) => r.end).sort();
  assert.match(got.find((r) => r.end === "busy").say, /^Still looking whether your last update was saved/, "a tap is never swallowed");
  assert.deepEqual([ends, asked, e.rows.task_notes.filter((n) => n.text === "Two walls are up").length, words.kept(key)], [["busy", "in"], 1, 1, null]);
});
test("a finished task says who finished it", () => {
  assert.equal(toTask({ id: 1, title: "x", status: "done", completed_by: "u1" }).completedBy, "u1");
  assert.equal(toTask({ id: 1, title: "x", status: "open" }).completedBy, null);
});

/* ── two updates on a slow line ────────────────────────────────────── */
test("“Saved ✓” comes with the answer, not with the list; the next update goes at once, and one that waits is never called saved", opts, async () => {
  const e = await database(), list = door(), sending = door();
  store.clear();
  await tasks(e);
  const id = row(e, INSPECT).id, line = "#tkSt" + id;
  writes(e, INSPECT, "Two walls are up");
  only("tasks", "select", list);                                                    // the list is read slowly after it
  $("[data-send]").click();
  await until(() => updates(e, INSPECT).includes("Two walls are up"));
  await sleep(60);
  assert.equal(says(line), "Saved ✓");
  writes(e, INSPECT, "Three walls are up");
  $("[data-send]").click();
  await until(() => updates(e, INSPECT).includes("Three walls are up"));
  list.open();
  weak.on = null;
  await sleep(60);
  assert.equal(says(line), "Saved ✓");
  assert.equal($('[data-note="' + id + '"]').value, "");
  // one is on its way: a second press says so, and what is in the box is not called saved
  writes(e, INSPECT, "Four walls are up");
  only("add_task_note", "rpc", sending);
  $("[data-send]").click();
  await settle();
  writes(e, INSPECT, "The fifth waits for lumber");
  $("[data-send]").click();
  assert.match(says(line), /still being sent/);
  weak.on = null;
  sending.open();
  await sleep(60);
  assert.equal(says(line), "Your update is saved. What stands in the box now is not sent yet.");
  assert.equal(keptOf(/taskDraft/).t, "The fifth waits for lumber");
  $("[data-send]").click();
  await until(() => updates(e, INSPECT).includes("The fifth waits for lumber"));
});
test("an error over the list goes with the next thing done there; an update refused because the task is done is shown to copy", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e, "manager", { taskFocus: "999999" });
  const box = $("#tkMsg"), t = row(e, INSPECT);
  assert.match(box.textContent, /no longer here/);
  $('#tkBar [data-tf="open"]').click();
  assert.equal(box.textContent, "");
  box.className = "pj-msg err"; box.textContent = "Not saved.";
  $('#tkBar [data-tf="all"]').click();
  assert.equal(box.textContent, "");
  $('#tkBar [data-tf="open"]').click();
  writes(e, INSPECT, "Two walls are up");
  e.rpc({ uid: admin(e) }, "complete_task", { p_id: t.id, p_version: t.version, p_note: null });
  $("[data-send]").click();
  await until(modal);
  assert.match(modal().textContent, /already complete, so your update was not added/);
  assert.equal(modal().querySelector("textarea").value.includes("Two walls are up"), true);
  answer("Close");
  await until(() => !modal() && !keptKeys().length);
});

/* ── the Change sheet, with a colleague at work ────────────────────── */
test("a colleague's change that comes in while mine is saved is not taken for my typing", opts, async () => {
  const e = await database(), late = door();
  store.clear();
  const s = await tasks(e), id = row(e, INSPECT).id;
  await changing(INSPECT);
  type("#teDesc", "Ring the inspector on Monday");
  only("tasks", "update", late);
  act("save");
  await until(() => row(e, INSPECT).description === "Ring the inspector on Monday");
  e.update({ uid: admin(e) }, "tasks", { priority: "low", category: "Estimate" }, byId(id));
  s.live.tell("tasks", "UPDATE", id);
  await until(() => $("#teCat").value === "Estimate");
  weak.on = null;
  late.open();
  await until(() => !sheet());
  assert.equal(s.said.at(-1).text, "Task saved.");
  assert.deepEqual([row(e, INSPECT).priority, row(e, INSPECT).category, keptKeys().length], ["low", "Estimate", 0]);
});
test("two changes of a colleague, the second while the first one's names are read: the boxes show the newer one", opts, async () => {
  const e = await database(), names = door();
  store.clear();
  const s = await tasks(e), id = row(e, INSPECT).id, other = e.rows.projects.find((p) => p.id !== PID && !p.deleted_at && p.number);
  await changing(INSPECT);
  only("projects", "select", names);
  e.update({ uid: admin(e) }, "tasks", { project_id: other.id, estimate_item_id: null }, byId(id));
  s.live.tell("tasks", "UPDATE", id);
  await settle();
  e.update({ uid: admin(e) }, "tasks", { category: "Estimate", priority: "low" }, byId(id));
  s.live.tell("tasks", "UPDATE", id);
  await settle();
  weak.on = null;
  names.open();
  await until(() => $("#teCat").value === "Estimate");
  assert.equal($("#tePri").value, "low");
  assert.ok($("#teProject").textContent.includes(other.number));
  act("close");
  await until(() => !sheet());
});
test("a change that only takes the time away is kept on the device too", opts, async () => {
  const e = await database();
  store.clear();
  const s = await tasks(e), id = row(e, INSPECT).id;
  e.update({ uid: admin(e) }, "tasks", { due_date: "2027-01-15", due_time: "09:30" }, byId(id));
  await tab.read(s.ctx);
  await settle();
  await changing(INSPECT);
  change("#teTime", "");
  assert.equal(keptOf(/taskEdit/).t, "Due time: No time");
  $("#pjSheet").remove();                                                           // the page was closed over it
  await tasks(e);
  await changing(INSPECT);
  assert.equal($("#teTime").value, "");
  assert.match(says("#teKept"), /here again/);
  act("save");
  await until(() => !sheet());
  assert.deepEqual([row(e, INSPECT).due_time, row(e, INSPECT).due_date], [null, "2027-01-15"]);
});
test("the two pick buttons are named with what they hold", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  await changing(INSPECT);
  for (const [id, label] of [["teProject", "Project"], ["teLine", "Estimate line"]]) {
    const ids = $("#" + id).getAttribute("aria-labelledby").split(" ");
    assert.equal(ids[1], id);
    assert.equal($("#" + ids[0]).textContent, label);
  }
  act("close");
  await until(() => !sheet());
});

/* ── what the device keeps of other words ──────────────────────────── */
test("a new task that waits keeps its project's number, not its name; the name is read again, without an amount", opts, async () => {
  const e = await database();
  store.clear();
  e.update({ uid: admin(e) }, "projects", { name: "Sandbox $7,502.02 frame" }, byId(PID));
  const s = await signIn(e, "manager");
  document.body.innerHTML = "";
  const opened = form.openNewTask({ me: s.me, pickProject: async () => [{ id: PID, internalIDNumber: "A267", projectName: "Sandbox $7,502.02 frame" }] });
  await until(() => $("#tkName") && $$("#tkProjects option").length);
  await settle();
  type("#tkName", "Order the hangers");
  type("#tkProject", $$("#tkProjects option")[0].getAttribute("value"));
  await sleep(20);
  const raw = store.get(keptKeys(/newTask/)[0]);
  assert.ok(!/7,502|Sandbox/.test(raw), raw);
  $("#tkCancel").click();
  await Promise.race([opened, until(modal)]);
  if (modal()) { answer("Throw it away"); await until(() => !modal()); }
  store.clear();
});
test("“Sees prices” is taken away: an amount that stands only in the words of a kept change counts too", opts, async () => {
  store.clear();
  const e = await database(), s = await signIn(e, "manager_prices"), t = row(e, INSPECT), key = words.keyOf(words.TASK_EDIT, s.me, t.id);
  words.type(key, { t: "Estimate line: Beams $7,503.03 set\nTitle: Call first", boxes: { estimate_item_id: "12", title: "Call first" }, base: { estimate_item_id: null, title: INSPECT }, v: t.version, p: PID, pr: true });
  const gone = words.judge(Object.assign({}, s.me, { can_see_prices: false }));
  await until(modal);
  const text = modal().querySelector("textarea").value;
  assert.ok(!/7,503/.test(text) && /Call first/.test(text), text);
  answer("Close");
  assert.equal(await gone, true);
  assert.equal(words.kept(key), null);
  await until(() => !modal());
});

/* ── the form's own line, and where the keyboard goes ──────────────── */
test("the New task form over Open tasks says its own errors in the form, over its buttons, not on the list behind it", opts, async () => {
  const e = await database();
  store.clear();
  await tasks(e);
  $("#tkAddBtn").click();
  await until(() => $("#tkName") && $$("#tkAssign option").length > 1);
  document._dispatch($("#tkForm"), { type: "submit" });
  await settle();
  const over = $(".tk-overlay"), line = over.querySelector(".tk-msg");
  assert.ok(line.textContent.trim().length > 5 && line.className.includes("err"), line.className);
  assert.equal($("#tkMsg").textContent, "");
  assert.equal(new Set($$("[id]").map((n) => n.id)).size, $$("[id]").length, "every id on the page once");
  const form1 = over.querySelector("form"), order = form1.querySelectorAll(".tk-msg, .tk-foot, .tk-body").map((n) => n.className.split(" ")[0]);
  assert.deepEqual(order, ["tk-body", "tk-msg", "tk-foot"].filter((c) => order.includes(c)));
  $("#tkCancel").click();
  await until(() => !$(".tk-overlay"));
});
test("the keyboard after a list is drawn again: the row's first button when its own is gone, the place that is named when no row is left", () => {
  document.body.innerHTML = '<div id="scroll"><div id="list"></div></div><button id="none">Show everything</button>';
  const list = $("#list"), rowHtml = (id, more) => '<div data-log="' + id + '"><button data-dots="' + id + '">⋯</button>' + more + "</div>";
  const put = (html) => redraw(list, html, "data-log", () => $("#none"));
  list.innerHTML = rowHtml(1, '<button data-send="1">Send update</button>') + rowHtml(2, "");
  $("[data-send]").focus();
  put(rowHtml(1, '<button data-send="1">Send update</button>') + rowHtml(2, "") + " ");
  assert.equal(document.activeElement.getAttribute("data-send"), "1");
  put(rowHtml(1, "") + rowHtml(2, ""));
  assert.equal(document.activeElement.getAttribute("data-dots"), "1");
  put(rowHtml(2, ""));
  assert.equal(document.activeElement.getAttribute("data-dots"), "2");
  put('<div class="pj-empty">Nothing</div>');
  assert.equal(document.activeElement.id, "none");
});
test("a row's “⋯” in Activity is named with the first words of its line; without the right to amounts without one", opts, async () => {
  const e = await database();
  store.clear();
  const s = await signIn(e, "manager");
  e.insert({ uid: admin(e) }, "activity", [{ project_id: PID, kind: "note", text: "Beams for $7,504.04 are here\nand more" }]);
  await log.render(s.ctx, place());
  await settle();
  const names = $$("#lgList [data-dots]").map((n) => n.getAttribute("aria-label"));
  assert.ok(names.length > 1 && names.every((n) => /^More about ./.test(n)) && new Set(names).size > 1, names.join("; "));
  assert.ok(names.some((n) => /^More about Beams for .*are here$/.test(n)) && !names.some((n) => /7,504/.test(n)), names.join("; "));
});

/* ── Activity: a send whose note is looked for first ───────────────── */
test("a note is looked for before it is sent again: on a line that does not answer the page says so, and the words stay kept", opts, async () => {
  const e = await database();
  store.clear();
  const s = await signIn(e, "manager");
  await log.render(s.ctx, place());
  await settle();
  weak.on = (t, how) => (t === "activity" ? (how === "insert" ? "lost" : "down") : undefined);
  type("#lgText", "Two joists are short");
  document._dispatch($("#lgBox"), { type: "submit" });
  await until(() => /may have been saved/.test(says("#lgMsg")));
  const never = door();
  only("activity", "select", never);
  document._dispatch($("#lgBox"), { type: "submit" });
  await sleep(SLOW_MS + 200);
  assert.match(says("#lgMsg"), /signal is weak[\s\S]*kept on this device/i);
  assert.deepEqual([keptOf(/noteDraft/).sent.t, says("#lgSent")], ["Two joists are short", "🕓Two joists are shortOn its way…"]);
  weak.on = null;
  never.open();
  await until(() => keptKeys().length === 0);
  assert.deepEqual([$("#lgText").value, says("#lgSent"), e.rows.activity.filter((a) => a.text === "Two joists are short").length], ["", "", 1]);
});
