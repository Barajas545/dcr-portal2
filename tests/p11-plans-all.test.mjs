// IM step 5, "plans open for everyone" (the owner's decisions D1-D8 of 2026-12-19, which replace every no-prices,
// hidden-prices, keep-only and masking rule of the earlier step 5): plans and takeoffs open to everyone signed in, prices
// shown - the Portal 2 side of DCR Desktop 2's imp/plans-all:
//   * the gates (site/js/map/plans.js): planFilesFor / plansCardFor for every active person but the agents account
//     (D1), canSaveBack the upload switch, prices or not - never a view-only person, the agents account or a turned-off
//     person (D5); the role x device x project table through the 📐 button, the home page's cards, the menu's rows and
//     the Plans Library's open() / openOnline() (the posted ptt-open compared whole);
//   * the hand-over (site/js/plan-handoff.js) exactly as the vendored takeoff-web v38 / v39 knows it (D7): no ptt-open
//     carries prices, keepOnly or features, and the no-prices machinery is gone from site/js;
//   * the Plans Library (site/js/plan-library.js) over the made-up phone of tests/plan-device.mjs: a Save only for the
//     person who opened the plan (review S5-R3-SD-1), someone else signing in meanwhile (R6-SD-3), a waiting save found
//     lost once (R6-SD-2, on the save back's path); the purge never on lost prices (D8);
//   * the Files rules of plan files (D3, the broad reading of 2026-12-20: map/onedrive.js isPlanFile / fileNameHidden), Search's plan
//     names as typed (D2), and the demo broker (tools/fake/p7-onedrive.js) for everyone;
//   * rule M (the owner's answer of 2026-12-20, "Markup follows its PDF"): a PDF's markup file ("<pdf name>.PDFNotes")
//     hidden, refused and shown as its PDF's name - DCR Desktop 2's shared cases (tests/vectors/pdf-markup-cases.json);
//   * BOOT-1 (the v38 re-review): a page that never starts, said at once.
// Made-up people, plans and data only.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { useClient } from "../site/js/repo/_db.js";
import * as onedrive from "../site/js/repo/onedrive.js";
import * as plans from "../site/js/map/plans.js";
import * as lib from "../site/js/map/plan-library.js";
import * as OD from "../site/js/map/onedrive.js";
import * as H from "../site/js/plan-handoff.js";
import { toGroups } from "../site/js/map/search.js";
import * as PM from "../site/js/map/pm.js";
import { maskAmounts } from "../site/js/money-mask.js";
import { menuText, menuRows, rowHtml } from "../site/js/pages/plan-buttons.js";
import { createUploader } from "../site/js/onedrive-upload.js";
import { installDevice, savedProject } from "./plan-device.mjs";
import { available, loadFake, freshEngine, clientAs } from "./pages-engine.mjs";
import { swVersion } from "./sw-name.mjs";

await import("../site/js/quickxor.js");
const QX = globalThis.DCR2QuickXor;
const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const read = (p) => readFileSync(join(SITE, p), "utf8");
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/[^\n]*/g, "$1");

const AT = "2026-10-26T18:00:00.000Z";
const NOW = Date.parse(AT);
const F1 = { id: "01FAKEPLAN0001", name: "A900 Bid.takeoff", folder: "A900 - 0000 Made Up Lane", size: 1234, modified: AT, version: "qx:AAA" };
const UNIT = 327680;
const MiB = 1024 * 1024;
const ok = (data) => ({ data, error: null });
const http = (status, body) => ({ data: null, error: { name: "FunctionsHttpError",
  context: new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }) } });

