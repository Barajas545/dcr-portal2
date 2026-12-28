/* DCR Employee Portal 2 service worker (BLUEPRINT 2.2.6). The name of its cache is the site's version: it stands first,
   because this worker reads it out of the published copy of this file at every page load (versionOnline). */
const CACHE = "dcr-portal2-v13";
const PREFIX = "dcr-portal2-";

/* What it keeps and never keeps, and why each name was taken.

   - Cache CACHE. On activate it deletes only OTHER "dcr-portal2-*" caches: never the old
     portal's "dcr-portal-*", nor the takeoff copy's "ptt-web-*", nor anything else on the device.
   - Never touches takeoff/ (the takeoff app's copy: its own worker keeps it; see v5 below).
   - Network FIRST for the site's own pages and files, and never longer than 2.5 seconds when this phone has them
     (v13: ONE VERSION PER PAGE LOAD, below). A copy is kept under its path only, never with a query string: an address such as
     "index.html?email=…&password=…" (a sign-in form sent by the browser itself) is never stored,
     and a page with ?id= falls back to its one kept copy. The pinned CDN libraries (exact versions,
     scoped packages included: @supabase/supabase-js@2.117.2) are kept and used first.
   - Never touches *.supabase.co (data, sign-in, Storage, Realtime) and never a non-GET request.
   - Phone reminders (P3, BLUEPRINT 3.3.8): "push" shows {title, body, url, tag} from the Edge Function
     "push"; "notificationclick" opens or focuses that page, and only a page of this site (same origin,
     inside this worker's scope): anything else in a payload opens the home page instead.
   v2 (P3): the push handlers and the task pages; a new name so every installed copy takes them.
   v3 (P6): My Assistant (a phone page) and the home page's new cards. The admins' pages (the DCR Agents 2
   console, about 600 KB of scripts, and Assistants) are not kept ahead on every crew phone: they are kept
   as they are opened, like any page.
   P5a keeps "dcr-portal2-v3" (pages are network first, so nothing goes stale): the Estimate and Takeoffs tabs'
   files and the two printed pages join the list (the next install keeps them; activate deletes only OTHER
   names). The progress chart (pm.html, report-pm.html) is kept as it is opened, like the admins' pages.
   A new name must never cost a phone its offline libraries: install also keeps supabase-js (PINNED_PRECACHE),
   and activate copies every pinned CDN file an older "dcr-portal2-*" cache held into the new one BEFORE
   that cache is deleted (the visit that installs the new worker is still served by the old one, so it
   never fetches them itself). tests/core-sw.test.mjs runs both.
   Part 3 (owner 2026-10-24) keeps "dcr-portal2-v3" the same way: the shared New Project dialog (the Board's and the
   project page's), its OneDrive folder step, the admin page's Access switches and the project picture's maker join
   the list; the Expenses tab's cost dialog and form rules (money code) stay out of it, as the money tabs do.
   Part 4 (the Files tab's OneDrive part, owner 2026-10-24) keeps "dcr-portal2-v3" the same way: its broker module,
   its rules and the uploader join the list (project.html loads them); the admin's self-test (js/pages/
   onedrive-selftest.js, loaded only when an admin clicks it on the test project) stays out of it, as the admins'
   pages do. Nothing of OneDrive is kept for offline use but the code: no listing, link or upload address.
   The plan buttons (owner 2026-10-26) keep "dcr-portal2-v3" the same way: their rules and the slot filler join the
   list (Search, the project page and the home page load them); no plans_for answer is ever kept.
   The Plans Library (owner 2026-10-26) keeps "dcr-portal2-v3" the same way: its page, its rules, the library, its
   download worker and the hand-over to the takeoff app join the list, so the page opens offline from a cold start. The
   saved plans themselves live in the site's private file system (js/plan-library.js), never in this cache; no
   plans_list answer or download link is ever kept here. The library's project pictures (owner 2026-10-27) keep
   "dcr-portal2-v3" the same way: their module joins the list; the pictures themselves live in IndexedDB
   (js/plan-pictures.js), never here - Storage is never cached. The contact pictures (the Books program, release A3) keep
   "dcr-portal2-v3" the same way: Search draws them, so the avatar and its signing module join the list (no money code:
   the contact card, which changes a contact, is fetched when it is opened and stays out of it, as the money pages do);
   the pictures themselves are signed Storage addresses, never kept here. The Accounting page (the Books program, release
   B: books-home.html and its money-message modules - the ask and tell panels, the template editor) stays OUT of the
   list, as every money page does: Home only names it (its card) and reads its "N to do" through a dynamic import, so no
   money code is ever kept ahead on a crew phone; the list and "dcr-portal2-v3" are unchanged.
   v4 (check-off notes, DCR Desktop 2.26 - the owner's request of 2026-11-02): the three log views draw a box on every
   note and tick it through set_note_done (js/pages/note-ticks.js joins the list; the map and repo modules they share
   changed): a new name, so every installed copy takes the new log code at once instead of on its next visit; activate
   carries the pinned libraries over as before.
   v5 (the takeoff app inside the portal on a phone or tablet - owner decision Q4, 2026-11-04): the portal's own copy of
   takeoff-web lives at takeoff/ (tools/vendor-takeoff.mjs) with its OWN service worker (takeoff/sw.js, scope takeoff/,
   caches "ptt-web-*"), and this worker never answers, keeps or serves anything under takeoff/ (TAKEOFF below) - not
   even on a first visit, when the frame's page is still this worker's (scope "./" covers it) until takeoff's worker
   has installed: kept here, the copy's files would sit in "dcr-portal2-*" beside the ones its own worker keeps, and an
   offline start could mix two versions of one program. The two workers' caches stay apart (each deletes only its own
   names). The frame (js/plan-frame.js) joins the list; the takeoff copy itself never does. A new name, so every
   installed copy takes the pass-through and the plan pages' new routing at once.
   v6 (the shoot schedule - the photographer screen program, P3, owner decisions of 2026-11-09): shoots.html, its styles,
   its page module and its rules (repo/photo.js, map/photo.js, map/shoots.js) join the list, so a photographer's phone
   opens a reminder's link (shoots.html?shoot=<id>) from a cold start; the top bar (common2.js: the Shoot schedule entry),
   Home (its card) and My Tasks ("Open in shoot schedule") changed too: a new name, so every installed copy takes them at
   once. Only the code is kept: no answer of the database (the mirror, the changes, the photo team) is ever kept here.
   v7 (the photo files - the photographer screen program, P5b: completion and the Ready for marketing list): the shoot
   sheet's Files section and the Ready view's modules (repo/photo-files.js, map/photo-files.js and its generated words
   map/photo-words.js, pages/shoots-files.js) join the list, so a marketing member's phone opens the push notice's link
   (shoots.html?ready=<id>) from a cold start; shoots.html (the fourth view), its styles, the Access tab and Home (the
   Ready badge) changed too. Never published on its own: it goes out with v8.
   v8 (the photo files in the Office OneDrive - DCR Desktop 2 docs/PHOTO-FILES-ONEDRIVE.md, cited OD): the shared cases
   version 31's words, the OneDrive edition's Files lines, Open in OneDrive, the access lines, the Access tab's
   Microsoft account and sharing line (photo_drive_overview), shoots.html's connect-src naming the OneDrive host the
   project pages already name; the phone's hand-in modules (photo-send.js and its hash worker, OD §11.3) join the list
   under this same name, as they go out with it. A new name, so every installed copy takes them at once. Still only the
   code: no status, list, OneDrive link or upload address is ever kept here.
   v9 (the job's place and the files icon on the shoot schedule - DCR Desktop 2 docs/PHOTO-SHOOT-EDITS.md §1.4, §1.6, the
   owner's request of 2026-11-16): the shoot sheet's place block and By job's header (the address and the job's picture,
   read live), the rows' files icon; the pictures' module (js/shoot-pictures.js) joins the list. A new name, so every
   installed copy takes them at once. Still only the code: no address, picture or rollup is ever kept here - the
   pictures live in the page's memory as blob: URLs, never in this cache, and Storage is never cached.
   v10 (adding, removing and bringing back shoots - DCR Desktop 2 docs/PHOTO-SHOOT-EDITS.md §2, step 2 of the owner's
   request of 2026-11-16): shoots.html's Add a shoot, the Add, Remove and Bring back sheets, the box of the adds waiting
   and their styles and rules (no new file: the page's own changed). A new name, so every installed copy takes them at
   once. Still only the code: no change, shoot, address or picture is ever kept here.
   v11 (plans for everyone signed in - IM step 5, the owner's decisions D1-D8 of 2026-12-19): the 📐 menu, the Plans
   Library and the Floor Plans card for every active person but the agents account, prices shown, names as typed;
   saves back by the upload switch (view-only never); .takeoff and .pdfnotes files on the Files page for everyone who
   sees the files there; the BOOT-1 words of a takeoff page that never starts (no new file: the modules and the pages
   changed). A new name, so every installed copy takes them at once (live is v10; v11 was never published). Still only
   the code: no plan, save or name is ever kept here.
   v12 (an admin's assistant reads the company's records - DCR Desktop 2 docs/ADMIN-ASSISTANT.md, the owner's request of
   2026-12-26): My Assistant's tables, cards to tap, progress line and words (no new file: the page, its map and repo
   modules and repo/tasks.js changed; the Assistants page with the switch and the look-up log is still not kept). A new
   name, so every installed copy takes them at once. Still only the code: no question, answer, table or look-up is ever
   kept here.
   v13 (the project page is Desktop's - DCR Desktop 2 docs/PORTAL-PARITY.md, step PP1): the tabs' module, the rights, Back
   and the weak signal's words join the list, with the header, the sections beside the page, a phone's bar and the keys, and this worker decides once per page load, not file by file (§6.4, below).
   From v13 on every publish that changes a file of the site takes a new name: two versions under one name could be
   mixed in one page load, which is what the name is there to prevent (tools/publish.mjs refuses it). */
