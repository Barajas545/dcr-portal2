// The photo shoot edits, step 2 (DCR Desktop 2 docs/PHOTO-SHOOT-EDITS.md, cited SE): adding, removing and bringing back
// shoots. The page's rules and words (site/js/map/photo.js, site/js/map/shoots.js) and the demo database
// (tools/fake/p10-photo.js, p10-photo-files.js) are held to the shared case file - DCR Desktop 2's
// tools/pglite_check/photo_edit_cases.json, read through DCR_DESKTOP2_DIR (skipped only when it is not there), the file
// the PGlite checks run against the real SQL and DCR Desktop 2 and DCR Agents 2 run too (SE §5: args, preview, actions,
// undo, words) - and to their own checks: the kinds and codes of the migration, the edits flag, the Month without
// removed shoots, the history lines by their exact reason and shape, the adds waiting, the demo's DCR server applying
// the three kinds. Made-up people, plans and shoots only (the case file's, and the demo's).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { available, loadFake } from "./pages-engine.mjs";
import * as M from "../site/js/map/photo.js";
import * as V from "../site/js/map/shoots.js";

const D2 = path.resolve(process.env.DCR_DESKTOP2_DIR || fileURLToPath(new URL("../../DCR Desktop 2/", import.meta.url)));
const CASES = path.join(D2, "tools", "pglite_check", "photo_edit_cases.json");
const MIGRATION = path.join(D2, "supabase", "migrations", "20261116000100_photo_shoot_edits.sql");
const noCases = !existsSync(CASES) && "the shared case file is not on this PC (DCR_DESKTOP2_DIR)";
const noFake = !available && "the demo database (tools/fake) is not here";
const C = noCases ? null : JSON.parse(readFileSync(CASES, "utf8"));
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {}) : v);
const eq = (a, b, msg) => assert.deepEqual(canon(a), canon(b), msg);

/* ── the case file's world on the page's side: rows as the mirror holds them, mapped by map/photo.js ── */

const PLAN_ID = 7;
/** the plan's row: the case file's defaults, a case's keys over them (each key whole) */
function planRow(over) {
  const p = Object.assign({}, C.plan, over || {});
  const ms = {};
  for (const [k, m] of Object.entries(p.milestones || {})) {
    ms[k] = { date: m.date, source: m.source, confirmed: m.confirmed, firm: !!m.date && m.confirmed === true && m.source === "admin" };
  }
  return { id: PLAN_ID, rev: 500, milestones_rev: 500, status: p.status, project_code: p.code, project_label: p.label, title: p.title, city: null,
    photographer_name: p.photographer.name, photographer_profile_id: p.photographer.profile, photographer_source: p.photographer.source,
    milestones: ms, shoot_days: [], lead_days: p.lead_days, series: [] };
}
function shootRow(x, i) {
  return Object.assign({ id: i + 1, plan_id: PLAN_ID, local_id: i + 1, key: x.key, seq: x.seq, phase: x.phase, name: x.name, anchor: x.anchor,
    offset_days: x.offset_days, fixed_date: x.anchor === "fixed" ? x.planned_date : null, planned_date: x.planned_date, window_days: 0, status: x.status,
    auto_skipped: false, pin_day: null, series: null, n: 0, announced_for: x.announced_for || null, done_at: x.done_at || null,
    done_source: x.done_source || null, done_note: x.done_note === undefined ? null : x.done_note,
    // (its My Tasks task: the words section's made-up task_id as the mirror gives it, else one for a case's task)
    task_id: x.task_id !== undefined ? x.task_id : x.task ? 9000 + i : null, brief: {}, history: [], rev: 400 },
  x.brief ? { brief: x.brief } : {});
}
const plan = (over) => M.toPlan(planRow(over));
const shootsOf = (list) => (list || []).map((x, i) => M.toShoot(shootRow(x, i)));
/** a person of the case file as photo_my_access() answers them (their key is their profile id here) */
function access(key) {
  const p = C.people[key];
  const ph = (p.team || []).includes("photographer");
  const mk = (p.team || []).includes("marketing");
  const admin = p.role === "admin";
  return M.toAccess({ admin, photographer: ph, marketing: mk, default_photographer: false, can_edit: admin || ph, can_read: admin || ph || mk });
}
const NOW = () => new Date(C.now);
const changeOf = (x) => M.toChange(Object.assign({ plan_id: PLAN_ID, requested_at: x.done_at || C.now }, x), NOW());

/* ── the page's side ── */

test("the kinds are the migration's kind check (its two-line form), the new codes have words, and edits is true only for a true key", { skip: !existsSync(MIGRATION) && "the step 2 migration is not on this PC (DCR_DESKTOP2_DIR)" }, () => {
  const src = readFileSync(MIGRATION, "utf8");
  const m = /add constraint photo_changes_kind_check\s+check \(kind in \(([^)]*)\)\)/.exec(src);
  assert.ok(m, "the kind check");
  eq(Array.from(m[1].matchAll(/'([a-z_]+)'/g)).map((x) => x[1]).sort(), M.KINDS.slice().sort(), "map/photo.js KINDS");
  assert.deepEqual(M.EDIT_KINDS.slice(), ["add", "remove", "bring_back"]);
  for (const code of ["pc_too_old", "task_done", "sending", "has_files", "not_removed", "not_yet", "too_many_added", "not_in_plan"]) {
    assert.ok(M.REFUSAL_CODES.includes(code), code + " has words");
    assert.notEqual(M.refusalText(code), "The shoot schedule cannot make that change.", code);
  }
  assert.equal(M.toPcStatus({ online: true, edits: true }).edits, true);
  for (const v of [false, "true", 1, null, undefined]) assert.equal(M.toPcStatus({ online: true, edits: v }).edits, false, JSON.stringify(v));
  assert.equal(M.toPcStatus({}).edits, false, "an older database answers no key: false");
});

test("the shared case file's actions: Add, Move, Mark done, Remove and Bring back offered or refused with their words, the note under the actions, and whether the Add sheet picks Yes ahead (shootActions, addAllowed, alreadyShotAsk)", { skip: noCases }, () => {
  assert.equal(C.version >= 1, true);
  assert.ok(C.actions.length >= 20, "the cases");
  for (const c of C.actions) {
    const p = plan(c.plan);
    const [s] = shootsOf([c.shoot]);
    const a = access(c.me);
    // (from v10, the cleanup after review round 4) files.hold: what else keeps its handed-in files from being in - the
    // phone reads it from the shoot's photo_drive_status (filesHold), here as the case gives it
    const got = M.shootActions(s, p, a, { pending: c.pending ? { id: 1 } : null, files: { completion: c.files.completion }, sending: c.files.open_hand_in,
      media: c.files.media, edits: c.edits, hold: c.files.hold });
    const add = M.addAllowed(p, a, M.toPcStatus({ edits: c.edits }));
    const ask = M.alreadyShotAsk(p, c.me, c.add_day, C.today);
    const want = c.expected;
    eq({ add, move: got.move, done: got.done, remove: got.remove, bring_back: got.bringBack, note: got.note, yes_ahead: ask.yesAhead },
      { add: want.add, move: want.move, done: want.done, remove: want.remove, bring_back: want.bring_back, note: want.note, yes_ahead: want.yes_ahead }, c.name);
    // the line the sheet shows under its actions: a note that is Remove's refusal names the hidden Remove (step 2's review
    // round 3, SE §2.10); Move's refusal as the case gives it
    const removes = !!want.note && want.move.ok && !want.remove.ok && want.remove.why === want.note;
    assert.equal(M.noteLine(got), removes ? M.REMOVE_OFF + want.note.charAt(0).toLowerCase() + want.note.slice(1) : want.note, c.name + ": the line");
  }
  assert.ok(C.actions.filter((c) => c.expected.note && c.expected.move.ok && !c.expected.remove.ok && c.expected.remove.why === c.expected.note).length >= 2,
    "Remove's notes");
  assert.ok(C.actions.some((c) => c.expected.note && !c.expected.move.ok && !c.expected.remove.ok && c.expected.remove.why === c.expected.note),
    "a gate's note that is Remove's refusal too (a plan that is done): never named as Remove's");
});

test("the shared case file's files facts (from v11, cleanup 2): what the phone knows of a shoot's files from its photo_drive_status - the completion, a hand-in still open, its photos, raw files and videos (filesFacts), and what holds them besides their copy on its way: each place a folder leaves DCR Photo & Video, a files problem, from v15 a copy into it open or stopped (filesHold); it reads no rollup row", { skip: noCases }, () => {
  if (C.version < 11) return;                    // (an older case file has no section: the actions rows give files.hold)
  const rows = C.files_facts;
  assert.ok(Array.isArray(rows), "the section");
  const status = rows.filter((c) => "status" in c);
  assert.ok(status.length >= 15, "the status rows");
  assert.deepEqual(rows.filter((c) => !("status" in c)).map((c) => "rollup" in c), rows.filter((c) => !("status" in c)).map(() => true),
    "every other row is a folder's rollup (DCR Desktop 2's drawer closed - the phone reads none)");
  for (const c of status) {
    const ff = M.filesFacts(c.status);
    eq({ completion: ff.completion, sending: ff.sending, media: ff.media, hold: M.filesHold(c.status) }, c.expected, c.name);
  }
  // every hold has a row (from v15, step 2's fix of review round 8, a copy open or stopped: "copying"), and each place a
  // folder leaves DCR Photo & Video in both states
  eq(Array.from(new Set(status.map((c) => c.expected.hold))).sort(),
    (C.version >= 15 ? ["copying", "files_problem", "folder_gone", null] : ["files_problem", "folder_gone", null]).sort());
  if (C.version >= 15) {
    // the copy's rows: an open one and a stopped one beside files already in, and a problem said first
    const copying = status.filter((c) => c.status.files && c.status.files.state === "copying");
    eq(copying.map((c) => [c.status.uploads.map((u) => u.state).sort().join(" "), c.expected.hold]).sort(),
      [["abandoned sealed", "copying"], ["abandoned sealed", "files_problem"], ["open sealed", "copying"]].sort(), "the v15 rows");
  }
  const gone = new Set();
  for (const c of status) for (const k of ["folder", "job", "root"]) {
    const st = (c.status[k] || {}).drive_state || (c.status[k] || {}).state;
    if (st === "missing" || st === "trashed") gone.add(k + " " + st);
  }
  eq(Array.from(gone).sort(), ["folder missing", "folder trashed", "job missing", "job trashed", "root missing", "root trashed"]);
});

test("the shared case file's undo cases: the change a shoot's Undo offers (undoFor - a move ended by a later applied remove or bring back of one of its shoots, never a job date change)", { skip: noCases }, () => {
  for (const c of C.undo) {
    const p = plan(c.plan);
    const shoots = shootsOf(c.shoots);
    const changes = c.changes.map(changeOf);
    for (const [key, id] of Object.entries(c.expected.undo_for)) {
      const s = shoots.find((x) => x.key === key);
      const u = V.undoFor(changes, s, c.me, access(c.me), NOW(), { shoots, plan: p });
      assert.equal(u ? u.id : null, id, c.name + ": " + key);
    }
  }
});

