// Whole pages in a small document, over the demo database (DCR Desktop 2 docs/PORTAL-PARITY.md §5.4, §6.4, §6.5): an amount
// that somebody typed into a project's own words is on no page that names projects, for who sees no prices; and a page with
// one box for many projects or items keeps each one's words, and says at whose box a tap ended. Made-up people and words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { available, database, signIn, openPage, here, asked, weak, door, store, clock, settle, sleep, until, type, $, $$ } from "./pp1-page-kit.mjs";

const opts = { skip: !available };
const PAGES = fileURLToPath(new URL("../site/js/pages/", import.meta.url));
const file = (n) => readFileSync(PAGES + n, "utf8");
test.afterEach(() => { clock.short = null; clock.stop(); weak.on = null; store.clear(); });

/* ── an amount in a project's own words ────────────────────────────────── */
const AMOUNT = /(?<!\.\d*)[1-9]2[,.]?345/;      // (not the middle of a made-up place, -120.823453)
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
/** The entry of the old portal (the made-up hours grow with the day of the week, so its number is another one every day). */
const oldEntry = (e) => e.rows.timesheets.find((t) => t.source === "import");
/** The sandbox project with an amount in every word of its own, and what the pages show of it: hours of today. */
async function priced() {
  const e = await database(), p = e.rows.projects.find((x) => x.id === 268);
  Object.assign(p, { name: "Garage $12,345 job", address: "0000 Test Way $22,345", city: "Sandbox $32,345", client_name: "Test Client $42,345", tags: ["deposit $52,345"] });
  e.rows.timesheets.filter((t) => t.employee_id === 4 && t.project_id === 268).pop().work_date = today();
  Object.assign(oldEntry(e), { work_date: today(), legacy_project_text: "Hillside barn $62,345 (old portal)" });
  return e;
}
/** Everything a page holds: its words and attributes, what stands in its boxes, its title and address, what it kept. */
const everything = () => [document.body.outerHTML, document.title, decodeURIComponent(here.url.href)].concat($$("input, textarea, select").map((n) => String(n.value)), Array.from(store.values())).join("\n");
const says = (re) => () => re.test(document.body.textContent + " " + $$("option").map((o) => o.getAttribute("value") || "").join(" "));
/** Every page that lists or names projects, and when it has. (The Material List goes to the yard and the crew: no amount on
    it, whoever prints it.) */
const LISTS = [
  ["board.html", "board.js", "", /Garage/], ["pm.html", "pm.js", "", /Garage/], ["pm.html", "pm.js", "?id=268", /Garage/], ["report-pm.html", "report-pm.js", "?id=268", /Garage/],
  ["search.html", "search.js", "?q=A267", /Garage/], ["capture.html", "capture.js", "?project=268", /Files will be saved to .*Garage/],
  ["timesheet.html", "timesheet.js", "", /Garage[^]*Hillside|Hillside[^]*Garage/], ["timesheet-mobile.html", "timesheet-mobile.js", "", /Garage/],
  ["timesheet-manager.html", "timesheet-manager.js", "", /Garage[^]*Hillside|Hillside[^]*Garage/], ["timesheet-batch.html", "timesheet-batch.js", "", /Garage/],
  ["report-timecard.html", "report-timecard.js", "?emp=4", /Garage/], ["report-estimate.html", "report-estimate.js", "?id=268", /Garage/], ["report-takeoff.html", "report-takeoff.js", "?id=268", /Garage/],
  ["report-journal.html", "report-journal.js", "?id=268", /Garage/], ["logs.html", "logs.js", "?project=268", /Garage/], ["tasks-map.html", "tasks-map.js", "", /Garage/],
  ["my-tasks.html", "my-tasks.js", "", /Garage/], ["marketing.html", "marketing.js", "", /Garage/],
];

test("an amount in a project's name, address, city, client or tag: on no page that names projects, in no title, no address and nothing kept on the device, for who sees no prices; whole for who does", opts, async () => {
  for (const [html, module, query, there] of LISTS) {
    for (const key of ["manager", "admin"]) {
      const s = await signIn(await priced(), key);
      store.clear();
      try { await openPage(html, module, query, s, says(there)); } catch (x) { throw new Error(html + " for the " + key + " never named the project: " + x.message + "\n" + document.body.textContent.replace(/\s+/g, " ").slice(0, 600)); }
      const all = everything(), at = AMOUNT.exec(all);
      if (key === "admin" && html !== "report-takeoff.html") assert.ok(at, html + ": who sees prices reads the words as they were typed");
      else assert.equal(at && all.slice(Math.max(0, at.index - 120), at.index + 40), null, html + query + ": hidden");
      clock.stop();
    }
  }
});

