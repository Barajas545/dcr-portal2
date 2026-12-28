// The project page's header at work (DCR Desktop 2 docs/PORTAL-PARITY.md §2.1 H5-H7, §5.4, §6.2, §6.4, §6.5): a status change
// on a weak line - the wait is said, a lost answer is looked up, Undo is there all the same - and the project's own words in
// the links, without an amount for who sees no prices. Over the demo database; made-up words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, database, signIn, weak, door, place, $, $$, until, sleep, modal, clock, PID } from "./pp1-page-kit.mjs";
const opts = { skip: !available };
globalThis.window.getSelection = () => "";
const head = available ? await import("../site/js/pages/project-head.js") : null;
const projects = available ? await import("../site/js/repo/projects.js") : null;
const SLOW = /still waiting for an answer/;

async function start(key, cols) {
  const e = await database(), row = e.rows.projects.find((p) => p.id === PID);
  Object.assign(row, { status: "sent", client_phone: "555 010 0199", client_email: "sam@example.com" }, cols);
  const s = await signIn(e, key);
  place().innerHTML = "<div><div id=\"pjThumb\"></div></div><input type=\"file\" id=\"pjThumbIn\">" + ["pjThumbEdit", "pjThumbDel", "pjMore", "pjPhoto", "pjHere"].map((i) => "<button id=\"" + i + "\"></button>").join("") +
    ["pjCall", "pjWay", "pjOldPortal", "pjPm"].map((i) => "<a id=\"" + i + "\"></a>").join("") +
    ["pjName", "pjTitle", "pjSub", "pjStatus", "pjStatusNote", "pjClient", "pjTags"].map((i) => "<div id=\"" + i + "\"></div>").join("");
  $("#pjStatus").style.setProperty = () => {};
  Object.assign(s.ctx, { canWrite: true, canFiles: true, setProject: (p) => { s.ctx.project = p; head.renderHead(); }, notice: () => {} });
  head.wireHead(s.ctx, { poke: (w) => s.calls.push("poke " + w), refresh() {}, keys() {}, newProject() {}, photo() {} });
  s.ctx.setProject(await projects.getProject(PID));
  const toasts = () => document.querySelectorAll(".dcr2-toast").filter((n) => !n.classList.contains("out"));
  return { e, get row() { return e.rows.projects.find((p) => p.id === PID); }, s, pick: (v) => { const n = $("#pjStatusSel"); n.value = v; document._dispatch(n, { type: "change" }); }, toasts,
    says: () => toasts().map((n) => n.textContent).join(" | "), undo: () => toasts().map((n) => n.querySelector("button")).filter(Boolean).pop() };
}

test("a status change whose answer is lost: looked up, said as every other change, and Undo takes it back", opts, async () => {
  const t = await start("manager");
  weak.on = (what, how) => (what === "projects" && how !== "select" ? "lost" : undefined);
  t.pick("approved");
  await until(() => /Status changed to Approved/.test(t.says()));
  weak.on = null;
  assert.equal(t.row.status, "approved");
  assert.equal($("#pjStatusSel").value, "approved");
  assert.ok(!$("#pjStatusSel").disabled);
  t.undo().click();
  await until(() => t.row.status === "sent");
  await until(() => $("#pjStatusSel").value === "sent" && !$("#pjStatusSel").disabled);
});

test("… and the look goes unanswered too: said, nothing claimed; picked again it is this person's own change, not somebody else's", opts, async () => {
  const t = await start("manager");
  weak.on = (what, how) => (what === "projects" ? (how === "select" ? "down" : "lost") : undefined);
  t.pick("approved");
  await until(() => /No answer came. The status may have been changed already/.test(t.says()));
  assert.ok(!$("#pjStatusSel").disabled);
  weak.on = null;
  t.pick("approved");
  await until(() => /Status changed to Approved/.test(t.says()));
  assert.doesNotMatch(t.says(), /someone else/);
  assert.ok(t.undo(), "with its Undo");
  assert.equal(modal(), null);
});