test("the shared case file's words: the history lines (by the reason and the shape, exact), the titles and their finished toasts, the status lines, a removed shoot's status and closed line, the sheets, the refusals, the preview lines, the shoots already on that day, can_undo, the edits words and the waiting box", { skip: noCases }, () => {
  const W = C.words;
  const today = C.today;
  for (const c of W.history) {
    const [l] = V.historyLines({ history: M.toShoot({ history: [c.entry] }).history }, today);
    eq({ when: l.when, text: l.text, meta: l.meta, reason: l.reason }, c.expected, c.name);
  }
  const p = plan();
  for (const c of W.titles) {
    const shoots = shootsOf(c.shoots);
    const base = changeOf(Object.assign({ id: 31, status: "new" }, c.change));
    assert.equal(M.changeTitle(base, { shoots, plan: p, today }), c.expected.title, c.name + ": the title");
    for (const f of c.finished) {
      const row = Object.assign({ id: 31 }, c.change, { status: f.state === "expired" ? "expired" : f.state, done_at: "2026-11-12T19:00:00Z",
        result: f.state === "applied" ? { outcome: "applied", words: c.expected.pc_words } : null,
        error: f.state === "refused" ? { code: f.code, message: "The office computer's own sentence." } : null });
      const got = V.finishedText(changeOf(row), { plan: p, shoots, today });
      assert.equal(got && got.text, f.text, c.name + ": " + f.state + (f.code ? " " + f.code : ""));
    }
  }
  for (const c of W.status_lines) {
    for (const kind of c.changes) {
      const st = M.changeStatusText(changeOf({ id: 32, kind, args: {}, status: "applied", result: c.result }), { now: NOW() });
      eq({ text: st.text, words: st.words }, c.expected, c.name + ": " + kind);
    }
  }
  for (const c of W.removed) {
    const [s] = shootsOf([c.shoot]);
    const chip = M.shootChips(s, p, today)[0];
    eq({ status: M.statusText(s), closed_line: V.doneLine(s, today) }, c.expected, c.name);
    eq([chip.text, chip.title], [c.expected.status, c.expected.closed_line], c.name + ": the chip (its tooltip the closed line)");
  }
  for (const c of W.chips) {
    const [s] = shootsOf([c.shoot]);
    if (c.agents === "Removed") assert.equal(M.shootChips(s, p, today)[0].text, "Removed", c.name);
  }
  for (const c of W.sheets) {
    const [s] = shootsOf([c.shoot]);
    eq(V.sheetWords(c.sheet, s), c.expected, c.name);
  }
  for (const c of W.refusals) {
    // (status: a remove's shoot's - done is done by its add, which its files keep done; from v6)
    assert.equal(M.refusalText(c.code, { where: "request", kind: c.kind, name: c.name, to: c.to, today, status: c.status }), c.expected,
      c.code + " " + c.kind + (c.status ? " " + c.status : ""));
  }
  for (const c of W.preview_lines) {
    const w = M.previewWords({ kind: "add", today, args: { name: "Roof sheathing", to: c.to }, moved: [], stays: [], passed: [], replan: [], needs_office: false,
      refused: null, add: { name: "Roof sheathing", to: c.to, done: c.heads_up === "done", heads_up: c.heads_up, same_day: [] } },
    { plan: plan(c.lead_days === undefined ? {} : { lead_days: c.lead_days }), today });
    eq([w.add.line, w.summary, w.unknown], [c.expected, c.expected, []], c.heads_up + " " + c.to);
  }
  for (const c of W.same_day) {
    const w = M.previewWords({ kind: "add", today, args: {}, refused: null, add: { name: "Roof sheathing", to: today, done: true, heads_up: "done", same_day: c.same_day } },
      { plan: p, today });
    assert.equal(w.add.sameDayText, c.expected);
  }
  for (const c of W.can_undo) {
    const u = M.canUndo(changeOf({ id: 33, kind: c.kind, args: {}, status: "applied", requested_by: "lou", done_at: "2026-11-12T18:00:00Z", result: { outcome: "applied" } }),
      "lou", access("lou"), NOW());
    eq(u, { ok: false, why: c.expected }, c.kind);
  }
  // (v8, step 2's review round 3) a removed shoot's facts: its Day in the past tense - never its grace, Late or what it
  // waits for - and no Follows (the sheet leaves the row out: the pages test); what a move leaves where it is: a removed
  // shoot reads Removed, one the office skipped Skipped
  assert.ok(W.facts.length >= 4 && W.stays.length >= 2, "the v8 rows");
  for (const c of W.facts) {
    const [s] = shootsOf([c.shoot]);
    eq(V.dayLine(s, p, today), { day: c.expected.day, window: "", late: false }, c.name);
    assert.equal(c.expected.follows, null, c.name + ": no Follows");
    // (v15, step 2's fix of review round 8) the chips of its sheet's chip row (and of its Agenda and By job rows): Removed,
    // never the Firm job date it followed - the plan's Framing start is Firm (the list_day / list_follows cells are DCR
    // Desktop 2's List's; the phone's row has no Follows)
    if (C.version >= 15) eq(M.shootChips(s, p, today).map((x) => x.text), c.expected.chips, c.name + ": its chips");
  }
  if (C.version >= 15) {
    assert.ok(W.facts.some((c) => p.milestones[c.shoot.anchor] && p.milestones[c.shoot.anchor].firm), "a row follows a Firm job date");
    assert.ok(W.facts.every((c) => Array.isArray(c.expected.chips)), "every v15 facts row has its chips");
  }
  for (const c of W.stays) {
    const [s] = shootsOf([c.shoot]);
    const w = M.previewWords({ kind: "move_later", today, args: { shoot: "progress-1", to: "2026-11-20" }, moved: [], stays: [{ key: c.shoot.key, reason: c.reason }],
      passed: [], replan: [], needs_office: false, refused: null }, { plan: p, shoots: [s], today });
    eq([w.stays.map((x) => x.text), w.unknown], [[c.expected], []], c.name);
  }
  assert.equal(M.EDITS_OFF_TEXT, W.edits_off);
  assert.equal(M.refusalText("pc_too_old"), W.edits_off);
  assert.equal(M.addAllowed(p, access("lou"), { edits: false }).why, W.edits_off);
  assert.deepEqual([V.WAITING_TITLE, V.WAITING_CANCEL, M.changeTitle(changeOf(Object.assign({ id: 34, status: "new" }, W.waiting_box.change)), { plan: p, today })],
    [W.waiting_box.title, W.waiting_box.cancel, W.waiting_box.item]);
  // (v10, the cleanup after review round 4) the question before a waiting change is cancelled, by kind: an add's says no
  // shoot is added (the page asks it: the pages test)
  assert.ok(Array.isArray(W.cancel_confirm) && W.cancel_confirm.some((c) => c.kind === "add") && W.cancel_confirm.some((c) => c.kind !== "add"), "the v10 rows");
  for (const c of W.cancel_confirm) eq(V.cancelConfirm(c.kind), { title: c.title, text: c.text, ok: c.ok, keep: c.keep }, "cancel_confirm " + c.kind);
});

test("the shared case file's done_sheet (v16, step 2's fix of review round 9; SE §2.10's Mark done… sheet row): the sheet's last line names a task on My Tasks only when the shoot has one - an open shoot with its task and with none, a removed shoot told and never told (doneSheetLine)", { skip: noCases }, () => {
  if (C.version < 16) return;                    // (an older case file has no section)
  const rows = C.words.done_sheet;
  assert.ok(Array.isArray(rows) && rows.length >= 4, "the section");
  assert.ok(rows.some((c) => c.shoot.task_id) && rows.some((c) => !c.shoot.task_id), "with a task and without one");
  assert.ok(rows.some((c) => c.shoot.done_source === "removed" && !c.shoot.task_id), "a removed shoot never told");
  for (const c of rows) {
    const [s] = shootsOf([c.shoot]);
    assert.equal(V.doneSheetLine(s), c.expected.line, c.name);
  }
  // (the constants the page and the rows share; a skipped shoot - not removed - keeps the OneDrive edition's word
  // whatever its task: the written limit of SE §18 round 9)
  assert.equal(V.DONE_SHEET_TEXT, rows.find((c) => c.shoot.task_id && c.shoot.status !== "skipped").expected.line);
  const [sk] = shootsOf([{ key: "progress-3", name: "Framing progress #3", seq: 3003, phase: "framing_progress", anchor: "framing_start", offset_days: 14,
    planned_date: "2026-11-19", status: "skipped", done_source: "office", done_at: "2026-11-10T18:00:00Z" }]);
  assert.equal(V.doneSheetLine(sk), "This marks the skipped shoot done and sends its files to marketing. Its task on My Tasks stays closed.");
});

test("the shared case file's previews, put into words: every refusal and heads_up has words, the kind's own line (never 'Nothing moves'), the shoots already on that day", { skip: noCases }, () => {
  let n = 0;
  for (const c of C.preview) {
    if (!c.expected || c.expected.raises) continue;
    const shoots = shootsOf(c.shoots);
    const p = plan(c.plan);
    const kind = c.change.kind;
    const obj = c.expected[kind];
    const pv = Object.assign({ plan_id: PLAN_ID, rev: 500, today: C.today, kind, args: c.change.args, moved: [], stays: [], passed: [], replan: [], needs_office: false },
      { refused: c.expected.refused, [kind]: obj });
    const w = M.previewWords(pv, { plan: p, shoots, today: C.today });
    assert.deepEqual(w.unknown, [], c.name + ": every code has words");
    assert.equal(w.ok, c.expected.refused === null, c.name);
    if (w.refused) assert.notEqual(w.refused.text, "The shoot schedule cannot make that change.", c.name);
    if (!w.refused) assert.notEqual(w.summary, "Nothing moves", c.name);
    if (obj && kind === "add") {
      assert.equal(w.add.headsUp, obj.heads_up, c.name);
      assert.match(w.add.line, /^Added (as done )?on [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}(, \d{4})? - /, c.name);
      assert.equal(w.add.sameDay.length, obj.same_day.length, c.name);
    }
    if (obj && kind === "remove") assert.equal(w.remove.key, obj.key, c.name);
    if (obj && kind === "bring_back") assert.equal(w.bringBack.to, obj.to, c.name);
    n += 1;
  }
  assert.ok(n >= 60, n + " previews worded");
  const tooFar = C.preview.find((c) => c.change.kind === "add" && c.expected.refused === "too_far" && c.change.args.to < C.today);
  assert.equal(M.previewWords({ kind: "add", args: tooFar.change.args, refused: "too_far", add: tooFar.expected.add }, { plan: plan(), today: C.today }).summary,
    "That day is more than 60 days ago.", "the add's too_far 60 days back");
});

/* ── the page's side: its own checks ── */

const pl = () => M.toPlan({ id: 7, rev: 120, status: "active", project_label: "A000T9 Sample house", photographer_name: "Pat Lens", photographer_profile_id: "u-pat",
  photographer_source: "team", milestones: {}, shoot_days: [0, 1, 2, 3, 4, 5], lead_days: 3 });
let sid = 0;
const sh = (over) => M.toShoot(Object.assign({ id: ++sid, plan_id: 7, key: "s" + sid, seq: 1000, phase: "special", name: "Shoot " + sid, anchor: "fixed",
  offset_days: 0, planned_date: "2026-11-19", window_days: 0, status: "planned", history: [], rev: 100 }, over || {}));
const removed = (over) => sh(Object.assign({ status: "skipped", done_source: "removed", done_note: "Removed by Pat: wrong day", done_at: "2026-11-10T18:00:00Z" }, over || {}));

test("a removed shoot comes off the Month (never drawn there, not even muted) and stays in the Agenda's folded Done & closed; an added shoot never says 'Day picked by hand'", () => {
  const p = pl();
  const list = [sh({ key: "a", planned_date: "2026-11-19" }), removed({ key: "r", planned_date: "2026-11-19" }), removed({ key: "r2", planned_date: null }),
    sh({ key: "added-1", planned_date: "2026-11-20", pin_day: "2026-11-20" }), sh({ key: "pinned", planned_date: "2026-11-20", pin_day: "2026-11-20" })];
  const g = M.monthGrid("2026-11", [p], list, "2026-11-12");
  const all = g.weeks.flat().flatMap((c) => c.entries.map((e) => e.shoot.key)).concat(g.undated.map((e) => e.shoot.key));
  assert.deepEqual(all.sort(), ["a", "added-1", "pinned"]);
  const closed = M.agenda([p], list, "2026-11-12").groups.find((x) => x.key === "closed");
  assert.deepEqual([closed.folded, closed.entries.map((e) => e.shoot.key).sort()], [true, ["r", "r2"]]);
  const chips = (s) => M.shootChips(s, p, "2026-11-12").map((c) => c.key);
  assert.deepEqual([chips(list[3]), chips(list[4])], [["status"], ["status", "pinned"]]);
  assert.deepEqual([M.isAdded(list[3]), M.isAdded(sh({ key: "shoot-added-1" })), M.isAdded(sh({ key: "added" }))], [true, false, false], "the people's key only");
  const st = M.shootChips(list[1], p, "2026-11-12")[0];
  assert.deepEqual([st.text, st.cls, st.title], ["Removed", "skipped", "Removed Tue Nov 10 by Pat - wrong day"]);
  assert.equal("title" in M.shootChips(list[0], p, "2026-11-12")[0], false, "only a removed shoot's chip carries a tooltip");
  assert.equal(M.statusText(sh({ status: "skipped", auto_skipped: true })), "Skipped - its day had passed");
  assert.equal(M.statusText(sh({ status: "skipped", done_source: "admin" })), "Skipped", "the office's Skip stays Skipped");
});

test("the history lines: an add, a remove and a bring back by their exact reason AND shape; every other entry keeps today's line", () => {
  const line = (h) => V.historyLines({ history: M.toShoot({ history: [Object.assign({ at: "2026-11-12T19:00:00Z", source: "shoot page", by: "Pat" }, h)] }).history },
    "2026-11-12")[0];
  assert.deepEqual([line({ from: null, to: "2026-11-19", reason: "added" }).text, line({ from: null, to: "2026-11-09", reason: "added as done" }).text],
    ["Added for Thu Nov 19", "Added as done for Mon Nov 9"]);
  assert.deepEqual([line({ from: "2026-11-19", to: "2026-11-23", reason: "added" }).text, line({ from: "2026-11-19", to: null, reason: "added" }).text],
    ["Moved Thu Nov 19 → Mon Nov 23", "Took off Thu Nov 19"], "an add has no from");
  assert.deepEqual([line({ from: "2026-11-19", to: null, reason: "removed: rain" }).text, line({ from: "2026-11-19", to: null, reason: "removed: rain" }).reason],
    ["Removed from Thu Nov 19", "rain"]);
  assert.deepEqual([line({ from: "2026-11-19", to: null, reason: "removedx" }).text, line({ from: "2026-11-19", to: "2026-11-20", reason: "removed" }).text],
    ["Took off Thu Nov 19", "Moved Thu Nov 19 → Fri Nov 20"], "never by a prefix; a remove has no to");
  assert.deepEqual([line({ from: "2026-11-19", to: "2026-11-19", reason: "brought back" }).text, line({ from: null, to: null, reason: "brought back: rain" }).text],
    ["Brought back for Thu Nov 19", "Changed"], "a bring back to the same day is shown; one with no day keeps today's line");
});

