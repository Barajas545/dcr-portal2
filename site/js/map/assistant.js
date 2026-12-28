/* The personal DCR assistant, the few pure pieces Portal 2 adds (BLUEPRINT 3.3.10, migration M6). The database
   answers in the old portal's JSON (rpc my_assistant, assistant_op, assistant_office_view), so the pages draw it
   as the old ones did; what is left here:

   * assistantBadge(summary)   the home page's My Assistant badge from rpc my_assistant(p_summary): answers not
                               read yet (red), else what is due today (dim); null for an assistant that is off
   * localStamp(moment)        a moment as the company's "YYYY-MM-DDTHH:MM" (an item's time, as typed)
   * refusalText(err)          the database's sentence for a refusal (the old portal's own words, which the
                               page translates), or "" for a lost connection (the page says "no signal")
   * itemFields(kind, values)  what the office's dialog sends for an item (the old page's shape)
   * companyOn ... lookLog     an admin's company answers (below) */

export const TZ = "America/Los_Angeles";
export const LIMITS = Object.freeze({ CHAT_MESSAGES: 40, TEXT: 1500, ITEM_TEXT: 300, NOTES: 1000, ITEMS: 200, MEMORY: 50, WAITING: 5 });
export const BRIEF_FROM = "12:00";
export const BRIEF_TO = "20:45";

const text = (v) => (v === null || v === undefined ? "" : String(v)).trim();

/** The badge from {enabled, unread, dueToday}: {text, cls} or null. */
export function assistantBadge(summary) {
  const s = summary && typeof summary === "object" ? summary : null;
  if (!s || s.enabled !== true) return null;
  const unread = Number(s.unread) || 0;
  if (unread > 0) return { text: unread + " new", cls: "warn" };
  const due = Number(s.dueToday) || 0;
  return due > 0 ? { text: due + " today", cls: "dim" } : null;
}

let stampFmt = null;
/** A moment as the company's local "YYYY-MM-DDTHH:MM" ("" for no moment). */
export function localStamp(v) {
  const d = v instanceof Date ? v : new Date(v === undefined ? Date.now() : v);
  if (isNaN(d.getTime())) return "";
  if (!stampFmt) {
    stampFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  }
  const p = {};
  stampFmt.formatToParts(d).forEach((x) => { p[x.type] = x.value; });
  return p.year + "-" + p.month + "-" + p.day + "T" + (p.hour === "24" ? "00" : p.hour) + ":" + p.minute;
}

/** The database's sentence for a refusal, or "" when nothing answered (a lost connection). */
export function refusalText(err) {
  if (!err) return "";
  const code = text(err.code);
  const status = Number(err.status) || 0;
  const msg = text(err.message);
  const sqlish = /^[0-9A-Z]{5}$/.test(code) || /^PGRST/.test(code) || /^PT\d{3}$/.test(code);
  if (!sqlish && (!status || code === "NETWORK" || code === "offline" || /failed to fetch|network|load failed/i.test(msg))) return "";
  if (code === "PGRST202" || code === "42883") return "My Assistant is not in the database yet (it comes with Portal 2's phase 6).";
  return msg || "That did not work.";
}

/** An item's or a note's words as the database keeps them (app.clean_line, app.clean_block): what was typed "Call the  yard "
    is there as "Call the yard". Only for looking a change up; what is sent stays as it was typed. */
const CONTROLS = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]", "g");
const BREAKS = new RegExp("\\r\\n?|[\\u0085\\u2028\\u2029]", "g");
const BLOCK_CONTROLS = new RegExp("[\\u0000-\\u0009\\u000b-\\u001f\\u007f-\\u009f]", "g");
const asIs = (v) => (v === null || v === undefined ? "" : String(v));
export function keptLine(v) { return asIs(v).replace(CONTROLS, " ").replace(/\s+/g, " ").trim(); }
export function keptBlock(v) {
  return asIs(v).replace(BREAKS, "\n").replace(/\t/g, " ").replace(BLOCK_CONTROLS, "").split("\n").map((l) => l.trimEnd()).join("\n")
    .replace(/\n{3,}/g, "\n\n").trim();
}
/** One box of a change against what is there now: is it in? key: the column's name. */
export function keptSame(key, a, b) {
  const tidy = key === "notes" ? keptBlock : key === "text" || key === "location" ? keptLine : asIs;
  return tidy(a) === tidy(b);
}

