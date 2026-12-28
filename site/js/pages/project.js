/* Project page (port of the old project.html / project.js; MODULES §3 "project.html"): the shell. What stands on it is in
   modules of their own:

   * the header - number, name, status, picture, the client, who is here, "⋯": pages/project-head.js;
   * the tabs: their names, their order, who sees which and what every old address opens are map/project-tabs.js (DCR
     Desktop 2 docs/PORTAL-PARITY.md §3.1, §3.4). Overview (Desktop 2's fields, autosaved with versions; the labor rate
     only with the prices switch) comes with the page; every other tab's code is fetched when it is opened (CODE below) -
     Money and Invoices only for people who see money (Q1: admin, or manager and accountant with "Sees financials") -
     and pages/patience.js says so when it takes its time or does not come. A tab stays as it is while another one is
     open: what is typed in it is not lost;
   * the side sections, Activity and Open tasks, beside the page, over it, or the whole phone: pages/side-panel.js;
   * the bar at a phone's foot with "+": pages/thumb-bar.js; photo, video, voice note and site note on every tab:
     pages/capture-bar.js;
   * the keys: map/keys.js. Cmd/Ctrl+S saves at once (the page saves by itself; the "Save now" button is gone).

   Who may do what is the database's rule; the page only hides (map/rights.js). Back belongs to pages/layers.js: this page
   only rewrites the address of the step it is on.

   Owner decisions 2026-10-26: when the project's takeoff folder holds a .takeoff file, the header shows "📐 Plans ↗" on
   every width (js/pages/plan-buttons.js, one plans_for call) opening takeoff-web at its number - for everyone who sees
   the project; nothing when the broker does not answer.

   Live: the project row is watched; its activity, journal, files, tasks, estimates, takeoffs and money each from the
   moment their tab or section is opened. A change made elsewhere lands in place (an untouched field takes it, a field
   being edited meets the conflict rule). Deleted meanwhile: said once, with the words typed here to copy. */

import { boot, el, esc, toast, confirmBox, errorText, can, seesPrices, qs, store, D } from "./shell.js";
import { sameRights } from "../common2.js";
import { me as readMe, shapeProfile } from "../sb.js";
import * as projectsRepo from "../repo/projects.js";
import { nameBook, onNames } from "../repo/people.js";
import { seesMoney, reads } from "../map/rights.js";
import { canCreate } from "../map/tasks.js";
import { tabRow, sideRow, thumbPlaces, openFrom, writeWords, movedText, WIDE_TABS, PHONE } from "../map/project-tabs.js";
import { makeKeys, onMac, keyList } from "../map/keys.js";
import { shownWords } from "../map/shown-words.js";
import * as overview from "./project-overview.js";
import { wireHead, renderHead, loadThumb, loadSwitcher, paintPresence, namesFrom } from "./project-head.js";
import { makeSide } from "./side-panel.js";
import { makeBar } from "./thumb-bar.js";
import * as capture from "./capture-bar.js";
import { openMenu, menuOpen } from "./menu.js";
import { layers } from "./layers.js";
import { bring, watchWait, failHtml } from "./patience.js";
import { startSweeper } from "./journal-sync.js";
import { openNewProject, takeNotice } from "./new-project.js";
import { openNewTask } from "./task-form.js";
import { judge, onKept, waitsIn } from "./kept-words.js";
import { paintPlans, keepPlansFresh } from "./plan-buttons.js";

/* Every tab but Overview, and every section: its code, fetched when it is opened. (Written out one by one: tests/core-sw.test.mjs follows
   each import to the service worker's list or to its "not kept" list.) */
const CODE = {
  estimates: function () { return import("./project-estimate.js"); },
  takeoffs: function () { return import("./project-takeoffs.js"); },
  money: function () { return withLedgerCss(import("./project-money.js")); },
  invoices: function () { return withLedgerCss(import("./project-invoices.js")); },
  journal: function () { return import("./project-journal.js"); },
  files: function () { return import("./project-files.js"); },
  email: function () { return import("./project-mailing.js"); },
  activity: function () { return import("./project-log.js"); },
  tasks: function () { return import("./project-tasks.js"); },
};
const MONEY = ["money", "invoices"];

