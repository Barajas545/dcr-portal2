// The shoot schedule page (site/js/pages/shoots.js) DRIVEN in node over the demo database for step 2 of the owner's
// request of 2026-11-16 (DCR Desktop 2 docs/PHOTO-SHOOT-EDITS.md, SE, §2: adding, removing and bringing back shoots;
// migration 20261116000100_photo_shoot_edits; the demo's office computer by hand: pc.run() takes and answers what waits),
// with the small DOM of tests/console/console-page-dom.mjs (the markup the page writes parsed into a real tree; clicks,
// inputs and changes bubble as in a browser):
// * the top bar's Add a shoot (every view but Ready, the office computer on DCR Agents 2 2.4.0, a job the person may
//   change) and By job's own; the buttons hidden at 2.3.0 and back without a reload (the 60-second status read);
// * the Add sheet: the job picker (my jobs first; "Only my jobs": mine only), the name, the day, "Was it already shot?"
//   for today only - Yes picked ahead only for the plan's photographer, else nothing and Apply waits -, a passed day added
//   as done, the preview line from heads_up, the shoots already on that day, Apply's second preview, the add's own
//   pending words; the waiting box at the top of the Agenda and of By job's job header, Cancel from it, gone once
//   applied; the new shoot opened once the mirror brings it with its Files section in view (Add photos and videos for an
//   add as done) - never over another open sheet ("- open it from By job");
// * Remove from the schedule… (the last action, a danger ghost) and its sheet: the two intros, Why, the PT409 re-read,
//   the toast naming the job (with the shoot's sheet not open, ending "- bring it back from Done & closed": step 2's
//   review round 3), the sheet then offering Bring back… with no Move note, the "Removed" chip with its closed line as
//   tooltip (a 180-character why never in a chip), the Month without it; Remove's words as the note of a shoot with files
//   in or still sending, naming the hidden Remove ("Remove from the schedule… is off: …"; round 3); a removed shoot with
//   files: only Mark done… ("This shoot was marked removed, but…"); a shoot done by its add whose card starts sending as
//   Remove is pressed "stays done" (the request's refusal, the sheet open or closed meanwhile, and the sheet's preview;
//   step 2's review round 2);
// * Bring back… (its two intros, the day prefilled, applied open again; a removed shoot's facts: "Was Thu Nov 19" or
//   "Had no date yet", never Late, no Follows - round 3); the focus back on the opener of each sheet;
// * the data as text: no element from a name typed or mirrored.
// Made-up people and shoots only (the demo's); no address is written here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as common2 from "../site/js/common2.js";
import { makeDom, scan, EVIL } from "./console/console-page-dom.mjs";
import { available, freshEngine, person, clientAs } from "./pages-engine.mjs";
import { useClient } from "../site/js/repo/_db.js";
import * as repo from "../site/js/repo/photo.js";
import * as V from "../site/js/map/shoots.js";
import * as M from "../site/js/map/photo.js";
import { addDays } from "../site/js/map/pacific.js";