// Every page below with every file it loads (its stylesheets and its whole static import graph:
// tests/core-sw.test.mjs checks it), so the installed app also opens offline from a cold start (a
// phone that lost signal before it ever opened that page).
const SHELL = [
  "./", "index.html", "dashboard.html", "change-password.html", "settings.html",
  "board.html", "project.html", "search.html", "logs.html", "capture.html", "report-journal.html",
  "timesheet.html", "timesheet-mobile.html", "timesheet-manager.html", "timesheet-batch.html", "report-timecard.html", "admin.html",
  "my-tasks.html", "tasks-map.html", "my-assistant.html",
  "css/styles.css", "css/tasks.css", "manifest.json",
  "js/config.js", "js/sb.js", "js/kept.js", "js/common2.js", "js/live.js", "js/money-mask.js", "js/upload-queue2.js",
  "js/install.js", "js/push2.js", "js/timesheet-pdf.js",
  "js/shell/index.js", "js/shell/dashboard.js", "js/shell/settings.js", "js/shell/change-password.js",
  "js/repo/_db.js", "js/repo/activity.js", "js/repo/agents.js", "js/repo/assistant.js", "js/repo/employees.js", "js/repo/files.js", "js/repo/journal.js",
  "js/repo/people.js", "js/repo/projects.js", "js/repo/search.js", "js/repo/tasks.js", "js/repo/timesheets.js",
  "js/map/activity.js", "js/map/agents.js", "js/map/assistant.js", "js/map/files.js", "js/map/geo.js", "js/map/journal.js", "js/map/legacy.js", "js/map/pacific.js",
  "js/map/projects.js", "js/map/search.js", "js/map/status.js", "js/map/tasks.js", "js/map/timesheets.js",
  "js/pages/shell.js", "js/pages/admin.js", "js/pages/board.js", "js/pages/board-model.js", "js/pages/capture.js",
  "js/pages/journal-sync.js", "js/pages/logs.js", "js/pages/my-tasks.js", "js/pages/my-assistant.js", "js/pages/project.js", "js/pages/project-files.js",
  "js/pages/project-journal.js", "js/pages/project-log.js", "js/pages/project-mailing.js", "js/pages/project-overview.js",
  "js/pages/project-tasks.js", "js/pages/report-journal.js", "js/pages/report-timecard.js", "js/pages/search.js",
  "js/pages/task-form.js", "js/pages/tasks-map.js", "js/pages/timesheet.js", "js/pages/timesheet-batch.js",
  "js/pages/timesheet-manager.js", "js/pages/timesheet-mobile.js", "js/pages/ts-shared.js", "js/pages/uploads.js",
  // the project page's shell (DCR Desktop 2 docs/PORTAL-PARITY.md, PP1): its tabs, the rights, Back, a weak signal
  "js/map/project-tabs.js", "js/map/rights.js", "js/map/shown-words.js", "js/pages/layers.js", "js/pages/patience.js",
  // … its header, the side sections, a phone's bar and "+", photo and voice notes on every tab, the menu, the keys
  "js/pages/project-head.js", "js/pages/side-panel.js", "js/pages/thumb-bar.js", "js/pages/capture-bar.js", "js/pages/menu.js", "js/pages/foot.js",
  "js/map/phone.js", "js/map/project-links.js", "js/map/keys.js", "js/picture-files.js",
  // … Activity and Open tasks in full: their rules, the sheet a task is changed in, what was typed and not sent, two
  // people's saves, a task's estimate line by its name
  "js/map/activity-view.js", "js/map/note-steps.js", "js/map/task-edit.js", "js/map/merge.js", "js/map/sent-words.js", "js/repo/estimate-lines.js",
  "js/pages/rows.js", "js/pages/kept-words.js", "js/pages/task-acts.js", "js/pages/task-edit.js", "js/pages/sheet.js",
  // P5a: the read-only Estimate and Takeoffs tabs of project.html and their printed pages
  "report-estimate.html", "report-takeoff.html", "css/estimates.css", "js/repo/estimates.js", "js/map/estimates.js", "js/map/takeoffs.js",
  "js/pages/est-render.js", "js/pages/project-estimate.js", "js/pages/project-takeoffs.js", "js/pages/report-estimate.js", "js/pages/report-takeoff.js",
  // Part 3: New Project (board.html, project.html), the Access tab (admin.html), the project picture
  "js/pages/new-project.js", "js/repo/onedrive.js", "js/map/access.js", "js/thumb-prep.js",
  // Part 4: the Files tab's OneDrive part (its rules and the uploader; the broker module is listed above)
  "js/map/onedrive.js", "js/onedrive-upload.js", "js/scrub-money.js",
  // the plan buttons and the Floor Plans card (owner 2026-10-26)
  "js/map/plans.js", "js/pages/plan-buttons.js",
  // the Plans Library (owner 2026-10-26): it opens with no signal
  "plans-library.html", "js/pages/plans-library.js", "js/plan-library.js", "js/plan-library-worker.js", "js/plan-handoff.js",
  "js/map/plan-library.js", "js/plan-pictures.js",
  // the takeoff app inside the portal on a phone or tablet (v5): the frame only - the copy itself (takeoff/) is its own
  // worker's, never this list's; and the save back's purge of the copy's own stores (published with v5: P3 and P4 go
  // out together, so no new name), and the save's quickXorHash the worker computes (importScripts: it keeps a save with
  // no signal too)
  "js/plan-frame.js", "js/takeoff-stores.js", "js/quickxor.js",
  // the contacts' pictures (Books release A3): Search draws them
  "js/pages/avatar.js", "js/repo/contacts.js",
  // check-off notes (v4): the box on a note in the Log tab, the Board's panel and Log History
  "js/pages/note-ticks.js",
  // the shoot schedule (v6): the page, its styles and rules (repo/photo.js reads the mirror; map/photo.js and map/shoots.js
  // put it into words)
  "shoots.html", "css/shoots.css", "js/pages/shoots.js", "js/repo/photo.js", "js/map/photo.js", "js/map/shoots.js",
  // the photo files (v7, v8): the Files section and the Ready for marketing view (map/photo-words.js: the contract's words)
  "js/pages/shoots-files.js", "js/repo/photo-files.js", "js/map/photo-files.js", "js/map/photo-words.js",
  // the phone's hand-in (v8, OD §3.3): the send and its hash worker (js/quickxor.js is listed above)
  "js/photo-send.js", "js/photo-hash-worker.js",
  // the job's place on the shoot schedule (v9): the pictures, fetched into the page's memory (never kept here)
  "js/shoot-pictures.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/logo.png", "icons/logo.jpg",
];

