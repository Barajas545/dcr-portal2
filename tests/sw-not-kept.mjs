// The modules the project page can load that are NOT kept ahead on a phone (site/sw.js SHELL), each with its reason
// (DCR Desktop 2 docs/PORTAL-PARITY.md §6.4: "every module the project page can load is either on the worker's list or on
// a named list 'not kept' with its reason"). tests/core-sw.test.mjs follows every import of js/pages/project.js and
// fails for a module on neither list. Without signal such a part says that it could not come, with "Try again".
const MONEY = "money code: fetched only for people who see money, never kept ahead on a phone";
const EDITOR = "the estimate editor: only an Estimator's page fetches it, and nothing of an estimate is saved without a connection";

export const NOT_KEPT = Object.freeze({
  // Money and Invoices
  "js/pages/project-money.js": MONEY,
  "js/pages/project-invoices.js": MONEY,
  "js/pages/project-payments.js": MONEY,
  "js/pages/project-expenses.js": MONEY,
  "js/pages/expense-dialog.js": MONEY,
  "js/repo/ledger.js": MONEY,
  "js/repo/list-names.js": MONEY + " (the names in their lists)",
  "js/repo/_rows.js": MONEY + " (the ledger's reading of long lists)",
  "js/map/ledger.js": MONEY,
  "js/map/payments.js": MONEY,
  "js/map/books.js": MONEY,
  "js/map/cost-form.js": MONEY,
  "js/expense-filter.js": MONEY,
  "js/pages/file-drop.js": MONEY + " (a bill's or a receipt's document)",
  "js/pages/file-viewer.js": MONEY + " (a bill's or a receipt's document)",
  // the Estimates tab's editor
  "js/pages/project-estimate-edit.js": EDITOR,
  "js/pages/est-sheet.js": EDITOR,
  "js/repo/estimate-edit.js": EDITOR,
  "js/map/estimate-edit.js": EDITOR,
  "js/map/masked-form.js": EDITOR + " (also the forms of The Books)",
  // the admin's
  "js/pages/onedrive-selftest.js": "the admin's OneDrive self-test: fetched by a tap on the test project only",
});
