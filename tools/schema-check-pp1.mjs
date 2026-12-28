/* DCR Portal 2 — tools/schema-check.mjs's section for the project page's shell (development only; DCR Desktop 2
   docs/PORTAL-PARITY.md §5.1, §11.1 PP1a): who may do what, as the page believes it (site/js/map/rights.js), against
   what the database answers - app.can_edit, app.can_prices, app.can_financials, app.can_upload_onedrive - for the same
   14 made-up people, every area, plus the agents' own account. Where one word covers several rules (own_tasks) the real
   requests are sent: change, hand over, delete. For Open tasks and Activity (PP1c) every kind of task and note is tried by
   every one of them - change, tick, give to oneself, to nobody, to another, delete; tick a note, make it a to-do - and the
   page must offer exactly what went through. And the tab row each of them gets. Nothing is changed for the other
   sections: these people exist for this one only. Made-up data only. */
import path from "node:path";
import { pathToFileURL } from "node:url";

// [role, switches]: the 14 of §5.1
const FOURTEEN = [
  ["admin", {}],
  ["manager", {}], ["manager", { can_estimate: true }], ["manager", { can_see_prices: true }], ["manager", { can_see_financials: true }],
  ["manager", { can_estimate: true, can_see_prices: true, can_see_financials: true, can_upload_onedrive: true }],
  ["accountant", {}], ["accountant", { can_see_prices: true }], ["accountant", { can_see_financials: true }],
  ["lead", {}], ["lead", { can_see_prices: true }],
  ["field", { can_upload_onedrive: true }],
  ["viewer", {}],
  ["lead", { active: false }],
];
const SWITCHES = ["can_see_prices", "can_see_financials", "can_estimate", "can_upload_onedrive"];