// made-up windows: an iPad (a Mac with touch, as iPadOS says), an Android phone, a Windows computer, and an iPad's
// home-screen app (standalone)
const IPAD = { navigator: { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15", maxTouchPoints: 5 } };
const PHONE = { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile", maxTouchPoints: 5 } };
const PC = { navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", maxTouchPoints: 0 } };
const IPAD_HOME = { navigator: Object.assign({}, IPAD.navigator, { standalone: true }), matchMedia: () => ({ matches: true }) };
const person = (o) => Object.assign({ id: "u", active: true, can_see_prices: false, can_see_financials: false, can_upload_onedrive: false }, o);
const ROLES = {
  admin: person({ role: "admin", can_see_prices: true, can_see_financials: true }),
  manager_prices: person({ role: "manager", can_see_prices: true, can_upload_onedrive: true }),
  accountant_prices: person({ role: "accountant", can_see_prices: true, can_see_financials: true }),
  accountant_upload: person({ role: "accountant", can_upload_onedrive: true }),
  manager: person({ role: "manager" }),
  lead: person({ role: "lead" }),
  lead_upload: person({ role: "lead", can_upload_onedrive: true }),
  field: person({ role: "field" }),
  field_upload: person({ role: "field", can_upload_onedrive: true }),
  viewer: person({ role: "viewer" }),
  // (a switch the database never lets a view-only person hold: profiles_onedrive_roles - never a save)
  viewer_upload: person({ role: "viewer", can_see_prices: true, can_upload_onedrive: true }),
  agents: person({ role: "agents" }),
  off_admin: person({ role: "admin", active: false }),
  off_lead_upload: person({ role: "lead", active: false, can_upload_onedrive: true }),
};
// D1: every active person but the agents account; D5: "Can upload to OneDrive" as the database has it
// (app.can_upload_onedrive()) - an admin, and the switch on a manager, accountant, lead or field person
const OPEN = ["admin", "manager_prices", "accountant_prices", "accountant_upload", "manager", "lead", "lead_upload", "field", "field_upload", "viewer", "viewer_upload"];
const SAVERS = ["admin", "manager_prices", "accountant_upload", "lead_upload", "field_upload"];

/* ── the gates (site/js/map/plans.js) ────────────────────────────────────────────────────────────────────────── */

test("the gates by role (the owner's D1, D5 of 2026-12-19): plans and the Floor Plans card for every active person but the agents account, prices or not; the save back by the upload switch, prices or not - never view-only, the agents account or a turned-off person", () => {
  for (const [key, me] of Object.entries(ROLES)) {
    const open = OPEN.includes(key), save = SAVERS.includes(key);
    assert.equal(plans.planFilesFor(me), open, key + ": planFilesFor");
    assert.equal(plans.plansCardFor(me), open, key + ": plansCardFor");
    assert.equal(plans.canSaveBack(me), save, key + ": canSaveBack");
    assert.equal(plans.saveBackFor(me), save && plans.PLAN_SAVE_BACK, key + ": saveBackFor");
    assert.equal(plans.saveBackFor(me, false), false, key + ": PLAN_SAVE_BACK off");
    // prices never decide either gate (D1, D5)
    for (const prices of [true, false]) {
      const p = Object.assign({}, me, { can_see_prices: prices });
      assert.deepEqual([plans.planFilesFor(p), plans.canSaveBack(p)], [open, save], key + " prices " + prices);
    }
  }
  for (const none of [null, undefined]) assert.deepEqual([plans.planFilesFor(none), plans.plansCardFor(none), plans.canSaveBack(none)], [false, false, false], JSON.stringify(none));
  assert.equal(plans.PLAN_SAVE_BACK, true, "on in the code");
  assert.equal(plans.PLANS_CLOSED, "Plans are not open to this account.");
  // one argument each: the window never decides (the earlier step 5's route rule is gone)
  assert.deepEqual([plans.planFilesFor.length, plans.plansCardFor.length, plans.canSaveBack.length], [1, 1, 1]);
  // the home page's cards are these gates (js/shell/dashboard.js cardsFor: a browser module - read here)
  const dash = code(read("js/shell/dashboard.js"));
  assert.match(dash, /\{ href: plansCard\.href, ic: "📐", tt: "Floor Plans", ext: plansCard\.ext, show: plansCardFor\(p\), ds: plansCard\.ds \}/);
  assert.match(dash, /\{ href: "plans-library\.html", ic: "💾", tt: "Plans Library", show: planFilesFor\(p\),/);
  // the menu, the Plans Library page and the button ask planFilesFor alone
  assert.match(code(read("js/pages/plan-buttons.js")), /const menu = planFilesFor\(me\);/);
  assert.match(code(read("js/pages/plans-library.js")), /if \(!planFilesFor\(state\.me\)\) \{/);
});

test("PLAN_SAVE_BACK off (a release's kill switch): nobody is offered the save back, an admin and a switch holder alike; plans still open for everyone", async () => {
  const src = read("js/map/plans.js");
  assert.equal(src.split("\nexport const PLAN_SAVE_BACK = true;\n").length, 2, "one PLAN_SAVE_BACK = true");
  assert.ok(!/^import /m.test(src), "map/plans.js is pure: a temp copy runs alone");
  const dir = mkdtempSync(join(tmpdir(), "dcr2-p11-saveback-"));
  try {
    writeFileSync(join(dir, "plans.js"), src.replace("\nexport const PLAN_SAVE_BACK = true;\n", "\nexport const PLAN_SAVE_BACK = false;\n"));
    const off = await import(pathToFileURL(join(dir, "plans.js")).href);
    assert.equal(off.PLAN_SAVE_BACK, false);
    for (const [key, me] of Object.entries(ROLES)) {
      assert.equal(off.saveBackFor(me), false, key + ": no save back");
      assert.equal(off.canSaveBack(me), SAVERS.includes(key), key + ": the person's switch is still theirs");
      assert.equal(off.planFilesFor(me), OPEN.includes(key), key + ": plans as before");
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the upload switch the save back reads (map/plans.js uploadSwitch) is map/rights.js onedrive_upload - the copy kept in the pure module held equal, role for role", () => {
  const strip = (s) => s.replace(/\s+/g, " ").trim();
  const mine = /function uploadSwitch\(me\) \{\s*return ([^;]+);\s*\}/.exec(code(read("js/map/plans.js")));
  const shell = /onedrive_upload: function \(me\) \{\s*return ([^;]+);\s*\}/.exec(code(read("js/map/rights.js")));
  assert.ok(mine && shell, "both found");
  // the same rule: an admin, or the switch on one of the four roles (rights.js looks the role up the same way)
  const roles = (s) => /\[([^\]]+)\]/.exec(s)[1].replace(/\s+/g, "").split(",").sort().join(",");
  assert.equal(roles(mine[1]), roles(shell[1]), "the same roles");
  assert.match(strip(mine[1]), /^!!me && \(me\.role === "admin" \|\| \(!!me\.can_upload_onedrive && \[[^\]]+\]\.indexOf\(me\.role\) !== -1\)\)$/);
  assert.match(strip(shell[1]), /^me\.role === "admin" \|\| \(\[[^\]]+\]\.indexOf\(me\.role\) !== -1 && !!me\.can_upload_onedrive\)$/);
  assert.match(code(read("js/map/plans.js")), /export function canSaveBack\(me\) \{\s*return anyone\(me\) && uploadSwitch\(me\);\s*\}/);
  // and by value (the shell's can() adds active / agents first - canSaveBack's anyone does the same)
  const shellRule = new Function("me", "return " + shell[1] + ";");
  for (const [key, me] of Object.entries(ROLES)) {
    if (!me.active || me.role === "agents") continue;
    assert.equal(plans.canSaveBack(me), shellRule(me), key);
  }
  for (const role of ["admin", "manager", "lead", "accountant", "field", "viewer", "someone"]) {
    for (const sw of [true, false]) {
      const me = person({ role, can_upload_onedrive: sw });
      assert.equal(plans.canSaveBack(me), shellRule(me), role + " " + sw);
    }
  }
});

test("the 📐 button and the menu by person and device: the menu of plan files for everyone signed in (phone, tablet, home-screen app, computer), PLANS_CLOSED for a profile the gate leaves out; the Floor Plans card by device", () => {
  const e = { number: "A000T1", plans: 2 };
  for (const [key, me] of Object.entries(ROLES)) {
    for (const [dev, win] of [["phone", PHONE], ["tablet", IPAD], ["home-screen app", IPAD_HOME], ["computer", PC]]) {
      const hand = plans.handheld(win);
      const html = plans.planButtonHtml(e, "icon", me, win);
      const label = key + " on a " + dev;
      if (OPEN.includes(key)) {
        assert.match(html, /data-plan-menu="A000T1" aria-haspopup="dialog"/, label + ": the menu");
        assert.match(html, /aria-label="Plans for A000T1 — open or save the plan files"/, label);
        assert.ok(hand ? /href="plans-library\.html"/.test(html) && !/target=/.test(html) : /href="https:\/\/barajas545\.github\.io\/takeoff-web\/index\.html#plans=A000T1" target="_blank" rel="noopener"/.test(html), label + ": " + html);
      } else {
        assert.ok(!/data-plan-menu/.test(html), label + ": no menu");
        if (hand) assert.match(html, /data-plan-none="A000T1"/, label + ": the plain sentence, no dead end");
      }
    }
  }
  assert.deepEqual(menuText("A000T1", true, true), { lead: plans.PLANS_CLOSED, foot: "" });
  assert.ok(!/prices|hidden|stay on this/i.test(JSON.stringify([menuText("A000T1", true, false), menuText("A000T1", false, false)])), "no hidden-prices words left");
  assert.deepEqual(plans.floorPlansCard(plans.handheld(IPAD)), { href: "plans-library.html", ext: false, ds: "Open plans on this device: the Plans Library, or 📐 on a project." });
  assert.deepEqual(plans.floorPlansCard(plans.handheld(PC)), { href: plans.PLANS_HOME, ext: true, ds: "Open plans in the takeoff app — the Plans Archive and the plans kept on this device." });
});

test("the menu's rows: a name as typed (D2); a waiting save offers Send now / Retry only to a person who may save back, never in the home-screen app", () => {
  const RAW = "A000T1 Bid $12,000.takeoff";
  const save = (state) => ({ file: "", local: { file: "pABC-save-1.takeoff", state, size: 10 }, save: { state }, status: "saved", name: RAW });
  for (const [key, me] of Object.entries(ROLES)) {
    if (!OPEN.includes(key)) continue;
    for (const state of ["kept", "failed"]) {
      const r = { id: F1.id, name: RAW, where: "A000T1", size: 10, modified: AT, file: { id: F1.id }, saved: save(state) };
      const html = rowHtml(r, false, me);
      assert.ok(html.indexOf(">" + RAW + "<") !== -1, key + ": the name as typed");
      const btn = state === "failed" ? "Retry" : "Send now";
      assert.equal(html.indexOf('data-pl-act="send"') !== -1, SAVERS.includes(key), key + " " + state + ": " + btn);
      assert.ok(!/data-pl-act="send"/.test(rowHtml(r, true, me)), key + ": the home-screen app saves nothing");
      if (!SAVERS.includes(key)) assert.match(html, /not sent to OneDrive: you no longer hold Can upload to OneDrive/, key + ": said why (review MR2-1)");
    }
  }
  // a row of the menu keeps the name the broker sent (menuRows: no mask anywhere)
  const rows = menuRows([{ id: F1.id, name: RAW, folder: "A000T1 - 0000 Test Lane", size: 10, modified: AT, version: "qx:1" }], {});
  assert.equal(rows[0].name, RAW);
});

/* ── the hand-over (site/js/plan-handoff.js): exactly takeoff-web v38's (and v37's: portal-handoff.js byte-identical) ────────────── */

const WORD = "Zk3pQ9_x-7LmN2aBcD4e";
const HERE = "https://portal.example.test";
const WHO = "AbCdEfGhIjKl";
function stage(via, origin) {
  const host = { ls: [], addEventListener(t, fn) { if (t === "message") this.ls.push(fn); }, removeEventListener(t, fn) { this.ls = this.ls.filter((x) => x !== fn); } };
  const win = { posted: [], postMessage(m, o) { this.posted.push({ m, o }); } };
  const peer = { win, origin, via, isClosed: false, closes: 0, closed() { return this.isClosed; }, close() { this.closes++; } };
  const said = [];
  const emit = async (ev) => { for (const fn of host.ls.slice()) fn(ev); for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
  const from = (data, over) => Object.assign({ source: win, origin, data: Object.assign({ v: 1, nonce: WORD }, data) }, over || {});
  return { host, win, peer, said, emit, from };
}
/** Every talk() controller a test made: stopped after each test, whatever it asserted (a failed assertion would leave
    talk()'s 5-second watch running and the file would never end - review R5-TB-3). */
const CTLS = [];
const track = (ctl) => { CTLS.push(ctl); return ctl; };
afterEach(() => { for (const c of CTLS.splice(0)) { try { c.stop(); } catch (e) { /* stopped */ } } });
const blob = (n) => new Blob([new Uint8Array(n)]);
const plan = (over) => async () => Object.assign({ kind: "file", file: blob(9), name: "A900 Bid.takeoff", size: 9, lastModified: 1, number: "A900", updateAvailable: false }, over || {});
/** talk() over a stage: the plan `p` posted after the app's ready -> the stage with `open` (the ptt-open, or null). */
async function posted(via, p, onSave) {
  const s = stage(via, via === "frame" ? HERE : "https://barajas545.github.io");
  const ctl = track(H.talk(s.peer, WORD, p, null, (r) => s.said.push(r), null, s.host, onSave));
  await s.emit(s.from({ type: "ptt-ready" }));
  for (let i = 0; i < 200 && !s.win.posted.length && !s.said.length; i++) await new Promise((r) => setTimeout(r, 2));
  return Object.assign(s, { ctl, open: s.win.posted.length ? s.win.posted[0].m : null });
}
/** Every .js file under site/js (never site/takeoff: the vendored copy is takeoff-web's own). */
function siteJs(dir) {
  const out = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, d.name);
    if (d.isDirectory()) out.push(...siteJs(p));
    else if (/\.js$/.test(d.name)) out.push(p);
  }
  return out;
}

test("the hand-over adds nothing to a plan but type, v, nonce and canSave (D7: the ptt-open takeoff-web v38 knows - and v37: portal-handoff.js byte-identical) - canSave only for the frame, a file and a taker; the plan modules make no prices, keepOnly or features key (the role table below compares open()'s and openOnline()'s whole)", async () => {
  const save = async () => ({ state: "kept" });
  const mine = { who: WHO, plan: "PlAnWoRd1234" };
  for (const [label, via, p, onSave, want] of [
    ["the frame, a file, the save back offered", "frame", plan(Object.assign({ canSave: true }, mine)), save, Object.assign({ canSave: true }, mine)],
    ["the frame, a file, no taker", "frame", plan(Object.assign({ canSave: true }, mine)), undefined, mine],
    ["the frame, a file, not offered", "frame", plan(mine), save, mine],
    ["a computer's tab", "tab", plan({ canSave: true }), save, {}],
  ]) {
    const s = await posted(via, p, onSave);
    assert.ok(s.open, label + ": posted");
    const { file, ...rest } = s.open;
    assert.ok(file instanceof Blob, label);
    assert.deepEqual(rest, Object.assign({ kind: "file", name: "A900 Bid.takeoff", size: 9, lastModified: 1, number: "A900", updateAvailable: false,
      type: "ptt-open", v: 1, nonce: WORD }, want), label + ": the whole ptt-open");
    for (const k of ["prices", "keepOnly", "features"]) assert.ok(!(k in s.open), label + ": " + k);
    s.ctl.stop();
  }
  // a link: the same keys a link always had, never canSave
  const s = await posted("frame", async () => Object.assign({ kind: "link", url: "https://example-my.sharepoint.com/x", name: "A900 Bid.takeoff", size: 9, lastModified: 0, number: "A900", canSave: true }, mine), save);
  assert.deepEqual(s.open, { kind: "link", url: "https://example-my.sharepoint.com/x", name: "A900 Bid.takeoff", size: 9, lastModified: 0, number: "A900",
    who: WHO, plan: "PlAnWoRd1234", type: "ptt-open", v: 1, nonce: WORD });
  // the module itself: one way to build it, as live
  const ho = code(read("js/plan-handoff.js"));
  assert.match(ho, /const open = Object\.assign\(\{\}, p, \{ type: "ptt-open", v: VERSION, nonce: word \}\);\s*if \(saving\) open\.canSave = true; else delete open\.canSave;/);
  assert.equal((ho.match(/postMessage\(/g) || []).length, 3, "the plan, a fresh link and a save's state, nothing else");
  // the plan's makers: no such key anywhere in the Plans Library's open() / openOnline()
  const libSrc = code(read("js/plan-library.js"));
  assert.ok(!/\b(prices|keepOnly|features)\s*:/.test(libSrc) && !/\.(prices|keepOnly|features)\s*=/.test(libSrc), "js/plan-library.js sets none");
});

test("the no-prices machinery is gone (D7): no file under site/js names TAKEOFF_NO_PRICES, keepOnly, pricesFlag or planNameFor (nor the rest of it); the request key masked is in none of the plan modules", () => {
  const files = siteJs(join(SITE, "js"));
  assert.ok(files.length > 50, "site/js read: " + files.length);
  const WORDS = ["TAKEOFF_NO_PRICES", "keepOnly", "pricesFlag", "planNameFor", "HANDOFF_FEATURES", "noPricesOn", "useNoPrices", "pricesHiddenFor",
    "keepOnlyFor", "PRICES_HIDDEN", "PRICES_ONLY", "hasKept", "withKept", "liveMe", "draftWord", "hidePlanAmounts", "TAKEOFF_CACHE", "embeddedCopy", "ptt-cache"];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const w of WORDS) assert.ok(src.indexOf(w) === -1, f.slice(SITE.length) + " names " + w);
  }
  // the request key only (the bare word "masked" is D6's money masking in many pages): never in a plan request
  for (const f of ["js/repo/onedrive.js", "js/map/plans.js", "js/plan-handoff.js", "js/plan-frame.js", "js/plan-library.js", "js/map/plan-library.js",
    "js/pages/plan-buttons.js", "js/pages/plans-library.js"]) {
    assert.ok(!/masked:|"masked"|'masked'/.test(read(f)), f + ": the request key masked");
  }
  // the vendored copy untouched (D7): 31d2839 (v39) as vendored, no stamp, no features
  const v = JSON.parse(read("takeoff/VERSION.json"));
  assert.equal(v.commit.slice(0, 7), "31d2839");
  assert.ok(!("embeddedCopy" in v) && !("features" in v));
  assert.ok(!existsSync(join(SITE, "takeoff", "js", "core", "copy-kind.js")), "no copy stamp");
  // the service worker takes no other name back
  assert.ok(swVersion(read("sw.js")) >= 11, "the cache name: v11 or a later one (tests/sw-name.mjs)");
});

/* ── the Plans Library over a made-up phone (tests/plan-device.mjs) ──────────────────────────────────────────── */

// the made-up broker and Microsoft's upload address for one plan: tests/p7-library.test.mjs's saveWorld, as it is there
// (copied: a test file cannot import another's) - plans_list, plan_link and the save back's ops
function saveWorld(o) {
  const w = Object.assign({ calls: [], bodies: [], sessions: new Map(), n: 0, refuse: null, hash: false, loseFinal: false, puts: 0, bytes: 0,
    deferred: false, realHash: false, commitRefuse: false, loseCommit: false, expired: false, during: null, landAtChunk: false, refusedAll: false,
    commitWhy: null, refuseField: null, needHash: false, doneVerified: true, doneQueue: [], commitQueue: [], parts: null }, o || {});
  w.plan = Object.assign({ id: F1.id, name: F1.name, folder: F1.folder, size: 1500, modified: AT, version: "qx:AAA", rev: 1 }, (o && o.plan) || {});
  w.files = [w.plan];
  const file = (f) => ({ id: f.id, name: f.name, folder: f.folder, size: f.size, modified: f.modified, version: f.version });
  const nameKey = (n) => String(n).normalize("NFC").toLowerCase();
  const smMatch = (v, f) => { const m = /^sm:([0-9]+):(.+)$/.exec(v); return !!m && Number(m[1]) === f.size && Date.parse(m[2]) === Date.parse(f.modified); };
  /** the last chunk's bytes landed: the plan replaced (same id), or a copy beside it */
  const land = async (s, asCopy) => {
    const at = new Date(NOW + 3600000 + w.n * 1000).toISOString();
    const blob = new Blob(s.parts);
    const version = w.realHash ? "qx:" + QX.quickXorHash(new Uint8Array(await blob.arrayBuffer())) : w.hash ? "qx:SAVED" + w.n : "sm:" + s.size + ":" + at;
    let f;
    if (!asCopy) { f = w.files.find((x) => x.id === s.item); Object.assign(f, { size: s.size, modified: at, version, rev: (f.rev || 1) + 1 }); }
    else { f = { id: "01FAKECOPY000" + w.n, name: asCopy, folder: w.plan.folder, size: s.size, modified: at, version, rev: 1 }; w.files.push(f); }
    w.saved = blob;
    s.done = f.id;
    return f;
  };
  const copyName = (n) => (w.copyStem || "A900 Bid") + " - iPad 2026-11-04 1030" + (n > 1 ? " (" + n + ")" : "") + ".takeoff";
  const freeCopyName = () => { for (let n = 1; ; n++) if (!w.files.some((x) => nameKey(x.name) === nameKey(copyName(n)))) return copyName(n); };
  const saved = (mode, f) => ok(Object.assign({ saved: true, mode }, file(f)));
  useClient({ functions: { invoke: async (name, x) => {
    const b = x.body;
    w.calls.push(b.op);
    w.bodies.push(b);
    if (b.op === "plans_list") return ok({ projects: { "7": { number: "A900", files: w.files.map(file), complete: true } } });
    if (b.op === "plan_link") return ok(Object.assign({ url: "https://" + onedrive.ONEDRIVE_HOST + "/dl/" + b.item_id }, file(w.files.find((f) => f.id === b.item_id))));
    if (b.op === "plan_save_session") {
      if (w.hold) await w.hold;                              // (a session asked and not answered yet: a test's)
      w.sessionBody = b;
      if (w.refuse) return http(w.refuse[0], Object.assign({ error: w.refuse[1], message: "made up" }, w.refuseField ? { field: w.refuseField } : {}));
      let f = w.files.find((x) => x.id === b.item_id), byName = false;
      if (!f && w.deferred && b.name) {
        const same = w.files.filter((x) => nameKey(x.name) === nameKey(b.name));
        if (same.length === 1) [f, byName] = [same[0], true];
      }
      if (!f) return http(404, { error: "not_found" });
      const match = f.version === b.version || (w.deferred && smMatch(b.version, f));
      const mode = !byName && b.mode !== "copy" && match ? "replace" : "copy";
      const n = ++w.n;
      const url = "https://" + onedrive.ONEDRIVE_HOST + "/up/" + n;
      const s = { mode, item: f.id, name: mode === "replace" ? f.name : freeCopyName(), size: b.size, offset: 0, parts: [], done: null, ticket: "tk" + n,
        deferred: w.deferred && mode === "replace", rev: f.rev, url };
      w.sessions.set(url, s);
      return ok(Object.assign({ mode }, s.deferred ? { commit: "broker" } : {}, { upload_url: url, expires_at: AT, chunk_bytes: 4 * UNIT, chunk_multiple: UNIT,
        max_chunk_bytes: 191 * UNIT, max_bytes: 4096 * MiB, ticket: s.ticket, name: s.name }));
    }
    if (b.op === "plan_save_commit") {
      if (w.commitQueue.length) { const a = w.commitQueue.shift(); return typeof a === "function" ? a(b) : a; }
      const s = Array.from(w.sessions.values()).find((x) => x.ticket === b.ticket);
      if (!s || !s.deferred) return http(400, { error: "invalid", field: "ticket", message: "made up" });
      if (b.upload_url !== s.url) return http(400, { error: "invalid", field: "upload_url", message: "That is not the upload URL of this save's session." });
      if (s.done) {
        // gone: committed earlier, its answer lost - plan_save_done's checks
        const g = w.files.find((f) => f.id === s.done);
        return g && (!b.hash || !w.realHash || g.version.indexOf("qx:") !== 0 || g.version === "qx:" + b.hash) ? saved(g.id === s.item ? "replace" : "copy", g)
          : http(409, { error: "not_saved", message: "OneDrive did not get the whole file - send it again." });
      }
      if (s.offset !== s.size || w.notSaved) return http(409, { error: "not_saved", message: "OneDrive did not get the whole file - send it again." });
      if (w.refusedAll) { w.sessions.delete(s.url); return http(409, { error: "plan_changed", retry: "copy", why: "refused", message: "OneDrive would not replace the plan: the save is sent again as a separate file." }); }
      const plan = w.files.find((f) => f.id === s.item);
      let f;
      if (plan && plan.rev === s.rev) f = await land(s, null);
      else if (w.commitRefuse) {
        w.sessions.delete(s.url);
        return http(409, Object.assign({ error: "plan_changed", retry: "copy", message: "OneDrive's plan changed while the save was sent: it is sent again as a separate file." }, w.commitWhy ? { why: w.commitWhy } : {}));
      }
      else f = await land(s, freeCopyName());
      if (w.loseCommit) { w.loseCommit = false; return { data: null, error: { name: "FunctionsFetchError", message: "Failed to send", context: new TypeError("offline") } }; }
      // (w.commitVerified: the broker's version check said so - false: no history to read)
      return f.id === s.item && typeof w.commitVerified === "boolean" ? ok(Object.assign({ saved: true, mode: "replace" }, file(f), { verified: w.commitVerified }))
        : saved(f.id === s.item ? "replace" : "copy", f);
    }
    if (b.op === "plan_save_done") {
      // a test's answers first (the broker's check of a later page's settle: busy, a crossing it put back - repair round 2)
      if (w.doneQueue.length) { const a = w.doneQueue.shift(); return typeof a === "function" ? a(b) : a; }
      if (w.expired) return http(400, { error: "invalid", field: "ticket", message: "This save's ticket is not valid or has run out: save the plan again." });
      if (w.needHash && !b.hash) return http(409, { error: "not_saved", need: "hash", message: "This save can be checked now only with the file's hash - send it again with the hash." });
      const s = Array.from(w.sessions.values()).find((x) => x.ticket === b.ticket);
      const f = s && s.done ? w.files.find((x) => x.id === s.done) : null;
      if (!f || f.id !== b.item_id) return http(409, { error: "not_saved", message: "OneDrive did not get the whole file - send it again." });
      // the hashes decide when both are there (only real ones: w.realHash - a made-up "qx:SAVED" is no hash of anything)
      if (b.hash && w.realHash && f.version.indexOf("qx:") === 0 && f.version !== "qx:" + b.hash) return http(409, { error: "not_saved", message: "OneDrive did not get the whole file - send it again." });
      const mode = s.mode === "replace" && f.id === s.item ? "replace" : "copy";
      // a deferred replace found landed is checked by the broker's version history (DCR Desktop 2 since its repair round
      // 2): its answer carries `verified` - an older broker's none (w.doneVerified null)
      return ok(Object.assign({ saved: true, mode }, file(f), s.deferred && mode === "replace" && typeof w.doneVerified === "boolean" ? { verified: w.doneVerified } : {}));
    }
    return http(400, { error: "invalid" });
  } } });
  LIB.useTransport(async function (req) {
    const res = (status, body) => ({ status, header: () => null, text: () => JSON.stringify(body) });
    const s = w.sessions.get(req.url);
    if (!s || s.done) return res(404, { error: { code: "itemNotFound" } });
    if (req.method === "GET") return res(200, { nextExpectedRanges: s.offset < s.size ? [s.offset + "-"] : [] });
    assert.ok(!Object.keys(req.headers).some((k) => /authorization/i.test(k)), "no sign-in on Microsoft's address");
    const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(req.headers["Content-Range"]);
    if (Number(m[1]) !== s.offset) return res(416, { nextExpectedRanges: [s.offset + "-"] });
    w.puts++;
    w.bytes += req.body.size;
    s.parts.push(req.body);
    s.offset = Number(m[2]) + 1;
    if (s.offset < s.size) { if (typeof w.chunk === "function") w.chunk(s); return res(202, { nextExpectedRanges: [s.offset + "-"] }); }
    if (typeof w.during === "function") { const d = w.during; w.during = null; d(s); }
    // a deferred replace: the last chunk commits nothing (the broker's plan_save_commit does) - unless OneDrive ignores
    // the deferral (w.landAtChunk): then it commits it, 200 with the file (addendum 3 D3)
    if (s.deferred && !w.landAtChunk) return res(202, { expirationDateTime: AT, nextExpectedRanges: [] });
    // the last chunk: OneDrive has it - the plan replaced (same id), or a copy beside it
    const f = await land(s, s.mode === "replace" ? null : s.name);
    if (w.loseFinal) { w.loseFinal = false; throw Object.assign(new Error("No connection"), { code: "offline" }); }
    return res(s.deferred ? 200 : 201, { id: f.id, name: f.name, size: f.size });
  }, w.parts);
  return w;
}

let DEV = null, LIB = null;
/** The made-up device's network for the library's worker (its downloads): NET(url, init), or none ("no network here"). */
let NET = null;
const DEVOPT = { fetch: (url, init) => (NET ? NET(url, init) : Promise.reject(new Error("no network here"))) };
/** OneDrive's download address answering Range requests for `bytes` (206 a piece, 200 the whole file). */
function serveBytes(bytes) {
  return async (url, init) => {
    const m = /^bytes=(\d+)-(\d+)$/.exec(String((init && init.headers && init.headers.Range) || ""));
    if (!m) return new Response(bytes, { status: 200 });
    const a = Number(m[1]), b = Math.min(Number(m[2]), bytes.length - 1);
    return new Response(bytes.slice(a, b + 1), { status: 206, headers: { "Content-Range": "bytes " + a + "-" + b + "/" + bytes.length } });
  };
}
async function device(who) {
  if (!DEV) {
    DEV = installDevice(DEVOPT);
    LIB = await import("../site/js/plan-library.js");
  } else DEV.apply();
  signIn(who || "u1");
  return DEV;
}
function signIn(who) {
  DEV.store.setItem("dcr2-auth", JSON.stringify({ user: { id: who, email: "made-up-" + who + "@example.test" } }));
}
test.after(() => { if (DEV) DEV.uninstall(); });
const KEY = (who) => (who || "u1") + "|" + F1.id;
const PLANS = () => DEV.idb.rows("dcr2-plan-library", "plans");
const ROW = (who) => PLANS().find((r) => r.key === KEY(who)) || null;
const LIBFILES = () => DEV.fs.files("plan-library");
const saveOf = (p) => ({ req: "sAAAAAAAAA", name: F1.name, size: p.blob.size, file: p.blob });
/** A clean device holding one saved plan of `who`'s (its copy's bytes on the device), and maybe another person's too. */
async function devicePlan(over, who) {
  await device(who);
  await LIB.list();
  const st = DEV.idb.dbs.get("dcr2-plan-library").stores;
  st.forEach((s) => s.data.clear());
  DEV.fs.root.entries.clear();
  DEV.nav.onLine = true;
  return putPlan(over, who || "u1");
}
async function putPlan(over, who) {
  const st = DEV.idb.dbs.get("dcr2-plan-library").stores;
  const copy = "p" + lib.hashOf(who) + "-old-1.takeoff";
  const d = await DEV.fs.root.getDirectoryHandle("plan-library", { create: true });
  const h = await d.getFileHandle(copy, { create: true });
  h.bytes = new TextEncoder().encode("PDFCACHE1 the plan as this device got it" + ".".repeat(1460));
  const r = Object.assign({ key: KEY(who), owner: who, itemId: F1.id, projectId: "7", number: "A900", projectTitle: "Made Up Lane", name: F1.name,
    folder: F1.folder, file: copy, size: h.bytes.length, modified: AT, version: "qx:AAA", savedAt: AT, dl: null, saveBack: false,
    latest: { status: "ok", checkedAt: AT, version: "qx:AAA", size: h.bytes.length, modified: AT, name: F1.name, folder: F1.folder },
    fails: 0, retryAt: null, failCode: null }, over || {});
  st.get("plans").data.set(r.key, structuredClone(r));
  return r;
}
async function missingOnce(file, name) {
  const d = await DEV.fs.root.getDirectoryHandle("plan-library");
  const real = d.getFileHandle;
  d.getFileHandle = async function (n, o) {
    if (n === file) { delete d.getFileHandle; throw Object.assign(new Error("made up"), { name: name || "NotFoundError" }); }
    return real.call(this, n, o);
  };
}

/** The person `key` of ROLES as the device's signed-in person u1 (or `id`). */
const U1 = (key, id) => Object.assign({}, ROLES[key], { id: id || "u1" });
/** open() (or, with `online` - the project's number -, openOnline()) as the frame would be handed it: what it gives
    openInTakeoff (useOpener) - the plan's function, its link renewal and its options (onSave, onClose). */
function handed(me, itemId, online) {
  let got = null;
  LIB.useOpener(function (planFn, renew, onDone, onOffline, opts) { got = { planFn, renew, opts: opts || {} }; });
  try {
    if (online) LIB.openOnline("7", online, { id: itemId || F1.id }, () => {}, { me, title: F1.name });
    else LIB.open(itemId || F1.id, () => {}, { me, title: F1.name });
  } finally { LIB.useOpener(null); }
  assert.ok(got, "handed over");
  return got;
}
const closeOf = (got) => { if (got && typeof got.opts.onClose === "function") got.opts.onClose(); };

test("the role x project table on a tablet (the owner's D1, D4, D5 of 2026-12-19): open() and openOnline() for everyone signed in - the posted ptt-open compared whole: canSave only for a person who may save back on a project whose broker takes saves (A000T1: save_back true; A900: false), never prices, keepOnly or features; a switch holder without prices saves back", async () => {
  const PROJECTS = [["A000T1", "A000T1 - 0000 Test Lane", true], ["A900", F1.folder, false]];
  const who = await plans.whoWord("u1");
  for (const key of OPEN) {
    const me = U1(key);
    for (const [number, folder, saveBack] of PROJECTS) {
      const r = await devicePlan({ number, folder, saveBack });
      saveWorld();
      const got = handed(me);
      const s = await posted("frame", got.planFn, got.opts.onSave || undefined);
      const label = key + " on " + number;
      assert.ok(s.open, label + ": posted " + JSON.stringify(s.said));
      const { file, ...rest } = s.open;
      assert.ok(file instanceof Blob && file.size === r.size, label + ": the device's copy");
      const can = SAVERS.includes(key) && saveBack;
      assert.deepEqual(rest, Object.assign({ kind: "file", name: F1.name, size: r.size, lastModified: NOW, number, updateAvailable: false,
        type: "ptt-open", v: 1, nonce: WORD }, can ? { canSave: true } : {}, { who, plan: await plans.planWord(number, folder, F1.name) }), label + ": the whole ptt-open");
      assert.equal(typeof got.opts.onSave === "function", SAVERS.includes(key), label + ": a taker only for a person who may save back");
      s.ctl.stop();
      closeOf(got);
    }
  }
  // openOnline (a link: never a save) for everyone signed in
  for (const key of OPEN) {
    await devicePlan();
    const w = saveWorld();
    const got = handed(U1(key), F1.id, "A900");
    const s = await posted("frame", got.planFn, got.opts.onSave || undefined);
    assert.deepEqual(s.open, { kind: "link", url: "https://" + onedrive.ONEDRIVE_HOST + "/dl/" + F1.id, name: F1.name, size: w.plan.size, lastModified: NOW,
      number: "A900", who, plan: await plans.planWord("A900", F1.folder, F1.name), type: "ptt-open", v: 1, nonce: WORD }, key + ": openOnline's whole ptt-open");
    assert.deepEqual(w.bodies.find((b) => b.op === "plan_link"), { op: "plan_link", project_id: 7, item_id: F1.id }, key + ": plan_link's body (no masked)");
    s.ctl.stop();
  }
  // a switch holder without prices (and an accountant with the switch): the Save is kept and sent to OneDrive
  for (const key of ["lead_upload", "field_upload", "accountant_upload"]) {
    await devicePlan({ number: "A000T1", folder: "A000T1 - 0000 Test Lane", saveBack: true });
    const w = saveWorld();
    const got = handed(U1(key));
    const p = await got.planFn();
    assert.equal(p.canSave, true, key);
    const k = await got.opts.onSave(saveOf(savedProject(3000)), () => {});
    assert.equal(k.state, "kept", key + ": " + JSON.stringify(k));
    await k.sent;
    assert.ok(w.calls.includes("plan_save_session"), key + ": sent: " + w.calls.join());
    assert.equal(w.sessionBody.name, F1.name, key + ": under the plan's name as it is");
    closeOf(got);
  }
  // a view-only person whose row says the switch, and anyone without it: no taker, so the app's own Save (the share
  // sheet or a download - D4) is all there is
  for (const key of ["viewer_upload", "viewer", "lead", "field", "manager", "accountant_prices"]) {
    await devicePlan({ number: "A000T1", folder: "A000T1 - 0000 Test Lane", saveBack: true });
    saveWorld();
    const got = handed(U1(key));
    const p = await got.planFn();
    assert.deepEqual([p.canSave, got.opts.onSave], [undefined, null], key);
    closeOf(got);
  }
});

test("a Save is kept only for the person who opened the plan: someone else signed in since - refused, nothing kept or sent, neither person's record changed (review S5-R3-SD-1)", async () => {
  await devicePlan({ saveBack: true }, "u2");
  signIn("u2");
  const w = saveWorld({ deferred: false });
  const o2 = handed(U1("lead_upload", "u2"));
  assert.equal((await o2.planFn()).canSave, true);
  signIn("u1");
  await putPlan({ saveBack: true }, "u1");
  const before = JSON.stringify(ROW("u1"));
  const files = Object.keys(LIBFILES()).length;
  const out = await o2.opts.onSave(saveOf(savedProject(3000)), () => {});
  assert.equal(out.state, "refused");
  assert.match(out.why, /someone else signed in on this (iPad|device) since this plan opened/);
  assert.equal(JSON.stringify(ROW("u1")), before, "the other person's record unchanged");
  assert.ok(!ROW("u2").local, "none on the first person's either (the app keeps its draft)");
  assert.equal(Object.keys(LIBFILES()).length, files, "no file written");
  assert.equal(await LIB.sendWaiting(), 0);
  assert.ok(!w.calls.includes("plan_save_session"), "nothing sent");
  closeOf(o2);
  // the person who opened it, still signed in: kept as before
  signIn("u2");
  const o3 = handed(U1("lead_upload", "u2"));
  await o3.planFn();
  assert.equal((await o3.opts.onSave(saveOf(savedProject(3100)), () => {})).state, "kept");
  closeOf(o3);
  signIn("u1");
});

test("R6-SD-3 / R6-PS-1: someone else signs in on the device while an opening is read - the opening is refused and nothing is posted (open() and openOnline()); the draft word is the opener's", async () => {
  await devicePlan({ saveBack: true });
  saveWorld();
  try {
    for (const online of [null, "A900"]) {
      const got = handed(U1("lead_upload"), F1.id, online);
      const pending = got.planFn();
      signIn("u2");
      const x = await pending.then(() => null, (e) => e);
      assert.equal(x && x.code, "signin", (online ? "openOnline(): " : "open(): ") + (x && x.message));
      assert.match(x.message, /signed in/);
      closeOf(got);
      signIn("u1");
    }
    // the same person throughout: it opens, and the word is theirs
    const got = handed(U1("lead_upload"));
    assert.equal((await got.planFn()).who, await plans.whoWord("u1"));
    closeOf(got);
  } finally { signIn("u1"); }
  const src = code(read("js/plan-library.js"));
  assert.match(src, /const who = frame \? await whoWord\(line\.owner\) : "";/, "open(): the word of the opening's person");
  assert.match(src, /const who = usesFrame\(\) \? await whoWord\(by\) : "";/, "openOnline(): the same");
  assert.ok(!/whoWord\(owner\(\)\)/.test(src), "never a word read again after an await");
});

test("a waiting save found lost once, then the next Save of an opening (review R6-SD-2, on the save back's path): a second look first - found after all, the Save is refused and the waiting save is the record's again; the storage not answering, refused; really gone, the new save replaces it", async () => {
  await devicePlan({ saveBack: true });
  saveWorld();
  const me = U1("lead_upload");
  DEV.nav.onLine = false;
  try {
    const first = handed(me);
    await first.planFn();
    const k = await first.opts.onSave(saveOf(savedProject(2500)), () => {});
    assert.equal(k.state, "kept");
    await k.sent;
    closeOf(first);
    const waiting = ROW().local.file;
    await missingOnce(waiting);
    await LIB.verifyFiles();
    assert.ok(!lib.hasLocal(ROW()) && lib.lostSave(ROW()) && lib.lostSave(ROW()).file === waiting, "lost once (LW-2): " + JSON.stringify(ROW().sent));
    // the opening hands the office's copy (the waiting save is not `local` any more): its Save holds none of that
    // save's work - so the save goes only on a second "not there" (the two looks of LW-2)
    const o = handed(me);
    const p = await o.planFn();
    assert.deepEqual([p.size, p.canSave], [ROW().size, true], "the office's copy handed, not the waiting save");
    const found = await o.opts.onSave(saveOf(savedProject(2600)), () => {});
    assert.equal(found.state, "refused", JSON.stringify(found));
    assert.match(found.why, /an earlier save of this plan on this (iPad|iPhone|device) was found after all/);
    assert.ok(lib.hasLocal(ROW()) && ROW().local.file === waiting && ROW().sent === null, "the save is the record's again: " + JSON.stringify(ROW()));
    assert.ok(LIBFILES()[waiting], "never deleted on one look");
    closeOf(o);
    // lost once again; the storage not answering at the Save: nothing decided
    await missingOnce(waiting);
    await LIB.verifyFiles();
    assert.ok(lib.lostSave(ROW()) && lib.lostSave(ROW()).file === waiting);
    const o2 = handed(me);
    await o2.planFn();
    await missingOnce(waiting, "UnknownError");
    const unsure = await o2.opts.onSave(saveOf(savedProject(2600)), () => {});
    assert.equal(unsure.state, "failed", JSON.stringify(unsure));
    assert.ok(lib.lostSave(ROW()) && !lib.hasLocal(ROW()) && LIBFILES()[waiting], "nothing decided: " + JSON.stringify(ROW()));
    // really gone (the second look says so too): the new save replaces it, the lost-once note with it
    await (await DEV.fs.root.getDirectoryHandle("plan-library")).removeEntry(waiting);
    const kept = await o2.opts.onSave(saveOf(savedProject(2600)), () => {});
    assert.equal(kept.state, "kept", JSON.stringify(kept));
    const r = ROW();
    assert.ok(lib.hasLocal(r) && r.local.file !== waiting && r.local.state === "waiting", JSON.stringify(r));
    assert.equal(lib.lostSave(r), null, "the lost-once note goes with the new save");
    closeOf(o2);
  } finally { DEV.nav.onLine = true; }
});

test("a save waiting on the device when the person no longer holds \"Can upload to OneDrive\" (the owner's D5 of 2026-12-19; review MR2-1, its pins restored by review R1-TESTS-2): Open never sends it, no timer, a check sends nothing, no row offers Send now / Retry, and its row says it is not sent", async () => {
  await devicePlan({ saveBack: true });
  const w = saveWorld();
  const me = U1("lead_upload");
  DEV.nav.onLine = false;                                   // the switch holder's save is kept, and waits (offline)
  const first = handed(me);
  await first.planFn();
  const k = await first.opts.onSave(saveOf(savedProject(2500)), () => {});
  await k.sent;
  closeOf(first);
  assert.ok(lib.hasLocal(ROW()) && ROW().local.state === "waiting");
  DEV.nav.onLine = true;
  const lost = Object.assign({}, me, { can_upload_onedrive: false });                 // an admin turned the switch off
  assert.deepEqual([plans.saveBackFor(me), plans.saveBackFor(lost), plans.planFilesFor(lost)], [true, false, true]);
  const timers = [];
  LIB.useAgainClock({ set: (fn, ms) => { timers.push(ms); return timers.length; }, clear() {} });
  w.calls.length = 0;
  try {
    let got = null;
    LIB.useOpener(function (planFn, renew, onDone, onOffline, opts) { got = { planFn, opts: opts || {} }; });
    try { await LIB.openOnDevice({ itemId: F1.id, projectId: "7", number: "A900", name: F1.name, me: lost }, () => {}); } finally { LIB.useOpener(null); }
    assert.ok(got, "it opens from the device");
    const p = await got.planFn();
    assert.deepEqual([p.size, !!p.canSave, got.opts.onSave], [2500, false, null], "their latest work, no save back offered");
    await new Promise((res) => setTimeout(res, 30));
    assert.ok(!w.calls.includes("plan_save_session"), "Open sends nothing: " + w.calls.join());
    assert.equal(ROW().local.state, "waiting", "no refused send marked on it");
    assert.deepEqual(timers, [], "no timer");
    closeOf(got);
    await LIB.maybeCheck(lost, { fresh: true, force: true });
    assert.ok(!w.calls.includes("plan_save_session"), "a check sends nothing either: " + w.calls.join());
    assert.ok(lib.hasLocal(ROW()) && ROW().local.state === "waiting", "the save stays, waiting");
    // the rows: no Send now / Retry for them, and words that are true for them
    const row = (await LIB.list())[0];
    assert.equal(row.save.state, "kept");
    const theirs = rowHtml(menuRows([], { [F1.id]: row })[0], false, lost);
    assert.ok(!/data-pl-act="send"/.test(theirs) && !/Send now|Retry/.test(theirs), theirs);
    assert.match(theirs, /Saved on this (iPad|iPhone|device), not sent to OneDrive: you no longer hold Can upload to OneDrive/);
    assert.ok(!/it is sent while the portal is open/.test(theirs));
    const failed = Object.assign({}, row, { save: { state: "failed", why: "made up", final: false, code: "" } });
    assert.ok(!/Retry|tap to retry/.test(rowHtml(menuRows([], { [F1.id]: failed })[0], false, lost)), "no Retry either");
    assert.match(rowHtml(menuRows([], { [F1.id]: row })[0], false, me), /data-pl-act="send"[^>]*>Send now/, "a person who may save back is offered it as before");
    assert.equal(lib.saveTextFor(row.save, "iPad", plans.saveBackFor(me)), lib.saveText(row.save, "iPad"));
    assert.equal(lib.saveTextFor(row.save, "iPad", plans.saveBackFor(lost)), lib.heldSaveWords("iPad"));
  } finally { LIB.useAgainClock(null); }
  // pages/plan-buttons.js's state line passes the same (and the kill switch: review R3-FLOW-1)
  assert.match(code(read("js/pages/plan-buttons.js")), /saveTextFor\(s\.save, deviceWord\(typeof window !== "undefined" \? window : null\), saveBackFor\(me\), !PLAN_SAVE_BACK\)/);
  // Open's send, the check's send, and the Plans Library page's buttons and words: each asks saveBackFor
  const src = code(read("js/plan-library.js"));
  assert.match(src, /if \(online && saveBackFor\(o\.me\)\) sendSaved\(itemId\)/, "openOnDeviceNow sends only for a person who may save back");
  assert.match(src, /if \(o\.download !== false && saveBackFor\(me\)\) await sendWaiting\(\);/, "maybeCheck the same");
  const pg = code(read("js/pages/plans-library.js"));
  assert.match(pg, /if \(saveBackFor\(state\.me\) && \(sv === "kept" \|\| sv === "failed"\)\) \{/, "the Plans Library offers Send now / Retry only to them");
  assert.match(pg, /saveTextFor\(r\.save, deviceWord\(window\), saveBackFor\(state\.me\), !PLAN_SAVE_BACK\)/, "and its words are theirs");
});

test("a person who may not save back reads \"not sent\" only for a save nothing of which was sent: one that may be, or is, in OneDrive (the broker's check, its answer lost, unsettled - the 403 after the switch was removed -, waiting for its hash, unchecked) says so and asks the office (review R3-FLOW-1)", () => {
  const not = /not sent|tap to retry/i;
  const promises = /the portal checks|asks again|checked again later|goes once|getting ready to send|there is nothing to do/i;
  const forbidden = lib.unsettledWords("iPad", "forbidden");
  const landed = [
    [{ state: "checking" }, false],
    [{ state: "checking", code: "answer_lost" }, false],
    [{ state: "failed", why: forbidden, final: false, code: "unsettled" }, false],
    [{ state: "failed", why: "", final: false, code: "unsettled" }, false],
    [{ state: "failed", why: lib.needHashWords("iPad"), final: false, code: "need_hash" }, false],
    [{ state: "failed", why: lib.uncheckedWords("iPad"), final: false, code: "unchecked" }, true],
  ];
  for (const [st, reached] of landed) {
    const theirs = lib.saveTextFor(st, "iPad", false);
    assert.equal(theirs, lib.heldLandedWords("iPad", reached), JSON.stringify(st));
    assert.ok(!not.test(theirs) && !promises.test(theirs), JSON.stringify(st) + ": " + theirs);
    assert.match(theirs, reached ? /^This save reached OneDrive, / : /^This save may already be in OneDrive /);
    assert.match(theirs, /you no longer hold Can upload to OneDrive, so this iPad does not check it or send it again: ask the office to check the plan's version history in OneDrive\. It stays on this iPad\.$/);
    // the switch holder keeps saveText's contract words, which never say "not sent" either
    assert.equal(lib.saveTextFor(st, "iPad", true), lib.saveText(st, "iPad"));
    assert.ok(!not.test(lib.saveText(st, "iPad")), JSON.stringify(st));
    // PLAN_SAVE_BACK off: the same, with the kill switch's why
    assert.match(lib.saveTextFor(st, "iPad", false, true), /sending saves to OneDrive is switched off for now, so this iPad does not check it/);
  }
  // nothing of it was sent: "not sent" is true (save_back_off: the broker answers it at the session's start)
  for (const st of [{ state: "kept" }, { state: "failed", why: "made up", final: false, code: "" },
    { state: "failed", why: "made up", final: true, code: "not_saved" }, { state: "failed", why: lib.saveBackOffWords("iPad"), final: false, code: "save_back_off" }]) {
    assert.equal(lib.saveTextFor(st, "iPad", false), lib.heldSaveWords("iPad"), JSON.stringify(st));
    assert.equal(lib.saveTextFor(st, "iPad", false, true), "Saved on this iPad, not sent to OneDrive: sending saves to OneDrive is switched off for now");
  }
  // the states that are no wait of theirs keep saveText's words
  for (const st of [{ state: "sending", pct: 45 }, { state: "sending", pct: null }, { state: "sent" }, { state: "copy", name: "Plan (iPad).takeoff" }, { state: "lost" }, null]) {
    assert.equal(lib.saveTextFor(st, "iPad", false), lib.saveText(st, "iPad"), JSON.stringify(st));
  }
  assert.equal(lib.heldSaveWords("iPad"), "Saved on this iPad, not sent to OneDrive: you no longer hold Can upload to OneDrive");
});

test("a save that can never be sent (not_found, bad_base) names the way out everyone has now (the owner's D4 of 2026-12-19, copies out): open it and use Save a copy to Files in the takeoff app - the error, the row and the app's news, a switch holder without prices and a price person alike (review R4-TESTS-1)", async () => {
  const WAY_OUT = /open it and use Save a copy to Files in the takeoff app/;
  const plansStore = () => DEV.idb.dbs.get("dcr2-plan-library").stores.get("plans").data;
  try {
    for (const key of ["lead_upload", "manager_prices"]) {
      const me = U1(key);
      // not_found: the office moved the plan out of its project's folder (or deleted it) while the Save was on its way
      await devicePlan({ saveBack: true });
      const w = saveWorld();
      const o = handed(me);
      assert.equal((await o.planFn()).canSave, true, key + ": the save back");
      w.files = [];
      const tells = [];
      await (await o.opts.onSave(saveOf(savedProject(2500)), (st, x) => tells.push([st, x]))).sent;
      const l = ROW().local;
      assert.deepEqual([l && l.state, l && l.code, lib.dueToSend(ROW(), Date.now() + 365 * 86400000)], ["failed", "not_found", false], key);
      assert.equal(l.error, "OneDrive no longer has this plan in its project's folder (not as it was, and not one file of its name), so the save cannot be sent there. It stays on this device: open it and use Save a copy to Files in the takeoff app.", key);
      const row = (await LIB.list())[0];
      const rowText = lib.saveTextFor(row.save, "iPad", plans.saveBackFor(me));
      const news = tells.filter((x) => x[0] === "failed").map((x) => String(x[1] && x[1].why));
      assert.ok(news.length && rowText.startsWith("Not sent"), key + ": " + JSON.stringify({ rowText, tells: tells.map((x) => x[0]) }));
      for (const [where, text] of [["the error", l.error], ["the row", rowText], ["the app's news", news.join(" | ")]]) {
        assert.match(text, WAY_OUT, key + ", " + where + ": " + text);
      }
      closeOf(o);
      // bad_base: a waiting save whose record lost the version it was made on (it cannot be matched to one in OneDrive)
      await devicePlan({ saveBack: true });
      saveWorld();
      DEV.nav.onLine = false;
      const o2 = handed(me);
      await o2.planFn();
      await (await o2.opts.onSave(saveOf(savedProject(2600)), () => {})).sent;
      DEV.nav.onLine = true;
      closeOf(o2);
      assert.ok(lib.hasLocal(ROW()) && ROW().local.state === "waiting", key + ": the save waits (offline)");
      const r = structuredClone(ROW());
      r.local.base = "";
      plansStore().set(r.key, r);
      const x = await LIB.sendSaved(F1.id, { manual: true }).then(() => null, (e) => e);
      assert.equal(x && x.code, "bad_base", key + ": " + (x && x.message));
      assert.equal(x.message, "This save cannot be matched to a version of the plan in OneDrive. It stays on this device: use Save a copy to Files in the takeoff app.", key);
      assert.deepEqual([ROW().local.error, ROW().local.code, lib.dueToSend(ROW(), Date.now() + 365 * 86400000)], [x.message, "bad_base", false], key);
      const row2 = (await LIB.list())[0];
      assert.match(lib.saveTextFor(row2.save, "iPad", plans.saveBackFor(me)), /use Save a copy to Files in the takeoff app/, key + ": the row");
    }
  } finally { DEV.nav.onLine = true; }
});

test("the purge (the owner's D8 of 2026-12-19): never on lost prices - a person who loses Sees prices (and the switch) keeps the plans and the save waiting on the device; a turned-off account's go, and so do they on the broker's 403", async () => {
  await devicePlan({ saveBack: true });
  const w = saveWorld();
  const me = U1("manager_prices");
  DEV.nav.onLine = false;
  const o = handed(me);
  await o.planFn();
  const k = await o.opts.onSave(saveOf(savedProject(3000)), () => {});
  await k.sent;
  closeOf(o);
  DEV.store.setItem("dcr2-plan-owners", JSON.stringify(["u1"]));
  DEV.nav.onLine = true;
  w.calls.length = 0;
  const lost = Object.assign({}, me, { can_see_prices: false, can_upload_onedrive: false });
  await LIB.maybeCheck(lost, { fresh: true, force: true });
  assert.ok(ROW() && lib.hasLocal(ROW()), "lost prices and the switch: the plan and the waiting save stay");
  assert.ok(w.calls.includes("plans_list"), "the check ran as for anyone: " + w.calls.join());
  assert.ok(!w.calls.includes("plan_save_session"), "never sent without the switch (review MR2-1)");
  // the account turned off (a profile read online): everything of theirs goes, and the page says why
  await LIB.maybeCheck(Object.assign({}, lost, { active: false }), { fresh: true });
  assert.deepEqual([PLANS().length, Object.keys(LIBFILES()).length], [0, 0], "the record, its copy and the save");
  assert.equal(lib.purgeText({ plans: 1, unsent: 1, takeoff: false }, "iPad").indexOf("Your account no longer opens plan files, so "), 0);
  // the broker's 403 (the agents account, a person turned off since the profile was read): checkUpdates' purge, once
  // the profile read again says the account may no longer open plans (review R1-FLOW-1)
  await devicePlan({ saveBack: true });
  useClient({ functions: { invoke: async () => http(403, { error: "forbidden", message: "You don't have permission to do that." }) } });
  let reads = 0;
  LIB.useProfileReader(async () => { reads++; return Object.assign({}, me, { active: false }); });
  try {
    await LIB.maybeCheck(me, { fresh: true, force: true });
  } finally { LIB.useProfileReader(null); }
  assert.deepEqual([PLANS().length, reads], [0, 1], "purged on the 403, the profile read once");
  for (const [label, reader] of [["the agents account", async () => Object.assign({}, me, { role: "agents" })],
    ["a profile gone", async () => null], ["inactive at the read", async () => { throw Object.assign(new Error("x"), { code: "account_inactive" }); }]]) {
    await devicePlan({ saveBack: true });
    LIB.useProfileReader(reader);
    try {
      await LIB.maybeCheck(me, { fresh: true, force: true });
    } finally { LIB.useProfileReader(null); }
    assert.equal(PLANS().length, 0, label + ": purged");
  }
  // the pages: the fail-safe purge only for a profile the gate leaves out (turned off, the agents account)
  const src = code(read("js/plan-library.js"));
  assert.match(src, /if \(!planFilesFor\(me\)\) \{\s*if \(o\.fresh && tracesHere\(who\)\) tellPurge\(await purgeOwner\(who\)\);\s*return;\s*\}/);
  assert.match(src, /if \(sum && sum\.purged\) \{ tellPurge\(sum\.purged\); return; \}/, "checkUpdates' purge");
  assert.match(code(read("js/sb.js")), /export async function forgetSavedPlans\(/, "the turned-off account's purge at sign-in");
  assert.match(code(read("js/pages/plans-library.js")), /if \(!planFilesFor\(state\.me\)\) \{\s*let gone = null;/);
});

test("the purge never follows an OLDER broker's 403 (review R1-FLOW-1): its plans_list answers an active person without prices \"Plan files are for the people who see prices.\" - a switch holder's plans and the save waiting on the device stay, and so does the tablet's takeoff data; nothing either when the profile cannot be read", async () => {
  await devicePlan({ saveBack: true });
  saveWorld();
  const me = U1("lead_upload");
  DEV.nav.onLine = false;
  const o = handed(me);
  await o.planFn();
  const k = await o.opts.onSave(saveOf(savedProject(3100)), () => {});
  await k.sent;
  closeOf(o);
  DEV.nav.onLine = true;
  DEV.store.setItem("dcr2-plan-owners", JSON.stringify(["u1"]));
  const files = Object.keys(LIBFILES()).sort();
  assert.ok(lib.hasLocal(ROW()) && files.length === 2, "a plan and a save waiting here: " + files.join());
  // what the takeoff app keeps on this tablet (made up, as tests/p7-library.test.mjs's purge test seeds it): a kept
  // copy, a draft with a unit cost, their indexes, the hint that u1 opened the app here - none of it may go on this 403
  // (review R2-TESTS-1)
  const kept = await DEV.fs.root.getDirectoryHandle("plans-kept", { create: true });
  (await kept.getFileHandle("kabc-1.takeoff", { create: true })).bytes = new Uint8Array(10);
  await new Promise((done) => {
    const r = DEV.idb.open("ptt-drafts", 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("drafts")) r.result.createObjectStore("drafts"); };
    r.onsuccess = () => { const t = r.result.transaction("drafts", "readwrite"); t.objectStore("drafts").put({ items: [{ unit_cost: 4.25 }] }, "A900 Bid.takeoff|1500"); t.oncomplete = () => { r.result.close(); done(); }; };
  });
  const TAKEOFF_KEYS = { "ptt.keptPlans.v1": JSON.stringify({ v: 1, entries: [{ file: "kabc-1.takeoff" }] }), "ptt.recent.v1": "[\"A900 Bid.takeoff\"]",
    "dcr2-takeoff-users": JSON.stringify(["u1"]) };
  for (const [k, v] of Object.entries(TAKEOFF_KEYS)) DEV.store.setItem(k, v);
  const takeoffStays = (label) => {
    assert.ok(DEV.fs.root.entries.has("plans-kept") && DEV.fs.files("plans-kept")["kabc-1.takeoff"], label + ": the takeoff app's kept copy stays");
    assert.deepEqual(DEV.idb.rows("ptt-drafts", "drafts"), [{ items: [{ unit_cost: 4.25 }] }], label + ": its draft stays");
    for (const [k, v] of Object.entries(TAKEOFF_KEYS)) assert.equal(DEV.store.getItem(k), v, label + ": " + k + " stays");
  };
  takeoffStays("seeded");
  useClient({ functions: { invoke: async () => http(403, { error: "forbidden", message: "Plan files are for the people who see prices." }) } });
  for (const [label, reader] of [["the profile says active", async () => me],
    ["the profile not read (offline)", async () => { throw Object.assign(new Error("No connection"), { code: "offline", status: 0 }); }]]) {
    let reads = 0;
    LIB.useProfileReader(async () => { reads++; return reader(); });
    try {
      await LIB.maybeCheck(me, { fresh: true, force: true });
      await assert.rejects(LIB.checkUpdates(), (e) => e && e.code === "forbidden", label + ": Check now says the refusal");
    } finally { LIB.useProfileReader(null); }
    assert.equal(reads, 2, label + ": asked before anything goes");
    assert.ok(ROW() && lib.hasLocal(ROW()), label + ": the plan and its save stay: " + JSON.stringify(ROW()));
    assert.deepEqual(Object.keys(LIBFILES()).sort(), files, label + ": every file stays");
    assert.equal(DEV.store.getItem("dcr2-plan-owners"), JSON.stringify(["u1"]), label + ": the owner hint stays");
    takeoffStays(label);
  }
  // (the takeoff app's made-up data taken away again for the tests after this one)
  DEV.idb.dbs.delete("ptt-drafts");
  DEV.fs.root.entries.delete("plans-kept");
  for (const k of Object.keys(TAKEOFF_KEYS)) DEV.store.removeItem(k);
  const src = code(read("js/plan-library.js"));
  assert.match(src, /x\.code === "forbidden" && x\.info && x\.info\.error === "forbidden" && await plansClosedNow\(\)\) \{\s*sum\.purged = await purgeOwner\(who\);/,
    "checkUpdates purges only after the profile's look");
  assert.match(src, /return !planFilesFor\(p\);/);
});

/* ── Files and Search (the owner's D2, D3 of 2026-12-19) ───────────────────────────────────────────────────────── */

const NONE = { prices: false, financials: false }, PRICES = { prices: true, financials: false }, FIN = { prices: false, financials: true }, ALL = { prices: true, financials: true };

test("Files, the rules (D3, the broad reading of 2026-12-20): plan files by fileNameHidden - any name, a money stem too, for everybody - folders and every other file by nameHidden as live; uploads of plan files with any name for everybody, under a priced, money or amount folder never without its switch; acceptFor the same for everyone; paths.ts held equal when DCR Desktop 2's broker has the rule", async () => {
  const shown = ["Bid $12,000.takeoff", "A900 Estimate.pdfnotes", "Quote 3.takeoff", "Plan.pdfnotes"];
  const money = ["Invoice 4.takeoff", "Contract payments.takeoff", "A753Receipt.pdfnotes", "Payment $4,500.takeoff"];
  const others = ["Estimate A900.pdf", "Deck $4,500.pdf", "Invoice 4.pdf", "Lumber $300.pdf"];
  // the narrow reading's one switch point is gone from the page (paths.ts and the demo: below)
  assert.ok(!("planMoneyHidden" in OD), "no planMoneyHidden in map/onedrive.js");
  for (const n of shown.concat(money)) for (const v of [NONE, PRICES, FIN, ALL]) {
    assert.equal(OD.fileNameHidden(n, v), false, n + " " + JSON.stringify(v));
    assert.equal(OD.uploadProblem(n, v), null, "upload " + n + " " + JSON.stringify(v));
  }
  for (const n of others) for (const v of [NONE, PRICES, FIN, ALL]) assert.equal(OD.fileNameHidden(n, v), OD.nameHidden(n, v), "as live: " + n);
  assert.ok(OD.nameHidden("Estimate A900.pdf", NONE) && OD.nameHidden("Deck $4,500.pdf", NONE) && OD.nameHidden("Estimates", NONE), "still hidden without prices");
  assert.ok(OD.uploadProblem("Lumber $300.pdf", NONE) && OD.uploadProblem("Estimate.pdf", NONE), "still refused without prices");
  assert.ok(OD.nameHidden("Invoice 4.pdf", PRICES) && OD.uploadProblem("Invoice 4.pdf", PRICES).message === OD.MESSAGES.money, "a non-plan money name keeps financials");
  // a folder keeps its rule, a .takeoff "folder" too - and a plan file's folders keep every test (a plan under them
  // stays hidden and refused without the switch)
  assert.ok(OD.nameHidden("Old.takeoff", NONE) && OD.folderProblem("Estimates", NONE));
  for (const f of ["Estimates", "Bids", "Invoices", "Payments", "Deck $4,500"]) {
    assert.ok(OD.nameHidden(f, NONE) && OD.folderProblem(f, NONE), "a plan's folder without prices: " + f);
  }
  for (const f of ["Invoices", "Payments", "Subcontractor Invoices"]) {
    assert.ok(OD.nameHidden(f, PRICES) && OD.folderProblem(f, PRICES) && !OD.nameHidden(f, ALL) && !OD.folderProblem(f, ALL), "a money folder needs financials: " + f);
  }
  for (const v of [NONE, PRICES, FIN, ALL]) {
    assert.match(OD.acceptFor(v), /(^|,)\.takeoff(,|$)/);
    assert.match(OD.acceptFor(v), /(^|,)\.pdfnotes(,|$)/);
  }
  // the Files page uses them (js/pages/project-files.js: a browser module - read here)
  const page = code(read("js/pages/project-files.js"));
  assert.match(page, /e\.folder \? !OD\.nameHidden\(e\.name, v\) : !OD\.fileNameHidden\(e\.name, v\)/);
  assert.match(page, /function shownName\(ctx, name\) \{\s*const n = String\(name == null \? "" : name\);\s*return OD\.planNameAsTyped\(n\) \? n : ctx\.words\("file"\)\(n\);\s*\}/);
  // a FOLDER's caption keeps the mask, also one named like a plan file (D3 opens plan files, never folders; review
  // R1-FLOW-3): the two functions as the page has them, then every place a folder's name is shown
  const two = new Function("OD", /function shownName\(ctx, name\) \{[\s\S]*?\n\}\n/.exec(page)[0] + /function shownFolder\(ctx, name\) \{[\s\S]*?\n\}\n/.exec(page)[0] +
    "return { shownName: shownName, shownFolder: shownFolder };")(OD);
  const mctx = { words: () => maskAmounts };
  assert.deepEqual([two.shownName(mctx, "Deck $4,500.takeoff"), two.shownFolder(mctx, "Deck $4,500.takeoff"), two.shownName(mctx, "Deck $4,500.pdf")],
    ["Deck $4,500.takeoff", "Deck (amount hidden).takeoff", "Deck (amount hidden).pdf"]);
  for (const site of [/const n = i < 2 \? c\.name : shownFolder\(ctx, c\.name\);/, /f\.path\.length > 1 \? shownFolder\(ctx, f\.name\) : f\.name/,
    /esc\(shownFolder\(ctx, c\.label\)\)/, /esc\(shownFolder\(ctx, j\.label \|\| j\.folder \|\| ""\)\)/, /const n = i === 0 \? c\.name : shownFolder\(ctx, c\.name\);/,
    /const name = e\.folder \? shownFolder\(ctx, e\.name\) : shownName\(ctx, e\.name\);/, /const label = shownFolder\(st\.ctx, evt\.job\.label \|\| evt\.job\.folder \|\| ""\);/]) {
    assert.match(page, site);
  }
  assert.equal((page.match(/shownFolder\(/g) || []).length, 8, "the function and its seven folder places");
  // DCR Desktop 2's paths.ts (DCR_DESKTOP2_DIR, else next to this repository): the same answers once it has the rule
  const d2 = process.env.DCR_DESKTOP2_DIR || fileURLToPath(new URL("../../DCR Desktop 2/", import.meta.url));
  let P = null;
  try { P = await import(pathToFileURL(join(d2, "supabase", "functions", "onedrive", "paths.ts")).href); } catch (e) { P = null; }
  if (!P || typeof P.isPlanFile !== "function") return;              // not there yet: tools/schema-check-p7-onedrive.mjs says so
  assert.deepEqual(Array.from(P.UPLOAD_EXTS).sort(), OD.UPLOAD_EXTS.slice().sort());
  assert.ok(!("PRICED_UPLOAD_EXTS" in P));
  assert.ok(!("planMoneyHidden" in P), "no planMoneyHidden in paths.ts (the broad reading)");
  for (const n of shown.concat(money, others, ["~$Bid.takeoff", "Plan.Takeoff", "x.takeoff.tmp", "Plan.ｔａｋｅｏｆｆ", "Plan．takeoff", "Plan.ｐｄｆｎｏｔｅｓ"])) {
    assert.equal(OD.isPlanFile(n), P.isPlanFile(n), n);
    for (const v of [NONE, PRICES, FIN, ALL]) {
      const mine = OD.uploadProblem(n, v), theirs = P.uploadName(n, v);
      assert.equal(mine ? mine.code : null, "code" in theirs ? theirs.code : null, "upload " + n + " " + JSON.stringify(v));
      if (mine && mine.message === OD.MESSAGES.planType) assert.equal(theirs.message, OD.MESSAGES.planType, "the same words: " + n);
      assert.equal(OD.fileNameHidden(n, v), P.fileNameHidden(n, v), n + " " + JSON.stringify(v));
    }
  }
});

test("Search (D2): a plan file's name as typed for a person without prices, any other file's masked; a needle with digits keeps the plan hit ('12,000' finds 'Bid $12,000.takeoff') and never spells out another file's amount; items and tasks keep their masks (D6)", () => {
  const res = { files: [{ name: "Bid $12,000.takeoff", project_id: 7, folder: "Floor Plans" }, { name: "Notes $300.pdfnotes", project_id: 7, folder: "Floor Plans" },
    { name: "Deck $4,500.pdf", project_id: 7, folder: "Documents" }] };
  const titles = (q, prices) => ((toGroups(res, { mask: prices ? (t) => t : maskAmounts, prices, q }).find((x) => x.key === "files") || { items: [] }).items.map((i) => i.title));
  assert.deepEqual(titles("", false), ["Bid $12,000.takeoff", "Notes $300.pdfnotes", "Deck (amount hidden).pdf"]);
  assert.deepEqual(titles("12,000", false), ["Bid $12,000.takeoff"], "the plan hit kept");
  assert.deepEqual(titles("300", false), ["Notes $300.pdfnotes"]);
  assert.deepEqual(titles("4,500", false), [], "another file's amount never spelled out");
  // a person with prices: every name as it is (the needle is the server's search alone)
  assert.deepEqual(titles("4,500", true), ["Bid $12,000.takeoff", "Notes $300.pdfnotes", "Deck $4,500.pdf"]);
  const other = toGroups({ items: [{ name: "Rail $12,000", project_id: 7, project_number: "A900" }], tasks: [{ title: "Pay $300", project_id: 7, status: "open" }] },
    { mask: maskAmounts, prices: false, q: "" });
  assert.ok(other.length === 2 && !/12,000|\$300/.test(JSON.stringify(other)), JSON.stringify(other));
});

/* ── the demo broker (tools/fake/p7-onedrive.js): plans for everyone, names as they are; the Files rules of D3 ───── */

const skip = !available && "the demo database (tools/fake) is not here";
async function demo() {
  const F = await loadFake();
  const E = await freshEngine(new Date());
  const id = (key) => F.PEOPLE.find((p) => p.key === key).id;
  const as = (key) => { const c = clientAs(E, key ? id(key) : null); useClient({ from: c.from, rpc: c.rpc, storage: c.storage, functions: c.functions }); };
  return { F, E, id, as, ext: E.exts.find((x) => x.name === "p7-onedrive"), pid: E.rows.projects.find((p) => p.number === "A267").id };
}
/** The page's uploader over the demo (its upload URL answered by the demo's own http(): no network). */
function demoUpload(ext, pid, items) {
  const up = createUploader({
    send: async (req) => {
      const r = ext.http(req.method, req.url, Object.assign({}, req.headers), req.body);
      return { status: r.status, header: (n) => r.headers[String(n).toLowerCase()] || null, text: () => (typeof r.body === "string" ? r.body : "") };
    },
    broker: {
      session: (j) => onedrive.uploadSession({ projectId: j.projectId, folder: j.folder, relDir: j.relDir, name: j.name, size: j.size }),
      done: (j, itemId, ticket) => onedrive.uploadDone(j.projectId, itemId, ticket),
      find: (j) => onedrive.findFile(j.projectId, [j.folder].concat(j.relDir ? j.relDir.split("/") : []), j.target || j.name, j.size),
    },
    setTimeout: (fn) => setTimeout(fn, 0),
  });
  for (const [folder, relDir, name] of items) up.add({ projectId: pid, file: new File([new Uint8Array(20)], name), folder, relDir, name });
  return new Promise((resolve) => { const check = () => (up.active() ? setTimeout(check, 5) : resolve(up.list())); check(); });
}

test("demo broker: plans_list and plan_link answer every active person with every name as it is (D1, D2), and nothing else is asked of them (a masked key: 400); the agents account and a turned-off person refused; save_back and plan_save_session by the upload switch, prices or not - never a view-only person", { skip }, async () => {
  const { E, id, as, ext, pid } = await demo();
  const added = ext.addPlanFile("A267", "A267 Extra $4,500.takeoff");
  assert.ok(added, "a made-up plan with an amount in its name");
  // the demo's people: the lead and the manager with prices hold "Can upload to OneDrive" (tools/fake/p7-onedrive.js seed)
  const SWITCH = { admin: true, manager_prices: true, lead: true, accountant: false, manager: false, field: false, viewer: false };
  for (const [key, sw] of Object.entries(SWITCH)) {
    as(key);
    const listed = (await onedrive.call({ op: "plans_list", project_ids: [pid] })).projects[String(pid)];
    const n = listed.files.map((f) => f.name);
    assert.ok(n.length >= 4 && n.includes("A267 Extra $4,500.takeoff"), key + ": every plan, as it is: " + n);
    assert.equal(listed.save_back, sw, key + ": plans_list's save_back - the upload switch");
    const link = await onedrive.planLink(pid, added.id);
    assert.deepEqual([link.name, link.saveBack], ["A267 Extra $4,500.takeoff", sw], key + ": plan_link");
    const bad = await onedrive.call({ op: "plans_list", project_ids: [pid], masked: true }).then(() => null, (x) => x);
    assert.equal(bad && bad.code, "invalid", key + ": a key no Portal sends");
    const s = await onedrive.call({ op: "plan_save_session", project_id: pid, item_id: added.id, version: added.version, size: 10, name: added.name }).then((x) => ({ x }), (e) => ({ e }));
    if (sw) assert.ok(s.x && s.x.ticket && s.x.name === "A267 Extra $4,500.takeoff", key + ": a session, the name as it is");
    else assert.deepEqual([s.e && s.e.code, s.e && s.e.message], ["forbidden", 'Saving plans to OneDrive needs the "Can upload to OneDrive" switch (an admin turns it on).'], key);
  }
  for (const key of ["agents", "inactive"]) {
    as(key);
    const e = await onedrive.call({ op: "plans_list", project_ids: [pid] }).then(() => null, (x) => x);
    assert.equal(e && e.code, "forbidden", key);
  }
  // a view-only person whose row says "Can upload to OneDrive" (a hand-built row: the database never lets one hold it)
  const viewer = E.rows.profiles.find((p) => p.id === id("viewer"));
  viewer.can_upload_onedrive = true;
  try {
    as("viewer");
    assert.equal((await onedrive.call({ op: "plans_list", project_ids: [pid] })).projects[String(pid)].save_back, false);
    assert.equal((await onedrive.planLink(pid, added.id)).saveBack, false);
    const s = await onedrive.call({ op: "plan_save_session", project_id: pid, item_id: added.id, version: added.version, size: 10, name: added.name }).then(() => null, (e) => e);
    assert.equal(s && s.code, "forbidden");
  } finally { viewer.can_upload_onedrive = false; }
});

test("demo Files (D3, the broad reading): a lead without prices or financials lists the plan files as typed - a money-named one too, recorded - and uploads them with any name; a plan under an Invoices folder lands unrecorded and stays hidden; the estimate, an amount, a non-plan money name and the Estimates folder stay hidden and refused; a person with financials lists the money-named plan", { skip }, async () => {
  const { E, id, as, ext, pid } = await demo();
  as("admin");
  const put = await demoUpload(ext, pid, [["Floor Plans", "", "Bid $12,000.takeoff"], ["Floor Plans", "", "A900 Estimate.pdfnotes"], ["Floor Plans", "", "Invoice 4.takeoff"],
    ["Documents", "", "Estimate A900.pdf"], ["Documents", "", "Deck $4,500.pdf"], ["Documents", "Estimates", "Takeoff notes.pdf"], ["Floor Plans", "Invoices", "Level 2.takeoff"]]);
  assert.deepEqual(put.map((j) => j.state), ["done", "done", "done", "done", "done", "done", "done"], JSON.stringify(put.map((j) => j.error)));
  // recorded in the project's file list: the plan files with any name, a money one too (D3, the broad reading: a plan's
  // own name is left out of the words); a plan's folders and every other file's words as live (record_onedrive_file:
  // priced_name, amount_name)
  assert.deepEqual(put.map((j) => [j.result.recorded, j.result.reason || null]),
    [[true, null], [true, null], [true, null], [false, "priced_name"], [false, "amount_name"], [false, "priced_name"], [false, "priced_name"]]);
  // (and a plan, a money-named one too, under a folder that quotes an amount: unrecorded, amount_name)
  const inAmt = await demoUpload(ext, pid, [["Floor Plans", "Deck $4,500", "Level 6.takeoff"], ["Floor Plans", "Deck $4,500", "Invoice 6.takeoff"]]);
  assert.deepEqual(inAmt.map((j) => [j.state, j.result && j.result.recorded, j.result && j.result.reason]),
    [["done", false, "amount_name"], ["done", false, "amount_name"]], JSON.stringify(inAmt.map((j) => j.error)));
  // the items the admin sees there (review fix round 1, R1-TESTS-3: the demo broker's whole-path test, pathHidden, for
  // a plan file - its folders keep every test in download and list too, not only in the Floor Plans listing)
  const hiddenPlans = [];
  for (const [dir, name] of [["Floor Plans/Invoices", "Level 2.takeoff"], ["Floor Plans/Deck $4,500", "Level 6.takeoff"], ["Floor Plans/Deck $4,500", "Invoice 6.takeoff"]]) {
    const it = (await onedrive.list(pid, dir)).entries.find((e) => e.name === name);
    assert.ok(it && it.id, "the admin lists " + dir + "/" + name);
    assert.ok((await onedrive.download(pid, it.id)).url, "the admin downloads " + dir + "/" + name);
    hiddenPlans.push([dir, name, it.id]);
  }
  as("lead");
  const notThere = (p) => p.then(() => null, (x) => (x && x.code) || String(x));
  for (const [dir, name, itemId] of hiddenPlans) {
    assert.equal(await notThere(onedrive.download(pid, itemId)), "not_found", "the lead downloads " + dir + "/" + name);
    assert.equal(await notThere(onedrive.list(pid, dir)), "not_found", "the lead lists into " + dir);
  }
  const floor = (await onedrive.list(pid, "Floor Plans")).entries.map((e) => e.name);
  const docs = (await onedrive.list(pid, "Documents")).entries.map((e) => e.name);
  assert.ok(floor.includes("Bid $12,000.takeoff") && floor.includes("A900 Estimate.pdfnotes"), "the plan files as typed: " + floor);
  assert.ok(floor.includes("Invoice 4.takeoff"), "a money-named plan without financials: listed (the broad reading)");
  assert.ok(!floor.includes("Invoices"), "a plan's money folder: hidden without the switch");
  assert.ok(!docs.some((n) => ["Estimate A900.pdf", "Deck $4,500.pdf", "Estimates"].includes(n)), "every other file as live: " + docs);
  // the page shows what the broker lists (its own filter agrees, row for row)
  for (const n of floor) assert.equal(OD.fileNameHidden(n, NONE), false, n);
  // the lead's own uploads (the switch, no prices or financials): a money-named plan too, recorded
  const mine = await demoUpload(ext, pid, [["Floor Plans", "", "Plan.pdfnotes"], ["Floor Plans", "", "Bid $9,800.takeoff"], ["Floor Plans", "", "Receipt 7.takeoff"]]);
  assert.deepEqual(mine.map((j) => [j.state, j.result && j.result.recorded]), [["done", true], ["done", true], ["done", true]], JSON.stringify(mine.map((j) => j.error)));
  for (const [name, folder] of [["Invoice 4.pdf", "Documents"], ["Lumber $300.pdf", "Documents"], ["Estimate.pdf", "Documents"]]) {
    const e = await onedrive.uploadSession({ projectId: pid, folder, name, size: 10 }).then(() => null, (x) => x);
    assert.deepEqual([e && e.code, e && e.field], ["invalid", "name"], name);
  }
  // a plan under a priced, money or amount folder: refused for the lead (its folders keep every test)
  for (const relDir of ["Invoices", "Bids", "Deck $4,500"]) {
    const e = await onedrive.uploadSession({ projectId: pid, folder: "Floor Plans", relDir, name: "Level 5.takeoff", size: 10 }).then(() => null, (x) => x);
    assert.deepEqual([e && e.code, e && e.field], ["invalid", "rel_dir"], relDir);
  }
  // a person with financials and without prices (the demo's accountant, its prices turned off here) lists it as typed
  const acc = E.rows.profiles.find((p) => p.id === id("accountant"));
  const was = acc.can_see_prices;
  acc.can_see_prices = false;
  try {
    as("accountant");
    const theirs = (await onedrive.list(pid, "Floor Plans")).entries.map((e) => e.name);
    assert.ok(theirs.includes("Invoice 4.takeoff") && theirs.includes("Bid $12,000.takeoff"), "with financials: " + theirs);
    assert.ok(!(await onedrive.list(pid, "Documents")).entries.some((e) => e.name === "Estimate A900.pdf"), "the estimate still needs prices");
  } finally { acc.can_see_prices = was; }
});

test("demo Files: a folder named like a plan file is a folder (D3 opens plan FILES only; review R3-TESTS-2) - \"Bid $8,000.takeoff\" under Floor Plans is hidden from a lead without prices: not listed, nothing listed or downloaded below it, an upload that ends up inside it not_found; the admin sees it all", { skip }, async () => {
  const { E, as, ext, pid } = await demo();
  as("admin");
  const put = await demoUpload(ext, pid, [["Floor Plans", "Level 3", "Sheet A3.pdf"]]);
  assert.deepEqual(put.map((j) => j.state), ["done"], JSON.stringify(put.map((j) => j.error)));
  const names = async (path) => (await onedrive.list(pid, path)).entries.map((e) => e.name);
  const refused = (p) => p.then(() => null, (x) => (x && x.code) || String(x));
  as("lead");
  assert.ok((await names("Floor Plans")).includes("Level 3"), "a plain folder: listed");
  const sheet = (await onedrive.list(pid, "Floor Plans/Level 3")).entries.find((e) => e.name === "Sheet A3.pdf");
  assert.ok(sheet, "and what is in it");
  // renamed so in OneDrive
  const row = E.rows.demo_onedrive_items.find((r) => r.folder && r.name === "Level 3");
  row.name = "Bid $8,000.takeoff";
  assert.ok(!(await names("Floor Plans")).includes("Bid $8,000.takeoff"), "the folder is hidden: an amount in its name (list)");
  assert.equal(await refused(onedrive.list(pid, "Floor Plans/Bid $8,000.takeoff")), "not_found", "listing into it");
  assert.equal(await refused(onedrive.download(pid, sheet.id)), "not_found", "a file inside it");
  // an upload of the lead's (the switch) whose folder is renamed so before its upload_done: not_found, nothing recorded
  const s = await onedrive.uploadSession({ projectId: pid, folder: "Floor Plans", relDir: "Level 4", name: "Sheet A4.pdf", size: 10 });
  const last = ext.http("PUT", s.uploadUrl, { "Content-Range": "bytes 0-9/10" }, new Blob([new Uint8Array(10)]));
  const made = JSON.parse(typeof last.body === "string" ? last.body : "{}");
  assert.ok(made && typeof made.id === "string", "the last chunk made the file: " + last.status);
  E.rows.demo_onedrive_items.find((r) => r.folder && r.name === "Level 4").name = "Bid $9,000.takeoff";
  const rowsBefore = E.rows.files ? E.rows.files.length : 0;
  assert.equal(await refused(onedrive.uploadDone(pid, made.id, s.ticket)), "not_found", "upload_done");
  assert.equal(E.rows.files ? E.rows.files.length : 0, rowsBefore, "nothing recorded");
  // a person with prices sees it all
  as("admin");
  assert.ok((await names("Floor Plans")).includes("Bid $8,000.takeoff"));
  assert.deepEqual(await names("Floor Plans/Bid $8,000.takeoff"), ["Sheet A3.pdf"]);
  assert.ok((await onedrive.download(pid, sheet.id)).url, "the admin downloads it");
});

test("demo broker = the page = paths.ts on plan files (review R2-TESTS-2): isPlanFile, a folder's and a file's name rules and an upload's answer, name by name and person by person - a plan type in other characters (\".ｔａｋｅｏｆｆ\", \"．takeoff\", a ligature) refused file_type for everybody", { skip }, async () => {
  const { F, E, id, as, pid } = await demo();
  const R = F.onedriveNameRules;
  assert.ok(R && typeof R.isPlanFile === "function", "the demo's rules are reachable");
  assert.ok(!("planMoneyHidden" in R), "no planMoneyHidden in the demo (the broad reading)");
  const names = ["Level 1.takeoff", "Bid $12,000.takeoff", "A900 Estimate.pdfnotes", "Quote 3.takeoff", "Plan.pdfnotes", "Plan.Takeoff", "Plan.PDFNOTES",
    "Invoice 4.takeoff", "Contract payments.takeoff", "Estimate A900.pdf", "Deck $4,500.pdf", "Invoice 4.pdf", "Lumber $300.pdf", "Level 1.pdf",
    "Plan.ｔａｋｅｏｆｆ", "Plan．takeoff", "Plan.takeo\ufb00", "Plan.ｐｄｆｎｏｔｅｓ", "Bid $12,000.ｔａｋｅｏｆｆ", "~$Bid.takeoff", "x.takeoff.tmp"];
  const d2 = process.env.DCR_DESKTOP2_DIR || fileURLToPath(new URL("../../DCR Desktop 2/", import.meta.url));
  let P = null;
  try { P = await import(pathToFileURL(join(d2, "supabase", "functions", "onedrive", "paths.ts")).href); } catch (e) { P = null; }
  if (P && typeof P.isPlanFile !== "function") P = null;               // an older broker: the page and the demo only
  const lead = E.rows.profiles.find((p) => p.id === id("lead"));
  const was = [lead.can_see_prices, lead.can_see_financials];
  try {
    for (const n of names) {
      assert.equal(R.isPlanFile(n), OD.isPlanFile(n), "isPlanFile " + n);
      if (P) assert.equal(R.isPlanFile(n), P.isPlanFile(n), "isPlanFile (paths.ts) " + n);
      for (const v of [NONE, PRICES, FIN, ALL]) {
        const tag = n + " " + JSON.stringify(v);
        assert.equal(R.fileNameHidden(n, v), OD.fileNameHidden(n, v), "a file " + tag);
        assert.equal(R.nameHidden(n, v), OD.nameHidden(n, v), "a folder " + tag);
        if (P) {
          assert.equal(R.fileNameHidden(n, v), P.fileNameHidden(n, v), "a file (paths.ts) " + tag);
          assert.equal(R.nameHidden(n, v), P.nameHidden(n, v), "a folder (paths.ts) " + tag);
        }
        // an upload by a switch holder with these switches (the demo's lead, its own switches set here)
        lead.can_see_prices = v.prices;
        lead.can_see_financials = v.financials;
        as("lead");
        const e = await onedrive.uploadSession({ projectId: pid, folder: "Floor Plans", name: n, size: 10 }).then(() => null, (x) => x);
        const page = OD.uploadProblem(n, v);
        assert.equal(e ? e.code : null, page ? page.code : null, "upload " + tag + ": " + (e && e.message));
        if (page && page.message === OD.MESSAGES.planType) assert.equal(e.message, OD.MESSAGES.planType, "the same words: " + n);
        if (P) {
          const theirs = P.uploadName(n, v);
          assert.equal(e ? e.code : null, "code" in theirs ? theirs.code : null, "upload (paths.ts) " + tag);
        }
      }
    }
    // the three spellings refused for everybody, the admin too
    as("admin");
    for (const n of ["Plan.ｔａｋｅｏｆｆ", "Plan．takeoff", "Plan.takeo\ufb00"]) {
      const e = await onedrive.uploadSession({ projectId: pid, folder: "Floor Plans", name: n, size: 10 }).then(() => null, (x) => x);
      assert.deepEqual([e && e.code, e && e.message], ["file_type", OD.MESSAGES.planType], n);
    }
  } finally { [lead.can_see_prices, lead.can_see_financials] = was; }
});

/* ── rule M (the owner's answer of 2026-12-20: "Markup follows its PDF") ──────────────────────────────────────── */

// A PDF's markup file - the old portal's "<pdf name>.PDFNotes" beside its PDF - is hidden, refused and shown as its
// PDF's name would be; every other plan file keeps any name. The shared cases are DCR Desktop 2's
// tools/pglite_check/pdf_markup_cases.json (tests/vectors/pdf-markup-cases.json is a byte copy, compared below when
// DCR_DESKTOP2_DIR names Desktop 2): 'needs' is the database's answer, 'broker_needs' the broker's where they differ (the
// dotted capital I) - the page and the demo answer as the broker.
const MARKUP_RAW = readFileSync(new URL("./vectors/pdf-markup-cases.json", import.meta.url));
const MARKUP = JSON.parse(MARKUP_RAW.toString("utf8"));
const NEEDS = { none: [], prices: ["NONE", "FIN"], prices_financials: ["NONE", "PRICES", "FIN"] };
const VIEWERS = { NONE, PRICES, FIN, ALL };
const hiddenFor = (c, k) => NEEDS[c.broker_needs || c.needs].includes(k);
const d2Dir = () => process.env.DCR_DESKTOP2_DIR || fileURLToPath(new URL("../../DCR Desktop 2/", import.meta.url));
async function d2Paths() {
  try {
    const P = await import(pathToFileURL(join(d2Dir(), "supabase", "functions", "onedrive", "paths.ts")).href);
    return typeof P.pdfOfMarkup === "function" ? P : null;
  } catch (e) { return null; }
}

test("rule M, the shared cases (tests/vectors/pdf-markup-cases.json): map/onedrive.js pdfOfMarkup names the PDF, fileNameHidden hides a markup from whoever its PDF's name is hidden from (the broker's answer), uploadProblem refuses it to the same people, planNameAsTyped is false for a markup only; every other plan file any name for everybody (the broad reading)", () => {
  assert.equal(MARKUP_RAW.indexOf(13), -1, "LF only");
  assert.ok(readFileSync(new URL("../.gitattributes", import.meta.url), "utf8").includes("tests/vectors/pdf-markup-cases.json -text"));
  assert.ok(MARKUP.cases.length >= 25 && MARKUP.not_plan.length >= 3);
  assert.ok(MARKUP.cases.some((c) => c.in === "Invoice 4.pdf.PDFNotes" && c.needs === "prices_financials"), "the owner's example");
  for (const c of MARKUP.cases) {
    const tag = JSON.stringify(c.in);
    assert.ok(OD.isPlanFile(c.in), "a plan file " + tag);
    assert.equal(OD.pdfOfMarkup(c.in), c.pdf, "pdfOfMarkup " + tag);
    assert.equal(OD.planNameAsTyped(c.in), c.pdf === null, "planNameAsTyped " + tag);
    for (const [k, v] of Object.entries(VIEWERS)) {
      assert.equal(OD.fileNameHidden(c.in, v), hiddenFor(c, k), "hidden " + tag + " " + k);
      if (c.pdf !== null) assert.equal(OD.fileNameHidden(c.in, v), OD.nameHidden(c.pdf, v), "as its PDF " + tag + " " + k);
      const up = OD.uploadProblem(c.in, v);
      assert.equal(up === null, !hiddenFor(c, k), "upload " + tag + " " + k + ": " + JSON.stringify(up));
      if (up) assert.equal(up.message, !v.prices ? OD.MESSAGES.priced : OD.MESSAGES.money, "the words " + tag + " " + k);
    }
  }
  for (const n of MARKUP.not_plan) {
    assert.equal(OD.pdfOfMarkup(n), null, n);
    assert.ok(!OD.isPlanFile(n) && !OD.planNameAsTyped(n), n);
  }
  // with prices and financials every markup is seen and uploaded as now; a lock file stays hidden from everyone
  for (const c of MARKUP.cases) assert.ok(!OD.fileNameHidden(c.in, ALL) && OD.uploadProblem(c.in, ALL) === null, c.in);
  assert.ok(OD.fileNameHidden("~$Invoice 4.pdf.PDFNotes", ALL) && OD.fileNameHidden("~$Level 2.pdf.PDFNotes", ALL));
  assert.ok(OD.isTakeoff("Invoice 4.pdf.PDFNotes") && OD.nameHidden("Level 2.pdf.PDFNotes", NONE), "a FOLDER so named keeps its rule");
});

test("rule M: the shared cases are DCR Desktop 2's, byte for byte, and paths.ts answers them as the page (DCR_DESKTOP2_DIR, else next to this repository: an older broker without pdfOfMarkup is skipped - tools/schema-check-p7-onedrive.mjs says so)", async (t) => {
  const file = join(d2Dir(), "tools", "pglite_check", "pdf_markup_cases.json");
  const P = await d2Paths();
  if (!existsSync(file) || !P) { t.skip("DCR Desktop 2 without rule M here"); return; }
  assert.ok(Buffer.compare(MARKUP_RAW, readFileSync(file)) === 0, "tests/vectors/pdf-markup-cases.json differs from " + file + ": copy it again");
  for (const n of MARKUP.cases.map((c) => c.in).concat(MARKUP.not_plan, ["~$Invoice 4.pdf.PDFNotes", ".Invoice 4.pdf.PDFNotes", "Invoice 4.pdf.PDFNotes.tmp"])) {
    assert.equal(OD.pdfOfMarkup(n), P.pdfOfMarkup(n), "pdfOfMarkup " + n);
    assert.equal(OD.isPlanFile(n), P.isPlanFile(n), "isPlanFile " + n);
    for (const [k, v] of Object.entries(VIEWERS)) {
      assert.equal(OD.fileNameHidden(n, v), P.fileNameHidden(n, v), "fileNameHidden " + n + " " + k);
      const mine = OD.uploadProblem(n, v), theirs = P.uploadName(n, v);
      assert.equal(mine ? mine.code : null, "code" in theirs ? theirs.code : null, "upload " + n + " " + k);
      if (mine) assert.equal(theirs.message, mine.message, "the same words " + n + " " + k);
    }
  }
});

test("rule M, the names shown: a PDF's markup file's name masked as its PDF's for a person without prices - Search, an item's documents (map/pm.js), the Files page's shownName - every other plan file's as typed (D2)", () => {
  const res = { files: [{ name: "Level 2 $300.pdf.PDFNotes", project_id: 7, folder: "Floor Plans" }, { name: "Notes $300.pdfnotes", project_id: 7, folder: "Floor Plans" },
    { name: "Bid $12,000.takeoff", project_id: 7, folder: "Floor Plans" }] };
  const titles = (q, prices) => ((toGroups(res, { mask: prices ? (t) => t : maskAmounts, prices, q }).find((x) => x.key === "files") || { items: [] }).items.map((i) => i.title));
  assert.deepEqual(titles("", false), ["Level 2 (amount hidden).pdf.PDFNotes", "Notes $300.pdfnotes", "Bid $12,000.takeoff"]);
  assert.deepEqual(titles("300", false), ["Notes $300.pdfnotes"], "a markup's amount never spelled out");
  assert.deepEqual(titles("", true), ["Level 2 $300.pdf.PDFNotes", "Notes $300.pdfnotes", "Bid $12,000.takeoff"]);
  const item = (name, mask) => PM.toItemFile({ id: 1, estimate_item_id: 2, name, storage: "local" }, { mask }).name;
  assert.equal(item("Deck $4,500.pdf.PDFNotes", maskAmounts), "Deck (amount hidden).pdf.PDFNotes");
  assert.equal(item("Deck $4,500.pdfnotes", maskAmounts), "Deck $4,500.pdfnotes");
  assert.equal(item("Deck $4,500.pdf.PDFNotes", (t) => t), "Deck $4,500.pdf.PDFNotes");
  const page = code(read("js/pages/project-files.js"));
  const shownName = new Function("OD", /function shownName\(ctx, name\) \{[\s\S]*?\n\}\n/.exec(page)[0] + "return shownName;")(OD);
  const ctx = { words: () => maskAmounts };
  assert.equal(shownName(ctx, "Deck $4,500.pdf 2.PDFNotes"), "Deck (amount hidden).pdf 2.PDFNotes");
  assert.equal(shownName(ctx, "Deck $4,500.takeoff"), "Deck $4,500.takeoff");
  for (const f of ["js/map/search.js", "js/map/pm.js", "js/pages/project-files.js"]) {
    const src = code(read(f));
    assert.ok(/planNameAsTyped\(/.test(src) && !/isPlanFile\(/.test(src), f + ": the shown name asks planNameAsTyped");
  }
});

test("rule M, the demo broker: its rules answer the shared cases as the page (and paths.ts when present); a lead without prices or financials lists and opens 'Level 2.pdf.PDFNotes' and 'Invoice 4.pdfnotes', uploads 'Level 3.pdf.PDFNotes', 'Receipt 7.pdfnotes' and 'Invoice 5.takeoff', but never 'Invoice 4.pdf.PDFNotes' or 'Estimate 2.PDF.pdfnotes' (refused, not listed, not opened); a person with prices and without financials sees the estimate's markup, never the invoice's; the admin all; the record refuses a money or priced PDF's markup (priced_name) as its PDF's", { skip }, async () => {
  const { F, E, id, as, ext, pid } = await demo();
  const R = F.onedriveNameRules;
  assert.equal(typeof R.pdfOfMarkup, "function", "the demo's markup rule is reachable");
  const P = await d2Paths();
  // the demo's amount test is a short regular expression (no scrubber): a PDF's name the page and the broker read as an
  // amount without a dollar sign ("Deposit paid 1500.pdf") is no amount to the demo, for its markup as for any file -
  // those names are left out of the page's comparison here, and they are exactly the known one
  const demoAmountOnly = [];
  for (const c of MARKUP.cases) {
    assert.equal(R.pdfOfMarkup(c.in), c.pdf, "the demo's pdfOfMarkup " + c.in);
    for (const [k, v] of Object.entries(VIEWERS)) {
      if (c.pdf !== null) assert.equal(R.fileNameHidden(c.in, v), R.nameHidden(c.pdf, v), "the demo: a markup as its PDF " + c.in + " " + k);
      else assert.equal(R.fileNameHidden(c.in, v), false, "the demo: any other plan file any name " + c.in + " " + k);
      if (c.pdf !== null && R.nameHidden(c.pdf, v) !== OD.nameHidden(c.pdf, v)) { demoAmountOnly.push(c.in + " " + k); continue; }
      assert.equal(R.fileNameHidden(c.in, v), OD.fileNameHidden(c.in, v), "demo = page " + c.in + " " + k);
      if (P) assert.equal(R.fileNameHidden(c.in, v), P.fileNameHidden(c.in, v), "demo = paths.ts " + c.in + " " + k);
    }
  }
  assert.deepEqual(demoAmountOnly, ["Deposit paid 1500.pdf.PDFNotes NONE", "Deposit paid 1500.pdf.PDFNotes FIN"], "only the demo's known amount simplification");
  as("admin");
  const put = await demoUpload(ext, pid, [["Floor Plans", "", "Level 2.pdf.PDFNotes"], ["Floor Plans", "", "Invoice 4.pdf.PDFNotes"], ["Floor Plans", "", "Estimate 2.PDF.pdfnotes"],
    ["Floor Plans", "", "Invoice 4.pdfnotes"], ["Floor Plans", "", "Deck $4,500.pdf 2.PDFNotes"]]);
  assert.deepEqual(put.map((j) => [j.state, j.result && j.result.recorded, (j.result && j.result.reason) || null]),
    [["done", true, null], ["done", false, "priced_name"], ["done", false, "priced_name"], ["done", true, null], ["done", false, "amount_name"]], JSON.stringify(put.map((j) => j.error)));
  const ids = {};
  const PUT = ["Level 2.pdf.PDFNotes", "Invoice 4.pdf.PDFNotes", "Estimate 2.PDF.pdfnotes", "Invoice 4.pdfnotes", "Deck $4,500.pdf 2.PDFNotes"];
  for (const e of (await onedrive.list(pid, "Floor Plans")).entries) if (PUT.includes(e.name)) ids[e.name] = e.id;
  for (const n of PUT) assert.ok(ids[n], "the admin lists " + n);
  const notThere = (p) => p.then(() => null, (x) => (x && x.code) || String(x));
  const lead = E.rows.profiles.find((p) => p.id === id("lead"));
  const was = [lead.can_see_prices, lead.can_see_financials];
  try {
    for (const [k, prices, fin, want] of [["NONE", false, false, ["Level 2.pdf.PDFNotes", "Invoice 4.pdfnotes"]],
      ["PRICES", true, false, ["Level 2.pdf.PDFNotes", "Estimate 2.PDF.pdfnotes", "Invoice 4.pdfnotes", "Deck $4,500.pdf 2.PDFNotes"]]]) {
      lead.can_see_prices = prices;
      lead.can_see_financials = fin;
      as("lead");
      const floor = (await onedrive.list(pid, "Floor Plans")).entries.map((e) => e.name).filter((n) => Object.prototype.hasOwnProperty.call(ids, n));
      assert.deepEqual(floor.sort(), want.slice().sort(), k + ": listed");
      for (const n of Object.keys(ids)) {
        const got = await notThere(onedrive.download(pid, ids[n]));
        assert.equal(got, want.includes(n) ? null : "not_found", k + ": opening " + n);
        assert.equal(OD.fileNameHidden(n, VIEWERS[k]), !want.includes(n), k + ": the page's own filter " + n);
      }
      for (const n of ["Invoice 4.pdf.PDFNotes", "Receipt 7.pdf 2.PDFNotes"].concat(prices ? [] : ["Estimate 2.PDF.pdfnotes", "Bid $40,000.pdf.PDFNotes"])) {
        const e = await notThere(onedrive.uploadSession({ projectId: pid, folder: "Floor Plans", name: n, size: 10 }));
        assert.equal(e, "invalid", k + ": uploading " + n);
      }
    }
    lead.can_see_prices = false;
    lead.can_see_financials = false;
    as("lead");
    const mine = await demoUpload(ext, pid, [["Floor Plans", "", "Level 3.pdf.PDFNotes"], ["Floor Plans", "", "Receipt 7.pdfnotes"], ["Floor Plans", "", "Invoice 5.takeoff"]]);
    assert.deepEqual(mine.map((j) => [j.state, j.result && j.result.recorded]), [["done", true], ["done", true], ["done", true]], JSON.stringify(mine.map((j) => j.error)));
  } finally { [lead.can_see_prices, lead.can_see_financials] = was; }
});

/* ── v38 re-review (BOOT-1): a page that never starts, said at once ──────────────────────────────────────────── */

// the frame's page as talk() may look at it before its ready (plan-handoff.js bootLook): the takeoff app's own page at the
// address the frame opened (its hash dropped by the app once read), and what of it talk() reads - #oldAppLine, the
// readyState, TakeoffApp, __pttMainStarted. Every read of its document is counted (the look stops after the finish).
const TAKEOFF_AT = HERE + "/takeoff/index.html#portal=" + WORD;
function pageOf(s, o) {
  const st = Object.assign({ href: HERE + "/takeoff/index.html", readyState: "complete", line: false, throwDoc: false, throwLoc: false }, o || {});
  const make = () => ({ get readyState() { return st.readyState; }, getElementById(id) { return id === "oldAppLine" && st.line ? { id } : null; } });
  let doc = make();
  const win = s.win;
  win.reads = 0;
  Object.defineProperty(win, "document", { configurable: true, get() {
    win.reads++;
    if (st.throwDoc) throw new DOMException("Blocked a frame from accessing a cross-origin frame (made up)", "SecurityError");
    return st.noDoc ? null : doc;
  } });
  Object.defineProperty(win, "location", { configurable: true, get() {
    if (st.throwLoc) throw new DOMException("made up", "SecurityError");
    return { href: st.href };
  } });
  if (st.app) win.TakeoffApp = {};
  if (st.started) win.__pttMainStarted = true;
  s.peer.url = st.url === undefined ? TAKEOFF_AT : st.url;
  return { st, reload() { doc = make(); } };
}
/** A frame's talk() over a page `o` (pageOf), with mock timers: what was said, closed, posted and read by then. `p`: the
    plan. */
function bootStage(t, o, via, p) {
  const s = stage(via || "frame", via === "tab" ? "https://barajas545.github.io" : HERE);
  const pg = pageOf(s, o);
  const order = [];
  s.peer.close = function () { this.closes++; order.push("close"); };
  const ctl = track(H.talk(s.peer, WORD, p || plan({ who: WHO }), null, (r) => { s.said.push(r); order.push("said:" + r.why); }, null, s.host));
  return Object.assign(s, { pg, ctl, order });
}

test("BOOT-1: bootLook - takeoff-web's own line (#oldAppLine), or the app's page loaded without TakeoffApp, v38's first-line mark (__pttMainStarted) or not; nothing else, never a throw", () => {
  const win = (o) => { const s = stage("frame", HERE); pageOf(s, o); return s.win; };
  assert.equal(H.bootLook(win({ line: true }), TAKEOFF_AT), "line");
  assert.equal(H.bootLook(win({ line: true, readyState: "loading" }), TAKEOFF_AT), "line", "the line whenever it is there");
  assert.equal(H.bootLook(win({ line: true, app: true, started: true }), TAKEOFF_AT), "line", "the line wins over everything (TakeoffApp, the mark)");
  assert.equal(H.bootLook(win({}), TAKEOFF_AT), "idle", "loaded, no program running");
  assert.equal(H.bootLook(win({ href: TAKEOFF_AT }), TAKEOFF_AT), "idle", "its hash makes no difference");
  // (the v38 review's BOOT-1, 2026-12-20: v38's main.js marks its first line and sets TakeoffApp later in the same run -
  // the mark without TakeoffApp on a loaded page is a main.js that threw, never a slow one)
  assert.equal(H.bootLook(win({ started: true }), TAKEOFF_AT), "idle", "loaded, the mark without TakeoffApp: main.js threw");
  for (const [label, o, at] of [
    ["TakeoffApp there (main.js ran: every copy sets it as it runs)", { app: true }, TAKEOFF_AT],
    ["TakeoffApp and the mark there (v38's main.js ran)", { app: true, started: true }, TAKEOFF_AT],
    ["still loading", { readyState: "loading" }, TAKEOFF_AT],
    ["parsed, not loaded", { readyState: "interactive" }, TAKEOFF_AT],
    ["the mark, parsed, not loaded (left alone until the page has loaded)", { started: true, readyState: "interactive" }, TAKEOFF_AT],
    ["the mark, still loading", { started: true, readyState: "loading" }, TAKEOFF_AT],
    ["the mark on another page of this site", { started: true, href: HERE + "/plans-library.html" }, TAKEOFF_AT],
    ["about:blank (the frame before its address is set; a tab before it navigates)", { href: "about:blank" }, TAKEOFF_AT],
    ["another page of this site", { href: HERE + "/plans-library.html" }, TAKEOFF_AT],
    ["another page of the copy", { href: HERE + "/takeoff/other.html" }, TAKEOFF_AT],
    ["the same path on another site", { href: "https://evil.example/takeoff/index.html" }, TAKEOFF_AT],
    ["no address to know it by", {}, ""],
    ["an address that is none", {}, "not a url"],
    ["a document it cannot read (another site, a browser's error page)", { throwDoc: true, line: true }, TAKEOFF_AT],
    ["a location it cannot read", { throwLoc: true }, TAKEOFF_AT],
    ["no document", { noDoc: true }, TAKEOFF_AT],
  ]) assert.equal(H.bootLook(win(o), at), "", label);
  assert.equal(H.bootLook(null, TAKEOFF_AT), "");
  assert.equal(H.bootLook({}, TAKEOFF_AT), "", "a window with nothing to read (a test's stand-in)");
  const odd = {};
  Object.defineProperty(odd, "TakeoffApp", { get() { throw new Error("made up"); } });
  Object.defineProperty(odd, "document", { value: { readyState: "complete", getElementById: () => null } });
  Object.defineProperty(odd, "location", { value: { href: HERE + "/takeoff/index.html" } });
  assert.equal(H.bootLook(odd, TAKEOFF_AT), "", "a throw while reading");
});

test("BOOT-1: talk() - the page's own line for an older copy is old_app at once: said, then the frame closed, nothing posted or shown, the look stopped", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  try {
    const s = bootStage(t, { line: true, readyState: "interactive" });
    t.mock.timers.tick(H.PEEK_MS - 1);
    assert.deepEqual(s.said, [], "not before the first look");
    t.mock.timers.tick(1);
    assert.deepEqual(s.said, [{ ok: false, why: "old_app", via: "frame" }]);
    assert.deepEqual(s.order, ["said:old_app", "close"], "said first: the frame's own close then cannot turn it into 'closed'");
    assert.deepEqual([s.win.posted.length, s.host.ls.length], [0, 0], "nothing posted, not listening");
    const reads = s.win.reads;
    t.mock.timers.tick(H.READY_WAIT_MS);
    assert.equal(s.win.reads, reads, "the page is not looked at any more");
    assert.equal(s.said.length, 1, "nothing more said (no no_answer after it)");
    assert.equal(H.handoffProblem(s.said[0]), H.OLD_APP, "the frame's bar and the page say OLD_APP");
    // a page of the copy that shows the line late (its link error after a slow module): old_app then
    const late = bootStage(t, { readyState: "loading" });
    t.mock.timers.tick(4 * H.PEEK_MS);
    assert.deepEqual(late.said, []);
    late.pg.st.line = true;
    t.mock.timers.tick(H.PEEK_MS);
    assert.deepEqual(late.said, [{ ok: false, why: "old_app", via: "frame" }]);
  } finally { t.mock.timers.reset(); }
});

test("BOOT-1: talk() - the takeoff app's page loaded with no program running for START_GRACE_MS is not_started: said, then the frame closed, nothing posted; the grace starts again on a new page", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  try {
    const s = bootStage(t, {});
    // first seen at the first look; START_GRACE_MS of the same page after it
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - 1);
    assert.deepEqual(s.said, [], "within the grace");
    t.mock.timers.tick(1);
    assert.deepEqual(s.said, [{ ok: false, why: "not_started", via: "frame" }]);
    assert.deepEqual(s.order, ["said:not_started", "close"]);
    assert.deepEqual([s.win.posted.length, s.host.ls.length], [0, 0]);
    const reads = s.win.reads;
    t.mock.timers.tick(H.READY_WAIT_MS);
    assert.deepEqual([s.win.reads, s.said.length], [reads, 1], "the look stopped; nothing more said");
    assert.equal(H.handoffProblem(s.said[0]), H.NOT_STARTED);
    // loading first: the grace counts from the page loaded, not from the opening
    const slow = bootStage(t, { readyState: "loading" });
    t.mock.timers.tick(10 * H.PEEK_MS);
    slow.pg.st.readyState = "complete";
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - 1);
    assert.deepEqual(slow.said, []);
    t.mock.timers.tick(1);
    assert.deepEqual(slow.said, [{ ok: false, why: "not_started", via: "frame" }]);
    // the app reloads its page (a new document) part way: its grace starts again
    const re = bootStage(t, {});
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - H.PEEK_MS);
    re.pg.reload();
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - 1);
    assert.deepEqual(re.said, [], "a new page: a new grace");
    t.mock.timers.tick(1);
    assert.deepEqual(re.said, [{ ok: false, why: "not_started", via: "frame" }]);
    // the program starting within the grace (a slow main.js after all): never not_started - the ready, or the 90 s wait
    const late = bootStage(t, {});
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - H.PEEK_MS);
    late.win.TakeoffApp = {};
    t.mock.timers.tick(H.READY_WAIT_MS - (H.PEEK_MS + H.START_GRACE_MS - H.PEEK_MS) - 1);
    assert.deepEqual(late.said, [], "TakeoffApp: waited for");
    t.mock.timers.tick(1);
    assert.deepEqual(late.said, [{ ok: false, why: "no_answer", via: "frame" }], "TakeoffApp: the 90 s wait as before");
    // only the first-line mark within the grace (v38's main.js marked its first line, then threw - the v38 review's
    // BOOT-1): nothing to wait for - not_started as the same grace ends, as without it
    const threw = bootStage(t, {});
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - H.PEEK_MS);
    threw.win.__pttMainStarted = true;
    t.mock.timers.tick(H.PEEK_MS - 1);
    assert.deepEqual(threw.said, [], "the mark: still within the grace");
    t.mock.timers.tick(1);
    assert.deepEqual(threw.said, [{ ok: false, why: "not_started", via: "frame" }], "the mark: not_started when the grace ends");
  } finally { t.mock.timers.reset(); }
});

test("BOOT-1: talk() - never tripped by a running app, a page still loading, about:blank or another page, a page it cannot read, or after a ready: the 90 s no_answer as before", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  try {
    for (const [label, o, via] of [
      ["TakeoffApp there (a working v37 page, slow to say ready)", { app: true }],
      ["TakeoffApp and the mark there (a working v38 page, slow to say ready)", { app: true, started: true }],
      ["readyState loading", { readyState: "loading" }],
      ["readyState interactive", { readyState: "interactive" }],
      ["the mark, readyState interactive (a page that never loads: left alone, mark or not)", { started: true, readyState: "interactive" }],
      ["about:blank (the frame waiting for its worker)", { href: "about:blank" }],
      ["another page", { href: HERE + "/index.html" }],
      ["no address known (a peer without url)", { url: "" }],
      ["the document throws (another site's page, a browser's error page)", { throwDoc: true, line: true }],
      ["the location throws", { throwLoc: true }],
      ["no document", { noDoc: true }],
      ["a tab of the takeoff app's site (cannot be read from here)", { throwDoc: true, line: true }, "tab"],
    ]) {
      const s = bootStage(t, o, via);
      t.mock.timers.tick(H.READY_WAIT_MS - 1);
      assert.deepEqual(s.said, [], label + ": nothing early");
      t.mock.timers.tick(1);
      assert.deepEqual(s.said, [{ ok: false, why: "no_answer", via: via || "frame" }], label + ": the 90 s no_answer, unchanged");
      assert.deepEqual(s.order, ["said:no_answer", "close"], label);
      assert.equal(s.win.posted.length, 0, label);
      const reads = s.win.reads;
      t.mock.timers.tick(10 * H.PEEK_MS);
      assert.equal(s.win.reads, reads, label + ": the look stopped with the finish");
    }
    // a readable tab (same origin) is looked at as the frame is; a closed one is not (the 5 s watch says closed)
    const tab = bootStage(t, { line: true }, "tab");
    Object.defineProperty(tab.win, "document", { configurable: true, get() { return { readyState: "complete", getElementById: (id) => (id === "oldAppLine" ? {} : null) }; } });
    t.mock.timers.tick(H.PEEK_MS);
    assert.deepEqual(tab.said, [{ ok: false, why: "old_app", via: "tab" }]);
    const gone = bootStage(t, { line: true }, "frame");
    gone.peer.isClosed = true;
    t.mock.timers.tick(5000);
    assert.deepEqual(gone.said, [{ ok: false, why: "closed", via: "frame" }], "closed: nothing looked at, the watch says closed");
    // a ready accepted first: its page is never looked at again - not even when the line or an idle page shows after
    for (const o of [{ line: true }, {}]) {
      const s = bootStage(t, { app: true, readyState: "loading" }, "frame", plan({ who: WHO }));
      await s.emit(s.from({ type: "ptt-ready" }));
      for (let i = 0; i < 20 && !s.win.posted.length && !s.said.length; i++) await new Promise((r) => setImmediate(r));
      const reads = s.win.reads;
      Object.assign(s.pg.st, o, { readyState: "complete" });
      delete s.win.TakeoffApp;
      t.mock.timers.tick(H.READY_WAIT_MS + 10 * H.PEEK_MS);
      assert.equal(s.win.reads, reads, JSON.stringify(o) + ": not looked at after the ready");
      assert.ok(!s.said.some((r) => r.why === "old_app" || r.why === "not_started" || r.why === "no_answer"), JSON.stringify(s.said));
      s.ctl.stop();
    }
    // stopped (the person closed the frame first): the look stops too
    const st = bootStage(t, { readyState: "loading" });
    st.ctl.stop();
    const reads = st.win.reads;
    t.mock.timers.tick(H.READY_WAIT_MS);
    assert.deepEqual([st.win.reads, st.said], [reads, [{ ok: false, why: "closed", via: "frame" }]]);
  } finally { t.mock.timers.reset(); }
});