/** The office's dialog values -> the item the database takes (the old page's shape: {kind, text, at, end, due,
    location, notes, remind}); a change leaves the kind out. */
export function itemFields(kind, v, change) {
  const x = v || {};
  const item = change ? {} : { kind };
  item.text = text(x.text);
  if (kind === "todo") { item.due = x.due || ""; item.notes = x.notes || ""; }
  else {
    item.at = x.day + "T" + x.time;
    if (kind === "event") {
      item.end = x.end ? x.day + "T" + x.end : "";
      item.location = x.location || "";
      item.remind = x.remind === "" || x.remind === undefined || x.remind === null ? null : Number(x.remind);
      item.notes = x.notes || "";
    }
  }
  return item;
}

/* ── an admin's company answers (DCR Desktop 2 docs/ADMIN-ASSISTANT.md, cited AA) ─────────────────────────────
   What my_assistant adds for an ADMIN, in the whole answer and in the "unchanged" one: company {on} (the switch),
   looking {n, why} (what is being looked up for the question that waits), openedTwice [question ids]; and the
   cards only a company answer has: a table, a task update and a note to tap. Pure: every word comes out as plain
   text for the page to escape, a link is built here from an id of digits and nothing else. */

export const COMPANY = Object.freeze({ TABLES: 2, COLUMNS: 6, ROWS: 60, CELL: 1200, TITLE: 120, LABEL: 60, WHY: 80,
  UPDATE: 2000, NOTE: 300, NUMBERS: 12, JOB: 160, SHORT: 12 });      // SHORT: text up to here needs no room of its own in a table
export const CELL_KINDS = Object.freeze(["text", "money", "number", "hours", "percent", "date"]);
const NUMBERS = ["money", "number", "hours", "percent"];
const MESSAGE_ID = /^m_[a-z0-9]{6,24}$/;
/* The marks that turn the reading direction of what follows (an outsider's "invoice number" could show an amount
   backwards), and the control characters: never a part of a record's words here. */
const JUNK = new RegExp("[\\u0000-\\u0009\\u000b-\\u001f\\u007f-\\u009f\\u061c\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]", "g");
const LINE_JUNK = new RegExp("[\\n\\u2028\\u2029]", "g");

/** Words as one line, without control characters, at most `max` characters, counted as the database counts them: an
    emoji is one (by UTF-16's halves a card at its limit lost its last figure here, and what the tap wrote was not the card). */
export function plainLine(v, max) {
  const s = (v === null || v === undefined || typeof v === "object" ? "" : String(v)).replace(LINE_JUNK, " ").replace(JUNK, " ");
  const line = s.replace(/\s+/g, " ").trim(), most = max || COMPANY.CELL;
  return line.length <= most ? line : Array.from(line).slice(0, most).join("");
}
/** An answer's words with their lines, without control characters. */
export function plainWords(v) {
  return (v === null || v === undefined ? "" : String(v)).replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(JUNK, "");
}

/** Does the company's records' switch count for this person now: my_assistant said so (an admin, the switch on). */
export function companyOn(d) {
  return !!(d && d.company && d.company.on === true);
}

/** The chat a page may hold: without the company answers while companyOn is false -> {chat, hidden: how many}. */
export function shownChat(chat, on) {
  const list = Array.isArray(chat) ? chat : [];
  const kept = on ? list : list.filter((m) => !(m && m.company));
  return { chat: kept, hidden: list.length - kept.length };
}

/** my_assistant's looking -> {n, why} or null (no look-up yet, or nobody who may ask). */
export function lookingOf(v) {
  const n = v && typeof v === "object" ? Number(v.n) : 0;
  return Number.isInteger(n) && n > 0 ? { n, why: plainLine(v.why, COMPANY.WHY) } : null;
}

/** my_assistant's openedTwice -> the ids of the questions opened with a second key. */
export function twiceIds(v) {
  return (Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && MESSAGE_ID.test(x));
}

const OPENS = Object.freeze({ project: "project.html?id=", bill: "bill.html?id=", task: "my-tasks.html?task=" });
/** The page of this site a table's row opens ("" for none): the kind from this list, the id digits only. */
export function openHref(open) {
  const o = open && typeof open === "object" ? open : {};
  const id = typeof o.id === "number" || typeof o.id === "string" ? String(o.id) : "";
  return Object.prototype.hasOwnProperty.call(OPENS, o.kind) && /^[1-9][0-9]{0,17}$/.test(id) ? OPENS[o.kind] + id : "";
}

