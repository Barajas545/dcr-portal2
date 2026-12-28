// The names of the people on a weak line (DCR Desktop 2 docs/PORTAL-PARITY.md §6.4 "Names hold nobody"): a request that breaks
// off is no answer yet; a page that hears of them takes them in, a paper waits for them; the forms say so under the list; a
// person's own name is known. And a project's name with an amount in it, on the pages that are not the project's. Over the
// demo database; made-up people, words and amounts only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { available, database, signIn, weak, door, place, $, $$, change, pick, modal, answer, until, settle, sleep, store, clock, browser } from "./pp1-page-kit.mjs";
const tab = await import("../site/js/pages/project-tasks.js");
const form = await import("../site/js/pages/task-form.js");
await import("../site/js/pages/task-edit.js");
const people = await import("../site/js/repo/people.js");
const tasksRepo = await import("../site/js/repo/tasks.js");
const { shownProject } = await import("../site/js/map/projects.js");
const { shownWords } = await import("../site/js/map/shown-words.js");
const { searchText } = await import("../site/js/pages/board-model.js");

const opts = { skip: !available };
const INSPECT = "Schedule the framing inspection";
const file = (f) => readFileSync(new URL("../site/js/" + f, import.meta.url), "utf8");
const says = (sel) => { const n = $(sel); return n && !n.hidden ? n.textContent.replace(/\s+/g, " ").trim() : ""; };
const options = (sel) => $(sel).querySelectorAll("option").map((n) => n.textContent);
const card = (w) => $$("#tkList .pt-row").find((n) => n.textContent.includes(w));
function clean() { clock.stop(); clock.short = null; weak.on = null; store.clear(); document.hidden = false; }
/** The requests for the names, one after the other: nth(n) -> what happens to that one. */
function names(nth) { let n = 0; weak.on = (what) => (what === "profiles" ? nth(++n) : undefined); return () => n; }

test("the first request breaks off: no list waits for the next one, and nobody hears “no” while more are coming", opts, async () => {
  const e = await database();
  clean();
  await signIn(e, "manager");
  clock.short = (ms) => (ms === people.WAIT_MS ? 150 : undefined);
  const asked = names((n) => (n === 1 ? "down" : undefined));
  let heard = 0;
  const deaf = people.onNames(() => { heard++; }), all = tasksRepo.people(), t0 = Date.now();
  const nameOf = await people.nameBook();
  assert.ok(Date.now() - t0 < 100, "the tap goes on at once");
  assert.equal(nameOf(e.rows.profiles.find((p) => p.role === "field").id), "");
  assert.ok((await all).length > 2, "whoever asked for the people has them from the second request");
  assert.deepEqual([asked(), heard], [2, 1]);
  assert.ok(nameOf(e.rows.profiles.find((p) => p.role === "field").id));
  deaf();
  clean();
});
test("… the connection is back: asked again at once; the database's own no is told at once", opts, async () => {
  const e = await database();
  clean();
  await signIn(e, "manager");
  let asked = names((n) => (n === 1 ? "down" : undefined));
  const all = tasksRepo.people();
  await settle();
  assert.equal(asked(), 1);
  browser("online");
  assert.ok((await all).length > 2);
  assert.equal(asked(), 2);
  people.clearPeople();
  asked = names(() => ({ code: "42501", message: "permission denied", status: 403 }));
  await assert.rejects(tasksRepo.people(), (x) => x.code === "42501");
  assert.equal(asked(), 1);
  // every one of them broke off, and somebody missed them: with the connection the page asks anew by itself
  people.clearPeople();
  clock.short = (ms) => (ms >= 2500 && ms < 60000 ? 5 : undefined);
  let heard = 0;
  const deaf = people.onNames(() => { heard++; });
  asked = names((n) => (n <= 5 ? "down" : undefined));
  await assert.rejects(tasksRepo.people());
  assert.deepEqual([asked(), heard], [5, 0]);
  browser("online");
  await until(() => heard === 1);
  assert.equal(asked(), 6);
  deaf();
  clean();
});
test("a page that does not hear of the names waits for them: a paper and the money lists are drawn once", opts, async () => {
  const e = await database();
  clean();
  await signIn(e, "manager");
  clock.short = (ms) => (ms === people.WAIT_MS ? 40 : undefined);
  const late = door(), who = e.rows.profiles.find((p) => p.role === "lead");
  names(() => ({ later: late.later }));
  let drawn = null;
  const list = people.listBook().then((f) => { drawn = f(who.id); });
  await sleep(120);
  assert.equal(drawn, null, "still waiting");
  late.open();
  await list;
  assert.equal(drawn, who.full_name);
  // the first request breaks off: the next one is waited for …
  people.clearPeople();
  let asked = names((n) => (n === 1 ? "down" : undefined));
  assert.equal((await people.listBook())(who.id), who.full_name);
  assert.equal(asked(), 2);
  // … and only that one: the line is bad, and the list is there without names
  people.clearPeople();
  clock.short = (ms) => (ms === people.WAIT_MS ? 20 : ms > people.WAIT_MS && ms <= people.ONE_MORE_MS ? 120 : undefined);
  asked = names((n) => (n === 1 ? "down" : "silent"));
  const t0 = Date.now();
  assert.equal((await people.listBook())(who.id), "");
  assert.ok(Date.now() - t0 < 1500, "not until the last request is given up");
  assert.ok(asked() >= 2);
  // one that hears of them does not
  people.clearPeople();
  names(() => "silent");
  const deaf = people.onNames(() => {});
  assert.equal((await people.listBook())(who.id), "");
  deaf();
  clean();
  // who hears, and who waits
  for (const f of ["project.js", "my-tasks.js", "tasks-map.js", "board.js", "logs.js"]) assert.match(file("pages/" + f), /\bonNames\(function/, f);
  for (const f of ["books.js", "books-home.js", "books-reports.js", "ledger.js", "pm.js", "submissions.js"]) { assert.match(file("repo/" + f), /\blistBook\(\)/, f); assert.ok(!/\bnameBook\b/.test(file("repo/" + f)), f); }
  assert.match(file("repo/journal.js").match(/export async function list[\s\S]*?\n}/)[0], /listBook\(\)/);
  for (const f of ["report-journal.js"]) assert.ok(!/\bonNames\b/.test(file("pages/" + f)), "a paper waits: " + f);
});