// The pinned library every page needs before it can reach the database (js/sb.js SUPABASE_JS_URL - the
// same address: tests/core-sw.test.mjs compares them), kept at install so a cold start with no signal works
// even on a phone that never loaded it under this cache's name.
const PINNED_PRECACHE = [
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js",
];

/* ── ONE VERSION PER PAGE LOAD (v13; DCR Desktop 2 docs/PORTAL-PARITY.md §6.4) ────────────────────────────────────
   On a job site a request seldom fails: it is never answered. So the kept copy may not wait for a failure, and "take the
   kept one when this file is late" decided file by file would, in the minutes after a publish, put files of two versions
   into one page. This worker decides per page load:

   * Opening a page asks for its HTML and for sw.js, whose first line names the version the site serves now. Both here
     within SLOW_MS: the load is the network's. Not in time, or failed, and this phone has the page: the load is the kept
     one, all of it.
   * The network serves this worker's own version (the usual case): each file fresh while the load's SLOW_MS last, then
     the kept copies, which are the same version. What came fresh is kept.
   * It serves another version (a publish this worker has not been replaced for yet): every file of the load comes from
     the network and none is kept here. When one is late before the page has started, the page is opened again from the
     kept set, whole. A page that has started is never reloaded by this worker.
   * A page that has started (common2.js says so) fetches more code when a tab is opened, hours later perhaps: it gets
     files of its own version - the network's while the site still serves it, else the kept ones, which stay as long as a
     page of that version is open. When there is none, the page is told that the Portal was updated (pages/patience.js).
   * A file this phone does not have is waited for, and given up after SILENT_MS without a single byte.
   Which version each open page runs is noted by its client id, in memory and in the small cache NOTES (this worker is
   stopped and started again many times under one open page). An older Safari names no client while a page is opened: its
   first request for a file claims the newest page load nobody claimed. A page nobody knows (it was opened before this
   worker took over) gets each file fresh or, after SLOW_MS, kept, and nothing of it is kept here. */
