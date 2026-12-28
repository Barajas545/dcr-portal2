// Activity on the project page (site/js/pages/project-log.js; DCR Desktop 2 docs/PORTAL-PARITY.md §2.3 A1-A9, §6.2-6.5): the
// days and the order of Desktop 2, the chips and the words, a note that is kept until it is sent, an answer that never came,
// the usual steps, "⋯", the tick with Undo, a right that was taken away. Over the demo database; made-up words only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, place, $, $$, type, change, menu, pick, modal, answer, until, settle, store, PID } from "./pp1-page-kit.mjs";
import { DCR2 } from "../site/js/common2.js";
const log = await import("../site/js/pages/project-log.js");
const words = await import("../site/js/pages/kept-words.js");

const opts = { skip: !available };
const rows = () => $$("#lgList .pj-log").map((n) => ({ id: n.getAttribute("data-log"), text: n.querySelector(".pj-log-text").textContent, box: !!n.querySelector("[data-tick]"), done: n.classList.contains("nt-is-done") }));
const textOf = (n) => (n ? n.textContent : null);
const notesIn = (e) => e.rows.activity.filter((a) => a.project_id === PID && a.kind === "note").map((a) => a.text);
async function open(e, key, more) {
  const s = await signIn(e, key, more);
  s.host = place();
  await log.render(s.ctx, s.host);
  await settle();
  return s;
}

