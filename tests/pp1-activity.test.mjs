// The section Activity's rules and requests (DCR Desktop 2 docs/PORTAL-PARITY.md §2.3 A1-A9, §5.4, §6.5): days, kinds,
// the filter over the words as they are shown, what stays in the box after a note went, the company's usual steps, more
// than 1,000 lines, a note whose answer was lost, a to-do made or unmade on the version shown.
// Made-up demo data only.
import test from "node:test";
import assert from "node:assert/strict";
import { toLogLine } from "../site/js/map/activity.js";
import * as V from "../site/js/map/activity-view.js";
import * as N from "../site/js/map/note-steps.js";
import { shownWords } from "../site/js/map/shown-words.js";
import * as activity from "../site/js/repo/activity.js";
import { useClient } from "../site/js/repo/_db.js";
import { clearPeople } from "../site/js/repo/people.js";
import { freshEngine, person, clientAs } from "./pages-engine.mjs";
import { makeClient } from "./pages-stub.mjs";

const NOW = new Date("2026-11-03T18:00:00Z");          // Tuesday, 10 in the morning at the company
const nameOf = (id) => ({ "u-ana": "Ana Torres", "u-sam": "Sam Rivera" })[id] || "";
const L = (id, extra, mask) => toLogLine(Object.assign({ id, kind: "note", text: "n" + id, created_at: "2026-11-03T17:00:00Z", created_by: "u-ana" }, extra), nameOf, mask);

test("days: Today, Yesterday, the date with the days ago of the last week; newest day first, newest line first; no date last", () => {
  const days = V.byDay([L(1, { created_at: "2026-10-05T18:00:00Z" }), L(2, { created_at: null }), L(3), L(4, { created_at: "2026-11-03T17:30:00Z" }),
    L(5, { created_at: "2026-11-02T20:00:00Z" }), L(6, { created_at: "2026-10-31T20:00:00Z" }), L(7, { created_at: "2026-11-03T06:00:00Z" })], NOW);
  assert.deepEqual(days.map((d) => [d.title, d.sub, d.lines.map((l) => l.id)]), [
    ["Today", "", [4, 3]], ["Yesterday", "", [7, 5]], ["Sat Oct 31, 2026", "3 days ago", [6]], ["Mon Oct 05, 2026", "", [1]], ["No date", "", [2]]]);
  assert.equal(V.timeLine(L(3), NOW), "9:00 AM · 1 h ago");
  assert.equal(V.timeLine(L(3, { created_at: "2026-11-03T17:57:00Z" }), NOW), "9:57 AM · 3 min ago");
  assert.equal(V.timeLine(L(3, { created_at: "2026-10-05T18:00:00Z" }), NOW), "11:00 AM");
});

test("the filter: kinds together, open to-dos, every word somewhere in what is shown - and never an amount this person does not see", () => {
  const lines = [L(1, { text: "Order hangers for the deck" }), L(2, { kind: "status", text: "Status: Sent → Approved — signed", from_status: "Sent", to_status: "Approved" }),
    L(3, { kind: "system", text: "Estimate updated", created_by: null }), L(4, { text: "Call the inspector", todo: true }), L(5, { text: "Old to-do", todo: true, done_at: "2026-11-02T18:00:00Z", done_by: "u-sam" })];
  const ids = (f) => lines.filter((l) => V.matches(l, Object.assign({ kinds: [], todos: false, words: [] }, f), NOW)).map((l) => l.id);
  assert.deepEqual(V.countKinds(lines), { note: 3, status: 1, system: 1, todos: 1 });
  assert.deepEqual(ids({}), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids({ kinds: ["status", "system"] }), [2, 3]);
  assert.deepEqual(ids({ todos: true }), [4]);
  assert.deepEqual(ids({ words: V.filterWords(" DECK  hangers ") }), [1]);
  assert.deepEqual(ids({ words: ["ana"] }), [1, 2, 4, 5]);
  assert.deepEqual(ids({ words: V.filterWords("done sam") }), [5]);
  assert.deepEqual(ids({ words: ["approved"] }), [2]);
  const secret = L(9, { text: "They want it for $12,500 in all" }, shownWords("activity", false));
  assert.equal(V.matches(secret, { words: ["12,500"] }, NOW), false);
  assert.ok(V.matches(secret, { words: ["they", "want"] }, NOW));
  assert.equal(V.filtering({ kinds: [], todos: false, words: [] }), false);
  assert.equal(V.statusNote(lines[1]), "signed");
});

test("a note in a message: its first line, shortened", () => {
  assert.equal(V.shortWords("one\ntwo"), "one");
  assert.equal(V.shortWords("x".repeat(80)).length, 60);
});