const SLOW_MS = 2500;
const SILENT_MS = 20000;
const NOTES = PREFIX + "loads";
const LATE = {};
const VERSION_LINE = /^const CACHE = "(dcr-portal2-v\d+)";$/m;

/** promise's value, or LATE after ms. */
function inTime(promise, ms) {
  return new Promise((ok, no) => {
    const t = setTimeout(() => ok(LATE), ms);
    promise.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
  });
}
const gone = () => new TypeError("no answer");

/** Reads res's copy to its end (or until enough(text) says so): a body can stall as well as an answer. */
async function whole(copy, stop, enough) {
  if (!copy.body) return "";
  const reader = copy.body.getReader();
  const words = enough ? new TextDecoder() : null;
  let text = "";
  for (;;) {
    const step = await inTime(reader.read(), SILENT_MS);
    if (step === LATE) { stop.abort(); throw gone(); }
    if (step.done) return text;
    if (!enough) continue;
    text += words.decode(step.value, { stream: true });
    if (enough(text)) { stop.abort(); return text; }
  }
}

/** One request to the network: its whole answer, given up after SILENT_MS of silence; stop() frees the line. */
function ask(req, how) {
  const stop = new AbortController();
  const answer = inTime(fetch(req, Object.assign({ signal: stop.signal }, how)), SILENT_MS).then(async (res) => {
    if (res === LATE) { stop.abort(); throw gone(); }
    await whole(res.clone(), stop);
    return res;
  });
  answer.catch(() => {});                // it may lose the race and fail later
  return { answer, stop: () => stop.abort() };
}