test("the lines by day, newest first, as Desktop 2 has them; the chips count and choose; the words are looked for as they are shown", opts, async () => {
  const e = await database();
  e.insert({ uid: e.rows.profiles.find((p) => p.role === "admin").id }, "activity", { project_id: PID, kind: "note", text: "Quoted $7,777 for a deck" });
  await open(e, "manager");                                        // (sees no prices)
  const all = rows();
  assert.ok(all.length > 10);
  assert.match(textOf($("#lgList .ac-day h3")), /^Today/);
  assert.equal($$("#lgList .ac-day h3 i").reduce((n, i) => n + Number(i.textContent), 0), all.length, "each day says how many");
  const chips = () => $$("#lgChips [data-lk]").map((n) => n.textContent + (n.getAttribute("aria-pressed") === "true" ? "!" : ""));
  assert.match(chips().join("|"), /^Notes \d+\|Status changes \d+\|Updates \d+\|Open to-dos 1$/);
  $("[data-lk=note]").click();
  assert.ok(rows().length < all.length && rows().every((r) => r.box), "notes only");
  assert.match(chips()[0], /!$/);
  $("[data-lk=note]").click();
  $("[data-lk=todos]").click();
  assert.deepEqual(rows().map((r) => r.text), ["Study drawings"]);
  type("#lgFind", "zebra");
  assert.match(textOf($("#lgList")), /Nothing matches/);
  $("[data-clear]").click();
  assert.equal(rows().length, all.length);
  // an amount is not shown to them, and not found by it either
  type("#lgFind", "amount hidden");
  assert.deepEqual(rows().filter((r) => !/\(amount hidden\b/.test(r.text)), []);      // (one of the made-up notes says where: "(amount hidden at the yard)")
  assert.ok(rows().some((r) => r.text === "Quoted (amount hidden) for a deck"));
  type("#lgFind", "7,777");
  assert.equal(rows().length, 0, "nobody learns an amount by looking for it");
});

test("an open to-do older than the lines shown stands at its own day, once; “Show older” reads on", opts, async () => {
  const e = await database();
  const uid = e.rows.profiles.find((p) => p.role === "manager").id;
  const [old] = e.insert({ uid }, "activity", { project_id: PID, kind: "note", text: "Follow up the estimate", todo: true });
  e.rows.activity.find((a) => a.id === old.id).created_at = "2026-01-05T18:00:00Z";
  for (let i = 0; i < 300; i++) e.insert({ uid }, "activity", { project_id: PID, kind: "note", text: "Busy day " + i });
  await open(e, "admin");
  let all = rows();
  assert.equal(all.filter((r) => r.text === "Follow up the estimate").length, 1);
  assert.ok(all.findIndex((r) => r.text === "Follow up the estimate") > all.findIndex((r) => r.text === "Busy day 5"), "at its day, not on top");
  assert.match(textOf($(".ac-foot")), /Showing the latest 300 entries and every open to-do\./);
  const was = all.length;
  $("[data-older]").click();
  await until(() => rows().length > was);
  all = rows();
  assert.equal(all.filter((r) => r.text === "Follow up the estimate").length, 1);
  assert.equal($(".ac-foot"), null, "everything is here now");
});

test("a note: kept while it is written, there again after a reload, sent as a to-do, gone from the device then", opts, async () => {
  const e = await database();
  store.clear();
  let s = await open(e, "lead");
  type("#lgText", "Hangers are short\non the north side");
  $("#lgTodo").click();
  assert.equal(textOf($("#lgMsg")), "Kept on this device until you send it.");
  assert.deepEqual([words.waitsIn("activity", s.me, PID), log.unkept(s.ctx)], [true, false]);
  const key = "dcr2:noteDraft:" + s.me.id + ":" + PID;
  assert.equal(JSON.parse(store.get(key)).t, "Hangers are short\non the north side");
  // the page is closed and opened again
  s = await open(e, "lead");
  assert.deepEqual([$("#lgText").value, $("#lgTodo").checked], ["Hangers are short\non the north side", true]);
  assert.match(textOf($("#lgMsg")), /^Not sent yet\. Kept on this device/);
  assert.equal(log.send(s.ctx, $("#lgText")), true, "Ctrl+Enter in the box");
  assert.equal($("#lgText").value, "", "it went: the box is free at once");
  assert.match(textOf($("#lgSent")), /Hangers are short/);
  await until(() => s.said.length);
  await settle();
  assert.equal(textOf($("#lgSent")), "");
  const made = e.rows.activity.filter((a) => a.text === "Hangers are short\non the north side");
  assert.deepEqual(made.map((a) => [a.kind, a.todo, a.project_id, a.created_by]), [["note", true, PID, s.me.id]]);
  assert.equal(store.has(key), false);
  assert.equal(rows()[0].text, "Hangers are short\non the north side");
  assert.equal(s.said[0].text, "To-do added.");
  assert.ok(s.calls.includes("poke tasks") && s.calls.includes("dots"), "Open tasks reads it too");
  assert.equal($("#lgTodo").checked, false);
  // a browser that keeps nothing: said, and the page may ask at leaving
  const set = localStorage.setItem;
  localStorage.setItem = () => { throw new Error("full"); };
  try {
    type("#lgText", "Another");
    assert.match(textOf($("#lgMsg")), /this browser does not keep it: send it before you leave/);
    assert.equal(log.unkept(s.ctx), true);
  } finally { localStorage.setItem = set; }
});

test("an answer that never came: the note is looked for, found, and not written twice; one that never got there is said so and stays", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "admin");
  weak.on = (what, how) => (what === "activity" && how === "insert" ? "lost" : undefined);
  type("#lgText", "Two joists are short");
  $("#lgBox").dispatchEvent({ type: "submit" });
  await until(() => s.said.length);
  assert.equal(s.said[0].text, "It was saved.");
  assert.deepEqual([$("#lgText").value, textOf($("#lgSent"))], ["", ""]);
  assert.equal(notesIn(e).filter((t) => t === "Two joists are short").length, 1);
  weak.on = (what, how) => (what === "activity" && how === "insert" ? "down" : undefined);
  type("#lgText", "Three joists are short");
  $("#lgBox").dispatchEvent({ type: "submit" });
  await until(() => /not saved/.test(textOf($("#lgMsg"))));
  assert.equal($("#lgText").value, "Three joists are short");
  // nobody can tell: the send went through, and neither its answer nor the look came back
  weak.on = (what, how) => (what === "activity" ? (how === "insert" ? "lost" : "down") : undefined);
  $("#lgBox").dispatchEvent({ type: "submit" });
  await until(() => /It may have been saved/.test(textOf($("#lgMsg"))));
  assert.equal($("#lgText").value, "", "nobody knows yet: it stands beside the box");
  assert.match(textOf($("#lgSent")), /Three joists are short/);
  assert.equal(notesIn(e).filter((t) => t === "Three joists are short").length, 1);
  // the page is closed over it: the next one finds the note by itself and takes it out of the box
  weak.on = null;
  await open(e, "admin");
  await until(() => textOf($("#lgSent")) === "");
  assert.equal($("#lgText").value, "");
  assert.equal(notesIn(e).filter((t) => t === "Three joists are short").length, 1, "never twice");
  assert.equal(Array.from(store.keys()).filter((k) => /noteDraft/.test(k)).length, 0);
});