test("Remove's day is the one it was on when asked (its expect, else its preview); touches reads an add's and a remove's result; the add's days; the preview's signature covers the new objects; sentDiffers points an add to the waiting box", () => {
  const p = pl();
  const s = sh({ key: "progress-3", name: "Framing progress #3", planned_date: "2026-11-26" });
  const c = (o) => M.toChange(Object.assign({ id: 9, plan_id: 7, kind: "remove", args: { shoot: "progress-3" }, target_key: "progress-3", status: "new",
    requested_at: "2026-11-12T18:00:00Z" }, o), new Date("2026-11-12T20:00:00Z"));
  const ctx = { shoots: [s], plan: p, today: "2026-11-12" };
  assert.equal(M.changeTitle(c({ preview: { remove: { from: "2026-11-19" } } }), ctx), "Remove “Framing progress #3” from Thu Nov 19", "the preview's day");
  assert.equal(M.changeTitle(c({ expect: { shoot: { planned_date: "2026-11-18" } }, preview: { remove: { from: "2026-11-19" } } }), ctx),
    "Remove “Framing progress #3” from Wed Nov 18", "the expect first");
  assert.equal(M.changeTitle(c({}), ctx), "Remove “Framing progress #3” from Thu Nov 26", "else the shoot's day");
  assert.equal(M.changeTitle(c({ preview: { remove: { from: null } } }), ctx), "Remove “Framing progress #3” from the schedule", "an undated shoot");
  assert.equal(M.changeTitle(M.toChange({ kind: "add", args: { name: "Deck [amount]", to: "2026-11-19" } }), ctx), "Add “Deck [amount]” on Thu Nov 19", "as the database keeps it");
  assert.ok(!/\$|1,200/.test(M.changeTitle(M.toChange({ kind: "add", args: { name: "Deck $1,200", to: "2026-11-19" } }), ctx)), "an amount typed any way is masked");
  const added = M.toChange({ id: 10, plan_id: 7, kind: "add", args: { name: "X", to: "2026-11-19" }, status: "applied", result: { outcome: "applied",
    added: [{ key: "added-1", to: "2026-11-19" }] } });
  const gone = M.toChange({ id: 11, plan_id: 7, kind: "remove", args: { shoot: "q" }, status: "applied", result: { outcome: "applied", removed: [{ key: "added-2" }] } });
  assert.deepEqual([V.touches(added, sh({ key: "added-1" })), V.touches(added, sh({ key: "added-9" })), V.touches(gone, sh({ key: "added-2" }))], [true, false, true]);
  assert.deepEqual(V.bounds("add", "2026-11-12"), { min: "2026-09-13", max: "2027-11-12" }, "60 days back to a year ahead");
  assert.deepEqual(V.bounds("bring_back", "2026-11-12"), { min: "2026-11-12", max: "2027-11-12" }, "a bring back: today on");
  const base = { kind: "add", refused: null, add: { to: "2026-11-14", done: false, heads_up: "quiet", same_day: [{ key: "a", status: "planned" }] } };
  const sig = V.previewSig(base);
  const variant = (f) => { const x = JSON.parse(JSON.stringify(base)); f(x); return V.previewSig(x); };
  for (const [what, f] of [["heads_up", (x) => { x.add.heads_up = "now"; }], ["done", (x) => { x.add.done = true; }], ["to", (x) => { x.add.to = "2026-11-15"; }],
    ["a shoot already on that day done", (x) => { x.add.same_day[0].status = "done"; }], ["another shoot that day", (x) => { x.add.same_day.push({ key: "b", status: "planned" }); }]]) {
    assert.notEqual(variant(f), sig, what);
  }
  assert.equal(variant((x) => { x.add.same_day[0].name = "renamed"; x.add.same_day[0].id = 4; }), sig, "names and ids are not what was shown");
  const rm = { kind: "remove", refused: null, remove: { key: "a", from: "2026-11-19", status: "planned" } };
  assert.notEqual(V.previewSig(rm), V.previewSig(Object.assign({}, rm, { remove: Object.assign({}, rm.remove, { status: "announced" }) })));
  const bb = { kind: "bring_back", refused: null, bring_back: { key: "a", to: "2026-11-23" } };
  assert.notEqual(V.previewSig(bb), V.previewSig(Object.assign({}, bb, { bring_back: { key: "a", to: "2026-11-24" } })));
  assert.match(V.sentDiffers({ kind: "add", summary: "x" }).text, /cancel it under Waiting for the office computer while it waits\.$/);
  assert.match(V.sentDiffers({ kind: "move_one", summary: "x" }).text, /cancel it on the shoot while it waits\.$/);
});

test("the adds waiting: mine, open, of kind add, oldest first, one job's for By job; what the sheets send (moveArgs: the why at most 180, the note at most 400, the name whole)", () => {
  const now = new Date("2026-11-12T20:00:00Z");
  const ch = (o) => M.toChange(Object.assign({ plan_id: 7, kind: "add", status: "new", requested_by: "u-pat", args: { name: "X", to: "2026-11-19" } }, o), now);
  const list = [ch({ id: 1, requested_at: "2026-11-12T19:00:00Z" }), ch({ id: 2, requested_at: "2026-11-12T18:00:00Z" }), ch({ id: 3, requested_at: "2026-11-12T17:00:00Z", plan_id: 8 }),
    ch({ id: 4, requested_at: "2026-11-12T17:00:00Z", status: "taken" }), ch({ id: 5, requested_at: "2026-11-12T17:00:00Z", status: "applied" }),
    ch({ id: 6, requested_at: "2026-11-12T17:00:00Z", requested_by: "u-kim" }), ch({ id: 7, requested_at: "2026-11-12T17:00:00Z", kind: "move_one" }),
    ch({ id: 8, requested_at: "2026-11-01T17:00:00Z" })];
  assert.deepEqual(V.waitingAdds(list, "u-pat").map((c) => c.id), [3, 4, 2, 1], "an expired one (8 days untaken) is not waiting");
  assert.deepEqual(V.waitingAdds(list, "u-pat", 7).map((c) => c.id), [4, 2, 1]);
  assert.deepEqual(V.waitingAdds(list, null), []);
  const long = "w".repeat(200);
  assert.equal(M.moveArgs({ kind: "remove", shoot: "a", reason: long }).args.reason.length, 180);
  assert.equal(M.moveArgs({ kind: "bring_back", shoot: "a", to: "2026-11-23", reason: long }).args.reason.length, 180);
  assert.equal(M.moveArgs({ kind: "move_one", shoot: "a", to: "2026-11-23", reason: long }).args.reason.length, 200, "a move's stays 200");
  assert.equal(M.moveArgs({ kind: "add", name: "n", to: "2026-11-23", note: "n".repeat(500) }).args.note.length, 400);
  assert.equal(M.moveArgs({ kind: "add", name: "n".repeat(90), to: "2026-11-23" }).args.name.length, 90, "the database cuts the name, after its scrub");
  assert.deepEqual(M.moveArgs({ kind: "add", name: " Roof \n sheathing ", to: "2026-11-23", note: "  " }), { kind: "add", args: { name: "Roof sheathing", to: "2026-11-23", done: false } });
  assert.deepEqual(M.moveArgs({ kind: "remove", shoot: "a", reason: "  " }), { kind: "remove", args: { shoot: "a" } });
  // the Add sheet's question: today only, Yes picked ahead only for the plan's photographer
  const p = pl();
  assert.deepEqual(M.alreadyShotAsk(p, "u-pat", "2026-11-12", "2026-11-12"), { ask: true, done: true, yesAhead: true });
  assert.deepEqual(M.alreadyShotAsk(p, "u-kim", "2026-11-12", "2026-11-12"), { ask: true, done: null, yesAhead: false });
  assert.deepEqual(M.alreadyShotAsk(p, "u-pat", "2026-11-09", "2026-11-12"), { ask: false, done: true, yesAhead: false }, "a passed day is added as done");
  assert.deepEqual(M.alreadyShotAsk(p, "u-pat", "2026-11-13", "2026-11-12"), { ask: false, done: false, yesAhead: false });
  assert.deepEqual([V.addNoteLabel(true), V.addNoteLabel(false)], ["What's in it", "What to shoot"]);
  // (cleanup 2, review round 5; SE §2.3, §2.10's row "The screens' Add sheet on a passed day") where a done add's files go
  // is said once: the passed day's note only while the preview shows no line that says it, as DCR Desktop 2's
  // add_passed_note_shown and DCR Agents 2's dialog
  assert.equal(V.ADD_PASSED, "A day that has passed is added as done - " + M.ADD_HAND_IN);
  assert.equal(M.ADD_HAND_IN, "hand in its files from the shoot's Files");
  const T0 = "2026-11-12", PAST = "2026-11-09";
  const wordsOf = (heads, to) => M.previewWords({ kind: "add", args: { name: "Wall check", to, done: heads === "done" },
    add: { name: "Wall check", to, done: heads === "done", heads_up: heads, same_day: [] }, moved: [], stays: [], passed: [], replan: [] }, { plan: p, shoots: [], today: T0 });
  const doneLine = wordsOf("done", PAST);
  assert.equal(doneLine.summary, "Added as done on " + M.dayText(PAST, T0) + " - " + M.ADD_HAND_IN, "the done line says it");
  const refusedWords = M.previewWords({ kind: "add", args: { name: "Wall check", to: PAST, done: true }, refused: "too_many_added" }, { plan: p, shoots: [], today: T0 });
  assert.ok(refusedWords.refused && refusedWords.summary.indexOf(M.ADD_HAND_IN) === -1, "a refusal: no hand-in words");
  assert.deepEqual([
    V.addPassedNoteShown(PAST, T0, null, ""),                        // still checking, or a piece missing: no line yet
    V.addPassedNoteShown(PAST, T0, refusedWords, ""),                // a refusal says no hand-in
    V.addPassedNoteShown(PAST, T0, null, "No connection - the preview could not be made."),
    V.addPassedNoteShown(PAST, T0, doneLine, "No connection - the preview could not be made."),   // an error over old words
    V.addPassedNoteShown(PAST, T0, wordsOf("later", "2026-11-20"), ""),  // the line of a later day picked before
    V.addPassedNoteShown(PAST, T0, doneLine, ""),                    // the done line: said there, so the note goes
    V.addPassedNoteShown(T0, T0, null, ""),                          // today (Yes or Not yet): no passed-day note
    V.addPassedNoteShown("2026-11-13", T0, null, ""),
    V.addPassedNoteShown("", T0, null, ""),
  ], [true, true, true, true, true, false, false, false, false]);
  // the files read's facts for Remove's words: an open hand-in sends, the photos, raw files and videos handed in are files
  // (the counted files less the documents confirmed, as DCR Desktop 2's files_facts)
  assert.deepEqual(M.filesFacts({ completion: "closed_files", uploads: [{ state: "sealed" }, { state: "open" }], files: { counted: 5, photos: 3, videos: 1, others: 1 } }),
    { completion: "closed_files", sending: true, media: 4 });
  assert.deepEqual(M.filesFacts(null), { completion: null, sending: false, media: 0 });
  assert.deepEqual(M.filesFacts({ uploads: [{ state: "abandoned" }], files: { counted: 2, photos: 0, videos: 0, others: 2 } }), { completion: null, sending: false, media: 0 },
    "documents alone, a copy given up");
  assert.deepEqual(M.filesFacts({ uploads: [{ state: "abandoned" }], files: { counted: 0, photos: 0, videos: 0, others: 0 } }), { completion: null, sending: false, media: 0 },
    "a copy given up with its photos recorded and never counted: the Remove sheet's preview says it (has_files)");
  assert.equal(M.filesFacts({ files: { counted: "x", others: -1 } }).media, 0, "counts that do not read");
});

test("the Remove sheet's three intros (SE §2.10, step 2's review round 1): an open shoot with its task on My Tasks, one with none yet (its heads-up not gone), an added shoot done by its add", () => {
  const back = "It stays in the job's history, and you can bring it back.";
  assert.equal(V.sheetWords("remove", sh({ name: "Framing progress #3", status: "announced", announced_for: "2026-11-19", task_id: 7 })).intro,
    "Take “Framing progress #3” off the schedule? No more reminders go for it and its task on My Tasks closes. " + back);
  assert.equal(V.sheetWords("remove", sh({ name: "Framing progress #3", status: "planned", task_id: null })).intro,
    "Take “Framing progress #3” off the schedule? No more reminders go for it. " + back, "no task closes there");
  assert.equal(V.sheetWords("remove", sh({ key: "added-2", name: "Roof sheathing", status: "done", done_source: "admin", done_note: "Added as done by the office",
    done_at: "2026-11-09T20:00:00Z", task_id: 7 })).intro, "Take “Roof sheathing” off the schedule? " + back);
});

test("the files handed in and still on their way count (step 2's review round 1): a photo sealed and not in OneDrive yet refuses Bring back and Remove with has_files, as DCR Desktop 2 and the database do", () => {
  const p = pl();
  const pat = M.toAccess({ admin: false, photographer: true, marketing: false, default_photographer: true, can_edit: true, can_read: true });
  // photo_drive_status of a shoot whose one photo was handed in and sealed, still on its way to OneDrive: nothing confirmed
  // yet (photos and videos count only what is in OneDrive), completion null (a removed shoot's "its files are in OneDrive"
  // waits for them)
  const st = { completion: null, shoot_status: "skipped", uploads: [{ id: 1, state: "sealed" }],
    files: { state: "waiting", counted: 1, confirmed: 0, waiting: 1, photos: 0, videos: 0, others: 0 } };
  const ff = M.filesFacts(st);
  assert.deepEqual(ff, { completion: null, sending: false, media: 1 });
  const acts = (s) => M.shootActions(s, p, pat, { pending: null, files: st, edits: true, sending: ff.sending, media: ff.media });
  // a removed shoot: no Bring back (the database's bring back says has_files), no Mark done until its files are in, no note -
  // its refused Bring back says Mark done's why, the one way back (step 2's fix of review round 6)
  const r = acts(removed({ key: "roof-walk" }));
  assert.deepEqual([r.bringBack, r.done.ok, r.move.ok, r.remove.ok, r.note], [{ ok: false, why: M.REMOVED_DONE_WAITING }, false, false, false, ""]);
  // an open shoot: Remove refused with those words, and the words are the note under the actions (Move offered)
  const o = acts(sh({ key: "lot-walk" }));
  assert.deepEqual([o.move.ok, o.remove, o.note], [true, { ok: false, why: "It has files handed in - mark it done instead." }, "It has files handed in - mark it done instead."]);
  // an added shoot done by its add (a passed day, its card sealed and waiting): Remove refused has_files (the request's
  // 400) - it is done already, so it stays done (step 2's review round 2)
  const d = acts(sh({ key: "added-1", status: "done", done_source: "shoot page", done_note: "Added as done by Pat", done_at: "2026-11-09T20:00:00Z",
    planned_date: "2026-11-09" }));
  assert.deepEqual([d.remove, d.note], [{ ok: false, why: "It has files handed in - it stays done." }, "A shoot that is done is not moved."]);
  // once the photo is in OneDrive: the removed shoot's completion closed_files, Mark done… brings it back done
  const inSt = Object.assign({}, st, { completion: "closed_files", files: Object.assign({}, st.files, { state: "confirmed", confirmed: 1, waiting: 0, photos: 1 }) });
  const inFf = M.filesFacts(inSt);
  const r2 = M.shootActions(removed({ key: "roof-walk" }), p, pat, { files: inSt, edits: true, sending: inFf.sending, media: inFf.media });
  assert.deepEqual([r2.bringBack.ok, r2.done.ok, inFf.media], [false, true, 1]);
});

