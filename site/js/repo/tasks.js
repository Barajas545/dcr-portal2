/* Tasks and their updates (BLUEPRINT 3.3.7, migration M3; Appendix A "tasks", "project" taskAdd /
   taskToggle). Who reads which task is the database's rule (Q3: the office and leads all, field and
   view-only people the ones assigned to them or created by them); the pages only draw it.

   * list(view)              rpc my_tasks(p_view): 'mine' | 'crew' (a lead's crew) | 'everyone' — open
                             tasks with their project (number, name, address, city, point), the
                             assignee's name, the notes and the SQL clock (app.task_clock);
   * summary()               rpc my_tasks_summary(): the home page's badge counts;
   * forProject(projectId)   a project's tasks, open and done, with their notes (the Tasks tab);
   * getOne(id)              one task read straight from the tables (a link to a task no list has:
                             finished since, or someone else's), or null when it is not readable;
   * sentUpdate(taskId, key), updatesOf(id)   was the update that was sent with this key saved after all (its answer was
                             lost)? / a task's updates as they are stored;
   * addNote(task, text, key) rpc add_task_note(p_task_id, p_text, p_client_key): one line, at most
                             2,000 characters; refused on a done task ("already complete": err.complete);
                             the same key is accepted once (a resend after a lost answer adds nothing);
   * keysWritten(list)       which of these {taskId, key} already wrote an update (task_notes.source_key): a
                             card of My Assistant that was tapped says "Done" after a reload too;
   * complete(task, note, me) rpc complete_task(p_id, p_version, p_note): the status and the closing note
                             in one transaction; done already counts as done — completed by someone else
                             first answers {…row, already: true} and the database kept the closing words
                             as a note of their own; a stale version is PT409;
   * reopen(task)            a versioned PATCH back to open (the project's Tasks tab);
   * create(form, me)        a tasks INSERT (row level security decides who may give a task to whom:
                             task editors anyone, the others themselves or nobody — Q8);
   * newestOfMine(me), newestSeen(), findCreated(form, me, wait)   the task a lost answer may have made: this person's, as
                             it was sent in every column, and newer than any this page had seen before the send (DCR
                             Desktop 2 docs/PORTAL-PARITY.md §6.5: a "create" is never simply sent again, and the same
                             task made for somebody else a moment ago is not its answer);
   * row(id), rowsOf(ids)    one task as the database keeps it, for the Change sheet (map/task-edit.js), or null; / many;
   * update(id, version, changes)   a versioned PATCH -> the row (PT409 carries the row as it is; PT404: it is gone);
   * remove(task)            deletes it on the version shown; one that is gone already counts as deleted; changed
                             meanwhile: PT409;
   * drain()                 asks the push function to send the new-task notices waiting in the outbox
                             (op 'drain'), with the person's own sign-in; fire-and-forget;
   * people()                active people who can be given a task (names only). */

import { db, must, atMost, versioned, idOf, conflict, notFound, forbidden, LOOK_MS } from "./_db.js";
import { listPeople, nameBook } from "./people.js";
import { toTask, newTaskRow, cleanNote, NOTE_MAX } from "../map/tasks.js";
import { ymd } from "../map/pacific.js";
import { sameValue } from "../map/merge.js";

export const VIEWS = ["mine", "crew", "everyone"];
const PROJECT_COLS = "id, number, name, address, city, lat, lng, location_source, version, legacy_sp_id";

function opts(extra) {
  return Object.assign({ today: ymd(new Date()) }, extra || {});
}

async function decorate(rows, o) {
  const nameOf = await nameBook();
  const base = opts(Object.assign({ nameOf: nameOf }, o || {}));
  return (rows || []).map(function (r) { return toTask(r, base); });
}

/* The highest number of a task this page has seen, whoever's: one that is made later has a higher one (all tasks take their
   numbers from one row of them). Known also where the newest one of a person could not be read. It says nothing about
   another database (the practice site's, a test's). */
let top = 0, from = null;
export function newestSeen() { return top; }
function seen(c, rows) {
  if (c !== from) { from = c; top = 0; }
  (rows || []).forEach(function (r) { top = Math.max(top, Number(r && r.id) || 0); });
  return rows;
}

/** -> [task] (open tasks of that list). o: {me, mask}. */
export async function list(view, o) {
  const v = VIEWS.indexOf(view) === -1 ? "mine" : view;
  const c = await db();
  const rows = must(await c.rpc("my_tasks", { p_view: v })) || [];
  return decorate(seen(c, Array.isArray(rows) ? rows : [rows]), o);
}

export async function summary() {
  const c = await db();
  return must(await c.rpc("my_tasks_summary"));
}

async function notesFor(c, ids) {
  if (!ids.length) return {};
  const out = {};
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const rows = must(await c.from("task_notes").select("*").in("task_id", part)
      .order("created_at", { ascending: true }).order("id", { ascending: true }).range(0, 4999)) || [];
    rows.forEach(function (n) { (out[String(n.task_id)] = out[String(n.task_id)] || []).push(n); });
  }
  return out;
}

