#!/usr/bin/env node
/* DCR Portal 2 — the end-to-end walk of an ADMIN's assistant that reads the company's records, in the DEMO
   (development only; DCR Desktop 2 docs/ADMIN-ASSISTANT.md).

     node tools/e2e-aa.mjs [--out <dir>] [--chrome <path>] [--shots all|none]

   Starts tools/devserve.mjs on a free 127.0.0.1 port (the in-browser stand-in database and its made-up DCR server,
   tools/fake/p6.js and pc-demo.js; nothing goes to Supabase or to Claude) and drives a local Chrome or Edge headless:

   - admin, Assistants (PC and phone): the switch is off, with its note; asked about first; on, with its line in the
     look-up log; a settings row somebody else moved is not overwritten;
   - admin, My Assistant on the phone (390 px): the words of an admin; a question shows what is being looked up, then
     the answer with its table: the first column stays while the others scroll, the page itself never scrolls
     sideways, 60 of all rows with the total of all; a tap on a row opens its page; a task update tapped twice is one
     update and says Done after a reload; a note to keep; an e-mail draft with whose address it is; a hostile answer
     is only text; a question opened twice is said, there and in the log; Spanish; then the same chat on the PC;
     sixty rows of six columns on a phone (375 px) and on the PC: the headings, the total and the first column stay in
     sight in the middle of the list, and a column of words is not squeezed;
   - the switch turned off: the company's answers leave the open page when it is looked at again, and come back;
   - a field person's page: today's words and an ordinary answer;
   - no Content-Security-Policy violation and no console error on any page.
   Screenshots (--shots all): aa_<page>_<light|dark>_<desktop|phone>.png into --out.
   Prints a JSON summary; exit code 1 when a check failed. */
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startServer } from "./devserve.mjs";
import { launch, newPage, sleep } from "./cdp.mjs";

