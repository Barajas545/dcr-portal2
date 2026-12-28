/* The project log (activity; BLUEPRINT 3.3.2, Appendix A "board logs / logsSince").

   * forProject(id, {limit, mask})       newest first: 30 for the Board's panel, 300 for a project's
                                         history (Log History, the section Activity, which asks for 300 more at "Show
                                         older": over 1,000 they come a page at a time);
   * openTodos(id, {mask})               the project's open to-dos (notes made as to-dos, not ticked off),
                                         ANY age, oldest first, at most 100 - the Log tab pins them on top
                                         even when 300 newer lines came after them (DCR Desktop 2.26's
                                         ActivityRepo.open_todos, OPEN_TODOS_MAX);
   * inWindow(fromISO, toISO, {mask})    every project's lines in [from, to), newest first, at most
                                         800, with projects(number, name) embedded;
   * oneLine(projectId, id, {mask})      one line of the project by its id, or null (a Search hit for a note
                                         older than the newest 300 the Activity tab shows);
   * addNote(projectId, text, {todo})    a note (admin, manager, accountant, lead — RLS decides), made as a to-do or not;
   * findNote(projectId, text, o)        the note a lost answer may have made (never sent again before this was asked:
                                         DCR Desktop 2 docs/PORTAL-PARITY.md §6.5): this person's, with these words, newer
                                         than the newest line the page knew (o.after) or written since o.since;
   * setTodo(line, todo, {mask})         make a note a to-do, or not one any more: its author or an admin (RLS), on the
                                         version shown (PT409 carries the row as it is);
   * steps() / stepNotes(id, steps)      the company's usual steps (settings.note_steps), and the project's notes they are
                                         judged by: its to-dos and any note with a step's words (the rows as stored:
                                         map/note-steps.js);
   * setDone(line, done, opts)           tick a note off (done true) or back on: rpc set_note_done(p_id,
                                         p_version, p_done) — anyone who may write notes, any note; the
                                         database stamps the date and the name (DCR Desktop 2.26). In that
                                         state already (someone was faster): the line as it is, `already`
                                         true; changed meanwhile (PT409): sent once more on the new version. Given up
                                         after a minute, as every write (§6.5);
   * inState(line, done, opts)           after a tick without an answer: the line when it is in that state, or null.

   Status and system lines come only from the database's triggers. `mask` (the page's amount mask
   for people without prices, Q28) is applied to the text as it is mapped. */

import { db, must, atMost, idOf, isConflict, versioned, PAGE, LOOK_MS } from "./_db.js";
import { toLogLine, cleanNote } from "../map/activity.js";
import { stepsOf } from "../map/note-steps.js";
import { nameBook } from "./people.js";

export const PANEL_LIMIT = 30;
export const HISTORY_LIMIT = 300;
export const WINDOW_LIMIT = 800;
export const OPEN_TODOS_LIMIT = 100;
export const STEP_NOTES_LIMIT = 500;

export async function forProject(projectId, opts) {
  opts = opts || {};
  const limit = opts.limit || PANEL_LIMIT;
  const c = await db();
  const part = function (from) {
    return c.from("activity").select("*").eq("project_id", idOf(projectId))
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(from, Math.min(limit, from + PAGE) - 1).then(must);
  };
  const [first, nameOf] = await Promise.all([part(0), nameBook()]);
  const rows = (first || []).slice();
  // (a line that came in between two pages pushes the last one of the page before into the next: each once)
  const have = new Set(rows.map(function (r) { return String(r.id); }));
  for (let from = PAGE; from < limit && rows.length >= from; from += PAGE) {
    ((await part(from)) || []).forEach(function (r) { if (!have.has(String(r.id))) { have.add(String(r.id)); rows.push(r); } });
  }
  return rows.map(function (r) { return toLogLine(r, nameOf, opts.mask); });
}

export async function openTodos(projectId, opts) {
  opts = opts || {};
  const c = await db();
  const [rows, nameOf] = await Promise.all([
    c.from("activity").select("*").eq("project_id", idOf(projectId)).eq("kind", "note").is("todo", true).is("done_at", null)
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .range(0, (opts.limit || OPEN_TODOS_LIMIT) - 1).then(must),
    nameBook(),
  ]);
  return (rows || []).map(function (r) { return toLogLine(r, nameOf, opts.mask); });
}

export async function inWindow(fromISO, toISO, opts) {
  opts = opts || {};
  const c = await db();
  const [rows, nameOf] = await Promise.all([
    c.from("activity").select("*, projects(number, name)")
      .gte("created_at", fromISO).lt("created_at", toISO)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(0, (opts.limit || WINDOW_LIMIT) - 1).then(must),
    nameBook(),
  ]);
  return (rows || []).map(function (r) { return toLogLine(r, nameOf, opts.mask); });
}