test("a removed shoot's words (step 2's review round 3, SE §2.10): its refused Mark done… says how to get there, its day in the past tense, Removed - stays; the note under the actions names the hidden Remove", () => {
  const p = pl();
  const pat = M.toAccess({ admin: false, photographer: true, marketing: false, default_photographer: true, can_edit: true, can_read: true });
  const mk = M.toAccess({ admin: false, photographer: false, marketing: true, default_photographer: false, can_edit: false, can_read: true });
  const acts = (s, o, a) => M.shootActions(s, p, a || pat, Object.assign({ pending: null, files: { completion: null }, edits: true }, o));
  const r = removed({ key: "roof-walk" });
  // Mark done…: bring it back first; its files on their way: once they are in; in: offered - and a change waiting holds it,
  // with no files handed in too (step 2's fix of review round 7: never "Bring it back first…" beside a Bring back… refused
  // for that change)
  eq([acts(r, {}).done, acts(r, { media: 1 }).done, acts(r, { files: { completion: "closed_files" }, media: 2 }).done,
    acts(r, { files: { completion: "closed_files" }, media: 2, pending: { id: 1 } }).done, acts(r, { pending: { id: 1 } }).done],
  [{ ok: false, why: M.REMOVED_DONE }, { ok: false, why: M.REMOVED_DONE_WAITING }, { ok: true, why: "" },
    { ok: false, why: "A change of that shoot is already waiting for the office computer." },
    { ok: false, why: "A change of that shoot is already waiting for the office computer." }]);
  eq([M.REMOVED_DONE, M.REMOVED_DONE_WAITING], ["Bring it back first, or hand in its files to mark it done.",
    "Its files are still on their way to OneDrive - mark it done once they are in."]);
  // the office computer before 2.4.0 changes nothing for Mark done…; marketing reads only; an office skip keeps Move's words
  eq([acts(r, { edits: false }).done.why, acts(r, {}, mk).done.why, acts(sh({ status: "skipped", done_source: "admin", done_note: "Not needed" }), {}).done.why],
    [M.REMOVED_DONE, "Marketing reads the shoot schedule only.", "That shoot is done, skipped or missed."]);
  // its day: the one it was on, in the past tense - never its grace, Late or what it waits for
  eq([V.dayLine(removed({ planned_date: "2026-11-19", window_days: 2 }), p, "2026-11-12"), V.dayLine(removed({ planned_date: "2026-11-02" }), p, "2026-11-12"),
    V.dayLine(removed({ planned_date: null, anchor: "house_complete" }), p, "2026-11-12")],
  [{ day: "Was Thu Nov 19", window: "", late: false }, { day: "Was Mon Nov 2", window: "", late: false }, { day: "Had no date yet", window: "", late: false }]);
  eq(V.dayLine(sh({ planned_date: "2026-11-19", window_days: 2 }), p, "2026-11-12"), { day: "Thu Nov 19", window: "Up to 2 days later - until Sat Nov 21", late: false },
    "an open shoot as before");
  // what a move leaves where it is: Removed - stays (the database says skipped), an office skip Skipped - stays
  const off = sh({ key: "office-skip", name: "Office skip", status: "skipped", done_source: "admin", done_note: "Not needed" });
  const gone = removed({ key: "gone", name: "Gone shoot" });
  const w = M.previewWords({ kind: "move_later", args: { shoot: "x", to: "2026-11-20" }, refused: null, moved: [], passed: [], replan: [],
    stays: [{ key: "gone", reason: "skipped" }, { key: "office-skip", reason: "skipped" }] }, { plan: p, shoots: [gone, off], today: "2026-11-12" });
  eq(w.stays.map((x) => x.text), ["Gone shoot: Removed - stays", "Office skip: Skipped - stays"]);
  // the note under the actions: Remove's refusal names the Remove that is hidden; Move's refusal and none as before
  const o = sh({ key: "lot-walk" });
  eq([M.noteLine(acts(o, { media: 1 })), M.noteLine(acts(o, { sending: true })), M.noteLine(acts(o, {})),
    M.noteLine(acts(sh({ status: "done", done_source: "shoot page", done_note: "Marked done by Pat" }), { media: 1 })), M.noteLine(acts(r, { media: 1 })),
    M.noteLine(null)],
  ["Remove from the schedule… is off: it has files handed in - mark it done instead.",
    "Remove from the schedule… is off: its files are still being sent - wait for them, then mark it done.", "", "A shoot that is done is not moved.", "", ""]);
  assert.equal(acts(o, { media: 1 }).note, "It has files handed in - mark it done instead.", "shootActions' note stays the reason (the case file's)");
  // a gate's note is Remove's refusal too (a plan in review): it is the gate's, never named as Remove's
  const rv = M.shootActions(o, Object.assign({}, p, { status: "review" }), pat, { pending: null, files: { completion: null }, edits: true, media: 1 });
  eq([rv.remove.why, M.noteLine(rv)], ["Only the shoots of an active or paused job can change.", "Only the shoots of an active or paused job can change."]);
});

test("a removed shoot's Move… and its files held (the cleanup after review round 4, SE §2.2, §2.10): Move says how it comes back, never \"done, skipped or missed\"; Mark done… says what holds its files - read from the shoot's photo_drive_status (filesHold)", () => {
  const p = pl();
  const pat = M.toAccess({ admin: false, photographer: true, marketing: false, default_photographer: true, can_edit: true, can_read: true });
  const mk = M.toAccess({ admin: false, photographer: false, marketing: true, default_photographer: false, can_edit: false, can_read: true });
  const acts = (s, o, a) => M.shootActions(s, p, a || pat, Object.assign({ pending: null, files: { completion: null }, edits: true }, o));
  const r = removed({ key: "roof-walk" });
  eq([M.REMOVED_MOVE, M.REMOVED_DONE_HOLD], ["A removed shoot is not moved - bring it back on a new day with Bring back…",
    { folder_gone: "Its folder left DCR Photo & Video - ask the office to put it back, then mark it done.", files_problem: "Its files need a look first - see Files.",
      // (step 2's fix of review round 8) a copy into it open or stopped
      copying: "A copy of its files isn't finished - see Files, then mark it done." }]);
  // Move…: how it comes back - also before 2.4.0; while a change of it waits, that change's words (step 2's fix of review
  // round 6); with its files handed in, Mark done…'s why while they are on their way (round 6), Bring back's own has_files
  // once they are in; an office skip, a done shoot and marketing as before
  eq([acts(r, {}).move, acts(r, { pending: { id: 1 } }).move, acts(r, { edits: false }).move, acts(r, { media: 1 }).move,
    acts(r, { files: { completion: "closed_files" }, media: 2 }).move, acts(r, {}, mk).move.why,
    acts(sh({ status: "skipped", done_source: "admin", done_note: "Not needed" }), {}).move.why, acts(sh({ status: "done" }), {}).move.why],
  [{ ok: false, why: M.REMOVED_MOVE }, { ok: false, why: "A change of that shoot is already waiting for the office computer." }, { ok: false, why: M.REMOVED_MOVE },
    { ok: false, why: M.REMOVED_DONE_WAITING }, { ok: false, why: "It has files handed in - mark it done instead." },
    "Marketing reads the shoot schedule only.", "That shoot is done, skipped or missed.", "A shoot that is done is not moved."]);
  // what holds handed-in files: its folder, its job's folder or the root gone (moved out, or in OneDrive's recycle bin); a
  // files problem (the files' state, or problem files); else nothing
  const st = (o) => Object.assign({ completion: null, root: { state: "found" }, folder: { drive_state: "found" }, job: { drive_state: "found" },
    files: { state: "confirmed", counted: 2, others: 0, problem: 0 } }, o);
  eq([M.filesHold(st({ folder: { drive_state: "missing" } })), M.filesHold(st({ folder: { drive_state: "trashed" } })),
    M.filesHold(st({ job: { drive_state: "missing" } })), M.filesHold(st({ root: { state: "trashed" } })),
    M.filesHold(st({ files: { state: "problem", counted: 2 } })), M.filesHold(st({ files: { state: "confirmed", counted: 2, problem: 1 } })),
    M.filesHold(st({ folder: { drive_state: "missing" }, files: { state: "problem", problem: 2 } })), M.filesHold(st({})),
    M.filesHold(st({ files: { state: "waiting", counted: 2 } })), M.filesHold(st({ folder: null, job: null })), M.filesHold(null)],
  ["folder_gone", "folder_gone", "folder_gone", "folder_gone", "files_problem", "files_problem", "folder_gone", null, null, null, null]);
  // Mark done… of a removed shoot with files handed in and not in: from the status the sheet read, or o.hold; only with
  // files (no files: bring it back first), and never once they are in
  const gone = st({ folder: { drive_state: "missing" } });
  eq([acts(r, { files: gone, media: 2 }).done.why, acts(r, { files: st({ files: { state: "problem", problem: 1, counted: 2 } }), media: 2 }).done.why,
    acts(r, { files: st({ files: { state: "waiting", counted: 2 } }), media: 2 }).done.why, acts(r, { files: gone }).done.why,
    acts(r, { media: 2, hold: "folder_gone" }).done.why, acts(r, { media: 2, hold: "toString" }).done.why,
    acts(r, { files: Object.assign({}, gone, { completion: "closed_files" }), media: 2 }).done.ok],
  [M.REMOVED_DONE_HOLD.folder_gone, M.REMOVED_DONE_HOLD.files_problem, M.REMOVED_DONE_WAITING, M.REMOVED_DONE, M.REMOVED_DONE_HOLD.folder_gone,
    M.REMOVED_DONE_WAITING, true]);
  // Bring back… stays refused there, with Mark done…'s why (step 2's fix of review round 6); an open shoot's actions never
  // read the hold
  eq(acts(r, { files: gone, media: 2 }).bringBack, { ok: false, why: M.REMOVED_DONE_HOLD.folder_gone });
  eq(acts(sh({ key: "lot-walk" }), { files: gone, media: 2 }).done, { ok: true, why: "" });
});

test("a removed shoot comes back one way (step 2's fix of review round 6, SE §2.10's Move… row; DCR Desktop 2's shoot_actions): its Move… and its Bring back… say Mark done…'s why while that is refused for its files (held, or on their way), has_files once Mark done… is offered, a change waiting's words with none handed in - never \"mark it done instead\" beside a refused Mark done…", () => {
  const p = pl();
  const pat = M.toAccess({ admin: false, photographer: true, marketing: false, default_photographer: true, can_edit: true, can_read: true });
  const acts = (s, o) => M.shootActions(s, p, pat, Object.assign({ pending: null, files: { completion: null }, edits: true }, o));
  const r = removed({ key: "roof-walk" });
  const st = (o) => Object.assign({ completion: null, root: { state: "found" }, folder: { drive_state: "found" }, job: { drive_state: "found" },
    files: { state: "confirmed", counted: 2, others: 0, problem: 0 } }, o);
  const no = (why) => ({ ok: false, why });
  const yes = { ok: true, why: "" };
  const WAIT = "A change of that shoot is already waiting for the office computer.";
  const HAS = "It has files handed in - mark it done instead.";
  const OFF = M.refusalText("pc_too_old");
  const H = M.REMOVED_DONE_HOLD;
  const waiting = { id: 1 };
  // [the case, the shoot's files and its change, Mark done…, Move…, Bring back…]
  const rows = [
    ["its files on their way", { media: 1 }, no(M.REMOVED_DONE_WAITING), no(M.REMOVED_DONE_WAITING), no(M.REMOVED_DONE_WAITING)],
    ["its folder moved out", { files: st({ folder: { drive_state: "missing" } }), media: 2 }, no(H.folder_gone), no(H.folder_gone), no(H.folder_gone)],
    ["its job's folder deleted", { files: st({ job: { drive_state: "trashed" } }), media: 2 }, no(H.folder_gone), no(H.folder_gone), no(H.folder_gone)],
    ["the root moved out", { files: st({ root: { state: "missing" } }), media: 2 }, no(H.folder_gone), no(H.folder_gone), no(H.folder_gone)],
    ["its files with a problem", { files: st({ files: { state: "problem", counted: 2, others: 0, problem: 1 } }), media: 2 },
      no(H.files_problem), no(H.files_problem), no(H.files_problem)],
    ["the hold given", { media: 2, hold: "files_problem" }, no(H.files_problem), no(H.files_problem), no(H.files_problem)],
    ["its files in OneDrive", { files: { completion: "closed_files" }, media: 2 }, yes, no(HAS), no(HAS)],
    ["its files in OneDrive, an old office computer", { files: { completion: "closed_old_pc" } }, yes, no(HAS), no(HAS)],
    ["its files in OneDrive and a change waiting", { files: { completion: "closed_files" }, media: 2, pending: waiting }, no(WAIT), no(WAIT), no(WAIT)],
    // (step 2's fix of review round 7) a change waiting holds every way back, whatever its files: all three say it
    ["its files on their way and a change waiting", { media: 1, pending: waiting }, no(WAIT), no(WAIT), no(WAIT)],
    ["no files and a change waiting", { pending: waiting }, no(WAIT), no(WAIT), no(WAIT)],
    ["no files", {}, no(M.REMOVED_DONE), no(M.REMOVED_MOVE), yes],
    ["no files, before 2.4.0", { edits: false }, no(M.REMOVED_DONE), no(M.REMOVED_MOVE), no(OFF)],
    ["its files on their way, before 2.4.0", { media: 1, edits: false }, no(M.REMOVED_DONE_WAITING), no(M.REMOVED_DONE_WAITING), no(OFF)],
  ];
  for (const [name, o, done, move, bring] of rows) {
    const x = acts(r, o);
    eq({ done: x.done, move: x.move, bring: x.bringBack, note: x.note, line: M.noteLine(x) }, { done, move, bring, note: "", line: "" }, name);
    // never "mark it done instead" beside a refused Mark done…, never "bring it back" beside a refused Bring back…
    if (!x.done.ok) assert.notEqual(x.move.why, HAS, name + ": Move");
    if (!x.done.ok) assert.notEqual(x.bringBack.why, HAS, name + ": Bring back");
    // (before 2.4.0 Move… still says how it comes back, Bring back… the update's words: SE §2.10's choice)
    if (!x.bringBack.ok && x.bringBack.why !== OFF) assert.notEqual(x.move.why, M.REMOVED_MOVE, name + ": Move points at a refused Bring back…");
  }
  // an office skip and an open shoot keep their words (Move's not_open; Bring back's not_removed)
  const off = sh({ status: "skipped", done_source: "admin", done_note: "Not needed" });
  eq([acts(off, { media: 1 }).move.why, acts(off, { pending: waiting }).move.why, acts(sh({ key: "lot-walk" }), { media: 1 }).bringBack.why],
    ["That shoot is done, skipped or missed.", "That shoot is done, skipped or missed.", "That shoot was not removed from the schedule."]);
});