const skip = !available && "the demo database (tools/fake) is not here";
const HTML = readFileSync(new URL("../site/shoots.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const BODY = /<body>([\s\S]*)<\/body>/.exec(HTML)[1].replace(/<script[\s\S]*?<\/script>/g, "");

/* the browser stand-in: the page module is imported only once it is there */
const toasts = [];
const asked = [];                  // every confirmBox question: [text, {title, okText, cancelText}]
let confirmAnswer = true;
globalThis.Node = class { static [Symbol.hasInstance](x) { return !!x && typeof x.nodeType === "number"; } };
const DCR2 = Object.assign({}, common2.DCR2, { toast: (t, k) => { toasts.push([String(t), k]); },
  confirm: async (m, o) => { asked.push([String(m), o || {}]); return confirmAnswer; } });
globalThis.window = { DCR2, __SH_TEST__: true, addEventListener() {}, removeEventListener() {}, matchMedia: null,
  location: { search: "", reload() {} }, history: { state: null, replaceState() {}, pushState() {}, back() {} } };
globalThis.document = makeDom("<!doctype html><html><head></head><body>" + BODY + "</body></html>");
const page = await import("../site/js/pages/shoots.js");
const S = page._test.state;

const tick = () => new Promise((r) => setTimeout(r, 5));
async function until(fn, ms, what) {
  const end = Date.now() + (ms || 4000);
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error("timed out: " + (what || fn.toString().slice(0, 120))); await tick(); }
}
const $ = (id) => document.getElementById(id);
const text = (id) => ($(id) ? $(id).textContent : "");
const ext = (E, name) => E.exts.find((x) => x.name === name);
const pc = (E) => ext(E, "p10-photo").__dev.pc;
const files = (E) => ext(E, "p10-photo-files").__dev;

async function engine(o) {
  const E = await freshEngine(new Date());
  pc(E).state(Object.assign({ auto: false }, o || {}));        // the office computer answers only when a test says so
  files(E).state({ phone: true });                              // this phone may hand files in (Add photos and videos)
  return E;
}
async function open(E, key, search) {
  page._test.reset();
  document.body.innerHTML = BODY;
  toasts.length = 0;
  asked.length = 0;
  confirmAnswer = true;
  repo.useKeyStore(null);
  const p = await person(key);
  useClient(clientAs(E, p.id));
  const me = { id: p.id, name: p.name, role: p.role, active: true };
  await page.init(me, { search: search || "", watch: false });
  await S.side;
  return me;
}
const planBy = (code) => S.plans.find((p) => p.projectCode === code);
const shootBy = (code, key) => S.shoots.find((s) => s.planId === planBy(code).id && s.key === key);
const rowOf = (E, code, key) => {
  const pl = E.rows.photo_plans.find((p) => p.project_code === code);
  return E.rows.photo_shoots.find((s) => s.plan_id === pl.id && s.key === key);
};
function click(sel, root) {
  const n = (root || document).querySelector(sel);
  assert.ok(n, "nothing matches " + sel);
  n.click();
  return n;
}
function pickJob(planId) {
  const s = $("adJob");
  s.value = String(planId);
  s.dispatchEvent({ type: "change" });
}
function typeName(v) {
  const n = $("adName");
  n.value = v;
  n.dispatchEvent({ type: "input" });
}
function answer(v) {
  const r = document.querySelectorAll('input[name="adShot"]').find((x) => x.getAttribute("value") === v);
  assert.ok(r, "the answer " + v);
  r.click();
}
const pickDay = (d) => click('#mvDay [data-act="pick"][data-day="' + d + '"]');
const previewText = () => text("mvPreview");
const ready = () => until(() => S.mv && !S.mv.pending && (S.mv.words || S.mv.pvError) && !$("mvApply").disabled === !!(S.mv.words && S.mv.words.ok), 4000, "the preview");
const acts = () => document.querySelectorAll("#shDScroll .sh-acts [data-act]").map((b) => b.getAttribute("data-act"));
/** The shoot's files read has answered (cleanup 2: its Remove… and Bring back… wait for it, as the photographer does). */
const filesRead = (id) => until(() => S.files[id] && (S.files[id].st !== undefined || S.files[id].err), 4000, "its files read");
const isOpenRow = (s) => s.status === "planned" || s.status === "announced";
/** The open sheet's facts (its dl), {Day: …, Follows: …, …}. */
function facts() {
  const dt = document.querySelectorAll("#shDScroll .sh-facts dt"), dd = document.querySelectorAll("#shDScroll .sh-facts dd");
  return Object.fromEntries(dt.map((d, i) => [d.textContent, dd[i].textContent]));
}
/** scan(), but the page's own picture of the job (an img it writes itself: a blob: URL, its fixed words) is not an
    element from the data (tests/p10-photo-demo.test.mjs scanPage). */
function scanPage(root) {
  const KEYS = ["class", "src", "alt", "title", "width", "height", "data-pic"];
  const own = root.descendants().filter((e) => e.localName === "img" && /(^| )sh-pic( |$)/.test(e.getAttribute("class") || "") &&
    /^blob:/.test(e.getAttribute("src") || "") && e.getAttribute("alt") === V.PICTURE_TEXT && [...e.attrs.keys()].every((k) => KEYS.includes(k))).length;
  const out = scan(root);
  for (let i = 0; i < own; i++) out.splice(out.indexOf("img"), 1);
  return out;
}
/** The office computer takes and answers everything waiting; the page reads again (the watch, here by hand). */
async function officeRuns(E) {
  pc(E).run();
  await page._test.load({ quiet: true });
}
const WHY_180 = "The client asked for this one to come off because the crane was booked for another site that week and the walls were not ready yet; " +
  "it comes again once the roof is dry - all is ok.";

test("the top bar's Add a shoot and By job's: shown to a photographer while the office computer runs 2.4.0, hidden at 2.3.0 with Remove and Bring back - and back without a reload; never in Ready nor for marketing", { skip }, async () => {
  assert.equal(WHY_180.length, 180, "the case's why is 180 characters");
  const E = await engine({ pcVersion: "2.3.0" });
  await open(E, "field");
  assert.equal(S.pc.edits, false);
  assert.equal($("shAdd").hidden, true, "no Add a shoot while the office computer is older than 2.4.0");
  const roof = shootBy("A000T8", "added-1");
  click('#shList [data-shoot="' + roof.id + '"]');
  assert.deepEqual(acts().filter((a) => a === "move" || a === "remove"), ["move"], "Move… but no Remove from the schedule…");
  assert.ok(!/comes with the office computer's next update/.test(text("shDScroll")), "the phone hides them, with no note");
  const gone = shootBy("A000T8", "drone-check");
  click('#shList [data-shoot="' + gone.id + '"]');
  assert.deepEqual(acts().filter((a) => a === "bring-back" || a === "move"), [], "a removed shoot: no Bring back…, no Move…");
  click('#shViews [data-view="job"]');
  assert.equal(document.querySelectorAll("#shList .sh-addjob").length, 0, "By job: no Add a shoot");
  // DCR Agents 2 2.4.0 takes the lease: the minute's status read redraws the lists and the open shoot, no reload
  pc(E).state({ pcVersion: "2.4.0" });
  await page._test.pcPoll();
  assert.equal(S.pc.edits, true);
  assert.equal($("shAdd").hidden, false, "Add a shoot");
  assert.deepEqual(document.querySelectorAll("#shList .sh-addjob").map((b) => planBy(b.closest(".sh-plan").querySelector(".sh-plan-t b").textContent.split(" ")[0]).id),
    document.querySelectorAll("#shList .sh-addjob").map((b) => Number(b.getAttribute("data-plan"))), "each job's own");
  assert.deepEqual(document.querySelectorAll("#shList .sh-addjob").map((b) => Number(b.getAttribute("data-plan"))).sort(),
    [planBy("A000T9").id, planBy("A000T8").id].sort(), "the two live jobs (the plan in review takes no shoot)");
  assert.deepEqual(acts().filter((a) => a === "bring-back"), ["bring-back"], "the open removed shoot offers Bring back… now");
  assert.equal(document.querySelector('#shDScroll [data-act="bring-back"]').textContent, "Bring back…");
  // and back to 2.3.0: hidden again
  pc(E).state({ pcVersion: "2.3.1" });
  await page._test.pcPoll();
  assert.equal($("shAdd").hidden, true);
  assert.equal(document.querySelectorAll("#shList .sh-addjob").length, 0);
  assert.deepEqual(acts().filter((a) => a === "bring-back"), []);
  // a status read that fails keeps the last flag
  pc(E).state({ pcVersion: "2.4.0" });
  await page._test.pcPoll();
  useClient(Object.assign({}, clientAs(E, (await person("field")).id), { rpc: () => Promise.resolve({ data: null, error: { code: "", message: "Failed to fetch", status: 0 } }) }));
  await page._test.pcPoll();
  assert.equal(S.pc.edits, true, "kept");
  assert.equal($("shAdd").hidden, false);
  // never in Ready; marketing reads only
  await open(E, "field");
  click('#shViews [data-view="ready"]');
  assert.equal(S.view, "ready");
  assert.equal($("shAdd").hidden, true, "not in Ready");
  click('#shViews [data-view="agenda"]');
  assert.equal($("shAdd").hidden, false);
  await open(E, "viewer", "?view=agenda");
  assert.equal($("shAdd").hidden, true, "marketing adds nothing");
  click('#shViews [data-view="job"]');
  assert.equal(document.querySelectorAll("#shList .sh-addjob").length, 0);
});

test("Add from the top bar: the job picker (my jobs first; Only my jobs: mine only), the name, the day, the preview line, Apply; the waiting box with Cancel; the add's own pending words", { skip }, async () => {
  const E = await engine();
  const me = await open(E, "field");
  const t9 = planBy("A000T9");
  $("shAdd").focus();
  click("#shAdd");
  assert.equal(S.mv.type, "add");
  assert.equal(text("mvTitle"), "Add a shoot");
  assert.deepEqual(document.querySelectorAll("#adJob option").map((o) => o.textContent), ["Pick a job", "A000T8 Made-up garage", "A000T9 Sample house"],
    "the jobs a shoot can be added to (the plan in review and the archived one cannot), mine first");
  assert.ok(document.activeElement === $("adJob"), "two jobs: the picker first, nothing picked for the person");
  assert.equal($("adName").getAttribute("placeholder"), "What is it? e.g. Roof sheathing");
  assert.equal($("adName").getAttribute("maxlength"), String(M.NAME_MAX));
  assert.equal($("adNote").getAttribute("maxlength"), String(M.ADD_NOTE_MAX));
  assert.match(previewText(), /^Pick the job to see what will happen\.$/);
  assert.ok($("mvApply").disabled);
  pickJob(t9.id);
  assert.match(previewText(), /^Type its name to see what will happen\.$/);
  // today first: "Was it already shot?" with Yes picked ahead - Jordan is the plan's photographer
  assert.match(text("adShot"), /Was it already shot\?/);
  assert.deepEqual(document.querySelectorAll('input[name="adShot"]').map((r) => [r.getAttribute("value"), r.checked]), [["yes", true], ["not_yet", false]]);
  assert.equal(text("adNoteLab"), "What's in it (optional)");
  // a later day: no question, never done; the heads-up in its time
  const later = addDays(S.today, 5);
  pickDay(later);
  assert.equal(text("adShot"), "", "asked for today only");
  assert.equal(text("adNoteLab"), "What to shoot (optional)");
  typeName("Roof sheathing");
  await ready();
  assert.equal(previewText(), "Added on " + M.dayText(later, S.today) + " - the heads-up goes 3 days before, like every shoot");
  assert.equal($("mvApply").textContent, "Add");
  $("adNote").value = "The sheathing   going on";
  const before = E.rows.photo_changes.length;
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  const row = E.rows.photo_changes[before];
  assert.deepEqual([row.kind, row.args, row.base_rev, row.status, row.requested_by, row.target_key],
    ["add", { name: "Roof sheathing", to: later, done: false, note: "The sheathing going on" }, t9.rev, "new", me.id, null]);
  assert.equal(S.mv, null, "the sheet closed");
  assert.ok(document.activeElement === $("shAdd"), "the keyboard back on Add a shoot");
  // the waiting box at the top of the Agenda (every job's, with its job), with Cancel while new
  const box = document.querySelector("#shList .sh-wait");
  assert.ok(box && box === document.querySelector("#shList").children[0], "at the top of the Agenda");
  assert.equal(box.querySelector(".sh-wait-t").textContent, "Waiting for the office computer");
  assert.equal(box.querySelector(".sh-wait-n b").textContent, "Add “Roof sheathing” on " + M.dayText(later, S.today));
  assert.equal(box.querySelector(".sh-wait-n span").textContent, "A000T9 Sample house");
  assert.equal(box.querySelector('[data-act="cancel-change"]').textContent, "Cancel");
  // By job: in that job's header only, at its top
  click('#shViews [data-view="job"]');
  const hd = (code) => document.querySelectorAll("#shList .sh-plan").find((n) => n.querySelector(".sh-plan-t b").textContent.indexOf(code) === 0).querySelector(".sh-plan-hd");
  assert.ok(hd("A000T9").children[0].classList.contains("sh-wait"), "at the top of its job header");
  assert.equal(hd("A000T9").querySelector(".sh-wait-n b").textContent, "Add “Roof sheathing” on " + M.dayText(later, S.today));
  assert.ok(!hd("A000T9").querySelector(".sh-wait-n span"), "its job is the header's");
  assert.ok(!hd("A000T8").querySelector(".sh-wait"));
  // the same add again while the first waits: its own pending words, never "another name"
  click('#shList [data-act="add"][data-plan="' + t9.id + '"]');
  assert.equal($("adJob").value, String(t9.id), "By job's: its job picked");
  assert.ok(document.activeElement === $("adName"), "the name first");
  pickDay(later);
  typeName("roof sheathing");
  await ready();
  click("#mvApply");
  await until(() => S.mv && !S.mv.busy && S.mv.msg, 4000, "refused");
  assert.equal(text("mvMsg"), "An add of “roof sheathing” on that day is already waiting for the office computer.");
  assert.equal(E.rows.photo_changes.length, before + 1, "nothing more was queued");
  click('#shMo .sh-mo-ft [data-act="mv-close"]');
  assert.ok(document.activeElement === document.querySelector('#shList [data-act="add"][data-plan="' + t9.id + '"]'), "back on By job's Add a shoot");
  // Cancel from the box: asked first - an add names no shoot, so its question says none is added (the cleanup after review
  // round 4, SE §2.10) -; nothing changes, the box goes
  click('#shViews [data-view="agenda"]');
  asked.length = 0;
  click('#shList .sh-wait [data-act="cancel-change"]');
  await until(() => !document.querySelector("#shList .sh-wait"), 4000, "the box gone");
  assert.deepEqual(asked.map(([t, o]) => [t, o.title, o.okText, o.cancelText, o.safe]),
    [["It has not been applied yet: cancelled, no shoot is added.", "Cancel this change?", "Cancel the change", "Keep it", true]],
    "the add's question - Keep it first, so Enter keeps (cleanup 2)");
  assert.equal(E.rows.photo_changes[before].status, "cancelled");
  assert.ok(toasts.some((t) => t[0] === "Cancelled - nothing changed."));
  // my jobs first, then the others by their label; "Only my jobs" on: mine only. A000T8 given another photographer here
  // (the admin, who is on no team), so Jordan's one job is A000T9
  await open(E, "admin");
  click("#shAdd");
  assert.deepEqual(document.querySelectorAll("#adJob option").map((o) => o.textContent), ["Pick a job", "A000T8 Made-up garage", "A000T9 Sample house"],
    "the admin is no plan's photographer: by their label");
  click('#shMo .sh-mo-ft [data-act="mv-close"]');
  const admin = await person("admin");
  E.rows.photo_plans.find((p) => p.project_code === "A000T8").photographer_profile_id = admin.id;
  await open(E, "field");
  click("#shAdd");
  assert.deepEqual(document.querySelectorAll("#adJob option").map((o) => o.textContent), ["Pick a job", "A000T9 Sample house", "A000T8 Made-up garage"], "mine first");
  click('#shMo .sh-mo-ft [data-act="mv-close"]');
  $("shMine").checked = true;
  $("shMine").dispatchEvent({ type: "change" });
  click("#shAdd");
  assert.deepEqual(document.querySelectorAll("#adJob option").map((o) => o.textContent), ["A000T9 Sample house"], "Only my jobs: mine only - one job, picked for me");
  assert.ok(document.activeElement === $("adName"), "one job: the name first");
  assert.deepEqual(scanPage(document.body), []);
});

test("\"Was it already shot?\": Yes picked ahead only for the plan's photographer; anyone else picks, and Apply waits until they do", { skip }, async () => {
  const E = await engine();
  await open(E, "admin");
  const t8 = planBy("A000T8");
  click('#shViews [data-view="job"]');
  click('#shList [data-act="add"][data-plan="' + t8.id + '"]');
  typeName("Ridge beam");
  assert.deepEqual(document.querySelectorAll('input[name="adShot"]').map((r) => r.checked), [false, false], "nothing picked for the office");
  await until(() => !S.mv.pending, 2000);
  assert.equal(previewText(), "Pick Yes or Not yet to see what will happen.");
  assert.ok($("mvApply").disabled, "Apply waits for an answer");
  answer("yes");
  await ready();
  assert.equal(previewText(), "Added as done on " + M.dayText(S.today, S.today) + " - hand in its files from the shoot's Files");
  assert.equal(text("adNoteLab"), "What's in it (optional)");
  answer("not_yet");
  await ready();
  assert.equal(previewText(), "Added on " + M.dayText(S.today, S.today) + " - the photographer gets the heads-up right away");
  assert.equal(text("adNoteLab"), "What to shoot (optional)");
  // a passed day: added as done, whatever was answered for today
  pickDay(addDays(S.today, -2));
  await ready();
  assert.equal(previewText(), "Added as done on " + M.dayText(addDays(S.today, -2), S.today) + " - hand in its files from the shoot's Files");
  assert.equal(text("adNoteLab"), "What's in it (optional)");
  pickDay(S.today);
  // the plan's photographer: Yes ahead; Not yet is the quiet add
  await open(E, "field");
  click('#shViews [data-view="job"]');
  click('#shList [data-act="add"][data-plan="' + t8.id + '"]');
  typeName("Ridge beam");
  assert.deepEqual(document.querySelectorAll('input[name="adShot"]').map((r) => r.checked), [true, false]);
  await ready();
  assert.match(previewText(), /^Added as done on /);
  answer("not_yet");
  await ready();
  assert.equal(previewText(), "Added on " + M.dayText(S.today, S.today) + " - no heads-up, you added it yourself. It goes on My Tasks.");
  // an answer picked stays when the day goes away and comes back
  pickDay(addDays(S.today, 2));
  pickDay(S.today);
  assert.deepEqual(document.querySelectorAll('input[name="adShot"]').map((r) => r.checked), [false, true]);
  // the shoots already on that day, a done one marked (done) - Roof sheathing is the demo's added shoot of A000T8
  const roof = shootBy("A000T8", "added-1");
  const proto = Object.getPrototypeOf(document.body);
  const into = proto.scrollIntoView;
  const shown = [];
  proto.scrollIntoView = function () { shown.push(this.getAttribute("id")); };
  try {
    pickDay(roof.plannedDate);
    await ready();
    assert.match(previewText(), new RegExp("Already on that day: Roof sheathing$"));
    assert.deepEqual(shown, ["mvPreview"], "a day picked: the new preview comes into view");
    shown.length = 0;
    typeName("Ridge beams");
    await ready();
    assert.deepEqual(shown, [], "never while the name is typed (the field would scroll away under the finger)");
  } finally { proto.scrollIntoView = into; }
  // a read while the sheet is open: the job's rev moved on - the preview asked again with it, no message; the office
  // computer back on 2.3.x - the sheet says so and Apply is off
  const row = E.rows.photo_plans.find((p) => p.id === t8.id);
  row.rev += 3;
  await page._test.load({ quiet: true });
  await ready();
  assert.deepEqual([S.mv.baseRev, S.mv.msg], [row.rev, ""], "the new rev, nothing said: the preview is the same");
  pc(E).state({ pcVersion: "2.3.1" });
  row.rev += 1;
  await page._test.load({ quiet: true });
  assert.equal(text("mvMsg"), M.EDITS_OFF_TEXT);
  assert.ok($("mvApply").disabled);
});

test("the pending open: never over a sheet opened meanwhile; a shoot not mirrored within 10 minutes is not looked for; an add answered while the page was closed opens nothing", { skip }, async () => {
  const E = await engine();
  const me = await open(E, "field");
  const t9 = planBy("A000T9");
  const dc = shootBy("A000T9", "drone-check");
  // the mirror brings it while a sheet is open: nothing opens by itself
  click('#shList [data-shoot="' + dc.id + '"]');
  click('#shDScroll [data-act="move"]');
  S.pendingOpen = { planId: t9.id, key: "permit-board", at: Date.now() };
  page._test.openPending();
  assert.deepEqual([S.sel, S.pendingOpen, S.mv.type], [dc.id, null, "move"]);
  click('#shMo .sh-mo-ft [data-act="mv-close"]');
  // not mirrored yet: still looked for; 10 minutes on, given up
  S.pendingOpen = { planId: t9.id, key: "added-9", at: Date.now() };
  page._test.openPending();
  assert.ok(S.pendingOpen, "the next read looks again");
  S.pendingOpen.at = Date.now() - 11 * 60000;
  page._test.openPending();
  assert.equal(S.pendingOpen, null);
  // another shoot opened before the new one's Files were read: never scrolled to later
  S.revealFiles = dc.id;
  page._test.openShoot(shootBy("A000T9", "permit-board").id);
  assert.equal(S.revealFiles, null);
  // an add answered while the page was closed (this device heard it new): told by its toast on the first read, opened never
  const ls = new Map();
  window.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => { ls.set(k, String(v)); }, removeItem: (k) => ls.delete(k) };
  try {
    click("#shAdd");
    pickJob(t9.id);
    pickDay(addDays(S.today, 7));
    typeName("While away");
    await ready();
    click("#mvApply");
    await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
    pc(E).run();
    await open(E, "field");
    assert.ok(toasts.some((t) => /^Applied - Add “While away” on .* \(A000T9 Sample house\)$/.test(t[0])), JSON.stringify(toasts));
    assert.deepEqual([S.sel, S.pendingOpen], [null, null], "nothing opened by itself on a new visit");
  } finally { delete window.localStorage; }
  assert.ok(me.id);
});

test("an add of mine applied while I am here opens its shoot once the mirror brings it, its Files in view; added as done on a passed day, Add photos and videos is right there", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const t8 = planBy("A000T8");
  click("#shAdd");
  pickJob(t8.id);
  const passed = addDays(S.today, -2);
  pickDay(passed);
  assert.equal(text("mvNote"), "A day that has passed is added as done - hand in its files from the shoot's Files");
  assert.equal(text("adShot"), "", "never asked for a passed day");
  assert.equal(text("adNoteLab"), "What's in it (optional)");
  typeName("Wall check");
  await ready();
  assert.equal(previewText(), "Added as done on " + M.dayText(passed, S.today) + " - hand in its files from the shoot's Files");
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  const c = E.rows.photo_changes[E.rows.photo_changes.length - 1];
  assert.deepEqual(c.args, { name: "Wall check", to: passed, done: true });
  // the Files section is brought into view inside the sheet's own scroller (the stand-in's boxes: the section 420 px
  // down a scroller whose top is at 60)
  const proto = Object.getPrototypeOf(document.body);
  const box = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function () {
    if (this.getAttribute("id") === "shDScroll") return { top: 60, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
    if (/(^| )sh-files( |$)/.test(this.getAttribute("class") || "")) return { top: 420, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
    return box.call(this);
  };
  // its files' status answers only when the test lets it (a phone on a weak signal): the sheet waits for it, since only
  // then is the Files section drawn with its buttons
  const field = await person("field");
  const c0 = clientAs(E, field.id);
  let release = null;
  const gate = new Promise((r) => { release = r; });
  useClient(Object.assign({}, c0, { rpc: (n, a) => (n === "photo_drive_status" ? gate.then(() => c0.rpc(n, a)) : c0.rpc(n, a)) }));
  try {
    await officeRuns(E);
    const made = S.shoots.find((s) => s.planId === t8.id && s.name === "Wall check");
    assert.ok(made && made.status === "done" && made.plannedDate === passed, "added as done, on the day it was shot");
    assert.ok(toasts.some((t) => t[0] === "Applied - Add “Wall check” as done on " + M.dayText(passed, S.today) + " (A000T8 Made-up garage)"), JSON.stringify(toasts));
    assert.equal(S.sel, made.id, "its sheet opened");
    assert.equal(S.open, true);
    await tick();
    assert.deepEqual([S.revealFiles, $("shDScroll").scrollTop], [made.id, 0], "not scrolled while its files are read");
    release();
    await until(() => S.revealFiles === null && $("shDScroll").querySelector('[data-act="files-add-phone"]'), 4000, "its Files read");
    assert.equal($("shDScroll").scrollTop, 420 - 60 - 8, "the Files section at the top of the sheet");
    assert.equal($("shDScroll").querySelector('[data-act="files-add-phone"]').textContent, "Add photos and videos");
    assert.match(text("shDScroll"), /Your recent changes/);
    assert.match(text("shDScroll"), /Added as done for /, "its history line");
  } finally { proto.getBoundingClientRect = box; }
  assert.equal(S.pendingOpen, null);
  // another add applied while a sheet is open: nothing opens by itself; the toast, held until the sheet closes, says where
  click("#shAdd");
  pickJob(t8.id);
  pickDay(addDays(S.today, 6));
  typeName("Second look");
  await ready();
  toasts.length = 0;
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  const was = S.sel;
  // (the shoot added as done by mistake is one a remove takes: its sheet is the one open now)
  click('#shDScroll [data-act="remove"]');
  assert.equal(S.mv.type, "remove");
  assert.equal(document.querySelector('#shMo [data-intro="remove"]').textContent,
    "Take “Wall check” off the schedule? It stays in the job's history, and you can bring it back.", "the intro of an added shoot done by its add");
  toasts.length = 0;
  await officeRuns(E);
  assert.ok(S.mv && S.mv.type === "remove", "the open sheet stays");
  assert.equal(S.sel, was, "nothing opened by itself");
  assert.equal(S.pendingOpen, null);
  assert.deepEqual(toasts, [], "held while the sheet is open");
  click('#shMo .sh-mo-ft [data-act="mv-close"]');
  assert.ok(toasts.some((t) => /^Applied - Add “Second look” on .* \(A000T8 Made-up garage\) - open it from By job$/.test(t[0])), JSON.stringify(toasts));
  assert.equal(S.sel, was);
});

test("the Add sheet on a passed day says where its files go ONCE (cleanup 2, review round 5; SE §2.3, §2.10): its note only while the preview shows no line that says it - before a name, a refusal, an error, the line of a later day picked before -, never beside the done line", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const t8 = planBy("A000T8");
  click("#shAdd");
  pickJob(t8.id);
  const said = () => text("shSheet").split(M.ADD_HAND_IN).length - 1;
  const passed = addDays(S.today, -2), passed2 = addDays(S.today, -1), later = addDays(S.today, 3);
  pickDay(passed);
  assert.equal(previewText(), "Type its name to see what will happen.");
  assert.equal(text("mvNote"), V.ADD_PASSED, "no line yet: the note says it");
  assert.equal(said(), 1);
  typeName("Wall check");
  await ready();
  assert.equal(previewText(), "Added as done on " + M.dayText(passed, S.today) + " - " + M.ADD_HAND_IN);
  assert.equal(text("mvNote"), "", "the done line says it: the note goes");
  assert.equal(said(), 1, "said once");
  // another passed day: while it is checked the line before still says it (checking again), then its own line does
  pickDay(passed2);
  assert.ok(S.mv.pending && /checking again/.test(previewText()), previewText());
  assert.equal(text("mvNote"), "");
  await ready();
  assert.deepEqual([previewText(), text("mvNote"), said()], ["Added as done on " + M.dayText(passed2, S.today) + " - " + M.ADD_HAND_IN, "", 1]);
  // a later day: no passed-day note; back to a passed day, the later day's line (no hand-in) shows while it is checked:
  // the note says it until the done line comes
  pickDay(later);
  await ready();
  assert.ok(previewText().indexOf(M.ADD_HAND_IN) === -1 && text("mvNote").indexOf(M.ADD_HAND_IN) === -1, previewText());
  pickDay(passed);
  assert.ok(S.mv.pending && S.mv.words && S.mv.words.summary.indexOf(M.ADD_HAND_IN) === -1, "the later day's line, checked again");
  assert.deepEqual([text("mvNote"), said()], [V.ADD_PASSED, 1]);
  await ready();
  assert.deepEqual([text("mvNote"), said()], ["", 1]);
  // a refusal (the database's preview) and an error say no hand-in: the note does
  const rpc = E.rpc;
  let mode = "refuse";
  E.rpc = function (ctx, name, args) {
    if (name === "photo_change_preview" && mode === "refuse") return Object.assign(rpc.call(this, ctx, name, args), { refused: "too_many_added" });
    if (name === "photo_change_preview" && mode === "error") throw new Error("Failed to fetch");
    return rpc.call(this, ctx, name, args);
  };
  try {
    pickDay(passed2);
    await ready();
    assert.ok(S.mv.words && S.mv.words.refused, "refused");
    assert.deepEqual([text("mvNote"), said()], [V.ADD_PASSED, 1], "a refusal");
    mode = "error";
    pickDay(passed);
    await ready();
    assert.ok(S.mv.pvError, "an error");
    assert.deepEqual([text("mvNote"), said()], [V.ADD_PASSED, 1], "an error");
    mode = "";
    click('#mvPreview [data-act="mv-repreview"]');
    await ready();
    assert.deepEqual([previewText(), text("mvNote"), said()], ["Added as done on " + M.dayText(passed, S.today) + " - " + M.ADD_HAND_IN, "", 1], "tried again");
  } finally { E.rpc = rpc; }
});

test("Remove from the schedule…: the last action (a danger ghost), its sheet (intro, Why, Remove), the PT409 re-read, applied - the toast names the job, the sheet offers Bring back… with no Move note, the chip says Removed, the Month leaves it out", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const roof = shootBy("A000T8", "added-1");
  click('#shList [data-shoot="' + roof.id + '"]');
  await filesRead(roof.id);
  const last = document.querySelectorAll("#shDScroll .sh-acts > *");
  assert.equal(last[last.length - 1].getAttribute("data-act"), "remove", "the last of the actions");
  assert.equal(last[last.length - 1].textContent, "Remove from the schedule…");
  assert.ok(last[last.length - 1].classList.contains("danger"), "the danger style");
  assert.deepEqual(acts().filter((a) => !/^files-/.test(a)).slice(0, 2), ["move", "done"], "(the Files section's own buttons aside)");
  document.querySelector('#shDScroll [data-act="remove"]').focus();
  click('#shDScroll [data-act="remove"]');
  assert.equal(S.mv.type, "remove");
  assert.equal(text("mvTitle"), "Remove from the schedule");
  // (planned, its heads-up not gone: no task on My Tasks yet, so none closes - step 2's review round 1)
  assert.equal(roof.taskId, null);
  assert.equal(document.querySelector('#shMo [data-intro="remove"]').textContent,
    "Take “Roof sheathing” off the schedule? No more reminders go for it. It stays in the job's history, and you can bring it back.");
  assert.equal(document.querySelector('#shMo label[for="mvReason"]').textContent, "Why (optional)");
  assert.equal($("mvReason").getAttribute("maxlength"), "180");
  assert.ok($("mvApply").classList.contains("danger"));
  await ready();
  assert.equal(previewText(), "“Roof sheathing” comes off " + M.dayText(roof.plannedDate, S.today));
  assert.equal($("mvApply").textContent, "Remove");
  $("mvReason").value = WHY_180;
  // meanwhile the office changes the shoot (its brief re-mirrored: a new rev, the same day): the request says changed
  const r0 = rowOf(E, "A000T8", "added-1");
  const p0 = E.rows.photo_plans.find((p) => p.id === r0.plan_id);
  const rev0 = p0.rev;
  p0.rev = rev0 + 1;
  r0.rev = rev0 + 1;
  const before = E.rows.photo_changes.length;
  click("#mvApply");
  await until(() => S.mv && S.mv.msg === V.CHANGED_TEXT && !S.mv.busy, 4000, "changed said");
  assert.equal(E.rows.photo_changes.length, before, "nothing was queued");
  await ready();
  assert.equal(S.mv.baseRev, rev0 + 1, "the new rev the screen read");
  assert.equal($("mvReason").value, WHY_180, "the why typed is kept");
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  const c = E.rows.photo_changes[before];
  assert.deepEqual([c.kind, c.args, c.base_rev, c.target_key], ["remove", { shoot: "added-1", reason: WHY_180 }, rev0 + 1, "added-1"]);
  assert.ok(document.activeElement === $("shDTitle"), "its button gone while the change waits: the shoot's title");
  assert.match(text("shDScroll"), /Your change: Remove “Roof sheathing” from /);
  assert.ok(!document.querySelector('#shDScroll [data-act="remove"]'), "no second remove while it waits");
  // its change box's Cancel this change asks first - a remove's question says nothing changes on the shoot (the cleanup
  // after review round 4: only an add's says no shoot is added); Keep it keeps it
  confirmAnswer = false;
  asked.length = 0;
  click('#shDScroll .sh-box [data-act="cancel-change"]');
  await until(() => asked.length, 4000, "asked");
  assert.deepEqual(asked.map(([t, o]) => [t, o.title, o.okText, o.cancelText, o.safe]),
    [["It has not been applied yet: cancelled, nothing changes on the shoot.", "Cancel this change?", "Cancel the change", "Keep it", true]],
    "the remove's question - Keep it first, so Enter keeps (cleanup 2)");
  await tick();
  assert.equal(E.rows.photo_changes[before].status, "new", "Keep it: still waiting");
  confirmAnswer = true;
  toasts.length = 0;
  await officeRuns(E);
  const gone = S.shoots.find((s) => s.id === roof.id);
  assert.ok(M.isRemoved(gone));
  assert.deepEqual(toasts.map((t) => t[0]), ["Removed “Roof sheathing” from " + M.dayText(roof.plannedDate, S.today) + " (A000T8 Made-up garage)"]);
  // the sheet, still open: Bring back… in Move…'s place, no Move note; the chip says Removed, its tooltip the closed line
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove"].indexOf(a) !== -1), ["bring-back"]);
  assert.ok(!document.querySelector("#shDScroll .sh-ro"), "no note under the actions");
  const chip = document.querySelector("#shDScroll .sh-dtop .sh-chip");
  assert.equal(chip.textContent, "Removed");
  assert.equal(chip.getAttribute("title"), "Removed " + M.dayText(S.today, S.today) + " by Jordan - " + WHY_180);
  for (const n of document.querySelectorAll(".sh-chip")) assert.ok(n.textContent.indexOf("crane") === -1, "the why is never in a chip");
  assert.match(text("shDScroll"), new RegExp("Removed from " + M.dayText(roof.plannedDate, S.today).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  // listed with the closed shoots, never on the Month
  assert.ok(document.querySelector('#shList details.sh-grp.closed [data-shoot="' + roof.id + '"]'), "in the Agenda's folded Done & closed");
  click('#shViews [data-view="month"]');
  S.month = roof.plannedDate.slice(0, 7);
  page._test.render();
  assert.ok(!document.querySelector('#shList .sh-ev[data-shoot="' + roof.id + '"]'), "not on the Month");
  click('#shViews [data-view="job"]');
  const r = document.querySelector('#shList .sh-plan-rows [data-shoot="' + roof.id + '"]');
  assert.ok(r && r.classList.contains("closed"), "By job: muted, as every closed shoot");
  assert.deepEqual(scanPage(document.body), []);
});

test("my remove applied once its sheet is closed (step 2's review round 3): the toast says where the shoot is now - \"- bring it back from Done & closed\" -, and from there Bring back… is a tap away; another shoot's sheet open, the same", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const remove = async (s, why) => {
    page._test.openShoot(s.id);
    await filesRead(s.id);
    click('#shDScroll [data-act="remove"]');
    await ready();
    $("mvReason").value = why;
    click("#mvApply");
    await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
    toasts.length = 0;
  };
  const roof = shootBy("A000T8", "added-1");
  const where = "Removed “Roof sheathing” from " + M.dayText(roof.plannedDate, S.today) + " (A000T8 Made-up garage)";
  await remove(roof, "wrong day");
  // the photographer closes the sheet while the office computer takes it (a minute or two)
  page._test.closeShoot(false);
  assert.equal(S.open, false);
  await officeRuns(E);
  assert.deepEqual(toasts.map((t) => t[0]), [where + " - bring it back from Done & closed"]);
  // where the toast points: the Agenda's folded Done & closed, and its sheet's Bring back…
  const grp = document.querySelector("#shList details.sh-grp.closed");
  assert.ok(grp && /Done & closed/.test(grp.textContent), "the Agenda's Done & closed");
  click('#shList details.sh-grp.closed [data-shoot="' + roof.id + '"]');
  assert.ok(acts().indexOf("bring-back") !== -1, "Bring back… right there");
  // (a fresh demo) another shoot's sheet open when it is heard: the same pointer (that sheet offers nothing for this one)
  const E2 = await engine();
  await open(E2, "field");
  const roof2 = shootBy("A000T8", "added-1");
  await remove(roof2, "");
  const other = S.shoots.find((x) => x.id !== roof2.id && isOpenRow(x));
  page._test.openShoot(other.id);
  assert.deepEqual([S.sel, S.open], [other.id, true]);
  await officeRuns(E2);
  assert.ok(M.isRemoved(S.shoots.find((x) => x.id === roof2.id)));
  assert.deepEqual(toasts.map((t) => t[0]), [where + " - bring it back from Done & closed"]);
  // (its own sheet still open when it is heard: the plain toast, the sheet offering Bring back… - the Remove test above)
});

test("Bring back…: its intro by whether the shoot was told, the day prefilled, applied open again; Cancel gives the keyboard back to its button", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const dc = shootBy("A000T8", "drone-check");
  click('#shList [data-shoot="' + dc.id + '"]');
  await filesRead(dc.id);
  assert.equal(document.querySelector("#shDScroll .sh-dtop .sh-chip").textContent, "Removed");
  assert.ok(!document.querySelector("#shDScroll .sh-ro"), "no Move note beside Bring back…");
  // its facts (step 2's review round 3, SE §2.10): it sits on no day - the day it was on, in the past tense, never its
  // grace or Late, and no Follows
  assert.deepEqual(facts(), { Day: "Was " + M.dayText(dc.plannedDate, S.today), Phase: "Special", Photographer: facts().Photographer,
    Closed: facts().Closed });
  assert.match(facts().Closed, /^Removed /);
  document.querySelector('#shDScroll [data-act="bring-back"]').focus();
  click('#shDScroll [data-act="bring-back"]');
  assert.equal(S.mv.type, "bring_back");
  assert.equal(text("mvTitle"), "Bring back");
  assert.equal(document.querySelector('#shMo [data-intro="bring_back"]').textContent,
    "Put “Drone airspace check” back on the schedule on the day you pick. Its heads-up goes as for any shoot.");
  assert.equal(S.mv.day, dc.plannedDate, "its old day, which has not passed");
  assert.equal(document.querySelector('#mvDay [aria-pressed="true"]').getAttribute("data-day"), dc.plannedDate);
  assert.ok(document.activeElement === document.querySelector('#mvDay [aria-pressed="true"]'));
  assert.equal(text("mvDayLab"), "Day");
  assert.ok(!document.querySelector("#mvDay .mv-d.cur"), "its old day is not where it is now: no \"now\" in the strip");
  await ready();
  assert.equal(previewText(), "“Drone airspace check” comes back on " + M.dayText(dc.plannedDate, S.today));
  assert.equal($("mvApply").textContent, "Bring back");
  click('#shMo .sh-mo-ft [data-act="mv-close"]');
  assert.ok(document.activeElement === document.querySelector('#shDScroll [data-act="bring-back"]'), "back on Bring back…");
  // a told shoot (its heads-up went): its task on My Tasks opens again; an old day that passed: today
  const row = rowOf(E, "A000T8", "drone-check");
  row.announced_for = row.planned_date;
  const [oldDay, oldFixed] = [row.planned_date, row.fixed_date];
  Object.assign(row, { planned_date: null, fixed_date: null });
  await page._test.load({ quiet: true });
  assert.deepEqual([facts().Day, facts().Follows], ["Had no date yet", undefined], "a removed shoot with no date: never \"No date yet\" nor what it waits for");
  Object.assign(row, { planned_date: addDays(S.today, -3), fixed_date: oldFixed });
  assert.ok(oldDay);
  await page._test.load({ quiet: true });
  assert.deepEqual([facts().Day, facts().Follows, /Late/.test(text("shDScroll"))], ["Was " + M.dayText(addDays(S.today, -3), S.today), undefined, false],
    "its day passed: never Late");
  click('#shDScroll [data-act="bring-back"]');
  assert.equal(document.querySelector('#shMo [data-intro="bring_back"]').textContent,
    "Put “Drone airspace check” back on the schedule on the day you pick. Its task on My Tasks opens again.");
  assert.equal(S.mv.day, S.today, "today, its old day having passed");
  const to = addDays(S.today, 4);
  pickDay(to);
  await ready();
  $("mvReason").value = "the crane leaves early";
  const before = E.rows.photo_changes.length;
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  assert.deepEqual([E.rows.photo_changes[before].kind, E.rows.photo_changes[before].args], ["bring_back", { shoot: "drone-check", to, reason: "the crane leaves early" }]);
  toasts.length = 0;
  await officeRuns(E);
  const back = S.shoots.find((s) => s.id === dc.id);
  assert.deepEqual([back.status, back.plannedDate], ["announced", to], "a told shoot comes back told");
  assert.ok(toasts.some((t) => t[0] === "Applied - Bring back “Drone airspace check” on " + M.dayText(to, S.today) + " (A000T8 Made-up garage)"), JSON.stringify(toasts));
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove"].indexOf(a) !== -1), ["move", "remove"], "open again: Move… and Remove…");
  assert.match(text("shDScroll"), new RegExp("Brought back for " + M.dayText(to, S.today)));
  assert.match(text("shDScroll"), /the crane leaves early/);
});