// "no-cache" revalidates with the server, so a shipped fix never looks unshipped
const FRESH = { cache: "no-cache" };

/** The version the site serves now (the first line of its sw.js), or "" when no answer came. One question answers all
    the files asked for within a few seconds. */
let online = null, onlineAt = 0;
function versionOnline(anew) {
  if (!anew && online && Date.now() - onlineAt < 10000) return online;
  onlineAt = Date.now();
  online = (async () => {
    const stop = new AbortController();
    const res = await inTime(fetch(self.location.href, { cache: "no-cache", signal: stop.signal }), SILENT_MS);
    if (res === LATE) { stop.abort(); return ""; }
    if (!res.ok) return "";
    const m = VERSION_LINE.exec(await whole(res, stop, (t) => VERSION_LINE.test(t)));
    return m ? m[1] : "";
  })().catch(() => "");
  return online;
}

/** The kept copy of a path in one version's cache; undefined when there is none (the cache is never made by asking). */
async function keptOf(version, key) {
  if (!version || !(await caches.has(version))) return undefined;
  return (await caches.open(version)).match(key, { ignoreSearch: true });
}
/** Keeps a good answer under its path. */
function keep(key, res) {
  if (!res || !res.ok || res.type !== "basic") return;
  const copy = res.clone();
  caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {});
}

