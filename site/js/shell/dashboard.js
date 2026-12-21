/* The home page: the same launcher as the old portal (search, then cards by section), with only the
   modules Portal 2 has so far (P1 projects, P2 timesheets, P3 tasks). Cards are gated by role and
   switch, as the database rules them (BLUEPRINT 3.2, Appendix D); later phases add their cards here.
   The My Tasks card carries the old badge: how many of your own tasks need an update (red: somebody's
   job today), else how many are open, else the crew's, dimmed (rpc my_tasks_summary, counts only).
   An admin also sees one line about DCR Agents 2's PC: "DCR Agents 2 PC - last seen N min ago" (rpc
   agents_server_status, an admin's only; M4).
   P6: everyone has My Assistant (their personal DCR assistant: the page says "ask the office" until the
   office turns it on), with the old badge: answers not read yet, else what is due today (their own rows);
   an admin also has DCR Agents 2 (the web console: the agents, photo plans, assistants and training on the
   DCR server, with the server's dot) and Assistants (who has one, the office reading, the office's items).
   P5a: everyone has the Progress Chart (pm.html: stages, estimate items, quotes and change orders; amounts only with
   the prices switch, the money tiles with financials too).
   P5b: The Books (accounting.html) for whoever has the financials switch; and, above the cards, the bills waiting
   for approval across every project - ONLY for an approver (an admin, or a manager with the approve switch and
   financials; never an accountant): vendor, job, due day, "needs the invoice attached", the amount, and a link to the
   bill page. Read through a dynamic import (repo/books.js), so a crew phone never loads the money code.
   P5c: Sales & Marketing - Leads (admin, manager, accountant, view-only: the leads table's readers) with the old badge of
   leads nobody has called in two weeks, and Marketing Tasks (the same readers; prices only with financials); the Vehicle
   Board in Field & Time for everyone, with how many oil changes, services and papers are due this month. The badges are
   counts only and read through dynamic imports (repo/leads.js, repo/vehicles.js), so a phone loads them only here.
   P5c sales (Q10): Sales Estimates in Sales & Marketing for whoever holds the Sales estimates switch (an admin always;
   anyone else once repo/sales.js salesAccess, a dynamic import, says so).
   P5c sub form: Sub submissions in Office for the money editors (an admin, or a manager or accountant with financials -
   the readers of sub_submissions), with "N waiting" (repo/submissions.js pendingCount, a dynamic import).
   Owner decision 2026-10-26 (4): Floor Plans in Projects - for everyone signed in, prices or not (IM step 5, the
   owner's D1 of 2026-12-19: every active person but the agents account, map/plans.js plansCardFor), opening the takeoff
   app's plans (takeoff-web #plans: the Plans Archive and the plans kept on that device) in a new tab - a link only,
   nothing is asked of the database or the broker for it; on a phone or a tablet (owner decision Q4, 2026-11-04) the
   Plans Library instead, where plans open inside the portal. The Plans Library (owner 2026-10-26), for the same people:
   the plan files saved on this device (plans-library.html); this page keeps them up to date (pages/plan-buttons.js
   keepPlansFresh).
   The Books program, release B: the Accounting card (books-home.html) first in Office for whoever sees the Books, with
   its "N to do" (counts only, a dynamic import of repo/books-home.js); The Books is "The Books (advanced)"; the approvals
   card says who asked about each bill ("asked by Casey · 2 h ago", money_messages); the installed app's Home sends an
   accountant with financials to the Accounting page once per browser session (common2.js bounceFor).
   The photographer screen program, P3: the Shoot schedule card (📷, shoots.html) in Field & Time for admins and the photo
   team, once photo_my_access() says so (a dynamic import of repo/photo.js), with "N late" / "N today"; its answer is kept
   as the top bar's hint (common2.js rememberPhotoAccess). */