const ctx = {
  pid: null, project: null, me: null, words: null,
  canWrite: false, canLog: false, canJournal: false, canFiles: false, prices: false, money: false,
  editing: false,
  open: { tab: "overview", part: "" },                             // the open tab and Money's part (the section: side.current())
  placed: function (at) { placed(at); },
  live: null,
  refreshHeader: function () { renderHead(); },
  setProject: function (p) { setProject(p); },
  setEditing: function (on) { setEditing(on); },
  notice: function (kind, text) { notice(kind, text); },
  dots: function () { if (side) side.dots(); },                    // a section's words were typed, sent or thrown away
  newTask: function (o) { return newTask(o); },
  poke: function (place) { poke(place); },                         // another tab or section shows the same rows: it reads again
  announce: function () { announce(); },
  toast: toast, confirm: confirmBox, errorText: errorText, esc: esc, el: el,
};
const mods = { overview: overview };       // the tabs and sections opened so far: only they read again when something changes
let sees = { money: false, prices: false, facts: false };
let side = null, bar = null;                // the sections' frame; the phone's bar

/** Tells an opened tab that its data changed; one never opened reads when it is. */
function poke(place, a, b) {
  const m = mods[place];
  if (m && typeof m.reload === "function") m.reload(ctx, a, b);
}

function setProject(p) {
  if (!p) return;
  if (ctx.project && Number(p.version || 0) < Number(ctx.project.version || 0)) return;
  if (ctx.project && p.prices === undefined) { p.prices = ctx.project.prices; p.projectLaborRate = ctx.project.projectLaborRate; }
  const picture = !ctx.project || String(ctx.project.thumbnailFileId) !== String(p.thumbnailFileId);
  ctx.project = p;
  renderHead();
  overview.adopt(ctx, p);
  if (picture) loadThumb();                  // the picture changed here or elsewhere (live)
}

function notice(kind, text) {
  const m = el("pjNotice");
  m.textContent = text;
  m.className = "pj-msg " + (kind || "");
  if (kind === "ok") setTimeout(function () { if (m.textContent === text) m.textContent = ""; }, 3500);
}

/* ── tabs ───────────────────────────────────────────────────────────── */
function paneOf(place) { return el("pane-" + place); }
function drawnPlaces() { return Array.prototype.map.call(el("pjTabs").querySelectorAll(".pj-tab"), function (t) { return t.getAttribute("data-tab"); }); }

/** How high the bar on top is: a section beside the page starts under it and ends with the window. */
function underTop() {
  const top = el("dcr2Topbar");
  const say = function () { document.documentElement.style.setProperty("--pj-top", Math.round(top.getBoundingClientRect().height) + "px"); };
  say();
  if (typeof ResizeObserver === "function") new ResizeObserver(say).observe(top); else window.addEventListener("resize", say);
}

/** The row and its panes, for this person: what they may not see is not there. */
function drawTabs() {
  const row = tabRow(sees);
  const line = el("pjTabs"), panes = el("pjPanes");
  line.textContent = "";
  row.forEach(function (t) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pj-tab"; b.id = "tab-" + t.key;
    b.setAttribute("role", "tab");
    b.setAttribute("data-tab", t.key);
    b.setAttribute("aria-controls", "pane-" + t.key);
    b.setAttribute("aria-selected", "false");
    b.tabIndex = -1;
    b.textContent = t.title;
    line.appendChild(b);
    if (paneOf(t.key)) return;
    const p = document.createElement("div");
    p.className = "pj-pane"; p.id = "pane-" + t.key;
    p.setAttribute("role", "tabpanel");
    p.setAttribute("aria-labelledby", "tab-" + t.key);
    if (MONEY.indexOf(t.key) !== -1) p.setAttribute("data-assist-money", "");      // Guided Assist hides it whole (§10.2)
    panes.appendChild(p);
  });
  line.addEventListener("click", function (e) {
    const t = e.target && e.target.closest ? e.target.closest(".pj-tab") : null;
    if (t) openTab(t.getAttribute("data-tab"));
  });
  // the arrow keys walk along the row, Enter or the space bar opens (the browser's own click)
  line.addEventListener("keydown", function (e) {
    const all = drawnPlaces(), at = all.indexOf((document.activeElement && document.activeElement.getAttribute("data-tab")) || "");
    if (at === -1 || e.altKey || e.ctrlKey || e.metaKey) return;
    const to = e.key === "ArrowRight" ? (at + 1) % all.length : e.key === "ArrowLeft" ? (at + all.length - 1) % all.length
      : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : -1;
    if (to === -1) return;
    e.preventDefault();
    line.querySelectorAll(".pj-tab").forEach(function (t, i) { t.tabIndex = i === to ? 0 : -1; if (i === to) t.focus(); });
  });
  line.addEventListener("scroll", edges, { passive: true });
  window.addEventListener("resize", edges);
  // "Try again" of a part that could not be read (pages/patience.js failHtml; Money hears its own parts' first)
  [panes, el("pjSide")].forEach(function (box) {
    box.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest("[data-again]") : null;
      const pane = b && b.closest(".pj-pane, .ps-pane");
      if (pane) readAgain(pane.id.slice(5));
    });
  });
}