/** A project's tasks (open and done), newest request first, each with its notes. o: {me, mask, project}. */
export async function forProject(projectId, o) {
  const c = await db();
  const rows = must(await c.from("tasks").select("*").eq("project_id", idOf(projectId))
    .order("created_at", { ascending: false }).order("id", { ascending: false }).range(0, 999)) || [];
  seen(c, rows);
  const notes = await notesFor(c, rows.map(function (r) { return r.id; }));
  const p = (o && o.project) || null;
  const full = rows.map(function (r) {
    return Object.assign({}, r, { notes: notes[String(r.id)] || [], project: p ? { number: p.internalIDNumber || p.number, name: p.projectName || p.name,
      address: p.projectAddress || p.address, city: p.projectCity || p.city, lat: p.lat, lng: p.lng } : null });
  });
  return decorate(full, o);
}

/** One task from the tables (with its notes and project), or null when it is not readable (gone, or
    not this person's to see: the two answers are the same, so a link never tells which ids exist). */
export async function getOne(id, o) {
  if (!/^\d{1,15}$/.test(String(id))) return null;
  const c = await db();
  const rows = must(await c.from("tasks").select("*").eq("id", idOf(String(id)))) || [];
  if (!rows.length) return null;
  const r = seen(c, rows)[0];
  const notes = await notesFor(c, [r.id]);
  let project = null;
  if (r.project_id !== null && r.project_id !== undefined) {
    const pr = must(await c.from("projects").select(PROJECT_COLS).eq("id", r.project_id)) || [];
    project = pr[0] || null;
  }
  return (await decorate([Object.assign({}, r, { notes: notes[String(r.id)] || [], project: project })], o))[0];
}

/** The answer to an update never came: is the one that was sent with this key among the task's? */
export async function sentUpdate(taskId, key) {
  const c = await db();
  return !!(must(await c.from("task_notes").select("id").eq("task_id", idOf(taskId)).eq("source_key", "portal:" + key).range(0, 0)) || []).length;
}
/** The updates of one task, as they are stored; [] too for a task this person may not see. */
export async function updatesOf(id) {
  return (await notesFor(await db(), [idOf(id)]))[String(id)] || [];
}

function refusedComplete(e) {
  if (e && /already complete|already done|is done/i.test(String(e.message || ""))) e.complete = true;
  return e;
}

/** -> whatever add_task_note answers (the note, or {already: true}). */
export async function addNote(task, words, key) {
  const t = cleanNote(words);
  if (!t) throw Object.assign(new Error("Write an update first — or tap one of the phrases above."), { code: "22023", status: 400, own: true });
  if (t.length > NOTE_MAX) throw Object.assign(new Error("That update is too long — keep it under 2,000 characters."), { code: "22023", status: 400, own: true });
  const c = await db();
  try {
    return must(await atMost(c.rpc("add_task_note", { p_task_id: idOf(task.id), p_text: t, p_client_key: key || null })));
  } catch (e) { throw refusedComplete(e); }
}

/** list: [{taskId, key}] -> a Set of the keys an update was already written with (of the notes the caller reads). */
export async function keysWritten(list) {
  const want = (list || []).filter(function (x) { return x && /^\d{1,15}$/.test(String(x.taskId)) && /^[A-Za-z0-9._:-]{1,100}$/.test(String(x.key)); }).slice(0, 200);
  if (!want.length) return new Set();
  const c = await db();
  const rows = must(await c.from("task_notes").select("task_id, source_key")
    .in("task_id", Array.from(new Set(want.map(function (x) { return idOf(String(x.taskId)); }))))
    .in("source_key", want.map(function (x) { return "portal:" + x.key; }))) || [];
  return new Set(rows.map(function (r) { return String(r.source_key).slice(7); }));
}

/** -> the answer of complete_task: the task row, with `already: true` when someone else had completed it
    first (completed_by is not `me`, the caller's user id). The database still kept the closing words then,
    as a note of their own (once: a resend of the same words adds nothing) — the pages say so. */
export async function complete(task, note, me) {
  const n = cleanNote(note);
  if (n.length > NOTE_MAX) throw Object.assign(new Error("Keep the closing note under 2,000 characters."), { code: "22023", status: 400, own: true });
  const c = await db();
  let version = task.version;
  if (version === null || version === undefined) {
    const cur = must(await atMost(c.from("tasks").select("id, version, status").eq("id", idOf(task.id)), LOOK_MS)) || [];
    if (!cur.length) throw notFound("That task");
    version = cur[0].version;
  }
  const res = must(await atMost(c.rpc("complete_task", { p_id: idOf(task.id), p_version: version, p_note: n || null })));
  const row = Array.isArray(res) ? res[0] || null : res;
  return completedElsewhere(row, me) ? Object.assign({}, row, { already: true, noteKept: !!n }) : row;
}

/** Did someone else complete it first? (completed_by is the database's stamp of who did.) */
export function completedElsewhere(row, me) {
  const by = row && row.status === "done" && row.completed_by ? String(row.completed_by).toLowerCase() : "";
  return !!(by && me && by !== String(me).toLowerCase());
}

