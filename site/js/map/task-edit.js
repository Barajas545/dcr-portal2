/* Changing a task (DCR Desktop 2 docs/PORTAL-PARITY.md §2.5 T4, T5): the boxes of the sheet and the columns behind them,
   whom a person may give it to, what is wrong with it, and the words of a clash. DCR Desktop 2's own form is
   dcrdesk/ui/pages/dashboard_dialogs.py TaskDialog; the order of saves and questions is map/merge.js.

   A row here is a task as the database keeps it (project_id, assigned_to …), never the page's masked copy: a box holds
   what is stored, or - when what is stored holds an amount this person may not see (§5.4) - nothing that can be changed
   (locked): it is shown with the amount hidden and never sent.

   Pure module. */

import { PRIORITIES, PRIORITY_LABELS, DESC_MAX, PHOTO_FOOT, RECUR_FOOT, canAssignAnyone, dayText, timeText, withoutFooter } from "./tasks.js";
import { shownWords, wordsAsTyped } from "./shown-words.js";

/** The columns of the sheet, in its order, with the words a clash calls them. */
export const FIELDS = Object.freeze(["title", "description", "project_id", "estimate_item_id", "category", "sub_category", "priority", "assigned_to", "due_date", "due_time"]);
export const LABELS = Object.freeze({ title: "Title", description: "Description", project_id: "Project", estimate_item_id: "Estimate line", category: "Category",
  sub_category: "Sub-category", priority: "Priority", assigned_to: "Assigned to", due_date: "Due date", due_time: "Due time", status: "Status" });
const WORDS = ["title", "description", "category", "sub_category"];
/** DCR Desktop 2's own limits; a longer title that is there already may stay as long as it is. */
export const TITLE_MOST = 255, SUB_MOST = 200, CATEGORY_MOST = 200;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = function (v) { return v === null || v === undefined ? "" : String(v); };
const lf = function (v) { return text(v).replace(/\r\n?/g, "\n"); };

/** The lines the agents wrote into a description to find it again (a shoot's, a recurring task's): never in the box,
    and there again when the words are saved. */
function footOf(desc) { return lf(desc).split("\n").map(function (l) { return l.trim(); }).filter(function (l) { return PHOTO_FOOT.test(l) || RECUR_FOOT.test(l); }).join("\n"); }
const wordsOf = function (desc) { return footOf(desc) ? withoutFooter(desc) : lf(desc); };

/** What the boxes show for a row: everything as text. */
export function boxesOf(row) {
  const r = row || {}, out = {};
  FIELDS.forEach(function (k) { out[k] = lf(r[k]); });
  out.description = wordsOf(r.description);
  out.priority = PRIORITIES.indexOf(out.priority) !== -1 ? out.priority : "normal";
  out.due_date = DAY.test(out.due_date) ? out.due_date : "";
  out.due_time = out.due_date && /^\d{2}:\d{2}/.test(out.due_time) ? out.due_time.slice(0, 5) : "";
  return out;
}

/** A box's words as the column takes them. */
export function columnOf(field, box) {
  const t = lf(box);
  if (field === "title" || field === "category" || field === "sub_category") return t.replace(/\s+/g, " ").trim() || null;
  if (field === "description") return t.trim() || null;
  if (field === "project_id" || field === "estimate_item_id") return /^\d+$/.test(t) ? Number(t) : null;
  if (field === "priority") return PRIORITIES.indexOf(t) !== -1 ? t : "normal";
  if (field === "due_time") return /^\d{2}:\d{2}$/.test(t) ? t + ":00" : null;
  return t || null;
}

/** The changes to save: of the boxes that were touched, those that say something else than the row did when it was
    opened, or than it does now (a box put back to what it was is a change when somebody else changed it meanwhile). */
