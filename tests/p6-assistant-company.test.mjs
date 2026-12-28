// An ADMIN's assistant that reads the company's records (DCR Desktop 2 docs/ADMIN-ASSISTANT.md, cited AA): the two
// pages DRIVEN in node over the demo database (tools/fake/p6.js and its made-up DCR server, stepped by hand here) with
// a small DOM (tests/console/console-page-dom.mjs: the markup a page writes is parsed into a real tree, so what is not
// escaped would become an element):
// * My Assistant (site/js/pages/my-assistant.js): the words of an admin while the switch is on, everybody else's
//   unchanged; the progress line; a table (every cell text, a hostile one too; links only from digits; "60 of 143
//   shown", a cut list without a total); a card written once for two taps, with who will read it; "opened twice"; every
//   company answer off the page when the switch, the right or the account goes, and back when the switch comes back;
// * Assistants (site/js/pages/assistant-admin.js): the switch, asked first and versioned, hidden on a database without
//   it; the look-up log; emptied when the viewer is no admin any more or their account is off.
// Made-up people and jobs only. The walk in a real browser is tools/e2e-aa.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOOK_MS } from "../site/js/map/sent-words.js";
import "../site/js/common2.js";                 // (before there is a window: it would wait for a real page's start)
import { makeDom, scan, EVIL } from "./console/console-page-dom.mjs";
import { available, freshEngine, person, clientAs } from "./pages-engine.mjs";
import { useClient } from "../site/js/repo/_db.js";
import * as repo from "../site/js/repo/assistant.js";
import { waitingWords, signedInHere, forgetAtSignOut } from "../site/js/kept.js";

const skip = !available && "the demo database (tools/fake) is not here";
const bodyOf = (f) => /<body>([\s\S]*)<\/body>/.exec(readFileSync(new URL("../site/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n"))[1].replace(/<script[\s\S]*?<\/script>/g, "");
const MINE = bodyOf("my-assistant.html"), OFFICE = bodyOf("assistant-admin.html");

/* the browser stand-in: the page modules are imported only once it is there */
const kept = new Map();
globalThis.localStorage = { get length() { return kept.size; }, key: (i) => [...kept.keys()][i] || null, getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } };
globalThis.location = { search: "", hash: "", pathname: "/my-assistant.html", reload() {} };
globalThis.history = { state: null, replaceState() {} };
globalThis.Node = class { static [Symbol.hasInstance](x) { return !!x && typeof x.nodeType === "number"; } };
const heard = [];                                          // what the pages listen for on the window: [what, fn]
globalThis.window = { __MA_TEST__: true, __AA_TEST__: true, addEventListener(what, fn) { heard.push([what, fn]); }, removeEventListener() {}, matchMedia: null, location: globalThis.location, history: globalThis.history };
globalThis.document = makeDom("<!doctype html><html><head></head><body>" + MINE + "</body></html>");
await import("../site/js/pages/my-assistant.js");
const P = window.DCRMyAssistant;
const S = P.state();
const FRESH = JSON.parse(JSON.stringify(S));
P.wire();
const office = (await import("../site/js/pages/assistant-admin.js"))._test;

const $ = (id) => document.getElementById(id);
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 5));
async function until(fn, what) {
  const end = Date.now() + 4000;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error("timed out: " + what); await tick(); }
}
const chat = () => $("maChat").textContent;
const bubbles = () => document.querySelectorAll("#maChat li.ma-msg");
const buttons = (act) => document.querySelectorAll('[data-act="' + act + '"]');

/* one signed-in person's page over the demo database `E` */
async function open(E, key, search) {
  if (S.pollTimer) clearTimeout(S.pollTimer);
  Object.assign(S, JSON.parse(JSON.stringify(FRESH)));
  kept.clear();
  location.search = search || "";
  location.hash = "#chat";
  const p = await person(key);
  useClient(clientAs(E, p.id));
  $("maChat").innerHTML = "";
  $("maBanner").innerHTML = "";
  await P.open({ id: p.id, name: p.name, role: p.role }, { watch: false });
  clearTimeout(S.pollTimer);                    // (the test asks when it wants to)
  return p;
}
async function again() { await P.poll(); clearTimeout(S.pollTimer); }
async function fresh(on) {
  const E = await freshEngine(new Date());
  E.rows.settings[0].assistant_company_reads = !!on;
  return E;
}
/* the DCR server's side of one question: opened, `looks` look-ups, then the answer */
function ask(E, pid, words) {
  // (then a moment: two messages of one millisecond would stand in the order of their made-up ids)
  return repo.say(words, "t" + Math.random().toString(36).slice(2)).then(async (r) => { E.p6.pc.openQuestion(r.message.id, "k"); await tick(3); return r.message.id; });
}
const answer = (E, id, reply) => E.p6.pc.answerCompany(id, "k", reply);
const messageOf = (E, qid) => E.rows.assistant_messages.find((m) => m.reply_to === qid);

test("the words: an admin whose assistant reads the company's records is told so, in both languages; everybody else's page says what it said", { skip }, async () => {
  const E = await fresh(true);
  await open(E, "admin");
  const T = P.strings;
  assert.equal($("maPrivacy").textContent, T.en.privacyOffice + " " + T.en.privacyScopeCompany);
  assert.match(T.en.privacyScopeCompany, /reads the company's records to answer you, amounts included\. Your question, the last messages of this chat and those records are sent to Claude\. It only reads/);
  assert.match(T.es.privacyScopeCompany, /lee los registros de la empresa para contestarte, también los montos/);
  assert.deepEqual(document.querySelectorAll("#maSuggest [data-act]").map((b) => b.textContent), T.en.suggestCompany);
  E.rows.settings[0].assistant_company_reads = false;
  await open(E, "admin");
  assert.equal($("maPrivacy").textContent, T.en.privacyOffice + " " + T.en.privacyScope);
  assert.deepEqual(document.querySelectorAll("#maSuggest [data-act]").map((b) => b.textContent), T.en.suggest);
  E.rows.settings[0].assistant_company_reads = true;
  await open(E, "field");
  assert.equal($("maPrivacy").textContent, T.en.privacyOffice + " " + T.en.privacyScope, "a field person, with the switch on: unchanged");
  assert.deepEqual(document.querySelectorAll("#maSuggest [data-act]").map((b) => b.textContent), T.en.suggest);
  assert.equal(T.en.privacyScope, "Your assistant only works with your own tasks, hours and jobs and what you tell it — never pay, prices or anyone else's information. " +
    "It never sends a message for you: an email draft opens in your own mail app.", "word for word");
  const same = Object.keys(T.en).filter((k) => !(k in T.es));
  assert.deepEqual(same, [], "every sentence in both languages");
});

test("while it works: the progress line, changed without drawing the chat again; asked every 5 seconds although it is connected live; opened twice is said", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Which bills are late?");
  await repo.say("And for A000T1?", "second");
  await again();
  assert.equal($("maLooking").textContent, P.strings.en.thinking);
  const li = bubbles().at(-1);
  E.p6.pc.look(q, "k", { why: "Bills of Test Vendor" + EVIL, lists: ["bills"] });
  await again();
  assert.equal($("maLooking").textContent, "Looking in the company's records (1): Bills of Test Vendor" + EVIL);
  assert.deepEqual(scan($("maChat")), [], "the model's words are text");
  E.p6.pc.look(q, "k", { why: "DCR Agents: Whether the job began in the old portal", lists: ["projects"] });
  await again();
  assert.equal($("maLooking").textContent, "Looking in the company's records (2): Bills of Test Vendor" + EVIL, "what the PC looks up for itself only counts");
  E.p6.pc.look(q, "k", { why: "", lists: ["bills"] });
  await again();
  assert.equal($("maLooking").textContent, "Looking in the company's records (3)…");
  assert.equal(bubbles().at(-1), li, "the chat was not drawn again");
  assert.equal(document.querySelectorAll(".ma-mstat").filter((n) => n.textContent === P.strings.en.thinking).length, 1, "the next question only waits");
  S.live = true;
  const real = globalThis.setTimeout, asked = [];
  globalThis.setTimeout = (fn, ms) => { if (ms !== LOOK_MS) asked.push(ms); return 0; };   // (the read's own limit is no turn)
  try { await P.poll(); } finally { globalThis.setTimeout = real; }
  assert.deepEqual(asked, [5000]);
  E.p6.pc.openQuestion(q, "another");
  await again();
  assert.match(bubbles().find((x) => /Which bills/.test(x.textContent)).textContent, /This question was opened twice\. That happens when the office PC restarted\. If it did not, turn the switch off\. Go to the switch/);
});