/* the page loads: {v: its version, "" when nobody could say; how: "net" | "kept"; at; started} */
const loads = new Map();                 // client id -> load
let unnamed = [];                        // loads whose client this browser did not name
const noteKey = (id) => new URL("__load/" + encodeURIComponent(id), self.registration.scope).href;

function note(id, load) {
  loads.delete(id);
  loads.set(id, load);
  while (loads.size > 100) loads.delete(loads.keys().next().value);
  return caches.open(NOTES).then((c) => c.put(noteKey(id), new Response(JSON.stringify({ v: load.v, at: load.at, started: load.started })))).catch(() => {});
}
function opened(event, load) {
  if (event.resultingClientId) { event.waitUntil(note(event.resultingClientId, load)); return; }
  unnamed = unnamed.filter((l) => Date.now() - l.at < SILENT_MS);
  unnamed.push(load);
}
async function loadOf(id) {
  if (!id) return null;
  if (loads.has(id)) return loads.get(id);
  let back = null;
  try {
    const kept = await (await caches.open(NOTES)).match(noteKey(id));
    back = kept ? await kept.json() : null;
  } catch (e) { back = null; }
  if (loads.has(id)) return loads.get(id);                    // another file of the same page was faster
  if (back) {
    const load = { v: String(back.v || ""), how: "net", at: Number(back.at) || 0, started: !!back.started || Date.now() - back.at > 60000 };
    loads.set(id, load);
    return load;
  }
  unnamed = unnamed.filter((l) => Date.now() - l.at < SILENT_MS);
  const load = unnamed.pop();
  if (!load) return null;
  note(id, load);
  return load;
}

/** The versions of the pages that are open; the notes of closed pages go. (A page being opened is not listed yet.) */
async function versionsInUse() {
  const used = new Set();
  const cache = await caches.open(NOTES);
  const all = new Set((await self.clients.matchAll({ includeUncontrolled: true, type: "window" })).map((c) => noteKey(c.id)));
  for (const req of await cache.keys()) {
    let load = null;
    try { load = await (await cache.match(req)).json(); } catch (e) { /* a note nobody can read */ }
    if (load && (all.has(req.url) || Date.now() - load.at < 60000)) used.add(load.v);
    else await cache.delete(req);
  }
  return used;
}
const numberOf = (name) => Number((/^dcr-portal2-v(\d+)$/.exec(name) || [0, 0])[1]);
/** Former versions whose last page was closed go. */
async function tidy() {
  const used = await versionsInUse();
  for (const name of await caches.keys()) {
    if (name.indexOf(PREFIX) === 0 && name !== NOTES && numberOf(name) < numberOf(CACHE) && !used.has(name)) await caches.delete(name);
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const scope = self.registration.scope;
    // the first worker of a phone keeps what it can get. One that replaces another keeps everything or is not installed
    // (the browser tries again at the next visit): the set on this phone is always one whole version
    const first = !self.registration.active;
    const todo = SHELL.slice();
    // a few at a time: on a weak signal the page itself is still loading beside this
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let path = todo.shift(); path !== undefined; path = todo.shift()) {
        try {
          const url = new URL(path, scope).href;
          const res = await ask(url, FRESH).answer;
          if (res.ok && res.type === "basic") await cache.put(url, res);            // (a file that is not there yet stops nothing)
          else if (res.status >= 500) throw gone();
        } catch (e) { if (!first) throw e; }                                        // the first time: kept when first visited
      }
    }));
    if (!first) {
      const now = await versionOnline(true);
      if (now && now !== CACHE) throw new Error("another version went out meanwhile");
    }
    await Promise.all(PINNED_PRECACHE.map(async (url) => {
      try {
        if (await cache.match(url)) return;
        const res = await ask(url, { mode: "cors", credentials: "omit" }).answer;
        if (res.ok) await cache.put(url, res);
      } catch (e) { /* offline: activate copies it from the previous cache, or the first page load keeps it */ }
    }));
  })());
});