test("the note under the actions: Remove's words for a shoot with files in or still sending (its button hidden), naming the hidden Remove (step 2's review round 3); a removed shoot with files offers only Mark done… - \"This shoot was marked removed, but…\"", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const p1 = shootBy("A000T9", "progress-1");                   // every file in OneDrive, not done yet
  page._test.openShoot(p1.id);
  await until(() => S.files[p1.id] && S.files[p1.id].st, 4000, "its files read");
  assert.ok(acts().indexOf("move") !== -1 && acts().indexOf("remove") === -1);
  // (its Remove is hidden: the line says which action is off, never "…instead" under Move… and Mark done… alone)
  assert.deepEqual(acts().filter((a) => ["move", "done", "remove"].indexOf(a) !== -1), ["move", "done"]);
  assert.equal(document.querySelector("#shDScroll .sh-ro").textContent, "Remove from the schedule… is off: it has files handed in - mark it done instead.");
  const permit = shootBy("A000T9", "permit-board");             // a copy still running on the photographer's PC
  page._test.openShoot(permit.id);
  await until(() => S.files[permit.id] && S.files[permit.id].st, 4000, "its files read");
  assert.ok(acts().indexOf("move") !== -1 && acts().indexOf("remove") === -1);
  assert.equal(document.querySelector("#shDScroll .sh-ro").textContent, "Remove from the schedule… is off: its files are still being sent - wait for them, then mark it done.");
  // removed with its files in (handed in after the remove was asked: SE §2.4's limit) - Mark done… brings it back done
  const row = rowOf(E, "A000T9", "drone-check");
  Object.assign(row, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row.rev + 1 });
  await page._test.load({ quiet: true });
  const dc = shootBy("A000T9", "drone-check");
  page._test.openShoot(dc.id);
  await until(() => S.files[dc.id] && S.files[dc.id].st, 4000, "its files read");
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), ["done"], "only Mark done…");
  assert.ok(!document.querySelector("#shDScroll .sh-ro"), "no note");
  assert.match(text("shDScroll"), /This shoot was marked removed, but its files are in OneDrive - mark it done to bring it back and send it to marketing\./);
  click('#shDScroll [data-act="done"]');
  assert.match(text("shSheet"), /This marks the removed shoot done and sends its files to marketing\./);
});