import { requireAuth, topbar, el, companyInfo, roleLabel, companyToday, bounceFor, rememberPhotoAccess } from "../common2.js";
import { plansCardFor, planFilesFor, floorPlansCard, handheld } from "../map/plans.js";
import { keepPlansFresh } from "../pages/plan-buttons.js";
import { crewOf } from "../repo/employees.js";
import { summary as taskSummary } from "../repo/tasks.js";
import { summaryOf, badgeOf } from "../map/tasks.js";
import { serverStatus } from "../repo/agents.js";
import { serverLine } from "../map/agents.js";
import { page as assistantPage } from "../repo/assistant.js";
import { assistantBadge } from "../map/assistant.js";
import { drain } from "../upload-queue2.js";
import { startSweeper } from "../pages/journal-sync.js";
import { mountSwitch } from "../push2.js";
import "../install.js";

const $ = (id) => document.getElementById(id);

/** The cards this person sees, in sections. opts.hasCrew: a lead has crew rows (Batch Entry is for
    the office and for leads with a crew — MODULES §4, the old portal's isLeadOrMgr). */
export function cardsFor(p, opts) {
  const role = p.role;
  const hasCrew = !!(opts && opts.hasCrew);
  // a phone or a tablet: Floor Plans opens the Plans Library (the Plans Archive is a computer's folder; plans open inside
  // the portal there - owner decision Q4, 2026-11-04). opts.handheld stands in for the device (a test)
  const plansCard = floorPlansCard(opts && opts.handheld !== undefined ? !!opts.handheld : handheld(typeof window !== "undefined" ? window : null));
  const sections = [];
  sections.push({ label: "Projects", cards: [
    { href: "board.html", ic: "📋", tt: "Project Board",
      ds: role === "admin" || role === "manager" ? "All projects by stage: drag to move, open details." : "All projects by stage; open any for details.",
      links: [["Sales view", "board.html?view=sales"], ["Marketing view", "board.html?view=marketing"], ["Accounting view", "board.html?view=accounting"]] },
    /* P5a: the progress chart (amounts only with the prices switch, the money tiles with financials too) */
    { href: "pm.html", ic: "📊", tt: "Progress Chart",
      ds: (role === "admin" || p.can_see_prices) && (role === "admin" || p.can_see_financials)
        ? "Every stage, item and dollar — bids to paid — on one chart."
        : "Every stage, estimate item and quote of a project on one chart." },
    { href: "search.html", ic: "🔎", tt: "Search", ds: "Projects, contacts, tasks and files, by name, number, address or phone." },
    /* 2026-10-26 (4): the takeoff app's plans, in a new tab (another site: ext) - on a phone or a tablet the Plans
       Library (map/plans.js floorPlansCard) */
    { href: plansCard.href, ic: "📐", tt: "Floor Plans", ext: plansCard.ext, show: plansCardFor(p), ds: plansCard.ds },
    /* the Plans Library (owner 2026-10-26): the plan files saved on this device, kept up to date by themselves */
    { href: "plans-library.html", ic: "💾", tt: "Plans Library", show: planFilesFor(p),
      ds: "Plan files saved on this device: they open with no signal and update by themselves." },
    { href: "logs.html", ic: "📜", tt: "Log History", ds: "Today's project logs, grouped by project, or any period." },
  ] });
  /* P5c: the office lists the database lets this person read (leads and marketing tasks: admin, manager, accountant,
     view-only — the old portal's rule; a marketing price needs financials) */
  const office = ["admin", "manager", "accountant", "viewer"].indexOf(role) !== -1;
  sections.push({ label: "Sales & Marketing", cards: [
    { href: "leads.html", ic: "📞", tt: "Leads", id: "hmLeads", show: office,
      ds: role === "admin" || role === "manager" ? "Sales pipeline: track contacts, convert to projects." : "The sales pipeline: who called, who to call back." },
    { href: "marketing.html", ic: "📣", tt: "Marketing Tasks", show: office,
      ds: role === "admin" || p.can_see_financials ? "Billable marketing work — done, invoiced, paid." : "Marketing work by project — done, invoiced, paid." },
    /* P5c sales (Q10): the Sales estimates switch — an admin always; anyone else once the database says so (salesCard) */
    { href: "estimates.html", ic: "💰", tt: "Sales Estimates", id: "hmSales", show: role === "admin" || !!(opts && opts.sales),
      ds: "Deck estimates from past projects, the comps library and the materials offered." },
  ] });
  const teams = ["admin", "manager", "accountant", "lead"].indexOf(role) !== -1;
  sections.push({ label: "Field & Time", cards: [
    /* first in the row: the one card that is somebody's job today; its badge says how many tasks are
       waiting for an update */
    { href: "my-tasks.html", ic: "✅", tt: "My Tasks", id: "hmMyTasks",
      ds: role === "viewer" ? "The tasks given to you and their updates." : "Your open tasks — send an update in a few taps." },
    { href: "tasks-map.html", ic: "🗺️", tt: "Tasks on Map", ds: "Open tasks by job on a map, with directions." },
    { href: "capture.html", ic: "📸", tt: "Site Photos", show: role !== "viewer",
      ds: "Photograph or film the job you're standing on, filed by day. Works with no signal." },
    /* the photographer screen program, P3: the shoot schedule - admins and the photo team, once photo_my_access says so
       (photoCard, a dynamic import of repo/photo.js: a hint only, the database decides every read) */
    { href: "shoots.html", ic: "📷", tt: "Shoot schedule", id: "hmShoots", show: !!(opts && opts.photo),
      ds: opts && opts.photoEdit ? "Every shoot of the photo plans by day and by job: today's, the late ones, and moving one."
        : "The shoots of the photo plans, by day and by job (read only)." },
    { href: "timesheet.html", ic: "🕐", tt: "Time Sheet",
      ds: role === "viewer" ? "Your hours and leave days (view only)." : "Enter your daily hours, schedule, and leave days.",
      links: [["Time card", "report-timecard.html"]] },
    { href: "timesheet-manager.html", ic: "📆", tt: "Team Sheets", show: teams,
      ds: role === "accountant" ? "Everyone's week at a glance, sign-offs and the CSV for payroll (read only)."
        : role === "lead" ? "Your crew's week: hours, overtime, and your sign-off." : "Weekly grid of everyone's hours; edit any entry and sign off.",
      links: [["Time card", "report-timecard.html"]] },
    { href: "timesheet-batch.html", ic: "👥", tt: "Batch Entry", show: role === "admin" || role === "manager" || (role === "lead" && hasCrew),
      ds: "Submit time for a whole crew at once." },
    /* P5c: the fleet board (everyone reads it; the office schedules and completes services) */
    { href: "vehicles.html", ic: "🚚", tt: "Vehicles", id: "hmVehicles",
      ds: role === "admin" || role === "manager" ? "Fleet board: oil changes, services due, history." : "The trucks: oil changes and services due, and each one's history." },
  ] });
  /* P5b: the accountant's desk - the financials switch (bills, payments and invoices are refused without it); the Books
     program, release B: the simple Accounting page first (its "N to do" badge: counts only), The Books its advanced mode */
  if (role === "admin" || p.can_see_financials) {
    sections.push({ label: "Office", cards: [
      { href: "books-home.html", ic: "🧾", tt: "Accounting", id: "hmAccounting",
        ds: "Today's money: approvals to chase, checks to write, who to tell, paid this month." },
      { href: "accounting.html", ic: "📒", tt: "The Books (advanced)", id: "hmBooks",
        ds: "What is ready to enter in QuickBooks, the checks to write and who to tell, and what is already in." },
      /* P5c: what subcontractors send through the public form (submit.html) - the money editors review it (M5c) */
      { href: "submissions.html", ic: "📥", tt: "Sub submissions", id: "hmSubs",
        show: role === "admin" || ((role === "manager" || role === "accountant") && !!p.can_see_financials),
        ds: "Invoices and change orders subcontractors sent through the public form: accept as a bill or reject." },
    ] });
  }
  sections.push({ label: "You", cards: [
    /* beside Settings: the other card about the person's own day; its badge says how many answers they
       have not read, or what is due today */
    { href: "my-assistant.html", ic: "🤖", tt: "My Assistant", id: "hmMyAssistant",
      ds: "Your day, reminders and a chat with your DCR assistant." },
    { href: "settings.html", ic: "⚙️", tt: "Settings", ds: "Your name and phone, phone reminders, how Portal 2 looks, and your password." },
  ] });
  if (role === "admin" || role === "manager") {
    sections.push({ label: "Admin", cards: [
      { href: "admin.html", ic: "👷", tt: "Employees & crews",
        ds: "Everyone who logs time: phones, normal hours, the account each signs in with, and each lead's crew." },
      /* DCR Agents 2 on the DCR server computer, managed from here by every admin with their own
         account; its dot is the server's pulse (the same rpc agents_server_status as the line above) */
      { href: "agents-console.html", ic: "🛰️", tt: "DCR Agents 2", id: "hmAgentsConsole", show: role === "admin",
        ds: "Manage the reminder agents, photo plans, assistants and training on the DCR server." },
      { href: "assistant-admin.html", ic: "🤖", tt: "Assistants", show: role === "admin",
        ds: "Who has a personal assistant, whether the office reads the chat, and the office's reminders for each person." },
      { info: true, ic: "🔐", tt: "Users and roles", show: role === "admin",
        ds: "Invite people, set roles and switches, reset passwords and turn accounts off in DCR Desktop 2: Users." },
    ] });
  }
  return sections.map((s) => Object.assign(s, { cards: s.cards.filter((c) => c.show !== false) })).filter((s) => s.cards.length);
}

