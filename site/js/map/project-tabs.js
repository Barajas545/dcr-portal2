/* The project page's tabs and side sections: their names, their order, who sees which, and every word an address may
   open them with (DCR Desktop 2 docs/PORTAL-PARITY.md §3.1, §3.4 - cited PP).

   The names and the order are DCR Desktop 2's own (dcrdesk/ui/pages/project/workspace.py TABS, MAIL_TABS, SIDE_SECTIONS,
   TAB_ALIASES); tests/pp1-tabs.test.mjs reads them out of that file when Desktop 2 is beside this repo and compares.
   What the Portal called its tabs before (Estimate, Log, Mailing, Tasks, Expenses, Payments) stays an accepted word of
   an address for good: bookmarks, printed links, the assistant's answers and a database function point there.

   A tab and a section are open at the same time: the section lies beside the page, over it, or fills a phone
   (pages/side-panel.js; which of the three is frameOf below). An address may name both: &tab=files&side=tasks. Project
   notes and Facts come with their own steps (NOT_YET): not drawn, no address, no key, said nowhere.

   Hiding only: the database decides who reads what. Pure module: no DOM, no network, no money code. */

/** The tab row. needs: the right a tab is shown for ("money": Sees financials, map/ledger.js seesLedger). */
export const TABS = Object.freeze([
  { key: "overview", title: "Overview" },
  { key: "estimates", title: "Estimates" },
  { key: "takeoffs", title: "Takeoffs" },
  { key: "money", title: "Money", needs: "money" },
  { key: "invoices", title: "Invoices", needs: "money" },
  { key: "journal", title: "Journal" },
  { key: "files", title: "Files" },
  { key: "email", title: "E-mail" },
].map(Object.freeze));

/** The side sections, in Desktop 2's order. */
export const SIDE_SECTIONS = Object.freeze([
  { key: "activity", title: "Activity" },
  { key: "notes", title: "Project notes", needs: "prices" },
  { key: "tasks", title: "Open tasks" },
  { key: "facts", title: "Facts", needs: "facts" },
].map(Object.freeze));

/** Sections still to come with their own step (Facts: PP2, Project notes: PP5). PP5 empties it. */
export const NOT_YET = Object.freeze(["notes", "facts"]);

/** The two parts of Money, the first one opened when an address names none. */
export const MONEY_PARTS = Object.freeze([
  { key: "bills", title: "Bills" },
  { key: "costs", title: "Costs" },
].map(Object.freeze));

/** Desktop 2's own aliases, word for word (workspace.py TAB_ALIASES). */
export const DESKTOP_ALIASES = Object.freeze({
  estimate: "estimates", items: "estimates", item: "estimates", changeorders: "estimates",
  changeorder: "estimates", co: "estimates", cos: "estimates", takeoff: "takeoffs",
  expenses: "money", expense: "money", bills: "money", bill: "money", costs: "money",
  quotes: "money", payments: "money", invoice: "invoices", logs: "activity", log: "activity",
  history: "activity", details: "overview", file: "files", documents: "files",
  checklist: "facts", info: "facts",
});

/** What only the Portal called a tab. */
export const OLD_WORDS = Object.freeze({ mailing: "email" });

/** The part of Money an old word meant: Expenses held the costs, Payments the bills. */
const PART_OF = Object.freeze({ expenses: "costs", expense: "costs", costs: "costs", bills: "bills", bill: "bills", quotes: "bills", payments: "bills" });

/** The words of the costs' filter (js/expense-filter.js PKEYS): the bills have no use for them. */
export const COST_WORDS = Object.freeze(["group", "range", "from", "to", "q", "sort", "dir", "pa", "pb"]);

/** The words of an address that belong to one place and go when another one is opened. */
export const OWN_WORDS = Object.freeze({
  estimates: ["estimate", "item"],
  takeoffs: ["takeoff"],
  money: ["part", "bill"].concat(COST_WORDS),
  invoices: ["invoice"],
  files: ["folder", "file"],
  activity: ["log"],
  tasks: ["task"],
});