test("files handed in and still on their way to OneDrive (sealed, nothing confirmed yet - step 2's review round 1): a removed shoot offers no Bring back… (and no Mark done… until they are in), an open one no Remove… and says why", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  // one photo sealed and on its way: counted, not in OneDrive yet (photos and videos count only what is there)
  const onItsWay = (code, key) => {
    const row = rowOf(E, code, key);
    const f = E.rows.photo_drive_folders.filter((x) => x.kind === "shoot" && x.shoot_id === row.id && !x.retired_at).sort((a, b) => b.id - a.id)[0];
    assert.ok(f && E.rows.photo_shoot_uploads.some((u) => u.folder_id === f.id && u.state === "sealed"), key + ": a sealed hand-in");
    Object.assign(f, { counted: 1, confirmed: 0, waiting: 1, photos: 0, videos: 0, others: 0, media_confirmed: 0, bytes_confirmed: 0 });
    return row;
  };
  const row = onItsWay("A000T9", "drone-check");
  Object.assign(row, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row.rev + 1 });
  onItsWay("A000T9", "progress-1");
  await page._test.load({ quiet: true });
  const dc = shootBy("A000T9", "drone-check");
  page._test.openShoot(dc.id);
  await until(() => S.files[dc.id] && S.files[dc.id].st, 4000, "its files read");
  assert.deepEqual([S.files[dc.id].st.completion, S.files[dc.id].st.files.counted, S.files[dc.id].st.files.photos], [null, 1, 0], "the status as the database answers it");
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), [], "neither Bring back… nor Mark done… yet");
  assert.ok(!document.querySelector("#shDScroll .sh-ro"), "no note");
  const p1 = shootBy("A000T9", "progress-1");
  page._test.openShoot(p1.id);
  await until(() => S.files[p1.id] && S.files[p1.id].st, 4000, "its files read");
  assert.ok(acts().indexOf("move") !== -1 && acts().indexOf("remove") === -1, JSON.stringify(acts()));
  assert.equal(document.querySelector("#shDScroll .sh-ro").textContent, "Remove from the schedule… is off: it has files handed in - mark it done instead.");
});

