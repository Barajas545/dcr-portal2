// The plan buttons and the Floor Plans card (owner decisions 2026-10-26) in the page sources: Search draws a slot
// beside each project (never inside its link) and fills them with one plans_for call after the results; the project
// page's header slot; the Takeoffs tab keeps its own link; the home page's card for everyone signed in (D1), in a
// new tab; the pages reach the broker only through repo/onedrive.js; nothing new in any security policy (the buttons
// are navigations); the offline list keeps the new code; the takeoff app's address is written in one place.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const read = (rel) => readFileSync(join(SITE, rel), "utf8").replace(/\r\n/g, "\n");
const code = (js) => js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/[^\n]*/g, "$1");
const statics = (js) => Array.from(code(js).matchAll(/(?:^|[;\n])\s*import\s+(?:[^'"]*?from\s+)?["']([^"']+)["']/g)).map((m) => m[1]);
function walk(dir) {
  const out = [];
  for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p); }
  return out;
}

test("Search: each project's plan slot sits beside its link (never inside it), filled once after the results for the newest search", () => {
  const js = code(read("js/pages/search.js"));
  assert.ok(statics(read("js/pages/search.js")).includes("./plan-buttons.js"));
  assert.match(js, /return it\.projectId == null \? row : '<div class="se-proj">' \+ row \+\s*'<span class="se-plan" data-plans="' \+ esc\(it\.projectId\) \+ '" data-plans-style="icon" data-plans-title="' \+ esc\(it\.title\) \+\s*'" hidden><\/span><\/div>';/);
  assert.match(js, /paintThumbs\(my\);\s*paintPlans\(el\("seResults"\), me, function \(\) \{ return my === seq; \}\);/);
  // the Plans Library: the saved plans kept up to date while Search is open (everyone signed in: D1)
  assert.match(js, /me = await boot\("search"\);\s*mask = maskFor\(me\);\s*keepPlansFresh\(me\);/);
  // the projects group carries its id (map/search.js)
  assert.match(code(read("js/map/search.js")), /thumbId: p\.id, projectId: p\.id,/);
  const html = read("search.html");
  assert.match(html, /\.se-plan\[hidden\]\{display:none;\}/);
  assert.match(html, /\.se-proj > \.se-item\{flex:1; min-width:0; margin-bottom:0;\}/, "the result shrinks beside the button (a phone keeps no sideways scroll)");
  assert.match(html, /\.se-plan-go\{[^}]*min-height:44px;/, "a finger's target");
});

test("the project page: the header's slot beside the progress chart (on every tab), filled with this project's id; the Takeoffs tab keeps its link", () => {
  const html = read("project.html");
  const head = html.slice(html.indexOf('<div class="pj-head">'), html.indexOf('id="pjNew"'));
  assert.match(head, /<span class="pj-plans" id="pjPlans" data-plans-style="button" hidden><\/span>\s*<a class="pj-btn" id="pjPm"/);
  assert.match(html, /\.pj-plans\[hidden\]\{display:none;\}/);
  const js = code(read("js/pages/project.js"));
  assert.ok(statics(read("js/pages/project.js")).includes("./plan-buttons.js"));
  assert.match(js, /el\("pjPlans"\)\.setAttribute\("data-plans", String\(ctx\.project\.id\)\);\s*el\("pjPlans"\)\.setAttribute\("data-plans-title", el\("pjTitle"\)\.textContent \|\| ""\);\s*paintPlans\(document\.querySelector\("\.pj-head"\), ctx\.me\);\s*keepPlansFresh\(ctx\.me\);/);
  assert.ok(js.indexOf("ctx.project = await projectsRepo.getProject(ctx.pid)") < js.indexOf("paintPlans("), "after the project is read (a project not found: no ask)");
  const tk = code(read("js/pages/project-takeoffs.js"));
  assert.match(tk, /📐 Plans Archive \(takeoff-web\) ↗/);
});

test("the home page: Floor Plans in Projects for everyone signed in (D1), opening the takeoff app's plans in a new tab", () => {
  const dash = code(read("js/shell/dashboard.js"));
  // (owner decision Q4, 2026-11-04: on a phone or a tablet the card opens the Plans Library - map/plans.js floorPlansCard;
  // a computer's is the card it always was: tests/p8-takeoff-frame.test.mjs)
  assert.match(dash, /^import \{ plansCardFor, planFilesFor, floorPlansCard, handheld \} from "\.\.\/map\/plans\.js";$/m);
  assert.match(dash, /\{ href: plansCard\.href, ic: "📐", tt: "Floor Plans", ext: plansCard\.ext, show: plansCardFor\(p\), ds: plansCard\.ds \}/);
  assert.match(dash, /const plansCard = floorPlansCard\(opts && opts\.handheld !== undefined \? !!opts\.handheld : handheld\(typeof window !== "undefined" \? window : null\)\);/);
  const projects = dash.slice(dash.indexOf('sections.push({ label: "Projects"'), dash.indexOf('sections.push({ label: "Sales & Marketing"'));
  assert.ok(projects.indexOf('tt: "Floor Plans"') > projects.indexOf('tt: "Search"'), "in Projects, after Search");
  assert.match(dash, /el\("a", \{ class: "hm-card-go", href: c\.href,\s*target: c\.ext \? "_blank" : null, rel: c\.ext \? "noopener" : null/);
  assert.ok(!/repo\/onedrive|plansFor/.test(dash), "the cards are links: nothing is asked for them");
  // the Plans Library (owner 2026-10-26): its card for the same people, right after Floor Plans; the page keeps the
  // saved plans up to date (a dynamic import inside plan-buttons.js: a crew phone never loads the library)
  assert.match(dash, /\{ href: "plans-library\.html", ic: "💾", tt: "Plans Library", show: planFilesFor\(p\),/);
  assert.ok(projects.indexOf('tt: "Plans Library"') > projects.indexOf('tt: "Floor Plans"'));
  assert.match(dash, /^import \{ keepPlansFresh \} from "\.\.\/pages\/plan-buttons\.js";$/m);
  // the home page asks for new versions only: downloads run on the pages whose policy names OneDrive
  assert.match(dash, /drain\(\);\s*keepPlansFresh\(p, \{ download: false \}\);/);
});

test("the pages reach the broker only through repo/onedrive.js; plan-buttons.js says nothing on failure and calls no function itself", () => {
  const pb = code(read("js/pages/plan-buttons.js"));
  assert.deepEqual(statics(read("js/pages/plan-buttons.js")).sort(), ["../map/plan-library.js", "../map/plans.js", "../plan-handoff.js", "../repo/onedrive.js"]);
  assert.ok(!/functions\.invoke|\.rpc\(|\.from\(|toast|alert\(|innerText/.test(pb));
  // the buttons themselves say nothing (the menu, for everyone signed in, says what it does)
  const paint = pb.slice(pb.indexOf("export async function paintPlans"), pb.indexOf("function esc("));
  assert.ok(paint.length > 100 && !/textContent|say\(/.test(paint), "paintPlans says nothing");
  // the library is a dynamic import, loaded only when a menu opens
  assert.match(pb, /if \(!lib\) lib = import\("\.\.\/plan-library\.js"\)\.catch\(function \(e\) \{ lib = null; throw e; \}\);/);
  // the menu's rows are redrawn only for this project's plans, and a download's progress changes only its line
  assert.match(pb, /if \(current !== c \|\| !m \|\| !c\.keys\[m\.key\]\) return;/);
  assert.match(pb, /if \(m\.t === "progress"\) \{ paintProgress\(c, m\); return; \}/);
  assert.match(pb, /const menu = planFilesFor\(me\);/);
  assert.match(pb, /try \{ got = await onedrive\.plansFor\(ids\); \} catch \(e\) \{ return 0; \}/);
  assert.match(pb, /if \(!root \|\| typeof root\.querySelectorAll !== "function" \|\| !onedrive\.plansShownFor\(me\)\) return 0;/);
  const repo = code(read("js/repo/onedrive.js"));
  assert.match(repo, /call\(\{ op: "plans_for", project_ids: part \}\)/);
  assert.match(repo, /if \(code === "takeoff_not_configured" \|\| code === "not_deployed"\) return \{\};/);
  assert.match(repo, /if \(!LIVE \|\| !ids\.length\) return out;/, "LIVE is respected");
  const map = code(read("js/map/plans.js"));
  assert.ok(!/import /.test(map), "map/plans.js is pure");
});

test("nothing new in any security policy: the buttons and the card are navigations; the takeoff app's address is written in one place", () => {
  for (const f of walk(SITE).filter((f) => f.endsWith(".html"))) {
    const m = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(readFileSync(f, "utf8"));
    if (m) assert.ok(!/github\.io/.test(m[1]), f + " names github.io in its policy");
  }
  const where = walk(SITE).filter((f) => /\.(js|html)$/.test(f) && readFileSync(f, "utf8").includes("barajas545.github.io/takeoff-web"))
    .map((f) => f.slice(SITE.length).replace(/\\/g, "/"));
  assert.deepEqual(where, ["js/map/plans.js"]);
});

test("the offline list keeps the plan buttons' code (Search, the project page and the home page load it) and the Plans Library (it opens with no signal); the cache name stays", () => {
  const sw = read("sw.js");
  for (const f of ["js/map/plans.js", "js/pages/plan-buttons.js", "plans-library.html", "js/pages/plans-library.js", "js/plan-library.js",
    "js/plan-library-worker.js", "js/plan-handoff.js", "js/map/plan-library.js", "js/plan-pictures.js"]) assert.ok(sw.includes('"' + f + '"'), f + " is in SHELL");
  assert.match(sw, /^const CACHE = "dcr-portal2-v12";$/m);         // v12: an admin's assistant reads the company's records; v11: plans for everyone signed in (IM step 5); v10: adding and removing shoots; v9: the job's place and the files icon; v8: the photo files in the Office OneDrive (v7: the photo files; v6: the shoot schedule; v5: the takeoff frame; v4: check-off notes)
});

test("the Plans Library page: offline sign-in, everyone signed in (D1), the site's policy plus the OneDrive host, one page module", () => {
  const html = read("plans-library.html");
  const scripts = Array.from(html.matchAll(/<script\b[^>]*>/g)).map((m) => m[0]);
  assert.deepEqual(scripts, ['<script src="js/config.js">',
    '<script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js" crossorigin="anonymous">',
    '<script type="module" src="js/pages/plans-library.js">']);
  const js = code(read("js/pages/plans-library.js"));
  assert.match(js, /state\.me = await boot\("", \{ offline: true \}\);\s*const fresh = !!\(window\.DCR2 && window\.DCR2\.offline === false\);\s*if \(!planFilesFor\(state\.me\)\) \{/);
  // an account plans are no longer open to (turned off, the agents account - never lost prices: D8): the plans saved here
  // go, but only on a profile read online (never an old copy of it)
  assert.match(js, /if \(fresh && L\.supported\(\) && L\.tracesHere\(L\.owner\(\)\)\) \{ try \{ gone = await L\.purgeOwner\(L\.owner\(\)\); \}/);
  assert.ok(!/functions\.invoke|\.rpc\(|\.from\(|sb\(\)/.test(js), "the data only through the library and repo/");
  // the hand-over: only to the peer's address, only from the peer's window, with its word - ONE conversation for a
  // computer's tab (the takeoff app's site) and a phone's or tablet's frame (this site's own origin: js/plan-frame.js
  // peerOf; tests/p8-takeoff-frame.test.mjs drives both)
  const ho = code(read("js/plan-handoff.js"));
  assert.match(ho, /if \(!ev \|\| !peer \|\| ev\.source !== peer\.win \|\| ev\.origin !== peer\.origin\) return null;/);
  assert.match(ho, /if \(!d \|\| typeof d !== "object" \|\| d\.v !== VERSION \|\| d\.nonce !== word\) return null;/);
  // (P4, the save back: a third - a save's state, ptt-save-state, to the frame only: tests/p8-plan-save.test.mjs)
  assert.equal((ho.match(/postMessage\(/g) || []).length, 3, "the plan, a fresh link and a save's state, nothing else");
  assert.equal((ho.match(/, peer\.origin\)/g) || []).length, 3, "each to the peer's address only");
  assert.match(ho, /talk\(\{ win, origin: TAKEOFF_ORIGIN, via: "tab",/, "a tab's peer: the takeoff app's site");
  assert.match(code(read("js/plan-frame.js")), /win: frame\.contentWindow,\s*origin: loc\.origin,\s*via: "frame",/, "the frame's: this site");
  assert.ok(!/postMessage\([^)]*["']\*["']/.test(ho), "never to any address");
  // the library: the bytes from OneDrive only through the broker's link, the link kept in memory only
  const lib = code(read("js/plan-library.js"));
  assert.ok(!/sessionStorage/.test(lib), "no session storage");
  // web storage holds two notes only, never a link or a plan's detail: the user ids with plans here, and when the takeoff
  // app said it keeps itself for offline use
  assert.deepEqual(Array.from(new Set(Array.from(lib.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(([A-Z_]+)/g)).map((m) => m[1]))).sort(),
    ["MAIL_KEY", "OWNERS_KEY", "READY_KEY"]);
  assert.match(lib, /const MAIL_KEY = "dcr2-plan-owner-mail";/);
  // the sign-in page's other way out for a turned-off account purges too; and sign-in finds a blocked account's plans
  assert.match(code(read("js/shell/index.js")), /if \(p && p\.id && p\.id === storedUserId\(\)\) await forgetSavedPlans\(p\.id\);\s*await signOut\(\);/);
  assert.match(code(read("js/sb.js")), /if \(error\.code === "user_banned"\) await forgetSavedPlans\(planOwnerFor\(addr\)\);/);
  assert.match(lib, /const OWNERS_KEY = "dcr2-plan-owners";/);
  assert.match(lib, /onedrive\.planLink\(/);
  // checkUpdates' summary never reads through a null latest (a first download not finished)
  assert.match(lib, /const st = next\.latest \? next\.latest\.status : "";/);
  // a connection failure holds nothing; the records that failed least go first
  assert.match(lib, /if \(code === "offline"\) \{\s*if \(!\(HAS && navigator\.onLine === false\)\) await metaPut\("autoHold:" \+ who, \{ until: Date\.now\(\) \+ FLAT_HOLD_MS, n: 0 \}\);\s*return;\s*\}/);
  assert.match(lib, /\.sort\(\(a, b\) => \(Number\(a\.fails\) \|\| 0\) - \(Number\(b\.fails\) \|\| 0\)\)/);
  // the purge of a turned-off account's plans: sign-in and requireAuth share sb.js forgetSavedPlans
  const sbjs = code(read("js/sb.js"));
  assert.match(sbjs, /await forgetSavedPlans\(storedUserId\(\)\);\s*await signOut\(\);\s*throw inactiveError\(\);/);
  assert.match(code(read("js/common2.js")), /if \(p && p\.id && p\.id === storedUserId\(\)\) await forgetSavedPlans\(p\.id\);\s*await signOut\(\);/);
});