// what was read once and is painted again whenever the cards are drawn again (rerender)
const painted = { agents: null, shoots: null };

function render(p, opts) {
  const host = $("hmSections");
  host.innerHTML = "";
  for (const sec of cardsFor(p, opts)) {
    host.appendChild(el("div", { class: "hm-sec" }, sec.label));
    const grid = el("div", { class: "hm-cards" });
    for (const c of sec.cards) {
      const body = [el("span", { class: "ic", "aria-hidden": "true" }, c.ic), el("span", { class: "tt" }, c.tt), el("span", { class: "ds" }, c.ds)];
      const card = c.info
        ? el("div", { class: "hm-card info" }, el("div", { class: "hm-card-go" }, body))
        : el("div", { class: "hm-card", id: c.id || null }, el("a", { class: "hm-card-go", href: c.href,
          target: c.ext ? "_blank" : null, rel: c.ext ? "noopener" : null, title: c.ext ? "Opens in a new tab" : null }, body),
          c.links ? el("div", { class: "links" }, c.links.map((l) => el("a", { href: l[1] }, l[0]))) : null);
      grid.appendChild(card);
    }
    host.appendChild(grid);
  }
}

/** The My Tasks badge, drawn after the cards from the counts-only answer; any failure leaves the card. */
async function myTasksBadge() {
  let b = null;
  try { b = badgeOf(summaryOf(await taskSummary())); } catch (e) { return; }
  const card = $("hmMyTasks");
  if (!card || !b) return;
  const tt = card.querySelector(".tt");
  const old = tt.querySelector(".hm-badge");
  if (old) old.remove();
  tt.appendChild(el("span", { class: "hm-badge " + b.cls }, b.text));
}