export function changesOf(boxes, touched, base, now) {
  const was = boxesOf(base), is = boxesOf(now || base), out = {};
  FIELDS.forEach(function (k) {
    if (!touched[k]) return;
    const to = columnOf(k, boxes[k]);
    if (text(to) === text(columnOf(k, was[k])) && text(to) === text(columnOf(k, is[k]))) return;
    const foot = k === "description" ? footOf((now || base || {}).description) : "";
    out[k] = foot ? [to, foot].filter(Boolean).join("\n\n") : to;
  });
  // the line belongs to the project, the time to the day: they leave together. The line goes even when the row has none:
  // somebody may give it one of the old project meanwhile, and the database takes no line of another project. Only a line
  // picked here goes with the new project
  if ("due_date" in out && out.due_date === null && columnOf("due_time", is.due_time) !== null) out.due_time = null;
  if ("project_id" in out) out.estimate_item_id = touched.estimate_item_id ? columnOf("estimate_item_id", boxes.estimate_item_id) : null;
  return out;
}
/** The project and its estimate line are one question of a clash (map/merge.js). */
export const PAIR = Object.freeze(["project_id", "estimate_item_id"]);

/** What is wrong with the boxes, or null: { field, say }. */
export function problemOf(boxes, me, row) {
  if (!text(columnOf("title", boxes.title))) return { field: "title", say: "Say what needs to be done." };
  const most = Math.max(TITLE_MOST, text(row && row.title).length);
  if (columnOf("title", boxes.title).length > most) return { field: "title", say: "Keep the title under " + most + " characters." };
  if (lf(boxes.description).trim().length > Math.max(DESC_MAX, text(row && row.description).length)) return { field: "description", say: "Keep the description under 4,000 characters." };
  if (boxes.due_time && !boxes.due_date) return { field: "due_time", say: "Pick the due day first." };
  if (text(columnOf("sub_category", boxes.sub_category)).length > SUB_MOST) return { field: "sub_category", say: "Keep the sub-category under " + SUB_MOST + " characters." };
  const may = assignRule(me, row);
  if (!may.any && may.taken && String(boxes.assigned_to) === String(row.assigned_to)) return { field: "assigned_to", say: "Somebody else has this task: take it back, or leave it without a name, to change it." };
  return null;
}

/** Whom this person may put on the task. any: everybody; else themselves, `nobody` when the task may be left without a
    name (only one they made), `taken`: it is with somebody else now, who cannot stay on it when they save. */
export function assignRule(me, row) {
  if (canAssignAnyone(me)) return { any: true, nobody: true, taken: false };
  const r = row || {}, my = function (id) { return !!id && !!me && String(id) === String(me.id); };
  return { any: false, nobody: my(r.created_by) || !r.assigned_to, taken: !!r.assigned_to && !my(r.assigned_to) };
}

/** The boxes that hold an amount this person may not see: { title: true, … }. */
export function lockedBoxes(row, prices) {
  const out = {};
  WORDS.forEach(function (k) { if (!wordsAsTyped("task", (row || {})[k], prices)) out[k] = true; });
  return out;
}

/** "Walls · Shear walls": an estimate line in one line (names come as the page may show them). */
export function lineLabel(item) {
  const tidy = function (v) { return text(v).replace(/\s+/g, " ").trim(); };
  const group = tidy(item && item.group), name = tidy(item && item.name);
  return [group && group.toLowerCase() !== name.toLowerCase() ? group : "", name].filter(Boolean).join(" · ") || "Estimate line";
}

/** A value in words, for "Sam saved …" and for the two buttons of a clash. names: { person(id), project(id), line(id) }.
    own: it is what this person typed here: shown as it was typed (an amount is hidden in what comes from the database). */
export function sayValue(field, value, o) {
  const v = value === null || value === undefined ? "" : value, n = o.names || {};
  if (field === "assigned_to") return v ? (n.person && n.person(v)) || "Someone" : "Unassigned";
  if (field === "project_id") return v ? (n.project && n.project(v)) || "Another project" : "No project";
  if (field === "estimate_item_id") return v ? (n.line && n.line(v)) || "Another line" : "No estimate line";
  if (field === "due_date") return v ? dayText(String(v), o.today) : "No due date";
  if (field === "due_time") return v ? timeText(v) : "No time";
  if (field === "priority") return PRIORITY_LABELS[v] || "Normal";
  if (field === "status") return v === "done" ? "Done" : "Open";
  const words = field === "description" ? wordsOf(v) : v;
  return (o.own ? text(words) : shownWords("task", o.prices)(words)) || "—";
}