test("BOOT-1 (the v38 review, 2026-12-20): talk() - the takeoff app's page loaded with v38's first-line mark and no TakeoffApp is a main.js that threw, never a slow app: not_started after START_GRACE_MS (said, then the frame closed, nothing posted), as without the mark; with TakeoffApp too the ready path as before; the line wins over everything", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  try {
    // loaded, the mark, no TakeoffApp: not_started as the grace ends - never the 90 s wait and its offline words
    const s = bootStage(t, { started: true });
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - 1);
    assert.deepEqual(s.said, [], "within the grace");
    t.mock.timers.tick(1);
    assert.deepEqual(s.said, [{ ok: false, why: "not_started", via: "frame" }]);
    assert.deepEqual(s.order, ["said:not_started", "close"], "said first, then closed");
    assert.deepEqual([s.win.posted.length, s.host.ls.length], [0, 0], "nothing posted, not listening");
    assert.equal(H.handoffProblem(s.said[0]), H.NOT_STARTED, "the frame's bar and the page say NOT_STARTED");
    const reads = s.win.reads;
    t.mock.timers.tick(H.READY_WAIT_MS);
    assert.deepEqual([s.win.reads, s.said.length], [reads, 1], "the look stopped; no no_answer after it");
    // the mark while the page is parsed, not loaded: left alone; once it has loaded, its grace, then not_started
    const parsed = bootStage(t, { started: true, readyState: "interactive" });
    t.mock.timers.tick(10 * H.PEEK_MS);
    assert.deepEqual(parsed.said, [], "not before the page has loaded");
    parsed.pg.st.readyState = "complete";
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS - 1);
    assert.deepEqual(parsed.said, [], "its grace from the page loaded");
    t.mock.timers.tick(1);
    assert.deepEqual(parsed.said, [{ ok: false, why: "not_started", via: "frame" }]);
    // the line wins over everything: old_app at the first look, whatever else the page shows
    for (const o of [{ line: true, started: true }, { line: true, started: true, app: true }, { line: true, app: true }]) {
      const l = bootStage(t, o);
      t.mock.timers.tick(H.PEEK_MS);
      assert.deepEqual(l.said, [{ ok: false, why: "old_app", via: "frame" }], JSON.stringify(o));
      assert.deepEqual(l.order, ["said:old_app", "close"], JSON.stringify(o));
    }
    // loaded, the mark and TakeoffApp (a working v38 page, slow to say ready): nothing said early; its ready posts the
    // plan, and its page is not looked at after it
    const ok = bootStage(t, { started: true, app: true });
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS + 10 * H.PEEK_MS);
    assert.deepEqual(ok.said, [], "waited for");
    await ok.emit(ok.from({ type: "ptt-ready" }));
    for (let i = 0; i < 20 && !ok.win.posted.length && !ok.said.length; i++) await new Promise((r) => setImmediate(r));
    assert.deepEqual(ok.win.posted.map((x) => x.m.type), ["ptt-open"], "the plan posted");
    assert.deepEqual(ok.said, [{ ok: true, via: "frame", kind: "file" }]);
    const seen = ok.win.reads;
    t.mock.timers.tick(H.READY_WAIT_MS + 10 * H.PEEK_MS);
    assert.equal(ok.win.reads, seen, "not looked at after the ready");
    assert.deepEqual(ok.said.map((r) => r.ok), [true], "nothing more said");
    ok.ctl.stop();
  } finally { t.mock.timers.reset(); }
});

