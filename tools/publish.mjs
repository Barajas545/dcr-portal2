#!/usr/bin/env node
/* DCR Portal 2 — the publish, with its conditions (development only; DCR Desktop 2 docs/PORTAL-PARITY.md §11.0).

     node tools/publish.mjs [<commit>] [--base origin/main]          says whether this commit may go, and pushes nothing
     node tools/publish.mjs [<commit>] --push                        the same, then pushes it to origin's main

   Pushing main IS the publish: it goes only on the owner's yes, never by itself. Refused:
     - the commit is not ONE commit on top of what is live (rebased, squashed);
     - tools/ready.mjs has no green result for exactly this commit, on exactly this base;
     - a file under site/ changed and site/sw.js has no new, higher cache name: phones would mix two versions under one
       name (its "ONE VERSION PER PAGE LOAD" goes by the name). A roll back takes the next name too, never an old one;
     - tools/publish-check.mjs finds something that must not be public.
   With --push, origin's main is read again first (git fetch), so a publish somebody made meanwhile is never written over
   (the push itself is a plain one: git refuses it when main moved). */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check, report } from "./publish-check.mjs";
import { readReady } from "./ready.mjs";

const CACHE = /^const CACHE = "dcr-portal2-v(\d+)";/m;
/** The number of the cache name in a sw.js text, or null. */
export function cacheNumber(text) { const m = CACHE.exec(String(text || "")); return m ? Number(m[1]) : null; }

/** Why this commit may not go: [] when it may.
    f: {parents, base, files (changed since the base), cacheBefore, cacheNow, ready, findings} */
export function refusals(f) {
  const out = [];
  if (f.parents.length !== 1 || f.parents[0] !== f.base) out.push("it is not one commit on top of what is live: rebase it and squash it (git merge --squash), then run tools/ready.mjs on the new commit");
  if (!f.ready) out.push("tools/ready.mjs has not run on this commit");
  else if (!f.ready.green) {
    out.push("its tests are not green: " + f.ready.groups.filter((g) => g.state !== "green").map((g) => g.n + ". " + g.state + (g.why ? " (" + g.why.slice(0, 160) + ")" : "")).join("; "));
  } else if (f.ready.base !== f.base) out.push("its tests ran against another base (" + String(f.ready.base).slice(0, 7) + "): run tools/ready.mjs again");
  if (f.files.some((p) => p.startsWith("site/")) && !(f.cacheNow !== null && f.cacheBefore !== null && f.cacheNow > f.cacheBefore)) {
    out.push("the site changed and its cache name did not go up: site/sw.js says v" + f.cacheNow + ", live is v" + f.cacheBefore);
  }
  if (f.findings.length) out.push("tools/publish-check.mjs found " + f.findings.length + " thing" + (f.findings.length === 1 ? "" : "s") + " that must not be public");
  return out;
}

const git = (repo, args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"] });
/** The facts refusals() goes by, read from the repository (read-only). */
export function gather(repo, commit, baseRef) {
  const sha = (ref) => git(repo, ["rev-parse", "--verify", ref + "^{commit}"]).trim();
  const show = (ref) => { try { return git(repo, ["show", ref + ":site/sw.js"]); } catch (e) { return ""; } };
  const c = sha(commit), base = sha(baseRef);
  const checked = check({ repo, base, branch: c, squash: true });
  return { commit: c, base, parents: git(repo, ["rev-list", "--parents", "-n", "1", c]).trim().split(/\s+/).slice(1),
    files: git(repo, ["-c", "core.quotepath=false", "diff", "--name-only", "--no-renames", base, c]).split("\n").filter(Boolean),
    cacheBefore: cacheNumber(show(base)), cacheNow: cacheNumber(show(c)), ready: readReady(repo, c), findings: checked.findings, report: report(checked) };
}

function main(argv) {
  const repo = fileURLToPath(new URL("../", import.meta.url)).replace(/[\\/]$/, "");
  const i = argv.indexOf("--base"), baseRef = i === -1 ? "origin/main" : argv[i + 1];
  const rest = argv.filter((a, n) => !a.startsWith("--") && argv[n - 1] !== "--base");
  const push = argv.includes("--push");
  if (rest.length > 1 || argv.some((a) => a.startsWith("--") && !["--base", "--push"].includes(a)) || (push && baseRef !== "origin/main")) {
    console.error("usage: node tools/publish.mjs [<commit>] [--base <ref>] | [<commit>] --push"); return 2;
  }
  if (push) git(repo, ["fetch", "origin", "main"]);
  let f;
  try { f = gather(repo, rest[0] || "HEAD", baseRef); } catch (e) { console.error("publish: " + String(e && e.message || e).split("\n")[0]); return 2; }
  const no = refusals(f);
  console.log("publish: " + f.commit.slice(0, 7) + " on " + f.base.slice(0, 7) + ", " + f.files.length + " files, cache name v" + f.cacheBefore + " -> v" + f.cacheNow);
  if (f.findings.length) console.log(f.report);
  if (no.length) { for (const x of no) console.log("  REFUSED: " + x); return 1; }
  if (!push) { console.log("It may go. Nothing was pushed: on the owner's yes, run it again with --push."); return 0; }
  console.log(git(repo, ["push", "origin", f.commit + ":refs/heads/main"]) || "pushed");
  console.log("Pushed: the publishing machine runs its tests, then the site is live. Check the live version (site/sw.js) afterwards.");
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
