/* Who may do what, for the page: it hides a button nobody could use, the database decides every read and every write
   (BLUEPRINT 2.1; DCR Desktop 2 docs/PORTAL-PARITY.md §5.1).

   * can(me, area): the role matrix of app.can_edit (Desktop 2's migration 20261028000100_estimator.sql, equal to its
     dcrdesk/session.py), under the database's own area names. tools/schema-check-pp1.mjs asks the real function for 14
     made-up people and compares, so the two cannot drift apart. A few names of the page's own on top (OURS): a word
     that is not an area of the database is never sent there.
   * reads(me, what): what a person may read that others may not. The database's answer to somebody without the right
     is "no rows", never an error: the page says so in words.

   me = the signed-in person as sb.js shapeProfile gives them (an admin holds every switch). Pure module. */

const OFFICE = ["admin", "manager"];
const EDIT = Object.freeze({
  projects: OFFICE,
  contacts: ["admin", "manager", "accountant"],
  takeoffs: ["admin", "manager", "lead"],                            // (a line's price also needs Sees prices)
  catalog: OFFICE,                                                   // materials, cost codes, e-mail templates
  activity: ["admin", "manager", "accountant", "lead"],
  tasks: ["admin", "manager", "lead"],                               // anybody's
  own_tasks: ["admin", "manager", "accountant", "lead", "field"],    // assigned to them or made by them
  journal: ["admin", "manager", "lead", "field"],
  all_journal: ["admin", "manager", "lead"],
  files: ["admin", "manager", "accountant", "lead", "field"],
  all_files: OFFICE,
  item_flags: ["admin", "manager", "lead"],
});

/* The areas one of the person's switches decides. */
const RULES = Object.freeze({
  estimates: function (me) { return me.role === "admin" || (me.role === "manager" && !!me.can_estimate); },
  money: function (me) { return me.role === "admin" || ((me.role === "manager" || me.role === "accountant") && !!me.can_see_financials); },
  quotes: function (me) { return me.role === "admin" || ((me.role === "manager" || me.role === "accountant") && !!me.can_see_prices); },
});

/* The page's own names: rules the database keeps in a function or a row rule of its own. */
const OURS = Object.freeze({
  location: function (me) { return EDIT.files.indexOf(me.role) !== -1; },                 // set_project_location: any active non-viewer
  templates: function (me) { return EDIT.catalog.indexOf(me.role) !== -1; },              // email_templates: the catalog's rule
  notes: function (me) { return EDIT.activity.indexOf(me.role) !== -1 && seesPrices(me); },   // project_notes: Sees prices and the log's right
  facts: function (me) { return EDIT.projects.indexOf(me.role) !== -1; },                 // project_facts, the checklist: the project's rule
  onedrive_upload: function (me) {                                                        // app.can_upload_onedrive()
    return me.role === "admin" || (["manager", "accountant", "lead", "field"].indexOf(me.role) !== -1 && !!me.can_upload_onedrive);
  },
});

function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function signedIn(me) { return !!me && me.active !== false && !!me.role && me.role !== "agents"; }

/** May this person change that? An area nobody knows: no. */
export function can(me, area) {
  if (!signedIn(me)) return false;
  if (own(RULES, area)) return RULES[area](me);
  if (own(OURS, area)) return OURS[area](me);
  return own(EDIT, area) && EDIT[area].indexOf(String(me.role)) !== -1;
}

/** The areas of app.can_edit this module answers for (the schema check asks each one). */
export const AREAS = Object.freeze(Object.keys(EDIT).concat(Object.keys(RULES)));

export function seesPrices(me) { return !!me && (me.role === "admin" || !!me.can_see_prices); }

/** app.can_financials(): map/ledger.js seesLedger says the same; it is said here again because no money module may be
    part of what a crew phone loads. */
export function seesMoney(me) { return signedIn(me) && (me.role === "admin" || !!me.can_see_financials); }

const READS = Object.freeze({
  prices: function (me) { return signedIn(me) && seesPrices(me); },
  money: seesMoney,
  notes: function (me) { return signedIn(me) && seesPrices(me); },
  facts: function (me) { return can(me, "activity"); },              // project_facts: the office and leads
});

/** May this person read that? ("prices", "money", "notes", "facts") */
export function reads(me, what) { return own(READS, what) && READS[what](me); }
