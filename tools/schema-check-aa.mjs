/* DCR Portal 2 — the part of tools/schema-check.mjs about an ADMIN's assistant that reads the company's records (DCR
   Desktop 2 docs/ADMIN-ASSISTANT.md, cited AA; development only): repo/assistant.js over the REAL migration, as the
   pages call it. It waits, and says so, in front of a DCR Desktop 2 tree without that migration (assistant_look_log).
   What the office PC may do (agents_admin_*) is DCR Desktop 2's own check, and the whole way of a question, with DCR
   Agents 2 in the middle, is that repository's tools/e2e_admin_assistant.py; here it is what the two pages read and write:
   * settings.assistant_company_reads: off at first; an admin's versioned update; a moved row PT409; nobody else;
   * my_assistant: company {on}, looking and openedTwice for an admin, in the "unchanged" answer too; nobody else has any;
   * a company answer as the database stores it, through map/assistant.js: the table with its total and its links, the two
     cards to tap (the update written once by its client key, the note once), the name on an e-mail draft; all of it off
     the page with the switch, and back with it;
   * assistant_look_log(p_days): an admin's, with who turned the switch; every other role refused. */
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function run({ check, results, section, as, client, one, PEOPLE, ok, same, refused, catalog, SITE }) {
  if (!catalog.functions.assistant_look_log || !catalog.tables.settings.cols.assistant_company_reads) {
    results.push({ section, name: "assistant_look_log and settings.assistant_company_reads are not in DCR Desktop 2 yet: these checks wait for them", ok: true });
    return;
  }
  const site = (f) => import(pathToFileURL(path.join(SITE, "js", f)).href);
  const repo = await site("repo/assistant.js"), map = await site("map/assistant.js"), tasks = await site("repo/tasks.js");
  const PARTS = ["company", "looking", "openedTwice"];

  await check("the look-up log's name and parameter; the page's shapes for an admin, the switch off", async () => {
    same(catalog.functions.assistant_look_log.map((f) => f.args.map((a) => a.name)), [["p_days"]], "assistant_look_log(p_days)");
    await as("admin");
    await repo.officeSet(PEOPLE.admin.id, true, true);
    await repo.officeSet(PEOPLE.field.id, true, true);
    const sw = await repo.companySwitch();
    same([sw.on, sw.ready], [false, true], "off until an admin turns it on");
    const d = await repo.page({});
    same(d.company, { on: false }, "my_assistant says the switch");
    const u = await repo.page({ rev: d.rev });
    ok(u.unchanged, "unchanged");
    same(u.company, { on: false }, "and in the unchanged answer");
  });

  await check("the switch: an admin's versioned update, a moved row is not overwritten, nobody else turns it", async () => {
    for (const k of ["manager2", "accountant", "field"]) {
      await as(k);
      await refused(async () => { const r = await repo.setCompanySwitch(true, 1); if (r.on) throw new Error("it was allowed"); }, "", k);
    }
    await as("admin");
    const before = await repo.companySwitch();
    ok(!before.on, "nobody else turned it on");
    const on = await repo.setCompanySwitch(true, before.version);
    same([on.on, Number(on.version) > Number(before.version)], [true, true], "on, a new version");
    await refused(() => repo.setCompanySwitch(false, before.version), "PT409", "the row that was read has moved");
    const d = await repo.page({});
    same([map.companyOn(d), map.lookingOf(d.looking), map.twiceIds(d.openedTwice)], [true, null, []], "on, nothing looked up yet");
  });

  // the office PC's side of a question (DCR Agents 2 2.5.0), as the agents account
  const KEY = "k".repeat(64);
  const pc = async (fn, args) => {
    client.as(PEOPLE.agents.id);
    const r = await client.rpc(fn, args);
    if (r.error) throw Object.assign(new Error(r.error.message), r.error);
    return r.data;
  };

  await check("a company answer: what is being looked up while it waits; then the table, the cards and the e-mail as the page draws them", async () => {
    await as("admin");
    const task = await one("select id, title from public.tasks where status <> 'done' and title is not null order by id limit 1");
    const said = await repo.say("How many hours last week, and tell them the lumber comes Friday", "aa-check-1");
    const q = said.message.id;
    const opened = await pc("agents_admin_question", { p_question: q, p_key: KEY });
    same([opened.ok, opened.text, opened.left], [true, "How many hours last week, and tell them the lumber comes Friday", 24], "opened, in its own words");
    const look = await pc("agents_admin_look", { p_question: q, p_key: KEY, p_sql: "select task_id, title from tasks order by task_id", p_why: "The tasks" });
    ok(look.ok && look.rows.length, "a look-up: " + JSON.stringify(look).slice(0, 200));
    await pc("agents_admin_look", { p_question: q, p_key: KEY, p_sql: "delete from tasks", p_why: "No look-up" });
    await as("admin");
    const before = await repo.page({});
    same([map.lookingOf(before.looking), map.twiceIds(before.openedTwice)], [{ n: 1, why: "The tasks" }, []], "one look-up (a query that is not allowed is none)");
    const u = await repo.page({ rev: before.rev });
    same([!!u.unchanged, map.lookingOf(u.looking)], [true, { n: 1, why: "The tasks" }], "in the unchanged answer too");
    const other = await pc("agents_admin_question", { p_question: q, p_key: "x".repeat(64) });
    same([other.ok, other.code], [false, "not_yours"], "another key");
    const card = { type: "table", title: "Hours by person", columns: [{ label: "Who", kind: "text" }, { label: "Hours", kind: "hours" }, { label: "Cost", kind: "money" }],
      rows: Array.from({ length: 60 }, (_, i) => ({ cells: ["Person <b>" + i, 7.5, "1234.5"], open: { kind: "task", id: String(task.id) } })), count: 143, more: false, total: [null, "1072.5", "176533.50"], empty: [null, null, 2] };
    const done = await pc("agents_admin_answer", { p_body: { employee: PEOPLE.admin.name, replyTo: q, key: KEY, text: "1,072.5 hours.",
      cards: [card, { type: "task_update", taskId: String(task.id), name: task.title, job: "A000T1 Test House", text: "The lumber comes Friday.", numbers: ["12"] },
        { type: "remember", text: "The crew wants the hours on Mondays." }, { type: "email", to: "sam.rivera@example.com", toName: "Sam Rivera", subject: "Hours", body: "Hi Sam" }], items: [] } });
    ok(done.ok && !("droppedCards" in done), "written, no card left out: " + JSON.stringify(done));
    const again = await pc("agents_admin_answer", { p_body: { employee: PEOPLE.admin.name, replyTo: q, key: KEY, text: "Twice.", cards: [], items: [] } });
    same([again.ok, again.already, again.messageId, again.status], [true, true, done.messageId, "answered"], "sent again after a lost reply");
    await as("admin");
    const d = await repo.page({});
    same([map.lookingOf(d.looking), map.twiceIds(d.openedTwice)], [null, [q]], "answered; the second key is said");
    const m = map.shownChat(d.chat, map.companyOn(d)).chat.find((x) => x.id === done.messageId);
    ok(m && m.company === true && m.text === "1,072.5 hours.", "the answer, marked");
    const t = map.tableCard(m.cards[0]);
    same([t.rows.length, t.count, t.more, t.total, t.columns.map((c) => c.kind)], [60, 143, false, [null, "1072.5", "176533.50"], ["text", "hours", "money"]], "the table");
    same(t.empty, [0, 0, 2], "how many rows have no figure");
    same([t.rows[0].href, map.cellText(t.rows[0].cells[1], "hours", "en"), map.cellText(t.total[2], "money", "en")], ["my-tasks.html?task=" + task.id, "7.5", "$176,533.50"], "its links and figures");
    const up = map.tapCard(m.cards[1]), keep = map.tapCard(m.cards[2]);
    same([up.taskId, up.name, up.job, up.text, up.numbers], [String(task.id), map.plainLine(task.title), "A000T1 Test House", "The lumber comes Friday.", ["12"]], "the update to tap");
    same([keep.type, keep.text], ["remember", "The crew wants the hours on Mondays."], "the note to tap");
    same([m.cards[3].to, m.cards[3].toName], ["sam.rivera@example.com", "Sam Rivera"], "whose address it is");

    // the taps: the update once by its client key, whoever sends it again; "Done" is read back; the note once by its words
    const key = map.updateKey(m.id, 1);
    same([...(await tasks.keysWritten([{ taskId: up.taskId, key }]))], [], "nothing before the tap");
    await tasks.addNote({ id: up.taskId }, up.text, key);
    await tasks.addNote({ id: up.taskId }, up.text, key);
    same([...(await tasks.keysWritten([{ taskId: up.taskId, key }]))], [key], "Done, read back");
    same(Number((await one("select count(*) as n from public.task_notes where source_key = $1 and created_by = $2", ["portal:" + key, PEOPLE.admin.id])).n), 1, "one update, the admin's own");
    await repo.op("memory.add", { text: keep.text });
    await repo.op("memory.add", { text: keep.text });
    same((await repo.page({})).memory.filter((n) => n.text === keep.text).map((n) => n.company), [true], "one note, marked: its words are the records'");
  });

  await check("the page shows the company answer only while the switch is on (shownChat; the database goes on sending it to its admin); the log and the office's view of it", async () => {
    const holds = async () => { const d = await repo.page({}); return /1,072\.5 hours/.test(JSON.stringify(map.shownChat(d.chat, map.companyOn(d)).chat)); };
    await as("admin");
    ok(await holds(), "there");
    const sw = await repo.companySwitch();
    const off = await repo.setCompanySwitch(false, sw.version);
    ok(!(await holds()), "the switch off");
    await repo.setCompanySwitch(true, off.version);
    ok(await holds(), "on again");
    const log = map.lookLog(await repo.lookLog(7));
    const mine = log.find((x) => x.kind === "question");
    same([mine.name, mine.looks, mine.refused, !!mine.answered, mine.openedTwice, mine.lists, mine.steps.map((s) => [s.why, s.refused])],
      [PEOPLE.admin.name, 2, 1, true, true, ["tasks"], [["The tasks", ""], ["No look-up", "words"]]], "one's own question, with why and what");
    const view = await repo.officeView(PEOPLE.admin.id);
    same((view.chat || []).filter((x) => x.company).map((x) => (x.cards || []).map((c) => c.type)), [["table", "task_update", "remember", "email"]], "the office's view of this chat");
    same(map.shownChat(view.chat, false).hidden, 1, "which that page drops too while the switch is off");
  });

  await check("a list the question itself ended (the two largest) and one that was cut: the card says which", async () => {
    await as("admin");
    const said = await repo.say("The two largest", "aa-check-2");
    const q = said.message.id;
    await pc("agents_admin_question", { p_question: q, p_key: KEY });
    const card = (x) => Object.assign({ type: "table", title: "Largest", columns: [{ label: "Who", kind: "text" }], rows: [{ cells: ["a"] }, { cells: ["b"] }], count: 2 }, x);
    const done = await pc("agents_admin_answer", { p_body: { employee: PEOPLE.admin.name, replyTo: q, key: KEY, text: "These two.", cards: [card({ more: true, limit: true }), card({ more: true })], items: [] } });
    await as("admin");
    const m = (await repo.page({})).chat.find((x) => x.id === done.messageId);
    same(m.cards.map((c) => { const t = map.tableCard(c); return [t.more, t.limit]; }), [[true, true], [true, false]], "more, limit");
  });

  await check("everybody else's page has none of the three; the log is an admin's, with who turned the switch", async () => {
    await as("field");
    const f = await repo.page({});
    ok(f.enabled && !PARTS.some((k) => k in f), "a field person's answer is today's");
    const u = await repo.page({ rev: f.rev });
    ok(u.unchanged && !PARTS.some((k) => k in u), "the unchanged one too");
    for (const k of ["manager", "manager2", "accountant", "lead", "field", "viewer", "agents"]) {
      client.as(PEOPLE[k].id);
      await refused(() => repo.lookLog(7), "42501", k + ": the log");
    }
    await as("admin");
    const raw = await repo.lookLog(7);
    ok(Array.isArray(raw.questions) && Array.isArray(raw.switches), "questions and switches");
    const log = map.lookLog(raw);
    ok(log.some((x) => x.kind === "switch" && x.on && x.name === PEOPLE.admin.name && x.at), "who turned it on, and when");
    // as it was, for the checks that follow
    const sw = await repo.companySwitch();
    await repo.setCompanySwitch(false, sw.version);
    same((await repo.page({})).company, { on: false }, "off again");
    await repo.officeSet(PEOPLE.admin.id, false);
    await repo.officeSet(PEOPLE.field.id, false);
  });
}