test("a page that was open before a publish holds the people.js it began with: the money tabs and Home's cards it fetches afterwards still open", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pp1-names-"));
  try {
    cpSync(fileURLToPath(new URL("../site/js/", import.meta.url)), join(dir, "js"), { recursive: true });
    writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    // what v12's people.js offers, and nothing more
    writeFileSync(join(dir, "js/repo/people.js"), "export function clearPeople() {}\nexport async function listPeople() { return new Map(); }\n" +
      "export async function nameBook() { return (id) => (id === 7 ? 'Sam Rivera' : ''); }\nexport async function firstName() { return ''; }\n");
    const get = (f) => import(pathToFileURL(join(dir, "js/repo", f)).href);
    for (const f of ["ledger.js", "books.js", "books-home.js", "submissions.js"]) assert.ok(Object.keys(await get(f)).length, f);
    assert.equal((await (await get("list-names.js")).listBook())(7), "Sam Rivera");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("… and the ledger.js it began with, when Expenses was opened in it: Payments shows the bills all the same", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "admin"), dir = mkdtempSync(join(tmpdir(), "pp1-ledger-"));
  try {
    cpSync(fileURLToPath(new URL("../site/js/", import.meta.url)), join(dir, "js"), { recursive: true });
    writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    // v12's ledger.js has no projectBills: projectPayments brings the bills and the invoices together
    const bill = { id: 71, vendor_name: "Test Vendor", invoice_number: "T-71", amount: 7101.01, payments: [] };
    writeFileSync(join(dir, "js/repo/ledger.js"), "export async function projectPayments(pid) { return { bills: pid === " + JSON.stringify(s.ctx.pid) + " ? [" + JSON.stringify(bill) + "] : [], invoices: [] }; }\n");
    const el = place();
    await (await import(pathToFileURL(join(dir, "js/pages/project-payments.js")).href)).render(s.ctx, el);
    await settle();
    assert.match(el.textContent, /Test Vendor/);
    assert.ok(!/reach the server|did not work/.test(el.textContent), el.textContent);
  } finally { rmSync(dir, { recursive: true, force: true }); clean(); }
});