export async function oneLine(projectId, id, opts) {
  opts = opts || {};
  const c = await db();
  const [rows, nameOf] = await Promise.all([
    c.from("activity").select("*").eq("project_id", idOf(projectId)).eq("id", idOf(id)).range(0, 0).then(must),
    nameBook(),
  ]);
  return rows && rows.length ? toLogLine(rows[0], nameOf, opts.mask) : null;
}

export async function addNote(projectId, text, opts) {
  const t = cleanNote(text);
  if (!t) throw Object.assign(new Error("Write something first."), { code: "22023", status: 400 });
  const c = await db();
  const row = { project_id: idOf(projectId), kind: "note", text: t };
  if (opts && opts.todo) row.todo = true;
  const names = nameBook();                  // (asked for beside it: once it is in, its answer waits for nobody's name)
  const rows = must(await atMost(c.from("activity").insert(row).select("*"))) || [];
  return rows[0] ? toLogLine(rows[0], await names, opts && opts.mask) : null;
}

/** -> the note as a log line, or null: it is not there. o: {me (user id), after (the newest activity id known before the
    note was sent, 0 when none was), since (a Date: only asked when nothing is known), mask}. */
export async function findNote(projectId, text, o) {
  const want = cleanNote(text), c = await db(), names = nameBook();
  let q = c.from("activity").select("*").eq("project_id", idOf(projectId)).eq("kind", "note").eq("created_by", o.me);
  q = o.after ? q.gt("id", idOf(o.after)) : q.gte("created_at", new Date(o.since || 0).toISOString());
  const rows = must(await q.order("id", { ascending: false }).range(0, 99)) || [];
  const hit = rows.find(function (r) { return cleanNote(r.text) === want; });
  return hit ? toLogLine(hit, await names, o.mask) : null;
}

export async function setTodo(line, todo, opts) {
  const row = await versioned("activity", idOf(line.id), line.version, { todo: !!todo });
  return toLogLine(row, await nameBook(), opts && opts.mask);
}

/** The company's usual steps, as it spells them. */
export async function steps() {
  const c = await db();
  return stepsOf((must(await c.from("settings").select("note_steps").eq("id", 1)) || [])[0]);
}

/** A text inside PostgREST's or=(…). */
const quoted = function (t) { return '"' + String(t).replace(/(["\\])/g, "\\$1") + '"'; };
/** The rows as they are stored (oldest first): map/note-steps.js stepStates compares them. */
export async function stepNotes(projectId, texts) {
  const c = await db();
  const list = (texts || []).map(quoted).join(",");
  return must(await c.from("activity").select("id, kind, text, todo, done_at, done_by, created_at, created_by").eq("project_id", idOf(projectId)).eq("kind", "note")
    .or("todo.is.true" + (list ? ",text.in.(" + list + ")" : ""))
    .order("created_at", { ascending: true }).order("id", { ascending: true }).range(0, STEP_NOTES_LIMIT - 1)) || [];
}

/** -> the note's log line as it is now, with `already: true` when it was in the asked state before this call
    (the database answered without writing: the last change is not opts.me's - done_by says who ticked it).
    opts: {mask, me (the caller's user id)}. */
export async function setDone(line, done, opts) {
  const c = await db();
  const want = !!done;
  const send = async (version) => {
    const res = must(await atMost(c.rpc("set_note_done", { p_id: idOf(line.id), p_version: version == null ? null : Number(version), p_done: want })));
    return Array.isArray(res) ? res[0] || null : res;
  };
  let row;
  try {
    row = await send(line.version);
  } catch (e) {
    if (!isConflict(e)) throw e;
    // someone changed the note first: when it is not in the asked state, the tick goes on their version
    const cur = must(await atMost(c.from("activity").select("*").eq("id", idOf(line.id)), LOOK_MS)) || [];
    if (!cur.length) throw e;
    row = !!cur[0].done_at === want ? cur[0] : await send(cur[0].version);
  }
  return asTicked(row, opts);
}
export async function inState(line, done, opts) {
  const c = await db();
  const cur = must(await atMost(c.from("activity").select("*").eq("id", idOf(line.id)), LOOK_MS)) || [];
  return cur.length && !!cur[0].done_at === !!done ? asTicked(cur[0], opts) : null;
}
async function asTicked(row, opts) {
  const nameOf = await nameBook();
  const out = row ? toLogLine(row, nameOf, opts && opts.mask) : null;
  const me = opts && opts.me ? String(opts.me).toLowerCase() : "";
  if (out && me) out.already = String(row.updated_by || "").toLowerCase() !== me;
  if (out && out.already) out.lastByName = (row.updated_by && nameOf(row.updated_by)) || "";      // who was faster
  return out;
}
