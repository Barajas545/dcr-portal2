// Open tasks on the project page and what is done to a task there and on My Tasks (site/js/pages/project-tasks.js, task-acts.js,
// task-edit.js, task-form.js; DCR Desktop 2 docs/PORTAL-PARITY.md §2.5, §5.1, §6.1-6.5): the cards and the open to-dos, the
// tick with Undo, "⋯" by the person, the Change sheet with two people at once, handing over, deleting, a new task that is kept
// until it is created. Over the demo database; made-up words only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, place, $, $$, type, change, menu, pick, modal, answer, until, settle, sleep, store, PID } from "./pp1-page-kit.mjs";
const tab = await import("../site/js/pages/project-tasks.js");
const acts = await import("../site/js/pages/task-acts.js");
const form = await import("../site/js/pages/task-form.js");
await import("../site/js/pages/task-edit.js");

const words = await import("../site/js/pages/kept-words.js");
const { signedInHere } = await import("../site/js/kept.js");

const opts = { skip: !available };
const cards = () => $$("#tkList .pt-row").map((n) => { const o = n.querySelector(".pt-name, .pj-log-text"); return o.textContent; });
const card = (words) => { const c = $$("#tkList .pt-row").find((n) => n.textContent.includes(words)); assert.ok(c, words); return c; };
const task = (e, words) => e.rows.tasks.find((t) => t.title.includes(words));
const heads = () => $$("#tkList .pt-h").map((n) => n.textContent.replace(/\s+/g, " "));
const close = () => { const x = $(".mn-x"); if (x) x.click(); };
const keptKeys = () => Array.from(store.keys()).filter((k) => /task|Task/.test(k)).map((k) => k.split(":").filter((x) => !/-/.test(x)).join(":"));
async function open(e, key, more) {
  const s = await signIn(e, key, more);
  s.host = place();
  await tab.render(s.ctx, s.host);
  await settle();
  return s;
}
const INSPECT = "Schedule the framing inspection", SHOOT = "Shoot the framing progress", REVIEW = "Review the change order wording";
const sheet = () => { const n = $("#pjSheet"); return n && !n.hidden ? n : null; };
const act = (a) => $('#pjSheet [data-act="' + a + '"]').click();
async function changing(words) {
  card(words).querySelector("[data-dots]").click();
  pick("Change the task");
  await until(() => $("#teTitle"));
  await settle();
}

test("what is left on the job: the tasks by their day, then the open to-dos, oldest first; Done and All; nobody is offered what they may not do", opts, async () => {
  const e = await database();
  await open(e, "lead");
  assert.deepEqual(heads(), ["Tasks 3", "To-dos from Activity 1"]);
  assert.deepEqual(cards(), [INSPECT, SHOOT, REVIEW, "Study drawings"]);
  assert.match(card(INSPECT).textContent, /Urgent.*Riley Lead · Due tomorrow/);
  assert.equal($$("#tkBar [data-tf]").map((n) => n.textContent).join(" "), "Open (3) Done (0) All (3)");
  card(INSPECT).querySelector("[data-dots]").click();
  assert.deepEqual(menu(), ["Mark complete", "Add an update", "Change the task…", "Hand over…", "Copy", "Open in My Tasks", "Delete the task…"]);
  assert.ok($$(".mn .mn-i").at(-1).classList.contains("danger"), "the dangerous one last, in red");
  close();
  $("[data-tf=done]").click();
  assert.match($("#tkList").textContent, /No task of this project is done yet\..*To-dos that are ticked off are in Activity\./);
  // a field hand: their own task, and the others' only to read
  await open(e, "field");
  assert.equal(card(SHOOT).querySelectorAll("input[data-tk]").length, 1);
  if ($$("#tkList .pt-row").some((n) => n.textContent.includes(INSPECT))) assert.equal(card(INSPECT).querySelectorAll("input[data-tk]").length, 0);
  card(SHOOT).querySelector("[data-dots]").click();
  assert.deepEqual(menu(), ["Mark complete", "Add an update", "Change the task…", "Copy", "Open in My Tasks"], "given to them by somebody else: not theirs to give away or delete");
  close();
  assert.equal($$("#tkList [data-tick]").filter((n) => n.localName === "button").length, 0, "to-dos are ticked by who writes in Activity");
  await open(e, "viewer");
  assert.equal($$("#tkList input[data-tk]").length, 0);
  assert.equal($("#tkAddBtn"), null);
});

