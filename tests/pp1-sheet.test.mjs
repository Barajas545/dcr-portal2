// The project page's one sheet (site/js/pages/sheet.js; DCR Desktop 2 docs/PORTAL-PARITY.md §4.0, §6.5): Save, Save and
// next, "Save changes?" at closing, a clash, and an answer that never came - an "add" is never simply sent again, the
// list is read first. And the message with one button at the foot (js/common2.js toast). Made-up words only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDom } from "./console/console-page-dom.mjs";

globalThis.Node = class { static [Symbol.hasInstance](x) { return !!x && typeof x.nodeType === "number"; } };
const common2 = await import("../site/js/common2.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
globalThis.window = { DCR2: common2.DCR2, addEventListener() {}, removeEventListener() {} };
globalThis.document = makeDom();
globalThis.getComputedStyle = () => ({ lineHeight: "21px" });
const S = await import("../site/js/pages/sheet.js");

const $ = (id) => document.getElementById(id);
const modal = () => { const h = $("dcrModalHost"); return h && h.classList.contains("open") ? h : null; };
const press = (words) => { const b = modal().querySelectorAll("button").find((n) => n.textContent === words); assert.ok(b, words); b.click(); };
const BODY = '<div class="es-form"><label for="fTitle">Title</label><input id="fTitle" value=""></div>';
const type = (v) => { const n = $("fTitle"); n.value = v; document._dispatch(n, { type: "input" }); };
const act = (a) => document.querySelector('#pjSheet [data-act="' + a + '"]').click();
const open = () => !!$("pjSheet") && !$("pjSheet").hidden;

test("Save: the buttons rest while it is on its way, the sheet closes once it went through; a refusal is said in words and nothing typed is lost", async () => {
  let answer = null, sent = 0;
  S.openForm({ title: "New task", body: BODY, save: "Add task", onSave() { sent += 1; return new Promise((res, rej) => { answer = { res, rej }; }); } });
  assert.ok(open());
  type("Order the hangers");
  act("save");
  assert.equal($("esSave").disabled, true);
  act("save");
  act("close");
  await sleep(5);
  assert.deepEqual([sent, open()], [1, true], "one send, and it cannot be closed under a save");
  answer.rej({ code: "42501", message: "permission denied", status: 403 });
  await sleep(10);
  assert.ok(open());
  assert.equal($("fTitle").value, "Order the hangers");
  assert.ok($("esSheetErr").textContent.length > 5, "why, in words");
  assert.equal(document.querySelector("#pjSheet .es-sheet-ft").children[0], $("esSheetErr"), "it stands over the buttons, not at the end of a long form");
  assert.equal($("esSave").disabled, false);
  act("save");
  answer.res({});
  await sleep(10);
  assert.deepEqual([sent, open()], [2, false]);
});

test("closing over typed words asks “Save changes?”: Cancel stays, Don't save leaves, Save saves and then closes; nothing typed closes unasked", async () => {
  let sent = 0;
  const again = () => S.openForm({ title: "Task", body: BODY, question: "This task has changes that are not saved yet.", onSave: async () => { sent += 1; } });
  again();
  act("close");
  await sleep(10);
  assert.deepEqual([open(), modal()], [false, null], "nothing typed: closed, no question");
  again(); type("x");
  act("close"); await sleep(10);
  assert.match(modal().textContent, /Save changes\?.*This task has changes that are not saved yet\./);
  press("Cancel"); await sleep(10);
  assert.ok(open());
  act("close"); await sleep(10); press("Don't save"); await sleep(10);
  assert.deepEqual([open(), sent], [false, 0]);
  again(); type("y");
  act("close"); await sleep(10); press("Save"); await sleep(20);
  assert.deepEqual([open(), sent], [false, 1]);
});

test("Save and next: the same sheet with an empty form, ready for the next one", async () => {
  const sent = [];
  S.openForm({ title: "New task", body: BODY, next: true, fresh: () => BODY, onSave: async (o) => { sent.push([$("fTitle").value, o.next]); } });
  type("One");
  act("saveNext"); await sleep(10);
  assert.ok(open());
  assert.equal($("fTitle").value, "");
  type("Two");
  act("save"); await sleep(10);
  assert.deepEqual([sent, open()], [[["One", true], ["Two", false]], false]);
});

test("an add whose answer never came is not sent again: the list is read; found - it was saved; not found - it may be tried again; not readable - “may have been saved”, and Look again", async () => {
  const lost = Object.assign(new TypeError("Failed to fetch"), { status: 0 });
  let sent = 0, finds = [];
  const go = (found) => { finds = found.slice(); sent = 0; S.openForm({ title: "New task", body: BODY, onSave: async () => { sent += 1; throw lost; },
    findMade: async () => { const f = finds.shift(); if (f instanceof Error) throw f; return f; } }); type("Once"); };
  go([{ id: 9 }]);
  act("save"); await sleep(15);
  assert.deepEqual([open(), sent], [false, 1], "it was there: saved, once");

  go([null]);
  act("save"); await sleep(15);
  assert.ok(open());
  assert.match($("esSheetErr").textContent, /was not saved: try again/i);
  assert.equal($("esSave").disabled, false);
  assert.equal($("fTitle").value, "Once");
  document.querySelector('#pjSheet [data-act="close"]').click(); await sleep(10); press("Don't save"); await sleep(10);

  go([lost, { id: 9 }]);
  act("save"); await sleep(15);
  assert.ok(open());
  assert.match($("esSheetNotice").textContent, /may have been saved already/);
  assert.equal($("esSave").disabled, true, "Save is off until the list was read");
  act("lookAgain"); await sleep(15);
  assert.deepEqual([open(), sent], [false, 1]);
});

test("a clash shows both values of each field and answers with the one picked", async () => {
  const f = S.openForm({ title: "Task", body: BODY, onSave: async () => {} });
  const p = f.clash([{ label: "the due date", theirs: "Fri, Oct 9", mine: "<b>Mon</b>" }], "Sam Rivera");
  const panel = $("esClash");
  assert.match(panel.textContent, /Sam Rivera saved this first\..*theirs Fri, Oct 9 · yours <b>Mon<\/b>/);
  act("useMine");
  assert.equal(await p, "mine");
  assert.equal($("esClash"), null);
  await f.close(true);
});

test("which failures are the connection's: no status, 408, a gateway's 5xx, a dropped request; never the database's word", () => {
  for (const e of [{ code: "offline" }, new TypeError("Failed to fetch"), { status: 0 }, { status: 503 }, { status: 504 }, { status: 408 }, { message: "Load failed" }]) assert.equal(S.unanswered(e), true, JSON.stringify(e));
  for (const e of [null, { code: "42501", status: 403 }, { code: "23514", status: 400 }, { code: "40001", status: 409 }, { status: 500, code: "P0001" }]) assert.equal(S.unanswered(e), false, JSON.stringify(e));
});

test("the message at the foot can hold one button: pressing it runs once and takes the message away, a tap beside it does not; without one it is as it was", async () => {
  let undone = 0;
  common2.DCR2.toast("Task done", { kind: "ok", ms: 60000, action: { label: "Undo", run: () => { undone += 1; } } });
  const t = document.querySelectorAll(".dcr2-toast").find((n) => /Task done/.test(n.textContent));
  assert.ok(t.classList.contains("has-act"));
  t.click();
  assert.ok(!t.classList.contains("out"), "a tap beside the button does not lose it");
  const b = t.querySelector("button");
  assert.equal(b.textContent, "Undo");
  b.click(); b.click();
  assert.equal(undone, 1);
  assert.ok(t.classList.contains("out"));
  common2.DCR2.toast("Saved", "ok");
  const plain = document.querySelectorAll(".dcr2-toast").find((n) => n.textContent === "Saved");
  assert.equal(plain.querySelector("button"), null);
  plain.click();
  assert.ok(plain.classList.contains("out"));
  await sleep(300);
});

test("the keyboard never leaves the open sheet: it waits on × while “Save” rests, goes back to it, and Esc from the page behind is the sheet's", async () => {
  let answer = null;
  S.openForm({ title: "New task", body: BODY, save: "Add task", onSave() { return new Promise((res, rej) => { answer = { res, rej }; }); } });
  await sleep(40);                                                                 // (it opens with the keyboard in its first box)
  type("Order the hangers");
  $("esSave").focus();
  act("save");
  const x = document.querySelector("#pjSheet .es-x");
  assert.ok(document.activeElement === x, document.activeElement.outerHTML);
  answer.rej(Object.assign(new Error("Failed to fetch"), { status: 0 }));
  await sleep(20);
  assert.ok(document.activeElement === $("esSave"), document.activeElement.outerHTML);
  // the person writes on while it is sent: nothing is taken from them
  $("fTitle").focus();
  act("save");
  answer.rej(Object.assign(new Error("No"), { code: "23514", status: 400 }));
  await sleep(20);
  assert.ok(document.activeElement === $("fTitle"), document.activeElement.outerHTML);
  // a click on plain words behind left the keyboard on the page (Tab there: tools/e2e-pp1.mjs, in a real browser)
  document.activeElement.blur();
  document._dispatch(document.body, { type: "keydown", key: "Escape" });
  await sleep(20);
  assert.ok(modal(), "typed words: it asks");
  press("Don't save");
  await sleep(20);
  assert.ok(!open());
  document._dispatch(document.body, { type: "keydown", key: "Escape" });           // (closed: nothing to do)
  assert.ok(!modal());
});