/** The My Assistant badge (map/assistant.js assistantBadge) from the counts-only answer (rpc my_assistant
    p_summary: {enabled, unread, dueToday}); an assistant that is not on, or any failure (M6 not deployed yet,
    offline), leaves the card. */
async function myAssistantBadge() {
  let b = null;
  try { b = assistantBadge(await assistantPage({ summary: true })); } catch (e) { return; }
  const card = $("hmMyAssistant");
  if (!card || !b) return;
  const tt = card.querySelector(".tt");
  const old = tt.querySelector(".hm-badge");
  if (old) old.remove();
  tt.appendChild(el("span", { class: "hm-badge " + b.cls }, b.text));
}

/** A card's badge (counts only); a card that is not there, or no badge, leaves it. */
function cardBadge(id, b) {
  const card = $(id);
  if (!card || !b) return;
  const tt = card.querySelector(".tt");
  const old = tt.querySelector(".hm-badge");
  if (old) old.remove();
  tt.appendChild(el("span", { class: "hm-badge " + b.cls, title: b.title || null }, b.text));
}

/** P5c: Leads — "N to call" (open leads nobody has called in two weeks, red), else the open leads (dim); Vehicles —
    "N due" this month (oil changes, services and papers). Read on demand; any failure (M5c not deployed yet, offline)
    leaves the cards as they are. */