test("the tick completes and opens again with Undo; somebody else first is said; an open to-do is ticked off here too", opts, async () => {
  const e = await database();
  const s = await open(e, "manager");
  const box = card(INSPECT).querySelector("input[data-tk]");
  box.click();
  await until(() => s.said.length);
  assert.equal(s.said[0].text, "Done — “" + INSPECT + "”.");
  assert.equal(task(e, INSPECT).status, "done");
  await settle();
  assert.ok(!cards().includes(INSPECT));
  s.said[0].action.run();
  await until(() => cards().includes(INSPECT));
  assert.equal(task(e, INSPECT).status, "open");
  // changed in the office a moment ago
  e.update({ uid: e.rows.profiles.find((p) => p.role === "admin").id }, "tasks", { title: INSPECT + ", early" }, { filters: [{ col: "id", op: "eq", val: task(e, INSPECT).id }] });
  card(INSPECT).querySelector("input[data-tk]").click();
  await until(() => s.said.length > 1);
  assert.match(s.said[1].text, /Someone else changed this task just now/);
  await until(() => cards().includes(INSPECT + ", early"));
  assert.equal(task(e, INSPECT).status, "open");
  card("Study drawings").querySelector("[data-tick]").click();
  await until(() => s.said.length > 2);
  assert.equal(s.said[2].text, "Ticked off — “Study drawings”.");
  assert.ok(s.calls.includes("poke activity"));
  assert.ok(e.rows.activity.find((a) => a.text === "Study drawings").done_at);
});

test("the Change sheet: only what differs is sent; the words are kept until they are saved, over a closed page too", opts, async () => {
  const e = await database();
  store.clear();
  let s = await open(e, "manager");
  await changing(INSPECT);
  const id = task(e, INSPECT).id;
  assert.deepEqual([$("#teTitle").value, $("#teWho").value, $("#tePri").value, $("#teTime").value], [INSPECT, task(e, INSPECT).assigned_to, "urgent", "07:30"]);
  assert.match($("#teProject").textContent, /A267/);
  type("#teTitle", INSPECT + " with the city");
  change("#tePri", "high");
  assert.equal($("#teKept").textContent, "Kept on this device until you save it.");
  assert.equal(words.waitsIn("tasks", s.me, PID), true, "its button wears a dot");
  assert.equal(JSON.parse(store.get("dcr2:taskEdit:" + s.me.id + ":" + id)).t, "Title: " + INSPECT + " with the city\nPriority: High");
  // the page is killed; opened again, the row says so and goes on with it
  $("#pjSheet").remove();
  s = await open(e, "manager");
  assert.match(card(INSPECT).textContent, /A change of this task is not saved yet\./);
  card(INSPECT).querySelector("[data-goon]").click();
  await until(() => $("#teTitle"));
  await settle();
  assert.deepEqual([$("#teTitle").value, $("#tePri").value], [INSPECT + " with the city", "high"]);
  assert.match($("#teKept").textContent, /is here again/);
  let sent = null;
  weak.on = (t, how) => { if (t === "tasks" && how === "update") sent = true; return undefined; };
  act("save");
  await until(() => !sheet());
  assert.ok(sent);
  const row = task(e, "with the city");
  assert.deepEqual([row.id, row.priority, row.due_time.slice(0, 5)], [id, "high", "07:30"]);
  assert.equal(s.said.at(-1).text, "Task saved.");
  assert.equal(keptKeys().length, 0);
  await until(() => cards().includes(INSPECT + " with the city"));
  // thrown away: asked, and gone
  await changing(INSPECT);
  type("#teTitle", "x");
  act("close");
  await until(modal);
  answer("Don't save");
  await until(() => !sheet());
  assert.equal(keptKeys().length, 0);
  // a title is needed
  await changing(INSPECT);
  type("#teTitle", "  ");
  act("save");
  await settle();
  assert.ok(sheet() && $("#esSheetErr").textContent.length > 5);
  type("#teTitle", INSPECT + " with the city");
  act("close");
  await until(() => !sheet());
});