test("a table: every cell is text, a hostile one too; a row's link only from digits; 60 of 143 with the total of all 143; a cut list says so and has no total", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Which bills are late?");
  const rows = Array.from({ length: 143 }, (_, i) => ({ cells: [i ? "Test Vendor " + i : EVIL, "=HYPERLINK(1)", "1234.5"], open: { kind: "bill", id: String(i + 1) } }));
  rows[1].open = { kind: "bill", id: "2\" onmouseover=\"alert(1)" };
  rows[2].open = { kind: "javascript:alert(1)//", id: "3" };
  answer(E, q, { text: "See https://evil.example.com/x " + EVIL + "\nsecond line", cards: [{ type: "table", title: "Late bills " + EVIL, columns: [{ label: "Vendor", kind: "text" }, { label: "Note" + EVIL, kind: "text" }, { label: "Open", kind: "money" }], rows, total: [null, null, "176533.5"], count: 143, more: false }] });
  // (the database keeps no such link; the page must not need that)
  const kept143 = messageOf(E, q).cards[0];
  kept143.rows[1].open = rows[1].open;
  kept143.rows[2].open = rows[2].open;
  await again();
  assert.deepEqual(scan($("maChat")), [], "no element, handler or script link out of the data");
  const table = $("maChat").querySelector("table.ma-table");
  const trs = table.querySelectorAll("tbody tr");
  assert.equal(trs.length, 60);
  assert.equal(trs[0].querySelector("th a").textContent, EVIL);
  assert.equal(trs[0].querySelector("th a").getAttribute("href"), "bill.html?id=1");
  assert.equal(trs[1].querySelector("a"), null);
  assert.equal(trs[2].querySelector("a"), null);
  assert.equal(trs[0].querySelectorAll("td").at(-1).textContent, "$1,234.50");
  assert.equal(table.querySelector("tfoot").textContent, "Total of all 143$176,533.50");
  assert.match(chat(), /60 of 143 shown, total of all 143\./);
  assert.match(chat(), /From the company's records, [A-Z][a-z]{2} \d+, \d+:\d\d [AP]M\./);
  const msg = bubbles().at(-1);
  assert.deepEqual(msg.querySelectorAll(".ma-bubble a").length, 0, "a web address in an answer stays text");
  // a tap anywhere on the row opens it; the row without a page opens nothing
  let went = "";
  trs[0].querySelector("a").click = () => { went = "bill 1"; };
  trs[0].querySelectorAll("td")[1].dispatchEvent({ type: "click" });
  assert.equal(went, "bill 1");
  assert.ok(!trs[1].classList.contains("opens"));

  const q2 = await ask(E, me.id, "Every job");
  answer(E, q2, { text: "A long list.", cards: [{ type: "table", title: "Jobs", columns: [{ label: "Job", kind: "text" }, { label: "Open", kind: "money" }],
    rows: rows.slice(0, 80).map((r, i) => ({ cells: ["A000T" + i, "5"] })), total: [null, "400"], count: 80, more: true }] });
  await again();
  const cut = document.querySelectorAll(".ma-card.table").at(-1);
  assert.match(cut.textContent, /The first 60 are shown\. The list was cut: there may be more, so there is no total\./, "a list its own limit cut may be whole");
  assert.equal(cut.querySelector("tfoot"), null);

  // "the five largest": the look-up's own query said to end there; nothing was cut away, and there may be more
  const q5 = await ask(E, me.id, "The two largest open bills");
  answer(E, q5, { text: "These two.", cards: [{ type: "table", title: "Largest", columns: [{ label: "Vendor", kind: "text" }, { label: "Open", kind: "money" }],
    rows: [{ cells: ["Test Vendor 1", "9"] }, { cells: ["Test Vendor 2", "8"] }], count: 2, more: true, limit: true }] });
  await again();
  const two = document.querySelectorAll(".ma-card.table").at(-1);
  assert.equal(two.querySelector(".ma-cnote").textContent, "The first 2. There may be more, so there is no total.");
  assert.ok(!/cut/.test(two.textContent));
  assert.match(P.strings.es.tableLimit, /^Los primeros \{shown\}\. Puede haber más/);

  // rows without a figure are named beside the total that leaves them out; a column of words gets room; a share is in percent
  const q3 = await ask(E, me.id, "What are the contracts?");
  answer(E, q3, { text: "Two are in the old portal.", cards: [{ type: "table", title: "Contracts", columns: [{ label: "Job", kind: "text" }, { label: "Contract", kind: "money" }, { label: "Margin", kind: "percent" }, { label: "Where it stands", kind: "text" }],
    rows: [{ cells: ["A000T1", "100", "56.2", "Waiting for the inspection" + EVIL] }, { cells: ["A901", null, null, "old portal"] }, { cells: ["A902", null, "33.1", ""] }], total: [null, "100", null, null], empty: [null, 2, 1, null], count: 3, more: false }] });
  await again();
  const part = document.querySelectorAll(".ma-card.table").at(-1);
  assert.equal(part.querySelector(".ma-cnote").textContent, "Contract: 2 rows have no figure. Margin: 1 row has no figure.");
  assert.equal(part.querySelectorAll("tbody td")[1].textContent, "56.2%");
  assert.deepEqual(part.querySelectorAll("thead th").map((th) => th.className), ["", "num", "num", "words"]);
  assert.match(P.strings.es.tableEmpty, /\{n\} filas no tienen cifra/);
  assert.match(P.strings.es.tableCut, /puede haber más/);

  // an ordinary answer never draws these cards, whatever its row says
  E.rows.assistant_messages.push(Object.assign({}, messageOf(E, q2), { id: "m_zzzzzz99", company: false, created_at: new Date(Date.now() + 1000).toISOString() }));
  await open(E, "admin");
  assert.equal(document.querySelectorAll(".ma-card.table").length, 4);
});

test("a task update: the exact words, the task, who will read it and the numbers to check; two taps, the same card on another device and a resend write ONE update as the admin; Done stays", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const task = E.rows.tasks.find((t) => t.status === "open" && t.assigned_to !== me.id);
  const q = await ask(E, me.id, "Write on that task that the lumber is there");
  const words = "The lumber is on site " + EVIL + ". 12 sheets come on Friday.";
  answer(E, q, { text: "Tap it to post it.", cards: [{ type: "task_update", taskId: String(task.id), name: task.title, job: "A000T1 Test House" + EVIL, text: words, numbers: ["12"] }] });
  await again();
  const before = E.rows.task_notes.length;
  const card = document.querySelector(".ma-card.tap");
  assert.ok(card.textContent.includes(task.title) && card.textContent.includes(words));
  assert.ok(card.textContent.includes("Update for the task “" + task.title + "”, A000T1 Test House" + EVIL), "the job too: another job may have a task of that name");
  assert.match(card.textContent, /The people on this task and the whole office \(managers, leads, accountants\) can read this\./);
  assert.match(P.strings.es.updateWho, /las personas de esta tarea y toda la oficina/);
  assert.match(card.textContent, /Not from your question: 12\. Check before you post it\./);
  assert.equal(card.querySelector("a").getAttribute("href"), "my-tasks.html?task=" + task.id);
  assert.deepEqual(scan($("maChat")), []);
  assert.equal(E.rows.task_notes.length, before, "nothing is written before the tap");
  assert.equal(buttons("tap")[0].textContent, "Post this update");
  buttons("tap")[0].click();
  assert.equal(buttons("tap")[0].textContent, "Saving…");
  buttons("tap")[0].click();
  await until(() => buttons("tap")[0].textContent === "Done ✓", "the update");
  buttons("tap")[0].click();
  await tick(20);
  const made = E.rows.task_notes.slice(before);
  assert.deepEqual(made.map((n) => [n.text, n.created_by, n.via]), [[words, me.id, "portal"]]);
  assert.ok(document.activeElement === buttons("tap")[0], "the button keeps its place");
  // another device, or this page opened again: Done, from the database
  await open(E, "admin");
  await until(() => buttons("tap")[0].textContent === "Done ✓", "Done after a reload");
  // the same card, tapped on a device that did not know yet
  S.written = {}; S.taps = {};
  P.state().chatHtml = null;
  S.asked = { ["aa:" + messageOf(E, q).id + ":0"]: true };
  await again();
  S.data.rev = -1;
  await again();
  assert.equal(buttons("tap")[0].textContent, "Post this update");
  buttons("tap")[0].click();
  await until(() => buttons("tap")[0].textContent === "Done ✓", "the second device");
  assert.equal(E.rows.task_notes.length, before + 1, "one update");
});

test("a refused update says why, in the person's language, and can be tapped again; the database's rule decides", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const task = E.rows.tasks.find((t) => t.status === "done");
  const q = await ask(E, me.id, "Write on that task");
  answer(E, q, { text: "Tap it.", cards: [{ type: "task_update", taskId: String(task.id), name: task.title, text: "One more thing." }] });
  await again();
  assert.equal(document.querySelector(".ma-card.tap .ma-ctitle").textContent, "📝 Update for the task “" + task.title + "”", "a task without a job");
  buttons("tap")[0].click();
  await until(() => document.querySelector(".ma-card.tap .warn"), "the refusal");
  assert.match(document.querySelector(".ma-card.tap").textContent, /That task is already complete\./);
  assert.equal(buttons("tap")[0].getAttribute("aria-disabled"), null);
  assert.match(P.strings.es.srvTaskDone, /ya está terminada/);
});

