/* What the site keeps on a device, by name, and when it goes (site/js/kept.js; DCR Desktop 2 docs/PORTAL-PARITY.md
   §6.3 "When the kept words go", §11.1 PP1a "the lists of kept files and kept keys"). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { KEPT, SIGN_OUT_KEYS, OWNER_KEY, WORDS_DAYS, keptEntry, owner, waitingWords, forgetAtSignOut, signInEnded, signedInHere, ours, signedIn, onlyOpened } from "../site/js/kept.js";
import { draftOfEntry, needsSync, closedDraft } from "../site/js/pages/journal-sync.js";

const SITE = new URL("../site/", import.meta.url);
const files = readdirSync(new URL("js/", SITE), { recursive: true }).map((f) => "js/" + String(f).replace(/\\/g, "/")).filter((f) => f.endsWith(".js"));
const code = (rel) => readFileSync(new URL(rel, SITE), "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/([^:"'`\\])\/\/ .*$/gm, "$1");

function shop(first) {
  const m = new Map(Object.entries(first || {}));
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; } };
}
const SAM = "11111111-1111-4111-8111-111111111111", ALEX = "22222222-2222-4222-8222-222222222222";
const DAY = 86400000;
// the list as it will be when notes are kept too (step PP2): the "close" words are gone at once
const LIST = KEPT.concat([{ name: "dcr2:notesHeld:", goes: "close", what: "Project notes", store: "local" }]);
const phone = () => ({
  local: shop({
    ["dcr2:taskDraft:" + SAM + ":41"]: JSON.stringify({ t: "Two joists short", at: 1 }),
    ["dcr2:taskDraft:" + SAM + ":new-9"]: JSON.stringify({ t: "  ", at: 1 }),
    ["dcr2:taskDraft:" + ALEX + ":41"]: JSON.stringify({ t: "Alex's words", at: 1 }),
    ["dcr2:notesHeld:" + SAM + ":9"]: JSON.stringify({ t: "a note" }),
    "dcr2-photo-attempts": "[]", ["dcr2JrnDraft:" + SAM + ":9"]: "{}", ["dcr2:taskShots:" + SAM + ":41"]: "{}",
    dcr2_theme: "dark", "somebody-elses-key": "x", [OWNER_KEY]: JSON.stringify({ id: SAM }),
  }),
  session: shop({ dcr2ExpFilter: "{}", dcr2TsView: "desktop" }),
});
const keys = (p) => Array.from(p.local.m.keys()).concat(Array.from(p.session.m.keys())).map((k) => k.replace(SAM, "SAM").replace(ALEX, "ALEX")).sort();
const STAY = ["dcr2JrnDraft:SAM:9", "dcr2:taskShots:SAM:41", "dcr2TsView", "dcr2_theme", "somebody-elses-key"].sort();

test("every key a module writes to a browser's storage has its line in the one list", () => {
  const missing = [], loose = [];
  let writes = 0;
  for (const f of files) {
    if (f === "js/kept.js") continue;
    const src = code(f);
    if (!/(localStorage|sessionStorage|\bstore\.set\(|\bstorage\b)/.test(src)) continue;
    // every literal that looks like a storage name, wherever it stands: dcr2… and dcr.… followed by a sign or a capital
    for (const m of src.matchAll(/["'`]((?:dcr2(?:[:_.-]|[A-Z])|dcr\.)[A-Za-z0-9:_.-]*)["'`]/g)) if (keptEntry(m[1])) writes++;
    // … and each write names its key by a constant or a function of the module that starts with such a literal
    for (const m of src.matchAll(/(?:localStorage|sessionStorage|\bstore)\s*\.\s*(?:setItem|set)\(\s*([^,]+),/g)) {
      const said = m[1].trim();
      const name = /^["'`]([^"'`]+)["'`]/.exec(said);
      if (name) { if (!keptEntry(name[1])) missing.push(f + ": " + name[1]); continue; }
      const id = (/^(?:[A-Za-z]+\.)?([A-Za-z_$][\w$]*)/.exec(said) || [])[1];
      const found = literalOf(src, id, f, 0);
      if (found === null) loose.push(f + ": " + said); else if (!keptEntry(found)) missing.push(f + ": " + found);
    }
  }
  assert.deepEqual(missing, [], "add its line to site/js/kept.js: what it is, and when it goes");
  assert.deepEqual(loose.sort(), [
    // a small helper that is given the name: its callers' names are the literals of the same file
    "js/common2.js: k", "js/pages/estimate-deck.js: key", "js/pages/journal-sync.js: k", "js/pages/kept-words.js: key", "js/pages/my-assistant.js: k", "js/pages/shell.js: k", "js/pages/timesheet.js: k",
  ].filter((x) => loose.includes(x)), "a write whose name this test cannot follow");
  assert.ok(writes > 40, "the scan still finds the names (" + writes + ")");
});

/** The literal a name starts with: const X = "…" / function x() { return "…" + … } / X + … , imported ones too. */
function literalOf(src, id, file, deep) {
  if (!id || deep > 4) return null;
  const c = new RegExp("(?:const|let|var)\\s+" + id + "\\s*=\\s*([^;\\n]+)").exec(src) || new RegExp("function\\s+" + id + "\\s*\\([^)]*\\)\\s*\\{\\s*return\\s+([^;\\n]+)").exec(src);
  if (c) {
    const lit = /^\s*["'`]([^"'`]+)["'`]/.exec(c[1]);
    if (lit) return lit[1];
    return literalOf(src, (/^\s*(?:[A-Za-z]+\.)?([A-Za-z_$][\w$]*)/.exec(c[1]) || [])[1], file, deep + 1);
  }
  for (const m of src.matchAll(/import\s+(?:\{([^}]*)\}|\*\s+as\s+\w+)\s+from\s+["']([^"']+)["']/g)) {
    if (m[1] && !m[1].split(",").some((x) => x.trim().split(/\s+as\s+/).pop() === id)) continue;
    const at = new URL(m[2], new URL(file, SITE));
    let other; try { other = code(at.href.slice(SITE.href.length)); } catch (e) { continue; }
    if (!new RegExp("export\\s+(?:const|function)\\s+" + id + "\\b").test(other)) continue;
    return literalOf(other, id, at.href.slice(SITE.href.length), deep + 1);
  }
  return null;
}

test("the names of the modules that keep words are in the list as this test knows them", () => {
  const names = files.flatMap((f) => (f === "js/kept.js" ? [] : Array.from(code(f).matchAll(/["'`]((?:dcr2(?:[:_.-]|[A-Z])|dcr\.)[A-Za-z0-9:_.-]*)["'`]/g)).map((m) => m[1])));
  // names of other things: elements, events, databases, locks, messages between a page and its worker, hash salts
  const OTHER = /^(dcr2(Nav|Topbar|Presence|Toasts|Waiting|InstallBtn|GalleryCss|Uploads)$|dcr2-(nav|topbar|brand|presence|offline|waiting|toast|toasts|plan-|upload-queue|journal-drafts|push$|who:|plan:|old-page|started|subform|user|foot|pop|menu|bar|install|sheet|field|live|note|tag|pill|chip|dot|save|page|drop))/;
  const unknown = Array.from(new Set(names.filter((n) => !keptEntry(n) && !OTHER.test(n)))).filter((n) => !/\s/.test(n));
  // (every name of the form dcr2_… or dcr2:… is a storage name: a helper that is given the name hides the write itself)
  assert.deepEqual(unknown.filter((n) => /^dcr2[_:]|[:]$|Draft|Filter|Key/i.test(n)), [], "looks like a storage name without a line in site/js/kept.js");
  for (const x of KEPT) {
    assert.ok(["words", "close", "person", "queue", "sign-in", "stays"].includes(x.goes), x.name);
    assert.ok(x.what && (x.goes !== "stays" || x.why), x.name + ": say what it is, and why it stays");
    if (x.name === OWNER_KEY) continue;
    assert.ok(names.some((n) => n.startsWith(x.name) || x.name.startsWith(n)), x.name + ": nothing on the site uses this name any more");
  }
  assert.deepEqual(SIGN_OUT_KEYS.slice(), ["dcr2:taskDraft:", "dcr2:taskEdit:", "dcr2:taskLost:", "dcr2:newTask:", "dcr2:noteDraft:", "dcr2:myAssistant.draft.v1:", "dcr2-photo-attempts", "dcr2ExpFilter"]);
});

test("signing out: what is not sent is named first; then words and read things go, whoever's they are, and the queues stay", () => {
  const p = phone();
  assert.deepEqual(waitingWords(SAM, p), [["an update of a task", 1]], "an emptied draft is nothing to ask about, another person's is not theirs to answer for");
  assert.deepEqual(waitingWords(SAM, p, LIST), [["an update of a task", 1], ["Project notes", 1]]);
  assert.deepEqual(waitingWords(null, p), []);
  forgetAtSignOut(p, LIST);
  assert.deepEqual(keys(p), STAY);
  assert.equal(owner(p), null);
});

/** A journal entry as the Journal tab keeps it once somebody presses its pencil. */
const opened = (more) => Object.assign(draftOfEntry({ id: 9, version: 3, journalDate: "2026-10-18", category: "issue", title: "Crane day", journalEntry: "Agreed $7,101.01", journalWeather: "Rain", journalCrewSize: 4,
  journalHours: 3.5, journalFollowUp: true }), { bound: true, pr: true }, more);
test("a journal entry that was only opened is no words that wait: it goes at the sign-out and when somebody else signs in; one with something to send waits", () => {
  const media = [{ qid: "q1", name: "IMG 1.jpg", desc: "North wall", landed: false }];
  const cases = [[opened(), true], [opened({ hrs: "3.50" }), null], [opened({ body: "Agreed, Tuesday" }), false], [opened({ follow: false }), false], [opened({ finishing: true }), false], [opened({ media }), true],
    [opened({ bound: false, localKey: "jrn:268:k" }), false], [{ title: "Not sent yet", date: "2026-10-18" }, false], [{ captionsOnly: true, media }, false], [null, false],
    [opened({ conflicts: { body: "Agreed, Tuesday" } }), false]];
  for (const [d, is] of cases) {
    if (is !== null) assert.equal(onlyOpened(d), is, JSON.stringify(d));
    if (d && d.id) assert.ok(!onlyOpened(d) || !needsSync(d), "never one that the queue would still send: " + JSON.stringify(d));
  }
  const at = (id) => "dcr2JrnDraft:" + SAM + ":" + id;
  const here = () => { const p = phone(); cases.forEach(([d], i) => p.local.m.set(at("c" + i), JSON.stringify(d))); p.local.m.set(at("broken"), "{"); return p; };
  const left = (p) => cases.map((c, i) => p.local.m.get(at("c" + i))).map((v, i) => (v === undefined ? "gone" : v === JSON.stringify(cases[i][0]) ? "as it was" : JSON.parse(v)));
  const WANT = ["gone", "as it was", "as it was", "as it was", "as it was", closedDraft(opened({ media })), "as it was", "as it was", "as it was", "as it was", "as it was"];
  const a = here(); forgetAtSignOut(a, LIST);
  assert.deepEqual(left(a), WANT, "signed out");
  const b = here(); signedInHere(ALEX, Date.now(), b, LIST);
  assert.deepEqual(left(b), WANT, "somebody else is signed in");
  const c = here(); signedInHere(SAM, Date.now(), c, LIST);
  assert.deepEqual(left(c), cases.map(() => "as it was"), "their own page load: the entry they opened is still open");
  for (const p of [a, b, c]) assert.equal(p.local.m.get(at("broken")), "{", "what this list can't read stays");
});

test("every page that writes words asks first whose sign-in it is", () => {
  const names = KEPT.filter((x) => x.goes === "words" || x.goes === "close").map((x) => x.name);
  const writers = files.filter((f) => f !== "js/kept.js" && names.some((n) => code(f).includes('"' + n))).filter((f) => /\b(?:store|localStorage)\s*\.\s*(?:set|setItem)\(/.test(code(f)));
  assert.ok(writers.includes("js/pages/kept-words.js"), writers.join());
  // what is typed for Activity and for the tasks has one module that reads, writes and ends it; the pages only ask it
  const TYPED = ["dcr2:taskDraft:", "dcr2:taskEdit:", "dcr2:taskLost:", "dcr2:newTask:", "dcr2:noteDraft:"], WAYS = /\b(?:leftAfter|leftAfterSend|strandedWords|settleUpdate|settleChange|stillToSend|notYetIn|lostRight|foundWaiting|waitingFor)\b/;
  assert.deepEqual(files.filter((f) => TYPED.some((n) => code(f).includes(n))).sort(), ["js/kept.js", "js/pages/kept-words.js"]);
  assert.deepEqual(files.filter((f) => !f.startsWith("js/takeoff") && WAYS.test(code(f))), [], "no page has a way of its own to end them again");
  assert.deepEqual(files.filter((f) => /map\/sent-words\.js/.test(code(f))).sort(), ["js/pages/kept-words.js", "js/repo/_db.js"]);
  assert.ok(writers.includes("js/pages/my-assistant.js"), writers.join());
  // (words of the kind "close" went when the sign-in ended by itself, too: signedIn)
  const close = KEPT.filter((x) => x.goes === "close").map((x) => x.name);
  assert.deepEqual(writers.filter((f) => !(close.some((n) => code(f).includes('"' + n)) ? /!signedIn\(/ : /!ours\(/).test(code(f))), [], "ask ours(id) of site/js/kept.js before the write: after a sign-out in another tab nothing comes back to the device");
});

test("a question typed for My Assistant: asked about at the sign-out, and gone at every end of the sign-in, whoever's; the language stays", () => {
  const Q = "dcr2:myAssistant.draft.v1:", L = "dcr2:myAssistant.lang.v1:" + SAM;
  const here = () => ({ session: shop(), local: shop({ [OWNER_KEY]: JSON.stringify({ id: SAM }), [L]: "es", [Q + ALEX]: JSON.stringify({ t: "Alex's words", at: 1, clientId: "", sent: "" }),
    [Q + SAM]: JSON.stringify({ t: "Why is A000T1 at 22% margin?", at: 1, clientId: "c1", sent: "Why is A000T1 at 22% margin?" }) }) });
  const left = (p) => Array.from(p.local.m.keys()).filter((n) => n !== OWNER_KEY).sort();
  assert.deepEqual(waitingWords(SAM, here()), [["a question for your assistant", 1]], "one that is on its way too: nobody knows yet whether it came through");
  for (const [end, what] of [[(p) => forgetAtSignOut(p), "signed out"], [(p) => signInEnded(1, p), "the sign-in ended by itself"]]) {
    const p = here(); end(p);
    assert.deepEqual(left(p), [L], what);
  }
  const p = here(); signedInHere(SAM, 1, p);
  assert.deepEqual(left(p).length, 3, "the usual page load");
  signedInHere(ALEX, 1, p);
  assert.deepEqual(left(p), [Q + ALEX, L].sort(), "somebody else signs in: their own waits");
});

test("a sign-in that ended by itself: notes go at once, plain words wait for the same person, seven days at most", () => {
  const p = phone(), t0 = Date.UTC(2026, 11, 1);
  signInEnded(t0, p, LIST);
  assert.deepEqual(keys(p), STAY.concat(["dcr2-photo-attempts", "dcr2:keptFor", "dcr2:taskDraft:SAM:41", "dcr2:taskDraft:SAM:new-9", "dcr2:taskDraft:ALEX:41"]).sort(),
    "close words and the filter are gone; the shoot schedule's attempts wait for the same person: they keep a move from being written twice");
  signInEnded(t0 + 3 * DAY, p, LIST);                    // the sign-in page opened again: the seven days go on, they do not start over
  assert.equal(owner(p).ended, t0);
  signedInHere(SAM, t0 + 6 * DAY, p, LIST);
  assert.ok(p.local.m.has("dcr2:taskDraft:" + SAM + ":41"), "the same person finds the words again");
  assert.ok(!p.local.m.has("dcr2:taskDraft:" + ALEX + ":41"), "nobody else's");
  assert.deepEqual(owner(p), { id: SAM });
  signInEnded(t0 + 10 * DAY, p, LIST);
  signedInHere(SAM, t0 + 10 * DAY + (WORDS_DAYS + 1) * DAY, p, LIST);
  assert.ok(!p.local.m.has("dcr2:taskDraft:" + SAM + ":41"), "too late");
  const q = phone();
  signInEnded(t0, q, LIST);
  signInEnded(t0 + 8 * DAY, q, LIST);                    // nobody came back: the sign-in page itself removes them
  assert.deepEqual(keys(q), STAY);
});

test("another person signs in on this phone: everything of the former one but the queues goes", () => {
  const p = phone();
  signedInHere(ALEX, Date.now(), p, LIST);
  assert.deepEqual(keys(p), STAY.concat(["dcr2:keptFor", "dcr2:taskDraft:ALEX:41"]).sort());
  assert.deepEqual(owner(p), { id: ALEX });
  // the usual page load of the same person touches nothing
  const q = phone(), before = keys(q);
  signedInHere(SAM, Date.now(), q, LIST);
  assert.deepEqual(keys(q), before);
  // a phone from before this list: nobody's name is on it; words of others go, the attempts stay with whoever is signed in
  const r = phone(); r.local.m.delete(OWNER_KEY);
  signedInHere(SAM, Date.now(), r, LIST);
  assert.ok(r.local.m.has("dcr2-photo-attempts") && r.local.m.has("dcr2:taskDraft:" + SAM + ":41") && !r.local.m.has("dcr2:taskDraft:" + ALEX + ":41"));
});

test("whose sign-in it is: only while that person is signed in here is anything written for them", () => {
  const p = phone();
  assert.deepEqual([ours(SAM, p), ours(ALEX, p)], [true, false]);
  assert.deepEqual([signedIn(SAM, SAM, p), signedIn(ALEX, ALEX, p), signedIn("", "", p), signedIn(SAM, ALEX, p)], [true, false, false, false]);
  signInEnded(Date.now(), p, LIST);
  assert.equal(ours(SAM, p), true, "a sign-in that ended by itself: the words still wait for the same person");
  assert.equal(signedIn(SAM, null, p), false, "... but nothing of the kind that went with it is written again");
  assert.equal(signedIn(SAM, SAM, p), true, "a second window without a sign-in of its own said so: this one is signed in all along, and its words are kept");
  signedInHere(ALEX, Date.now(), p, LIST);
  assert.deepEqual([ours(SAM, p), ours(ALEX, p)], [false, true], "somebody else signed in, in another tab");
  forgetAtSignOut(p, LIST);
  assert.deepEqual([ours(SAM, p), ours(ALEX, p)], [false, false]);
});

test("the owner's mark changes before the words go: another window hears of each removal at once, and asks the mark whether its words are still to be kept", () => {
  const Q = "dcr2:myAssistant.draft.v1:" + SAM;
  // the window that is still open: it keeps its question again while the mark says that Sam's sign-in ended (my-assistant.js keepAgain)
  const open = (days) => {
    const p = phone(), gone = p.local.removeItem;
    p.local.m.set(Q, JSON.stringify({ t: "What does Test Vendor owe?", at: 1 }));
    p.local.m.set(OWNER_KEY, JSON.stringify({ id: SAM, ended: Date.now() - (days || 0) * DAY }));
    p.local.removeItem = (k) => { gone(k); const o = owner(p); if (k === Q && o && o.ended && signedIn(SAM, SAM, p)) p.local.m.set(Q, "again"); };
    return p;
  };
  for (const [what, end] of [["somebody else signed in", (p) => signedInHere(ALEX, Date.now(), p)], ["signed out", (p) => forgetAtSignOut(p)]]) {
    const p = open(); end(p);
    assert.ok(!p.local.m.has(Q), what);
  }
  const p = open(WORDS_DAYS + 1); signInEnded(Date.now(), p);
  assert.ok(!p.local.m.has(Q), "nobody came back for seven days");
  const q = open(); signInEnded(Date.now(), q);
  assert.equal(q.local.m.get(Q), "again", "a window without a sign-in of its own said that it ended");
});

test("a browser that keeps nothing: no throw", () => {
  const none = { local: null, session: null };
  const bad = { local: { get length() { throw new Error("blocked"); }, getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } }, session: null };
  for (const p of [none, bad]) {
    assert.deepEqual(waitingWords(SAM, p), []);
    forgetAtSignOut(p); signInEnded(1, p); signedInHere(SAM, 1, p);
    assert.equal(owner(p), null);
  }
});

test("the places: every end of a sign-in and every start of one goes through the list; signing out asks first", () => {
  const sb = code("js/sb.js"), common = code("js/common2.js"), index = code("js/shell/index.js");
  assert.match(sb, /export async function signOut\(\) \{[\s\S]{0,200}authStorage\.clear\(\);\s*forgetAtSignOut\(\);/);
  assert.match(sb, /export async function signIn\([\s\S]{0,1600}signedInHere\(p\.id\);\s*return p;/);
  assert.match(common, /function bounceToSignIn\(extra\) \{[^}]{0,80}signInEnded\(\);/);
  assert.match(common, /export async function logout\(\) \{\s*if \(!\(await mayForget\(\)\)\) return;/);
  assert.match(common, /signedInHere\(p\.id\);/);
  assert.match(common, /"pageshow", \(e\) => \{\s*if \(!e\.persisted\) return;[\s\S]{0,260}visibility = "hidden";\s*location\.reload\(\);/);
  assert.match(index, /if \(!signedIn\) \{ signInEnded\(\); return; \}/);
});
