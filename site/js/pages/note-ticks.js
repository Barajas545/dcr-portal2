/* The box on a project note in the log views — the project's Activity and Open tasks, the Board's panel and Log History
   (DCR Desktop 2.26, migration 20261103000100_activity_checkoff; the owner's request of 2026-11-02).

   Anyone who may write notes (admin, manager, accountant, lead — can(me, "activity")) ticks any note off and
   takes a tick off again; the database adds the date and the name (rpc set_note_done through
   repo/activity.js setDone). The pages draw the box with map/activity.js checkHtml (a button carrying the
   note's id, version and state) and hand their list here once: a tap asks for the other state, the box
   waits (aria-disabled: a button that is disabled loses the keyboard) for the answer, and the page reads its lines again (changed). Someone else first: said
   in a toast and the page reads again. No answer (a minute at most): the note is looked at once - is it so, it went through;
   else that is said and the box is the person's again. Nothing typed is logged.

   On the project page (o.find) the message names the note and can take the tick back - "Undo", as in DCR Desktop 2
   (note_checks.py; DCR Desktop 2 docs/PORTAL-PARITY.md §2.3 A6): its words come as this person may see them. */

import * as activityRepo from "../repo/activity.js";
import { shortWords } from "../map/activity-view.js";
import { sayWhenSlow } from "./patience.js";
import { written } from "./kept-words.js";

const firstName = function (n) { return String(n || "").trim().split(/\s+/)[0] || ""; };
const gone = function (err) { return !!err && (err.code === "PT404" || err.status === 404); };
const GONE = "That note isn't on this project any more.";

/** Ask for the other state of one note and say what came of it. o as for wireTicks; quiet: say nothing when it went
    through (Undo). -> the line as it is now, or null. */
export async function tick(o, line, want, quiet) {
  const me = o.me ? o.me() : null, named = typeof o.find === "function", how = { mask: o.mask ? o.mask() : null, me: me && me.id };
  let now;
  try {
    now = (await sayWhenSlow(written(function () { return activityRepo.setDone({ id: line.id, version: line.version, done: !want }, want, how); },
      function () { return activityRepo.inState(line, want, how); }), function (t) { o.toast(t, "info"); })).row;
  } catch (err) {
    o.toast(err && err.not ? "It was not saved: try again." : err && err.maybe ? "No answer came: it may be saved. Look at the note again when you have signal."
      : !named ? o.errorText(err) : gone(err) ? GONE : err && err.code === "PT409" ? "Someone else changed that note just now — try again." : o.errorText(err), "error");
    if (gone(err) || (named && err && (err.code === "PT409" || err.not || err.maybe))) o.changed(null);
    return null;
  }
  if (now && now.already) {
    const who = firstName(now.done ? now.doneByName : named ? now.lastByName : "") || "Someone";
    o.toast(now.done ? who + " already ticked that off." : named ? who + " already took that tick off." : "That tick was already taken off.", "info");
  } else if (now && !quiet) {
    const words = named ? "“" + shortWords(now.logDescription) + "”" : "";
    if (!named) o.toast(now.done ? "✓ Ticked off" : "The tick is off", "ok");
    else if (!now.done) o.toast(words + " is not done any more.", "ok");
    else o.toast("Ticked off — " + words + ".", { kind: "ok", action: { label: "Undo", run: function () { tick(o, now, false, true); } } });
  }
  o.changed(now);
  return now;
}

/** Make a note a to-do, or not one any more (its author, or an admin). -> the line, or null. */
export async function markTodo(o, line, todo) {
  try {
    const now = await sayWhenSlow(activityRepo.setTodo(line, todo, { mask: o.mask() }), function (t) { o.toast(t, "info"); });
    o.toast("“" + shortWords(now.logDescription) + "” " + (now.todo ? "is a to-do now." : "is not a to-do any more."), "ok");
    o.changed(now);
    return now;
  } catch (err) {
    o.toast(gone(err) ? GONE : err && err.code === "PT409" ? "Someone else changed that note just now — here it is as it is now." : o.errorText(err), "error");
    if (gone(err) || (err && err.code === "PT409")) o.changed(null);
    return null;
  }
}

/** host: the list element; o: {me() -> the person, mask() -> the page's amount mask, changed(line),
    toast(text, kind), errorText(err), find(id) -> the line as it is shown (the project page: named messages)}. */
export function wireTicks(host, o) {
  if (!host || host.getAttribute("data-ticks") === "1") return;
  host.setAttribute("data-ticks", "1");
  host.addEventListener("click", async function (e) {
    const b = e.target.closest && e.target.closest("[data-tick]");
    if (!b || !host.contains(b) || b.disabled) return;
    e.preventDefault();
    if (b.getAttribute("aria-disabled") === "true") return;
    const was = b.getAttribute("data-done") === "1";
    b.setAttribute("aria-disabled", "true");
    b.classList.add("busy");
    const now = await tick(o, { id: b.getAttribute("data-tick"), version: Number(b.getAttribute("data-v")) }, !was);
    if (!now) { b.removeAttribute("aria-disabled"); b.classList.remove("busy"); }
  });
}
