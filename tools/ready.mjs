#!/usr/bin/env node
/* DCR Portal 2 — is this commit ready to publish? (development only; DCR Desktop 2 docs/PORTAL-PARITY.md §11.0 "One
   command for all of it")

     DCR_DESKTOP2_DIR=<DCR Desktop 2> PGLITE_DIR=<folder with node_modules/@electric-sql/pglite> \
       node tools/ready.mjs [<commit>] [--base origin/main] [--only tests,schema,...] [--chrome <path>] [--logs <dir>] [--keep]
     node tools/ready.mjs --list            what it would run here, and what is missing for it
     node tools/ready.mjs --not-run-here    for the machine that publishes: which groups it does not run

   A push to main IS the publish, and the machine that does it runs `node --test` alone. This command runs all eight
   groups of tests on an LF copy of the exact commit (git archive with core.autocrlf off, in a new temp folder: the
   publishing machine is Linux; what is not committed is not in it) and writes .ready/<commit>.json (never committed:
   .gitignore). tools/publish.mjs pushes no commit without a green one.

   GREEN means every group ran and passed. A group that could not run (no DCR Desktop 2, no PGlite, no browser) is "not
   run" and the commit is not green: it is never taken for passed. --only runs some of the commands, for the work on the
   way; its result is written too and is never green. One command after another: this PC is shared.

   A new walk (tools/e2e-*.mjs) and a new walk on the real rules (tools/e2e-*-pglite.mjs) are found by their names; a
   walk that needs arguments of its own gets them in ARGS. Desktop 2's own suite belongs to that repository: it is run
   there when a file of it changed, and this command says so. Nothing here talks to Supabase or to GitHub. */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The eight groups of §11.0. ci: the publishing machine's `node --test` covers it. */
export const GROUPS = Object.freeze([
  { n: 1, name: "Rules: the pure modules over the shared case files", ci: true },
  { n: 2, name: "Requests: each repo function's exact request, a stale version, a refusal, a lost answer", ci: true },
  { n: 3, name: "Rights: the page's own requests on DCR Desktop 2's real migrations, as each made-up person" },
  { n: 4, name: "Pages over the real migrations in memory" },
  { n: 5, name: "Walks in a browser: phone, tablet, desk, light and dark" },
  { n: 6, name: "Two at once: the same record open in two sessions" },
  { n: 7, name: "No answer at all: requests never answered, a slow line, just after a publish" },
  { n: 8, name: "The site guard, what a push would publish, an LF copy of the exact commit", ci: "the site guard only" },
].map(Object.freeze));

/** A walk's own arguments; without a line here: --shots none. (e2e-demo runs other walks inside it: each runs by itself) */
export const ARGS = Object.freeze({
  "e2e-boot1.mjs": [],
  "e2e-demo.mjs": ["--shots", "none", "--p2", "none", "--p3", "none", "--p6", "none", "--p5pm", "none", "--p5est", "none", "--p5ledger", "none", "--p5books", "none",
    "--p5pglite", "none", "--p5lists", "none", "--p5sales", "none", "--p5sub", "none", "--p5cpglite", "none"],
});
/** The walks that also hold the same record open in two sessions, and the ones on a line that does not answer. */
export const TWO_AT_ONCE = Object.freeze(["e2e-demo.mjs", "e2e-p2.mjs", "e2e-p3.mjs", "e2e-p5c-sales.mjs", "e2e-p7-est.mjs"]);
export const NO_ANSWER = Object.freeze(["e2e-pp1.mjs"]);

/** Every command, in the order it runs: {id, groups, args (node's), needs}. files: the names in the copy's tools/. */
export function commands(files, o) {
  const walks = files.filter((f) => /^e2e-.*\.mjs$/.test(f)).sort();
  const real = walks.filter((f) => /-pglite\.mjs$/.test(f));
  const out = [
    { id: "publish-check", groups: [8], here: true, args: ["tools/publish-check.mjs", "--squash", "--base", o.base, "--repo", o.repo, o.commit], needs: [] },
    { id: "tests", groups: [1, 2, 8], args: ["--test"], needs: ["desktop"] },
    { id: "schema", groups: [3], args: ["tools/schema-check.mjs"], needs: ["desktop", "pglite"] },
  ];
  const chrome = o.chrome ? ["--chrome", o.chrome] : [];
  for (const f of real) out.push({ id: f.replace(/\.mjs$/, ""), groups: [4], args: ["tools/" + f, "--shots", "none", ...chrome], needs: ["desktop", "pglite", "browser"] });
  for (const f of walks.filter((x) => !real.includes(x))) {
    out.push({ id: f.replace(/\.mjs$/, ""), groups: [5].concat(TWO_AT_ONCE.includes(f) ? [6] : [], NO_ANSWER.includes(f) ? [7] : []),
      args: ["tools/" + f, ...(ARGS[f] || ["--shots", "none"]), ...chrome], needs: ["browser"] });
  }
  if (files.includes("check-pages.mjs")) out.push({ id: "check-pages", groups: [5], args: ["tools/check-pages.mjs", ...chrome], needs: ["browser"] });
  return out;
}

