// The section Open tasks' rules and requests (DCR Desktop 2 docs/PORTAL-PARITY.md §2.5 T1, T4, T5, §5.4, §6.2, §6.5): the
// order, who may tick, change, take back and delete, the Change sheet's boxes and columns, a stale save, a lost answer, a
// delete two people race for, the names of a project's estimate lines.
// Made-up demo data only.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../site/js/map/tasks.js";
import * as E from "../site/js/map/task-edit.js";
import { mergePlan, saveVersioned } from "../site/js/map/merge.js";
import { shownWords } from "../site/js/map/shown-words.js";
import * as tasks from "../site/js/repo/tasks.js";
import * as lines from "../site/js/repo/estimate-lines.js";
import { useClient } from "../site/js/repo/_db.js";
import { clearPeople } from "../site/js/repo/people.js";
import { freshEngine, person, clientAs } from "./pages-engine.mjs";

const ME = { id: "u-me", role: "field" }, LEAD = { id: "u-lead", role: "lead" }, VIEW = { id: "u-v", role: "viewer" };
const task = (o) => T.toTask(Object.assign({ id: 1, title: "x", status: "open", priority: "normal", created_by: "u-other", assigned_to: null }, o), { me: "u-me", today: "2026-11-03" });

test("the order: the due day, none last, then the urgency, then the older one; what is done: the last one first", () => {
  const list = [task({ id: 1 }), task({ id: 2, priority: "urgent" }), task({ id: 3, due_date: "2026-11-09" }), task({ id: 4, due_date: "2026-11-01" }), task({ id: 5, due_date: "2026-11-09", priority: "high" }), task({ id: 6 })];
  assert.deepEqual(list.slice().sort(T.byDue).map((t) => t.id), [4, 5, 3, 2, 1, 6]);
  assert.ok(T.overdue(list[3], "2026-11-03") && !T.overdue(list[2], "2026-11-03"));
  const done = [task({ id: 1, status: "done", completed_at: "2026-11-01T10:00:00Z" }), task({ id: 2, status: "done", completed_at: "2026-11-02T10:00:00Z" })];
  assert.deepEqual(done.sort(T.byDoneAt).map((t) => t.id), [2, 1]);
});

test("who may: editors everything; the others tick and change what is theirs, take back or delete what they made; a viewer nothing", () => {
  const mine = task({ assigned_to: "u-me" }), made = task({ created_by: "u-me" }), given = task({ created_by: "u-me", assigned_to: "u-sam" }), other = task({ assigned_to: "u-sam" });
  const say = (me, t) => [T.canWork(me, t), T.canChange(me, t), T.canEditTask(me, t), T.canDeleteTask(me, t)];
  assert.deepEqual(say(ME, mine), [true, true, true, false]);
  assert.deepEqual(say(ME, made), [true, true, true, true]);
  assert.deepEqual(say(ME, given), [true, false, true, true], "it is with somebody else now: to take back, to delete, to write an update - not to tick");
  assert.deepEqual(say(ME, other), [false, false, false, false]);
  [mine, made, given, other].forEach((t) => assert.deepEqual(say(LEAD, t), [true, true, true, true]));
  assert.deepEqual(say(VIEW, Object.assign({}, mine, { assignedTo: "u-v" })), [false, false, false, false]);
  assert.deepEqual(E.assignRule(ME, { assigned_to: "u-me", created_by: "u-x" }), { any: false, nobody: false, taken: false });
  assert.deepEqual(E.assignRule(ME, { assigned_to: "u-sam", created_by: "u-me" }), { any: false, nobody: true, taken: true });
  assert.match(E.problemOf({ title: "x", assigned_to: "u-sam" }, ME, { assigned_to: "u-sam", created_by: "u-me" }).say, /take it back/);
  assert.equal(E.problemOf({ title: "x", assigned_to: "u-me" }, ME, { assigned_to: "u-sam", created_by: "u-me" }), null);
});

