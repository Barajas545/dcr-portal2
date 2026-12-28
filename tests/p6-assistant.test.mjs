// P6 (the personal assistants): site/js/map/assistant.js (the badge, company time, the refusal words, the
// office's item), site/js/repo/assistant.js over a stub client (migration M6's names and parameters, one place:
// RPC) and over the DEMO database (tools/fake/p6.js, M6's rules: the person's own assistant only; the old GET
// and POST answers; the office reads the chat only with office_reads on; the office's items only ticked by the
// person; the limits; a client id once). Made-up data only; tools/schema-check.mjs runs the same modules against
// the real migration. An admin's answer from the company's records (DCR Desktop 2 docs/ADMIN-ASSISTANT.md, cited AA):
// its cards cleaned, its links only from digits, the switch and the look-up log, the demo database's rules for them;
// the two pages driven are tests/p6-assistant-company.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { available, person, clientAs, loadFake } from "./pages-engine.mjs";
import { useClient } from "../site/js/repo/_db.js";
import * as repo from "../site/js/repo/assistant.js";
import { assistantBadge, localStamp, refusalText, itemFields, companyOn, shownChat, lookingOf, twiceIds, openHref, tableCard, cellText, tapCard, updateKey,
  lookLog, plainLine, plainWords, mailDraft, MAILTO_MAX, COMPANY, keptLine, keptBlock, keptSame } from "../site/js/map/assistant.js";

const skip = !available && "the demo database (tools/fake) is not here";
const NOW = new Date("2026-10-21T17:30:00Z");        // 10:30 am in the company's zone

/* checked against app.clean_line and app.clean_block of the real migration when they were written */
test("typed words as the database keeps them, to look a change up by", () => {
  assert.deepEqual([" Call the  yard ", "a\tb\r\nc\u00a0 d", "\u0007x", null].map(keptLine), ["Call the yard", "a b c d", "x", ""]);
  assert.deepEqual(["green one ", "\n a \r\n\r\n\r\n\r\nb\tc\t\n\n", "a\u2028b\u0007", undefined].map(keptBlock), ["green one", "a\n\nb c", "a\nb", ""]);
  assert.deepEqual([keptSame("text", "Call the yard", "Call the  yard "), keptSame("notes", "a\nb", "a \nb\n"), keptSame("notes", "a b", "a  b"), keptSame("remind", null, ""),
    keptSame("remind", 30, "30"), keptSame("due", "", "2026-12-28")], [true, true, false, true, true, false]);
});

test("the home page's badge: answers not read yet (red), else what is due today (dim); nothing for an assistant that is off", () => {
  assert.deepEqual(assistantBadge({ linked: true, enabled: true, unread: 2, dueToday: 3 }), { text: "2 new", cls: "warn" });
  assert.deepEqual(assistantBadge({ enabled: true, unread: 0, dueToday: 3 }), { text: "3 today", cls: "dim" });
  assert.equal(assistantBadge({ enabled: true, unread: 0, dueToday: 0 }), null);
  assert.equal(assistantBadge({ enabled: false, unread: 4, dueToday: 1 }), null);
  assert.equal(assistantBadge(null), null);
  const dash = readFileSync(new URL("../site/js/shell/dashboard.js", import.meta.url), "utf8");
  assert.ok(dash.includes("try { b = assistantBadge(await assistantPage({ summary: true })); } catch (e) { return; }"), "the counts-only answer");
  assert.match(dash, /myTasksBadge\(\);\s*myAssistantBadge\(\);/);
});

test("company time, the refusal words, the office's item", () => {
  assert.equal(localStamp(NOW), "2026-10-21T10:30");
  assert.equal(localStamp(new Date("2026-01-15T01:05:00Z")), "2026-01-14T17:05", "winter, the day before in UTC terms");
  assert.equal(refusalText({ code: "PT409", status: 409, message: "Wait for your assistant to answer first." }), "Wait for your assistant to answer first.");
  assert.equal(refusalText({ code: "NETWORK", message: "No answer from the database." }), "");
  assert.equal(refusalText({ message: "TypeError: Failed to fetch", status: 0 }), "");
  assert.match(refusalText({ code: "PGRST202", status: 404, message: "Could not find the function" }), /phase 6/);
  assert.deepEqual(itemFields("event", { text: " Inspection ", day: "2026-10-22", time: "09:00", end: "10:00", location: "", remind: "30", notes: "" }),
    { kind: "event", text: "Inspection", at: "2026-10-22T09:00", end: "2026-10-22T10:00", location: "", remind: 30, notes: "" });
  assert.deepEqual(itemFields("todo", { text: "x", due: "" }), { kind: "todo", text: "x", due: "", notes: "" });
  assert.deepEqual(itemFields("reminder", { text: "y", day: "2026-10-22", time: "08:00" }, true), { text: "y", at: "2026-10-22T08:00" }, "a change: no kind");
  assert.equal(itemFields("event", { text: "z", day: "2026-10-22", time: "08:00", remind: "" }).remind, null);
});

