/* Everything the site keeps in a browser's storage, by name, and when it goes (DCR Desktop 2
   docs/PORTAL-PARITY.md §6.3 "When the kept words go").

   One list does all of it: sb.js signOut, an account that is turned off, a sign-in that ended by itself, another person
   signing in on the same phone. A new key gets its line here first: tests/pp1-kept.test.mjs reads every module of the
   site and fails for a key that has none.

   goes:
     "words"   what a person typed and has not sent. Its name is <name><the person's id>…, so it is known whose it is.
               Signing out removes it (the page asks first); a sign-in that ended by itself leaves it for the SAME person,
               WORDS_DAYS at most; another person signing in removes it.
     "close"   typed words that may tell more than a note does (a question for My Assistant: an admin's may name a job and
               its money; later Project notes, facts, the client's row, a line's words): as "words", but gone at once when
               the sign-in ends in any way.
     "person"  what was read or done by one person, nothing typed that waits: gone when the sign-in ends in any way.
               waits: true - not when it ended by itself: it is what keeps a second try from being written twice, so the
               same person finds it again; signing out and somebody else's sign-in remove it.
     "queue"   the journal's and the photos' own queues: they wait for their owner, whoever signs in, until they are sent.
               A journal entry that was only opened there and not changed is nothing to send but a copy of the database's
               words, amounts too: it goes as a person's things do (onlyOpened).
     "sign-in" the sign-in itself (sb.js authStorage clears it).
     "stays"   a setting of the device, or something another page keeps by its own rule: `why` says which.

   An amount typed into a form is never written to a device, under any name. No imports: the tests run it in Node. */

export const WORDS_DAYS = 7;
/** Whose things this device holds: { id, ended? }: ended is when that person's sign-in ended by itself. */
export const OWNER_KEY = "dcr2:keptFor";

const k = (name, goes, what, more) => Object.freeze(Object.assign({ name, goes, what, store: "local" }, more));
export const KEPT = Object.freeze([
  k("dcr2:taskDraft:", "words", "an update of a task"),
  k("dcr2:taskEdit:", "words", "a change of a task"),
  k("dcr2:taskLost:", "words", "words for a task that can't be saved"),
  k("dcr2:newTask:", "words", "a new task"),
  k("dcr2:noteDraft:", "words", "a note for Activity"),
  k("dcr2:myAssistant.draft.v1:", "close", "a question for your assistant"),
  k("dcr2-photo-attempts", "person", "the shoot schedule's unsettled attempts", { waits: true }),
  k("dcr2ExpFilter", "person", "the filter of a project's costs", { store: "session" }),
  k("dcr2JrnDraft:", "queue", "journal entries not sent yet"),
  k("dcr2-auth", "sign-in", "the sign-in, the last profile read, the mode", { store: "both" }),
  k(OWNER_KEY, "stays", "whose things this device holds", { why: "an id only; it is what makes this list work" }),

  k("dcr2:taskShots:", "stays", "the ticks of a shoot's list", { why: "ticks by account and task, no words; gone when the shoot is finished" }),
  k("dcr2:pjMoved:", "stays", "the news of the tabs' names was read", { why: "a tick by account" }),
  k("dcr2:pjSide:", "stays", "the section last open beside the project page, its pin and its width", { why: "a setting by account, no words" }),
  k("dcr2:photoTeam:", "stays", "this account sees the shoots", { why: "a yes or no by account, for the menu" }),
  k("dcr2:photoSeen:", "stays", "shoots already looked at", { why: "numbers by account" }),
  k("dcr2:myTasksView:", "stays", "the list last open on My Tasks", { why: "a setting by account" }),
  k("dcr2:pm:last:", "stays", "the job last open on the progress chart", { why: "a number by account" }),
  k("dcr2_pm_prefs", "stays", "the progress chart's view", { why: "a setting of the device" }),
  k("dcr2_pm_secs", "stays", "the progress chart's open parts", { why: "a setting of the device" }),
  k("dcr2:board.showOld", "stays", "the Board's old jobs", { why: "a setting of the device" }),
  k("dcr2_theme", "stays", "light or dark", { why: "a setting of the device" }),
  k("dcr2_books_view", "stays", "pictures or cards on the Accounting page", { why: "a setting of the device" }),
  k("dcr2_leads_show", "stays", "which leads are listed", { why: "a setting of the device" }),
  k("dcr2_marketing_filter", "stays", "which marketing tasks are listed", { why: "a setting of the device" }),
  k("dcr2_employee_order_v1", "stays", "the order of people on the team sheet", { why: "a setting of the device" }),
  k("dcr2EstLastType", "stays", "the type of the line saved last", { why: "a setting of the device" }),
  k("dcr2CityGeo", "stays", "where cities are", { why: "places, nobody's data" }),
  k("dcr2CaptureJobs:", "stays", "the jobs offered to Site Photos without a signal", { why: "by account; that page works offline with it, and keeps their words as the person may see them" }),
  k("dcr2:deckEstDraft:", "stays", "the deck estimate being made", { why: "by account; that page's own rule" }),
  k("dcr2:myAssistant.lang.v1:", "stays", "My Assistant's language", { why: "a setting by account, no words" }),
  k("dcr2-photo-device", "stays", "this device's number for the shoot schedule", { why: "a random number of the device" }),
  k("dcr2.photoPhone", "stays", "this phone's registration for photos", { why: "a key of the device" }),
  k("dcr2-plan-owners", "stays", "who saved plans on this device", { why: "ids only; plan-library.js removes the plans by it" }),
  k("dcr2-plan-owner-mail", "stays", "the account of a saved plan", { why: "plan-library.js removes the plans by it" }),
  k("dcr2-takeoff-users", "stays", "who opened the takeoff app here", { why: "ids only; takeoff-stores.js removes its drafts by it" }),
  k("dcr2-takeoff-ready-at", "stays", "when the takeoff app was last ready", { why: "a time" }),
  k("dcr2-probe", "stays", "a test that the storage works", { why: "written and removed at once", store: "both" }),
  k("dcr.console.training.draft.v1:", "stays", "a teaching not saved yet", { why: "administrators only; that page's own rule" }),
  k("dcr.console.photoPrint.v1", "stays", "how photos are printed", { why: "a setting of the device" }),
  k("dcr.agentsConsole.", "stays", "the agents page's view and what it waits for", { why: "administrators only; that page's own rule", store: "both" }),
  k("dcr2_landed", "stays", "this window has been to Home", { why: "a tick, gone with the window", store: "session" }),
  k("dcr2:project.notice", "stays", "one sentence for the next project page", { why: "removed when it is read", store: "session" }),
  k("dcr2_nav_", "stays", "the steps of this window, for the installed app's arrows", { why: "step numbers of this window, no words", store: "session" }),
  k("dcr2TsView", "stays", "phone or desk time sheet", { why: "a setting, gone with the window", store: "session" }),
  k("dcr2-push-key", "stays", "the server's public key for notices", { why: "public by design", store: "session" }),
  k("dcr2:cmeHandoff:", "stays", "what the deck designer is opened with", { why: "removed by the window that reads it", store: "session" }),
]);

