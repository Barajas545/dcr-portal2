// The box that asks (site/js/common2.js modal) and the box with words that can't go any more (site/js/pages/kept-words.js
// showWords, judge): Enter is the button that has the focus; words that are in no other place are not lost by a tap beside
// the box, by Esc or by a copy the browser refused (DCR Desktop 2 docs/PORTAL-PARITY.md §4.0, §6.3 rule 4). Over the demo
// database; made-up words only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, place, $, $$, type, pick, modal, answer, until, settle, sleep, store } from "./pp1-page-kit.mjs";
const tab = await import("../site/js/pages/project-tasks.js");
const words = await import("../site/js/pages/kept-words.js");
const { DCR2 } = await import("../site/js/common2.js");

const opts = { skip: !available };
const INSPECT = "Schedule the framing inspection", REVIEW = "Review the change order wording", TYPED = "The crane comes Tuesday";
const press = (key, on) => { const n = on || document.activeElement; const ev = { type: "keydown", key, shiftKey: false }; document._dispatch(n, ev); return ev; };
const beside = () => document._dispatch($("#dcrModalHost"), { type: "click" });
const waits = () => Array.from(store.entries()).filter(([k]) => /^dcr2:(noteDraft|newTask|taskEdit|taskDraft):/.test(k)).map(([, v]) => v).join("\n");
const card = (w) => $$("#tkList .pt-row").find((n) => n.textContent.includes(w));
/** The browser's clipboard: copied, what is on it; does it let the page? */
const clip = { copied: null, lets: true };
Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { if (!clip.lets) throw new Error("NotAllowedError"); clip.copied = t; } } });

/** A lead's update waited on this device, and the office made the account view-only: the words are in the box, nowhere else. */
async function lost() {
  const e = await database();
  store.clear();
  Object.assign(clip, { copied: null, lets: true });
  const was = await signIn(e, "lead");
  await tab.render(was.ctx, place());
  await settle();
  if (!card(INSPECT).querySelector("[data-note]")) card(INSPECT).querySelector("[data-open]").click();
  type('[data-note="' + e.rows.tasks.find((t) => t.title === INSPECT).id + '"]', TYPED);
  e.rows.profiles.find((p) => p.role === "lead").role = "viewer";
  const s = await signIn(e, "lead");
  place();
  const seen = words.judge(s.me);
  await until(modal);
  assert.equal($("#dcrModalHost textarea").value.endsWith(TYPED), true);
  return { s, seen };
}

test("Enter in a question is the button that has the focus; on a field or beside them it is OK, in a safe one Cancel", opts, async () => {
  const at = async (o, id, key) => {
    const r = DCR2.modal(Object.assign({ title: "Save changes?", message: "Something was typed.", okText: "Save" }, o));
    await sleep(35);                                                                // (the box puts the keyboard where it starts)
    if (id) $(id).focus();
    const ev = press(key || "Enter", id === null ? $("#dcrModalHost") : null), v = await r;
    assert.equal(ev.defaultPrevented, true);
    assert.equal(modal(), null);
    return v;
  };
  place();
  for (const o of [{}, { danger: true }, { altText: "Don’t save" }, { fields: [{ name: "t", label: "Title", value: "Beam" }] }]) assert.equal(await at(o, "#dcrMoNo"), null, "Cancel: " + JSON.stringify(o));
  assert.equal(await at({ altText: "Don’t save" }, "#dcrMoAlt"), "alt");
  assert.equal(await at({}, "#dcrMoYes"), true);
  assert.equal(await at({}), true, "as it opens: OK has the focus");
  assert.equal(await at({}, null), true, "beside the buttons");
  assert.deepEqual(await at({ fields: [{ name: "t", label: "Title", value: "Beam" }] }), { t: "Beam" }, "in the field");
  // (safe: as before)
  assert.equal(await at({ safe: true }), null);
  assert.equal(await at({ safe: true }, null), null);
  assert.equal(await at({ safe: true }, "#dcrMoYes"), true);
  assert.equal(await at({}, "#dcrMoYes", "Escape"), null);
});

test("“Delete this task?” opens on Cancel: Enter keeps the task", opts, async () => {
  const e = await database(), s = await signIn(e, "manager");
  store.clear();
  await tab.render(s.ctx, place());
  await settle();
  const ask = async () => { card(REVIEW).querySelector("[data-dots]").click(); pick("Delete the task"); await until(modal); };
  await ask();
  await until(() => document.activeElement === $("#dcrMoNo"));
  press("Enter");
  await until(() => !modal());
  await settle();
  assert.ok(e.rows.tasks.find((t) => t.title === REVIEW));
  await ask();
  await sleep(35);
  $("#dcrMoYes").focus();
  press("Enter");
  await until(() => !e.rows.tasks.find((t) => t.title === REVIEW));
});

test("words that can't go: a tap beside the box and Esc do not close it; its button does, and then they leave the device", opts, async () => {
  const { seen } = await lost();
  beside();
  press("Escape");
  await sleep(30);
  assert.ok(modal(), "still open");
  assert.match(waits(), new RegExp(TYPED));
  answer("Close");
  assert.equal(await seen, true);
  assert.equal(waits(), "");
});

test("“Copy the words”: copied, the box closes and they leave the device; the browser did not let it, the box stays and they are marked", opts, async () => {
  const a = await lost();
  answer("Copy the words");
  assert.equal(await a.seen, true);
  assert.match(clip.copied, new RegExp(TYPED));
  assert.equal(waits(), "");
  const b = await lost();
  clip.lets = false;
  let marked = 0;
  const box = $("#dcrModalHost textarea"), was = box.select;
  box.select = function () { marked++; if (was) was.call(this); };
  answer("Copy the words");
  await until(() => /did not let the page copy/.test($("#dcrModalHost").textContent));
  assert.equal(marked, 1);
  assert.equal(document.activeElement, box);
  assert.match(waits(), new RegExp(TYPED));
  // emptied, and now it lets: what is copied is what the person had typed, never nothing
  clip.lets = true;
  type("#dcrModalHost textarea", "");
  answer("Copy the words");
  assert.equal(await b.seen, true);
  assert.match(clip.copied, new RegExp(TYPED));
  assert.equal(waits(), "");
});

test("a question that comes while such a box is open waits for it", opts, async () => {
  const { seen } = await lost();
  let said;
  DCR2.confirm("Sign out?").then((v) => { said = v; });
  await sleep(20);
  assert.match($("#dcrModalHost").textContent, /Copy it if you still need it/);
  answer("Close");
  await seen;
  await until(() => /Sign out\?/.test(modal() ? modal().textContent : ""));
  answer("Cancel");
  await until(() => said === false);
});

test("the page goes while such a box is open: the next visit shows the words again", opts, async () => {
  const { s } = await lost();
  assert.match(waits(), new RegExp(TYPED), "still on the device");
  // (the next visit: the box is gone, and its own modules know nothing of it)
  document.body.innerHTML = "";
  const win = globalThis.window, doc = globalThis.document;
  delete globalThis.window;
  delete globalThis.document;                                                          // (as the kit reads it the first time)
  const next = await import("../site/js/common2.js?again=1");
  Object.assign(globalThis, { window: win, document: doc });
  const again = await import("../site/js/pages/kept-words.js?again=1");
  try {
    window.DCR2 = next.DCR2;
    const seen = again.judge(s.me);
    await until(modal);
    assert.ok($("#dcrModalHost textarea").value.endsWith(TYPED));
    answer("Close");
    assert.equal(await seen, true);
    assert.equal(waits(), "");
  } finally { window.DCR2 = DCR2; }
});