/** A page of the copy behind recording Proxies over its window, document and location (review R2-TESTS-1): every read
    is written down, and anything else - a set, a define, a delete, an `in`, a list of keys - is written down and
    throws. `o`: the page's state (pageOf's). */
function recordedPage(o) {
  const st = Object.assign({ href: HERE + "/takeoff/index.html", readyState: "complete", line: false, app: false, started: false }, o || {});
  const log = [];
  const deny = (where) => {
    const no = (what) => function (tgt, k) { log.push(where + " " + what + " " + String(k)); throw new Error("not a read: " + where + " " + what); };
    return { set: no("set"), defineProperty: no("define"), deleteProperty: no("delete"), has: no("has"),
      ownKeys: () => { log.push(where + " keys"); throw new Error("not a read"); },
      getOwnPropertyDescriptor: no("descriptor"), setPrototypeOf: no("prototype") };
  };
  const loc = new Proxy({}, Object.assign(deny("location"), { get(tgt, k) { log.push("location." + String(k)); return k === "href" ? st.href : undefined; } }));
  const doc = new Proxy({}, Object.assign(deny("document"), { get(tgt, k) {
    log.push("document." + String(k));
    if (k === "readyState") return st.readyState;
    if (k === "getElementById") return function (id) { log.push("getElementById(" + JSON.stringify(id) + ")"); return id === "oldAppLine" && st.line ? {} : null; };
    return undefined;
  } }));
  const win = new Proxy({}, Object.assign(deny("window"), { get(tgt, k) {
    log.push("window." + String(k));
    if (k === "document") return doc;
    if (k === "location") return loc;
    if (k === "TakeoffApp") return st.app ? {} : undefined;
    if (k === "__pttMainStarted") return st.started ? true : undefined;
    return undefined;
  } }));
  return { win, log, st };
}
// (never window.__pttMainStarted: v38's first-line mark decides nothing here - the v38 review's BOOT-1, 2026-12-20)
const LOOK_READS = ["window.document", "window.location", "window.TakeoffApp", "document.getElementById",
  "document.readyState", 'getElementById("oldAppLine")', "location.href"];