test("the usual steps: what is there says so; one is added, then all the others, in the company's order", opts, async () => {
  const e = await database();
  const s = await open(e, "admin");
  $("#lgSteps").click();
  await until(() => menu().length > 3);
  assert.equal(menu()[0], "Add all not yet on this project (6)");
  assert.deepEqual($$(".mn .mn-i").slice(1, 4).map((n) => textOf(n.querySelector(".mn-n"))).map((t) => (/^Done /.test(t || "") ? "Done" : t)), ["Done", "on the list", null]);
  pick("Prepare labor estimate");
  await until(() => menu()[0] === "Add all not yet on this project (5)");
  await until(() => s.said.length);
  assert.equal(s.said[0].text, "Added to the to-dos — “Prepare labor estimate”.");
  weak.on = (() => { let n = 0; return (what, how) => (what === "activity" && how === "insert" && ++n === 3 ? { code: "23514", message: "refused", status: 400 } : undefined); })();
  pick("Add all");
  await until(() => s.said.length > 1);
  assert.match(s.said[1].text, /^2 steps were added\. “Write formal estimate” was not: /, "those added stay, the one refused is named");
  weak.on = null;
  await until(() => menu()[0] === "Add all not yet on this project (3)");
  pick("Add all");
  await until(() => menu()[0] === "Every step is on this project");
  await settle();
  const made = notesIn(e).filter((t) => /estimate|Get quotes|Send estimate/i.test(t));
  assert.equal(new Set(made).size, made.length, "none twice");
});

test("a note's box and its “⋯”: ticked off with a way back; its author makes it a to-do; a reader is offered nothing they may not do", opts, async () => {
  const e = await database();
  let s = await open(e, "lead");
  const row = () => $$("#lgList .pj-log").find((n) => /Study drawings/.test(n.textContent));
  row().querySelector("[data-tick]").click();
  await until(() => s.said.length);
  assert.equal(s.said[0].text, "Ticked off — “Study drawings”.");
  await settle();
  assert.ok(row().classList.contains("nt-is-done"));
  s.said[0].action.run();                                          // Undo
  await until(() => !row().classList.contains("nt-is-done"));
  assert.equal(s.said.length, 1, "Undo says nothing more");
  // a note of their own
  row().querySelector("[data-dots]").click();
  assert.deepEqual(menu(), ["Tick it off", "Copy"], "somebody else's note: not theirs to turn into a plain one");
  $(".mn-x").click();
  const mine = $$("#lgList .pj-log").find((n) => /Morning check-in/.test(n.textContent));
  mine.querySelector("[data-dots]").click();
  assert.deepEqual(menu(), ["Tick it off", "Make it a to-do", "Copy"]);
  pick("Make it a to-do");
  await until(() => s.said.length > 1);
  assert.equal(s.said[1].text, "“Morning check-in on the sandbox project.” is a to-do now.");
  // somebody else was first
  const uid = e.rows.profiles.find((p) => p.role === "admin").id, note = e.rows.activity.find((a) => a.text === "Study drawings");
  e.rpc({ uid }, "set_note_done", { p_id: note.id, p_version: note.version, p_done: true });
  row().querySelector("[data-tick]").click();
  await until(() => s.said.length > 2);
  assert.match(s.said[2].text, /already ticked that off\.$/);
  // who only reads
  s = await open(e, "field");
  assert.equal($("#lgText"), null);
  assert.equal($$("#lgList button[data-tick]").length, 0);
  $("#lgList [data-dots]").click();
  assert.deepEqual(menu(), ["Copy"]);
  $(".mn-x").click();
});