test("the usual steps: by their words whatever the capitals and spaces; open, done or not there; Add all takes what is missing, once", () => {
  assert.deepEqual(N.stepsOf({ note_steps: ["Study drawings", " study  DRAWINGS ", "", "Send estimate"] }), ["Study drawings", "Send estimate"]);
  assert.deepEqual(N.stepsOf(null), []);
  const notes = [{ id: 3, kind: "note", text: "study drawings", todo: true, done_at: null, created_at: "2026-11-02T10:00:00Z" },
    { id: 2, kind: "note", text: "Study drawings", todo: true, done_at: null, created_at: "2026-11-01T10:00:00Z" },
    { id: 4, kind: "note", text: "Send  estimate", done_at: "2026-11-01T10:00:00Z", created_at: "2026-11-01T10:00:00Z" },
    { id: 5, kind: "status", text: "Follow up estimate" }];
  const st = N.stepStates(["Study drawings", "Send estimate", "Follow up estimate", "Write formal estimate"], notes);
  assert.deepEqual(st.map((s) => [s.text, s.state, s.note && s.note.id]), [["Study drawings", "open", 2], ["Send estimate", "done", 4],
    ["Follow up estimate", "new", null], ["Write formal estimate", "new", null]]);
  assert.deepEqual(N.missingSteps(st, ["follow up ESTIMATE"]), ["Write formal estimate"]);
});

async function demo(key) {
  const engine = await freshEngine(new Date());
  const who = await person(key);
  clearPeople();
  useClient(clientAs(engine, who.id));
  return { engine, who, pid: 268, as: async (k) => { const p = await person(k); clearPeople(); useClient(clientAs(engine, p.id)); return p; } };
}

test("add, look up, mark and tick: a note is a to-do from the start; a lost answer finds it, once; the to-do mark goes on the version shown", async () => {
  const d = await demo("manager");
  const before = await activity.forProject(d.pid, { limit: 5 });
  const n = await activity.addNote(d.pid, "Call the inspector", { todo: true });
  assert.deepEqual([n.todo, n.done, n.logUserName], [true, false, d.who.full_name || d.who.name]);
  const known = Math.max(0, ...before.map((l) => Number(l.id)));
  assert.equal((await activity.findNote(d.pid, "Call the inspector ", { me: d.who.id, after: known })).id, n.id);
  assert.equal(await activity.findNote(d.pid, "Call the inspector", { me: d.who.id, after: n.id }), null, "older ones do not count");
  assert.equal(await activity.findNote(d.pid, "Something else", { me: d.who.id, since: new Date(Date.now() - 60000) }), null);
  const off = await activity.setTodo(n, false);
  assert.deepEqual([off.todo, off.version], [false, n.version + 1]);
  await assert.rejects(activity.setTodo(n, true), (e) => e.code === "PT409" && !!e.current);
  // somebody else's note: not theirs to turn into a to-do (an admin may)
  await d.as("lead");
  await assert.rejects(activity.setTodo(off, true), (e) => e.code === "42501");
  await d.as("admin");
  assert.equal((await activity.setTodo(off, true)).todo, true);
  // a tick somebody else made first is said with their name
  const done = await activity.setDone({ id: n.id, version: 1 }, true, { me: "x" });
  assert.ok(done.already && done.lastByName);
  await d.as("field");
  await assert.rejects(activity.addNote(d.pid, "Not mine to write"), (e) => e.code === "42501");
});

test("the steps of the company and the notes they are judged by: its to-dos, and any note with a step's words", async () => {
  const d = await demo("manager");
  const steps = await activity.steps();
  assert.ok(steps.length >= 5);
  await activity.addNote(d.pid, steps[4]);
  await activity.addNote(d.pid, "A plain note");
  const rows = await activity.stepNotes(d.pid, steps.concat(['He said "wait", then (maybe) not', "back\\slash"]));
  assert.ok(rows.some((r) => r.text === steps[4]) && !rows.some((r) => r.text === "A plain note"));
  const st = N.stepStates(steps, rows);
  assert.equal(st[4].state, "open");
  assert.equal(st.filter((s) => s.state === "new").length, N.missingSteps(st).length);
});

test("more than 1,000 lines come a page at a time, each once", async () => {
  const all = Array.from({ length: 1300 }, (_, i) => ({ id: 1300 - i, project_id: 7, kind: "note", text: "n", created_at: "2026-11-01T00:00:00Z" }));
  const asked = [];
  const client = makeClient({});
  const real = client.from;
  client.from = (t) => {
    if (t !== "activity") return real(t);
    const q = {};
    ["select", "eq", "order"].forEach((k) => { q[k] = () => q; });
    q.range = (a, b) => { asked.push([a, b]); return Promise.resolve({ data: all.slice(a, Math.min(b + 1, a + 1000)), error: null, status: 200 }); };
    return q;
  };
  clearPeople();
  useClient(client);
  const got = await activity.forProject(7, { limit: 1200 });
  assert.deepEqual([got.length, new Set(got.map((l) => l.id)).size, asked], [1200, 1200, [[0, 999], [1000, 1199]]]);
});