const MONTHS = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] };
/* a number as it was sent, digit for digit (the database's numerics may come as text): never through a float. Up to four
   decimals are a price or a rate as somebody wrote it ($0.125) and are all shown; more are a division's (an average, a
   share), as many as PostgreSQL gives it, and are rounded for the eye, half away from 0 */
const EXACT = 4;
const ROUNDED = Object.freeze({ money: 2, percent: 2, hours: 2, number: 4 });
function digitsOf(v, kind) {
  const s = typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v.trim() : "";
  const m = /^(-?)([0-9]{1,18})(?:\.([0-9]{1,40}))?$/.exec(s);
  if (!m) return null;
  const places = (m[3] || "").replace(/0+$/, "").length > EXACT ? ROUNDED[kind] : EXACT;
  let all = m[2] + (m[3] || "").slice(0, places).padEnd(places, "0");
  if ((m[3] || "").charAt(places) >= "5") all = String(BigInt(all) + 1n);
  all = all.padStart(places + 1, "0");
  const whole = all.slice(0, -places).replace(/^0+(?=[0-9])/, ""), rest = all.slice(-places).replace(/0+$/, "");
  return { minus: whole === "0" && !rest ? "" : m[1], whole: whole.replace(/\B(?=(?:[0-9]{3})+$)/g, ","), rest };
}
/** One cell as it is read: money "$1,234.50", a number with its commas, "12.5%", a day in words; no value
    is a dash, never 0; anything that is not what its column says is shown as the words it is. */
export function cellText(v, kind, lang) {
  if (v === null || v === undefined || v === "") return "–";
  if (typeof v === "boolean") return lang === "es" ? (v ? "sí" : "no") : v ? "yes" : "no";
  if (NUMBERS.includes(kind)) {
    const d = digitsOf(v, kind);
    if (!d) return plainLine(v) || "–";
    if (kind === "money") return d.minus + "$" + d.whole + "." + d.rest.padEnd(2, "0");
    return d.minus + d.whole + (d.rest ? "." + d.rest : "") + (kind === "percent" ? "%" : "");
  }
  if (kind === "date") {
    const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:[T ]([0-9]{2}):([0-9]{2}))?/.exec(String(v));
    const mo = m ? (MONTHS[lang] || MONTHS.en)[Number(m[2]) - 1] : "";
    if (mo) {
      const day = Number(m[3]);
      const at = m[4] === undefined ? "" : lang === "es" ? ", " + Number(m[4]) + ":" + m[5]
        : ", " + ((Number(m[4]) % 12) || 12) + ":" + m[5] + (Number(m[4]) < 12 ? " am" : " pm");
      return (lang === "es" ? day + " " + mo + " " + m[1] : mo + " " + day + ", " + m[1]) + at;
    }
  }
  return plainLine(v) || "–";
}

/** A table card -> {title, columns: [{label, kind, num, words}], rows: [{cells, href}], total, empty, count, more, limit} or null.
    count: every row the look-up gave; more: the list was cut, and then there is no total (AA §7); limit: it was not cut
    away, it ends where the question's own query said ("the five largest"), and there may be more; empty: beside a total,
    how many rows of each column have no figure and are not in it (0 for none); words: a column of text that needs room. */
export function tableCard(c) {
  if (!c || typeof c !== "object" || c.type !== "table" || !Array.isArray(c.columns) || !Array.isArray(c.rows)) return null;
  const columns = c.columns.slice(0, COMPANY.COLUMNS).map((k) => {
    const kind = k && CELL_KINDS.includes(k.kind) ? k.kind : "text";
    return { label: plainLine(k && k.label, COMPANY.LABEL), kind, num: NUMBERS.includes(kind) };
  });
  const cellsOf = (list) => columns.map((_, i) => {
    const v = Array.isArray(list) ? list[i] : null;
    return v === undefined || (v !== null && typeof v === "object") ? null : v;
  });
  const rows = c.rows.slice(0, COMPANY.ROWS).filter((r) => r && Array.isArray(r.cells)).map((r) => ({ cells: cellsOf(r.cells), href: openHref(r.open) }));
  if (!columns.length || !rows.length) return null;
  const more = c.more === true;
  const said = Number(c.count);
  const count = Math.max(Number.isInteger(said) ? said : 0, c.rows.length);
  const sums = !more && Array.isArray(c.total) ? cellsOf(c.total) : null;
  const total = sums && sums.some((v) => v !== null && v !== "") ? sums : null;
  const empty = columns.map((k, i) => {
    const n = total && k.num && Array.isArray(c.empty) ? c.empty[i] : 0;
    return Number.isInteger(n) && n > 0 && n <= count ? n : 0;
  });
  columns.forEach((k, i) => { k.words = k.kind === "text" && rows.some((r) => plainLine(r.cells[i]).length > COMPANY.SHORT); });
  return { title: plainLine(c.title, COMPANY.TITLE), columns, rows, count, more, limit: more && c.limit === true, total, empty };
}