test("a shoot done by its add whose card starts sending as its Remove is pressed stays done (step 2's review round 2): the request's refusal (the sheet open, or closed meanwhile) and the sheet's preview say \"it stays done\", never \"mark it done\"", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  // A000T8's added-1, added as done today by mistake (no files yet): Remove from the schedule… is offered
  const r = rowOf(E, "A000T8", "added-1");
  const p0 = E.rows.photo_plans.find((p) => p.id === r.plan_id);
  p0.rev += 1;                                                  // (mirrored again: the plan's rev and the shoot's)
  Object.assign(r, { status: "done", done_source: "shoot page", done_note: "Added as done by Jordan", done_at: new Date().toISOString(), planned_date: S.today,
    fixed_date: S.today, pin_day: S.today, rev: p0.rev });
  await page._test.load({ quiet: true });
  const s = shootBy("A000T8", "added-1");
  page._test.openShoot(s.id);
  await until(() => S.files[s.id] && S.files[s.id].st, 4000, "its files read");
  assert.ok(acts().indexOf("remove") !== -1, JSON.stringify(acts()));
  click('#shDScroll [data-act="remove"]');
  assert.equal(document.querySelector('#shMo [data-intro="remove"]').textContent, "Take “Roof sheathing” off the schedule? It stays in the job's history, and you can bring it back.");
  await ready();
  assert.equal(S.mv.words.ok, true);
  // the photographer's card starts sending (a hand-in of its folder still open) just as Remove is pressed: the request
  // is refused sending - a copy of another shoot's open hand-in, given to this one
  const permit = rowOf(E, "A000T9", "permit-board");
  const pf = E.rows.photo_drive_folders.filter((f) => f.kind === "shoot" && f.shoot_id === permit.id && !f.retired_at).sort((a, b) => b.id - a.id)[0];
  const pu = E.rows.photo_shoot_uploads.find((u) => u.folder_id === pf.id && u.state === "open");
  assert.ok(pf && pu, "the seed's open hand-in");
  const sendNow = () => {
    E.rows.photo_drive_folders.push(Object.assign({}, pf, { id: 990001, shoot_id: r.id, plan_id: r.plan_id }));
    E.rows.photo_shoot_uploads.push(Object.assign({}, pu, { id: 990002, folder_id: 990001, shoot_id: r.id }));
  };
  const stopSending = () => {
    E.rows.photo_drive_folders.splice(E.rows.photo_drive_folders.findIndex((f) => f.id === 990001), 1);
    E.rows.photo_shoot_uploads.splice(E.rows.photo_shoot_uploads.findIndex((u) => u.id === 990002), 1);
  };
  let onRequest = null;
  const rpc = E.rpc;
  E.rpc = function (ctx, name, args) {
    if (name === "photo_change_request" && onRequest) { const f = onRequest; onRequest = null; f(); }
    return rpc.call(this, ctx, name, args);
  };
  try {
    const before = E.rows.photo_changes.length;
    // the sheet closed while its request is on its way ("Close (still sending)"): the toast says it in the same words -
    // what the words need of the shoot was read when Remove was pressed
    onRequest = () => { sendNow(); page._test.closeSheet(); };
    click("#mvApply");
    await until(() => toasts.length, 4000, "the toast");
    assert.deepEqual(toasts, [["Its files are still being sent - it stays done.", "error"]]);
    assert.equal(E.rows.photo_changes.length, before, "nothing was queued");
    // the copy stops; the sheet again, this time open when the request is refused
    stopSending();
    await page._test.readFiles(s.id);
    page._test.openRemove(s.id);
    await ready();
    assert.equal(S.mv.words.ok, true);
    onRequest = sendNow;
    click("#mvApply");
    await until(() => S.mv && !S.mv.busy && S.mv.msg, 4000, "refused");
    assert.equal(text("mvMsg"), "Its files are still being sent - it stays done.");
    assert.equal(E.rows.photo_changes.length, before, "nothing was queued");
    // pressed again: the sheet's second preview now refuses it too, in the same words
    click("#mvApply");
    await until(() => S.mv && S.mv.words && S.mv.words.refused, 4000, "the new preview");
    assert.equal(previewText(), "Its files are still being sent - it stays done.");
    assert.equal(E.rows.photo_changes.length, before, "still nothing queued");
  } finally {
    E.rpc = rpc;
  }
});

test("the data as text: a name typed with markup is never an element - in the waiting box, the sheets and the history", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  click("#shAdd");
  pickJob(planBy("A000T9").id);
  pickDay(addDays(S.today, 8));
  typeName("Look " + EVIL);
  await ready();
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  assert.ok(text("shList").includes(EVIL), "shown as text");
  assert.deepEqual(scanPage(document.body), [], "no element from the data");
  await officeRuns(E);
  const made = S.shoots.find((s) => s.name === "Look " + EVIL);
  assert.ok(made && S.sel === made.id);
  await filesRead(made.id);
  click('#shDScroll [data-act="remove"]');
  assert.ok(text("shSheet").includes(EVIL));
  assert.deepEqual(scanPage(document.body), []);
});

/* ── the words the sheets and the Files section take (pure rules) ── */

test("the Remove and Bring back sheets' preview lines are DCR Desktop 2's (SE §18's build row): “Framing progress #3” comes off Thu Nov 19 / comes back on Mon Nov 23", () => {
  const today = "2026-11-12";
  const rm = M.previewWords({ kind: "remove", args: { shoot: "progress-3" }, refused: null, remove: { key: "progress-3", id: 4, name: "Framing progress #3", from: "2026-11-19",
    status: "planned", task: true } }, { today });
  assert.deepEqual([rm.remove.line, rm.summary, rm.ok], ["“Framing progress #3” comes off Thu Nov 19", "“Framing progress #3” comes off Thu Nov 19", true]);
  const undated = M.previewWords({ kind: "remove", args: { shoot: "x" }, refused: null, remove: { key: "x", id: 5, name: "Site walk", from: null, status: "planned" } }, { today });
  assert.equal(undated.summary, "“Site walk” comes off the schedule");
  const back = M.previewWords({ kind: "bring_back", args: { shoot: "progress-3", to: "2026-11-23" }, refused: null,
    bring_back: { key: "progress-3", id: 4, name: "Framing progress #3", from: "2026-11-19", to: "2026-11-23" } }, { today });
  assert.deepEqual([back.bringBack.line, back.summary], ["“Framing progress #3” comes back on Mon Nov 23", "“Framing progress #3” comes back on Mon Nov 23"]);
});