test("while a change of a removed shoot waits, every way back waits for it (step 2's fix of review round 7, SE §2.10's Mark done… and Move… rows; DCR Desktop 2's shoot_actions): its Mark done…, Move… and Bring back… all say that change's words whatever its files - none, on their way, held, in -, as the database refuses a done \"pending\" before it reads the files; no note", () => {
  const p = pl();
  const pat = M.toAccess({ admin: false, photographer: true, marketing: false, default_photographer: true, can_edit: true, can_read: true });
  const office = M.toAccess({ admin: true, photographer: false, marketing: false, default_photographer: false, can_edit: true, can_read: true });
  const r = removed({ key: "roof-walk" });
  const st = (o) => Object.assign({ completion: null, root: { state: "found" }, folder: { drive_state: "found" }, job: { drive_state: "found" },
    files: { state: "confirmed", counted: 2, others: 0, problem: 0 } }, o);
  const WAIT = "A change of that shoot is already waiting for the office computer.";
  const OFF = M.refusalText("pc_too_old");
  const no = (why) => ({ ok: false, why });
  // [the shoot's files, as shootActions takes them (the sheet passes filesFacts' sending and media with the status)]
  const states = [
    ["no files", {}],
    ["no files, a status read", { files: st({ files: { state: "confirmed", counted: 0, others: 0, problem: 0 } }) }],
    ["its files on their way", { media: 1 }],
    ["its files on their way, a status read", { files: st({ files: { state: "waiting", counted: 2, others: 0, problem: 0 } }), media: 2 }],
    ["a hand-in still open", { sending: true }],
    ["its folder moved out", { files: st({ folder: { drive_state: "missing" } }), media: 2 }],
    ["its job's folder deleted", { files: st({ job: { drive_state: "trashed" } }), media: 2 }],
    ["the root moved out", { files: st({ root: { state: "missing" } }), media: 2 }],
    ["its files with a problem", { files: st({ files: { state: "problem", counted: 2, others: 0, problem: 1 } }), media: 2 }],
    ["the hold given", { media: 2, hold: "folder_gone" }],
    ["its files in OneDrive", { files: st({ completion: "closed_files" }), media: 2 }],
    ["its files in OneDrive, an old office computer", { files: { completion: "closed_old_pc" } }],
  ];
  for (const [name, o] of states) {
    for (const [who, a] of [["the photographer", pat], ["the office", office]]) {
      for (const pending of [{ id: 1, kind: "bring_back" }, { id: 2, kind: "undo" }, { id: 3, kind: "done" }]) {
        const x = M.shootActions(r, p, a, Object.assign({ pending, edits: true }, o));
        const at = name + " (" + who + ", a " + pending.kind + " waiting)";
        eq({ done: x.done, move: x.move, bring: x.bringBack, note: x.note, line: M.noteLine(x) }, { done: no(WAIT), move: no(WAIT), bring: no(WAIT), note: "", line: "" }, at);
        // before the office computer's 2.4.0: Bring back… says the update's words (it is refused before the change is
        // read), Mark done… and Move… the change's
        const y = M.shootActions(r, p, a, Object.assign({ pending, edits: false }, o));
        eq({ done: y.done, move: y.move, bring: y.bringBack }, { done: no(WAIT), move: no(WAIT), bring: no(OFF) }, at + ", before 2.4.0");
      }
    }
    // with no change waiting the way back is as round 6 says (Mark done… offered only with its files in); its gates first
    const z = M.shootActions(r, p, pat, Object.assign({ pending: null, edits: true }, o));
    assert.notEqual(z.done.why, WAIT, name + ": no change waiting");
    const mk = M.toAccess({ admin: false, photographer: false, marketing: true, default_photographer: false, can_edit: false, can_read: true });
    eq(M.shootActions(r, p, mk, Object.assign({ pending: { id: 1 }, edits: true }, o)).done, no("Marketing reads the shoot schedule only."), name + ": marketing");
    eq(M.shootActions(r, Object.assign({}, p, { status: "review" }), pat, Object.assign({ pending: { id: 1 }, edits: true }, o)).done,
      no("Only the shoots of an active or paused job can change."), name + ": a plan in review");
  }
  // an open shoot and an office skip keep their words with a change waiting (Mark done… the change's for an open one, the
  // closed shoot's for an office skip, as before)
  const off = sh({ status: "skipped", done_source: "admin", done_note: "Not needed" });
  eq([M.shootActions(sh({ key: "lot-walk" }), p, pat, { pending: { id: 1 }, edits: true }).done, M.shootActions(off, p, pat, { pending: { id: 1 }, edits: true }).done,
    M.shootActions(off, p, pat, { pending: { id: 1 }, edits: true, files: { completion: "closed_files" }, media: 2 }).done],
  [no(WAIT), no("That shoot is done, skipped or missed."), no("That shoot is done, skipped or missed.")]);
});

test("step 2's fix of review round 8 (SE §2.10; DCR Desktop 2's shoot_actions, files_hold and shoot_chips): a done shoot's Mark done… says it is done - its Move… and the note keep Move's words; a removed shoot whose files are held by a copy open or stopped says so on every way back, never \"still on their way\"; a removed shoot has no chip of the Firm job date it followed - the sheet's chip row, the Agenda's and By job's rows", () => {
  const p = pl();
  const pat = M.toAccess({ admin: false, photographer: true, marketing: false, default_photographer: true, can_edit: true, can_read: true });
  const office = M.toAccess({ admin: true, photographer: false, marketing: false, default_photographer: false, can_edit: true, can_read: true });
  const mk = M.toAccess({ admin: false, photographer: false, marketing: true, default_photographer: false, can_edit: false, can_read: true });
  const no = (why) => ({ ok: false, why });
  const WAIT = "A change of that shoot is already waiting for the office computer.";
  eq([M.DONE_NOT_MOVED, M.DONE_ALREADY], ["A shoot that is done is not moved.", "That shoot is already done."]);
  // a done shoot (marked done; added as done): Mark done… its own words, Move… and the line under the actions Move's -
  // for the photographer and the office, with a change of it waiting or its files in too; its gates first
  const done = sh({ key: "lot-walk", status: "done", done_source: "shoot page", done_note: "Marked done by Pat", done_at: "2026-11-09T20:00:00Z" });
  const addedDone = sh({ key: "added-1", status: "done", done_source: "shoot page", done_note: "Added as done by Pat", done_at: "2026-11-09T20:00:00Z",
    planned_date: "2026-11-09" });
  for (const [name, s] of [["marked done", done], ["added as done", addedDone]]) {
    for (const [who, a] of [["the photographer", pat], ["the office", office]]) {
      for (const [what, o] of [["", {}], [", a change waiting", { pending: { id: 1 } }], [", its files in", { files: { completion: "ready" }, media: 3 }],
        [", before 2.4.0", { edits: false }]]) {
        const x = M.shootActions(s, p, a, Object.assign({ edits: true }, o));
        // (the line: none while a change of it waits - its box says so)
        eq({ done: x.done, move: x.move, line: M.noteLine(x) }, { done: no(M.DONE_ALREADY), move: no(M.DONE_NOT_MOVED), line: o.pending ? "" : M.DONE_NOT_MOVED },
          name + " (" + who + what + ")");
      }
    }
    eq([M.shootActions(s, p, mk, { edits: true }).done, M.shootActions(s, Object.assign({}, p, { status: "review" }), pat, { edits: true }).done],
      [no("Marketing reads the shoot schedule only."), no("Only the shoots of an active or paused job can change.")], name + ": its gates first");
  }
  // never for a shoot that is not done: an open one offered, an office skip's and a removed one's as before
  const off = sh({ status: "skipped", done_source: "admin", done_note: "Not needed" });
  const r = removed({ key: "roof-walk" });
  eq([M.shootActions(sh({ key: "open-walk" }), p, pat, { edits: true }).done, M.shootActions(off, p, pat, { edits: true }).done, M.shootActions(r, p, pat, { edits: true }).done],
    [{ ok: true, why: "" }, no("That shoot is done, skipped or missed."), no(M.REMOVED_DONE)]);
  // a copy into a removed shoot open or stopped beside files already in (the files' state copying): held by that copy -
  // after its folder gone and a files problem, as DCR Desktop 2's files_hold
  const st = (o) => Object.assign({ completion: null, root: { state: "found" }, folder: { drive_state: "found" }, job: { drive_state: "found" },
    uploads: [{ id: 1, state: "sealed" }, { id: 2, state: "abandoned" }], files: { state: "copying", counted: 2, others: 0, problem: 0 } }, o);
  const COPY = M.REMOVED_DONE_HOLD.copying;
  const ways = (o, a) => { const ff = M.filesFacts(o.files); const x = M.shootActions(r, p, a || pat, Object.assign({ edits: true, sending: ff.sending, media: ff.media }, o));
    return [x.done.why, x.move.why, x.bringBack.why, x.note]; };
  const rows = [
    ["a copy that stopped", { files: st({}) }, "copying", [COPY, COPY, COPY, ""]],
    ["a copy still open", { files: st({ uploads: [{ id: 1, state: "sealed" }, { id: 2, state: "open" }] }) }, "copying", [COPY, COPY, COPY, ""]],
    ["a copy that stopped, the office", { files: st({}) }, "copying", [COPY, COPY, COPY, ""], office],
    ["a copy that stopped, its folder moved out", { files: st({ folder: { drive_state: "missing" } }) }, "folder_gone", Array(3).fill(M.REMOVED_DONE_HOLD.folder_gone).concat("")],
    ["a copy that stopped, a files problem", { files: st({ files: { state: "copying", counted: 2, others: 0, problem: 1 } }) }, "files_problem",
      Array(3).fill(M.REMOVED_DONE_HOLD.files_problem).concat("")],
    ["a copy that stopped, a change waiting", { files: st({}), pending: { id: 1 } }, "copying", [WAIT, WAIT, WAIT, ""]],
    ["the hold given", { files: null, media: 2, hold: "copying" }, null, [COPY, COPY, COPY, ""]],
    // nothing counted yet (a first hand-in open): no files handed in - bring it back first, as before
    ["a first copy open, nothing counted", { files: st({ uploads: [{ id: 1, state: "open" }], files: { state: "copying", counted: 0, others: 0, problem: 0 } }) }, "copying",
      [M.REMOVED_DONE, M.REMOVED_MOVE, "", ""]],
    // its files waiting for a sealed copy: still on their way, as before
    ["its files on their way", { files: st({ uploads: [{ id: 1, state: "sealed" }], files: { state: "waiting", counted: 2, others: 0, problem: 0 } }) }, null,
      Array(3).fill(M.REMOVED_DONE_WAITING).concat("")],
  ];
  for (const [name, o, hold, want, a] of rows) {
    assert.equal(M.filesHold(o.files), hold, name + ": filesHold");
    eq(ways(o, a), want, name);
  }
  eq(M.filesFacts(st({ uploads: [{ id: 1, state: "sealed" }, { id: 2, state: "open" }] })), { completion: null, sending: true, media: 2 }, "an open copy sends");
  // an open shoot's ways never read the hold
  eq(M.shootActions(sh({ key: "open-walk" }), p, pat, { edits: true, files: st({}), media: 2 }).done, { ok: true, why: "" });
  // the Firm job date it followed: never a removed shoot's chip - an open, a done or an office-skipped one keeps it
  const fp = M.toPlan({ id: 7, rev: 120, status: "active", project_label: "A000T9 Sample house", photographer_name: "Pat Lens", photographer_profile_id: "u-pat",
    photographer_source: "team", milestones: { framing_start: { date: "2026-11-05", source: "admin", confirmed: true } }, shoot_days: [0, 1, 2, 3, 4, 5], lead_days: 3 });
  assert.equal(fp.milestones.framing_start.firm, true, "Framing start is Firm");
  const follows = { anchor: "framing_start", offset_days: 14, planned_date: "2026-11-19" };
  const rFirm = removed(Object.assign({ key: "progress-3" }, follows));
  const chipKeys = (s) => M.shootChips(s, fp, "2026-11-12").map((c) => c.text);
  eq([chipKeys(rFirm), chipKeys(sh(Object.assign({ key: "progress-1" }, follows))), chipKeys(sh(Object.assign({ key: "progress-2", status: "done" }, follows))),
    chipKeys(sh(Object.assign({ key: "progress-4", status: "skipped", done_source: "admin", done_note: "Not needed" }, follows)))],
  [["Removed"], ["Planned", "Framing start is Firm"], ["Done", "Framing start is Firm"], ["Skipped", "Framing start is Firm"]]);
  // with a change of it waiting: Removed and the change's chip, still no Firm
  eq(M.shootChips(rFirm, fp, "2026-11-12", { pending: { status: "new" } }).map((c) => c.key), ["status", "pending"]);
  // the Agenda's rows read the same chips (its folded Done & closed holds the removed shoot)
  const closed = M.agenda([fp], [rFirm, sh(Object.assign({ key: "progress-1" }, follows))], "2026-11-12").groups.find((g) => g.key === "closed");
  eq(closed.entries.map((e) => e.chips.map((c) => c.text)), [["Removed"]]);
});