test("BOOT-1: the look reads only what it names, writes nothing (a recording Proxy over the window, its document and its location - review R2-TESTS-1): document, getElementById(\"oldAppLine\"), location.href, readyState and TakeoffApp, never the first-line mark __pttMainStarted - bootLook alone and talk()'s look until its finish", (t) => {
  const states = [[{ line: true }, "line"], [{}, "idle"], [{ readyState: "loading" }, ""], [{ readyState: "interactive" }, ""], [{ app: true }, ""],
    [{ started: true }, "idle"], [{ started: true, readyState: "interactive" }, ""], [{ started: true, app: true }, ""], [{ line: true, started: true, app: true }, "line"],
    [{ href: "about:blank" }, ""], [{ href: HERE + "/index.html" }, ""], [{ href: "https://evil.example/takeoff/index.html" }, ""]];
  const seen = new Set();
  for (const [o, want] of states) {
    const p = recordedPage(o);
    const look = H.bootLook(p.win, TAKEOFF_AT);
    assert.equal(look, want, JSON.stringify(o));
    for (const x of p.log) { assert.ok(LOOK_READS.includes(x), JSON.stringify(o) + ": " + x); seen.add(x); }
    assert.ok(!p.log.includes("window.__pttMainStarted"), JSON.stringify(o) + ": the mark is not read");
  }
  assert.deepEqual(Array.from(seen).sort(), LOOK_READS.slice().sort(), "every allowed read is one bootLook makes (the Proxy sees them)");
  // talk()'s own look, until its finish (old_app at the first look, not_started after the grace, the 90 s no_answer)
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  try {
    for (const [o, why, ms] of [[{ line: true }, "old_app", H.PEEK_MS], [{}, "not_started", H.PEEK_MS + H.START_GRACE_MS],
      [{ started: true }, "not_started", H.PEEK_MS + H.START_GRACE_MS], [{ readyState: "loading" }, "no_answer", H.READY_WAIT_MS]]) {
      const p = recordedPage(o);
      const s = stage("frame", HERE);
      s.peer.win = p.win;
      s.peer.url = TAKEOFF_AT;
      const ctl = track(H.talk(s.peer, WORD, plan({ who: WHO }), null, (r) => s.said.push(r), null, s.host));
      t.mock.timers.tick(ms);
      assert.deepEqual(s.said.map((r) => r.why), [why], JSON.stringify(o));
      for (const x of p.log) assert.ok(LOOK_READS.includes(x), why + ": " + x);
      assert.ok(p.log.length > 0, why + ": looked at");
      const n = p.log.length;
      t.mock.timers.tick(H.READY_WAIT_MS);
      assert.equal(p.log.length, n, why + ": nothing read after the finish");
      ctl.stop();
    }
  } finally { t.mock.timers.reset(); }
});