/** The sections: their buttons at the end of the row, their frame, and a phone's bar. */
function drawSides() {
  const row = sideRow(sees), box = el("pjSides");
  underTop();
  box.textContent = "";
  row.forEach(function (s) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pj-sidebtn";
    b.setAttribute("data-side", s.key);
    b.setAttribute("aria-controls", "pane-" + s.key);
    b.setAttribute("aria-expanded", "false");
    b.textContent = s.title;
    b.addEventListener("click", function () { side.toggle(s.key); });
    box.appendChild(b);
  });
  side = makeSide({
    host: el("pjSide"), page: [document.querySelector(".pj"), el("dcr2Topbar")], uid: ctx.me.id, sections: row,
    buttons: function () { return Array.prototype.slice.call(document.querySelectorAll("[data-side]")); },
    draw: function (key) { if (ctx.project) load(key); },
    holds: function (key) { return waitsIn(key, ctx.me, ctx.pid); },
    changed: function () { writeAddress(); if (bar) bar.paint(); },
  });
  bar = makeBar({
    host: el("pjBar"), places: thumbPlaces(ctx.me.role, sees), add: addItems().length > 0,
    plus: function (from) { openMenu({ title: "Add to this project", items: addItems(), from: from }); },
    pick: function (p) {
      if (p.side) { side.toggle(p.key); return; }
      if (side.frame() !== "beside") side.close();
      openTab(p.key);
    },
    now: function () { return side.current() && side.frame() !== "beside" ? side.current() : ctx.open.tab; },
  });
}

/** The row's soft edges: they show that it goes on to that side. */
function edges() {
  const line = el("pjTabs");
  const over = line.scrollWidth - line.clientWidth;
  line.classList.toggle("more-l", over > 4 && line.scrollLeft > 4);
  line.classList.toggle("more-r", over > 4 && line.scrollLeft < over - 4);
}

/** A tab of the row was picked. */
function openTab(key) {
  show(openFrom({ tab: key, part: ctx.open.tab === key ? ctx.open.part : lastPart }, sees));
  // the row stays on top of a phone while the page scrolls: another tab starts at its own top
  const row = el("pjTabs").getBoundingClientRect(), pane = el("pjPanes").getBoundingClientRect();
  if (pane.top < row.bottom) window.scrollBy(0, pane.top - row.bottom - 12);
}
let lastPart = "";                          // the part of Money that was open last

/** Shows what an address or a tap asked for ({tab, side, part, why}: map/project-tabs.js openFrom). */
function show(open) {
  ctx.open.tab = open.tab;
  ctx.open.part = open.part;
  if (open.why) notice("err", open.why);
  el("pjTabs").querySelectorAll(".pj-tab").forEach(function (t) {
    const on = t.getAttribute("data-tab") === open.tab;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    if (on) intoView(t);                    // a phone's row scrolls: the open tab (from a link) is brought into view
  });
  el("pjPanes").querySelectorAll(".pj-pane").forEach(function (p) { p.classList.toggle("active", p.id === "pane-" + open.tab); });
  document.body.classList.toggle("pj-roomy", WIDE_TABS.indexOf(open.tab) !== -1);
  if (open.side) side.open(open.side);
  writeAddress();
  bar.paint();
  if (ctx.project) load(open.tab);
}
/** Sideways only: the page itself stays where it is. */
function intoView(t) {
  const row = el("pjTabs");
  const a = t.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft, b = a + t.offsetWidth;
  if (a < row.scrollLeft + 34) row.scrollLeft = Math.max(0, a - 34);
  else if (b > row.scrollLeft + row.clientWidth - 34) row.scrollLeft = b - row.clientWidth + 34;
  edges();
}

