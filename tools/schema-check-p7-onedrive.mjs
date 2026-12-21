/* DCR Portal 2 — the Files tab's OneDrive part against the REAL broker and the REAL database rules (development only):
   Part 4's part of tools/schema-check.mjs (it calls run() with its own helpers). Portal 2's own site/js/repo/onedrive.js
   and site/js/onedrive-upload.js run through DCR Desktop 2's OWN Edge Function logic (supabase/functions/onedrive/
   handler.ts, with its fake Microsoft Graph - fake_graph.ts, made-up names - in place of Microsoft), whose two database
   questions go to PGlite loaded with every DCR Desktop 2 migration (20261028000100_estimator and 20261028000200_onedrive
   included) exactly as index.ts sends them: rpc onedrive_context and rpc record_onedrive_file WITH THE CALLER'S OWN
   TOKEN (here: SET ROLE authenticated + the person's claims). So the switch, the gates, the folder name, the files row,
   the version chain, the activity line and the hiding are the real ones:

   * drift: the broker's contract as Portal 2 knows it - the ops, every error code, the site's origin in CORS, the
     chunk unit and its 191 x 320 KiB cap, the upload allowlist and the download blocklist - and the page's rules
     (map/onedrive.js) answering as the broker's paths.ts on made-up names: stems, amounts, what is hidden from whom,
     segments, the upload names, the files table's shape - and the plan files' own rules (IM step 5, the owner's D3 of
     2026-12-19, the broad reading of 2026-12-20: isPlanFile, fileNameHidden, no planMoneyHidden on either side, no
     priced upload type left);
   * the plan buttons (owner 2026-10-26), once the broker has op plans_for (until then a line says the checks wait): the
     op and takeoff_not_configured in the drift; the takeoff folder not set up (no ONEDRIVE_TAKEOFF_ITEM_ID) is a quiet {}
     for repo/onedrive.js plansFor; set up (when test_world.ts's settings have it), a field person's answer carries the
     project's number and a count only, a deleted project left out; signed out 401, the agents account 403; and the
     Plans Library's plans_list / plan_link for everyone signed in (D1): a lead and a viewer without prices list the
     plans and get a link, names as they are (D2) - the viewer never save_back -, the agents account 403;
   * the iPad's save back (owner decisions Q1-Q3 of 2026-11-04; contract C1), once the broker has plan_save_session /
     plan_save_done (until then a line says the check waits): the ops and not_saved / plan_changed in the drift; an
     admin's save through Portal 2's own uploader replaces the made-up plan (its id kept, a new version as plans_list
     words it), a device with the old version saves a copy beside it ("<stem> - iPad <date> <time>.takeoff"), and a
     person without the switch is refused - and, once the broker's gate is the upload switch alone (DCR Desktop 2
     imp/plans-all after the owner's 2026-12-14: no PLAN_SAVE_FORBIDDEN export), a person with the switch and without
     prices passes it (before that, refused too); and, once the broker has plan_save_commit (contract
     addendum 2, C1b), as Portal 2's library drives it - the plan's name to the session, a replace DEFERRED (every chunk
     202, the broker's commit with the session's address and the save's quickXorHash from site/js/quickxor.js, which
     must be OneDrive's - fake_graph.ts hashes with the broker's quickxor.ts), an office save during the upload made the
     same upload's copy, a desktop-style save (the old item moved into Backup, a new one on the name) a copy found by
     name, a byte-identical re-save saved, and a commit whose answer was lost settled by plan_save_done with the hash;
     and, once the broker has its repair round (contract addendum 3: save_back_off), the switch ONEDRIVE_PLAN_SAVE (off:
     save_back false and plan_save_session 503 save_back_off; only:<number>), and every replace checked by the plan's
     version history - OneDrive ignoring the deferral with an office save during the upload (the last chunk's 200 sent
     back as landed: crossed, the office save put back, the save a copy), the PUT commit refused (the POST commits it,
     verified), both refused (plan_changed why "refused": the copy without blame), no history (verified false) and a
     deferred replace's ticket past 48 hours without a hash (not_saved need "hash"); and, once the broker has its repair
     round 2 (HASH_WAIT_MS), the paths the checkers found outside one page: an office save between attempt B's own walk
     and its POST (the If-Match honoured: the same upload as the copy; ignored: put back, the save a copy), a LATER page
     settling a deferred replace OneDrive committed at the last chunk over an office save (plan_save_done checks it: put
     back, 409 not_saved; no crossing: `verified` - the shape Portal 2's settle needs, map/plan-library.js
     uncheckedReplace), a restore Microsoft refuses (503, asked again; then put back) and a moment's trouble listing the
     versions (503, never "unverified"); and, once the broker has its repair round 3 (contract addendum 4: PLAN_UNPROVED),
     no deferred replace committed or settled without the hash (409 not_saved need "hash" at once, nothing of OneDrive's
     written), OneDrive giving no hash to finish a check - 503 with the Retry-After Portal 2's timer takes (E7), then
     "unproved" from plan_save_commit (plan_changed) and plan_save_done (not_saved), nothing put back - a retried commit
     after the check's 503 with Microsoft keeping the committed session usable (checked as a commit and put back, never
     the same upload as a copy: E3) and an identical re-save found landed without its commit (verified, nothing put back);
     and, once the broker has the final checker's round 3b (handler.ts shownUnder; listed since its repair round 4), the
     check's own 503 with why "checking" - read by repo/onedrive.js, map/plan-library.js checkWaitOf and the uploader's job
     (checking, never "not sent") -, a newer office save on top of an iPad save that went over one (the retry after
     OneDrive's late hash; a later page's plan_save_done) answering "unproved" with the admin's line, nothing put back -
     the iPad's bytes right on the base the plain plan_changed before the repair round 4, "unproved" since -, and two
     commits of one save overlapping (Microsoft's 412 to the second: read afresh, checked, a replace - never the same bytes
     as a copy); and, once the broker has its repair round 4 (contract addendum 5: PLAN_NOT_PUT_BACK), ten or more office
     saves on top of a crossing (a later page's plan_save_done: unproved, the whole first page read), a restore Microsoft
     keeps refusing (503 checking for HASH_WAIT_MS, then plan_changed / not_saved why "not_put_back" - Portal 2's copyWhyOf
     and notSavedWhyOf, its words), the listing's 503 after a 2xx commit (why "checking": the uploader's job in the check)
     while a 503 before any commit stays unmarked, and two commits of one save overlapping with the If-Match ignored and
     the session usable (the device's own double commit: verified, nothing put back); and, once the broker has its repair
     round 5 (contract addendum 6 H1: "the restore's answer was lost"), a crossing's restore that goes through but answers
     a gateway's 504 or nothing - ONE restore POST, read from the history again: the plain "changed" (Portal 2: the copy
     words), and past HASH_WAIT_MS from a later page the plain not_saved, never not_put_back - and one that did not go
     through and answered 503 (the check's 503: an answer, never a lost one; then not_put_back at the bound);
   * every role lists (no folder yet: folder_exists false); can_upload and can_make_folder as the database answers them
     (the switch: an admin always; a lead, a field person and a manager with prices when it is ticked; never a manager
     without it, a viewer, the agents account or a turned-off person); a deleted project 404; signed out 401;
   * Make the folder (a manager; a viewer refused); an upload by a lead through the page's uploader - chunks straight to
     the (fake) upload URL with no Authorization header, the last one's driveItem, upload_done - becomes the lead's own
     files row (storage local, source portal2, Floor Plans, its rel_path) with the activity line, read back by
     repo/files.js and merged onto the OneDrive row; a lost last answer never makes a second file; the plan files (D3):
     a lead without prices or financials uploads "Bid $12,000.takeoff", "Plan.pdfnotes" and "Invoice 4.takeoff" (the
     broad reading of 2026-12-20: a plan file's own name has no word or amount test), lists them and reads their rows
     back as typed - a field person with neither switch and a manager with prices only read "Invoice 4.takeoff"'s row
     too -, while "Estimate.pdf" stays hidden and refused, "Invoice 4.pdf" is refused, a plan under an Invoices, Bids or
     amount folder is refused for the lead, and one the admin puts under Floor Plans/Invoices lands in OneDrive
     unrecorded (priced_name) and stays hidden from the lead; a takeoff a manager with prices recorded is the lead's to
     read too; a program never opened;
   * rule M (the owner's answer of 2026-12-20, "Markup follows its PDF"): the drift over DCR Desktop 2's shared markup
     cases (pdfOfMarkup and every name rule, person by person); a lead with neither switch is refused
     "Invoice 4.pdf.PDFNotes", never lists or opens it and never reads its row (the select policy's markup clause), while
     "Level 2.pdf.PDFNotes", "Invoice 4.pdfnotes" and "Invoice 4.takeoff" stay open; a manager with prices and without
     financials: the invoice's markup hidden like its PDF (refused, not listed, its row not read), the estimate's seen;
     the admin's uploads of both land unrecorded (priced_name, as their PDFs' names).
   Made-up people, project and files only. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function run(h) {
  const { check, results, section, client, sql, PEOPLE, ok, same, refused, catalog, SITE, D2 } = h;
  const FN = path.join(D2 || path.join(SITE, "..", "..", "DCR Desktop 2"), "supabase", "functions", "onedrive");
  const MIG = path.join(D2 || path.join(SITE, "..", "..", "DCR Desktop 2"), "supabase", "migrations", "20261028000200_onedrive.sql");
  const HAS = !!(catalog.functions.onedrive_context && catalog.functions.record_onedrive_file && existsSync(path.join(FN, "handler.ts")) &&
    existsSync(path.join(FN, "fake_graph.ts")) && existsSync(path.join(FN, "test_world.ts")));
  if (!HAS) {
    // only while the migration and the function are not written yet: once either is in DCR Desktop 2, a missing piece is drift
    const written = existsSync(MIG) || existsSync(path.join(FN, "handler.ts"));
    results.push({ section, name: written ? "Part 4: 20261028000200_onedrive or the onedrive function is in DCR Desktop 2, but a piece is missing (the RPCs, handler.ts, fake_graph.ts or test_world.ts)"
      : "Part 4: the onedrive migration and function are not in DCR Desktop 2 yet: the OneDrive checks wait for them", ok: !written });
    return;
  }
  const ts = (f) => import(pathToFileURL(path.join(FN, f)).href);
  const site = (p) => import(pathToFileURL(path.join(SITE, "js", p)).href);
  const fn = await ts("handler.ts");
  const P = await ts("paths.ts");
  const { makeFakeGraph } = await ts("fake_graph.ts");
  const TW = await ts("test_world.ts");
  const od = await site("repo/onedrive.js");
  const OD = await site("map/onedrive.js");
  const PL = await site("map/plan-library.js");
  const { createUploader } = await site("onedrive-upload.js");
  await site("quickxor.js");                                  // the device's quickXorHash (a classic script: self.DCR2QuickXor)
  const QX = globalThis.DCR2QuickXor;
  const files = await site("repo/files.js");
  const MARKUP = JSON.parse(readFileSync(path.join(SITE, "..", "tests", "vectors", "pdf-markup-cases.json"), "utf8"));
  const id = (k) => PEOPLE[k].id;

  /* ── the made-up project and switches (the admin's, as DCR Desktop 2's Users page or the Access tab sets them) ── */
  const asAdmin = (text, params) => client.run(() => sql(text, params), id("admin"));
  await asAdmin("update public.profiles set can_upload_onedrive = true where id = any($1::uuid[])", [[id("lead"), id("field"), id("manager2")]]);
  const made = (await asAdmin(`select p.* from public.create_project(jsonb_build_object('name', 'OneDrive check', 'address', '1 Made Up Way', 'city', 'Testville')) p`))[0];
  const gone = (await asAdmin(`select p.* from public.create_project(jsonb_build_object('name', 'Gone check')) p`))[0];
  await asAdmin("select public.soft_delete($1, $2, $3)", ["projects", gone.id, gone.version]);
  const pid = Number(made.id);
  const folderName = String(made.folder_name);

  /* ── the broker as index.ts wires it, the caller's own token for the database; Microsoft is fake_graph.ts ── */
  const clock = { t: Date.now() };
  const g = makeFakeGraph({ tenantId: TW.TENANT, clientId: TW.CLIENT, clientSecret: TW.SECRET, driveId: TW.DRIVE, host: od.ONEDRIVE_HOST, now: () => clock.t });
  const b64u = (s) => Buffer.from(s).toString("base64url");
  const jwtOf = (uid) => b64u(JSON.stringify({ alg: "ES256", typ: "JWT" })) + "." + b64u(JSON.stringify(uid ? { sub: uid, role: "authenticated" } : { role: "anon" })) + ".sig";
  const subOf = (jwt) => { try { return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString()).sub || ""; } catch (e) { return ""; } };
  const asCaller = (jwt, text, params) => client.run(async () => {
    try { return (await sql(text, params))[0].v; } catch (e) { throw Object.assign(new Error("database"), { code: e.code, hint: e.hint ?? null }); }
  }, subOf(jwt));
  // the plan buttons' op is in the broker (DCR Desktop 2) - before that its checks wait, and the drift is the older one
  const HAS_PLANS = Array.isArray(fn.OPS) && fn.OPS.includes("plans_for");
  // and the Plans Library's two (2026-10-26)
  const HAS_LIBRARY = Array.isArray(fn.OPS) && fn.OPS.includes("plans_list");
  // and the iPad's save back (owner decisions Q1-Q3 of 2026-11-04; contract C1): until DCR Desktop 2 has it, the drift
  // is the older one and its check waits
  const HAS_SAVE = Array.isArray(fn.OPS) && fn.OPS.includes("plan_save_session");
  // and the review round's deferred commit (contract addendum 2, C1b)
  const HAS_COMMIT = Array.isArray(fn.OPS) && fn.OPS.includes("plan_save_commit");
  // and the repair round (contract addendum 3): the switch, the version check, landed, why, need hash
  const HAS_SWITCH = !!(fn.ERRORS && fn.ERRORS.save_back_off);
  // and its repair round 2 (the version check across pages, on the hash's proof)
  const HAS_R2 = typeof fn.HASH_WAIT_MS === "number" && typeof fn.CHECK_RETRY_S === "number";
  // and its repair round 3 (contract addendum 4: no hash, no deferred replace; "unproved"; the retried commit)
  const HAS_R3 = HAS_R2 && typeof fn.PLAN_UNPROVED === "string" && typeof fn.NEED_HASH === "string";
  // and the final checker's round 3b (DCR Desktop 2 9969d61: a newer office save on top is "unproved", the check's own
  // 503 says why "checking", a commit's 412 is decided on a fresh walk) - no new export: its listing rule is the mark
  // (shownUnder; since the broker's repair round 4, listed)
  const HAS_R3B = HAS_R3 && /function (shownUnder|listed)\(/.test(readFileSync(path.join(FN, "handler.ts"), "utf8"));
  // and its repair round 4 (contract addendum 5: plain words only on proof, not_put_back, every 503 after the bytes may be
  // on the plan says "checking", the device's own double commit verified)
  const HAS_R4 = HAS_R3B && typeof fn.PLAN_NOT_PUT_BACK === "string";
  // and its repair round 5 (contract addendum 6 H1: a restore is ONE POST, and one whose answer does not say whether it
  // went through is read from the version history again) - no new export: its log line is the mark
  const HAS_R5 = HAS_R4 && /the restore's answer was lost/.test(readFileSync(path.join(FN, "handler.ts"), "utf8"));
  // and the save gate as the owner re-decided it on 2026-12-14 (IM §7.1.4): the upload switch, prices or not - the mark
  // is that the prices-only refusal PLAN_SAVE_FORBIDDEN is no longer exported (its words are gone with it)
  const SWITCH_ONLY = HAS_SAVE && !("PLAN_SAVE_FORBIDDEN" in fn);
  let onFetch = null;                  // a check's: run before a request reaches the fake Graph (an office save just then)
  let takeoffSet = true;               // false: the settings without ONEDRIVE_TAKEOFF_ITEM_ID (the takeoff folder not set up)
  let planSave;                        // ONEDRIVE_PLAN_SAVE for a check (undefined: test_world.ts's own)
  const logs = [];                     // the broker's log lines (op, statuses, the save back's lines - never a name or an id)
  const deps = {
    settings: () => {
      const s = Object.assign({}, TW.SETTINGS_OK, { ONEDRIVE_HOST: od.ONEDRIVE_HOST });
      if (!takeoffSet) delete s.ONEDRIVE_TAKEOFF_ITEM_ID;
      if (planSave !== undefined) s.ONEDRIVE_PLAN_SAVE = planSave;
      return s;
    },
    caller: async (jwt) => { const s = subOf(jwt); return Object.values(PEOPLE).some((p) => p.id === s) ? { id: s } : null; },
    context: (jwt, p) => asCaller(jwt, "select public.onedrive_context(p_project_id => $1) as v", [p]),
    record: (jwt, a) => {
      const keys = Object.keys(a);
      return asCaller(jwt, "select public.record_onedrive_file(" + keys.map((k, i) => k + " => $" + (i + 1)).join(", ") + ") as v", keys.map((k) => a[k]));
    },
    // plans_for's select of the projects' id and number with the caller's token (projects RLS), as index.ts does it
    numbers: (jwt, ids) => client.run(async () => {
      try { return await sql("select id, number from public.projects where id = any($1::bigint[]) and deleted_at is null", [ids]); }
      catch (e) { throw Object.assign(new Error("database"), { code: e.code, hint: e.hint ?? null }); }
    }, subOf(jwt)),
    fetch: async (url, init) => { if (onFetch) await onFetch(url, init || {}); return g.fetch(url, init); },
    now: () => clock.t,
    sleep: async (ms) => { clock.t += ms; },
    log: (m) => { logs.push(String(m)); if (logs.length > 500) logs.shift(); },
  };
  const before = client.functions;
  client.functions = {
    invoke: async (name, o) => {
      if (name !== "onedrive") return before ? before.invoke(name, o) : { data: null, error: { context: new Response("{}", { status: 404 }) } };
      const res = await fn.handle(new Request("https://pglite.invalid/functions/v1/onedrive", { method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://portal.dcrframing.com", Authorization: "Bearer " + jwtOf(client.uid) },
        body: JSON.stringify((o && o.body) || {}) }), deps);
      if (res.ok) return { data: await res.json(), error: null };
      return { data: null, error: Object.assign(new Error("Edge Function returned a non-2xx status code"), { name: "FunctionsHttpError", context: res }) };
    },
  };
  /* Microsoft's upload URL (fake_graph.ts plays only the last chunk): the chunk semantics on top of it */
  const offsets = new Map();
  const parts = new Map();
  const seen = [];
  let loseFinal = false;
  let atLast = null;                   // a check's: run when a session's last chunk arrives (an office save during the upload)
  const transport = async (req) => {
    seen.push({ method: req.method, headers: Object.assign({}, req.headers), size: req.body ? req.body.size : 0 });
    const s = g.sessions.get(req.url);
    const res = (status, body) => ({ status, header: () => null, text: () => JSON.stringify(body) });
    if (!s || s.done) return res(404, { error: { code: "itemNotFound" } });
    const at = offsets.get(req.url) || 0;
    if (req.method === "GET") return res(200, { nextExpectedRanges: s.deferred && s.bytes ? [] : [at + "-"] });
    if (Object.keys(req.headers).some((k) => /authorization/i.test(k))) return res(401, { error: { code: "unauthenticated" } });
    const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(req.headers["Content-Range"] || "");
    if (!m || Number(m[1]) !== at || Number(m[2]) - Number(m[1]) + 1 !== req.body.size) return res(416, { nextExpectedRanges: [at + "-"] });
    offsets.set(req.url, Number(m[2]) + 1);
    parts.set(req.url, (parts.get(req.url) || []).concat([req.body]));
    if (Number(m[2]) + 1 < Number(m[3])) return res(202, { nextExpectedRanges: [(Number(m[2]) + 1) + "-"] });
    const bytes = new Uint8Array(await new Blob(parts.get(req.url)).arrayBuffer());
    if (atLast) { const a = atLast; atLast = null; a(); }
    if (HAS_COMMIT && typeof g.lastChunk === "function") {
      // the broker's fake Graph as Microsoft's page has it: a deferred session's last chunk commits nothing (202)
      const last = g.lastChunk(req.url, bytes);
      if (last.status === 202) return res(202, { expirationDateTime: new Date(clock.t + 86400000).toISOString(), nextExpectedRanges: [] });
      if (loseFinal) { loseFinal = false; throw Object.assign(new Error("No connection"), { code: "offline" }); }
      // 200 (an existing file's new bytes: a replace OneDrive committed itself) or 201 (a new file), as the fake says
      return res(last.status, { id: last.item.id, name: last.item.name, size: last.item.size });
    }
    const it = g.completeUpload(req.url, Number(m[3]));
    if (loseFinal) { loseFinal = false; throw Object.assign(new Error("No connection"), { code: "offline" }); }
    return res(201, { id: it.id, name: it.name, size: it.size });
  };
  const uploader = () => createUploader({
    send: transport,
    broker: {
      session: (j) => od.uploadSession({ projectId: j.projectId, folder: j.folder, relDir: j.relDir, name: j.name, size: j.size }),
      done: (j, itemId, ticket) => od.uploadDone(j.projectId, itemId, ticket),
      find: (j) => od.findFile(j.projectId, [j.folder].concat(j.relDir ? j.relDir.split("/") : []), j.target || j.name, j.size),
    },
    setTimeout: (f) => setTimeout(f, 0), wait: () => 1,
  });
  // the plan broker as js/plan-library.js has it: the plan's name to the session, the broker's commit of a deferred
  // replace (the session's own address, the save's hash), plan_save_done with the hash, plan_changed sent again as a copy
  const planUploader = (planId, base, meta) => createUploader({
    send: transport,
    broker: {
      session: (j) => od.planSaveSession({ projectId: j.projectId, itemId: (meta && meta.itemId) || planId, version: base, size: j.size,
        name: meta && meta.name, mode: meta && meta.mode === "copy" ? "copy" : undefined }),
      done: (j, itemId, ticket) => od.planSaveDone(j.projectId, itemId, ticket, meta && meta.hash),
      commit: async (j) => {
        try {
          return await od.planSaveCommit({ projectId: j.projectId, itemId: (meta && meta.itemId) || planId, ticket: j.session.ticket, uploadUrl: j.session.uploadUrl,
            hash: meta && meta.hash, landed: j.chunkLanded === true });
        } catch (x) {
          if (x && x.code === "plan_changed" && meta) {
            const why = x.info && x.info.why;
            meta.mode = "copy";
            meta.why = why === "refused" || why === "unproved" ? why : "changed";
            x.restart = true;
          }
          throw x;
        }
      },
      find: async () => [],
    },
    setTimeout: (f) => setTimeout(f, 0), wait: () => 1,
  });
  const settle = (up) => new Promise((resolve) => { const c = () => (up.active() ? setTimeout(c, 5) : resolve(up.list())); setTimeout(c, 5); });
  const file = (size, name) => new File([new Uint8Array(size)], name, { type: name.endsWith(".pdf") ? "application/pdf" : "application/octet-stream" });

  try {
    await check("Part 4 OneDrive: drift - the broker's ops, error codes, CORS origin, chunk unit and cap, allowlist and blocklist are the ones Portal 2 knows", async () => {
      same(fn.OPS.slice().sort(), ["download", "ensure_folder", "list", "status", "upload_done", "upload_session"].concat(HAS_PLANS ? ["plans_for"] : [])
        .concat(HAS_LIBRARY ? ["plans_list", "plan_link"] : []).concat(HAS_SAVE ? ["plan_save_session", "plan_save_done"] : [])
        .concat(HAS_COMMIT ? ["plan_save_commit"] : []).sort(), "the ops");
      same(Object.keys(fn.ERRORS).sort(), od.CONTRACT.filter((c) => (HAS_PLANS || !/^takeoff_/.test(c)) &&
        (HAS_SAVE || (c !== "not_saved" && c !== "plan_changed")) && (HAS_SWITCH || c !== "save_back_off")).sort(), "every error code the broker answers is one repo/onedrive.js reads");
      ok(fn.ALLOWED_ORIGINS.includes("https://portal.dcrframing.com"), "the site's origin is allowed in CORS");
      same(fn.CHUNK_MULTIPLE, OD.CHUNK_UNIT, "320 KiB");
      same(fn.MAX_CHUNK_BYTES, OD.MAX_CHUNK, "191 x 320 KiB");
      same(Array.from(P.UPLOAD_EXTS).sort(), OD.UPLOAD_EXTS.slice().sort(), "the upload allowlist");
      // (the plan files for everyone who uploads: D3 - no priced upload type left on either side)
      ok(OD.UPLOAD_EXTS.includes("takeoff") && OD.UPLOAD_EXTS.includes("pdfnotes"), "the plan files in the allowlist");
      ok(!("PRICED_UPLOAD_EXTS" in P) && !("PRICED_UPLOAD_EXTS" in OD), "no priced upload types (paths.ts and map/onedrive.js)");
      // (the broad reading of "any name", 2026-12-20: the narrow reading's switch point is gone on both sides)
      ok(!("planMoneyHidden" in P) && !("planMoneyHidden" in OD), "no planMoneyHidden (paths.ts and map/onedrive.js)");
      same(Array.from(P.BLOCKED_DOWNLOAD_EXTS).sort(), OD.BLOCKED_DOWNLOAD_EXTS.slice().sort(), "the download blocklist");
      same([P.MAX_NEW_FILE_NAME, P.MAX_FOLDER_NAME, P.MAX_SUBPATH, P.MAX_SUBPATH_PARTS, P.MAX_PROJECT_PATH, P.MAX_PATH_TEXT],
        [OD.MAX_NEW_FILE_NAME, OD.MAX_FOLDER_NAME, OD.MAX_SUBPATH, OD.MAX_SUBPATH_PARTS, OD.MAX_PROJECT_PATH, OD.MAX_PATH_TEXT], "the limits");
      const cors = fn.corsHeaders("https://portal.dcrframing.com");
      ok(cors["Access-Control-Allow-Origin"] === "https://portal.dcrframing.com" && !fn.corsHeaders("https://evil.example")["Access-Control-Allow-Origin"], "CORS");
      same(cors["Access-Control-Expose-Headers"], "Retry-After", "repo/onedrive.js reads a 503 busy's Retry-After across sites");    });
    await check("Part 4 OneDrive: drift - the page's rules answer as the broker's paths.ts (stems, amounts, hiding, segments, upload names, the table's shape)", async () => {
      const names = ["Estimates", "Change_Orders", "Ｅｓｔｉｍａｔｅｓ", "Morbid", "2026 bids", "Invoices", "Old portal records", "Old portal documents", "Deck $4,500.pdf",
        "paid 4500 cash.txt", "L1.takeoff", "notes.PDFNOTES", "~$x.docx", "desktop.ini", ".hidden", "x.tmp", "_vti_cnf", "Floor Plans", "Permit.pdf", "a∕b",
        "con", "COM¹.txt", "x.", " x", "..", "a:b", "a‮b", "．．", "Macro.xlsm", "tool.exe", "Plan.PDF", "x".repeat(201) + ".pdf", "Quote 3.pdf", "README",
        "Subcontractor Invoices", "Contract payments.xlsx", "Change order invoice 3.pdf", "Invoice 12.pdf", "A753Estimate.pdf", "2026Invoice.pdf",
        "A805Quote.pdf", "Old.takeoff", "Tabidze survey.pdf", "Invoice 4.takeoff", "Contract payments.takeoff", "Bid $12,000.takeoff",
        "A900 Estimate.pdfnotes", "Plan.Takeoff", "Ｂid.ｔａｋｅｏｆｆ", "~$Bid.takeoff", "x.takeoff.tmp", "Plan．takeoff", "Plan.ｐｄｆｎｏｔｅｓ"]
        // rule M (2026-12-20): DCR Desktop 2's shared markup cases (tests/vectors/pdf-markup-cases.json, its byte copy)
        .concat(MARKUP.cases.map((c) => c.in), MARKUP.not_plan, ["~$Invoice 4.pdf.PDFNotes", ".Invoice 4.pdf.PDFNotes"]);
      ok(typeof P.pdfOfMarkup === "function", "the broker has rule M (paths.ts pdfOfMarkup)");
      const viewers = [{ prices: false, financials: false }, { prices: true, financials: false }, { prices: true, financials: true },
        { prices: false, financials: true }];
      for (const n of names) {
        same(OD.stemOf(n), P.stemOf(n), "stem " + n);
        same(OD.stems(n), P.stems(n), "stems " + n);
        same(OD.quotesAmount(n), P.quotesAmount(n), "amount " + n);
        same(OD.segmentProblem(n), P.segmentProblem(n), "segment " + n);
        same(OD.downloadable(n), P.downloadable(n), "download " + n);
        same(OD.isPlanFile(n), P.isPlanFile(n), "a plan file " + n);
        if (typeof P.pdfOfMarkup === "function") same(OD.pdfOfMarkup(n), P.pdfOfMarkup(n), "a PDF's markup " + n);
        for (const v of viewers) {
          same(OD.nameHidden(n, v), P.nameHidden(n, v), "hidden " + n + " " + JSON.stringify(v));
          same(OD.fileNameHidden(n, v), P.fileNameHidden(n, v), "a file hidden " + n + " " + JSON.stringify(v));
          const mine = OD.uploadProblem(n, v), theirs = P.uploadName(n, v);
          same(mine ? mine.code : null, "code" in theirs ? theirs.code : null, "upload " + n + " " + JSON.stringify(v));
          same(OD.folderProblem(n, v), P.folderSegmentProblem(n, v), "folder " + n);
        }
      }
      for (const p of ["A/Floor Plans/A1.pdf", "A/", "/x/y", "A/ b", "A/b.", "A/con", "A/b:c", "x".repeat(1025), Array.from({ length: 33 }, () => "a").join("/")]) {
        same(OD.relPathOk(p), P.relPathOk(p), "rel_path " + p.slice(0, 30));
      }
      for (const s of ["", "Floor Plans/Level 1", "/a", "a//b", " a", "a./b", Array.from({ length: 13 }, () => "a").join("/"), "x".repeat(121)]) {
        same(OD.subpathOk(s), P.subpathOk(s), "subpath " + s.slice(0, 30));
      }
    });

    await check("Part 4 OneDrive: every role lists the project's folder through the broker; can_upload / can_make_folder are the database's", async () => {
      const want = { admin: [true, true], manager: [false, true], manager2: [true, true], accountant: [false, false], lead: [true, true],
        field: [true, true], field2: [false, false], viewer: [false, false] };
      for (const [k, flags] of Object.entries(want)) {
        client.as(id(k));
        const page = await od.list(pid);
        same([page.folderExists, page.entries.length, page.canUpload, page.canMakeFolder], [false, 0].concat(flags), k);
      }
      for (const k of ["agents", "inactive"]) { client.as(id(k)); same((await refused(() => od.list(pid), "forbidden", k)).status, 403, k); }
      client.as(id("admin"));
      same((await refused(() => od.list(Number(gone.id)), "not_found", "a deleted project")).status, 404, "deleted");
      client.as(null);
      same((await refused(() => od.list(pid), "auth", "signed out")).status, 401, "signed out");
    });

    await check("Part 4 OneDrive: Make the folder - a manager (projects editing); a viewer refused; the three folders", async () => {
      client.as(id("viewer"));
      same((await od.ensureFolder(pid)).state, "forbidden", "viewer");
      client.as(id("manager"));
      const r = await od.ensureFolder(pid);
      same([r.state, r.madeProjectFolder, r.created], ["made", true, ["Floor Plans", "Photos", "Documents"]], "made");
      same((await od.ensureFolder(pid)).state, "exists", "again");
      client.as(id("field2"));
      same((await od.list(pid)).entries.map((e) => [e.name, e.folder]), [["Documents", true], ["Floor Plans", true], ["Photos", true]], "listed");
    });

    let leadRow = null;
    await check("Part 4 OneDrive: a lead's upload through the page's uploader - chunks to the upload URL, no Authorization, the lead's own files row and the activity line", async () => {
      client.as(id("lead"));
      const up = uploader();
      const size = 2 * OD.CHUNK_UNIT + 99;
      up.add({ projectId: pid, file: file(size, "L2 framing.pdf"), folder: "Floor Plans", relDir: "Level 2", name: "L2 framing.pdf" });
      const [job] = await settle(up);
      same([job.state, job.error], ["done", ""], "the job");
      same([job.result.recorded, job.result.already, job.result.renamed, job.result.name], [true, false, false, "L2 framing.pdf"], "upload_done");
      ok(seen.filter((s) => s.method === "PUT").every((s) => !Object.keys(s.headers).some((k) => /authorization|apikey/i.test(k))), "no sign-in on a chunk");
      const row = (await client.run(() => sql("select * from public.files where id = $1", [job.result.file.id]), "owner"))[0];
      same([row.project_id, row.folder, row.storage, row.rel_path, row.subpath, row.name, Number(row.size), row.source, row.created_by, row.version_no],
        [pid, "plans", "local", folderName + "/Floor Plans/Level 2/L2 framing.pdf", "Floor Plans/Level 2", "L2 framing.pdf", size, "portal2", id("lead"), 1], "the row");
      const lines = await client.run(() => sql("select text, created_by from public.activity where project_id = $1 and text like 'Added%'", [pid]), "owner");
      same(lines, [{ text: "Added 1 file to Floor Plans", created_by: id("lead") }], "the activity line");
      // read back by the project's file list and merged onto the OneDrive row
      client.as(id("field2"));
      const items = await files.listCurrent(pid);
      leadRow = items.find((f) => f.id === row.id);
      ok(leadRow && !leadRow.cloud && leadRow.relPath === row.rel_path, "repo/files.js reads the local row");
      const listed = await od.list(pid, ["Floor Plans", "Level 2"]);
      const merged = OD.mergeLocal(listed.entries, items, ["Floor Plans", "Level 2"]);
      same(merged.map((e) => [e.name, e.fileId]), [["L2 framing.pdf", row.id]], "merged");
    });

    await check("Part 4 OneDrive: a lost LAST answer never makes a second file (the session gone: the broker is asked first)", async () => {
      client.as(id("field"));
      const up = uploader();
      loseFinal = true;
      up.add({ projectId: pid, file: file(OD.CHUNK_UNIT + 5, "Permit.pdf"), folder: "Documents", relDir: "", name: "Permit.pdf" });
      const [job] = await settle(up);
      same([job.state, job.result && job.result.recorded], ["done", true], job.error);
      const copies = Array.from(g.items.values()).filter((i) => /^Permit( \d+)?\.pdf$/.test(i.name));
      same(copies.length, 1, "one file in OneDrive");
      same(Number((await client.run(() => sql("select count(*)::int as n from public.files where name like 'Permit%' and project_id = $1", [pid]), "owner"))[0].n), 1, "one row");
    });

    await check("Part 4 OneDrive: who may upload what - a field person without the switch, a viewer, the allowlist, the plan files (D3, the broad reading: any name, a money one too; their folders keep every test)", async () => {
      const ask = (o) => od.uploadSession(Object.assign({ projectId: pid, folder: "Documents", name: "a.pdf", size: 10 }, o));
      for (const k of ["field2", "viewer", "manager", "accountant"]) { client.as(id(k)); same((await refused(() => ask({}), "forbidden", k)).status, 403, k); }
      client.as(id("lead"));
      same((await refused(() => ask({ name: "tool.exe" }), "file_type", "a program")).status, 415, "exe");
      same((await refused(() => ask({ name: "Quote 3.pdf" }), "invalid", "a priced name without prices")).field, "name", "quote");
      same((await refused(() => ask({ name: "Estimate.pdf" }), "invalid", "an estimate's name without prices")).field, "name", "estimate");
      same((await refused(() => ask({ name: "Invoice 4.pdf" }), "invalid", "a non-plan money name without prices")).field, "name", "invoice pdf");
      // a plan file's folders keep every test: under a money, priced or amount folder, refused for the lead
      for (const relDir of ["Invoices", "Bids", "Deck $4,500"]) {
        same((await refused(() => ask({ name: "Level 3.takeoff", folder: "Floor Plans", relDir }), "invalid", "a plan under " + relDir)).field, "rel_dir", relDir);
      }
      same((await refused(() => ask({ relDir: "Items/12 - Beam" }), "invalid", "Documents/Items")).field, "rel_dir", "items");
      same((await refused(() => ask({ folder: "Photos" }), "invalid", "Photos")).field, "folder", "photos");
      // the lead (no prices or financials, the switch) uploads plan files with any name, a money one too (the broad
      // reading): recorded, listed and read back as typed
      const up = uploader();
      up.add({ projectId: pid, file: file(40, "Bid $12,000.takeoff"), folder: "Floor Plans", relDir: "", name: "Bid $12,000.takeoff" });
      up.add({ projectId: pid, file: file(30, "Plan.pdfnotes"), folder: "Floor Plans", relDir: "", name: "Plan.pdfnotes" });
      up.add({ projectId: pid, file: file(20, "Invoice 4.takeoff"), folder: "Floor Plans", relDir: "", name: "Invoice 4.takeoff" });
      const jobs = await settle(up);
      same(jobs.map((j) => [j.state, j.result && j.result.recorded]), [["done", true], ["done", true], ["done", true]], "the lead records all three: " + jobs.map((j) => j.error).join(" "));
      const listed = (await od.list(pid, "Floor Plans")).entries.map((e) => e.name);
      ok(["Bid $12,000.takeoff", "Plan.pdfnotes", "Invoice 4.takeoff"].every((n) => listed.includes(n)), "listed in OneDrive for the lead, as typed: " + JSON.stringify(listed));
      const rows = (await files.listCurrent(pid)).map((x) => x.name);
      ok(["Bid $12,000.takeoff", "Plan.pdfnotes", "Invoice 4.takeoff"].every((n) => rows.includes(n)), "and their rows read back (D3): " + JSON.stringify(rows));
      // the money-named plan's row: read by a field person with neither switch and a manager with prices only too
      for (const k of ["field2", "manager2"]) {
        client.as(id(k));
        ok((await files.listCurrent(pid)).some((x) => x.name === "Invoice 4.takeoff"), k + " reads Invoice 4.takeoff's row");
      }
      client.as(id("lead"));
      // an estimate PDF in the same folder stays hidden from the lead, and listed for prices
      const fp = Array.from(g.items.values()).find((i) => i.name === "Floor Plans" && i.folder && Array.from(g.items.values()).some((p) => p.id === i.parent && p.name === folderName));
      g.file(fp.id, "Estimate.pdf", 5);
      ok(!(await od.list(pid, "Floor Plans")).entries.some((e) => e.name === "Estimate.pdf"), "Estimate.pdf hidden for the lead");
      // a plan under a money folder (the admin's upload): in OneDrive, not recorded (priced_name - its folders' words),
      // and hidden from the lead with its folder
      client.as(id("admin"));
      const up2 = uploader();
      up2.add({ projectId: pid, file: file(20, "Level 4.takeoff"), folder: "Floor Plans", relDir: "Invoices", name: "Level 4.takeoff" });
      const [inv] = await settle(up2);
      same([inv.state, inv.result && inv.result.recorded, inv.result && inv.result.reason], ["done", false, "priced_name"], "a plan under Invoices lands unrecorded: " + inv.error);
      ok(Array.from(g.items.values()).some((i) => i.name === "Level 4.takeoff"), "it is in OneDrive");
      client.as(id("lead"));
      ok(!(await od.list(pid, "Floor Plans")).entries.some((e) => e.name === "Invoices"), "its Invoices folder hidden from the lead");
      await refused(() => od.list(pid, ["Floor Plans", "Invoices"]), "not_found", "listing into it");
      // a takeoff a manager with prices recorded: the lead's to list and read too (D3)
      client.as(id("manager2"));
      const up3 = uploader();
      up3.add({ projectId: pid, file: file(40, "L1.takeoff"), folder: "Floor Plans", relDir: "", name: "L1.takeoff" });
      const [job] = await settle(up3);
      same([job.state, job.result && job.result.recorded], ["done", true], "a manager with prices records a takeoff");
      ok((await od.list(pid, "Floor Plans")).entries.some((e) => e.name === "Estimate.pdf"), "Estimate.pdf listed for prices");
      client.as(id("lead"));
      ok((await od.list(pid, "Floor Plans")).entries.some((e) => e.name === "L1.takeoff"), "the manager's takeoff listed for the lead");
      ok((await files.listCurrent(pid)).some((x) => x.name === "L1.takeoff"), "and its row too (D3)");
      client.as(null);
    });

    await check("Part 4 OneDrive: rule M (the owner's answer of 2026-12-20, \"Markup follows its PDF\") - a PDF's markup file follows its PDF through the broker and the database: a lead with neither switch is refused \"Invoice 4.pdf.PDFNotes\", never lists or opens it and never reads its row, while \"Level 2.pdf.PDFNotes\" and \"Invoice 4.takeoff\" stay open; a manager with prices and without financials: the invoice's markup hidden like its PDF, the estimate's markup seen; the admin all", async () => {
      ok(typeof P.pdfOfMarkup === "function", "the broker has rule M (paths.ts pdfOfMarkup)");
      const fp = Array.from(g.items.values()).find((i) => i.name === "Floor Plans" && i.folder && Array.from(g.items.values()).some((p) => p.id === i.parent && p.name === folderName));
      const ask = (name) => od.uploadSession({ projectId: pid, folder: "Floor Plans", name, size: 10 });
      // the lead (the switch, no prices or financials): a priced or money PDF's markup refused by its name, as its PDF
      client.as(id("lead"));
      for (const name of ["Invoice 4.pdf.PDFNotes", "Estimate 2.pdf.PDFNotes", "Receipt 7.pdf 2.PDFNotes"]) {
        same((await refused(() => ask(name), "invalid", "the lead: " + name)).field, "name", name);
      }
      // ...a plain PDF's markup and a plan file that is no markup: any name, recorded and read back
      const up = uploader();
      up.add({ projectId: pid, file: file(30, "Level 2.pdf.PDFNotes"), folder: "Floor Plans", relDir: "", name: "Level 2.pdf.PDFNotes" });
      up.add({ projectId: pid, file: file(30, "Invoice 4.pdfnotes"), folder: "Floor Plans", relDir: "", name: "Invoice 4.pdfnotes" });
      const mine = await settle(up);
      same(mine.map((j) => [j.state, j.result && j.result.recorded]), [["done", true], ["done", true]], "the lead records them: " + mine.map((j) => j.error).join(" "));
      // the admin: the money and the priced PDFs' markups land in OneDrive unrecorded (record_onedrive_file reads the PDF's
      // name: priced_name, as for "Invoice 4.pdf"); their rows as DCR Desktop 2's PC copy adds them (the admin's own insert)
      client.as(id("admin"));
      const up2 = uploader();
      up2.add({ projectId: pid, file: file(20, "Invoice 4.pdf.PDFNotes"), folder: "Floor Plans", relDir: "", name: "Invoice 4.pdf.PDFNotes" });
      up2.add({ projectId: pid, file: file(20, "Estimate 2.pdf.PDFNotes"), folder: "Floor Plans", relDir: "", name: "Estimate 2.pdf.PDFNotes" });
      const theirs = await settle(up2);
      same(theirs.map((j) => [j.state, j.result && j.result.recorded, j.result && j.result.reason]), [["done", false, "priced_name"], ["done", false, "priced_name"]],
        "the admin's markups of an invoice and an estimate land unrecorded: " + theirs.map((j) => j.error).join(" "));
      const rowIds = {};
      for (const name of ["Invoice 4.pdf.PDFNotes", "Estimate 2.pdf.PDFNotes"]) {
        rowIds[name] = Number((await asAdmin("insert into public.files (project_id, folder, name, storage, rel_path, subpath) values ($1, 'plans', $2, 'local', $3, 'Floor Plans') returning id",
          [pid, name, folderName + "/Floor Plans/" + name]))[0].id);
      }
      const items = {};
      for (const e of (await od.list(pid, "Floor Plans")).entries) items[e.name] = e.id;
      const NAMES = ["Invoice 4.pdf.PDFNotes", "Estimate 2.pdf.PDFNotes", "Level 2.pdf.PDFNotes", "Invoice 4.pdfnotes", "Invoice 4.takeoff"];
      ok(NAMES.every((n) => items[n]), "the admin lists them all: " + JSON.stringify(Object.keys(items)));
      const rowsOf = async () => (await files.listCurrent(pid)).map((x) => x.name);
      const adminRows = await rowsOf();
      ok(NAMES.every((n) => adminRows.includes(n)), "and reads every row: " + JSON.stringify(adminRows.filter((n) => NAMES.includes(n))));
      // who sees what: the lead (neither switch), the manager with prices only, a field person with neither switch
      for (const [k, want] of [["lead", ["Level 2.pdf.PDFNotes", "Invoice 4.pdfnotes", "Invoice 4.takeoff"]], ["field2", ["Level 2.pdf.PDFNotes", "Invoice 4.pdfnotes", "Invoice 4.takeoff"]],
        ["manager2", ["Estimate 2.pdf.PDFNotes", "Level 2.pdf.PDFNotes", "Invoice 4.pdfnotes", "Invoice 4.takeoff"]]]) {
        client.as(id(k));
        const listed = (await od.list(pid, "Floor Plans")).entries.map((e) => e.name).filter((n) => NAMES.includes(n));
        same(listed.slice().sort(), want.slice().sort(), k + " lists in OneDrive");
        const rows = (await rowsOf()).filter((n) => NAMES.includes(n));
        same(rows.slice().sort(), want.slice().sort(), k + " reads the rows (the select policy's markup clause)");
        for (const n of NAMES.filter((x) => !want.includes(x))) {
          await refused(() => od.download(pid, items[n]), "not_found", k + " opens " + n);
          ok(OD.fileNameHidden(n, OD.viewerOf({ role: PEOPLE[k].role, can_see_prices: k === "manager2", can_see_financials: false })), "the page hides it too: " + k + " " + n);
        }
      }
      // the manager with prices only: the invoice's markup refused by its name, as "Invoice 4.pdf" (money: financials)
      client.as(id("manager2"));
      same((await refused(() => ask("Invoice 4.pdf.PDFNotes"), "invalid", "manager2: the invoice's markup")).field, "name", "manager2");
      client.as(null);
    });

    await check("Part 4 OneDrive: opening a file - a link on the OneDrive host only; a program never", async () => {
      client.as(id("field2"));
      const level2 = (await od.list(pid, ["Floor Plans", "Level 2"])).entries[0];
      const link = await od.download(pid, level2.id);
      ok(od.linkOk(link.url) && new URL(link.url).hostname === od.ONEDRIVE_HOST, "the link's host");
      const docs = (await od.list(pid, "Documents")).entries;
      const docsFolder = Array.from(g.items.values()).find((i) => i.name === "Documents" && i.folder && Array.from(g.items.values()).some((p) => p.id === i.parent && p.name === folderName));
      const exe = g.file(docsFolder.id, "Installer.exe", 5);
      same((await refused(() => od.download(pid, exe.id), "not_downloadable", "a program")).status, 403, "exe");
      ok(docs.length >= 1, "Documents listed");
    });

    if (!HAS_PLANS) {
      results.push({ section, name: "the plan buttons: op plans_for is not in DCR Desktop 2's broker yet - its checks wait for it", ok: true });
    } else {
      await check("the plan buttons: op plans_for - the takeoff folder not set up is a quiet {}; set up, a number and a count only", async () => {
        client.as(id("field"));
        takeoffSet = false;
        od.forgetPlans();
        same(await od.plansFor([pid]), {}, "not set up: nothing said");
        same((await refused(() => od.call({ op: "plans_for", project_ids: [pid] }), "takeoff_not_configured", "the raw answer")).status, 503, "503");
        takeoffSet = true;
        if ("ONEDRIVE_TAKEOFF_ITEM_ID" in (TW.SETTINGS_OK || {})) {
          // the made-up project's folder in the fake takeoff folder (when fake_graph.ts has one): a takeoff file right in
          // it - the only one that counts (the owner, 2026-10-27: never one in a sub-folder) - and one in Plans/Rev 2, one
          // in Backup, an autosave and a PDF that never count
          let want = null;
          if (g.takeoff && g.takeoff.id) {
            const tf = g.mkdir(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
            const plansDir = g.mkdir(tf.id, "Plans");
            g.file(tf.id, made.number + " Bid.takeoff", 10);
            g.file(g.mkdir(plansDir.id, "Rev 2").id, made.number + " Rev 2.takeoff", 10);
            g.file(g.mkdir(tf.id, "Backup").id, made.number + " Bid (old).takeoff", 10);
            g.file(plansDir.id, made.number + " Bid.takeoff.autosave", 10);
            g.file(plansDir.id, "A1 - Floor plan.pdf", 10);
            want = 1;
          }
          od.forgetPlans();
          const got = await od.plansFor([pid, Number(gone.id)]);
          same(Object.keys(got), [String(pid)], "the deleted project is left out");
          same(got[String(pid)].number, String(made.number), "the number, read under the caller's rules");
          ok(Number.isSafeInteger(got[String(pid)].plans) && got[String(pid)].plans >= 0, "a count");
          if (want !== null) same(got[String(pid)].plans, want, "the takeoff files right in its folder, never a sub-folder's, nothing else");
          const raw = await od.call({ op: "plans_for", project_ids: [pid] });
          same(Object.keys(raw).sort(), ["checked_at", "projects"], "the answer's fields");
          same(Object.keys(raw.projects[String(pid)]).sort(), ["number", "plans"], "no name, item id or link");
        }
        client.as(id("agents"));
        same((await refused(() => od.call({ op: "plans_for", project_ids: [pid] }), "forbidden", "the agents account")).status, 403, "agents");
        client.as(null);
        same((await refused(() => od.call({ op: "plans_for", project_ids: [pid] }), "auth", "signed out")).status, 401, "signed out");
      });
    }

    if (!HAS_SAVE || !HAS_LIBRARY) {
      results.push({ section, name: "the save back: ops plan_save_session / plan_save_done are not in DCR Desktop 2's broker yet - their check waits for them", ok: true });
    } else if (!(g.takeoff && g.takeoff.id && "ONEDRIVE_TAKEOFF_ITEM_ID" in (TW.SETTINGS_OK || {}))) {
      results.push({ section, name: "the save back: the fake Graph has no takeoff folder here - its check waits for one", ok: true });
    } else {
      await check("the save back (contract C1): Portal 2's repo and uploader over the REAL plan_save_session / plan_save_done - an admin's save replaces the plan (its id kept, a new version as plans_list says it); a device whose version is old saves a copy beside it; without the switch 403 - and the switch without prices " + (SWITCH_ONLY ? "passes the gate (2026-12-14)" : "403 (a broker from before 2026-12-14)"), async () => {
        client.as(id("admin"));
        const listed = (await od.plansList([pid]))[String(pid)];
        const plan = listed && listed.files.find((f) => f.name === made.number + " Bid.takeoff");
        ok(!!plan, "the made-up project's plan (the plan buttons' check made it)");
        const saveOf = (base, meta) => planUploader(plan.id, base, meta);
        const up = saveOf(plan.version, HAS_COMMIT ? { name: plan.name, hash: QX.quickXorHash(new Uint8Array(3 * OD.CHUNK_UNIT + 7)) } : null);
        up.add({ projectId: pid, file: file(3 * OD.CHUNK_UNIT + 7, plan.name), name: plan.name });
        const [job] = await settle(up);
        same(job.state, "done", "replaced: " + job.error);
        same([job.result.mode, job.result.id, job.result.size], ["replace", plan.id, 3 * OD.CHUNK_UNIT + 7], "the plan itself, by its id");
        ok(job.result.version !== plan.version, "a new version");
        if (HAS_COMMIT) {
          const commits = g.calls.filter((c) => c.method === "PUT" && c.body && typeof c.body === "object" && "@microsoft.graph.sourceUrl" in c.body);
          same(commits.length, 1, "committed once, by the broker (Graph's PUT with the session as its source)");
          same(job.result.version, "qx:" + QX.quickXorHash(new Uint8Array(3 * OD.CHUNK_UNIT + 7)), "OneDrive's quickXorHash is the device's (site/js/quickxor.js = quickxor.ts)");
        }
        const now = (await od.plansList([pid]))[String(pid)].files.find((f) => f.id === plan.id);
        same(now.version, job.result.version, "in plans_list's form exactly");
        // the device still has the old version: a copy beside it, never over the newer save
        const up2 = saveOf(plan.version);
        up2.add({ projectId: pid, file: file(100, plan.name), name: plan.name });
        const [copy] = await settle(up2);
        same(copy.state, "done", "a copy: " + copy.error);
        same(copy.result.mode, "copy", "the plan changed since the device got it");
        ok(/ - iPad \d{4}-\d{2}-\d{2} \d{4}\.takeoff$/.test(copy.result.name), "the copy's name: " + copy.result.name);
        same((await od.plansList([pid]))[String(pid)].files.find((f) => f.id === plan.id).version, job.result.version, "the plan untouched");
        // the Plans Library for everyone signed in (D1): a lead and a viewer without prices list the plans and get a link,
        // the names as they are (D2); the viewer is never offered the save back; the agents account 403
        for (const k of ["lead", "viewer"]) {
          client.as(id(k));
          const theirs = (await od.plansList([pid]))[String(pid)];
          const p = theirs && theirs.files.find((f) => f.id === plan.id);
          ok(!!p && p.name === plan.name, k + " lists the plan, its name as it is");
          const l = await od.planLink(pid, plan.id);
          ok(od.linkOk(l.url) && l.name === plan.name, k + " gets its link");
          if (k === "viewer") same([theirs.saveBack, l.saveBack], [false, false], "a viewer: never the save back");
        }
        client.as(id("agents"));
        same((await refused(() => od.plansList([pid]), "forbidden", "the agents account")).status, 403, "agents: plans_list");
        // (the request key of a never-published Portal: any other key is 400, as the broker's onlyKeys)
        client.as(id("lead"));
        same((await refused(() => od.call({ op: "plans_list", project_ids: [pid], masked: true }), "", "a request key no Portal sends")).status, 400, "masked: 400");
        // the gate: "Can upload to OneDrive" (the owner's Q2, 2026-11-04), prices or not since 2026-12-14 - a manager
        // without the switch (and without prices) is refused with the switch's words; a field person with the switch and
        // without prices gets a session (the broker's switch ONEDRIVE_PLAN_SAVE is test_world.ts's "all" here) - nothing is
        // uploaded on it. A broker from before 2026-12-14 (PLAN_SAVE_FORBIDDEN still exported) refuses them both
        client.as(id("manager"));
        const m = await refused(() => od.planSaveSession({ projectId: pid, itemId: plan.id, version: now.version, size: 5 }), "forbidden", "manager");
        same(m.status, 403, "manager");
        if (SWITCH_ONLY) ok(/Can upload to OneDrive/.test(String(m.message)), "the switch's words: " + m.message);
        client.as(id("field"));
        if (SWITCH_ONLY) {
          const sess = await od.planSaveSession({ projectId: pid, itemId: plan.id, version: now.version, size: 5 });
          same(sess.mode, "replace", "the field person with the switch and without prices: a session on the plan");
          ok(!!sess.ticket && !!sess.uploadUrl, "a ticket and an upload address");
        } else {
          same((await refused(() => od.planSaveSession({ projectId: pid, itemId: plan.id, version: now.version, size: 5 }), "forbidden", "field")).status, 403, "field");
        }
        client.as(null);
      });
      if (!HAS_COMMIT) {
        results.push({ section, name: "the save back's review round: op plan_save_commit is not in DCR Desktop 2's broker yet - its check waits for it", ok: true });
      } else {
        await check("the save back's review round (contract addendum 2, C1b) through Portal 2's parts over the REAL broker: an office save during the upload makes the same upload a copy; a desktop-style save (the old item into Backup, a new one on the name) a copy found by name; an identical re-save is saved; a commit whose answer was lost settles with plan_save_done and the hash", async () => {
          client.as(id("admin"));
          // plans_list answers are kept 2 minutes by the broker: each look is past that (the broker's own clock)
          const files = async () => { clock.t += 3 * 60 * 1000; return (await od.plansList([pid]))[String(pid)].files; };
          const tf = g.child(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
          ok(!!tf, "the made-up project's takeoff folder (the plan buttons' check made it)");
          const it = g.file(tf.id, made.number + " Walls.takeoff", 10);
          const plan = (await files()).find((x) => x.id === it.id);
          ok(!!plan, "a made-up plan for these checks");
          const bytesN = (n, v) => new Uint8Array(n).fill(v);
          const sendIt = async (base, meta, bytes) => {
            const up = planUploader(it.id, base, meta);
            up.add({ projectId: pid, file: new File([bytes], plan.name), name: plan.name });
            return (await settle(up))[0];
          };
          // (1) the office saves the plan in place while the iPad's replace goes up: the SAME upload is the copy
          const b1 = bytesN(2 * OD.CHUNK_UNIT + 3, 1);
          atLast = () => g.write(it.id, 77);
          const j1 = await sendIt(plan.version, { name: plan.name, hash: QX.quickXorHash(b1) }, b1);
          same([j1.state, j1.result && j1.result.mode], ["done", "copy"], "a copy: " + j1.error);
          ok(/ - iPad \d{4}-\d{2}-\d{2} \d{4}\.takeoff$/.test(j1.result.name), "the copy's name: " + j1.result.name);
          same(j1.result.version, "qx:" + QX.quickXorHash(b1), "the copy holds exactly the save");
          same((await files()).find((x) => x.id === it.id).size, 77, "the office's save is still the plan: never overwritten");
          // (2) a desktop-style save: the old item moved into Backup, a new item on the plan's name - found by the name
          const v2 = (await files()).find((x) => x.id === it.id).version;
          const backup = g.child(tf.id, "Backup") || g.mkdir(tf.id, "Backup");
          g.items.get(it.id).parent = backup.id;
          const fresh = g.file(tf.id, plan.name, 55);
          const b2 = bytesN(OD.CHUNK_UNIT + 9, 2);
          const j2 = await sendIt(v2, { name: plan.name, hash: QX.quickXorHash(b2) }, b2);
          same([j2.state, j2.result && j2.result.mode], ["done", "copy"], "found by name, a copy beside it: " + j2.error);
          same([g.items.get(it.id).size, g.items.get(it.id).parent], [77, backup.id], "the Backup item untouched");
          same((await refused(() => od.planSaveSession({ projectId: pid, itemId: it.id, version: v2, size: 5 }), "not_found", "no name")).status, 404, "without the name: 404");
          // (3) a byte-identical re-save of the new item: replace onto its own bytes - saved, no not_saved, no copy
          const v3 = (await files()).find((x) => x.id === fresh.id).version;
          const b3 = bytesN(OD.CHUNK_UNIT + 1, 3);
          const m3 = { itemId: fresh.id, name: plan.name, hash: QX.quickXorHash(b3) };
          const j3 = await sendIt(v3, m3, b3);
          same([j3.state, j3.result && j3.result.mode, j3.result && j3.result.id], ["done", "replace", fresh.id], "replaced: " + j3.error);
          const j3b = await sendIt(j3.result.version, m3, b3);
          same([j3b.state, j3b.result && j3b.result.mode, j3b.result && j3b.result.version], ["done", "replace", j3.result.version], "the identical re-save: " + j3b.error);
          // (4) the commit landed, its answer lost: plan_save_done with the hash finds it; the commit asked again settles too
          const b4 = bytesN(OD.CHUNK_UNIT + 5, 4);
          const h4 = QX.quickXorHash(b4);
          const s4 = await od.planSaveSession({ projectId: pid, itemId: fresh.id, version: j3b.result.version, size: b4.length, name: plan.name });
          same([s4.mode, s4.commit], ["replace", "broker"], "a deferred replace");
          const put = (a, z, body) => transport({ method: "PUT", url: s4.uploadUrl, headers: { "Content-Range": "bytes " + a + "-" + z + "/" + b4.length }, body });
          same((await put(0, OD.CHUNK_UNIT - 1, new Blob([b4.subarray(0, OD.CHUNK_UNIT)]))).status, 202, "a chunk");
          same((await put(OD.CHUNK_UNIT, b4.length - 1, new Blob([b4.subarray(OD.CHUNK_UNIT)]))).status, 202, "the last chunk commits nothing");
          same((await refused(() => od.planSaveDone(pid, fresh.id, s4.ticket, h4), "not_saved", "before the commit")).status, 409, "nothing landed yet");
          same((await od.planSaveCommit({ projectId: pid, itemId: fresh.id, ticket: s4.ticket, uploadUrl: s4.uploadUrl, hash: h4 })).mode, "replace", "committed");
          same((await od.planSaveDone(pid, fresh.id, s4.ticket, h4)).mode, "replace", "settled by plan_save_done with the hash");
          same((await od.planSaveCommit({ projectId: pid, itemId: fresh.id, ticket: s4.ticket, uploadUrl: s4.uploadUrl, hash: h4 })).mode, "replace", "the commit asked again: settled, no copy");
          same((await refused(() => od.planSaveDone(pid, fresh.id, s4.ticket, QX.quickXorHash(b3)), "not_saved", "another hash")).status, 409, "another hash is not this save");
          client.as(null);
        });
      }
      if (!HAS_SWITCH) {
        results.push({ section, name: "the save back's repair round: the broker has no save_back_off yet (contract addendum 3) - its check waits for it", ok: true });
      } else {
        await check("the save back's repair round (contract addendum 3) through Portal 2's parts over the REAL broker: the switch (off: save_back false, 503 save_back_off; only:<number>); every replace checked by the version history - OneDrive ignoring the deferral with an office save during the upload is put back and sent as a copy (landed), a refused PUT commits by the POST (verified), both refused is plan_changed why refused, no history is unverified; a hashless deferred ticket past 48 hours needs the hash", async () => {
          client.as(id("admin"));
          const files = async () => { clock.t += 3 * 60 * 1000; return (await od.plansList([pid]))[String(pid)]; };
          const tf = g.child(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
          ok(!!tf, "the made-up project's takeoff folder");
          const it = g.file(tf.id, made.number + " Roof.takeoff", 10);
          const planOf = async () => (await files()).files.find((x) => x.id === it.id);
          const reset = () => Object.assign(g.script, { deferCommit: "honoured", putCommit: "accepted", putIfMatch: "honoured", postIfMatch: "honoured", postStatus: 0,
            versions: "on", restoreStatus: 0 });
          const sendIt = async (meta, bytes) => {
            const plan = await planOf();
            const up = planUploader(it.id, plan.version, Object.assign(meta, { name: plan.name, hash: QX.quickXorHash(bytes) }));          // (meta: the check reads its why after)
            up.add({ projectId: pid, file: new File([bytes], plan.name), name: plan.name });
            return (await settle(up))[0];
          };
          const bytesN = (n, v) => new Uint8Array(n).fill(v);
          try {
            // (D1) the switch: off - save_back false for the admin, plan_save_session 503 save_back_off; only another project's
            // number - the same; only this one's - on
            for (const [v, on] of [["off", false], ["only:A999T9", false], ["only:" + made.number, true], ["not a setting", false], [undefined, true]]) {
              planSave = v;
              const p = await files();
              same(p.saveBack, on, "plans_list save_back, " + String(v));
              same((await od.planLink(pid, it.id)).saveBack, on, "plan_link save_back, " + String(v));
              if (!on) same((await refused(() => od.planSaveSession({ projectId: pid, itemId: it.id, version: p.files.find((x) => x.id === it.id).version, size: 5 }), "save_back_off", String(v))).status, 503, String(v));
            }
            ok(logs.some((l) => /ONEDRIVE_PLAN_SAVE not understood: off/.test(l)) && !logs.some((l) => /not a setting/.test(l)), "a setting not understood is said, never its value");
            planSave = undefined;
            // (D3) OneDrive ignoring the deferral, an office save landing during the upload: the last chunk commits over it (200);
            // Portal 2 says so (landed), the broker's version check finds the office save under it, puts it back, and the
            // same save goes again as a copy - the office save stays the plan
            reset();
            g.script.deferCommit = "ignored";
            logs.length = 0;
            atLast = () => { clock.t += 5000; g.write(it.id, 77); };
            const b1 = bytesN(2 * OD.CHUNK_UNIT + 5, 31);
            const m1 = {};
            const j1 = await sendIt(m1, b1);
            same([j1.state, j1.result && j1.result.mode, m1.why], ["done", "copy", "changed"], "a copy: " + j1.error);
            ok(logs.some((l) => /OneDrive committed at the last chunk: deferCommit not honoured here/.test(l)), "the broker heard landed");
            ok(logs.some((l) => /crossed: the office save was put back/.test(l)), "and put the office save back");
            same((await planOf()).size, 77, "the office save is the plan again");
            same(j1.result.version, "qx:" + QX.quickXorHash(b1), "the copy holds exactly the save");
            // (D2 attempt B) the PUT commit refused (a OneDrive that commits a deferred session by its POST only): the POST
            reset();
            g.script.putCommit = "refused";
            logs.length = 0;
            clock.t += 5000;
            const b2 = bytesN(OD.CHUNK_UNIT + 7, 32);
            const j2 = await sendIt({}, b2);
            same([j2.state, j2.result && j2.result.mode, j2.result && j2.result.verified], ["done", "replace", true], "replaced by the POST: " + j2.error);
            ok(logs.some((l) => /the PUT commit was refused \(400\): the POST commit/.test(l)), "the PUT, then the POST");
            // (D5) both refused: plan_changed {why: "refused"} - sent again as a copy, nobody blamed
            g.script.postStatus = 400;
            clock.t += 5000;
            const m3 = {};
            const j3 = await sendIt(m3, bytesN(OD.CHUNK_UNIT + 9, 33));
            same([j3.state, j3.result && j3.result.mode, m3.why], ["done", "copy", "refused"], "a copy: " + j3.error);
            // no version history to read: saved, verified false (the go-live self-test's line)
            reset();
            g.script.versions = "failing";
            logs.length = 0;
            clock.t += 5000;
            const j4 = await sendIt({}, bytesN(OD.CHUNK_UNIT + 11, 34));
            same([j4.state, j4.result && j4.result.mode, j4.result && j4.result.verified], ["done", "replace", false], "unverified: " + j4.error);
            ok(logs.some((l) => /version history not available: unverified/.test(l)), "said in the log");
            // (D4) a deferred replace's ticket past 48 hours without a hash: not_saved {need: "hash"}
            reset();
            const p5 = await planOf();
            const s5 = await od.planSaveSession({ projectId: pid, itemId: it.id, version: p5.version, size: 9, name: p5.name });
            same(s5.commit, "broker", "a deferred replace");
            clock.t += 49 * 3600 * 1000;
            const e5 = await refused(() => od.planSaveDone(pid, it.id, s5.ticket), "not_saved", "48 hours, no hash");
            same([e5.status, e5.info && e5.info.need], [409, "hash"], "the hash is needed");
          } finally {
            reset();
            atLast = null;
            planSave = undefined;
          }
          client.as(null);
        });
      }
      if (!HAS_SWITCH || !HAS_R2) {
        results.push({ section, name: "the save back's repair round 2: the broker has no HASH_WAIT_MS yet (the version check across pages) - its check waits for it", ok: true });
      } else {
        await check("the save back's repair round 2 through Portal 2's parts over the REAL broker: an office save between attempt B's own walk and its POST (If-Match honoured: the same upload as the copy; ignored: put back, a copy); a LATER page's plan_save_done checks a deferred replace OneDrive committed at the last chunk over an office save (put back, 409 not_saved) and answers verified otherwise (Portal 2 adopts only that); a restore refused is 503 and asked again; a moment's trouble listing the versions is 503, never unverified", async () => {
          client.as(id("admin"));
          const files = async () => { clock.t += 3 * 60 * 1000; return (await od.plansList([pid]))[String(pid)]; };
          const tf = g.child(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
          ok(!!tf, "the made-up project's takeoff folder");
          const it = g.file(tf.id, made.number + " Deck.takeoff", 10);
          const planOf = async () => (await files()).files.find((x) => x.id === it.id);
          const reset = () => Object.assign(g.script, { deferCommit: "honoured", putCommit: "accepted", putIfMatch: "honoured", postIfMatch: "honoured", postStatus: 0,
            versions: "on", versionsStatus: 403, restoreStatus: 0 });
          const bytesN = (n, v) => new Uint8Array(n).fill(v);
          const sendIt = async (meta, bytes) => {
            const plan = await planOf();
            const up = planUploader(it.id, plan.version, Object.assign(meta, { name: plan.name, hash: QX.quickXorHash(bytes) }));
            up.add({ projectId: pid, file: new File([bytes], plan.name), name: plan.name });
            return (await settle(up))[0];
          };
          /** a deferred replace's chunks by hand, never committed by this page (it closed; its upload address is gone) */
          const upOnly = async (bytes) => {
            const plan = await planOf();
            const s = await od.planSaveSession({ projectId: pid, itemId: it.id, version: plan.version, size: bytes.length, name: plan.name });
            same([s.mode, s.commit], ["replace", "broker"], "a deferred replace");
            const put = (a, z) => transport({ method: "PUT", url: s.uploadUrl, headers: { "Content-Range": "bytes " + a + "-" + z + "/" + bytes.length }, body: new Blob([bytes.subarray(a, z + 1)]) });
            same((await put(0, OD.CHUNK_UNIT - 1)).status, 202, "a chunk");
            return { s, base: plan.version, last: await put(OD.CHUNK_UNIT, bytes.length - 1) };
          };
          try {
            // (1) the PUT commit refused, an office save between attempt B's own walk and its POST
            for (const [postIfMatch, line] of [["honoured", /the plan changed just now \(412\): the same upload is committed as a copy/], ["ignored", /crossed: the office save was put back/]]) {
              reset();
              Object.assign(g.script, { putCommit: "refused", postIfMatch });
              logs.length = 0;
              clock.t += 5000;
              let fired = false;
              onFetch = (url, init) => {
                if (!fired && String(init.method || "").toUpperCase() === "POST" && g.sessions.has(url)) { fired = true; clock.t += 30000; g.write(it.id, 77); }
              };
              const m1 = {};
              const b1 = bytesN(OD.CHUNK_UNIT + 13, postIfMatch === "honoured" ? 41 : 42);
              const j1 = await sendIt(m1, b1);
              onFetch = null;
              same([j1.state, j1.result && j1.result.mode, fired], ["done", "copy", true], postIfMatch + ": a copy: " + j1.error);
              ok(logs.some((l) => /the PUT commit was refused \(400\): the POST commit/.test(l)) && logs.some((l) => line.test(l)), postIfMatch + ": " + JSON.stringify(logs));
              same((await planOf()).size, 77, postIfMatch + ": the office save is the plan");
              same(j1.result.version, "qx:" + QX.quickXorHash(b1), postIfMatch + ": the copy holds exactly the save");
              if (postIfMatch === "ignored") same(m1.why, "changed", "the copy words: an office save");
            }
            // (2) a LATER page settles a deferred replace OneDrive committed at the last chunk while the office saved: its
            // plan_save_done is checked as a commit is - put back, 409 not_saved (the device sends it again: a copy)
            reset();
            g.script.deferCommit = "ignored";
            logs.length = 0;
            clock.t += 5000;
            const b2 = bytesN(OD.CHUNK_UNIT + 15, 43);
            atLast = () => { clock.t += 5000; g.write(it.id, 77); };
            const u2 = await upOnly(b2);
            same(u2.last.status, 200, "OneDrive committed it at the last chunk (over the office save)");
            const e2 = await refused(() => od.planSaveDone(pid, it.id, u2.s.ticket, QX.quickXorHash(b2)), "not_saved", "a later page's settle");
            same(e2.status, 409, "the crossing is not this save as the plan");
            ok(logs.some((l) => /onedrive plan_save_done: crossed: the office save was put back/.test(l)) &&
              logs.some((l) => /onedrive plan_save_done: not saved as the plan \(the check above\): the save is sent again/.test(l)), JSON.stringify(logs));
            same((await planOf()).size, 77, "the office save is the plan again");
            same((await od.planSaveSession({ projectId: pid, itemId: it.id, version: u2.base, size: b2.length, name: it.name })).mode,
              "copy", "the device's send again (its old base) is a copy");
            // ...no crossing: plan_save_done answers verified - the only answer Portal 2's settle adopts
            clock.t += 5000;
            const b3 = bytesN(OD.CHUNK_UNIT + 17, 44);
            const u3 = await upOnly(b3);
            const d3 = await od.planSaveDone(pid, it.id, u3.s.ticket, QX.quickXorHash(b3));
            same([d3.mode, d3.verified], ["replace", true], "checked by plan_save_done");
            same([PL.uncheckedReplace({ commit: "broker", mode: "replace" }, d3), PL.uncheckedReplace({ commit: "broker", mode: "replace" }, Object.assign({}, d3, { verified: undefined }))],
              [false, true], "Portal 2 adopts it; without its verified it would not");
            // (3) a restore Microsoft refuses: 503 (Retry-After 30), asked again - never plan_changed with the iPad's bytes
            // over the office save; once it goes through, put back
            reset();
            Object.assign(g.script, { deferCommit: "ignored", restoreStatus: 503 });
            logs.length = 0;
            clock.t += 5000;
            const b4 = bytesN(OD.CHUNK_UNIT + 19, 45);
            atLast = () => { clock.t += 5000; g.write(it.id, 77); };
            const u4 = await upOnly(b4);
            const c4 = { projectId: pid, itemId: it.id, ticket: u4.s.ticket, uploadUrl: u4.s.uploadUrl, hash: QX.quickXorHash(b4), landed: true };
            const e4 = await refused(() => od.planSaveCommit(c4), "busy", "the restore refused");
            same([e4.status, e4.retryAfter], [503, fn.CHECK_RETRY_S], "asked again in 30 seconds");
            same((await planOf()).version, "qx:" + QX.quickXorHash(b4), "still the iPad's bytes: nothing told as done");
            g.script.restoreStatus = 0;
            const e4b = await refused(() => od.planSaveCommit(c4), "plan_changed", "the retry");
            same(e4b.info && e4b.info.why, "changed", "put back now");
            same((await planOf()).size, 77, "the office save is the plan again");
            // (4) the versions listing in a moment's trouble: 503, never "unverified"
            reset();
            Object.assign(g.script, { versions: "failing", versionsStatus: 503 });
            clock.t += 5000;
            const b5 = bytesN(OD.CHUNK_UNIT + 21, 46);
            const u5 = await upOnly(b5);
            const c5 = { projectId: pid, itemId: it.id, ticket: u5.s.ticket, uploadUrl: u5.s.uploadUrl, hash: QX.quickXorHash(b5) };
            same((await refused(() => od.planSaveCommit(c5), "busy", "the listing failing")).status, 503, "busy");
            g.script.versions = "on";
            const ok5 = await od.planSaveCommit(c5);
            same([ok5.mode, ok5.verified], ["replace", true], "checked once the listing answers");
          } finally {
            reset();
            atLast = null;
            onFetch = null;
          }
          client.as(null);
        });
      }
      if (!HAS_R3) {
        results.push({ section, name: "the save back's repair round 3: the broker has no PLAN_UNPROVED yet (contract addendum 4) - its check waits for it", ok: true });
      } else {
        await check("the save back's repair round 3 (contract addendum 4) through Portal 2's parts over the REAL broker: no deferred replace committed or settled without the hash (need hash at once, nothing written); OneDrive giving no hash to finish a check - 503 with the Retry-After Portal 2's timer asks again at, then unproved (plan_changed / not_saved why unproved, nothing put back, the admin's log line); a retried commit after the check's 503 on a committed session Microsoft keeps usable - checked and put back, never a copy (E3); an identical re-save found landed without its commit - verified, nothing put back", async () => {
          client.as(id("admin"));
          const files = async () => { clock.t += 3 * 60 * 1000; return (await od.plansList([pid]))[String(pid)]; };
          const tf = g.child(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
          ok(!!tf, "the made-up project's takeoff folder");
          const it = g.file(tf.id, made.number + " Porch.takeoff", 10);
          const planOf = async () => (await files()).files.find((x) => x.id === it.id);
          const reset = () => Object.assign(g.script, { deferCommit: "honoured", putCommit: "accepted", putIfMatch: "honoured", postIfMatch: "honoured", postStatus: 0,
            versions: "on", versionsStatus: 403, restoreStatus: 0, hashLater: false, afterCommit: "gone" });
          const bytesN = (n, v) => new Uint8Array(n).fill(v);
          /** a deferred replace's chunks by hand, its commit left to the check */
          const upOnly = async (bytes) => {
            const plan = await planOf();
            const s = await od.planSaveSession({ projectId: pid, itemId: it.id, version: plan.version, size: bytes.length, name: plan.name });
            same([s.mode, s.commit], ["replace", "broker"], "a deferred replace");
            const put = (a, z) => transport({ method: "PUT", url: s.uploadUrl, headers: { "Content-Range": "bytes " + a + "-" + z + "/" + bytes.length }, body: new Blob([bytes.subarray(a, z + 1)]) });
            same((await put(0, OD.CHUNK_UNIT - 1)).status, 202, "a chunk");
            return { s, base: plan.version, last: await put(OD.CHUNK_UNIT, bytes.length - 1) };
          };
          const contentOf = async () => (await planOf()).size;
          const NOT_PROVED = "crossed: not proved (OneDrive gave no hash): check the plan's version history by hand";
          try {
            // (E1) no hash: a deferred replace is never committed or settled - 409 not_saved {need: "hash"} at once (right
            // after the session, not past 48 hours), nothing written; Portal 2 waits on it (need_hash: long, never final)
            reset();
            clock.t += 5000;
            const b1 = bytesN(OD.CHUNK_UNIT + 23, 51);
            const u1 = await upOnly(b1);
            same(u1.last.status, 202, "the last chunk commits nothing");
            const writes = g.writes ? g.writes.length : null;
            logs.length = 0;
            for (const landed of [false, true]) {
              const e = await refused(() => od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u1.s.ticket, uploadUrl: u1.s.uploadUrl, landed }), "not_saved", "no hash, landed " + landed);
              same([e.status, e.info && e.info.need, e.message], [409, "hash", fn.NEED_HASH], "need hash, landed " + landed);
            }
            const ed = await refused(() => od.planSaveDone(pid, it.id, u1.s.ticket), "not_saved", "plan_save_done, no hash");
            same([ed.info && ed.info.need], ["hash"], "plan_save_done too");
            ok(logs.filter((l) => /a deferred replace is committed or settled only with the file's hash: not saved, the hash is needed/.test(l)).length === 3, JSON.stringify(logs));
            same((await planOf()).version, u1.base, "nothing committed: the plan as it was");
            if (writes !== null) same(g.writes.length, writes, "nothing written in OneDrive");
            ok(PL.LONG_WAIT.includes("need_hash") && PL.sendWaitMs("need_hash", 1) >= PL.LONG_WAIT_MS && !PL.SEND_FINAL.includes("need_hash"), "Portal 2: a long wait, never final");
            // ...with the hash: committed (the same session)
            const c1 = await od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u1.s.ticket, uploadUrl: u1.s.uploadUrl, hash: QX.quickXorHash(b1) });
            same([c1.mode, c1.verified], ["replace", true], "with the hash: committed and verified");
            // (E1) OneDrive committed at the last chunk over an office save and gives no hash of the newest version: 503 busy
            // with Retry-After 30 (Portal 2's E7 timer at 30 s) until HASH_WAIT_MS after the plan's change, then "unproved"
            for (const op of ["plan_save_commit", "plan_save_done"]) {
              reset();
              Object.assign(g.script, { deferCommit: "ignored", hashLater: true });
              clock.t += 5000;
              const b2 = bytesN(OD.CHUNK_UNIT + 25, op === "plan_save_commit" ? 52 : 53);
              atLast = () => { clock.t += 5000; g.write(it.id, 77); };
              const u2 = await upOnly(b2);
              same(u2.last.status, 200, op + ": OneDrive committed it at the last chunk (over the office save)");
              const h2 = QX.quickXorHash(b2);
              const ask = () => (op === "plan_save_commit" ? od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u2.s.ticket, uploadUrl: u2.s.uploadUrl, hash: h2, landed: true })
                : od.planSaveDone(pid, it.id, u2.s.ticket, h2));
              logs.length = 0;
              const w2 = await refused(ask, "busy", op + ": OneDrive may hash it yet");
              same([w2.status, w2.retryAfter, PL.checkAgainMs(w2.retryAfter)], [503, fn.CHECK_RETRY_S, 30000], op + ": Portal 2 reads the Retry-After: its timer asks again in 30 s");
              ok(logs.some((l) => /asked again/.test(l)), op + ": " + JSON.stringify(logs));
              clock.t += fn.HASH_WAIT_MS + 60 * 1000;
              logs.length = 0;
              const end = await refused(ask, op === "plan_save_commit" ? "plan_changed" : "not_saved", op + ": unproved");
              same([end.status, end.info && end.info.why, end.message], [409, "unproved", fn.PLAN_UNPROVED], op + ": why unproved, the broker's words");
              if (op === "plan_save_commit") same(end.info.retry, "copy", "sent again as a copy");
              ok(logs.some((l) => l === "onedrive " + op + ": " + NOT_PROVED), op + ": the admin's log line " + JSON.stringify(logs));
              same(await contentOf(), b2.length, op + ": nothing put back (the plan holds the iPad's bytes; the office save is in the history)");
              ok(!/nothing was overwritten/.test(PL.unprovedTold("x.takeoff", "iPad")) && /version history/.test(PL.unprovedTold("x.takeoff", "iPad")), "Portal 2's words never say nothing was overwritten");
              same((await od.planSaveSession({ projectId: pid, itemId: it.id, version: u2.base, size: b2.length, name: it.name, mode: "copy" })).mode, "copy", op + ": the device's send again is a copy");
            }
            // (E3) a restore that did not go through after attempt A's PUT committed over an office save, and the commit asked
            // again with the same body - Microsoft keeping the committed session usable: checked as a commit (the plan holds
            // this save by its hash), put back, plan_changed - never the same upload committed as a copy
            for (const afterCommit of ["gone", "usable"]) {
              reset();
              Object.assign(g.script, { putIfMatch: "ignored", restoreStatus: 503, afterCommit });
              clock.t += 5000;
              const b3 = bytesN(OD.CHUNK_UNIT + 27, afterCommit === "gone" ? 54 : 55);
              const u3 = await upOnly(b3);
              let fired = false;
              onFetch = (url, init) => {
                if (!fired && String(init.method || "").toUpperCase() === "PUT" && new RegExp("/items/" + encodeURIComponent(it.id) + "$").test(new URL(url).pathname)) {
                  fired = true; clock.t += 30000; g.write(it.id, 77);
                }
              };
              const c3 = { projectId: pid, itemId: it.id, ticket: u3.s.ticket, uploadUrl: u3.s.uploadUrl, hash: QX.quickXorHash(b3) };
              const e3 = await refused(() => od.planSaveCommit(c3), "busy", afterCommit + ": the restore refused");
              onFetch = null;
              same([fired, e3.retryAfter], [true, fn.CHECK_RETRY_S], afterCommit + ": the office save came between the walk and the PUT; asked again in 30 s");
              same(await contentOf(), b3.length, afterCommit + ": the iPad's bytes over the office save for now");
              g.script.restoreStatus = 0;
              clock.t += fn.CHECK_RETRY_S * 1000;
              const before = (await files()).files.length;
              logs.length = 0;
              const e3b = await refused(() => od.planSaveCommit(c3), "plan_changed", afterCommit + ": the retry");
              same(e3b.info && e3b.info.why, "changed", afterCommit + ": put back now");
              ok(logs.some((l) => /crossed: the office save was put back/.test(l)) && !logs.some((l) => /committed as a copy/.test(l)), afterCommit + ": " + JSON.stringify(logs));
              same([await contentOf(), (await files()).files.length], [77, before], afterCommit + ": the office save is the plan again, and no copy of the same upload was made");
            }
            // (dd29c6a) an identical re-save found landed WITHOUT its commit (a later page's settle after the 202): the newest
            // version is the base itself, byte for byte this save - verified, and the older version under it never put back
            reset();
            clock.t += 5000;
            const b4 = bytesN(OD.CHUNK_UNIT + 29, 56);
            const u4 = await upOnly(b4);
            same((await od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u4.s.ticket, uploadUrl: u4.s.uploadUrl, hash: QX.quickXorHash(b4) })).mode, "replace", "the first save");
            clock.t += 5000;
            const u5 = await upOnly(b4);
            same(u5.last.status, 202, "the same bytes again, never committed");
            const vBefore = (await planOf()).version;
            const d5 = await od.planSaveDone(pid, it.id, u5.s.ticket, QX.quickXorHash(b4));
            same([d5.mode, d5.verified, (await planOf()).version], ["replace", true, vBefore], "verified, nothing put back");
          } finally {
            reset();
            atLast = null;
            onFetch = null;
          }
          client.as(null);
        });
      }
      if (!HAS_R3B) {
        results.push({ section, name: "the save back's final check round 3b: the broker has no listing rule (shownUnder, listed) yet - its check waits for it", ok: true });
      } else {
        await check("the save back's final check round 3b through Portal 2's parts over the REAL broker: the version check's own 503 says why \"checking\" (Retry-After 30) and Portal 2 reads it as the check (checkWaitOf; the uploader's job checking - never 'not sent'); a newer office save on top of an iPad save that went over one - the retry after OneDrive's late hash and a later page's plan_save_done - unproved with the admin's line, nothing put back (the iPad's bytes right on the base: the plain changed before the broker's repair round 4, unproved since); two commits of one save overlapping - the second one's 412 read afresh: checked, a replace, never the same bytes as a copy", async () => {
          client.as(id("admin"));
          const files = async () => { clock.t += 3 * 60 * 1000; return (await od.plansList([pid]))[String(pid)]; };
          const tf = g.child(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
          ok(!!tf, "the made-up project's takeoff folder");
          const it = g.file(tf.id, made.number + " Deck.takeoff", 10);
          const planOf = async () => (await files()).files.find((x) => x.id === it.id);
          const reset = () => Object.assign(g.script, { deferCommit: "honoured", putCommit: "accepted", putIfMatch: "honoured", postIfMatch: "honoured", postStatus: 0,
            versions: "on", versionsStatus: 403, restoreStatus: 0, hashLater: false, afterCommit: "gone" });
          const bytesN = (n, v) => new Uint8Array(n).fill(v);
          const upOnly = async (bytes) => {
            const plan = await planOf();
            const s = await od.planSaveSession({ projectId: pid, itemId: it.id, version: plan.version, size: bytes.length, name: plan.name });
            same([s.mode, s.commit], ["replace", "broker"], "a deferred replace");
            const put = (a, z) => transport({ method: "PUT", url: s.uploadUrl, headers: { "Content-Range": "bytes " + a + "-" + z + "/" + bytes.length }, body: new Blob([bytes.subarray(a, z + 1)]) });
            same((await put(0, OD.CHUNK_UNIT - 1)).status, 202, "a chunk");
            return { s, base: plan.version, last: await put(OD.CHUNK_UNIT, bytes.length - 1) };
          };
          const restores = () => g.calls.filter((c) => c.method === "POST" && /\/restoreVersion$/.test(new URL(c.url).pathname)).length;
          const BY_HAND = "crossed: not put back (newer save): check the plan's version history by hand";
          try {
            // (N1) OneDrive committed at the last chunk over an office save X and has no hash of it yet: the check's own
            // 503, why "checking", Retry-After 30 - Portal 2's parts read it as the check
            reset();
            Object.assign(g.script, { deferCommit: "ignored", hashLater: true });
            clock.t += 5000;
            const b1 = bytesN(OD.CHUNK_UNIT + 31, 61);
            atLast = () => { clock.t += 5000; g.write(it.id, 77); };
            const u1 = await upOnly(b1);
            same(u1.last.status, 200, "OneDrive committed it at the last chunk (over the office save X)");
            const c1 = { projectId: pid, itemId: it.id, ticket: u1.s.ticket, uploadUrl: u1.s.uploadUrl, hash: QX.quickXorHash(b1), landed: true };
            const w1 = await refused(() => od.planSaveCommit(c1), "busy", "the check waits on OneDrive's hash");
            same([w1.status, w1.retryAfter, w1.info && w1.info.why, PL.checkWaitOf(w1)], [503, fn.CHECK_RETRY_S, "checking", true], "the check's own 503, read as the check");
            // ...the uploader's job: in the check while it is asked again, and once its tries are spent - never "not sent"
            const marks = [];
            const up = createUploader({ send: async () => ({ status: 202, header: () => null, text: () => JSON.stringify({ nextExpectedRanges: [] }) }),
              broker: { session: async () => ({ uploadUrl: u1.s.uploadUrl, ticket: u1.s.ticket, name: it.name, commit: "broker", chunkBytes: OD.CHUNK_UNIT, maxChunkBytes: OD.MAX_CHUNK }),
                commit: async () => { throw w1; }, done: async () => { throw new Error("never done()"); }, find: async () => [] },
              maxTries: 2, setTimeout: (f) => setTimeout(f, 0), wait: () => 1 });
            up.onChange((items, evt) => { if (evt && evt.type === "checking") marks.push(evt.job.checking); });
            up.add({ projectId: pid, file: new File([new Uint8Array(5)], it.name), name: it.name, meta: {} });
            const [job] = await settle(up);
            same([job.state, job.checking, job.retryAfter, marks], ["failed", true, fn.CHECK_RETRY_S, [true]], "the uploader's job: checking");
            ok(!/not sent|did not get through|retry/i.test(job.error) && !/not sent|retry|overwritten|replaced/i.test(PL.saveText({ state: "checking" }, "iPad")), "never 'not sent': " + job.error);
            // ...then the office saves again (Y) before the check could finish: the retry answers "unproved" - never the
            // plain "changed" whose copy words say nothing was overwritten; nothing put back over Y
            g.script.hashLater = false;
            clock.t += 2 * 60 * 1000;
            g.write(it.id, 88);
            clock.t += fn.CHECK_RETRY_S * 1000;
            const r0 = restores();
            logs.length = 0;
            const e1 = await refused(() => od.planSaveCommit(c1), "plan_changed", "the retry");
            same([e1.status, e1.info && e1.info.why, e1.info && e1.info.retry, e1.message], [409, "unproved", "copy", fn.PLAN_UNPROVED], "unproved");
            ok(logs.includes("onedrive plan_save_commit: " + BY_HAND), "the admin's line: " + JSON.stringify(logs));
            same([restores() - r0, (await planOf()).size], [0, 88], "nothing put back: Y stays the plan");
            ok(!/nothing was overwritten/.test(PL.unprovedTold("x.takeoff", "iPad")), "Portal 2's words for it never say nothing was overwritten");
            // (N4) the page closed before its commit's check; Y lands; the later page's plan_save_done: not_saved {why:
            // "unproved"} with the admin's line
            reset();
            Object.assign(g.script, { deferCommit: "ignored" });
            clock.t += 5000;
            const b4 = bytesN(OD.CHUNK_UNIT + 33, 62);
            atLast = () => { clock.t += 5000; g.write(it.id, 77); };
            const u4 = await upOnly(b4);
            same(u4.last.status, 200, "N4: committed at the last chunk over X");
            clock.t += 20 * 60 * 1000;
            g.write(it.id, 89);
            clock.t += 60 * 60 * 1000;
            logs.length = 0;
            const r4 = restores();
            const e4 = await refused(() => od.planSaveDone(pid, it.id, u4.s.ticket, QX.quickXorHash(b4)), "not_saved", "N4: a later page");
            same([e4.status, e4.info && e4.info.why], [409, "unproved"], "N4: unproved");
            ok(logs.includes("onedrive plan_save_done: " + BY_HAND), "N4: " + JSON.stringify(logs));
            same([restores() - r4, (await planOf()).size], [0, 89], "N4: nothing put back");
            // the iPad's bytes right on the base, then Y: the plain "changed" before the broker's repair round 4; since, this
            // save WAS the plan and nothing proves Y's writer had its work - "unproved" with the admin's line (contract
            // addendum 5 G1)
            reset();
            Object.assign(g.script, { deferCommit: "ignored" });
            clock.t += 5000;
            const b5 = bytesN(OD.CHUNK_UNIT + 35, 63);
            const u5 = await upOnly(b5);
            same(u5.last.status, 200, "the control: committed at the last chunk, right on the base");
            clock.t += 60 * 1000;
            g.write(it.id, 90);
            logs.length = 0;
            const e5 = await refused(() => od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u5.s.ticket, uploadUrl: u5.s.uploadUrl, hash: QX.quickXorHash(b5), landed: true }), "plan_changed", "the control");
            if (HAS_R4) {
              same([e5.info && e5.info.why, PL.copyWhyOf(e5.info && e5.info.why)], ["unproved", "unproved"], "on the base, a newer save on top: unproved (repair round 4)");
              ok(logs.includes("onedrive plan_save_commit: committed: not proved (a newer save is on top of this save): check the plan's version history by hand"), "its admin's line " + JSON.stringify(logs));
            } else {
              same(e5.info && e5.info.why, "changed", "the control: the plain changed");
              ok(!logs.some((l) => /by hand/.test(l)), "the control: no admin's line " + JSON.stringify(logs));
            }
            // (N6) two commits of one save overlap: request 1's PUT lands just before request 2's - Microsoft's 412 (the
            // session usable) or 404 (gone) to the second: read afresh, the plan holds this save - checked, a replace
            for (const afterCommit of ["usable", "gone"]) {
              reset();
              g.script.afterCommit = afterCommit;
              clock.t += 5000;
              const b6 = bytesN(OD.CHUNK_UNIT + 37, afterCommit === "usable" ? 64 : 65);
              const u6 = await upOnly(b6);
              same(u6.last.status, 202, afterCommit + ": the last chunk commits nothing");
              const count = (await files()).files.length;
              let first = 0;
              onFetch = async (url, init) => {
                if (!first && String(init.method || "").toUpperCase() === "PUT" && new RegExp("/items/" + encodeURIComponent(it.id) + "$").test(new URL(url).pathname)) {
                  first = (await g.fetch(url, init)).status;
                  clock.t += 1000;
                }
              };
              logs.length = 0;
              let c6;
              try {
                c6 = await od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u6.s.ticket, uploadUrl: u6.s.uploadUrl, hash: QX.quickXorHash(b6) });
              } finally { onFetch = null; }
              same([first, c6.mode, c6.id, c6.version, c6.verified], [200, "replace", it.id, "qx:" + QX.quickXorHash(b6), true], afterCommit + ": request 1's commit landed; request 2 answers replace, verified " + JSON.stringify(logs));
              ok(!logs.some((l) => /committed as a copy/.test(l)), afterCommit + ": never the same bytes as a copy " + JSON.stringify(logs));
              same([(await files()).files.length, (await planOf()).size], [count, b6.length], afterCommit + ": no copy; the plan is the save");
            }
          } finally {
            reset();
            atLast = null;
            onFetch = null;
          }
          client.as(null);
        });
      }
      if (!HAS_R4) {
        results.push({ section, name: "the save back's repair round 4 (contract addendum 5): the broker has no PLAN_NOT_PUT_BACK yet - its check waits for it", ok: true });
      } else {
        await check("the save back's repair round 4 (contract addendum 5) through Portal 2's parts over the REAL broker: ten and twelve office saves on top of a crossing - a later page's plan_save_done unproved (the whole first page read; paged, it does not reach back), never the plain not_saved; a restore Microsoft keeps refusing - 503 checking for HASH_WAIT_MS, then not_put_back from plan_save_commit and plan_save_done, read by Portal 2 as not_put_back (its words); the listing's 503 after a 2xx commit says checking (the uploader's job in the check), one before any commit does not; two commits of one save overlapping with the If-Match ignored and the session usable - verified, nothing put back", async () => {
          client.as(id("admin"));
          const files = async () => { clock.t += 3 * 60 * 1000; return (await od.plansList([pid]))[String(pid)]; };
          const tf = g.child(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
          ok(!!tf, "the made-up project's takeoff folder");
          const it = g.file(tf.id, made.number + " Roof.takeoff", 10);
          const planOf = async () => (await files()).files.find((x) => x.id === it.id);
          const reset = () => Object.assign(g.script, { deferCommit: "honoured", putCommit: "accepted", putIfMatch: "honoured", postIfMatch: "honoured", postStatus: 0,
            versions: "on", versionsStatus: 403, versionsPage: 0, restoreStatus: 0, hashLater: false, afterCommit: "gone" });
          const bytesN = (n, v) => new Uint8Array(n).fill(v);
          const upOnly = async (bytes) => {
            const plan = await planOf();
            const s = await od.planSaveSession({ projectId: pid, itemId: it.id, version: plan.version, size: bytes.length, name: plan.name });
            same([s.mode, s.commit], ["replace", "broker"], "a deferred replace");
            const put = (a, z) => transport({ method: "PUT", url: s.uploadUrl, headers: { "Content-Range": "bytes " + a + "-" + z + "/" + bytes.length }, body: new Blob([bytes.subarray(a, z + 1)]) });
            same((await put(0, OD.CHUNK_UNIT - 1)).status, 202, "a chunk");
            return { s, last: await put(OD.CHUNK_UNIT, bytes.length - 1) };
          };
          const restores = () => g.calls.filter((c) => c.method === "POST" && /\/restoreVersion$/.test(new URL(c.url).pathname)).length;
          const BY_HAND = ": check the plan's version history by hand";
          try {
            // (F1) the page closed before the check of a crossing (OneDrive committed at the last chunk over X); ten or
            // twelve office saves land on top: the later page's plan_save_done is unproved with the admin's line - the
            // whole first page read; a first page that ends at ten (a nextLink) does not reach back: unproved too
            for (const [n, page] of [[10, 0], [12, 0], [12, 10]]) {
              reset();
              Object.assign(g.script, { deferCommit: "ignored", versionsPage: page });
              clock.t += 5000;
              const b = bytesN(OD.CHUNK_UNIT + 40 + n + page, 71);
              atLast = () => { clock.t += 5000; g.write(it.id, 70); };
              const u = await upOnly(b);
              same(u.last.status, 200, n + ": committed at the last chunk over X");
              for (let i = 0; i < n; i++) { clock.t += 60 * 1000; g.write(it.id, 100 + i); }
              logs.length = 0;
              const r0 = restores();
              const e = await refused(() => od.planSaveDone(pid, it.id, u.s.ticket, QX.quickXorHash(b)), "not_saved", n + " on top");
              same([e.info && e.info.why, PL.notSavedWhyOf(e.info && e.info.why), restores() - r0], ["unproved", "unproved", 0], n + " on top" + (page ? ", paged" : "") + ": unproved, nothing put back");
              ok(logs.includes("onedrive plan_save_done: " + (page ? "not proved (the version history does not reach back to this save)" : "crossed: not put back (newer save)") + BY_HAND),
                n + ": the admin's line " + JSON.stringify(logs));
            }
            ok(!/nothing was overwritten/.test(PL.unprovedTold("x.takeoff", "iPad")), "Portal 2's words for it never say nothing was overwritten");
            // (F3) a proved crossing whose restore Microsoft keeps refusing (403): the check's 503 (not allowed in, why
            // checking) until HASH_WAIT_MS after this save's version was made - then not_put_back, from the commit and from a
            // later page alike; Portal 2 keeps that why and its words
            for (const op of ["plan_save_commit", "plan_save_done"]) {
              reset();
              Object.assign(g.script, { deferCommit: "ignored", restoreStatus: 403 });
              clock.t += 5000;
              const b = bytesN(OD.CHUNK_UNIT + 60 + (op === "plan_save_done" ? 1 : 0), 72);
              atLast = () => { clock.t += 5000; g.write(it.id, 77); };
              const u = await upOnly(b);
              same(u.last.status, 200, op + ": committed at the last chunk over X");
              const ask = () => (op === "plan_save_commit"
                ? od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u.s.ticket, uploadUrl: u.s.uploadUrl, hash: QX.quickXorHash(b), landed: true })
                : od.planSaveDone(pid, it.id, u.s.ticket, QX.quickXorHash(b)));
              const w1 = await refused(ask, "not_authorized", op + ": the restore refused");
              same([w1.status, w1.info && w1.info.why, PL.checkWaitOf(w1), PL.answerLostOf(w1)], [503, "checking", true, false], op + ": the check's own 503 (an answer: never a lost one)");
              clock.t += fn.HASH_WAIT_MS + 60 * 1000;
              logs.length = 0;
              const e = await refused(ask, op === "plan_save_commit" ? "plan_changed" : "not_saved", op + ": past HASH_WAIT_MS");
              same([e.status, e.info && e.info.why, e.message], [409, "not_put_back", fn.PLAN_NOT_PUT_BACK], op + ": not_put_back");
              same(op === "plan_save_commit" ? [PL.copyWhyOf(e.info.why), e.info.retry] : [PL.notSavedWhyOf(e.info.why), "copy"], ["not_put_back", "copy"], op + ": Portal 2 keeps that why");
              ok(logs.includes("onedrive " + op + ": crossed: the office save could not be put back: put it back by hand from the version history"), op + ": " + JSON.stringify(logs));
              ok(/would not put the office save back - ask the office to restore it/.test(PL.notPutBackTold("x.takeoff", "iPad")), "Portal 2's words");
            }
            // (F5, G4) the versions listing in trouble after Microsoft's 2xx commit: 503 why checking - Portal 2's uploader
            // job is in the check (never "not sent"); a 503 before any commit attempt stays unmarked
            reset();
            g.script.versions = "failing";
            g.script.versionsStatus = 503;
            clock.t += 5000;
            const b5 = bytesN(OD.CHUNK_UNIT + 70, 73);
            const u5 = await upOnly(b5);
            same(u5.last.status, 202, "F5: the last chunk commits nothing");
            const w5 = await refused(() => od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u5.s.ticket, uploadUrl: u5.s.uploadUrl, hash: QX.quickXorHash(b5) }), "busy", "F5: the listing after the 2xx");
            same([w5.status, w5.info && w5.info.why, PL.checkWaitOf(w5)], [503, "checking", true], "F5: the check's 503");
            const up = createUploader({ send: async () => ({ status: 202, header: () => null, text: () => JSON.stringify({ nextExpectedRanges: [] }) }),
              broker: { session: async () => ({ uploadUrl: u5.s.uploadUrl, ticket: u5.s.ticket, name: it.name, commit: "broker", chunkBytes: OD.CHUNK_UNIT, maxChunkBytes: OD.MAX_CHUNK }),
                commit: async () => { throw w5; }, done: async () => { throw new Error("never done()"); }, find: async () => [] },
              maxTries: 2, setTimeout: (fn2) => setTimeout(fn2, 0), wait: () => 1 });
            up.add({ projectId: pid, file: new File([new Uint8Array(5)], it.name), name: it.name, meta: {} });
            const [job] = await settle(up);
            same([job.state, job.checking, job.canRetry], ["failed", true, true], "F5: the uploader's job in the check, its session kept");
            reset();
            clock.t += 5000;
            const b6 = bytesN(OD.CHUNK_UNIT + 72, 74);
            const u6 = await upOnly(b6);
            // OneDrive busy at the commit's own first walk (every read of Graph's answers 503): before any commit attempt -
            // its 503 carries no why
            const pre = await (async () => {
              const saved = deps.fetch;
              deps.fetch = async (url, init) => {
                const m = String((init && init.method) || "GET").toUpperCase();
                if (m === "GET" && new URL(url).hostname === "graph.microsoft.com" && !/\/versions/.test(new URL(url).pathname)) {
                  return new Response(JSON.stringify({ error: { code: "serviceNotAvailable" } }), { status: 503, headers: { "Content-Type": "application/json", "Retry-After": "1" } });
                }
                return saved(url, init);
              };
              try { return await refused(() => od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u6.s.ticket, uploadUrl: u6.s.uploadUrl, hash: QX.quickXorHash(b6) }), "busy", "OneDrive busy before any commit"); }
              finally { deps.fetch = saved; }
            })();
            same([pre.status, pre.info && pre.info.why, PL.checkWaitOf(pre)], [503, undefined, false], "a 503 before any commit attempt: unmarked");
            // (F6) two commits of one save overlap: request 1's PUT lands just before request 2's; the If-Match ignored and
            // the committed session still usable, request 2 commits the same bytes again - [this save, this save, base],
            // both this app's: the device's own double commit, verified, nothing restored
            reset();
            Object.assign(g.script, { putIfMatch: "ignored", afterCommit: "usable" });
            clock.t += 5000;
            const b7 = bytesN(OD.CHUNK_UNIT + 74, 75);
            const u7 = await upOnly(b7);
            same(u7.last.status, 202, "F6: the last chunk commits nothing");
            let first = 0;
            onFetch = async (url, init) => {
              if (!first && String(init.method || "").toUpperCase() === "PUT" && new RegExp("/items/" + encodeURIComponent(it.id) + "$").test(new URL(url).pathname)) {
                first = (await g.fetch(url, init)).status;
                clock.t += 1000;
              }
            };
            logs.length = 0;
            const r7 = restores();
            let c7;
            try {
              c7 = await od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: u7.s.ticket, uploadUrl: u7.s.uploadUrl, hash: QX.quickXorHash(b7) });
            } finally { onFetch = null; }
            same([first, c7.mode, c7.verified, restores() - r7], [200, "replace", true, 0], "F6: request 1's commit landed, request 2's again - verified, nothing put back " + JSON.stringify(logs));
            ok(logs.includes("onedrive plan_save_commit: committed twice (an overlapping request): verified"), "F6: its log line " + JSON.stringify(logs));
            // (G2) Portal 2's rule for an answer that never came back: no answer, or a gateway's 5xx without the broker's
            // code - the broker's own answers above (busy, not_authorized, plan_changed, not_saved) never count
            same([PL.answerLostOf({ code: "offline", status: 0 }), PL.answerLostOf({ code: "failed", status: 504, info: { message: "x" } }), PL.answerLostOf(w5), PL.answerLostOf(pre)],
              [true, true, false, false], "a lost answer is not the broker's");
          } finally {
            reset();
            atLast = null;
            onFetch = null;
          }
          client.as(null);
        });
      }
      if (!HAS_R5) {
        results.push({ section, name: "the save back's repair round 5 (contract addendum 6): the broker does not read a lost restore answer from the history yet - its check waits for it", ok: true });
      } else {
        await check("the save back's repair round 5 (contract addendum 6 H1) through Portal 2's parts over the REAL broker: a crossing's restore that goes through but answers a gateway's 504 (or nothing at all) - ONE restore POST, read from the version history again: the plain changed from plan_save_commit (Portal 2's copy words), the office save the plan again; a later page past HASH_WAIT_MS - the plain not_saved, never not_put_back; a restore that did not go through and answered 503 - the check's 503 (Portal 2: checking, an answer, never a lost one), then not_put_back at the bound", async () => {
          client.as(id("admin"));
          const files = async () => { clock.t += 3 * 60 * 1000; return (await od.plansList([pid]))[String(pid)]; };
          const tf = g.child(g.takeoff.id, made.number + " - 1 Made Up Way - Testville");
          ok(!!tf, "the made-up project's takeoff folder");
          const it = g.file(tf.id, made.number + " Eaves.takeoff", 10);
          const planOf = async () => (await files()).files.find((x) => x.id === it.id);
          const reset = () => Object.assign(g.script, { deferCommit: "honoured", putCommit: "accepted", putIfMatch: "honoured", postIfMatch: "honoured", postStatus: 0,
            versions: "on", versionsStatus: 403, versionsPage: 0, restoreStatus: 0, hashLater: false, afterCommit: "gone" });
          const bytesN = (n, v) => new Uint8Array(n).fill(v);
          const same8 = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
          const restores = () => g.calls.filter((c) => c.method === "POST" && /\/restoreVersion$/.test(new URL(c.url).pathname)).length;
          const BACK_LOST = "crossed: the office save was put back (the restore's answer was lost; the version history shows it)";
          /** the restore POSTs as they leave the broker; `how`: "through 504" / "through timeout" - OneDrive puts the version
              back and the broker hears a gateway's 504 / nothing; "503" - Microsoft answers 503, nothing put back */
          const watchRestores = (how) => {
            const saved = deps.fetch;
            const posts = [];
            deps.fetch = async (url, init) => {
              const m = String((init && init.method) || "GET").toUpperCase();
              if (m !== "POST" || !/\/restoreVersion$/.test(new URL(url).pathname)) return saved(url, init);
              posts.push(clock.t);
              if (how === "503") return new Response(JSON.stringify({ error: { code: "serviceNotAvailable" } }), { status: 503, headers: { "Content-Type": "application/json" } });
              await saved(url, init);
              if (how === "through timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
              return new Response(JSON.stringify({ error: { code: "gatewayTimeout" } }), { status: 504, headers: { "Content-Type": "application/json" } });
            };
            return { posts, stop: () => { deps.fetch = saved; } };
          };
          /** a proved crossing: OneDrive commits the iPad's bytes at the last chunk over an office save X */
          let n = 0;
          const crossed = async () => {
            reset();
            g.script.deferCommit = "ignored";
            clock.t += 5000;
            const b = bytesN(OD.CHUNK_UNIT + 80 + (++n), 76);
            let office = null;
            atLast = () => { clock.t += 5000; office = g.write(it.id, 78).content.slice(); };
            const plan = await planOf();
            const s = await od.planSaveSession({ projectId: pid, itemId: it.id, version: plan.version, size: b.length, name: plan.name });
            same([s.mode, s.commit], ["replace", "broker"], "a deferred replace");
            const put = (a, z) => transport({ method: "PUT", url: s.uploadUrl, headers: { "Content-Range": "bytes " + a + "-" + z + "/" + b.length }, body: new Blob([b.subarray(a, z + 1)]) });
            same((await put(0, OD.CHUNK_UNIT - 1)).status, 202, "a chunk");
            same((await put(OD.CHUNK_UNIT, b.length - 1)).status, 200, "committed at the last chunk over X");
            return { s, b, office: () => office };
          };
          try {
            // plan_save_commit (landed), the restore gone through but answered 504 / nothing: one POST, the plain changed
            for (const how of ["through 504", "through timeout"]) {
              const c = await crossed();
              logs.length = 0;
              const r0 = restores();
              const w = watchRestores(how);
              let e;
              try { e = await refused(() => od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: c.s.ticket, uploadUrl: c.s.uploadUrl, hash: QX.quickXorHash(c.b), landed: true }), "plan_changed", how); }
              finally { w.stop(); }
              same([e.status, e.info && e.info.why, e.info && e.info.retry, PL.copyWhyOf(e.info && e.info.why), w.posts.length, restores() - r0], [409, "changed", "copy", "changed", 1, 1], how + ": one POST, the plain changed " + JSON.stringify(logs));
              ok(logs.includes("onedrive plan_save_commit: " + BACK_LOST), how + ": its line " + JSON.stringify(logs));
              ok(!logs.some((l) => /newer save|by hand/.test(l)), how + ": no false line " + JSON.stringify(logs));
              ok(same8(g.items.get(it.id).content, c.office()), how + ": the office save is the plan again");
              ok(/Someone saved this plan in the office/.test(PL.copyTold("x.takeoff", "iPad")), "Portal 2's copy words for it");
            }
            // the checker's R2: a later page past HASH_WAIT_MS, the restore gone through but answered 504 - the plain not_saved,
            // never not_put_back
            {
              const c = await crossed();
              clock.t += fn.HASH_WAIT_MS + 30 * 60 * 1000;
              logs.length = 0;
              const w = watchRestores("through 504");
              let e;
              try { e = await refused(() => od.planSaveDone(pid, it.id, c.s.ticket, QX.quickXorHash(c.b)), "not_saved", "R2"); }
              finally { w.stop(); }
              same([e.status, e.info && e.info.why, PL.notSavedWhyOf(e.info && e.info.why), w.posts.length], [409, undefined, "", 1], "R2: the plain not_saved " + JSON.stringify(logs));
              ok(logs.includes("onedrive plan_save_done: " + BACK_LOST) && !logs.some((l) => /could not be put back|by hand/.test(l)), "R2: " + JSON.stringify(logs));
              ok(same8(g.items.get(it.id).content, c.office()), "R2: the office save is the plan again");
            }
            // not gone through, answered 503: the check's 503 with the lost answer's line - an answer (never a lost one);
            // past the bound, this save still the newest: not_put_back
            {
              const c = await crossed();
              logs.length = 0;
              const ask = () => od.planSaveCommit({ projectId: pid, itemId: it.id, ticket: c.s.ticket, uploadUrl: c.s.uploadUrl, hash: QX.quickXorHash(c.b), landed: true });
              const w = watchRestores("503");
              let w1, w2;
              try {
                w1 = await refused(ask, "busy", "503, not through");
                same([w1.status, w1.info && w1.info.why, PL.checkWaitOf(w1), PL.answerLostOf(w1), w.posts.length], [503, "checking", true, false, 1], "503: the check's 503, one POST");
                ok(logs.includes("onedrive plan_save_commit: crossed: the restore's answer was lost: checking again"), "503: its line " + JSON.stringify(logs));
                clock.t += fn.HASH_WAIT_MS + 60 * 1000;
                logs.length = 0;
                w2 = await refused(ask, "plan_changed", "503 past the bound");
              } finally { w.stop(); }
              same([w2.info && w2.info.why, PL.copyWhyOf(w2.info && w2.info.why), w.posts.length], ["not_put_back", "not_put_back", 2], "past the bound, this save still the newest: not_put_back (one POST in each request)");
              ok(logs.includes("onedrive plan_save_commit: crossed: the office save could not be put back: put it back by hand from the version history"), "its line " + JSON.stringify(logs));
            }
          } finally {
            reset();
            atLast = null;
            onFetch = null;
          }
          client.as(null);
        });
      }
    }
  } finally {
    takeoffSet = true;
    client.functions = before;
    client.as(null);
  }
}