test("a shoot done by its add whose files are handed in stays done (step 2's review round 2, SE §2.4, §2.7): its Remove, the Remove sheet's preview and the request say so, never \"mark it done\"; the add's pending is neutral", () => {
  const p = pl();
  const pat = M.toAccess({ admin: false, photographer: true, marketing: false, default_photographer: true, can_edit: true, can_read: true });
  const addedDone = sh({ key: "added-3", name: "Test done", status: "done", done_source: "shoot page", done_note: "Added as done by Pat",
    done_at: "2026-11-12T19:00:00Z", planned_date: "2026-11-12" });
  const open = sh({ key: "lot-walk" });
  const acts = (s, o) => M.shootActions(s, p, pat, Object.assign({ pending: null, files: { completion: null }, edits: true }, o));
  eq([acts(addedDone, { sending: true }).remove, acts(addedDone, { media: 1 }).remove, acts(addedDone, {}).remove],
    [{ ok: false, why: "Its files are still being sent - it stays done." }, { ok: false, why: "It has files handed in - it stays done." }, { ok: true, why: "" }]);
  eq([acts(open, { sending: true }).remove.why, acts(open, { media: 1 }).remove.why],
    ["Its files are still being sent - wait for them, then mark it done.", "It has files handed in - mark it done instead."], "an open shoot: mark it done");
  // refusalText: a remove's shoot status - done only for a shoot done by its add (the database refuses any other done one not_open)
  const rt = (code, kind, status) => M.refusalText(code, { where: "request", kind, status });
  eq([rt("sending", "remove", "done"), rt("has_files", "remove", "done"), rt("has_files", "remove", "planned"), rt("has_files", "remove", null),
    rt("has_files", "bring_back", "done"), rt("pending", "remove", "done")],
  [M.STAYS_DONE.sending, M.STAYS_DONE.has_files, "It has files handed in - mark it done instead.", "It has files handed in - mark it done instead.",
    "It has files handed in - mark it done instead.", "A change of that shoot is already waiting for the office computer."]);
  // the Remove sheet's preview: the database's remove.status says which (done: the shoot is done by its add)
  const pv = (code, status) => M.previewWords({ kind: "remove", args: { shoot: "added-3" }, refused: code,
    remove: { key: "added-3", id: 3, name: "Test done", from: "2026-11-12", status, task: false } }, { plan: p, shoots: [addedDone], today: "2026-11-12" });
  eq([pv("has_files", "done").summary, pv("sending", "done").refused.text, pv("has_files", "announced").summary],
    ["It has files handed in - it stays done.", "Its files are still being sent - it stays done.", "It has files handed in - mark it done instead."]);
  // the add's pending: anyone's waiting add matches, so never "you already asked"
  eq([M.refusalText("pending", { kind: "add", name: "Roof sheathing" }), M.refusalText("pending", { kind: "add", name: null })],
    ["An add of “Roof sheathing” on that day is already waiting for the office computer.", "An add of that shoot on that day is already waiting for the office computer."]);
});

/* ── the demo database (tools/fake/p10-photo.js) against the shared cases ── */

let F = null;
async function world() {
  F = await loadFake();
  const E = F.createEngine({ maxFileSize: 500 * 1024 * 1024, clock: () => NOW() });
  E.load(F.seed({ now: NOW() }));
  const DEV = E.exts.find((x) => x.name === "p10-photo").__dev;
  const uid = (k) => F.PEOPLE.find((p) => p.key === k).id;
  // the case file's people as the demo's accounts: Lou the plan's photographer (field, the demo's default
  // photographer), Sam another photographer (lead, put on the team), Olive an admin, Mara marketing (viewer)
  const ID = { lou: uid("field"), sam: uid("lead"), olive: uid("admin"), mara: uid("viewer") };
  E.rows.photo_team.push(Object.assign({}, F.p10PhotoCols.photo_team, { profile_id: ID.sam, photographer: true }));
  return { E, DEV, ID };
}
let nextPlan = 800, nextRow = 90000;
/** one case's plan, shoots, tasks and hand-ins written into the demo database as the mirror and the files tables hold
    them -> {plan, shoots} */
function build(w, c, extraShoots) {
  const { E, ID } = w;
  const row = planRow(c.plan);
  const id = ++nextPlan;
  const p = Object.assign({}, F.p10PhotoCols.photo_plans, row, { id, local_id: id, ledger_id: w.DEV.ledger, photographer_profile_id: row.photographer_profile_id ? ID[row.photographer_profile_id] : null,
    mirrored_at: C.now, host: w.DEV.host });
  E.rows.photo_plans.push(p);
  const list = (c.shoots || []).slice();
  const added = c.plan && c.plan.added ? c.plan.added.mirrored || 0 : 0;
  for (let i = 1; i <= added; i++) {
    list.push({ key: "added-" + i, name: "Added shoot " + i, seq: 50000 + i, phase: "special", anchor: "fixed", offset_days: 0, planned_date: "2026-10-01",
      status: "done", done_at: "2026-10-01T19:00:00Z", done_source: "shoot page", done_note: "Added as done by Lou" });
  }
  const shoots = list.concat(extraShoots || []).map((x, i) => {
    const r = Object.assign({}, F.p10PhotoCols.photo_shoots, shootRow(x, i), { id: ++nextRow, plan_id: id, task_id: null });
    if (x.task) { r.task_id = ++nextRow; E.rows.tasks.push({ id: r.task_id, status: x.task, title: "Shoot task", assigned_to: ID.lou }); }
    E.rows.photo_shoots.push(r);
    if (Array.isArray(x.hand_ins) && x.hand_ins.length) {
      const f = Object.assign({}, F.p10FilesCols.photo_drive_folders, { id: ++nextRow, kind: "shoot", shoot_id: r.id, plan_id: id, seed: {}, counted: 0 });
      E.rows.photo_drive_folders.push(f);
      for (const h of x.hand_ins) {
        const u = Object.assign({}, F.p10FilesCols.photo_shoot_uploads, { id: ++nextRow, folder_id: f.id, shoot_id: r.id, state: h.state, started_by: ID.lou,
          started_at: C.now, recorded_files: 0 });
        E.rows.photo_shoot_uploads.push(u);
        for (const [n, kind] of [[h.photos, "photo"], [h.videos, "video"], [h.others, "other"]]) {
          for (let k = 0; k < (n || 0); k++) {
            const counted = h.state === "sealed";
            E.rows.photo_shoot_files.push(Object.assign({}, F.p10FilesCols.photo_shoot_files, { id: ++nextRow, folder_id: f.id, last_upload_id: u.id, counted, kind,
              path: "IMG_" + nextRow + (kind === "video" ? ".MP4" : kind === "other" ? ".PDF" : ".JPG"), state: h.state === "cancelled" ? "removed" : counted ? "confirmed" : "waiting",
              removed_reason: h.state === "cancelled" ? "cancelled" : null }));
            if (counted) f.counted += 1;
            u.recorded_files += 1;
          }
        }
      }
    }
    return r;
  });
  return { plan: p, shoots };
}
/** an RPC as a person of the case file -> {data} | {error: {code, hint, message}} */
function call(w, who, name, args) {
  try { return { data: JSON.parse(JSON.stringify(w.E.rpc({ uid: w.ID[who] }, name, args))) }; } catch (e) { return { error: { code: e.code, hint: e.hint, message: e.message, details: e.details } }; }
}
const strip = (o) => {
  if (!o || typeof o !== "object") return o;
  const x = Object.assign({}, o);
  delete x.id;
  if (Array.isArray(x.same_day)) x.same_day = x.same_day.map(strip);
  return x;
};

test("the demo database answers the shared case file's args through photo_change_preview (the cleaned args, or bad_args / bad_kind) - and what the sheets send (moveArgs) cleans to the same", { skip: noCases || noFake }, async () => {
  const w = await world();
  const { plan } = build(w, { shoots: [] });
  for (const c of C.args) {
    const r = call(w, "lou", "photo_change_preview", { p_plan: plan.id, p_kind: c.kind, p_args: c.args });
    if (c.expected.error) {
      assert.equal(r.error && r.error.hint, c.expected.error, c.name);
      continue;
    }
    assert.ok(r.data, c.name + ": " + JSON.stringify(r.error));
    eq(r.data.args, c.expected.args, c.name);
    if (M.EDIT_KINDS.includes(c.kind)) {
      const sent = M.moveArgs(Object.assign({ kind: c.kind }, c.args)).args;
      const again = call(w, "lou", "photo_change_preview", { p_plan: plan.id, p_kind: c.kind, p_args: sent });
      eq(again.data && again.data.args, c.expected.args, c.name + ": what the sheet sends");
    }
  }
});

test("the demo database answers the shared case file's previews (each refusal of SE §3.3 in its order, each heads_up, same_day, added_done, task_done, sending, has_files) and its requests (step 4b's pc_too_old first, no_shoot, the rule's refusals; a request let through is written as new)", { skip: noCases || noFake }, async () => {
  const w = await world();
  let n = 0;
  for (const c of C.preview) {
    w.DEV.pc.state({ pcVersion: c.pc });
    const { plan } = build(w, c);
    const pv = call(w, c.by, "photo_change_preview", { p_plan: plan.id, p_kind: c.change.kind, p_args: c.change.args });
    if (c.expected.raises) assert.equal(pv.error && pv.error.hint, c.expected.raises, c.name + ": raises");
    else {
      assert.ok(pv.data, c.name + ": " + JSON.stringify(pv.error));
      const kind = c.change.kind;
      eq({ refused: pv.data.refused, [kind]: strip(pv.data[kind]) }, c.expected, c.name);
      eq([pv.data.plan_id, pv.data.kind, pv.data.moved, pv.data.stays, pv.data.passed, pv.data.replan, pv.data.needs_office],
        [plan.id, kind, [], [], [], [], false], c.name + ": the head and the six keys");
    }
    const before = w.E.rows.photo_changes.length;
    const rq = call(w, c.by, "photo_change_request", { p_plan: plan.id, p_kind: c.change.kind, p_args: c.change.args, p_base_rev: plan.rev,
      p_client_key: "edit-case-" + (++n) + "-key" });
    if (c.request === null) {
      assert.ok(rq.data && rq.data.status === "new", c.name + ": the request " + JSON.stringify(rq.error));
      const row = w.E.rows.photo_changes.find((x) => x.id === rq.data.id);
      const s = c.change.args.shoot ? w.E.rows.photo_shoots.find((x) => x.plan_id === plan.id && x.key === c.change.args.shoot) : null;
      eq([row.target_key, row.expect, row.needs_office], [s ? s.key : null, s ? { shoot: { key: s.key, local_id: s.local_id, planned_date: s.planned_date, status: s.status } } : {}, false],
        c.name + ": target and expect");
      w.E.rows.photo_changes.splice(w.E.rows.photo_changes.indexOf(row), 1);     // (out of the way of the next cases' limits)
    } else {
      assert.equal(rq.error && rq.error.hint, c.request, c.name + ": the request");
      assert.equal(w.E.rows.photo_changes.length, before, c.name + ": nothing written");
    }
  }
  w.DEV.pc.state({ pcVersion: "2.4.0" });
});

test("the demo database answers the shared case file's undo cases (app.photo_undo_check: a move ended by a later applied remove or bring back of one of its shoots is changed; a job date change never)", { skip: noCases || noFake }, async () => {
  const w = await world();
  for (const c of C.undo) {
    if (!c.db) continue;
    const { plan } = build(w, c);
    for (const x of c.changes) {
      w.E.rows.photo_changes.push(Object.assign({}, F.p10PhotoCols.photo_changes, x, { plan_id: plan.id, ledger_id: plan.ledger_id, plan_local_id: plan.local_id,
        requested_by: w.ID[x.requested_by], requested_at: x.done_at, requester_admin: x.requested_by === "olive", client_key: "undo-case-" + x.id }));
    }
    const pv = call(w, c.me, "photo_change_preview", { p_plan: plan.id, p_kind: "undo", p_args: { change: c.db.change } });
    assert.ok(pv.data, c.name + ": " + JSON.stringify(pv.error));
    assert.equal(pv.data.refused, c.db.code, c.name);
    for (const x of c.changes) w.E.rows.photo_changes.splice(w.E.rows.photo_changes.findIndex((r) => r.id === x.id && r.plan_id === plan.id), 1);
  }
});

test("photo_pc_status' edits: the demo's DCR Agents 2 version read as numbers (2.4.0 and 2.10.0 on, 2.3.1 / 2.3.0 / 2.2.0 / '2.4' off), in both answers; no lease holder: off", { skip: noFake }, async () => {
  F = await loadFake();
  const E = F.createEngine({ maxFileSize: 500 * 1024 * 1024 });
  E.load(F.seed({ now: new Date() }));
  const DEV = E.exts.find((x) => x.name === "p10-photo").__dev;
  const st = () => E.rpc({ uid: F.PEOPLE.find((p) => p.key === "field").id }, "photo_pc_status", {});
  assert.equal(DEV.pc.state().pcVersion, "2.4.0", "the demo's default");
  for (const [v, on] of [["2.4.0", true], ["2.10.0", true], ["3.0.0", true], ["2.4.1-beta", true], ["2.3.1", false], ["2.3.0", false], ["2.2.0", false], ["2.4", false],
    ["", false], ["99999999999999999999.0.0", true]]) {
    DEV.pc.state({ pcVersion: v, offline: false });
    assert.equal(st().edits, on, v);
    DEV.pc.state({ offline: true });
    assert.equal(st().edits, on, v + " (the office computer off: its version still says it)");
  }
  DEV.pc.state({ pcVersion: "2.4.0", offline: false });
  E.load(Object.assign(F.seed({ now: new Date() }), { agents_server: null }));
  const field = F.PEOPLE.find((p) => p.key === "field").id;
  const s2 = E.rpc({ uid: field }, "photo_pc_status", {});
  assert.deepEqual([s2.lastSeen, s2.edits], [null, false], "no lease holder");
  const t8 = E.rows.photo_plans.find((p) => p.project_code === "A000T8");
  assert.equal(E.rpc({ uid: field }, "photo_change_preview", { p_plan: t8.id, p_kind: "add", p_args: { name: "Roof sheathing", to: F.companyDay(new Date(Date.now() + 20 * 86400000)) } })
    .refused, "pc_too_old", "no lease holder: the new kinds wait (app.photo_pc_edits is false)");
});