test("two people at once: an untouched box takes the new value, under a touched one stands theirs, and only what differs is asked about", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "manager");
  const lead = e.rows.profiles.find((p) => p.role === "lead"), id = task(e, INSPECT).id;
  const saves = (patch) => { e.update({ uid: lead.id }, "tasks", patch, { filters: [{ col: "id", op: "eq", val: id }] }); s.live.tell("tasks", "UPDATE", id); };
  await changing(INSPECT);
  assert.deepEqual(s.live.views.at(-1), ["task:" + id, true]);
  s.live.show({ [lead.id]: { name: lead.full_name, view: "task:" + id, editing: true } });
  assert.equal($("#teHere").textContent, "Riley is editing this task.");
  type("#teTitle", "Mine");
  change("#teDue", "2027-01-15");
  saves({ title: "Theirs", priority: "low", category: "Estimate" });
  await until(() => !$("#teTitleSaid").hidden);
  assert.deepEqual([$("#teTitle").value, $("#tePri").value, $("#teCat").value, $("#teDue").value], ["Mine", "low", "Estimate", "2027-01-15"]);
  assert.match($("#teTitleSaid").textContent, /^Riley saved “Theirs” here — yours is kept/);
  assert.equal($("#teSaid").textContent, "Riley saved changes to category, priority — shown here.");
  assert.ok($("#tePri").classList.contains("pj-glow"));
  // "Not now" saves nothing
  act("save");
  await until(() => $(".es-choose"));
  assert.equal($$(".es-choice").length, 1, "the title only");
  assert.deepEqual($$(".es-pick").map((n) => n.textContent), ["Riley’sTheirs", "YoursMine"]);
  act("pickNone");
  await settle();
  assert.ok(sheet());
  assert.equal(task(e, "Theirs").id, id);
  // theirs stays, one's own other box is saved
  act("save");
  await until(() => $(".es-choose"));
  $(".es-pick[data-side=theirs]").click();
  await until(() => !sheet());
  const row = e.rows.tasks.find((t) => t.id === id);
  assert.deepEqual([row.title, row.due_date, row.priority], ["Theirs", "2027-01-15", "low"]);
  assert.deepEqual(s.calls.filter((c) => c === "announce").length > 0, true, "the others see the project page again");
  assert.equal(s.live.hears.length, 0, "nothing listens any more");
  // deleted under an open sheet: said, and the words are there to copy at closing
  await until(() => cards().includes("Theirs"));
  await changing("Theirs");
  type("#teDesc", "Ring the inspector first");
  e.delete({ uid: e.rows.profiles.find((p) => p.role === "admin").id }, "tasks", { filters: [{ col: "id", op: "eq", val: id }] });
  s.live.tell("tasks", "DELETE", id);
  await until(() => /deleted this task/.test($("#esSheetErr").textContent));
  assert.equal($("#esSave").disabled, true);
  act("close");
  await until(modal);
  assert.match(modal().querySelector("textarea").value, /Ring the inspector first/);
  answer("Close");
  await until(() => !sheet() && !modal());
});

test("words that hold an amount this person may not see: shown without it, and not changed here", opts, async () => {
  const e = await database();
  const uid = e.rows.profiles.find((p) => p.role === "admin").id;
  e.insert({ uid }, "tasks", { project_id: PID, title: "Collect the deposit of $1,250", description: "Call first", priority: "normal", status: "open" });
  await open(e, "manager");
  await changing("Collect the deposit");
  assert.ok(!/1,250/.test($("#pjSheet").innerHTML) && !/1,250/.test($("#tkList").innerHTML));
  assert.equal($("#teTitle").disabled, true);
  assert.equal($("#teDesc").disabled, false);
  type("#teDesc", "Call before noon");
  act("save");
  await until(() => !sheet());
  const row = task(e, "Collect the deposit");
  assert.deepEqual([row.title, row.description], ["Collect the deposit of $1,250", "Call before noon"], "the amount is still there");
});

