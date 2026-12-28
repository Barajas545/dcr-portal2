// The project page's header, keys and side sections (DCR Desktop 2 docs/PORTAL-PARITY.md §2.1, §3.2, §4.0): the client's
// numbers read as Desktop 2 reads them (tests/vectors/phone_cases.json: its own file, byte for byte), the full name and
// Google Maps, one fixed set of keys that takes nothing from the browser, what is remembered about a section, and the
// rules the modules keep (names in; no history of their own, no amount, nothing drawn as markup). Made-up data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { formatPhone, formatPartial, dialNumbers, textNumbers, telHref, smsHref, callHref } from "../site/js/map/phone.js";
import { toDbPatch, sameValue, newProjectFields } from "../site/js/map/projects.js";
import { toLeadRow, changedFields } from "../site/js/map/leads.js";
import { estimateFields } from "../site/js/map/sales.js";
import { employeeRow, updateMyContact } from "../site/js/repo/employees.js";
import { updateReach } from "../site/js/repo/contacts.js";
import { useClient } from "../site/js/repo/_db.js";
import { render as renderMail } from "../site/js/pages/project-mailing.js";
import { dashJoin, fullName, mapsQuery, mapsUrl, directionsUrl, mailAddresses } from "../site/js/map/project-links.js";
import { makeKeys, isTyping, keyList, onMac, NEXT_MS, SIDE_KEYS } from "../site/js/map/keys.js";
import { tabRow, sideRow, SIDE_SECTIONS } from "../site/js/map/project-tabs.js";
import { readPrefs } from "../site/js/pages/side-panel.js";
import { pictureFiles } from "../site/js/picture-files.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(HERE, "..", "site");
const D2 = path.resolve(process.env.DCR_DESKTOP2_DIR || path.join(HERE, "..", "..", "DCR Desktop 2"));
const read = (f) => readFileSync(path.join(SITE, f), "utf8");
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/[^\n]*/g, "$1");

/* ── the client's numbers ──────────────────────────────────────────── */
const VECTORS = path.join(HERE, "vectors", "phone_cases.json");
const CASES = JSON.parse(readFileSync(VECTORS, "utf8"));
const THEIRS = path.join(D2, "tools", "pglite_check", "phone_cases.json");

test("the phone rule is Desktop 2's: every case of its own file, and formatted again it stays the same", () => {
  assert.ok(CASES.cases.length > 100 && CASES.again.length > 2 && CASES.dial.length > 5 && CASES.typing.length > 5);
  for (const c of CASES.cases.concat(CASES.again.map((x) => ({ in: x.in, out: x.app })))) {
    assert.equal(formatPhone(c.in), c.out, JSON.stringify(c.in));
    if (c.out !== null) assert.equal(formatPhone(c.out), c.out, "again: " + JSON.stringify(c.out));
  }
  // what the database makes of the words typed, at its own next save, is what is sent from here
  for (const c of CASES.again) assert.deepEqual([formatPhone(c.database), c.database_again], [c.app, c.app], JSON.stringify(c.in));
  for (const c of CASES.dial) assert.deepEqual(dialNumbers(c.in).map((n) => [n.shown, n.dial]), c.dial, JSON.stringify(c.in));
  for (const c of CASES.typing) assert.equal(formatPartial(c.typed), c.shown, JSON.stringify(c.typed));
});

test("the file of cases is Desktop 2's, byte for byte", { skip: !existsSync(THEIRS) && "DCR Desktop 2 is not on this PC (DCR_DESKTOP2_DIR)" }, () => {
  assert.ok(readFileSync(VECTORS).equals(readFileSync(THEIRS)));
});