/** What the runs say about each group: green (every command of it ran and passed), red, or "not run". */
export function verdict(runs) {
  const groups = GROUPS.map((g) => {
    const mine = runs.filter((r) => r.groups.includes(g.n));
    const red = mine.filter((r) => r.state === "red"), missing = mine.filter((r) => r.state === "not run");
    return { n: g.n, name: g.name, state: red.length ? "red" : !mine.length || missing.length ? "not run" : "green",
      why: red.concat(missing).map((r) => r.id + (r.why ? ": " + r.why : "")).join("; ") };
  });
  return { groups, green: groups.every((g) => g.state === "green") };
}

/** Where a commit's file is: .ready/<commit>.json of this checkout. */
export function readyFile(repo, commit) { return join(repo, ".ready", commit + ".json"); }
/** The file of a commit, or null (none, unreadable, or another commit's). */
export function readReady(repo, commit) {
  try { const v = JSON.parse(readFileSync(readyFile(repo, commit), "utf8")); return v && v.commit === commit ? v : null; } catch (e) { return null; }
}

/** What the publishing machine says after its own tests. */
export function notRunHere() {
  const ran = GROUPS.filter((g) => g.ci === true).map((g) => g.n).join(" and ");
  return ["This machine ran `node --test`: groups " + ran + ", and of group 8 the site guard.", "Not run here:"]
    .concat(GROUPS.filter((g) => g.ci !== true).map((g) => "  " + g.n + ". " + g.name + (g.ci ? " (here: " + g.ci + ")" : "")))
    .concat(["They need DCR Desktop 2, PGlite or a browser: tools/ready.mjs runs all eight on the office PC, and tools/publish.mjs pushes no commit without a green result."])
    .join("\n");
}

const git = (repo, args, more) => execFileSync("git", ["-C", repo, ...args], Object.assign({ encoding: "utf8", maxBuffer: 1 << 30 }, more));

/** What is missing here for a command that needs it: {desktop, pglite, browser} -> why, or "". */
export function missing(env, chrome) {
  const D2 = env.DCR_DESKTOP2_DIR || "", PG = env.PGLITE_DIR || "";
  const browser = [chrome, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].some((p) => p && existsSync(p));
  return {
    desktop: D2 && existsSync(join(D2, "supabase", "migrations")) ? "" : "DCR_DESKTOP2_DIR names no DCR Desktop 2",
    pglite: PG && existsSync(join(PG, "node_modules", "@electric-sql", "pglite")) ? "" : "PGLITE_DIR names no folder with PGlite",
    browser: browser ? "" : "no Chrome or Edge found",
  };
}

function lfCopy(repo, commit) {
  const dir = mkdtempSync(join(tmpdir(), "dcr2-ready-"));
  const tar = join(dir, "commit.tar"), copy = join(dir, "copy");
  mkdirSync(copy);
  git(repo, ["-c", "core.autocrlf=false", "-c", "core.eol=lf", "archive", "--format=tar", "-o", tar, commit]);
  execFileSync("tar", ["-xf", "../commit.tar"], { cwd: copy });              // (a relative name: "C:" is a host to some tars)
  rmSync(tar);
  const cr = readdirSync(join(copy, "site", "js")).filter((f) => f.endsWith(".js") && readFileSync(join(copy, "site", "js", f), "utf8").includes("\r"));
  if (cr.length) throw new Error("the copy has CR line ends: " + cr.slice(0, 5).join(", "));
  return { dir, copy };
}

