/* What may be published, and when (tools/publish-check.mjs' two new rules, tools/ready.mjs, tools/publish.mjs; DCR
   Desktop 2 docs/PORTAL-PARITY.md §11.0, §14 "A public repository"). Every number below that the check must find is put
   together while running, so this file holds none. Nothing here pushes, and no remote is ever asked. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { find, check, madeUpPhone, madeUpJob } from "../tools/publish-check.mjs";
import { GROUPS, ARGS, TWO_AT_ONCE, NO_ANSWER, commands, verdict, missing, notRunHere, readReady, readyFile } from "../tools/ready.mjs";
import { refusals, gather, cacheNumber } from "../tools/publish.mjs";

const ROOT = new URL("../", import.meta.url);
const kinds = (t, allow) => find(t, allow).filter((h) => h.kind === "phone" || h.kind === "job").map((h) => h.kind);
const area = "8" + "05", ex = "2" + "34", last = "01" + "99";      // made up here, joined only while this runs

test("a phone number is found as people, links and records write it; one with 555 passes; plain numbers in a row are not one", () => {
  for (const t of ["(" + area + ") " + ex + "-" + last, area + "-" + ex + "-" + last, area + "." + ex + "." + last, "+1 " + area + " " + ex + " " + last, "+1" + area + ex + last,
    "tel:" + area + ex + last, "tel:+1" + area + ex + last, "sms:" + area + ex + last, '"phone": "' + area + ex + last + '"', "cell_phone='" + area + ex + last + "'", "1-" + area + "-" + ex + "-" + last]) {
    assert.deepEqual(kinds("Call " + t + " today"), ["phone"], t);
  }
  for (const t of ["(555) 010-0199", "555-010-0199", "(" + area + ") 555-0199", area + "-555-0199", "tel:" + area + "5550199", "+1 " + area + " 555 0199", "phone: '" + area + "5550199'",
    "at 390 820 1440 px", "2026-12-26 to 2027-01-02", "10.0.26300", "v2.36.1", "0 0 24 24", "11111111-1111-4111-8111-111111111111", "id " + area + ex + last, "000-000-0000"]) {
    assert.deepEqual(kinds(t), [], t);
  }
  assert.equal(madeUpPhone("1 (" + area + ") 555-0123"), true);
  assert.deepEqual(kinds("(" + area + ") " + ex + "-" + last, { phones: [area + ex + last] }), [], "the company's own number, already public");
});

test("a job number of the company's shape is found; the made-up ones and the sandbox pass; colours, ids and sheet words are not one", () => {
  const job = (n) => "A" + n;
  for (const n of ["1" + "23", "3" + "28", "0" + "45"]) assert.deepEqual(kinds("job " + job(n) + " and " + job(n) + "-CO2, (" + job(n) + ")"), ["job", "job", "job"], n);
  for (const t of ["A000", "A000T1", "A267", "A267-CO1", "A901", "A999", "BA" + "123", job("1234"), job("12"), job("123") + "ef", "a" + "123", "A0" + "01C002_261112.CRM", "A0" + "01_11121015_C001.braw"]) assert.deepEqual(kinds("x " + t + " y"), [], t);
  // with a number sign it is a job all the same; six or eight signs of a colour are a colour
  for (const t of ["#" + job("123"), "(#" + job("123") + ")", "#" + job("123") + "-CO1"]) assert.deepEqual(kinds("x " + t + " y"), ["job"], t);
  for (const t of ["#" + job("123") + "0F", "#" + job("123") + "EF", "#" + job("123") + "EF80", "#" + job("123") + "ef"]) assert.deepEqual(kinds("x " + t + " y"), [], t);
  assert.equal(madeUpJob("A9" + "00") && madeUpJob("A000") && madeUpJob("A267") && !madeUpJob("A" + "268"), true);
});

test("the eight groups: every one has a command; a new walk is found by its name; what cannot run is not run, never green", () => {
  assert.deepEqual(GROUPS.map((g) => g.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  const files = readdirSync(new URL("tools/", ROOT));
  const list = commands(files, { base: "origin/main", repo: "R", commit: "C", chrome: "" });
  for (const g of GROUPS) assert.ok(list.some((c) => c.groups.includes(g.n)), "group " + g.n);
  for (const f of files.filter((x) => /^e2e-.*\.mjs$/.test(x))) assert.equal(list.filter((c) => c.args[0] === "tools/" + f).length, 1, f);
  for (const f of Object.keys(ARGS).concat(TWO_AT_ONCE, NO_ANSWER)) assert.ok(files.includes(f), f + " is gone from tools/");
  assert.deepEqual(commands(files.concat("e2e-pp9.mjs", "e2e-pp9-pglite.mjs"), { base: "b", repo: "R", commit: "C" }).filter((c) => /pp9/.test(c.id)).map((c) => [c.id, c.groups]), [["e2e-pp9-pglite", [4]], ["e2e-pp9", [5]]]);
  // e2e-demo: every walk it can run inside is switched off here, or it would run twice
  const demo = readFileSync(new URL("tools/e2e-demo.mjs", ROOT), "utf8");
  const inside = Array.from(demo.matchAll(/arg\("(--p\w+)",/g), (m) => m[1]);
  assert.ok(inside.length >= 12);
  for (const a of inside) assert.equal(ARGS["e2e-demo.mjs"][ARGS["e2e-demo.mjs"].indexOf(a) + 1], "none", a);

  const all = list.map((c) => ({ id: c.id, groups: c.groups, state: "green" }));
  assert.equal(verdict(all).green, true);
  const one = (id, state) => verdict(all.map((r) => (r.id === id ? Object.assign({}, r, { state, why: "x" }) : r)));
  const s = one("schema", "not run");
  assert.deepEqual([s.green, s.groups[2].state, s.groups[2].why], [false, "not run", "schema: x"]);
  const p = one("e2e-pp1", "red");
  assert.deepEqual([p.green, p.groups[4].state, p.groups[6].state, p.groups[0].state], [false, "red", "red", "green"]);
  assert.equal(verdict([]).green, false, "nothing ran");
  const lack = missing({}, "");
  assert.ok(lack.desktop && lack.pglite);
});

test("the publishing machine runs the tests, then says which groups it did not run; the result file is never committed", () => {
  const yml = readFileSync(new URL(".github/workflows/pages.yml", ROOT), "utf8").replace(/\r\n/g, "\n");
  assert.match(yml, /run: node --test\n\s+- name: [^\n]+\n\s+run: node tools\/ready\.mjs --not-run-here\n/);
  const said = notRunHere();
  for (const n of [3, 4, 5, 6, 7, 8]) assert.match(said, new RegExp("\\n  " + n + "\\. "));
  assert.doesNotMatch(said, /\n {2}[12]\. /);
  assert.match(readFileSync(new URL(".gitignore", ROOT), "utf8"), /^\.ready\/$/m);
});

const READY = (o) => Object.assign({ commit: "c", base: "b", green: true, groups: [] }, o);
const FACTS = (o) => Object.assign({ parents: ["b"], base: "b", files: ["site/js/x.js", "site/sw.js"], cacheBefore: 11, cacheNow: 13, ready: READY(), findings: [] }, o);

test("a commit may go only as one commit on what is live, green, with the next cache name and nothing private in it", () => {
  assert.deepEqual(refusals(FACTS()), []);
  const one = (o, re) => { const r = refusals(FACTS(o)); assert.equal(r.length, 1, JSON.stringify(r)); assert.match(r[0], re); };
  one({ parents: ["x"] }, /not one commit on top of what is live/);
  one({ parents: ["b", "x"] }, /not one commit/);
  one({ ready: null }, /has not run on this commit/);
  one({ ready: READY({ base: "older" }) }, /another base/);
  one({ ready: READY({ green: false, groups: [{ n: 3, state: "not run", why: "schema: PGLITE_DIR" }, { n: 1, state: "green" }] }) }, /not green: 3\. not run \(schema: PGLITE_DIR\)$/);
  one({ cacheNow: 11 }, /cache name did not go up: site\/sw\.js says v11, live is v11/);
  one({ cacheNow: 10 }, /did not go up/);                                  // a roll back under the old name
  one({ cacheNow: null }, /did not go up/);
  one({ files: ["site/js/x.js"], cacheNow: 11 }, /did not go up/);
  one({ findings: [{}, {}] }, /found 2 things/);
  assert.deepEqual(refusals(FACTS({ files: ["tests/x.test.mjs"], cacheNow: 11 })), [], "tests only: the site and its name stay");
  assert.equal(cacheNumber('/* c */\nconst CACHE = "dcr-portal2-v13";\n'), 13);
  assert.equal(cacheNumber("nothing"), null);
  assert.equal(cacheNumber(readFileSync(new URL("site/sw.js", ROOT), "utf8").replace(/\r\n/g, "\n")) > 11, true);
});