test("the demo's DCR server applies the three kinds as DCR Agents 2 2.4.0 does: an add (added-N, seq 50000 + N, its own day, quiet for the plan's photographer within the heads-up days, done at noon on a passed day), a remove (kept as Removed, its why), a bring back (a told shoot comes back told) - and an add waiting is pending for the same name on the same day", { skip: noCases || noFake }, async () => {
  const w = await world();
  const rq = (who, plan, kind, args, key) => call(w, who, "photo_change_request", { p_plan: plan.id, p_kind: kind, p_args: args, p_base_rev: w.E.rows.photo_plans.find((p) => p.id === plan.id).rev,
    p_client_key: key });
  const run = () => w.DEV.pc.run();
  const told = { key: "progress-3", name: "Framing progress #3", seq: 3003, phase: "framing_progress", anchor: "framing_start", offset_days: 14, planned_date: "2026-11-19",
    status: "announced", announced_for: "2026-11-19" };
  const { plan } = build(w, { shoots: [told, { key: "added-4", name: "Old add", seq: 50004, phase: "special", anchor: "fixed", offset_days: 0, planned_date: "2026-10-01",
    status: "done", done_at: "2026-10-01T19:00:00Z", done_source: "shoot page", done_note: "Added as done by Lou" }] });
  // the plan's photographer adds within the heads-up days: quiet (announced for its day, no heads-up)
  const a1 = rq("lou", plan, "add", { name: "Roof sheathing", to: "2026-11-14" }, "apply-add-quiet-1");
  assert.ok(a1.data, JSON.stringify(a1.error));
  // a second add of the same name on the same day while the first waits: the add's own pending
  const again = rq("sam", plan, "add", { name: "ROOF SHEATHING", to: "2026-11-14" }, "apply-add-again-1");
  eq([again.error && again.error.hint, again.error && again.error.message, again.error && JSON.parse(again.error.details)],
    ["pending", "An add of that name on that day is already waiting.", { id: a1.data.id }]);
  assert.equal(M.refusalText("pending", { kind: "add", name: "Roof sheathing" }), C.words.refusals.find((r) => r.code === "pending" && r.kind === "add").expected);
  assert.ok(rq("sam", plan, "add", { name: "Roof sheathing", to: "2026-11-16" }, "apply-add-later-1").data, "another day is another add");
  // the request's one sentence for each refusal (step 11): an add's too_far before today is the 60 days back
  eq([rq("lou", plan, "add", { name: "Old walk", to: "2026-09-03", done: true }, "apply-add-far-1").error, rq("lou", plan, "add", { name: "Far walk", to: "2027-11-13" },
    "apply-add-far-2").error].map((e) => [e.hint, e.message]), [["too_far", "That day is more than 60 days ago."], ["too_far", "That day is too far away."]]);
  assert.ok(rq("olive", plan, "add", { name: "Walk-through", to: "2026-11-09", done: true, note: "With the client" }, "apply-add-done-1").data);
  assert.ok(rq("lou", plan, "add", { name: "Today's look", to: "2026-11-12", done: true }, "apply-add-today-1").data);
  run();
  const rows = () => w.E.rows.photo_shoots.filter((s) => s.plan_id === plan.id);
  const by = (k) => rows().find((s) => s.key === k);
  eq(rows().filter((s) => /^added-/.test(s.key)).map((s) => [s.key, s.seq, s.name, s.status, s.planned_date, s.fixed_date, s.pin_day, s.anchor, s.phase, s.announced_for])
    .sort(), [["added-4", 50004, "Old add", "done", "2026-10-01", "2026-10-01", null, "fixed", "special", null],
    ["added-5", 50005, "Roof sheathing", "announced", "2026-11-14", "2026-11-14", "2026-11-14", "fixed", "special", "2026-11-14"],
    ["added-6", 50006, "Roof sheathing", "planned", "2026-11-16", "2026-11-16", "2026-11-16", "fixed", "special", null],
    ["added-7", 50007, "Walk-through", "done", "2026-11-09", "2026-11-09", "2026-11-09", "fixed", "special", null],
    ["added-8", 50008, "Today's look", "done", "2026-11-12", "2026-11-12", "2026-11-12", "fixed", "special", null]].sort(), "keys past every added key, never reused");
  // (the demo's accounts: Lou is Jordan Field, Sam Riley Lead, Olive Avery Admin)
  eq([by("added-7").done_at, by("added-7").done_source, by("added-7").done_note, by("added-7").brief], ["2026-11-09T20:00:00.000Z", "shoot page", "Added as done by Avery",
    { purpose: "With the client" }], "a passed day done at 12:00 company time (standard time: 20:00 UTC)");
  assert.equal(by("added-8").done_at, C.now.replace("Z", ".000Z"), "today: done now");
  eq(by("added-5").history, [{ at: by("added-5").history[0].at, from: null, to: "2026-11-14", reason: "added", source: "shoot page", manual: true, by: "Jordan", change: a1.data.id }]);
  const ans = w.E.rows.photo_changes.find((c) => c.id === a1.data.id);
  eq([ans.status, ans.result.added, ans.result.removed, ans.result.differs_from_preview, ans.result.words],
    ["applied", [{ key: "added-5", local_id: by("added-5").local_id, name: "Roof sheathing", to: "2026-11-14", status: "announced" }], [], false, "Added “Roof sheathing” on Sat Nov 14"]);
  // the screens word it from the title and the mirrored row (never the PC's words)
  const pm = M.toPlan(plan);
  const ms = rows().map(M.toShoot);
  assert.equal(V.finishedText(M.toChange(ans, NOW()), { plan: pm, shoots: ms, today: C.today }).text, "Applied - Add “Roof sheathing” on Sat Nov 14 (A000 - Sample Residence)");
  assert.deepEqual(V.historyLines(ms.find((s) => s.key === "added-5"), C.today).map((l) => [l.text, l.meta]), [["Added for Sat Nov 14", "by Jordan on the shoot schedule"]]);
  // remove a told shoot with its why, then bring it back on another day: told, so it comes back told
  const r1 = rq("sam", plan, "remove", { shoot: "progress-3", reason: "wrong day" }, "apply-remove-1");
  assert.ok(r1.data, JSON.stringify(r1.error));
  run();
  const p3 = by("progress-3");
  const last = (s) => s.history.slice(-1)[0];
  eq([p3.status, p3.done_source, p3.done_note, p3.done_at, p3.announced_for, p3.planned_date, last(p3).reason, last(p3).from, last(p3).to, last(p3).manual, last(p3).change],
    ["skipped", "removed", "Removed by Riley: wrong day", C.now.replace("Z", ".000Z"), "2026-11-19", "2026-11-19", "removed: wrong day", "2026-11-19", null, false, r1.data.id],
    "kept as Removed, announced_for kept (the day the photographer was last told)");
  const removedShoot = M.toShoot(p3);
  eq([M.isRemoved(removedShoot), M.statusText(removedShoot), V.doneLine(removedShoot, C.today), V.historyLines(removedShoot, C.today)[0].text],
    [true, "Removed", "Removed Thu Nov 12 by Riley - wrong day", "Removed from Thu Nov 19"]);
  const rAns = w.E.rows.photo_changes.find((c) => c.id === r1.data.id);
  eq(rAns.result.removed, [{ key: "progress-3", local_id: p3.local_id, name: "Framing progress #3", from: "2026-11-19" }]);
  assert.equal(V.finishedText(M.toChange(rAns, NOW()), { plan: M.toPlan(plan), shoots: rows().map(M.toShoot), today: C.today }).text,
    "Removed “Framing progress #3” from Thu Nov 19 (A000 - Sample Residence)");
  // the same remove again: not open any more (it is removed); its bring back by another photographer on another day
  assert.equal(rq("lou", plan, "remove", { shoot: "progress-3" }, "apply-remove-2").error.hint, "not_open");
  const b1 = rq("sam", plan, "bring_back", { shoot: "progress-3", to: "2026-11-23" }, "apply-back-1");
  assert.ok(b1.data, JSON.stringify(b1.error));
  run();
  const back = by("progress-3");
  eq([back.status, back.announced_for, back.planned_date, back.pin_day, back.done_source, back.done_note, back.done_at, back.history.slice(-1)[0].reason],
    ["announced", "2026-11-19", "2026-11-23", "2026-11-23", null, null, null, "brought back"], "told: back told, announced for the day last told (the moved notice goes)");
  eq(w.E.rows.photo_changes.find((c) => c.id === b1.data.id).result.moved, [{ key: "progress-3", local_id: back.local_id, name: "Framing progress #3", from: "2026-11-19", to: "2026-11-23" }]);
  // the plan's photographer removes and brings back their own: announced for the new day (no message to themselves)
  rq("lou", plan, "remove", { shoot: "progress-3" }, "apply-remove-3");
  run();
  rq("lou", plan, "bring_back", { shoot: "progress-3", to: "2026-11-25", reason: "the client asked" }, "apply-back-2");
  run();
  eq([by("progress-3").status, by("progress-3").announced_for, by("progress-3").history.slice(-1)[0].reason], ["announced", "2026-11-25", "brought back: the client asked"]);
  // a never-told added shoot removed and brought back: planned, its own day moved with it
  rq("sam", plan, "remove", { shoot: "added-6" }, "apply-remove-4");
  run();
  rq("sam", plan, "bring_back", { shoot: "added-6", to: "2026-11-27" }, "apply-back-3");
  run();
  eq([by("added-6").status, by("added-6").planned_date, by("added-6").fixed_date, by("added-6").announced_for], ["planned", "2026-11-27", "2026-11-27", null]);
  // an added shoot done by its add may be removed; the removed shoot's later bring back is refused has_files only by the
  // database's sealed-files rule
  assert.ok(rq("olive", plan, "remove", { shoot: "added-7" }, "apply-remove-5").data);
  run();
  eq([by("added-7").status, by("added-7").done_source], ["skipped", "removed"]);
  // an older demo PC answers a change of the new kinds failed (2.3.x's apply's else), and the request refuses them first
  rq("sam", plan, "remove", { shoot: "added-8" }, "apply-remove-6");
  w.DEV.pc.state({ pcVersion: "2.3.1" });
  run();
  assert.equal(w.E.rows.photo_changes.find((c) => c.client_key === "apply-remove-6").error.code, "failed");
  assert.equal(rq("sam", plan, "remove", { shoot: "added-8" }, "apply-remove-7").error.hint, "pc_too_old");
  w.DEV.pc.state({ pcVersion: "2.4.0" });
});

test("the demo's DCR server: a remove of a shoot checked off on My Tasks after it was asked is refused task_done and the shoot marked done; a changed shoot refused changed; a bring back of a shoot not removed refused not_removed, of one moved since changed", { skip: noCases || noFake }, async () => {
  const w = await world();
  const open = (key) => ({ key, name: "Shoot " + key, seq: 3003, phase: "framing_progress", anchor: "fixed", offset_days: 0, planned_date: "2026-11-19", status: "planned" });
  // (an added shoot done by its add whose task is closed: task_done is an open shoot's only - it is removed)
  const addedDone = { key: "added-1", name: "Roof sheathing", seq: 50001, phase: "special", anchor: "fixed", offset_days: 0, planned_date: "2026-11-09", status: "done",
    done_at: "2026-11-09T20:00:00Z", done_source: "shoot page", done_note: "Added as done by Lou", task: "done" };
  const gone = { key: "p4", name: "Shoot p4", seq: 3004, phase: "framing_progress", anchor: "fixed", offset_days: 0, planned_date: "2026-11-19", status: "skipped",
    done_source: "removed", done_note: "Removed by Lou", done_at: "2026-11-10T18:00:00Z" };
  const { plan } = build(w, { shoots: [Object.assign(open("p1"), { task: "open" }), open("p2"), open("p3"), addedDone, gone] });
  assert.equal(call(w, "lou", "photo_change_preview", { p_plan: plan.id, p_kind: "remove", p_args: { shoot: "added-1" } }).data.refused, null, "an added shoot done by its add");
  const rq = (kind, args, key) => call(w, "lou", "photo_change_request", { p_plan: plan.id, p_kind: kind, p_args: args, p_base_rev: w.E.rows.photo_plans.find((p) => p.id === plan.id).rev,
    p_client_key: key });
  const s = (k) => w.E.rows.photo_shoots.find((x) => x.plan_id === plan.id && x.key === k);
  const c1 = rq("remove", { shoot: "p1" }, "pc-check-task-1").data;
  w.E.rows.tasks.find((t) => t.id === s("p1").task_id).status = "done";       // checked off on My Tasks meanwhile
  const c2 = rq("remove", { shoot: "p2" }, "pc-check-changed-1").data;
  s("p2").planned_date = "2026-11-20";                                        // the shoot moved meanwhile
  const c3 = rq("bring_back", { shoot: "p3", to: "2026-11-23" }, "pc-check-back-1");
  assert.equal(c3.error.hint, "not_removed", "refused when asked");
  const c4 = rq("bring_back", { shoot: "p4", to: "2026-11-23" }, "pc-check-back-2").data;
  const c5 = rq("bring_back", { shoot: "p4", to: "2026-11-24" }, "pc-check-back-3");
  assert.equal(c5.error.hint, "pending", "one change of a shoot at a time");
  Object.assign(s("p4"), { done_source: "admin", done_note: "Not needed" });   // the office skipped it meanwhile (Bring it back, then Skip): the same day and status
  w.DEV.pc.run();
  const got = (c) => w.E.rows.photo_changes.find((x) => x.id === c.id);
  eq([got(c1).status, got(c1).error.code, s("p1").status, s("p1").done_source, s("p1").done_note], ["refused", "task_done", "done", "my tasks", "closed on My Tasks"]);
  eq([got(c2).status, got(c2).error.code, s("p2").status], ["refused", "changed", "planned"]);
  eq([got(c4).status, got(c4).error.code, s("p4").status, s("p4").done_source], ["refused", "not_removed", "skipped", "admin"], "a shoot the office skipped is the office's to bring back");
  assert.equal(M.changeStatusText(M.toChange(got(c1), NOW())).text, "Not done: It was checked off on My Tasks - it shows as done once the office computer reads it.");
});

test("the demo's DCR server takes a remove as DCR Agents 2 2.4.0's _check does (step 2's review round 1): a heads-up that went meanwhile changes nothing (planned to announced, either way), a shoot closed meanwhile or moved is changed", { skip: noCases || noFake }, async () => {
  const w = await world();
  const open = (key, status) => ({ key, name: "Shoot " + key, seq: 3003, phase: "framing_progress", anchor: "fixed", offset_days: 0, planned_date: "2026-11-19",
    status: status || "planned" });
  const { plan } = build(w, { shoots: [open("q1"), Object.assign(open("q2", "announced"), { announced_for: "2026-11-19", task: "open" }), open("q3"), open("q4")] });
  const rq = (args, key) => call(w, "lou", "photo_change_request", { p_plan: plan.id, p_kind: "remove", p_args: args,
    p_base_rev: w.E.rows.photo_plans.find((p) => p.id === plan.id).rev, p_client_key: key }).data;
  const s = (k) => w.E.rows.photo_shoots.find((x) => x.plan_id === plan.id && x.key === k);
  const c1 = rq({ shoot: "q1" }, "pc-check-told-1");
  const c2 = rq({ shoot: "q2" }, "pc-check-told-2");
  const c3 = rq({ shoot: "q3" }, "pc-check-closed-1");
  const c4 = rq({ shoot: "q4" }, "pc-check-moved-1");
  const got = (c) => w.E.rows.photo_changes.find((x) => x.id === c.id);
  eq([got(c1).expect.shoot.status, got(c2).expect.shoot.status], ["planned", "announced"], "as they were asked");
  Object.assign(s("q1"), { status: "announced", announced_for: "2026-11-19" });   // its heads-up went before the office computer took it
  Object.assign(s("q2"), { status: "planned", announced_for: null });             // (and the other way round)
  Object.assign(s("q3"), { status: "done", done_at: C.now, done_source: "shoot page", done_note: "Marked done by Lou" });   // closed meanwhile
  s("q4").planned_date = "2026-11-20";                                           // moved meanwhile
  w.DEV.pc.run();
  eq([got(c1).status, s("q1").status, s("q1").done_source], ["applied", "skipped", "removed"], "removed after its heads-up went");
  eq([got(c2).status, s("q2").status, s("q2").done_source], ["applied", "skipped", "removed"]);
  eq([got(c3).status, got(c3).error.code, s("q3").status], ["refused", "changed", "done"], "closed since it was asked");
  eq([got(c4).status, got(c4).error.code, s("q4").status], ["refused", "changed", "planned"], "on another day since");
});