test("not allowed any more: the words are shown once, to copy, and are gone from the device then", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "lead");
  type("#lgText", "Nails for the deck");
  e.rows.profiles.find((p) => p.id === s.me.id).role = "field";                       // meanwhile, in the office
  $("#lgBox").dispatchEvent({ type: "submit" });
  await until(modal);
  assert.match(modal().textContent, /This was not sent/);
  assert.equal(modal().querySelector("textarea").value, "A note for Activity:\nNails for the deck");
  answer("Close");
  await until(() => !modal());
  await settle();
  assert.equal($("#lgText").value, "");
  assert.equal(Array.from(store.keys()).filter((k) => /noteDraft/.test(k)).length, 0);
  // the page opened after the right was gone, over words typed before: the same, for each thing the right was for
  const id = s.me.id, [task] = e.insert({ uid: e.rows.profiles.find((p) => p.role === "admin").id }, "tasks", { title: "Frame the deck", assigned_to: id, project_id: PID });
  store.set("dcr2:noteDraft:" + id + ":" + PID, JSON.stringify({ t: "Nails for the deck", at: Date.now() }));
  store.set("dcr2:taskDraft:" + id + ":" + task.id, JSON.stringify({ t: "Half is up", at: Date.now() }));
  store.set("dcr2:noteDraft:somebody-else:" + PID, JSON.stringify({ t: "not theirs", at: Date.now() }));
  const fred = Object.assign({}, s.me, { role: "field", canEdit: false, canCreateTasks: true }), p = words.judge(fred);
  await until(modal);
  assert.equal(modal().querySelector("textarea").value, "A note for Activity:\nNails for the deck");
  answer("Close");
  assert.equal(await p, true);
  assert.deepEqual(Array.from(store.keys()).filter((k) => /Draft/.test(k)).map((k) => k.replace(id, "ME")).sort(), ["dcr2:noteDraft:somebody-else:" + PID, "dcr2:taskDraft:ME:" + task.id]);
  assert.equal(await words.judge(s.me), false);
  assert.ok(DCR2);
});

test("a change somebody else made lights up; one's own does not; what is typed and what is chosen stays", opts, async () => {
  const e = await database();
  const s = await open(e, "admin");
  type("#lgText", "half a word");
  $("[data-lk=note]").click();
  const uid = e.rows.profiles.find((p) => p.role === "manager").id;
  const [n] = e.insert({ uid }, "activity", { project_id: PID, kind: "note", text: "Lumber comes Tuesday" });
  log.reload(s.ctx);
  await until(() => rows().some((r) => r.text === "Lumber comes Tuesday"));
  const row = $$("#lgList .pj-log").find((x) => x.getAttribute("data-log") === String(n.id));
  assert.ok(row.classList.contains("pj-glow"));
  assert.equal($$("#lgList .pj-glow").length, 1);
  assert.equal($("#lgText").value, "half a word");
  assert.equal($("[data-lk=note]").getAttribute("aria-pressed"), "true");
  change("#lgText", "");
});

test("Esc in the filter empties it first; with nothing in it the key goes on to the page", opts, async () => {
  const e = await database();
  await open(e, "admin");
  const all = rows().length, find = $("#lgFind");
  const esc = () => { const ev = { type: "keydown", key: "Escape", defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; document._dispatch(find, ev); return ev.defaultPrevented; };
  type("#lgFind", "zz nothing has these words");
  assert.equal(rows().length, 0);
  assert.deepEqual([esc(), find.value, rows().length], [true, "", all]);
  assert.equal(esc(), false);
});

test("the keyboard stays: on the box after “Add note”, on the note's tick after a tick; a line is known by its number", opts, async () => {
  const e = await database();
  store.clear();
  const s = await open(e, "admin"), fine = globalThis.window.matchMedia;
  globalThis.window.matchMedia = (q) => ({ matches: /fine/.test(q), addEventListener() {} });
  try {
    type("#lgText", "Two more bundles of studs");
    $("#lgSave").focus();
    document._dispatch($("#lgBox"), { type: "submit" });
    assert.deepEqual([$("#lgSave").disabled, $("#lgSave").getAttribute("aria-disabled")], [false, "true"]);
    await until(() => s.said.length);
    assert.ok(document.activeElement === $("#lgText"));
    await settle();
    const tick = $("#lgList [data-tick]"), id = tick.getAttribute("data-tick");
    tick.focus();
    tick.click();
    assert.deepEqual([tick.disabled, tick.getAttribute("aria-disabled")], [false, "true"]);
    await until(() => s.said.some((x) => /Ticked off|not done any more/.test(x.text)));
    await settle();
    assert.deepEqual([document.activeElement.isConnected, document.activeElement.getAttribute("data-tick")], [true, id]);
    assert.deepEqual([log.shows("activity", id), log.shows("activity", 999999), log.shows("tasks", id)], [true, false, false]);
  } finally { globalThis.window.matchMedia = fine; }
});