function fold(value) {
  return String(value == null ? "" : value).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/** The key of a tab or a side section from a key, a title or an old word ("Change orders" -> "estimates", "logs" ->
    "activity"); anything else as it is, folded (Desktop 2's tab_key). */
export function tabKey(value) {
  const raw = fold(value);
  const hit = TABS.concat(SIDE_SECTIONS).find(function (s) { return raw === s.key || raw === fold(s.title); });
  if (hit) return hit.key;
  if (has(DESKTOP_ALIASES, raw)) return DESKTOP_ALIASES[raw];
  return has(OLD_WORDS, raw) ? OLD_WORDS[raw] : raw;
}
function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

function built(key) { return NOT_YET.indexOf(key) === -1; }
function allowed(spec, sees) { return !spec.needs || !!(sees && sees[spec.needs]); }

/** What the tab row shows this person, in order: [{key, title}]. sees: {money, prices, facts}. */
export function tabRow(sees) {
  return TABS.filter(function (s) { return allowed(s, sees); }).map(function (s) { return { key: s.key, title: s.title }; });
}

/** The side sections this person has, in order: [{key, title, short}]. short: under a thumb's icon. */
export function sideRow(sees) {
  return SIDE_SECTIONS.filter(function (s) { return built(s.key) && allowed(s, sees); })
    .map(function (s) { return { key: s.key, title: s.title, short: SHORT[s.key] || s.title }; });
}
const SHORT = Object.freeze({ notes: "Notes", tasks: "Tasks" });

/* ── the thumb's places on a phone (§3.2) ──────────────────────────── */
const OFFICE = Object.freeze(["admin", "manager", "accountant"]);
const THUMB_OFFICE = Object.freeze(["activity", "notes", "tasks", "facts"]);
const THUMB_CREW = Object.freeze(["files", "journal", "tasks", "activity"]);
const SPARE = Object.freeze(["files", "journal"]);

/** The four places of a phone's bottom bar by a person's work ("+" is the fifth, for who may add something): the office
    has the sections, the field crew, leads and view-only people have what they do on a job first. A place this person
    has no right to, or that is still to come, goes to Files, then to Journal. -> [{key, title, side}] */
export function thumbPlaces(role, sees) {
  const want = OFFICE.indexOf(String(role || "")) !== -1 ? THUMB_OFFICE : THUMB_CREW;
  const sections = sideRow(sees);
  const spare = SPARE.filter(function (k) { return want.indexOf(k) === -1; });
  return want.map(function (key) {
    const side = sections.find(function (s) { return s.key === key; });
    if (side) return { key: key, title: side.short, side: true };
    const other = SPARE.indexOf(key) !== -1 ? key : spare.shift();
    const tab = TABS.find(function (t) { return t.key === other; });
    return tab ? { key: tab.key, title: tab.title, side: false } : null;
  }).filter(Boolean);
}

/* ── beside the page, over it, or the whole phone (§3.2) ───────────── */
/** A phone: under this width the sections fill the screen and the bottom bar is there. */
export const PHONE = 700;
/** From this width the open section stands beside the page. */
export const WIDE = 1500;
/** From this width it may be pinned beside the page: at least PAGE_LEAST stays for the page. */
export const PIN_FROM = 1260;
export const PAGE_LEAST = 900;
export const SIDE_WIDTHS = Object.freeze([320, 400, 480]);
export const SIDE_WIDTH = 400;

/** Where a section opens in a window this wide: "sheet" (a phone), "drawer" (over the page), "beside". */
export function frameOf(width, pinned) {
  const w = Number(width) || 0;
  if (w < PHONE) return "sheet";
  if (w >= WIDE || (pinned && w >= PIN_FROM)) return "beside";
  return "drawer";
}
/** May it be pinned here (a wide window needs no pin: it is beside the page anyway)? */
export function mayPin(width) { return Number(width) >= PIN_FROM && Number(width) < WIDE; }
/** The width it gets: the one chosen, never less than PAGE_LEAST left for the page it stands beside. */
export function sideWidth(width, chosen, frame) {
  const want = SIDE_WIDTHS.indexOf(Number(chosen)) !== -1 ? Number(chosen) : SIDE_WIDTH;
  return frame === "beside" ? Math.min(want, Math.max(SIDE_WIDTHS[0], Number(width) - PAGE_LEAST)) : SIDE_WIDTH;
}

/** The tabs with wide tables: their page may be wider (1,440 px instead of 1,160). */
export const WIDE_TABS = Object.freeze(["estimates", "takeoffs", "money", "invoices"]);

/** Why somebody may not open a place (they followed a link into it). */
const WHY = Object.freeze({
  money: "Money is shown to people with “Sees financials”. This opened the Overview instead.",
  invoices: "Invoices are shown to people with “Sees financials”. This opened the Overview instead.",
  notes: "Project notes are shown to people with “Sees prices”.",
  facts: "Facts are for the office and leads.",
});

/**
 * What an address opens. words: the address's own ({tab, side, part}: strings or null); sees: {money, prices, facts}.
 * -> {tab, side, part, why}: tab = the tab (Overview when none was named), side = the section over or beside it ("" =
 * none was named), part = the part of Money, why = a sentence when the person may not see what was asked for. A word
 * nobody knows, and a section still to come, open the Overview and say nothing.
 */
export function openFrom(words, sees) {
  const w = words || {};
  const specOf = function (key) { return TABS.concat(SIDE_SECTIONS).find(function (s) { return s.key === key && built(key); }) || null; };
  const isTab = function (s) { return !!s && TABS.indexOf(s) !== -1; };
  const asked = specOf(tabKey(w.tab));
  const beside = specOf(tabKey(w.side));
  let tab = isTab(asked) ? asked : null;
  let section = beside && !isTab(beside) ? beside : asked && !isTab(asked) ? asked : null;
  let why = "";
  if (section && !allowed(section, sees)) { why = WHY[section.key] || ""; section = null; }
  if (tab && !allowed(tab, sees)) { why = WHY[tab.key] || why; tab = null; }
  const key = tab ? tab.key : "overview";
  return { tab: key, side: section ? section.key : "", part: key === "money" ? partOf(w) : "", why: why };
}

function partOf(w) {
  const named = fold(w.part);
  if (MONEY_PARTS.some(function (p) { return p.key === named; })) return named;
  return PART_OF[fold(w.tab)] || MONEY_PARTS[0].key;
}

/**
 * The words the open tab and section write into the page's address (a URL's searchParams, changed in place): the new
 * words only, the defaults left out, and nothing that belongs to a place that is not open. open: {tab, side, part}; side
 * is "" also for a section that opened by itself beside the page (nobody asked the address for it).
 */
export function writeWords(params, open) {
  ["tab", "side", "part"].forEach(function (k) { params.delete(k); });
  Object.keys(OWN_WORDS).forEach(function (place) {
    if (place === open.tab || place === open.side) return;
    OWN_WORDS[place].forEach(function (k) { params.delete(k); });
  });
  if (open.tab && open.tab !== "overview") params.set("tab", open.tab);
  if (open.tab === "money" && open.part && open.part !== MONEY_PARTS[0].key) params.set("part", open.part);
  if (open.tab === "money" && open.part !== "costs") COST_WORDS.forEach(function (k) { params.delete(k); });
  if (open.side) params.set("side", open.side);
  return params;
}

/** What moved with PP1, said once per account (project.js); money: does this person see the money tabs; phone: is this one. */
export function movedText(money, phone) {
  return "The tabs have Desktop’s names now. Activity (the log) and Open tasks " +
    (phone ? "are at the bottom of the screen, one tap away on every tab." : "are at the end of the row and open beside the page.") + " Mailing is E-mail." +
    (money ? " Expenses and Payments are together in Money, as Costs and Bills; what the client owes is in Invoices." : "") +
    " Old links and bookmarks still work.";
}
