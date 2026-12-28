/* The new-task form (the web version of the Access "Project Task Request", BLUEPRINT 3.3.7), shared by
   the tasks map ("New task here"), the project's Tasks tab and My Tasks.

   Who may give a task to whom is the database's rule (Q8): admin, manager and lead to anyone; field
   and the accountant to themselves or nobody (Desktop 2's rule); a view-only account creates nothing.
   The form only offers what the database would take. A task given to someone else writes its
   new-task notice into the outbox (the tasks trigger); the push function is then asked to send the
   phone notice (fire-and-forget) and DCR Agents 2 sends the e-mail when the owner turns that on.

   It is one deliberate tap, never autosaved: it creates a record and tells a person. What is typed is kept on this device
   until the task is created or the person throws it away; every new task is a thing of its own there (kept-words.js; DCR
   Desktop 2 docs/PORTAL-PARITY.md §6.3, §6.5). While it is created the boxes rest, and so they do as long as nobody knows
   whether it was: “Create task” then looks first, and makes it only if it is not there; “Start another” leaves it to be
   looked for. A slow answer holds nobody: once the page says that the signal is weak the form can be closed, and the answer,
   when it comes after all, touches nothing that was opened since. Once it is created the form holds nobody either: the
   list behind it is read by itself. It is drawn at once too: the projects to choose from come into it, and the people it may
   be for (until their names are here, or when they do not come: yourself, or nobody yet; a line under the box says so).

   openNewTask({me, project, pickProject, onCreated, over, key}) -> Promise<row|null>
     project:      the project it belongs to ({id, internalIDNumber, projectName, projectAddress,
                   projectCity}), fixed; or null with pickProject (a list of projects to choose from,
                   "No project" allowed);
     over:         the page's layers (pages/layers.js), where the page has them: the phone's Back closes the form and
                   nothing else, after a question when something is typed;
     key:          go on with this one (kept-words.js newTasks); else with the one that waits here, or a new one. */

import { esc, errorText, seesPrices, toast, D } from "./shell.js";
import * as tasksRepo from "../repo/tasks.js";
import { onNames } from "../repo/people.js";
import { CATEGORIES, SUB_CATEGORIES, PRIORITIES, PRIORITY_LABELS, assigneeChoices, canAssignAnyone, canCreate } from "../map/tasks.js";
import { switcherLabel } from "../map/projects.js";
import { shownWords } from "../map/shown-words.js";
import { companyToday } from "../common2.js";
import { kept, type, drop, send, again, sentHtml, onKept, newTasks, newTaskKey, judge, refused } from "./kept-words.js";
import { sayWhenSlow, comeIn, SLOW_MS } from "./patience.js";
import { fill, wayBack } from "./rows.js";
import { setFoot, keyboardPx, onView } from "./foot.js";

let open = null;

function options(list, chosen, blank) {
  return (blank ? '<option value="">' + esc(blank) + "</option>" : "") +
    list.map(function (v) { return '<option' + (v === chosen ? " selected" : "") + ">" + esc(v) + "</option>"; }).join("");
}

export function isOpen() { return !!open; }

/** Less room than this has no place for a title, a middle that scrolls and the buttons: the whole form scrolls then. */
const LOW_PX = 300;
// the boxes that are kept, by their ids
const KEEPS = ["tkName", "tkDesc", "tkAssign", "tkProject", "tkCat", "tkPri", "tkSub", "tkDue", "tkTime"];