/* the database answers `what` only when told to: -> {let(): go on, fail(): no signal} for the calls that wait */
function held(E, pid, ...what) {                            // rpc names, and "settings": the read of its row
  const real = clientAs(E, pid), waiting = [];
  const hold = (args) => new Promise((go, no) => waiting.push({ args, go, no }));
  useClient(Object.assign({}, real, { rpc: async (name, args) => {
    if (what.includes(name)) await hold(args);
    return real.rpc(name, args);
  }, from: (table) => (table !== "settings" || !what.includes(table) ? real.from(table)
    : { select: (cols) => ({ eq: async (k, v) => { await hold(cols); return real.from(table).select(cols).eq(k, v); } }) }) }));
  return waiting;
}

test("a tap whose writing takes a while leaves the keyboard where it went: in the box, never back on the button (AA §7)", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const task = E.rows.tasks.find((t) => t.status === "open" && t.assigned_to !== me.id);
  const q = await ask(E, me.id, "Write on that task, and keep that");
  answer(E, q, { text: "Tap them.", cards: [{ type: "task_update", taskId: String(task.id), name: task.title, text: "The walls are up." }, { type: "remember", text: "Ask about framing on Mondays" }] });
  await again();
  let waiting = held(E, me.id, "add_task_note");
  buttons("tap")[0].focus();
  buttons("tap")[0].click();
  assert.ok(document.activeElement === buttons("tap")[0], "on the button that says Saving");
  $("maText").focus();
  await until(() => waiting.length === 1, "the write");
  waiting[0].go();
  await until(() => buttons("tap")[0].textContent === "Done ✓", "the update");
  assert.ok(document.activeElement === $("maText"), "the next question is typed on");
  // no signal: the button can be tapped again, and a space typed on does not
  waiting = held(E, me.id, "assistant_op");
  buttons("tap")[1].click();
  $("maText").focus();
  await until(() => waiting.length === 1, "the write");
  waiting[0].no(new TypeError("Failed to fetch"));
  await until(() => document.querySelector(".ma-card.tap .warn"), "the refusal");
  assert.ok(document.activeElement === $("maText"));
  // the keyboard on the button: it stays on it, also when the chat is drawn again for another reason
  waiting = held(E, me.id, "assistant_op");
  buttons("tap")[1].focus();
  buttons("tap")[1].click();
  await until(() => waiting.length === 1, "the write");
  waiting[0].go();
  await until(() => buttons("tap")[1].textContent === "Done ✓", "the note");
  assert.ok(document.activeElement === buttons("tap")[1]);
  useClient(clientAs(E, me.id));
  const before = bubbles().length;
  await repo.say("One more", "t-focus");
  await again();
  assert.equal(bubbles().length, before + 1);
  assert.ok(document.activeElement === buttons("tap")[1]);
});

test("a poll that brings nothing new moves nobody off a suggestion, an admin or not", { skip }, async () => {
  for (const [key, on] of [["admin", true], ["field", false]]) {
    const E = await fresh(on);
    await open(E, key);
    const idea = buttons("suggest")[1];
    idea.focus();
    await again();
    assert.ok(buttons("suggest")[1] === idea && document.activeElement === idea, key);
  }
});

test("a note to keep: written by the tap, once, as the admin's own; who can read it; Done is what the database holds", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Keep in mind when they deliver");
  answer(E, q, { text: "Tap it.", cards: [{ type: "remember", text: "Test Vendor delivers on Tuesdays." }] });
  await again();
  assert.ok(!E.rows.assistant_memory.some((n) => n.profile_id === me.id), "nothing is kept before the tap");
  assert.match(document.querySelector(".ma-card.tap").textContent, /Test Vendor delivers on Tuesdays\.Your assistant uses it in later answers\. The office can read it too\./);
  buttons("tap")[0].click();
  buttons("tap")[0].click();
  await until(() => buttons("tap")[0].textContent === "Done ✓", "the note");
  assert.deepEqual(E.rows.assistant_memory.filter((n) => n.profile_id === me.id).map((n) => [n.text, n.added_by]), [["Test Vendor delivers on Tuesdays.", "employee"]]);
  await open(E, "admin");
  assert.equal(buttons("tap")[0].textContent, "Done ✓");
  // the words are the records', not the question's: the note says so in the person's own list, and goes with the right
  const listed = () => document.querySelectorAll(".ma-mem").map((n) => n.querySelector(".ma-memtext").textContent + (/from the company's records/.test(n.textContent) ? " (records)" : ""));
  assert.deepEqual(listed(), ["Test Vendor delivers on Tuesdays. (records)"]);
  await repo.op("memory.add", { text: "I start at 6 am" });
  await again();
  assert.deepEqual(listed(), ["Test Vendor delivers on Tuesdays. (records)", "I start at 6 am"]);
  E.rows.assistant_profiles.find((p) => p.profile_id === me.id).office_reads = false;
  await open(E, "admin");
  assert.match(document.querySelector(".ma-card.tap").textContent, /Only you can read it\./);
});

test("an e-mail draft says whose address it is and that it holds company records; it still opens in the person's own mail app only", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Draft an email to Test Vendor");
  answer(E, q, { text: "Here it is.", cards: [{ type: "email", to: "sam.rivera@example.com", toName: "Sam Rivera " + EVIL, subject: "Open bills", body: "Hi Sam" }] });
  await again();
  const card = document.querySelectorAll("#maChat .ma-card").at(-1);
  assert.ok(card.textContent.includes("sam.rivera@example.com (Sam Rivera " + EVIL + ")"));
  assert.match(card.textContent, /Holds company records\. Check who you send it to\./);
  assert.match(card.querySelector("a").getAttribute("href"), /^mailto:sam\.rivera%40example\.com\?/);
  assert.deepEqual(scan($("maChat")), []);
});

test("the switch off, the right gone, the account off: every company answer leaves the page at once, although nothing else changed; back on, they come back", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Which bills are late?");
  answer(E, q, { text: "SECRET-FIGURE 4,210", cards: [{ type: "table", title: "t", columns: [{ label: "a" }], rows: [{ cells: ["SECRET-CELL"] }], count: 1 }] });
  await again();
  assert.match(chat(), /SECRET-FIGURE.*SECRET-CELL/);
  await until(() => !S.data.unread && !S.reading, "read");
  const rev = S.data.rev;
  const nowhere = () => !/SECRET/.test(document.body.innerHTML) && !/SECRET/.test(JSON.stringify(S.data)) && !/SECRET/.test(String(S.chatHtml));

  E.rows.settings[0].assistant_company_reads = false;       // (written past the database's trigger, which moves the revision: the page looks itself too)
  await again();
  assert.equal(S.data.rev, rev);
  assert.ok(nowhere(), "not on the page, not in its memory");
  assert.match(chat(), /Answers from the company's records are not shown while the admins' switch for them is off\./);
  assert.match(chat(), /Which bills are late\?/, "the person's own words stay");

  E.rows.settings[0].assistant_company_reads = true;
  await again();
  assert.match(chat(), /SECRET-FIGURE/);
  assert.ok(!/are not shown while/.test(chat()));

  E.rows.profiles.find((p) => p.id === me.id).role = "manager";
  await again();
  assert.ok(nowhere(), "no longer an admin");
  assert.ok(!/are not shown while/.test(chat()), "and nothing about a switch that is not theirs");
  assert.equal($("maPrivacy").textContent, P.strings.en.privacyOffice + " " + P.strings.en.privacyScope);

  E.rows.profiles.find((p) => p.id === me.id).role = "admin";
  await open(E, "admin");
  assert.match(chat(), /SECRET-FIGURE/);
  E.rows.profiles.find((p) => p.id === me.id).active = false;
  await again();
  assert.ok(nowhere(), "the account was turned off: the database refuses");
  assert.match($("maBanner").textContent, /Only an active employee account has an assistant\./);

  E.rows.profiles.find((p) => p.id === me.id).active = true;
  await open(E, "admin");
  assert.match(chat(), /SECRET-FIGURE/);
  E.rows.assistant_profiles.find((p) => p.profile_id === me.id).is_on = false;
  await again();
  assert.ok(!/SECRET/.test(document.body.innerHTML) && !S.data, "the assistant was turned off");
});