/** The names that go at every sign-out, whoever signs out (sb.js signOut). */
export const SIGN_OUT_KEYS = Object.freeze(KEPT.filter((x) => ["words", "close", "person"].includes(x.goes)).map((x) => x.name));

/** The line of a stored key: the longest name it starts with, or null. */
export function keptEntry(key, list) {
  let best = null;
  for (const x of list || KEPT) if (String(key).startsWith(x.name) && (!best || x.name.length > best.name.length)) best = x;
  return best;
}

const here = (what) => { try { return globalThis[what] || null; } catch (e) { return null; } };   // (blocked site data throws)
/** The two stores of this browser: { local, session }, null for one that is blocked. */
export function browserStores() { return { local: here("localStorage"), session: here("sessionStorage") }; }

function all(stores, list) {
  const out = [];
  for (const store of ["local", "session"]) {
    const s = stores[store];
    if (!s) continue;
    try { for (let i = 0; i < s.length; i++) { const key = s.key(i), entry = keptEntry(key, list); if (entry) out.push({ s, key, entry }); } }
    catch (e) { /* a store that stopped answering keeps nothing for us */ }
  }
  return out;
}
const drop = (x) => { try { x.s.removeItem(x.key); } catch (e) { /* a blocked store keeps nothing */ } };
/** The kept form of a journal entry (pages/journal-sync.js) in which nothing was typed since it was opened or saved. */
export function onlyOpened(d) {
  if (!d || !d.id || !d.base || d.captionsOnly || d.finishing || Object.keys(d.conflicts || {}).length || (d.localKey && !d.bound)) return false;
  const b = d.base, s = (v) => (v === null || v === undefined ? "" : String(v)), n = (v) => (v === null || v === undefined ? "" : String(Number(v)));
  return s(d.date) === s(b.entry_date) && s(d.cat || "progress") === s(b.category || "progress") && s(d.title) === s(b.title) && s(d.body) === s(b.body) &&
    s(d.wx) === s(b.weather) && s(d.crew) === s(b.crew_size) && s(d.hrs) === n(b.hours) && !!d.follow === !!b.follow_up;
}
/** Such an entry goes; the captions of its photos that are still on their way stay, as when it is finished. */
function closeOpened(x) {
  try {
    const d = JSON.parse(x.s.getItem(x.key));
    if (x.entry.name !== "dcr2JrnDraft:" || !onlyOpened(d)) return;
    const left = (d.media || []).filter((m) => m && m.desc && !m.landed).concat((d.carried || []).filter((m) => m && m.desc)).map((m) => ({ qid: m.qid, name: m.name, desc: m.desc }));
    if (left.length) x.s.setItem(x.key, JSON.stringify({ captionsOnly: true, media: left })); else drop(x);
  } catch (e) { /* not a form this page knows: it stays */ }
}
const TYPED = { words: 1, close: 1 };
const isOf = (x, id) => !!id && x.key.slice(x.entry.name.length).split(":")[0] === String(id);

