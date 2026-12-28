// The project page's tabs (site/js/map/project-tabs.js; DCR Desktop 2 docs/PORTAL-PARITY.md §3.1, §3.4): Desktop 2's
// names in Desktop 2's order, compared with its workspace.py when it is beside this repo; who sees which; and every old
// address - bookmarks, printed links, the assistant's answers, the links in this site's own pages - opening what it
// always meant, for each role, with the new words written back. Made-up people only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  TABS, SIDE_SECTIONS, NOT_YET, MONEY_PARTS, DESKTOP_ALIASES, OLD_WORDS, COST_WORDS, OWN_WORDS,
  tabKey, tabRow, sideRow, thumbPlaces, openFrom, writeWords, movedText, frameOf, mayPin, sideWidth, PHONE, WIDE, PIN_FROM, PAGE_LEAST, SIDE_WIDTHS,
} from "../site/js/map/project-tabs.js";
import { reads } from "../site/js/map/rights.js";
import { PKEYS } from "../site/js/expense-filter.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(HERE, "..", "site");
const D2 = path.resolve(process.env.DCR_DESKTOP2_DIR || path.join(HERE, "..", "..", "DCR Desktop 2"));
const WORKSPACE = path.join(D2, "dcrdesk", "ui", "pages", "project", "workspace.py");
const noDesktop = !existsSync(WORKSPACE) && "DCR Desktop 2 is not on this PC (DCR_DESKTOP2_DIR)";

/* ── the people: what each may see ─────────────────────────────────── */
const PEOPLE = {
  admin: { role: "admin" },
  approver: { role: "manager", can_see_prices: true, can_see_financials: true, can_approve_payments: true },
  "manager with prices": { role: "manager", can_see_prices: true },
  manager: { role: "manager" },
  accountant: { role: "accountant", can_see_financials: true },
  lead: { role: "lead" },
  "lead with prices": { role: "lead", can_see_prices: true },
  field: { role: "field" },
  "view-only": { role: "viewer" },
};
const seesOf = (key) => { const me = Object.assign({ active: true }, PEOPLE[key]); return { money: reads(me, "money"), prices: reads(me, "prices"), facts: reads(me, "facts") }; };