function main(argv) {
  const arg = (name, dflt) => { const i = argv.indexOf(name); return i === -1 ? dflt : argv[i + 1]; };
  if (argv.includes("--not-run-here")) { console.log(notRunHere()); return 0; }
  const REPO = fileURLToPath(new URL("../", import.meta.url)).replace(/[\\/]$/, "");
  const VALUES = ["--base", "--only", "--chrome", "--logs"];
  const rest = argv.filter((a, i) => !a.startsWith("--") && !VALUES.includes(argv[i - 1]));
  if (rest.length > 1) { console.error("usage: node tools/ready.mjs [<commit>] [--base <ref>] [--only a,b] [--chrome <path>] [--logs <dir>] [--keep] | --list | --not-run-here"); return 2; }
  const commit = git(REPO, ["rev-parse", "--verify", (rest[0] || "HEAD") + "^{commit}"]).trim();
  const base = arg("--base", "origin/main"), chrome = arg("--chrome", ""), only = arg("--only", "").split(",").filter(Boolean);
  const lack = missing(process.env, chrome);
  const list = (dir) => commands(readdirSync(dir), { base, repo: REPO, commit, chrome });
  if (argv.includes("--list")) {
    for (const c of list(join(REPO, "tools"))) {
      const why = c.needs.map((n) => lack[n]).filter(Boolean).join("; ");
      console.log("groups " + c.groups.join(",") + "  node " + c.args.join(" ") + (why ? "   [cannot run here: " + why + "]" : ""));
    }
    return 0;
  }
  const { dir, copy } = lfCopy(REPO, commit);
  const logs = resolve(arg("--logs", join(dir, "logs")));
  mkdirSync(logs, { recursive: true });
  console.log("ready: " + commit.slice(0, 7) + " on an LF copy in " + copy);
  const runs = [];
  const env = Object.assign({}, process.env);
  if (env.DCR_DESKTOP2_DIR) env.DCR_DESKTOP2_DIR = resolve(env.DCR_DESKTOP2_DIR);
  if (env.PGLITE_DIR) env.PGLITE_DIR = resolve(env.PGLITE_DIR);
  for (const c of list(join(copy, "tools"))) {
    const why = c.needs.map((n) => lack[n]).filter(Boolean).join("; ") || (only.length && !only.includes(c.id) ? "left out (--only)" : "");
    if (why) { runs.push({ id: c.id, groups: c.groups, state: "not run", why, seconds: 0 }); console.log("  not run  " + c.id + ": " + why); continue; }
    const t = Date.now();
    // (publish-check reads the repository's commits: this checkout's own copy of the tool; everything else runs in the copy)
    const r = spawnSync(process.execPath, c.args, { cwd: c.here ? REPO : copy, env, encoding: "utf8", maxBuffer: 1 << 30, timeout: 30 * 60000 });
    const text = String(r.stdout || "") + String(r.stderr || "");
    writeFileSync(join(logs, c.id + ".txt"), text);
    const passed = r.status === 0;
    const failed = text.split(/\r?\n/).filter((l) => /^\s*(FAIL|✖|not ok)\b|^FOUND /.test(l)).map((l) => l.trim().slice(0, 200)).slice(0, 5);
    runs.push({ id: c.id, groups: c.groups, state: passed ? "green" : "red", why: passed ? "" : failed.join(" | ") || "exit " + (r.status === null ? r.signal || "timeout" : r.status), seconds: Math.round((Date.now() - t) / 1000) });
    console.log((passed ? "  green    " : "  RED      ") + c.id + " (" + runs[runs.length - 1].seconds + " s)" + (passed ? "" : ": " + runs[runs.length - 1].why));
  }
  const v = verdict(runs);
  const result = { commit, base: git(REPO, ["rev-parse", "--verify", base + "^{commit}"]).trim(), at: new Date().toISOString(), node: process.version, green: v.green, groups: v.groups, runs };
  mkdirSync(join(REPO, ".ready"), { recursive: true });
  writeFileSync(readyFile(REPO, commit), JSON.stringify(result, null, 2) + "\n");
  for (const g of v.groups) console.log("  " + g.n + ". " + g.state.padEnd(8) + g.name + (g.why ? " - " + g.why : ""));
  console.log((v.green ? "GREEN" : "NOT GREEN") + ": " + readyFile(REPO, commit) + "\nlogs: " + logs +
    "\nDCR Desktop 2's own suite is not part of this: run it there when a file of that repository changed.");
  if (!argv.includes("--keep")) { try { rmSync(copy, { recursive: true, force: true }); } catch (e) { /* a file still open: the temp folder is cleaned by the system */ } }
  return v.green ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
