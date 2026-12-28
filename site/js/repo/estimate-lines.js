/* The names of a project's estimate lines, for a task that belongs to one (DCR Desktop 2 docs/PORTAL-PARITY.md §2.5 T4;
   Desktop 2's fetch_project_items): everybody signed in may read them, never a price or a quantity. Fetched when the
   list is asked for, so a page that only shows tasks does not load it. */

import { db, must, idOf, pageAll } from "./_db.js";
import { estimateName, estimateOrder } from "../map/estimates.js";

/** -> [{id, group, name, estimate}], in the order of the Estimates tab. mask: these words are read outside the estimate
    (map/shown-words.js "line elsewhere"). */
export async function linesOf(projectId, mask) {
  const say = typeof mask === "function" ? mask : String;
  const pid = idOf(projectId);
  const [ests, items] = await Promise.all([
    pageAll(function (c) { return c.from("estimates").select("id, project_id, number, kind, co_number, name, status, archived_at, deleted_at").eq("project_id", pid).order("id", { ascending: true }); }),
    pageAll(function (c) { return c.from("estimate_items").select("id, estimate_id, name, group_name, sort, deleted_at").eq("project_id", pid).order("id", { ascending: true }); }),
  ]);
  const of = {}, order = {};
  ests.filter(function (e) { return !e.deleted_at && !e.archived_at; }).sort(estimateOrder).forEach(function (e, i) { of[e.id] = say(estimateName(e)); order[e.id] = i; });
  return items.filter(function (i) { return !i.deleted_at && i.estimate_id in of; }).sort(function (a, b) {
    return order[a.estimate_id] - order[b.estimate_id] || Number(a.sort || 0) - Number(b.sort || 0) || Number(a.id) - Number(b.id);
  }).map(function (i) { return { id: i.id, group: say(i.group_name || ""), name: say(i.name || ""), estimate: of[i.estimate_id] }; });
}

/** One line by its number (the project's list is not here yet, or its estimate is archived): the same shape, or null. */
export async function lineOf(id, mask) {
  const say = typeof mask === "function" ? mask : String;
  const c = await db();
  const i = (must(await c.from("estimate_items").select("id, estimate_id, name, group_name").eq("id", idOf(id))) || [])[0];
  return i ? { id: i.id, group: say(i.group_name || ""), name: say(i.name || ""), estimate: "" } : null;
}