const args = process.argv.slice(2);
const arg = (name, dflt) => { const i = args.indexOf(name); return i === -1 ? dflt : args[i + 1]; };
const OUT = resolve(arg("--out", join(tmpdir(), "dcr2-e2e-aa")));
const SHOTS = arg("--shots", "all");
const J = JSON.stringify;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const server = startServer(0);
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const { cdp, proc } = await launch(arg("--chrome"));
  const results = [];
  const shots = [];
  const pages = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok: !!ok, detail: detail === undefined ? "" : detail });
    process.stderr.write((ok ? "  ok   " : "  FAIL ") + name + (ok ? "" : " :: " + String(detail).slice(0, 400)) + "\n");
  };
  const attempt = async (name, page, fn) => {
    try { await fn(); } catch (e) {
      let where = "";
      try { where = " @ " + await page.eval("location.href + ' :: ' + (document.body ? document.body.innerText.replace(/\\s+/g, ' ').slice(-700) : '')"); }
      catch (x) { where = " @ (page not answering: " + x.message + ")"; }
      check(name, false, String((e && e.message) || e).slice(0, 400) + where);
    }
  };
  const TOPBAR = "!!document.querySelector('.dcr2-topbar .p2-badge')";
  let visit = 0;
  async function open(p, path, marker, ms) {
    // (the same address with its #panel again would not load the page again)
    await p.goto(base + path.replace(/(\?[^#]*)?(#|$)/, (all, q, end) => (q ? q + "&" : "?") + "visit=" + (++visit) + end), 150);
    const here = "(location.pathname).indexOf(" + J(path.split("?")[0].split("#")[0]) + ") === 0";
    await p.until(here + " && " + TOPBAR + (marker ? " && (" + marker + ")" : ""), ms || 15000);
  }
  async function signIn(p, key, next) {
    await p.goto(base + "/index.html" + (next ? "?next=" + encodeURIComponent(next) : ""), 150);
    await p.until("!!document.getElementById('loginForm') && !!window.DCR2Demo && !document.getElementById('loginFields').disabled", 8000);
    await p.eval("document.getElementById('email').value=" + J(key + "@demo.test") + ";document.getElementById('password').value='demo-password-1';" +
      "document.getElementById('remember').checked=false;document.getElementById('loginForm').requestSubmit();true");
    await p.until("!/index\\.html/.test(location.pathname) && " + TOPBAR, 10000);
  }
  const db = (p, expr) => p.eval("(() => { const R = DCR2Demo.engine.rows; return " + expr + "; })()");
  const text = (p, sel) => p.eval("(() => { const n = document.querySelector(" + J(sel) + "); return n ? n.innerText : ''; })()");
  const modalOk = (p) => p.eval("(() => { const b = document.getElementById('dcrMoYes'); if (b) b.click(); return !!b; })()");
  const modalOpen = "!!document.querySelector('.dcr-mo.open')";
  /** a screenshot of the window as it stands (light, then dark) */
  async function shoot(p, name, device, themes) {
    if (SHOTS === "none") return;
    await p.call("Page.bringToFront").catch(() => null);
    for (const dark of themes || [false, true]) {
      await p.dark(dark);
      await sleep(350);
      const file = "aa_" + name + "_" + (dark ? "dark" : "light") + "_" + device + ".png";
      const took = await Promise.race([p.shot(file), sleep(25000).then(() => null)]);
      if (took) shots.push(took); else check("screenshot " + file, false, "no frame in 25 s");
    }
    await p.dark(false);
  }
  const chatReady = "!document.getElementById('maTabs').hidden && document.getElementById('maChat').children.length > 0";
  const answers = "document.querySelectorAll('#maChat li.ma-msg.assistant').length";
  async function ask(p, words, shownWhile) {
    const before = await p.eval(answers);
    await p.eval("(() => { const t = document.getElementById('maText'); t.value = " + J(words) + "; document.getElementById('maForm').requestSubmit(); return true; })()");
    if (shownWhile) await shownWhile();
    await p.until(answers + " > " + before, 40000);
    await sleep(300);
  }
  const lastCard = (p, sel) => p.eval("(() => { const c = document.querySelectorAll('#maChat " + sel + "'); return c.length ? c[c.length - 1].innerText : ''; })()");
  const noSideways = (p) => p.eval("document.documentElement.scrollWidth <= document.documentElement.clientWidth");

  try {
    /* ── 1. admin, Assistants: the switch and the log ─────────────────── */
    const a = await newPage(cdp, "admin-office", OUT); pages.push(a);
    await a.size(1280, 900, false);
    await a.goto(base + "/manifest.json", 50);
    await a.eval("localStorage.clear(); sessionStorage.clear(); indexedDB.deleteDatabase('dcr2-demo-objects'); indexedDB.deleteDatabase('dcr2Uploads'); true");
    await signIn(a, "admin", "dashboard.html");
    const PEOPLE = await a.eval("Object.fromEntries(DCR2Demo.people.map(p => [p.key, p.id]))");
    await attempt("admin: the switch", a, async () => {
      await open(a, "/assistant-admin.html", "document.querySelectorAll('#aaList .aa-row').length > 0 && !document.getElementById('aaCompany').hidden");
      check("Assistants: the switch is there, off, with 'Turn it on after DCR Agents 2.5.0 is installed'",
        await a.eval("!document.getElementById('aaCompanySwitch').checked && /after DCR Agents 2\\.5\\.0 is installed/.test(document.getElementById('aaCompany').innerText)"));
      await shoot(a, "assistants_off", "desktop");
      await a.eval("document.getElementById('aaCompanySwitch').click(); true");
      await a.until(modalOpen, 5000);
      check("Assistants: turning it on asks first, and nothing is written meanwhile", /sent to Claude/.test(await text(a, ".dcr-mo.open")) && !(await db(a, "R.settings[0].assistant_company_reads")));
      await shoot(a, "assistants_ask", "desktop", [false]);
      await modalOk(a);
      await a.until("DCR2Demo.engine.rows.settings[0].assistant_company_reads === true && !!document.getElementById('aaCompanySwitch') && document.getElementById('aaCompanySwitch').checked", 8000);
      await a.until("/turned the switch on/.test(document.getElementById('aaCompany').textContent)", 5000);
      check("Assistants: on, with who turned it and when in the log", true);
      // somebody else's settings change in between: said, read again, not overwritten
      await a.eval("DCR2Demo.engine.update({ uid: " + J(PEOPLE.admin) + " }, 'settings', { tax_rate: 8.25 }, { filters: [{ col: 'id', op: 'eq', val: 1 }] }); document.getElementById('aaCompanySwitch').click(); true");
      await a.until(modalOpen, 5000);
      await modalOk(a);
      await a.until("/The settings were changed meanwhile/.test(document.body.innerText)", 8000);
      await a.until("!!document.getElementById('aaCompanySwitch') && document.getElementById('aaCompanySwitch').checked && !document.getElementById('aaCompanySwitch').disabled", 5000);
      check("Assistants: a settings row that moved is not overwritten, and the page says so", await db(a, "R.settings[0].assistant_company_reads === true && Number(R.settings[0].tax_rate) === 8.25"));
    });

    /* ── 2. admin, My Assistant on the phone ──────────────────────────── */
    const p = await newPage(cdp, "admin-phone", OUT); pages.push(p);
    await p.size(390, 844, true);
    await signIn(p, "admin", "my-assistant.html#chat");
    await attempt("admin, phone: a question and its table", p, async () => {
      await open(p, "/my-assistant.html#chat", chatReady);
      check("My Assistant: an admin is told what is read and where it goes",
        /reads the company's records to answer you, amounts included\. Your question, the last messages of this chat and those records are sent to Claude\. It only reads/.test(await text(p, "#maPrivacy")));
      await p.eval("DCR2Demo.setLookDelay(5200); true");
      const seen = [];
      await ask(p, "Which bills are late, and for which jobs?", async () => {
        await p.until("/Looking in the company's records \\(\\d+\\): /.test((document.getElementById('maLooking') || {}).textContent || '')", 20000);
        seen.push(await text(p, "#maLooking"));
        await shoot(p, "looking", "phone");
        await p.until("((document.getElementById('maLooking') || {}).textContent || '') !== " + J(seen[0]), 15000).catch(() => null);
        seen.push(await text(p, "#maLooking"));
      });
      check("My Assistant: what is being looked up is shown and moves on (" + seen.join(" -> ") + ")", /\(1\)/.test(seen[0]) && seen[1] !== seen[0], J(seen));
      check("My Assistant: the answer's table, and 'From the company's records' under it", /From the company's records, [A-Z][a-z]{2} \d+, \d+:\d\d [AP]M\./.test(await text(p, "#maChat")) &&
        await p.eval("document.querySelectorAll('#maChat .ma-table').length === 1"));
      await p.eval("DCR2Demo.setLookDelay(300); true");
      await ask(p, "Show me the hours of the last weeks");
      const words = await lastCard(p, ".ma-card.table .ma-cnote");
      const all = await db(p, "R.timesheets.filter(t => t.kind === 'work').length");
      check("My Assistant: a long list shows 60 rows and says so, with the total of all (" + words + ")", words === "60 of " + all + " shown, total of all " + all + "." &&
        await p.eval("(() => { const t = document.querySelectorAll('#maChat .ma-table'); return t[t.length - 1].querySelectorAll('tbody tr').length === 60; })()"), words);
      const m = await p.eval("(() => { const b = document.querySelectorAll('#maChat .ma-tscroll'); const s = b[0]; s.scrollIntoView({ block: 'center' }); const th = s.querySelector('tbody th'); const td = s.querySelector('tbody td:last-child');" +
        " const x0 = th.getBoundingClientRect().left, y0 = td.getBoundingClientRect().left; s.scrollLeft = 400; return { can: s.scrollWidth > s.clientWidth, first: th.getBoundingClientRect().left - x0, last: td.getBoundingClientRect().left - y0, row: th.getBoundingClientRect().height, wide: s.scrollWidth, box: s.clientWidth }; })()");
      check("My Assistant, phone: the first column stays while the others scroll sideways; a row is 44 px high or more", m.can && Math.abs(m.first) < 1.5 && m.last < -10 && m.row >= 44, J(m));
      check("My Assistant, phone: the page itself never scrolls sideways", await noSideways(p));
      await shoot(p, "table_scrolled", "phone");
      check("My Assistant, phone: the chat box lies over a table's fixed column, never under it", await p.eval("(() => { const f = document.getElementById('maForm').getBoundingClientRect(); const at = document.elementFromPoint(f.left + 30, f.top + 14); return !!at.closest('#maForm'); })()"));
      const cut = await p.eval("Array.from(document.querySelectorAll('#maChat .ma-table th, #maChat .ma-table td')).filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.textContent).slice(0, 5)");
      check("My Assistant, phone: no cell is cut short", !cut.length, J(cut));
      await p.eval("(() => { const b = document.querySelectorAll('#maChat .ma-tscroll'); b[0].scrollLeft = 0; const l = b[b.length - 1].closest('li'); l.scrollIntoView({ block: 'start' }); return true; })()");
      await shoot(p, "table_long", "phone");
      await p.eval("(() => { const b = document.querySelectorAll('#maChat .ma-tscroll'); b[b.length - 1].closest('li').scrollIntoView({ block: 'end' }); return true; })()");
      await shoot(p, "table_long_end", "phone", [false]);
    });
    await attempt("admin, phone: a row opens its page", p, async () => {
      const want = await p.eval("document.querySelector('#maChat .ma-table tbody tr a').getAttribute('href')");
      check("My Assistant: a row's link is this site's own page by its number", /^bill\.html\?id=\d+$/.test(want), want);
      await p.eval("document.querySelector('#maChat .ma-table tbody tr td:last-child').click(); true");
      await p.until("/bill\\.html/.test(location.pathname) && " + TOPBAR, 15000);
      check("My Assistant: a tap anywhere on the row opens it", await p.eval("location.pathname.slice(1) + location.search") === want);
      await sleep(1500);
      await open(p, "/my-assistant.html#chat", chatReady + " && document.querySelectorAll('#maChat .ma-table').length === 2");
    });
    await attempt("admin, phone: the cards to tap", p, async () => {
      await p.eval("DCR2Demo.setLookDelay(300); true");
      await ask(p, "Write an update on the first open task that the lumber is there");
      const task = await p.eval("(() => { const m = DCR2Demo.engine.rows.assistant_messages.filter(x => (x.cards || []).some(c => c.type === 'task_update')).pop(); return m.cards[0]; })()");
      const card = await lastCard(p, ".ma-card.tap");
      check("My Assistant: a task update shows the task, the exact words, who will read it and the number to check",
        card.includes("“" + task.name + "”, " + task.job) && /^A\d{3}/.test(task.job) && card.includes(task.text) &&
        /The people on this task and the whole office \(managers, leads, accountants\) can read this\./.test(card) && /Not from your question: 12\./.test(card), card);
      check("My Assistant: nothing is written before the tap", await db(p, "!R.task_notes.some(n => n.text === " + J(task.text) + ")"));
      await shoot(p, "task_update", "phone");
      await p.eval("(() => { const b = document.querySelector('[data-act=tap]'); b.click(); document.querySelector('[data-act=tap]').click(); return true; })()");
      await p.until("document.querySelector('[data-act=tap]').textContent === 'Done ✓'", 8000);
      await p.eval("document.querySelector('[data-act=tap]').click(); true");
      await sleep(500);
      const notes = await db(p, "R.task_notes.filter(n => n.text === " + J(task.text) + ").map(n => [String(n.task_id), n.created_by, n.source_key])");
      check("My Assistant: two taps wrote one update, as the admin", notes.length === 1 && notes[0][0] === task.taskId && notes[0][1] === PEOPLE.admin && /^portal:aa:m_[a-z0-9]+:0$/.test(notes[0][2]), J(notes));
      await open(p, "/my-assistant.html#chat", chatReady + " && (document.querySelector('[data-act=tap]') || {}).textContent === 'Done ✓'");
      check("My Assistant: Done after a reload too (the database's word)", true);
      await p.eval("DCR2Demo.setLookDelay(300); true");
      await ask(p, "Keep in mind when they deliver");
      check("My Assistant: a note to keep says who can read it", /Your assistant uses it in later answers\. The office can read it too\./.test(await lastCard(p, ".ma-card.tap")));
      await p.eval("(() => { const b = document.querySelectorAll('[data-act=tap]'); b[b.length - 1].click(); return true; })()");
      await p.until("(() => { const b = document.querySelectorAll('[data-act=tap]'); return b[b.length - 1].textContent === 'Done ✓'; })()", 8000);
      check("My Assistant: kept by the tap, as the admin's own note", await db(p, "R.assistant_memory.filter(n => n.profile_id === " + J(PEOPLE.admin) + " && /delivers on Tuesdays/.test(n.text) && n.added_by === 'employee').length === 1"));
      await ask(p, "Draft an email to the vendor");
      const mail = await lastCard(p, ".ma-card");
      check("My Assistant: an e-mail draft says whose address it is and to check it", /sam\.rivera@example\.com \(Sam Rivera, Test Vendor\)/.test(mail) && /Holds company records\. Check who you send it to\./.test(mail), mail);
      await shoot(p, "remember_email", "phone");
      check("My Assistant, phone: still no sideways scroll", await noSideways(p));
    });
    await attempt("admin, phone: a hostile answer, a question opened twice", p, async () => {
      await p.eval("DCR2Demo.setPcOff(true); true");
      const before = await p.eval(answers);
      await p.eval("(() => { const t = document.getElementById('maText'); t.value = 'What did the form entry say?'; document.getElementById('maForm').requestSubmit(); return true; })()");
      await p.until("DCR2Demo.engine.p6.pc.chatsWaiting() === 1 && !!document.getElementById('maLooking')", 8000);
      const ev = '<img src=x onerror="window.__pwned=1"><svg onload="window.__pwned=2">';
      await p.eval("(() => { const pc = DCR2Demo.engine.p6.pc; const q = DCR2Demo.engine.rows.assistant_messages.find(m => m.status === 'waiting'); window.__q = q.id; pc.openQuestion(q.id, 'k1'); pc.look(q.id, 'k1', { why: " + J("Entries " + ev) + ", lists: ['submissions'], sql: 'select 1', rows: 2 }); pc.openQuestion(q.id, 'k2'); return true; })()");
      await p.until("/opened twice/.test(document.getElementById('maChat').innerText) && /Looking in the company's records \\(1\\): Entries <img/.test(document.getElementById('maLooking').textContent)", 12000);
      check("My Assistant: a question opened with a second key is said, with where the switch is",
        await p.eval("(() => { const n = Array.from(document.querySelectorAll('#maChat .ma-mstat.warn a')); return n.length === 1 && n[0].getAttribute('href') === 'assistant-admin.html'; })()"));
      await shoot(p, "opened_twice", "phone");
      await p.eval("(() => { const ev = " + J(ev) + "; DCR2Demo.engine.p6.pc.answerCompany(window.__q, 'k1', { text: ev + '\\nClick https://example.com/pay now', cards: [{ type: 'table', title: ev, columns: [{ label: ev, kind: 'text' }, { label: 'Amount', kind: 'money' }], rows: [{ cells: [ev, '12.5'], open: { kind: 'project', id: '1' } }, { cells: ['javascript:alert(1)', ev], open: { kind: 'project', id: '1' } }], total: [null, '12.5'], count: 2, more: false }] }); return true; })()");
      await p.until(answers + " > " + before, 12000);
      await sleep(400);
      const h = await p.eval("(() => { const c = document.getElementById('maChat'); return { els: c.querySelectorAll('img, svg, script, iframe').length, ran: window.__pwned || 0, links: Array.from(c.querySelectorAll('a')).map(x => x.getAttribute('href')).filter(x => !/^(project|bill)\\.html\\?id=\\d+$|^my-tasks\\.html\\?task=\\d+$|^mailto:|^assistant-admin\\.html$|^[a-z-]+\\.html$/.test(x)), shown: c.innerText.includes('<img src=x') }; })()");
      check("My Assistant: a hostile answer is only text: no element, nothing ran, no link out", h.els === 0 && h.ran === 0 && !h.links.length && h.shown, J(h));
      await p.eval("DCR2Demo.setPcOff(false); true");
    });
    await attempt("admin: a long, wide table in the middle of its list", p, async () => {
      await p.eval("DCR2Demo.setPcOff(true); true");
      await p.size(375, 812, true);
      const before = await p.eval(answers);
      await p.eval("(() => { const t = document.getElementById('maText'); t.value = 'Every bill, with what waits for approval'; document.getElementById('maForm').requestSubmit(); return true; })()");
      await p.until("DCR2Demo.engine.p6.pc.chatsWaiting() === 1", 8000);
      await p.eval("(() => { const E = DCR2Demo.engine, pc = E.p6.pc; const q = E.rows.assistant_messages.find(m => m.status === 'waiting').id; pc.openQuestion(q, 'k6');" +
        " const rows = Array.from({ length: 75 }, (_, i) => ({ cells: ['Test Vendor ' + (i + 1), 'A000T1 Test House', 'Waiting for the second signature of the office', '2026-12-08', (100 + i).toFixed(2), i % 3 ? '12.50' : null], open: { kind: 'bill', id: '1' } }));" +
        " pc.answerCompany(q, 'k6', { text: 'Seventy-five bills.', cards: [{ type: 'table', title: 'Bills', columns: [['Vendor', 'text'], ['Job', 'text'], ['Where it stands', 'text'], ['Due', 'date'], ['Owed', 'money'], ['Waiting', 'money']].map(c => ({ label: c[0], kind: c[1] }))," +
        " rows, total: [null, null, null, null, '10275.00', '625.00'], empty: [null, null, null, null, null, 25], count: 75, more: false }] }); return true; })()");
      await p.until(answers + " > " + before, 12000);
      await sleep(400);
      for (const [w, hgt, phone] of [[375, 812, true], [1280, 900, false]]) {
        await p.size(w, hgt, phone);
        await sleep(400);
        const m = await p.eval("(() => { const all = document.querySelectorAll('#maChat .ma-tscroll'), s = all[all.length - 1]; s.scrollIntoView({ block: 'center' }); scrollBy(0, s.getBoundingClientRect().top - 125); const rows = s.querySelectorAll('tbody tr'); s.scrollTop = 0; s.scrollLeft = 0;" +
          " s.scrollTop = rows[30].offsetTop - 100; s.scrollLeft = 200; const b = s.getBoundingClientRect(), r = (n) => n.getBoundingClientRect(); const x0 = b.left + 1, y0 = b.top + 1;" +
          " const head = s.querySelectorAll('thead th'), foot = s.querySelectorAll('tfoot th, tfoot td'); const at = (x, y) => { const n = document.elementFromPoint(x, y); return n ? n.closest('th, td') : null; };" +
          " return { box: b.height, win: innerHeight, scrolled: s.scrollTop, head: r(head[4]).top - y0, foot: b.bottom - 1 - r(foot[4]).bottom, corner: at(x0 + 8, y0 + 8) === head[0], low: at(x0 + 8, b.bottom - 8) === foot[0], first: r(rows[30].cells[0]).left - x0," +
          " words: [head[1], head[2]].map(n => Math.round(r(n).width)), row: Math.round(r(rows[30]).height), whole: s.scrollHeight, note: all[all.length - 1].closest('.ma-card').querySelector('.ma-cnote').innerText }; })()");
        const on = phone ? "phone" : "PC";
        check("My Assistant, " + on + " " + w + " px: in the middle of 60 rows the headings, the total and the first column are in sight (" + J(m) + ")",
          m.scrolled > 500 && m.box <= m.win * 0.7 + 2 && Math.abs(m.head) < 2 && Math.abs(m.foot) < 2 && m.corner && m.low && Math.abs(m.first) < 2, J(m));
        check("My Assistant, " + on + " " + w + " px: a column of words is not squeezed", m.words.every((x) => x >= 139) && m.row <= 90, J(m));
        check("My Assistant, " + on + " " + w + " px: the rows without a figure are named beside the total", m.note === "60 of 75 shown, total of all 75. Waiting: 25 rows have no figure.", m.note);
        check("My Assistant, " + on + " " + w + " px: the page itself never scrolls sideways", await noSideways(p));
        await shoot(p, "table_middle", phone ? "phone" : "desktop");
      }
      await p.size(390, 844, true);
      await p.eval("DCR2Demo.setPcOff(false); true");
    });
    await attempt("admin: Spanish, then the PC", p, async () => {
      const speak = (lang) => p.eval("(async () => { const m = await import('/js/repo/assistant.js'); await m.op('prefs.set', { prefs: { language: '" + lang + "' } }); return true; })()");
      await speak("es");
      await open(p, "/my-assistant.html#chat", chatReady);
      check("My Assistant in Spanish: the scope and the line under an answer", /lee los registros de la empresa para contestarte, también los montos/.test(await text(p, "#maPrivacy")) &&
        /De los registros de la empresa, \d+ dic, \d+:\d\d [ap]\.\s?m\.\n/.test(await text(p, "#maChat") + "\n"), (await text(p, "#maChat")).slice(-200));
      await p.eval("(() => { const b = document.querySelectorAll('#maChat .ma-tscroll'); b[0].scrollIntoView({ block: 'center' }); return true; })()");
      await shoot(p, "spanish", "phone", [false]);
      await speak("en");
      await p.size(1280, 900, false);
      await open(p, "/my-assistant.html#chat", chatReady);
      await sleep(400);                            // (opening the chat brings its end into view)
      await p.eval("(() => { const b = document.querySelectorAll('#maChat .ma-tscroll'); b[0].scrollIntoView({ block: 'center' }); return true; })()");
      check("My Assistant, PC: the table fits and the page never scrolls sideways", await noSideways(p) && await p.eval("(() => { const s = document.querySelector('#maChat .ma-tscroll'); return s.scrollWidth <= s.clientWidth + 1; })()"));
      await shoot(p, "table", "desktop");
      await p.eval("(() => { const b = document.querySelector('[data-act=tap]'); b.scrollIntoView({ block: 'center' }); return true; })()");
      await shoot(p, "cards", "desktop");
    });

    /* ── 3. the log on the Assistants page ────────────────────────────── */
    await attempt("admin: the look-up log", a, async () => {
      await open(a, "/assistant-admin.html", "!!document.querySelector('#aaCompany details.aa-log')");
      await a.eval("document.querySelector('#aaCompany details.aa-log').open = true; document.querySelector('#aaCompany details.aa-steps').open = true; true");
      await sleep(300);
      const log = await text(a, "#aaCompany");
      check("Assistants: the log says who asked, how many look-ups, which lists, what was opened twice and who turned the switch",
        /Avery Admin asked/.test(log) && /look-ups? · bills, payments, projects/.test(log) && /opened twice/.test(log) && /turned the switch on/.test(log), log.slice(0, 600));
      check("Assistants: the reason and the query of one's own questions are text", await a.eval("document.querySelectorAll('#aaCompany img, #aaCompany svg').length === 0 && /select /.test(document.getElementById('aaCompany').innerText)"));
      await shoot(a, "assistants_log", "desktop");
      await a.size(390, 844, true);
      await sleep(300);
      check("Assistants, phone: no sideways scroll", await noSideways(a));
      await shoot(a, "assistants_log", "phone");
      await a.size(1280, 900, false);
      await open(a, "/assistant-admin.html?person=" + PEOPLE.admin, "/a table: Late bills/.test(document.getElementById('aaDetail').innerText)");
      check("Assistants: the office's view names the new cards", /a task update/.test(await text(a, "#aaDetail")) && /a note to keep/.test(await text(a, "#aaDetail")));
    });

    /* ── 4. the switch goes off ───────────────────────────────────────── */
    await attempt("admin: the switch off", p, async () => {
      // (looked at again: the tab comes to the front, as when the phone is picked up)
      const look = async () => { await p.call("Page.bringToFront"); await sleep(200); await p.eval("document.dispatchEvent(new Event('visibilitychange')); true"); };
      await a.eval("document.getElementById('aaCompanySwitch').click(); true");
      await a.until(modalOpen, 5000);
      await modalOk(a);
      await a.until("DCR2Demo.engine.rows.settings[0].assistant_company_reads === false", 8000);
      await p.until("DCR2Demo.engine.rows.settings[0].assistant_company_reads === false", 8000);
      await look();
      await p.until("document.querySelectorAll('#maChat .ma-table, #maChat .ma-msg.company').length === 0", 8000);
      check("My Assistant: the switch off -> every answer from the company's records leaves the open page, and it says why",
        /are not shown while the admins' switch for them is off/.test(await text(p, "#maChat")) && !/reads the company's records/.test(await text(p, "#maPrivacy")));
      await p.eval("window.scrollTo(0, 0); true");
      await shoot(p, "switched_off", "desktop", [false]);
      await ask(p, "What's on my week?");
      check("My Assistant: the next question is answered as everybody's is", await db(p, "(() => { const m = R.assistant_messages.filter(x => x.profile_id === " + J(PEOPLE.admin) + " && x.role === 'assistant'); return m[m.length - 1].company === false; })()"));
      await a.eval("DCR2Demo.engine.update({ uid: " + J(PEOPLE.admin) + " }, 'settings', { assistant_company_reads: true }, { filters: [{ col: 'id', op: 'eq', val: 1 }] }); true");
      await p.until("DCR2Demo.engine.rows.settings[0].assistant_company_reads === true", 8000);
      await look();
      await p.until("document.querySelectorAll('#maChat .ma-table').length >= 2", 8000);
      check("My Assistant: back on -> they are shown again", true);
    });

    /* ── 5. everybody else ────────────────────────────────────────────── */
    const f = await newPage(cdp, "field", OUT); pages.push(f);
    await f.size(390, 844, true);
    await signIn(f, "field", "my-assistant.html#chat");
    await attempt("field: today's page", f, async () => {
      await open(f, "/my-assistant.html#chat", chatReady);
      check("field, the switch on: today's words", /never pay, prices or anyone else's information/.test(await text(f, "#maPrivacy")) && !/company's records/.test(await f.eval("document.body.innerText")));
      await ask(f, "What does the bill of the lumber cost?");
      check("field: an ordinary answer, nothing of the company", await f.eval("document.querySelectorAll('#maChat .ma-table, #maChat .ma-msg.company').length === 0") &&
        /can't talk about prices or pay/.test(await text(f, "#maChat")));
      await open(f, "/dashboard.html", "document.querySelectorAll('.hm-card').length > 2");
    });

    /* ── 6. no security-policy violation, no console error ─────────────── */
    for (const x of pages) {
      const bad = x.log.filter((l) => /CSP-VIOLATION|Content Security Policy/i.test(l.text) || l.level === "exception" ||
        (l.level === "error" && !/favicon\.ico|net::ERR_ABORTED/.test(l.text + " " + (l.url || ""))));
      check(x.name + ": no CSP violation, no console error", !bad.length, bad.slice(0, 5).map((l) => l.level + " " + l.text.slice(0, 200) + " @ " + l.url).join(" | "));
    }
  } finally {
    try { proc.kill(); } catch (e) { /* */ }
    server.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ ok: !failed.length, passed: results.length - failed.length, failed: failed.length, results, shots: shots.length, out: OUT }, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