test("handing over: to anybody for the office and leads; back to oneself for who made it; an answer that never came is looked up", opts, async () => {
  const e = await database();
  let s = await open(e, "lead");
  card(INSPECT).querySelector("[data-dots]").click();
  pick("Hand over");
  await until(() => menu().length > 3);
  assert.equal(menu().at(-1), "Nobody yet");
  pick("Jordan Field");
  await until(() => s.said.length);
  assert.equal(s.said[0].text, "“" + INSPECT + "” is with Jordan Field now.");
  const field = e.rows.profiles.find((p) => p.role === "field");
  assert.equal(task(e, INSPECT).assigned_to, field.id);
  await until(() => /Jordan Field/.test(card(INSPECT).textContent));
  weak.on = (t, how) => (t === "tasks" && how === "update" ? "lost" : undefined);
  card(INSPECT).querySelector("[data-dots]").click();
  pick("Hand over");
  await until(() => menu().length > 3);
  pick("Nobody yet");
  await until(() => s.said.length > 1);
  assert.equal(s.said[1].text, "“" + INSPECT + "” has no name on it now.");
  weak.on = null;
  // a field hand who made one, given to somebody else since
  const [made] = e.insert({ uid: field.id }, "tasks", { project_id: PID, title: "Bring the ladder back", priority: "low", status: "open", assigned_to: field.id });
  e.update({ uid: e.rows.profiles.find((p) => p.role === "manager").id }, "tasks", { assigned_to: e.rows.profiles.find((p) => p.role === "lead").id }, { filters: [{ col: "id", op: "eq", val: made.id }] });
  s = await open(e, "field");
  card("Bring the ladder back").querySelector("[data-dots]").click();
  assert.ok(menu().includes("Delete the task…"));
  pick("Hand over");
  assert.ok(menu().includes("Take it back") && !menu().some((l) => /Morgan|Riley/.test(l)), JSON.stringify(menu()));
  pick("Take it back");
  await until(() => s.said.length);
  assert.equal(e.rows.tasks.find((t) => t.id === made.id).assigned_to, field.id);
});