test("… and nothing ever says how the look ended: given up after its time, said the same way, and the status can be picked again", opts, async () => {
  const t = await start("manager"), { LOOK_MS } = await import("../site/js/map/sent-words.js");
  clock.short = (ms) => (ms === LOOK_MS ? 60 : undefined);
  weak.on = (what, how) => (what === "projects" ? (how === "select" ? "silent" : "lost") : undefined);
  t.pick("approved");
  await until(() => /No answer came. The status may have been changed already/.test(t.says()));
  assert.ok(!$("#pjStatusSel").disabled);
  clock.short = weak.on = null;
});

test("… it never went in: said, with the status as it is", opts, async () => {
  const t = await start("manager");
  weak.on = (what, how) => (what === "projects" && how !== "select" ? "down" : undefined);
  t.pick("approved");
  await until(() => /nothing was changed: the status is Sent/i.test(t.says()));
  assert.equal(t.row.status, "sent");
  assert.equal($("#pjStatusSel").value, "sent");
});

test("a slow answer is said after 2.5 seconds; it goes with the answer", opts, async () => {
  const t = await start("manager"), late = door();
  weak.on = (what, how) => (what === "projects" && how !== "select" ? late : undefined);
  t.pick("approved");
  await sleep(300);
  assert.equal(t.says().match(SLOW), null);
  await until(() => SLOW.test(t.says()), 4000);
  assert.match(t.says(), /Changing the status to Approved/);
  late.open();
  await until(() => /Status changed to Approved/.test(t.says()));
  assert.doesNotMatch(t.says(), SLOW);
});

test("somebody else picked the same status first: it says someone else did", opts, async () => {
  const t = await start("manager"), other = t.e.rows.profiles.find((p) => p.role === "admin").id;
  t.e.update({ uid: other }, "projects", { status: "approved" }, { filters: [{ col: "id", op: "eq", val: PID }] });
  t.pick("approved");
  await until(() => /already Approved — someone else changed it/.test(t.says()));
});

test("words beside the client's one number: it can still be called and texted; what is no number stands there as it was written", opts, async () => {
  const head = async (phone) => {
    await start("lead", { client_phone: phone });
    const call = $("#pjCall"), links = $$("#pjClient a").map((n) => n.getAttribute("href")).filter((h) => !/^mailto/.test(h));
    return [call.hidden ? "" : call.getAttribute("href"), links, $("#pjClient").textContent.includes(phone)];
  };
  assert.deepEqual(await head("(805) 555-0142 cell"), ["tel:+18055550142", ["tel:+18055550142", "sms:+18055550142"], true]);
  assert.deepEqual(await head("1-805-555-0142 (Sam)"), ["tel:+18055550142", ["tel:+18055550142", "sms:+18055550142"], true]);
  assert.deepEqual(await head("555 012 0142 fax only"), ["tel:+15550120142", ["tel:+15550120142"], true], "no text to a fax");
  assert.deepEqual(await head("ask the office"), ["", [], true]);
  assert.deepEqual(await head("<b>805</b>"), ["", [], true], "as text, never as markup");
});

test("an amount beside the state, the ZIP, the number or the mail: in no link for who sees no prices", opts, async () => {
  const cols = { state: "CA $7,501.01", zip: "93000 $7,502.01", client_phone: "555 010 0199, owes $7,503,555.01", client_email: "sam@example.com, $7,504.01" };
  const all = () => { const h = $("#here").innerHTML; return h + decodeURIComponent(h.replace(/%(?![0-9a-f]{2})/gi, "%25")); };
  const t = await start("manager", cols);
  assert.doesNotMatch(all(), /7,?50\d|7503555/);
  assert.match(all(), /tel:\+15550100199/);
  const mail = await import("../site/js/pages/project-mailing.js"), host = place();
  mail.render(t.s.ctx, host);
  assert.doesNotMatch(all(), /7,?50\d|7503555/);
  assert.match(all(), /sam@example\.com/);
  await start("admin", cols);
  assert.match(all(), /7,501/);
});
