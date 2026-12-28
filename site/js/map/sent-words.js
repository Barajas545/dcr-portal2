/* Words a person typed, from the first letter until the database has them (DCR Desktop 2 docs/PORTAL-PARITY.md §6.3): the
   small machine under everything the pages keep. pages/kept-words.js is the only module that uses it.

   A kept thing has two parts, each there or not:
     its box    what stands in it: { t: the words, p: the project, … what else this kind's box has }: the person's own,
                free to change, to send, to throw away;
     sent       the piece that went: the same, with id, since (when it went) and how to look for it. From the press on it
                is out of the box and nobody can change it. One piece is out at a time.
   A piece ends in two ways only. It is in: whoever learns it first says so. Or it is not: the database refused it, or a
   look that was asked for after its send was over did not find it; then it is the person's again, in the box, above what
   was typed since. Its send is over once it ended without an answer; where nobody saw it end (the page was killed) after
   LIMIT_MS: no write of this site waits longer (repo/_db.js atMost). A look has a limit of its own, LOOK_MS: one that gets
   no answer says nothing, and the piece is looked for again later.

   Pure module. Every function gives a new thing back; null: nothing is left of it. */

/** One write is given up after this; only then may a look say "it is not there". */
export const LIMIT_MS = 60000;
/** One look is given up after this: then nobody knows (yet). */
export const LOOK_MS = 20000;

const words = function (b) { return String((b && b.t) || ""); };
const some = function (b) { return words(b).trim() !== ""; };
const out = function (v, id) { return !!(v && v.sent && v.sent.id === id); };
const make = function (box, sent) { return some(box) || sent ? Object.assign({ t: "" }, box, sent ? { sent: sent } : {}) : null; };
/** What stands in the box, without the piece that is out; null: nothing. */
export function boxOf(v) {
  if (!some(v)) return null;
  const b = Object.assign({}, v);
  delete b.sent;
  return b;
}

/** Another letter was typed. */
export function typed(v, box) { return make(Object.assign({}, box, v && v.again ? { again: v.again } : {}), v && v.sent); }
/** The box goes, as `piece` (what stood in it, with id, since, …). left: what is in the box now, when it is not that any
    more (another window of this device). null: one is out already. */
export function pressed(v, piece, left) { return v && v.sent ? null : make(left, piece); }
/** Looked for and not there, and the person said "Try again": the same piece goes once more. */
export function resent(v, id, now) { return out(v, id) ? make(boxOf(v), Object.assign({}, v.sent, { since: now, over: false })) : v; }
/** Less of it goes than went before (somebody else's words stay in the other boxes): from now on this is what is looked
    for, and what comes back if it is not there. */
export function goesAs(v, id, piece) { return out(v, id) ? make(boxOf(v), Object.assign({}, v.sent, piece)) : v; }
/** Its send ended, and nobody knows. */
export function ended(v, id) { return out(v, id) ? make(boxOf(v), Object.assign({}, v.sent, { over: true })) : v; }
export function isOver(v, now) { return !!(v && v.sent) && (!!v.sent.over || Math.abs(now - Number(v.sent.since || 0)) >= LIMIT_MS); }

/** It is in: it leaves the device, what stands in the box stays. (It may have come back to the box a moment before.) */
export function cameIn(v, id) {
  if (out(v, id)) return boxOf(v);
  return v && v.again && v.again.id === id && v.again.t === words(v) ? make(null, v.sent) : v;
}
/** It is not there. has: the names of what this kind's box holds besides its words. A form is about one thing and can't
    hold two (it has f, its boxes): the piece then comes back apart. The same words go with the same id again: the database takes
    one id once. -> { v, apart } */
export function cameBack(v, id, has) {
  if (!out(v, id)) return { v: v, apart: null };
  const now = boxOf(v), was = {};
  ["t", "p"].concat(has).forEach(function (k) { if (v.sent[k] !== undefined) was[k] = v.sent[k]; });
  was.again = { id: id, t: words(was) };
  if (!now) return { v: was, apart: null };
  if (has.indexOf("f") !== -1) return { v: now, apart: was };
  const both = Object.assign({}, now, was, { t: words(was) + "\n" + words(now) });
  delete both.again;
  if (now.todo) both.todo = true;
  if (was.boxes) Object.assign(both, { boxes: Object.assign({}, was.boxes, now.boxes), base: Object.assign({}, now.base, was.base), pr: was.pr || now.pr });
  return { v: both, apart: null };
}
/** The id the box goes with: the one these words had when they came back, or a new one. */
export function idFor(box, fresh) { return box && box.again && box.again.t === words(box) ? box.again.id : fresh; }

/** An update as the version before this one kept it: { t, key, keyFor }: keyFor went with key and no answer came; t is
    the box, with those words still in it. */
export function fromBefore(v) {
  if (!v || !v.key) return v;
  const line = function (s) { return String(s || "").replace(/\s+/g, " ").trim(); };
  const went = line(v.keyFor), all = line(v.t), p = v.p === undefined ? {} : { p: v.p };
  const box = Object.assign({ at: v.at, t: went && all.indexOf(went) === 0 ? all.slice(went.length).trim() : words(v) }, p);
  return make(box, went ? Object.assign({ t: went, id: v.key, since: Number(v.at) || 0, over: true }, p) : null);
}