test("a removed shoot's completion line says removed (SE §2.5: the database's status still says skipped)", async () => {
  const PF = await import("../site/js/map/photo-files.js");
  const st = { completion: "closed_files", closed: "skipped", shoot_status: "skipped" };
  assert.equal(PF.completionLine(st, {}).text, "This shoot was marked skipped, but its files are in OneDrive - mark it done to bring it back and send it to marketing.");
  assert.equal(PF.completionLine(st, { removed: true }).text, "This shoot was marked removed, but its files are in OneDrive - mark it done to bring it back and send it to marketing.");
  assert.equal(PF.completionLine({ completion: "closed_plan", closed: "skipped" }, { removed: true }).text,
    "This shoot was marked removed and its photo plan is closed - ask the office to bring the plan back in DCR Agents 2, then mark the shoot done.");
  assert.equal(PF.completionLine({ completion: "closed_files", closed: "missed" }, { removed: false }).text.indexOf("marked missed,"), "This shoot was ".length);
});

test("while another change of the shoot waits, the Files section's line that would ask for a Mark done says that change's words, with no \"Bring the shoot back?\" chip (step 2's fix of review round 8, SE §2.10's Files section row; DCR Desktop 2's FilesSection pending_change): completionLine and filesView", async () => {
  const PF = await import("../site/js/map/photo-files.js");
  const WAIT = "A change of that shoot is already waiting for the office computer.";
  assert.equal(PF.CHANGE_SENT, WAIT, "the database's pending words, as every way back says them");
  assert.equal(PF.CHANGE_SENT, M.refusalText("pending"));
  // the three lines that ask for a Mark done (DCR Desktop 2's DONE_ASKS): the change's words; a done waiting keeps its own
  for (const code of ["not_done", "closed_files", "closed_old_pc"]) {
    const st = { completion: code, closed: "skipped", shoot_status: code === "not_done" ? "planned" : "skipped" };
    assert.deepEqual(PF.completionLine(st, { changeSent: true, removed: true }), { code: "change_sent", text: WAIT }, code);
    assert.equal(PF.completionLine(st, { doneSent: true }).code, "done_sent", code + ": a Mark done waiting");
    assert.equal(PF.completionLine(st, {}).code, code, code + ": nothing waiting");
  }
  // every other line is the shoot's files' own: a change waiting changes none of them
  for (const code of ["closed_plan", "done_waiting", "no_hand_in", "ready", "files_problem"]) {
    const st = { completion: code, closed: "skipped", marketing: {} };
    assert.deepEqual(PF.completionLine(st, { changeSent: true }), PF.completionLine(st, {}), code);
  }
  // filesView: no "Bring the shoot back?" chip (closed_files' help) and no bring-back while any change waits; the other
  // help chips stay
  const st = { mode: "on", completion: "closed_files", closed: "skipped", shoot_status: "skipped", help: ["closed_files", "problem"], can: {},
    root: { state: "found" }, folder: { drive_state: "found" }, uploads: [], files: { state: "confirmed", counted: 2, confirmed: 2 } };
  const v = (o) => PF.filesView(st, Object.assign({ today: "2026-11-12", now: Date.parse("2026-11-12T20:00:00Z") }, o));
  const bring = PF.WORDS.help.closed_files;
  assert.equal(bring, "Bring the shoot back?");
  const none = v({ removed: true });
  assert.ok(none.help.indexOf(bring) !== -1 && none.bringBack && none.completion.code === "closed_files", "nothing waiting: the chip, the line");
  const waits = v({ removed: true, changeSent: true });
  assert.deepEqual([waits.help.indexOf(bring), waits.help.indexOf(PF.WORDS.help.problem) !== -1, waits.bringBack, waits.completion],
    [-1, true, false, { code: "change_sent", text: WAIT }]);
  const doneSent = v({ removed: true, doneSent: true });
  assert.deepEqual([doneSent.help.indexOf(bring), doneSent.bringBack, doneSent.completion.code], [-1, false, "done_sent"], "a Mark done waiting, as before");
});

test("a removed shoot's Mark done… and Bring back sheets say the job alone under their title (step 2's fix of review round 6, SE §2.10's Bring back row, DCR Desktop 2's DoneSheet): never \"· now Fri Dec 4\" nor the job date it followed - also when a re-read draws the line again; an open shoot's sheet as before", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const label = planBy("A000T9").label;
  const reread = async () => {
    // the line made stale on purpose: only a draw from the new read puts it back (sheetReread's drawNow)
    $("mvNow").innerHTML = "stale";
    E.rows.photo_plans.find((p) => p.project_code === "A000T9").rev += 1;
    await page._test.load({ quiet: true });
    return text("mvNow");
  };
  // progress-1 follows Framing start, every file in OneDrive: open, its Mark done… sheet says its day now and the job date
  const p1 = shootBy("A000T9", "progress-1");
  page._test.openShoot(p1.id);
  await filesRead(p1.id);
  click('#shDScroll [data-act="done"]');
  assert.ok(text("mvNow").startsWith(label + " · now " + M.dayText(p1.plannedDate, S.today) + " · "), text("mvNow"));
  assert.match(text("mvNow"), /Framing start/);
  assert.match(await reread(), new RegExp(" · now .* · .*Framing start"), "an open shoot's line drawn again as before");
  page._test.closeSheet();
  // removed (its files handed in before): Mark done… brings it back done - its sheet names the job alone
  const row = rowOf(E, "A000T9", "progress-1");
  Object.assign(row, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row.rev + 1 });
  await page._test.load({ quiet: true });
  delete S.files[p1.id];                                        // (its files read again as its sheet opens)
  page._test.openShoot(p1.id);
  await filesRead(p1.id);
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), ["done"], "only Mark done…");
  click('#shDScroll [data-act="done"]');
  assert.equal(S.mv.type, "done");
  assert.equal(text("mvNow"), label, "the job alone");
  assert.ok(!/ · now |Framing start|still ahead/.test(text("shSheet")), text("shSheet"));
  assert.equal(await reread(), label, "drawn again after a re-read: the job alone");
  page._test.closeSheet();
  // progress-2 (a copy that stopped: no file counted) removed: Bring back… - its sheet the same, also after a re-read
  const row2 = rowOf(E, "A000T9", "progress-2");
  Object.assign(row2, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row2.rev + 1 });
  await page._test.load({ quiet: true });
  const p2 = shootBy("A000T9", "progress-2");
  delete S.files[p2.id];
  page._test.openShoot(p2.id);
  await filesRead(p2.id);
  click('#shDScroll [data-act="bring-back"]');
  assert.equal(S.mv.type, "bring_back");
  assert.equal(text("mvNow"), label, "the job alone");
  assert.equal(await reread(), label, "drawn again after a re-read: the job alone");
  page._test.closeSheet();
});

test("the question before a waiting change is cancelled keeps it on Enter (cleanup 2, review round 5; SE §2.10, DCR Desktop 2's safe_default): the site's own dialog with safe - Keep it has the focus, Enter on it keeps, Enter on Cancel the change cancels; without safe the dialog is as it was", async () => {
  page._test.reset();
  document.body.innerHTML = BODY;
  const host = () => document.getElementById("dcrModalHost");
  const press = (key) => document._dispatch(document.activeElement || document.body, { type: "keydown", key });
  const focused = async () => { await new Promise((r) => setTimeout(r, 40)); return document.activeElement; };
  const q = V.cancelConfirm("add");
  const ask = (o) => common2.confirm(q.text, Object.assign({ title: q.title, okText: q.ok, cancelText: q.keep }, o || {}));
  let p = ask({ safe: true });
  assert.deepEqual(host().querySelectorAll(".dcr-mo-ft button").map((b) => [b.getAttribute("id"), b.textContent]), [["dcrMoNo", "Keep it"], ["dcrMoYes", "Cancel the change"]]);
  assert.ok((await focused()) === document.getElementById("dcrMoNo"), "Keep it has the focus");
  press("Enter");
  assert.equal(await p, false, "Enter keeps the change");
  assert.ok(!host().classList.contains("open"), "closed");
  p = ask({ safe: true });
  await focused();
  document.getElementById("dcrMoYes").focus();
  press("Enter");
  assert.equal(await p, true, "Enter on Cancel the change cancels it");
  p = ask({ safe: true });
  await focused();
  press("Escape");
  assert.equal(await p, false, "Escape keeps it");
  p = ask({ safe: true });
  document.getElementById("dcrMoYes").click();
  assert.equal(await p, true, "a tap on Cancel the change");
  // every other question of the site: the focus on its OK, Enter answers it (unchanged)
  p = ask();
  assert.ok((await focused()) === document.getElementById("dcrMoYes"));
  press("Enter");
  assert.equal(await p, true);
});

test("a removed shoot whose only hand-in is a document (step 2's fix of review round 6): no files, as the database says - its sheet offers Bring back…, whose preview goes through, and no Mark done…", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const row = rowOf(E, "A000T9", "drone-check");
  const f = E.rows.photo_drive_folders.filter((x) => x.kind === "shoot" && x.shoot_id === row.id && !x.retired_at).sort((a, b) => b.id - a.id)[0];
  assert.ok(f && E.rows.photo_shoot_uploads.some((u) => u.folder_id === f.id && u.state === "sealed"), "a sealed hand-in");
  const docs = { counted: 1, confirmed: 1, waiting: 0, photos: 0, videos: 0, others: 1, media_confirmed: 0, bytes: 1000, bytes_confirmed: 1000 };
  Object.assign(f, docs, { seed: Object.assign({}, f.seed, docs) });
  Object.assign(row, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row.rev + 1 });
  await page._test.load({ quiet: true });
  const dc = shootBy("A000T9", "drone-check");
  page._test.openShoot(dc.id);
  await filesRead(dc.id);
  assert.deepEqual([S.files[dc.id].st.completion, M.filesFacts(S.files[dc.id].st).media], [null, 0], "its status: no files");
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), ["bring-back"]);
  click('#shDScroll [data-act="bring-back"]');
  await ready();
  assert.equal(S.mv.words.ok, true, previewText());
  assert.match(previewText(), /^“Drone airspace check” comes back on /);
  assert.equal($("mvApply").disabled, false);
  page._test.closeSheet();
});

test("the shoot page cleans this device's attempts before its gates (step 2's fix of review round 6): someone who may not read the schedule, or whose access read failed, leaves no entry of step 1's shape with typed words and no day-old one - a live attempt stays", { skip }, async () => {
  const E = await engine();
  const KEY = repo.ATTEMPTS_KEY;
  const now = Date.now();
  const live = { fp: "0123456789abcdef0123456789ab", key: "p2abcdefabcdef-cccccccccc", at: now - 3600000 };
  const m = new Map();
  const fill = () => m.set(KEY, JSON.stringify([
    // step 1's shape (the live phones at dafff28): the fingerprint's text, the reason typed in the Move sheet with it
    { fp: JSON.stringify(["7", "move_one", { reason: "Typed words of a move", shoot: "s1", to: "2026-12-01" }, 3]), key: "p2abcdefabcdef-aaaaaaaaaa", at: now - 3600000 },
    { fp: "fedcba9876543210fedcba987654", key: "p2abcdefabcdef-bbbbbbbbbb", at: now - 3 * 24 * 3600000 },
    live]));
  const p = await person("lead");
  const me = { id: p.id, name: p.name, role: p.role, active: true };
  const base = clientAs(E, p.id);
  for (const [name, client] of [["not on the photo team", base],
    ["the access read failed", Object.assign({}, base, { rpc: (n, a) => (n === "photo_my_access" ? Promise.resolve({ data: null, error: { message: "Failed to fetch" }, status: 0 }) : base.rpc(n, a)) })]]) {
    page._test.reset();
    document.body.innerHTML = BODY;
    fill();
    repo.useKeyStore({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } });
    useClient(client);
    let reads = 0;
    const before = client.from;
    client.from = (t) => { if (t === "photo_plans") reads += 1; return before.call(client, t); };
    await page.init(me, { search: "", watch: false });
    assert.ok(!(S.access && S.access.canRead), name + ": the schedule is not read");
    assert.equal(reads, 0, name + ": no read of the schedule");
    assert.deepEqual(JSON.parse(m.get(KEY)), [live], name + ": only the live attempt is left");
    assert.equal(m.get(KEY).indexOf("Typed words"), -1, name);
  }
  repo.useKeyStore(null);
});