test("repo/assistant: every M6 call by name and parameter (RPC is the one list); an op the old page never sent is refused before the database", async () => {
  const calls = [];
  useClient({ rpc: async (name, args) => { calls.push([name, args]); return { data: { people: [{ profile_id: "p1" }, {}] }, error: null }; } });
  await repo.page({ agenda: true });
  await repo.page({ rev: "12" });
  await repo.page({ summary: true });
  await repo.op("item.add", { item: { kind: "todo", text: "x" } });
  await repo.op("read");
  await repo.say("Hi", "c1");
  await repo.pcStatus();
  assert.deepEqual(await repo.officeList(), [{ profile_id: "p1" }], "rows without a person are dropped");
  await repo.officeSet("p1", true);
  await repo.officeSet("p1", true, false);
  await repo.officeView("p1");
  await repo.officeItem("p1", "add", null, { kind: "todo", text: "z" });
  await repo.officeItem("p1", "delete", "i_abcdef12");
  await repo.lookLog();
  await repo.lookLog(400);
  await assert.rejects(repo.op("say", { text: "x" }), (e) => e.code === "22023", "a message goes through say()");
  await assert.rejects(repo.op("drop.table"), (e) => e.code === "22023");
  assert.deepEqual(calls, [
    ["my_assistant", { p_agenda: true, p_rev: null, p_summary: false }],
    ["my_assistant", { p_agenda: false, p_rev: 12, p_summary: false }],
    ["my_assistant", { p_agenda: false, p_rev: null, p_summary: true }],
    ["assistant_op", { p_op: "item.add", p_body: { item: { kind: "todo", text: "x" } } }],
    ["assistant_op", { p_op: "read", p_body: {} }],
    ["assistant_say", { p_text: "Hi", p_client_id: "c1" }],
    ["assistant_pc_status", {}],
    ["assistant_office_list", {}],
    ["assistant_set", { p_profile_id: "p1", p_on: true, p_office_reads: null }],
    ["assistant_set", { p_profile_id: "p1", p_on: true, p_office_reads: false }],
    ["assistant_office_view", { p_profile_id: "p1" }],
    ["assistant_office_item", { p_profile_id: "p1", p_do: "add", p_item_id: null, p_item: { kind: "todo", text: "z" } }],
    ["assistant_office_item", { p_profile_id: "p1", p_do: "delete", p_item_id: "i_abcdef12", p_item: null }],
    ["assistant_look_log", { p_days: 7 }],
    ["assistant_look_log", { p_days: 90 }],
  ]);
  assert.deepEqual(Object.values(repo.RPC).sort(), [...new Set(calls.map((c) => c[0]))].sort(), "RPC names every call");
  useClient(null);
});

test("the demo database: the old GET — off and 'ask the office', the badge's counts, 'unchanged' at the same revision, the whole state with the agenda", { skip }, async () => {
  const F = await loadFake();
  const e = F.createEngine({ clock: () => NOW });
  e.load(F.seed({ now: NOW }));
  const field = await person("field"), manager = await person("manager");
  useClient(clientAs(e, manager.id));
  assert.deepEqual(await repo.page({ agenda: true }), { linked: true, enabled: false, employeeName: "Morgan Manager",
    message: "Your assistant isn’t turned on yet — ask the office." });
  assert.deepEqual(await repo.page({ summary: true }), { linked: true, enabled: false, unread: 0, dueToday: 0 });
  useClient(clientAs(e, field.id));
  const d = await repo.page({ agenda: true });
  assert.deepEqual([d.enabled, d.firstName, d.officeReads, d.today, d.now, d.tz], [true, "Jordan", true, "2026-10-21", "2026-10-21T10:30", "America/Los_Angeles"]);
  for (const k of ["rev", "waiting", "chat", "items", "memory", "prefs", "unread", "dueToday", "pc", "generatedAt", "agenda"]) assert.ok(k in d, k);
  assert.deepEqual(Object.keys(d.agenda).sort(), ["hours", "projects", "sites", "tasks", "timesheets"]);
  assert.ok(d.agenda.tasks.some((t) => /\[amount\]/.test(t.name)), "a task with an amount in its words (the demo has one) comes scrubbed");
  assert.ok(!/\$\s?\d/.test(JSON.stringify(d.agenda)), "no amount anywhere in the agenda");
  assert.ok(d.items.every((i) => /^i_[a-z0-9]{6,24}$/.test(i.id) && "by" in i && "end" in i), "the old item JSON");
  assert.ok(d.chat.every((m) => /^m_/.test(m.id) && "at" in m), "the old message JSON");
  assert.deepEqual(Object.keys(d.pc).sort(), ["chatAt", "lastSeen", "minutesAgo", "paused"]);
  const same = await repo.page({ rev: d.rev });
  assert.equal(same.unchanged, true);
  assert.deepEqual(await repo.page({ summary: true }), { linked: true, enabled: true, unread: d.unread, dueToday: d.dueToday });
  useClient(null);
});