export function owner(stores) {
  try { const v = JSON.parse((stores || browserStores()).local.getItem(OWNER_KEY) || "null"); return v && v.id ? v : null; } catch (e) { return null; }
}
/** Is this device still this person's? Not once they signed out here or in another tab, nor when somebody else signed
    in: a page of theirs that is still open then writes nothing of theirs any more. (A sign-in that ended by itself is
    still theirs: plain words wait for the same person.) */
export function ours(id, stores) { const o = owner(stores); return !!id && !!o && o.id === String(id); }
/** The same for words of the kind "close": also not once the sign-in ended by itself. They went with it, and nothing brings
    them back from a page that is still open. here: whose sign-in this window itself holds (sb.js storedUserId). Not the
    owner's mark `ended`: a second window without a sign-in of its own (nobody ticked "Keep me signed in") sets it while
    this one is signed in all along. */
export function signedIn(id, here, stores) { return ours(id, stores) && String(here || "") === String(id); }
function setOwner(stores, v) {
  try { if (v) stores.local.setItem(OWNER_KEY, JSON.stringify(v)); else stores.local.removeItem(OWNER_KEY); } catch (e) { /* not kept */ }
}

/** What this person typed on this device and has not sent, in words for the question at signing out: [[what, how many]]. */
export function waitingWords(id, stores, list) {
  const n = new Map();
  for (const x of all(stores || browserStores(), list)) if (TYPED[x.entry.goes] && isOf(x, id) && !empty(x)) n.set(x.entry.what, (n.get(x.entry.what) || 0) + 1);
  return Array.from(n);
}
/** The same, thing by thing: [{ key, name (its line in the list), rest (the key after the person's id), what, v (what was kept) }]. */
export function keptBy(id, stores, list) {
  return all(stores || browserStores(), list).filter((x) => TYPED[x.entry.goes] && isOf(x, id) && !empty(x)).map((x) => {
    let v = null;
    try { v = JSON.parse(x.s.getItem(x.key)); } catch (e) { /* not ours to read */ }
    return { key: x.key, name: x.entry.name, rest: x.key.slice((x.entry.name + id + ":").length), what: x.entry.what, v: v };
  }).filter((x) => x.v);
}
// (a kept thing is JSON with its words in t, and in sent those that are on their way; one that was emptied again is nothing to ask about)
function empty(x) {
  try { const v = JSON.parse(x.s.getItem(x.key)); return !v || (typeof v === "object" && "t" in v && !v.sent && !String(v.t || "").trim()); } catch (e) { return false; }
}

/** Signed out (by the person, or the account is turned off): everything typed and read goes, whoever's it is.
    (The owner's mark first, here and in signedInHere: another window hears of each thing as it goes, and one that is still
    open asks the mark whether to keep its words again.) */
export function forgetAtSignOut(stores, list) {
  const st = stores || browserStores();
  setOwner(st, null);
  for (const x of all(st, list)) if (TYPED[x.entry.goes] || x.entry.goes === "person") drop(x); else if (x.entry.goes === "queue") closeOpened(x);
}

/** The sign-in ended by itself (it ran out, or the password was changed elsewhere). Plain words wait for the same person. */
export function signInEnded(now, stores, list) {
  const st = stores || browserStores(), t = now === undefined ? Date.now() : now, was = owner(st);
  for (const x of all(st, list)) if (x.entry.goes === "close" || (x.entry.goes === "person" && !x.entry.waits)) drop(x);
  if (!was) return;
  if (!was.ended) { setOwner(st, { id: was.id, ended: t }); return; }
  if (t - Number(was.ended) > WORDS_DAYS * 86400000) forgetAtSignOut(st, list);
}

/** `id` signed in here, or has a page open here: the words of anybody else go, their own go on waiting. */
export function signedInHere(id, now, stores, list) {
  if (!id) return;
  const st = stores || browserStores(), t = now === undefined ? Date.now() : now, was = owner(st);
  if (was && was.id === String(id) && !was.ended) return;                          // the usual page load
  const same = !!was && was.id === String(id);
  const late = same && t - Number(was.ended) > WORDS_DAYS * 86400000;
  setOwner(st, { id: String(id) });
  for (const x of all(st, list)) {
    if (TYPED[x.entry.goes] ? late || !isOf(x, id) : x.entry.goes === "person" && !!was && !same) drop(x);
    else if (x.entry.goes === "queue" && (late || !isOf(x, id))) closeOpened(x);
  }
}