test("the question before a waiting change is cancelled keeps it on Enter whatever has the focus but Cancel the change (step 2's fix of review round 6, SE §2.10, DCR Desktop 2's safe_default): after a tap or a click on its words (the page's body), on the page behind it, or after Tab past its last button; Tab and Shift+Tab go round its buttons; Enter on Cancel the change cancels; without safe, as before", async () => {
  page._test.reset();
  document.body.innerHTML = BODY;
  const host = () => document.getElementById("dcrModalHost");
  const press = (key, o) => { const ev = Object.assign({ type: "keydown", key }, o || {}); document._dispatch(document.activeElement || document.body, ev); return ev; };
  const settle = () => new Promise((r) => setTimeout(r, 40));
  const q = V.cancelConfirm("remove");
  const ask = (o) => common2.confirm(q.text, Object.assign({ title: q.title, okText: q.ok, cancelText: q.keep }, o || {}));
  const keep = () => document.getElementById("dcrMoNo");
  const yes = () => document.getElementById("dcrMoYes");
  const behind = document.createElement("button");            // a control of the page behind the dialog
  behind.setAttribute("type", "button");
  document.body.appendChild(behind);
  // a tap or a click on the question's words: the focus on the page's body
  let p = ask({ safe: true });
  await settle();
  assert.ok(document.activeElement === keep(), "Keep it has the focus");
  document.activeElement.blur();
  assert.ok(document.activeElement === document.body);
  press("Enter");
  assert.equal(await p, false, "Enter on the body keeps the change");
  assert.ok(!host().classList.contains("open"), "closed");
  // the page behind it
  p = ask({ safe: true });
  await settle();
  behind.focus();
  const ev = press("Enter");
  assert.equal(await p, false, "Enter on the page behind keeps the change");
  assert.equal(ev.defaultPrevented, true, "and presses nothing there");
  // Tab and Shift+Tab go round the two buttons; from outside the card, the first
  p = ask({ safe: true });
  await settle();
  const round = [];
  for (const shift of [false, false, true, true]) { assert.equal(press("Tab", { shiftKey: shift }).defaultPrevented, true); round.push(document.activeElement.getAttribute("id")); }
  assert.deepEqual(round, ["dcrMoYes", "dcrMoNo", "dcrMoYes", "dcrMoNo"], "Tab past the last button: back on Keep it, never the page behind");
  behind.focus();
  press("Tab");
  assert.ok(document.activeElement === keep(), "from the page behind: back in the question");
  press("Enter");
  assert.equal(await p, false, "Enter on Keep it keeps it");
  // Enter on Cancel the change cancels it; its third button (the site's modal) answers alt only while it has the focus
  p = ask({ safe: true });
  await settle();
  yes().focus();
  press("Enter");
  assert.equal(await p, true, "Enter on Cancel the change cancels it");
  p = common2.modal({ title: q.title, message: q.text, okText: q.ok, cancelText: q.keep, altText: "Other", safe: true });
  await settle();
  document.getElementById("dcrMoAlt").focus();
  press("Enter");
  assert.equal(await p, "alt");
  p = common2.modal({ title: q.title, message: q.text, okText: q.ok, cancelText: q.keep, altText: "Other", safe: true });
  await settle();
  document.activeElement.blur();
  press("Enter");
  assert.equal(await p, null, "the body: kept");
  // every other question of the site: Enter answers it wherever the focus is, and Tab is the browser's (as before)
  p = ask();
  await settle();
  document.activeElement.blur();
  press("Enter");
  assert.equal(await p, true);
  p = ask();
  await settle();
  assert.equal(press("Tab").defaultPrevented, false, "Tab not taken");
  press("Escape");
  assert.equal(await p, false);
  document.body.removeChild(behind);
});

test("a shoot's Remove… and Bring back… wait for the first answer of its files read (cleanup 2, review round 5): before it nothing is known of its files - a removed shoot whose files are in OneDrive never shows a Bring back… the database refuses (then Mark done…), an open one with files no Remove…; a read that failed leaves them to the sheet's preview", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const base = clientAs(E, (await person("field")).id);
  const held = [];
  let hold = true, fail = false;
  useClient(Object.assign({}, base, { rpc: (name, args) => {
    if (name !== "photo_drive_status" || !hold) return base.rpc(name, args);
    return new Promise((r) => held.push(() => r(fail ? { data: null, error: { message: "Failed to fetch" }, status: 0 } : base.rpc(name, args))));
  } }));
  const letGo = async () => { while (held.length) held.shift()(); await tick(); await tick(); };
  // the seed's drone-check (11 photos and a video in OneDrive) removed; progress-1 open, its folder with files too
  const row = rowOf(E, "A000T9", "drone-check");
  Object.assign(row, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row.rev + 1 });
  await page._test.load({ quiet: true });
  const dc = shootBy("A000T9", "drone-check");
  page._test.openShoot(dc.id);
  await tick();
  assert.equal(S.files[dc.id].st, undefined, "its files read is on its way");
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), [], "no Bring back… before its files are known");
  assert.ok(!document.querySelector("#shDScroll .sh-ro"), "no note");
  await letGo();
  await until(() => S.files[dc.id].st, 4000, "its files read");
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), ["done"], "its files in OneDrive: Mark done…, never Bring back…");
  // an open shoot with files handed in: Move… at once, Remove… only once the read says there are none - here it never comes
  const p1 = shootBy("A000T9", "progress-1");
  page._test.openShoot(p1.id);
  await tick();
  assert.ok(acts().indexOf("move") !== -1 && acts().indexOf("remove") === -1, JSON.stringify(acts()));
  await letGo();
  await until(() => S.files[p1.id].st !== undefined, 4000, "its files read");
  assert.ok(M.filesFacts(S.files[p1.id].st).media > 0, "the seed: its files handed in");
  assert.deepEqual([acts().indexOf("move") !== -1, acts().indexOf("remove")], [true, -1], "Move… stays, Remove… never came");
  assert.equal(document.querySelector("#shDScroll .sh-ro").textContent, "Remove from the schedule… is off: it has files handed in - mark it done instead.");
  // an open shoot without files (A000T8's added-1, open on its own day): Remove… once its read answers
  const a1 = shootBy("A000T8", "added-1");
  assert.ok(isOpenRow(a1), "the seed: open");
  page._test.openShoot(a1.id);
  await tick();
  assert.deepEqual([acts().indexOf("move") !== -1, acts().indexOf("remove")], [true, -1], "not before its read");
  await letGo();
  await until(() => S.files[a1.id].st !== undefined, 4000, "its files read");
  assert.deepEqual(M.filesFacts(S.files[a1.id].st), { completion: null, sending: false, media: 0 }, "the seed: no files");
  assert.ok(acts().indexOf("remove") !== -1, "its read says no files: Remove… " + JSON.stringify(acts()));
  // a read that failed: nothing more is known - Remove… is offered, the sheet's preview is the database's check
  delete S.files[a1.id];
  fail = true;
  page._test.openShoot(a1.id);
  await tick();
  assert.equal(acts().indexOf("remove"), -1);
  await letGo();
  await until(() => S.files[a1.id] && S.files[a1.id].err, 4000, "the read failed");
  assert.equal(S.files[a1.id].st, undefined);
  assert.ok(acts().indexOf("remove") !== -1, "a failed read: offered " + JSON.stringify(acts()));
  hold = false;
  fail = false;
});

test("a removed shoot with a change of it waiting (step 2's fix of review round 7, SE §2.10's Mark done… and Move… rows): its sheet offers no way back - no Bring back…, Move…, Mark done… nor Remove…, and no note - whatever its files read says (none, on their way, its folder gone, a files problem, in OneDrive); its box names the change, with Cancel this change", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const dc = shootBy("A000T8", "drone-check");                  // the seed's removed shoot, no files
  page._test.openShoot(dc.id);
  await filesRead(dc.id);
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), ["bring-back"], "no change waiting: Bring back…");
  click('#shDScroll [data-act="bring-back"]');
  await ready();
  const before = E.rows.photo_changes.length;
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  assert.equal(E.rows.photo_changes[before].kind, "bring_back", "the bring back waits for the office computer");
  await until(() => !S.mv, 4000, "the sheet closed");
  const ways = () => acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1);
  const box = () => document.querySelector("#shDScroll .sh-box");
  const look = (what) => {
    assert.deepEqual(ways(), [], what + ": no way back while the change waits");
    assert.ok(!document.querySelector("#shDScroll .sh-ro"), what + ": no note");
    assert.ok(box() && /Bring back/.test(box().textContent), what + ": its box names the change");
    assert.ok(box().querySelector('[data-act="cancel-change"]'), what + ": Cancel this change");
    // the page's own answer is the shared rule: every way back says the change's words
    const act = M.shootActions(S.shoots.find((s) => s.id === dc.id), S.plans.find((p) => p.id === dc.planId), S.access,
      Object.assign({ pending: M.pendingTarget(S.changes, dc), files: S.files[dc.id].st, pc: S.pc }, M.filesFacts(S.files[dc.id].st)));
    const WAIT = "A change of that shoot is already waiting for the office computer.";
    assert.deepEqual([act.done.why, act.move.why, act.bringBack.why], [WAIT, WAIT, WAIT], what + ": the change's words");
  };
  look("no files");
  // its files read answering otherwise (the photographer's PC handing in after the bring back was asked): the real
  // answer with its files, its folder or the root changed
  const base = clientAs(E, (await person("field")).id);
  let shape = null;
  useClient(Object.assign({}, base, { rpc: async (name, args) => {
    const r = await base.rpc(name, args);
    if (name !== "photo_drive_status" || !shape || !r || !r.data) return r;
    return Object.assign({}, r, { data: shape(JSON.parse(JSON.stringify(r.data))) });
  } }));
  const f = (o) => Object.assign({ state: "confirmed", counted: 2, confirmed: 2, waiting: 0, photos: 2, videos: 0, others: 0, problem: 0 }, o);
  const cases = [
    ["its files on their way", (d) => Object.assign(d, { completion: null, uploads: [{ id: 1, state: "sealed" }], files: f({ state: "waiting", confirmed: 0, waiting: 2, photos: 0 }) })],
    ["its folder moved out", (d) => Object.assign(d, { completion: null, uploads: [{ id: 1, state: "sealed" }], files: f({}), folder: Object.assign({}, d.folder, { drive_state: "missing" }) })],
    ["its files with a problem", (d) => Object.assign(d, { completion: null, uploads: [{ id: 1, state: "sealed" }], files: f({ state: "problem", problem: 1 }) })],
    ["its files in OneDrive", (d) => Object.assign(d, { completion: "closed_files", uploads: [{ id: 1, state: "sealed" }], files: f({}) })],
  ];
  for (const [what, fn] of cases) {
    shape = fn;
    delete S.files[dc.id];
    page._test.openShoot(dc.id);
    await filesRead(dc.id);
    assert.ok(M.filesFacts(S.files[dc.id].st).media > 0, what + ": its files handed in");
    look(what);
  }
  // the change applied: the shoot is open again, its way forward back (its files in OneDrive: Mark done…)
  shape = null;
  await officeRuns(E);
  delete S.files[dc.id];
  page._test.openShoot(dc.id);
  await filesRead(dc.id);
  assert.ok(M.isOpen(S.shoots.find((s) => s.id === dc.id)), "brought back");
  assert.ok(!document.querySelector('#shDScroll [data-act="cancel-change"]'), "nothing waits");
  assert.ok(ways().indexOf("move") !== -1, "open again: Move… " + JSON.stringify(ways()));
});