/** Money says which part is open. */
function placed(at) {
  if (ctx.open.tab !== at.place) return;
  ctx.open.part = lastPart = at.part || "";
  writeAddress();
}

/** The address of the step one is on says what is open, in the new words (old ones are read for good). */
function writeAddress() {
  try {
    const u = new URL(location.href);
    writeWords(u.searchParams, { tab: ctx.open.tab, part: ctx.open.part, side: side ? side.named() : "" });
    if (u.href !== location.href) history.replaceState(history.state, "", u);
  } catch (e) { /* not important */ }
}

/** The code of a place, its first draw, and its live channels. */
function load(place) {
  const pane = paneOf(place);
  if (mods[place]) {
    if (place === "overview" && !pane.hasAttribute("data-drawn")) { pane.setAttribute("data-drawn", ""); overview.render(ctx, pane); }
    else if (place === "money") mods.money.show(ctx.open.part);
    return;
  }
  if (loading[place] || !CODE[place]) return;
  if (MONEY.indexOf(place) !== -1 && !ctx.money) return;       // (openFrom never leads here without the right)
  loading[place] = true;
  bring(pane, {
    title: (tabRow(sees).concat(sideRow(sees)).find(function (t) { return t.key === place; }) || {}).title || "This part", errorText: errorText,
    load: CODE[place],
    draw: function (m) {
      mods[place] = m;
      watchFor(place);
      return m.render(ctx, pane);
    },
    again: function () { return mods[place].read(ctx); },
  }).then(function () { loading[place] = false; });
}
const loading = {};

/** Reads an opened part again, whatever it says meanwhile; -> the promise of that read. */
function readAgain(place) {
  const m = mods[place];
  if (!m || typeof m.read !== "function") return Promise.resolve();
  const read = function () { return m.read(ctx); }, coming = read();
  watchWait(paneOf(place), coming, read);
  return Promise.resolve(coming);
}

/** The money tabs' stylesheet comes with their code, for the people who see them. */
function withLedgerCss(coming) {
  const css = new Promise(function (done) {
    if (document.getElementById("pjLedgerCss")) { done(); return; }
    const l = document.createElement("link");
    l.id = "pjLedgerCss"; l.rel = "stylesheet"; l.href = "css/ledger.css";
    l.addEventListener("load", function () { done(); });
    l.addEventListener("error", function () { l.remove(); done(); });        // plain, but there; the next money tab asks again
    document.head.appendChild(l);
  });
  return Promise.all([coming, css]).then(function (r) { return r[0]; });
}

/* ── live ───────────────────────────────────────────────────────────── */
/* A table's channel from the moment a tab or a section that shows it is opened (a phone holds no channel it does not need); the price
   rows only for a person who sees prices (they carry the item / row id alone).

   A row that is deleted for good tells its number and nothing else, so a channel that asks for this project alone never
   hears of it: those tables are watched whole, and what is not shown here is let go (whole, below; §6.2). A row that is
   only marked as deleted (an estimate, a bill, a file) comes with its project. */