/* ── Desktop 2's own lists ─────────────────────────────────────────── */
function specs(src, name) {
  const block = new RegExp("^" + name + ": [^=]*= \\(\\n([\\s\\S]*?)^\\)", "m").exec(src);
  assert.ok(block, name + " in workspace.py");
  return Array.from(block[1].matchAll(/TabSpec\("([a-z]+)", "([^"]+)"/g)).map((m) => [m[1], m[2]]);
}

test("the names and their order are Desktop 2's (workspace.py TABS + MAIL_TABS, SIDE_SECTIONS), its aliases word for word", { skip: noDesktop }, () => {
  const src = readFileSync(WORKSPACE, "utf8").replace(/\r\n/g, "\n");
  assert.deepEqual(TABS.map((t) => [t.key, t.title]), specs(src, "TABS").concat(specs(src, "MAIL_TABS")));
  assert.deepEqual(SIDE_SECTIONS.map((t) => [t.key, t.title]), specs(src, "SIDE_SECTIONS"));
  const block = /^TAB_ALIASES = \{\n([\s\S]*?)^\}/m.exec(src)[1];
  const theirs = Object.fromEntries(Array.from(block.matchAll(/"([a-z]+)": "([a-z]+)"/g)).map((m) => [m[1], m[2]]));
  assert.deepEqual(Object.assign({}, DESKTOP_ALIASES), theirs);
});

test("Activity and Open tasks stand beside the page, not in the tab row; Project notes and Facts are named as still to come and drawn nowhere", () => {
  assert.deepEqual(NOT_YET, ["notes", "facts"]);
  for (const key of Object.keys(PEOPLE)) {
    const sees = seesOf(key), row = tabRow(sees), side = sideRow(sees);
    assert.deepEqual(side, [{ key: "activity", title: "Activity", short: "Activity" }, { key: "tasks", title: "Open tasks", short: "Tasks" }], key);
    for (const list of [row, side, thumbPlaces(PEOPLE[key].role, sees)]) assert.ok(!list.some((t) => NOT_YET.includes(t.key)), key + ": nothing that is not there");
    assert.ok(!row.some((t) => SIDE_SECTIONS.some((s) => s.key === t.key)), key + ": no section in the row");
  }
  for (const word of ["facts", "checklist", "info", "notes", "Project notes"]) {
    for (const at of [{ tab: word }, { side: word }]) {
      assert.deepEqual(openFrom(at, seesOf("admin")), { tab: "overview", side: "", part: "", why: "" }, "a section to come: the Overview, and nothing announced");
    }
  }
});

test("who sees which tab: Money and Invoices with “Sees financials” only, everything else for everyone", () => {
  const all = ["overview", "estimates", "takeoffs", "money", "invoices", "journal", "files", "email"];
  const money = ["admin", "approver", "accountant"];
  for (const key of Object.keys(PEOPLE)) {
    const want = all.filter((k) => money.includes(key) || (k !== "money" && k !== "invoices"));
    assert.deepEqual(tabRow(seesOf(key)).map((t) => t.key), want, key);
  }
  assert.deepEqual(tabRow({}).map((t) => t.key).includes("money"), false);
  assert.deepEqual(tabRow(null).map((t) => t.key).includes("invoices"), false);
});

/* ── every old address, for each role ──────────────────────────────── */
// [address words, the tab or the section for the ones who see money, part, the tab for the others (none: the same)]
const OLD = [
  ["", "overview"], ["tab=overview", "overview"], ["tab=details", "overview"],
  ["tab=estimate", "estimates"], ["tab=estimates", "estimates"], ["tab=items", "estimates"], ["tab=co", "estimates"], ["tab=changeorders", "estimates"],
  ["tab=takeoff", "takeoffs"], ["tab=takeoffs", "takeoffs"],
  ["tab=log", "activity"], ["tab=logs", "activity"], ["tab=history", "activity"], ["tab=log&log=77", "activity"],
  ["tab=journal", "journal"], ["tab=mailing", "email"], ["tab=email", "email"],
  ["tab=files", "files"], ["tab=documents", "files"], ["tab=files&folder=photos", "files"],
  ["tab=tasks", "tasks"], ["tab=tasks&task=9", "tasks"],
  ["tab=expenses", "money", "costs", "overview"], ["tab=costs", "money", "costs", "overview"],
  ["tab=expenses&group=Deck&range=custom&from=2026-10-01&to=2026-10-31&q=lumber&sort=cost&dir=-1", "money", "costs", "overview"],
  ["tab=payments", "money", "bills", "overview"], ["tab=bills", "money", "bills", "overview"], ["tab=quotes", "money", "bills", "overview"],
  ["tab=invoice", "invoices", "", "overview"], ["tab=invoices", "invoices", "", "overview"],
  ["tab=nonsense", "overview"], ["tab=__proto__", "overview"], ["tab=constructor", "overview"],
  // the words the page writes now
  ["tab=money", "money", "bills", "overview"], ["tab=money&part=costs", "money", "costs", "overview"],
  ["side=activity", "activity"], ["side=tasks", "tasks"], ["tab=files&side=tasks", "tasks", "", undefined, "files"], ["tab=money&part=costs&side=activity", "activity", "costs", undefined, "money"],
];
const isSide = (key) => SIDE_SECTIONS.some((s) => s.key === key);
const wordsOf = (q) => { const p = new URLSearchParams(q); return { tab: p.get("tab"), side: p.get("side"), part: p.get("part") }; };

test("every old address opens what it always meant, for each role; who may not see it is on the Overview and is told why", () => {
  for (const key of Object.keys(PEOPLE)) {
    const sees = seesOf(key);
    const row = tabRow(sees).map((t) => t.key);
    for (const [q, place, part, otherwise, under] of OLD) {
      const got = openFrom(wordsOf(q), sees);
      const asked = isSide(place) ? under || "overview" : place;
      const want = !sees.money && (otherwise || asked === "money") ? "overview" : asked;
      assert.equal(got.tab, want, key + ": ?" + q);
      assert.equal(got.side, isSide(place) ? place : "", key + ": ?" + q + " beside it");
      assert.equal(got.part, want === "money" ? part : "", key + ": ?" + q + " part");
      assert.ok(row.includes(got.tab), key + ": ?" + q + " opens a tab that is drawn");
      if (want !== asked) assert.match(got.why, /Sees financials/, key + ": ?" + q + " says why");
      else assert.equal(got.why, "", key + ": ?" + q + " nothing to explain");
    }
  }
});

test("the page writes the new words back; opening them again opens the same place (and no old word is left)", () => {
  const sees = seesOf("admin");
  for (const [q] of OLD) {
    const p = new URLSearchParams("id=7&" + q);
    const open = openFrom(wordsOf(q), sees);
    writeWords(p, open);
    assert.equal(p.get("id"), "7");
    const again = openFrom(wordsOf(p.toString()), sees);
    assert.deepEqual([again.side, again.part, again.tab], [open.side, open.part, open.tab], "?" + q + " -> ?" + p);
    const tab = p.get("tab");
    assert.ok(tab === null || TABS.some((t) => t.key === tab), "?" + q + ": tab=" + tab + " is one of the names");
    assert.ok(["activity", "tasks", null].includes(p.get("side")));
  }
  const said = (q) => writeWords(new URLSearchParams("id=7&" + q), openFrom(wordsOf(q), sees)).toString();
  assert.equal(said("tab=estimate"), "id=7&tab=estimates");
  assert.equal(said("tab=log&log=77"), "id=7&log=77&side=activity");
  assert.equal(said("tab=payments"), "id=7&tab=money");
  assert.equal(said("tab=mailing"), "id=7&tab=email");
  assert.equal(said("tab=files&side=tasks"), "id=7&tab=files&side=tasks");
  assert.equal(said("tab=overview"), "id=7");
});

test("the costs' filter stays with the costs: kept under Money's Costs, gone from every other place's address (an address holds no words)", () => {
  assert.deepEqual(COST_WORDS, PKEYS, "the filter's own words (js/expense-filter.js)");
  const sees = seesOf("accountant");
  const q = "tab=expenses&group=Deck&range=custom&from=2026-10-01&to=2026-10-31&q=lumber&sort=cost&dir=-1";
  const p = writeWords(new URLSearchParams("id=7&" + q), openFrom(wordsOf(q), sees));
  assert.equal(p.get("q"), "lumber");
  assert.equal(p.get("group"), "Deck");
  assert.equal(p.get("part"), "costs");
  assert.equal(writeWords(new URLSearchParams(p), { tab: "money", part: "costs", side: "activity" }).get("q"), "lumber", "a section beside the costs leaves their filter alone");
  for (const open of [{ tab: "money", part: "bills", side: "" }, { tab: "files", part: "", side: "" }, { tab: "overview", part: "", side: "activity" }]) {
    const left = writeWords(new URLSearchParams(p), open);
    for (const k of COST_WORDS) assert.equal(left.get(k), null, open.tab + ": " + k);
  }
  // somebody without the switch who follows a filtered link keeps none of it either
  const other = writeWords(new URLSearchParams("id=7&" + q), openFrom(wordsOf(q), seesOf("field")));
  assert.equal(other.toString(), "id=7");
});

test("a place's own words go when another one is opened, and stay while it is", () => {
  const all = "id=7&item=5&estimate=2&takeoff=3&invoice=4&folder=photos&log=77&task=9&bill=6";
  for (const place of Object.keys(OWN_WORDS)) {
    const p = writeWords(new URLSearchParams(all), isSide(place) ? { tab: "overview", side: place, part: "" } : { tab: place, side: "", part: "" });
    for (const other of Object.keys(OWN_WORDS)) {
      for (const k of OWN_WORDS[other]) {
        if (new URLSearchParams(all).get(k) === null) continue;
        assert.equal(p.get(k) !== null, other === place, place + " open: " + k);
      }
    }
  }
  const both = writeWords(new URLSearchParams(all), { tab: "files", side: "tasks", part: "" });
  assert.equal(both.toString(), "id=7&folder=photos&task=9&tab=files&side=tasks", "a tab and the section beside it keep their own words");
});

test("a title, a key or an alias in any case is understood; a word nobody knows is itself", () => {
  for (const [said, key] of [["Estimates", "estimates"], ["Change orders", "estimates"], ["LOG", "activity"], ["E-mail", "email"], ["Open tasks", "tasks"],
    ["Mailing", "email"], ["project notes", "notes"], ["whatever", "whatever"], [null, ""], ["", ""]]) assert.equal(tabKey(said), key, String(said));
  assert.deepEqual(Object.keys(OLD_WORDS), ["mailing"]);
  assert.deepEqual(MONEY_PARTS.map((p) => p.title), ["Bills", "Costs"]);
});

test("every link of this site into a project page opens a tab, by a word the page knows", () => {
  const files = [];
  (function walk(dir) {
    for (const f of readdirSync(dir)) {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) { if (f !== "takeoff") walk(p); } else if (/\.(m?js|html)$/.test(f)) files.push(p);
    }
  })(SITE);
  const known = new Set(TABS.map((t) => t.key).concat(SIDE_SECTIONS.map((t) => t.key), Object.keys(DESKTOP_ALIASES), Object.keys(OLD_WORDS)));
  let seen = 0;
  for (const f of files) {
    const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
    for (const line of src.split("\n")) {
      if (!line.includes("project.html")) continue;
      for (const m of line.matchAll(/(?:&(?:amp;)?|\b)(tab|side)(?:=|: ")([a-z]+)/g)) {
        seen += 1;
        assert.ok(known.has(m[2]), path.relative(SITE, f) + ": " + m[0]);
        const open = openFrom({ [m[1]]: m[2] }, seesOf("admin"));
        assert.ok(open.side || open.tab !== "overview", path.relative(SITE, f) + ": " + m[0] + " opens its place");
      }
    }
  }
  assert.ok(seen >= 12, "the links were found (" + seen + ")");
});

test("what moved is said in one sentence or two; money is named only to people who see it", () => {
  assert.match(movedText(false), /Activity \(the log\)/);
  assert.ok(!/Money|Invoices|Expenses|Payments/.test(movedText(false)));
  assert.match(movedText(true), /Expenses and Payments are together in Money/);
  assert.match(movedText(false, true), /at the bottom of the screen/);
  assert.match(movedText(false, false), /beside the page/);
});

test("the thumb's four places by a person's work; a place without a right, or still to come, goes to Files, then to Journal", () => {
  const of = (key) => thumbPlaces(PEOPLE[key].role, seesOf(key));
  for (const key of ["admin", "approver", "manager with prices", "manager", "accountant"]) assert.deepEqual(of(key).map((p) => p.title), ["Activity", "Files", "Tasks", "Journal"], key);
  for (const key of ["lead", "lead with prices", "field", "view-only"]) assert.deepEqual(of(key).map((p) => p.title), ["Files", "Journal", "Tasks", "Activity"], key);
  for (const key of Object.keys(PEOPLE)) {
    const places = of(key);
    assert.equal(new Set(places.map((p) => p.key)).size, 4, key + ": four different ones");
    for (const p of places) {
      const open = openFrom({ [p.side ? "side" : "tab"]: p.key }, seesOf(key));
      assert.equal(p.side ? open.side : open.tab, p.key, key + ": " + p.key + " opens");
    }
  }
  assert.equal(thumbPlaces("", null).length, 4, "a role nobody knows: the crew's");
});

test("a phone, a tablet, a small laptop, a wide window: where a section stands, and how much stays for the page", () => {
  assert.deepEqual([320, 375, 699].map((w) => frameOf(w, true)), ["sheet", "sheet", "sheet"], "a pin says nothing on a phone");
  assert.deepEqual([700, 820, 1024, 1259].map((w) => frameOf(w, true)), ["drawer", "drawer", "drawer", "drawer"]);
  assert.deepEqual([1260, 1499].map((w) => [frameOf(w, false), frameOf(w, true)]), [["drawer", "beside"], ["drawer", "beside"]]);
  assert.deepEqual([1500, 1920].map((w) => frameOf(w, false)), ["beside", "beside"]);
  assert.deepEqual([PHONE, PIN_FROM, WIDE, 1259, 1499].map(mayPin), [false, true, false, false, true]);
  for (let w = PIN_FROM; w <= 2000; w += 10) for (const chosen of SIDE_WIDTHS) {
    const got = sideWidth(w, chosen, "beside");
    assert.ok(w - got >= PAGE_LEAST && got >= SIDE_WIDTHS[0] && got <= chosen, w + " px, " + chosen + " -> " + got);
  }
  assert.equal(sideWidth(1600, 480, "beside"), 480);
  assert.equal(sideWidth(820, 480, "drawer"), 400, "over the page: one width");
  assert.equal(sideWidth(1600, "x", "beside"), 400);
});

test("the page draws the row, the sections and the thumb's bar from here, and from nowhere else", () => {
  const js = readFileSync(path.join(SITE, "js", "pages", "project.js"), "utf8"), html = readFileSync(path.join(SITE, "project.html"), "utf8");
  assert.match(js, /places: thumbPlaces\(ctx\.me\.role, sees\)/);
  assert.match(js, /const row = sideRow\(sees\)/);
  for (const id of ["pjTabs", "pjSides", "pjPanes", "pjSide", "pjBar"]) assert.equal(html.split('id="' + id + '"').length, 2, id);
  assert.ok(!/data-tab="|data-side="/.test(html), "no tab and no section is written in the page's markup");
  assert.ok(!/id="(?:pjSave|pjNew|recModal|noteModal)"/.test(html), "“Save now” and “+ New project” left the header; the capture bar brings its own dialogs");
});