test("the account or the assistant turned off: what was made from an answer leaves the page too - a reminder with its place, a note, the day's list - also under the hidden panels", { skip }, async () => {
  for (const off of ["account", "assistant"]) {
    const E = await fresh(true);
    const me = await open(E, "admin");
    const q = await ask(E, me.id, "Which bills are late?");
    const at = S.data.today + "T23:58";
    answer(E, q, { text: "One.", cards: [{ type: "item", item: { kind: "reminder", text: "SECRET-REMINDER about 4,210", at, location: "SECRET-PLACE" } }, { type: "remember", text: "SECRET-NOTE" }] });
    await repo.op("memory.add", { text: "SECRET-NOTE" });
    await open(E, "admin");
    const page = () => document.body.innerHTML;
    assert.match($("maItems").textContent, /SECRET-REMINDER/);
    assert.match($("maMe").textContent, /SECRET-NOTE.*from the company's records/);
    assert.match($("maToday").textContent, /SECRET-REMINDER/);
    assert.ok(S.agenda, "the day's list the page holds");
    if (off === "account") E.rows.profiles.find((p) => p.id === me.id).active = false;
    else E.rows.assistant_profiles.find((p) => p.profile_id === me.id).is_on = false;
    await again();
    assert.ok(!/SECRET/.test(page()), off + ": not on the page");
    assert.ok(!/SECRET/.test(JSON.stringify(S)) && !S.data && !S.agenda, off + ": not in its memory");
    assert.equal(S.pollTimer, null, off + ": nothing left to ask for");
    // turned on again: everything is drawn anew
    if (off === "account") E.rows.profiles.find((p) => p.id === me.id).active = true;
    else E.rows.assistant_profiles.find((p) => p.profile_id === me.id).is_on = true;
    await open(E, "admin");
    assert.match($("maMe").textContent, /SECRET-NOTE/);
  }
});

test("an admin's page asks every minute also when nothing waits, and an open dialog with a reminder's words closes with the right; everybody else's page asks nothing", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const timer = async () => {
    const real = globalThis.setTimeout, asked = [];
    globalThis.setTimeout = (fn, ms) => { if (ms !== LOOK_MS) asked.push(ms); return 0; };   // (the read's own limit is no turn)
    try { await P.poll(); } finally { globalThis.setTimeout = real; }
    return asked;
  };
  const q = await ask(E, me.id, "Remind me about the bills");
  answer(E, q, { text: "Done.", cards: [{ type: "item", item: { kind: "reminder", text: "SECRET-REMINDER", at: S.data.today + "T23:58" } }] });
  const row = E.rows.profiles.find((p) => p.id === me.id);
  await again();
  await until(() => !S.data.unread && !S.reading, "read");
  assert.deepEqual(await timer(), [60000], "nothing waits");
  document.hidden = true;
  assert.deepEqual(await timer(), [], "a hidden page asks when it is shown again");
  document.hidden = false;
  S.live = true;
  assert.deepEqual(await timer(), [60000], "also while Realtime is joined: an account that is off hears nothing there");
  E.rows.settings[0].assistant_company_reads = false;
  assert.deepEqual(await timer(), [60000], "the switch off: a reminder may still hold words");
  E.rows.settings[0].assistant_company_reads = true;

  for (const gone of ["account", "right"]) {
    await open(E, "admin");
    const change = document.querySelectorAll("#maItems [data-act=edit]").find((b) => b.getAttribute("data-id") === E.rows.assistant_items.find((i) => i.text === "SECRET-REMINDER").id);
    change.click();
    await until(() => document.querySelector(".dcr-mo.open"), "the dialog");
    assert.match(document.querySelector(".dcr-mo-card").innerHTML, /SECRET-REMINDER/);
    if (gone === "account") row.active = false; else row.role = "manager";
    E.rows.assistant_profiles.find((p) => p.profile_id === me.id).rev += 1;       // (as app.tg_profiles_assistant does)
    await again();
    assert.equal(document.querySelector(".dcr-mo.open"), null, gone + ": the dialog is closed");
    assert.ok(!/SECRET/.test(document.body.innerHTML), gone + ": and its words are gone");
    row.active = true;
    row.role = "admin";
  }
  const field = await person("field");
  assert.ok(field, "a made-up employee");
  await open(E, "field");
  await until(() => !S.data.unread && !S.reading, "read");
  E.rows.assistant_messages.filter((m) => m.profile_id === field.id && m.status === "waiting").forEach((m) => { m.status = "answered"; });
  S.data.waiting = "";
  (S.data.chat || []).forEach((m) => { if (m.status === "waiting") m.status = "answered"; });
  assert.deepEqual(await timer(), [], "an employee's page: as it was");
});

test("the phone's calendar file of a marked event: the time and fixed words, never the records'; an admin's own event as they wrote it", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Put the site visit on my list, and the bills");
  const at = S.data.today + "T23:";
  answer(E, q, { text: "Done.", cards: [
    { type: "item", item: { kind: "event", text: "SECRET-WORDS 84,500", at: at + "10", end: at + "40", location: "SECRET-PLACE", notes: "SECRET-NOTE", remind: 30 } },
    { type: "item", item: { kind: "event", text: "the site visit", at: at + "05" } }] });
  await again();
  assert.deepEqual(S.data.items.filter((i) => i.kind === "event").map((i) => [i.text, i.company]).sort(), [["SECRET-WORDS 84,500", true], ["the site visit", undefined]].sort());
  const files = [], real = globalThis.URL.createObjectURL, blob = globalThis.Blob;
  globalThis.Blob = class { constructor(parts) { files.push(parts.join("")); } };
  globalThis.URL.createObjectURL = () => "blob:x";
  try {
    for (const [lang, words] of [["en", "A reminder from your assistant. Open DCR to read it."], ["es", "Un recordatorio de tu asistente. Abre DCR para leerlo."]]) {
      S.lang = lang;
      files.length = 0;
      const marked = S.data.items.find((i) => i.company);
      buttons("ics").find((b) => b.getAttribute("data-id") === marked.id).click();
      await until(() => files.length === 1, "the one event");
      buttons("week-ics")[0].click();
      await until(() => files.length === 2, "the week");
      for (const f of files.map((x) => x.replace(/\r\n /g, ""))) {
        assert.ok(!/SECRET|84,500|84\\,500|LOCATION/.test(f), f);
        assert.ok(f.includes("SUMMARY:" + words) && f.includes("UID:" + marked.id + "@dcr-portal") && f.includes("T231000") && f.includes("TRIGGER:-PT30M"), f);
      }
      assert.match(files[1], /SUMMARY:the site visit/);
    }
  } finally { globalThis.Blob = blob; globalThis.URL.createObjectURL = real; S.lang = "en"; }
});

test("a letter too long for a mail link is not cut: the link has the address and the subject, and the card says to copy it", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const long = "Hi Sam,\n" + "Test Vendor TV-1 is open for 500.00.\n".repeat(48) + "In total 24,000.00. Thank you, Alex Kim";
  const q = await ask(E, me.id, "Draft a letter to Test Vendor");
  answer(E, q, { text: "Here it is.", cards: [{ type: "email", to: "sam.rivera@example.com", subject: "Open bills", body: long }] });
  await again();
  const card = document.querySelectorAll("#maChat .ma-card").at(-1);
  assert.equal(card.querySelector("a").getAttribute("href"), "mailto:sam.rivera%40example.com?subject=Open%20bills");
  assert.match(card.textContent, /This letter is too long to hand over\. Tap Copy text and paste it in your mail\./);
  assert.ok(P.strings.en.mailLong.includes(P.strings.en.copy) && P.strings.es.mailLong.includes(P.strings.es.copy), "the button's own words");
  assert.equal(card.querySelector("[data-act=copy]").getAttribute("data-text"), long, "all of it");
});

test("a signal that drops takes nothing off the page", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Which bills are late?");
  answer(E, q, { text: "SECRET-FIGURE", cards: [] });
  await again();
  const real = clientAs(E, me.id);
  useClient(Object.assign({}, real, { rpc: async () => ({ data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }) }));
  await again();
  assert.match(chat(), /SECRET-FIGURE/);
  useClient(real);
});

test("a note's tap on a page left open: refused once the person is no admin, in their language", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Which bills are late?");
  answer(E, q, { text: "One.", cards: [{ type: "remember", text: "Test Vendor is owed 4,210" }] });
  await again();
  E.rows.profiles.find((p) => p.id === me.id).role = "manager";
  buttons("tap").at(-1).click();
  await until(() => /Only an admin can keep it\./.test(document.body.textContent), "the database's refusal");
  assert.ok(!E.rows.assistant_memory.some((n) => n.profile_id === me.id && /4,210/.test(n.text)));
  assert.match(P.strings.es.srvNoteAdmin, /Solo un administrador/);
});

test("nothing of the chat is kept on the phone: only the draft and the language", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Which bills are late?");
  answer(E, q, { text: "SECRET-FIGURE", cards: [] });
  await again();
  assert.ok(!/SECRET/.test(JSON.stringify([...kept])));
});