/** Watches a table whole; places: [the tab or section, what its reload is told]. */
function whole(live, table, places) {
  live.watch(table, null, function (evt) {
    const joined = !evt || evt.type === "SUBSCRIBED", row = joined ? {} : (evt.type === "DELETE" ? evt.old : evt.new) || {};
    const id = row.id === undefined ? row.item_id : row.id;
    const ours = joined || (row.project_id !== undefined && row.project_id !== null && String(row.project_id) === String(ctx.pid));
    places.forEach(function (p) {
      const m = mods[p[0]];
      if (ours || (m && typeof m.shows === "function" && m.shows(table, id, row))) poke(p[0], p[1]);
    });
  });
}
const CHANNELS = {
  activity: function (live) { whole(live, "activity", [["activity"], ["tasks"]]); },     // (Open tasks holds its to-dos)
  journal: function (live, f) { live.watch("journal_entries", f, function () { poke("journal"); }); },
  files: function (live, f) {
    live.watch("files", f, function (evt) {
      poke("files", evt); poke("journal", { media: true });     // (evt: the OneDrive box reads again for a OneDrive row only)
      poke("money", "costs");                                   // a receipt (files.cost_id)
    });
  },
  tasks: function (live) {
    whole(live, "tasks", [["tasks"]]);
    whole(live, "task_notes", [["tasks"]]);                     // notes of the tasks the tab shows
  },
  estimates: function (live, f) {
    live.watch("estimates", f, function () { poke("estimates"); });
    live.watch("estimate_items", f, function () { poke("estimates"); });
    whole(live, "estimate_item_flags", [["estimates"]]);        // M5a: a flag set on the progress chart
    if (ctx.prices) {
      live.watch("estimate_item_prices", null, function (evt) {
        const row = evt && (evt.new || evt.old);
        if (!row || evt.type === "SUBSCRIBED" || (mods.estimates && mods.estimates.hasItem(row.item_id))) poke("estimates");
      });
    }
  },
  takeoffs: function (live) {
    whole(live, "takeoffs", [["takeoffs"]]);
    whole(live, "takeoff_rows", [["takeoffs"]]);
    if (ctx.prices) {
      live.watch("takeoff_row_prices", null, function (evt) {
        const row = evt && (evt.new || evt.old);
        if (!row || evt.type === "SUBSCRIBED" || (mods.takeoffs && mods.takeoffs.hasRow(row.row_id))) poke("takeoffs");
      });
    }
  },
  money: function (live, f) {
    if (!ctx.money) return;
    whole(live, "costs", [["money", "costs"]]);                 // (a receipt linked or replaced: the files channel)
    live.watch("bills", f, function () { poke("money", "bills"); });
    whole(live, "payments", [["money", "bills"]]);
  },
  invoices: function (live, f) {
    if (!ctx.money) return;
    live.watch("invoices", f, function () { poke("invoices"); });
    whole(live, "client_payments", [["invoices"]]);             // what the client paid, and the lines: they know their invoice only
    whole(live, "invoice_lines", [["invoices"]]);
  },
};
const NEEDS = { tasks: ["tasks", "activity"], journal: ["journal", "files"], files: ["files"], money: ["money", "files"] };
const watched = {};
function watchFor(place) {
  const live = ctx.live;
  if (!live || typeof live.watch !== "function") return;                    // startLive comes back for it
  (NEEDS[place] || [place]).forEach(function (name) {
    if (watched[name] || !CHANNELS[name]) return;
    watched[name] = true;
    try { CHANNELS[name](live, "project_id=eq." + ctx.pid); } catch (e) { /* the tab reads again when opened */ }
  });
}

/* ── presence ───────────────────────────────────────────────────────── */
function setEditing(on) {
  on = !!on;
  if (on === ctx.editing) return;
  ctx.editing = on;
  announce();
}

function announce() {
  if (!ctx.live || typeof ctx.live.presence !== "function") return;
  try { ctx.live.presence("project:" + ctx.pid, { editing: ctx.editing, project: String(ctx.pid) }); } catch (e) { /* presence is a nicety */ }
}

/* ── what "+" holds ─────────────────────────────────────────────────── */
/** By what this person may add; nobody finds a line here that the database would refuse. */
function addItems() {
  return capture.choices(ctx).concat(
    ctx.canJournal ? [{ label: "📓 Journal entry", line: true, run: function () { if (side.frame() !== "beside") side.close(); openTab("journal"); write("#jrBody"); } }] : [],
    ctx.canLog ? [{ label: "💬 Note", note: "in Activity", run: function () { side.open("activity"); write("#lgText"); } }] : [],
    canCreate(ctx.me) ? [{ label: "☑️ Task", run: function () { newTask(); } }] : []);
}
/* A note in Activity is kept on the device until it is sent (kept-words.js), as the drafts of tasks and of the journal:
   leaving the page is asked about only where this browser keeps nothing (its storage is closed or full). */