test("the demo database: the old POST — the chat (1,500 characters, five waiting, a client id once), the office's items only ticked, the briefing window, read", { skip }, async () => {
  const F = await loadFake();
  const e = F.createEngine({ clock: () => NOW });
  e.load(F.seed({ now: NOW }));
  const field = await person("field");
  useClient(clientAs(e, field.id));
  const d = await repo.page({});
  const s1 = await repo.say("What's on my week?", "client-1");
  assert.equal(s1.message.status, "waiting");
  assert.equal((await repo.say("What's on my week?", "client-1")).already, true, "the same send twice: one message");
  await assert.rejects(repo.say("x".repeat(1501), "client-2"), (x) => x.code === "22023" && x.message === "Keep your message under 1,500 characters.");
  await assert.rejects(repo.say("   ", "client-3"), (x) => x.message === "Write a message first.");
  for (let i = 0; i < 4; i++) await repo.say("q" + i, "w" + i);
  await assert.rejects(repo.say("one more", "w9"), (x) => x.code === "PT409" && x.message === "Wait for your assistant to answer first.");
  assert.equal(e.p6.pc.answerChats(), 5, "the DCR server answers them");
  const office = d.items.find((i) => i.by === "office" && !i.done);
  await assert.rejects(repo.op("item.update", { id: office.id, patch: { text: "mine now" } }), (x) => x.message === "The office added this one.");
  await assert.rejects(repo.op("item.delete", { id: office.id }), (x) => x.message === "The office added this one.");
  assert.equal((await repo.op("item.complete", { id: office.id, done: true })).item.done, true, "ticked done: yes");
  const added = await repo.op("item.add", { item: { kind: "reminder", text: "Call the yard", at: "2026-10-22T08:00" } });
  assert.deepEqual([added.item.by, added.item.at, added.items.length > 1], ["employee", "2026-10-22T08:00", true]);
  const changed = await repo.op("item.update", { id: added.item.id, patch: { at: "2026-10-22T09:15" } });
  assert.equal(changed.item.at, "2026-10-22T09:15");
  await assert.rejects(repo.op("item.add", { item: { kind: "reminder", text: "No time" } }), (x) => x.code === "22023");
  await assert.rejects(repo.op("item.add", { item: { kind: "todo", text: "x", at: "2026-10-22T08:00" } }), (x) => /due day, not a time/.test(x.message));
  await assert.rejects(repo.op("prefs.set", { prefs: { eveningAt: "21:30" } }), (x) => x.message === "Pick a briefing time between 12:00 and 20:45.");
  assert.equal((await repo.op("prefs.set", { prefs: { eveningAt: "19:00", language: "es" } })).prefs.language, "es");
  const mem = await repo.op("memory.add", { text: "I park on the north side" });
  assert.ok(mem.memory.some((n) => n.text === "I park on the north side" && n.by === "employee"));
  assert.equal((await repo.op("memory.add", { text: "i park on the NORTH side" })).already, true, "once, any case");
  await repo.op("read");
  assert.equal((await repo.page({ summary: true })).unread, 0);
  // the agents account has no assistant and reads nothing directly
  const agents = await person("agents");
  useClient(clientAs(e, agents.id));
  await assert.rejects(repo.page({}), (x) => x.code === "42501");
  useClient(null);
});