/** The pinned CDN files an older "dcr-portal2-*" cache holds, copied into `cache` (what it has already stays). */
async function keepPinned(cache, oldNames) {
  for (const name of oldNames) {
    try {
      const old = await caches.open(name);
      for (const req of await old.keys()) {
        if (!PINNED_CDN.test(req.url) || (await cache.match(req))) continue;
        const res = await old.match(req);
        if (res) await cache.put(req, res);
      }
    } catch (e) { /* one cache that cannot be read must not stop the others */ }
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const older = keys.filter((k) => k.indexOf(PREFIX) === 0 && k !== CACHE && k !== NOTES);
    try { await keepPinned(await caches.open(CACHE), older); } catch (e) { /* the first online page load keeps them again */ }
    let used = new Set();
    try { used = await versionsInUse(); } catch (e) { /* then none is kept for an open page */ }
    await Promise.all(older.filter((k) => !used.has(k)).map((k) => caches.delete(k)));
    // a copy kept with a query string by an earlier worker is dropped (it could hold a typed sign-in)
    try {
      const cache = await caches.open(CACHE);
      const kept = await cache.keys();
      await Promise.all(kept.filter((r) => sameOriginWithQuery(r.url)).map((r) => cache.delete(r)));
    } catch (e) { /* nothing kept yet */ }
    await self.clients.claim();
  })());
});

/* jsDelivr at an exact version: "leaflet@1.9.4/…" and scoped packages "@supabase/supabase-js@2.117.2/…". */
const PINNED_CDN = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(?:@[^/@]+\/)?[^/@]+@\d+\.\d+\.\d+\//;

function sameOriginWithQuery(href) {
  try { const u = new URL(href); return u.origin === self.location.origin && u.search !== ""; } catch (e) { return false; }
}
/** The cache key of one of the site's own files: its path, never its query string. */
function keyOf(url) { return url.origin + url.pathname; }

/** The takeoff app's copy (site/takeoff/): its own worker's, never this one's (v5). */
const TAKEOFF = "takeoff/";
function inTakeoff(url) {
  return url.origin === self.location.origin && url.pathname.indexOf(new URL(TAKEOFF, self.registration.scope).pathname) === 0;
}

/** A page is opened. */
const again = new Map();                 // address -> when: opened again from the kept set
async function openPage(event, url) {
  const req = event.request, key = keyOf(url);
  const load = { v: CACHE, how: "net", at: Date.now(), started: false };
  const kept = await keptOf(CACHE, key);
  const asked = again.get(req.url);
  again.delete(req.url);
  if (kept && asked && Date.now() - asked < SILENT_MS) { load.how = "kept"; opened(event, load); return kept; }

  const html = ask(req, FRESH), version = versionOnline(true);
  let got = LATE;
  if (kept) {
    try { got = await inTime(Promise.all([html.answer, version]), SLOW_MS); } catch (e) { got = LATE; }
    if (got === LATE || !got[1]) { html.stop(); load.how = "kept"; opened(event, load); return kept; }
  } else {
    const res = await html.answer;
    const v = await inTime(version, Math.max(0, load.at + SLOW_MS - Date.now()));
    got = [res, v === LATE ? "" : v];
  }
  load.v = got[1];
  opened(event, load);
  if (load.v === CACHE) keep(key, got[0]);
  return got[0];
}

/** A page of another version, not started yet, whose file is late: opened again from the kept set. false: it cannot be. */
function openAgain(event, load) {
  if (!load.again) {
    load.again = (async () => {
      const page = await self.clients.get(event.clientId);
      if (!page || typeof page.navigate !== "function" || page.url.indexOf("#") !== -1) return false;   // (a # address would not load again)
      if (!(await keptOf(CACHE, keyOf(new URL(page.url))))) return false;
      again.set(page.url, Date.now());
      try { await page.navigate(page.url); return true; } catch (e) { again.delete(page.url); return false; }
    })();
  }
  return load.again;
}