window.addEventListener("beforeunload", function (e) {
  if (isGone || !mods.activity || !mods.activity.unkept(ctx)) return;
  e.preventDefault();
  e.returnValue = "";
});

/** There is no such project (any more): nothing can be added to it. */
function noAdding() { ["pjPhoto", "pjAdd", "tbAdd"].forEach(function (id) { if (el(id)) el(id).hidden = true; }); }

/** The box somebody asked for, as soon as its part is drawn (a slow line: for 8 seconds, then no more). */
function write(selector) {
  const until = Date.now() + 8000;
  (function look() {
    const n = document.querySelector(selector);
    if (n && n.offsetParent !== null && !n.disabled) { n.focus(); n.scrollIntoView({ block: "center" }); return; }
    if (Date.now() < until) setTimeout(look, 80);
  })();
}
/** The New task form over whatever is open: the phone's Back closes it, not the page. */
function newTask(o) {
  if (!ctx.project) { toast("This project is still on its way. Try again in a moment.", "info"); return Promise.resolve(null); }
  return openNewTask(Object.assign({ me: ctx.me, project: ctx.project, over: layers, onCreated: function () { poke("tasks"); } }, o || {}));
}

/* ── keys ───────────────────────────────────────────────────────────── */
function wireKeys() {
  const mac = onMac(), keys = makeKeys({ mac: mac });
  const list = function (from) {
    openMenu({ title: "Keys", from: from || el("pjMore"), items: keyList(mac, sideRow(sees), tabRow(sees)).map(function (k) { return { label: k[1], note: k[0] }; }) });
  };
  document.addEventListener("keydown", function (e) {
    if (e.defaultPrevented) return;                                      // a sheet, a menu or a list heard it
    const k = keys.read(e);
    if (!k) return;
    if (k.do === "save") {
      e.preventDefault();                                                // never the browser's "Save page as"
      const b = document.querySelector(".es-sheet:not([hidden]) [data-act=save]:not([disabled]), #noteModal.open #noteSave");
      if (b) b.click(); else overview.flush(ctx);
      return;
    }
    if (k.do === "send") {
      const place = placeOf(e.target);
      if (place && mods[place] && mods[place].send && mods[place].send(ctx, e.target)) e.preventDefault();
      return;
    }
    if (menuOpen() || (layers.depth() > 0 && layers.top() !== "section") || document.querySelector(".dcr-mo.open, .tk-overlay, .fv, .lg-view, .pl-sheet")) return;
    if (k.do === "close") { if (side.escape()) e.preventDefault(); return; }
    if (k.do === "help") { e.preventDefault(); list(); return; }
    if (k.do === "side") { if (side.open(k.key, { focus: true })) e.preventDefault(); return; }
    if (k.do === "tab") {
      const t = tabRow(sees)[k.at];
      if (!t) return;
      e.preventDefault();
      if (side.frame() !== "beside") side.close();
      openTab(t.key);
      el("tab-" + t.key).focus({ preventScroll: true });
    }
  });
  return list;
}
/** The tab or the section an element stands in. */
function placeOf(n) {
  const p = n && n.closest ? n.closest(".pj-pane, .ps-pane") : null;
  return p ? p.id.slice(5) : "";
}

/* ── read again; deleted meanwhile ──────────────────────────────────── */
function refresh() {
  const coming = projectsRepo.getProject(ctx.pid).then(function (p) {
    setProject(p);
    const seen = [ctx.open.tab, side.current()], parts = Object.keys(mods).map(function (k) { return { on: seen.indexOf(k) !== -1, pane: paneOf(k), read: readAgain(k) }; })
      .filter(function (x) { return x.on; });
    // "Read again." once the parts on the screen are; one that could not be read says so itself
    Promise.all(parts.map(function (x) { return x.read; })).then(function () {
      if (!parts.some(function (x) { return x.pane && x.pane.querySelector(".pj-stale, .pj-fail, .pj-jrn-stale"); })) toast("Read again.", "ok");
    }, function () { /* the part says it */ });
  }, function (e) {
    if (e && e.code === "PT404") gone(); else toast(errorText(e), "error");
  });
  watchWait(el("pjWait"), coming, refresh);
  return coming;
}