async function listBadges() {
  const today = companyToday();
  if ($("hmLeads")) {
    try {
      const [repo, map] = await Promise.all([import("../repo/leads.js"), import("../map/leads.js")]);
      const s = map.leadsSummary(await repo.loadLeads({ names: false }), today);
      cardBadge("hmLeads", s.stale ? { cls: "warn", text: s.stale + " to call", title: "Open leads nobody has called in two weeks" }
        : s.open ? { cls: "dim", text: s.open + " open" } : null);
    } catch (e) { /* no badge */ }
  }
  if ($("hmVehicles")) {
    try {
      const [repo, map] = await Promise.all([import("../repo/vehicles.js"), import("../map/vehicles.js")]);
      const d = await repo.loadFleet({ costs: false });
      const b = map.board(d.vehicles, d.maintenance, today, "");
      cardBadge("hmVehicles", b.dueCount ? { cls: "", text: b.dueCount + " due", title: "Oil changes, services and papers due this month" } : null);
    } catch (e) { /* no badge */ }
  }
  /* Sub submissions — "N waiting" (the subcontractors' invoices and change orders nobody has reviewed yet) */
  if ($("hmSubs")) {
    try {
      const repo = await import("../repo/submissions.js");
      const n = await repo.pendingCount((window.DCR2 || {}).profile);
      cardBadge("hmSubs", n ? { cls: "warn", text: n + " waiting", title: "Submissions waiting for review" } : null);
    } catch (e) { /* no badge */ }
  }
}

/** The Books program, release B: the Accounting card's "N to do" (approvals waiting or blocked, checks to write, payees
    to tell - counts only), read through DYNAMIC imports (repo/books-home.js, map/books-home.js): a crew phone never
    loads the money code. Nothing to do, no access, an older database or offline: no badge. */
async function accountingBadge(p) {
  if (!$("hmAccounting")) return;
  try {
    const [repo, map] = await Promise.all([import("../repo/books-home.js"), import("../map/books-home.js")]);
    const counts = await repo.loadCounts(p);
    const text = counts ? map.todoBadge(counts) : "";
    cardBadge("hmAccounting", text ? { cls: "warn", text, title: "Approvals to chase, checks to write and payees to tell" } : null);
  } catch (e) { /* no badge */ }
}

/** P5c (Q10): the Sales Estimates card for someone holding the Sales estimates switch. The switch is read on its own
    (repo/sales.js salesAccess, through a dynamic import: a crew phone loads it only here); no switch, M5c not deployed
    yet or offline: no card. */
async function salesCard(p, homeOpts) {
  try {
    const repo = await import("../repo/sales.js");
    const a = await repo.salesAccess(p);
    if (!a.sales) return;
    homeOpts.sales = true;
    rerender(p, homeOpts);
  } catch (e) { /* no card */ }
}

/** The photographer screen program, P3: the Shoot schedule card for admins and the photo team. photo_my_access() is read
    through a DYNAMIC import (repo/photo.js: a crew phone loads it only here) and kept on this device as the top bar's hint
    (common2.js rememberPhotoAccess: the bar is drawn again when its entry changes). Its badge: the late shoots of the
    live plans (a photographer's own plans when they have any), else today's - read only for those who see the card. Not
    on the team, a database without the photo schedule yet, or offline: no card. */
async function photoCard(p, homeOpts) {
  let a = null, repo = null;
  try {
    repo = await import("../repo/photo.js");
    // (step 2's fix of review round 6) this device's shoot schedule attempts are cleaned for every signed-in person, before
    // the access read and its canRead return: someone who may not read the schedule never reads them otherwise
    repo.cleanAttempts();
    a = await repo.myAccess();
  } catch (e) { return; }
  if (rememberPhotoAccess(p, a)) {
    try { topbar("home", { presence: !!(window.matchMedia && window.matchMedia("(min-width: 761px) and (pointer: fine)").matches) }); } catch (e) { /* */ }
  }
  if (!a.ready || !a.canRead) return;
  homeOpts.photo = true;
  homeOpts.photoEdit = a.canEdit;
  rerender(p, homeOpts);
  try {
    const map = await import("../map/shoots.js");
    const d = await repo.loadSchedule();
    painted.shoots = map.homeBadge(d.plans, d.shoots, companyToday(), { mine: a.photographer ? p.id : null });
    // P5b (DCR Desktop 2 docs/PHOTO-FILES.md §13.5): marketing's badge is the Ready for marketing list - ready plus
    // claimed by me ("3 ready for marketing"), linking to shoots.html?view=ready; a database without P5: the schedule's
    if (a.marketing) {
      const filesRepo = await import("../repo/photo-files.js");
      const filesMap = await import("../map/photo-files.js");
      const list = await filesRepo.readyList("open").catch(() => null);
      const rb = list ? filesMap.homeBadge(list.counts) : null;
      if (rb) painted.shoots = { cls: "", text: rb.text, title: rb.text, ready: true };
    }
    shootsBadge();
  } catch (e) { /* no badge */ }
}