/* ── a weak signal (docs/PORTAL-PARITY.md §6.4, §6.5): the project page's rules hold here, too ── */

const dead = () => new TypeError("Failed to fetch");
const inBox = () => (document.querySelector(".dcr-mo.open") ? document.getElementById("dcrMoErr") : null);

test("a weak signal: opening, a question and a change say so after 2.5 seconds; the words go with the answer", { skip }, async () => {
  const E = await fresh(false);
  const p = await person("field");
  await open(E, "field");
  Object.assign(S, JSON.parse(JSON.stringify(FRESH)));
  let waiting = held(E, p.id, "my_assistant");
  const opening = P.open({ id: p.id, name: p.name, role: p.role }, { watch: false });
  await until(() => waiting.length === 1, "the read");
  assert.ok(!$("maRetry"), "nothing is said at first");
  await until(() => $("maRetry"), "the words");
  assert.ok($("maBanner").textContent.includes(P.strings.en.weak));
  waiting[0].go();
  await opening;
  clearTimeout(S.pollTimer);
  assert.ok(!$("maRetry") && !$("maBanner").textContent.includes(P.strings.en.weak), "the page is there");
  waiting = held(E, p.id, "assistant_say", "assistant_op");
  $("maText").value = "What do I have tomorrow?";
  $("maForm").dispatchEvent({ type: "submit", preventDefault() {} });
  const it = S.data.items.find((x) => x.by !== "office" && !x.done && x.kind === "reminder") || S.data.items.find((x) => !x.done);
  const box = buttons("done").find((b) => b.getAttribute("data-id") === it.id);
  box.checked = true;
  box.dispatchEvent({ type: "change" });
  await until(() => waiting.length === 2, "both writes");
  await until(() => $("maStatus").textContent === P.strings.en.weak && $("maItemNote").textContent === P.strings.en.weak, "both say so");
  waiting.forEach((w) => w.go());
  await until(() => $("maStatus").textContent === P.strings.en.sent && !$("maItemNote").textContent, "the words are gone");
  clearTimeout(S.pollTimer);
  assert.equal(E.rows.assistant_items.find((x) => x.id === it.id).done, true);
});

test("a change without an answer is looked for: there, it counts as saved and is not written twice; not there, what was typed stays in the box", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  const real = clientAs(E, me.id);
  let mode = "after";                                    // it was written and the answer got lost; "before": it never arrived; "none": the look gets no answer either
  useClient(Object.assign({}, real, { rpc: async (name, args) => {
    if (name === "my_assistant" && mode === "none") throw dead();
    if (name !== "assistant_op") return real.rpc(name, args);
    if (mode === "after") await real.rpc(name, args);
    throw dead();
  } }));
  const mine = (words) => E.rows.assistant_items.filter((x) => x.profile_id === me.id && x.text === words);
  const add = async (words) => {
    buttons("add").find((b) => b.getAttribute("data-kind") === "todo").click();
    await until(() => inBox(), "the box");
    document.getElementById("dcrMoF0").value = words;
    document.getElementById("dcrMoYes").click();
  };
  await add("Bring the long level");
  await until(() => !inBox(), "saved: the box closes");
  assert.equal(mine("Bring the long level").length, 1);
  assert.ok($("maItems").textContent.includes("Bring the long level") && $("maItemNote").textContent === P.strings.en.saved);
  mode = "before";
  await add("Call the lumber yard");
  await until(() => inBox().textContent, "the words");
  assert.equal(inBox().textContent, P.strings.en.notThere);
  assert.equal(document.getElementById("dcrMoF0").value, "Call the lumber yard", "the words stay where they were typed");
  mode = "none";
  document.getElementById("dcrMoYes").click();
  await until(() => inBox().textContent === P.strings.en.maybeSaved, "nobody knows");
  mode = "after";
  document.getElementById("dcrMoYes").click();
  await until(() => !inBox(), "saved at last");
  assert.equal(mine("Call the lumber yard").length, 1);
  // the settings and a note, on the Me panel: their words stand there
  $("maEvening").checked = !$("maEvening").checked;
  mode = "before";
  $("maPrefs").dispatchEvent({ type: "submit", target: $("maPrefs"), bubbles: true, preventDefault() {} });
  await until(() => $("maPrefStatus").textContent === P.strings.en.notThere, "the settings' own line");
  mode = "after";
  $("maMemText").value = "I start at 6 am";
  $("maMemForm").dispatchEvent({ type: "submit", target: $("maMemForm"), bubbles: true, preventDefault() {} });
  await until(() => $("maMe").textContent.includes("I start at 6 am"), "the note");
  assert.equal(E.rows.assistant_memory.filter((n) => n.profile_id === me.id && n.text === "I start at 6 am").length, 1);
  useClient(real);
});

test("a question whose answer got lost is ONE question at the next Send, also where the device keeps nothing for this person", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  const real = clientAs(E, me.id);
  let lost = true;
  useClient(Object.assign({}, real, { rpc: async (name, args) => {
    const r = await real.rpc(name, args);
    if (name === "assistant_say" && lost) throw dead();
    return r;
  } }));
  const send = () => $("maForm").dispatchEvent({ type: "submit", preventDefault() {} });
  $("maText").value = "What's on my week?";
  send();
  await until(() => $("maStatus").textContent === P.strings.en.noSignal, "no answer");
  assert.equal([...kept.keys()].filter((k) => k.includes("draft")).length, 0, "(another person's sign-in: nothing is kept)");
  assert.equal($("maText").value, "What's on my week?");
  lost = false;
  send();
  await until(() => $("maStatus").textContent === P.strings.en.sent, "sent");
  clearTimeout(S.pollTimer);
  assert.equal(E.rows.assistant_messages.filter((m) => m.profile_id === me.id && m.text === "What's on my week?").length, 1);
  useClient(real);
});

/* the page's own writes: "lost": it was written and the answer got lost; "" as usual */
function losing(E, pid, name) {
  const real = clientAs(E, pid), w = { how: "lost", calls: [] };
  useClient(Object.assign({}, real, { rpc: async (n, a) => {
    if (n === name) w.calls.push(a);
    const r = await real.rpc(n, a);
    if (n === name && w.how === "lost") throw dead();
    return r;
  } }));
  return w;
}
const type = (id, words) => { $(id).value = words; $(id).dispatchEvent({ type: "input" }); };
const askIt = () => $("maForm").dispatchEvent({ type: "submit", preventDefault() {} });
const answered = (E) => E.p6.pc.answerChats();                     // the assistant's answer to every question that waits

test("a question whose answer got lost, seen in the chat: it was sent, the box is emptied of it, and the same words asked again are a new question", { skip }, async () => {
  const E = await fresh(false);
  const words = "What do I have tomorrow?";
  assert.ok(P.strings.en.suggest.includes(words));
  for (const how of ["the suggestion", "typed", "the box emptied first"]) {
    const me = await open(E, "field");
    const count = () => E.rows.assistant_messages.filter((m) => m.profile_id === me.id && m.text === words).length;
    const before = count();
    const w = losing(E, me.id, "assistant_say");
    type("maText", words);
    askIt();
    await until(() => $("maStatus").textContent === P.strings.en.noSignal, "no answer");
    if (how === "the box emptied first") type("maText", "");
    else {
      await again();                                       // it waits in the chat: it was sent
      assert.deepEqual([$("maText").value, $("maStatus").textContent], ["", P.strings.en.sent], how);
    }
    answered(E);
    await again();
    w.how = "";
    if (how === "the suggestion") buttons("suggest").find((b) => b.getAttribute("data-text") === words).click(); else type("maText", words);
    askIt();
    await until(() => $("maStatus").textContent === P.strings.en.sent && !$("maText").value, "sent");
    clearTimeout(S.pollTimer);
    assert.equal(count(), before + 2, how + ": asked twice");
    assert.notEqual(w.calls[0].p_client_id, w.calls[1].p_client_id);
    answered(E);
  }
  // words written on meanwhile stay, and go as a question of their own
  const me = await open(E, "field");
  losing(E, me.id, "assistant_say");
  type("maText", "Is the saw back?");
  askIt();
  await until(() => $("maStatus").textContent === P.strings.en.noSignal, "no answer");
  type("maText", "Is the saw back? And the ladder?");
  await again();
  assert.deepEqual([$("maText").value, S.tried], ["Is the saw back? And the ladder?", null]);
  useClient(clientAs(E, me.id));
});