/** What was typed for this project and can never be sent is shown once, to copy: the opened tabs know their boxes, what
    this device keeps is known without them (kept-words.js). -> was there any? */
function sayTyped(said) {
  const typed = Object.keys(mods).reduce(function (list, k) { return list.concat(mods[k].typed ? mods[k].typed(ctx) : []); }, []);
  return judge(ctx.me, { project: ctx.pid, said: said, typed: typed });
}

/** The project went away while the page was open: said once, and nothing typed here is lost with it (§2.1 H14). */
let isGone = false;
async function gone() {
  if (isGone) return;
  isGone = true;
  noAdding();
  const said = "It was deleted, or your account can no longer see it.";
  el("pjWait").innerHTML = '<div class="pj-empty" role="alert"><b>This project is no longer here.</b><br>' + said + ' <a href="board.html">Back to the Board</a></div>';
  if (await sayTyped(said)) return;
  const modal = D().modal;
  if (typeof modal !== "function") return;
  if (await modal({ title: "This project is no longer here", message: said, fields: [], okText: "Back to the Board", cancelText: "Stay here" })) location.href = "board.html";
}

/** This person's own profile changed while the page is open: with other rights the page is another one, and is opened
    again (js/common2.js does the same when the real profile comes after a kept one). What was typed for a right that is
    gone is shown then, once (init, kept-words.js judge). */
function watchMe(live) {
  let first = true;
  live.watch("profiles", "id=eq." + ctx.me.id, function (evt) {
    if (evt.type === "SUBSCRIBED") { if (first) { first = false; return; } readMe({ fresh: true }).then(sameMe, function () { /* the database decides meanwhile */ }); return; }
    if (evt.new && String(evt.new.id) === String(ctx.me.id)) sameMe(shapeProfile(evt.new));
  });
}
function sameMe(p) { if (!p || !sameRights(ctx.me, p)) location.reload(); }

/* ── live, from the first answer on ─────────────────────────────────── */
/** Names of known people for the faces. */
function faces() { nameBook().then(namesFrom, function () {}); }
async function startLive() {
  let live;
  try { live = await import("../live.js"); } catch (e) { return; }
  ctx.live = live;
  faces();
  try {
    if (typeof live.watch === "function") {
      live.watch("projects", "id=eq." + ctx.pid, function (evt) {
        const row = evt && (evt.new || evt.record);
        if (!row || row.id == null) {                       // (re)joined: read again
          projectsRepo.getProject(ctx.pid).then(setProject, function (e) { if (e && e.code === "PT404") gone(); });
          return;
        }
        if (String(row.id) !== String(ctx.pid)) return;
        if (row.deleted_at) { gone(); return; }
        setProject(projectsRepo.fromLive(row, ctx.project));
      });
      Object.keys(mods).forEach(watchFor);
      watchMe(live);
    }
    if (typeof live.onPresence === "function") live.onPresence(paintPresence);
  } catch (e) { /* live updates are a nicety; the page works without them */ }
  announce();
}

/* ── init ───────────────────────────────────────────────────────────── */
/** What moved with Desktop 2's names, once per account on this device. */
function sayMoved() {
  const key = "dcr2:pjMoved:" + ctx.me.id;
  if (store.get(key, "")) return;
  const box = el("pjMoved");
  box.querySelector("span").textContent = movedText(ctx.money, window.innerWidth < PHONE);
  box.querySelector("button").addEventListener("click", function () { store.set(key, "1"); box.hidden = true; });
  box.hidden = false;
}