test("BOOT-1: the close after a finish before anything is posted (review R2-BEHAVE-1) - early (old_app, not_started: the program never ran) closes the frame at once (peer.closeNow), whatever a guard says; no_answer and a failed plan through the hand-over's close (closeIfIdle); a tab's peer (no closeNow) closes as before", async (t) => {
  const withPeer = (s) => {
    s.peer.nows = 0;
    s.peer.closeNow = function () { this.nows++; s.order.push("closeNow"); };
    return s;
  };
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  try {
    // (bootStage's talk() is made at once: its peer is given closeNow before the first look)
    const line = withPeer(bootStage(t, { line: true }));
    t.mock.timers.tick(H.PEEK_MS);
    assert.deepEqual(line.order, ["said:old_app", "closeNow"], "old_app - at once");
    assert.equal(line.peer.closes, 0, "never closeIfIdle (it refuses while a save is being kept or sent)");
    const idle = withPeer(bootStage(t, {}));
    t.mock.timers.tick(H.PEEK_MS + H.START_GRACE_MS);
    assert.deepEqual(idle.order, ["said:not_started", "closeNow"], "not_started - at once");
    const late = withPeer(bootStage(t, { app: true }));
    t.mock.timers.tick(H.READY_WAIT_MS);
    assert.deepEqual(late.order, ["said:no_answer", "close"], "no_answer: the hand-over's close (a frame on screen may hold work)");
    // a tab: its own close, as before
    const tab = bootStage(t, { throwDoc: true }, "tab");
    t.mock.timers.tick(H.READY_WAIT_MS);
    assert.deepEqual(tab.order, ["said:no_answer", "close"]);
  } finally { t.mock.timers.reset(); }
  // after a ready, before the post: the plan failed - the hand-over's close
  const s = stage("frame", HERE);
  const order = [];
  s.peer.close = function () { this.closes++; order.push("close"); };
  s.peer.closeNow = function () { order.push("closeNow"); };
  const failing = async () => { throw Object.assign(new Error("made up"), { code: "slow" }); };
  const ctl = track(H.talk(s.peer, WORD, failing, null, (r) => { s.said.push(r); order.push("said:" + r.why); }, null, s.host));
  await s.emit(s.from({ type: "ptt-ready" }));
  for (let i = 0; i < 200 && !s.said.length; i++) await new Promise((r) => setTimeout(r, 2));
  assert.deepEqual(order, ["said:failed", "close"], "the plan failed");
  assert.equal(s.win.posted.length, 0, "nothing posted");
  ctl.stop();
  const fr = code(read("js/plan-frame.js"));
  assert.match(fr, /closeNow: function \(\) \{ if \(active && active\.frame === frame\) close\(\); \},/, "its own frame only");
  assert.match(fr, /close: function \(\) \{ closeIfIdle\(\); \},/, "the hand-over's close stays closeIfIdle");
  const ho = code(read("js/plan-handoff.js"));
  assert.match(ho, /function early\(why\) \{\s*finish\(\{ ok: false, why, via \}\);\s*closeUnposted\(true\);\s*\}/);
  assert.match(ho, /if \(typeof peer\.closeNow === "function" && now\) peer\.closeNow\(\);\s*else peer\.close\(\);/);
});