/** A card the person taps: {type: "task_update", taskId, name, job, text, numbers} or {type: "remember", text}, or null.
    What is shown is what is written: the words are cleaned once, here. job: the project's number and name ("" for a task
    without one): more than one job has a task of the same name, and the tap posts to that job's people. */
export function tapCard(c) {
  if (!c || typeof c !== "object") return null;
  if (c.type === "task_update") {
    const taskId = String(c.taskId === null || c.taskId === undefined ? "" : c.taskId);
    const words = plainLine(c.text, COMPANY.UPDATE);
    if (!/^[1-9][0-9]{0,17}$/.test(taskId) || !words) return null;
    return { type: c.type, taskId, name: plainLine(c.name, 200) || "#" + taskId, job: plainLine(c.job, COMPANY.JOB), text: words,
      numbers: (Array.isArray(c.numbers) ? c.numbers : []).slice(0, COMPANY.NUMBERS).map((n) => plainLine(n, 40)).filter(Boolean) };
  }
  if (c.type === "remember") {
    const words = plainLine(c.text, COMPANY.NOTE);
    return words ? { type: c.type, text: words } : null;
  }
  return null;
}
/** add_task_note's client key of a card (its answer and its place): the same on every device, so that two taps -
    here, or here and on the phone - write one update (AA §7). */
export function updateKey(messageId, place) { return "aa:" + String(messageId) + ":" + Number(place); }

/** A drafted e-mail as a link for the person's own mail app: {href, whole}. Line breaks travel as %0D%0A, and the whole link
    stays under 1,800 characters (some mail apps refuse a longer one). A letter that does not fit is not cut: the total and
    the name at its end would be missing without a word. The link then has the address and the subject alone (whole: false),
    and the page says to copy the letter. */
export const MAILTO_MAX = 1800;
export function mailDraft(to, subject, body) {
  const safe = (s) => encodeURIComponent(String(s === null || s === undefined ? "" : s)
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "$1").replace(/\r\n|\r|\n/g, "\r\n"));
  const head = "mailto:" + safe(to) + "?subject=" + safe(subject);
  const all = head + "&body=" + safe(body);
  return all.length <= MAILTO_MAX ? { href: all, whole: true } : { href: head, whole: false };
}

/* ── the look-up log of the Assistants page (rpc assistant_look_log, AA §5.4) ── */

/** reads' list names in words ("vendor_balances" -> "vendor balances"). */
export function listNames(v) {
  return (Array.isArray(v) ? v : []).map((x) => plainLine(x, 60).replace(/_/g, " ")).filter(Boolean);
}
/** The log's answer -> [{kind: "question", ...} | {kind: "switch", ...}], newest first. A question's steps (why, the
    query) are there only when the database gave them. */
export function lookLog(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const whole = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : 0; };
  const out = (Array.isArray(r.questions) ? r.questions : []).filter(Boolean).map((q) => ({
    kind: "question", id: String(q.id || ""), name: plainLine(q.name, 120), at: q.at || "", answered: q.answered || "",
    looks: whole(q.looks), refused: whole(q.refused), lists: listNames(q.lists), openedTwice: q.openedTwice === true,
    steps: Array.isArray(q.steps) ? q.steps.filter(Boolean).map((s) => ({ at: s.at || "", why: plainLine(s.why, 200), sql: plainWords(s.sql).slice(0, 4000),
      lists: listNames(s.lists), refused: plainLine(s.refused, 40), rows: s.rows === null || s.rows === undefined ? null : whole(s.rows), ms: whole(s.ms) })) : null,
  })).concat((Array.isArray(r.switches) ? r.switches : []).filter(Boolean).map((s) => ({
    kind: "switch", name: plainLine(s.name, 120), at: s.at || "", on: s.on === true })));
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
