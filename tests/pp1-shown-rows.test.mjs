// What a person may see on the project page's other parts, and which live changes concern them (DCR Desktop 2
// docs/PORTAL-PARITY.md §5.4, §6.2). The project's own words - its name, address, client, tags - stand in many places: an
// amount somebody typed into them is hidden in each from a person without “Sees prices”, in links and mail drafts too. A
// row deleted for good tells its number alone: every part knows its rows by it. Over the demo database; made-up words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { available, database, signIn, weak, door, place, $, $$, type, settle, sleep, store, until, PID } from "./pp1-page-kit.mjs";
import { shownWords } from "../site/js/map/shown-words.js";
const opts = { skip: !available };
const code = (rel) => readFileSync(new URL("../site/js/pages/" + rel, import.meta.url), "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const AMOUNT = /7,?50[1-9]|\$\s?\d/;
const PROJECT = { id: PID, internalIDNumber: "A267", projectName: "Sandbox $7,501.01", projectAddress: "0000 Test Way, deposit $7,502.01", projectCity: "Sampleton $7,503.01", projectState: "CA", projectZip: "93000",
  projectClientName: "Test Vendor ($7,504.01)", projectEmailAddress: "sam@example.com", projectPhoneNumber: "555 010 0199", checkTagNames: ["Framing", "Deposit $7,505.01"], folderName: "A267 $7,506.01" };
const decoded = (html) => html + "\n" + Array.from(html.matchAll(/href="([^"]*)"/g)).map((m) => decodeURIComponent(m[1].replace(/&amp;/g, "&"))).join("\n");

/* ── the project's own words ───────────────────────────────────────── */
test("E-mail: the client's lines and the three drafts, without an amount for who sees no prices, as typed for who does", opts, async () => {
  const mail = await import("../site/js/pages/project-mailing.js"), e = await database();
  for (const [key, sees] of [["lead", false], ["admin", true]]) {
    const s = await signIn(e, key), host = place();
    s.ctx.project = PROJECT;
    mail.render(s.ctx, host);
    const all = decoded(host.innerHTML);
    assert.equal(AMOUNT.test(all), sees, key);
    assert.equal(/\(amount hidden\)/.test(all), !sees, key);
    assert.match(all, /Hello Test Vendor/);
    assert.equal(PROJECT.projectName, "Sandbox $7,501.01", "the project itself is not changed");
  }
});
test("Overview: a tag with an amount, the Maps link, the folder; such a tag is not taken off by who can not read it", opts, async () => {
  const over = await import("../site/js/pages/project-overview.js"), e = await database();
  const s = await signIn(e, "manager"), host = place();
  Object.assign(s.ctx, { project: PROJECT, canWrite: true, mask: (t) => t });
  over.render(s.ctx, host);
  assert.ok(!AMOUNT.test(decoded(host.innerHTML)), decoded(host.innerHTML).match(AMOUNT));
  const tag = (words) => $$(".pj-tag").find((b) => b.textContent.startsWith(words));
  assert.deepEqual([tag("Deposit").textContent, tag("Deposit").disabled, tag("Deposit").getAttribute("aria-pressed"), tag("Framing").disabled], ["Deposit (amount hidden)", true, "true", false]);
  const t = await signIn(e, "admin");
  Object.assign(t.ctx, { project: PROJECT, canWrite: true });
  over.render(t.ctx, place());
  assert.deepEqual([tag("Deposit").textContent, tag("Deposit").disabled], ["Deposit $7,505.01", false]);
});
test("Overview: “Yours was …” shows what somebody typed as they typed it; the list of tags still hides the others' amounts", opts, async () => {
  const over = await import("../site/js/pages/project-overview.js"), repo = await import("../site/js/repo/projects.js"), e = await database();
  const other = e.rows.profiles.find((p) => p.role === "admin").id, theirs = (patch) => e.update({ uid: other }, "projects", patch, { filters: [{ col: "id", op: "eq", val: PID }] });
  theirs({ tags: ["Framing", "Deposit $7,505.01"], client_name: "Alex Kim" });
  const s = await signIn(e, "manager"), host = place();
  Object.assign(s.ctx, { project: await repo.getProject(PID), canWrite: true, setEditing: () => {}, setProject: () => {} });
  over.render(s.ctx, host);
  type("#ov_projectClientName", "Sam Rivera, owes $7,508.01");
  $$(".pj-tag").find((b) => b.textContent === "ADU").click();
  theirs({ client_name: "Riley Test", tags: ["Framing", "Deposit $7,505.01", "Rush"] });
  const box = (key) => $('[data-clash="' + key + '"]').textContent;
  await until(() => /Yours was/.test(box("projectClientName")) && /Yours was/.test(box("checkTagNames")), 6000);
  assert.match(box("projectClientName"), /Yours was “Sam Rivera, owes \$7,508\.01”/);
  assert.match(box("checkTagNames"), /Deposit \(amount hidden\)/);
  assert.ok(!AMOUNT.test(box("checkTagNames")));
});
test("Invoices: a bill's words and a payment's note, without an amount for “Sees money” without “Sees prices”", opts, async () => {
  const inv = await import("../site/js/pages/project-invoices.js"), e = await database();
  const iv = e.rows.invoices.find((r) => r.project_id === PID && !r.deleted_at && e.rows.client_payments.some((p) => p.invoice_id === r.id && !p.deleted_at)), pay = e.rows.client_payments.find((p) => p.invoice_id === iv.id && !p.deleted_at);
  Object.assign(iv, { description: "Second draw of $7,501.01" });
  Object.assign(pay, { reference: "with $7,502.01 held back", check_number: null });
  for (const sees of [false, true]) {
    const s = await signIn(e, "admin"), host = place();
    Object.assign(s.ctx, { prices: sees, words: (w) => shownWords(w, sees) });
    await inv.render(s.ctx, host);
    assert.equal(/7,501\.01|7,502\.01/.test(host.textContent), sees);
    assert.equal(/Second draw of \(amount hidden\)[\s\S]*with \(amount hidden\) held back/.test(host.textContent), !sees, host.textContent);
    assert.match(host.textContent, /\$[\d,]+\.\d\d/, "the money itself is theirs to see");
  }
});
test("the header's map and directions, the journal's facts, the day report, My Tasks: the same rule", () => {
  const head = code("project-head.js");
  assert.doesNotMatch(head, /mapsUrl\(p\)|directionsUrl\(p\)/);
  assert.equal((head.match(/(?:mapsUrl|directionsUrl)\(placeShown\(p\)\)/g) || []).length, 3);
  assert.match(code("project-journal.js"), /facts\.map\(ctx\.words\("journal"\)\)\.map\(esc\)/);
  const report = code("report-journal.js");
  assert.equal((report.match(/const p = shownProject\(\);/g) || []).length, 2);
  assert.doesNotMatch(report, /const p = state\.project|esc\(r\.journalWeather\)/);
  const mine = code("my-tasks.js");
  assert.equal((mine.match(/placeOf\(/g) || []).length, 1, "asked in one place, where the words are hidden");
});
test("New task: the project it is for, and the projects to choose from", opts, async () => {
  const form = await import("../site/js/pages/task-form.js"), e = await database();
  e.update({ uid: e.rows.profiles.find((p) => p.role === "admin").id }, "projects", { name: "Sandbox $7,501.01" }, { filters: [{ col: "id", op: "eq", val: PID }] });
  store.clear();
  const s = await signIn(e, "manager");
  place();
  form.openNewTask({ me: s.me, project: PROJECT });
  await until(() => $("#tkWhere"));
  assert.match($("#tkWhere").textContent, /A267 — Sandbox \(amount hidden\) · 0000 Test Way/);
  assert.ok(!AMOUNT.test($("#tkWhere").textContent));
  $("#tkX").click();
  await until(() => !$(".tk-overlay"));
  form.openNewTask({ me: s.me, projects: [PROJECT] });
  await until(() => $("#tkProjects"));
  assert.ok(!AMOUNT.test($("#tkProjects").innerHTML));
  $("#tkX").click();
  await until(() => !$(".tk-overlay"));
});

/* ── whose change it is ────────────────────────────────────────────── */
test("the page watches whole every table a row can be deleted from for good; a row marked as deleted still comes with its project", () => {
  const page = code("project.js"), body = page.slice(page.indexOf("function whole(live"));
  const whole = Array.from(body.matchAll(/whole\(live, "(\w+)"/g)).map((m) => m[1]).sort();
  assert.deepEqual(whole, ["activity", "client_payments", "costs", "estimate_item_flags", "invoice_lines", "payments", "takeoff_rows", "takeoffs", "task_notes", "tasks"]);
  for (const t of whole) assert.doesNotMatch(page, new RegExp('live\\.watch\\("' + t + '", f\\b'), t + ": a filter never hears a deletion");
});
test("a cost, a payment, an invoice's line, a takeoff: each part knows its own rows by their numbers, and says yes while it is reading", opts, async () => {
  const e = await database(), P = "../site/js/pages/";
  const [money, inv, take, est] = [await import(P + "project-money.js"), await import(P + "project-invoices.js"), await import(P + "project-takeoffs.js"), await import(P + "project-estimate.js")];
  const s = await signIn(e, "admin");
  const mine = (t) => e.rows[t].find((r) => r.project_id === PID && !r.deleted_at);
  // Money: costs and payments
  const host = place();
  s.ctx.part = "costs";
  await money.render(s.ctx, host);
  await money.show("costs");
  await until(() => !money.shows("costs", 999999), 3000);                           // (while it reads it says yes)
  const cost = mine("costs");
  assert.deepEqual([money.shows("costs", cost.id), money.shows("costs", 999999), money.shows("payments", cost.id + 500000)], [true, false, false]);
  // Invoices: by the invoice while the row still tells it, by its own number once it is deleted for good
  const iv = mine("invoices"), line = e.rows.invoice_lines.find((l) => l.invoice_id === iv.id), late = door();
  weak.on = (t) => (t === "invoices" ? late : undefined);
  const reading = inv.render(s.ctx, place());
  await settle();
  assert.equal(inv.shows("invoice_lines", 999999), true, "nobody knows yet");
  weak.on = null; late.open();
  await reading;
  assert.deepEqual([inv.shows("invoice_lines", line.id, { id: line.id }), inv.shows("invoice_lines", 999999, { id: 999999 }), inv.shows("invoice_lines", 999999, { invoice_id: iv.id }), inv.shows("client_payments", 999999, { invoice_id: 999999 })], [true, false, true, false]);
  // Takeoffs and the estimate's lines
  const to = mine("takeoffs"), tr = to && e.rows.takeoff_rows.find((r) => r.takeoff_id === to.id && !r.deleted_at), item = mine("estimate_items");
  await take.render(s.ctx, place());
  await sleep(40);
  assert.deepEqual([take.shows("takeoffs", to.id), take.shows("takeoffs", 999999), take.shows("takeoff_rows", 999999)], [true, false, false]);
  if (tr) assert.equal(take.shows("takeoff_rows", tr.id), true);
  await est.render(s.ctx, place());
  await sleep(40);
  assert.deepEqual([est.shows("estimate_item_flags", item.id), est.shows("estimate_item_flags", 999999)], [true, false]);
});