test("BOOT-1: the timings the contract names (IM §8.5: looked at every 500 ms, a 3 s grace; review R1-TESTS-1) - old_app at the first look, not_started 3.5 s after the opening", (t) => {
  assert.deepEqual([H.PEEK_MS, H.START_GRACE_MS], [500, 3000]);
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  try {
    // (in plain milliseconds from the opening, not from the constants)
    const line = bootStage(t, { line: true });
    const idle = bootStage(t, {});
    t.mock.timers.tick(499);
    assert.deepEqual([line.said, idle.said], [[], []]);
    t.mock.timers.tick(1);
    assert.deepEqual([line.said.map((r) => r.why), idle.said], [["old_app"], []], "the line at the first look, 0.5 s");
    t.mock.timers.tick(2999);
    assert.deepEqual(idle.said, [], "idle from the first look: within its 3 s");
    t.mock.timers.tick(1);
    assert.deepEqual(idle.said.map((r) => r.why), ["not_started"], "3.5 s after the opening");
  } finally { t.mock.timers.reset(); }
});

test("BOOT-1: the words - not_started's own neutral sentence through handoffProblem (the frame's bar, the 📐 menu, the Plans Library page), handled as no_answer otherwise; no other place maps a why to words", () => {
  // (no "Close this": the frame is closed as it is said, so the person reads it on the page - review R1-BEHAVE-2)
  assert.equal(H.NOT_STARTED, "The takeoff app did not start on this device. Open the plan again. " +
    "If it happens again, open a plan once while online so this device gets the takeoff app again.");
  assert.equal(H.handoffProblem({ ok: false, why: "not_started", via: "frame" }), H.NOT_STARTED);
  assert.equal(H.handoffProblem({ ok: false, why: "not_started", via: "tab" }, PC), H.NOT_STARTED);
  const ipadHome = { navigator: Object.assign({}, IPAD.navigator, { standalone: true }), matchMedia: () => ({ matches: true }) };
  assert.equal(H.handoffProblem({ ok: false, why: "not_started", via: "tab" }, ipadHome), H.IOS_HOME, "a tab from the home-screen app: as no_answer");
  assert.equal(H.handoffProblem({ ok: false, why: "not_started", via: "frame" }, ipadHome), H.NOT_STARTED, "the frame there: its own words");
  assert.notEqual(H.handoffProblem({ ok: false, why: "no_answer", via: "frame" }), H.NOT_STARTED, "no_answer keeps its offline words");
  assert.ok(!/\d|\$/.test(H.NOT_STARTED), "plain words, no number");
  // every caller says handoffProblem's words for every refusal (old_app, not_started, no_answer alike)
  const ho = code(read("js/plan-handoff.js"));
  assert.match(ho, /if \(r && !r\.ok && r\.why !== "closed"\) frame\.say\(handoffProblem\(r\), "warn"\);/, "the frame's bar");
  assert.match(code(read("js/pages/plans-library.js")), /const told = function \(r\) \{ say\(r\.ok \? \(r\.note \|\| ""\) : handoffProblem\(r\), r\.ok && !r\.note \? "" : "warn"\);/, "the Plans Library page");
  assert.match(code(read("js/pages/plan-buttons.js")), /const done = function \(r\) \{ if \(current === c\) say\(r\.ok \? \(r\.note \|\| ""\) : handoffProblem\(r\), r\.ok && !r\.note \? "" : "warn"\); \};/, "the 📐 menu");
  for (const f of ["js/pages/plans-library.js", "js/pages/plan-buttons.js", "js/plan-library.js", "js/plan-frame.js"]) {
    assert.ok(!/"(no_answer|old_app|not_started)"/.test(code(read(f))), f + ": no why mapped to words of its own");
  }
});

test("BOOT-1: the peer's address - the frame's (peerOf: frameLink made whole against the page) and the tab's (handoffLink); the look reads nothing else and posts nothing", async () => {
  const F = await import("../site/js/plan-frame.js");
  const at = F.peerOf({ contentWindow: {} }, { origin: HERE, href: HERE + "/plans-library.html?x=1" }, plans.frameLink(WORD));
  assert.equal(at.url, HERE + "/takeoff/index.html#portal=" + WORD);
  assert.equal(F.peerOf({ contentWindow: {} }, { origin: HERE }).url, "", "none given");
  assert.equal(F.peerOf({ contentWindow: {} }, { origin: HERE }, plans.frameLink(WORD)).url, "", "no page address to make it whole: none");
  const fr = code(read("js/plan-frame.js"));
  assert.match(fr, /return peerOf\(frame, location, link\);/);
  assert.match(fr, /frame\.src = String\(link\);/, "the same link the frame is opened at");
  const ho = code(read("js/plan-handoff.js"));
  assert.match(ho, /close: function \(\) \{ win\.close\(\); \}, url: handoffLink\(word\) \}, word, plan, renew, done, onOffline\);/);
  // the look: only bootLook's reads (the recording Proxy test below), stopped in finish() and at the ready, nothing posted
  // for it
  const talk = ho.slice(ho.indexOf("export function talk"), ho.indexOf("export function openInTakeoff"));
  assert.match(talk, /function finish\(result\) \{\s*if \(finished\) return;\s*finished = true;\s*clearTimeout\(timer\);\s*clearInterval\(watch\);\s*clearInterval\(peek\);/);
  assert.match(talk, /posted = true;\s*clearTimeout\(timer\);\s*clearInterval\(peek\);/);
  assert.equal((ho.match(/postMessage\(/g) || []).length, 3, "no new post");
});

// Whether main.js's module graph has a top-level await anywhere (review R1-BEHAVE-1): Node's own check, not a pattern of
// lines - require() of an ES module graph with one throws ERR_REQUIRE_ASYNC_MODULE once it is linked, before any of it
// runs. In a child process whose load hook puts a throw before every module's first line, so a graph without one runs
// none of the copy's code either (it stops at the first module evaluated). -> "none", "await", or what else happened
// (a graph Node cannot link: a failure of the test).
const GRAPH_CHECK = [
  'const { registerHooks } = require("node:module");',
  'const { readFileSync } = require("node:fs");',
  'const STOP = "p11: not run";',
  "registerHooks({ load(url, context, nextLoad) {",
  "  const r = nextLoad(url, context);",
  "  if (!/^file:.*\\.m?js$/i.test(url)) return r;",
  "  const src = r.source == null ? readFileSync(new URL(url)) : r.source;",
  '  return { format: "module", source: "throw new Error(" + JSON.stringify(STOP) + ");\\n" + String(src), shortCircuit: true };',
  "} });",
  "let out;",
  'try { require(process.argv[1]); out = "ran"; }',
  'catch (e) { out = e && e.code === "ERR_REQUIRE_ASYNC_MODULE" ? "await" : e && e.message === STOP ? "none" : "other: " + String(e && (e.code || e.message)); }',
  "process.stdout.write(out);",
].join("\n");
const graphAwait = (mainJs) => execFileSync(process.execPath, ["-e", GRAPH_CHECK, mainJs], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

test("BOOT-1: the top-level await check itself (review R1-BEHAVE-1) - every form anywhere in the graph, none in a function; nothing of the graph runs", () => {
  const dir = mkdtempSync(join(tmpdir(), "p11-tla-"));
  try {
    const graph = (dep) => {
      const d = mkdtempSync(join(dir, "g-"));
      mkdirSync(join(d, "core"));
      writeFileSync(join(d, "main.js"), 'import "./core/a.js";\nconsole.log("ran: main");\nwindow.TakeoffApp = {};\n');
      writeFileSync(join(d, "core", "a.js"), 'import { b } from "./b.js";\nconsole.log("ran: a", b);\n');
      writeFileSync(join(d, "core", "b.js"), 'console.log("ran: b");\nexport const b = 1;\n' + dep + "\n");
      return join(d, "main.js");
    };
    for (const dep of [
      "export const db = await openDb();",
      "if (globalThis.x) {\n  await warm();\n}",
      "const a = foo(await b2());",
      "export default await x;",
      "try {\n  await y;\n} catch (e) { /* */ }",
      "for await (const z of []) { /* */ }",
      "await 0;",
    ]) assert.equal(graphAwait(graph(dep)), "await", dep);
    // (exactly "none": not a line of the graph's own output before it - nothing ran)
    for (const dep of [
      "async function f() { await x; }",
      "export const g = async () => { for await (const z of []) { /* */ } };",
      "class C { async m() { await 1; } }",
      "// await x;\nconst s = 'await x';",
    ]) assert.equal(graphAwait(graph(dep)), "none", dep);
    // in main.js itself too
    const d = mkdtempSync(join(dir, "m-"));
    writeFileSync(join(d, "main.js"), "window.TakeoffApp = {};\nexport const x = await 1;\n");
    assert.equal(graphAwait(join(d, "main.js")), "await");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("BOOT-1: the vendored copy (and a candidate) - main.js sets window.TakeoffApp as it runs, at its top level, with no top-level await in its module graph, loaded as a deferred module; a copy from takeoff-web v38 on also marks main.js's first line and paints the OLD_APP words in #oldAppLine", () => {
  const check = (dir, label) => {
    const rd = (p) => readFileSync(join(dir, p), "utf8");
    const main = rd("js/main.js");
    assert.match(main, /^window\.TakeoffApp = \{/m, label + ": TakeoffApp set at main.js's top level (so a working page never looks idle)");
    // no top-level await in main.js's module graph (Node's own check: review R1-BEHAVE-1) - main.js's top level then runs
    // before DOMContentLoaded, so before "complete"
    assert.equal(graphAwait(join(dir, "js", "main.js")), "none", label + ": no top-level await in main.js's module graph");
    assert.match(rd("index.html"), /<script type="module" src="js\/main\.js"><\/script>/, label + ": main.js a deferred module (no async)");
    // from v38 (takeoff-web 2a5e0cf): the first line after the imports, and the boot script's line in the Portal's words
    // (a v37 copy still on a device has neither: the Portal's look then sees TakeoffApp, as for any working page)
    const at = main.search(/^window\.__pttMainStarted = true;$/m);
    if (at === -1) return false;
    const before = code(main.slice(0, at)).replace(/\bimport\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"]\s*;?/g, "");
    assert.equal(before.trim(), "", label + ": nothing but imports before it");
    assert.ok(at < main.search(/^window\.TakeoffApp = \{/m));
    const boot = rd("js/ui-mode-boot.js");
    assert.ok(boot.includes(H.OLD_APP), label + ": the boot script's line says OLD_APP exactly");
    assert.match(boot, /\.id = ['"]oldAppLine['"]/, label + ": in #oldAppLine");
    return true;
  };
  assert.equal(check(join(SITE, "takeoff"), "site/takeoff"), true, "the vendored 31d2839 (v39) - the first-line mark");
  // a candidate copy (a folder tools/vendor-takeoff.mjs --out wrote from takeoff-web v38 or later), when one is named
  const cand = process.env.DCR2_TAKEOFF_CANDIDATE;
  if (cand && existsSync(join(cand, "VERSION.json"))) assert.equal(check(cand, "the candidate"), true, "the candidate marks main.js's first line");
});