/** The Shoot schedule card's badge, and its link: the page opens with "Only my jobs" ticked when the badge counted
    only the photographer's own jobs (map/shoots.js homeBadge), so both say the same number. */
function shootsBadge() {
  const b = painted.shoots;
  cardBadge("hmShoots", b);
  const card = $("hmShoots");
  const go = card ? card.querySelector("a.hm-card-go") : null;
  if (go) go.setAttribute("href", b && b.ready ? "shoots.html?view=ready" : b && b.mine ? "shoots.html?mine=1" : "shoots.html");
}

/** The cards drawn again (a card arrived: Sales estimates, the Shoot schedule, a lead's Batch Entry) with every badge and
    dot they had - the ones read once (the DCR Agents 2 dot, the shoots badge) painted again from what was read. */
function rerender(p, homeOpts) {
  render(p, homeOpts);
  myTasksBadge();
  myAssistantBadge();
  listBadges();
  accountingBadge(p);
  if (painted.agents) agentsConsoleDot(painted.agents);
  if (painted.shoots) shootsBadge();
}

/** The DCR Agents 2 card's dot: green while the server reports, amber once it has gone quiet. */
function agentsConsoleDot(line) {
  if (line) painted.agents = line;            // kept: a later redraw of the cards paints it again (rerender)
  const card = $("hmAgentsConsole");
  if (!card || !line) return;
  const tt = card.querySelector(".tt");
  const old = tt.querySelector(".hm-dot");
  if (old) old.remove();
  tt.appendChild(el("span", { class: "hm-dot " + line.cls, title: line.text, "aria-label": line.text }));
}

/** An admin's line about DCR Agents 2's PC; any failure (the RPC not deployed yet, offline) leaves it hidden. */
async function agentsLine() {
  let line = null;
  try { line = serverLine(await serverStatus(), new Date()); } catch (e) { return; }
  agentsConsoleDot(line);
  const box = $("hmAgents");
  if (!box || !line) return;
  box.innerHTML = "";
  box.appendChild(el("div", { class: "hm-agents " + line.cls, title: line.title || null },
    el("span", { class: "dot", "aria-hidden": "true" }), el("span", { text: line.text })));
  box.hidden = false;
}

function notes() {
  const box = $("hmNotes");
  box.innerHTML = "";
  box.appendChild(el("div", { class: "hm-note", html:
    "<b>Portal 2</b> works on the DCR Desktop 2 database. Old estimates, money and documents of projects " +
    "that came from the old portal stay there: each such project has an <b>Old portal</b> link." }));
}

/** An approver: an admin, or a manager with the approve switch and financials (app.can_approve - UI only). */
export function isApprover(p) {
  return !!p && p.active !== false && (p.role === "admin" || (p.role === "manager" && !!p.can_approve_payments && !!p.can_see_financials));
}