test("the demo's DCR server brings a removed shoot back with its day fields as DCR Agents 2 2.4.0's _day_fields (step 2's review round 2): a plan shoot following a dated job date gets its new offset, one following a job date with no date, a one-off and an added shoot their fixed day", { skip: noCases || noFake }, async () => {
  const w = await world();
  const gone = { status: "skipped", done_source: "removed", done_note: "Removed by Lou", done_at: "2026-11-10T18:00:00Z" };
  // (the case file's plan: Framing start Thu Nov 5, Framing complete with no date yet)
  const { plan } = build(w, { shoots: [
    Object.assign({ key: "progress-3", name: "Framing progress #3", seq: 3003, phase: "framing_progress", anchor: "framing_start", offset_days: 14,
      planned_date: "2026-11-19" }, gone),
    Object.assign({ key: "framing-complete", name: "Framing complete", seq: 4001, phase: "framing_complete", anchor: "framing_complete", offset_days: 1,
      planned_date: null }, gone),
    Object.assign({ key: "site-walk", name: "Site walk", seq: 1001, phase: "special", anchor: "fixed", offset_days: 0, planned_date: "2026-11-18" }, gone),
    Object.assign({ key: "added-2", name: "Roof sheathing", seq: 50002, phase: "special", anchor: "fixed", offset_days: 0, planned_date: "2026-11-17" }, gone)] });
  const rq = (key, to) => call(w, "sam", "photo_change_request", { p_plan: plan.id, p_kind: "bring_back", p_args: { shoot: key, to },
    p_base_rev: w.E.rows.photo_plans.find((p) => p.id === plan.id).rev, p_client_key: "back-days-" + key });
  for (const [key, to] of [["progress-3", "2026-11-24"], ["framing-complete", "2026-11-25"], ["site-walk", "2026-11-26"], ["added-2", "2026-11-27"]]) {
    const r = rq(key, to);
    assert.ok(r.data, key + ": " + JSON.stringify(r.error));
  }
  w.DEV.pc.run();
  const row = (k) => w.E.rows.photo_shoots.find((x) => x.plan_id === plan.id && x.key === k);
  const pm = M.toPlan(w.E.rows.photo_plans.find((p) => p.id === plan.id));
  const look = (k) => [row(k).status, row(k).planned_date, row(k).offset_days, row(k).fixed_date, M.anchorText(M.toShoot(row(k)), pm)];
  eq(look("progress-3"), ["planned", "2026-11-24", 19, null, "19 days after Framing start"], "the new offset from Framing start (Thu Nov 5)");
  eq(look("framing-complete"), ["planned", "2026-11-25", 1, "2026-11-25", "on a fixed day (it stopped following Framing complete)"], "a job date with no date: its fixed day");
  eq(look("site-walk"), ["planned", "2026-11-26", 0, "2026-11-26", "on a fixed day"], "a one-off: its new fixed day");
  eq(look("added-2"), ["planned", "2026-11-27", 0, "2026-11-27", "on a fixed day"], "an added shoot: its new fixed day");
  // a move takes the same day fields (one helper): Framing progress #3 one day later follows Framing start by 20 days
  const mv = call(w, "sam", "photo_change_request", { p_plan: plan.id, p_kind: "move_one", p_args: { shoot: "progress-3", to: "2026-11-25" },
    p_base_rev: w.E.rows.photo_plans.find((p) => p.id === plan.id).rev, p_client_key: "back-days-move-1" });
  assert.ok(mv.data, JSON.stringify(mv.error));
  w.DEV.pc.run();
  eq(look("progress-3"), ["planned", "2026-11-25", 20, null, "20 days after Framing start"]);
});

test("the demo's DCR server refuses an add's day in DCR Agents 2 2.4.0's add_refusal order (step 2's review round 2, SE §3.5): too_far first, then past and not_yet - each add case's agents code", { skip: noCases || noFake }, async () => {
  const w = await world();
  const DAY_CODES = ["too_far", "past", "not_yet"];
  const cases = C.preview.filter((c) => c.change.kind === "add" && c.pc === "2.4.0" && c.agents && DAY_CODES.indexOf(c.agents.code) !== -1);
  assert.ok(cases.length >= 5 && cases.some((c) => c.expected.refused === "too_far" && c.change.args.done !== true && c.change.args.to < C.today) &&
    cases.some((c) => c.expected.refused === "too_far" && c.change.args.done === true && c.change.args.to > C.today), "the two orders' cases (v6)");
  w.DEV.pc.state({ pcVersion: "2.4.0" });
  for (const c of cases) {
    const { plan } = build(w, c);
    // (as the change reaches the office computer: the database refuses these when asked, so it is written as new here)
    const id = ++nextRow;
    w.E.rows.photo_changes.push(Object.assign({}, F.p10PhotoCols.photo_changes, { id, plan_id: plan.id, ledger_id: plan.ledger_id, plan_local_id: plan.local_id,
      kind: "add", args: c.change.args, status: "new", requested_by: w.ID[c.by], requested_at: C.now, requester_admin: c.by === "olive",
      client_key: "pc-add-order-" + id, expect: {}, base_rev: plan.rev, target_key: null }));
    w.DEV.pc.run();
    const got = w.E.rows.photo_changes.find((x) => x.id === id);
    eq([got.status, got.error && got.error.code], ["refused", c.agents.code], c.name);
  }
});

test("the demo's seed: one added shoot (A000T8's added-1, open on its own day) and one removed one (A000T8's drone-check, kept as Removed with its why), each with its applied change; the files part's sending and the remove's has_files", { skip: noFake }, async () => {
  F = await loadFake();
  const E = F.createEngine({ maxFileSize: 500 * 1024 * 1024 });
  E.load(F.seed({ now: new Date() }));
  const t8 = E.rows.photo_plans.find((p) => p.project_code === "A000T8");
  const add = E.rows.photo_shoots.find((s) => s.plan_id === t8.id && s.key === "added-1");
  const rm = E.rows.photo_shoots.find((s) => s.plan_id === t8.id && s.key === "drone-check");
  eq([add.status, add.seq, add.anchor, add.fixed_date === add.planned_date, add.pin_day === add.planned_date, add.history[0].reason], ["planned", 50001, "fixed", true, true, "added"]);
  eq([rm.status, rm.done_source, /^Removed by Jordan: /.test(rm.done_note), rm.history[0].reason.indexOf("removed: ") === 0], ["skipped", "removed", true, true]);
  const ca = E.rows.photo_changes.find((c) => c.plan_id === t8.id && c.kind === "add");
  const cr = E.rows.photo_changes.find((c) => c.plan_id === t8.id && c.kind === "remove");
  eq([ca.status, ca.result.added[0].key, cr.status, cr.target_key, cr.result.removed[0].key], ["applied", "added-1", "applied", "drone-check", "drone-check"]);
  const today = F.companyDay(new Date());
  const sa = M.toShoot(add), sr = M.toShoot(rm);
  assert.match(V.historyLines(sa, today)[0].text, /^Added for /);
  assert.match(V.doneLine(sr, today), /^Removed [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}(, \d{4})? by Jordan - the crane blocks the airspace that week$/);
  assert.equal(M.monthGrid(sr.plannedDate.slice(0, 7), [M.toPlan(t8)], [sr], today).weeks.flat().some((c) => c.entries.length), false, "never on the Month");
  // a removed shoot of the seed can be brought back, the added one removed (no files)
  const field = F.PEOPLE.find((p) => p.key === "field").id;
  const pv = (plan, kind, args) => E.rpc({ uid: field }, "photo_change_preview", { p_plan: plan.id, p_kind: kind, p_args: args });
  eq([pv(t8, "bring_back", { shoot: "drone-check", to: rm.planned_date }).refused, pv(t8, "remove", { shoot: "added-1" }).refused,
    pv(t8, "remove", { shoot: "drone-check" }).refused], [null, null, "not_open"]);
  // the files part (p10-photo-files.js sending and removeHasFiles): A000T9's permit board copy is still open (sending);
  // its progress-2 copy stopped with its photos recorded and never counted - files for a remove, never for a bring back
  // (photo_drive_status' completion is no proof); its lot-before has a sealed hand-in (files)
  const t9 = E.rows.photo_plans.find((p) => p.project_code === "A000T9");
  eq([pv(t9, "remove", { shoot: "permit-board" }).refused, pv(t9, "remove", { shoot: "progress-2" }).refused, pv(t9, "remove", { shoot: "lot-before" }).refused,
    pv(t9, "remove", { shoot: "drone-check" }).refused], ["sending", "has_files", "has_files", "has_files"]);
  const p2 = E.rows.photo_shoots.find((s) => s.plan_id === t9.id && s.key === "progress-2");
  Object.assign(p2, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString() });
  assert.equal(pv(t9, "bring_back", { shoot: "progress-2", to: F.companyDay(new Date(Date.now() + 9 * 86400000)) }).refused, null,
    "a removed shoot with only a stopped copy's recorded photos comes back (never refused both Bring back and Mark done)");
});

test("the demo decides a shoot's files as app.photo_shoot_has_files does (step 2's fix of review round 6): a sealed hand-in and a counted photo, raw or video that is not removed - a documents-only hand-in is no files: a removed shoot's bring back goes through, its done is refused not_open, its completion is none; a photo or a RAW file makes it files", { skip: noFake }, async () => {
  F = await loadFake();
  const E = F.createEngine({ maxFileSize: 500 * 1024 * 1024 });
  E.load(F.seed({ now: new Date() }));
  const field = F.PEOPLE.find((p) => p.key === "field").id;
  const t9 = E.rows.photo_plans.find((p) => p.project_code === "A000T9");
  const pv = (kind, args) => E.rpc({ uid: field }, "photo_change_preview", { p_plan: t9.id, p_kind: kind, p_args: args });
  const status = (s) => E.rpc({ uid: field }, "photo_drive_status", { p_shoot: s.id });
  const to = F.companyDay(new Date(Date.now() + 9 * 86400000));
  const rm = (key) => {
    const s = E.rows.photo_shoots.find((x) => x.plan_id === t9.id && x.key === key);
    Object.assign(s, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: s.rev + 1 });
    return s;
  };
  const folderOf = (s) => E.rows.photo_drive_folders.filter((x) => x.kind === "shoot" && x.shoot_id === s.id && !x.retired_at).sort((a, b) => b.id - a.id)[0];
  const answers = (s, key) => ({ bring: pv("bring_back", { shoot: key, to }).refused, done: pv("done", { shoot: key }).refused, completion: status(s).completion });
  // the seed's drone-check (its counts with no rows, a sealed hand-in): its one file a document, in OneDrive
  const dc = rm("drone-check");
  const f = folderOf(dc);
  assert.ok(f && E.rows.photo_shoot_uploads.some((u) => u.folder_id === f.id && u.state === "sealed"), "a sealed hand-in");
  assert.deepEqual(answers(dc, "drone-check"), { bring: "has_files", done: null, completion: "closed_files" }, "the seed: its photos and a video");
  // (the folder's counts and its seed - the part of them with no rows - as app.photo_folder_rollup counts a document)
  const docs = { counted: 1, confirmed: 1, waiting: 0, photos: 0, videos: 0, others: 1, media_confirmed: 0, bytes: 1000, bytes_confirmed: 1000 };
  Object.assign(f, docs, { seed: Object.assign({}, f.seed, docs) });
  assert.deepEqual(answers(dc, "drone-check"), { bring: null, done: "not_open", completion: null }, "a documents-only hand-in: no files");
  // a folder whose files are rows (a phone's hand-in): a document is no file; a photo or a RAW file is, and a removed one is not
  const p1 = rm("progress-1");
  const g = folderOf(p1);
  const zero = { counted: 0, confirmed: 0, waiting: 0, photos: 0, videos: 0, others: 0, media_confirmed: 0, bytes: 0, bytes_confirmed: 0 };
  Object.assign(g, zero, { seed: Object.assign({}, zero), counted: 1, confirmed: 1, others: 1, bytes: 1000, bytes_confirmed: 1000 });
  const up = E.rows.photo_shoot_uploads.find((u) => u.folder_id === g.id && u.state === "sealed");
  assert.ok(up, "a sealed hand-in");
  const row = (kind, state) => {
    const r = { id: E.rows.photo_shoot_files.length + 1000, folder_id: g.id, last_upload_id: up.id, counted: true, source: "phone", path: "f." + kind,
      path_key: "f." + kind, kind, size: 1000, state };
    E.rows.photo_shoot_files.push(r);
    return r;
  };
  row("other", "confirmed");
  assert.deepEqual(answers(p1, "progress-1"), { bring: null, done: "not_open", completion: null }, "its one row a document");
  const photo = row("photo", "removed");
  assert.deepEqual(answers(p1, "progress-1").bring, null, "a photo taken off the hand-in: no file");
  photo.state = "waiting";
  assert.equal(answers(p1, "progress-1").bring, "has_files", "a counted photo still on its way");
  photo.state = "removed";
  row("raw", "confirmed");
  assert.equal(answers(p1, "progress-1").bring, "has_files", "a RAW file");
  // no sealed hand-in: never files
  up.state = "abandoned";
  assert.equal(pv("bring_back", { shoot: "progress-1", to }).refused, null, "no sealed hand-in");
});
