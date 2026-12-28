/* Amounts typed into words: one table by name (site/js/map/shown-words.js; DCR Desktop 2 docs/PORTAL-PARITY.md §5.4,
   §11.1 PP1a). Fails for a kind of words nobody decided, and for a project page part that hides amounts on its own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { WORDS, shownWords, wordsAsTyped } from "../site/js/map/shown-words.js";
import { maskAmounts } from "../site/js/money-mask.js";
import { scrubMoney } from "../site/js/scrub-money.js";

const SITE = new URL("../site/", import.meta.url);
const files = readdirSync(new URL("js/", SITE), { recursive: true }).map((f) => "js/" + String(f).replace(/\\/g, "/")).filter((f) => f.endsWith(".js"));
const code = (rel) => readFileSync(new URL(rel, SITE), "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("the table is the contract's: who hides, by which rule", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, v.by + " " + v.rule + (v.left ? " left out" : "")])), {
    estimate: "database wide", takeoff: "database wide", suggestion: "database wide left out", library: "page wide left out", "line elsewhere": "page wide",
    invoice: "page wide", activity: "page $", task: "page $", journal: "page $", project: "page $", file: "page $", mail: "page $",
    "project note": "nobody $", quote: "nobody $",
  });
  for (const [k, v] of Object.entries(WORDS)) assert.ok(Object.isFrozen(v) && v.what, k);
});

test("the two rules are the ones Desktop 2 uses, and who sees prices reads what was typed", () => {
  const said = "Deposit $1,200 paid, balance 3,400; invoice 1042";
  assert.equal(shownWords("activity", false)(said), maskAmounts(said));
  assert.match(shownWords("activity", false)(said), /\(amount hidden\) paid, balance 3,400; invoice 1042/, "free text keeps the number of an invoice");
  assert.equal(shownWords("line elsewhere", false)(said), scrubMoney(maskAmounts(said)));
  assert.doesNotMatch(shownWords("line elsewhere", false)(said), /3,400|1,200/);
  assert.equal(shownWords("activity", true)(said), said);
  assert.equal(shownWords("activity", "yes")(said), maskAmounts(said), "only a real yes counts as the right");
  assert.equal(shownWords("activity", undefined)(said), maskAmounts(said));
  for (const k of Object.keys(WORDS)) for (const p of [true, false]) assert.equal(shownWords(k, p)(null), "", k);
  assert.equal(shownWords("project note", false)("anything"), "", "no row is read; and nothing is shown");
  assert.equal(shownWords("quote", true)(said), said);
  // what the database sent hidden stays as it came
  assert.equal(shownWords("estimate", false)("Beam [amount] (amount hidden)"), "Beam [amount] (amount hidden)");
});

test("names to choose from, and boxes to type in, only when they show as typed", () => {
  assert.equal(wordsAsTyped("library", "Hold-downs, deposit 400", false), false);
  assert.equal(wordsAsTyped("library", "Hold-downs HDU8", false), true);
  assert.equal(wordsAsTyped("library", "Hold-downs, deposit 400", true), true);
  assert.equal(wordsAsTyped("journal", null, false), true);
});

test("a kind of words that is not in the table is an error, not a text", () => {
  for (const k of ["notes", "", undefined, "constructor", "toString"]) assert.throws(() => shownWords(k, true), /no rule for the words/);
});

test("the project page asks by name: every name it uses is in the table, and no part of it hides amounts on its own", () => {
  const used = {};
  for (const f of files) for (const m of code(f).matchAll(/(?:ctx\.words|\bshownWords|\bwordsAsTyped)\(\s*(["'`])(.*?)\1/g)) (used[m[2]] = used[m[2]] || new Set()).add(f);
  assert.deepEqual(Object.keys(used).filter((k) => !WORDS[k]), []);
  assert.deepEqual(Object.keys(used).sort(), ["activity", "file", "invoice", "journal", "line elsewhere", "project", "task"], "(add the names a new part uses)");
  // a name put together while running could not be read by this test
  for (const f of files) assert.doesNotMatch(code(f).replace(/shownWords\(source, (ctx\.prices|prices|false)\)/g, ""), /ctx\.words\((?!\s*["'])/, f);
  const page = files.filter((f) => /^js\/pages\/(project|est-|patience|layers)/.test(f));
  assert.ok(page.length > 12);
  for (const f of page) assert.doesNotMatch(code(f), /maskAmounts|scrubMoney|maskFor|ctx\.mask\b|money-mask|scrub-money/, f + ": ctx.words(\"…\") instead");
});

test("who else imports the two rules: the rules' own modules and the pages of today; a new one uses the table", () => {
  const own = files.filter((f) => /maskAmounts|scrubMoney/.test(code(f)));
  assert.deepEqual(own.sort(), [
    "js/common2.js",                 // DCR2.maskAmounts, for pages that are not modules
    "js/map/estimate-edit.js", "js/map/estimates.js", "js/map/ledger.js",        // second lock over the database's answer; money pages
    "js/map/onedrive.js", "js/map/photo-files.js", "js/map/photo.js", "js/map/pm.js", "js/map/sales.js", "js/map/search.js", "js/map/shoots.js",
    "js/map/shown-words.js", "js/money-mask.js", "js/pages/shell.js", "js/scrub-money.js",
  ]);
});

const D2 = process.env.DCR_DESKTOP2_DIR;
test("the contract's table names the same rows (DCR_DESKTOP2_DIR)", { skip: !D2 || !existsSync(D2 + "/docs/PORTAL-PARITY.md") }, () => {
  const text = readFileSync(D2 + "/docs/PORTAL-PARITY.md", "utf8").replace(/\r\n/g, "\n");
  const part = /### 5\.4 [\s\S]*?(?=\n---|\n### |\n## )/.exec(text)[0];
  const rows = part.split("\n").filter((l) => /^\| (?!Words|-|\*\(PP3\)\*)/.test(l)).map((l) => l.split("|").slice(1, -1).map((x) => x.trim()));
  const count = {};
  for (const r of rows) { const by = /^the database/.test(r[1]) ? "database" : /^the page/.test(r[1]) ? "page" : "nobody"; const k = by + " " + (/^wide\b/.test(r[2]) ? "wide" : r[2] === "-" ? "-" : "$"); count[k] = (count[k] || 0) + 1; }
  // (a row marked with a later step, "*(PP3)*", comes with that step)
  assert.deepEqual(count, { "database wide": 2, "page wide": 3, "page $": rows.filter((r) => /^the page/.test(r[1]) && !/^wide\b/.test(r[2])).length, "nobody -": 1 });
  for (const w of ["estimates", "takeoff", "suggestions", "item library", "Progress chart", "invoice", "Activity", "tasks", "journal", "sent mail", "Project notes", "quote"]) assert.ok(part.includes(w), w);
});