test("deleting: asked with the task's words; somebody else's change stops it; then it is gone from the list", opts, async () => {
  const e = await database();
  const s = await open(e, "manager");
  const id = task(e, REVIEW).id, office = e.rows.profiles.find((p) => p.role === "admin").id;
  const ask = async () => { card(REVIEW).querySelector("[data-dots]").click(); pick("Delete the task"); await until(modal); };
  await ask();
  assert.match(modal().textContent, /“Review the change order wording” and its updates will be deleted\. This can't be undone\./);
  answer("Cancel");
  await settle();
  assert.ok(task(e, REVIEW));
  e.update({ uid: office }, "tasks", { description: "New words" }, { filters: [{ col: "id", op: "eq", val: id }] });
  await ask();
  answer("Delete the task");
  await until(() => s.said.length);
  assert.match(s.said[0].text, /Someone changed this task a moment ago, so it was not deleted\./);
  assert.ok(task(e, REVIEW));
  await settle();
  weak.on = (t, how) => (t === "tasks" && how === "delete" ? "lost" : undefined);
  await ask();
  answer("Delete the task");
  await until(() => s.said.length > 1);
  assert.equal(s.said[1].text, "“" + REVIEW + "” was deleted.");
  weak.on = null;
  assert.equal(task(e, REVIEW), undefined);
  await until(() => !cards().includes(REVIEW));
});

test("a new task: kept while it is typed, said on the section until it is created; a lost answer makes it once", opts, async () => {
  const e = await database();
  store.clear();
  let s = await signIn(e, "lead");
  s.ctx.newTask = (o) => form.openNewTask(Object.assign({ me: s.me, project: s.ctx.project }, o));
  place();
  await tab.render(s.ctx, $("#here"));
  await settle();
  $("#tkAddBtn").click();
  await until(() => $("#tkName") && $$("#tkAssign option").length > 1);
  type("#tkName", "Order the hangers");
  type("#tkDue", "2027-02-01");
  assert.equal($("#tkKept").hidden, false);
  $("#tkCancel").click();
  await until(modal);
  assert.match(modal().textContent, /It can wait on this device/);
  answer("Keep it for later");
  await until(() => !$(".tk-overlay"));
  await settle();
  assert.match($("#tkWaits").textContent, /A new task waits on this device, not created yet: Order the hangers/);
  assert.equal(words.waitsIn("tasks", s.me, PID), true);
  $("[data-new-on]").click();
  await until(() => $("#tkName") && $$("#tkAssign option").length > 1);
  assert.deepEqual([$("#tkName").value, $("#tkDue").value], ["Order the hangers", "2027-02-01"]);
  change("#tkAssign", "-");
  await settle();
  weak.on = (t, how) => (t === "tasks" && how === "insert" ? "lost" : undefined);
  $("#tkForm").dispatchEvent({ type: "submit" });
  await until(() => /It was saved/.test(($("#tkSay") || {}).textContent || ""));
  weak.on = null;
  await until(() => !$(".tk-overlay"), 4000);
  assert.equal(e.rows.tasks.filter((t) => t.title === "Order the hangers").length, 1);
  assert.equal(keptKeys().length, 0);
  await until(() => cards().includes("Order the hangers"));
  assert.equal($("#tkWaits").innerHTML, "");
  // thrown away from the section
  store.set("dcr2:newTask:" + s.me.id + ":" + PID, JSON.stringify({ t: "Two\nwords", f: { tkName: "Two" }, at: Date.now() }));
  tab.reload(s.ctx);
  await until(() => $("[data-new-off]"));
  $("[data-new-off]").click();
  await until(() => !$("[data-new-off]"));
  assert.equal(keptKeys().length, 0);
});

test("before a section is opened: what is kept on the device says whether its button wears the dot; the person's own, on this project only", opts, async () => {
  const e = await database(), { ctx } = await open(e, "manager"), me = ctx.me, other = { id: "00000000-0000-4000-8000-0000000000aa" };
  store.clear();
  signedInHere(me.id);
  const says = (who, pid) => ["activity", "tasks", "facts"].map((s) => words.waitsIn(s, who || me, pid || PID));
  assert.deepEqual(says(), [false, false, false]);
  words.type(words.keyOf(words.NOTE, me, PID), { t: "Two more bundles" });
  assert.deepEqual(says(), [true, false, false]);
  words.drop(words.keyOf(words.NOTE, me, PID));
  words.type(words.keyOf(words.NEW_TASK, me, PID), { t: "Bring the ladder" });
  assert.deepEqual(says(), [false, true, false]);
  words.drop(words.keyOf(words.NEW_TASK, me, PID));
  // a change typed in the Change sheet, by the sheet itself
  await changing(INSPECT);
  type("#teTitle", "Schedule the inspection for Friday");
  await until(() => words.waitsIn("tasks", me, PID), "the change is kept");
  assert.deepEqual([says(), says(null, PID + 1), says(other)], [[false, true, false], [false, false, false], [false, false, false]]);
  store.clear();
  assert.deepEqual(says(), [false, false, false]);
});

test("an update: sent once, kept when the line is gone, shown once when it is not allowed any more", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "field");
  card(SHOOT).querySelector("[data-open]").click();
  const id = task(e, SHOOT).id, box = '[data-note="' + id + '"]';
  type(box, "Two walls are up");
  weak.on = (t) => (t === "add_task_note" ? "down" : undefined);
  $("[data-send]").click();
  await until(() => /Your update is kept here/.test($(".tk-add").textContent));
  weak.on = null;
  $("[data-send]").click();
  await until(() => e.rows.task_notes.some((n) => n.text === "Two walls are up"));
  await settle();
  assert.equal($(box).value, "");
  type(box, "Three walls are up");
  e.rows.profiles.find((p) => p.id === s.me.id).role = "viewer";
  $("[data-send]").click();
  await until(modal);
  assert.match(modal().querySelector("textarea").value, /Three walls are up/);
  answer("Close");
  await until(() => !modal());
  await sleep(20);
  assert.equal(keptKeys().length, 0);
  assert.ok(acts.staleRow({ code: "PT404" }) === null && acts.staleRow({ code: "42501" }) === undefined);
});

