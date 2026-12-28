/* Two people saved the same row (DCR Desktop 2 docs/PORTAL-PARITY.md §6.1): what goes again without asking, what is
   asked box by box, and what each answer sends. One module for every form of the project page that changes a row which
   is there already. It gives exactly DCR Desktop 2's answers (dcrdesk/ui/pages/project/est_save.py save_versioned,
   est_logic.py same_value and their_changes, ui/widgets/presence.py ConflictDialog): both are held to
   tests/vectors/merge_cases.json (tests/pp1-merge.test.mjs), a byte copy of Desktop 2's file.

   The database never merges: it only refuses a save whose version is not the row's, and hands back the row as it is.

   The Portal's own addition, which the shared cases do not know: a pair (task: the project and its estimate line). A line
   belongs to its project, so the two are one field: they are asked about together, by the first one's name, and leave
   together ("theirs" keeps both, "mine" sends both).

   Pure module: no DOM, no network, nothing about amounts but how a number is written ("$1,200.00" is 1200). */

/** What no window ever names: who made the row and when, whether it is deleted, its lines and its prices. */
export const SYSTEM_FIELDS = Object.freeze(["id", "version", "created_at", "created_by", "updated_at", "updated_by", "deleted_at", "prices", "items"]);
/** Refusals one save answers by itself or by asking; the next one ends it "not saved". */
export const MAX_ATTEMPTS = 3;

// what Python calls white space at a text's ends: with the next-line mark and the four separators, without the byte
// order mark (JavaScript's trim() has it the other way round)
const WS = "[\\t-\\r\\u001c-\\u0020\\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const ENDS = new RegExp("^" + WS + "+|" + WS + "+$", "g");
const strip = function (v) { return String(v).replace(ENDS, ""); };
const blank = function (v) { return v === null || v === undefined || v === ""; };
const has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

/** Equal as Python says it: yes is 1 and no is 0, lists by their order, forms whatever the order of their parts. */
function equal(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return (a === null || a === undefined) && (b === null || b === undefined);
  const ta = typeof a, tb = typeof b;
  if (ta === "object" || tb === "object") {
    if (ta !== tb || Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) return a.length === b.length && a.every(function (x, i) { return equal(x, b[i]); });
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every(function (k) { return has(b, k) && equal(a[k], b[k]); });
  }
  const na = ta === "number" || ta === "boolean", nb = tb === "number" || tb === "boolean";
  if (na && nb) return Number(a) === Number(b);
  return ta === tb && a === b;
}

/** A text Python's float() takes, as a number; else null. */
function floatOf(v) {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return Number(v);
  if (typeof v !== "string") return null;
  const t = strip(v);
  return /^[+-]?(\d+(_\d+)*\.?(\d+(_\d+)*)?|\.\d+(_\d+)*)([eE][+-]?\d+)?$/.test(t) ? Number(t.replace(/_/g, "")) : null;
}
/** A number however it is written ("1,234", "$1,234.50", "(12.50)", 12), as money.parse reads it; else null. */
function numberOf(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let t = strip(v);
  if (!t || t.charAt(0) === "#") return null;
  const below = t.charAt(0) === "(" && t.charAt(t.length - 1) === ")";
  if (below) t = t.slice(1, -1);
  const n = floatOf(t.replace(/[\s$,\u001c-\u001f\u0085]/g, ""));
  return n === null || !Number.isFinite(n) ? null : below ? -n : n;
}

/** Are two values the same, as the database keeps them (for the save): blanks alike, numbers by value, a text without
    the spaces at its ends. */
export function sameValue(a, b) {
  if (blank(a) && blank(b)) return true;
  if (equal(a, b)) return true;
  if (typeof a === "boolean" || typeof b === "boolean" || blank(a) || blank(b)) return false;
  if (typeof a === "number" || typeof b === "number") {
    const x = numberOf(a), y = numberOf(b);
    return x !== null && y !== null && Math.abs(x - y) < 1e-9;
  }
  const text = function (v) { return typeof v === "object" ? JSON.stringify(v) : strip(v); };
  return text(a) === text(b);
}
/** The same question for the window that asks: the save's rule, and an empty list is nothing there (Desktop 2.38.2). */
export function sameInWindow(a, b) {
  const empty = function (v) { return blank(v) || (Array.isArray(v) && !v.length); };
  return sameValue(a, b) || (empty(a) && empty(b));
}

