/* The section Activity's rules (DCR Desktop 2 docs/PORTAL-PARITY.md §2.3, A1-A9): days, kinds, the filter, what stays
   in the box after a note went, the words of a message. DCR Desktop 2's own, from dcrdesk/ui/pages/project/activity.py
   (LogRow.matches, status_note, left_after, apply_filter), fj_common.py (day_heading, day_sub), domain/dates.py (ago)
   and note_checks.py (short_text).

   A filter only ever looks at the words as they are shown (§5.4): a line comes here already masked, so nobody finds
   an amount by searching for it.

   Pure module. Lines are map/activity.js's (toLogLine). */

import { doneLabel, isOpenTodo } from "./activity.js";
export { shortWords } from "./activity.js";
import { TZ, ymd, addDays } from "./pacific.js";
import { statusLabel } from "./status.js";

/** The kinds of lines and the words of their filters, in Desktop 2's order. */
export const KINDS = Object.freeze([
  { key: "note", title: "Notes" }, { key: "status", title: "Status changes" }, { key: "system", title: "Updates" },
].map(Object.freeze));

export function kindOf(line) {
  const k = line && line.kind;
  return k === "status" || k === "system" ? k : "note";
}

/** How many of each: { note, status, system, todos }. */
export function countKinds(lines) {
  const n = { note: 0, status: 0, system: 0, todos: 0 };
  (lines || []).forEach(function (l) { n[kindOf(l)]++; if (isOpenTodo(l)) n.todos++; });
  return n;
}

/** The note given with a status move: what follows " — " in the database's words. */
export function statusNote(line) {
  const t = String((line && line.logDescription) || ""), at = t.indexOf(" — ");
  return at === -1 ? "" : t.slice(at + 3).trim();
}

const low = function (v) { return String(v == null ? "" : v).toLowerCase(); };
/** The words typed into the filter, each one to be found. */
export function filterWords(text) { return low(text).split(/\s+/).filter(Boolean); }
/** f: { kinds: ["note", …] (none: all), todos: only open to-dos, words: [...] }. */
export function matches(line, f, now) {
  if (f.kinds && f.kinds.length && f.kinds.indexOf(kindOf(line)) === -1) return false;
  if (f.todos && !isOpenTodo(line)) return false;
  if (!f.words || !f.words.length) return true;
  const hay = low([line.logDescription, line.logUserName, line.fromStatus && statusLabel(line.fromStatus), line.toStatus && statusLabel(line.toStatus),
    line.todo ? "to-do todo" : "", doneLabel(line, now)].filter(Boolean).join(" "));
  return f.words.every(function (w) { return hay.indexOf(w) !== -1; });
}
export function filtering(f) { return !!(f && ((f.kinds && f.kinds.length) || f.todos || (f.words && f.words.length))); }

/** Newest first, by moment, then by number. */
export function newestFirst(lines) {
  return (lines || []).slice().sort(function (a, b) {
    const x = Date.parse(a.logDate) || 0, y = Date.parse(b.logDate) || 0;
    return y - x || Number(b.id) - Number(a.id);
  });
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const noon = function (day) { return new Date(day + "T12:00:00Z"); };
const gap = function (day, today) { return Math.round((noon(today) - noon(day)) / 86400000); };

/** "Today", "Yesterday", else "Mon Oct 05, 2026"; "No date" for none. */
export function dayTitle(day, today) {
  if (!day) return "No date";
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  const d = noon(day);
  return DAYS[d.getUTCDay()] + " " + MONTHS[d.getUTCMonth()] + " " + day.slice(8, 10) + ", " + day.slice(0, 4);
}
/** "3 days ago" beside a heading, two to six days back; else nothing. */
export function daySub(day, today) {
  const n = day ? gap(day, today) : 0;
  return n > 1 && n < 7 ? n + " days ago" : "";
}

/** The lines under their company day, newest day first: [{ day, title, sub, lines }]. */
export function byDay(lines, now) {
  const today = ymd(now || new Date()), out = [], at = {};
  newestFirst(lines).forEach(function (l) {
    const d = l.logDate && !isNaN(new Date(l.logDate)) ? ymd(new Date(l.logDate)) : "";
    if (!(d in at)) { at[d] = out.length; out.push({ day: d, title: dayTitle(d, today), sub: daySub(d, today), lines: [] }); }
    out[at[d]].lines.push(l);
  });
  const none = out.findIndex(function (g) { return !g.day; });
  if (none !== -1 && none !== out.length - 1) out.push(out.splice(none, 1)[0]);
  return out;
}

/** "just now", "3 min ago", "2 h ago" of the last hours; "" for anything older (its heading says the day). */
export function agoShort(at, now) {
  const s = ((now || new Date()) - new Date(at)) / 1000;
  if (isNaN(s)) return "";
  if (s < 45) return "just now";
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + " min ago";
  return s < 6 * 3600 || (s < 86400 && ymd(new Date(at)) === ymd(now || new Date())) ? Math.floor(s / 3600) + " h ago" : "";
}
/** "3:12 PM · 5 min ago" beside the author. */
export function timeLine(line, now) {
  const d = line && line.logDate ? new Date(line.logDate) : null;
  if (!d || isNaN(d)) return "";
  const ago = agoShort(d, now);
  return d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }) + (ago ? " · " + ago : "");
}