test("the boxes and the columns: only what was touched and differs is sent; the time goes with its day, the line with its project", () => {
  const row = { title: "Order hangers", description: "two\r\nlines", project_id: 7, estimate_item_id: 12, category: null, sub_category: null, priority: "high", assigned_to: "u-me",
    due_date: "2026-11-09", due_time: "14:30:00" };
  const b = E.boxesOf(row);
  assert.deepEqual([b.description, b.project_id, b.category, b.due_time], ["two\nlines", "7", "", "14:30"]);
  const all = Object.fromEntries(E.FIELDS.map((k) => [k, true]));
  assert.deepEqual(E.changesOf(b, all, row), {}, "opened and saved: nothing");
  assert.deepEqual(E.changesOf(Object.assign({}, b, { title: "  Order   hangers " }), all, row), {});
  assert.deepEqual(E.changesOf(Object.assign({}, b, { title: "Order nails", priority: "low" }), { title: true }, row), { title: "Order nails" }, "an untouched box is not sent");
  assert.deepEqual(E.changesOf(Object.assign({}, b, { due_date: "", due_time: "" }), { due_date: true }, row), { due_date: null, due_time: null });
  assert.deepEqual(E.changesOf(Object.assign({}, b, { project_id: "8" }), { project_id: true }, row), { project_id: 8, estimate_item_id: null });
  assert.deepEqual(E.changesOf(Object.assign({}, b, { project_id: "8" }), { project_id: true }, Object.assign({}, row, { estimate_item_id: null })), { project_id: 8, estimate_item_id: null }, "said also when it has none: somebody may give it one meanwhile");
  assert.deepEqual(E.changesOf(Object.assign({}, b, { project_id: "8", estimate_item_id: "31" }), { project_id: true, estimate_item_id: true }, row), { project_id: 8, estimate_item_id: 31 }, "one picked in the new project goes along");
  assert.equal(E.columnOf("due_time", "08:15"), "08:15:00");
  const agents = { title: "x", description: "Take the front.\n\nRecurring: weekly-1 · 2026-11-03 · every week" };
  assert.equal(E.boxesOf(agents).description, "Take the front.", "the agents' line is not in the box");
  assert.deepEqual(E.changesOf(Object.assign(E.boxesOf(agents), { description: "Take the back." }), { description: true }, agents),
    { description: "Take the back.\n\nRecurring: weekly-1 · 2026-11-03 · every week" }, "and it is there again when the words are saved");
  assert.deepEqual(E.changesOf(E.boxesOf(agents), { description: true }, agents), {});
  assert.deepEqual(E.changesOf(b, { title: true }, row, Object.assign({}, row, { title: "Order screws" })), { title: "Order hangers" }, "put back to what it was over somebody else's words: a change");
  assert.equal(E.problemOf(Object.assign({}, b, { title: "  " })).field, "title");
  assert.equal(E.problemOf(Object.assign({}, b, { due_date: "" })).say, "Pick the due day first.");
  assert.deepEqual(E.lockedBoxes({ title: "Pay $400", description: "x" }, false), { title: true });
  assert.deepEqual(E.lockedBoxes({ title: "Pay $400" }, true), {});
  const o = { prices: false, today: "2026-11-03", names: { person: (id) => (id === "u-sam" ? "Sam Rivera" : "") } };
  assert.deepEqual([E.sayValue("assigned_to", "u-sam", o), E.sayValue("assigned_to", null, o), E.sayValue("due_date", null, o), E.sayValue("due_time", "14:30:00", o), E.sayValue("priority", "high", o)],
    ["Sam Rivera", "Unassigned", "No due date", "2:30 PM", "High"]);
  assert.doesNotMatch(E.sayValue("title", "Pay $400 to them", o), /400/);
  assert.equal(E.lineLabel({ group: "Walls", name: "Shear walls" }), "Walls · Shear walls");
  assert.equal(E.lineLabel({ group: "walls ", name: "Walls" }), "Walls");
});

async function demo(key) {
  const engine = await freshEngine(new Date());
  const as = async (k) => { const p = await person(k); clearPeople(); useClient(clientAs(engine, p.id)); return p; };
  return { engine, as, who: await as(key) };
}

test("two people on one task: what does not clash is kept and sent again; what does is asked, box by box; nobody's words go unasked", async () => {
  const d = await demo("manager");
  const made = await tasks.create({ title: "Order hangers", projectId: 268, assignedTo: null, priority: "normal" }, d.who);
  const theirs = await tasks.update(made.id, made.version, { title: "Order joist hangers", priority: "urgent" }, d.who);
  await assert.rejects(tasks.update(made.id, made.version, { title: "x" }, d.who), (e) => e.code === "PT409" && e.current.title === "Order joist hangers");
  assert.deepEqual(mergePlan(made, { title: "Order nails", category: "Sales" }, theirs).asks.map((a) => a.field || a), ["title"]);
  const run = (picks) => saveVersioned({ base: made, changes: { title: "Order nails", category: "Sales" },
    send: (base, ch) => tasks.update(made.id, base.version, ch, d.who), staleRow: (e) => (e.code === "PT409" ? e.current : undefined), ask: async () => picks });
  assert.equal((await run(null)).end, "not saved");
  assert.equal((await tasks.row(made.id)).category, null, "asked, not answered: nothing was sent");
  const r = await run({ title: "theirs" });
  assert.deepEqual([r.end, r.row.title, r.row.category, r.row.priority], ["saved", "Order joist hangers", "Sales", "urgent"]);
});