/* ── amounts: hidden in what comes from the database, never in what the person typed ───────────────────────────────── */
const admin = (e) => e.rows.profiles.find((p) => p.role === "admin").id;
const saved = (e, s, id, patch) => { e.update({ uid: admin(e) }, "tasks", patch, { filters: [{ col: "id", op: "eq", val: id }] }); s.live.tell("tasks", "UPDATE", id); };
test("a person who sees no prices types an amount: their own words stay readable, in a clash and when the task is gone", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "lead"), id = task(e, INSPECT).id;
  await changing(INSPECT);
  type("#teTitle", "Rent the lift at $450.01 a day");
  assert.equal(JSON.parse(store.get(Array.from(store.keys()).find((k) => /taskEdit/.test(k)))).t, "Title: Rent the lift at $450.01 a day");
  e.update({ uid: admin(e) }, "tasks", { title: "Ask the yard for a lift" }, { filters: [{ col: "id", op: "eq", val: id }] });
  act("save");
  await until(() => $(".es-choose"));
  assert.deepEqual($$(".es-pick").map((n) => n.textContent.replace(/^(\w+’s|Yours)/, "")), ["Ask the yard for a lift", "Rent the lift at $450.01 a day"]);
  act("pickNone");
  await settle();
  e.delete({ uid: admin(e) }, "tasks", { filters: [{ col: "id", op: "eq", val: id }] });
  s.live.tell("tasks", "DELETE", id);
  await until(() => $("#esSave").disabled);
  act("close");
  await until(modal);
  assert.match(modal().querySelector("textarea").value, /Rent the lift at \$450\.01 a day/);
  answer("Close");
  await until(() => !sheet() && !modal());
});
test("somebody saves an amount into the box this person is typing in: it is locked, their words stand under it, and are shown once to copy however the sheet ends", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "lead"), id = task(e, INSPECT).id;
  await changing(INSPECT);
  type("#teDesc", "Ask the yard and call first");
  change("#tePri", "low");
  saved(e, s, id, { description: "Agreed with the yard: $7,503.01 a day" });
  await until(() => $("#teDesc").disabled);
  assert.match($("#teDescSaid").textContent, /What you wrote is not in it\. Copy it[^“]*“Ask the yard and call first”/);
  assert.match($("#teDescSaid").parentNode.textContent, /It holds an amount, so it can't be changed here/);
  assert.ok(!/7,503/.test($("#pjSheet").innerHTML));
  const lost = () => Array.from(store.keys()).filter((k) => /taskLost/.test(k)), told = async (words) => {
    const m = await until(modal);
    assert.match(m.textContent, /Not all of it was saved.*What you wrote in “Schedule the framing inspection” \(theirs stays\)|Not all of it was saved/);
    assert.match(m.textContent, /Somebody else saved an amount there that your account does not show, so theirs stays/);
    assert.ok(m.querySelector("textarea").value.includes("Description: " + words), m.querySelector("textarea").value);
    assert.ok(!/7,50\d/.test(m.innerHTML));
    assert.equal(lost().length, 1, "on the device until this box is closed");
    answer("Close");
    await until(() => !modal() && !lost().length);
  };
  assert.equal(lost().length, 1);
  act("save");
  await until(() => !sheet());
  const row = e.rows.tasks.find((t) => t.id === id);
  assert.deepEqual([row.description, row.priority], ["Agreed with the yard: $7,503.01 a day", "low"], "their other box went, this one stayed");
  assert.ok(s.said.some((x) => x.text === "Task saved, but not all of it."), JSON.stringify(s.said));
  await told("Ask the yard and call first");
  // it was the only change: closed with ×, saved with nothing else to save, or the page killed over it
  for (const how of ["close", "save", "killed"]) {
    e.update({ uid: admin(e) }, "tasks", { description: "Call the yard" }, { filters: [{ col: "id", op: "eq", val: id }] });
    await tab.read(s.ctx);
    await settle();
    await changing(INSPECT);
    type("#teDesc", "Call the yard before " + how);
    saved(e, s, id, { description: "Agreed: $7,504.01 a day" });
    await until(() => $("#teDesc").disabled);
    if (how === "killed") { $("#pjSheet").remove(); await open(e, "lead"); } else act(how);
    await told("Call the yard before " + how);
    assert.equal(keptKeys().length, 0);
  }
  // the same when the amount came while the page was closed: what was kept is shown, not put into the box
  await changing(INSPECT);
  change("#tePri", "high");
  const key = Array.from(store.keys()).find((k) => /taskEdit/.test(k)), k = JSON.parse(store.get(key));
  k.boxes.description = "Call the yard on Monday"; k.base.description = "";
  $("#pjSheet").remove();
  store.set(key, JSON.stringify(k));
  await open(e, "lead");
  await changing(INSPECT);
  assert.deepEqual([$("#teDesc").disabled, $("#tePri").value], [true, "high"]);
  assert.match($("#teDescSaid").textContent, /“Call the yard on Monday”/);
  // thrown away, all of it: nothing is shown again
  act("close");
  await until(modal);
  answer("Don't save");
  await until(() => !sheet());
  assert.equal(keptKeys().length, 0);
  await sleep(40);
  assert.ok(!modal() && !lost().length);
});
test("“Sees prices” is taken away: a change typed with prices goes when it holds an amount, shown once without it; others stay", opts, async () => {
  const e = await database();
  store.clear();
  let s = await open(e, "manager_prices");
  assert.equal(s.ctx.prices, true);
  e.update({ uid: admin(e) }, "tasks", { title: "Buy beams $7,501.01 at the yard" }, { filters: [{ col: "id", op: "eq", val: task(e, INSPECT).id }] });
  await tab.read(s.ctx);
  await settle();
  await changing("Buy beams");
  type("#teTitle", "Buy beams $7,501.01 at the yard, call first");
  $("#pjSheet").remove();
  s = await open(e, "manager_prices");
  await changing(REVIEW);
  type("#teDesc", "Two lines are missing");
  $("#pjSheet").remove();
  assert.equal(keptKeys().length, 2);
  assert.equal(await words.judge(s.me), false);
  const gone = words.judge(Object.assign({}, s.me, { can_see_prices: false }));
  await until(modal);
  assert.match(modal().textContent, /your account does not show prices any more/);
  assert.match(modal().querySelector("textarea").value, /Buy beams \(amount hidden\) at the yard, call first/);
  answer("Close");
  assert.equal(await gone, true);
  assert.deepEqual(Array.from(store.keys()).filter((k) => /taskEdit/.test(k)).map((k) => JSON.parse(store.get(k)).t), ["Description: Two lines are missing"]);
  store.clear();
});