test("a page opened with the words of a question that did arrive: the box is empty, nothing says it was not sent", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  losing(E, me.id, "assistant_say");
  type("maText", "Who has the long ladder?");
  askIt();
  await until(() => $("maStatus").textContent === P.strings.en.noSignal, "no answer");
  const id = S.tried.clientId;
  Object.assign(S, JSON.parse(JSON.stringify(FRESH)));
  useClient(clientAs(E, me.id));
  localStorage.setItem("dcr2:myAssistant.draft.v1:" + me.id, JSON.stringify({ t: "Who has the long ladder?", at: Date.now(), clientId: id, sent: "Who has the long ladder?" }));
  await P.open({ id: me.id, name: me.name, role: me.role }, { watch: false });
  clearTimeout(S.pollTimer);
  assert.deepEqual([$("maText").value, $("maStatus").textContent], ["", P.strings.en.sent]);
  assert.equal(localStorage.getItem("dcr2:myAssistant.draft.v1:" + me.id), null);
});

test("a second window without a sign-in of its own (it says the sign-in ended): this one is signed in all along, the next letter is kept, and the sign-out asks", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  const key = "dcr2:myAssistant.draft.v1:" + me.id;
  localStorage.setItem("dcr2:keptFor", JSON.stringify({ id: me.id, ended: Date.now() }));      // (kept.js signInEnded, there)
  localStorage.setItem("dcr2-auth", JSON.stringify({ user: { id: me.id } }));
  type("maText", "Why is A000T1 late?");
  assert.equal(JSON.parse(localStorage.getItem(key)).t, "Why is A000T1 late?");
  localStorage.removeItem("dcr2-auth");                                                       // the sign-in ended here, too
  type("maText", "Why is A000T1 late? Ask Sam Rivera");
  assert.equal(localStorage.getItem(key), null, "nothing comes back to the device");
  localStorage.setItem("dcr2-auth", JSON.stringify({ user: { id: "somebody-else" } }));
  type("maText", "Why is A000T1 late");
  assert.equal(localStorage.getItem(key), null);
  type("maText", "");
});

test("… nor is a letter needed: what stands in the box is kept again as soon as that window took it off the device; a real end of the sign-in, or the words sent from another window, bring nothing back", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  const key = "dcr2:myAssistant.draft.v1:" + me.id;
  const now = () => JSON.parse(localStorage.getItem(key) || "null");
  const elsewhere = (k) => heard.filter((x) => x[0] === "storage").forEach((x) => x[1]({ key: k }));   // (another window changed k)
  const mark = (v) => localStorage.setItem("dcr2:keptFor", JSON.stringify(v));
  const typed = () => { localStorage.setItem("dcr2-auth", JSON.stringify({ user: { id: me.id } })); mark({ id: me.id }); type("maText", "Why is A000T1 late?"); assert.ok(now()); };
  // what signInEnded does there reaches this window as two events: the words are gone, then the mark stands
  const ended = () => { localStorage.removeItem(key); elsewhere(key); mark({ id: me.id, ended: Date.now() }); elsewhere("dcr2:keptFor"); };
  typed();
  S.tried = { clientId: "c-1", sent: "Why is A000T1 late?" };
  ended();
  assert.deepEqual([now().t, now().clientId, now().sent], ["Why is A000T1 late?", "c-1", "Why is A000T1 late?"]);
  assert.deepEqual(waitingWords(me.id), [["a question for your assistant", 1]], "a sign-out asks");
  // once more: the mark stands already, only the words go
  localStorage.removeItem(key); elsewhere(key);
  assert.equal(now().t, "Why is A000T1 late?");
  // a phone that slept through it: when it is seen again
  localStorage.removeItem(key);
  document.listeners.visibilitychange.forEach((fn) => fn({ type: "visibilitychange" }));
  assert.equal(now().t, "Why is A000T1 late?");
  S.tried = null;
  // sent, or emptied, in another window of the same person: nobody's sign-in ended
  typed(); localStorage.removeItem(key); elsewhere(key);
  assert.equal(now(), null);
  // signed out in another window; ended here too; somebody else's sign-in; an empty box
  typed(); localStorage.removeItem(key); elsewhere(key); localStorage.removeItem("dcr2:keptFor"); elsewhere("dcr2:keptFor");
  assert.equal(now(), null);
  typed(); localStorage.removeItem("dcr2-auth"); ended();
  assert.equal(now(), null);
  typed(); localStorage.setItem("dcr2-auth", JSON.stringify({ user: { id: "somebody-else" } })); ended();
  assert.equal(now(), null);
  typed(); type("maText", ""); ended();
  assert.equal(now(), null);
  // somebody signs in in that window, or signs out there: this one hears of the words the moment they go (kept.js: the mark is first)
  const gone = localStorage.removeItem;
  try {
    localStorage.removeItem = function (k) { gone.call(localStorage, k); if (k === key) elsewhere(k); };
    for (const [what, end] of [["signed in", () => signedInHere("somebody-else")], ["signed out", () => forgetAtSignOut()]]) {
      typed(); mark({ id: me.id, ended: Date.now() });
      end();
      assert.equal(now(), null, what);
    }
  } finally { localStorage.removeItem = gone; }
  await tick(60);                                          // (the look that being seen again set off)
  clearTimeout(S.pollTimer);
});

test("a change without an answer is found in the words the database keeps: spaces and empty lines too many are no other change", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  losing(E, me.id, "assistant_op");
  const mine = () => E.rows.assistant_items.filter((x) => x.profile_id === me.id && x.text === "Call the yard");
  buttons("add").find((b) => b.getAttribute("data-kind") === "todo").click();
  await until(() => inBox(), "the box");
  document.getElementById("dcrMoF0").value = "Call the  yard ";
  document.getElementById("dcrMoF2").value = "blue one ";
  document.getElementById("dcrMoYes").click();
  await until(() => !inBox() || inBox().textContent, "an end");
  assert.ok(!inBox(), "saved: the box closes");
  assert.equal(mine().length, 1);
  buttons("edit").find((b) => b.getAttribute("data-id") === mine()[0].id).click();
  await until(() => inBox(), "the box again");
  document.getElementById("dcrMoF2").value = "green one \n\n\n\nor red\t\n";
  document.getElementById("dcrMoYes").click();
  await until(() => !inBox() || inBox().textContent, "an end");
  assert.ok(!inBox(), "saved: the box closes");
  assert.equal(mine()[0].notes, "green one\n\nor red");
  // a note: the same, also one that stood there already (the database keeps it once, whatever its capitals)
  S.panel = "me";
  for (const words of ["I start  at 6 am ", "i start at 6 AM"]) {
    $("maMemText").value = words;
    $("maMemForm").dispatchEvent({ type: "submit", target: $("maMemForm"), bubbles: true, preventDefault() {} });
    await until(() => !S.busy && !$("maMemText").value, "the note: " + words + " / " + $("maMemNote").textContent);
    assert.equal(E.rows.assistant_memory.filter((n) => n.profile_id === me.id && /^i start at 6 am$/i.test(n.text)).length, 1);
  }
  useClient(clientAs(E, me.id));
});

test("while the add box is saved its fields and its button rest, and Cancel does not; at a refusal they are written in again", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  const waiting = held(E, me.id, "assistant_op");
  buttons("add").find((b) => b.getAttribute("data-kind") === "todo").click();
  await until(() => inBox(), "the box");
  const at = (id) => document.getElementById(id);
  await tick(30);                                          // (the box takes the keyboard after 20 ms)
  at("dcrMoF0").value = "Yard list";
  at("dcrMoF0").focus();
  at("dcrMoYes").click();
  await until(() => waiting.length === 1, "the write");
  const resting = () => ["dcrMoF0", "dcrMoF1", "dcrMoF2", "dcrMoYes", "dcrMoNo"].map((id) => at(id).disabled);
  assert.deepEqual(resting(), [true, true, true, true, false]);
  assert.ok(document.activeElement === document.querySelector(".dcr-mo-card"), "the keyboard stays in the dialog");
  waiting[0].no(Object.assign(new Error("Your list is full - delete some old items first."), { code: "PT409", status: 409 }));
  await until(() => inBox().textContent, "refused");
  assert.deepEqual(resting(), [false, false, false, false, false]);
  assert.ok(document.activeElement === at("dcrMoF0") && at("dcrMoF0").value === "Yard list");
  at("dcrMoF2").value = "2x6 and hangers";
  at("dcrMoYes").click();
  await until(() => waiting.length === 2, "again");
  waiting[1].go();
  await until(() => !inBox(), "saved");
  assert.deepEqual(E.rows.assistant_items.filter((x) => x.profile_id === me.id && x.text === "Yard list").map((x) => x.notes), ["2x6 and hangers"]);
  useClient(clientAs(E, me.id));
});