async function init() {
  ctx.pid = qs("id");
  ctx.logFocus = qs("log") || null;               // a Search hit for a note (the Activity tab marks that line)
  ctx.taskFocus = qs("task") || null;             // a link to one task (Open tasks opens its updates)
  await layers.start();
  ctx.me = await boot("board");
  ctx.canWrite = can(ctx.me, "projects");
  ctx.canLog = can(ctx.me, "activity");
  ctx.canJournal = can(ctx.me, "journal");
  ctx.canFiles = can(ctx.me, "files");
  ctx.prices = seesPrices(ctx.me);
  ctx.words = function (source) { return shownWords(source, ctx.prices); };      // words typed by people, by their kind
  ctx.money = seesMoney(ctx.me);
  sees = { money: ctx.money, prices: ctx.prices, facts: reads(ctx.me, "facts") };
  onKept(function () { ctx.dots(); });
  // the names came after the lists were drawn (told before the first one is read: no list waits for them)
  onNames(function () { faces(); ["activity", "tasks", "journal"].forEach(function (k) { poke(k); }); });
  judge(ctx.me);
  if (!ctx.pid || !/^\d{1,18}$/.test(ctx.pid)) {
    el("pjTitle").textContent = "No project selected";
    el("pane-overview").innerHTML = '<div class="pj-empty">Open a project from the <a href="board.html">Board</a> or <a href="search.html">Search</a>.</div>';
    return;
  }
  drawTabs();
  drawSides();
  const list = wireKeys();
  wireHead(ctx, { poke: poke, refresh: refresh, keys: list, photo: capture.takePhoto, newProject: function () { openNewProject(ctx.me); } });
  el("pjAdd").hidden = addItems().length === 0;
  el("pjAdd").addEventListener("click", function () { openMenu({ title: "Add to this project", items: addItems(), from: el("pjAdd") }); });
  capture.wire(ctx, { landed: function () { poke("files"); } });
  const first = openFrom({ tab: qs("tab"), side: qs("side"), part: qs("part") }, sees);
  show(first);
  if (!first.side) side.start();
  layers.onChange(function () { writeAddress(); });       // another step of the history: it says what is open too
  el("pjWait").addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest("[data-again]")) { el("pjWait").textContent = ""; watchWait(el("pjWait"), readProject(), readProject); }
  });
  const coming = readProject();
  watchWait(el("pjWait"), coming, readProject);
  if (side.current()) watchWait(side.pane(side.current()), coming, readProject);      // a section over the page says so too
}

/** The project's row: everything else on the page waits for it. Its first good answer opens the page (ready). */
let asked = 0;
function readProject() {
  const my = ++asked;
  return projectsRepo.getProject(ctx.pid).then(function (p) {
    if (ctx.project) return;                      // an earlier try answered after all
    ctx.project = p;
    el("pjWait").textContent = "";
    ready();
  }, function (e) {
    if (ctx.project || my !== asked) return;
    const lost = e && e.code === "PT404";
    el("pjTitle").textContent = lost ? "Project not found" : "Could not open the project";
    paneOf(ctx.open.tab).textContent = "";
    if (side.current() && (lost || side.frame() !== "beside")) side.close(true);       // the words about it stand on the page
    if (lost) { noAdding(); el("pjSides").hidden = el("pjBar").hidden = el("pjMore").hidden = true; }
    el("pjWait").innerHTML = lost ? '<div class="pj-empty">' + esc(errorText(e)) + "</div>" : failHtml(ctx, e);
    // deleted while this device held words for it
    if (lost) sayTyped("It was deleted, or your account can no longer see it.").then(function (some) { isGone = isGone || some; });
  });
}

function ready() {
  renderHead();
  loadThumb();
  el("pjPlans").setAttribute("data-plans", String(ctx.project.id));
  el("pjPlans").setAttribute("data-plans-title", el("pjTitle").textContent || "");
  paintPlans(document.querySelector(".pj-head"), ctx.me);
  keepPlansFresh(ctx.me);                         // the Plans Library's new versions (everyone signed in: D1)
  const left = takeNotice(ctx.pid);               // said by the New Project dialog before it opened this page
  if (left) toast(left, "info");
  startSweeper(ctx.me, { skip: ctx.pid });        // other projects' journal entries written with no signal
  load(ctx.open.tab);
  if (side.current()) load(side.current());
  sayMoved();
  loadSwitcher();
  startLive();
  // unsaved edits: common2's DCR2.live guards leaving the page and flushes on hide / back online
  if (D().live && typeof D().live.mountBadge === "function") D().live.mountBadge("pjMsg");
}

init().catch(function (e) {
  if (e && /not signed in|not for this role/.test(e.message || "")) return;
  const t = document.getElementById("pjTitle");
  if (t) t.textContent = errorText(e);
});