const AP_MAX = 8;
/** The bills waiting for approval (approvers only); nothing waiting, no access or offline: says nothing. */
async function approvalsCard(p) {
  const slot = $("hmApprovals");
  if (!slot || !isApprover(p)) return;
  let d = null, M = null;
  try {
    const [repo, map] = await Promise.all([import("../repo/books.js"), import("../map/books.js")]);
    M = map;
    d = await repo.approvals(p);
  } catch (e) { return; }
  if (!d || !d.count) return;
  const money = M.fmtMoney;
  const rows = d.queue.slice(0, AP_MAX).map((b) => el("tr", null,
    el("td", null,
      el("span", { class: "who" }, b.vendor || "(no vendor)"),
      b.invoiceNumber ? el("span", { class: "meta no" }, " #" + b.invoiceNumber) : null,
      el("div", { class: "meta" }, (b.projectLabel || "") + (b.dueText ? " · due " + b.dueText : "")),
      b.late ? el("span", { class: "late" }, "OVERDUE ") : null,
      b.hasDocument ? null : el("span", { class: "nodoc" }, "needs the invoice attached"),
      el("div", { class: "meta asked", "data-asked": String(b.id) })),
    el("td", { class: "amt" }, money(b.amount)),
    el("td", { class: "amt" }, el("a", { class: "go", href: M.billHref(b.id) }, "Open →"))));
  slot.innerHTML = "";
  slot.appendChild(el("div", { class: "hm-ap", id: "hmApprovalsCard" },
    el("h3", null, "⚑ " + d.count + (d.count === 1 ? " bill waiting for approval" : " bills waiting for approval")),
    el("div", { class: "sub" }, money(d.amount) + " in total" + (d.missingDocument ? " · " + d.missingDocument + " still need the invoice attached" : "")),
    el("table", null, el("tbody", null, rows)),
    d.count > AP_MAX ? el("div", { class: "more" }, "and " + (d.count - AP_MAX) + " more… (The Books lists them all)") : null));
  slot.hidden = false;
  askedByLines(p, d.queue.slice(0, AP_MAX).map((b) => b.id));
}

/** The Books program, release B: "asked by Casey · 2 h ago" under each bill of the approvals card - the latest ask
    about it (money_messages, readable with financials: every approver has them), read through a DYNAMIC import. Any
    failure (an older database, offline) leaves the rows as they are. */
async function askedByLines(p, ids) {
  if (!ids.length) return;
  let byBill, M;
  try {
    const [repo, map] = await Promise.all([import("../repo/books-home.js"), import("../map/money-messages.js")]);
    M = map;
    byBill = await repo.askedBy(p, ids);
  } catch (e) { return; }
  document.querySelectorAll("#hmApprovalsCard [data-asked]").forEach((n) => {
    const a = byBill.get(n.getAttribute("data-asked"));
    if (!a) return;
    const first = String(a.byName || "").split(" ")[0] || "someone";
    n.textContent = "asked by " + first + (a.at ? " · " + M.agoWords(a.at, new Date()) : "");
  });
}

async function start() {
  const p = await requireAuth();
  // the installed app opens Home: an accountant with financials is sent to the Accounting page ONCE per browser session
  // (the Books program, release B, I29); Home from there, and the brand link, stay on Home
  const landing = bounceFor(p, typeof document !== "undefined" ? document.referrer : "");
  if (landing) { location.replace(landing); return; }
  const wide = window.matchMedia && window.matchMedia("(min-width: 761px) and (pointer: fine)").matches;
  topbar("home", { presence: wide });
  $("hmGreeting").textContent = "Welcome, " + String(p.name || "").split(" ")[0].split("@")[0];
  if (companyInfo.logo) $("hmLogo").src = companyInfo.logo;
  document.title = "DCR Portal 2 — Home (" + roleLabel(p.role) + ")";
  $("hmSearchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("hmSearch").value.trim();
    if (q.length >= 2) location.href = "search.html?q=" + encodeURIComponent(q);
  });
  const homeOpts = {};
  render(p, homeOpts);
  // a lead's Batch Entry card waits for their crew (crew_members: their own rows)
  if (p.role === "lead") crewOf(p.id).then((ids) => { if (ids.length) { homeOpts.hasCrew = true; rerender(p, homeOpts); } }).catch(() => null);
  if (p.role !== "admin") salesCard(p, homeOpts);
  photoCard(p, homeOpts);
  myTasksBadge();
  myAssistantBadge();
  if (p.role === "admin") agentsLine();
  approvalsCard(p);
  listBadges();
  accountingBadge(p);
  notes();
  mountSwitch("pushSlot");
  // journal entries written with no signal are created (the app may have been killed since), then
  // the photos waiting on this phone go up — both as soon as the home page is open
  startSweeper(p);
  drain();
  // the Plans Library: new versions are asked for here; they download on Search, a project or the library page (the
  // pages whose policy names OneDrive)
  keepPlansFresh(p, { download: false });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