test("the Me panel says itself that a note waits, and keeps what is written on meanwhile; elsewhere a message says it", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  const toasts = () => document.querySelectorAll(".dcr2-toast").map((n) => n.textContent);
  document.querySelectorAll(".dcr2-toast").forEach((n) => n.remove());
  const later = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...a) => later(fn, ms === 2500 ? 5 : ms, ...a);
  try {
    let waiting = held(E, me.id, "assistant_op");
    document.getElementById("tab-me").click();
    $("maMemText").value = "I start at 6 am";
    $("maMemForm").dispatchEvent({ type: "submit", target: $("maMemForm"), bubbles: true, preventDefault() {} });
    await until(() => $("maMemNote").textContent === P.strings.en.weak, "the line under the note's box");
    $("maMemText").value = "I start at 6 am and need a ride";
    waiting[0].go();
    await until(() => !S.busy, "saved");
    await tick(10);
    assert.deepEqual([$("maMemNote").textContent, $("maMemText").value], ["", "I start at 6 am and need a ride"]);
    assert.deepEqual(toasts(), []);
    buttons("mem-del").at(-1).click();                       // (its × may be far from that line: a message)
    await until(() => toasts().includes(P.strings.en.weak), "the message");
    waiting[1].go();
    await until(() => !S.busy, "deleted");
  } finally { globalThis.setTimeout = later; }
  useClient(clientAs(E, me.id));
});

test("a note's answer lost in the minute the person stops being an admin: the records' words go from every panel, not from the Me panel alone", { skip }, async () => {
  const E = await fresh(true);
  const me = await open(E, "admin");
  const q = await ask(E, me.id, "Which bills are late?");
  answer(E, q, { text: "Test Vendor SECRET-WORDS is late.", cards: [{ type: "item", item: { kind: "todo", text: "SECRET-ITEM Test Vendor late" } }] });
  await again();
  assert.ok(chat().includes("SECRET-WORDS") && $("maItems").textContent.includes("SECRET-ITEM"));
  losing(E, me.id, "assistant_op");
  E.rows.profiles.find((x) => x.id === me.id).role = "manager";
  $("maMemText").value = "I start at 6 am";
  $("maMemForm").dispatchEvent({ type: "submit", target: $("maMemForm"), bubbles: true, preventDefault() {} });
  await until(() => $("maMe").textContent.includes("I start at 6 am"), "the note");
  assert.ok(!/SECRET/.test(["maChat", "maItems", "maToday", "maTomorrow", "maWeek", "maMe"].map((id) => $(id).textContent).join()));
  useClient(clientAs(E, me.id));
});

test("a box left with Cancel while its change is on its way: saved all the same, and the list shows it", { skip }, async () => {
  const E = await fresh(false);
  const me = await open(E, "field");
  const waiting = held(E, me.id, "assistant_op");
  buttons("add").find((b) => b.getAttribute("data-kind") === "todo").click();
  await until(() => inBox(), "the box");
  document.getElementById("dcrMoF0").value = "Sweep the slab";
  document.getElementById("dcrMoYes").click();
  await until(() => waiting.length === 1, "the write");
  document.getElementById("dcrMoNo").click();
  await until(() => !inBox(), "closed");
  waiting[0].go();
  await until(() => $("maItems").textContent.includes("Sweep the slab"), "the list");
});