test("the demo database: an admin turns assistants on and off, reads the chat and notes ONLY with office reads on, and keeps the office's items; nobody else may", { skip }, async () => {
  const F = await loadFake();
  const e = F.createEngine({ clock: () => NOW });
  e.load(F.seed({ now: NOW }));
  const admin = await person("admin"), field = await person("field"), lead = await person("lead"), manager = await person("manager");
  useClient(clientAs(e, admin.id));
  const list = await repo.officeList();
  assert.ok(list.every((p) => p.role !== "Agents"), "never the agents account");
  const jordan = list.find((p) => p.profile_id === field.id), riley = list.find((p) => p.profile_id === lead.id);
  assert.deepEqual([jordan.on, jordan.officeReads, riley.on, riley.officeReads, riley.role], [true, true, true, false, "Lead"]);
  assert.ok((await repo.officeView(field.id)).chat.length > 0, "office reads on: the chat");
  const hidden = await repo.officeView(lead.id);
  assert.deepEqual([hidden.chatHidden, hidden.chat, hidden.memory], [true, [], []], "office reads off: nothing of it");
  assert.ok(hidden.items.length > 0, "the items: always (the office keeps its own there)");
  await assert.rejects(repo.officeView(manager.id), (x) => x.code === "PT404", "no assistant: no row");
  assert.equal((await repo.officeSet(lead.id, true, true)).profile.officeReads, true);
  // turned on: readable from now on only (M6 office_reads_since - review fix), starting with the note that tells Riley
  const now = await repo.officeView(lead.id);
  assert.deepEqual(now.chat.map((m) => m.role), ["office"], "what Riley wrote while it was off stays private");
  assert.ok(now.officeReadsSince, "and from when");
  useClient(clientAs(e, lead.id));
  const rileyPage = await repo.page({});
  assert.match(rileyPage.chat[rileyPage.chat.length - 1].text, /from this message on/, "Riley is told in the chat");
  useClient(clientAs(e, admin.id));
  const add = await repo.officeItem(lead.id, "add", null, itemFields("todo", { text: "Bring the crew's hours by Friday", due: "2026-10-23" }));
  const id = add.ids[0];
  assert.equal((await repo.officeView(lead.id)).items.find((i) => i.id === id).by, "office");
  await repo.officeItem(lead.id, "update", id, itemFields("todo", { text: "Bring the hours by Friday noon", due: "2026-10-23" }, true));
  const own = (await repo.officeView(lead.id)).items.find((i) => i.by === "employee");
  await assert.rejects(repo.officeItem(lead.id, "update", own.id, { text: "x" }), (x) => x.code === "42501", "only the office's own");
  await repo.officeItem(lead.id, "delete", id);
  assert.ok(!(await repo.officeView(lead.id)).items.some((i) => i.id === id));
  const off = await repo.officeSet(field.id, false);
  assert.equal(off.profile.on, false);
  await repo.officeSet(manager.id, true);
  assert.equal((await repo.officeList()).find((p) => p.profile_id === manager.id).on, true, "turned on: a row is made");
  useClient(clientAs(e, field.id));
  assert.equal((await repo.page({})).enabled, false, "turned off: 'ask the office'");
  for (const key of ["manager", "accountant", "lead", "field", "viewer"]) {
    const p = await person(key);
    useClient(clientAs(e, p.id));
    await assert.rejects(repo.officeList(), (x) => x.code === "42501", key);
    await assert.rejects(repo.officeSet(field.id, true), (x) => x.code === "42501", key);
    await assert.rejects(repo.officeItem(field.id, "add", null, { kind: "todo", text: "x" }), (x) => x.code === "42501", key);
    await assert.rejects(repo.officeView(field.id), (x) => x.code === "42501", key);
  }
  useClient(null);
});

test("live.js: a page that asks ({lost: true}) hears its channel go (LOST) and come back (SUBSCRIBED); a page that does not, never hears LOST (review fix: My Assistant kept the 30-second live pace on a dead channel)", async () => {
  const channels = [];
  const fake = {
    channel(topic, opts) {
      const ch = { topic, opts, binds: [], on(type, filter, cb) { this.binds.push({ type, filter, cb }); return this; },
        subscribe(cb) { this.status = cb; return this; } };
      channels.push(ch);
      return ch;
    },
    removeChannel() { return "ok"; },
  };
  globalThis.DCR2_CONFIG = { SUPABASE_URL: "https://x.invalid", SUPABASE_KEY: "sb_publishable_test" };
  globalThis.supabase = { createClient: () => fake };
  const live = await import("../site/js/live.js");
  const got = [], quiet = [];
  const stop = live.watch("assistant_messages", "profile_id=eq.u1", (e) => got.push(e.type + ":" + e.table), { lost: true });
  const stop2 = live.watch("assistant_items", "profile_id=eq.u1", (e) => quiet.push(e.type));
  const [a, b] = channels.slice(-2);
  a.status("SUBSCRIBED");
  b.status("SUBSCRIBED");
  a.status("CHANNEL_ERROR");
  b.status("CHANNEL_ERROR");
  assert.deepEqual(got, ["SUBSCRIBED:assistant_messages", "LOST:assistant_messages"]);
  assert.deepEqual(quiet, ["SUBSCRIBED"], "no LOST without asking: every other page as before");
  stop();
  stop2();
});