test("the Mark done sheet of a removed shoot whose files are in, a change of it sent meanwhile by someone else (step 2's fix of review round 7, SE §2.10): its Mark done says the change's words - the database refuses a done \"pending\" before it reads the files -, and the read after shows no way back while it waits", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const row = rowOf(E, "A000T9", "drone-check");               // the seed's: every file in OneDrive
  Object.assign(row, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row.rev + 1 });
  const plan = E.rows.photo_plans.find((p) => p.id === row.plan_id);
  plan.rev = Math.max(plan.rev, row.rev);                       // (mirrored again: the plan's rev and the shoot's)
  await page._test.load({ quiet: true });
  const dc = shootBy("A000T9", "drone-check");
  page._test.openShoot(dc.id);
  await filesRead(dc.id);
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), ["done"], "its files in: Mark done… alone");
  click('#shDScroll [data-act="done"]');
  assert.equal(S.mv.type, "done");
  // the office's own Mark done of it, sent from another screen while this sheet is open
  const admin = await person("admin");
  const sent = await clientAs(E, admin.id).rpc("photo_change_request", { p_plan: plan.id, p_kind: "done", p_args: { shoot: "drone-check", note: "" },
    p_base_rev: plan.rev, p_client_key: "round7-office-done-1" });
  assert.ok(sent && !sent.error, "the office's done waits: " + JSON.stringify(sent && sent.error));
  const before = E.rows.photo_changes.length;
  click("#mvApply");
  await until(() => S.mv && !S.mv.busy && S.mv.msg, 4000, "the answer");
  assert.equal(E.rows.photo_changes.length, before, "nothing sent");
  assert.equal(S.mv.msg, "A change of that shoot is already waiting for the office computer.", "the change's words, never its files'");
  page._test.closeSheet();
  await page._test.load({ quiet: true });
  assert.deepEqual(acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1), [], "no way back while it waits");
  assert.ok(!document.querySelector("#shDScroll .sh-ro"), "no note");
  // (the completion line says the done sent, never "mark it done" again: completion.done_sent, as DCR Desktop 2's)
  assert.doesNotMatch(text("shDScroll"), /mark it done to bring it back/);
  const act = M.shootActions(S.shoots.find((s) => s.id === dc.id), S.plans.find((p) => p.id === dc.planId), S.access,
    Object.assign({ pending: M.pendingTarget(S.changes, dc), files: S.files[dc.id].st, pc: S.pc }, M.filesFacts(S.files[dc.id].st)));
  assert.deepEqual([act.done.why, act.move.why, act.bringBack.why], Array(3).fill("A change of that shoot is already waiting for the office computer."));
});

test("the phone's Files section while a change of the shoot waits (step 2's fix of review round 8, SE §2.10's Files section row; round 7's fix incomplete): a removed shoot whose files are in while a Bring back of it waits says the change's words where it asked for a Mark done - never \"mark it done to bring it back\" - with no \"Bring the shoot back?\" chip; the change cancelled, the line, the chip and Mark done… are back; an open shoot with its files in while a move of it waits, the same", { skip }, async () => {
  const WAIT = "A change of that shoot is already waiting for the office computer.";
  const E = await engine();
  await open(E, "field");
  // the order of events of the finding: the Bring back is asked before the files are handed in
  const dc = shootBy("A000T8", "drone-check");                  // the seed's removed shoot, no files
  page._test.openShoot(dc.id);
  await filesRead(dc.id);
  click('#shDScroll [data-act="bring-back"]');
  await ready();
  const before = E.rows.photo_changes.length;
  click("#mvApply");
  await until(() => toasts.some((t) => /^Sent - /.test(t[0])), 4000, "sent");
  assert.equal(E.rows.photo_changes[before].kind, "bring_back", "the bring back waits for the office computer");
  await until(() => !S.mv, 4000, "the sheet closed");
  // then its files handed in and in OneDrive: the database's answer - completion closed_files, and app.photo_help_now's
  // "Bring the shoot back?" (closed_files) for a skipped shoot whose files are confirmed
  const base = clientAs(E, (await person("field")).id);
  let shape = null;
  useClient(Object.assign({}, base, { rpc: async (name, args) => {
    const r = await base.rpc(name, args);
    if (name !== "photo_drive_status" || !shape || !r || !r.data) return r;
    return Object.assign({}, r, { data: shape(JSON.parse(JSON.stringify(r.data))) });
  } }));
  shape = (d) => Object.assign(d, { completion: "closed_files", help: ["closed_files"], uploads: [{ id: 1, state: "sealed" }],
    files: Object.assign({}, d.files, { state: "confirmed", counted: 12, confirmed: 12, waiting: 0, photos: 11, videos: 1, others: 0, problem: 0 }) });
  const reread = async (id) => { delete S.files[id]; page._test.openShoot(id); await filesRead(id); };
  const sec = () => document.querySelector("#shDScroll .sh-files");
  const line = () => { const n = sec().querySelector(".sh-fdone"); return n ? [n.getAttribute("data-completion"), n.textContent] : null; };
  const helps = () => sec().querySelectorAll(".sh-fhelp .sh-chip").map((n) => n.textContent);
  const ways = () => acts().filter((a) => ["bring-back", "move", "remove", "done"].indexOf(a) !== -1);
  await reread(dc.id);
  assert.ok(M.filesFacts(S.files[dc.id].st).media > 0 && S.files[dc.id].st.completion === "closed_files", "its files in OneDrive");
  assert.deepEqual([line(), helps(), ways()], [["change_sent", WAIT], [], []], "the change's words, no chip, no way back");
  assert.doesNotMatch(text("shDScroll"), /mark it done/, "never \"mark it done to bring it back\" beside a hidden Mark done…");
  assert.ok(document.querySelector('#shDScroll .sh-box [data-act="cancel-change"]'), "the change's box, with Cancel this change");
  // the change cancelled: the line asks again, its chip and Mark done… back
  click('#shDScroll .sh-box [data-act="cancel-change"]');
  await until(() => E.rows.photo_changes[before].status === "cancelled", 4000, "cancelled");
  await page._test.load({ quiet: true });
  await reread(dc.id);
  assert.deepEqual([line(), helps(), ways()], [["closed_files", "This shoot was marked removed, but its files are in OneDrive - mark it done to bring it back and send it to marketing."],
    ["Bring the shoot back?"], ["done"]], "nothing waits: the line, the chip and Mark done…");
  // an open shoot whose files are in OneDrive (the seed's): "mark the shoot done" - and while a move of it waits (asked by
  // the office from another screen), the change's words, no Mark done…; cancelled, back
  shape = null;
  const op = shootBy("A000T9", "drone-check");
  await reread(op.id);
  assert.deepEqual([line(), ways().indexOf("done") !== -1], [["not_done", "The files are in OneDrive - mark the shoot done to send it to marketing."], true], "nothing waits");
  const plan = E.rows.photo_plans.find((p) => p.id === op.planId);
  const admin = await person("admin");
  const later = addDays(op.plannedDate, 2);
  const sent = await clientAs(E, admin.id).rpc("photo_change_request", { p_plan: plan.id, p_kind: "move_one", p_args: { shoot: "drone-check", to: later },
    p_base_rev: plan.rev, p_client_key: "round8-office-move-1" });
  assert.ok(sent && !sent.error, "the office's move waits: " + JSON.stringify(sent && sent.error));
  await page._test.load({ quiet: true });
  await reread(op.id);
  assert.ok(M.pendingTarget(S.changes, S.shoots.find((s) => s.id === op.id)), "a move of it waits");
  assert.deepEqual([line(), ways().indexOf("done")], [["change_sent", WAIT], -1], "a move waiting");
  const mv = E.rows.photo_changes[E.rows.photo_changes.length - 1];
  assert.equal(mv.kind, "move_one");
  const cancelled = await clientAs(E, admin.id).rpc("photo_change_cancel", { p_id: mv.id });
  assert.ok(cancelled && !cancelled.error, "cancelled: " + JSON.stringify(cancelled && cancelled.error));
  await page._test.load({ quiet: true });
  await reread(op.id);
  assert.deepEqual([line(), ways().indexOf("done") !== -1], [["not_done", "The files are in OneDrive - mark the shoot done to send it to marketing."], true], "nothing waits again");
});

test("the Mark done… sheet's last line by the shoot's task (step 2's fix of review round 9, SE §2.10's Mark done… sheet row; the case file's done_sheet): an open shoot with its task on My Tasks \"…closes its task on My Tasks\", one with no task yet never names a task; a removed shoot never told \"…sends its files to marketing.\" alone, one that was told \"…Its task on My Tasks stays closed.\"", { skip }, async () => {
  const E = await engine();
  await open(E, "field");
  const line = () => {
    const ps = document.querySelectorAll("#shSheet p.mv-now").map((n) => n.textContent);
    return ps.find((t) => /marks (it|the removed shoot) done/.test(t)) || null;
  };
  const doneSheet = async (code, key) => {
    const s = shootBy(code, key);
    delete S.files[s.id];
    page._test.openShoot(s.id);
    await filesRead(s.id);
    assert.ok(acts().indexOf("done") !== -1, key + ": Mark done… offered " + JSON.stringify(acts()));
    click('#shDScroll [data-act="done"]');
    assert.equal(S.mv && S.mv.type, "done");
    const l = line();
    page._test.closeSheet();
    return [s.taskId || null, l];
  };
  // the seed's Delivery day: announced, its task on My Tasks
  const [t1, l1] = await doneSheet("A000T9", "delivery");
  assert.ok(t1, "the delivery has its task");
  assert.equal(l1, V.DONE_SHEET_TEXT);
  // the seed's Drone airspace check on A000T9: planned, its heads-up not gone - no task
  const [t2, l2] = await doneSheet("A000T9", "drone-check");
  assert.equal(t2, null, "no task yet");
  assert.equal(l2, "The office computer marks it done. A shoot marked done is not undone here.");
  // removed before its heads-up went, its files in OneDrive: Mark done… brings it back done - no task to speak of
  const row = rowOf(E, "A000T9", "drone-check");
  Object.assign(row, { status: "skipped", done_source: "removed", done_note: "Removed by Jordan", done_at: new Date().toISOString(), rev: row.rev + 1 });
  await page._test.load({ quiet: true });
  const [t3, l3] = await doneSheet("A000T9", "drone-check");
  assert.equal(t3, null);
  assert.equal(l3, "This marks the removed shoot done and sends its files to marketing.");
  // one that was told (its task on My Tasks, closed by the remove): its task stays closed
  Object.assign(row, { announced_for: row.planned_date, task_id: 9150, rev: row.rev + 1 });
  await page._test.load({ quiet: true });
  const [t4, l4] = await doneSheet("A000T9", "drone-check");
  assert.equal(t4, 9150);
  assert.equal(l4, "This marks the removed shoot done and sends its files to marketing. Its task on My Tasks stays closed.");
});