test("moved to another project while somebody gives it a line of this one: one question, and the line does not go along", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "manager"), t = task(e, INSPECT);
  e.update({ uid: admin(e) }, "tasks", { estimate_item_id: null }, { filters: [{ col: "id", op: "eq", val: t.id }] });
  await tab.read(s.ctx);
  await settle();
  const line = e.rows.estimate_items.find((i) => i.project_id === PID && !i.deleted_at), other = e.rows.projects.find((p) => p.id !== PID && !p.deleted_at && p.number);
  await changing(INSPECT);
  $("#teProject").click();
  await until(() => menu().length > 2);
  pick(other.number);
  await settle();
  e.update({ uid: admin(e) }, "tasks", { estimate_item_id: line.id }, { filters: [{ col: "id", op: "eq", val: t.id }] });
  act("save");
  await until(() => $(".es-choose"));
  assert.equal($$(".es-choice").length, 1);
  assert.match($(".es-pick[data-side=theirs]").textContent, /A267.* · /);
  $(".es-pick[data-side=mine]").click();
  await until(() => !sheet());
  const row = e.rows.tasks.find((x) => x.id === t.id);
  assert.deepEqual([row.project_id !== PID, row.estimate_item_id], [true, null]);
});

test("a link to a task that is not here is said, once; the rows shown are known by their numbers", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "manager", { taskFocus: "999999" });
  assert.equal($("#tkMsg").textContent, "That task is no longer here, or your account can not see it.");
  assert.ok(cards().length > 1);
  await tab.read(s.ctx);
  await settle();
  const t = task(e, INSPECT), n = e.rows.task_notes.find((x) => e.rows.tasks.some((k) => k.id === x.task_id && k.project_id === PID && k.status !== "done"));
  const todo = e.rows.activity.find((a) => a.project_id === PID && a.todo && !a.done_at);
  assert.deepEqual([tab.shows("tasks", t.id), tab.shows("tasks", 999999), tab.shows("activity", todo.id), tab.shows("activity", 999999),
    tab.shows("task_notes", 999999, { task_id: t.id }), tab.shows("task_notes", n.id, { id: n.id }), tab.shows("task_notes", 999999, { id: 999999 })],
  [true, false, true, false, true, true, false]);
});

test("the keyboard stays where the work is: after a tick on the next card, after a save on the same one", opts, async () => {
  const e = await database();
  store.clear();
  await open(e, "manager");
  const boxes = $$("#tkList [data-tk]"), first = boxes[0], next = boxes[1].getAttribute("data-tk");
  first.focus();
  document._dispatch(Object.assign(first, { checked: true }), { type: "change" });
  assert.equal($$("#tkList [data-tk]")[0].getAttribute("aria-disabled"), "true");
  await until(() => !$$("#tkList [data-tk]").some((n) => n.getAttribute("data-tk") === first.getAttribute("data-tk")));
  await settle();
  assert.deepEqual([document.activeElement.isConnected, document.activeElement.getAttribute("data-tk")], [true, next]);
});