test("no wait without an end: a change is given up like every write of the site, a read while the page is open after 20 seconds, and the page asks on", { skip }, async () => {
  const src = readFileSync(new URL("../site/js/repo/assistant.js", import.meta.url), "utf8");
  assert.ok(/write\(RPC\.op,/.test(src) && /write\(RPC\.say,/.test(src) && /must\(await atMost\(c\.rpc\(name, args\), ms\)\)/.test(src));
  const page = readFileSync(new URL("../site/js/pages/my-assistant.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(page.match(/[^\n]*repo\.page\([^\n]*/g).map((l) => l.trim()), ["var d = await repo.page({ agenda: true });"], "only the first one waits, and says so");
  assert.ok(/export function look\(o\) \{ return write\(RPC\.page, asked\(o\), LOOK_MS\); \}/.test(src) && page.match(/repo\.look\(/g).length === 3);
  const E = await fresh(false);
  const me = await open(E, "field");
  await repo.say("Still there?", "t-weak");
  await again();
  const real = clientAs(E, me.id), later = globalThis.setTimeout;
  useClient(Object.assign({}, real, { rpc: (n, a) => (n === "my_assistant" ? new Promise(() => {}) : real.rpc(n, a)) }));
  globalThis.setTimeout = (fn, ms, ...a) => later(fn, ms === LOOK_MS ? 5 : ms, ...a);
  try { await P.poll(); } finally { globalThis.setTimeout = later; }
  assert.ok(S.pollTimer, "the next turn is set");
  clearTimeout(S.pollTimer);
  useClient(real);
});

/* ── the Assistants page ──────────────────────────────────────────────── */

async function openOffice(E, key) {
  if (S.pollTimer) clearTimeout(S.pollTimer);
  const p = await person(key || "admin");
  useClient(clientAs(E, p.id));
  document.body.innerHTML = OFFICE;
  Object.assign(office.S, { company: null, log: null, days: 7, logOpen: false, stepsOpen: new Set(), companySig: "", sel: null, me: { id: p.id } });
  await office.reload();
  return p;
}
const press = async (words) => {
  const b = await until(() => document.querySelectorAll("button").find((x) => x.textContent === words), "the dialog's " + words);
  b.click();
};

test("Assistants: the switch is asked about first and written against the row that was read; the note until it is on; the log under it", { skip }, async () => {
  const E = await fresh(false);
  const p = await openOffice(E);
  assert.equal($("aaCompany").hidden, false);
  assert.equal($("aaCompanySwitch").checked, false);
  assert.match($("aaCompany").textContent, /Admins' assistants may read the company's records/);
  assert.equal($("aaCompanyFirst").textContent, "Turn it on after DCR Agents 2.5.0 is installed on the DCR server.");
  $("aaCompanySwitch").click();
  await press("Cancel");
  await until(() => !$("aaCompanySwitch").checked, "put back");
  assert.equal(E.rows.settings[0].assistant_company_reads, false, "asked first");
  $("aaCompanySwitch").click();
  await press("Yes - turn it on");
  await until(() => E.rows.settings[0].assistant_company_reads && $("aaCompanySwitch").checked && !$("aaCompanySwitch").disabled && /turned the switch on/.test($("aaCompany").textContent), "on, with its line in the log");
  assert.equal($("aaCompanyFirst"), null);

  // somebody else changed the settings meanwhile: read again, nothing overwritten (the toast that says so: the walk)
  const row = E.rows.settings[0];
  E.update({ uid: p.id }, "settings", { tax_rate: 9 }, { filters: [{ col: "id", op: "eq", val: 1 }] });
  assert.ok(E.rows.settings[0].version > row.version);
  $("aaCompanySwitch").click();
  await press("Turn it off");
  await until(() => office.S.company.version === E.rows.settings[0].version, "read again");
  assert.equal($("aaCompanySwitch").checked, true);
  assert.equal(E.rows.settings[0].assistant_company_reads, true);

  const q = await ask(E, p.id, "Which bills are late?");
  E.p6.pc.look(q, "k", { why: "Bills " + EVIL, sql: "select '" + EVIL + "' from bills", lists: ["bills"], rows: 3 });
  E.p6.pc.look(q, "k", { why: "A list that is not there", sql: "select 1 from nope", lists: [], refused: "42P01" });
  E.p6.pc.openQuestion(q, "another");
  await office.reload();
  const words = $("aaCompany").textContent;
  assert.match(words, /What was looked up: 1 question1 opened twice/);
  assert.match(words, /Avery Admin asked opened twicenot answered/);
  assert.match(words, /2 look-ups, 1 refused · bills/);
  assert.match(words, /refused \(42P01\)/);
  assert.deepEqual(scan($("aaCompany")), []);
  // what was opened to read stays open when something else on the page changes
  const box = $("aaCompany").querySelector("details.aa-log");
  await office.reload();
  assert.equal($("aaCompany").querySelector("details.aa-log"), box);
});

test("Assistants: the days picker and the list change together: a read that failed puts it back, and the newest pick wins", { skip }, async () => {
  const E = await fresh(true);
  const p = await openOffice(E);
  const old = await ask(E, p.id, "Forty days ago");
  await ask(E, p.id, "Today");
  E.rows.admin_looks.filter((x) => x.question_id === old).forEach((x) => { x.at = new Date(Date.now() - 40 * 86400000).toISOString(); });
  await office.reload();
  const asked = () => /What was looked up: (\d+) question/.exec($("aaCompany").textContent)[1];
  const choose = (v) => { const s = $("aaLogDays"); s.focus(); s.value = String(v); s.dispatchEvent({ type: "change" }); };
  assert.deepEqual([$("aaLogDays").value, asked()], ["7", "1"]);
  let waiting = held(E, p.id, "assistant_look_log");
  choose(90);
  await until(() => waiting.length === 1, "the read");
  waiting[0].no(new TypeError("Failed to fetch"));
  await until(() => $("aaLogDays").value === "7", "put back");
  assert.deepEqual([office.S.days, asked()], [7, "1"], "the period that is shown");
  // two picks on a weak signal: the older answer comes last
  waiting = held(E, p.id, "assistant_look_log");
  choose(30);
  await until(() => waiting.length === 1, "30 days");
  choose(90);
  await until(() => waiting.length === 2, "90 days");
  waiting[1].go();
  await until(() => asked() === "2", "the 90 days");
  waiting[0].go();
  await tick(30);
  assert.deepEqual([$("aaLogDays").value, office.S.days, asked()], ["90", 90, "2"]);
  assert.ok(document.activeElement === $("aaLogDays"), "the keyboard stays on the picker");
  // the page's own reading, asked before a pick and answered after it: the list of the picked period stays
  waiting = held(E, p.id, "assistant_look_log");
  const again = office.reload();
  await until(() => waiting.length === 1, "the page's own");
  choose(7);
  await until(() => waiting.length === 2, "7 days");
  waiting[1].go();
  await until(() => asked() === "1", "the 7 days");
  waiting[0].go();
  await again;
  await tick(30);
  assert.deepEqual([$("aaLogDays").value, asked()], ["7", "1"]);
  // ... and asked while a pick still waits (a new question came in): it reads the period shown then, and the pick's list stays
  waiting = held(E, p.id, "assistant_look_log");
  choose(90);
  await until(() => waiting.length === 1, "90 days again");
  await ask(E, p.id, "While it waits");
  const between = office.reload();
  await until(() => waiting.length === 2, "the page's own, of 7 days");
  waiting[0].go();
  await until(() => asked() === "3", "the 90 days again");
  waiting[1].go();
  await between;
  await tick(30);
  assert.deepEqual([$("aaLogDays").value, office.S.days, asked()], ["90", 90, "3"], "no list of 7 days under 90");
  // ... and a read that failed brings nothing: the 7 days came while it read the switch, and its own read of the log fails
  waiting = held(E, p.id, "assistant_look_log", "settings");
  choose(7);
  await until(() => waiting.length === 1, "7 days once more");
  const failed = office.reload();
  await until(() => waiting.length === 2, "the switch");
  waiting[0].go();
  await until(() => asked() === "2", "the 7 days, once more");
  waiting[1].go();
  await until(() => waiting.length === 3, "the page's own list");
  waiting[2].no(new TypeError("Failed to fetch"));
  await failed;
  await tick(30);
  assert.deepEqual([$("aaLogDays").value, office.S.days, asked()], ["7", 7, "2"]);
  assert.equal(office.S.log.filter((x) => x.kind === "question").length, 2, "no list of 90 days under 7, the next time it is drawn");
  // a read of the switch that failed does not put back how it stood before it was turned
  waiting = held(E, p.id, "settings");
  const late = office.reload();
  await until(() => waiting.length === 1, "the switch again");
  office.S.company = { on: false, version: office.S.company.version + 1, ready: true };
  waiting[0].no(new TypeError("Failed to fetch"));
  await late;
  assert.equal(office.S.company.on, false);
  useClient(clientAs(E, p.id));
});

test("Assistants: a database without the switch shows today's page; the office's view names the new cards", { skip }, async () => {
  const E = await fresh(true);
  const p = await openOffice(E);
  const q = await ask(E, p.id, "x");
  answer(E, q, { text: "y", cards: [{ type: "table", title: "Late bills", columns: [{ label: "a" }], rows: [{ cells: ["b"] }], count: 1 }, { type: "task_update", taskId: "2", name: "n", text: "t" }, { type: "remember", text: "r" }] });
  await repo.op("memory.add", { text: "r" });
  document.querySelectorAll("#aaList .aa-row").find((r) => /Avery Admin/.test(r.textContent)).click();
  await until(() => /a table: Late bills/.test($("aaDetail").textContent), "the chat");
  assert.match($("aaDetail").textContent, /a table: Late billsa task updatea note to keep/);
  assert.match($("aaDetail").textContent, /What their assistant keeps about themr · from the company's records/);
  // the switch is turned off: the dialog says what is not shown, and the open chat drops it too (the note stays)
  $("aaCompanySwitch").click();
  await until(() => /are not shown while it is off, here or on their own pages\. The reminders and notes made from them stay\./.test(document.body.textContent), "the dialog");
  await press("Turn it off");
  await until(() => !/a table: Late bills/.test($("aaDetail").textContent), "the answer is gone");
  assert.match($("aaDetail").textContent, /Chat \(read only\)Answers from the company's records are not shown while the admins' switch for them is off\./);
  assert.match($("aaDetail").textContent, /keeps about themr · from the company's records/);
  // read again while it is off: the same; turned on by somebody else: they come back
  await office.reload();
  assert.ok(!/a table: Late bills/.test($("aaDetail").textContent));
  E.rows.settings[0].assistant_company_reads = true;
  await office.reload();
  await until(() => /a table: Late bills/.test($("aaDetail").textContent), "back");
  assert.ok(!/are not shown while the admins' switch/.test($("aaDetail").textContent));
  const real = clientAs(E, p.id);
  useClient(Object.assign({}, real, { from: (t) => (t === "settings" ? { select: () => ({ eq: async () => ({ data: null, error: { code: "42703", message: "column does not exist" }, status: 400 }) }) } : real.from(t)) }));
  await office.reload();
  assert.equal($("aaCompany").hidden, true);
  assert.ok(document.querySelectorAll("#aaList .aa-row").length > 3, "the rest of the page is there");
  useClient(null);
});

test("Assistants: the viewer no admin any more, or their account off: the list, the open chat, the log and an open dialog go at once; asked every minute in sight; a dropped signal takes nothing", { skip }, async () => {
  const E = await fresh(true);
  for (const how of ["right", "account"]) {
    const p = await openOffice(E);
    const q = await ask(E, p.id, "What do we owe?");
    E.p6.pc.look(q, "k", { why: "SECRET-WHY", sql: "select 1 from bills", lists: ["bills"], rows: 3 });
    answer(E, q, { text: "SECRET-ANSWER 84,500", cards: [] });
    await repo.officeItem(p.id, "add", null, { kind: "todo", text: "SECRET-TODO" });
    await office.reload();
    document.querySelectorAll("#aaList .aa-row").find((r) => /Avery Admin/.test(r.textContent)).click();
    await until(() => /SECRET-ANSWER/.test($("aaDetail").textContent) && /SECRET-WHY/.test($("aaCompany").textContent), "the chat and the log");
    document.querySelectorAll("#aaDetail button").find((b) => b.textContent === "Edit").click();
    await until(() => document.querySelector(".dcr-mo.open"), "the dialog");
    // asked again a minute later, while the page is in sight
    const timer = async () => {
      const real = globalThis.setTimeout, asked = [];
      globalThis.setTimeout = (fn, ms) => { if (ms !== LOOK_MS) asked.push(ms); return 0; };   // (the read's own limit is no turn)
      try { assert.equal(await office.stillMine(), true); } finally { globalThis.setTimeout = real; }
      return asked.filter((ms) => ms >= 1000);
    };
    office.S.watching = true;
    assert.deepEqual(await timer(), [60000]);
    document.hidden = true;
    assert.deepEqual(await timer(), [], "a hidden page asks when it is shown again");
    document.hidden = false;
    office.S.watching = false;
    // the signal drops: everything stays
    const real = clientAs(E, p.id);
    useClient(Object.assign({}, real, { rpc: async () => ({ data: null, error: { message: "Failed to fetch" }, status: 0 }) }));
    assert.equal(await office.stillMine(), true);
    assert.match($("aaDetail").textContent, /SECRET-ANSWER/);
    useClient(real);
    const row = E.rows.profiles.find((x) => x.id === p.id);
    if (how === "right") row.role = "manager"; else row.active = false;
    if (how === "right") assert.equal(await office.stillMine(), false); else await assert.rejects(office.reload());      // (a change of another's, over Realtime, reads again)
    assert.ok(!/SECRET|Avery Admin|What was looked up/.test(document.body.innerHTML), how + ": " + document.body.innerHTML.slice(0, 3000));
    assert.equal(document.querySelector(".dcr-mo.open"), null, how + ": the dialog is closed");
    assert.match($("aaList").textContent, /your account can no longer open it/);
    assert.deepEqual([office.S.view, office.S.log, office.S.people, $("aaDetail").hidden, $("aaCompany").hidden], [null, null, [], true, true]);
    // an answer that was still on its way brings nothing back; an admin again: Refresh shows the page
    await tick(20);
    assert.ok(!/SECRET/.test(document.body.innerHTML));
    row.role = "admin";
    row.active = true;
    await office.reload();
    assert.ok(document.querySelectorAll("#aaList .aa-row").length > 3 && $("aaPick").hidden === false && $("aaCompany").hidden === false);
  }
  useClient(null);
});