test("the Expenses paper for who sees money and no prices: the project's words without their amounts", opts, async () => {
  const e = await priced();
  Object.assign(e.rows.profiles.find((p) => p.role === "accountant"), { can_see_prices: false, can_see_financials: true });
  await openPage("report-expenses.html", "report-expenses.js", "?id=268", await signIn(e, "accountant"), () => /Garage/.test($("#rpSheet").textContent));
  assert.match($("#rpSheet").textContent, /A267 — Garage \(amount hidden\) job/);
  assert.doesNotMatch(everything(), /[1-4]2,345/);
  assert.match(document.title, /Garage \(amount hidden\) job/);
});

test("every page that reads the projects hides an amount in their words by the one helper, or hands them to a part that does", () => {
  const hands = { "project.js": "the parts of the project page ask for its words by name (ctx.words)", "my-tasks.js": "the New task form (task-form.js)",
    "search.js": "their numbers only (its hits: map/search.js)" };
  const reads = readdirSync(PAGES).filter((f) => /\b(loadProjects|getProject|loadMarketing)\(/.test(file(f)));
  assert.ok(reads.length >= 14, reads.join(" "));
  for (const f of reads) assert.ok(/shownProject\(|words\("project"\)/.test(file(f)) || hands[f], f + " reads projects: their own words may hold an amount (map/projects.js shownProject)");
  assert.match(file("task-form.js"), /shownWords\("project", seesPrices\(me\)\)/);
  assert.match(file("plans-library.js"), /projectTitle: mask\(r\.projectTitle\)/, "a title that was kept with a plan before");
});

test("the search of the Board and of the Progress chart's projects looks at the words as shown: a hidden amount, in a name or in a tag, finds nothing", opts, async () => {
  for (const key of ["manager", "admin"]) {
    const s = await signIn(await priced(), key), whole = key === "admin";
    await openPage("board.html", "board.js", "", s, says(/Garage/));
    const cards = async (q) => { type("#bdSearch", q); await sleep(300); return $$(".bd-card").filter((n) => n.getAttribute("data-id") === "268").length; };
    assert.equal(await cards("garage"), 1, "the Board: " + key);
    for (const q of ["12,345", "42,345", "52,345"]) assert.equal(await cards(q), whole ? 1 : 0, "the Board, " + key + ": " + q);
    await openPage("pm.html", "pm.js", "", s, says(/Garage/));
    const picks = (q) => { type("#pkSearch", q); return $$(".pk-card").filter((n) => /id=268\b/.test(n.getAttribute("href")) && n.style.display !== "none" && !n.hidden).length; };
    assert.equal(picks("garage"), 1, "the Progress chart: " + key);
    for (const q of ["12,345", "22,345"]) assert.equal(picks(q), whole ? 1 : 0, "the Progress chart, " + key + ": " + q);
  }
});

test("Site Photos: the jobs are kept on the phone as this person may see them; a list from before is written anew when the page opens", opts, async () => {
  const s = await signIn(await priced(), "field"), key = "dcr2CaptureJobs:" + s.me.id;
  await openPage("capture.html", "capture.js", "?project=268", s, says(/Files will be saved to .*Garage/));
  assert.match(store.get(key), /Garage \(amount hidden\) job/);
  // as it was kept before, and no signal
  const old = JSON.parse(store.get(key));
  const jobs = Array.isArray(old) ? old : old.jobs || old.list;
  Object.assign(jobs.find((p) => String(p.id) === "268"), { projectName: "Garage $12,345 job", projectAddress: "0000 Test Way $22,345" });
  store.set(key, JSON.stringify(old));
  weak.on = (what) => (what === "projects" ? "down" : undefined);
  await openPage("capture.html", "capture.js", "?project=268", s, says(/Garage/));
  assert.doesNotMatch(everything(), AMOUNT);
  assert.match(store.get(key), /Garage \(amount hidden\) job/);
});

test("the tasks map looks a place up by words this person may read: no hidden amount goes to the map's service or into the list of cities", opts, async () => {
  for (const [key, city, looks] of [["manager", "Sandbox", ["Sandbox, CA"]], ["manager", "Sandbox $32,345", []], ["admin", "Sandbox", ["0000 Test Way $22,345, Sandbox, CA"]]]) {
    const e = await priced();
    e.rows.projects.forEach((p) => { if (p.lat === null) Object.assign(p, { lat: 35.6, lng: -120.7 }); });
    Object.assign(e.rows.projects.find((p) => p.id === 268), { lat: null, lng: null, location_source: null, city });
    asked.length = 0;
    await openPage("tasks-map.html", "tasks-map.js", "", await signIn(e, key), says(/Garage/));
    await sleep(40);
    assert.deepEqual(asked.map((u) => new URL(u).searchParams.get("q")).filter((q) => /Test Way|Sandbox/.test(q)), looks, key + ", " + city);
    clock.stop();
  }
});

test("time sheets: an entry of the old portal keeps its own text through a save, though an amount in it is not shown", opts, async () => {
  const e = await priced(), s = await signIn(e, "manager"), row = () => oldEntry(e);
  await openPage("timesheet.html", "timesheet.js", "", s, says(/Hillside/));
  $$('.card-action[data-act="edit"]').find((b) => b.getAttribute("data-id") === String(row().id)).click();
  await settle();
  assert.equal($("#tsProject").value, "Hillside barn (amount hidden) (old portal)");
  $("#tsHours").value = "6";
  document._dispatch($("#tsForm"), { type: "submit" });
  await until(() => Number(row().hours) === 6);
  assert.deepEqual([row().legacy_project_text, row().project_id], ["Hillside barn $62,345 (old portal)", null]);
});

/* ── one box for many: whose words, and where a tap ended ──────────────── */
const count = (e, words) => e.rows.activity.filter((a) => String(a.text).endsWith(words)).length;
const toasts = () => $$(".dcr2-toast").map((n) => n.textContent).join(" | ");
const board = { A: "268", B: null };
async function onBoard(key) {
  const e = await database(), s = await signIn(e, key || "manager");
  await openPage("board.html", "board.js", "", s, () => $$(".bd-card").length > 1);
  board.B = $$(".bd-card").map((n) => n.getAttribute("data-id")).find((id) => id !== board.A);
  board.open = async (id) => { const c = $$(".bd-card").find((n) => n.getAttribute("data-id") === id); document._dispatch(c, { type: "keydown", key: " " }); await settle(); };
  board.b = e.rows.projects.find((p) => String(p.id) === board.B);
  return e;
}
const entryBox = () => [$("#bdAddLog").value, $("#bdAddLogGo").disabled, $("#bdPMsg").textContent];

test("the Board: a log entry's words stay with their project; it is saved while another one is open, and said with its name", opts, async () => {
  const e = await onBoard(), d = door();
  await board.open(board.A);
  type("#bdAddLog", "Beams came short");
  weak.on = (what, how) => (what === "activity" && how === "insert" ? { later: d.later } : undefined);
  $("#bdAddLogGo").click();
  await settle();
  assert.deepEqual(entryBox(), ["Beams came short", true, "Saving…"]);
  await board.open(board.B);
  assert.deepEqual(entryBox(), ["", false, ""], "the other project's own box, its button and its line");
  type("#bdAddLog", "Slab is dry");
  await board.open(board.A);
  assert.deepEqual(entryBox(), ["Beams came short", true, "Saving…"], "back at the first one: on its way, not a second time");
  $("#bdAddLogGo").click();
  await board.open(board.B);
  assert.equal($("#bdAddLog").value, "Slab is dry");
  d.open();
  await until(() => /Your log entry on A267 — .* is saved\./.test(toasts()));
  assert.deepEqual(entryBox(), ["Slab is dry", false, ""], "nothing in the open one is touched");
  assert.equal(count(e, "Beams came short"), 1);
  await board.open(board.A);
  assert.deepEqual(entryBox(), ["", false, ""]);
  weak.on = null;
  await board.open(board.B);
  $("#bdAddLogGo").click();
  await until(() => /Log entry saved/.test($("#bdPMsg").textContent));
  assert.deepEqual([$("#bdAddLog").value, count(e, "Slab is dry"), e.rows.activity.find((a) => a.text === "Slab is dry").project_id], ["", 1, board.b.id]);
});

test("the Board: it was not saved, and another project is open or none: said with the first one's name, and the words are in its box", opts, async () => {
  const e = await onBoard();
  for (const [text, then] of [["Beams came short", () => board.open(board.B)], ["Crane at seven", async () => { $("#bdPClose").click(); }]]) {
    const d = door();
    clock.short = (ms) => (ms === 20000 ? 40 : undefined);                          // (the look for it: nobody answers)
    document.querySelectorAll(".dcr2-toast").forEach((n) => n.remove());
    await board.open(board.A);
    type("#bdAddLog", text);
    weak.on = (what, how) => (what === "activity" ? (how === "insert" ? { first: d.later } : "down") : undefined);
    $("#bdAddLogGo").click();
    await settle();
    await then();
    d.open("never");
    await until(() => /Your log entry on A267 — .*It is still in its box there\./.test(toasts()));
    if ($("#bdPanel").classList.contains("open")) assert.equal($("#bdPMsg").textContent, "", "not in the open one");
    weak.on = clock.short = null;
    await board.open(board.A);
    assert.deepEqual(entryBox(), [text, false, ""]);
    assert.equal(count(e, text), 0);
    $("#bdAddLogGo").click();
    await until(() => count(e, text) === 1);
    await until(() => $("#bdAddLog").value === "");
  }
});

test("the Board: a status is changed in the panel and another project is opened meanwhile: said with the first one's name, not in the open panel", opts, async () => {
  const e = await onBoard(), d = door();
  document.querySelectorAll(".dcr2-toast").forEach((n) => n.remove());
  await board.open(board.A);
  $("#bdStatusSel").value = "sent";
  weak.on = (what, how) => (what === "projects" && how !== "select" ? { later: d.later } : undefined);
  $("#bdStatusGo").click();
  await settle();
  await board.open(board.B);
  d.open();
  await until(() => /A267 — .*: the status is Sent now\./.test(toasts()));
  assert.equal($("#bdPMsg").textContent, "");
  assert.equal(e.rows.projects.find((p) => p.id === 268).status, "sent");
});

test("the Progress chart: the drawer is closed and opened while a note is on its way; it is there once, and the box says how it ended", opts, async () => {
  const e = await database(), s = await signIn(e, "manager");
  await openPage("pm.html", "pm.js", "?id=268", s, () => $$('[data-pm^="lane:"]').length > 1);
  const lane = async () => { document._dispatch($('[data-pm^="lane:"]'), { type: "click" }); await settle(); };
  const box = () => [$("#pmNote").value, $("#pmNoteSave").disabled, $("#pmNoteMsg").textContent];
  const d = door();
  weak.on = (what, how) => (what === "activity" && how === "insert" ? { later: d.later } : undefined);
  await lane();
  type("#pmNote", "Rebar inspection passed");
  $("#pmNoteSave").click();
  await settle();
  assert.deepEqual(box(), ["Rebar inspection passed", true, "Saving…"]);
  $("#pmDrawerX").click();
  await lane();
  assert.deepEqual(box(), ["Rebar inspection passed", true, "Saving…"], "drawn anew: still on its way");
  $("#pmNoteSave").click();
  document._dispatch($("#pmNoteSave"), { type: "click" });
  await settle();
  d.open();
  await until(() => /Added to the project log/.test($("#pmNoteMsg").textContent));
  assert.deepEqual([box()[0], box()[1], count(e, "Rebar inspection passed")], ["", false, 1]);
});

test("a note that is on its way is never sent a second time, whichever box asks; who asks meanwhile gets the same answer", opts, async () => {
  const words = await import("../site/js/pages/kept-words.js"), e = await database(), s = await signIn(e, "manager"), d = door();
  weak.on = (what, how) => (what === "activity" && how === "insert" ? { later: d.later } : undefined);
  const both = [words.noteOnce(s.me, 268, "Trusses came"), words.noteOnce(s.me, 268, " Trusses came ")];
  await settle();
  d.open();
  const [a, b] = await Promise.all(both);
  assert.equal(a.row.id, b.row.id);
  assert.equal(count(e, "Trusses came"), 1);
  weak.on = null;
  await words.noteOnce(s.me, 268, "Trusses came");
  assert.equal(count(e, "Trusses came"), 2, "said again when the first one is there: a second one");
});
