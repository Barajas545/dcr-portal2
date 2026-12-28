/* Two people saved the same row (site/js/map/merge.js; DCR Desktop 2 docs/PORTAL-PARITY.md §6.1, §7): the Portal and
   Desktop 2 give the same answers. tests/vectors/merge_cases.json is a byte copy of Desktop 2's
   tools/pglite_check/merge_cases.json, compared when Desktop 2 is beside this repo (DCR_DESKTOP2_DIR). */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { sameValue, sameInWindow, theirChanges, mergePlan, saveVersioned, MAX_ATTEMPTS } from "../site/js/map/merge.js";

const HERE = new URL("./vectors/merge_cases.json", import.meta.url);
const CASES = JSON.parse(readFileSync(HERE, "utf8"));
const D2 = path.resolve(process.env.DCR_DESKTOP2_DIR || fileURLToPath(new URL("../../DCR Desktop 2/", import.meta.url)));
const THEIRS = path.join(D2, "tools/pglite_check/merge_cases.json");

test("the cases are Desktop 2's, byte for byte", { skip: !existsSync(THEIRS) && "the shared case file is not on this PC (DCR_DESKTOP2_DIR)" }, () => {
  assert.ok(readFileSync(HERE).equals(readFileSync(THEIRS)));
  assert.deepEqual([CASES.equal.length, CASES.merge.length, CASES.rounds.length], [38, 26, 11]);
});

test("the same value, for the save and for the window", () => {
  for (const c of CASES.equal) {
    assert.equal(sameValue(c.a, c.b), c.same, c.name);
    assert.equal(sameValue(c.b, c.a), c.same, c.name + ", the other way round");
    const window = "same_in_the_window" in c ? c.same_in_the_window : c.same;
    assert.equal(sameInWindow(c.a, c.b), window, c.name + ", in the window");
    assert.equal(sameInWindow(c.b, c.a), window, c.name + ", in the window, the other way round");
  }
});

class Stale extends Error { constructor(now) { super("somebody was first"); this.now = now; } }

/** What Desktop's own test does (merge_run): nothing behind the save, and a person pressing `picks`. */
async function run(base, changes, answers, picks) {
  const sent = [], windows = [], left = answers.slice(), press = picks.slice();
  const out = await saveVersioned({
    base, changes,
    send: async (on, what) => {
      sent.push({ on_version: on.version, changes: what });
      const answer = left.length ? left.shift() : null;
      if (answer) throw new Stale(answer.now);
      return { ...on, ...what };
    },
    staleRow: (e) => e instanceof Stale ? e.now : undefined,
    ask: async (plan) => {
      windows.push({ asks: plan.asks, kept_without_asking: plan.kept, they_also_changed: plan.others });
      const pick = press.length ? press.shift() : "cancel";
      return pick === "cancel" ? null : pick;
    },
  });
  return { sent, windows, end: out.end, row: out.row };
}

test("one refusal: nothing left to save, sent again without asking, or asked - and what each answer sends", async () => {
  for (const c of CASES.merge) {
    const sends = async (...picks) => {
      const again = (await run(c.base, c.changes, [{ now: c.now }], picks)).sent.slice(1);
      return again.length && again[0].on_version === c.now.version ? again[0].changes : null;
    };
    const first = await run(c.base, c.changes, [{ now: c.now }], []);
    let got;
    if (!first.windows.length) got = first.sent.length > 1 ? { outcome: "sent again", sends: await sends() } : { outcome: "already saved" };
    else {
      got = { outcome: "ask", ...first.windows[0], theirs_sends: await sends("theirs"), mine_sends: await sends("mine") };
      if (c.expected.choices) {
        got.choices = [];
        for (const p of c.expected.choices) got.choices.push({ pick: p.pick, sends: await sends(p.pick) });
      }
    }
    assert.deepEqual(got, c.expected, c.name);
  }
});

test("whole saves, round after round, until it is saved, given up or theirs is kept", async () => {
  for (const c of CASES.rounds) {
    const got = await run(c.base, c.changes, c.answers, c.picks);
    assert.deepEqual({ sent: got.sent, windows: got.windows, end: got.end }, c.expected, c.name);
    assert.deepEqual([got.sent.length, got.windows.length], [c.answers.length, c.picks.length], c.name + ": every answer and pick was used");
  }
});

/* The Portal's own rule (the shared cases do not know it): a task's project and its estimate line are one field. */
test("two fields that are one: asked about together by the first one's name, and they leave together", async () => {
  const PAIR = ["project_id", "estimate_item_id"], base = { project_id: 1, estimate_item_id: null, title: "a", version: 1 };
  const plan = (b, changes, now) => { const p = mergePlan(b, changes, now, PAIR); return p.outcome === "ask" ? [p.asks, p.sends("mine"), p.sends("theirs")] : [p.outcome, p.sends]; };
  const move = { project_id: 2, estimate_item_id: null };
  // moved, while somebody gave it a line of the old project: a question, and "mine" never leaves that line on it
  assert.deepEqual(plan(base, move, { ...base, estimate_item_id: 5, version: 2 }), [["project_id"], move, null]);
  // moved, and nothing of the two changed there: they go again together, unasked
  assert.deepEqual(plan(base, move, { ...base, title: "b", version: 2 }), ["sent again", move]);
  // both moved it: one question
  assert.deepEqual(plan(base, { project_id: 2, estimate_item_id: 7 }, { ...base, project_id: 3, estimate_item_id: 9, version: 2 }), [["project_id"], { project_id: 2, estimate_item_id: 7 }, null]);
  // a line picked here, while somebody moved the task: the line alone would be refused, so its project goes with it
  assert.deepEqual(plan(base, { estimate_item_id: 5 }, { ...base, project_id: 3, version: 2 }), [["project_id"], { project_id: 1, estimate_item_id: 5 }, null]);
  // only the line, on both sides, in the same project: the line's own question
  assert.deepEqual(plan(base, { estimate_item_id: 5 }, { ...base, estimate_item_id: 6, version: 2 }), [["estimate_item_id"], { estimate_item_id: 5 }, null]);
  // without a pair nothing is different
  assert.equal(mergePlan(base, { project_id: 2 }, { ...base, estimate_item_id: 5, version: 2 }).outcome, "sent again");
});

test("a row that is gone, another error, and the field that belongs to nobody", async () => {
  const base = { id: 7, version: 3, title: "Nail the walls" };
  const gone = await saveVersioned({ base, changes: { title: "x" }, send: async () => { throw new Stale(null); }, staleRow: (e) => e.now, ask: async () => "mine" });
  assert.equal(gone.end, "not saved");
  assert.equal(gone.row, null);
  await assert.rejects(saveVersioned({ base, changes: { title: "x" }, send: async () => { throw new TypeError("Failed to fetch"); }, staleRow: () => undefined, ask: async () => "mine" }), /Failed to fetch/);
  assert.equal(MAX_ATTEMPTS, 3);
  assert.deepEqual(theirChanges({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }), ["b", "c"]);
  // nothing anybody can put in a row's name reaches the plan: only what the row and the change hold themselves
  const plan = mergePlan({ title: "a" }, { title: "b" }, { title: "c", constructor_name: "x", toString: "y" });
  assert.deepEqual([plan.asks, plan.others], [["title"], []]);
});