const hasGit = (() => { try { execFileSync("git", ["--version"], { stdio: "ignore" }); return true; } catch (e) { return false; } })();

test("read from a repository: the changed files, both cache names, the green file of exactly this commit, what must not be public", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "dcr2-publish-test-"));
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=Sam Rivera", "-c", "user.email=sam@example.com", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const put = (p, t) => { mkdirSync(join(dir, p, ".."), { recursive: true }); writeFileSync(join(dir, p), t); };
  try {
    git("init", "-q", "-b", "main");
    put("site/sw.js", 'const CACHE = "dcr-portal2-v11";\n');
    put("site/js/config.js", 'phone: "(' + area + ") " + ex + "-" + last + '"\n');
    git("add", "."); git("commit", "-q", "-m", "live");
    const base = git("rev-parse", "HEAD");
    put("site/sw.js", 'const CACHE = "dcr-portal2-v13";\n');
    put("site/js/x.js", 'const office = "' + area + "-" + ex + "-" + last + '";\n');
    git("add", "."); git("commit", "-q", "-m", "new");
    const commit = git("rev-parse", "HEAD");
    let f = gather(dir, "HEAD", base);
    assert.deepEqual([f.commit, f.parents, f.files, f.cacheBefore, f.cacheNow, f.ready, f.findings.length], [commit, [base], ["site/js/x.js", "site/sw.js"], 11, 13, null, 0]);
    assert.match(refusals(f).join(), /has not run on this commit/);
    mkdirSync(join(dir, ".ready"));
    writeFileSync(readyFile(dir, commit), JSON.stringify(READY({ commit, base })));
    assert.deepEqual(refusals(gather(dir, commit, base)), []);
    // a later commit is not covered by the file of the one before, and is not one commit on the base
    put("site/js/x.js", "const office = 1; // job A" + "268, call " + area + "-" + ex + "-0" + "188\n");
    git("add", "."); git("commit", "-q", "-m", "more");
    f = gather(dir, "HEAD", base);
    assert.equal(readReady(dir, f.commit), null);
    assert.deepEqual(f.findings.map((h) => h.kind).sort(), ["job", "phone"]);
    assert.equal(refusals(f).length, 3);
    assert.deepEqual(check({ repo: dir, base, branch: "HEAD" }).findings.map((h) => h.kind + (h.removedBy ? " removed" : "")).sort(), ["job", "phone"], "one by one too");
    writeFileSync(readyFile(dir, f.commit), JSON.stringify(READY({ commit, base })));
    assert.equal(readReady(dir, f.commit), null, "a file of another commit is no answer");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