export async function openNewTask(o) {
  const opts = o || {};
  const me = opts.me;
  if (!canCreate(me)) return null;
  if (open) open.close(null);              // (nothing waits between this and the new one: there are never two)
  const editor = canAssignAnyone(me);
  const project = opts.project || null;
  let projects = [], listed = !!project || !opts.pickProject;          // listed: the projects to choose from are here
  const ofJob = shownWords("project", seesPrices(me)), label = function (p) { return ofJob(switcherLabel(p)); };
  return new Promise(function (resolve) {
    const host = document.createElement("div");
    host.className = "tk-overlay";
    host.id = "tkOverlay";
    const where = project
      ? ofJob([project.internalIDNumber, project.projectName].filter(Boolean).join(" — ") + (project.projectAddress ? " · " + project.projectAddress : ""))
      : "";
    host.innerHTML =
      '<div class="tk-sheet" role="dialog" aria-modal="true" aria-labelledby="tkTitle">' +
        '<div class="tk-head"><div style="min-width:0"><div class="tk-title" id="tkTitle" tabindex="-1">New task</div>' +
          (where ? '<div class="tk-sub" id="tkWhere">' + esc(where) + "</div>" : "") + "</div>" +
          '<button type="button" class="tk-x" id="tkX" aria-label="Close">✕</button></div>' +
        '<form class="tk-body" id="tkForm" novalidate><div id="tkSents"></div>' +
          '<label class="tk-lab" for="tkAssign">Assign to' + (editor ? " *" : "") + "</label>" +
          '<select class="tk-in" id="tkAssign"><option value="">Loading…</option></select>' +
          '<div class="tk-kept" id="tkPeople" role="status" hidden><span></span> <button type="button" class="tk-link">Try again</button></div>' +
          '<label class="tk-lab" for="tkName">Task name *</label>' +
          '<input class="tk-in" id="tkName" maxlength="200" placeholder="What needs doing" autocomplete="off">' +
          '<label class="tk-lab" for="tkDesc">Description</label>' +
          '<textarea class="tk-in" id="tkDesc" rows="3" maxlength="4000" placeholder="Details about this task"></textarea>' +
          (project ? "" :
            '<label class="tk-lab" for="tkProject">Project</label>' +
            '<input class="tk-in" id="tkProject" list="tkProjects" placeholder="Number, name or address — or leave empty" autocomplete="off">' +
            '<datalist id="tkProjects"></datalist><div class="tk-kept" id="tkJobs" role="status" hidden><span></span> <button type="button" class="tk-link">Try again</button></div>') +
          '<div class="tk-row"><div><label class="tk-lab" for="tkCat">Category</label>' +
            '<select class="tk-in" id="tkCat">' + options(CATEGORIES, "", "—") + "</select></div>" +
            '<div><label class="tk-lab" for="tkPri">Priority</label><select class="tk-in" id="tkPri">' +
            PRIORITIES.map(function (p) { return '<option value="' + p + '"' + (p === "normal" ? " selected" : "") + ">" + PRIORITY_LABELS[p] + "</option>"; }).join("") +
            "</select></div></div>" +
          '<label class="tk-lab" for="tkSub">Sub-category</label>' +
          '<select class="tk-in" id="tkSub">' + options(SUB_CATEGORIES, "", "—") + "</select>" +
          '<div class="tk-row"><div><label class="tk-lab" for="tkDue">Due</label>' +
            '<input class="tk-in" id="tkDue" type="date" min="' + esc(companyToday()) + '"></div>' +
            '<div><label class="tk-lab" for="tkTime">Time</label><input class="tk-in" id="tkTime" type="time"></div></div>' +
          '<div class="tk-kept" id="tkKept" hidden><span></span> <button type="button" class="tk-link" id="tkEmpty">Start empty</button></div>' +
        "</form>" +
        '<div class="tk-msg" id="tkSay" role="status" aria-live="polite"></div>' +
        '<div class="tk-foot"><button type="button" class="tk-cancel" id="tkCancel">Cancel</button>' +
          '<button type="button" class="tk-go" id="tkGo">✓ Create task</button></div>' +
      "</div>";
    const last = wayBack(document.activeElement);
    document.body.appendChild(host);
    let busy = false, slow = false, sealed = false;      // sealed: it went, and nobody knows whether it is there
    let made = null, closed = false;                     // made: the row, once it is created
    const here = function () { return !!open && open.host === host; };
    // its own boxes only: the page behind it has ids too. The line is over the buttons, where it is always in view
    const byId = function (id) { return host.querySelector("#" + id); };
    function msg(kind, text) { const m = byId("tkSay"); if (!m || !here()) return; m.className = "tk-msg" + (kind ? " " + kind : ""); m.textContent = text || ""; fit(); }
    let layer = null;

    /* what is typed, on this device */
    const pid = project ? project.id : 0, waiting = newTasks(me, pid).find(function (w) { return !w.sent; });
    let key = opts.key || (waiting ? waiting.key : newTaskKey(me, pid)), mine = "";      // mine: its words as this window left them
    const was = kept(key);
    let wanted = String(was && was.f && was.f.tkAssign || "");           // whom it was for before: chosen again once the names are here
    // the newest task this person made, known before a new one goes (a lost answer: is there a newer one?)
    let newest = null;
    tasksRepo.newestOfMine(me).then(function (n) { newest = n; }, function () { /* asked again before the first send */ });
    function words() { return [byId("tkName").value.trim(), byId("tkDesc").value.trim()].filter(Boolean).join("\n"); }
    function boxes() {
      const f = {};
      KEEPS.forEach(function (id) { if (byId(id)) f[id] = byId(id).value; });
      f.tkAssign = f.tkAssign || wanted;
      return f;
    }
    let lostJob = "";                                    // the project it was for, when the list does not hold it now
    /** The project that is written in the box: by its line in the list, or by its number. */
    function jobOf(text) {
      const v = String(text || "").trim().toLowerCase();
      return v ? projects.find(function (p) { return label(p).toLowerCase() === v; }) || projects.find(function (p) { return String(p.internalIDNumber || "").toLowerCase() === v; }) || null : null;
    }
    /** The boxes as this device keeps them: of a project its id, never its words (they may hold an amount, and the person
        may not see prices any more when they come back). */
    function forDevice(f) {
      const p = jobOf(f.tkProject), id = p ? String(p.id) : f.tkProject ? "" : lostJob;
      return id ? Object.assign({}, f, { tkProject: "", job: id }) : f;
    }
    function keepForm() {
      if (!here() || sealed) return;
      const v = kept(key);
      if (v && !v.sent && v.t !== mine) key = newTaskKey(me, pid);          // (another window of this device has that one)
      mine = words();
      type(key, { t: mine, f: forDevice(boxes()), p: Number(pid) || 0 });
      keptLine(mine ? "Kept on this device until you create it." : "");
    }
    function keptLine(text) {
      const n = byId("tkKept");
      n.hidden = !text;
      n.querySelector("span").textContent = text;
      byId("tkEmpty").textContent = sealed ? "Start another" : "Start empty";
    }
    if (was && was.f) KEEPS.forEach(function (id) { if (byId(id) && id !== "tkAssign" && typeof was.f[id] === "string") byId(id).value = was.f[id]; });
    if (was) { mine = was.t; keptLine("This is what you typed before: it was not created yet."); }
    if (was && was.f && was.f.job && byId("tkProject")) lostJob = String(was.f.job);          // (its name comes with the list)
    /** The projects to choose from are here. */
    function drawJobs(list) {
      projects = list || [];
      listed = true;
      byId("tkProjects").innerHTML = projects.map(function (p) { return '<option value="' + esc(label(p)) + '"></option>'; }).join("");
      const p = lostJob ? projects.find(function (x) { return String(x.id) === lostJob; }) : null, empty = !byId("tkProject").value.trim();
      if (p && empty) byId("tkProject").value = label(p);
      if (lostJob && !p && empty) msg("err", "The project you picked for it before is not in the list now: pick it again, or leave it empty.");
      if (p || !empty) lostJob = "";
      if (kept(key) && !busy && !made) keepForm();                                             // (a project by its id, not by its words)
    }
    if (!listed) {
      comeIn(byId("tkJobs"), { read: opts.pickProject, take: drawJobs, open: here, box: byId("tkProject"),
        slow: "The signal is weak: the projects to choose from are still on their way.", none: "The projects to choose from did not come." });
    }
    byId("tkForm").addEventListener("input", keepForm);
    byId("tkForm").addEventListener("change", keepForm);
    /** The one that went stays as it is, or what is typed here is thrown away; the form is empty. */
    function empty() {
      const old = sealed ? "" : key;
      key = sealed ? newTaskKey(me, pid) : key;
      mine = lostJob = wanted = "";
      seal(false);
      byId("tkForm").reset();
      if (old) drop(old);
      drawSent();
      keptLine("");
      msg("", "");
      byId("tkName").focus();
    }
    byId("tkEmpty").addEventListener("click", empty);
    /** Another window of this device sent it, or threw it away; or a look found out how it ended. */
    const deaf = onKept(function (k, news) {
      drawSent();
      if (k !== key || busy || made || closed) return;
      const v = kept(key);
      if (news && news.end === "in") { created(news); return; }
      if (v && !sealed && !mine) { key = newTaskKey(me, pid); return; }       // (nothing was typed here: another window's words have that one)
      if (v && v.sent) { seal(true); return; }
      if (sealed) { seal(false); mine = v ? v.t : ""; if (v) msg("err", "It was not created: try again."); }
      if (!v && words()) { empty(); msg("", "It was created, or thrown away, in another window."); }
    });
    /** The new tasks that went from here before, and had no answer. */
    function drawSent() {
      fill(byId("tkSents"), newTasks(me, pid).filter(function (w) { return w.sent && w.key !== key; }).map(function (w) { return sentHtml(w.key, me); }).join(""), byId("tkName"));
    }
    byId("tkSents").addEventListener("click", function (e) {
      const b = e.target.closest("[data-again-for]");
      if (b) again(b.getAttribute("data-again-for"), me);
    });
    /** Something is typed: it may wait on this device, or go. */
    async function ask() {
      const modal = D().modal;
      if (typeof modal !== "function") return true;
      const r = await modal({ title: "Leave the new task?", message: "It is not created yet. It can wait on this device until you come back to it.",
        okText: "Keep it for later", altText: "Throw it away", cancelText: "Cancel", fields: [] });
      if (r === "alt") { deaf(); drop(key); }
      if (r === true) keepForm();                          // (another window may have taken its place on the device meanwhile)
      return r === true || r === "alt";
    }
    function close(v) {
      if (closed) return;
      if (layer && layer.isOpen()) { const l = layer; layer = null; close(v); l.done(); return; }
      closed = true;
      deaf();
      deafNames();
      document.removeEventListener("keydown", onKey, true);
      stopView();
      setFoot("new task", 0);
      host.remove();
      if (open && open.host === host) open = null;
      const back = last();
      try { if (back && back.focus) back.focus(); } catch (e) { /* */ }
      resolve(v || made);
    }
    /** May it be closed? Asked about when something is typed; over a slow send it may: the next opening looks first. */
    function mayLeave() {
      if (made || (sealed && !busy)) return true;        // it is created, or on its way: there is nothing to ask
      if (busy && !slow) return false;
      if (busy) { toast("It may still be saved. Your words are kept on this device.", "info"); return true; }
      return words() ? ask() : true;
    }
    /** ✕, Cancel, Esc, a tap beside it. */
    async function leave() { if (await mayLeave()) close(null); }
    function onKey(e) {
      if (document.querySelector(".dcr-mo.open")) return;
      const send = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === "Enter" || String(e.key).toLowerCase() === "s");
      if (e.key !== "Escape" && !send) return;
      e.preventDefault();
      e.stopPropagation();
      if (send) submit(); else leave();
    }
    /** While it is on its way nothing can be typed that would not be in it. */
    let from = null;
    function still(on) {
      Array.prototype.forEach.call(byId("tkForm").children, function (n) {
        if (n.id === "tkKept" || n.id === "tkSents") return;
        if (on) n.setAttribute("inert", ""); else n.removeAttribute("inert");
      });
    }
    function seal(on) {
      sealed = on;
      still(on);
      if (on) { keptLine("It may have been created: no answer came."); msg("err", "It may have been created: no answer came. “Create task” looks first, and makes it only if it is not there."); }
    }
    function rest(on) {
      const go = byId("tkGo");
      busy = on;
      if (!here()) return;
      if (on) { go.setAttribute("aria-disabled", "true"); keptLine(""); } else go.removeAttribute("aria-disabled");
      still(on || sealed);
      if (on) { from = byId("tkForm").contains(document.activeElement) ? document.activeElement : null; if (from) go.focus({ preventScroll: true }); }
      else if (from && !sealed && document.activeElement === go) from.focus({ preventScroll: true });
    }
    open = { host: host, close: close };
    if (opts.over) layer = opts.over.open({ name: "new task", close: function () { layer = null; close(null); }, mayClose: mayLeave });
    document.addEventListener("keydown", onKey, true);
    // a phone's keyboard lies over the page: the form ends where it begins, and the message with Undo stands on its buttons
    function fit() {
      const keys = keyboardPx();
      host.style.bottom = keys + "px";
      host.classList.toggle("low", window.innerHeight - keys < LOW_PX);
      const say = byId("tkSay").getBoundingClientRect(), foot = byId("tkGo").parentNode.getBoundingClientRect(), under = window.innerHeight - keys - foot.bottom;
      setFoot("new task", !foot.height ? 0 : under < 80 ? Math.max(keys, window.innerHeight - say.top) : keys);      // (a card in the middle of a wide screen has room under it)
    }
    const stopView = onView(fit);
    fit();
    host.addEventListener("click", function (e) { if (e.target === host) leave(); });
    byId("tkX").addEventListener("click", leave);
    byId("tkCancel").addEventListener("click", leave);
    byId("tkForm").addEventListener("submit", function (e) { e.preventDefault(); submit(); });
    byId("tkGo").addEventListener("click", submit);
    // a mouse: straight into the name; a phone: the sheet itself (its title is read out), so the keyboard
    // does not cover the form before the person has seen it (as My Tasks does)
    setTimeout(function () {
      const fine = !!(window.matchMedia && window.matchMedia("(pointer: fine)").matches);
      const n = fine ? byId("tkName") : byId("tkTitle");
      if (n) n.focus({ preventScroll: !fine });
    }, 30);

    /** Whom it may be for. A name that was chosen meanwhile, or before, stays chosen. */
    function drawPeople(people) {
      if (closed) return;
      const sel = byId("tkAssign"), cur = sel.value || wanted, list = assigneeChoices(me, people);
      sel.innerHTML = (editor ? '<option value="">Choose who it is for…</option>' : "") +
        list.map(function (p) {
          const self = String(p.id) === String(me.id);
          return '<option value="' + esc(p.id) + '"' + (!editor && self ? " selected" : "") + ">" + esc(p.name + (self ? " (you)" : "")) + "</option>";
        }).join("") + '<option value="-">Nobody yet (unassigned)</option>';
      if (cur && Array.prototype.some.call(sel.options, function (x) { return x.value === cur; })) { sel.value = cur; wanted = ""; }
    }
    const self = function () { drawPeople([{ id: me.id, name: me.name || "You", role: me.role, active: true }]); };
    let deafNames = function () {};
    // (who gives a task to nobody else needs nobody's name)
    if (!editor) self();
    else {
      deafNames = onNames(comeIn(byId("tkPeople"), { read: tasksRepo.people, take: drawPeople, open: here, box: byId("tkAssign"), without: self,
        slow: "The signal is weak: the other people's names are still on their way.", none: "The other people's names did not come." }));
    }
    byId("tkAssign").addEventListener("change", function () { wanted = ""; });
    drawSent();

    /** What is needed to look for it, should its answer get lost: known before it goes. */
    async function how(form) {
      if (newest === null) {
        newest = await Promise.race([tasksRepo.newestOfMine(me).catch(function () { return null; }), new Promise(function (r) { setTimeout(function () { r(null); }, SLOW_MS); })]);
      }
      const before = tasksRepo.newestSeen();
      return { form: form, after: newest === null ? null : Math.max(newest, before), seen: before };
    }
    /** The answer came after the form was closed: the lists hear it, and nothing that was opened since is touched. */
    function late(r, name) {
      if (r.end === "in") { toast("The task " + name + " was created.", "ok"); tellPage(r.row); }
      else if (r.end === "maybe" || r.end === "wait") toast("The task " + name + " may have been created: no answer came. Your words are kept on this device.", "error");
      else if (r.end === "no" && refused(r.err)) judge(me, { no: { [key]: "Your account may not create this task." } });
      else toast("The task " + name + " was not created. Your words are kept on this device." + (r.end === "no" ? " " + errorText(r.err) : ""), "error");
    }
    /** It is created. r: how it ended (row, looked: a look found it; sent). */
    function created(r) {
      const row = r.row, sel = byId("tkAssign"), to = r.sent.form.assignedTo, now = row.assigned_to || null, other = to && String(to) !== String(me.id);
      made = row;
      busy = false;
      still(true);
      byId("tkKept").hidden = true;
      const nameOf = function (id) { const x = Array.prototype.find.call(sel.options, function (n) { return n.value === String(id); }); return x ? x.textContent : "somebody else"; };
      msg("ok", r.looked && String(now || "") !== String(to || "")
        ? "It was created, and it was changed since: " + (now ? "it is with " + nameOf(now) + " now." : "it has no name on it now.")
        : (r.looked ? "It was saved. " : "") + (other ? "Task created for " + nameOf(to) + " — it is on their My Tasks now (and on their phone, if reminders are on)." : "Task created."));
      setTimeout(function () { close(row); }, 900);
      tellPage(row);
    }

    /** The list behind the form is read again by itself: nobody waits for it here. */
    function tellPage(row) { if (opts.onCreated) Promise.resolve().then(function () { return opts.onCreated(row); }).catch(function () { /* the page refreshes on its own too */ }); }

    async function submit() {
      if (busy || made) return;
      if (sealed) { go(null); return; }
      const sel = byId("tkAssign");
      const who = sel.value;
      if (!who) { msg("err", "Choose who this task is for — or “Nobody yet”."); sel.focus(); return; }
      const name = byId("tkName").value.trim();
      if (!name) { msg("err", "Give the task a name."); byId("tkName").focus(); return; }
      let projectId = project ? project.id : null;
      if (!project && byId("tkProject")) {
        if (!listed && (byId("tkProject").value.trim() || lostJob)) { msg("err", "The projects to choose from did not come yet: wait for them, or leave the project empty."); byId("tkProject").focus(); return; }
        if (byId("tkProject").value.trim()) {
          const hit = jobOf(byId("tkProject").value);
          if (!hit) { msg("err", "Pick the project from the list (or leave it empty)."); byId("tkProject").focus(); return; }
          projectId = hit.id;
        }
      }
      const form = {
        title: name, description: byId("tkDesc").value, category: byId("tkCat").value, subCategory: byId("tkSub").value,
        priority: byId("tkPri").value, assignedTo: who === "-" ? null : who, dueDate: byId("tkDue").value, dueTime: byId("tkTime").value,
        projectId: projectId,
      };
      go(form);
    }
    /** form: what is created; null: the one that went before and had no answer. */
    async function go(form) {
      const name = "“" + String(form ? form.title : kept(key) && kept(key).sent ? kept(key).sent.form.title : "") + "”";
      slow = false;
      if (form) keepForm();
      rest(true);
      msg("", form ? "Creating…" : "Looking whether it was created…");
      // (from the press on: what is needed to look for it may take as long as the send)
      const weak = function (w) { slow = true; msg("", w + " You can close this and go on."); };
      const r = await sayWhenSlow((async function () { return send(key, me, { how: form ? await how(form) : null, say: weak }); })(), weak);
      if (!here()) { late(r, name); return; }
      if (r.end === "in") { created(r); return; }
      sealed = r.end === "maybe" || r.end === "wait";
      rest(false);
      if (sealed) { seal(true); return; }
      if (r.end === "none") return;
      if (r.end === "no" && refused(r.err)) { close(null); judge(me, { no: { [key]: "Your account may not create this task." } }); return; }
      mine = words();
      keptLine("Kept on this device until you create it.");
      msg("err", r.end === "back" ? "It was not created: try again." : errorText(r.err));
    }
  });
}