test("several numbers in one box are each offered; a fax or an extension is no number for a text", () => {
  const two = "(805) 555-0142 / 805-555-0177";
  assert.deepEqual(dialNumbers(two).map((n) => n.shown), ["(805) 555-0142", "(805) 555-0177"]);
  assert.equal(textNumbers(two).length, 2);
  assert.equal(dialNumbers("805-555-0142 x12").length, 1);
  assert.equal(textNumbers("805-555-0142 x12").length, 0);
  for (const none of ["", null, undefined, "ask Sam", "555"]) assert.deepEqual([dialNumbers(none), textNumbers(none)], [[], []]);
  for (const n of dialNumbers(two)) {
    assert.match(telHref(n.dial), /^tel:\+?[\d;=a-z]+$/i);
    assert.match(smsHref(n.dial), /^sms:\+?\d+$/);
  }
  assert.ok(!/[ "'<>()]/.test(telHref(dialNumbers("805-555-0142 x12")[0].dial)), "nothing in a link but the number");
});

test("every form sends a phone in its last form: the database's one round of the rule then changes nothing", async () => {
  for (const c of CASES.again.concat([{ in: "805-555-0142", app: "(805) 555-0142" }, { in: "ask Sam", app: "ask Sam" }, { in: "  ", app: null }])) {
    // (a box of one line holds no line break: the map of a one-line field makes a space of it first)
    const line = c.in.replace(/\s+/g, " "), one = formatPhone(line);
    assert.equal(toDbPatch({ projectPhoneNumber: c.in }).row.client_phone, c.app);
    assert.equal(newProjectFields({ name: "Test shed", client_phone: c.in }).fields.client_phone || null, one);
    assert.equal(toLeadRow({ leadClientPhone: c.in }).client_phone, one);
    assert.equal(estimateFields({ estimateRef: "EST-T1", project: { clientPhone: line } }).client_phone || null, one);
    assert.equal(employeeRow({ phone: c.in }).phone, c.app);
  }
  assert.ok(sameValue("projectPhoneNumber", "805 555 0142", "(805) 555-0142"), "the same number, written otherwise, is no change to save");
  assert.deepEqual(changedFields({ leadClientPhone: "(805) 555-0142" }, { leadClientPhone: "805.555.0142" }), {});
  const sent = [];
  const table = { update(b) { sent.push(b); return table; }, eq() { return table; }, select() { return Promise.resolve({ data: [{ id: 5, version: 2 }], error: null, status: 200 }); } };
  useClient({ rpc: async (n, a) => { sent.push(a); return { data: null, error: null, status: 200 }; }, from: () => table });
  await updateMyContact("Cell or805-555-0142", " 0000 Test Way ");
  await updateReach({ id: 5, version: 1 }, { phone: "Cell or805-555-0142" });
  assert.deepEqual(sent[0], { p_phone: "Cell / (805) 555-0142", p_address: "0000 Test Way" });
  assert.equal(sent[1].phone, "Cell / (805) 555-0142");
});

test("the E-mail tab: a field with two numbers dials the first one, one with a word beside it that number; words alone are no link", () => {
  assert.equal(callHref("(805) 555-0142 / 805-555-0177"), "tel:+18055550142");
  assert.equal(callHref("Sam (805) 555-0142 evenings"), "tel:+18055550142");
  for (const none of ["", null, undefined, "ask Sam", "12"]) assert.equal(callHref(none), "");
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const shown = (phone) => {
    const host = { innerHTML: "", querySelector: () => ({ addEventListener() {} }) };
    renderMail({ esc, words: () => (v) => v, project: Object.assign({}, P, { projectPhoneNumber: phone }) }, host);
    return host.innerHTML;
  };
  const two = shown("(805) 555-0142 / (805) 555-0177");
  assert.deepEqual(two.match(/href="tel:[^"]*"/g), ['href="tel:+18055550142"']);
  assert.ok(two.includes(">(805) 555-0142 / (805) 555-0177</a>"), "both are read");
  assert.ok(!/tel:/.test(shown("ask Sam")) && shown("ask Sam").includes("ask Sam"));
  assert.ok(!/replace\(\/\[\^/.test(code(read("js/pages/project-mailing.js"))), "no link of its own joins a field's digits");
});

/* ── the full name, the map, the mail ──────────────────────────────── */
const P = { internalIDNumber: "A000T1", projectName: "Test  shed", projectAddress: " 0000 Test Way #5 & 1/2 ", projectCity: "Sampleton", projectState: "CA", projectZip: "93000" };

test("the full name and the place on the map as Desktop 2 builds them (domain/project_links.py)", () => {
  assert.equal(fullName(P), "A000T1 - 0000 Test Way #5 & 1/2 - Sampleton - Test shed");
  assert.equal(fullName(null), "");
  assert.equal(dashJoin("a", "", null, " b "), "a - b");
  assert.equal(mapsQuery(P), "0000 Test Way #5 & 1/2, Sampleton, CA 93000");
  assert.equal(mapsUrl(P), "https://www.google.com/maps/search/?api=1&query=0000%20Test%20Way%20%235%20%26%201%2F2%2C%20Sampleton%2C%20CA%2093000");
  assert.match(directionsUrl(P), /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=0000%20Test/);
  for (const none of [null, {}, { projectState: "CA", projectZip: "93000" }]) assert.deepEqual([mapsUrl(none), directionsUrl(none)], ["", ""], "a state alone is no place");
  const nasty = mapsUrl({ projectAddress: "\"><script>'()*!", projectCity: "x" });
  assert.ok(!/["'<>()*!]/.test(nasty), nasty);
});

test("mail addresses of a field: each once; what is none is not offered", () => {
  assert.deepEqual(mailAddresses("sam@example.test; Alex <alex@example.test>, SAM@example.test"), ["sam@example.test", "alex@example.test"]);
  assert.deepEqual(mailAddresses("ask at the office"), []);
  assert.deepEqual(mailAddresses(null), []);
  assert.deepEqual(mailAddresses('a"b@example.test x@y'), []);
});

/* ── the keys ──────────────────────────────────────────────────────── */
const ev = (key, o) => Object.assign({ key, target: { tagName: "BODY" } }, o || {});
const BOX = { tagName: "TEXTAREA" };

test("the keys: Cmd on a Mac, Ctrl elsewhere; while a box is typed in only save, send and close are heard", () => {
  const pc = makeKeys({ mac: false }), mac = makeKeys({ mac: true });
  assert.deepEqual(pc.read(ev("s", { ctrlKey: true, target: BOX })), { do: "save" });
  assert.deepEqual(mac.read(ev("s", { metaKey: true, target: BOX })), { do: "save" });
  assert.equal(mac.read(ev("s", { ctrlKey: true })), null);
  assert.equal(pc.read(ev("s", { metaKey: true })), null);
  assert.deepEqual(pc.read(ev("Enter", { ctrlKey: true, target: BOX })), { do: "send" });
  assert.deepEqual(pc.read(ev("Escape", { target: BOX })), { do: "close" });
  for (const k of ["?", "g", "a", "1", "/"]) assert.equal(pc.read(ev(k, { target: BOX })), null, k + " in a box is a letter");
  assert.deepEqual(pc.read(ev("?", { shiftKey: true })), { do: "help" });
  assert.equal(pc.read(ev("s", { ctrlKey: true, isComposing: true })), null, "a word being composed is left alone");
});

test("G and then a letter or a digit, within its time; nothing of the browser's own is ever taken", () => {
  let now = 1000;
  const k = makeKeys({ mac: false, now: () => now });
  for (const l of Object.keys(SIDE_KEYS)) { k.read(ev("g")); assert.deepEqual(k.read(ev(l)), { do: "side", key: SIDE_KEYS[l] }); }
  k.read(ev("G", { shiftKey: false })); assert.deepEqual(k.read(ev("8")), { do: "tab", at: 7 });
  k.read(ev("g")); assert.equal(k.read(ev("9")), null);
  k.read(ev("g")); now += NEXT_MS + 1; assert.equal(k.read(ev("a")), null, "too late");
  k.read(ev("g")); assert.equal(k.read(ev("a", { target: BOX })), null, "typed into a box meanwhile");
  k.read(ev("g")); k.read(ev("x")); assert.equal(k.read(ev("a")), null, "one key after the other");
  for (const mac of [false, true]) {
    const m = makeKeys({ mac });
    const mod = mac ? { metaKey: true } : { ctrlKey: true };
    for (const l of ["n", "t", "w", "r", "d", "f", "j", "u", "p", "k", "1", "2", "8", "9", "0"]) assert.equal(m.read(ev(l, mod)), null, "Cmd/Ctrl+" + l);
    for (const l of ["F5", "F1", "Tab", "ArrowLeft", "Backspace", " "]) assert.equal(m.read(ev(l)), null, l);
    assert.equal(m.read(ev("s", Object.assign({ shiftKey: true }, mod))), null);
  }
});

test("where people type: boxes and lists, never a checkbox or a button; an iPad counts as a Mac", () => {
  assert.ok(isTyping(BOX) && isTyping({ tagName: "INPUT", type: "search" }) && isTyping({ tagName: "SELECT" }) && isTyping({ tagName: "DIV", isContentEditable: true }));
  assert.ok(!isTyping({ tagName: "INPUT", type: "checkbox" }) && !isTyping({ tagName: "BUTTON" }) && !isTyping(null));
  assert.ok(onMac({ platform: "MacIntel" }) && onMac({ platform: "iPhone" }) && !onMac({ platform: "Win32" }) && !onMac({}));
});

test("“?” lists the keys of the sections and tabs this person has, none of a section still to come", () => {
  const sees = { money: false, prices: false, facts: false };
  const list = keyList(true, sideRow(sees), tabRow(sees));
  assert.deepEqual(list[0], ["⌘S", "Save now"]);
  const text = list.map((l) => l[1]).join("|");
  assert.match(text, /Activity\|Open tasks/);
  assert.ok(!/Money|Invoices|Facts|Project notes/.test(text));
  for (const s of SIDE_SECTIONS) assert.ok(Object.values(SIDE_KEYS).includes(s.key), s.key + " has a letter for the day it comes");
});

/* ── the sections' frame ───────────────────────────────────────────── */
test("what is remembered about the sections: whatever stands in the storage, a section, a width and a pin come out of it", () => {
  const keys = ["activity", "tasks"], first = { section: "activity", shown: true, pinned: false, width: 400 };
  for (const bad of ["", null, "x", "[]", "7", "null", '{"section":"facts","width":9999,"pinned":"yes"}', '{"section":"__proto__"}']) assert.deepEqual(readPrefs(bad, keys), first, String(bad));
  assert.deepEqual(readPrefs('{"section":"tasks","shown":false,"pinned":true,"width":480}', keys), { section: "tasks", shown: false, pinned: true, width: 480 });
  assert.equal(readPrefs("", []).section, "");
});

test("the frame keeps a setting only: which section, open or not, the pin, the width - no words, and kept.js knows its key", () => {
  const src = code(read("js/pages/side-panel.js"));
  assert.deepEqual(Array.from(src.matchAll(/store\.set\(([^;]*)\);/g)).map((m) => m[1]), ["KEY + o.uid, JSON.stringify(prefs)"]);
  assert.match(read("js/kept.js"), /k\("dcr2:pjSide:", "stays",/);
  // it is a layer of Back's over the page, and only there
  assert.match(src, /if \(!was && frame !== "beside"\) lay\(\);/);
  assert.match(src, /layers\.open\(\{ name: "section", words: \{ side: cur \}/);
});

test("a section says whether words wait in it, and they are handed over when the project is gone", () => {
  for (const f of ["project-log.js", "project-tasks.js"]) {
    const src = code(read("js/pages/" + f));
    for (const name of ["send", "read", "reload"]) assert.match(src, new RegExp("export (?:async )?function " + name + "\\("), f + ": " + name);
  }
  const page = code(read("js/pages/project.js"));
  // (what these two keep is known by the device alone, whether their code is there or not: kept-words.js)
  assert.match(page, /holds: function \(key\) \{ return waitsIn\(key, ctx\.me, ctx\.pid\); \}/);
  assert.match(page, /judge\(ctx\.me, \{ project: ctx\.pid, /);
  assert.match(page, /if \(row\.deleted_at\) \{ gone\(\); return; \}/);
  const over = code(read("js/pages/project-overview.js"));
  assert.match(over, /export function typed\(ctx\) \{[\s\S]*?!f\.price/, "the labor rate is never among the words to copy");
});

/* ── the header ────────────────────────────────────────────────────── */
test("the header and the menu: people's words go in as text or escaped, amounts hidden from who does not see prices; no database word of their own", () => {
  const head = code(read("js/pages/project-head.js")), menu = code(read("js/pages/menu.js")), bar = code(read("js/pages/thumb-bar.js")), side = code(read("js/pages/side-panel.js"));
  for (const [f, src] of [["menu.js", menu], ["thumb-bar.js", bar], ["side-panel.js", side]]) assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src), f + ": text nodes only");
  // the header's own markup: without its esc(…) calls nothing of the project's is left in it
  const noEsc = (t) => { let out = t, was; do { was = out; out = out.replace(/\besc\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, "E"); } while (out !== was); return out; };
  const built = Array.from(head.matchAll(/innerHTML = ([^;]*);/g)).map((m) => m[1]).concat(/const link = function[^\n]*/.exec(head)[0], /const parts = [\s\S]*?\.filter\(Boolean\);/.exec(head)[0].replace(/link\((?:[^()]|\([^()]*\))*\)/g, "L"));
  assert.ok(built.length >= 6);
  for (const b of built) assert.ok(!/words\(|\bp\.|\bu\b(?! \?)|\.shown|\.name|clientName|addressLine|\+ (?:who|place|map|t|text|href|title)\b/.test(noEsc(b)), "unescaped: " + noEsc(b));
  for (const src of [head, menu, bar, side]) {
    assert.ok(!/\.rpc\(|\.from\("|supabase|functions\.invoke/.test(src), "the database through repo/ only");
    assert.ok(!/console\./.test(src), "a name, a number, an address is never logged");
  }
  // what is shown and copied goes through the words' rule
  assert.match(head, /const words = function \(t\) \{ return ctx\.words\("project"\)\(t\); \};/);
  for (const part of ["projectClientName", "addressLine(p, ", "fullName(p)", "projectName", "estimateStatusDescription", "switcherLabel(p)"]) {
    for (const m of head.matchAll(new RegExp("(.{0,60})" + part.replace(/[().]/g, "\\$&"), "g"))) assert.match(m[1], /words\(|function|\[p\./, part + ": " + m[0]);
  }
  assert.ok(!/Delete|Houzz/.test(head), "deleting and the Houzz link are a later step: not in “⋯” before they work");
});

test("the status: Undo in its message, once; a clash is asked about, and theirs is never written over silently", () => {
  const head = code(read("js/pages/project-head.js"));
  assert.match(head, /undoOf \? \{ kind: "ok" \} : \{ kind: "ok", action: \{ label: "Undo"/);
  assert.match(head, /if \(ctx\.project\.status === want\) changeStatus\(was, want\);/, "an Undo only takes back what still stands");
  assert.match(head, /e\.current\.status !== p\.status\) throw e;/, "sent again by itself only when their status is the one this person saw");
  assert.match(head, /okText: "Use mine", cancelText: "Keep theirs", safe: true/);
});

test("the pictures of a paste or a drop: files that are pictures, by type or by name", () => {
  const f = (name, type) => ({ name, type });
  assert.deepEqual(pictureFiles({ files: [f("a.jpg", "image/jpeg"), f("b.pdf", "application/pdf"), f("c.heic", "")] }).map((x) => x.name), ["a.jpg", "c.heic"]);
  assert.deepEqual(pictureFiles(null), []);
  assert.deepEqual(pictureFiles({ files: [], items: [{ kind: "string", type: "text/plain" }] }), []);
});

test("“+” and the capture bar: one module, its two dialogs with it, on Files as before and behind “+” on every tab", () => {
  const files = read("js/pages/project-files.js"), cap = read("js/pages/capture-bar.js"), page = code(read("js/pages/project.js"));
  assert.match(files, /import \{ barHtml, follow \} from "\.\/capture-bar\.js";/);
  assert.match(page, /return capture\.choices\(ctx\)\.concat\(/);
  for (const id of ["capPhotoIn", "capVideoIn", "recModal", "noteModal"]) assert.ok(cap.includes('id="' + id + '"'), id);
  // nobody is offered what the database would refuse
  assert.match(page, /ctx\.canJournal \? \[\{ label: "📓 Journal entry"/);
  assert.match(page, /ctx\.canLog \? \[\{ label: "💬 Note"/);
  assert.match(page, /canCreate\(ctx\.me\) \? \[/);
});

test("a layer that starts at the top of the screen moves down for the assistant's sheet, and everything at the foot is counted once", () => {
  const html = read("project.html"), css = read("css/styles.css");
  for (const [where, re] of [["the drawer", /\.ps\[data-frame=drawer\]\{position:fixed; top:var\(--dcr-assist-h,0px\)/], ["the sheet", /\.ps\[data-frame=sheet\]\{position:fixed; top:var\(--dcr-assist-h,0px\)/],
    ["beside", /\.ps\[data-frame=beside\]\{position:sticky; top:calc\(var\(--dcr-assist-h,0px\)/], ["the tabs, and under a phone's clock", /\.pj-tabline\{position:sticky; top:max\(var\(--dcr-assist-h,0px\),env\(safe-area-inset-top\)\)/]]) assert.match(html, re, where);
  assert.match(css, /\.mn-back \{ position: fixed; inset: var\(--dcr-assist-h, 0px\) 0 0;/);
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /\.tb\{position:fixed;[^}]*padding-bottom:env\(safe-area-inset-bottom\)/);
});