/** Open again (a versioned PATCH; the database clears completed_at / completed_by). */
export async function reopen(task) {
  const row = await versioned("tasks", idOf(task.id), task.version, { status: "open" });
  return row;
}

/** f: {title, description, category, subCategory, priority, assignedTo, dueDate, dueTime, projectId}.
    -> the new task row. A new task given to someone else is announced by the push function (drain). */
export async function create(f, me) {
  const made = newTaskRow(f, me);
  if (made.error) throw Object.assign(new Error(made.error), { code: "22023", status: 400, own: true });
  const c = await db();
  const rows = must(await atMost(c.from("tasks").insert(made.row).select("*"))) || [];
  if (!rows.length) throw new Error("The task was not created.");
  announce(made.row.assigned_to, me);
  return seen(c, rows)[0];
}
/** A task is with somebody else now: their notice goes out at once. For whoever learned it by looking, too: the answer
    of the send was lost, not the task. */
export function announce(to, me) { if (to && (!me || String(to) !== String(me.id))) drain(); }

/** The number of the newest task this person made (0: none), known before a new one is sent. */
export async function newestOfMine(me) {
  const c = await db();
  const rows = must(await c.from("tasks").select("id").eq("created_by", me.id).order("id", { ascending: false }).range(0, 0)) || [];
  return seen(c, rows).length ? Number(rows[0].id) : 0;
}

/** A device's clock may be this much ahead of the database's. */
const CLOCK_MS = 120000;
/** Was it made after all? f: what was sent. w: { after: what newestOfMine said before the send, or null when nobody knows;
    seen: newestSeen() before the send; since: when it went (this device's clock, ms) }. Nothing the page knew before counts;
    where the newest one is not known, neither does what is older than the send - by the time of the send, not of the look:
    the page may be opened again an hour later.
    It is the one that says what was sent, in every column. The same words for somebody else are another task. Only one that
    was changed since it was made (its version says so) is known by its title and project alone: a colleague had it already.
    -> the row, or null. */
export async function findCreated(f, me, w) {
  const made = newTaskRow(f, me), o = w || {};
  if (made.error) return null;
  const sent = Object.assign({ project_id: null }, made.row), known = Number(o.after) || 0, blind = o.after === null || o.after === undefined;
  const c = await db();
  let q = c.from("tasks").select("*").eq("created_by", me.id).gt("id", Math.max(known, Number(o.seen) || 0));
  if (blind) q = q.gte("created_at", new Date((Number(o.since) || Date.now() - 300000) - CLOCK_MS).toISOString());
  const rows = must(await q.order("id", { ascending: false }).range(0, 49)) || [];
  const has = function (r, k) { return sameValue(k === "title" ? String(r.title).trim() : r[k], sent[k]); };
  const all = function (r) { return Object.keys(sent).every(function (k) { return has(r, k); }); };
  return seen(c, [rows.find(all) || rows.find(function (r) { return Number(r.version) > 1 && has(r, "title") && has(r, "project_id"); }) || null])[0];
}

/** One task as it is stored, or null: gone, or not this person's to see. */
export async function row(id) {
  const c = await db();
  return seen(c, must(await c.from("tasks").select("*").eq("id", idOf(id))) || [])[0] || null;
}

/** The same for many: Map(number as text -> the row); one that is not in it is gone, or not this person's to see. */
export async function rowsOf(ids) {
  const c = await db(), out = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const rows = must(await c.from("tasks").select("*").in("id", ids.slice(i, i + 200).map(idOf))) || [];
    rows.forEach(function (r) { out.set(String(r.id), r); });
  }
  return out;
}

/** changes: {column: value}. A task given to somebody else is announced as a new one is. */
export async function update(id, version, changes, me) {
  const r = await versioned("tasks", idOf(id), version, changes);
  announce(changes.assigned_to, me);
  return r;
}

export async function remove(task) {
  const c = await db();
  const gone = must(await atMost(c.from("tasks").delete().eq("id", idOf(task.id)).eq("version", task.version).select("id"))) || [];
  if (gone.length) return;
  const now = await row(task.id);
  if (!now) return;                                        // somebody else was faster: it is deleted
  if (Number(now.version) === Number(task.version)) throw forbidden();
  throw conflict(now);
}

/** Fire-and-forget: the push function sends the new-task notices waiting in the outbox. Never
    throws, never waits for an answer the page needs (a task is never lost over a notice). */
export function drain() {
  try {
    Promise.resolve(db()).then(function (c) {
      if (!c || !c.functions || typeof c.functions.invoke !== "function") return null;
      return c.functions.invoke("push", { body: { op: "drain" } });
    }).then(function () { return null; }, function () { return null; });
  } catch (e) { /* a notice is a nicety */ }
}

/** Active people who can be given a task: [{id, name, role}] (never the DCR Agents account). */
export async function people() {
  const m = await listPeople();
  return Array.from(m.values()).filter(function (p) { return p.active && p.role !== "agents" && p.name; });
}

export { conflict };