test("My Assistant: live only while the answers' channel (assistant_messages) is joined; its loss puts the thinking poll back on its own pace at once", () => {
  const js = readFileSync(new URL("../site/js/pages/my-assistant.js", import.meta.url), "utf8");
  assert.match(js, /if \(evt\.type === "SUBSCRIBED"\) \{ joined\[evt\.table\] = true; S\.live = !!joined\.assistant_messages; \}/);
  assert.match(js, /else if \(evt\.type === "LOST"\) \{/);
  assert.match(js, /if \(was && !S\.live && S\.pollTimer\) \{ clearTimeout\(S\.pollTimer\); S\.pollTimer = null; poll\(\); \}/);
  const repoSrc = readFileSync(new URL("../site/js/repo/assistant.js", import.meta.url), "utf8");
  assert.match(repoSrc, /live\.watch\(t, "profile_id=eq\." \+ uid, cb, \{ lost: true \}\)/);
});

/* ── an admin's answer from the company's records (AA) ────────────────── */

const EVIL = "<img src=x onerror=alert(1)>";

test("a company answer's table: links only from a known kind and an id of digits; values kept digit for digit; no value is a dash, never 0; at most 6 columns and 60 rows", () => {
  assert.equal(openHref({ kind: "project", id: "12" }), "project.html?id=12");
  assert.equal(openHref({ kind: "bill", id: 7 }), "bill.html?id=7");
  assert.equal(openHref({ kind: "task", id: "31" }), "my-tasks.html?task=31");
  for (const bad of [null, "project", {}, { kind: "project" }, { kind: "project", id: "0" }, { kind: "project", id: "-1" }, { kind: "project", id: "12&x=1" },
    { kind: "project", id: "12\n" }, { kind: "project", id: " 12" }, { kind: "project", id: { toString: () => "12" } }, { kind: "project", id: ["12"] },
    { kind: "project", id: "javascript:alert(1)" }, { kind: "https://example.com", id: "1" }, { kind: "constructor", id: "1" }, { kind: "toString", id: "1" },
    { kind: "contact", id: "1" }, { kind: "project", id: 1.5 }, { kind: "project", id: "1".repeat(19) }]) assert.equal(openHref(bad), "", JSON.stringify(bad));

  assert.equal(cellText(1234.5, "money", "en"), "$1,234.50");
  assert.equal(cellText("-1234567.8", "money", "en"), "-$1,234,567.80");
  assert.equal(cellText("123456789012345678.12", "money", "en"), "$123,456,789,012,345,678.12", "a numeric sent as text is never put through a float");
  assert.equal(cellText("0.125", "money", "en"), "$0.125", "more than two decimals are not hidden");
  assert.equal(cellText("0.0625", "money", "en"), "$0.0625", "a price of a sixteenth of a dollar");
  // an average, a share: as many decimals as PostgreSQL divides to; read to the cent, still never through a float
  for (const [v, kind, words] of [["1234.567890123456789", "money", "$1,234.57"], [159.46366188396757, "money", "$159.46"], ["123456789012345678.99999", "money", "$123,456,789,012,345,679.00"],
    ["-12.34500000001", "money", "-$12.35"], ["-0.00001", "money", "$0.00"], [14.285714285714286, "percent", "14.29%"], ["99.9999999999999999", "percent", "100%"],
    [7.333333333333333, "hours", "7.33"], [3271.4285714285716, "number", "3,271.4286"], ["12.50000000000000000000", "percent", "12.5%"]]) {
    assert.equal(cellText(v, kind, "en"), words);
  }
  assert.equal(cellText(0, "money", "en"), "$0.00");
  for (const none of [null, undefined, ""]) assert.equal(cellText(none, "money", "en"), "–", "no value is not 0");
  assert.equal(cellText("ask Sam", "money", "en"), "ask Sam", "words in a number column stay the words they are");
  assert.equal(cellText("7.50", "hours", "en"), "7.5");
  assert.equal(cellText("12345", "number", "en"), "12,345");
  assert.equal(cellText("12.50", "percent", "en"), "12.5%");
  assert.equal(cellText("2026-12-08", "date", "en"), "Dec 8, 2026");
  assert.equal(cellText("2026-12-08", "date", "es"), "8 dic 2026");
  assert.equal(cellText("2026-12-08T14:05:00", "date", "en"), "Dec 8, 2026, 2:05 pm");
  assert.equal(cellText("soon", "date", "en"), "soon");
  assert.equal(cellText(true, "text", "en"), "yes");
  assert.equal(cellText(true, "text", "es"), "sí");
  assert.equal(cellText("INV \u202e00.5\u202c\u0007 7", "text", "en"), "INV 00.5 7", "no mark that turns the reading direction");
  assert.equal(cellText({ a: 1 }, "text", "en"), "–");

  const row = (n) => ({ cells: ["Test Vendor", n], open: { kind: "bill", id: String(n) } });
  const t = tableCard({ type: "table", title: " Late\nbills ", columns: [{ label: "Vendor", kind: "text" }, { label: "Open", kind: "money" }],
    rows: Array.from({ length: 143 }, (_, i) => row(i + 1)), total: [null, "10296"], count: 143, more: false });
  assert.deepEqual([t.title, t.rows.length, t.count, t.more, t.total], ["Late bills", 60, 143, false, [null, "10296"]]);
  assert.deepEqual(t.columns, [{ label: "Vendor", kind: "text", num: false, words: false }, { label: "Open", kind: "money", num: true, words: false }]);
  assert.deepEqual(t.empty, [0, 0]);
  // a total beside rows without a figure: how many, for a column that adds up, and only beside a total
  const part = { type: "table", columns: [{ label: "Job", kind: "text" }, { label: "Contract", kind: "money" }, { label: "Status and place", kind: "text" }],
    rows: [{ cells: ["A000T1", "100", "waiting for the county"] }, { cells: ["A901", null, "x"] }, { cells: ["A902", null, null] }], total: [null, "100", null], empty: [3, 2, 1], count: 3, more: false };
  assert.deepEqual(tableCard(part).empty, [0, 2, 0]);
  assert.deepEqual(tableCard(part).columns.map((c) => c.words), [false, false, true], "a column with more than a word or two gets room");
  assert.deepEqual(tableCard({ ...part, more: true }).empty, [0, 0, 0], "no total, nothing to say about it");
  for (const odd of [null, "2", [null, "2"], [null, 1.5], [null, -1], [null, 4], [null, { x: 1 }]]) assert.deepEqual(tableCard({ ...part, empty: odd }).empty, [0, 0, 0], JSON.stringify(odd));
  assert.equal(t.rows[2].href, "bill.html?id=3");
  const cut = tableCard({ type: "table", columns: [{ label: "Job", kind: "nonsense" }], rows: [{ cells: ["A000T1", "one too many"] }], total: ["1"], count: 1, more: true });
  assert.deepEqual([cut.total, cut.more, cut.columns[0].kind, cut.rows[0].cells, cut.rows[0].href], [null, true, "text", ["A000T1"], ""], "a list that was cut has no total");
  assert.deepEqual([cut.more, cut.limit], [true, false], "cut away");
  const five = { type: "table", columns: [{ label: "Job" }], rows: [{ cells: ["A000T1"] }], count: 5, more: true, limit: true };
  assert.equal(tableCard(five).limit, true, "the question itself asked for five");
  assert.deepEqual([tableCard({ ...five, more: false }).limit, tableCard({ ...five, limit: "true" }).limit], [false, false]);
  assert.equal(tableCard({ type: "table", columns: Array.from({ length: 9 }, () => ({ label: "x" })), rows: [{ cells: [] }] }).columns.length, 6);
  assert.deepEqual(tableCard({ type: "table", columns: [{ label: "a" }, { label: "b" }], rows: [{ cells: [{ x: 1 }] }] }).rows[0].cells, [null, null], "a missing or odd cell is empty");
  assert.equal(tableCard({ type: "table", columns: [{ label: "a" }], rows: [{ cells: ["x"] }, { cells: ["y"] }], count: 1 }).count, 2, "never fewer than what is shown");
  for (const bad of [null, {}, { type: "table" }, { type: "table", columns: [], rows: [] }, { type: "table", columns: [{ label: "a" }], rows: [] }, { type: "email" }]) assert.equal(tableCard(bad), null);
});

test("a card to tap: what is shown is what is written; the update's client key is the card itself; nothing without its words or its task", () => {
  assert.deepEqual(tapCard({ type: "task_update", taskId: "31", name: "Order the trusses", text: " On site.\nTwo to come. ", numbers: ["2", ""] }),
    { type: "task_update", taskId: "31", name: "Order the trusses", job: "", text: "On site. Two to come.", numbers: ["2"] });
  assert.equal(tapCard({ type: "task_update", taskId: "31", name: "Call for inspection", job: " A000T1\nTest House ", text: "x" }).job, "A000T1 Test House");
  assert.equal(tapCard({ type: "task_update", taskId: "31", job: { a: 1 }, text: "x" }).job, "");
  assert.equal(tapCard({ type: "task_update", taskId: "31", name: "", text: "x" }).name, "#31");
  assert.deepEqual(tapCard({ type: "remember", text: "Test Vendor delivers on Tuesdays." }), { type: "remember", text: "Test Vendor delivers on Tuesdays." });
  for (const bad of [null, { type: "task_update", taskId: "3x", text: "a" }, { type: "task_update", taskId: 0, text: "a" }, { type: "task_update", taskId: "3", text: " " },
    { type: "remember", text: "" }, { type: "item", itemId: "i_abcdef12" }]) assert.equal(tapCard(bad), null);
  const key = updateKey("m_abcdef12", 1);
  assert.equal(key, "aa:m_abcdef12:1");
  assert.match(key, /^[A-Za-z0-9._:-]{1,100}$/, "a key add_task_note takes");
});

test("the switch, the progress and the chat a page may hold: nothing of a company answer without company {on: true}", () => {
  assert.equal(companyOn({ company: { on: true } }), true);
  for (const off of [null, {}, { company: null }, { company: { on: false } }, { company: { on: "true" } }, { company: true }]) assert.equal(companyOn(off), false);
  const chat = [{ id: "m_1", text: "a" }, { id: "m_2", text: "b", company: true }];
  assert.deepEqual(shownChat(chat, true), { chat, hidden: 0 });
  assert.deepEqual(shownChat(chat, false), { chat: [chat[0]], hidden: 1 });
  assert.deepEqual(shownChat(null, false), { chat: [], hidden: 0 });
  assert.deepEqual(lookingOf({ n: 3, why: "Bills of\nTest Vendor" + "x".repeat(100) }), { n: 3, why: ("Bills of Test Vendor" + "x".repeat(100)).slice(0, 80) });
  for (const none of [null, {}, { n: 0, why: "x" }, { n: "many" }]) assert.equal(lookingOf(none), null);
  assert.deepEqual(twiceIds(["m_abcdef12", "x", 5, null]), ["m_abcdef12"]);
  assert.deepEqual(twiceIds(true), []);
  assert.equal(plainLine(" a\u2028b\u0000 c "), "a b c");
  // counted as the database counts: an update at its limit with emoji keeps its last figure, and no emoji is halved
  const update = "\u{1F3D7} ".repeat(10) + "x".repeat(COMPANY.UPDATE - 25) + " 4,2";
  assert.equal(Array.from(update).length, COMPANY.UPDATE - 1);
  assert.equal(plainLine(update, COMPANY.UPDATE), update);
  assert.equal(tapCard({ type: "task_update", taskId: "7", text: update }).text, update);
  assert.equal(plainLine("ab\u{1F600}cd", 3), "ab\u{1F600}");
  // a drafted letter that fits travels whole, its lines as %0D%0A; one that does not is never cut
  assert.deepEqual(mailDraft("a@example.com", "S & T", "Hi\nthere \u{1F600}"),
    { href: "mailto:a%40example.com?subject=S%20%26%20T&body=Hi%0D%0Athere%20%F0%9F%98%80", whole: true });
  const room = MAILTO_MAX - "mailto:a%40example.com?subject=S&body=".length;
  assert.equal(mailDraft("a@example.com", "S", "x".repeat(room)).whole, true);
  assert.deepEqual(mailDraft("a@example.com", "S", "x".repeat(room + 1)), { href: "mailto:a%40example.com?subject=S", whole: false });
  assert.equal(plainWords("a\r\nb\u202ec\td"), "a\nbc d");
});

test("the look-up log: newest first, the switch's lines among the questions; why and what only where the database gave them", () => {
  const log = lookLog({ questions: [{ id: "m_abcdef12", name: "Sam Rivera", at: "2026-12-26T20:00:00Z", answered: "", looks: 2, refused: 1, lists: ["bills", "vendor_balances"], openedTwice: true, steps: null },
    { id: "m_abcdef13", name: "Alex Kim", at: "2026-12-26T22:00:00Z", answered: "2026-12-26T22:01:00Z", looks: 1, refused: 0, lists: [], openedTwice: false,
      steps: [{ at: "2026-12-26T22:00:10Z", why: EVIL, sql: "select 1", lists: ["bills"], refused: "", rows: 4, ms: 40 }] }],
  switches: [{ at: "2026-12-26T21:00:00Z", name: "Alex Kim", on: true }] });
  assert.deepEqual(log.map((x) => x.kind + " " + x.name), ["question Alex Kim", "switch Alex Kim", "question Sam Rivera"]);
  assert.deepEqual([log[2].lists, log[2].looks, log[2].refused, log[2].openedTwice, log[2].steps], [["bills", "vendor balances"], 2, 1, true, null]);
  assert.deepEqual(log[0].steps, [{ at: "2026-12-26T22:00:10Z", why: EVIL, sql: "select 1", lists: ["bills"], refused: "", rows: 4, ms: 40 }], "words (the page draws them as text)");
  assert.deepEqual(lookLog(null), []);
});

test("the switch: read with the row's version, written against it; a database without it says so and the page hides it; the log too", async () => {
  const asked = [];
  const stub = (error, data) => ({ from: (t) => { const q = { select: (c) => { asked.push([t, c]); return q; }, eq: () => q, then: (ok, bad) => Promise.resolve({ data, error, status: error ? 400 : 200 }).then(ok, bad) }; return q; },
    rpc: async () => ({ data: null, error, status: 404 }) });
  useClient(stub(null, [{ id: 1, assistant_company_reads: true, version: 7 }]));
  assert.deepEqual(await repo.companySwitch(), { on: true, version: 7, ready: true });
  assert.deepEqual(asked, [["settings", "id, assistant_company_reads, version"]]);
  useClient(stub({ code: "42703", message: "column settings.assistant_company_reads does not exist" }, null));
  assert.deepEqual(await repo.companySwitch(), { on: false, version: null, ready: false });
  useClient(stub({ code: "PGRST202", message: "Could not find the function public.assistant_look_log" }, null));
  assert.equal(await repo.lookLog(7), null);
  useClient(stub({ code: "42501", message: "Only an Admin can manage the assistants." }, null));
  await assert.rejects(repo.lookLog(7), (e) => e.code === "42501");
  await assert.rejects(repo.companySwitch(), (e) => e.code === "42501", "a refusal is not 'not there yet'");
  useClient(null);
});

test("the demo database: a company answer only for an admin with the switch on; hidden again with the right; the log's reasons as far as the office may read", { skip }, async () => {
  const F = await loadFake();
  let now = NOW.getTime();
  const e = F.createEngine({ clock: () => new Date(now) });
  e.load(F.seed({ now: NOW }));
  const admin = await person("admin"), field = await person("field"), manager = await person("manager");
  const ad = clientAs(e, admin.id), fi = clientAs(e, field.id);
  const pc = e.p6.pc;
  useClient(ad);
  assert.deepEqual((await repo.page({})).company, { on: false }, "off until an admin turns it on");
  await repo.say("Which bills are late?", "c1");
  pc.answerChats();
  assert.ok(!(await repo.page({})).chat.some((m) => m.company), "off: the ordinary answer");
  useClient(clientAs(e, manager.id));
  await assert.rejects(repo.setCompanySwitch(true, 1), "settings are admin-write");
  await assert.rejects(repo.lookLog(7), (x) => x.code === "42501");
  useClient(ad);
  const sw = await repo.companySwitch();
  assert.deepEqual(await repo.setCompanySwitch(true, sw.version), { on: true, version: sw.version + 1, ready: true });
  await assert.rejects(repo.setCompanySwitch(false, sw.version), (x) => x.code === "PT409" || x.status === 409, "a moved row is not overwritten");

  now += 1000;
  const q = (await repo.say("Which bills are late?", "c2")).message.id;
  const rev = (await repo.page({})).rev;
  assert.equal(pc.chatStep(), 1);
  assert.equal(pc.chatStep(), 1);
  const mid = await repo.page({ rev });
  assert.ok(mid.unchanged, "a look-up does not move the revision");
  assert.deepEqual([mid.company, mid.looking, mid.openedTwice], [{ on: true }, { n: 2, why: "Payments on those bills" }, []]);
  assert.deepEqual(pc.openQuestion(q, "another key"), { ok: false, code: "not_yours" });
  assert.deepEqual((await repo.page({ rev })).openedTwice, [q]);
  now += 1000;
  pc.answerChats();
  const d = await repo.page({});
  const a = d.chat.find((m) => m.replyTo === q);
  assert.equal(a.company, true);
  assert.deepEqual([d.looking, a.cards.length], [null, 1]);
  const t = tableCard(a.cards[0]);
  assert.ok(t.rows.every((r) => /^bill\.html\?id=\d+$/.test(r.href)) && t.total, "every row opens its bill, with a total");
  assert.equal(pc.answerCompany(q, "x", { text: "again" }).already, true, "an answer whose reply got lost is not written twice");

  // everybody else: today's page, word for word
  useClient(fi);
  await repo.say("Which bills are late?", "c3");
  pc.answerChats();
  const fd = await repo.page({});
  for (const k of ["company", "looking", "openedTwice"]) assert.ok(!(k in fd), k + " is told to an admin only");
  assert.ok(!fd.chat.some((m) => m.company || (m.cards || []).some((c) => c.type === "table")));

  // the log: every admin sees who, when, how many and which lists; the reasons while the office may read that chat
  const other = e.rows.profiles.find((p) => p.id === manager.id);
  other.role = "admin";
  useClient(clientAs(e, manager.id));
  const log = () => repo.lookLog(7).then((r) => r.questions.find((x) => x.id === q));
  assert.deepEqual([(await log()).name, (await log()).looks, (await log()).lists, (await log()).openedTwice], ["Avery Admin", 3, ["bills", "payments", "projects"], true]);
  assert.equal((await log()).steps.length, 3, "Avery's chat is open to the office");
  assert.deepEqual((await repo.lookLog(7)).switches.map((x) => [x.name, x.on]), [["Avery Admin", true]]);
  await repo.officeSet(admin.id, true, false);
  assert.equal((await log()).steps, null, "a chat closed to the office is closed here too");
  useClient(ad);
  assert.equal((await log()).steps.length, 3, "one's own always");
  assert.equal((await ad.from("admin_looks").select("*")).data.length, 0, "the record itself is read by nobody directly");

  // the right goes: hidden at once, on the page's answer and in the rows
  e.rows.profiles.find((p) => p.id === admin.id).role = "manager";
  const gone = await repo.page({});
  assert.ok(!("company" in gone));
  assert.ok(gone.chat.filter((m) => m.company).every((m) => !m.cards && /^\(An answer from the company's records/.test(m.text)));
  assert.ok(!(await ad.from("assistant_messages").select("id, company")).data.some((m) => m.company));
  useClient(null);
});