/** The fields somebody else changed since: of `fields`, those where the row as it is now is not what it was. */
export function theirChanges(base, now, fields) {
  const b = base || {}, n = now || {};
  return (Array.isArray(fields) ? fields : Object.keys(fields || n)).filter(function (k) { return !sameValue(b[k], n[k]); });
}

/**
 * What one refusal leads to. base: the row the edit started from; changes: {field: value} the person changed; now: the
 * row as somebody else saved it. -> one of
 *   {outcome: "already saved"}                  all of it is there already
 *   {outcome: "sent again", sends}              they changed none of these: they go again on the row as it is
 *   {outcome: "ask", asks, kept, others, sends(picks)}   asks: the fields to choose; kept: the person's fields nobody
 *       else touched, which go whatever is chosen; others: what else they changed (named, never asked).
 *       sends("theirs" | "mine" | {field: "theirs" | "mine"}) -> {field: value} to save, or null = nothing: a field
 *       that is not picked stays the person's own.
 * pair: [field, the one that belongs to it], or nothing (see above).
 */
export function mergePlan(base, changes, now, pair) {
  const b = base || {}, n = now || {}, mine = {};
  Object.keys(changes || {}).forEach(function (k) { if (!sameValue(changes[k], n[k])) mine[k] = changes[k]; });
  const lead = pair ? pair[0] : "", led = pair ? pair[1] : "";
  const both = !!pair && (has(mine, lead) || (has(mine, led) && !has(changes, lead) && !sameInWindow(b[lead], n[lead])));
  if (both) {
    if (!has(mine, lead)) mine[lead] = b[lead];
    mine[led] = has(changes, led) ? changes[led] : null;
  }
  const fields = Object.keys(mine);
  if (!fields.length) return { outcome: "already saved" };
  if (!theirChanges(b, n, fields).length) return { outcome: "sent again", sends: mine };
  const asks = [], kept = [];
  fields.forEach(function (k) {
    if (both && k === led) return;
    if (SYSTEM_FIELDS.indexOf(k) !== -1 || sameInWindow(mine[k], n[k])) return;
    (sameInWindow(b[k], n[k]) && !(both && k === lead && !sameInWindow(b[led], n[led])) ? kept : asks).push(k);
  });
  const others = Object.keys(n).filter(function (k) {
    return SYSTEM_FIELDS.indexOf(k) === -1 && !has(mine, k) && !/_name$/.test(k) && has(b, k) && !sameInWindow(b[k], n[k]);
  });
  return { outcome: "ask", asks, kept, others, sends: function (picks) {
    const out = {};
    kept.forEach(function (k) { out[k] = mine[k]; });
    asks.forEach(function (k) {
      const side = typeof picks === "string" ? picks : (picks || {})[k];
      if (side !== "theirs") out[k] = mine[k];
    });
    if (both && has(out, lead)) out[led] = mine[led];
    return Object.keys(out).length ? out : null;
  } };
}

/**
 * Save the changes, and answer whoever was first.
 *   base      the row the edit started from (its version goes with the first send);
 *   changes   {field: value};
 *   send      async (base, changes) -> the saved row. Throws; staleRow(err) says whether that is "somebody saved first"
 *             and hands back the row as it is (null: there is no such row any more);
 *   pair      two fields that are one (mergePlan), or nothing;
 *   ask       async (plan, base, now) -> "theirs", "mine", {field: side}, or null (not now: nothing is saved).
 * -> {end: "saved", row} | {end: "theirs kept", row} | {end: "not saved", row, err}. Any other error is thrown as it is.
 */
export async function saveVersioned(o) {
  let base = o.base, changes = o.changes;
  for (let attempt = 1; ; attempt++) {
    let err;
    try { return { end: "saved", row: await o.send(base, changes) }; } catch (e) { err = e; }
    const now = o.staleRow(err);
    if (now === undefined) throw err;                                 // not a question of who was first
    if (!now || attempt > MAX_ATTEMPTS) return { end: "not saved", row: now || null, err };
    const plan = mergePlan(base, changes, now, o.pair);
    if (plan.outcome === "already saved") return { end: "saved", row: now };
    let again = plan.sends;
    if (plan.outcome === "ask") {
      const picks = await o.ask(plan, base, now);
      if (!picks) return { end: "not saved", row: now, err };
      again = plan.sends(picks);
      if (!again) return { end: "theirs kept", row: now };
    }
    base = now; changes = again;
  }
}