/** h: {check, as, client, sql, one, SITE, PEOPLE, ok, same, catalog} */
export async function run(h) {
  const { check, as, client, sql, one, PEOPLE, ok, same } = h;
  const site = (p) => import(pathToFileURL(path.join(h.SITE, "js", p)).href);
  const R = await site("map/rights.js");
  const T = await site("map/project-tabs.js");
  const people = [];
  const said = (p) => p.role + (SWITCHES.filter((s) => p[s]).map((s) => " " + s.replace(/^can_/, "")).join("")) + (p.active ? "" : " (turned off)");

  async function be(id) {
    await sql("reset role");
    await sql("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: id, role: "authenticated" })]);
    await sql("set role authenticated");
  }
  const nobody = async () => { await sql("reset role"); await sql("select set_config('request.jwt.claims', '', false)"); };

  await check("set-up (made-up): 14 people - every role, every switch that changes what a role may do, one turned off", async () => {
    await sql("reset role");
    for (let i = 0; i < FOURTEEN.length; i += 1) {
      const [role, more] = FOURTEEN[i];
      people.push(Object.assign({ id: "c3000000-0000-4000-8000-0000000000" + String(i + 1).padStart(2, "0"), role, active: true }, more));
      await sql("insert into auth.users (id, email) values ($1, $2)", [people[i].id, "pp1-" + (i + 1) + "@schema-check.test"]);
    }
    await be(PEOPLE.admin.id);
    for (const [i, p] of people.entries()) {
      await sql(`insert into public.profiles (id, full_name, email, role, active, can_see_prices, can_see_financials, can_estimate, can_upload_onedrive)
                 values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [p.id, "Person " + (i + 1), "pp1-" + (i + 1) + "@schema-check.test", p.role, p.active, !!p.can_see_prices, !!p.can_see_financials, !!p.can_estimate, !!p.can_upload_onedrive]);
    }
    await nobody();
    same(people.length, 14, "people");
  });

  // the person as the page holds them: read back through the page's own select, never the list above
  const meOf = async (p) => one("select id::text as id, role, active, can_see_prices, can_see_financials, can_estimate, can_upload_onedrive from public.profiles where id = $1", [p.id]);

  try {
    await check("rights.js can(area) says what app.can_edit(area) says: 14 people x " + R.AREAS.length + " areas, and the agents' own account", async () => {
      const wrong = [];
      let asked = 0;
      for (const p of people.concat([{ id: PEOPLE.agents.id, role: "agents", active: true }])) {
        await nobody();
        const me = await meOf(p);
        await be(p.id);
        for (const area of R.AREAS) {
          const real = (await one("select app.can_edit($1) as yes", [area])).yes;
          asked += 1;
          if (real !== R.can(me, area)) wrong.push(said(p) + ", " + area + ": the database " + real + ", the page " + R.can(me, area));
        }
      }
      same(wrong, [], "differences");
      same(asked, 15 * R.AREAS.length, "asked");
    });

    await check("prices, money, OneDrive uploads: app.can_prices, app.can_financials, app.can_upload_onedrive say what the page says; a turned-off account has none", async () => {
      const wrong = [];
      for (const p of people) {
        await nobody();
        const me = await meOf(p);
        await be(p.id);
        const real = await one("select app.can_prices() as prices, app.can_financials() as money, app.can_upload_onedrive() as upload");
        const page = { prices: R.reads(me, "prices"), money: R.seesMoney(me), upload: R.can(me, "onedrive_upload") };
        for (const k of Object.keys(page)) if (real[k] !== page[k]) wrong.push(said(p) + ", " + k + ": the database " + real[k] + ", the page " + page[k]);
      }
      same(wrong, [], "differences");
    });

    await check("the tab row: Money and Invoices for those whose costs and invoices the database reads out, for nobody else", async () => {
      const wrong = [];
      for (const p of people.filter((x) => x.active)) {
        await nobody();
        const me = await meOf(p);
        await be(p.id);
        const money = (await one("select app.can_financials() as yes")).yes;
        const row = T.tabRow({ money: R.seesMoney(me), prices: R.seesPrices(me), facts: R.reads(me, "facts") }).map((t) => t.title);
        if (row.includes("Money") !== money || row.includes("Invoices") !== money) wrong.push(said(p) + ": " + row.join(", "));
      }
      same(wrong, [], "differences");
    });

    await check("own_tasks, by the real requests: a field hand and an accountant change and finish their own, cannot hand one over, cannot delete one they were given; a lead may do all of it; a view-only person none", async () => {
      await as("admin");
      const made = await client.rpc("create_project", { fields: { name: "Rights Check Job", city: "Templeton" } });
      ok(!made.error, "create_project: " + JSON.stringify(made.error));
      const pid = (Array.isArray(made.data) ? made.data[0] : made.data).id;
      const who = { accountant: people[6], lead: people[9], field: people[11], viewer: people[12] };
      const got = {};
      for (const [k, p] of Object.entries(who)) {
        client.as(PEOPLE.admin.id);
        const given = (await client.from("tasks").insert({ project_id: pid, title: "Given to " + k, assigned_to: p.id }).select("*")).data[0];
        client.as(p.id);
        const n = async (q) => { const r = await q; return r.error ? "refused" : (r.data || []).length; };
        const own = await client.from("tasks").insert({ project_id: pid, title: "Made by " + k, assigned_to: p.id }).select("*");
        got[k] = {
          read: await n(client.from("tasks").select("id").eq("id", given.id)),
          make: own.error ? "refused" : own.data.length,
          make_for_another: await n(client.from("tasks").insert({ project_id: pid, title: "For another", assigned_to: PEOPLE.lead.id }).select("id")),
          change_given: await n(client.from("tasks").update({ title: "Given, changed" }).eq("id", given.id).select("id")),
          hand_over: await n(client.from("tasks").update({ assigned_to: PEOPLE.lead.id }).eq("id", given.id).select("id")),
          delete_given: await n(client.from("tasks").delete().eq("id", given.id).select("id")),
          delete_own: own.error ? "none" : await n(client.from("tasks").delete().eq("id", own.data[0].id).select("id")),
        };
      }
      const OWN = { read: 1, make: 1, make_for_another: "refused", change_given: 1, hand_over: "refused", delete_given: 0, delete_own: 1 };
      same(got.field, OWN, "field");
      same(got.accountant, OWN, "accountant");
      same(got.lead, { read: 1, make: 1, make_for_another: 1, change_given: 1, hand_over: 1, delete_given: 1, delete_own: 1 }, "lead");
      same(got.viewer, { read: 1, make: "refused", make_for_another: "refused", change_given: 0, hand_over: 0, delete_given: 0, delete_own: "none" }, "view-only");
    });

    /* PP1c: what the page offers on a row is what the database takes. Every request is sent in a transaction that is
       taken back, so each one finds the rows as they were made. */
    const X = await site("map/tasks.js"), E = await site("map/task-edit.js");
    const attempt = async (p, text, values) => {
      await nobody();
      await sql("begin");
      try {
        await be(p.id);
        const r = await sql(text, values);
        return (r.rows || r).length > 0;
      } catch (e) {
        if (!["42501", "PT404"].includes(e.code)) throw e;
        return false;
      } finally { await sql("rollback"); await nobody(); }
    };
    const office = people[5], other = people[9];
    let pid = null;

    await check("Open tasks: Change, the tick, Hand over (to oneself, to nobody, to another) and Delete are offered exactly to those whose request goes through: 14 people x 5 kinds of task x 6 requests", async () => {
      await as("admin");
      const job = await client.rpc("create_project", { fields: { name: "Open Tasks Check Job", city: "Templeton" } });
      ok(!job.error, "create_project: " + JSON.stringify(job.error));
      pid = (Array.isArray(job.data) ? job.data[0] : job.data).id;
      await nobody();
      const wrong = [], went = {};
      let asked = 0;
      for (const p of people) {
        const me = await meOf(p);
        const third = p.id === other.id ? people[1] : other;
        const kinds = [["given to them by the office", p.id, office.id], ["made by them, theirs", p.id, p.id], ["made by them, no name", null, p.id], ["made by them, another's now", third.id, p.id],
          ["the office's, another's", third.id, office.id === p.id ? people[0].id : office.id]];
        for (const [kind, to, by] of kinds) {
          const row = await one("insert into public.tasks (project_id, title, assigned_to, created_by) values ($1, $2, $3, $4) returning *", [pid, "Rights: " + kind, to, by]);
          await sql("update public.tasks set created_by = $2 where id = $1 and created_by is distinct from $2", [row.id, by]);
          const now = await one("select * from public.tasks where id = $1", [row.id]);
          same([now.assigned_to, now.created_by], [to, by], "the made-up row");
          const t = X.toTask(now, { me: p.id }), boxes = E.boxesOf(now), edit = X.canEditTask(me, t);
          // (what the Change sheet and "Hand over" let through: its rules over the boxes as they would be sent)
          const page = (who) => edit && E.problemOf(Object.assign({}, boxes, { assigned_to: who || "" }), me, now) === null && ((r) => r.any || (who ? who === p.id : r.nobody))(E.assignRule(me, now));
          const set = "update public.tasks set assigned_to = $2 where id = $1 returning id";
          const both = {
            "change its words": [X.canChange(me, t), await attempt(p, "update public.tasks set title = title || '.' where id = $1 returning id", [now.id])],
            "tick it": [X.canChange(me, t), await attempt(p, "select * from public.complete_task($1, $2, null)", [now.id, now.version])],
            "take it": [page(p.id), await attempt(p, set, [now.id, p.id])],
            "leave it without a name": [page(null), await attempt(p, set, [now.id, null])],
            "give it to another": [page(people[0].id), await attempt(p, set, [now.id, people[0].id])],
            "delete it": [X.canDeleteTask(me, t), await attempt(p, "delete from public.tasks where id = $1 returning id", [now.id])],
          };
          for (const [what, [says, does]] of Object.entries(both)) { asked += 1; went[what] = (went[what] || 0) + (does ? 1 : 0); if (says !== does) wrong.push(said(p) + ", " + kind + ", " + what + ": the database " + does + ", the page " + says); }
          await sql("delete from public.tasks where id = $1", [now.id]);
        }
      }
      same(wrong, [], "differences");
      same(asked, 14 * 5 * 6, "asked");
      // (some of each went through and some did not: a request that always fails would agree with a page that hides all)
      ok(Object.values(went).every((n) => n > 0 && n < 14 * 5), "went through: " + JSON.stringify(went));
    });

    await check("Activity: writing, ticking a note off and “Make it a to-do” are offered exactly to those whose request goes through; the usual steps are read by every active person", async () => {
      const wrong = [];
      for (const p of people) {
        const me = await meOf(p), log = R.can(me, "activity");
        for (const [whose, by] of [["their own", p.id], ["another's", p.id === other.id ? office.id : other.id]]) {
          const n = await one("insert into public.activity (project_id, kind, text, created_by) values ($1, 'note', $2, $3) returning *", [pid, "Rights note", by]);
          await sql("update public.activity set created_by = $2 where id = $1 and created_by is distinct from $2", [n.id, by]);
          const now = await one("select * from public.activity where id = $1", [n.id]);
          same(now.created_by, by, "the made-up note");
          const mine = by === p.id || me.role === "admin";
          const both = {
            write: [log, await attempt(p, "insert into public.activity (project_id, kind, text) values ($1, 'note', 'x') returning id", [pid])],
            tick: [log, await attempt(p, "select * from public.set_note_done($1, $2, true)", [n.id, now.version])],
            "to-do": [log && mine, await attempt(p, "update public.activity set todo = true where id = $1 returning id", [n.id])],
          };
          for (const [what, [says, does]] of Object.entries(both)) if (says !== does) wrong.push(said(p) + ", " + whose + ", " + what + ": the database " + does + ", the page " + says);
          await sql("delete from public.activity where id = $1", [n.id]);
        }
        const steps = await attempt(p, "select note_steps from public.settings where cardinality(note_steps) > 0");
        if (steps !== (p.active !== false)) wrong.push(said(p) + ", the usual steps: " + steps);
      }
      same(wrong, [], "differences");
    });
  } finally {
    await nobody();
    client.as(null);
  }
}
