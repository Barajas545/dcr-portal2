// The project page's Journal and amounts (DCR Desktop 2 docs/PORTAL-PARITY.md §5.4): a person without “Sees prices” never has an
// amount of the database in the form or on the device, whichever box holds it and whenever the right went away; what they
// type themselves stays as typed. Over the demo database; made-up words and amounts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, place, $, $$, type, settle, sleep, store, until, modal, answer, PID } from "./pp1-page-kit.mjs";
import { createSync } from "../site/js/pages/journal-sync.js";
const opts = { skip: !available };
const page = available ? await import("../site/js/pages/project-journal.js") : null;
const AMOUNT = /7,?10[1-9]/;
const draft = () => Array.from(store.entries()).filter(([k]) => k.startsWith("dcr2JrnDraft:")).map(([, v]) => v).join("\n");

let host = null;                  // one place for the whole file: the tab listens on it once, as on its page
async function start(cols, first) {
  store.clear();
  const e = await database(), row = e.rows.journal_entries.find((r) => r.project_id === PID && !r.deleted_at);
  Object.assign(row, { title: "Walls up", body: "All good", weather: "Clear", crew_size: 4, hours: 32 }, cols);
  const open = async (key) => {
    const s = await signIn(e, key);
    host = host || place();
    Object.assign(s.ctx, { canJournal: true, canFiles: false, editing: [], setEditing: (on) => s.ctx.editing.push(on) });
    await page.render(s.ctx, host);
    await until(() => $("#jrList") && $$(".pj-jrn").length);
    return s;
  };
  const s = await open(first || "lead");
  return { e, row, s, open, item: () => $$(".pj-jrn").find((n) => n.getAttribute("data-jrn-row") === String(row.id)) };
}

for (const [box, cols] of [["headline", { title: "Deposit $7,101.01" }], ["write-up", { body: "Paid $7,102.01 today" }], ["weather", { weather: "Clear, crane day $7,103.01" }]]) {
  test("an amount in the " + box + " alone: the entry can not be opened in the form by who sees no prices", opts, async () => {
    const t = await start(cols);
    assert.ok(!AMOUNT.test($("#here").innerHTML), "masked in the list");
    assert.ok(!t.item().querySelector("[data-jrn-edit]"), "no pencil that works");
    assert.ok(!AMOUNT.test(draft()));
    await t.open("manager");
    assert.ok(!t.item().querySelector("[data-jrn-edit]"), "a manager sees no prices either");
    await t.open("admin");
    assert.ok(t.item().querySelector("[data-jrn-edit]"), "who sees prices opens it");
  });
}

test("“Sees prices” taken away while an entry is open in the form: it closes, and the words leave the device", opts, async () => {
  const t = await start({ weather: "Clear, crane day $7,103.01" }, "admin");
  t.item().querySelector("[data-jrn-edit]").click();
  assert.match($("#jrWx").value, AMOUNT);
  type("#jrCrew", "4");                                        // (written, nothing changed)
  assert.match(draft(), AMOUNT);
  const me = t.s.me;
  Object.assign(t.e.rows.profiles.find((p) => p.id === me.id), { role: "manager", can_see_prices: false });
  const s = await t.open("admin");
  assert.equal(s.ctx.prices, false, "the same person, without the right");
  assert.equal($("#jrWx").value, "", "a new, empty form");
  assert.ok(!AMOUNT.test($("#here").innerHTML + draft()), draft());
  assert.match(t.item().textContent, /crane day \(amount hidden\)/);
  assert.match(s.said.map((x) => x.text).join(" "), /holds an amount hidden for you/);
  assert.equal(modal(), null, "everything was saved: nothing to copy");
});

test("… with something in it that was not saved: shown once, without the amount, to copy", opts, async () => {
  const t = await start({ body: "Paid $7,102.01 today" }, "admin");
  const key = "dcr2JrnDraft:" + t.s.me.id + ":" + PID;
  t.item().querySelector("[data-jrn-edit]").click();
  type("#jrCrew", "4");
  const d = JSON.parse(store.get(key));
  assert.equal(d.pr, true);
  store.set(key, JSON.stringify({ ...d, body: d.body + " and the gate code changed" }));
  t.e.rows.profiles.find((p) => p.id === t.s.me.id).can_see_prices = false;
  Object.assign(t.e.rows.profiles.find((p) => p.id === t.s.me.id), { role: "manager" });
  await t.open("admin");
  await until(modal);
  assert.match(modal().querySelector("textarea").value, /write-up: Paid \(amount hidden\) today and the gate code changed/);
  assert.match(modal().textContent, /not saved/i);
  answer("Close");
  await settle();
  assert.ok(!AMOUNT.test($("#here").innerHTML + draft()));
  assert.equal(t.row.body, "Paid $7,102.01 today", "and nothing was sent");
});

test("what a person without prices types themselves stays in the form as typed, also when the page is opened again", opts, async () => {
  const t = await start({});
  const mine = t.e.rows.journal_entries.length;
  type("#jrBody", "Extra lumber, about $7,104.01");
  await until(() => t.e.rows.journal_entries.length === mine + 1, 4000);
  await until(() => /"id":/.test(draft()));
  await sleep(30);
  await t.open("lead");
  assert.equal($("#jrBody").value, "Extra lumber, about $7,104.01");
  assert.match(draft(), /7,104\.01/);
  assert.equal(modal(), null);
});

test("a colleague's amount that another page took into the kept draft (its sweep saves entries too): the form closes", opts, async () => {
  const t = await start({});
  t.item().querySelector("[data-jrn-edit]").click();
  type("#jrCrew", "5");
  const sync = createSync({ lock: (fn) => fn(), storage: { get: (k) => store.get(k) || null, set: (k, v) => { if (v == null) store.delete(k); else store.set(k, v); }, keys: () => Array.from(store.keys()) },
    repo: { patchRow: async (id, version, cols) => {
      if (version < 9) throw Object.assign(new Error("someone else"), { code: "PT409", current: { ...t.row, id, version: 9, body: "Deposit $7,105.01 came in" } });
      return { ...t.row, ...cols, id, version: 10, body: "Deposit $7,105.01 came in" };
    } }, bindEntry: async () => {} });
  Object.assign(t.row, { body: "Deposit $7,105.01 came in", version: 10, crew_size: 5 });
  await sync.sweep(t.s.me.id);
  assert.match(draft(), AMOUNT, "(the other page took it in)");
  await t.open("lead");
  assert.equal($("#jrBody").value, "");
  assert.ok(!AMOUNT.test($("#here").innerHTML + draft()));
});

test("two people at once: “Yours was …” shows a person's own words as they typed them", opts, async () => {
  const t = await start({});
  t.item().querySelector("[data-jrn-edit]").click();
  const key = "dcr2JrnDraft:" + t.s.me.id + ":" + PID;
  type("#jrBody", "Rate is $7,106.01, says Alex <b>Kim</b>");
  const d = JSON.parse(store.get(key));
  store.set(key, JSON.stringify({ ...d, body: "All good", conflicts: { body: d.body } }));
  await t.open("lead");
  assert.match($("#jrClash").textContent, /Yours was “Rate is \$7,106\.01, says Alex <b>Kim<\/b>”/);
  assert.equal($("#jrClash").querySelector("b"), null, "as text, never as markup");
});