test("hand over, take back, delete - each as the database rules: refused is refused, gone is done, changed meanwhile is said", async () => {
  const d = await demo("lead");
  const field = await person("field"), newhire = await person("newhire");
  let t = await tasks.create({ title: "Pick up the plans", projectId: 268, assignedTo: null, priority: "normal" }, d.who);
  t = await tasks.update(t.id, t.version, { assigned_to: field.id }, d.who);
  assert.equal(t.assigned_to, field.id);
  await d.as("field");
  await assert.rejects(tasks.update(t.id, t.version, { assigned_to: newhire.id }, field), (e) => e.code === "42501");
  await assert.rejects(tasks.update(t.id, t.version, { assigned_to: null }, field), (e) => e.code === "42501", "without a name only a task one made");
  await assert.rejects(tasks.remove(t), (e) => e.code === "42501");
  t = await tasks.update(t.id, t.version, { priority: "high" }, field);
  const own = await tasks.create({ title: "Mine", projectId: 268, assignedTo: field.id, priority: "normal" }, field);
  await d.as("lead");
  await assert.rejects(tasks.remove({ id: t.id, version: 1 }), (e) => e.code === "PT409" && e.current.priority === "high");
  await tasks.remove(t);
  await tasks.remove(t);                                             // gone already: that is what was wanted
  assert.equal(await tasks.row(t.id), null);
  const given = await tasks.update(own.id, own.version, { assigned_to: newhire.id }, d.who);
  await d.as("field");
  await assert.rejects(tasks.complete(given, "", field.id), (e) => e.code === "42501", "made by them, with somebody else: not theirs to tick");
  assert.equal((await tasks.update(own.id, given.version, { assigned_to: field.id }, field)).assigned_to, field.id, "taken back");
});

test("a new task whose answer was lost is looked for, never made twice: this person's, the same title and project, newer than the last one known", async () => {
  const d = await demo("manager");
  const f = { title: "Call the inspector", projectId: 268, assignedTo: null, priority: "normal" };
  const after = await tasks.newestOfMine(d.who);
  assert.equal(await tasks.findCreated(f, d.who, { after }), null);
  const made = await tasks.create(f, d.who);
  assert.equal((await tasks.findCreated(f, d.who, { after })).id, made.id);
  assert.equal((await tasks.findCreated(f, d.who, { after: null })).id, made.id);
  assert.equal(await tasks.findCreated(Object.assign({}, f, { projectId: null }), d.who, { after }), null);
  assert.equal(await tasks.findCreated(f, d.who, { after: made.id }), null);
});
test("… in every column that was sent: the same words for somebody else, for another day or with another urgency are another task", async () => {
  const d = await demo("manager"), lead = await person("lead"), field = await person("field");
  const f = { title: "Turn in the time sheet", description: "By noon", projectId: 268, assignedTo: lead.id, priority: "normal", dueDate: "2027-02-01", dueTime: "09:30", category: "Sales" };
  const after = await tasks.newestOfMine(d.who), made = await tasks.create(f, d.who), found = (more, w) => tasks.findCreated(Object.assign({}, f, more), d.who, w || { after }).then((r) => r && r.id);
  assert.equal(await found({}), made.id);
  for (const other of [{ assignedTo: field.id }, { assignedTo: null }, { dueDate: "2027-02-02" }, { dueTime: "" }, { priority: "high" }, { category: "" }, { description: "" }]) {
    assert.equal(await found(other), null, JSON.stringify(other));
  }
  // the newest one is not known: what the page had seen before, and what is older than the send, is not it
  assert.equal(await found({}, { after: null, since: Date.now() }), made.id);
  assert.equal(await found({}, { after: null, since: Date.now(), seen: made.id }), null);
  assert.ok(tasks.newestSeen() >= made.id, "one it made itself was seen");
  assert.equal(await found({}, { after: null, since: Date.now() + 5 * 60000 }), null);
  // a colleague had it already: it is still the one that was sent
  await tasks.update(made.id, made.version, { assigned_to: field.id, priority: "high" }, d.who);
  assert.equal(await found({}), made.id);
});

test("the estimate lines of a project: their names alone, in the order of its estimates, amounts typed into them masked", async () => {
  const d = await demo("field");
  const rows = d.engine.rows.estimate_items.filter((i) => !i.deleted_at);
  const pid = rows[0].project_id;
  const got = await lines.linesOf(pid, shownWords("line elsewhere", false));
  assert.ok(got.length > 0);
  assert.deepEqual(Object.keys(got[0]).sort(), ["estimate", "group", "id", "name"]);
  const live = new Set(d.engine.rows.estimates.filter((e) => !e.deleted_at && !e.archived_at && e.project_id === pid).map((e) => e.id));
  assert.equal(got.length, rows.filter((i) => live.has(i.estimate_id)).length);
  assert.equal((await lines.lineOf(got[0].id)).id, got[0].id);
  assert.equal(await lines.lineOf(999999), null);
});