let lateAt = -Infinity;                  // when the line was last too slow: the next files do not wait for it again
/** One file of a page. */
async function fileOf(event, url) {
  const req = event.request, key = keyOf(url);
  const load = await loadOf(event.clientId);
  if (load && load.v && !load.started) {
    if (load.how === "net") {
      const left = load.at + SLOW_MS - Date.now();
      const line = left > 0 || load.v !== CACHE ? ask(req, FRESH) : null;
      if (line && left > 0) {
        let got = LATE;
        try { got = await inTime(line.answer, left); } catch (e) { got = LATE; }
        if (got !== LATE) { if (load.v === CACHE) keep(key, got); return got; }
      }
      if (load.v !== CACHE) {
        if (!(await openAgain(event, load))) return line.answer;
        line.stop();
        return Response.error();
      }
      load.how = "kept";
      const kept = await keptOf(CACHE, key);
      if (kept) { if (line) line.stop(); return kept; }
      return (line || ask(req, FRESH)).answer;
    }
    return (await keptOf(CACHE, key)) || ask(req, FRESH).answer;
  }

  // a page that has started, or one nobody knows
  const own = load && load.v ? load.v : "";
  const kept = await keptOf(own || CACHE, key);
  if (kept && Date.now() - lateAt < 15000) return kept;
  const line = ask(req, FRESH);
  let got = LATE;
  try { got = await inTime(own ? Promise.all([line.answer, versionOnline()]) : line.answer.then((r) => [r, ""]), SLOW_MS); } catch (e) { got = LATE; }
  if (got === LATE) lateAt = Date.now();
  else if (!own || got[1] === own) { if (own === CACHE) keep(key, got[0]); return got[0]; }
  if (kept) { line.stop(); return kept; }
  if (own) {
    const now = await versionOnline();
    if (now && now !== own) {
      line.stop();
      const page = await self.clients.get(event.clientId);
      if (page) page.postMessage({ type: "dcr2-old-page" });
      return Response.error();
    }
  }
  return line.answer;
}

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "dcr2-started" || !event.source || !event.source.id) return;
  event.waitUntil(loadOf(event.source.id).then((load) => {
    if (!load || load.started) return undefined;
    load.started = true;
    return note(event.source.id, load).then(tidy);
  }).catch(() => {}));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // first of all: the takeoff copy goes to the network (or to its own worker) as if this worker were not here
  if (inTakeoff(url)) return;
  if (req.method !== "GET") return;
  if (/\.supabase\.(co|in|net)$/i.test(url.hostname)) return;          // the database: never cached

  if (url.origin !== self.location.origin) {
    if (!PINNED_CDN.test(req.url)) return;
    // an exact version never changes: the kept copy first, the network once
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const kept = await cache.match(req);
      if (kept) return kept;
      const res = await ask(req).answer;
      if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }
  if (url.pathname === self.location.pathname) return;                 // this file: the browser's own question for an update
  event.respondWith(req.mode === "navigate" ? openPage(event, url) : fileOf(event, url));
});

/* ── phone reminders (P3) ─────────────────────────────────────────────────
   The payload {title, body, url, tag}: the tag makes a second notice about the same thing (the same task,
   the same missing day) replace the first instead of stacking. A push with no readable payload still
   shows something: iOS does not allow a silent push and would end the subscription. */
const HOME = "dashboard.html";
const TEXT_MAX = { title: 80, body: 400, tag: 60 };

/** The page a notice may open: a page of this site (same origin, inside the scope), else the home page. */
function safeTarget(raw) {
  const scope = self.registration.scope;
  try {
    if (typeof raw === "string" && raw) {
      const u = new URL(raw, scope);
      if (u.origin === self.location.origin && u.href.indexOf(scope) === 0) return u.href;
    }
  } catch (e) { /* not a URL */ }
  return new URL(HOME, scope).href;
}
function text(v, max) {
  return typeof v === "string" ? v.slice(0, max) : "";
}

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    try { data = { body: event.data.text() }; } catch (e2) { data = {}; }
  }
  if (!data || typeof data !== "object") data = {};
  const scope = self.registration.scope;
  event.waitUntil(self.registration.showNotification(text(data.title, TEXT_MAX.title) || "DCR Framing", {
    body: text(data.body, TEXT_MAX.body),
    icon: new URL("icons/icon-192.png", scope).href,
    badge: new URL("icons/icon-192.png", scope).href,
    tag: text(data.tag, TEXT_MAX.tag) || "dcr-portal2",
    renotify: true,
    data: { url: safeTarget(data.url) },
  }));
});

/* Tapping a notice: a window already showing that page is focused; else an open Portal 2 window is
   taken to it; else a new window opens. Never a page of another site. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeTarget(event.notification.data && event.notification.data.url);
  const scope = self.registration.scope;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const ours = all.filter((c) => c.url && c.url.indexOf(scope) === 0 && "focus" in c);
    const same = ours.find((c) => c.url === url);
    if (same) return same.focus();
    for (const c of ours) {
      try {
        if ("navigate" in c) {
          const moved = await c.navigate(url);
          return (moved || c).focus();
        }
      } catch (e) { /* a window we may not steer: try the next, or open one */ }
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
    return undefined;
  })());
});