/* ── the forms ─────────────────────────────────────────────────────── */
test("New task: a line under the list says that the others are still coming, that they did not come, and “Try again” brings them; the choice stays", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager");
  clock.short = (ms) => (ms === 2500 ? 20 : ms >= 5000 && ms < 60000 ? 60 : undefined);
  let works = false;
  names(() => (works ? undefined : "down"));
  place();
  form.openNewTask({ me: s.me, project: s.ctx.project });
  await until(() => says("#tkPeople"));
  assert.match(says("#tkPeople"), /^The signal is weak: the other people's names are still on their way\./);
  assert.equal($("#tkPeople button").hidden, true);
  assert.deepEqual(options("#tkAssign"), ["Choose who it is for…", s.me.name + " (you)", "Nobody yet (unassigned)"]);
  change("#tkAssign", "-");
  await until(() => /did not come/.test(says("#tkPeople")));
  assert.equal($("#tkPeople button").hidden, false);
  works = true;
  $("#tkPeople button").click();
  await until(() => options("#tkAssign").length > 3);
  assert.deepEqual([$("#tkAssign").value, says("#tkPeople")], ["-", ""]);
  $("#tkX").click();
  await until(() => modal() || !$("#tkOverlay"));
  if (modal()) answer("Throw it away");
  await until(() => !$("#tkOverlay"));
  clean();
});
test("… the names come by themselves while the form is open: they are in its list; who may only take a task has nothing to wait for", opts, async () => {
  const e = await database();
  clean();
  let s = await signIn(e, "manager");
  clock.short = (ms) => (ms === 2500 ? 10 : ms >= 5000 && ms < 60000 ? 10 : undefined);
  let works = false;
  names(() => (works ? undefined : "down"));
  place();
  form.openNewTask({ me: s.me, project: s.ctx.project });
  await until(() => /did not come/.test(says("#tkPeople")));
  works = true;
  browser("online");
  await until(() => options("#tkAssign").length > 3);
  assert.equal(says("#tkPeople"), "");
  $("#tkX").click();
  await until(() => !$("#tkOverlay"));
  s = await signIn(e, "field");
  const asked = names(() => "silent");
  form.openNewTask({ me: s.me, project: s.ctx.project });
  if ($("#tkOverlay")) {
    await settle();
    assert.ok(options("#tkAssign").some((o) => o === s.me.name + " (you)"));
    assert.deepEqual([asked(), says("#tkPeople")], [0, ""]);
    $("#tkX").click();
    await until(() => !$("#tkOverlay"));
  }
  clean();
});
test("the Change sheet: the line under “Assigned to”, the person's own name, and the people when they come", opts, async () => {
  const e = await database();
  clean();
  const s = await signIn(e, "manager");
  clock.short = (ms) => (ms > 2000 && ms <= 2500 ? 20 : ms >= 5000 && ms < 60000 ? 40 : undefined);
  let works = false;
  names(() => (works ? undefined : "down"));
  const t = e.rows.tasks.find((x) => x.title.includes(INSPECT));
  e.update({ uid: e.rows.profiles.find((p) => p.role === "admin").id }, "tasks", { assigned_to: s.me.id }, { filters: [{ col: "id", op: "eq", val: t.id }] });
  await tab.render(s.ctx, place());
  await settle();
  assert.match(card(INSPECT).querySelector(".pt-who").textContent, new RegExp("^" + s.me.name), "their own task says their name, not “Someone”");
  card(INSPECT).querySelector("[data-dots]").click();
  pick("Change the task");
  await until(() => $("#teTitle"));
  await until(() => says("#tePeople"));
  assert.ok(options("#teWho").includes(s.me.name + " (you)"), options("#teWho").join(" / "));
  assert.ok(!options("#teWho").some((o) => /Someone/.test(o)));
  await until(() => /did not come/.test(says("#tePeople")));
  change("#teWho", "");
  works = true;
  browser("online");
  await until(() => options("#teWho").length > 3);
  assert.deepEqual([$("#teWho").value, says("#tePeople")], ["", ""], "what was chosen stays");
  $('#pjSheet [data-act="close"]').click();
  await until(modal);
  answer("Don't save");
  await until(() => $("#pjSheet").hidden);
  clean();
});
test("somebody whose name has not come is “Someone”; only what the database wrote by itself has nobody", () => {
  for (const f of ["board.js", "logs.js", "project-journal.js", "project-tasks.js", "project-log.js"]) assert.match(file("pages/" + f), /createdBy \? "Someone"|"Someone"/, f);
});

/* ── a project's name with an amount in it ─────────────────────────── */
test("a project's words on the tasks map, the Board and Log History: without the amount for who sees no prices, whole for who does", opts, async () => {
  const p = { projectNumber: "A267", projectName: "Sandbox, deposit $7,501.01 paid", projectAddress: "0000 Test Way $7,502.01", projectCity: "Testville", projectClientName: "Sam Rivera $7,503.01", other: 1 };
  const no = shownProject(p, shownWords("project", false)), yes = shownProject(p, shownWords("project", true));
  assert.ok(!/7,50\d/.test(JSON.stringify(no)), JSON.stringify(no));
  assert.match(no.projectName, /^Sandbox, deposit \(amount hidden\) paid$/);
  assert.deepEqual([no.projectNumber, no.other], ["A267", 1]);
  assert.equal(yes.projectName, p.projectName);
  assert.ok(/7,501/.test(p.projectName), "the row itself is not changed: the map finds the place by it");
  // what is searched is what is shown
  const text = String(searchText(p, shownWords("project", false)));
  assert.ok(!/7,?50\d/.test(text) && /sandbox/i.test(text), text);
  assert.match(file("pages/tasks-map.js"), /groupByProject\(S\.records\)/);
  assert.match(file("pages/board.js"), /shownProject\(/);
  assert.match(file("pages/logs.js"), /shownProject\(/);
});

